// A loop is identified by its control flow, never its position, shape name or caption.
// Work on copies so the user's ports, edge labels and grid remain untouched.
import { link, pNode } from './model.js';
import { testText, binaryOrder, counterSpec } from './program.js';

function findLoop(graph) {
  const nodes=new Map();
  for(const n of graph.nodes)if(n.type!=='comment' && n.type!=='title')nodes.set(n.id,{n,ins:[],outs:[]});
  for(const e of graph.edges) {
    const a=nodes.get(e.from),b=nodes.get(e.to);
    if(a && b) {a.outs.push(e);b.ins.push(e);}
  }
  const start=[...nodes.values()].find(v=>v.n.type==='start');
  if(!start)return;
  // Iterative DFS finds returns to an active ancestor, inner cycles first.
  const returns=new Map(),stack=[];
  function enter(v) { v.active=true; v.visited=true; v.index=0; stack.push(v); }
  enter(start);
  while(stack.length) {
    const v=stack.at(-1),e=v.outs[v.index++];
    if(!e) {v.active=false;stack.pop();continue;}
    const next=nodes.get(e.to);
    if(next.active) {
      if(!returns.has(next))returns.set(next,[]);
      returns.get(next).push(v);
    } else if(!next.visited)enter(next);
  }
  function binary(v) {
    return v.n.type==='decision' && (!v.n.nsdType || v.n.nsdType==='alternative') && v.outs.length===2;
  }
  for(const [header,backs] of returns) {
    // All predecessors up to the entry belong to the same natural loop.
    const members=new Set(backs);
    for(const v of members)if(v!==header)for(const e of v.ins)members.add(nodes.get(e.from));
    members.add(header);
    if(members.has(start))continue; // a second entry, no unique structured interpretation
    const inside=e=>members.has(nodes.get(e.to));
    const exits=[];
    for(const v of members)for(const e of v.outs)if(!inside(e))exits.push(e);
    if(exits.length!==1)continue;
    const exit=exits[0],test=nodes.get(exit.from);
    if(!binary(test))continue;
    const head=test===header;
    if(!head && (backs.length!==1 || test!==backs[0]))continue;
    const [positive,negative]=binaryOrder(test.outs);
    const invert=head ? positive===exit : negative===exit;
    return {header:header.n,backs,test:test.n,inside:positive===exit?negative:positive,exit,invert,head,nodes};
  }
}

// The structured reader already understands native start/end pairs. Split the
// test into a virtual pair at the actual entry and exit, preserving its identity.
export function normalizeDecisionLoops(graph) {
  if(!graph.nodes.some(n=>n.type==='decision'))return graph;
  const g={...graph,nodes:graph.nodes.map(n=>({...n})),edges:graph.edges.map(e=>({...e}))};
  for(let i=0;i<graph.nodes.length;i++) {
    const loop=findLoop(g);
    if(!loop)break;
    const {header,backs,test,inside,exit,invert,head,nodes}=loop;
    const raw=testText(test.text);
    const predicate=invert?(/^NICHT \((.*)\)$/s.exec(raw)?.[1]??'NICHT ('+raw+')'):raw;
    const tail=pNode('loopEnd',test.x,test.y,head?'':predicate);
    const counter=test.counter;
    const folded=head && !invert && counter && test.text===counter.check &&
      counter.parts.every(({id,text})=>{
        const v=nodes.get(id);
        return v?.n.type==='process' && v.n.text===text && v.outs.length===1 && !v.n.disabled;
      }) && backs.length===1 && backs[0].n.id===counter.step &&
      nodes.get(counter.init).outs[0].to===test.id && nodes.get(test.id).ins.length===2 &&
      (!counter.pick || inside.to===counter.pick && nodes.get(counter.pick).ins.length===1);
    tail.associate=test.id;
    test.type='loopStart';
    test.associate=tail.id;
    test.decisionLoop=true;
    test.negativeLoop=invert;
    test.nsdType=folded?'for':!head?'repeat':test.asLoop==='forever' && predicate==='wahr'?'forever':'while';
    test.text=folded?counter.text:head?predicate:'';
    g.nodes.push(tail);
    const backIds=new Set(backs.map(v=>v.n.id));
    g.edges=g.edges.filter(e=>e.from!==test.id);
    for(const e of g.edges) {
      if(e.to===test.id && (!head || backIds.has(e.from)))e.to=tail.id;
      else if(!head && e.to===header.id)e.to=test.id;
    }
    const first=head?inside.to:header.id;
    g.edges.push(link(test,first===test.id?tail.id:first),link(tail,exit.to));
    if(folded) {
      // Only collapse our own unchanged auxiliary steps. Hand edits remain
      // visible as explicit statements around a normal while loop.
      for(const {id} of counter.parts) {
        const next=g.edges.find(e=>e.from===id).to;
        g.edges=g.edges.filter(e=>e.from!==id);
        for(const e of g.edges)if(e.to===id)e.to=next;
      }
      g.nodes=g.nodes.filter(n=>!counter.parts.some(p=>p.id===n.id));
    }
  }
  return g;
}

export function counterSteps(text,unique) {
  const spec=counterSpec(text);
  if(!spec)return null;
  const {name,start,end,step,each}=spec;
  if(each) {
    const idx=unique('index'),list=unique('liste');
    return {init:list+' ← '+each+'\n'+idx+' ← 0',check:idx+' < Länge('+list+')?',
      pick:name+' ← '+list+'['+idx+']',step:idx+' ← '+idx+' + 1'};
  }
  const delta=Number(step.replace(',','.'));
  if(!Number.isFinite(delta) || !delta)return null;
  return {init:name+' ← '+start,check:name+(delta<0?' ≥ ':' ≤ ')+end+'?',
    step:name+' ← '+name+(delta<0?' - ':' + ')+step.replace(/^[-+]/,'')};
}
