// The club's dancers and its DJ, also the winery terrace's crowd (q208). Nine people (models/club/crowd/*.blx, tools/crowd_people.py:
// the samba dancer, five of the hostages and three Mixamo dancers; the belly dancer's model was taken out in q304 because she read
// as a child, her dance stays) and eight dances (models/anim/dances.json,
// tools/dance_bake.py). Any person can dance any dance: each mission run every person is given three of the eight at random, and
// every dancer one person, one of that person's dances, a point in it and a speed, so no two runs look alike.
// How a hundred people dance on the headset: each person is one instanced mesh (a near and a far version, one draw each), and the
// skinning happens in the vertex shader from a texture of bone matrices: for each of that person's three dances, 15 frames a second
// for up to 10 s, worked out once when the map loads by posing the person's own skeleton (chars.js Skin) with the dance. Played
// forwards then back, so no dance needs to loop. The DJ is her own person in her own dance, alone at her booth. Nobody notices the
// raid: they dance all mission (the map makes each one a column you go round).
import * as THREE from '../../vendor/three.module.min.js';
import { ObfLoader } from '../store/obf.js';
import { envMap, pbrMats } from '../mats.js';
import { Skin } from '../chars.js';
import { DANCERS, DJ, STAGE, H } from '../core/maps/club.js';

const PEOPLE = ['samba_dancer', 'male_civ_v1', 'female_civ_v1', 'male_civ_v2', 'female_civ_v4', 'male_civ_v5', 'new_dancer_1', 'new_dancer_2', 'new_dancer_3'];
const DANCES = ['belly', 'samba', 'dj', 'new1', 'new2', 'new3', 'gina', 'tifa'], PER = 3, FPS = 30, MAXF = 300, NEAR = 6, SRC_FPS = 15;

let danceData = null;
const loadDances = () => danceData || (danceData = fetch('models/anim/dances.json').then(r => r.json()).then(J => {
  const dec = (b64, k) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const s = new Int16Array(u.buffer), f = new Float32Array(s.length); for (let i = 0; i < s.length; i++) f[i] = s[i] / k; return f; };
  const R = {}; J.roles.forEach((r, i) => { R[r] = i; });
  const clips = {}; for (const [k, c] of Object.entries(J.clips)) clips[k] = { n: c.n, q: dec(c.q, J.qk), h: dec(c.h, J.pk), R, roles: J.roles.length };
  return clips;
}).catch(e => { console.warn('dances not loaded', e); danceData = null; return null; }));

const file = url => new Promise(res => new ObfLoader().load(url, gl => res(gl), undefined, () => res(null)));

// Bone matrices for one person in some dances: rows of [bones x 3] RGBA texels (a 3x4 matrix per bone), frames of each dance one
// after another. Each matrix takes a point of the person's mesh (as stored) to the person's own frame, feet on the floor.
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m3q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), UPY = new THREE.Vector3(0, 1, 0);
function bake(gl, clips, names) {
  const sc = gl.scene; sc.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(sc), hh = bb.max.y - bb.min.y, k0 = hh > 250 ? 1.8 / hh : hh > 10 ? 0.01 : 1, k = hh * k0 < 1.65 ? 1.68 / hh : k0;   // nobody under 1.65 m (the belly dancer came at 1.53)
  const holder = new THREE.Group(), sk = new Skin({ id: 'crowd', def: 'civ', scene: sc, k, y0: -bb.min.y * k }, holder), r = sk.role;
  let near = null; sk.wrap.traverse(o => { if (o.isSkinnedMesh && o.name === 'near') near = o; });
  const sk0 = near.skeleton, nb = sk0.bones.length, L = sk.restP[r.thigh.L].distanceTo(sk.restP[r.shin.L]) + sk.restP[r.shin.L].distanceTo(sk.restP[r.foot.L]);
  const toeYaw = {}; for (const S of ['L', 'R']) { const ti = sk.par.indexOf(r.foot[S]), toe = ti >= 0 ? sk.restP[ti].clone().sub(sk.restP[r.foot[S]]) : null; toeYaw[S] = toe ? -Math.atan2(toe.x, toe.z) : 0; }
  const rows = names.map(n => Math.min(MAXF, (clips[n].n - 1) * FPS / SRC_FPS + 1)), total = rows.reduce((a, b) => a + b, 0), W = nb * 3, data = new Float32Array(W * total * 4);
  const W2 = new Map(), qs = Array.from({ length: 24 }, () => new THREE.Quaternion()), dq = new THREE.Quaternion();
  let row = 0;
  names.forEach((nm, di) => { const c = clips[nm], R = c.R, nr = c.roles;
    for (let f = 0; f < rows[di]; f++, row++) {
      // the clips are 15 frames a second; the texture is 30, every other frame halfway between (so the shader needs no blending)
      W2.clear(); let m = 0; const sf = f * SRC_FPS / FPS, f0 = Math.floor(sf), f1 = Math.min(f0 + 1, c.n - 1), fa = sf - f0;
      const q = role => { const o0 = (f0 * nr + R[role]) * 4, o1 = (f1 * nr + R[role]) * 4; dq.set(c.q[o0], c.q[o0 + 1], c.q[o0 + 2], c.q[o0 + 3]); return fa ? dq.slerp(_q.set(c.q[o1], c.q[o1 + 1], c.q[o1 + 2], c.q[o1 + 3]), fa) : dq; };
      const set = (i, D) => { if (i >= 0) W2.set(i, sk.rig(i, D, qs[m++])); };
      set(r.hips, q('hips')); r.spine.forEach((i, kk) => set(i, q('spine' + Math.min(2, Math.round(kk * 2 / Math.max(1, r.spine.length - 1)))))); set(r.neck, q('neck')); set(r.head, q('head'));
      for (const S of ['L', 'R']) { set(r.up[S], q('up' + S)); set(r.fore[S], q('fore' + S)); set(r.hand[S], q('hand' + S)); set(r.thigh[S], q('thigh' + S)); set(r.shin[S], q('shin' + S));
        set(r.foot[S], _q2.copy(q('foot' + S)).multiply(_m3q.setFromAxisAngle(UPY, toeYaw[S]))); }
      const h0 = f0 * 3, h1 = f1 * 3, hl = i => (c.h[h0 + i] * (1 - fa) + c.h[h1 + i] * fa) * L; sk.hipsOff.set(hl(0), hl(1), hl(2));
      sk.solve(W2); holder.updateMatrixWorld(true);
      for (let b = 0; b < nb; b++) {
        _m.multiplyMatrices(near.matrixWorld, near.bindMatrixInverse).multiply(_m2.multiplyMatrices(sk0.bones[b].matrixWorld, sk0.boneInverses[b])).multiply(near.bindMatrix);
        const e = _m.elements, o = (row * W + b * 3) * 4;
        data[o] = e[0]; data[o + 1] = e[4]; data[o + 2] = e[8]; data[o + 3] = e[12];
        data[o + 4] = e[1]; data[o + 5] = e[5]; data[o + 6] = e[9]; data[o + 7] = e[13];
        data[o + 8] = e[2]; data[o + 9] = e[6]; data[o + 10] = e[10]; data[o + 11] = e[14];
      } } });
  const half = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const tex = new THREE.DataTexture(half, W, total, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  let r0 = 0; const starts = rows.map(n => { const s = r0; r0 += n; return s; });
  return { tex, starts, rows, sc };
}

// the person's material, skinned in the vertex shader from the bone texture (per instance: aAnim = first row, frames, phase, rate)
const T = { value: 0 };
function crowdMat(src, tex) {
  const mt = src.clone(); mt.side = THREE.DoubleSide; mt.envMap = envMap; mt.userData.env = mt.envMapIntensity = 0.25; mt.metalness = 0; if (mt.transparent) { mt.transparent = false; mt.alphaTest = 0.5; } if (!pbrMats.includes(mt)) pbrMats.push(mt);
  mt.onBeforeCompile = sh => {
    sh.uniforms.uBones = { value: tex }; sh.uniforms.uTime = T;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform highp sampler2D uBones; uniform float uTime; attribute vec4 aAnim; attribute vec4 skinIndex; attribute vec4 skinWeight;
mat4 crowdBone(float b, float row) { int x = int(b) * 3, y = int(row); vec4 a = texelFetch(uBones, ivec2(x, y), 0), c = texelFetch(uBones, ivec2(x + 1, y), 0), d = texelFetch(uBones, ivec2(x + 2, y), 0);
  return mat4(vec4(a.x, c.x, d.x, 0.0), vec4(a.y, c.y, d.y, 0.0), vec4(a.z, c.z, d.z, 0.0), vec4(a.w, c.w, d.w, 1.0)); }`)
      .replace('#include <beginnormal_vertex>', `float cn = aAnim.y - 1.0, cu = mod(uTime * aAnim.w * ${FPS.toFixed(1)} + aAnim.z, 2.0 * cn), cr = aAnim.x + floor(cu < cn ? cu : 2.0 * cn - cu);
mat4 csk = mat4(0.0);
for (int i = 0; i < 4; i++) { float w = skinWeight[i]; if (w > 0.0) csk += w * crowdBone(skinIndex[i], cr); }
vec3 objectNormal = normalize(mat3(csk) * normal);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = (csk * vec4(position, 1.0)).xyz;');
  };
  mt.customProgramCacheKey = () => 'crowd-skin';
  return mt;
}

// o: another venue's crowd (the winery's terrace): { dancers: [[x, z, face, floor]], dj: { x, z, face }, djY, H, sphere }; the club's by
// default. sphere: a THREE.Sphere round them all: not drawn at all when it is out of view (the cruise ship)
export function makeDancers(root, o = {}) {
  const list = o.dancers || DANCERS, dj = o.dj || DJ, FH = o.H ?? H, rnd = Math.random;
  const C = { group: new THREE.Group(), people: [], ready: false, acc: 1 };
  C.group.name = 'dancers'; root.add(C.group);
  // this run: three dances for each person, then a person, a dance, a point in it and a speed for each dancer
  const mine = PEOPLE.map(() => { const d = DANCES.slice(); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return o.only ? [o.only, o.only, o.only] : d.slice(0, PER); });   // o.only: one dance for everyone (tests)
  const e = new THREE.Euler(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const dancers = list.map(([x, z, face, f]) => ({ x, z, near: false, person: Math.floor(rnd() * PEOPLE.length), dance: Math.floor(rnd() * PER), ph: rnd() * MAXF * 2, rate: 0.9 + rnd() * 0.2,
    m4: new THREE.Matrix4().compose(p3.set(x, f ? f * FH : 0, z), q.setFromEuler(e.set(0, face, 0)), s3.setScalar(0.95 + rnd() * 0.1)) }));
  const mk = (gl, name, tex, n) => { let src = null; gl.scene.traverse(m => { if (m.isMesh && m.name === name) src = m; }); if (!src) return null;
    const geo = src.geometry.clone(); geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    const im = new THREE.InstancedMesh(geo, crowdMat(src.material, tex), n); im.frustumCulled = !!o.sphere; if (o.sphere) im.boundingSphere = o.sphere; im.castShadow = im.receiveShadow = false; im.count = 0; C.group.add(im); return im; };
  C.load = () => loadDances().then(clips => {
    if (!clips) return;
    const jobs = PEOPLE.map((p, pi) => { const mine_ = dancers.filter(d => d.person === pi); if (!mine_.length) return null;
      return file('models/club/crowd/' + p + '.blx').then(gl => { if (!gl) return; const B = bake(gl, clips, mine[pi]);
        C.people.push({ list: mine_, B, hi: mk(gl, 'near', B.tex, mine_.length), lo: mk(gl, 'far', B.tex, mine_.length) }); }); });
    // the DJ: her own dance, on her booth's riser (her far version only where you mostly see her from afar: the cruise ship)
    jobs.push(file('models/club/crowd/dj.blx').then(gl => { if (!gl) return; const B = bake(gl, clips, ['dj']);
      const d = { x: dj.x, z: dj.z, near: true, dance: 0, ph: 0, rate: 1, m4: new THREE.Matrix4().compose(p3.set(dj.x, o.djY ?? STAGE.h + 0.47, dj.z), q.setFromEuler(e.set(0, dj.face, 0)), s3.setScalar(1)) };
      C.people.push({ list: [d], B, hi: mk(gl, 'near', B.tex, 1), lo: o.sphere ? mk(gl, 'far', B.tex, 1) : null, dj: true }); }));
    return Promise.all(jobs).then(() => { C.ready = true; });
  });
  // the near and far versions re-sorted ten times a second (1 m of slack so nobody flickers between the two at the edge); the dance
  // itself runs in the shader off the clock
  C.tick = (dt, head) => {
    T.value += dt; if (!C.ready || (C.acc += dt) < 0.1) return; C.acc = 0;
    for (const P of C.people) { let nh = 0, nl = 0;
      for (const d of P.list) {
        if (P.lo && head) { const r = Math.hypot(d.x - head.x, d.z - head.z); const N = P.dj ? 12 : NEAR; d.near = d.near ? r < N + 1 : r < N; }
        const im = d.near || !P.lo ? P.hi : P.lo, j = im === P.hi ? nh++ : nl++, a = im.geometry.attributes.aAnim;
        im.setMatrixAt(j, d.m4); a.setXYZW(j, P.B.starts[d.dance], P.B.rows[d.dance], d.ph, d.rate);
      }
      for (const [im, n] of [[P.hi, nh], [P.lo, nl]]) { if (!im) continue; im.count = n; im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aAnim.needsUpdate = true; }
    }
  };
  return C;
}
