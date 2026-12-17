import { keyOf } from './language.js';
import { preparePAP, parsePseudocode } from './program.js';
import { pythonCode } from './python.js';
import { execute, sources } from './trace.js';
import { insertOnEdge } from './insert.js';
import { synchronize, updateTrace, recoverLoopDraft } from './sync.js';
import { normalizeGrid, occupied, ROW } from './grid.js';
import { bindGrid, sizeGrid } from './pap-editor.js';
import { PAP, PAP_INK, STRUCT, COLORS, TOOLS, bounded, owns, uid, pNode, sNode, link, colorValue, createState, findBlock,
  blankPAP, blankNSD, blankTrace, samplePAP, sampleNSD, sampleTrace, structPseudocode, papPseudocode,
  traceColumns, candidateVariables } from './model.js';
import { readDiagram, writePAP, writeNSD, download, fileName } from './formats.js';
import { drawPAP, drawNSD, drawTrace, svgNode } from './graphics.js';
import { makePDF } from './pdf.js';

const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
const keys = Object.keys(TOOLS);
const iconPath = '#';
const storageKey = 'revvnik.swd.werkbank.v1';
const clone = globalThis.structuredClone ?? (value => JSON.parse(JSON.stringify(value)));
const sourcePicker = $('#source-picker');
const manual = $('#code-manual');
const panes = $('#panes');
const exportsDrop = $('#exports');
const divider = $('#divider');
const tabs = $$('[data-tab]');
const editor = {};
const history = Object.fromEntries(keys.map(k => [k, []]));
const future = Object.fromEntries(keys.map(k => [k, []]));
const selection = { pap: null, nsd: null };
let connecting = null;
let placing = null;
let draggingEdge = false;
let pdfBusy = false;
let writeTimer = 0;
let toastTimer = 0;
let loadingDraftFailed = false;
let startupComplete = false;
let state = restore();
let lastRenderedCode = '';
const currentGraph = () => state.pap.graphs[state.graph] ?? state.pap.graphs[0];

function restore() {
  const clean = createState();
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!raw || raw.version !== clean.version) return clean;
    if (raw.pap?.graphs?.length && raw.pap.graphs.every(g => Array.isArray(g.nodes) && Array.isArray(g.edges))) clean.pap = raw.pap;
    if (Array.isArray(raw.nsd?.nodes)) clean.nsd = raw.nsd;
    if (Array.isArray(raw.trace?.rows) && Array.isArray(raw.trace?.columns)) clean.trace = raw.trace;
    if(raw.settings?.papLoops==='blocks')clean.settings.papLoops='blocks';
    clean.graph = Number.isInteger(raw.graph) ? bounded(raw.graph, 0, clean.pap.graphs.length - 1) : 0;
    const def = raw.layout ?? {};
    if (keys.includes(def.first)) clean.layout.first = def.first;
    if (keys.includes(def.second) && def.second !== clean.layout.first) clean.layout.second = def.second;
    if (clean.layout.second === clean.layout.first) clean.layout.second = keys.find(k => k !== clean.layout.first);
    clean.layout.split = def.split === true;
    clean.layout.active = def.active === 'second' && clean.layout.split ? 'second' : 'first';
    if (Number.isFinite(def.ratio)) clean.layout.ratio = bounded(def.ratio, 26, 74);
    const code = raw.code ?? {};
    // Drafts from the first release used auto by default. Only keep auto if explicitly selected.
    if (['manual', 'pap', 'nsd', 'python'].includes(code.source) || (code.source === 'auto' && code.explicitSource === true)) {
      clean.code.source = code.source;
    }
    if (['pap', 'nsd'].includes(code.last)) clean.code.last = code.last;
    if (typeof code.manual === 'string') clean.code.manual = code.manual;
    clean.code.explicitSource = code.explicitSource === true;
    const preview = ['manual','python'].includes(clean.code.source) ? code.preview : clean.code.source;
    if (['auto','pap','nsd','manual'].includes(code.python)) clean.code.python=code.python;
    if (['auto', 'pap', 'nsd'].includes(preview)) clean.code.preview = preview;
    for (const type of ['pap','nsd']) {
      if (typeof raw.view?.[type]?.fit === 'boolean') clean.view[type].fit = raw.view[type].fit;
      if (Number.isFinite(raw.view?.[type]?.zoom)) clean.view[type].zoom = bounded(raw.view[type].zoom, .06, 2.4);
    }
    clean.pap.graphs.forEach(normalizeGrid);
    // Earlier drafts contained three unrelated documents. Never pick their source implicitly.
    clean.sync=raw.sync?.enabled===true ? raw.sync : {enabled:false,draft:false};
    if(clean.sync.enabled && clean.sync.draft==='complex') {
      // Work on a copy so a failed upgrade never clears the saved drawing.
      try {
        const updated=clone(clean);
        if(recoverLoopDraft(updated))return updated;
      } catch(error) {console.warn('Schleife konnte nicht neu eingelesen werden.',error);}
    }
    return clean;
  } catch {
    loadingDraftFailed = true;
    return clean;
  }
}

function persist() {
  if (!startupComplete) return;
  clearTimeout(writeTimer);
  const el = $('#save-state');
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    el.removeAttribute('data-error');
    el.title = 'Entwürfe bleiben in diesem Browser';
    $('span', el).textContent = 'Lokal gespeichert';
  } catch {
    el.setAttribute('data-error', '');
    $('span', el).textContent = 'Nicht lokal gespeichert';
    el.title = 'Der Browserspeicher ist nicht verfügbar. Dateien bitte exportieren.';
  }
}
function queueSave() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(persist, 220);
}
window.addEventListener('pagehide', persist);

// A synchronized edit is a single undo transaction, regardless of the visible tab.
function snapshot(tools) {
  return {tools,docs:clone(Object.fromEntries(tools.map(k=>[k,state[k]]))),
    graph:state.graph,sync:clone(state.sync),settings:clone(state.settings)};
}
function available(stack,tool) {
  const operation=stack[tool].at(-1);
  return operation && operation.tools.every(t=>stack[t].at(-1)===operation);
}
function historyButtons() {
  for(const tool of keys) {
    editor[tool].undo.disabled=!available(history,tool);
    editor[tool].redo.disabled=!available(future,tool);
  }
}
function checkpoint(tool,all=false) {
  const entry=snapshot(state.sync.enabled||all?keys:[tool]);
  for(const key of entry.tools) {
    history[key].push(entry);
    if(history[key].length>32)history[key].shift();
    future[key].length=0;
  }
  historyButtons();
}
function resetPicking() {
  placing=connecting=selection.pap=selection.nsd=null;
}
function undo(tool,redo=false) {
  const [src,dest]=redo?[future,history]:[history,future];
  if(!available(src,tool))return;
  const entry=src[tool].at(-1);
  const inverse=snapshot(entry.tools);
  for(const k of entry.tools) {
    src[k].pop();
    dest[k].push(inverse);
    state[k]=entry.docs[k];
  }
  if(entry.tools.includes('pap'))state.graph=entry.graph;
  if(entry.tools.length>1){state.sync=entry.sync;state.settings=entry.settings;}
  resetPicking();
  renderProject();
  notice(redo?'Änderung wiederhergestellt':'Änderung rückgängig gemacht');
}

function notice(message, error = false) {
  const el = $('#notice');
  clearTimeout(toastTimer);
  el.textContent = message;
  el.toggleAttribute('data-error', error);
  el.hidden = false;
  toastTimer = setTimeout(() => { el.hidden = true; }, error ? 7800 : 3500);
}

function html(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k,v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name) {
  const node = svgNode('svg', {'aria-hidden': 'true', 'focusable': 'false'});
  node.append(svgNode('use', { href: iconPath + name }));
  return node;
}

function button(label, glyph, action, options = {}) {
  const node = html('button', { type:'button', class:options.menu ? '' :
    (options.compact ? 'icon-button' : 'button') + (options.extra ? ' ' + options.extra : ''),
    title: options.title || label, 'aria-label': options.compact ? label : null });
  if (glyph) node.append(icon(glyph));
  if (!options.compact) node.append(html('span',{},label));
  if (options.suffix) node.append(html('small',{},options.suffix));
  if (action) node.addEventListener('click',action);
  return node;
}

function choice(value, label) { return html('option', { value }, label); }

function docName(tool) {
  return tool === 'pap' ? currentGraph().name : state[tool].name;
}

function menu(items, label) {
  const host = html('details', {class:'drop'});
  const open = html('summary', {class:'icon-button',title:label,'aria-label':label});
  open.append(icon('more'));
  const box = html('div',{class:'menu'});
  for (const [copy, ico, fn] of items) {
    box.append(button(copy,ico,()=>{ host.open=false; fn(); },{menu:true}));
  }
  host.append(open,box);
  return host;
}

const symbols = {
  input:'M2 5H34L29 21H7Z', output:'M7 5H34L29 21H2Z',
  process:'M3 5H33V21H3Z', call:'M3 5H33V21H3Z', decision:'M18 2L34 13L18 24L2 13Z',
  loopStart:'M8 4H28L33 10V21H3V10Z', comment:'M4 3H25L32 10V23H4Z'
};
const innerMarks = {
  input:'M18 8v9m-3-3 3 3 3-3', output:'M18 17V8m-3 3 3-3 3 3',
  call:'M8 5v16M28 5v16', comment:'M25 4v6h6M10 12h9M10 17h15',
  alternative:'M3 5l15 10L33 5M18 15v6', case:'M3 5l15 9L33 5M3 14h30M13 14v7M23 14v7',
  for:'M9 21V10h24M5 8h2', while:'M9 21V10h24', repeat:'M9 5v11h24',
  forever:'M9 5v16', jump:'M8 5l8 16', parallel:'M3 10h30M13 10v11M23 10v11',
  try:'M9 21V5M9 13h24'
};
function blockSymbol(type,pap) {
  const color=pap?PAP_INK[type]:STRUCT[type][2];
  const svg=svgNode('svg',{viewBox:'0 0 36 26',class:'block-symbol','aria-hidden':'true'});
  svg.append(svgNode('path',{d:pap ? symbols[type] : symbols.process,
    fill:color,stroke:color,'stroke-width':2,'stroke-linejoin':'round'}));
  if (innerMarks[type]) svg.append(svgNode('path',{d:innerMarks[type],
    fill:'none',stroke:'#182442','stroke-width':1.5,'stroke-linecap':'round','stroke-linejoin':'round'}));
  return svg;
}
function blockList(tool, quick=false, cell=null) {
  const pap=tool==='pap', list=html('div',{class:quick?'quick-list':'palette-list'});
  for(const type of Object.keys(pap?symbols:STRUCT)) {
    const [name]=(pap?PAP:STRUCT)[type];
    const add=html('button',{class:'palette-item',type:'button',title:name+' einfügen',
      'aria-label':name+' einfügen','data-insert':type,draggable:pap && !quick?'true':null});
    add.append(blockSymbol(type,pap),html('span',{},name),icon('plus'));
    add.addEventListener('click',()=>{
      if(quick) dialog.close();
      if(pap && cell?.edge) splitEdge(cell.edge,type);
      else if(pap) cell ? insertPAP(type,cell) : placeMode(type);
      else insertNSD(type);
    });
    if(pap&&!quick) add.addEventListener('dragstart',e=>{
      e.dataTransfer.effectAllowed='copy';
      e.dataTransfer.setData('application/x-swd-pap',type);
    });
    list.append(add);
  }
  return list;
}
function createPalette(tool) {
  const panel=html('aside',{class:'palette','aria-label':'Bausteine'});
  const label=html('h3');
  label.append(icon('layers'),html('span',{},'Bausteine'));
  const note=html('div',{class:'palette-note'});
  note.append(icon(tool==='pap'?'link':'structure'),html('p',{},tool==='pap'?
    'Tippe auf einen Block zum Bearbeiten. Ziehe einen Randpunkt zum Ziel. Auf einem Pfeil kannst du einen Baustein einsetzen.' :
    'Tippe zum Bearbeiten auf einen Block. In einem leeren Fach öffnet sich die Bausteinauswahl.'));
  const sample=button('Beispiel laden','example',()=>newDocument(tool,true),{extra:'example-button'});
  sample.append(html('span',{class:'short-title'},'Beispiel'));
  sample.setAttribute('aria-label','Beispiel laden');
  const all=button('Alle Bausteine','layers',()=>chooseBlock(tool),{compact:true,extra:'all-blocks'});
  panel.append(label,all,blockList(tool),note,sample);
  return panel;
}
function chooseBlock(tool,cell) {
  showDialog('Baustein einfügen',[blockList(tool,true,cell)],null);
}

function createEditor(tool) {
  const node = html('section',{role:'tabpanel',id:'editor-' + tool,'aria-labelledby':'tab-' + tool,
    class:'editor editor-' + tool,'data-editor':tool});
  const header = html('div',{class:'editor-head'});
  const fileLabel = html('div',{class:'document-label'});
  fileLabel.append(icon('file'));
  const title = html('input',{class:'doc-title',type:'text',maxlength:'150', 'aria-label':tool === 'trace' ? 'Testname' : 'Diagrammname', spellcheck:'false'});
  title.value = docName(tool);
  title.addEventListener('keydown',e=>{ if (e.key === 'Enter') {e.preventDefault(); title.blur();} });
  title.addEventListener('change',()=>{
    const value = title.value.trim();
    if (!value) { title.value=docName(tool); return; }
    if (value === docName(tool)) return;
    checkpoint(tool);
    if (tool === 'pap') {
      currentGraph().name = value;
      const heading = currentGraph().nodes.find(n=>n.type==='title');
      if (heading) heading.text=value;
      if (state.pap.graphs.length === 1) state.pap.name = value;
    } else state[tool].name = value;
    refresh(tool);
  });
  const editTitle=button('Umbenennen','edit',()=>{title.focus();title.select();},{compact:true});
  fileLabel.append(title,editTitle);
  const actions = html('div',{class:'editor-actions'});
  let graphPicker;
  if (tool === 'pap') {
    graphPicker = html('select',{class:'graph-picker','aria-label':'Diagramm im PAP-Projekt wechseln'});
    graphPicker.addEventListener('change',()=>{
      if(state.sync.enabled)checkpoint('pap');
      state.graph = Number(graphPicker.value);
      panel.recenter=true;
      placing=null;
      selection.pap = null;
      connecting = null;
      state.view.pap.fit = true;
      refresh('pap');
    });
    actions.append(graphPicker);
  }
  const undoButton = button('Rückgängig', 'undo', ()=>undo(tool), {compact:true,title:'Rückgängig (Strg+Z)'});
  const redoButton=button('Wiederholen','redo',()=>undo(tool,true),{compact:true,title:'Wiederholen (Strg+Umschalt+Z)'});
  undoButton.disabled=redoButton.disabled=true;
  actions.append(undoButton,redoButton,menu([
    [tool === 'trace' ? 'Neue Tabelle' : 'Neues Diagramm','file',()=>newDocument(tool,false)],
    ['Beispiel laden','example',()=>newDocument(tool,true)],
    ['Synchronisierung','sync',syncDialog],
    ['Einstellungen','settings',openSettings],
    ['Neues Projekt','plus',newProject],
    ...(tool === 'nsd' ? [['Diagrammkopf bearbeiten','edit',()=>editNSDRoot()]] : [])
  ],'Dokumentaktionen'));
  header.append(fileLabel,actions);
  node.append(header);
  const panel = {node, title, undo:undoButton, redo:redoButton, graphPicker};
  if (tool === 'trace') {
    createTrace(panel);
    return panel;
  }

  const only = html('div',{class:'editor-work'});
  const palette = createPalette(tool);
  const shell = html('div',{class:'canvas-shell'});
  const base = html('div',{class:'canvas-base'});
  const viewport = html('div',{class:'viewport',tabindex:'0','aria-label':tool === 'pap' ? 'Ablaufplan-Zeichenfläche' : 'Struktogramm-Zeichenfläche'});
  const board = html('div',{class:'board'});
  const svg = svgNode('svg',{class:'diagram-svg',role:'group','aria-label':tool === 'pap' ? 'Programmablaufplan' : 'Struktogramm'});
  board.append(svg);
  viewport.append(board);
  const context = html('div',{class:'context-tools', 'aria-label':'Auswahl bearbeiten'});
  const hint = html('div',{class:'canvas-hint',role:'status'});
  const footer = html('div',{class:'canvas-status'});
  const message = html('div',{class:'canvas-message'});
  const instructions = html('div',{class:'status-instructions'});
  const clipping = html('div',{class:'status-scroll-cue',hidden:''});
  clipping.append(icon('scroll'),html('span',{},'Scrollen für mehr'));
  message.append(instructions,clipping);
  const controls = html('div',{class:'status-actions',role:'group','aria-label':'Zoom'});
  const percentage = html('output',{class:'zoom-value','aria-label':'Zoomstufe'},'100 %');
  const fitControl=button('Einpassen','fit',()=>fit(tool),{extra:'fit-control',title:'Ganzes Diagramm einpassen'});
  controls.append(button('Verkleinern','minus',()=>zoomBy(tool,1/1.2),{compact:true}),percentage,
    button('Vergrößern','plus',()=>zoomBy(tool,1.2),{compact:true}),
    fitControl);
  footer.append(message,context,hint,controls);
  base.append(viewport);
  shell.append(base,footer);
  only.append(palette,shell);
  node.append(only);
  Object.assign(panel,{viewport,board,svg,context,hint,instructions,clipping,fitControl,percentage,graphPicker,bounds:null,zoom:1,
    refitPending:false,drawing:null,fullFit:false});
  const refit = ()=>{
    if (panel.viewport.clientWidth && panel.viewport.clientHeight && (tool==='pap'||state.view[tool].fit) && !panel.refitPending) {
      panel.refitPending=true;
      requestAnimationFrame(()=>{
        panel.refitPending=false;
        if (panel.drawing && !draggingEdge) sizeCanvas(tool,false);
      });
    }
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(refit).observe(viewport);
  else window.addEventListener('resize', refit);
  viewport.addEventListener('wheel',e=>{
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    zoomBy(tool,e.deltaY > 0 ? 1/1.105 : 1.105);
  },{passive:false});
  setupDrawingActions(tool,panel);
  return panel;
}

function newDocument(tool, example) {
  checkpoint(tool);
  state[tool] = (example ? {pap:samplePAP,nsd:sampleNSD,trace:sampleTrace} :
    {pap:blankPAP,nsd:blankNSD,trace:blankTrace})[tool]();
  if (tool in selection) {
    selection[tool]=null;
    state.view[tool].fit=true;
  }
  if (tool === 'pap') {state.graph=0; connecting=null;}
  if(tool==='trace' && state.sync.enabled && !example)updateTrace(state.trace,state.nsd);
  if(tool!=='trace') {
    placing=connecting=null;
    editor.pap.recenter=true;
  }
  refresh(tool,null,true);
  notice(example ? 'Beispiel geladen' : tool === 'trace' ? 'Neue Tabelle geöffnet' : 'Neues Diagramm geöffnet');
}

function newProject() {
  const text=html('p',{},'PAP, Structorizer und Tabelle werden geleert und miteinander verbunden. Dein eigener Pseudocode bleibt erhalten. Du kannst diesen Schritt bis zum Neuladen rückgängig machen.');
  showDialog('Neues Projekt',[text],()=>{
    checkpoint('pap',true);
    const fresh=createState();
    for(const k of [...keys,'graph','sync','view'])state[k]=fresh[k];
    resetPicking();
    renderProject();
    notice('Leeres Projekt mit aktiver Synchronisierung');
  },'Projekt anlegen');
}

const statusButton=$('#sync-button');
const syncIssue={
  implicit:'Am Ende der Schleife fehlt ein Pfeil. Structorizer und Testlauf führen den offenen Ausgang zum einzigen freien Ende. Die Zeichnung bleibt unverändert.',
  open:'Im PAP fehlen Verbindungen. Bis der Ablauf vollständig ist, stehen lose Bausteine vorläufig in Rasterreihenfolge. Beim Bearbeiten bleiben offene Pfeile offen.',
  complex:'Der PAP enthält Sprünge oder mehrere Ausgänge, die sich nicht eindeutig verschachteln lassen. Structorizer und Tabelle zeigen die Schritte vorläufig. Der PAP behält seine eigenen Pfeile.'
};
function syncStatus() {
  const {enabled,draft}=state.sync;
  updateSettings();
  const label=!enabled?'Sync aktivieren':draft==='implicit'?'Sync · Ausgang offen':draft?'Sync · Entwurf':'Sync aktiv';
  statusButton.dataset.mode=!enabled?'off':draft?'draft':'on';
  $('span',statusButton).textContent=label;
  statusButton.setAttribute('aria-label','Synchronisierung · '+label);
  statusButton.title=enabled?(syncIssue[draft]||'PAP und Structorizer abgleichen, Testschritte übernehmen'):'Getrennte Entwürfe verbinden';
}
function syncDialog() {
  const {enabled,draft}=state.sync;
  const fields=[];
  if(enabled && draft)fields.push(html('p',{class:'sync-issue'},syncIssue[draft]));
  fields.push(html('p',{},'PAP und Structorizer übernehmen Änderungen voneinander. Der Schreibtischtest übernimmt die Anweisungen. Werte, Notizen und eigene Tabellenzeilen bleiben in der Tabelle.'));
  const options=[['pap','PAPDesigner als Vorlage'],['nsd','Structorizer als Vorlage']];
  if(enabled)options.unshift(['off','Synchronisierung ausschalten']);
  const field=selectField(enabled?'Synchronisierung ändern':'Erste Vorlage wählen',options,enabled?'off':shownTool()==='nsd'?'nsd':'pap');
  const message=html('p');
  const update=()=>{
    const source=field.input.value;
    message.textContent=source==='off'?'Ab jetzt bearbeitest du die drei Entwürfe unabhängig voneinander.':
      source==='pap'?'Das aktuelle Struktogramm wird durch den aktiven PAP ersetzt. Pfeile setzt du im PAP weiterhin selbst.':
      'Der aktive PAP wird aus dem Struktogramm neu aufgebaut. Dabei übernimmt er dessen Reihenfolge und Verbindungen.';
    $('#dialog-submit').textContent=source==='off'?'Ausschalten':enabled?'Neu abgleichen':'Synchronisieren';
  };
  field.input.addEventListener('change',update);
  showDialog('Synchronisierung',[...fields,field.host,message],()=>{
    const source=field.input.value;
    checkpoint('pap',true);
    resetPicking();
    state.sync={enabled:source!=='off',draft:false};
    if(state.sync.enabled) synchronize(state,source,true);
    renderProject();
    notice(state.sync.enabled?'Synchronisierung aktiv':'Entwürfe getrennt');
  });
  update();
}
statusButton.addEventListener('click',syncDialog);
function shownTool() {
  return state.layout[state.layout.split ? state.layout.active : 'first'];
}

function focusSlot(slot) {
  if (state.layout.active === slot || !state.layout.split) return;
  state.layout.active = slot;
  renderLayout();
}

function setTab(tool, slot = state.layout.active, forcePlace = false) {
  const l = state.layout;
  if (!l.split) slot='first';
  const another = slot === 'first' ? 'second' : 'first';
  if (!forcePlace && l.split && l[another] === tool) {
    l.active=another;
  } else {
    if (l[another] === tool) l[another]=l[slot];
    l[slot]=tool;
    l.active=slot;
  }
  renderLayout();
}

function toggleSplit() {
  const l=state.layout;
  for (const k of ['pap','nsd']) editor[k].fullFit=false;
  if (l.split) {
    if (l.active === 'second') [l.first,l.second]=[l.second,l.first];
    l.active='first';
    l.split=false;
  } else {
    l.split=true;
    if (l.first === l.second) l.second=keys.find(k=>k!==l.first);
  }
  renderLayout();
}

function renderLayout() {
  const l=state.layout;
  const shown=shownTool();
  if (shown !== 'trace') state.code.last=shown;
  panes.classList.toggle('is-split',l.split);
  panes.style.setProperty('--first-width','calc(' + l.ratio + '% - .26rem)');
  divider.setAttribute('aria-valuenow',l.ratio);
  divider.setAttribute('aria-orientation',mobileSplit.matches ? 'horizontal' : 'vertical');
  divider.hidden=!l.split;
  const slots=$$('[data-slot]');
  slots.forEach((sl,i)=>{
    const slot=sl.dataset.slot;
    sl.hidden=i===1&&!l.split;
    $('.slot-selector',sl).hidden=!l.split;
    $('[data-picker]',sl).value=l[slot];
    sl.dataset.focused=String(l.active===slot);
  });
  for (const tool of keys) {
    const show = tool===l.first || (l.split && tool===l.second);
    const host = show ? $('.slot-content',slots[tool===l.first ? 0 : 1]) : $('#parking');
    if (editor[tool].node.parentElement !== host) host.append(editor[tool].node);
    if (show && editor[tool].viewport) requestAnimationFrame(()=>sizeCanvas(tool,true));
  }
  tabs.forEach(b=>{
    const tool=b.dataset.tab;
    b.setAttribute('aria-selected',String(tool===l.first || l.split&&tool===l.second));
    b.dataset.active=String(tool===shown);
    b.tabIndex=tool===shown ? 0 : -1;
  });
  const button = $('#split-toggle');
  button.setAttribute('aria-pressed',String(l.split));
  button.setAttribute('aria-label',l.split?'Teilung beenden':'Ansicht teilen');
  button.title=l.split?'Teilung beenden':'Zwei Werkzeuge gleichzeitig anzeigen';
  $('span',button).textContent=l.split?'Teilung beenden':'Ansicht teilen';
  if(editor.trace)editor.trace.pick.value=runSource();
  renderExport();
  renderCode();
  queueSave();
}

function renderProject() {
  editor.pap.recenter=true;
  keys.forEach(k=>renderEditor(k));
  historyButtons();
  syncStatus();
}
function refresh(tool,focusId,replace=false) {
  if(state.sync.enabled && tool!=='trace') {
    const other=tool==='pap'?'nsd':'pap';
    const before=state.sync.structure;
    synchronize(state,tool,replace);
    if(other==='pap' && (replace || before!==state.sync.structure)) {
      editor.pap.recenter=true;
      placing=connecting=null;
    }
    selection[other]=null;
    renderEditor(other);
    renderEditor('trace');
  } else if(tool!=='trace' && state.trace.runner?.show && state.trace.runner.source===tool) renderTrace();
  if(tool!=='trace')editor.trace.pick.value=runSource();
  renderEditor(tool,focusId);
  syncStatus();
  historyButtons();
}
function renderEditor(tool,focusId) {
  const p=editor[tool];
  p.title.value=docName(tool);
  if (tool === 'pap' && p.graphPicker) {
    p.graphPicker.replaceChildren(...state.pap.graphs.map((g,i)=>choice(String(i),g.name)));
    p.graphPicker.hidden=state.pap.graphs.length<2;
    p.graphPicker.value=String(state.graph);
  }
  if (tool === 'trace') renderTrace();
  else {
    paintDrawing(tool);
    renderContext(tool);
    if (focusId) requestAnimationFrame(()=>{
      $$('[data-node],[data-edge],[data-sid]',p.svg).find(g=>[g.dataset.node,g.dataset.edge,g.dataset.sid].includes(focusId))
        ?.focus({preventScroll:true});
    });
  }
  renderCode();
  queueSave();
}

function contextRefresh(tool, focusId) {
  paintDrawing(tool);
  renderContext(tool);
  if (focusId) requestAnimationFrame(()=>{
    $$('[data-node],[data-edge],[data-sid]',editor[tool].svg).find(g=>[g.dataset.node,g.dataset.edge,g.dataset.sid].includes(focusId))
      ?.focus({preventScroll:true});
  });
}

function paintDrawing(tool, holdBounds = false) {
  const p=editor[tool], prev=p.drawing?.bounds;
  p.drawing=tool==='pap'?drawPAP(currentGraph(),{selection:selection.pap,connecting}):drawNSD(state.nsd,{selection:selection.nsd});
  if (holdBounds && prev) p.drawing.bounds=prev;
  p.svg.replaceChildren(p.drawing.element);
  sizeCanvas(tool,true,holdBounds);
}
function sizeCanvas(tool, keep, noRefit = false) {
  const p=editor[tool];
  if (!p?.drawing) return;
  if (tool==='pap') return sizeGrid(p,state.view.pap,keep);
  const v=p.viewport,b=p.drawing.bounds,view=state.view[tool];
  const last=p.bounds;
  const sameSize=last && last.x===b.x && last.y===b.y && last.w===b.w && last.h===b.h;
  const previousZoom=p.zoom;
  const center=last && keep ? [last.x+(v.scrollLeft+v.clientWidth/2-p.board.clientWidth/2+p.svg.clientWidth/2)/previousZoom,
    last.y+(v.scrollTop+v.clientHeight/2-p.board.clientHeight/2+p.svg.clientHeight/2)/previousZoom] : null;
  const widthFit=(v.clientWidth-38)/b.w;
  const heightFit=(v.clientHeight-38)/b.h;
  // Fit is always available, but automatic zoom must keep labels readable on small screens.
  const compact=(state.layout.split || v.clientHeight<430 || v.clientWidth<500) && !p.fullFit;
  const minimumScale=tool==='pap' ? .78 : .76;
  const autoScale=compact ? Math.max(Math.min(widthFit,heightFit),minimumScale) : Math.min(widthFit,heightFit);
  const zoom=view.fit && !noRefit && v.clientWidth>36 && v.clientHeight>36 ?
    bounded(autoScale,.06,tool==='nsd'?1.32:1.16) : view.fit ? p.zoom : view.zoom;
  if (!sameSize) p.svg.setAttribute('viewBox',[b.x,b.y,b.w,b.h].join(' '));
  if (!sameSize || zoom!==previousZoom) {
    p.svg.setAttribute('width',String(b.w*zoom));
    p.svg.setAttribute('height',String(b.h*zoom));
    if (center && !view.fit) {
      v.scrollLeft=(center[0]-b.x)*zoom + p.board.clientWidth/2-p.svg.clientWidth/2-v.clientWidth/2;
      v.scrollTop=(center[1]-b.y)*zoom + p.board.clientHeight/2-p.svg.clientHeight/2-v.clientHeight/2;
    }
  }
  p.bounds={...b};
  p.zoom=zoom;
  p.percentage.textContent=Math.round(zoom*100)+' %';
  const clipped=Boolean(v.clientWidth && v.clientHeight && (v.scrollHeight-v.clientHeight>4 || v.scrollWidth-v.clientWidth>4));
  p.clipping.hidden=!clipped;
  p.instructions.hidden=clipped;
  p.fitControl.classList.toggle('show-caption',clipped);
}
function zoomBy(tool, factor) {
  const current=editor[tool].zoom;
  state.view[tool]={fit:false,zoom:bounded(current*factor,.06,2.4)};
  sizeCanvas(tool,true);
  queueSave();
}
function fit(tool) {
  editor[tool].fullFit=true;
  state.view[tool].fit=true;
  sizeCanvas(tool,false);
  if(tool!=='pap') editor[tool].viewport.scrollTo(0,0);
  queueSave();
}

function edgeMenu(id) {
  const edge=currentGraph().edges.find(e=>e.id===id);
  if(!edge)return;
  const shortcuts=html('div',{class:'wire-actions'});
  const action=(label,glyph,fn)=>button(label,glyph,()=>{dialog.close();fn();});
  shortcuts.append(action('Beschriften','edit',editPAP),
    action('Ziel ändern','link',()=>beginConnection(edge.from,edge.id)),
    action('Löschen','trash',deletePAP));
  showDialog('Zwischen Blöcken einfügen',[blockList('pap',true,{edge:id}),shortcuts],null);
}

function hitSelection(target,tool) {
  if(tool==='pap') {
    const hit=target.closest('[data-node],[data-edge]');
    if(hit)return hit.hasAttribute('data-node')?{kind:'node',id:hit.dataset.node}:{kind:'edge',id:hit.dataset.edge};
  } else {
    const hit=target.closest('[data-sid]');
    if(hit)return {kind:'block',id:hit.dataset.sid};
  }
  return null;
}
function setupDrawingActions(tool,p) {
  function activate(target, keyboard = false) {
    const prompt=target.closest('[data-quick-insert]');
    if(prompt) {
      const t=prompt.transform.baseVal.getItem(0).matrix;
      chooseBlock(tool,{x:t.e,y:t.f}); return;
    }
    if (tool === 'pap') {
      const port=target.closest('[data-port]');
      const shape=target.closest('[data-node],[data-edge]');
      if (placing) {
        if(shape?.hasAttribute('data-edge')) splitEdge(shape.dataset.edge,placing);
        else notice('Wähle ein freies Rasterfeld oder einen Pfeil.');
        return;
      }
      if (port && !connecting) { beginConnection(port.dataset.port,null,port.dataset.side); return; }
      if (!shape) {
        if (!connecting && selection.pap) {
          selection.pap=null;
          contextRefresh(tool);
        }
        return;
      }
      const kind=shape.hasAttribute('data-node')?'node':'edge';
      const id=kind==='node'?shape.dataset.node:shape.dataset.edge;
      if (connecting) {
        if (kind==='node') finishConnection(id,port?.dataset.side);
        return;
      }
      const insert=kind==='edge' && shape.querySelector('.edge-insert') && !target.closest('.edge-caption');
      selection.pap={kind,id};
      contextRefresh(tool,keyboard?id:null);
      if(insert) edgeMenu(id);
      else editPAP();
    } else {
      const insertion=target.closest('[data-lane]');
      const shape=target.closest('[data-sid]');
      if (insertion) {
        const owner=insertion.dataset.parent==='@root'?null:insertion.dataset.parent;
        selection.nsd={kind:'lane',parent:owner,index:Number(insertion.dataset.lane)};
        contextRefresh(tool);
        chooseBlock('nsd');
        return;
      }
      if (!shape) {
        if (selection.nsd) {selection.nsd=null;contextRefresh(tool);}
        return;
      }
      const id=shape.dataset.sid;
      selection.nsd={kind:'block',id};
      contextRefresh(tool,keyboard?id:null);
      editNSD();
    }
  }
  // Preview the actions on hover without changing the persistent insertion selection.
  p.viewport.addEventListener('pointerover',e=>{
    if (e.pointerType==='touch'||e.buttons||dialog.open||(tool==='pap'&&(placing||connecting)))return;
    const hit=hitSelection(e.target,tool);
    if(hit && hit.id!==p.hover?.id)renderContext(tool,hit);
  });
  p.viewport.closest('.canvas-shell').addEventListener('pointerleave',()=>{
    if(p.hover)renderContext(tool);
  });
  p.viewport.addEventListener('click',e=>{
    activate(e.target);
  });
  p.viewport.addEventListener('keydown',e=>{
    if (['Enter',' '].includes(e.key) && e.target!==p.viewport) {
      e.preventDefault();
      activate(e.target,true);
    } else if (['Delete','Backspace'].includes(e.key) && selection[tool]) {
      e.preventDefault();
      if (tool==='pap') deletePAP();
      else deleteNSD();
    } else if (tool==='pap' && e.key.toLowerCase()==='l' && selection.pap?.kind==='node') {
      const n=currentGraph().nodes.find(n=>n.id===selection.pap.id);
      if (n && !['end','title'].includes(n.type)) {e.preventDefault(); beginConnection(n.id);}
    }
  });
  if (tool!=='pap') return;

  bindGrid(p,{
    graph:currentGraph, connection:()=>connecting, placing:()=>placing, split:splitEdge,
    clear:()=>{ selection.pap=null;contextRefresh('pap'); },
    choose:cell=>chooseBlock('pap',cell),insert:insertPAP,begin:beginConnection,
    finish:finishConnection,cancel:cancelConnection,
    move(n,cell){
      if(n.x===cell.x && n.y===cell.y) return;
      if(occupied(currentGraph(),cell,n)) { notice('Dieses Feld ist belegt.');return; }
      checkpoint('pap');
      Object.assign(n,cell,{pinned:true});
      selection.pap={kind:'node',id:n.id};
      refresh('pap');
      revealBlock(n.id);
    }
  });
}

function renderContext(tool,hover=null) {
  const p=editor[tool], sel=hover||selection[tool];
  p.hover=hover;
  const set=(status,items=[])=>{
    p.instructions.textContent=status;
    p.instructions.title=status;
    p.context.replaceChildren(...items.map(([name,ico,fn,opts])=>{
      const captions={'Block bearbeiten':'Bearbeiten','Pfeil beschriften':'Beschriften','Verbinden':'Verbinden','Ziel ändern':'Ziel ändern'};
      const perform=hover ? ()=>{
        selection[tool]=sel;
        contextRefresh(tool);
        fn();
      } : fn;
      if (!captions[name]) return button(name,ico,perform,{...opts,compact:true});
      const el=button(captions[name],ico,perform,{extra:'context-word',title:name});
      el.setAttribute('aria-label',name);
      return el;
    }));
    p.context.hidden=!items.length;
    p.context.parentElement.classList.toggle('has-tools',items.length>0 || (tool==='pap' && !!connecting));
  };
  p.hint.hidden=true;
  const remove=['Löschen','trash',tool==='pap'?deletePAP:deleteNSD,{extra:'danger'}];
  if (tool==='pap') {
    const g=currentGraph();
    p.node.classList.toggle('placing',!!placing);
    for(const el of $$('.palette [data-insert]',p.node)) el.setAttribute('aria-pressed',String(placing===el.dataset.insert));
    if (placing) {
      set('Rasterfeld auswählen');
      p.hint.replaceChildren(html('span',{},'Feld oder Pfeil wählen'),
        button('Einfügen abbrechen','close',()=>placeMode(null),{compact:true}));
      p.hint.hidden=false;
      p.context.parentElement.classList.add('has-tools');
      return;
    }
    if (connecting) {
      set('Verbindung setzen');
      p.hint.replaceChildren(html('span',{},'Zielblock anklicken'),
        button('Verbindung abbrechen','close',cancelConnection,{compact:true}));
      p.hint.hidden=false;
      return;
    }
    if (sel?.kind==='node') {
      const n=g.nodes.find(n=>n.id===sel.id);
      if (n) {
        const canConnect=!['end','title'].includes(n.type);
        const canDelete=!['start','end'].includes(n.type) || g.nodes.filter(v=>v.type===n.type).length>1;
        set(PAP[n.type][0]+(hover?'':' ausgewählt'), [['Block bearbeiten','edit',editPAP],
          ...(canConnect?[['Verbinden','link',()=>beginConnection(n.id)]]:[]),...(canDelete?[remove]:[])]);
        return;
      }
    }
    if (sel?.kind==='edge') {
      const item=g.edges.find(e=>e.id===sel.id);
      if (item) {
        set(item.label?'Pfeil · '+item.label:'Pfeil ausgewählt', [['Pfeil beschriften','edit',editPAP],
          ['Ziel ändern','link',()=>beginConnection(item.from,item.id)],remove]);
        return;
      }
    }
    set(g.nodes.length+(g.nodes.length===1?' Block':' Blöcke')+' · '+g.edges.length+(g.edges.length===1?' Verbindung':' Verbindungen'));
    return;
  }
  if (sel?.id==='@root') {
    set('Diagrammkopf ausgewählt',[['Block bearbeiten','edit',editNSDRoot]]);
    return;
  }
  if (sel?.kind==='lane') {
    set('Einfügeposition ausgewählt');
    return;
  }
  const pos=sel?.id?findBlock(state.nsd.nodes,sel.id):null;
  if (pos) {
    const items=[['Block bearbeiten','edit',editNSD]];
    if (pos.index>0) items.push(['Nach oben','up',()=>moveNSD(-1)]);
    if (pos.index<pos.list.length-1) items.push(['Nach unten','below',()=>moveNSD(1)]);
    if (pos.node.branches.length) items.push(['In Zweig einfügen','plus',()=>chooseLane(pos.node)]);
    items.push(remove);
    set(STRUCT[pos.node.type][0]+(hover?'':' ausgewählt'),items);
    return;
  }
  set(state.nsd.nodes.length ? 'Block oder Einfügeposition auswählen' : 'Einen Baustein auswählen');
}

function nextLabel(graph,from) {
  const n=graph.nodes.find(n=>n.id===from);
  if (n?.type!=='decision') return '';
  const out=graph.edges.filter(e=>e.from===from);
  if (!out.length) return 'Ja';
  if (out.length===1) return /^(nein|false|n|no|falsch)$/i.test(out[0].label)?'Ja':'Nein';
  return '';
}

function placeMode(type) {
  placing=placing===type ? null : type;
  connecting=selection.pap=null;
  contextRefresh('pap');
  if(placing) editor.pap.viewport.focus({preventScroll:true});
}

function revealBlock(id) {
  const panel=editor.pap;
  panel.node.querySelector('[data-node="'+id+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function splitEdge(id,type) {
  const g=currentGraph();
  if(!owns(symbols,type))return;
  const e=g.edges.find(e=>e.id===id);
  if(!e || e.from===e.to || g.nodes.some(n=>n.type==='comment' && [e.from,e.to].includes(n.id))) {
    notice('Wähle einen Pfeil zwischen zwei Ablaufblöcken.',true);
    return;
  }
  if(g.nodes.length+(type==='loopStart'?2:1)>2000){notice('Zu viele Blöcke im Diagramm.',true);return;}
  checkpoint('pap');
  const n=insertOnEdge(g,id,type);
  placing=connecting=null;
  selection.pap={kind:'node',id:n.id};
  refresh('pap');
  $('.pap-node.is-selected',editor.pap.svg)?.classList.add('new-block');
  revealBlock(n.id);
}

function insertPAP(type,cell) {
  if (!owns(symbols,type) || !cell) return;
  const graph=currentGraph();
  if (graph.nodes.length >= 2000) { notice('Für dieses Diagramm sind keine weiteren Blöcke möglich.',true);return; }
  if (occupied(graph,cell)) { notice('Dieses Feld ist belegt.');return; }
  checkpoint('pap');
  const n=pNode(type,cell.x,cell.y);
  n.pinned=true;
  graph.nodes.push(n);
  if(type==='loopStart') {
    const tail=pNode('loopEnd',n.x,n.y+2*ROW);
    while(occupied(graph,tail)) tail.y+=ROW;
    n.associate=tail.id;
    tail.associate=n.id;
    graph.nodes.push(tail);
  }
  placing=connecting=null;
  selection.pap={kind:'node',id:n.id};
  refresh('pap');
  $('.pap-node.is-selected',editor.pap.svg)?.classList.add('new-block');
  revealBlock(n.id);
}

function beginConnection(from,edge=null,side=null) {
  placing=null;
  connecting={from,edge,side:side||currentGraph().edges.find(e=>e.id===edge)?.fromSide};
  contextRefresh('pap');
}

function cancelConnection() {
  if (!connecting) return;
  connecting=null;
  contextRefresh('pap');
}
function finishConnection(to,toSide) {
  const graph=currentGraph();
  const {from,edge}=connecting;
  if (to===from) { notice('Wähle einen anderen Block als Ziel.',true);return; }
  if (graph.nodes.find(n=>n.id===to)?.type==='start') { notice('Start kann nur Ausgangspunkt sein.');return; }
  if (graph.nodes.find(n=>n.id===to)?.type==='title') { notice('Wähle einen Block statt des Diagrammtitels.',true);return; }
  if (graph.edges.some(e=>e.from===from && e.to===to && e.id!==edge)) {
    notice('Zwischen diesen Blöcken gibt es schon einen Pfeil.',true);
    return;
  }
  checkpoint('pap');
  let chosen=graph.edges.find(e=>e.id===edge);
  if (chosen) chosen.to=to;
  else {
    chosen=link(from,to,nextLabel(graph,from));
    graph.edges.push(chosen);
  }
  chosen.fromSide=connecting.side;
  chosen.toSide=toSide;
  selection.pap={kind:'edge',id:chosen.id};
  connecting=null;
  refresh('pap');
}

function offerDelete(remove) {
  const buttonRemove=button('Löschen','trash',()=>{
    dialog.close();
    remove();
  },{compact:true,extra:'danger'});
  buttonRemove.id='dialog-delete';
  $('.dialog-actions').prepend(buttonRemove);
}

function editPAP() {
  const sel=selection.pap;
  if (!sel) return;
  const g=currentGraph();
  if (sel.kind==='edge') {
    const e=g.edges.find(e=>e.id===sel.id);
    if (!e) return;
    const field=formField('Beschriftung',e.label,{placeholder:'z. B. Ja oder Nein',max:100});
    showDialog('Pfeil beschriften',[field.host],()=>{
      checkpoint('pap');
      e.label=field.input.value.trim();
      refresh('pap',e.id);
    });
    offerDelete(deletePAP);
    return;
  }
  const n=g.nodes.find(n=>n.id===sel.id);
  if (!n) return;
  if(n.type==='loopStart' || n.type==='loopEnd') {
    const pair=g.nodes.find(p=>p.id===n.associate);
    const head=n.type==='loopStart'?n:pair,tail=n.type==='loopEnd'?n:pair;
    if(head && tail) {
      const counter=head.nsdType==='for'||/\s(bis|to)\s/i.test(head.text);
      const current=head.text ? (counter?'for':'while') : (tail.text?'repeat':'forever');
      const position=selectField('Schleifenart',[
        ['while','Kopfgesteuert · Solange'],['repeat','Fußgesteuert · Wiederholen bis'],
        ['for','Zählschleife · Für'],['forever','Endlosschleife']
      ],current);
      const field=formField('Bedingung',head.text||tail.text,{rows:2,max:3000});
      function adjust() {
        const type=position.input.value;
        field.host.hidden=type==='forever';
        field.input.required=!field.host.hidden;
        $('span',field.host).textContent=type==='for'?'Zählvorschrift':type==='repeat'?'Abbrechen, sobald …':'Wiederholen, solange …';
        field.input.placeholder=STRUCT[type][1];
      }
      position.input.addEventListener('change',adjust);
      adjust();
      showDialog('Schleife bearbeiten',[position.host,field.host],()=>{
        checkpoint('pap');
        const type=position.input.value;
        head.nsdType=type;
        head.text=['while','for'].includes(type)?field.input.value.trim():'';
        tail.text=type==='repeat'?field.input.value.trim():'';
        refresh('pap',n.id);
      });
      offerDelete(deletePAP);
      return;
    }
  }
  const field=formField('Text',n.type==='title'?g.name:n.text,{rows:n.type==='comment'?5:3,max:3000});
  showDialog(PAP[n.type][0]+' bearbeiten',[field.host],()=>{
    checkpoint('pap');
    n.text=field.input.value.trim();
    if (n.type==='title'&&n.text) {
      g.name=n.text;
      if (state.pap.graphs.length===1) state.pap.name=n.text;
    }
    refresh('pap',n.id);
  });
  if(!['start','end'].includes(n.type))offerDelete(deletePAP);
}

function deletePAP() {
  const g=currentGraph(),sel=selection.pap;
  if (!sel) return;
  if (sel.kind==='edge') {
    if (!g.edges.some(e=>e.id===sel.id)) return;
    checkpoint('pap');
    g.edges=g.edges.filter(e=>e.id!==sel.id);
  } else {
    const node=g.nodes.find(n=>n.id===sel.id);
    if (!node || (['start','end'].includes(node.type) && g.nodes.filter(n=>n.type===node.type).length===1)) return;
    checkpoint('pap');
    function deleteNode(n) {
      if (!n) return;
      g.nodes=g.nodes.filter(v=>v.id!==n.id);
      g.edges=g.edges.filter(e=>e.from!==n.id&&e.to!==n.id);
    }
    deleteNode(node);
    if (['loopStart','loopEnd'].includes(node.type)) deleteNode(g.nodes.find(n=>n.id===node.associate));
  }
  connecting=null;
  selection.pap=null;
  refresh('pap');
}

function insertNSD(type) {
  const sel=selection.nsd;
  if (!owns(STRUCT,type)) return;
  let list=state.nsd.nodes,position=list.length;
  if (sel?.kind==='lane'&&sel.parent) {
    const owner=findBlock(list,sel.parent);
    if (owner?.node.branches[sel.index]) {
      list=owner.node.branches[sel.index].nodes;
      position=list.length;
    }
  } else if (sel?.kind==='block'&&sel.id!=='@root') {
    const p=findBlock(list,sel.id);
    if (p) {list=p.list;position=p.index+1;}
  }
  const n=sNode(type);
  checkpoint('nsd');
  list.splice(position,0,n);
  selection.nsd={kind:'block',id:n.id};
  refresh('nsd');
  $('.nsd-block.is-selected',editor.nsd.svg)?.scrollIntoView({block:'nearest',inline:'nearest'});
}

function editNSD() {
  if (selection.nsd?.id==='@root') {editNSDRoot();return;}
  const n=selection.nsd?.id?findBlock(state.nsd.nodes,selection.nsd.id)?.node:null;
  if (!n) return;
  const txt=formField(n.type==='alternative'||n.type==='while'||n.type==='repeat'?'Bedingung':'Text',n.text,
    {rows:3,max:4000});
  const comment=formField('Kommentar',n.comment,{rows:2,max:2000});
  const paint=colorField(n.color);
  const disabled=formField('Deaktiviert','',{checkbox:true});
  disabled.input.checked=n.disabled;
  const fields=[...(['forever','parallel'].includes(n.type)?[]:[txt.host]),comment.host,paint.host,disabled.host];
  let branchEditor;
  if (n.type==='case'||n.type==='parallel') { branchEditor=branchFields(n);fields.push(branchEditor.host); }
  showDialog(STRUCT[n.type][0]+' bearbeiten',fields,()=>{
    checkpoint('nsd');
    n.text=txt.input.value;
    n.comment=comment.input.value;
    n.color=paint.input.value;
    n.disabled=disabled.input.checked;
    if (branchEditor) n.branches=branchEditor.get();
    refresh('nsd',n.id);
  });
  offerDelete(deleteNSD);
}

function editNSDRoot() {
  const n=state.nsd;
  const title=formField('Name',n.name,{max:150,required:true});
  const comment=formField('Kommentar',n.comment,{rows:3,max:2000});
  const paint=colorField(n.color);
  const type=selectField('Diagrammtyp',[['program','Programm'],['sub','Unterprogramm'],['includable','Include']],n.rootType);
  showDialog('Diagrammkopf bearbeiten',[title.host,type.host,comment.host,paint.host],()=>{
    checkpoint('nsd');
    n.name=title.input.value.trim()||'Programm';
    n.comment=comment.input.value;
    n.color=paint.input.value;
    n.rootType=type.input.value;
    refresh('nsd','@root');
  });
}

function chooseLane(n) {
  if (n.branches.length===1) {
    selection.nsd={kind:'lane',parent:n.id,index:0};
    contextRefresh('nsd');
  } else {
    const field=selectField('Zweig',n.branches.map((b,i)=>[String(i),b.label==='%'?'Ohne Sonst':b.label]),'0');
    showDialog('Einfügeposition wählen',[field.host],()=>{
      selection.nsd={kind:'lane',parent:n.id,index:Number(field.input.value)};
      contextRefresh('nsd');
    },'Auswählen');
  }
}

function moveNSD(by) {
  const p=findBlock(state.nsd.nodes,selection.nsd?.id);
  if (!p || p.index+by<0 || p.index+by>=p.list.length) return;
  checkpoint('nsd');
  p.list.splice(p.index,1);
  p.list.splice(p.index+by,0,p.node);
  refresh('nsd');
}

function deleteNSD() {
  const p=findBlock(state.nsd.nodes,selection.nsd?.id);
  if (!p) return;
  if (p.node.branches.some(b=>b.nodes.length) && !window.confirm('Diesen Baustein einschließlich seiner verschachtelten Blöcke löschen?')) return;
  checkpoint('nsd');
  p.list.splice(p.index,1);
  selection.nsd=p.parent?{kind:'lane',parent:p.parent.id,index:p.lane}:null;
  refresh('nsd');
}

function formField(label,value,opts={}) {
  const box=html('label',{class:'form-field'+(opts.checkbox?' checkbox':'')});
  const input=html(opts.rows?'textarea':'input',{
    type:opts.rows?null:opts.checkbox?'checkbox':'text',rows:opts.rows,
    maxlength:opts.max,placeholder:opts.placeholder,required:opts.required?'':null,spellcheck:'false'
  });
  input.value=value??'';
  const span=html('span',{},label);
  box.append(...(opts.checkbox?[input,span]:[span,input]));
  return {host:box,input};
}
function selectField(label,values,selected) {
  const box=html('label',{class:'form-field'});
  const input=html('select');
  for(const [value,name] of values) input.append(choice(value,name));
  input.value=selected;
  if (!input.value && input.options.length) input.selectedIndex=0;
  box.append(html('span',{},label),input);
  return {host:box,input};
}
function colorField(value) {
  const host=html('div',{class:'form-field'});
  host.append(html('span',{},'Farbe'));
  const row=html('div',{class:'swatches'});
  const input=html('input',{type:'color',value:colorValue(value),title:'Eigene Farbe', 'aria-label':'Eigene Farbe'});
  const chips=COLORS.map(([word,hex])=>{
    const button=html('button',{type:'button',class:'swatch',title:word,'aria-label':word});
    button.style.setProperty('--chip',hex);
    button.addEventListener('click',()=>{input.value=hex;synchronize();});
    return [button,hex];
  });
  function synchronize() {for(const [btn,hex] of chips) btn.setAttribute('aria-pressed',String(hex===input.value));}
  row.append(...chips.map(([b])=>b),input);
  input.addEventListener('input',synchronize);
  synchronize();
  host.append(row);
  return {host,input};
}
function branchFields(node) {
  const host=html('div',{class:'branch-table','aria-label':'Zweige'});
  const branches=node.branches.map(b=>({...b}));
  const dynamic=[];
  const isCase=node.type==='case';
  function paint() {
    host.replaceChildren();
    dynamic.length=0;
    branches.forEach((b,i)=>{
      const row=html('div',{class:'branch-row'});
      const field=formField(i===branches.length-1&&isCase?'Letzter Zweig (Sonst mit % ausblenden)':'Zweig '+(i+1),b.label,{max:90,required:true});
      field.input.addEventListener('input',()=>{b.label=field.input.value;});
      dynamic.push(field.input);
      row.append(field.host);
      const del=button('Zweig '+(i+1)+' löschen','trash',()=>{
        if (b.nodes.length && !window.confirm('Diesen Zweig einschließlich seiner Bausteine löschen?')) return;
        branches.splice(i,1);
        paint();
      },{compact:true,extra:'danger'});
      del.disabled=branches.length<=2;
      row.append(del);
      host.append(row);
    });
    const plus=button('Zweig hinzufügen','plus',()=>{
      const i=isCase?branches.length-1:branches.length;
      branches.splice(i,0,{label:isCase?String(i+1):'Zweig '+(i+1),nodes:[]});
      paint();
      dynamic[i]?.focus();
    });
    plus.disabled=branches.length>=12;
    const tools=html('div',{class:'branch-controls'});
    tools.append(plus); host.append(tools);
  }
  paint();
  return {host,get:()=>branches.map((b,i)=>({...b,label:b.label.trim()||(isCase?String(i+1):'Zweig '+(i+1))}))};
}

const dialog=$('#edit-dialog');
let submitDialog=null;
dialog.setAttribute('aria-labelledby','dialog-title');
function showDialog(title,fields,onSave,verb='Übernehmen') {
  $('#dialog-delete')?.remove();
  $('#dialog-submit').hidden=!onSave;
  $('#dialog-cancel').textContent=onSave?'Abbrechen':'Schließen';
  if (dialog.open) dialog.close();
  $('#dialog-title').textContent=title;
  $('#dialog-body').replaceChildren(...fields);
  $('#dialog-submit').textContent=verb;
  submitDialog=onSave;
  dialog.showModal();
  const focus=$('input:not([type="checkbox"]),textarea,select',dialog);
  if (focus?.matches('input[type="text"],textarea')) focus.select();
  else (focus??$('#dialog-body button'))?.focus();
}
$('#edit-form').addEventListener('submit',e=>{
  e.preventDefault();
  const action=submitDialog;
  dialog.close();
  action?.();
});
$('#dialog-cancel').addEventListener('click',()=>dialog.close());
$('#dialog-close').addEventListener('click',()=>dialog.close());

let runResult=null;
let rerunTimer=0;
function runSource() {
  const preferred=state.trace.runner?.source;
  if(owns(sources,preferred))return preferred;
  const has={pap:currentGraph().nodes.some(n=>!['start','end','comment','title'].includes(n.type)),
    nsd:state.nsd.nodes.length>0,manual:!!state.code.manual.trim(),table:state.trace.rows.some(r=>r.cells.step)};
  return [state.code.last,'pap','nsd','manual','table'].find(k=>has[k])||'pap';
}
function runProgram(source,values) {
  const data=source==='pap'?currentGraph():source==='nsd'?state.nsd:
    source==='manual'?state.code.manual:state.trace.rows.map(r=>r.cells.step||'').join('\n');
  if(source==='table' && state.trace.rows.some(r=>r.source)) {
    throw Error('Wähle das Diagramm als Quelle. Synchronisierte Zeilen enthalten auch die nicht durchlaufenen Zweige.');
  }
  return execute(source,data,values);
}
function inputDialog(source,fields,values,error='') {
  const items=[];
  if(error)items.push(html('p',{class:'run-problem',role:'alert'},error));
  items.push(html('p',{},'Gib die benötigten Werte für '+sources[source]+' ein. Bei wiederholten Eingaben trennst du die Werte mit einem Semikolon.'));
  const saved=new Map(Object.entries(values).map(([name,value])=>[keyOf(name),value]));
  const entries=fields.map(({name,count})=>{
    const col=state.trace.columns.find(c=>keyOf(c.label)===keyOf(name));
    const prior=col && state.trace.rows.find(r=>r.cells[col.id]?.trim())?.cells[col.id];
    const label=name+(count>1?' · Wert '+count+' fehlt':'');
    const field=formField(label,saved.get(keyOf(name))??prior??'',{max:3000,required:true,placeholder:'Wert eingeben'});
    field.input.dataset.argument=name;
    field.input.setAttribute('autocomplete','off');
    field.input.setAttribute('autocapitalize','none');
    items.push(field.host);
    return [name,field.input];
  });
  showDialog('Testwerte eingeben',items,()=>{
    const args=Object.fromEntries(entries.map(([name,el])=>[name,el.value]));
    startRun(source,args,fields);
  },'Ausführen');
  const el=entries.find(([,input])=>!input.value.trim())?.[1]||entries.at(-1)?.[1];
  if(el) {
    el.focus();
    if(fields.some(f=>f.count>1))el.setSelectionRange(el.value.length,el.value.length);
    else el.select();
  }
}
function startRun(source=runSource(),values=null,fields=[]) {
  const t=state.trace;
  const previous=t.runner?.source===source ? t.runner.inputs||{} : {};
  try {
    const data=runProgram(source,values||{});
    if(data.needed) {
      const byName=new Map(fields.map(f=>[keyOf(f.name),f]));
      for(const field of data.needed)byName.set(keyOf(field.name),field);
      inputDialog(source,[...byName.values()],values||previous);
      return;
    }
    t.runner={source,inputs:values||{},show:true};
    renderTrace(data);
    editor.trace.wrap.scrollTo(0,0);
    queueSave();
  } catch(error) {
    if(fields.length)inputDialog(source,fields,values,error.message);
    else showDialog('Testlauf angehalten',[html('p',{class:'run-problem',role:'alert'},error.message)],null);
  }
}
function createRunBar(panel) {
  const bar=html('div',{class:'run-bar'});
  const pick=html('select',{id:'trace-source','aria-label':'Quelle für den Testlauf'});
  for(const [key,name] of Object.entries(sources))pick.append(choice(key,name));
  pick.addEventListener('change',()=>{
    state.trace.runner={source:pick.value,show:false};
    renderTrace();
    queueSave();
  });
  const start=button('Ausführen','play',()=>startRun(),{extra:'primary'});
  start.id='run-trace';
  const modes=html('div',{class:'run-modes',role:'group','aria-label':'Tabellenansicht'});
  const mode=show=>button(show?'Testlauf':'Manuell',null,()=>{
    if(!state.trace.runner?.inputs){if(show)startRun();return;}
    state.trace.runner.show=show;
    renderTrace();
    queueSave();
  });
  modes.append(mode(false),mode(true));
  const resultInfo=html('div',{class:'run-summary',role:'status'});
  const hint=html('div',{class:'run-hint',role:'status'});
  bar.append(start,pick,modes,resultInfo,hint);
  Object.assign(panel,{pick,modes,resultInfo,hint});
  return bar;
}

function renderRun(panel,result) {
  const info=panel.resultInfo;
  info.replaceChildren();
  info.classList.toggle('has-error',!!result.error);
  if(result.error) {
    info.textContent='Testlauf angehalten';
    const warning=html('div',{class:'run-error',role:'alert'});
    warning.append(icon('info'),html('p',{},result.error));
    panel.wrap.replaceChildren(warning);
    return;
  }
  const last=result.rows.map(r=>r.cells.output).filter(Boolean).at(-1);
  info.append(html('span',{},result.rows.length+(result.rows.length===1?' Schritt':' Schritte')));
  if(last)info.append(html('strong',{title:last},'Ausgabe '+last));
  else if(result.finalValue) {
    const {name,value}=result.finalValue;
    const label=name+' = '+(value||'""');
    info.append(html('strong',{title:label},label));
  }
  const inferred=result.implicitExit || (state.trace.runner.source==='nsd' && state.sync.enabled &&
    state.sync.draft==='implicit' && preparePAP(currentGraph()).implicitExit);
  if(inferred) {
    panel.hint.hidden=false;
    panel.hint.textContent='Bei „'+inferred.condition+'“ fehlt der '+inferred.label+'-Pfeil. Der Testlauf endet hier bei „'+inferred.label+'“.';
  }
  const table=html('table',{class:'trace-table run-table'});
  table.append(html('caption',{class:'sr-only'},'Berechneter Schreibtischtest mit den Werten nach jedem Schritt.'));
  const cols=traceColumns(result);
  const header=html('thead'),titles=html('tr');
  titles.append(html('th',{scope:'col'},'#'));
  for(const c of cols) {
    const th=html('th',{scope:'col',class:c.id});
    const label=html('span',{class:'trace-label'});
    label.append(icon(({step:'align',output:'exit',note:'check'})[c.id]||'variable'),html('span',{},c.label));
    th.append(label);titles.append(th);
  }
  header.append(titles);
  table.append(header);
  const body=html('tbody');
  result.rows.forEach(({cells},i)=>{
    const row=html('tr',{'data-run-step':i+1});
    row.append(html('td',{},i+1));
    for(const c of cols) {
      const val=cells[c.id]??'';
      const cell=html('td',{'data-value':c.id,class:c.id},val);
      if((c.id.startsWith('v') || c.id==='rem') && cells[c.id]!==result.rows[i-1]?.cells[c.id])cell.classList.add('changed');
      if(c.id==='note' && ['Ja','Nein'].includes(val))cell.classList.add(val==='Ja'?'yes':'no');
      row.append(cell);
    }
    body.append(row);
  });
  table.append(body);
  const wrap=panel.wrap;
  const {scrollLeft,scrollTop}=wrap;
  wrap.replaceChildren(table);
  wrap.scrollLeft=scrollLeft;wrap.scrollTop=scrollTop;
}

function createTrace(panel) {
  const work=html('div',{class:'trace-work'});
  const controls=html('div',{class:'trace-tools'});
  const wrap=html('div',{class:'trace-wrap'});
  controls.append(button('Schritt hinzufügen','plus',addTraceRow,{extra:'add-step'}),
    button('Variable hinzufügen','variable',addVariable),
    button('Aus Pseudocode','code',takeVariables,{title:'Variablen aus dem aktuellen Pseudocode übernehmen'}),
    button('Beispiel laden','example',()=>newDocument('trace',true),{extra:'example-button'}));
  panel.controls=controls;
  work.append(createRunBar(panel),controls,wrap);
  panel.node.append(work);
  panel.wrap=wrap;
}

function trackEdit(input,tool,change) {
  let logged=false;
  input.addEventListener('focus',()=>{logged=false;});
  input.addEventListener('input',()=>{
    if(!logged){checkpoint(tool);logged=true;}
    change(input.value);
    queueSave();
  });
}

function renderTrace(computed) {
  const panel=editor.trace,runner=state.trace.runner;
  const show=!!runner?.show;
  panel.pick.value=runSource();
  panel.controls.hidden=show;
  panel.modes.hidden=!runner?.inputs;
  panel.modes.children[0].setAttribute('aria-pressed',String(!show));
  panel.modes.children[1].setAttribute('aria-pressed',String(show));
  panel.resultInfo.hidden=!show;
  panel.hint.hidden=true;
  panel.node.classList.toggle('show-run',show);
  runResult=null;
  if(show) {
    try {
      const result=computed||runProgram(runner.source,runner.inputs);
      if(result.needed)throw Error('Neue Eingabe nötig für '+result.needed.map(f=>f.name).join(', ')+'. Klicke auf „Ausführen“.');
      runResult={...result,computed:true};
    } catch(error){runResult={error:error.message};}
    renderRun(panel,runResult);
    return;
  }
  const table=html('table',{class:'trace-table'});
  const trace=state.trace,columns=traceColumns(trace);
  table.append(html('caption',{class:'sr-only'},'Trag für jeden Schritt die Anweisung, die Variablenwerte und die Ausgabe ein.'));
  const head=html('thead');
  const keysRow=html('tr');
  keysRow.append(html('th',{scope:'col'},'#'));
  for(const col of columns) {
    const variable=trace.columns.find(v=>v.id===col.id);
    const cell=html('th',{scope:'col',class:variable?'vcol':col.id});
    if(variable) {
      const field=html('div',{class:'var-head'});
      const input=html('input',{type:'text',value:variable.label,'aria-label':'Variablenname',maxlength:32,spellcheck:'false'});
      trackEdit(input,'trace',v=>{
        if(variable.auto) (trace.hiddenVariables??=[]).push(variable.label);
        variable.auto=false;
        variable.label=v;
      });
      input.addEventListener('blur',()=>{
        if (!variable.label.trim()) {variable.label='x';input.value='x';queueSave();}
        else if(variable.label!==variable.label.trim()) {variable.label=variable.label.trim();input.value=variable.label;queueSave();}
      });
      field.append(icon('variable'),input,button('Variable löschen','close',()=>{
        if(trace.rows.some(r=>r.cells[variable.id]?.trim()) &&
            !window.confirm('Die Variable und ihre eingetragenen Werte löschen?')) return;
        checkpoint('trace');
        if(state.sync.enabled)(trace.hiddenVariables??=[]).push(variable.label);
        trace.columns=trace.columns.filter(item=>item.id!==variable.id);
        trace.rows.forEach(row=>{delete row.cells[variable.id];});
        refresh('trace');
      },{compact:true,extra:'danger',title:'Variable '+variable.label+' löschen'}));
      cell.append(field);
    } else {
      const colHead=html('span',{class:'trace-label'});
      colHead.append(icon({step:'align',output:'exit',note:'note'}[col.id]),html('span',{},col.label));
      cell.append(colHead);
    }
    keysRow.append(cell);
  }
  const actionHead=html('th',{scope:'col'});
  actionHead.append(html('span',{class:'sr-only'},'Zeilenaktionen'));
  keysRow.append(actionHead);
  head.append(keysRow);table.append(head);
  const body=html('tbody');
  for(const [index,row] of trace.rows.entries()) {
    const tr=html('tr',{'data-row':row.id});
    tr.append(html('td',{},index+1));
    for(const col of columns) {
      const cell=html('td',{class:col.id==='step'?'step':''});
      const field=html('textarea',{rows:1,cols:1,'aria-label':(col.label||'Variable')+', Schritt '+(index+1),
        'data-cell':col.id,spellcheck:'false',maxlength:2000});
      field.value=row.cells[col.id]??'';
      if(index===0 && col.id==='step') field.placeholder='Anweisung …';
      if(row.path && col.id==='step') cell.append(html('div',{class:'step-path',title:row.path},row.path));
      trackEdit(field,'trace',value=>{
        row.cells[col.id]=value;
        if(row.source && col.id==='step')row.custom=true;
      });
      field.addEventListener('keydown',e=>{
        if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();addTraceRow();}
      });
      cell.append(field);tr.append(cell);
    }
    const last=html('td');
    last.append(button('Schritt '+(index+1)+' löschen','trash',()=>{
      checkpoint('trace');
      if(row.source)(trace.hiddenSteps??=[]).push(row.source);
      trace.rows=trace.rows.filter(r=>r.id!==row.id);
      if(!trace.rows.length) trace.rows.push({id:uid(),cells:{}});
      refresh('trace');
    },{compact:true,extra:'danger'}));
    tr.append(last);body.append(tr);
  }
  table.append(body);
  const wrap=editor.trace.wrap;
  const [left,top]=[wrap.scrollLeft,wrap.scrollTop];
  const next=button('Weiterer Schritt','plus',addTraceRow,{extra:'next-step'});
  wrap.replaceChildren(table,next);
  wrap.scrollLeft=left;wrap.scrollTop=top;
}

function addTraceRow() {
  if(state.trace.rows.length>=375){notice('Diese Tabelle hat bereits 375 Schritte.',true);return;}
  checkpoint('trace');
  const row={id:uid(),cells:{},manual:true};
  state.trace.rows.push(row);
  refresh('trace');
  $('[data-row="'+row.id+'"] [data-cell="step"]',editor.trace.wrap)?.focus();
}
function addVariable() {
  if(state.trace.columns.length>=24){notice('Diese Tabelle hat bereits 24 Variablen.',true);return;}
  const field=formField('Variablenname','',{max:32,placeholder:'z. B. zahl oder summe',required:true});
  showDialog('Variable hinzufügen',[field.host],()=>{
    const label=field.input.value.trim();
    if(!label) return;
    if(state.trace.columns.some(c=>keyOf(c.label)===keyOf(label))){notice('Diese Variable ist schon in der Tabelle.',true);return;}
    checkpoint('trace');
    state.trace.columns.push({id:uid(),label});
    refresh('trace');
  },'Hinzufügen');
}
function takeVariables() {
  const existing=new Set(state.trace.columns.map(c=>keyOf(c.label)));
  const names=candidateVariables(pseudocode()).filter(n=>!existing.has(keyOf(n))).slice(0,24-state.trace.columns.length);
  if(!names.length){notice('Keine neuen Variablen im Pseudocode gefunden.');return;}
  checkpoint('trace');
  state.trace.columns.push(...names.map(label=>({id:uid(),label})));
  refresh('trace');
  notice(names.length+' '+(names.length===1?'Variable übernommen':'Variablen übernommen'));
}

const pythonMode=()=>state.code.source==='python';
const convertButton=$('#convert-nsd');
const codeNotice=$('#code-notice');
function hasDrawing() {
  const g=currentGraph();
  return g.edges.length || g.nodes.some(n=>!['start','end'].includes(n.type));
}
function effectiveSource() {
  const {source,last,python,manual}=state.code;
  const choice=pythonMode()?python:source;
  if(choice!=='auto')return choice;
  if(pythonMode() && manual.trim() && !(last==='pap'?hasDrawing():state.nsd.nodes.length))return 'manual';
  return last;
}
function visibleCode() {
  if(pythonMode())return lastRenderedCode;
  return pseudocode();
}
function pseudocode() {
  switch(effectiveSource()){
    case 'manual':return state.code.manual;
    case 'nsd':return structPseudocode(state.nsd);
    default:return state.sync.enabled && (!state.sync.draft || state.sync.draft==='implicit') && state.nsd.nodes.length ?
      structPseudocode(state.nsd) : papPseudocode(currentGraph());
  }
}
function syntaxLine(line,python=false) {
  const code=html('code');
  const pattern=python?/#.*|"(?:[^"\\]|\\.)*"|\b(?:if|elif|else|while|for|in|range|break|continue|def|return|pass|import|from|as|with|try|except|finally|raise|True|False|None|not|or|and|global|nonlocal|print|input|float|int|str|len)\b|\b\d+(?:\.\d+)?\b/g:/\/\/.*|"(?:[^"\\]|\\.)*"|„[^“]*“|'(?:[^'\\]|\\.)*'|\b(?:EINGABE|AUSGABE|INITIALISIEREN|INITIALISIERE|SETZE|IF|ELSE|FOR|THEN|WHILE|UNTIL|REPEAT|END|WENN|DANN|SONST|NICHT|ENDE|SOLANGE|SCHLEIFE|WIEDERHOLE|FÜR|BIS|FALL|IST|IMMER|MOD|PARALLEL|VERSUCH|FEHLER|AUFRUF|SPRINGE|BEI|ZU|PRÜFE|RETURN|EXIT|INPUT|OUTPUT)\b|\b\d+(?:[.,]\d+)?\b|←/gi;
  let from=0, match;
  while ((match=pattern.exec(line))) {
    code.append(document.createTextNode(line.slice(from,match.index)));
    const term=match[0], kind=term.startsWith('//') || term.startsWith('#')?'comment':/^["'„]/.test(term)?'string':/^\d/.test(term)?'num':'key';
    code.append(html('span',{class:'syntax-'+kind},term));
    from=pattern.lastIndex;
  }
  code.append(document.createTextNode(line.slice(from)||(!line?' ':'')));
  return code;
}
const gutter=$('#line-numbers');
const highlight=$('#highlight');
const symbolsBar=$('#code-symbols');
const cursor=$('#cursor-position');
let lastManual=null;

function syncCodeScroll() {
  gutter.style.transform='translateY('+(-manual.scrollTop)+'px)';
  highlight.style.transform='translate('+(-manual.scrollLeft)+'px,'+(-manual.scrollTop)+'px)';
}
function updateCursor() {
  if(state.code.source!=='manual') return;
  const before=manual.value.slice(0,manual.selectionDirection==='backward' ? manual.selectionStart : manual.selectionEnd);
  const line=before.split('\n').length;
  const column=before.length-before.lastIndexOf('\n');
  cursor.textContent='Z. '+line+'   Sp. '+column;
}
function paintManual() {
  const value=manual.value;
  convertButton.disabled=!value.trim();
  if (lastManual!==value) {
    lastManual=value;
    const lines=value.split('\n');
    gutter.textContent=lines.map((_,i)=>i+1).join('\n');
    $('#manual-editor').style.setProperty('--digits',Math.max(2,String(lines.length).length));
    // Keep the native field fully legible even for very large pasted documents.
    const styled=value.length>0 && value.length<=60000 && lines.length<=1800;
    highlight.hidden=!styled;
    if(styled) {
      const fragment=document.createDocumentFragment();
      for(const row of lines) fragment.append(syntaxLine(row),'\n');
      highlight.replaceChildren(fragment);
    } else highlight.replaceChildren();
    $('#code-caption').textContent=lines.length+(lines.length===1?' Zeile':' Zeilen');
  }
  syncCodeScroll();
  updateCursor();
}

function renderCode() {
  const python=pythonMode(),source=effectiveSource(),writing=state.code.source==='manual';
  const dock=$('.code-dock'),list=$('#code-lines');
  const codeSource=source==='pap'?currentGraph():source==='nsd'?state.nsd:state.code.manual;
  const manualOption=$('option[value="manual"]',sourcePicker);
  manualOption.hidden=manualOption.disabled=!python;
  sourcePicker.value=python?state.code.python:state.code.preview;
  $('#mode-manual').setAttribute('aria-pressed',String(writing));
  $('#mode-preview').setAttribute('aria-pressed',String(!writing&&!python));
  $('#mode-python').setAttribute('aria-pressed',String(python));
  dock.classList.toggle('is-preview',!writing);
  dock.classList.toggle('is-python',python);
  $('#code-title').textContent=python?'Python':'Pseudocode';
  const copy=$('#copy-code'),title=python?'Python-Code kopieren':'Pseudocode kopieren';
  copy.title=title;
  copy.setAttribute('aria-label',title);
  $('span',copy).hidden=!python;
  convertButton.hidden=!writing;
  $('.code-source').hidden=writing;
  symbolsBar.hidden=!writing;
  $('#manual-editor').hidden=!writing;
  codeNotice.hidden=true;
  list.hidden=writing;
  const expand=$('#expand-code');
  expand.title=(python?'Python':'Pseudocode')+($('#work-area').classList.contains('wide-code')?' verkleinern':' vergrößern');
  expand.setAttribute('aria-label',expand.title);
  if(writing) {
    if(manual.value!==state.code.manual)manual.value=state.code.manual;
    paintManual();
    copy.disabled=!manual.value.trim();
    return;
  }
  let text='',message='',error=false;
  if(python) {
    try {
      // A linked PAP may depict the same loop using several diamonds. Keep
      // the original block structure, comments and names when switching tabs.
      const linked=source!=='manual' && state.sync.enabled && state.nsd.nodes.length &&
        (!state.sync.draft || state.sync.draft==='implicit');
      const result=linked?pythonCode('nsd',state.nsd):pythonCode(source,codeSource);
      if(linked && state.sync.draft==='implicit')result.notes.unshift('Der offene Schleifenausgang führt zum freien Ende.');
      text=result.text;
      message=result.notes.join(' ');
      if(!text)message=source==='manual'?'Schreibe zuerst unter „Manuell“ deinen Pseudocode.':
        'Füge Bausteine hinzu oder öffne eine Datei, um den Python-Code zu sehen.';
    } catch(err) {
      message=err.message;
      error=true;
    }
  } else text=pseudocode();
  codeNotice.hidden=!message;
  codeNotice.textContent=message;
  codeNotice.classList.toggle('error',error);
  list.hidden=!text;
  list.setAttribute('aria-label',python?'Generierter Python-Code':'Generierter Pseudocode');
  if(text!==lastRenderedCode || list.dataset.language!==(python?'python':'pseudo')) {
    const frag=document.createDocumentFragment();
    for(const line of text.split('\n')) {
      const row=html('li');row.append(syntaxLine(line,python));frag.append(row);
    }
    list.replaceChildren(frag);
    list.dataset.language=python?'python':'pseudo';
    lastRenderedCode=text;
  }
  $('#code-caption').textContent='Aus '+(TOOLS[source]||'Pseudocode');
  cursor.textContent=python?'Python 3':'Nur Lesen';
  copy.disabled=!text.trim();
}

function pickSource(source) {
  state.code.source=source;
  state.code.explicitSource=true;
  if(!['manual','python'].includes(source))state.code.preview=source;
  lastManual=null;
  renderCode();
  renderExport();
  if(source==='manual')manual.focus();
  queueSave();
}
sourcePicker.addEventListener('change',()=>{
  if(pythonMode()) {
    state.code.python=sourcePicker.value;
    renderCode();queueSave();
  } else pickSource(sourcePicker.value);
});
$('#mode-manual').addEventListener('click',()=>pickSource('manual'));
$('#mode-preview').addEventListener('click',()=>pickSource(state.code.preview));
$('#mode-python').addEventListener('click',()=>pickSource('python'));

convertButton.addEventListener('click',()=>{
  let file;
  try {
    file=parsePseudocode(manual.value);
    if(!file.nodes.length)throw Error('Schreibe zuerst eine Anweisung, z. B. „Eingabe von x“.');
  } catch(error) {
    showDialog('Pseudocode prüfen',[html('p',{class:'run-problem'},error.message)]);
    return;
  }
  const linked=state.sync.enabled;
  const apply=()=>{
    // Prepare the linked documents off-screen. A failed conversion is atomic.
    const updated={...state,nsd:file};
    if(linked) {
      updated.pap=clone(state.pap);
      updated.trace=clone(state.trace);
      updated.sync=clone(state.sync);
      try {synchronize(updated,'nsd',true);}
      catch(error){notice('Übernahme nicht möglich. '+error.message,true);return;}
    }
    checkpoint('nsd');
    state=updated;
    resetPicking();
    state.view.nsd.fit=true;
    if(linked)state.view.pap.fit=true;
    setTab('nsd');
    renderProject();
    notice('Pseudocode in Structorizer übernommen');
  };
  if(!state.nsd.nodes.length && !(linked && hasDrawing()))return apply();
  const question=linked?'Das neue Struktogramm ersetzt den aktuellen Structorizer und den verknüpften PAP.':
    'Das neue Struktogramm ersetzt den aktuellen Structorizer. Der getrennte PAP bleibt erhalten.';
  showDialog('Pseudocode übernehmen?',[html('p',{},question+' Dein Pseudocode bleibt erhalten. Du kannst die Übernahme rückgängig machen.')],apply,'Übernehmen');
});
$('#expand-code').addEventListener('click',e=>{
  const wide=$('#work-area').classList.toggle('wide-code');
  const label=(pythonMode()?'Python':'Pseudocode')+(wide?' verkleinern':' vergrößern');
  const btn=e.currentTarget;
  btn.setAttribute('aria-pressed',String(wide));
  btn.setAttribute('aria-label',label);
  btn.title=label;
  btn.replaceChildren(icon(wide?'shrink':'expand'));
  syncCodeScroll();
});
manual.addEventListener('scroll',syncCodeScroll);
manual.addEventListener('input',()=>{
  state.code.manual=manual.value;
  editor.trace.pick.value=runSource();
  clearTimeout(rerunTimer);
  if(state.trace.runner?.show && state.trace.runner.source==='manual') {
    rerunTimer=setTimeout(()=>{if(state.trace.runner?.show)renderTrace();},220);
  }
  $('#copy-code').disabled=!manual.value.trim();
  paintManual();
  queueSave();
});
for (const event of ['keyup','click','select','focus']) manual.addEventListener(event,updateCursor);
document.addEventListener('selectionchange',()=>{if(document.activeElement===manual)updateCursor();});
for (const [symbol,word] of [['←','Zuweisung'],['≤','Kleiner gleich'],['≥','Größer gleich'],
    ['≠','Ungleich'],['∧','Und'],['∨','Oder'],['¬','Nicht']]) {
  const key=button(symbol,null,()=>{
    manual.focus();
    if (!document.execCommand?.('insertText',false,symbol)) {
      manual.setRangeText(symbol,manual.selectionStart,manual.selectionEnd,'end');
      manual.dispatchEvent(new Event('input',{bubbles:true}));
    }
  },{title:word+' einfügen'});
  key.setAttribute('aria-label',word+' einfügen');
  key.addEventListener('mousedown',e=>e.preventDefault());
  symbolsBar.append(key);
}
const settingsButton=$('#settings-button'),settingsPanel=$('#settings-panel');
let settingsOrigin;
function updateSettings() {
  const mode=state.settings.papLoops;
  for(const btn of $$('[data-loop-mode]',settingsPanel))
    btn.setAttribute('aria-pressed',String(btn.dataset.loopMode===mode));
  $('#loop-explainer').textContent=!state.sync.enabled?'Die Auswahl gilt, sobald du den Structorizer mit dem PAP verbindest.':
    state.sync.draft?'Deine offenen Verbindungen bleiben erhalten. Die Auswahl gilt für die nächste Übertragung aus dem Structorizer.':
    mode==='if'?'Der Rückpfeil zeigt die Wiederholung. Eine Raute ohne Rückpfeil bleibt im Structorizer ein Wenn/Sonst.':
    '„Solange“ prüft am Kopf. „Wiederholen bis“ prüft am Fuß, also nach dem ersten Durchlauf.';
}
function openSettings() {
  settingsOrigin=document.activeElement;
  updateSettings();
  settingsPanel.hidden=false;
  settingsButton.setAttribute('aria-expanded','true');
  $('[aria-pressed="true"]',settingsPanel).focus({preventScroll:true});
}
function closeSettings(restoreFocus=true) {
  settingsPanel.hidden=true;
  settingsButton.setAttribute('aria-expanded','false');
  if(restoreFocus)(settingsButton.offsetWidth?settingsButton:settingsOrigin)?.focus({preventScroll:true});
}
function setMode(mode) {
  const canApply=state.sync.enabled && !state.sync.draft;
  const hasLoop=nodes=>nodes.some(n=>['while','repeat','for','forever'].includes(n.type) || n.branches.some(b=>hasLoop(b.nodes)));
  const rebuild=canApply && hasLoop(state.nsd.nodes);
  if(rebuild)checkpoint('nsd');
  state.settings.papLoops=mode;
  if(rebuild) {
    state.sync.structure=null;
    resetPicking();
    refresh('nsd');
  } else state.sync.mode=mode;
  updateSettings();
  queueSave();
}
for(const [mode,label,type] of [['if','Verzweigungen (If)','decision'],['blocks','Schleifenblöcke','loopStart']]) {
  const btn=button(label,null,()=>setMode(mode));
  btn.dataset.loopMode=mode;
  btn.prepend(blockSymbol(type,true));
  btn.append(icon('check'));
  $('#loop-options').append(btn);
}
settingsButton.addEventListener('click',()=>settingsPanel.hidden?openSettings():closeSettings());
$('#settings-close').addEventListener('click',()=>closeSettings());
$('#help-button').addEventListener('click',()=>{
  closeSettings();
  const text=html('div',{class:'help-list'});
  for(const [name,info] of [
    ['PAPDesigner','Tippe auf ein Rasterfeld, um einen Baustein einzusetzen. Ein Klick auf einen Block öffnet den Text. Verbinde die Punkte am Rand mit dem Zielblock. Über das Plus auf einem Pfeil fügst du einen Zwischenschritt ein. Der Platz dafür entsteht automatisch.'],
    ['Structorizer','Tippe auf einen Block für Text, Farbe und Kommentar. Tippe auf ein freies Fach, um dort direkt einen Baustein einzufügen.'],
    ['Synchronisierung','Neue Projekte verbinden beide Diagramme und die Testschritte. Unter ⋯ kannst du die Quelle wählen oder Entwürfe trennen. Im PAP legst du Pfeile selbst an. Der Structorizer erzeugt sie beim Übertragen.'],
    ['Schleifen','Über das Zahnrad wählst du Verzweigungen oder Schleifenblöcke. Führt der Ablauf zurück zur Prüfung, entsteht eine kopfgesteuerte Schleife. Führt die Prüfung zurück zum Anfang des Rumpfs, entsteht eine fußgesteuerte Schleife. Bei mehreren Ausgängen zum selben Ziel zeigt der Structorizer „Wiederholen“ mit „Schleife verlassen“ in den betreffenden Zweigen. Beschrifte die Ausgänge jeder Raute mit Ja und Nein.'],
    ['Schreibtischtest','Wähle die Quelle und dann „Ausführen“. Gib fehlende Startwerte ein. Schreibe mehrere Eingaben für dieselbe Variable mit einem Semikolon dazwischen. Der Testlauf zeigt die durchlaufenen Schritte. Unter „Manuell“ bleiben deine Einträge erhalten.'],
    ['Anweisungen','Schreibe zum Beispiel „Eingabe von x“, „Setze Summe auf 0“, „Erhöhe Summe um x“ und „Ausgabe von Summe“. Groß- und Kleinschreibung ist bei Befehlen und Variablen egal. Auch x ← x + 1, Vergleiche, UND, ODER, MOD und Listen funktionieren. Der Testlauf endet nach spätestens 1.000 Schritten. Eigene Unterprogramme, Parallelzweige und Fehlerbehandlung werden nicht ausgeführt.'],
    ['Pseudocode und Python','Schreibe unter „Manuell“ und tippe auf „In Structorizer übernehmen“. Die Vorschau und der Python-Tab zeigen das ausgewählte Diagramm. In Python kannst du auch deinen eigenen Pseudocode als Quelle wählen und das Ergebnis kopieren oder als .py speichern.'],
    ['Dateien und Entwürfe','Öffne .pap und .nsd per „Öffnen“ oder ziehe die Datei ins Fenster. Entwürfe bleiben in diesem Browser. Sichere sie über „Exportieren“.'],
    ['Tastenkürzel','Strg oder ⌘ mit O öffnet eine Datei, mit S den Export. Z macht eine Änderung rückgängig, Umschalt + Z wiederholt sie.']
  ]) text.append(html('h3',{},name),html('p',{},info));
  showDialog('Hilfe und Tastenkürzel',[text],null);
});
$('#copy-code').addEventListener('click',async ()=>{
  const success=pythonMode()?'Python-Code kopiert':'Pseudocode kopiert';
  try {
    await navigator.clipboard.writeText(visibleCode());
    notice(success);
  } catch {
    const box=html('textarea',{class:'sr-only'});
    box.value=visibleCode();document.body.append(box);box.select();
    const copied=document.execCommand('copy');box.remove();
    notice(copied?success:'Kopieren nicht möglich. Du kannst den Code als Datei exportieren.',!copied);
  }
});

const upload=$('#diagram-file');
$('#import-button').setAttribute('aria-label','Öffnen');
$('#import-button').addEventListener('click',()=>upload.click());
upload.addEventListener('change',()=>{
  const file=upload.files[0];
  upload.value='';
  if (file) importFile(file);
});
async function importFile(file) {
  try {
    const {tool,data}=await readDiagram(file);
    checkpoint(tool);
    state[tool]=data;
    state.view[tool].fit=true;
    selection[tool]=null;
    if(tool==='pap'){state.graph=0;placing=connecting=null;editor.pap.recenter=true;}
    setTab(tool);
    refresh(tool,null,true);
    notice(data.warnings?.[0]??file.name+' geöffnet',Boolean(data.warnings?.length));
  } catch(err) {
    notice('Datei nicht geöffnet. '+(err?.message??''),true);
  }
}
document.addEventListener('dragover',e=>{
  if(e.dataTransfer?.types.includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';}
});
document.addEventListener('drop',e=>{
  const file=e.dataTransfer?.files[0];
  if(!file) return;
  e.preventDefault();
  importFile(file);
});
function drawCodeForPDF(code) {
  const wrap=svgNode('g');
  const lines=code.split('\n').flatMap(line=>line.match(/.{1,78}/gu)??['']);
  const breaks=[];
  lines.forEach((line,i)=>{
    const y=18+i*19;
    wrap.append(svgNode('text',{x:5,y,fill:'#56628b','font-family':'monospace','font-size':11},i+1));
    wrap.append(svgNode('text',{x:40,y,fill:'#1b2440','font-family':'monospace','font-size':12,
      'xml:space':'preserve'},line));
    breaks.push(y+9);
  });
  return {element:wrap,bounds:{x:0,y:0,w:596,h:lines.length*19+15},breaks};
}

function renderExport() {
  const box=$('#export-menu');
  const tool=shownTool();
  const nativeExt=tool==='pap'?'pap':tool==='nsd'?'nsd':null;
  const option=(label,glyph,suffix,action)=>button(label,glyph,()=>{
    exportsDrop.open=false;
    action();
  },{menu:true,suffix});
  const entries=[];
  if(nativeExt) entries.push(option(tool==='pap'?'PAPDesigner-Projekt':'Structorizer-Diagramm','file','.'+nativeExt,()=>{
    try {
      download(tool==='pap'?writePAP(state.pap):writeNSD(state.nsd),
        fileName(tool==='pap'?state.pap.name:state.nsd.name,nativeExt),'application/xml;charset=utf-8');
    } catch(err) {notice(err.message,true);}
  }));
  entries.push(option(tool==='trace'?'Tabelle als PDF':'Diagramm als PDF','download','.pdf',()=>exportPDF(tool)));
  if(pythonMode())entries.push(option('Python-Code','code','.py',()=>{
    if(!visibleCode())return notice('Für diese Quelle ist noch kein Python-Code verfügbar.',true);
    const kind=effectiveSource();
    download(visibleCode()+'\n',fileName(kind==='manual'?'Programm':docName(kind),'py'),'text/x-python;charset=utf-8');
  }));
  else entries.push(option('Pseudocode als Text','code','.txt',()=>download(visibleCode(),fileName(docName(tool)+' - Pseudocode','txt'),'text/plain;charset=utf-8')));
  entries.push(option(pythonMode()?'Python als PDF':'Pseudocode als PDF','code','.pdf',()=>exportPDF('code')));
  box.replaceChildren(...entries);
}

async function exportPDF(tool) {
  if(pdfBusy) {notice('Ein PDF wird bereits erstellt.');return;}
  if(tool==='trace' && state.trace.runner?.show){
    renderTrace();
    if(runResult?.error){notice(runResult.error,true);return;}
  }
  pdfBusy=true;
  notice('PDF wird erstellt …');
  try {
    const codeKind=effectiveSource();
    const language=pythonMode()?'Python':'Pseudocode';
    if(tool==='code' && !visibleCode())throw Error('Kein Code zum Exportieren.');
    const name=tool==='code'?(codeKind==='manual'?language:docName(codeKind)+' - '+language):docName(tool);
    const drawing=tool==='pap'?drawPAP(currentGraph(),{print:true}):
      tool==='nsd'?drawNSD(state.nsd,{print:true}):tool==='trace'?drawTrace(runResult||state.trace):drawCodeForPDF(visibleCode());
    const blob=await makePDF(drawing,{name,tool:TOOLS[tool]||language});
    download(blob,fileName(name,'pdf'),'application/pdf');
    notice('PDF heruntergeladen');
  } catch(err) {
    notice('PDF nicht erstellt. '+(err?.message??''),true);
  } finally {pdfBusy=false;}
}

tabs.forEach((tab,i)=>{
  tab.addEventListener('click',()=>setTab(tab.dataset.tab));
  tab.addEventListener('keydown',e=>{
    let next;
    if(e.key==='ArrowRight') next=(i+1)%tabs.length;
    if(e.key==='ArrowLeft') next=(i+tabs.length-1)%tabs.length;
    if(e.key==='Home') next=0;
    if(e.key==='End') next=tabs.length-1;
    if(next===undefined) return;
    e.preventDefault();
    setTab(tabs[next].dataset.tab);
    tabs[next].focus();
  });
});
$('#split-toggle').addEventListener('click',toggleSplit);
for(const slot of $$('[data-slot]')){
  const name=slot.dataset.slot, picker=$('[data-picker]',slot);
  picker.replaceChildren(...keys.map(k=>choice(k,TOOLS[k])));
  picker.addEventListener('change',()=>setTab(picker.value,name,true));
  slot.addEventListener('pointerdown',()=>focusSlot(name));
  slot.addEventListener('focusin',()=>focusSlot(name));
}
function resizePanes(n){
  state.layout.ratio=bounded(Math.round(n),26,74);
  panes.style.setProperty('--first-width','calc('+state.layout.ratio+'% - .26rem)');
  divider.setAttribute('aria-valuenow',state.layout.ratio);
  queueSave();
}
const mobileSplit=matchMedia('(max-width: 48rem) and (min-height: 35.01rem), (max-width: 37.99rem)');
const syncDividerOrientation=()=>divider.setAttribute('aria-orientation',mobileSplit.matches?'horizontal':'vertical');
if (mobileSplit.addEventListener) mobileSplit.addEventListener('change',syncDividerOrientation);
else mobileSplit.addListener(syncDividerOrientation);
divider.addEventListener('pointerdown',e=>{
  if(e.button!==0) return;
  draggingEdge=true; divider.dataset.dragging='';
  divider.setPointerCapture(e.pointerId);
});
divider.addEventListener('pointermove',e=>{
  if(!draggingEdge) return;
  const b=panes.getBoundingClientRect();
  resizePanes(mobileSplit.matches?100*(e.clientY-b.top)/b.height:100*(e.clientX-b.left)/b.width);
});
function endResize(){
  if(!draggingEdge) return;
  draggingEdge=false;delete divider.dataset.dragging;
  for(const tool of ['pap','nsd']) if(state.view[tool].fit) sizeCanvas(tool,false);
}
divider.addEventListener('pointerup',endResize);
divider.addEventListener('pointercancel',endResize);
divider.addEventListener('lostpointercapture',endResize);
divider.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Home','End'].includes(e.key)) return;
  e.preventDefault();
  const sign=['ArrowLeft','ArrowUp'].includes(e.key)?-1:1;
  resizePanes(e.key==='Home'?26:e.key==='End'?74:state.layout.ratio+sign*3);
});

document.addEventListener('pointerdown',e=>{
  if(!settingsPanel.hidden && !settingsPanel.contains(e.target) && !settingsButton.contains(e.target))closeSettings(false);
  for (const drop of $$('.drop[open]')) if (!drop.contains(e.target)) drop.open=false;
});
document.addEventListener('keydown',e=>{
  if (dialog.open) return;
  if (e.key==='Escape'){
    if(!settingsPanel.hidden){closeSettings();e.preventDefault();return;}
    if(connecting){cancelConnection();e.preventDefault();}
    if(placing){placeMode(null);e.preventDefault();}
    $$('.drop[open]').forEach(drop=>{drop.open=false;});
    return;
  }
  if(!(e.ctrlKey||e.metaKey)) return;
  const target=e.target;
  const key=e.key.toLowerCase();
  if((key==='z'||key==='y')&&!target.closest?.('input,textarea,[contenteditable]')){
    e.preventDefault();undo(shownTool(),key==='y'||e.shiftKey);
  }
  if(key==='o'&&!e.shiftKey){e.preventDefault();upload.click();}
  if(key==='s'&&!e.shiftKey){
    e.preventDefault();
    exportsDrop.open=true;
    $('button',$('#export-menu'))?.focus();
  }
});

for(const tool of keys){editor[tool]=createEditor(tool);$('#parking').append(editor[tool].node);}
renderLayout();
renderProject();
document.fonts?.ready.then(()=>{for(const t of ['pap','nsd']) paintDrawing(t);});
$('#boot-state')?.remove();
sourcePicker.disabled=false;
startupComplete=true;
persist();
if(loadingDraftFailed) notice('Der Browserentwurf war nicht lesbar. Ein leeres Projekt wurde geöffnet.',true);
