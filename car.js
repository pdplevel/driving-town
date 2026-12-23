// His supercar: a low, mid-engined one in metallic orange. Everything is smooth curves with crisp creases, and every opening is really cut out of the body.
import * as T from './lib/three.module.min.js';
import { Parts, V, clamp, mix, ease, picture, namePlate, flare, crew } from './loft.js';
import { Doors, outline, seenFrom, knife, walls, seal, join } from './boarding.js';
const { sin, cos, abs, min, max, PI, hypot, sqrt, exp, sign } = Math;

// ---- Tools for this car
// Adds texture coordinates (a tile size in metres) for the woven and meshed materials.
class Kit extends Parts {
  build(to, shift) {
    const from = to.children.length; super.build(to, shift);
    for (const o of to.children.slice(from)) { const s = o.material.userData.tile; if (!s) continue; const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i += 3) { const a = [0, 0, 0]; for (let k = 0; k < 3; k++) { a[0] += abs(n.getX(i + k)); a[1] += abs(n.getY(i + k)); a[2] += abs(n.getZ(i + k)); } const m = a.indexOf(max(...a)); for (let k = i; k < i + 3; k++) { uv[k * 2] = (m === 0 ? p.getZ(k) : p.getX(k)) / s; uv[k * 2 + 1] = (m === 1 ? p.getZ(k) : p.getY(k)) / s; } } o.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2)); }
    return to;
  }
}
// The smoothest curve through [z, value] knots (a natural cubic spline), so reflections flow.
function spline(k) {
  const n = k.length, m = Array(n).fill(0), c = [0], d = [0]; for (let i = 1; i < n - 1; i++) { const a = k[i][0] - k[i - 1][0], b = k[i + 1][0] - k[i][0], r = 6 * ((k[i + 1][1] - k[i][1]) / b - (k[i][1] - k[i - 1][1]) / a), w = 2 * (a + b) - a * c[i - 1]; c[i] = b / w; d[i] = (r - a * d[i - 1]) / w; } for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return z => { z = clamp(z, k[0][0], k[n - 1][0]); let i = 0; while (i < n - 2 && z > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], a = (k[i + 1][0] - z) / h, b = 1 - a; return a * k[i][1] + b * k[i + 1][1] + ((a ** 3 - a) * m[i] + (b ** 3 - b) * m[i + 1]) * h * h / 6; };
}
// A surface through lines that run from nose to tail. Each line: x knots, y knots, and how sharp the crease along it is (0 to 1).
// at(z, u) gives the point p, the normal n and the untouched point q. u counts the lines, from the sill (0) to the middle of the car.
function loft(lines, sweep, warp) {
  const L = lines.map(([x, y, c = 0]) => [spline(x), spline(y), typeof c === 'function' ? c : () => c]), N = L.length - 1, memo = new Map();
  const section = z => { let s = memo.get(z); if (s) return s; const p = L.map(l => [l[0](z), l[1](z)]), D = [], len = []; for (let i = 0; i < N; i++) { const d = [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]], l = hypot(...d) || 1e-6; D.push([d[0] / l, d[1] / l]); len.push(l); }
    const tan = p.map((_, i) => i === 0 ? D[0] : i === N ? [-1, 0] : [0, 1].map(k => (D[i - 1][k] * len[i] + D[i][k] * len[i - 1]) / (len[i] + len[i - 1]))); s = []; for (let i = 0; i < N; i++) { const a = L[i][2](z), b = i + 1 === N ? 0 : L[i + 1][2](z); s.push([p[i], p[i + 1], [0, 1].map(k => mix(tan[i][k], D[i][k], a) * len[i]), [0, 1].map(k => mix(tan[i + 1][k], D[i][k], b) * len[i])]); } memo.set(z, s); return s; };
  const pos = (z, u) => { u = clamp(u, 0, N); const k = min(N - 1, u | 0), t = u - k, [a, b, c, d] = section(z)[k], t2 = t * t, t3 = t2 * t, f = i => (2 * t3 - 3 * t2 + 1) * a[i] + (t3 - 2 * t2 + t) * c[i] + (3 * t2 - 2 * t3) * b[i] + (t3 - t2) * d[i], p = V(max(0, f(0)), f(1), z); if (warp) warp(p, u); p.z += sweep(z, p.x); return p; };
  const at = (z, u) => { const e = .003, du = pos(z, min(N, u + e * 2)).sub(pos(z, max(0, u - e * 2))), dz = pos(z + e, u).sub(pos(z - e, u)), n = du.cross(dz).normalize(), p = pos(z, u); if (u > N - .001) { p.x = 0; n.x = 0; n.normalize(); } return { p, n, q: p.clone(), z, u }; };
  // uAt finds the line position at a height on the side (low half) or at a distance from the middle (top half).
  const uAt = (z, y, hi = 4) => { let a = 0, b = hi; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; pos(z, m).y < y ? a = m : b = m; } return a; }, uTop = (z, x, lo = 4) => { let a = lo, b = N; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; pos(z, m).x > x ? a = m : b = m; } return a; };
  return { pos, at, N, uAt, uTop };
}
// Closes the nose or tail: a patch between the end section and the middle, pushed in and out by push(s, v). s runs from the middle to the corner, v upwards.
function endFace(S, z, end, K, push, sweep) {
  const p2 = u => { const p = S.pos(z, u); return [p.x, p.y]; }, [x0, y0] = p2(0), top = p2(S.N), cor = p2(K);
  const pos = (s, v) => { const R = p2(v * K), U = p2(S.N - (S.N - K) * s), f = i => { const l = i ? mix(y0, top[1], v) : 0, b = i ? y0 : s * x0; return (1 - s) * l + s * R[i] + (1 - v) * b + v * U[i] - ((1 - s) * (1 - v) * (i ? y0 : 0) + s * (1 - v) * (i ? y0 : x0) + (1 - s) * v * (i ? top[1] : 0) + s * v * cor[i]); }, x = max(0, f(0)); return V(x, f(1), z + sweep(z, x) + end * push(s, v) * (1 - s ** 8)); };
  const at = (s, v) => { const e = .003, a = pos(min(1, s + e), v).sub(pos(max(0, s - e), v)), b = pos(s, min(1, v + e)).sub(pos(s, max(0, v - e))), n = a.cross(b).normalize(), p = pos(s, v); if (n.z * end < 0) n.negate(); if (s < .001) { p.x = 0; n.x = 0; n.normalize(); } return { p, n, q: p.clone(), z: s, u: v }; };
  const find = (x, y) => { let s = x / x0, v = (y - y0) / (top[1] - y0); for (let i = 0; i < 12; i++) { const p = pos(s, v), a = pos(s + .01, v), b = pos(s, v + .01), A = (a.x - p.x) / .01, B = (b.x - p.x) / .01, C = (a.y - p.y) / .01, D = (b.y - p.y) / .01, k = A * D - B * C || 1; s = clamp(s + (D * (x - p.x) - B * (y - p.y)) / k, 0, 1); v = clamp(v + (A * (y - p.y) - C * (x - p.x)) / k, 0, 1); } return [s, v]; };
  return { pos, at, find };
}
const sink = (at, d) => (z, u) => { const o = at(z, u); o.p.addScaledVector(o.n, -d); return o; };
const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)); // Even steps.
const lanes = (a, b, m) => { const r = [a]; for (let k = a; k < b; k++) { const e = min(.07, .5 / m); for (let i = 0; i <= m; i++) r.push(k + mix(e, 1 - e, i / m)); r.push(k + 1); } return r; }; // Close together at the creases.
// Distance to the edge of a rounded shape, positive inside.
const poly = (pts, r = 0) => (x, y) => { let d = 1e9, s = -1; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1); d = min(d, hypot(wx - ex * t, wy - ey * t)); if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) s = -s; } return s * d + r; };
const sideOn = (pts, r) => { const f = poly(pts, r); return o => f(o.q.z, o.q.y); }, above = (pts, r) => { const f = poly(pts, r); return o => f(o.q.x, o.q.z); }, ahead = (pts, r) => { const f = poly(pts, r); return o => f(o.q.x, o.q.y); };
const both = (...f) => o => min(...f.map(g => g(o))), any = (...f) => o => max(...f.map(g => g(o))), not = f => o => -f(o), grow = (f, d) => o => f(o) + d;
// Lays a material on a surface where g > 0, on both sides of the car. Edges that g cuts are rounded by r and get a wall of depth d.
function skin(P, mat, at, zs, us, g, { r = 0, d = 0, wall = mat, mirror = true } = {}) {
  const ev = (z, u) => { const o = at(z, u); o.g = g ? g(o) : 1; return o; }, m1 = v => V(-v.x, v.y, v.z);
  const tri = (m, a, b, c, na = a.n, nb = b.n, nc = c.n) => { const n = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)); if (n.lengthSq() < 1e-16) return; if (n.dot(V().addVectors(na, nb).add(nc)) < 0) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; } P.tri(m, a.p, b.p, c.p, na, nb, nc); if (mirror) P.tri(m, m1(a.p), m1(c.p), m1(b.p), m1(na), m1(nc), m1(nb)); };
  const cross = (a, b) => { let [i, o] = a.g > 0 ? [a, b] : [b, a], q = i; for (let k = 0; k < 8; k++) { q = ev((i.z + o.z) / 2, (i.u + o.u) / 2); q.g > 0 ? i = q : o = q; } return q; };
  const out = o => { const e = .004, a = ev(o.z + e, o.u), b = ev(o.z, o.u + e), A = a.p.clone().sub(o.p), B = b.p.clone().sub(o.p), aa = A.dot(A), ab = A.dot(B), bb = B.dot(B), k = aa * bb - ab * ab || 1e-12, x = a.g - o.g, y = b.g - o.g; return A.multiplyScalar(-(x * bb - y * ab) / k).addScaledVector(B, -(y * aa - x * ab) / k).normalize(); };
  const rim = (a, b) => { const ring = o => { const t = out(o), l = []; for (const w of r ? [0, PI / 2] : [PI / 2]) l.push({ p: o.p.clone().addScaledVector(t, r * sin(w)).addScaledVector(o.n, -r * (1 - cos(w))), n: o.n.clone().multiplyScalar(cos(w)).addScaledVector(t, sin(w)) }); l.push({ p: l.at(-1).p.clone().addScaledVector(o.n, -d), n: l.at(-1).n }); return l; }, A = ring(a), B = ring(b); for (let i = 0; i + 1 < A.length; i++) { const m = i === A.length - 2 ? wall : mat; if (i === A.length - 2 && !d) break; tri(m, A[i], B[i], B[i + 1]); tri(m, A[i], B[i + 1], A[i + 1]); } };
  const clip = (...k) => { const up = k.filter(o => o.g > 0).length, w = k.length; if (!up) return; if (w === 4 && up === 2 && k[0].g > 0 === k[2].g > 0) { clip(k[0], k[1], k[2]); clip(k[0], k[2], k[3]); return; } const l = [], x = []; k.forEach((o, i) => { const nx = k[(i + 1) % w]; if (o.g > 0) l.push(o); if (o.g > 0 !== nx.g > 0) { const c = cross(o, nx); l.push(c); x.push(c); } }); for (let i = 1; i + 1 < l.length; i++) tri(mat, l[0], l[i], l[i + 1]); if ((r || d) && x.length) rim(...x); };
  const cell = (a, b, c, e, deep) => { const lo = min(a.g, b.g, c.g, e.g), hi = max(a.g, b.g, c.g, e.g), size = a.p.distanceTo(c.p); if (lo > size || !g) { tri(mat, a, b, c); tri(mat, a, c, e); return; } if (hi < -size) return;
    if (deep) { const m = ev((a.z + c.z) / 2, (a.u + c.u) / 2); if (abs(m.g - (a.g + b.g + c.g + e.g) / 4) > .0012 && min(lo, m.g) < 0 && max(hi, m.g) > 0) { const K = 3, G = []; for (let i = 0; i <= K; i++) { G.push([]); for (let j = 0; j <= K; j++) G[i].push(ev(mix(a.z, c.z, i / K), mix(a.u, c.u, j / K))); } for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) cell(G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1], false); return; } } clip(a, b, c, e); };
  const G = zs.map(z => us.map(u => ev(z, u))); for (let i = 0; i + 1 < zs.length; i++) for (let j = 0; j + 1 < us.length; j++) cell(G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1], true);
}
// A strip that lies on a surface along a path of [z, u] points. h > 0 makes it a rounded bar, for light tubes and trim.
function ribbon(P, mat, at, path, w = .005, { lift = .002, h = 0, n = 40, mirror = true, bend = .5 } = {}) {
  const c = new T.CatmullRomCurve3(path.map(([z, u]) => V(z, u, 0)), false, 'catmullrom', bend), pt = i => { const t = c.getPoint(clamp(i / n, 0, 1)); return at(t.x, t.y); }, R = []; for (let i = 0; i <= n; i++) { const o = pt(i), t = pt(i + .5).p.sub(pt(i - .5).p).normalize(); R.push({ o, s: t.cross(o.n).normalize() }); }
  P.grid(mat, (a, b) => { const { o, s } = R[Math.round(a * n)], w2 = b * PI; return h ? { p: o.p.clone().addScaledVector(s, cos(w2) * w / 2).addScaledVector(o.n, lift + sin(w2) * h), n: s.clone().multiplyScalar(cos(w2)).addScaledVector(o.n, sin(w2) + .05).normalize() } : { p: o.p.clone().addScaledVector(s, (b - .5) * w).addScaledVector(o.n, lift), n: o.n }; }, n, h ? 5 : 1, { mirror });
}
// A flat shape with rounded edges and a thickness, as geometry in its own xy plane.
const slab = (pts, t, b = .004, seg = 2) => { const s = new T.Shape(pts.map(p => new T.Vector2(...p))); return new T.ExtrudeGeometry(s, { depth: max(.0005, t - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: seg, curveSegments: 8 }).translate(0, 0, b - t / 2); };
const upright = (pts, t, b) => slab(pts.map(([z, y]) => [-z, y]), t, b).rotateY(PI / 2); // The same, standing along the car: points are [z, y].

// ---- The shape of the car
const Z0 = -2.40, Z1 = 2.28, FZ = -1.36, RZ = 1.30, FR = .357, RR = .374, GAP = .045, HINGE = V(0, 1.055, 1.0);
const noseSweep = (z, x) => z < -1.72 ? .44 * ease((-1.72 - z) / .68) * x * x : z > 1.76 ? -.17 * ease((z - 1.76) / .52) * x * x : 0;
const bump = (v, a, b, c, d) => ease((v - a) / (b - a)) * (1 - ease((v - c) / (d - c)));
const bodyWarp = (p, u) => {
  if (u < 4) { for (const [z, r] of [[FZ, FR], [RZ, RR]]) { const d = hypot(p.z - z, p.y - r) - r - GAP; if (d < .2) p.x += .014 * exp(-(((d - .004) / .05) ** 2)) * (1 - ease((u - 3) / .8)); } // Flared lips around the wheels.
    const c = mix(.50, .565, clamp((p.z + .6) / 1.2, 0, 1)); p.x -= .062 * ease((p.z + .72) / 1.25) * (1 - ease((p.z - .62) / .2)) * bump(p.y, c - .2, c - .02, c + .035, c + .095); } // The door is scooped out towards the side intake.
  if (u > 3.4) p.y += .026 * ease((p.z - 2.06) / .22) * ease((u - 3.4) / .8); // The tail flicks up.
};
const bodyLines = [
  [[[-2.4, .80], [-1.9, .90], [-1.36, .935], [-.3, .905], [.5, .92], [1.3, .955], [1.9, .92], [2.28, .84]], [[-2.4, .15], [-1.4, .14], [1.2, .14], [1.8, .20], [2.28, .345]]],
  [[[-2.4, .83], [-1.9, .935], [-1.36, .965], [-.3, .94], [.5, .957], [1.3, 1.0], [1.9, .965], [2.28, .89]], [[-2.4, .22], [-1.36, .27], [0, .25], [1.3, .28], [2.28, .43]], .5],
  [[[-2.4, .825], [-1.9, .94], [-1.36, .972], [-.3, .925], [.5, .945], [1.3, 1.012], [1.9, .975], [2.28, .92]], [[-2.4, .31], [-1.36, .50], [-.2, .47], [1.3, .55], [2.28, .55]]],
  [[[-2.4, .795], [-1.9, .925], [-1.36, .965], [-.4, .925], [.3, .93], [1.3, 1.008], [1.9, .975], [2.28, .915]], [[-2.4, .41], [-1.9, .585], [-1.36, .70], [-.3, .665], [.4, .685], [1.3, .785], [2.28, .73]], z => .25 + .5 * bump(z, -1.3, -.7, .7, 1.2)],
  [[[-2.4, .70], [-1.9, .775], [-1.36, .80], [-.4, .785], [.4, .80], [1.3, .845], [1.9, .825], [2.28, .78]], [[-2.4, .50], [-1.9, .72], [-1.36, .84], [-.7, .80], [0, .775], [.6, .81], [1.25, .90], [1.8, .885], [2.28, .84]], z => .2 + .6 * (1 - ease((z + 2.2) / .7)) + .5 * ease((z - 1.7) / .4)],
  [[[-2.4, .50], [-1.9, .585], [-1.36, .62], [-.6, .66], [.4, .67], [1.3, .66], [2.28, .60]], [[-2.4, .545], [-1.9, .685], [-1.36, .776], [-.8, .785], [0, .755], [.6, .77], [1.3, .845], [1.8, .85], [2.28, .815]], .5],
  [[[-2.4, .25], [-1.36, .31], [.4, .33], [2.28, .30]], [[-2.4, .565], [-1.9, .69], [-1.36, .774], [-.9, .80], [0, .77], [1.3, .84], [1.9, .845], [2.28, .815]]],
  [[[-2.4, 0], [2.28, 0]], [[-2.4, .57], [-1.9, .695], [-1.36, .78], [-.9, .806], [0, .775], [1.3, .845], [1.9, .85], [2.28, .82]]]
];
// The cabin: 0 foot, 1 window sill, 2 middle of the window, 3 roof rail, 4 roof, 5 middle.
const roofSweep = (z, x) => .5 * x * x * (1 - ease((z + 1.05) / 1.05));
const roofLines = [
  [[[-1.05, .66], [-.6, .735], [0, .75], [.7, .745], [1.3, .70], [2.0, .62]], [[-1.05, .66], [-.5, .735], [.5, .735], [1.3, .80], [2.0, .80]]],
  [[[-1.05, .655], [-.6, .728], [0, .743], [.7, .738], [1.3, .695], [2.0, .615]], [[-1.05, .68], [-.5, .79], [.5, .795], [1.3, .85], [2.0, .81]]],
  [[[-1.05, .64], [-.6, .69], [0, .688], [.7, .675], [1.3, .65], [2.0, .59]], [[-1.05, .70], [-.5, .865], [0, .945], [.6, .945], [1.3, .91], [2.0, .82]]],
  [[[-1.05, .61], [-.5, .585], [0, .555], [.7, .54], [1.3, .54], [2.0, .53]], [[-1.05, .72], [-.6, .925], [-.22, 1.058], [.08, 1.098], [.6, 1.07], [1.3, .945], [2.0, .83]], .55],
  [[[-1.05, .31], [-.5, .30], [.7, .28], [2.0, .27]], [[-1.05, .738], [-.6, .972], [-.22, 1.113], [.08, 1.156], [.6, 1.123], [1.3, .988], [2.0, .845]]],
  [[[-1.05, 0], [2.0, 0]], [[-1.05, .745], [-.6, .985], [-.22, 1.128], [.08, 1.17], [.6, 1.137], [1.3, 1.0], [2.0, .85]]]
];
const S = loft(bodyLines, noseSweep, bodyWarp), C = loft(roofLines, roofSweep);
// The nose has a sharp crease high up and a lip bar low down. The tail is nearly flat.
const nosePush = spline([[0, -.01], [.1, .035], [.2, .045], [.3, .01], [.6, .0], [.8, .008], [1, 0]]), F = endFace(S, Z0, -1, 4, (s, v) => nosePush(v) * mix(1, .6, s) + .042 * max(0, 1 - abs(v - .8) / .2) ** 1.3, noseSweep), R = endFace(S, Z1, 1, 4, (s, v) => .05 * sin(PI * v), noseSweep);

// ---- Wheels: ten pairs of slim spokes, a red centre nut, drilled discs and red calipers.
function makeWheel(M, r, w, x) { // Built for the right side, outer face towards +x.
  const P = new Kit(), h = w / 2, rim = r * .79, L = (mat, pts, n = 48, a0 = 0, a1 = 2 * PI) => { const g = new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n, a0, a1); g.rotateZ(-PI / 2); P.add(mat, g); };
  // Tyre: bulging sidewall, rounded shoulder, four grooves.
  const tread = []; for (const s of [-1, -.42, 0, .42, 1]) { const y = s * h * .84; if (abs(s) < 1) for (const [a, b] of [[-.007, 0], [-.005, -.009], [.005, -.009], [.007, 0]]) tread.push([r + b, y + a]); else tread.push([r - .001, y]); }
  L(M.tyre, [[rim * .97, -h * .86], [rim + .012, -h * .93], [mix(rim, r, .45), -h * 1.0], [mix(rim, r, .75), -h * .975], [r - .012, -h * .91], ...tread, [r - .012, h * .91], [r - .02, h * .945], [r - .024, h * .945], [mix(rim, r, .62), h * .995], [mix(rim, r, .4), h * 1.0], [rim + .014, h * .95], [rim + .006, h * .9], [rim * .97, h * .86]]);
  // Rim: bright rolled lip and a dark barrel behind it.
  L(M.silver, [[rim + .004, h * .84], [rim + .008, h * .93], [rim + .002, h * .965], [rim - .008, h * .955], [rim - .014, h * .88], [rim - .017, h * .7]]); L(M.dark, [[rim - .017, h * .7], [rim - .035, h * .45], [rim - .04, -h * .4], [rim - .01, -h * .86], [rim + .01, -h * .9]]); L(M.dark, [[rim, -h * .5], [.02, -h * .5]], 40);
  // Brake disc with holes and a bell.
  const dr = rim * .80, dx = h * .10; L(M.steel, [[dr * .56, dx - .014], [dr, dx - .014], [dr, dx - .003], [dr * .995, dx + .008], [dr * .56, dx + .008]], 48); L(M.dark, [[dr * .56, dx + .008], [dr * .52, dx + .03], [.03, dx + .034]], 32);
  for (let i = 0; i < 24; i++) for (let k = 0; k < 3; k++) { const a = (i + k / 3) / 24 * 2 * PI, q = dr * (.66 + k * .12); P.add(M.dark, new T.CircleGeometry(.0052, 5).rotateY(PI / 2), dx + .0088, cos(a) * q, sin(a) * q); }
  // Spokes: a bevelled bar that dips towards the hub. a0 and a1 are its angles at the hub and the rim.
  const T0 = (mat, a, b, c) => { const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); P.tri(mat, a, b, c, n, n, n); };
  const bar = (a0, a1) => { const N = 8, st = []; for (let i = 0; i <= N; i++) { const t = i / N, q = mix(r * .13, rim - .012, t), a = mix(a0, a1, t ** 1.25), fx = h * mix(.52, .93, t ** 1.7) + .012 * sin(PI * t), wd = mix(.0135, .0095, t) + .006 * max(0, t - .86) / .14, dp = mix(.05, .03, t), y = V(0, cos(a), sin(a)), s = V(0, -sin(a), cos(a)), at = (o, k) => y.clone().multiplyScalar(q).addScaledVector(s, k).setX(fx - o); st.push([at(dp, -wd * 1.15), at(.006, -wd), at(0, -wd * .55), at(0, wd * .55), at(.006, wd), at(dp, wd * 1.15)]); } for (let i = 0; i < N; i++) for (let j = 0; j < 5; j++) { const A = st[i][j], B = st[i][j + 1], C1 = st[i + 1][j + 1], D = st[i + 1][j], m = j === 0 || j === 4 ? M.steel : M.silver; T0(m, A, C1, B); T0(m, A, D, C1); } };
  for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; bar(a - .11, a - .125); bar(a + .11, a + .125); }
  // Hub and centre nut.
  L(M.silver, [[r * .205, h * .40], [r * .2, h * .545], [r * .185, h * .575], [r * .135, h * .585], [r * .125, h * .56]], 40); L(M.dark, [[r * .13, h * .565], [.01, h * .565]], 30); L(M.red, [[r * .118, h * .55], [r * .118, h * .66], [r * .108, h * .685]], 30); L(M.red, [[r * .108, h * .685], [r * .08, h * .69], [r * .078, h * .80], [r * .068, h * .82], [r * .045, h * .82]], 6); L(M.dark, [[r * .046, h * .82], [r * .04, h * .7], [.002, h * .7]], 16);
  for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * 2 * PI; P.add(M.steel, new T.CylinderGeometry(.007, .007, .014, 6).rotateZ(PI / 2), h * .575, cos(a) * r * .162, sin(a) * r * .162); }
  return P.build(new T.Group());
}
function makeCaliper(M, r, w, mid) { // It stands still behind the spokes. mid is its angle.
  const Q = new Kit(), dr = r * .79 * .80, dx = w * .05, part = (a, b, x0, x1, half) => Q.add(M.red, new T.LatheGeometry([[a, x0], [b - .012, x0], [b, x0 + .012], [b, x1 - .012], [b - .012, x1], [a + .01, x1], [a, x1 - .01], [a, x0]].map(p => new T.Vector2(...p)), 12, mid - half, half * 2).rotateZ(-PI / 2));
  part(dr * .66, dr * 1.1, dx - .045, dx + .042, .5); part(dr * .74, dr * 1.14, dx - .04, dx + .034, .56); return Q.build(new T.Group());
}

// ---- The car
export function makeCar(look) {
  const g = new T.Group(), body = new T.Group(), top = new T.Group(); g.add(body); top.position.copy(HINGE); body.add(top);
  const std = o => new T.MeshStandardMaterial(o), phys = o => new T.MeshPhysicalMaterial(o), two = T.DoubleSide;
  const woven = picture(64, 64, x => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const on = (i + j) % 4 < 2, l = x.createLinearGradient(i * 16, j * 16, i * 16 + (on ? 16 : 0), j * 16 + (on ? 0 : 16)); l.addColorStop(0, on ? '#1b1c20' : '#0b0c0e'); l.addColorStop(.5, on ? '#2c2e34' : '#15161a'); l.addColorStop(1, on ? '#1b1c20' : '#0b0c0e'); x.fillStyle = l; x.fillRect(i * 16, j * 16, 16, 16); } }), comb = picture(96, 166, x => { x.fillStyle = '#3a3d44'; x.fillRect(0, 0, 96, 166); for (const [a, b] of [[48, 41.5], [0, 124.5], [96, 124.5], [0, -41.5], [96, -41.5], [48, 207.5]]) { x.fillStyle = '#020203'; x.beginPath(); for (let i = 0; i < 6; i++) x.lineTo(a + 46 * sin(i * PI / 3), b + 46 * cos(i * PI / 3)); x.fill(); } });
  for (const t of [woven, comb]) t.wrapS = t.wrapT = T.RepeatWrapping; comb.repeat.set(1, .578);
  const M = {
    paint: phys({ color: look.paint, roughness: .32, metalness: .62, clearcoat: .7, clearcoatRoughness: .04, specularIntensity: .5 }), tyre: std({ color: look.tyre, roughness: .82 }),
    gloss: phys({ color: '#060709', roughness: .28, clearcoat: .8, clearcoatRoughness: .05, envMapIntensity: .7 }), satin: std({ color: '#131417', roughness: .55, side: two }), carbon: phys({ map: woven, color: '#9a9ca2', roughness: .5, clearcoat: .45, clearcoatRoughness: .1, envMapIntensity: .7 }), mesh: std({ map: comb, roughness: .5, metalness: .4, side: two }), dark: std({ color: '#0a0b0d', roughness: .8, side: two }),
    inside: std({ color: '#1d1e23', roughness: .9, side: two }), hide: std({ color: '#2a2c33', roughness: .62 }), silver: std({ color: '#dfe3ea', roughness: .2, metalness: .9 }), steel: std({ color: '#8b919c', roughness: .34, metalness: .85 }), red: std({ color: '#d3202c', roughness: .32, side: two }),
    glass: phys({ color: '#07090d', roughness: .03, clearcoat: 1, clearcoatRoughness: .02, transparent: true, opacity: .5, depthWrite: false, side: two }), clear: phys({ color: '#dcebf5', roughness: .03, clearcoat: 1, transparent: true, opacity: .13, depthWrite: false }),
    led: new T.MeshBasicMaterial({ color: '#f2f7ff', toneMapped: false }), tail: std({ color: '#c4170f', emissive: '#ff1a0a', emissiveIntensity: .25, roughness: .3 }), rev: std({ color: '#dfe3e8', emissive: '#fff', emissiveIntensity: 0, roughness: .3 })
  }, blink = [0, 1].map(() => std({ color: '#c8781a', emissive: '#ff9500', emissiveIntensity: 0, roughness: .3 }));
  M.carbon.userData.tile = .045; M.mesh.userData.tile = .034;
  const A = new Kit(), B = new Kit();

  // ---- Openings, as shapes seen from the side [z, y], from above [x, z], from in front [x, y] or on the surface itself.
  const wheelHole = o => max(FR + GAP - hypot(o.q.z - FZ, o.q.y - FR), RR + GAP - hypot(o.q.z - RZ, o.q.y - RR));
  const cockpit = above([[-1, -.93], [.30, -.89], [.52, -.79], [.66, -.62], [.685, -.4], [.69, .4], [.67, 1.02], [-1, 1.02]]), engine = above([[-1, 1.06], [.475, 1.06], [.475, 1.86], [-1, 1.86]]);
  const hood = above([[-1, -2.325], [.13, -2.315], [.235, -2.0], [.385, -1.45], [.53, -1.02], [.60, -.72], [.60, -.4], [-1, -.4]]), duct = above([[.07, -1.80], [.22, -1.83], [.315, -1.52], [.07, -1.47]], .012);
  const intake = sideOn([[.40, .725], [.67, .725], [.845, .47], [.815, .345], [.69, .345], [.665, .47]], .008);
  const lamp = o => lampShape(o.z, o.u * .17), lampShape = poly([[-2.375, .85], [-2.375, .715], [-2.2, .69], [-1.80, .715], [-1.62, .745], [-1.80, .772], [-2.12, .83]], .004);
  const slots = both(above([[.66, -1.56], [.80, -1.56], [.80, -1.2], [.66, -1.2]], .01), o => o.u - 3.2);

  const slit = both(sideOn([[-2.02, .27], [-1.975, .27], [-1.925, .455], [-1.965, .47]], .004), o => 3.4 - o.u);

  // ---- Painted shell.
  const Zs = span(Z0, Z1, 146), cut = any(both(wheelHole, o => 3.6 - o.u), both(any(cockpit, hood, engine), o => o.u - 4), both(intake, o => 4 - o.u), both(lamp, o => o.u - 3), slots, slit);
  skin(A, M.paint, S.at, Zs, lanes(0, 7, 4), not(cut), { r: .005, d: .05, wall: M.dark });
  // Black bonnet with two deep air ducts.
  skin(A, M.gloss, S.at, span(-2.37, -.6, 44), lanes(4, 7, 4), both(grow(hood, -.012), not(cockpit), not(duct)), { r: .004, d: .03, wall: M.dark });
  skin(A, M.dark, sink(S.at, .02), span(-2.38, -.6, 12), lanes(4, 7, 1), both(grow(hood, .02), not(grow(duct, .02))));
  skin(A, M.mesh, sink(S.at, .07), span(-1.9, -1.4, 10), lanes(5, 7, 5), grow(duct, .03));
  for (let i = 0; i < 4; i++) { const z = -1.76 + i * .075, o = S.at(z, 6.2); for (const e of [-1, 1]) A.box(M.carbon, .22 + i * .012, .005, .05, e * (.165 + i * .008), o.p.y - .018, z, .75); }
  skin(A, M.dark, sink(S.at, .04), span(-2.25, -1.75, 8), lanes(0, 4, 3), grow(slit, .03));
  // Slotted vents over the front wheels.
  skin(A, M.dark, sink(S.at, .04), span(-1.62, -1.14, 14), lanes(3, 5, 6), grow(slots, .02)); for (let i = 0; i < 6; i++) { const z = -1.525 + i * .058, a = S.at(z, S.uTop(z, .815, 3)), b = S.at(z, S.uTop(z, .645, 3)); for (const e of [-1, 1]) A.add(M.gloss, new T.BoxGeometry(.155, .005, .04), e * (a.p.x + b.p.x) / 2, (a.p.y + b.p.y) / 2 - .017, z, .5, 0, e * -Math.atan2(b.p.y - a.p.y, a.p.x - b.p.x)); }

  // ---- Cabin. Dark glass runs from the bonnet over the roof between painted rails. The part in front of the hinge opens.
  const strip = (z, u) => [z, u * .13], onSkin = (pts, r = 0) => { const f = poly(pts.map(p => strip(...p)), r); return o => f(...strip(o.z, o.u)); };
  const door = onSkin([[-.84, 1.05], [-.70, 2.5], [.43, 2.66], [.55, 1.05]], .004), quarter = onSkin([[.50, 2.62], [.62, 1.05], [.90, 1.05], [.85, 2.1], [.70, 2.6]], .004), frame = onSkin([[-.98, .8], [-.76, 2.68], [.74, 2.78], [.93, 2.3], [.96, .8]], .002);
  const dome = o => min((o.u - 3.24) * .3, .935 - o.z), panes = both(grow(dome, -.014), o => o.z + 1.0, any(o => -.235 - o.z, o => o.z + .195)), Zc = span(-1.05, .994, 60), Uc = lanes(0, 5, 4);
  skin(B, M.paint, C.at, Zc, Uc, both(not(any(frame, dome)), o => .994 - o.z), { d: .014, wall: M.dark });
  skin(B, M.inside, sink(C.at, .022), span(-1.0, .985, 20), lanes(0, 5, 1), not(any(door, quarter, panes)));
  skin(B, M.gloss, C.at, Zc, Uc, both(any(frame, dome), not(any(door, quarter, panes))));
  skin(B, M.glass, sink(C.at, .004), Zc, Uc, any(door, quarter, panes));
  B.add(M.satin, slab([[-.07, -.017], [.07, -.017], [.078, .017], [-.078, .017]], .025, .008), 0, 1.062, -.33); B.add(M.silver, slab([[-.066, -.014], [.066, -.014], [.073, .014], [-.073, .014]], .004, .001), 0, 1.062, -.316); B.rod(M.satin, [0, 1.07, -.335], [0, 1.10, -.34], .008);
  ribbon(B, M.satin, C.at, [[-.90, 4.98], [-.915, 4.4], [-.90, 3.7]], .010, { lift: .003, h: .010, n: 20, mirror: false });
  // Behind the hinge: painted buttresses, and black louvres over the engine.
  const bay = o => min((o.u - 3.2) * .28, o.z - 1.045, 1.84 - o.z), Zd = span(1.004, 2.0, 38);
  skin(A, M.paint, C.at, Zd, Uc, both(not(bay), o => o.z - 1.004), { r: .004, d: .035, wall: M.gloss });
  for (let i = 0; i < 6; i++) { const z = 1.105 + i * .13, slat = (dy, k) => (a, b) => { const o = C.at(z, mix(3.24, 5, a)); o.p.y += .004 + b * .012 - dy; o.p.z += (b - .5) * .084; return { p: o.p, n: V(o.n.x * .6 * k, .95 * k, -.12 * k).normalize() }; }; A.grid(M.gloss, slat(0, 1), 12, 1); A.grid(M.gloss, slat(.012, -1), 12, 1); for (const b of [0, 1]) A.grid(b ? M.carbon : M.gloss, (a, t) => { const o = slat(.012 * t, 1)(a, b); o.n = V(0, .25, b ? 1 : -1).normalize(); return o; }, 12, 1); }
  for (const e of [-1, 1]) { A.add(M.red, slab([[-.33, -.07], [.33, -.07], [.33, .05], [.29, .07], [-.29, .07], [-.33, .05]], .15, .012).rotateY(PI / 2), e * .21, .70, 1.45, 0, 0, e * -.35); for (let i = 0; i < 4; i++) A.tube(M.silver, [[e * .17, .74, 1.2 + i * .16], [e * .10, .81, 1.2 + i * .16], [e * .02, .80, 1.2 + i * .16]], .022, 8); }
  A.box(M.satin, .1, .07, .66, 0, .79, 1.44); A.box(M.dark, .92, .02, .86, 0, .55, 1.45); for (const e of [-1, 1]) A.box(M.dark, .02, .34, .86, e * .47, .68, 1.45); A.box(M.dark, .94, .34, .02, 0, .68, 1.88);

  // ---- Nose: mesh intakes with a painted bar under them, then a black splitter with upright fins.
  const scoop = ahead([[.335, .248], [.775, .236], [.797, .40], [.735, .482], [.40, .452]], .006), mouth = ahead([[-1, .252], [.292, .252], [.335, .385], [-1, .395]], .006), chin = o => .192 - o.q.y, Fs = span(0, 1, 40), Fv = span(0, 1, 25);
  skin(A, M.paint, F.at, Fs, Fv, not(any(scoop, mouth, chin)), { r: .006, d: .07, wall: M.dark });
  skin(A, M.mesh, sink(F.at, .055), span(0, 1, 20), span(0, 1, 13), any(grow(scoop, .02), grow(mouth, .02))); skin(A, M.dark, sink(F.at, .075), span(0, 1, 10), span(0, 1, 8));
  const on = (f, pts) => pts.map(p => f.find(...p)); for (const [y, a, b] of [[.30, .36, .775], [.35, .375, .78], [.40, .395, .78]]) ribbon(A, M.gloss, sink(F.at, .035), on(F, [[a, y], [(a + b) / 2, y], [b, y]]), .016, { h: .012, n: 14 });
  { const edge = (x, k) => Z0 + .44 * x * x - k, p = [], n = 16; for (let i = -n; i <= n; i++) { const x = i / n * .97; p.push([x, -edge(x, .055 + .03 * ease((abs(x) - .3) / .2) * (1 - ease((abs(x) - .8) / .1)))]); } p.push([.97, 1.80], [-.97, 1.80]); A.add(M.carbon, slab(p, .018, .004).rotateX(-PI / 2), 0, .124, 0);
    for (const e of [-1, 1]) { for (const x of [.13, .34, .56, .78]) { const z = edge(x, .03); A.add(M.gloss, upright([[0, .13], [.17, .13], [.17, .215], [.07, .215]], .010, .003), e * x, 0, z, 0, e * x * .5, 0); } A.add(M.carbon, upright([[-2.06, .115], [-1.80, .115], [-1.80, .34], [-1.88, .31], [-2.0, .19]], .012, .004), e * .965, 0, 0, 0, 0, 0); } }
  // Headlights: a dark well with two chrome lamps and two light strokes, under a clear cover.
  skin(A, M.dark, sink(S.at, .06), span(-2.4, -1.6, 14), lanes(3, 6, 2), grow(lamp, .02)); skin(A, M.clear, sink(S.at, .002), span(-2.4, -1.6, 30), lanes(3, 6, 5), grow(lamp, -.001));
  const well = sink(S.at, .022); ribbon(A, M.led, well, [[-2.34, 4.87], [-2.12, 4.75], [-1.88, 4.50], [-1.70, 4.38]], .014, { h: .008 }); ribbon(A, M.led, well, [[-2.34, 4.30], [-2.2, 4.17], [-2.05, 4.19], [-1.92, 4.25]], .014, { h: .008 });
  for (const [z, u, k] of [[-2.28, 4.56, .95], [-2.13, 4.46, .8]]) for (const e of [-1, 1]) { const o = S.at(z, u), p = o.p.addScaledVector(o.n, -.035); const lathe = (m, pts) => A.add(m, new T.LatheGeometry(pts.map(q => new T.Vector2(q[0] * k, q[1] * k)), 28).rotateX(-1.2), p.x * e, p.y, p.z, 0, e * -.25, 0); lathe(M.gloss, [[.043, .012], [.043, .030], [.040, .034], [.036, .032]]); lathe(M.silver, [[.036, .032], [.033, .028], [.027, .006], [.014, -.012], [.001, -.016]]); lathe(M.led, [[.0135, -.002], [.0125, .006], [.008, .011], [.001, .013]]); }
  for (const [i, e] of [[0, -1], [1, 1]]) { const Q = (z, u) => { const o = well(z, u); o.p.x *= e; o.n.x *= e; return o; }; ribbon(A, blink[i], Q, [[-2.0, 4.33], [-1.9, 4.34], [-1.8, 4.37]], .016, { h: .006, mirror: false }); const s = flare(.5), o = S.at(-2.30, 4.56).p; s.position.set(o.x * e, o.y - .005, o.z - .06); body.add(s); }

  // ---- Sides: intake with a blade, black sills, door lines, mirrors.
  skin(A, M.mesh, sink(S.at, .11), span(.3, .95, 16), lanes(0, 4, 5), grow(intake, .04)); ribbon(A, M.gloss, sink(S.at, .03), [[.53, S.uAt(.53, .73)], [.67, S.uAt(.67, .56)], [.755, S.uAt(.755, .44)], [.75, S.uAt(.75, .34)]], .02, { h: .03, n: 16 });
  const sill = o => min(.205 - o.q.y, o.q.z + .93, .865 - o.q.z); skin(A, M.gloss, sink(S.at, -.008), span(-1, .95, 40), lanes(0, 2, 4), sill, { r: .004, d: .012 });
  for (const e of [-1, 1]) { A.add(M.carbon, slab([[.80, .95], [.955, .95], [.985, .5], [1.005, -.8], [.99, -.89], [.80, -.89]].map(([x, y]) => [x * e, y]).reverse().slice(0), .016, .004).rotateX(-PI / 2), 0, .112, 0); A.add(M.carbon, upright([[.50, .11], [.87, .11], [.87, .285], [.835, .285], [.76, .15]], .012, .004), e * .99, 0, 0); }
  const line = (pts, w = .005, n = 40) => ribbon(A, M.dark, S.at, pts, w, { n, bend: .25 }), at = (z, y) => [z, S.uAt(z, y)];
  const doorLow = [[-.80, 4.3], at(-.80, .70), at(-.79, .5), at(-.70, .27), at(-.55, .222), at(0, .218), at(.45, .222), at(.60, .30), at(.625, .45)], doorBack = [at(.375, .71), [.36, 4.25]]; line(doorLow, .006, 70); line([doorLow.at(-1), at(.652, .470)], .006, 4); line([at(.397, .718), ...doorBack], .006, 8);
  line([[-1.60, 4.40], [-1.45, 4.62], [-1.2, 4.9], [-.98, 5.05]], .005, 24); line([at(-1.90, .705), at(-1.86, .62), at(-1.78, .53)], .005, 14); line([at(1.60, .69), at(1.8, .655), at(2.0, .66), at(2.26, .672)], .005, 24); line([[1.03, 4.98], [1.3, 4.72], [1.7, 4.62], [2.05, 4.6], [2.12, 5.0], [2.13, 7]], .005, 60);
  ribbon(A, M.gloss, S.at, [at(.16, .712), at(.24, .712), at(.32, .712)], .022, { lift: 0, h: .006, n: 12 }); ribbon(A, M.dark, S.at, [at(.17, .708), at(.24, .708), at(.31, .708)], .008, { lift: .0075, n: 8 });
  { const c = [], z = 1.13, x = .80; for (let i = 0; i <= 24; i++) { const a = i / 24 * 2 * PI, zz = z + .062 * cos(a); c.push([zz, S.uTop(zz, x + .055 * sin(a), 3)]); } ribbon(A, M.dark, (z, u) => { const o = S.at(z, u); o.p.x *= -1; o.n.x *= -1; return o; }, c, .005, { n: 48, mirror: false }); }
  for (const e of [-1, 1]) { A.add(M.gloss, slab([[.76, -.02], [.97, .055], [.97, .072], [.76, .008]].map(([x, y]) => [x * e, y]), .08, .004), 0, .815, -.60); const m = new T.SphereGeometry(1, 28, 18), p = m.attributes.position, sq = (v, k) => sign(v) * abs(v) ** k; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * e, y = p.getY(i), z = p.getZ(i); p.setXYZ(i, e * sq(x, .8) * (1 + .10 * y), sq(y, .72) * (1 - .22 * x), z > .3 ? .3 : z * (1 + .15 * x)); } m.scale(.112, .056, .105).computeVertexNormals(); A.add(M.gloss, m, e * 1.0, .912, -.61, 0, e * -.1, e * .05);
    const face = slab([[-.092, -.05], [.07, -.036], [.092, -.018], [.092, .02], [.07, .034], [-.085, .046], [-.1, .03], [-.1, -.03]].map(([x, y]) => [x * e, y]), .006, .002); A.add(M.silver, face, e * 1.003, .912, -.577, 0, e * -.1, e * .05); }

  // ---- Tail: a slim light bar in a dark slot, mesh, number plate, twin exhausts, a finned diffuser and a low wing.
  const slot = ahead([[-1, .692], [.80, .692], [.845, .712], [.835, .762], [-1, .762]], .006), grille = ahead([[-1, .485], [.70, .485], [.80, .56], [.815, .655], [-1, .655]], .006), under = ahead([[-1, .1], [.76, .1], [.63, .462], [-1, .462]], .004), Rs = span(0, 1, 40), Rv = span(0, 1, 26);
  skin(A, M.paint, R.at, Rs, Rv, not(any(slot, grille, under)), { r: .005, d: .06, wall: M.dark }); skin(A, M.gloss, sink(R.at, .035), span(0, 1, 20), span(0, 1, 13), grow(slot, .015)); skin(A, M.mesh, sink(R.at, .05), span(0, 1, 20), span(0, 1, 13), grow(grille, .015)); skin(A, M.dark, sink(R.at, .09), span(0, 1, 10), span(0, 1, 6));
  const deep = sink(R.at, .03); ribbon(A, M.tail, deep, on(R, [[0, .745], [.4, .745], [.78, .745], [.818, .738], [.818, .712], [.78, .706], [.52, .706]]), .011, { h: .012, n: 60, bend: .2 });
  for (const [i, e] of [[0, -1], [1, 1]]) { const Q = (z, u) => { const o = deep(z, u); o.p.x *= e; o.n.x *= e; return o; }; ribbon(A, blink[i], Q, on(R, [[.56, .725], [.68, .725], [.79, .725]]), .012, { h: .008, n: 14, mirror: false }); }
  ribbon(A, M.rev, sink(R.at, .03), on(R, [[.42, .515], [.50, .515], [.58, .515]]), .022, { h: .012, n: 10 }); for (const x of [.36, .47, .58, .69]) { const o = R.at(...R.find(x, .57)).p; for (const e of [-1, 1]) A.add(M.gloss, new T.BoxGeometry(.008, .17, .05), e * x, .57, o.z - .035); }
  A.add(M.gloss, slab([[-.29, -.095], [.29, -.095], [.31, .095], [-.31, .095]], .05, .008), 0, .572, 2.305); const plate = namePlate(.54, .164); plate.position.set(0, .572, 2.334); body.add(plate);
  A.add(M.carbon, slab([[-.24, .315], [.24, .315], [.19, .468], [-.19, .468]], .10, .012), 0, 0, 2.28); for (const e of [-1, 1]) { A.add(M.silver, new T.LatheGeometry([[.056, -.12], [.063, -.02], [.066, .03], [.063, .038], [.057, .036], [.054, .02], [.05, -.1]].map(p => new T.Vector2(...p)), 36).rotateX(PI / 2), e * .083, .392, 2.36); A.add(M.dark, new T.CircleGeometry(.052, 24), e * .083, .392, 2.29); }
  A.grid(M.carbon, (a, b) => ({ p: V(a * .72, .13 + .215 * b ** 1.5, 1.7 + b * .56), n: V(0, -1, .35).normalize() }), 1, 8); A.grid(M.satin, (a, b) => ({ p: V(a * .72, .137 + .215 * b ** 1.5, 1.7 + b * .56), n: V(0, 1, 0) }), 1, 8);
  for (const x of [.22, .38, .54, .70]) for (const e of [-1, 1]) A.add(M.carbon, upright([[1.76, .13], [2.08, .165], [2.28, .235], [2.31, .355], [2.2, .355]], .010, .003), e * x, 0, 0);
  A.add(M.carbon, slab([[-.80, 2.06], [.80, 2.06], [.78, 2.27], [.5, 2.325], [-.5, 2.325], [-.78, 2.27]].map(([x, z]) => [x, -z]).reverse(), .016, .005).rotateX(-PI / 2), 0, .352, 0);
  { const foil = b => { const a = b * 2 * PI, c = (1 + cos(a)) / 2, t = .013 * sqrt(max(0, sin(a / 2))) * sign(sin(a)); return [c, t + .012 * sin(PI * c)]; }, wing = (a, b) => { const x = a * .77, [c, t] = foil(b), q = foil(b + .01), r = foil(b - .01), dc = q[0] - r[0], dt = (q[1] - r[1]) / .2, dz = dc, z = 2.10 + .035 * a * a + c * .18, y = .955 + t - c * -.022 - .02 * a ** 4; return { p: V(x, y, z), n: V(0, dz, -dt).multiplyScalar(-1).normalize() }; }; A.grid(M.carbon, wing, 10, 24);
    for (const e of [-1, 1]) { A.add(M.gloss, upright([[2.10, .925], [2.33, .94], [2.35, .99], [2.30, .995], [2.12, .968]], .012, .005), e * .775, 0, 0); A.add(M.gloss, upright([[2.03, .85], [2.14, .85], [2.18, .90], [2.24, .953], [2.15, .953], [2.10, .90]], .016, .005), e * .46, 0, 0); } }

  // ---- Doors: cut out along the shut lines, with the window. The rear edge runs along the front of the side intake.
  const D = new Doors(new Map([[M.dark, '#0a0b0d'], [M.inside, '#1d1e23'], [M.satin, '#131417'], [M.hide, '#2a2c33'], [M.steel, '#8b919c']])), trace = (Q, pts, n) => { const c = new T.CatmullRomCurve3(pts.map(([z, u]) => V(z, u, 0)), false, 'catmullrom', .25); return Array.from({ length: n + 1 }, (_, i) => { const t = c.getPoint(i / n); return Q.at(t.x, t.y); }); };
  const low = outline([...trace(S, doorLow, 56), ...[[.665, .49], [.60, .545], [.53, .61], [.47, .668], [.415, .712]].map(q => Object.assign(S.at(...at(...q)), { alt: true })), ...trace(S, doorBack, 5)], [-.1, .5], true), high = outline([[.60, .35], [.585, .8], ...span(1.2, 2.5, 8).map(u => [mix(.585, .455, (u - .8) / 1.92), u]), ...span(.445, -.725, 20).map(z => [z, 2.72]), ...span(2.5, 1.2, 8).map(u => [mix(-.87, -.735, (u - .8) / 1.92), u]), [-.87, .8], [-.885, .35]].map(q => C.at(...q)), [-.1, .8], true), shutA = [...seenFrom(low), [.36, 1.4], [-.80, 1.4]], shutB = [...seenFrom(high), [-.885, .5], [.60, .5]], shutI = [...seenFrom(low, .05), [.31, 1.4], [-.75, 1.4]];
  knife(A, null, shutA, .66, [M.mesh]); knife(A, D, shutA, .66); knife(B, D, shutB, .4);
  walls(D, low, [{}, { m: [M.paint, M.dark], w: .003, d: .03 }, { m: M.hide, w: .046, x: .717 }], -1); walls(A, low, [{}, { m: [M.paint, M.dark], w: .001, d: .05 }, { m: [M.paint, M.dark], w: .018, d: .052, up: 1 }, { m: M.inside, w: .05, x: .70 }], 1); seal(A, M.dark, low, { w: .019, d: .05 });
  walls(D, high, [{}, { m: M.gloss, w: .002, d: .024 }], -1); walls(B, high, [{}, { m: M.gloss, w: 0, d: .026 }], 1);

  // ---- Under the skin: floor, wheel wells and cabin tub, all dark so nothing shows through.
  A.box(M.dark, 1.72, .02, 1.7, 0, .135, -.05); A.box(M.dark, 1.08, .02, 4.2, 0, .14, -.1); for (const [z, r] of [[FZ, FR], [RZ, RR]]) for (const e of [-1, 1]) { A.add(M.dark, new T.CylinderGeometry(r + GAP + .004, r + GAP + .004, .34, 40, 1, true, -.4, PI + .8).rotateZ(PI / 2), e * .715, r, z); A.add(M.dark, new T.CircleGeometry(r + GAP + .004, 32).rotateY(e * PI / 2), e * .545, r, z); }
  A.build(body); B.build(top, HINGE.clone().negate());

  // ---- Wheels.
  const wheels = [], pair = [[FZ, FR, .25, .842], [RZ, RR, .32, .838]].map(([z, r, w, x]) => [z, r, w, x, makeWheel(M, r, w)]);
  for (const [z, r, w, x, made] of pair) for (const e of [-1, 1]) { const steer = new T.Group(), hub = new T.Group(), spin = made.clone(); steer.position.set(e * x, r, z); if (e < 0) spin.rotation.y = PI; hub.add(spin); const cal = makeCaliper(M, r, w, z < 0 ? -.35 : -PI + .35); if (e < 0) cal.scale.x = 1, cal.children.forEach(m => m.position.x = -w * .1); steer.add(hub, cal); g.add(steer); wheels.push({ steer, w: hub, front: z < 0, r }); }

  // ---- Inside.
  const { put, driver, pug, pugY, pugJump } = crew(body, .62, [[-.34, -.17, .14], [.34, -.17, .14]], [0, .56, .64], .54);
  const I = new Kit(), wheel = new T.Group(), W = new Kit(); wheel.position.set(-.34, .535, -.215); wheel.rotation.x = -.35; body.add(wheel);
  { const o = [], n = 48; for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, q = .118; o.push([q * sin(a), max(-.098, q * cos(a)), 0]); } W.tube(M.hide, o, .0125, 64); W.add(M.hide, slab([[-.038, -.028], [.038, -.028], [.045, .02], [-.045, .02]], .03, .008), 0, 0, -.01); for (const e of [-1, 1]) { W.add(M.silver, slab([[.03, -.012], [.112, -.004], [.112, .014], [.03, .016]].map(([x, y]) => [x * e, y]), .012, .003), 0, 0, -.004); W.add(M.gloss, slab([[.06, .02], [.10, .03], [.10, .07], [.07, .06]].map(([x, y]) => [x * e, y]), .006, .002), 0, 0, -.03); } W.add(M.silver, slab([[-.012, -.1], [.012, -.1], [.014, -.02], [-.014, -.02]], .012, .003), 0, 0, -.004); W.add(M.red, new T.CylinderGeometry(.009, .009, .008, 14).rotateX(PI / 2), .028, -.012, .008); W.rod(M.dark, [0, 0, -.01], [0, 0, -.3], .02); W.build(wheel); }
  // Tub: floor, doors, bulkhead and a shelf for Gertie.
  const J = new Kit(); I.box(M.inside, 1.40, .02, 1.86, 0, .165, .02); for (const e of [-1, 1]) { J.box(M.inside, .02, .60, 1.95, e * .705, .455, .03); J.add(M.hide, upright([[-.55, .40], [.30, .44], [.34, .52], [-.2, .53], [-.55, .60]], .05, .015), e * .685, 0, 0); J.add(M.paint, upright([[-.55, .655], [.40, .665], [.40, .70], [-.55, .695]], .03, .008), e * .69, 0, 0); J.add(M.silver, upright([[-.42, .565], [-.28, .565], [-.28, .585], [-.42, .585]], .06, .006), e * .68, 0, 0); } knife(J, D, shutI, .3); join(I, J); I.box(M.inside, 1.40, .62, .02, 0, .47, .99); I.box(M.inside, 1.40, .40, .46, 0, .355, .76); I.box(M.inside, 1.40, .5, .02, 0, .42, -.95);
  // Dashboard with a hood over the dials, vents, a middle screen and a console between the seats.
  I.add(M.hide, slab([[.95, .40], [.62, .44], [.54, .58], [.52, .69], [.57, .735], [.72, .76], [.95, .765]].map(([z, y]) => [z, y]), 1.38, .02, 3).rotateY(PI / 2)); I.add(M.paint, slab([[-.66, -.007], [.66, -.007], [.66, .007], [-.66, .007]], .012, .003), 0, .645, -.522);
  I.add(M.hide, slab([[-.15, 0], [.15, 0], [.13, .07], [.08, .085], [-.08, .085], [-.13, .07]], .16, .015), -.34, .70, -.58); I.add(M.gloss, slab([[-.12, -.065], [.12, -.065], [.12, .065], [-.12, .065]], .02, .006), 0, .665, -.505, -.2);
  for (const x of [-.58, -.17, .17, .30, .58]) { I.add(M.silver, new T.TorusGeometry(.032, .005, 8, 26), x, .60, -.525); I.add(M.dark, new T.CircleGeometry(.03, 20), x, .60, -.528); I.box(M.satin, .056, .006, .008, x, .60, -.522); }
  I.add(M.hide, upright([[-.55, .17], [.52, .17], [.52, .40], [.1, .42], [-.3, .40], [-.55, .56]], .15, .02)); I.add(M.carbon, upright([[-.32, .405], [.08, .425], [.08, .432], [-.32, .412]], .11, .003)); I.add(M.red, new T.CylinderGeometry(.018, .018, .012, 20), 0, .418, -.22); for (const z of [-.12, -.07, -.02]) I.box(M.silver, .06, .008, .022, 0, .425, z);
  const glow = (w, h, draw) => { const map = picture(256, 256 * h / w | 0, draw); return new T.Mesh(new T.PlaneGeometry(w, h), std({ color: '#000', emissive: '#fff', emissiveMap: map, emissiveIntensity: .9, roughness: .2 })); }, dials = glow(.21, .072, (x, w, h) => { x.fillStyle = '#05070b'; x.fillRect(0, 0, w, h); for (const [q, c] of [[.22, '#37b6ff'], [.5, '#ff8a1e'], [.78, '#37b6ff']]) { x.strokeStyle = c; x.lineWidth = 5; x.beginPath(); x.arc(w * q, h * .54, h * (q === .5 ? .40 : .3), 2.4, 6.6); x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.moveTo(w * q, h * .54); x.lineTo(w * q + h * .24, h * .34); x.stroke(); } }), map = glow(.215, .108, (x, w, h) => { x.fillStyle = '#0d1a24'; x.fillRect(0, 0, w, h); x.strokeStyle = '#35505f'; x.lineWidth = 9; for (const a of [.2, .5, .8]) { x.beginPath(); x.moveTo(w * a, 0); x.lineTo(w * (a - .1), h); x.moveTo(0, h * a); x.lineTo(w, h * (a + .1)); x.stroke(); } x.strokeStyle = '#2fb0ff'; x.lineWidth = 11; x.beginPath(); x.moveTo(w * .42, h); x.lineTo(w * .46, h * .56); x.lineTo(w * .86, h * .62); x.stroke(); });
  dials.position.set(-.34, .742, -.496); dials.rotation.x = -.12; map.position.set(0, .667, -.4925); map.rotation.x = -.2; body.add(dials, map);
  // Seats: a shell with raised sides, a headrest and belts.
  for (const e of [-1, 1]) { const x = e * .34, back = (m, pts, t, z, b) => I.add(m, slab(pts.concat(pts.slice().reverse().map(([a, y]) => [-a, y])), t, b, 3), x, .24, .37 + z, .2); back(M.hide, [[.17, 0], [.215, .12], [.225, .34], [.18, .44], [.105, .5], [.10, .63], [.07, .665]], .09, .03, .02); back(M.paint, [[.10, .06], [.115, .2], [.12, .36], [.09, .42]], .03, -.018, .008); back(M.carbon, [[.18, -.01], [.225, .12], [.235, .34], [.19, .45], [.11, .51], [.105, .635], [.075, .675]], .02, .085, .006);
    for (const k of [-1, 1]) { I.tube(M.hide, [[x + k * .18, .26, .30], [x + k * .205, .40, .315], [x + k * .20, .56, .36], [x + k * .15, .67, .41]], .036, 14); I.tube(M.hide, [[x + k * .18, .27, .28], [x + k * .20, .275, .1], [x + k * .18, .26, -.06]], .038, 10); I.add(M.red, slab([[-.018, 0], [.018, 0], [.018, .30], [-.018, .30]], .008, .002), x + k * .085, .43, .352, .2); } I.add(M.hide, slab([[-.18, -.2], [.18, -.2], [.19, .2], [-.19, .2]], .09, .025).rotateX(PI / 2), x, .215, .12, -.06); }
  for (const e of [-1, 1]) { D.box('#3a3d45', .012, .11, .52, e * .691, .30, -.08); D.box('#08090b', .010, .10, .50, e * .686, .298, -.08); D.box('#4a4d56', .014, .010, .52, e * .686, .352, -.08); D.box('#d3202c', .010, .022, .16, e * .662, .612, -.40); D.box('#c9ced6', .05, .030, .010, e * .80, .43, .612); D.add('#26282e', new T.CylinderGeometry(.055, .06, .012, 18).rotateZ(PI / 2), e * .69, .30, -.46); I.box(M.silver, .035, .004, .80, e * .80, .247, -.05); } // Pocket, pull strap, catch, speaker and sill plate.
  I.build(body);
  const doors = D.hang(body, V(.86, .50, -.74), (v, o) => o.set(-1.16 * v, .24 * v, -.20 * v)); // They swing up and forward.
  // How a friend gets in: see boarding.js.
  doors.finish(); const way = { stand: [1.24, .34, .7], time: 1.15, early: .85, first: 'L', turn: -.8, hip: [[.36, .88, .47, .12, .5, -.35, -.1], [.6, .52, .38, .12, .2, -.25, -.1], [.8, .37, .30, .13, .06, -.1, 0]], L: [[0, .36, .50, .17, -.22, .24, .35], [.80, 1]], R: [[.38, .88, .24]], hand: [[.16, .62, 'L', .60, .36, .30]] };
  g.userData = { body, wheels, paint: M.paint, tyre: M.tyre, tail: M.tail, rev: M.rev, blink, driver, pug, pugY, pugJump, put, wheel, top, open: 0, door: V(.37, .6, .1), doors, way, view: { r: 5.9, h: 1.9, y: .32, zoom: .6, py: .5, sag: -.05 } }; return g;
}
