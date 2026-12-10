import { svgNode, wrapped } from './graphics.js';

const toBytes = new TextEncoder();
const xml = new XMLSerializer();

function planPages(drawing) {
  const { bounds: b, breaks } = drawing;
  const landscape = b.w > 645 && b.w > b.h * 1.10;
  const large = b.w > 980;
  const page = landscape ? (large ? { w: 1191, h: 842 } : { w: 842, h: 595 }) :
    (large ? { w: 842, h: 1191 } : { w: 595, h: 842 });
  const ratio = Math.min(1, (page.w - 76) / b.w);
  const height = (page.h - 128) / ratio;
  const cuts = [];
  let y = b.y;
  const end = b.y + b.h;
  while (y < end) {
    if (cuts.length >= 35) throw new Error('Das Dokument ist zu groß für einen PDF-Export. Teile es in kleinere Diagramme oder Tabellen.');
    let next = Math.min(y + height, end);
    if (next < end) {
      const candidates = breaks.filter(p => p > y + height * 0.53 && p <= next);
      next = candidates[candidates.length - 1] ?? next;
    }
    cuts.push({ x: b.x, y, w: b.w, h: next - y });
    y = next;
  }
  return { page, ratio, cuts };
}

function add(p, element, attrs, value) {
  p.append(svgNode(element, attrs, value));
}

function renderPage(drawing, title, page, crop, ratio, index, count) {
  const svg = svgNode('svg', { width: page.w, height: page.h, viewBox: '0 0 ' + page.w + ' ' + page.h });
  add(svg, 'rect', { x: 0, y: 0, width: page.w, height: page.h, fill: '#fff' });
  const subtitle = title.tool === 'PAPDesigner' ? 'Programmablaufplan' : title.tool;
  add(svg, 'text', { x: 38, y: 35, fill: '#406053', 'font-size': 10, 'font-family': 'system-ui, sans-serif', 'font-weight': 680 }, subtitle);
  const headline = wrapped(title.name, page.w - 76, 19, 'system-ui, sans-serif', 1)[0];
  add(svg, 'text', { x: 38, y: 59, fill: '#172c24', 'font-size': 19, 'font-family': 'system-ui, sans-serif', 'font-weight': 690 }, headline);
  add(svg, 'line', { x1: 38, x2: page.w-38, y1: 74, y2: 74, stroke: '#c4d2cb' });
  const diagram = svgNode('svg', {
    x: (page.w - crop.w * ratio) / 2, y: 87, width: crop.w * ratio, height: crop.h * ratio,
    viewBox: [crop.x,crop.y,crop.w,crop.h].join(' '), overflow: 'hidden'
  });
  diagram.append(drawing.element.cloneNode(true));
  svg.append(diagram);
  add(svg,'line',{x1:38,x2:page.w-38,y1:page.h-33,y2:page.h-33,stroke:'#c4d2cb'});
  add(svg,'text',{x:38,y:page.h-19,fill:'#53675e','font-size':9,'font-family':'system-ui, sans-serif'},'SWD Werkbank');
  add(svg,'text',{x:page.w-38,y:page.h-19,fill:'#53675e','font-size':9,'text-anchor':'end','font-family':'system-ui, sans-serif'},
    (index + 1) + ' / ' + count);
  return svg;
}

async function makeJPEG(svg, page) {
  const source = new Blob([xml.serializeToString(svg)], { type:'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(source);
  const image = new Image();
  try {
    await new Promise((ok, fail) => {
      image.onload = ok;
      image.onerror = () => fail(new Error('Das Diagramm konnte nicht für PDF gerendert werden.'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    const scale = 2.45;
    canvas.width = Math.round(page.w * scale);
    canvas.height = Math.round(page.h * scale);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('PDF-Ausgabe ist in diesem Browser nicht verfügbar.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.94));
    if (!blob) throw new Error('Das PDF-Bild konnte nicht gespeichert werden.');
    const data = new Uint8Array(await blob.arrayBuffer());
    const result = { data, w: canvas.width, h: canvas.height, page };
    canvas.width = 1;
    canvas.height = 1;
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Minimal PDF 1.4 container. Each page embeds its high-resolution diagram image.
function pdfContainer(pages) {
  const bytes = [];
  const offsets = [0];
  let total = 0;
  const push = value => {
    const data = typeof value === 'string' ? toBytes.encode(value) : value;
    bytes.push(data);
    total += data.length;
  };
  const object = (id, fields, stream) => {
    offsets[id] = total;
    push(id + ' 0 obj\n' + fields + '\n');
    if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
    push('endobj\n');
  };
  push('%PDF-1.4\n');
  push(new Uint8Array([37,226,227,207,211,10]));
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  object(2,'<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map((_,i) => (3+i*3) + ' 0 R').join(' ') + '] >>');
  pages.forEach(({ data, w, h, page }, index) => {
    const id = 3 + index * 3;
    object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + page.w + ' ' + page.h +
      '] /Resources << /XObject << /Diagram ' + (id+1) + ' 0 R >> >> /Contents ' + (id+2) + ' 0 R >>');
    object(id+1,'<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + data.length + ' >>',data);
    const commands = toBytes.encode('q\n' + page.w + ' 0 0 ' + page.h + ' 0 0 cm\n/Diagram Do\nQ\n');
    object(id+2,'<< /Length ' + commands.length + ' >>',commands);
  });
  const cursor = total;
  push('xref\n0 ' + offsets.length + '\n0000000000 65535 f\r\n');
  offsets.slice(1).forEach(n => push(String(n).padStart(10,'0') + ' 00000 n\r\n'));
  push('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + cursor + '\n%%EOF\n');
  return new Blob(bytes,{type:'application/pdf'});
}

export async function makePDF(drawing, title) {
  const { page, ratio, cuts } = planPages(drawing);
  const pages = [];
  for (const [index, crop] of cuts.entries()) {
    pages.push(await makeJPEG(renderPage(drawing,title,page,crop,ratio,index,cuts.length),page));
  }
  return pdfContainer(pages);
}
