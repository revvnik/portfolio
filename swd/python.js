// Produce source text from diagram nodes. No user text is executed by the
// browser. Expressions share the trace's parser, including operator grouping.
import { command, conditionText, keyOf, statements, wording } from './language.js';
import { identifier, parseExpression, parts } from './expression.js';
import { counterSpec, parsePseudocode, testText } from './program.js';
import { readGraph } from './sync.js';
import { isLeave } from './model.js';

const reserved=new Set(('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield '+
  'abs bool dict enumerate Exception float input int len list math max min print range round str sum SystemExit ThreadPoolExecutor tuple ValueError eval exec compile open globals locals builtins __import__').split(' '));
const operators=new Map([
  ...['or','oder','||','∨'].map(op=>[op,['or',1]]),['xor',['!=',4]],
  ...['and','und','&&','∧'].map(op=>[op,['and',2]]),
  ...['=','=='].map(op=>[op,['==',4]]),...['≠','!=','<>'].map(op=>[op,['!=',4]]),
  ...['<','>','<=','>='].map(op=>[op,[op,4]]),['≤',['<=',4]],['≥',['>=',4]],
  ['+',['+',5]],['-',['-',5]],...['*','·','×'].map(op=>[op,['*',6]]),
  ...['/',':','÷','div'].map(op=>[op,['/',6]]),['mod',['%',6]],['%',['%',6]],
  ['^',['**',8]],['**',['**',8]]
]);
const calls=new Map(Object.entries({
  länge:'len',laenge:'len',length:'len',len:'len',size:'len',text:'str',str:'str',string:'str',
  zahl:'float',real:'float',float:'float',abs:'abs',betrag:'abs',wurzel:'math.sqrt',sqrt:'math.sqrt',
  sin:'math.sin',cos:'math.cos',tan:'math.tan',int:'int',ganzzahl:'int',floor:'math.floor',abrunden:'math.floor',
  ceil:'math.ceil',aufrunden:'math.ceil',log:'math.log10',ln:'math.log',exp:'math.exp',round:'round',runden:'round',
  min:'min',max:'max',potenz:'pow',pow:'pow'
}));
const quote=s=>JSON.stringify(s).replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const divOp=op=>['/',':','÷','div'].includes(op);
const variable=name=>({kind:'name',name});
const scalar=n=>n.kind==='literal'?n.value:n.kind==='unary'&&n.op==='-'?-scalar(n.arg):undefined;
const isNumber=t=>t==='float'||t==='int';
const pythonName=s=>s.normalize('NFKC').replace(/[^\p{L}\d_]/gu,'_').replace(/^(?=\d)/,'_');

function converter(file) {
  const names=new Map(),used=new Set(reserved),types=new Map(),fixed=new Set(),assigned=new Set(),read=new Set();
  const imports=new Set(),notices=new Set(),strings=new Map(),finishedCounters=new Map();
  let division=null,depth=0,parallel=0;
  const lines=[];
  function unique(base) {
    let candidate=base;
    for(let i=1;used.has(candidate)||candidate.startsWith('__');i++)candidate=(base.startsWith('__')?'swd':'')+base+'_'+i;
    used.add(candidate);
    return candidate;
  }
  function name(id) {
    if(!identifier.test(id))throw Error('Ungültiger Variablenname „'+id+'“.');
    const key=keyOf(id);
    if(!names.has(key))names.set(key,unique(pythonName(id)));
    return names.get(key);
  }
  function define(id) {
    const result=name(id);
    assigned.add(keyOf(id));
    return result;
  }
  function hint(id,type,explicit=false) {
    const key=keyOf(id),old=types.get(key);
    if(!type || fixed.has(key) && !explicit)return;
    if(explicit || !old || old==='int' && type==='float' || old==='str' && isNumber(type))types.set(key,type);
    if(explicit)fixed.add(key);
  }
  function typeOf(n) {
    if(!n)return;
    if(n.kind==='name')return types.get(keyOf(n.name));
    if(n.kind==='literal')return typeof n.value==='string'?'str':typeof n.value==='boolean'?'bool':
      !Number.isInteger(n.value)||n.raw?.includes('.')?'float':'int';
    if(n.kind==='call') {
      const fn=calls.get(keyOf(n.name));
      if(fn==='str')return 'str';
      if(['len','int','math.floor','math.ceil'].includes(fn))return 'int';
      if(fn==='float'||fn?.startsWith('math.'))return 'float';
    }
    if(n.kind==='unary')return n.op==='not'?'bool':typeOf(n.arg);
    if(n.kind==='binary') {
      if(operators.get(n.op)[1]<=4)return 'bool';
      const a=typeOf(n.left),b=typeOf(n.right);
      if(n.op==='+' && (a==='str'||b==='str'))return 'str';
      if(n.op==='div')return 'int';
      return divOp(n.op)||a==='float'||b==='float'?'float':'int';
    }
  }
  function infer(n,expected) {
    if(n.kind==='name')hint(n.name,expected);
    else if(n.kind==='binary') {
      const [op,p]=operators.get(n.op),a=typeOf(n.left),b=typeOf(n.right);
      if(p===4){infer(n.left,b);infer(n.right,a);}
      else if(p<4){infer(n.left,'bool');infer(n.right,'bool');}
      else {
        const t=op==='+'&&(a==='str'||b==='str'||expected==='str')?'str':
          a==='float'||b==='float'||expected==='float'?'float':'int';
        infer(n.left,t);infer(n.right,t);
      }
    } else if(n.kind==='unary')infer(n.arg,n.op==='not'?'bool':'int');
    else if(n.kind==='index'){infer(n.base);infer(n.index,'int');}
    else if(n.kind==='call') {
      const fn=calls.get(keyOf(n.name));
      for(const arg of n.args)infer(arg,fn?.startsWith('math.')?'float':['abs','max','min','round','pow'].includes(fn)?'int':undefined);
    }
  }
  function parse(s,condition=false) {
    const known=word=>assigned.has(keyOf(word));
    const tree=parseExpression(condition?conditionText(testText(s),known):wording(s,known));
    function bind(n,parent) {
      if(n.kind==='binary' && ['mod','%'].includes(n.op)) {
        // A zero test is independent of the remainder's sign. For other
        // uses fmod follows the dividend, just like the trace evaluator.
        const zero=parent?.kind==='binary' && ['=','==','!=','≠','<>'].includes(parent.op) &&
          scalar(parent.left===n?parent.right:parent.left)===0;
        n.signed=!zero && !(scalar(n.left)>=0 && scalar(n.right)>0);
      }
      if(n.kind==='name' && !/^(?:pi|π)$/i.test(n.name)) {
        const key=keyOf(n.name);
        const counter=finishedCounters.get(key);
        if(counter)counter.keepFinal=true;
        if(division && /^(?:rest|divisionsrest)$/i.test(key) && !assigned.has(key)) {
          n.implicit=division;
          division.needsRest=true;
        } else {name(n.name);read.add(key);}
      }
      for(const arg of n.args||[])bind(arg,n);
      for(const k of ['base','index','arg','left','right'])if(n[k])bind(n[k],n);
    }
    bind(tree);
    infer(tree);
    return tree;
  }
  // Inspect the entire program before selecting the conversion for input().
  // A later comparison or arithmetic operation can determine its type.
  const assignments=[];
  function instruction(text,kind) {
    if(!text)return {kind:'skip'};
    if(kind==='call') {
      const body=text.replace(/^(?:aufruf|call)\s+/i,'');
      if(command(body).kind==='assign')return instruction(body,'instruction');
      const call=parse(identifier.test(body)?body+'()':body);
      if(call.kind!=='call')throw Error('Erwartet wird ein Aufruf wie „berechne(x)“.');
      return {kind:'call',call};
    }
    if(isLeave(text))return {kind:'break'};
    if(/^(?:continue|weiter)$/i.test(text))return {kind:'continue'};
    const jump=/^(return|rückgabe|rueckgabe|exit|stopp?|ende|throw|wirf)(?:\s+(.+))?$/i.exec(text);
    if(jump)return {kind:'jump',op:jump[1].toLowerCase(),arg:jump[2]?parse(jump[2]):null};
    const c=command(text);
    if(c.kind==='read') {
      if(c.prompt)c.prompt=parseExpression(c.prompt).value;
      c.names.forEach((id,i)=>{define(id);finishedCounters.delete(keyOf(id));hint(id,c.types[i],true);});
    } else if(c.kind==='write') {
      const fields=/^[+-]?\d+,\d+$/.test(c.arg)?[c.arg]:parts(c.arg);
      c.values=c.arg?fields.map(s=>parse(s)):[];
    } else if(c.kind==='assign') {
      define(c.name);
      if(c.sub)c.index=parse(c.sub);
      c.value=parse(c.expr);
      if(!c.sub && ['←','<-',':=','='].includes(c.sign)) {
        finishedCounters.delete(keyOf(c.name));
        if(c.value.kind==='literal')hint(c.name,typeOf(c.value),typeof c.value.value==='string');
      }
      assignments.push(c);
      if(!c.sub) {
        if(c.sign==='/=' || c.value.kind==='binary' && divOp(c.value.op) && ['←','<-',':=','='].includes(c.sign)) {
          const left=c.sign==='/='?variable(c.name):c.value.left;
          const right=c.sign==='/='?c.value:c.value.right;
          division=c.division={left,right,name:c.name};
        } else if(division && keyOf(division.name)===keyOf(c.name))division=null;
        if(c.value.value==='')strings.set(keyOf(c.name),c.binary||/(?:bin|dual)(?:är|aer|zahl|bits)?$/i.test(c.name));
        else if(c.value.kind==='literal' && typeof c.value.value!=='string')strings.delete(keyOf(c.name));
      }
    } else if(c.kind==='whole') {
      c.name??=division?.name;
      if(!c.name)throw Error('Der ganzzahlige Anteil braucht eine vorherige Division.');
      define(c.name);
    } else if(c.kind==='insert') {
      if(!c.name) {
        const preferred=[...strings.keys()].filter(k=>strings.get(k));
        if(preferred.length===1)c.name=preferred[0];
        else if(strings.size===1)c.name=strings.keys().next().value;
        else throw Error('Nenne das Ziel, z. B. „1 vorne in bits einfügen“.');
      }
      define(c.name);
      c.value=parse(c.value);
      c.front??=(division && scalar(division.right)===2 && /^[01]$/.test(c.value.value))||strings.get(keyOf(c.name));
    } else if(c.kind==='swap') {
      define(c.name);define(c.other);
    } else if(c.kind==='unknown') {
      if(/^[\p{L}_][\p{L}\d_]*\s*\(/u.test(text))return instruction(text,'call');
      throw Error('Unbekannte Anweisung. Verwende etwa „x = 0“ oder „Ausgabe von x“.');
    }
    return c;
  }
  function prepare(nodes) {
    return nodes.map(n=>{
      const plan={type:n.type,text:n.text,comment:n.comment,disabled:n.disabled};
      if(n.disabled)return plan;
      let location=n.text;
      try {
        if(['instruction','jump','call'].includes(n.type)) {
          plan.steps=statements(n.text).map(entry=>{
            location=entry.text;
            return {...instruction(entry.text,n.type),comment:entry.comment};
          });
        } else if(['alternative','while'].includes(n.type))plan.test=parse(n.text,true);
        else if(n.type==='for') {
          const spec=counterSpec(n.text);
          if(!spec)throw Error('Nutze „i von 1 bis 10“ oder „i in liste“.');
          plan.counter=define(spec.name);
          plan.counterKey=keyOf(spec.name);
          if(spec.each)plan.each=parse(spec.each);
          else {
            hint(spec.name,'int');
            [plan.start,plan.end,plan.step]=[spec.start,spec.end,spec.step].map(s=>parse(s));
            for(const tree of [plan.start,plan.end,plan.step])infer(tree,'int');
            if(scalar(plan.step)===0)throw Error('Die Schrittweite darf nicht null sein.');
          }
        } else if(n.type==='case') {
          plan.selector=parse(n.text.replace(/^(?:case|fall|switch)\s+/i,'').replace(/\s+of$/i,''));
          plan.labels=n.branches.map(b=>/^(?:sonst|default|else|%)$/i.test(b.label)?null:parts(b.label).map(s=>parse(s)));
          for(const label of plan.labels.flat().filter(Boolean))infer(plan.selector,typeOf(label));
        } else if(n.type==='try' && identifier.test(n.text))plan.error=define(n.text);
        if(plan.counterKey)finishedCounters.delete(plan.counterKey);
        plan.branches=n.branches.map(b=>prepare(b.nodes));
        if(plan.counterKey && !plan.each)finishedCounters.set(plan.counterKey,plan);
        if(n.type==='repeat')plan.test=parse(n.text,true);
      } catch(error) {
        if(error.diagram)throw error;
        throw Object.assign(Error('„'+location.slice(0,86)+'“ · '+error.message),{diagram:true});
      }
      return plan;
    });
  }

  function render(n,min=0) {
    switch(n.kind) {
      case 'literal':
        if(typeof n.value==='string')return quote(n.value);
        if(typeof n.value==='boolean')return n.value?'True':'False';
        return n.raw?.includes('.') && Number.isInteger(n.value) && !/e/i.test(n.raw)?String(n.value)+'.0':String(n.value);
      case 'name':
        if(n.implicit)return n.implicit.remainder;
        if(/^(?:pi|π)$/i.test(n.name)){imports.add('import math');return 'math.pi';}
        return name(n.name);
      case 'index':return render(n.base,9)+'['+render(n.index)+']';
      case 'list':return '['+n.args.map(arg=>render(arg)).join(', ')+']';
      case 'call': {
        const fn=calls.get(keyOf(n.name))||name(n.name);
        if(fn.startsWith('math.'))imports.add('import math');
        if(!calls.has(keyOf(n.name)) && fn!==routine)notices.add('Unterprogramm '+fn+' muss definiert sein.');
        return fn+'('+n.args.map(arg=>render(arg)).join(', ')+')';
      }
      case 'unary': {
        const not=n.op==='not',p=not?3:7;
        const s=(not?'not ':n.op)+render(n.arg,not?5:p);
        return p<min?'('+s+')':s;
      }
      case 'binary': {
        const [op,p]=operators.get(n.op);
        if(n.signed) {
          imports.add('import math');
          const rem='math.fmod('+render(n.left)+', '+render(n.right)+')';
          return typeOf(n)==='float'?rem:'int('+rem+')';
        }
        let a=render(n.left,p+(p===4||p===8?1:0)),b=render(n.right,p+(p===8?0:1));
        if(op==='+' && typeOf(n)==='str') {
          if(typeOf(n.left)!=='str')a='str('+a+')';
          if(typeOf(n.right)!=='str')b='str('+b+')';
        }
        if(n.op==='xor'){a='bool('+a+')';b='bool('+b+')';}
        const s=a+' '+op+' '+b;
        if(n.op==='div')return 'int('+s+')';
        return p<min?'('+s+')':s;
      }
    }
  }
  function line(text) {lines.push('    '.repeat(depth)+text);}
  function comment(text) {
    if(text)for(const part of text.split(/\r\n?|\n/))line('# '+part.replace(/\0/g,''));
  }
  function block(header,body) {
    line(header+':');
    depth++;
    const start=lines.length;
    body();
    if(lines.slice(start).every(s=>s.trimStart().startsWith('#')))line('pass');
    depth--;
  }
  function checkEnd(loop) {
    if(loop?.type==='repeat')block('if '+render(loop.test),()=>line('break'));
  }
  function emitStep(c,loop) {
    comment(c.comment);
    switch(c.kind) {
      case 'skip':break;
      case 'read':
        c.names.forEach((id,i)=>{
          const type=types.get(keyOf(id));
          const input='input('+(i===0 && c.prompt?quote(c.prompt):'')+')';
          const value=type==='int'?'int('+input+')':type==='float'?'float('+input+'.replace(",", "."))':
            type==='bool'?input+'.strip().lower() in ("wahr", "true", "ja", "1")':input;
          line(name(id)+' = '+value);
        });break;
      case 'write':line('print('+c.values.map(arg=>render(arg)).join(', ')+')');break;
      case 'assign': {
        const target=name(c.name)+(c.index?'['+render(c.index)+']':'');
        const op=({'+=':'+=','-=':'-=','*=':'*=','/=':'/=','^=':'**=','%=':'%='})[c.sign]||'=';
        const d=c.division;
        if(d?.needsRest) {
          d.remainder=unique('Rest');
          line(d.remainder+' = '+render(d.left,6)+' % '+render(d.right,7));
        }
        let value=render(c.value);
        if(c.integral)line(target+' = int('+target+' / '+render(c.value,7)+')');
        else {
          if(op==='+=' && types.get(keyOf(c.name))==='str' && typeOf(c.value)!=='str')value='str('+value+')';
          line(target+' '+op+' '+value);
        }
        break;
      }
      case 'whole':line(name(c.name)+' = int('+name(c.name)+')');break;
      case 'insert': {
        const id=name(c.name);
        const value=c.value.kind==='literal'?quote(String(c.value.value)):typeOf(c.value)==='str'?render(c.value):'str('+render(c.value)+')';
        line(id+' = '+(c.front?value+' + '+id:id+' + '+value));break;
      }
      case 'swap':line(name(c.name)+', '+name(c.other)+' = '+name(c.other)+', '+name(c.name));break;
      case 'break':case 'continue':
        if(!loop)throw Error('„'+c.kind+'“ braucht eine umgebende Schleife.');
        if(c.kind==='continue')checkEnd(loop);
        line(c.kind);break;
      case 'jump':
        if(/^(?:throw|wirf)$/.test(c.op))line('raise ValueError('+(c.arg?render(c.arg):'')+')');
        else if(/^(return|rückgabe|rueckgabe)$/.test(c.op))line('return'+(c.arg?' '+render(c.arg):''));
        else line('raise SystemExit'+(c.arg?'('+render(c.arg)+')':''));
        break;
      case 'call':line(render(c.call));break;
    }
  }
  function emitIf(n,loop,keyword='if') {
    block(keyword+' '+render(n.test),()=>emit(n.branches[0],loop));
    const other=n.branches[1];
    if(!other?.length)return;
    const child=other[0];
    if(other.length===1 && child.type==='alternative' && !child.disabled && !child.comment)emitIf(child,loop,'elif');
    else block('else',()=>emit(other,loop));
  }
  function emitCase(n,loop) {
    let selector=render(n.selector,5),first=true,fallback;
    if(n.selector.kind!=='name') {
      const temp=unique('auswahl');
      line(temp+' = '+selector);selector=temp;
    }
    n.labels.forEach((labels,i)=>{
      if(!labels){fallback=n.branches[i];return;}
      const test=labels.length===1?' == '+render(labels[0],5):' in ('+labels.map(v=>render(v)).join(', ')+')';
      block((first?'if ':'elif ')+selector+test,()=>emit(n.branches[i],loop));
      first=false;
    });
    if(fallback?.length) {
      if(first)emit(fallback,loop);
      else block('else',()=>emit(fallback,loop));
    }
  }
  function emitParallel(n) {
    imports.add('from concurrent.futures import ThreadPoolExecutor');
    const functions=[];
    const shared=[...assigned].map(id=>names.get(id));
    // Bind names first when threads write to a surrounding Python function.
    if(routine)for(const id of shared)if(!params.includes(id))line(id+': object');
    for(const branch of n.branches) {
      const fn=unique('zweig_'+(++parallel));
      functions.push(fn);
      block('def '+fn+'()',()=>{
        if(shared.length)line((routine?'nonlocal ':'global ')+shared.join(', '));
        emit(branch,null);
      });
    }
    const pool=unique('pool'),future=unique('aufgabe'),jobs=unique('aufgaben');
    block('with ThreadPoolExecutor() as '+pool,()=>{
      line(jobs+' = ['+functions.map(fn=>pool+'.submit('+fn+')').join(', ')+']');
      block('for '+future+' in '+jobs,()=>line(future+'.result()'));
    });
    notices.add('Die Reihenfolge paralleler Zweige kann je nach Lauf variieren.');
  }
  function emit(nodes,loop) {
    for(const n of nodes||[]) {
      comment(n.comment);
      if(n.disabled){comment('Deaktiviert: '+(n.text||n.type));continue;}
      const branch=(i,parent=loop)=>emit(n.branches[i],parent);
      switch(n.type) {
        case 'instruction':case 'jump':case 'call':for(const c of n.steps)emitStep(c,loop);break;
        case 'alternative':emitIf(n,loop);break;
        case 'case':emitCase(n,loop);break;
        case 'while':block('while '+render(n.test),()=>branch(0,n));break;
        case 'forever':case 'repeat':
          block('while True',()=>{branch(0,n);checkEnd(n);});break;
        case 'for': {
          let seq;
          if(n.each)seq=render(n.each);
          else {
            const step=scalar(n.step),stride=render(n.step);
            const offset=step===undefined?' + (1 if '+stride+' > 0 else -1)':step<0?' - 1':' + 1';
            seq='range('+render(n.start)+', '+render(n.end,5)+offset+(step===1?'':', '+stride)+')';
          }
          // In a Structorizer counting loop the counter ends one step beyond
          // the final value. Only materialize it if a later statement reads it.
          if(n.keepFinal) {
            const range=unique('bereich');
            line(range+' = '+seq);
            seq=range;
          }
          block('for '+n.counter+' in '+seq,()=>branch(0,n));
          if(n.keepFinal)block('else',()=>line(n.counter+' = '+seq+'.start + len('+seq+') * '+seq+'.step'));
          break;
        }
        case 'try':
          block('try',()=>branch(0));
          block('except Exception'+(n.error?' as '+n.error:''),()=>branch(1));
          if(n.branches[2]?.length)block('finally',()=>branch(2));
          break;
        case 'parallel':emitParallel(n);break;
        default:throw Error('Unbekannter Baustein „'+n.type+'“.');
      }
    }
  }

  const sub=/^(?:sub|subroutine|function|procedure)$/i.test(file.rootType);
  const signature=sub && /^([\p{L}_][\p{L}\d_]*)\s*(?:\((.*)\))?/u.exec(file.name);
  const params=signature?.[2]?parts(signature[2]).map(arg=>{
    const id=arg.split(/[:=]/)[0].trim().split(/\s+/).at(-1);
    return define(id);
  }):[];
  if(params.length!==new Set(params).size)throw Error('Das Unterprogramm hat doppelte Parameter.');
  const plans=prepare(file.nodes);
  function returns(nodes) {
    return nodes.some(n=>n.steps?.some(c=>c.kind==='jump' && /^(?:return|rückgabe|rueckgabe)$/.test(c.op)) ||
      n.branches?.some(returns));
  }
  const routine=sub||returns(plans)?name(signature?.[1]||'programm'):null;
  // Propagate simple aliases, e.g. INPUT A; x = A; x = x + 1.
  for(let pass=0;pass<4;pass++) {
    for(const c of assignments) {
      if(c.index){infer(c.index,'int');continue;}
      const t=types.get(keyOf(c.name));
      const compound=['+=','-=','*=','/=','^=','%='].includes(c.sign);
      const valueType=typeOf(c.value);
      const need=compound?(c.sign==='+=' && (t==='str'||valueType==='str')?'str':isNumber(valueType)?valueType:'int'):valueType;
      if(c.division?.needsRest)hint(c.name,'int',true);
      else hint(c.name,need);
      infer(c.value,compound?need:t);
    }
  }
  comment(file.comment);
  if(routine) {
    block('def '+routine+'('+params.join(', ')+')',()=>emit(plans,null));
    if(!sub)line(routine+'()');
  } else emit(plans,null);
  const external=[...read].filter(k=>!assigned.has(k)).map(k=>names.get(k));
  if(external.length)notices.add('Startwert erforderlich für '+external.join(', ')+'.');
  if(imports.size)lines.unshift(...imports,'');
  return {text:lines.join('\n'),notes:[...notices]};
}

export function pythonCode(source,data) {
  let file=data,draft;
  if(source==='manual')file=parsePseudocode(data);
  if(source==='pap') {
    ({file,draft}=readGraph(data));
    if(draft && draft!=='implicit')throw Error(draft==='open'?
      'Verbinde die offenen Blöcke im PAP, damit die Reihenfolge eindeutig ist.':
      'Die Pfeile im PAP lassen sich nicht eindeutig in Python verschachteln. Prüfe die Rückwege und Ausgänge.');
  }
  if(!file.nodes.length)return {text:'',notes:[]};
  const result=converter(file);
  if(draft==='implicit')result.notes.unshift('Der offene Schleifenausgang führt zum freien Ende.');
  return result;
}
