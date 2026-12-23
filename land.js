// The ground he drives on and the land around it: road, pavement, grass, sand, rock, water and mountains.
// Every ground material is painted from its place in the world, so nothing stretches and neighbours blend.
import * as T from './lib/three.module.min.js';
import { canvas } from './kit.js';
import { OPEN, BLOCK, HALF, BEND, PLACES, random } from './sim.js';
const { sin, cos, abs, min, max, PI, sqrt, exp, log, floor, atan2 } = Math, hypot = (x, y) => sqrt(x * x + y * y), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const SUN = new T.Vector3(.66, .56, -.5).normalize();

// ---- Texture tools
// Smooth noise that repeats: m by k cells over w by h points, with finer octaves on top. Result runs from 0 to 1.
function noise(w, h, m, k, octaves, rnd, gain = .5) {
  const out = new Float32Array(w * h); let amp = 1;
  for (let o = 0; o < octaves; o++, m *= 2, k *= 2, amp *= gain) {
    const g = new Float32Array(m * k), X0 = new Int32Array(w), X1 = new Int32Array(w), F = new Float32Array(w); for (let i = 0; i < g.length; i++) g[i] = rnd() - .5;
    for (let x = 0; x < w; x++) { const u = x * m / w, i = u | 0, f = u - i; X0[x] = i % m; X1[x] = (i + 1) % m; F[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < h; y++) { const v = y * k / h, j = v | 0, f = v - j, q = f * f * (3 - 2 * f), a = (j % k) * m, b = ((j + 1) % k) * m; for (let x = 0; x < w; x++) { const p = g[a + X0[x]], r = g[b + X0[x]], s = p + (g[a + X1[x]] - p) * F[x], t = r + (g[b + X1[x]] - r) * F[x]; out[y * w + x] += amp * (s + (t - s) * q); } }
  }
  let lo = 9, hi = -9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo); return out;
}
const data = (d, w, h = w, o = {}) => { const t = new T.DataTexture(d, w, h, T.RGBAFormat, o.type || T.UnsignedByteType); t.wrapS = T.RepeatWrapping; t.wrapT = o.clampT ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = o.flat ? T.LinearFilter : T.LinearMipmapLinearFilter; t.generateMipmaps = !o.flat; t.anisotropy = o.flat ? 1 : 8; if (o.flat === 2) t.wrapS = T.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
// Packs brightness, a second value and the slope of a height field into one texture.
function pack(n, lum, second, height, k) {
  const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) { const a = y * n, u = ((y + n - 1) % n) * n, v = ((y + 1) % n) * n; for (let x = 0; x < n; x++) { const i = (a + x) * 4, nx = (height[a + (x + n - 1) % n] - height[a + (x + 1) % n]) * k, ny = (height[u + x] - height[v + x]) * k, l = 127 / sqrt(1 + nx * nx + ny * ny); d[i] = clamp(lum[a + x]) * 255; d[i + 1] = clamp(second[a + x]) * 255; d[i + 2] = 128 + nx * l; d[i + 3] = 128 + ny * l; } } return data(d, n);
}
const F32 = n => new Float32Array(n * n);

// ---- The textures
// Asphalt, 3 m: thousands of small stones in dark binder. Second value: roughness.
function asphalt(rnd) {
  const n = 1024, h = noise(n, n, 128, 128, 3, rnd, .7), L = F32(n), R = F32(n); for (let i = 0; i < n * n; i++) { L[i] = .2 + h[i] * .16; R[i] = .9; h[i] *= .35; }
  for (let s = 0; s < 30000; s++) { const cx = rnd() * n, cy = rnd() * n, big = rnd(), r = 1.3 + big * big * 3.6, e = .7 + rnd() * .6, t = rnd(), tone = t < .08 ? .95 : .32 + rnd() * .42, top = .4 + rnd() * .5, q = Math.ceil(r); for (let y = -q; y <= q; y++) for (let x = -q; x <= q; x++) { const d = (x * x * e + y * y / e) / (r * r); if (d > 1) continue; const i = ((cy + y + n | 0) % n) * n + (cx + x + n | 0) % n, v = top * (1 - d * d * .7); if (v > h[i]) { h[i] = v; L[i] = tone * (1 - d * .35); R[i] = .55 + t * .3; } } }
  return pack(n, L, R, h, 1.5);
}
// Lawn, 2.4 m: single blades, dark at the root and bright at the tip, with clover between. Second value: hue, from blue-green to straw.
function lawn(rnd) {
  const n = 1024, h = F32(n), L = F32(n).fill(.1), H = F32(n).fill(.35), tuft = noise(n, n, 9, 9, 3, rnd);
  for (let s = 0; s < 17000; s++) { let x = rnd() * n, y = rnd() * n; const k = tuft[(y | 0) * n + (x | 0)], a0 = rnd() * 2 * PI, bend = (rnd() - .5) * .05, len = 22 + rnd() * 34 + k * 22, w = 1.4 + rnd() * 1.6, tone = .45 + rnd() * .4 + k * .25, hue = rnd() < .05 ? .95 : .2 + rnd() * .4; let a = a0;
    for (let t = 0; t < len; t++) { a += bend; x += cos(a); y += sin(a); const f = t / len, hw = w * (1 - f * f), z = .15 + f * .75 * (.6 + k * .5), px = -sin(a), py = cos(a); for (let o = -hw; o <= hw; o += .8) { const i = ((y + py * o + 2 * n | 0) % n) * n + (x + px * o + 2 * n | 0) % n; if (z > h[i]) { h[i] = z; L[i] = tone * (.28 + .8 * f) * (1 - .22 * abs(o) / hw + .1 * (o > 0)); H[i] = hue; } } } }
  for (let s = 0; s < 260; s++) { const cx = rnd() * n, cy = rnd() * n; if (tuft[(cy | 0) * n + (cx | 0)] > .42) continue; const a0 = rnd() * 6, r = 6 + rnd() * 5; for (let k = 0; k < 3; k++) { const lx = cx + cos(a0 + k * 2.1) * r * .85, ly = cy + sin(a0 + k * 2.1) * r * .85; for (let y = -r | 0; y <= r; y++) for (let x = -r | 0; x <= r; x++) { const d = hypot(x, y) / r; if (d > 1) continue; const i = ((ly + y + n | 0) % n) * n + (lx + x + n | 0) % n; h[i] = .75 + .2 * (1 - d * d); L[i] = .62 - .2 * d + (abs(d - .5) < .1 ? .14 : 0); H[i] = .08; } } }
  return pack(n, L, H, h, 2.2);
}
// Paving stones, 4 m: half-metre slabs in a running bond with sunk joints. Second value: warm or cool stone.
function paving(rnd, soft) {
  const n = 1024, c = 128, fine = noise(n, n, 200, 200, 2, rnd, .8), h = F32(n), L = F32(n), W = F32(n), tone = Array.from({ length: 64 }, () => [rnd(), rnd(), rnd() - .5, rnd() - .5]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, r = y / c | 0, X = (x + (r % 2) * 64) % n, q = X / c | 0, u = X - q * c, v = y - r * c, wob = (soft[i] - .5) * 3, e = min(u, c - 1 - u, v, c - 1 - v) + wob * .5, t = tone[r * 8 + q], s = step(.8, 5, e), pit = fine[i] > .8 ? (fine[i] - .8) * 3 : 0; h[i] = s * 1.2 + fine[i] * .14 - pit * .5 + (t[2] * u + t[3] * v) / c * .5; L[i] = (.52 + t[0] * .26 + (soft[i] - .5) * .32 + (fine[i] - .5) * .22 - pit * .4) * (.34 + .66 * step(0, 3.6, e)); W[i] = t[1] * .75 + soft[i] * .25; }
  return pack(n, L, W, h, 1.3);
}
// Sand, 5 m: wind ripples that fade in and out, grains and a few footprints. Second value: loose or packed.
function sands(rnd, big) {
  const n = 1024, fine = noise(n, n, 256, 256, 2, rnd, .9), h = F32(n), L = F32(n), P = F32(n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, b = big[i], w = sin((y / n * 34 + sin(x / n * 2 * PI) * .8 + b * 5) * 2 * PI), k = step(.35, .7, big[(i + 5000 * n + 300) % (n * n)]); h[i] = (w * .5 + .25 * w * w) * k * 5 + fine[i] * .9 + b * 22; L[i] = .6 + w * .1 * k + (fine[i] - .5) * .34 + (b - .5) * .2; P[i] = k; }
  for (let t = 0; t < 4; t++) { let x = rnd() * n, y = rnd() * n, a = rnd() * 6; for (let s = 0; s < 9; s++) { a += (rnd() - .5) * .3; x += cos(a) * 118; y += sin(a) * 118; const e = s % 2 ? 24 : -24, fx = x - sin(a) * e, fy = y + cos(a) * e; for (let v = -34; v <= 34; v++) for (let u = -34; u <= 34; u++) { const p = (u * cos(a) + v * sin(a)) / 28, q = (-u * sin(a) + v * cos(a)) / (12 + 3 * p), d = p * p + q * q; if (d > 1.5) continue; const i = ((fy + v + 4 * n | 0) % n) * n + (fx + u + 4 * n | 0) % n; h[i] += d < 1 ? -9 * (1 - d * d) : (1.5 - d) * 5; L[i] -= d < 1 ? .13 * (1 - d) : -.05; } } }
  return pack(n, L, P, h, .32);
}
// Rock, 7 m: ledges, cracks and grain. Second value: lichen and rust.
function rocks(rnd, a, b) {
  const n = 1024, c = noise(n, n, 40, 40, 3, rnd, .7), e = noise(n, n, 6, 5, 3, rnd, .4), h = F32(n), L = F32(n), S = F32(n);
  for (let i = 0; i < n * n; i++) { const y = (i / n | 0) / n, r = 1 - abs(a[i] * 2 - 1), v = (y * 9 + b[i] * 3.2) % 1, ledge = step(0, .75, v) - step(.86, 1, v), crack = step(.012, 0, abs(e[i] - .5)) * step(.4, .6, a[i]) + .7 * step(.01, 0, abs(e[i] - .33)); h[i] = r * 14 + ledge * 7 + c[i] * 5 - crack * 7; L[i] = .3 + ledge * .2 + r * .16 + (c[i] - .5) * .42 - crack * .2 + .1; S[i] = a[(i + 77777) % (n * n)] * .7 + c[i] * .3; }
  return pack(n, L, S, h, .3);
}
// Sea waves, 1 tile: many crossing waves that repeat at the edges. Second value: froth.
function waves(rnd) {
  const n = 512, h = F32(n), froth = noise(n, n, 16, 16, 4, rnd, .6), fine = noise(n, n, 24, 24, 3, rnd), S = new Float32Array(n); for (let i = 0; i < n; i++) S[i] = 1 - 1.35 * abs(sin(i / n * 2 * PI)) ** 1.4;
  for (let w = 0; w < 24; w++) { const q = 2 + rnd() * rnd() * 22, t = rnd() * 2 * PI, kx = Math.round(cos(t) * q), ky = Math.round(sin(t) * q), p = rnd() * n | 0, m = hypot(kx, ky); if (!m) continue; const amp = 6 / m ** 1.15; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] += amp * S[(kx * x + ky * y + p) & 511]; }
  const f = F32(n); for (let i = 0; i < n * n; i++) f[i] = 1 - abs(froth[i] * 2 - 1); return pack(n, fine, f, h, .5);
}
// Shared variation, 1 tile: two soft noises, then road cracks and repairs for a 26 m tile.
function variation(rnd, a, b) {
  const n = 1024, d = new Uint8Array(n * n * 4);
  const t = canvas(n, n, c => { const wrap = f => { for (const x of [-n, 0, n]) for (const y of [-n, 0, n]) { c.save(); c.translate(x, y); f(); c.restore(); } }; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const w = 50 + rnd() * 120, h = 40 + rnd() * 60, x = rnd() * n, y = rnd() * n, s = rnd() < .5, v = 110 + rnd() * 60 | 0; wrap(() => { c.fillStyle = `rgb(0,${v},0)`; c.fillRect(x, y, s ? w : h, s ? h : w); c.strokeStyle = 'rgba(110,0,0,.7)'; c.lineWidth = 1.6; c.strokeRect(x, y, s ? w : h, s ? h : w); }); }
    const crack = (x, y, a, len, w) => { const p = [[x, y]]; for (let s = 0; s < len; s += 7) { a += (rnd() - .5) * 1.1; x += cos(a) * 7; y += sin(a) * 7; p.push([x, y]); if (w > .9 && rnd() < .09) crack(x, y, a + (rnd() < .5 ? -1 : 1) * (.6 + rnd()), len * .35, w * .65); } wrap(() => { c.strokeStyle = 'rgb(150,0,0)'; c.lineWidth = w; c.beginPath(); p.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke(); }); }; for (let i = 0; i < 9; i++) crack(rnd() * n, rnd() * n, (rnd() * 4 | 0) * PI / 2 + rnd() * .5, 120 + rnd() * 300, .8 + rnd() * .9);
  }), px = t.image.getContext('2d').getImageData(0, 0, n, n).data; t.dispose();
  for (let i = 0; i < n * n; i++) { d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 2] = px[i * 4]; d[i * 4 + 3] = px[i * 4 + 1]; } const out = data(d, n); out.anisotropy = 2; return out;
}
// A map of the world, 512 m wide: how far each spot is from the middle of a road, from the kerb and from the water, and how strong the tyre tracks are.
const ROUND = (x, z, hx, hz, r) => { const a = abs(x) - hx + r, b = abs(z) - hz + r; return min(max(a, b), 0) + hypot(max(a, 0), max(b, 0)) - r; };
function whereMap() {
  const n = 1024, m = n / 512, W = F32(n), K = F32(n), S = F32(n).fill(60), J = F32(n), mid = (BLOCK) / 2, hw = BLOCK / 2 - HALF;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / m - 256, z = (j + .5) / m - 256, k = j * n + i, ring = abs(ROUND(x, z, BLOCK, BLOCK, BEND)), ax = abs(x), az = abs(z), a = az < BLOCK ? ax : 60, b = ax < BLOCK ? az : 60, lo = min(ring, a, b), hi = max(min(ring, a), min(max(ring, a), b)); W[k] = min(lo, 40); J[k] = step(6, 12, hi); const px = ax - mid, pz = az - mid; K[k] = clamp(max(-ROUND(px, pz, hw, hw, px > 0 && pz > 0 ? BEND - HALF : 4), ROUND(x, z, BLOCK + HALF, BLOCK + HALF, BEND + HALF)), -5, 12); }
  const splat = (A, x, z, R) => { const i0 = max(0, (x + 256 - R) * m | 0), i1 = min(n - 1, (x + 256 + R) * m | 0), j0 = max(0, (z + 256 - R) * m | 0), j1 = min(n - 1, (z + 256 + R) * m | 0); for (let j = j0; j <= j1; j++) { const dz = (j + .5) / m - 256 - z; for (let i = i0; i <= i1; i++) { const dx = (i + .5) / m - 256 - x, d = dx * dx + dz * dz, k = j * n + i; if (d < A[k]) A[k] = d; } } };
  const R2 = F32(n).fill(1e4), S2 = F32(n).fill(3600); for (const r of [OPEN.coast, OPEN.mountain]) for (let s = 8; s <= r.mid.len - 8; s += .5) { const q = r.mid.at(s); splat(R2, q.x, q.z, 9); } for (const [x, z] of shoreline()) splat(S2, x, z, 45);
  for (let k = 0; k < n * n; k++) { const r = sqrt(R2[k]); if (r < W[k]) { W[k] = r; J[k] = 1; } S[k] = min(45, sqrt(S2[k])); }
  const half = new Uint16Array(n * n * 4), H = T.DataUtils.toHalfFloat; for (let k = 0; k < n * n; k++) { half[k * 4] = H(W[k]); half[k * 4 + 1] = H(K[k]); half[k * 4 + 2] = H(S[k]); half[k * 4 + 3] = H(J[k]); } return data(half, n, n, { type: T.HalfFloatType, flat: 2 });
}
// The water's edge along the coast road, the inlet under the bridge and the two ends where the sea meets the hills.
function shoreline() {
  const { mid, bridge: [a, b] } = OPEN.coast, inlet = s => step(0, 12, s - a - 1) * step(0, 12, b - 1 - s), edge = s => 20 + 5 * sin(s * .06) + 3 * sin(s * .17), at = s => { const t = inlet(s), q = mid.at(s, -edge(s) * (1 - t) + 30 * t); return [q.x, q.z]; }, list = [];
  for (let s = 45; s <= 352; s += 1.5) list.push(at(s)); for (const s of [45, 352]) { const [x, z] = at(s), r = hypot(x, z); for (let q = r; q < 256; q += 1.5) list.push([x * q / r, z * q / r]); } return list;
}

// ---- Materials
const HEAD = `varying vec3 vW;varying vec3 vWN;uniform sampler2D tMix,tWhere,tA,tB;uniform float time;
vec3 sN;float sR,sAO,sSun;
vec4 where(vec2 p){return texture2D(tWhere,p/512.+.5);}
vec3 tilt(vec3 N,vec2 s,float k){return normalize(N+vec3(s.x,0.,s.y)*k);}
vec2 slope(vec4 t){return t.zw*2.-1.;}`;
// Meadow colour from the shared noise: fresh green, deep green and straw in large soft areas.
const MEADOW = `vec3 meadow(float l,float hue,vec4 m,vec4 M){vec3 c=mix(vec3(.014,.060,.004),vec3(.135,.335,.022),l);c=mix(c,vec3(.36,.32,.07)*(.35+l),smoothstep(.62,1.,hue)*.75);
c*=mix(vec3(.66,.80,.78),vec3(1.22,1.10,.80),smoothstep(.3,.72,m.r));return mix(c,c*vec3(1.65,1.18,.9),smoothstep(.52,.78,M.g)*.55);}`;
// Sand, dry or wet by its distance from the water. Beach and meadow share it, so the seam disappears.
const SAND = `vec3 sandy(float l,vec4 m,float d,out float damp){damp=smoothstep(7.5,1.5,d+(m.r-.5)*6.+sin(time*.55)*.35);vec3 c=mix(vec3(.52,.325,.135),vec3(.97,.75,.39),l)*(.80+.40*m.g);return mix(c,vec3(.29,.215,.115)*(.7+.6*l),damp*.85);}`;
const PAINT = {
  road: `vec4 w=where(vW.xz),m=texture2D(tMix,vW.xz/26.),M=texture2D(tMix,vW.zx/97.+.37),a=texture2D(tA,vW.xz/3.),b=texture2D(tA,vec2(vW.x*.6+vW.z*.8,vW.z*.6-vW.x*.8)/7.7);
    float o=w.r,wear=exp(-pow((abs(o-2.2)-.80)/.30,2.))*w.a*(.55+.6*M.r),mid=exp(-pow((o-2.2)/.34,2.))*w.a*M.g,l=mix(a.r,b.r,.38),patch_=smoothstep(.25,.45,m.a);
    vec3 c=mix(vec3(.024,.0265,.0265),vec3(.194,.207,.202),l);c*=.70+.62*M.g+.30*(m.r-.5);c=mix(c,c*vec3(1.07,1.02,.96),M.r);
    c*=1.-.34*wear-.30*mid;c*=mix(1.,.74+.16*fract(m.a*7.),patch_);c*=1.-.62*smoothstep(.12,.6,m.b);
    float dust=smoothstep(3.7,4.75,o+(m.g-.5)*1.3)*(1.-step(5.4,o)*w.a);c=mix(c,vec3(.27,.225,.16)*(.45+l),dust*.6);
    sR=mix(.62,1.,a.g)*mix(1.,.80,clamp(wear+patch_*.4,0.,1.))+dust*.2;sN=tilt(N,slope(a)*.62+slope(b)*.3,.55*(1.-.45*wear));sAO=.72+.4*l;return c;`,
  lot: `vec4 m=texture2D(tMix,vW.zx/26.+.2),M=texture2D(tMix,vW.zx/80.+.1),a=texture2D(tA,vW.xz/3.),b=texture2D(tA,vec2(vW.x*.6+vW.z*.8,vW.z*.6-vW.x*.8)/7.7);float l=mix(a.r,b.r,.38);
    vec3 c=mix(vec3(.042,.0445,.0445),vec3(.272,.286,.279),l)*(.86+.28*M.g);c*=1.-.6*smoothstep(.12,.6,m.b);c*=1.-.16*smoothstep(.60,.85,m.g);sR=.72+.25*a.g;sN=tilt(N,slope(a)*.6+slope(b)*.3,.5);sAO=.72+.4*l;return c;`,
  pave: `vec4 w=where(vW.xz);bool side=abs(N.y)<.5;float k=w.g;vec2 p=side?vec2(vW.x+vW.z,vW.y):vW.xz;vec4 a=texture2D(tA,p/4.),M=texture2D(tMix,p/31.),m=texture2D(tMix,p/3.3);
    float inner=smoothstep(.0,.01,k-.34)*(1.-smoothstep(4.29,4.3,k)*step(k,4.75)),l=a.r;vec3 c=mix(vec3(.60,.50,.385),vec3(.50,.475,.45),a.g)*(.22+1.05*l);
    vec3 kerb=vec3(.50,.485,.455)*(.74+.42*m.g);float q=vW.x+vW.z,j=min(abs(fract(q)-.5),1.),joint=smoothstep(.488,.497,j);if(!side)joint=max(joint,smoothstep(.022,.008,abs(k-.33)));kerb*=1.-.62*joint;kerb*=side?.80+.2*smoothstep(-.02,.1,vW.y):1.;
    if(side)inner=0.;c=mix(kerb,c,inner);c*=.80+.44*M.r;c=mix(c,c*vec3(.80,.86,.72),smoothstep(.60,.85,M.g)*.6*inner);c*=1.-.35*smoothstep(.22,.0,k)*step(0.,k)*(m.r)*(side?0.:1.);
    sR=.78+.2*a.g;sN=side?normalize(N+vec3(0.,.55,0.)*smoothstep(.09,.14,vW.y)):tilt(N,slope(a)*inner,.75);sAO=.6+.6*l;if(inner<.5)sAO=1.-.5*joint;return c;`,
  grass: `vec4 w=where(vW.xz),a=texture2D(tA,vW.xz/2.4),b=texture2D(tA,vec2(vW.z,-vW.x)/9.7+.3),m=texture2D(tMix,vW.xz/47.),M=texture2D(tMix,vW.xz/190.+.4);float far=smoothstep(22.,120.,distance(vW,cameraPosition)),l=mix(mix(a.r,b.r,.35),.40+.9*(b.r-.4),far);
    float town=1.-smoothstep(98.,122.,max(abs(vW.x),abs(vW.z))+(m.r-.5)*30.),l2=l*1.15+(m.g-.5)*.30;vec3 c=meadow(clamp(l2,0.,1.),mix(a.g,.35,far),m,M);
    float s=smoothstep(-.25,.25,sin((mod(floor(vW.x/70.)+floor(vW.z/70.),2.)<.5?vW.x:vW.z)*2.1+(b.g-.5)*.4));c*=mix(1.,mix(.80,1.20,s),town*.9);c=mix(c,c*vec3(.80,1.10,.95),town*.6);
    float worn=smoothstep(.76,.88,m.g+.10*M.r+a.g*.05)*.6,edge=smoothstep(7.4,5.3,w.r+(m.g-.5)*3.+(b.r-.5)*4.2)*(.65+.5*a.g)*(1.-town*step(w.r,4.6))*(1.-smoothstep(11.6,13.,vW.y)),beach=smoothstep(17.,13.,w.b+(m.g-.5)*7.+(b.r-.5)*2.);vec3 soil=mix(vec3(.20,.135,.068),vec3(.42,.33,.20),b.r)*(.6+.7*a.r);
    if(w.g>0.&&w.g<12.)edge=smoothstep(.35,.0,w.g-4.6+(b.r-.5)*.5)*.8;c=mix(c,soil,clamp(max(worn*.8,edge*.72),0.,1.)*(1.-.5*far*worn));
    vec2 cell=floor(vW.xz*5.3),f=fract(vW.xz*5.3)-.5;float r=fract(sin(dot(cell,vec2(12.9,78.2)))*4375.5);float bloom=step(.90,r)*smoothstep(.52,.62,m.r)*smoothstep(.17,.10,length(f+vec2(fract(r*91.)-.5,fract(r*57.)-.5)*.6))*(1.-far)*(1.-beach);c=mix(c,fract(r*333.)<.5?vec3(.95,.93,.85):vec3(.98,.72,.06),bloom);
    sR=.92;sN=tilt(N,slope(a)*(1.-far)+slope(b)*.7,.85);sAO=.42+.95*l;vec2 gx=dFdx(vW.xz)/5.,gy=dFdy(vW.xz)/5.;if(beach>.002){vec4 g=textureGrad(tB,vW.xz/5.,gx,gy);float damp;c=mix(c,sandy(g.r,m,w.b,damp),beach);sR=mix(sR,mix(.95,.34,damp*damp),beach);sN=normalize(mix(sN,tilt(N,slope(g),mix(.85,.22,damp)),beach));sAO=mix(sAO,.75+.35*g.r,beach);}return c;`,
  sand: `vec4 w=where(vW.xz),a=texture2D(tA,vW.xz/5.),b=texture2D(tA,vec2(vW.x*.6+vW.z*.8,vW.z*.6-vW.x*.8)/17.),m=texture2D(tMix,vW.xz/47.);float l=mix(a.r,b.r,.35),damp;vec3 c=sandy(l,m,w.b,damp);float grit=smoothstep(6.4,4.7,w.r+(m.g-.5)*1.8);c=mix(c,vec3(.33,.29,.235)*(.5+a.r),grit*.7);
    float tuft=smoothstep(.62,.72,m.g+(a.r-.5)*.35)*smoothstep(6.,9.,w.r)*smoothstep(10.,16.,w.b);c=mix(c,vec3(.13,.20,.035)*(.5+l),tuft*.8);sR=mix(.95,.34,damp*damp);sN=tilt(N,slope(a)+slope(b)*.8,mix(.85,.22,damp));sAO=.75+.35*l;return c;`,
  rock: `vec3 q=pow(abs(N),vec3(5.));q/=q.x+q.y+q.z;vec4 a=texture2D(tA,vW.zy/7.)*q.x+texture2D(tA,vW.xz/7.)*q.y+texture2D(tA,vW.xy/7.)*q.z,m=texture2D(tMix,(vW.xz+vW.y*.7)/23.);
    vec3 c=mix(vec3(.11,.095,.08),vec3(.60,.53,.43),a.r)*(.72+.6*m.r);c=mix(c,c*vec3(1.25,.92,.62),smoothstep(.5,.8,a.g)*.6);c=mix(c,vec3(.10,.17,.03)*(.5+a.r),smoothstep(.55,.75,N.y*.5+m.g*.5+a.g*.12)*.85);vec2 s=slope(a);sR=.92;sN=normalize(N+(vec3(0.,s.y,s.x)*q.x+vec3(s.x,0.,s.y)*q.y+vec3(s.x,s.y,0.)*q.z)*1.1);sAO=.5+.7*a.r;return c;`,
  lining: `vec3 q=pow(abs(N),vec3(5.));q/=q.x+q.y+q.z;vec4 a=texture2D(tA,vW.zy/4.)*q.x+texture2D(tA,vW.xz/4.)*q.y+texture2D(tA,vW.xy/4.)*q.z,m=texture2D(tMix,(vW.xz+vW.y*.7)/19.);
    vec3 c=mix(vec3(.16,.13,.10),vec3(.70,.60,.47),a.r)*(.7+.55*m.r);c*=mix(vec3(1.06,1.,.9),vec3(.92,.96,1.),a.g);vec2 s=slope(a);sR=.85;sN=normalize(N+(vec3(0.,s.y,s.x)*q.x+vec3(s.x,0.,s.y)*q.y+vec3(s.x,s.y,0.)*q.z)*.8);sAO=.5+.6*a.r;return c;`,
  sea: `float dist=distance(vW,cameraPosition),near=1./(1.+dist*.012),d=mix(where(vW.xz).b,45.,smoothstep(225.,250.,max(abs(vW.x),abs(vW.z))));vec4 a=texture2D(tA,vW.xz/21.+time*vec2(.011,.017)),b=texture2D(tA,vec2(vW.z,-vW.x)/8.3+time*vec2(-.031,.019)),g=texture2D(tA,vW.zx/97.+time*vec2(.003,-.004)),m=texture2D(tMix,vW.xz/160.+time*.0006);
    vec2 s=slope(a)*.55+slope(b)*.35*near+slope(g)*.5;float e=d+(m.r-.5)*9.*smoothstep(0.,8.,d);vec3 c=mix(vec3(.12,.56,.47),vec3(.010,.35,.43),smoothstep(.5,10.,e));c=mix(c,vec3(.003,.105,.28),smoothstep(9.,38.,e));c*=.82+.36*m.g;c=mix(c,vec3(.55,.55,.36),smoothstep(2.4,.0,d)*.55);
    float up=clamp((a.r+g.r-.8)*.8,0.,1.);c+=vec3(.0,.085,.075)*up;float lap=1.5+1.1*sin(time*.62+m.g*14.),roll=fract(d/11.+time*.055+m.g*1.6),f=smoothstep(1.,.0,abs(d-lap))*.95+smoothstep(.80,.97,roll)*(1.-smoothstep(.97,1.,roll))*smoothstep(12.,3.,d)*.7+smoothstep(lap,lap-1.6,d)*.30;
    float lace=b.g*.62+texture2D(tA,vW.xz/3.1-time*vec2(.02,.013)).g*.38;f=smoothstep(1.05-f*.86,1.32-f*.80,lace)*(.62+.38*lace);f+=smoothstep(.80,.93,g.g*.5+a.g*.5)*smoothstep(.55,.8,m.r)*smoothstep(12.,30.,d)*.6;f=clamp(f,0.,1.);c=mix(c,vec3(.80,.88,.88),f);sR=mix(.10+.22*smoothstep(20.,420.,dist),.75,f);sN=tilt(N,s,mix(.42,.16,smoothstep(30.,380.,dist)));sAO=.72;return c*1.3;`,
  pond: `float dist=distance(vW,cameraPosition);vec4 a=texture2D(tA,vW.xz/9.+time*vec2(.009,.012)),b=texture2D(tA,vec2(vW.z,-vW.x)/3.7+time*vec2(-.016,.011)),m=texture2D(tMix,vW.xz/23.);float e=1.-length((vW.xz-vec2(-40.,-38.))/vec2(9.5,7.5));
    vec3 c=mix(vec3(.20,.26,.11),vec3(.03,.21,.19),smoothstep(.0,.28,e+(m.r-.5)*.12));c=mix(c,vec3(.012,.115,.15),smoothstep(.22,.7,e));c+=vec3(.0,.03,.02)*a.r;sR=.07;sN=tilt(N,slope(a)*.6+slope(b)*.4,.10);sAO=.72;return c*1.3;`,
};
PAINT.hills = `vec4 A=texture2D(tHa,vH.xy),B=texture2D(tHb,vH.xy);float r=length(vW.xz),e=vW.y/r;vec2 p=vec2(vH.x*1280.,vH.y*210.+vH.z*.9);vec4 a=texture2D(tA,p/11.),b=texture2D(tA,p.yx/47.),m=texture2D(tMix,p/83.),M=texture2D(tMix,vW.xz/190.+.4);
    vec3 n=vec3(A.r*2.-1.,0.,A.g*2.-1.);n.y=sqrt(max(.02,1.-dot(n,n)));vec3 R=vec3(vW.x,0.,vW.z)/r,U=vec3(-R.z,0.,R.x);vec2 s=slope(a)*.55+slope(b)*.9;float bare=smoothstep(.83,.66,n.y+(b.r-.5)*.30+(m.g-.5)*.12),l=mix(a.r,b.r,.5);
    vec3 grass=meadow(.30+.5*m.g+.25*(a.r-.5),.35,texture2D(tMix,vW.xz/47.),M);grass=mix(grass,vec3(.20,.24,.06),smoothstep(.09,.17,e)*.6);
    vec3 stone=mix(vec3(.068,.062,.056),vec3(.42,.365,.285),l)*(.70+.55*M.r);stone=mix(stone,stone*vec3(1.18,1.,.74),smoothstep(.45,.75,M.g));stone=mix(stone,vec3(.40,.35,.29)*(.6+.6*a.r),B.b*.5);
    vec3 wood=mix(vec3(.010,.036,.012),vec3(.060,.130,.026),clamp(a.g*.9+(a.r-.5)*.8+(m.g-.5)*.5,0.,1.))*(.8+.5*B.a);float f=smoothstep(.34,.52,B.r+(a.r-.5)*.30+(b.g-.5)*.18);
    vec3 c=mix(grass,stone,bare);c=mix(c,wood,f);float snow=smoothstep(.42,.58,B.g+(b.r-.5)*.28+(a.r-.5)*.16);c=mix(c,vec3(.97,.93,.88),snow);
    sSun=A.b;sAO=A.a*mix(.62+.7*l,1.,snow)*(1.-.25*f);sR=mix(.95,.6,snow);sN=normalize(n+(U*s.x+(vec3(0.,1.,0.)-R*.5)*s.y)*mix(mix(.25,.95,bare),.22,snow)*(1.-.4*f));return c;`;
PAINT.trees = `vec4 a=texture2D(tA,vT.xy);diffuseA=a.a;float l=a.r;vec3 c=mix(mix(vec3(.012,.040,.012),vec3(.085,.215,.045),l),mix(vec3(.018,.060,.008),vec3(.16,.34,.040),l),a.g)*(.75+.5*vT.w);c=mix(c,c*vec3(2.1,1.05,.6),step(.93,fract(vT.w*37.))*a.g);
    vec3 F=normalize(vec3(cameraPosition.x-vW.x,0.,cameraPosition.z-vW.z)),U=vec3(F.z,0.,-F.x);sN=normalize(F*.55+U*vT.z*1.1+vec3(0.,.62,0.));sSun=vT2;sAO=.35+.9*l;sR=.95;return c;`;
PAINT.bank = PAINT.grass.replace('sR=.92;', 'float steep=smoothstep(.66,.44,N.y+(b.r-.5)*.25+(m.g-.5)*.2);c=mix(c,mix(vec3(.17,.12,.065),vec3(.48,.37,.23),b.r)*(.6+.6*a.r),steep*.85);sR=.92;');
// Puts a painter into a standard material: it gives colour, bumps, roughness, shade in the gaps and sunlight.
function painted(mat, name, uniforms, extra = {}) {
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); const sunny = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '$& directLight.color*=sSun;');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vWN;' + (extra.vertexHead || '')).replace('#include <project_vertex>', `${extra.vertex || ''}\n#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;vWN=mat3(modelMatrix)*objectNormal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}${extra.head || ''}${MEADOW}${SAND}\nvec3 surface(vec3 N){${PAINT[name]}}`).replace('#include <alphatest_fragment>', extra.alpha || '')
      .replace('#include <map_fragment>', 'sSun=1.;sAO=1.;diffuseColor.rgb*=surface(normalize(vWN)*(gl_FrontFacing?1.:-1.));').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(sR,.04,1.);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(sN,0.)).xyz);')
      .replace('#include <lights_fragment_begin>', sunny).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=min(sAO,1.1);reflectedLight.indirectSpecular*=min(sAO,1.);'); };
  mat.customProgramCacheKey = () => 'land-' + name; return mat;
}

// Every ground material. Meshes may give any texture coordinates: only the place in the world counts.
export function surfaces() {
  const rnd = random(5), soft = noise(1024, 1024, 4, 4, 7, rnd, .55), clump = noise(1024, 1024, 7, 7, 6, rnd, .6), beach = sands(rnd, soft), time = { value: 0 }, mix = { value: variation(rnd, soft, clump) }, where = { value: whereMap() }, M = (name, map, o = {}) => painted(new T.MeshStandardMaterial(o), name, { tMix: mix, tWhere: where, tA: { value: map }, tB: { value: beach }, time }), two = { side: T.DoubleSide };
  const stone = asphalt(rnd), turf = lawn(rnd), slabs = paving(rnd, clump), cliff = rocks(rnd, soft, clump), water = waves(rnd);
  return {
    road: M('road', stone), lot: M('lot', stone), pave: M('pave', slabs), grass: M('grass', turf), bank: M('bank', turf, two), sand: M('sand', beach, two), rock: M('rock', cliff, two), lining: M('lining', slabs, two),
    pond: M('pond', water), sea: M('sea', water, { ...two, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }),
    maps: { mix, where, time, turf, cliff }, update(t) { time.value = t; },
  };
}

// ---- Mountains
// One ring of land around the world, from 230 to 640 m: wooded foothills, rocky mountains, snowy peaks. Its cells grow with the distance, so far ranges look far bigger than they are.
// Rain is simulated on the height field to cut the gullies. Light, shade, woods and snow are worked out once and kept in two textures.
export function buildHills(scene, surf) {
  const NA = 1280, NV = 210, da = 2 * PI / NA, R0 = 230, rnd = random(31), N = NA * NV, H = new Float32Array(N), rad = Float32Array.from({ length: NV }, (_, v) => R0 * exp(v * da)), at = (a, v) => v * NA + (a % NA + NA) % NA;
  const shape = noise(NA, NV, 24, 1, 3, rnd), line = noise(NA, NV, 18, 1, 4, rnd), spur = noise(NA, NV, 54, 9, 5, rnd, .5), rough = noise(NA, NV, 34, 6, 6, rnd, .5), woods = noise(NA, NV, 60, 10, 5, rnd, .6);
  // Angle 0 is east and grows to the south. The sea lies between -.15 and 1.6.
  const camp = OPEN.mountain.mid.at(PLACES.camp[1], 19), road = []; for (let s = 60; s < 340; s += 8) { const q = OPEN.mountain.mid.at(s); road.push([q.x, q.z]); }
  const land = (a, k) => max(step(-.10 - .30 * k, -.20 - .62 * k, a), step(1.55 + .30 * k, 1.65 + .5 * k, a)), ranges = [[27, 27, 16, .040, .060], [98, 58, 26, .115, .115], [176, 62, 34, .195, .185]];
  for (let i = 0; i < NA; i++) { let a = i * da; if (a > PI) a -= 2 * PI; const L = [land(a, 0), land(a, .7), land(a, 1.15)], isle = .030 * exp(-(((a - .42) / .10) ** 2)) + .042 * exp(-(((a - 1.18) / .08) ** 2)) + .022 * exp(-(((a - .62) / .05) ** 2));
    for (let v = 0; v < NV; v++) { const k = v * NA + i, sp = 1 - abs(spur[k] * 2 - 1), ro = 1 - abs(rough[k] * 2 - 1); let e = 0;
      ranges.forEach(([mid, front, back, low, high], n) => { const c = mid + (line[(i + n * 420) % NA] - .5) * mid * .5, d = v - c, t = clamp(1 - (d < 0 ? -d / front : d / back)), crest = (low + high * shape[(i + n * 311) % NA]) * L[n]; e = max(e, crest * (t ** (n ? 1.25 : 1) * (.66 + .16 * sp + .36 * ro) + (sp - .5) * .55 * t * (1 - t))); });
      e += .010 * step(0, 60, v) * L[0] + isle * step(130, 165, v) * step(208, 180, v) * (.5 + .7 * ro); let y = e; if (v < 40) { const r = rad[v], x = cos(a) * r, z = sin(a) * r; let d = hypot(x - camp.x, z - camp.z) - 32; for (const [p, q] of road) d = min(d, hypot(x - p, z - q) - 22); y *= step(0, 26, d); } H[k] = y / da * step(0, 9, v) - (max(L[0], 0) < .5 && !isle ? (1 - L[0]) * 3 : 0) - .25; } }
  // Rain: each drop runs downhill, takes soil where it is fast and drops it where it is slow.
  const start = H.slice(); for (let n = 0; n < 60000; n++) { let x = rnd() * NA, y = rnd() * (NV - 3) + 1, dx = 0, dy = 0, v = 1, water = 1, soil = 0; if (H[at(x | 0, y | 0)] < 1) continue;
    for (let s = 0; s < 34; s++) { const i = floor(x), j = y | 0, u = x - i, w = y - j, p = at(i, j), q = at(i + 1, j), a = H[p], b = H[q], c = H[p + NA], d = H[q + NA], gx = (b - a) * (1 - w) + (d - c) * w, gy = (c - a) * (1 - u) + (d - b) * u, h = a * (1 - u) * (1 - w) + b * u * (1 - w) + c * (1 - u) * w + d * u * w; dx = dx * .25 - gx * .75; dy = dy * .25 - gy * .75; const m = hypot(dx, dy); if (m < 1e-6) break; dx /= m; dy /= m; x += dx; y += dy; if (y < 1 || y >= NV - 2) break;
      const i2 = floor(x), j2 = y | 0, f = x - i2, g = y - j2, P = at(i2, j2), Q = at(i2 + 1, j2), fall = H[P] * (1 - f) * (1 - g) + H[Q] * f * (1 - g) + H[P + NA] * (1 - f) * g + H[Q + NA] * f * g - h, cap = max(-fall, .02) * v * water * 5; let ch; if (soil > cap || fall > 0) { ch = fall > 0 ? min(fall, soil) : (soil - cap) * .25; } else ch = -min((cap - soil) * .28, -fall * .9); soil -= ch; H[p] += ch * (1 - u) * (1 - w); H[q] += ch * u * (1 - w); H[p + NA] += ch * (1 - u) * w; H[q + NA] += ch * u * w; v = sqrt(max(0, v * v - fall * 1.2)); v = min(v, 5); water *= .97; } }
  // Sunlight that reaches each spot, on a coarser grid.
  const SA = NA / 2, SV = NV / 2, lit = new Float32Array(SA * SV), tall = new Float32Array(N); for (let v = 0; v < NV; v++) for (let i = 0; i < NA; i++) tall[v * NA + i] = H[v * NA + i] * rad[v] * da; const flat = hypot(SUN.x, SUN.z);
  for (let v = 0; v < SV; v++) for (let i = 0; i < SA; i++) { const a = i * 2 * da, r = rad[v * 2], x0 = cos(a) * r, z0 = sin(a) * r, y0 = tall[v * 2 * NA + i * 2]; let open = 1; for (let s = 1, d = 3 * r / R0; s < 17; s++, d *= 1.27) { const x = x0 + SUN.x / flat * d, z = z0 + SUN.z / flat * d, q = log(hypot(x, z) / R0) / da; if (q >= NV - 1) break; if (q < 0) continue; const g = y0 + d * SUN.y / flat - tall[at(Math.round(atan2(z, x) / da), q | 0)]; open = min(open, .5 + g / (d * .10 + 1)); if (open <= 0) break; } lit[v * SA + i] = clamp(open); }
  const blur = (A, w, h, R) => { const B = new Float32Array(w * h), O = new Float32Array(w * h), k = 1 / (2 * R + 1); for (let y = 0; y < h; y++) { let s = 0; for (let x = -R; x <= R; x++) s += A[y * w + (x + w) % w]; for (let x = 0; x < w; x++) { B[y * w + x] = s * k; s += A[y * w + (x + R + 1) % w] - A[y * w + (x - R + w) % w]; } } for (let x = 0; x < w; x++) { let s = 0; for (let y = -R; y <= R; y++) s += B[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { O[y * w + x] = s * k; s += B[min(h - 1, y + R + 1) * w + x] - B[max(0, y - R) * w + x]; } } return O; };
  const near = blur(H, NA, NV, 2), wide = blur(H, NA, NV, 9), Ha = new Uint8Array(N * 4), Hb = new Uint8Array(N * 4), slopeY = new Float32Array(N);
  for (let v = 0; v < NV; v++) for (let i = 0; i < NA; i++) { const k = v * NA + i, a = i * da, h = H[k], s = (H[at(i + 1, v)] - H[at(i - 1, v)]) / 2, t = ((H[min(NV - 1, v + 1) * NA + i] - H[max(0, v - 1) * NA + i]) / (v && v < NV - 1 ? 2 : 1)) + h * da, l = 1 / sqrt(1 + s * s + t * t), e = h * da, ny = l; slopeY[k] = ny;
    Ha[k * 4] = 127.5 + 127 * l * (s * sin(a) - t * cos(a)); Ha[k * 4 + 1] = 127.5 + 127 * l * (-s * cos(a) - t * sin(a)); const u = i / 2, w = min(SV - 1.001, v / 2), i0 = u | 0, j0 = w | 0, i1 = (i0 + 1) % SA, j1 = min(SV - 1, j0 + 1), f = u - i0, g = w - j0; Ha[k * 4 + 2] = 255 * ((lit[j0 * SA + i0] * (1 - f) + lit[j0 * SA + i1] * f) * (1 - g) + (lit[j1 * SA + i0] * (1 - f) + lit[j1 * SA + i1] * f) * g); Ha[k * 4 + 3] = 255 * clamp(.92 + (h - near[k]) * .16 + (h - wide[k]) * .035, .25, 1);
    const line2 = v < 62 ? .13 : .115; Hb[k * 4] = 255 * clamp((woods[k] - .36) * 1.7 + .45 - step(line2 * .6, line2 * 1.25, e) * 1.1 - step(.72, .52, ny) * .6 - (v < 8 ? .5 * (1 - v / 8) : 0)) * step(.4, 1.5, h); Hb[k * 4 + 1] = 255 * clamp((e - .150) * 7 + (ny - .62) * 1.1 + (rough[k] - .5) * .5); Hb[k * 4 + 2] = 255 * clamp((h - start[k]) * .5); Hb[k * 4 + 3] = woods[(k * 7 + 999) % N] * 255; }
  const tHa = { value: data(Ha, NA, NV, { clampT: true }) }, tHb = { value: data(Hb, NA, NV, { clampT: true }) }, { maps } = surf, base = { tMix: maps.mix, tWhere: maps.where, time: maps.time };
  // The mesh: parts under water and slopes nobody can see are left out.
  const GA = 640, GV = 78, pos = [], uv = [], idx = [], row = j => (NV - 1) * j / GV, high = (i, v) => { const j = min(NV - 2, v | 0), f = v - j; return H[at(i, j)] * (1 - f) + H[at(i, j + 1)] * f; }; for (let j = 0; j <= GV; j++) for (let i = 0; i <= GA; i++) { const v = row(j), a = i * 2 * da, r = R0 * exp(v * da), h = high(i * 2, v); pos.push(cos(a) * r, h * r * da, sin(a) * r); uv.push(i / GA, (v + .5) / NV, h); }
  const eyes = [[0, 0]]; for (let i = 0; i < 12; i++) eyes.push([cos(i / 6 * PI) * 200, sin(i / 6 * PI) * 200]); const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], face = (a, b, c) => { const A = P(a), B = P(b), D = P(c); if (max(A[1], B[1], D[1]) < -.3) return; const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (eyes.some(([x, z]) => nx * (x - A[0]) + ny * (16 - A[1]) + nz * (z - A[2]) > 0)) idx.push(a, b, c); };
  for (let j = 0; j < GV; j++) for (let i = 0; i < GA; i++) { const a = j * (GA + 1) + i, b = a + 1, c = a + GA + 1, d = c + 1; if ((i + j) % 2) { face(a, b, c); face(b, d, c); } else { face(a, b, d); face(a, d, c); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('spot', new T.Float32BufferAttribute(uv, 3)); g.setIndex(idx);
  const hills = new T.Mesh(g, painted(new T.MeshStandardMaterial({ side: T.DoubleSide }), 'hills', { ...base, tA: { value: maps.cliff }, tHa, tHb }, { vertexHead: 'attribute vec3 spot;varying vec3 vH;', vertex: 'vH=spot;', head: 'varying vec3 vH;uniform sampler2D tHa,tHb;' })); hills.matrixAutoUpdate = false; scene.add(hills);
  // The woods on the nearer slopes: flat trees that turn to the camera.
  const spots = [], tint = []; for (let n = 0; n < 90000 && spots.length < 10500 * 4; n++) { const x = rnd() * NA, v = 2 + rnd() ** 1.25 * 108, k = at(x | 0, v | 0), f = Hb[k * 4] / 255; if (f < .30 + rnd() * .35 || slopeY[k] < .5) continue; const h = high(x | 0, v), back = high(x | 0, min(NV - 2, v + 1.5)) - h; if (back < -.5) continue; const a = x * da, r = R0 * exp(v * da), s = (5.6 + rnd() * 4.2) * (R0 / r) ** .35; spots.push(cos(a) * r, h * r * da - .3, sin(a) * r, s); tint.push(Ha[k * 4 + 2] / 255, rnd() < .62 + e2(v) ? rnd() < .5 ? 0 : 1 : rnd() < .5 ? 2 : 3, rnd()); } function e2(v) { return v / 260; }
  const t = new T.InstancedBufferGeometry(); t.setAttribute('position', new T.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); t.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); t.setIndex([0, 1, 2, 0, 2, 3]); t.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(spots), 4)); t.setAttribute('kind', new T.InstancedBufferAttribute(new Float32Array(tint), 3)); t.instanceCount = spots.length / 4;
  const wood = new T.Mesh(t, painted(new T.MeshStandardMaterial({ side: T.DoubleSide, alphaToCoverage: true }), 'trees', { ...base, tA: { value: treePictures(rnd) } }, { vertexHead: 'attribute vec4 spot;attribute vec3 kind;varying vec4 vT;varying float vT2;', head: 'varying vec4 vT;varying float vT2;float diffuseA;', alpha: 'diffuseColor.a=clamp((diffuseA-.42)/max(fwidth(diffuseA),1e-3)+.5,0.,1.);if(diffuseColor.a<.02)discard;',
    vertex: 'vec2 q=normalize(cameraPosition.xz-spot.xz);transformed=spot.xyz+vec3(q.y,0.,-q.x)*position.x*spot.w*(kind.y<1.5?.62:.95)+vec3(0.,position.y*spot.w*(kind.y<1.5?1.15:.85),0.);vT=vec4((position.x+.5+mod(kind.y,2.))*.5,(position.y+floor(kind.y*.5))*.5,position.x*2.,kind.z);vT2=kind.x*(.45+.55*position.y);' })); wood.frustumCulled = false; scene.add(wood);
}
// Four trees on one picture: two firs below, two round ones above. Red is brightness, green tells leaf from needle.
function treePictures(rnd) {
  const n = 512, q = n / 2, t = canvas(n, n, c => { c.lineCap = 'round'; const dab = (x, y, r, l, g) => { c.fillStyle = `rgb(${clamp(l) * 255 | 0},${g},0)`; c.beginPath(); c.ellipse(x, y, r, r * .72, rnd() * 3, 0, 7); c.fill(); };
    for (let k = 0; k < 2; k++) { const x0 = k * q + q / 2, y0 = n; c.fillStyle = 'rgb(40,60,0)'; c.fillRect(x0 - 5, y0 - 30, 10, 28); for (let i = 0; i < 1500; i++) { const f = i / 1500, y = y0 - 18 - f * (q - 30), tier = 1 - (f * (9 + k * 3)) % 1, w = (1 - f) ** .85 * (q * .40) * (.55 + .5 * tier), u = (rnd() * 2 - 1), x = x0 + u * w; dab(x, y + abs(u) * 9, 3 + 5 * (1 - f), .16 + .5 * (1 - tier) + .22 * rnd() - .12 * abs(u) + f * .16, 0); } }
    for (let k = 0; k < 2; k++) { const x0 = k * q + q / 2, y0 = q; c.fillStyle = 'rgb(60,90,0)'; c.fillRect(x0 - 6, y0 - 60, 12, 58); const balls = []; for (let i = 0; i < 9; i++) balls.push([x0 + (rnd() - .5) * q * .46, y0 - q * (.36 + rnd() * .36), q * (.15 + rnd() * .09)]); balls.sort((a, b) => b[1] - a[1]); for (const [x, y, r] of balls) for (let i = 0; i < 260; i++) { const a = rnd() * 7, d = sqrt(rnd()) * r, v = -sin(a) * d / r; dab(x + cos(a) * d, y - v * r, 4.5, .36 + .34 * v + .2 * rnd(), 255); } } }), px = t.image.getContext('2d').getImageData(0, 0, n, n).data, d = new Uint8Array(n * n * 4); t.dispose();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, o = ((n - 1 - y) * n + x) * 4, a = px[i + 3]; d[o] = a > 60 ? px[i] : 70; d[o + 1] = a > 60 ? px[i + 1] : y < q ? 255 : 0; d[o + 3] = a; } return data(d, n);
}
