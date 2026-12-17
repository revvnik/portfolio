// German classroom notation. Only recognised commands produce actions.
// All operands still go through the bounded expression evaluator.
import { identifier, parts, splitLine } from './expression.js';

export const keyOf=name=>name.normalize('NFC').toLowerCase().replace(/ß/g,'ss');
const clean=s=>s.normalize('NFC').trim().replace(/[.?!]\s*$/u,'').trim();
const verb=s=>s.replace(/^bitte\s+/i,'').replace(/^(\S+)\s+Sie\s+/i,'$1 ');
const literalPattern=/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|„[^“]*“|“[^”]*”|«[^»]*»|‘[^’]*’/gu;
export const plainText=text=>text.replace(literalPattern,s=>'_'.repeat(s.length));
function unwrap(s) {
  if(!s.startsWith('(') || !s.endsWith(')'))return s;
  let depth=0;
  for(const ch of plainText(s.slice(1,-1))) {
    if(ch==='(')depth++;
    if(ch===')' && --depth<0)return s;
  }
  return depth===0?s.slice(1,-1).trim():s;
}
const descriptor=/^(?:d(?:ie|as|er|en|em|es)|ein(?:e|en|er|em|es)?|positiv(?:e|en|er|es)?|negativ(?:e|en|er|es)?|ganzzahlig(?:e|en|er|es)?|ganz(?:e|en|er|es)|numerisch(?:e|en|er|es)?|nat(?:ü|ue)rlich(?:e|en|er|es)?|leere[nrs]?|variable[n]?|wert(?:e|en|es)?|zahl(?:en)?|z(?:ä|ae)hler|z(?:ä|ae)hlvariable|eingabe(?:wert)?|ergebnis|summe|text|zeichenkette|string|dezimalzahl|bin(?:ä|ae)rzahl|dualzahl|hexadezimalzahl|ganzzahl|kommazahl|eingabevariable|ausgabevariable|restwert|integer|int|float|double|real|boolean|bool|str|gleitkommazahl)$/iu;
function target(s) {
  const words=s.trim().replace(/:\s*/g,' ').trim().split(/\s+/);
  const last=words.pop();
  if(identifier.test(last) && words.every(w=>descriptor.test(w)))return last;
}
const single=s=>target(s)||s.trim();
const readPrefix=/^(?:eingabe|input|lese ein|scan|accept|einlesen|lesen?|liest?|read|eingeben|abfragen?|erfassen?|e(?=:))(?=\s|[:(]|$)\s*:?\s*/i;
const writePrefix=/^(?:ausgabe|ausgeben|output|print|display|writeln|schreib(?:e|en)?|gib\s+aus|zeigen?|drucken?|write|anzeige|a(?=:))(?=\s|[:(]|$)\s*:?\s*/i;

// A PAP input/output symbol supplies the verb when its label is just a name.
function payload(text,kind,forced=false) {
  let s=verb(clean(text));
  const read=kind==='input';
  const prefix=read?readPrefix:writePrefix;
  const suffix=read?/\s+(?:eingeben|einlesen|erfassen|abfragen)$/i:/\s+(?:ausgeben|anzeigen|ausdrucken)$/i;
  const imperative=read?/^(?:gib|geb[e]?|geben)\s+(.+)\s+ein$/i:/^(?:gib|geb[e]?|geben)\s+(.+)\s+aus$/i;
  const match=imperative.exec(s);
  if(match)s=match[1];
  else if(prefix.test(s)) {
    const original=s;
    s=s.replace(prefix,'');
    if(/^(?:lese|lies|erfass)/i.test(original))s=s.replace(/\s+ein$/i,'');
    if(/^zeige/i.test(original))s=s.replace(/\s+an$/i,'');
  } else if(!suffix.test(s) && !forced)return null;
  s=unwrap(s.replace(suffix,'').trim()).replace(/^(?:von|f(?:ü|ue)r)(?:\s+|\s*:\s*)/i,'').trim();
  if(read)s=s.replace(/^(?:"(?:\\.|[^"\\])*"|„[^“]*“|“[^”]*”|'[^']*'|«[^»]*»)\s*[,;]?\s*/,'')
    .replace(/^(?:in|als)\s+/i,'')
    .replace(/\s+(?:vom\s+(?:benutzer|nutzer|anwender)|(?:über|ueber|per|mit)\s+(?:die\s+)?tastatur)$/i,'')
    .replace(/^(?:\d+|zwei|drei|vier|fünf|fuenf)\s+(?:ganze\s+|positiv[e]?\s+)?(?:zahlen|variablen|werte)[: ]+\s*/i,'');
  else s=s.replace(/\s+als\s+(?:ergebnis|ausgabe|wert|text|zahl|wurzel)$/i,'');
  return s.trim();
}

function inputCommand(line,forced=false) {
  const s=payload(line,'input',forced);
  if(s===null)return null;
  const names=[],types=[];
  for(let entry of s.split(/\s*(?:[,;&]|\s+(?:und|sowie)\s+)\s*/i)) {
    const type=inputType(entry);
    entry=entry.trim().replace(/^von\s+/i,'')
      .replace(/(?:\s*\(\s*|:\s*|\s+als\s+)(?:int(?:eger)?|double|float|boolean|bool|real|string|str|text|zeichenkette|zahl|ganzzahl|kommazahl|dezimalzahl|gleitkommazahl)\s*\)?$/i,'');
    const alias=/^(.+?)(?:\s*\(\s*|\s+(?:als|in)\s+)([\p{L}_][\p{L}\d_]*)\s*\)?$/iu.exec(entry);
    const name=alias && target(alias[1])?alias[2]:target(entry);
    const ids=name?[name]:entry.split(/\s+/);
    names.push(...ids);
    types.push(...ids.map(()=>type));
  }
  if(names.length>32 || !names.every(n=>identifier.test(n)))
    throw Error('Nenne die Eingabevariablen, z. B. „Eingabe von x und y“.');
  const prompt=/"(?:\\.|[^"\\])*"|„[^“]*“|“[^”]*”|'[^']*'|«[^»]*»/.exec(line)?.[0];
  const labels=names.map((n,i)=>types[i] && types[i]!==inputType(n)?
    n+' ('+({str:'String',bool:'Boolean'}[types[i]]||types[i])+')':n);
  return {kind:'read',names,types,prompt,label:(prompt?prompt+', ':'')+labels.join(', ')};
}
// Keep explicit types and the original input prompt when transferring a
// statement through the diagram formats. Bare inputs use the consumer's type.
function inputType(text) {
  const hint=text.replace(/"(?:\\.|[^"\\])*"|„[^“]*“|“[^”]*”|'[^']*'/g,'');
  if(/\b(?:float|double|real|kommazahl|dezimalzahl|gleitkommazahl)\b/i.test(hint))return 'float';
  if(/\b(?:int|integer|ganzzahl|ganze[nr]?\s+zahl|ganzzahlige[nr]?)\b/i.test(hint))return 'int';
  if(/\b(?:string|zeichenkette|text|str)\b/i.test(hint))return 'str';
  if(/\b(?:boolean|bool)\b/i.test(hint))return 'bool';
}
function outputArg(line,forced=false) {
  const s=payload(line,'output',forced);
  if(s===null)return null;
  const list=s.split(/\s+und\s+/i);
  if(list.length>1 && /^(?:ausgabe\s+von|gib\s+)|\s+ausgeben$/i.test(line) &&
    list.every(v=>target(v) || /^(?:"[^"]*"|„[^“]*“|'[^']*')$/.test(v)))
    return list.map(single).join(', ');
  // Typical school captions such as „Keine ganzzahlige Wurzel ausgeben“.
  if(/^(?:kein(?:e|en|er|es)?|fehler|ungültig(?:e|er|es)?|ungueltig(?:e|er|es)?)\s+[\p{L} ]+$/iu.test(s))
    return JSON.stringify(s);
  return single(s);
}
export function ioStatement(kind,text) {
  if(text.length>4096)return kind.toUpperCase()+' '+text;
  if(kind==='output')return 'OUTPUT '+outputArg(text,true);
  try {return 'INPUT '+inputCommand(text,true).label;}
  catch {return 'INPUT '+text.trim();}
}

// Protect quoted text, including its case, punctuation and spaces, while
// translating operators in surrounding expressions.
function outsideQuotes(s,transform) {
  let result='',last=0;
  for(const hit of s.matchAll(literalPattern)) {
    result+=transform(s.slice(last,hit.index))+hit[0];
    last=hit.index+hit[0].length;
  }
  return result+transform(s.slice(last));
}
const numbers=['null','eins','zwei','drei','vier','fünf','sechs','sieben','acht','neun','zehn'];
export function wording(text,defined=()=>false) {
  const operation=/^(?:(?:die|das|der|den)\s+)?(summe|differenz|produkt|quotient(?:en)?|rest)\s+(?:von|aus)\s+(.+?)\s+(?:und|mit)\s+(.+)$/i.exec(text);
  if(operation) {
    const op=({summe:'+',differenz:'-',produkt:'*',rest:'MOD'})[keyOf(operation[1])]||'/';
    text='('+operation[2]+') '+op+' ('+operation[3]+')';
  }
  return outsideQuotes(text,s=>s
    .replace(/\b(?:ist|sind)\s+(?=[<>=≠≤≥!]|(?:nicht\s+)?(?:gleich|gr(?:ö|oe)(?:ß|ss)er|kleiner|mindestens|maximal|h(?:ö|oe)chstens|ungleich)\b)/giu,'')
    .replace(/\bnicht\s+kleiner(?:\s+als)?\b/gi,'>=')
    .replace(/\bnicht\s+gr(?:ö|oe)(?:ß|ss)er(?:\s+als)?\b/giu,'<=')
    .replace(/\b(?:gr(?:ö|oe)(?:ß|ss)er(?:\s+als)?\s+(?:oder\s+)?gleich(?:\s+(?:wie|als))?|mindestens)\b/giu,'>=')
    .replace(/\b(?:kleiner(?:\s+als)?\s+(?:oder\s+)?gleich(?:\s+(?:wie|als))?|h(?:ö|oe)chstens|maximal)\b/giu,'<=')
    .replace(/\bgr(?:ö|oe)(?:ß|ss)er(?:\s+als)?\b/giu,'>')
    .replace(/\bkleiner(?:\s+als)?\b/giu,'<')
    .replace(/\b(?:ungleich|nicht\s+gleich)\b/gi,'!=')
    .replace(/\b(?:gleich(?:\s+wie)?|entspricht|ist)\b/gi,'=')
    .replace(/\b(?:plus|addiert\s+mit)\b/gi,'+').replace(/\bminus\b/gi,'-')
    .replace(/\b(?:mal|multipliziert\s+mit)\b/gi,'*')
    .replace(/\bganzzahlig\s+(?:geteilt\s+)?durch\b/gi,' DIV ')
    .replace(/\b(?:geteilt\s+|dividiert\s+)?durch\b/gi,'/')
    .replace(/\bmodulo\b/gi,'MOD').replace(/\bhoch\b/gi,'^')
    .replace(/\b(?:null|eins|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn)\b/giu,
      word=>defined(word)?word:String(numbers.indexOf(word.toLowerCase().replace('fuenf','fünf'))))
    .replace(/\b(?:quadrat)?wurzel\s+aus\s+([\p{L}\d_]+)/giu,'sqrt($1)')
    .replace(/\b(?:länge|laenge)\s+(?:von|der)\s+([\p{L}\d_]+)/giu,'Länge($1)')
  ).trim();
}

export function conditionText(raw,defined,depth=0) {
  if(raw.length>4096 || depth>32)throw Error('Bitte teile die Bedingung in kleinere Prüfungen auf.');
  const s=clean(raw).replace(/^(?:pr(?:ü|ue)fe|teste)\s+/i,'').replace(/^ob\s+/i,'')
    .replace(/^(?:ist|sind)\s+/i,'').replace(/^(?:die|der|das)\s+/i,'').trim();
  // A PAP return on "Ja" is negated in a generated repeat-until loop.
  const negated=/^(?:nicht|not|!)\s*\((.*)\)$/i.exec(s);
  if(negated)return 'NICHT ('+conditionText(negated[1],defined,depth+1)+')';
  const rest=/^(?:(?:gibt\s+es|bleibt|existiert|hat\s+(?:die\s+division|es)|liegt|entsteht)\s+)?(?:(?:k?ein(?:en)?)\s+)?(?:ganzzahlige[nr]?\s+)?(?:divisions)?rest(?:\s+(?:ungleich\s+null|vorhanden|(?:ü|ue)brig|vor|gegeben|da|entstanden))?$/i;
  if(rest.test(s))return /\bkein/i.test(s)?'Rest = 0':'Rest ≠ 0';
  if(/^ohne\s+rest$/i.test(s))return 'Rest = 0';
  const equality=/^([\p{L}_][\p{L}\d_]*)\s+((?:[+-]?\d+(?:[.,]\d+)?|null|wahr|falsch|true|false))$/iu.exec(s);
  if(equality && /^(?:ist|sind)\s+/i.test(raw.trim()))return equality[1]+' = '+wording(equality[2],defined);
  const divisible=/^(.+?)\s+(?:ist\s+)?(nicht\s+)?(?:(?:ohne\s+rest|glatt|restlos)\s+)?durch\s+(.+?)\s+(?:restlos\s+)?teilbar$/i.exec(s);
  const multiple=divisible || /^(.+?)\s+(?:ist\s+)?(k)?ein\s+vielfaches\s+von\s+(.+)$/i.exec(s);
  if(multiple)return '('+single(multiple[1])+') MOD ('+wording(multiple[3],defined)+') '+(multiple[2]?'≠':'=')+' 0';
  const property=/^(.+?)\s+(?:ist\s+)?(nicht\s+)?(?:eine\s+)?(gerade|ungerade|positiv|negativ|leer|ganzzahlig|ganze)(?:e?\s+zahl)?$/i.exec(s);
  if(property) {
    const name=single(property[1]);
    const ops={gerade:' MOD 2 = 0',ungerade:' MOD 2 ≠ 0',positiv:' > 0',negativ:' < 0',leer:' = ""'};
    const condition=name+(ops[property[3].toLowerCase()]||' MOD 1 = 0');
    return property[2]?'NICHT ('+condition+')':condition;
  }
  return wording(s,defined).replace(/^(?:variable|zahl|wert)\s+([\p{L}_][\p{L}\d_]*)\s*(?=[<>=≤≥≠!])/iu,'$1 ');
}

const emptyText=/^(?:leer|(?:(?:eine|einen|ein)\s+)?leere[nsr]?\s+(?:zeichenkette|text|string))$/i;
const assignment=/^([\p{L}_][\p{L}\d_]*)(?:\[(.+)\])?\s*(←|<-|:=|=(?!=)|\+=|-=|\*=|\/=|%=|\^=)\s*(.+)$/u;
const assign=(name,expr,sign='=',extra={})=>({kind:'assign',name,expr,sign,...extra});
function setting(s) {
  const patterns=[
    /^(?:setz(?:e|en)?|stell(?:e|en)?|initialisier(?:e|en)?|beleg(?:e|en)?|leg[e]?)\s+(.+?)\s+(?:auf|mit|gleich|als|zu)\s+(.+?)(?:\s+fest)?$/i,
    /^(.+?)\s+(?:auf|mit|gleich)\s+(.+?)\s+(?:setzen|stellen|initialisieren|belegen|festlegen)$/i,
    /^(?:weis[e]?|weisen)\s+(.+?)\s+(?:den\s+)?wert\s+(.+?)\s+zu$/i,
    /^(?:weis[e]?|weisen)\s+(\S+)\s+(.+?)\s+zu$/i,
    /^(.+?)\s+(?:bekommt|erh(?:ä|ae)lt|wird\s+gesetzt\s+auf|wird\s+auf)\s+(?:den\s+wert\s+)?(.+?)(?:\s+gesetzt)?$/i
  ];
  for(const pattern of patterns) {
    const m=pattern.exec(s);
    if(!m)continue;
    const name=target(m[1]);
    if(!name)continue;
    let rhs=m[2].replace(/^(?:den\s+wert(?:\s+von)?|wert\s+von|wert(?=\s+(?:\d|"|„|')))\s+/i,'');
    if(emptyText.test(rhs))rhs='""';
    return assign(name,rhs,'=',{binary:/\b(?:bin(?:ä|ae)rzahl|dualzahl)\b/i.test(m[1])});
  }
  const store=/^(?:speicher[e]?|schreib[e]?|lege)\s+(.+?)\s+(?:in|unter)\s+(.+?)(?:\s+ab)?$/i.exec(s);
  const into=store || /^(.+?)\s+(?:in|unter)\s+(.+?)\s+(?:speichern|schreiben|ablegen)$/i.exec(s);
  if(into && target(into[2]))return assign(target(into[2]),into[1]);
}
const actions=[
  ['+=','erh(?:ö|oe)h(?:e|en)?|inkrementier(?:e|en)?|hochz(?:ä|ae)hlen|hochsetzen','um'],
  ['-=','verringer(?:e|n)?|reduzier(?:e|en)?|dekrementier(?:e|en)?|verminder(?:e|n)?|erniedrig(?:e|en)?|herunterz(?:ä|ae)hlen|herabsetzen','um'],
  ['*=','multiplizier(?:e|en)?','mit'],
  ['/=','teil(?:e|en)?|dividier(?:e|en)?','durch']
].map(([sign,op,prep])=>({
  sign,
  first:new RegExp('^(?:'+op+')\\s+(.+?)(?:\\s+'+prep+'\\s+(.+))?$','i'),
  last:new RegExp('^(.+?)(?:\\s+'+prep+'\\s+(.+?))?\\s+(?:'+op+')$','i')
}));
function arithmetic(s) {
  for(const {sign,first,last} of actions) {
    const m=first.exec(s)||last.exec(s);
    if(!m)continue;
    const integral=sign==='/=' && /\bganzzahlig\b/i.test(m[1]);
    const name=target(m[1].replace(/\s+ganzzahlig$/i,''));
    if(!name || !m[2] && ['*=','/='].includes(sign))continue;
    return assign(name,m[2]||'1',sign,{integral});
  }
  const passive=/^(.+?)\s+wird\s+um\s+(.+?)\s+(erhöht|erhoeht|verringert|vermindert|reduziert)$/i.exec(s);
  if(passive && target(passive[1]))return assign(target(passive[1]),passive[2],/^er/i.test(passive[3])?'+=':'-=');
  const count=/^z(?:ä|ae)hl[e]?\s+(.+?)(?:\s+um\s+(.+?))?\s+(hoch|weiter|runter|herunter|zurück|zurueck)$/i.exec(s);
  if(count && target(count[1]))return assign(target(count[1]),count[2]||'1',/^(?:hoch|weiter)$/i.test(count[3])?'+=':'-=');
  const plus=/^(?:addier[e]?|addieren|z(?:ä|ae)hle)\s+(.+?)\s+(?:zu|auf)\s+(.+?)(?:\s+hinzu)?$/i.exec(s) ||
    /^(.+?)\s+zu\s+(.+?)\s+(?:hinzu)?addieren$/i.exec(s);
  if(plus && target(plus[2]))return assign(target(plus[2]),plus[1],'+=');
  const minus=/^(?:subtrahiere|zieh[e]?)\s+(.+?)\s+von\s+(.+?)(?:\s+ab)?$/i.exec(s) ||
    /^(.+?)\s+von\s+(.+?)\s+(?:subtrahieren|abziehen)$/i.exec(s);
  if(minus && target(minus[2]))return assign(target(minus[2]),minus[1],'-=');
  const twice=/^(verdopp(?:le|ele)|halbiere|quadriere)\s+(.+)$/i.exec(s);
  const suffix=/^(.+?)\s+(verdoppeln|halbieren|quadrieren)$/i.exec(s);
  if(twice || suffix) {
    const op=twice?twice[1]:suffix[2],name=target(twice?twice[2]:suffix[1]);
    if(name)return assign(name,'2',/^halb/i.test(op)?'/=':/^quad/i.test(op)?'^=':'*=');
  }
  const round=/^runde\s+(.+?)(?:\s+(ab|auf))?$/i.exec(s);
  if(round && target(round[1]))return assign(target(round[1]),
    ({ab:'floor',auf:'ceil'}[round[2]?.toLowerCase()]||'round')+'('+target(round[1])+')');
}
function insertion(s) {
  let front=null;
  const t=outsideQuotes(s,part=>part.replace(
    /\b(vorne?|links|am\s+anfang|hinten|rechts|am\s+ende|ans\s+ende)(?:\s+|$)/gi,
    (_,where)=>{front=/^(?:vorn|links|am\s+anfang)/i.test(where);return '';}
  )).trim();
  const m=/^(?:f(?:ü|ue)g[e]?|h(?:ä|ae)ng[e]?|stelle)\s+(.+?)\s+(?:an|in|zu|vor)\s+(.+?)(?:\s+(?:ein|an|voran|hinzu))?$/i.exec(t) ||
    /^(.+?)\s+(?:an|in|zu|vor)\s+(.+?)\s+(?:einf(?:ü|ue)gen|anh(?:ä|ae)ngen|voranstellen|hinzuf(?:ü|ue)gen)$/i.exec(t) ||
    /^(?:f(?:ü|ue)g[e]?\s+)?(.+?)\s+(?:einf(?:ü|ue)gen|ein|anh(?:ä|ae)ngen|voranstellen)$/i.exec(t);
  if(!m || m[2] && !target(m[2]))return;
  if(front===null) {
    if(/\b(?:voran|voranstellen)$|\svor\s/i.test(t))front=true;
    else if(/^(?:hänge|haenge)|anh(?:ä|ae)ngen$/i.test(t))front=false;
  }
  return {kind:'insert',value:m[1].replace(/^(?:(?:die|das)\s+)?(?:ziffer|bit|zeichen)\s+|^eine?\s+(?=\d)/i,''),
    name:m[2] && target(m[2]),front};
}

const initPrefix=/^(?:initialisier(?:e|en|ung)?|initializ(?:e|ing|ation)|initialise|init|deklariere[n]?|deklaration|declare|let|var|const|set|zuweisung|belege[n]?|setzen?|berechne[n]?|bestimme|ermittle|speichere)\b\s*:?\s*/i;
function initialized(s) {
  const body=s.replace(initPrefix,'').replace(/^(?:von|für|fuer)\s+/i,'');
  // Keep the entire RHS, including empty strings, quoted separators and "=".
  const m=/^([^=<>←]+?)\s*(?:←|<-|:=|=(?!=)|\s+(?:auf|mit|gleich|to|be|als))\s*(.+)$/i.exec(body);
  if(!m || body===s && !/^(?:int(?:eger)?|double|float|boolean|bool|string|str|text|ganzzahl|zahl|variable)\s+/i.test(body))return;
  const name=target(m[1]);
  if(!name)return;
  const expr=m[2].replace(/^(?:(?:den\s+)?wert\s+von|den\s+wert)\s+/i,'');
  if(/\s+(?:setzen|stellen|initialisieren|festlegen|belegen)$/i.test(expr))return;
  return assign(name,emptyText.test(expr)?'""':expr,'=',{binary:/\b(?:bin(?:ä|ae)rzahl|dualzahl)\b/i.test(m[1])});
}

// A single block can contain several statements on several lines. Each entry
// keeps its source line for diagnostics and an optional trailing comment.
export function statements(text) {
  const result=[];
  for(const [index,line] of text.replace(/\r\n?/g,'\n').split('\n').entries()) {
    const {items,comment}=splitLine(line);
    const start=result.length;
    const indent=line.match(/^\s*/)[0].replaceAll('\t','    ').length;
    for(const text of items)if(text)result.push({text,line:index+1,indent});
    if(comment) {
      if(result.length===start)result.push({text:'',line:index+1});
      result.at(-1).comment=comment;
    }
  }
  return result;
}

export function command(line) {
  if(line.length>4096)throw Error('Bitte teile die Anweisung in mehrere Schritte auf.');
  const s=verb(clean(line));
  if(!s || /^(#|\/\/)/.test(s))return {kind:'skip'};
  const expanded=s
    .replace(/^(\+\+|--)\s*([\p{L}_][\p{L}\d_]*)$/u,'$2$1')
    .replace(/^([\p{L}_][\p{L}\d_]*)\s*(\+\+|--)$/u,(_,name,op)=>name+' '+op[0]+'= 1');
  const raw=assignment.exec(expanded);
  const init=raw?assign(raw[1],raw[4],raw[3],{sub:raw[2]}):initialized(s);
  if(init) {
    if(!init.sub && ['←','<-',':=','='].includes(init.sign)) {
      const typed=/^(int|float|str|bool)\s*\(\s*((?:eingabe|input|read)\s*\(.*\))\s*\)$/i.exec(init.expr);
      const read=/^(?:input|eingabe|read)\s*\((.*)\)$/i.exec(typed?typed[2]:init.expr);
      if(read) {
        const prompt=read[1].trim();
        if(prompt && (prompt.match(literalPattern)?.[0]!==prompt))throw Error('Setze den Eingabehinweis in Anführungszeichen.');
        return inputCommand('INPUT '+(prompt?prompt+', ':'')+init.name+(typed?' ('+typed[1]+')':''));
      }
    }
    return init;
  }
  const input=inputCommand(s);
  if(input)return input;
  const set=setting(s);
  if(set)return set;
  const arg=outputArg(s);
  if(arg!==null)return {kind:'write',arg};
  const whole=/^(?:den\s+)?(?:ganzzahlige[nr]?\s+(?:anteil|teil|wert|quotient(?:en)?)|vorkommateil|ganzzahl)(?:\s+von\s+(\S+))?\s+(?:übernehmen|uebernehmen|behalten|verwenden|speichern)$/i.exec(s) ||
    /^(?:übernimm|uebernimm|behalte)\s+(?:den\s+)?(?:ganzzahlige[nr]?\s+(?:anteil|teil|wert)|vorkommateil)(?:\s+von\s+(\S+))?$/i.exec(s);
  if(whole && (!whole[1] || identifier.test(whole[1])))return {kind:'whole',name:whole[1]};
  const swap=/^(?:tausche|vertausche)\s+(\S+)\s+(?:und|mit)\s+(\S+)$/i.exec(s);
  if(swap && identifier.test(swap[1]) && identifier.test(swap[2]))return {kind:'swap',name:swap[1],other:swap[2]};
  return arithmetic(s)||insertion(s)||{kind:'unknown'};
}

export function mentionedVariables(lines) {
  const result=new Map();
  function add(name) {if(name && !result.has(keyOf(name)))result.set(keyOf(name),name);}
  for(const line of lines) {
    for(const part of parts(line,';')) {
      const counter=/^\s*(?:für|fuer|for|foreach)\s+(?:jede[srn]?\s+)?([\p{L}_][\p{L}\d_]*)/iu.exec(part);
      if(counter){add(counter[1]);continue;}
      try {
        const c=command(part);
        if(c.names)c.names.forEach(add);
        add(c.name);
        add(c.other);
      } catch {} // Incomplete prose can still be edited on the canvas.
    }
  }
  return [...result.values()];
}
