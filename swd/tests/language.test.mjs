import test from 'node:test';
import assert from 'node:assert/strict';
import { candidateVariables, createState, link, pNode, sNode, structPseudocode } from '../model.js';
import { preparePAP } from '../program.js';
import { readGraph, recoverLoopDraft, synchronize, updateTrace } from '../sync.js';
import { execute } from '../trace.js';

const run=(code,args)=>execute('manual',code,args);
const last=result=>result.rows.at(-1).cells;
const output=(code,args)=>last(run(code,args)).output;

test('Inputs accept articles, lists, descriptions, prompts and alternative spellings',()=>{
  for(const label of ['Eingabe von xDez','eingabe: von xDez','INPUT von xDez','Lies xDez ein!',
    'Bitte geben Sie die Zahl xDez ein.','xDez einlesen','xDez eingeben','Eingabe der Variablen xDez',
    'Eingabe einer positiven Ganzzahl (xDez)','Eingabe von xDez (Integer)','E: xDez',
    'INPUT "Wie viele?", xDez','lies xDez vom Benutzer ein','READ(xDez)']) {
    assert.deepEqual(run(label).needed,[{name:'xDez',count:1}],label);
    assert.equal(output(label+'\nZeige XDEZ an',{xDeZ:42}),'42',label);
  }
  for(const label of ['Eingabe von a, b','Gib a und b ein','Eingabe von zwei Zahlen a und b','Lies a sowie b ein']) {
    assert.deepEqual(run(label).needed,[{name:'a',count:1},{name:'b',count:1}],label);
    assert.equal(output(label+'\nGib a und B aus',{a:2,B:4}),'2 4');
  }
  const task='Eingabe von Wert\nwert auf WERT plus eins setzen\nAusgabe von wErT';
  assert.deepEqual(candidateVariables(task),['Wert']);
  assert.deepEqual(run(task,{wert:6}).columns,[{id:'v0',label:'Wert'}]);
  assert.equal(last(execute('table',task,{wert:6})).output,'7');
});

test('German assignment, arithmetic and text instructions keep the values in one column',()=>{
  for(const statement of ['setze x auf 3','Setz die Variable x auf den Wert 3','x auf drei setzen',
    'x wird auf 3 gesetzt','initialisiere x mit 3','x mit 3 initialisieren','Weise der Variablen x den Wert 3 zu',
    'speichere 3 in x','3 in x speichern','x bekommt 3','Berechne x = 1 plus 2','x ← 6 geteilt durch zwei']) {
    assert.equal(output(statement+'\nAusgabe von X'),'3',statement);
  }
  for(const [cmd,want] of [
    ['Erhöhe x um eins',9],['x um 2 erhoehen',10],['X wird um 2 erhöht',10],
    ['Zähle x um drei hoch',11],['Addiere 2 zu x',10],['3 zu x addieren',11],['x++',9],
    ['verringere X um 1',7],['reduziere x um zwei',6],['Subtrahiere 3 von x',5],['Ziehe 2 von x ab',6],
    ['Multipliziere X mit 2',16],['x durch 2 teilen',4],['x ganzzahlig durch 3 teilen',2],
    ['HALBIERE x',4],['x verdoppeln',16],['Quadriere x',64],['x %= 5',3],['--x',7],
    ['Setze X auf x mal zwei minus 3',13],['Setze X auf die Summe aus x und 1',9]
  ])assert.equal(output('X := 8\n'+cmd+'\nx ausgeben'),String(want),cmd);
  assert.equal(output('setze s auf „Eins PLUS Zwei und x“\nGib S aus'),'Eins PLUS Zwei und x');
  assert.equal(output('Keine ganzzahlige Wurzel ausgeben'),'Keine ganzzahlige Wurzel');
  assert.equal(output('eins ← 27\nAUSGABE EINS'),'27');
  assert.equal(output('a ← 2\nb ← 4\nvertausche A und b\nGIB A UND B AUS'),'4 2');
});

test('Natural questions, comparisons and reverse repeat conditions',()=>{
  for(const [condition,want] of [
    ['Ist die Zahl x gerade?',true],['Ist x ungerade?',false],['x ist positiv',true],
    ['x ist eine ganze Zahl',true],['Ist x durch drei teilbar?',true],
    ['ist x nicht durch 3 teilbar?',false],['Ist x ein Vielfaches von 4?',false],
    ['x ist kleiner oder gleich 6',true],['IST X GRÖSSER ALS 7?',false],
    ['X ist groesser gleich 6',true],['x ist nicht kleiner als 6',true],
    ['x ist gleich 6',true],['x ist ungleich 6',false],['NICHT (Ist x gerade?)',false],
    ['x ist mindestens 6 und x ist höchstens 7',true]
  ]) {
    const code='x ← 6\nWENN '+condition+' DANN\nAUSGABE 1\nSONST\nAUSGABE 0\nENDE WENN';
    assert.equal(output(code),want?'1':'0',condition);
  }
  assert.equal(output('Eingabe von X\nWiederhole\nx um eins reduzieren\nBis NICHT (Ist x positiv?)\nGib x aus',{x:3}),'0');
});

// Build a fresh graph so that recognition cannot rely on the uploaded file,
// variable names, drawing positions, connector count or external identifiers.
function divisionGraph(complete=false) {
  const nodes=[],edges=[];
  const block=(type,text)=>{const n=pNode(type,0,nodes.length*144,text);nodes.push(n);return n;};
  const start=block('start'),input=block('input','Eingabe von Zahl');
  const set=block('process','Setze die Binärzahl bits auf ""'),divide=block('process','Teile ZAHL durch 2');
  const rest=block('decision','Gibt es einen ganzzahligen Rest?'),one=block('process','1 einfügen');
  const zero=block('process','0 einfuegen'),take=block('process','Ganzzahligen Anteil übernehmen');
  const check=block('decision','zahl >= 1?'),end=block('end');
  const a=block('connector'),b=block('connector'),c=block('connector'),d=block('connector');
  edges.push(link(start,input),link(input,set),link(set,divide),link(divide,rest),
    link(rest,a,'nein'),link(a,zero),link(rest,b,'ja'),link(b,one),link(one,take),link(zero,take),
    link(take,check),link(check,c,'ja'),link(c,d),link(d,divide));
  if(complete)edges.push(link(check,end,'nein'));
  return {name:'Umrechnung',nodes,edges};
}

test('Routing connectors, an implicit loop exit and binary digits work in PAP, NSD and preview',()=>{
  for(const complete of [false,true]) {
    const g=divisionGraph(complete),before=structuredClone(g);
    const {file,draft}=readGraph(g);
    assert.equal(draft,complete?false:'implicit');
    assert.equal(file.nodes[0].text,'INPUT Zahl');
    assert.equal(file.nodes[2].type,'repeat');
    assert.equal(file.nodes[2].text,'NICHT (zahl >= 1)');
    const preview=structPseudocode(file);
    assert.deepEqual(candidateVariables(preview),['Zahl','bits']);
    for(const [source,data] of [['pap',g],['nsd',file],['manual',preview],['table',preview.toLowerCase()]]) {
      assert.deepEqual(execute(source,data).needed,[{name:source==='table'?'zahl':'Zahl',count:1}]);
      for(const value of [0,1,2,6,13,16,42,255,256,1025,65535]) {
        const r=execute(source,data,{zAhL:value});
        assert.equal(r.rows[2].cells.rem,String(value%2));
        assert.equal(r.rows[2].cells.v0,String(value/2).replace('.',','));
        assert.equal(last(r).v0,'0');
        assert.equal(last(r).v1,value.toString(2));
        assert.deepEqual(r.finalValue,{name:'bits',value:value.toString(2)});
        assert.deepEqual(r.columns.map(c=>c.label),[source==='table'?'zahl':'Zahl','bits','Rest']);
        assert.ok(r.rows.every(r=>!r.cells.output));
        assert.equal(r.implicitExit?.label,source==='pap' && !complete?'Nein':undefined);
      }
    }
    assert.deepEqual(g,before);
  }
});

test('Open and ambiguous control flow is not silently completed',()=>{
  const g=divisionGraph();
  g.edges.find(e=>e.from===g.nodes[8].id).label='';
  assert.equal(preparePAP(g).implicitExit,undefined);
  assert.throws(()=>execute('pap',g,{zahl:2}),/Ja- und einen Nein-Pfeil/);
  const loose=divisionGraph();
  loose.nodes.push(pNode('process',0,0,'t ← 1'));
  assert.equal(preparePAP(loose).implicitExit,undefined);
  const more=divisionGraph();
  more.nodes.push(pNode('end',1,1));
  assert.equal(preparePAP(more).implicitExit,undefined);
  const forward=divisionGraph();
  forward.edges.at(-1).to=forward.nodes[9].id;
  assert.equal(preparePAP(forward).implicitExit,undefined);
});

test('Only unambiguous text insertions are allowed and invalid binary inputs are rejected',()=>{
  assert.equal(output('s auf "" setzen\nFüge eine 0 vorne in s ein\n1 links in s einfügen\nHänge "A" an s an\nAusgabe von s'),'10A');
  assert.throws(()=>run('a ← ""\nb ← ""\n1 einfügen'),/In welche Variable/);
  assert.throws(()=>run('Ganzzahligen Anteil übernehmen'),/fehlt die Division/);
  for(const zahl of [-3,'2,5'])assert.throws(()=>execute('pap',divisionGraph(),{zahl}),/ganze Zahl/);
  assert.throws(()=>run('Teile x durch null',{x:4}),/Division durch null/);
  assert.throws(()=>run('Irgendwas mit x machen'),/Unbekannte Anweisung/);
  assert.throws(()=>run('Setze x auf constructor("run")'),/Unbekannte Funktion/);
});

test('A matching saved draft gains its loop while handwritten cells and custom labels survive',()=>{
  const state=createState(),graph=divisionGraph();
  state.pap.graphs[0]=graph;
  const [input,init,loop]=readGraph(graph).file.nodes;
  input.text='INPUT von Zahl';
  const provisional=sNode('alternative','zahl >= 1');
  provisional.id=loop.id;
  provisional.comment='Meine Prüfung';
  state.nsd.nodes=[input,init,...loop.branches[0].nodes,provisional];
  state.sync.draft='complex';
  updateTrace(state.trace,state.nsd);
  const first=state.trace.rows[0],col=state.trace.columns[0];
  col.label='ZAHL';
  first.cells[col.id]='17';
  first.cells.note='von Hand';
  const separate=structuredClone(state);
  separate.nsd.nodes[1].text='Handschriftliche Änderung';
  assert.equal(recoverLoopDraft(separate),false);
  assert.equal(recoverLoopDraft(state),true);
  assert.equal(state.nsd.nodes[2].comment,'Meine Prüfung');
  assert.equal(state.sync.draft,'implicit');
  assert.deepEqual(state.trace.columns.map(c=>c.label),['ZAHL','bits']);
  assert.equal(state.trace.rows[0].cells[col.id],'17');
  assert.equal(state.trace.rows[0].cells.note,'von Hand');
  const arrows=structuredClone(graph.edges);
  state.nsd.nodes[2].branches[0].nodes[0].text='dividiere Zahl durch zwei';
  synchronize(state,'nsd');
  assert.equal(graph.nodes[1].text,'Eingabe von Zahl');
  assert.deepEqual(graph.edges,arrows);
  assert.equal(last(execute('pap',graph,{zahl:13})).v1,'1101');
});

test('Structorizer classroom I/O becomes the matching PAP symbols without changing the source',()=>{
  const state=createState();
  const labels=['Lies die Variable Maß ein','Erhöhe MASS um 1','Gib Maß aus'];
  state.nsd.nodes=labels.map(text=>sNode('instruction',text));
  synchronize(state,'nsd');
  const g=state.pap.graphs[0];
  assert.deepEqual(g.nodes.map(n=>n.type),['start','input','process','output','end']);
  assert.equal(last(execute('pap',g,{maß:6})).output,'7');
  assert.equal(last(execute('nsd',state.nsd,{MASS:6})).output,'7');
  synchronize(state,'pap');
  assert.deepEqual(state.nsd.nodes.map(n=>n.text),labels);
});
