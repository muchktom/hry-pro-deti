'use strict';
// Ptačí hlídka – záchranné mise ptačích kadetů. Plain canvas + DOM overlays, no libraries.
(() => {
const D = window.PH;
const { INK, TAU, BIRDS, BIRD_BY_VEHICLE } = D;
const FONT = "'Baloo 2', 'Comic Sans MS', 'Chalkboard SE', system-ui, sans-serif";

const MISSIONS = [
  { id: 'kote', animal: 'kote', vehicle: 'boat', target: 'searock',
    text: 'Kotě uvízlo na skále v moři!', hint: 'Kotě je na moři. Kdo jezdí po vodě?', saved: 'Hurá! Kotě je v bezpečí!' },
  { id: 'zelva', animal: 'zelva', vehicle: 'sub', target: 'net',
    text: 'Želvička se zamotala do sítě pod vodou!', hint: 'Želvička je hluboko pod vodou. Kdo se umí potápět?', saved: 'Hurá! Želvička je volná!' },
  { id: 'kuzle', animal: 'kuzle', vehicle: 'plane', target: 'peak',
    text: 'Kůzlátko nemůže slézt z vysoké skály!', hint: 'Skála je moc vysoko. Kdo umí létat?', saved: 'Hurá! Kůzlátko je zachráněné!' },
  { id: 'kure', animal: 'kure', vehicle: 'car', target: 'stump',
    text: 'Kuřátko se ztratilo v lese!', hint: 'Do lesa vede cesta. Kdo jezdí po cestě?', saved: 'Hurá! Kuřátko jsme našli!' },
  { id: 'chobotnicka', animal: 'chobotnicka', vehicle: 'sub', target: 'cave',
    text: 'Chobotničku zavalil kámen v jeskyni pod mořem!', hint: 'Jeskyně je pod vodou. Kdo se umí potápět?', saved: 'Hurá! Chobotnička je volná!' },
  { id: 'pejsek', animal: 'pejsek', vehicle: 'boat', target: 'rowboat',
    text: 'Pejsek odplul na lodičce bez vesel!', hint: 'Lodička je na moři. Kdo jezdí po vodě?', saved: 'Hurá! Pejsek je zachráněný!' },
  { id: 'medvidek', animal: 'medvidek', vehicle: 'plane', target: 'snowpeak',
    text: 'Medvídek je na vrcholku zasněžené hory!', hint: 'Vrcholek je moc vysoko. Kdo umí létat?', saved: 'Hurá! Medvídek je v bezpečí!' },
  { id: 'zajicek', animal: 'zajicek', vehicle: 'car', target: 'meadow',
    text: 'Zajíček zůstal sám na louce za kopci!', hint: 'Na louku vede cesta. Kdo jezdí po cestě?', saved: 'Hurá! Zajíček jede s námi domů!' },
];
const SCENE = { plane: 'sky', car: 'road', boat: 'sea', sub: 'deep' };
const INTRO = {
  plane: 'Drž prst na obrazovce a letadlo stoupá. Pusť a klesá. Sbírej hvězdičky!',
  car: 'Klepni a auto vyskočí přes kámen. Sbírej hvězdičky!',
  boat: 'Ukaž prstem, kam má člun plout. Vyhni se skalám!',
  sub: 'Táhni prstem nahoru a dolů a ponorka pluje za ním.',
};
const INTRO_SHORT = { plane: 'Drž = nahoru', car: 'Klepni = skok', boat: 'Ukaž, kam plout', sub: 'Táhni nahoru a dolů' };
const LEN = 9400, SPEED = 300, VS = 0.85;
const HB = { plane: [60, 20], car: [56, 30], boat: [62, 18], sub: [60, 30] };
const OB = { cloud: [40, 0], rock: [26, 1], log: [24, 1], searock: [30, 1], buoy: [24, 1], jelly: [26, 0] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = (a, b) => a + Math.random() * (b - a);

// ---------- DOM, sizing ----------
const $ = id => document.getElementById(id);
const cv = $('game'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, scale = 1, VW = 800, VH = 540, rotated = false;
const inset = { l: 0, r: 0, t: 0 };
let isTouch = matchMedia('(pointer: coarse)').matches;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const iw = window.innerWidth, ih = window.innerHeight;
  rotated = isTouch && ih > iw;   // phone held upright: draw everything turned 90°
  document.body.classList.toggle('rot', rotated);
  W = rotated ? ih : iw; H = rotated ? iw : ih;
  const rs = document.documentElement.style;
  rs.setProperty('--rw', W + 'px'); rs.setProperty('--rh', H + 'px');
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  scale = Math.min(W / 800, H / 540);
  VW = W / scale; VH = H / scale;
  const cs = getComputedStyle(document.documentElement), px = n => parseFloat(cs.getPropertyValue(n)) || 0;
  inset.l = (rotated ? px('--sat') : px('--sal')) / scale;
  inset.r = (rotated ? px('--sab') : px('--sar')) / scale;
  inset.t = (rotated ? px('--sar') : px('--sat')) / scale;
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 150));
resize();

function tryLandscape() {
  if (!isTouch || !rotated) return;
  const el = document.documentElement, fs = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fs || document.fullscreenElement) return;
  try {
    Promise.resolve(fs.call(el, { navigationUI: 'hide' }))
      .then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'))
      .catch(() => {});
  } catch (e) { /* the rotated layout still works */ }
}

// ---------- save ----------
const SAVE_KEY = 'ptaci-hlidka';
const save = { badges: [], sound: true };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* storage blocked */ }
save.badges = (save.badges || []).filter(id => MISSIONS.some(m => m.id === id));
function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* storage blocked */ } }

// ---------- sound & voice ----------
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
}
function tone(f1, f2, dur, type = 'square', vol = 0.06, delay = 0) {
  if (!AC || !save.sound) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  tap: () => tone(600, 900, 0.08, 'triangle', 0.06),
  star: n => { const f = 880 + Math.min(n, 10) * 60; tone(f, f * 1.5, 0.1, 'triangle', 0.06); },
  bonk: () => { tone(240, 90, 0.25, 'square', 0.05); tone(120, 60, 0.2, 'triangle', 0.08); },
  jump: () => tone(300, 720, 0.18, 'square', 0.04),
  siren: () => [0, 1, 2].forEach(i => { tone(660, 880, 0.22, 'square', 0.035, i * 0.5); tone(880, 660, 0.22, 'square', 0.035, i * 0.5 + 0.25); }),
  nope: () => { tone(330, 300, 0.14, 'triangle', 0.08); tone(260, 220, 0.2, 'triangle', 0.08, 0.14); },
  go: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.12, 'square', 0.045, i * 0.08)),
  pop: () => { tone(300, 1400, 0.14, 'triangle', 0.08); tone(1400, 900, 0.1, 'triangle', 0.05, 0.12); },
  yay: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, 0.16, 'square', 0.045, i * 0.12)),
  badge: () => [784, 988, 1175, 1568, 2093].forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.07, i * 0.09)),
  wave: () => { tone(500, 800, 0.1, 'triangle', 0.05); tone(800, 1100, 0.1, 'triangle', 0.04, 0.08); },
};

const hasSpeech = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
let voice = null, voicesKnown = false;
function pickVoice() {
  if (!hasSpeech) return;
  const vs = speechSynthesis.getVoices();
  if (vs.length) { voicesKnown = true; voice = vs.find(v => /^cs/i.test(v.lang)) || null; }
}
if (hasSpeech) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function say(text, queue = false) {
  if (!hasSpeech || !save.sound) return;
  if (voicesKnown && !voice) return;   // no Czech voice: better silent than mangled
  try {
    if (!queue) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'cs-CZ'; if (voice) u.voice = voice;
    u.rate = 0.95; u.pitch = 1.15;
    speechSynthesis.speak(u);
  } catch (e) { /* speech unavailable */ }
}
function hush() { if (hasSpeech) try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } }

function refreshSoundButtons() {
  document.querySelectorAll('.sndBtn').forEach(b => {
    b.textContent = b.dataset.short ? (save.sound ? '🔊' : '🔇') : (save.sound ? '🔊 Zvuk zapnutý' : '🔇 Zvuk vypnutý');
    b.setAttribute('aria-pressed', String(save.sound));
  });
}
document.querySelectorAll('.sndBtn').forEach(b => b.addEventListener('click', () => {
  audio(); save.sound = !save.sound; store(); refreshSoundButtons();
  if (!save.sound) hush(); else sfx.tap();
}));
refreshSoundButtons();

// ---------- state ----------
const S = { mode: 'title', t: 0, paused: false, mi: 0, lastMi: -1, base: null, ch: null, shake: 0, greeted: false, toldAlarm: false,
  newBadge: null, newBadgeT: 0, doneT: 0 };
let P = null;
const ptr = { down: false, id: null, x: 0, y: 0 };
const keys = { up: false, down: false };

function setMode(m) {
  S.mode = m;
  $('title').classList.toggle('hidden', m !== 'title');
  $('baseBar').classList.toggle('hidden', m !== 'base');
  $('btnPause').classList.toggle('hidden', m !== 'play');
  $('btnBack').classList.toggle('hidden', m !== 'choose');
  $('done').classList.toggle('hidden', m !== 'done');
  $('pause').classList.add('hidden'); S.paused = false;
  ptr.down = false;
}

// ---------- base ----------
function newBase(ringAt) { return { t: 0, ring: false, ringAt, siren: 0, sirens: 0, wave: [0, 0, 0, 0] }; }
S.base = newBase(99);
function enterBase() {
  setMode('base');
  S.base = newBase(S.greeted ? 1.6 : 4.2);
  if (!S.greeted) { S.greeted = true; say('Ahoj kadete! Vítej na základně Ptačí hlídky.'); }
}
function baseLayout() {
  const deckY = VH - 108, tx = Math.max(VW * 0.3, inset.l + 150);
  const cabB = deckY - 150, cabT = cabB - 130;
  const bw = 336, bh = 196;
  return {
    deckY, tx, cabB, cabT,
    alarm: { x: tx, y: (cabT + cabB) / 2 + 6, r: 54 },
    birds: BIRDS.map((b, i) => ({ x: VW * (0.13 + i * 0.245) + (i === 0 ? inset.l * 0.5 : 0), y: deckY - 52 })),
    board: { x: VW - 26 - bw - inset.r, y: 30 + inset.t * 0.5, w: bw, h: bh },
  };
}
function updateBase(dt) {
  const B = S.base;
  B.t += dt; B.wave = B.wave.map(w => Math.max(0, w - dt));
  S.newBadgeT = Math.max(0, S.newBadgeT - dt);
  if (S.mode !== 'base') return;
  if (!B.ring && B.t > B.ringAt) {
    B.ring = true; B.siren = 0;
    if (!S.toldAlarm) { S.toldAlarm = true; say('Poplach! Někdo potřebuje pomoc. Klepni na červený zvonek.', true); }
  }
  if (B.ring && B.sirens < 3) { B.siren -= dt; if (B.siren <= 0) { sfx.siren(); B.siren = 6; B.sirens++; } }
}
function czBadges(n) { return n === 1 ? 'odznak' : n >= 2 && n <= 4 ? 'odznaky' : 'odznaků'; }
function baseTap(p) {
  const L = baseLayout(), a = L.alarm;
  if (Math.hypot(p.x - a.x, p.y - a.y) < a.r * 1.35) { sfx.tap(); enterChoose(); return; }
  for (let i = 0; i < 4; i++) {
    const b = L.birds[i];
    if (Math.abs(p.x - b.x) < 62 && p.y > b.y - 90 && p.y < L.deckY + 50) {
      S.base.wave[i] = 1.2; sfx.wave(); say(BIRDS[i].intro); return;
    }
  }
  const bd = L.board;
  if (p.x > bd.x && p.x < bd.x + bd.w && p.y > bd.y && p.y < bd.y + bd.h) {
    const n = save.badges.length;
    sfx.tap();
    say(n === MISSIONS.length ? 'Máš všechny odznaky! Jsi opravdový kadet.'
      : `Tady sbíráš odznaky za záchrany. Máš ${n === 0 ? 'zatím žádný' : n} ${n === 0 ? 'odznak' : czBadges(n)} z osmi.`);
  }
}

// ---------- choose a cadet ----------
function pickMission() {
  const all = MISSIONS.map((_, i) => i);
  let pool = all.filter(i => !save.badges.includes(MISSIONS[i].id));
  if (!pool.length) pool = all;
  if (pool.length > 1) pool = pool.filter(i => i !== S.lastMi);
  const i = pool[Math.floor(Math.random() * pool.length)];
  S.lastMi = i; return i;
}
function enterChoose() {
  S.mi = pickMission();
  setMode('choose');
  S.ch = { t: 0, wrong: 0, shakes: [0, 0, 0, 0], chosen: -1, chosenT: 0 };
  sfx.siren();
  say(MISSIONS[S.mi].text + ' Kdo pomůže?');
}
function chooseLayout() {
  const bw = Math.min(150, (VW - 100) / 4), bh = bw * 1.08, gap = Math.min(28, (VW - 4 * bw) / 5);
  const total = 4 * bw + 3 * gap, x0 = (VW - total) / 2, by = VH - bh - 22;
  const btns = BIRDS.map((b, i) => ({ x: x0 + i * (bw + gap), y: by, w: bw, h: bh }));
  const textY = by - 32;
  const ch = Math.min(330, textY - 30 - 20), cw = Math.min(VW - 60 - inset.l - inset.r, ch * 2.1, 700);
  const card = { x: (VW - cw) / 2, y: 20, w: cw, h: ch };
  return { btns, textY, card, speaker: { x: card.x + card.w - 38, y: card.y + 38, r: 30 } };
}
function chooseTap(p) {
  const ch = S.ch, L = chooseLayout(), m = MISSIONS[S.mi];
  if (ch.chosen >= 0) return;
  const c = L.card;
  if (p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h) { sfx.tap(); say(m.text + ' Kdo pomůže?'); return; }
  L.btns.forEach((r, i) => {
    if (p.x > r.x - 8 && p.x < r.x + r.w + 8 && p.y > r.y - 12 && p.y < r.y + r.h + 10) pickBird(i);
  });
}
function pickBird(i) {
  const ch = S.ch, m = MISSIONS[S.mi];
  if (!ch || ch.chosen >= 0) return;
  if (BIRDS[i].vehicle === m.vehicle) { ch.chosen = i; ch.chosenT = 0; sfx.go(); say(BIRDS[i].go); }
  else { ch.shakes[i] = 0.6; ch.wrong++; sfx.nope(); say(m.hint); }
}
function updateChoose(dt) {
  const ch = S.ch;
  ch.t += dt; ch.shakes = ch.shakes.map(s => Math.max(0, s - dt));
  if (ch.chosen >= 0) { ch.chosenT += dt; if (ch.chosenT > 1.4) startPlay(); }
}

// ---------- play ----------
const vehX = () => Math.max(VW * 0.24, inset.l + 110);
const laneYs = () => [VH * 0.56, VH * 0.71, VH * 0.86];
function groundAt(wx) {
  const amp = clamp((wx - 400) / 600, 0, 1) * clamp((LEN - 250 - wx) / 700, 0, 1);
  return VH - 110 - amp * (30 * Math.sin(wx / 240) + 12 * Math.sin(wx / 87 + 1));
}
function targetY(m, h) {
  switch (m.target) {
    case 'searock': return h * 0.71 - 64;
    case 'rowboat': return h * 0.71 - 14;
    case 'net': case 'cave': return h - 44;
    case 'peak': case 'snowpeak': return h * 0.5;
    case 'stump': return h - 150;
    default: return h - 106;
  }
}
function objY(o) {
  if (o.lane != null) return laneYs()[o.lane];
  if (o.gnd) return groundAt(o.x) + (o.dy || 0);
  return o.ny * VH;
}
function genObjects(kind) {
  const out = [];
  let x = 950;
  while (x < LEN - 900) {
    const r = Math.random();
    if (kind === 'plane') {
      if (r < 0.55) {
        const ny = R(0.2, 0.62);
        out.push({ t: 'cloud', x, ny });
        const sy = ny < 0.42 ? ny + 0.24 : ny - 0.24;
        for (let k = -1; k <= 1; k++) out.push({ t: 'star', x: x + k * 70, ny: sy });
      } else {
        const cy = R(0.28, 0.58);
        for (let k = 0; k < 5; k++) out.push({ t: 'star', x: x + k * 65, ny: cy - Math.sin(k / 4 * Math.PI) * 0.14 });
      }
      x += R(430, 620);
    } else if (kind === 'car') {
      if (r < 0.72) {
        out.push({ t: Math.random() < 0.5 ? 'rock' : 'log', x, gnd: true });
        out.push({ t: 'star', x: x - 95, gnd: true, dy: -66 }, { t: 'star', x, gnd: true, dy: -160 }, { t: 'star', x: x + 95, gnd: true, dy: -66 });
      } else {
        for (let k = 0; k < 4; k++) out.push({ t: 'star', x: x + k * 70, gnd: true, dy: -52 });
      }
      x += R(540, 740);
    } else if (kind === 'boat') {
      const free = Math.floor(Math.random() * 3);
      const blocked = [0, 1, 2].filter(l => l !== free);
      const two = r < 0.35;
      const bl = two ? blocked : [blocked[Math.floor(Math.random() * 2)]];
      bl.forEach(l => out.push({ t: Math.random() < 0.6 ? 'searock' : 'buoy', x: x + R(-20, 20), lane: l }));
      for (let k = 0; k < 3; k++) out.push({ t: 'star', x: x - 60 + k * 70, lane: free, dy: 0 });
      x += R(500, 680);
    } else {
      if (r < 0.65) {
        const ny = R(0.24, 0.72);
        out.push({ t: 'jelly', x, ny });
        const sy = ny < 0.48 ? ny + 0.25 : ny - 0.25;
        for (let k = -1; k <= 2; k++) out.push({ t: 'star', x: x + k * 66, ny: sy });
      } else {
        const cy = R(0.3, 0.7);
        for (let k = 0; k < 5; k++) out.push({ t: 'star', x: x + k * 62, ny: cy + Math.sin(k / 2) * 0.08 });
      }
      x += R(440, 600);
    }
  }
  return out;
}
function startPlay() {
  const m = MISSIONS[S.mi], kind = m.vehicle;
  P = { m, b: BIRD_BY_VEHICLE[kind], kind, dist: 0, spd: 0, y: 0, vy: 0, lane: 1, ty: VH * 0.45, jy: 0, jvy: 0, ground: true, jumpBuf: 0,
    inv: 0, slow: 0, stars: 0, objs: genObjects(kind), fx: [], phase: 'go', rt: 0, tilt: 0, spin: 0,
    freed: 0, aboard: false, jumpT: -1, exitX: 0, introT: 0, streak: 0, streakT: 0, happyT: 0 };
  if (kind === 'plane') P.y = VH * 0.4;
  else if (kind === 'boat') P.y = laneYs()[1] - 8;
  else if (kind === 'sub') P.y = P.ty;
  else P.y = groundAt(vehX()) - 46;
  setMode('play');
  say(INTRO[kind], true);
}

function burst(x, y, kind, n) {
  for (let i = 0; i < n; i++) {
    const a = R(0, TAU), v = R(80, 260);
    P.fx.push({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (kind === 'heart' ? 120 : 60), life: 0, max: R(0.6, 1.1), rot: R(0, TAU),
      col: ['#ff5d5d', '#ffd21f', '#2f86ff', '#1fb88e', '#ff7fb0'][i % 5] });
  }
}
function updateFx(dt) {
  if (!P) return;
  for (const f of P.fx) {
    f.life += dt; f.x += f.vx * dt; f.y += f.vy * dt;
    f.vy += (f.kind === 'heart' ? -40 : 380) * dt; f.vx *= 0.98; f.rot += dt * 4;
  }
  P.fx = P.fx.filter(f => f.life < f.max);
}

function rescueY() {
  const T = targetY(P.m, VH);
  if (P.kind === 'plane') return T - 84;
  if (P.kind === 'sub') return VH - 140;
  if (P.kind === 'boat') return laneYs()[1] - 8;
  return groundAt(P.dist + vehX()) - 46;
}

function updatePlay(dt) {
  const vx = vehX(), k = P.kind;
  P.introT += dt;
  P.inv = Math.max(0, P.inv - dt); P.slow = Math.max(0, P.slow - dt * 0.8); P.happyT = Math.max(0, P.happyT - dt);
  P.streakT -= dt; if (P.streakT <= 0) P.streak = 0;
  for (const o of P.objs) if (o.hitT > 0) o.hitT -= dt;

  if (P.phase === 'go') {
    const stopAt = LEN - vx - 200, rem = stopAt - P.dist;
    let want = SPEED * (1 - 0.55 * P.slow);
    if (rem < 450) want *= Math.max(0.35, Math.sqrt(rem / 450));
    P.spd += (want - P.spd) * Math.min(1, dt * (P.introT < 2 ? 1.2 : 3));
    P.dist = Math.min(stopAt, P.dist + P.spd * dt);
    if (stopAt - P.dist < 1) { P.phase = 'rescue'; P.rt = 0; P.spd = 0; }
  }
  P.spin += P.spd * dt / 18;

  // ---- steering ----
  const go = P.phase === 'go';
  if (k === 'plane') {
    if (go) {
      const hold = ptr.down || keys.up;
      P.vy = clamp(P.vy + (hold ? -1300 : 800) * dt, -340, 300);
      P.y += P.vy * dt;
      const lo = 80 + inset.t, hi = VH - 150;
      if (P.y < lo) { P.y = lo; P.vy = Math.max(0, P.vy); }
      if (P.y > hi) { P.y = hi; P.vy = Math.min(0, P.vy); }
      P.tilt = clamp(P.vy / 900, -0.35, 0.35);
    } else { P.y += (rescueY() - P.y) * Math.min(1, dt * 3); P.tilt *= 0.9; }
  } else if (k === 'car') {
    P.jumpBuf -= dt;
    if (go && P.jumpBuf > 0 && P.ground) { P.jvy = -740; P.ground = false; P.jumpBuf = 0; sfx.jump(); }
    if (!P.ground) {
      P.jvy += 1800 * dt; P.jy += P.jvy * dt;
      if (P.jy >= 0) { P.jy = 0; P.jvy = 0; P.ground = true; burst(vx - 30, P.y + 40, 'puff', 4); }
    }
    const wx = P.dist + vx;
    P.y = groundAt(wx) - 46 + P.jy;
    const slope = Math.atan2(groundAt(wx + 30) - groundAt(wx - 30), 60);
    P.tilt += ((P.ground ? slope : -0.12) - P.tilt) * Math.min(1, dt * 8);
  } else if (k === 'boat') {
    const L = laneYs();
    if (go && ptr.down) {
      let best = 0; L.forEach((y, i) => { if (Math.abs(ptr.y - y) < Math.abs(ptr.y - L[best])) best = i; });
      P.lane = best;
    }
    if (!go) P.lane = 1;
    const ty = L[P.lane] - 8;
    P.tilt = clamp((ty - P.y) / 400, -0.2, 0.2);
    P.y += (ty - P.y) * Math.min(1, dt * 9);
  } else {
    const lo = VH * 0.16 + inset.t, hi = VH - 100;
    if (go) {
      if (ptr.down) P.ty = ptr.y;
      if (keys.up) P.ty -= 320 * dt;
      if (keys.down) P.ty += 320 * dt;
    } else P.ty = rescueY();
    P.ty = clamp(P.ty, lo, hi);
    P.tilt = clamp((P.ty - P.y) / 600, -0.25, 0.25);
    P.y += (P.ty - P.y) * Math.min(1, dt * 4);
  }

  // ---- collisions ----
  if (go) {
    const [hx, hy] = HB[k];
    for (const o of P.objs) {
      if (o.got) continue;
      const sx = o.x - P.dist;
      if (Math.abs(sx - vx) > 200) continue;
      if (o.t === 'star') {
        const dx = (sx - vx) / (hx + 24), dy = (objY(o) - P.y) / (hy + 28);
        if (dx * dx + dy * dy < 1) {
          o.got = true; P.stars++; P.streak++; P.streakT = 1.2; P.happyT = 0.5;
          sfx.star(P.streak); burst(sx, objY(o), 'spark', 6);
        }
      } else if (P.inv <= 0 && !o.hitDone) {
        const [r, base] = OB[o.t];
        const cy = objY(o) - (base ? r * 0.7 : 0);
        const dx = (sx - vx) / (hx * 0.8 + r * 0.8), dy = (cy - P.y) / (hy * 0.8 + r * 0.8);
        if (dx * dx + dy * dy < 1) {
          o.hitT = 0.6; o.hitDone = true; P.inv = 1.2; P.slow = 1; S.shake = 0.3; sfx.bonk();
          burst((sx + vx) / 2, (cy + P.y) / 2, 'puff', 6);
          if (k === 'car' && P.ground) { P.jvy = -320; P.ground = false; }
          if (k === 'plane') P.vy = cy < P.y ? 200 : -200;
        }
      }
    }
  }

  // ---- rescue ----
  if (P.phase === 'rescue') {
    P.rt += dt;
    const T = { x: LEN - P.dist, y: targetY(P.m, VH) };
    if (P.rt > 0.8 && P.freed === 0) { P.freed = 0.001; sfx.pop(); burst(T.x, T.y - 30, 'spark', 12); }
    if (P.freed > 0 && P.freed < 1) P.freed = Math.min(1, P.freed + dt * 1.6);
    if (P.rt > 1.4 && P.jumpT < 0) { P.jumpT = 0; sfx.jump(); }
    if (P.jumpT >= 0 && !P.aboard) {
      P.jumpT += dt;
      if (P.jumpT >= 0.75) { P.aboard = true; sfx.yay(); say(P.m.saved); burst(vx, P.y - 50, 'heart', 8); burst(vx, P.y - 50, 'conf', 18); }
    }
    if (P.aboard && P.rt > 3.2) { P.spd = Math.min(420, P.spd + dt * 500); P.exitX += P.spd * dt; }
    if (P.rt > 4.6) showDone();
  }
  updateFx(dt);
}

function showDone() {
  const m = P.m, isNew = !save.badges.includes(m.id);
  if (isNew) { save.badges.push(m.id); store(); S.newBadge = m.id; S.newBadgeT = 8; }
  const all = save.badges.length === MISSIONS.length;
  $('doneTitle').textContent = isNew && all ? 'Všechny odznaky!' : 'Zachráněno!';
  $('doneText').textContent = isNew ? (all ? 'Jsi opravdový kadet Ptačí hlídky!' : 'Nový odznak na nástěnku!') : 'Skvělá práce, kadete!';
  $('doneStars').textContent = String(P.stars);
  S.doneT = 0;
  setMode('done');
  if (isNew) { sfx.badge(); if (all) say('Máš všechny odznaky! Jsi opravdový kadet Ptačí hlídky!', true); }
}

// ---------- drawing helpers ----------
function txt(c, s, x, y, size, color = '#fff', align = 'center', maxW = 1e9) {
  let sz = size;
  c.font = `800 ${sz}px ${FONT}`;
  while (c.measureText(s).width > maxW && sz > 14) { sz -= 1; c.font = `800 ${sz}px ${FONT}`; }
  c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = Math.max(4, sz * 0.24); c.strokeStyle = INK; c.strokeText(s, x, y);
  c.fillStyle = color; c.fillText(s, x, y);
}
const blinkAt = (t, i) => (t * 0.7 + i * 0.37) % 4 < 0.1;

function drawAlarm(c, a, t, ring) {
  const p = ring ? 1 + Math.sin(t * 8) * 0.06 : 1;
  if (ring) { c.globalAlpha = 0.3 + 0.25 * Math.sin(t * 8); D.circ(c, a.x, a.y, a.r * 1.4 * p, '#ffe14a'); c.globalAlpha = 1; }
  D.circ(c, a.x, a.y + 7, a.r * p, '#a51f1f', 4.5);
  D.circ(c, a.x, a.y, a.r * p, '#ff3b3b', 4.5);
  D.ell(c, a.x - a.r * 0.35, a.y - a.r * 0.45, a.r * 0.28, a.r * 0.15, 'rgba(255,255,255,.55)', 0, -0.5);
  c.save(); c.translate(a.x, a.y + 2); c.scale(p * a.r / 54, p * a.r / 54);
  c.rotate(ring ? Math.sin(t * 16) * 0.25 : 0);
  D.circ(c, 0, 24, 7, '#ffe14a', 3.5);
  c.beginPath(); c.moveTo(-24, 16); c.quadraticCurveTo(-22, -26, 0, -28); c.quadraticCurveTo(22, -26, 24, 16);
  c.lineTo(30, 22); c.lineTo(-30, 22); c.closePath(); D.paint(c, '#ffe14a', 4);
  D.circ(c, 0, -30, 5, '#ffe14a', 3);
  c.restore();
  if (ring) {
    c.lineWidth = 5; c.strokeStyle = '#fff'; c.lineCap = 'round';
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const rr = a.r + 16 + k * 14 + (t * 30 % 10);
      c.globalAlpha = 0.8 - k * 0.3;
      c.beginPath(); c.arc(a.x, a.y, rr, s < 0 ? Math.PI * 0.85 : -Math.PI * 0.15, s < 0 ? Math.PI * 1.15 : Math.PI * 0.15); c.stroke();
    }
    c.globalAlpha = 1;
  }
}

function drawBoard(c, bd, t) {
  D.rr(c, bd.x, bd.y + 6, bd.w, bd.h, 18, '#7a4b25', 4.5);
  D.rr(c, bd.x, bd.y, bd.w, bd.h, 18, '#b97a45', 4.5);
  D.rr(c, bd.x + 12, bd.y + 12, bd.w - 24, bd.h - 24, 12, '#f6e6c4', 3);
  for (const [x, y] of [[bd.x + 12, bd.y + 12], [bd.x + bd.w - 12, bd.y + 12], [bd.x + 12, bd.y + bd.h - 12], [bd.x + bd.w - 12, bd.y + bd.h - 12]]) D.circ(c, x, y, 5, '#8d93a0', 2.5);
  MISSIONS.forEach((m, i) => {
    const cx = bd.x + 54 + (i % 4) * 76, cy = bd.y + 56 + Math.floor(i / 4) * 84;
    const isNew = S.newBadge === m.id && S.newBadgeT > 0;
    let r = 29;
    if (isNew) { r *= 1 + Math.abs(Math.sin(t * 5)) * 0.15; }
    D.drawBadge(c, m, cx, cy, r, save.badges.includes(m.id), t);
  });
}

function drawBase(t) {
  const c = ctx, L = baseLayout(), B = S.base, w = VW, h = VH, { tx, cabT, cabB, deckY } = L;
  D.skyGrad(c, w, h, '#74cdff', '#e3f6ff');
  D.sun(c, w * 0.56, 76, t);
  for (let i = 0; i < 4; i++) D.cloud(c, D.wrap(i * 360 + t * 12, w + 300) - 150, 70 + (i % 2) * 70, 0.8 + (i % 3) * 0.15);
  // sea
  const g = c.createLinearGradient(0, deckY - 30, 0, h); g.addColorStop(0, '#4cc3ff'); g.addColorStop(1, '#1677d6');
  c.fillStyle = g; c.fillRect(-2, deckY - 30, w + 4, h - deckY + 32);
  D.line(c, [-2, deckY - 30, w + 2, deckY - 30], 3.5);
  c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    const x = D.wrap(i * 97 - t * 18, w + 80) - 40, y = deckY - 14 + (i % 3) * 40;
    c.beginPath(); c.arc(x, y, 12, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke();
  }
  // tower
  for (const s of [-1, 1]) D.tube(c, [tx + s * 58, cabB, tx + s * 72, deckY + 4], 13, '#b97a45');
  D.line(c, [tx - 62, cabB + 40, tx + 66, deckY - 10], 5, '#8f5a2c'); D.line(c, [tx + 62, cabB + 40, tx - 66, deckY - 10], 5, '#8f5a2c');
  for (const s of [-1, 1]) D.line(c, [tx + s * 18, cabB, tx + s * 18, deckY], 5);
  for (let y = cabB + 22; y < deckY; y += 26) D.line(c, [tx - 18, y, tx + 18, y], 4);
  D.rr(c, tx - 90, cabT, 180, cabB - cabT, 18, '#fff4dc', 4.5);
  D.rr(c, tx - 90, cabB - 22, 180, 22, 8, '#2f86ff', 4);
  for (let i = 0; i < 4; i++) D.rr(c, tx - 90 + 8 + i * 43, cabB - 18, 36, 14, 4, ['#ffc61a', '#ee4b3f', '#1fb88e', '#2f86ff'][i]);
  // beacon
  D.line(c, [tx, cabT - 44, tx, cabT - 64], 6);
  if (B.ring) {
    c.save(); c.translate(tx, cabT - 78); c.rotate(t * 5); c.globalAlpha = 0.35; c.fillStyle = '#ffe14a';
    for (const s of [0, Math.PI]) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 150, s - 0.22, s + 0.22); c.closePath(); c.fill(); }
    c.restore(); c.globalAlpha = 1;
  }
  D.poly(c, [tx - 106, cabT + 8, tx, cabT - 46, tx + 106, cabT + 8], '#ee4b3f', 4.5);
  D.circ(c, tx, cabT - 78, 15, B.ring && Math.sin(t * 12) > 0 ? '#ff3b3b' : '#ffd21f', 4);
  drawAlarm(c, L.alarm, t, B.ring);
  // deck
  for (let x = 30; x < w; x += 150) D.rr(c, x, deckY + 18, 16, h - deckY, 4, '#8f5a2c', 3.5);
  D.rr(c, -10, deckY, w + 20, 24, 6, '#c98b4e', 4);
  for (let x = 60; x < w; x += 70) D.line(c, [x, deckY + 4, x, deckY + 20], 2.5, '#8f5a2c');
  drawBoard(c, L.board, t);
  // cadets
  L.birds.forEach((p, i) => {
    const b = BIRDS[i], wv = B.wave[i];
    const hop = wv > 0 ? Math.abs(Math.sin(wv * 8)) * 16 : 0;
    c.globalAlpha = 0.2; D.ell(c, p.x, deckY + 2, 40, 7, INK); c.globalAlpha = 1;
    c.save(); c.translate(p.x, p.y - hop + Math.sin(t * 2 + i) * 1.5); c.scale(1.15, 1.15);
    D.drawBird(c, b.id, { flap: wv > 0 ? Math.sin(wv * 18) * 0.5 + 0.5 : 0, blink: blinkAt(t, i), happy: wv > 0, lookX: 0.2 });
    c.restore();
    c.font = `800 20px ${FONT}`;
    const tw = c.measureText(b.name).width + 24;
    D.rr(c, p.x - tw / 2, deckY + 32, tw, 30, 15, b.color, 3.5);
    txt(c, b.name, p.x, deckY + 48, 20);
  });
}

function drawChoose(t) {
  const c = ctx, L = chooseLayout(), m = MISSIONS[S.mi], ch = S.ch;
  c.fillStyle = 'rgba(20,24,50,.55)'; c.fillRect(-2, -2, VW + 4, VH + 4);
  // mission picture
  const cd = L.card, k = cd.h / 540, sw = cd.w / k;
  c.save(); D.rr(c, cd.x, cd.y + 7, cd.w, cd.h, 24, INK);
  D.rrPath(c, cd.x, cd.y, cd.w, cd.h, 24); c.clip();
  c.translate(cd.x, cd.y); c.scale(k, k);
  D.drawScene(c, SCENE[m.vehicle], t * 20, sw, 540, t);
  c.save(); c.translate(sw * 0.5, targetY(m, 540) + (m.target.includes('peak') ? 60 : 0)); c.scale(1.6, 1.6);
  D.drawTarget(c, m, t, { freed: 0 }, () => { c.save(); c.scale(0.85, 0.85); D.drawAnimal(c, m.animal, t, 'scared'); c.restore(); });
  c.restore(); c.restore();
  D.rr(c, cd.x, cd.y, cd.w, cd.h, 24, null, 5);
  // speaker
  const sp = L.speaker;
  D.circ(c, sp.x, sp.y, sp.r, '#fff', 4);
  c.save(); c.translate(sp.x - 4, sp.y);
  D.poly(c, [-12, -7, -4, -7, 6, -15, 6, 15, -4, 7, -12, 7], INK);
  c.lineWidth = 3.5; c.strokeStyle = INK; c.lineCap = 'round';
  for (const r of [10, 17]) { c.beginPath(); c.arc(6, 0, r, -0.7, 0.7); c.stroke(); }
  c.restore();
  // alarm label
  txt(c, m.text, VW / 2, L.textY, 30, '#fff', 'center', VW - 40);
  // cadet buttons
  L.btns.forEach((r, i) => {
    const b = BIRDS[i], correct = b.vehicle === m.vehicle;
    const shake = ch.shakes[i];
    const hint = correct && ch.chosen < 0 && (ch.wrong > 0 || ch.t > 9);
    let dx = shake > 0 ? Math.sin(shake * 40) * 8 : 0, dy = hint ? -Math.abs(Math.sin(ch.t * 5)) * 10 : 0, sc = 1;
    if (ch.chosen === i) { sc = 1 + Math.min(ch.chosenT, 0.25) * 0.6; dy = -Math.abs(Math.sin(ch.chosenT * 9)) * 14; }
    c.save();
    if (ch.chosen >= 0 && ch.chosen !== i) c.globalAlpha = 0.45;
    c.translate(r.x + r.w / 2 + dx, r.y + r.h / 2 + dy); c.scale(sc, sc);
    const hw = r.w / 2, hh = r.h / 2;
    if (hint || ch.chosen === i) { c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8); D.rr(c, -hw - 10, -hh - 10, r.w + 20, r.h + 26, 30, '#fff59a'); c.globalAlpha = 1; }
    D.rr(c, -hw, -hh + 7, r.w, r.h, 24, b.dark, 4);
    D.rr(c, -hw, -hh, r.w, r.h, 24, b.soft, 4);
    c.beginPath(); D.rrPath(c, -hw + 5, -hh + 5, r.w - 10, r.h - 10, 19); c.lineWidth = 5; c.strokeStyle = b.color; c.stroke();
    const kk = r.w / 150;
    c.save(); c.translate(-r.w * 0.1, -r.h * 0.1); c.scale(kk * 0.88, kk * 0.88);
    D.drawBird(c, b.id, { sad: shake > 0, happy: ch.chosen === i, flap: ch.chosen === i ? Math.sin(ch.chosenT * 20) * 0.5 + 0.5 : 0, blink: blinkAt(t, i + 2) });
    c.restore();
    c.save(); c.translate(r.w * 0.2, r.h * 0.3); c.scale(kk * 0.36, kk * 0.36);
    D.drawVehicle(c, b.vehicle, b, { t, face: {} });
    c.restore();
    c.restore();
  });
}

function drawFx(c) {
  for (const f of P.fx) {
    const a = 1 - f.life / f.max;
    c.globalAlpha = Math.max(0, a);
    if (f.kind === 'spark') D.drawStar(c, f.x, f.y, 8, f.rot);
    else if (f.kind === 'puff') D.circ(c, f.x, f.y, 10 + (1 - a) * 12, '#fff');
    else if (f.kind === 'heart') {
      c.save(); c.translate(f.x, f.y); c.scale(1.2, 1.2);
      c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-14, -4, -8, -16, 0, -8); c.bezierCurveTo(8, -16, 14, -4, 0, 6);
      D.paint(c, '#ff5d8f', 2.5); c.restore();
    } else { c.save(); c.translate(f.x, f.y); c.rotate(f.rot); c.fillStyle = f.col; c.fillRect(-5, -3, 10, 6); c.restore(); }
  }
  c.globalAlpha = 1;
}

function drawPlay(t) {
  const c = ctx, vx = vehX(), k = P.kind;
  D.drawScene(c, SCENE[k], P.dist, VW, VH, t, { ground: groundAt });
  // place to rescue
  const T = { x: LEN - P.dist, y: targetY(P.m, VH) };
  if (T.x < VW + 260) {
    c.save(); c.translate(T.x, T.y);
    D.drawTarget(c, P.m, t, { freed: P.freed }, () => {
      if (P.jumpT >= 0) return;
      c.save(); D.drawAnimal(c, P.m.animal, t, P.freed > 0 ? 'happy' : 'scared'); c.restore();
    });
    c.restore();
  }
  // stars and obstacles; on the sea, nearer lanes are drawn over the boat
  const front = [];
  for (const o of P.objs) {
    const sx = o.x - P.dist;
    if (sx < -120 || sx > VW + 120) continue;
    if (k === 'boat' && objY(o) > P.y + 12) { front.push(o); continue; }
    drawObj(c, o, sx, t);
  }
  // vehicle
  c.save(); c.translate(vx + P.exitX, P.y + (k === 'boat' ? Math.sin(t * 3) * 3 : k === 'sub' ? Math.sin(t * 2) * 4 : 0));
  c.rotate(P.tilt); c.scale(VS, VS);
  if (P.inv > 0 && Math.floor(P.inv * 12) % 2 === 0) c.globalAlpha = 0.55;
  D.drawVehicle(c, k, P.b, { t, spin: P.spin, moving: P.spd > 30, passenger: P.aboard ? P.m.animal : null,
    face: { happy: P.aboard || P.happyT > 0, sad: P.inv > 0.6, lookX: 0.8 } });
  c.restore();
  for (const o of front) drawObj(c, o, o.x - P.dist, t);
  // animal hopping aboard
  if (P.jumpT >= 0 && !P.aboard) {
    const u = Math.min(1, P.jumpT / 0.75), seat = { plane: [-36, -10], car: [-50, -12], boat: [-52, -8], sub: [0, -54] }[k];
    const x0 = T.x, y0 = T.y, x1 = vx + seat[0] * VS, y1 = P.y + seat[1] * VS;
    const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - Math.sin(u * Math.PI) * 110, s = 1 + (0.62 * VS - 1) * u;
    c.save(); c.translate(x, y); c.scale(s, s); D.drawAnimal(c, P.m.animal, t, 'happy'); c.restore();
  }
  drawFx(c);
  drawHud(c, t);
}
function drawObj(c, o, sx, t) {
  if (o.t === 'star') { if (!o.got) D.drawStar(c, sx, objY(o) + Math.sin(t * 3 + o.x) * 4, 17, Math.sin(t * 2 + o.x) * 0.3); return; }
  const bob = o.t === 'jelly' ? Math.sin(t * 2 + o.x) * 6 : o.t === 'cloud' ? Math.sin(t * 1.5 + o.x) * 3 : 0;
  c.save(); c.translate(sx, objY(o) + bob);
  if (o.hitT > 0) c.rotate(Math.sin(o.hitT * 30) * 0.15);
  if (o.lane != null) { const s = 0.85 + o.lane * 0.1; c.scale(s, s); }
  D.drawObstacle(c, o.t, t);
  c.restore();
}
function drawHud(c, t) {
  const x = 14 + inset.l, y = 14 + inset.t;
  D.rr(c, x, y, 122, 52, 26, 'rgba(255,255,255,.92)', 4);
  D.drawStar(c, x + 27, y + 26, 17, Math.sin(t * 2) * 0.2);
  txt(c, String(P.stars), x + 52, y + 28, 30, '#ffd21f', 'left');
  const x0 = Math.max(VW * 0.3, x + 160), x1 = Math.min(VW * 0.72, VW - 130 - inset.r), yy = y + 26;
  const f = clamp(P.dist / (LEN - vehX() - 200), 0, 1);
  D.rr(c, x0, yy - 10, x1 - x0, 20, 10, 'rgba(255,255,255,.88)', 3.5);
  if (f > 0.02) D.rr(c, x0 + 3, yy - 7, Math.max(14, (x1 - x0 - 6) * f), 14, 7, P.b.color);
  c.save(); c.translate(x1 + 22, yy + 22); c.scale(0.5, 0.5); D.drawAnimal(c, P.m.animal, t, P.aboard ? 'happy' : 'scared'); c.restore();
  c.save(); c.translate(x0 + (x1 - x0) * f, yy); c.scale(0.55, 0.55); D.birdHead(c, P.b.id, { lookX: 1 }); c.restore();
  // how-to-play hint
  if (P.introT < 5 && P.phase === 'go') {
    const a = Math.min(1, (5 - P.introT) * 2, P.introT * 3);
    c.globalAlpha = a;
    const hx = VW * 0.56, hy = VH * 0.45;
    D.circ(c, hx, hy, 64, 'rgba(255,255,255,.8)', 4);
    let ox = 0, oy = 0, sc = 1;
    if (P.kind === 'plane') { oy = -Math.abs(Math.sin(t * 2)) * 18; }
    else if (P.kind === 'car') { sc = 1 - Math.max(0, Math.sin(t * 6)) * 0.15; }
    else oy = Math.sin(t * 2.4) * 22;
    c.save(); c.translate(hx + ox, hy + oy); c.scale(sc, sc);
    c.font = `56px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText('👆', 0, 4);
    c.restore();
    if (P.kind !== 'car') {
      D.poly(c, [hx + 80, hy - 30, hx + 94, hy - 50, hx + 108, hy - 30], '#ffd21f', 3);
      if (P.kind !== 'plane') D.poly(c, [hx + 80, hy + 30, hx + 94, hy + 50, hx + 108, hy + 30], '#ffd21f', 3);
    }
    txt(c, INTRO_SHORT[P.kind], hx, hy + 92, 28);
    c.globalAlpha = 1;
  }
}

// done-screen picture
const dpc = $('donePic'), dctx = dpc.getContext('2d');
function drawDonePic(t) {
  const w = 260, h = 150, d = Math.min(window.devicePixelRatio || 1, 2);
  if (dpc.width !== w * d) { dpc.width = w * d; dpc.height = h * d; }
  dctx.setTransform(d, 0, 0, d, 0, 0); dctx.clearRect(0, 0, w, h);
  const s = Math.min(1, S.doneT * 3), r = 54 * (s < 1 ? 0.6 + s * 0.4 + Math.sin(s * Math.PI) * 0.2 : 1);
  D.drawBadge(dctx, P.m, w / 2, h / 2, r, true, t);
}

// title-screen picture
const tpc = $('titlePic'), tctx = tpc.getContext('2d');
function drawTitlePic(t) {
  const w = 360, h = 120, d = Math.min(window.devicePixelRatio || 1, 2);
  if (tpc.width !== w * d) { tpc.width = w * d; tpc.height = h * d; }
  tctx.setTransform(d, 0, 0, d, 0, 0); tctx.clearRect(0, 0, w, h);
  BIRDS.forEach((b, i) => {
    tctx.save(); tctx.translate(50 + i * 87, 62 + Math.sin(t * 3 + i * 1.3) * 4); tctx.scale(0.88, 0.88);
    D.drawBird(tctx, b.id, { blink: blinkAt(t, i), flap: Math.max(0, Math.sin(t * 3 + i * 1.3)) * 0.4, lookX: 0.2 });
    tctx.restore();
  });
}

// ---------- input ----------
function toV(e) {
  const gx = rotated ? e.clientY : e.clientX, gy = rotated ? H - e.clientX : e.clientY;
  return { x: gx / scale, y: gy / scale };
}
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); audio();
  const p = toV(e);
  ptr.down = true; ptr.id = e.pointerId; ptr.x = p.x; ptr.y = p.y;
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (S.paused) return;
  if (S.mode === 'base') baseTap(p);
  else if (S.mode === 'choose') chooseTap(p);
  else if (S.mode === 'play' && P.kind === 'car') P.jumpBuf = 0.18;
});
cv.addEventListener('pointermove', e => { if (ptr.down && e.pointerId === ptr.id) { const p = toV(e); ptr.x = p.x; ptr.y = p.y; } });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, e => { if (e.pointerId === ptr.id) ptr.down = false; });
addEventListener('touchstart', () => { if (!isTouch) { isTouch = true; resize(); } }, { passive: true });

addEventListener('keydown', e => {
  audio();
  const code = e.code;
  if (S.mode === 'base' && (code === 'Enter' || code === 'Space') && document.activeElement === document.body) { e.preventDefault(); enterChoose(); }
  else if (S.mode === 'choose' && /^(Digit|Numpad)[1-4]$/.test(code)) pickBird(+code.slice(-1) - 1);
  else if (S.mode === 'choose' && code === 'Escape') enterBase();
  else if (S.mode === 'play') {
    if (code === 'Escape' || code === 'KeyP') { S.paused ? resume() : pause(); return; }
    if (S.paused) return;
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      e.preventDefault();
      if (P.kind === 'car' && !keys.up) P.jumpBuf = 0.18;
      if (P.kind === 'boat' && !keys.up) P.lane = Math.max(0, P.lane - 1);
      keys.up = true;
    }
    if (code === 'ArrowDown' || code === 'KeyS') {
      e.preventDefault();
      if (P.kind === 'boat' && !keys.down) P.lane = Math.min(2, P.lane + 1);
      keys.down = true;
    }
  }
});
addEventListener('keyup', e => {
  if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) keys.up = false;
  if (['ArrowDown', 'KeyS'].includes(e.code)) keys.down = false;
});
addEventListener('blur', () => { keys.up = keys.down = false; ptr.down = false; });

function pause() { if (S.mode !== 'play' || S.paused) return; S.paused = true; hush(); $('pause').classList.remove('hidden'); $('btnResume').focus(); }
function resume() { S.paused = false; $('pause').classList.add('hidden'); ptr.down = false; }
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); hush(); } });

$('btnPlay').addEventListener('click', () => { audio(); tryLandscape(); enterBase(); });
$('btnPause').addEventListener('click', () => { audio(); pause(); });
$('btnResume').addEventListener('click', () => { audio(); resume(); });
$('btnToBase').addEventListener('click', () => { audio(); hush(); enterBase(); });
$('btnBack').addEventListener('click', () => { audio(); hush(); enterBase(); });
$('btnNext').addEventListener('click', () => { audio(); enterChoose(); });
$('btnHome').addEventListener('click', () => { audio(); hush(); enterBase(); });

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!S.paused) {
    S.t += dt;
    if (S.mode === 'title' || S.mode === 'base') updateBase(dt);
    else if (S.mode === 'choose') { updateBase(dt); updateChoose(dt); }
    else if (S.mode === 'play') updatePlay(dt);
    else if (S.mode === 'done') { updateFx(dt); S.doneT += dt; }
    S.shake = Math.max(0, S.shake - dt);
  }
  const t = S.t;
  ctx.setTransform(DPR * scale, 0, 0, DPR * scale, 0, 0);
  if (S.shake > 0) ctx.translate(R(-6, 6) * S.shake * 3, R(-6, 6) * S.shake * 3);
  if (S.mode === 'play' || S.mode === 'done') drawPlay(t);
  else { drawBase(t); if (S.mode === 'choose') drawChoose(t); }
  if (S.mode === 'done') drawDonePic(t);
  if (S.mode === 'title') drawTitlePic(t);
  requestAnimationFrame(frame);
}
setMode('title');
requestAnimationFrame(frame);

// for testing from the console / headless screenshots
window.__ph = { S, get P() { return P; }, enterBase, enterChoose, startPlay, pickBird, showDone, MISSIONS,
  setMission: i => { S.mi = i; }, jump: d => { if (P) P.dist = d; } };
})();
