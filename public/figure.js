// Studio renderer: ray-marches the shapes from body.js with soft light, contact shadows and satin materials.
import { build, motionOf, add, sub, dot, cross, unit } from './body.js';
const MAX = 240, PER_TILE = 120, SHADES = 32, TILES = 16, ZOOM = .27, rad = Math.PI / 180;

const fragment = `#version 300 es
precision highp float; precision highp int;
layout(std140) uniform Shapes { vec4 A[${MAX}]; vec4 B[${MAX}]; vec4 C[${MAX}]; vec4 D[${MAX}]; };
uniform int count, shades, list[${PER_TILE}];
uniform vec4 OA[${SHADES}], OB[${SHADES}], joint[8];
uniform vec3 eye, right, upv, fwd, primary, secondary; uniform vec2 range; uniform float mode;
in vec2 uv; out vec4 result;

float part(int i, vec3 p) {
  vec3 pa = p - A[i].xyz, ba = B[i].xyz - A[i].xyz; float g = C[i].w, bb = max(dot(ba, ba), 1e-8);
  if (g > 10.5) { // cushion or slab: runs from A to B, as wide as x
    float l = sqrt(bb); vec3 n = ba / l, u = normalize(cross(n, vec3(1., 0., 0.)));
    float r = min(B[i].w * .9, .022);
    vec3 q = abs(vec3(dot(pa, n) - l * .5, pa.x, dot(pa, u))) - vec3(l * .5, A[i].w, B[i].w) + r;
    return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r;
  }
  if (g > 9.5) {
    float l = sqrt(bb); vec3 n = ba / l; float t = dot(pa, n), r = min(.007, A[i].w * .3);
    vec2 d = vec2(length(pa - n * t) - A[i].w, abs(t - l * .5) - l * .5) + r;
    return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - r;
  }
  float h = clamp(dot(pa, ba) / bb, 0., 1.), r = mix(A[i].w, B[i].w, h), k = D[i].w;
  vec3 q = pa - ba * h;
  if (k == 1.) return length(q) - r;
  q += D[i].xyz * dot(q, D[i].xyz) * (k - 1.);
  float l = length(q);
  return (l - r) * l / max(length(q + D[i].xyz * dot(q, D[i].xyz) * (k - 1.)), 1e-5);
}
float blend(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
// Limbs melt into the body only around their joint, so an arm resting on the chest stays separate.
float bond(vec3 p, int j, float near, float k) { return mix(.003, k, smoothstep(near * 2.3, near * .9, distance(p, joint[j].xyz))); }
vec2 field(vec3 p) {
  float g[9] = float[9](9., 9., 9., 9., 9., 9., 9., 9., 9.), prop = 9.;
  for (int n = 0; n < count; n++) {
    int i = list[n]; float d = part(i, p); int group = int(C[i].w);
    if (group > 8) prop = min(prop, d); else g[group] = blend(g[group], d, C[i].y);
  }
  float armR = blend(g[1], g[5], bond(p, 2, .06, .022)), armL = blend(g[2], g[6], bond(p, 6, .06, .022));
  float legR = blend(g[3], g[7], bond(p, 3, .08, .026)), legL = blend(g[4], g[8], bond(p, 7, .08, .026));
  float d = blend(g[0], armR, bond(p, 0, .1, .034)); d = blend(d, armL, bond(p, 4, .1, .034));
  float legs = blend(legR, legL, .004);
  d = blend(d, legs, mix(.004, .04, max(smoothstep(.24, .1, distance(p, joint[1].xyz)), smoothstep(.24, .1, distance(p, joint[5].xyz)))));
  return vec2(d, prop);
}
float map(vec3 p) { vec2 d = field(p); return min(d.x, d.y); }

float shadow(vec3 p, vec3 l, float soft) {
  float s = 1.;
  for (int i = 0; i < shades; i++) {
    vec3 ba = OB[i].xyz - OA[i].xyz, oa = p - OA[i].xyz;
    float od = dot(oa, l), db = dot(l, ba), bb = dot(ba, ba) + 1e-6, ob = dot(oa, ba);
    vec2 t = vec2(-od * bb + db * ob, ob - od * db) / max(bb - db * db, 1e-6);
    t.y = clamp(t.y, 0., 1.); vec3 q = OA[i].xyz + ba * t.y; t.x = dot(q - p, l);
    if (t.x < .02) continue;
    float d = length(q - p - l * t.x) - OA[i].w, v = clamp(soft * d / t.x + .5, 0., 1.);
    s *= mix(1., v * v * (3. - 2. * v), smoothstep(.02, .09, t.x));
  }
  return s;
}
float crowd(vec3 p, vec3 n) { // light blocked by nearby limbs
  float o = 1.;
  for (int i = 0; i < shades; i++) {
    vec3 ba = OB[i].xyz - OA[i].xyz, pa = p - OA[i].xyz;
    vec3 d = pa - ba * clamp(dot(pa, ba) / (dot(ba, ba) + 1e-6), 0., 1.); float l = max(length(d), OA[i].w);
    o *= 1. - .8 * clamp(dot(-d / l, n), 0., 1.) * OA[i].w * OA[i].w / (l * l);
  }
  return o;
}
float gloss(vec3 n, vec3 v, vec3 l, float rough) {
  vec3 h = normalize(v + l); float a = rough * rough, nh = max(dot(n, h), 0.), d = nh * nh * (a * a - 1.) + 1.;
  float k = a * .5 + .05, nl = max(dot(n, l), 0.), nv = max(dot(n, v), .05);
  return a * a / (3.1416 * d * d) * nl / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
}
vec3 tone(vec3 c) { c = c * (1. + c * .12) / (1. + c * .42); return pow(clamp(c * 1.12, 0., 1.), vec3(1. / 2.2)); }

void main() {
  vec3 ray = normalize(fwd + uv.x * right + uv.y * upv), key = normalize(-right * .55 + vec3(0., 1.25, 0.) - fwd * .85);
  float t = range.x; bool hit = false; float edge = 1.;
  if (count > 0) for (int i = 0; i < 90; i++) {
    float d = map(eye + ray * t);
    if (d < .00035 * t) { hit = true; break; }
    t += d * .92; if (t > range.y) break;
  }
  if (hit) {
    vec3 p = eye + ray * t; vec2 e = vec2(1., -1.) * .0011, f = field(p);
    vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
    vec3 base = vec3(.47, .485, .52); float rough = .46, metal = 0., coat = .035;
    if (f.x <= f.y) {
      float one = 0., two = 0.;
      for (int m = 0; m < count; m++) { int i = list[m]; if (C[i].w > 8.5 || C[i].x < .5) continue;
        float w = 1. - smoothstep(.006, .0115, part(i, p)); if (C[i].x < 1.5) one = max(one, w); else two = max(two, w); }
      base = mix(mix(base, secondary, two * .92), primary, one); rough = mix(rough, .4, max(one, two));
    } else {
      float best = 9.; int near = 0;
      for (int m = 0; m < count; m++) { int i = list[m]; if (C[i].w < 8.5) continue; float d = part(i, p); if (d < best) { best = d; near = i; } }
      float m = C[near].z;
      if (m < 1.5) { base = vec3(.62, .635, .66); rough = .27; metal = 1.; }
      else if (m < 2.5) { base = vec3(.021, .022, .026); rough = .5; }
      else if (m < 3.5) { base = vec3(.045, .047, .058); rough = .56; }
      else { base = vec3(.075, .079, .092); rough = .38; }
    }
    float ao = 1.; for (int i = 1; i <= 3; i++) { float h = .011 * float(i * i); ao -= (h - min(map(p + n * h), h)) * (3.4 / float(i)) / (h * 8.) * .9; }
    ao = clamp(ao, 0., 1.); ao = mix(ao, 1., .12);
    float near = crowd(p, n), lit = shadow(p + n * .012, key, 5.);
    float wrap = clamp((dot(n, key) + .22) / 1.22, 0., 1.);
    vec3 fill = normalize(right * .9 + upv * .15 - fwd * .5), back = normalize(right * .75 + upv * .55 + fwd * .75);
    vec3 sky = mix(vec3(.30, .31, .36), vec3(.80, .83, .90), n.y * .5 + .5);
    vec3 light = sky * .62 * ao * near + vec3(1.10, 1.07, 1.03) * wrap * mix(.42, 1., lit) * mix(ao, 1., .5) + vec3(.55, .60, .74) * .30 * max(dot(n, fill), 0.) * ao;
    vec3 v = -ray; float fres = pow(1. - max(dot(n, v), 0.), 5.);
    vec3 f0 = mix(vec3(coat), base, metal), c = base * light * (1. - metal * .82);
    c += (f0 + (1. - f0) * fres * .5) * (gloss(n, v, key, rough) * 2.6 * lit + gloss(n, v, back, rough) * 1.9 * ao);
    vec3 r = reflect(ray, n); float box = smoothstep(.25, .9, r.y) + .45 * smoothstep(.72, .95, dot(r, fill));
    c += (f0 + (1. - f0) * fres * .7) * box * ao * near * mix(.35, .75, metal);
    c += base * pow(1. - max(dot(n, v), 0.), 3.) * max(dot(n, back), 0.) * .5;
    result = vec4(tone(c), 1.); return;
  }
  // Backdrop and floor shadow
  float dark = 0.;
  if (ray.y < 0.) {
    vec3 p = eye - ray * (eye.y / ray.y); float far = smoothstep(2.3, .9, length(p.xz));
    if (far > 0.) dark = far * (1. - shadow(p + vec3(0., .001, 0.), key, 2.6) * .42 - .58 * pow(crowd(p, vec3(0., 1., 0.)), 1.6));
  }
  dark = clamp(dark, 0., .72);
  if (mode > 1.5) { result = vec4(0., 0., 0., dark * .75); return; }
  if (mode > .5) { result = vec4(vec3(0., .69, .25) * (1. - dark * .5), 1.); return; }
  vec2 q = uv / ${ZOOM.toFixed(2)};
  vec3 wall = mix(vec3(.972, .974, .982), vec3(.900, .905, .926), smoothstep(.15, 1.45, length(q - vec2(-.1, .15))));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  result = vec4(mix(wall, vec3(.33, .34, .42), dark * .8) + grain / 255., 1.);
}`;
const vertex = `#version 300 es
uniform vec4 tile; out vec2 uv;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1), p = mix(tile.xy, tile.zw, c); uv = p * ${ZOOM.toFixed(2)}; gl_Position = vec4(p, 0., 1.); }`;

const modes = { light: 0, green: 1, transparent: 2 };
const linear = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
export const palette = { primary: '#5b34f2', secondary: '#a99cf5' };
let gl, locate, buffer;
const stage = document.createElement('canvas'), shapes = new Float32Array(MAX * 16);
function setup() {
  gl = stage.getContext('webgl2', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('This browser has no WebGL2, which the renderer needs.');
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  buffer = gl.createBuffer(); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buffer); gl.uniformBlockBinding(program, gl.getUniformBlockIndex(program, 'Shapes'), 0);
  gl.bufferData(gl.UNIFORM_BUFFER, shapes.byteLength, gl.DYNAMIC_DRAW);
  const cache = {}; locate = name => cache[name] ??= gl.getUniformLocation(program, name);
}

// Camera distance at which the whole movement fits from every side.
const frames = new Map(), takes = new WeakMap();
function frame(item) {
  const key = item.motion + '|' + item.gear; // The same exercise can change animation in the add window.
  const store = item.take ? takes : frames, id = item.take ?? key;
  if (store.has(id)) return store.get(id);
  const points = (item.take ? [0, .12, .25, .37, .5, .62, .75, .87] : [0, .25, .5]).flatMap(phase => build(item, phase)).flatMap(q => [[q.a, Math.max(q.r1, q.group > 10 ? q.r1 : 0)], [q.b, q.r2]]);
  const low = [9, 0, 9], high = [-9, -9, -9];
  for (const [c, r] of points) c.forEach((v, i) => { low[i] = Math.min(low[i], v - r); high[i] = Math.max(high[i], v + r); });
  const center = low.map((v, i) => (v + high[i]) / 2);
  let distance = 0;
  for (let turn = 0; turn < 360; turn += 30) {
    const sin = Math.sin(turn * rad), cos = Math.cos(turn * rad);
    for (const [c, r] of points) {
      const d = sub(c, center), depth = d[0] * sin + d[2] * cos;
      distance = Math.max(distance, (Math.abs(d[0] * cos - d[2] * sin) + r) / (ZOOM * .93) + depth, (Math.abs(d[1]) + r + Math.abs(depth) * .16) / (ZOOM * .9) + depth);
    }
  }
  const result = { center, distance };
  store.set(id, result);
  return result;
}

export const duration = item => motionOf(item).time;
export function draw(canvas, item, { phase = 0, yaw = 0, pitch = 9, background = 'light', quality = 1.25 } = {}) {
  if (!gl) setup();
  const size = Math.round(canvas.width * quality);
  if (stage.width !== size) stage.width = stage.height = size;
  const { center, distance } = frame(item), prims = build(item, phase);
  if (prims.length > MAX) throw new Error(`${item.id} needs ${prims.length} shapes, over the limit of ${MAX}`);
  const h = (motionOf(item).yaw + yaw) * rad, v = pitch * rad;
  const eye = add(center, [Math.sin(h) * Math.cos(v), Math.sin(v), Math.cos(h) * Math.cos(v)], distance);
  const forward = unit(sub(center, eye)), right = unit([-forward[2], 0, forward[0]]), upward = cross(right, forward);
  prims.forEach((q, i) => {
    shapes.set([...q.a, q.r1], i * 4); shapes.set([...q.b, q.r2], (MAX + i) * 4);
    shapes.set([q.tone, q.blend, q.material, q.group], (MAX * 2 + i) * 4); shapes.set([...q.n, q.k], (MAX * 3 + i) * 4);
  });
  gl.viewport(0, 0, size, size);
  gl.bufferSubData(gl.UNIFORM_BUFFER, 0, shapes);
  for (const [name, value] of Object.entries({ eye, right, upv: upward, fwd: forward, primary: linear(palette.primary), secondary: linear(palette.secondary) })) gl.uniform3fv(locate(name), value);
  const shades = prims.occluders.slice(0, SHADES);
  gl.uniform1i(locate('shades'), shades.length); gl.uniform4fv(locate('OA'), shades.flatMap(o => [...o.a, o.r])); gl.uniform4fv(locate('OB'), shades.flatMap(o => [...o.b, o.r]));
  gl.uniform4fv(locate('joint'), prims.joints.flatMap(j => [...j, 0])); gl.uniform1f(locate('mode'), modes[background]);
  // Each tile only considers the shapes that can touch it, which keeps the detail affordable.
  const balls = prims.map(q => {
    const mid = add(q.a, sub(q.b, q.a), .5), d = sub(mid, eye), depth = dot(d, forward);
    const reach = Math.hypot(...sub(q.b, q.a)) / 2 + (q.group > 10 ? Math.hypot(q.r1, q.r2) : Math.max(q.r1, q.r2)) + (q.group > 8 ? .006 : .03);
    return { x: dot(d, right) / depth / ZOOM, y: dot(d, upward) / depth / ZOOM, r: reach / (depth - reach) / ZOOM * 1.04, near: Math.hypot(...d) - reach, far: Math.hypot(...d) + reach };
  });
  const step = 2 / TILES;
  for (let row = 0; row < TILES; row++) for (let column = 0; column < TILES; column++) {
    const x = -1 + column * step, y = -1 + row * step, inside = [];
    let near = 99, far = 0;
    balls.forEach((b, i) => {
      if (inside.length === PER_TILE || Math.hypot(b.x - Math.max(x, Math.min(b.x, x + step)), b.y - Math.max(y, Math.min(b.y, y + step))) > b.r) return;
      inside.push(i); near = Math.min(near, b.near); far = Math.max(far, b.far);
    });
    gl.uniform4f(locate('tile'), x, y, x + step, y + step); gl.uniform1i(locate('count'), inside.length);
    if (inside.length) gl.uniform1iv(locate('list'), inside);
    gl.uniform2f(locate('range'), Math.max(.05, near), far);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, canvas.width, canvas.width); ctx.drawImage(stage, 0, 0, canvas.width, canvas.width);
}
