// Progress, kept in this browser.
const KEY = 'driving-town-v1', blank = () => ({ v: 1, ride: 'car', look: { car: { paint: 2, tyre: 0 }, suv: { paint: 8, tyre: 0 }, f1: { paint: 1, tyre: 0 }, p4: { paint: 0, tyre: 0 }, truck: { paint: 0, tyre: 0 } }, level: 2, wheelFirst: true, music: true, jobs: 0, next: 0, clean: 0, bays: [1], wheelSeen: false, lights: false, skill: {} });
export const save = blank();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 1) { const { paint, tyre, ...rest } = s, look = { ...save.look, ...(paint != null ? { truck: { paint, tyre } } : {}), ...s.look }; Object.assign(save, rest, { look, skill: { ...s.skill } }); if (!s.wheelFirst) save.level = 2; delete save.auto; } } catch {}
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} }
export function reset() { for (const k of Object.keys(save)) delete save[k]; Object.assign(save, blank()); persist(); }
