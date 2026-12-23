// Pictures of the places, drawn in one style for signs, pins and the goal display. The ground stays clear, so they sit on any panel.
// Everything is laid out on a square of 100 by 100. Light comes from the top left.
const { PI, max } = Math, TAU = PI * 2;
let g; // The context being drawn on.

// ---- Tools
const P = d => new Path2D(d), box = (x, y, w, h, r = 0) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; }, oval = (x, y, a, b = a, t = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, t, 0, TAU); return p; };
const down = (y0, y1, ...c) => { const q = g.createLinearGradient(0, y0, 0, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
const ball = (x, y, r, ...c) => { const q = g.createRadialGradient(x - r * .35, y - r * .4, r * .05, x, y, r); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
const fill = (p, c) => { g.fillStyle = c; g.fill(p); }, line = (p, c, w = 2.4) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(p); };
const solid = (p, c, edge, w = 2.6) => { line(p, edge, w * 2); fill(p, c); }; // The rim lies outside the shape.
const inside = (p, f) => { g.save(); g.clip(p); f(); g.restore(); };
const at = (x, y, s, f, t = 0) => { g.save(); g.translate(x, y); g.rotate(t); g.scale(s, s); f(); g.restore(); };
const ground = (x, y, a, b = 4, k = .3) => { g.save(); g.translate(x, y); g.scale(1, b / a); const q = g.createRadialGradient(0, 0, 0, 0, 0, a); q.addColorStop(0, `rgba(40,30,60,${k})`); q.addColorStop(.6, `rgba(40,30,60,${k * .55})`); q.addColorStop(1, 'rgba(40,30,60,0)'); g.fillStyle = q; g.fillRect(-a, -a, a * 2, a * 2); g.restore(); };
const shine = (p, k = .5) => fill(p, `rgba(255,255,255,${k})`), shade = (p, k = .16) => fill(p, `rgba(40,20,70,${k})`);
const pane = (x, y, w, h, r = 2, edge = '#fffaf0') => { solid(box(x, y, w, h, r), down(y, y + h, '#bfe9ff', '#5fb2e8'), edge, 1.7); inside(box(x, y, w, h, r), () => shine(P(`M${x} ${y + h * .75}L${x + w * .75} ${y}H${x}z`), .5)); };

// ---- Pieces used more than once
function supercar(lit = 0) { // Seen from the front, about 62 wide, standing on y = 0.
  ground(0, 0, 37, 4, .5); for (const e of [-1, 1]) { const w = box(e * 24 - 6, -14, 12, 14.5, 3); solid(w, '#23262f', '#0d0f15', 1.2); }
  solid(P('M-17-17C-14-27-11-30.5-8-31.2Q0-32.6 8-31.2C11-30.5 14-27 17-17z'), down(-32, -17, '#ff9d3c', '#e85a00'), '#8f3000', 1.8); solid(P('M-14.2-17.5C-12-25-10-28-7.5-28.4Q0-29.6 7.5-28.4C10-28 12-25 14.2-17.5z'), down(-29, -17, '#5b6f92', '#1b2338'), '#141a2a', .5); shine(P('M-11.5-19C-10-24.5-8.5-27-6.5-27.3L-1-27.7-6-19z'), .3);
  const b = P('M-30-10C-30.5-15-28-17.5-23-18.3Q-12-20.2 0-20.2T23-18.3C28-17.5 30.5-15 30-10L29-5.5Q28.5-3 26-3H-26Q-28.5-3-29-5.5z'); solid(b, down(-20, -3, '#ffa246', '#ff6f0a', '#d94f00'), '#8f3000', 1.8);
  inside(b, () => { fill(P('M-20-3-16-8.5H16L20-3z'), '#1a1d27'); for (const e of [-1, 1]) fill(P(`M${e * 29}-3L${e * 27}-9.5 ${e * 19}-8 ${e * 21.5}-3z`), '#1a1d27'); shine(P('M-27-15.5Q-14-19.3 0-19.3T27-15.5Q14-17.6 0-17.6T-27-15.5z'), .6); shade(P('M-9-20-5-9.5-7-9.5-13-20zM9-20 5-9.5 7-9.5 13-20z'), .13); });
  for (const e of [-1, 1]) { const l = P(`M${e * 27.5}-14.8Q${e * 21}-15.8 ${e * 14.5}-12.2L${e * 17}-10.6Q${e * 22}-10.9 ${e * 27}-11.6z`); solid(l, lit ? '#fffbe0' : down(-15, -10, '#ffffff', '#c9e4ff'), '#5a2200', .9); }
}
const wheel = (x, y, r, hub = '#e6eaf0') => { solid(oval(x, y, r), ball(x, y, r, '#4a4f5c', '#23262f'), '#0f1118', 1.4); solid(oval(x, y, r * .52), ball(x, y, r * .55, '#fff', hub), '#8b929e', .8); fill(oval(x, y, r * .16), '#5d6470'); };
const cloud = (x, y, s, k = .9) => { const p = P('M-9 4a5 5 0 0 1 1-9.8 7 7 0 0 1 13-1.7A6 6 0 0 1 9 4z'); at(x, y, s, () => fill(p, `rgba(214,226,240,${k})`)); };
const pine = (x, y, s) => at(x, y, s, () => { solid(box(-2.5, -6, 5, 7, 1), '#8a5a36', '#4f2f1a', 1.6); const p = P('M0-46Q2-46 3-43L10-31Q11-28.5 8-28.5L14-19Q15-16.5 12-16.5L17-8Q18-5 14-5H-14Q-18-5-17-8L-12-16.5Q-15-16.5-14-19L-8-28.5Q-11-28.5-10-31L-3-43Q-2-46 0-46z'); solid(p, down(-46, -5, '#6fd06a', '#1f8f4e'), '#0f5c38', 2); inside(p, () => { shade(P('M2-50Q6-30 3-2H20V-50z'), .16); }); });
const bush = (x, y, s) => at(x, y, s, () => { const p = P('M-10 0Q-14-6-8-8-6-14 0-12 7-14 8-8 14-6 10 0z'); solid(p, down(-13, 0, '#7fd668', '#2f9d4c'), '#17693a', 1.8); });
const waves = (y, c, k = 0) => { let d = `M-4 ${y}`; for (let i = 0; i < 9; i++) d += `q3.5-4.5 7 0t7 0`; g.save(); g.translate(k, 0); fill(P(d + 'V130H-4z'), c); g.restore(); };

// ---- The pictures
const DRAW = {
  school() {
    ground(50, 92, 48, 5); solid(box(8, 47, 84, 44, 3), down(47, 91, '#ffdc7c', '#f0b03c'), '#94540f'); solid(P('M4 47 11 36Q12 34.5 14 34.5H86Q88 34.5 89 36L96 47z'), down(34, 47, '#d9604a', '#a8382f'), '#661b1f');
    for (const x of [14, 28, 62.5, 76.5]) for (const y of [53, 71]) pane(x, y, 9.5, 12.5);
    solid(box(47.5, 3, 3, 18, 1), '#e6eaf0', '#6b7384', 1.2); const f = P('M51 4Q58 1 63 4.5T75 4V15Q69 18.5 63 15.5T51 15z'); solid(f, down(3, 16, '#5aa7ff', '#1f6be0'), '#103a86', 1.9); shine(P('M51 6Q58 3 63 6.5V9Q58 5.5 51 8.5z'), .4);
    solid(P('M33 91V37L50 20.5 67 37V91z'), down(22, 91, '#ffe79a', '#f5bd4c'), '#94540f'); solid(P('M29.5 40 47.8 21Q50 19 52.2 21L70.5 40 66 43.5 50 27.5 34 43.5z'), down(19, 43, '#e26b52', '#a8382f'), '#661b1f', 2.2);
    solid(oval(50, 47, 9), ball(50, 47, 9, '#fff', '#eef3fb'), '#2a4a8a', 2.6); line(P('M50 47V40.5M50 47 54.5 49.5'), '#1c2440', 2.4); fill(oval(50, 47, 1.6), '#ff4b33');
    solid(P('M41 91V70a9 9 0 0 1 18 0V91z'), down(61, 91, '#ff7a5e', '#c8372c'), '#7a1a1c', 2.2); line(P('M50 62V91'), '#7a1a1c', 1.8); for (const x of [43.5, 52.5]) fill(P(`M${x} 76v-6q0-4 4-4v10z`), '#ffd9a0'); fill(oval(47.8, 80, 1.2), '#ffd43e'); fill(oval(52.2, 80, 1.2), '#ffd43e'); solid(box(37, 89.5, 26, 4, 1.5), '#fff6e6', '#94806a', 1.3); bush(17, 93, .8); bush(83, 93, .8);
  },
  bakery() { // A big croissant with a loaf behind it.
    ground(50, 86, 46, 6); at(50, 38, 1, () => { const l = P('M-31 12Q-37 10-37 1-37-13-22-15H22Q37-13 37 1 37 10 31 12V27H-31z'); solid(l, down(-15, 27, '#c9793a', '#8a4318'), '#4f220a'); inside(l, () => { for (const x of [-20, -3, 14]) { fill(P(`M${x}-14q9 6 8 17q-9-4-14-12z`), '#f0b878'); } shine(P('M-33-3Q-32-12-20-12.5H-6Q-28-10-33-3z'), .4); }); });
    const seg = (x, y, t, w, h, c) => at(x, y, 1, () => { const p = P(`M${-w}-${h * .2}Q${-w * .8}-${h} 0-${h}T${w}-${h * .2}Q${w * .9} ${h * .75} 0 ${h * .7}T${-w}-${h * .2}z`); solid(p, down(-h, h * .7, ...c), '#8a430f', 2.3); inside(p, () => { shine(P(`M${-w * .7}-${h * .35}Q${-w * .45}-${h * .85} ${w * .1}-${h * .85}Q${-w * .3}-${h * .5}-${w * .45}-${h * .1}z`), .42); g.globalAlpha = .28; line(P(`M${-w * .1}-${h}Q${w * .35}-${h * .2} ${w * .1} ${h}`), '#8a430f', 1.6); g.globalAlpha = 1; }); }, t), A = ['#ffd27a', '#f0a03c', '#c96f1e'];
    for (const e of [-1, 1]) { seg(50 + e * 37, 78, e * 1.05, 9, 10, A); seg(50 + e * 27.5, 68, e * .72, 12.5, 15, A); seg(50 + e * 14.5, 61.5, e * .34, 14, 19, A); } seg(50, 60, 0, 15, 21.5, ['#ffdf94', '#f5ab48', '#d07a24']);
  },
  toys() { // A teddy bear with a ball and a block.
    ground(50, 92, 44, 5); const fur = ['#f0b777', '#c47f3e'], E = '#6b3a17', limb = (x, y, a, b, t) => solid(oval(x, y, a, b, t), ball(x, y, max(a, b), ...fur), E, 2.3);
    limb(27, 62, 8, 13, .7); limb(73, 62, 8, 13, -.7); solid(oval(50, 69, 21, 21), ball(50, 69, 22, ...fur), E); fill(oval(50, 72, 13, 14), '#ffe2b4');
    for (const e of [-1, 1]) { limb(50 + e * 17, 85, 10, 8.5, 0); fill(oval(50 + e * 17, 85.5, 5.5, 4.6), '#ffd9a0'); solid(oval(50 + e * 19.5, 15.5, 9.5), ball(50 + e * 19, 15, 10, ...fur), E); fill(oval(50 + e * 19, 16.5, 5), '#ff9e8c'); }
    solid(oval(50, 32, 26, 22.5), ball(50, 32, 27, '#f8c68a', '#c98544'), E); solid(oval(50, 39.5, 11.5, 9), '#ffe8c4', '#d59a58', 1); fill(P('M45 35.5Q45 33 50 33T55 35.5Q55 39.5 50 40.5 45 39.5 45 35.5z'), '#3a1f14'); shine(oval(48.4, 35.3, 1.7, .9), .7); line(P('M50 40.5V43M44.5 42.5Q47 46.2 50 43 53 46.2 55.5 42.5'), '#3a1f14', 2);
    for (const e of [-1, 1]) { fill(oval(50 + e * 11.5, 28.5, 3.7, 4.3), '#2a1610'); shine(oval(50 + e * 11.5 - 1.2, 27, 1.4), 1); fill(oval(50 + e * 18.5, 37, 3.8, 2.8), 'rgba(255,110,90,.45)'); }
    for (const e of [-1, 1]) solid(P(`M50 56.5 ${50 + e * 12} 50.5Q${50 + e * 14.5} 56.5 ${50 + e * 12} 62.5z`), down(50, 63, '#ff6a55', '#d92a24'), '#7a1218', 1.9); solid(oval(50, 56.5, 3.6), '#ff8a70', '#7a1218', 1.7);
    at(82, 81, 1, () => { solid(oval(0, 0, 10.5), ball(0, 0, 11, '#7fd0ff', '#1f7bff'), '#123f8c', 2.2); inside(oval(0, 0, 10.5), () => { fill(P('M-12-2.5Q0 3.5 12-2.5V3Q0 9-12 3z'), '#ffd43e'); shine(oval(-4, -5.5, 3, 2, -.6), .8); }); }); at(17, 81, 1, () => { solid(box(-10, -10, 20, 20, 3), down(-10, 10, '#7ee08a', '#2fae55'), '#13643a', 2.2); fill(P('M0-6.2 1.9-2 6.5-1.6 3 1.4 4.1 5.9 0 3.5-4.1 5.9-3 1.4-6.5-1.6-1.9-2z'), '#fffbe8'); }, -.13);
  },
  fire() { // A fire engine with its ladder.
    ground(50, 86, 50, 5); const E = '#7a0f14';
    at(8, 33, 1, () => { solid(box(0, -3.5, 66, 3.6, 1.5), '#eef2f7', '#5d6675', 1.7); solid(box(0, 5.5, 66, 3.6, 1.5), '#c9d1dc', '#5d6675', 1.7); for (let x = 5; x < 64; x += 9) solid(box(x, -.5, 3, 6.5), '#e3e8ef', '#5d6675', 1.1); solid(box(0, -3.5, 66, 3.6, 1.5), '#f6f8fb', '#5d6675', .5); }, -.1);
    solid(box(44, 27, 6, 12, 1), '#8b929e', '#3d4450', 1.6); solid(P('M4 80V44Q4 40 8 40H62V80z'), down(40, 80, '#ff5a45', '#d61f1f'), E); solid(P('M60 80V31Q60 27 64 27H82Q86 27 87.5 31L95 53Q96 55.5 96 58V80z'), down(27, 80, '#ff6a52', '#d61f1f'), E);
    solid(box(67.5, 19.5, 12, 7, 3), down(19, 27, '#8fdcff', '#1f7bff'), '#123f8c', 2); shine(oval(71, 22, 2, 1.3), .9);
    const w = P('M66 52V36Q66 33.5 68.5 33.5H79.5Q82 33.5 83 36L88.5 52z'); solid(w, down(33, 52, '#d8f3ff', '#6bb9ea'), '#7a0f14', 1.7); inside(w, () => shine(P('M66 48 78 33H70L66 38zM74 52 84 38 86 42 79 52z'), .6));
    fill(box(4, 60, 92, 5.5), '#ffd43e'); fill(box(4, 65.5, 92, 2), '#fffaf0'); for (const x of [10, 27, 44]) { solid(box(x, 45, 13, 12, 1.5), down(45, 57, '#f3f6fa', '#aab4c2'), '#7a0f14', 1.3); line(P(`M${x + 2} 49h9M${x + 2} 53h9`), '#7d8796', 1.3); }
    solid(oval(31, 72.5, 6), '#ffb21e', '#7a0f14', 1.4); solid(oval(31, 72.5, 3), '#d61f1f', '#7a0f14', 1); shine(P('M7 42.5H59V44.5H7z'), .5); shine(box(88.5, 57.5, 6, 0), 0); solid(oval(91.5, 72, 3.2, 3.6), '#fffbd6', '#7a0f14', 1.5); solid(box(60, 78, 38, 5, 2), '#dfe4ec', '#4a5160', 1.6);
    for (const x of [20, 77]) { fill(P(`M${x - 13} 80a13 13 0 0 1 26 0z`), '#5c0c12'); wheel(x, 80, 10.5); }
  },
  kylo() { // Kylo's house: blue walls, a red door and a heart.
    ground(50, 92, 46, 5); cloud(75, 8, .75); cloud(84, 4.5, .45); solid(box(68, 14, 11, 22, 1), down(14, 36, '#e88a6a', '#b5523b'), '#642418', 2.2); solid(box(66, 11.5, 15, 5, 1.5), '#c9654a', '#642418', 1.9);
    solid(P('M15 91V46L50 15 85 46V91z'), down(20, 91, '#d8f0fb', '#8fc6e6'), '#2c5a7e'); inside(P('M15 91V46L50 15 85 46V91z'), () => { shade(P('M5 52 50 13 95 52V59L50 21 5 59z'), .18); for (let y = 58; y < 91; y += 7) line(P(`M10 ${y}H90`), 'rgba(44,90,126,.16)', 1.3); });
    solid(P('M4.5 47 46.5 9.5Q50 6.5 53.5 9.5L95.5 47Q97 49 95 51L91.5 54.5Q89.5 56 87.5 54.5L50 21 12.5 54.5Q10.5 56 8.5 54.5L5 51Q3 49 4.5 47z'), down(7, 55, '#7d9cc4', '#3f5a80'), '#1f3150'); shine(P('M9 47.5 47.5 13Q50 11 52.5 13L56 16Q50 13.5 47.5 16L11.5 49z'), .42);
    at(50, 38, 1, () => { const h = P('M0 9C-13 1-10-8-5-8-2-8 0-5 0-3.5 0-5 2-8 5-8 10-8 13 1 0 9z'); solid(h, down(-8, 9, '#ff7a86', '#e8263e'), '#8c1024', 2); shine(oval(-4.5, -4, 2.2, 1.5, -.6), .8); });
    for (const x of [21, 64]) { pane(x, 60, 15, 14, 2); line(P(`M${x + 7.5} 60v14M${x} 67h15`), '#fffaf0', 1.7); solid(box(x - 2.5, 76, 20, 5, 1.5), '#b0703c', '#5e3416', 1.6); [0, 5, 10, 15].forEach((d, i) => fill(oval(x + d, 75, 2.9), ['#ff6fa5', '#ffd43e', '#ff5a3c', '#fff'][i])); }
    solid(P('M41 91V63Q41 55 50 55T59 63V91z'), down(55, 91, '#ff8064', '#d23c2c'), '#741a18', 2.3); fill(P('M45 70V64Q45 59.5 50 59.5T55 64V70z'), '#ffe2a0'); fill(oval(55, 77, 1.7), '#ffd43e'); solid(box(37, 89.5, 26, 4.5, 1.5), '#e9e2d6', '#8b7f70', 1.3);
  },
  bay() { // A parking sign, and the orange car in its place.
    { const p = P('M20 77H80L98 97H2z'); solid(p, down(77, 97, '#6d7690', '#4a5270'), '#262c42', 2); for (const e of [-1, 1]) fill(P(`M${50 + e * 27} 79h${e * 3}L${50 + e * 43.5} 95h${e * -5}z`), '#fff'); } solid(box(45, 44, 10, 44, 2), down(44, 88, '#dfe4ec', '#98a1b0'), '#4a5160', 2); const s = box(19, 4, 62, 58, 13); solid(s, down(4, 62, '#4d9bff', '#1459d6'), '#0d2f7a', 3); inside(s, () => { line(box(23.5, 8.5, 53, 49, 9), 'rgba(255,255,255,.9)', 2.6); shine(P('M19 4H81V20Q50 32 19 24z'), .16); });
    const p = P('M38.5 54.5V14.5H53.5Q66 14.5 66 26.5T53.5 38.5H48V54.5zM48 30.5H52.5Q56.5 30.5 56.5 26.5T52.5 22.5H48z'); g.fillStyle = '#fff'; g.fill(p, 'evenodd');  at(50, 93, 1.15, supercar);
  },
  beach() { // An umbrella, sand and sea.
    const disc = oval(50, 52, 45, 42); inside(disc, () => { fill(box(0, 0, 100, 100), down(8, 58, '#5cc2ff', '#c4efff')); solid(oval(80, 25, 8.5), ball(80, 25, 9, '#fff6b8', '#ffc91f'), 'rgba(255,220,90,.55)', 2.6); cloud(26, 24, .9, .9); fill(box(0, 50, 100, 30), down(50, 72, '#1f9fe0', '#4fd6e0')); waves(56, 'rgba(255,255,255,.35)', 2); waves(58.5, '#35bfe0', 5); fill(P('M0 70Q20 62 48 67T100 63V100H0z'), '#fffdf6'); fill(P('M0 73Q20 65 48 70T100 66V100H0z'), down(66, 95, '#ffe6a6', '#eebb62')); }); line(disc, '#a8743a', 0.001);
    ground(48, 85, 27, 4, .35); solid(P('M46.8 34 49.2 33.4 58 84 54.5 84.5z'), '#fff6e6', '#8a5a2c', 1.7);
    at(48, 35, 1, () => { const u = P('M-35 7C-33-15-17-25 0-25S33-15 35 7Q29 1.5 23.5 7 17.5 1.5 11.7 7 6 1.5 0 7-6 1.5-11.7 7-17.5 1.5-23.5 7-29 1.5-35 7z'); solid(u, '#fff8ea', '#8c1420', 2.8); inside(u, () => { for (const d of ['M0-26C-20-22-34-8-36 9L-23.5 8C-21-8-12-20 0-26z', 'M0-26C-7-16-11.7-6-11.7 9L11.7 9C11.7-6 7-16 0-26z', 'M0-26C20-22 34-8 36 9L23.5 8C21-8 12-20 0-26z']) fill(P(d), down(-26, 8, '#ff6a52', '#e02a2a')); shine(P('M-28-4C-24-15-14-21-3-22.5-14-18-22-11-25-1z'), .45); shade(P('M10-28Q30-14 36 10H22Q24-12 10-28z'), .14); }); solid(oval(0, -26, 2.6), '#ffd43e', '#8c1420', 1.6); }, -.13);
    at(77, 80, 1, () => { solid(oval(0, 0, 9.5), '#fffdf6', '#7a4a20', 2); inside(oval(0, 0, 9.5), () => { fill(P('M0 0-12-8V-14H2z'), '#1f7bff'); fill(P('M0 0 12-9V7z'), '#ffc91f'); fill(P('M0 0 2 14H-12V5z'), '#ff4b33'); shine(oval(-3.5, -4.5, 2.8, 2, -.6), .75); }); fill(oval(0, 0, 1.8), '#fff'); });
    at(21, 82, 1, () => { solid(P('M-8.5-9H8.5L6 8H-6z'), down(-9, 8, '#5fe08a', '#1fae58'), '#0f5c38', 2); line(P('M-7.5-9.5A7.5 8 0 0 1 7.5-9.5'), '#ff7a3c', 2.2); shine(P('M-6-7H-3L-3.5 6H-4.5z'), .5); });
  },
  boats() { // A sailing boat.
    const sea = P('M6 78Q50 70 94 78 92 96 50 96T6 78z'); solid(P('M47.5 7H51V72H47.5z'), '#c98a4c', '#5e3416', 1.7); solid(P('M51 5Q58 3 63 6T72 5.5L68 9.5 72 14Q66 15.5 61 13T51 14z'), '#ff4b33', '#7a1218', 1.7);
    const a = P('M54.5 17Q83 37 87 63Q71 68 54.5 65z'), b = P('M44.5 21Q25 38 14 61Q29 67 44.5 64z'); solid(a, down(17, 66, '#ffffff', '#dbe7f5'), '#35598c'); inside(a, () => { fill(P('M50 38Q66 42 84 40V50Q66 52 50 48z'), '#1f7bff'); shade(P('M50 17Q62 42 54 70H50z'), .1); }); solid(b, down(21, 66, '#ffe27a', '#ffb21e'), '#8a5208'); inside(b, () => { shine(P('M43 25Q28 40 19 60L26 61Q32 42 43 30z'), .5); });
    const h = P('M7 69Q28 74 50 73.5T94 66Q92 84 79 90H25Q12 86 7 69z'); solid(h, down(66, 90, '#ff6a52', '#cf2424'), '#741018'); inside(h, () => { fill(P('M0 66Q28 72 50 71.5T100 63V70.5Q72 78 50 78T0 74z'), '#fffaf0'); shine(P('M11 78Q30 82 50 82V84Q28 84.5 12.5 81z'), .3); }); for (const x of [36, 50, 64]) { solid(oval(x, 82.5, 2.8), ball(x, 82.5, 3, '#d8f3ff', '#4a9fd8'), '#ffd43e', 1.3); }
    inside(P('M2 84H98V100H2z'), () => { const w = (y, k, c, e) => { let d = `M3 ${y}`; for (let i = 0; i < 6; i++) d += 'q3.9-5.5 7.83 0t7.83 0'; const p = P(d + 'Q93 98 80 98H20Q7 98 3 ' + y + 'z'); g.save(); g.translate(k, 0); solid(p, c, e, 1.6); g.restore(); }; w(88, 0, down(84, 98, '#6fdcf5', '#1f8fe0'), '#125a9c'); }); line(P('M16 93q3-2.5 6 0t6 0M44 93.5q3-2.5 6 0t6 0M70 92.5q3-2.5 6 0t6 0'), 'rgba(255,255,255,.85)', 2); void sea;
  },
  camp() { // A tent with a fire under the trees.
    ground(50, 90, 49, 6); pine(21, 85, 1.12); pine(80.5, 85, 1.04); const E = '#8a3000';
    const l = P('M50 23 14 86Q13 88.5 16 88.5H84Q87 88.5 86 86z'); solid(l, down(23, 88, '#ffb14a', '#f0690f'), E, 2.8); inside(l, () => { fill(P('M50 20 88 90H66z'), 'rgba(140,40,0,.22)'); shine(P('M47.5 27 17 82 23 82 49 31z'), .4); }); line(P('M50 23 46.5 16.5M50 23 53.5 16.5'), '#6e3a16', 3);
    const o = P('M50 41 35 88.5H65z'); solid(o, down(41, 88, '#3b2a55', '#1d1836'), E, 2); inside(o, () => { const q = g.createRadialGradient(50, 88, 0, 50, 88, 26); q.addColorStop(0, 'rgba(255,190,80,.85)'); q.addColorStop(1, 'rgba(255,150,40,0)'); fill(box(20, 40, 60, 50), q); }); solid(P('M50 41 35 88.5H26Q42 70 50 41z'), down(41, 88, '#ffd48a', '#ff9a3c'), E, 1.7); solid(P('M50 41 65 88.5H74Q58 70 50 41z'), down(41, 88, '#ffc36a', '#e8751c'), E, 1.7);
    at(50, 95, 1.05, () => { for (const t of [-.32, .32]) at(0, -3, 1, () => solid(box(-13, -2.5, 26, 5, 2.5), '#a8683a', '#54300f', 1.7), t); const f = P('M0-28C2-21 10-18 10-9Q10-1 0-1T-10-9C-10-14-6-16-5.5-20-3-19-2-17-1.5-15-1-19-2-23 0-28z'); solid(f, down(-28, -1, '#ffb21e', '#ff4b1f'), '#a82408', 2); fill(P('M.5-17C2-13 5.5-11 5.5-7Q5.5-2.5 0-2.5T-5.5-7C-5.5-10-3-11-2.5-13-1-12-.5-11-.3-10 .6-12 0-14 .5-17z'), '#ffef8a'); });
  },
  ice() { // Three scoops in a cone.
    ground(50, 95, 16, 3); const c = P('M28.5 52H71.5L53 94Q50 98.5 47 94z'); solid(c, down(52, 96, '#ffc873', '#dd8a35'), '#7a3f12'); inside(c, () => { g.lineCap = 'butt'; for (let i = -6; i < 10; i++) { line(P(`M${10 + i * 9} 48 ${40 + i * 9} 100`), 'rgba(140,70,20,.55)', 1.8); line(P(`M${90 - i * 9} 48 ${60 - i * 9} 100`), 'rgba(140,70,20,.55)', 1.8); } g.lineCap = 'round'; shade(P('M56 50H74L52 100z'), .14); shade(box(24, 50, 52, 8), .2); });
    const scoop = (x, y, r, a, b, e) => { const X = k => x + r * k, p = P(`M${x - r} ${y + 1}A${r} ${r} 0 0 1 ${x + r} ${y + 1}Q${X(1.18)} ${y + 7} ${X(.72)} ${y + 7.5}Q${X(.55)} ${y + 13} ${X(.32)} ${y + 8.5}Q${X(.1)} ${y + 6} ${X(-.1)} ${y + 9}Q${X(-.3)} ${y + 15} ${X(-.5)} ${y + 8.5}Q${X(-.65)} ${y + 6.5} ${X(-.8)} ${y + 8}Q${X(-1.22)} ${y + 7} ${x - r} ${y + 1}z`); solid(p, ball(x, y, r * 1.25, a, b), e, 2.5); shine(oval(x - r * .42, y - r * .45, r * .28, r * .17, -.7), .75); };
    scoop(36.5, 44, 16.5, '#a5f2d0', '#3cc79a', '#14694f'); scoop(63.5, 44, 16.5, '#ffe9a8', '#ffc53c', '#8a5208'); scoop(50, 26, 17.5, '#ffc0d8', '#ff6fa5', '#93265a');
    [['#fff', 42, 22, .5], ['#1f7bff', 57, 20, -.6], ['#ffd43e', 52, 29, 1], ['#1fc35b', 61, 30, .2], ['#ff4b33', 45, 32, -.4]].forEach(([k, x, y, t]) => at(x, y, 1, () => fill(box(-2.6, -.9, 5.2, 1.9, .9), k), t));
    line(P('M51 7Q54 1.5 61 2.5'), '#2f7a3a', 2.2); solid(oval(50, 9.5, 5.2), ball(50, 9.5, 6, '#ff8a80', '#d8162c'), '#7a0f1e', 1.9); shine(oval(48.3, 7.8, 1.5, 1), .95);
  },
  books() { // Books on end, and one open in front.
    ground(50, 93, 48, 5); const book = (x, y, w, h, a, b, e, t = 0) => at(x, y, 1, () => { const p = box(0, -h, w, h, 2.5); solid(p, down(-h, 0, a, b), e, 2.3); inside(p, () => { fill(box(0, -h + 7, w, 3), 'rgba(255,236,170,.95)'); fill(box(0, -h + 12, w, 1.6), 'rgba(255,236,170,.95)'); shine(box(1.5, -h, 2.6, h), .35); shade(box(w - 3, -h, 3, h), .2); }); }, t);
    book(13, 74, 14, 58, '#ff7a62', '#d6302a', '#741018'); book(29, 74, 12, 66, '#5aa7ff', '#1f63d6', '#10347c'); book(43, 74, 15, 54, '#ffe07a', '#f7a81e', '#80500a'); book(60, 74, 12, 63, '#7fe08a', '#2aa552', '#125c34'); book(74, 77, 13, 55, '#c79aff', '#7f45d6', '#42208a', .12);
    solid(P('M4 60Q28 53 50 62 72 53 96 60V93Q72 86 50 94 28 86 4 93z'), down(56, 94, '#ff8a4c', '#d9541a'), '#7a2a08'); for (const e of [-1, 1]) { const p = P(`M50 60.5Q${50 + e * 21} 49.5 ${50 + e * 41.5} 56V87Q${50 + e * 21} 80.5 50 90z`); solid(p, down(52, 90, '#ffffff', '#ece6d8'), '#8d8272', 1.7); inside(p, () => shade(P(`M50 50Q${50 + e * 7} 55 ${50 + e * 8} 92H50z`), .16)); }
    solid(P('M27 61.5 29.8 67.5 36.3 68.2 31.5 72.5 32.9 79 27 75.7 21.2 79 22.6 72.5 17.8 68.2 24.3 67.5z'), down(61, 79, '#ffdc4a', '#ffb01e'), '#a86a08', 1.5); at(73, 77, 1, () => { solid(P('M-11 0Q-11-12 0-12T11 0Q8-2.5 5.5 0 2.7-2.5 0 0-2.7-2.5-5.5 0-8-2.5-11 0z'), '#ff5a48', '#8c1420', 1.4); line(P('M0 0V6Q0 8.5-2.5 8.5'), '#8c1420', 1.7); }, -.1);
  },
  garage() { // His garage with the orange car inside.
    ground(50, 93, 50, 5); solid(P('M9 92V39H91V92z'), down(38, 92, '#6fbbf5', '#2f7fd0'), '#143f78'); inside(P('M9 92V39H91V92z'), () => { for (let y = 46; y < 92; y += 6.5) line(P(`M5 ${y}H95`), 'rgba(16,60,120,.2)', 1.3); });
    const d = P('M19 92V52Q19 47 24 47H76Q81 47 81 52V92z'); solid(d, down(47, 92, '#2a2440', '#4c4468'), '#fff6e6', 3.2); inside(d, () => { const q = g.createRadialGradient(50, 50, 0, 50, 50, 44); q.addColorStop(0, 'rgba(255,214,130,.9)'); q.addColorStop(1, 'rgba(255,190,90,0)'); fill(box(15, 40, 70, 60), q); fill(P('M15 86H85V96H15z'), '#8d86a0'); fill(box(19, 47, 62, 3.5), '#eef2f7'); fill(box(19, 51.5, 62, 3), '#cbd3de'); });
    solid(P('M3 37.5 47 9Q50 7 53 9L97 37.5Q99 39.5 97.5 42L96 44.5Q94.5 46 92.5 45L50 21 7.5 45Q5.5 46 4 44.5L2.5 42Q1 39.5 3 37.5z'), down(8, 46, '#ff7058', '#cf2f28'), '#741018'); solid(P('M20 38.5 50 21 80 38.5z'), down(21, 39, '#8fcbf8', '#4b98e0'), '#741018', .1); shine(P('M7 38 47.5 12.5Q50 11 52.5 12.5L57 15.3Q50 12.8 47.5 15L9 39.5z'), .45);
    solid(oval(50, 31.5, 6.5), ball(50, 31.5, 7, '#fff3b0', '#ffc91f'), '#8a5208', 1.9); fill(P('M50 27.2 51.3 30 54.3 30.3 52 32.3 52.7 35.3 50 33.7 47.3 35.3 48 32.3 45.7 30.3 48.7 30z'), '#d6302a'); at(50, 94, 1.02, () => supercar(1)); for (const e of [-1, 1]) { const x = 50 + e * 21, q = g.createRadialGradient(x, 80.5, 0, x, 80.5, 11); q.addColorStop(0, 'rgba(255,250,210,1)'); q.addColorStop(.3, 'rgba(255,236,150,.6)'); q.addColorStop(1, 'rgba(255,220,110,0)'); fill(oval(x, 80.5, 11), q); }
  }
};
export const ICONS = Object.keys(DRAW);

// Draws a place into the square from (0, 0) to (size, size).
export function drawIcon(context, key, size) { const f = DRAW[key]; if (!f) return false; const old = g; g = context; g.save(); g.scale(size / 100, size / 100); g.lineJoin = g.lineCap = 'round'; f(); g.restore(); g = old; return true; }
const urls = {};
export function iconUrl(key, size = 256) { return urls[key + size] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = size; drawIcon(c.getContext('2d'), key, size); return c.toDataURL(); })(); }
// A round badge: the place on a cream disc, for the pin and the goal display.
export function drawBadge(context, key, size) { const r = size / 2, q = context.createRadialGradient(r, r * .7, 0, r, r, r); q.addColorStop(0, '#ffffff'); q.addColorStop(.7, '#fff8e6'); q.addColorStop(1, '#f2e2bd'); context.save(); context.beginPath(); context.arc(r, r, r, 0, TAU); context.clip(); context.fillStyle = q; context.fillRect(0, 0, size, size); context.translate(size * .115, size * .1); drawIcon(context, key, size * .77); context.restore(); }
