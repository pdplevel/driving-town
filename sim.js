// The town's rules: roads, lights, traffic, people, his truck and the jobs. No graphics, so it can be tested in Node.
// Metres and seconds. Heading 0 faces north (-z) and grows clockwise. Cars keep to the right.
const { sin, cos, abs, min, max, sqrt, hypot, PI, atan2 } = Math, HP = PI / 2;
export const LANE = 2.2, HALF = 4.6, BLOCK = 70, WALK = 7.4, NEAR = 10.5, BEND = 22;
export const clamp = (v, a, b) => min(b, max(a, v)), wrap = a => atan2(sin(a), cos(a));
export function random(seed) { let x = seed | 0; return () => { x = x + 0x6d2b79f5 | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// A path made of straight lines and arcs. Each part is [length, radius]; a positive radius turns right.
export function makePath(x, z, h, parts, extra = {}) {
  const list = []; let len = 0;
  const go = (p, d) => { const h1 = p.h + p.k * d; return p.k ? { x: p.x + (cos(p.h) - cos(h1)) / p.k, z: p.z - (sin(h1) - sin(p.h)) / p.k, h: h1 } : { x: p.x + sin(p.h) * d, z: p.z - cos(p.h) * d, h: p.h }; };
  for (const [n, r] of parts) { const p = { x, z, h, k: r ? 1 / r : 0, from: len, n }; list.push(p); ({ x, z, h } = go(p, n)); len += n; }
  const part = s => { let i = 0; while (i < list.length - 1 && s > list[i + 1].from) i++; return list[i]; };
  return { len, k: s => part(s).k, at(s, l = 0) { const p = part(s), q = go(p, clamp(s, 0, len) - p.from); return { x: q.x + cos(q.h) * l, z: q.z + sin(q.h) * l, h: q.h, y: this.y(s) }; }, y: () => 0, ...extra };
}

// ---- Roads: a three by three grid. The middle junction has lights, the edges are T-junctions, the corners are bends.
const STEP = { N: [0, -1, 0], E: [1, 0, HP], S: [0, 1, PI], W: [-1, 0, -HP] };
const has = (i, j) => abs(i) <= 1 && abs(j) <= 1, isBend = (i, j) => abs(i) === 1 && abs(j) === 1, setback = (i, j) => isBend(i, j) ? BEND : NEAR;
const ease = t => (t = clamp(t, 0, 1)) * t * (3 - 2 * t);
// The open roads. The coast road leaves the town in the east and returns in the south. The mountain road leaves in the north and returns in the west.
// Each is a middle line, and each direction is a lane beside it. No other cars use them.
const bend = side => { const f = (90 - 240 * sin(.3)) / 2; return [[30], [40 * HP, 40 * side], [f], [18, 60 * side], [36, -60 * side], [18, 60 * side], [f], [45 * HP, 45 * side], [65.5], [40 * HP, 40 * side], [54.5]]; };
const E0 = BLOCK + NEAR, BASE = .21, DECK = 30 + 40 * HP + 90 - 240 * sin(.3) + 72 + 45 * HP; // where the last long straight begins
export const OPEN = {
  coast: { mid: makePath(E0, 0, HP, bend(1)), y: s => BASE + .5 * (ease((s - 5) / 40) - ease((s - 395) / 35)) + (s > DECK && s < DECK + 65.5 ? 5 * sin(PI * (s - DECK) / 65.5) ** 2 : 0), bridge: [DECK, DECK + 65.5] },
  mountain: { mid: makePath(0, -E0, 0, bend(-1)), y: s => BASE + 10 * (ease((s - 40) / 95) - ease((s - 258) / 88)), tunnel: [142, 184] }
};
// Where an open road meets the ring it widens and slopes down from its own height to the town's. d: how far past the end of the open road.
export const MOUTH = { len: E0 - BLOCK - HALF, round: 4.4, y: d => BASE * (1 - clamp(d / MOUTH.len, 0, 1)), half: d => { const t = clamp((d - MOUTH.len + MOUTH.round) / MOUTH.round, 0, 1); return HALF + MOUTH.round * (1 - Math.sqrt(1 - t * t)); } };
// Things on the open roads, by lane and distance along it.
export const FUN = {
  '1,0>2,0': { boost: [34, 236], walls: [[124, 'ball'], [186, 'ball'], [372, 'box']], ramps: [[54]] }, '0,1>0,2': { boost: [22, 200], walls: [[130, 'box'], [262, 'ball'], [340, 'ball']], ramps: [[44]] },
  '0,-1>0,-2': { boost: [96, 246], walls: [[64, 'box'], [126, 'box'], [360, 'box']], ramps: [[262]] }, '-1,0>-2,0': { boost: [16, 298], walls: [[112, 'box'], [170, 'box'], [234, 'box']], ramps: [[34], [318]] }
};
function openLane(road, back) {
  const { mid, y } = OPEN[road], parts = bend(road === 'coast' ? 1 : -1), list = back ? parts.map(([n, r]) => r ? [n, -r] : [n]).reverse() : parts, mine = list.map(([n, r]) => r ? [n * (r - LANE) / r, r - LANE] : [n]), p = mid.at(back ? mid.len : 0), h = back ? p.h + PI : p.h;
  const toMid = s => { let a = 0, b = 0; for (let i = 0; i < mine.length; i++) { if (s <= a + mine[i][0] || i === mine.length - 1) { b += (s - a) * list[i][0] / mine[i][0]; break; } a += mine[i][0]; b += list[i][0]; } b = clamp(b, 0, mid.len); return back ? mid.len - b : b; };
  const id = { coast: ['1,0>2,0', '0,1>0,2'], mountain: ['0,-1>0,-2', '-1,0>-2,0'] }[road][+back], fun = FUN[id], end = wrap((back ? mid.at(0).h + PI : mid.at(mid.len).h));
  return makePath(p.x + cos(h) * LANE, p.z + sin(h) * LANE, h, mine, { id, type: 'lane', open: road, h, end, to: { coast: ['0,1', '1,0'], mountain: ['-1,0', '0,-1'] }[road][+back], next: [], stop: { kind: 'stop' }, toMid, road: s => y(toMid(s)), y: s => { let q = y(toMid(s)); for (const [r] of fun.ramps) if (s > r && s < r + RAMP) q += RISE * ((s - r) / RAMP) ** 1.6; return q; }, fun });
}
const STOPPED = 1.8; // Slower than this near a stop sign counts as stopping.
export const RAMP = 8, RISE = 1.5, HOOP = RAMP + 19; // HOOP: from the start of a ramp to the burning hoop.
export const ZEBRA = { x: -35, s: 24.5 };
export function buildRoads() {
  const lanes = {}, turns = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [d, [di, dj, h]] of Object.entries(STEP)) {
    const a = i + di, b = j + dj; if (!has(a, b)) continue;
    const id = `${i},${j}>${a},${b}`, s0 = setback(i, j), len = BLOCK - s0 - setback(a, b), mid = a === 0 && b === 0, tee = !mid && !isBend(a, b);
    lanes[id] = makePath(i * BLOCK + di * s0 + cos(h) * LANE, j * BLOCK + dj * s0 + sin(h) * LANE, h, [[len]], { id, type: 'lane', dir: d, h, end: h, to: `${a},${b}`, next: [], stop: mid ? { kind: 'signal', axis: d === 'N' || d === 'S' ? 'NS' : 'EW' } : tee && i === 0 && j === 0 ? { kind: 'stop' } : null });
  }
  for (const road of ['coast', 'mountain']) for (const back of [false, true]) { const L = openLane(road, back); lanes[L.id] = L; }
  for (const L of Object.values(lanes)) {
    const [i, j] = L.to.split(',').map(Number), J = setback(i, j), p = L.at(L.len);
    for (const [di, dj, h] of Object.values(STEP)) {
      const out = lanes[`${i},${j}>${i + di},${j + dj}`], t = wrap(h - L.end); if (!out || abs(t) > 3) continue;
      const turn = abs(t) < .1 ? 'S' : t > 0 ? 'R' : 'L', r = turn === 'R' ? J - LANE : J + LANE;
      const c = makePath(p.x, p.z, L.end, turn === 'S' ? [[2 * J]] : [[r * HP, turn === 'R' ? r : -r]], { id: `${L.id}:${turn}`, type: 'turn', turn, node: L.to, from: L, out }); c.y = s => L.open ? MOUTH.y(s) : out.open ? MOUTH.y(c.len - s) : 0;
      L.next.push(c); turns.push(c);
    }
    L.next.sort((a, b) => 'LSR'.indexOf(a.turn) - 'LSR'.indexOf(b.turn));
  }
  // Two routes through a junction conflict when a car on one would touch a car on the other.
  for (const c of turns) {
    c.conf = new Set(); const mine = []; for (let s = 0; s <= c.len; s += 1) mine.push(c.at(s));
    for (const o of turns) if (o !== c && o.node === c.node) scan: for (let s = 0; s <= o.len; s += 1) { const q = o.at(s); for (const m of mine) if (hypot(m.x - q.x, m.z - q.z) < 2.9) { c.conf.add(o); break scan; } }
    const others = Object.values(lanes).filter(l => l.to === c.node && l !== c.from);
    c.yield = c.from.stop?.kind === 'stop' ? others : c.turn === 'L' ? others.filter(l => abs(abs(wrap(l.end - c.from.end)) - PI) < .1) : [];
  }
  return { lanes, turns };
}

// Garage drive, and the car park in the south-east block. Each bay has its own path in, and a path out from where it turned.
export const LOT = { x: 36.8, gate: 14, bays: [[1, 24, 1], [2, 30, 1], [3, 36, 1], [4, 24, -1], [5, 30, -1], [6, 36, -1]].map(([n, z, side]) => ({ n, z, side })), taken: [2, 6] };
export function buildDrives(lanes) {
  const R = LOT.x - 30, home = makePath(-52, 21, 0, [[21 - LANE - 6], [6 * HP, 6]], { id: 'home', type: 'drive', out: lanes['-1,0>0,0'], join: 13.5 });
  const lotIn = makePath(30, LANE, HP, [[R * HP, R], [LOT.gate - LANE - R]], { id: 'lotIn', type: 'lot' }), bays = {};
  for (const b of LOT.bays) {
    const branch = b.z - 6 - LOT.gate;
    bays[b.n] = makePath(LOT.x, LOT.gate, PI, [[branch], [6 * HP, -b.side * 6], [3.6]], { id: 'bay' + b.n, type: 'bay', branch, bay: b, exit: makePath(LOT.x, b.z - 6, PI, [[BLOCK - LANE - R - b.z + 6], [R * HP, R]], { id: 'out' + b.n, type: 'lot', out: lanes['1,1>0,1'], join: 18 }) });
  }
  return { home, lotIn, bays, lotLane: lanes['0,0>1,0'], lotAt: 19.5 };
}

// Kerb stops. Each is on the right-hand side of its lane.
export const PLACES = { school: ['0,0>1,0', 8.5], bakery: ['0,-1>0,0', 24], toys: ['0,0>0,-1', 24], fire: ['1,0>0,0', 24], kylo: ['0,0>0,1', 24], beach: ['1,0>2,0', 150], boats: ['1,0>2,0', 334], camp: ['0,-1>0,-2', 216] };
export const JOBS = [
  { who: 'rori', from: 'school', to: 'beach' }, { who: 'royce', from: 'boats', to: 'bay' }, { who: 'kylo', from: 'toys', to: 'camp' }, { who: 'rori', from: 'kylo', to: 'bakery' },
  { who: 'royce', from: 'fire', to: 'boats' }, { who: 'kylo', from: 'kylo', to: 'camp' }, { who: 'rori', from: 'beach', to: 'bay' }, { who: 'royce', from: 'bakery', to: 'beach' }
];

// ---- Pavements
function buildWalks() {
  const pts = {}, link = (a, b, type = 'walk') => { pts[a].nb.push({ to: b, type }); pts[b].nb.push({ to: a, type }); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const n = (a, b) => `${sx}${sz}:${a}${b}`, lo = WALK, hi = BLOCK - WALK;
    for (const a of [0, 1]) for (const b of [0, 1]) pts[n(a, b)] = { x: sx * (a ? hi : lo), z: sz * (b ? hi : lo), nb: [] };
    if (sx < 0) { pts[n('z', '')] = { x: ZEBRA.x, z: sz * WALK, nb: [] }; link(n(0, 0), n('z', '')); link(n('z', ''), n(1, 0)); } else link(n(0, 0), n(1, 0));
    link(n(1, 0), n(1, 1)); link(n(1, 1), n(0, 1)); link(n(0, 1), n(0, 0));
  }
  link('-1-1:z', '-11:z', 'zebra'); link('-1-1:00', '1-1:00', 'light'); link('-11:00', '11:00', 'light'); link('-1-1:00', '-11:00', 'light'); link('1-1:00', '11:00', 'light');
  return pts;
}

export const TRUCK = 2.3, CAR = 2.2, ZONE = 6;
export class Town {
  constructor({ seed = 7, cars = 8, people = 14, level = 2, pace = 1 } = {}) {
    this.rng = random(seed); Object.assign(this, buildRoads()); this.drives = buildDrives(this.lanes); this.walks = buildWalks();
    this.level = level; this.pace = pace; this.strays = 0; this.t = 0; this.events = []; this.jobIndex = 0; this.parked = []; this.job = null; this.street = null; this.target = null; this.route = [];
    this.light = { k: 'NS', st: 'green', t: 0, last: 'NS', sinceWalk: 0 };
    this.p = { seg: this.drives.home, s: 0, l: 0, psi: 0, v: 0, half: TRUCK, choice: null, steer: 0, waitT: 0, blocked: 0, slowest: 9, player: true, belt: false, y: 0, vy: 0, air: 0, boost: 0, charge: 1, turbo: false, spent: false, early: 0, lean: 0, whirl: 0 };
    this.walls = Object.entries(FUN).flatMap(([id, f]) => f.walls.map(([s, kind]) => ({ seg: this.lanes[id], s, kind, up: true, t: 0 }))); this.walls.forEach((w, i) => w.id = i);
    this.cars = []; const spots = Object.values(this.lanes).filter(l => !l.open && l.id !== '-1,0>0,0' && l.id !== '0,0>1,0');
    for (let i = 0; i < cars; i++) { const seg = spots[Math.floor(i * spots.length / cars)]; this.cars.push({ id: i, seg, s: 8 + this.rng() * 10, l: 0, v: 0, half: CAR, want: 6 + this.rng() * 1.6, turn: this.pick(seg.next.filter(n => !n.out.open)), grant: false, halted: false, haltT: 0, stuck: 0, ghost: 0, van: i % 3 === 2, brake: 0 }); }
    const ids = Object.keys(this.walks); this.people = [];
    for (let i = 0; i < people; i++) { const a = ids[Math.floor(this.rng() * ids.length)], o = this.walks[a].nb.filter(n => n.type === 'walk'), b = this.pick(o); this.people.push({ id: i, a, b: b.to, type: 'walk', d: this.rng() * 20, pace: 1.1 + this.rng() * .4, side: (this.rng() - .5) * 1.4, wait: false, x: 0, z: 0, h: 0, moving: true }); }
    this.zebra = { waiting: 0, crossing: 0 }; for (const q of this.people) this.place(q);
  }
  pick(a) { return a[Math.floor(this.rng() * a.length)]; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }
  color(axis) { const L = this.light; return L.k === axis && L.st !== 'clear' ? L.st : 'red'; }
  get walking() { return this.light.k === 'walk' && this.light.st === 'green'; }
  pose(v) { const q = v.seg.at(v.s, v.l); q.h += v.psi || 0; if (v.player) q.y = v.y; return q; }

  // ---- Jobs
  nextJob() {
    const j = JOBS[this.jobIndex++ % JOBS.length], open = LOT.bays.map(b => b.n).filter(n => !LOT.taken.includes(n)); let free = open.filter(n => !this.parked.includes(n)); if (j.to === 'bay' && !free.length) { free = open.filter(n => n !== this.parked.at(-1)); this.parked.length = 0; } // Every free bay has its turn before one comes again.
    this.job = { ...j, stage: 'fetch', bay: j.to === 'bay' ? this.pick(free) : 0, missed: 0, tries: 0 }; if (this.job.bay) this.parked.push(this.job.bay); this.aim(j.from); this.emit('job', { job: this.job });
  }
  aim(name) { this.strays = 0; this.p.declined = null; this.meant = null; if (name === 'bay') this.target = { seg: this.drives.lotLane, s: this.drives.lotAt, lot: true }; else { const [id, s] = PLACES[name]; const sides = this.bothSides(this.lanes[id], s); this.target = { ...sides[0], name, sides, home: sides[0], over: false }; } if (this.target.lot) this.target.round = this.across(this.target); this.plan(); }
  // The lane on the other side of the same road.
  other(seg) { const [a, b] = seg.id.split('>'); return this.lanes[seg.open ? { '1,0>2,0': '0,1>0,2', '0,1>0,2': '1,0>2,0', '0,-1>0,-2': '-1,0>-2,0', '-1,0>-2,0': '0,-1>0,-2' }[seg.id] : `${b}>${a}`]; }
  // Where a car in the lane at s lands when it turns round.
  landing(from, s, out) { const m = from.at(min(s + 1.5, from.len), -2 * LANE); let join = 0, near = 1e9; for (let i = 0; i <= out.len; i += .5) { const q = out.at(i), d = hypot(q.x - m.x, q.z - m.z); if (d < near) { near = d; join = i; } } return join; }
  // The car park lies on one side. From the other lane the car swings round in front of its entrance.
  across(T) { const seg = this.other(T.seg); if (!seg) return null; const want = max(5.5, T.s - 10); let best = null; for (let s = 7; s < seg.len - 1; s += .5) { const join = this.landing(seg, s, T.seg), d = abs(join - want); if (join >= 5 && join < T.s - 2.5 && d < 3 && (!best || d < best.d)) best = { seg, s, join, d }; } return best; }
  // A stop can be reached from both sides of the street: the place itself, and the spot opposite. Whichever side he comes along counts.
  bothSides(seg, s) { const home = { seg, s }, o = this.other(seg); if (!o) return [home]; const m = seg.at(s); let at = 0, near = 1e9; for (let i = 0; i <= o.len; i += .25) { const q = o.at(i), d = hypot(q.x - m.x, q.z - m.z); if (d < near) { near = d; at = i; } } return [home, { seg: o, s: clamp(at, ZONE + 1, o.len - ZONE - TRUCK - .1), over: true }]; }
  // Takes the side of the street he is on, or that the way leads to.
  side(o) { const T = this.target; T.seg = o.seg; T.s = o.s; T.over = !!o.over; }
  // The shortest way to the target, as the list of junction turns still to make.
  plan() {
    this.route = []; const T = this.target, p = this.p; if (!T) return;
    let from = p.seg, s = p.s, first = null; if (from.type === 'turn') { s = from.join || 0; from = from.out; } else if (from.type !== 'lane') { s = from.join || 0; from = from.out; } if (!from) return;
    if (from === T.seg && s < T.s + (T.lot ? -1 : ZONE) || from === T.round?.seg && s <= T.round.s + 1 && p.declined !== from) return;
    if (T.sides) for (const o of T.sides) if (from === o.seg && s < o.s + ZONE) { this.side(o); return; }
    const best = new Map(), open = [{ lane: from, cost: 0, via: null, prev: null, start: true }];
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost); const n = open.shift(); if (!n.start && best.has(n.lane)) continue; if (!n.start) best.set(n.lane, n);
      const o = T.sides?.find(o => o.seg === n.lane); if ((o || !T.sides && (n.lane === T.seg || n.lane === T.round?.seg)) && !n.start) { if (o) this.side(o); for (let q = n; q.via; q = q.prev) this.route.unshift(q.via); return first; }
      for (const c of n.lane.next) if (!best.has(c.out) && !(n.start && from === p.seg && p.choice && c.turn !== p.choice)) open.push({ lane: c.out, cost: n.cost + n.lane.len + c.len + (c.turn === 'L' ? 6 : 0) + (T.sides?.[1]?.seg === c.out ? 15 : 0) /* The friend's own side, if both are about as near. */, via: c, prev: n });
    }
  }
  options() { const p = this.p; return p.seg.type === 'lane' && p.seg.next.length > 1 && !(this.target?.seg === p.seg && this.target.s > p.s - ZONE) && !this.crossing() ? p.seg.next.map(c => c.turn) : []; }
  // True while the way leads round to the car park in this lane.
  crossing() { const p = this.p, o = this.target?.round; return !!o && p.seg === o.seg && p.s <= o.s + 1 && p.declined !== p.seg; }
  toLine() { const p = this.p; return p.seg.type === 'lane' ? p.seg.len - p.s - p.half : Infinity; }
  nextTurn() {
    const p = this.p, n = p.seg.next || []; if (n.length < 2) return n[0];
    return n.find(c => c.turn === p.choice) || n.find(c => this.route[0] === c) || n.find(c => c.turn === 'S') || n[0];
  }
  choose(turn) { const p = this.p; if (!this.options().includes(turn)) return false; p.choice = null; this.plan(); this.meant = this.route[0] || null; p.choice = turn; this.plan(); return true; }
  // What he wants when he turns the wheel. Near a junction it picks the road: each firm turn moves the choice one road to that side. A wheel held hard over for a second, with no road on that side, turns the car round.
  wish(dt, turn, line, drive) {
    const p = this.p, side = Math.sign(turn), against = side && (p.seg.type === 'turn' ? p.seg.turn : this.nextTurn()?.turn) === (side < 0 ? 'R' : 'L'), firm = abs(turn) > (this.strays > 5 || p.leaned === 1 ? .85 : against ? .3 : .5); /* Pushing against a turn needs less than asking for one. After six detours on one ride only a full turn of the wheel counts, so a restless hand still gets him there. */ if (Math.sign(p.lean) !== side || !firm && (p.leaned !== 1 || abs(turn) < .2)) { p.lean = 0; p.leaned = false; } /* After a push against a turn only a full turn of the wheel goes one road further, until he lets go. */ if (p.seg.type === 'turn') { p.whirl = 0; if (firm && (against || p.seg.turn === 'S')) { p.lean += side * dt; if (abs(p.lean) > (p.leaned || .15)) { p.leaned = 1; p.lean = side * 1e-6; this.swap(side); } } else if (p.leaned !== 1) p.lean = 0; return; }
    if (this.crossing()) { p.whirl = 0; if (side > 0 && firm && abs(turn) > .5) { p.lean += dt; if (p.lean > .4) { p.declined = p.seg; p.lean = 0; this.plan(); this.emit('detour'); } } return; } // He steers away from the car park: the car drives on. if (p.seg.type !== 'lane') { p.lean = p.whirl = 0; return; }
    const next = this.nextTurn(), now = next?.turn, same = now === (side < 0 ? 'L' : 'R'), ways = ['L', 'S', 'R'].filter(w => this.options().includes(w)), way = line < 26 && firm ? ways[ways.indexOf(now) + side] : null;
    if (way) { p.lean += side * dt; if (abs(p.lean) > (p.leaned ? p.leaned : .18)) { p.leaned = against ? 1 : .5; this.choose(way); p.lean = side * 1e-6; this.emit('steered', { way, right: this.meant?.turn === way }); } }
    const k = p.seg.k(p.s), ok = abs(turn) > .85 && drive && p.v > 1 && !p.air && !way && !p.leaned && p.s > 6 && line > 7 && !(same && line < 26) && k * side < .002 && this.t - (p.spun ?? -9) > 3; p.whirl = ok ? (p.whirl || 0) + dt : 0;
    if (p.whirl > (same && line < 40 ? 1.8 : p.seg.open ? 1.3 : 1)) this.around(side);
  }
  // He pushes against a turn that has begun: the car takes the next road on that side, as long as it can still reach it.
  swap(side) {
    const p = this.p, from = p.seg.from, at = this.pose(p), order = ['L', 'S', 'R'], now = order.indexOf(p.seg.turn);
    for (let i = now + side; i >= 0 && i < 3; i += side) { const c = from?.next.find(n => n.turn === order[i]); if (!c) continue; let s = 0, near = 1e9; for (let k = 0; k < c.len; k += .1) { const q = c.at(k), d = hypot(q.x - at.x, q.z - at.z); if (d < near) { near = d; s = k; } }
      const q = c.at(s), l = (at.x - q.x) * cos(q.h) + (at.z - q.z) * sin(q.h), psi = wrap(at.h - q.h); if (l < -2.6 || l > 2 || abs(psi) > .95) return false; p.seg = c; p.s = s; p.l = l; p.psi = psi; p.choice = null; this.meant = null; this.strays++; this.plan(); this.emit('steered', { way: c.turn, right: false }); this.emit('detour'); return true; }
    return false;
  }
  // Turning round: the car slides about its middle and drives off in the other lane, once that lane is free. goal: the car does it to reach the car park.
  around(side, goal = false) {
    const p = this.p, from = p.seg, out = this.other(from); if (!out) return false;
    const q = this.pose(p), join = this.landing(from, p.s, out);
    if (join < 5 || join > out.len - 6 || this.cars.some(c => c.seg === out && c.s > join - 14 - c.v && c.s < join + 7) || /^(-1,0>0,0|0,0>-1,0)$/.test(out.id) && abs(join - ZEBRA.s) < 8) return false;
    const e = out.at(join), y0 = p.y, y1 = out.y(join), len = 5, sweep = (d => side * d > 0 ? d : d + side * 2 * PI)(wrap(e.h - q.h));
    p.seg = { type: 'turn', turn: side < 0 ? 'L' : 'R', id: from.id + ':around', around: true, from, out, join, len, node: null, next: [], k: () => 0, y: s => y0 + (y1 - y0) * ease(s / len), at(s) { const f = clamp(s / len, 0, 1), g = ease(f), w = sin(PI * f) * 1.3; return { x: q.x + (e.x - q.x) * g + sin(q.h) * w, z: q.z + (e.z - q.z) * g - cos(q.h) * w, h: q.h + sweep * g, y: this.y(s) }; } };
    p.s = p.l = p.psi = p.lean = p.whirl = p.boost = 0; p.turbo = false; p.choice = null; p.spun = this.t; if (!goal) this.strays++; this.emit('around', { goal }); this.plan(); return true;
  }
  chooseBay(n) {
    const p = this.p, j = this.job; if (p.seg !== this.drives.lotIn || !j?.bay) return null;
    if (LOT.taken.includes(n)) return 'taken'; if (n !== j.bay) { j.tries++; return 'wrong'; }
    j.picked = true; this.emit('bay', { n, first: j.tries === 0 }); return 'right';
  }
  // Points along the way ahead, for the glowing line on the road.
  guide(far = 70) {
    const p = this.p, out = []; let seg = p.seg, s = p.s, i = 0, d = 0, end = null; if (!this.target && seg.type !== 'bay') return out;
    if (p.back) return out;
    for (let hop = 0; hop < 9 && d < far && seg; hop++) {
      const o = this.target?.round; if (o && seg === o.seg && s <= o.s + 1 && !(seg === p.seg && p.declined === seg)) {
        for (; s < o.s && d < far; s += 1.5, d += 1.5) out.push(seg.at(s)); if (d >= far) break; const a = seg.at(o.s), b = o.other || (o.other = this.target.seg.at(o.join)); for (let i = 1; i < 8; i++, d += 1) { const f = i / 8, w = sin(PI * f) * 3, g = ease(f); out.push({ ...a, x: a.x + (b.x - a.x) * g + sin(a.h) * w, z: a.z + (b.z - a.z) * g - cos(a.h) * w, h: a.h - PI * f }); } seg = this.target.seg; s = o.join; }
      const goal = seg === this.target?.seg && s < this.target.s + 1 && (seg.type === 'lane') ? this.target.s : null, stop = goal ?? seg.len;
      for (; s < stop && d < far; s += 1.5, d += 1.5) out.push(seg.at(s));
      if (d >= far) break;
      if (goal !== null) { if (this.target.lot) { seg = this.drives.lotIn; s = 0; continue; } end = true; break; }
      if (seg.type === 'lane') { seg = hop === 0 ? this.nextTurn() : this.route[i]; if (hop === 0 && seg !== this.route[0]) break; i++; s = 0; } else if (seg.type === 'turn') { s = seg.join || 0; seg = seg.out; } else if (seg.out) { s = seg.join; seg = seg.out; } else if (seg === this.drives.lotIn && this.job?.picked) { seg = this.drives.bays[this.job.bay]; s = 0; } else break;
    }
    return out;
  }

  // ---- One step
  step(dt, input = {}) {
    this.t += dt; this.stepLight(dt); this.stepPeople(dt); this.stepPlayer(dt, input); this.stepCars(dt);
  }
  stepLight(dt) {
    const L = this.light, p = this.p, axis = p.seg.stop?.axis, waits = axis && this.toLine() < 30 && this.color(axis) === 'red'; L.t += dt;
    p.waitT = waits ? p.waitT + dt : 0; if (!waits) p.sawWalk = false;
    if (L.st === 'green') { const len = L.k === 'walk' ? 6.4 : p.waitT > .3 && axis !== L.k ? 2.5 : axis === L.k && p.v < 2 && this.toLine() < 30 && this.cars.some(c => c.seg === p.seg && c.s > p.s) ? 14 : 7; if (L.t > len) { L.st = L.k === 'walk' ? 'clear' : 'amber'; L.t = 0; } }
    else if (L.st === 'amber') { if (L.t > 1.8) { L.st = 'clear'; L.t = 0; } }
    else if (L.t > 1.2) {
      // If he is waiting, people cross once and then it is his turn, so a red light stays short.
      let k; if (L.k === 'walk') k = waits ? axis : L.last === 'NS' ? 'EW' : 'NS';
      else { L.last = L.k; L.sinceWalk++; k = waits ? (p.sawWalk ? axis : 'walk') : L.sinceWalk > 1 ? 'walk' : L.k === 'NS' ? 'EW' : 'NS'; }
      if (k === 'walk') { L.sinceWalk = 0; p.sawWalk = true; } L.k = k; L.st = 'green'; L.t = 0;
    }
  }

  // ---- His truck
  stepPlayer(dt, input) {
    const p = this.p, T = this.target, lane = p.seg.type === 'lane', rev = !!input.back && p.belt && !p.hold && !p.back && !p.air, drive = !!input.go && !rev && p.belt && !p.hold, line = this.toLine(), signal = p.seg.stop?.kind === 'signal' ? this.color(p.seg.stop.axis) : null;
    if (p.seg.around) { p.v = p.seg.len / .95; p.s += p.v * dt; if (p.s >= p.seg.len) p.v = 3.5; this.advance(); this.fly(dt); return; }
    const next = lane ? this.nextTurn() : null; const open = lane && p.seg.open; this.turbo(dt, drive && !!input.turbo); const quick = p.turbo ? 1.2 : 1, bend = g => g.type !== 'turn' ? 4.6 : g.len > 30 ? 8.5 : g.len > 16 ? 7.6 : 6.8; /* How fast he takes a turn: wide, left, right. */ let top = open ? (p.turbo ? 21 : p.boost ? 19 : 14.5) * this.pace : p.boost ? 14 : 8.5, slow = (v, d) => { top = min(top, sqrt(v * v + 7 * max(0, d))); };
    if (p.boost && !open) for (const d of this.stops(line)) slow(8.5, d - 8); // Normal speed again before he has to stop.
    if (open) slow(8.5, p.seg.len - 12 - p.s); else if (p.seg.k(p.s)) top = bend(p.seg) * quick;
    if (next && next.turn !== 'S') slow(bend(next) * quick, p.seg.len - p.s); if (!lane && p.seg.type !== 'turn') top = min(top, p.turbo && p.seg === this.drives.home ? 7 : 3.6);
    if (lane && T?.seg === p.seg && p.s < T.s + ZONE) { if (p.s > T.s - 14) p.boost = 0; if (T.lot) slow(4.4, T.s - p.s); else if (this.job?.missed && p.s < T.s) slow(0, T.s - p.s); else slow(3.6, T.s - 9 - p.s); }
    if (lane && this.crossing()) { const o = T.round; if (p.s > o.s - 14) p.boost = 0; slow(4.4, o.s - p.s); if (p.s >= o.s - .3 && drive && !p.air) { const near = this.cars.filter(c => c.seg === T.seg && c.s > o.join - 14 - c.v && c.s < o.join + 7); if (this.around(-1, true)) { p.wait = 0; return; } top = 0; if ((p.wait = (p.wait || 0) + dt) > 2.5) { for (const c of near) c.ghost = 5; p.wait = 0; if (!near.length) p.declined = p.seg; } } } // Waits for a gap, then swings round.
    if (p.seg === this.drives.lotIn && !this.job?.picked) slow(0, p.seg.len - p.s - .2);
    if (p.seg.type === 'bay' && !p.back) slow(.5, p.seg.len - p.s);
    if (!p.back) { const ways = lane ? [[p.seg, -p.s], [next, p.seg.len - p.s], [next?.out, p.seg.len - p.s + (next?.len || 0)]] : [[p.seg, -p.s], [p.seg.out, p.seg.len - p.s - (p.seg.join || 0)]]; for (const c of this.cars) if (c.ghost <= 0 && p.l > -2) for (const [g, off] of ways) if (c.seg === g && off + c.s > 0 && !(g === p.seg.out && p.seg.join && c.s < p.seg.join)) { const gap = off + c.s - c.half - p.half - 1.2; if (gap < 25) slow(c.v * .9, gap); } }
    if (p.again) { if (signal === 'red' && lane) slow(0, line - .4); else if (!lane || signal === 'green') p.again = false; }
    if (p.back) p.v = drive ? max(-2.2, p.v - 2.5 * dt) : min(0, p.v + 5 * dt);
    else if (p.air) p.v = max(p.v, 6);
    else if (rev) { const g = p.seg; this.reverse(dt); if (p.seg !== g) return; }
    else if (p.v < 0) p.v = min(0, p.v + 8 * dt);
    else p.v = drive ? (p.v < top ? min(top, p.v + (p.boost ? 14 : open ? 5 * this.pace : 5) * dt) : max(top, p.v - 8 * dt)) : max(0, p.v - max(4.5 + (p.v < 3 ? 1.5 : 0), this.help(line)) * dt);
    // Something solid in front stops the truck. It is never a crash.
    const at = this.pose(p), fx = sin(at.h), fz = -cos(at.h); let bump = null;
    if (p.v > 0) for (const c of this.cars) {
      if (c.ghost > 0) continue; const q = this.pose(c);
      for (const e of [-1.2, 1.2]) { const dx = q.x + sin(q.h) * e - at.x, dz = q.z - cos(q.h) * e - at.z, f = dx * fx + dz * fz, r = -dx * fz + dz * fx; if (f > 0 && f < TRUCK + 1.5 && abs(r) < 2) bump = c; }
    }
    if (bump) { if (p.v > 1.2) this.emit('bump', { car: bump.id }); p.v = 0; p.blocked += dt; if (p.blocked > 3) { bump.ghost = 5; p.blocked = 0; } } else if (p.v > .5) p.blocked = 0;
    if (p.v > .4) for (const q of this.people) if (q.type !== 'walk' && !q.wait) { const dx = q.x - at.x, dz = q.z - at.z, f = dx * fx + dz * fz, r = -dx * fz + dz * fx; if (f > 0 && f < TRUCK + 1.4 && abs(r) < 1.7) { p.v = 0; if (!drive || p.seg.type === 'turn') return; /* He let go, or they are still finishing: the car just waits. */ this.emit(signal === 'red' ? 'red' : 'scare', { who: q.id, x: q.x, z: q.z }); return; } }
    // Steering. At step 1 the truck keeps its lane. At step 2 he steers and the truck helps.
    const near = T && !T.lot && T.seg === p.seg ? clamp(1 - abs(p.s - T.s) / 13, 0, 1) : 0, pull = near * near * (3 - 2 * near) * .9, ds = p.v * dt, turn = clamp(input.steer || 0, -1, 1);
    p.steer += (turn - p.steer) * min(1, dt * 18);
    if (this.level < 2 || p.back || (!lane && p.seg.type !== 'turn')) {
      const l0 = p.l; p.l += (pull - p.l) * (1 - Math.exp(-abs(ds) * .28)); const want = abs(ds) > 1e-4 ? clamp((p.l - l0) / ds, -.3, .3) : p.psi; p.psi += (want - p.psi) * min(1, dt * 8);
    } else {
      const k = p.seg.k(p.s), touch = abs(turn) > .06, help = touch ? .3 : 1, v = max(p.v, 0), away = p.l - pull;
      const rate = p.steer * min(v * .35, 1.7) + help * v * clamp(-.06 * away - .5 * p.psi, -.16, .16); const far = max(.55, abs(p.psi) - 2 * dt), l0 = p.l; /* After a change of road in the junction he may start outside the usual limits and comes back in smoothly. */ p.psi = clamp(p.psi + rate * dt, -far, far); p.l += v * sin(p.psi) * dt;
      const lo = min(p.seg.type === 'turn' ? -2.2 : -LANE * 2, l0 + v * .5 * dt), hi = max(p.seg.type === 'turn' ? .8 : 1.35, l0 - v * .5 * dt); if (p.l < lo || p.l > hi) { if (abs(p.psi) > .2) this.emit('kerb'); p.l = clamp(p.l, lo, hi); p.psi *= .3; } if (abs(k) > 0 && p.l * k > .5) p.l = .5 / k;
const was = p.seg; this.wish(dt, turn, line, drive); if (p.seg !== was) return;
      const wrong = lane && p.l < -2.6 && p.v > 1; if (wrong && !p.wrong && !(p.whirl > .3)) this.emit('side'); p.wrong = lane ? p.l < -1.6 && (p.wrong || wrong) : false;
    }
    // Lines: red light, stop sign, crossing.
    if (lane && line < 16) p.slowest = min(p.slowest, p.v);
    const before = p.s; p.s += ds * (lane || p.seg.type === 'turn' ? cos(p.psi) : 1);
    if (lane && p.seg.stop) {
      const mark = p.seg.len - .5;
      if (signal && signal !== 'green' && p.v < .1 && line < 14 && line > -2 && !p.told) { p.told = true; this.emit('stopped', { kind: 'red' }); }
      if (p.seg.stop.kind === 'stop' && p.slowest < STOPPED && !p.told) { p.told = true; this.emit('stopped', { kind: 'sign' }); }
      if (before < mark && p.s >= mark) { if (signal === 'red' && !(this.light.st === 'clear' && this.light.k === p.seg.stop.axis)) { p.s = before; p.v = 0; if (p.again || !drive) return; if (p.told && p.early < 2) { if (!p.early) this.emit('early'); p.early += dt; return; } // He waited well and starts a little too soon: the car holds for two seconds.
        const w = this.people.filter(q => q.type === 'light' && !q.wait).sort((a, b) => hypot(a.x - at.x, a.z - at.z) - hypot(b.x - at.x, b.z - at.z))[0]; this.emit('red', w ? { who: w.id, x: w.x, z: w.z } : {}); return; } if (p.seg.stop.kind === 'stop' && p.slowest > STOPPED) this.emit('rolled'); }
    }
    if (lane && (p.seg.id === '-1,0>0,0' || p.seg.id === '0,0>-1,0')) {
      const d = ZEBRA.s - p.s - p.half; if (d < 14 && d > -2 && p.v < 1 && (this.zebra.waiting || this.zebra.crossing) && !p.gave) { p.gave = true; this.emit('stopped', { kind: 'zebra' }); }
      if (before + p.half < ZEBRA.s && p.s + p.half >= ZEBRA.s) { if (this.zebra.patient && !p.gave) this.emit('skipped'); p.gave = false; }
    }
    if (open) this.play(before);
    this.advance(); this.fly(dt); this.arrive(input);
  }
  // Backwards: first the brakes, then slowly back the way he came, through junctions too. Cars and people behind him stop the car.
  reverse(dt) {
    const p = this.p, at = this.pose(p), fx = sin(at.h), fz = -cos(at.h), behind = (x, z, reach) => { const dx = x - at.x, dz = z - at.z, f = dx * fx + dz * fz; return f < 0 && f > -reach && abs(dz * fx - dx * fz) < 1.9; };
    p.v = p.v > 0 ? max(0, p.v - 9 * dt) : max(-3.2, p.v - 3 * dt); if (p.v >= 0) return;
    const car = this.cars.find(c => { if (c.ghost > 0) return false; const q = this.pose(c); return [-1.2, 1.2].some(e => behind(q.x + sin(q.h) * e, q.z - cos(q.h) * e, TRUCK + 1.7)); });
    if (car) { p.v = 0; if ((p.blocked += dt) > 1) { car.ghost = 5; p.blocked = 0; } return; }
    if (this.people.some(q => q.type !== 'walk' && !q.wait && behind(q.x, q.z, TRUCK + 1.5))) { p.v = 0; return; }
    // Past a ramp and round it: he backs into the free lane beside it.
    const ramp = p.seg.fun?.ramps.some(([r]) => p.s > r - 3 && p.s < r + RAMP + 10); if (p.seg.open) { p.l += ((ramp ? -3.4 : 0) - p.l) * min(1, dt * 1.8); if (ramp && p.l > -2.5 && p.seg.fun.ramps.some(([r]) => p.s > r + RAMP && p.s < r + RAMP + 3)) { p.v = 0; return; } }
    if (p.s + p.v * dt > 0) { if (p.seg === this.drives.home && p.s < 5) p.v = 0; return; }
    const seg = p.seg, to = (g, s) => { p.seg = g; p.s = s; p.l = p.psi = 0; p.choice = null; p.told = false; p.slowest = 9; this.plan(); };
    if (seg.type === 'turn') to(seg.from, seg.from.len - .01);
    else if (seg.type === 'lane') { const ways = Object.values(this.lanes).flatMap(l => l.next).filter(c => c.out === seg), c = ways.find(c => c === p.came) || ways.find(c => c.turn === 'S') || ways[0]; to(c, c.len - .01); }
    else if (seg === this.drives.lotIn) to(this.drives.lotLane, this.drives.lotAt - .05);
    else if (seg.type === 'bay') to(this.drives.lotIn, this.drives.lotIn.len - .01);
    else p.v = 0;
  }
  // Turbo works like a tank: it starts the moment he presses, lasts three seconds, and fills up again in five.
  turbo(dt, wanted) {
    const p = this.p, on = wanted && !p.back && (p.turbo ? p.charge > 0 : p.charge >= (p.spent ? .6 : .15)); p.boost = max(0, p.boost - dt);
    if (on) { if (!p.turbo) { p.boost = max(p.boost, .8); this.emit('boost', { turbo: true }); } p.charge = max(0, p.charge - dt / 3); p.boost = max(p.boost, .2); if (!p.charge) p.spent = true; } else p.charge = min(1, p.charge + dt / 5);
    if (!wanted || p.charge >= .6) p.spent = false; p.turbo = on;
  }
  // When he lets go near a place where he has to stop, the car brakes as hard as it takes to stop in time. Letting go three metres before the line is early enough.
  help(line) { const p = this.p; let a = 0; if (p.seg.type === 'lane' && !p.back) for (const d of this.stops(line)) if (d < 12) a = max(a, min(16, p.v * p.v / (2 * max(.2, d - .2)))); return a; }
  // Distances to the places ahead on this road where he has to stop now: a light that is not green, a stop sign he has not stopped at, a crossing with people.
  stops(line) {
    const p = this.p, l = [], light = p.seg.stop?.kind === 'signal' ? this.color(p.seg.stop.axis) : null; if (light && light !== 'green' || p.seg.stop?.kind === 'stop' && p.slowest > STOPPED) l.push(line);
    if ((this.zebra.waiting || this.zebra.crossing) && /^(-1,0>0,0|0,0>-1,0)$/.test(p.seg.id)) l.push(ZEBRA.s - 1.2 - p.s - p.half); return l.filter(d => d > -1.5);
  }
  // Speed strips, walls to smash and the tunnel.
  play(before) {
    const p = this.p, f = p.seg.fun, m = p.seg.toMid(p.s), tun = OPEN[p.seg.open].tunnel, inside = !!tun && m > tun[0] && m < tun[1], ahead = this.target?.seg === p.seg && this.target.s > p.s ? this.target.s - p.s : 999;
    if (inside !== !!p.inside) { p.inside = inside; this.emit('tunnel', { inside }); }
    for (const s of f.boost) if (before < s && p.s >= s && p.l > -2.4 && ahead > 60) { p.boost = max(p.boost, 1.7); this.emit('boost'); }
    if (p.air) for (const [r] of f.ramps) if (before < r + HOOP && p.s >= r + HOOP) this.emit('hoop', { at: r + HOOP });
    for (const w of this.walls) if (w.up && w.seg === p.seg && (before + p.half < w.s && p.s + p.half >= w.s || before - p.half > w.s && p.s - p.half <= w.s) && p.l > -2.6 && p.y - p.seg.road(p.s) < 1.6) { w.up = false; w.t = this.t; p.v *= .9; this.emit('smash', { id: w.id, kind: w.kind, v: p.v }); }
  }
  // In the air: he falls, but after a ramp his rockets push him up first. Holding turbo keeps him up longer.
  lift(p) { return (p.turbo ? -6.6 : -7.5) + (p.leap && p.air < .4 ? 6 : 0); }
  // Where this jump goes: time in the air in all, and his height at the hoop.
  flight() { const p = this.p, seg = p.seg, q = { s: p.s, y: p.y, vy: p.vy, air: p.air, leap: p.leap, turbo: false }, dt = .02; let hoop = null; const at = seg.fun?.ramps.map(([r]) => r + HOOP).find(s => s > p.s && s < p.s + 40); while (q.air < 5) { q.vy += this.lift(q) * dt; q.y += q.vy * dt; q.air += dt; q.s += p.v * dt; if (hoop === null && at && q.s >= at) hoop = q.y; if (q.s >= seg.len || q.y <= (seg.road?.(q.s) ?? 0)) break; } return { time: q.air, at, hoop }; }
  // Height. If the ground drops away faster than gravity, he is in the air.
  fly(dt) {
    const p = this.p, onRamp = p.l > -2.2, g = p.seg.open && !onRamp ? p.seg.road(p.s) : p.seg.y(p.s), vy = p.vy + this.lift(p) * dt, y = p.y + vy * dt;
    if (dt > 0 && y > g + .012 && (p.air || p.v > 6)) { if (!p.air) { p.top = 0; p.leap = !!p.seg.open && p.v > 10 && p.seg.fun.ramps.some(([r]) => p.s > r + RAMP - 1 && p.s < r + RAMP + 2); } p.air += dt; p.y = y; p.vy = vy; p.top = max(p.top, y - g); if (p.air > .25 && !p.flying) { p.flying = true; this.emit('jump', { leap: p.leap, ...this.flight() }); } }
    else { if (p.flying) { this.emit('land', { air: p.air, hard: -p.vy, leap: p.leap }); if (p.leap) p.boost = max(p.boost, 1.3); p.leap = false; } p.vy = dt > 0 && abs(g - p.y) < 1 ? (g - p.y) / dt : 0; p.y = g; p.air = 0; p.flying = false; }
    for (const w of this.walls) if (!w.up && w.seg !== p.seg && this.t - w.t > 12) { w.up = true; this.emit('stack', { id: w.id }); }
  }
  advance() {
    const p = this.p, T = this.target, enter = (seg, s) => { p.seg = seg; p.s = s; };
    if (p.back && p.s <= p.seg.branch) { const out = p.seg.exit; p.back = false; p.v = 0; enter(out, 0); this.emit('forward'); this.nextJob(); return; }
    if (p.seg.type === 'lane' && T?.lot && T.seg === p.seg && p.s >= T.s && p.s < T.s + 3 && this.p.choice === null) { enter(this.drives.lotIn, p.s - T.s); p.l = p.psi = 0; this.emit('lot', { n: this.job.bay }); return; }
    if (p.s < p.seg.len) return; const over = p.s - p.seg.len;
    if (p.seg.type === 'lane') { const c = this.nextTurn(), off = this.meant && c !== this.meant; this.meant = null; enter(c, over); p.told = false; p.early = 0; p.slowest = 9; p.choice = null; if (off) { this.strays++; this.plan(); this.emit('detour'); } else this.route.shift(); }
    else if (p.seg.type === 'turn') { p.came = p.seg; enter(p.seg.out, (p.seg.join || 0) + over); p.told = false; p.early = 0; p.slowest = 9; p.declined = null; this.plan(); if (p.seg.next.length > 1 && this.route[0]) this.emit('ahead', { turn: this.route[0].turn }); }
    else if (p.seg.out) { enter(p.seg.out, p.seg.join + over); this.plan(); if (this.route[0]) this.emit('ahead', { turn: this.route[0].turn }); }
    else if (p.seg === this.drives.lotIn) { if (this.job?.picked) enter(this.drives.bays[this.job.bay], over); else { p.s = p.seg.len; p.v = 0; } }
    else p.s = p.seg.len;
  }
  arrive(input) {
    const p = this.p, T = this.target, j = this.job; if (!j) return;
    if (p.seg.type === 'bay' && !p.back && p.seg.len - p.s < .3) { p.v = 0; if (j.stage === 'drive') { j.stage = 'done'; p.hold = true; this.target = null; this.emit('done', { job: j }); } return; }
    if (!T || T.lot) return; const o = T.seg !== p.seg && T.sides?.find(o => o.seg === p.seg && abs(p.s - o.s) < ZONE); if (o) { this.side(o); this.route = []; } if (T.seg !== p.seg) return;
    if (abs(p.s - T.s) < ZONE && abs(p.v) < .15 && !input.back && (!input.go || j.missed)) {
      p.v = 0; p.hold = true; this.street = T.over ? { seg: T.home.seg, s: T.home.s - (p.s - T.s) - 10 } : null; if (j.stage === 'fetch') { j.stage = 'board'; this.emit('board', { job: j }); } else if (j.stage === 'drive') { j.stage = 'done'; this.target = null; this.emit('done', { job: j }); }
    } else if (p.s > T.s + ZONE + .5 && !p.passed) { p.passed = true; j.missed++; this.plan(); this.emit('missed'); }
    if (p.s < T.s) p.passed = false;
  }
  // Called by the game when the boarding or goodbye scene has finished.
  boarded() { const j = this.job; this.street = null; j.stage = 'drive'; j.missed = 0; this.p.passed = false; this.p.belt = false; this.p.hold = false; this.aim(j.to); }
  finished() { const p = this.p; this.street = null; p.hold = false; p.passed = false; if (p.seg.type === 'bay') { p.back = true; this.emit('reverse'); } else this.nextJob(); }
  // After a replay he tries the same bit of road again.
  retry() { const p = this.p; if (p.seg.type === 'turn') { p.seg = p.seg.from; p.s = p.seg.len; this.plan(); } let s = max(2, p.s - 15); const behind = this.cars.filter(c => c.seg === p.seg && c.s < p.s).map(c => c.s + c.half + TRUCK + 1); s = max(s, ...behind); p.s = min(s, p.s); p.v = 0; p.psi = 0; p.l = 0; p.vy = p.air = p.boost = 0; p.flying = false; p.y = p.seg.y(p.s); p.told = false; p.early = 0; p.slowest = 9; p.again = true;
    const L = this.light, axis = p.seg.stop?.axis; if (axis && this.color(axis) === 'red') { L.st = 'clear'; L.t = .2; L.k = 'walk'; L.last = axis === 'NS' ? 'EW' : 'NS'; } }

  // ---- Other cars. They keep every rule.
  isClear(c, bold = false) {
    const t = c.turn, p = this.p;
    for (const o of this.cars) { if (o === c || o.ghost > 0) continue; if (o.seg.type === 'turn' && t.conf.has(o.seg)) return false; if (o.grant && o.seg.type === 'lane' && t.conf.has(o.turn)) return false; if (o.seg === t.out && o.s - o.half < CAR * 2 + 1.5) return false; }
    const first = p.seg.type === 'lane' && p.seg.stop?.kind === 'signal' && p.v < 2 && this.toLine() < 26 && this.color(p.seg.stop.axis) !== 'red' ? this.cars.filter(o => o.seg === p.seg && o.s > p.s && !(o.ghost > 0)).sort((a, b) => b.s - a.s)[0] : null; if (first && first !== c && !first.grant && t.conf.has(first.turn)) return false; // The queue he waits in goes first.
    if (p.seg === t.out && p.s - p.half < CAR * 2 + 1.5) return false; if (t.conf.has(p.seg)) return false;
    if (p.seg.type === 'lane' && p.seg.to === t.node && p.seg !== c.seg && p.v > .8 && this.toLine() < 16 && !(p.seg.stop?.axis && this.color(p.seg.stop.axis) === 'red') && p.seg.next.some(n => n === t || t.conf.has(n))) return false;
    if (!bold) for (const y of t.yield) { if (y.stop?.axis && this.color(y.stop.axis) === 'red') continue; for (const o of this.cars) if (o !== c && o.seg === y && o.v > 1 && y.len - o.s < 20 && (o.turn === t || t.conf.has(o.turn))) return false; }
    return true;
  }
  stepCars(dt) {
    const p = this.p, all = [...this.cars, p], me = this.pose(p);
    for (const c of this.cars) {
      const lane = c.seg.type === 'lane', end = c.seg.len - c.s - c.half - .6; let top = c.want; const stopIn = d => { top = min(top, d < .05 ? 0 : sqrt(7 * d)); };
      if (c.seg.k(c.s)) top = min(top, c.seg.len > 30 ? 6 : 4.4); if (lane && c.turn.turn !== 'S') top = min(top, sqrt(19 + 6 * max(0, c.seg.len - c.s)));
      if (lane && !c.grant) {
        const st = c.seg.stop; let hold = false; if (st?.kind === 'signal') { const q = this.color(st.axis); hold = q === 'red' || q === 'amber' && end > c.v * c.v / 9; }
        if (st?.kind === 'stop' && !c.halted) { hold = true; if (c.v < .15 && end < 1.5 && (c.haltT += dt) > .7) c.halted = true; }
        if (!hold && end < max(6, c.v * c.v / 6 + 2)) { c.shy = (c.shy || 0) + dt; if (c.shy > 1 && c.turn.turn === 'L' && p.seg === c.seg && p.s < c.s) c.turn = c.seg.next.find(n => n.turn === 'S') || c.turn; /* A car in front of him does not make him wait for a left turn. */ if (c.ghost <= 0 && this.isClear(c, c.shy > 5)) { c.grant = true; c.shy = 0; } else hold = true; } if (hold) stopIn(max(0, end));
      }
      const pieces = lane ? [[c.seg, -c.s], [c.turn, c.seg.len - c.s], [c.turn.out, c.seg.len - c.s + c.turn.len]] : [[c.seg, -c.s], [c.seg.out, c.seg.len - c.s]];
      for (const o of all) { if (o === c || o.player && (abs(o.l) > 2.9 || c.ghost > 0)) continue; for (const [g, off] of pieces) if (o.seg === g) { const d = off + o.s; if (d > 0 && d < 40) { const gap = d - c.half - o.half - 1.6; top = min(top, sqrt(max(0, gap) * 7 + (o.v > 0 ? o.v * o.v * .8 : 0))); if (gap < .05) top = 0; } } }
      if (lane && (c.seg.id === '-1,0>0,0' || c.seg.id === '0,0>-1,0')) { const d = ZEBRA.s - 2.6 - c.half - c.s; if (d > -1 && (this.zebra.crossing || this.zebra.waiting && d > c.v * c.v / 8)) stopIn(max(0, d)); }
      if (this.street?.seg === c.seg) { const d = this.street.s - c.half - c.s; if (d > -.5 && d > c.v * c.v / 15) stopIn(max(0, d)); } // A friend crosses the street.
      if (c.ghost > 0) { c.ghost -= dt; if (c.ghost <= 0) { const q = this.pose(c); if (all.some(o => { if (o === c) return false; const m = this.pose(o); return hypot(m.x - q.x, m.z - q.z) < 5; })) c.ghost = .2; } } else { // Anything of his in the way, including the truck coming out of a drive.
        const q = this.pose(c), fx = sin(q.h), fz = -cos(q.h);
        for (const e of [-1.3, 1.3]) { const dx = me.x + sin(me.h) * e - q.x, dz = me.z - cos(me.h) * e - q.z, f = dx * fx + dz * fz, r = -dx * fz + dz * fx, reach = c.half + 1.5 + c.v * c.v / 9 + 1; if (f > 0 && f < reach && abs(r) < 2.1) { top = min(top, sqrt(7 * max(0, f - c.half - 2))); if (f < c.half + 2.1) top = 0; } }
      }
      const v0 = c.v; c.v = top > c.v ? min(top, c.v + 2.6 * dt) : max(top, c.v - 9 * dt); if (c.v < .02) c.v = 0; c.brake = c.v < v0 - .5 * dt || c.v < .1 ? 1 : 0; c.s += c.v * dt;
      c.stuck = c.v < .1 && c.seg.type === 'turn' ? c.stuck + dt : 0; if (c.stuck > 6) { c.ghost = 4; c.stuck = 0; }
      if (c.s >= c.seg.len) { c.s -= c.seg.len; if (lane) c.seg = c.turn; else { c.seg = c.seg.out; c.grant = c.halted = false; c.haltT = 0; c.turn = this.pick(c.seg.next.filter(n => !n.out.open)); } }
    }
  }

  // ---- People
  place(q) { const a = this.walks[q.a], b = this.walks[q.b], len = hypot(b.x - a.x, b.z - a.z) || 1, f = q.d / len, ux = (b.x - a.x) / len, uz = (b.z - a.z) / len; q.len = len; const w = q.type === 'walk' ? q.side * min(1, q.d / 2, (len - q.d) / 2) : q.side * .8; q.x = a.x + (b.x - a.x) * f - uz * w; q.z = a.z + (b.z - a.z) * f + ux * w; q.h = atan2(ux, -uz); }
  zebraSafe() {
    for (const o of [...this.cars, this.p]) if (o.seg.id === '-1,0>0,0' || o.seg.id === '0,0>-1,0') { const d = ZEBRA.s - o.s - o.half; if (d > -o.half * 2 - 1.6 && (d < 1 || d < 26 && o.v > .3)) return false; }
    return true;
  }
  stepPeople(dt) {
    const Z = this.zebra, me = this.pose(this.p); Z.waiting = Z.crossing = Z.patient = 0; const empty = ![...this.cars, this.p].some(o => o.seg.type === 'turn' && o.seg.node === '0,0');
    for (const q of this.people) {
      if (q.wait) {
        if (q.type === 'light' ? this.walking && this.light.t < 1.6 && empty : this.zebraSafe() && (q.waited += dt) > 1) q.wait = false;
        q.queue = (q.queue || 0) + dt; if (q.type === 'zebra') { Z.waiting++; if (q.queue > 4) Z.patient++; } q.moving = !q.wait; if (q.wait) continue; if (q.type === 'zebra') Z.waiting--;
      }
      // People on the pavement let the truck out of a drive.
      const close = q.type === 'walk' && this.p.seg.type !== 'lane' && this.p.seg.type !== 'turn' && hypot(q.x - me.x, q.z - me.z) < 5.5; q.moving = !close; if (close) continue;
      q.d += (q.type === 'walk' ? q.pace : 2.6) * dt; if (q.type === 'zebra') Z.crossing++;
      if (q.d >= q.len) {
        const from = q.a, n = this.walks[q.b].nb.filter(o => o.to !== from), road = n.filter(o => o.type !== 'walk'), pick = q.type === 'walk' && road.length && this.rng() < .7 ? this.pick(road) : this.pick(n.filter(o => o.type === 'walk'));
        q.a = q.b; q.b = pick.to; q.type = pick.type; q.d = 0; q.wait = q.type !== 'walk'; q.waited = q.queue = 0; q.moving = !q.wait;
      }
      this.place(q);
    }
  }
  snapshot() { const f = q => ({ x: q.x, z: q.z, h: q.h }), p = this.p; return { p: { ...this.pose(p), v: p.v, seg: p.seg, s: p.s }, cars: this.cars.map(c => ({ ...this.pose(c), brake: c.brake, ghost: c.ghost > 0 })), people: this.people.map(q => ({ ...f(q), moving: q.moving, wait: q.wait, pace: q.type === 'walk' ? q.pace : 2.6 })), ns: this.color('NS'), ew: this.color('EW'), walk: this.walking }; }
}
