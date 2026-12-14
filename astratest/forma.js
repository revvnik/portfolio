"use strict";

const $ = (id) => document.getElementById(id);
const gallery = $("gallery"),
  canvas = $("glass"),
  title = $("title");
const ink = title.getContext("2d");
const names = ["Liquid", "Bloom", "Orbit"];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, f) => a + (b - a) * f;
const smooth = (x) => x * x * (3 - 2 * x);
const now = () => performance.now() / 1000;

// Render the label once and sample the same pixels through the glass.
let inside = false;
let engine;
try {
  engine = new Glass(canvas);
} catch (error) {
  console.info("Using software glass.", error.message);
  engine = new SoftwareGlass(canvas);
}
gallery.dataset.renderer = engine instanceof Glass ? "webgl" : "software";
let splash = [],
  extraRoll = 0,
  lastReduced = reduced.matches;
let scene = 0,
  w,
  h,
  radius,
  cx,
  cy,
  stacked,
  dpr,
  clock = 0;
let change = null,
  weights = [1, 0, 0],
  playing = !reduced.matches;
let prevTime = now(),
  raf,
  tapTime = -10;
let yaw = 0,
  pitch = 0,
  speedX = 0,
  speedY = 0,
  drag;
const pointer = { x: 0, y: 0 };
let aim = { x: 0, y: 0 };

function caption(id, offset = 0, opacity = 1) {
  ink.setTransform(dpr, 0, 0, dpr, 0, 0);
  ink.clearRect(0, 0, w, h);
  ink.fillStyle = "#141319";
  ink.globalAlpha = opacity;
  const word = names[id];
  const base = 200;
  const measure = (px) => {
    ink.font = "575 " + px + "px Onest, sans-serif";
    ink.letterSpacing = -px * 0.04 + "px";
    return ink.measureText(word);
  };
  const m = measure(base);
  const target = stacked ? Math.min(0.88 * w, 0.62 * h) : Math.min(w * 0.487, h * 1.07);
  const px = (base * target) / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
  const box = measure(px);
  const x =
    (stacked ? (w - target) / 2 : Math.max(w * 0.052, cx - radius * 0.835 - target)) +
    box.actualBoundingBoxLeft;
  const y =
    (stacked ? cy - radius * 1.195 : h * 0.487) +
    (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) * 0.5;
  ink.fillText(word, x, y + offset * px);
  engine.setText(title);
}

function resize() {
  w = gallery.clientWidth;
  h = gallery.clientHeight;
  stacked = w / h < 1.06;
  dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(6000000 / (w * h)));
  canvas.width = title.width = Math.round(w * dpr);
  canvas.height = title.height = Math.round(h * dpr);
  radius = stacked ? Math.min(w * 0.423, h * 0.24, (h - 168) * 0.322) : Math.min(w * 0.243, h * 0.345);
  radius = Math.max(50, radius);
  cx = stacked ? w * 0.5 : Math.min(w * 0.71, w * 0.5 + radius * 1.012);
  cy = stacked ? Math.min(h * 0.57, h - 117 - radius * 1.1) : h * 0.488;
  Object.assign($("projector").style, {
    width: radius * 2.15 + "px",
    height: radius * 0.36 + "px",
    left: cx - radius * 1.05 + "px",
    top: cy + radius * 0.84 + "px",
  });
  $("portal").style.top=(stacked?cy-radius*2.08-25:h*.487+Math.min(w*.487,h*1.07)*.245)+"px";
  caption(scene);
  render();
}
function makeGrain() {
  const pattern = document.createElement("canvas");
  pattern.width = pattern.height = 150;
  const ctx = pattern.getContext("2d"),
    img = ctx.createImageData(150, 150);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.random() * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  $("grain").style.backgroundImage = "url(" + pattern.toDataURL() + ")";
}
function render() {
  cancelAnimationFrame(raf);
  if (!w || !h || inside || document.body.classList.contains("space-open")) return;
  if (reduced.matches !== lastReduced) {
    lastReduced = reduced.matches;
    setPlaying(!lastReduced);
    return;
  }
  const wall = now(),
    dt = clamp(wall - prevTime, 0, 0.05);
  prevTime = wall;
  if (playing) clock += dt;
  const t = clock;
  let morph = 0;
  if (change) {
    const progress = clamp((wall - change.start) / 1.08, 0, 1);
    const f = smooth(progress);
    weights = change.weights.map((val, i) => mix(val, Number(i === scene), f));
    morph = Math.sin(Math.PI * f);
    extraRoll = mix(change.startRoll, change.startRoll + 1.9 * change.direction, f);
    yaw -= change.yaw * (f - change.prevF);
    pitch -= change.pitch * (f - change.prevF);
    change.prevF = f;
    if (progress <= 0.68 && !change.done) {
      const q = progress / 0.68;
      const enter = q >= 0.4;
      const fraction = enter ? (1 - q) / 0.6 : q / 0.4;
      caption(
        enter ? scene : change.from,
        (enter ? -1 : 1) * 0.19 * smooth(fraction) * change.direction,
        1 - smooth(fraction),
      );
    } else if (!change.done) {
      caption(scene);
      change.done = true;
    }
    if (progress === 1) change = null;
  }
  if (!drag) {
    yaw += speedX * dt;
    pitch += speedY * dt;
    const friction = Math.exp(-4.3 * dt);
    speedX *= friction;
    speedY *= friction;
  }
  const follow = 1 - Math.exp(-dt * 5.7);
  pointer.x = mix(pointer.x, aim.x, follow);
  pointer.y = mix(pointer.y, aim.y, follow);
  const age = Math.min(3, wall - tapTime);
  const wave =
    (playing ? 1 : 0.28) * Math.sin(Math.min(1, age * 5) * Math.PI * 0.5) * Math.exp(-2.2 * age);
  const turn = yaw + Math.sin(0.42 * t) * 0.28 + 0.07 + pointer.x * 0.18;
  const tilt = pitch + 0.15 + 0.15 * Math.sin(0.53 * t) + pointer.y * 0.15;
  const roll = 0.61 + 0.16 * Math.sin(0.31 * t) + 0.048 * t + extraRoll;
  const bob = Math.sin(t * 1.07) * radius * 0.032;
  const forms = [
    {
      x: cx + radius * pointer.x * 0.036,
      y: cy - bob + radius * pointer.y * 0.034,
      r: radius * (1 - 0.18 * morph + 0.035 * wave),
      turn,
      tilt,
      roll,
    },
  ];
  const beads = stacked
    ? [
        [-1.016, -0.59, 0.094],
        [0.03, -1.94, 0.069],
        [0.91, 0.84, 0.142],
        [-0.64, 1.02, 0.045],
      ]
    : [
        [-1.64, -0.852, 0.134],
        [1.035, -0.746, 0.078],
        [1.105, 0.742, 0.167],
        [-1.46, 0.75, 0.054],
      ];
  beads.forEach(([x, y, r], i) => {
    const a = t * (0.55 + i * 0.04) + i * 4.9;
    const dx = Math.cos(a) * 0.045 + pointer.x * r * 0.81;
    const dy = Math.sin(a * 1.4) * 0.06 + pointer.y * r * 0.64;
    forms.push({
      bead: i + 1,
      x: clamp(cx + radius * (x + dx + 0.1 * x * morph), radius * r + 10, w - radius * r - 14),
      y: clamp(cy + radius * (y + dy + 0.12 * y * morph), h * 0.148 + radius * r, h * 0.89 - radius * r),
      r: r * radius * (1 - 0.32 * morph),
      turn: t * 0.49 + i,
      tilt: t * 0.23,
      roll: a,
    });
  });
  // Small droplets follow damped arcs away from the contact point.
  splash = splash.filter((drop) => wall - drop.born < drop.life);
  for (const drop of splash) {
    const age = wall - drop.born,
      u = age / drop.life;
    const distance = radius * (1 - Math.exp(-3.2 * age));
    const r = radius * drop.r * (1 - Math.pow(1 - u, 14)) * (1 - smooth(u));
    if (r < 0.45) continue;
    forms.push({
      bead: drop.id,
      x: drop.x + drop.vx * distance,
      y: drop.y + drop.vy * distance + radius * 0.42 * age * age,
      r,
      turn: age * 1.2,
      tilt: drop.id,
      roll: age,
    });
  }
  $("projector").style.transform = "scale(" + (1 - (bob / radius) * 0.7 - 0.25 * morph) + ")";
  engine.draw({ w, h, t, shape: weights, age, wave, forms });
  if (playing || change || age < 3 || Math.abs(speedX) + Math.abs(speedY) > 0.004)
    raf = requestAnimationFrame(render);
}

function select(direction) {
  const from = scene;
  scene = (scene + direction + names.length) % names.length;
  gallery.dataset.scene = scene;
  audio?.tune(scene);
  audio?.chime(0.65, direction * 0.6);
  $("number").textContent = "0" + (scene + 1);
  document.querySelector("h1").textContent = names[scene];
  speedX = speedY = 0;
  if (!playing) {
    yaw = pitch = extraRoll = 0;
    weights = weights.map((_, i) => Number(i === scene));
    change = null;
    caption(scene);
  } else {
    change = {
      weights: [...weights],
      start: now(),
      direction,
      from,
      startRoll: extraRoll,
      yaw,
      pitch,
      prevF: 0,
    };
  }
  render();
}
function setPlaying(value) {
  playing = value;
  if (!playing) {
    if (change) {
      change = null;
      weights = weights.map((_, i) => Number(i === scene));
      caption(scene);
    }
    splash = [];
    tapTime = -10;
    aim = { ...pointer };
  }
  speedX = speedY = 0;
  gallery.classList.toggle("paused", !playing);
  const label = playing ? "Pause motion" : "Play motion";
  $("pause").setAttribute("aria-label", label);
  $("pause").title = label;
  render();
}

$("next").onclick = () => select(1);
$("prev").onclick = () => select(-1);
$("pause").onclick = () => setPlaying(!playing);
$("about").setAttribute("popovertarget", "notes");
$("notes").addEventListener("toggle", (e) =>
  $("about").setAttribute("aria-expanded", e.newState === "open"),
);
$("expand").hidden = !document.fullscreenEnabled;
$("expand").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $("expand").hidden = true;
  }
};
document.addEventListener("fullscreenchange", () => {
  const text = document.fullscreenElement ? "Exit fullscreen" : "Enter fullscreen";
  $("expand").title = text;
  $("expand").setAttribute("aria-label", text);
});
window.addEventListener("resize", resize);
reduced.addEventListener("change", (e) => {
  lastReduced = e.matches;
  setPlaying(!lastReduced);
});
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  if (engine instanceof SoftwareGlass) return;
  engine = new SoftwareGlass(canvas);
  gallery.dataset.renderer = "software";
  resize();
});
makeGrain();
// A delayed font must not keep the animation loop from starting.
setPlaying(playing);
resize();
document.fonts
  .load("575 200px Onest")
  .catch(() => {})
  .then(resize);

let audio;
$("sound").hidden = !window.AudioContext;
$("sound").onclick = async () => {
  try {
    audio ??= new Soundscape();
    await audio.switch(!audio.active, scene);
  } catch {
    $("soundState").textContent = "unavailable";
    $("sound").disabled = true;
    return;
  }
  $("soundState").textContent = audio.active ? "on" : "off";
  $("sound").setAttribute("aria-pressed", String(audio.active));
};
document.addEventListener("visibilitychange", () => {
  if (!audio?.active) return;
  if (document.hidden) audio.ctx.suspend();
  else audio.ctx.resume();
});

function ripple(x = w / 2, y = h / 2) {
  tapTime = now();
  if (playing) {
    splash = splash.slice(-12);
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI * (1.1 + 0.25 * i + (Math.random() - 0.5) * 0.24);
      const power = 0.36 + 0.41 * Math.random();
      splash.push({
        x,
        y,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        born: tapTime,
        life: 0.88 + Math.random() * 0.63,
        r: 0.032 + Math.random() * 0.046,
        id: 5 + i,
      });
    }
  }
  audio?.chime(clamp(1 - y / h, 0, 1), clamp((x / w) * 2 - 1, -1, 1));
  render();
}
canvas.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  speedX = speedY = 0;
  drag = { x: e.clientX, y: e.clientY, last: now(), id: e.pointerId };
  gallery.classList.add("dragging");
  ripple(e.clientX, e.clientY);
});
canvas.addEventListener("pointermove", (e) => {
  if (!e.isPrimary) return;
  if (!drag) {
    if (playing && e.pointerType === "mouse")
      aim = { x: (e.clientX / w) * 2 - 1, y: (e.clientY / h) * 2 - 1 };
    return;
  }
  const time = now(),
    dt = clamp(time - drag.last, 0.008, 0.1);
  const ax = (-(e.clientX - drag.x) * 1.57) / radius;
  const ay = ((e.clientY - drag.y) * 1.57) / radius;
  yaw += ax;
  pitch += ay;
  speedX = mix(speedX, clamp(ax / dt, -7, 7), 0.45);
  speedY = mix(speedY, clamp(ay / dt, -7, 7), 0.45);
  Object.assign(drag, { x: e.clientX, y: e.clientY, last: time });
  if (!playing) render();
});
canvas.addEventListener("pointerleave", () => {
  aim = { x: 0, y: 0 };
});
canvas.addEventListener("lostpointercapture", (e) => {
  if (!drag || drag.id !== e.pointerId) return;

  if (now() - drag.last > 0.08 || !playing) speedX = speedY = 0;
  drag = null;
  gallery.classList.remove("dragging");
});
window.addEventListener("keydown", (e) => {
  if(document.body.classList.contains("space-open"))return;
  if (inside) return;
  if (e.altKey || e.ctrlKey || e.metaKey || $("about").getAttribute("aria-expanded") === "true") return;
  if (e.code === "Space" && e.target.tagName === "BUTTON") return;
  switch (e.key.toLowerCase()) {
    case "arrowleft":
      select(-1);
      break;
    case "arrowright":
      select(1);
      break;
    case " ":
      if (!e.repeat) setPlaying(!playing);
      break;
    case "a":
      yaw += 0.15;
      break;
    case "d":
      yaw -= 0.15;
      break;
    case "s":
      pitch += 0.15;
      break;
    case "w":
      pitch -= 0.15;
      break;
    case "r":
      if (!e.repeat) ripple();
      break;
    default:
      return;
  }
  e.preventDefault();
  render();
});

// The explorer owns a separate WebGL context and map set. Fetch it only
// after a visit is requested, keeping gallery startup independent.
const launch = $("launch");
const launchLabel = launch.textContent;
let solarAttempt = 0;
let messageTimer;
function solarNotice(message) {
  $("solarNotice").textContent = message;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => { $("solarNotice").textContent = ""; }, 5500);
}
launch.onclick = async () => {
  if (engine instanceof SoftwareGlass && !document.createElement("canvas").getContext("webgl2")) {
    solarNotice("Solar System needs WebGL 2. Glass and Afterglow still work here.");
    return;
  }
  launch.disabled = true;
  launch.textContent = "Loading…";
  try {
    const retry = solarAttempt++ ? "&retry=" + Date.now() : "";
    await import("./solar.js?v=03e389f" + retry);
    // A visitor may have opened Afterglow while Solar System was downloading.
    if (inside && document.body.classList.contains("space-open")) $("so-return").click();
    if ($("universe")?.hidden && !inside) solarNotice("Solar System needs WebGL 2.");
    launch.textContent = launchLabel;
  } catch (error) {
    console.error("Could not load Solar System.", error);
    launch.textContent = "Retry Solar System";
  } finally {
    launch.disabled = false;
  }
};
