/* Canvas 2D renderer for machines without WebGL. Use the same moving tube
   centerlines as Glass. The three material captures in studio.webp sample
   its fragment shader across a hemisphere of view-space normals. */
class SoftwareGlass {
  constructor(canvas) {
    // A canvas bound to a failed or lost GL context cannot switch to 2D.
    // Keep that element as the input surface so dragging still works.
    this.layer = document.createElement("canvas");
    this.layer.setAttribute("aria-hidden", "true");
    this.layer.style.pointerEvents = "none";
    this.ctx = this.layer.getContext("2d");
    this.tile = document.createElement("canvas");
    this.brush = this.tile.getContext("2d");
    this.label = document.createElement("canvas");
    this.ink = this.label.getContext("2d", { willReadFrequently: true });
    this.points = new Float32Array(160 * 64 * 5);
    this.studio = new Image();
    this.studio.onload = () => {
      const strip = document.createElement("canvas");
      strip.width = 1536;
      strip.height = 512;
      const paint = strip.getContext("2d");
      paint.drawImage(this.studio, 0, 0);
      this.colors = new Uint32Array(paint.getImageData(0, 0, 1536, 512).data.buffer);
      if (this.lastFrame) this.draw(this.lastFrame);
    };
    this.studio.src = "assets/studio.webp";
    canvas.before(this.layer);
    canvas.style.opacity = "0";
  }

  setText(canvas) {
    // Cache a small alpha mask for the letters seen through the glass.
    const width = 720;
    this.label.width = width;
    this.label.height = Math.round((width * canvas.height) / canvas.width);
    this.ink.drawImage(canvas, 0, 0, width, this.label.height);
    this.mask = this.ink.getImageData(0, 0, width, this.label.height).data;
  }

  draw(frame) {
    this.lastFrame = frame;
    if (!this.colors) return;
    const { w, h, forms, shape } = frame;
    const scale = Math.min(1.5, window.devicePixelRatio || 1, 960 / (forms[0].r * 2.8));
    const width = Math.round(w * scale),
      height = Math.round(h * scale);
    if (this.layer.width !== width || this.layer.height !== height) {
      this.layer.width = width;
      this.layer.height = height;
    }
    const ctx = this.ctx;
    ctx.resetTransform();
    ctx.clearRect(0, 0, width, height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    // Blend the three lighting maps only during a morph.
    const first = shape.findIndex((v) => v > 0);
    this.offset = first * 512;
    this.palette = this.colors;
    if (shape[first] < 1) {
      this.mixMap ??= new Uint32Array(this.colors.length);
      const src = this.colors,
        out = this.mixMap;
      const a = Math.floor(shape[0] * 256),
        b = Math.floor(shape[1] * 256),
        c = 256 - a - b;
      for (let y = 0; y < 512; y++) {
        for (let i = y * 1536; i < y * 1536 + 512; i++) {
          const x = src[i],
            y0 = src[i + 512],
            z = src[i + 1024];
          const rb = (x & 0xff00ff) * a + (y0 & 0xff00ff) * b + (z & 0xff00ff) * c;
          const g = (x & 0xff00) * a + (y0 & 0xff00) * b + (z & 0xff00) * c;
          out[i] = 0xff000000 | ((rb >>> 8) & 0xff00ff) | ((g >>> 8) & 0xff00);
        }
      }
      this.palette = this.mixMap;
      this.offset = 0;
    }
    for (const body of forms) {
      const size = Math.min(960, Math.ceil(body.r * 2.8 * scale));
      if (!this.image || size > this.tile.width) {
        this.tile.width = this.tile.height = 960;
        this.image = this.brush.createImageData(960, 960);
        this.pixels = new Uint32Array(this.image.data.buffer);
        this.z = new Float32Array(this.pixels.length);
      }
      this.pixels.fill(0, 0, size * 960);
      this.z.fill(-Infinity, 0, size * 960);
      this.size = size;
      this.textScale = 720 / w;
      this.body = body;
      this.mesh(frame, body);
      this.brush.putImageData(this.image, 0, 0, 0, 0, size, size);
      const half = body.r * 1.4;
      ctx.drawImage(this.tile, 0, 0, size, size, body.x - half, body.y - half, 2 * half, 2 * half);
    }
  }

  mesh({ t, shape: [l, b, o], wave, age }, { turn, tilt, roll, bead }) {
    const { sin, cos, hypot, PI } = Math;
    const cols = bead ? 36 : 160,
      rows = bead ? 24 : 64;
    const m = this.points,
      a = t * 0.34,
      scale = this.size / 2.8;
    const cr = cos(roll),
      sr = sin(roll),
      ct = cos(turn),
      st = sin(turn),
      cp = cos(tilt),
      sp = sin(tilt);
    function curve(u) {
      const x = cos(u),
        y = sin(u),
        ring = 0.64 + 0.092 * sin(3 * u + a) + 0.048 * sin(2 * u - a - 0.4);
      const petal = 0.618 + 0.125 * sin(5 * u + a);
      return [
        (l * ring * 1.09 + b * petal) * x + o * 0.296 * (x + 2 * sin(2 * u)),
        (l * ring * 0.92 + b * petal) * y + o * 0.296 * (y + 2 * cos(2 * u)),
        l * (0.21 * sin(2 * u + a + 0.5) + 0.1 * cos(3 * u - a)) +
          b * (0.115 * cos(5 * u + a) + 0.08 * sin(2 * u - a)) +
          o * (-0.38 * cos(3 * u) + 0.05 * cos(u + a)),
        l * (0.355 + 0.072 * cos(3 * u + a + 1.6) + 0.04 * sin(2 * u - a)) +
          b * (0.306 + 0.058 * sin(5 * u + a - 0.4)) +
          o * (0.21 + 0.027 * cos(3 * u + a)),
      ];
    }
    for (let i = 0; i < cols; i++) {
      const u = (i * 2 * PI) / cols;
      const base = curve(u),
        lo = curve(u - 0.004),
        hi = curve(u + 0.004);
      let dx = hi[0] - lo[0],
        dy = hi[1] - lo[1],
        dz = hi[2] - lo[2];
      const blend = 0.35 * l + 0.44 * b,
        mul = (1 - blend) / (hypot(dx, dy, dz) || 1);
      dx = dx * mul - blend * sin(u);
      dy = dy * mul + blend * cos(u);
      dz *= mul;
      const horiz = hypot(dx, dy) || 1,
        len = hypot(dx, dy, dz) || 1;
      const hx = dy / horiz,
        hy = -dx / horiz;
      for (let j = 0; j < rows; j++) {
        const v = bead ? (j / (rows - 1) - 0.5) * PI : (j * 2 * PI) / rows;
        let x, y, z;
        if (bead) {
          x = cos(u) * cos(v);
          y = sin(u) * cos(v);
          z = sin(v);
          const r = 1 + 0.055 * sin(3 * x + t + bead) * cos(3 * y + t * 0.7);
          x *= r;
          y *= r;
          z *= r;
        } else {
          const r =
            base[3] +
            l * (0.021 * sin(4 * u + 3 * v - t * 0.67) + 0.014 * cos(6 * u - 2 * v + t * 0.51)) +
            b * 0.029 * cos(5 * u + 3 * v + t * 0.68) +
            o * 0.01 * sin(8 * u + 3 * v + t) +
            wave * 0.052 * cos(8 * u + 3 * v - age * 11);
          x = base[0] + r * (hx * cos(v) + ((hy * dz) / len) * sin(v));
          y = base[1] + r * (hy * cos(v) - ((hx * dz) / len) * sin(v));
          z = base[2] + ((r * horiz) / len) * sin(v);
        }
        const rx = cr * x - sr * y,
          ry = sr * x + cr * y,
          rz = st * rx + ct * z;
        const k = (i * rows + j) * 5;
        m[k] = this.size * 0.5 + scale * (ct * rx - st * z);
        m[k + 1] = this.size * 0.5 - scale * (cp * ry - sp * rz);
        m[k + 2] = scale * (sp * ry + cp * rz);
      }
    }
    // Compute smooth normals from neighboring vertices. Screen Y points down.
    const stride = rows * 5;
    const angle = (bead || 0) + 0.16 * sin(t * 0.4),
      c = cos(angle),
      s = sin(angle);
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const k = i * stride + j * 5;
        const left = ((i + cols - 1) % cols) * stride + j * 5,
          right = ((i + 1) % cols) * stride + j * 5;
        const top = i * stride + ((j + rows - 1) % rows) * 5,
          bottom = i * stride + ((j + 1) % rows) * 5;
        const ux = m[right] - m[left],
          uy = m[left + 1] - m[right + 1],
          uz = m[right + 2] - m[left + 2];
        const vx = m[bottom] - m[top],
          vy = m[top + 1] - m[bottom + 1],
          vz = m[bottom + 2] - m[top + 2];
        let nx = uy * vz - uz * vy,
          ny = uz * vx - ux * vz,
          nz = ux * vy - uy * vx;
        if (bead && (j === 0 || j === rows - 1)) {
          nx = m[k] - this.size * 0.5;
          ny = this.size * 0.5 - m[k + 1];
          nz = m[k + 2];
        }
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const f = 255 / Math.sqrt(len * (len + Math.max(0, nz)));
        m[k + 3] = 255.5 + (c * nx - s * ny) * f;
        m[k + 4] = 255.5 - (s * nx + c * ny) * f;
      }
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows - (bead ? 1 : 0); j++) {
        const p = i * stride + j * 5,
          q = ((i + 1) % cols) * stride + j * 5;
        const next = j + 1 === rows ? 5 - stride : 5;
        this.triangle(p, q, p + next);
        this.triangle(p + next, q, q + next);
      }
  }

  triangle(a, b, c) {
    const m = this.points,
      x = m[a],
      y = m[a + 1];
    const ux = m[b] - x,
      uy = m[b + 1] - y,
      vx = m[c] - x,
      vy = m[c + 1] - y;
    const det = ux * vy - uy * vx;
    if (det >= -1e-7) return;
    const x0 = Math.max(0, Math.ceil(Math.min(x, m[b], m[c]))),
      x1 = Math.min(this.size - 1, Math.floor(Math.max(x, m[b], m[c])));
    const y0 = Math.max(0, Math.ceil(Math.min(y, m[b + 1], m[c + 1]))),
      y1 = Math.min(this.size - 1, Math.floor(Math.max(y, m[b + 1], m[c + 1])));
    const z = m[a + 2],
      dz1 = m[b + 2] - z,
      dz2 = m[c + 2] - z;
    const u = m[a + 3],
      du1 = m[b + 3] - u,
      du2 = m[c + 3] - u;
    const v = m[a + 4],
      dv1 = m[b + 4] - v,
      dv2 = m[c + 4] - v;
    const body = this.body,
      step = (body.r * 2.8) / this.size,
      lens = body.r * 0.0015;
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const p = ((i - x) * vy - (j - y) * vx) / det,
          q = ((j - y) * ux - (i - x) * uy) / det;
        if (p < 0 || q < 0 || p + q > 1) continue;
        const at = j * 960 + i,
          depth = z + dz1 * p + dz2 * q;
        if (depth < this.z[at]) continue;
        this.z[at] = depth;
        const tx = (u + du1 * p + du2 * q) | 0,
          ty = (v + dv1 * p + dv2 * q) | 0;
        let rgba = this.palette[this.offset + ty * 1536 + tx];
        if (!body.bead && this.mask) {
          const mx = ((body.x + (i - this.size * 0.5) * step - (tx - 256) * lens) * this.textScale) | 0;
          const my = ((body.y + (j - this.size * 0.5) * step - (ty - 256) * lens) * this.textScale) | 0;
          const opacity = this.mask[(my * 720 + mx) * 4 + 3];
          if (opacity && mx >= 0 && mx < 720) {
            const k = 256 - Math.round(0.76 * opacity);
            rgba =
              0xff000000 |
              ((((rgba & 0xff00ff) * k) >>> 8) & 0xff00ff) |
              ((((rgba & 0xff00) * k) >>> 8) & 0xff00);
          }
        }
        this.pixels[at] = rgba;
      }
  }
}
