/* Indexed, closed parametric surfaces. All dimensions below are in sculpture
   space. The same geometry is used for idle motion, touch and morphing. */
class Glass {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      depth: true,
      powerPreference: "low-power",
    }));
    if (!gl) throw Error("WebGL 2 unavailable");

    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }

    attach(
      gl.VERTEX_SHADER,
      `#version 300 es
    precision highp float;
    layout(location=0) in vec2 uv;
    uniform vec2 projection;
    uniform vec2 center;
    uniform float t, wave, age, size, bead, turn, tilt, roll;
    uniform vec3 shape;
    out vec3 normal, position;
    out float depth;
    const float tau = 6.28318530718;

    mat2 rotation(float angle) {
      float c = cos(angle), s = sin(angle);
      return mat2(c, s, -s, c);
    }
    vec3 rotate(vec3 p) {
      p.xy = rotation(roll) * p.xy;
      p.xz = rotation(turn) * p.xz;
      p.yz = rotation(tilt) * p.yz;
      return p;
    }
    // A centerline and a tube radius for each study.
    vec4 curve(float u) {
      vec2 sc = vec2(cos(u), sin(u));
      float a = t*.34;
      float ring = .64 + .092*sin(3.*u+a) + .048*sin(2.*u-a-.4);
      vec4 liquid = vec4(ring*sc*vec2(1.09,.92),
                        .21*sin(2.*u+a+.5)+.1*cos(3.*u-a),
                        .355+.072*cos(3.*u+a+1.6)+.04*sin(2.*u-a));
      float petal = .618+.125*sin(5.*u+a);
      vec4 bloom = vec4(petal*sc, .115*cos(5.*u+a)+.08*sin(2.*u-a),
                        .306+.058*sin(5.*u+a-.4));
      vec4 orbit = vec4(.296*(sc+2.*vec2(sin(2.*u),cos(2.*u))),
                        -.38*cos(3.*u)+.05*cos(u+a),
                        .21+.027*cos(3.*u+a));
      return shape.x*liquid+shape.y*bloom+shape.z*orbit;
    }
    vec4 surface(vec2 p) {
      float u = p.x, v = p.y;
      if (bead > 0.) {
        v = (v - 3.141593)*.5;
        vec3 n = vec3(cos(u)*cos(v),sin(u)*cos(v),sin(v));
        float r = 1.+.055*sin(3.*n.x+t+bead)*cos(3.*n.y+t*.7);
        return vec4(n*r,.36);
      }
      vec4 base = curve(u);
      vec3 tangent = normalize(curve(u+.004).xyz-curve(u-.004).xyz);
      vec3 along = normalize(mix(tangent,vec3(-sin(u),cos(u),0.),.35*shape.x+.44*shape.y));
      vec3 horizontal = normalize(cross(along,vec3(0.,0.,1.)));
      vec3 up = cross(horizontal,along);
      vec3 n = horizontal*cos(v)+up*sin(v);
      float r = base.w;
      r += shape.x*(.021*sin(4.*u+3.*v-t*.67)+.014*cos(6.*u-2.*v+t*.51));
      r += shape.y*.029*cos(5.*u+3.*v+t*.68);
      r += shape.z*.010*sin(8.*u+3.*v+t);
      r += wave*.052*cos(8.*u+3.*v-age*11.);
      return vec4(base.xyz+r*n,r);
    }

    void main() {
      vec2 st = uv*tau;
      vec4 p = surface(st);
      vec3 u = surface(st+vec2(.004,0)).xyz-surface(st-vec2(.004,0)).xyz;
      vec3 v = surface(st+vec2(0,.004)).xyz-surface(st-vec2(0,.004)).xyz;
      normal = rotate(normalize(bead > 0. && abs(p.z) > .999 ? p.xyz : cross(u,v)));
      position = rotate(p.xyz);
      depth = p.w;
      vec2 screen = center+position.xy*size;
      gl_Position = vec4(screen*projection, -.35*position.z*size*projection.y-(bead > 4. ? .45 : 0.), 1.);
    }`,
    );

    attach(
      gl.FRAGMENT_SHADER,
      `#version 300 es
    precision highp float;
    uniform sampler2D lettering;
    uniform vec2 pixels, projection;
    uniform float t, wave, age, size, bead;
    uniform vec3 shape;
    in vec3 normal, position;
    in float depth;
    out vec4 color;

    float band(float a, float b, float softness, float x) {
      return smoothstep(a-softness,a+softness,x)*(1.-smoothstep(b-softness,b+softness,x));
    }
    // Curved white light boxes, black flags and colored bounce light.
    vec3 studio(vec3 d, float blur) {
      d.xy = mat2(cos(bead),sin(bead),-sin(bead),cos(bead))*d.xy;
      float h = d.y-.19*d.x+.06*d.z;
      float s = d.x+.27*d.y;
      vec3 white = vec3(1.,.992,1.);
      vec3 sky = vec3(.79,.81,.99);
      vec3 light = mix(vec3(.44,.37,.70), sky, smoothstep(-.76,.46,h));
      light = mix(light,white,.77*smoothstep(-.4,.95,-d.z));
      light = mix(light,vec3(.99,.88,.90),smoothstep(.0,.68,-d.y));
      light = mix(light,vec3(.078,.04,.16),.96*band(-.45,-.16,.045+blur,h)*smoothstep(-.6,.1,d.z));
      light = mix(light,vec3(.10,.05,.22),band(.39,.66,.025+blur,s)*smoothstep(-.3,.15,-h));
      light *= 1.-.86*band(-.84,-.74,.01+blur,d.x+.31*d.y);
      light += vec3(1.01)*band(.65,.94,.03+blur,h)*(1.-smoothstep(-.05,.3,d.x));
      light += vec3(.6)*band(.38,.57,.012+blur,d.y+.38*d.z)*smoothstep(.18,.67,d.x);
      light += vec3(.5)*band(-.28,-.20,.006+blur,d.x-.45*d.y)*smoothstep(.5,.91,-d.z);
      light += vec3(.88)*band(-.69,-.55,.015+blur,h)*smoothstep(-.7,.1,d.z);
      return light;
    }
    vec3 pigment(float x) {
      vec3 indigo = shape.x*vec3(.15,.06,.70)+shape.y*vec3(.62,.018,.13)+shape.z*vec3(.01,.20,.63);
      vec3 cyan = shape.x*vec3(.33,.86,1.)+shape.y*vec3(1.,.70,.29)+shape.z*vec3(.10,.97,.94);
      vec3 rose = shape.x*vec3(1.,.35,.61)+shape.y*vec3(.99,.20,.22)+shape.z*vec3(.31,.52,.99);
      vec3 gold = shape.x*vec3(1.,.58,.22)+shape.y*vec3(1.,.89,.52)+shape.z*vec3(.62,1.,.62);
      float z=fract(x)*6.;
      vec3 c = mix(indigo,cyan,smoothstep(0.,1.,z));
      c=mix(c,vec3(.94,.92,1.),smoothstep(1.,2.,z));
      c=mix(c,rose,smoothstep(2.,3.,z));
      c=mix(c,gold,smoothstep(3.,4.,z));
      c=mix(c,vec3(.80,.51,1.),smoothstep(4.,5.,z));
      return mix(c,indigo,smoothstep(5.,6.,z));
    }
    float letters(vec2 v) {
      return texture(lettering,vec2(v.x,1.-v.y)).a;
    }
    void main() {
      vec3 n = normalize(normal);
      vec3 p = position;
      vec3 eye = vec3(0.,0.,-1.);
      float cosI = max(0.,n.z);
      float rim = 1.-cosI;
      vec3 r = reflect(eye,n);
      vec3 through = refract(eye,n,.69);
      float w = sin(3.2*p.y+2.6*p.z+.54*t)*.28+.21*sin(2.95*p.x-3.1*p.y+t*.36);
      float thickness = depth*2.;
      // Analytic rear interface of the rounded tube.
      vec3 exitN = normalize(n+through*(1.70+.14*w)+.12*vec3(p.y,p.x,-p.z));
      vec3 inner = reflect(through,exitN);
      vec3 path = normalize(through-.93*vec3(n.xy,-.11)+.16*p);
      vec2 frag = gl_FragCoord.xy / pixels;
      vec2 shift = (path.xy*.34+through.xy*.6)*thickness*size*projection*.5;
      vec2 coord = frag+shift;
      vec3 mask = vec3(letters(coord+shift*.07),letters(coord),letters(coord-shift*.075));
      vec2 direct=frag+shift*.17*vec2(-1.,1.);
      vec3 lens = vec3(letters(direct-shift*.023),letters(direct),letters(direct+shift*.023));
      mask = max(mask, lens*.64);
      vec3 back = studio(path,.073);
      vec3 intern = studio(inner,.018);
      vec3 front = studio(r,.0);
      float angle = dot(r,vec3(.28,.56,.21))+.16*w;
      float sheen = angle+.38*rim+.24*w+.38+p.y*.26+.053*bead;
      vec3 tint = pigment(sheen);
      vec3 tint2 = pigment(.4+.2*inner.x+.25*inner.y+w*.38+rim*.88+p.x*.15+.04*bead);
      vec3 glass = mix(vec3(.942,.937,.99),back,.44+.29*rim);
      glass *= mix(vec3(1.),tint,.43+.35*smoothstep(.04,.5,rim));
      glass *= 1.-min(mask,vec3(1.))*.94;
      float bounce = smoothstep(.08,.64,rim+.075*w);
      glass = mix(glass,intern*tint2*1.1, (.34+.53*bounce)*smoothstep(.0,.43,rim+.13));
      glass += (.11+.20*bounce)*max(vec3(0.),intern-1.)*tint;
      glass *= 1.-.55*band(.59,.68,.05,rim+.1*w);
      glass += tint*.25*band(.72,.80,.04,rim+.1*w);
      float f = .06+.90*pow(rim,3.);
      glass = mix(glass,front*(.35+.65*tint),f);
      glass += (front-.72)*(.14+.24*rim);
      glass += max(vec3(0.),front-1.)*(.28+.26*rim);
      // Narrow, dispersed rim and studio strip reflections.
      float line = r.y+.37*r.x+.28*r.z;
      glass += vec3(.99,.975,1.)*(.82*band(.725,.777,.006,line)+.34*band(.679,.687,.003,line))*smoothstep(-.07,.42,-r.x);
      glass += .75*band(.72,.745,.006,-r.x+.43*r.y+.31*r.z)*smoothstep(-.18,.38,-r.y);
      glass += .88*band(.91,.935,.008,r.x-.14*r.y-.03*r.z);
      glass += tint2*.33*band(.84,.9,.025,rim);
      glass *= .78+.22*smoothstep(.0,.09,cosI);
      glass = (glass-.5)*1.13+.47;
      glass = mix(glass,glass*(.11+.23*tint),lens*.83);
      glass += tint2*.06*rim;
      color = vec4(clamp(glass,0.,1.),1.);
    }`,
    );

    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    this.loc = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(program, i).name;
      this.loc[name] = gl.getUniformLocation(program, name);
    }
    function grid(cols, rows) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const points = [],
        indices = [];
      for (let x = 0; x <= cols; x++) {
        for (let y = 0; y <= rows; y++) {
          points.push(x / cols, y / rows);
          if (x === cols || y === rows) continue;
          const i = x * (rows + 1) + y,
            j = i + rows + 1;
          indices.push(i, j, i + 1, i + 1, j, j + 1);
        }
      }
      const vertex = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vertex);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.enableVertexAttribArray(0);
      const index = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
      return { vao, count: indices.length };
    }
    this.main = grid(320, 144);
    this.bubble = grid(64, 40);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
  }

  setText(canvas) {
    const gl = this.gl;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  }
  draw(frame) {
    const { w, h, t, shape, age, wave, forms } = frame;
    const gl = this.gl,
      u = this.loc;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(u.projection, 2 / w, 2 / h);
    gl.uniform2f(u.pixels, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(u.t, t);
    gl.uniform3fv(u.shape, shape);
    gl.uniform1f(u.age, age);
    gl.uniform1f(u.wave, wave);
    for (const { x, y, r, turn, tilt, roll, bead = 0 } of forms) {
      const mesh = bead ? this.bubble : this.main;
      gl.bindVertexArray(mesh.vao);
      gl.uniform2f(u.center, x - w / 2, h / 2 - y);
      gl.uniform1f(u.size, r);
      gl.uniform1f(u.bead, bead);
      gl.uniform1f(u.turn, turn);
      gl.uniform1f(u.tilt, tilt);
      gl.uniform1f(u.roll, roll);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
    }
  }
}
