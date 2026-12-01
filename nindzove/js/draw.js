'use strict';
// Živelní nindžové – kreslení postaviček (sdílené menu i hrou). Exports window.ND.
(() => {
const INK = '#1d1b2c';
const PI = Math.PI, TAU = PI * 2;
const SKIN = '#ffd9b0';

const HEROES = [
  { id: 'blesk', name: 'Jiskra', col: '#ffd21f', dark: '#b88f00', light: '#fff3a6', power: 'Nabíjí stroje', gate: 'lift' },
  { id: 'ohen', name: 'Plamen', col: '#ff7a1a', dark: '#b84a00', light: '#ffc58a', power: 'Pálí trní', gate: 'bramble' },
  { id: 'voda', name: 'Vlnka', col: '#2f9bff', dark: '#1c62b8', light: '#bfe3ff', power: 'Mrazí vodu', gate: 'water' },
  { id: 'listi', name: 'Lístek', col: '#43c443', dark: '#24862a', light: '#c8f5b0', power: 'Pěstuje liány', gate: 'vine' },
  { id: 'vitr', name: 'Vichr', col: '#b06cf0', dark: '#7438b0', light: '#ead6ff', power: 'Létá ve větru', gate: 'wind' },
];

// ---------- primitives ----------
function ell(c, x, y, rx, ry, fill, lw = 3) {
  c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), 0, 0, TAU);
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
const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
function dizzy(c, x, y, t, r = 12) {
  for (let i = 0; i < 3; i++) {
    const a = t * 4 + i * TAU / 3;
    starPath(c, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.35, 5, 2.2); c.fillStyle = '#ffd21f'; c.fill(); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke();
  }
}

// ---------- element emblems (centre x, y; s = scale, about 16*s px tall) ----------
function emblem(c, id, x, y, s, fill, lw = 1.6) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath();
  if (id === 'blesk') {
    c.moveTo(2, -8); c.lineTo(-5, 1); c.lineTo(-0.5, 1); c.lineTo(-3, 8); c.lineTo(5, -2); c.lineTo(0.5, -2); c.lineTo(3, -8); c.closePath();
  } else if (id === 'ohen') {
    c.moveTo(0, 8); c.bezierCurveTo(-8, 8, -8, 0, -4, -4); c.bezierCurveTo(-3, -1, -1, 0, -1, -2);
    c.bezierCurveTo(-2, -6, 1, -8, 1, -9); c.bezierCurveTo(4, -5, 8, -2, 6, 3); c.bezierCurveTo(5, 7, 3, 8, 0, 8); c.closePath();
  } else if (id === 'voda') {
    c.moveTo(0, -9); c.bezierCurveTo(3, -4, 7, 0, 7, 3); c.arc(0, 3, 7, 0, PI); c.bezierCurveTo(-7, 0, -3, -4, 0, -9); c.closePath();
  } else if (id === 'listi') {
    c.moveTo(-6, 7); c.bezierCurveTo(-8, -2, -2, -8, 7, -8); c.bezierCurveTo(7, 1, 2, 7, -6, 7); c.closePath();
  }
  if (id === 'vitr') {
    c.lineWidth = 2.6; c.strokeStyle = fill;
    c.beginPath(); c.arc(0, 0, 6, -PI * 0.2, PI * 1.5); c.stroke();
    c.beginPath(); c.arc(0, 0, 2.8, PI * 0.5, PI * 2.1); c.stroke();
    c.beginPath(); c.moveTo(-8, 7); c.lineTo(2, 7); c.stroke();
  } else {
    c.fillStyle = fill; c.fill();
    if (lw) { c.lineWidth = lw / s * 1.2; c.strokeStyle = INK; c.stroke(); }
    if (id === 'listi') { c.beginPath(); c.moveTo(-5, 6); c.lineTo(5, -6); c.lineWidth = 1.2; c.stroke(); }
  }
  c.restore();
}

// ---------- ninja ----------
// head centred at (hx, hy) in the hero's local space; tails flutter behind
function ninjaHead(c, h, hx, hy, t, hurt, tailUp = 0) {
  // headband tails
  const w1 = Math.sin(t * 9) * 3, w2 = Math.sin(t * 9 + 1.3) * 3;
  c.lineCap = 'round';
  for (const [dy, w, len] of [[-3, w1, 18], [2, w2, 14]]) {
    c.beginPath(); c.moveTo(hx - 11, hy + dy - 2);
    c.quadraticCurveTo(hx - 11 - len * 0.6, hy + dy - 4 + w - tailUp * 0.5, hx - 11 - len, hy + dy + 2 + w * 1.6 - tailUp);
    c.lineWidth = 7.5; c.strokeStyle = INK; c.stroke(); c.lineWidth = 4; c.strokeStyle = h.dark; c.stroke();
  }
  ell(c, hx, hy, 14, 14.5, h.col);
  // eye band
  c.save(); c.beginPath(); c.ellipse(hx, hy, 14, 14.5, 0, 0, TAU); c.clip();
  rrect(c, hx - 5, hy - 6, 22, 9.5, 4.5); c.fillStyle = SKIN; c.fill(); c.lineWidth = 2.2; c.strokeStyle = INK; c.stroke();
  c.fillStyle = h.dark; c.fillRect(hx - 16, hy - 10, 32, 3.2);
  c.restore();
  ell(c, hx, hy, 14, 14.5, null);
  if (hurt) {
    for (const ex of [hx + 3, hx + 10]) { line(c, ex - 2.2, hy - 4, ex + 2.2, hy + 0.5, 2); line(c, ex + 2.2, hy - 4, ex - 2.2, hy + 0.5, 2); }
  } else {
    ell(c, hx + 3.5, hy - 1.5, 1.9, 2.8, INK, 0); ell(c, hx + 10, hy - 1.5, 1.9, 2.8, INK, 0);
    ell(c, hx + 4, hy - 2.5, 0.7, 0.9, '#fff', 0); ell(c, hx + 10.5, hy - 2.5, 0.7, 0.9, '#fff', 0);
    line(c, hx + 1, hy - 6.5, hx + 6, hy - 5.5, 1.8); line(c, hx + 8, hy - 5.5, hx + 13, hy - 6.5, 1.8);
  }
}

// (x, y) = feet. o: { face, t, mode: stand|run|jump|fall|wall|glide|spin|hurt, ph }
function drawNinja(c, h, x, y, o) {
  c.save(); c.translate(x, y);
  const mode = o.mode, t = o.t || 0, ph = o.ph || 0;
  let sx = o.face;
  if (mode === 'spin') { const k = Math.cos(t * 26); sx = Math.abs(k) < 0.25 ? Math.sign(k || 1) * 0.25 : k; }
  c.scale(sx, 1);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const run = mode === 'run';
  const bob = mode === 'stand' ? Math.sin(t * 3) * 1 : run ? -Math.abs(Math.sin(ph)) * 3 : 0;
  c.translate(0, bob);

  let f1 = 0, f2 = 0, l1 = 0, l2 = 0;
  if (run) { f1 = Math.sin(ph) * 12; f2 = -f1; l1 = -Math.max(0, Math.cos(ph)) * 7; l2 = -Math.max(0, -Math.cos(ph)) * 7; }
  if (mode === 'jump' || mode === 'spin') { f1 = 9; l1 = -10; f2 = -7; l2 = -3; }
  if (mode === 'fall') { f1 = 6; l1 = -2; f2 = -6; l2 = -5; }
  if (mode === 'glide') { f1 = -12; l1 = -6; f2 = -16; l2 = -2; }
  if (mode === 'wall') { f1 = -10; l1 = -12; f2 = -12; l2 = -2; }
  if (mode === 'hurt') { f1 = -8; l1 = -4; f2 = 6; l2 = -6; }
  const leg = (fx, ly, back) => {
    const hx = back ? -3 : 3, kx = (hx + fx) / 2 + 3, ky = -10 + ly * 0.5;
    limb(c, hx, -18, kx, ky, h.col, 6); limb(c, kx, ky, fx, -3 + ly, h.col, 6);
    ell(c, fx + 3, -3 + ly, 6.5, 4, '#2c2c38', 2.5);
  };
  leg(f2, l2, true);

  const sw = run ? Math.sin(ph) * 9 : 0;
  let ab = [-8 - sw, -22], af = [9 + sw, -22];
  if (mode === 'jump' || mode === 'spin') { ab = [-17, -40]; af = [18, -42]; }
  if (mode === 'fall') { ab = [-16, -46]; af = [15, -48]; }
  if (mode === 'glide') { ab = [-24, -40]; af = [24, -42]; }
  if (mode === 'wall') { ab = [-16, -46]; af = [-15, -28]; }
  if (mode === 'hurt') { ab = [-16, -46]; af = [14, -48]; }
  if (o.slash) af = [24, -34];

  if (mode === 'glide') {               // a kite-cloth between the hands
    c.beginPath(); c.moveTo(ab[0], ab[1]); c.quadraticCurveTo(0, -68 + Math.sin(t * 12) * 3, af[0], af[1]); c.lineTo(0, -30); c.closePath();
    c.fillStyle = h.light; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
  }
  limb(c, -3, -36, ab[0], ab[1], h.col, 5);
  ell(c, ab[0], ab[1], 4, 4, h.light, 2.5);

  // torso with belt and emblem
  c.save();
  c.beginPath(); c.ellipse(0, -28, 11, 12.5, 0, 0, TAU); c.fillStyle = h.col; c.fill(); c.clip();
  c.fillStyle = '#2c2c38'; c.fillRect(-12, -24, 24, 5);
  c.beginPath(); c.moveTo(-6, -40); c.lineTo(5, -24); c.lineWidth = 2; c.strokeStyle = h.dark; c.stroke();
  c.restore();
  ell(c, 0, -28, 11, 12.5, null);
  emblem(c, h.id, 3, -32, 0.42, h.light, 1.2);
  leg(f1, l1, false);

  ninjaHead(c, h, 2, -50, t, mode === 'hurt', mode === 'glide' || mode === 'fall' ? 6 : run ? 3 : 0);

  limb(c, 3, -36, af[0], af[1], h.col, 5);
  ell(c, af[0], af[1], 4, 4, h.light, 2.5);
  c.restore();

  if (mode === 'spin') {                // whirl around the hero
    c.save(); c.translate(x, y); c.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const yy = -6 - i * 11, rx = 18 + i * 5.5, a0 = t * 22 + i * 0.9;
      c.beginPath(); c.ellipse(0, yy, rx, 5 + i * 0.6, 0, a0, a0 + PI * 1.3);
      c.lineWidth = 6; c.strokeStyle = INK; c.globalAlpha = 0.5; c.stroke(); c.globalAlpha = 1;
      c.lineWidth = 3.5; c.strokeStyle = i % 2 ? h.col : h.light; c.stroke();
    }
    c.restore();
  }
}

// round portrait head for buttons
function drawPortrait(c, h, size, t = 0) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, size, size);
  const k = size / 40;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.lineJoin = 'round'; c.lineCap = 'round';
  ninjaHead(c, h, 21, 20, t, false, 0);
  emblem(c, h.id, 31, 33, 0.55, h.light, 1.6);
}

// ---------- enemies ----------
function goblin(c, o) {
  const ph = o.ph;
  let f1 = 0, f2 = 0, l1 = 0, l2 = 0;
  if (ph != null) { f1 = Math.sin(ph) * 8; f2 = -f1; l1 = -Math.max(0, Math.cos(ph)) * 5; l2 = -Math.max(0, -Math.cos(ph)) * 5; }
  const leg = (fx, ly, hx) => { limb(c, hx, -14, fx, -3 + ly, '#5a3a24', 5); ell(c, fx + 3, -3 + ly, 6, 3.6, '#2c2c38', 2.5); };
  leg(f2, l2, -3);
  const ab = o.armB || [-10, -18];
  limb(c, -4, -28, ab[0], ab[1], o.tunic, 4.5); ell(c, ab[0], ab[1], 3.6, 3.6, o.skin, 2.2);
  ell(c, 0, -22, 12, 11, o.tunic);
  c.fillStyle = '#3a2618'; c.fillRect(-11, -19, 22, 3.5);
  leg(f1, l1, 3);
  // head with long ears
  poly(c, [-6, -42, -22, -48, -8, -34], o.skin, 2.5);
  poly(c, [10, -42, 22, -50, 12, -34], o.skin, 2.5);
  ell(c, 2, -40, 12, 11, o.skin);
  ell(c, 6, -42, 3.2, 3.4, '#fff', 1.8); ell(c, 7, -42, 1.6, 1.8, '#d62828', 0);
  ell(c, -2, -42, 2.6, 3, '#fff', 1.8); ell(c, -1.4, -42, 1.3, 1.6, '#d62828', 0);
  line(c, 3, -47, 9, -45.5, 2); line(c, -5, -46, -1, -46.5, 2);
  c.beginPath(); c.arc(4, -35, 4, 0.2, PI - 0.2); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
  poly(c, [3, -36, 4.5, -33, 6, -36], '#fff', 1.2);
  // horned helmet
  c.beginPath(); c.arc(2, -44, 12, PI * 1.05, PI * 1.95); c.closePath(); c.fillStyle = o.helm; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
  poly(c, [-7, -52, -11, -60, -3, -54], '#f4ecd8', 2);
  const af = o.armF || [10, -18];
  if (o.club) {
    c.save(); c.translate(af[0], af[1]); c.rotate(o.club);
    rrect(c, -3, -24, 7, 26, 3); c.fillStyle = '#9a6a3a'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    ell(c, 0.5, -26, 7, 8, '#9a6a3a', 2.5);
    c.restore();
  }
  limb(c, 4, -28, af[0], af[1], o.tunic, 4.5); ell(c, af[0], af[1], 3.6, 3.6, o.skin, 2.2);
}

const ENEMY_SIZE = { skret: { w: 34, h: 50 }, hazec: { w: 34, h: 50 }, netopyr: { w: 50, h: 30 }, bodlak: { w: 40, h: 38 } };

function drawEnemy(c, e, t) {
  c.save(); c.translate(e.x, e.y);
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (e.hitT > 0) c.globalAlpha = Math.floor(e.hitT * 20) % 2 ? 0.5 : 1;
  if (e.type === 'bodlak') {             // rolling spiky ball with eyes
    const r = 16;
    c.save(); c.translate(0, -r - 2); c.rotate(e.x * 0.05);
    for (let i = 0; i < 10; i++) {
      const a = i * TAU / 10;
      poly(c, [Math.cos(a - 0.22) * r, Math.sin(a - 0.22) * r, Math.cos(a) * (r + 10), Math.sin(a) * (r + 10), Math.cos(a + 0.22) * r, Math.sin(a + 0.22) * r], '#f4ecd8', 2);
    }
    ell(c, 0, 0, r, r, '#7a5a3c');
    c.restore();
    c.scale(e.face, 1);
    ell(c, 4, -20, 4, 4.5, '#fff', 2); ell(c, 5.5, -20, 2, 2.4, INK, 0);
    ell(c, -5, -20, 3.4, 4, '#fff', 2); ell(c, -3.8, -20, 1.8, 2.2, INK, 0);
    line(c, 1, -26, 8, -24, 2);
  } else if (e.type === 'netopyr') {
    c.scale(e.face, 1);
    const fl = Math.sin(t * 14);
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(s * 8, -16);
      c.quadraticCurveTo(s * 22, -32 - fl * 10, s * 30, -22 - fl * 12);
      c.quadraticCurveTo(s * 24, -14, s * 20, -12); c.quadraticCurveTo(s * 15, -14, s * 8, -8); c.closePath();
      c.fillStyle = '#6b4aa0'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    }
    ell(c, 0, -14, 11, 10, '#4a3270');
    poly(c, [-7, -21, -5, -30, -1, -22], '#4a3270', 2);
    poly(c, [7, -21, 5, -30, 1, -22], '#4a3270', 2);
    ell(c, 4, -15, 2.8, 3, '#ffe14d', 1.5); ell(c, -2, -15, 2.4, 2.8, '#ffe14d', 1.5);
    poly(c, [0, -9, 2, -6, 4, -9], '#fff', 1.2);
  } else {
    c.scale(e.face, 1);
    if (e.type === 'skret') {
      goblin(c, { tunic: '#b5482e', skin: '#9fb46a', helm: '#8a8f9e', ph: e.x * 0.1, club: -0.5 + Math.sin(t * 4) * 0.2, armF: [12, -24] });
    } else {
      const thr = e.fire < 0.35;
      if (!thr) { ell(c, -15, -30, 9, 10, '#a0784a', 2.5); }
      goblin(c, { tunic: '#3f7f8f', skin: '#9fb46a', helm: '#c9a227', ph: null, armF: thr ? [14, -46] : [10, -30], armB: [-12, -30] });
      if (thr) ell(c, 15, -50, 6, 6, e.ammo === 'snih' ? '#fff' : '#8a5a2b', 2);
    }
  }
  c.restore();
}

// ---------- bosses ----------
const BOSSES = [
  { name: 'Kamenný obr', kind: 'golem', shot: 'kamen', col: '#9a9aa8' },
  { name: 'Sněžný Brumla', kind: 'yeti', shot: 'snih', col: '#f4f9ff' },
  { name: 'Stínový drak', kind: 'drak', shot: 'ohen', col: '#5b3a8a' },
];

function drawBoss(c, b, t, cfg) {
  c.save(); c.translate(b.x, b.y);
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (b.inv > 0 && Math.floor(t * 16) % 2) c.globalAlpha = 0.5;
  if (b.state === 'done') { const k = Math.max(0.01, 1 - b.t / 1.2); c.scale(k, k); c.globalAlpha *= k; }
  const st = b.state, dz = st === 'dizzy';
  const charge = st === 'charge';
  c.scale(b.face, 1);
  if (cfg.kind === 'golem') {
    if (charge) {                         // rolls as a big boulder
      c.save(); c.translate(0, -42); c.rotate(b.x * 0.03);
      ell(c, 0, 0, 42, 42, '#8f8f9e', 4);
      line(c, -20, -10, 4, 2, 3); line(c, 4, 2, 18, -16, 3); line(c, -6, 14, 20, 22, 3);
      c.restore();
      ell(c, 18, -46, 6, 5, '#ffb43a', 2); ell(c, 4, -46, 5, 4.5, '#ffb43a', 2);
    } else {
      const sh = st === 'windup' ? Math.sin(t * 60) * 2 : 0;
      c.translate(sh, 0);
      for (const s of [-1, 1]) { rrect(c, s * 22 - 13, -36, 26, 36, 8); c.fillStyle = '#7d7d8c'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke(); }
      ell(c, -40, -70, 17, 22, '#8f8f9e', 3.5);
      ell(c, 0, -76, 50, 44, '#9a9aa8', 4);
      line(c, -26, -96, -6, -80, 3); line(c, 18, -60, 30, -84, 3);
      ell(c, 30, -108, 22, 20, '#a8a8b6', 4);
      for (const [ex, er] of [[40, 5], [28, 4.5]]) {
        if (dz) { line(c, ex - 4, -114, ex + 4, -106, 3); line(c, ex + 4, -114, ex - 4, -106, 3); }
        else ell(c, ex, -110, er, er + 1, '#ffb43a', 2.5);
      }
      line(c, 24, -98, 42, -100, 3);
      const throwing = st === 'throw' && b.armT > 0;
      ell(c, throwing ? 46 : 44, throwing ? -112 : -62, 18, 20, '#8f8f9e', 3.5);
      if (dz) dizzy(c, 30, -136, t, 22);
    }
  } else if (cfg.kind === 'yeti') {
    const fur = (x, y, rx, ry, col) => {
      c.beginPath();
      for (let i = 0; i <= 16; i++) {
        const a = i * TAU / 16, r = 1 + (i % 2 ? 0.1 : 0);
        c.lineTo(x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r);
      }
      c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke();
    };
    if (charge) {                         // belly slide
      fur(0, -28, 62, 28, '#f4f9ff');
      ell(c, 40, -34, 18, 15, '#9fc4e8', 3);
      ell(c, 46, -38, 3, 4, INK, 0); ell(c, 38, -38, 3, 4, INK, 0);
      ell(c, 44, -28, 6, 4, '#3a3a5a', 2);
      for (let i = 0; i < 3; i++) ell(c, -70 - i * 14, -6 - i * 4, 6 - i, 5 - i, '#fff', 2);
    } else {
      const sh = st === 'windup' ? Math.sin(t * 60) * 2 : 0;
      c.translate(sh, 0);
      for (const s of [-1, 1]) fur(s * 18, -14, 15, 14, '#e6eef8');
      const throwing = st === 'throw' && b.armT > 0;
      fur(-40, -62, 15, 30, '#e6eef8');
      fur(0, -66, 46, 52, '#f4f9ff');
      ell(c, 12, -92, 24, 20, '#9fc4e8', 3.5);
      poly(c, [-6, -116, -14, -134, 2, -118], '#d8c9a8', 2.5);
      poly(c, [26, -116, 34, -134, 18, -118], '#d8c9a8', 2.5);
      for (const ex of [4, 20]) {
        if (dz) { line(c, ex - 4, -100, ex + 4, -92, 3); line(c, ex + 4, -100, ex - 4, -92, 3); }
        else { ell(c, ex, -96, 4, 5, '#fff', 2); ell(c, ex + 1, -95, 2, 2.6, INK, 0); }
      }
      c.beginPath(); c.arc(12, -84, 7, 0.2, PI - 0.2); c.fillStyle = '#3a3a5a'; c.fill(); c.lineWidth = 2.5; c.stroke();
      poly(c, [7, -83, 9, -79, 11, -83], '#fff', 1.5); poly(c, [13, -83, 15, -79, 17, -83], '#fff', 1.5);
      fur(throwing ? 44 : 42, throwing ? -112 : -60, 15, 26, '#e6eef8');
      if (dz) dizzy(c, 12, -130, t, 22);
    }
  } else {                                // dragon
    const fl = Math.sin(t * (charge ? 20 : 8));
    const flying = st !== 'dizzy' && st !== 'done';
    // tail
    c.beginPath(); c.moveTo(-30, -40); c.quadraticCurveTo(-70, -30 + fl * 6, -96, -54 + fl * 8);
    c.lineWidth = 14; c.strokeStyle = INK; c.stroke(); c.lineWidth = 9; c.strokeStyle = cfg.col; c.stroke();
    poly(c, [-96, -54 + fl * 8, -112, -66 + fl * 8, -104, -44 + fl * 8], '#ff7a3a', 2.5);
    // wings
    if (flying) {
      for (const s of [0, 1]) {
        c.save(); c.translate(-6 + s * 10, -60);
        const lift = charge ? -0.3 : fl * 0.6;
        c.rotate(-0.4 + lift - s * 0.25);
        c.beginPath(); c.moveTo(0, 0); c.lineTo(-20, -60); c.lineTo(-40, -44); c.lineTo(-48, -14); c.lineTo(-28, -6); c.closePath();
        c.fillStyle = s ? '#8a5ec4' : '#7448b0'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
        c.restore();
      }
    } else {
      poly(c, [-20, -48, -50, -70, -44, -40], '#7448b0', 3);
    }
    if (!flying) for (const s of [-1, 1]) { rrect(c, s * 18 - 9, -24, 18, 24, 6); c.fillStyle = '#4a2e72'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); }
    ell(c, 0, -44, 40, 26, cfg.col, 3.5);
    ell(c, 4, -36, 28, 14, '#c9a8f0', 0);
    // neck + head
    c.beginPath(); c.moveTo(24, -52); c.quadraticCurveTo(40, -70, 44, -86);
    c.lineWidth = 20; c.strokeStyle = INK; c.stroke(); c.lineWidth = 15; c.strokeStyle = cfg.col; c.stroke();
    ell(c, 52, -92, 22, 16, cfg.col, 3.5);
    rrect(c, 58, -94, 26, 14, 6); c.fillStyle = cfg.col; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    poly(c, [38, -102, 28, -120, 46, -106], '#ffd21f', 2.5);
    poly(c, [48, -106, 44, -124, 56, -108], '#ffd21f', 2.5);
    if (dz) { line(c, 54, -100, 62, -92, 3); line(c, 62, -100, 54, -92, 3); dizzy(c, 52, -126, t, 20); }
    else { ell(c, 58, -97, 5, 5, '#ffe14d', 2); ell(c, 59.5, -97, 2, 3.4, INK, 0); }
    ell(c, 80, -90, 1.6, 1.6, INK, 0);
    if (st === 'throw' && b.armT > 0) { ell(c, 90, -86, 9, 7, '#ff9a2a', 2); ell(c, 92, -86, 4, 3, '#fff3a6', 0); }
  }
  c.restore();
}

function drawShot(c, s, t) {
  if (s.kind === 'kamen') {
    c.save(); c.translate(s.x, s.y); c.rotate(t * 6 + s.x * 0.01);
    poly(c, [-12, -4, -6, -12, 6, -11, 13, -2, 9, 9, -4, 11, -12, 5], '#8f8f9e', 3);
    line(c, -4, -4, 4, 3, 2);
    c.restore();
  } else if (s.kind === 'sisk') {
    c.save(); c.translate(s.x, s.y); c.rotate(t * 8 + s.x * 0.01);
    ell(c, 0, 0, 7, 10, '#8a5a2b', 2.5);
    line(c, -5, -3, 5, -3, 1.6); line(c, -5, 3, 5, 3, 1.6);
    c.restore();
  } else if (s.kind === 'snih') {
    ell(c, s.x, s.y, 12, 12, '#fff', 3); ell(c, s.x - 4, s.y - 4, 3.5, 3, '#dfeeff', 0);
  } else {
    c.globalAlpha = 0.45; ell(c, s.x, s.y, 20, 20, '#ffb43a', 0); c.globalAlpha = 1;
    ell(c, s.x, s.y, 12, 12, '#ff6a1a', 3); ell(c, s.x - 2, s.y - 2, 6, 6, '#fff3a6', 0);
  }
}

window.ND = { INK, PI, TAU, HEROES, BOSSES, ENEMY_SIZE, ell, ellR, poly, line, limb, rrect, starPath, heartPath, hash, dizzy, emblem,
  drawNinja, ninjaHead, drawPortrait, drawEnemy, drawBoss, drawShot };
})();
