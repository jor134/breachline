// The Technician's gear (SWAT roles, stage 2): the building's security cameras, seen on his tablet, and the drone.
// Cameras: the club and casino keep their own CCTV monitors; for the tablet every map gets cameras in its biggest rooms, one high in
// a corner of each looking across to the far corner (the rooms come from the map's plan, so new maps get them too).
// Drone: launched from the hand, flown with the sticks while the TOOL is DRONE (the officer stands still meanwhile), seen through on
// the tablet; it hovers where it was left when he changes tool. The suspects shoot at it (core/sim.js tickDrones) and three hits
// bring it down: one drone a mission.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { rayStatic } from './core/level.js';
import { loopVoice } from './audio.js';

const CAMS_MAX = 12, AREA_MIN = 14, SLAB = 0.3;
// [name, [x, y, z], [x, y, z] looking at] for a map: its biggest rooms, a camera each
export function secCams(map, H) {
  const rooms = (map.rooms || []).filter(r => r[6] !== 'void' && !/void|shaft|lift|stair/i.test(r[1]) && (r[4] - r[2]) * (r[5] - r[3]) >= AREA_MIN);
  rooms.sort((a, b) => (b[4] - b[2]) * (b[5] - b[3]) - (a[4] - a[2]) * (a[5] - a[3]));
  const seen = new Set(), out = [];
  for (const [f, name, x0, z0, x1, z1] of rooms) {
    if (out.length >= CAMS_MAX) break;
    const k = name + f; if (seen.has(k)) continue; seen.add(k);
    const y = f * H + H - SLAB - 0.22, i = 0.3;
    // the corner nearest the room's door side is unknown: the south-west one, looking north-east, is as good as any
    out.push([name.toUpperCase() + (f > 0 ? '  L' + f : f < 0 ? '  B' + -f : ''), [x0 + i, y, z0 + i], [x1 - 1, f * H + 0.9, z1 - 1]]);
  }
  return out;
}

let droneP = null;
const loadDrone = () => droneP || (droneP = new Promise(res => new GLTFLoader().load('models/drone/drone.glb', g => res(g.scene), undefined, () => res(null))));
function makeDrone(src) {
  const g = new THREE.Group(), props = [];
  // the model's camera end faces +z; the drone flies and looks along -z (yaw 0), so it is turned round to fly camera first
  if (src) { const m = src.clone(true); m.rotation.y = Math.PI; m.traverse(o => { if (o.isMesh) { o.castShadow = false; if (/^prop/.test(o.name)) props.push(o); } }); g.add(m); }
  else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.3), new THREE.MeshLambertMaterial({ color: 0x222428 })); g.add(b); }
  // a small red light under the nose, so the suspects (and the squad) see where it is
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff3030 })); led.position.set(0, 0.02, -0.14); g.add(led);
  g.userData.props = props; return g;
}

// ctx: { scene, level(), doorOpen(), me(), send(o), hint(text), sfx }
export function createTech(ctx) {
  const drop = g => { ctx.scene.remove(g); if (g.userData.v) { g.userData.v.stop(); g.userData.v = null; } };
  const T = { cams: [], camI: 0, camGroup: null, dr: null, lost: false, others: new Map(), src: null, hum: 0 };
  loadDrone().then(s => { T.src = s; });
  // a new map: its cameras (a small white housing each, drawn by everyone: they are part of the building)
  T.setMap = (map, H, extras) => {
    T.cams = secCams(map, H); T.camI = 0; T.dr = null; T.lost = false; for (const o of T.others.values()) drop(o); T.others.clear(); if (T.mine) { drop(T.mine); T.mine = null; }
    const grp = new THREE.Group(), body = new THREE.BoxGeometry(0.12, 0.1, 0.22), lens = new THREE.CylinderGeometry(0.03, 0.03, 0.02, 10), mb = new THREE.MeshLambertMaterial({ color: 0xdedede }), ml = new THREE.MeshBasicMaterial({ color: 0x101418 });
    for (const [, p, t] of T.cams) { const c = new THREE.Group(); const b = new THREE.Mesh(body, mb), l = new THREE.Mesh(lens, ml); l.rotation.x = Math.PI / 2; l.position.z = 0.115; c.add(b, l); c.position.set(...p); c.lookAt(...t); grp.add(c); }
    ctx.scene.add(grp); extras.push(grp); T.camGroup = grp;
  };
  T.reset = () => { T.dr = null; T.lost = false; if (T.mine) { drop(T.mine); T.mine = null; } };
  T.nextCam = (d = 1) => { if (!T.cams.length) return; T.camI = (T.camI + d + T.cams.length) % T.cams.length; ctx.sfx.click(); };
  // the drone: launch it at the hand, or call it back
  T.droneUse = (pos, yaw) => {
    if (T.lost) return ctx.hint('DRONE LOST');
    if (T.dr) { T.dr = null; if (T.mine) { drop(T.mine); T.mine = null; } ctx.hint('DRONE RECALLED'); ctx.sfx.click(); return; }
    T.dr = { x: pos.x, y: pos.y + 0.25, z: pos.z, yaw, vx: 0, vy: 0, vz: 0, spin: 0 }; ctx.hint('DRONE UP  sticks: fly'); ctx.sfx.click();
  };
  T.flying = () => !!T.dr;
  // the drone held in the hand before launch (the same model, a size smaller so it does not swallow the view)
  T.handModel = () => { const g = new THREE.Group(); loadDrone().then(src => { const d = makeDrone(src); d.scale.setScalar(0.7); g.add(d); }); return g; };
  // fly: f forward, r strafe, turn, up (each -1..1); bumps stop it at walls, floors and ceilings (closed doors too)
  T.steer = (f, r, turn, up, dt) => {
    const D = T.dr; if (!D) return; const L = ctx.level(); D.yaw -= turn * 1.8 * dt;
    const s = Math.sin(D.yaw), c = Math.cos(D.yaw), want = [(-s * f + c * r) * 3.2, up * 1.6, (-c * f - s * r) * 3.2];
    D.vx += (want[0] - D.vx) * Math.min(1, dt * 4); D.vy += (want[1] - D.vy) * Math.min(1, dt * 4); D.vz += (want[2] - D.vz) * Math.min(1, dt * 4);
    for (const [ax, v] of [['x', D.vx], ['y', D.vy], ['z', D.vz]]) {
      const st = v * dt; if (Math.abs(st) < 1e-5) continue; const dx = ax === 'x' ? Math.sign(st) : 0, dy = ax === 'y' ? Math.sign(st) : 0, dz = ax === 'z' ? Math.sign(st) : 0;
      const hit = rayStatic(L, ctx.doorOpen(), D.x, D.y, D.z, dx, dy, dz, Math.abs(st) + 0.28, true);
      if (hit > Math.abs(st) + 0.27) D[ax] += st; else D['v' + ax] = 0;
    }
  };
  // while the tablet draws the drone's picture, your own drone is hidden (its arms and body were in front of its camera)
  T.feed = on => { if (T.mine) T.mine.visible = !on; };
  T.pose = () => T.dr ? [+T.dr.x.toFixed(2), +T.dr.y.toFixed(2), +T.dr.z.toFixed(2), +T.dr.yaw.toFixed(2)] : null;
  // shot down (core/sim.js)
  T.downed = () => { if (T.dr) { ctx.hint('DRONE DOWN'); } T.dr = null; T.lost = true; if (T.mine) { drop(T.mine); T.mine = null; } };
  // what the tablet shows: [position, look-at point, label] or null
  T.view = (tool, out, look) => {
    if (tool === 'drone' && T.dr) { const D = T.dr; out.set(D.x, D.y - 0.06, D.z); look.set(D.x - Math.sin(D.yaw) * 4, D.y - 1.0, D.z - Math.cos(D.yaw) * 4); return 'DRONE'; }
    // a camera's view starts just in front of its own lens (from the middle of the housing, the lens filled the picture)
    if (tool === 'cams' && T.cams.length) { const [name, p, t] = T.cams[T.camI]; look.set(...t); out.set(...p); out.addScaledVector(look.clone().sub(out).normalize(), 0.16); return name + '   ' + (T.camI + 1) + '/' + T.cams.length; }
    return null;
  };
  // everyone's drones drawn: mine from my own flight, the others from the snapshot (DR: [[officer, x, y, z, yaw]])
  T.sync = (list, myId) => {
    const seen = new Set();
    for (const [id, x, y, z, yaw] of list || []) { if (id === myId) continue; seen.add(id); let g = T.others.get(id); if (!g) { g = makeDrone(T.src); ctx.scene.add(g); T.others.set(id, g); g.position.set(x, y, z); }
      g.userData.to = [x, y, z, yaw]; }
    for (const [id, g] of T.others) if (!seen.has(id)) { drop(g); T.others.delete(id); }
  };
  T.tick = dt => {
    if (T.dr) { if (!T.mine) { T.mine = makeDrone(T.src); ctx.scene.add(T.mine); } const D = T.dr; D.spin += dt; T.mine.position.set(D.x, D.y + Math.sin(D.spin * 3) * 0.01, D.z); T.mine.rotation.set(-D.vz * 0.04 * Math.cos(D.yaw), D.yaw, 0); }
    for (const g of [...T.others.values(), ...(T.mine ? [T.mine] : [])]) {
      const to = g.userData.to; if (to) { g.position.x += (to[0] - g.position.x) * Math.min(1, dt * 8); g.position.y += (to[1] - g.position.y) * Math.min(1, dt * 8); g.position.z += (to[2] - g.position.z) * Math.min(1, dt * 8); g.rotation.y = to[3]; }
      for (const p of g.userData.props) p.rotation.y += dt * 60;
      // the rotors' whine (sfx drone_loop), a little higher when it is moving fast
      if (!g.userData.v) g.userData.v = loopVoice('drone_loop');
      if (g.userData.v) { const D = g === T.mine ? T.dr : null, sp = D ? Math.hypot(D.vx, D.vy, D.vz) : 0; g.userData.v.set(g.position.x, g.position.y, g.position.z, 0.8, 1 + sp * 0.05); }
    }
  };
  return T;
}
