// One symbol per cell. Coordinates are also used by the SVG and PDF renderers.
export const COL = 256, ROW = 144;
export const sides = {top:[0,-1],right:[1,0],bottom:[0,1],left:[-1,0]};
export const snap = ({x,y}) => ({x:Math.round(x/COL)*COL,y:Math.round(y/ROW)*ROW});
export const occupied = (g,p,except) => g.nodes.some(n=>n!==except && n.x===p.x && n.y===p.y);

export function normalizeGrid(g) {
  // Snap old free-form drafts only once. Keep the order of near neighbours
  // even when a pair of shapes was closer than one new grid interval.
  if (!g.grid && g.nodes.length) {
    for (const [axis,step,tolerance] of [['x',COL,42],['y',ROW,33]]) {
      let last=-Infinity,cell=0;
      const origin=Math.min(...g.nodes.map(n=>n[axis]));
      for (const n of [...g.nodes].sort((a,b)=>a[axis]-b[axis])) {
        if (n[axis]-last>tolerance) {
          cell=last===-Infinity ? 0 : Math.max(cell+1,Math.round((n[axis]-origin)/step));
          last=n[axis];
        }
        n[axis]=cell*step;
      }
    }
  }
  g.grid=true;
  const taken=new Set();
  for (const n of g.nodes) {
    Object.assign(n,snap(n));
    while (taken.has(n.x+','+n.y)) n.y+=ROW;
    taken.add(n.x+','+n.y);
  }
  return g;
}

export function port(n,side,offset=0) {
  const [dx,dy]=sides[side];
  const inset=['input','output'].includes(n.type) ? 8.5 : 0;
  return [n.x+dx*(n.w/2-inset+offset),n.y+dy*(n.h/2+offset)];
}

function lane(n,side) {
  const [dx,dy]=sides[side];
  return [n.x+dx*COL/2,n.y+dy*ROW/2];
}
function clean(points) {
  const list=[];
  for(const p of points) {
    const b=list.at(-1),a=list.at(-2);
    if(b && p[0]===b[0] && p[1]===b[1]) continue;
    if(a && ((p[0]===a[0] && a[0]===b[0] && (a[1]-b[1])*(p[1]-b[1])<0) ||
        (p[1]===a[1] && a[1]===b[1] && (a[0]-b[0])*(p[0]-b[0])<0))) list.pop();
    list.push(p);
  }
  return list;
}
function clear(points,boxes,a,b) {
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],[u,v]=points[i];
    if(boxes.some(n=>!(n===a && i===1 || n===b && i===points.length-1) &&
      Math.max(x,u)>n.left && Math.min(x,u)<n.right &&
      Math.max(y,v)>n.top && Math.min(y,v)<n.bottom)) return false;
  }
  return true;
}

// Prefer one bend or a straight line. The final candidates run on cell borders,
// so an arrow can always reach the chosen side without crossing another block.
export function route(a,b,boxes,edge) {
  const dx=b.x-a.x,dy=b.y-a.y;
  const out=edge.fromSide || (dx && (a.type==='decision'||!dy) ? dx<0?'left':'right' :
    dy<0?'top':dy>0?'bottom':'right');
  const into=edge.toSide || (dy>0?'top':dy<0?'bottom':dx>0?'left':dx<0?'right':'top');
  const s=port(a,out),t=port(b,into),p=lane(a,out),q=lane(b,into);
  const x=p[0],y=p[1],u=q[0],v=q[1];
  const horizontal=sides[out][0]!==0, arrivesAcross=sides[into][0]!==0;
  const paths=[[[x,v]],[[u,y]]];
  if(horizontal===arrivesAcross){
    const toward=(z,d,step)=>z+Math.sign(d||1)*step/2;
    if(horizontal) paths.push([[x,toward(y,v-y,ROW)],[u,toward(y,v-y,ROW)]]);
    else paths.push([[toward(x,u-x,COL),y],[toward(x,u-x,COL),v]]);
  }
  const score=points=>points.reduce((d,r,i)=>i?d+Math.abs(r[0]-points[i-1][0])+Math.abs(r[1]-points[i-1][1])+10:d,0);
  const candidates=paths.map(mid=>clean([s,p,...mid,q,t])).sort((l,r)=>score(l)-score(r));
  const points=candidates.find(path=>clear(path,boxes,a,b)) || candidates.at(-1);
  let length=0,label=s;
  for(let i=1;i<points.length;i++){
    const [sx,sy]=points[i-1],[tx,ty]=points[i],len=Math.hypot(tx-sx,ty-sy);
    if(len>length){
      label=[(sx+tx)/2,(sy+ty)/2];
      length=len;
    }
  }
  return {points,label};
}
