// Compile the three sources to explicit instruction successors. PAP execution
// follows its actual arrows, including back-edges, never the provisional grid order.
import { command, ioStatement, statements, plainText } from './language.js';
import { isLeave, sNode, blankNSD } from './model.js';

const end={op:'end'};
const failure=text=>({op:'error',text});
const no=/^(nein|n|falsch|false|no|0|else|sonst)$/i;
const yes=/^(ja|j|wahr|true|yes|1|dann)$/i;
export const testText=s=>s.trim().replace(/^(wenn|falls|if|solange|while|bis|until|prüfe)(?:\s+|(?=\())/i,'')
  .replace(/\s+(dann|then|do|tue|mache|wiederhole)$/i,'').replace(/\?$/,'').trim();
const isFor=text=>/^(?:für|fuer|for|foreach)\s|\s(?:bis|to)\s/i.test(text);

export function binaryOrder([first,second]) {
  return no.test(first.label.trim())||yes.test(second.label.trim())?[second,first]:[first,second];
}
export function counterSpec(text) {
  const clean=text.trim().replace(/^(?:für|fuer|for|foreach)\s+(?:(?:jede[srn]?|each)\s+)?/i,'')
    .replace(/\s+(do|tue|mache|wiederhole)$/i,'').replace(/\s+(?:mit\s+)?schritt(?:weite)?\s+/i,' step ');
  const each=/^([\p{L}_][\p{L}\d_]*)\s+in\s+(.+)$/iu.exec(clean);
  if(each)return {name:each[1],each:each[2]};
  const m=/^([\p{L}_][\p{L}\d_]*)\s*(?:←|<-|:=|=|von|from)\s*(.+?)\s+(bis|to|downto|abwärts bis)\s+(.+?)(?:\s+(?:step|schritt(?:weite)?)\s+(.+))?$/iu.exec(clean);
  if(m)return {name:m[1],start:m[2],end:m[4],step:m[5]||(/^(downto|abwärts)/i.test(m[3])?'-1':'1')};
}

// Collapse routing-only connectors on a private view. The PAP still owns
// every original figure, wire, caption and port, including an open end.
export function preparePAP(graph) {
  const active=graph.nodes.filter(n=>!['comment','title'].includes(n.type));
  const incoming=new Map(),out=new Map(active.map(n=>[n.id,[]]));
  for(const e of graph.edges)if(out.has(e.from) && out.has(e.to)) {
    out.get(e.from).push(e);
    incoming.set(e.to,(incoming.get(e.to)||0)+1);
  }
  const pass=new Set(active.filter(n=>n.type==='connector' && incoming.get(n.id)===1 &&
    out.get(n.id).length===1).map(n=>n.id));
  const skipped=new Set();
  const edges=[];
  for(const n of active) {
    if(pass.has(n.id))continue;
    const outgoing=out.get(n.id).map(e=>{
      let {to,label}=e;
      while(pass.has(to) && !skipped.has(to)) {
        skipped.add(to);
        const next=out.get(to)[0];
        if(!label.trim())label=next.label;
        to=next.to;
      }
      return to===e.to?e:{...e,to,label};
    });
    out.set(n.id,outgoing);
    edges.push(...outgoing);
  }
  const g=skipped.size ? {...graph,nodes:graph.nodes.filter(n=>!skipped.has(n.id)),edges:[
    ...edges,...graph.edges.filter(e=>!out.has(e.from)||!out.has(e.to)||pass.has(e.from)&&!skipped.has(e.from))
  ]}:graph;

  // A single labelled return from a final decision sometimes omits the
  // complementary edge to a lone, detached End. Infer only when the target
  // dominates that decision and the rest of the flow is reachable and closed.
  const nodes=active.filter(n=>!skipped.has(n.id));
  const starts=nodes.filter(n=>n.type==='start'),ends=nodes.filter(n=>n.type==='end');
  if(starts.length!==1 || ends.length!==1 || incoming.has(ends[0].id) || out.get(ends[0].id).length)return g;
  const open=nodes.filter(n=>n.type!=='end' && out.get(n.id).length<(n.type==='decision'?2:1));
  if(open.length!==1 || open[0].type!=='decision')return g;
  const guard=open[0],back=out.get(guard.id)[0];
  if(!back || back.to===guard.id || back.to===starts[0].id)return g;
  const label=yes.test(back.label.trim())?'Nein':no.test(back.label.trim())?'Ja':null;
  if(!label)return g;
  function reachable(skip) {
    const seen=new Set([starts[0].id]);
    for(const id of seen)for(const e of out.get(id))if(e.to!==skip)seen.add(e.to);
    return seen;
  }
  if(reachable().size!==nodes.length-1 || reachable(back.to).has(guard.id))return g;
  const exit={id:'exit-'+guard.id,from:guard.id,to:ends[0].id,label};
  return {...g,edges:[...g.edges,exit],implicitExit:{id:guard.id,label,condition:guard.text}};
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
    } else if(n.type==='input' || n.type==='output')r.text=ioStatement(n.type,n.text);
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

// Manual input, the trace and the diagram use the same node types. Text that
// is not an executable instruction can still be edited as an ordinary block.
function manualStep(text) {
  const call=/^(?:aufruf|call|rufe)\s+(.+?)(?:\s+auf)?$/i.exec(text);
  if(call)return sNode('call',call[1]);
  if(isLeave(text)||/^(?:return|rückgabe|rueckgabe|exit|stop|stopp|continue|weiter|throw|wirf)(?:\s|$)/i.test(text))
    return sNode('jump',text);
  const c=command(text);
  if(c.kind==='read')text='INPUT '+c.label;
  if(c.kind==='write')text='OUTPUT '+c.arg;
  if(c.kind==='assign' && !c.binary && !c.integral && !/^[\p{L}_][\p{L}\d_]*(?:\[.+\])?\s*(?:←|<-|:=|=(?!=)|[-+/*^%]=)/u.test(text)) {
    const dest=c.name+(c.sub?'['+c.sub+']':'');
    const op=['←','<-',':=','='].includes(c.sign)?'←':c.sign;
    text=dest+' '+op+' '+c.expr;
  }
  return sNode('instruction',text);
}

const endings={
  alternative:/^(?:wenn|falls|if)$/, case:/^(?:fall|fallauswahl|switch|case|auswahl|select)$/,
  while:/^(?:solange|while|schleife)$/, for:/^(?:für|fuer|for|foreach|schleife)$/,
  forever:/^(?:schleife|loop|wiederhole)$/, try:/^(?:versuch|try)$/, parallel:/^parallel$/
};
// Explicit END markers take priority. For a fully indented input with no
// markers, dedents close the blocks. An unindented, unfinished IF still
// reports its opening line instead of silently consuming subsequent steps.
function pseudocodeEntries(text) {
  const entries=statements(text);
  if(entries.some(e=>/^(?:ende?|end)[\s_-]*(?:if|wenn|falls|schleife|loop|while|solange|für|fuer|for|foreach|fall|case|switch|auswahl|versuch|try|parallel)?[:]?$/i.test(e.text)))return entries;
  const stack=[],out=[],code=entries.filter(e=>e.text);
  let index=0;
  for(const entry of entries) {
    if(!entry.text){out.push(entry);continue;}
    const {text,indent,line}=entry;
    index++;
    const other=/^(?:sonst|sonstwenn|ansonsten|else|elseif|elif|andernfalls)\b/i.test(text);
    while(stack.length && indent<=stack.at(-1).indent) {
      if(other && stack.at(-1).indent===indent && stack.at(-1).condition)break;
      out.push({text:'Ende',line});
      stack.pop();
    }
    const condition=/^(?:wenn|if|falls)\b/i.test(text);
    if((condition || /^(?:solange|while|für|fuer|for|foreach|wiederhole immer|forever)\b/i.test(text)) &&
      code[index]?.indent>indent && code[index].line>line)stack.push({indent,condition});
    out.push(entry);
  }
  while(stack.length){stack.pop();out.push({text:'Ende',line:code.at(-1).line});}
  return out;
}

export function parsePseudocode(text) {
  if(text.length>100000)throw Error('Der Pseudocode ist zu lang. Teile ihn in kleinere Programme auf.');
  const file=blankNSD(),stack=[];
  let list=file.nodes,count=0,number=1,comment='';
  const fail=reason=>{throw Error('Zeile '+number+' · '+reason);};
  function append(item) {
    if(!list)fail('Hier fehlt eine Fallbezeichnung oder ein Zweig.');
    if(++count>3500)fail('Zu viele Bausteine für ein Struktogramm.');
    item.comment=comment;comment='';
    list.push(item);
    return item;
  }
  function step(s) {
    let n;
    try {n=manualStep(s);} catch(error) {fail(error.message);}
    return append(n);
  }
  function open(type,body='',nested=false) {
    if(stack.length>=55)fail('Die Verschachtelung ist zu tief.');
    const node=append(sNode(type,body));
    if(type==='case'||type==='parallel')node.branches=[];
    const frame={node,list,line:number,branch:0,nested};
    stack.push(frame);
    list=node.branches[0]?.nodes;
    return node;
  }
  function close() {
    let frame;
    do {frame=stack.pop();list=frame.list;} while(frame.nested);
  }
  function next(frame,index) {
    if(!frame || index<=frame.branch || !frame.node.branches[index])fail('Dieser Zweig passt hier nicht.');
    frame.branch=index;
    list=frame.node.branches[index].nodes;
  }
  function lane(node,label) {
    if(node.branches.some(b=>/^(?:sonst|default|else|%)$/i.test(b.label)))fail('Der Sonst-Zweig muss am Ende stehen.');
    list=[];
    node.branches.push({label,nodes:list});
  }
  function conditional(body,nested,following) {
    // Match THEN/DANN and ELSE/SONST only outside string literals.
    const marker=/\s+(?:dann|then)\b/i.exec(plainText(body));
    const condition=testText(marker?body.slice(0,marker.index):body);
    if(!condition)fail('Die Bedingung hinter WENN fehlt.');
    const node=open('alternative',condition,nested);
    const inline=marker && body.slice(marker.index+marker[0].length).trim();
    if(inline) {
      const other=/\s+(?:sonst|else)\s+/i.exec(plainText(inline));
      step(other?inline.slice(0,other.index):inline);
      if(other) {
        next(stack.at(-1),1);
        step(inline.slice(other.index+other[0].length));
      }
      if(!/^(?:(?:else|sonst|elif|ansonsten)\b|end(?:e)?[\s_-]*(?:if|wenn|falls)\b)/i.test(following))close();
    }
    return node;
  }
  const entries=pseudocodeEntries(text);
  for(const [i,entry] of entries.entries()) {
    number=entry.line;
    let s=entry.text;
    if(!s) {
      if(entry.comment!=='leer')comment=[comment,entry.comment].filter(Boolean).join('\n');
      continue;
    }
    if(s.length>4096)fail('Bitte teile die Anweisung in mehrere Schritte auf.');
    const frame=stack.at(-1),node=frame?.node,type=node?.type;
    const bad=()=>fail('Unpassender Block „'+s.slice(0,85)+'“.');
    const plain=plainText(s);
    const colon=plain.endsWith(':');
    if(colon)s=s.slice(0,-1).trim();
    let m,added;
    if(/^(?:start|beginn|begin|dann|then|do begin|initialisierung|initialisieren|verarbeitung)$/i.test(s))continue;
    if(!frame && (m=/^(?:programm|program|algorithmus|algorithm)\s+(.+)$/i.exec(s))) {
      file.name=m[1].slice(0,150);continue;
    }
    if((m=/^(?:ende?|end)[\s_-]*(wenn|if|falls|schleife|loop|solange|while|für|fuer|for|foreach|fall|case|switch|select|auswahl|fallauswahl|parallel|try|versuch|programm|program|wiederhole)?$/i.exec(s))) {
      if(!frame && (!m[1]||/^program/i.test(m[1])))continue;
      if(!frame || type==='repeat' || m[1]&&!endings[type].test(m[1].toLowerCase()))bad();
      if((type==='case'||type==='parallel') && !node.branches.length)fail('Ergänze mindestens einen Zweig.');
      if(type==='case' && !/^(?:sonst|else|default|%)$/i.test(node.branches.at(-1).label))lane(node,'%');
      close();
    } else if((m=/^(?:sonst\s*wenn|ansonsten\s+wenn|else\s*if|elif)(?:\s+|(?=\())(.+)$/i.exec(s))) {
      if(type!=='alternative')bad();
      next(frame,1);
      added=conditional(m[1],true,entries[i+1]?.text||'');
    } else if((m=/^(?:wenn|if|falls)(?:\s+|(?=\())(.+)$/i.exec(s))) {
      added=conditional(m[1],false,entries[i+1]?.text||'');
    } else if(type==='alternative' && (m=/^(?:sonst|else|ansonsten|andernfalls)\s+(.+)$/i.exec(s))) {
      next(frame,1);added=step(m[1]);
    } else if(/^(sonst|ansonsten|else|default|andernfalls|%)$/i.test(s)) {
      if(type==='case')lane(node,'Sonst');
      else if(type==='alternative')next(frame,1);
      else bad();
    } else if(type==='case' && (/^(?:ist|caseof|case|fall|bei|when)\s+/i.test(s) || colon || /^(?:[-+\d_, ]+|default|sonst|else):\s*/i.test(plain))) {
      const body=s.replace(/^(?:ist|caseof|case|fall|bei|when)\s+/i,'');
      const i=plainText(body).indexOf(':');
      const label=(i<0?body:body.slice(0,i)).trim();
      lane(node,/^(sonst|else|default)$/i.test(label)?'Sonst':label);
      if(i>=0 && body.slice(i+1).trim())added=step(body.slice(i+1).trim());
    } else if((m=/^(?:fall|fallauswahl|auswahl|case|switch|select case)\s+(.+?)(?:\s+(?:of|von))?$/i.exec(s))) {
      added=open('case',m[1]);
    } else if((m=/^(?:bis|until|wiederhole\s+bis|ende\s+wiederhole\s+bis)(?:\s+|(?=\())(.+)$/i.exec(s))) {
      if(type!=='repeat')bad();
      node.text=testText(m[1]);close();
    } else if(/^(?:wiederhole immer|endlos(?:schleife)?|forever|loop)$/i.test(s)) {
      added=open('forever');
    } else if(/^(?:wiederhole|repeat|do)$/i.test(s)) {
      added=open('repeat');stack.at(-1).doWhile=/^do$/i.test(s);
    } else if((m=/^(?:wiederhole\s+)?(?:solange|so lange|while)(?:\s+|(?=\())(.+)$/i.exec(s))) {
      const check=testText(m[1]);
      if(frame?.doWhile){node.text='NICHT ('+check+')';close();}
      else added=open('while',check);
    } else if(/^(?:für|fuer|for|foreach)\s/i.test(s)) {
      const spec=counterSpec(s);
      if(!spec)fail('Nutze zum Beispiel „Für i von 1 bis 10“ oder „Für jedes x in liste“.');
      added=open('for',spec.name+(spec.each?' in '+spec.each:' ← '+spec.start+' bis '+spec.end+(spec.step==='1'?'':' Schritt '+spec.step)));
    } else if((m=/^(?:versuch|versuche|try)(?:\s+(\S+))?$/i.exec(s))) {
      added=open('try',m[1]||'fehler');
    } else if((m=/^(?:fehler|catch|except)(?:\s+(\S+))?$/i.exec(s))) {
      if(type!=='try')bad();
      if(m[1])node.text=m[1];
      next(frame,1);
    } else if(/^(?:immer|finally|abschließend|abschliessend)$/i.test(s)) {
      if(type!=='try')bad();
      next(frame,2);
    } else if(/^parallel$/i.test(s))added=open('parallel');
    else if(/^(?:zweig|branch)(?:\s+.+)?$/i.test(s) && type==='parallel')lane(node,s);
    else if(/^(?:wenn|if|solange|while|bis|until|für|for|falls)$/i.test(s))bad();
    else added=step(s);
    if(added && entry.comment)added.comment=[added.comment,entry.comment].filter(Boolean).join('\n');
  }
  if(stack.length)throw Error('Schließe alle Verzweigungen und Schleifen im Pseudocode. Der Block aus Zeile '+stack.at(-1).line+' ist noch offen.');
  if(comment)file.nodes.push(sNode('instruction','// '+comment.replaceAll('\n','\n// ')));
  return file;
}
