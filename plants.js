// Everything that grows: trees, palms, hedges, bushes, flower beds, grass and wild flowers.
import * as T from './lib/three.module.min.js';
import { BLOCK, HALF, NEAR, BEND, LOT, OPEN, PLACES, random } from './sim.js';
const { sin, cos, abs, min, max, PI, hypot, floor, sqrt, sign } = Math, TAU = 2 * PI, C = s => new T.Color(s), clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t)) * t * (3 - 2 * t);
const LAWN = [.112, .270, .018]; // the grass of the lawn, in linear light

// ---- Painting. Leaves are painted pale, and each plant tints them.
const rgb = (c, k = 1) => `rgb(${c.map(v => clamp(v * k, 0, 255) | 0)})`;
// Turns a painted canvas into a texture whose leaves stay equally full at every distance. cells: [x, y, w, h].
function leafTexture(W, H, cells, draw) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); draw(g);
  const levels = [{ data: new Uint8Array(g.getImageData(0, 0, W, H).data.buffer), width: W, height: H }];
  for (let a = levels[0]; a.width > 1 || a.height > 1;) {
    const w = max(1, a.width >> 1), h = max(1, a.height >> 1), d = new Uint8Array(w * h * 4), s = a.data, dx = a.width > 1 ? 4 : 0, dy = a.height > 1 ? a.width * 4 : 0;
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const i = y * 2 * a.width * 4 + x * 8, j = i + dx, k = i + dy, l = k + dx, p = s[i + 3], q = s[j + 3], r = s[k + 3], t = s[l + 3], n = p + q + r + t; if (n) { d[o] = (s[i] * p + s[j] * q + s[k] * r + s[l] * t) / n; d[o + 1] = (s[i + 1] * p + s[j + 1] * q + s[k + 1] * r + s[l + 1] * t) / n; d[o + 2] = (s[i + 2] * p + s[j + 2] * q + s[k + 2] * r + s[l + 2] * t) / n; d[o + 3] = n >> 2; } }
    levels.push(a = { data: d, width: w, height: h });
  }
  // Clear pixels take the colour around them, so no dark rims show.
  for (let n = levels.length - 2; n >= 0; n--) { const a = levels[n], b = levels[n + 1], d = a.data, e = b.data; for (let y = 0, o = 0; y < a.height; y++) for (let x = 0; x < a.width; x++, o += 4) if (d[o + 3] < 60) { const i = (min(y >> 1, b.height - 1) * b.width + min(x >> 1, b.width - 1)) * 4; d[o] = e[i]; d[o + 1] = e[i + 1]; d[o + 2] = e[i + 2]; } }
  for (const [x, y, w, h] of cells) { let want = 0; levels.forEach((a, n) => { const x0 = x >> n, y0 = y >> n, x1 = x + w >> n, y1 = y + h >> n, all = (x1 - x0) * (y1 - y0), bins = new Uint32Array(256), d = a.data; if (all < 16) return; for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) bins[d[(v * a.width + u) * 4 + 3]]++; let t = 255, sum = 0; if (!n) { for (; t > 127; t--) sum += bins[t]; want = sum / all; return; } while (t > 8 && sum / all < want) sum += bins[t--]; const k = 128 / (t + 1); if (k > 1) for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const i = (v * a.width + u) * 4 + 3; d[i] = min(255, d[i] * k); } }); }
  const t = new T.DataTexture(levels[0].data, W, H); t.mipmaps = levels; t.colorSpace = T.SRGBColorSpace; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function leaf(g, x, y, a, len, wid, c, k) {
  g.save(); g.translate(x, y); g.rotate(a); for (const e of [-1, 1]) { g.fillStyle = rgb(c, e > 0 ? k * 1.06 : k * .84); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * .22, e * wid * .72, len * .7, e * wid * .6, len, 0); g.fill(); } g.strokeStyle = rgb(c, k * 1.22); g.lineWidth = max(1, len * .03); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * .92, 0); g.stroke(); g.restore();
}
// A round cluster of sprigs: dark ones behind, light ones in front.
function cluster(g, R, cx, cy, r, sprigs, len, wid, tones, per = 6) {
  for (let i = 0; i < sprigs; i++) { const t = i / sprigs, a = i * 2.4 + R(-.4, .4), q = r * R(0, 1) ** .72 * mix(1, .84, t), x = cx + cos(a) * q, y = cy + sin(a) * q, c = tones[min(tones.length - 1, t * tones.length | 0)], out = Math.atan2(y - cy, x - cx); for (let j = 0; j < per; j++) leaf(g, x, y, out + (j - (per - 1) / 2) * 5 / per + R(-.3, .3), len * R(.75, 1.1), wid * R(.85, 1.1), c, R(.88, 1.1)); }
}
const wrapX = (w, x, f) => { f(x); f(x - w); f(x + w); };
const TC = { broad: [0, 0, 512, 512], spruce: [512, 0, 512, 512], fine: [0, 512, 512, 512], blossom: [512, 512, 256, 256], dense: [768, 512, 256, 256], oak: [512, 768, 256, 256], birch: [768, 768, 256, 256] };
function treeTexture() {
  const rnd = random(71), R = (a, b) => a + rnd() * (b - a);
  return leafTexture(1024, 1024, [TC.broad, TC.spruce, TC.fine, TC.blossom], g => {
    const at = (c, f) => { g.save(); g.beginPath(); g.rect(...c); g.clip(); g.translate(c[0], c[1]); f(c[2]); g.restore(); };
    const tones = [[120, 138, 116], [152, 168, 132], [182, 196, 150], [210, 221, 170], [234, 241, 196]];
    at(TC.broad, w => cluster(g, R, w / 2, w / 2, w * .41, 118, 38, 21, tones));
    at(TC.fine, w => cluster(g, R, w / 2, w / 2, w * .43, 100, 34, 19, tones, 6));
    at(TC.blossom, w => { cluster(g, R, w / 2, w / 2, w * .37, 14, 30, 13, [[120, 120, 96], [150, 160, 110]]); for (let i = 0; i < 210; i++) { const t = i / 210, a = i * 2.4, q = w * .44 * R(0, 1) ** .62, x = w / 2 + cos(a) * q, y = w / 2 + sin(a) * q, s = R(6, 9), k = mix(.62, 1.02, t); g.fillStyle = rgb([255, 226 - 30 * (1 - t), 236 - 14 * (1 - t)], k); const o = R(0, 6); for (let j = 0; j < 5; j++) { g.beginPath(); g.arc(x + cos(o + j * TAU / 5) * s * .72, y + sin(o + j * TAU / 5) * s * .72, s * .62, 0, 7); g.fill(); } g.fillStyle = rgb([232, 110, 140], k); g.beginPath(); g.arc(x, y, s * .3, 0, 7); g.fill(); } });
    // One fir branch from its base at the left to its tip at the right.
    at(TC.spruce, w => {
      const m = w / 2, twig = (x, y, a, len, k) => { g.strokeStyle = rgb([134, 112, 88], .8); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * len, y + sin(a) * len); g.stroke(); for (let d = 0; d < len + 4; d += 2.5) { const t = d / len, px = x + cos(a) * d, py = y + sin(a) * d; for (const e of [-1, 1]) { const b = a + e * R(.5, 1.05), n = R(13, 19) * (1.05 - .45 * t), c = tones[clamp(floor(k + t * 2.8 + R(-.6, .6)), 0, 4)]; g.strokeStyle = rgb(c, R(.86, 1.1)); g.lineWidth = 2.5; g.beginPath(); g.moveTo(px, py); g.lineTo(px + cos(b) * n, py + sin(b) * n); g.stroke(); } } };
      for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 9; i++) { const t = (i + .5 * layer + .1) / 9.6, x = 4 + t * (w - 60), len = w * .47 * (1 - t) ** .8 * (t < .15 ? .62 + 2.5 * t : 1) * (layer ? 1 : .8) * R(.88, 1) + 14; for (const e of [-1, 1]) { const a = e * R(.72, .92); twig(x, m, a, len, layer * 1.2 - .5); if (len > 80) for (const f of [.3, .58]) for (const v of [-1, 1]) twig(x + cos(a) * len * f, m + sin(a) * len * f, a + v * .8, len * (.36 - f * .22), layer * 1.2); } } twig(0, m, 0, w - 24, 1.4);
    });
    // Leaves without gaps, for hedges and the inside of crowns.
    at(TC.dense, w => { g.fillStyle = rgb(tones[0], .8); g.fillRect(0, 0, w, w); for (let i = 0; i < 620; i++) { const t = i / 620; leaf(g, R(-10, w), R(-10, w), R(0, 6.3), R(20, 30), R(9, 13), tones[min(4, t * 4.6 | 0)], R(.88, 1.05) * mix(.9, 1, t)); } });
    at(TC.oak, w => { g.fillStyle = '#93816f'; g.fillRect(0, 0, w, w); for (let i = 0; i < 420; i++) { const x0 = R(0, w), y0 = R(-120, w), len = R(60, 190), dark = i % 3, wob = R(0, 6), c = dark ? [74, 62, 54] : [186, 168, 146]; wrapX(w, x0, x => { g.strokeStyle = rgb(c, R(.8, 1.15)); g.globalAlpha = dark ? .62 : .5; g.lineWidth = dark ? R(2, 7) : R(2, 5); g.beginPath(); g.moveTo(x, y0); g.bezierCurveTo(x + sin(wob) * 9, y0 + len * .35, x - sin(wob) * 9, y0 + len * .7, x + cos(wob) * 5, y0 + len); g.stroke(); }); } g.globalAlpha = 1; });
    at(TC.birch, w => { g.fillStyle = '#ece7da'; g.fillRect(0, 0, w, w); for (let i = 0; i < 240; i++) { const y = R(0, w), len = R(12, 60), x0 = R(0, w), k = R(0, 1), hh = R(1, 3.6); wrapX(w, x0, x => { g.fillStyle = k < .45 ? 'rgba(74,66,60,.8)' : k < .8 ? 'rgba(178,166,148,.6)' : 'rgba(255,255,250,.9)'; g.beginPath(); g.ellipse(x, y, len / 2, hh, 0, 0, 7); g.fill(); }); } for (let i = 0; i < 9; i++) { const x0 = R(0, w), y = R(10, w - 10), r = R(9, 22); wrapX(w, x0, x => { g.fillStyle = 'rgba(44,38,36,.92)'; g.beginPath(); g.moveTo(x - r * 1.5, y + r * .2); g.quadraticCurveTo(x, y - r * .5, x, y - r); g.quadraticCurveTo(x, y - r * .4, x + r * 1.5, y + r * .3); g.quadraticCurveTo(x, y + r * .9, x - r * 1.5, y + r * .2); g.fill(); }); } });
  });
}
const cellAt = n => [n % 4 * 256, 256 + (n >> 2) * 256, 256, 256], GC = { frond: [0, 0, 1024, 192], ring: [0, 192, 512, 64], plain: [520, 200, 496, 48] }, KIND = { lawn: 0, tall: 1, dune: 2, fern: 3, daisy: 4, poppy: 5, blue: 6, butter: 7, tulip: 8, phlox: 9, lavender: 10, marigold: 11 };
function groundTexture() {
  const rnd = random(72), R = (a, b) => a + rnd() * (b - a);
  return leafTexture(1024, 1024, [GC.frond, ...Object.values(KIND).map(cellAt)], g => {
    // Half a palm frond: the midrib runs along the bottom edge.
    for (let i = 0; i < 300; i++) { const back = i < 150, t = (i % 150) / 150, x = 30 + t * 935, len = 178 * min(1, .45 + t * 3.2) * (1 - t ** 4 * .78) * R(.84, 1.04), a = mix(1.35, .5, t), tx = x + len * cos(a) * .95, ty = 190 - len * sin(a), c = back ? [128, 146, 112] : [206 + R(-26, 34), 218 + R(-22, 28), 164], w = 6.4; g.fillStyle = rgb(c); g.beginPath(); g.moveTo(x - w, 190); g.quadraticCurveTo(x + (tx - x) * .35 - w, 190 - (190 - ty) * .62, tx, ty); g.quadraticCurveTo(x + (tx - x) * .6 + w * .6, 190 - (190 - ty) * .5, x + w, 190); g.fill(); g.strokeStyle = rgb(c, 1.16); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, 188); g.quadraticCurveTo(x + (tx - x) * .4, 190 - (190 - ty) * .58, tx, ty); g.stroke(); }
    g.fillStyle = rgb([232, 226, 160]); g.beginPath(); g.moveTo(0, 192); g.lineTo(0, 178); g.lineTo(1000, 187); g.lineTo(1000, 192); g.fill();
    g.fillStyle = '#a88f72'; g.fillRect(0, 192, 512, 64); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${i % 2 ? '66,50,40' : '214,192,160'},.28)`; g.fillRect(R(0, 512), R(192, 250), R(1, 3), R(5, 24)); } for (let j = 0; j < 3; j++) { const y = 197 + j * 21; g.fillStyle = 'rgba(58,43,34,.85)'; g.beginPath(); g.moveTo(0, y + 3); for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + 2 * sin(x / 512 * TAU * 5 + j) + R(-1, 1)); g.lineTo(512, y + 6); g.lineTo(0, y + 6); g.fill(); g.fillStyle = 'rgba(228,208,176,.6)'; g.fillRect(0, y + 6, 512, 3); }
    g.fillStyle = '#fff'; g.fillRect(512, 192, 512, 64);
    const at = (n, f) => { const c = cellAt(n); g.save(); g.beginPath(); g.rect(c[0] + 2, c[1] + 2, 252, 254); g.clip(); g.translate(c[0], c[1]); f(); g.restore(); };
    const blade = (x, h, bend, w, c0, c1) => { const s = g.createLinearGradient(0, 256, 0, 256 - h); s.addColorStop(0, rgb(c0)); s.addColorStop(1, rgb(c1)); g.fillStyle = s; g.beginPath(); g.moveTo(x - w, 257); g.quadraticCurveTo(x - w * .7 + bend * .25, 256 - h * .6, x + bend, 256 - h); g.quadraticCurveTo(x + w * .9 + bend * .3, 256 - h * .55, x + w, 257); g.fill(); };
    const grass = (n, h0, h1, w, spread, c0 = [222, 226, 206], c1 = [250, 252, 214]) => { for (let i = 0; i < n; i++) { const q = R(-1, 1), k = R(.78, 1.02), h = R(h0, h1) * mix(1, .5, q * q); blade(128 + q * 62, h, clamp(R(-.6, .6) * spread + q * (34 + h * .16), -124 - q * 62, 124 - q * 62), w * R(.8, 1.2), c0.map(v => v * k), c1.map(v => v * k)); } };
    at(KIND.lawn, () => grass(80, 70, 205, 6, 34)); at(KIND.tall, () => { grass(66, 110, 236, 4.6, 40); for (let i = 0; i < 9; i++) { const x = R(50, 206), h = R(200, 244), b = R(-24, 24); blade(x, h, b, 2, [214, 216, 190], [250, 236, 180]); for (let j = 0; j < 9; j++) { g.fillStyle = rgb([255, 236, 176], R(.8, 1)); g.beginPath(); g.ellipse(x + b * (1 - j * .03) + (j % 2 ? 4 : -4), 256 - h + 4 + j * 6, 3.2, 6, j % 2 ? .4 : -.4, 0, 7); g.fill(); } } });
    at(KIND.dune, () => grass(64, 120, 246, 3.4, 78, [214, 206, 170], [255, 250, 214]));
    const G0 = [70, 100, 42], G1 = [128, 164, 66];
    at(KIND.fern, () => { for (let i = 0; i < 9; i++) { const q = [-1, 1, -.75, .75, -.5, .5, -.25, .25, 0][i], tx = q * 112, ty = 226 - q * q * 110, k = mix(.72, 1, i / 8), at = t => [128 + tx * t, 256 - ty * (1.5 * t - .5 * t * t * t * (.9 + q * q * .35)) * .98]; for (let t = .1; t < 1; t += .045) { const [x, y] = at(t), [u, v] = at(t + .02), a = Math.atan2(v - y, u - x), n = 34 * sin(min(1, t * 1.7 + .15) * PI * .5) * (1 - t * .78); for (const e of [-1, 1]) leaf(g, x, y, a + e * 1.15, n, n * .42, [226, 240, 184], k * mix(.75, 1, t)); } } });
    const bloom = (n, h0, h1, stems, head) => at(n, () => { for (let i = 0; i < 46; i++) { const q = R(-1, 1); blade(128 + q * 58, R(40, 130) * (1 - q * q * .4), R(-20, 20) + q * 34, 5, G0.map(v => v * R(.8, 1.1)), G1.map(v => v * R(.8, 1.1))); } for (let i = 0; i < stems; i++) { const q = (i - (stems - 1) / 2) / stems * 2 + R(-.08, .08), x = 128 + q * 46, h = R(h0, h1) * (1 - q * q * .25), b = R(-14, 14) + q * 50; g.strokeStyle = rgb(G1, .85); g.lineWidth = 3.6; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x, 256 - h * .6, x + b, 256 - h); g.stroke(); head(x + b, 256 - h, i); } });
    const petals = (x, y, n, r, w, c, mid, k = .7) => { for (let j = 0; j < n; j++) { g.save(); g.translate(x, y); g.scale(1, k); g.rotate(j * TAU / n + .2); g.fillStyle = rgb(c, j % 2 ? 1 : .88); g.beginPath(); g.ellipse(r * .58, 0, r * .5, w, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = rgb(mid); g.beginPath(); g.ellipse(x, y, r * .32, r * .26, 0, 0, 7); g.fill(); };
    bloom(KIND.daisy, 90, 222, 7, (x, y) => petals(x, y, 13, 20, 4.2, [255, 253, 246], [255, 196, 30])); bloom(KIND.poppy, 110, 222, 6, (x, y) => { for (const [dx, dy, k] of [[-10, 0, .78], [10, 1, .86], [0, -7, .92], [0, 6, 1.05]]) { g.fillStyle = rgb([238, 50, 30], k); g.beginPath(); g.ellipse(x + dx, y + dy, 17, 14, 0, 0, 7); g.fill(); } g.fillStyle = '#2a1a22'; g.beginPath(); g.ellipse(x, y, 6, 5, 0, 0, 7); g.fill(); });
    bloom(KIND.blue, 100, 220, 8, (x, y) => petals(x, y, 11, 19, 4.2, [74, 104, 236], [56, 44, 150])); bloom(KIND.butter, 80, 200, 12, (x, y) => petals(x, y, 5, 15, 7, [255, 214, 34], [246, 160, 20]));
    bloom(KIND.tulip, 130, 205, 8, (x, y, i) => { const c = [[240, 52, 62], [255, 198, 40], [255, 122, 168]][i % 3]; for (const [dx, k] of [[-9, .82], [9, .92], [0, 1.05]]) { g.fillStyle = rgb(c, k); g.beginPath(); g.ellipse(x + dx, y + 2, 10, 23, dx * .022, 0, 7); g.fill(); } });
    bloom(KIND.phlox, 60, 215, 22, (x, y, i) => petals(x, y, 5, 17, 8, i % 3 ? [255, 116, 178] : [255, 226, 240], [255, 236, 130], .85)); bloom(KIND.lavender, 120, 225, 15, (x, y) => { for (let j = 0; j < 9; j++) for (const e of [-1, 1]) { g.fillStyle = rgb([146, 104, 226], R(.75, 1.1)); g.beginPath(); g.ellipse(x + e * 4.5, y + j * 8, 6, 5, 0, 0, 7); g.fill(); } }); bloom(KIND.marigold, 60, 190, 14, (x, y, i) => { const c = i % 2 ? [255, 140, 22] : [255, 192, 30]; petals(x, y, 13, 23, 6, c.map(v => v * .85), c); petals(x, y - 2, 9, 14, 5, c, c.map(v => v * .8)); });
  });
}

// ---- Material. Light passes through leaves a little, wind moves them, and leaves seen from the side fade out.
const time = { value: 0 }, tick = () => { time.value = performance.now() / 1000 % 3600; };
const WIND = `attribute vec4 tint; varying vec4 vTint; uniform float uTime;
  vec3 windAt(vec3 w, float k) { float a = w.x * .13 + w.z * .11, g = .6 + .4 * sin(uTime * .43 + a); return k * vec3(sin(uTime * 1.25 + a) * .09 * g + sin(uTime * 3.1 + a * 9. + w.y * 1.7) * .028, sin(uTime * 2.3 + a * 7.) * .02, cos(uTime * 1.05 + a * 1.3) * .06 * g + cos(uTime * 2.7 + a * 8. + w.y) * .028); }`;
const MOVE = `#include <begin_vertex>
  #ifdef CELLS
    { vec3 w = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz; float far = 1. - smoothstep(42., 66., distance(w, cameraPosition)); vTint = vec4(tint.rgb * 2. * mix(.84, 1.14, position.y), 0.); transformed *= vec3(sqrt(far), far, sqrt(far)); transformed += windAt(w, position.y * position.y * 1.5); vUv2 = uv * .25 + cell; }
  #else
    vTint = vec4(tint.rgb * 2., step(.01, tint.a) * .5 + step(.33, tint.a) * .5); transformed += windAt(position, tint.a);
  #endif`;
function plantMaterial(map, cells) {
  const m = new T.MeshStandardMaterial({ map, alphaTest: .5, alphaToCoverage: true, side: T.DoubleSide, roughness: .85, envMapIntensity: .8 });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + WIND + '\n#ifdef CELLS\nattribute vec2 cell; varying vec2 vUv2;\n#endif').replace('#include <begin_vertex>', MOVE);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint;\n#ifdef CELLS\nvarying vec2 vUv2;\n#endif')
      .replace('#include <map_fragment>', `#ifdef CELLS
        diffuseColor *= texture2D(map, vUv2);
      #else
        diffuseColor *= texture2D(map, vMapUv);
      #endif
      diffuseColor.rgb *= vTint.rgb; if (vTint.a > .9) { vec3 e = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(.14, .58, abs(dot(e, normalize(vViewPosition)))); }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= .35;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float through = max(0., dot(-geometryViewDir, directLight.direction)), wrap = saturate(.5 - .5 * dot(normal, directLight.direction)); reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(.40, .36, .10) * vTint.a * (.36 * wrap + .8 * pow(through, 5.)); }`);
  }; if (cells) m.defines.CELLS = 1; m.customProgramCacheKey = () => 'plant' + !!cells; return m;
}
function plantShadow(map) { const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map, alphaTest: .5, side: T.DoubleSide }); m.onBeforeCompile = s => { s.uniforms.uTime = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + WIND).replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = tint; transformed += windAt(position, tint.a);'); }; m.customProgramCacheKey = () => 'plantShadow'; return m; }

// ---- Collects triangles of many plants into one mesh. What is added with `inner` set casts no shadow, so light still falls through the crowns.
class Leaves {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.late = []; this.inner = false; }
  v(x, y, z, nx, ny, nz, u, v, c, k, sway) { const l = 1 / (hypot(nx, ny, nz) || 1); this.p.push(x, y, z); this.n.push(nx * l * 127, ny * l * 127, nz * l * 127, 0); this.u.push(u, v); this.c.push(min(65535, c[0] * k * 32767), min(65535, c[1] * k * 32767), min(65535, c[2] * k * 32767), sway * 65535); return this.p.length / 3 - 1; }
  tri(a, b, c) { (this.inner ? this.late : this.i).push(a, b, c); }
  mesh(mat, depth, shadow) {
    const g = new T.BufferGeometry(), solid = this.i.length; g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('tint', new T.BufferAttribute(new Uint16Array(this.c), 4, true)); const idx = new Uint32Array(solid + this.late.length); idx.set(this.i); idx.set(this.late, solid); g.setIndex(new T.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const m = new T.Mesh(g, mat); m.receiveShadow = shadow; m.castShadow = shadow; m.customDepthMaterial = depth; m.onBeforeRender = tick; m.onBeforeShadow = () => g.setDrawRange(0, solid); m.onAfterShadow = () => g.setDrawRange(0, Infinity); return m;
  }
}
// A bent tube through points [x, y, z, radius]. The bark is mirrored from ring to ring.
function tube(b, pts, sides, cell, size, c, shade, flare = 0) {
  const [cx, cy, cw, ch] = cell, rows = pts.map(([x, y, z, r], i) => { const p = pts[max(0, i - 1)], q = pts[min(pts.length - 1, i + 1)]; let dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; const l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; let ax = dy, ay = -dx, az = 0; if (abs(dy) < .2) { ax = -dz; ay = 0; az = dx; } const k = hypot(ax, ay, az); ax /= k; ay /= k; az /= k; const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax, row = [], f = flare * max(0, 1 - i / 2.2); for (let j = 0; j <= sides; j++) { const a = j / sides * TAU, u = cos(a), v = sin(a), rr = r * (1 + f * .3 * cos(a * 4 + 1)), nx = ax * u + bx * v, ny = ay * u + by * v, nz = az * u + bz * v; row.push(b.v(x + nx * rr, y + ny * rr, z + nz * rr, nx, ny + .15, nz, (cx + 1 + j / sides * (cw - 2)) / size, (cy + 2 + (i % 2) * (ch - 4)) / size, c, shade(i / (pts.length - 1)), 0)); } return row; });
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < sides; j++) { const a = rows[i - 1][j], d = rows[i][j]; b.tri(a, d, a + 1); b.tri(a + 1, d, d + 1); }
}
const balls = [0, 1, 2, 3].map(d => { const p = new T.IcosahedronGeometry(1, d).attributes.position, l = []; for (let i = 0; i < p.count; i++) l.push([p.getX(i), p.getY(i), p.getZ(i)]); return l; });

// A crown from round lobes [x, y, z, r]. Clusters of leaves lie over the lobes; a dark volume fills the inside.
function crown(b, R, o, lobes, { cell = TC.broad, col, cards, size = 1.25, fill = .66, ball = 2, sway = .8, hang = 0, dark = .34, floor = -9, core = col }) {
  let mx = 0, my = 0, mz = 0, all = 0, top = -99, low = 99; for (const [x, y, z, r] of lobes) { const w = r ** 3; mx += x * w; my += y * w; mz += z * w; all += w; top = max(top, y + r); low = min(low, y - r); } mx /= all; my /= all; mz /= all; my = mix(low, my, .8);
  const reach = max(...lobes.map(l => hypot(l[0] - mx, l[1] - my, l[2] - mz) + l[3])), tone = [0, 0, 0];
  const light = (x, y, z) => { let d = 0; for (const [a, e, f, r] of lobes) d = max(d, 1 - hypot(x - a, y - e, z - f) / (r * 1.12)); const h = (y - low) / (top - low), k = clamp((1 - d * 1.7) * mix(.5, 1, ease(h * 1.15 + .05)) * mix(.62, 1, hypot(x - mx, y - my, z - mz) / reach)); const v = mix(dark, 1.12, k); tone[0] = col[0] * v * mix(.76, 1.06, k); tone[1] = col[1] * v; tone[2] = col[2] * v * mix(1.5, .9, k); return tone; };
  const [cx, cy, cw] = cell, m = cw * .01, uv = [[cx + m, cy + m], [cx + cw - m, cy + m], [cx + cw - m, cy + cw - m], [cx + m, cy + cw - m]].map(q => [q[0] / 1024, q[1] / 1024]);
  for (const [lx, ly, lz, r] of lobes) { const n = max(3, Math.round(cards * r * r)), off = R(0, 6); for (let i = 0; i < n; i++) {
    const yy = 1 - (i + .5) / n * 1.86, q = sqrt(1 - yy * yy), a = i * 2.39996 + off, dx = cos(a) * q, dy = yy, dz = sin(a) * q, k = r * R(.66, .9), x = lx + dx * k, y = ly + dy * k * .92, z = lz + dz * k; let deep = 0; for (const [e, f, g, w] of lobes) if (e !== lx || f !== ly || g !== lz) deep = max(deep, 1 - hypot(x - e, y - f, z - g) / w); if (deep > .42 || y < floor) continue;
    // The card faces outward, tilted at random.
    let nx = dx + R(-.65, .65), ny = dy + R(-.5, .7), nz = dz + R(-.65, .65); if (hang) ny *= 1 - hang; let l = hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; let ux = -nz, uy = 0, uz = nx; l = hypot(ux, uz) || 1; ux /= l; uz /= l; const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, t = hang ? R(-.35, .35) : R(0, TAU), c = cos(t), s = sin(t), w = r * size * R(.82, 1.12) * .5, shade = R(.88, 1.1), id = [];
    for (let j = 0; j < 4; j++) { const e = j === 0 || j === 3 ? -w : w, f = j < 2 ? w : -w, p = e * c - f * s, g = e * s + f * c, X = x + ux * p + vx * g, Y = y + uy * p + vy * g, Z = z + uz * p + vz * g; light(X, Y, Z); id.push(b.v(o[0] + X, o[1] + Y, o[2] + Z, (X - mx) / reach * 1.1 + (X - lx) / r * .55, (Y - my) / reach * 1.1 + (Y - ly) / r * .55 + .12, (Z - mz) / reach * 1.1 + (Z - lz) / r * .55, uv[j][0], uv[j][1], tone, shade, sway * R(.8, 1))); }
    b.inner = i % 2 > 0; b.tri(id[0], id[1], id[2]); b.tri(id[0], id[2], id[3]);
  } }
  b.inner = false; if (ball < 0) return; b.inner = true; const [ex, ey, ew] = TC.dense, list = balls[ball], id = [];
  for (let i = 0; i < list.length; i++) { const [dx, dy, dz] = list[i]; let far = .2; for (const [x, y, z, r] of lobes) { const X = x - mx, Y = y - my, Z = z - mz, p = X * dx + Y * dy + Z * dz, q = p * p - (X * X + Y * Y + Z * Z) + r * r; if (q > 0) far = max(far, p + sqrt(q)); } const k = far * fill, j = i % 3, turn = (i / 3 | 0) * .37 % .5; const X = mx + dx * k, Y = my + dy * k, Z = mz + dz * k, h = clamp(.5 + dy * .5), v = dark * mix(.9, 2.1, h); tone[0] = core[0] * v * .9; tone[1] = core[1] * v; tone[2] = core[2] * v * 1.2; id.push(b.v(o[0] + X, o[1] + Y, o[2] + Z, dx, dy, dz, (ex + 3 + ew * (turn + (j === 1 ? .47 : j === 2 ? .24 : 0))) / 1024, (ey + 3 + ew * (turn + (j === 2 ? .46 : 0))) / 1024, tone, 1, 0)); }
  for (let i = 0; i < id.length; i += 3) b.tri(id[i], id[i + 1], id[i + 2]); b.inner = false;
}

// ---- Trees. lod 0 is beside the road, 1 further back, 2 far away.
const CARDS = [8, 3.8, 1.6], SIZE = [1.25, 1.62, 2.2], BALL = [1, 1, 1], SIDES = [10, 7, 4];
function trunk(b, R, o, h, r, lean, lod, cell, c, flare = 1) { const n = [8, 4, 2][lod], a = R(0, 6), pts = [], w = R(.4, 1) * lean; for (let i = 0; i <= n; i++) { const t = (i / n) ** (lod ? 1 : 1.35), bend = sin(t * 2.4) * w; pts.push([o[0] + cos(a) * bend, o[1] - .12 + t * (h + .12), o[2] + sin(a) * bend, r * mix(1, .5, t) * (1 + flare * .85 * max(0, 1 - t * h / (r * 3.4)) ** 2)]); } tube(b, pts, SIDES[lod], cell, 1024, c, t => mix(1.05, .62, t), lod ? 0 : flare); return pts[n]; }
function branch(b, from, to, r, lod, cell, c) { const n = 2, pts = [], was = b.inner; b.inner = true; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([mix(from[0], to[0], t), mix(from[1], to[1], t ** .72), mix(from[2], to[2], t), r * mix(1, .35, t)]); } tube(b, pts, lod ? 4 : 5, cell, 1024, c, t => mix(.7, .42, t)); b.inner = was; }
const grow = {
  oak(b, R, o, s, lod, col) {
    const lobes = [], h = 2.5 * s, turn = R(0, 6), n = 6; for (let i = 0; i < n; i++) { const a = turn + i / n * TAU + R(-.2, .2), q = R(1.85, 2.3) * s; lobes.push([cos(a) * q, R(3.7, 4.5) * s, sin(a) * q, R(1.35, 1.7) * s]); } for (let i = 0; i < 4; i++) { const a = turn + .5 + i / 4 * TAU + R(-.2, .2), q = R(1, 1.35) * s; lobes.push([cos(a) * q, R(5.4, 6) * s, sin(a) * q, R(1.3, 1.6) * s]); } lobes.push([R(-.3, .3) * s, 6.6 * s, R(-.3, .3) * s, 1.45 * s]);
    const bark = [1, .94, .88], top = trunk(b, R, o, h, .34 * s, .25, lod, TC.oak, bark); if (lod < 2) for (let i = 0; i < (lod ? 4 : 7); i++) { const l = lobes[lod ? i + (i > 2) : i]; branch(b, [top[0], top[1] - .25 * s, top[2]], [o[0] + l[0] * .92, o[1] + l[1] - .1 * s, o[2] + l[2] * .92], .17 * s, lod, TC.oak, bark); } branch(b, top, [o[0], o[1] + 5.6 * s, o[2]], .19 * s, 1, TC.oak, bark);
    crown(b, R, o, lobes, { col, cards: CARDS[lod] / s / s, size: SIZE[lod], ball: BALL[lod] });
  },
  street(b, R, o, s, lod, col) {
    const lobes = [], turn = R(0, 6); for (const [y, q, n, r] of [[3.5, .78, 3, 1.12], [4.8, .84, 4, 1.18], [6.1, .5, 3, 1.05], [7.2, .1, 1, .92]]) for (let i = 0; i < n; i++) { const a = turn + y + i / n * TAU + R(-.25, .25); lobes.push([cos(a) * q * s, (y + R(-.2, .2)) * s, sin(a) * q * s, r * R(.92, 1.08) * s]); }
    const bark = [.92, .88, .86], top = trunk(b, R, o, 2.6 * s, .2 * s, .1, lod, TC.oak, bark); branch(b, top, [o[0], o[1] + 6.4 * s, o[2]], .14 * s, lod, TC.oak, bark); if (lod < 2) for (let i = 0; i < (lod ? 2 : 5); i++) { const l = lobes[i]; branch(b, [top[0], top[1] - .1, top[2]], [o[0] + l[0] * 1.05, o[1] + l[1], o[2] + l[2] * 1.05], .09 * s, lod, TC.oak, bark); }
    crown(b, R, o, lobes, { col, cards: CARDS[lod] * 1.2 / s / s, size: SIZE[lod], ball: BALL[lod] });
  },
  birch(b, R, o, s, lod, col) {
    const lobes = [], turn = R(0, 6); for (let i = 0; i < 11; i++) { const t = i / 10, a = turn + i * 2.4, q = mix(1.05, .12, t ** 1.4); lobes.push([cos(a) * q * s, mix(3.4, 8.8, t) * s, sin(a) * q * s, mix(1.02, .62, t) * R(.9, 1.1) * s]); }
    const bark = [1.05, 1.03, 1], top = trunk(b, R, o, 5.2 * s, .17 * s, .3, lod, TC.birch, bark, .6); branch(b, top, [o[0], o[1] + 8.8 * s, o[2]], .09 * s, lod, TC.birch, bark); if (lod < 1) for (let i = 0; i < 6; i++) { const l = lobes[i]; branch(b, [mix(o[0], top[0], .7), o[1] + l[1] - .9 * s, mix(o[2], top[2], .7)], [o[0] + l[0] * 1.2, o[1] + l[1] + .2 * s, o[2] + l[2] * 1.2], .05 * s, 1, TC.birch, bark); }
    crown(b, R, o, lobes, { cell: TC.fine, col, cards: CARDS[lod] * 1.25 / s / s, size: SIZE[lod] * 1.05, ball: BALL[lod], fill: .5, hang: .55, sway: 1, dark: .42 });
  },
  cherry(b, R, o, s, lod, col, cell = TC.blossom) {
    const lobes = [], turn = R(0, 6); for (let i = 0; i < 6; i++) { const a = turn + i / 6 * TAU + R(-.2, .2), q = R(1.5, 1.9) * s; lobes.push([cos(a) * q, R(3, 3.6) * s, sin(a) * q, R(1.05, 1.3) * s]); } for (let i = 0; i < 3; i++) { const a = turn + i / 3 * TAU, q = .75 * s; lobes.push([cos(a) * q, R(4.2, 4.6) * s, sin(a) * q, 1.2 * s]); }
    const bark = [.72, .6, .58], top = trunk(b, R, o, 1.7 * s, .22 * s, .2, lod, TC.oak, bark); if (lod < 2) for (let i = 0; i < 6; i++) { const l = lobes[i]; branch(b, [top[0], top[1] - .15 * s, top[2]], [o[0] + l[0], o[1] + l[1] - .1 * s, o[2] + l[2]], .12 * s, lod, TC.oak, bark); }
    crown(b, R, o, lobes, { cell, col, cards: CARDS[lod] * 1.25 / s / s, size: SIZE[lod], ball: BALL[lod], dark: .5, fill: .5, core: [.62, .26, .30] });
  },
  fir(b, R, o, s, lod, col) {
    const H = R(8.6, 11) * s, wide = R(2.1, 2.6) * s, y0 = R(.7, 1.2) * s, [cx, cy, cw] = TC.spruce, U = u => (cx + 2 + u * (cw - 4)) / 1024, W = v => (cy + 2 + v * (cw - 4)) / 1024, tone = [0, 0, 0];
    trunk(b, R, o, H * .5, .2 * s, 0, lod, TC.oak, [.8, .72, .68], .7);
    const total = [150, 66, 36][lod]; for (let i = 0; i < total; i++) { const t = (i / total) ** 1.1, y = mix(y0, H * .985, t) + R(-.16, .16) * s, a = i * 2.39996 + R(-.25, .25), l = (wide * (1 - t) ** .86 + .3 * s) * R(.78, 1.12), w = l * [.64, .74, .92][lod] * mix(1, 1.5, t) + .05 * s, c = cos(a), d = sin(a), drop = (mix(.42, -.4, t ** 1.6) - 2.4 * max(0, t - .9) * 10 * (t > .9)) * l * R(.7, 1.2), shade = R(.86, 1.12), parts = lod ? 1 : 2, ids = []; b.inner = i % 3 > 1;
      for (let k = 0; k <= parts; k++) { const u = k / parts, q = u * l, yy = y - drop * (u * 1.2 - .2 * u * u * u) + (u > .9 ? .06 * l : 0); for (const e of [-1, 0, 1]) { const ww = e * w * .86, py = yy - abs(e) * w * .72, v = clamp(u * .8 + .12 + (e ? .1 : 0)), br = mix(.42, 1.16, v) * mix(.78, 1.1, t); tone[0] = col[0] * br * mix(.75, 1.12, v); tone[1] = col[1] * br; tone[2] = col[2] * br * mix(1.4, .86, v); ids.push(b.v(o[0] + c * q - d * ww, o[1] + py, o[2] + d * q + c * ww, c * .85 - d * e * .4, .5, d * .85 + c * e * .4, U(u), W(.5 + e * .5), tone, shade, .08 + .22 * u)); } }
      for (let k = 0; k < parts; k++) for (const e of [0, 1]) { const q = ids[k * 3 + e], r = ids[k * 3 + 3 + e]; b.tri(q, r, q + 1); b.tri(q + 1, r, r + 1); } }
    // The dark inside.
    b.inner = true; const n = lod ? 5 : 8, [ex, ey, ew] = TC.dense, tip = [], foot = []; for (let j = 0; j <= n; j++) { const a = j / n * TAU, c = cos(a), d = sin(a); foot.push(b.v(o[0] + c * wide * .3, o[1] + y0 * .8, o[2] + d * wide * .3, c, .3, d, (ex + 4 + j / n * (ew - 8)) / 1024, (ey + ew - 4) / 1024, [col[0] * .7, col[1], col[2] * 1.3], .3, 0)); tip.push(b.v(o[0], o[1] + H * .86, o[2], c, .5, d, (ex + 4 + j / n * (ew - 8)) / 1024, (ey + 4) / 1024, [col[0] * .7, col[1], col[2] * 1.3], .5, 0)); } for (let j = 0; j < n; j++) b.tri(foot[j], tip[j], foot[j + 1]); b.inner = false;
  }
};
const TINT = Object.fromEntries(Object.entries({ oak: ['#76a22c', '#64962c', '#88a62e', '#57902e'], street: ['#80b034', '#6ca634', '#92b63a'], birch: ['#a8c440', '#98bc40', '#b8c846'], fir: ['#5f9454', '#558c55', '#6d9f55', '#4f8558'], cherry: ['#ffc4d6', '#ffb3cc', '#ffd9e2'], autumn: ['#e8902c', '#d9702a', '#e5ae34', '#cf5a2c'] }).map(([k, v]) => [k, v.map(s => C(s).toArray())]));

// ---- Where things are
const roads = []; for (const [name, r] of Object.entries(OPEN)) for (let s = 0; s <= r.mid.len; s += 4) { const q = r.mid.at(s); roads.push({ x: q.x, z: q.z, h: q.h, s, r, name }); }
const beside = (x, z) => { let best = roads[0], d = 1e9; for (const q of roads) { const e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < d) { d = e; best = q; } } return { q: best, d: sqrt(d), o: (x - best.x) * cos(best.h) + (z - best.z) * sin(best.h) }; };
// Distance from the middle of the nearest road in town. The corners are bends.
const street = (x, z) => { const a = abs(x), b = abs(z), k = BLOCK - BEND; if (a > k && b > k) return abs(hypot(a - k, b - k) - BEND); return min(b <= BLOCK ? min(a, abs(a - BLOCK)) : 1e9, a <= BLOCK ? min(b, abs(b - BLOCK)) : 1e9, abs(max(a, b) - BLOCK) + (max(a, b) > BLOCK ? 0 : 1e9)); };
const EDGE = HALF + 4.6, ringHomes = []; { let i = 0; for (const [sx, sz] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) for (let u = -58; u <= 58; u += 14.5) { i++; if (abs(u) < 8) continue; const off = BLOCK + 17.4 + (i * 7 % 5) * .5; ringHomes.push({ i, u, off, sx, sz, w: 8 + i % 3 * .7 }); } }
// Buildings, his drive and the playground: [x0, x1, z0, z1].
const solidAt = [[-18.6, -9, -55, -28], [9, 18.6, -55, -28], [22, 48, -23, -9.6], [-18.6, -9, 16, 52.8], [-33, -23.4, 10.2, 19.6], [-43.4, -33.6, 10.4, 20], [-57.4, -46.6, 18.4, 29.8], [-54.8, -49.2, 0, 19], [-27, -21, -24, -20], [-33, -27, -24, -17], [74, 81, -5, 5], [-81, -74, -5, 5], [-5, 5, 74, 81], [-5, 5, -81, -74], ...ringHomes.map(({ u, off, sx, sz, w }) => { const x = sx ? sx * off : u, z = sz ? sz * off : u, a = (sx ? 9 : w) / 2 + .5, b = (sx ? w : 9) / 2 + .5; return [x - a, x + a, z - b, z + b]; })];
const built = (x, z, m = 0) => solidAt.some(([a, b, c, d]) => x > a - m && x < b + m && z > c - m && z < d + m) || hypot((x + 40) / 10.6, (z + 38) / 8.6) < 1 + m * .1 || x > 0 && z > 0 && x < BLOCK && z < BLOCK;
// The shape of the beach and the ground along the open roads, as open.js builds them.
const CO = OPEN.coast, MO = OPEN.mountain, [BA, BB] = CO.bridge, inlet = s => ease((s - BA - 1) / 12) * ease((BB - 1 - s) / 12), sandAt = s => { const e = 20 + 5 * sin(s * .06) + 3 * sin(s * .17); return (e - 6) * (1 - inlet(s)) - 34 * inlet(s) - ease((s - 92) / 14) * ease((250 - s) / 14) * (e - 12.4); };
const verge = (r, s, o) => { const y = r.y(s), a = abs(o), w = HALF + 1.4 + y * 1.7 + sin(s * .21) * .5 * min(1, y / 3); return a < HALF + 1.2 ? y - .02 : a < w ? mix(y - .03, .15, (a - HALF - 1.2) / (w - HALF - 1.2)) : .18; };
const camp = (() => { const q = MO.mid.at(PLACES.camp[1], 19); return [q.x, q.z]; })(), campY = (x, z) => { const a = Math.atan2(z - camp[1], x - camp[0]), d = (hypot(x - camp[0], z - camp[1]) / (1 + .06 * sin(a * 3 + 1) + .04 * sin(a * 7)) - 14.5) / 18.5; return d <= 0 ? 10.05 : max(.18, 10.05 * (1 - ease(d) * .35 - d * .65)); }, hillY = (s, o) => { const [a, b] = MO.tunnel, y = MO.y(s), d = abs(o) / 40, m = sin(PI * clamp((s - a) / (b - a))) ** .5; return y + (7.5 + 9 * m) * cos(d * PI / 2) ** .8 - y * d ** 3 + sin(o * .7 + s * .4) * .5 * (1 - d); };

let treeMat, treeDepth, palmMat, groundMat, groundDepth;
// spots: [x, z, size] of every tree in town and on the land around it.
export function buildPlants(scene, spots) {
  const rnd = random(33), R = (a, b) => a + rnd() * (b - a), pick = a => a[rnd() * a.length | 0], tex = treeTexture(), ground = groundTexture(); treeMat = plantMaterial(tex); treeDepth = plantShadow(tex); groundMat = plantMaterial(ground, true); palmMat = plantMaterial(ground); groundDepth = plantShadow(ground);
  const bins = new Map(), bin = (near, x, z) => { const k = near ? max(abs(x), abs(z)) < 96 ? `n${x > 0},${z > 0}` : `n${Math.round(Math.atan2(z, x) / TAU * 4)}` : `f${floor((Math.atan2(z, x) / TAU + .5) * 3.99)}`; if (!bins.has(k)) bins.set(k, Object.assign(new Leaves(), { near })); return bins.get(k); };
  const tufts = new Map(), tuft = (kind, x, y, z, w, h, c, k = 1) => { const key = `${floor((x + 40) / 80)},${floor((z + 40) / 80)}`; if (!tufts.has(key)) tufts.set(key, []); tufts.get(key).push([KIND[kind], x, y, z, w, h, c, k, R(0, PI)]); }, WHITE = [1, 1, 1], lawn = LAWN;
  const shade = () => { const k = R(.85, 1.12), w = R(-.08, .14); return [lawn[0] * k * (1 + w), lawn[1] * k, lawn[2] * k * (1 - w)]; };
  const placed = [];
  const loose = [], plant = (x, z, s, y = .1, only, slope) => {
    const wild = max(abs(x), abs(z)) > 98, cold = x < -60 || z < -90, k = rnd(), road = min(street(x, z), beside(x, z).d), lod = road < 22 ? 0 : road < 48 ? 1 : 2, home = !wild && max(abs(x), abs(z)) > 78; if (wild && placed.some(([a, b]) => hypot(a - x, b - z) < 5)) return; placed.push([x, z]);
    let kind = only || (wild ? cold ? k < .72 ? 'fir' : k < .84 ? 'birch' : k < .93 ? 'oak' : 'autumn' : k < .6 ? 'oak' : k < .8 ? 'birch' : k < .87 ? 'street' : k < .95 ? 'autumn' : 'cherry' : home ? cold ? k < .3 ? 'fir' : k < .6 ? 'street' : k < .8 ? 'birch' : 'cherry' : k < .5 ? 'street' : k < .7 ? 'birch' : k < .87 ? 'cherry' : 'autumn' : k < .44 ? 'oak' : k < .62 ? 'street' : k < .78 ? 'birch' : k < .9 ? 'cherry' : 'autumn');
    const col = pick(TINT[kind]).map(v => v * R(.88, 1.12)); if (kind === 'autumn') kind = home ? 'street' : 'oak'; const size = (wild ? s ** .7 : s ** .6) * R(.92, 1.1) * (kind === 'oak' && !wild ? .82 : 1) * (home ? .88 : 1) * (kind === 'fir' && home ? .72 : 1);
    const b = bin(lod === 0, x, z), from = b.p.length; grow[kind](b, R, [x, y, z], size, lod, col); if (slope) loose.push({ b, from, to: b.p.length, x, y, z }); if (!lod && !slope && !(x > 0 && z > 0 && x < BLOCK && z < BLOCK)) for (let i = 0; i < 11; i++) { const a = i * 2.4, q = R(.34, .72) * size; if (kind === 'fir') { if (i < 6) tuft('fern', x + cos(a) * q * 3.6, y + .06, z + sin(a) * q * 3.6, R(.9, 1.3), R(.45, .7), lawn, R(.7, .95)); } else tuft(i % 4 ? 'lawn' : 'tall', x + cos(a) * q, y + .06, z + sin(a) * q, R(.4, .6), R(.16, .34), shade()); }
  };
  for (const [x, z, s] of spots) { const c = hypot(x - camp[0], z - camp[1]); if (c < 32) { if (c > 12.5) plant(x, z, s, campY(x, z) - .1, 0, true); continue; } const { q, o } = beside(x, z); if (q.r === MO && q.s > MO.tunnel[0] - 26 && q.s < MO.tunnel[1] + 26 && abs(o) < 41) continue; plant(x, z, s); }
  // More trees where the land begins to rise, on the tunnel hill and around the camp.
  for (let n = 0; n < 48; n++) { const s = R(MO.tunnel[0] + 4, MO.tunnel[1] - 4), o = pick([-1, 1]) * R(10, 36), q = MO.mid.at(s, o); plant(q.x, q.z, R(.7, 1.2), hillY(s, o) - .25, rnd() < .8 ? 'fir' : 'birch', true); }
  for (let n = 0; n < 12; n++) { const a = R(0, TAU), d = R(14, 22), x = camp[0] + cos(a) * d, z = camp[1] + sin(a) * d; if (beside(x, z).d > 11) plant(x, z, R(.8, 1.2), campY(x, z) - .15, 'fir', true); }
  for (let n = 0; n < 60; n++) { const a = R(PI * .82, PI * 1.72), d = R(175, 226), cx = cos(a) * d, cz = sin(a) * d, m = R(3, 7) | 0; for (let j = 0; j < m; j++) { const x = cx + R(-11, 11), z = cz + R(-11, 11); if (hypot(x, z) < 232 && beside(x, z).d > 30 && hypot(x - camp[0], z - camp[1]) > 33) plant(x, z, R(1.1, 2)); } }

  // ---- Gardens: hedges, bushes and flower beds between the pavement and the homes.
  const leafCol = () => pick(TINT.oak).map(v => v * R(.8, 1)), bush = (x, z, r, c = leafCol(), cell = TC.fine, y = .18) => { const n = r > .7 ? 3 : 2, l = [], t = R(0, 6); for (let i = 0; i < n; i++) l.push([cos(t + i * TAU / n) * r * .42, r * R(.42, .6), sin(t + i * TAU / n) * r * .42, r * R(.6, .74)]); l.push([0, r * .82, 0, r * .6]); crown(bin(true, x, z), R, [x, y, z], l, { cell, col: c, cards: 20 / r / r, size: 1.32, ball: 0, fill: .55, sway: .42, dark: .5, floor: .04, core: [.14, .26, .05] }); };
  const hedge = (x0, z0, x1, z1, h, w, c) => {
    const b = bin(true, x0, z0), len = hypot(x1 - x0, z1 - z0), n = max(2, Math.round(len / .7)), dx = (x1 - x0) / len, dz = (z1 - z0) / len, prof = [[-1, 0], [-1.04, .55], [-.9, .93], [-.45, 1.04], [.45, 1.04], [.9, .93], [1.04, .55], [1, 0]], [ex, ey, ew] = TC.dense, at = (i, j) => { const e = i === 0 ? -.12 : i === n ? .12 : 0, cap = i < 0 || i > n ? .0 : 1, t = clamp(i / n) * len + e, q = prof[j], f = 1 + .05 * sin(i * 2.3 + j * 1.7), a = q[0] * w / 2 * f * cap, y = q[1] * h * f * (cap || .5); return [x0 + dx * t - dz * a, .16 + y, z0 + dz * t + dx * a, -dz * q[0], .25 + q[1] * .8 * (j > 1 && j < 6 ? 1.6 : .2), dx * q[0], y / h]; };
    const quad = (p, u, v) => { const id = p.map((q, m) => b.v(q[0], q[1], q[2], q[3], q[4], q[5], (ex + 4 + (u + (m === 1 || m === 2 ? .42 : 0)) * ew) / 1024, (ey + 4 + (v + (m > 1 ? .36 : 0)) * ew) / 1024, c, mix(.34, .95, clamp(q[6]) ** 1.3), 0)); b.tri(id[0], id[1], id[2]); b.tri(id[0], id[2], id[3]); };
    for (let i = 0; i < n; i++) for (let j = 0; j < 7; j++) quad([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], R(0, .54), R(0, .6)); for (const i of [0, n]) for (let j = 0; j < 7; j++) { const m = i ? n + 1 : -1; quad([at(i, j), at(m, j), at(m, j + 1), at(i, j + 1)].map(q => [q[0], q[1], q[2], dx * (i ? 1 : -1), .3, dz * (i ? 1 : -1), q[6]]), R(0, .54), R(0, .6)); }
    // Loose leaves around the edges.
    const [fx, fy, fw] = TC.fine; for (let i = 0; i < len * 5; i++) { const t = R(-.02, 1.02) * len, q = pick([[-1, .5], [-1, .85], [-.8, 1], [0, 1.05], [.8, 1], [1, .85], [1, .5]]), a = q[0] * w * .5, X = x0 + dx * t - dz * a, Y = .16 + q[1] * h, Z = z0 + dz * t + dx * a, s = R(.24, .34), th = R(0, 6), id = []; let nx = -dz * q[0] + R(-.5, .5), ny = q[1] > .9 ? 1 : .2, nz = dx * q[0] + R(-.5, .5); const l = hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; const m = hypot(nx, nz) || 1, ux = -nz / m, uz = nx / m, vx = ny * uz, vy = nz * ux - nx * uz, vz = -ny * ux; for (let j = 0; j < 4; j++) { const g = th + j * PI / 2, e = cos(g) * s * 1.4, f = sin(g) * s * 1.4; id.push(b.v(X + ux * e + vx * f, Y + vy * f, Z + uz * e + vz * f, nx, ny + .4, nz, (fx + fw * (j === 1 || j === 2 ? .98 : .02)) / 1024, (fy + fw * (j > 1 ? .98 : .02)) / 1024, c, mix(.55, 1.08, q[1]), .12)); } b.tri(id[0], id[1], id[2]); b.tri(id[0], id[2], id[3]); }
  };
  const bed = (x0, x1, z0, z1, kinds, step = .36) => { for (let x = x0; x <= x1; x += step) for (let z = z0; z <= z1; z += step) { const k = kinds[floor((x + z) * .55 + 90) % kinds.length], w = R(.45, .6); tuft(k, x + R(-.12, .12), .17, z + R(-.12, .12), w, R(.4, .55), WHITE, R(.9, 1.08)); } }, flat = ['tulip', 'phlox', 'lavender', 'marigold', 'daisy'];
  ringHomes.forEach(({ i, u, sx, sz }, n) => {
    const P = (a, o) => sx ? [sx * o, a] : [a, sz * o], o = BLOCK + EDGE, row = (a, b, o0, o1) => { const [x0, z0] = P(a, o0), [x1, z1] = P(b, o1); bed(min(x0, x1), max(x0, x1), min(z0, z1), max(z0, z1), [flat[n % 5], flat[(n + 2) % 5]]); };
    for (const e of [-1, 1]) { const a = u + e * 2.5, b = u + e * 6.2, side = (n + (e > 0)) % 3; if (i % 2 === 0 && side) hedge(...P(a, o + 1.35), ...P(b, o + 1.35), R(.85, 1.15), .72, leafCol()); else for (let q = 0; q < 4; q++) bush(...P(mix(a, b, q / 3) + R(-.15, .15), o + R(1.75, 2.1)), R(.5, .82), q % 2 ? leafCol() : pick(TINT.cherry), q % 2 ? TC.fine : TC.blossom); if (side !== 1) row(min(a, b), max(a, b), o + .16, o + .5); }
  });
  // Hedges behind the shops and homes, bushes round the park, reeds at the pond.
  hedge(-60.2, 9.9, -56, 9.9, .8, .7, leafCol()); hedge(-60.2, 11, -60.2, 30, .8, .7, leafCol()); hedge(20.5, -27, 20.5, -58, .9, .8, leafCol());  hedge(-20.4, 24, -20.4, 46, .9, .8, leafCol());
  for (let n = 0; n < 46; n++) { const x = R(-59, -20), z = R(-59, -11); if (!built(x, z, 1.2) && street(x, z) > EDGE + 3) bush(x, z, R(.5, .95), rnd() < .25 ? pick(TINT.cherry) : leafCol(), rnd() < .25 ? TC.blossom : TC.fine); } for (let a = 0; a < TAU; a += .2) if (sin(a * 3 + 1) > -.2) { const x = -40 + cos(a) * 11, z = -38 + sin(a) * 9; tuft('dune', x, .15, z, R(.8, 1.2), R(.9, 1.4), lawn.map(v => v * 1.1)); tuft('tall', x + R(-.5, .5), .15, z + R(-.5, .5), .9, R(.6, .9), lawn); }

  // ---- Grass and wild flowers, thickest at the edge.
  const patch = (x, z) => sin(x * .21 + sin(z * .13) * 2) * sin(z * .19 + 1.3 + sin(x * .11) * 2);
  for (let i = -97; i < 97; i += .56) for (let j = -97; j < 97; j += .56) { const x = i + rnd() * .56, z = j + rnd() * .56, d = street(x, z) - EDGE; if (d < .06 || d > 7) continue; const p = patch(x, z); if (rnd() > (d < .34 ? 1 : p > .5 ? .5 : p > .2 ? .2 : .025) || built(x, z)) continue; if (d > .5 && p > .5 && rnd() < .55) tuft(pick(p > .7 ? ['daisy', 'butter'] : ['daisy', 'butter', 'blue']), x, .17, z, R(.38, .55), R(.2, .3), WHITE); else tuft('lawn', x, .165, z, R(.45, .7), d < .4 ? R(.1, .18) : R(.1, .2), shade()); }
  for (const r of [CO, MO]) for (const e of [-1, 1]) for (let s = 1; s < r.mid.len - 1; s += .5) for (let n = 0; n < 11; n++) {
    const t = rnd(), o = e * (HALF + .75 + t ** 1.9 * 10.5), S = s + rnd() * .5, q = r.mid.at(S, o), { x, z } = q; if (r.bridge && S > BA - 8 && S < BB + 8 || r.tunnel && S > r.tunnel[0] - (abs(o) > 6 ? 24 : 2) && S < r.tunnel[1] + (abs(o) > 6 ? 24 : 2)) continue; const sandy = r === CO && abs(o) < HALF + 2.7; if (r === CO && o < 0 && -o > sandAt(S) - .4) { continue; } if (sandy && rnd() < .72) continue; if (max(abs(x), abs(z)) < BLOCK + EDGE + 1) continue; const y = verge(r, S, o) - .02, p = patch(x * 1.3, z * 1.3);
    if (r === CO && S > 88 && S < 252 && o < 0) { tuft('dune', x, y, z, R(.7, 1.1), R(.5, .95), [.36, .40, .13], R(.85, 1.1)); continue; }
    if (p > .35 && rnd() < .5 && !sandy) tuft(pick(p > .7 ? ['poppy', 'daisy', 'poppy'] : r === MO ? ['blue', 'butter', 'daisy'] : ['daisy', 'blue', 'butter']), x, y, z, R(.5, .7), R(.38, .6), WHITE); else if (sandy) tuft('dune', x, y, z, R(.45, .75), R(.22, .42), [.26, .34, .09], R(.85, 1.1)); else tuft(rnd() < (abs(o) < HALF + 1.6 ? .15 : .55) ? 'tall' : 'lawn', x, y, z, R(.6, .95), abs(o) < HALF + 1.5 ? R(.14, .24) : R(.24, .5), shade());
  }
  // Three cards that lean apart make a tuft; the light treats them like the lawn.
  const card = new T.BufferGeometry(); { const p = [], u = [], i = []; for (const t of [.2, 2.4, 4.4]) { const k = p.length / 3, c = cos(t), d = sin(t); for (const [x, y] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { const q = .04 + y * .3; p.push(x * c - q * d, y, x * d + q * c); u.push(x + .5, 1 - y); } i.push(k, k + 1, k + 2, k, k + 2, k + 3); } card.setAttribute('position', new T.Float32BufferAttribute(p, 3)); card.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, n) => n % 3 === 1 ? 1 : 0), 3)); card.setAttribute('uv', new T.Float32BufferAttribute(u.map(v => mix(.01, .99, v)), 2)); card.setIndex(i); }
  for (const [key, list] of tufts) { const [a, b] = key.split(',').map(v => v * 80), g = card.clone(), cell = new Float32Array(list.length * 2), tint = new Uint16Array(list.length * 4), m = new T.InstancedMesh(g, groundMat, list.length), e = m.instanceMatrix.array; let top = 0;
    list.forEach(([k, x, y, z, w, h, c, v, t], n) => { const q = cellAt(k), i = n * 16, s = sin(t) * w, r = cos(t) * w; e[i] = r; e[i + 2] = -s; e[i + 5] = h; e[i + 8] = s; e[i + 10] = r; e[i + 12] = x - a; e[i + 13] = y; e[i + 14] = z - b; e[i + 15] = 1; cell[n * 2] = q[0] / 1024; cell[n * 2 + 1] = q[1] / 1024; for (let j = 0; j < 3; j++) tint[n * 4 + j] = min(65535, c[j] * v * 32767); top = max(top, y); });
    g.setAttribute('cell', new T.InstancedBufferAttribute(cell, 2)); g.setAttribute('tint', new T.InstancedBufferAttribute(tint, 4, true)); m.boundingSphere = new T.Sphere(new T.Vector3(0, top / 2, 0), hypot(41, 41, top / 2 + 1)); m.receiveShadow = true; m.onBeforeRender = tick; const far = new T.LOD(); far.position.set(a, 0, b); const less = new T.InstancedMesh(new T.BufferGeometry(), groundMat, 0); Object.assign(less, { count: m.count, instanceMatrix: m.instanceMatrix, boundingSphere: m.boundingSphere, receiveShadow: true, onBeforeRender: tick }); for (const k in g.attributes) less.geometry.setAttribute(k, g.attributes[k]); less.geometry.setIndex(g.index); less.geometry.setDrawRange(0, 12); far.addLevel(m, 0); far.addLevel(less, 66); far.addLevel(new T.Object3D(), 104); scene.add(far); }
  for (const b of bins.values()) scene.add(b.made = b.mesh(treeMat, treeDepth, b.near));
  queueMicrotask(() => settle(scene, loose));
}

// Trees on the tunnel hill and at the camp stand on the ground that is really there, once the whole world is built.
function settle(scene, loose) {
  const ray = new T.Raycaster(), down = new T.Vector3(0, -1, 0), ground = [], top = new T.Vector3(); scene.updateMatrixWorld(); scene.traverse(m => { if (m.isMesh && !m.isInstancedMesh && m.receiveShadow && m.material !== treeMat && m.material !== palmMat && m.geometry.attributes.position.count < 9e4) ground.push(m); });
  for (const { b, from, to, x, y, z } of loose) { ray.set(top.set(x, 60, z), down); const hit = ray.intersectObjects(ground, false)[0]; if (!hit) continue; const p = b.made.geometry.attributes.position, d = hit.point.y - .2 - y; for (let i = from + 1; i < to; i += 3) p.array[i] += d; p.needsUpdate = true; }
}

// spots: [x, z, size] of every palm along the coast.
export function palms(scene, spots) {
  const rnd = random(34), R = (a, b) => a + rnd() * (b - a), b = new Leaves(), [fx, fy, fw, fh] = GC.frond, S = 1024;
  const frond = (o, a, up, len, wide, n, c, k0, k1, sag, sway) => { let x = o[0], y = o[1], z = o[2], e = up; const ca = cos(a), sa = sin(a), ids = [], st = len / n; for (let i = 0; i <= n; i++) { const t = i / n, w = wide * (t < .12 ? .55 + t * 3.7 : 1) * (1 - t ** 5 * .7), fall = mix(.35, .95, t), k = mix(k0, k1, clamp(t * 1.3)), u = (fx + 4 + t * (fw - 12)) / S, ny = cos(e), out = -sin(e); for (const s of [-1, 0, 1]) ids.push(b.v(x - sa * s * w * cos(fall), y - abs(s) * w * sin(fall), z + ca * s * w * cos(fall), ca * out * .6 - sa * s * .6 + ca * .3, abs(ny) * .8 + .25, sa * out * .6 + ca * s * .6 + sa * .3, u, (s ? fy + 3 : fy + fh - 2) / S, c, k * (s ? 1.06 : .9), sway * t)); x += ca * cos(e) * st; z += sa * cos(e) * st; y += sin(e) * st; e -= sag / n * (1 + t); } for (let i = 0; i < n; i++) for (const s of [0, 1]) { const p = ids[i * 3 + s], q = ids[i * 3 + 3 + s]; b.tri(p, q, p + 1); b.tri(p + 1, q, q + 1); } };
  for (const [x, z, s] of spots) {
    const { q, o } = beside(x, z), side = sign(o) || 1, lean = Math.atan2(sin(q.h) * side, cos(q.h) * side) + R(-.9, .9), h = R(5.6, 7) * s, off = R(.7, 1.7) * s, pts = [], n = 13; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x + cos(lean) * off * t ** 1.8, .02 + t * h, z + sin(lean) * off * t ** 1.8, s * (mix(.19, .115, t) + .15 * max(0, 1 - t * 7) ** 2)]); } tube(b, pts, 9, GC.ring, S, [1, .95, .9], t => mix(.8, 1, t));
    const top = pts[n], head = [top[0], top[1] - .02, top[2]], green = C(['#6fa03c', '#7fae42', '#64983e'][rnd() * 3 | 0]).toArray(), turn = R(0, 6); for (let i = 0; i < 15; i++) { const t = i / 15; frond(head, turn + i * 2.4 + R(-.12, .12), mix(1.15, -.12, t), s * R(2.5, 3), s * R(.5, .6), 7, green, mix(.62, .45, t), mix(1.18, .8, t), mix(1.5, 1.35, t), 1); } for (let i = 0; i < 6; i++) frond([head[0], head[1] - .12 * s, head[2]], turn + i * 1.07, R(-.95, -.7), s * R(1.4, 1.9), s * .3, 4, [.62, .42, .2], .55, .9, .75, .4);
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + turn, r = .15 * s, cx = head[0] + cos(a) * .25 * s, cy = head[1] - (.2 + i % 2 * .1) * s, cz = head[2] + sin(a) * .25 * s, id = balls[1].map(([dx, dy, dz]) => b.v(cx + dx * r, cy + dy * r * 1.15, cz + dz * r, dx, dy, dz, (GC.plain[0] + 40) / S, (GC.plain[1] + 20) / S, i % 2 ? [.22, .12, .06] : [.3, .3, .09], mix(.6, 1.1, dy * .5 + .5), 0)); for (let j = 0; j < id.length; j += 3) b.tri(id[j], id[j + 1], id[j + 2]); }
  }
  scene.add(b.mesh(palmMat, groundDepth, true));
}
