// q327: what fills the rooms. Skirting and cornices, pictures, screens, signs, lamps, pipes and what stands on tables and shelves,
// put in room by room from the map's own plan. Everything here is for the eyes only: nothing on the floor sticks out further than
// a player's shoulder keeps clear of the wall or furniture it belongs to, so nothing you see fails to stop you.
// Each storey is at most three drawings (lit, glowing, halos): every picture and colour shares one sheet, painted for the map in hand.
import * as THREE from '../../vendor/three.module.min.js';
import { sheen } from '../mats.js';
import { DRESS } from './dress-maps.js';

let seed = 1; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)];
const lit = sheen({ map: new THREE.Texture() }, 'satin'), glowM = new THREE.MeshBasicMaterial({ map: new THREE.Texture(), fog: false }), haloM = new THREE.MeshBasicMaterial({ map: new THREE.Texture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, vertexColors: true });
let steamers = [];

// ---------- the sheet ----------
const W = 2048, PAD = 4;
class Sheet {
  constructor() { this.cells = new Map(); this.x = 0; this.y = 0; this.row = 0; this.todo = []; }
  cell(key, w, h, paint) {
    let c = this.cells.get(key); if (c) return c;
    if (this.x + w + PAD * 2 > W) { this.x = 0; this.y += this.row; this.row = 0; }
    c = { x: this.x + PAD, y: this.y + PAD, w, h }; this.x += w + PAD * 2; this.row = Math.max(this.row, h + PAD * 2);
    this.cells.set(key, c); this.todo.push([c, paint]); return c;
  }
  color(col) { return this.cell(col, 8, 8, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); }); }
  finish() {
    const h = Math.max(64, Math.min(4096, Math.ceil((this.y + this.row) / 256) * 256)), c = document.createElement('canvas'); c.width = W; c.height = h; const g = c.getContext('2d');
    // each picture is drawn a little oversize first, so its neighbour never bleeds in when it is seen from far off
    for (const [q, paint] of this.todo) { const o = document.createElement('canvas'); o.width = q.w; o.height = q.h; paint(o.getContext('2d'), q.w, q.h); g.drawImage(o, q.x - PAD, q.y - PAD, q.w + PAD * 2, q.h + PAD * 2); g.drawImage(o, q.x, q.y); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { t, h };
  }
}
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; this.c = []; }
  // four corners a b c d going round, their normal, their places on the sheet
  quad(a, b, c, d, n, uv, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], m = Array.isArray(n[0]) ? n[0] : n;
    const flip = (uy * vz - uz * vy) * m[0] + (uz * vx - ux * vz) * m[1] + (ux * vy - uy * vx) * m[2] < 0, k = this.p.length / 3, ns = Array.isArray(n[0]) ? n : [n, n, n, n];
    [a, b, c, d].forEach((v, j) => { this.p.push(...v); this.n.push(...ns[j]); this.uv.push(...uv[j]); if (col) this.c.push(...col); });
    if (flip) this.i.push(k, k + 2, k + 1, k, k + 3, k + 2); else this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  mesh(mat, h) {
    if (!this.p.length) return null; const g = new THREE.BufferGeometry(), uv = this.uv; for (let i = 0; i < uv.length; i += 2) { uv[i] /= h ? W : 1; if (h) uv[i + 1] = 1 - uv[i + 1] / h; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m;
  }
}
const mid = c => { const p = [c.x + c.w / 2, c.y + c.h / 2]; return [p, p, p, p]; }, full = c => [[c.x, c.y + c.h], [c.x + c.w, c.y + c.h], [c.x + c.w, c.y], [c.x, c.y]];

// ---------- a place to build: u to the right as you face it, d out toward you, y up ----------
class Frame {
  constructor(D, f, o, n) { this.D = D; this.f = f; this.o = o; this.n = n; this.r = [n[1], -n[0]]; }
  at(u, d, y) { return [this.o[0] + this.r[0] * u + this.n[0] * d, this.o[1] + y, this.o[2] + this.r[1] * u + this.n[1] * d]; }
  shift(u, d, y, turn = 0) { const c = [[this.n[0], this.n[1]], [this.r[0], this.r[1]], [-this.n[0], -this.n[1]], [-this.r[0], -this.r[1]]][turn & 3]; return new Frame(this.D, this.f, this.at(u, d, y), c); }
  sk(s, glow) { return typeof s === 'string' ? (glow ? this.D.glow : this.D.lit).color(s) : s; }
  // faces: F front, B back, L R sides, T top, U under. front: a picture (from D.pic / D.gpic) or a colour
  box(u0, u1, d0, d1, y0, y1, skin, front = null, faces = 'FLRTU') {
    const P = (u, d, y) => this.at(u, d, y), g = this.D.geo(this.f), n = this.n, r = this.r, c = mid(this.sk(skin)), fc = front ? (typeof front === 'string' ? mid(this.sk(front)) : full(front)) : c;
    if (faces.includes('F')) g.quad(P(u0, d1, y0), P(u1, d1, y0), P(u1, d1, y1), P(u0, d1, y1), [n[0], 0, n[1]], fc);
    if (faces.includes('B')) g.quad(P(u1, d0, y0), P(u0, d0, y0), P(u0, d0, y1), P(u1, d0, y1), [-n[0], 0, -n[1]], c);
    if (faces.includes('L')) g.quad(P(u0, d0, y0), P(u0, d1, y0), P(u0, d1, y1), P(u0, d0, y1), [-r[0], 0, -r[1]], c);
    if (faces.includes('R')) g.quad(P(u1, d1, y0), P(u1, d0, y0), P(u1, d0, y1), P(u1, d1, y1), [r[0], 0, r[1]], c);
    if (faces.includes('T')) g.quad(P(u0, d1, y1), P(u1, d1, y1), P(u1, d0, y1), P(u0, d0, y1), [0, 1, 0], c);
    if (faces.includes('U')) g.quad(P(u0, d0, y0), P(u1, d0, y0), P(u1, d1, y0), P(u0, d1, y0), [0, -1, 0], c);
  }
  // a flat picture facing out, lit or glowing; flat: lying on a top, read from the front
  pic(u0, u1, d, y0, y1, cell, glow = false) { const n = this.n, P = (u, y) => this.at(u, d, y); this.D.geo(this.f, glow ? 'g' : 'l').quad(P(u0, y0), P(u1, y0), P(u1, y1), P(u0, y1), [n[0], 0, n[1]], typeof cell === 'string' ? mid(this.sk(cell, glow)) : full(cell)); }
  flat(u0, u1, d0, d1, y, cell, glow = false, dir = 1) { const P = (u, d) => this.at(u, d, y); this.D.geo(this.f, glow ? 'g' : 'l').quad(P(u0, d1), P(u1, d1), P(u1, d0), P(u0, d0), [0, dir, 0], typeof cell === 'string' ? mid(this.sk(cell, glow)) : full(cell)); }
  // a round bar along 'y', 'u' or 'd' from a to b about the point (p, q); r2: the radius at the far end
  tube(axis, p, q, a, b, rad, skin, N = 8, caps = true, glow = false, r2 = rad) {
    const g = this.D.geo(this.f, glow ? 'g' : 'l'), c = mid(this.sk(skin, glow)), pc = typeof skin === 'string' ? null : full(skin), ends = caps === 2 || (caps && axis === 'u'), V = (t, h, ra) => { const x = Math.cos(t) * ra, z = Math.sin(t) * ra; return axis === 'y' ? this.at(p + x, q + z, h) : axis === 'u' ? this.at(h, p + x, q + z) : this.at(p + x, h, q + z); };
    const O = h => V(0, h, 0), nr = t => { const a0 = O(a), b0 = V(t, a, 1); return [b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]]; };
    for (let i = 0; i < N; i++) { const t = i / N * 6.28319, s = (i + 1) / N * 6.28319, n0 = nr(t), n1 = nr(s); g.quad(V(t, a, rad), V(s, a, rad), V(s, b, r2), V(t, b, r2), [n0, n1, n1, n0], pc || c);
      if (caps) for (const [h, ra, e] of ends ? [[a, rad, -1], [b, r2, 1]] : [[b, r2, 1]]) { const A = O(a), B = O(b), L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) || 1, dir = [(B[0] - A[0]) / L * e, (B[1] - A[1]) / L * e, (B[2] - A[2]) / L * e]; if (i % 2 === 0) { const m = (i + 1) / N * 6.28319, k = (i + 2) / N * 6.28319; g.quad(O(h), V(t, h, ra), V(m, h, ra), V(k, h, ra), dir, c); } } }
  }
  // a soft glow in the air or on a wall: additive, colour [r, g, b] 0..1
  halo(u, d, y, w, h, col, up = false) { const g = this.D.geo(this.f, 'h'), n = this.n, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; if (up) g.quad(this.at(u - w, d + h, y), this.at(u + w, d + h, y), this.at(u + w, d - h, y), this.at(u - w, d - h, y), [0, up === true ? 1 : up, 0], uv, col); else g.quad(this.at(u - w, d, y - h), this.at(u + w, d, y - h), this.at(u + w, d, y + h), this.at(u - w, d, y + h), [n[0], 0, n[1]], uv, col); }
}

// ---------- pieces used on every map ----------
const FONT = 'Arial, sans-serif';
export const PIECES = {
  picture(F, u, y, w, h, style) {   // a framed picture: mat, thin dark frame
    const c = F.D.pic('art' + style, 256, Math.round(256 * h / w), g => ART(g, style)); F.box(u - w / 2 - 0.03, u + w / 2 + 0.03, 0, 0.03, y - h / 2 - 0.03, y + h / 2 + 0.03, style % 2 ? '#1b1c1e' : '#6d5236', null, 'FLRTU'); F.pic(u - w / 2, u + w / 2, 0.032, y - h / 2, y + h / 2, c);
  },
  screen(F, u, y, w, h, key, paint, pw = 512) { const c = F.D.gpic('scr' + key, pw, Math.round(pw * h / w), paint); F.box(u - w / 2 - 0.025, u + w / 2 + 0.025, 0, 0.05, y - h / 2 - 0.025, y + h / 2 + 0.035, '#111214'); F.pic(u - w / 2, u + w / 2, 0.052, y - h / 2, y + h / 2, c, true); },
  board(F, u, y, w, h, key, paint, frame = '#8a9097', pw = 512) { const c = F.D.pic('brd' + key, pw, Math.round(pw * h / w), paint); F.box(u - w / 2 - 0.02, u + w / 2 + 0.02, 0, 0.02, y - h / 2 - 0.02, y + h / 2 + 0.02, frame); F.pic(u - w / 2, u + w / 2, 0.022, y - h / 2, y + h / 2, c); },
  sconce(F, u, y, col = [0.5, 0.36, 0.2]) { F.box(u - 0.04, u + 0.04, 0, 0.05, y - 0.09, y + 0.09, '#2a2723'); F.tube('y', u, 0.1, y - 0.1, y + 0.12, 0.055, SHADE(F.D), 10, false, true, 0.07); F.halo(u, 0.012, y + 0.25, 0.62, 0.85, col); },
  clock(F, u, y) { F.tube('d', u, y, 0, 0.03, 0.16, '#1c1d20', 16); const c = F.D.pic('clock', 128, 128, (g, w) => { g.fillStyle = '#1c1d20'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.fillStyle = '#f2f0ea'; g.beginPath(); g.arc(0, 0, w * 0.46, 0, 7); g.fill(); g.strokeStyle = '#222'; for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.fillStyle = '#222'; g.fillRect(-2, -w * 0.42, 4, 10); g.restore(); } g.lineWidth = 5; g.beginPath(); g.moveTo(-18, -20); g.lineTo(0, 0); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(26, -34); g.lineTo(0, 0); g.stroke(); }); F.pic(u - 0.115, u + 0.115, 0.032, y - 0.115, y + 0.115, c); },
  extinguisher(F, u) { F.tube('y', u, 0.1, 0.5, 0.95, 0.075, '#b3211c', 10); F.tube('y', u, 0.1, 0.95, 1.04, 0.03, '#1a1a1a', 6); F.box(u - 0.02, u + 0.09, 0.08, 0.12, 1.0, 1.03, '#1a1a1a'); const c = F.D.pic('ext', 128, 128, (g, w) => { g.fillStyle = '#b3211c'; g.fillRect(0, 0, w, w); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, w - 12); g.fillRect(48, 46, 32, 62); g.fillRect(56, 30, 16, 14); g.fillRect(72, 30, 26, 7); }); F.pic(u - 0.1, u + 0.1, 0.008, 1.55, 1.75, c); },
  plant(F, u, d, h = 1.1) {   // a pot and a fan of leaves
    F.tube('y', u, d, 0, 0.34, 0.12, '#3b3f44', 10, true, false, 0.16); F.tube('y', u, d, 0.33, 0.345, 0.145, '#33251a', 8);
    const g = F.D.geo(F.f), greens = ['#35642f', '#2b5427', '#487c3a'];
    for (let i = 0; i < 11; i++) { const a = i * 2.4 + R(), lean = 0.12 + R() * 0.2, L = (h - 0.34) * (0.65 + R() * 0.35), w = 0.045 + R() * 0.03, ca = Math.cos(a), sa = Math.sin(a), c = mid(F.sk(greens[i % 3])); let p0 = [u, d, 0.34], prev = null;
      for (let k = 0; k <= 3; k++) { const t = k / 3, x = u + ca * lean * t * t, z = Math.max(0.03, d + sa * lean * t * t), y = 0.34 + L * (t - 0.18 * t * t), ww = w * (k === 0 ? 0.35 : k === 3 ? 0.1 : 1), A = F.at(x - sa * ww, Math.max(0.02, z + ca * ww), y), B = F.at(x + sa * ww, Math.max(0.02, z - ca * ww), y); if (prev) { const n = [0, 1, 0]; g.quad(prev[0], prev[1], B, A, [ca * 0.5 * F.n[0], 0.8, ca * 0.5 * F.n[1]], c); g.quad(prev[0], prev[1], B, A, [-ca * 0.3 * F.n[0], -0.9, -ca * 0.3 * F.n[1]], c); } prev = [A, B]; } }
  },
  vent(F, u, y, w = 0.6, h = 0.3) { const c = F.D.pic('vent', 128, 64, (g, w2, h2) => { g.fillStyle = '#c9ccd0'; g.fillRect(0, 0, w2, h2); for (let i = 0; i < 7; i++) { g.fillStyle = '#4b5056'; g.fillRect(8, 7 + i * 8, w2 - 16, 4); } }); F.box(u - w / 2, u + w / 2, 0, 0.02, y - h / 2, y + h / 2, '#c9ccd0', c); },
  chair(F, u, d, turn, col = '#2b3038', leg = '#8d949b') {   // tucked in, its back at the front (d is the table's edge)
    const C = F.shift(u, d, 0, turn); C.box(-0.21, 0.21, -0.36, 0.08, 0.43, 0.47, col); C.box(-0.2, 0.2, 0.09, 0.12, 0.6, 0.94, col, null, 'FBLRT'); for (const s of [-0.18, 0.15]) { C.box(s, s + 0.03, 0.08, 0.11, 0, 0.9, leg, null, 'FBLR'); C.box(s, s + 0.03, -0.34, -0.31, 0, 0.43, leg, null, 'FBLR'); }
  },
  laptop(F, u, d, y, turn = 0) { const c = F.D.gpic('lap', 256, 160, (g, w, h) => { g.fillStyle = '#17324d'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9eef3'; g.fillRect(14, 22, 150, 124); g.fillStyle = '#9fb2c4'; for (let i = 0; i < 9; i++) g.fillRect(24, 34 + i * 12, 60 + (i * 37) % 70, 5); g.fillStyle = '#2f79b8'; g.fillRect(176, 22, 66, 58); g.fillStyle = '#d9853b'; g.fillRect(176, 90, 66, 56); }); const L = F.shift(u, d, y, turn); L.box(-0.16, 0.16, -0.11, 0.11, 0, 0.015, '#8e949b'); L.box(-0.16, 0.16, -0.125, -0.115, 0.01, 0.22, '#6b7178', null, 'BLRT'); L.flat(-0.14, 0.14, -0.08, 0.02, 0.0165, '#24272b'); L.pic(-0.15, 0.15, -0.112, 0.022, 0.21, c, true); },
  monitor(F, u, d, y, key, paint, turn = 0, w = 0.52) { const L = F.shift(u, d, y, turn), h = w * 0.58, c = F.D.gpic('mon' + key, 256, 150, paint || DESK); L.box(-0.1, 0.1, -0.09, 0.09, 0, 0.015, '#1d1f22'); L.box(-0.025, 0.025, -0.03, -0.01, 0.01, 0.16, '#1d1f22'); L.box(-w / 2, w / 2, -0.02, 0.01, 0.1, 0.1 + h, '#16181a', null, 'BLRTU'); L.pic(-w / 2, w / 2, 0.0102, 0.1, 0.1 + h, '#16181a'); L.pic(-w / 2 + 0.015, w / 2 - 0.015, 0.012, 0.115, 0.085 + h, c, true); L.box(-0.21, 0.21, 0.16, 0.3, 0, 0.018, '#2a2d31'); },
  mug(F, u, d, y, col = '#e8e6e0') { F.tube('y', u, d, y, y + 0.09, 0.037, col, 8, false); F.tube('y', u, d, y + 0.079, y + 0.08, 0.036, '#2e1d12', 8); },
  papers(F, u, d, y, turn = 0) { const c = F.D.pic('page', 96, 128, (g, w, h) => { g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#555'; g.fillRect(12, 12, 46, 6); g.fillStyle = '#9a9a98'; for (let i = 0; i < 11; i++) g.fillRect(12, 28 + i * 8, 40 + (i * 29) % 34, 3); }); const L = F.shift(u, d, y, turn); L.box(-0.105, 0.105, -0.148, 0.148, 0, 0.012, '#e6e3da', null, 'FBLR'); L.flat(-0.105, 0.105, -0.148, 0.148, 0.0122, c); },
  lampT(F, u, d, y) { F.tube('y', u, d, y, y + 0.02, 0.07, '#8a6a34', 10); F.tube('y', u, d, y, y + 0.3, 0.012, '#8a6a34', 6); F.tube('y', u, d, y + 0.24, y + 0.42, 0.12, SHADE(F.D), 10, false, true, 0.08); F.halo(u, d, y + 0.004, 0.45, 0.45, [0.4, 0.28, 0.14], true); },
  books(F, u, d, y, n = 3) { const cols = ['#7b2f2a', '#23405e', '#e2dccd', '#3e5b3b', '#b98a3b']; let h = y; for (let i = 0; i < n; i++) { const t = 0.022 + R() * 0.02, w = 0.11 + R() * 0.04, o = (R() - 0.5) * 0.03; F.box(u - w + o, u + w + o, d - 0.085, d + 0.085, h, h + t, pick(cols)); h += t; } },
  plate(F, u, d, y) { F.tube('y', u, d, y, y + 0.012, 0.09, '#f3f1ec', 10, true, false, 0.125); F.box(u - 0.165, u - 0.15, d - 0.09, d + 0.09, y, y + 0.004, '#c9cdd2', null, 'T'); F.box(u + 0.15, u + 0.165, d - 0.09, d + 0.09, y, y + 0.004, '#c9cdd2', null, 'T'); },
  glass(F, u, d, y) { F.tube('y', u, d, y, y + 0.005, 0.03, '#c8d6da', 6); F.box(u - 0.004, u + 0.004, d - 0.004, d + 0.004, y, y + 0.08, '#c8d6da', null, 'FBLR'); F.tube('y', u, d, y + 0.08, y + 0.17, 0.02, '#a9bfc6', 6, false, false, 0.034); },
  bottle(F, u, d, y, col = '#2b4a2c') { F.tube('y', u, d, y, y + 0.19, 0.036, col, 6, false); F.tube('y', u, d, y + 0.19, y + 0.24, 0.036, col, 6, false, false, 0.014); F.tube('y', u, d, y + 0.24, y + 0.3, 0.014, '#1b1b1b', 4); F.box(u - 0.02, u + 0.02, d + 0.033, d + 0.034, y + 0.05, y + 0.13, '#e7dcc0', null, 'F'); },
  bowl(F, u, d, y, fruit = true) { F.tube('y', u, d, y, y + 0.08, 0.07, '#8b5a34', 12, true, false, 0.15); if (fruit) for (let i = 0; i < 6; i++) { const a = i * 1.05; F.tube('y', u + Math.cos(a) * 0.075, d + Math.sin(a) * 0.075, y + 0.06, y + 0.125, 0.035, ['#c23a26', '#d98a22', '#8aa233'][i % 3], 7, true, false, 0.02); } },
  pendant(F, u, d, y, top, col = '#1d1f21') { F.tube('y', u, d, y + 0.2, top, 0.006, '#1d1f21', 4, false); F.tube('y', u, d, y, y + 0.2, 0.17, col, 12, false, false, 0.05); F.flat(u - 0.09, u + 0.09, d - 0.09, d + 0.09, y + 0.03, '#ffe9c4', true, -1); F.halo(u, d, y + 0.02, 0.4, 0.4, [0.5, 0.36, 0.2], -1); },
  rug(F, u0, u1, d0, d1, style, y = 0.021) { const c = F.D.pic('rug' + style, 384, 256, (g, w, h) => RUG(g, w, h, style)); F.flat(u0, u1, d0, d1, y, c); },
  pipe(F, u0, u1, d, y, r = 0.06, col = '#9aa2a8', flange = true) { F.tube('u', d, y, u0, u1, r, col, 10); if (flange) for (let u = u0 + 0.6; u < u1 - 0.3; u += 2.2) { F.tube('u', d, y, u, u + 0.05, r * 1.45, col, 10); F.box(u + 0.01, u + 0.04, 0, d, y - 0.015, y + 0.015, '#6a7178'); } },
  // a globe from stacked rings
  ball(F, u, d, y, rad, col, N = 14) { const K = 8; for (let k = 0; k < K; k++) { const a = -Math.PI / 2 + k * Math.PI / K, b = a + Math.PI / K; F.tube('y', u, d, y + Math.sin(a) * rad, y + Math.sin(b) * rad, Math.cos(a) * rad + 0.001, col, N, false, false, Math.cos(b) * rad + 0.001); } },
  mirror(F, u, y, w, h, frame = '#5a6167') { const c = F.D.pic('mirror', 128, 128, (g, a, b) => { const q = g.createLinearGradient(0, 0, a, b); q.addColorStop(0, '#dfe8ec'); q.addColorStop(0.35, '#a9bac2'); q.addColorStop(0.5, '#e4ecef'); q.addColorStop(0.62, '#9fb1ba'); q.addColorStop(1, '#c5d2d8'); g.fillStyle = q; g.fillRect(0, 0, a, b); }); F.box(u - w / 2 - 0.02, u + w / 2 + 0.02, 0, 0.025, y - h / 2 - 0.02, y + h / 2 + 0.02, frame); F.pic(u - w / 2, u + w / 2, 0.027, y - h / 2, y + h / 2, c); },
  stool(F, u, d, h, col = '#5a2a22') { F.tube('y', u, d, 0, 0.03, 0.16, '#8d949b', 10); F.tube('y', u, d, 0.03, h - 0.06, 0.025, '#8d949b', 6, false); F.tube('y', u, d, h - 0.06, h, 0.16, col, 12); },
  steam(F, u, d, y, s = 0.8, col = 0xcdd6dc) { steamers.push([...F.at(u, d, y), s, col]); },
};
const SHADE = D => D.gpic('shade', 32, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#fff3d6'); q.addColorStop(0.45, '#f6cd8c'); q.addColorStop(1, '#a8703a'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
const DESK = (g, w, h) => { g.fillStyle = '#12304a'; g.fillRect(0, 0, w, h); g.fillStyle = '#dfe7ee'; g.fillRect(10, 12, w * 0.6, h - 24); g.fillStyle = '#8fa4b6'; for (let i = 0; i < 9; i++) g.fillRect(18, 22 + i * 12, 50 + (i * 41) % 90, 5); g.fillStyle = '#3b8ccb'; g.fillRect(w * 0.66, 12, w * 0.3, 44); g.fillStyle = '#c9762f'; g.fillRect(w * 0.66, 64, w * 0.3, 30); };
// pictures: landscapes, city, abstracts and a portrait-format study, painted small
function ART(g, k) {
  const w = g.canvas.width, h = g.canvas.height; let s = k * 7919 + 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pal = [['#f0c58a', '#d9774a', '#4e4a6b', '#23283f'], ['#cfe0e6', '#7aa7b5', '#2f5e6d', '#17323c'], ['#efe6d6', '#c8a77a', '#8a3b2b', '#2c2a28'], ['#dfe3da', '#93a98a', '#4c6b4d', '#22352b'], ['#f3efe6', '#e0b23a', '#2b5d8a', '#1b1c20']][k % 5];
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, pal[1]); sky.addColorStop(0.65, pal[0]); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  if (k % 3 === 0) { g.fillStyle = 'rgba(255,240,205,0.9)'; g.beginPath(); g.arc(w * (0.3 + r() * 0.4), h * 0.42, w * 0.07, 0, 7); g.fill(); for (let l = 0; l < 4; l++) { g.fillStyle = [pal[1], pal[2], pal[2], pal[3]][l]; g.globalAlpha = 0.55 + l * 0.14; g.beginPath(); g.moveTo(0, h); let y = h * (0.48 + l * 0.12); for (let x = 0; x <= w; x += 6) { y += (r() - 0.5) * 7; g.lineTo(x, y); } g.lineTo(w, h); g.fill(); } g.globalAlpha = 1; }
  else if (k % 3 === 1) { for (let i = 0; i < 9; i++) { g.fillStyle = pal[i % 4]; g.globalAlpha = 0.85; const x = r() * w, y = r() * h, a = w * (0.12 + r() * 0.3), b = h * (0.1 + r() * 0.35); if (i % 2) g.fillRect(x - a / 2, y - b / 2, a, b); else { g.beginPath(); g.ellipse(x, y, a / 2, b / 2, r() * 3, 0, 7); g.fill(); } } g.globalAlpha = 1; g.strokeStyle = pal[3]; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(r() * w, r() * h); g.bezierCurveTo(r() * w, r() * h, r() * w, r() * h, r() * w, r() * h); g.stroke(); } }
  else { g.fillStyle = pal[2]; g.fillRect(0, h * 0.62, w, h); for (let i = 0; i < 16; i++) { const bw = w * (0.05 + r() * 0.07), bh = h * (0.15 + r() * 0.42), x = i / 16 * w; g.fillStyle = r() < 0.5 ? pal[3] : pal[2]; g.fillRect(x, h * 0.66 - bh, bw, bh); g.fillStyle = 'rgba(255,225,150,0.75)'; for (let j = 0; j < 9; j++) if (r() < 0.5) g.fillRect(x + 2 + r() * (bw - 6), h * 0.66 - bh + 4 + r() * (bh - 10), 2, 3); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,230,180,0.25)'; g.fillRect(r() * w, h * (0.68 + r() * 0.3), 8 + r() * 22, 1.5); } }
  // brush grain
  for (let i = 0; i < 500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; g.fillRect(r() * w, r() * h, 4 + r() * 14, 1.5); }
}
function RUG(g, w, h, k) {
  const P = [['#5b1f24', '#c9a66b', '#1f2b40', '#e6d9bd'], ['#2a3b4c', '#b9c3c9', '#7d8f9b', '#e8e6df'], ['#8c8577', '#d9d2c2', '#5e584d', '#efeadf'], ['#20393a', '#c98f4a', '#0f2324', '#e8dcc4']][k % 4]; let s = 3 + k; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = P[0]; g.fillRect(0, 0, w, h); g.strokeStyle = P[1]; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); g.lineWidth = 2; g.strokeStyle = P[3]; g.strokeRect(24, 24, w - 48, h - 48);
  for (let x = 48; x < w - 30; x += 36) for (let y = 48; y < h - 30; y += 36) { g.fillStyle = P[(Math.round((x + y) / 36)) % 2 ? 1 : 2]; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 11, y); g.lineTo(x, y + 11); g.lineTo(x - 11, y); g.fill(); }
  for (let i = 0; i < 3500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.07)'; g.fillRect(r() * w, r() * h, 2, 1); }
}

// ---------- one map's dressing ----------
class Dresser {
  constructor(id, level, map, G) { this.id = id; this.level = level; this.map = map; this.G = G; this.H = map.H; this.slab = G.slab || 0.3; this.lit = new Sheet(); this.glow = new Sheet(); this.floors = {}; this.FONT = FONT;
    this.keep = [...((map.spots && map.spots.b) || []).map(([f, x, z]) => [f, x, z, 0.36]), ...(map.laptop ? [[map.laptop.f, map.laptop.x, map.laptop.z, 0.4]] : [])]; }
  geo(f, k = 'l') { const q = this.floors[f] || (this.floors[f] = {}); return q[k] || (q[k] = new Geo()); }
  pic(key, w, h, paint) { return this.lit.cell(key, w, h, paint); }
  gpic(key, w, h, paint) { return this.glow.cell(key, w, h, paint); }
  frame(f, x, y, z, n) { return new Frame(this, f, [x, y, z], n); }
  free(f, x, z, r = 0) { return !this.keep.some(k => k[0] === f && Math.hypot(k[1] - x, k[2] - z) < k[3] + r); }
  // where on a room's side there is solid wall: stretches of it, clear of doors, glass, the Breacher's panels and (tall) furniture
  walls(room, opt = {}) {
    if (room.w && !opt.behind) return room.w; const { f, x0, z0, x1, z1 } = room, y = f * this.H, out = [], bx = this.level.boxes.filter(b => b.f === f), S = 0.05;
    const wl = bx.filter(b => b.kind === 'wall'), tall = bx.filter(b => b.kind === 'furn' && b.y1 - y > 1.15), doors = this.level.doors.filter(d => d.f === f);
    for (const [hz, at, a, b, n] of [[1, z0, x0, x1, [0, 1]], [1, z1, x0, x1, [0, -1]], [0, x0, z0, z1, [1, 0]], [0, x1, z0, z1, [-1, 0]]]) {
      const s = hz ? n[1] : n[0]; let run = null;
      for (let u = a + 0.12; u <= b - 0.1 + S; u += S) {
        const ok = u <= b - 0.1 && wl.some(w => hz ? w.horiz && Math.abs((w.z0 + w.z1) / 2 - at) < 0.13 && u >= w.x0 - 0.01 && u <= w.x1 + 0.01 : !w.horiz && Math.abs((w.x0 + w.x1) / 2 - at) < 0.13 && u >= w.z0 - 0.01 && u <= w.z1 + 0.01)
          && !doors.some(d => hz ? d.horiz && Math.abs(d.z0 - at) < 0.2 && u > d.x0 - 0.14 && u < d.x1 + 0.14 : !d.horiz && Math.abs(d.x0 - at) < 0.2 && u > d.z0 - 0.14 && u < d.z1 + 0.14)
          && (opt.behind || !tall.some(q => { const px = hz ? u : at + s * 0.35, pz = hz ? at + s * 0.35 : u; return px > q.x0 - 0.05 && px < q.x1 + 0.05 && pz > q.z0 - 0.05 && pz < q.z1 + 0.05; }))
          && !(this.map.stairs || []).some(q => { const px = hz ? u : at + s * 0.3, pz = hz ? at + s * 0.3 : u; return px > q.x0 && px < q.x1 && pz > q.z0 && pz < q.z1; });
        if (ok && !run) run = { a: u, b: u }; if (ok) run.b = u; else if (run) { if (run.b - run.a > 0.25) out.push(run); run = null; }
        if (run && !run.F) { run.hz = hz; run.at = at; run.n = n; run.F = 1; }
      }
      if (run && run.b - run.a > 0.25) out.push(run);
    }
    // each stretch: L long, and a frame whose u runs 0..L across it as you face the wall, at floor level on its surface
    const list = out.map(q => { const L = q.b - q.a, s = 0.1, r = [q.n[1], -q.n[0]], start = (q.hz ? r[0] : r[1]) > 0 ? q.a : q.b; return { L, F: this.frame(f, q.hz ? start : q.at + q.n[0] * s, y, q.hz ? q.at + q.n[1] * s : start, q.n), n: q.n, used: [] }; });
    if (!opt.behind) room.w = list.sort((p, q) => q.L - p.L); return list;
  }
  // the best free place w wide on a room's walls: as far as can be from what already hangs there, bare walls first
  place(room, w, side = null, mg = 0.12) {
    let best = null;
    for (const q of this.walls(room)) { if (side && (q.n[0] !== side[0] || q.n[1] !== side[1])) continue; const n = Math.floor((q.L - w) / 0.15); if (n < 0) continue;
      for (let i = -1; i <= n; i++) { const u = i < 0 ? q.L / 2 : w / 2 + i * 0.15; let gap = 9; for (const [a, b] of q.used) gap = Math.min(gap, u < a ? a - u - w / 2 : u - w / 2 - b); if (gap < mg) continue;
        const score = Math.min(gap, 1.8) * 2 + Math.min(u - w / 2, q.L - u - w / 2, 1.2) * 0.6 + Math.min(q.L, 6) * 0.12 - q.used.length * 0.25 + (i < 0 && !q.used.length ? 0.6 : 0); if (!best || score > best.score) best = { score, q, u }; } }
    if (!best) return null; best.q.used.push([best.u - w / 2, best.u + w / 2]); return { F: best.q.F, u: best.u, L: best.q.L, n: best.q.n };
  }
  put(room, w, fn, side) { const p = this.place(room, w, side); if (p) fn(p.F, p.u); return !!p; }
  // skirting along the floor and a cornice under the ceiling
  trim(room, skirt = '#f2efe8', corn = skirt, h = 0.11) { const top = this.H - this.slab; for (const q of this.walls(room, { behind: true })) { if (skirt) { q.F.box(-0.06, q.L + 0.06, 0, 0.014, 0.006, h, skirt, null, 'FTLR'); } if (corn) { q.F.box(-0.08, q.L + 0.08, 0, 0.05, top - 0.035, top - 0.002, corn, null, 'FU'); q.F.box(-0.08, q.L + 0.08, 0, 0.025, top - 0.08, top - 0.035, corn, null, 'FU'); } } }
  rooms(re, f = null) { return this.list.filter(r => re.test(r.name) && (f === null || r.f === f)); }
  get list() { return this._l || (this._l = this.map.rooms.filter(r => r[6] !== 'void').map(r => ({ f: r[0], name: r[1], x0: r[2], z0: r[3], x1: r[4], z1: r[5], mat: r[6], y: r[0] * this.H, F: this.frame(r[0], (r[2] + r[4]) / 2, r[0] * this.H, (r[3] + r[5]) / 2, [0, 1]) }))); }
  roomAt(f, x, z) { return this.list.find(r => r.f === f && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) || null; }
  build(root) {
    const a = this.lit.finish(), b = this.glow.finish(), set = (m, t) => { if (m.map && m.map.image) m.map.dispose(); m.map = t; m.needsUpdate = true; }; set(lit, a.t); set(glowM, b.t);
    if (!haloM.map.image) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,0.55)'); q.addColorStop(0.45, 'rgba(255,255,255,0.18)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); haloM.map = new THREE.CanvasTexture(c); }
    let tris = 0; for (const f in this.floors) for (const k in this.floors[f]) { const q = this.floors[f][k]; tris += q.i.length / 3; const m = k === 'h' ? q.mesh(haloM, 0) : q.mesh(k === 'g' ? glowM : lit, k === 'g' ? b.h : a.h); if (!m) continue; m.name = 'dress-' + k + f; m.receiveShadow = k === 'l'; m.castShadow = false; if (k === 'h') m.renderOrder = 6; root.add(m); }
    root.userData.dress = { tris, sheet: [a.h, b.h] };
  }
}
let cur = null;
// before the furniture is drawn: the map's dresser, if it has one (furniture asks it first, see gfx.js)
export function dressStart(id, level, map, G) { const M = DRESS[id]; steamers = []; seed = 97; cur = M ? new Dresser(id, level, map, G) : null; if (cur) { cur.M = M; cur.P = PIECES; cur.R = R; cur.pick = pick; } return !!cur; }
// a piece of furniture: true when the dressing draws all of it itself; false: draw it as always (things may have been put on it)
export function dressFurn(w) {
  if (!cur) return false; const { x0, x1, z0, z1, y0, y1 } = w, lx = x1 - x0, lz = z1 - z0, face = w.face || (lx >= lz ? '+z' : '+x'), s = face[0] === '-' ? -1 : 1, ax = face[1] === 'z', n = ax ? [0, s] : [s, 0], len = ax ? lx : lz, dep = ax ? lz : lx, h = y1 - y0;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = [n[1], -n[0]], F = cur.frame(w.f, cx - r[0] * len / 2 - n[0] * dep / 2, y0, cz - r[1] * len / 2 - n[1] * dep / 2, n), room = cur.roomAt(w.f, cx, cz);
  const q = { F, len, dep, h, w, room, name: room ? room.name : '', free: (u, d, rad = 0) => { const p = F.at(u, d, 0); return cur.free(w.f, p[0], p[2], rad); } };
  const fn = cur.M.furn && cur.M.furn[w.sub]; try { return fn ? fn(cur, q) === true : false; } catch (e) { console.error('dressing ' + w.sub, e); return false; }
}
export function dressEnd(root) { if (!cur) return; try { cur.M.rooms(cur); } catch (e) { console.error('dressing rooms', e); } cur.build(root); if (steamers.length) root.add(puffs(steamers)); cur = null; }
// lamps, screens and halos go out with the breaker and turn green in the goggles
export function dressLook(night, nvg) { const k = night ? 0.03 : 1; glowM.color.setRGB(nvg ? 0.55 * k : k, k, nvg ? 0.55 * k : k); haloM.opacity = night ? 0 : nvg ? 0.35 : 1; haloM.color.set(nvg ? 0x60ff70 : 0xffffff); if (puff) puff.m.color.setScalar(night ? 0.12 : 1); }
// steam: a few soft puffs rising from each leak, moved in the shader so it costs nothing per frame
let puff = null;
const T = { value: 0 };
function puffs(list) {
  const N = 7, n = list.length * N, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const at = new Float32Array(n * 4), ph = new Float32Array(n); list.forEach(([x, y, z, s], i) => { for (let k = 0; k < N; k++) { at.set([x, y, z, s], (i * N + k) * 4); ph[i * N + k] = (k + i * 0.37) / N; } });
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); g.instanceCount = n;
  const m = { color: new THREE.Color(1, 1, 1) }, mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: T, c: { value: m.color } },
    vertexShader: 'attribute vec4 aAt; attribute float aPh; uniform float t; varying vec2 vU; varying float vA; void main(){ float k = fract(aPh + t * 0.22); float s = aAt.w * (0.25 + k * 0.9); vec4 p = viewMatrix * vec4(aAt.xyz + vec3(sin(aPh * 40.0) * 0.18 * k, k * aAt.w * 1.7, cos(aPh * 31.0) * 0.18 * k), 1.0); p.xy += position.xy * s; vU = uv; vA = sin(k * 3.1416) * 0.2; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 c; varying vec2 vU; varying float vA; void main(){ float r = length(vU - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.72, 0.76, 0.8) * c, vA * smoothstep(1.0, 0.1, r)); }' });
  const o = new THREE.Mesh(g, mat); o.name = 'dress-steam'; o.renderOrder = 7; o.userData.noMerge = true; const b = new THREE.Box3(); for (const [x, y, z, s] of list) { b.expandByPoint(new THREE.Vector3(x - s, y - s, z - s)); b.expandByPoint(new THREE.Vector3(x + s, y + s * 3, z + s)); } g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); puff = { m }; return o;
}
export function dressTick(dt) { T.value = (T.value + dt) % 1000; }
