// Dust hangs in the world: walking 1 m moves you through it (the motes stay put, give or take their slow drift), and motes left
// more than 4 m behind come round in front, so the cloud round your head never thins out.
(async () => { const B = window.__bl, wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
  await wait(2500);
  let pts = null; B.rig.parent.traverse(o => { if (o.isPoints && o.material.size === 0.016) pts = o; });
  const a = pts.geometry.attributes.position.array, before = Array.from(a.slice(0, 30));
  out.groupAtOrigin = pts.position.length() < 1e-6;
  B.rig.position.x += 1; await wait(500);
  const after = Array.from(a.slice(0, 30)); let moved = 0; for (let i = 0; i < 30; i++) { const m = Math.abs(after[i] - before[i]) % 8; moved = Math.max(moved, Math.min(m, 8 - m)); }
  out.motesStayPut = moved < 0.1;
  B.rig.position.x += 50; await wait(500);
  const h = B.headAt(); let far = 0; for (let i = 0; i < a.length; i += 3) far = Math.max(far, Math.abs(a[i] - h[0]), Math.abs(a[i + 1] - h[1]), Math.abs(a[i + 2] - h[2]));
  out.stillRoundYou = far <= 4.01;
  out.ok = out.groupAtOrigin && out.motesStayPut && out.stillRoundYou;
  return out; })()
