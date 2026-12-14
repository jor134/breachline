// Terminal scenery: asphalt yard, container stacks, ship-to-shore and yard cranes, trucks, floodlight masts, the moored ship and a city skyline across the harbour.
// Everything is merged into one mesh per material by the shared Builder, so a yard of a few hundred containers is still a handful of draw calls.
import * as THREE from '../../vendor/three.module.min.js';
import { sheen, tex, grid } from '../mats.js';
import { ObfLoader } from '../store/obf.js';
import { TRUCK, makeTruck, truckAt } from '../truck.js';
import { STACKS, PADS, CL, CH, CW, HULL, GANGWAYS, DECK_CRANES, DC_Z, H as MH, LAND, RTG, TRUCKS, FLOODS, OPS, EXIT, LINING } from '../core/maps/terminal.js';

// Container skins: one photo atlas (models/props/containers.jpg, built by tools/container_tex.py), eight colours in rows of 256 px.
// Each row: long side (u 0..0.625), door end (0.625..0.75), roof (0.75..1). All containers share one material, so one draw call.
const NCONT = 8, CROW = k => [1 - (k * 256 + 252) / 2048, 1 - (k * 256 + 4) / 2048];
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
const colourOf = (si, tier) => hash(si, tier) % NCONT;
const corrugate = (n, dark = 0.2) => (g, s) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(i * s / n, 0, s / (2 * n), s); g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(i * s / n + s / (2 * n), 0, s / (4 * n), s); } g.fillStyle = 'rgba(70,40,20,0.10)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 10, 1 + Math.random() * 18); };
let skyline = null;

const tspot = t => ({ x0: t.x, z0: t.z, along: 'x', cabEnd: t.d });
const CABS = [0x2a4f8a, 0xb8bcc2, 0x8a1f1f, 0xe8e8e6, 0x1d1f24, 0x3f5e3a];
export default {
  // the trucks' tractors and chassis (js/truck.js), once the model has loaded
  merge: true,   // its loaded models are all still: small pieces sharing a material merged (merge.js, game.js)
  // q242: and the rubber-tyred gantries, "Gantry Crane" by alanUscanga (CC BY 4.0, tools/rtg_kit.py), one model in plain colours,
  // its origin between its four feet and its span along z
  load() {
    const get = url => new Promise(res => new ObfLoader().load(url, g => res(g.scene), undefined, () => res(null)));
    return Promise.all([Promise.all(TRUCKS.map(t => makeTruck(tspot(t), CABS[t.c % CABS.length]))), get('models/terminal/rtg.glb'), get('models/terminal/ship.glb'), get('models/terminal/deckcrane.glb')]).then(([ts, rtg, ship, dc]) => {
      const g = new THREE.Group(); for (const t of ts) g.add(t);
      // q243: the ship, "Container Ship" by RM02 (CC BY 4.0), placed and stretched to the map by tools/ship_kit.py: its own origin is the map's
      if (ship) {
        const mats = new Map();
        ship.traverse(o => { if (!o.isMesh) return; const m = o.material, k = m.uuid;
          if (!mats.has(k)) { const glass = m.transparent; mats.set(k, glass ? m : sheen({ color: m.color.clone(), map: m.map || null, side: THREE.DoubleSide }, 'paint')); }
          o.material = mats.get(k); o.castShadow = !o.material.transparent; o.receiveShadow = true; });
        g.add(ship);
      }
      // q244: the ship's two deck gantries, "Ship 37 With Crane" by gogiart (CC BY 4.0, tools/deckcrane_kit.py): origin between its feet
      if (dc) {
        const mats = new Map();
        dc.traverse(o => { if (!o.isMesh) return; const k = o.material.color.getHexString(); if (!mats.has(k)) mats.set(k, sheen({ color: o.material.color.clone() }, 'paint'));
          o.material = mats.get(k); o.castShadow = true; o.receiveShadow = true; });
        for (const cx of DECK_CRANES) { const c = dc.clone(); c.position.set(cx, 2 * MH, DC_Z); g.add(c); }
      }
      if (rtg) {
        const mats = new Map();
        rtg.traverse(o => { if (!o.isMesh) return; const k = o.material.color.getHexString(); if (!mats.has(k)) mats.set(k, sheen({ color: o.material.color.clone() }, 'paint'));
          o.material = mats.get(k); o.castShadow = true; o.receiveShadow = true; });
        for (const [cx, za, zb] of RTG) { const r = rtg.clone(); r.position.set(cx, 0, (za + zb) / 2 + 0.5); g.add(r); }
      }
      return g;
    });
  },
  env: {
    sky: [[0, '#151d33'], [0.25, '#2c3656'], [0.42, '#6f5a6e'], [0.48, '#d98a52'], [0.505, '#f2b26a'], [0.53, '#3d3533'], [1, '#1d1b1a']], skyR: 440, moon: [120, 110, 150],
    fog: [0x4a4250], fogD: [0.0042, 0.009], sunAt: [55, 25], sunFrom: [-55, 26, -95], shadow: 78, sunCol: 0xffb27a, sunK: 1.15, hillColor: 0x221d26,
    hemiSky: 0xb4b2cc, hemiGround: 0x6e6052, lamps: [[8, 2.7, 67, 8, 12], [53, 2 * 3.2 + 2.7, -18, 9, 14], [52, 3 * 3.2 + 2.7, -18, 8, 12], [52, 4 * 3.2 + 2.7, -18, 8, 12], [56, 5 * 3.2 + 2.6, -18, 8, 12], [43, 18, 42, 34, 60]],
  },
  noshade: { stripe: 1, skyl: 1, fence: 1, red: 1, grime: 1 }, noCast: ['grime', 'asphalt', 'concrete', 'gravel', 'ocean', 'stripe', 'deck'],
  tread: 'steel',
  outer: w => w.f >= 2 ? 'shipwhite' : 'cladding',
  // (q245: the game's own walls are drawn on every storey, just inside the model's: the model's upper storey is open in places)
  door: d => d.f >= 2 ? 'steel' : 'door',
  // q252: the deckhouse's outside walls are the model's: the game's own there (on its 0.5 m grid, a little inside them) are not
  // drawn; scenery lines the band between them (LINING), with the doors' and windows' reveals
  skipWall: w => w.f >= 2 && !!w.ext,
  contDoor: d => 'cd' + colourOf(STACKS.indexOf(PADS[d.pad].s), 0),
  mats(M) {
    if (M.cont) return;
    const S = (t, gl) => sheen({ map: t }, gl);
    const ct = new THREE.TextureLoader().load('models/props/containers.jpg'); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 4;
    M.cont = S(ct, 'satin');
    // the padlocked containers' door leaves: each leaf shows the left half of its colour's door end
    for (let k = 0; k < NCONT; k++) { const t = ct.clone(), [v0, v1] = CROW(k); t.repeat.set(128 / 2048, v1 - v0); t.offset.set(0.625, v0); M['cd' + k] = S(t, 'satin'); }
    M.deckplate = sheen({ color: 0x5a1414 }, 'matte');
    Object.assign(M, {
      asphalt: S(tex('#3b3c3e', 9000), 'matte'), concrete: S(tex('#8d8a84', 4000, grid(2, 2, 'rgba(40,38,34,0.35)')), 'stone'), deck: S(tex('#5a5f63', 3000, grid(1, 6, 'rgba(0,0,0,0.25)')), 'satin'),
      hull: S(tex('#1d2836', 900), 'paint'), boot: S(tex('#6e1f1c', 500), 'paint'), shipwhite: S(tex('#e3e1db', 600, grid(1, 3, 'rgba(0,0,0,0.12)')), 'paint'),
      craneR: S(tex('#b3302a', 400), 'paint'), craneW: S(tex('#e4e2dc', 400), 'paint'), rtgY: S(tex('#d6a52b', 400), 'paint'), gang: S(tex('#4f5357', 600, grid(8, 8, 'rgba(15,15,15,0.55)')), 'metal'),
      cladding: S(tex('#9aa1a8', 900, corrugate(24, 0.12)), 'satin'), tyre: S(tex('#161616', 300), 'matte'), cab: S(tex('#d6d2c8', 300), 'paint'), cabB: S(tex('#2a5d8f', 300), 'paint'),
      stripe: sheen({ color: 0xd8b13a }, 'matte'), white: sheen({ color: 0xdcdcd6 }, 'matte'), red: sheen({ color: 0xc02a24 }, 'paint'),
    });
    // chain-link and yard grime from the same port model
    const ft = new THREE.TextureLoader().load('models/props/fence.png'); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 4;
    M.fence = sheen({ map: ft, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }, 'metal');
    const gt = new THREE.TextureLoader().load('models/props/grime.png'); gt.colorSpace = THREE.SRGBColorSpace;
    M.grime = new THREE.MeshLambertMaterial({ map: gt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  },
  look(night, nvg, wx) { if (skyline) skyline.color.set(nvg ? 0x6dff7a : wx === 'clear' ? 0xffffff : 0x9a9aa2); },
  scenery({ b, hills, hillM, THREE, H, YARD, ALL, root }) {
    // the deckhouse lining: from each model wall's inside face to 10 cm inside the game's line, floor to the floor above (the top
    // storey to under its roof), cut at each door and window; a threshold plate in each doorway
    for (const [f, ax, m, g, a0, a1, ops] of LINING) { const y = f * MH, top = f >= 5 ? y + MH - 0.08 : y + MH, inw = g > m ? 1 : g < m ? -1 : (m > 50 ? -1 : 1);
      const c0 = Math.min(m, g + inw * 0.1), c1 = Math.max(m, g + inw * 0.1);
      const bx = (u0, u1, y0, y1) => { if (u1 - u0 < 0.005 || y1 - y0 < 0.005) return; ax === 'x' ? b('plaster').box(c0, c1, y0, y1, u0, u1, ALL, 1) : b('plaster').box(u0, u1, y0, y1, c0, c1, ALL, 1); };
      const cuts = ops.map(([u0, u1, v0, v1]) => [u0, u1, y + v0, y + v1]).sort((p, q) => p[0] - q[0]); let u = a0;
      for (const [u0, u1, v0, v1] of cuts) { bx(u, u0, y, top); bx(u0, u1, y, v0); bx(u0, u1, v1, top); u = u1;
        if (v0 - y < 0.01) ax === 'x' ? b('steel').box(c0, c1, y - 0.03, y + 0.01, u0, u1, ALL, 1) : b('steel').box(u0, u1, y - 0.03, y + 0.01, c0, c1, ALL, 1); }
      bx(u, a1, y, top); }
    // a deck plate a little under the hatch tops the length of the hull: nothing to see through where the model's plates do not meet
    { const y = 2 * MH - 0.05; b('deckplate').box(HULL.x0, HULL.x1, y - 0.02, y, HULL.z0 + 0.05, HULL.z1 - 0.05, 'Y', 1); }
    const box = (m, x0, x1, y0, y1, z0, z1, faces = ALL, s = 0.5) => b(m).box(x0, x1, y0, y1, z0, z1, faces, s);
    // a container box in colour k: sides from the photo of a long side (a 20 ft box shows half of it), ends a door, the top its roof
    const cbox = (k, x0, x1, y0, y1, z0, z1, faces = ALL) => {
      const [v0, v1] = CROW(k), su = 0.625 * Math.min(1, (x1 - x0) / CL), q = (a, bb, c, d, n, u0, u1) => b('cont').quad(a, bb, c, d, n, 1, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
      if (faces.includes('Z')) q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], 0, su);
      if (faces.includes('z')) q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], 0, su);
      if (faces.includes('X')) q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], 0.625, 0.75);
      if (faces.includes('x')) q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], 0.625, 0.75);
      if (faces.includes('Y')) q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], 0.75, 1);
      if (faces.includes('y')) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], 0.75, 1);
    };
    const flat = (m, x0, x1, z0, z1, y, s = 0.25) => b(m).quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], s);
    const DECK = 2 * H;
    // ---- land, quay wall, water ----
    flat('asphalt', LAND.x0, LAND.x1, 0, 76, 0, 0.18); flat('concrete', -90, 210, 76, 96, 0, 0.25); flat('gravel', -90, LAND.x0, 0, 76, 0, 0.2); flat('gravel', LAND.x1, 210, 0, 76, 0, 0.2); flat('gravel', -90, 210, 96, 220, 0, 0.1);
    flat('concrete', LAND.x0, LAND.x1, 0, 1.6, 0.006, 0.5);
    box('concrete', -90, 210, -5, 0, -0.35, 0, 'zY', 0.5);
    b('ocean').quad([-600, -2.5, -0.35], [800, -2.5, -0.35], [800, -2.5, -700], [-600, -2.5, -700], [0, 1, 0], 0.03);
    // painted lanes, crane rails, the quay safety rail
    for (const z of [3.6, 27.4]) { box('steel', LAND.x0, LAND.x1, 0, 0.05, z - 0.08, z + 0.08, 'Yzz'); }
    for (const z of [7, 13.5, 20, 31, 50.8, 61, 74]) for (let x = LAND.x0 + 1; x < LAND.x1 - 2; x += 6) flat('stripe', x, x + 3, z - 0.07, z + 0.07, 0.012);
    for (const x of [43.3, 85.3]) for (let z = 30; z < 74; z += 6) flat('white', x - 0.07, x + 0.07, z, z + 3, 0.012);
    for (let x = LAND.x0; x < LAND.x1; x += 2.5) box('stripe', x, x + 0.06, 0, 1.05, 0.1, 0.16);
    box('stripe', LAND.x0, LAND.x1, 0.98, 1.05, 0.08, 0.18); box('stripe', LAND.x0, LAND.x1, 0.5, 0.55, 0.1, 0.16);
    for (let x = 0; x < LAND.x1; x += 9) box('fascia', x, x + 0.5, 0, 0.5, 0.35, 0.85);   // bollards
    // oil and dirt on the yard: soft patches, turned at random, kept off the quay edge
    let gs = 11; const gr = () => { gs = (gs * 16807) % 2147483647; return gs / 2147483647; };
    for (let i = 0; i < 46; i++) {
      const cx = LAND.x0 + 3 + gr() * (LAND.x1 - LAND.x0 - 6), cz = 3 + gr() * 70, a = gr() * Math.PI, w = 2.5 + gr() * 3.5, d = w * 0.5, ca = Math.cos(a), sa = Math.sin(a);
      const P = (u, v) => [cx + ca * u - sa * v, 0.02, cz + sa * u + ca * v];
      b('grime').quad(P(-w, -d), P(w, -d), P(w, d), P(-w, d), [0, 1, 0], 1, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    STACKS.forEach((s, si) => {
      const [x0, z0, x1, z1, y, t, pi] = s;
      for (let k = 0; k < t; k++) {
        const m = colourOf(si, k), y0 = y + k * CH, y1 = y0 + CH - 0.02, top = k === t - 1;
        if (k === 0 && pi >= 0) {   // hollow: walls with an inside, a plank floor, the open end framed by corner posts
          const p = PADS[pi], w = 0.1, bx0 = p.dir < 0 ? x1 - w : x0, bx1 = bx0 + w;
          cbox(m, x0, x1, y0, y1, z0, z0 + w); cbox(m, x0, x1, y0, y1, z1 - w, z1); cbox(m, bx0, bx1, y0, y1, z0, z1); cbox(m, x0, x1, y1 - 0.1, y1, z0, z1);
          flat('wood', x0 + 0.05, x1 - 0.05, z0 + w, z1 - w, y0 + 0.01, 1.5);
          const ex = p.door; box('fascia', ex - 0.1, ex + 0.1, y0, y1, z0, z0 + 0.14); box('fascia', ex - 0.1, ex + 0.1, y0, y1, z1 - 0.14, z1); box('fascia', ex - 0.1, ex + 0.1, y1 - 0.18, y1, z0, z1);
          continue;
        }
        cbox(m, x0, x1, y0, y1, z0, z1, top ? 'xXzZY' : 'xXzZ');
        for (const ex of [x0, x1]) {   // door end: locking bars and corner castings, so every box reads as a container
          const o = ex === x0 ? -0.02 : 0.02;
          for (const f of [0.22, 0.4, 0.6, 0.78]) { const zz = z0 + (z1 - z0) * f; box('steel', ex + o - 0.015, ex + o + 0.015, y0 + 0.1, y1 - 0.1, zz - 0.015, zz + 0.015, 'xXzZ'); }
          box('fascia', ex - 0.03, ex + 0.03, y0, y0 + 0.14, z0, z1, 'xXY'); box('fascia', ex - 0.03, ex + 0.03, y1 - 0.14, y1, z0, z1, 'xXy');
        }
      }
    });
    // ---- ship: the model (load()); only the gangways and the bridge's glass and walls are drawn here ----
    const hz1 = HULL.z1;
    // ---- gangways: sloped treads, steel side panels with a top rail ----
    for (const g of GANGWAYS) {
      const za = 1, zb = 2.5, k = DECK / 16;
      b('gang').quad([g.a, 0.01, za], [g.b, DECK + 0.01, za], [g.b, DECK + 0.01, zb], [g.a, 0.01, zb], [-k, 1, 0], 0.5);
      for (let xx = g.a + 0.4; xx < g.b; xx += 0.4) { const y = (xx - g.a) * k + 0.01; box('steel', xx - 0.02, xx + 0.02, y, y + 0.04, za, zb, 'xXY'); }
      for (const [zc, xa, xb] of [[za - 0.03, g.a, g.b], [zb + 0.03, g.a, g.c]]) {   // side panels follow the slope: a skirt below the treads, mesh panel and a yellow handrail above
        const yA = x => Math.min(DECK, Math.max(0, (x - g.a) * k)), pts = [xa, g.b, xb].filter((v, i, a) => v <= xb && a.indexOf(v) === i);
        for (let i = 0; i < pts.length - 1; i++) { const x0 = pts[i], x1 = pts[i + 1], y0 = yA(x0), y1 = yA(x1);
          for (const [n, o] of [[1, 0.03], [-1, -0.03]]) { b('gang').quad([x0, Math.max(0, y0 - 0.3), zc + o], [x1, Math.max(0, y1 - 0.3), zc + o], [x1, y1 + 1.05, zc + o], [x0, y0 + 1.05, zc + o], [0, 0, n], 0.5); b('stripe').quad([x0, y0 + 1.05, zc + o * 1.6], [x1, y1 + 1.05, zc + o * 1.6], [x1, y1 + 1.13, zc + o * 1.6], [x0, y0 + 1.13, zc + o * 1.6], [0, 0, n]); }
          b('stripe').quad([x0, y0 + 1.13, zc - 0.05], [x1, y1 + 1.13, zc - 0.05], [x1, y1 + 1.13, zc + 0.05], [x0, y0 + 1.13, zc + 0.05], [0, 1, 0]); }
        for (let xx = xa; xx <= xb; xx += 2) { const y = yA(xx); box('steel', xx - 0.04, xx + 0.04, Math.max(0, y - 0.3), y + 1.13, zc - 0.05, zc + 0.05, 'xXzZ'); }
      }
      box('gang', g.b, g.c, DECK - 0.2, DECK, hz1, zb, ALL, 0.5); box('gang', g.c, g.c + 0.06, DECK - 0.2, DECK + 1.1, hz1, zb + 0.06, ALL, 0.5); box('gang', g.b - 0.06, g.b, DECK - 0.2, DECK + 1.1, hz1, za, ALL, 0.5);
      for (const xx of [g.a + 5, g.a + 10.5, g.b - 0.4]) { const y = (xx - g.a) * k; box('steel', xx, xx + 0.25, 0, y - 0.2, 1.6, 1.9); }
    }
    const cables = [];   // (q245: the ship-to-shore cranes are gone: the ship has its own deck gantries)
    box('red', 48.1, 48.3, 1, 7.4, 76.2, 76.4); for (let y = 1.6; y < 7.4; y += 1.2) box('white', 48.08, 48.32, y, y + 0.6, 76.18, 76.42);
    // ---- operations building: roof, sign ----
    box('fascia', OPS.x0 - 0.4, OPS.x1 + 0.4, H, H + 0.35, OPS.z0 - 0.4, OPS.z1 + 0.4, ALL, 0.5); box('shipwhite', OPS.x0 - 0.4, OPS.x1 + 0.4, H + 0.35, H + 0.7, OPS.z0 - 0.4, OPS.z0 - 0.3);
    { const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#123a5e'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PORT OPERATIONS', 256, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.75), new THREE.MeshBasicMaterial({ map: t })); m.position.set(13, H + 0.95, OPS.z1 + 0.45); root.add(m); }
    const cl = new THREE.BufferGeometry(); cl.setAttribute('position', new THREE.Float32BufferAttribute(cables.flat(), 3));
    root.add(new THREE.LineSegments(cl, new THREE.LineBasicMaterial({ color: 0x2a2a2c })));
    // ---- across the harbour: city skyline with lit windows, hills behind ----
    const wc = document.createElement('canvas'); wc.width = 128; wc.height = 256; const wg = wc.getContext('2d'); wg.fillStyle = '#15161c'; wg.fillRect(0, 0, 128, 256);
    for (let y = 8; y < 256; y += 16) { const lit = Math.random() < 0.5 ? 0.55 : 0.2; for (let xx = 6; xx < 128; xx += 12) { if (Math.random() < lit) { wg.fillStyle = Math.random() < 0.7 ? '#e9b56e' : '#c3d4f0'; wg.globalAlpha = 0.35 + Math.random() * 0.4; wg.fillRect(xx, y, 7, 8); } } } wg.globalAlpha = 1;
    const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
    skyline = new THREE.MeshBasicMaterial({ map: wt, fog: false });
    const pos = [], uv = [], idx = []; let n = 0;
    const tower = (x0, x1, z0, z1, h) => { for (const [a, c, nz] of [[[x0, z1], [x1, z1], 1], [[x1, z0], [x1, z1], 0], [[x0, z0], [x0, z1], 0]]) { const w = Math.hypot(c[0] - a[0], c[1] - a[1]); pos.push(a[0], -3, a[1], c[0], -3, c[1], c[0], h, c[1], a[0], h, a[1]); uv.push(0, 0, w / 30, 0, w / 30, h / 48, 0, h / 48); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; } };
    let r = 3; const rr = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let xx = -260; xx < 380; xx += 9 + rr() * 14) { const d = 230 + rr() * 90, w = 8 + rr() * 16, h = (xx > -40 && xx < 160 ? 35 : 14) + rr() * (xx > 0 && xx < 120 ? 110 : 45); tower(xx, xx + w, -d - w, -d, h); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx); sg.computeVertexNormals();
    hills.add(new THREE.Mesh(sg, skyline));
    for (const [hx, hz, hr, hh] of [[-260, -380, 160, 70], [-60, -400, 190, 95], [160, -390, 170, 80], [330, -360, 150, 60], [-330, -120, 110, 40], [420, -150, 120, 45]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 8, 1), hillM); m.position.set(hx, hh / 2 - 4, hz); m.rotation.y = hx; hills.add(m); }
  },
};
