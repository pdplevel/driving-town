// Shared pieces for scenery: a stack of fine textures, one material that uses them all, and a builder that shapes and colours parts.
// Every part of a builder ends up in one mesh, so a whole beach is a single draw.
import * as T from './lib/three.module.min.js';
import { random } from './sim.js';
const { sin, cos, abs, min, max, PI, hypot, sqrt, floor } = Math;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (v, a, b) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t, 0, 1)) * t * (3 - 2 * t);

// ---- Fine textures, one per layer. Red is brightness (.5 is neutral), green is roughness, blue and alpha tilt the surface.
const LAYERS = ['plain', 'wood', 'boards', 'stone', 'concrete', 'cloth', 'steel', 'card', 'speck', 'rock', 'hair', 'rope', 'rubble', 'grip', 'panel', 'thatch'], S = 256;
let stack; function detail() {
  if (stack) return stack; const rnd = random(91), N = S * S;
  // Smooth noise that repeats; cu and cv are the cell sizes in pixels.
  const noise = (cu, cv = cu) => { const w = S / cu, h = S / cv, g = Float32Array.from({ length: w * h }, rnd), a = new Float32Array(N); for (let y = 0; y < S; y++) { const Y = y / cv, j = Y | 0, f = ease(Y - j), r0 = (j % h) * w, r1 = ((j + 1) % h) * w; for (let x = 0; x < S; x++) { const X = x / cu, i = X | 0, e = ease(X - i), k = (i + 1) % w; a[y * S + x] = (g[r0 + i] * (1 - e) + g[r0 + k] * e) * (1 - f) + (g[r1 + i] * (1 - e) + g[r1 + k] * e) * f; } } return a; };
  const n64 = noise(64), n32 = noise(32), n16 = noise(16), n8 = noise(8), n4 = noise(4), n2 = noise(2), n1 = noise(1), long = noise(4, 128), fine = noise(2, 64), hairs = noise(1, 128), fbm = i => n64[i] * .4 + n32[i] * .25 + n16[i] * .17 + n8[i] * .1 + n4[i] * .08;
  // Irregular stones in rows: the distance to the joint, and a number for each stone. ny is even.
  const cells = (nx, ny, wob) => { const p = Array.from({ length: nx * ny }, () => [.5 + (rnd() - .5) * wob, .5 + (rnd() - .5) * wob * .7, rnd()]), D = new Float32Array(N), I = new Float32Array(N); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = x / S * nx, Y = y / S * ny, i0 = floor(X), j0 = floor(Y); let a = 9, b = 9, id = 0; for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 2; i <= i0 + 1; i++) { const q = p[((j + ny) % ny) * nx + (i + nx * 2) % nx], dx = abs(i + q[0] + (j & 1) * .5 - X), dy = abs(j + q[1] - Y), d = Math.cbrt(dx * dx * dx + dy * dy * dy); if (d < a) { b = a; a = d; id = q[2]; } else if (d < b) b = d; } D[y * S + x] = b - a; I[y * S + x] = id; } return [D, I]; };
  const [rubD, rubI] = cells(5, 6, .6), line = (v, at, w) => clamp(1 - abs((((v - at) % 1) + 1.5) % 1 - .5) / w, 0, 1);
  // Each returns brightness, roughness and height.
  const make = {
    plain: i => [.5 + (n32[i] - .5) * .05 + (n4[i] - .5) * .03, .5 + (n16[i] - .5) * .22, n8[i] * .12],
    wood: (i, u) => { const r = sin((u * 9 + n64[i] * 2.6 + long[i] * .5) * 2 * PI) * .5 + .5; return [.36 + r * .1 + fine[i] * .22 + hairs[i] * .08, .5 + r * .15, fine[i] * .8 + r * .4]; },
    boards: (i, u) => { const b = u * 5 | 0, g = line(u * 5, 0, .05), j = (i + b * 53 * S) % N; return [.44 + [0, .06, -.04, .03, -.07][b] + fine[j] * .13 + (n32[j] - .5) * .1 - g * .3, .55 + g * .2, (1 - g) * 2.2 + fine[j] * .5]; },
    stone: i => [.3 + fbm(i) * .32 + n2[i] * .09 - (n4[i] > .8 ? .09 : 0), .6, fbm(i) * 2 + n4[i] * .7 + n2[i] * .3],
    concrete: (i, u, v) => [.36 + fbm(i) * .2 + long[i] * .05 + n1[i] * .05 - (n2[i] > .93 ? .16 : 0), .55, n4[i] * .3 + n2[i] * .35 - line(v * 2, 0, .02) * .7],
    cloth: (i, u, v) => { const a = sin(u * 48 * PI), b = sin(v * 48 * PI), w = a * b > 0 ? abs(a) : abs(b); return [.42 + w * .1 + (n32[i] - .5) * .08, .6, w * .7 + n32[i] * .5]; },
    steel: (i, u, v) => { let riv = 0; for (const [p, q] of [[u, v], [v, u]]) for (const o of [.045, -.045]) { const d = hypot(((p - o + 1.5) % 1 - .5) * S, (((q * 8 + 8.5) % 1) - .5) * S / 8); riv = max(riv, clamp(1 - (d / 4.6) ** 2, 0, 1)); } const g = max(line(u, 0, .012), line(v, 0, .012)); return [.5 + (n32[i] - .5) * .07 - g * .2 + riv * .04, .45 + n16[i] * .15, sqrt(riv) * 2.6 - g * 1.4 + n16[i] * .2]; },
    card: (i, u) => [.44 + n64[i] * .06 + n1[i] * .05 + fine[i] * .04, .6, sin(u * 64 * PI) * .18 + n2[i] * .2],
    speck: i => { const k = n2[i] * .6 + n4[i] * .4; return [k > .68 ? .72 : k < .3 ? .34 : .5, .6, k * 1.1]; },
    rock: i => { const r = 1 - abs(n64[i] * 2 - 1), q = 1 - abs(n32[i] * 2 - 1), c = clamp((r - .93) * 14, 0, 1) * .6 + clamp((q - .94) * 12, 0, 1) * .5; return [.32 + fbm(i) * .34 - c * .17 + n2[i] * .05, .6, fbm(i) * 5 - c * 1.6 + n4[i] * .9]; },
    hair: i => [.32 + hairs[i] * .22 + fine[i] * .14, .35 + hairs[i] * .3, hairs[i] * 1.5 + long[i] * 1.1],
    rope: (i, u, v) => { const w = abs(sin((u * 2 + v * 6) * PI)); return [.36 + w * .18 + n1[i] * .05, .6, w * 2.4]; },
    rubble: i => { const k = ease(rubD[i] * 7); return [mix(.34, .36 + rubI[i] * .24, k) + (fbm(i) - .5) * .16 + n2[i] * .04 - (1 - k) * .07, .6, k * 5 + fbm(i) * 1.6 + n4[i] * .5]; },
    grip: (i, u, v) => { const X = u * 16, Y = v * 16, o = ((X | 0) + (Y | 0)) % 2 ? 1 : -1, x = X % 1 - .5, y = Y % 1 - .5, d = clamp(1.5 - hypot((x + y * o) * 1.1, (y - x * o) * 3.5) * 3.4, 0, 1); return [.47 + d * .08 + (n16[i] - .5) * .06, .5 - d * .1, d * 1.6]; },
    panel: (i, u, v) => { const g = max(line(u * 2, 0, .02), line(v * 2, 0, .02)), bolt = clamp(1.4 - hypot(abs(abs(u * 2 % 1 - .5) - .42), abs(abs(v * 2 % 1 - .5) - .42)) * 60, 0, 1); return [.5 + (n64[i] - .5) * .08 + (n4[i] - .5) * .04 - g * .26 - bolt * .12 + long[i] * .03, .5, -g * 2.4 + bolt * 1.2 + n8[i] * .15]; },
    thatch: (i, u, v) => { const r = (v * 4) % 1; return [.3 + hairs[i] * .22 + fine[i] * .12 + r * .1, .7, hairs[i] * 1.8 + r * 2]; }
  };
  const data = new Uint8Array(N * 4 * LAYERS.length), H = new Float32Array(N), to8 = v => clamp(v, 0, 1) * 255;
  LAYERS.forEach((name, l) => { const f = make[name], o = l * N * 4; for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { const [m, r, h] = f(i, x / S, y / S); H[i] = h; data[o + i * 4] = to8(m); data[o + i * 4 + 1] = to8(r); } for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { data[o + i * 4 + 2] = to8(.502 + (H[y * S + (x + S - 1) % S] - H[y * S + (x + 1) % S]) * .22); data[o + i * 4 + 3] = to8(.502 + (H[((y + S - 1) % S) * S + x] - H[((y + 1) % S) * S + x]) * .22); } });
  stack = new T.DataArrayTexture(data, S, S, LAYERS.length); return Object.assign(stack, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
}

// ---- The material. still: scenery. tint: parts take two colours (iA, iB) from each instance. car: glossy paint in iA; iB lights the brake lamps, left and right indicators.
const made = {}; export function propMat(kind = 'still', o = {}) {
  if (made[kind]) return made[kind]; const car = kind === 'car', inst = kind !== 'still', m = car ? new T.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: .75, ...o }) : new T.MeshStandardMaterial(o);
  m.onBeforeCompile = s => { s.uniforms.fine = { value: detail() }; const both = `varying vec2 vU;varying vec3 vC,vM;varying float vUp${car ? ',vCoat' : ''};flat varying float vL;\n`;
    s.vertexShader = `attribute vec2 aUv;attribute vec4 aCol,aMat;${inst ? 'attribute vec3 iA,iB;' : ''}${both}` + s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      vU=aUv;vC=aCol.rgb*aCol.rgb;vL=floor(aMat.x*255.+.5);vM=vec3(aMat.y,aMat.z,aMat.w*4.);float tn=floor(aCol.a*255.+.5);
      ${car ? 'vCoat=tn==1.||tn==9.?1.:0.;if(tn==1.)vC*=iA;if(tn>=3.&&tn<=5.){float on=tn==3.?iB.x:tn==4.?iB.y:iB.z;vC*=.4+.6*on;vM.z=.1+on*(tn==3.?1.5:2.2);}' : inst ? 'if(tn==1.)vC*=iA;if(tn==2.)vC*=iB;' : ''}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvec3 upN=objectNormal;\n#ifdef USE_INSTANCING\nupN=mat3(instanceMatrix)*upN;\n#endif\nvUp=normalize(mat3(modelMatrix)*upN).y;`);
    s.fragmentShader = `uniform mediump sampler2DArray fine;${both}` + s.fragmentShader.replace('#include <map_fragment>', `vec4 dt=texture(fine,vec3(vU,vL));diffuseColor.rgb*=vC*(dt.r*1.7+.15);float moss=vL==9.?.85*smoothstep(.6,.95,vUp+(dt.r-.5)*1.5):0.;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.25,.045)*(.55+dt.r),moss);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vM.x+(dt.g-.5)*.5+moss*.3,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.y;')
      .replace('#include <normal_fragment_maps>', `{vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vU),s1=dFdy(vU);vec3 a=cross(q1,normal),b=cross(normal,q0),t=a*s0.x+b*s1.x,w=a*s0.y+b*s1.y;float d=max(dot(t,t),dot(w,w)),k=d==0.?0.:inversesqrt(d);vec2 e=(dt.ba-.502)*2.;normal=normalize(normal+t*(e.x*k)+w*(e.y*k));}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vC*vM.z;').replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${car ? '\nmaterial.clearcoat*=vCoat;' : ''}`);
  }; m.customProgramCacheKey = () => 'props-' + kind; return made[kind] = m;
}

// A finish: colour, layer, and { r roughness, m metal, g glow, t tint slot, s metres per repeat }.
export const fin = (c, l = 'plain', o = {}) => { const q = new T.Color(c); return { c: [q.r, q.g, q.b], l: LAYERS.indexOf(l), r: .6, m: 0, g: 0, t: 0, s: 1, ...o }; };
const memo = new Map(), as = f => { if (typeof f !== 'string') return f; let q = memo.get(f); if (!q) memo.set(f, q = fin(f)); return q; };

// ---- The builder. at() sets the place of the next parts: x, height, z, heading. Everything is in metres.
export class Build {
  constructor({ ao = 1 } = {}) { this.size = 0; this.room(2048); this.i = []; this.j = []; this.m = new T.Matrix4(); this.ao = ao; this.base = 0; this.v = V(); }
  // Makes space for n corners.
  room(n) { this.max = n; for (const [k, A, w] of [['p', Float32Array, 3], ['n', Float32Array, 3], ['u', Float32Array, 2], ['c', Uint8Array, 4], ['k', Uint8Array, 4]]) { const a = new A(n * w); if (this[k]) a.set(this[k]); this[k] = a; } }
  at(x, y, z, h = 0, s = 1) { this.m.makeRotationY(-h).scale(this.v.set(s, s, s)).setPosition(x, y, z); this.base = y; return this; }
  // Parts given in world coordinates, without the darkening near the ground.
  world() { this.m.identity(); this.base = -99; return this; }
  get count() { return this.size; }
  // Adds one corner, already placed. Parts get darker towards the ground.
  put(p, n, u, v, f, k = 1) { const e = this.size++; if (e >= this.max) this.room(this.max * 2); const q = this.ao ? k * (1 - .34 * this.ao * (1 - ease((p.y - this.base) / .45 + .12))) : k, a = e * 3, b = e * 4, { p: P, n: N, u: U, c: C, k: M } = this; P[a] = p.x; P[a + 1] = p.y; P[a + 2] = p.z; N[a] = n.x; N[a + 1] = n.y; N[a + 2] = n.z; U[e * 2] = u; U[e * 2 + 1] = v; for (let i = 0; i < 3; i++) C[b + i] = sqrt(min(1, f.c[i] * q)) * 255; C[b + 3] = f.t; M[b] = f.l; M[b + 1] = f.r * 255; M[b + 2] = f.m * 255; M[b + 3] = f.g * 63.75; return e; }
  // Ends a part that began at corner s0 and index i0. Thin parts, and all parts while bare is set, throw no shadow: their triangles go to a second list.
  end(s0, i0) { const a = [9e9, 9e9, 9e9], b = [-9e9, -9e9, -9e9]; for (let e = s0 * 3; e < this.size * 3; e++) { const v = this.p[e], k = e % 3; if (v < a[k]) a[k] = v; if (v > b[k]) b[k] = v; } const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]].sort((x, y) => x - y); if (this.bare || d[1] < .11 || d[2] < .24) { for (let e = i0; e < this.i.length; e++) this.j.push(this.i[e]); this.i.length = i0; } return this; }
  // Any geometry. o: { s: [x, y, z] size, uv: [across, along] metres, flat: map the texture from the side each face looks to, two: also seen from behind, shade(v) }.
  add(f, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o = {}) {
    f = as(f); const L = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)); if (o.s) L.scale(V(...o.s)); L.setPosition(x, y, z); const m = this.m.clone().multiply(L), nm = new T.Matrix3().getNormalMatrix(m), box = o.flat ?? !geo.index, g = box && geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, a = V(), b = V(), c = V(), n = V(), s0 = this.count, j0 = this.i.length, k = 1 / f.s, sz = o.s || [1, 1, 1], [su, sv] = o.uv || [1, 1]; let ax = 1;
    for (let i = 0; i < P.count; i++) {
      a.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); let u, v; if (box) { if (i % 3 === 0) { b.fromBufferAttribute(N, i + 1); c.fromBufferAttribute(N, i + 2); const X = abs(n.x + b.x + c.x) / sz[0], Y = abs(n.y + b.y + c.y) / sz[1], Z = abs(n.z + b.z + c.z) / sz[2]; ax = X > Y && X > Z ? 0 : Y > Z ? 1 : 2; } const q = [a.x * sz[0], a.y * sz[1], a.z * sz[2]]; [u, v] = ax === 0 ? [q[2], q[1]] : ax === 1 ? [q[0], q[2]] : [q[0], q[1]]; } else { u = U ? U.getX(i) * su : a.x; v = U ? U.getY(i) * sv : a.y; }
      const t = o.shade ? o.shade(a) : 1; this.put(a.applyMatrix4(m), n.applyMatrix3(nm).normalize(), (u + (o.off || 0)) * k, (v + (o.off || 0) * .37) * k, f, t);
    }
    if (g.index) for (const j of g.index.array) this.i.push(s0 + j); else for (let j = 0; j < P.count; j++) this.i.push(s0 + j); if (o.two) this.back(s0); return this.end(s0, j0);
  }
  // The same triangles again, facing the other way.
  back(s0) { const e = this.size, d = e - s0, i0 = this.i.length; let k = i0; while (k > 0 && this.i[k - 1] >= s0) k--; while (e + d > this.max) this.room(this.max * 2); for (const [q, w] of [['p', 3], ['n', 3], ['u', 2], ['c', 4], ['k', 4]]) this[q].copyWithin(e * w, s0 * w, e * w); for (let j = e * 3; j < (e + d) * 3; j++) this.n[j] = -this.n[j]; this.size += d; for (let j = k; j < i0; j += 3) this.i.push(this.i[j] + d, this.i[j + 2] + d, this.i[j + 1] + d); }
  // A box with soft edges. y is the height of its underside. o.b is the edge size. Wood grain follows the longer side.
  box(f, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, o = {}) { return this.add(f, softBox(w, h, d, min(w, h, d) < .025 ? 0 : o.b ?? min(.05, min(w, h, d) * .22)), x, y + h / 2, z, rx, ry, rz, o); }
  cyl(f, r, h, x = 0, y = 0, z = 0, r2 = r, n = 14, o = {}) { return this.add(f, new T.CylinderGeometry(r2, r, h, n, 1, !!o.open), x, y + h / 2, z, o.rx || 0, o.ry || 0, o.rz || 0, { uv: [2 * PI * max(r, r2), h], ...o }); }
  ball(f, r, x = 0, y = 0, z = 0, n = 14, o = {}) { return this.add(f, new T.SphereGeometry(r, n, max(4, n * .65 | 0)), x, y, z, o.rx || 0, o.ry || 0, o.rz || 0, { uv: [2 * PI * r, PI * r], ...o }); }
  rod(f, a, b, r = .03, n = 7, r2 = r) { const d = b.clone().sub(a), l = d.length(), g = new T.CylinderGeometry(r2, r, l, n, 1, true).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); return this.add(f, g, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, 0, 0, 0, { uv: [2 * PI * r, l] }); }
  tube(f, pts, r = .03, n = 24, m = 8, o = {}) { const c = new T.CatmullRomCurve3(pts, !!o.closed, 'centripetal'); return this.add(f, new T.TubeGeometry(c, n, r, m, !!o.closed), 0, 0, 0, 0, 0, 0, { uv: [c.getLength(), 2 * PI * r], ...o }); }
  // Moves an outline along a path. path: [{ p, r, u, s }] place, right, up and size at each step. prof: [[x, y], ...], going round with the outside on the right. fs: a finish, or one for each edge (null leaves it open).
  // o: closed, caps, two, crease (edges sharper than this stay sharp), up: the texture's long side follows the path.
  sweep(fs, path, prof, o = {}) {
    const m = this.m, nm = new T.Matrix3().getNormalMatrix(m), closed = o.closed ?? true, E = closed ? prof.length : prof.length - 1, list = Array.isArray(fs) ? fs.map(as) : null, one = list ? null : as(fs), en = [], el = []; for (let i = 0; i < E; i++) { const a = prof[i], b = prof[(i + 1) % prof.length], l = hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; en.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); el.push(l); }
    const nor = (i, j) => { if (!closed && (j < 0 || j >= E)) return en[i]; const p = en[i], q = en[(j + E) % E]; if (p[0] * q[0] + p[1] * q[1] < (o.crease ?? .72)) return p; const l = hypot(p[0] + q[0], p[1] + q[1]) || 1; return [(p[0] + q[0]) / l, (p[1] + q[1]) / l]; }, F = path.length, right = !!o.spin || V().crossVectors(path[0].r, path[0].u).dot(V().subVectors(path[1].p, path[0].p)) <= 0, P = V(), Nn = V(), s00 = this.count, j0 = this.i.length; let along = 0, across = 0; const dist = path.map((q, i) => i ? along += q.d ?? q.p.distanceTo(path[i - 1].p) : 0);
    for (let e = 0; e < E; e++) { const f = one || list[e % list.length]; if (!f) { across += el[e]; continue; } const a = prof[e], b = prof[(e + 1) % prof.length], na = nor(e, e - 1), nb = nor(e, e + 1), s0 = this.count, k = 1 / f.s; path.forEach((q, i) => { const w = q.s || 1; for (const [pt, n, c] of [[a, na, across], [b, nb, across + el[e]]]) { P.copy(q.p).addScaledVector(q.r, pt[0] * w).addScaledVector(q.u, pt[1] * w).applyMatrix4(m); Nn.set(0, 0, 0).addScaledVector(q.r, n[0]).addScaledVector(q.u, n[1]).applyMatrix3(nm).normalize(); const t = o.shade ? o.shade(q, pt, i) : 1; o.up ? this.put(P, Nn, c * k, dist[i] * k, f, t) : this.put(P, Nn, dist[i] * k, c * k, f, t); } if (i) { const t = s0 + i * 2 - 2; right ? this.i.push(t, t + 2, t + 1, t + 1, t + 2, t + 3) : this.i.push(t, t + 1, t + 2, t + 1, t + 3, t + 2); } }); across += el[e]; }
    if (o.caps && closed) { const f = one || list[0], tri = T.ShapeUtils.triangulateShape(prof.map(p => new T.Vector2(...p)), []); for (const [q, e] of [[path[0], -1], [path[F - 1], 1]]) { const t = e < 0 ? V().subVectors(path[1].p, path[0].p) : V().subVectors(path[F - 1].p, path[F - 2].p), s0 = this.count; Nn.copy(t).multiplyScalar(e).applyMatrix3(nm).normalize(); const w = q.s || 1; for (const p of prof) this.put(P.copy(q.p).addScaledVector(q.r, p[0] * w).addScaledVector(q.u, p[1] * w).applyMatrix4(m), Nn, p[0] / f.s, p[1] / f.s, f, .95); for (const [a, b, c] of tri) (e < 0) === right ? this.i.push(s0 + a, s0 + b, s0 + c) : this.i.push(s0 + a, s0 + c, s0 + b); } } if (o.two) this.back(s00); return this.end(s00, j0);
  }
  // Turns an outline round the vertical: [radius, height] from the bottom, up the outside. o: rx, ry, rz, s size, n sides.
  lathe(f, prof, n = 20, x = 0, y = 0, z = 0, o = {}) { const keep = this.m.clone(), path = [], big = max(...prof.map(p => p[0])), L = new T.Matrix4().makeRotationFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0)); if (o.s) L.scale(V(...o.s)); this.m.multiply(L.setPosition(x, y, z)); for (let i = 0; i <= n; i++) { const a = -i / n * 2 * PI; path.push({ p: V(), r: V(cos(a), 0, sin(a)), u: V(0, 1, 0), d: 2 * PI * big / n }); } this.sweep(f, path, prof, { closed: false, spin: 1, crease: o.crease, two: o.two, shade: o.shade }); this.m.copy(keep); return this; }
  // A smooth sheet from f(a, b), both 0 to 1. o: { w, h size of the texture in metres, two, flip, loop: the a direction closes }.
  sheet(f, fn, na, nb, o = {}) {
    f = as(f); const G = [], s0 = this.count, j0 = this.i.length, nm = new T.Matrix3().getNormalMatrix(this.m), n = V(), e = V(), d = V(), at = (i, j) => G[i * (nb + 1) + j]; for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) G.push(fn(i / na, j / nb));
    for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) { const L = o.loop && (i === 0 || i === na), i1 = L ? 1 : min(na, i + 1), i0 = L ? na - 1 : max(0, i - 1); e.subVectors(at(i1, j), at(i0, j)); d.subVectors(at(i, min(nb, j + 1)), at(i, max(0, j - 1))); if (e.lengthSq() < 1e-12) { const q = j > nb / 2 ? nb - 1 : 1; e.subVectors(at(i1, q), at(i0, q)); } n.crossVectors(e, d); if (o.flip) n.negate(); n.applyMatrix3(nm).normalize(); const p = at(i, j).clone(), t = o.shade ? o.shade(i / na, j / nb, p) : 1; this.put(p.applyMatrix4(this.m), n, i / na * (o.w || 1) / f.s, j / nb * (o.h || 1) / f.s, f, t); }
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const a = s0 + i * (nb + 1) + j, b = a + nb + 1; o.flip ? this.i.push(a, b + 1, b, a, a + 1, b + 1) : this.i.push(a, b, b + 1, a, b + 1, a + 1); } if (o.two) this.back(s0); return this.end(s0, j0);
  }
  // A sheet with exact normals, mirrored to both sides; f(a, b) gives { p, n }. Used by the body tools in loft.js.
  grid(f, fn, na, nb, { mirror = true } = {}) {
    f = as(f); const nm = new T.Matrix3().getNormalMatrix(this.m), Q = []; for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) Q.push(fn(i / na, j / nb));
    for (const e of mirror ? [1, -1] : [1]) { const s0 = this.count, G = Q.map(q => [V(q.p.x * e, q.p.y, q.p.z), V(q.n.x * e, q.n.y, q.n.z)]), t = V(), w = V(); for (const [p, n] of G) this.put(t.copy(p).applyMatrix4(this.m), w.copy(n).applyMatrix3(nm).normalize(), (abs(n.x) > .7 ? p.z : p.x) / f.s, (abs(n.y) > .7 ? p.z : p.y) / f.s, f);
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) { const a = i * (nb + 1) + j, b = a + nb + 1; for (const [x, y, z] of [[a, b, b + 1], [a, b + 1, a + 1]]) { t.subVectors(G[y][0], G[x][0]).cross(w.subVectors(G[z][0], G[x][0])); if (t.lengthSq() < 1e-14) continue; t.dot(w.copy(G[x][1]).add(G[y][1]).add(G[z][1])) > 0 ? this.i.push(s0 + x, s0 + y, s0 + z) : this.i.push(s0 + x, s0 + z, s0 + y); } } } return this;
  }
  geo() { const g = new T.BufferGeometry(), N = this.size, all = new (N > 65535 ? Uint32Array : Uint16Array)(this.i.length + this.j.length); all.set(this.i); all.set(this.j, this.i.length); for (const [k, q, w, u] of [['position', 'p', 3], ['normal', 'n', 3], ['aUv', 'u', 2], ['aCol', 'c', 4, true], ['aMat', 'k', 4, true]]) g.setAttribute(k, new T.BufferAttribute(this[q].slice(0, N * w), w, u)); g.setIndex(new T.BufferAttribute(all, 1)); g.userData.cast = this.i.length; return g; }
  mesh(cast = true, receive = true, mat = propMat()) { const g = this.geo(), o = new T.Mesh(g, mat); o.castShadow = cast; o.receiveShadow = receive; o.onBeforeShadow = () => g.setDrawRange(0, g.userData.cast); o.onAfterShadow = () => g.setDrawRange(0, Infinity); return o; }
}

// A box with cut edges whose normals make them look round.
const boxes = new Map(); export function softBox(w, h, d, b = .03) {
  const key = [w, h, d, b].map(v => v.toFixed(4)).join(); if (boxes.has(key)) return boxes.get(key); const P = [], N = [], U = [], I = [], s = [w / 2, h / 2, d / 2], id = {}; b = min(b, ...s);
  for (let ax = 0; ax < 3; ax++) for (const e of [-1, 1]) { let [p, q] = [[2, 1], [0, 2], [0, 1]][ax]; if (s[p] > s[q]) [p, q] = [q, p]; const o = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0], g = [0, 0, 0], n = [0, 0, 0]; v[ax] = e * s[ax]; v[p] = i * (s[p] - b); v[q] = j * (s[q] - b); g[ax] = n[ax] = e; g[p] = i; g[q] = j; id[ax + ':' + g] = P.length / 3; o.push(P.length / 3); P.push(...v); N.push(...n); U.push(v[p] + s[p], v[q] + s[q]); } I.push([o[0], o[1], o[2]], [o[0], o[2], o[3]]); }
  if (b > 1e-4) { for (let a = 0; a < 3; a++) { const [p, q] = [[1, 2], [0, 2], [0, 1]][a]; for (const i of [-1, 1]) for (const j of [-1, 1]) { const g = (k, t) => { const v = [0, 0, 0]; v[a] = t; v[p] = i; v[q] = j; return id[k + ':' + v]; }; I.push([g(p, -1), g(p, 1), g(q, 1)], [g(p, -1), g(q, 1), g(q, -1)]); } } for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) I.push([0, 1, 2].map(a => id[a + ':' + [i, j, k]])); }
  const at = i => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), idx = I.flatMap(([a, c, e]) => { const A = at(a), n = at(c).sub(A).cross(at(e).sub(A)); return n.dot(A.add(at(c)).add(at(e))) > 0 ? [a, c, e] : [a, e, c]; }), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(idx); boxes.set(key, g); return g;
}
// Outlines. pill: a rod with round ends, for lathe. ring: a circle or oval. softRect: a rounded rectangle standing on y0.
export const pill = (r, h, r2 = r, k = 3) => { const p = []; for (let i = 0; i <= k; i++) { const a = -PI / 2 + i / k * PI / 2; p.push([max(0, cos(a) * r), r + sin(a) * r]); } for (let i = 0; i <= k; i++) { const a = i / k * PI / 2; p.push([max(0, cos(a) * r2), h - r2 + sin(a) * r2]); } return p; };
export const ring = (r, n = 12, k = 1) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return [cos(a) * r, sin(a) * r * k]; });
export const softRect = (w, h, r, y0 = 0, n = 3) => { const p = []; for (const [x, y, a] of [[w / 2 - r, y0 + r, -PI / 2], [w / 2 - r, y0 + h - r, 0], [-w / 2 + r, y0 + h - r, PI / 2], [-w / 2 + r, y0 + r, PI]]) for (let i = 0; i <= n; i++) { const b = a + i / n * PI / 2; p.push([x + cos(b) * r, y + sin(b) * r]); } return p; };
// Steps along points for sweep; up stays upright.
export const trail = (pts, up = V(0, 1, 0)) => pts.map((p, i) => { const d = V().subVectors(pts[min(pts.length - 1, i + 1)], pts[max(0, i - 1)]).normalize(), r = d.clone().cross(up).normalize(); return { p, r, u: r.clone().cross(d).normalize() }; });

// Four boulders, each in a fine and a coarse version: a lump with flattened sides, about 1 m in radius.
const stones = []; export function boulder(k, fine = 1) {
  const key = (k % 4) * 2 + fine; if (stones[key]) return stones[key]; const rnd = random(400 + k % 4), cuts = Array.from({ length: 9 }, () => { const a = rnd() * 2 * PI, y = rnd() * 1.6 - .6, r = sqrt(max(0, 1 - min(1, y * y))); return [V(cos(a) * r, y, sin(a) * r).normalize(), .62 + rnd() * .3]; }), f = [rnd() * 9, rnd() * 9, rnd() * 9], g = new T.IcosahedronGeometry(1, fine ? 5 : 2), p = g.attributes.position, v = V(), pts = new Map(), N = [];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let r = 1; for (const [n, d] of cuts) { const c = v.dot(n); if (c > .05) r = -Math.log(Math.exp(-r * 16) + Math.exp(-d / c * 16)) / 16; } r *= 1 + .05 * sin(v.x * 5 + f[0]) * cos(v.z * 4 + f[1]) + .03 * sin(v.y * 9 + v.x * 7 + f[2]); p.setXYZ(i, v.x * r, v.y * r * .95, v.z * r); }
  g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const q = [0, 1, 2].map(j => Math.round(p.array[i * 3 + j] * 500)).join(); if (!pts.has(q)) pts.set(q, V()); pts.get(q).add(v.fromBufferAttribute(n, i)); N.push(q); } for (let i = 0; i < p.count; i++) { v.copy(pts.get(N[i])).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return stones[key] = g;
}

// Road paint with worn edges. Quads lie flat on the ground; one mesh for all of them.
export class Paint {
  constructor() { this.p = []; this.c = []; this.q = []; this.i = []; }
  put(x, y, z, c, q) { this.p.push(x, y, z); this.c.push(...c); this.q.push(...q); }
  // w across and d along heading h, at x, y, z.
  flat(w, d, color, x, y, z, h = 0) { const c = as(color).c, a = w / 2, b = d / 2, n = this.p.length / 3; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.put(x + cos(h) * a * i + sin(h) * b * j, y, z + sin(h) * a * i - cos(h) * b * j, c, [a * i, b * j, a, b]); this.i.push(n, n + 1, n + 2, n, n + 2, n + 3); return this; }
  // A line along steps { p, r }, from x0 to x1 across.
  line(color, path, x0, x1) { const c = as(color).c, a = (x1 - x0) / 2, m = (x0 + x1) / 2, n = this.p.length / 3; let d = 0; const l = path.map((q, i) => i ? d += q.p.distanceTo(path[i - 1].p) : 0); path.forEach((q, i) => { for (const e of [-1, 1]) this.put(q.p.x + q.r.x * (m + a * e), q.p.y, q.p.z + q.r.z * (m + a * e), c, [a * e, l[i] - d / 2, a, d / 2]); if (i) { const k = n + i * 2 - 2; this.i.push(k, k + 1, k + 3, k, k + 3, k + 2); } }); return this; }
  mesh() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('aBox', new T.Float32BufferAttribute(this.q, 4)); g.setIndex(this.i);
    const m = made.paint ||= Object.assign(new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { customProgramCacheKey: () => 'props-paint', onBeforeCompile(s) { s.uniforms.fine = { value: detail() }; s.vertexShader = 'attribute vec4 aBox;varying vec4 vBox;varying vec2 vW;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvBox=aBox;vW=position.xz;');
      s.fragmentShader = 'uniform mediump sampler2DArray fine;varying vec4 vBox;varying vec2 vW;\n' + s.fragmentShader.replace('#include <map_fragment>', 'float n=texture(fine,vec3(vW*.55,3.)).r,g=texture(fine,vec3(vW*1.9,4.)).r;vec2 e=vBox.zw-abs(vBox.xy);float d=min(e.x,e.y),w=fwidth(d);diffuseColor.a*=smoothstep(-w*.5,.012+w,d-max(0.,n-.36)*.16)*(1.-.6*smoothstep(.5,.62,n*.75+g*.3));diffuseColor.rgb*=.8+n*.4;'); } });
    const o = new T.Mesh(g, m); o.receiveShadow = true; return o;
  }
}
