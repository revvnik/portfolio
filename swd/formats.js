import { COL, ROW, normalizeGrid, sides } from './grid.js';
import { PAP, STRUCT, bounded, owns, colorValue, lineText, link, pNode, sNode } from './model.js';

const MAX_FILE = 8 * 1024 * 1024;
const MAX_NODES = 3500;
const xmlDecl = '<?xml version="1.0" encoding="UTF-8"?>\n';
const attrs = el => Object.fromEntries([...el.attributes].map(a => [a.name, a.value]));
const kids = (el, name) => [...(el?.children ?? [])].filter(e => e.localName.toLowerCase() === name.toLowerCase());
const child = (el, name) => kids(el, name)[0];
const attr = (el, name) => el.getAttribute(name) ?? el.getAttribute(name.toLowerCase()) ?? '';
const safeXml = value => String(value ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/gu, '');
const escapeXml = value => safeXml(value).replace(/[&<>"'\r\n\t]/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&#34;', "'": '&apos;', '\r': '&#13;', '\n': '&#10;', '\t': '&#9;' })[c]);
const attributeString = data => Object.entries(data)
  .filter(([name, value]) => /^[a-z_][\w.:-]*$/i.test(name) && value != null)
  .map(([name, value]) => ` ${name}="${escapeXml(value)}"`).join('');
const cdata = value => '<![CDATA[' + safeXml(value).replaceAll(']]>', ']]]]><![CDATA[>') + ']]>';
const dateForPap = () => {
  const d = new Date();
  const pad = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

function parseXml(source) {
  if (/<!DOCTYPE/i.test(source)) throw new Error('Diese XML-Datei verwendet einen nicht unterstützten Dokumenttyp.');
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror') || !doc.documentElement) throw new Error('Die Datei enthält kein gültiges XML.');
  return doc.documentElement;
}

function readEncoding(bytes) {
  if (bytes[0] === 255 && bytes[1] === 254 || bytes[0] === 60 && bytes[1] === 0) return 'utf-16le';
  if (bytes[0] === 254 && bytes[1] === 255 || bytes[0] === 0 && bytes[1] === 60) return 'utf-16be';
  return /<\?xml[^>]+encoding\s*=\s*['"]([^'"]+)/i.exec(new TextDecoder().decode(bytes.subarray(0, 256)))?.[1] ?? 'utf-8';
}

export async function readDiagram(file) {
  if (file.size > MAX_FILE) throw new Error('Dateien dürfen höchstens 8 MB groß sein.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text;
  try {
    text = new TextDecoder(readEncoding(bytes), { fatal: true }).decode(bytes);
  } catch {
    // Older editors occasionally write Windows-1252 even if the XML declaration is missing.
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  const doc = parseXml(text);
  const name = file.name.replace(/\.[^.]+$/, '');
  if (['frame', 'project', 'diagram'].includes(doc.localName.toLowerCase())) return { tool: 'pap', data: parsePAP(doc, name) };
  if (doc.localName.toLowerCase() === 'root' && child(doc, 'children')) return { tool: 'nsd', data: parseNSD(doc, name) };
  throw new Error('Bitte eine PAPDesigner-Datei (.pap) oder ein Structorizer-Diagramm (.nsd) auswählen.');
}

const subtype = {
  title: 'PapTitle', start: 'PapStart', end: 'PapEnd', connector: 'PapConnector',
  process: 'PapActivity', input: 'PapInput', output: 'PapOutput', call: 'PapModule',
  decision: 'PapCondition', loopStart: 'PapLoopStart', loopEnd: 'PapLoopEnd', comment: 'PapComment'
};
const namesForSubtype = new Map(Object.entries(subtype).map(([k, v]) => [v.toLowerCase(), k]));

export function parsePAP(source, fallback = 'Ablaufplan') {
  const frame = typeof source === 'string' ? parseXml(source) : source;
  const project = child(frame, 'PROJECT') ?? frame;
  const diagrams = frame.localName.toLowerCase() === 'diagram' ? [frame] : kids(child(project, 'DIAGRAMS') ?? project, 'DIAGRAM');
  if (!diagrams.length) throw new Error('In dieser .pap-Datei wurde kein Diagramm gefunden.');
  if (diagrams.length > 150) throw new Error('Dieses PAP-Projekt enthält mehr als 150 Diagramme.');
  let count = 0;
  let unknown = 0;
  const graphs = diagrams.map((diagram, index) => {
    const grid = child(diagram, 'LAYOUT');
    const entries = kids(child(grid, 'ENTRIES') ?? grid, 'ENTRY');
    const name = attr(diagram, 'NAME') || 'Diagramm ' + (index + 1);
    const ids = new Map();
    const couples = [];
    const nodes = [];
    for (const entry of entries) {
      for (const figure of kids(entry, 'FIGURE')) {
        if (++count > MAX_NODES) throw new Error('Das PAP-Projekt enthält zu viele Elemente.');
        const papType = attr(figure, 'SUBTYPE');
        const textEl = child(figure, 'TEXT');
        const rawText = lineText(textEl?.textContent ?? attr(figure, 'TEXT'));
        let kind = namesForSubtype.get(papType.toLowerCase());
        if (!kind) {
          unknown += 1;
          kind = 'process';
        }
        // Some exporters use a rectangular activity for their input and output statements.
        if (kind === 'process' && /^(input|eingabe)\b/i.test(rawText)) kind = 'input';
        if (kind === 'process' && /^(output|ausgabe)\b/i.test(rawText)) kind = 'output';
        const col = bounded(parseInt(attr(entry, 'COLUMN'), 10) || 0, 0, 5000);
        const row = bounded(parseInt(attr(entry, 'ROW'), 10) || 0, 0, 5000);
        const node = pNode(kind, col * COL, row * ROW, rawText);
        node.papType = papType || subtype[kind];
        node.native = attrs(figure);
        node.entry = attrs(entry);
        node.oldId = attr(figure, 'ID');
        if (node.oldId !== '') ids.set(node.oldId, node.id);
        const associate = attr(figure, 'ASSOCIATE');
        if (associate !== '') couples.push([node, associate]);
        nodes.push(node);
      }
    }
    const edges = [];
    for (const con of kids(child(diagram, 'CONNECTIONS'), 'CONNECTION')) {
      if (++count > MAX_NODES) throw new Error('Das PAP-Projekt enthält zu viele Elemente.');
      const from = ids.get(attr(con, 'FROM'));
      const to = ids.get(attr(con, 'TO'));
      if (!from || !to) throw new Error('Eine PAP-Verbindung zeigt auf ein fehlendes Element.');
      const edge = link(from, to, attr(con, 'TEXT') || child(con, 'TEXT')?.textContent || '');
      edge.native = attrs(con);
      for(const [key,attribute] of [['fromSide','SWD_FROM_SIDE'],['toSide','SWD_TO_SIDE']]) {
        const side=attr(con,attribute);
        if(owns(sides,side)) edge[key]=side;
        delete edge.native[attribute];
      }
      edges.push(edge);
    }
    couples.forEach(([node, old]) => { if (ids.has(old)) node.associate = ids.get(old); });
    return normalizeGrid({ grid:true, name, nodes, edges, native: attrs(diagram), layout: grid ? attrs(grid) : {} });
  });
  return { name: attr(project, 'NAME') || (graphs.length === 1 ? graphs[0].name : fallback),
    graphs, projectAttrs: attrs(project), warnings: unknown ? ['Unbekannte PAP-Symbole wurden als Vorgang angezeigt und bleiben im Dateiformat erhalten.'] : [] };
}

const papDateAttrs = now => ({ CREATED: now, MODIFIED: now });

export function writePAP(file) {
  const now = dateForPap();
  const project = { FORMAT: '1.00', AUTHOR: '', ...papDateAttrs(now), ...file.projectAttrs, NAME: file.name, MODIFIED: now };
  const out = [xmlDecl.trimEnd(), '<FRAME GUID="2FB25471-B62C-4EE6-BD43-F819C095ACF8" FORMAT="0000" APP_VERSION="2.2.0.8" CHECKSUM="UNSIGNED">',
    '  <PROJECT' + attributeString(project) + '>', '    <DIAGRAMS>'];
  file.graphs.forEach((g, diagramNumber) => {
    const nodes = [...g.nodes];
    let title = nodes.find(n => n.type === 'title');
    if (!title) {
      const first = nodes.find(n => n.type === 'start') ?? nodes[0];
      title = pNode('title', first?.x ?? 0, (nodes.length ? Math.min(...nodes.map(n => n.y)) : 0) - ROW, g.name);
      nodes.unshift(title);
    }
    const ids = new Map(nodes.map((n, i) => [n.id, i]));
    const left = Math.min(...nodes.map(n=>n.x));
    const top = Math.min(...nodes.map(n=>n.y));
    const seen = new Set();
    const cells = nodes.map(n => {
      const col = Math.round((n.x-left)/COL);
      let row = Math.round((n.y-top)/ROW);
      while (seen.has(col + ':' + row)) row += 1;
      seen.add(col + ':' + row);
      return { n, col, row };
    });
    const details = { FORMAT: '1.00', ...papDateAttrs(now), ...g.native, ID: diagramNumber, NAME: g.name, MODIFIED: now };
    out.push('      <DIAGRAM' + attributeString(details) + '>');
    out.push('        <LAYOUT' + attributeString({ FORMAT: '1.00', ...g.layout,
      COLUMNS: 1 + Math.max(0, ...cells.map(c => c.col)), ROWS: 1 + Math.max(0, ...cells.map(c => c.row)) }) + '>');
    out.push('          <ENTRIES>');
    for (const {n, col, row} of cells) {
      const entry = { ...n.entry, COLUMN: col, ROW: row };
      if (n.id === title.id) entry.ANCHOR = entry.ANCHOR || 'True';
      const fig = { FORMAT: '1.00', ...n.native, SUBTYPE: n.papType || subtype[n.type] || subtype.process,
        ID: ids.get(n.id), ASSOCIATE: ids.get(n.associate) };
      out.push('            <ENTRY' + attributeString(entry) + '>');
      out.push('              <FIGURE' + attributeString(fig) + '>');
      out.push('                <TEXT>' + cdata(n.type === 'title' ? g.name : n.text) + '</TEXT>');
      out.push('              </FIGURE>', '            </ENTRY>');
    }
    out.push('          </ENTRIES>', '        </LAYOUT>', '        <CONNECTIONS>');
    g.edges.forEach((edge, i) => {
      if (!ids.has(edge.from) || !ids.has(edge.to)) return;
      const properties = { FORMAT: '1.00', ...edge.native, ID: nodes.length + i, FROM: ids.get(edge.from),
        TO: ids.get(edge.to), TEXT: edge.label, SWD_FROM_SIDE:edge.fromSide, SWD_TO_SIDE:edge.toSide };
      out.push('          <CONNECTION' + attributeString(properties) + ' />');
    });
    out.push('        </CONNECTIONS>', '      </DIAGRAM>');
  });
  out.push('    </DIAGRAMS>', '  </PROJECT>', '</FRAME>', '');
  return out.join('\n');
}

function commaList(value) {
  if (!value) return [];
  if (!value.startsWith('"')) return lineText(value).split('\n');
  const results = [];
  let i = 0;
  while (i < value.length) {
    if (value[i] === ',') { i += 1; continue; }
    if (value[i] !== '"') {
      const next = value.indexOf(',', i);
      const end = next < 0 ? value.length : next;
      results.push(value.slice(i, end));
      i = end;
      continue;
    }
    let item = '';
    i += 1;
    while (i < value.length) {
      const c = value[i++];
      if (c === '"') {
        if (value[i] === '"') { i += 1; item += '"'; continue; }
        break;
      }
      item += c;
    }
    results.push(item);
  }
  return results;
}
const encodeList = a => a.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',');
const encodeText = value => value ? encodeList(lineText(value).split('\n')) : '';
const textAttribute = (e, k) => commaList(e.getAttribute(k)).join('\n');

const queues = {
  alternative: ['qTrue', 'qFalse'], case: ['qCase'], for: ['qFor'], while: ['qWhile'],
  repeat: ['qRepeat'], forever: ['qForever'], parallel: ['qPara'], try: ['qTry', 'qCatch', 'qFinally']
};

const nsdKeywords = {
  preAlt: 'if', preCase: 'case', preRepeat: 'until', preWhile: 'while',
  preFor: 'for', postFor: 'to', stepFor: 'step', preForIn: 'foreach', postForIn: 'in',
  input: 'INPUT', output: 'OUTPUT', preReturn: 'return', preExit: 'exit',
  preLeave: 'leave', preThrow: 'throw', ignoreCase: 'false'
};

export function parseNSD(source, fallback = 'Programm') {
  const root = typeof source === 'string' ? parseXml(source) : source;
  if (root.localName !== 'root' || !child(root, 'children')) throw new Error('Kein gültiges Structorizer-Diagramm (.nsd).');
  let count = 0;
  function readNodes(queue, depth) {
    if (depth > 55) throw new Error('Das Struktogramm ist zu tief verschachtelt.');
    return [...(queue?.children ?? [])].map(el => {
      const type = el.localName.toLowerCase();
      if (!owns(STRUCT, type)) throw new Error('Der Structorizer-Baustein „' + el.localName + '“ wird nicht unterstützt.');
      if (++count > MAX_NODES) throw new Error('Das Struktogramm enthält zu viele Bausteine.');
      const text = commaList(el.getAttribute('text'));
      const n = sNode(type, type === 'case' ? (text[0] ?? '') : type === 'parallel' ? '' : text.join('\n'));
      n.attrs = attrs(el);
      n.originalText = n.text;
      n.comment = textAttribute(el, 'comment');
      n.color = colorValue(el.getAttribute('color'));
      n.disabled = /^(1|true)$/i.test(el.getAttribute('disabled') ?? '');
      if (queues[type]) {
        const labels = STRUCT[type][3];
        const branchColors = (el.getAttribute('branch_colors') || '').match(/#?[\da-f]{6}/gi) ?? [];
        const branch = (q, i) => ({
          label: type === 'case' ? (text[i + 1] ?? (i ? 'Sonst' : '1')) :
            type === 'parallel' ? ('Zweig ' + (i + 1)) : (labels[i] ?? ''),
          attrs: q ? attrs(q) : {},
          tint: branchColors[i] ? colorValue(branchColors[i]) : null,
          nodes: readNodes(q, depth + 1)
        });
        if (type === 'case' || type === 'parallel') {
          const found = kids(el, queues[type][0]);
          n.branches = found.length ? found.map(branch) : n.branches;
        } else {
          n.branches = queues[type].map((tag, i) => branch(child(el, tag), i));
        }
      }
      return n;
    });
  }
  return { name: textAttribute(root, 'text') || fallback,
    color: colorValue(root.getAttribute('color')), rootType: root.getAttribute('type') || 'program',
    comment: textAttribute(root, 'comment'), attrs: attrs(root), queue: attrs(child(root, 'children')),
    nodes: readNodes(child(root, 'children'), 0) };
}

function regexQuote(text) { return text.replace(/[.*+?^\$\{\}()|[\]\\]/g, '\\$&'); }
function nativeFor(raw, language) {
  const text = raw.trim().replace(/←/g, '<-');
  const intro = regexQuote(language.preFor || 'for');
  const each = regexQuote(language.preForIn || 'foreach');
  const to = regexQuote(language.postFor || 'to');
  const step = regexQuote(language.stepFor || 'step');
  const inSep = regexQuote(language.postForIn || 'in');
  const identifier = '([\\p{L}_][\\p{L}\\p{N}_]*)';
  const loop = new RegExp('^(?:(?:' + intro + '|for|für)\\s+)?' + identifier +
    '\\s*(?:<-|:=|=)\\s*(.+?)\\s+(?:' + to + '|to|bis)\\s+(.+?)(?:\\s+(?:' + step + '|step|schritt(?:weite)?)\\s+(-?\\d+))?$', 'iu').exec(text);
  if (loop) {
    const [, counterVar, startValue, endValue, delta] = loop;
    return { text: (language.preFor || 'for') + ' ' + counterVar + ' <- ' + startValue + ' ' +
      (language.postFor || 'to') + ' ' + endValue + (delta ? ' ' + (language.stepFor || 'step') + ' ' + delta : ''),
      attrs: { style: 'COUNTER', counterVar, startValue, endValue, stepConst: delta || '1', insep: undefined } };
  }
  const iteration = new RegExp('^(?:(?:' + each + '|foreach|für jedes)\\s+)?' + identifier +
    '\\s+(?:' + inSep + '|in)\\s+(.+)$', 'iu').exec(text);
  if (iteration) return { text: (language.preForIn || 'foreach') + ' ' + iteration[1] + ' ' +
    (language.postForIn || 'in') + ' ' + iteration[2],
    attrs: { style: 'TRAVERSAL', counterVar: iteration[1], startValue: undefined, endValue: undefined,
      stepConst: '1', insep: language.postForIn || 'in' } };
  return { text, attrs: { style: 'FREETEXT', counterVar: undefined, startValue: undefined,
    endValue: undefined, stepConst: undefined, insep: undefined } };
}

export function writeNSD(file) {
  const language = { ...nsdKeywords, ...file.attrs };
  const base = { 'xmlns:nsd': 'https://structorizer.fisch.lu', version: '3.32-25', ...language,
    text: encodeText(file.name), comment: encodeText(file.comment),
    color: colorValue(file.color).slice(1), type: file.rootType || 'program', style: file.attrs?.style || 'nice' };
  const out = [xmlDecl.trimEnd(), '<root' + attributeString(base) + '>'];
  function emitQueue(tag, list, depth, metadata) {
    const indent = '\t'.repeat(depth);
    const attrText = attributeString(metadata ?? {});
    out.push(indent + '<' + tag + attrText + '>');
    list.forEach(n => emitBlock(n, depth + 1));
    out.push(indent + '</' + tag + '>');
  }
  function emitBlock(n, depth) {
    const indent = '\t'.repeat(depth);
    let list = n.type === 'case' ? encodeList([n.text, ...n.branches.map(b => b.label)]) :
      n.type === 'parallel' ? encodeList([String(n.branches.length)]) :
      n.type === 'forever' ? undefined : encodeText(n.text);
    let specific = {};
    if (n.text !== n.originalText && n.type === 'for') {
      const parsed = nativeFor(n.text, language);
      list = encodeText(parsed.text);
      specific = parsed.attrs;
    } else if (n.text !== n.originalText && n.type === 'instruction') {
      list = encodeText(n.text.replace(/←/g, '<-'));
    }
    const fields = { ...(n.type === 'instruction' ? { rotated: '0' } : {}),
      ...(n.type === 'call' ? { ismethoddecl: '0' } : {}), ...n.attrs, ...specific,
      text: list, comment: encodeText(n.comment), color: colorValue(n.color).slice(1),
      disabled: n.disabled ? '1' : '0' };
    const open = indent + '<' + n.type + attributeString(fields) + '>';
    if (!queues[n.type]) {
      out.push(open + '</' + n.type + '>');
      return;
    }
    out.push(open);
    n.branches.forEach((branch, index) => emitQueue(queues[n.type][index] ?? queues[n.type][0],
      branch.nodes, depth + 1, branch.attrs));
    out.push(indent + '</' + n.type + '>');
  }
  emitQueue('children', file.nodes, 1, file.queue);
  out.push('</root>', '');
  return out.join('\n');
}

export function download(data, name, mime) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 12000);
}

export const fileName = (name, suffix) => (String(name).trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
  .replace(/[. -]+$/g, '').slice(0, 90) || 'Diagramm') + '.' + suffix;
