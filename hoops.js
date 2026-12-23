// Burning hoops in the air after each ramp. When he takes off, the hoop moves to where he will fly, so he always goes through the middle.
import * as T from './lib/three.module.min.js';
import { HOOP } from './sim.js';
const { min, max, exp, hypot, sin, PI } = Math, SIZE = 3.1;

export function buildHoops(scene, lanes) {
  const fire = new T.RingGeometry(.55, 1.75, 72, 1), core = new T.TorusGeometry(1, .035, 10, 72), time = { value: 0 }, list = []; let warm = 3;
  const flames = () => new T.ShaderMaterial({ uniforms: { time, power: { value: 1 }, seed: { value: Math.random() * 50 } }, transparent: true, depthWrite: false, side: T.DoubleSide, premultipliedAlpha: true, toneMapped: false,
    vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time, power, seed; varying vec2 p;
    float hash(vec2 i) { i.x = mod(i.x, 26.); return fract(sin(dot(i, vec2(127.1, 311.7)) + seed) * 43758.5453); }
    float noise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
    void main() {
      float r = length(p), a = atan(p.y, p.x) / 6.28318 * 26., up = p.y / r, d = r - 1.;
      float n = noise(vec2(a, r * 5. - time * 5.)) * .6 + noise(vec2(a * 2., r * 9. - time * 9.)) * .4;
      float reach = d > 0. ? (.38 + .3 * max(0., up)) * (.75 + .25 * power) : .16, k = 1. - abs(d) / reach, f = clamp(k * 1.25 + (n - .5) * 1.5 * (1. - k * .6), 0., 1.) * smoothstep(0., .25, k);
      vec3 c = mix(vec3(1., .13, .01), vec3(1., .5, .03), smoothstep(.1, .5, f)); c = mix(c, vec3(1., .92, .5), smoothstep(.5, .95, f));
      f *= min(1.4, power); gl_FragColor = vec4(c * f * 1.25, min(1., f * .75)); }` });
  for (const lane of Object.values(lanes)) for (const s of lane.open ? lane.fun.ramps.map(([r]) => r + HOOP) : []) {
    const q = lane.at(s), g = new T.Group(), f = new T.Mesh(fire, flames()), b = new T.Mesh(core, new T.MeshBasicMaterial({ color: '#fff0b8', toneMapped: false })), base = lane.road(s) + 4.9; f.frustumCulled = b.frustumCulled = false; f.renderOrder = 4; f.scale.setScalar(SIZE); b.scale.setScalar(SIZE); g.add(f, b); g.position.set(q.x, base, q.z); g.rotation.y = -q.h; g.userData.guide = true; scene.add(g); list.push({ g, f, lane, s, base, y: base, burst: 9, power: 1 });
  }
  const find = (lane, s) => list.find(h => h.lane.id === lane.id && Math.abs(h.s - s) < 1);
  return { list,
    // He is in the air: go to the height at which he will arrive.
    aim(lane, s, y) { const h = find(lane, s); if (h) h.y = y; },
    // He flew through: the fire flares up, then the hoop comes back.
    pass(lane, s) { const h = find(lane, s); if (h) h.burst = 0; return h?.g.position; },
    update(dt, now, x, z) { time.value = now; if (warm) { warm--; return; } /* The first pictures draw all of them, so nothing stutters later. */ for (const h of list) {
      h.burst += dt; const near = hypot(h.g.position.x - x, h.g.position.z - z) < 170, gone = h.burst > .55 && h.burst < 7; h.g.visible = near && !gone; if (!near) { h.y = h.base; continue; } if (gone) h.y = h.base;
      h.g.position.y += (h.y + sin(now * 1.6 + h.s) * .08 - h.g.position.y) * (1 - exp(-dt * 6)); const flare = h.burst < .55 ? h.burst / .55 : 0, grow = h.burst >= 7 ? min(1, (h.burst - 7) / .8) : 1; h.g.scale.setScalar(max(.01, grow) * (1 + flare * .9)); h.f.material.uniforms.power.value = flare ? 2.2 * (1 - flare) : 1; h.g.children[1].visible = !flare; } }
  };
}
