// Music: one looped recording for each scene in music/, some with a second loop on top for fast driving. music.json holds the loop points in samples.
const LEVEL = .42, DUCK = .3, DIP = .35, CROSS = 1.5, STING = 1.6;

// ac: the AudioContext, made after the first touch. out: the node to play into. spare(name): what to play when a sting has no recording or music is off.
export function makeMusic(ac, out, { base = './music/', spare = () => {} } = {}) {
  const gain = (v, to) => { const n = ac.createGain(); n.gain.value = v; n.connect(to); return n; };
  const main = gain(0, out), speech = gain(1, main), dip = gain(1, speech); // on or off, room for speech, room for stings
  const pieces = new Map(), left = {}; // at most two decoded pieces, and where each scene stopped
  let list, on = false, scene = null, now = null, energy = 0, turn = 0, key = null;
  const fade = (n, v, t) => n.gain.setTargetAtTime(v, ac.currentTime, t);
  const get = f => fetch(base + f).then(r => { if (!r.ok) throw r.status; return r; });
  const decode = f => get(f).then(r => r.arrayBuffer()).then(b => new Promise((y, n) => { ac.decodeAudioData(b, y, n)?.catch?.(() => {}); })).catch(() => null);

  function piece(name) {
    let p = pieces.get(name); if (p) { pieces.delete(name); pieces.set(name, p); return p.ready; }
    for (const k of [...pieces.keys()]) if (pieces.size > 1 && k !== now?.name) pieces.delete(k);
    p = {}; pieces.set(name, p); const drop = () => { if (pieces.get(name) === p) pieces.delete(name); return null; };
    return p.ready = (async () => {
      list ||= await get('music.json').then(r => r.json()).catch(() => null); const m = p.m = list?.pieces[name]; if (!m) return drop();
      [p.main, p.sting] = await Promise.all([decode(m.file), decode(m.sting)]); if (!p.main) return drop();
      p.over = m.boost && decode(m.boost); return p;
    })();
  }
  const place = (n, t) => (n.from + Math.max(0, t - n.at)) % ((n.m.end - n.m.start) / list.rate); // seconds into the loop at time t
  function player(buf, m, to, at, from) {
    const s = ac.createBufferSource(), r = list.rate; s.buffer = buf; s.loop = true; s.loopStart = m.start / r; s.loopEnd = m.end / r; s.connect(to); s.start(at, m.start / r + from); return s;
  }
  function stop(n, at) {
    left[n.name] = place(n, at); n.over = true; n.out.gain.setValueAtTime(1, at); n.out.gain.linearRampToValueAtTime(0, at + CROSS);
    for (const s of n.src) s.stop(at + CROSS + .05); n.src[0].onended = () => n.out.disconnect();
  }
  async function play() {
    const my = ++turn, name = on ? scene : null; if (now?.name === name) return;
    const p = name && await piece(name); if (my !== turn) return;
    let at = ac.currentTime + .06;
    if (now) { const bar = now.m.bar / list.rate; at = Math.max(at, now.at + CROSS); at += (bar - place(now, at) % bar) % bar; stop(now, at); now = null; } // on the next bar line
    key = p?.sting; if (!p) return;
    const bar = p.m.bar / list.rate, was = left[name], from = was === undefined ? 0 : (p.m.cues.find(c => c * bar >= was - bar) ?? 0) * bar; // carries on at the next section
    const own = gain(0, dip), top = gain(0, own); own.gain.setValueAtTime(0, at); own.gain.linearRampToValueAtTime(1, at + (was === undefined ? .1 : CROSS));
    const n = now = { name, m: p.m, at, from, out: own, top, src: [player(p.main, p.m, own, at, from)] };
    const over = await p.over; if (!over || n.over) return;
    const t = Math.max(at, ac.currentTime + .1); n.src.push(player(over, p.m, top, t, place(n, t))); fade(top, energy, .3);
  }
  return {
    setMusic(x) { on = !!x; fade(main, on ? LEVEL : 0, .3); play(); },
    setScene(name) { if (name !== scene) { scene = name; play(); } }, // garage, town, coast, mountain or null
    setEnergy(x) { x = Math.max(0, Math.min(1, x)); if (x === energy || Math.abs(x - energy) < .02 && x > 0 && x < 1) return; energy = x; if (now) fade(now.top, x, x > .5 ? .15 : .5); },
    // fanfare, friend or found, in the key of the piece that is playing. It gets quieter for speech, like the music.
    sting(name) {
      if (ac.state !== 'running') return; const c = on && key && list.stings[name]; if (!c) { spare(name); return; }
      const s = ac.createBufferSource(), g = gain(STING, speech), t = ac.currentTime + .02; s.buffer = key; s.connect(g); s.onended = () => g.disconnect(); s.start(t, c[0], c[1]);
      dip.gain.cancelScheduledValues(t); dip.gain.setTargetAtTime(DIP, t, .04); dip.gain.setTargetAtTime(1, t + c[1] * .75, .35);
    },
    duck(x) { fade(speech, x ? DUCK : 1, x ? .08 : .5); } // true while someone speaks
  };
}
