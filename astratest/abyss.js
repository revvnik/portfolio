/* Abyss. Each sample has an anatomical rest position, a light spectrum and a
   coordinate along its swimming stroke. The same particles travel through all
   three animals. The renderer uses additive subpixel splats on a 2D canvas. */
(() => {
  const { sin, cos, sqrt, pow, abs, PI, exp, min, max, floor } = Math,
    TAU = 2 * PI;
  const N = 176000,
    size = 8;
  const models = [],
    names = ["Sea nettle", "Manta ray", "Humpback"];
  const root = $("abyss"),
    ocean = $("water"),
    pen = ocean.getContext("2d", { alpha: false });
  const field = document.createElement("canvas"),
    light = field.getContext("2d", { alpha: false });
  const halo = document.createElement("canvas"),
    blur = halo.getContext("2d", { alpha: false });
  const glow = document.createElement("canvas"),
    diffuse = glow.getContext("2d", { alpha: false });
  const sea = document.createElement("canvas"),
    sky = sea.getContext("2d");
  let seed = 298912;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const jitter = () => rand() + rand() - 1;
  const ridge = (x, n) => pow(max(0, cos(x)), n);
  function model(kind) {
    if (models[kind]) return models[kind];
    const data = new Float32Array(N * size);
    let at = 0;
    function put(x, y, z, r, g, b, level, along, part = 0) {
      const spark = rand();
      const f = level * (0.65 + rand() * 0.65) * (spark > 0.993 ? 4 : spark > 0.94 ? 1.6 : 1);
      data[at++] = x;
      data[at++] = y;
      data[at++] = z;
      data[at++] = r * f;
      data[at++] = g * f;
      data[at++] = b * f;
      data[at++] = min(1023, max(0, roundIndex(along)));
      data[at++] = part;
    }
    function roundIndex(t) {
      return (t * 1023 + 0.5) | 0;
    }
    seed = 920 + kind * 37;
    for (let i = 0; i < N; i++) {
      const q = rand(),
        a = rand() * TAU,
        u = rand();
      if (kind === 0) {
        // A scalloped exumbrella with branching radial canals, a second
        // translucent membrane and four horseshoe-shaped gonads.
        if (q < 0.426) {
          let phi = Math.acos(1 - u * 1.14);
          const edge = q < 0.038;
          if (edge) phi = 1.695 + jitter() * 0.046;
          const v = sin(phi),
            θ = a + 0.045 * sin(phi * 4 + a * 4);
          const pleat = cos(24 * θ + 0.28 * sin(8 * a));
          const branch = 8 * θ + 0.16 * sin(phi * 9);
          const r = 0.625 * v * (1 + 0.025 * v * v * pleat + 0.038 * cos(8 * θ) * v * v + 0.008 * jitter());
          const y =
            0.365 + 0.577 * cos(phi) + (0.026 * pleat + 0.032 * cos(8 * θ)) * v ** 6 + 0.006 * jitter();
          const vein = ridge(branch, 37) + 0.69 * ridge(branch * 3 + 0.4 * sin(11 * phi), 27);
          const fine = ridge(θ * 80 + 0.7 * sin(6 * phi), 7);
          const warmth = pow(v, 4),
            f = 0.46 + 0.64 * vein + 0.22 * fine;
          const rim = phi > 1.55,
            lilac = (1 + sin(θ * 3 + phi * 2.7)) * 0.5;
          put(
            r * cos(a),
            y,
            r * sin(a),
            128 + 76 * warmth,
            32 + 32 * lilac + 70 * vein + 25 * (1 - warmth),
            21 + 124 * (1 - warmth) + 35 * lilac + 43 * vein,
            edge ? 1.35 : rim ? 0.94 : f,
            (0.95 - y) / 2.45,
            0,
          );
        } else if (q < 0.496) {
          const k = (((rand() * 4) | 0) * PI) / 2,
            t = a * 0.89 + 0.35;
          const x = 0.215 - 0.137 * cos(t),
            z = 0.103 * sin(t);
          const y = 0.516 + 0.075 * cos(t) + jitter() * 0.022;
          put(x * cos(k) - z * sin(k), y, x * sin(k) + z * cos(k), 240, 118, 54, 0.23, (0.95 - y) / 2.45);
        } else if (q < 0.57) {
          const r = 0.598 * sqrt(u),
            v = r / 0.6,
            y = 0.31 + 0.23 * (1 - v * v) + cos(24 * a) * v * 0.026 + jitter() * 0.009;
          put(r * cos(a), y, r * sin(a), 246, 97, 46, 0.2 + 0.55 * ridge(a * 24, 9), (0.95 - y) / 2.45);
        } else if (q < 0.804) {
          // Four rippling oral arms, each folded like a ruffled ribbon.
          const k = (rand() * 4) | 0,
            j = k * PI * 0.5,
            l = u * (1.17 + 0.18 * cos(9 * k)),
            s = l * 4.6 + j;
          const across = jitter(),
            width = (0.17 + 0.086 * sin(l * 9 + j)) * (1 - u ** 4);
          const fold = l * 28 + across * 2 + sin(l * 18 + k) * 1.7;
          const r = 0.124 + 0.071 * sin(l * 5.2 + k) + width * (across + 0.34 * sin(fold));
          const θ = j + 0.56 * sin(s) + l * 0.9;
          const y = 0.375 - l + 0.046 * sin(fold * 1.5 + across * 5) + 0.026 * sin(2 * fold);
          const accent = abs(across);
          const ripple = width * 0.44 * cos(fold) + 0.025 * sin(4 * fold + across);
          put(
            r * cos(θ) - ripple * sin(θ),
            y,
            r * sin(θ) + ripple * cos(θ),
            212,
            50 + 119 * accent,
            45 + 140 * accent + 92 * u,
            (0.25 + 0.48 * accent) * (1 - 0.62 * u),
            (0.95 - y) / 2.45,
            1,
          );
        } else {
          // Distinct hair-thin fishing tentacles grow from the bell rim.
          const k = (rand() * 48) | 0,
            theta = ((k + 0.5) * TAU) / 48;
          const len = 1.05 + 0.72 * (0.5 + 0.5 * sin(k * 39.79)) + 0.18 * cos(k * 8.15);
          const f = theta * 11.3 + u * (8 + 3 * sin(k)),
            r = 0.61 * (1 - 0.57 * u) + 0.088 * sin(f) * u;
          const y = 0.332 - len * u + 0.024 * cos(theta * 24);
          const x = r * cos(theta) + 0.135 * sin(f * 0.81) * u + 0.006 * jitter();
          const z = r * sin(theta) + 0.185 * cos(f * 0.73) * u + 0.006 * jitter();
          const hot = k % 4 === 0;
          put(
            x,
            y,
            z,
            hot ? 255 : 154,
            hot ? 122 : 84,
            hot ? 43 : 185,
            (0.62 + 0.52 * ridge(f * 3, 4)) * (1 - u * 0.37),
            (0.95 - y) / 2.45,
            2,
          );
        }
      } else if (kind === 1) {
        // Pectoral fins form a continuous swept diamond tapering to the tips.
        const side = rand() < 0.5 ? 1 : -1;
        if (q < 0.77) {
          const t = rand(),
            x = 1.53 * t * side,
            front = 0.49 - 0.411 * t - 0.226 * t * t + 0.052 * sin(5 * t);
          const back = -0.63 + 0.81 * t - 0.38 * t * t + 0.055 * sin(PI * t);
          const v = q < 0.064 ? (q < 0.032 ? 0.006 : 0.994) + jitter() * 0.006 : u;
          const z = back + (front - back) * v;
          const thick =
            (0.025 + 0.132 * exp(-t * t * 18) + 0.022 * (1 - t)) *
            sqrt(max(0, 4 * v * (1 - v))) *
            (1 - t ** 4);
          const y = (rand() < 0.64 ? 1 : -1) * thick + 0.064 * sin(v * PI) - 0.033 * t + 0.035 * t * t;
          const stripe = sin(t * 39 + v * 4 + 0.51 * sin(v * 13));
          const vein = ridge(t * 115 - 4 * v + 0.23 * sin(v * 13), 16);
          const patch = exp(-((v - 0.81 + 0.26 * sin(t * 5)) ** 2) * 140) * exp(-((t - 0.23) ** 2) * 31);
          const spots = pow(max(0, sin(v * 81 + sin(t * 28)) * cos(t * 82 + sin(v * 31))), 7);
          const edge = q < 0.064 ? 0.74 : 0;
          const lum =
            (0.42 + 0.13 * stripe + 0.21 * vein + 1.23 * patch + edge + 1.75 * spots) *
            (0.14 + 0.96 * (1 - t));
          put(x, y, z, 64 + 85 * t + 85 * patch, 47 + 121 * v + 43 * patch, 229, lum, t, 0);
        } else if (q < 0.87) {
          const r = 0.232 * (1 - u * 0.43),
            y = 0.11 * sin(a) * (1 - u * 0.57) + 0.048 - 0.062 * u;
          put(r * cos(a), y, 0.37 - 0.94 * u, 63, 160, 240, 0.3 + 0.24 * ridge(4 * a, 4), 0, 1);
        } else if (q < 0.943) {
          const t = u,
            θ = a * (0.43 + 0.4 * t);
          const x = (0.218 - 0.11 * t + 0.047 * cos(θ)) * side;
          put(x, 0.048 * sin(θ) - 0.066 * t + 0.11 * t * t, 0.386 + 0.292 * t, 88, 163, 252, 0.14, t, 1);
        } else if (q < 0.974) {
          const x = side * 0.209 + 0.033 * cos(a) * sin(u * PI);
          put(x, 0.02 + 0.032 * sin(a) * sin(u * PI), 0.403 + 0.052 * cos(u * PI), 125, 221, 255, 0.17, 0, 1);
        } else if (q < 0.982) {
          put(
            jitter() * 0.014,
            0.041 + 0.118 * u,
            -0.35 + rand() * 0.19 - 0.12 * u,
            96,
            164,
            255,
            0.55,
            0,
            1,
          );
        } else {
          put(
            0.052 * u * sin(u * 8) + 0.012 * cos(a) * (1 - u),
            0.027 + 0.009 * sin(a),
            -0.49 - 1.09 * u,
            110,
            156,
            245,
            0.56,
            u,
            2,
          );
        }
      } else {
        // Humpback: broad, knobbled rostrum, long pleated throat, paired
        // tapering flippers, swept flukes and a narrow caudal peduncle.
        const side = rand() < 0.5 ? 1 : -1;
        if (q < 0.671) {
          const t = u,
            x = 1.32 - 2.55 * t;
          const rad =
            0.305 * sqrt(1 - exp(-t * 18)) * pow(1 - t, 0.65) * (0.91 + 0.34 * exp(-((t - 0.3) ** 2) * 18)) +
            0.007;
          const top = sin(a),
            front = exp(-t * t * 23);
          const jaw = 0.29 + 0.64 * min(1, t * 4.15);
          const y = rad * top * (top < 0 ? 0.93 : jaw) + 0.04 - 0.127 * t + 0.055 * sin(t * PI);
          const z = rad * cos(a) * (1 - 0.37 * t + 0.21 * front);
          const pleat = top < 0 && t < 0.51 ? ridge(a * 57 + t * 2.9, 6) : 0;
          const lip = t < 0.235 ? exp(-((top + 0.11 + 0.19 * sin(t * 14)) ** 2) * 300) : 0;
          const vein = 0.36 * ridge(a * 22 + sin(t * 14) + t * 5, 9);
          const barnacle = t < 0.19 && top > 0.03 ? ridge(a * 8 + t * 4, 7) * ridge(t * 139, 7) : 0;
          const lum = 0.34 + (0.175 - 0.09 * top) + pleat * 0.56 + lip * 0.62 + vein + 0.8 * barnacle;
          const white = top < 0 ? 0.45 * pleat + 0.12 : 0;
          put(
            x,
            y + barnacle * 0.022,
            z,
            26 + 100 * white + 82 * lip,
            143 + 85 * white,
            179 + 35 * white,
            lum * (0.78 + 0.22 * sin(t * 23 + sin(a * 14))),
            t,
          );
        } else if (q < 0.828) {
          const span = u,
            v = rand(),
            edge = 0.177 * (1 - span ** 2) + 0.014;
          const x = 0.583 - 0.81 * span + edge * (v - 0.5) * 1.9 + 0.026 * sin(span * 24) * v;
          const y = -0.074 - 0.39 * sin(span * 1.99) - 0.09 * span + 0.028 * sin(PI * v) + 0.018 * jitter();
          const z = side * (0.167 + 0.504 * span + 0.114 * sin(span * PI));
          put(x, y, z, 69 + 52 * v, 184, 223, 0.36 + 0.45 * ridge(span * 71 + v * 2, 4), span, 1);
        } else if (q < 0.966) {
          const t = u,
            v = rand(),
            l = 0.305 * (1 - t ** 1.8);
          const x = -1.145 - 0.344 * t + 0.046 * sin(PI * t) - l * v + 0.098 * v * exp(-t * t * 66);
          const y = -0.09 + 0.13 * t * t + 0.036 * sin(v * PI) + jitter() * 0.018 + 0.147 * t * side;
          put(x, y, 0.522 * t * side, 49, 161, 205, 0.27 + 0.44 * ridge(103 * t, 6), t, 2);
        } else if (q < 0.99) {
          const v = rand();
          put(
            -0.424 - 0.159 * u + (0.22 - 0.22 * u) * v,
            0.118 + 0.132 * u - 0.048 * sin(v * PI),
            0.015 * jitter(),
            44,
            165,
            223,
            0.27,
            0.674,
          );
        } else {
          put(
            0.765 + 0.019 * cos(a) * u,
            0.024 + 0.012 * sin(a) * u,
            0.263 * side,
            250,
            151,
            82,
            0.088,
            0.218,
            3,
          );
        }
      }
    }
    models[kind] = data;
    return data;
  }
  // Light through a rough water surface. The narrow beams share the same
  // angular noise profile as the caustics overhead.
  let W, H, S, pixels, colors, plankton, shoal;
  function environment() {
    seed = 739;
    const field = Float32Array.from({ length: 65536 }, rand);
    const fade = (t) => t * t * (3 - 2 * t);
    function noise(x, y) {
      const i = floor(x),
        j = floor(y),
        a = fade(x - i),
        b = fade(y - j);
      const n = (x, y) => field[(x & 255) + ((y & 255) << 8)];
      return mix(mix(n(i, j), n(i + 1, j), a), mix(n(i, j + 1), n(i + 1, j + 1), a), b);
    }
    const w = (sea.width = 1280),
      h = (sea.height = 800),
      img = sky.createImageData(w, h);
    for (let i = 0; i < w; i++) {
      const x = i / w;
      for (let j = 0; j < h; j++) {
        const y = j / h,
          ray = (x - 0.33) / (y + 0.76),
          dist = x - 0.36 - y * 0.14;
        const beam =
          0.43 * noise(ray * 19, 3) +
          0.29 * noise(ray * 72, 8) +
          0.2 * noise(ray * 246, 5) +
          0.08 * noise(ray * 596, 1);
        const shaft = pow(beam, 3.8) * exp(-2.7 * y - dist * dist * 4);
        const s = (x - 0.36) / (y + 0.09),
          z = 1 / (y + 0.09);
        const wave =
          noise(s * 2, z * 2.7) * 0.47 +
          noise(s * 5, z * 7) * 0.31 +
          noise(s * 15, z * 13) * 0.14 +
          noise(s * 51, z * 32) * 0.08;
        const sun = exp(-6 * y - dist * dist * 13),
          lit = (0.28 + pow(wave, 4) * 9) * sun;
        const haze =
          exp(-y * 2.5 - dist * dist * 3.1) *
          (0.64 + 0.3 * noise(x * 7, y * 8) + 0.15 * noise(x * 24, y * 20));
        const rim = 0.18 * exp(-((x - 0.98) ** 2) * 13 - 3 * y);
        const caustic = (1 + 1.6 * max(0, wave - 0.62)) * pow(wave, 4) * exp(-y * 34);
        const l = lit * 0.31 + 1.47 * shaft + 1.4 * caustic;
        const grain = jitter() * 3;
        const at = (j * w + i) * 4;
        img.data[at] = 1 + 4 * haze + 54 * l + grain;
        img.data[at + 1] = 6 + 59 * haze + 116 * l + rim * 70 + grain;
        img.data[at + 2] = 13 + 80 * haze + 123 * l + rim * 105 + grain;
        img.data[at + 3] = 255;
      }
    }
    sky.putImageData(img, 0, 0);
    plankton = Array.from({ length: 1750 }, () => [rand(), rand(), rand(), rand() * TAU]);
    shoal = Array.from({ length: 115 }, () => [jitter(), jitter(), rand(), rand() * TAU]);
  }
  function fit() {
    if (!active) return;
    const r = min(devicePixelRatio || 1, 1920 / innerWidth, 1280 / innerHeight);
    W = ocean.width = field.width = Math.round(innerWidth * r);
    H = ocean.height = field.height = Math.round(innerHeight * r);
    S = min(H, W * 0.68);
    glow.width = halo.width = W >> 2;
    glow.height = halo.height = H >> 2;
    diffuse.filter = "blur(1.45px)";
    pixels = light.createImageData(W, H);
    colors = new Uint32Array(pixels.data.buffer);
    paint();
  }

  function water(t) {
    pen.globalCompositeOperation = "source-over";
    pen.globalAlpha = 1;
    const dx = 0.026 * W * aimX + 0.015 * W * sin(t * 0.17);
    pen.drawImage(sea, dx - 0.055 * W, -0.025 * H + aimY * 0.017 * H, W * 1.11, H * 1.06);
    // Ripple the shafts independently from the much slower camera.
    pen.globalCompositeOperation = "lighter";
    pen.globalAlpha = 0.22;
    pen.drawImage(sea, -dx - 0.06 * W, -0.06 * H, W * 1.12, H * 1.2);
    pen.globalCompositeOperation = "source-over";
    for (const [x, y, z, phase] of shoal) {
      const side = phase > 4 ? 1 : -1;
      const xx =
        W * (side === 1 ? 0.79 : 0.19) +
        S * (0.22 * x + side * 0.085 * sin(t * 0.137) + 0.036 * sin(t * 0.5 + phase)) +
        dx;
      const yy = H * (side === 1 ? 0.63 : 0.36) + S * (0.085 * y - 0.035 * x + 0.019 * sin(t * 0.63 + phase));
      const l = S * (0.003 + 0.011 * z * z),
        tail = l * (0.37 + 0.16 * sin(phase + 9 * t));
      pen.fillStyle = side === 1 ? "#55aab5" : "#010c16";
      pen.globalAlpha = side === 1 ? 0.16 : 0.36;
      pen.beginPath();
      pen.moveTo(xx - l, yy + 0.04 * l);
      pen.quadraticCurveTo(xx, yy - l * 0.56, xx + l, yy);
      pen.lineTo(xx + 1.35 * l, yy - tail * 0.67);
      pen.lineTo(xx + 1.32 * l, yy + tail * 0.67);
      pen.lineTo(xx + l, yy);
      pen.quadraticCurveTo(xx, yy + 0.25 * l, xx - l, yy + 0.04 * l);
      pen.fill();
    }
    pen.globalCompositeOperation = "lighter";
    pen.fillStyle = "#86daf6";
    for (const [x, y, z, p] of plankton) {
      const k = z * z;
      const px = ((x + 0.012 * sin(t * 0.3 + p) + 0.006 * t * k + aimX * k * 0.034 + 2) % 1) * W;
      const py = ((y + 0.013 * cos(t * 0.27 + p) + 0.01 * t * (0.24 + k) + aimY * k * 0.035 + 2) % 1) * H;
      const r = S * (0.00035 + 0.001 * k + 0.006 * pow(z, 85));
      pen.globalAlpha = (0.22 + 0.16 * sin(t * 1.4 + p)) * (z > 0.962 ? 0.21 : 1);
      if (r < 1.1) pen.fillRect(px, py, 1.1, 1.1);
      else {
        pen.beginPath();
        pen.arc(px, py, r, 0, TAU);
        pen.fill();
      }
    }
    pen.globalAlpha = 1;
  }
  // Stroke lookups keep trigonometry independent of particle count.
  const strokes = Array.from({ length: 3 }, () => new Float32Array(4096));
  function stroke(k, t) {
    const table = strokes[k];
    for (let j = 0; j < 1024; j++) {
      const u = j / 1023,
        o = j * 4;
      if (k === 0) {
        const beat = sin(t * 2.14 - u * 5),
          swim = t * 1.91 - u * 11;
        table[o] = 1 + 0.108 * beat - 0.035 * cos(4.28 * t - u * 6);
        table[o + 1] = 0.055 * beat + 0.041 * sin(t * 2 - u * 4);
        table[o + 2] = 0.253 * u * u * sin(swim) + 0.078 * u * sin(t * 1.2 - u * 8);
        table[o + 3] = 0.209 * u * u * cos(swim * 0.82) + 0.046 * u * sin(t * 2 - u * 8);
      } else if (k === 1) {
        const angle = sin(t * 1.55 - u * 2.55);
        table[o] = 1 - 0.136 * u * angle * angle;
        table[o + 1] = 0.515 * u * u * angle + 0.048 * u * sin(t * 2 - u * 6);
        table[o + 2] = 0.186 * u * u * sin(t * 2.1 - u * 5.2);
        table[o + 3] = 0.081 * u * u * cos(t * 1.45 - u * 4.4);
      } else {
        table[o] = 0.29 * pow(u, 3) * sin(1.7 * t - u * 4.8);
        table[o + 1] = 0.135 * u * u * sin(1.84 * t - u * 2.1);
        table[o + 2] = 0.29 * sin(1.7 * t - 4.8) + 0.135 * u * sin(t * 1.7 - 5.3);
        table[o + 3] = 0.075 * pow(u, 2) * sin(1.38 * t - u * 5.2);
      }
    }
  }
  let posed, orbit;
  function pose(k, dest, t) {
    stroke(k, t);
    const p = model(k),
      lut = strokes[k];
    const spin = yaw + aimX * 0.2 + 0.085 * sin(t * 0.54);
    const ya = spin + [0.07, -0.49, -0.32][k],
      pi = pitch + aimY * 0.19 + [0.22, 0.8, -0.52][k] + 0.08 * sin(0.81 * t);
    const roll = [-0.73, -0.125, 0.17][k] + 0.068 * sin(t * 0.6);
    const cx = cos(pi),
      sx = sin(pi),
      cy = cos(ya),
      sy = sin(ya),
      cz = cos(roll),
      sz = sin(roll);
    const mag = [0.38, 0.405, 0.421][k];
    const bob = 0.024 * sin(t * 1.51) + [0.026, 0.018, 0][k];
    const sway = 0.021 * cos(t * 0.78) + [0.018, -0.015, 0.035][k];
    for (let i = 0, j = 0; i < p.length; i += size, j += 3) {
      let x = p[i],
        y = p[i + 1],
        z = p[i + 2];
      const a = p[i + 6] * 4,
        b = p[i + 7];
      if (k === 0) {
        x = x * lut[a] + lut[a + 2];
        y += lut[a + 1];
        z = z * lut[a] + lut[a + 3];
        if (b === 1) x += 0.027 * lut[a] * sin(y * 12 + t * 2 + z * 8);
      } else if (k === 1) {
        if (b === 0) {
          x *= lut[a];
          y += lut[a + 1];
          z += lut[a + 3];
        }
        if (b === 2) {
          x += lut[a + 2];
          y += lut[a + 3];
        }
      } else {
        y += lut[b === 3 ? a : a + b];
        z += lut[a + 3] * (b === 1 ? x : 1);
      }
      const rx = cy * x + sy * z,
        rz = cy * z - sy * x,
        ry = cx * y - sx * rz;
      dest[j] = (cz * rx - sz * ry) * mag + sway;
      dest[j + 1] = (sz * rx + cz * ry) * mag + bob;
      dest[j + 2] = (sx * y + cx * rz) * mag;
    }
  }
  const twist = new Float32Array(2048);
  function seedVortex() {
    orbit = new Float32Array(N * 5);
    posed = [new Float32Array(N * 3), new Float32Array(N * 3)];
    for (let i = 0; i < N; i++) {
      const radius = 0.046 + 0.57 * pow(rand(), 0.95),
        arm = ((i % 4) * TAU) / 4;
      const a = arm - radius * 3.5 + jitter() * (0.084 + radius * 0.31) + (i % 7 === 0 ? jitter() * 3 : 0);
      orbit[5 * i] = radius * cos(a);
      orbit[5 * i + 1] = radius * sin(a);
      orbit[5 * i + 2] = jitter() * (0.022 + radius * 0.136);
      orbit[5 * i + 3] = rand();
      orbit[5 * i + 4] = floor(radius * 1300) * 2;
    }
  }
  // Sample the visitor's lettering locally. Preserve each particle's old
  // position when another keystroke interrupts a transition.
  let writing = false,
    amount = 0,
    letterTime = 1,
    inkScale = 1;
  let letters, origin;
  const word = $("word");
  const plate = document.createElement("canvas");
  const type = plate.getContext("2d", { willReadFrequently: true });
  const currentLabel = () => word.value.trim() || "Abyss";
  function typeset() {
    const label = currentLabel();
    const font = "595 158px Onest, sans-serif";
    type.font = font;
    type.letterSpacing = "-5px";
    const m = type.measureText(label);
    const width = (plate.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 12);
    const height = (plate.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 12);
    type.font = font;
    type.letterSpacing = "-5px";
    type.fillText(label, 6 + m.actualBoundingBoxLeft, 6 + m.actualBoundingBoxAscent);
    const dots = type.getImageData(0, 0, width, height).data,
      inside = [];
    for (let i = 3; i < dots.length; i += 4) if (dots[i] > 90) inside.push(i >> 2);
    if (!inside.length) return;
    const s = min(1.16 / width, 0.436 / height);
    inkScale = clamp(inside.length * s * s * 3.1, 0.128, 0.85);
    const first = !letters;
    letters ??= new Float32Array(N * 3);
    origin ??= new Float32Array(N * 3);
    const f = smooth(letterTime);
    for (let i = 0; i < letters.length; i += 3) {
      const px = inside[floor(rand() * inside.length)];
      origin[i] = mix(origin[i], letters[i], f);
      origin[i + 1] = mix(origin[i + 1], letters[i + 1], f);
      origin[i + 2] = mix(origin[i + 2], letters[i + 2], f);
      const drift = rand() < 0.085 ? 0.03 : 0.001;
      letters[i] = ((px % width) + rand() - width * 0.5) * s + drift * jitter();
      letters[i + 1] = (height * 0.5 - floor(px / width) - rand()) * s + drift * jitter();
      letters[i + 2] = (rand() - 0.5) * 0.064 + drift * jitter();
    }
    letterTime = first || !run || amount === 0 ? 1 : 0;
    audio?.chime(rand(), rand() * 1.5 - 0.75);
    word.style.fontSize = clamp(285 / max(6, word.value.length * 0.64), 24, 44) + "px";
    if (!run) paint();
  }
  function write(on) {
    writing = on;
    $("write").setAttribute("aria-pressed", String(on));
    $("specimen").hidden = on;
    $("wordLine").hidden = !on;
    $("swimHint").hidden = on;
    $("typeHint").hidden = !on;
    if (on) {
      home();
      word.value = "";
      word.focus({ preventScroll: true });
      if (!run) amount = 1;
      typeset();
    } else {
      word.blur();
      if (active) ocean.focus({ preventScroll: true });
      if (!run) {
        amount = 0;
        paint();
      }
    }
  }
  const swell = new Float32Array(3072);
  function shapeWord(t) {
    const cy = cos(yaw + aimX * 0.16),
      sy = sin(yaw + aimX * 0.16);
    const cx = cos(pitch + aimY * 0.19),
      sx = sin(pitch + aimY * 0.19);
    for (let i = 0; i < 1024; i++) {
      const a = (i / 1024) * 12.7 + t * 1.72;
      swell[i * 3] = 0.015 * sin(a) + 0.0023 * cos(4 * a);
      swell[i * 3 + 1] = 0.042 * cos(a * 0.8);
      swell[i * 3 + 2] = 0.5 + 0.5 * cos(a * 0.578);
    }
    const f = smooth(letterTime);
    const dest = wordPose;
    for (let j = 0; j < N * 3; j += 3) {
      const x = mix(origin[j], letters[j], f);
      const id = (((x + 0.75) * 680) | 0) * 3;
      const y = mix(origin[j + 1], letters[j + 1], f) + swell[id];
      const z = mix(origin[j + 2], letters[j + 2], f) + swell[id + 1];
      const rz = z * cy - x * sy;
      dest[j] = x * cy + z * sy;
      dest[j + 1] = y * cx - rz * sx;
      dest[j + 2] = rz * cx + y * sx;
    }
  }
  let wordPose;
  $("write").onclick = () => write(!writing);
  $("unwrite").onclick = () => write(false);
  word.oninput = typeset;
  word.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      write(false);
    }
    if (e.key === "Enter") {
      e.preventDefault();
      ocean.focus({ preventScroll: true });
    }
    e.stopPropagation();
  };
  function drawLights(t) {
    colors.fill(0xff000000);
    const buf = pixels.data;
    const a = posed[0],
      b = posed[1],
      blend = smooth(progress),
      switching = progress < 1;
    const from = model(previous),
      to = model(current);
    if (switching) pose(previous, a, t);
    pose(current, b, t);
    const textBlend = smooth(amount);
    if (textBlend > 0) {
      wordPose ??= new Float32Array(N * 3);
      shapeWord(t);
    }
    const blast = sin(PI * blend),
      wake = max(0, 1 - intro);
    const sw = max(wake, scatter, blast * 0.83, sin(PI * textBlend) * 0.61);
    const zoomFactor = S * zoom,
      brighten = clamp((zoomFactor * zoomFactor) / 800000, 0.47, 1.9);
    const midX = W * 0.5,
      midY = H * 0.49;
    const sweep = t * 1.34 + sw * 3.8;
    if (sw > 0)
      for (let i = 0; i < 2048; i += 2) {
        const angle = sweep - i * 0.0028 + 0.34 * sin(i * 0.005 - t * 1.9);
        twist[i] = cos(angle);
        twist[i + 1] = sin(angle);
      }
    const phase = (t * 0.17) % 1,
      waveT = (t - pulseAt) * 0.71;
    for (let i = 0, j = 0, k = 0, v = 0; i < N; i++, j += 3, k += size, v += 5) {
      let x = b[j],
        y = b[j + 1],
        z = b[j + 2],
        red = to[k + 3],
        green = to[k + 4],
        blue = to[k + 5];
      if (switching) {
        x = mix(a[j], x, blend);
        y = mix(a[j + 1], y, blend);
        z = mix(a[j + 2], z, blend);
        red = mix(from[k + 3], red, blend);
        green = mix(from[k + 4], green, blend);
        blue = mix(from[k + 5], blue, blend);
      }
      const chaos = orbit[v + 3];
      if (textBlend > 0) {
        x = mix(x, wordPose[j], textBlend);
        y = mix(y, wordPose[j + 1], textBlend);
        z = mix(z, wordPose[j + 2], textBlend);
        const hue = swell[clamp(((x + 0.75) * 680) | 0, 0, 1023) * 3 + 2];
        const e = inkScale * (0.55 + chaos);
        red = mix(red, (42 + 179 * hue) * e, textBlend);
        green = mix(green, (175 - 98 * hue) * e, textBlend);
        blue = mix(blue, (222 - 149 * hue * hue * hue) * e, textBlend);
      }
      if (sw > 0.0001) {
        const f = smooth(min(1, sw * (1 + chaos * 0.54)));
        const idx = orbit[v + 4],
          xx = orbit[v] * twist[idx] - orbit[v + 1] * twist[idx + 1],
          yy = orbit[v] * twist[idx + 1] + orbit[v + 1] * twist[idx];
        x = mix(x, xx * 1.09 + yy * 0.23 + 0.118 * aimX, f);
        y = mix(y, yy * (0.526 + 0.08 * sin(t)) - xx * 0.278 + orbit[v + 2] * 0.9 - aimY * 0.117, f);
        z = mix(z, orbit[v + 2] * 1.65 - yy * 0.54, f);
        const arm = i % 4;
        red = mix(red, arm === 0 ? 241 : arm === 1 ? 135 : arm === 2 ? 31 : 242, f);
        green = mix(green, arm === 0 ? 94 : arm === 1 ? 75 : arm === 2 ? 191 : 62, f);
        blue = mix(blue, arm === 0 ? 36 : arm === 1 ? 247 : arm === 2 ? 231 : 140, f);
      }
      const proj = 1.94 / max(0.32, 1.94 - z * zoom);
      let px = midX + x * proj * zoomFactor,
        py = midY - y * proj * zoomFactor;
      if (pressure > 0.01) {
        const vx = (px - touchX) / S,
          vy = (py - touchY) / S,
          rr = vx * vx + vy * vy;
        if (rr < 0.015) {
          const force = (1 - rr / 0.015) ** 3 * pressure * (0.23 + chaos * 0.8);
          px += S * force * (vx * 0.9 - vy * 0.73);
          py += S * force * (vy * 0.9 + vx * 0.73);
          red += 116 * force;
          green += 135 * force;
          blue += 116 * force;
        }
      }
      if (px < 0 || py < 0 || px >= W - 1 || py >= H - 1) continue;
      const ix = px | 0,
        iy = py | 0,
        dx = px - ix,
        dy = py - iy;
      let radiant = brighten * (0.8 + 0.2 * proj) * clamp(0.79 + z * 1.64, 0.18, 1.58) * (1 - 0.29 * sw);
      if (!switching && amount === 0 && current === 2 && to[k + 7] === 3) {
        if (to[k + 2] * cos(yaw - 0.32) * cos(pitch - 0.52) < 0) continue;
      }
      let hue = to[k + 6] / 1024 - phase;
      if (hue < 0) hue += 1;
      if (hue < 0.105) radiant *= 1 + 1.32 * (1 - hue / 0.105) ** 2;
      if (waveT < 1.5) {
        const dist = sqrt(((px - pulseX) / S) ** 2 + ((py - pulseY) / S) ** 2);
        const crest = max(0, 1 - abs(dist - waveT) * 15);
        radiant += crest * (1 - waveT * 0.66) * 1.76;
        green += 90 * crest;
      }
      if (chaos > 0.994) radiant *= 1.32 + 0.67 * sin(t * 2 + i);
      red *= radiant;
      green *= radiant;
      blue *= radiant;
      const at = (iy * W + ix) * 4,
        row = at + W * 4;
      let w = (1 - dx) * (1 - dy);
      buf[at] += red * w;
      buf[at + 1] += green * w;
      buf[at + 2] += blue * w;
      w = dx * (1 - dy);
      buf[at + 4] += red * w;
      buf[at + 5] += green * w;
      buf[at + 6] += blue * w;
      w = (1 - dx) * dy;
      buf[row] += red * w;
      buf[row + 1] += green * w;
      buf[row + 2] += blue * w;
      w = dx * dy;
      buf[row + 4] += red * w;
      buf[row + 5] += green * w;
      buf[row + 6] += blue * w;
    }
    light.putImageData(pixels, 0, 0);
    pen.globalCompositeOperation = "lighter";
    pen.drawImage(field, 0, 0);
    blur.drawImage(field, 0, 0, halo.width, halo.height);
    pen.globalAlpha = 0.5;
    pen.drawImage(halo, 0, 0, W, H);
    // Diffuse the downsampled light, keeping large viewports inexpensive.
    diffuse.drawImage(halo, 0, 0);
    pen.globalAlpha = 0.72;
    pen.drawImage(glow, 0, 0, W, H);
    pen.globalAlpha = 1;
  }
  let active = false,
    run = true,
    loop,
    stamp = 0,
    age = 0,
    previous = 0,
    current = 0,
    progress = 1,
    intro = 0;
  let aimX = 0,
    aimY = 0,
    cursorX = 0,
    cursorY = 0,
    zoom = 1,
    goal = 1,
    yaw = 0,
    pitch = 0,
    dx = 0,
    dy = 0,
    grab;
  let touchX = 0,
    touchY = 0,
    pressure = 0;
  let scatter = 0,
    held = false,
    pulseX = 0,
    pulseY = 0,
    pulseAt = -10,
    noteAt = 0,
    entrance;
  function paint() {
    if (!active) return;
    water(age);
    drawLights(age);
  }
  function frame(ms) {
    if (!active || !run) return;
    const dt = min(0.055, max(0, (ms - stamp) / 1000));
    stamp = ms;
    age += dt;
    pressure *= exp(-dt * 3.1);
    intro = min(1, intro + dt * 0.7);
    progress = min(1, progress + dt * 0.52);
    amount = clamp(amount + dt * (writing ? 1.12 : -1.12), 0, 1);
    letterTime = min(1, letterTime + dt * 2.7);
    scatter = clamp(scatter + dt * (held ? 0.87 : -0.95), 0, 1);
    const ease = 1 - exp(-dt * 5.7);
    aimX = mix(aimX, cursorX, ease);
    aimY = mix(aimY, cursorY, ease);
    zoom = mix(zoom, goal, ease * 1.35);
    if (!grab) {
      yaw += dx * dt;
      pitch = clamp(pitch + dy * dt, -1.65, 1.65);
      dx *= exp(-dt * 4);
      dy *= exp(-dt * 4);
    }
    if (age >= noteAt && audio?.active) {
      noteAt = age + (held ? 0.32 : 1.75 + rand() * 2.5);
      call(held ? "spark" : "song");
    }
    paint();
    loop = requestAnimationFrame(frame);
  }

  // A pair of gliding partials, with slow pitch bends and stereo echoes.
  function call(kind) {
    if (!audio?.active) return;
    const ctx = audio.ctx,
      t = ctx.currentTime;
    const song = kind === "song",
      start = audio.chord[song ? 1 : 3 + ((rand() * 3) | 0)];
    const dur = song ? 4.7 : kind === "spark" ? 1.22 : 2.55;
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand() * 1.34 - 0.67;
    pan.connect(audio.notes);
    for (const ratio of [1, 2.01]) {
      const osc = ctx.createOscillator(),
        v = ctx.createGain(),
        f = start * ratio;
      osc.frequency.setValueAtTime(f * (kind === "release" ? 2.5 : 0.6), t);
      osc.frequency.exponentialRampToValueAtTime(f * (kind === "spark" ? 3 : 1.05), t + dur * 0.33);
      osc.frequency.exponentialRampToValueAtTime(f * (song ? 0.83 : 1), t + dur * 0.9);
      v.gain.setValueAtTime(0, t);
      v.gain.linearRampToValueAtTime((song ? 0.075 : 0.105) / ratio, t + dur * (song ? 0.38 : 0.056));
      v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(v).connect(pan);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }
  function motion(on) {
    cancelAnimationFrame(loop);
    run = on;
    root.classList.toggle("paused", !on);
    const label = on ? "Pause motion" : "Play motion";
    $("stillWater").title = label;
    $("stillWater").setAttribute("aria-label", label);
    if (on) {
      stamp = performance.now();
      loop = requestAnimationFrame(frame);
    } else {
      progress = intro = letterTime = 1;
      amount = writing ? 1 : 0;
      scatter = held ? 1 : 0;
      zoom = goal;
      dx = dy = 0;
      paint();
    }
  }
  function sync() {
    $("deepStatus").textContent = $("soundState").textContent;
    $("waterSound").setAttribute("aria-pressed", String(Boolean(audio?.active)));
    $("waterSound").disabled = $("sound").disabled;
    $("waterSound").hidden = $("sound").hidden;
    $("deepFull").hidden = $("expand").hidden;
    $("deepFull").title = $("expand").title;
    $("deepFull").setAttribute("aria-label", $("expand").title);
  }
  function home() {
    pressure = 0;
    dx = dy = yaw = pitch = 0;
    goal = zoom = 1;
    cursorX = cursorY = aimX = aimY = 0;
  }
  function enter() {
    if (active || inside || gallery.inert || $("launch").disabled) return;
    if ($("notes").matches(":popover-open")) $("notes").hidePopover();
    const box = $("dive").getBoundingClientRect();
    active = true;
    cancelAnimationFrame(raf);
    gallery.inert = true;
    root.hidden = false;
    ocean.focus({ preventScroll: true });
    document.title = "Abyss · Forma";
    if (!plankton) {
      seedVortex();
      environment();
    }
    previous = current;
    progress = 1;
    intro = playing ? 0 : 1;
    scatter = 0;
    home();
    audio?.tune(current);
    call("song");
    noteAt = age + 3.3;
    sync();
    fit();
    motion(playing);
    if (playing) {
      const center = " at " + (box.x + box.width * 0.5) + "px " + (box.y + box.height * 0.5) + "px)";
      entrance = root.animate([{ clipPath: "circle(0%" + center }, { clipPath: "circle(150%" + center }], {
        duration: 1020,
        easing: "cubic-bezier(.68,0,.18,1)",
      });
    }
  }
  function exit() {
    if (!active) return;
    active = false;
    cancelAnimationFrame(loop);
    entrance?.cancel();
    grab = null;
    hold(false);
    if (writing) write(false);
    amount = 0;
    word.value = "";
    audio?.tune(scene);
    gallery.inert = false;
    root.hidden = true;
    document.title = "Forma · Glass Gallery";
    $("dive").focus({ preventScroll: true });
    resize();
  }
  function route() {
    if (location.hash === "#abyss") enter();
    else exit();
  }
  function openDive() {
    if (inside || gallery.inert || $("launch").disabled) return;
    if (location.hash !== "#abyss") history.pushState(null, "", "#abyss");
    enter();
  }
  function leave() {
    history.replaceState(null, "", location.pathname + location.search);
    exit();
  }
  function selectAnimal(step) {
    if (writing) write(false);
    previous = current;
    current = (current + step + 3) % 3;
    progress = run ? 0 : 1;
    home();
    pulseAt = -10;
    audio?.tune(current);
    call("release");
    root.style.setProperty("--index", current);
    $("specimen").textContent = names[current];
    $("deepNumber").textContent = "0" + (current + 1);
    if (run)
      $("specimen").animate(
        [
          { opacity: 0, transform: "translateY(14px)", filter: "blur(9px)" },
          { opacity: 1, transform: "none", filter: "blur(0px)" },
        ],
        { duration: 930, easing: "cubic-bezier(.2,.8,.2,1)" },
      );
    else paint();
  }
  function hold(value) {
    if (held === value) return;
    held = value;
    $("dissolve").classList.toggle("held", value);
    $("holdText").textContent = value ? "Release to reform" : "Hold to dissolve";
    if (active) {
      call(value ? "spark" : "release");
      noteAt = age + 0.38;
      if (!run) {
        scatter = value ? 1 : 0;
        paint();
      }
    }
  }
  function magnify(ratio) {
    goal = clamp(goal * ratio, 0.48, 3.8);
    if (!run) {
      zoom = goal;
      paint();
    }
  }
  $("dissolve").querySelector("svg").innerHTML = Array.from({ length: 43 }, (_, i) => {
    const a = 2.4 * i,
      r = sqrt(i) * 2.12;
    return (
      '<circle cx="' + (16 + r * cos(a)) + '" cy="' + (16 + r * sin(a)) + '" r="' + (1.47 - 0.019 * i) + '"/>'
    );
  }).join("");
  $("dive").onclick = openDive;
  $("surface").onclick = leave;
  $("swimNext").onclick = () => selectAnimal(1);
  $("swimPrev").onclick = () => selectAnimal(-1);
  $("stillWater").onclick = () => motion(!run);
  $("waterSound").onclick = async () => {
    await $("sound").onclick();
    audio?.tune(current);
    sync();
    call("song");
  };
  $("deepFull").onclick = () => $("expand").click();
  $("capture").onclick = () => {
    ocean.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement("a");
      link.download = "Forma - " + (writing ? "Abyss" : names[current]) + ".png";
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 3500);
    });
  };
  $("dissolve").onpointerdown = (e) => {
    if (e.button !== 0) return;
    $("dissolve").setPointerCapture(e.pointerId);
    hold(true);
  };
  $("dissolve").onlostpointercapture = () => hold(false);
  $("dissolve").onclick = (e) => {
    if (e.detail === 0) hold(!held);
  };
  ocean.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    ocean.setPointerCapture(e.pointerId);
    grab = { x: e.clientX, y: e.clientY, last: now() };
    dx = dy = 0;
    pressure = run ? 2 : 0;
    pulseAt = run ? age : -10;
    touchX = pulseX = (e.clientX * W) / innerWidth;
    touchY = pulseY = (e.clientY * H) / innerHeight;
    audio?.chime(1 - e.clientY / innerHeight, (e.clientX / innerWidth) * 2 - 1);
  };
  ocean.onpointermove = (e) => {
    touchX = (e.clientX * W) / innerWidth;
    touchY = (e.clientY * H) / innerHeight;
    if (run) pressure = 1;
    if (!grab) {
      cursorX = (e.clientX / innerWidth) * 2 - 1;
      cursorY = (e.clientY / innerHeight) * 2 - 1;
      return;
    }
    const dt = max(0.008, now() - grab.last);
    const x = (e.clientX - grab.x) * 0.006,
      y = (e.clientY - grab.y) * 0.006;
    yaw += x;
    pitch = clamp(pitch + y, -1.65, 1.65);
    dx = clamp(x / dt, -5, 5);
    dy = clamp(y / dt, -5, 5);
    grab = { x: e.clientX, y: e.clientY, last: now() };
    if (!run) paint();
  };
  ocean.onlostpointercapture = () => {
    if (!run || !grab || now() - grab.last > 0.1) dx = dy = 0;
    grab = null;
  };
  ocean.onwheel = (e) => {
    e.preventDefault();
    magnify(exp(-clamp(e.deltaY, -150, 150) * 0.0015));
  };
  ocean.ondblclick = () => {
    home();
    paint();
  };
  document.addEventListener("fullscreenchange", sync);
  window.addEventListener("blur", () => hold(false));
  window.addEventListener("resize", fit);
  window.addEventListener("hashchange", route);
  window.addEventListener("keyup", (e) => {
    if (active && e.code === "Space") hold(false);
  });
  let keyboardFocus = false;
  window.addEventListener("pointerdown", () => {
    keyboardFocus = false;
  });
  window.addEventListener("keydown", (e) => {
    if (e.code === "Tab") keyboardFocus = true;
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (!active) {
      if (e.code === "KeyB" && !e.repeat) openDive();
      return;
    }
    if (e.code === "Space" && e.target.tagName === "BUTTON" && e.target !== $("dissolve") && keyboardFocus)
      return;
    if (e.code === "Space") {
      e.preventDefault();
      hold(true);
      return;
    }
    if (e.repeat) return;
    if (/^[a-zA-Z0-9]$/.test(e.key)) {
      e.preventDefault();
      if (!writing) write(true);
      word.focus({ preventScroll: true });
      if (word.value.length < word.maxLength) {
        word.value += e.key;
        typeset();
      }
      return;
    }
    switch (e.key.toLowerCase()) {
      case "escape":
        if (writing) write(false);
        else leave();
        break;
      case "arrowleft":
        selectAnimal(-1);
        break;
      case "arrowright":
        selectAnimal(1);
        break;
      case "home":
        home();
        paint();
        break;
      case "+":
      case "=":
        magnify(1.2);
        break;
      case "-":
        magnify(0.83);
        break;
      default:
        return;
    }
    e.preventDefault();
  });
  reduced.addEventListener("change", () => {
    if (active) motion(!reduced.matches);
  });
  route();
})();
