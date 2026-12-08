import { MAPS } from '/home/claude/breachline/public/js/core/level.js';
import fs from 'fs';
const TOD = { grandprix: 'night', airport: 'night', casino: 'dusk', stadium: 'night', club: 'night', winery: 'dusk', bank: 'night' };
const out = [];
for (const id of ['mansion', 'terminal', 'grandprix', 'airport', 'casino', 'stadium', 'club', 'winery', 'bank']) {
  const m = MAPS[id], rs = (m.rooms || []).filter(r => r[6] !== 'void' && !/corridor|stair|restroom|landing|service|concourse/i.test(r[1]));
  const big = rs.map(r => [r, Math.abs((r[4] - r[2]) * (r[5] - r[3]))]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0].slice(0, 6));
  const all = m.rooms || []; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const r of all) { x0 = Math.min(x0, r[2], r[4]); x1 = Math.max(x1, r[2], r[4]); z0 = Math.min(z0, r[3], r[5]); z1 = Math.max(z1, r[3], r[5]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, d = Math.max(x1 - x0, z1 - z0) * 0.55 + 10, h = 5;
  const ext = [['S', [cx - d * 0.25, 1.7, z1 + d * 0.6], [cx, 6, cz]], ['SE', [x1 + d * 0.45, 2.5, z1 + d * 0.45], [cx, 5, cz]]];
  out.push({ id, tod: TOD[id] || '', rooms: big, ext });
}
fs.writeFileSync('/tmp/shots/plan.json', JSON.stringify(out, null, 1));
console.log(out.map(o => o.id + ': ' + o.rooms.map(r => r[1]).join(', ')).join('\n'));
