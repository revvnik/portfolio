// Compile the three sources to explicit instruction successors. PAP execution
// follows its actual arrows, including back-edges, never the provisional grid order.
import { isLeave } from './model.js';
import { parts } from './expression.js';

const end={op:'end'};
const failure=text=>({op:'error',text});
const no=/^(nein|n|falsch|false|no|0|else|sonst)$/i;
const yes=/^(ja|j|wahr|true|yes|1|dann)$/i;
export const testText=s=>s.trim().replace(/^(wenn|if|solange|while|bis|until|prüfe)\s+/i,'')
  .replace(/\s+(dann|then|do|wiederhole)$/i,'').replace(/\?$/,'').trim();
const isFor=text=>/^(?:für|fuer|for|foreach)\s|\s(?:bis|to)\s/i.test(text);

export function binaryOrder([first,second]) {
  return no.test(first.label.trim())||yes.test(second.label.trim())?[second,first]:[first,second];
}
export function counterSpec(text) {
  const clean=text.replace(/^(?:für jedes|für|fuer|for|foreach)\s+/i,'').replace(/\s+(do|wiederhole)$/i,'');
  const each=/^([\p{L}_][\p{L}\d_]*)\s+in\s+(.+)$/iu.exec(clean);
  if(each)return {name:each[1],each:each[2]};
  const m=/^([\p{L}_][\p{L}\d_]*)\s*(?:←|<-|:=|=|von)\s*(.+?)\s+(?:bis|to)\s+(.+?)(?:\s+(?:step|schritt(?:weite)?)\s+(.+))?$/iu.exec(clean);
  if(m)return {name:m[1],start:m[2],end:m[3],step:m[4]||'1'};
}

export function papProgram(graph) {
  const nodes=graph.nodes.filter(n=>!['comment','title'].includes(n.type));
  const records=new Map(nodes.map(n=>[n.id,{text:n.text,op:'line',n,edges:[]}]));
  const first=nodes.find(n=>n.type==='start');
  if(!first || nodes.length<3)throw Error('Ergänze zuerst den PAP und verbinde die Blöcke von Start bis Ende.');
  for(const e of graph.edges) {
    if(records.has(e.from) && records.has(e.to))records.get(e.from).edges.push({label:e.label.trim(),target:records.get(e.to)});
  }
  const reachable=new Set([records.get(first.id)]);
  for(const r of reachable)for(const e of r.edges)reachable.add(e.target);
  const loose=nodes.find(n=>!reachable.has(records.get(n.id)) && n.type!=='end');
  if(loose)throw Error('„'+loose.text+'“ ist von Start aus nicht erreichbar. Verbinde die offenen Blöcke.');
  const successor=r=>r.edges.length===1 ? r.edges[0].target :
    failure(r.edges.length ? 'Mehrere Ausgänge bei „'+r.n.text+'“. Ergänze eine Verzweigung.' :
      'Nach „'+r.n.text+'“ fehlt die Verbindung zum nächsten Block.');
  for(const r of records.values()) {
    const {n,edges}=r;
    r.next=successor(r);
    if(n.disabled)r.op='skip';
    else if(n.type==='start'||n.type==='connector')r.op='skip';
    else if(n.type==='end')r.op='end';
    else if(n.type==='decision') {
      if(['parallel','try'].includes(n.nsdType))r.op='unsupported';
      else if(n.nsdType==='case'||edges.length>2){r.op='case';r.choices=edges;}
      else if(edges.length!==2)Object.assign(r,failure('Die Verzweigung „'+n.text+'“ braucht einen Ja- und einen Nein-Pfeil.'));
      else {
        const [positive,negative]=binaryOrder(edges);
        if(no.test(positive.label)||yes.test(negative.label))Object.assign(r,failure('Beschrifte die beiden Ausgänge eindeutig mit Ja und Nein.'));
        else Object.assign(r,{op:'if',yes:positive.target,no:negative.target});
      }
    } else if(n.type==='input')r.text='EINGABE '+n.text.replace(/^(eingabe|input)\s*:?\s+/i,'').replace(/\s+einlesen$/i,'');
    else if(n.type==='output')r.text='AUSGABE '+n.text.replace(/^(ausgabe|output)\s*:?\s+/i,'');
    else if(n.type==='call')r.op='call';
    else if(n.type==='loopStart'||n.type==='loopEnd') {
      const pair=records.get(n.associate);
      if(!pair) {Object.assign(r,failure('Anfang und Ende der Schleife müssen zusammengehören.'));continue;}
      const head=n.type==='loopStart'?r:pair,tail=n.type==='loopEnd'?r:pair;
      const repeat=tail.n.text.trim()!=='' && !head.n.text.trim();
      if(r===head) {
        if(repeat)r.op='skip';
        else if(!n.text.trim()){r.op='skip';}
        else {
          r.op=n.nsdType==='for'||isFor(n.text)?'for':'while';
          r.yes=successor(head);
          r.no=successor(tail);
        }
      } else if(repeat) {
        r.op='until';
        r.yes=successor(tail);
        r.no=successor(head);
      } else {r.op='skip';r.next=head;}
    }
  }
  return records.get(first.id);
}

export function structuredProgram(file) {
  function sequence(nodes,after,loop=null) {
    let next=after;
    for(let i=nodes.length-1;i>=0;i--) {
      const n=nodes[i];
      if(n.disabled)continue;
      const r={op:'line',text:n.text,next};
      const branch=(index,tail=next,parent=loop)=>sequence(n.branches[index]?.nodes||[],tail,parent);
      switch(n.type) {
        case 'alternative':
          r.op='if';r.yes=branch(0);r.no=branch(1);break;
        case 'case':
          r.op='case';
          r.choices=n.branches.map((b,j)=>({label:b.label,target:branch(j)}));break;
        case 'for':case 'while':case 'forever':
          r.op=n.type;r.no=next;r.yes=branch(0,r,r);break;
        case 'repeat':
          r.op='until';r.yes=next;r.no=branch(0,r,r);
          next=r.no;continue;
        case 'jump':
          if((isLeave(n.text) || /^(break|leave|abbruch|verlasse)\b/i.test(n.text)) && loop) {r.op='break';r.loop=loop;}
          else if(/^(continue|weiter)\b/i.test(n.text) && loop) {r.op='skip';r.next=loop;}
          break;
        case 'call':r.op='call';break;
        case 'parallel':case 'try':r.op='unsupported';r.text=n.type==='parallel'?'Parallel':'Versuch / Fehler';break;
      }
      next=r;
    }
    return next;
  }
  return sequence(file.nodes,end);
}

// Manual pseudocode uses the same branch and loop notation as the preview.
export function parsePseudocode(text) {
  if(text.length>100000)throw Error('Der Pseudocode ist für einen Testlauf zu lang.');
  const root={nodes:[]}, stack=[];
  let list=root.nodes;
  function branch(item,label='') {
    list=[];
    item.branches.push({label,nodes:list});
  }
  function open(type,text) {
    if(stack.length>55)throw Error('Die Verschachtelung ist zu tief.');
    const item={type,text,branches:[]};
    list.push(item);
    stack.push({list,item});
    if(type!=='case')branch(item);
  }
  const lines=text.split(/\r?\n/);
  for(const [index,line] of lines.entries()) {
    const s=parts(line,'').join('').trim().replace(/[:;]\s*$/,'');
    const top=stack.at(-1),item=top?.item;
    const bad=()=>{throw Error('Unpassender Block in Zeile '+(index+1)+' („'+s+'“).');};
    if(!s||/^(?:#|start$|beginn$|begin$)/i.test(s))continue;
    if(/^(wenn|if)\s/i.test(s))open('alternative',testText(s));
    else if(/^(fall|case|switch)\s/i.test(s))open('case',s.replace(/^\S+\s+/,''));
    else if(/^(ist|caseof)\s/i.test(s)) {
      if(item?.type!=='case')bad();
      branch(item,s.replace(/^\S+\s+/,''));
    } else if(/^(sonst|else|default)$/i.test(s)) {
      if(item?.type!=='case' && !(item?.type==='alternative'&&item.branches.length===1))bad();
      branch(item,'Sonst');
    } else if(/^(solange|while)\s/i.test(s))open('while',testText(s));
    else if(/^(für|fuer|for|foreach)\s/i.test(s))open('for',s.replace(/\s+(do|wiederhole)$/i,''));
    else if(/^(wiederhole immer|forever)$/i.test(s))open('forever','');
    else if(/^(wiederhole|repeat)$/i.test(s))open('repeat','');
    else if(/^(bis|until)\s/i.test(s)) {
      if(item?.type!=='repeat')bad();
      item.text=testText(s);
      list=stack.pop().list;
    } else if(/^(?:ende?|end)\s*(wenn|if|schleife|solange|while|für|for|fall|case|switch)?$/i.test(s)) {
      const word=s.toLowerCase().replace(/^ende?\s*/,'');
      if(!top && !word)continue;
      if(!top || item.type==='repeat')bad();
      if(word && !({alternative:['wenn','if'],case:['case','fall','switch'],for:['für','for','schleife'],
        while:['while','solange','schleife'],forever:['schleife']}[item.type]||[]).includes(word))bad();
      list=stack.pop().list;
    } else {
      if(item?.type==='case' && !item.branches.length)bad();
      list.push({type:isLeave(s)||/^(break|leave|continue|weiter|abbruch)\b/i.test(s)?'jump':'instruction',text:s});
    }
  }
  if(stack.length)throw Error('Schließe alle Verzweigungen und Schleifen im Pseudocode.');
  return root;
}
