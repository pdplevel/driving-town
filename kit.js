// Small tools for building scenery from simple shapes.
import * as T from './lib/three.module.min.js';
const { sin, cos, abs, min, max, PI, hypot } = Math, C = s => new T.Color(s), V = (x, y, z) => new T.Vector3(x, y, z);

// Collects many small shapes into one mesh, coloured per corner.
export class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.m = new T.Matrix4(); }
  at(x, y, z, h = 0) { this.m.makeRotationY(-h).setPosition(x, y, z); return this; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shade) {
    const g = geo.index ? geo.toNonIndexed() : geo, m = this.m.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z)), n = new T.Matrix3().getNormalMatrix(m), p = g.attributes.position, q = g.attributes.normal, v = V(), c = C(color), d = C(color);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (shade) d.copy(c).multiplyScalar(shade(v)); m && v.applyMatrix4(m); this.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(q, i).applyMatrix3(n).normalize(); this.nor.push(v.x, v.y, v.z); this.col.push(d.r, d.g, d.b); }
    return this;
  }
  box(w, h, d, color, x, y, z, rx, ry, rz) { return this.add(new T.BoxGeometry(w, h, d), color, x, y + h / 2, z, rx, ry, rz); }
  cyl(r, h, color, x, y, z, r2 = r, n = 12) { return this.add(new T.CylinderGeometry(r2, r, h, n), color, x, y + h / 2, z); }
  ball(r, color, x, y, z, n = 14) { return this.add(new T.SphereGeometry(r, n, n * .7 | 0), color, x, y, z); }
  flat(w, d, color, x, y, z, h = 0) { return this.add(new T.PlaneGeometry(w, d), color, x, y, z, -PI / 2, 0, -h); }
  geo() { const g = new T.BufferGeometry(); for (const [k, a] of [['position', this.pos], ['normal', this.nor], ['color', this.col]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); return g; }
  mesh(mat, cast = true, receive = true) { const o = new T.Mesh(this.geo(), mat); o.castShadow = cast; o.receiveShadow = receive; return o; }
}
export const std = (o = {}) => new T.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: 0, ...o });
export const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
export const round = (w, h, d, r = .15, s = 3) => { const a = w / 2 - r, b = h / 2 - r, q = new T.Shape(); q.moveTo(-a, -b - r); q.lineTo(a, -b - r); q.absarc(a, -b, r, -PI / 2, 0); q.absarc(a, b, r, 0, PI / 2); q.absarc(-a, b, r, PI / 2, PI); q.absarc(-a, -b, r, PI, PI * 1.5); return new T.ExtrudeGeometry(q, { depth: max(.01, d - r * 2), bevelSize: 0, bevelThickness: r, bevelSegments: s, bevelOffset: -r * .0, curveSegments: 5 }).translate(0, 0, -(d - r * 2) / 2); };
// A side view given as [forward, up] points, made solid. Forward is -z.
export const solid = (pts, w, b = .08) => new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p))), { depth: w - b * 2, bevelSize: b, bevelThickness: b, bevelSegments: 3 }).translate(0, 0, -(w - b * 2) / 2).rotateY(PI / 2);
