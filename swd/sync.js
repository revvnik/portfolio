import { blankNSD, blankPAP, condition, link, pNode, sNode, uid, STRUCT } from './model.js';
import { COL, ROW, normalizeGrid } from './grid.js';

const loops=new Set(['while','for','repeat','forever']);
const forks=new Set(['alternative','case','try','parallel']);
const yes=/^(ja|j|true|wahr|yes|1)$/i;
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
  return nodes.map(n=>[n.id,n.type,n.branches.map(b=>signatureArray(b.nodes))]);
}

function fromSymbol(n,tail) {
  const text=n.text;
  switch(n.type) {
    case 'input':return ['instruction',('INPUT '+text.replace(input,'').replace(/\s+einlesen$/i,'')).trim()];
    case 'output':return ['instruction',('OUTPUT '+text.replace(output,'')).trim()];
    case 'comment':return ['instruction','// '+text];
    case 'call':return ['call',text];
    case 'decision':return [forks.has(n.nsdType)?n.nsdType:'alternative',text.replace(/\?$/,'')];
    case 'loopStart':
      if(tail?.text && !text) return ['repeat',tail.text];
      if(n.nsdType==='forever' || (!text && !tail?.text)) return ['forever',''];
      if(n.nsdType==='for' || /^(?:für|for)\s|\s(?:bis|to)\s/i.test(text)) return ['for',text.replace(/^(?:für|for)\s+/i,'')];
      return ['while',text.replace(/^(?:solange|while)\s+/i,'')];
    default:return [n.nsdType==='jump'?'jump':'instruction',text];
  }
}

function toSymbol(n) {
  const t=n.text;
  if(forks.has(n.type)) return ['decision',n.type==='alternative'?condition(t)+'?':t||STRUCT[n.type][0]];
  if(loops.has(n.type)) return ['loopStart',n.type==='repeat'||n.type==='forever'?'':t];
  if(n.type==='call') return ['call',t];
  if(n.type==='instruction') {
    if(input.test(t)) return ['input',t.replace(input,'')];
    if(output.test(t)) return ['output',t.replace(output,'')];
    if(/^\/\//.test(t)) return ['comment',t.replace(/^\/\/ ?/,'')];
  }
  return ['process',t];
}

export function readGraph(graph,previous=blankNSD()) {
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
        const ordered=[...edges];
        const binary=!n.nsdType || n.nsdType==='alternative';
        if(binary && ordered.length===2 && (no.test(ordered[0].label.trim()) || yes.test(ordered[1].label.trim()))) ordered.reverse();
        // Large imported switch statements can have hundreds of target paths.
        // Fall back to a visible draft instead of retaining a reachability map per exit.
        if(ordered.length>128) {
          complex();
          list.push(block(n,'case'));
          return;
        }
        const paths=ordered.map(e=>reach(e.to,stop,id));
        const returns=paths.map(d=>d.has(id));
        if(binary && paths.length===2 && returns[0]!==returns[1]) {
          const k=returns[0]?0:1;
          const loop=block(n,'while');
          loop.text=k?'NICHT ('+condition(n.text)+')':condition(n.text);
          loop.decisionLoop=true;
          loop.negativeLoop=!!k;
          list.push(loop);
          walk(ordered[k].to,id,loop.branches[0].nodes,depth+1);
          id=ordered[1-k].to;
          continue;
        }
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
  return {file,draft};
}

function applySymbol(p,s,tail,keep) {
  if(!s) return;
  if(p.type==='loopEnd') {
    p.text=s.type==='repeat'?s.text:'';
    return;
  }
  let [kind,text]=toSymbol(s);
  if(p.type==='decision' && s.decisionLoop && keep) {
    // A loop may continue along the false edge of the user's decision.
    const negated=/^NICHT \((.*)\)$/s.exec(s.text);
    p.text=(s.negativeLoop ? negated?.[1]??'NICHT ('+condition(s.text)+')' : condition(s.text))+'?';
    return;
  }
  const [before,oldText]=fromSymbol(p,tail);
  if(keep && oldText===s.text && before===s.type) text=p.text;
  if(p.type!==kind) delete p.papType;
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
export function writeGraph(file,previous=blankPAP().graphs[0],draft=false) {
  const old=new Map(previous.nodes.map(n=>[n.id,n]));
  const start=previous.nodes.find(n=>n.type==='start')||pNode('start',0,0);
  const end=previous.nodes.find(n=>n.type==='end')||pNode('end',0,0);
  const g={...previous,name:file.name,nodes:[],edges:[],grid:true};
  const priorEdges=new Map();
  for(const edge of previous.edges) {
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
      if(exit.label && exit.node.nsdType==='case') edge.label=exit.label;
      if(!match && exit.side) {
        edge.fromSide=exit.side;
        if(exit.node.x===n.x) edge.toSide=exit.side;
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
  function sequence(nodes,col,row,exits) {
    for(const s of nodes) {
      const [type]=toSymbol(s);
      const n={...(old.get(s.id)||pNode(type,0,0)),id:s.id};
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
          const group=sequence(b.nodes,center,row,[{node:n,label:b.label,side}]);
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
    const extra=previous.nodes.filter(n=>n.type==='connector');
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
    const label=[prefixes[n.type],n.text.replace(input,'Eingabe ').replace(output,'Ausgabe ')].filter(Boolean).join(' ').trim();
    if(n.type!=='repeat')out.push({id:n.id,label,path});
    for(const branch of n.branches) stepsFor(branch.nodes,out,[path,branch.label].filter(Boolean).join(' › '));
    if(n.type==='repeat')out.push({id:n.id,label,path});
  }
  return out;
}

function variables(steps) {
  const found=new Set();
  for(const step of steps) for(const line of step.label.split('\n')) {
    const hit=/^\s*(?:(?:Eingabe|Für|for|input)\s+([\p{L}_][\p{L}\d_]*)|([\p{L}_][\p{L}\d_]*)\s*(?:←|:=|<-|=(?!=)))/iu.exec(line);
    if(hit)found.add((hit[1]||hit[2]).slice(0,32));
  }
  return found;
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
  const names=variables(steps);
  trace.columns=trace.columns.filter(c=>!c.auto || names.has(c.label) || trace.rows.some(r=>r.cells[c.id]));
  for(const label of names) {
    if(trace.columns.length>=24)break;
    if(!trace.columns.some(c=>c.label===label) && !trace.hiddenVariables?.includes(label)) {
      trace.columns.push({id:uid(),label,auto:true});
    }
  }
  if(!trace.columns.length && !trace.hiddenVariables?.length)trace.columns.push({id:uid(),label:'x',auto:true});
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
    const same=signature(state.nsd.nodes)===sync.structure;
    if(!replace && same) updateSymbols(g,state.nsd);
    else {
      pap.graphs[graph]=writeGraph(state.nsd,replace?blankPAP().graphs[0]:g,!replace && sync.draft);
      if(replace)sync.draft=false;
    }
    if(pap.graphs.length===1)pap.name=state.nsd.name;
  }
  sync.structure=signature(state.nsd.nodes);
  updateTrace(state.trace,state.nsd);
}
