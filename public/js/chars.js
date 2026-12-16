// Downloaded, rigged characters (public/models/chars, credits in LICENSE.md there).
// None of them come with usable animations, so they are posed every frame from the game's own procedural skeleton:
// - suspects copy the joint angles of the invisible stick rig in actors.js Human (walk cycle, cover, surrender, lying down ...)
// - officers solve two-bone IK so the arms reach the controllers, the head follows the headset and the legs bend to crouch.
// Bones are driven by rotation only (their lengths stay the model's own); rotations are composed in the character's frame.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { envMap, pbrMats } from './mats.js';

const side = (L, R) => ({ L, R });
export const CHARS = {
  // "terrorist" by DJMaesen: balaclava, sweater, holstered pistol
  thug: { file: 'thug.glb', h: 1.8, hips: 'hip_01', spine: ['spine_012', 'chest_013'], neck: 'neck_061', head: 'head_062',
    thigh: side('L_leg_02', 'R_leg_07'), shin: side('L_knee_03', 'R_knee_08'), foot: side('L_ankle_04', 'R_ankle_09'),
    up: side('L_arm_015', 'R_arm_00'), fore: side('L_elbow_016', 'R_elbow_039'), hand: side('L_wrist_017', 'R_wrist_040') },
  // "Terrorist 4" by Upgrade titan camera man
  gunman: { file: 'gunman.glb', h: 1.78, hips: 'root_hips_03', spine: ['spine_lower_010', 'spine_upper_011', 'spine_upper_1_012'], neck: 'head_neck_lower_013', head: 'head_neck_upper_014',
    thigh: side('leg_left_thigh_02', 'leg_right_thigh_01'), shin: side('leg_left_knee_04', 'leg_right_knee_07'), foot: side('leg_left_ankle_05', 'leg_right_ankle_08'),
    up: side('arm_left_shoulder_2_017', 'arm_right_shoulder_2_015'), fore: side('arm_left_elbow_018', 'arm_right_elbow_032'), hand: side('arm_left_wrist_019', 'arm_right_wrist_033'),
    // quest-store: its hand bones (three per finger: 1 = thumb, 2 = index, 3 = the other three fingers as one), so a terrorist
    // player's hands close round the gun like the squad's. Without them the hand frame fell back to the forearm, and the palm
    // length came out as the whole forearm: the hands sat a forearm's length short of the grips.
    fingers: { L: [['arm_left_finger_2a_023', 'arm_left_finger_2b_024', 'arm_left_finger_2c_025'], ['arm_left_finger_3a_020', 'arm_left_finger_3b_021', 'arm_left_finger_3c_022']], R: [['arm_right_finger_2a_037', 'arm_right_finger_2b_038', 'arm_right_finger_2c_039'], ['arm_right_finger_3a_034', 'arm_right_finger_3b_035', 'arm_right_finger_3c_036']] },
    thumb: { L: ['arm_left_finger_1a_026', 'arm_left_finger_1b_027', 'arm_left_finger_1c_028'], R: ['arm_right_finger_1a_040', 'arm_right_finger_1b_041', 'arm_right_finger_1c_042'] } },
  // q299: "Realistic Swat police officer 3d model" by BlenderMaster (CC BY 4.0), rigged on Mixamo, camouflage turned black and the
  // goggles split out to hinge (tools/swat2_prep.py, then tools/rig_glb.py): the squad. (Was "S.W.A.T. Operator" by Mateusz Wolinski.)
  swat: { file: 'swat.glb', h: 1.84, hips: 'mixamorigHips', spine: ['mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2'], neck: 'mixamorigNeck', head: 'mixamorigHead',
    thigh: side('mixamorigLeftUpLeg', 'mixamorigRightUpLeg'), shin: side('mixamorigLeftLeg', 'mixamorigRightLeg'), foot: side('mixamorigLeftFoot', 'mixamorigRightFoot'),
    up: side('mixamorigLeftArm', 'mixamorigRightArm'), fore: side('mixamorigLeftForeArm', 'mixamorigRightForeArm'), hand: side('mixamorigLeftHand', 'mixamorigRightHand'),
    fingers: { L: [['mixamorigLeftHandIndex1', 'mixamorigLeftHandIndex2', 'mixamorigLeftHandIndex3'], ['mixamorigLeftHandMiddle1', 'mixamorigLeftHandMiddle2', 'mixamorigLeftHandMiddle3']], R: [['mixamorigRightHandIndex1', 'mixamorigRightHandIndex2', 'mixamorigRightHandIndex3'], ['mixamorigRightHandMiddle1', 'mixamorigRightHandMiddle2', 'mixamorigRightHandMiddle3']] },
    rest: { L: [['mixamorigLeftHandRing1', 'mixamorigLeftHandRing2', 'mixamorigLeftHandRing3'], ['mixamorigLeftHandPinky1', 'mixamorigLeftHandPinky2', 'mixamorigLeftHandPinky3']], R: [['mixamorigRightHandRing1', 'mixamorigRightHandRing2', 'mixamorigRightHandRing3'], ['mixamorigRightHandPinky1', 'mixamorigRightHandPinky2', 'mixamorigRightHandPinky3']] },   // ring and little fingers (they follow the middle finger)
    thumb: { L: ['mixamorigLeftHandThumb1', 'mixamorigLeftHandThumb2', 'mixamorigLeftHandThumb3'], R: ['mixamorigRightHandThumb1', 'mixamorigRightHandThumb2', 'mixamorigRightHandThumb3'] } },
  // "Business Man" by qsardor: the high-value target (Mixamo rig)
  boss: { file: 'boss.glb', h: 1.8, hips: 'mixamorigHips_01', spine: ['mixamorigSpine_02', 'mixamorigSpine1_03', 'mixamorigSpine2_04'], neck: 'mixamorigNeck_05', head: 'mixamorigHead_06',
    thigh: side('mixamorigLeftUpLeg_056', 'mixamorigRightUpLeg_00'), shin: side('mixamorigLeftLeg_057', 'mixamorigRightLeg_061'), foot: side('mixamorigLeftFoot_058', 'mixamorigRightFoot_062'),
    up: side('mixamorigLeftArm_09', 'mixamorigRightArm_033'), fore: side('mixamorigLeftForeArm_010', 'mixamorigRightForeArm_034'), hand: side('mixamorigLeftHand_011', 'mixamorigRightHand_035') },
  // civilians (Michael Constantine's figures), rigged on Mixamo (Dec 2026; tools/dae_to_glb.py): one skeleton naming for all seven
  civ: { hips: 'mixamorigHips', spine: ['mixamorigSpine', 'mixamorigSpine1', 'mixamorigSpine2'], neck: 'mixamorigNeck', head: 'mixamorigHead',
    thigh: side('mixamorigLeftUpLeg', 'mixamorigRightUpLeg'), shin: side('mixamorigLeftLeg', 'mixamorigRightLeg'), foot: side('mixamorigLeftFoot', 'mixamorigRightFoot'),
    up: side('mixamorigLeftArm', 'mixamorigRightArm'), fore: side('mixamorigLeftForeArm', 'mixamorigRightForeArm'), hand: side('mixamorigLeftHand', 'mixamorigRightHand') },
};
export const SUSPECT_MODELS = ['thug', 'gunman'];
const Q = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
export const CHARS_ON = !Q.get('lite') || !!Q.get('chars');   // ?lite=1 (tests) keeps the built-in figures unless &chars=1

// ---- levels of detail: tools/lod_glb.py writes, beside each person's glb, two shorter triangle lists per primitive over the
// model's own vertices (a quarter and a twelfth of its triangles). They ride on each geometry (userData.lod) through the merging
// and rigging below; every copy of a person then carries all three, and Skin.setLod picks one by distance.
const lodFile = url => (typeof fetch === 'undefined' ? Promise.resolve(null) : fetch(url.replace(/\.glb$/, '.lod')).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null));
function attachLods(g, buf) {
  if (!buf) return; const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let off = 4 + n; const at = new Map();
  for (const [mi, pi, n1, n2, w] of head.prims) { const L = []; for (const k of [n1, n2]) { L.push(w === 2 ? new Uint16Array(buf, off, k) : new Uint32Array(buf, off, k)); off += Math.ceil(k * w / 4) * 4; } at.set(mi + ':' + pi, L); }
  g.scene.traverse(o => { if (!o.isMesh) return; const a = g.parser.associations.get(o); if (!a || a.meshes === undefined) return; const L = at.get(a.meshes + ':' + a.primitives); if (L) o.geometry.userData.lod = L; });
}
// the two shorter versions of a geometry: its own vertex buffers, a shorter triangle list (made once, shared by every copy)
function lodGeos(geo) {
  if (geo.userData.lodGeos) return geo.userData.lodGeos;
  const L = geo.userData.lod || [geo.index.array, geo.index.array];
  return (geo.userData.lodGeos = L.map(idx => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g; }));
}

const cache = {}, ready = {};
// every character model load, so the loading screen can wait for them (charsIdle: settles once all asked for so far have arrived)
const LOADS = new Set();
const track = p => { LOADS.add(p); return p; };
export const charsIdle = () => Promise.allSettled([...LOADS]);
export function loadChar(id) {
  const lp = lodFile('models/chars/' + CHARS[id].file);
  return cache[id] || (cache[id] = track(new Promise((res, rej) => new GLTFLoader().load('models/chars/' + CHARS[id].file, async g => {
    attachLods(g, await lp); const sc = g.scene; sc.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(sc), k = CHARS[id].h / (bb.max.y - bb.min.y);
    // Both sides of every face: the models have thin single-sided pieces (helmet straps, collar, pouch flaps, the inside of the gloves
    // and sleeves) and some faces wound the wrong way, which showed as see-through holes. Blended parts (eyes) become cut-outs so
    // they never sort wrongly against the rest.
    sc.traverse(o => { if (o.isMesh) { const m = o.material; m.side = THREE.DoubleSide; if (m.transparent) { m.transparent = false; m.alphaTest = 0.5; m.depthWrite = true; } m.envMap = envMap; m.userData.env = m.envMapIntensity = 0.35; if (!pbrMats.includes(m)) pbrMats.push(m); o.castShadow = false; o.receiveShadow = true; } });
    packRig(sc);
    ready[id] = { id, scene: sc, k, y0: -bb.min.y * k }; res(ready[id]);
  }, undefined, rej))));
}
export const charReady = id => ready[id] || null;

// ---- civilians: Michael Constantine's civilian and police figures (public/models/civ, CC BY 4.0), rigged on Mixamo (Dec 2026:
// tools/civ_to_obj.py out, tools/dae_to_glb.py back). Until then they came without a skeleton and the game fitted one and guessed the
// skin weights, which pulled the chest out of shape whenever the arms went up. One file per person, loaded the first time someone
// needs that person; metres, feet on the floor.
// q208: three Mixamo dancers (new_dancer_1-3) join everywhere, and a construction worker on the terminal, airport and Grand Prix
// (tools/fbx_char.py from Mixamo's FBX). WORKER_MAPS: where the worker is one of the people a hostage can be.
export const CIV_FILES = ['male_civ_v1', 'female_civ_v1', 'male_civ_v2', 'female_civ_v4', 'male_civ_v5', 'male_pol_v1', 'female_pol_v2', 'new_dancer_1', 'new_dancer_2', 'new_dancer_3', 'worker'];
export const CIV_FEMALE = { female_civ_v1: 1, female_civ_v4: 1, female_pol_v2: 1, new_dancer_2: 1 };
const WORKER_MAPS = { terminal: 1, airport: 1, grandprix: 1 };
let civPool = CIV_FILES.slice(0, 10).map((f, i) => i);
export function setCivMap(id) { civPool = CIV_FILES.map((f, i) => i).filter(i => CIV_FILES[i] !== 'worker' || WORKER_MAPS[id]); }
// which person a hostage is: from the hostage's id first, so consecutive hostages are different people and everyone turns up
// (the old pick, (id * 7 + v * 3) % 7, came down to the variant alone: four of the seven, and three never appeared)
export const civIndex = (id, v) => civPool[(((id * 3 + (v | 0)) % civPool.length) + civPool.length) % civPool.length];
const civP = {};
export function loadCivilian(k) {
  const i = ((k % CIV_FILES.length) + CIV_FILES.length) % CIV_FILES.length, f = CIV_FILES[i];
  const lp = civP[f] ? null : lodFile('models/civ/' + f + '.glb');
  return civP[f] || (civP[f] = track(new Promise((res, rej) => new GLTFLoader().load('models/civ/' + f + '.glb', async g => {
    attachLods(g, await lp); const sc = g.scene; sc.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(sc), hh = bb.max.y - bb.min.y, k2 = hh > 250 ? 1.8 / hh : hh > 10 ? 0.01 : 1;   // centimetres (one Mixamo download came at twice that: made 1.8 m)
    // hair cards and lashes: cut out, not blended (blending sorts badly)
    sc.traverse(o => { if (o.isMesh) { const m = o.material; m.side = THREE.DoubleSide; m.metalness = 0; if (m.transparent) { m.transparent = false; m.alphaTest = 0.5; m.depthWrite = true; } m.envMap = envMap; m.userData.env = m.envMapIntensity = 0.2; if (!pbrMats.includes(m)) pbrMats.push(m); o.castShadow = false; o.receiveShadow = true; } });
    packRig(sc);
    res({ id: 'civ' + i, def: 'civ', scene: sc, k: k2, y0: -bb.min.y * k2, name: f });
  }, undefined, rej))));
}
export const loadCivilians = () => Promise.all(CIV_FILES.map((f, k) => loadCivilian(k).catch(() => null))).then(l => l.filter(Boolean));

// Fewer pieces per character, same look (quest-store, VRC.Quest.Performance.1). The officer model arrives as 35 skinned pieces,
// 17 of them the same uniform cloth, and every piece costs a draw call per eye per frame. Pieces that share a material, a parent,
// a placement and a skeleton are stitched into one. Each material keeps its own piece, so anything found by material (your own
// goggles, hidden in first person) still is.
const rigKey = sk => sk.bones.map(b => b.uuid).join();
function packRig(sc) {
  sc.updateMatrixWorld(true);
  // rigid pieces too (the thug's holstered pistol came as five: frame, slide, trigger, magazine, round): those sharing a parent
  // and a material become one, each baked into its place under the parent
  { const rg = new Map(); sc.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.geometry.morphAttributes.position) return;
      // (each piece may sit under a node of its own: climb past nodes that hold nothing else, to the parent they share)
      let top = o, mat = new THREE.Matrix4().copy(o.matrix); while (top.parent && top.parent.children.length === 1 && !top.parent.isBone && top.parent.parent) { top = top.parent; mat.premultiply(top.matrix); }
      o.userData.bake = mat; o.userData.home = top.parent;
      const k = top.parent.uuid + '|' + o.material.uuid + '|' + !!o.geometry.index + '|' + Object.keys(o.geometry.attributes).sort().join(); (rg.get(k) || rg.set(k, []).get(k)).push(o); });
    for (const list of rg.values()) { if (list.length < 2) continue;
      const geo = mergeGeometries(list.map(o => o.geometry.clone().applyMatrix4(o.userData.bake))); if (!geo) continue;
      const m = new THREE.Mesh(geo, list[0].material); m.name = list[0].name; m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; list[0].userData.home.add(m);
      for (const o of list) o.parent.remove(o); } }
  const groups = new Map(); sc.traverse(o => { if (!o.isSkinnedMesh || Array.isArray(o.material) || o.geometry.morphAttributes.position) return;
    const k = [o.parent.uuid, o.material.uuid, rigKey(o.skeleton), o.matrix.elements.map(v => v.toFixed(5)).join(), o.bindMatrix.elements.map(v => v.toFixed(5)).join(), !!o.geometry.index, Object.keys(o.geometry.attributes).sort().join()].join('|');
    (groups.get(k) || groups.set(k, []).get(k)).push(o); });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geo = mergeGeometries(list.map(o => o.geometry)); if (!geo) continue;
    if (list.some(o => o.geometry.userData.lod)) { geo.userData.lod = [0, 1].map(lv => { const parts = list.map(o => o.geometry.userData.lod ? o.geometry.userData.lod[lv] : o.geometry.index.array);
      const tot = parts.reduce((a, q) => a + q.length, 0), out = new Uint32Array(tot); let at = 0, base = 0;
      list.forEach((o, i) => { const q = parts[i]; for (let k = 0; k < q.length; k++) out[at + k] = q[k] + base; at += q.length; base += o.geometry.attributes.position.count; });
      return base < 65536 ? Uint16Array.from(out) : out; }); }
    const a = list[0], m = new THREE.SkinnedMesh(geo, a.material); m.name = a.name; m.matrix.copy(a.matrix); m.matrix.decompose(m.position, m.quaternion, m.scale);
    m.castShadow = a.castShadow; m.receiveShadow = a.receiveShadow; a.parent.add(m); m.bind(a.skeleton, a.bindMatrix);
    for (const o of list) o.parent.remove(o);
  }
}

// Clone a rigged scene. Pieces that shared a skeleton in the original share one in the copy: each skeleton works out its bone
// matrices and sends them to the GPU every frame, so one per character instead of one per piece.
function cloneSkinned(src) {
  const out = src.clone(true), sMap = new Map(), list = [], skels = new Map();
  (function walk(a, b) { sMap.set(a, b); for (let i = 0; i < a.children.length; i++) walk(a.children[i], b.children[i]); })(src, out);
  src.traverse(o => { if (o.isSkinnedMesh) list.push(o); });
  for (const o of list) { const c = sMap.get(o), k = rigKey(o.skeleton) + '|' + o.skeleton.boneInverses.length;
    let sk = skels.get(k); if (!sk || sk.src.boneInverses.some((m, i) => !m.equals(o.skeleton.boneInverses[i]))) { sk = { s: new THREE.Skeleton(o.skeleton.bones.map(b => sMap.get(b)), o.skeleton.boneInverses), src: o.skeleton }; skels.set(k, sk); }
    c.bind(sk.s, o.bindMatrix); c.frustumCulled = false;
    if (c.geometry.index && c.geometry.index.count > 900) { const set = [c];   // the two shorter versions beside it, hidden until Skin.setLod picks them
      for (const g of lodGeos(c.geometry)) { const L = new THREE.SkinnedMesh(g, c.material); L.name = c.name + '_lod'; L.position.copy(c.position); L.quaternion.copy(c.quaternion); L.scale.copy(c.scale);
        L.castShadow = c.castShadow; L.receiveShadow = c.receiveShadow; L.renderOrder = c.renderOrder; L.visible = false; L.userData.lodOf = c; c.parent.add(L); L.bind(sk.s, o.bindMatrix); set.push(L); }
      c.userData.lodSet = set; } }
  return out;
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
// A posed copy of a character inside `holder`. Works in the holder's frame ("g"): gq / gp are each bone's rotation / position there.
const STR_WRAPPED = new WeakSet();
export class Skin {
  // 0 the model itself, 1 about 30% of its triangles, 2 about 16%: picked by distance (game.js)
  setLod(lv) {
    if (lv === this.lv) return; this.lv = lv;
    if (!this.lodSets) { this.lodSets = []; this.wrap.traverse(o => { if (o.userData.lodSet) this.lodSets.push(o.userData.lodSet); }); }
    for (const set of this.lodSets) { const on = set[0].visible || set.some(m => m.visible); set.forEach((m, i) => { m.visible = on && i === lv; }); }
  }
  constructor(tpl, holder) {
    this.tpl = tpl; const def = CHARS[tpl.def || tpl.id], wrap = this.wrap = new THREE.Group(); wrap.scale.setScalar(tpl.k); wrap.position.y = tpl.y0;
    const sc = cloneSkinned(tpl.scene); wrap.add(sc); holder.add(wrap); holder.updateMatrixWorld(true);
    this.bones = []; const idx = new Map(), inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    sc.traverse(o => { if (o.isBone) { idx.set(o, this.bones.length); this.bones.push(o); } });
    const n = this.bones.length; this.par = new Int16Array(n); this.gq = []; this.gp = []; this.sc = new Float32Array(n); this.rq = []; this.rp = [];
    this.top = [];   // for bones whose parent is not a bone: the fixed transform from the holder to that parent
    this.bones.forEach((b, i) => {
      const p = idx.has(b.parent) ? idx.get(b.parent) : -1; this.par[i] = p; this.rq.push(b.quaternion.clone()); this.rp.push(b.position.clone()); this.gq.push(new THREE.Quaternion()); this.gp.push(new THREE.Vector3());
      if (p < 0) { _m.multiplyMatrices(inv, b.parent.matrixWorld); const P = new THREE.Vector3(), R = new THREE.Quaternion(), S = new THREE.Vector3(); _m.decompose(P, R, S); this.top[i] = { P, R, s: S.x }; }
    });
    const B = name => { const i = this.bones.findIndex(b => b.name === name); return i; };
    this.role = {}; for (const k of ['hips', 'neck', 'head']) this.role[k] = B(def[k]); this.role.spine = def.spine.map(B);
    for (const k of ['thigh', 'shin', 'foot', 'up', 'fore', 'hand']) this.role[k] = { L: B(def[k].L), R: B(def[k].R) };
    if (def.fingers) { this.role.fingers = { L: def.fingers.L.map(c => c.map(B)), R: def.fingers.R.map(c => c.map(B)) }; this.role.thumb = { L: def.thumb.L.map(B), R: def.thumb.R.map(B) }; }
    if (def.rest) this.role.rest = { L: def.rest.L.map(c => c.map(B)), R: def.rest.R.map(c => c.map(B)) };
    this.str = new Float32Array(n).fill(1);   // quest-store: per-bone stretch of its offset from the parent (arms reaching past their length)
    // The joints moving apart is not enough: an arm's sleeve is skinned to the upper arm and forearm bones, so it kept its length and
    // a gap opened between the cuff and the glove (worst on the support hand, out on the handguard). Each skeleton's skinning
    // matrices for a bone whose child is pushed out are also stretched along that bone, so the cloth reaches the moved joint.
    { const sks = new Set(); wrap.traverse(o => { if (o.isSkinnedMesh) sks.add(o.skeleton); });
      for (const skel of sks) { if (STR_WRAPPED.has(skel)) continue; STR_WRAPPED.add(skel); const me = this, M = new THREE.Matrix4(), Sm = new THREE.Matrix4(), ax = new THREE.Vector3();
        const map = this.bones.map(b => skel.bones.indexOf(b)), orig = skel.update.bind(skel);
        skel.update = function () { orig(); const bm = this.boneMatrices;
          for (let c = 0; c < me.bones.length; c++) { const k = me.str[c], p = me.par[c]; if (k === 1 || p < 0 || map[p] < 0) continue;
            ax.copy(me.rp[c]).normalize(); const e = Sm.elements, f = k - 1;   // scale by k along ax, in the parent bone's own frame
            e[0] = 1 + f * ax.x * ax.x; e[4] = f * ax.x * ax.y; e[8] = f * ax.x * ax.z; e[1] = f * ax.y * ax.x; e[5] = 1 + f * ax.y * ax.y; e[9] = f * ax.y * ax.z; e[2] = f * ax.z * ax.x; e[6] = f * ax.z * ax.y; e[10] = 1 + f * ax.z * ax.z; e[3] = e[7] = e[11] = e[12] = e[13] = e[14] = 0; e[15] = 1;
            const q = map[p]; M.multiplyMatrices(this.bones[q].matrixWorld, Sm).multiply(this.boneInverses[q]).toArray(bm, q * 16); }
          if (this.boneTexture) this.boneTexture.needsUpdate = true; }; } }
    this.solve(null);   // rest pose in the holder's frame
    this.restQ = this.gq.map(q => q.clone()); this.restP = this.gp.map(p => p.clone());
    const dirTo = (a, b) => _v.copy(this.restP[b]).sub(this.restP[a]).normalize().clone();
    // turn T- and A-pose limbs straight down, so they match the game's rig whose limbs hang at zero angle
    this.align = new Map();
    for (const s of ['L', 'R']) {
      const r = this.role; this.align.set(r.up[s], new THREE.Quaternion().setFromUnitVectors(dirTo(r.up[s], r.fore[s]), DOWN));
      const af = new THREE.Quaternion().setFromUnitVectors(dirTo(r.fore[s], r.hand[s]), DOWN); this.align.set(r.fore[s], af); this.align.set(r.hand[s], af);
      this.align.set(r.thigh[s], new THREE.Quaternion().setFromUnitVectors(dirTo(r.thigh[s], r.shin[s]), DOWN)); this.align.set(r.shin[s], new THREE.Quaternion().setFromUnitVectors(dirTo(r.shin[s], r.foot[s]), DOWN));
    }
    this.len = s => [this.restP[this.role.up[s]].distanceTo(this.restP[this.role.fore[s]]), this.restP[this.role.fore[s]].distanceTo(this.restP[this.role.hand[s]])];
    this.want = new Map(); this.hipsOff = new THREE.Vector3();
    // cull off-screen characters: a bounding sphere from the rest pose, padded so crouching, reaching and lying stay inside it
    holder.updateMatrixWorld(true); wrap.traverse(o => { if (o.isSkinnedMesh) { o.computeBoundingSphere(); o.boundingSphere.radius *= 1.5; o.frustumCulled = true; } });
  }
  // A ragdoll (ragdoll.js, q219) hung on this skin takes the bone rotations over, or blends into them, before the walk below.
  solve(want) {
    const rag = this.rag; if (want && rag) { const now = performance.now(), dt = Math.min(0.1, (now - (this.ragT || now)) / 1000); this.ragT = now; rag.drive(want, w => this.raw(w), dt); } else this.ragT = 0;
    this.raw(want); if (want && this.onSolved) this.onSolved();
  }
  // Walk the bones parent-first. want: bone index -> rotation in the holder's frame (or a function of the bone's position and its parent's rotation).
  raw(want) {
    const { bones, par, gq, gp, rq, rp } = this;
    for (let i = 0; i < bones.length; i++) {
      const p = par[i], b = bones[i];
      let PQ, PP, s; if (p < 0) { const t = this.top[i]; PQ = t.R; PP = t.P; s = t.s; } else { PQ = gq[p]; PP = gp[p]; s = this.sc[p]; }
      this.sc[i] = s * b.scale.x;
      const k = this.str[i]; if (k !== 1 || b.userData.str) { b.position.copy(rp[i]).multiplyScalar(k); b.userData.str = k !== 1; }   // the skin follows the moved joint
      gp[i].copy(rp[i]).multiplyScalar(s * k).applyQuaternion(PQ).add(PP);
      if (i === this.role.hips && want) { gp[i].add(this.hipsOff); b.position.copy(_v.copy(gp[i]).sub(PP).applyQuaternion(_q.copy(PQ).invert()).multiplyScalar(1 / s)); }
      let w = want ? want.get(i) : undefined; if (typeof w === 'function') w = w(gp[i], PQ);
      if (w) { gq[i].copy(w); b.quaternion.copy(_q.copy(PQ).invert().multiply(w)); }
      else { if (want === null) b.quaternion.copy(rq[i]); gq[i].copy(PQ).multiply(b.quaternion); }
    }
  }
  // rotation in the holder's frame for bone i given a rig rotation D (from the rig's rest): D * align * rest
  rig(i, D, out = new THREE.Quaternion()) { out.copy(D); const a = this.align.get(i); if (a) out.multiply(a); return out.multiply(this.restQ[i]); }
  dispose() { this.wrap.parent && this.wrap.parent.remove(this.wrap); }
}
// a rotation mirrored left-right (reflection across the x = 0 plane)
export const mirror = (q, out = new THREE.Quaternion()) => out.set(q.x, -q.y, -q.z, q.w);

// Two vectors to a rotation: maps (d0, u0) onto (d1, u1), both pairs orthogonalised.
const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
function frame(d, u, m) { _y.copy(d).normalize(); _z.copy(u).addScaledVector(_y, -u.dot(_y)).normalize(); _x.crossVectors(_y, _z); return m.makeBasis(_x, _y, _z); }
export function align2(d0, u0, d1, u1, out = new THREE.Quaternion()) { frame(d1, u1, _a); frame(d0, u0, _b); return out.setFromRotationMatrix(_a.multiply(_b.transpose())); }
