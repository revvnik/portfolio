import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { blankNSD, sNode, structPseudocode, samplePAP, sampleNSD, blankPAP } from '../model.js';
import { parsePseudocode } from '../program.js';
import { pythonCode } from '../python.js';
import { writeGraph } from '../sync.js';
import { execute } from '../trace.js';

const py=code=>pythonCode('manual',code).text;
const file=(...nodes)=>({...blankNSD(),nodes});
const step=text=>sNode('instruction',text);
const trace=(code,values={})=>execute('manual',code,values).rows.map(r=>r.cells.output).filter(Boolean).join('\n');
const interpreter=['python3','python'].find(command=>spawnSync(command,['-I','-c','import sys; assert sys.version_info.major == 3']).status===0);
const needsPython={skip:!interpreter && 'Python 3 required for execution tests'};

// Only run the synthetic fixtures in this file. User diagrams stay in the browser.
function run(text,input='') {
  const result=spawnSync(interpreter,['-I','-c',text],{input,encoding:'utf8',timeout:3000,maxBuffer:64000});
  assert.equal(result.status,0,text+'\n'+(result.error||result.stderr));
  return result.stdout.trimEnd().replaceAll('\r\n','\n');
}

test('Semicolons separate steps, never literals, list items, prompts or comments',()=>{
  const text='x = A; y = 1; Initialisieren variable = „“; msg = "A;B # C // D"; output msg';
  const nsd=parsePseudocode(text);
  assert.equal(nsd.nodes.length,5);
  assert.equal(nsd.nodes[2].text,'variable ← „“');
  assert.equal(nsd.nodes[4].text,'OUTPUT msg');
  assert.equal(trace(text,{A:10}),'A;B # C // D');
  const expected='x = A\ny = 1\nvariable = ""\nmsg = "A;B # C // D"\nprint(msg)';
  assert.equal(py(text),expected);
  assert.equal(pythonCode('nsd',file(step(text))).text,expected);
  assert.equal(pythonCode('pap',writeGraph(file(step(text)))).text,expected);
  assert.match(pythonCode('nsd',nsd).notes.join(),/Startwert.*A/);
  assert.equal(py('a = [1;2;3]; a[1] += 3; Ausgabe a[1]'),'a = [1, 2, 3]\na[1] += 3\nprint(a[1])');
  assert.equal(py('INPUT "x; y?", x; OUTPUT X'),'x = input("x; y?")\nprint(x)');
  assert.equal(py('x = 0 // ignore ; y = 9\n# done\noutput x'),'# ignore ; y = 9\nx = 0\n# done\nprint(x)');
});

test('German and English classroom initializers, quotes and I/O produce editable NSD instructions',()=>{
  for(const s of ['Initialisieren x = „“','initialisiere die Variable x mit ""','INIT: x = “”',
    'Initialisierung von x auf ""',"initialize x = ''",'let x be ""','Setze x auf eine leere Zeichenkette',
    'x auf leer setzen','string x := ""','Deklariere x = ""']) {
    assert.equal(py(s),'x = ""',s);
    assert.equal(execute('manual',s).rows[0].cells.v0,'',s);
  }
  for(const s of ['EINGABE von x','Input x','Lies x ein','READ(x)','x eingeben']) {
    const source=s+'\nInitialisiere y mit 1\nErhöhe Y um X\nGib y aus';
    assert.equal(py(source),'x = int(input())\ny = 1\ny += x\nprint(y)',source);
    assert.equal(trace(source,{x:4}),'5');
  }
  const prog=parsePseudocode('Eingabe von x; wenn x positiv dann; Ausgabe 1; Sonst; Ausgabe 0; Ende Wenn');
  const alt=prog.nodes[1];
  assert.equal(alt.type,'alternative');
  assert.deepEqual(alt.branches.map(b=>b.label),['Ja','Nein']);
  assert.ok(alt.color && alt.id && alt.branches[0].nodes[0].id);
  assert.equal(alt.branches[0].nodes[0].text,'OUTPUT 1');
});

test('PAP, Structorizer and nested pseudocode keep statement order and all branches',()=>{
  assert.equal(pythonCode('pap',samplePAP().graphs[0]).text,pythonCode('nsd',sampleNSD()).text);
  const text='Eingabe A; x = A; y = 1; solange x > 0; wenn x mod 2 = 0 dann; y += x; sonst; y--; Ende Wenn; x--; Ende Solange; Ausgabe y';
  const expected='A = int(input())\nx = A\ny = 1\nwhile x > 0:\n    if x % 2 == 0:\n        y += x\n    else:\n        y -= 1\n    x -= 1\nprint(y)';
  const nsd=parsePseudocode(text),original=structuredClone(nsd);
  assert.equal(pythonCode('nsd',nsd).text,expected);
  assert.equal(py(structPseudocode(nsd)),expected);
  for(const mode of ['if','blocks']) {
    const graph=writeGraph(nsd,undefined,false,mode),before=structuredClone(graph);
    assert.equal(pythonCode('pap',graph).text,expected);
    assert.deepEqual(graph,before);
  }
  assert.deepEqual(nsd,original);
  assert.equal(py('if x=1 then output "A;B" else output "C"'),'if x == 1:\n    print("A;B")\nelse:\n    print("C")');
  assert.equal(py('if x = 1:\n  output 1\nelse:\n  output 0'),'if x == 1:\n    print(1)\nelse:\n    print(0)');
});

test('Invalid syntax and incomplete PAPs are reported before a conversion can replace a document',()=>{
  assert.throws(()=>parsePseudocode('x=1\nWENN x = 1 DANN\nOUTPUT x'),/Zeile 2/);
  assert.throws(()=>parsePseudocode('Sonst\nAusgabe 0'),/Zeile 1/);
  assert.throws(()=>parsePseudocode('WENN x\nx=1\nENDE SOLANGE'),/Zeile 3/);
  assert.throws(()=>py('x=„Text'),/Anführungszeichen/);
  assert.throws(()=>py('Mach irgendwas mit x'),/Unbekannte Anweisung/);
  assert.throws(()=>py('break'),/Schleife/);
  const g=samplePAP().graphs[0];
  g.edges.pop();
  assert.throws(()=>pythonCode('pap',g),/offen|eindeutig/);
  assert.equal(pythonCode('pap',blankPAP().graphs[0]).text,'');
  assert.throws(()=>py('x = obj.method(2)'),/Unerwarteter Text/);
  assert.doesNotMatch(py('x = eval("abc")'),/\beval\(/);
});

test('Generated Python behaves like the trace for nested loops, exits and counters',needsPython,()=>{
  const programs=[
    's = 0; FÜR i von 1 bis 5 Schritt 2; s = s + i; Ende Schleife; Ausgabe s,i',
    's = 0; FOR j = 5 DOWNTO 1; s += j; END FOR; OUTPUT s',
    'x = 0; FÜR jedes el in [1,2,3]; x += el; ENDE SCHLEIFE; Ausgabe x',
    'i=4; Wiederhole; i--; Wenn i=1 dann; weiter; ende wenn; Ausgabe i; Bis i <= 1',
    'i=1; wiederhole immer; wenn i = 3 dann; verlasse schleife; ende wenn; i++; ende schleife; ausgabe i',
    'n=5; DO; n--; WHILE n > 1; OUTPUT n',
    'n=-5; q=n DIV 2; r=n MOD 2; Ausgabe q,r',
    'x = 2; WENN x = 1 DANN; ausgabe 1; SONST WENN x = 2 DANN; Ausgabe 2; sonst; Ausgabe 3; end if',
    'x=4; FALL x; IST 1, 3; Ausgabe "A"; IST 2, 4; Ausgabe "B"; SONST; Ausgabe "C"; ENDE FALL',
    'x = 2; y = 3; Ausgabe (x + y) * 2, x hoch 3, -(x^2), x - (y - x)',
    'x=2; WENN nicht (x = 1 oder x = 3) UND x <= 2 DANN; Ausgabe "OK"; Ende Wenn',
    'Initialisieren wort = „“; z = 3; wiederhole; wort = wort + z; z--; bis z=0; ausgabe Wort',
    'a=[1,2,3]; a[1] = 4; OUTPUT Länge(a), a[1]',
    'class = 5; print = 3; Ausgabe class + print'
  ];
  for(const code of programs)assert.equal(run(py(code)),trace(code),code);
});

test('Generated inputs preserve their type, aliases and optional prompts',needsPython,()=>{
  assert.equal(run(py('Input Name (String), y (Float), n (Integer); output Name, y+n'),'Anna\n1,5\n2\n'),'Anna 3.5');
  assert.equal(run(py('EINGABE A; x=A; y=1; x=x+y; Ausgabe X'),'7\n'),'8');
  assert.equal(run(py('Eingabe x; Ausgabe "x=" + x; WENN x >= 2 DANN; Ausgabe x+1; ENDE WENN'),'3\n'),'x=3\n4');
  assert.equal(run(py('Eingabe Name; Ausgabe "Hallo " + name'),'Nikita\n'),'Hallo Nikita');
  assert.equal(run(py('x = input("x? "); print(x + 2)'),'3\n'),'x? 5');
});

test('Repeat-until conversion preserves the quotient, remainder and binary text without inventing output',needsPython,()=>{
  const code='Eingabe von n; Setze die Binärzahl bits auf ""; Wiederhole; Teile n durch 2; '+
    'Wenn gibt es einen ganzzahligen Rest? dann; 1 einfügen; sonst; 0 einfügen; ende wenn; '+
    'Ganzzahligen Anteil übernehmen; bis NICHT (n >= 1)';
  const text=py(code);
  assert.ok(text.indexOf('Rest = n % 2')<text.indexOf('n /= 2'));
  assert.doesNotMatch(text,/print\(/);
  assert.match(text,/if not \(n >= 1\):\n        break/);
  for(const n of [0,1,6,13,42,255]) {
    const result=run(text+'\nprint(bits)',n+'\n');
    assert.equal(result,n.toString(2));
    assert.equal(result,execute('manual',code,{n}).finalValue.value);
  }
});

test('Subroutines, assignment calls, comments, disabled blocks, try and parallel generate valid code',needsPython,()=>{
  const sub={...file(sNode('jump','return a + b')),name:'addiere(a: int, b: int)',rootType:'sub'};
  const fn=pythonCode('nsd',sub).text;
  assert.equal(run(fn+'\n'+py('AUFRUF y = addiere(2, 3); Ausgabe y')),'5');
  const no=step('x=999');no.disabled=true;
  const branch=sNode('alternative','x > 0');
  branch.branches[0].nodes=[no];
  assert.equal(run(pythonCode('nsd',file(step('x=1'),branch,step('OUTPUT x'))).text),'1');
  assert.equal(run(py('VERSUCH; x=1/0; FEHLER; Ausgabe "Fehler"; IMMER; Ausgabe "Ende"; Ende Versuch')),'Fehler\nEnde');
  assert.equal(run(py('Parallel; Zweig 1; x=1; Zweig 2; y=2; Ende Parallel; Ausgabe x+y')),'3');
});

test('Inline branches, typed input and nested quotation marks survive a diagram round trip',needsPython,()=>{
  const text='WENN x = 1 DANN Ausgabe „a;b“; SONST Ausgabe „c“; ENDE WENN';
  assert.equal(run(py('x = 1; '+text)),'a;b');
  const code='x = int(input()); y = input("Name? "); Ausgabe y, x + 1';
  const nsd=parsePseudocode(code);
  assert.equal(nsd.nodes[0].text,'INPUT x (int)');
  assert.equal(run(pythonCode('pap',writeGraph(nsd)).text,'7\nNika\n'),'Name? Nika 8');
  assert.equal(trace('INPUT Name (String), y (Float), n (Integer); output Name, y+n',{Name:'007',y:'1,5',n:'2'}),'007 3,5');
  assert.throws(()=>trace('Eingabe von x (Integer)',{x:'3,5'}),/ganze Zahl/);
  assert.equal(py('Initialisieren x = leere Zeichenkette'),'x = ""');
  assert.equal(run(py('Ausgabe "A;B", "(x)", (1 + 2) * (3 + 4)')),'A;B (x) 21');
});
