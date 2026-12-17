import { COL, ROW, sides, port, route, loopLanes } from './grid.js';
import { PAP, PAP_INK, STRUCT, bounded, colorValue, traceColumns, isLeave, hasLeave } from './model.js';

const NS = 'http://www.w3.org/2000/svg';
const sans = 'Onest, system-ui, -apple-system, Segoe UI, sans-serif';
const mono = 'ui-monospace, SFMono-Regular, Consolas, monospace';
const font = document.createElement('canvas').getContext('2d');
const enabledAttr = (id, label) => ({ tabindex: 0, role: 'button', 'aria-label': label, [id[0]]: id[1] });

export function svgNode(name, attrs = {}, text) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

const append = (p, n, a, t) => p.appendChild(svgNode(n, a, t));

function width(text, size = 14, family = sans) {
  if (!font) return text.length * size * 0.55;
  font.font = size + 'px ' + family;
  return font.measureText(text).width;
}

export function wrapped(value, maxWidth, size = 14, family = sans, limit = 6) {
  const result = [];
  const measured = s => width(s, size, family);
  for (const logical of String(value).split('\n')) {
    if (result.length > limit) break;
    let piece = '';
    for (const word of logical.split(/\s+/).filter(Boolean)) {
      if (result.length > limit) break;
      if (piece && measured(piece + ' ' + word) <= maxWidth) {
        piece += ' ' + word;
        continue;
      }
      if (piece) result.push(piece);
      piece = '';
      if (measured(word) <= maxWidth) { piece = word; continue; }
      for (const ch of word) {
        if (result.length > limit) break;
        if (piece && measured(piece + ch) > maxWidth) {
          result.push(piece);
          piece = '';
        }
        piece += ch;
      }
    }
    result.push(piece);
  }
  if (result.length > limit) {
    result.length = limit;
    let tail = result[limit - 1];
    while (tail && measured(tail + '…') > maxWidth) tail = tail.slice(0, -1);
    result[limit - 1] = tail + '…';
  }
  return result;
}

function textLines(g, rows, x, y, { size = 14, height = 19, family = sans, anchor = 'middle',
  fill = '#22332d', weight = 500, cls } = {}) {
  const text = append(g, 'text', { x, y:y+size*.35, 'text-anchor': anchor,
    'font-family': family, 'font-size': size, 'font-weight': weight, fill, class: cls });
  rows.forEach((value, i) => append(text, 'tspan', { x, dy: i ? height : 0 }, value || ' '));
  return text;
}

function centerRows(g, rows, x, y, options = {}) {
  return textLines(g, rows, x, y - (rows.length - 1) * (options.height ?? 19) / 2, options);
}

export function papBox(n) {
  let raw = n.text || (n.type === 'connector' ? '' : PAP[n.type]?.[0] ?? '');
  if(n.type==='loopStart') {
    if(!n.text)raw=n.nsdType==='forever'?'Immer':'Wiederholen';
    else if(!/^(?:solange|while|für|for)\s/i.test(n.text))raw=(n.nsdType==='for'?'Für ':'Solange ')+n.text;
  }
  if(n.type==='loopEnd' && n.text && !/^(?:bis|until)\s/i.test(n.text))raw='Bis '+n.text;
  const size = n.type === 'title' ? 16 : n.type === 'comment' ? 13 : 14;
  const family = ['decision', 'process', 'call', 'loopStart', 'loopEnd'].includes(n.type) ? mono : sans;
  const w = ['start','end'].includes(n.type) ? 136 : n.type === 'connector' ? 26 :
    n.type === 'decision' ? 204 : n.type === 'title' || n.type === 'comment' ? 218 : 176;
  const lines = wrapped(raw, n.type === 'decision' ? 127 : w - 33, size, family,
    ['comment', 'title'].includes(n.type) ? 5 : 3);
  const h = n.type === 'decision' ? Math.max(98, lines.length * 22 + 49) :
    n.type === 'connector' ? 26 : ['start','end'].includes(n.type) ? 46 : Math.max(51, 22 + lines.length * 18);
  return { ...n, w, h, lines, size, family, left: n.x - w / 2, right: n.x + w / 2, top: n.y - h / 2, bottom: n.y + h / 2 };
}

export function pathFor(points) {
  const list = points.filter((p, i) => !i || p[0] !== points[i-1][0] || p[1] !== points[i-1][1]);
  if (list.length < 2) return '';
  const toward = (from, to, distance) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const frac = len ? Math.min(.5, distance / len) : 0;
    return [from[0] + (to[0] - from[0]) * frac, from[1] + (to[1] - from[1]) * frac].join(' ');
  };
  return 'M ' + list[0].join(' ') + list.slice(1, -1).map((p, i) =>
    ' L ' + toward(p, list[i], 19) + ' Q ' + p.join(' ') + ' ' + toward(p, list[i+2], 19)).join('') +
    ' L ' + list[list.length - 1].join(' ');
}

function papShape(g, n, fill, stroke, weight, print) {
  const { w, h, type } = n;
  const base = { fill, stroke, 'stroke-width': weight, 'stroke-linejoin': 'round', class: 'shape' };
  const rect = (rx = 0) => append(g, 'rect', { ...base, x: -w/2, y: -h/2, width: w, height: h, rx });
  const poly = coords => {
    if (print) return append(g, 'polygon', { ...base, points: coords.map(x => x.join(',')).join(' ') });
    // Round corners along each edge so the actual diagram contour stays recognizable.
    const inset = (a,b) => {
      const t = Math.min(.38, (type === 'decision' ? 10 : 6) / Math.hypot(b[0]-a[0],b[1]-a[1]));
      return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t].join(' ');
    };
    const d = coords.map((a,i) => {
      const before = inset(a,coords[(i+coords.length-1)%coords.length]);
      const after = inset(a,coords[(i+1)%coords.length]);
      return (i?'L':'M')+before+'Q'+a.join(' ')+' '+after;
    }).join(' ')+' Z';
    return append(g,'path',{...base,d});
  };
  if (type === 'decision') poly([[0,-h/2],[w/2,0],[0,h/2],[-w/2,0]]);
  else if (['start','end'].includes(type)) rect(h / 2);
  else if (type === 'input') poly([[-w/2,-h/2],[w/2,-h/2],[w/2-17,h/2],[-w/2+17,h/2]]);
  else if (type === 'output') poly([[-w/2+17,-h/2],[w/2,-h/2],[w/2-17,h/2],[-w/2,h/2]]);
  else if (type === 'loopStart') poly([[-w/2+15,-h/2],[w/2-15,-h/2],[w/2,-h/2+15],[w/2,h/2],[-w/2,h/2],[-w/2,-h/2+15]]);
  else if (type === 'loopEnd') poly([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2-15],[w/2-15,h/2],[-w/2+15,h/2],[-w/2,h/2-15]]);
  else if (type === 'connector') append(g, 'circle', { ...base, r: w/2 });
  else if (type === 'comment') {
    append(g, 'rect', { ...base, x: -w/2, y: -h/2, width: w, height: h, rx: 5, 'stroke-dasharray': '4 4' });
  } else if (type === 'title') { rect(4); }
  else {
    rect(print ? 2 : 8);
    if (type === 'call') for (const line of [-w/2+9,w/2-9]) append(g, 'path', {
      d: `M ${line} ${-h/2} V ${h/2}`, stroke: print ? stroke : '#392046', 'stroke-width': print ? 1 : weight, fill: 'none'
    });
  }
}

function boundsFor(points, fallback = { x: 0, y: 0, w: 360, h: 250 }, pad = 12) {
  if (!points.length) return fallback;
  const xx = points.map(p => p[0]), yy = points.map(p => p[1]);
  const x = Math.min(...xx) - pad, y = Math.min(...yy) - pad;
  return { x, y, w: Math.max(...xx) + pad - x, h: Math.max(...yy) + pad - y };
}

function insertPrompt(parent,x,y) {
  const button = append(parent,'g',{ transform:`translate(${x} ${y})`,
    ...enabledAttr(['data-quick-insert', ''], 'Baustein einfügen'), class:'insert-prompt' });
  append(button,'rect',{x:-86,y:-21,width:172,height:42,rx:11,
    fill:'#222949',stroke:'#9d95e7','stroke-width':1.2,'stroke-dasharray':'5 4'});
  append(button,'path',{d:'M -66 0 h12 M -60 -6 v12',stroke:'#c2baff','stroke-width':1.8,'stroke-linecap':'round'});
  centerRows(button,['Baustein einfügen'],12,0,{size:13,fill:'#d7d3ff',weight:600});
}

let markerId = 0;
export function drawPAP(graph, { print = false, selection = null, connecting = null } = {}) {
  const g = svgNode('g');
  const shapes = graph.nodes.map(papBox);
  const map = new Map(shapes.map(n => [n.id, n]));
  const points = shapes.flatMap(n => [[n.left,n.top],[n.right,n.bottom]]);
  const accent = '#f0efff';
  const def = append(g,'defs');
  const arrows = new Map(), incomingPorts=new Set();
  function arrow(color) {
    if (!arrows.has(color)) {
      const id = 'arrow-' + ++markerId;
      const marker = append(def,'marker',{id,markerWidth:13,markerHeight:12,refX:11,refY:6,orient:'auto',markerUnits:'userSpaceOnUse'});
      append(marker,'path',{d:'M2 1 L11 6 L2 11',fill:'none',stroke:color,
        'stroke-width':2,'stroke-linecap':'round','stroke-linejoin':'round'});
      arrows.set(color, 'url(#' + id + ')');
    }
    return arrows.get(color);
  }
  if (!print) {
    const pattern=append(def,'pattern',{id:'pap-cells',patternUnits:'userSpaceOnUse',width:COL,height:ROW,x:-COL/2,y:-ROW/2});
    append(pattern,'rect',{width:COL,height:ROW,fill:'none',stroke:'#344561','stroke-width':1.05});
    for (const x of [0,COL]) for (const y of [0,ROW]) {
      append(pattern,'path',{d:"M"+(x-5)+" "+y+"h10 M"+x+" "+(y-5)+"v10",stroke:'#53617e','stroke-width':2});
    }
    append(g,'rect',{class:'grid-plane',fill:'url(#pap-cells)'});
    const hint=append(g,'g',{class:'cell-cursor',visibility:'hidden','pointer-events':'none'});
    append(hint,'rect',{x:-COL/2+4,y:-ROW/2+4,width:COL-8,height:ROW-8,rx:9});
    append(hint,'text',{x:0,y:5,'text-anchor':'middle','font-size':15,'font-weight':580});
  }
  const rails=loopLanes(graph.edges,map);
  for (const edge of graph.edges) {
    const a = map.get(edge.from), b = map.get(edge.to);
    if (!a || !b) continue;
    const { points: routePoints, label: lp } = route(a,b,shapes,edge,rails.get(edge));
    const [ex,ey]=routePoints.at(-1);
    incomingPorts.add(b.id+':'+(ex<b.x?'left':ex>b.x?'right':ey<b.y?'top':'bottom'));
    const active = !print && selection?.kind === 'edge' && selection.id === edge.id;
    const comment = a.type === 'comment' || b.type === 'comment';
    const yes = /^(ja|wahr|true|yes)$/i.test(edge.label);
    const no = /^(nein|falsch|false|no)$/i.test(edge.label);
    const line = print ? '#384768' : active ? accent : comment ? '#ffdb80' :
      yes ? '#67dfb2' : no ? '#ff9385' : a.type === 'start' ? '#a59aff' : PAP_INK[a.type] || '#a59aff';
    const d = pathFor(routePoints);
    const eg = append(g, 'g', print ? {} : { ...enabledAttr(['data-edge', edge.id], 'Pfeil' + (edge.label ? ' ' + edge.label : '') +
      ' von ' + (a.text || PAP[a.type]?.[0]) + ' zu ' + (b.text || PAP[b.type]?.[0])), class: 'pap-edge' + (active ? ' is-selected' : '') });
    if (!print) {
      append(eg, 'title', {}, 'Baustein einfügen oder Pfeil bearbeiten');
      append(eg, 'path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 26, class: 'edge-hit' });
    }
    append(eg, 'path', { d, fill: 'none', stroke: line,
      'stroke-width': active ? 3 : 1.9, 'marker-end': arrow(line), 'stroke-dasharray': comment ? '4 4' : null,
      class: 'edge-line' });
    if (!print) {
      const [[x,y],[tx,ty]]=routePoints;
      append(eg,'circle',{cx:x+Math.sign(tx-x)*6,cy:y+Math.sign(ty-y)*6,
        r:3.5,stroke:line,'stroke-width':1.8,fill:'#141d31'});
    }
    points.push(...routePoints);
    if (edge.label) {
      const [x,y] = lp;
      const label = wrapped(edge.label, 150, 12, sans, 1)[0] || '';
      const w = Math.max(27, width(label, 12) + 15);
      const chip=print?eg:append(eg,'g',{class:'edge-caption'});
      append(chip,'rect',{x:x-w/2,y:y-11,width:w,height:22,rx:11,
        fill: print ? '#ffffff' : yes ? '#153439' : no ? '#3d2937' : '#242c49',
        stroke:print?'#c5cde5':line,'stroke-opacity':.7,class:'edge-chip'});
      centerRows(chip,[label],x,y,{size:12,fill:print?'#223059':line,weight:650});
      points.push([x-w/2,y-10],[x+w/2,y+10]);
    }
    if (!print && !connecting && a.id!==b.id && !comment) {
      let [x,y]=lp,short=false;
      if(edge.label) {
        // Leave the caption itself available for direct editing.
        const pieces=routePoints.slice(1).map(([x2,y2],i)=>{
          const [x1,y1]=routePoints[i];
          return [x1,y1,x2,y2,Math.hypot(x2-x1,y2-y1)];
        }).sort((l,r)=>r[4]-l[4]);
        const [x1,y1,x2,y2,len]=pieces.find(([x1,y1,x2,y2,len])=>len>50 &&
          Math.hypot((x1+x2)/2-x,(y1+y2)/2-y)>50)||pieces[0];
        const fraction=len>100 && pieces[0][0]===x1 && pieces[0][1]===y1 ? .23 : .5;
        x=x1+(x2-x1)*fraction;
        y=y1+(y2-y1)*fraction;
        if(Math.hypot(x-lp[0],y-lp[1])<28) {
          short=len<84;
          if(x1===x2)x+=Math.min(96,width(edge.label,12)/2+29);
          else y-=27;
        }
      }
      const plus=append(eg,'g',{class:'edge-insert'+(short?' short-edge':''),'data-insert-edge':edge.id,
        'aria-label':'Baustein auf dem Pfeil einfügen',transform:'translate('+x+' '+y+')'});
      if(Math.hypot(lp[0]-x,lp[1]-y)>22) append(plus,'path',{d:'M0 0 L'+(lp[0]-x)*.6+' '+(lp[1]-y)*.6,stroke:'transparent','stroke-width':14});
      append(plus,'circle',{r:14,fill:'#b7adff',stroke:'#182442','stroke-width':2});
      append(plus,'path',{d:'M-5 0H5 M0-5V5',stroke:'#18153a','stroke-width':2,'stroke-linecap':'round'});
    }
  }
  if (!print && connecting) append(g,'path',{class:'wire-preview',fill:'none',stroke:accent,'stroke-width':2.3,
    'stroke-dasharray':'7 5','pointer-events':'none','marker-end':arrow(accent)});
  for (const n of shapes) {
    const active = !print && (selection?.kind === 'node' && selection.id === n.id || connecting?.from === n.id);
    const alt = n.type === 'decision';
    const terminal = ['start','end'].includes(n.type);
    const group = append(g, 'g', { transform: `translate(${n.x} ${n.y})`, ...(print ? {} :
      { ...enabledAttr(['data-node', n.id], (PAP[n.type]?.[0] ?? 'Block') + (n.text ? ' · ' + n.text : '')),
        class: 'pap-node' + (n.disabled?' is-disabled':'') + (active ? ' is-selected' : '') + (connecting && !['start','title'].includes(n.type) && connecting.from !== n.id ? ' can-target' : '') }) });
    if (!print) {
      append(group, 'title', {}, n.text || PAP[n.type]?.[0]);
      append(group,'rect',{x:-n.w/2-9,y:-n.h/2-9,width:n.w+18,height:n.h+18,rx:10,fill:'transparent'});
    }
    const tone = PAP_INK[n.type] || PAP_INK.process;
    const fill = print ? (alt ? '#fff1df' : '#ffffff') : tone;
    if (!print) {
      const rim = append(group,'g',{transform:'translate(0 3)',class:'pap-rim','pointer-events':'none'});
      const shade='rgb('+tone.slice(1).match(/../g).map(c=>Math.round(parseInt(c,16)*.67)).join(',')+')';
      papShape(rim,n,shade,shade,1,false);
    }
    const stroke = print ? '#485378' : active ? accent : n.type === 'comment' ? '#946126' : tone;
    papShape(group,n,fill,stroke,active ? 2.9 : 1.35,print);
    const isDefault = terminal && n.text === PAP[n.type][0] && !print;
    // Keep short labels readable when a split pane has to fit several columns.
    const room=alt?150:n.w-36;
    const maxScale=Math.max(1,Math.min(1.45,room/Math.max(1,width(n.lines[0]||'',n.size,n.family))));
    const caption=!print && n.lines.length===1 ? append(group,'g',{
      class:'pap-caption',style:'--label-limit:'+maxScale
    }) : group;
    if (isDefault) append(caption,'path',{fill:'#15243c',d:n.type==='start'?
      'M-29 -6 Q-29 -7 -27 -6 L-18 -1 Q-16 0 -18 1 L-27 6 Q-29 7 -29 5Z':
      'M-29 -4 Q-29 -6 -27 -6 H-20 Q-18 -6 -18 -4 V4 Q-18 6 -20 6 H-27 Q-29 6 -29 4Z'});
    if (n.type !== 'connector' || n.text) centerRows(caption, n.lines, isDefault?10:0, 0, {
      size: n.size, height: 18, family: n.family, fill: '#141f36', weight: terminal ? 720 : 600
    });
    if (!print && n.type!=='title' && (n.type!=='end'||connecting) && !(n.type==='start' && connecting && connecting.from!==n.id)) {
      for (const [side,word] of Object.entries({top:'oben',right:'rechts',bottom:'unten',left:'links'})) {
        const [cx,cy]=port(n,side,5);
        const point=append(group,'g',{'data-port':n.id,'data-side':side,class:'port-hit'+
          (!connecting && incomingPorts.has(n.id+':'+side)?' port-in':'')+
          (connecting?.from===n.id && connecting.side===side?' is-source':''),
          role:'button','aria-label':(connecting?'Ziel':'Verbindung')+' '+word,
          tabindex:active && !connecting ? 0 : -1,transform:'translate('+(cx-n.x)+' '+(cy-n.y)+')'});
        append(point,'circle',{r:n.type==='connector'?9:15,fill:'transparent'});
        append(point,'circle',{r:6,class:'port-dot',fill:'#f0efff',stroke:'#6155c8','stroke-width':2.2});
      }
    }
  }
  if (!print && !selection && !connecting && !graph.edges.length && shapes.length===2) {
    const start=shapes.find(n=>n.type==='start'),end=shapes.find(n=>n.type==='end');
    if(start && end && start.x===end.x && end.y-start.y>=ROW*2) insertPrompt(g,start.x,start.y+ROW);
  }
  const bounds = boundsFor(points, undefined, 23);
  const breaks = [...new Set(shapes.map(n => n.bottom + 11))].sort((a,b) => a-b)
    .filter(y => shapes.every(n => y <= n.top || y >= n.bottom));
  return { element:g, bounds, breaks, boxes:shapes, byId:map };
}

const LOOP = new Set(['for','while','repeat','forever']);
const structureLabel = n => {
  const txt = n.text.trim(), prefix = STRUCT[n.type]?.[0] || '';
  if (n.type === 'forever' && hasLeave(n.branches[0].nodes)) return 'Wiederholen';
  if (n.type === 'jump' && isLeave(txt)) return 'Schleife verlassen';
  if (n.type === 'while') return /^(while|solange)\b/i.test(txt) ? txt : 'Solange ' + txt;
  if (n.type === 'repeat') return /^(until|bis)\b/i.test(txt) ? txt : 'Bis ' + txt;
  if (n.type === 'for') return /^(for|foreach|für)\b/i.test(txt) ? txt : 'Für ' + txt;
  if (n.type === 'try') return txt ? 'Versuch · ' + txt : 'Versuch';
  return txt || prefix;
};
const inkOn = hex => {
  const c = colorValue(hex).slice(1).match(/../g).map(x => parseInt(x, 16) / 255)
    .map(x => x < 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2] > .183 ? '#101831' : '#ffffff';
};
const minimum = 102;

function planSequence(list) {
  const blocks = list.map(planBlock);
  return { blocks, w: Math.max(minimum, ...blocks.map(b => b.w)), h: blocks.length ? blocks.reduce((s,b)=>s+b.h,0) : 47 };
}

function planBlock(n) {
  const label = structureLabel(n);
  const family = n.type === 'instruction' || n.type === 'call' || n.type === 'jump' ? mono : sans;
  const widest = Math.max(0, ...label.split('\n').slice(0, 24).map(l => width(l, 14, family)));
  const textW = bounded(widest + 48, 132, 480);
  const lines = wrapped(label, textW-31, 14, family, 9);
  const lanes = n.branches.map(b => ({ ...b, plan: planSequence(b.nodes) }));
  if (LOOP.has(n.type)) {
    const head = n.type === 'forever' && !hasLeave(n.branches[0].nodes) ? 21 : Math.max(38, lines.length * 18 + 15);
    return { n, w: Math.max(textW, 24 + (lanes[0]?.plan.w ?? minimum)), h: head + (lanes[0]?.plan.h ?? 47), lanes, head, lines, family };
  }
  if (lanes.length) {
    const header = n.type === 'alternative' ? 78 : 74;
    const head = Math.max(header, lines.length * 18 + 42);
    const laneWidths = lanes.map(b => Math.max(112, b.plan.w, width(b.label,12)+25));
    return { n, w: Math.max(textW, laneWidths.reduce((s,n)=>s+n,0)), h: head + Math.max(...lanes.map(b=>b.plan.h)),
      head, lines, lanes, laneWidths, family };
  }
  return { n, w: textW, h: Math.max(45, lines.length*19+15), lines, head: 0, lanes, family };
}

const box = (g, x,y,w,h,fill,stroke='#485952', plus = {}) =>
  append(g,'rect',{x,y,width:Math.max(0,w),height:Math.max(0,h),fill,stroke,'stroke-width':1,...plus});
const svgLine = (g,x1,y1,x2,y2,stroke) => append(g,'line',{x1,y1,x2,y2,stroke,'stroke-width':1,'pointer-events':'none'});

export function drawNSD(file, { print = false, selection = null } = {}) {
  const tree = planSequence(file.nodes);
  if (!print && !tree.blocks.length) tree.h=104;
  const header = 54;
  const w = Math.max(424, tree.w, Math.min(700, width(file.name, 16) + 44));
  const content = svgNode('g');
  const border = print ? '#475476' : '#172039';
  const active = '#5536df';
  const guide = fill => inkOn(fill);
  const nullColor = print ? '#fff' : '#202c48';
  const mainColor = colorValue(file.color,'#edf2ee');
  const whole = (id, label, cls, container = {}) => print ? {} :
    { ...enabledAttr(id, label), class: cls, ...container };
  const root = append(content,'g',whole(['data-sid','@root'],'Struktogramm-Kopf bearbeiten','nsd-block'));
  box(root,0,0,w,header,mainColor,selection?.id === '@root' && !print ? active : border,
    { class: 'nsd-shape', 'stroke-width': selection?.id === '@root' && !print ? 2 : 1 });
  centerRows(root,wrapped(file.name,w-34,16,sans,2),w/2,header/2,{ size:16, fill:inkOn(mainColor), weight:680 });
  if (!print) append(root,'title', {},file.name);
  const breaks = [header];
  function lane(p, seq, x, y, wide, high, owner, index, rootLane = false, tint = null) {
    let v = y;
    if (!seq.blocks.length) {
      const isActive = !print && selection?.kind === 'lane' && selection.parent === owner && selection.index === index;
      const sheet = append(p,'g',whole(['data-parent',owner || '@root'], 'Einfügeposition' + (rootLane ? ' im Hauptprogramm' : ''),
        'nsd-insert' + (isActive ? ' is-selected' : ''), {'data-lane':index}));
      const fill = tint || (print ? '#ffffff' : '#222d49');
      box(sheet, x,y,wide,high, fill, isActive ? active : border, { class: 'insert-shape' });
      if (!print) {
        if (rootLane) {
          insertPrompt(p,x+wide/2,y+high/2);
          return;
        }
        const color = tint ? inkOn(tint) : '#d5d4fb';
        const middle = y+high/2;
        svgLine(sheet,x+wide/2-4,middle,x+wide/2+4,middle,color);
        svgLine(sheet,x+wide/2,middle-4,x+wide/2,middle+4,color);
        append(sheet,'title', {},'Hier einen Baustein einfügen');
      }
      return;
    }
    for (const block of seq.blocks) {
      svgBlock(p,block,x,v,wide);
      v += block.h;
      if (rootLane) breaks.push(v);
    }
    if (v < y+high) box(p,x,v,wide,y+high-v,nullColor,border);
  }
  function svgBlock(p, plan, x,y,wide) {
    const { n, lines, lanes, head, family, h } = plan;
    const fill = colorValue(n.color,STRUCT[n.type]?.[2]);
    const selected = !print && selection?.kind === 'block' && selection.id === n.id;
    const stroke = selected ? active : border;
    const label = (STRUCT[n.type]?.[0] || n.type) + (n.text ? ' · ' + n.text : '');
    const blockGroup = append(p,'g', { class: 'nsd-unit' + (n.disabled ? ' is-disabled' : '') });
    const sh = append(blockGroup, 'g', whole(['data-sid',n.id], label, 'nsd-block' + (selected ? ' is-selected' : '')));
    if (!print) append(sh,'title', {},[label,n.comment].filter(Boolean).join('\n'));
    const rect = (dx,dy,dw,dh) => box(sh,dx,dy,dw,dh,fill,stroke,
      { class: 'nsd-shape', 'stroke-width': selected ? 2.1 : 1, 'stroke-dasharray': n.disabled ? '4 3' : null });
    const caption = (cx, cy) => centerRows(sh,lines,cx,cy, { size:14, height:18, family, fill:inkOn(fill), weight:550 });
    if (!lanes.length) {
      rect(x,y,wide,h);
      caption(x+wide/2,y+h/2);
      if (n.type === 'call') { svgLine(sh,x+8,y,x+8,y+h,border); svgLine(sh,x+wide-8,y,x+wide-8,y+h,border); }
      if (n.type === 'jump') svgLine(sh,x+8,y,x+20,y+h,border);
      return;
    }
    if (LOOP.has(n.type)) {
      const repeat = n.type === 'repeat';
      const endless = n.type === 'forever' && head===21;
      const bodyY = repeat ? y : y+head;
      const headY = repeat ? y+h-head : y;
      rect(x,headY,wide,head);
      rect(x,bodyY,24,h-head);
      if (!endless) caption(x+wide/2,headY+head/2);
      lane(blockGroup,lanes[0].plan,x+24,bodyY,wide-24,h-head,n.id,0,false,lanes[0].attrs?.color ? colorValue(lanes[0].attrs.color) : null);
      return;
    }
    rect(x,y,wide,head);
    const total = plan.laneWidths.reduce((a,b)=>a+b,0);
    const sizes = plan.laneWidths.map(v => v + (wide - total)/lanes.length);
    const foreground = inkOn(fill);
    caption(x+wide/2,y+22+(lines.length-1)*8);
    let at = x;
    lanes.forEach((b,index) => {
      const end = at + sizes[index];
      const shown = b.label === '%' ? 'Ohne Sonst' : b.label;
      if (b.tint && n.type !== 'alternative') box(sh,at,y+head-27,sizes[index],27,b.tint,border);
      if (n.type === 'alternative' && lanes.length === 2) {
        const target = x + sizes[0];
        svgLine(sh,index ? end : at,y,target,y+head,guide(fill));
      } else {
        svgLine(sh,at,y+head-27,end,y+head-27,guide(fill));
        if (index) svgLine(sh,at,y+head-27,at,y+head,guide(fill));
      }
      centerRows(sh,wrapped(shown,sizes[index]-15,12,sans,1),at+sizes[index]/2,y+head-13,
        { size:12, height:15, fill:b.tint && n.type !== 'alternative' ? inkOn(b.tint) : foreground, weight:650 });
      lane(blockGroup,b.plan,at,y+head,sizes[index],h-head,n.id,index,false,b.attrs?.color ? colorValue(b.attrs.color) : null);
      at = end;
    });
  }
  lane(content, tree, 0,header,w,tree.h,null,0,true,file.queue?.color ? colorValue(file.queue.color) : null);
  if (!print) {
    const name='struct-boundary-'+(++markerId);
    const clip=append(append(content,'defs'),'clipPath',{id:name});
    append(clip,'rect',{x:0,y:0,width:w,height:tree.h+header,rx:9});
    content.setAttribute('clip-path','url(#'+name+')');
  }
  return { element: content, bounds: { x:-10,y:-10,w:w+20,h:tree.h+header+20 }, breaks };
}

export function drawTrace(trace) {
  const cols = [{ id:'number',label:'#',width:41 }, ...traceColumns(trace)];
  const g = svgNode('g');
  const tableWidth = cols.reduce((sum,c)=>sum+c.width,0);
  let y=0;
  const breaks = [];
  const drawRow = (values, head, index) => {
    let x = 0;
    const lines = values.map((value,i) => wrapped(value,cols[i].width-17,13,sans,10));
    const height = Math.max(34,Math.max(...lines.map(a=>a.length))*17+16);
    values.forEach((_,i) => {
      box(g,x,y,cols[i].width,height,head ? '#e4e6ff' : index%2 ? '#f6f7fc' : '#fff','#9da9c5');
      textLines(g,lines[i],x+9,y+15,{anchor:'start',size:13,height:17,fill:'#192645',weight:head?680:500});
      x+=cols[i].width;
    });
    y+=height;
    if (!head) breaks.push(y);
  };
  drawRow(cols.map(c=>c.label),true,0);
  trace.rows.forEach((r,i) => drawRow([String(i+1), ...cols.slice(1).map(c=> (c.id==='step' && r.path ? r.path+'\n':'')+(r.cells[c.id]??''))],false,i));
  return { element:g,bounds:{ x:-3,y:-3,w:tableWidth+6,h:y+6 },breaks };
}
