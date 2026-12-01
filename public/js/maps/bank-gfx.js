// Bank scenery: the banking hall itself is the model ("The Bank Hall" by Veterock, CC BY 4.0, prepared by tools/bank_kit.py: its
// own textures, the parts that lost theirs re-dressed); this builds the rest: the street along the front with its pavements and a
// crossing, the porch floor under the entrance landing and the stone piers along it, the side and back alleys, the neighbouring
// blocks, the wings' sandstone outsides and roofs, the city beyond. The vault is its own model ("Heist - MC Union Bank" by
// SoftGrooveDesign, CC BY 4.0); the city round it is "Street City 7 for games" (dasy444). Two looks: day, night.
import * as THREE from '../../vendor/three.module.min.js';
import { sheen, tex, grid, envMap, pbrMats } from '../mats.js';
import { ObfLoader } from '../store/obf.js';
import { mergeGeometries } from '../../vendor/BufferGeometryUtils.js';
import { gfxMode } from '../store/gfxmode.js';
import { chunkAll } from '../chunk.js';
import { skylineMat, tower } from './skyline.js';
import { H, PORCH, BACK, BLOCKS } from '../core/maps/bank.js';

let tod = 'day', glowMats = [], signs = [];
// lamps: [x, y, z, intensity, range]: the hall's chandeliers down the middle, the porch, the wings, the basement
const LAMPS = [[20, 9, 20, 16, 30], [20, 9, 45, 16, 30], [20, 9, 68, 14, 28], [20, 2.9, 3, 6, 12], [20, 3.0, -5, 6, 12], [20, 6.6, -1, 6, 12], [31, 6.6, -6, 6, 12],
  [20, -0.7, -3, 5, 12], [25, -0.7, -12, 5, 10]];
const DAY = {
  sky: [[0, '#4a7fc4'], [0.3, '#8db6e2'], [0.45, '#c4d6ea'], [0.5, '#cdd8e4'], [1, '#cdd8e4']], skyR: 420, moon: [160, 140, -40],
  fog: [0xcdd8e4], fogD: [0.0035, 0.007], sunAt: [20, 40], sunFrom: [50, 90, -40], shadow: 70, sunCol: 0xfff1d8, sunK: 1.5, hemi: 1.4, hemiSky: 0xdde8f6, hemiGround: 0x8a8274,
  hillColor: 0x8995a3, lamps: LAMPS,
};
const NIGHT = {
  sky: [[0, '#05070f'], [0.3, '#0e1328'], [0.45, '#1e2442'], [0.5, '#262a40'], [1, '#262a40']], skyR: 420, moon: [-140, 130, 90],
  fog: [0x1a1d2c], fogD: [0.004, 0.009], sunAt: [20, 40], sunFrom: [-40, 70, 60], shadow: 70, sunCol: 0xd8e2ff, sunK: 1.2, hemi: 1.0, hemiSky: 0x8a94c0, hemiGround: 0x3a3a46,
  hillColor: 0x0b0c18, lamps: LAMPS,
};
function sign(text, bg, fg, w = 1024, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; let s = h * 0.6; g.font = 'bold ' + Math.round(s) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  while (g.measureText(text).width > w * 0.92 && s > 10) { s -= 2; g.font = 'bold ' + Math.round(s) + 'px serif'; }
  g.fillText(text, w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t }); signs.push(m); return m;
}

// The buildings hard against the bank (BLOCKS): solid masses faced with the city kit's tower facade (its 'Material.011', one
// face 9.2 m wide by 27 m tall), floors repeating up from the street; flat roofs.
function neighbours(city) {
  let fac = null; city.traverse(o => { if (o.isMesh && o.material.name === 'Material.011') fac = o.material; });
  const tex = fac && fac.map ? fac.map : null;
  const mat = new THREE.MeshLambertMaterial({ map: tex, color: tex ? 0xffffff : 0x8f8676 }), roof = new THREE.MeshLambertMaterial({ color: 0x4a4744 });
  const P = [], N = [], U = [], R = [], RN = [];
  const quad = (a, b, c, d, n, uv) => { for (const [v, t] of [[a, uv[0]], [b, uv[1]], [c, uv[2]], [a, uv[0]], [c, uv[2]], [d, uv[3]]]) { P.push(...v); N.push(...n); U.push(...t); } };
  const V = h => 0.88 - Math.min(h, 27) / 27 * 0.88;   // the facade texture runs from the street (v 0.88) to the top (v 0)
  for (const [x0, x1, z0, z1, h] of BLOCKS) {
    const wall = (ax, az, bx, bz, n) => { const w = Math.hypot(bx - ax, bz - az) / 9.2; quad([ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, h, az], n, [[0, V(0)], [w, V(0)], [w, V(h)], [0, V(h)]]); };
    wall(x0, z1, x1, z1, [0, 0, 1]); wall(x1, z0, x0, z0, [0, 0, -1]); wall(x0, z0, x0, z1, [-1, 0, 0]); wall(x1, z1, x1, z0, [1, 0, 0]);
    for (const v of [[x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z1], [x1, h, z0], [x0, h, z0]]) { R.push(...v); RN.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const gr = new THREE.BufferGeometry(); gr.setAttribute('position', new THREE.Float32BufferAttribute(R, 3)); gr.setAttribute('normal', new THREE.Float32BufferAttribute(RN, 3));
  const grp = new THREE.Group(); for (const [geo, m] of [[g, mat], [gr, roof]]) { const me = new THREE.Mesh(geo, m); me.receiveShadow = true; me.matrixAutoUpdate = false; grp.add(me); }
  return grp;
}

// The city round the bank ("Street City 7 for games", dasy444, Sketchfab Standard: shipped obfuscated, tools/prop_kit.py): the
// kit's block of shops, tenements and towers round a bending street, set down beyond the street, the alleys and the back, its
// copies merged by material (a handful of draws in all). [x, z, turn]: the block is 73 m across (x) by 117 m (z) before turning.
const CITY = [[23, 149.8, Math.PI / 2], [-60.5, 37, 0], [100.5, 37, Math.PI], [23, -78.5, -Math.PI / 2]];   // across the street (north), and beyond the neighbours west, east, behind
function cityBlocks(scene) {
  scene.updateMatrixWorld(true); const by = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  scene.traverse(o => { if (!o.isMesh) return;
    for (const [x, z, a] of CITY) {
      m4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, a), new THREE.Vector3(1, 1, 1)).multiply(o.matrixWorld);
      const src = o.geometry, g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv']) { const at = src.attributes[k]; if (!at) continue; const n = at.itemSize, f = new Float32Array(at.count * n);
        for (let i = 0; i < at.count; i++) for (let c = 0; c < n; c++) f[i * n + c] = at.getComponent(i, c);
        g.setAttribute(k, new THREE.BufferAttribute(f, n)); }
      g.setIndex(Array.from(src.index.array)); g.applyMatrix4(m4);
      if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g); } });
  const grp = new THREE.Group();
  for (const [mat, list] of by) { const geo = mergeGeometries(list); if (!geo) continue; mat.envMap = envMap; mat.userData.env = mat.envMapIntensity = 0.25; if (!pbrMats.includes(mat)) pbrMats.push(mat);
    const me = new THREE.Mesh(geo, mat); if (mat.isMeshStandardMaterial) { me.userData.full = mat; me.userData.cheap = cheapOf(mat); if (gfxMode() !== 'quality') me.material = me.userData.cheap; }
    me.receiveShadow = false; me.castShadow = false; me.matrixAutoUpdate = false; grp.add(me); }
  return grp;
}

const cheapMats = new Map();
function cheapOf(m) {
  if (cheapMats.has(m)) return cheapMats.get(m);
  const c = new THREE.MeshLambertMaterial({ map: m.map, color: m.color, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, depthWrite: m.depthWrite, vertexColors: m.vertexColors });
  c.name = m.name; cheapMats.set(m, c); return c;
}

export default {
  merge: 'byName',   // its loaded models are all still: small pieces sharing a material merged (merge.js, game.js); the hall's three files share materials by name
  wellRails: true,   // guard rails round the back wing's stair wells (gfx.js)
  get env() { return tod === 'night' ? NIGHT : DAY; },
  envs: { day: DAY, night: NIGHT },
  setTod(t) { tod = t === 'night' ? 'night' : 'day'; },
  load() {
    const get = url => new Promise(res => new ObfLoader().load(url, g => res(g.scene), undefined, () => res(null)));
    return Promise.all(['models/bank/hall0.glb', 'models/bank/hall1.glb', 'models/bank/hall2.glb', 'models/bank/vault.glb', 'models/bank/city.glb'].map(get)).then(([h0, h1, h2, vault, city]) => {
      glowMats = []; const root = new THREE.Group();
      const dress = o => { if (!o.isMesh) return; const m = o.material;
        m.envMap = envMap; m.userData.env = m.envMapIntensity = 0.35; if (!pbrMats.includes(m)) pbrMats.push(m);
        if (m.transparent) { m.depthWrite = false; m.side = THREE.DoubleSide; }
        if ((m.emissive && m.emissive.getHex()) || m.emissiveMap) glowMats.push(m);
        o.receiveShadow = true; o.castShadow = false; o.matrixAutoUpdate = false; o.updateMatrix();
        // PERFORMANCE graphics: the same textures and colours under plain diffuse lighting (no glossy highlights or reflections),
        // far cheaper per pixel on the headset; QUALITY puts the full material back (store/gfxmode.js swaps them)
        if (m.isMeshStandardMaterial) { const c = cheapOf(m); o.userData.full = m; o.userData.cheap = c; if (gfxMode() !== 'quality') o.material = c; if (c.emissiveMap || c.emissive.getHex()) glowMats.push(c); } };
      for (const g of [h0, h1, h2, vault]) if (g) { g.traverse(dress); root.add(g); }
      if (city) { root.add(cityBlocks(city)); root.add(neighbours(city)); }
      // test: ?chunk=1 cuts the big model pieces into 20 m blocks so the ones out of view are skipped
      // (measured: about 40% fewer triangles drawn in the back wing and basement, about 5% in the hall, but about 60 more draws)
      if (typeof location !== 'undefined' && /[?&]chunk=1/.test(location.search)) { chunkAll(root, 20, 3000, 20000); console.log('[BL] bank model cut into blocks'); }
      return root;
    });
  },
  noshade: { roadline: 1, star: 1 }, noCast: ['asphalt', 'pavement', 'roadline', 'porchFloor', 'alley', 'roofB'],
  tread: 'marble',
  outer: () => 'sandstone',
  inner: w => w.f < 0 ? 'vaultwall' : 'plaster',
  door: d => d.glass ? 'glassdoor' : d.exterior || d.f < 0 ? 'steel' : 'door',   // the front's glass doors   // the basement's doors are steel (the vault's behind its round door)
  mats(M) {
    if (M.sandstone) return;
    const S = (t, gl) => sheen({ map: t }, gl);
    Object.assign(M, {
      asphalt: S(tex('#3b3d40', 9000), 'matte'), pavement: S(tex('#b9b4aa', 3000, grid(2, 2, 'rgba(70,66,58,0.35)')), 'satin'), roadline: sheen({ color: 0xeeeeea }, 'matte'),
      alley: S(tex('#8e8a82', 4000, grid(1, 1, 'rgba(50,48,44,0.3)')), 'matte'), porchFloor: S(tex('#dcd8cf', 1200, grid(1, 1, 'rgba(90,86,78,0.35)')), 'satin'),
      sandstone: S(tex('#c49a6c', 1600, grid(1, 3, 'rgba(110,78,48,0.35)', true)), 'satin'), pierStone: S(tex('#d8cdb8', 900, grid(1, 4, 'rgba(120,110,90,0.3)')), 'satin'),
      roofB: S(tex('#5d5f62', 2000), 'matte'), bldgDay: S(tex('#a79c8c', 1200, grid(4, 8, 'rgba(40,46,58,0.55)')), 'satin'), bldgDark: S(tex('#6f747a', 1200, grid(4, 8, 'rgba(20,24,30,0.6)')), 'satin'),
      glassdoor: sheen({ color: 0x2f3e52, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }, 'glass'),
      epoxy: S(tex('#8c9196', 1500, grid(1, 1, 'rgba(0,0,0,0.06)')), 'satin'), vaultwall: S(tex('#9aa0a4', 800, grid(2, 2, 'rgba(40,44,48,0.3)')), 'metal'),
      vaultsteel: sheen({ color: 0xb7bcc2 }, 'metal'), bronze: sheen({ color: 0x8a6232 }, 'metal'),
    });
    M.star = new THREE.MeshBasicMaterial({ color: 0xfff1d0, fog: false });
  },
  look(night, nvg) {
    for (const m of glowMats) m.emissiveIntensity = night ? 0.15 : 1;
    for (const m of signs) m.color.set(night ? 0x404040 : nvg ? 0x8cff9c : 0xffffff);
  },
  scenery({ b, root, hills, hillM }) {
    signs = [];
    const flat = (m, x0, x1, z0, z1, y = 0, s = 0.2) => b(m).quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], s);
    // ---- the street along the front, its pavements and a crossing; alleys round the sides and the back ----
    // the street runs along the north end, past the revolving door (the vestibule stands out to z 77.7; the facade beside it is at 73.4)
    flat('asphalt', -400, 460, 82.3, 460, -0.01, 0.06); flat('pavement', -24, 16.5, 73.5, 82.3, 0.002, 0.25); flat('pavement', 23.5, 70, 73.5, 82.3, 0.002, 0.25); flat('pavement', 16.5, 23.5, 77.8, 82.3, 0.002, 0.25);
    for (let x = -20; x < 68; x += 6) flat('roadline', x, x + 3, 89.15, 89.45, 0.004);
    for (let x = 16; x < 25; x += 1.2) flat('roadline', x, x + 0.6, 82.7, 87.8, 0.005);
    // the alley round the bank (not over the back wing, whose rooms have their own floors and the stair well down to the basement)
    flat('alley', -24, 70, -31, BACK.z0, -0.005, 0.12); flat('alley', -24, 70, BACK.z1, 73.5, -0.005, 0.12); flat('alley', -24, BACK.x0, BACK.z0, BACK.z1, -0.005, 0.12); flat('alley', BACK.x1, 70, BACK.z0, BACK.z1, -0.005, 0.12);
    flat('asphalt', -400, -24, -400, 82.3, -0.01, 0.06); flat('asphalt', 70, 460, -400, 82.3, -0.01, 0.06); flat('asphalt', -24, 70, -400, -31, -0.01, 0.06);   // under the city blocks round it
    // under the landing: the hall's floor there (the model has none) and on between the two flights into the hall
    flat('porchFloor', PORCH.x0, PORCH.x1, 1.3, PORCH.z1, 0.003, 0.5); flat('porchFloor', 16.2, 23.8, PORCH.z1, 12.0, 0.003, 0.5);
    // the bank's name over the revolving door
    { const m = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.55), sign("MERCHANTS' EXCHANGE BANK", '#c9b48a', '#2a1d10')); m.position.set(20, 6.6, 75.64); root.add(m); }
    // ---- the wings: sandstone outsides (the engine's walls), flat roofs ----
    for (const W of [BACK]) { const z1 = W.z1;   // the back wing: two floors, its roof up to the facade over the landing
      b('roofB').box(W.x0 - 0.15, W.x1 + 0.15, 2 * H, 2 * H + 0.25, W.z0 - 0.15, z1 - 0.05, 'xXYzZ', 0.2); b('sandstone').box(W.x0 - 0.2, W.x1 + 0.2, H + 0.25, H + 0.7, W.z0 - 0.2, W.z0 - 0.05, 'xXYzZ', 0.5); }
    // ---- the towers further off, at the corners the city blocks leave open ----
    const night = tod === 'night', bm = night ? skylineMat() : null;
    // the neighbouring blocks (BLOCKS, solid in the engine) are the city kit's edges now: see CITY
    { const m = night ? bm : sheen({ map: tex('#8f8c86', 1500, grid(6, 12, 'rgba(40,46,58,0.5)')) }, 'satin');
      for (const [x, z, w, h, d] of [[-62, -62, 30, 60, 30], [-62, 136, 30, 66, 30], [108, 136, 40, 40, 30], [108, -62, 34, 70, 30]]) {
        const t = night ? tower(w, h, d, m) : new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), m); t.position.set(x, 0, z); root.add(t); } }
    for (const [x, z, r, h] of [[-260, -300, 150, 34], [280, -280, 160, 40], [60, 340, 170, 30]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), hillM); m.position.set(x, h / 2 - 3, z); hills.add(m); }
  },
};
