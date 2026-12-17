import { owns,isLeave } from './model.js';
import { readGraph } from './sync.js';
import { parts, identifier, expression, truth, display, parseInput } from './expression.js';
import { papProgram, structuredProgram, parsePseudocode, testText, counterSpec } from './program.js';

export const sources={pap:'PAPDesigner',nsd:'Structorizer',manual:'Pseudocode',table:'Tabellenzeilen'};
const maxRows=1000;
const maxCells=256000;
const empty=Symbol('missing input');
const inputPattern=/^(?:input|eingabe|lies|lese|read|einlesen|e(?=:))\b\s*:?\s*/i;
const outputPattern=/^(?:output|ausgabe|print|schreibe|gib aus|write|a(?=:))\b\s*:?\s*/i;
const variable=/^([\p{L}_][\p{L}\d_]*)(?:\[(.+)\])?\s*(←|<-|:=|=(?!=)|\+=|-=|\*=|\/=)\s*(.+)$/u;
const unwrap=s=>s[0]==='('&&s.endsWith(')')?s.slice(1,-1).trim():s;

function inputNames(line) {
  let s=line.trim();
  if(inputPattern.test(s))s=unwrap(s.replace(inputPattern,''));
  else if(/\s+einlesen$/i.test(s))s=s.replace(/\s+einlesen$/i,'');
  else return null;
  s=s.replace(/^(?:"[^"]*"|„[^“]*“|'[^']*')\s*,?\s*/,'');
  const names=s.split(/[,;\s]+/).filter(Boolean);
  if(!names.length || !names.every(n=>identifier.test(n)))throw Error('Nenne die Eingabevariable, z. B. „Eingabe zahl“.');
  return names;
}
function commands(text) {
  return text.split(/\r?\n/).flatMap(line=>parts(line,';')).filter(Boolean);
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
  let current='', ticks=0, size=0;
  // Disabled compound statements and break/continue apply to a whole scope.
  // Read that scope from the arrows before running a PAP containing either.
  let pc;
  if(source==='pap' && program.nodes.some(n=>n.disabled || n.nsdType==='jump' || n.type==='process' && isLeave(n.text))) {
    const {file,draft}=readGraph(program);
    if(draft)throw Error('Verbinde zuerst den PAP vollständig, damit Sprünge und deaktivierte Zweige eindeutig sind.');
    pc=structuredProgram(file);
  } else pc=source==='pap'?papProgram(program):structuredProgram(source==='nsd'?program:parsePseudocode(program));
  function put(name,value) {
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
  function ask(name) {
    const index=reads.get(name)||0;
    reads.set(name,index+1);
    const raw=owns(inputs,name)?inputs[name]:'';
    const token=parts(String(raw),';')[index];
    if(!token) {
      needed.set(name,index+1);
      return 0; // collect the rest of the inputs in this statement before stopping
    }
    return parseInput(token);
  }
  const read=name=>env.has(name)?env.get(name):put(name,ask(name));
  const calc=text=>expression(text,read);
  function record(step,output='',result='') {
    if(needed.size)throw empty;
    if(rows.length>=maxRows)throw Error('Nach 1.000 Schritten abgebrochen. Prüfe die Abbruchbedingung der Schleife.');
    const cells={step,output,note:result};
    for(const [name,value] of env)cells[slots.get(name)]=display(value);
    for(const v of Object.values(cells))size+=v.length;
    if(size>maxCells)throw Error('Der Testlauf enthält zu viele Daten. Nutze kleinere Eingaben.');
    rows.push({cells});
  }
  function instruction(line) {
    current=line;
    if(/^(?:#|\/\/)/.test(line))return;
    const names=inputNames(line);
    if(names) {
      for(const name of names)put(name,ask(name));
      record('Eingabe '+names.join(', '));
      return;
    }
    if(outputPattern.test(line)) {
      const arg=unwrap(line.replace(outputPattern,'').trim());
      const fields=/^[+-]?\d+,\d+$/.test(arg)?[arg]:parts(arg);
      const output=arg?fields.map(t=>display(calc(t))).join(' '):'';
      record('Ausgabe '+arg,output);
      return;
    }
    const ret=/^(?:return|rückgabe|exit|stopp|stop|ende)(?:\s+(.+))?$/i.exec(line);
    if(ret) {
      record(line,ret[1]?display(calc(ret[1])):'');
      return true;
    }
    const expanded=line.replace(/^([\p{L}_][\p{L}\d_]*)\s*(\+\+|--)$/u,(_,name,op)=>name+' '+op[0]+'= 1');
    const m=variable.exec(expanded);
    if(!m)throw Error('Erwartet wird eine Zuweisung wie „x ← x + 1“, eine Eingabe oder eine Ausgabe.');
    const [,name,sub,op,rhs]=m;
    const expr=['+=','-=','*=','/='].includes(op)?name+(sub?'['+sub+']':'')+' '+op[0]+' ('+rhs+')':rhs;
    const value=/^(?:input|eingabe|read)\s*\(.*\)$/i.test(expr)?ask(name):calc(expr);
    if(sub) {
      const index=calc(sub);
      const old=env.get(name)||[];
      if(!Array.isArray(old)||!Number.isInteger(index)||index<0||index>=256||Array.isArray(value))
        throw Error('Verwende einen gültigen Listenindex zwischen 0 und 255.');
      const copy=old.slice();
      copy[index]=value;
      put(name,copy);
    } else put(name,value);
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
          const outcome=truth(calc(text));
          record(label+' '+text,'',outcome?'Ja':'Nein');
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
        if(!first || !inputPattern.test(first))break;
        let names;
        try {names=inputNames(first);}catch{break;}
        for(const name of names)if(!needed.has(name)&&!owns(inputs,name))needed.set(name,1);
        pc=pc.next;
      }
      return {needed:[...needed].map(([name,count])=>({name,count}))};
    }
    const line=String(current||'').slice(0,100);
    throw Error((line?'Schritt '+(rows.length+1)+' („'+line+'“). ':'')+error.message);
  }
  if(!rows.length)throw Error('Noch keine ausführbaren Anweisungen. Ergänze die gewählte Quelle oder lade ein Beispiel.');
  return {columns,rows,requested:[...reads.keys()]};
}
