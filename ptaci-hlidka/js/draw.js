'use strict';
// Ptačí hlídka – kreslení kadetů, strojů, zvířátek a krajin. Plain canvas, no libraries.
(() => {
const INK = '#22263b';
const TAU = Math.PI * 2;

// ---------- helpers ----------
function paint(c, fill, lw) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}
function ell(c, x, y, rx, ry, fill, lw, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); paint(c, fill, lw); }
function circ(c, x, y, r, fill, lw) { ell(c, x, y, r, r, fill, lw); }
function rrPath(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function rr(c, x, y, w, h, r, fill, lw) { rrPath(c, x, y, w, h, r); paint(c, fill, lw); }
function poly(c, p, fill, lw) {
  c.beginPath(); c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath(); paint(c, fill, lw);
}
function line(c, p, lw, color = INK) {
  c.beginPath(); c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.lineWidth = lw; c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}
// thick coloured stroke with an ink outline
function tube(c, p, w, color) { line(c, p, w + 7); line(c, p, w, color); }
function starPath(c, x, y, r, rot = 0, n = 5, inner = 0.5) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot - Math.PI / 2 + i * Math.PI / n, rr2 = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
  }
  c.closePath();
}
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const wrap = (v, p) => ((v % p) + p) % p;

// ---------- cadets ----------
const BIRDS = [
  { id: 'sarka', name: 'Šárka', vehicle: 'plane', color: '#ffc61a', dark: '#b88a00', soft: '#fff5c9',
    intro: 'Ahoj, já jsem sýkorka Šárka a létám letadlem!', go: 'Letím na pomoc!' },
  { id: 'dan', name: 'Dan', vehicle: 'car', color: '#ee4b3f', dark: '#a8291f', soft: '#ffe3df',
    intro: 'Ahoj, já jsem datel Dan a jezdím terénním autem!', go: 'Jedu na pomoc!' },
  { id: 'kamila', name: 'Kamila', vehicle: 'boat', color: '#1fb88e', dark: '#11805f', soft: '#d8f7ec',
    intro: 'Ahoj, já jsem kačka Kamila a jezdím člunem!', go: 'Pluju na pomoc!' },
  { id: 'leo', name: 'Leo', vehicle: 'sub', color: '#2f86ff', dark: '#1a56b3', soft: '#dceaff',
    intro: 'Ahoj, já jsem ledňáček Leo a potápím se ponorkou!', go: 'Potápím se na pomoc!' },
];
const BIRD_BY_VEHICLE = Object.fromEntries(BIRDS.map(b => [b.vehicle, b]));

const LOOK = {
  sarka:  { head: '#ffffff', back: '#86ad68', wing: '#5f8f47', belly: '#ffd43b', beak: '#3b3d4a', feet: '#8a8f9c' },
  dan:    { head: '#ffffff', back: '#2b2d3a', wing: '#2b2d3a', belly: '#f7f5ee', beak: '#8d93a0', feet: '#8a8f9c' },
  kamila: { head: '#ffffff', back: '#eef1f6', wing: '#dbe1eb', belly: '#ffffff', beak: '#ff9a1f', feet: '#ff9a1f' },
  leo:    { head: '#2f86ff', back: '#2f86ff', wing: '#1f68d6', belly: '#ff8a2a', beak: '#2b2d3a', feet: '#ff6b3d' },
};

function birdEyes(c, o) {
  const E = [[-7, -2, 7.5, 9.5], [14, -2, 8.5, 10.5]];
  for (const [x, y, rx, ry] of E) {
    if (o.happy) { c.beginPath(); c.arc(x, y + 4, rx * 0.8, Math.PI * 1.15, Math.PI * 1.85); paint(c, null, 3.5); continue; }
    if (o.blink) { line(c, [x - rx * 0.8, y, x + rx * 0.8, y], 3.5); continue; }
    ell(c, x, y, rx, ry, '#fff', 3);
    const lx = (o.lookX ?? 0.5) * rx * 0.45, ly = (o.lookY ?? 0) * ry * 0.4;
    ell(c, x + lx, y + ly + 1, rx * 0.55, ry * 0.62, INK);
    circ(c, x + lx + 2, y + ly - 2, 2.2, '#fff');
  }
  if (o.sad) { line(c, [-13, -16, -2, -13], 3); line(c, [9, -13, 21, -16], 3); }
}

function birdHead(c, id, o = {}) {
  const L = LOOK[id];
  if (id === 'kamila') {
    c.beginPath(); c.moveTo(-6, -27); c.quadraticCurveTo(-6, -46, 10, -42); c.quadraticCurveTo(0, -38, 4, -28); c.closePath();
    paint(c, '#fff', 3.5);
  }
  if (id === 'leo') poly(c, [-20, -20, -42, -24, -30, -10, -40, -2, -24, -2], L.head, 3.5);
  if (id === 'dan') poly(c, [-22, -18, -40, -16, -26, -4], '#e8453c', 3.5);
  circ(c, 0, 0, 30, L.head);
  c.save(); c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.clip();
  if (id === 'sarka') {
    c.fillStyle = '#262838';
    c.beginPath(); c.moveTo(-34, 2); c.quadraticCurveTo(-4, -16, 34, -14); c.lineTo(34, -34); c.lineTo(-34, -34); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(-8, 34); c.quadraticCurveTo(4, 14, 18, 34); c.fill();
  } else if (id === 'dan') {
    c.fillStyle = '#262838';
    c.beginPath(); c.moveTo(-34, -6); c.quadraticCurveTo(-4, -22, 34, -18); c.lineTo(34, -34); c.lineTo(-34, -34); c.closePath(); c.fill();
    ell(c, -16, -24, 16, 10, '#e8453c');
    line(c, [24, 12, 2, 16, -30, 6], 5, '#262838');
  } else if (id === 'leo') {
    ell(c, -8, 8, 20, 8, '#ff8a2a');
    ell(c, 12, 28, 16, 10, '#ffffff');
    for (const [x, y] of [[-14, -18], [-3, -23], [8, -21], [-21, -7], [-6, -12]]) circ(c, x, y, 2.6, '#8fd6ff');
  }
  c.restore();
  circ(c, 0, 0, 30, null, 4);
  c.globalAlpha = 0.45; ell(c, -15, 12, 6, 4, '#ff7aa2'); ell(c, 21, 14, 4.5, 3.5, '#ff7aa2'); c.globalAlpha = 1;
  if (id === 'sarka') poly(c, [26, -2, 41, 5, 26, 11], L.beak, 3.5);
  else if (id === 'dan') poly(c, [24, -3, 57, 5, 24, 12], L.beak, 3.5);
  else if (id === 'leo') poly(c, [24, -2, 62, 6, 24, 13], L.beak, 3.5);
  else {
    c.beginPath(); c.moveTo(24, -1); c.quadraticCurveTo(52, -3, 50, 8); c.quadraticCurveTo(48, 17, 24, 14); c.closePath();
    paint(c, L.beak, 3.5); circ(c, 40, 3, 1.8, INK);
  }
  birdEyes(c, o);
}

function birdWing(c, x, y, side, flap, L, id) {
  c.save(); c.translate(x, y - 10); c.rotate(-side * (0.15 + flap * 1.4));
  ell(c, side * 2, 14, 11, 19, L.wing, 4);
  if (id === 'dan') for (const yy of [8, 16, 24]) ell(c, side * 2, yy, 6, 2.2, '#fff');
  if (id === 'leo') for (const yy of [6, 14, 22]) circ(c, side * 2, yy, 2.4, '#8fd6ff');
  c.restore();
}

// Full cadet, origin at body centre, feet at about y = +46.
function drawBird(c, id, o = {}) {
  const L = LOOK[id], flap = o.flap || 0;
  for (const fx of [-10, 10]) { line(c, [fx, 34, fx, 46, fx + 7, 47], 8); line(c, [fx, 34, fx, 46, fx + 7, 47], 4, L.feet); }
  poly(c, [-22, 24, -52, 10, -46, 36], L.back, 4);
  birdWing(c, 22, 8, 1, flap, L, id);
  ell(c, 0, 14, 30, 28, L.back, 4);
  c.save(); c.beginPath(); c.ellipse(0, 14, 28, 26, 0, 0, TAU); c.clip();
  ell(c, 6, 20, 21, 20, L.belly);
  if (id === 'sarka') rr(c, 4, 4, 7, 34, 3.5, '#262838');
  if (id === 'dan') ell(c, 2, 40, 12, 7, '#e8453c');
  c.restore();
  birdWing(c, -22, 10, -1, flap, L, id);
  c.save(); c.translate(2, -30); birdHead(c, id, o); c.restore();
}

// ---------- animals (origin at the bottom centre, where they sit) ----------
function face(c, x, y, mood, t, sp = 7, mouth = true) {
  if (mood === 'happy') {
    for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * sp, y + 2, 3.6, Math.PI * 1.1, Math.PI * 1.9); paint(c, null, 3); }
    if (mouth) { c.beginPath(); c.arc(x, y + 7, 4.5, 0.15 * Math.PI, 0.85 * Math.PI); paint(c, null, 3); }
    return;
  }
  for (const s of [-1, 1]) {
    ell(c, x + s * sp, y, 3.4, 4.4, INK); circ(c, x + s * sp + 1.2, y - 1.4, 1.3, '#fff');
    line(c, [x + s * (sp + 4), y - 8, x + s * (sp - 3), y - 6], 2.4);
  }
  if (mouth) ell(c, x, y + 9, 2.3, 2.8, INK);
  if (mood === 'scared') {
    const d = wrap(t * 0.9, 1);
    c.globalAlpha = 1 - d;
    c.beginPath(); const tx = x + sp + 4, ty = y + 4 + d * 12;
    c.moveTo(tx, ty - 4); c.quadraticCurveTo(tx + 3.5, ty + 1, tx, ty + 3); c.quadraticCurveTo(tx - 3.5, ty + 1, tx, ty - 4);
    paint(c, '#7fd0ff', 1.5); c.globalAlpha = 1;
  }
}

const ANIMALS = {
  kote(c, t, mood) {
    tube(c, [14, -8, 30, -14, 28, -30], 7, '#ffa64d');
    ell(c, 0, -14, 18, 15, '#ffa64d', 3.5);
    for (const s of [-1, 1]) { poly(c, [s * 17, -46, s * 14, -66, s * 3, -56], '#ffa64d', 3.5); poly(c, [s * 13, -50, s * 12.5, -60, s * 7, -55], '#ffb3c6'); }
    circ(c, 0, -40, 19, '#ffa64d', 3.5);
    for (const x of [-6, 0, 6]) line(c, [x, -58, x, -52], 3, '#d9731c');
    ell(c, 0, -33, 8, 5.5, '#fff3e3');
    poly(c, [-2.5, -36, 2.5, -36, 0, -33], '#ff7aa2');
    for (const s of [-1, 1]) { line(c, [s * 8, -32, s * 22, -35], 1.6); line(c, [s * 8, -30, s * 22, -28], 1.6); }
    face(c, 0, -43, mood, t, 7, false);
  },
  zelva(c, t, mood) {
    for (const x of [-15, 15]) ell(c, x, -3, 8, 5, '#8fd36a', 3);
    circ(c, 27, -15, 12, '#8fd36a', 3.5);
    face(c, 28, -17, mood, t, 4.5, false);
    c.beginPath(); c.ellipse(0, -6, 27, 24, 0, Math.PI, 0); c.closePath(); paint(c, '#43a047', 3.5);
    for (const [x, y, r] of [[0, -19, 7], [-13, -12, 5], [13, -12, 5]]) poly(c, [x - r, y, x - r / 2, y - r, x + r / 2, y - r, x + r, y, x + r / 2, y + r, x - r / 2, y + r], '#7fcf62', 2);
    rr(c, -28, -8, 56, 6, 3, '#2e7d32', 2.5);
  },
  kuzle(c, t, mood) {
    ell(c, 0, -14, 18, 15, '#f6f4ea', 3.5);
    for (const s of [-1, 1]) { poly(c, [s * 5, -54, s * 9, -66, s * 12, -54], '#b8b2a4', 3); ell(c, s * 20, -44, 11, 5, '#f6f4ea', 3, s * 0.45); }
    circ(c, 0, -40, 18, '#f6f4ea', 3.5);
    poly(c, [-4, -24, 0, -13, 4, -24], '#d8d2c4', 2.5);
    ell(c, 0, -31, 8, 5.5, '#ffc9d3', 2.5);
    face(c, 0, -44, mood, t, 7, false);
  },
  kure(c, t, mood) {
    for (const x of [-7, 7]) line(c, [x, -4, x, 2], 3.5, '#ff9a1f');
    for (const s of [-1, 1]) ell(c, s * 22, -20, 6, 10, '#ffd21f', 3, s * 0.5);
    circ(c, 0, -22, 22, '#ffe14a', 3.5);
    for (const a of [-0.4, 0, 0.4]) line(c, [Math.sin(a) * 4, -43, Math.sin(a) * 12, -52], 3);
    face(c, 0, -27, mood, t, 8, false);
    poly(c, [-5, -20, 5, -20, 0, -12], '#ff9a1f', 2.5);
  },
  chobotnicka(c, t, mood) {
    for (let i = 0; i < 5; i++) {
      const x0 = -16 + i * 8, w = Math.sin(t * 4 + i) * 4;
      tube(c, [x0, -18, x0 + (i - 2) * 4 + w, -8, x0 + (i - 2) * 8 - w, 0], 5, '#ff7fb0');
    }
    ell(c, 0, -34, 22, 24, '#ff7fb0', 3.5);
    for (const [x, y] of [[-10, -48], [9, -50], [14, -38]]) circ(c, x, y, 3, '#ffb3d0');
    face(c, 0, -30, mood, t, 8);
  },
  pejsek(c, t, mood) {
    const wag = mood === 'happy' ? Math.sin(t * 14) * 8 : 0;
    tube(c, [14, -12, 28 + wag * 0.3, -24 + wag], 6, '#e8b77d');
    ell(c, 0, -14, 18, 15, '#e8b77d', 3.5);
    circ(c, 0, -40, 19, '#e8b77d', 3.5);
    ell(c, 7, -43, 7, 7, '#c98f52');
    ell(c, 0, -32, 9.5, 6.5, '#fff1dd');
    ell(c, 0, -35, 4, 3, INK);
    if (mood === 'happy') ell(c, 0, -27, 3, 4, '#ff7aa2', 2);
    for (const s of [-1, 1]) ell(c, s * 19, -40, 7, 13, '#8a5a32', 3, s * 0.3);
    face(c, 0, -44, mood, t, 7, false);
  },
  medvidek(c, t, mood) {
    ell(c, 0, -14, 19, 16, '#a86b3c', 3.5);
    for (const s of [-1, 1]) { circ(c, s * 14, -55, 7.5, '#a86b3c', 3); circ(c, s * 14, -55, 3.5, '#e8c49a'); }
    circ(c, 0, -40, 20, '#a86b3c', 3.5);
    ell(c, 0, -32, 9.5, 7, '#e8c49a');
    ell(c, 0, -35, 4, 3, INK);
    face(c, 0, -45, mood, t, 7.5, false);
  },
  zajicek(c, t, mood) {
    ell(c, 0, -14, 18, 15, '#dcdce6', 3.5);
    for (const s of [-1, 1]) { ell(c, s * 8, -64, 6.5, 17, '#dcdce6', 3, s * 0.18); ell(c, s * 8, -63, 3, 11, '#ffb3c6', 0, s * 0.18); }
    circ(c, 0, -40, 18, '#dcdce6', 3.5);
    ell(c, 0, -32, 8, 5.5, '#fff');
    poly(c, [-2.5, -35, 2.5, -35, 0, -32], '#ff7aa2');
    rr(c, -2.5, -29, 5, 5, 1, '#fff', 1.8);
    face(c, 0, -44, mood, t, 7, false);
  },
};
function drawAnimal(c, kind, t, mood = 'scared') { ANIMALS[kind](c, t, mood); }

// ---------- vehicles (origin at centre, facing right) ----------
function passengerAt(c, o, x, y) {
  if (!o.passenger) return;
  c.save(); c.translate(x, y); c.scale(0.62, 0.62); drawAnimal(c, o.passenger, o.t || 0, 'happy'); c.restore();
}
function headAt(c, id, x, y, s, o) { c.save(); c.translate(x, y); c.scale(s, s); birdHead(c, id, o.face || {}); c.restore(); }

const VEHICLES = {
  plane(c, b, o) {
    const t = o.t || 0;
    poly(c, [-62, -6, -86, -44, -64, -46, -42, -8], b.dark, 4);
    passengerAt(c, o, -36, -10);
    headAt(c, b.id, 6, -30, 0.62, o);
    ell(c, 0, 0, 76, 23, b.color, 4.5);
    line(c, [-60, 4, 56, 4], 6, '#fff');
    c.beginPath(); c.moveTo(22, -20); c.quadraticCurveTo(40, -40, 52, -14); paint(c, 'rgba(190,235,255,.75)', 3.5);
    ell(c, -4, 12, 42, 9, b.dark, 4);
    ell(c, -66, -2, 16, 5, b.dark, 3.5);
    c.globalAlpha = 0.5; ell(c, 82, 0, 4, 32 * Math.abs(Math.sin(t * 30)) + 4, '#d6dbe6', 2.5); c.globalAlpha = 1;
    circ(c, 78, 0, 8, '#ff6b3d', 3.5);
  },
  car(c, b, o) {
    const t = o.t || 0, spin = o.spin || 0;
    line(c, [-36, -12, -36, -50, -14, -50], 9);
    line(c, [-36, -12, -36, -50, -14, -50], 4, '#8d93a0');
    passengerAt(c, o, -50, -12);
    headAt(c, b.id, -6, -30, 0.6, o);
    c.beginPath(); c.moveTo(-74, -14); c.lineTo(20, -14); c.lineTo(36, -2); c.lineTo(70, 0); c.quadraticCurveTo(78, 2, 76, 14);
    c.lineTo(76, 22); c.lineTo(-74, 22); c.closePath(); paint(c, b.color, 4.5);
    line(c, [-64, 4, 62, 6], 5, '#fff');
    line(c, [20, -14, 30, -44], 6); line(c, [20, -14, 30, -44], 3, '#bfe9ff');
    circ(c, 70, 6, 5, '#fff27a', 2.5);
    for (const wx of [-42, 44]) {
      circ(c, wx, 24, 21, '#2d2f3a', 4);
      circ(c, wx, 24, 9, '#c9ced8', 3);
      for (let k = 0; k < 3; k++) { const a = spin + k * TAU / 3; line(c, [wx + Math.cos(a) * 9, 24 + Math.sin(a) * 9, wx + Math.cos(a) * 18, 24 + Math.sin(a) * 18], 3, '#555a68'); }
    }
    void t;
  },
  boat(c, b, o) {
    const t = o.t || 0;
    rr(c, -92, -26, 14, 30, 4, '#4a4f60', 3.5);
    passengerAt(c, o, -52, -8);
    headAt(c, b.id, -8, -30, 0.6, o);
    c.beginPath(); c.moveTo(-82, -12); c.lineTo(66, -12); c.quadraticCurveTo(92, -10, 86, -4);
    c.quadraticCurveTo(64, 24, 34, 26); c.lineTo(-74, 26); c.closePath(); paint(c, b.color, 4.5);
    line(c, [-74, 6, 70, 2], 6, '#fff');
    poly(c, [12, -12, 26, -38, 34, -38, 34, -12], 'rgba(190,235,255,.8)', 3.5);
    if (o.moving) {
      c.globalAlpha = 0.85;
      for (let i = 0; i < 4; i++) { const d = wrap(t * 2 + i / 4, 1); circ(c, -84 - d * 40, 20 - d * 10, 7 * (1 - d) + 2, '#fff'); }
      c.globalAlpha = 1;
    }
  },
  sub(c, b, o) {
    const t = o.t || 0;
    poly(c, [-70, -4, -88, -24, -88, 24, -70, 4], b.dark, 4);
    c.globalAlpha = 0.5; ell(c, -94, 0, 4, 22 * Math.abs(Math.sin(t * 20)) + 4, '#d6dbe6', 2.5); c.globalAlpha = 1;
    passengerAt(c, o, 0, -54);
    line(c, [14, -54, 14, -72, 28, -72], 9); line(c, [14, -54, 14, -72, 28, -72], 4, '#8d93a0');
    rr(c, -22, -58, 44, 28, 10, b.color, 4);
    rr(c, -76, -34, 152, 68, 34, b.color, 4.5);
    for (const x of [-50, -30, -10]) circ(c, x, 20, 3, b.dark);
    circ(c, 30, 0, 26, '#bfe9ff');
    c.save(); c.beginPath(); c.arc(30, 0, 25, 0, TAU); c.clip();
    headAt(c, b.id, 24, 6, 0.58, o);
    c.globalAlpha = 0.35; ell(c, 22, -12, 10, 6, '#fff', 0, -0.5); c.globalAlpha = 1;
    c.restore();
    circ(c, 30, 0, 26, null, 0); c.lineWidth = 8; c.strokeStyle = '#c9ced8'; c.stroke();
    circ(c, 30, 0, 30, null, 4); circ(c, 30, 0, 22, null, 3);
  },
};
function drawVehicle(c, kind, b, o = {}) { VEHICLES[kind](c, b, o); }

// ---------- stars, obstacles ----------
function drawStar(c, x, y, r, rot = 0) {
  starPath(c, x, y, r, rot); paint(c, '#ffd93b', 3);
  starPath(c, x - r * 0.1, y - r * 0.12, r * 0.45, rot); c.fillStyle = '#fff6b8'; c.fill();
}

const OBSTACLES = {
  cloud(c, t) {
    const pts = [[-30, 6, 20], [-10, -12, 24], [16, -8, 22], [32, 8, 18], [0, 10, 24]];
    for (const [x, y, r] of pts) circ(c, x, y, r + 2.5, INK);
    for (const [x, y, r] of pts) circ(c, x, y, r, '#7c8499');
    poly(c, [-4, 28, 8, 28, 0, 42, 12, 42, -6, 62, -2, 46, -12, 46], '#ffe14a', 3);
    for (const s of [-1, 1]) { ell(c, s * 10, 0, 3.4, 4, INK); line(c, [s * 4, -8, s * 15, -5], 3); }
    c.beginPath(); c.arc(0, 14, 6, 1.15 * Math.PI, 1.85 * Math.PI); paint(c, null, 3);
    void t;
  },
  rock(c) {
    c.beginPath(); c.moveTo(-32, 2); c.quadraticCurveTo(-34, -34, -6, -40); c.quadraticCurveTo(26, -42, 32, -14); c.quadraticCurveTo(36, 2, 30, 2); c.closePath();
    paint(c, '#9aa0ad', 4);
    ell(c, -10, -26, 9, 5, '#c3c8d2', 0, -0.4);
    line(c, [6, -30, 12, -18, 22, -16], 3);
  },
  log(c) {
    rr(c, -40, -30, 80, 30, 15, '#a66b3a', 4);
    for (const x of [-20, 0, 18]) line(c, [x, -26, x + 4, -6], 2.5, '#7a4b25');
    ell(c, 36, -15, 9, 14, '#e0b27a', 3.5); ell(c, 36, -15, 4, 7, null, 2.5);
  },
  searock(c, t) {
    poly(c, [-34, 4, -28, -26, -10, -46, 8, -38, 22, -52, 34, -20, 36, 4], '#8b93a3', 4);
    line(c, [-10, -36, -4, -18], 3);
    c.globalAlpha = 0.9; ell(c, 0, 4 + Math.sin(t * 3) * 1.5, 44, 8, '#fff'); c.globalAlpha = 1;
  },
  buoy(c, t) {
    c.save(); c.rotate(Math.sin(t * 3) * 0.12);
    c.beginPath(); c.moveTo(-22, 0); c.lineTo(-12, -44); c.lineTo(12, -44); c.lineTo(22, 0); c.closePath(); paint(c, '#ff4d4d', 4);
    c.save(); c.clip(); c.fillStyle = '#fff'; c.fillRect(-30, -30, 60, 12); c.restore();
    c.beginPath(); c.moveTo(-22, 0); c.lineTo(-12, -44); c.lineTo(12, -44); c.lineTo(22, 0); c.closePath(); paint(c, null, 4);
    line(c, [0, -44, 0, -60], 4); circ(c, 0, -62, 5, '#ffe14a', 3);
    c.restore();
    c.globalAlpha = 0.9; ell(c, 0, 2, 34, 7, '#fff'); c.globalAlpha = 1;
  },
  jelly(c, t) {
    for (let i = 0; i < 4; i++) {
      const x = -12 + i * 8, w = Math.sin(t * 5 + i) * 5;
      tube(c, [x, 6, x + w, 20, x - w, 34], 3, '#ffc4e6');
    }
    c.globalAlpha = 0.92;
    c.beginPath(); c.ellipse(0, 4, 24, 26, 0, Math.PI, 0); c.quadraticCurveTo(0, 14, -24, 4); paint(c, '#ff9ad5', 4);
    c.globalAlpha = 1;
    for (const s of [-1, 1]) ell(c, s * 8, -6, 3, 3.6, INK);
    c.beginPath(); c.arc(0, 0, 4, 0.15 * Math.PI, 0.85 * Math.PI); paint(c, null, 2.5);
  },
};
function drawObstacle(c, type, t) { OBSTACLES[type](c, t); }

// ---------- rescue targets (origin where the animal sits) ----------
function grassTuft(c, x, y, s = 1) {
  c.beginPath(); c.moveTo(x - 14 * s, y); c.lineTo(x - 8 * s, y - 18 * s); c.lineTo(x - 3 * s, y - 6 * s); c.lineTo(x + 2 * s, y - 22 * s);
  c.lineTo(x + 6 * s, y - 6 * s); c.lineTo(x + 12 * s, y - 16 * s); c.lineTo(x + 15 * s, y); c.closePath(); paint(c, '#4fae3c', 3);
}
function flower(c, x, y, col) {
  line(c, [x, y, x, y - 18], 3, '#3d8f2e');
  for (let k = 0; k < 5; k++) { const a = k * TAU / 5; circ(c, x + Math.cos(a) * 5, y - 20 + Math.sin(a) * 5, 4, col, 2); }
  circ(c, x, y - 20, 3.5, '#ffd21f', 2);
}

// Draws the place; calls drawSelf() where the animal belongs in the layering.
function drawTarget(c, m, t, o, drawSelf) {
  const freed = o.freed || 0; // 0..1: how far the net/boulder has gone
  switch (m.target) {
    case 'searock':
      poly(c, [-62, 70, -52, 18, -30, 2, 8, 6, 36, -2, 54, 24, 66, 70], '#8b93a3', 4);
      line(c, [-30, 20, -18, 44], 3); line(c, [30, 14, 40, 38], 3);
      drawSelf();
      c.globalAlpha = 0.9; ell(c, 0, 66 + Math.sin(t * 3) * 2, 80, 10, '#fff'); c.globalAlpha = 1;
      break;
    case 'rowboat': {
      c.save(); c.rotate(Math.sin(t * 2.5) * 0.06);
      drawSelf();
      c.beginPath(); c.moveTo(-52, -8); c.lineTo(52, -8); c.quadraticCurveTo(46, 22, 30, 24); c.lineTo(-30, 24); c.quadraticCurveTo(-46, 22, -52, -8); c.closePath();
      paint(c, '#c0834a', 4);
      line(c, [-44, 6, 44, 6], 3, '#8f5a2c');
      c.restore();
      c.globalAlpha = 0.85; ell(c, 0, 24, 66, 7, '#fff'); c.globalAlpha = 1;
      break;
    }
    case 'net':
      for (const x of [-60, 52]) { tube(c, [x, 4, x + Math.sin(t * 2 + x) * 6, -40, x, -80], 6, '#3fae5a'); }
      drawSelf();
      if (freed < 1) {
        c.save(); c.globalAlpha = 1 - freed; c.translate(0, freed * -60);
        c.beginPath(); c.ellipse(0, -26, 44, 38, 0, 0, TAU); c.save(); c.clip();
        c.strokeStyle = '#6b4a2a'; c.lineWidth = 3;
        for (let k = -6; k <= 6; k++) { c.beginPath(); c.moveTo(k * 12 - 50, -70); c.lineTo(k * 12 + 50, 20); c.stroke(); c.beginPath(); c.moveTo(k * 12 + 50, -70); c.lineTo(k * 12 - 50, 20); c.stroke(); }
        c.restore();
        c.beginPath(); c.ellipse(0, -26, 44, 38, 0, 0, TAU); c.lineWidth = 4; c.strokeStyle = '#6b4a2a'; c.stroke();
        for (const a of [0.3, 1.6, 2.9, 4.3, 5.4]) circ(c, Math.cos(a) * 44, -26 + Math.sin(a) * 38, 5, '#ffb347', 2.5);
        c.restore();
      }
      break;
    case 'cave':
      ell(c, 0, -34, 62, 52, '#163a6e');
      drawSelf();
      c.beginPath(); c.ellipse(0, -34, 62, 52, 0, Math.PI, 0); c.lineTo(84, 4); c.lineTo(84, -40); c.quadraticCurveTo(80, -112, 0, -112);
      c.quadraticCurveTo(-80, -112, -84, -40); c.lineTo(-84, 4); c.closePath(); paint(c, '#6f7f99', 4);
      for (const [x, y] of [[-60, -66], [50, -80], [-20, -96]]) circ(c, x, y, 5, '#8796ad');
      c.save(); c.translate(26 + freed * 120, -22 - Math.sin(freed * Math.PI) * 40); c.rotate(freed * 4);
      circ(c, 0, 0, 26, '#9aa0ad', 4); ell(c, -8, -8, 7, 4, '#c3c8d2', 0, -0.4);
      c.restore();
      break;
    case 'peak':
    case 'snowpeak':
      poly(c, [-44, 4, -30, -2, 28, -2, 46, 6, 90, 600, -90, 600], m.target === 'peak' ? '#a8927a' : '#8d97ab', 4);
      line(c, [-20, 40, -6, 80, -24, 130], 3); line(c, [24, 60, 34, 120], 3);
      if (m.target === 'snowpeak') poly(c, [-44, 4, -30, -2, 28, -2, 46, 6, 38, 22, 22, 12, 6, 26, -12, 12, -30, 22], '#fff', 3.5);
      drawSelf();
      break;
    case 'stump':
      for (const [x, s] of [[-70, 1], [72, 1.2]]) { circ(c, x, 30, 28 * s, '#3fa34d', 3.5); circ(c, x + 16 * s, 22, 20 * s, '#4cbb5a', 3.5); }
      rr(c, -34, 0, 68, 42, 8, '#a66b3a', 4);
      ell(c, 0, 0, 34, 9, '#e0b27a', 4); ell(c, 0, 0, 18, 4.5, null, 2.5);
      drawSelf();
      break;
    case 'meadow':
      for (const [x, col] of [[-56, '#ff7aa2'], [-34, '#fff'], [44, '#b06cf0'], [66, '#ff7aa2']]) flower(c, x, 2, col);
      drawSelf();
      grassTuft(c, -18, 4); grassTuft(c, 22, 4, 0.9);
      break;
  }
}

// ---------- badges ----------
function drawBadge(c, m, x, y, r, earned, t) {
  if (!earned) {
    circ(c, x, y, r, 'rgba(255,255,255,.45)');
    c.setLineDash([6, 6]); circ(c, x, y, r, null, 3); c.setLineDash([]);
    c.globalAlpha = 0.3; starPath(c, x, y, r * 0.4); paint(c, '#8a7a5a'); c.globalAlpha = 1;
    return;
  }
  const b = BIRD_BY_VEHICLE[m.vehicle];
  starPath(c, x, y, r * 1.2, t * 0.4, 10, 0.8); paint(c, '#ffd93b', 3);
  circ(c, x, y, r, b.soft, 4);
  c.save(); c.beginPath(); c.arc(x, y, r - 2, 0, TAU); c.clip();
  c.translate(x, y + r * 0.95); const k = r / 40; c.scale(k, k); drawAnimal(c, m.animal, t, 'happy');
  c.restore();
  c.beginPath(); c.arc(x, y, r - 3, 0, TAU); c.lineWidth = 5; c.strokeStyle = b.color; c.stroke();
  circ(c, x, y, r, null, 4);
}

// ---------- scenery ----------
function cloud(c, x, y, s) {
  const p = [[-26, 4, 16], [-8, -8, 20], [14, -4, 17], [28, 6, 13], [0, 8, 18]];
  for (const [a, b, r] of p) circ(c, x + a * s, y + b * s, (r + 2) * s, 'rgba(34,38,59,.18)');
  for (const [a, b, r] of p) circ(c, x + a * s, y + b * s, r * s, '#fff');
}
function skyGrad(c, w, h, top, bot) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bot);
  c.fillStyle = g; c.fillRect(-2, -2, w + 4, h + 4);
}
function sun(c, x, y, t) {
  c.save(); c.translate(x, y); c.rotate(t * 0.2);
  for (let k = 0; k < 10; k++) { c.rotate(TAU / 10); line(c, [0, 44, 0, 58], 6, '#ffd21f'); }
  c.restore();
  circ(c, x, y, 36, '#ffe066', 4);
}
function cloudLayer(c, cam, w, y0, spread, f) {
  const sp = 330, off = cam * f;
  for (let i = Math.floor(off / sp) - 1; i <= Math.floor((off + w) / sp) + 1; i++) {
    const x = i * sp - off + hash(i) * 120, y = y0 + hash(i + 7) * spread;
    cloud(c, x, y, 0.7 + hash(i + 3) * 0.5);
  }
}
function humps(c, cam, w, base, minH, maxH, sp, f, color, seed, snow) {
  const off = cam * f;
  for (let i = Math.floor(off / sp) - 2; i <= Math.floor((off + w) / sp) + 2; i++) {
    const x = i * sp - off, hh = minH + hash(i + seed) * (maxH - minH), hw = sp * (0.8 + hash(i + seed + 1) * 0.5);
    poly(c, [x - hw, base + 2, x, base - hh, x + hw, base + 2], color, 4);
    if (snow) poly(c, [x - hw * 0.26, base - hh * 0.74, x, base - hh, x + hw * 0.26, base - hh * 0.74, x + hw * 0.1, base - hh * 0.68, x - hw * 0.08, base - hh * 0.76], '#fff', 3);
  }
}

function drawScene(c, kind, cam, w, h, t, o = {}) {
  if (kind === 'sky') {
    skyGrad(c, w, h, '#62bfff', '#d8f1ff');
    sun(c, w - 110, 86, t);
    cloudLayer(c, cam, w, 40, 160, 0.2);
    humps(c, cam, w, h - 60, 140, 230, 230, 0.15, '#a9c2e8', 11, true);
    humps(c, cam, w, h + 10, 110, 190, 170, 0.45, '#8a94ae', 23, true);
    c.fillStyle = '#6fbf5a'; c.fillRect(-2, h - 20, w + 4, 30);
  } else if (kind === 'road') {
    skyGrad(c, w, h, '#86d6ff', '#eaf9ff');
    sun(c, w - 110, 80, t);
    cloudLayer(c, cam, w, 36, 120, 0.12);
    const hb = h - 170;
    c.beginPath(); c.moveTo(-2, h);
    for (let x = -2; x <= w + 12; x += 12) c.lineTo(x, hb - 34 - Math.sin((x + cam * 0.2) / 160) * 26 - Math.sin((x + cam * 0.2) / 61) * 8);
    c.lineTo(w + 12, h); c.closePath(); paint(c, '#9bd88a', 4);
    const off = cam * 0.5, sp = 150;
    for (let i = Math.floor(off / sp) - 1; i <= Math.floor((off + w) / sp) + 1; i++) {
      const x = i * sp - off + hash(i) * 60, s = 0.8 + hash(i + 2) * 0.5;
      rr(c, x - 6 * s, hb - 40 * s, 12 * s, 44 * s, 3, '#8a5a32', 3);
      if (hash(i + 5) < 0.5) circ(c, x, hb - 58 * s, 30 * s, '#3fa34d', 3.5);
      else poly(c, [x - 30 * s, hb - 30 * s, x, hb - 110 * s, x + 30 * s, hb - 30 * s], '#2f8f4a', 3.5);
    }
    const g = o.ground || (() => h - 110);
    c.beginPath(); c.moveTo(-2, h + 2);
    for (let x = -2; x <= w + 12; x += 10) c.lineTo(x, g(cam + x));
    c.lineTo(w + 12, h + 2); c.closePath(); paint(c, '#63b648');
    c.beginPath();
    for (let x = -2; x <= w + 12; x += 10) c.lineTo(x, g(cam + x) + 12);
    c.lineWidth = 24; c.strokeStyle = '#d9b37a'; c.lineJoin = 'round'; c.stroke();
    c.beginPath();
    for (let x = -2; x <= w + 12; x += 10) c.lineTo(x, g(cam + x));
    c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
    c.beginPath();
    for (let x = -2; x <= w + 12; x += 10) c.lineTo(x, g(cam + x) + 24);
    c.lineWidth = 3; c.stroke();
    const off2 = cam, sp2 = 110;
    for (let i = Math.floor(off2 / sp2) - 1; i <= Math.floor((off2 + w) / sp2) + 1; i++) {
      const x = i * sp2 - off2 + hash(i + 9) * 50;
      grassTuft(c, x, Math.min(h + 4, g(cam + x) + 60 + hash(i) * 30), 0.8);
    }
  } else if (kind === 'sea') {
    const hy = h * 0.4;
    skyGrad(c, w, hy + 4, '#6cc8ff', '#e6f7ff');
    sun(c, w - 110, 70, t);
    cloudLayer(c, cam, w, 30, hy - 100, 0.08);
    const off = cam * 0.06, sp = 700;
    for (let i = Math.floor(off / sp) - 1; i <= Math.floor((off + w) / sp) + 1; i++) {
      if (hash(i + 4) < 0.35) continue;
      const x = i * sp - off + hash(i) * 200;
      c.beginPath(); c.ellipse(x, hy + 2, 90, 34, 0, Math.PI, 0); paint(c, '#7cc96a', 3.5);
      line(c, [x + 10, hy - 30, x + 18, hy - 76], 5, '#8a5a32');
      for (const a of [-2.6, -2, -1.2, -0.5]) ell(c, x + 18 + Math.cos(a) * 18, hy - 78 + Math.sin(a) * 8, 18, 6, '#3fa34d', 2.5, a);
    }
    const g = c.createLinearGradient(0, hy, 0, h); g.addColorStop(0, '#4cc3ff'); g.addColorStop(1, '#1677d6');
    c.fillStyle = g; c.fillRect(-2, hy, w + 4, h - hy + 2);
    line(c, [-2, hy, w + 2, hy], 3.5);
    c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 3; c.lineCap = 'round';
    for (let r = 0; r < 6; r++) {
      const y = hy + 22 + r * (h - hy) / 6.2, f = 0.35 + r * 0.13, sp2 = 120 + r * 20, off2 = cam * f - t * 10;
      for (let i = Math.floor(off2 / sp2) - 1; i <= Math.floor((off2 + w) / sp2) + 1; i++) {
        const x = i * sp2 - off2 + hash(i + r * 13) * 60;
        c.beginPath(); c.arc(x, y + 6, 10 + r * 1.5, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke();
      }
    }
  } else { // deep
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3cc0f0'); g.addColorStop(1, '#0d4b9a');
    c.fillStyle = g; c.fillRect(-2, -2, w + 4, h + 4);
    c.fillStyle = 'rgba(255,255,255,.08)';
    for (let i = 0; i < 5; i++) {
      const x = wrap(i * 260 - cam * 0.1, w + 400) - 200 + Math.sin(t * 0.6 + i) * 20;
      c.beginPath(); c.moveTo(x, -4); c.lineTo(x + 70, -4); c.lineTo(x + 220, h); c.lineTo(x + 120, h); c.closePath(); c.fill();
    }
    humps(c, cam, w, h - 30, 60, 140, 210, 0.3, '#2a5f9e', 5, false);
    c.beginPath(); c.moveTo(-2, h + 2);
    for (let x = -2; x <= w + 12; x += 12) c.lineTo(x, h - 46 + Math.sin((x + cam) / 70) * 5);
    c.lineTo(w + 12, h + 2); c.closePath(); paint(c, '#f0cf86', 4);
    const sp = 140, off = cam;
    for (let i = Math.floor(off / sp) - 1; i <= Math.floor((off + w) / sp) + 1; i++) {
      const x = i * sp - off + hash(i) * 70, hh = 50 + hash(i + 1) * 70, sw = Math.sin(t * 1.6 + i) * 10;
      tube(c, [x, h - 42, x + sw * 0.5, h - 42 - hh * 0.5, x + sw, h - 42 - hh], 7, hash(i + 2) < 0.5 ? '#3fae5a' : '#2e9a6e');
    }
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      const x = wrap(i * 137 - cam * 0.6, w + 40) - 20 + Math.sin(t * 2 + i) * 6, y = h - wrap(t * 50 + i * 97, h + 40);
      c.beginPath(); c.arc(x, y, 4 + (i % 3) * 2, 0, TAU); c.stroke();
    }
  }
}

window.PH = { INK, TAU, BIRDS, BIRD_BY_VEHICLE, ell, circ, rr, rrPath, poly, line, tube, starPath, paint, hash, wrap,
  drawBird, birdHead, drawAnimal, drawVehicle, drawStar, drawObstacle, drawTarget, drawBadge, drawScene, cloud, sun, skyGrad };
})();
