// The red endurance racer: a low open two-seater from 1967 with big curves, covered lamps, gold star wheels and number 23.
// The body is one smooth closed skin with real openings cut into it. Every opening gets a rolled edge and a dark tub behind it.
import * as T from './lib/three.module.min.js';
import { Parts, materials, decal, roundel, picture, crew, namePlate, flare, V, mix, clamp, ease } from './loft.js';
import { Doors, outline, seenFrom, knife, walls, seal, join } from './boarding.js';
const { sin, cos, abs, sign, min, max, PI, hypot, sqrt, atan2, asin, round, floor } = Math, TAU = PI * 2;

// A curve through [x, y] points with no jumps in curvature, so reflections flow.
function spline(k) {
  const n = k.length, m = Array(n).fill(0), c = Array(n).fill(0), d = Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { const h = k[i][0] - k[i - 1][0], g = k[i + 1][0] - k[i][0], w = 2 * (h + g) - h * c[i - 1]; c[i] = g / w; d[i] = (6 * ((k[i + 1][1] - k[i][1]) / g - (k[i][1] - k[i - 1][1]) / h) - h * d[i - 1]) / w; }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return x => { let i = 0; while (i < n - 2 && x > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], a = (k[i + 1][0] - x) / h, b = 1 - a; return a * k[i][1] + b * k[i + 1][1] + ((a ** 3 - a) * m[i] + (b ** 3 - b) * m[i + 1]) * h * h / 6; };
}

// The shape, as lines running from nose to tail. z is along the car, -z is forward.
const LINES = {
  sill: spline([[-2.1, .56], [-1.8, .66], [-1.25, .78], [-.5, .80], [.3, .80], [1.2, .84], [2.1, .78]]),
  low: spline([[-2.1, .19], [-1.7, .165], [-1.0, .15], [.4, .15], [1.2, .18], [1.7, .27], [2.1, .35]]),
  wide: spline([[-2.1, .72], [-1.8, .80], [-1.25, .905], [-.75, .895], [-.15, .865], [.35, .875], [1.15, .945], [1.7, .925], [2.1, .87]]),
  wideY: spline([[-2.1, .33], [-1.7, .37], [-1.2, .43], [-.2, .38], [.5, .42], [1.2, .52], [2.1, .56]]),
  peakX: spline([[-2.1, .56], [-1.7, .62], [-1.25, .675], [-.7, .70], [-.1, .73], [.5, .72], [1.2, .69], [2.1, .67]]),
  peak: spline([[-2.1, .43], [-1.8, .575], [-1.55, .735], [-1.25, .850], [-.95, .835], [-.5, .705], [-.1, .635], [.25, .665], [.65, .82], [1.0, .93], [1.28, .955], [1.6, .895], [1.84, .822], [1.99, .818], [2.1, .855]]),
  mid: spline([[-2.1, .40], [-1.8, .465], [-1.3, .575], [-.8, .645], [-.3, .675], [.3, .69], [.8, .735], [1.3, .765], [1.7, .755], [1.87, .762], [2.0, .80], [2.1, .855]])
};
const NOSE = { z: -1.78, l: .30, y: .315 }, TAIL = 2.06, FRONT = { z: -1.25, y: .345, r: .385 }, REAR = { z: 1.2, y: .39, r: .43 }, MID = 10, BELT = 6.35;

// The skin. pos(v, u): v runs along the car (the same as z, except round the nose), u runs around half a cross-section: 0 below in the middle, 2 the sill, 4 the widest point, 7 the top of the wing, 10 the middle of the top.
function skin() {
  const N = 11, z0 = -2.16, dz = .03, rows = [];
  for (let i = 0; i < 146; i++) {
    const z = z0 + i * dz, L = Object.fromEntries(Object.entries(LINES).map(([k, f]) => [k, f(z)])), arc = (x0, x1, y0, y1, a) => [x0 + (x1 - x0) * cos(a), y0 + (y1 - y0) * sin(a)], across = s => [L.peakX * s, mix(L.mid, L.peak, s * s * (3 - 2 * s))];
    const p = [[0, L.low], [L.sill * .55, L.low], [L.sill, L.low + .004], arc(L.sill, L.wide, L.wideY, L.low, .72), [L.wide, L.wideY], arc(L.peakX, L.wide, L.wideY, L.peak, .52), arc(L.peakX, L.wide, L.wideY, L.peak, 1.04), [L.peakX, L.peak], across(.68), across(.34), [0, L.mid]];
    // Curvature around the section, mirrored at both ends: x is odd there and y is even.
    const bend = (c, odd) => { const at = j => j < 0 ? (odd ? -1 : 1) * p[-j][c] : j > MID ? (odd ? -1 : 1) * p[2 * MID - j][c] : p[j][c]; let m = Array(N).fill(0); for (let k = 0; k < 24; k++) for (let j = 0; j < N; j++) { const g = q => q < 0 ? (odd ? -1 : 1) * m[-q] : q > MID ? (odd ? -1 : 1) * m[2 * MID - q] : m[q]; m[j] = (6 * (at(j + 1) - 2 * at(j) + at(j - 1)) - g(j - 1) - g(j + 1)) / 4; } return m; };
    rows.push([p.map(q => q[0]), p.map(q => q[1]), bend(0, true), bend(1, false)]);
  }
  const zOf = v => v < NOSE.z ? NOSE.z - NOSE.l * sin(min(PI / 2, (NOSE.z - v) / NOSE.l)) : v, vOf = z => z < NOSE.z ? NOSE.z - NOSE.l * asin(min(1, (NOSE.z - z) / NOSE.l)) : z, TIP = NOSE.z - NOSE.l * PI / 2;
  const pos = (v, u) => {
    let s = 1; if (u < 0) { u = -u; s = -1; } if (u > MID) { u = 2 * MID - u; s = -s; }
    const z = zOf(v), q = (z - z0) / dz, i = clamp(floor(q), 1, rows.length - 3), t = q - i, w = [t * (-.5 + t * (1 - .5 * t)), 1 + t * t * (1.5 * t - 2.5), t * (.5 + t * (2 - 1.5 * t)), t * t * (.5 * t - .5)], k = min(MID - 1, floor(u)), b = u - k, a = 1 - b, a3 = (a ** 3 - a) / 6, b3 = (b ** 3 - b) / 6;
    let x = 0, y = 0; for (let j = 0; j < 4; j++) { const r = rows[i - 1 + j]; x += w[j] * (a * r[0][k] + b * r[0][k + 1] + a3 * r[2][k] + b3 * r[2][k + 1]); y += w[j] * (a * r[1][k] + b * r[1][k + 1] + a3 * r[3][k] + b3 * r[3][k + 1]); }
    if (v < NOSE.z) { const e = min(1, (NOSE.z - z) / NOSE.l); x *= max(0, 1 - e ** 2.3) ** (1 / 2.3); y = mix(NOSE.y, y, max(0, 1 - e ** 2.1) ** (1 / 2.1)); }
    return V(x * s, y, z - .10 * ease((z - 1.6) / .5) * x * x);
  };
  const surf = (v, u, lift = 0) => { v = max(v, TIP + .004); const p = pos(v, u), n = pos(v, u + .03).sub(pos(v, u - .03)).cross(pos(v + .005, u).sub(pos(max(TIP, v - .005), u))).normalize(); return { p: p.addScaledVector(n, lift), n, v, u }; };
  const seek = (lo, hi, f) => { for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; f(m) ? lo = m : hi = m; } return (lo + hi) / 2; };
  const uTop = (v, x) => seek(4, MID, u => pos(v, u).x > x), uSide = (v, y) => seek(2, 7, u => pos(v, u).y < y);
  // The spot on the nose at (x, y), seen from the front.
  const front = (x, y, lift = 0) => { const want = atan2(y - NOSE.y, abs(x)), uu = v => seek(0, MID, u => { const p = pos(v, u); return atan2(p.y - NOSE.y, max(1e-5, p.x)) < want; }), v = seek(TIP + .003, -1.3, v => { const p = pos(v, uu(v)); return hypot(p.x, p.y - NOSE.y) < hypot(x, y - NOSE.y); }); return surf(v, uu(v), lift); };
  return { TIP, pos, surf, seek, uTop, uSide, vOf, front, top: (x, z, l = 0) => { const v = vOf(z); return surf(v, uTop(v, abs(x)), l); }, side: (z, y, l = 0) => { const v = vOf(z); return surf(v, uSide(v, y), l); } };
}

// Rounds the normals of a ready-made shape, except where faces meet at more than `sharp` radians.
function soften(geo, sharp = .7) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, by = new Map(), F = [], c = cos(sharp), v = i => V().fromBufferAttribute(p, i); for (let i = 0; i < p.count; i += 3) { const a = v(i), n = v(i + 1).sub(a).cross(v(i + 2).sub(a)); F.push(n); for (let k = 0; k < 3; k++) { const key = v(i + k).toArray().map(q => round(q * 2e4)).join(); by.has(key) ? by.get(key).push(n) : by.set(key, [n]); } }
  const N = g.attributes.normal; for (let i = 0; i < p.count; i++) { const f = F[floor(i / 3)], l = f.length() || 1, n = V(); for (const m of by.get(v(i).toArray().map(q => round(q * 2e4)).join())) if (m.dot(f) >= c * l * m.length()) n.add(m); n.normalize(); N.setXYZ(i, n.x, n.y, n.z); } return g;
}
const lathe = (pts, n = 40) => soften(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n), .6), disc = (pts, n) => lathe(pts.slice().reverse(), n); // Turned about y. disc lists its points from the middle outwards.

export function makeP4(look) {
  const g = new T.Group(), body = new T.Group(), M = materials(look), P = new Parts(), S = skin(); g.add(body);
  Object.assign(M.paint, { metalness: .1, roughness: .42, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: .75 });
  const chrome = M.std({ color: '#f3f5f8', roughness: .07, metalness: 1 }), leather = M.std({ color: '#a5141c', roughness: .55 }), satin = M.std({ color: '#101114', roughness: .5, side: T.DoubleSide }), magnesium = M.std({ color: '#c8963a', roughness: .34, metalness: .75 }), belt = M.std({ color: '#2a4fb0', roughness: .8 });
  const pipe = M.std({ color: '#5d5450', roughness: .38, metalness: .6 }), mirror = M.std({ color: '#8d96a3', roughness: .16, metalness: 1 }), lens = new T.MeshPhysicalMaterial({ color: '#fff', emissive: '#e8f0ff', emissiveIntensity: .32, roughness: .08, clearcoat: 1 });
  const wire = M.std({ color: '#7b818b', roughness: .4, metalness: .7, alphaTest: .5, side: T.DoubleSide, map: picture(64, 64, x => { x.clearRect(0, 0, 64, 64); x.strokeStyle = '#fff'; x.lineWidth = 9; for (const d of [-64, 0, 64]) { x.beginPath(); x.moveTo(d - 8, -8); x.lineTo(d + 72, 72); x.moveTo(d + 72, -8); x.lineTo(d - 8, 72); x.stroke(); } }) }); wire.map.wrapS = wire.map.wrapT = T.RepeatWrapping;
  const both = f => { f(-1); f(1); };

  // A strip of quads between two lists of { p, n }.
  const loft = (mat, rows, opt) => P.grid(mat, (a, b) => rows[round(b * (rows.length - 1))][round(a * (rows[0].length - 1))], rows[0].length - 1, rows.length - 1, opt);
  // A rolled edge around an opening, then a wall going in. edge: [{ p, n }] in order, mid: a point inside the opening. Returns the inner end of the wall.
  const roll = (edge, mid, r, deep, { lip = M.paint, wall = satin, along, mirror = true, closed = true } = {}) => {
    const n = edge.length, into = edge.map((e, i) => { const a = edge[i ? i - 1 : closed ? n - 2 : 0].p, b = edge[i < n - 1 ? i + 1 : closed ? 1 : n - 1].p, m = e.n.clone().cross(b.clone().sub(a)).normalize(); return m.dot(mid.clone().sub(e.p)) < 0 ? m.negate() : m; }), rows = []; for (let k = 0; k <= 5; k++) { const a = k / 5 * PI / 2; rows.push(edge.map((e, i) => ({ p: e.p.clone().addScaledVector(into[i], r * sin(a)).addScaledVector(e.n, -r * (1 - cos(a))), n: e.n.clone().multiplyScalar(cos(a)).addScaledVector(into[i], sin(a)).normalize() }))); }
    loft(lip, rows, { mirror }); const last = rows[5], end = last.map((e, i) => ({ p: along ? e.p.clone().add(typeof along === 'function' ? along(e.p) : along) : e.p.clone().addScaledVector(edge[i].n, -deep), n: into[i] })); loft(wall, [last, end], { mirror }); return end;
  };
  // A piece of skin from v0 to v1 and u0 to u1 with an opening where inside(p) < 1, around the point (vc, uc). Returns the edge of the opening.
  const cut = (v0, v1, u0, u1, vc, uc, inside, n = 26, m = 14) => {
    const rim = [], out = []; for (const [a, b, c, d] of [[v0, u0, v1, u0], [v1, u0, v1, u1], [v1, u1, v0, u1], [v0, u1, v0, u0]]) for (let i = 0; i < n; i++) out.push([mix(a, c, i / n), mix(b, d, i / n)]); out.push(out[0]);
    for (const [v, u] of out) { const t = S.seek(0, 1, t => inside(S.pos(mix(vc, v, t), mix(uc, u, t))) < 1); rim.push([mix(vc, v, t), mix(uc, u, t)]); }
    P.grid(M.paint, (a, b) => { const i = round(a * 4 * n), t = b ** 1.25; return S.surf(mix(rim[i][0], out[i][0], t), mix(rim[i][1], out[i][1], t)); }, 4 * n, m); return rim.map(([v, u]) => S.surf(v, u));
  };
  const fan = (mat, edge, c, n = V(0, 1, 0), opt) => P.grid(mat, (a, b) => { const e = edge[round(a * (edge.length - 1))]; return { p: c.clone().lerp(e.p, b), n }; }, edge.length - 1, 1, opt);
  const net = (f, nu, nv, su, sv, mat = wire) => { const o = new T.Mesh(new T.PlaneGeometry(1, 1, nu, nv), mat), p = o.geometry.attributes.position, t = o.geometry.attributes.uv; for (let i = 0; i < p.count; i++) { const q = f(t.getX(i), t.getY(i)); p.setXYZ(i, q.x, q.y, q.z); t.setXY(i, t.getX(i) * su, t.getY(i) * sv); } o.geometry.computeVertexNormals(); body.add(o); return o; };
  const panel = (v0, v1, u0, u1, nv, nu, mat = M.paint) => P.grid(mat, (a, b) => S.surf(mix(v0 - .0015, v1 + .0015, a), mix(u0 - .012, u1 + .012, b)), nv, nu); // Overlaps its neighbours by a hair, so no light gets through.

  // Lower half of the skin, with round wheel arches.
  const A = w => [w.z - w.r, w.z + w.r], [f0, f1] = A(FRONT), [r0, r1] = A(REAR);
  for (const w of [FRONT, REAR]) {
    const N = 48, edge = [...Array(N + 1)].map((_, i) => { const a = PI * i / N, z = w.z - w.r * cos(a); return S.surf(z, S.uSide(z, w.y + w.r * sin(a))); });
    P.grid(M.paint, (a, b) => { const e = edge[round(a * N)]; return S.surf(e.v, mix(e.u, BELT + .012, b)); }, N, 10);
    const low = z => [...Array(7)].map((_, i) => S.surf(z, mix(2, S.uSide(z, w.y), i / 6))), all = [...low(w.z - w.r).slice(0, 6), ...edge, ...low(w.z + w.r).slice(0, 6).reverse()], liner = all.map(e => ({ p: V(.50, min(e.p.y, S.top(.50, e.p.z).p.y - .03), e.p.z), n: V(0, w.y - e.p.y, w.z - e.p.z).normalize() }));
    // The lip turns in, then a black liner runs to the inside of the wheel well.
    const lip = roll(all, V(.8, w.y - .1, w.z), .012, .03, { closed: false }); loft(M.inside, [lip.map((e, i) => ({ p: e.p, n: liner[i].n })), ...[.75, .5, .25, 0].map(k => lip.map((e, i) => { const x = mix(.5, e.p.x, k); return { p: V(x, min(mix(liner[i].p.y, e.p.y, k), S.top(x, e.p.z).p.y - .02), e.p.z), n: liner[i].n }; }))]); fan(M.inside, liner, V(.5, .3, w.z), V(1, 0, 0));
  }

  // Nose: the skin ends at the edge of a small wide mouth.
  const mouth = p => (abs(p.x) / .40) ** 3 + (abs(p.y - NOSE.y - .005) / .062) ** 3, mouthV = u => S.seek(S.TIP + .003, NOSE.z, v => mouth(S.pos(v, u)) < 1), nz = -1.93;
  { const N = 72; P.grid(M.paint, (a, b) => { const u = a * MID; return S.surf(mix(mouthV(u), S.vOf(nz) + .002, b), u); }, N, 14); const edge = [...Array(N + 1)].map((_, i) => { const u = i / N * MID, e = S.surf(mouthV(u), u); if (i === 0 || i === N) e.n.x = 0; return e; }); const end = roll(edge, V(0, NOSE.y, edge[N / 2].p.z), .012, 0, { along: V(0, 0, .16), closed: false }); fan(M.mesh, end, V(0, NOSE.y, end[0].p.z + .02), V(0, 0, -1)); const mz = S.front(.2, NOSE.y).p.z; net((a, b) => { const x = mix(-.41, .41, a); return V(x, NOSE.y + .005 + mix(-.056, .056, b), mz + .085 + .5 * x * x); }, 14, 1, 26, 3.9);
    for (const [x, y, r, m] of [[.485, .325, .047, lens], [.60, .405, .026, M.blink]]) { const s = S.front(x, y), q = V(0, 0, 0).copy(s.n).setY(s.n.y * .3).setX(s.n.x * .55).normalize(); both(e => { const at = (mat, geo) => P.add(mat, geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(q.x * e, q.y, q.z))), s.p.x * e, s.p.y, s.p.z); at(chrome, lathe([[r * 1.05, -.05], [r * 1.18, -.045], [r * 1.18, .010], [r * 1.1, .019], [r, .015]], 28)); if (m === lens) { at(mirror, disc([[0, .004], [r * .5, .006], [r * .85, .010], [r * 1.02, .017]], 28)); at(lens, disc([[0, .013], [r * .26, .011], [r * .3, .003]], 18)); } at(Array.isArray(m) ? m[e < 0 ? 0 : 1] : M.clear, disc([[0, .025], [r * .5, .022], [r, .015]], 28)); }); } }
  panel(S.vOf(nz), f0, 0, BELT, 14, 34);

  // Headlights: twin lamps in a dark tub, under a clear teardrop.
  { const hz = -1.70, hx = .632, tear = p => { const q = (p.z - hz) / .245, w = .118 * (1 + .22 * q); return abs(q) ** 2.2 + abs((p.x - hx - .02 * q) / w) ** 2.2; }, vc = S.vOf(hz), uc = S.uTop(vc, hx), edge = cut(S.vOf(nz), -1.36, BELT, 9, vc, uc, tear, 22, 10), c = S.surf(vc, uc);
    panel(S.vOf(nz), -1.36, 9, MID, 20, 4);
    const end = roll(edge, c.p, .006, 0, { wall: M.gloss, along: p => V(0, -.05 - .075 * ease((-1.5 - p.z) / .35), 0) }); fan(satin, end, V(hx, end.reduce((s, e) => s + e.p.y, 0) / end.length - .01, hz));
    P.grid(M.clear, (a, b) => { const e = edge[round(a * (edge.length - 1))], s = S.surf(mix(vc, e.v, b), mix(uc, e.u, b)); s.p.addScaledVector(s.n, .002 + .012 * (1 - b * b)); return s; }, edge.length - 1, 5);
    for (const [z, x, r, k] of [[-1.80, .622, .066, .040], [-1.60, .650, .060, .046]]) { const y = S.top(x, z).p.y - k, tilt = -.42; both(e => { const put = (m, q) => P.add(m, q.rotateX(-PI / 2).rotateX(-tilt), e * x, y, z); put(mirror, disc([[r * .2, -.055], [r * .5, -.047], [r * .74, -.033], [r * .95, 0]], 32)); put(chrome, disc([[r * .95, 0], [r * 1.04, .006], [r * 1.07, 0], [r * 1.02, -.02]], 32)); put(M.clear, disc([[0, .014], [r * .4, .012], [r * .75, .006], [r * .97, -.002]], 28)); put(lens, disc([[0, -.004], [r * .2, -.008], [r * .3, -.018], [r * .26, -.055]], 20)); const f = flare(.15); f.position.set(e * x, y + .04, z - .08); body.add(f); }); }
  }
  panel(-1.36, -.44, BELT, MID, 30, 18);

  // Doors, with a vent behind the front wheel and a big scoop ahead of the rear wheel.
  const vent = cut(f1, -.55, 2, BELT, -.735, S.uSide(-.735, .43), p => abs((p.z + .735) / .045) ** 3 + abs((p.y - .43) / .115) ** 3, 10, 8), scoop = cut(.36, r0, 2, BELT, .575, S.uSide(.575, .56), p => { const q = (p.y - .56) / .135; return abs((p.z - .575 - .035 * q) / (.105 + .02 * q)) ** 2.8 + abs(q) ** 2.8; }, 17, 10);
  panel(-.55, .36, 2, BELT, 20, 16); panel(f1, r0, 0, 2, 12, 6); panel(r1, TAIL, 2.2, BELT, 14, 22); panel(r1, TAIL, 0, 2.2, 8, 8, M.inside);
  for (const [e, c, d] of [[vent, V(.88, .43, -.735), .05], [scoop, V(.88, .56, .575), .13]]) { const end = roll(e, c, .010, d); fan(M.mesh, end, V(c.x - d - .02, c.y, c.z), V(1, 0, 0)); }

  // Cockpit opening and the upper skin behind it.
  const C0 = -.44, C1 = .54, CM = (C0 + C1) / 2, hole = z => .60 * max(0, 1 - abs((z - CM) / ((C1 - C0) / 2)) ** 3) ** (1 / 3), rimU = [...Array(53)].map((_, i) => { const z = mix(C0, C1, .5 - .5 * cos(i / 52 * PI)); return [z, i % 52 ? S.uTop(z, hole(z)) : MID]; });
  P.grid(M.paint, (a, b) => { const [z, u] = rimU[round(a * 52)]; return S.surf(z, mix(BELT, u, b)); }, 52, 14);
  const cockpit = rimU.map(([z, u]) => { const e = S.surf(z, u); if (u === MID) e.n.x = 0; return e; }); loft(M.inside, [roll(cockpit, V(0, .67, CM), .014, 0, { along: V(0, -.03, 0), closed: false, wall: M.gloss }), cockpit.map(e => ({ p: V(e.p.x * .98, .19, e.p.z), n: V(-e.p.x, 0, CM - e.p.z).normalize() }))]);
  panel(C1, TAIL, BELT, MID, 54, 22);

  // Tail: a painted face with a recessed mesh panel, two round red lamps each side, and four pipes below.
  const ty = .635, tz = x => TAIL + .012 - .1 * ease((TAIL - 1.6) / .5) * x * x, tn = x => V(.19 * x, 0, 1).normalize(); {
    const N = 80, edge = [...Array(N + 1)].map((_, i) => { const e = S.surf(TAIL, i / N * MID); e.n.z = 0; if (i % N === 0) e.n.x = 0; e.n.normalize(); return e; }), fold = (part, lip) => roll(part, V(0, ty, TAIL + .1), .012, 0, { along: V(0, 0, 0), closed: false, lip }), cut2 = 18, outer = [...fold(edge.slice(0, cut2 + 1), M.inside), ...fold(edge.slice(cut2), M.paint).slice(1)], slot = outer.map(e => { const t = S.seek(0, 1, t => (abs(e.p.x * t) / .685) ** 6 + (abs((e.p.y - ty) * t) / .112) ** 4 < 1), x = e.p.x * t; return { p: V(x, ty + (e.p.y - ty) * t, tz(x)), n: tn(x) }; });
    P.grid(M.paint, (a, b) => { const i = round(a * N), x = mix(outer[i].p.x, slot[i].p.x, b); return { p: V(x, mix(outer[i].p.y, slot[i].p.y, b), tz(x)), n: tn(x) }; }, N, 6);
    const end = roll(slot, V(0, ty, TAIL), .008, 0, { along: V(0, 0, -.06), closed: false }); fan(M.mesh, end, V(0, ty, TAIL - .06), V(0, 0, 1)); net((a, b) => { const x = mix(-.69, .69, a); return V(x, ty + mix(-.115, .115, b), tz(x) - .03); }, 12, 1, 46, 7.6);
    const lamp = (m, x, y, r, z = 0) => both(e => { const at = (mat, geo, d) => P.add(mat, geo.rotateX(PI / 2), e * x, y, tz(x) + z + d, 0, e * .19 * x); at(chrome, lathe([[r * .9, -.05], [r * 1.12, -.045], [r * 1.14, .012], [r * 1.08, .018], [r * .98, .010]], 32), 0); at(Array.isArray(m) ? m[e < 0 ? 0 : 1] : m, disc([[0, .044], [r * .22, .042], [r * .40, .034], [r * .44, .024], [r * .56, .024], [r * .60, .032], [r * .78, .026], [r * .92, .014], [r * 1.0, .002]], 36), 0); if (r > .07) { at(chrome, disc([[r * .42, .030], [r * .46, .035], [r * .52, .035], [r * .57, .029]], 36), 0); at(M.mesh, disc([[r * .90, .017], [r * .95, .019], [r * 1.02, .013]], 36), 0); } });
    lamp(M.tail, .565, ty, .082); lamp(M.tail, .365, ty, .082); lamp(M.blink, .215, ty, .044); lamp(M.rev, .34, .45, .036, .012);
    for (const x of [.12, .27]) both(e => { P.add(pipe, lathe([[.030, -.30], [.040, -.30], [.040, -.04], [.047, .10], [.045, .104], [.040, .10], [.034, -.02]], 26).rotateX(PI / 2), e * x, .285, TAIL + .02); P.add(M.mesh, new T.CircleGeometry(.037, 20), e * x, .285, TAIL + .03); P.add(chrome, new T.TorusGeometry(.045, .0045, 8, 28), e * x, .285, TAIL + .122); });
    P.box(satin, 1.36, .03, .36, 0, .345, TAIL - .20);
    const plate = namePlate(.46, .14); plate.position.set(0, .435, tz(0) + .006); body.add(plate);
  }

  // Deck louvres: little hoods, open at the back.
  const louvre = (x0, x1, z, h = .017, d = .042) => { const f = (a, b) => { const x = mix(x0, x1, a), s = 2 * a - 1; return S.top(x, z + d * b, .001 + h * b ** .7 * (1 - s ** 6)); }; P.grid(M.paint, f, 8, 3); P.grid(M.mesh, (a, b) => { const p = f(a, 1), q = S.top(mix(x0, x1, a), z + d, .0015); return { p: q.p.lerp(p.p, b).add(V(0, 0, -.001)), n: V(0, .3, 1).normalize() }; }, 8, 1); };
  for (let i = 0; i < 7; i++) louvre(.285, .50, 1.50 + i * .052); for (let i = 0; i < 5; i++) louvre(0, .15, 1.10 + i * .052);

  // Headrest fairings flow into the deck, each behind a chrome roll hoop.
  const HX = .29, HW = .225, FZ = .60, crest = z => .245 * (1 - ease((z - .66) / .92)), hump = (x, z) => S.top(x, z).p.y + crest(z) * (1 - ((x - HX) / HW) ** 2) ** 1.6 - .003 * ease(abs(x - HX) / HW * 4 - 3); {
    const f = (a, b) => { const x = HX + HW * (2 * a - 1) * .999, z = mix(FZ, 1.55, b), e = .004, X = clamp(x, HX - HW + .006, HX + HW - .006); return { p: V(x, hump(x, z), z), n: V(hump(X - e, z) - hump(X + e, z), 2 * e, hump(x, z - e) - hump(x, z + e)).normalize() }; }; P.grid(M.paint, f, 20, 24);
    P.grid(satin, (a, b) => { const p = f(a, 0).p, y0 = S.top(p.x, FZ).p.y - .02; return { p: V(p.x, mix(y0, p.y, b), FZ + .001), n: V(0, 0, -1) }; }, 24, 1); both(e => { const q = [...Array(25)].map((_, i) => { const a = i / 24 * 2 - 1, x = HX + HW * a * .86; return [e * x, max(.60, hump(x, FZ) + .018), FZ - .012]; }); P.tube(chrome, q, .014, 40); });
    both(e => P.add(leather, soften(new T.SphereGeometry(1, 20, 14)).scale(.105, .062, .035), e * HX, .865, FZ - .022));
  }

  // Low wraparound windscreen on a black rubber base.
  const glassAt = (t, h) => { const a = t * 1.60, x = .672 * sin(a), z = .16 - .735 * max(0, cos(a)) ** .85, q = S.top(x, z).p, tall = mix(.205, .035, ease((t - .30) / .72)), k = h * tall; return V(x * (1 - .16 * h * h * .5 - .06 * h), q.y - .002 + k, z + (.20 * cos(a) + .01) * h * (1 - .12 * h) * 1.05); }, glassN = (t, h) => { const e = .01, a = glassAt(t, min(1, h + e)).sub(glassAt(t, max(0, h - e))), b = glassAt(t + e, h).sub(glassAt(t - e, h)), n = a.cross(b).normalize(); if (n.dot(V(sin(t * 1.6), .3, -cos(t * 1.6))) < 0) n.negate(); if (t < 1e-4) n.x = 0; return n; };
  P.grid(M.clear, (a, b) => ({ p: glassAt(a, b), n: glassN(a, b) }), 34, 8); { const run = (m, h, r) => P.tube(m, [...Array(41)].map((_, i) => { const t = i / 20 - 1, p = glassAt(abs(t), h); return [p.x * (t < 0 ? -1 : 1), p.y, p.z]; }), r, 54); run(M.gloss, 0, .009); run(M.steel, 1, .0028); both(e => P.tube(M.gloss, [0, .33, .66, 1].map(h => { const p = glassAt(.999, h); return [e * p.x, p.y, p.z]; }), .006, 8)); }
  P.tube(M.matte, [[.02, .655, -.60], [-.03, .74, -.525], [-.16, .83, -.44]], .005, 12); P.add(M.matte, new T.CylinderGeometry(.014, .018, .03, 14), .02, .665, -.605);

  const skinBy = P.by; P.by = new Map(); // The doors are cut from the skin only, not from what stands inside.
  // Cockpit: bucket seats with belts, dials, gear lever, black tub.
  P.box(M.inside, 1.5, .03, 1.7, 0, .185, .1); P.box(satin, .10, .20, .9, 0, .29, .05); P.box(satin, 1.16, .22, .10, 0, .54, -.42, -.16); P.box(satin, 1.1, .42, .06, 0, .45, .53);
  both(e => { const x = e * .27, back = (s, t) => V(x + .205 * s * (1 - .22 * t ** 4), .27 + .56 * t, .27 + .13 * t - .085 * s ** 4), base = (s, t) => V(x + .205 * s, .275 + .055 * s ** 4 + .03 * t, .29 - .42 * t), skinOf = (m, f, d, w) => P.grid(m, (a, b) => { const s = 2 * a - 1, k = .01, n = f(min(1, s + k), b).sub(f(max(-1, s - k), b)).cross(f(s, min(1, b + k)).sub(f(s, max(0, b - k)))).normalize(); if (n.dot(w) < 0) n.negate(); const rib = d ? 0 : .006 * abs(cos(b * PI * 6)) * (abs(s) < .72 ? 1 : 0); return { p: f(s, b).addScaledVector(n, rib - d), n: d ? n.negate() : n }; }, 12, 18, { mirror: false });
    skinOf(leather, back, 0, V(0, 0, -1)); skinOf(satin, back, .03, V(0, 0, -1)); skinOf(leather, base, 0, V(0, 1, 0));
    P.tube(leather, [...Array(25)].map((_, i) => { const a = i / 24, s = a < .3 ? -1 : a > .7 ? 1 : (a - .5) * 5, t = a < .3 ? a / .3 : a > .7 ? (1 - a) / .3 : 1; return back(s, t).add(V(0, 0, .015)).toArray(); }), .017, 50);
    for (const k of [-1, 1]) { P.grid(belt, (a, b) => ({ p: back(k * (.42 - .12 * (1 - b)) + (a - .5) * .2, .1 + .88 * b).add(V(0, 0, -.012)), n: V(0, .2, -1).normalize() }), 1, 10, { mirror: false }); P.box(chrome, .05, .035, .008, x + k * .075, .62, .335, .2); } });
  P.rod(chrome, [.02, .39, -.08], [.02, .54, -.12], .007); P.add(M.gloss, new T.SphereGeometry(.024, 16, 12), .02, .55, -.123); P.box(chrome, .08, .006, .10, .02, .393, -.08);
  const dials = new T.Mesh(new T.PlaneGeometry(1.06, .19), M.std({ roughness: .45, map: picture(1060, 190, (x, w, h) => { x.fillStyle = '#17181b'; x.fillRect(0, 0, w, h); for (const [cx, cy, r, a] of [[265, 92, 78, -.4], [130, 100, 46, -1.2], [400, 100, 46, .5], [520, 100, 40, -.9], [625, 100, 40, .2]]) { x.fillStyle = '#d9dde2'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.fillStyle = '#08090b'; x.beginPath(); x.arc(cx, cy, r * .9, 0, 7); x.fill(); x.strokeStyle = '#f4f4ee'; for (let i = 0; i <= 12; i++) { const t = .75 * PI + i * PI / 8; x.lineWidth = r * .06; x.beginPath(); x.moveTo(cx + cos(t) * r * .68, cy + sin(t) * r * .68); x.lineTo(cx + cos(t) * r * .84, cy + sin(t) * r * .84); x.stroke(); } x.strokeStyle = '#ff5a1e'; x.lineWidth = r * .09; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + sin(a) * r * .72, cy - cos(a) * r * .72); x.stroke(); } x.fillStyle = '#c9ccd2'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(740 + i * 48, 110, 11, 0, 7); x.fill(); } }) })); dials.position.set(0, .555, -.362); dials.rotation.x = -.16; body.add(dials);
  const W = new Parts(), wheel = new T.Mesh(); W.add(satin, new T.TorusGeometry(.142, .013, 10, 40)); W.build(wheel); wheel.geometry = wheel.children[0].geometry; wheel.material = satin; wheel.clear(); { const Q = new Parts(); for (const a of [0, PI, -PI / 2]) { Q.rod(M.silver, [cos(a) * .03, sin(a) * .03, -.012], [cos(a) * .14, sin(a) * .14, 0], .008); } Q.add(M.silver, new T.CylinderGeometry(.034, .038, .02, 22).rotateX(PI / 2), 0, 0, -.01); Q.build(wheel); } wheel.position.set(-.27, .565, -.20); wheel.rotation.x = -.38; body.add(wheel); P.rod(satin, [-.27, .555, -.21], [-.27, .50, -.38], .018, 12);

  const cabin = { by: P.by }; P.by = skinBy;
  // Mirror, fuel cap, shut lines and fasteners.
  { const x = -.70, z = -.60, q = S.top(x, z).p; P.rod(chrome, [x, q.y - .01, z], [x - .02, q.y + .075, z + .02], .008, 10); P.add(M.paint, soften(new T.SphereGeometry(.062, 24, 12, 0, TAU, 0, PI / 2).rotateX(-PI / 2).scale(1, 1, 1.1)), x - .02, q.y + .115, z + .03); P.add(chrome, disc([[0, .001], [.054, .001], [.058, .005], [.064, .003], [.064, -.006]], 28).rotateX(PI / 2), x - .02, q.y + .115, z + .03); }
  { const f = S.top(.62, .66), q = disc([[0, .026], [.030, .026], [.036, .022], [.040, .012], [.054, .010], [.058, 0]], 28).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), f.n)); P.add(chrome, q, f.p.x, f.p.y, f.p.z); }
  const seam = (pts, r = .0022, n = 60) => { const c = new T.CatmullRomCurve3(pts.map(([z, u]) => { const s = S.surf(S.vOf(z), u, -.0004); return s.p; }), false, 'catmullrom', .2); for (const e of [1, -1]) P.add(M.mesh, new T.TubeGeometry(new T.CatmullRomCurve3(c.getPoints(n).map(p => V(p.x * e, p.y, p.z))), n, r, 4)); }, line = (a, b, n = 8) => [...Array(n + 1)].map((_, i) => [mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)]);
  const DX = .5, shut = [...line([-.40, S.uTop(-.40, DX)], [-.40, 7.1], 3), ...line([-.40, 7.1], [-.46, 5.5], 5).slice(1), ...line([-.47, 5], [-.43, 2.7], 6), ...line([-.38, 2.45], [.24, 2.45], 8), ...line([.29, 2.7], [.31, 7.0], 9), ...line([.31, 7.0], [.31, S.uTop(.31, hole(.31))], 3).slice(1)];
  seam(shut.slice(0, 4), .0022, 8); seam(shut.slice(-4), .0022, 8); seam([...line([-.40, 7.1], [-.46, 5.5], 5), ...line([-.47, 5], [-.43, 2.7], 6), ...line([-.38, 2.45], [.24, 2.45], 8), ...line([.29, 2.7], [.31, 7.0], 9)], .0022, 90); seam(line([1.66, 3.4], [2.055, 3.4]), .0022, 12); seam([...line([-1.03, 10], [-1.02, 8.5], 6), ...line([-.98, 8.3], [-.74, 8.2], 5), ...line([-.70, 8.4], [-.69, 10], 6)], .0022, 60);
  const stud = (z, u) => { const s = S.surf(S.vOf(z), u, .0005); both(e => P.add(M.silver, new T.CylinderGeometry(.008, .010, .003, 10).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), V(s.n.x * e, s.n.y, s.n.z))), s.p.x * e, s.p.y, s.p.z)); }; for (const [z, u] of [[-1.00, 8.62], [-.725, 8.5], [-1.62, 9.2], [1.88, 6.2], [1.88, 7.4], [1.98, 4.4], [1.75, 4.4], [.40, 6.1], [-.52, 5.4]]) stud(z, u); { const h = S.side(.22, .53, .001); both(e => P.add(chrome, new T.SphereGeometry(.016, 14, 8).scale(.4, 1, 1), e * h.p.x, h.p.y, h.p.z)); }

  // Racing number.
  const sides = [], N23 = roundel(23), back = roundel(23); back.center.set(.5, .5); back.rotation = PI; for (const d of [decal(S, N23, 'top', 0, -1.33, .52, .52, .003), decal(S, N23, 'side', -.07, .435, .40, .40, .003), decal(S, back, 'top', 0, 1.66, .46, .46, .003)]) { sides.push(...d.children); body.add(d); }
  // Doors: cut out along the shut lines with the side of the windscreen. They reach in to the cockpit.
  const D = new Doors(new Map([[M.inside, '#1b1c21'], [M.mesh, '#08090b'], [satin, '#101114'], [M.gloss, '#0b0c0e'], [M.steel, '#aeb4be'], [M.silver, '#dfe3ea'], [chrome, '#dfe3ea']])), way = new T.CatmullRomCurve3(shut.map(([z, u]) => V(z, u, 0)), false, 'catmullrom', .2).getPoints(80), low = outline(way.map(q => S.surf(q.x, q.y)), [-.06, .42], true), inX = p => hole(clamp(p.z, C0 + .02, C1 - .02)) * .985;
  knife(P, D, [...seenFrom(low), [.31, 1.2], [-.40, 1.2]], DX); walls(D, low, [{}, { m: M.paint, w: .003, d: .035 }, { m: '#1b1c21', w: .03, x: p => max(inX(p), .60) }], -1); walls(P, low, [{}, { m: M.paint, w: 0, d: .05 }, { m: M.paint, w: .016, d: .052, up: 1 }, { m: M.inside, w: .03, x: inX }], 1); seal(P, M.matte, low, { w: .017, d: .05 }); join(P, cabin);
  both(e => { D.add('#a5141c', soften(new T.SphereGeometry(1, 14, 8)).scale(.022, .10, .20), e * .583, .44, 0); D.tube('#c98a4a', [[e * .575, .56, -.16], [e * .545, .545, -.09], [e * .545, .545, 0], [e * .575, .56, .07]], .010, 8); D.box('#dfe3ea', .02, .03, .012, e * .74, .45, .30); D.box('#1b1c21', .012, .42, .27, e * .594, .42, -.30); });
  P.build(body); const doors = D.hang(body, V(.86, .42, -.43), (v, o) => o.set(0, 1.28 * v, 0)); [1, 2].forEach(i => doors.leaf[i === 1 ? 1 : 0].add(sides[i])); for (const m of [sides[1], sides[2]]) m.position.copy(m.parent.position).negate();

  // Wheels: a cast five-spoke star with a polished lip and a three-eared nut, a brake behind it, and a tall round-shouldered tyre.
  const wheels = []; for (const [w, x, r, wide] of [[FRONT, .762, .345, .245], [REAR, .765, .39, .33]]) for (const e of [-1, 1]) {
    const steer = new T.Group(), hub = new T.Group(), Q = new Parts(), h = wide / 2, R = r * .635, turn = q => q.rotateZ(-PI / 2).rotateY(e < 0 ? PI : 0), dish = q => -.030 * sin(PI * clamp((q / R - .2) / .8, 0, 1)) - .012;
    steer.position.set(e * x, r, w.z);
    const half = [[R * .97, h * .80], [R * 1.05, h * .93], [r * .76, h * 1.0], [r * .80, h * 1.015], [r * .82, h * 1.0], [r * .90, h * .97], [r * .955, h * .88], [r * .985, h * .77]], tread = [...Array(5)].flatMap((_, i) => { const c = (i - 2) * h * .30, g = h * .035; return i === 4 ? [] : [[r, c + g], [r, c + h * .30 - g], [r - .009, c + h * .30 - g * .8], [r - .009, c + h * .30 + g * .8]]; });
    Q.add(M.tyre, turn(lathe([...half.map(([a, b]) => [a, -b]), [r, -h * .68], ...tread.map(([a, b]) => [a, b]), [r, h * .68], ...half.slice().reverse()], 46)));
    Q.add(chrome, turn(disc([[R * .93, h * .55], [R * .955, h * .80], [R * 1.0, h * .87], [R * 1.035, h * .90], [R * 1.05, h * .86]], 56))); Q.add(satin, turn(disc([[R * .90, -h], [R * .90, h * .5], [R * .93, h * .56]], 48)));
    const star = new T.Shape(); star.absarc(0, 0, R * .92, 0, TAU); for (let k = 0; k < 5; k++) { const o = new T.Path(), n = 20; for (let i = 0; i < n; i++) { const t = i / n * TAU, c = cos(t), s = sin(t), a = sign(c) * abs(c) ** .62, b = sign(s) * abs(s) ** .62, q = R * mix(.44, .845, .5 + b * .5), f = (k + .5) / 5 * TAU + PI / 2 + a * mix(.17, .475, .5 + b * .5); o[i ? 'lineTo' : 'moveTo'](cos(f) * q, sin(f) * q); } star.holes.push(o); }
    const cast = new T.ExtrudeGeometry(star, { depth: .022, bevelEnabled: true, bevelThickness: .012, bevelSize: .011, bevelSegments: 2, curveSegments: 40 }).translate(0, 0, h * .80 - .022).rotateY(PI / 2), cp = cast.attributes.position; for (let i = 0; i < cp.count; i++) cp.setX(i, cp.getX(i) + dish(hypot(cp.getY(i), cp.getZ(i)))); Q.add(magnesium, soften(cast, .9).rotateY(e < 0 ? PI : 0));
    Q.add(magnesium, turn(lathe([[R * .36, h * .80 - .012], [R * .33, h * .80 + .010], [R * .22, h * .80 + .018]], 36))); Q.add(M.silver, turn(lathe([[R * .24, h * .80 + .012], [R * .23, h * .80 + .026], [R * .15, h * .80 + .034], [R * .13, h * .80 + .052], [R * .09, h * .80 + .060], [0, h * .80 + .061]], 30)));
    for (let k = 0; k < 3; k++) Q.add(M.silver, soften(new T.SphereGeometry(1, 12, 8)).scale(.009, R * .17, R * .065).translate(e * (h * .80 + .036), R * .24, 0).rotateX(k * TAU / 3 + .4));
    Q.add(M.steel, turn(disc([[R * .30, h * .30], [R * .80, h * .30], [R * .80, h * .22], [R * .3, h * .22]], 44))); Q.add(M.matte, turn(disc([[0, h * .42], [R * .28, h * .42], [R * .34, h * .30], [R * .9, h * .02], [R * .9, -h * .1]], 32)));
    Q.build(hub); const cal = new T.Mesh(soften(new T.BoxGeometry(.05, R * .62, R * .30, 1, 1, 1)), M.steel); cal.position.set(e * h * .30, R * .10, R * .62 * (w === FRONT ? 1 : -1)); steer.add(cal, hub); g.add(steer); wheels.push({ steer, w: hub, front: w === FRONT, r });
  }

  // Atlas on the left, his passenger on the right, Gertie on the deck behind them.
  const team = crew(body, .6, [[-.27, -.07, .10], [.27, -.07, .10]], [0, .725, .84], .56);
  // How a friend gets in: see boarding.js.
  doors.finish(); const climb = { stand: [1.14, .34, .7], time: 1.1, early: .75, first: 'L', turn: -.8, hip: [[.34, .82, .50, .14, .5, -.2, -.1], [.6, .48, .43, .1, .2, -.15, -.1], [.8, .30, .38, .1, .05, -.05, 0]], L: [[0, .34, .42, .20, -.2, .16, .35], [.80, 1]], R: [[.38, .88, .20]], hand: [[0, .36, 'R', .74, .71, .16, 1], [.24, .56, 'L', .56, .88, .28]] };
  g.userData = { body, wheels, paint: M.paint, tyre: M.tyre, tail: M.tail, rev: M.rev, blink: M.blink, ...team, wheel, door: V(.45, .55, .1), doors, way: climb, view: { r: 5.3, h: 1.9, y: .3, zoom: .6, py: .45 } };
  return g;
}
