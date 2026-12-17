import { isLeave } from './model.js';
import { readGraph } from './sync.js';
import { command, conditionText, keyOf, wording, statements } from './language.js';
import { parts, expression, truth, display, parseInput } from './expression.js';
import { papProgram, structuredProgram, parsePseudocode, testText, counterSpec, preparePAP } from './program.js';

export const sources={pap:'PAPDesigner',nsd:'Structorizer',manual:'Pseudocode',table:'Tabellenzeilen'};
const maxRows=1000;
const maxCells=256000;
const empty=Symbol('missing input');
function commands(text) {
  return statements(text).map(entry=>entry.text).filter(Boolean);
}

function forLoop(text,calc) {
  const spec=counterSpec(text);
  if(!spec)throw Error('Verwende z. B. „i ← 1 bis 10 Schritt 1“.');
  if(spec.each) {
    const list=calc(spec.each);
    if(!Array.isArray(list) && typeof list!=='string')throw Error('Hinter „in“ muss eine Liste stehen.');
    return {name:spec.name,values:list,index:0};
  }
  const [start,end,step]=[spec.start,spec.end,spec.step].map(calc);
  if(![start,end,step].every(Number.isFinite)||step===0)throw Error('Die Zählschleife braucht Zahlen und eine Schrittweite ungleich null.');
  return {name:spec.name,current:start,end,step};
}

export function execute(source,program,inputs={}) {
  const env=new Map(), slots=new Map(), reads=new Map(), counters=new Map();
  const columns=[],rows=[],needed=new Map();
  const names=new Map(),initial=new Map(Object.entries(inputs).map(([name,value])=>[keyOf(name),value]));
  const strings=new Map(),parsed=new Map();
  let current='', ticks=0, size=0,division,showRest=false,inserted;
  // Preserve the first spelling in the table, but match later uses, input
  // keys and references even when a student changes capitalisation.
  function spelling(name) {
    const key=keyOf(name);
    if(!names.has(key))names.set(key,name);
    return names.get(key);
  }
  if(source==='pap')program=preparePAP(program);
  // Disabled compound statements and break/continue apply to a whole scope.
  // Read that scope from the arrows before running a PAP containing either.
  let pc;
  if(source==='pap' && program.nodes.some(n=>n.disabled || n.nsdType==='jump' || n.type==='process' && isLeave(n.text))) {
    const {file,draft}=readGraph(program);
    if(draft && draft!=='implicit')throw Error('Verbinde zuerst den PAP vollständig, damit Sprünge und deaktivierte Zweige eindeutig sind.');
    pc=structuredProgram(file);
  } else pc=source==='pap'?papProgram(program):structuredProgram(source==='nsd'?program:parsePseudocode(program));
  function put(name,value) {
    name=spelling(name);
    if(name.length>80)throw Error('Der Variablenname ist zu lang.');
    if(!slots.has(name)) {
      if(columns.length>=32)throw Error('Der Testlauf unterstützt bis zu 32 Variablen.');
      const id='v'+columns.length;
      columns.push({id,label:name});
      slots.set(name,id);
    }
    env.set(name,value);
    return value;
  }
  function ask(name,type) {
    name=spelling(name);
    const index=reads.get(name)||0;
    reads.set(name,index+1);
    const raw=initial.get(keyOf(name))??'';
    const token=parts(String(raw),';')[index];
    if(!token) {
      needed.set(name,index+1);
      return 0; // collect the rest of the inputs in this statement before stopping
    }
    if(type==='str' && !/^["'„“«‘]/.test(token))return token;
    const value=parseInput(token);
    if(type==='bool' && /^(?:ja|nein|0|1)$/i.test(token))return /^(ja|1)$/i.test(token);
    if(type==='int' && !Number.isInteger(value))throw Error(name+' braucht eine ganze Zahl.');
    if(type==='float' && typeof value!=='number')throw Error(name+' braucht eine Zahl.');
    return value;
  }
  function read(name) {
    name=spelling(name);
    if(env.has(name))return env.get(name);
    if(division && /^(?:rest|divisionsrest)$/i.test(name)) {
      if(!showRest) {
        for(let i=division.row;i<rows.length;i++)rows[i].cells.rem=display(division.remainder);
        showRest=true;
      }
      return division.remainder;
    }
    return put(name,ask(name));
  }
  const defined=word=>env.has(names.get(keyOf(word)));
  const calc=(text,onDivision)=>expression(wording(text,defined),read,onDivision);
  function record(step,output='',result='') {
    if(needed.size)throw empty;
    if(rows.length>=maxRows)throw Error('Nach 1.000 Schritten abgebrochen. Prüfe die Abbruchbedingung der Schleife.');
    const cells={step,output,note:result};
    for(const [name,value] of env)cells[slots.get(name)]=display(value);
    if(showRest && division)cells.rem=display(division.remainder);
    for(const v of Object.values(cells))size+=v.length;
    if(size>maxCells)throw Error('Der Testlauf enthält zu viele Daten. Nutze kleinere Eingaben.');
    rows.push({cells});
  }
  function insert(c) {
    let name=c.name && spelling(c.name);
    if(!name) {
      const possible=[...strings.keys()].filter(k=>typeof env.get(k)==='string');
      const preferred=possible.filter(k=>strings.get(k));
      if(preferred.length===1)name=preferred[0];
      else if(possible.length===1)name=possible[0];
      else throw Error('In welche Variable soll eingefügt werden? Schreibe z. B. „1 vorne in bits einfügen“.');
    }
    if(typeof env.get(name)!=='string')throw Error('Initialisiere '+name+' zuerst mit einem leeren Text ("").');
    const value=display(calc(c.value));
    const binary=division?.divisor===2 && /^[01]$/.test(value);
    if(binary && !c.name && c.front===null && (!Number.isSafeInteger(division.dividend)||division.dividend<0))
      throw Error('Für die Binärzahl wird eine nichtnegative ganze Zahl benötigt.');
    const front=c.front??(binary || strings.get(name));
    const text=front?value+env.get(name):env.get(name)+value;
    if(text.length>4096)throw Error('Ein Text ist für den Testlauf zu lang.');
    put(name,text);
    inserted=name;
  }
  function instruction(line) {
    current=line;
    if(!parsed.has(line))parsed.set(line,command(line));
    const c=parsed.get(line);
    if(c.kind==='skip')return;
    if(c.kind==='read') {
      c.names.forEach((name,i)=>put(name,ask(name,c.types[i])));
      record('Eingabe '+c.names.join(', '));
      return;
    }
    if(c.kind==='write') {
      const arg=c.arg;
      const fields=/^[+-]?\d+,\d+$/.test(arg)?[arg]:parts(arg);
      const output=arg?fields.map(t=>display(calc(t))).join(' '):'';
      record('Ausgabe '+arg,output);
      return;
    }
    if(c.kind==='insert') {
      insert(c);
      record(line);
      return;
    }
    if(c.kind==='whole') {
      const name=c.name?spelling(c.name):division?.name;
      if(!name)throw Error('Es fehlt die Division, deren ganzzahliger Anteil übernommen werden soll.');
      const value=read(name);
      if(typeof value!=='number')throw Error('Der ganzzahlige Anteil erfordert eine Zahl.');
      put(name,Math.trunc(value));
      record(line);
      return;
    }
    if(c.kind==='swap') {
      const first=read(c.name),second=read(c.other);
      put(c.name,second);
      put(c.other,first);
      record(line);
      return;
    }
    const ret=/^(?:return|rückgabe|exit|stopp|stop|ende)(?:\s+(.+))?$/i.exec(line);
    if(ret) {
      record(line,ret[1]?display(calc(ret[1])):'');
      return true;
    }
    if(c.kind!=='assign')throw Error('Unbekannte Anweisung. Verwende z. B. „Setze x auf 0“, „Erhöhe x um 1“ oder „Ausgabe von x“.');
    const name=spelling(c.name);
    const {sub,sign,expr}=c;
    const operator=c.integral?'DIV':sign[0];
    const rhs=['+=','-=','*=','/=','^=','%='].includes(sign)?name+(sub?'['+sub+']':'')+' '+operator+' ('+expr+')':expr;
    let quotient;
    const value=calc(rhs,d=>{quotient=d;});
    if(sub) {
      const index=calc(sub);
      const old=env.get(name)||[];
      if(!Array.isArray(old)||!Number.isInteger(index)||index<0||index>=256||Array.isArray(value))
        throw Error('Verwende einen gültigen Listenindex zwischen 0 und 255.');
      const copy=old.slice();
      copy[index]=value;
      put(name,copy);
    } else {
      put(name,value);
      if(quotient && quotient.result===value)division={...quotient,name,row:rows.length};
      else if(division?.name===name)division=null;
      if(value==='')strings.set(name,c.binary||/(?:bin|dual)(?:är|aer|zahl|bits)?$/i.test(name));
      else if(typeof value!=='string')strings.delete(name);
    }
    record(line);
  }
  try {
    while(pc && pc.op!=='end') {
      if(++ticks>10000)throw Error('Der Ablauf wiederholt sich ohne Ende. Prüfe die Pfeile und Schleifen.');
      const r=pc;
      current=r.text;
      pc=r.next;
      switch(r.op) {
        case 'line':
          for(const line of commands(r.text)) {
            if(instruction(line)) {pc=null;break;}
          }
          break;
        case 'if':case 'while':case 'until': {
          const label={if:'Wenn',while:'Solange',until:'Bis'}[r.op];
          const text=testText(r.text);
          const outcome=truth(expression(conditionText(text,defined),read));
          const question=r.op==='if' && /^(?:gibt|ist|sind|bleibt|hat|existiert|liegt|entsteht)\s/i.test(text);
          record(question?text+'?':label+' '+text,'',outcome?'Ja':'Nein');
          pc=outcome?r.yes:r.no;
          break;
        }
        case 'case': {
          const text=r.text.replace(/^(case|fall|switch)\s+/i,'');
          const val=calc(text);
          const other=r.choices.find(e=>/^(%|sonst|default|else)$/i.test(e.label));
          const branch=r.choices.find(e=>e!==other && parts(e.label).some(s=>calc(s)===val))||other;
          record('Fall '+text,'',branch?.label||'Kein Treffer');
          pc=branch?.target??r.next;
          break;
        }
        case 'for': {
          if(!counters.has(r))counters.set(r,forLoop(r.text,calc));
          const loop=counters.get(r);
          const go=loop.values!==undefined ? loop.index<loop.values.length :
            loop.step>0 ? loop.current<=loop.end : loop.current>=loop.end;
          if(loop.values!==undefined) {
            if(go)put(loop.name,loop.values[loop.index++]);
          } else {
            put(loop.name,loop.current);
            loop.current+=loop.step;
          }
          record('Für '+r.text.replace(/^(for|für|fuer|foreach)\s+/i,''),'',go?'Ja':'Nein');
          pc=go?r.yes:r.no;
          if(!go)counters.delete(r);
          break;
        }
        case 'break':record('Schleife verlassen');pc=r.loop.next;counters.delete(r.loop);break;
        case 'forever':pc=r.yes;break;
        case 'skip':break;
        case 'call':throw Error('Unterprogrammaufrufe brauchen eine eigene Implementierung und können hier nicht ausgeführt werden.');
        case 'unsupported':throw Error('Parallel- und Fehlerbehandlungsblöcke werden im Testlauf noch nicht unterstützt.');
        case 'error':current='';throw Error(r.text);
        default:throw Error('Unbekannte Anweisung.');
      }
    }
  } catch(error) {
    if(needed.size || error===empty) {
      // Collect adjacent input statements in a single form when possible.
      const following=new Set();
      while(pc?.op==='line' && !following.has(pc) && following.size<32) {
        following.add(pc);
        const first=commands(pc.text)[0];
        if(!first)break;
        let next;
        try {next=command(first);}catch{break;}
        if(next.kind!=='read')break;
        for(const name of next.names.map(spelling))if(!needed.has(name)&&!initial.has(keyOf(name)))needed.set(name,1);
        pc=pc.next;
      }
      return {needed:[...needed].map(([name,count])=>({name,count}))};
    }
    const line=String(current||'').slice(0,100);
    throw Error((line?'Schritt '+(rows.length+1)+' („'+line+'“). ':'')+error.message);
  }
  if(!rows.length)throw Error('Noch keine ausführbaren Anweisungen. Ergänze die gewählte Quelle oder lade ein Beispiel.');
  if(showRest)columns.push({id:'rem',label:slots.has(names.get('rest'))?'Divisionsrest':'Rest'});
  const finalValue=inserted?{name:inserted,value:display(env.get(inserted))}:null;
  return {columns,rows,requested:[...reads.keys()],finalValue,implicitExit:source==='pap'?program.implicitExit:null};
}
