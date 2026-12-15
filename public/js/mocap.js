// Motion-captured movement (models/anim/rifle.json, baked from Mixamo's "Pro Rifle Pack" by tools/mocap_bake.py).
// Each clip holds, per frame, a rotation for each joint the game drives, in the character's frame (+z forward, +x its left),
// relative to the pose with the limbs hanging straight down (the "D" of chars.js Skin.rig), so any character with the game's
// bone map can wear it. It also holds the hips' offset and each foot's place on the ground, in leg lengths, with the clip's
// forward travel taken out: the game moves the character, the clip only moves the limbs.
//
// locomote() blends the walk, run and sprint loops in eight directions (and the crouched walk) by the character's real speed and
// direction, with one shared step phase, so the feet keep time whichever clips are mixed. die() plays a death through once.
import * as THREE from '../vendor/three.module.min.js';

// MOCAP.on(): loaded and not switched off. SETTINGS > MOVEMENT (debug mode) switches back to the old hand-made walk for comparison.
export const MOCAP = { ready: false, clips: null, roles: null, R: {}, off: (() => { try { return localStorage.getItem('bl_mocap') === '0'; } catch (e) { return false; } })(), on() { return this.ready && !this.off; },
  set(on) { this.off = !on; try { localStorage.setItem('bl_mocap', on ? '1' : '0'); } catch (e) { } } };
// directions, counter-clockwise from forward: the angle of travel atan2(x, z), x being the character's left
const DIRS = [['f', 0], ['fl', 45], ['l', 90], ['bl', 135], ['b', 180], ['br', -135], ['r', -90], ['fr', -45]];
// gaits, slowest first: one is picked by speed (locomote)
const GAITS = ['walk', 'run', 'sprint'];

let loading = null;
export function loadMocap(url = 'models/anim/rifle.json') {
  if (loading) return loading;
  // the hostages' clips (models/anim/hostage.json, tools/hostage_bake.py) ride along in the same table; without them hostages keep the hand-made poses
  loading = Promise.all([fetch(url).then(r => r.json()), fetch('models/anim/hostage.json').then(r => r.ok ? r.json() : null).catch(() => null)]).then(([J, H]) => {
    const dec = (b64, k) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const s = new Int16Array(u.buffer), f = new Float32Array(s.length); for (let i = 0; i < s.length; i++) f[i] = s[i] / k; return f; };
    const clips = {};
    for (const F of [J, H]) if (F && F.roles.join() === J.roles.join()) for (const [name, c] of Object.entries(F.clips)) clips[name] = { ...c, q: dec(c.q, F.qk), h: dec(c.h, F.pk), f: dec(c.f, F.pk), cyc: c.speed * c.dur };
    MOCAP.clips = clips; MOCAP.legLen = J.legLen || 0.8; MOCAP.roles = J.roles; J.roles.forEach((r, i) => { MOCAP.R[r] = i; }); MOCAP.ready = true;
    return MOCAP;
  }).catch(e => { console.warn('motion capture not loaded', e); loading = null; });
  return loading;
}

// a pose: one quaternion per role, the hips offset and the two feet (all in leg lengths)
export function makePose() { const n = 18; return { q: Array.from({ length: n }, () => new THREE.Quaternion()), hips: new THREE.Vector3(), feet: [new THREE.Vector3(), new THREE.Vector3()], w: 0 }; }
const _tmp = makePose(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const _fw = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);

// sample a clip at time t (seconds; loops wrap) into pose P
function sample(c, t, P) {
  const n = c.n, R = MOCAP.roles.length; let fi = t * 30;
  if (c.loop) fi = ((fi % n) + n) % n; else fi = Math.max(0, Math.min(n - 1, fi));
  const i0 = Math.floor(fi), i1 = c.loop ? (i0 + 1) % n : Math.min(n - 1, i0 + 1), a = fi - i0;
  for (let r = 0; r < R; r++) { const o0 = (i0 * R + r) * 4, o1 = (i1 * R + r) * 4; _qa.set(c.q[o0], c.q[o0 + 1], c.q[o0 + 2], c.q[o0 + 3]); _qb.set(c.q[o1], c.q[o1 + 1], c.q[o1 + 2], c.q[o1 + 3]); P.q[r].copy(_qa).slerp(_qb, a).normalize(); }
  const h0 = i0 * 3, h1 = i1 * 3; P.hips.set(c.h[h0] + (c.h[h1] - c.h[h0]) * a, c.h[h0 + 1] + (c.h[h1 + 1] - c.h[h0 + 1]) * a, c.h[h0 + 2] + (c.h[h1 + 2] - c.h[h0 + 2]) * a);
  for (let k = 0; k < 2; k++) { const f0 = i0 * 6 + k * 3, f1 = i1 * 6 + k * 3; P.feet[k].set(c.f[f0] + (c.f[f1] - c.f[f0]) * a, c.f[f0 + 1] + (c.f[f1 + 1] - c.f[f0 + 1]) * a, c.f[f0 + 2] + (c.f[f1 + 2] - c.f[f0 + 2]) * a); }
}
// add pose S into the running blend P with weight w (quaternions summed in one hemisphere, normalized at the end)
function add(P, S, w) {
  if (w <= 0) return;
  for (let r = 0; r < P.q.length; r++) { const a = P.q[r], b = S.q[r], s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -w : w; a.x += b.x * s; a.y += b.y * s; a.z += b.z * s; a.w += b.w * s; }
  P.hips.addScaledVector(S.hips, w); P.feet[0].addScaledVector(S.feet[0], w); P.feet[1].addScaledVector(S.feet[1], w); P.w += w;
}
function begin(P) { for (const q of P.q) q.set(0, 0, 0, 0); P.hips.set(0, 0, 0); P.feet[0].set(0, 0, 0); P.feet[1].set(0, 0, 0); P.w = 0; }
function end(P) { if (P.w <= 0) return; for (const q of P.q) { if (q.lengthSq() < 1e-8) q.identity(); else q.normalize(); } P.hips.multiplyScalar(1 / P.w); P.feet[0].multiplyScalar(1 / P.w); P.feet[1].multiplyScalar(1 / P.w); }

// One character's movement state. lx, lz: its ground velocity in its own frame (m/s, x its left, z forward). crouch 0..1.
// Returns the blended pose and stride (0..1: how far the feet travel compared with the clip; slow walking takes shorter steps).
// legLen: this character's leg length (m): a longer-legged character covers more ground per step, so its steps come slower.
export function locomote(S, P, dt, lx, lz, crouch = 0, idle = 'idle', legLen = 0) {
  // speed eased over about a sixth of a second: positions arrive in steps (a network update every ~70 ms), and a frame that
  // happened to show no movement dropped the stride to nothing and snapped the feet together (the shuffle, quest-store 8 Dec)
  const C = MOCAP.clips, raw = Math.hypot(lx, lz); S.sp = (S.sp ?? raw) + (raw - (S.sp ?? raw)) * Math.min(1, dt * 6); const spd = S.sp;
  S.u = S.u || 0; S.t = (S.t || 0) + dt;
  // direction, eased (a stop keeps the last direction so the feet settle the way they were going)
  if (raw > 0.15) { const a = Math.atan2(lx, lz); if (S.dir === undefined) S.dir = a; let d = a - S.dir; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; S.dir += d * Math.min(1, dt * 8); }
  const dir = S.dir || 0;
  // move amount, eased: 0 standing .. 1 at walking speed
  // (a dead zone: a player leaning or looking round moves the headset a little without walking)
  const mv = Math.max(0, Math.min(1, (spd - 0.15) / 0.3)); S.mv = (S.mv ?? 0) + (mv - (S.mv ?? 0)) * Math.min(1, dt * (mv > (S.mv ?? 0) ? 8 : 5));
  // two directions to mix, by angle
  let deg = dir * 180 / Math.PI, i0 = 0, i1 = 0, wd = 0;
  for (let i = 0; i < 8; i++) { const a0 = DIRS[i][1], a1 = DIRS[(i + 1) % 8][1]; let span = a1 - a0; if (span <= -180) span += 360; let off = deg - a0; while (off < 0) off += 360; while (off >= 360) off -= 360; if (off <= span) { i0 = i; i1 = (i + 1) % 8; wd = off / span; break; } }
  // one gait at a time, picked by speed (with a margin, so a speed near the boundary does not flicker), cross-faded over a quarter
  // second. Mixing a walk and a run frame by frame (q197) averaged a planted walking foot with a lifted running one: the feet
  // shuffled. The step rate follows the ground covered, within 0.75x..1.35x of the clip's own pace; beyond that the steps get
  // longer or shorter instead (the feet are placed by a leg solve, so any stride works).
  const low = crouch > 0.5, sets = low ? ['cwalk'] : GAITS, sp = sets.map(g => C[g + '_f'].speed);
  let g = Math.min(S.g ?? 0, sets.length - 1);
  while (g < sets.length - 1 && spd > (sp[g] + sp[g + 1]) / 2 + 0.25) g++;
  while (g > 0 && spd < (sp[g - 1] + sp[g]) / 2 - 0.25) g--;
  if (S.low !== low) { S.low = low; S.gPrev = null; }
  if (g !== S.g) { if (S.g !== undefined) { S.gPrev = S.g; S.fade = 0; } S.g = g; }
  S.fade = Math.min(1, (S.fade ?? 1) + dt * 4);
  const cA = C[sets[g] + '_f'], ks = legLen > 0 ? legLen / MOCAP.legLen : 1, cyc = cA.cyc * ks, dur = cA.dur;
  const rate = S.mv > 0.02 ? Math.max(0.75 / dur, Math.min(1.35 / dur, spd / Math.max(0.1, cyc))) : 0; S.u = (S.u + rate * dt) % 1;
  const stride = rate > 0 ? Math.min(1.4, spd / (rate * cyc)) : 0;
  const gaits = S.gPrev !== null && S.gPrev !== undefined && S.fade < 1 && S.gPrev < sets.length ? [[S.gPrev, 1 - S.fade], [g, S.fade]] : [[g, 1]];
  begin(P);
  const wMove = S.mv;
  for (const [gi, gw] of gaits) for (const [di, dw] of [[i0, 1 - wd], [i1, wd]]) {
    const w = gw * dw * wMove; if (w < 0.01) continue; const c = C[sets[gi] + '_' + DIRS[di][0]]; sample(c, S.u * c.dur, _tmp); unblade(c, _tmp);
    // a slow walk takes shorter steps: the feet travel only as far as the ground passes
    _tmp.feet[0].x *= stride; _tmp.feet[0].z *= stride; _tmp.feet[1].x *= stride; _tmp.feet[1].z *= stride;
    add(P, _tmp, w);
  }
  if (wMove < 0.99) { const c = C[low ? 'crouch' : idle] || C.idle; sample(c, S.t % c.dur, _tmp); unblade(c, _tmp); add(P, _tmp, 1 - wMove); }
  end(P);
  // q276: the rifle pack walks with the body bladed (hips turned about 40 degrees to the right of the way he goes, feet one behind
  // the other). Worn by the game's upright, square-on characters that read as a slanted, crab-like walk. The whole pose is turned
  // back so the hips face the way the character faces (the knees and feet with them).
  const hq = P.q[MOCAP.R.hips]; _fw.set(0, 0, 1).applyQuaternion(hq); const yaw = Math.atan2(_fw.x, _fw.z);
  _qa.setFromAxisAngle(_UP, -yaw); for (const q of P.q) q.premultiply(_qa);
  P.stride = stride; return P;
}
// a looping movement clip's feet, centred under the hips: the bladed stance puts one foot ahead of the other all through the cycle
// (each clip's own average place of each foot, found once, is taken off)
function unblade(c, P) {
  if (!c.fm) { const n = c.n, m = [0, 0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) { m[k * 2] += c.f[i * 6 + k * 3] / n; m[k * 2 + 1] += c.f[i * 6 + k * 3 + 2] / n; } c.fm = m; }
  for (let k = 0; k < 2; k++) { P.feet[k].x -= c.fm[k * 2]; P.feet[k].z -= c.fm[k * 2 + 1]; }
}

// a death, played through once: name from MOCAP clips (die_front, die_back, die_right, die_head_front, die_head_back, die_crouch)
// any clip by name at time t (loops wrap, one-shots hold their last frame); null if it is not loaded
export function clipPose(name, t, P) { const c = MOCAP.clips && MOCAP.clips[name]; if (!c) return null; sample(c, t, P); return P; }
export function deathPose(name, t, P) { const c = MOCAP.clips[name] || MOCAP.clips.die_front; sample(c, t, P); return P; }
export const DEATHS = ['die_front', 'die_back', 'die_right', 'die_head_front', 'die_head_back'];
