// A Grand Prix car with two seats in line. The tub, engine cover and sidepods are smooth lofts; the wings are real aerofoil sections.
import * as T from './lib/three.module.min.js';
import { Parts, V, clamp, mix, ease, shell, materials, picture, decal, roundel, crew, namePlate } from './loft.js';
import { Doors } from './boarding.js';
const { sin, cos, abs, min, max, PI, sqrt, sign } = Math;

// A smooth curve through [z, value] pairs that never overshoots.
const curve = q => z => {
  let i = 0; while (i < q.length - 2 && z > q[i + 1][0]) i++; const d = k => (q[k + 1][1] - q[k][1]) / (q[k + 1][0] - q[k][0]), s = k => { if (!k) return d(0); if (k === q.length - 1) return d(k - 1); const a = d(k - 1), b = d(k); return a * b <= 0 ? 0 : sign(a) * min(2 * abs(a), 2 * abs(b), abs(a + b) / 2); };
  const h = q[i + 1][0] - q[i][0], t = clamp((z - q[i][0]) / h, 0, 1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * q[i][1] + (t3 - 2 * t2 + t) * h * s(i) + (3 * t2 - 2 * t3) * q[i + 1][1] + (t3 - t2) * h * s(i + 1);
};
// Any surface f(a, b), with normals pointing away from mid(a). side = -1 turns it inside out.
function skin(P, mat, f, na, nb, mid, { side = 1, mirror = true } = {}) {
  const e = .003, nor = (a, b) => { const u = f(min(1, a + e), b).sub(f(max(0, a - e), b)), v = f(a, b + e).sub(f(a, b - e)); return u.cross(v).normalize(); };
  let vote = 0; for (let i = 0; i <= 6; i++) for (let j = 0; j < 12; j++) vote += nor(i / 6, j / 12).dot(f(i / 6, j / 12).sub(mid(i / 6))); const s = side * (vote < 0 ? -1 : 1);
  P.grid(mat, (a, b) => ({ p: f(a, b), n: nor(a, b).multiplyScalar(s) }), na, nb, { mirror });
}
// Wing element from s0 to s1 across. lead(s) = [x, y, z] of its front edge, chord(s) its depth, tilt its angle and bend how much it curls up at the back.
function foil(P, mat, { s0 = 0, s1 = 1, lead, chord, tilt = .1, bend = .12, thick = .07, ns = 14 }) {
  const c = typeof chord === 'function' ? chord : () => chord, ti = typeof tilt === 'function' ? tilt : () => tilt, at = (s, t, up) => { const L = lead(s, t), C = c(s), A = ti(s), h = up * C * thick * (1.6 * sqrt(max(0, t)) * (1 - t) + .1 * t), y = bend * C * t * t + h; return V(L[0], L[1] + t * C * sin(A) + y * cos(A), L[2] + t * C * cos(A) - y * sin(A)); };
  const f = (a, b) => { b = ((b % 1) + 1) % 1; const s = mix(s0, s1, a); return at(s, (1 - cos(2 * PI * b)) / 2, b < .5 ? 1 : -1); }; skin(P, mat, f, ns, 18, a => at(mix(s0, s1, a), .35, 0));
  for (const [s, n] of [[s1, 1], [s0, -1]]) if (s) P.grid(mat, (a, b) => ({ p: at(s, a, mix(-1, 1, b)), n: V(n, 0, 0) }), 10, 1);
  return at;
}
// Upright plate: at height y it runs from z0(y) to z1(y) at x(y).
const fin = (P, mat, { y0, y1, x, z0, z1, t = .009, n = 16 }) => { const f = (a, b) => { const y = mix(y0, y1, a), A = 2 * PI * b, C = cos(A), S = sin(A); return V(x(y) + t * sign(S) * abs(S) ** .5, y, mix(z0(y), z1(y), .5 + .5 * sign(C) * abs(C) ** .7)); }, mid = a => f(a, 0).add(f(a, .5)).multiplyScalar(.5); skin(P, mat, f, n, 16, mid); for (const a of [0, 1]) P.grid(mat, (r, b) => ({ p: mid(a).lerp(f(a, b), r), n: V(0, a ? 1 : -1, 0) }), 1, 16); };
// A thin curved vane standing on a path. path(a) = [x, z], lo(a) and hi(a) are its bottom and top.
const vane = (P, mat, path, lo, hi, n = 14, t = .007) => { const at = (a, b, d) => { const e = .01, p = path(a), q = path(a + e), l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l; return { p: V(p[0] + nx * d, mix(lo(a), hi(a), b), p[1] + nz * d), n: V(nx * sign(d), 0, nz * sign(d)) }; }; for (const d of [t / 2, -t / 2]) P.grid(mat, (a, b) => at(a, b, d), n, 1); for (const y of [0, 1]) P.grid(mat, (a, b) => ({ p: at(a, y, mix(-t / 2, t / 2, b) || 1e-6).p, n: V(0, y ? 1 : -1, 0) }), n, 1); for (const a of [0, 1]) P.grid(mat, (b, c) => ({ p: at(a, b, mix(-t / 2, t / 2, c) || 1e-6).p, n: V(0, 0, a ? 1 : -1) }), 1, 1); };
// A bar with an oval section, rx wide and ry tall, along smooth points.
const bar = (P, mat, pts, rx, ry, n = 40, up = V(0, 1, 0), mirror = false) => { const c = new T.CatmullRomCurve3(pts.map(p => V(...p))), fr = [...Array(n + 1)].map((_, i) => { const p = c.getPoint(i / n), t = c.getTangent(i / n), s = t.clone().cross(up).normalize(); return [p, s, s.clone().cross(t).normalize()]; }); P.grid(mat, (a, b) => { const [p, s, u] = fr[Math.round(a * n)], A = b * 2 * PI; return { p: p.clone().addScaledVector(s, rx * cos(A)).addScaledVector(u, ry * sin(A)), n: V().addScaledVector(s, cos(A) / rx).addScaledVector(u, sin(A) / ry).normalize() }; }, n, 14, { mirror }); };
// A block with rounded corners and edges.
const soft = (w, h, d, r = .3) => { const N = max(w, h, d) < .13 ? [10, 6] : [16, 8], G = new T.SphereGeometry(1, ...N), p = G.attributes.position, n = G.attributes.normal, k = mix(.16, .62, r / .5), H = [w / 2, h / 2, d / 2], f = (v, e) => sign(v) * abs(v) ** e; for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)].map(q => abs(q) < 1e-6 ? 0 : q), m = V(...v.map((q, a) => f(q, 2 - k) / H[a])).normalize(); p.setXYZ(i, ...v.map((q, a) => f(q, k) * H[a])); n.setXYZ(i, m.x, m.y, m.z); } return G; };
// Carbon fibre: gives a mesh flat-mapped picture coordinates, 4 cm to a tile, seen along whichever axis each triangle faces.
function weave(o) { const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i += 3) { const q = [0, 0, 0]; for (let k = 0; k < 3; k++) { q[0] += abs(n.getX(i + k)); q[1] += abs(n.getY(i + k)); q[2] += abs(n.getZ(i + k)); } const m = q.indexOf(max(...q)); for (let k = i; k < i + 3; k++) { uv[k * 2] = (m === 0 ? p.getZ(k) : p.getX(k)) * 34; uv[k * 2 + 1] = (m === 1 ? p.getZ(k) : p.getY(k)) * 34; } } o.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2)); }
const twill = () => { const t = picture(128, 128, x => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const over = (i + j) % 4 < 2, g = over ? x.createLinearGradient(i * 16, 0, i * 16 + 16, 0) : x.createLinearGradient(0, j * 16, 0, j * 16 + 16), [a, b] = over ? ['#22252a', '#34373e'] : ['#0e0f12', '#1b1d22']; g.addColorStop(0, a); g.addColorStop(.5, b); g.addColorStop(1, a); x.fillStyle = g; x.fillRect(i * 16, j * 16, 16, 16); } }); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };

// The tub: nose, cockpit sides and gearbox, as seven points of half a cross-section per row (see shell in loft.js).
const TUB = [
  [-2.50, .05, .150, .08, .162, .090, .188, .084, .216, .062, .235, .03, .243, .245],
  [-2.36, .062, .165, .098, .188, .108, .230, .101, .272, .075, .298, .036, .309, .311],
  [-2.10, .07, .20, .11, .24, .118, .31, .108, .365, .08, .40, .04, .415, .418],
  [-1.65, .09, .26, .145, .31, .158, .42, .145, .505, .11, .55, .055, .565, .568],
  [-1.10, .12, .22, .19, .29, .208, .44, .19, .575, .145, .635, .07, .655, .66],
  [-.60, .20, .13, .27, .21, .292, .42, .27, .60, .215, .67, .10, .70, .705],
  [-.10, .26, .12, .32, .20, .345, .42, .33, .61, .28, .67, .12, .70, .70],
  [.35, .26, .12, .33, .20, .36, .42, .345, .63, .29, .70, .12, .73, .73],
  [.80, .26, .12, .32, .20, .35, .42, .33, .66, .275, .74, .12, .78, .79],
  [1.20, .20, .13, .25, .20, .27, .36, .25, .52, .19, .60, .10, .64, .65],
  [1.70, .10, .16, .14, .20, .16, .30, .15, .40, .12, .46, .06, .49, .50],
  [2.12, .05, .30, .08, .32, .085, .36, .08, .40, .065, .425, .035, .435, .437]
];
const COVER = [
  [.86, .30, .50, .29, .62, .235, .745, .125, .87, .115, .985, .078, 1.10, 1.135],
  [1.10, .29, .42, .285, .52, .225, .66, .125, .80, .10, .93, .06, 1.045, 1.075],
  [1.50, .21, .32, .21, .41, .17, .52, .095, .65, .07, .77, .038, .865, .89],
  [1.90, .12, .30, .12, .36, .10, .43, .06, .52, .042, .59, .024, .655, .67],
  [2.12, .08, .30, .08, .34, .07, .39, .045, .44, .03, .48, .015, .51, .52]
];
const FRONT = { z: -1.65, x: .825, r: .37, w: .30 }, REAR = { z: 1.55, x: .775, r: .37, w: .40 };

export function makeF1(look) {
  const g = new T.Group(), body = new T.Group(), M = materials(look), P = new Parts(), { paint, gloss, matte, mesh, inside, silver, red, steel } = M; g.add(body);
  const coat = c => new T.MeshPhysicalMaterial({ color: c, roughness: .35, clearcoat: .8, clearcoatRoughness: .06, side: T.DoubleSide }), yellow = coat('#ffd22e'), white = coat('#f4f3ee'), carbon = new T.MeshPhysicalMaterial({ map: twill(), roughness: .42, clearcoat: .9, clearcoatRoughness: .07, envMapIntensity: .4, side: T.DoubleSide });
  paint.clearcoat = 1; paint.clearcoatRoughness = .035; paint.envMapIntensity = .8;
  const S = shell({ rows: TUB }), E = shell({ rows: COVER }), O0 = -.5, O1 = .88, zO = a => mix(O0, O1, (1 - cos(PI * a)) / 2), uO = z => 6 - 2 * sqrt(max(0, 1 - abs((z - (O0 + O1) / 2) / ((O1 - O0) / 2)) ** 5));

  // Tub: painted above, bare carbon below, with one long oval cockpit.
  S.panel(P, carbon, -2.50, 2.12, 0, 1.35, 70, 4); S.panel(P, paint, -2.50, O0, 1.35, 6, 46, 24); S.panel(P, paint, O1, 2.12, 1.35, 6, 26, 20); P.grid(paint, (a, b) => { const z = zO(a); return S.surf(z, mix(1.35, uO(z), b)); }, 44, 12);
  S.cap(P, paint, -1, { yc: .197, push: .075, pow: 2.3 }); S.cap(P, carbon, 1, { yc: .37, push: .02, pow: 4 });
  const rim = []; for (let i = 0; i <= 48; i++) { const z = zO(i / 48); rim.push(S.surf(z, uO(z)).p); } P.add(gloss, new T.TubeGeometry(new T.CatmullRomCurve3([...rim, ...rim.slice(1, -1).reverse().map(p => V(-p.x, p.y, p.z))], true), 96, .015, 8));
  P.grid(inside, (a, b) => { const q = rim[Math.round(a * 48)], n = V(-q.x, 0, .19 - q.z).normalize(); return { p: V(q.x * mix(1, .97, b), mix(q.y, .15, b), q.z), n }; }, 48, 4); P.box(inside, .52, .02, 1.36, 0, .15, .19);
  // Stripes along the nose and cockpit.
  S.panel(P, yellow, -2.0, .84, 2.02, 2.24, 70, 1, .003); S.panel(P, white, -2.0, .84, 2.3, 2.62, 70, 2, .003); S.panel(P, white, -2.27, -2.13, 1.35, 6, 6, 24, .003); S.panel(P, yellow, -2.115, -2.085, 1.35, 6, 3, 24, .0035);
  for (const z of [-1.9, -.72]) S.panel(P, mesh, z - .0025, z + .0025, 1.4, 6, 1, 36, .0036); E.panel(P, mesh, 1.0, 1.005, .8, 6, 1, 50, .0036); E.panel(P, mesh, 1.005, 1.7, .95, .97, 30, 1, .0036);
  for (const [z, u] of [[-1.86, 3.2], [-1.86, 4.4], [-.76, 3.2], [-.76, 4.6], [-1.3, 3.1]]) { const f = S.surf(z, u, .001), q = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), f.n)); for (const e of [1, -1]) P.add(steel, new T.CylinderGeometry(.006, .006, .003, 10), f.p.x * e, f.p.y, f.p.z, q.x, q.y * e, q.z * e); }
  P.rod(steel, [0, .56, -1.62], [0, .62, -1.64], .003, 6); P.rod(steel, [0, .62, -1.64], [0, .62, -1.7], .003, 6);

  // Engine cover, airbox and shark fin.
  E.panel(P, paint, .86, 2.12, 0, 6, 38, 28); const box = E.cap(P, paint, -1, { yc: .8, push: .03, pow: 5 }); box.shape(mesh, .93, 1.105, 0, y => .086 * sqrt(max(0, 1 - abs((y - 1.017) / .09) ** 3)), .004); E.cap(P, carbon, 1, { yc: .42, push: .01 });
  const loop = []; for (let i = 0; i < 24; i++) { const A = i / 24 * 2 * PI, y = 1.017 + .09 * sin(A), f = box.on(abs(.09 * cos(A)), y, .004).p; loop.push(V(.09 * cos(A), y, f.z)); } P.add(yellow, new T.TubeGeometry(new T.CatmullRomCurve3(loop, true), 48, .009, 8)); P.box(gloss, .012, .17, .02, 0, 1.017, .826);
  E.panel(P, yellow, .92, 2.05, 2.62, 2.8, 40, 2, .003); E.panel(P, white, .92, 2.05, 2.25, 2.55, 40, 3, .003);
  const fs = new T.Shape(); fs.moveTo(1.0, 1.0); fs.lineTo(1.12, 1.085); fs.quadraticCurveTo(1.3, 1.10, 1.78, 1.03); fs.quadraticCurveTo(1.86, 1.015, 1.875, .94); fs.lineTo(1.95, .60); fs.lineTo(1.5, .8); P.add(paint, new T.ExtrudeGeometry(fs, { depth: .012, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -.006).rotateY(-PI / 2));
  P.add(gloss, soft(.03, .05, .07), 0, 1.135, 1.0); P.add(gloss, soft(.12, .032, .075, .45), 0, 1.165, .995); for (const e of [1, -1]) P.add(yellow, soft(.014, .034, .077, .45), e * .04, 1.165, .995);

  // Sidepods: a mouth at the front, an undercut below, and a ramp down to the tail.
  const Z0 = -.3, Z1 = 1.88, out = curve([[Z0, .735], [.15, .79], [.6, .765], [1.02, .575], [1.45, .36], [Z1, .19]]), top = curve([[Z0, .635], [.1, .645], [.5, .605], [1, .47], [1.45, .34], [Z1, .26]]), low = curve([[Z0, .47], [.1, .40], [.5, .24], [.95, .1], [Z1, .1]]), under = curve([[Z0, .03], [.2, .16], [.7, .17], [1.3, .04], [Z1, .02]]), inn = curve([[Z0, .30], [.2, .26], [1, .15], [Z1, .03]]);
  const pod = (z, b, k = 1) => { const A = 2 * PI * b, C = cos(A), D = sin(A), q = mix(.46, .66, ease((z + .2) / 1.2)), u = sign(C) * abs(C) ** q * k, v = sign(D) * abs(D) ** (q + .12) * k, x0 = inn(z), x1 = out(z), y0 = low(z), y1 = top(z); return V((x0 + x1) / 2 + u * (x1 - x0) / 2 - (u > 0 ? under(z) * ((1 - v) / 2) ** 1.5 * u : 0), (y0 + y1) / 2 + v * (y1 - y0) / 2 - .02 * u * (1 - ease((z - .4) / .8)), z - .07 * v * (1 - ease((z - Z0) / .5))); }, podMid = z => V((inn(z) + out(z)) / 2, (low(z) + top(z)) / 2, z), podTop = (x, z) => { let y = 0; for (let b = .02; b < .48; b += .004) { const a = pod(z, b), c = pod(z, b + .004); if (a.x >= x && c.x <= x) y = mix(a.y, c.y, (a.x - x) / (a.x - c.x || 1)); } return y; };
  skin(P, paint, (a, b) => pod(mix(Z0, Z1, a), mix(-.07, .775, b)), 40, 36, a => podMid(mix(Z0, Z1, a)));
  skin(P, mesh, (a, b) => { const p = pod(Z0, b, mix(.96, .85, a)); p.z += a * .4; return p; }, 4, 48, () => podMid(-.1), { side: -1 }); P.grid(mesh, (a, b) => { const p = pod(Z0, b, .9 * a); p.z = .02; return { p, n: V(0, 0, -1) }; }, 1, 40);
  for (const e of [1, -1]) { const l = []; for (let i = 0; i < 56; i++) { const p = pod(Z0, i / 56, .98); l.push(V(p.x * e, p.y, p.z)); } P.add(carbon, new T.TubeGeometry(new T.CatmullRomCurve3(l, true), 72, .009, 6)); for (const t of [.44, .59]) P.add(gloss, soft(.01, .13, .12, .4), e * t, .548, Z0 + .09); for (let i = 0; i < 4; i++) P.box(gloss, .4, .003, .02, e * .52, .5 + i * .03, -.16); }
  const strip = (mat, b0, b1, z0, z1, l, nb = 4) => skin(P, mat, (a, b) => { const z = mix(z0, z1, a), m = podMid(z), p = pod(z, mix(b0, b1, b)); return p.add(p.clone().sub(m).setZ(0).normalize().multiplyScalar(l)); }, 44, nb, a => podMid(mix(z0, z1, a))); strip(carbon, -.24, -.06, -.285, 1.8, .0025, 14); strip(yellow, -.06, -.045, -.285, 1.8, .003, 2); strip(white, .05, .078, -.27, 1.5, .003);
  // Cooling slots, cut dark into the top of the pod with a slat over each.
  for (const e of [1, -1]) for (let i = 0; i < 8; i++) { const z = .66 + i * .062, x = .5 - i * .026, y = podTop(x, z), k = Math.atan((podTop(x, z - .02) - podTop(x, z + .02)) / .04), W = .17 - i * .011; P.add(mesh, soft(W, .006, .04, .4), e * x, y + .001, z, k); P.add(paint, soft(W - .01, .006, .036, .4), e * x, y + .013, z - .008, k - .3); }

  // Floor with a raised edge, fences at the front, and the diffuser.
  const edge = curve([[-.8, .30], [-.6, .62], [-.25, .80], [.7, .82], [1.02, .74], [1.13, .56], [2.0, .53]]), F0 = -.8, F1 = 1.9;
  P.grid(carbon, (a, b) => { const z = mix(F0, F1, a); return { p: V(edge(z) * b, .108, z), n: V(0, 1, 0) }; }, 44, 1); P.grid(matte, (a, b) => { const z = mix(F0, F1, a); return { p: V(edge(z) * b, .082, z), n: V(0, -1, 0) }; }, 44, 1); P.grid(carbon, (a, b) => { const z = mix(F0, F1, a); return { p: V(edge(z), mix(.082, .108, b), z), n: V(1, 0, 0) }; }, 44, 1); P.box(carbon, .6, .026, .01, 0, .095, F0);
  for (const e of [1, -1]) { P.tube(yellow, [-.5, -.25, .1, .5, .85, 1.03].map(z => [e * (edge(z) + .002), .11, z]), .006, 40); }
  for (let i = 0; i < 4; i++) vane(P, carbon, a => [.36 + i * .085 + .09 * a * a + .03 * a, -.74 + i * .1 + a * .4], () => .1, a => .1 + (.21 - i * .025) * ease(.35 + a * 1.1) * (1 - .35 * a));
  P.grid(carbon, (a, b) => { const z = mix(0, .98, a), k = b * b, h = .045 * sin(PI * min(1, a * 1.15 + .02)) ** .5; return { p: V(edge(z) - .07 + .075 * b, .122 + h * k, z), n: V(-1.2 * h * b * 20, 1, 0).normalize() }; }, 40, 6); for (const e of [1, -1]) for (const z of [.12, .36, .6, .84]) P.box(carbon, .05, .03, .008, e * (edge(z) - .04), .122, z);
  const dy = t => .1 + .27 * t ** 1.5, dz = t => mix(1.72, 2.36, t), dw = t => mix(.5, .53, t); for (const [d, n] of [[0, -1], [.012, 1]]) P.grid(n > 0 ? carbon : mesh, (a, b) => ({ p: V(b * dw(a), dy(a) + d - .05 * ease((b - .8) / .2) * a, dz(a)), n: V(0, n, -.6 * n).normalize() }), 16, 12); foil(P, carbon, { lead: s => [s * .5, .385 - .04 * ease((s - .7) / .3), 2.34], chord: .035, tilt: .9, bend: 0, thick: .2 });
  for (const [x, l] of [[.13, .27], [.27, .25], [.4, .23], [.53, .19]]) vane(P, matte, a => [x * mix(.85, 1, a), mix(1.75, 2.375, a)], a => mix(.085, l, a ** 1.3), a => dy(a) - (x > .5 ? .045 * a : 0), 14, .008);

  for (const e of [1, -1]) { P.rod(steel, [e * .76, .11, .92], [e * .5, .33, .84], .005, 6); P.rod(steel, [e * .5, .11, 1.8], [e * .16, .30, 1.7], .005, 6); P.rod(steel, [e * .4, .3, 2.24], [e * .09, .42, 2.05], .005, 6); }

  // Front wing: four curved elements, sweeping back and up to the endplates.
  const SP = .925; let prev = null; [[carbon, 0, .14, () => .06], [paint, .06, .12, s => .16 + .2 * sin(PI * s ** .8)], [white, .07, .105, s => .30 + .26 * sin(PI * s ** .8)], [paint, .08, .1, s => .42 + .32 * sin(PI * s ** .8)]].forEach(([m, s0, c, tilt], i) => { const q = prev; prev = foil(P, m, { s0, lead: q ? s => { const p = q(s, 1, 0); return [p.x, p.y + .017, p.z - .006]; } : s => [s * SP, .112 + .018 * s ** 2 - .03 * sin(PI * s ** .8) ** 2, -2.60 + .15 * s * s], chord: s => c * (1 - .22 * s * s), tilt, bend: .12, thick: .07, ns: 24 }); if (i < 3) for (const e of [1, -1]) P.tube(mesh, [0, 1, 2, 3, 4, 5, 6, 7, 8].map(k => { const p = prev(mix(max(s0, .1), .995, k / 8), 1, 0); return [e * p.x, p.y + .004, p.z]; }), .0055, 24); });
  for (const e of [1, -1]) for (const s of [.34, .68]) { const p = prev(s, .5, 0); P.add(steel, soft(.007, .022, .07, .3), e * p.x, p.y - .012, p.z - .05, -.5); }
  fin(P, paint, { y0: .088, y1: .318, x: y => .937 + .024 * ease((.17 - y) / .08) - .012 * ease((y - .2) / .14), z0: y => -2.47 + .22 * ((y - .088) / .23) ** 1.3, z1: y => -2.055 - .02 * ease((y - .26) / .05), t: .007, n: 22 }); foil(P, carbon, { s0: .5, lead: s => [.86 + .108 * s, .085, -2.47], chord: .42, tilt: 0, bend: .03, thick: .02, ns: 2 }); foil(P, carbon, { s0: .001, lead: s => [.94 + .032 * s, .2 - .01 * s, -2.3 + .03 * s], chord: .2, tilt: .3, bend: .12, thick: .05, ns: 3 });
  fin(P, yellow, { y0: .262, y1: .276, x: y => .9365, z0: () => -2.2, z1: () => -2.075, t: .008, n: 1 });

  // Rear wing: two elements between curved endplates, a swan neck, and a double beam wing.
  const wx = y => y > .84 ? .37 + .115 * sqrt(max(0, 1 - ((y - .84) / .152) ** 2)) : y < .62 ? .485 - .085 * ease((.62 - y) / .3) : .485, zf = y => 2.215 + (y - .84) * 1.35;
  foil(P, carbon, { lead: s => [s * .482, .79 - .035 * (1 - s * s), 1.97], chord: .3, tilt: .08, bend: .12, thick: .085 }); foil(P, paint, { lead: (s, t) => [s * mix(.482, .40, t ** 1.6), .858 - .02 * (1 - s * s), 2.235], chord: .205, tilt: .62, bend: .1, thick: .07, ns: 18 }); foil(P, yellow, { lead: s => [s * .385, .985 - .016 * (1 - s * s), 2.398], chord: .03, tilt: .9, bend: 0, thick: .3 });
  const z0 = y => y > .84 ? zf(y) - .22 * (1 - ease((y - .84) / .06)) : 1.965 + .13 * ease((.66 - y) / .3), z1 = y => 2.455 - .15 * ease((.60 - y) / .28) - .02 * ease((y - .9) / .1); fin(P, paint, { y0: .56, y1: .992, x: wx, z0, z1, n: 28, t: .008 }); fin(P, carbon, { y0: .29, y1: .56, x: wx, z0, z1, n: 14, t: .008 });
  for (const [m, a, b] of [[yellow, .572, .586], [white, .594, .624]]) fin(P, m, { y0: a, y1: b, x: wx, z0: y => z0(y) + .004, z1: y => z1(y) - .004, t: .0095, n: 2 });
  bar(P, carbon, [[0, .46, 2.08], [0, .62, 1.97], [0, .78, 1.955], [0, .845, 2.02], [0, .80, 2.1]], .016, .035, 24, V(1, 0, 0)); P.add(gloss, soft(.045, .05, .16, .45), 0, .89, 2.19, -.35);
  foil(P, carbon, { lead: s => [s * .41, .455 + .025 * s * s, 2.03], chord: .16, tilt: .3, bend: .14 }); foil(P, paint, { lead: s => [s * .42, .515 + .025 * s * s, 2.14], chord: .14, tilt: .5, bend: .14 });
  // Exhaust pipe over the gearbox.
  P.add(steel, new T.CylinderGeometry(.048, .044, .3, 28, 1, true).rotateX(PI / 2), 0, .47, 2.14); P.add(steel, new T.TorusGeometry(.048, .005, 8, 28), 0, .47, 2.29); P.add(mesh, new T.CircleGeometry(.046, 24), 0, .47, 2.2);

  // Lamps: the rain light in the middle, slim strips on the endplates, reversing lamps and indicators.
  P.add(carbon, soft(.13, .16, .3, .25), 0, .335, 2.27); for (let i = 0; i < 3; i++) P.add(M.tail, soft(.094, .036, .016, .25), 0, .29 + i * .042, 2.42); for (const e of [1, -1]) { P.add(M.tail, soft(.018, .2, .014, .4), e * .485, .76, 2.459); P.add(gloss, soft(.07, .06, .1), e * .105, .335, 2.34); P.add(M.rev, soft(.05, .04, .014, .4), e * .105, .335, 2.392); }
  M.blink.forEach((m, i) => { const e = i ? 1 : -1; P.add(m, soft(.02, .07, .014, .4), e * .484, .612, 2.459); P.add(m, soft(.016, .05, .02, .4), e * .945, .145, -2.452); P.add(m, soft(.06, .012, .01, .4), e * .575, .765, -.5455); });

  // Suspension arms, driveshafts and push rods.
  const arm = (a, b, r = .013, m = carbon) => { for (const e of [1, -1]) P.rod(m, [a[0] * e, a[1], a[2]], [b[0] * e, b[1], b[2]], r, 12); }, blade = (a, b, w = .03, t = .009) => { const A = V(...a), B = V(...b); P.grid(carbon, (s, k) => { const q = k * 2 * PI, p = A.clone().lerp(B, s); p.y += t * sin(q); p.z += w * cos(q) * (cos(q) > 0 ? 1.3 : .7); return { p, n: V(0, sin(q) / t, cos(q) / w).normalize() }; }, 1, 18); };
  for (const [w, xi, pts] of [[FRONT, .70, [[.13, .52, -1.98], [.17, .56, -1.28], [.1, .32, -1.95], [.17, .30, -1.25]]], [REAR, .60, [[.13, .47, 1.28], [.09, .46, 1.92], [.18, .22, 1.25], [.1, .24, 1.95]]]]) { const { z } = w; blade(pts[0], [xi, .52, z - .02]); blade(pts[1], [xi, .52, z + .02]); blade(pts[2], [xi, .22, z - .02]); blade(pts[3], [xi, .22, z + .02]); arm([.14, z < 0 ? .5 : .26, z + .04], [xi, z < 0 ? .25 : .50, z + .03], .012, steel); arm([.12, z < 0 ? .43 : .34, z - .1], [xi, z < 0 ? .42 : .37, z - .06], z < 0 ? .012 : .022); }

  // Halo, mirrors and seats.
  const H = [[.30, .70, .40], [.297, .79, .33], [.288, .90, .2], [.27, .97, .03], [.225, 1.0, -.2], [.12, 1.005, -.42]]; bar(P, gloss, [...H, [0, 1.0, -.48], ...H.map(([x, y, z]) => [-x, y, z]).reverse()], .03, .019, 64); bar(P, gloss, [[0, .995, -.47], [0, .93, -.53], [0, .8, -.6], [0, .68, -.68]], .010, .03, 20, V(1, 0, 0)); for (const e of [1, -1]) P.add(carbon, soft(.05, .03, .12, .4), e * .30, .71, .41);
  bar(P, yellow, [[-.13, 1.021, -.40], [-.07, 1.02, -.452], [0, 1.018, -.47], [.07, 1.02, -.452], [.13, 1.021, -.40]], .014, .004, 16);
  for (const e of [1, -1]) { P.rod(carbon, [e * .27, .63, -.46], [e * .53, .725, -.5], .008); P.rod(carbon, [e * .29, .58, -.38], [e * .55, .71, -.48], .006); P.add(paint, soft(.19, .07, .075, .45), e * .575, .745, -.505, 0, e * .12); P.add(silver, soft(.165, .05, .006, .4), e * .571, .745, -.466, 0, e * .12); }
  for (const [z, y] of [[-.1, .13], [.6, .24]]) { P.add(matte, soft(.38, .08, .34), 0, y + .06, z - .04); P.add(matte, soft(.42, .5, .07, .35), 0, y + .33, z + .17, .1); for (const e of [1, -1]) P.add(matte, soft(.07, .4, .16, .4), e * .19, y + .3, z + .1, .1); P.box(red, .05, .44, .012, .09, y + .33, z + .13, .1); P.box(red, .05, .44, .012, -.09, y + .33, z + .13, .1); }
  P.add(matte, soft(.42, .16, .05), 0, .6, -.46, -.3);

  // Gertie's seat on the left sidepod.
  const GX = -.55, GZ = .28, GY = podTop(-GX, GZ) + .035; P.add(matte, soft(.32, .06, .36, .4), GX, GY - .025, GZ); P.add(red, soft(.27, .03, .3, .45), GX, GY + .004, GZ); P.add(matte, soft(.3, .12, .05, .45), GX, GY + .035, GZ + .175, .15);
  // Padded head surround at the back seat. The right half swings up out of the way, and a step folds out of the sidepod. There are no doors.
  const H2 = new Doors(new Map([[matte, '#17181c'], [red, '#d3202c']])), F2 = new Doors(), pad = (Q, e) => { const pts = [...Array(9)].map((_, i) => { const z = mix(.30, .845, i / 8), p = S.surf(z, uO(z)).p; return [e * (p.x + .004), p.y + .030 + .018 * ease((z - .3) / .4), p.z]; }); bar(Q, matte, pts, .036, .034, 20); bar(Q, paint, pts.map(([x, y, z]) => [x + e * .010, y + .016, z]), .031, .024, 20); bar(Q, yellow, pts.slice(1, -1).map(([x, y, z]) => [x + e * .010, y + .038, z]), .007, .004, 14); for (const i of [0, 8]) Q.add(matte, soft(.07, .066, .05, .5), pts[i][0], pts[i][1], pts[i][2]); }; pad(P, -1); pad(H2, 1);
  { const z = .60, y = .335, x = .772; F2.add('#1b1d21', soft(.020, .135, .30, .12), x + .004, y + .066, z); for (let i = 0; i < 4; i++) F2.box('#7d838d', .006, .010, .25, x - .008, y + .03 + i * .026, z); F2.box('#ffd22e', .022, .010, .29, x + .004, y + .131, z); }
  P.build(body); const step = F2.hang(body, V(.772, .335, .60), (v, o) => o.set(0, 0, -1.53 * v)), doors = H2.hang(body, V(.17, .775, .85), (v, o) => o.set(1.30 * v, -.55 * v, 0), [step]);

  body.add(decal(S, roundel(4), 'top', 0, -1.3, .25)); const num = new T.MeshStandardMaterial({ map: roundel(4), transparent: true, roughness: .5 }); for (const e of [1, -1]) { const o = new T.Mesh(new T.CircleGeometry(.125, 32), num); o.position.set(e * .009, .905, 1.62); o.rotation.y = e * PI / 2; body.add(o); }
  const plate = namePlate(.62, .188); plate.position.set(0, .70, 2.36); plate.rotation.x = -.3; body.add(plate);

  // Steering wheel: a flat-topped racing wheel with a screen and coloured buttons.
  const w = new T.Shape(); w.moveTo(-.13, .05); w.lineTo(.13, .05); w.quadraticCurveTo(.16, 0, .12, -.075); w.lineTo(-.12, -.075); w.quadraticCurveTo(-.16, 0, -.13, .05); const wheel = new T.Mesh(new T.ExtrudeGeometry(w, { depth: .02, bevelSize: .008, bevelThickness: .008, bevelSegments: 2 }), matte), dot = new Parts(); for (const [x, y] of [[-.09, .03], [.09, .03], [-.09, -.03], [.09, -.03]]) dot.add(yellow, new T.CylinderGeometry(.012, .012, .012, 10).rotateX(PI / 2), x, y, .032); dot.box(M.led, .09, .04, .004, 0, .015, .03); dot.build(wheel); wheel.position.set(0, .55, -.41); wheel.rotation.x = -.35; body.add(wheel);

  // Wheels: slick tyres with yellow bands and lettering, and black turbine covers with a yellow ring.
  const band = new T.MeshStandardMaterial({ transparent: true, roughness: .7, polygonOffset: true, polygonOffsetFactor: -2, map: picture(1024, 1024, x => { x.translate(512, 512); x.strokeStyle = '#ffd22e'; x.lineWidth = 22; for (const k of [0, 1]) { x.beginPath(); x.arc(0, 0, 430, k * PI - .72, k * PI + .72); x.stroke(); } x.fillStyle = '#ffd22e'; x.font = '800 78px "Baloo 2",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const k of [0, 1]) [...'GRAND PRIX'].forEach((c, i) => { x.save(); x.rotate(k * PI + (i - 4.5) * .145); x.fillText(c, 0, -428); x.restore(); }); }) });
  const wheels = []; [FRONT, REAR].forEach(({ z, x, r, w }, ax) => { for (const e of [-1, 1]) {
    const steer = new T.Group(), hub = new T.Group(), p = new Parts(), h = w / 2, R = r * .69, lathe = (m, q, n = 44) => p.add(m, new T.LatheGeometry(q.map(k => new T.Vector2(...k)), n).rotateZ(-PI / 2)); steer.position.set(e * x, r, z);
    const side = [[R, h * .84], [R * 1.02, h * .93], [r * .78, h * .985], [r * .86, h], [r * .93, h * .975], [r * .972, h * .91], [r * .994, h * .8], [r, h * .66], [r, h * .6], [r * .988, h * .585], [r * .988, h * .565], [r, h * .55]]; lathe(M.tyre, [...side.map(([a, b]) => [a, -b]), [r, 0], ...side.slice().reverse()]);
    const cover = (rr, A) => { const t = rr / R, k = ((A / (2 * PI) * 9 + t * .35) % 1 + 1) % 1, blade = ease((t - .24) / .12) * ease((.84 - t) / .1); return h * .8 + .018 * (1 - t * t) - .024 * blade * (k < .82 ? k / .82 : (1 - k) / .18); };
    const cp = (a, b) => { const rr = mix(.002, R * .99, a), A = b * 2 * PI; return V(e * cover(rr, A), rr * sin(A), rr * cos(A)); }; skin(p, gloss, cp, 11, 90, () => V(0, 0, 0), { mirror: false });
    const ring = (m, r0, r1) => skin(p, m, (a, b) => { const rr = mix(r0, r1, a) * R, A = b * 2 * PI; return V(e * (cover(rr, 0) + .003), rr * sin(A), rr * cos(A)); }, 2, 64, () => V(0, 0, 0), { mirror: false }); ring(yellow, .87, .94);
    p.add(steel, new T.TorusGeometry(R * 1.0, .007, 8, 56).rotateY(PI / 2), e * h * .85); p.add(ax ? steel : steel, new T.CylinderGeometry(.034, .04, .03, 6).rotateZ(PI / 2), e * (h * .8 + .022)); p.add(e < 0 ? M.red : yellow, new T.CylinderGeometry(.022, .022, .04, 18).rotateZ(PI / 2), e * (h * .8 + .024));
    p.add(matte, new T.CylinderGeometry(R, R, w * .7, 30, 1, true).rotateZ(PI / 2)); p.add(carbon, new T.CylinderGeometry(R * 1.01, R * 1.01, .02, 40).rotateZ(PI / 2), -e * h * .7); p.add(steel, new T.TorusGeometry(R * .99, .007, 5, 32).rotateY(PI / 2), -e * h * .84); p.add(steel, new T.TorusGeometry(R * .62, .006, 5, 28).rotateY(PI / 2), -e * h * .77); for (let i = 0; i < 10; i++) p.add(mesh, new T.BoxGeometry(.008, R * .22, .03).translate(0, R * .8, 0).rotateX(i * PI / 5), -e * h * .77); p.build(hub);
    const b = new T.Mesh(new T.RingGeometry(r * .74, r * .94, 56, 3), band); { const q = b.geometry.attributes.position, u = b.geometry.attributes.uv; for (let i = 0; i < q.count; i++) { const X = q.getX(i), Y = q.getY(i), k = Math.hypot(X, Y) / r; u.setXY(i, .5 + X / r / 2, .5 + Y / r / 2); q.setZ(i, h * (k < .86 ? mix(.985, 1, (k - .78) / .08) : mix(1, .975, (k - .86) / .07)) + .002); } b.geometry.computeVertexNormals(); } b.rotation.y = e * PI / 2; b.receiveShadow = true; hub.add(b);
    // The brake duct, and in front a small flick over the tyre. They steer but do not turn.
    const q = new Parts(); q.box(carbon, .05, .2, .16, -e * h * .98, .02, -.05); q.box(mesh, .04, .14, .01, -e * h * .98, .02, -.133); if (!ax) { const K = r + .03, A = a => mix(1.15, 2.05, a), wd = a => mix(.5, .38, abs(a * 2 - 1) ** 3); for (const n of [1, -1]) q.grid(carbon, (a, b) => { const k = K + .012 * (1 - b) ** 2 + n * .003; return { p: V(e * h * mix(-1.06, -1.06 + wd(a) * 1.3, b), k * sin(A(a)), -k * cos(A(a))), n: V(0, n * sin(A(a)), -n * cos(A(a))) }; }, 16, 4, { mirror: false }); for (const n of [1, -1]) q.grid(carbon, (a, b) => { const k = mix(K - .035 - .04 * sin(PI * a) ** .5, K + .015, b); return { p: V(-e * h * 1.06 + n * .003, k * sin(A(a)), -k * cos(A(a))), n: V(n, 0, 0) }; }, 16, 2, { mirror: false }); q.rod(carbon, [-e * h * 1.04, .12, -.02], [-e * h * 1.06, K - .04, 0], .008, 8); } else for (let i = 0; i < 4; i++) q.add(carbon, soft(.075, .005, .13, .3), -e * (h + .035), .02 + i * .06, .17 - i * .012, -.35 - i * .06); q.build(steer);
    steer.add(hub); g.add(steer); wheels.push({ steer, w: hub, front: !ax, r }); } });

  const C = crew(body, .58, [[0, -.12, -.1], [0, -.02, .6]], [GX, GY, GZ], .56);
  { // Gertie's strap, and an open-face helmet for Atlas.
    const s = new T.Mesh(new T.TorusGeometry(.252, .022, 8, 28), red); s.position.set(0, .27, 0); s.rotation.x = .5; C.pug.add(s);
    const h = new Parts(), R = .385, open = b => { const s = sin(b); return mix(.92, s > 0 ? .56 : 1.0, s * s); }, at = (t, b, l = 0) => { const r = R + l, p = V(r * sin(t) * cos(b), r * sin(t) * sin(b), -r * cos(t)); return V(p.x, max(-.24, p.y) + .02, p.z + .02); }, n = p => p.clone().sub(V(0, .02, .02)).normalize();
    h.grid(white, (a, b) => { const B = b * 2 * PI, p = at(mix(open(B), PI, a), B); return { p, n: n(p) }; }, 24, 48, { mirror: false });
    const bow = (m, x0, x1) => h.grid(m, (a, b) => { const A = mix(.6, PI - .1, a), x = mix(x0, x1, b), q = sqrt((R + .004) ** 2 - x * x), p = V(x, q * sin(A) + .02, -q * cos(A) + .02); return { p, n: n(p) }; }, 28, 3); bow(yellow, 0, .045); bow(paint, .06, .13);
    const lip = []; for (let i = 0; i < 36; i++) { const b = i / 36 * 2 * PI; lip.push(at(open(b), b, .002)); } h.add(gloss, new T.TubeGeometry(new T.CatmullRomCurve3(lip, true), 60, .018, 6)); h.build(C.driver.userData.head);
  }
  g.traverse(o => { if (o.isMesh && o.material === carbon) weave(o); });
  // How a friend gets in: see boarding.js.
  doors.finish(); const way = { stand: [1.2, .72, .9], time: 1.35, early: .65, balance: .7, first: 'R', hip: [[.24, 1.0, .66, .68, .9, -.15, 0], [.5, .62, .95, .66, .6, -.15, 0], [.76, .16, .80, .64, .15, -.05, -.05]], L: [[.24, .5, .50, .60, .72, .12, .6], [.74, 1]], R: [[0, .24, .85, .345, .55, .1, .9], [.5, .78, .20]], hand: [] };
  g.userData = { body, wheels, ...M, ...C, wheel, door: V(.34, .72, .6), doors, way, view: { r: 6.3, h: 2.1, y: .3, zoom: .67, py: .5 } }; return g;
}
