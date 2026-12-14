"use strict";

// Afterglow is a second, independent instrument. A stroke becomes the spine
// of a moving bundle of filaments. One circuit is one bar of music.
(() => {
  const sky = $("sky"),
    hint = $("artHint").querySelector("span");
  const cycle = 6,
    tau = Math.PI * 2;
  let gl,
    program,
    locations,
    buffer,
    gfx,
    timer,
    last = 0,
    time = 0;
  let paths = [],
    pen,
    color = 0,
    motion = true,
    oldMotion,
    seed = 0,
    savedHint;
  let mx = 0,
    my = 0,
    lookX = 0,
    lookY = 0;
  let warp = 0,
    targetWarp = 0,
    dissolve = 0;

  const palettes = [
    [
      [0.3, 0.38, 1],
      [0.28, 0.86, 1],
      [0.75, 0.28, 1],
      [1, 0.36, 0.25],
      [1, 0.78, 0.42],
    ],
    [
      [1, 0.09, 0.28],
      [1, 0.32, 0.07],
      [1, 0.83, 0.26],
      [1, 0.26, 0.45],
      [0.64, 0.08, 1],
    ],
    [
      [0.11, 0.22, 1],
      [0.06, 0.92, 0.78],
      [0.52, 1, 0.71],
      [0.08, 0.61, 1],
      [0.27, 0.13, 1],
    ],
  ];

  const vert = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    uniform vec2 screen, look;
    uniform float t, ratio, hue, phase, gain, warp, scatter;
    uniform highp int mode, seed;
    uniform vec3 colors[5];
    out vec4 light;
    const float tau=6.2831853;
    float hash(float n) {
      vec3 p=fract(vec3(n)*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    vec3 palette(float n){
      float i=fract(n)*5.;
      return mix(colors[int(i)], colors[(int(i)+1)%5],smoothstep(0.,1.,fract(i)));
    }
    void main(){
      float id=float(gl_InstanceID);
      float v=float(gl_VertexID);
      float a=hash(id*57.63+3.);
      float b=hash(id*21.81+1.);
      float c=hash(v+id*418.1);
      float d=hash(v*5.2-id*41.);
      float size=min(screen.x,screen.y);
      bool portrait=screen.x<screen.y;
      if(mode==3){
        vec2 st=vec2(c,d)*2.12-1.06;
        float z=hash(v+257.);
        st=rot(.36*warp*z)*st*(1.+warp*z*.42);
        st+=.025*z*(look+vec2(sin(t*.13+v),cos(v+t*.14)));
        gl_Position=vec4(st,0.,1.);
        gl_PointSize=(.6+pow(z,8.)*2.9)*ratio;
        light=vec4(.64,.66,1.,.1+z*.55*(.6+.4*sin(t*1.6+v)));
        return;
      }
      float u=point.z;
      float angle=tau*u;
      float l=a*2.-1.;
      float q=angle*3.+t*.42;
      float f=angle*2.+t*.16;
      vec3 p;
      float spread;
      vec2 center=screen*.5;
      if(seed>=0){
        // Three closed spatial curves inspired by the gallery pieces.
        if(seed==0) {
          float radius=.765+.25*cos(q+.4);
          p=vec3(cos(f)*radius,sin(f)*radius,.53*sin(q));
        } else if(seed==1){
          float petal=.69+.31*sin(angle*5.+t*.42);
          p=vec3(petal*cos(angle),petal*sin(angle),.4*cos(5.*angle+t*.42));
        } else {
          p=vec3(.94*sin(angle),.57*sin(2.*angle+.42*sin(t*.4)),.62*cos(angle));
        }
        p.yz=rot(.46+.22*cos(t*.27)+look.y*.36)*p.yz;
        p.xz=rot(.1+.28*sin(t*.25)+look.x*.4)*p.xz;
        p.xy=rot(.28+.13*sin(t*.29))*p.xy;
        if(portrait) p.xy=vec2(-p.y,p.x);
        vec2 bounds=portrait?vec2(.385,.282):vec2(.335,.337);
        p.xy*=min(screen*bounds,vec2(size*.61));
        p.z*=size*.33;
        spread=size*.127;
        if(portrait)center.y*=1.08;
      } else {
        p=vec3((point.xy-.5)*screen,0.);
        spread=size*.069;
        p.z+=spread*sin(angle*1.4+t+hue*12.);
      }
      // A folded ribbon with a fine, rippling edge and a looser dust layer.
      float twist=angle*4.+t*.65+1.6*sin(angle*3.-t*.32)+hue*7.;
      float width=spread*(.59+.36*sin(angle*5.+t*.34)+.18*cos(angle*3.-t*.34));
      vec3 axis=vec3(cos(twist),sin(twist),sin(twist*.5));
      float ridge=sin(5.*l+q*2.-t)*.20+sin(11.*l+f+t)*.075;
      p+=width*(l*axis+ridge*vec3(-axis.y,axis.x,0.));
      p.xy+=spread*(b-.5)*.045*vec2(cos(q*2.+t),sin(q*3.-t));
      p.xy+=(seed<0 ? .12:.035)*spread*vec2(sin(q+t),cos(f*2.-t));
      float head=fract(phase-u+1.);
      float spark=exp(-head*38.);
      float glint=pow(.5+.5*cos(angle*3.-t*1.6+3.*l),7.);
      float depth=1.+p.z/size*.36;
      float lum=.14+.74*a*a+.14*glint+.2*spark;
      vec3 col=palette(u+.042*sin(t*.3)+.09*l+hue);
      col=col*col*.85+.15*col;
      col+=vec3(.46,.43,.38)*spark;
      vec2 xy=p.xy*depth;
      float radius=length(xy)/size;
      float fall=warp*(1.9-radius);
      xy=rot(fall*10.+warp*((a-.5)*.8+t*1.22))*xy*mix(1.,.64+.25*a,warp);
      xy+=warp*size*.065*(b-.5)*vec2(cos(q*2.+t),sin(q*2.+t));
      xy*=1.+scatter*(1.85+1.6*b);
      float spinHue=warp*.42;
      col=mix(col,palette(a*.45+u*.36+t*.23),spinHue);
      if(mode==0 && scatter>.01) xy+=scatter*size*(b-.5)*.24*axis.xy;
      if(mode==0){
        light=vec4(col,gain*lum*depth*.14*(1.-warp*.68));
      }else if(mode==1){
        float scatter=pow(c,3.);
        xy+=spread*scatter*(.42+.45*glint)*vec2(cos(d*tau+t*.24),sin(d*tau+t*.24));
        gl_PointSize=(.68+2.35*pow(hash(v-13.*id),9.)+spark*1.8)*ratio;
        light=vec4(col+vec3(.14)*c,gain*(.16+.81*d)*depth*(1.+1.2*warp));
      }else {
        gl_PointSize=ratio*spread*(.68+1.1*b);
        light=vec4(col,gain*(.064+.112*spark)*(1.-warp*.54));
      }
      gl_Position=vec4((center+xy)/screen*2.-1.,0.,1.);
    }`;
  const frag = `#version 300 es
    precision highp float;
    in vec4 light;
    uniform highp int mode;
    out vec4 rgba;
    void main(){
      float intensity=light.a;
      if(mode!=0){
        vec2 r=gl_PointCoord*2.-1.;
        float rr=dot(r,r);
        intensity*=mode==2?exp(-rr*4.):max(0.,1.-rr);
      }
      rgba=vec4(light.rgb*intensity,1.);
    }`;
  function init() {
    gl = sky.getContext("webgl2", { alpha: false, antialias: true, preserveDrawingBuffer: true });
    if (!gl) {
      gfx = sky.getContext("2d");
      return;
    }
    program = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    locations = {};
    for (const key of [
      "screen",
      "look",
      "t",
      "ratio",
      "hue",
      "phase",
      "gain",
      "warp",
      "scatter",
      "mode",
      "seed",
      "colors",
    ])
      locations[key] = gl.getUniformLocation(program, key);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(0.014, 0.012, 0.046, 1);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  }
  function fit() {
    if (!inside) return;
    const scale = Math.min(2, Math.max(1.3, devicePixelRatio), Math.sqrt(3100000 / (w * h)));
    sky.width = Math.round(w * scale);
    sky.height = Math.round(h * scale);
    if (gl) gl.viewport(0, 0, sky.width, sky.height);
    draw();
  }
  const starter = new Float32Array(3 * 901);
  for (let i = 0; i < 901; i++) starter[i * 3 + 2] = i / 900;
  function paint(data, id, phase, hue) {
    const u = locations;
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.uniform1i(u.seed, id);
    gl.uniform1f(u.phase, phase);
    gl.uniform1f(u.hue, hue);
    gl.uniform1f(u.warp, warp);
    gl.uniform1f(u.scatter, id < 0 ? 0 : dissolve);
    gl.uniform1f(u.gain, id < 0 ? 0.91 : 1 - dissolve);
    const quality = id < 0 ? Math.max(0.32, 1 - paths.length * 0.065) : 1;
    for (const [mode, count] of [
      [2, 3],
      [0, 130],
      [1, 56],
    ]) {
      gl.uniform1i(u.mode, mode);
      const stride = mode === 2 ? 5 : 1;
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12 * stride, 0);
      gl.drawArraysInstanced(
        mode === 0 ? gl.LINE_STRIP : gl.POINTS,
        0,
        Math.ceil(data.length / (3 * stride)),
        Math.ceil(count * quality),
      );
    }
  }
  function draw() {
    if (!inside) return;
    const scale = sky.width / w;
    if (gfx) {
      paintFlat(scale);
      return;
    }
    const u = locations;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.screen, w, h);
    gl.uniform2f(u.look, lookX, lookY);
    gl.uniform1f(u.ratio, scale);
    gl.uniform1f(u.t, time);
    gl.uniform3fv(u.colors, palettes[color].flat());
    gl.uniform1i(u.mode, 3);
    gl.disableVertexAttribArray(0);
    gl.drawArrays(gl.POINTS, 0, Math.round((w * h) / 370));
    gl.enableVertexAttribArray(0);
    if (!paths.length || dissolve < 1) paint(starter, seed, (time / cycle) % 1, 0);
    for (const path of paths) paint(path.data, -1, ((time - path.start) / cycle) % 1, path.hue);
  }
  function frame() {
    cancelAnimationFrame(timer);
    if (!inside) return;
    const wall = now(),
      dt = Math.min(0.25, wall - last);
    last = wall;
    warp += (targetWarp - warp) * (1 - Math.exp(-dt * 5.7));
    if (Math.abs(warp - targetWarp) < 0.001) warp = targetWarp;
    if (motion) {
      dissolve = clamp(dissolve + (paths.length ? 1 : -1) * dt * 1.76, 0, 1);
      time += dt;
      lookX += (mx - lookX) * dt * 3;
      lookY += (my - lookY) * dt * 3;
      for (const path of paths) {
        const pos = (time - path.start) % cycle;
        const beat = Math.floor(pos * 2);
        if (path !== pen && beat !== path.beat && time - path.start > 0.28) {
          const index = Math.min(path.notes.length - 1, Math.floor((beat * path.notes.length) / 12));
          if (index !== path.lastNote || beat === 0) {
            playPoint(path.notes[index]);
            path.lastNote = index;
          }
        }
        path.beat = beat;
      }
    }
    draw();
    if (motion || warp !== targetWarp) timer = requestAnimationFrame(frame);
  }
  function playPoint([x, y]) {
    audio?.chime(clamp(y, 0, 1), x * 2 - 1);
  }
  function updateTools() {
    $("undo").disabled = !paths.length;
    hint.textContent =
      (paths.length ? "Draw another stroke" : "Drag to draw") + (gl ? "  ·  Hold space to warp" : "");
  }
  function reset() {
    paths = [];
    pen = null;
    dissolve = 0;
    updateTools();
    draw();
  }
  function toggleMotion() {
    gallery.classList.toggle("paused", !motion);
    $("pause").title = motion ? "Pause motion" : "Play motion";
    $("pause").setAttribute("aria-label", $("pause").title);
    frame();
  }
  function enter() {
    if (inside) return;
    if (!program && !gfx) init();
    inside = true;
    oldMotion = playing;
    cancelAnimationFrame(raf);
    gallery.classList.add("night");
    for (const id of ["sky", "back", "tools", "artHint", "save", "pause"]) $(id).hidden = false;
    if (seed !== scene) {
      paths = [];
      color = scene;
    }
    seed = scene;
    motion = !reduced.matches;
    dissolve = paths.length ? 1 : 0;
    warp = targetWarp = 0;
    $("color").querySelector("i").style.filter = "hue-rotate(" + color * 120 + "deg)";
    $("pause").onclick = () => {
      motion = !motion;
      toggleMotion();
    };
    updateTools();
    fit();
    toggleMotion();
    sky.tabIndex = -1;
    sky.focus({ preventScroll: true });
    audio?.chime(0.45, 0);
  }
  function exit() {
    inside = false;
    pen = null;
    cancelAnimationFrame(timer);
    gallery.classList.remove("night");
    for (const id of ["sky", "back", "tools", "artHint", "save"]) $(id).hidden = true;
    $("pause").hidden = !live;
    $("pause").onclick = () => setPlaying(!playing);
    setPlaying(oldMotion);
    $("portal").focus({ preventScroll: true });
  }
  $("portal").onclick = enter;
  canvas.addEventListener("dblclick", enter);
  gallery.addEventListener("click", (e) => {
    if (inside && e.detail > 0 && e.target.closest("button")) sky.focus({ preventScroll: true });
  });
  $("back").onclick = exit;
  $("color").onclick = () => {
    color = (color + 1) % 3;
    $("color").querySelector("i").style.filter = "hue-rotate(" + color * 120 + "deg)";
    audio?.chime(color / 3, 0);
    draw();
  };
  $("reset").onclick = reset;
  $("undo").onclick = () => {
    paths.pop();
    pen = null;
    if (!paths.length) dissolve = 0;
    updateTools();
    draw();
  };
  $("save").onclick = () => {
    draw();
    const a = document.createElement("a");
    a.download = "Forma-Afterglow.png";
    a.href = sky.toDataURL("image/png");
    a.click();
    clearTimeout(savedHint);
    hint.textContent = "Image captured";
    savedHint = setTimeout(updateTools, 1500);
  };
  window.addEventListener("resize", fit);
  reduced.addEventListener("change", () => {
    if (!inside) return;
    motion = !reduced.matches;
    oldMotion = motion && live;
    targetWarp = warp = 0;
    toggleMotion();
  });
  window.addEventListener("keydown", (e) => {
  if(document.body.classList.contains("space-open"))return;
    if (!inside) {
      if (e.key.toLowerCase() === "g" && !e.metaKey && !e.ctrlKey && !$("notes").matches(":popover-open"))
        enter();
      return;
    }
    if (e.key === "Escape") exit();
    if (e.code === "Space" && gl && e.target.tagName !== "BUTTON") {
      e.preventDefault();
      if (!e.repeat) {
        targetWarp = 1;
        audio?.chime(0.05, 0);
        if (reduced.matches) warp = 1;
        frame();
      }
    }
    if (e.key.toLowerCase() === "z" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      $("undo").click();
    }
  });
  function relax() {
    if (!inside || !targetWarp) return;
    targetWarp = 0;
    if (reduced.matches) warp = 0;
    audio?.chime(0.9, 0);
    frame();
  }
  window.addEventListener("keyup", (e) => {
    if (e.code === "Space") relax();
  });
  window.addEventListener("blur", relax);
  function addPoint(e) {
    const pt = [e.clientX / w, 1 - e.clientY / h];
    const prev = pen.points.at(-1);
    if (pen.points.length > 3000) pen.points = pen.points.filter((_, i) => i % 2 === 0);
    if (prev && Math.hypot((pt[0] - prev[0]) * w, (pt[1] - prev[1]) * h) < 3) return;
    pen.points.push(pt);
    // Even arc-length sampling keeps fast and slow gestures equally bright.
    const pts = pen.points,
      dist = [0];
    for (let i = 1; i < pts.length; i++)
      dist[i] = dist[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * w, (pts[i][1] - pts[i - 1][1]) * h);
    const total = dist.at(-1);
    if (total < 8) {
      pen.data = new Float32Array(181 * 3);
      for (let i = 0; i <= 180; i++) {
        const angle = (i * tau) / 180,
          r = Math.min(w, h) * 0.085;
        pen.data.set(
          [pt[0] + (r * Math.cos(angle)) / w, pt[1] + (r * Math.sin(angle)) / h, i / 180],
          3 * i,
        );
      }
    } else {
      const n = clamp(Math.round(total * 0.48), 90, 930);
      pen.data = new Float32Array((n + 1) * 3);
      let k = 1;
      for (let i = 0; i <= n; i++) {
        const s = (i / n) * total;
        while (k < dist.length - 1 && dist[k] < s) k++;
        const a = pts[k - 1],
          b = pts[k],
          f = (s - dist[k - 1]) / (dist[k] - dist[k - 1]);
        pen.data.set([mix(a[0], b[0], f), mix(a[1], b[1], f), i / n], i * 3);
      }
    }
    if (now() - pen.last > 0.165) {
      playPoint(pt);
      pen.last = now();
      if (pen.notes.length < 12) pen.notes.push(pt);
    }
    if (!motion) draw();
  }
  sky.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    sky.focus({ preventScroll: true });
    sky.setPointerCapture(e.pointerId);
    pen = {
      points: [],
      notes: [],
      start: time,
      hue: (paths.length * 0.21) % 1,
      last: -1,
      beat: 0,
      lastNote: 0,
    };
    if (!motion) dissolve = 1;
    if (paths.length >= 10) paths.shift();
    paths.push(pen);
    addPoint(e);
    updateTools();
  };
  sky.onpointermove = (e) => {
    if (!e.isPrimary) return;
    mx = (e.clientX / w) * 2 - 1;
    my = (e.clientY / h) * 2 - 1;
    if (pen) addPoint(e);
  };
  sky.onlostpointercapture = () => {
    pen = null;
  };
  function paintFlat(scale) {
    const g = gfx;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#060510";
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "lighter";
    const gradient = g.createLinearGradient(0, 0, w, h);
    palettes[color].forEach((c, i) =>
      gradient.addColorStop(i / 4, "rgb(" + c.map((x) => Math.floor(x * 255)).join(",") + ")"),
    );
    g.strokeStyle = gradient;
    for (const path of paths.length ? paths : [{ data: starter }]) {
      for (let j = 0; j < 68; j++) {
        g.beginPath();
        for (let i = 0; i < path.data.length; i += 6) {
          const u = path.data[i + 2] * tau;
          const x = paths.length ? path.data[i] * w : w * (0.5 + 0.32 * Math.sin(u));
          const y = paths.length ? (1 - path.data[i + 1]) * h : h * (0.5 + 0.23 * Math.sin(2 * u));
          const r = Math.min(w, h) * 0.002 * (j - 34);
          g.lineTo(x + r * Math.cos(u * 4 + time + j * 0.02), y + r * Math.sin(3 * u + time + j * 0.03));
        }
        g.lineWidth = j % 5 ? 1 : 13;
        g.globalAlpha = j % 5 ? 0.21 : 0.018;
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
})();
