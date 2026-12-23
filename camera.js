// Film shots that play over the driving camera: the start, big jumps, meeting a friend, arriving, and the replay.
import * as T from './lib/three.module.min.js';
const { sin, cos, min, max } = Math, V = () => new T.Vector3(), ease = t => (t = min(1, max(0, t))) * t * (3 - 2 * t);
// Points are [ahead, right, up] in metres from the car. b makes room for taller cars.
const SHOTS = {
  // From the garage picture, low past the front wheel, along the side and up behind the car.
  start: { dur: 3.1, out: .9, fov: 44, from: 1, eye: [[4.6, -3.4, 1.1], [1.9, -2.9, .5], [-1.5, -3.1, .75], [-5.2, -1.2, 2]], look: [[1.2, 0, .6], [.9, -.4, .55], [.6, 0, .7], [4, 0, 1.1]] },
  // Beside the road while he flies, in slow motion.
  jump: { dur: 1.5, in: .16, out: .5, fov: 39, slow: .42, eye: [[7.5, -5.4, -.1], [4.2, -5.9, .2], [.6, -6, .6]], look: [[.4, 0, .7], [.2, 0, .6], [0, 0, .5]] },
  // A leap through the burning hoop: from low behind him, round his side as he passes the fire, to the front as he comes down.
  leap: { dur: 3.6, in: .3, out: .7, fov: 54, slow: .4, deep: 3.4, eye: [[-7.5, -2.6, -.9], [-5.4, -5.6, -1.6], [.8, -6.8, -1.1], [6.6, -4.8, .3], [8.4, -1.6, 1.2]], look: [[2.5, 0, 1.2], [1.6, 0, 1], [0, 0, .7], [-1.2, 0, .7], [-1, 0, .6]] },
  // The friend who is waving.
  greet: { dur: 1.7, in: .7, out: .8, fov: 40, friend: 1, eye: [[2.4, -2.5, 1.65], [2, -2.3, 1.45]], look: [[0, 0, 1.12], [0, 0, 1.12]] },
  // Over the roof while a friend crosses the street in front of the car.
  cross: { dur: 9, in: .01, out: .6, fov: 52, eye: [[-6.6, 2.8, 4.7], [-5.9, 2.2, 4.4]], look: [[3.6, -2.9, .2], [3.4, -1.7, .2]] },
  // Beside the open door while the friend climbs in.
  board: { dur: 4, in: .01, out: .3, fov: 40, eye: [[-.9, 3.6, 2.6], [.3, 3.5, 2.3]], look: [[0, .9, .7], [.1, .5, .7]] },
  // Both children through the windscreen.
  seated: { dur: 2.3, in: .7, out: .8, fov: 38, eye: [[5.1, 1.9, 1.5], [4.6, .5, 1.45], [4.5, -.6, 1.5]], look: [[.2, .15, .85], [.2, .05, .85], [.2, 0, .85]] },
  // A slow turn around the car and the friend after a ride.
  arrive: { dur: 3.9, in: .01, out: .8, fov: 46, eye: [[6.2, .2, 1.5], [6, 2.4, 1.8], [4.6, 4.4, 2.3]], look: [[.4, 1.6, .9], [.2, 1.7, .95], [0, 1.5, 1]] },
  // A new car in the garage: from low and near to the usual picture.
  show: { dur: 1.5, in: .01, out: 1.25, fov: 50, eye: [[4.4, 3.2, .55], [4.9, 3.5, .8]], look: [[.9, 0, .5], [.4, 0, .5]] }
};
export function makeFilm() {
  const E = V(), L = V(), from = V(), P = [V(), V(), V(), V()], O = V(); let s = null, t = 0, w = 0, origin = null;
  const along = (list, k, out) => { const x = k * (list.length - 1), i = min(list.length - 2, x | 0), f = x - i; [i - 1, i, i + 1, i + 2].forEach((n, j) => P[j].fromArray(list[min(list.length - 1, max(0, n))])); const c = (a, b, d, e) => .5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f ** 3); return out.set(c(P[0].x, P[1].x, P[2].x, P[3].x), c(P[0].y, P[1].y, P[2].y, P[3].y), c(P[0].z, P[1].z, P[2].z, P[3].z)); };
  const place = (p, car, b) => { const f = [sin(car.h), -cos(car.h)], [u, v, y] = [p.x * b, p.y * b, p.z * b]; return p.set((origin || car).x + f[0] * u - f[1] * v, (origin || car).y + y, (origin || car).z + f[1] * u + f[0] * v); };
  return {
    // eye: where the camera is now. friend: the place of the person in the picture.
    play(name, { eye, friend, dur } = {}) { s = { ...SHOTS[name], name }; if (dur) s.dur = dur; t = 0; if (eye) from.copy(eye); origin = s.friend && friend ? O.copy(friend) : null; },
    stop(time = .5) { if (s && t < s.dur - time) { s.out = time; s.cut = t; s.dur = t + time; } },
    end() { s = null; w = 0; },
    get on() { return s?.name || ''; },
    get slow() { return s?.slow ? 1 - (1 - s.slow) * w : 1; },
    // Mixes the shot into eye and look. Returns the lens, or the lens it was given when no shot plays.
    mix(dt, car, size, eye, look, fov) {
      if (!s) return fov; t += dt; if (t >= s.dur) { s = null; w = 0; return fov; }
      const k = ease(t / s.dur) * .6 + t / s.dur * .4; place(along(s.eye, k, E), car, s.friend ? 1 : size); place(along(s.look, k, L), car, s.friend ? 1 : size);
      w = ease((s.dur - t) / s.out); if (s.from) E.lerpVectors(from, E, ease(t / .95)); else w = min(w, ease(t / (s.in || .01))); E.y = max(E.y, s.deep ? max(car.y - s.deep, (car.ground ?? car.y) + .7) : car.y + .15);
      eye.lerp(E, w); look.lerp(L, w); return fov + (s.fov * (fov > 65 ? 1.3 : 1) - fov) * w;
    }
  };
}
// Three small waves that never line up, for bumps and landings.
export const tremble = (t, k, n) => k * (sin(t * 41 + n * 2.1) * .5 + sin(t * 67 + n * 4.7) * .3 + sin(t * 97 + n) * .2);
