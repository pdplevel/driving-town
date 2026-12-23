// Everything made of light that shows him the way: the ribbon on the road, the stopping place, the marker above it and the bay numbers.
// One object: build it once, call update() every frame. Nothing here changes the rules of the game.
import * as T from './lib/three.module.min.js';
import { LOT, HALF, BLOCK, ZEBRA, clamp } from './sim.js';
import { drawBadge, iconUrl } from './icons.js';
const { sin, cos, abs, min, max, PI, hypot, atan2 } = Math, step = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// How far the ground lies above a path's own height: the open roads a little, driveways and the car park a kerb.
const lift = (x, z) => {
  if (abs(x) > BLOCK + 9 || abs(z) > BLOCK + 9) return .014; const lot = x > 20 && x < 54 && z > HALF - .5 && z < 67, home = abs(x + 52) < 3 && z > HALF - .5 && z < 24; if (!lot && !home) return .002;
  const off = v => min(abs(v), abs(abs(v) - BLOCK)), t = clamp((min(off(x), off(z)) - HALF + .5) / 1.2, 0, 1); return (home ? .195 : .172) * t * t * (3 - 2 * t);
};
// Light lies over the road: the solid part covers it, the glow adds to it. Colours go to the screen as written.
const LIGHT = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, toneMapped: false };
const glsl = (uniforms, vertexShader, fragmentShader, more = {}) => new T.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), vertexShader, fragmentShader, ...LIGHT, ...more });
const GREEN = 'vec3(.03,.86,.34)', MINT = 'vec3(.84,1.,.86)', GOLD = 'vec3(1.,.76,.08)', CREAM = 'vec3(1.,.97,.78)', HEAT = `mix(mix(vec3(.16,.72,1.), vec3(1.,.93,.62), min(1., warm * 2.)), vec3(1.,.7,.04), max(0., warm * 2. - 1.))`, ICE = 'vec3(.86,.97,1.)';

// ---- The ribbon. Rows of points along the way; the shader paints the light and the flowing arrows.
const ROWS = 66, WIDE = 1.55;
function ribbon() {
  const g = new T.BufferGeometry(), pos = new Float32Array(ROWS * 9), way = new Float32Array(ROWS * 12), hot = new Float32Array(ROWS * 3), ix = [];
  for (let i = 0; i < ROWS - 1; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  for (const [k, a, n] of [['position', pos, 3], ['way', way, 4], ['hot', hot, 1]]) g.setAttribute(k, new T.BufferAttribute(a, n).setUsage(T.DynamicDrawUsage)); g.setIndex(ix);
  const m = new T.Mesh(g, glsl({ flow: 0, hold: 1e3, wait: 0, show: 0 },
    `attribute vec4 way; attribute float hot; varying vec4 w; varying float h; varying vec2 p; void main() { w = way; h = hot; p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    `uniform float flow, hold, wait, show; varying vec4 w; varying float h; varying vec2 p;
    float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
    void main() {
      float x = abs(w.x), px = fwidth(w.x) + .001;
      float core = 1. - smoothstep(.8 - px, .84 + px, x), rail = exp(-pow((x - .76) / (.055 + px), 2.)), halo = exp(-pow(max(0., x - .6) * 2.5, 2.)) * (1. - smoothstep(1.2, 1.55, x));
      float f = (w.y + x * 1.75) / 4.4 - flow, a = fwidth((w.y + x * 1.75) / 4.4) * .8 + .004, c = fract(f);
      float arrow = smoothstep(.3, .74, c) * (1. - smoothstep(.88 - a, .88 + a, c)) * (1. - smoothstep(.6, .66 + px, x)), tip = smoothstep(.56, .66, c) * (1. - smoothstep(.88 - a, .88 + a, c)) * (1. - smoothstep(.6, .66 + px, x)), far = smoothstep(.22, .5, a);
      arrow = mix(arrow, .4, far); tip = mix(tip, .32, far);
      float past = smoothstep(-.6, .6, w.z - hold) * wait, wave = .88 + .12 * sin(w.y * .42 - flow * 5.);
      // White paint stays on top of the light: crossings show between their stripes, stop lines stay clear.
      vec2 q = abs(p); float m = max(q.x, q.y), n = min(q.x, q.y), u = q.x > q.y ? p.y : p.x, in4 = 1. - smoothstep(4.6, 4.9, n), cross4 = band(m, 5.95, 8.95, .1) * in4, line4 = (band(m, 10.12, 10.68, .1) + band(m, 59.05, 60.15, .1)) * in4, zeb = band(p.x, ${(ZEBRA.x - 1.5).toFixed(2)}, ${(ZEBRA.x + 1.5).toFixed(2)}, .1) * (1. - step(4.9, q.y));
      float stripe = 1. - smoothstep(.26, .32, abs(fract(mix(u, p.y, zeb) + .5) - .5)), paint = max(line4, max(cross4, zeb) * mix(.25, .92, stripe));
      vec3 green = mix(${GREEN}, vec3(.3, 1., .2), h * .55), col = mix(green, ${MINT}, clamp(tip * 1.15 + rail * .55 + h * .12, 0., 1.));
      float solid = core * (.2 + .22 * x * x + .1 * h) + core * arrow * .4 + core * tip * .4 + rail * .55, v = w.w * show * wave * (1. - paint) * (1. - past * .86);
      solid = clamp(solid, 0., .97) * v; float glow = (halo * (.34 + .34 * h) + core * .1) * v * (1. - solid * .75);
      gl_FragColor = vec4(col * solid + green * glow, solid);
    }`)); m.frustumCulled = false; m.renderOrder = 3; return { m, pos, way, hot, g, u: m.material.uniforms };
}

// ---- The stopping place: a rounded frame with arrows running to its middle, and a low curtain of light around it.
const NX = 6, NY = 16, LOOP = 80;
function place() {
  const floor = new T.BufferGeometry(), ix = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } floor.setIndex(ix);
  const n = (NX + 1) * (NY + 1); floor.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); floor.setAttribute('at', new T.BufferAttribute(new Float32Array(n * 2), 2));
  const wall = new T.BufferGeometry(), jx = []; for (let i = 0; i < LOOP; i++) { const a = i * 2; jx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); } wall.setIndex(jx); wall.setAttribute('position', new T.BufferAttribute(new Float32Array((LOOP + 1) * 6), 3)); wall.setAttribute('at', new T.BufferAttribute(new Float32Array((LOOP + 1) * 6), 3));
  const uniforms = { t: 0, show: 0, warm: 0, burst: 0, half: new T.Vector2(2, 6) };
  const F = new T.Mesh(floor, glsl(uniforms, `attribute vec2 at; varying vec2 p; void main() { p = at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    `uniform float t, show, warm; uniform vec2 half_; varying vec2 p;
    void main() {
      vec2 q = abs(p) - half_ + .9; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .9, px = fwidth(d) + .002;
      float beat = .5 + .5 * sin(t * 7.), frame = smoothstep(-.34 - px, -.3, d) * (1. - smoothstep(-.06, -.02 + px, d)), in1 = 1. - smoothstep(-.3, -.2 + px, d), glow = d > 0. ? exp(-d * 4.5) : exp(d * 1.5);
      float y = abs(p.y), x = abs(p.x), f = (y - x * .8 + t * 2.6) / 2.1, a = fwidth((y - x * .8) / 2.1) + .01, c = fract(f), arrow = smoothstep(.12 - a, .12 + a, c) * (1. - smoothstep(.3, .74, c)) * (1. - smoothstep(half_.x * .6, half_.x * .6 + .1 + px, x)) * smoothstep(.5, 1.6, y - x * .5) * in1; arrow = mix(arrow, .2 * in1, smoothstep(.25, .6, a));
      vec3 base = ${HEAT}, light = mix(${ICE}, ${CREAM}, warm);
      float solid = clamp(in1 * (.2 + warm * (.22 + .12 * beat)) + arrow * (.85 - .35 * warm) + frame * .96, 0., .97) * show;
      vec3 col = mix(base, light, clamp(arrow * .75 + frame * (.72 + .28 * beat * warm), 0., 1.));
      gl_FragColor = vec4(col * solid + base * (glow * (.4 + .35 * warm * beat) * (1. - solid) + in1 * warm * (.26 + .2 * beat)) * show, solid);
    }`.replaceAll('half_', 'half2'))), u = F.material.uniforms; u.half2 = u.half; delete u.half;
  const W = new T.Mesh(wall, glsl({}, `attribute vec3 at; uniform float burst; varying vec3 p; void main() { p = at; vec3 q = position; q.y += at.y * at.z * (1. + burst * 1.4); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
    `uniform float t, show, warm, burst; varying vec3 p;
    void main() {
      float h = p.y, s = .62 + .38 * sin(p.x * 2.3 + 1.7 * sin(t * .8 + p.x * .37)) * sin(p.x * 4.1 - t * 1.1), low = pow(1. - h, 2.2), foot = exp(-h * 16.);
      vec2 g = vec2(p.x * 1.6, h * p.z * 1.9 - t * .75); float r = fract(sin(dot(floor(g), vec2(12.99, 78.23))) * 43758.5), k = length((fract(g) - .5 - (r - .5) * .5) * vec2(1., 1.)), spark = step(.62, r) * exp(-k * k * 90.) * (1. - h) * 1.1;
      vec3 base = ${HEAT}, light = mix(${ICE}, ${CREAM}, warm); float beat = .8 + .2 * sin(t * 7.) * warm;
      gl_FragColor = vec4((base * low * s * (.62 + .25 * warm) + light * (foot * .5 + spark)) * show * beat, 0.);
    }`, { side: T.DoubleSide, polygonOffset: false })); for (const k of ['t', 'show', 'warm', 'burst']) W.material.uniforms[k] = u[k];
  F.renderOrder = 3; W.renderOrder = 5; F.visible = W.visible = false;
  // Lays both along a path, so they follow its bends and slopes. Past the end of the path they go straight on.
  const lay = (seg, s0, side, hw, hl) => {
    u.half2.value.set(hw, hl); const P = (x, y, up) => { const s = s0 + y, over = s < 0 ? s : max(0, s - seg.len), q = seg.at(clamp(s, 0, seg.len), side + x); q.x += sin(q.h) * over; q.z -= cos(q.h) * over; q.y += lift(q.x, q.z) + up; return q; }, ap = floor.attributes.position, aa = floor.attributes.at, m = .75;
    for (let j = 0, k = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, k++) { const x = (i / NX * 2 - 1) * (hw + m), y = (j / NY * 2 - 1) * (hl + m), q = P(x, y, .035); ap.setXYZ(k, q.x, q.y, q.z); aa.setXY(k, x, y); }
    const r = .9, bp = wall.attributes.position, ba = wall.attributes.at, a = hw - .2 - r, b = hl - .2 - r, total = 4 * (a + b) + 2 * PI * r; // Around the frame, starting at the back left.
    for (let i = 0; i <= LOOP; i++) { let d = i / LOOP * total, x = 0, y = 0; const arcs = [[2 * b, 0, -1, 0], [2 * a, 1, 0, 1], [2 * b, 0, 1, 0], [2 * a, -1, 0, -1]], arc = PI * r / 2; for (let e = 0; e < 4; e++) { const [n] = arcs[e]; if (d <= n || e === 3 && d <= n) { [x, y] = [[-a - r, -b + d], [-a + d, b + r], [a + r, b - d], [a - d, -b - r]][e]; break; } d -= n; if (d <= arc || e === 3) { const w = min(d, arc) / r, [cx, cy, a0] = [[-a, b, PI], [a, b, PI / 2], [a, -b, 0], [-a, -b, -PI / 2]][e]; x = cx + cos(a0 - w) * r; y = cy + sin(a0 - w) * r; break; } d -= arc; }
      const q = P(x, y, .03), tall = .55 + 1.15 * (1 - step(b * .72, b + r, abs(y))); for (const e of [0, 1]) { bp.setXYZ(i * 2 + e, q.x, q.y, q.z); ba.setXYZ(i * 2 + e, i / LOOP * total, e, tall); } }
    for (const g of [floor, wall]) { for (const k of ['position', 'at']) g.attributes[k].needsUpdate = true; g.computeBoundingSphere(); g.boundingSphere.radius += 2; }
  };
  return { F, W, u, lay };
}

// ---- The marker: a glossy gold drop with a picture behind glass. Its own depth is squeezed to the front, so nothing hides it.
function marker() {
  const u = { far: { value: 10 }, fade: { value: 1 }, t: { value: 0 }, map: { value: null } }, front = '\ngl_Position.z = -.4 * far / max(.1, -mvPosition.z) * gl_Position.w;', R = .385, cy = .605;
  const s = new T.Shape(), a0 = -PI / 2 + .62; s.moveTo(0, .03); s.quadraticCurveTo(.11, .17, cos(a0) * R, cy + sin(a0) * R); s.absarc(0, cy, R, a0, PI - a0 + 0, false); s.quadraticCurveTo(-.11, .17, 0, .03);
  const parts = [[new T.ExtrudeGeometry(s, { depth: .07, bevelSize: .035, bevelThickness: .05, bevelSegments: 5, curveSegments: 26 }).translate(0, 0, -.035), '#ffae00'], [new T.TorusGeometry(.335, .026, 10, 56).scale(1, 1, 1.3).translate(0, cy, .088), '#ffffff']], pos = [], nor = [], col = [], c = new T.Color();
  for (const [g0, k] of parts) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); c.set(k); for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b); }
  const g = new T.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3));
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .2, metalness: .35, envMapIntensity: 1.25, emissive: '#ff8a00', emissiveIntensity: .3, transparent: true, fog: false }); mat.onBeforeCompile = q => { q.uniforms.far = u.far; q.vertexShader = 'uniform float far;\n' + q.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + front); }; mat.customProgramCacheKey = () => 'marker';
  const body = new T.Mesh(g, mat), face = new T.Mesh(new T.CircleGeometry(.335, 48).translate(0, cy, .092), new T.ShaderMaterial({ uniforms: u, transparent: true, toneMapped: false,
    vertexShader: `uniform float far; varying vec2 v; void main() { v = uv * 2. - 1.; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;${front} }`,
    fragmentShader: `uniform sampler2D map; uniform float fade, t; varying vec2 v; void main() { float r = length(v); vec3 c = texture2D(map, v * .5 + .5).rgb; c *= 1. - .42 * smoothstep(.72, 1., r) * smoothstep(-.6, .7, v.y);
      float top = (1. - smoothstep(.9, .94, length(v - vec2(0., .02)))) * smoothstep(1.06, 1.12, length((v - vec2(.12, -.86)) * vec2(.86, 1.))), sweep = exp(-pow((v.x + v.y * .5 + 3. - mod(t * 1.5, 7.)) * 5., 2.)); c = mix(c, vec3(1.), top * (.16 + .3 * smoothstep(.2, 1., v.y)) + sweep * .5); gl_FragColor = vec4(c, fade); }` }));
  const top = new T.Group(); top.add(body, face); body.renderOrder = 9; face.renderOrder = 10; body.frustumCulled = face.frustumCulled = false;
  // A soft beam down to the ground, with rings spreading from its foot.
  const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0, -1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3)); b.setAttribute('part', new T.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1)); b.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const beam = new T.Mesh(b, glsl({ tall: 3, wide: 1, t: 0, fade: 1 }, `attribute float part; uniform float tall, wide; varying vec3 q; varying float k; void main() { k = part; q = position; vec3 p = part > .5 ? position * vec3(1.7, 1., 1.7) : position * vec3(wide, tall, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    `uniform float t, fade; varying vec3 q; varying float k; void main() { float a; if (k > .5) { float r = length(q.xz), w = fract(r * 1.0 - t * .55); a = (1. - smoothstep(.75, 1., r)) * (.3 * exp(-r * 2.) + .75 * exp(-pow((w - .5) * 7., 2.)) * smoothstep(.12, .3, r)); } else { float w = mix(.55, .2, q.y), x = q.x / w; a = exp(-x * x * 3.) * (.62 + .1 * sin(q.y * 9. - t * 4.)) * mix(1., .75, q.y) + exp(-x * x * 40.) * .4; a *= 1. - smoothstep(.8, 1., abs(q.x)); } gl_FragColor = vec4(mix(${GOLD}, ${CREAM}, a * .6) * a * fade * .8, 0.); }`, { side: T.DoubleSide, depthTest: true })); beam.renderOrder = 6; beam.frustumCulled = false;
  return { top, beam, mat, u };
}

// ---- Bay numbers: bright buttons that hop above their painted numbers while he chooses.
function numbers(bays) {
  const q = 256, c = document.createElement('canvas'); c.width = q * 3; c.height = q * 2; const g = c.getContext('2d'); g.textAlign = 'center';
  bays.forEach((b, i) => { g.save(); g.translate((i % 3 + .5) * q, ((i / 3 | 0) + .5) * q); const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }, k = g.createRadialGradient(-26, -40, 8, 0, 0, 112), col = new T.Color(b.color), hex = m => '#' + col.clone().lerp(new T.Color(m > 0 ? '#fff' : '#101030'), abs(m)).getHexString(); disc(124, '#fff'); k.addColorStop(0, hex(.22)); k.addColorStop(.62, b.color); k.addColorStop(1, hex(-.3)); disc(110, k);
    g.font = '700 176px Andika,"Baloo 2",Arial'; g.fillStyle = hex(-.55); g.fillText(b.n, 0, 68); g.fillStyle = '#fff'; g.fillText(b.n, 0, 61); g.beginPath(); g.ellipse(0, -62, 74, 34, 0, 0, 7); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); g.restore(); });
  const map = new T.CanvasTexture(c); map.anisotropy = 8; map.generateMipmaps = true; const geo = new T.PlaneGeometry(1, 1), n = bays.length, tile = new Float32Array(n * 2), glow = new Float32Array(n * 4); geo.setAttribute('tile', new T.InstancedBufferAttribute(tile, 2)); geo.setAttribute('glow', new T.InstancedBufferAttribute(glow, 4).setUsage(T.DynamicDrawUsage));
  bays.forEach((b, i) => { tile.set([i % 3, 1 - (i / 3 | 0)], i * 2); const k = new T.Color(b.color).convertLinearToSRGB(); glow.set([k.r, k.g, k.b, 0], i * 4); });
  const m = new T.InstancedMesh(geo, glsl({ map, t: 0 }, `attribute vec2 tile; attribute vec4 glow; varying vec2 v, k; varying vec4 g; void main() { v = uv * 2. - 1.; k = tile; g = glow; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    `uniform sampler2D map; uniform float t; varying vec2 v, k; varying vec4 g; void main() { vec2 p = v * 1.5; float r = length(p), a = atan(p.y, p.x), px = fwidth(r); vec4 c = texture2D(map, (clamp(p * .97, -1., 1.) * .5 + .5 + k) / vec2(3., 2.)); float in1 = 1. - smoothstep(.95 - px, .95 + px, r);
      float rays = .55 + .45 * sin(a * 9. + t * 2.2), halo = (1. - smoothstep(1., 1.48, r)) * (1. - in1), run = pow(.5 + .5 * cos(a * 3. - t * 4.), 3.) * exp(-pow((r - 1.04) * 16., 2.)); vec3 light = mix(g.rgb, vec3(1.), .25);
      gl_FragColor = vec4(c.rgb * in1 + (light * halo * halo * (.7 + .8 * rays * g.a) + ${CREAM} * run) * (.6 + .6 * g.a), in1); }`, { polygonOffset: false, depthWrite: false }), n); m.frustumCulled = false; m.renderOrder = 6; m.visible = false; return { m, glow, size: new Float32Array(n), u: m.material.uniforms };
}

export function buildGuides(scene, bays) {
  document.fonts?.load?.('700 20px Andika').catch(() => 0); const rib = ribbon(), zone = place(), pin = marker(); let nums = null; for (const o of [rib.m, zone.F, zone.W, pin.top, pin.beam]) { o.userData.guide = true; scene.add(o); }
  const pics = {}, picture = (key, draw) => pics[key] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; })();
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), S = new T.Vector3(); let odo = 0, lx = 0, lz = 0, laid = null, laidS = 0, shown = 0, bend = 0, wave = 0;
  // Pale arrows on the other roads at a junction: he may go there too.
  const others = [0, 1].map(() => { const s = new T.Shape(); for (const [i, [x, y]] of [[-.95, -.7], [0, .5], [.95, -.7], [.95, .1], [0, 1.3], [-.95, .1]].entries()) i ? s.lineTo(x, y) : s.moveTo(x, y); const m = new T.Mesh(new T.ShapeGeometry(s).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, toneMapped: false })); m.scale.set(1.35, 1, 2.6); m.renderOrder = 3; m.visible = false; m.userData.guide = true; scene.add(m); return m; });
  function drawOthers(sim, now, dt, on) {
    const p = sim.p, ways = on && sim.level > 1 && sim.toLine() < 32 && sim.options().length ? p.seg.next.filter(c => c !== sim.nextTurn()) : [];
    others.forEach((m, i) => { const c = ways[i], o = m.material; o.opacity += ((c ? .74 + .2 * sin(now * 4) : 0) - o.opacity) * min(1, dt * 8); if (c) { const q = c.at(c.len * .62); m.position.set(q.x, (q.y || 0) + .035, q.z); m.rotation.y = -q.h; } m.visible = o.opacity > .02 && (!!c || on); if (!on) o.opacity = 0; });
  }
  const hide = () => { for (const m of others) m.visible = false; rib.u.show.value = zone.u.show.value = shown = 0; rib.m.visible = zone.F.visible = zone.W.visible = pin.top.visible = pin.beam.visible = false; if (nums) { nums.m.visible = false; nums.size.fill(0); } for (const b of bays) b.mesh.visible = true; laid = null; };

  function drawRibbon(sim, dt, on) {
    const p = sim.p, u = rib.u, pts = on ? sim.guide(p.seg.open ? 90 : 60) : [], n = min(pts.length, ROWS); u.show.value += ((n > 5 ? 1 : 0) - u.show.value) * min(1, dt * 6); if (n < 6) { rib.m.visible = u.show.value > .02 && on; if (!rib.m.visible) u.show.value = 0; return; } rib.m.visible = true;
    // The pattern stays where it is on the road while he drives over it.
    const dx = pts[0].x - lx, dz = pts[0].z - lz, went = dx * sin(pts[0].h) - dz * cos(pts[0].h); lx = pts[0].x; lz = pts[0].z; if (abs(went) < 3) odo = (odo + went) % 34000;
    const signal = p.seg.stop?.kind === 'signal' ? sim.color(p.seg.stop.axis) : 'green', stop = signal !== 'green' && sim.toLine() < 45; u.wait.value += ((stop ? 1 : 0) - u.wait.value) * min(1, dt * 5); if (stop) u.hold.value = p.seg.len - p.s - .1; u.flow.value += dt * 1.15 * (1 - .8 * u.wait.value);
    if (p.seg.type !== 'lane') bend = 0; let d = 0, from = -1, to = -1; for (let i = 1; i < n; i++) { const a = pts[i - 1], b = pts[i], l = hypot(b.x - a.x, b.z - a.z); b.d = d += l; const k = l > .1 ? abs(atan2(sin(b.h - a.h), cos(b.h - a.h))) / l : 0; if (k > .06) { if (from < 0) from = d - l; if (to < 0 || d - to < 4) to = d; } } pts[0].d = 0; // Only junction turns are this tight.
    const end = d < (p.seg.open ? 86 : 56), tail = end ? 5 : 16, gap = end && sim.target && !sim.target.lot ? 6.6 : 0, { pos, way, hot } = rib;
    for (let i = 0; i < n; i++) { const g = pts[i], c = cos(g.h), s = sin(g.h), y = g.y + .03 + lift(g.x, g.z), v = step(2.2, 6, g.d) * step(gap, gap + tail, d - g.d), near = from < 0 ? 0 : step(from - 13, from - 2, g.d) * (1 - step(to + 2, to + 9, g.d));
      for (let e = -1, j = i * 3; e <= 1; e++, j++) { pos[j * 3] = g.x + c * e * WIDE; pos[j * 3 + 1] = y; pos[j * 3 + 2] = g.z + s * e * WIDE; way[j * 4] = e * WIDE; way[j * 4 + 1] = odo + g.d; way[j * 4 + 2] = g.d; way[j * 4 + 3] = v; hot[j] = near; } }
    for (const k of ['position', 'way', 'hot']) rib.g.attributes[k].needsUpdate = true; rib.g.setDrawRange(0, (n - 1) * 12);
  }
  function drawZone(sim, dt, on) {
    const p = sim.p, u = zone.u, j = sim.job, bay = on && j?.picked && !p.back && (p.seg === sim.drives.lotIn || p.seg.type === 'bay') && !p.hold ? sim.drives.bays[j.bay] : null, t = !on || p.hold ? null : bay ? bay : sim.target && !sim.target.lot ? sim.target.seg : null, s = t ? (bay ? bay.len : sim.target.s) : 0;
    if (t && (t !== laid || s !== laidS)) { if (shown > .05 && laid) shown = 0; laid = t; laidS = s; zone.lay(t, s, bay ? 0 : .3, bay ? 2.65 : 2, bay ? 3.7 : 6); u.warm.value = u.burst.value = 0; }
    shown += ((t ? 1 : 0) - shown) * min(1, dt * (t ? 4 : 2.6)); u.burst.value = t ? 0 : 1 - shown; const inn = t && p.seg === t && abs(p.s - s) < (bay ? 5 : 7) ? clamp(1.25 - max(0, p.v - .3) / 4, .25, 1) : t ? 0 : u.warm.value; u.warm.value += (inn - u.warm.value) * min(1, dt * 5); u.show.value = shown; zone.F.visible = zone.W.visible = shown > .02 && !!laid; if (!zone.F.visible && !t) laid = null;
  }
  function drawPin(sim, now, on, eye, faces) {
    const j = sim.job, t = sim.target, vis = on && !!t && !sim.p.hold && !(t.lot && sim.p.seg === sim.drives.lotIn) && !!j; let far = 0, x = 0, y = 0, z = 0; if (vis) { if (t.lot) { x = LOT.x; z = 12; y = .17; } else { const g = (t.home || t).seg.at((t.home || t).s, 3.6); x = g.x; y = g.y + .15; z = g.z; } far = hypot(x - eye.x, z - eye.z); }
    const fade = step(4.6, 8.2, far); pin.top.visible = pin.beam.visible = vis && fade > .01; if (!pin.top.visible) return;
    const fetch = j.stage === 'fetch', key = fetch ? j.who : j.to; pin.u.map.value = picture(key, g => { if (fetch) g.drawImage(faces[j.who].c, 0, 0, 256, 256); else if (j.to === 'bay') drawBadge(g, 'bay', 256); else drawBadge(g, j.to, 256); });
    const s = clamp(far * .095, 1.7, 9), hop = abs(sin(now * 2.6)), low = 1 - step(0, .25, hop), h = 2.55 + far * .012 + hop * s * .07, yaw = atan2(eye.x - x, eye.z - z); pin.top.position.set(x, y + h, z); pin.top.rotation.y = yaw + sin(now * 1.3) * .3; pin.top.scale.set(s * (1 + low * .05), s * (1 - low * .06), s * 1.15);
    pin.u.far.value = max(1, hypot(far, y + h - eye.y)); pin.u.fade.value = pin.mat.opacity = fade; pin.u.t.value = now; const b = pin.beam.material.uniforms; pin.beam.position.set(x, y + .02, z); pin.beam.rotation.y = yaw; b.tall.value = h + s * .06; b.wide.value = clamp(s * .42, .8, 3); b.t.value = now; b.fade.value = step(3, 7, far);
  }
  function drawBays(sim, now, dt, on) {
    const ask = on && sim.p.seg === sim.drives.lotIn, j = sim.job; if (ask && !nums) { nums = numbers(bays); nums.m.userData.guide = true; scene.add(nums.m); } if (!nums) return; let any = false; wave = ask ? wave + dt : 0;
    bays.forEach((b, i) => { const free = !LOT.taken.includes(b.n), hint = ask && !j?.picked && j?.tries > 1 && b.n === j.bay, want = ask && free && (!j?.picked || b.n === j.bay) && wave > i * .07 ? 1 : 0, z = nums.size[i] += (want - nums.size[i]) * min(1, dt * 9); if (z < .02) { nums.size[i] = 0; b.mesh.visible = true; nums.m.setMatrixAt(i, M.makeScale(0, 0, 0)); return; } any = true; b.mesh.visible = z < .5;
      const picked = j?.picked, q = now * (hint ? 6.5 : 3.6) - i * .75, hop = max(0, sin(q)), s = z * 6.1 * (1 + .05 * hop + (hint ? .16 + .05 * sin(now * 9) : 0)); nums.glow[i * 4 + 3] = hint || picked ? 1 : .35 * hop; E.set(-PI / 2 + .3, 0, 0); Q.setFromEuler(E); M.compose(P.set(b.pos.x, .55 + s * .13 + hop * (hint ? .9 : .4), b.pos.z), Q.premultiply(HALFTURN), S.set(s, s, s)); nums.m.setMatrixAt(i, M); });
    nums.m.visible = any; nums.m.instanceMatrix.needsUpdate = true; nums.m.geometry.attributes.glow.needsUpdate = true; nums.u.t.value = now;
  }
  return { hide, zone, pin, rib, update(sim, { mode, now, dt, eye, faces, film = '' }) { const on = mode === 'drive'; zone.u.t.value = now; drawRibbon(sim, dt, on && !sim.p.hold && (!film || film === 'jump')); drawOthers(sim, now, dt, on && !sim.p.hold && !film); drawZone(sim, dt, on); if (film && film !== 'jump') { shown = zone.u.show.value = 0; zone.F.visible = zone.W.visible = false; } drawPin(sim, now, on && !film, eye, faces); // film: the name of a camera shot that is playing, if any.
    drawBays(sim, now, dt, on); } };
}
const HALFTURN = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), PI);

// ---- The goal display: who, a road that runs to the right, and where. A bay shows its number.
export const goalHtml = (from, to) => `${from.ride ? `<span class="ride"><img alt="" src="${from.ride}"></span>` : `<img alt="" src="${from.face}">`}<span class="way"><i></i></span>${to.face ? `<img alt="" class="aim" src="${to.face}">` : to.bay ? `<b style="--c:${to.color}">${to.bay}</b>` : `<span class="to"><img alt="" src="${iconUrl(to.place, 192)}"></span>`}`;
