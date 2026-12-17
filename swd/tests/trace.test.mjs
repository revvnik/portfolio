import test from 'node:test';
import assert from 'node:assert/strict';
import { blankNSD, blankPAP, samplePAP, sampleNSD, sampleTrace, sNode, structPseudocode } from '../model.js';
import { writeGraph } from '../sync.js';
import { execute } from '../trace.js';

const run=(text,values)=>execute('manual',text,values);
const cells=result=>result.rows.map(row=>row.cells);
const last=result=>cells(result).at(-1).output;

test('Only the attempted path asks for input and contributes snapshots',()=>{
  const text='Eingabe x\nWenn x > 0 dann\nEingabe y\nAusgabe x*y\nSonst\nAusgabe „negativ oder null“\nEnde Wenn';
  assert.deepEqual(run(text).needed,[{name:'x',count:1}]);
  assert.deepEqual(run(text,{x:'4'}).needed,[{name:'y',count:1}]);
  const positive=run(text,{x:'4',y:'2,5'});
  assert.equal(last(positive),'10');
  assert.equal(positive.rows.length,4);
  assert.equal(positive.rows[1].cells.note,'Ja');
  assert.equal(positive.rows[1].cells.v1,undefined);
  assert.equal(positive.rows[2].cells.v1,'2,5');
  const negative=run(text,{x:'-3'});
  assert.equal(last(negative),'negativ oder null');
  assert.equal(negative.rows.length,3);
  assert.equal(negative.rows[1].cells.note,'Nein');
  assert.deepEqual(negative.requested,['x']);
});

test('User can run every bundled source with the same input without mutating data',()=>{
  const sources={pap:samplePAP().graphs[0],nsd:sampleNSD(),manual:structPseudocode(sampleNSD()),
    table:sampleTrace().rows.map(r=>r.cells.step).join('\n')};
  for(const [key,data] of Object.entries(sources)) {
    const before=structuredClone(data);
    assert.deepEqual(execute(key,data).needed,[{name:'zahl',count:1}]);
    assert.equal(last(execute(key,data,{zahl:'7'})),'ungerade');
    assert.equal(last(execute(key,data,{zahl:'12'})),'gerade');
    assert.deepEqual(data,before);
  }
  assert.throws(()=>execute('pap',blankPAP().graphs[0]),/verbinde/);
});

test('Collect neighbouring inputs, infer missing initial values and handle repeated reads',()=>{
  assert.deepEqual(run('INPUT a\nINPUT b\nOUTPUT a + b').needed,[{name:'a',count:1},{name:'b',count:1}]);
  assert.deepEqual(run('U ← R * I').needed,[{name:'R',count:1},{name:'I',count:1}]);
  const code='summe ← 0\nFÜR i ← 1 bis 3 WIEDERHOLE\nEINGABE n\nsumme += n\nENDE SCHLEIFE\nAUSGABE summe';
  assert.deepEqual(run(code,{n:'1;2'}).needed,[{name:'n',count:3}]);
  const data=run(code,{n:'1;2;3'});
  assert.equal(last(data),'6');
  assert.deepEqual(cells(data).filter(c=>c.note).map(c=>c.note),['Ja','Ja','Ja','Nein']);
  assert.equal(cells(data)[0].v0,'0');
});

test('School operators, strings, short-circuit conditions, cases and list snapshots',()=>{
  assert.equal(last(run('a := 3 * (4 + 2)\nb <- 7 DIV 2\nAUSGABE a MOD 5 + b^2')),'12');
  assert.equal(last(run('n ← 0\nWENN n ≠ 0 UND 1 / n > 1 DANN\nOUTPUT 1\nSONST\nOUTPUT 0\nENDE WENN')),'0');
  assert.equal(last(run('INPUT name\nOUTPUT „Hallo“, name',{name:'Anna'})),'Hallo Anna');
  assert.equal(last(run('FALL x\nIST 3, 5\nOUTPUT "ungerade"\nSONST\nOUTPUT "sonst"\nENDE FALL',{x:'5'})),'ungerade');
  assert.equal(last(run('a ← 2,5 * 2\nAUSGABE „1,5“, a')),'1,5 5');
  const array=run('a ← [1,2,3]\na[0] += 4\nAUSGABE Länge(a), a[0]');
  assert.equal(array.rows[0].cells.v0,'[1, 2, 3]');
  assert.equal(last(array),'3 5');
  assert.equal(last(run('x ← 0\nREPEAT\nx++\nUNTIL x ≥ 1\nWHILE x < 3 DO\nx += 1\nEND WHILE\nOUTPUT x')),'3');
});

test('Disabling a container skips its complete body in either diagram',()=>{
  const n=sNode('repeat','x > 7');
  n.disabled=true;
  n.branches[0].nodes.push(sNode('instruction','x ← x + 1'));
  const file={...blankNSD(),nodes:[sNode('instruction','x ← 3'),n,sNode('instruction','OUTPUT x')]};
  assert.equal(last(execute('nsd',file)),'3');
  for(const mode of ['if','blocks'])assert.equal(last(execute('pap',writeGraph(file,undefined,false,mode))),'3');
});

test('Inconsistent diagrams and invalid code give useful bounded failures',()=>{
  const g=samplePAP().graphs[0];
  g.edges[3].label='Ja';
  assert.throws(()=>execute('pap',g,{zahl:'3'}),/eindeutig/);
  assert.throws(()=>run('x ← 2 / 0'),/Division durch null/);
  assert.throws(()=>run('x ← constructor("run")'),/Unbekannte Funktion/);
  assert.throws(()=>run('x ← 0\nSOLANGE wahr\nx++\nENDE SCHLEIFE'),/1\.000/);
  assert.throws(()=>run('WENN x\nx ← 0'),/Schließe alle/);
  assert.throws(()=>run('FÜR i ← 1 bis 3 Schritt 0\nOUTPUT i\nENDE SCHLEIFE'),/Schrittweite/);
});
