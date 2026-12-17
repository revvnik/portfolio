import { COL, ROW, snap, occupied, port, route, sides } from './grid.js';
import { papBox, pathFor } from './graphics.js';
import { bounded, PAP } from './model.js';

// Keep one free cell past each edge. The user can scroll out to that cell,
// place a block there, and continue growing the drawing in any direction.
export function sizeGrid(p,view,keep) {
  const v=p.viewport,w=v.clientWidth,h=v.clientHeight;
  if (!w || !h) return;
  const b=p.drawing.bounds,last=p.bounds;
  const focus=last && [(v.scrollLeft+w/2)/p.zoom+last.x,(v.scrollTop+h/2)/p.zoom+last.y];
  const fit=Math.min((w-26)/b.w,(h-20)/b.h);
  const zoom=view.fit ? bounded(fit,p.fullFit ? .06 : .55,1.12) : view.zoom;
  const width=Math.ceil(Math.max(w/zoom+2*COL,b.w+3*COL));
  const height=Math.ceil(Math.max(h/zoom+2*ROW,b.h+3*ROW));
  const centerX=b.x+b.w/2,centerY=b.y+b.h/2;
  const x=centerX-width/2,y=centerY-height/2;
  p.svg.style.setProperty('--ink-scale',String(bounded(.84/zoom,1,1.42)));
  const plane=p.svg.querySelector('.grid-plane');
  for(const [k,val] of Object.entries({x,y,width,height})) plane.setAttribute(k,val);
  p.svg.setAttribute('viewBox',[x,y,width,height].join(' '));
  p.svg.setAttribute('width',width*zoom);
  p.svg.setAttribute('height',height*zoom);
  const retain=keep && last && !p.recenter && !(view.fit && (zoom!==p.zoom || p.fullFit));
  const [cx,cy]=retain ? focus : [centerX,Math.min(centerY,b.y+h/(2*zoom))];
  v.scrollLeft=(cx-x)*zoom-w/2;
  v.scrollTop=(cy-y)*zoom-h/2;
  p.recenter=false;
  p.bounds={x,y,w:width,h:height};
  p.zoom=zoom;
  p.percentage.textContent=Math.round(zoom*100)+' %';
  const clipped=fit+.02<zoom;
  p.clipping.hidden=!clipped;
  p.instructions.hidden=clipped;
  p.fitControl.classList.toggle('show-caption',clipped);
}

function point(p,e) {
  const m=p.svg.getScreenCTM();
  return new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
}
export function eventCell(p,e) { return snap(point(p,e)); }

function cellHint(p,cell,text,blocked=false) {
  const hint=p.svg.querySelector('.cell-cursor');
  if(!hint) return;
  hint.setAttribute('visibility',cell?'visible':'hidden');
  if (!cell) return;
  hint.setAttribute('transform','translate('+cell.x+' '+cell.y+')');
  hint.classList.toggle('placing',!!text);
  hint.classList.toggle('blocked',blocked);
  hint.querySelector('text').textContent=blocked?'':text||'+';
}

export function bindGrid(p,api) {
  const v=p.viewport;
  let drag=null,skip=false;
  const node=id=>api.graph().nodes.find(n=>n.id===id);
  function hint(cell) {
    const type=api.placing();
    const taken=cell && occupied(api.graph(),cell);
    cellHint(p,taken && !type?null:cell,type?'+ '+PAP[type][0]:'',taken);
  }
  function hoverWire(e) {
    const connection=api.connection(),a=node(connection?.from);
    if(!a) return;
    const target=document.elementFromPoint(e.clientX,e.clientY);
    const el=target?.closest('[data-node]');
    const b=node(el?.dataset.node);
    const valid=b && b!==a && !['title','start'].includes(b.type);
    p.svg.querySelector('.wire-target')?.classList.remove('wire-target');
    p.svg.querySelector('.target-side')?.classList.remove('target-side');
    const side=target?.closest('[data-side]')?.dataset.side;
    let points;
    if(valid) {
      el.classList.add('wire-target');
      if(side) target.closest('[data-side]').classList.add('target-side');
      const {boxes,byId}=p.drawing;
      points=route(byId.get(a.id),byId.get(b.id),boxes,{fromSide:connection.side,toSide:side}).points;
    } else {
      const cursor=point(p,e),from=connection.side||'bottom';
      const box=papBox(a);
      points=[port(box,from),port(box,from,22),[cursor.x,cursor.y]];
    }
    p.svg.querySelector('.wire-preview')?.setAttribute('d',pathFor(points));
    return valid ? {id:b.id,side}:null;
  }
  // Delegate clicks so a repainted SVG can never eat the pointer-up of a drag.
  v.addEventListener('click',e=>{
    if(skip){e.stopImmediatePropagation();skip=false;return;}
    if(e.target.closest('[data-node],[data-edge]')) return;
    e.stopImmediatePropagation();
    if(api.connection()){ api.cancel();return; }
    const cell=eventCell(p,e);
    if(occupied(api.graph(),cell)){ api.clear();return; }
    if(api.placing()) api.insert(api.placing(),cell);
    else api.choose(cell);
  },true);
  v.addEventListener('pointerdown',e=>{
    skip=false;
    const target=e.target.closest('[data-node]');
    if(!target || e.button!==0 || api.connection() || api.placing()) return;
    const n=node(target.dataset.node);
    if(!n) return;
    drag={n,id:e.pointerId,x:e.clientX,y:e.clientY,side:e.target.closest('[data-side]')?.dataset.side};
  });
  v.addEventListener('pointerleave',()=>{
    if(!drag) cellHint(p,null);
    if(!drag && api.connection()) p.svg.querySelector('.wire-preview')?.removeAttribute('d');
  });
  v.addEventListener('pointermove',e=>{
    if(!drag) {
      if(api.connection()) hoverWire(e);
      else if(e.pointerType!=='touch') hint(e.target.closest('[data-node],[data-edge]')?null:eventCell(p,e));
      return;
    }
    if(e.pointerId!==drag.id) return;
    if(!drag.running && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
    if(!drag.running) {
      drag.running=true;
      v.setPointerCapture(e.pointerId);
      if(drag.side) api.begin(drag.n.id,null,drag.side);
    }
    if(drag.side) hoverWire(e);
    else {
      const cell=eventCell(p,e);
      cellHint(p,cell,PAP[drag.n.type][0],occupied(api.graph(),cell,drag.n));
    }
  });
  function drop(e) {
    if(!drag || drag.id!==e.pointerId) return;
    const {running,n,side}=drag;
    drag=null;
    if(!running) return;
    skip=true;
    setTimeout(()=>{skip=false;},0);
    cellHint(p,null);
    const rect=v.getBoundingClientRect();
    const inside=e.type==='pointerup' && e.clientX>=rect.left && e.clientX<=rect.right &&
      e.clientY>=rect.top && e.clientY<=rect.bottom;
    if(side) {
      const result=inside && api.connection() && hoverWire(e);
      if(result) api.finish(result.id,result.side);
      else api.cancel();
    } else if(inside) api.move(n,eventCell(p,e));
  }
  window.addEventListener('pointerup',drop);
  window.addEventListener('pointercancel',drop);
  v.addEventListener('lostpointercapture',drop);
  v.addEventListener('dragover',e=>{
    if(!e.dataTransfer.types.includes('application/x-swd-pap')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect='copy';
    const edge=e.target.closest('[data-edge]');
    if(edge) {cellHint(p,null);return;}
    const cell=eventCell(p,e);
    cellHint(p,cell,'+ Einfügen',occupied(api.graph(),cell));
  });
  v.addEventListener('dragleave',e=>{ if(!v.contains(e.relatedTarget))cellHint(p,null); });
  v.addEventListener('drop',e=>{
    const type=e.dataTransfer.getData('application/x-swd-pap');
    if(!type) return;
    e.preventDefault();
    cellHint(p,null);
    const edge=e.target.closest('[data-edge]');
    if(edge) api.split(edge.dataset.edge,type);
    else api.insert(type,eventCell(p,e));
  });
  // The keyboard cursor operates in cells, including when a pointer is unavailable.
  v.addEventListener('keydown',e=>{
    if(e.target!==v || api.connection())return;
    if(!p.cursor) p.cursor=eventCell(p,{clientX:v.getBoundingClientRect().left+v.clientWidth/2,
      clientY:v.getBoundingClientRect().top+v.clientHeight/2});
    const step=e.key.startsWith('Arrow') && sides[e.key.slice(5).toLowerCase().replace(/^up$/,'top').replace(/^down$/,'bottom')];
    if(step) {
      e.preventDefault();
      p.cursor.x+=step[0]*COL;p.cursor.y+=step[1]*ROW;
      cellHint(p,p.cursor,api.placing()?PAP[api.placing()][0]:'+',occupied(api.graph(),p.cursor));
      p.svg.querySelector('.cell-cursor')?.scrollIntoView({block:'nearest',inline:'nearest'});
    } else if(e.key==='Enter'||e.key===' '){
      e.preventDefault();
      if(api.placing())api.insert(api.placing(),p.cursor);
      else if(!occupied(api.graph(),p.cursor))api.choose(p.cursor);
    }
  });
}
