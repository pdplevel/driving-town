// Doors for the cars, and the scenes in which a friend gets in and out.
import * as T from './lib/three.module.min.js';
import { Parts, V, clamp, mix, ease } from './loft.js';
const { sin, cos, abs, min, max, PI, hypot, sqrt, sign, acos, atan2 } = Math;

// ======== Doors ========
// Leaves out points that a straight line passes within e of.
const lean = (l, e) => { const at = l.map(o => o.p || V(o[0], o[1], 0)), d = V(), w = V(), far = (a, b) => { let best = 0, k = -1; d.subVectors(at[b], at[a]).normalize(); for (let i = a + 1; i < b; i++) { w.subVectors(at[i], at[a]); const q = w.addScaledVector(d, -w.dot(d)).length(); if (q > best) { best = q; k = i; } } return best > e ? [...far(a, k), ...far(k, b).slice(1)] : [l[a], l[b]]; }; return far(0, l.length - 1); };
// A door is cut out of a finished body with a knife, so a closed car keeps exactly the same surface. The outline is a path of { p, n } on the outer skin of the right side; the left side mirrors it. mid = [z, y] is a point inside. An open path leaves one side free, where a window begins.
export function outline(spots, mid, open = false) {
  spots = lean(spots, .001);
  const l = spots.map(o => ({ p: o.p.clone(), n: o.n.clone(), alt: o.alt })), N = l.length, k = i => open ? clamp(i, 0, N - 1) : (i + N) % N; let vote = 0; for (const o of l) o.in = V();
  l.forEach((o, i) => { const t = l[k(i + 1)].p.clone().sub(l[k(i - 1)].p).setX(0).normalize(); o.in.set(0, t.z, -t.y); vote += o.in.y * (mid[1] - o.p.y) + o.in.z * (mid[0] - o.p.z); }); if (vote < 0) for (const o of l) o.in.negate(); l.open = open; return l; // in points to the middle of the door, seen from the side.
}
export const seenFrom = (loop, inset = 0) => loop.map(o => [o.p.z + o.in.z * inset, o.p.y + o.in.y * inset]);
const inside = (poly, z, y) => { let s = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if (b > y !== d > y && z < (c - a) * (y - b) / (d - b) + a) s = !s; } return s; };
// Splits an outline into convex pieces.
function convex(poly) {
  let area = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; }); if (area < 0) poly = poly.slice().reverse(); const list = T.ShapeUtils.triangulateShape(poly.map(p => new T.Vector2(...p)), []).map(t => t.slice()), turn = (a, b, c) => { const [p, q, r] = [a, b, c].map(i => poly[i]); return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]); };
  for (const t of list) if (turn(...t) < 0) t.reverse(); for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const A = list[i], B = list[j]; let made = null; for (let k = 0; k < A.length && !made; k++) { const a = A[k], b = A[(k + 1) % A.length], m = B.indexOf(b); if (m < 0 || B[(m + 1) % B.length] !== a) continue; const r = [...A.slice(k + 1), ...A.slice(0, k + 1)], s = [...B.slice(m + 1), ...B.slice(0, m + 1)]; const w = [...r, ...s.slice(1, -1)]; if (w.every((_, i) => turn(w[i], w[(i + 1) % w.length], w[(i + 2) % w.length]) >= -1e-12)) made = w; } if (made) { list[i] = made; list.splice(j, 1); j = i; } }
  return list.map(t => t.map(i => poly[i]));
}
// Moves everything in P that lies inside the outline [z, y] and further out than x0 into D (or away, if D is null). Triangles on the edge are split.
export function knife(P, D, poly, x0 = .3, only = null) {
  poly = lean(poly, .0007); const pieces = convex(poly), Z = poly.map(p => p[0]), Y = poly.map(p => p[1]), box = [min(...Z), max(...Z), min(...Y), max(...Y)], side = (a, b, z, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (z - a[0]);
  const meets = q => { for (let k = 0; k < 3; k++) { const [az, ay] = q[k].c, [bz, by] = q[(k + 1) % 3].c; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if (max(a[0], b[0]) < min(az, bz) || min(a[0], b[0]) > max(az, bz) || max(a[1], b[1]) < min(ay, by) || min(a[1], b[1]) > max(ay, by)) continue; if (side(a, b, az, ay) * side(a, b, bz, by) <= 0 && side([az, ay], [bz, by], ...a) * side([az, ay], [bz, by], ...b) <= 0) return true; } } return false; };
  const between = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize(), c: [mix(a.c[0], b.c[0], t), mix(a.c[1], b.c[1], t)] });
  const split = (q, a, b) => { const I = [], O = []; q.forEach((v, i) => { const w = q[(i + 1) % q.length], d = side(a, b, ...v.c), e = side(a, b, ...w.c); (d >= 0 ? I : O).push(v); if (d >= 0 !== e >= 0) { const m = between(v, w, d / (d - e)); I.push(m); O.push(m); } }); return [I, O]; };
  const apart = (r, c) => { for (let k = 0; k < c.length; k++) { const a = c[k], b = c[(k + 1) % c.length]; if (r.every(v => side(a, b, ...v.c) <= 1e-9)) return true; } let w = 0; r.forEach((v, i) => { const q = r[(i + 1) % r.length].c; w += v.c[0] * q[1] - q[0] * v.c[1]; }); w = abs(w) < 1e-9 ? 0 : sign(w); if (w) for (let k = 0; k < r.length; k++) { const a = r[k].c, b = r[(k + 1) % r.length].c; if (c.every(q => w * side(a, b, ...q) <= 1e-9)) return true; } return false; };
  for (const [mat, l] of [...P.by]) {
    if (only && !only.includes(mat)) continue; const keep = { p: [], n: [] }, put = (to, q) => { for (let i = 1; i + 1 < q.length; i++) { const t = [q[0], q[i], q[i + 1]]; if (t[1].p.clone().sub(t[0].p).cross(t[2].p.clone().sub(t[0].p)).lengthSq() < 1e-18) continue; if (to) to.tri(mat, ...t.map(v => v.p), ...t.map(v => v.n)); else for (const v of t) { keep.p.push(v.p.x, v.p.y, v.p.z); keep.n.push(v.n.x, v.n.y, v.n.z); } } };
    const deal = q => { // The part nearer to the middle of the car than x0 stays.
      if (!D && q.every(v => abs(v.p.x) >= x0)) return; const ins = [], out = []; q.forEach((v, i) => { const w = q[(i + 1) % q.length], d = abs(v.p.x) - x0, e = abs(w.p.x) - x0; (d >= 0 ? out : ins).push(v); if (d >= 0 !== e >= 0) { const m = between(v, w, d / (d - e)); ins.push(m); out.push(m); } }); if (ins.length > 2) put(null, ins); if (D && out.length > 2) put(D, out); };
    const { p, n } = l; for (let i = 0; i < p.length; i += 9) {
      const zs = [p[i + 2], p[i + 5], p[i + 8]], ys = [p[i + 1], p[i + 4], p[i + 7]], stay = () => { for (let k = i; k < i + 9; k++) { keep.p.push(p[k]); keep.n.push(n[k]); } };
      if (max(abs(p[i]), abs(p[i + 3]), abs(p[i + 6])) <= x0 || max(...zs) <= box[0] || min(...zs) >= box[1] || max(...ys) <= box[2] || min(...ys) >= box[3]) { stay(); continue; }
      const q = [0, 3, 6].map(k => ({ p: V(p[i + k], p[i + k + 1], p[i + k + 2]), n: V(n[i + k], n[i + k + 1], n[i + k + 2]), c: [p[i + k + 2], p[i + k + 1]] }));
      if (!meets(q)) { const m = [0, 1].map(k => (q[0].c[k] + q[1].c[k] + q[2].c[k]) / 3); if (!inside(poly, ...m)) stay(); else deal(q); continue; }
      let out = [q]; for (const c of pieces) { const next = []; for (let r of out) { if (apart(r, c)) { next.push(r); continue; } for (let k = 0; k < c.length && r.length > 2; k++) { const [I, O] = split(r, c[k], c[(k + 1) % c.length]); if (O.length > 2) next.push(O); r = I; } if (r.length > 2) deal(r); } out = next; } for (const r of out) put(null, r);
    }
    if (keep.p.length) { l.p = keep.p; l.n = keep.n; } else P.by.delete(mat);
  }
}
// Collects the parts of both doors: what lies at x < 0 goes to the left door. plain maps materials to colours of one shared material, to save draws.
export class Doors extends Parts {
  constructor(plain = new Map()) { super(); this.side = [new Parts(), new Parts()]; this.plain = plain; this.trim = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: T.DoubleSide }); this.tint = [[], []]; }
  tri(mat, a, b, c, na, nb, nc) { const i = a.x + b.x + c.x < 0 ? 0 : 1; let col = this.plain.get(mat); if (typeof mat === 'string') col = mat; if (col) { const k = this.memo ||= new Map(); if (!k.has(col)) k.set(col, new T.Color(col)); const q = k.get(col); for (let j = 0; j < 3; j++) this.tint[i].push(q.r, q.g, q.b); mat = this.trim; } this.side[i].tri(mat, a, b, c, na, nb, nc); }
  // Hangs the doors in the body. more = other hung parts that move along, such as a step.
  // hinge is on the right side. swing(v, o) turns o, the right door, when v goes from 0 (shut) to 1.
  hang(body, hinge, swing, more = []) {
    const leaf = this.side.map((P, i) => { const e = i ? 1 : -1, g = new T.Group(); g.position.set(hinge.x * e, hinge.y, hinge.z); g.rotation.order = 'YZX'; P.build(g, V(-hinge.x * e, -hinge.y, -hinge.z)); for (const m of g.children) if (m.material === this.trim) m.geometry.setAttribute('color', new T.Float32BufferAttribute(this.tint[i], 3)); if (g.children.length) body.add(g); return g; }), turn = new T.Euler(0, 0, 0, 'YZX'), own = leaf.map(g => g.children.slice()), shell = [];
    // set(side, v): side 1 is the passenger's door on the right, -1 the driver's. at(side, p) is where a point of the shut door is now.
    
    return { leaf, open: [-1, -1], shut: false, set(s, v) {
      const i = s < 0 ? 0 : 1; if (this.open[i] === v) return; this.open[i] = v; turn.set(0, 0, 0); swing(v, turn); leaf[i].rotation.set(turn.x, i ? turn.y : -turn.y, i ? turn.z : -turn.z, 'YZX'); for (const m of more) m.set(s, v);
      const shut = this.open[0] === 0 && this.open[1] === 0; if (shell.length && shut !== this.shut) { this.shut = shut; for (const l of own) for (const m of l) m.visible = !shut; for (const o of shell) { o.mesh.visible = shut || o.from > 0; o.mesh.geometry.setDrawRange(0, shut ? Infinity : o.from); } }
    }, at(s, p, to = V()) { const g = leaf[s < 0 ? 0 : 1]; g.updateMatrix(); return to.copy(p).sub(g.position).applyMatrix4(g.matrix); },
    // Call when the body is complete. Shut doors are then drawn as a part of the body, so they cost no extra draws; the hung parts show only while a door is open.
    finish() {
      for (const m of more) m.finish(); for (const s of [1, -1]) this.set(s, 0);
      const add = (a, b, q) => { for (const k in a.attributes) { const x = a.attributes[k], y = b.attributes[k], l = new Float32Array(x.array.length + y.array.length); l.set(x.array); l.set(y.array, x.array.length); const n = new T.BufferAttribute(l, x.itemSize); if (k === 'position' || k === 'normal') { const v = V(), N = new T.Matrix3().getNormalMatrix(q); for (let i = x.count; i < n.count; i++) { v.fromBufferAttribute(n, i); k === 'normal' ? v.applyMatrix3(N).normalize() : v.applyMatrix4(q); n.setXYZ(i, v.x, v.y, v.z); } } a.setAttribute(k, n); } a.boundingSphere = a.boundingBox = null; };
      own.forEach((l, i) => { const g = leaf[i]; g.updateMatrix(); for (const m of l) { const like = o => o.isMesh && o.material === m.material && !o.geometry.index && o.position.lengthSq() === 0 && Object.keys(m.geometry.attributes).every(k => o.geometry.attributes[k]) && Object.keys(o.geometry.attributes).length === Object.keys(m.geometry.attributes).length; m.updateMatrix(); const q = g.matrix.clone().multiply(m.matrix); let o = shell.find(o => like(o.mesh))?.mesh || body.children.find(like); if (!o) { o = m.clone(); o.position.set(0, 0, 0); o.geometry = new T.BufferGeometry(); for (const [k, a] of Object.entries(m.geometry.attributes)) o.geometry.setAttribute(k, new T.BufferAttribute(new Float32Array(0), a.itemSize)); body.add(o); } if (!shell.some(e => e.mesh === o)) shell.push({ mesh: o, from: o.geometry.attributes.position.count }); add(o.geometry, m.geometry, q); } });
      this.open[0] = this.open[1] = -1; for (const s of [1, -1]) this.set(s, 0); return this;
    } };
  }
}
// Walls that follow the outline, for the edge of a door (face -1) or the opening it leaves (face 1). Each row: { m: material of the wall up to this row, or two, the second for spots marked alt, w: distance towards the middle, d: depth below the skin or x: a fixed x, up: 1 for a face that looks out, -1 in }.
const rowAt = (loop, r) => loop.map(o => { const p = o.p.clone().addScaledVector(o.in, r.w || 0); r.x != null ? p.x = min(p.x, typeof r.x === 'function' ? r.x(p) : r.x) : p.x -= r.d || 0; return p; });
export function walls(P, loop, rows, face, opt) {
  const N = loop.length, S = loop.open ? N - 1 : N, k = i => loop.open ? clamp(i, 0, N - 1) : (i + N) % N; let A = rowAt(loop, rows[0]);
  for (const r of rows.slice(1)) { const B = rowAt(loop, r), L = A, n = loop.map((o, i) => { const t = L[k(i + 1)].clone().sub(L[k(i - 1)]).add(B[k(i + 1)]).sub(B[k(i - 1)]), m = t.cross(B[i].clone().sub(L[i])).normalize(), h = r.up ? V(r.up, 0, 0) : o.in.clone().multiplyScalar(face); if (m.lengthSq() < .5) m.copy(h); return m.dot(h) < 0 ? m.negate() : m; }); const mat = i => Array.isArray(r.m) ? r.m[loop[i].alt && loop[k(i + 1)].alt ? 1 : 0] : r.m; for (let i = 0; i < S;) { let j = i + 1; while (j < S && mat(j) === mat(i)) j++; const from = i, len = j - i; P.grid(mat(i), (a, b) => { const q = k(from + Math.round(a * len)); return { p: b ? B[q] : L[q], n: n[q] }; }, len, 1, opt); i = j; } A = B; }
  return A;
}
// Fills the inside of a loop of points, bulging to x at the middle c = [y, z].
export function fill(P, mat, edge, x, [y, z], face = -1, rings = 3, bulge = 2) { const N = edge.length, mid = V(x, y, z); P.grid(mat, (a, b) => { const e = edge[Math.round(a * N) % N], p = mid.clone().lerp(e, b); p.x = mix(x, e.x, b ** bulge); return { p, n: V(face, 0, 0) }; }, N, rings); }
// A round rubber seal along the outline.
export function seal(P, mat, loop, row, r = .006) { const pts = rowAt(loop, row), N = pts.length, S = loop.open ? N - 1 : N; P.grid(mat, (a, b) => { const i = Math.round(a * S) % N, k = b * 2 * PI, n = loop[i].in.clone().multiplyScalar(cos(k)).setX(sin(k)); return { p: pts[i].clone().addScaledVector(n, r), n }; }, S, 4); }
// Adds everything in Q to P.
export const join = (P, Q) => { for (const [m, l] of Q.by) { const o = P.by.get(m); if (!o) P.by.set(m, l); else { for (const k of ['p', 'n']) for (const v of l[k]) o[k].push(v); } } };

// ======== Getting in and out ========
// Each car tells in userData.way how a friend climbs in. Metres in the car's space: x to the right, z to the back, y up; angles: 0 looks ahead, + turns to the left.
//   stand: [x, z, turn] where he stands before the open door    time: seconds for the climb    early: how long before he arrives the door starts to open    balance: how far he holds his arms out    first: 'L' or 'R', the foot that goes in first    turn: factor for the angles on the way out
//   hip: [time 0..1, x, y, z, turn, lean along x, lean along z]   L, R: steps of a foot [from, to, x, y, z, lift, turn], or [from, to, lift] for the last one, to where it rests when he sits
//   hand: [from, to, which 'L' or 'R', x, y, z, 1 if the point is on the door]
const OUTSIDE = .82, HIP = .72, UP = V(0, 1, 0), clear = (o, v = 0) => { for (const k in o) o[k] = v; };
const swell = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));
// The value of channel c at time t, on a smooth curve through the keys.
function along(keys, t, c) {
  const n = keys.length; if (t <= keys[0][0]) return keys[0][c]; if (t >= keys[n - 1][0]) return keys[n - 1][c]; let i = 0; while (keys[i + 1][0] < t) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, slope = j => { if (j <= 0 || j >= n - 1) return 0; const l = (keys[j][c] - keys[j - 1][c]) / (keys[j][0] - keys[j - 1][0]), r = (keys[j + 1][c] - keys[j][c]) / (keys[j + 1][0] - keys[j][0]); return l * r <= 0 ? 0 : 2 * l * r / (l + r); }, p = slope(i), q = slope(i + 1);
  const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * p + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * h * q;
}
// A door that opens by itself: it swings a little too far and comes back. It shuts faster and faster.
const swingOpen = t => t <= 0 ? 0 : 1 - Math.exp(-8.5 * t) * (cos(8 * t) + 1.06 * sin(8 * t)), swingShut = t => t <= 0 ? 1 : t >= SHUT ? 0 : 1 - ease(t / SHUT * .5) * 2 * (.35 + .65 * t / SHUT), SHUT = .46;

// The limbs of a figure, moved by where the hips, feet and hands should be. Works for figures with and without knees and elbows.
class Body {
  constructor(f) {
    const u = f.userData, b = u.bones; this.f = f; this.b = b; this.head = u.head; this.legs = [u.A, u.B]; this.arms = [u.L, u.R]; this.shins = b ? [b.shinL, b.shinR] : null; this.soles = b ? [b.footL, b.footR] : null; this.fores = b ? [b.foreL, b.foreR] : null;
    this.hipX = u.B.position.x; if (b) { const len = o => o.position.length(); this.thigh = len(b.shinL); this.ankle = b.root.position.y + b.legL.position.y + b.shinL.position.y + b.footL.position.y; this.shin = len(b.footL); this.upper = len(b.foreL); this.fore = len(b.handL) + .07; this.rest = b.root.position.clone(); } else { this.thigh = this.shin = .27; this.ankle = HIP - .54; }
    this.reach = this.thigh + this.shin;
  }
}
const q0 = new T.Quaternion(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), qUp = new T.Quaternion(), m0 = new T.Matrix4(), m1 = new T.Matrix4(), e0 = new T.Euler(), vx = V(), vy = V(), vz = V(), va = V(), vb = V(), vc = V(), vd = V(), ve = V();
// Points the limb o (hanging down its own -y) so that its end, after a joint, lies at d. Lengths a and b, pole = where the knee or elbow goes. back = 1 for a knee, -1 for an elbow. Returns how far the joint bends.
function reach(o, d, a, b, pole, back, w) {
  const L = clamp(d.length(), abs(a - b) + .02, (a + b) * .9995); vx.copy(d).normalize(); vy.copy(pole).addScaledVector(vx, -pole.dot(vx)); if (vy.lengthSq() < 1e-8) vy.set(0, 0, -1); vy.normalize(); const k = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1);
  va.copy(vx).multiplyScalar(k).addScaledVector(vy, sqrt(1 - k * k)); /* upper part */ vz.copy(vy).addScaledVector(va, -vy.dot(va)).normalize().multiplyScalar(-back); vy.copy(va).negate(); vx.crossVectors(vy, vz); q3.setFromRotationMatrix(m0.makeBasis(vx, vy, vz)); o.quaternion.slerp(q3, w); return PI - acos(clamp((a * a + b * b - L * L) / (2 * a * b), -1, 1));
}

// on(name, data) is called when something happens: 'look' he has seen the car, 'open' the door starts to open, 'step' { y, metal } a foot comes down, 'seat' he sits, 'close' the door starts to shut, 'shut', 'smile' they look at each other, 'out' he stands outside, 'end'.
export function makeBoarding(on = () => {}) {
  const A = V(), B = V(), C = V(), D = V(), hip = V(), P = V(), S = V(), N = 40, dist = new Float32Array(N + 1), bodies = new Map();
  const feet = [0, 1].map(() => ({ from: V(), p: V(), sit: V(), lag: V(), rest: 0, yaw: 0, from_yaw: 0, tip: 0, down: true, soft: 0 })), hand = [0, 1].map(() => ({ p: V(), w: 0 })), sum = [0, 0], mine = { head: 0 }, ease2 = { swing: 0, bent: 0, wide: 0 };
  let car = null, u, body, way, f, mode = '', t = 0, dt0 = .2, steps = 5, walkT = 1, length = 2, last = 1, W = 0, s0, s1, startYaw, endYaw, curbX, curbY, farX, farY, said, T0, T1, T2, T3, T4, seat = V(), keys = [], goal = V(), goalYaw = 0, tail = 0, held = 0, wasPlayer = 0;
  const me = { on: false, feet, get mode() { return mode; }, get time() { return t; }, get total() { return T4; }, get left() { return me.on ? max(0, T4 - t) : 0; }, get friend() { return f; }, get car() { return car; },
    // True while a roof that opens should be up.
    get wide() { return me.on && (mode === 'in' ? t > T1 - .75 && t < T2 : mode === 'out' && t < T1); } };
  const say = (k, d) => { if (!said[k]) { said[k] = true; on(k, d); } };
  // ---- The way over the ground: a curve A B C D, measured so that he keeps his speed.
  const spot = (k, to) => { const q = 1 - k, a = q * q * q, b = 3 * q * q * k, c = 3 * q * k * k, d = k * k * k; return to.set(A.x * a + B.x * b + C.x * c + D.x * d, 0, A.z * a + B.z * b + C.z * c + D.z * d); };
  const measure = () => { dist[0] = 0; spot(0, va); for (let i = 1; i <= N; i++) { spot(i / N, vb); dist[i] = dist[i - 1] + va.distanceTo(vb); va.copy(vb); } length = dist[N]; };
  const part = d => { d = clamp(d, 0, length); let i = 0; while (i < N - 1 && dist[i + 1] < d) i++; return (i + (d - dist[i]) / max(1e-6, dist[i + 1] - dist[i])) / N; };
  const heading = d => { const k = part(d + .12), h = .02; spot(clamp(k - h, 0, 1), va); spot(clamp(k + h, 0, 1), vb); return atan2(va.x - vb.x, va.z - vb.z); };
  const near = (a, to) => { while (a - to > PI) a -= 2 * PI; while (a - to < -PI) a += 2 * PI; return a; };
  const facing = d => { const h = near(heading(d), (startYaw + endYaw) / 2), a = ease(d / .5), b = ease((length - d) / min(.75, length * .45)); let y = mix(near(startYaw, h), h, a); return mix(near(endYaw, y), y, b); };
  const pace = k => { k = clamp(k, 0, 1); const a = .22, b = .72, v = 1 / (1 - a / 2 - (1 - b) / 2); return k < a ? v * k * k / (2 * a) : k < b ? v * (k - a / 2) : 1 - v * (1 - k) * (1 - k) / (2 * (1 - b)); }; // Share of the way after share k of the time.
  const ground = x => x < 0 ? mix(0, farY, ease((farX - x + .04) / .08)) : mix(0, curbY, ease((x - curbX + .04) / .08));
  const plan = () => { measure(); const far = clamp((length - 2.4) / 3, 0, 1); steps = max(3, Math.round(length / (.44 + .16 * far))); dt0 = .2 - .03 * far; walkT = steps * dt0; };
  const plant = (i, k, to) => { const d = length * pace((k + .5) * dt0 / walkT), y = facing(d); spot(part(d), to); const e = (i ? 1 : -1) * me.fig.hipX * f.scale.x; to.x += cos(y) * e; to.z -= sin(y) * e; to.y = ground(to.x); return y; };
  // Feet and hips while he walks. w = seconds since he set off.
  function walk(w) {
    const k = w / dt0, n = Math.floor(k), d = length * pace(w / walkT); spot(part(d), P); P.yaw = facing(d); 
    for (let i = 0; i < 2; i++) { const F = feet[i], end = steps + (i === last ? 0 : tail); let j = max(1, n + 1); if ((steps - j & 1) !== (i === last ? 0 : 1)) j++; /* the next step of this foot */ const swing = k >= j - 1 && j <= end; if (!swing) j -= 2; if (j > end) j = end - (end - steps + (i === last ? 0 : 1) & 1); const put = (q, to) => q < 1 ? (to.copy(F.from), F.from_yaw) : plant(i, q, to);
      if (swing) { const a = clamp(k - (j - 1), 0, 1), h = ease(a), p = put(j - 2, va.set(0, 0, 0) && vc), q = put(j, vd); F.p.lerpVectors(vc, vd, h); F.p.y = mix(vc.y, vd.y, ease(a * 1.5)) + sin(PI * a) * (.075 + .05 * abs(vd.y - vc.y)); F.yaw = mix(p, near(q, p), h); F.tip = .55 * (1 - ease(a * 2.2)) - .18 * swell(a, .45, .8, .9, 1.0); F.down = false; }
      else { F.yaw = put(j, F.p); F.tip = 0; if (!F.down) { F.down = true; on('step', { y: F.p.y, metal: false }); } }
    }
    const a = clamp(k - n, 0, 1), go = w >= 0 && k < steps ? 1 : 0; P.y = mix(min(feet[0].p.y, feet[1].p.y), max(ground(P.x), min(feet[0].p.y, feet[1].p.y)), .5); P.lift = -.02 * go; P.lean = .10 * go * sin(PI * clamp(w / walkT, 0, 1)); const o = (steps - n - 1 & 1) === 0 ? last : 1 - last; P.swing = cos(PI * a) * (o ? 1 : -1) * go;
  }
  // Feet, hands and hips while he climbs. c = 0 outside, 1 seated. gain = how much of the walk still counts.
  function climb(c, out) {
    const turn = out ? way.turn ?? 1 : 1; P.set(along(keys, c, 1), along(keys, c, 2), along(keys, c, 3)); P.yaw = along(keys, c, 4) * turn; P.lx = along(keys, c, 5); P.lz = along(keys, c, 6); P.wide = (way.balance || 0) * swell(c, .1, .3, .7, .9);
    for (let i = 0; i < 2; i++) { const F = feet[i], list = i ? way.R : way.L; vc.copy(F.from); let yaw = F.from_yaw, moving = false, tip = 0, soft = 0; for (const m of list) { if (c <= m[0]) break; const sit = m.length < 4; if (sit) vd.copy(F.sit); else vd.set(m[2], m[3], m[4]); const y = sit ? 0 : m[6] * turn, a = clamp((c - m[0]) / (m[1] - m[0]), 0, 1), g = ease(a), up = sit ? m[2] || .08 : m[5]; const y0 = vc.y; vc.lerp(vd, g); vc.y = mix(y0, vd.y, vd.y > y0 ? ease(a * 1.6) : ease(a * 1.6 - .6)) + up * sin(PI * a); yaw = mix(yaw, near(y, yaw), g); if (a < 1) { moving = true; tip = .5 * (1 - ease(a * 2.5)); } if (sit) soft = g; } F.p.copy(vc); F.yaw = yaw; F.tip = tip; F.soft = soft; if (moving) F.down = false; else if (!F.down) { F.down = true; if (soft < .5) on('step', { y: F.p.y, metal: F.p.x < 1.25 && F.p.y > .2 }); } }
    sum[0] = sum[1] = 0; for (let i = 0; i < 2; i++) hand[i].w = 0; for (const m of way.hand || []) { const i = m[2] === 'L' ? 0 : 1, w = swell(c, max(0, m[0] - .14), max(.14, m[0] + .06), m[1] - .08, m[1] + .14); if (w <= 0) continue; va.set(m[3], m[4], m[5]); if (m[6]) u.doors.at(1, va, va); hand[i].p.lerp(va, w / (w + sum[i])); sum[i] += w; hand[i].w = max(hand[i].w, w); }
  }
  // Puts the figure together. in = 0 upright in the world, 1 upright in the car.
  function pose(inside, w) {
    const g = me.fig, s = f.scale.x, b = g.b; qUp.copy(car.quaternion).invert().multiply(q0.setFromAxisAngle(UP, car.rotation.y)).slerp(q0.identity(), inside); vb.set(0, 1, 0).applyQuaternion(qUp);
    const lx = P.lx || 0, lz = P.lz || 0, l = hypot(lx, lz); q1.setFromAxisAngle(UP, P.yaw); if (l > 1e-4) { q2.setFromAxisAngle(va.set(lz / l, 0, -lx / l), l); q1.premultiply(q2); } q1.premultiply(qUp);
    // Hips: never higher than the legs can reach. A foot that is too far away goes up on its toes.
    let low = 9; for (let i = 0; i < 2; i++) { const F = feet[i], full = g.reach * s * .992; if (F.soft > .4) continue; va.set((i ? 1 : -1) * g.hipX * s, 0, 0).applyQuaternion(q1).add(hip); const dx = va.x - F.p.x, dz = va.z - F.p.z, r2 = dx * dx + dz * dz, need = sqrt(r2 + (va.y - F.p.y - g.ankle * s) ** 2) - full; if (need > 0) F.tip = max(F.tip, clamp(need / (.13 * s), 0, .85)); const y = F.p.y + s * (g.ankle * cos(F.tip) + .10 * sin(max(0, F.tip))) + sqrt(max(.3 * full * full, full * full - r2)) - (va.y - hip.y); low = min(low, y + F.soft * 1.5); } hip.y = min(hip.y, low);
    f.quaternion.copy(q1); f.position.copy(hip).addScaledVector(va.set(0, 1, 0).applyQuaternion(q1), -HIP * s); if (b) { b.root.position.lerp(g.rest, w); b.root.quaternion.slerp(q0.identity(), w); }
    q2.copy(q1).invert();
    for (let i = 0; i < 2; i++) { const F = feet[i], e = i ? 1 : -1, k = w * (1 - F.soft * inside * (F.soft >= 1 ? 1 : .0)), a = max(0, F.tip), leg = g.legs[i];
      q3.setFromAxisAngle(UP, F.yaw); vc.set(0, 0, -1).applyQuaternion(q3); vd.copy(F.p).addScaledVector(vc, s * (.10 * (1 - cos(a)) + g.ankle * sin(a))); vd.y += s * (g.ankle * cos(a) + .10 * sin(a)); // ankle
      vd.sub(hip).applyQuaternion(q2).multiplyScalar(1 / s); vd.x -= e * g.hipX; ve.set(0, 0, -1).applyQuaternion(q3).applyQuaternion(q2); ve.y = 0; ve.normalize().multiplyScalar(.75); ve.z -= .45; ve.x += e * .12; ve.y = .5; // knees go forward and up
      if (!b) { va.copy(vd).normalize(); vz.set(0, 0, 1).addScaledVector(va, -va.z).normalize(); vy.copy(va).negate(); vx.crossVectors(vy, vz); q3.setFromRotationMatrix(m0.makeBasis(vx, vy, vz)); leg.quaternion.slerp(q3, w); continue; }
      const bend = reach(leg, vd, g.thigh, g.shin, ve, 1, w), shin = g.shins[i], foot = g.soles[i]; shin.quaternion.slerp(q0.setFromAxisAngle(va.set(1, 0, 0), -bend), w); q3.setFromEuler(e0.set(-F.tip, F.yaw, 0, 'YXZ')); q0.copy(q1).multiply(leg.quaternion).multiply(shin.quaternion).invert().multiply(q3); foot.quaternion.slerp(q0, w * (1 - F.soft)); }
  }
  // Arms swing against the legs, or a hand holds something.
  function arms(w, swing, bent, dt) {
    const q = min(1, dt * 14); ease2.swing += (swing - ease2.swing) * q; ease2.bent += (bent - ease2.bent) * q; ease2.wide += ((P.wide || 0) - ease2.wide) * q; swing = ease2.swing; bent = ease2.bent;
    const g = me.fig, b = g.b, s = f.scale.x; if (b) { b.spine.quaternion.slerp(q0.setFromEuler(e0.set(P.bend || 0, -swing * .16, 0, 'XYZ')), w); f.updateMatrix(); b.root.updateMatrix(); b.spine.updateMatrix(); m1.copy(f.matrix).multiply(b.root.matrix).multiply(b.spine.matrix).invert(); } else { f.updateMatrix(); m1.copy(f.matrix).invert(); }
    for (let i = 0; i < 2; i++) { const e = i ? 1 : -1, arm = g.arms[i], H = hand[i]; arm.quaternion.slerp(q0.setFromEuler(e0.set(-e * swing * .75 + .05, 0, e * (.17 + ease2.wide), 'XYZ')), w); if (b) g.fores[i].quaternion.slerp(q0.setFromAxisAngle(va.set(1, 0, 0), .35 + .75 * bent), w);
      if (H.w > .001) { vd.copy(H.p).applyMatrix4(m1).sub(arm.position); const L = vd.length(), full = b ? g.upper + g.fore : .5, k = H.w * w * (1 - ease((L - full * 1.02) / (full * .5))); if (k > .001) { if (b) { const bend = reach(arm, vd, g.upper, g.fore, ve.set(e * .9, -.4, .25), -1, k); g.fores[i].quaternion.slerp(q0.setFromAxisAngle(va.set(1, 0, 0), bend), k); } else { va.copy(vd).normalize(); q0.setFromUnitVectors(vb.set(0, -1, 0), va); arm.quaternion.slerp(q0, k); } } } }
  }
  const turnHead = (g, x, y, w) => { const o = g.userData.head; if (g.userData.bones) { o.rotation.y = mix(o.rotation.y, y, w); o.rotation.x = mix(o.rotation.x, x, w); } else o.rotation.set(x * w, y * w, o.rotation.z); };
  // Turns the head to a point in the car's space.
  function lookAt(x, y, z, w) { va.set(x, y, z).sub(vb.copy(hip).setY(hip.y + .94 * f.scale.x)).applyQuaternion(q1.copy(f.quaternion).invert()); turnHead(f, clamp(atan2(va.y, hypot(va.x, va.z)), -.5, .4), clamp(atan2(-va.x, -va.z), -1.15, 1.15), w); }
  const figure = o => { if (!bodies.has(o)) { o.userData.pose(0, 'stand'); bodies.set(o, new Body(o)); } return bodies.get(o); };
  // Where his feet and hips are when he sits.
  function learn(now) { u.put(f, 1); f.userData.pose(now, 'sit'); s1 = f.scale.x; car.updateMatrixWorld(true); m0.copy(car.matrixWorld).invert(); seat.set(0, HIP, 0).applyMatrix4(f.matrixWorld).applyMatrix4(m0); for (let i = 0; i < 2; i++) { const g = me.fig, o = g.soles ? g.soles[i] : g.legs[i]; vd.set(0, g.soles ? 0 : -.54, 0).applyMatrix4(o.matrixWorld).applyMatrix4(m0); feet[i].sit.copy(vd); feet[i].sit.y -= g.ankle * s1; } const h = way.hip; keys.length = 0; keys.push([0, way.stand[0], HIP * OUTSIDE * .985 + (way.floor || 0), way.stand[1], way.stand[2], 0, 0], ...h, [1, seat.x, seat.y, seat.z, 0, 0, 0]); }
  const setUp = (c, friend, opt) => { car = c; u = c.userData; body = u.body; way = u.way; f = friend; me.fig = figure(f); t = 0; said = {}; W = 0; curbX = opt.curb?.[0] ?? 99; curbY = opt.curb?.[1] ?? 0; farX = opt.far?.[0] ?? -99; farY = opt.far?.[1] ?? 0; me.on = true; held = 0; for (const h of hand) h.w = 0; P.lx = P.lz = P.bend = P.wide = P.swing = 0; clear(ease2); for (const F of feet) { F.down = true; F.soft = F.tip = 0; } };
  const footAt = (i, x, z, yaw, s, to) => { const e = (i ? 1 : -1) * me.fig.hipX * s; to.set(x + cos(yaw) * e, 0, z - sin(yaw) * e); to.y = ground(to.x); };

  // friend walks from where he stands to the open door and climbs in. opt.curb = [x, height]: where a pavement begins, seen from the car. opt.far = the same for the left side: then he crosses the street and goes round the front of the car. opt.wave = seconds he keeps waving first.
  me.in = (c, friend, opt = {}) => {
    const now = opt.now || 0; setUp(c, friend, opt); mode = 'in'; c.updateMatrixWorld(true); m0.copy(c.matrixWorld).invert(); f.updateMatrixWorld(true); hip.setFromMatrixPosition(f.matrixWorld).applyMatrix4(m0); A.set(hip.x, 0, hip.z); if (opt.curb) curbY = opt.curb[1]; vd.set(0, 0, -1).transformDirection(f.matrixWorld).transformDirection(m0); startYaw = atan2(-vd.x, -vd.z); s0 = f.scale.x;
    learn(now); f.scale.setScalar(s0); c.add(f); endYaw = way.stand[2]; D.set(way.stand[0], 0, way.stand[1]); C.set(D.x + .95, 0, D.z + .3); B.copy(A).lerp(C, .45); if (opt.far) { C.set(D.x + 2.1, 0, D.z - 6.2); B.set(-1.5, 0, min(A.z, 0) - 8.2); } last = way.first === 'R' ? 0 : 1; tail = 0; plan(); for (let i = 0; i < 2; i++) { footAt(i, A.x, A.z, startYaw, s0, feet[i].from); feet[i].from_yaw = startYaw; }
    T0 = opt.wave ?? .32; T1 = T0 + walkT; T2 = T1 - .06 + way.time; T3 = T2 - .10 + SHUT; T4 = T3 + .45; me.update(0, now); return T4;
  };
  // friend climbs out and walks to opt.to, a point in the world, where he turns to face opt.turn (in the car's space).
  me.out = (c, friend, opt = {}) => {
    const now = opt.now || 0; setUp(c, friend, opt); mode = 'out'; learn(now); f.userData.mode = 'sit'; s0 = OUTSIDE; hip.copy(seat); c.updateMatrixWorld(true); m0.copy(c.matrixWorld).invert(); D.copy(opt.to).applyMatrix4(m0).setY(0); endYaw = opt.turn ?? PI / 2 - .5; const turn = way.turn ?? 1; startYaw = way.stand[2] * turn; A.set(way.stand[0], 0, way.stand[1]); B.set(A.x + .6, 0, A.z + .15); C.copy(D).lerp(B, .5); if (opt.far) { B.set(A.x + 2.1, 0, A.z - 6.2); C.set(-1.5, 0, min(D.z, 0) - 8.2); } last = way.first === 'R' ? 0 : 1; tail = 1; plan(); if (steps & 1) last = way.first === 'R' ? 1 : 0;
    c.add(f); f.scale.setScalar(s1); goal.copy(opt.to); T0 = .20; T1 = T0 + way.time * .86; T2 = T1 - .08 + walkT; T3 = T2; T4 = T2 + .25; me.update(0, now); return T4;
  };
  // Ends a scene at once, with everyone in the right place.
  me.stop = () => { if (!me.on) return; me.on = false; u.doors.set(1, 0); if (mode === 'in') { u.put(f, 1); f.userData.mode = 'sit'; } else car.parent?.attach(f); };

  // Call after the figures' own pose() and after the car has been placed.
  me.update = (dt, now = 0) => {
    if (!me.on) return; t += dt; const g = me.fig, up = u.body.position.y, side = u.driver.position.x, eyeY = u.driver.position.y + 1.66 * u.driver.scale.y;
    if (mode === 'in') {
      W = ease((t - T0 + .2) / .28); const w = t - T0, cl = clamp((t - (T1 - .06)) / way.time, 0, 1), inside = ease(cl * 1.15); f.scale.setScalar(mix(s0, s1, ease((t - T0 - walkT * .3) / (T2 - T0 - walkT * .3))));
      const open = T1 - (way.early || .6); u.doors.set(1, t < T2 - .10 ? min(1.06, swingOpen(t - open)) : swingShut(t - (T2 - .10))); if (t > .1) say('look'); if (t >= open) say('open');
      if (cl <= 0) { walk(max(0, w)); if (w <= 0) P.y = ground(A.x); hip.set(P.x, P.y, P.z).addScaledVector(vb.set(0, 1, 0).applyQuaternion(qUp.copy(car.quaternion).invert().multiply(q0.setFromAxisAngle(UP, car.rotation.y))), HIP * f.scale.x * .985 + P.lift); if (w <= 0) hip.y = P.y + HIP * f.scale.x; P.lx = -sin(P.yaw) * P.lean; P.lz = -cos(P.yaw) * P.lean; P.bend = 0; }
      else { const yaw = P.yaw; walk(min(w, walkT)); if (!held) { held = 1; for (const F of feet) { F.from.copy(F.p); F.from_yaw = F.yaw; } } P.swing = 0; climb(cl, false); if (cl < .12) P.yaw = mix(yaw, P.yaw, .5); hip.copy(P); hip.y += up * inside; for (const F of feet) if (F.soft) F.p.y += up * inside; P.bend = 0; }
      if (cl >= .9) { say('seat', { hard: 1 }); f.userData.mode = 'sit'; } if (t >= T2 - .10) say('close'); if (t >= T3) say('shut'); if (t >= T3 - .05) say('smile');
      const rest = 1 - ease((t - T2 + .12) / .3); pose(inside, W * rest); arms(W * rest, P.swing || 0, cl > 0 ? .3 : clamp(w / .3, 0, 1), dt); mine.head = swell(t, .02, .22, T4 + .2, T4 + .5); const him = max(ease((t - T2) / .3), 1 - ease((t - T0 - .18) / .4)), k = ease((cl - .1) / .5); lookAt(mix(mix(way.stand[0] - .5, seat.x, k), side, him), mix(mix(.5, seat.y + .5, k), eyeY, him), mix(mix(way.stand[1] - .5, -2, k), u.driver.position.z, him), mine.head);
      if (t >= T4) { u.doors.set(1, 0); u.put(f, 1); mode = 'after'; wasPlayer = t; on('end'); }
    } else if (mode === 'out') {
      const cl = 1 - clamp((t - T0) / (T1 - T0), 0, 1), w = t - (T1 - .08), inside = ease(cl * 1.15); W = ease((t - T0 + .12) / .2) * (1 - ease((t - T2 - .02) / .22)); f.scale.setScalar(mix(s0, s1, ease(cl))); const shutAt = max(T1 + .12, T1 + .12);
      u.doors.set(1, t < shutAt ? min(1.06, swingOpen(t * 1.15)) : swingShut(t - shutAt)); say('open'); if (t >= shutAt) say('close'); if (t >= shutAt + SHUT) say('shut');
      if (!held) { held = 1; for (let i = 0; i < 2; i++) { footAt(i, A.x, A.z, startYaw, OUTSIDE, feet[i].from); feet[i].from_yaw = startYaw; } }
      if (w <= 0 || cl > 0) { climb(cl, true); hip.copy(P); hip.y += up * inside; for (const F of feet) if (F.soft) F.p.y += up * inside; P.swing = 0; if (w > 0) { const yaw = P.yaw; for (const F of feet) F.rest = F.lag.subVectors(F.p, F.from) && F.yaw; walk(w); for (const F of feet) { F.p.add(F.lag); F.yaw += near(F.rest, F.from_yaw) - F.from_yaw; } hip.x += P.x - A.x; hip.z += P.z - A.z; P.yaw = yaw + near(P.yaw, startYaw) - startYaw; P.lx = P.lz = 0; } }
      else { walk(w); hip.set(P.x, P.y, P.z).addScaledVector(vb.set(0, 1, 0).applyQuaternion(qUp.copy(car.quaternion).invert().multiply(q0.setFromAxisAngle(UP, car.rotation.y))), HIP * f.scale.x * .985 + P.lift); P.lx = -sin(P.yaw) * P.lean; P.lz = -cos(P.yaw) * P.lean; }
      if (t >= T2 - .1) f.userData.mode = 'cheer'; pose(inside, W); if (t < T0) hip.y = seat.y + up; arms(W, P.swing || 0, clamp(w / .3, 0, 1) * (1 - ease((w - walkT) / .2)), dt); const h = swell(t, .0, .2, T2 - .3, T2); lookAt(way.stand[0] + 1, .6, way.stand[1] - .6, h);
      if (t >= T2) say('out'); if (t >= T4) { me.on = false; u.doors.set(1, 0); car.parent.attach(f); f.updateMatrixWorld(true); f.rotation.setFromQuaternion(f.quaternion, 'YXZ'); f.rotation.x = f.rotation.z = 0; on('end'); }
    } else if (mode === 'after') { turnHead(f, 0, .75, 1 - ease((t - wasPlayer) / .4)); if (t > wasPlayer + .4) me.on = false; }
    // The driver follows him with his eyes, and Gertie is glad.
    if (mode !== 'out' || t < T1) { const k = mode === 'out' ? 1 - ease((t - T1 + .3) / .3) : mode === 'after' ? 1 - ease((t - wasPlayer) / .4) : ease(t / .3); va.copy(hip).setY(hip.y + .9 * f.scale.x).sub(vb.set(u.driver.position.x, eyeY, u.driver.position.z)); turnHead(u.driver, clamp(atan2(va.y, hypot(va.x, va.z)) * .7, -.3, .35), clamp(atan2(-va.x, -va.z), -1.2, 1.2), k); }
    if (mode === 'in') { const k = swell(t, .3, .5, .9, 1.1) + swell(t, T2, T2 + .15, T4 - .2, T4 + .2); u.pug.position.y += abs(sin(t * 10)) * .10 * u.pug.scale.y * k; u.pug.rotation.y = mix(u.pug.rotation.y, -.9, ease(t / .4)); }
  };
  return me;
}
