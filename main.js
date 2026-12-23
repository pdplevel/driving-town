// Puts the town on screen: camera, controls, speech, scenes and replays. The rules live in sim.js.
import * as T from './lib/three.module.min.js';
import { Town, PLACES, LOT, ZEBRA, TRUCK, HALF, OPEN, BLOCK, LANE, clamp, wrap } from './sim.js';
import { buildSky } from './sky.js';
import { makeBoarding } from './boarding.js';
import { makeFilm, tremble } from './camera.js';
import { buildTown, buildCars, parkCars } from './town.js';
import { buildPeople, makeFriend } from './people.js';
import { buildSmash } from './smash.js';
import { buildEffects } from './effects.js';
import { makeCar } from './car.js';
import { makeSuv } from './suv.js';
import { makeF1 } from './f1.js';
import { makeP4 } from './p4.js';
import { makeTruck } from './truck.js';
import { WHO } from './content.js';
import { buildGuides, goalHtml } from './guides.js';
import { buildHoops } from './hoops.js';
import * as audio from './audio.js';
import { save, persist, reset } from './store.js';
const { sin, cos, abs, min, max, exp, PI, hypot, sqrt } = Math, $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), { fx } = audio;
const PAINT = ['#e8322a', '#1468e0', '#ff6200', '#22a84f', '#8d3fd1', '#ffc91f', '#ff62a8', '#20242c', '#f4f6f8', '#aab2be'], TYRE = ['#24262c', '#e8322a', '#1468e0', '#22a84f', '#8d3fd1'];
const BAYCOL = ['#e8413c', '#2577e3', '#f5a50b', '#2ba84a', '#8e44c9', '#ff7ab8'];

const load = v => window.loading?.to(v); // Lifts the door of the loading picture and lets it be drawn.
await load(.5);

// ---- Screen
const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .95; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(56, 1, .2, 900), sky = buildSky(scene, renderer), roadMap = new Town({ cars: 0, people: 0 }), town = buildTown(scene, roadMap.lanes), smash = buildSmash(scene, roadMap);
let sharp = 1, ceiling = 9, slowT = 0, fastT = 0, frames = 0, frameSum = 0; export const stats = { fps: 0, worst: 0 };
function resize() { const w = innerWidth, h = innerHeight; ceiling = min(devicePixelRatio || 1, sqrt(4.2e6 / (w * h))); sharp = min(sharp === 1 ? ceiling : sharp, ceiling); renderer.setPixelRatio(sharp); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w > h ? 56 : 74; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const setSharp = v => { sharp = v; slowT = fastT = 0; renderer.setPixelRatio(sharp); renderer.setSize(innerWidth, innerHeight, false); };
let trial = null, capped = 0; // Low Power Mode holds Safari at 30 frames. Lower resolution cannot help then, so it is put back.
function tuneSharpness(dt) { // Lowers the resolution when frames are slow. It never climbs back past a level that was slow.
  if (dt > .25) return; frames++; frameSum += dt; if (frameSum < 1) return; const avg = frameSum / frames; stats.fps = 1 / avg; stats.sharp = sharp; frames = frameSum = 0;
  const at30 = abs(avg - 1 / 30) < .0012; if (capped && !at30) { if (++capped > 4) capped = 0; } else if (capped) { capped = 1; return; }
  if (avg > 1 / 50) { fastT = 0; if (++slowT < 2) return; if (trial && trial.n > 1 && at30 && trial.at30) { capped = 1; ceiling = trial.ceiling; setSharp(trial.sharp); trial = null; return; } if (sharp > .75) { trial = trial && at30 && trial.at30 ? { ...trial, n: trial.n + 1 } : { sharp, ceiling, at30, n: 1 }; ceiling = sharp * .95; setSharp(sharp * .86); } }
  else { trial = null; slowT = 0; if (++fastT > 8 && sharp < ceiling * .97) setSharp(min(ceiling, sharp * 1.07)); }
}
$('view').addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 400); });

// ---- World
await load(.6);
let sim, cars, people; const rides = {}; for (const [k, make] of [['car', makeCar], ['suv', makeSuv], ['f1', makeF1], ['p4', makeP4], ['truck', makeTruck]]) { const o = make({ paint: PAINT[save.look[k].paint], tyre: TYRE[save.look[k].tyre] }); o.rotation.order = 'YXZ'; o.visible = k === save.ride; scene.add(o); rides[k] = o; await load(.6 + .04 * Object.keys(rides).length); } const style = () => save.look[save.ride]; let truck = rides[save.ride], openT = 0; parkCars(scene);
await load(.8);
const friends = {}; for (const w of Object.keys(WHO)) { const f = friends[w] = makeFriend(w); f.visible = false; scene.add(f); await load(.8 + .01 * Object.keys(friends).length); }
const faces = {}; { const s = new T.Scene(), c = new T.PerspectiveCamera(28, 1, .1, 20), l = new T.DirectionalLight('#fff', 2.4); l.position.set(-2, 3, -4); s.add(l, new T.HemisphereLight('#fff', '#cbb', 2)); s.background = new T.Color('#bfe0f5'); c.position.set(.35, 1.45, -2.1); c.lookAt(0, 1.34, 0); const r = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(256, 256, false); for (const w of Object.keys(WHO)) { const f = makeFriend(w); s.add(f); renderer.render(s, c); const k = document.createElement('canvas'); k.width = k.height = 256; k.getContext('2d').drawImage(renderer.domElement, 0, 0); faces[w] = { c: k, url: k.toDataURL() }; s.remove(f); } renderer.setPixelRatio(r); resize(); }
function portrait(k) { // A picture of a ride in its current colours, for its button.
  const s = new T.Scene(), c = new T.PerspectiveCamera(24, 1.6, .1, 60), o = rides[k], l = new T.DirectionalLight('#fff3dc', 3), old = [o.position.clone(), o.rotation.clone(), o.visible], w = 480, h = 300, bg = s.background = new T.Color(0); s.environment = scene.environment; l.position.set(3, 5, -4); s.add(l, o); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.visible = true; c.position.set(6.6, 3.1, -9.6).multiplyScalar(o.userData.view.zoom); c.lookAt(0, o.userData.view.py, 0);
  const r = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(w, h, false); const q = document.createElement('canvas'); q.width = w; q.height = h; const g = q.getContext('2d', { willReadFrequently: true }), snapOn = v => { bg.setScalar(v); renderer.render(s, c); g.drawImage(renderer.domElement, 0, 0); return g.getImageData(0, 0, w, h); };
  { const a = snapOn(0), b = snapOn(1).data, d = a.data; for (let i = 0; i < d.length; i += 4) { const k = d[i + 3] = 255 - max(0, b[i + 1] - d[i + 1]); for (let j = 0; j < 3; j++) d[i + j] = k ? min(255, d[i + j] * 255 / k) : 0; } g.putImageData(a, 0, 0); } // Seen on black and on white, the difference gives a clear background.
  scene.add(o); o.position.copy(old[0]); o.rotation.copy(old[1]); o.visible = old[2]; renderer.setPixelRatio(r); resize(); $('ride-' + k).src = q.toDataURL();
}
const PACE = { car: 1, suv: .94, f1: 1.16, p4: 1.07, truck: .92 }; // Top speed on the open roads, compared with the supercar.
function fresh() { sim = new Town({ seed: 1 + (Date.now() % 9973), level: save.level, pace: PACE[save.ride] }); sim.jobIndex = save.next; sim.parked = save.bays; sim.p.s = 5; smash.stackAll(sim); hist.length = 0; }
// A soft dark patch under each ride, where daylight does not reach. It fades when he is in the air.
const under = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const d = g.createImageData(128, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const u = abs(x - 63.5) / 64, v = abs(y - 63.5) / 64, f = (a, k) => clamp((1 - a) / k, 0, 1), q = f(u, .42) * f(v, .24); d.data[(y * 128 + x) * 4 + 3] = 215 * q * q * (3 - 2 * q); } g.putImageData(d, 0, 0); return new T.CanvasTexture(c); })();
const patch = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: under, blending: T.CustomBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); patch.renderOrder = 1; scene.add(patch); for (const o of Object.values(rides)) { o.traverse(m => { if (m.isMesh && !m.material.transparent && !m.renderOrder) m.renderOrder = 2; }); // Drawn after the patch, so it never covers a tyre.
  const b = new T.Box3(); for (const w of o.userData.wheels) b.expandByObject(w.steer); o.userData.foot = b.getSize(V()).add(V(.25, 0, 1.1)); }
await load(.88);
// The cars reflect the town: road below, houses and trees around, sky above.
{ for (const o of Object.values(rides)) o.visible = false; const pm = new T.PMREMGenerator(renderer), tone = renderer.toneMapping; renderer.toneMapping = T.NoToneMapping; const env = pm.fromScene(scene, .004, .3, 900, { size: 256, position: V(-20, 1.1, 2) }).texture; renderer.toneMapping = tone; pm.dispose(); for (const [k, o] of Object.entries(rides)) { o.visible = k === save.ride; o.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial) { m.material.envMap = env; } }); } }
const hist = []; fresh(); cars = buildCars(scene, sim.cars.length); people = buildPeople(scene, sim.people.length);
const guides = buildGuides(scene, town.bays); // The ribbon on the road, the stopping place, the marker and the bay numbers.
const vfx = buildEffects(scene, { lanes: roadMap.lanes, rides, sun: sky.sun }); smash.fx = vfx; smash.eye = cam.position; const hoops = buildHoops(scene, roadMap.lanes); vfx.onShell = side => fx.firework(side);

// ---- Speech. 2 interrupts, 1 waits its turn, 0 is dropped if someone is talking.
let talking = false, queue = [], speechId = 0;
async function speak(level, ...keys) { if (level === 0 && talking || !keys.length) return; if (level === 1 && talking) { queue = [...queue.slice(-1), keys]; return; } const id = ++speechId; if (level === 2) queue = []; talking = true; await audio.say(...keys); if (id !== speechId) return; talking = false; if (queue.length) speak(1, ...queue.shift()); }
const skill = (k, d) => { save.skill[k] = clamp((save.skill[k] || 0) + d, 0, 6); persist(); }, needs = k => (save.skill[k] || 0) < 4; // Reminders stop once he does it by himself.

// ---- Controls
const input = { go: false, turbo: false, back: false, steer: 0 }, keys = {}; let mode = 'home', scale = 1, idle = 0, askT = 0, clean = true, scenes = [], replay = null, now = 0;
const press = on => { if (input.go === on) return; input.go = on; $('pedal').classList.toggle('down', on); if (on) { idle = 0; $('pedal').classList.remove('glow'); } };
// Turbo sits above the pedal and is also gas, so one thumb does both: press it, or slide up from the pedal. A second finger works too.
const blast = on => { if (input.turbo === on) return; input.turbo = on; $('turbo').classList.toggle('down', on); if (on) { idle = 0; if (sim.p.charge < .15) fx.tap(); } };
const feet = new Map(), feel = () => { press(feet.size > 0); blast(!sim.p.back && [...feet.values()].some(Boolean)); };
for (const id of ['pedal', 'turbo']) { const b = $(id), aim = e => { feet.set(e.pointerId, e.clientY < $('turbo').getBoundingClientRect().bottom + 6); feel(); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); aim(e); }); b.addEventListener('pointermove', e => { if (feet.has(e.pointerId)) aim(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, e => { if (feet.delete(e.pointerId)) feel(); }); }
// The small amber button beside the pedal: brakes first, then backwards.
const backUp = on => { if (input.back === on) return; input.back = on; $('back').classList.toggle('down', on); if (on) idle = 0; };
$('back').addEventListener('pointerdown', e => { e.preventDefault(); $('back').setPointerCapture(e.pointerId); backUp(true); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('back').addEventListener(n, () => backUp(false));
addEventListener('blur', () => { feet.clear(); feel(); backUp(false); });
let shown = -1; function drawTurbo() { // Fills up while it charges, glows when it is ready.
  const p = sim.p, b = $('turbo'), c = p.charge, v = Math.round(c * 50); if (v !== shown) { shown = v; b.style.setProperty('--c', v * 2 + '%'); }
  b.classList.toggle('on', p.turbo); b.classList.toggle('ready', !p.turbo && p.charge >= .6); b.classList.toggle('gone', !!p.back); $('back').classList.toggle('gone', !!p.back); b.classList.toggle('glow', !save.turboSeen && p.belt && !p.turbo && p.v > 3);
}
// The rim follows his finger: a grab on the rim turns it like a real wheel, a grab in the middle slides it left and right. Letting go centres it.
const LOCK = 95 * PI / 180; { const w = $('wheel'); let id = null, x0 = 0, a0 = 0, sum = 0, rim = false; const at = e => { const b = w.getBoundingClientRect(), x = e.clientX - b.x - b.width / 2, y = e.clientY - b.y - b.height / 2; return { a: Math.atan2(y, x), r: hypot(x, y) / b.width * 2 }; };
  w.addEventListener('pointerdown', e => { e.preventDefault(); const q = at(e); id = e.pointerId; x0 = e.clientX; a0 = q.a; sum = 0; rim = q.r > .5; if (q.r < .34) horn(); w.setPointerCapture(id); w.classList.remove('glow'); });
  w.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (rim) { const q = at(e); if (q.r > .25) sum = clamp(sum + wrap(q.a - a0), -LOCK * 1.2, LOCK * 1.2); a0 = q.a; input.steer = clamp(sum / LOCK * 1.25, -1, 1); } else input.steer = clamp((e.clientX - x0) / 90, -1, 1); if (abs(input.steer) > .4 && !save.wheelSeen) { save.wheelSeen = true; persist(); } });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) w.addEventListener(n, () => { id = null; input.steer = 0; }); }
const tap = (id, f) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); audio.init(); f(e); });
let hornT = 0; const horn = () => { fx.horn(); hornT = 1.2; if (Math.random() < .4) setTimeout(fx.bark, 450); };
tap('horn', horn); tap('belt', () => { if ($('belt').hidden) return; $('belt').hidden = true; fx.belt(); sim.p.belt = true; idle = 0; if (needs('go')) speak(2, 'go'); else fx.yes(); if (save.level > 1 && !save.wheelSeen) { speak(1, 'wheel'); $('wheel').classList.add('glow'); } $('pedal').classList.add('glow'); });
tap('goal', () => repeat()); tap('homeBtn', () => fade(goHome)); const lights = on => { save.lights = vfx.lights = on; $('lamp').classList.toggle('on', on); $('lamp').setAttribute('aria-pressed', on); }; lights(save.lights); tap('lamp', () => { lights(!save.lights); fx.lamp(save.lights); persist(); }); tap('start', begin);
addEventListener('keydown', e => { keys[e.key] = 1; if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); if (!e.repeat) press(true); } if (e.key === 'h' && !e.repeat) horn(); if (e.key === 'l' && !e.repeat) { lights(!save.lights); fx.lamp(save.lights); persist(); } if (e.key === 't' && !e.repeat) { press(true); blast(true); } }); addEventListener('keyup', e => { keys[e.key] = 0; if (e.key === ' ' || e.key === 'ArrowUp') press(false); if (e.key === 't') { press(false); blast(false); } });
const ray = new T.Raycaster(), hit = (e, o) => { ray.setFromCamera(new T.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); return ray.intersectObjects(o, true)[0]; };
$('view').addEventListener('pointerdown', e => {
  audio.init(); if (mode === 'home') { const h = hit(e, [truck]); if (h) { if (h.object.material === truck.userData.tyre) dress('tyre', (style().tyre + 1) % TYRE.length); else if (h.object.material === truck.userData.paint) dress('paint', (style().paint + 1) % PAINT.length); else horn(); } return; }
  if (mode === 'drive' && sim.p.seg === sim.drives.lotIn && !sim.job.picked) { let best = null, bd = 110; for (const b of town.bays) { const q = b.pos.clone().project(cam), d = hypot((q.x + 1) / 2 * innerWidth - e.clientX, (1 - q.y) / 2 * innerHeight - e.clientY); if (d < bd) { bd = d; best = b; } } if (best) pickBay(best.n); return; }
  if (mode === 'drive' && hit(e, [truck])) horn();
});
function pickBay(n) { const r = sim.chooseBay(n), want = sim.job.bay; askT = 0; if (r === 'right') { audio.sting('found'); speak(2, 'bayok' + n); $('pedal').classList.add('glow'); } else if (r === 'wrong') { fx.no(); speak(2, 'bayis' + n, 'bayfind' + want); } else if (r === 'taken') { fx.no(); speak(2, 'takenBay', 'bayfind' + want); } }

// ---- Garage
function choose(k) { if (save.ride !== k) { save.ride = k; persist(); truck.visible = false; truck = rides[k]; truck.visible = true; sim.pace = PACE[k]; audio.ready(k); fx.swish(); film.play('show'); } else fx.tap(); openT = 1.6; hop = 1; mark(); }
function dress(k, i) { style()[k] = i; persist(); fx.boing(); truck.userData[k].color.set((k === 'paint' ? PAINT : TYRE)[i]); hop = 1; mark(); portrait(save.ride); }
let hop = 0; const mark = () => { for (const [id, k] of [['paints', 'paint'], ['tyres', 'tyre']]) [...$(id).children].forEach((b, i) => b.classList.toggle('on', i === style()[k])); for (const b of $('rides').children) b.classList.toggle('on', b.dataset.k === save.ride); };
for (const b of $('rides').children) b.addEventListener('pointerdown', e => { e.preventDefault(); audio.init(); choose(b.dataset.k); }); for (const k of Object.keys(rides)) portrait(k);
const TYREPIC = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="49" fill="var(--c)"/><circle cx="50" cy="50" r="46" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="6" stroke-dasharray="5 3.030"/><circle cx="50" cy="50" r="39" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="2"/><circle cx="50" cy="50" r="30" fill="#11141c"/><circle cx="50" cy="50" r="28.500" fill="none" stroke="#e6eaf0" stroke-width="4"/>${[0, 72, 144, 216, 288].map(a => `<path d="M44.500 24 47 48h6l2.500-24-5.500 8z" fill="#cdd3dc" transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="7" fill="#f3f5f8"/><circle cx="50" cy="50" r="3.500" fill="#ff3b22"/><path d="M14 36a39 39 0 0 1 60-17" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3.500" stroke-linecap="round"/></svg>`;
for (const [id, k, list] of [['paints', 'paint', PAINT], ['tyres', 'tyre', TYRE]]) list.forEach((c, i) => { const b = document.createElement('button'); b.style.setProperty('--c', c); if (k === 'tyre') b.innerHTML = TYREPIC; b.setAttribute('aria-label', k + ' colour ' + (i + 1)); b.addEventListener('pointerdown', e => { e.preventDefault(); audio.init(); dress(k, i); }); $(id).append(b); }); mark();
function goHome() { boarding.stop(); film.end(); audio.hush(); talking = false; queue = []; scenes = []; blast(false); press(false); backUp(false); for (const f of Object.values(friends)) { f.visible = false; scene.add(f); } fresh(); mode = 'home'; replay = null; $('replay').hidden = $('hud').hidden = true; $('home').hidden = false; guides.hide(); }
async function begin() { mode = 'drive'; $('home').hidden = true; $('hud').hidden = false; $('wheel').hidden = save.level < 2; $('horn').hidden = save.level > 1; clean = true; sim.level = save.level; sim.nextJob(); sim.drain(); setJob(); $('pedal').classList.remove('glow'); audio.sting('friend'); film.play('start', { eye }); speak(2, 'hello', 'belt'); after(2.5, () => { if (!sim.p.belt) $('belt').hidden = false; }); }
const fade = f => { $('fade').classList.add('on'); setTimeout(() => { f(); $('fade').classList.remove('on'); }, 300); };

// ---- Jobs
const place = n => { const [id, s] = PLACES[n]; return sim.lanes[id].at(s, 3.6); };
const edge = g => g.open ? -.03 : .14; // How high the ground beside the road lies above it, where people stand.
function setJob() { const j = sim.job, f = friends[j.who], q = place(j.from); scene.add(f); f.position.set(q.x, q.y + edge(sim.lanes[PLACES[j.from][0]]), q.z); f.rotation.set(0, -q.h + PI / 2, 0); f.visible = true; f.userData.mode = 'wave'; showGoal(); }
function showGoal(aboard = sim.job?.stage !== 'fetch') { const j = sim.job; if (!j) return; $('goal').innerHTML = goalHtml(aboard ? { face: faces[j.who].url } : { ride: $('ride-' + save.ride).src }, !aboard ? { face: faces[j.who].url } : j.bay ? { bay: j.bay, color: BAYCOL[j.bay - 1] } : { place: j.to }); }
const request = j => j.bay ? 'bayfind' + j.bay : `to_${j.who}_${j.to}`;
function repeat() { const j = sim.job; if (!j) return; fx.tap(); speak(2, j.stage === 'fetch' ? 'meet_' + j.who : request(j), ...(sim.options().length && sim.route[0] ? ['turn' + sim.route[0].turn] : [])); }
const after = (t, f) => scenes.push({ at: now + t, f });
// Doors, and friends getting in and out. Sounds and camera follow what happens there.
const boarding = makeBoarding((name, d) => {
  const getsIn = boarding.mode === 'in';
  if (name === 'open') { fx.door(true); if (getsIn) film.play('board'); } else if (name === 'step') fx.step(); else if (name === 'seat') { fx.boing(); hop = -.45; if (getsIn) film.play('seated'); } else if (name === 'shut') { fx.door(false); hop = -.12; } else if (name === 'smile') hornT = .5;
});
// Where the pavement begins and how high it is, seen from the car.
const curb = () => { const g = sim.p.seg; return g.type !== 'lane' ? [99, 0] : [(g.open ? 3 : HALF - 2.2) - sim.p.l, edge(g) - .002 - (g.open ? .012 : 0)]; };
// The same for the other side of the street, when the friend has to cross it.
const far = () => { const g = sim.p.seg; return sim.street ? [-(2 * LANE + (g.open ? 3 : HALF - 2.2)) - sim.p.l, edge(g) - .002 - (g.open ? .012 : 0)] : null; };
function board(j) { const f = friends[j.who]; audio.sting('friend'); vfx.greet(f.position.x, f.position.y + 1.5, f.position.z); film.play('greet', { friend: f.position, dur: 1.4 }); speak(2, 'hi_' + j.who); const t = boarding.in(truck, f, { now, curb: curb(), far: far(), wave: sim.street ? 1.5 : .5 }); /* Across the street he waits until the traffic has stopped. */ if (sim.street) after(1.4, () => film.play('cross')); after(t - .8, () => { speak(2, request(j)); showGoal(true); }); after(t + 1.4, () => { sim.boarded(); $('belt').hidden = false; speak(1, 'beltAgain'); }); }
function done(j) {
  const f = friends[j.who], g = sim.p.seg, q = g.at(sim.p.s, sim.street ? -2 * LANE - 3.6 : 3.6), t = boarding.out(truck, f, { now, curb: curb(), far: far(), turn: sim.street ? -PI / 2 + .5 : undefined, to: V(q.x, j.bay ? showY : q.y + edge(sim.p.seg), q.z) }); film.play('arrive'); if (sim.street) after(1.7, () => film.play('cross', { dur: t - .7 })); audio.sting('fanfare'); fx.confetti(); vfx.party(truck); speak(2, 'thanks' + save.jobs % 3);
  save.jobs++; save.next = sim.jobIndex; save.clean = clean ? save.clean + 1 : 0; persist(); clean = true;
  after(max(3.8, t + .6), () => { f.userData.mode = 'wave'; sim.finished(); });
}
function watch(e, line) { // Shows what just happened from the other person's side.
  clean = false; blast(false); press(false); backUp(false); fx.squeal(); vfx.squeal(); mode = 'replay'; replay = { t: 0, list: hist.slice(-80), who: e.who, line, said: false }; $('hud').style.visibility = 'hidden'; $('replay').hidden = false; speak(2, line, 'again');
}
function endReplay() { mode = 'drive'; replay = null; sim.retry(); hist.length = 0; $('replay').hidden = true; $('hud').style.visibility = ''; snap = true; }
const ON = {
  job() { setJob(); speak(1, 'meet_' + sim.job.who); }, board: e => board(e.job), done: e => done(e.job),
  ahead() { if (sim.options().length) speak(1, 'turn' + sim.route[0].turn); }, steered() { audio.sting('found'); }, detour() { speak(1, 'detour'); }, around(e) { fx.squeal(); vfx.squeal(); hop = .5; shake = max(shake, .3); after(.4, () => vfx.squeal()); if (!e.goal) speak(1, 'detour'); },
  early() { idle = 0; speak(2, 'still'); }, red(e) { skill('red', -2); watch(e, 'replayRed'); }, scare(e) { watch(e, 'replayPerson'); },
  stopped(e) { idle = 0; const k = e.kind; skill(k, 1); skill('go', 1); if (needs(k) || Math.random() < .35) speak(1, { red: 'redWait', sign: 'signGood', zebra: 'zebraGood' }[k]); else fx.yes(); if (Math.random() < .3) after(1.4, fx.pant); },
  rolled() { clean = false; skill('sign', -1); speak(2, 'rolled'); }, skipped() { clean = false; skill('zebra', -1); speak(2, 'skipped'); }, missed() { speak(2, 'missed'); },
  bump() { fx.thud(.7); vfx.squeal(); hop = -.4; clean = false; speak(0, 'bump'); }, side() { speak(0, 'side'); }, kerb() { fx.bump(.8); hop = .6; },
  smash(e) { smash.smash(sim, e.id, e.v); e.kind === 'ball' ? fx.ball() : fx.crunch(); fx.thud(.7); hop = .5; shake = .7; hornT = .8; speak(0, ['smash1', 'smash2', 'smash3'][fun++ % 3]); }, stack(e) { smash.stack(sim, e.id); },
  boost(e) { fx.boost(); vfx.boost(); if (e.turbo) { hornT = .8; hop = .55; shake = max(shake, .35); if (!save.turboSeen) { save.turboSeen = true; persist(); } } if (!e.turbo || Math.random() < .4) speak(0, 'boost'); }, jump(e) { if (e.leap) { leap(e); return; } const p = sim.p, air = (p.vy + sqrt(max(0, p.vy * p.vy + 15 * (p.y - (p.seg.road?.(p.s) ?? p.y))))) / 7.5; if (air > .55 && now > nextFilm) { nextFilm = now + 14; film.play('jump', { dur: max(1.2, air / .5) }); } fx.jump(); hornT = 1.4; speak(sim.p.air < 1 ? 2 : 0, ['jump1', 'jump2'][fun++ % 2]); }, hoop(e) { const at = hoops.pass(sim.p.seg, e.at); if (at) vfx.hoop(at.x, at.y, at.z); fx.hoop(); audio.sting('found'); shake = max(shake, .7); }, land(e) { if (e.leap) { vfx.blaze = 1.5; vfx.fireworks(e.air > 1.5 ? 7 : 4); fx.thud(1); hornT = 2; } stunt = null; fx.land(e.air); if (e.air > .8) fx.confetti(); hop = -1.1; shake = min(1, e.air * .6); vfx.land(e.air); if (e.air > .8) vfx.confetti(truck.position.x, truck.position.y + 1, truck.position.z); },
  tunnel(e) { if (e.inside) speak(0, 'tunnel'); },
  lot() { askT = 0; $('pedal').classList.remove('glow'); speak(2, 'lot', 'bayfind' + sim.job.bay); }, reverse() { speak(1, 'backOut'); $('pedal').classList.add('glow'); }, forward() { speak(1, 'forward'); }
};
// A big jump. Rockets, one of three stunts in turn, and the film camera in slow motion.
let stunt = null, stunts = 0;
function leap(e) { const kind = e.time > 1.35 ? ['roll', 'flip', 'spin'][stunts++ % 3] : ''; stunt = { kind, from: sim.p.air + .12, to: e.time - .3 }; if (e.hoop !== null) hoops.aim(sim.p.seg, e.at, e.hoop + .65); vfx.ignite(); fx.rocket((e.time - .2) * 1.9); fx.jump(); hornT = 2; shake = .5; nextFilm = now + 6; film.play('leap', { dur: max(1.4, (e.time - .25) / .52) }); speak(2, ['jump1', 'jump2'][fun++ % 2]); }
let fun = 0, nextFilm = 0; const told = {}; const once = (k, cond, f) => { if (cond && !told[k]) f(); told[k] = cond; };
function coach(dt) { // Speaks before he needs to act.
  const p = sim.p, line = sim.toLine(), sig = p.seg.stop?.kind === 'signal' ? sim.color(p.seg.stop.axis) : null, moving = p.v > .4;
  once('red', !!sig && sig !== 'green' && line < 24 && moving, () => needs('red') && speak(2, 'red')); once('sign', p.seg.stop?.kind === 'stop' && line < 20 && moving, () => needs('sign') && speak(2, 'sign'));
  once('green', sig === 'green' && line < 14 && told.waited, () => { speak(1, 'green'); $('pedal').classList.add('glow'); }); told.waited = sig ? (sig !== 'green' && line < 14 && !moving) || (told.waited && sig !== 'green') : false;
  const z = /^(-1,0>0,0|0,0>-1,0)$/.test(p.seg.id) ? ZEBRA.s - p.s - p.half : 99; once('zebra', z > 3 && z < 20 && moving && sim.zebra.waiting > 0, () => needs('zebra') && speak(2, 'zebra'));
  once('sea', p.seg.id === '1,0>2,0' && p.s > 84, () => speak(0, 'sea'));
  const T2 = sim.target; once('here', !!T2 && !T2.lot && T2.seg === p.seg && T2.s - p.s < 11 && T2.s - p.s > -3, () => speak(1, 'stopHere'));
  const free = p.belt && !p.hold && !input.go && !input.back && !(sig && sig !== 'green' && line < 14) && !(z < 8 && z > 0 && (sim.zebra.waiting || sim.zebra.crossing)) && !(p.seg === sim.drives.lotIn && !sim.job.picked); idle = free ? idle + dt : 0; if (idle > 7) { idle = -4; speak(0, p.back ? 'backOut' : 'go'); $('pedal').classList.add('glow'); }
  if (p.seg === sim.drives.lotIn && !sim.job.picked) { askT += dt; if (askT > 9) { askT = 0; speak(0, 'bayfind' + sim.job.bay); } }
}
// A curved arrow around the wheel shows which way the next turn goes.
function cue() { const p = sim.p, t = mode === 'drive' && !p.hold && save.level > 1 && (p.seg.type === 'turn' ? '' : sim.toLine() < 22 && sim.options().length ? sim.route[0]?.turn : ''), c = $('cue'); const k = t === 'L' || t === 'R' ? t : ''; if (c.getAttribute('class') !== k) c.setAttribute('class', k); }

// ---- Parents
{ const g = $('gear'); let t = null, n = 0; const stop = () => { clearInterval(t); t = null; g.classList.remove('hold'); }; g.addEventListener('pointerdown', e => { e.preventDefault(); n = 0; g.classList.add('hold'); g.style.setProperty('--p', '0%'); stop.t = clearInterval(t); t = setInterval(() => { n += 5; g.style.setProperty('--p', n + '%'); if (n >= 100) { stop(); panel(); $('parent').hidden = false; audio.roll(0, false, false, save.ride); } }, 100); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) g.addEventListener(k, stop);
  const panel = () => { for (const b of $('levels').children) b.classList.toggle('on', +b.dataset.l === save.level); $('music').textContent = save.music ? 'Music on' : 'Music off'; $('music').classList.toggle('on', save.music); $('stats').textContent = `${save.jobs} ${save.jobs === 1 ? 'ride' : 'rides'} finished. Picture: ${Math.round(stats.fps)} frames per second.`; };
  for (const b of $('levels').children) b.onclick = () => { save.level = +b.dataset.l; sim.level = save.level; $('wheel').hidden = save.level < 2; $('horn').hidden = save.level > 1; persist(); panel(); }; $('music').onclick = () => { save.music = !save.music; audio.setMusic(save.music); persist(); panel(); }; $('close').onclick = () => $('parent').hidden = true;
  let sure = 0; $('wipe').onclick = () => { if (Date.now() - sure > 4000) { sure = Date.now(); $('wipe').textContent = 'Tap again to erase his progress'; return; } reset(); location.reload(); }; }
document.addEventListener('visibilitychange', () => { audio.suspend(document.hidden); blast(false); press(false); }); for (const n of ['pointerup', 'touchend', 'click']) document.addEventListener(n, () => { audio.init(); }, true); // Safari only starts sound when a touch ends.
document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

// ---- Drawing
// How far the surface lies above the road's own height. Driveways and the car park are a step up.
const kerb = (g, x, z) => { if (g.type === 'lane' || g.type === 'turn') return g.open || g.from?.open || g.out?.open ? .014 : .002; const off = v => min(abs(v), abs(abs(v) - BLOCK)), t = clamp((min(off(x), off(z)) - HALF + .5) / 1.2, 0, 1); return (x < 0 ? .195 : .172) * t * t * (3 - 2 * t); };
const LAMPS = [[2.2, -9.4], [-2.2, 9.4], [9.4, 2.2], [-9.4, -2.2]]; // The hanging traffic lights: the camera dips below them.
const film = makeFilm(), seen = V(), aim = V(), eye = V(), look = V(), wantE = V(), wantL = V(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = V(1, 1, 1), P = V(), tint = new T.Color(); let snap = true, lastV = 0, pitch = 0, rollA = 0, bounce = 0, bounceV = 0, camH = 0, tickOn = false, showY = 0, tilt = 0, wide = 0, shake = 0, bend = 0, push = 0, held = false;
function drawTruck(q, dt) {
  const u = truck.userData, p = sim.p, live = mode !== 'replay'; if (hop) { bounceV += hop * 3.2; hop = 0; } bounceV += (-bounce * 130 - bounceV * 9) * dt; bounce += bounceV * dt;
  { const y = (q.y || 0) + kerb(q.seg || p.seg, q.x, q.z); if (snap || !dt) showY = y; else showY += (y - showY) * (p.air ? 1 : min(1, dt * 22)); const L = q.seg || p.seg, at = q.s ?? p.s, e = 1.3, want = p.air && live ? clamp(p.vy / max(8, p.v), -.32, .4) * .7 : L.y ? Math.atan((L.y(at + e) - L.y(at - e)) / (2 * e)) : 0; tilt += (want - tilt) * (snap ? 1 : min(1, dt * (p.air ? 4 : 14))); }
  truck.position.set(q.x, showY, q.z); truck.rotation.set(tilt, -q.h, 0); if (stunt?.kind && live && p.air) { const t = clamp((p.air - stunt.from) / (stunt.to - stunt.from), 0, 1), a = t * t * (3 - 2 * t) * 2 * PI, r = truck.rotation, c = .7; if (stunt.kind === 'roll') r.z = -a; else if (stunt.kind === 'flip') r.x += a; else r.y -= a; P.set(0, c, 0).applyEuler(r); truck.position.x -= P.x; truck.position.y += c - P.y; truck.position.z -= P.z; } /* He turns about the middle of the car. */ { const lift = p.air && live ? max(0, showY - (p.seg.road?.(p.s) ?? 0)) : 0; patch.position.set(q.x, showY - lift + .004, q.z); patch.rotation.set(p.air && live ? 0 : tilt, -q.h, 0, 'YXZ'); patch.scale.set(u.foot.x, 1, u.foot.z); patch.material.opacity = .9 * max(0, 1 - lift / 2.5); } const a = dt ? clamp((q.v - lastV) / dt, -9, 9) : 0; lastV = q.v; pitch += (a * .009 - pitch) * min(1, dt * 7); const k = p.seg.k(p.s) + (live ? p.steer * .06 : 0); rollA += (clamp(k * q.v * q.v * .035, -.07, .07) - rollA) * min(1, dt * 6); u.body.rotation.set(pitch, 0, rollA); u.body.position.y = max(u.view.sag ?? -.12, bounce);
  const turn = -Math.atan(k * 2.9) * (p.back ? 1 : 1); for (const w of u.wheels) { w.w.rotation.x -= q.v * dt / w.r; if (w.front) w.steer.rotation.y += (turn - w.steer.rotation.y) * min(1, dt * 10); } u.wheel.rotation.z = turn * 2;
  u.tail.emissiveIntensity = live && !input.go ? 2.4 : .25; u.rev.emissiveIntensity = p.back || live && p.v < -.05 ? 2 : 0; const n = p.seg.type === 'turn' ? p.seg : sim.toLine() < 30 ? sim.nextTurn() : null, side = n && n.turn !== 'S' && (n.type === 'turn') && (p.seg.type === 'turn' || p.seg.next.length > 1) ? (n.turn === 'L' ? 0 : 1) : -1, on = now * 1.5 % 1 < .5; if (side >= 0 && on !== tickOn && mode === 'drive') fx.tick(on); tickOn = on; u.blink.forEach((m, i) => m.emissiveIntensity = i === side && on ? 3 : 0);
  u.pug.position.y = u.pugY + max(0, sin(now * 14)) * (hornT > 0 ? .16 : abs(q.v) * .003) * u.pugJump; openT -= dt; { const want = boarding.wide || openT > 0 ? 1 : 0; u.open = (u.open || 0) + (want - (u.open || 0)) * min(1, dt * 5); if (u.open < .002) u.open = 0; if (u.top) u.top.rotation.x = u.open * .95; if (!boarding.on) for (const e of [-1, 1]) u.doors.set(e, u.open); } u.pug.rotation.y = sin(now * .7) * .5; u.driver.userData.pose(now, 'drive');
}
const spot = { x: 0, y: 0, z: 0, h: 0 }, truckAt = q => Object.assign(spot, { x: q.x, y: showY, z: q.z, h: q.h, ground: sim.p.air ? sim.p.seg.road?.(sim.p.s) ?? 0 : showY });
function drawCamera(q, dt) {
  const p = sim.p, h = q.h, fx2 = sin(h), fz = -cos(h); let rate = 3.6; if (held && !p.hold) snap = true; held = p.hold; // A clean cut when he drives off, so the camera never crosses the car.
  if (mode === 'home') { const a = sin(now * .25) * .35 + .72; const { r, h: up, y } = truck.userData.view; wantE.set(-52 + sin(a) * r, up, 15.5 - cos(a) * r); wantL.set(-52, y, 16); if (innerWidth < innerHeight) wantE.lerp(wantL, -.45); }
  else if (p.seg.type === 'bay' && p.hold) { wantE.set(q.x - fx2 * 6 + cos(h) * 5, 4.2, q.z - fz * 6 + sin(h) * 5); wantL.set(q.x + cos(h) * 1.2, 1.3, q.z + sin(h) * 1.2); rate = 2.4; }
  else if (p.seg.type === 'bay' || p.seg === sim.drives.lotIn && p.s > 5) { wantE.set(LOT.x, 19.5, 6); wantL.set(LOT.x, 0, 27.5); rate = 2.2; }
  else if (p.hold) { wantE.set(q.x + fx2 * 7.4 + cos(h) * .6, 3.3, q.z + fz * 7.4 + sin(h) * .6); wantL.set(q.x + cos(h) * 1.3, 1.45, q.z + sin(h) * 1.3); rate = 2.6; }
  else { camH = snap ? h : camH + wrap(h - camH) * min(1, dt * 4.6); const a = sin(camH), b = -cos(camH), tall = innerWidth < innerHeight ? 1.25 : 1; const out = p.seg === sim.drives.home ? clamp((p.s - 8) / 5, 0, 1) : 1, near = clamp((truck.userData.view.r - 5.6) / 1.8, 0, 1), back = (6.2 + 1.9 * near * out + .2 * out) * (out < 1 ? 1 : tall), high = (3.35 + 1.35 * near) * tall; bend += (clamp(p.seg.k(min(p.s + 9, p.seg.len ?? 1e9)) * 26 + p.steer * .9, -2.6, 2.6) * out - bend) * min(1, dt * 4.5); const pull = p.turbo ? 2.4 : p.boost ? 1.1 : 0; push += (pull - push) * min(1, dt * 2.5); wantE.set(q.x - a * (back + push) - b * bend * -.25, 2.6 + (high - 2.6) * out, q.z - b * (back + push) - a * bend * .25); { let d = 99; for (const [x, z] of LAMPS) d = min(d, hypot(wantE.x - x, wantE.z - z)); const t = clamp((d - 2) / 6, 0, 1); wantE.y = min(wantE.y, 2.85 + t * t * 4); } wantL.set(q.x + a * 7 - b * bend, 1.15 + .6 * near, q.z + b * 7 + a * bend); // Low cars get a lower, closer camera.
    rate = 9; }
  if (p.hold || mode === 'home' || p.seg.type === 'bay') camH = h; if (mode !== 'home') { const y = showY; wantE.y += y; wantL.y += y + (p.seg.open && !p.hold ? tilt * 6 : 0); } wide += ((mode === 'drive' ? clamp(q.v - 8.5, 0, 11) * 1.5 + (p.air > .2 ? 5 : 0) : 0) - wide) * min(1, dt * 3); cam.fov = (innerWidth > innerHeight ? 56 : 74) + wide; cam.updateProjectionMatrix(); shake = max(0, shake - dt * 2);
  const k = snap ? 1 : 1 - exp(-dt * rate); eye.lerp(wantE, k); look.lerp(wantL, k); snap = false; seen.copy(eye); aim.copy(look); cam.fov = film.mix(dt / film.slow, truckAt(q), truck.userData.view.r / 6.1, seen, aim, cam.fov); cam.updateProjectionMatrix();
  if (shake) { seen.y += tremble(now, shake * .16, 1); aim.x += tremble(now, shake * .2, 2); aim.y += tremble(now, shake * .3, 3); } cam.position.copy(seen); cam.lookAt(aim); cam.rotateZ(-rollA * .35 * (mode === 'drive' && !film.on ? 1 : 0)); $('hud').classList.toggle('leap', film.on === 'leap'); $('hud').classList.toggle('film', film.on === 'start' || film.on === 'arrive' || film.on === 'seated' || film.on === 'greet');
}
function drawReplay(dt) {
  const r = replay; r.t += dt; const n = r.list.length, i = min(n - 1, r.t * 30 * .62), a = r.list[i | 0], b = r.list[min(n - 1, (i | 0) + 1)], f = i % 1, mix = (u, v) => ({ ...u, x: u.x + (v.x - u.x) * f, z: u.z + (v.z - u.z) * f, h: u.h + wrap(v.h - u.h) * f }), end = i >= n - 1; if (!n) return endReplay();
  const q = mix(a.p, b.p), crowd = a.people.map((u, j) => mix(u, b.people[j])); r.endT = end ? (r.endT || 0) + dt : 0; const last = r.list[n - 1].p; const rise = 1 - exp(-r.t * 1.5), drift = r.t * .22; let lens = 44;
  if (r.who != null) { const w = crowd[r.who], dx = w.x - q.x, dz = w.z - q.z, d = hypot(dx, dz) || 1, near = end ? min(1, r.endT * 1.6) : 0; w.y = end ? abs(sin(r.endT * 9)) * .35 * max(0, 1 - r.endT) : 0; if (end) { w.wait = true; w.moving = false; }
    // From above down to the walker's own height, then close to the walker.
    const off = 2.6 + (1 - rise) * 3.4; wantE.set(w.x + dx / d * off - dz / d * (1.1 + drift), 1.75 + (1 - rise) * 4.6, w.z + dz / d * off + dx / d * (1.1 + drift)); wantL.set(q.x + (w.x - q.x) * near * .55, 1.1, q.z + (w.z - q.z) * near * .55); lens = 50 - near * 9; }
  else { // First the red lamp, then wide to the car that drives past it. The lamp hangs on the far side of the middle junction.
    const h = r.list[0].p.h, fx2 = sin(h), fz = -cos(h), at = (o, a, b, y) => o.set(fx2 * a - fz * b, y, fz * a + fx2 * b), s = 1 - clamp((r.t - .8) / .9, 0, 1), up = s * s * (3 - 2 * s); const o = r.list[0].p, back = o.x * fx2 + o.z * fz, far = hypot(q.x - o.x, q.z - o.z); at(wantE, back - 6.5 + drift, 4.6, 1.9); at(wantL, 9.4, 2.2, 6.6); wantL.lerp(P.set(q.x, 1.1 + far * .07, q.z), (1 - up) * .85); lens = 13 + (1 - up) * max(18, 40 - far * .9); }
  const k = r.t < .05 ? 1 : 1 - exp(-dt * 7); eye.lerp(wantE, k); look.lerp(wantL, k); cam.fov = lens * (innerWidth > innerHeight ? 1 : 1.3); cam.updateProjectionMatrix(); cam.position.copy(eye); cam.lookAt(look); drawTruck(q, dt); cars.update(a.cars.map((u, j) => mix(u, b.cars[j])), vans); people.update(crowd, now); town.setLights(a.ns, a.ew, a.walk); if (r.endT > 1.9) endReplay();
}
const vans = sim.cars.map(c => c.van); let recT = 0;
function drawExtras(dt) {
  guides.update(sim, { mode, now, dt, eye, faces, film: film.on });
  town.open.update(now, dt); smash.update(dt); hoops.update(dt, now, truck.position.x, truck.position.z); vfx.update(dt, { heading: mode === 'drive' && sim.p.air && stunt ? sim.pose(sim.p).h : undefined, car: truck, name: save.ride, p: sim.p, v: lastV, go: input.go, live: mode === 'drive', cam });
  town.ducks.forEach((d, i) => { const a = now * .16 - i * .16, jump = hornT > 0 ? abs(sin(now * 11 + i)) * .6 : 0; d.position.set(-40 + cos(a) * 5.6, .2 + jump + sin(now * 2 + i) * .02, -38 + sin(a) * 4.2); d.rotation.y = -a - PI; }); town.beacons.forEach(b => b.material.emissiveIntensity = now % 1.2 < .6 ? 2.4 : .3);
  for (const [k, f] of Object.entries(friends)) if (f.visible) { f.userData.pose(now, f.userData.mode); void k; } boarding.update(dt, now);
  hornT -= dt; sky.mat.uniforms.t.value = now;
}
function advance(dt) { // One slice of game time.
  now += dt; if (mode === 'replay') return; if (mode === 'drive') { for (const s of scenes.filter(s => s.at <= now)) { scenes.splice(scenes.indexOf(s), 1); s.f(); } const st = keys.ArrowLeft ? -1 : keys.ArrowRight ? 1 : input.steer; sim.step(dt, { go: input.go, turbo: input.turbo, back: input.back || !!keys.ArrowDown, steer: st }); for (const e of sim.drain()) { ON[e.type]?.(e); if (mode !== 'drive') break; } if (mode === 'drive') coach(dt); recT += dt; if (recT > 1 / 30) { recT %= 1 / 30; hist.push(sim.snapshot()); if (hist.length > 90) hist.shift(); } } else { sim.stepLight(dt); sim.stepPeople(dt); sim.stepCars(dt); }
}
function sound() { // Engine, road noise, background and music for where the car is now.
  const p = sim.p, on = mode === 'drive', road = p.seg.open, m = road === 'coast' ? p.seg.toMid(p.s) : -1, [b0, b1] = OPEN.coast.bridge;
  audio.roll(on ? abs(p.v) : 0, on && !p.flying, mode !== 'home', save.ride, on && input.go, m > b0 && m < b1 ? 'deck' : road && p.l > 1.05 ? 'grass' : 'road', on && !!p.inside);
  audio.ambience(mode === 'home' ? 'garage' : road || 'town', on ? abs(p.v) : 0); audio.setScene(mode === 'home' ? 'garage' : road || 'town'); audio.setEnergy(on && road && (p.boost || p.flying || p.v > 15 * sim.pace) ? 1 : 0);
}
function draw(dt) {
  if (mode === 'replay') drawReplay(dt); else { const q = { ...sim.pose(sim.p), v: sim.p.v }; drawTruck(q, dt); drawCamera(q, dt); cars.update(sim.cars.map(c => ({ ...sim.pose(c), brake: c.brake })), vans); people.update(sim.people, now); town.setLights(sim.color('NS'), sim.color('EW'), sim.walking); }
  cue(); drawExtras(dt); $('rim').style.transform = `rotate(${sim.p.steer * 95}deg)`; $('pedal').classList.toggle('back', !!sim.p.back); drawTurbo(); sound(); sky.follow(mode === 'replay' ? truck.position.x : look.x, mode === 'replay' ? truck.position.z : look.z); if (shot) { cam.position.set(...shot[0]); cam.lookAt(...shot[1]); } renderer.render(scene, cam);
}
let shot = null, last = 0; function frame(t) { requestAnimationFrame(frame); const raw = (t - last) / 1000; last = t; if (document.hidden || !$('parent').hidden) return; const dt = clamp(raw, 0, .05); tuneSharpness(raw); if (!frozen) { const g = dt * scale * film.slow, n = Math.ceil(g / .02) || 1; for (let i = 0; i < n; i++) advance(g / n); } draw(frozen ? 0 : dt * film.slow); }
let frozen = false; window.drive = { get sim() { return sim; }, get mode() { return mode; }, set stunts(n) { stunts = n; }, input, save, stats, renderer, press, begin, pickBay, advance, draw, freeze: v => frozen = v, speed: v => scale = v, cam, hist, scene, vfx, smash, view: (e, l) => shot = e && [e, l], open: s => openT = s, choose, boarding, film, watch, snap: () => snap = true };
audio.setMusic(save.music); audio.load('buddy'); (document.fonts?.ready || Promise.resolve()).then(() => { $('home').hidden = false; requestAnimationFrame(t => { last = t; frame(t); window.loading?.to(1); requestAnimationFrame(() => requestAnimationFrame(() => window.loading ? window.loading.done() : $('load').hidden = true)); }); }); // The first pictures are slow, so the garage stays shut until they are drawn.
