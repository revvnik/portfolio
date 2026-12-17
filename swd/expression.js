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
    } else if(c==='/'&&text[i+1]==='/') {
      text=text.slice(0,i);
      break;
    }
  }
  values.push(text.slice(start).trim());
  return values;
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

export function expression(source,read,onDivision) {
  // Decimal commas are also accepted outside lists and function arguments.
  const list=tokens(String(source).trim());
  let i=0;
  function expect(t) { if(list[i++]!==t)throw Error('„'+t+'“ fehlt im Ausdruck.'); }
  function args(close,run) {
    const result=[];
    if(list[i]!==close)while(true) {
      result.push(parse(0,run));
      if(list[i]!==',' && list[i]!==';')break;
      i++;
    }
    expect(close);
    return result;
  }
  function parse(min,run) {
    const t=list[i++];
    if(t===undefined)throw Error('Der Ausdruck ist unvollständig.');
    const key=typeof t==='string'?t.toLowerCase():'';
    let value;
    if(typeof t==='object')value=t.literal;
    else if(t==='('){value=parse(0,run);expect(')');}
    else if(t==='[' || t==='{')value=args(t==='['?']':'}',run);
    else if(t==='+'||t==='-') {
      const arg=parse(7,run);
      if(run)value=numeric(arg)*(t==='-'?-1:1);
    } else if(['not','nicht','!','¬'].includes(key)){
      const arg=parse(4,run);
      if(run)value=!truth(arg);
    } else if(['wahr','true','falsch','false'].includes(key))value=key==='true'||key==='wahr';
    else if(/^[.\d]/.test(t) && t!=='.')value=Number(t);
    else if(identifier.test(t)) {
      if(list[i]==='(') {
        i++;
        const values=args(')',run);
        if(run)value=call(t,values);
      } else if(run)value=key==='π'||key==='pi'?Math.PI:read(t);
    } else throw Error('Unerwartetes Zeichen „'+t+'“.');
    while(list[i]==='[') {
      i++;
      const index=parse(0,run);
      expect(']');
      if(run) {
        if(!(Array.isArray(value)||typeof value==='string')||!Number.isInteger(index)||index<0||index>=value.length)
          throw Error('Ungültiger Listenindex.');
        value=value[index];
      }
    }
    if(run)check(value);
    while(i<list.length) {
      const op=String(list[i]).toLowerCase();
      const prec=precedence.get(op);
      if(!prec || prec<min)break;
      i++;
      const skip=run && (prec===1 && truth(value) || prec===3 && !truth(value));
      const rhs=parse(prec===8?prec:prec+1,run&&!skip);
      if(run) {
        const lhs=value;
        value=prec===1||prec===3 ? (skip?truth(value):truth(rhs)) : check(binary(op,value,rhs));
        if(onDivision && ['/',':','÷','div'].includes(op)) {
          const dividend=numeric(lhs),divisor=numeric(rhs);
          onDivision({dividend,divisor,remainder:dividend%divisor,result:value});
        }
      }
    }
    return value;
  }
  const value=parse(0,true);
  if(i<list.length)throw Error('Unerwarteter Text ab „'+(list[i].literal??list[i])+'“.');
  return value;
}

export function parseInput(text) {
  const raw=text.trim();
  if(/^[-+]?(?:\d+[.,]?\d*|[.,]\d+)(?:e[+-]?\d+)?$/i.test(raw))return check(Number(raw.replace(',','.')));
  if(/^(true|wahr|false|falsch)$/i.test(raw))return /^(true|wahr)$/i.test(raw);
  if(closingQuote[raw[0]] || /^[\[{]/.test(raw))return expression(raw,()=>{throw Error('Text in Listen bitte in Anführungszeichen setzen.');});
  return check(raw);
}
