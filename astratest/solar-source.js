import * as T from "three";
const root=document.createElement("section");
root.id="universe";
const get=id=>document.getElementById("so-"+id);
const icon=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
const btn=(id,label,d)=>'<button class="soCircle" id="so-'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(d)+'</button>';
const picture=document.querySelector(".brand img").src;
root.innerHTML=`
<canvas id="so-canvas" aria-label="Interactive solar system"></canvas>
<div id="so-labels"></div>
<div class="bar">
<button class="home" id="so-home" title="Return to Forma"><img src="${picture}" alt="">Forma<small>Solar System</small></button>
<div id="so-view"><button>Focus</button><button>System</button><button>Top down</button><button>Free flight</button></div>
<div class="soRow"><button id="so-return">Gallery ${icon("M5 19 19 5M6 5h13v13")}</button>
${btn("expand","Fullscreen","M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6")}
${btn("more","Controls and sources","M12 16v-5m0-4v.25 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0")}
</div></div>
<div id="so-info">
<h2 id="so-name"></h2>
<p id="so-kind"></p>
<div><section><small>Mean diameter</small><b id="so-size"></b></section><section><small id="so-year">Orbital period</small><b id="so-period"></b></section></div>
<button id="so-near"></button>
</div>
<div id="so-tools">
${btn("plus","Zoom in (+)","M12 4v16M4 12h16")}
${btn("minus","Zoom out (-)","M4 12h16")}
${btn("center","Reset camera (R)","M4 10a8 8 0 1 1 1 8M4 4v6h6")}
${btn("clean","Hide interface (H)","M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0")}
</div>
<div id="so-deck">
<div id="so-time"><div class="soRow">
${btn("pause","Pause simulation","M8 5v14m8-14v14")}
<select id="so-speed" aria-label="Simulation speed">
<option value="-10">−10 days / s</option><option value="-1">−1 day / s</option>
<option value="0.000011574074">Real time</option><option value="0.000694444">1 min / s</option>
<option value="0.010416667" selected>15 min / s</option><option value="0.04166667">1 hour / s</option>
<option value="1">1 day / s</option><option value="10">10 days / s</option><option value="60">60 days / s</option></select>
<span id="so-day"></span></div>
<span id="so-tip"></span>
<div class="soRow"><button id="so-overlay">Orbits</button><select id="so-scale" aria-label="Distance and size scale"><option value="0">Display scale</option><option value="1">True scale</option></select></div>
</div><div id="so-list"></div></div>
${btn("show","Show controls (H)","M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0")}
<dialog id="so-help"><button id="so-ok" aria-label="Close">${icon("M5 5l14 14m0-14L5 19")}</button>
<h2>Explore the Solar System</h2>
<p>Choose a world below or click one in space. Drag to orbit, scroll to zoom, and press R to reset. Use the arrow keys to visit a neighbor.</p>
<p>In free flight, drag to look around. Fly with W A S D, rise or descend with E and Q, and hold Shift to accelerate. The wheel moves you forward or back.</p>
<p>Space pauses time. H hides the controls. Escape returns to the gallery. Select a speed to change or reverse time.</p>
<p>Display scale compresses distances and enlarges bodies. True scale uses the same units for distances and radii. Most planets then appear smaller than a pixel in the system view. Select one below to visit it.</p>
<p>Approximate planetary paths use <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html" target="_blank" rel="noopener">JPL orbital elements</a>. Lunar motion, spin phases, axial orientation, light and surface relief are illustrative. This is a simulation, not a navigation tool.</p>
<p>Maps by <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a> under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Resized and converted to WebP. Rendered with Three.js.</p></dialog>`;
document.body.append(root);
const gallery=document.getElementById("gallery"),canvas=get("canvas");
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:"high-performance"})}
catch{root.hidden=true;document.getElementById("launch").onclick=()=>alert("Enable WebGL 2 for Solar System.");}
if(renderer) start();
function start(){
const PI=Math.PI,rad=PI/180, V=T.Vector3, clamp=T.MathUtils.clamp;
const world=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.001,20000);
const loader=new T.TextureLoader(),cache={};
function src(name){
 const file=name==="ring"?"ring.png":name+".webp";
 return window.spaceMaps?.[file]||"maps/"+file;
}
function map(name){
 if(cache[name])return cache[name];
 const m=loader.load(src(name));m.wrapS=T.RepeatWrapping;m.anisotropy=4;return cache[name]=m;
}
// Mean diameters, spin in Earth days, obliquity, display radius and distance.
// J2000 elements: semi-major axis, eccentricity, inclination, mean longitude,
// perihelion, node and longitude rate in degrees per Julian century.
const data=[
["Sun","sun","G-type star",1391400,25.38,7.25,4,0,0,0,0,0,0,0,0],
["Mercury","mercury","Terrestrial planet",4879,58.646,.034,.59,8,.387099,.205636,7.005,252.2503,77.4578,48.3308,149472.6741],
["Venus","venus_atmosphere","Terrestrial planet",12104,-243.025,2.64,.92,12,.723336,.006777,3.3947,181.9791,131.6025,76.6798,58517.8154],
["Earth","earth_daymap","Terrestrial planet",12742,.99727,23.44,1,17,1.000003,.016711,0,100.4646,102.9377,0,35999.37245],
["Moon","moon","Natural satellite of Earth",3474.8,27.3217,6.68,.273,2.5,.0025696,.0549,5.145,218.316,83.35,125.04,481267.88],
["Mars","mars","Terrestrial planet",6779,1.02596,25.19,.73,23,1.52371,.093394,1.8497,-4.5534,-23.9436,49.5595,19140.30268],
["Jupiter","jupiter","Gas giant",139820,.41354,3.13,2.7,33,5.202887,.048386,1.3044,34.3964,14.7285,100.474,3034.74613],
["Saturn","saturn","Gas giant",116460,.444,26.73,2.27,45,9.536676,.053862,2.486,49.9542,92.599,113.662,1222.49362],
["Uranus","uranus","Ice giant",50724,-.71833,82.23,1.61,58,19.18916,.047257,.773,313.2381,170.954,74.017,428.48203],
["Neptune","neptune","Ice giant",49244,.67125,28.32,1.55,71,30.06992,.00859,1.77,-55.12003,44.965,131.784,218.45945]
];
const startDate=Date.UTC(2000,0,1,12),day=86400000;
let days=(Date.now()-startDate)/day,real=false,mode=0,selected=3,paused=matchMedia("(prefers-reduced-motion: reduce)").matches,overlay=false;
const initialDay=days;
let width,height,active=false,id,stamp=0,az=0,el=.14,distance=1,goal=1,flight=null,near=false,look=new T.Euler(0,0,0,"YXZ"),offset=0;
const center=new V(),keys=new Set(),ray=new T.Raycaster();
const vertex=`
 varying vec2 tex;
 varying vec3 normalW,wp;
 void main(){
   tex=uv;
   vec4 p=modelMatrix*vec4(position,1.);
   normalW=normalize(mat3(modelMatrix)*normal);
   wp=p.xyz;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const fragment=`
 varying vec2 tex;varying vec3 normalW,wp;
 uniform sampler2D col,clouds,night;
 uniform vec3 light,atmo;
 uniform float shift,bump;
 uniform int body;
 void main(){
   vec3 N=normalize(normalW),V=normalize(cameraPosition-wp);
   vec3 base=texture2D(col,tex).rgb;
   float facing=max(0.,dot(N,V));
   float edge=pow(1.-facing,3.);
   float mu=dot(N,light);
   float illum=pow(max(0.,mu),.53);
   vec3 day=base;
   if(body==0){
      vec3 hot=base*vec3(1.48,1.23,.86);
      gl_FragColor=vec4(hot*(.75+.39*sqrt(facing)),1.);
      return;
   }
   if(bump>0.){
      float a=dot(texture2D(col,tex+vec2(.00033,0.)).rgb-base,vec3(.333));
      float b=dot(texture2D(col,tex+vec2(0.,.00065)).rgb-base,vec3(.333));
      vec3 east=normalize(cross(N,vec3(0.,1.,0.)));
      vec3 nm=normalize(N+bump*(a*east+b*cross(east,N)));
      illum=pow(max(0.,dot(nm,light)),.64)*smoothstep(-.06,.04,mu);
   }
   vec3 city=vec3(0.);
   if(body==3){
      vec2 uv=tex+vec2(shift,0.);
      float c=texture2D(clouds,uv).r;
      float shadow=texture2D(clouds,uv+vec2(.001,.001)).r;
      float ocean=smoothstep(.03,.19,base.b-base.r);
      day=base*vec3(.98,1.08,1.15)*(1.-shadow*.33);
      day+=vec3(.68,.73,.77)*ocean*pow(max(0.,dot(reflect(-light,N),V)),38.);
      day=mix(day,vec3(1.),min(1.,pow(c,.83)*1.23));
      city=texture2D(night,tex).rgb*vec3(1.05,.81,.56)*(1.-.75*c)*(1.-smoothstep(-.25,.04,mu));
   }
   vec3 result=day*(.037+illum*1.14)+city;
   float dusk=smoothstep(-.23,.32,mu);
   result+=atmo*(edge*.93+pow(1.-facing,1.6)*.24)*(.08+.92*dusk);
   if(body==3)result+=vec3(.03,.114,.23)*smoothstep(-.15,.22,mu)*(1.-smoothstep(.0,.45,mu));
   gl_FragColor=vec4(result,1.);
 }`;
const sphere=new T.SphereGeometry(1,192,128);
const space=new T.Mesh(new T.SphereGeometry(12000,80,40),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{sky:{value:map("stars_milky_way")}},vertexShader:vertex,fragmentShader:`
varying vec2 tex; uniform sampler2D sky;
void main(){vec3 c=texture2D(sky,tex).rgb;gl_FragColor=vec4(c*vec3(.57,.67,.87)+vec3(.005,.009,.023),1.);}`}));
space.rotation.z=.51;space.renderOrder=-10;world.add(space);
let points=[];
for(let i=0;i<8000;i++)points.push(...new V().randomDirection().multiplyScalar(9000).toArray());
const stars=new T.Points(new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(points,3)),new T.PointsMaterial({color:0xbacdfa,size:1.22,sizeAttenuation:false,transparent:true,opacity:.58,depthWrite:false}));
world.add(stars);
const atmospheres=[[1,.32,.04],[0,0,0],[1,.65,.3],[.17,.54,1.12],[0,0,0],[.5,.17,.06],[.24,.19,.16],[.27,.23,.17],[.15,.55,.72],[.13,.33,.79]];
const planets=data.map((row,i)=>{
 const [name,texture,type,diameter,spin,tilt]=row;
 const group=new T.Group();world.add(group);group.rotation.z=tilt*rad;
 const L=new V(1,0,0);
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
 uniforms:{col:{value:map(texture)},light:{value:L},atmo:{value:new V(...atmospheres[i])},body:{value:i},
 clouds:{value:i===3?map("earth_clouds"):null},night:{value:i===3?map("earth_nightmap"):null},
 shift:{value:0},bump:{value:[1,4,5].includes(i)?1.28:0}}});
 const mesh=new T.Mesh(sphere,material);group.add(mesh);
 if(i===6||i===7)mesh.scale.y=i===6?.936:.91;
 if(atmospheres[i][0]){
 const halo=new T.Mesh(sphere,new T.ShaderMaterial({side:T.BackSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
 uniforms:{light:{value:L},hue:{value:new V(...atmospheres[i])},id:{value:i}},vertexShader:vertex,
 fragmentShader:`varying vec3 normalW,wp;uniform vec3 hue,light;uniform int id;
 void main(){
 vec3 N=normalize(normalW),V=normalize(cameraPosition-wp);
 float a=abs(dot(N,V));
 float s=id==0?1.:smoothstep(-.29,.35,dot(normalize(N+a*V),light));
 gl_FragColor=vec4(hue*(.05+s)*pow(min(1.,a*2.85),7.)*.88,1.);}`}));
 halo.scale.copy(mesh.scale).multiplyScalar(1.065);group.add(halo);
 }
 if(i===7){
 const geo=new T.RingGeometry(1.16,2.36,360,1);
 const pos=geo.attributes.position;
 for(let j=0;j<pos.count;j++)geo.attributes.uv.setXY(j,(Math.hypot(pos.getX(j),pos.getY(j))-1.16)/1.2,.5);
 const rings=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,
 uniforms:{ring:{value:map("ring")},light:{value:L}},vertexShader:`varying vec2 tex;varying vec3 P;
 void main(){tex=uv;P=mat3(modelMatrix)*position/length(modelMatrix[0].xyz);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform sampler2D ring;uniform vec3 light;varying vec2 tex;varying vec3 P;
 void main(){vec4 c=texture2D(ring,tex);float shadow=dot(P,light)<0.?smoothstep(.92,1.,length(cross(P,light))):1.;
 gl_FragColor=vec4(c.rgb*(.13+.95*shadow),c.a);}`}));
 rings.rotation.x=-PI/2;group.add(rings);
 }
 const label=document.createElement("button"),item=document.createElement("button");
 label.textContent=name;item.innerHTML="<i></i>"+name;
 item.firstChild.style.backgroundImage='url("'+src(texture)+'")';
 get("labels").append(label);get("list").append(item);
 item.onclick=label.onclick=()=>focus(i);
 const path=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x9ab5db,transparent:true,opacity:.35,depthWrite:false}));world.add(path);
 return {row,name,type,diameter,spin,group,mesh,L,label,item,path,pos:group.position};
});
const sunDisc=document.createElement("canvas");sunDisc.width=sunDisc.height=512;
const ctx=sunDisc.getContext("2d"),grad=ctx.createRadialGradient(256,256,0,256,256,256);
for(const [x,c] of [[0,"#ffffff"],[.125,"#ffdf84ce"],[.155,"#ff9b2666"],[.26,"#fd741125"],[.55,"#fe681409"],[1,"#ff690000"]])grad.addColorStop(x,c);
ctx.fillStyle=grad;ctx.fillRect(0,0,512,512);
const glow=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(sunDisc),blending:T.AdditiveBlending,depthWrite:false,transparent:true}));
world.add(glow);
// Solve Kepler's equation, then rotate from the orbital plane to the ecliptic.
function orbit(b,angle){
 const [,,,,,,,,au,e,inc,lon,peri,node,rate]=b.row;
 if(!au)return new V();
 if(angle===undefined){
 const M=((lon+rate*days/36525-peri)%360)*rad;
 angle=M;for(let i=0;i<6;i++)angle-=(angle-e*Math.sin(angle)-M)/(1-e*Math.cos(angle));
 }
 return new V(Math.cos(angle)-e,0,-Math.sqrt(1-e*e)*Math.sin(angle)).multiplyScalar(b.a)
 .applyAxisAngle(new V(0,1,0),(peri-node)*rad).applyAxisAngle(new V(1,0,0),inc*rad).applyAxisAngle(new V(0,1,0),node*rad);
}
function scales(){
 planets.forEach(b=>{
 b.r=real?b.diameter/2991957.414:b.row[6];
 b.a=real?b.row[8]*100:b.row[7];
 b.group.scale.setScalar(b.r);
 b.path.geometry.dispose();b.path.geometry=new T.BufferGeometry().setFromPoints(Array.from({length:361},(_,i)=>orbit(b,i*rad)));
 });
 glow.scale.setScalar(planets[0].r*8);update();
}
function update(){
 planets.forEach((b,i)=>{
 b.pos.copy(orbit(b));
 if(i===4){b.pos.add(planets[3].pos);b.path.position.copy(planets[3].pos)}
 b.L.copy(b.pos).negate().normalize();
 b.mesh.rotation.y=2*PI*((days/b.spin)%1)+1.2;
 if(i===3)b.mesh.rotation.y=Math.atan2(b.L.x,b.L.z)+.94-PI/2-.45+2*PI*((days-initialDay)/b.spin);
 if(i===3)b.mesh.material.uniforms.shift.value=(days*.034)%1;
 });
}
function size(){
 width=innerWidth;height=innerHeight;
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.75,Math.sqrt(4500000/(width*height))));
 renderer.setSize(width,height,false);
 camera.aspect=width/height;
}
function ui(){
 const b=planets[selected];
 get("info").hidden=mode!==0;root.classList.toggle("closeup",mode===0&&near);
 get("name").textContent=b.name;
 get("kind").textContent=b.type;
 get("size").textContent=b.diameter.toLocaleString("en-US")+" km";
 get("year").textContent=selected?"Orbital period":"Rotation period";
 const period=selected?360*36525/b.row[14]:b.spin;
 get("period").textContent=period>900?(period/365.25).toFixed(2)+" years":period.toFixed(2)+" days";
 get("near").innerHTML=icon(near?"M4 12h16":"M12 4v16M4 12h16")+(near?"Full view":"Close-up");
 get("tip").textContent=mode===3?"WASD to fly  ·  Q / E altitude  ·  Shift to boost  ·  Drag to look":"Drag to orbit   ·   Scroll to zoom";
 get("overlay").textContent=overlay?"Hide orbits":"Show orbits";
 planets.forEach((b,i)=>b.item.classList.toggle("on",i===selected&&mode===0));
 Array.from(get("view").children).forEach((el,i)=>el.classList.toggle("on",mode===i));
}
function direction(){
 return new V(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
}
function aimCamera(instant=false){
 const b=planets[selected],system=mode===1||mode===2;
 az=system?.31:Math.atan2(b.L.x,b.L.z)+.94;
 el=system?(mode===2?PI/2-.0001:.63):(selected===7?.17:.14);
 if(!system&&selected===7)el=.22;
 goal=system?(real?(mode===1?8500:12400):(mode===1?203:282))*Math.max(1,1.46/camera.aspect):b.r*(selected===7?6.75:4.22);
 near=false;
 if(instant||matchMedia("(prefers-reduced-motion: reduce)").matches){
 flight=null;center.copy(system?new V():b.pos);distance=goal;
 }else{
 flight={start:performance.now(),from:camera.position.clone(),target:center.clone(),shift:offset};
 }
 ui();
}
function focus(i,instant=false){
 if(mode!==0&&Math.abs(+get("speed").value)>=1)get("speed").value="0.010416667";
 mode=0;selected=i;overlay=false;aimCamera(instant);
}
function setMode(m){
 if(m===0)return focus(selected);
 if(m===3){
 flight=null;mode=3;look.setFromQuaternion(camera.quaternion,"YXZ");overlay=false;ui();return;
 }
 if(mode===0&&get("speed").value==="0.010416667")get("speed").value="1";
 mode=m;overlay=true;aimCamera();
}
function zoom(f){
 if(mode===3){move(new V(0,0,Math.log(f)*nearest()*.77));return}
 const b=planets[selected];
 goal=clamp(goal*f,mode===0?b.r*1.075:planets[0].r*1.25,real?17500:620);
 near=mode===0&&goal<b.r*2.8;ui();
}
function nearest(){return Math.max(.00001,Math.min(...planets.map(b=>camera.position.distanceTo(b.pos)-b.r)))}
function avoid(p){
 for(const b of planets){
 const delta=p.clone().sub(b.pos);
 if(delta.length()<b.r*1.024)p.copy(b.pos).add(delta.normalize().multiplyScalar(b.r*1.024));
 }
}
function move(v){camera.position.add(v.applyQuaternion(camera.quaternion));avoid(camera.position)}
function tick(t){
 if(!active)return;
 const dt=clamp((t-stamp)/1000,0,.066);stamp=t;
 if(!paused)days+=dt*Number(get("speed").value);
 update();
 const b=planets[selected];
 let sx=0,sy=-.056;
 const chase=1-Math.exp(-dt*9);
 if(mode===3){
 sy=0;
 camera.quaternion.setFromEuler(look);
 const step=dt*nearest()*(keys.has("shift")?2.45:.58);
 const k=x=>Number(keys.has(x));
 move(new V(k("d")-k("a"),k("e")-k("q"),k("s")-k("w")).normalize().multiplyScalar(step));
 center.copy(camera.position).add(camera.getWorldDirection(new V()).multiplyScalar(nearest()));
 }else{
 const target=mode===0?b.pos:new V();
 distance+=(goal-distance)*chase;
 if(mode===0)sx=.107;
 if(flight){
 const f=clamp((t-flight.start)/1450,0,1),q=f*f*(3-2*f);
 const advance=1-Math.pow(1-q,2);
 center.lerpVectors(flight.target,target,advance);
 const final=direction().multiplyScalar(goal).add(target);
 camera.position.lerpVectors(flight.from,final,q);
 camera.position.y+=Math.sin(q*PI)*flight.from.distanceTo(final)*.14;
 offset=flight.shift+(sx-flight.shift)*q;
 if(f>=1){flight=null;distance=goal}
 }else{
 center.copy(target);
 camera.position.copy(direction().multiplyScalar(distance)).add(center);
 offset+=(sx-offset)*chase;
 }
 avoid(camera.position);
 camera.lookAt(center);
 }
 if(mode===3)offset*=1-chase;
 camera.near=Math.max(.000001,Math.min(1,nearest()*.09));camera.far=real?30000:16000;
 camera.setViewOffset(width,height,-offset*width,-sy*height,width,height);
 camera.updateMatrixWorld();
 stars.position.copy(camera.position);space.position.copy(camera.position);
 glow.scale.setScalar(Math.max(planets[0].r*8,real?camera.position.length()*.023:0));
 const isolated=mode===0&&!overlay&&distance<b.r*8;
 glow.visible=!isolated||selected===0;
 const boxes=[];
 planets.forEach((p,i)=>{
 p.group.visible=!isolated||i===selected;
 p.path.visible=overlay&&i>0;
 const proj=p.pos.clone().project(camera);
 const x=(.5+.5*proj.x)*width,y=(.5-.5*proj.y)*height;
 const r=p.r*height/(.767*camera.position.distanceTo(p.pos));
 const shown=overlay&&!(i===4&&mode!==0&&distance>100)&&proj.z<1&&proj.z>-1&&x>30&&x<width-30&&y>65&&y+r<height*.78&&r<height*.3;
 p.label.hidden=!shown;
 if(shown){
 let py=y+r+5;
 while(boxes.some(([a,b])=>Math.abs(a-x)<72&&Math.abs(b-py)<26))py+=26;
 boxes.push([x,py]);p.label.style.left=x+"px";p.label.style.top=py+"px";
 }
 });
 const date=new Date(startDate+days*day);
 const label=date.toISOString().slice(0,10)+"  "+date.toISOString().slice(11,16)+" UTC";if(get("day").textContent!==label)get("day").textContent=label;
 renderer.render(world,camera);
 id=requestAnimationFrame(tick);
}
let drag;
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId);
 drag={x:e.clientX,y:e.clientY,moved:0};
};
canvas.onpointermove=e=>{
 if(!drag)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
 drag.moved+=Math.abs(dx)+Math.abs(dy);
 if(mode===3){look.y-=dx*.003;look.x=clamp(look.x-dy*.003,-1.56,1.56)}
 else{
 const rate=.005*Math.min(1,Math.max(.06,distance/planets[selected].r-1));
 az-=dx*rate;el=clamp(el+dy*rate,-1.56,1.56);
 if(mode===2){mode=1;ui()}
 }
};
canvas.onpointerup=e=>{
 if(drag&&drag.moved<5){
 ray.setFromCamera({x:e.clientX/width*2-1,y:1-e.clientY/height*2},camera);
 const hit=ray.intersectObjects(planets.filter(b=>b.group.visible).map(p=>p.mesh),false)[0];
 if(hit){const i=planets.findIndex(p=>p.mesh===hit.object);if(mode===0&&selected===i)get("near").click();else focus(i)}
 }
 drag=null;
};
canvas.onlostpointercapture=()=>drag=null;
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*.0018,-.4,.4)))};
get("near").onclick=()=>{near=!near;goal=planets[selected].r*(near?1.39:selected===7?6.75:4.22);ui()};
get("plus").onclick=()=>zoom(.67);
get("minus").onclick=()=>zoom(1.5);
get("center").onclick=()=>{if(mode===3)focus(selected);else aimCamera()};
get("overlay").onclick=()=>{overlay=!overlay;ui()};
get("scale").onchange=()=>{real=get("scale").value==="1";scales();if(mode===3)mode=1;aimCamera(true)};
get("pause").onclick=()=>{
 paused=!paused;get("pause").innerHTML=icon(paused?"M6 4v16l13-8Z":"M8 5v14m8-14v14");
 get("pause").title=paused?"Resume simulation":"Pause simulation";
 get("pause").setAttribute("aria-label",get("pause").title);
};
if(paused){paused=false;get("pause").click()}
Array.from(get("view").children).forEach((el,i)=>el.onclick=()=>setMode(i));
get("expand").onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
get("more").onclick=()=>get("help").showModal();
get("ok").onclick=()=>get("help").close();
get("clean").onclick=get("show").onclick=()=>{get("show").hidden=!root.classList.toggle("clean")};
get("show").hidden=true;
function open(on){
 active=on;root.hidden=!on;gallery.inert=on;
 document.body.classList.toggle("space-open",on);
 cancelAnimationFrame(id);keys.clear();
 if(on){size();stamp=performance.now();tick(stamp)}
 else{window.dispatchEvent(new Event("resize"))}
}
get("home").onclick=get("return").onclick=()=>open(false);
document.getElementById("launch").onclick=()=>open(true);
window.addEventListener("resize",size);
root.querySelectorAll("select").forEach(s=>s.addEventListener("change",()=>s.blur()));
window.addEventListener("keydown",e=>{
 if(!active||get("help").open||e.metaKey||e.ctrlKey||e.altKey||e.target.tagName==="SELECT")return;
 const k=e.key.toLowerCase();keys.add(k);
 if(e.repeat)return;
 if(k==="escape"){if(root.classList.contains("clean"))get("show").click();else open(false)}
 if(k===" "){e.preventDefault();get("pause").click()}
 if(k==="h")get("clean").click();
 if(k==="r")get("center").click();
 if(k==="+"||k==="=")zoom(.7);
 if(k==="-")zoom(1.4);
 if(k==="arrowleft"||k==="arrowright")focus((selected+(k==="arrowleft"?9:1))%10);
});
window.addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));
window.addEventListener("blur",()=>keys.clear());
size();scales();focus(3,true);offset=.107;open(true);
}
