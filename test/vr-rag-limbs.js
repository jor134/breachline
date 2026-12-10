// q233: ragdoll limbs fold the right way. Suspects shot from different sides go limp; once settled, each knee's bend is measured
// sideways against forward (from the points), and the drawn thigh's twist against the bend (from the bones the model is posed with).
(async () => {
  const B = window.__bl, T = B.THREE, X = window.__xr, wait = ms => new Promise(r => setTimeout(r, ms)), out = { knees: [], hinge: [] }, sim = () => B.net.host.sim, shots = {};
  const until = async (f, n = 80) => { for (let i = 0; i < n && !f(); i++) await wait(250); return !!f(); };
  B.net.send({ t: 'restart', wx: 'clear', map: 'mansion', tod: 'day' }); await until(() => B.S.phase === 'active');
  const s = sim(), me = s.players.get(B.S.me.id);
  await until(() => [...B.S.actors.values()].filter(a => a.kind === 's' && a.skin).length >= 3, 160);
  const look = (x, y, z) => { B.rig.position.set(x, y, z + 2.4); B.rig.rotation.set(0, 0, 0); X.head.p = [0, 1.6, 0]; const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.6); X.head.q = [q.x, q.y, q.z, q.w]; };
  for (const q of s.npcs) if (q.kind === 's') { q.st = 'u'; q.path = null; }
  const sus = s.npcs.filter(q => q.kind === 's' && B.S.actors.get(q.id)?.skin).slice(0, 4), dirs = [[3, 0], [-3, 0], [0, 3], [2, -2]];
  for (let k = 0; k < sus.length; k++) {
    const n = sus[k], a = B.S.actors.get(n.id), [dx, dz] = dirs[k]; look(n.x, n.y, n.z); await wait(500);
    n.st = 'g'; me.hx = n.x + dx; me.hz = n.z + dz; me.y = n.y; await wait(300);
    s.ev({ e: 'ps', p: me.id, w: 'rifle', o: [n.x + dx, n.y + 1.4, n.z + dz], h: [n.x, n.y + 1.3, n.z], k: 'n' }); s.hitNpc(n, 999, me, 'head');
    await wait(1200); out['st' + k] = n.st + (a.skin ? '+' : '-') + (a.skin && a.skin.rag ? 'R' : '');
    await wait(6500); const r = a.skin && a.skin.rag; if (!r) { out.knees.push('norag'); continue; }
    const P = i => r.world(i, new T.Vector3());
    const F = new T.Vector3().crossVectors(P(9).sub(P(12)), P(1).sub(P(0))).normalize().multiplyScalar(r.fs);
    for (const [a0, b0, c0] of [[9, 10, 11], [12, 13, 14]]) {
      const A = P(a0), Bk = P(b0), C = P(c0), sv = C.clone().sub(A), u = Math.max(0, Math.min(1, Bk.clone().sub(A).dot(sv) / sv.lengthSq())), o = Bk.clone().sub(A.clone().addScaledVector(sv, u));
      const lat = new T.Vector3().crossVectors(sv.clone().normalize(), F), fw = o.dot(F), la = Math.abs(o.dot(lat));
      out.knees.push(+fw.toFixed(3) + '/' + +la.toFixed(3));
      // drawn: the shin bone's direction against the thigh bone's own forward (its rest forward turned with it); sideways = folding off the hinge
      const sk = a.skin, bi = [sk.role.thigh[a0 === 9 ? 'L' : 'R'], sk.role.shin[a0 === 9 ? 'L' : 'R'], sk.role.foot[a0 === 9 ? 'L' : 'R']];
      const g = sk.gp, th = g[bi[1]].clone().sub(g[bi[0]]), sh = g[bi[2]].clone().sub(g[bi[1]]);
      const R = sk.restP, rb = r.bi, fr = new T.Vector3().crossVectors(R[rb[9]].clone().sub(R[rb[12]]), R[rb[1]].clone().sub(R[rb[0]])).normalize().multiplyScalar(r.fs);
      const tq = sk.gq[bi[0]].clone().multiply(sk.restQ[bi[0]].clone().invert()), tf = fr.clone().applyQuaternion(tq), side = new T.Vector3().crossVectors(th.clone().normalize(), tf).normalize();
      const shn = sh.clone().normalize(); out.hinge.push(+Math.abs(shn.dot(side)).toFixed(2));
    }
    out.last = P(0);
  }
  if (out.last) { look(out.last.x, out.last.y - 0.15, out.last.z); await wait(800); }
  return out;
})()
