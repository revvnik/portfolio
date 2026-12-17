import test from 'node:test';
import assert from 'node:assert/strict';
import { link,pNode,samplePAP } from '../model.js';
import { insertOnEdge } from '../insert.js';
import { ROW,COL } from '../grid.js';

test('An inserted step keeps labels and ports and moves only rows past the cut',()=>{
  const g=samplePAP().graphs[0];
  const e=g.edges[2];
  const {from,to}=e;
  Object.assign(e,{fromSide:'left',toSide:'top'});
  const n=insertOnEdge(g,e.id,'process');
  assert.deepEqual([n.x,n.y],[-COL,3*ROW]);
  assert.deepEqual([e.from,e.to,e.label,e.fromSide,e.toSide],[from,n.id,'Ja','left',undefined]);
  assert.deepEqual(g.nodes.slice(0,6).map(n=>n.y),[0,ROW,2*ROW,4*ROW,4*ROW,5*ROW]);
  assert.deepEqual([g.edges.at(-1).from,g.edges.at(-1).to,g.edges.at(-1).toSide],[n.id,to,'top']);
  assert.equal(new Set(g.nodes.map(n=>[n.x,n.y].join())).size,g.nodes.length);
});

test('Use a vacant cell first, then move neighbours in the arrow direction',()=>{
  for(const sign of [-1,1]) {
    const a=pNode('input',0,0),b=pNode('output',2*sign*COL,0);
    const g={nodes:[a,b],edges:[link(a,b)]};
    const n=insertOnEdge(g,g.edges[0].id,'process');
    assert.equal(b.x,2*sign*COL);
    assert.equal(n.x,sign*COL);
    const m=insertOnEdge(g,g.edges[0].id,'process');
    assert.equal(m.x,sign*COL);
    assert.equal(n.x,2*sign*COL);
    assert.equal(b.x,3*sign*COL);
  }
});

test('A loop pair reserves room for its body. A comment leaves the original flow intact.',()=>{
  const a=pNode('start',0,0),b=pNode('end',0,ROW);
  const g={nodes:[a,b],edges:[link(a,b)]};
  const head=insertOnEdge(g,g.edges[0].id,'loopStart');
  const tail=g.nodes.find(n=>n.id===head.associate);
  assert.equal(tail.associate,head.id);
  assert.equal(tail.y-head.y,2*ROW);
  assert.deepEqual(g.edges.map(e=>[e.from,e.to]),[[a.id,head.id],[head.id,tail.id],[tail.id,b.id]]);
  const before=structuredClone(g.edges);
  insertOnEdge(g,g.edges[1].id,'comment');
  assert.deepEqual(g.edges.slice(0,3),before);
});
