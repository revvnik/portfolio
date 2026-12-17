// Expressions are parsed as data. The only callable functions are the ones listed here.
export const identifier=/^[\p{L}_][\p{L}\p{N}_]*$/u;
export function display(v) {
  if(typeof v==='boolean')return v?'wahr':'falsch';
  if(typeof v==='number')return String(Number(v.toPrecision(14))).replace('.',',');
  if(Array.isArray(v))return '['+v.map(display).join(', ')+']';
  return String(v);
}

const closingQuote={'"':'"',"'":"'",'„':'“','“':'”','«':'»','‘':'’'};
export function parts(text,separators=',;') {
  return splitLine(text,separators).items;
}

// Delimiters in strings, calls and lists are data, not statement boundaries.
export function splitLine(text,separators=';') {
  let comment='';
  const values=[];
  let quote='',depth=0,start=0;
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(quote) {
      if(c==='\\')i++;
      else if(c===quote)quote='';
    } else if(closingQuote[c])quote=closingQuote[c];
    else if(c==='('||c==='['||c==='{')depth++;
    else if(c===')'||c===']'||c==='}')depth--;
    else if(!depth && separators.includes(c)) {
      values.push(text.slice(start,i).trim());
      start=i+1;
    } else if(c==='#' || c==='/'&&text[i+1]==='/') {
      comment=text.slice(i+(c==='#'?1:2)).trim();
      text=text.slice(0,i);
      break;
    }
  }
  values.push(text.slice(start).trim());
  return {items:values,comment};
}

function check(v) {
  if(typeof v==='number' && !Number.isFinite(v))throw Error('Das Ergebnis ist keine endliche Zahl.');
  if(typeof v==='string' && v.length>4096)throw Error('Ein Text ist für den Testlauf zu lang.');
  if(Array.isArray(v) && (v.length>256||v.some(Array.isArray)))throw Error('Nur einfache Listen mit bis zu 256 Werten sind möglich.');
  return v;
}
const numeric=v=>{
  if(typeof v==='number')return v;
  if(typeof v==='string' && v.trim() && Number.isFinite(Number(v.replace(',','.'))))return Number(v.replace(',','.'));
  throw Error('Für diese Rechnung wird eine Zahl benötigt.');
};
export function truth(v) {
  if(typeof v==='boolean'||typeof v==='number')return !!v;
  if(/^(wahr|true|ja)$/i.test(v))return true;
  if(/^(falsch|false|nein)$/i.test(v))return false;
  throw Error('Die Bedingung muss wahr oder falsch ergeben.');
}
function call(name,args) {
  const key=name.toLowerCase();
  const [x,y]=args;
  if(['länge','laenge','length','len','size'].includes(key) && args.length===1 && (Array.isArray(x)||typeof x==='string'))return x.length;
  if(['text','str','string'].includes(key) && args.length===1)return display(x);
  if(['zahl','real','float'].includes(key) && args.length===1)return numeric(x);
  const unary={abs:Math.abs,betrag:Math.abs,wurzel:Math.sqrt,sqrt:Math.sqrt,sin:Math.sin,cos:Math.cos,tan:Math.tan,
    int:Math.trunc,ganzzahl:Math.trunc,floor:Math.floor,abrunden:Math.floor,ceil:Math.ceil,aufrunden:Math.ceil,
    log:Math.log10,ln:Math.log,exp:Math.exp};
  if(Object.prototype.hasOwnProperty.call(unary,key) && args.length===1)return unary[key](numeric(x));
  if(['round','runden'].includes(key) && (args.length===1 || args.length===2)) {
    const f=10**numeric(y??0);
    return Math.round(numeric(x)*f)/f;
  }
  if(key==='min' || key==='max') {
    const values=args.length===1 && Array.isArray(x)?x:args;
    return Math[key](...values.map(numeric));
  }
  if(['potenz','pow'].includes(key)&&args.length===2)return numeric(x)**numeric(y);
  throw Error('Unbekannte Funktion oder falsche Argumente bei „'+name+'“.');
}

const precedence=new Map([
  ['oder',1],['or',1],['||',1],['∨',1],['xor',2],['und',3],['and',3],['&&',3],['∧',3],
  ...['=','==','!=','<>','≠','<','>','<=','>=','≤','≥'].map(c=>[c,4]),
  ['+',5],['-',5],['*',6],['·',6],['×',6],['/',6],['÷',6],[':',6],['div',6],['mod',6],['%',6],['^',8],['**',8]
]);
function binary(op,a,b) {
  switch(op) {
    case 'xor':return truth(a)!==truth(b);
    case '=':case '==':return a===b;
    case '!=':case '<>':case '≠':return a!==b;
    case '<':return a<b;
    case '>':return a>b;
    case '≤':case '<=':return a<=b;
    case '≥':case '>=':return a>=b;
    case '+':return typeof a==='string'||typeof b==='string'?display(a)+display(b):numeric(a)+numeric(b);
    case '-':return numeric(a)-numeric(b);
    case '·':case '×':case '*':return numeric(a)*numeric(b);
    case '**':case '^':return numeric(a)**numeric(b);
    default:
      if(numeric(b)===0)throw Error('Division durch null.');
      if(op==='mod'||op==='%')return numeric(a)%numeric(b);
      if(op==='div')return Math.trunc(numeric(a)/numeric(b));
      return numeric(a)/numeric(b);
  }
}

function tokens(text) {
  const items=[];
  if(text.length>4096)throw Error('Der Ausdruck ist zu lang.');
  const commas=!/[\p{L}_]\s*\(|[\[{]/u.test(text);
  const decimal=/\d+,\d+(?:[eE][+-]?\d+)?/y;
  const simple=/\s+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[\p{L}_][\p{L}\p{N}_]*|<=|>=|<>|!=|==|\*\*|&&|\|\||./uy;
  for(let i=0;i<text.length;){
    const quote=closingQuote[text[i]];
    if(quote) {
      let value='';
      for(i++;i<text.length && text[i]!==quote;i++){
        if(text[i]==='\\' && i+1<text.length)i++;
        value+=text[i];
      }
      if(i>=text.length)throw Error('Das schließende Anführungszeichen fehlt.');
      i++;
      items.push({literal:value});
    } else {
      decimal.lastIndex=i;
      const number=commas && decimal.exec(text);
      if(number) {
        i=decimal.lastIndex;
        items.push(number[0].replace(',','.'));
        if(items.length>512)throw Error('Bitte teile den Ausdruck in kleinere Schritte.');
        continue;
      }
      simple.lastIndex=i;
      const m=simple.exec(text);
      if(!m)throw Error('Ungültiges Zeichen im Ausdruck.');
      i=simple.lastIndex;
      if(/^\s/.test(m[0]))continue;
      items.push(m[0]==='−'?'-':m[0]);
    }
    if(items.length>512)throw Error('Bitte teile den Ausdruck in kleinere Schritte.');
  }
  return items;
}

// Both the trace and the Python renderer consume this tree. Parsing never
// executes functions or resolves identifiers, even on an inactive branch.
export function parseExpression(source) {
  const list=tokens(String(source).trim());
  let i=0;
  function expect(t) { if(list[i++]!==t)throw Error('„'+t+'“ fehlt im Ausdruck.'); }
  function args(close) {
    const result=[];
    if(list[i]!==close)while(true) {
      result.push(parse(0));
      if(list[i]!==',' && list[i]!==';')break;
      i++;
    }
    expect(close);
    return result;
  }
  function parse(min) {
    const t=list[i++];
    if(t===undefined)throw Error('Der Ausdruck ist unvollständig.');
    const key=typeof t==='string'?t.toLowerCase():'';
    let node;
    if(typeof t==='object')node={kind:'literal',value:t.literal};
    else if(t==='('){node=parse(0);expect(')');}
    else if(t==='[' || t==='{')node={kind:'list',args:args(t==='['?']':'}')};
    else if(t==='+'||t==='-')node={kind:'unary',op:t,arg:parse(7)};
    else if(['not','nicht','!','¬'].includes(key))node={kind:'unary',op:'not',arg:parse(4)};
    else if(['wahr','true','falsch','false'].includes(key))node={kind:'literal',value:key==='true'||key==='wahr'};
    else if(/^[.\d]/.test(t) && t!=='.')node={kind:'literal',value:check(Number(t)),raw:t};
    else if(identifier.test(t)) {
      if(list[i]==='(') {i++;node={kind:'call',name:t,args:args(')')};}
      else node={kind:'name',name:t};
    } else throw Error('Unerwartetes Zeichen „'+t+'“.');
    while(list[i]==='[') {
      i++;
      node={kind:'index',base:node,index:parse(0)};
      expect(']');
    }
    while(i<list.length) {
      const op=String(list[i]).toLowerCase();
      const prec=precedence.get(op);
      if(!prec || prec<min)break;
      i++;
      node={kind:'binary',op,left:node,right:parse(prec===8?prec:prec+1)};
    }
    return node;
  }
  const tree=parse(0);
  if(i<list.length)throw Error('Unerwarteter Text ab „'+(list[i].literal??list[i])+'“.');
  return tree;
}

export function expression(source,read,onDivision) {
  function evaluate(n) {
    switch(n.kind) {
      case 'literal':return check(n.value);
      case 'name':return /^(π|pi)$/i.test(n.name)?Math.PI:check(read(n.name));
      case 'list':return check(n.args.map(evaluate));
      case 'call':return check(call(n.name,n.args.map(evaluate)));
      case 'unary': {
        const value=evaluate(n.arg);
        return n.op==='not'?!truth(value):numeric(value)*(n.op==='-'?-1:1);
      }
      case 'index': {
        const base=evaluate(n.base),index=evaluate(n.index);
        if(!(Array.isArray(base)||typeof base==='string')||!Number.isInteger(index)||index<0||index>=base.length)
          throw Error('Ungültiger Listenindex.');
        return check(base[index]);
      }
      case 'binary': {
        const a=evaluate(n.left);
        if(precedence.get(n.op)===1)return truth(a)||truth(evaluate(n.right));
        if(precedence.get(n.op)===3)return truth(a)&&truth(evaluate(n.right));
        const b=evaluate(n.right),value=check(binary(n.op,a,b));
        if(onDivision && ['/',':','÷','div'].includes(n.op)) {
          const dividend=numeric(a),divisor=numeric(b);
          onDivision({dividend,divisor,remainder:dividend%divisor,result:value});
        }
        return value;
      }
    }
  }
  return evaluate(parseExpression(source));
}

export function parseInput(text) {
  const raw=text.trim();
  if(/^[-+]?(?:\d+[.,]?\d*|[.,]\d+)(?:e[+-]?\d+)?$/i.test(raw))return check(Number(raw.replace(',','.')));
  if(/^(true|wahr|false|falsch)$/i.test(raw))return /^(true|wahr)$/i.test(raw);
  if(closingQuote[raw[0]] || /^[\[{]/.test(raw))return expression(raw,()=>{throw Error('Text in Listen bitte in Anführungszeichen setzen.');});
  return check(raw);
}
