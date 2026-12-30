// World rendering shared by every map: merged static geometry (one draw call per material), rooms, walls, glass, furniture, stairs, doors, lights.
// Each map adds its own scenery and sky from js/maps/<id>-gfx.js.
import { fuseGroups } from './drawpack.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import * as THREE from '../vendor/three.module.min.js';
import { sheen, tex, grid, rnd, setGlossLevel, setEnvSky } from './mats.js';
import { buildLevel } from './core/level.js';
import mansionGfx from './maps/mansion-gfx.js';
import terminalGfx from './maps/terminal-gfx.js';
import trainingGfx from './maps/training-gfx.js';
import grandprixGfx from './maps/grandprix-gfx.js';
import airportGfx from './maps/airport-gfx.js';
import bankGfx from './maps/bank-gfx.js';
import casinoGfx from './maps/casino-gfx.js';
import stadiumGfx from './maps/stadium-gfx.js';
import clubGfx from './maps/club-gfx.js';
import wineryGfx from './maps/winery-gfx.js';
import villaGfx from './maps/villa-gfx.js';
import cruiseGfx from './maps/cruise-gfx.js';
import { customGfx } from './maps/custom-gfx.js';
import { dressStart, dressFurn, dressEnd, dressLook, dressTick } from './maps/dress.js';
const MAPGFX = { mansion: mansionGfx, terminal: terminalGfx, training: trainingGfx, grandprix: grandprixGfx, airport: airportGfx, casino: casinoGfx, stadium: stadiumGfx, club: clubGfx, winery: wineryGfx, bank: bankGfx, villa: villaGfx, cruise: cruiseGfx };
let MAPFURN = null;   // a map's own furniture pieces (gfx.furn): sub -> builder

const CEIL = { value: 1 };
export const MATS = {}, SOFT = {};   // SOFT.blob: the round shadow drawn under people
export function initMats() {
  if (MATS.plaster) return;
  const S = (t, gloss, extra) => sheen(Object.assign({ map: t }, extra), gloss);
  Object.assign(MATS, {
    plaster: S(tex('#e9e6e0', 500), 'satin'), ceiling: S(tex('#f1efea', 300), 'matte'), soffit: S(tex('#cdbfa8', 300, grid(1, 6, 'rgba(60,45,30,0.35)')), 'satin'),
    stone: S(tex('#8b8882', 2500, grid(2, 20, 'rgba(30,28,25,0.5)', true, 0.2)), 'stone'), fascia: S(tex('#1d1f22', 500), 'metal'),
    wood: S(tex('#b99b76', 1500, grid(2, 10, 'rgba(70,50,30,0.35)', true, 0.07)), 'polished'), tile: S(tex('#3b3e43', 500, grid(2, 2, 'rgba(10,10,10,0.6)')), 'polished'),
    carpet: S(tex('#70747d', 7000), 'cloth'), marble: S(tex('#e3e0da', 900, grid(1, 1, 'rgba(120,120,120,0.3)')), 'polished'),
    gravel: S(tex('#5c5448', 9000), 'matte'), paver: S(tex('#b9b3a7', 1500, grid(2, 2, 'rgba(70,65,55,0.5)')), 'satin'),
    fabric: S(tex('#3c3e44', 6000), 'cloth'), linen: S(tex('#d8d3c8', 5000), 'cloth'), walnut: S(tex('#4b3627', 1200, grid(1, 6, 'rgba(20,10,5,0.3)', false, 0.06)), 'polished'),
    lacquer: S(tex('#ecebe8', 200), 'paint'), top: S(tex('#2a2b2e', 900), 'polished'), car: S(tex('#262b33', 200), 'paint'), hedge: S(tex('#2d4b2b', 9000), 'matte'),
    pooltile: S(tex('#22262a', 400, grid(8, 8, 'rgba(0,0,0,0.5)')), 'polished'), book: S(tex('#7a4a3a', 300, grid(10, 1, 'rgba(0,0,0,0.5)', false, 0.5)), 'satin'),
    water: sheen({ color: 0x16303a, transparent: true, opacity: 0.86 }, 'water'), ocean: sheen({ color: 0x0e2230 }, 'water'), glass: sheen({ color: 0x0b1216, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }, 'glass'),
    glow: new THREE.MeshBasicMaterial({ color: 0xffe6bd, fog: false }), dark: new THREE.MeshBasicMaterial({ color: 0x0b0c0e }),
  });
  // q327: a ceiling faces down, so the sky half of the room light missed it and only the brown of the ground lit it: off-white paint
  // came out mud. It now takes the light an upright wall takes. (CEIL.value 0 leaves a map as it was: the terminal)
  MATS.ceiling.onBeforeCompile = sh => { sh.uniforms.ceilK = CEIL; sh.fragmentShader = 'uniform float ceilK;\n' + sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', 'getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal + hemisphereLights[ i ].direction * ceilK )')); };
  // Painted-on shading. Real-time ambient occlusion is a full-screen effect a headset browser cannot afford, so the darkening where surfaces meet
  // (wall to floor, wall to ceiling, under furniture and people) is drawn once as soft gradients instead. Same look, almost no cost.
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); return t; };
  const grad = cv(4, 64, g => { const gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.35, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64); });
  const softRect = cv(64, 64, g => { for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(0,0,0,0.085)'; const m = i * 1.5; g.fillRect(m, m, 64 - 2 * m, 64 - 2 * m); } });
  SOFT.spot = cv(64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const decal = (map, color, opacity, extra) => new THREE.MeshBasicMaterial(Object.assign({ map, color, opacity, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, extra));
  MATS.ao = decal(grad, 0x000000, 0.55); MATS.aoBlob = decal(softRect, 0x000000, 0.75); MATS.lightpool = decal(SOFT.spot, 0xffd9a0, 0.2, { blending: THREE.AdditiveBlending });
  SOFT.blob = decal(SOFT.spot, 0x000000, 0.5);
  // casts the sun's shadow and draws nothing: closed slabs over every ceiling (see 'shadow slabs' below);
  // drawn into the shadow map by its sun-facing (top) faces, not three.js's default back faces: the depth kept is the top of the slab,
  // 30 cm above the ceiling, so the shadow bias can no longer reach the top of the walls under it
  MATS.shadowcaster = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.FrontSide });
  MATS.door = sheen({ map: MATS.walnut.map }, 'polished'); MATS.steel = sheen({ color: 0xb8bcc2 }, 'metal');
}

const QB = { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } };
// Accumulates quads with world-space UVs into one mesh per material.
export class Builder {
  constructor(zone = null) { this.p = []; this.n = []; this.uv = []; this.idx = []; this.zone = zone; this.sub = null; }
  quad(a, b, c, d, nrm, s = 0.5, uv4 = null) {   // uv4: explicit corner UVs for a, b, c, d (used by the shading decals)
    if (this.zone) {   // a map can split its geometry into zones it shows and hides (gfx.zone: the casino floor while you are up the tower)
      const q = QB; q.min.x = Math.min(a[0], b[0], c[0], d[0]); q.min.y = Math.min(a[1], b[1], c[1], d[1]); q.min.z = Math.min(a[2], b[2], c[2], d[2]); q.max.x = Math.max(a[0], b[0], c[0], d[0]); q.max.y = Math.max(a[1], b[1], c[1], d[1]); q.max.z = Math.max(a[2], b[2], c[2], d[2]);
      const z = this.zone((q.min.x + q.max.x) / 2, (q.min.y + q.max.y) / 2, (q.min.z + q.max.z) / 2, q);   // the whole quad must lie in a zone, not just its middle
      if (z) { const sb = (this.sub = this.sub || {})[z] || (this.sub[z] = new Builder()); return sb.quad(a, b, c, d, nrm, s, uv4); }
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const flip = ((uy * vz - uz * vy) * nrm[0] + (uz * vx - ux * vz) * nrm[1] + (ux * vy - uy * vx) * nrm[2]) < 0;
    const vs = flip ? [a, d, c, b] : [a, b, c, d], uo = flip ? [0, 3, 2, 1] : [0, 1, 2, 3], base = this.p.length / 3, ax = Math.abs(nrm[0]), ay = Math.abs(nrm[1]); let vi = 0;
    for (const v of vs) { this.p.push(v[0], v[1], v[2]); this.n.push(nrm[0], nrm[1], nrm[2]); if (uv4) { const u = uv4[uo[vi++]]; this.uv.push(u[0], u[1]); } else if (ay > 0.5) this.uv.push(v[0] * s, v[2] * s); else if (ax > 0.5) this.uv.push(v[2] * s, v[1] * s); else this.uv.push(v[0] * s, v[1] * s); }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // a round face lying flat at height y (facing down, or up with dir 1); with r0 it is a ring from r0 out to r
  disc(x, y, z, r, n = 16, dir = -1, r0 = 0) {
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, e = (i + 1) / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
      this.quad([x + ca * r0, y, z + sa * r0], [x + ca * r, y, z + sa * r], [x + ce * r, y, z + se * r], [x + ce * r0, y, z + se * r0], [0, dir, 0]); }
  }
  box(x0, x1, y0, y1, z0, z1, faces = 'xXYzZ', s = 0.5) {   // faces: lowercase = negative side
    if (faces.includes('X')) this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], s);
    if (faces.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], s);
    if (faces.includes('Y')) this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], s);
    if (faces.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], s);
    if (faces.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], s);
    if (faces.includes('z')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], s);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.idx);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m;
  }
}
export const ALL = 'xXyYzZ';

// Furniture is built from parts that fit inside its collision box, so what you see matches what stops you.
function furnish(b, w) {
  const { x0, x1, z0, z1, y0, y1 } = w, lx = x1 - x0, lz = z1 - z0;
  // Every piece has a front: w.face is the way it faces ('+x', '-x', '+z', '-z'). Without one it faces across its short side, toward +.
  const face = w.face || (lx >= lz ? '+z' : '+x'), acrossX = face[1] === 'z', neg = face[0] === '-', len = acrossX ? lx : lz, dep = acrossX ? lz : lx, h = y1 - y0;
  // P(u0, u1, v0, v1): u runs side to side across the front (0..len), v from the back (0) to the front (dep)
  const P = (m, u0, u1, v0, v1, a, c, faces = ALL, s = 1) => acrossX
    ? b(m).box(x0 + u0, x0 + u1, y0 + a, y0 + c, neg ? z1 - v1 : z0 + v0, neg ? z1 - v0 : z0 + v1, faces, s)
    : b(m).box(neg ? x1 - v1 : x0 + v0, neg ? x1 - v0 : x0 + v1, y0 + a, y0 + c, z0 + u0, z0 + u1, faces, s);
  if (MAPFURN && MAPFURN[w.sub]) {   // W(u, v, y): a point u across the front, v from the back, y up, in world space; Q(m, a, b, c, d, uv4): one quad
    const W = (u, v, y) => acrossX ? [x0 + u, y0 + y, neg ? z1 - v : z0 + v] : [neg ? x1 - v : x0 + v, y0 + y, z0 + u];
    const fn = [acrossX ? 0 : (neg ? -1 : 1), 0, acrossX ? (neg ? -1 : 1) : 0];
    return MAPFURN[w.sub]({ P, b, W, len, dep, h, w, fn, face, ALL });
  }
  switch (w.sub) {
    case 'sofa': { const n = Math.max(1, Math.round((len - 0.4) / 0.8)), cw = (len - 0.4) / n;
      P('fabric', 0, len, 0, dep, 0.08, 0.4); P('fabric', 0, len, 0, 0.2, 0.4, h); P('fabric', 0, 0.2, 0.2, dep, 0.4, 0.62); P('fabric', len - 0.2, len, 0.2, dep, 0.4, 0.62);
      for (let i = 0; i < n; i++) { P('linen', 0.2 + i * cw + 0.015, 0.2 + (i + 1) * cw - 0.015, 0.22, dep - 0.02, 0.4, 0.52); P('linen', 0.2 + i * cw + 0.03, 0.2 + (i + 1) * cw - 0.03, 0.2, 0.34, 0.52, h - 0.04); }
      P('fascia', 0.05, 0.11, 0.05, 0.11, 0, 0.08); P('fascia', len - 0.11, len - 0.05, 0.05, 0.11, 0, 0.08); P('fascia', 0.05, 0.11, dep - 0.11, dep - 0.05, 0, 0.08); P('fascia', len - 0.11, len - 0.05, dep - 0.11, dep - 0.05, 0, 0.08); break; }
    case 'bed':   // headboard against the back, foot toward the front
      P('walnut', 0, len, 0, dep, 0.06, 0.28); P('walnut', 0, len, 0, 0.08, 0, h + 0.5); P('linen', 0.04, len - 0.04, 0.1, dep - 0.03, 0.28, h - 0.05);
      P('fabric', 0.02, len - 0.02, dep * 0.42, dep - 0.02, 0.3, h); P('lacquer', 0.12, len / 2 - 0.06, 0.14, 0.5, h - 0.05, h + 0.07); P('lacquer', len / 2 + 0.06, len - 0.12, 0.14, 0.5, h - 0.05, h + 0.07); break;
    case 'table': if (h < 0.55) { P('walnut', 0, len, 0, dep, h - 0.05, h); P('top', 0.12, len - 0.12, 0.12, dep - 0.12, 0, h - 0.05); }
      else { P('walnut', 0, len, 0, dep, h - 0.05, h); for (const [u, v] of [[0.06, 0.06], [len - 0.12, 0.06], [0.06, dep - 0.12], [len - 0.12, dep - 0.12]]) P('fascia', u, u + 0.06, v, v + 0.06, 0, h - 0.05); } break;
    case 'shelf': { P('walnut', 0, len, 0, 0.03, 0, h); P('walnut', 0, 0.03, 0, dep, 0, h); P('walnut', len - 0.03, len, 0, dep, 0, h);
      for (let y = 0.02; y < h; y += 0.38) { P('walnut', 0.03, len - 0.03, 0.03, dep, y, y + 0.03); if (y + 0.38 > h) break; let u = 0.06; while (u < len - 0.4) { const bw = 0.25 + rnd() * 0.5, bh = 0.2 + rnd() * 0.1; if (rnd() < 0.75) P(rnd() < 0.6 ? 'book' : rnd() < 0.5 ? 'lacquer' : 'top', u, Math.min(len - 0.06, u + bw), 0.08, dep - 0.06, y + 0.03, y + 0.03 + bh, ALL, 3); u += bw + 0.05 + rnd() * 0.3; } }
      P('walnut', 0, len, 0, dep, h - 0.03, h); break; }
    case 'cabinet': P('lacquer', 0, len, 0, dep, 0.1, h - 0.03); P('walnut', -0.0, len, 0, dep, h - 0.03, h); for (const u of [0.05, len - 0.11]) { P('fascia', u, u + 0.06, 0.05, 0.11, 0, 0.1); P('fascia', u, u + 0.06, dep - 0.11, dep - 0.05, 0, 0.1); } break;
    case 'counter': P('fascia', 0.03, len - 0.03, 0.03, dep - 0.03, 0, 0.1); P('lacquer', 0, len, 0, dep, 0.1, h - 0.04); P('top', 0, len, 0, dep, h - 0.04, h); break;
    case 'car': break;   // drawn by the loaded car model (car.js)
    case 'car-box': P('car', 0, len, 0, dep, 0.28, 0.9); P('dark', len * 0.2, len * 0.82, 0.12, dep - 0.12, 0.9, h - 0.04); P('car', len * 0.2, len * 0.82, 0.1, dep - 0.1, h - 0.04, h);
      for (const u of [len * 0.12, len * 0.74]) { P('dark', u, u + 0.68, 0, 0.24, 0, 0.66); P('dark', u, u + 0.68, dep - 0.24, dep, 0, 0.66); } P('glow', len - 0.02, len + 0.008, 0.2, 0.5, 0.6, 0.72); P('glow', len - 0.02, len + 0.008, dep - 0.5, dep - 0.2, 0.6, 0.72); break;
    case 'pool': P('pooltile', 0, len, 0, dep, 0, h, 'xXzZ'); P('pooltile', 0, len, 0, 0.18, h - 0.001, h, 'Y'); P('pooltile', 0, len, dep - 0.18, dep, h - 0.001, h, 'Y'); P('pooltile', 0, 0.18, 0.18, dep - 0.18, h - 0.001, h, 'Y'); P('pooltile', len - 0.18, len, 0.18, dep - 0.18, h - 0.001, h, 'Y');
      P('water', 0.18, len - 0.18, 0.18, dep - 0.18, h - 0.05, h - 0.03, 'Y', 0.2); break;
    case 'hedge': P('hedge', 0, len, 0, dep, 0, h); break;
    case 'crate': P('wood', 0, len, 0, dep, 0, h, ALL, 1); P('fascia', -0.01, len + 0.01, dep * 0.3, dep * 0.34, 0, h + 0.005, 'xXYzZ'); P('fascia', -0.01, len + 0.01, dep * 0.66, dep * 0.7, 0, h + 0.005, 'xXYzZ'); break;
    case 'console': P('fascia', 0, len, 0, dep, 0, h - 0.25); P('top', 0, len, 0.05, dep, h - 0.25, h, ALL, 1); P('glow', len * 0.08, len * 0.92, dep - 0.02, dep + 0.008, h - 0.6, h - 0.32, 'xXzZ'); break;   // the screen stands 8 mm proud of the face (flush, the two flickered)
    case 'binnacle': P('fascia', len * 0.3, len * 0.7, dep * 0.3, dep * 0.7, 0, h - 0.2); P('steel', 0, len, 0, dep, h - 0.2, h); break;
    case 'seats': { const n = Math.max(1, Math.round(len / 0.62)), cw = len / n;   // gate seating: a beam on legs with moulded seats
      P('fascia', 0, len, dep * 0.3, dep * 0.45, 0.32, 0.38); for (const u of [0.15, len - 0.25]) P('fascia', u, u + 0.08, dep * 0.25, dep * 0.5, 0, 0.32);
      for (let i = 0; i < n; i++) { P('seatM', i * cw + 0.03, (i + 1) * cw - 0.03, 0.05, dep, 0.38, 0.46); P('seatM', i * cw + 0.03, (i + 1) * cw - 0.03, 0, 0.08, 0.46, h); } break; }
    case 'aseat': { const half = len / 2;   // a pair of aircraft seats: cushion, tall back with a headrest cover, arm rests
      for (const u of [0, half]) { P('fabric', u + 0.03, u + half - 0.03, 0.12, dep, 0.18, 0.46); P('fabric', u + 0.03, u + half - 0.03, 0, 0.14, 0.18, h); P('linen', u + 0.08, u + half - 0.08, -0.004, 0.06, h - 0.25, h - 0.02, 'zY'); }
      P('fascia', 0, 0.04, 0.12, dep, 0.46, 0.62); P('fascia', len - 0.04, len, 0.12, dep, 0.46, 0.62); P('fascia', 0.1, len - 0.1, 0.2, dep - 0.1, 0, 0.18); break; }
    case 'xray': if (h < 1.05) { P('lacquer', 0, len, 0, dep, 0.55, h); P('dark', 0.02, len - 0.02, 0.4, dep - 0.4, h, h + 0.006, 'Y'); } /* a bare belt: its rubber 6 mm proud of the casing (flush, they flickered) */ else { P('lacquer', 0, len, 0, dep, 0.55, 1.0); P('dark', 0.02, len - 0.02, 0.4, dep - 0.4, 0.55, h); P('lacquer', 0, len, dep * 0.35, dep * 0.65, 1.0, h); } P('top', 0, len, 0, dep, 0.5, 0.55); P('fascia', 0.05, len - 0.05, 0.05, dep - 0.05, 0, 0.5, 'xXzZ'); break;
    case 'column': P('lacquer', 0, len, 0, dep, 0, h, 'xXzZ'); P('fascia', -0.02, len + 0.02, -0.02, dep + 0.02, 0, 0.12, 'xXzZ'); break;
    case 'booth': P('lacquer', 0, len, 0, dep, 0, h); break;
    case 'guard': P('lacquer', 0, len, 0, dep, 0, h - 0.1); P('fascia', -0.1, len + 0.1, -0.1, dep + 0.1, h - 0.1, h); P('glass', 0.05, len - 0.05, -0.002, dep + 0.002, 1.0, 2.1, 'xXzZ'); break;
    case 'baffle': P('steelplate', 0, len, 0, dep, 0, h); break;
    case 'berm': P('rubber', 0, len, 0, dep, 0, h, ALL, 0.5); for (let u = 0.5; u < len; u += 1) P('steelplate', u, u + 0.05, dep, dep + 0.01, 0, h, 'Z'); break;
    case 'racecar': break;   // drawn as a car model by the map's scenery
    case 'tyres': { const n = Math.max(1, Math.round(h / 0.34)); for (let k = 0; k < n; k++) { P('tyreM', 0.04, len - 0.04, 0.04, dep - 0.04, k * h / n, (k + 1) * h / n - 0.03); P('dark', 0.2, len - 0.2, 0.2, dep - 0.2, (k + 1) * h / n - 0.03, (k + 1) * h / n - 0.025, 'Y');   /* 5 mm proud of the tyre top: 1 mm z-fought */ } break; }
    case 'pot': P('top', 0.02, len - 0.02, 0.02, dep - 0.02, 0, h - 0.04, 'xXzZ'); P('top', 0, len, 0, dep, h - 0.08, h, 'xXzZyY'); P('walnut', 0.03, len - 0.03, 0.03, dep - 0.03, h - 0.03, h - 0.02, 'Y'); break;
    default: P('stone', 0, len, 0, dep, 0, h);
  }
}

// A far mountain: a polar grid over a disk, base centred at -h/2 like the cone it replaces. Several peaks along a ridge line,
// gullies running down the sides, and the light baked into vertex colours (the hills use an unlit material).
function mountainGeo(r, h, seed) {
  const R = 14, S = 56, pos = [], uv = [], idx = [], f = (a, b) => Math.sin(a * 1.7 + seed * 3.1) * Math.sin(b * 2.3 + seed * 1.3);
  const peaks = [0, 1, 2].map(i => ({ a: seed * 5 + i * 2.2, d: 0.15 + 0.3 * Math.abs(Math.sin(seed * 7 + i)), k: 0.55 + 0.45 * Math.abs(Math.cos(seed * 4 + i * 1.7)) }));
  const height = (a, t) => {
    const x = Math.cos(a) * t, z = Math.sin(a) * t; let y = 0;
    for (const p of peaks) { const dx = x - Math.cos(p.a) * p.d, dz = z - Math.sin(p.a) * p.d, q = Math.sqrt(dx * dx + dz * dz); y = Math.max(y, p.k * Math.pow(Math.max(0, 1 - q), 1.6)); }
    const gully = 0.1 * Math.sin(a * 9 + seed * 11 + t * 4) + 0.05 * Math.sin(a * 23 + seed * 2) + 0.06 * f(a * 3, t * 7);
    return Math.max(0, y * (1 + gully) * (1 - t * t * t));
  };
  const Y = []; let top = 0;
  for (let i = 0; i <= R; i++) for (let j = 0; j <= S; j++) { const y = height(j / S * Math.PI * 2, i / R); Y.push(y); top = Math.max(top, y); }
  // the highest peak reaches the cone's full height, so each map keeps the skyline it was laid out with
  for (let i = 0, n = 0; i <= R; i++) { const t = i / R;
    for (let j = 0; j <= S; j++) { const a = j / S * Math.PI * 2, rr = r * t; pos.push(Math.cos(a) * rr, -h / 2 + h * Y[n++] / (top || 1), Math.sin(a) * rr); uv.push(j / S * 10, t * 5); } }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const p = i * (S + 1) + j, q = p + S + 1; idx.push(p, q + 1, q, p, p + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, P = g.attributes.position, col = [], L = new THREE.Vector3(-0.45, 0.55, 0.7).normalize();
  for (let v = 0; v < P.count; v++) { const d = Math.max(0, N.getX(v) * L.x + N.getY(v) * L.y + N.getZ(v) * L.z), up = (P.getY(v) + h / 2) / h, k = (0.62 + 0.6 * d) * (0.9 + 0.3 * up); col.push(k, k, k * 0.97); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); return g;
}
// rock and scrub: light and dark speckle with streaks running downhill, tiled over the mountains
let HILLT = null;
function hillTex() {
  if (HILLT) return HILLT; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#efefef'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { const v = 185 + Math.floor(rnd() * 70); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 3, 1 + rnd() * 3); }
  for (let i = 0; i < 60; i++) { const v = 150 + Math.floor(rnd() * 60); x.strokeStyle = `rgba(${v},${v},${v},0.5)`; x.lineWidth = 1 + rnd() * 2; const px = rnd() * 128, py = rnd() * 128; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 8, py + 10 + rnd() * 26); x.stroke(); }
  HILLT = new THREE.CanvasTexture(c); HILLT.wrapS = HILLT.wrapT = THREE.RepeatWrapping; HILLT.colorSpace = THREE.SRGBColorSpace; HILLT.anisotropy = 4; return HILLT;
}

// Frees what a map leaves behind on the GPU once it has left the scene: geometries, and the textures nothing still in the scene
// uses. (Only geometry used to be freed: each map visited kept its textures, until the headset ran out of graphics
// memory and new ones came out white.) Anything shared that is drawn again later is simply sent to the GPU again.
export function freeUnused(objs, scene) {
  // (materials themselves are left alone: a shader still compiling for the old map would trip over a freed one, and they are small)
  const liveT = new Set(), texOf = m => { const o = []; for (const k in m) { const t = m[k]; if (t && t.isTexture) o.push(t); } return o; };
  scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const t of texOf(m)) liveT.add(t); });
  for (const r of objs) if (r) r.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) for (const t of texOf(m)) if (!liveT.has(t)) t.dispose();
  });
}
export function buildWorld(scene, id = 'mansion', tod = 'dusk') {
  initMats();
  const level = buildLevel(id), map = level.map, H = map.H, YARD = map.YARD, G = MAPGFX[level.id] || (map.custom ? (map.gfx = map.gfx || customGfx(map)) : MAPGFX.mansion); if (G.setTod) G.setTod(tod); const env = G.env, root = new THREE.Group(), B = {}; root.name = 'world'; scene.add(root);
  CEIL.value = level.id === 'terminal' ? 0 : level.id === 'club' || level.id === 'casino' ? 0.5 : 0.95;
  if (G.mats) G.mats(MATS); MAPFURN = G.furn || null;
  const b = k => B[k] || (B[k] = new Builder(G.zone || null)), cx = (YARD.x0 + YARD.x1) / 2, cz = (YARD.z0 + YARD.z1) / 2;
  // sky dome (gradient), stars, moon, far silhouettes
  const sc = document.createElement('canvas'); sc.width = 4; sc.height = 256; const sg = sc.getContext('2d'), gr = sg.createLinearGradient(0, 0, 0, 256);
  for (const [t, c] of env.sky) gr.addColorStop(t, c); sg.fillStyle = gr; sg.fillRect(0, 0, 4, 256);
  const skyT = new THREE.CanvasTexture(sc); skyT.colorSpace = THREE.SRGBColorSpace; const R = env.skyR || 190;
  // (q278: finer, so a sunset's bands curve instead of showing the dome's facets)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 24),
     new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide, fog: false, depthWrite: false })); sky.position.set(cx, 0, cz); sky.renderOrder = -1; root.add(sky);
  const sp = []; for (let i = 0; i < 900; i++) { const u = rnd() * 6.283, v = 0.04 + rnd() * 0.96, r = Math.sqrt(1 - v * v) * (R - 8); sp.push(cx + Math.cos(u) * r, v * (R - 8), cz + Math.sin(u) * r); }
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sgeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.45, depthWrite: false })); stars.frustumCulled = false; root.add(stars);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(6 * R / 190, 24), new THREE.MeshBasicMaterial({ color: 0xe9edff, fog: false, transparent: true, depthWrite: false })); moon.position.set(cx + env.moon[0] * R / 190, env.moon[1] * R / 190, cz + env.moon[2] * R / 190); moon.lookAt(cx, 0, cz); root.add(moon);
  const hillM = new THREE.MeshBasicMaterial({ color: env.hillColor || 0x1b1d22, fog: false }), hills = new THREE.Group(); root.add(hills);
  const UVQ = [[0, 0], [1, 0], [1, 1], [0, 1]], ao = (k, a, c, d, e, n) => b(k).quad(a, c, d, e, n, 1, UVQ);
  const ctx = { b, ao, root, hills, hillM, level, map, H, YARD, MATS, THREE, ALL, cx, cz, rnd, sky };
  G.scenery(ctx);
  // q327: the rooms' dressing (maps/dress.js); a map without any is drawn as before
  try { dressStart(level.id, level, map, G); } catch (e) { console.error('dressing', e); }
  // the maps place plain cones as far hills: each becomes a ridged mountain with its own shape, shaded and textured
  hillM.map = hillTex(); hillM.vertexColors = true; hillM.needsUpdate = true;
  // drawn after the moon and stars (which write no depth), so a peak beyond the sky's radius still hides them
  hillM.transparent = true; hillM.depthWrite = true; hillM.side = THREE.DoubleSide; moon.renderOrder = stars.renderOrder = -1;
  hills.traverse(o => { if (o.isMesh && o.material === hillM && o.geometry.type === 'ConeGeometry') { const p = o.geometry.parameters; o.geometry.dispose(); o.geometry = mountainGeo(p.radius, p.height, o.position.x * 0.013 + o.position.z * 0.007); } });
  // floors, ceilings with recessed downlights
  // stairwells: every floor a flight passes through is open over it, except the landing strip at the top of the flight
  const holes = {}; for (const [lv, r] of map.holes || []) (holes[lv] = holes[lv] || []).push(r);   // a map's own shafts (open from floor to ceiling)
  for (const st of map.stairs || []) for (let k = 1; k <= st.n; k++) (holes[Math.round(st.yb / H) + k] = holes[Math.round(st.yb / H) + k] || []).push(st.axis === 'x' ? [st.x0 + (st.x1 - st.x0) * 0.15, st.z0, st.x1, st.z1] : [st.x0, st.z0 + (st.z1 - st.z0) * 0.15, st.x1, st.z1]);
  const cut = (r, hs) => { let out = [r]; for (const [hx0, hz0, hx1, hz1] of hs || []) { const nx = []; for (const [a, c, e, g] of out) { if (hx1 <= a || hx0 >= e || hz1 <= c || hz0 >= g) { nx.push([a, c, e, g]); continue; }
      if (c < hz0) nx.push([a, c, e, hz0]); if (g > hz1) nx.push([a, hz1, e, g]); const zc = Math.max(c, hz0), zg = Math.min(g, hz1); if (a < hx0) nx.push([a, zc, hx0, zg]); if (e > hx1) nx.push([hx1, zc, e, zg]); } out = nx; } return out; };
  for (const [lv, hs] of Object.entries(holes)) for (const [hx0, hz0, hx1, hz1] of hs) { const y = lv * H, m = G.slabEdge || 'fascia', d = Math.max(G.slabEdge ? 0.32 : 0.22, (G.slab || 0.3) + 0.02); b(m).box(hx0, hx1, y - d, y, hz1 - 0.002, hz1 + 0.04, 'z', 1); b(m).box(hx0 - 0.04, hx0 + 0.002, y - d, y, hz0, hz1, 'X', 1); b(m).box(hx1 - 0.002, hx1 + 0.04, y - d, y, hz0, hz1, 'x', 1); b(m).box(hx0, hx1, y - d, y, hz0 - 0.04, hz0 + 0.002, 'Z', 1); }   // slab edges round the opening, each facing into it (a map's own material for them: G.slabEdge)
  // a 'void' room is the upper half of a double-height space: no floor of its own, and the room under it has no ceiling
  const voidOver = (f, x, z) => map.rooms.some(r => r[0] === f + 1 && r[6] === 'void' && x > r[2] && x < r[4] && z > r[3] && z < r[5]);
  const ceils = {};
  for (const [f, , x0, z0, x1, z1, mat] of map.rooms) {
    const y = f * H + 0.004, open = voidOver(f, (x0 + x1) / 2, (z0 + z1) / 2), vd = mat === 'void';
    if (!vd) for (const [a, c, e, g] of cut([x0, z0, x1, z1], holes[f])) b(MATS[mat] ? mat : 'tile').quad([a, y, c], [e, y, c], [e, y, g], [a, y, g], [0, 1, 0], 0.5);
    if (open) continue;
    // the ceiling 30 cm under the floor above: feet of people up there (a kneel, a stride, a foot on a step) stayed in sight through 16 cm
    const cy = f * H + H - (G.slab || 0.3); for (const [a, c, e, g] of cut([x0, z0, x1, z1], holes[f + 1])) { b('ceiling').quad([a, cy, c], [e, cy, c], [e, cy, g], [a, cy, g], [0, -1, 0], 0.5); (ceils[f] = ceils[f] || []).push([a, c, e, g]); }
    const inHole = (hs, x, z, m) => (hs || []).some(([a, c, e, g]) => x > a - m && x < e + m && z > c - m && z < g + m);
    for (let x = x0 + 1.5; x < x1 - 0.7; x += 3) for (let z = z0 + 1.5; z < z1 - 0.7; z += 3) { if (inHole(holes[f + 1], x, z, 0.2) || inHole(holes[f], x, z, 0.5) || (G.noFit && G.noFit(f, x, z))) continue; b('glow').disc(x, cy - 0.004, z, 0.08); b(G.trim || 'steel').disc(x, cy - 0.002, z, 0.1, 16, -1, 0.08);
      if (!vd) { const a = Math.max(x - 1.5, x0 + 0.12), e = Math.min(x + 1.5, x1 - 0.12), c = Math.max(z - 1.5, z0 + 0.12), g = Math.min(z + 1.5, z1 - 0.12), u = t => (t - x + 1.5) / 3, v = t => (t - z + 1.5) / 3;   // kept inside the room: through the walls it crossed the window sills and flickered
        b('lightpool').quad([a, y + 0.03, c], [e, y + 0.03, c], [e, y + 0.03, g], [a, y + 0.03, g], [0, 1, 0], 1, [[u(a), v(c)], [u(e), v(c)], [u(e), v(g)], [u(a), v(g)]]); } }   // pool of light on the floor under each fitting
  }
  // shadow slabs: the ceiling is a single face and the floor or roof above meets the walls edge to edge, so the sun's shadow map
  // (a few cm a texel, offset by its bias) let a saw-tooth strip of sunlight through at the top of walls on the sunny side. Each
  // ceiling gets a closed, invisible box from just under it to just over the floor above, reaching over the walls around it.
  for (const [fs, rs] of Object.entries(ceils)) { const f = +fs, y0 = f * H + H - (G.slab || 0.3) - 0.01, y1 = f * H + H + 0.02, o = 0.1; for (const [a, c, e, g] of rs) b('shadowcaster').box(a - o, e + o, y0, y1, c - o, g + o, ALL, 1); }
  // the slab's edge: wherever a ceiling ends with no ceiling beside it (over a double-height space, a porch, open air) the 30 cm
  // between it and the floor above was open, and the floor above showed through it. Each such run of edge gets a band from the
  // ceiling up to the floor, seen from both sides; inside a wall it is hidden. Stair openings keep their own bands (above).
  {
    const sl = G.slab || 0.3, m = G.slabEdge || 'fascia', S = 0.25, o = 0.06, t = 0.03;
    for (const [fs, rs] of Object.entries(ceils)) {
      const f = +fs, y0 = f * H + H - sl - 0.02, y1 = f * H + H, hs = holes[f + 1] || [];
      const inR = (x, z) => rs.some(([a, c, e, g]) => x > a - 0.01 && x < e + 0.01 && z > c - 0.01 && z < g + 0.01) || hs.some(([a, c, e, g]) => x > a - 0.01 && x < e + 0.01 && z > c - 0.01 && z < g + 0.01);
      for (const [a, c, e, g] of rs) for (const [hz, u0, u1, v, d] of [[true, a, e, c, -1], [true, a, e, g, 1], [false, c, g, a, -1], [false, c, g, e, 1]]) {
        let run = null; const n = Math.max(1, Math.round((u1 - u0) / S));
        for (let i = 0; i <= n; i++) {
          const u = i < n ? u0 + (u1 - u0) * (i + 0.5) / n : null, open = u != null && !(hz ? inR(u, v + d * o) : inR(v + d * o, u));
          if (open && run == null) run = u0 + (u1 - u0) * i / n;
          if (!open && run != null) { const ue = u0 + (u1 - u0) * i / n; if (hz) b(m).box(run, ue, y0, y1, v - t, v + t, 'zZY', 1); else b(m).box(v - t, v + t, y0, y1, run, ue, 'xXY', 1); run = null; }
        }
      }
    }
  }
  // walls: plaster inside, the map's cladding outside, glass with dark mullions
  for (const w of level.boxes) {
    if ((w.kind === 'wall' || w.kind === 'lintel') && G.skipWall && G.skipWall(w)) continue;
    // a pane of the map's own model (drawn by it): only its collision is the game's
    if (w.kind === 'glass' && w.model) continue;   // a map whose own model has the walls round a door (the villa's house)
    if (w.kind === 'wall' || w.kind === 'lintel') {
      const wall = w.kind === 'wall', hz = wall ? w.horiz : (w.z1 - w.z0 < 0.3 && w.x1 - w.x0 > 0.3), out = w.out || '';
      // Only faces that can be seen are drawn: an end buried in a crossing wall has no end face, so no two surfaces share a plane (that was the flicker).
      const faces = hz ? 'zZ' + (wall && w.capA ? 'x' : '') + (wall && w.capB ? 'X' : '') : 'xX' + (wall && w.capA ? 'z' : '') + (wall && w.capB ? 'Z' : '');
      // a map can give each face its own finish by what room it faces (G.innerAt), split where the rooms on that side change:
      // a wall between a back corridor and the casino floor was one finish on both sides
      const fs = faces.replace(out, '') + (wall ? (w.y0 > 0.05 ? 'y' : '') : 'y');   // an upper storey's wall shows its underside: over a wide opening below, you looked up into it and out (the casino lobby)
      if (G.innerAt && wall) {
        const cuts = (lo, hi) => [lo, ...[...new Set(map.rooms.filter(r => r[0] === w.f).flatMap(r => hz ? [r[2], r[4]] : [r[3], r[5]]))].filter(v => v > lo + 0.05 && v < hi - 0.05).sort((a, c) => a - c), hi];
        for (const f of fs) {
          if ('xX'.includes(f) === !hz || f === 'y') {   // a long face: split along the wall
            const lo = hz ? w.x0 : w.z0, hi = hz ? w.x1 : w.z1, C = cuts(lo, hi), d = 'xz'.includes(f) ? -0.15 : 0.15;
            for (let i = 0; i < C.length - 1; i++) { const m = (C[i] + C[i + 1]) / 2, mat = hz ? G.innerAt(w.f, m, (d < 0 ? w.z0 : w.z1) + d) : G.innerAt(w.f, (d < 0 ? w.x0 : w.x1) + d, m);
              if (hz) b(mat).box(C[i], C[i + 1], w.y0, w.y1, w.z0, w.z1, f); else b(mat).box(w.x0, w.x1, w.y0, w.y1, C[i], C[i + 1], f); }
          } else b(G.inner(w)).box(w.x0, w.x1, w.y0, w.y1, w.z0, w.z1, f);   // an end face
        }
      } else b(G.inner ? G.inner(w) : 'plaster').box(w.x0, w.x1, w.y0, w.y1, w.z0, w.z1, fs);
      if (out) b(G.outer(w)).box(w.x0, w.x1, w.y0, w.y1, w.z0, w.z1, out, 1);
      if (wall) for (const f of (hz ? 'zZ' : 'xX')) {   // contact shading along the foot and head of every inside wall face, and on the floor beside it
        if (f === out) continue; const s = f === 'z' || f === 'x' ? -1 : 1, e = 0.006, y0 = w.y0, y1 = w.y1 - (G.aoDrop || 0);
        if (hz) { const zf = (s < 0 ? w.z0 : w.z1) + s * e; ao('ao', [w.x0, y0, zf], [w.x1, y0, zf], [w.x1, y0 + 0.55, zf], [w.x0, y0 + 0.55, zf], [0, 0, s]); ao('ao', [w.x0, y1, zf], [w.x1, y1, zf], [w.x1, y1 - 0.4, zf], [w.x0, y1 - 0.4, zf], [0, 0, s]); ao('ao', [w.x0, y0 + 0.012, zf], [w.x1, y0 + 0.012, zf], [w.x1, y0 + 0.012, zf + s * 0.5], [w.x0, y0 + 0.012, zf + s * 0.5], [0, 1, 0]); }
        else { const xf = (s < 0 ? w.x0 : w.x1) + s * e; ao('ao', [xf, y0, w.z0], [xf, y0, w.z1], [xf, y0 + 0.55, w.z1], [xf, y0 + 0.55, w.z0], [s, 0, 0]); ao('ao', [xf, y1, w.z0], [xf, y1, w.z1], [xf, y1 - 0.4, w.z1], [xf, y1 - 0.4, w.z0], [s, 0, 0]); ao('ao', [xf, y0 + 0.012, w.z0], [xf, y0 + 0.012, w.z1], [xf + s * 0.5, y0 + 0.012, w.z1], [xf + s * 0.5, y0 + 0.012, w.z0], [0, 1, 0]); }
      }
    } else if (w.kind === 'glass') {
      const hz = w.horiz, a = hz ? w.x0 : w.z0, e = hz ? w.x1 : w.z1, c = hz ? (w.z0 + w.z1) / 2 : (w.x0 + w.x1) / 2, n = Math.max(1, Math.round((e - a) / 1.5));
      const bx = (m, u0, u1, y0, y1, t) => hz ? b(m).box(u0, u1, y0, y1, c - t, c + t, ALL, 1) : b(m).box(c - t, c + t, y0, y1, u0, u1, ALL, 1);
      // glass that runs up to a floor: its head band covers the slab (the 30 cm between the ceilings and the floor over them),
      // which showed through the glass as a slit of sky or of the floor above
      const toFloor = Math.abs(w.y1 / H - Math.round(w.y1 / H)) < 0.02 && w.y1 > 0.5, hd = toFloor ? Math.max(0.12, (G.slab || 0.3) + 0.02) : 0.12;
      if (hz) b('glass').quad([a, w.y0 + 0.1, c], [e, w.y0 + 0.1, c], [e, w.y1 - hd, c], [a, w.y1 - hd, c], [0, 0, 1]); else b('glass').quad([c, w.y0 + 0.1, a], [c, w.y0 + 0.1, e], [c, w.y1 - hd, e], [c, w.y1 - hd, a], [1, 0, 0]);
      // (w.bare: a pane set in a model's own frame, no frame of the game's round it)
      if (!w.bare) { bx('fascia', a, e, w.y0, w.y0 + 0.1, 0.05); bx('fascia', a, e, w.y1 - hd, w.y1, 0.05);
        for (let i = 0; i <= n; i++) { const u = a + (e - a) * i / n; bx('fascia', u - 0.035, u + 0.035, w.y0 + 0.1, w.y1 - hd, 0.05); } }
    } else if (w.kind === 'furn') { if (!dressFurn(w)) furnish(b, w); if (!['pool', 'hedge', 'wall', 'dancer'].includes(w.sub)) {   // (a dancer's own blob shadow is drawn with the crowd; a square here floated under each one)
      const e = 0.28, y = w.y0 + 0.016; ao('aoBlob', [w.x0 - e, y, w.z0 - e], [w.x1 + e, y, w.z0 - e], [w.x1 + e, y, w.z1 + e], [w.x0 - e, y, w.z1 + e], [0, 1, 0]); } }
  }
  // stairs: floating treads, one flight stacked over the next (full width: a 10 cm slot each side showed the floor below)
  for (const st of map.stairs || []) {   // axis 'x': the flight runs along x instead (still climbing toward the low end)
    const X = st.axis === 'x', a0 = X ? st.x0 : st.z0, a1 = X ? st.x1 : st.z1, c0 = (X ? st.z0 : st.x0) + 0.02, c1 = (X ? st.z1 : st.x1) - 0.02;
    const run = (a1 - a0) * 0.85, N = 16, m = G.tread || 'walnut', bx = (u0, u1, y0, y1, faces) => X ? b(m).box(u0, u1, y0, y1, c0, c1, faces, 1) : b(m).box(c0, c1, y0, y1, u0, u1, faces, 1);
    for (let k = 0; k < st.n; k++) { const off = st.yb + k * H;
      for (let i = 0; i < N; i++) { const top = (i + 0.6) * H / N + off; bx(a1 - (i + 1) * run / N, a1 - i * run / N, top - 0.06, top, ALL); }
      bx(a0, a1 - run, H - 0.2 + off, H + off, X ? 'YXy' : 'YZy');
    }
  }

  // guard rails round the stair wells (maps that ask): a glass panel under a steel handrail, posts every metre or so, on the
  // well's two long sides and across its far end; the end you step onto the flight from stays open
  if (G.wellRails) for (const st of map.stairs || []) for (let k = 1; k <= st.n; k++) {
    const y = (Math.round(st.yb / H) + k) * H, X = st.axis === 'x', t = 0.04;
    const h0 = X ? st.x0 + (st.x1 - st.x0) * 0.15 : st.z0 + (st.z1 - st.z0) * 0.15, h1 = X ? st.x1 : st.z1, c0 = X ? st.z0 : st.x0, c1 = X ? st.z1 : st.x1;
    // a run of rail from u0 to u1 along one axis, at w across it ('a': along the flight, 'c': across its end)
    const run = (along, w, u0, u1) => {
      const P = (ua, ub, ya, yb, ta, tb) => along === !X ? b('steel').box(w - ta, w + tb, ya, yb, ua, ub, ALL, 1) : b('steel').box(ua, ub, ya, yb, w - ta, w + tb, ALL, 1);
      P(u0 - t, u1 + t, y + 1.0, y + 1.06, t, t);
      const n = Math.max(1, Math.round((u1 - u0) / 1.2)); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; P(u - 0.025, u + 0.025, y, y + 1.0, 0.025, 0.025); }
      if (along === !X) b('glass').quad([w, y + 0.08, u0], [w, y + 0.08, u1], [w, y + 0.97, u1], [w, y + 0.97, u0], [1, 0, 0]);
      else b('glass').quad([u0, y + 0.08, w], [u1, y + 0.08, w], [u1, y + 0.97, w], [u0, y + 0.97, w], [0, 0, 1]);
    };
    run(true, c0 - t, h0, h1); run(true, c1 + t, h0, h1); run(false, h1 + t, c0 - t, c1 + t);
  }

  try { dressEnd(root); } catch (e) { console.error('dressing', e); }
  const NOSHADE = { shadowcaster: 1, glass: 1, water: 1, glow: 1, ao: 1, aoBlob: 1, lightpool: 1, ocean: 1, ...(G.noshade || {}) };
  const zones = {}, before = new Set(root.children);
  const finish = (m, k) => { if (k === 'glass' || k === 'water') m.renderOrder = 5; if (k === 'ao' || k === 'aoBlob' || k === 'lightpool') m.renderOrder = 2; else if (k === 'shadowcaster') m.castShadow = true; else if (!NOSHADE[k]) { m.castShadow = !(G.noCast || ['gravel']).includes(k); m.receiveShadow = true; } root.add(m); return m; };
  for (const k in B) { finish(B[k].mesh(MATS[k]), k); for (const z in B[k].sub || {}) (zones[z] = zones[z] || []).push(finish(B[k].sub[z].mesh(MATS[k]), k)); }
  if (G.zone) {   // pieces the map's scenery added on its own (signs, instanced chandeliers, screens) join the zone their middle is in
    const bb = new THREE.Box3(), c = new THREE.Vector3();
    for (const o of before) { if (!o.isMesh && !o.isInstancedMesh && !o.isGroup) continue; if (o === sky || o === hills) continue; bb.setFromObject(o); if (bb.isEmpty()) continue; bb.getCenter(c); const z = /^dress/.test(o.name) ? G.zone(c.x, c.y, c.z) : G.zone(c.x, c.y, c.z, bb); if (z) (zones[z] = zones[z] || []).push(o); }
    root.userData.zones = zones;
  }

  // doors: flush slabs with steel levers; a concealed door is clad like the wall around it; a container has two steel leaves and a padlock
  const doors = level.doors.map(d => {
    const len = d.horiz ? d.x1 - d.x0 : d.z1 - d.z0, h = d.h || map.DOOR_H, g = new THREE.Group(), base = d.horiz ? 0 : -Math.PI / 2, swing = d.swing || 1; g.position.set(d.x0, d.y, d.z0);
    const hm = MATS.steel.clone(); hm.userData = { ...hm.userData, packAs: 'lever' };   // (q312: drawn together while not lit up: drawpack.js)
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.17), hm);
    let g2 = null, lock = null;
    if (d.pad !== undefined) {   // container: two leaves hinged at the corners, locking bars, a padlock on the middle bar
      const leafM = MATS[G.contDoor ? G.contDoor(d) : 'steel'], half = len / 2;
      const mk = (grp, sgn) => { const leaf = new THREE.Mesh(new THREE.BoxGeometry(half - 0.01, h - 0.02, 0.05), leafM); leaf.position.set(half / 2, h / 2, 0); grp.add(leaf); for (const u of [0.25, half - 0.25]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, h - 0.1, 0.035), MATS.steel); bar.position.set(u, h / 2, -0.045 * swing * sgn); grp.add(bar); } leaf.castShadow = leaf.receiveShadow = true; };
      mk(g, 1); g2 = new THREE.Group(); g2.position.set(d.x1, d.y, d.z1); mk(g2, -1); g2.rotation.y = base + Math.PI; root.add(g2);
      lock = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.035), new THREE.MeshLambertMaterial({ color: 0xb08a3a })), shackle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 12, Math.PI), MATS.steel);
      shackle.position.y = 0.04; lock.add(body, shackle); lock.position.set((d.x0 + d.x1) / 2 + swing * (d.horiz ? 0 : 0.075), d.y + 1.15, (d.z0 + d.z1) / 2); root.add(lock);
      handle.visible = false; g.add(handle);
    } else if (d.panel) {
      // the Breacher's wall panel: the wall itself (each face finished like the wall it sits in, found from the stretch beside it),
      // cracked on both faces unless it is one of the picks left solid
      const nb = level.boxes.find(w => w.kind === 'wall' && w.f === d.f && !!w.horiz === !!d.horiz && (d.horiz ? Math.abs((w.z0 + w.z1) / 2 - d.z0) < 0.05 && w.x1 > d.x0 - 1.2 && w.x0 < d.x1 + 1.2 : Math.abs((w.x0 + w.x1) / 2 - d.x0) < 0.05 && w.z1 > d.z0 - 1.2 && w.z0 < d.z1 + 1.2));
      const inM = MATS[nb && G.inner ? G.inner(nb) : 'plaster'] || MATS.plaster, out = nb && nb.out || '', outM = out && G.outer ? MATS[G.outer(nb)] || inM : inM;
      // which local face is outside: local +z is world +z (a wall along x) or world -x (along z, the group turned -90 degrees)
      // a map that finishes each face by the room it faces (G.innerAt) gets that on each side
      const side = sg => { const px = d.horiz ? d.cx : d.cx - sg * 0.15, pz = d.horiz ? d.cz + sg * 0.15 : d.cz; return G.innerAt ? MATS[G.innerAt(d.f, px, pz)] || inM : inM; };
      const posOut = d.horiz ? out === 'Z' : out === 'x', mats = [inM, inM, inM, inM, out && posOut ? outM : side(1), out && !posOut ? outM : side(-1)];
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.2), mats); fuseGroups(leaf); leaf.position.set(len / 2, h / 2, 0); g.add(leaf); leaf.castShadow = leaf.receiveShadow = true;
      if (!d.solid) for (const sg of [1, -1]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.96, h * 0.9), crackMat()); c.position.set(len / 2, h * 0.5, sg * 0.103); if (sg < 0) c.rotation.y = Math.PI; c.userData.crack = true; g.add(c); }
      handle.visible = false; g.add(handle);
    } else if (d.roll) {
      // an overhead garage door: hung from its head, it tips up and in under the ceiling (game.js); ribbed in five sections
      g.position.y = d.y + h; const gm = MATS[G.door ? G.door(d) : 'door'] || MATS.door;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(len - 0.03, h - 0.02, 0.05), gm); leaf.position.set(len / 2, -h / 2, 0); g.add(leaf); leaf.castShadow = leaf.receiveShadow = true;
      // (q312: the eight ribs in one piece)
      const ribs = []; for (let i = 1; i < 5; i++) for (const sg of [1, -1]) ribs.push(new THREE.BoxGeometry(len - 0.06, 0.03, 0.012).translate(len / 2, -h * i / 5, sg * 0.03)); g.add(new THREE.Mesh(mergeGeometries(ribs), MATS.fascia || gm));
      handle.position.set(len / 2, -h + 0.25, 0); g.add(handle);
    } else {
      // (G.leafOver: a map whose doors hang in a model's own frames has the leaf reach that far into the frame, so a shut door
      // leaves no seam to see through)
      const ov = G.leafOver && !d.hidden ? G.leafOver : 0;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(len - 0.03 + ov, h - 0.02 + ov / 2, d.hidden ? 0.2 : 0.05), d.hidden ? MATS.stone : MATS[G.door ? G.door(d) : 'door']); leaf.position.set(len / 2, h / 2 + ov / 4, 0); g.add(leaf);
      handle.position.set(len - 0.12, 1.0, 0); handle.visible = !d.hidden; g.add(handle); leaf.castShadow = leaf.receiveShadow = true;
    }
    g.rotation.y = base; root.add(g);
    // tripwire: a thin red line at shin height and a charge on the frame; shown on whichever side the server says it is rigged
    const trap = new THREE.Group(), wire = new THREE.Mesh(new THREE.BoxGeometry(len, 0.004, 0.004), new THREE.MeshBasicMaterial({ color: 0xff3030 })), charge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.06), new THREE.MeshLambertMaterial({ color: 0x4a4f3a })), led = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.01), new THREE.MeshBasicMaterial({ color: 0xff2020 }));
    wire.position.set(len / 2, 0.28, 0); charge.position.set(0.05, 0.3, 0); led.position.set(0.05, 0.35, 0.034); trap.add(wire, charge, led); trap.position.set(d.x0, d.y, d.z0); trap.rotation.y = base; trap.visible = false; root.add(trap);
    return { g, g2, lock, base, swing, handle, hm, cur: 0, hot: false, trap, horiz: d.horiz };
  });
  // light: dusk sky, low warm sun for highlights, a few warm lamps; night = power cut; NVG = green amplification
  scene.background = new THREE.Color(env.fog[0]); scene.fog = new THREE.FogExp2(env.fog[0], env.fogD[0]);
  const hemi = new THREE.HemisphereLight(0xb9c4dc, 0x7a6a58, 1.25), sun = new THREE.DirectionalLight(env.sunCol || 0xffc9a0, 0.75), amp = new THREE.HemisphereLight(0x46ff58, 0x0a3410, 0); root.add(hemi, sun, amp);
  // The low sun (moon at night) casts real shadows. The scene is static, so the shadow map is drawn once (and again when models arrive), not every frame.
  const [tx, tz] = env.sunAt, [dx, dy, dz] = env.sunFrom, S = env.shadow;
  sun.target.position.set(tx, 0, tz); sun.position.set(tx + dx, dy, tz + dz); root.add(sun.target); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 5, far: Math.hypot(dx, dy, dz) + S * 1.5 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.07;
  let lampK = 1;
  // Lamps: every point light in the scene is paid for by every lit pixel, every frame, whether it reaches that pixel or not.
  // So the scene holds at most LAMP_POOL real lights, and each frame they are lent to the lamps that matter most where you
  // stand (strongest light reaching you, by range and brightness); a lamp that loses its light fades out before the light moves.
  // Performance mode (default) lends 4 lights; quality mode gives every lamp its own (store/gfxmode.js decides, game.js calls setLampPool).
  let LAMP_POOL = 4; const lampDefs = env.lamps.map(([x, y, z, i = 10, r = 11]) => ({ p: new THREE.Vector3(x, y, z), i, r, k: 1 }));
  const mkLamp = d => { const l = new THREE.PointLight(0xffd9a8, d.i, d.r, 1.8); l.position.copy(d.p); l.userData.i = d.i; l.userData.d = d; l.userData.f = 1; l.userData.want = d; root.add(l); return l; };
  const lamps = lampDefs.slice(0, LAMP_POOL).map(mkLamp);
  const setLampPool = n => { n = Math.min(lampDefs.length, n, env.lampCap || 99);   // a map with many lamps caps quality mode's lights (each light costs every lit pixel) if (n === LAMP_POOL && lamps.length === n) return; LAMP_POOL = n;
    while (lamps.length > n) root.remove(lamps.pop());
    for (const l of lamps) { const u = l.userData; u.want = u.d; u.f = 1; u.i = u.d.i; l.position.copy(u.d.p); l.distance = u.d.r; l.intensity = u.i * lampK; }
    for (const d of lampDefs) { if (lamps.length >= n) break; if (!lamps.some(l => l.userData.d === d)) { const l = mkLamp(d); l.intensity = d.i * lampK; lamps.push(l); } } };
  const lampTick = (pos, dt) => {
    dressTick(dt);
    if (lampDefs.length <= LAMP_POOL) return;
    const score = d => { const e = d.p.distanceTo(pos) / d.r; return e >= 1.6 ? -e : d.i * (1.6 - e); };
    const best = [...lampDefs].sort((a, b) => score(b) - score(a)).slice(0, LAMP_POOL), free = best.filter(d => !lamps.some(l => l.userData.want === d));
    for (const l of lamps) { if (!best.includes(l.userData.want)) l.userData.want = free.shift() || l.userData.want; }
    for (const l of lamps) {
      const u = l.userData, step = dt * 3;
      if (u.want !== u.d) { u.f = Math.max(0, u.f - step); if (u.f === 0) { u.d = u.want; l.position.copy(u.d.p); l.distance = u.d.r; u.i = u.d.i; } }
      else u.f = Math.min(1, u.f + step);
      l.intensity = u.i * u.f * lampK;
    }
  };
  const FOGD = { clear: env.fogD, rain: [env.fogD[0] * 2, 0.016], storm: [env.fogD[0] * 2.6, 0.02], fog: [0.07, 0.075] };
  const look = (night, nvg, wx = 'clear') => {
    const k = nvg ? 0.16 : 1, cast = wx !== 'clear', wet = wx === 'rain' || wx === 'storm', dim = cast ? 0.8 : 1;
    hemi.intensity = (night ? 0.2 : 1.25 * (env.hemi || 1)) * k * dim; hemi.color.set(night ? 0x6f83a8 : cast ? 0xa9afba : env.hemiSky || 0xb9c4dc); hemi.groundColor.set(night ? 0x20242c : env.hemiGround || 0x7a6a58);
    sun.intensity = (night ? 0.18 : 0.75 * (env.sunK || 1)) * k * (cast ? 0.35 : 1); sun.color.set(night ? 0xa9bcff : env.sunCol || 0xffc9a0); lampK = night ? 0 : k; for (const l of lamps) l.intensity = l.userData.i * (l.userData.f ?? 1) * lampK;
    amp.intensity = nvg ? (night ? 0.8 : 0.5) : 0; setGlossLevel((nvg ? 0.2 : night ? 0.12 : 1) * (wet ? 1.35 : 1));   // wet surfaces shine more
    MATS.glow.color.set(nvg ? (night ? 0x0b3410 : 0x9cff9c) : night ? 0x14120e : 0xffe6bd); MATS.lightpool.opacity = night ? 0 : nvg ? 0.07 : 0.2; MATS.lightpool.color.set(nvg ? 0x60ff70 : 0xffd9a0);
    MATS.ao.opacity = night && !nvg ? 0.3 : 0.55; MATS.aoBlob.opacity = night && !nvg ? 0.4 : 0.75;
    sky.material.color.set(nvg ? (night ? 0x0d3011 : 0x2f8a3a) : night ? (cast ? 0x161a22 : 0x283040) : cast ? 0x7d828c : 0xffffff); sky.visible = hills.visible = wx !== 'fog';
    stars.visible = moon.visible = !cast; stars.material.opacity = night ? 1 : 0.45; stars.material.color.set(nvg ? 0x8cff9c : 0xffffff); moon.material.color.set(nvg ? 0xa8ffb4 : 0xe9edff); moon.material.opacity = night || nvg ? 1 : 0.7;
    hillM.color.set(nvg ? 0x05160a : night ? 0x040608 : env.hillColor || 0x1b1d22);
    scene.fog.color.set(nvg ? (night ? 0x082409 : 0x1c5a26) : night ? (wx === 'fog' ? 0x0d1016 : 0x05070b) : wx === 'fog' ? 0x767c85 : cast ? 0x3d434d : env.fog[0]); scene.fog.density = FOGD[wx][night ? 1 : 0]; scene.background.copy(scene.fog.color);
    setEnvSky(env.sunFrom, tod, cast, night);
    dressLook(night, nvg);
    if (G.look) G.look(night, nvg, wx);
  };
  const dispose = () => { if (G.dispose) try { G.dispose(); } catch (e) { } scene.remove(root); freeUnused([root], scene); skyT.dispose(); };
  return { root, level, map, doors, look, dispose, sun, tod, gfx: G, lampTick, setLampPool };
}

// A text tag that always faces you. With no size given it is as wide as its text needs (so nothing is cut off) and `tall` metres high.
// the cracks on a Breacher's wall panel: dark fractures from a point a little off centre, drawn once on a canvas, laid over both faces
let crackM = null;
function crackMat() {
  if (crackM) return crackM; const c = document.createElement('canvas'); c.width = 256; c.height = 448; const x = c.getContext('2d'); let s = 7;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647, cx = 118, cy = 250; x.lineCap = 'round';
  // each fracture is drawn twice: a pale chipped edge (so it shows on a dark wall), then the dark crack inside it
  const lines = []; const crack = (x0, y0, a, len, w) => { let px = x0, py = y0; const pts = [[px, py]]; for (let i = 0; i < 9; i++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * len / 9; py += Math.sin(a) * len / 9; pts.push([px, py]); if (w > 1.4 && r() < 0.35) crack(px, py, a + (r() - 0.5) * 2.2, len * 0.45, w * 0.55); } lines.push([pts, w]); };
  for (let k = 0; k < 9; k++) crack(cx, cy, k * 0.7 + r() * 0.5, 120 + r() * 110, 3.2);
  for (const [col, extra, dx] of [['rgba(238,230,216,0.55)', 2.6, 1.6], ['rgba(24,20,17,0.85)', 0, 0]]) for (const [pts, w] of lines) { x.beginPath(); x.moveTo(pts[0][0] + dx, pts[0][1] + dx); for (const [px, py] of pts) x.lineTo(px + dx, py + dx); x.strokeStyle = col; x.lineWidth = w + extra; x.stroke(); }
  x.fillStyle = 'rgba(232,224,210,0.35)'; x.beginPath(); x.arc(cx, cy, 22, 0, 6.283); x.fill(); x.fillStyle = 'rgba(40,34,28,0.45)'; x.beginPath(); x.arc(cx, cy, 13, 0, 6.283); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (crackM = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
export function label(text, color = '#fff', w = 0, h = 64, tall = 0.11) {
  const c = document.createElement('canvas'), auto = !w; if (auto) { const m = c.getContext('2d'); m.font = 'bold 34px sans-serif'; w = Math.max(72, Math.ceil(m.measureText(text).width) + 30); }
  c.width = w; c.height = h; const g = c.getContext('2d');
  g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, w, h); g.fillStyle = color; g.fillText(text, w / 2, h / 2);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, toneMapped: false })); if (auto) s.scale.set(tall * w / h, tall, 1); else s.scale.set(0.9, 0.9 * h / w, 1); s.renderOrder = 10; return s;
}
