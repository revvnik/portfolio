import test from 'node:test';
import assert from 'node:assert/strict';
import { blankNSD, createState, link, pNode, sNode, structPseudocode } from '../model.js';
import { readGraph, writeGraph, synchronize, recoverLoopDraft } from '../sync.js';
import { execute } from '../trace.js';
import { COL, ROW, loopLanes } from '../grid.js';
import { insertOnEdge } from '../insert.js';

const step=text=>sNode('instruction',text);
function loop(type,text,...body) {
  const block=sNode(type,text);
  block.branches[0].nodes.push(...body);
  return block;
}
const file=(...nodes)=>({...blankNSD(),nodes});
const program=n=>file(step('INPUT x'),n,step('OUTPUT x'));
const result=(tool,source,x)=>execute(tool,source,{x}).rows.at(-1).cells.output;
const coords=g=>new Set(g.nodes.map(n=>[n.x,n.y].join(',')));

test('New projects use diamonds. A change of display keeps the two test positions distinct.',()=>{
  for(const [type,cond,expected] of [['while','x < 0','0'],['repeat','x ≥ 0','1']]) {
    const state=createState();
    assert.equal(state.settings.papLoops,'if');
    state.nsd=program(loop(type,cond,step('x ← x + 1')));
    const original=structPseudocode(state.nsd);
    for(const mode of ['if','blocks','if']) {
      state.settings.papLoops=mode;
      synchronize(state,'nsd');
      const g=state.pap.graphs[0];
      assert.equal(coords(g).size,g.nodes.length);
      const test=g.nodes.find(n=>n.text.startsWith('x ') && !n.text.includes('←'));
      const body=g.nodes.find(n=>n.type==='process');
      assert.equal(test.type,mode==='if'?'decision':type==='while'?'loopStart':'loopEnd');
      assert.equal(test.y<body.y,type==='while');
      assert.equal(result('pap',g,'0'),expected);
      assert.equal(result('nsd',state.nsd,'0'),expected);
      assert.equal(result('pap',g,'-4'),'0');
      const copy=structuredClone(g);
      synchronize(state,'pap');
      assert.equal(state.sync.draft,false);
      assert.deepEqual(g,copy);
      assert.equal(structPseudocode(state.nsd),original);
    }
  }
});

test('A hand-drawn decision at the bottom is a repeat only with a real return arrow',()=>{
  const a=pNode('start',0,0),b=pNode('process',0,ROW,'x ← x + 1');
  const c=pNode('decision',0,2*ROW,'x ≥ 3?'),d=pNode('end',0,3*ROW);
  const g={name:'Von Hand',nodes:[a,b,c,d],edges:[link(a,b),link(b,c),link(c,b,'Nein'),link(c,d,'Ja')]};
  const {draft,file:nsd}=readGraph(g);
  assert.equal(draft,false);
  assert.equal(nsd.nodes.length,1);
  assert.equal(nsd.nodes[0].type,'repeat');
  assert.equal(nsd.nodes[0].text,'x ≥ 3');
  assert.deepEqual(nsd.nodes[0].branches[0].nodes.map(n=>n.id),[b.id]);
  g.edges[2].to=d.id;
  const flat=readGraph(g);
  assert.deepEqual(flat.file.nodes.map(n=>n.type),['instruction','alternative']);
  assert.equal(flat.draft,false);
});

test('A negative loop guard is inverted exactly once and stays editable from either side',()=>{
  for(const foot of [true,false]) {
    const state=createState(),g=state.pap.graphs[0];
    const [a,d]=g.nodes,b=pNode('process',-COL,ROW,'x ← x + 1');
    const c=pNode('decision',0,ROW,foot?'x < 3?':'x ≥ 3?');
    g.nodes.push(b,c);
    g.edges=[link(a,foot?b:c),link(b,c),link(c,b,foot?'Ja':'Nein'),link(c,d,foot?'Nein':'Ja')];
    const before=structuredClone(g.edges);
    synchronize(state,'pap');
    const n=state.nsd.nodes[0];
    assert.equal(n.type,foot?'repeat':'while');
    assert.match(n.text,/^NICHT /);
    n.text=foot?'x ≥ 5':'x < 5';
    synchronize(state,'nsd');
    assert.deepEqual(g.edges,before);
    assert.equal(result('pap',g,'2'),'');
    assert.equal(execute('pap',g,{x:'2'}).rows.at(-1).cells.v0,'5');
    synchronize(state,'pap');
    assert.equal(state.nsd.nodes[0].type,n.type);
    assert.equal(execute('nsd',state.nsd,{x:'2'}).rows.at(-1).cells.v0,'5');
  }
});

test('Nested loops and an ordinary if survive both representations, with empty branches',()=>{
  const choice=sNode('alternative','x = 0');
  choice.branches[1].nodes.push(step('y ← 4'));
  const child=loop('repeat','x ≥ 5',choice,step('x ← x + 1'));
  const outer=loop('while','x < 5',child);
  const original=program(outer);
  for(const mode of ['if','blocks']) {
    const graph=writeGraph(original,undefined,false,mode);
    if(mode==='if') {
      const rails=loopLanes(graph.edges,new Map(graph.nodes.map(n=>[n.id,n])));
      assert.ok([...rails.values()].some(x=>x>COL/2));
    }
    const converted=readGraph(graph);
    assert.equal(converted.draft,false);
    assert.equal(structPseudocode(converted.file),structPseudocode(original));
    assert.equal(result('pap',graph,'-1'),'5');
    assert.equal(result('nsd',converted.file,'-1'),'5');
  }
});

test('A branch may return to a common guard or leave through its own exit.',()=>{
  const a=pNode('start',0,0),guard=pNode('decision',0,ROW,'x < 5?'),c=pNode('decision',0,2*ROW,'y?');
  const l=pNode('process',-COL,3*ROW,'x++'),r=pNode('process',COL,3*ROW,'x += 2'),end=pNode('end',0,4*ROW);
  const g={nodes:[a,guard,c,l,r,end],edges:[link(a,guard),link(guard,c,'Ja'),link(guard,end,'Nein'),
    link(c,l,'Ja'),link(c,r,'Nein'),link(l,guard),link(r,guard)]};
  const nsd=readGraph(g);
  assert.equal(nsd.draft,false);
  assert.equal(nsd.file.nodes[0].type,'while');
  assert.equal(nsd.file.nodes[0].branches[0].nodes[0].type,'alternative');
  g.edges.at(-1).to=end.id;
  const multiple=readGraph(g);
  assert.equal(multiple.draft,false);
  assert.equal(multiple.file.nodes[0].type,'forever');
  assert.equal(execute('nsd',multiple.file,{x:1,y:'false'}).rows.at(-1).cells.v0,'3');
  // A second entry into the middle of the cycle remains ambiguous.
  g.edges.push(link(a,l));
  assert.ok(readGraph(g).draft);
});

test('Counters expand to editable steps. Only unchanged helpers fold back into a for loop.',()=>{
  for(const decl of ['i ← 1 bis 3','i ← 3 bis 1 Schritt -1','i in [2,3,1]']) {
    const original=program(loop('for',decl,step('x += i')));
    const graph=writeGraph(original,undefined,false,'if');
    assert.ok(graph.nodes.some(n=>n.type==='decision'));
    assert.equal(result('pap',graph,'0'),'6');
    assert.equal(structPseudocode(readGraph(graph).file),structPseudocode(original));
    const helper=graph.nodes.find(n=>n.type==='process');
    helper.text='k ← 12';
    const edited=readGraph(graph);
    assert.equal(edited.file.nodes[1].text,'k ← 12');
    assert.equal(edited.file.nodes[2].type,'while');
  }
});

test('Inserting on a return arrow adds a step to the loop body, leaving the forward path clear',()=>{
  const original=program(loop('while','x < 0',step('x ← x + 1')));
  const graph=writeGraph(original,undefined,false,'if');
  const back=graph.edges.find(e=>e.fromSide==='right');
  const n=insertOnEdge(graph,back.id,'process');
  assert.equal(n.x,COL);
  n.text='x += 1';
  const nsd=readGraph(graph);
  assert.equal(nsd.draft,false);
  assert.equal(nsd.file.nodes[1].branches[0].nodes.length,2);
  assert.equal(result('nsd',nsd.file,'-3'),'1');
  assert.equal(result('pap',graph,'-3'),'1');
});

function squareRoot() {
  const state=createState(),g=state.pap.graphs[0];
  const [start,end]=g.nodes;
  end.y=7*ROW;
  const input=pNode('input',0,ROW,'Zahl'),init=pNode('process',0,2*ROW,'Teiler = 1');
  const divide=pNode('process',0,3*ROW,'Ergebnis = Zahl / Teiler');
  const equal=pNode('decision',0,4*ROW,'Ergebnis = Teiler?'),less=pNode('decision',0,5*ROW,'Ergebnis < Teiler?');
  const yes=pNode('output',COL,4*ROW,'Teiler'),no=pNode('output',COL,5*ROW,'"keine"');
  const next=pNode('process',0,6*ROW,'Teiler = Teiler + 1');
  g.nodes.push(input,init,divide,equal,less,yes,no,next);
  g.edges.push(link(start,input),link(input,init),link(init,divide),link(divide,equal),
    link(equal,yes,'Ja'),link(equal,less,'Nein'),link(less,next,'Nein'),link(less,no,'Ja'),
    link(yes,end),link(no,end),{...link(next,divide),fromSide:'left',toSide:'top'});
  return state;
}

test('Square root search keeps both exits and increments only before a new division',()=>{
  const state=squareRoot(),g=state.pap.graphs[0],before=structuredClone(g);
  synchronize(state,'pap');
  const [,init,body]=state.nsd.nodes;
  assert.equal(state.sync.draft,false);
  assert.deepEqual(g,before);
  assert.equal(init.text,'Teiler = 1');
  assert.equal(body.type,'forever');
  const [division,first]=body.branches[0].nodes;
  assert.equal(division.text,'Ergebnis = Zahl / Teiler');
  const second=first.branches[1].nodes[0];
  for(const test of [first,second]) {
    const [out,exit]=test.branches[0].nodes;
    assert.equal(test.type,'alternative');
    assert.match(out.text,/^OUTPUT /);
    assert.equal(exit.type,'jump');
    assert.equal(exit.text,'leave');
  }
  assert.equal(second.branches[1].nodes[0].text,'Teiler = Teiler + 1');
  const code=structPseudocode(state.nsd);
  for(const [Zahl,expected,passes] of [[1,'1',1],[2,'keine',2],[9,'3',3],[15,'keine',4],[16,'4',4]]) {
    for(const [tool,source] of [['pap',g],['nsd',state.nsd],['manual',code]]) {
      const rows=execute(tool,source,{Zahl}).rows.map(row=>row.cells);
      assert.deepEqual(rows.filter(r=>r.output).map(r=>r.output),[expected]);
      assert.equal(rows.filter(r=>r.step===division.text).length,passes);
      assert.equal(rows.filter(r=>r.step==='Teiler = Teiler + 1').length,passes-1);
    }
  }
  const ids=state.trace.rows.map(r=>r.id);
  synchronize(state,'pap');
  assert.deepEqual(state.trace.rows.map(r=>r.id),ids);
  state.nsd.nodes[2].branches[0].nodes[1].text='Teiler = Ergebnis';
  synchronize(state,'nsd');
  assert.deepEqual(g.edges,before.edges);
  assert.equal(g.nodes.find(n=>n.id===first.id).text,'Teiler = Ergebnis?');
});

test('Switching loop styles keeps the shared continuation outside the loop',()=>{
  const state=squareRoot();
  synchronize(state,'pap');
  state.nsd.nodes.push(step('OUTPUT "fertig"'));
  for(const mode of ['if','blocks','if']) {
    state.settings.papLoops=mode;
    synchronize(state,'nsd');
    const g=state.pap.graphs[0];
    assert.equal(g.nodes.filter(n=>n.type==='decision').length,2);
    assert.equal(g.nodes.filter(n=>n.type==='loopStart').length,mode==='if'?0:1);
    const recovered=readGraph(g);
    assert.equal(recovered.draft,false);
    assert.equal(structPseudocode(recovered.file),structPseudocode(state.nsd));
    for(const [Zahl,root] of [[25,'5'],[26,'keine']]) {
      const data=execute('pap',g,{Zahl});
      assert.deepEqual(data.rows.map(row=>row.cells.output).filter(Boolean),[root,'fertig']);
    }
  }
});

test('Reopen a linked provisional draft, preserving manual values, labels and disconnected projects',()=>{
  const state=squareRoot(),g=state.pap.graphs[0];
  const back=g.edges.pop();
  synchronize(state,'pap');
  g.edges.push(back);
  state.sync.draft='complex';
  state.trace.rows[0].cells.note='Von Hand';
  state.nsd.nodes[2].comment='Notiz';
  const saved=structuredClone(state);
  assert.ok(recoverLoopDraft(state));
  assert.equal(state.sync.draft,false);
  assert.equal(state.nsd.nodes[2].type,'forever');
  assert.equal(state.nsd.nodes[2].branches[0].nodes[0].comment,'Notiz');
  assert.equal(state.trace.rows[0].cells.note,'Von Hand');
  assert.deepEqual(state.pap,saved.pap);
  assert.equal(recoverLoopDraft(state),false);
  saved.nsd.nodes[2].text='Unabhängige Änderung';
  assert.equal(recoverLoopDraft(saved),false);
  saved.sync.enabled=false;
  assert.equal(recoverLoopDraft(saved),false);
});

test('Missing or inconsistent exit paths keep the draft instead of inventing wires',()=>{
  const state=squareRoot(),graph=state.pap.graphs[0];
  graph.edges.splice(-2,1);
  const old=structuredClone(graph);
  assert.ok(readGraph(graph).draft);
  assert.deepEqual(graph,old);
});
