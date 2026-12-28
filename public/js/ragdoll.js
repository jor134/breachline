// Ragdolls (q219). A body is 15 points (hips, chest, head, and the shoulders, elbows, wrists, hips, knees and ankles), held together by
// sticks of fixed length (the torso nearly rigid, the head a little loose on its neck), moved by gravity and pushed out of floors and
// walls. Each frame the points are turned back into the character model's bone rotations (Skin.solve in chars.js calls drive()).
// No physics engine: a few hundred lines of our own keeps the download and the headset's frame time small.
//
// Two kinds:
//  - limp: a death, or an officer going down. Starts a moment into the recorded death clip (its fall carries on), takes the shot's
//    push, then settles and freezes. Wakes again when shot or dragged. release() blends back to the animation (a revive, an arrest).
//  - powered: a hit that does not kill (a bullet, the rifle butt, the shotgun). The points are pulled back to the animated pose by
//    springs that stiffen over the reaction, the feet stay planted: the body takes the blow and recovers.
//
// At most RAG_MAX bodies move at once (settled ones cost nothing but their pose); past that a death keeps its recorded clip.
import * as THREE from '../vendor/three.module.min.js';
import { align2 } from './chars.js';

// the world, set by game.js: ground(x, z, y) the highest floor at or just under y (or null), solid(x, y, z) inside a wall or furniture
export const RW = { ground: null, solid: null };
export const RAG_MAX = 3;
const LIVE = new Set();
// bodies moving now; one not drawn lately (out of sight, its character not posed) does not count, and a hit reaction left that way ends
export function ragBusy() { const now = performance.now(); let n = 0; for (const r of LIVE) { const idle = now - r.seen; if (r.powered && idle > 1500) r.drop(); else if (!r.asleep && idle < 500) n++; } return n >= RAG_MAX; }

export const HIPS = 0, CHEST = 1, HEAD = 2, UPL = 3, FOREL = 4, HANDL = 5, UPR = 6, FORER = 7, HANDR = 8, THL = 9, SHL = 10, FTL = 11, THR = 12, SHR = 13, FTR = 14;
const N = 15;
// collision radius and weight of each point
const RAD = [0.13, 0.13, 0.11, 0.07, 0.06, 0.05, 0.07, 0.06, 0.05, 0.09, 0.07, 0.06, 0.09, 0.07, 0.06];
const MASS = [4, 4, 1.5, 1.2, 1, 0.6, 1.2, 1, 0.6, 2, 1.5, 1, 2, 1.5, 1];
const H = 1 / 60, ITER = 6;
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qn = new THREE.Quaternion();
const _qu = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qk = new THREE.Quaternion();
const _e = new THREE.Vector3(), _f = new THREE.Vector3(), _g = new THREE.Vector3(), _h = new THREE.Vector3(), _fr = new THREE.Vector3(), _fc = new THREE.Vector3();
const L = Array.from({ length: N }, () => new THREE.Vector3());

// the model's bone for each point
function boneMap(r) {
  const chest = r.spine.length ? r.spine[r.spine.length - 1] : r.neck, head = r.head >= 0 ? r.head : r.neck;
  return [r.hips, chest, head, r.up.L, r.fore.L, r.hand.L, r.up.R, r.fore.R, r.hand.R, r.thigh.L, r.shin.L, r.foot.L, r.thigh.R, r.shin.R, r.foot.R];
}
// the swing that turns direction a onto b, applied after parent rotation D: the bone keeps its parent's twist
function swing(D, rest, cur, out) { _a.copy(rest).applyQuaternion(D).normalize(); _b.copy(cur).normalize(); return out.setFromUnitVectors(_a, _b).multiply(D); }

export class Rag {
  // sk: the Skin; holder: the object the skin hangs from (its bone frame). opt: { powered (seconds of reaction), anchor (world point the
  // body may not drift far from), drift (metres) }
  constructor(sk, holder, opt = {}) {
    this.sk = sk; this.holder = holder; this.bi = boneMap(sk.role); this.powered = opt.powered || 0; this.t = 0; this.out = 0; this.outT = 0;
    this.anchor = opt.anchor ? opt.anchor.clone() : null; this.drift = opt.drift || 1.2; this.pin = null; this.pinI = CHEST;
    this.P = new Float32Array(N * 3); this.Q = new Float32Array(N * 3); this.T = new Float32Array(N * 3); this.still = 0; this.asleep = false; this.acc = 0; this.seen = performance.now();
    holder.updateWorldMatrix(true, false);
    // the recorded fall's speed carries on: each point's last two places, tracked (trackSkin) while the clip played
    const tr = sk.trackA && sk.trackB && performance.now() - sk.trackT < 150, dt = tr ? Math.max(0.008, (sk.trackT - sk.trackT0) / 1000) : 1;
    for (let i = 0; i < N; i++) {
      _v.copy(sk.gp[this.bi[i]]).applyMatrix4(holder.matrixWorld); this.P[i * 3] = _v.x; this.P[i * 3 + 1] = _v.y; this.P[i * 3 + 2] = _v.z;
      for (let k = 0; k < 3; k++) { const v = tr ? Math.max(-4, Math.min(4, (sk.trackA[i * 3 + k] - sk.trackB[i * 3 + k]) / dt)) : 0; this.Q[i * 3 + k] = this.P[i * 3 + k] - v * H; }
    }
    sk.onSolved = null;
    // the sticks: torso points all tied together, head on the shoulders (loosely), limbs in chains, and a few that only stop a limb
    // folding flat (a wrist into its shoulder, a heel into its hip, a knee into the chest)
    const C = this.C = [], d = (a, b) => Math.hypot(this.P[a * 3] - this.P[b * 3], this.P[a * 3 + 1] - this.P[b * 3 + 1], this.P[a * 3 + 2] - this.P[b * 3 + 2]);
    const T6 = [HIPS, CHEST, UPL, UPR, THL, THR]; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) C.push([T6[i], T6[j], d(T6[i], T6[j]), 1, 0]);
    C.push([CHEST, HEAD, d(CHEST, HEAD), 1, 0], [UPL, HEAD, d(UPL, HEAD), 0.4, 0], [UPR, HEAD, d(UPR, HEAD), 0.4, 0]);
    // the neck only bends so far: held to the shoulders and chest alone, the head could swing right round them and end up inside the
    // chest, which showed as a body with no head (q325). Never nearer the hips than a head bowed about 60 degrees
    { const R = sk.restP; C.push([HIPS, HEAD, R[this.bi[HEAD]].distanceTo(R[this.bi[HIPS]]) * 0.86, 1, 1]); }
    for (const [a, b, c] of [[UPL, FOREL, HANDL], [UPR, FORER, HANDR], [THL, SHL, FTL], [THR, SHR, FTR]]) { const l1 = d(a, b), l2 = d(b, c); C.push([a, b, l1, 1, 0], [b, c, l2, 1, 0], [a, c, (l1 + l2) * (a === THL || a === THR ? 0.45 : 0.3), 1, 1]); }
    C.push([CHEST, SHL, d(CHEST, SHL) * 0.55, 1, 1], [CHEST, SHR, d(CHEST, SHR) * 0.55, 1, 1]);
    this.W = MASS.map(m => 1 / m);
    // which way the body faces at rest (characters face +z in their own frame): knees bend forward, elbows back
    const R = sk.restP, b = this.bi; _a.subVectors(R[b[THL]], R[b[THR]]); _b.subVectors(R[b[CHEST]], R[b[HIPS]]); this.fs = _c.crossVectors(_a, _b).z >= 0 ? 1 : -1;
    LIVE.add(this); sk.rag = this;
  }
  get(i, out) { return out.set(this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]); }
  // a push: dv metres a second along dir, full at the point nearest pt, less further off, and a little to the whole body
  hit(pt, dir, dv) {
    let best = 0, bd = 1e9; for (let i = 0; i < N; i++) { const e = Math.hypot(this.P[i * 3] - pt.x, this.P[i * 3 + 1] - pt.y, this.P[i * 3 + 2] - pt.z); if (e < bd) { bd = e; best = i; } }
    this.get(best, _d);
    for (let i = 0; i < N; i++) { const e = Math.hypot(this.P[i * 3] - _d.x, this.P[i * 3 + 1] - _d.y, this.P[i * 3 + 2] - _d.z), f = (0.25 + 0.75 * Math.max(0, 1 - e / 0.55)) * dv * H;
      this.Q[i * 3] -= dir.x * f; this.Q[i * 3 + 1] -= dir.y * f; this.Q[i * 3 + 2] -= dir.z * f; }
    this.wake(); if (this.powered) this.t = Math.min(this.t, 0.1);
  }
  wake() { this.asleep = false; this.still = 0; }
  // the drag: one point (the chest, by the vest's shoulder straps) held at a place in the world; null lets go
  setPin(p) { if (p) { if (!this.pin) this.pin = new THREE.Vector3(); this.pin.copy(p); this.wake(); } else this.pin = null; }
  // a hit reaction turning into a death: limp from here on
  limp(anchor) { this.powered = 0; if (anchor) this.anchor = anchor.clone(); this.wake(); }
  // back to the animation over dur seconds, then gone
  release(dur = 0.4) { if (this.out) return; this.out = 1; this.outT = dur; this.pin = null; }
  drop() { LIVE.delete(this); if (this.sk.rag === this) this.sk.rag = null; }

  step() {
    const P = this.P, Q = this.Q, T = this.T, W = this.W, damp = 0.993, g = -9.8 * H * H;
    for (let i = 0; i < N; i++) { const o = i * 3; for (let k = 0; k < 3; k++) { const v = (P[o + k] - Q[o + k]) * damp; Q[o + k] = P[o + k]; P[o + k] += v; } P[o + 1] += g; }
    // a hit reaction: springs back to the animated pose, stiffer as the reaction ends; the feet stay put
    if (this.powered) {
      const u = Math.min(1, this.t / this.powered), kp = 0.03 + 0.45 * u * u;
      for (let i = 0; i < N; i++) { const o = i * 3; if (i === FTL || i === FTR) { for (let k = 0; k < 3; k++) P[o + k] = Q[o + k] = T[o + k]; continue; } for (let k = 0; k < 3; k++) P[o + k] += (T[o + k] - P[o + k]) * kp; }
    }
    for (let it = 0; it < ITER; it++) {
      for (const [a, b, len, st, min] of this.C) {
        const ax = a * 3, bx = b * 3, dx = P[bx] - P[ax], dy = P[bx + 1] - P[ax + 1], dz = P[bx + 2] - P[ax + 2], dl = Math.hypot(dx, dy, dz) || 1e-6;
        if (min && dl >= len) continue;
        const f = (dl - len) / dl / (W[a] + W[b]) * st; P[ax] += dx * f * W[a]; P[ax + 1] += dy * f * W[a]; P[ax + 2] += dz * f * W[a]; P[bx] -= dx * f * W[b]; P[bx + 1] -= dy * f * W[b]; P[bx + 2] -= dz * f * W[b];
      }
      this.joints();
      if (this.pin) { const o = this.pinI * 3; P[o] = this.pin.x; P[o + 1] = this.pin.y; P[o + 2] = this.pin.z; }
    }
    this.collide();
    // kept near where the game has him (a body is still searched and revived there), unless someone is dragging it
    if (this.anchor && !this.pin) { const dx = P[0] - this.anchor.x, dz = P[2] - this.anchor.z, e = Math.hypot(dx, dz); if (e > this.drift) { const s = (e - this.drift) / e; for (let i = 0; i < N; i++) { P[i * 3] -= dx * s; P[i * 3 + 2] -= dz * s; Q[i * 3] -= dx * s; Q[i * 3 + 2] -= dz * s; } } }
    let mv = 0; for (let i = 0; i < N * 3; i++) mv = Math.max(mv, Math.abs(P[i] - Q[i]));
    this.still = mv < 0.0015 ? this.still + 1 : 0;
    if (!this.powered && !this.pin && ((this.still > 40 && this.t > 1) || this.t > 8)) this.asleep = true;
  }
  // knees bend forward and elbows back: a joint gone the wrong way past its straight line is pushed back onto it
  joints() {
    const P = this.P; _a.set(P[THL * 3] - P[THR * 3], P[THL * 3 + 1] - P[THR * 3 + 1], P[THL * 3 + 2] - P[THR * 3 + 2]); _b.set(P[CHEST * 3] - P[HIPS * 3], P[CHEST * 3 + 1] - P[HIPS * 3 + 1], P[CHEST * 3 + 2] - P[HIPS * 3 + 2]);
    const F = _c.crossVectors(_a, _b).normalize().multiplyScalar(this.fs);
    for (const [a, b, c, knee] of [[THL, SHL, FTL, 1], [THR, SHR, FTR, 1], [UPL, FOREL, HANDL, 0], [UPR, FORER, HANDR, 0]]) {
      const ao = a * 3, bo = b * 3, co = c * 3, sx = P[co] - P[ao], sy = P[co + 1] - P[ao + 1], sz = P[co + 2] - P[ao + 2], s2 = sx * sx + sy * sy + sz * sz || 1e-6;
      const u = Math.max(0, Math.min(1, ((P[bo] - P[ao]) * sx + (P[bo + 1] - P[ao + 1]) * sy + (P[bo + 2] - P[ao + 2]) * sz) / s2));
      const ox = P[bo] - (P[ao] + sx * u), oy = P[bo + 1] - (P[ao + 1] + sy * u), oz = P[bo + 2] - (P[ao + 2] + sz * u), dd = ox * F.x + oy * F.y + oz * F.z;
      const bad = knee ? (dd < 0 ? dd : 0) : (dd > 0.03 ? dd - 0.03 : 0); if (bad) { P[bo] -= F.x * bad; P[bo + 1] -= F.y * bad; P[bo + 2] -= F.z * bad; }
      if (!knee) continue;
      // q233: a knee only folds forward, not in toward the other leg or out: the sideways part of its bend is held to half the forward part
      const s = Math.sqrt(s2), lx = (sy * F.z - sz * F.y) / s, ly = (sz * F.x - sx * F.z) / s, lz = (sx * F.y - sy * F.x) / s;
      const fw = Math.max(0, dd - bad), lat = ox * lx + oy * ly + oz * lz, cap = 0.015 + 0.5 * fw;
      if (Math.abs(lat) > cap) { const e = lat - Math.sign(lat) * cap; P[bo] -= lx * e; P[bo + 1] -= ly * e; P[bo + 2] -= lz * e; }
    }
  }
  collide() {
    const P = this.P, Q = this.Q; let touch = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 3, r = RAD[i]; if (this.pin && i === this.pinI) continue;
      // into a wall or furniture: back out the way it came
      if (RW.solid && RW.solid(P[o], P[o + 1], P[o + 2])) {
        if (!RW.solid(Q[o], P[o + 1], Q[o + 2])) { P[o] = Q[o]; P[o + 2] = Q[o + 2]; } else { P[o] = Q[o]; P[o + 1] = Q[o + 1]; P[o + 2] = Q[o + 2]; }
      }
      const gy = RW.ground ? RW.ground(P[o], P[o + 2], P[o + 1]) : null;
      // on the floor: it drags, it does not skate
      if (gy !== null && Number.isFinite(gy) && P[o + 1] < gy + r) { P[o + 1] = gy + r; Q[o + 1] = P[o + 1]; Q[o] = P[o] - (P[o] - Q[o]) * 0.35; Q[o + 2] = P[o + 2] - (P[o + 2] - Q[o + 2]) * 0.35; touch++; }
    }
    this.touch = touch;
  }
  // world point of a body part (for revive and drag reach)
  world(i, out = new THREE.Vector3()) { return this.get(i, out); }

  // Called from Skin.solve with the animation's bone rotations (want); replaces them with the ragdoll's, or blends toward it.
  // raw(want) is the plain solve, used once first for a hit reaction to find the animated pose the springs pull to.
  drive(want, raw, dt) {
    const sk = this.sk, hd = this.holder; hd.updateWorldMatrix(true, false); this.seen = performance.now();
    if (this.powered) { raw(want); for (let i = 0; i < N; i++) { _v.copy(sk.gp[this.bi[i]]).applyMatrix4(hd.matrixWorld); this.T[i * 3] = _v.x; this.T[i * 3 + 1] = _v.y; this.T[i * 3 + 2] = _v.z; } }
    if (!this.out && !this.asleep) { this.acc = Math.min(this.acc + dt, 3 * H); while (this.acc >= H) { this.acc -= H; this.t += H; this.step(); } } else this.t += dt;
    let w = 1;
    if (this.out) { this.out = Math.max(0, this.out - dt / this.outT); w = this.out * this.out * (3 - 2 * this.out); if (this.out <= 0) { this.drop(); return; } }
    if (this.powered) { const u = this.t / this.powered; if (u >= 1) { this.drop(); return; } w = Math.min(w, Math.min(1, this.t / 0.06), 1 - Math.max(0, (u - 0.5) / 0.5)); }
    this.pose(want, w);
  }
  pose(want, w) {
    const sk = this.sk, b = this.bi, R = sk.restP, r = sk.role; _m.copy(this.holder.matrixWorld).invert();
    for (let i = 0; i < N; i++) this.get(i, L[i]).applyMatrix4(_m);
    const put = (bone, D) => { if (bone < 0) return; const rot = _q.copy(D).multiply(sk.restQ[bone]), cur = want.get(bone);
      if (w >= 0.999 || ((!cur || typeof cur === 'function') && w > 0.5)) want.set(bone, rot.clone()); else if (cur && typeof cur !== 'function') want.set(bone, cur.clone().slerp(rot, w)); };
    // hips: up the spine, across the hip joints; chest: up to the shoulders, across them
    align2(_a.subVectors(R[b[CHEST]], R[b[HIPS]]), _b.subVectors(R[b[THL]], R[b[THR]]), _c.subVectors(L[CHEST], L[HIPS]), _d.subVectors(L[THL], L[THR]), _qh);
    _a.addVectors(R[b[UPL]], R[b[UPR]]).multiplyScalar(0.5).sub(R[b[HIPS]]); _b.subVectors(R[b[UPL]], R[b[UPR]]);
    _c.addVectors(L[UPL], L[UPR]).multiplyScalar(0.5).sub(L[HIPS]); _d.subVectors(L[UPL], L[UPR]); align2(_a, _b, _c, _d, _qc);
    put(r.hips, _qh); r.spine.forEach((s, k) => put(s, _qs.copy(_qh).slerp(_qc, (k + 1) / r.spine.length)));
    swing(_qc, _a.subVectors(R[b[HEAD]], R[b[CHEST]]), _b.subVectors(L[HEAD], L[CHEST]), _qn); if (r.neck >= 0 && r.neck !== b[CHEST]) put(r.neck, _qn); if (b[HEAD] !== r.neck) put(b[HEAD], _qn);
    // q233: which way the body faces, at rest and now; an upper arm or thigh turns about its own length so its elbow or knee hinge
    // bends the way the points do (a plain swing left the hinge facing the rest way, so a bend off it showed as a limb folding sideways)
    _fr.crossVectors(_e.subVectors(R[b[THL]], R[b[THR]]), _f.subVectors(R[b[CHEST]], R[b[HIPS]])).normalize().multiplyScalar(this.fs);
    _fc.crossVectors(_e.subVectors(L[THL], L[THR]), _f.subVectors(L[CHEST], L[HIPS])).normalize().multiplyScalar(this.fs);
    const bend = (a, m, c, sg, out) => { _g.subVectors(L[c], L[a]); const s2 = _g.lengthSq() || 1e-6; _h.subVectors(L[m], L[a]); const u = Math.max(0, Math.min(1, _h.dot(_g) / s2));
      return out.copy(_h).addScaledVector(_g, -u).addScaledVector(_fc, 0.03 * sg); };
    for (const [U, F2, HD] of [[UPL, FOREL, HANDL], [UPR, FORER, HANDR]]) {
      align2(_a.subVectors(R[b[F2]], R[b[U]]), _e.copy(_fr).negate(), _b.subVectors(L[F2], L[U]), bend(U, F2, HD, -1, _f), _qu); put(b[U], _qu);
      swing(_qu, _a.subVectors(R[b[HD]], R[b[F2]]), _b.subVectors(L[HD], L[F2]), _qf); put(b[F2], _qf); put(b[HD], _qf); sk.str[b[F2]] = sk.str[b[HD]] = 1;
    }
    for (const [T2, S2, FT] of [[THL, SHL, FTL], [THR, SHR, FTR]]) {
      align2(_a.subVectors(R[b[S2]], R[b[T2]]), _e.copy(_fr), _b.subVectors(L[S2], L[T2]), bend(T2, S2, FT, 1, _f), _qt); put(b[T2], _qt);
      swing(_qt, _a.subVectors(R[b[FT]], R[b[S2]]), _b.subVectors(L[FT], L[S2]), _qk); put(b[S2], _qk); put(b[FT], _qk);
    }
    _v.subVectors(L[HIPS], R[b[HIPS]]); if (w >= 0.999) sk.hipsOff.copy(_v); else sk.hipsOff.lerp(_v, w);
  }
}

// While a death clip plays, before the ragdoll takes over: each frame's point positions, so the ragdoll starts with the fall's speed.
// Skin.solve calls sk.onSolved after solving.
export function trackSkin(sk, holder) {
  const bi = boneMap(sk.role);
  sk.onSolved = () => { holder.updateWorldMatrix(true, false); const a = sk.trackB || new Float32Array(N * 3); sk.trackB = sk.trackA; sk.trackA = a; sk.trackT0 = sk.trackT; sk.trackT = performance.now();
    for (let i = 0; i < N; i++) { _v.copy(sk.gp[bi[i]]).applyMatrix4(holder.matrixWorld); a[i * 3] = _v.x; a[i * 3 + 1] = _v.y; a[i * 3 + 2] = _v.z; } };
}
