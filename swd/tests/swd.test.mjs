import test from 'node:test';
import assert from 'node:assert/strict';
import { blankNSD, createState, link, pNode, sNode, samplePAP, sampleNSD, structPseudocode } from '../model.js';
import { COL, ROW, normalizeGrid, route, snap, port } from '../grid.js';
import { readGraph, writeGraph, synchronize } from '../sync.js';
import { writePAP } from '../formats.js';

const sequence = (...nodes)=>({...blankNSD(),nodes});
const occupiedKeys = graph=>new Set(graph.nodes.map(n=>n.x+','+n.y));
const labels = state=>state.trace.rows.map(r=>r.cells.step);
const code = file=>structPseudocode(file).trim();

test('Empty workbench has no implied wires. Unwired symbols appear in both views.',()=>{
  const state=createState(),graph=state.pap.graphs[0];
  assert.equal(state.sync.enabled,true);
  assert.deepEqual(graph.edges,[]);
  graph.nodes.push(pNode('input',0,ROW,'zahl'));
  synchronize(state,'pap');
  assert.equal(state.sync.draft,'open');
  assert.deepEqual(labels(state),['Eingabe zahl']);
  state.nsd.nodes[0].text='INPUT menge';
  synchronize(state,'nsd');
  assert.equal(graph.nodes.at(-1).text,'menge');
  assert.deepEqual(graph.edges,[]);
  state.nsd.nodes.push(sNode('instruction','OUTPUT menge'));
  synchronize(state,'nsd');
  assert.deepEqual(state.pap.graphs[0].edges,[]);
});

test('Grid migration is stable and typed, keeps edges and separates collisions',()=>{
  const graph=samplePAP().graphs[0];
  delete graph.grid;
  graph.nodes[1].y=30;
  graph.nodes[2].x=0.1;
  const before=structuredClone(graph.edges);
  normalizeGrid(graph);
  assert.equal(occupiedKeys(graph).size,graph.nodes.length);
  assert.deepEqual(graph.edges,before);
  for(const n of graph.nodes) assert.deepEqual(snap(n),{x:n.x,y:n.y});
  const after=structuredClone(graph);
  normalizeGrid(graph);
  assert.deepEqual(graph,after);
});

test('Port routing respects all sixteen side choices, avoiding an intervening block',()=>{
  const box=(x,y)=>({type:'process',x,y,w:176,h:52,left:x-88,right:x+88,top:y-26,bottom:y+26});
  const a=box(0,0),b=box(0,2*ROW),middle=box(0,ROW);
  const sides=['top','bottom','left','right'];
  for(const fromSide of sides)for(const toSide of sides) {
    const {points}=route(a,b,[a,b,middle],{fromSide,toSide});
    assert.deepEqual(points[0],port(a,fromSide));
    assert.deepEqual(points.at(-1),port(b,toSide));
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[u,v]=points[i];
      assert.ok(x===u || y===v);
      for(const n of [a,middle,b]) assert.ok(Math.max(x,u)<=n.left || Math.min(x,u)>=n.right ||
        Math.max(y,v)<=n.top || Math.min(y,v)>=n.bottom,JSON.stringify({fromSide,toSide,points}));
    }
  }
});

test('File export keeps empty rows, columns and chosen attachment sides',()=>{
  const state=createState(),g=state.pap.graphs[0];
  g.nodes[1].x=COL*3;
  g.nodes[1].y=ROW*4;
  g.edges.push({...link(...g.nodes),fromSide:'right',toSide:'top'});
  const xml=writePAP(state.pap);
  assert.match(xml,/COLUMN="3" ROW="5"/);
  assert.match(xml,/SWD_FROM_SIDE="right" SWD_TO_SIDE="top"/);
});

test('Nested loops and branches survive both directions, including empty lanes',()=>{
  const loop=sNode('while','i < 9'),either=sNode('alternative','i MOD 2 = 0');
  const inner=sNode('alternative','i > 3');
  inner.branches[1].nodes.push(sNode('instruction','OUTPUT i'));
  either.branches[0].nodes.push(inner,sNode('call','check(i)'));
  either.branches[1].nodes.push(sNode('instruction','x ← 5'));
  loop.branches[0].nodes.push(either,sNode('instruction','i ← i + 1'));
  const file=sequence(sNode('instruction','INPUT i'),loop,sNode('instruction','OUTPUT i'));
  const graph=writeGraph(file),result=readGraph(graph);
  assert.equal(occupiedKeys(graph).size,graph.nodes.length);
  assert.equal(result.draft,false);
  assert.equal(code(result.file),code(file));
});

test('Conditional back-edge becomes a loop, disconnected nodes stay visible',()=>{
  const nodes=[pNode('start',0,0),pNode('decision',0,ROW,'x > 0?'),pNode('process',COL,ROW,'x ← x - 1'),pNode('end',0,2*ROW)];
  const [a,b,c,d]=nodes;
  const g={name:'Zähler',nodes,edges:[link(a,b),link(b,d,'Nein'),link(b,c,'Ja'),link(c,b)]};
  const result=readGraph(g);
  assert.equal(result.draft,false);
  assert.match(code(result.file),/^SOLANGE x > 0 WIEDERHOLE/);
  g.nodes.push(pNode('output',0,3*ROW,'x'));
  const next=readGraph(g);
  assert.equal(next.draft,'open');
  assert.equal(next.file.nodes.at(-1).text,'OUTPUT x');
});

test('Text edits preserve coordinates, side choices, branch labels and colours',()=>{
  const state=createState();
  state.pap=samplePAP();
  const g=state.pap.graphs[0];
  g.edges[2].fromSide='top';
  g.edges[2].label='wahr';
  const geometry=g.nodes.map(({id,x,y})=>({id,x,y}));
  const arrows=structuredClone(g.edges);
  synchronize(state,'pap');
  state.nsd.nodes[1].text='zahl > 10';
  state.nsd.nodes[1].color='#bbccdd';
  synchronize(state,'nsd');
  assert.equal(g.nodes[2].text,'zahl > 10?');
  assert.deepEqual(g.nodes.map(({id,x,y})=>({id,x,y})),geometry);
  assert.deepEqual(g.edges,arrows);
  g.nodes[2].text='zahl < 20?';
  synchronize(state,'pap');
  assert.equal(state.nsd.nodes[1].text,'zahl < 20');
  assert.equal(state.nsd.nodes[1].color,'#bbccdd');
  assert.equal(state.trace.rows[2].path,'Ja');
  assert.equal(state.trace.rows[3].path,'Nein');
});

test('Trace follows identities and cannot mutate either diagram',()=>{
  const state=createState();
  state.nsd=sampleNSD();
  synchronize(state,'nsd');
  const old=structuredClone(state);
  const row=state.trace.rows[2],id=state.trace.columns[0].id;
  row.cells[id]='8';
  row.cells.note='von Hand';
  synchronize(state,'trace');
  assert.deepEqual(state.pap,old.pap);
  assert.deepEqual(state.nsd,old.nsd);
  state.nsd.nodes.unshift(sNode('instruction','x ← 0'));
  synchronize(state,'nsd');
  assert.equal(state.trace.rows[3].cells[id],'8');
  state.nsd.nodes.pop();
  synchronize(state,'nsd');
  assert.equal(state.trace.rows.at(-1).cells.note,'von Hand');
  assert.equal(state.trace.rows.at(-1).source,undefined);
});

test('Disabling sync leaves unrelated documents untouched',()=>{
  const state=createState();
  state.sync.enabled=false;
  state.pap=samplePAP();
  const before=structuredClone(state);
  synchronize(state,'pap');
  synchronize(state,'nsd');
  assert.deepEqual(state,before);
});
