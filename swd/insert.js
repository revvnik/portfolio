import { COL, ROW, occupied, sides } from './grid.js';
import { link, pNode } from './model.js';

// A line is an explicit insertion point. Move entire rows (or columns) on
// the far side of the cut so sibling branches and all other wires stay aligned.
export function insertOnEdge(graph,edgeId,type) {
  const edge=graph.edges.find(e=>e.id===edgeId);
  const a=graph.nodes.find(n=>n.id===edge?.from);
  const b=graph.nodes.find(n=>n.id===edge?.to);
  if(!a || !b || a===b) return null;
  const vertical=a.y!==b.y;
  const axis=vertical?'y':'x',across=vertical?'x':'y';
  const unit=vertical?ROW:COL;
  const dir=Math.sign(b[axis]-a[axis]);
  // Use the child's column when branching and the parent's when merging.
  let line=a.type==='decision' || graph.edges.filter(e=>e.from===a.id).length>1 ? b[across] : a[across];
  const amount=type==='loopStart'?3:1;
  const cell=i=>({[axis]:a[axis]+dir*unit*i,[across]:line});
  let gap=Math.abs(b[axis]-a[axis])/unit-1;
  let offset=1;
  // For a return or bypass, use the neighbouring lane. Placing the new
  // instruction in the middle lane would interrupt the opposite arrow.
  const side=edge.fromSide || (vertical && dir<0?'right':null);
  const vector=sides[side]?.[vertical?0:1];
  if(a[across]===b[across] && vector && (!edge.toSide || edge.toSide===side)) {
    const stride=vector*(vertical?COL:ROW);
    line+=stride;
    offset=Math.max(0,Math.floor((gap+2-amount)/2));
    while(Array.from({length:amount},(_,i)=>cell(offset+i)).some(p=>occupied(graph,p)))line+=stride;
    gap=offset+amount;
  }
  while(offset<=gap && occupied(graph,cell(offset))) offset++;
  let free=0;
  while(free<amount && offset+free<=gap && !occupied(graph,cell(offset+free))) free++;
  if(free<amount) {
    const cut=cell(offset+free)[axis];
    for(const n of graph.nodes) {
      if((n[axis]-cut)*dir>=0)n[axis]+=dir*unit*(amount-free);
    }
  }
  const add=(kind,i)=>{
    const at=cell(i);
    const n=pNode(kind,at.x,at.y);
    n.pinned=true;
    graph.nodes.push(n);
    return n;
  };
  const n=add(type,offset);
  if(type==='comment') {
    // An annotation does not take part in control flow.
    graph.edges.push(link(a,n));
    return n;
  }
  let tail=n;
  if(type==='loopStart') {
    tail=add('loopEnd',offset+2);
    n.associate=tail.id;
    tail.associate=n.id;
    graph.edges.push(link(n,tail));
  }
  const exit=link(tail,b,type==='decision'?'Ja':'');
  if(edge.toSide)exit.toSide=edge.toSide;
  delete edge.toSide;
  edge.to=n.id;
  graph.edges.push(exit);
  return n;
}
