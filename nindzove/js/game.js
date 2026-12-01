'use strict';
// Živelní nindžové – 2D skákačka s přepínáním pěti nindžů. Plain canvas, no libraries.
(() => {
const { INK, PI, TAU, HEROES, BOSSES, ENEMY_SIZE, ell, poly, line, rrect, starPath, heartPath, hash, emblem,
  drawNinja, ninjaHead, drawPortrait, drawEnemy, drawBoss, drawShot } = window.ND;
const G = 2000;          // gravity, px/s²
const GROUND = 400;      // ground line (world y grows downwards)
const LEDGE = GROUND - 300;
const SPEED = 400, JUMP = 860, WALLJUMP = 880;

const THEMES = [
  { name: 'Bambusový les', kind: 'les', sky: ['#7fd0ff', '#e4fbe0'], far: '#a7d8a0', mid: '#6fbf6a', grass: '#5cc24a', grassDark: '#2f8a2f',
    dirt: '#b9824c', dirt2: '#9c6a3a', ammo: 'sisk', water: '#3fb0ff' },
  { name: 'Zasněžené hory', kind: 'hory', sky: ['#6fa8ff', '#eaf4ff'], far: '#b9cbe8', mid: '#7f98c4', grass: '#f4f9ff', grassDark: '#b9cbe0',
    dirt: '#7d8aa8', dirt2: '#67738f', ammo: 'snih', water: '#4f9fe0' },
  { name: 'Chrám v noci', kind: 'noc', sky: ['#1a1450', '#5a3a8a'], far: '#3a2a74', mid: '#2a1f5a', grass: '#b49ae0', grassDark: '#6a52a8',
    dirt: '#4d3f7a', dirt2: '#3f3268', ammo: 'sisk', water: '#3a6fd0' },
];

// ---------- DOM ----------
const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, scale = 1, baseScale = 1, viewW = 0, viewH = 0, rotated = false;
let isTouch = matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const iw = window.innerWidth, ih = window.innerHeight;
  // Portrait on a touch device (rotation lock on, or iPhone): render the game rotated by 90°.
  rotated = isTouch && ih > iw;
  document.body.classList.toggle('rot', rotated);
  W = rotated ? ih : iw; H = rotated ? iw : ih;
  const rs = document.documentElement.style;
  rs.setProperty('--rw', W + 'px'); rs.setProperty('--rh', H + 'px');
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  baseScale = Math.min(H / 460, W / 640);
  setScale(resized ? zoomTarget() : baseScale);
  resized = true;
}
// boss fights zoom out so the whole arena fits on screen
let resized = false;
const zoomTarget = () => S.locked ? Math.min(baseScale, W / 1080) : baseScale;
function setScale(v) { scale = v; viewW = W / scale; viewH = H / scale; }
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 150));
resize();

// Android: go fullscreen and lock landscape. Silently ignored where unsupported (iPhone).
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
try { hard = localStorage.getItem('nindzove-obtiznost') === 'tezka'; } catch (e) { /* storage blocked */ }
function setDifficulty(h) {
  hard = h;
  try { localStorage.setItem('nindzove-obtiznost', h ? 'tezka' : 'lehka'); } catch (e) { /* storage blocked */ }
  document.querySelectorAll('.dbtn').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.diff === 'hard') === h)));
}
document.querySelectorAll('.dbtn').forEach(b => b.addEventListener('click', () => { audio(); setDifficulty(b.dataset.diff === 'hard'); }));
setDifficulty(hard);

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
  wall: () => { tone(300, 900, 0.14, 'square', 0.05); tone(900, 600, 0.06, 'triangle', 0.03, 0.05); },
  spin: () => { tone(300, 1200, 0.2, 'triangle', 0.06); tone(1200, 500, 0.15, 'triangle', 0.03, 0.08); },
  swap: () => { tone(600, 1200, 0.1, 'triangle', 0.06); tone(1200, 1600, 0.08, 'triangle', 0.04, 0.07); },
  hit: () => { tone(520, 1040, 0.12, 'triangle', 0.07); tone(1040, 1560, 0.12, 'triangle', 0.06, 0.1); },
  gem: () => { tone(1300, 1900, 0.08, 'triangle', 0.05); tone(1900, 2400, 0.08, 'triangle', 0.04, 0.05); },
  hurt: () => tone(440, 110, 0.4, 'sawtooth', 0.07),
  splash: () => { tone(500, 120, 0.3, 'triangle', 0.07); tone(900, 300, 0.2, 'sine', 0.05, 0.05); },
  throw: () => tone(260, 180, 0.12, 'square', 0.04),
  ping: () => { tone(1800, 2400, 0.08, 'triangle', 0.05); tone(2400, 1800, 0.1, 'triangle', 0.04, 0.06); },
  fire: () => { tone(200, 80, 0.5, 'sawtooth', 0.06); tone(800, 300, 0.4, 'triangle', 0.04, 0.1); },
  ice: () => [1568, 1318, 1760, 2093].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.05, i * 0.07)),
  zap: () => { tone(120, 1800, 0.25, 'sawtooth', 0.05); tone(1800, 900, 0.2, 'square', 0.03, 0.15); },
  grow: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.05, 0.12, 'triangle', 0.05, i * 0.09)),
  whoosh: () => tone(200, 600, 0.35, 'sine', 0.06),
  check: () => { tone(660, 660, 0.1, 'square', 0.05); tone(990, 990, 0.15, 'square', 0.05, 0.1); },
  boss: () => { tone(160, 60, 0.35, 'sawtooth', 0.1); tone(700, 300, 0.2, 'square', 0.05, 0.05); },
  growl: () => tone(110, 70, 0.5, 'sawtooth', 0.07),
  boom: () => tone(120, 40, 0.35, 'sawtooth', 0.09),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, 0.18, 'square', 0.055, i * 0.13)),
  life: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.1, 'triangle', 0.07, i * 0.07)),
  over: () => [392, 330, 262].forEach((f, i) => tone(f, f * 0.97, 0.25, 'triangle', 0.08, i * 0.22)),
};

// ---------- Input ----------
const keys = { left: false, right: false, jump: false, spin: false };
const touch = { left: false, right: false, jump: false, spin: false };
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
  KeyX: 'spin', KeyF: 'spin', KeyJ: 'spin', KeyK: 'spin', Enter: 'spin', NumpadEnter: 'spin' };
const held = k => keys[k] || touch[k];
function jumpEdge() { if (S.p) S.p.buffer = 0.14; }
function spinEdge() { if (S.p) S.p.wantSpin = 0.15; }

addEventListener('keydown', e => {
  audio();
  if (S.mode === 'menu') {
    const cards = [...document.querySelectorAll('.card')];
    const i = cards.indexOf(document.activeElement);
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      e.preventDefault();
      const d = e.code === 'ArrowRight' ? 1 : -1;
      cards[(Math.max(0, i) + d + cards.length) % cards.length].focus();
    } else if (/^Digit[1-5]$/.test(e.code)) startGame(+e.code.slice(5) - 1);
    return;
  }
  const k = KEYMAP[e.code];
  if (S.mode === 'play') {
    if (k) {
      e.preventDefault();
      if (k === 'jump' && !keys.jump) jumpEdge();
      if (k === 'spin' && !keys.spin) spinEdge();
      keys[k] = true;
    }
    if (/^(Digit|Numpad)[1-5]$/.test(e.code)) switchHero(+e.code.slice(-1) - 1);
    if (e.code === 'KeyQ') switchHero((S.heroIdx + 4) % 5);
    if (e.code === 'KeyE' || e.code === 'Tab') { e.preventDefault(); switchHero((S.heroIdx + 1) % 5); }
    if (e.code === 'Escape' || e.code === 'KeyP') pause();
  } else if (S.mode === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) resume();
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) keys[k] = false; });
addEventListener('blur', () => { keys.left = keys.right = keys.jump = keys.spin = false; });

// Touch pad: left/right decided by the finger's position, so sliding between arrows works.
const padLR = $('padLR'), padJump = $('padJump'), padSpin = $('padSpin');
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
const spinPointers = holdButton(padSpin, 'spin', spinEdge);
cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && S.mode === 'play') { audio(); spinEdge(); } });
addEventListener('touchstart', () => { if (!isTouch) { isTouch = true; document.body.classList.add('touch'); resize(); } }, { passive: true });
document.addEventListener('contextmenu', e => e.preventDefault());

// ninja switch buttons (HUD) and start cards (menu)
const nbtns = HEROES.map((h, i) => {
  const b = document.createElement('button');
  b.className = 'nbtn'; b.style.setProperty('--c', h.col);
  b.setAttribute('aria-label', h.name);
  b.innerHTML = '<canvas width="112" height="112"></canvas>';
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); audio(); switchHero(i); });
  b.addEventListener('click', e => { if (e.detail === 0) switchHero(i); });   // keyboard activation
  $('ninjas').appendChild(b);
  drawPortrait(b.firstChild.getContext('2d'), h, 112);
  return b;
});
const previews = HEROES.map((h, i) => {
  const b = document.createElement('button');
  b.className = 'card'; if (!i) b.dataset.focus = '';
  b.style.setProperty('--c', h.col); b.style.setProperty('--cd', h.dark);
  b.innerHTML = `<canvas width="200" height="200"></canvas><b>${h.name}</b><span>${h.power}</span>`;
  b.addEventListener('click', () => startGame(i));
  $('cards').appendChild(b);
  return b.firstChild.getContext('2d');
});

// ---------- Helpers ----------
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- Level ----------
// Gates: each one needs a particular ninja. bramble = fire, water = water, lift = lightning, vine = leaf, wind = wind.
function buildLevel(n) {
  const r = mulberry32(7 + n * 1013);
  const pick = a => a[Math.floor(r() * a.length)];
  const th = THEMES[n];
  const L = { n, theme: th, boss: BOSSES[n], solids: [], plats: [], enemies: [], gates: [], gems: [], checks: [], deco: [], pools: [], vents: [] };
  const ground = (x, w, y = GROUND, extra = {}) => {
    const s = Object.assign({ x, y, w, h: 3000, kind: 'ground', seed: Math.floor(r() * 1e5) }, extra);
    L.solids.push(s);
    for (let i = 0, k = Math.floor(w / 260); i < k; i++) L.deco.push({ x: x + 40 + (w - 80) * ((i + 0.2 + r() * 0.6) / k), y, v: r(), type: pick(['a', 'a', 'b', 'c']) });
    return s;
  };
  const pool = ['skret', 'skret', 'netopyr', 'bodlak', 'hazec'].slice(0, 3 + Math.min(2, n + 1));
  const enemy = (type, x, gy, x0, x1) => {
    const e = { type, x, y: gy, gy, x0, x1, vx: 0, t: r() * 6, face: -1, hp: hard && (type === 'skret' || type === 'hazec') ? 2 : 1,
      hitT: 0, fire: 1 + r(), ammo: th.ammo, gone: false };
    if (type === 'skret') e.vx = -(60 + n * 15);
    if (type === 'bodlak') e.vx = -(110 + n * 20);
    if (type === 'netopyr') { e.vx = -(70 + n * 15); e.baseY = gy - 120 - r() * 30; e.y = e.baseY; }
    L.enemies.push(e);
  };
  const gemRow = (x0, x1, y, k) => { for (let i = 0; i < k; i++) L.gems.push({ x: x0 + (x1 - x0) * (k > 1 ? i / (k - 1) : 0.5), y, ph: r() * 6, c: Math.floor(r() * 5) }); };
  const gemArc = (x0, x1, y0, hgt, k) => {
    for (let i = 0; i < k; i++) { const f = (i + 0.5) / k; L.gems.push({ x: x0 + (x1 - x0) * f, y: y0 - Math.sin(f * PI) * hgt, ph: r() * 6, c: Math.floor(r() * 5) }); }
  };
  const check = (x, y = GROUND) => L.checks.push({ x, y, on: false });
  const gate = (o) => { const g = Object.assign({ done: false, passed: false, t: 0, y: GROUND }, o); L.gates.push(g); return g; };

  L.solids.push({ x: -400, y: -3000, w: 200, h: 6000, kind: 'wall' });
  ground(-200, 1000);
  let x = 800, lastGap = false;

  const filler = () => {
    const kind = lastGap ? 'flat' : pick(['flat', 'flat', 'gap', 'stones']);
    lastGap = false;
    if (kind === 'flat') {
      const w = 520 + Math.floor(r() * 320);
      ground(x, w);
      const cnt = 1 + (r() < 0.25 + n * 0.25 ? 1 : 0);
      for (let i = 0; i < cnt; i++) enemy(pick(pool), x + w * (0.45 + i * 0.35), GROUND, x + 40, x + w - 40);
      gemRow(x + 80, x + 240, GROUND - 50, 3);
      x += w;
    } else if (kind === 'gap') {
      ground(x, 320); x += 320;
      const g = 120 + Math.floor(r() * (50 + n * 25));
      gemArc(x - 40, x + g + 40, GROUND - 90, 80, 4);
      x += g; lastGap = true;
    } else {
      ground(x, 260); x += 260;
      L.plats.push({ x: x + 140, y: GROUND - 110, w: 150, kind: 'stone' });
      gemRow(x + 170, x + 260, GROUND - 170, 3);
      if (r() < 0.5) enemy('netopyr', x + 215, GROUND, x + 60, x + 380);
      x += 440; lastGap = true;
    }
  };
  // a high plateau behind a gate; returns it
  const plateau = (px, w, grip = false) => {
    const s = ground(px, w, LEDGE, { kind: 'plateau', grip });
    gemRow(px + 120, px + 300, LEDGE - 50, 3);
    enemy(pick(['skret', 'hazec', 'bodlak']), px + w * 0.7, LEDGE, px + w * 0.4, px + w - 40);
    return s;
  };
  const GATES = {
    bramble() {
      ground(x, 780); check(x + 60);
      const s = { x: x + 420, y: GROUND - 270, w: 64, h: 270, kind: 'bramble' };
      L.solids.push(s);
      gate({ type: 'bramble', hero: 1, x: x + 420, sign: x + 300, solid: s, passX: s.x + s.w + 20 });
      gemRow(x + 540, x + 700, GROUND - 50, 3);
      x += 780;
    },
    water() {
      ground(x, 380); check(x + 60);
      const p = { x: x + 380, w: 520, frozen: false, freezeT: 0 };
      L.pools.push(p);
      gate({ type: 'water', hero: 2, x: x + 350, sign: x + 250, pool: p, passX: p.x + p.w });
      gemRow(p.x + 60, p.x + p.w - 60, GROUND - 50, 5);
      ground(x + 900, 380);
      x += 1280;
    },
    lift() {
      ground(x, 420); check(x + 60);
      const lift = { x: x + 305, y: GROUND, w: 110, kind: 'lift', y0: GROUND, y1: LEDGE, on: false, st: 'wait', t: 0, dy: 0 };
      L.plats.push(lift);
      gate({ type: 'lift', hero: 0, x: x + 220, sign: x + 130, lift, passX: x + 440 });
      plateau(x + 420, 640);
      x += 1060;
    },
    vine() {
      ground(x, 420); check(x + 60);
      const leaves = [[x + 236, GROUND - 95], [x + 314, GROUND - 190], [x + 230, GROUND - 285]].map(([lx, ly]) => ({ x: lx, y: ly, w: 96, kind: 'leaf', hidden: true }));
      L.plats.push(...leaves);
      gate({ type: 'vine', hero: 3, x: x + 320, sign: x + 150, leaves, growT: 0, passX: x + 440 });
      plateau(x + 420, 640);
      x += 1060;
    },
    wind() {
      ground(x, 420); check(x + 60);
      const v = { x: x + 300, w: 112, top: LEDGE - 90 };
      L.vents.push(v);
      gate({ type: 'wind', hero: 4, x: x + 356, sign: x + 170, vent: v, passX: x + 440 });
      plateau(x + 420, 640);
      x += 1060;
    },
    walls() {
      ground(x, 620); check(x + 60);
      L.solids.push({ x: x + 460, y: LEDGE - 40, w: 40, h: (GROUND - 100) - (LEDGE - 40), kind: 'pillar', grip: true });
      gemRow(x + 560, x + 560, GROUND - 130, 1); gemRow(x + 560, x + 560, GROUND - 220, 1); gemRow(x + 560, x + 560, GROUND - 310, 1);
      gate({ type: 'walls', hero: -1, x: x + 400, passX: x + 640 });
      plateau(x + 620, 560, true);
      x += 1180;
    },
  };
  let order = ['bramble', 'water', 'lift', 'vine', 'wind'];
  if (n > 0) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  order.splice(2, 0, 'walls');
  if (n > 0) order.splice(5, 0, 'walls');
  for (const g of order) {
    filler();
    if (n > 0 && r() < 0.6) filler();
    if (lastGap) filler();
    GATES[g]();
  }
  filler(); if (lastGap) filler();
  // boss arena
  ground(x, 2000);
  check(x + 80);
  L.arenaX0 = x + 350; L.arenaX1 = L.arenaX0 + 1000; L.end = x + 2000;
  L.solids.push({ x: L.end, y: -3000, w: 300, h: 6000, kind: 'wall' });
  L.deco = L.deco.filter(d => d.x < L.arenaX0 - 60 || d.x > L.arenaX1 + 60);
  for (const a of L.solids) for (const b of L.solids) {
    if (a === b || a.y !== b.y || a.kind === 'wall' || b.kind === 'wall') continue;
    if (Math.abs(a.x + a.w - b.x) < 1) { a.joinR = true; b.joinL = true; }
  }
  L.gemCount = L.gems.length;
  return L;
}
const live = s => !s.gone && s.kind !== 'none';
function groundTopAt(L, x) {
  let best = null;
  for (const s of L.solids) if (live(s) && s.kind !== 'wall' && s.kind !== 'pillar' && x >= s.x && x < s.x + s.w && (best == null || s.y < best)) best = s.y;
  return best;
}

// ---------- State ----------
const S = { mode: 'menu', heroIdx: 0, level: 0, lv: null, p: null, camX: 0, camY: 0, hearts: 3, gems: 0, bank: 0, total: 0,
  parts: [], shots: [], boss: null, locked: false, cp: null, t: 0, overT: 0, want: -1, wantSpin: false, shake: 0, wallTip: false };
const hero = () => HEROES[S.heroIdx];

function newPlayer(x, y) {
  return { x, y, prevY: y, vx: 0, vy: 0, w: 28, h: 52, face: 1, onGround: true, coyote: 0, buffer: 0, jumping: false, bounce: false,
    wall: 0, wallLock: 0, lockDir: 0, spinT: 0, cool: 0, wantSpin: 0, spinAir: false, ride: null, safe: { x, y },
    inv: 0, hurtT: 0, t: 0, ph: 0, dead: false, splashT: 0 };
}
function newBoss(n) { const hp = 3 + n + (hard ? 1 : 0); return { x: 0, y: GROUND, hp, max: hp, state: 'wait', t: 0, inv: 0, face: -1, armT: 0, shots: 0, dir: -1, hy: 0 }; }

function startGame(i) {
  audio(); tryLandscape();
  S.heroIdx = i; S.hearts = 3; S.total = 0; S.bank = 0;
  startLevel(0);
}
function startLevel(n) {
  S.level = n; S.lv = buildLevel(n);
  S.gems = 0; S.hearts = Math.max(S.hearts, 3);
  S.cp = { x: 80, y: GROUND }; S.locked = false; S.boss = newBoss(n);
  S.shots = []; S.parts = []; S.wallTip = false;
  spawnPlayer();
  setMode('play');
  banner(`${n + 1}. ${S.lv.theme.name}`);
}
function spawnPlayer() {
  S.p = newPlayer(S.cp.x, S.cp.y); S.p.inv = 1.5;
  keys.left = keys.right = keys.jump = keys.spin = false;
  updateCam(0, true); updateHud();
}
function retry() {
  S.hearts = 3;
  if (S.boss.state !== 'done') { S.boss = newBoss(S.level); S.locked = false; }
  S.shots = [];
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
    touch.left = touch.right = touch.jump = touch.spin = false;
    lrPointers.clear(); jumpPointers.clear(); spinPointers.clear(); lrUpdate();
    padJump.classList.remove('on'); padSpin.classList.remove('on');
  }
}
function pause() { if (S.mode === 'play') setMode('pause'); }
function resume() { if (S.mode === 'pause') { keys.left = keys.right = keys.jump = keys.spin = false; setMode('play'); } }

function banner(txt) {
  const b = $('banner'); b.textContent = txt;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
}
function updateHud() {
  $('hearts').textContent = '❤️'.repeat(Math.max(0, S.hearts)) || '–';
  $('gemCount').textContent = S.gems;
  nbtns.forEach((b, i) => { b.classList.toggle('cur', i === S.heroIdx); b.setAttribute('aria-pressed', String(i === S.heroIdx)); });
}
let wantShown = -2;
function updateWant() {
  if (S.want === wantShown) return;
  wantShown = S.want;
  nbtns.forEach((b, i) => b.classList.toggle('want', i === S.want));
}

function switchHero(i) {
  if (S.mode !== 'play' || i === S.heroIdx || !S.p || S.p.dead) return;
  S.heroIdx = i; sfx.swap();
  const p = S.p, h = hero();
  for (let k = 0; k < 10; k++) {
    const a = rand(0, TAU), sp = rand(80, 220);
    S.parts.push({ k: 'puff', x: p.x, y: p.y - 26, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45, max: 0.45, r: rand(7, 12), col: k % 2 ? h.col : h.light });
  }
  updateHud();
}

function showEnd(kind) {
  const pic = $('endPic').getContext('2d');
  pic.setTransform(1, 0, 0, 1, 0, 0); pic.clearRect(0, 0, 300, 130);
  if (kind === 'over') {
    $('endTitle').textContent = 'Au, au!';
    $('endText').textContent = 'Nevadí, zkus to znovu!';
    $('endPrimary').textContent = '↻ Zkusit znovu';
    pic.setTransform(1.6, 0, 0, 1.6, 0, 0); drawNinja(pic, hero(), 94, 76, { face: 1, t: 0, mode: 'hurt' });
    setMode('over');
  } else {
    S.total += S.gems;
    const last = S.level >= THEMES.length - 1;
    $('endTitle').textContent = last ? 'Hurá! Vyhráli jste!' : 'Hurá!';
    $('endText').textContent = last ? `Všichni nindžové slaví! Krystaly: ${S.total}` : `${S.lv.boss.name} je poražený! Krystaly: ${S.gems} z ${S.lv.gemCount}`;
    $('endPrimary').textContent = last ? '↻ Hrát znovu' : 'Další úroveň ▶';
    pic.setTransform(1.25, 0, 0, 1.25, 0, 0);
    HEROES.forEach((h, i) => drawNinja(pic, h, 30 + i * 46, 98 - (i % 2) * 8, { face: 1, t: i, mode: i % 2 ? 'jump' : 'stand' }));
    setMode(last ? 'win' : 'clear');
  }
}
$('endPrimary').addEventListener('click', () => {
  if (S.mode === 'over') retry();
  else if (S.mode === 'win') startGame(S.heroIdx);
  else if (S.mode === 'clear') startLevel(S.level + 1);
});
$('endMenu').addEventListener('click', toMenu);
$('btnMenu').addEventListener('click', toMenu);
$('btnPause').addEventListener('click', () => { audio(); pause(); });
$('btnResume').addEventListener('click', resume);
$('btnSound').addEventListener('click', () => { muted = !muted; $('btnSound').textContent = muted ? '🔇 Zvuk vypnutý' : '🔊 Zvuk zapnutý'; });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function toMenu() {
  S.lv = buildLevel(0); S.p = null; S.camX = 0; S.camY = GROUND + 90 - viewH;
  S.parts = []; S.shots = []; S.want = -1; updateWant();
  setMode('menu');
}

// ---------- Effects ----------
function puff(x, y, n = 8, col = '#fff') {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), sp = rand(60, 200);
    S.parts.push({ k: 'puff', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5, max: 0.5, r: rand(6, 12), col });
  }
}
function sparkle(x, y, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU);
    S.parts.push({ k: 'spark', x, y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, life: 0.45, max: 0.45 });
  }
}

// ---------- Update ----------
function hurt(fromX) {
  const p = S.p;
  if (p.inv > 0 || p.dead) return;
  const dir = fromX != null ? (p.x < fromX ? -1 : 1) : -p.face;
  p.inv = 2; p.hurtT = 0.45; p.vy = -480; p.vx = dir * 240; p.onGround = false; p.jumping = false; p.ride = null;
  S.hearts--; sfx.hurt();
  if (S.hearts <= 0) { p.dead = true; p.vy = -700; p.vx = 0; S.overT = 1.3; sfx.over(); }
  updateHud();
}
// fell into a pit or water: back to the last safe spot (costs a heart only in hard mode)
function fallRescue(water) {
  const p = S.p;
  if (water) { sfx.splash(); puff(p.x, GROUND + 20, 10, '#bfe3ff'); } else sfx.hurt();
  if (hard) {
    S.hearts--; updateHud();
    if (S.hearts <= 0) { p.dead = true; p.vx = 0; p.vy = 0; S.overT = 1; sfx.over(); return; }
  }
  p.x = p.safe.x; p.y = p.safe.y; p.prevY = p.y; p.vx = 0; p.vy = 0; p.ride = null;
  p.inv = Math.max(p.inv, 1.5); puff(p.x, p.y - 26, 8, hero().light);
}

function activate(g) {
  g.done = true; g.t = 0;
  const lv = S.lv;
  if (g.type === 'bramble') { sfx.fire(); banner('Oheň!'); }
  else if (g.type === 'water') {
    sfx.ice(); banner('Zmrazit!');
    g.pool.frozen = true;
    lv.solids.push({ x: g.pool.x, y: GROUND, w: g.pool.w, h: 3000, kind: 'ice' });
  } else if (g.type === 'lift') { sfx.zap(); banner('Blesk!'); g.lift.on = true; g.lift.st = 'wait'; g.lift.t = 0.3; }
  else if (g.type === 'vine') { sfx.grow(); banner('Rosti!'); }
}

function updGates(dt) {
  const p = S.p, lv = S.lv, h = hero();
  let want = -1, wantSpin = false, bestD = Infinity;
  for (const g of lv.gates) {
    g.t += dt;
    if (!g.passed && p.x > g.passX && (g.type === 'bramble' || g.type === 'water' || p.y <= LEDGE + 5)) g.passed = true;
    if (g.type === 'bramble' && g.done && !g.solid.gone && g.t > 0.55) { g.solid.gone = true; puff(g.solid.x + 32, GROUND - 120, 14, '#555'); }
    if (g.type === 'vine' && g.done) { g.growT += dt; g.leaves.forEach((l, i) => { if (l.hidden && g.growT > 0.3 + i * 0.3) { l.hidden = false; puff(l.x + 48, l.y, 5, '#c8f5b0'); } }); }
    if (g.type === 'water' && g.done) g.pool.freezeT = Math.min(1, g.pool.freezeT + dt * 1.6);
    if (p.dead || g.passed) continue;
    const dx = Math.abs(p.x - g.x), near = dx < 300 && p.y > GROUND - 200;
    if (g.type === 'walls') {
      if (!S.wallTip && dx < 200) { S.wallTip = true; banner('Odrážej se od stěn!'); }
      continue;
    }
    if (g.done || !near) continue;
    if (S.heroIdx === g.hero) {
      const inRange = dx < ({ wind: 0, lift: 230 }[g.type] ?? 130) && Math.abs(p.y - g.y) < 170;
      if (inRange && (!hard || p.spinT > 0)) activate(g);
      else if (hard && inRange && g.type !== 'wind') wantSpin = true;
    } else if (g.type !== 'wind' || p.x < g.vent.x + g.vent.w) {
      if (dx < bestD) { bestD = dx; want = g.hero; }
    }
  }
  // lifts
  for (const pl of lv.plats) {
    if (pl.kind !== 'lift') continue;
    pl.dy = 0;
    if (!pl.on) continue;
    pl.t -= dt;
    const y0 = pl.y;
    if (pl.st === 'wait' && pl.t <= 0) pl.st = 'up';
    else if (pl.st === 'up') { pl.y = Math.max(pl.y1, pl.y - 170 * dt); if (pl.y === pl.y1) { pl.st = 'top'; pl.t = 1.3; } }
    else if (pl.st === 'top' && pl.t <= 0) pl.st = 'down';
    else if (pl.st === 'down') { pl.y = Math.min(pl.y0, pl.y + 190 * dt); if (pl.y === pl.y0) { pl.st = 'wait'; pl.t = 0.9; } }
    pl.dy = pl.y - y0;
  }
  S.want = want; S.wantSpin = wantSpin;
  updateWant();
}

function updPlayer(dt) {
  const p = S.p, lv = S.lv, h = hero();
  const ctl = !p.dead && p.hurtT <= 0;
  let L = ctl && held('left'), R = ctl && held('right');
  const J = held('jump');
  p.t += dt;
  p.inv = Math.max(0, p.inv - dt); p.hurtT = Math.max(0, p.hurtT - dt); p.buffer = Math.max(0, p.buffer - dt);
  p.cool = Math.max(0, p.cool - dt); p.wantSpin = Math.max(0, p.wantSpin - dt); p.spinT = Math.max(0, p.spinT - dt);
  p.wallLock = Math.max(0, p.wallLock - dt);
  p.coyote = p.onGround ? 0.1 : Math.max(0, p.coyote - dt);
  if (p.wallLock > 0) { if (p.lockDir < 0) L = false; else R = false; }

  // riding a lift
  if (p.ride && p.ride.dy) p.y += p.ride.dy;

  const dir = (R ? 1 : 0) - (L ? 1 : 0);
  if (dir) {
    const turning = p.vx !== 0 && Math.sign(p.vx) !== dir;
    p.vx += dir * (turning ? 2600 : p.onGround ? 1200 : 950) * dt;
    p.face = dir;
  } else if (!p.dead) {
    const f = p.onGround ? 1800 : 380;
    p.vx = Math.abs(p.vx) <= f * dt ? 0 : p.vx - Math.sign(p.vx) * f * dt;
  }
  if (p.wallLock <= 0 || Math.abs(p.vx) <= SPEED) p.vx = clamp(p.vx, -SPEED, SPEED);

  if (ctl && p.buffer > 0) {
    if (p.onGround || p.coyote > 0) {
      p.vy = -JUMP; p.onGround = false; p.coyote = 0; p.buffer = 0; p.jumping = true; p.bounce = false; p.ride = null; sfx.jump();
    } else if (p.wall) {
      p.vy = -WALLJUMP; p.vx = -p.wall * 420; p.face = -p.wall; p.lockDir = p.wall; p.wallLock = 0.2;
      p.buffer = 0; p.jumping = true; p.bounce = false; p.spinAir = false; p.wall = 0; sfx.wall();
      puff(p.x - p.face * 14, p.y - 20, 4);
    }
  }
  if (!J && p.jumping && !p.bounce && p.vy < -380) p.vy = -380;     // short hop when released early
  p.vy += G * dt;
  // wind ninja: glide while holding jump, and ride the updrafts
  if (h.id === 'vitr' && !p.dead) {
    if (J && p.vy > 130 && !p.wall) p.vy = 130;
    for (const v of lv.vents) if (p.x > v.x - 6 && p.x < v.x + v.w + 6 && p.y > v.top && p.y < GROUND + 10) {
      p.vy = Math.max(-640, p.vy - 4600 * dt); p.jumping = false; p.onGround = false;
      if (Math.random() < dt * 20) S.parts.push({ k: 'puff', x: p.x + rand(-14, 14), y: p.y, vx: 0, vy: -200, life: 0.4, max: 0.4, r: 5, col: '#ead6ff' });
    }
  }
  if (p.wall && !p.onGround && p.vy > 150) p.vy = 150;          // wall slide
  if (p.vy > 1100) p.vy = 1100;

  // spin attack
  if (ctl && (p.wantSpin > 0 || held('spin')) && p.cool <= 0) {
    p.spinT = 0.38; p.cool = 0.55; p.wantSpin = 0; sfx.spin();
    if (!p.onGround && !p.spinAir) { p.vy = Math.min(p.vy, -280); p.spinAir = true; }
  }

  if (p.dead) { p.x += p.vx * dt; p.y += p.vy * dt; return; }

  // horizontal move + collisions
  p.x += p.vx * dt;
  if (S.locked) p.x = clamp(p.x, lv.arenaX0 + 20, lv.arenaX1 - 20);
  for (const s of lv.solids) {
    if (!live(s)) continue;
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
  let on = null, ride = null;
  for (const s of lv.solids) {
    if (!live(s)) continue;
    if (p.x + p.w / 2 > s.x && p.x - p.w / 2 < s.x + s.w && p.y - p.h < s.y + s.h && p.y > s.y) {
      if (p.vy >= 0 && p.prevY - 0.5 <= s.y + 1) { p.y = s.y; p.vy = 0; p.onGround = true; on = s; }
      else if (p.vy < 0) { p.y = s.y + s.h + p.h; p.vy = 0; }
    }
  }
  if (p.vy >= 0) for (const pl of lv.plats) {
    if (pl.hidden) continue;
    const top = pl.y, lift = pl.dy < 0 ? -pl.dy : 0;
    if (p.prevY <= top + 0.5 + lift && p.y >= top && p.x + p.w / 2 > pl.x + 4 && p.x - p.w / 2 < pl.x + pl.w - 4) {
      p.y = top; p.vy = 0; p.onGround = true; ride = pl;
    }
  }
  p.ride = ride;
  if (p.onGround) {
    if (!wasGround && p.jumping) puff(p.x, p.y, 3);
    p.jumping = false; p.bounce = false; p.spinAir = false;
  }
  // touching a climbable wall?
  p.wall = 0;
  if (!p.onGround) for (const s of lv.solids) {
    if (!s.grip || !live(s)) continue;
    if (p.y - p.h < s.y + s.h && p.y - 12 > s.y) {
      if (Math.abs(p.x + p.w / 2 - s.x) < 3) p.wall = 1;
      else if (Math.abs(p.x - p.w / 2 - (s.x + s.w)) < 3) p.wall = -1;
    }
  }
  if (p.wall) p.face = -p.wall;
  // remember a safe spot (not at the very edge)
  if (on && (on.kind === 'ground' || on.kind === 'plateau' || on.kind === 'ice') && p.x - on.x > 40 && on.x + on.w - p.x > 40) p.safe = { x: p.x, y: on.y };
  // water and pits
  for (const pool of lv.pools) {
    if (!pool.frozen && p.x > pool.x && p.x < pool.x + pool.w && p.y > GROUND + 24) { fallRescue(true); return; }
  }
  if (p.y > GROUND + 320) { fallRescue(false); return; }

  p.ph += Math.abs(p.vx) * dt * 0.05;

  // crystals
  const cy = p.y - p.h / 2;
  for (const g of lv.gems) {
    if (!g.taken && Math.abs(g.x - p.x) < 30 && Math.abs(g.y - cy) < 40) {
      g.taken = true; S.gems++; S.bank++; sfx.gem(); sparkle(g.x, g.y, 3);
      $('gems').classList.remove('pop'); void $('gems').offsetWidth; $('gems').classList.add('pop');
      if (S.bank >= 20) { S.bank -= 20; if (S.hearts < 5) { S.hearts++; banner('+1 ❤️'); sfx.life(); } }
      updateHud();
    }
  }
  // lanterns (checkpoints)
  for (const c of lv.checks) {
    if (!c.on && p.x > c.x && Math.abs(p.y - c.y) < 60) { c.on = true; S.cp = { x: c.x, y: c.y }; sfx.check(); sparkle(c.x, c.y - 70); }
  }
  // boss arena
  if (!S.locked && S.boss.state === 'wait' && p.x > lv.arenaX0 + 150) {
    S.locked = true; S.cp = { x: lv.arenaX0 + 100, y: GROUND };
    Object.assign(S.boss, { state: 'enter', t: 0, x: lv.arenaX1 + 260, y: GROUND, face: -1 });
    banner(lv.boss.name + '!'); sfx.growl();
  }
}

function enemyBox(e) {
  const s = ENEMY_SIZE[e.type];
  return { l: e.x - s.w / 2, r: e.x + s.w / 2, t: e.y - s.h, b: e.y };
}
function hitEnemy(e, dir) {
  e.hp--; e.hitT = 0.4; e.x += dir * 16; sfx.hit();
  if (e.hp <= 0) {
    e.gone = true;
    const b = enemyBox(e);
    puff(e.x, (b.t + b.b) / 2, 10); sparkle(e.x, (b.t + b.b) / 2, 6);
    // drops a crystal
    S.lv.gems.push({ x: e.x, y: Math.min(b.b - 40, (b.t + b.b) / 2), ph: 0, c: S.heroIdx, drop: true, vy: -380, gy: groundTopAt(S.lv, e.x) ?? e.gy });
  }
}
function spinHits(cx, cy, r) {
  const p = S.p;
  return p.spinT > 0 && Math.hypot(cx - p.x, cy - (p.y - 26)) < r;
}

function updEnemies(dt) {
  const p = S.p, lv = S.lv, cx = S.camX + viewW / 2;
  for (const e of lv.enemies) {
    if (e.gone || Math.abs(e.x - cx) > viewW * 0.5 + 400) continue;
    e.t += dt; e.hitT = Math.max(0, e.hitT - dt);
    if (e.type === 'netopyr') { e.x += e.vx * dt; e.y = e.baseY + Math.sin(e.t * 2.4) * 26; }
    else if (e.type === 'hazec') {
      const dx = p.x - e.x;
      if (!p.dead && Math.abs(dx) < 520 && Math.abs(p.y - e.y) < 260) {
        e.face = dx < 0 ? -1 : 1;
        e.fire -= dt;
        if (e.fire <= 0) {
          const T = 1.0, tx = p.x + p.vx * 0.3, ty = p.y - 30, sy = e.y - 50;
          S.shots.push({ x: e.x + e.face * 14, y: sy, vx: (tx - e.x) / T, vy: (ty - sy) / T - 0.5 * 900 * T, g: 900, kind: e.ammo, r: 9 });
          e.fire = (hard ? 1.9 : 2.6) - lv.n * 0.2; sfx.throw();
        }
      } else e.fire = Math.max(e.fire, 0.8);
    } else e.x += e.vx * dt;
    if (e.x < e.x0) { e.x = e.x0; e.vx = Math.abs(e.vx); }
    if (e.x > e.x1) { e.x = e.x1; e.vx = -Math.abs(e.vx); }
    if (e.vx && e.type !== 'hazec') e.face = Math.sign(e.vx);

    if (p.dead || e.hitT > 0) continue;
    const b = enemyBox(e);
    if (spinHits(e.x, (b.t + b.b) / 2, 62)) { hitEnemy(e, p.x < e.x ? 1 : -1); continue; }
    const pl = p.x - p.w / 2, pr = p.x + p.w / 2, pt = p.y - p.h;
    if (pr > b.l + 4 && pl < b.r - 4 && p.y > b.t + 2 && pt < b.b - 2) {
      const stomp = p.vy > 0 && (p.prevY <= b.t + 20 || p.y < b.t + (b.b - b.t) * 0.55);
      if (stomp && !(hard && e.type === 'bodlak')) {
        hitEnemy(e, p.face);
        p.vy = held('jump') ? -800 : -580; p.jumping = true; p.bounce = true; p.spinAir = false; p.onGround = false;
      } else hurt(e.x);
    }
  }
}

function updShots(dt) {
  const p = S.p;
  for (const s of S.shots) {
    s.vy += s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    const gy = groundTopAt(S.lv, s.x);
    if ((gy != null && s.y + s.r > gy && s.y - s.r < gy + 40) || s.y > GROUND + 400) { s.gone = true; puff(s.x, s.y, 5, s.kind === 'ohen' ? '#ffb43a' : '#ddd'); continue; }
    if (p.dead) continue;
    if (spinHits(s.x, s.y, 56)) { s.gone = true; sfx.ping(); sparkle(s.x, s.y, 4); continue; }
    if (Math.abs(s.x - p.x) < 14 + s.r && s.y > p.y - p.h - s.r && s.y < p.y + s.r * 0.5) { s.gone = true; puff(s.x, s.y, 6); hurt(s.x); }
  }
  S.shots = S.shots.filter(s => !s.gone);
}

// ---------- Boss ----------
function bossBox(b, kind) {
  if (kind === 'drak') {
    if (b.state === 'dizzy') return { l: b.x - 50, r: b.x + 60, t: b.y - 110, b: b.y };
    if (b.state === 'charge') return { l: b.x - 50, r: b.x + 50, t: b.y - 78, b: b.y - 14 };
    return { l: b.x - 46, r: b.x + 46, t: b.y - 110, b: b.y - 20 };
  }
  if (b.state === 'charge') return kind === 'golem' ? { l: b.x - 40, r: b.x + 40, t: b.y - 84, b: b.y } : { l: b.x - 60, r: b.x + 60, t: b.y - 56, b: b.y };
  return { l: b.x - 48, r: b.x + 48, t: b.y - 128, b: b.y };
}
function hitBoss() {
  const b = S.boss;
  b.hp--; b.inv = 0.9; sfx.boss(); puff(b.x, b.y - 60, 10, '#fff');
  if (b.hp <= 0) {
    b.state = 'done'; b.t = 0; S.shots = [];
    for (let i = 0; i < 5; i++) sparkle(b.x + rand(-50, 50), b.y - 60 + rand(-40, 30));
    banner('Vítězství!');
  } else { b.state = 'hop'; b.t = 0; }
}

function updBoss(dt) {
  const b = S.boss, lv = S.lv, p = S.p, cfg = lv.boss;
  if (b.state === 'wait') return;
  const a0 = lv.arenaX0, a1 = lv.arenaX1, fly = cfg.kind === 'drak';
  const AIR = GROUND - 150 + Math.sin(S.t * 2.5) * 12;
  b.t += dt; b.inv = Math.max(0, b.inv - dt); b.armT = Math.max(0, b.armT - dt);
  const go = s => { b.state = s; b.t = 0; };
  const speedUp = lv.n * 50 + (hard ? 60 : 0);
  switch (b.state) {
    case 'enter':
      b.x += (a1 - 170 - b.x) * Math.min(1, dt * 2);
      b.y = fly ? AIR : GROUND;
      if (b.t > 1.6) { go('throw'); b.shots = 0; }
      break;
    case 'throw': {
      b.face = p.x < b.x ? -1 : 1;
      if (fly) { b.y += (AIR - b.y) * Math.min(1, dt * 3); b.x = clamp(b.x + Math.sin(b.t * 1.5) * 30 * dt, a0 + 70, a1 - 70); }
      const n = 3 + Math.floor(lv.n / 2) + (hard ? 1 : 0), gap = hard ? 0.75 : 0.95;
      if (b.shots < n && b.t > 0.6 + b.shots * gap) {
        b.shots++; b.armT = 0.3; sfx.throw();
        const T = fly ? 0.9 : 1.1, sx = b.x + b.face * 50, sy = b.y - (fly ? 90 : 115);
        const tx = p.x + rand(-40, 40), ty = p.y - 26;
        const g = fly ? 500 : 900;
        S.shots.push({ x: sx, y: sy, vx: (tx - sx) / T, vy: (ty - sy) / T - 0.5 * g * T, g, kind: cfg.shot, r: cfg.shot === 'ohen' ? 12 : 13 });
      }
      if (b.shots >= n && b.t > 0.6 + n * gap + 0.6) { go('windup'); sfx.growl(); }
      break;
    }
    case 'windup':
      b.dir = b.x > (a0 + a1) / 2 ? -1 : 1; b.face = b.dir;
      if (fly) b.y += (GROUND - b.y) * Math.min(1, dt * 3);
      if (b.t > 0.75) go('charge');
      break;
    case 'charge':
      b.x += b.dir * (360 + speedUp) * dt;
      if (fly) b.y = GROUND;
      if ((b.dir < 0 && b.x < a0 + 70) || (b.dir > 0 && b.x > a1 - 70)) {
        b.x = clamp(b.x, a0 + 70, a1 - 70); go('dizzy'); b.y = GROUND;
        sfx.boom(); S.shake = 0.4; puff(b.x + b.dir * 40, GROUND - 40, 12, '#ddd');
      }
      break;
    case 'dizzy':
      if (b.t > (hard ? 1.9 : 2.8)) go('hop');
      break;
    case 'hop': {
      const k = Math.min(1, b.t / 0.9);
      b.y = fly ? GROUND + (AIR - GROUND) * k : GROUND - Math.sin(k * PI) * 90;
      if (k >= 1) { go('throw'); b.shots = 0; }
      break;
    }
    case 'done':
      b.y += (GROUND - b.y) * Math.min(1, dt * 3);
      if (b.t > 1.2 && !b.burst) {
        b.burst = true; puff(b.x, b.y - 60, 20, '#fff');
        for (let i = 0; i < 8; i++) sparkle(b.x + rand(-60, 60), b.y - 60 + rand(-50, 40));
        sfx.win();
      }
      if (b.t > 3 && S.mode === 'play') showEnd('clear');
      return;
  }
  if (p.dead || b.state === 'enter') return;
  const bx = bossBox(b, cfg.kind);
  const hitSpin = p.spinT > 0 && p.x + 60 > bx.l && p.x - 60 < bx.r && p.y - 26 + 50 > bx.t && p.y - 26 - 50 < bx.b;
  const touching = p.x + p.w / 2 > bx.l && p.x - p.w / 2 < bx.r && p.y > bx.t && p.y - p.h < bx.b;
  const stomp = touching && p.vy > 0 && p.prevY <= bx.t + 22;
  if (b.state === 'dizzy' && b.inv <= 0 && (hitSpin || stomp)) {
    hitBoss();
    if (stomp || !p.onGround) { p.vy = -760; p.jumping = true; p.bounce = true; p.spinAir = false; }
    p.vx = (p.x < b.x ? -1 : 1) * 260;
    return;
  }
  if (!touching) return;
  if (stomp) { p.vy = -720; p.jumping = true; p.bounce = true; p.spinAir = false; sfx.ping(); }
  else if (b.state === 'charge' || b.state === 'throw' || b.state === 'windup') hurt(b.x);
  else { p.x += (p.x < b.x ? -1 : 1) * 4; }
}

function updParts(dt) {
  for (const q of S.parts) {
    q.life -= dt; q.x += q.vx * dt || 0; q.y += q.vy * dt || 0;
    if (q.k === 'puff') { q.vx *= 0.9; q.vy *= 0.9; }
    if (q.k === 'flame') q.vy -= 60 * dt;
  }
  S.parts = S.parts.filter(q => q.life > 0);
  // dropped crystals pop up and land
  if (S.lv) for (const g of S.lv.gems) if (g.drop && g.vy != null) {
    g.vy += 1400 * dt; g.y += g.vy * dt;
    if (g.y > g.gy - 34 && g.vy > 0) { g.y = g.gy - 34; g.vy = null; }
  }
}

function updateCam(dt, snap) {
  const lv = S.lv, p = S.p;
  const bottom = isTouch ? GROUND + 110 / scale : GROUND + 95;
  let tx, ty;
  if (p) {
    S.lead = (S.lead || 0) + (clamp(p.vx * 0.35, -viewW * 0.14, viewW * 0.14) - (S.lead || 0)) * Math.min(1, dt * 2);
    tx = p.x - viewW * 0.42 + S.lead;
    tx = clamp(tx, -200, lv.end - viewW);
    if (S.locked) {
      const aw = lv.arenaX1 - lv.arenaX0;
      tx = viewW >= aw ? (lv.arenaX0 + lv.arenaX1) / 2 - viewW / 2 : clamp(tx, lv.arenaX0, lv.arenaX1 - viewW);
    }
    ty = Math.min(p.y - p.h - viewH * 0.3, bottom - viewH);
    if (S.locked) ty = Math.min(GROUND - 300 - 80, bottom - viewH);
  } else {
    tx = S.camX + 70 * dt; if (tx > lv.arenaX0 - viewW - 200) tx = 0;
    ty = bottom - viewH;
  }
  if (snap) { S.camX = tx; S.camY = ty; }
  else { S.camX += (tx - S.camX) * Math.min(1, dt * 7); S.camY += (ty - S.camY) * Math.min(1, dt * 5); }
}

function update(dt) {
  S.t += dt;
  const zt = zoomTarget();
  if (Math.abs(zt - scale) > 1e-4) setScale(scale + (zt - scale) * Math.min(1, dt * 3));
  S.shake = Math.max(0, S.shake - dt);
  if (S.mode === 'play') {
    updGates(dt);
    updPlayer(dt);
    updEnemies(dt);
    updShots(dt);
    updBoss(dt);
    if (S.p.dead) { S.overT -= dt; if (S.overT <= 0) showEnd('over'); }
  }
  if (S.mode === 'play' || S.mode === 'menu') { updParts(dt); updateCam(dt, false); }
}

// ---------- Render: background ----------
function mountains(par, slot, base, hMin, hMax, col, seed, snow) {
  const off = S.camX * par;
  const i0 = Math.floor(off / slot) - 2, i1 = i0 + Math.ceil(viewW / slot) + 4;
  for (let i = i0; i < i1; i++) {
    const a = hash(i * 13.1 + seed), b = hash(i * 7.7 + seed * 3);
    const cx = i * slot - off + b * slot * 0.4, top = base - hMin - a * (hMax - hMin), hw = slot * (0.8 + b * 0.5);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(cx - hw, base + 400); ctx.lineTo(cx, top); ctx.lineTo(cx + hw, base + 400); ctx.fill();
    if (snow) {
      const D = base + 400 - top, f = 0.16;
      ctx.fillStyle = snow;
      ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + hw * f, top + D * f); ctx.lineTo(cx + hw * 0.05, top + D * f * 0.7);
      ctx.lineTo(cx - hw * 0.06, top + D * f); ctx.lineTo(cx - hw * f, top + D * f * 0.8); ctx.closePath(); ctx.fill();
    }
  }
}
function bamboo(par, slot, base, col, seed) {
  const off = S.camX * par;
  const i0 = Math.floor(off / slot) - 1, i1 = i0 + Math.ceil(viewW / slot) + 3;
  for (let i = i0; i < i1; i++) {
    const a = hash(i * 9.3 + seed), b = hash(i * 3.1 + seed);
    const x = i * slot - off + a * slot * 0.6, w = 10 + b * 6;
    ctx.fillStyle = col; ctx.fillRect(x, -200, w, base + 600);
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    for (let y = base - 60 - b * 60; y > -200; y -= 70) ctx.fillRect(x - 1, y, w + 2, 4);
    ctx.fillStyle = col;
    for (let y = base - 120 - a * 80; y > 0; y -= 150) {
      ctx.beginPath(); ctx.ellipse(x + w + 14, y, 18, 5, -0.4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x - 12, y + 30, 16, 5, 0.4, 0, TAU); ctx.fill();
    }
  }
}
function pines(par, slot, base, col, seed) {
  const off = S.camX * par;
  const i0 = Math.floor(off / slot) - 1, i1 = i0 + Math.ceil(viewW / slot) + 3;
  for (let i = i0; i < i1; i++) {
    const a = hash(i * 9.3 + seed), b = hash(i * 3.1 + seed);
    const x = i * slot - off + a * slot * 0.5, hgt = 120 + b * 90;
    ctx.fillStyle = col;
    for (let k = 0; k < 3; k++) {
      const y = base - hgt + k * hgt * 0.28, w = 26 + k * 16;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + hgt * 0.42); ctx.lineTo(x - w, y + hgt * 0.42); ctx.fill();
    }
    ctx.fillRect(x - 5, base - 20, 10, 400);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath(); ctx.moveTo(x, base - hgt); ctx.lineTo(x + 12, base - hgt + 22); ctx.lineTo(x - 12, base - hgt + 22); ctx.fill();
  }
}
function pagodas(par, slot, base, col, seed) {
  const off = S.camX * par;
  const i0 = Math.floor(off / slot) - 1, i1 = i0 + Math.ceil(viewW / slot) + 3;
  for (let i = i0; i < i1; i++) {
    const a = hash(i * 9.3 + seed), b = hash(i * 3.1 + seed);
    const x = i * slot - off + a * slot * 0.4;
    ctx.fillStyle = col;
    if (b < 0.45) {                                    // pagoda
      const fl = 2 + Math.floor(a * 3);
      let y = base;
      for (let k = 0; k < fl; k++) {
        const w = 60 - k * 12;
        ctx.fillRect(x - w * 0.6, y - 40, w * 1.2, 40);
        ctx.beginPath(); ctx.moveTo(x - w - 14, y - 34); ctx.quadraticCurveTo(x - w * 0.4, y - 46, x, y - 62); ctx.quadraticCurveTo(x + w * 0.4, y - 46, x + w + 14, y - 34); ctx.fill();
        ctx.fillStyle = 'rgba(255,200,90,.55)'; ctx.fillRect(x - 8, y - 30, 16, 14); ctx.fillStyle = col;
        y -= 52;
      }
      ctx.fillRect(x - 2, y - 30, 4, 30);
      ctx.fillRect(x - 40, base, 80, 400);
    } else {                                          // rounded tree
      ctx.beginPath(); ctx.arc(x, base - 60 - b * 40, 40 + b * 20, 0, TAU); ctx.fill();
      ctx.fillRect(x - 6, base - 60, 12, 400);
    }
  }
}

function drawBackground(th) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(DPR * scale, 0, 0, DPR * scale, 0, 0);
  const gS = GROUND - S.camY;
  const t = S.t;
  if (th.kind === 'noc') {
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 60; i++) {
      const sx = (((i * 137.5 - S.camX * 0.04) % (viewW + 40)) + viewW + 40) % (viewW + 40) - 20, sy = (i * 71) % (viewH * 0.6);
      const tw = 1 + Math.sin(t * 2 + i) * 0.6;
      ctx.fillRect(sx, sy, tw * 1.6, tw * 1.6);
    }
    ell(ctx, viewW * 0.8, 70, 36, 36, '#fff6c9', 0);
    ell(ctx, viewW * 0.8 - 8, 64, 8, 6, 'rgba(220,210,160,.6)', 0);
    mountains(0.08, 260, gS - 60, 80, 200, th.far, 3, null);
    pagodas(0.3, 260, gS - 10, th.mid, 5);
  } else {
    ell(ctx, viewW * 0.82, 70, 40, 40, '#fff59a', 0);
    for (let i = 0; i < 4; i++) {
      const span = viewW + 300;
      const cx = (((i * 420 - S.camX * 0.08 - t * 8) % span) + span) % span - 150, cy = 40 + (i * 53) % 90;
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (const [dx, dy, r] of [[0, 0, 22], [24, -10, 28], [50, 0, 20], [26, 8, 20]]) { ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, TAU); ctx.fill(); }
    }
    if (th.kind === 'les') {
      mountains(0.08, 240, gS - 40, 100, 220, th.far, 1, null);
      bamboo(0.35, 90, gS + 20, th.mid, 2);
    } else {
      mountains(0.08, 240, gS - 30, 150, 280, th.far, 1, '#fff');
      pines(0.35, 120, gS + 30, th.mid, 2);
      // falling snow
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 40; i++) {
        const sx = ((((i * 97.3 + Math.sin(t + i) * 20 - S.camX * 0.5) % (viewW + 20)) + viewW + 20) % (viewW + 20)) - 10;
        const sy = ((i * 53 + t * (30 + i % 5 * 8)) % (viewH + 20)) - 10;
        ctx.beginPath(); ctx.arc(sx, sy, 2 + (i % 3), 0, TAU); ctx.fill();
      }
    }
  }
}

// ---------- Render: world ----------
function drawDeco(d, th) {
  const c = ctx;
  c.save(); c.translate(d.x, d.y);
  if (d.type === 'c') {                    // rock
    ell(c, 0, -10, 20, 13, th.kind === 'hory' ? '#c8d4e8' : '#9a9aa8', 3);
    ell(c, -6, -14, 6, 3, 'rgba(255,255,255,.5)', 0);
  } else if (th.kind === 'les') {
    if (d.type === 'a') {                  // bamboo shoots
      for (const [dx, hh] of [[-8, 60 + d.v * 30], [6, 80 + d.v * 40]]) {
        rrect(c, dx - 5, -hh, 10, hh, 4); c.fillStyle = '#7fcf5a'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
        for (let y = -20; y > -hh + 8; y -= 22) line(c, dx - 5, y, dx + 5, y, 2);
      }
      ell(c, 12, -70 - d.v * 30, 12, 4, '#5cc24a', 2);
    } else {                               // flower bush
      ell(c, 0, -14, 22, 16, '#3f9f3f', 3);
      for (let i = 0; i < 4; i++) ell(c, -12 + i * 8, -22 + (i % 2) * 8, 3.5, 3.5, ['#ff6fa8', '#ffd21f'][i % 2], 1.5);
    }
  } else if (th.kind === 'hory') {
    if (d.type === 'a') {                  // little snowy pine
      poly(c, [0, -80, 22, -24, -22, -24], '#3f7a6a', 3);
      poly(c, [0, -80, 10, -54, -10, -54], '#fff', 2);
      rrect(c, -4, -24, 8, 24, 2); c.fillStyle = '#7a4a2a'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    } else {                               // snowman-ish mound
      ell(c, 0, -14, 22, 14, '#fff', 3);
    }
  } else {
    if (d.type === 'a') {                  // stone lantern
      rrect(c, -6, -40, 12, 40, 2); c.fillStyle = '#8a82a8'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
      rrect(c, -12, -58, 24, 18, 3); c.fill(); c.stroke();
      ell(c, 0, -49, 5, 5, '#ffd36a', 0);
      poly(c, [-18, -58, 0, -72, 18, -58], '#6a6290', 2.5);
    } else {
      ell(c, 0, -16, 20, 16, '#3a2f6a', 3);
    }
  }
  c.restore();
}

function drawSolid(s, th, bottom, x0, x1) {
  const c = ctx;
  const bot = Math.min(s.y + s.h, bottom);
  if (s.kind === 'pillar') {
    rrect(c, s.x, s.y, s.w, s.h, 6); c.fillStyle = '#c9a25a'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    for (let y = s.y + 30; y < s.y + s.h - 10; y += 40) line(c, s.x + 2, y, s.x + s.w - 2, y, 3, '#8a6a2a');
    line(c, s.x + 12, s.y + 6, s.x + 12, s.y + s.h - 6, 2, 'rgba(255,255,255,.4)');
    return;
  }
  if (s.kind === 'bramble') return;
  if (s.kind === 'ice') return;
  const sx0 = Math.max(s.x, x0), sx1 = Math.min(s.x + s.w, x1);
  c.fillStyle = th.dirt; c.fillRect(s.x, s.y, s.w, bot - s.y);
  // stones in the dirt
  c.fillStyle = th.dirt2;
  for (let i = 0; i < s.w / 40; i++) {
    const px = s.x + 20 + i * 40 + hash(s.seed + i) * 14;
    if (px < sx0 - 20 || px > sx1 + 20) continue;
    for (let yy = s.y + 40 + hash(s.seed * 2 + i) * 30; yy < bot; yy += 70) { c.beginPath(); c.ellipse(px, yy, 9, 6, 0, 0, TAU); c.fill(); }
  }
  c.lineWidth = 3; c.strokeStyle = INK;
  c.beginPath();
  if (s.joinL) c.moveTo(s.x, s.y); else { c.moveTo(s.x, bot); c.lineTo(s.x, s.y); }
  c.lineTo(s.x + s.w, s.y);
  if (!s.joinR) c.lineTo(s.x + s.w, bot);
  c.stroke();
  // grass / snow cap with a scalloped edge
  c.fillStyle = th.grass;
  c.beginPath(); c.moveTo(s.x - 4, s.y - 3); c.lineTo(s.x + s.w + 4, s.y - 3); c.lineTo(s.x + s.w + 4, s.y + 10);
  for (let xx = s.x + s.w + 4; xx > s.x - 4; xx -= 16) c.quadraticCurveTo(xx - 8, s.y + 20, xx - 16, s.y + 10);
  c.closePath(); c.fill();
  c.lineWidth = 3; c.strokeStyle = th.grassDark; c.stroke();
  // climbable bamboo face
  if (s.grip) {
    const top = s.y + 14;
    rrect(c, s.x - 2, top, 16, bot - top, 4); c.fillStyle = '#c9a25a'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    for (let y = top + 30; y < bot; y += 40) line(c, s.x, y, s.x + 12, y, 3, '#8a6a2a');
  }
}

function drawPool(pool, th, bottom) {
  const c = ctx, t = S.t, top = GROUND + 22;
  c.fillStyle = th.water; c.globalAlpha = 0.85;
  c.fillRect(pool.x, top, pool.w, bottom - top);
  c.globalAlpha = 1;
  c.beginPath(); c.moveTo(pool.x, top);
  for (let xx = pool.x; xx <= pool.x + pool.w; xx += 10) c.lineTo(xx, top + Math.sin(xx * 0.05 + t * 3) * 3);
  c.lineWidth = 3; c.strokeStyle = '#e8f6ff'; c.stroke();
  if (pool.frozen) {
    const w = pool.w * pool.freezeT;
    rrect(c, pool.x, GROUND, w, 30, 4); c.fillStyle = '#d8f1ff'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.8)';
    for (let xx = pool.x + 20; xx < pool.x + w - 20; xx += 70) { c.save(); c.translate(xx, GROUND + 14); c.rotate(-0.5); c.fillRect(-14, -2, 28, 4); c.restore(); }
    c.fillStyle = 'rgba(160,210,255,.5)'; c.fillRect(pool.x, GROUND + 30, w, 14);
  }
}

function drawSign(x, y, h) {
  const c = ctx;
  line(c, x, y, x, y - 54, 6); line(c, x, y, x, y - 54, 3, '#9a6a3a');
  ell(c, x, y - 70, 22, 22, '#fff8e0', 3);
  ell(c, x, y - 70, 17, 17, h.col, 2.5);
  emblem(c, h.id, x, y - 70, 1.1, h.light, 1.6);
}

function drawGate(g, th) {
  const c = ctx, t = S.t;
  if (g.hero >= 0 && g.sign != null) drawSign(g.sign, GROUND, HEROES[g.hero]);
  if (g.type === 'bramble') {
    const s = g.solid;
    if (s.gone) { ell(c, s.x + 32, GROUND - 4, 40, 7, '#3a3030', 0); return; }
    const burn = g.done ? Math.min(1, g.t / 0.55) : 0;
    c.save();
    c.globalAlpha = 1 - burn * 0.6;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      const bx = s.x + 8 + i * 10;
      c.moveTo(bx, GROUND);
      for (let y = GROUND; y > s.y; y -= 20) c.lineTo(bx + Math.sin(y * 0.06 + i * 2) * 14, y);
      c.lineWidth = 9; c.strokeStyle = INK; c.stroke(); c.lineWidth = 5.5; c.strokeStyle = burn ? '#5a3a2a' : '#4f7a2a'; c.stroke();
    }
    c.fillStyle = '#f4ecd8';
    for (let i = 0; i < 26; i++) {
      const tx = s.x + hash(i * 3.3) * s.w, ty = s.y + hash(i * 7.1) * s.h, d = hash(i) > 0.5 ? 1 : -1;
      c.beginPath(); c.moveTo(tx, ty - 3); c.lineTo(tx + d * 9, ty); c.lineTo(tx, ty + 3); c.closePath(); c.fill(); c.lineWidth = 1.5; c.strokeStyle = INK; c.stroke();
    }
    for (let i = 0; i < 5; i++) ell(c, s.x + hash(i * 5.5) * s.w, s.y + 20 + hash(i * 2.2) * (s.h - 40), 5, 5, '#c23a6a', 2);
    c.restore();
    if (g.done && Math.random() < 0.9) {
      S.parts.push({ k: 'flame', x: s.x + rand(0, s.w), y: s.y + rand(0, s.h), vx: rand(-20, 20), vy: rand(-120, -60), life: 0.5, max: 0.5, r: rand(8, 16) });
    }
  } else if (g.type === 'lift') {
    const pl = g.lift;
    // frame + pulley
    const fx0 = pl.x - 8, fx1 = pl.x + pl.w + 8, ft = LEDGE - 70;
    line(c, fx0, GROUND, fx0, ft, 7); line(c, fx0, GROUND, fx0, ft, 3.5, '#9a6a3a');
    line(c, fx0 - 6, ft, fx1, ft, 7); line(c, fx0 - 6, ft, fx1, ft, 3.5, '#9a6a3a');
    const mx = pl.x + pl.w / 2;
    ell(c, mx, ft + 8, 10, 10, '#c8c8d8', 3);
    c.save(); c.translate(mx, ft + 8); c.rotate(pl.y * 0.05); line(c, -7, 0, 7, 0, 2.5); c.restore();
    line(c, mx, ft + 18, mx, pl.y - 30, 3); line(c, pl.x + 10, pl.y, mx, pl.y - 30, 2.5); line(c, pl.x + pl.w - 10, pl.y, mx, pl.y - 30, 2.5);
    // platform
    rrect(c, pl.x, pl.y, pl.w, 18, 4); c.fillStyle = '#e0a84a'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    for (let xx = pl.x + 22; xx < pl.x + pl.w - 6; xx += 22) line(c, xx, pl.y + 2, xx, pl.y + 16, 2, '#9a6a2a');
    // generator
    const gx = g.x;
    rrect(c, gx - 26, GROUND - 52, 52, 52, 8); c.fillStyle = pl.on ? '#ffe680' : '#9aa3b5'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
    emblem(c, 'blesk', gx, GROUND - 28, 1.4, pl.on ? '#ffd21f' : '#6a7080', 2);
    line(c, gx + 26, GROUND - 20, pl.x - 8, GROUND - 20, 3, pl.on ? '#ffd21f' : '#555');
    if (pl.on && Math.floor(t * 8) % 3 === 0) {
      c.beginPath(); c.moveTo(gx - 10, GROUND - 58); c.lineTo(gx - 4, GROUND - 70); c.lineTo(gx + 2, GROUND - 62); c.lineTo(gx + 8, GROUND - 76);
      c.lineWidth = 3; c.strokeStyle = '#fff59a'; c.stroke();
    }
  } else if (g.type === 'vine') {
    const px = g.x;
    // stem growing up from the pot
    if (g.done) {
      const k = Math.min(1, g.growT / 1.1), topY = GROUND - 40 - k * 250;
      c.beginPath(); c.moveTo(px, GROUND - 30);
      for (let y = GROUND - 30; y >= topY; y -= 8) c.lineTo(px + Math.sin((GROUND - y) * 0.025) * 34 - 6, y);
      c.lineWidth = 12; c.strokeStyle = INK; c.stroke(); c.lineWidth = 8; c.strokeStyle = '#3f9f3f'; c.stroke();
    } else {
      line(c, px, GROUND - 30, px, GROUND - 46, 5); line(c, px, GROUND - 30, px, GROUND - 46, 2.5, '#5cc24a');
      ell(c, px + 6, GROUND - 48, 7, 3.5, '#7fdc5a', 2);
    }
    rrect(c, px - 22, GROUND - 34, 44, 34, 6); c.fillStyle = '#d0643a'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    rrect(c, px - 26, GROUND - 40, 52, 10, 4); c.fill(); c.stroke();
    for (const l of g.leaves) {
      if (l.hidden) continue;
      c.beginPath(); c.moveTo(l.x - 6, l.y + 4); c.quadraticCurveTo(l.x + l.w / 2, l.y - 16, l.x + l.w + 6, l.y + 4); c.quadraticCurveTo(l.x + l.w / 2, l.y + 22, l.x - 6, l.y + 4);
      c.fillStyle = '#5cc24a'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      line(c, l.x, l.y + 4, l.x + l.w, l.y + 4, 2, '#2f8a2f');
    }
  } else if (g.type === 'wind') {
    const v = g.vent;
    rrect(c, v.x, GROUND - 14, v.w, 14, 4); c.fillStyle = '#8a82a8'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    for (let xx = v.x + 14; xx < v.x + v.w - 6; xx += 14) line(c, xx, GROUND - 12, xx, GROUND - 2, 2);
    c.save(); c.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const len = GROUND - v.top;
      const yy = GROUND - ((t * 160 + i * len / 9) % len), xx = v.x + 14 + (i * 37) % (v.w - 28) + Math.sin(t * 4 + i) * 6;
      c.globalAlpha = 0.55 * Math.min(1, (yy - v.top) / 60);
      line(c, xx, yy, xx + Math.sin(t * 6 + i) * 6, yy - 26, 4, '#f3e8ff');
    }
    c.restore();
  }
}

function drawLantern(ch, t) {
  const c = ctx, x = ch.x, y = ch.y;
  line(c, x, y, x, y - 86, 6); line(c, x, y, x, y - 86, 3, '#6a4a3a');
  line(c, x, y - 84, x + 22, y - 84, 4);
  const sw = Math.sin(t * 2 + x) * 0.08;
  c.save(); c.translate(x + 22, y - 84); c.rotate(sw);
  line(c, 0, 0, 0, 8, 2);
  if (ch.on) { c.globalAlpha = 0.35 + Math.sin(t * 5) * 0.08; ell(c, 0, 24, 28, 28, '#ffd36a', 0); c.globalAlpha = 1; }
  ell(c, 0, 24, 13, 16, ch.on ? '#ff5a3a' : '#9aa3b5', 3);
  line(c, -12, 24, 12, 24, 1.5, 'rgba(0,0,0,.35)');
  if (ch.on) ell(c, 0, 24, 5, 7, '#ffe680', 0);
  c.restore();
}

function drawGem(g, t) {
  const c = ctx, h = HEROES[g.c];
  const k = Math.max(0.3, Math.abs(Math.cos(t * 3 + g.ph)));
  const y = g.y + Math.sin(t * 2.5 + g.ph) * 4;
  c.save(); c.translate(g.x, y); c.scale(k, 1);
  c.globalAlpha = 0.3; ell(c, 0, 0, 16, 16, '#fff8c0', 0); c.globalAlpha = 1;
  poly(c, [0, -14, 10, -3, 0, 14, -10, -3], h.col, 3);
  poly(c, [0, -14, 10, -3, 0, -1, -10, -3], h.light, 0);
  c.restore();
}

function drawHint(p, t) {
  if (S.want < 0 && !S.wantSpin) return;
  const c = ctx, bx = p.x + 30, by = p.y - 112 + Math.sin(t * 4) * 3;
  ell(c, p.x + 12, p.y - 66, 3.5, 3.5, '#fff', 2.5);
  ell(c, p.x + 20, p.y - 78, 5, 5, '#fff', 2.5);
  ell(c, bx, by, 27, 25, '#fff', 3);
  if (S.want >= 0) {
    c.save(); c.translate(bx, by + 2); c.scale(1.05, 1.05);
    ninjaHead(c, HEROES[S.want], -2, 0, t, false, 0);
    c.restore();
  } else {
    const h = hero();
    c.save(); c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      c.beginPath(); c.ellipse(bx, by + 10 - i * 7, 6 + i * 4, 3, 0, t * 12 + i, t * 12 + i + PI * 1.4);
      c.lineWidth = 3; c.strokeStyle = i % 2 ? h.col : h.dark; c.stroke();
    }
    c.restore();
  }
}

function drawWorld() {
  const lv = S.lv, th = lv.theme, t = S.t;
  const x0 = S.camX - 140, x1 = S.camX + viewW + 140;
  const sh = S.shake > 0 ? Math.sin(t * 90) * 6 * S.shake : 0;
  ctx.setTransform(DPR * scale, 0, 0, DPR * scale, (-S.camX + sh) * DPR * scale, -S.camY * DPR * scale);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const bottom = S.camY + viewH + 10;

  for (const pool of lv.pools) if (pool.x < x1 && pool.x + pool.w > x0) drawPool(pool, th, bottom);
  for (const d of lv.deco) if (d.x > x0 && d.x < x1) drawDeco(d, th);
  for (const s of lv.solids) {
    if (s.gone || s.kind === 'wall' || s.x > x1 || s.x + s.w < x0) continue;
    drawSolid(s, th, bottom, x0, x1);
  }
  for (const pl of lv.plats) {
    if (pl.kind !== 'stone' || pl.x > x1 || pl.x + pl.w < x0) continue;
    rrect(ctx, pl.x, pl.y, pl.w, 22, 8); ctx.fillStyle = th.kind === 'hory' ? '#c8d4e8' : '#a8a0b8'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    rrect(ctx, pl.x + 4, pl.y - 3, pl.w - 8, 8, 4); ctx.fillStyle = th.grass; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = th.grassDark; ctx.stroke();
  }
  for (const g of lv.gates) if (g.x > x0 - 300 && g.x < x1 + 300) drawGate(g, th);
  for (const c of lv.checks) if (c.x > x0 && c.x < x1) drawLantern(c, t);
  for (const g of lv.gems) if (!g.taken && g.x > x0 && g.x < x1) drawGem(g, t);
  for (const e of lv.enemies) if (!e.gone && e.x > x0 && e.x < x1) drawEnemy(ctx, e, e.t);
  const b = S.boss;
  if (b && b.state !== 'wait' && !(b.state === 'done' && b.t > 1.2)) drawBoss(ctx, b, t, lv.boss);
  for (const s of S.shots) drawShot(ctx, s, t);

  const p = S.p;
  if (p) {
    if (!(p.inv > 0 && !p.dead && Math.floor(p.t * 14) % 2)) {
      let mode = 'stand';
      if (p.dead || p.hurtT > 0) mode = 'hurt';
      else if (p.spinT > 0) mode = 'spin';
      else if (p.wall && !p.onGround) mode = 'wall';
      else if (!p.onGround && hero().id === 'vitr' && held('jump') && p.vy >= 120) mode = 'glide';
      else if (!p.onGround) mode = p.vy < 0 ? 'jump' : 'fall';
      else if (Math.abs(p.vx) > 15) mode = 'run';
      drawNinja(ctx, hero(), p.x, p.y, { face: p.face, t: p.t, mode, ph: p.ph });
    }
    if (!p.dead && S.mode === 'play') drawHint(p, t);
  }
  // particles
  for (const q of S.parts) {
    const a = q.life / q.max;
    ctx.globalAlpha = a;
    if (q.k === 'puff') { ell(ctx, q.x, q.y, q.r * (1.6 - a * 0.6), q.r * (1.6 - a * 0.6), q.col, 0); }
    else if (q.k === 'spark') { starPath(ctx, q.x, q.y, 6, 2.5); ctx.fillStyle = '#fff59a'; ctx.fill(); }
    else if (q.k === 'flame') { ell(ctx, q.x, q.y, q.r * a, q.r * a * 1.3, '#ff7a1a', 0); ell(ctx, q.x, q.y + 2, q.r * a * 0.5, q.r * a * 0.6, '#ffe14d', 0); }
    ctx.globalAlpha = 1;
  }
  // boss health
  if (S.locked && b && b.hp > 0 && b.state !== 'wait') {
    ctx.setTransform(DPR * scale, 0, 0, DPR * scale, 0, 0);
    const bw = 30 * b.max, bx = viewW / 2 - bw / 2, by = 96;
    for (let i = 0; i < b.max; i++) {
      heartPath(ctx, bx + 15 + i * 30, by + 4, 1.1); ctx.fillStyle = i < b.hp ? '#7b3fbf' : '#bbb'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = INK; ctx.stroke();
    }
  }
}

function render() {
  if (!S.lv) return;
  drawBackground(S.lv.theme);
  drawWorld();
}

function renderPreviews() {
  previews.forEach((c, i) => {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 200, 200);
    c.setTransform(2.6, 0, 0, 2.6, 0, 0);
    ell(c, 38, 71, 20, 4, 'rgba(0,0,0,.12)', 0);
    const ph = (S.t * 0.6 + i * 0.37) % 3;
    drawNinja(c, HEROES[i], 36, 70, { face: 1, t: S.t + i, mode: ph < 0.35 ? 'spin' : 'run', ph: S.t * 9 + i });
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

// debug hook for automated screenshots (harmless for players)
window.__nindzove = { S, startGame, startLevel, switchHero };
})();
