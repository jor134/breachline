// Training facility scenery: block-walled range with lane numbers and a firing line, rubber backstop, steel lane baffles,
// a plywood kill house, the skill-station bay, and a car park outside the lobby glass.
import { sheen, tex, grid } from '../mats.js';
import { LANES, DRILL } from '../core/maps/training.js';
const num = n => (g, s) => { g.fillStyle = 'rgba(230,200,60,0.95)'; g.font = `bold ${s * 0.7}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), s / 2, s / 2); };
// q319: the sign over the SHOUT BEFORE YOU SHOOT station (core/sim.js, setupDrill): the rule for a justified shot, in full
function drillSign(THREE, root) {
  const c = document.createElement('canvas'); c.width = 1280; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#10151b'; g.fillRect(0, 0, 1280, 512); g.strokeStyle = '#e8c53c'; g.lineWidth = 12; g.strokeRect(10, 10, 1260, 492);
  // each line shrinks until it fits inside the frame
  const fit = (txt, px, w) => { do { g.font = 'bold ' + px + 'px sans-serif'; px -= 2; } while (g.measureText(txt).width > w && px > 20); };
  g.textAlign = 'center'; g.fillStyle = '#ffd94a'; fit('SHOUT BEFORE YOU SHOOT', 92, 1160); g.fillText('SHOUT BEFORE YOU SHOOT', 640, 118);
  g.textAlign = 'left';
  const row = (y, col, a, b) => { fit(a + ' ' + b, 50, 1140); g.fillStyle = col; g.fillText(a, 60, y); const w = g.measureText(a).width; g.fillStyle = '#eef2f6'; g.fillText(b, 60 + w + 18, y); };
  row(208, '#ffd94a', '1.', 'Shout at an armed suspect: B or Y, empty hand');
  row(284, '#7dffa0', '2.', 'He gives up: cuff him. Best score');
  row(360, '#7dffa0', '3.', 'He fights back: shoot. JUSTIFIED');
  row(446, '#ff6a5a', 'UNJUSTIFIED:', 'shot before he fights, or after he gives up');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.44), new THREE.MeshBasicMaterial({ map: t })); m.position.set((DRILL[0][0] + DRILL[1][0]) / 2, 2.02, 16.13); root.add(m);
}
export default {
  env: {
    sky: [[0, '#26344d'], [0.4, '#5d7290'], [0.5, '#b9a68c'], [0.54, '#4a4440'], [1, '#2a2826']], skyR: 190, moon: [-95, 80, -130],
    fog: [0x3a4152], fogD: [0.004, 0.01], sunAt: [17, 6], sunFrom: [-40, 30, 60], shadow: 30, hemi: 1.75, hemiSky: 0xd0d4dc, hemiGround: 0xa9a7a2,
    lamps: [[10, 2.9, 22, 9, 14], [27, 2.9, 22, 9, 14], [10, 2.9, 4, 8, 16], [10, 2.9, -9, 8, 16]],
  },
  noshade: { stripe: 1, lanenum: 1 }, noCast: ['tconc', 'lobbyT', 'gravel', 'asphalt', 'stripe'],
  outer: () => 'block', inner: w => (w.x0 >= 19.9 && w.z1 <= 16.1 ? 'ply' : 'blockin'),
  door: () => 'steeldoor',
  mats(M) {
    if (M.block) return;
    const S = (t, gl) => sheen({ map: t }, gl);
    Object.assign(M, {
      block: S(tex('#8e8a82', 2500, grid(4, 8, 'rgba(40,38,34,0.45)', true)), 'stone'), blockin: S(tex('#c9c6bf', 1500, grid(4, 8, 'rgba(60,58,54,0.35)', true)), 'satin'),
      ply: S(tex('#b8955e', 2500, grid(2, 1, 'rgba(60,40,20,0.45)')), 'satin'), tconc: S(tex('#8a8780', 4000, grid(1, 1, 'rgba(40,38,34,0.25)')), 'stone'),
      lobbyT: S(tex('#8d949b', 1800, grid(2, 2, 'rgba(50,56,62,0.45)')), 'polished'),
      steelplate: S(tex('#8c939b', 900), 'metal'), rubber: S(tex('#1c1b1a', 6000, grid(1, 6, 'rgba(0,0,0,0.5)')), 'matte'), steeldoor: S(tex('#5c6670', 300), 'paint'),
      asphalt: S(tex('#3b3c3e', 9000), 'matte'), stripe: sheen({ color: 0xd8b13a }, 'matte'),
      awning: S(tex('#1f3f5c', 1200, grid(12, 1, 'rgba(0,0,0,0.22)')), 'cloth'), awnTrim: sheen({ color: 0x2a2d31 }, 'metal'),
    });
    LANES.forEach((x, i) => { M['n' + i] = sheen({ map: tex('rgba(0,0,0,0)', 0, num(i + 1)), transparent: true }, 'matte'); });
  },
  scenery({ b, root, hills, hillM, THREE, H, YARD }) {
    drillSign(THREE, root);
    const flat = (m, x0, x1, z0, z1, y, s = 0.25) => b(m).quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, 1, 0], s);
    flat('asphalt', -80, 110, 28, 90, 0, 0.15); flat('gravel', -80, 110, -80, 28, -0.02, 0.15);
    for (let x = 1; x < 19; x += 2.6) flat('stripe', x, x + 0.1, 32, 37, 0.01);   // parking bays
    // quest-store: an awning over the lobby glass: a fabric canopy on a steel frame, its valance at the front, posts down to the lot
    b('awning').box(0.2, 19.8, 2.98, 3.08, 28.12, 30.4, 'yY', 0.5); b('awning').box(0.2, 19.8, 2.7, 3.08, 30.4, 30.46, 'zZxX', 0.5);
    b('awnTrim').box(0.2, 19.8, 3.08, 3.14, 28.12, 30.46, 'yzZxX', 1); for (const x of [0.4, 5.2, 10, 14.8, 19.6]) b('awnTrim').box(x - 0.05, x + 0.05, 0, 2.98, 30.2, 30.3, 'xXzZ', 1);
    // range: firing line, lane stripes downrange, distance marks, lane numbers on the floor behind the counter
    flat('stripe', 0.2, 19.8, 14.75, 14.85, 0.012); for (const x of [4, 8, 12, 16]) flat('stripe', x - 0.03, x + 0.03, -15, 10, 0.012);
    for (const z of [7, 2, -4, -11]) flat('stripe', 0.2, 19.8, z - 0.02, z + 0.02, 0.012);
    LANES.forEach((x, i) => b('n' + i).quad([x - 0.4, 0.014, 15.4], [x + 0.4, 0.014, 15.4], [x + 0.4, 0.014, 16.2], [x - 0.4, 0.014, 16.2], [0, 1, 0], 1, [[0, 1], [1, 1], [1, 0], [0, 0]]));   // read the right way round by a shooter at the line, facing downrange
    // ceiling baffles over the range and a target-carrier rail for each moving lane
    for (let z = -14; z < 14; z += 4) b('steelplate').box(0, 20, H - 0.6, H - 0.55, z, z + 0.6, 'yzZ', 1);
    for (const z of [-4, -6.5]) b('steelplate').box(0.5, 19.5, 1.5, 1.55, z - 0.04, z + 0.04, 'xXyYzZ', 1);
    for (const [x, z, r, h] of [[-120, 60, 90, 30], [140, 40, 100, 36], [20, 160, 120, 34]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), hillM); m.position.set(x, h / 2 - 3, z); hills.add(m); }
  },
};
