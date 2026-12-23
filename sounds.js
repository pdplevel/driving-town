// Every sound except music and speech: engines, road, effects and the air of each place. The recordings are built by tools/sounds/build.mjs.
const { abs, min, max, exp, log, random, PI, sin, cos } = Math, clamp = (x, a, b) => x < a ? a : x > b ? b : x, any = (a, b) => a + (b - a) * random();
let index = null; const packs = {}, waiting = {}; let base = './sounds/', asked = null;
// Fetches the files. Call it early; it needs no sound permission. A missing file only means silence.
export function preload(from = base) {
  base = from; return asked ||= fetch(base + 'index.json').then(r => r.ok ? r.json() : null).then(i => { index = i; return i ? Promise.all(['effects', 'places'].map(pack)) : null; }).catch(() => null);
}
const pack = f => waiting[f] ||= fetch(`${base}${f}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).then(b => packs[f] = b).catch(() => null);

// Gears: road speed in metres a second at the red line of each gear. up: part of the red line where it changes up. pop: crackles when he lifts off.
const RIDES = {
  car: { gear: [5.2, 10, 17, 23], up: .74, time: .16, pop: 1, revs: [900, 1700, 2800, 4300, 6200, 8300], quick: .05, vol: 1 },
  suv: { gear: [6.2, 12, 19, 28], up: .58, time: .3, pop: 0, revs: [680, 1200, 1900, 2900, 4300], quick: .1, vol: .85 },
  f1: { gear: [4.2, 6.8, 10, 14, 18.8, 24], up: .8, time: .07, pop: .8, revs: [3900, 5900, 8300, 11200, 14600], quick: .035, vol: .88, blend: 1.1 },
  p4: { gear: [5.2, 9.2, 14, 19, 24], up: .76, time: .24, pop: 1.2, revs: [1000, 1900, 3000, 4500, 6300, 8100], quick: .06, vol: 1 },
  truck: { gear: [5.4, 10.5, 17.5, 25], up: .66, time: .34, pop: .35, revs: [620, 1050, 1650, 2500, 3600, 4900], quick: .09, vol: 1 }
};
const PLACES = { garage: { hall: 1, call: [['bird', 6, .3]], every: [9, 18] }, town: { hum: 1, call: [['bird', 6, 1], ['bird', 6, .8], ['bird', 6, .6], ['quack', 2, .7], ['bicycle', 1, .8], ['church', 1, .9]], every: [3, 8] }, coast: { waves: 1, call: [['gull', 3, 1], ['gull', 3, .7], ['mast', 3, 1]], every: [4, 10] }, mountain: { breeze: 1, stream: 1, call: [['eagle', 2, 1], ['bird', 6, .8], ['bird', 6, .5]], every: [5, 12] } }, BEDS = ['hall', 'hum', 'waves', 'breeze', 'stream'];

export function makeSounds(ac, out) {
  const G = (v, to) => { const n = ac.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }, LP = (f, to) => { const n = ac.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.Q.value = .5; n.connect(to); return n; };
  const all = G(1, out), low = G(1, all), hits = G(1, all), air = G(1, low), road = G(1, low), tone = LP(6000, low), motor = G(1, tone), roadTone = LP(4000, road), cry = G(1, air), live = () => ac.state === 'running' || !!ac.startRendering, ease = (p, v, t) => p.setTargetAtTime(v, ac.currentTime, t);
  const got = new Map(), bufs = new Map(); // promises, and buffers that are ready
  function get(name) {
    if (got.has(name)) return got.get(name); const c = index?.clips[name]; if (!c) return Promise.resolve(null);
    const p = pack(c.f).then(b => b && new Promise(r => { const q = ac.decodeAudioData(b.slice(c.a, c.a + c.n), r, () => r(null)); q?.catch?.(() => r(null)); })).then(b => { if (b) { b.c = c; b.at = c.loop ? (c.mark ? c.from + peakAt(b) - c.mark : c.from) : onset(b); bufs.set(name, b); } return b; }).catch(() => null);
    got.set(name, p); return p;
  }
  // Decoders differ in how much silence they leave in front, so the start is looked up in the sound itself.
  const onset = b => { const d = b.getChannelData(0); let i = 0; while (i < d.length && abs(d[i]) < .012) i++; return max(0, i / b.sampleRate - .0015); };
  const peakAt = b => { const d = b.getChannelData(0), n = b.sampleRate * .085 | 0; let m = 0, k = 0; for (let i = 0; i < n; i++) if (d[i] > m) { m = d[i]; k = i; } return k / b.sampleRate; };

  // ---- Single sounds
  const versions = {}, lastOne = {}, lastAt = {};
  const names = n => versions[n] ||= index?.clips[n] ? [n] : [...Array(9)].map((_, i) => n + i).filter(k => index?.clips[k]);
  // o: v loudness, r pitch, at seconds from now, pan -1 to 1, vary how much the pitch may differ, to where it goes.
  function play(name, { v = 1, r = 1, at = 0, pan = 0, vary = .035, to = hits, gap = .03 } = {}) {
    if (!index) return; const list = names(name), t = ac.currentTime; if (!list.length || t + at < (lastAt[name] ?? -1) + gap) return; let k = list[random() * list.length | 0]; if (k === lastOne[name] && list.length > 1) k = list[(list.indexOf(k) + 1) % list.length]; lastOne[name] = k; lastAt[name] = t + at;
    const go = b => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = r * (1 + any(-vary, vary)); g.gain.value = b.c.g * v * (vary ? any(.88, 1.05) : 1); s.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to); s.onended = () => g.disconnect(); s.start(max(ac.currentTime, t + at), b.at); };
    const b = bufs.get(k); if (b) { if (live()) go(b); } else { const asked = performance.now(); get(k).then(b => { if (b && performance.now() - asked < 400) go(b); }); } // the very first touch may come before the sound is ready
  }
  const NOTE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const bar = (n, o) => n < -5 ? play('woodLow', { ...o, r: 2 ** ((n + 12) / 12), vary: 0, gap: 0 }) : n < 7 ? play('wood', { ...o, r: 2 ** (n / 12), vary: 0, gap: 0 }) : play('woodHigh', { ...o, r: 2 ** ((n - 12) / 12), vary: 0, gap: 0 }); // n: half tones above middle C's octave
  const chime = (n, o) => n < 19 ? play('metal', { ...o, r: 2 ** ((n - 12) / 12), vary: 0, gap: 0 }) : play('metalHigh', { ...o, r: 2 ** ((n - 24) / 12), vary: 0, gap: 0 });
  let ride = 'truck', turn = 0, hiss = null; const noise = () => { if (!hiss) { const n = ac.sampleRate * 2; hiss = ac.createBuffer(1, n, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < n; i++) d[i] = random() * 2 - 1; } const s = ac.createBufferSource(); s.buffer = hiss; s.loop = true; return s; };
  const fx = {
    coin(n = 0) { const k = NOTE[n % NOTE.length]; bar(k, { v: .8 }); chime(k + 12, { at: .06, v: .8 }); },
    thud(v = 1) { play('thud', { v }); }, bump(v = 1) { play('thud', { v: v * .8, r: 1.08 }); }, boing() { play('boing', { vary: .06 }); },
    crunch() { play('crunch', { vary: .06 }); }, crash() { play('crash', { vary: .05 }); }, ball() { play('ball', { vary: .06 }); }, pin() { play('pin', { vary: .1 }); }, fall() { play('fall'); },
    whoosh() { play('whoosh'); }, boost() { play('boost', { r: { suv: .94, f1: 1.1, truck: .9 }[ride] || 1 }); }, jump() { play('jump'); }, land(a = 1) { play('land', { v: clamp(.55 + a * .4, .5, 1.1), r: { truck: .92, f1: 1.12, car: 1.04, p4: 1.06 }[ride] || 1 }); },
    // A rising figure on wooden bars with a bell on top. Three figures take turns.
    yes() { const f = [[0, 4, 7, 12], [0, 7, 4, 12], [4, 7, 9, 12]][turn++ % 3]; f.forEach((n, i) => bar(n, { at: i * .075, v: .7 + i * .06 })); chime(f[3] + 12, { at: .235, v: .55 }); },
    win() { [0, 0, 0, 4, 7, 4, 7, 12].forEach((n, i) => { bar(n, { at: i * .12, v: i === 7 ? .85 : .7 }); if (i > 3) bar(n - 12, { at: i * .12, v: .4 }); }); [12, 16, 19, 24].forEach((n, i) => chime(n, { at: .84 + i * .055, v: .65 - i * .07 })); bar(4, { at: .84, v: .5 }); bar(7, { at: .845, v: .5 }); },
    no() { bar(-8, { v: .75 }); bar(-12, { at: .15, v: .7 }); },
    horn(v = 1, kind = ride) { play(index?.clips['horn_' + kind] ? 'horn_' + kind : 'horn_car', { v, vary: .004, gap: .12 }); },
    // Made here from noise: rockets, the burning hoop and fireworks.
    rocket(secs = 3) { if (!live()) return; const t = ac.currentTime, f = LP(300, hits), g = G(0, f), s = noise(), h = ac.createOscillator(), k = G(.5, g); f.Q.value = 1.2; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(2600, t + .25); f.frequency.exponentialRampToValueAtTime(900, t + secs * .6); f.frequency.exponentialRampToValueAtTime(260, t + secs); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.34, t + .08); g.gain.linearRampToValueAtTime(.2, t + .6); g.gain.setValueAtTime(.2, t + secs * .7); g.gain.linearRampToValueAtTime(0, t + secs); s.connect(g); h.type = 'sawtooth'; h.frequency.setValueAtTime(48, t); h.frequency.linearRampToValueAtTime(92, t + secs * .5); h.frequency.linearRampToValueAtTime(50, t + secs); h.connect(k); s.start(t); h.start(t); s.stop(t + secs); h.stop(t + secs); s.onended = () => f.disconnect(); },
    lamp(on) { if (!live()) return; const t = ac.currentTime; for (const [at, f, v] of [[0, 1500, .5], [.035, on ? 2300 : 900, .4]]) { const s = noise(), b = ac.createBiquadFilter(), g = G(0, hits); b.type = 'bandpass'; b.Q.value = 3; b.frequency.value = f; g.gain.setValueAtTime(v * 2.4, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + .05); s.connect(b); b.connect(g); s.start(t + at); s.stop(t + at + .06); s.onended = () => g.disconnect(); } if (on) [16, 23].forEach((n, i) => chime(n, { at: .06 + i * .07, v: .5 })); },
    hoop() { if (!live()) return; const t = ac.currentTime, f = ac.createBiquadFilter(), g = G(0, hits), s = noise(); f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3200, t + .22); f.frequency.exponentialRampToValueAtTime(300, t + .9); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.55, t + .16); g.gain.exponentialRampToValueAtTime(.001, t + .9); s.connect(f); f.connect(g); s.start(t); s.stop(t + .95); s.onended = () => g.disconnect(); [12, 16, 19, 24].forEach((n, i) => chime(n, { at: .1 + i * .05, v: .7 })); },
    firework(pan = 0) { if (!live()) return; const t = ac.currentTime, p = ac.createStereoPanner?.(), to = p || hits; if (p) { p.pan.value = clamp(pan, -.8, .8); p.connect(hits); } const f = LP(1100, to), g = G(0, f), s = noise(); f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(140, t + .5); g.gain.setValueAtTime(1.7, t); g.gain.exponentialRampToValueAtTime(.001, t + .9); s.connect(g); s.start(t); s.stop(t + .95); for (let i = 0; i < 12; i++) { const c = noise(), h = G(0, to), a = t + .2 + random() * .9; h.gain.setValueAtTime(any(.06, .2), a); h.gain.exponentialRampToValueAtTime(.001, a + .03); c.connect(h); c.start(a, random()); c.stop(a + .04); } setTimeout(() => { f.disconnect(); p?.disconnect(); }, 1600); },
    belt() { play('belt'); }, tick(on) { play(on ? 'tickOn' : 'tickOff', { vary: .01 }); }, squeal() { play('squeal', { vary: .05 }); },
    bark() { play('bark', { vary: .06, pan: .15 }); }, pant() { play('pant', { pan: .15 }); }, tap() { play('tap', { vary: .03 }); }, swish() { play('swish'); },
    door(open = true) { const r = { truck: .88, suv: .95, f1: 1.2, p4: 1.12 }[ride] || 1; play(open ? 'doorOpen' : 'doorClose', { r }); }, step(v = 1) { play('step', { v, vary: .08 }); }, confetti() { play('confetti'); }
  };

  // ---- Engine
  // All loops of one engine start together and run at speeds in step with the revs, so the pistons of every recording stay in phase and mix cleanly.
  let E = null, lastT = 0, seen = 0, acc = 0, effort = 0, steady = 0, gear = 0, shift = 0, blip = 0, revs = 0, load = 0, offAt = -99, wasOn = false, popped = 0, startAt = -9, still = true, went = 0, deckAt = 0; const loops = {};
  function stopEngine() { if (!E) return; const e = E; E = null; ease(e.gain.gain, 0, .09); const t = ac.currentTime + .6; for (const l of e.list) l.src.stop(t); e.list[0].src.onended = () => e.gain.disconnect(); }
  function startEngine(kind, loud) {
    const R = RIDES[kind], want = kind + '_'; stopEngine(); const e = E = { kind, R, gain: G(0, motor), list: [], ready: false }; revs = R.revs[0]; gear = 0; load = 0;
    pack(kind).then(() => Promise.all(Object.keys(index?.clips || {}).filter(k => k.startsWith(want)).map(get))).then(() => {
      if (E !== e) return; const t0 = ac.currentTime + .03; R.revs.forEach((_, i) => { for (const s of i ? ['pull', 'coast'] : ['idle']) { const b = bufs.get(want + s + (i || '')); if (!b) continue; const src = ac.createBufferSource(), g = G(0, e.gain); src.buffer = b; src.loop = true; src.loopStart = b.at; src.loopEnd = b.at + b.c.loop; src.playbackRate.value = revs / b.c.rpm; src.connect(g); src.start(t0, b.at); e.list.push({ src, g, i, s, rpm: b.c.rpm, k: b.c.g, was: 0 }); } });
      if (!e.list.length) { E = null; E = { kind, R, gain: e.gain, list: [], ready: false }; return; } e.ready = true; const s = bufs.get(want + 'start'); startAt = -9; if (loud && s) { startAt = ac.currentTime; play(want + 'start', { vary: 0, to: motor, v: R.vol }); e.gain.gain.setTargetAtTime(1, ac.currentTime + s.duration - .75, .22); } else ease(e.gain.gain, 1, .15);
      for (const k of [...got.keys()]) for (const o of Object.keys(RIDES)) if (o !== kind && k.startsWith(o + '_')) { got.delete(k); bufs.delete(k); } // only the engine in use stays in memory
    });
  }
  function engine(dt, v, on, kind, pedal, ground) {
    if (on && (!E || E.kind !== kind)) startEngine(kind, !wasOn && ac.currentTime - offAt > 6); if (!on && wasOn) offAt = ac.currentTime; if (!on && E && ac.currentTime - offAt > .25) stopEngine(); wasOn = on; if (!E?.ready) return;
    const R = E.R, idle = R.revs[0], red = R.revs[R.revs.length - 1], n = R.gear.length; effort += (clamp(acc / 3, 0, 1) - effort) * min(1, dt / (acc / 3 > effort ? .1 : .9)); steady = pedal && abs(acc) < .7 && v > 1 ? steady + dt : 0;
    const part = v / R.gear[gear], top = steady > 1.4 ? .5 : acc > 6 ? .97 : R.up; shift -= dt; blip -= dt; 
    if (shift < -.12 && ground) { if (part > top && gear < n - 1) { gear++; shift = R.time; } else if (gear && v / R.gear[gear - 1] < (pedal ? (acc > 1 ? R.up * .84 : .4) : .42)) { gear--; shift = R.time * .6; blip = pedal ? 0 : .13; } }
    const slip = pedal && v < 2.2 ? idle + (red - idle) * (.2 + .1 * min(1, v)) * (R.revs[0] > 3000 ? .7 : 1) : idle, want = min(red * 1.02, max(slip, v / R.gear[gear] * red) * (ground ? 1 : pedal ? 1.14 : .94) + (blip > 0 ? (red - idle) * .08 : 0));
    revs += (want - revs) * (1 - exp(-dt / (shift > 0 ? R.time * .38 : v < 1 ? .16 : R.quick))); revs = max(idle, revs); const w = (revs - idle) / (red - idle);
    const L = shift > 0 ? (blip > 0 ? .7 : .12) : pedal ? clamp(.42 + .58 * effort + (ground ? 0 : .3), 0, 1) : 0, before = load; load += (L - load) * min(1, dt / (L > load ? .05 : .09));
    if (R.pop && !pedal && before > .4 && w > .38 && load < before && ac.currentTime - popped > 1.6) { popped = ac.currentTime; const k = 2 + (random() * 4 * R.pop | 0); let at = .09; for (let i = 0; i < k; i++) { play('crackle', { at, v: any(.35, .85) * min(1, R.pop) * (1 - i / k * .5), r: any(.85, 1.2), to: motor, gap: 0 }); at += any(.05, .22); } }
    const t = ac.currentTime, tau = .02, live = revs * (1 + .0022 * sin(t * 1.7) + .0026 * sin(t * .61 + 1)) /* never quite steady */, z = R.revs; let i = 0; while (i < z.length - 2 && revs > z[i + 1]) i++; const x = clamp(log(revs / z[i]) / log(z[i + 1] / z[i]), 0, 1), q = R.blend || 1.35, a = cos(x * PI / 2) ** q, b = sin(x * PI / 2) ** q, p = sin(min(1, load) * PI / 2), c = cos(min(1, load) * PI / 2), vol = R.vol * (pedal ? .66 + .34 * effort : .85);
    for (const l of E.list) { l.src.playbackRate.setTargetAtTime(live / l.rpm, t, tau); const g = (l.i === i ? a : l.i === i + 1 ? b : 0) * (l.s === 'pull' ? p : l.s === 'coast' ? c : 1) * l.k * vol; if (abs(g - l.was) > .002 || !g && l.was) { l.g.gain.setTargetAtTime(g, t, tau); l.was = g; } }
    tone.frequency.setTargetAtTime(1900 + 5200 * (.25 + .75 * load) * (.35 + .65 * w), t, .06);
  }

  // ---- Road, wind and places
  // Each texture plays twice from different spots, left and right, which makes it wide.
  function bed(name, to) {
    if (loops[name]) return loops[name]; const o = loops[name] = { gain: G(0, to), was: 0, rate: 1, src: [] };
    get(name).then(b => { if (!b) return; for (const side of ac.createStereoPanner ? [-.75, .75] : [0]) { const s = ac.createBufferSource(), g = G(b.c.g * (side ? .72 : 1)); s.buffer = b; s.loop = true; s.loopStart = b.at; s.loopEnd = b.at + b.c.loop; s.connect(g); if (side) { const p = ac.createStereoPanner(); p.pan.value = side; g.connect(p); p.connect(o.gain); } else g.connect(o.gain); s.start(0, b.at + (side > 0 ? b.c.loop * .47 : 0)); o.src.push(s); } }); return o;
  }
  const level = (o, v, t) => { if (abs(v - o.was) > .004 || v === 0 && o.was) { o.was = v; ease(o.gain.gain, v, t); } };
  const pitch = (o, r) => { if (abs(r - o.rate) > .01) { o.rate = r; for (const s of o.src) ease(s.playbackRate, r, .08); } };
  let echo = null, inside = false; // The tunnel: a second and a half of soft reflections
  function carve() { if (!echo) { const n = ac.sampleRate * 1.7 | 0, b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; y += (random() * 2 - 1 - y) * (.14 + .4 * exp(-t * 5)); d[i] = y * exp(-t * 3.6) * min(1, t / .012); } for (let k = 1; k < 9; k++) { const at = (.021 * k + .006 * c) * ac.sampleRate | 0; for (let i = 0; i < 60; i++) d[at + i] += .5 * exp(-k * .35) * sin(PI * i / 60); } } echo = { send: G(0), hits: G(0), room: ac.createConvolver(), back: G(1, all), t: 0 }; echo.room.normalize = true; echo.room.buffer = b; echo.room.connect(echo.back); motor.connect(echo.send); road.connect(echo.send); hits.connect(echo.hits); } }
  function tunnel(on) {
    if (on === inside) return; inside = on; carve(); clearTimeout(echo.t); if (on) { echo.send.connect(echo.room); echo.hits.connect(echo.room); } else if (!ac.startRendering) echo.t = setTimeout(() => { echo.send.disconnect(); echo.hits.disconnect(); }, 2600); // no work while it is not heard
    ease(echo.send.gain, on ? .8 : 0, on ? .1 : .2); ease(echo.hits.gain, on ? .9 : 0, on ? .05 : .2);
  }
  // Call every frame. pedal: is he pressing it (worked out from the speed if left out). where: 'road', 'deck' or 'grass'. hollow: in the tunnel.
  function roll(speed, ground, on = false, kind = 'truck', pedal, where = 'road', hollow = false) {
    if (!live() || !index) return; const now = ac.currentTime, dt = min(.1, now - lastT); if (dt < .004) return; lastT = now; const v = abs(speed); if (!RIDES[kind]) kind = 'truck'; ride = kind;
    acc += ((v - seen) / dt - acc) * min(1, dt / .09); if (abs(v - seen) > 3) acc = 0; seen = v; if (pedal === undefined) pedal = on && acc > -1 && (v > .3 || acc > .2);
    engine(dt, v, on, kind, !!pedal, !!ground); tunnel(!!hollow && on);
    const g = ground ? 1 : 0, r = min(1.25, (v / 9) ** 1.15), t = ground ? .06 : .03, deck = where === 'deck' ? 1 : 0, grass = where === 'grass' ? 1 : 0, heavy = kind === 'truck' || kind === 'suv' ? .92 : 1.05;
    const A = bed('tyre', roadTone), D = bed('deck', roadTone), W = bed('grass', roadTone), N = bed('wind', road); level(A, g * r * (deck ? .35 : grass ? .3 : 1), t); level(D, g * r * deck, t); level(W, g * r * grass * 1.2, t); level(N, hollow ? .3 * clamp((v - 9) / 10, 0, 1.2) : clamp((v - 9) / 10, 0, 1.2) * (ground ? 1 : 1.35), .15);
    const k = heavy * (.72 + v * .026); pitch(A, k); pitch(D, k); pitch(W, k); pitch(N, .85 + v * .013);
    if (deck && ground) { deckAt += v * dt; if (deckAt > 6.5) { deckAt = 0; play('joint', { v: min(1, .35 + v * .04), gap: 0 }); play('joint', { v: min(.8, .28 + v * .032), at: 2.7 / max(3, v), gap: 0 }); } }
    if (v > 1.5) { still = false; went = 0; } else if (!still && v < .05 && on && ground) { still = true; play('joint', { v: .4, r: .85 }); } // the body settles as he stops
  }
  let spot = '', nextCall = 0;
  // Call every frame. place: garage, town, coast, mountain, or nothing for silence.
  function ambience(place, speed = 0) {
    if (!live() || !index) return; const P = PLACES[place], now = ac.currentTime, v = abs(speed), hush = (inside ? .15 : 1) / (1 + (v / 8) ** 2 * .9); for (const b of BEDS) if (P?.[b] || loops[b]) level(bed(b, air), P?.[b] ? hush : 0, P?.[b] && place === spot ? .6 : 1.1);
    if (place !== spot) { spot = place; nextCall = now + any(1, 3); ease(cry.gain, P ? 1 : 0, .5); } if (!P || now < nextCall) return; nextCall = now + any(...P.every); if (hush < .32) return; const [n, , g] = P.call[random() * P.call.length | 0], far = any(.45, 1); play(n, { v: g * far * min(1, hush * 1.3), pan: any(-.85, .85), vary: .06, to: cry });
  }
  return {
    fx, roll, ambience,
    // Fetches and unpacks everything that is not an engine. Engines follow when a ride is first driven, or with ready(kind).
    load: from => preload(from).then(() => index && Promise.all(Object.keys(index.clips).filter(k => /^(effects|places)$/.test(index.clips[k].f)).map(get))).then(() => setTimeout(carve, 300)).catch(() => null),
    ready: kind => preload().then(() => index && pack(kind)).then(() => index && Promise.all(Object.keys(index.clips).filter(k => index.clips[k].f === kind).map(get))).catch(() => null),
    // While someone speaks, everything steps back.
    duck: on => { ease(low.gain, on ? .5 : 1, on ? .08 : .4); ease(hits.gain, on ? .7 : 1, on ? .08 : .4); }
  };
}
