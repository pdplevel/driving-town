// Tools for building car bodies in code: smooth surfaces through cross-sections, wheels, lights and seats.
// Every car faces -z, stands on y = 0 and is centred on x = 0. Metres.
import * as T from './lib/three.module.min.js';
import { makeFriend, makePug } from './people.js';
const { sin, cos, abs, min, max, PI, hypot, sqrt, atan2 } = Math;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t, 0, 1)) * t * (3 - 2 * t);

// Collects triangles by material so each material is drawn once.
export class Parts {
  constructor() { this.by = new Map(); }
  tri(mat, a, b, c, na, nb, nc) { let l = this.by.get(mat); if (!l) this.by.set(mat, l = { p: [], n: [] }); for (const v of [a, b, c]) l.p.push(v.x, v.y, v.z); for (const v of [na, nb, nc]) l.n.push(v.x, v.y, v.z); }
  // A grid of points becomes a smooth sheet facing away from the middle of the car.
  sheet(mat, f, nu, nv, { out = (p, n) => n.dot(V(p.x, p.y - .42, p.z * .35)) > 0, flatMid = false } = {}) {
    const P = [], N = []; for (let i = 0; i <= nu; i++) { P.push([]); N.push([]); for (let j = 0; j <= nv; j++) { P[i].push(f(i / nu, j / nv)); N[i].push(V()); } }
    const T3 = []; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) for (const [a, b, c] of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]]) { const n = P[b[0]][b[1]].clone().sub(P[a[0]][a[1]]).cross(P[c[0]][c[1]].clone().sub(P[a[0]][a[1]])); if (n.lengthSq() < 1e-14) continue; T3.push([a, b, c, n]); }
    let vote = 0; const mid = V(); for (const [a, , , n] of T3) { mid.copy(P[a[0]][a[1]]); vote += (out(mid, n) ? 1 : -1) * n.length(); } const s = vote > 0 ? 1 : -1;
    for (const [a, b, c, n] of T3) for (const k of [a, b, c]) N[k[0]][k[1]].addScaledVector(n, s); for (const r of N) r.forEach((n, j) => { if (flatMid && j === nv) n.x = 0; n.normalize(); });
    for (const [a, b, c] of T3) for (const m of [1, -1]) { const q = [a, b, c].map(k => [P[k[0]][k[1]].clone(), N[k[0]][k[1]].clone()]); if (m < 0) for (const [p, n] of q) { p.x *= -1; n.x *= -1; } if (s * m < 0) q.reverse(); this.tri(mat, q[0][0], q[1][0], q[2][0], q[0][1], q[1][1], q[2][1]); }
  }
  // A sheet with exact normals, mirrored to both sides. f(a, b) gives { p, n } for a and b from 0 to 1.
  grid(mat, f, na, nb, { mirror = true } = {}) {
    const G = []; for (let i = 0; i <= na; i++) { G.push([]); for (let j = 0; j <= nb; j++) G[i].push(f(i / na, j / nb)); } const flip = v => V(-v.x, v.y, v.z);
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) for (const q of [[G[i][j], G[i + 1][j], G[i + 1][j + 1]], [G[i][j], G[i + 1][j + 1], G[i][j + 1]]]) { const [a, b, c] = q, n = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)); if (n.lengthSq() < 1e-15) continue; const o = n.dot(V().addVectors(a.n, b.n).add(c.n)) < 0 ? [a, c, b] : [a, b, c]; this.tri(mat, ...o.map(k => k.p), ...o.map(k => k.n)); if (mirror) { const m = [o[0], o[2], o[1]]; this.tri(mat, ...m.map(k => flip(k.p)), ...m.map(k => flip(k.n))); } }
    return this;
  }
  rod(mat, a, b, r = .02, n = 8) { const A = V(...a), B = V(...b), d = B.clone().sub(A), g = new T.CylinderGeometry(r, r, d.length(), n).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())), m = A.add(B).multiplyScalar(.5); return this.add(mat, g, m.x, m.y, m.z); }
  tube(mat, pts, r = .02, n = 30) { return this.add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), n, r, 8)); }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const g = geo.index ? geo.toNonIndexed() : geo, m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z), p = g.attributes.position, n = g.attributes.normal, v = i => V().fromBufferAttribute(p, i).applyMatrix4(m), w = i => V().fromBufferAttribute(n, i).transformDirection(m); for (let i = 0; i < p.count; i += 3) this.tri(mat, v(i), v(i + 1), v(i + 2), w(i), w(i + 1), w(i + 2)); return this; }
  box(mat, w, h, d, x, y, z, rx, ry, rz) { return this.add(mat, new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  build(to, shift = V()) { for (const [mat, l] of this.by) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(l.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(l.n, 3)); const o = new T.Mesh(g, mat); o.position.copy(shift); o.castShadow = !mat.transparent; o.receiveShadow = !mat.transparent; if (mat.transparent) o.renderOrder = 3; to.add(o); } return to; }
}


// A body shell. Each row is [z, x0, y0, ... x5, y5, y6]: seven points of a half cross-section, from the sill (0), up the side, over the top, to the middle (6, where x is 0).
// Rows run from nose to tail. round = 0 joins the points with straight lines, round = 1 with one smooth curve.
// wheels = [{ z, y, r }] cuts arches of that radius into the lower side.
export function shell({ rows, wheels = [], round = 1, sweep = () => 0 }) {
  const Z0 = rows[0][0], Z1 = rows.at(-1)[0];
  const at = (c, z) => { let i = 0; while (i < rows.length - 2 && z > rows[i + 1][0]) i++; const d = k => (rows[k + 1][c] - rows[k][c]) / (rows[k + 1][0] - rows[k][0]), s = k => { if (k === 0) return d(0); if (k === rows.length - 1) return d(k - 1); const a = d(k - 1), b = d(k); return a * b <= 0 ? 0 : Math.sign(a) * min(2 * abs(a), 2 * abs(b), abs(a + b) / 2); }, a = rows[i], b = rows[i + 1], h = b[0] - a[0], t = clamp((z - a[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * s(i) + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * s(i + 1); };
  const arch = z => { let y = 0; for (const w of wheels) { const d = w.r * w.r - (z - w.z) ** 2; if (d > 0) y = max(y, w.y + sqrt(d)); } return y; };
  const point = (z, k) => { if (k < 0) { const a = point(z, 0), b = point(z, 1); return [2 * a[0] - b[0], 2 * a[1] - b[1]]; } if (k > 6) { const a = point(z, 12 - k); return [-a[0], a[1]]; } if (k === 6) return [0, at(13, z)]; let x = at(1 + k * 2, z), y = at(2 + k * 2, z); const a = arch(z); if (a) { if (k === 0) { x = mix(x, at(3, z), .8); y = max(y, a); } if (k === 1) y = max(y, a + .03); if (k === 2) y = max(y, a + .06); } return [x, y]; };
  const pos = (z, u) => { u = clamp(u, 0, 6); const k = min(5, u | 0), t = u - k, [a, b, c, d] = [-1, 0, 1, 2].map(i => point(z, k + i)), f = i => { const l = mix(b[i], c[i], t), s = .5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3); return mix(l, s, round); }, x = max(0, f(0)); return V(x, f(1), z + sweep(z, x)); };
  const surf = (z, u, lift = 0) => { const e = .004, du = pos(z, min(6, u + e * 3)).sub(pos(z, max(0, u - e * 3))), dz = pos(min(Z1, z + e), u).sub(pos(max(Z0, z - e), u)), n = du.cross(dz).normalize(), p = pos(z, u); if (u > 5.999) { n.x = 0; n.normalize(); } return { p: p.addScaledVector(n, lift), n }; };
  // The height of the top at (x, z), and the side at (z, y), for things laid on the body.
  const uTop = (z, x) => { let lo = 2, hi = 6; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; pos(z, m).x > x ? lo = m : hi = m; } return (lo + hi) / 2; }, uSide = (z, y) => { let lo = 0, hi = 3; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; pos(z, m).y < y ? lo = m : hi = m; } return (lo + hi) / 2; };
  const S = { rows, at, pos, surf, uTop, uSide, top: (x, z, lift = 0) => surf(z, uTop(z, abs(x)), lift), side: (z, y, lift = 0) => surf(z, uSide(z, y), lift),
    // Panel of the body from z0 to z1 and u0 to u1.
    panel(P, mat, z0, z1, u0 = 0, u1 = 6, nz = 40, nu = 8, lift = 0) { P.grid(mat, (a, b) => surf(mix(z0, z1, a), mix(u0, u1, b), lift), nz, nu); return S; },
    // A four-cornered patch lying on the body. Corners are [z, u], in order around the edge.
    patch(P, mat, [a, b, c, d], lift = .006, n = 10, m = 8) { P.grid(mat, (s, t) => surf(mix(mix(a[0], b[0], s), mix(d[0], c[0], s), t), mix(mix(a[1], b[1], s), mix(d[1], c[1], s), t), lift), n, m); return S; },
    // A line on the body (door seams, trim) through [z, u] points, on both sides.
    line(P, mat, pts, r = .006, lift = .001, n = 30) { const q = pts.map(([z, u]) => surf(z, u, lift).p); for (const e of [1, -1]) P.add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(q.map(p => V(p.x * e, p.y, p.z)), false, 'catmullrom', .15), n, r, 5)); return S; },
    // Wheel arch lip.
    lip(P, mat, w, r = .02) { const p = []; for (let a = -.1; a <= PI + .101; a += PI / 26) { const zz = clamp(w.z - cos(a) * w.r, w.z - w.r * .995, w.z + w.r * .995); p.push(V(point(zz, 0)[0] - .004, max(.18, w.y + sin(a) * w.r), w.z - cos(a) * w.r)); } for (const e of [1, -1]) P.add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(p.map(q => V(q.x * e, q.y, q.z))), 40, r, 6)); return S; },
    // Closes the front (end = -1) or back (end = 1) with a dome of depth push around height yc. A large pow gives a flat face with rounded edges. Returns an object for laying things on that face.
    cap(P, mat, end, { yc = .25, push = .15, pow = 3, n = 14 } = {}) {
      const z = end < 0 ? Z0 : Z1, face = (r, u) => { const q = pos(z, u); return V(q.x * r, mix(yc, q.y, r), q.z + end * push * (1 - min(1, r) ** pow) ** (1 / pow)); }, full = (r, u) => { const e = .004, a = face(min(1, r + e), u).sub(face(max(0, r - e), u)), b = face(r, min(6, u + .02)).sub(face(r, max(0, u - .02))), m = a.cross(b).normalize(); if (m.lengthSq() < .5) m.set(0, 0, end); if (m.z * end < 0) m.negate(); return { p: face(r, u), n: m }; };
      P.grid(mat, (a, b) => full(sin(a * PI / 2), b * 6), n, 40);
      const on = (x, y, lift = 0) => { const want = atan2(y - yc, abs(x)); let lo = 0, hi = 6; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2, q = pos(z, m); atan2(q.y - yc, q.x) < want ? lo = m : hi = m; } const q = pos(z, lo), r = clamp(hypot(x, y - yc) / (hypot(q.x, q.y - yc) || 1), 0, 1), f = full(r, lo); f.p.x = abs(x); f.p.y = y; f.p.z += end * lift; if (abs(x) < 1e-4) { f.n.x = 0; f.n.normalize(); } return f; };
      // on(x, y) is the face at that spot. shape fills between two edges: for each height from y0 to y1, x runs from left(y) to right(y). It is mirrored.
      return { on, shape(m, y0, y1, left, right, lift = .006, na = 12, nb = 10) { const f = v => typeof v === 'function' ? v : () => v; P.grid(m, (a, b) => { const y = mix(y0, y1, b); return on(mix(f(left)(y), f(right)(y), a), y, lift); }, na, nb); return this; } };
    }
  };
  return S;
}

// Materials every car needs. paint, tyre, tail, rev and blink are changed by the game while driving.
export function materials(look) {
  const std = o => new T.MeshStandardMaterial(o), phys = o => new T.MeshPhysicalMaterial(o);
  return { std, paint: phys({ color: look.paint, roughness: .42, metalness: 0, specularIntensity: .25, clearcoat: 1, clearcoatRoughness: .015, side: T.DoubleSide }), tyre: std({ color: look.tyre, roughness: .85 }), gloss: phys({ color: '#060709', roughness: .32, clearcoat: .6, clearcoatRoughness: .08, envMapIntensity: .55 }), matte: std({ color: '#17181c', roughness: .75 }), mesh: std({ color: '#08090b', roughness: .55, metalness: .3 }), inside: std({ color: '#1b1c21', roughness: .9, side: T.DoubleSide }), silver: std({ color: '#dfe3ea', roughness: .22, metalness: .85 }), steel: std({ color: '#8b919c', roughness: .35, metalness: .8 }), gold: std({ color: '#c99a3c', roughness: .35, metalness: .7 }), red: std({ color: '#d3202c', roughness: .4 }), white: std({ color: '#f6f4ee', roughness: .5 }),
    glass: phys({ color: '#0b1016', roughness: .04, clearcoat: 1, clearcoatRoughness: .03, transparent: true, opacity: .38, depthWrite: false, side: T.DoubleSide }), clear: phys({ color: '#dcebf5', roughness: .04, clearcoat: 1, transparent: true, opacity: .24, depthWrite: false, side: T.DoubleSide }), led: new T.MeshBasicMaterial({ color: '#f2f7ff', toneMapped: false }), tail: std({ color: '#c4170f', emissive: '#ff1a0a', emissiveIntensity: .25, roughness: .3 }), rev: std({ color: '#dfe3e8', emissive: '#fff', emissiveIntensity: 0 }), blink: [0, 1].map(() => std({ color: '#b86a10', emissive: '#ff9500', emissiveIntensity: 0 })) };
}
export function picture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
export const namePlate = (w = .66, h = .2) => new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ roughness: .5, map: picture(330, 100, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 330, 100); x.lineWidth = 8; x.strokeStyle = '#1468e0'; x.strokeRect(4, 4, 322, 92); x.fillStyle = '#1c2440'; x.font = '700 78px Andika,Arial'; x.textAlign = 'center'; x.fillText('ATLAS', 165, 79, 290); }) })); // Faces +z.
export const roundel = n => picture(256, 256, x => { x.fillStyle = '#fffdf6'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.fillStyle = '#15161a'; x.font = '800 ' + (String(n).length > 1 ? 150 : 190) + 'px "Baloo 2",Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 128, 142); });
// A picture that follows the body. on: 'top' (centre x, z), read from in front, or 'side' (centre z, y), put on both doors. Add the result to the car's body group.
export function decal(S, map, on, a, b, w, h = w, lift = .008) {
  const out = new T.Group(), mat = new T.MeshStandardMaterial({ map, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 }), N = 14;
  for (const e of on === 'top' ? [1] : [1, -1]) { const g = new T.PlaneGeometry(w, h, N, N), p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < p.count; i++) { const s = p.getX(i), t = p.getY(i); let f; if (on === 'top') { const x = a - s; f = S.top(x, b + t, lift); f.p.x = x; if (x < 0) f.n.x *= -1; } else { f = S.side(a - s * e, b + t, lift); f.p.x *= e; f.n.x *= e; } p.setXYZ(i, f.p.x, f.p.y, f.p.z); q.setXYZ(i, f.n.x, f.n.y, f.n.z); } const o = new T.Mesh(g, mat); o.receiveShadow = true; o.renderOrder = 2; out.add(o); }
  return out;
}
// The glow around a headlight.
let glowMap; export function flare(size = .6) { glowMap ||= picture(128, 128, x => { const r = x.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.16, 'rgba(210,228,255,.7)'); r.addColorStop(.45, 'rgba(120,165,255,.16)'); r.addColorStop(1, 'rgba(90,140,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 128, 128); }); const s = new T.Sprite(new T.SpriteMaterial({ map: glowMap, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.scale.setScalar(size); return s; }
// Four wheels. axles = [{ z, x, r, w }], front first, x is the middle of the tyre. draw(P, r, w, o) adds the rim to P: the wheel turns about x, and o is the signed distance to its outer face.
export function makeWheels(g, M, axles, draw) {
  const wheels = []; axles.forEach(({ z, x, r, w }, i) => { for (const e of [-1, 1]) { const steer = new T.Group(), hub = new T.Group(), P = new Parts(), h = w / 2; steer.position.set(e * x, r, z); P.add(M.tyre, new T.LatheGeometry([[r * .7, -h], [r * .94, -h], [r, -h * .8], [r, h * .8], [r * .94, h], [r * .7, h]].map(p => new T.Vector2(...p)), 40).rotateZ(PI / 2)); draw(P, r, w, e * h); P.build(hub); steer.add(hub); g.add(steer); wheels.push({ steer, w: hub, front: i === 0, r }); } }); return wheels;
}
// Puts Atlas, his passenger's seat and Gertie in. seats = [driver [x, y, z], passenger [x, y, z]] is where their feet would be if they stood: a head centre is 1.68 x scale above that, a hip .72 x scale.
export function crew(body, scale, seats, pugAt, pugScale = .62) {
  const put = (o, i) => { o.scale.setScalar(scale); o.position.set(...seats[i]); o.rotation.set(0, 0, 0); body.add(o); }, driver = makeFriend('atlas', scale), pug = makePug(); put(driver, 0); driver.userData.pose(0, 'drive'); pug.scale.setScalar(pugScale); pug.position.set(...pugAt); body.add(pug); return { put, driver, pug, pugY: pugAt[1], pugJump: .25 };
}
