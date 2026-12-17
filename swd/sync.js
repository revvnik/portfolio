import { command, ioStatement, keyOf, mentionedVariables } from './language.js';
import { blankNSD, blankPAP, condition, link, pNode, sNode, uid, STRUCT, isLeave, hasLeave } from './model.js';
import { COL, ROW, normalizeGrid } from './grid.js';
import { normalizeDecisionLoops, counterSteps } from './loops.js';
import { binaryOrder, testText, preparePAP } from './program.js';

const loops=new Set(['while','for','repeat','forever']);
const forks=new Set(['alternative','case','try','parallel']);
const no=/^(nein|n|false|falsch|else|no|0)$/i;
const input=/^(?:input|eingabe)\b\s*/i,output=/^(?:output|ausgabe)\b\s*/i;
const structural=new Set(['title','start','end','connector','loopEnd']);

function indexBlocks(nodes,map=new Map()) {
  for(const n of nodes) {
    map.set(n.id,n);
    for(const lane of n.branches) indexBlocks(lane.nodes,map);
  }
  return map;
}

// Stable identities make a label edit independent of layout, colours and handwritten values.
function signature(nodes) {
  return JSON.stringify(signatureArray(nodes));
}
function signatureArray(nodes) {
  return nodes.map(n=>[n.id,n.type,n.branches.map(b=>signatureArray(b.nodes)),
    ...(n.type==='for'?[n.text]:[]),...(n.type==='jump'?[isLeave(n.text),n.disabled]:[]),
    ...(n.type==='forever' && n.disabled?['disabled']:[])]);
}

function fromSymbol(n,tail) {
  const text=n.text;
  switch(n.type) {
    case 'input':case 'output':return ['instruction',ioStatement(n.type,text)];
    case 'comment':return ['instruction','// '+text];
    case 'call':return ['call',text];
    case 'decision':return [forks.has(n.nsdType)?n.nsdType:'alternative',text.replace(/\?$/,'')];
    case 'loopStart':
      if(tail?.text && !text) return ['repeat',tail.text];
      if(n.nsdType==='forever' || (!text && !tail?.text)) return ['forever',''];
      if(n.nsdType==='for' || /^(?:für|for)\s|\s(?:bis|to)\s/i.test(text)) return ['for',text.replace(/^(?:für|for)\s+/i,'')];
      return ['while',text.replace(/^(?:solange|while)\s+/i,'')];
    default:return [n.nsdType==='jump' || n.type==='process' && isLeave(text)?'jump':'instruction',text];
  }
}

function toSymbol(n) {
  const t=n.text;
  if(forks.has(n.type)) return ['decision',n.type==='alternative'?condition(t)+'?':t||STRUCT[n.type][0]];
  if(loops.has(n.type)) return ['loopStart',n.type==='repeat'||n.type==='forever'?'':t];
  if(n.type==='call') return ['call',t];
  if(n.type==='instruction') {
    if(!/[\n;]/.test(t)) {
      // The interpreter and the PAP export must agree on what counts as I/O.
      try {
        const c=command(t);
        if(c.kind==='read')return ['input',c.names.join(', ')];
        if(c.kind==='write')return ['output',c.arg];
      } catch {} // Keep unfinished NSD instructions editable as plain text.
    }
    if(/^\/\//.test(t)) return ['comment',t.replace(/^\/\/ ?/,'')];
  }
  return ['process',t];
}

export function readGraph(graph,previous=blankNSD()) {
  graph=normalizeDecisionLoops(preparePAP(graph));
  const old=indexBlocks(previous.nodes);
  const byId=new Map(graph.nodes.map(n=>[n.id,n]));
  const flow=new Map(), incoming=new Set();
  const active=graph.nodes.filter(n=>!['comment','title'].includes(n.type));
  for (const n of active) flow.set(n.id,[]);
  for (const e of graph.edges) {
    if (!flow.has(e.from) || !flow.has(e.to)) continue;
    flow.get(e.from).push(e);
    incoming.add(e.to);
  }
  const seen=new Set(),file={...previous,name:graph.name,nodes:[]};
  let draft=false;
  const open=()=>{draft=draft||'open';};
  const complex=()=>{draft='complex';};

  function block(n,kind) {
    const [type,text]=fromSymbol(n,byId.get(n.associate));
    const prior=old.get(n.id);
    const s=sNode(kind||type,text);
    s.id=n.id;
    if(n.disabled)s.disabled=true;
    if(prior?.type===s.type) {
      // Preserve native NSD properties and the user's spelling if it still represents the symbol.
      const [oldType,oldText]=toSymbol(prior);
      if(oldType===n.type && oldText===n.text && type!=='repeat') s.text=prior.text;
      return {...prior,text:s.text,branches:prior.branches.map(b=>({...b,nodes:[]}))};
    }
    if(n.laneLabels && forks.has(type)) s.branches=n.laneLabels.map(label=>({label,nodes:[]}));
    return s;
  }
  // Distances stop at the enclosing join. A loop back to its own test is not a join.
  function reach(start,stop,owner) {
    const d=new Map([[start,0]]);
    for (const [id,dist] of d) {
      if(id===stop || id===owner) continue;
      for(const edge of flow.get(id)||[]) if(!d.has(edge.to)) d.set(edge.to,dist+1);
    }
    return d;
  }
  function walk(start,stop,list,depth=0) {
    if(depth>60) {complex();return;}
    let id=start;
    while(id && id!==stop) {
      if(seen.has(id)) {complex();return;}
      seen.add(id);
      const n=byId.get(id);
      if(!n) {open();return;}
      const edges=flow.get(id)||[];
      if(n.type==='end') {if(edges.length) complex();return;}
      if(!edges.length) open();
      if(n.type==='decision') {
        const binary=!n.nsdType || n.nsdType==='alternative';
        const ordered=binary && edges.length===2?binaryOrder(edges):[...edges];
        // Large imported switch statements can have hundreds of target paths.
        // Fall back to a visible draft instead of retaining a reachability map per exit.
        if(ordered.length>128) {
          complex();
          list.push(block(n,'case'));
          return;
        }
        const paths=ordered.map(e=>reach(e.to,stop,id));
        let join=null,score=Infinity;
        if(paths.length>1) for(const [next] of paths[0]) {
          if(next===id || !paths.every(d=>d.has(next))) continue;
          const sum=paths.reduce((v,d)=>v+d.get(next),0);
          if(sum<score){score=sum;join=next;}
        }
        const s=block(n,ordered.length>2 && binary?'case':null);
        if(s.type==='case' && ordered.length) s.branches=ordered.map((e,i)=>({label:e.label||String(i+1),nodes:[]}));
        if(ordered.length!==s.branches.length) open();
        list.push(s);
        for(const [i,e] of ordered.entries()) {
          const j=s.type==='alternative' && ordered.length===1 && no.test(e.label.trim())?1:i;
          if(!s.branches[j]) {complex();continue;}
          walk(e.to,join||stop,s.branches[j].nodes,depth+1);
        }
        id=join;
        continue;
      }
      if(n.type==='loopStart') {
        const s=block(n);
        s.decisionLoop=!!n.decisionLoop;
        s.negativeLoop=!!n.negativeLoop;
        list.push(s);
        const tail=byId.get(n.associate);
        if(tail?.type==='loopEnd' && !seen.has(tail.id)) {
          if(edges.length>1)complex();
          if(edges.length) {
            const path=reach(edges[0].to,stop,id);
            if(path.has(tail.id)) walk(edges[0].to,tail.id,s.branches[0].nodes,depth+1);
            else { open();id=edges[0].to;continue; }
          }
          seen.add(tail.id);
          const exits=flow.get(tail.id)||[];
          if(exits.length!==1)open();
          id=exits[0]?.to;
          continue;
        }
        open();
      } else if(!structural.has(n.type)) list.push(block(n));
      if(edges.length>1)complex();
      id=edges[0]?.to;
    }
  }
  const first=active.find(n=>n.type==='start');
  const empty=active.every(n=>n.type==='start'||n.type==='end') && !graph.edges.length;
  if(!empty) {
    if(first)walk(first.id,null,file.nodes);
    else open();
    // A work in progress still exposes every step. No inferred connection is written back.
    const orphaned=active.filter(n=>!seen.has(n.id)).sort((a,b)=>
      Number(incoming.has(a.id))-Number(incoming.has(b.id)) || a.y-b.y || a.x-b.x);
    for(const n of orphaned) {
      if(seen.has(n.id)) continue;
      open();
      walk(n.id,null,file.nodes);
    }
  }
  for(const n of graph.nodes) if(n.type==='comment') file.nodes.push(block(n));
  return {file,draft:draft || (graph.implicitExit?'implicit':false)};
}

function applySymbol(p,s,tail,keep) {
  if(!s) return;
  if(p.type==='loopEnd') {
    p.text=s.type==='repeat'?s.text:'';
    return;
  }
  let [kind,text]=toSymbol(s);
  if(p.type==='decision' && loops.has(s.type) && (p.asLoop||s.decisionLoop) && keep) {
    p.disabled=s.disabled;
    if(s.type==='for' || s.type==='forever')return;
    // A loop may continue along the false edge of the user's decision.
    const check=testText(s.text);
    const negated=/^NICHT \((.*)\)$/s.exec(check);
    p.text=(s.negativeLoop ? negated?.[1]??'NICHT ('+check+')' : check)+'?';
    return;
  }
  const [before,oldText]=fromSymbol(p,tail);
  if(keep && oldText===s.text && before===s.type) text=p.text;
  if(p.type!==kind) delete p.papType;
  delete p.asLoop;
  delete p.counter;
  p.type=kind;
  p.text=text;
  p.nsdType=s.type;
  p.disabled=s.disabled;
  if(forks.has(s.type)) p.laneLabels=s.branches.map(b=>b.label);
}

// When just the contents change, patch the same symbols in place. A manual
// graph keeps its own ports, arrows, positions, custom labels and native data.
function updateSymbols(graph,file) {
  const blocks=indexBlocks(file.nodes);
  const map=new Map(graph.nodes.map(n=>[n.id,n]));
  for(const p of graph.nodes) {
    if(p.type==='title') p.text=file.name;
    const s=blocks.get(p.type==='loopEnd'?p.associate:p.id);
    if(!s)continue;
    applySymbol(p,s,map.get(p.associate),true);
    if(s.type==='case') {
      graph.edges.filter(e=>e.from===p.id).forEach((e,i)=>{e.label=s.branches[i]?.label??e.label;});
    }
  }
  graph.name=file.name;
}

// Compile a structured sequence into parallel grid lanes. Pending exits meet
// at the next statement, including the empty side of a conditional.
export function writeGraph(file,previous=blankPAP().graphs[0],draft=false,mode='blocks') {
  const old=new Map(previous.nodes.map(n=>[n.id,n]));
  const start=previous.nodes.find(n=>n.type==='start')||pNode('start',0,0);
  const end=previous.nodes.find(n=>n.type==='end')||pNode('end',0,0);
  const g={...previous,name:file.name,nodes:[],edges:[],grid:true};
  const priorEdges=new Map();
  for(const edge of previous.edges) {
    if(!draft && [old.get(edge.from),old.get(edge.to)].some(n=>
      n?.asLoop || mode==='if' && ['loopStart','loopEnd'].includes(n?.type)))continue;
    const key=edge.from+':'+edge.to;
    if(!priorEdges.has(key))priorEdges.set(key,[]);
    priorEdges.get(key).push(edge);
  }
  const used=new Set();
  const reserve=n=>used.add(n.x+','+n.y);
  const included=indexBlocks(file.nodes);
  function fixed(n) { return n && (draft || n.pinned || n.type==='start' || n.type==='title'); }
  for(const n of previous.nodes) {
    if(n.type==='title')g.nodes.push({...n,text:file.name});
    if(fixed(n) && (['title','start','end'].includes(n.type) || included.has(n.id) || included.has(n.associate)))reserve(n);
  }
  function place(n,col,row) {
    if(!fixed(old.get(n.id))) {
      n.x=start.x+col*COL;
      n.y=start.y+row*ROW;
      while(used.has(n.x+','+n.y)) n.y+=ROW;
    }
    reserve(n);
    g.nodes.push(n);
  }
  function wire(exits,n) {
    for(const exit of exits) {
      const match=priorEdges.get(exit.node.id+':'+n.id)?.shift();
      const edge=match?{...match}:link(exit.node,n,exit.label||'');
      if(exit.leaveRef)edge.leaveRef=exit.leaveRef;
      else delete edge.leaveRef;
      if(exit.label && (exit.node.nsdType==='case' || exit.node.asLoop))edge.label=exit.label;
      if(!match && exit.side) {
        edge.fromSide=exit.side;
        if(exit.toSide)edge.toSide=exit.toSide;
        else if(exit.node.x===n.x)edge.toSide=exit.side;
      }
      g.edges.push(edge);
    }
  }
  const spans=new Map();
  function width(nodes) {
    let result=1;
    for(const n of nodes) {
      const widths=n.branches.map(b=>width(b.nodes));
      spans.set(n,widths);
      result=Math.max(result, widths.reduce((a,b)=>a+b,0)+(widths.length>1?widths.length-1:0));
    }
    return result;
  }
  width(file.nodes);
  let names;
  function unique(base) {
    names??=new Set([...included.values()].flatMap(n=>n.text.match(/[\p{L}_][\p{L}\d_]*/gu)||[]));
    let name=base;
    for(let i=2;names.has(name);i++)name=base+i;
    names.add(name);
    return name;
  }
  function decisionLoop(s,col,row,exits,counter) {
    const repeat=s.type==='repeat';
    const test={...pNode('decision',0,0),id:s.id,asLoop:s.type,disabled:s.disabled,
      text:counter?.check ?? (s.type==='forever'?'wahr':testText(s.text))+'?'};
    if(fixed(old.get(s.id)))Object.assign(test,{x:old.get(s.id).x,y:old.get(s.id).y,pinned:old.get(s.id).pinned});
    function add(n) {
      place(n,col,row++);
      wire(exits,n);
      exits=[{node:n}];
      return n;
    }
    function auxiliary(key) {
      const n=add(pNode('process',0,0,counter[key]));
      test.counter[key]=n.id;
      test.counter.parts.push({id:n.id,text:n.text});
    }
    if(counter) {
      test.counter={text:s.text,check:counter.check,parts:[]};
      auxiliary('init');
    }
    // A repeat-until enters the body before its first test. The connector is
    // also a real insertion target when the body is still empty.
    const entry=add(repeat?pNode('connector',0,0):test);
    if(!repeat)exits[0].label='Ja';
    if(counter?.pick)auxiliary('pick');
    ({row,exits}=sequence(s.branches[0].nodes,col,row,exits));
    if(repeat)add(test);
    else if(counter)auxiliary('step');
    else if(exits.length!==1 || exits[0].node.type==='decision')add(pNode('connector',0,0));
    wire([{node:exits[0].node,side:'right',label:repeat?'Nein':''}],entry);
    return {row,exits:[{node:test,label:repeat?'Ja':'Nein',side:repeat?undefined:'left'}]};
  }
  // A forever loop with explicit leave branches already has real tests.
  // Compile those branches to the next statement and only the other paths
  // back to the first instruction. No artificial 'wahr?' decision is needed.
  function exitLoop(s,col,row,exits) {
    const leaves=[],firstIndex=g.nodes.length;
    const body=sequence(s.branches[0].nodes,col,row,exits,leaves);
    const entry=g.nodes.slice(firstIndex).find(n=>n.type!=='comment');
    if(entry) {
      entry.loopRef=s.id;
      let back=body.exits;
      if(back.some(e=>e.node===entry)) {
        const via=pNode('connector',0,0);
        place(via,col,body.row++);
        wire(back,via);
        back=[{node:via}];
      }
      wire(back.map(e=>{
        const side=e.node.x>entry.x?'right':'left';
        return {...e,side:e.side||side,toSide:side};
      }),entry);
    }
    return {row:body.row,exits:leaves};
  }
  function sequence(nodes,col,row,exits,leaves=null) {
    for(const s of nodes) {
      if(leaves && s.type==='jump' && !s.disabled && isLeave(s.text)) {
        leaves.push(...exits.map(e=>({...e,leaveRef:s.id})));
        exits=[];
        continue;
      }
      if(mode==='if' && !draft && loops.has(s.type)) {
        if(s.type==='forever' && !s.disabled && hasLeave(s.branches[0].nodes)) {
          ({row,exits}=exitLoop(s,col,row,exits));
          continue;
        }
        const counter=s.type==='for'?counterSteps(s.text,unique):null;
        if(s.type!=='for' || counter) {
          ({row,exits}=decisionLoop(s,col,row,exits,counter));
          continue;
        }
      }
      if(draft && loops.has(s.type) && old.get(s.id)?.type==='decision') {
        const test={...old.get(s.id)};
        applySymbol(test,s,null,true);
        place(test,col,row++);
        const body=sequence(s.branches[0].nodes,col,row,[]);
        row=body.row;
        exits=[];
        continue;
      }
      const [type]=toSymbol(s);
      const n={...(old.get(s.id)||pNode(type,0,0)),id:s.id};
      delete n.loopRef;
      applySymbol(n,s,null,false);
      place(n,col,row++);
      if(type==='comment') continue;
      wire(exits,n);
      exits=[{node:n}];
      if(loops.has(s.type)) {
        const inner=sequence(s.branches[0].nodes,col,row,exits);
        const tail={...(old.get(n.associate)||pNode('loopEnd',0,0)),text:s.type==='repeat'?s.text:'',associate:n.id};
        n.associate=tail.id;
        place(tail,col,inner.row);
        wire(inner.exits,tail);
        exits=[{node:tail}];
        row=inner.row+1;
      } else if(forks.has(s.type) && s.branches.length) {
        const widths=spans.get(s);
        let x=col-(widths.reduce((a,b)=>a+b,0)+widths.length-2)/2;
        let bottom=row;
        exits=[];
        for(const [i,b] of s.branches.entries()) {
          const center=Math.round(x+(widths[i]-1)/2);
          const side=center<col?'left':center>col?'right':'bottom';
          const group=sequence(b.nodes,center,row,[{node:n,label:b.label,side}],leaves);
          bottom=Math.max(bottom,group.row);
          exits.push(...group.exits);
          x+=widths[i]+1;
        }
        row=bottom;
      }
    }
    return {row,exits};
  }
  place({...start},0,0);
  const result=sequence(file.nodes,0,1,[{node:start}]);
  place({...end},0,Math.max(2,result.row));
  if(file.nodes.some(n=>toSymbol(n)[0]!=='comment')) wire(result.exits,end);
  if(draft) {
    // An unfinished manual drawing must never be silently completed by another pane.
    const helpers=new Set(previous.nodes.flatMap(n=>included.has(n.id)?n.counter?.parts.map(p=>p.id)??[]:[]));
    const extra=previous.nodes.filter(n=>n.type==='connector' || helpers.has(n.id) && !included.has(n.id));
    g.nodes.push(...extra);
    const ids=new Set(g.nodes.map(n=>n.id));
    g.edges=previous.edges.filter(e=>ids.has(e.from)&&ids.has(e.to));
  }
  return normalizeGrid(g);
}

function stepsFor(nodes,out=[],path='') {
  for(const n of nodes) {
    if(n.disabled || (n.type==='instruction' && /^\/\//.test(n.text)))continue;
    const prefixes={alternative:'Wenn',case:'Fall',for:'Für',while:'Solange',repeat:'Bis',forever:'Endlosschleife',
      parallel:'Parallel',try:'Versuch',call:'Aufruf',jump:'Sprung'};
    let label=[prefixes[n.type],n.text.replace(input,'Eingabe ').replace(output,'Ausgabe ')].filter(Boolean).join(' ').trim();
    if(n.type==='forever' && hasLeave(n.branches[0].nodes))label='Wiederholen';
    if(n.type==='jump' && isLeave(n.text))label='Schleife verlassen';
    if(n.type!=='repeat')out.push({id:n.id,label,path});
    for(const branch of n.branches) stepsFor(branch.nodes,out,[path,branch.label].filter(Boolean).join(' › '));
    if(n.type==='repeat')out.push({id:n.id,label,path});
  }
  return out;
}

function variables(steps) {
  return new Set(mentionedVariables(steps.flatMap(s=>s.label.split('\n'))).map(name=>name.slice(0,32)));
}

export function updateTrace(trace,file) {
  const steps=stepsFor(file.nodes);
  const old=new Map(trace.rows.filter(row=>row.source).map(row=>[row.source,row]));
  const existing=new Set(steps.map(s=>s.id));
  const hidden=new Set((trace.hiddenSteps||[]).filter(id=>existing.has(id)));
  trace.hiddenSteps=[...hidden];
  const manual=[];
  for(const row of trace.rows) {
    if(row.source && existing.has(row.source))continue;
    const hasInput=Object.entries(row.cells).some(([k,v])=>v && (k!=='step'||!row.source||row.custom));
    if(hasInput || row.manual) {
      delete row.source;
      delete row.path;
      manual.push(row);
    }
  }
  const linked=steps.filter(s=>!hidden.has(s.id)).map(s=>{
    const row=old.get(s.id) || {id:uid(),cells:{},source:s.id};
    if(!row.custom)row.cells.step=s.label;
    row.path=s.path;
    return row;
  });
  trace.rows=[...linked,...manual];
  if(!trace.rows.length) trace.rows.push({id:uid(),cells:{}});
  const names=variables(steps),known=new Set([...names].map(keyOf));
  const hiddenNames=new Set((trace.hiddenVariables||[]).map(keyOf));
  trace.columns=trace.columns.filter(c=>!c.auto || known.has(keyOf(c.label)) || trace.rows.some(r=>r.cells[c.id]));
  for(const label of names) {
    if(trace.columns.length>=24)break;
    if(!trace.columns.some(c=>keyOf(c.label)===keyOf(label)) && !hiddenNames.has(keyOf(label))) {
      trace.columns.push({id:uid(),label,auto:true});
    }
  }
  if(!trace.columns.length && !trace.hiddenVariables?.length)trace.columns.push({id:uid(),label:'x',auto:true});
}

// Earlier versions saved a provisional, unwrapped Structorizer when a loop
// had several exits or routing connectors. Only upgrade if every previous step
// still matches the PAP, including its identity and text.
export function recoverLoopDraft(state) {
  if(!state.sync.enabled || state.sync.draft!=='complex')return false;
  const graph=state.pap.graphs[state.graph];
  const {file,draft}=readGraph(graph,state.nsd);
  if(draft && draft!=='implicit')return false;
  const before=indexBlocks(state.nsd.nodes),after=indexBlocks(file.nodes);
  const wrapped=[...after.values()].some(n=>n.type==='forever' && !before.has(n.id) && hasLeave(n.branches[0].nodes));
  const returned=n=>n.type==='repeat' && n.decisionLoop && before.get(n.id)?.type==='alternative';
  if(!wrapped && ![...after.values()].some(returned))return false;
  for(const [id,n] of before) {
    const next=after.get(id);
    if(!next)return false;
    if(returned(next)) {
      if(next.text!==(next.negativeLoop?'NICHT ('+n.text+')':n.text) || n.disabled)return false;
      next.comment=n.comment;
      if(n.color!==STRUCT[n.type][2])next.color=n.color;
      continue;
    }
    if(next.type!==n.type)return false;
    if(next.text!==n.text) {
      const kind=n.type==='instruction' && /^(input|output)\s/i.exec(n.text)?.[1];
      if(!kind || ioStatement(kind.toLowerCase(),n.text)!==next.text)return false;
    }
  }
  state.nsd=file;
  state.sync.draft=draft;
  state.sync.structure=signature(file.nodes);
  updateTrace(state.trace,file);
  return true;
}

export function synchronize(state,source,replace=false) {
  const {sync,pap,graph}=state;
  if(!sync.enabled || source==='trace')return;
  const g=pap.graphs[graph];
  if(source==='pap') {
    const {file,draft}=readGraph(g,replace?blankNSD():state.nsd);
    state.nsd=file;
    sync.draft=draft;
  } else {
    const same=signature(state.nsd.nodes)===sync.structure && (!sync.mode || sync.mode===state.settings?.papLoops);
    if(!replace && same) updateSymbols(g,state.nsd);
    else {
      pap.graphs[graph]=writeGraph(state.nsd,replace?blankPAP().graphs[0]:g,!replace && sync.draft,state.settings?.papLoops??'if');
      if(replace)sync.draft=false;
      if(!sync.draft)for(const s of indexBlocks(state.nsd.nodes).values())if(loops.has(s.type)) {
        s.negativeLoop=false;
        s.decisionLoop=state.settings?.papLoops==='if';
      }
    }
    if(pap.graphs.length===1)pap.name=state.nsd.name;
  }
  sync.mode=state.settings?.papLoops;
  sync.structure=signature(state.nsd.nodes);
  updateTrace(state.trace,state.nsd);
}
