'use strict';
// Pavoučí muž – 2D skákačka po střechách města. Plain canvas, no libraries.
(() => {
const INK = '#1d1b2c';
const G = 2000;          // gravity, px/s²
const GROUND = 400;      // lowest roof line (world y grows downwards)
const PI = Math.PI, TAU = PI * 2;

const HEROES = [
  // cool/range: easy mode (auto-aim, hold to fire). hard: { cool, range, ammo, refill } – aim yourself, limited web tank
  { name: 'Pavoučí muž', suit: '#e8322a', web: '#8f140e', legs: '#2a5bd7', boot: '#e8322a', hood: null, emblem: INK,
    speed: 420, jump: 880, zip: 800, cool: 0.2, range: 560, hard: { cool: 0.3, range: 440, ammo: 6, refill: 1.1 } },
  { name: 'Pavoučí dívka', suit: '#f4f4fb', web: '#ff4fa0', legs: '#3b3b52', boot: '#ff4fa0', hood: '#ff4fa0', emblem: '#ff4fa0',
    speed: 420, jump: 960, zip: 880, cool: 0.3, range: 470, hard: { cool: 0.4, range: 380, ammo: 5, refill: 1.0 } },
];

const THEMES = [
  { name: 'Slunečné střechy', kind: 'den', sky: ['#5ab8ff', '#d6f1ff'], far: '#aac6e8', near: '#86a3d2',
    bld: ['#e07a5f', '#d1a25f', '#8d9db6', '#b5838d', '#6d9dc5', '#9bb57a'], win: '#cfeaff', lit: 0, litCol: '#fff', roof: '#d8d0c2', nearWin: null },
  { name: 'Město při západu slunce', kind: 'zapad', sky: ['#ff7b54', '#ffd59e'], far: '#d98ea3', near: '#a6627f',
    bld: ['#7b4b6a', '#a0566b', '#5f5482', '#c27c5a', '#8a5a8c'], win: '#5a3a5a', lit: 0.35, litCol: '#ffe08a', roof: '#dcbcae', nearWin: '#ffd98a' },
  { name: 'Noční město', kind: 'noc', sky: ['#0e1240', '#3a3282'], far: '#2c2f6e', near: '#1f2152',
    bld: ['#3a4080', '#4b3b72', '#2f4c74', '#5a4278'], win: '#232650', lit: 0.5, litCol: '#ffe27a', roof: '#7a7aa8', nearWin: '#ffe27a' },
];

const BOSSES = [
  { name: 'Baron Kouř', coat: '#7b3fbf', hat: 'top', pod: '#9aa3b5', skin: '#ffd9b0' },
  { name: 'Kapitán Bláto', coat: '#8a5a2b', hat: 'cap', pod: '#7fb069', skin: '#f2c9a0' },
  { name: 'Profesor Šroub', coat: '#2f9e6e', hat: 'goggles', pod: '#c0c8d8', skin: '#ffe0c0' },
];

// ---------- DOM ----------
const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, scale = 1, viewW = 0, viewH = 0, rotated = false;
let isTouch = matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const iw = window.innerWidth, ih = window.innerHeight;
  // Portrait on a touch device (e.g. rotation lock on, or iPhone): render the game rotated by 90°.
  rotated = isTouch && ih > iw;
  document.body.classList.toggle('rot', rotated);
  W = rotated ? ih : iw; H = rotated ? iw : ih;
  const rs = document.documentElement.style;
  rs.setProperty('--rw', W + 'px'); rs.setProperty('--rh', H + 'px');
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  scale = Math.min(H / 450, W / 620);
  viewW = W / scale; viewH = H / scale;
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 150));
resize();

// Android: go fullscreen and lock landscape, so the phone really turns. Silently ignored where unsupported (iPhone).
function tryLandscape() {
  if (!isTouch || !rotated) return;
  const el = document.documentElement;
  const fs = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fs || document.fullscreenElement) return;
  try {
    Promise.resolve(fs.call(el, { navigationUI: 'hide' }))
      .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'))
      .catch(() => {});
  } catch (e) { /* not allowed – the rotated layout still works */ }
}

// ---------- Difficulty (remembered per device) ----------
let hard = false;
try { hard = localStorage.getItem('pavoucak-obtiznost') === 'tezka'; } catch (e) { /* storage blocked */ }
function setDifficulty(h) {
  hard = h;
  try { localStorage.setItem('pavoucak-obtiznost', h ? 'tezka' : 'lehka'); } catch (e) { /* storage blocked */ }
  document.querySelectorAll('.dbtn').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.diff === 'hard') === h)));
}
document.querySelectorAll('.dbtn').forEach(b => b.addEventListener('click', () => { audio(); setDifficulty(b.dataset.diff === 'hard'); }));
setDifficulty(hard);
const ENEMY_HP = { zlodej: 1, strelec: 2, skokan: 2, dron: 1 };     // web hits needed in hard mode

// ---------- Sound ----------
let AC = null, muted = false;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
}
function tone(f1, f2, dur, type = 'square', vol = 0.07, delay = 0) {
  if (!AC || muted) return;
  const t = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f1, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(AC.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  jump: () => tone(380, 760, 0.16, 'square', 0.045),
  zip: () => { tone(500, 1500, 0.16, 'triangle', 0.06); tone(2200, 900, 0.08, 'triangle', 0.03, 0.02); },
  web: () => { tone(2400, 700, 0.09, 'triangle', 0.05); tone(1200, 400, 0.06, 'square', 0.02, 0.01); },
  catch: () => { tone(520, 1040, 0.12, 'triangle', 0.07); tone(1040, 1560, 0.12, 'triangle', 0.06, 0.1); },
  hurt: () => tone(440, 110, 0.4, 'sawtooth', 0.07),
  goo: () => tone(220, 110, 0.18, 'sawtooth', 0.04),
  splat: () => tone(300, 120, 0.1, 'triangle', 0.06),
  ping: () => { tone(1800, 2400, 0.08, 'triangle', 0.05); tone(2400, 1800, 0.1, 'triangle', 0.04, 0.06); },
  empty: () => tone(180, 140, 0.08, 'square', 0.04),
  rescue: () => tone(300, 1000, 0.35, 'triangle', 0.07),
  spring: () => tone(220, 1100, 0.3, 'triangle', 0.09),
  check: () => { tone(660, 660, 0.1, 'square', 0.05); tone(990, 990, 0.15, 'square', 0.05, 0.1); },
  boss: () => { tone(160, 60, 0.35, 'sawtooth', 0.1); tone(700, 300, 0.2, 'square', 0.05, 0.05); },
  boom: () => tone(120, 40, 0.3, 'sawtooth', 0.08),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, 0.18, 'square', 0.055, i * 0.13)),
  life: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.1, 'triangle', 0.07, i * 0.07)),
  over: () => [392, 330, 262].forEach((f, i) => tone(f, f * 0.97, 0.25, 'triangle', 0.08, i * 0.22)),
};

// ---------- Input ----------
const keys = { left: false, right: false, jump: false, web: false };
const touch = { left: false, right: false, jump: false, web: false };
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
  KeyX: 'web', KeyF: 'web', KeyJ: 'web', KeyK: 'web', Enter: 'web', NumpadEnter: 'web' };
const held = k => keys[k] || touch[k];
function jumpEdge() { if (S.p) pressJump(); }
function webEdge() { if (S.p) S.p.wantWeb = 0.15; }

addEventListener('keydown', e => {
  audio();
  if (S.mode === 'menu') {
    const cards = [...document.querySelectorAll('.card')];
    const i = cards.indexOf(document.activeElement);
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      e.preventDefault();
      const d = e.code === 'ArrowRight' ? 1 : -1;
      cards[(Math.max(0, i) + d + cards.length) % cards.length].focus();
    } else if (/^Digit[12]$/.test(e.code)) startGame(+e.code.slice(5) - 1);
    return;
  }
  const k = KEYMAP[e.code];
  if (S.mode === 'play') {
    if (k) {
      e.preventDefault();
      if (k === 'jump' && !keys.jump) jumpEdge();
      if (k === 'web' && !keys.web) webEdge();
      keys[k] = true;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') pause();
  } else if (S.mode === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) resume();
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
addEventListener('blur', () => { keys.left = keys.right = keys.jump = keys.web = false; });

// Touch pad: left/right decided by the finger's position, so sliding between arrows works.
const padLR = $('padLR'), padJump = $('padJump'), padWeb = $('padWeb');
const lrPointers = new Map();
function lrUpdate() {
  let l = false, r = false;
  for (const d of lrPointers.values()) { if (d < 0) l = true; else r = true; }
  touch.left = l; touch.right = r;
  padLR.children[0].classList.toggle('on', l);
  padLR.children[1].classList.toggle('on', r);
}
function lrDir(e) {
  const b = padLR.getBoundingClientRect();
  // when rotated, the pad's left→right runs down the physical screen
  return rotated ? (e.clientY < b.top + b.height / 2 ? -1 : 1) : (e.clientX < b.left + b.width / 2 ? -1 : 1);
}
padLR.addEventListener('pointerdown', e => { e.preventDefault(); audio(); padLR.setPointerCapture(e.pointerId); lrPointers.set(e.pointerId, lrDir(e)); lrUpdate(); });
padLR.addEventListener('pointermove', e => { if (lrPointers.has(e.pointerId)) { lrPointers.set(e.pointerId, lrDir(e)); lrUpdate(); } });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) padLR.addEventListener(ev, e => { lrPointers.delete(e.pointerId); lrUpdate(); });

// A round button that is "held" while any finger is on it.
function holdButton(el, key, onPress) {
  const ptrs = new Set();
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); audio(); el.setPointerCapture(e.pointerId);
    if (!ptrs.size) onPress();
    ptrs.add(e.pointerId); touch[key] = true; el.classList.add('on');
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, e => {
    ptrs.delete(e.pointerId); touch[key] = ptrs.size > 0; el.classList.toggle('on', touch[key]);
  });
  return ptrs;
}
const jumpPointers = holdButton(padJump, 'jump', jumpEdge);
const webPointers = holdButton(padWeb, 'web', webEdge);
// mouse players can also click into the game to shoot a web
cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && S.mode === 'play') { audio(); webEdge(); } });
addEventListener('touchstart', () => { if (!isTouch) { isTouch = true; document.body.classList.add('touch'); resize(); } }, { passive: true });
document.addEventListener('contextmenu', e => e.preventDefault());

// ---------- Helpers ----------
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rand = (a, b) => a + Math.random() * (b - a);
const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
function ell(c, x, y, rx, ry, fill, lw = 3) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
}
function ellR(c, x, y, rx, ry, rot, fill, lw = 3) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
}
function poly(c, pts, fill, lw = 3) {
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
}
function line(c, x1, y1, x2, y2, lw = 3, col = INK) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineWidth = lw; c.strokeStyle = col; c.stroke(); }
function limb(c, x1, y1, x2, y2, col, w) { line(c, x1, y1, x2, y2, w + 3.5); line(c, x1, y1, x2, y2, w, col); }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function starPath(c, x, y, R, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, rr = i % 2 ? r : R; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath();
}
function heartPath(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + 6 * s);
  c.bezierCurveTo(x - 14 * s, y - 4 * s, x - 8 * s, y - 15 * s, x, y - 8 * s);
  c.bezierCurveTo(x + 8 * s, y - 15 * s, x + 14 * s, y - 4 * s, x, y + 6 * s);
  c.closePath();
}
// spider-web pattern clipped to the current path: spokes from (cx, cy) plus rings
function webLines(c, cx, cy, R, col, lw, n = 8) {
  c.strokeStyle = col; c.lineWidth = lw;
  c.beginPath();
  for (let i = 0; i < n; i++) { const a = i * TAU / n; c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); }
  for (const rr of [R * 0.3, R * 0.6, R * 0.9]) {
    for (let i = 0; i <= n; i++) { const a = i * TAU / n; const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; if (i) c.lineTo(px, py); else c.moveTo(px, py); }
  }
  c.stroke();
}
function webBurst(c, x, y, r, a = 1) {
  c.save(); c.globalAlpha *= a;
  c.lineCap = 'round';
  webLines(c, x, y, r, INK, 3.5, 6);
  webLines(c, x, y, r, '#fff', 1.8, 6);
  c.restore();
}
function cocoon(c, cx, cy, rx, ry) {
  ell(c, cx, cy, rx, ry, 'rgba(250,250,255,.94)', 2.5);
  c.save(); c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.clip();
  c.strokeStyle = '#a9b0cc'; c.lineWidth = 1.8; c.beginPath();
  for (let i = -4; i <= 4; i++) {
    c.moveTo(cx + i * rx * 0.45 - rx, cy - ry); c.lineTo(cx + i * rx * 0.45 + rx, cy + ry);
    c.moveTo(cx + i * rx * 0.45 + rx, cy - ry); c.lineTo(cx + i * rx * 0.45 - rx, cy + ry);
  }
  c.stroke(); c.restore();
}

// ---------- Drawing: heroes ----------
// (x, y) = feet. o: { face, t, mode: stand|run|jump|zip|hurt, ph, shoot }
function drawHero(c, h, x, y, o) {
  c.save(); c.translate(x, y); c.scale(o.face, 1);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const ph = o.ph || 0, mode = o.mode;
  const run = mode === 'run', air = mode === 'jump' || mode === 'zip' || mode === 'hurt';
  const bob = mode === 'stand' ? Math.sin(o.t * 3) * 1 : run ? -Math.abs(Math.sin(ph)) * 3 : 0;
  c.translate(0, bob);

  // legs
  let f1 = 0, f2 = 0, l1 = 0, l2 = 0;
  if (run) { f1 = Math.sin(ph) * 12; f2 = -f1; l1 = -Math.max(0, Math.cos(ph)) * 7; l2 = -Math.max(0, -Math.cos(ph)) * 7; }
  if (mode === 'jump') { f1 = 10; l1 = -9; f2 = -8; l2 = -2; }
  if (mode === 'zip') { f1 = 3; l1 = -4; f2 = -7; l2 = 2; }
  if (mode === 'hurt') { f1 = -8; l1 = -4; f2 = 6; l2 = -6; }
  const leg = (fx, ly, back) => {
    const hx = back ? -3 : 3, kx = (hx + fx) / 2 + 3, ky = -10 + ly * 0.5;
    limb(c, hx, -18, kx, ky, h.legs, 6); limb(c, kx, ky, fx, -3 + ly, h.legs, 6);
    ell(c, fx + 3, -3 + ly, 6.5, 4, h.boot, 2.5);
  };
  leg(f2, l2, true);

  // back arm
  const sw = run ? Math.sin(ph) * 9 : 0;
  let ab = [-8 - sw, -22], af = [9 + sw, -22];
  if (mode === 'jump') { ab = [-15, -44]; af = [16, -46]; }
  if (mode === 'zip') { ab = [-16, -30]; af = [13, -71]; }
  if (mode === 'hurt') { ab = [-16, -46]; af = [14, -48]; }
  if (o.shoot) af = [24, -39];
  limb(c, -3, -36, ab[0], ab[1], h.suit, 5);
  ell(c, ab[0], ab[1], 4, 4, h.suit, 2.5);

  // torso
  c.save();
  c.beginPath(); c.ellipse(0, -28, 11, 12.5, 0, 0, TAU); c.fillStyle = h.suit; c.fill(); c.clip();
  c.fillStyle = h.legs; c.fillRect(-12, -21, 24, 12);
  webLines(c, 2, -30, 16, h.web, 1, 6);
  c.restore();
  ell(c, 0, -28, 11, 12.5, null);
  // spider emblem
  c.strokeStyle = h.emblem; c.lineWidth = 1.5; c.beginPath();
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { c.moveTo(3, -30); c.lineTo(3 + s * 5, -34 + i * 2.6); }
  c.stroke();
  ell(c, 3, -30, 2, 3, h.emblem, 0);
  leg(f1, l1, false);
  const frontArm = () => {
    limb(c, 3, -36, af[0], af[1], h.suit, 5);
    ell(c, af[0], af[1], 4, 4, h.suit, 2.5);
  };
  if (mode === 'zip') frontArm();          // raised arm goes behind the head

  // hood (Pavoučice) behind the head
  if (h.hood) { ell(c, -2, -49, 16, 16.5, h.hood); poly(c, [-14, -46, -22, -32, -8, -38], h.hood, 2.5); }
  // head
  c.save();
  c.beginPath(); c.ellipse(2, -50, 13.5, 14, 0, 0, TAU); c.fillStyle = h.suit; c.fill(); c.clip();
  webLines(c, 7, -48, 20, h.web, 1.1, 8);
  c.restore();
  ell(c, 2, -50, 13.5, 14, null);
  if (mode === 'hurt') {
    for (const ex of [-1, 9]) { line(c, ex - 3, -56, ex + 3, -49, 2.5); line(c, ex + 3, -56, ex - 3, -49, 2.5); }
  } else {
    ellR(c, -1, -52, 3.6, 6.5, 0.45, '#fff', 2.6);
    ellR(c, 9, -52, 4.6, 7.2, -0.45, '#fff', 2.6);
  }

  if (mode !== 'zip') frontArm();
  if (o.shoot) { line(c, af[0] + 2, af[1] - 3, af[0] + 6, af[1] - 7, 2); }
  c.restore();
}

// ---------- Drawing: villains ----------
// Feet at (0,0), facing right. o: shirt, stripe, pants, skin, hat, hatCol, mask, ph, armF, armB
function person(c, o) {
  const ph = o.ph;
  let f1 = 0, f2 = 0, l1 = 0, l2 = 0;
  if (ph != null) { f1 = Math.sin(ph) * 9; f2 = -f1; l1 = -Math.max(0, Math.cos(ph)) * 5; l2 = -Math.max(0, -Math.cos(ph)) * 5; }
  const leg = (fx, ly, hx) => { limb(c, hx, -17, fx, -3 + ly, o.pants, 5.5); ell(c, fx + 3, -3 + ly, 6.5, 4, '#2c2c38', 2.5); };
  leg(f2, l2, -3);
  const ab = o.armB || [-10, -20];
  limb(c, -4, -34, ab[0], ab[1], o.shirt, 5); ell(c, ab[0], ab[1], 4, 4, o.skin, 2.5);
  // torso
  c.save();
  c.beginPath(); c.ellipse(0, -26, 12, 13, 0, 0, TAU); c.fillStyle = o.shirt; c.fill(); c.clip();
  if (o.stripe) { c.fillStyle = o.stripe; for (let yy = -38; yy < -12; yy += 7) c.fillRect(-14, yy, 28, 3.5); }
  c.restore();
  ell(c, 0, -26, 12, 13, null);
  leg(f1, l1, 3);
  // head
  ell(c, 2, -45, 11, 11, o.skin);
  if (o.mask) {
    rrect(c, -9, -49, 23, 7, 3); c.fillStyle = o.mask; c.fill();
    ell(c, 9, -45.5, 2.6, 2.4, '#fff', 0); ell(c, 9.6, -45.5, 1.3, 1.3, INK, 0);
  } else {
    ell(c, 8, -46, 3, 3.4, '#fff', 2); ell(c, 9, -46, 1.4, 1.6, INK, 0);
  }
  line(c, 6, -51, 12, -49.5, 2.2);                     // angry brow
  line(c, 7, -39, 12, -40, 2.2);                       // grumpy mouth
  if (o.hat === 'beanie') {
    c.beginPath(); c.arc(2, -48, 11.5, PI, TAU); c.closePath(); c.fillStyle = o.hatCol; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    rrect(c, -10, -51, 24, 5, 2); c.fill(); c.stroke();
    ell(c, 2, -61, 3.5, 3.5, o.hatCol, 2);
  } else if (o.hat === 'helmet') {
    c.beginPath(); c.arc(2, -47, 13, PI * 1.05, PI * 2.05); c.closePath(); c.fillStyle = o.hatCol; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    rrect(c, 3, -50, 12, 6, 3); c.fillStyle = '#8fe3ff'; c.fill(); c.stroke();
  } else if (o.hat === 'cap') {
    c.beginPath(); c.arc(2, -48, 11.5, PI, TAU); c.closePath(); c.fillStyle = o.hatCol; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    rrect(c, 2, -51, 18, 4, 2); c.fill(); c.stroke();
  }
  const af = o.armF || [10, -20];
  limb(c, 4, -34, af[0], af[1], o.shirt, 5); ell(c, af[0], af[1], 4, 4, o.skin, 2.5);
}

function drawItem(c, type) {
  if (type === 'zlodej') {                 // sack of stolen loot
    ell(c, 0, 0, 13, 12, '#c79a5b');
    poly(c, [-5, -11, 0, -17, 5, -11], '#c79a5b', 2.5);
    c.save(); starPath(c, 0, 1, 6, 2.8); c.fillStyle = '#ffd21f'; c.fill(); c.restore();
  } else if (type === 'strelec') {         // goo blaster
    rrect(c, -14, -6, 22, 12, 5); c.fillStyle = '#5fcf4a'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    rrect(c, 6, -3, 10, 6, 2); c.fillStyle = '#9aa3b5'; c.fill(); c.stroke();
    rrect(c, -10, 4, 6, 9, 2); c.fillStyle = '#3a3a48'; c.fill(); c.stroke();
    ell(c, -6, -9, 5, 4, '#aaff7a', 2);
  } else if (type === 'skokan') {          // pogo stick
    line(c, 0, -22, 0, 22, 4); line(c, 0, -22, 0, 22, 2, '#c8c8d8');
    line(c, -10, -18, 10, -18, 4);
    line(c, -8, 8, 8, 8, 4); line(c, -8, 8, 8, 8, 2, '#ff9a2a');
  } else {                                 // drone propeller
    line(c, -16, 0, 16, 0, 4); line(c, -16, 0, 16, 0, 2, '#c8c8d8');
    ell(c, 0, 0, 4, 4, '#ff4d4d', 2);
  }
}

const ENEMY_SIZE = { zlodej: { w: 34, h: 54 }, strelec: { w: 34, h: 54 }, skokan: { w: 32, h: 78 }, dron: { w: 46, h: 30 } };
function enemyBox(e) {
  const s = ENEMY_SIZE[e.type];
  const h = e.caught && e.type === 'skokan' ? 54 : s.h;
  return { l: e.x - s.w / 2, r: e.x + s.w / 2, t: e.y - h, b: e.y };
}

function drawEnemy(c, e, t) {
  c.save(); c.translate(e.x, e.y); c.scale(e.face, 1);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const caught = e.caught;
  const walk = caught ? null : e.x * 0.09 * e.face;
  if (e.type === 'zlodej') {
    if (!caught) {                          // sack over the shoulder, behind the body
      c.save(); c.translate(-14, -40); c.rotate(-0.3); drawItem(c, 'zlodej'); c.restore();
    }
    person(c, { shirt: '#f4f4f4', stripe: INK, pants: '#3a3a48', skin: '#ffd9b0', hat: 'beanie', hatCol: '#3a3a48', mask: INK, ph: walk,
      armB: caught ? null : [-12, -44], armF: caught ? null : [10, -20] });
  } else if (e.type === 'strelec') {
    const aim = !caught && e.fire < 0.5;
    person(c, { shirt: '#4a7a3a', stripe: null, pants: '#2f3b2a', skin: '#f2c9a0', hat: 'helmet', hatCol: '#6aa84f', mask: null, ph: null,
      armB: caught ? null : [12, aim ? -36 : -26], armF: caught ? null : [18, aim ? -38 : -28] });
    if (!caught) { c.save(); c.translate(22, aim ? -40 : -30); c.rotate(aim ? -0.1 : 0.15); drawItem(c, 'strelec'); c.restore(); }
  } else if (e.type === 'skokan') {
    let lift = 0;
    if (!caught) {
      const sq = e.squash || 0;
      lift = -22 + sq * 6;
      line(c, 0, 0, 0, lift - 4, 5); line(c, 0, 0, 0, lift - 4, 2.5, '#c8c8d8');
      line(c, -10, lift + 2, 10, lift + 2, 5); line(c, -10, lift + 2, 10, lift + 2, 2.5, '#ff9a2a');
      ell(c, 0, -1, 4, 3, '#3a3a48', 2);
    }
    c.save(); c.translate(0, lift);
    person(c, { shirt: '#8e44c9', stripe: '#ffd21f', pants: '#4b2a6e', skin: '#ffd9b0', hat: 'cap', hatCol: '#ffd21f', mask: '#8e44c9', ph: null,
      armB: caught ? null : [-6, -28], armF: caught ? null : [6, -28] });
    c.restore();
  } else if (e.type === 'dron') {
    if (!caught) {
      for (const s of [-1, 1]) {
        line(c, s * 10, -24, s * 18, -32, 3);
        c.save(); c.translate(s * 18, -33); c.scale(Math.cos(t * 30 + s), 1); line(c, -12, 0, 12, 0, 4, '#9aa3b5'); c.restore();
      }
    }
    ell(c, 0, -15, 22, 14, '#5b6270');
    rrect(c, -16, -10, 32, 7, 3); c.fillStyle = '#3a3f4a'; c.fill();
    ell(c, 9, -17, 7, 7, '#2c2c38', 2.5);
    ell(c, 10, -17, 3.5, 3.5, caught ? '#888' : (Math.floor(t * 4) % 2 ? '#ff4d4d' : '#ff9a9a'), 0);
  }
  if (!caught && e.wraps) {                  // tangled by earlier hits
    c.lineCap = 'round';
    const top = e.type === 'dron' ? -26 : -44, bot = e.type === 'dron' ? -4 : -8, lift = e.type === 'skokan' ? -22 : 0;
    for (let i = 0; i < e.wraps * 2; i++) {
      const y1 = lift + top + (i * 13) % (bot - top), y2 = y1 + 10;
      line(c, -15, y1, 15, y2, 4); line(c, -15, y1, 15, y2, 2, '#fff');
    }
  }
  if (caught) {
    if (e.type === 'dron') cocoon(c, 0, -15, 26, 17);
    else cocoon(c, 1, -21, 16, 19);
    // dizzy stars
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + i * TAU / 3, sx = 2 + Math.cos(a) * 12, sy = (e.type === 'dron' ? -36 : -64) + Math.sin(a) * 4;
      starPath(c, sx, sy, 4.5, 2); c.fillStyle = '#ffd21f'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = INK; c.stroke();
    }
  }
  c.restore();
}

// ---------- Drawing: boss in his flying machine ----------
function drawBoss(c, b, t, lookX, cfg) {
  c.save(); c.translate(b.x + (b.dx || 0), b.y);
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (b.inv > 0 && b.state !== 'caught' && Math.floor(t * 16) % 2) c.globalAlpha = 0.45;
  const caught = b.state === 'caught';
  const hurt = b.inv > 0 || caught;
  // rotor arms
  for (const s of [-1, 1]) {
    line(c, s * 46, -2, s * 60, -46, 6); line(c, s * 46, -2, s * 60, -46, 3, '#c8c8d8');
    c.save(); c.translate(s * 60, -50); c.scale(caught ? 0.8 : Math.cos(t * 28 + s), 1);
    ell(c, 0, 0, 26, 5, '#9aa3b5', 2.5); c.restore();
    ell(c, s * 60, -48, 5, 5, '#ffd21f', 2.5);
  }
  // villain
  const look = clamp((lookX - b.x) / 200, -1, 1) * 2.5;
  ell(c, 0, -20, 30, 26, cfg.coat);
  line(c, 0, -44, 0, -6, 2.5, 'rgba(0,0,0,.35)');
  for (const s of [-1, 1]) { line(c, s * 25, -26, s * 40, -8, 7); line(c, s * 25, -26, s * 40, -8, 4, cfg.coat); ell(c, s * 40, -6, 6, 6, '#fff', 2.5); }
  ell(c, 0, -58, 23, 23, cfg.skin);
  for (const s of [-1, 1]) {
    if (cfg.hat === 'goggles') ell(c, s * 10, -62, 10, 9, '#b7ff7a', 3.5);
    else ell(c, s * 9, -62, 6, 7, '#fff', 2.5);
    if (hurt) { line(c, s * 9 - 4, -66, s * 9 + 4, -58, 2.5); line(c, s * 9 + 4, -66, s * 9 - 4, -58, 2.5); }
    else ell(c, s * 9 + look, -61, 2.8, 3.2, INK, 0);
  }
  if (cfg.hat === 'top') {                      // top hat + monocle
    ell(c, 9, -62, 9, 9, null, 2.5);
    rrect(c, -26, -82, 52, 7, 3); c.fillStyle = '#2c2c38'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    rrect(c, -16, -116, 32, 37, 4); c.fill(); c.stroke();
    c.fillStyle = cfg.coat; c.fillRect(-16, -88, 32, 7);
  } else if (cfg.hat === 'cap') {               // captain's cap + beard
    c.beginPath(); c.arc(0, -46, 20, 0.1, PI - 0.1); c.fillStyle = '#5a3a1c'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    rrect(c, -24, -84, 48, 12, 6); c.fillStyle = '#fff'; c.fill(); c.stroke();
    rrect(c, -26, -76, 52, 6, 3); c.fillStyle = '#2c2c38'; c.fill(); c.stroke();
    ell(c, 0, -80, 5, 4, '#ffd21f', 2);
  } else {                                      // bald with goggles strap + messy hair tufts
    line(c, -22, -62, 22, -62, 3);
    for (const s of [-1, 1]) { poly(c, [s * 16, -72, s * 30, -80, s * 24, -66], '#f4f4f4', 2.5); }
  }
  // mustache
  if (cfg.hat !== 'cap') {
    c.beginPath(); c.moveTo(0, -50);
    c.bezierCurveTo(-6, -56, -16, -54, -20, -46); c.bezierCurveTo(-12, -50, -6, -48, 0, -48);
    c.bezierCurveTo(6, -48, 12, -50, 20, -46); c.bezierCurveTo(16, -54, 6, -56, 0, -50);
    c.fillStyle = '#2c2c38'; c.fill();
  }
  c.beginPath(); c.arc(0, -42, 5, hurt ? 3.6 : 0.4, hurt ? 5.8 : 2.7); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
  // machine tub in front
  c.beginPath(); c.arc(0, 0, 50, 0, PI); c.closePath(); c.fillStyle = cfg.pod; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
  rrect(c, -56, -7, 112, 13, 6); c.fillStyle = '#e8eef5'; c.fill(); c.stroke();
  for (let i = -2; i <= 2; i++) ell(c, i * 18, 22, 4, 4, caught ? '#888' : (Math.floor(t * 4) + i) % 3 === 0 ? '#ff4d4d' : '#ffe14d', 2);
  if (b.shield) {                                // hard mode bubble shield
    c.globalAlpha = 0.3 + Math.sin(t * 6) * 0.08;
    ell(c, 0, -30, 84, 88, '#9fe6ff', 0);
    c.globalAlpha = 0.85;
    c.beginPath(); c.ellipse(0, -30, 84, 88, 0, 0, TAU); c.lineWidth = 4; c.strokeStyle = '#e8fbff'; c.stroke();
    c.beginPath(); c.arc(-30, -78, 22, PI * 1.1, PI * 1.5); c.lineWidth = 6; c.strokeStyle = '#fff'; c.stroke();
    c.globalAlpha = 1;
  }
  if (caught) {
    cocoon(c, 0, -4, 60, 46);
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + i * TAU / 3;
      starPath(c, Math.cos(a) * 18, -90 + Math.sin(a) * 5, 6, 2.6); c.fillStyle = '#ffd21f'; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
    }
  }
  c.restore();
}

// ---------- Level ----------
function buildLevel(n) {
  const r = mulberry32(11 + n * 977);
  const pick = a => a[Math.floor(r() * a.length)];
  const th = THEMES[n];
  const L = { n, theme: th, boss: BOSSES[n], solids: [], plats: [], enemies: [], springs: [], checks: [], deco: [], hearts: [] };
  const roof = (x, w, y) => {
    const s = { x, y, w, h: 3000, col: pick(th.bld), seed: Math.floor(r() * 1e5) };
    L.solids.push(s);
    for (let i = 0, k = Math.floor(w / 240); i < k; i++) {
      L.deco.push({ x: x + 50 + (w - 100) * ((i + 0.2 + r() * 0.6) / k), y, type: pick(['tower', 'ac', 'antenna', 'chimney', 'dish', 'hut', 'ac']), v: r() });
    }
    return s;
  };
  let lastHeart = 0;                       // keep extra lives spread out: about one per 1800 px
  const heart = (x, y) => { if (x - lastHeart < 1300) return; lastHeart = x; L.hearts.push({ x, y, taken: false, ph: r() * 6 }); };
  const enemy = (type, x, gy, x0, x1) => {
    const e = { type, x, y: gy, gy, x0, x1, vx: 0, vy: 0, t: r() * 6, face: -1, squash: 0, caught: false, gone: false, ct: 0, fire: 1.2,
      hp: hard ? ENEMY_HP[type] : 1, wraps: 0, slowT: 0 };
    if (type === 'zlodej') e.vx = -(65 + n * 15);
    if (type === 'dron') { e.vx = -(70 + n * 15); e.baseY = gy - 110 - r() * 40; e.y = e.baseY; }
    if (type === 'skokan') { e.vx = -(55 + n * 12); e.hopT = r(); }
    L.enemies.push(e);
  };
  L.solids.push({ x: -400, y: -3000, w: 200, h: 6000, wall: true });
  roof(-200, 1000, GROUND);
  const pool = [
    ['zlodej', 'zlodej', 'strelec', 'dron', 'zlodej'],
    ['zlodej', 'strelec', 'dron', 'skokan', 'zlodej'],
    ['zlodej', 'strelec', 'dron', 'skokan', 'strelec', 'dron'],
  ][n];
  const len = 6000 + n * 1400;
  const cps = [len * 0.36, len * 0.7];
  let x = 800, h = GROUND, last = '';
  while (x < len) {
    const gap = r() < 0.72 ? Math.round(70 + r() * (55 + n * 30)) : 0;
    const prevH = h;
    const opts = (gap ? [h - 55, h, h + 60, h + 110] : [h - 60, h + 60]).filter(v => v >= GROUND - 160 && v <= GROUND);
    h = opts.length ? pick(opts) : GROUND;
    // now and then a heart floats above a gap: you have to jump for it
    if (gap && x - lastHeart > 1800) heart(x + gap / 2, Math.min(prevH, h) - 120);
    x += gap;
    const w = 420 + Math.floor(r() * 380);
    roof(x, w, h);
    if (cps.length && x > cps[0]) { cps.shift(); L.checks.push({ x: x + 70, y: h, on: false }); }
    let kind = pick(['enemy', 'enemy', 'plat', 'spring', 'open', 'enemy']);
    if (kind === last && kind !== 'enemy') kind = 'enemy';
    last = kind;
    const a = x + 140, b = x + w - 60;
    if (kind === 'enemy') {
      const cnt = 1 + (r() < 0.2 + n * 0.2 ? 1 : 0);
      for (let i = 0; i < cnt; i++) enemy(pick(pool), a + (b - a) * (0.35 + i * 0.45), h, x + 30, x + w - 30);
    } else if (kind === 'plat') {
      const px = x + w * 0.2;
      L.plats.push({ x: px, y: h - 125, w: 170 });
      if (r() < 0.65) {
        L.plats.push({ x: px + 180, y: h - 240, w: 160 });
        if (r() < 0.5) heart(px + 260, h - 290);
      }
      if (r() < 0.4 + n * 0.25) enemy(pick(pool), x + w * 0.8, h, x + w * 0.5, x + w - 30);
    } else if (kind === 'spring') {
      const sx = x + w * 0.3;
      L.springs.push({ x: sx, y: h, t: 0 });
      L.plats.push({ x: sx + 70, y: h - 320, w: 200 });
      if (r() < 0.5) heart(sx + 170, h - 370);
      if (r() < 0.5) enemy(pick(pool), x + w * 0.75, h, x + w * 0.55, x + w - 30);
    } else {
      if (n > 0) enemy(pick(pool), x + w * 0.85, h, x + w * 0.6, x + w - 30);
    }
    x += w;
  }
  // a last small gap, then the long roof with the boss arena
  x += 100;
  roof(x, 2400, GROUND);
  L.arenaX0 = x + 500; L.arenaX1 = L.arenaX0 + 1100; L.end = x + 2400;
  L.checks.push({ x: x + 60, y: GROUND, on: false });
  L.solids.push({ x: L.end, y: -3000, w: 300, h: 6000, wall: true });
  // no rooftop clutter inside the arena
  L.deco = L.deco.filter(d => d.x < L.arenaX0 - 60 || d.x > L.arenaX1 + 60);
  return L;
}
function groundTopAt(L, x) {
  for (const s of L.solids) if (!s.wall && x >= s.x && x < s.x + s.w) return s.y;
  return null;
}
function solidAt(L, x) {
  for (const s of L.solids) if (!s.wall && x >= s.x && x < s.x + s.w) return s;
  return null;
}

// ---------- State ----------
const S = { mode: 'menu', hero: HEROES[0], heroIdx: 0, level: 0, lv: null, p: null, camX: 0, camY: 0, caught: 0, total: 0,
  hearts: 3, parts: [], bombs: [], webs: [], goos: [], boss: null, locked: false, cp: null, t: 0, overT: 0 };

function newPlayer(x, y) {
  return { x, y, prevY: y, vx: 0, vy: 0, w: 28, h: 52, face: 1, onGround: true, coyote: 0, buffer: 0, jumping: false, spring: false,
    zipUsed: false, zipT: 0, zipA: null, cool: 0, wantWeb: 0, shootT: 0, rescueT: 0, safe: { x, y }, ammo: S.hero.hard.ammo,
    inv: 0, hurtT: 0, t: 0, ph: 0, dead: false };
}
function newBoss(n) { const hp = (hard ? 6 : 5) + n * 2; return { x: 0, y: -400, hp, max: hp, state: 'wait', t: 0, inv: 0, dir: -1, drops: 0, done: false, dx: 0 }; }

function startGame(i) {
  audio();
  tryLandscape();
  S.heroIdx = i; S.hero = HEROES[i];
  S.hearts = 3; S.total = 0;
  startLevel(0);
}
function startLevel(n) {
  S.level = n; S.lv = buildLevel(n);
  S.caught = 0; S.hearts = Math.max(S.hearts, 3);
  S.cp = { x: 80, y: GROUND }; S.locked = false; S.boss = newBoss(n);
  S.bombs = []; S.parts = []; S.webs = []; S.goos = [];
  spawnPlayer();
  setMode('play');
  banner(`${n + 1}. ${S.lv.theme.name}`);
  $('levelName').textContent = `${n + 1}. ${S.lv.theme.name}`;
}
function spawnPlayer() {
  S.p = newPlayer(S.cp.x, S.cp.y); S.p.inv = 1.5;
  keys.left = keys.right = keys.jump = keys.web = false;
  updateCam(0, true); updateHud();
}
function retry() {
  S.hearts = 3;
  if (!S.boss.done) { S.boss = newBoss(S.level); S.locked = false; S.bombs = []; }
  S.webs = []; S.goos = [];
  spawnPlayer(); setMode('play');
}

function setMode(m) {
  S.mode = m;
  document.body.classList.toggle('playing', m === 'play');
  $('hud').classList.toggle('hidden', m === 'menu');
  const ov = { menu: 'menu', pause: 'pause', over: 'end', clear: 'end', win: 'end' }[m] || null;
  for (const o of document.querySelectorAll('.overlay')) o.classList.toggle('hidden', o.id !== ov);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (ov) { const f = $(ov).querySelector('[data-focus]'); if (f && !isTouch) f.focus({ preventScroll: true }); }
  if (m !== 'play') {
    touch.left = touch.right = touch.jump = touch.web = false;
    lrPointers.clear(); jumpPointers.clear(); webPointers.clear(); lrUpdate();
    padJump.classList.remove('on'); padWeb.classList.remove('on');
  }
}
function pause() { if (S.mode === 'play') setMode('pause'); }
function resume() { if (S.mode === 'pause') { keys.left = keys.right = keys.jump = keys.web = false; setMode('play'); } }

function banner(txt) {
  const b = $('banner'); b.textContent = txt;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function updateHud() {
  $('hearts').textContent = '❤️'.repeat(Math.max(0, S.hearts)) || '–';
  updateAmmo(true);
}
// web tank (hard mode only): one dot per shot
let ammoShown = -1;
function updateAmmo(force) {
  $('webPill').classList.toggle('hidden', !hard);
  if (!hard || !S.p) return;
  const n = Math.floor(S.p.ammo + 1e-6), max = S.hero.hard.ammo;
  if (n === ammoShown && !force) return;
  ammoShown = n;
  $('webDots').innerHTML = '<i class="on"></i>'.repeat(n) + '<i></i>'.repeat(max - n);
}

function showEnd(kind) {
  const pic = $('endPic').getContext('2d');
  pic.setTransform(1, 0, 0, 1, 0, 0); pic.clearRect(0, 0, 220, 130);
  if (kind === 'over') {
    $('endTitle').textContent = 'Au, au!';
    $('endText').textContent = 'Nevadí, zkus to znovu!';
    $('endPrimary').textContent = '↻ Zkusit znovu';
    pic.setTransform(1.6, 0, 0, 1.6, 0, 0); drawHero(pic, S.hero, 68, 76, { face: 1, t: 0, mode: 'hurt' });
    setMode('over');
  } else {
    S.total += S.caught;
    const last = S.level >= THEMES.length - 1;
    $('endTitle').textContent = last ? 'Hurá! Město je v bezpečí!' : 'Hurá!';
    $('endText').textContent = last ? `Město je v bezpečí! Chycení padouši: ${S.total}` : `${S.lv.boss.name} je chycený! Chycení padouši: ${S.caught}`;
    $('endPrimary').textContent = last ? '↻ Hrát znovu' : 'Další úroveň ▶';
    pic.setTransform(1.6, 0, 0, 1.6, 0, 0);
    for (const [sx, sy] of [[24, 30], [114, 30]]) { heartPath(pic, sx, sy + 4, 1.4); pic.fillStyle = '#ff4d6d'; pic.fill(); pic.lineWidth = 2.5; pic.strokeStyle = INK; pic.stroke(); }
    drawHero(pic, S.hero, 66, 78, { face: 1, t: 0, mode: 'zip' });
    setMode(last ? 'win' : 'clear');
  }
}
$('endPrimary').addEventListener('click', () => {
  if (S.mode === 'over') retry();
  else if (S.mode === 'win') startGame(S.heroIdx);
  else if (S.mode === 'clear') startLevel(S.level + 1);
});
$('endChoose').addEventListener('click', toMenu);
$('btnChoose').addEventListener('click', toMenu);
$('btnPause').addEventListener('click', () => { audio(); pause(); });
$('btnResume').addEventListener('click', resume);
$('btnSound').addEventListener('click', () => { muted = !muted; $('btnSound').textContent = muted ? '🔇 Zvuk vypnutý' : '🔊 Zvuk zapnutý'; });
document.querySelectorAll('.card').forEach(b => b.addEventListener('click', () => startGame(+b.dataset.hero)));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function toMenu() {
  S.lv = buildLevel(0); S.p = null; S.camX = 0; S.camY = GROUND + 90 - viewH;
  S.parts = []; S.bombs = []; S.webs = []; S.goos = [];
  setMode('menu');
}

// ---------- Update ----------
function hurt() {
  const p = S.p;
  if (p.inv > 0 || p.dead) return;
  p.inv = 2; p.hurtT = 0.45; p.vy = -480; p.vx = -p.face * 240; p.onGround = false; p.jumping = false;
  S.hearts--; sfx.hurt();
  if (S.hearts <= 0) { p.dead = true; p.vy = -700; p.vx = 0; S.overT = 1.3; sfx.over(); }
  updateHud();
}


function puff(x, y, n = 8, col = '#fff') {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(60, 200);
    S.parts.push({ k: 'puff', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5, max: 0.5, r: rand(6, 12), col });
  }
}
function sparkle(x, y) {
  for (let i = 0; i < 5; i++) {
    const a = rand(0, TAU);
    S.parts.push({ k: 'spark', x, y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.4, max: 0.4 });
  }
}

// top of the floor right under (x, y) – roofs and girders – or null
function floorBelow(x, y) {
  let best = null;
  const s = solidAt(S.lv, x);
  if (s && s.y >= y - 2) best = s.y;
  for (const pl of S.lv.plats) if (x > pl.x && x < pl.x + pl.w && pl.y >= y - 2 && (best == null || pl.y < best)) best = pl.y;
  return best;
}

// Jump button pressed: normal jump on the ground, a web-zip in the air (once per jump).
function pressJump() {
  const p = S.p;
  if (p.dead || p.hurtT > 0) { p.buffer = 0.14; return; }
  if (p.onGround || p.coyote > 0) { p.buffer = 0.14; return; }
  const fl = floorBelow(p.x, p.y);
  if (p.vy > 0 && fl != null && fl - p.y < 45) { p.buffer = 0.14; return; }   // about to land: buffer a normal jump
  if (!p.zipUsed) {
    p.zipUsed = true; p.vy = -S.hero.zip; p.jumping = true; p.spring = false;
    p.zipT = 0.4; p.zipA = { x: p.x + p.face * 80, y: p.y - 340 };
    sfx.zip();
  }
}

function targets() {
  const out = [];
  for (const e of S.lv.enemies) {
    if (e.caught || e.gone) continue;
    const b = enemyBox(e);
    out.push({ x: e.x, y: (b.t + b.b) / 2, e });
  }
  const b = S.boss;
  if (b && ['hover', 'down', 'sweep', 'up'].includes(b.state)) out.push({ x: b.x, y: b.y - 25, boss: true });
  return out;
}

function shootWeb() {
  const p = S.p, hero = S.hero, range = hard ? hero.hard.range : hero.range;
  const hx = p.x + p.face * 24, hy = p.y - 39;
  let best = null, bd = Infinity;
  if (!hard) for (const tg of targets()) {
    const dx = tg.x - hx, dy = tg.y - hy;
    if (dx * p.face < 8 || Math.abs(dx) > range) continue;
    if (Math.abs(dy) > Math.abs(dx) * 0.9 + 50) continue;
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = { dx, dy }; }
  }
  const SP = 1000;
  let vx = p.face * SP, vy = 0;
  if (best) { const L = Math.hypot(best.dx, best.dy); vx = best.dx / L * SP; vy = best.dy / L * SP; }
  S.webs.push({ x: hx, y: hy, vx, vy, life: range / SP, max: range / SP });
  p.shootT = 0.2;
  sfx.web();
}

// a web hit: tough villains (hard mode) only get tangled and slowed until the last hit
function webEnemy(e, dir) {
  e.hp--;
  if (e.hp <= 0) { catchEnemy(e, dir); return; }
  e.wraps++; e.slowT = 1.6; e.fire = Math.max(e.fire, 1.2);
  sfx.splat(); S.parts.push({ k: 'splat', x: e.x, y: e.y - 28, life: 0.4, max: 0.4 });
}
// hard mode: a bubble shield protects the boss while he flies high
const bossShielded = () => hard && S.boss && ['enter', 'hover', 'up'].includes(S.boss.state);

function catchEnemy(e, dir) {
  e.caught = true; e.ct = 0; e.vx = 0;
  if (e.type === 'skokan' && e.y < e.gy) e.vy = Math.min(e.vy, 0);
  S.parts.push({ k: 'item', item: e.type, x: e.x, y: e.y - 34, vx: dir * 170 + rand(-40, 40), vy: -460, rot: 0, vr: rand(-9, 9), life: 1.5, max: 1.5 });
  S.caught++;
  sfx.catch(); sparkle(e.x, e.y - 30);
}

function hitBoss(fromX) {
  const b = S.boss;
  if (b.inv > 0 || b.done) return false;
  b.hp--; b.inv = 0.8; sfx.boss(); puff(b.x, b.y - 20, 8, '#ffffff');
  if (b.hp <= 0) {
    b.done = true; b.state = 'caught'; b.t = 0; b.ax = b.x; b.vy = 0;
    S.locked = false; S.bombs = []; S.goos = [];
    S.caught++; for (let i = 0; i < 4; i++) sparkle(b.x + rand(-50, 50), b.y - 30 + rand(-40, 30));
    banner('Mám tě!');
  }
  return true;
}

function updPlayer(dt) {
  const p = S.p, hero = S.hero, lv = S.lv;
  const ctl = !p.dead && p.hurtT <= 0;
  const L = ctl && held('left'), R = ctl && held('right'), J = held('jump');
  p.t += dt;
  p.inv = Math.max(0, p.inv - dt); p.hurtT = Math.max(0, p.hurtT - dt); p.buffer = Math.max(0, p.buffer - dt);
  p.zipT = Math.max(0, p.zipT - dt); p.cool = Math.max(0, p.cool - dt); p.wantWeb = Math.max(0, p.wantWeb - dt);
  p.shootT = Math.max(0, p.shootT - dt); p.rescueT = Math.max(0, p.rescueT - dt);
  p.coyote = p.onGround ? 0.1 : Math.max(0, p.coyote - dt);

  const dir = (R ? 1 : 0) - (L ? 1 : 0);
  if (dir) {
    const turning = p.vx !== 0 && Math.sign(p.vx) !== dir;
    p.vx += dir * (turning ? 2600 : p.onGround ? 1150 : 900) * dt;
    p.face = dir;
  } else if (!p.dead) {
    const f = p.onGround ? 1700 : 350;
    p.vx = Math.abs(p.vx) <= f * dt ? 0 : p.vx - Math.sign(p.vx) * f * dt;
  }
  p.vx = clamp(p.vx, -hero.speed, hero.speed);

  if (ctl && p.buffer > 0 && (p.onGround || p.coyote > 0)) {
    p.vy = -hero.jump; p.onGround = false; p.coyote = 0; p.buffer = 0; p.jumping = true; p.spring = false; sfx.jump();
  }
  if (!J && p.jumping && !p.spring && p.vy < -380) p.vy = -380;   // short hop when the button is released early
  p.vy += G * dt;
  if (p.vy > 1100) p.vy = 1100;

  if (hard) {
    // one web per press, from a tank that slowly refills
    p.ammo = Math.min(hero.hard.ammo, p.ammo + hero.hard.refill * dt * (p.cool > 0 ? 0 : 1));
    if (ctl && p.wantWeb > 0 && p.cool <= 0) {
      p.wantWeb = 0;
      if (p.ammo >= 1) { p.ammo -= 1; shootWeb(); p.cool = hero.hard.cool; }
      else { sfx.empty(); $('webPill').classList.remove('blink'); void $('webPill').offsetWidth; $('webPill').classList.add('blink'); }
    }
    updateAmmo(false);
  } else if (ctl && (held('web') || p.wantWeb > 0) && p.cool <= 0) { shootWeb(); p.cool = hero.cool; p.wantWeb = 0; }

  if (p.dead) { p.x += p.vx * dt; p.y += p.vy * dt; return; }

  // horizontal move + collisions
  p.x += p.vx * dt;
  if (S.locked) p.x = clamp(p.x, lv.arenaX0 + 20, lv.arenaX1 - 20);
  for (const s of lv.solids) {
    if (p.x + p.w / 2 > s.x && p.x - p.w / 2 < s.x + s.w && p.y - p.h < s.y + s.h && p.y > s.y + 0.01) {
      if (p.x < s.x + s.w / 2) p.x = s.x - p.w / 2 - 0.01; else p.x = s.x + s.w + p.w / 2 + 0.01;
      p.vx = 0;
    }
  }
  // vertical move + collisions
  p.prevY = p.y;
  p.y += p.vy * dt;
  const wasGround = p.onGround;
  p.onGround = false;
  let on = null;
  for (const s of lv.solids) {
    if (p.x + p.w / 2 > s.x && p.x - p.w / 2 < s.x + s.w && p.y - p.h < s.y + s.h && p.y > s.y) {
      if (p.vy >= 0) { p.y = s.y; p.vy = 0; p.onGround = true; on = s; }
      else { p.y = s.y + s.h + p.h; p.vy = 0; }
    }
  }
  if (p.vy >= 0) for (const pl of lv.plats) {
    if (p.prevY <= pl.y + 0.5 && p.y >= pl.y && p.x + p.w / 2 > pl.x + 4 && p.x - p.w / 2 < pl.x + pl.w - 4) { p.y = pl.y; p.vy = 0; p.onGround = true; }
  }
  if (p.onGround) {
    if (!wasGround && p.jumping) puff(p.x, p.y, 3);
    p.jumping = false; p.spring = false; p.zipUsed = false;
  }
  // remember a safe spot on a roof (not at its very edge) for rescuing from a fall
  if (on && !on.wall && p.x - on.x > 40 && on.x + on.w - p.x > 40) p.safe = { x: p.x, y: on.y };
  // springs (trampolines)
  for (const sp of lv.springs) {
    if (p.vy > 0 && Math.abs(p.x - sp.x) < 30 && p.y >= sp.y - 20 && p.prevY <= sp.y - 10) {
      p.y = sp.y - 20; p.vy = -1380; p.jumping = true; p.spring = true; p.zipUsed = false; p.onGround = false; sp.t = 0.3; sfx.spring();
    }
  }
  // fell between houses: costs a heart, then a web pulls the hero back up
  if (p.y > GROUND + 260) {
    S.hearts--; updateHud();
    if (S.hearts <= 0) { p.dead = true; p.vx = 0; p.vy = 0; S.overT = 1; sfx.over(); return; }
    sfx.hurt();
    p.x = p.safe.x; p.y = p.safe.y; p.prevY = p.y; p.vx = 0; p.vy = 0;
    p.inv = Math.max(p.inv, 1.5); p.rescueT = 0.6; p.zipUsed = false; sfx.rescue();
  }

  p.ph += Math.abs(p.vx) * dt * 0.05;

  // extra-life hearts (left in place while all 5 hearts are full)
  const cy = p.y - p.h / 2;
  for (const hh of lv.hearts) {
    if (!hh.taken && S.hearts < 5 && Math.abs(hh.x - p.x) < 32 && Math.abs(hh.y - cy) < 44) {
      hh.taken = true; S.hearts++; banner('+1 ❤️'); sfx.life(); updateHud();
      for (let i = 0; i < 3; i++) sparkle(hh.x + rand(-14, 14), hh.y + rand(-14, 14));
    }
  }
  // checkpoints
  for (const c of lv.checks) {
    if (!c.on && p.x > c.x) { c.on = true; S.cp = { x: c.x, y: c.y }; sfx.check(); sparkle(c.x, c.y - 80); }
  }
  // boss arena
  if (!S.locked && !S.boss.done && p.x > lv.arenaX0 + 170) {
    S.locked = true; S.cp = { x: lv.arenaX0 + 120, y: GROUND };
    Object.assign(S.boss, { state: 'enter', t: 0, x: lv.arenaX1 + 200, y: GROUND - 420 });
    banner(lv.boss.name + '!');
  }
}

function updEnemies(dt) {
  const p = S.p, lv = S.lv, cx = S.camX + viewW / 2;
  for (const e of lv.enemies) {
    if (e.gone || Math.abs(e.x - cx) > viewW * 0.5 + 400) continue;
    e.t += dt;
    if (e.caught) {
      e.ct += dt;
      if (e.y < e.gy || e.vy) { e.vy += G * dt; e.y += e.vy * dt; if (e.y >= e.gy) { e.y = e.gy; e.vy = 0; puff(e.x, e.y, 3); } }
      if (e.ct > 2.4) { e.gone = true; puff(e.x, e.y - 20, 8); sparkle(e.x, e.y - 20); }
      continue;
    }
    e.slowT = Math.max(0, e.slowT - dt);
    const edt = e.slowT > 0 ? dt * 0.35 : dt;
    if (e.type === 'skokan') {
      const dt = edt;
      e.hopT -= dt;
      e.squash = Math.max(0, e.squash - dt * 4);
      if (e.y >= e.gy && e.hopT <= 0) { e.vy = -560; e.hopT = 1 + Math.random() * 0.6; e.squash = 0; }
      e.vy += G * 0.8 * dt; e.y += e.vy * dt;
      if (e.y >= e.gy) { if (e.vy > 200) e.squash = 1; e.y = e.gy; e.vy = 0; }
      if (e.y < e.gy) e.x += e.vx * dt;
    } else if (e.type === 'dron') {
      e.x += e.vx * edt;
      e.y = e.baseY + Math.sin(e.t * 2.4) * 26;
    } else if (e.type === 'strelec') {
      const dx = p.x - e.x;
      if (!p.dead && Math.abs(dx) < 560 && Math.abs(p.y - e.y) < 240) {
        e.face = dx < 0 ? -1 : 1;
        e.fire -= dt;
        if (e.fire <= 0) {
          S.goos.push({ x: e.x + e.face * 34, y: e.y - 38, vx: e.face * (230 + lv.n * 30 + (hard ? 70 : 0)), life: 3 });
          e.fire = (hard ? 1.8 : 2.4) - lv.n * 0.3; sfx.goo();
        }
      } else e.fire = Math.max(e.fire, 0.9);
    } else {
      e.x += e.vx * edt;
    }
    if (e.x < e.x0) { e.x = e.x0; e.vx = Math.abs(e.vx); }
    if (e.x > e.x1) { e.x = e.x1; e.vx = -Math.abs(e.vx); }
    if (e.vx && e.type !== 'strelec') e.face = Math.sign(e.vx);

    if (p.dead) continue;
    const b = enemyBox(e);
    const pl = p.x - p.w / 2, pr = p.x + p.w / 2, pt = p.y - p.h;
    if (pr > b.l + 4 && pl < b.r - 4 && p.y > b.t + 2 && pt < b.b - 2) {
      const stomp = p.vy > 0 && (p.prevY <= b.t + 20 || p.y < b.t + (b.b - b.t) * 0.55);
      if (stomp) {
        catchEnemy(e, p.face);
        p.vy = held('jump') ? -780 : -560; p.jumping = true; p.spring = true; p.zipUsed = false; p.onGround = false;
      } else hurt();
    }
  }
}

function updWebs(dt) {
  const lv = S.lv, b = S.boss;
  for (const w of S.webs) {
    w.life -= dt; w.x += w.vx * dt; w.y += w.vy * dt;
    if (w.life <= 0) { w.gone = true; continue; }
    for (const e of lv.enemies) {
      if (e.caught || e.gone) continue;
      const bx = enemyBox(e);
      const pad = hard ? 2 : 10;
      if (w.x > bx.l - pad && w.x < bx.r + pad && w.y > bx.t - pad && w.y < bx.b + 6) { webEnemy(e, Math.sign(w.vx) || 1); w.gone = true; break; }
    }
    if (w.gone) continue;
    if (b && ['hover', 'down', 'sweep', 'up'].includes(b.state) && Math.hypot(w.x - b.x, w.y - (b.y - 25)) < (bossShielded() ? 80 : 60)) {
      w.gone = true;
      if (bossShielded()) { sfx.ping(); sparkle(w.x, w.y); continue; }       // bounces off the bubble
      hitBoss(w.x); S.parts.push({ k: 'splat', x: w.x, y: w.y, life: 0.5, max: 0.5 }); continue;
    }
    for (const g of S.goos) if (!g.gone && Math.hypot(w.x - g.x, w.y - g.y) < 24) { g.gone = true; w.gone = true; sfx.splat(); puff(g.x, g.y, 6, '#aaff7a'); break; }
    if (w.gone) continue;
    for (const bm of S.bombs) if (!bm.gone && Math.hypot(w.x - bm.x, w.y - bm.y) < 28) { bm.gone = true; w.gone = true; sfx.catch(); S.parts.push({ k: 'splat', x: bm.x, y: bm.y, life: 0.5, max: 0.5 }); puff(bm.x, bm.y, 6); break; }
  }
  S.webs = S.webs.filter(w => !w.gone);
}

function updGoos(dt) {
  const p = S.p;
  for (const g of S.goos) {
    g.life -= dt; g.x += g.vx * dt;
    if (g.life <= 0) g.gone = true;
    if (!g.gone && !p.dead && Math.abs(g.x - p.x) < 22 && g.y > p.y - p.h - 8 && g.y < p.y + 4) { g.gone = true; puff(g.x, g.y, 6, '#aaff7a'); hurt(); }
  }
  S.goos = S.goos.filter(g => !g.gone);
}

function updBoss(dt) {
  const b = S.boss, lv = S.lv, p = S.p;
  if (b.state === 'wait') return;
  const a0 = lv.arenaX0, a1 = lv.arenaX1, HY = GROUND - 235, LY = GROUND - 58;
  b.t += dt; b.inv = Math.max(0, b.inv - dt);
  const go = (s) => { b.state = s; b.t = 0; };
  // smoke from the machine
  if (b.state !== 'caught' && Math.random() < dt * 8) S.parts.push({ k: 'puff', x: b.x + rand(-20, 20), y: b.y + 40, vx: rand(-30, 30), vy: rand(40, 90), life: 0.7, max: 0.7, r: rand(6, 11), col: 'rgba(150,140,170,.8)' });
  switch (b.state) {
    case 'enter':
      b.x += (a1 - 250 - b.x) * Math.min(1, dt * 2.2); b.y += (HY - b.y) * Math.min(1, dt * 2.2);
      if (b.t > 1.8) { go('hover'); b.drops = 0; }
      break;
    case 'hover': {
      b.x += b.dir * (140 + lv.n * 25) * dt;
      if (b.x < a0 + 160) b.dir = 1; if (b.x > a1 - 160) b.dir = -1;
      b.y += (HY + Math.sin(b.t * 3) * 10 - b.y) * Math.min(1, dt * 4);
      const nBombs = 2 + lv.n + (hard ? 1 : 0);
      if (b.drops < nBombs && b.t > 0.8 + b.drops * 0.9) { b.drops++; S.bombs.push({ x: b.x, y: b.y + 40, vy: 0 }); }
      if (b.t > 1.2 + nBombs * 0.9) go('down');
      break;
    }
    case 'down':
      b.y += (LY - b.y) * Math.min(1, dt * 4);
      if (b.t > 0.9) { go('sweep'); b.dir = p.x < b.x ? -1 : 1; }
      break;
    case 'sweep':
      b.x += b.dir * (210 + lv.n * 35) * dt; b.y = LY + Math.sin(b.t * 8) * 4;
      if ((b.dir < 0 && b.x < a0 + 90) || (b.dir > 0 && b.x > a1 - 90)) { b.dir = -b.dir; go('up'); }
      break;
    case 'up':
      b.y += (HY - b.y) * Math.min(1, dt * 3);
      if (b.t > 1.1) { go('hover'); b.drops = 0; }
      break;
    case 'caught':
      // dangles from a web strand, swinging slowly
      b.y += ((GROUND - 230) - b.y) * Math.min(1, dt * 2);
      b.dx = Math.sin(b.t * 2.4) * 30 * Math.max(0, 1 - b.t / 4);
      if (b.t > 2.8 && S.mode === 'play') { sfx.win(); showEnd('clear'); }
      return;
  }
  // collision with player
  if (p.dead || b.state === 'enter') return;
  const cx = b.x, cy = b.y - 25, R = 52;
  const nx = clamp(cx, p.x - p.w / 2, p.x + p.w / 2), ny = clamp(cy, p.y - p.h, p.y);
  if ((nx - cx) ** 2 + (ny - cy) ** 2 < R * R) {
    if (p.vy > 0 && p.y < cy && bossShielded()) {
      p.vy = -620; p.jumping = true; p.spring = true; p.zipUsed = false; sfx.ping();
    } else if (p.vy > 0 && p.y < cy) {
      if (hitBoss(p.x)) puff(p.x, p.y, 10, '#ffe14d');
      p.vy = -760; p.vx = (p.x < b.x ? -1 : 1) * 220; p.jumping = true; p.spring = true; p.zipUsed = false;
      if (!b.done) { go('up'); b.drops = 0; }
    } else if (b.inv <= 0 && (b.state === 'sweep' || b.state === 'down')) {
      hurt();
    } else {
      if (p.vy < 0) p.vy = 200;
      p.x += (p.x < cx ? -1 : 1) * 4;
    }
  }
}

function updBombs(dt) {
  const p = S.p;
  for (const bm of S.bombs) {
    if (bm.gone) continue;
    bm.vy += 650 * dt; bm.y += bm.vy * dt;
    const gy = groundTopAt(S.lv, bm.x) ?? GROUND;
    let boom = bm.y + 12 >= gy;
    if (!p.dead && Math.abs(bm.x - p.x) < 26 && bm.y > p.y - p.h - 10 && bm.y < p.y + 10) boom = true;
    if (boom) {
      bm.gone = true; sfx.boom();
      S.parts.push({ k: 'boom', x: bm.x, y: Math.min(bm.y, gy - 10), life: 0.4, max: 0.4 });
      puff(bm.x, gy - 10, 8, '#b49ad8');
      if (!p.dead && Math.abs(p.x - bm.x) < 52 && p.y > gy - 80 && p.y - p.h < bm.y + 30) hurt();
    }
  }
  S.bombs = S.bombs.filter(b => !b.gone);
}

function updParts(dt) {
  for (const q of S.parts) {
    q.life -= dt; q.x += q.vx * dt || 0; q.y += q.vy * dt || 0;
    if (q.k === 'puff') { q.vx *= 0.9; q.vy *= 0.9; }
    if (q.k === 'item') { q.vy += 1200 * dt; q.rot += q.vr * dt; }
  }
  S.parts = S.parts.filter(q => q.life > 0);
  for (const sp of S.lv.springs) sp.t = Math.max(0, sp.t - dt);
}

function updateCam(dt, snap) {
  const lv = S.lv, p = S.p;
  // on touch devices keep the lowest roofs just above the on-screen buttons
  const bottom = isTouch ? GROUND + 100 / scale : GROUND + 95;
  let tx, ty;
  if (p) {
    S.lead = (S.lead || 0) + (clamp(p.vx * 0.35, -viewW * 0.14, viewW * 0.14) - (S.lead || 0)) * Math.min(1, dt * 2);
    tx = p.x - viewW * 0.42 + S.lead;
    tx = clamp(tx, -200, lv.end - viewW);
    if (S.locked) {
      const aw = lv.arenaX1 - lv.arenaX0;
      tx = viewW >= aw ? (lv.arenaX0 + lv.arenaX1) / 2 - viewW / 2 : clamp(tx, lv.arenaX0, lv.arenaX1 - viewW);
    }
    ty = Math.min(p.y - p.h - viewH * 0.28, bottom - viewH);
  } else {
    tx = S.camX + 70 * dt; if (tx > lv.end - viewW - 2000) tx = 0;
    ty = bottom - viewH;
  }
  if (snap) { S.camX = tx; S.camY = ty; }
  else { S.camX += (tx - S.camX) * Math.min(1, dt * 7); S.camY += (ty - S.camY) * Math.min(1, dt * 5); }
}

function update(dt) {
  S.t += dt;
  if (S.mode === 'play') {
    updPlayer(dt);
    updEnemies(dt);
    updWebs(dt);
    updGoos(dt);
    updBoss(dt);
    updBombs(dt);
    if (S.p.dead) { S.overT -= dt; if (S.overT <= 0) showEnd('over'); }
  }
  if (S.mode === 'play' || S.mode === 'menu') updParts(dt);
  if (S.mode === 'play' || S.mode === 'menu') updateCam(dt, false);
}

// ---------- Render ----------
// a parallax row of building silhouettes
function skyline(par, slot, base, hMin, hMax, col, seed, winCol, litP) {
  const off = S.camX * par;
  const i0 = Math.floor(off / slot) - 1, i1 = i0 + Math.ceil(viewW / slot) + 3;
  for (let i = i0; i < i1; i++) {
    const a = hash(i * 13.1 + seed), b = hash(i * 7.7 + seed * 3);
    const w = slot * (0.62 + b * 0.38), sx = i * slot - off, top = base - hMin - a * (hMax - hMin);
    ctx.fillStyle = col;
    ctx.fillRect(sx, top, w, viewH - top + 10);
    if (a > 0.72) ctx.fillRect(sx + w * 0.45, top - 26, 3, 26);
    else if (b > 0.7) { ctx.beginPath(); ctx.moveTo(sx, top); ctx.lineTo(sx + w / 2, top - 22); ctx.lineTo(sx + w, top); ctx.fill(); }
    if (winCol) {
      ctx.fillStyle = winCol;
      for (let j = 0, yy = top + 10; yy < viewH; j++, yy += 16) {
        for (let k = 0, xx = sx + 6; xx < sx + w - 8; k++, xx += 12) if (hash(i * 131 + k * 17 + j * 7 + seed) < litP) ctx.fillRect(xx, yy, 5, 7);
      }
    }
  }
}

function drawBackground(th) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(DPR * scale, 0, 0, DPR * scale, 0, 0);
  const gS = GROUND - S.camY;               // lowest roof line on screen (world units)
  const t = S.t;
  if (th.kind === 'noc') {
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 60; i++) {
      const sx = ((i * 137.5 - S.camX * 0.05) % (viewW + 40) + viewW + 40) % (viewW + 40) - 20, sy = (i * 71) % (viewH * 0.6);
      const tw = 1 + Math.sin(t * 2 + i) * 0.6;
      ctx.fillRect(sx, sy, tw * 1.6, tw * 1.6);
    }
    ell(ctx, viewW * 0.8, gS * 0.2, 34, 34, '#fff6c9', 0);
    ell(ctx, viewW * 0.8 + 12, gS * 0.2 - 8, 28, 28, th.sky[0], 0);
  } else {
    ell(ctx, viewW * 0.8, gS * (th.kind === 'zapad' ? 0.42 : 0.18), th.kind === 'zapad' ? 52 : 40, th.kind === 'zapad' ? 52 : 40, th.kind === 'zapad' ? '#fff0a8' : '#fff59a', 0);
    for (let i = 0; i < 5; i++) {
      const span = viewW + 300;
      const cx = (((i * 420 - S.camX * 0.1 - t * 8) % span) + span) % span - 150, cy = 30 + (i * 53) % 110 + (gS - 300) * 0.3;
      ctx.fillStyle = th.kind === 'zapad' ? 'rgba(255,220,200,.85)' : 'rgba(255,255,255,.9)';
      for (const [dx, dy, r] of [[0, 0, 24], [26, -10, 30], [54, 0, 22], [28, 8, 22]]) { ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, TAU); ctx.fill(); }
    }
  }
  skyline(0.15, 64, gS - 30, 70, 220, th.far, 1, th.kind === 'noc' ? '#4a4f9a' : null, 0.3);
  skyline(0.4, 100, gS + 40, 90, 280, th.near, 2, th.nearWin, 0.25);
}

function drawDeco(d) {
  const c = ctx;
  c.save(); c.translate(d.x, d.y);
  switch (d.type) {
    case 'tower':        // water tower on legs
      for (const lx of [-18, 18]) line(c, lx, 0, lx * 0.7, -34, 4);
      line(c, -16, -12, 16, -12, 3);
      rrect(c, -24, -78, 48, 46, 6); c.fillStyle = '#b5743a'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      line(c, -24, -62, 24, -62, 2.5); line(c, -24, -46, 24, -46, 2.5);
      poly(c, [-28, -78, 0, -98, 28, -78], '#8a5a2b');
      break;
    case 'ac':           // air conditioner box with a fan
      rrect(c, -22, -30, 44, 30, 4); c.fillStyle = '#c8ccd6'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      ell(c, 0, -15, 10, 10, '#9aa3b5', 2.5);
      c.save(); c.translate(0, -15); c.rotate(S.t * 6); line(c, -8, 0, 8, 0, 2.5); line(c, 0, -8, 0, 8, 2.5); c.restore();
      break;
    case 'antenna':
      line(c, 0, 0, 0, -90, 4); line(c, -14, -60, 14, -60, 3); line(c, -10, -76, 10, -76, 3);
      ell(c, 0, -92, 4, 4, Math.floor(S.t * 2 + d.v * 4) % 2 ? '#ff4d4d' : '#ffb0b0', 2);
      break;
    case 'chimney':
      rrect(c, -12, -46, 24, 46, 2); c.fillStyle = '#a0503a'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      rrect(c, -15, -52, 30, 8, 2); c.fill(); c.stroke();
      break;
    case 'dish':
      line(c, 0, 0, 0, -22, 4);
      c.save(); c.translate(0, -28); c.rotate(-0.5);
      c.beginPath(); c.arc(0, 0, 18, 0, PI); c.closePath(); c.fillStyle = '#e8eef5'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      line(c, 0, 0, 0, 14, 2.5); c.restore();
      break;
    case 'hut':          // stairwell door hut
      rrect(c, -30, -56, 60, 56, 3); c.fillStyle = '#d8d0c2'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      rrect(c, -10, -40, 20, 40, 2); c.fillStyle = '#6a4a3a'; c.fill(); c.stroke();
      ell(c, 6, -20, 2, 2, '#ffd21f', 0);
      rrect(c, -34, -62, 68, 8, 2); c.fillStyle = '#9a9a9a'; c.fill(); c.stroke();
      break;
  }
  c.restore();
}

function drawBuilding(s, th, bottom, x0, x1) {
  const bot = Math.min(s.y + s.h, bottom);
  ctx.fillStyle = s.col; ctx.fillRect(s.x, s.y, s.w, bot - s.y);
  // windows
  const cols = Math.max(1, Math.floor((s.w - 30) / 50));
  const mx = s.x + (s.w - (cols * 50 - 24)) / 2;
  for (let j = 0, yy = s.y + 40; yy < bot; j++, yy += 60) {
    for (let k = 0; k < cols; k++) {
      const wx = mx + k * 50;
      if (wx > x1 || wx + 26 < x0) continue;
      const lit = th.lit && hash(s.seed + j * 17 + k * 31) < th.lit;
      ctx.fillStyle = lit ? th.litCol : th.win;
      ctx.fillRect(wx, yy, 26, 34);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(wx, yy + 34, 26, 4);
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(wx + 12, yy, 2, 34);
    }
  }
  ctx.lineWidth = 3; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(s.x, bot); ctx.lineTo(s.x, s.y); ctx.lineTo(s.x + s.w, s.y); ctx.lineTo(s.x + s.w, bot); ctx.stroke();
  // cornice (roof ledge)
  ctx.fillStyle = th.roof; ctx.fillRect(s.x - 6, s.y - 2, s.w + 12, 14);
  ctx.strokeRect(s.x - 6, s.y - 2, s.w + 12, 14);
}

function drawWorld() {
  const lv = S.lv, th = lv.theme, t = S.t;
  const x0 = S.camX - 120, x1 = S.camX + viewW + 120;
  ctx.setTransform(DPR * scale, 0, 0, DPR * scale, -S.camX * DPR * scale, -S.camY * DPR * scale);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // buildings
  const bottom = S.camY + viewH + 10;
  for (const s of lv.solids) {
    if (s.wall || s.x > x1 || s.x + s.w < x0) continue;
    drawBuilding(s, th, bottom, x0, x1);
  }
  for (const d of lv.deco) if (d.x > x0 && d.x < x1) drawDeco(d);
  // steel girders hanging from crane cables
  for (const pl of lv.plats) {
    if (pl.x > x1 || pl.x + pl.w < x0) continue;
    const cx = pl.x + pl.w / 2;
    line(ctx, cx, pl.y - 50, cx, S.camY - 20, 3, '#3a3a48');
    line(ctx, pl.x + 14, pl.y, cx, pl.y - 50, 2.5, '#3a3a48'); line(ctx, pl.x + pl.w - 14, pl.y, cx, pl.y - 50, 2.5, '#3a3a48');
    ell(ctx, cx, pl.y - 52, 6, 6, '#ffd21f', 2.5);
    rrect(ctx, pl.x, pl.y, pl.w, 20, 3); ctx.fillStyle = '#f0a23a'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#c47a1c';
    for (let xx = pl.x + 16; xx < pl.x + pl.w - 10; xx += 26) { ctx.beginPath(); ctx.arc(xx, pl.y + 10, 4.5, 0, TAU); ctx.fill(); }
  }
  // trampolines
  for (const sp of lv.springs) {
    if (sp.x < x0 || sp.x > x1) continue;
    const d = sp.t > 0 ? 6 : 0;
    line(ctx, sp.x - 22, sp.y, sp.x - 18, sp.y - 16, 4); line(ctx, sp.x + 22, sp.y, sp.x + 18, sp.y - 16, 4);
    ctx.beginPath(); ctx.moveTo(sp.x - 28, sp.y - 18); ctx.quadraticCurveTo(sp.x, sp.y - 18 + d * 2, sp.x + 28, sp.y - 18);
    ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = '#2a5bd7'; ctx.stroke();
    ell(ctx, sp.x - 28, sp.y - 18, 5, 5, '#e8322a', 2.5); ell(ctx, sp.x + 28, sp.y - 18, 5, 5, '#e8322a', 2.5);
  }
  // checkpoints
  for (const c of lv.checks) {
    if (c.x < x0 || c.x > x1) continue;
    line(ctx, c.x, c.y, c.x, c.y - 84, 5); line(ctx, c.x, c.y, c.x, c.y - 84, 2, '#ccd');
    const wv = Math.sin(t * 6) * 4;
    poly(ctx, [c.x + 2, c.y - 84, c.x + 44, c.y - 74 + (c.on ? wv : 0), c.x + 2, c.y - 62], c.on ? '#3fc75a' : '#9aa3b5');
    if (c.on) { ctx.save(); ctx.beginPath(); ctx.moveTo(c.x + 2, c.y - 84); ctx.lineTo(c.x + 44, c.y - 74 + wv); ctx.lineTo(c.x + 2, c.y - 62); ctx.closePath(); ctx.clip(); webLines(ctx, c.x + 4, c.y - 73, 26, 'rgba(255,255,255,.7)', 1.2, 6); ctx.restore(); }
    ell(ctx, c.x, c.y - 87, 6, 6, '#ffd21f', 2.5);
  }
  // extra-life hearts: big, glowing and bobbing so they are easy to spot
  for (const hh of lv.hearts) {
    if (hh.taken || hh.x < x0 || hh.x > x1) continue;
    const y = hh.y + Math.sin(t * 2.5 + hh.ph) * 5, pulse = Math.sin(t * 5 + hh.ph);
    ctx.globalAlpha = 0.35 + pulse * 0.1; ell(ctx, hh.x, y - 2, 30 + pulse * 3, 30 + pulse * 3, '#fff3a8', 0); ctx.globalAlpha = 1;
    heartPath(ctx, hh.x, y + 4, 1.9 + pulse * 0.08); ctx.fillStyle = '#ff4d6d'; ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
    ell(ctx, hh.x - 7, y - 8, 4, 3, 'rgba(255,255,255,.85)', 0);
    if (Math.floor(t * 3 + hh.ph) % 3 === 0) { starPath(ctx, hh.x + 18, y - 16, 5, 2); ctx.fillStyle = '#fff'; ctx.fill(); }
  }
  // enemies
  for (const e of lv.enemies) if (!e.gone && e.x > x0 && e.x < x1) drawEnemy(ctx, e, e.t);
  // goo shots
  for (const g of S.goos) {
    ell(ctx, g.x, g.y, 11, 9, '#7ddc3a', 2.5);
    ell(ctx, g.x - 3, g.y - 3, 3.5, 2.5, '#d9ffb8', 0);
    ctx.globalAlpha = 0.5; ell(ctx, g.x - Math.sign(g.vx) * 14, g.y + 2, 5, 4, '#7ddc3a', 0); ctx.globalAlpha = 1;
  }
  // smoke bombs + warning marks
  for (const bm of S.bombs) {
    const gy = groundTopAt(lv, bm.x) ?? GROUND;
    ctx.globalAlpha = 0.5 + Math.sin(t * 20) * 0.3; ell(ctx, bm.x, gy - 2, 18, 5, '#ff4d4d', 0); ctx.globalAlpha = 1;
    line(ctx, bm.x + 6, bm.y - 10, bm.x + 12, bm.y - 18, 3, '#8a6a3a');
    ell(ctx, bm.x, bm.y, 13, 13, '#6b4aa0');
    ell(ctx, bm.x - 4, bm.y - 4, 4, 4, Math.floor(t * 10) % 2 ? '#ff4d4d' : '#ffe14d', 0);
  }
  // boss
  const b = S.boss;
  if (b && b.state !== 'wait') {
    if (b.state === 'caught') line(ctx, b.x, S.camY - 20, b.x + b.dx, b.y - 60, 3, '#fff');
    b.shield = bossShielded();
    drawBoss(ctx, b, t, S.p ? S.p.x : b.x, lv.boss);
  }
  // player
  const p = S.p;
  if (p) {
    const hand = (dx, dy) => [p.x + p.face * dx, p.y + dy];
    if (p.zipT > 0 && p.zipA) {
      const [hx, hy] = hand(13, -71);
      ctx.globalAlpha = Math.min(1, p.zipT * 4);
      line(ctx, hx, hy, p.zipA.x, p.zipA.y, 4.5); line(ctx, hx, hy, p.zipA.x, p.zipA.y, 2, '#fff');
      webBurst(ctx, p.zipA.x, p.zipA.y, 12);
      ctx.globalAlpha = 1;
    }
    if (p.rescueT > 0) {
      ctx.globalAlpha = Math.min(1, p.rescueT * 3);
      line(ctx, p.x, S.camY - 20, p.x, p.y - 64, 4.5); line(ctx, p.x, S.camY - 20, p.x, p.y - 64, 2, '#fff');
      ctx.globalAlpha = 1;
    }
    // web shots
    for (const w of S.webs) {
      const [hx, hy] = hand(24, -39);
      const a = Math.min(1, w.life / w.max * 3);
      ctx.globalAlpha = a;
      line(ctx, hx, hy, w.x, w.y, 3.5); line(ctx, hx, hy, w.x, w.y, 1.6, '#fff');
      ctx.globalAlpha = 1;
      webBurst(ctx, w.x, w.y, 9, a);
    }
    if (!(p.inv > 0 && !p.dead && p.rescueT <= 0 && Math.floor(p.t * 14) % 2)) {
      let mode = 'stand';
      if (p.dead || p.hurtT > 0) mode = 'hurt';
      else if (p.zipT > 0 || p.rescueT > 0) mode = 'zip';
      else if (!p.onGround) mode = 'jump';
      else if (Math.abs(p.vx) > 15) mode = 'run';
      drawHero(ctx, S.hero, p.x, p.y, { face: p.face, t: p.t, mode, ph: p.ph, shoot: p.shootT > 0 && mode !== 'hurt' });
    }
  }
  // particles
  for (const q of S.parts) {
    const a = q.life / q.max;
    if (q.k === 'puff') { ctx.globalAlpha = a; ell(ctx, q.x, q.y, q.r * (1.6 - a * 0.6), q.r * (1.6 - a * 0.6), q.col, 0); }
    else if (q.k === 'spark') { ctx.globalAlpha = a; starPath(ctx, q.x, q.y, 6, 2.5); ctx.fillStyle = '#fff59a'; ctx.fill(); }
    else if (q.k === 'boom') { ctx.globalAlpha = a; ell(ctx, q.x, q.y, 60 * (1.2 - a), 50 * (1.2 - a), '#b49ad8', 0); ell(ctx, q.x, q.y, 34 * (1.2 - a), 28 * (1.2 - a), '#efe4ff', 0); }
    else if (q.k === 'splat') { webBurst(ctx, q.x, q.y, 18 + (1 - a) * 10, a); }
    else if (q.k === 'item') {
      ctx.globalAlpha = Math.min(1, a * 3);
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); drawItem(ctx, q.item); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  // boss health
  if (S.locked && b && b.hp > 0 && b.state !== 'wait') {
    ctx.setTransform(DPR * scale, 0, 0, DPR * scale, 0, 0);
    const bw = 30 * b.max;
    const bx = viewW / 2 - bw / 2, by = 62;
    for (let i = 0; i < b.max; i++) ell(ctx, bx + 15 + i * 30, by, 11, 11, i < b.hp ? '#7b3fbf' : '#bbb', 3);
  }
}

function render() {
  if (!S.lv) return;
  drawBackground(S.lv.theme);
  drawWorld();
}

// menu character previews
const previews = [...document.querySelectorAll('.card canvas')].map(c => c.getContext('2d'));
function renderPreviews() {
  previews.forEach((c, i) => {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 150, 130);
    c.setTransform(1.7, 0, 0, 1.7, 0, 0);
    ell(c, 40, 71, 22, 4, 'rgba(0,0,0,.12)', 0);
    drawHero(c, HEROES[i], 38, 70, { face: 1, t: S.t + i, mode: 'run', ph: S.t * 9 + i, shoot: Math.floor(S.t * 0.8 + i * 0.5) % 2 === 0 });
  });
}

// ---------- Loop ----------
let last = performance.now(), acc = 0;
const STEP = 1 / 120;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  acc += dt;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  render();
  if (S.mode === 'menu') renderPreviews();
  requestAnimationFrame(frame);
}
toMenu();
requestAnimationFrame(frame);
})();
