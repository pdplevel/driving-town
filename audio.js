// Sound for the whole game: spoken clips here, engines and effects in sounds.js, recorded music in music.js. All Web Audio.
import { makeSounds, preload } from './sounds.js';
import { makeMusic } from './music.js';
let ac, voice, S = null, M = null, index, bytes, token = 0, musicOn = true, scene = null;
const cache = new Map();
preload();

// Call this on every touch: Safari only starts sound inside one.
export async function init() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); ac.resume().catch(() => {});
  const g = v => { const n = ac.createGain(); n.gain.value = v; return n; };
  const comp = ac.createDynamicsCompressor(), master = g(.9); master.connect(comp); comp.connect(ac.destination);
  voice = g(1.25); voice.connect(master);
  S = makeSounds(ac, master); S.load();
  M = makeMusic(ac, master, { spare: n => fx[{ fanfare: 'win', friend: 'yes', found: 'coin' }[n]]() });
  M.setMusic(musicOn); M.setScene(scene);
}
export function load(name) {
  return Promise.all([fetch(`./voices/${name}.json`).then(r => r.json()), fetch(`./voices/${name}.mp3`).then(r => r.arrayBuffer())]).then(([i, b]) => { index = i; bytes = b; cache.clear(); }).catch(() => {});
}
export const suspend = on => { if (ac) (on ? ac.suspend() : ac.resume()).catch(() => {}); };

// Music. setScene: garage, town, coast, mountain or null. setEnergy: 0 to 1, how exciting the driving is. sting: fanfare, friend or found.
export const setMusic = on => { musicOn = on; M?.setMusic(on); };
export const setScene = name => { scene = name; M?.setScene(name); };
export const setEnergy = x => M?.setEnergy(x);
export const sting = name => M?.sting(name);

// Engines and effects. Nothing sounds before the first touch.
export const fx = new Proxy({}, { get: (_, k) => (...a) => S?.fx[k]?.(...a) });
export const roll = (...a) => S?.roll(...a), ambience = (...a) => S?.ambience(...a), ready = kind => S?.ready(kind);

// Speech. Everything else gets quieter while someone speaks.
const duck = on => { S?.duck(on); M?.duck(on); };
function clip(k) {
  if (!cache.has(k)) {
    if (!ac || !bytes || !index[k]) return Promise.resolve(null);
    const [a, n] = index[k];
    cache.set(k, new Promise(r => ac.decodeAudioData(bytes.slice(a, a + n), r, () => r(null))));
  }
  return cache.get(k);
}
let playing = null;
export function hush() { token++; duck(false); try { playing?.stop(); } catch {} playing = null; }
// Speaks the clips one after another. A newer call replaces an older one.
export async function say(...keys) {
  hush(); const my = token; if (!ac) return;
  const bufs = await Promise.all(keys.map(clip)); if (my !== token) return;
  duck(true);
  for (const b of bufs) {
    if (my !== token) return; if (!b) continue;
    await new Promise(r => { const s = playing = ac.createBufferSource(); s.buffer = b; s.connect(voice); s.onended = r; s.start(); setTimeout(r, b.duration * 1000 + 400); });
  }
  if (my === token) { playing = null; duck(false); }
}
