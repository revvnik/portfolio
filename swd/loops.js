// A loop is identified by its control flow, never its position, shape name or caption.
// Work on copies so the user's ports, edge labels and grid remain untouched.
import { link, pNode } from './model.js';
import { testText, binaryOrder, counterSpec } from './program.js';

// Follow the straight arms leaving the cycle up to their first shared
// successor. Anything after that successor belongs outside the loop. Never
// clone a shared instruction or guess how an extra decision should be split.
function exitArms(exits,nodes) {
  const paths=exits.map(edge=>{
    const path=new Map();
    while(!path.has(edge.to)) {
      path.set(edge.to,edge);
      const v=nodes.get(edge.to);
      if(v.ins.length!==1 || v.outs.length!==1 ||
          !['input','output','process','call','connector'].includes(v.n.type))break;
      edge=v.outs[0];
    }
    return path;
  });
  const join=[...paths[0].keys()].find(id=>paths.every(path=>path.has(id)));
  if(!join)return;
  return {join,ends:paths.map(path=>path.get(join))};
}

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
    if(!exits.length || !exits.every(e=>binary(nodes.get(e.from))))continue;
    const exit=exits[0],test=nodes.get(exit.from);
    const head=test===header;
    if(exits.length>1 || !head && (backs.length!==1 || test!==backs[0])) {
      const arms=exitArms(exits,nodes);
      if(arms)return {header:header.n,backs,arms};
      continue;
    }
    const [positive,negative]=binaryOrder(test.outs);
    const invert=head ? positive===exit : negative===exit;
    return {header:header.n,backs,test:test.n,inside:positive===exit?negative:positive,exit,invert,head,nodes};
  }
}

// A check in the middle of a loop can have side effects on either path.
// Keep every check where the PAP put it. Each exiting arm gets a local
// Structorizer leave instruction, while the actual back edge repeats.
function wrapExits(g,{header,backs,arms}) {
  const start=pNode('loopStart',header.x,header.y,'');
  const end=pNode('loopEnd',header.x,header.y,'');
  start.id=header.loopRef || 'cycle-'+header.id;
  start.nsdType='forever';
  start.associate=end.id;
  end.associate=start.id;
  const backIds=new Set(backs.map(v=>v.n.id));
  for(const e of g.edges)if(e.to===header.id)e.to=backIds.has(e.from)?end.id:start.id;
  g.nodes.push(start,end);
  g.edges.push(link(start,header),link(end,arms.join));
  for(const e of arms.ends) {
    const leave=pNode('process',header.x,header.y,'leave');
    leave.id=e.leaveRef || 'leave-'+e.id;
    leave.nsdType='jump';
    e.to=leave.id;
    g.nodes.push(leave);
    g.edges.push(link(leave,end));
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
    if(loop.arms) {wrapExits(g,loop);continue;}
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
