import { COL, ROW } from './grid.js';

export const PAP = {
  input: ['Eingabe', 'Variable'], output: ['Ausgabe', 'Wert'], process: ['Vorgang', 'x ← 0'],
  call: ['Unterprogramm', 'berechne(x)'], decision: ['Verzweigung', 'x > 0?'],
  loopStart: ['Schleife', 'x < 10'], loopEnd: ['Schleifenende', ''],
  comment: ['Kommentar', 'Hinweis'], start: ['Start', 'Start'], end: ['Ende', 'Ende'],
  connector: ['Konnektor', ''], title: ['Titel', '']
};

// A block keeps the same visual identity on the toolbar and the drawing.
export const PAP_INK = {
  start: '#77e2bb', end: '#ff9385', input: '#69bcff', output: '#68dbbd',
  process: '#b0a1ff', call: '#f6a0d3', decision: '#ffc28e', loopStart: '#ff9281',
  loopEnd: '#ff9281', comment: '#ffdf86', connector: '#a99aff', title: '#dce4ff'
};

export const STRUCT = {
  instruction: ['Anweisung', 'x ← 0', '#94cdff', []],
  alternative: ['Wenn / Sonst', 'x > 0', '#ffce94', ['Ja', 'Nein']],
  case: ['Fallauswahl', 'x', '#ffce94', ['1', 'Sonst']],
  for: ['Für-Schleife', 'i ← 1 bis 10', '#81e1bf', ['Schleifenrumpf']],
  while: ['Solange', 'x < 10', '#81e1bf', ['Schleifenrumpf']],
  repeat: ['Wiederholen bis', 'x ≥ 10', '#81e1bf', ['Schleifenrumpf']],
  forever: ['Endlosschleife', '', '#81e1bf', ['Schleifenrumpf']],
  call: ['Aufruf', 'berechne(x)', '#c6b8ff', []],
  jump: ['Sprung', 'return x', '#ffab9d', []],
  parallel: ['Parallel', '', '#8de1ef', ['Zweig 1', 'Zweig 2']],
  try: ['Versuch / Fehler', 'fehler', '#ffdf9a', ['Versuch', 'Fehler', 'Immer']]
};

export const COLORS = [
  ['Weiß', '#ffffff'], ['Grau', '#c2cbdd'], ['Blau', '#94cdff'],
  ['Grün', '#81e1bf'], ['Gelb', '#ffce94'], ['Orange', '#ffa779'],
  ['Rot', '#ffab9d'], ['Violett', '#c6b8ff'], ['Türkis', '#8de1ef']
];

export const TOOLS = { pap: 'PAPDesigner', nsd: 'Structorizer', trace: 'Schreibtischtest' };
export const uid = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
export const owns = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
export const bounded = (n, min, max) => Math.min(max, Math.max(min, n));
export const colorValue = (value, fallback = '#ffffff') => {
  const match = /^(?:#)?([\da-f]{6})$/i.exec(value ?? '');
  return match ? '#' + match[1].toLowerCase() : fallback;
};
export const lineText = (t) => String(t ?? '').replace(/\r\n?/g, '\n');

export function pNode(type, x, y, text = PAP[type]?.[1] ?? '') {
  return { id: uid(), type, text, x, y };
}

export function link(from, to, label = '') {
  return { id: uid(), from: from.id ?? from, to: to.id ?? to, label };
}

export function sNode(type, text = STRUCT[type]?.[1] ?? '') {
  const [, , color, labels] = STRUCT[type] ?? STRUCT.instruction;
  return { id: uid(), type, text, color, comment: '', disabled: false,
    branches: labels.map(label => ({ label, nodes: [] })) };
}

export function samplePAP() {
  const start = pNode('start', 0, 0);
  const input = pNode('input', 0, ROW, 'zahl einlesen');
  const ask = pNode('decision', 0, 2*ROW, 'zahl MOD 2 = 0?');
  const yes = pNode('output', -COL, 3*ROW, '„gerade“');
  const no = pNode('output', COL, 3*ROW, '„ungerade“');
  const end = pNode('end', 0, 4*ROW);
  return { name: 'Gerade oder ungerade?', graphs: [{ grid:true, name: 'Gerade oder ungerade?',
    nodes: [start, input, ask, yes, no, end], edges: [link(start, input), link(input, ask),
      link(ask, yes, 'Ja'), link(ask, no, 'Nein'), link(yes, end), link(no, end)] }] };
}

export function blankPAP() {
  const start = pNode('start', 0, 0);
  const end = pNode('end', 0, 2*ROW);
  return { name: 'Ablaufplan', graphs: [{ grid:true, name: 'Ablaufplan', nodes: [start, end], edges: [] }] };
}

export function blankNSD() {
  return { name: 'Programm', rootType: 'program', color: '#dbdbff', nodes: [], comment: '', attrs: {} };
}

export function sampleNSD() {
  const decide = sNode('alternative', 'zahl MOD 2 = 0');
  decide.branches[0].nodes.push(sNode('instruction', 'OUTPUT "gerade"'));
  decide.branches[1].nodes.push(sNode('instruction', 'OUTPUT "ungerade"'));
  return { ...blankNSD(), name: 'Gerade oder ungerade?', nodes: [sNode('instruction', 'INPUT zahl'), decide] };
}

export function blankTrace() {
  const column = { id: uid(), label: 'x', auto:true };
  return { name: 'Schreibtischtest', columns: [column], rows: [{ id: uid(), cells: {} }] };
}

export function sampleTrace() {
  const column = { id: uid(), label: 'zahl' };
  const example=structPseudocode(sampleNSD());
  return { name:'Gerade oder ungerade?', columns:[column],runner:{source:'table',show:false},
    rows:example.split('\n').map((step,i)=>({id:uid(),cells:{step,...(i===0?{[column.id]:'8'}:{})}})) };
}

export function createState() {
  return {
    version: 1, settings:{papLoops:'if'}, sync: {enabled:true, draft:false}, pap: blankPAP(), nsd: blankNSD(), trace: blankTrace(), graph: 0,
    layout: { first: 'pap', second: 'nsd', split: false, active: 'first', ratio: 50 },
    code: { source: 'manual', last: 'pap', manual: '', preview: 'auto', explicitSource: false },
    view: { pap: { zoom: 1, fit: true }, nsd: { zoom: 1, fit: true } }
  };
}

export function findBlock(nodes, id, parent = null, lane = null) {
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (node.id === id) return { node, list: nodes, index, parent, lane };
    for (let i = 0; i < node.branches.length; i += 1) {
      const match = findBlock(node.branches[i].nodes, id, node, i);
      if (match) return match;
    }
  }
  return null;
}

export const isLeave = text => /^(?:leave|break|abbruch|verlasse(?:\s+(?:die\s+)?schleife)?|schleife verlassen)$/i.test(text.trim());
// Only exits belonging to this loop count. A break inside a nested loop
// belongs to that inner loop.
export function hasLeave(nodes) {
  return nodes.some(n=>!n.disabled && (n.type==='jump' && isLeave(n.text) ||
    ['alternative','case'].includes(n.type) && n.branches.some(b=>hasLeave(b.nodes))));
}

export const condition = t => String(t || 'Bedingung').trim().replace(/\?$/, '');
const indent = depth => '  '.repeat(depth);
const addLines = (out, depth, text) => lineText(text).split('\n').forEach(line => out.push(indent(depth) + line));
const begins = (text, words) => new RegExp('^(?:' + words + ')(?:\\s|$)', 'i').test(text);
const nsdStatement = t => t.replace(/^(input|output)\b/i, m => m.toLowerCase() === 'input' ? 'EINGABE' : 'AUSGABE')
  .replace(/<-(?!=)|:=/g, '←');

export function structPseudocode(file) {
  const out = [];
  if (file.comment) lineText(file.comment).split('\n').forEach(t => out.push('// ' + t));
  function generate(nodes, depth) {
    if (!nodes.length) out.push(indent(depth) + '// leer');
    for (const n of nodes) {
      if (n.comment) lineText(n.comment).split('\n').forEach(t => out.push(indent(depth) + '// ' + t));
      if (n.disabled) {
        addLines(out, depth, '// Deaktiviert: ' + (n.text || STRUCT[n.type]?.[0] || n.type).replace(/\n/g, '\n// '));
        continue;
      }
      const branch = (index, d = depth + 1) => generate(n.branches[index]?.nodes ?? [], d);
      const put = text => addLines(out, depth, text);
      switch (n.type) {
        case 'alternative':
          put('WENN ' + condition(n.text.replace(/^if\s+/i, '')) + ' DANN');
          branch(0);
          if (n.branches[1]?.nodes.length) { put('SONST'); branch(1); }
          put('ENDE WENN');
          break;
        case 'case':
          put('FALL ' + n.text.replace(/^case\s+/i, ''));
          n.branches.forEach((b, i) => {
            if (b.label === '%' && !b.nodes.length) return;
            addLines(out, depth + 1, /^(sonst|default|else|%)$/i.test(b.label) ? 'SONST' : 'IST ' + b.label);
            branch(i, depth + 2);
          });
          put('ENDE FALL');
          break;
        case 'for': case 'while':
          put((n.type === 'for' ? 'FÜR ' : 'SOLANGE ') + condition(n.text.replace(/^(for|while)\s+/i, '')) + ' WIEDERHOLE');
          branch(0);
          put('ENDE SCHLEIFE');
          break;
        case 'repeat':
          put('WIEDERHOLE');
          branch(0);
          put('BIS ' + condition(n.text.replace(/^until\s+/i, '')));
          break;
        case 'forever':
          put('WIEDERHOLE IMMER');
          branch(0);
          put('ENDE SCHLEIFE');
          break;
        case 'parallel': case 'try':
          put(n.type === 'parallel' ? 'PARALLEL' : 'VERSUCH');
          n.branches.forEach((b, i) => {
            if (i || n.type === 'parallel') put(b.label.toUpperCase());
            branch(i);
          });
          put(n.type === 'parallel' ? 'ENDE PARALLEL' : 'ENDE VERSUCH');
          break;
        case 'call': put('AUFRUF ' + n.text); break;
        case 'jump': put(isLeave(n.text)?'VERLASSE SCHLEIFE':nsdStatement(n.text)); break;
        default: put(nsdStatement(n.text)); break;
      }
    }
  }
  generate(file.nodes, 0);
  return out.join('\n');
}

function papStatement(n) {
  const txt = n.text.trim();
  switch (n.type) {
    case 'start': case 'end': case 'connector': case 'title': return '';
    case 'input': return 'EINGABE ' + txt.replace(/^(eingabe|input)\s+|\s+einlesen$/gi, '');
    case 'output': return 'AUSGABE ' + txt.replace(/^(ausgabe|output)\s+/i, '');
    case 'call': return 'AUFRUF ' + txt;
    case 'comment': return lineText(txt).split('\n').map(l => '// ' + l).join('\n');
    case 'loopStart': return 'SOLANGE ' + condition(txt);
    case 'loopEnd': return txt ? 'BIS ' + txt : 'ENDE SCHLEIFE';
    case 'decision': return 'PRÜFE ' + condition(txt);
    default: return nsdStatement(txt);
  }
}

export function papPseudocode(graph) {
  const content = graph.nodes.filter(n => n.type !== 'title');
  if (!content.some(n => !['start', 'end'].includes(n.type))) return '// Noch keine Anweisungen';
  const byId = new Map(content.map(n => [n.id, n]));
  const flows = content.filter(n => n.type !== 'comment');
  const flow = new Map(flows.map(n => [n.id, []]));
  graph.edges.forEach(edge => { if (flow.has(edge.from) && flow.has(edge.to)) flow.get(edge.from).push(edge); });
  const first = flows.find(n => n.type === 'start') ?? flows[0];
  const comments = content.filter(n => n.type === 'comment').map(papStatement);
  const out = [...comments];
  const seen = new Set();
  let unresolved = false;
  const isNo = label => /^(nein|n|false|falsch|else|no|0)$/i.test(label.trim());
  const isYes = label => /^(ja|j|true|wahr|yes|1)$/i.test(label.trim());
  const straight = id => {
    const path = [];
    const encountered = new Set();
    while (id && !encountered.has(id) && path.length < 500) {
      path.push(id);
      encountered.add(id);
      const branches = flow.get(id);
      if (branches?.length !== 1) break;
      id = branches[0].to;
    }
    return path;
  };
  function walk(id, stop, depth) {
    while (id && id !== stop) {
      if (seen.has(id) || depth > 24) { unresolved = true; return; }
      seen.add(id);
      const node = byId.get(id);
      const edges = flow.get(id) ?? [];
      if (node?.type === 'decision' && edges.length === 2) {
        let [yes, no] = edges;
        if (isNo(yes.label) || isYes(no.label)) [yes, no] = [no, yes];
        const py = straight(yes.to);
        const pn = straight(no.to);
        if (py.includes(id) !== pn.includes(id)) {
          const yesLoops = py.includes(id);
          addLines(out, depth, 'SOLANGE ' + (yesLoops ? condition(node.text) : 'NICHT (' + condition(node.text) + ')') + ' WIEDERHOLE');
          walk(yesLoops ? yes.to : no.to, id, depth + 1);
          addLines(out, depth, 'ENDE SCHLEIFE');
          id = yesLoops ? no.to : yes.to;
          continue;
        }
        const noPath = new Set(pn);
        const join = py.find(a => noPath.has(a)) ?? (stop && py.includes(stop) && pn.includes(stop) ? stop : null);
        addLines(out, depth, 'WENN ' + condition(node.text) + ' DANN');
        walk(yes.to, join, depth + 1);
        if (no.to !== join) {
          addLines(out, depth, 'SONST');
          walk(no.to, join, depth + 1);
        }
        addLines(out, depth, 'ENDE WENN');
        id = join;
        continue;
      }
      if (node?.type === 'loopStart' && byId.get(node.associate)?.type === 'loopEnd' && edges.length === 1) {
        const tail = byId.get(node.associate);
        addLines(out, depth, node.text ? 'SOLANGE ' + condition(node.text) + ' WIEDERHOLE' : 'WIEDERHOLE');
        walk(edges[0].to, tail.id, depth + 1);
        if (seen.has(tail.id)) { unresolved = true; return; }
        seen.add(tail.id);
        addLines(out, depth, tail.text ? 'BIS ' + condition(tail.text) : 'ENDE SCHLEIFE');
        const tails = flow.get(tail.id) ?? [];
        if (tails.length > 1) unresolved = true;
        id = tails[0]?.to;
        continue;
      }
      if (node) {
        const stmt = papStatement(node);
        if (stmt) addLines(out, depth, stmt);
      }
      if (edges.length > 1 || (node?.type === 'decision' && edges.length)) unresolved = true;
      id = edges[0]?.to;
    }
  }
  if (first) walk(first.id, null, 0);
  if (!unresolved && flows.every(n => seen.has(n.id))) return out.join('\n') || '// Noch keine Anweisungen';

  // Unstructured or disconnected graphs keep all paths as explicit labels instead of guessing.
  const sorted = [...flows].sort((a, b) => a.y - b.y || a.x - b.x);
  const labels = new Map(sorted.map((n, i) => [n.id, 'P' + (i + 1)]));
  const result = [...comments];
  for (const node of sorted) {
    result.push(labels.get(node.id) + ':  ' + (papStatement(node).replace(/\n/g, '\n     ') || PAP[node.type]?.[0] || ''));
    for (const edge of flow.get(node.id) ?? []) {
      result.push('  ' + (edge.label ? 'BEI ' + edge.label + ' ' : '') + 'SPRINGE ZU ' + labels.get(edge.to));
    }
  }
  return result.join('\n');
}

export function traceColumns(trace) {
  return [{ id: 'step', label: 'Anweisung', width: 205 }, ...trace.columns.map(c => ({ ...c, width: 122 })),
    { id: 'output', label: 'Ausgabe', width: 152 }, { id: 'note', label: trace.computed?'Prüfung':'Notiz', width: 174 }];
}

export function candidateVariables(code) {
  const hits = new Set();
  for (const line of code.split('\n')) {
    const match = /^\s*(?:(?:EINGABE|INPUT|FÜR|FOR)\s+)?([\p{L}_][\p{L}\d_]*)(?:\s*(?:←|:=|<-)|\s*$)/iu.exec(line);
    if (match && !/^(sonst|wiederhole|ende|start|return|exit)$/i.test(match[1])) hits.add(match[1]);
  }
  return [...hits].slice(0, 20);
}
