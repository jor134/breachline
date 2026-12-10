// q223: STORE CHECK in settings: with a fake Digital Goods service that fails like PitSide's, every answer or error is shown
(async () => { const B = window.__bl, P = B.panel, wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, shots = {}; await wait(2500);
  window.getDigitalGoodsService = async () => ({ getLoggedInUserId: async () => 5, getDetails: async () => { const e = new Error('clientAppUnavailable'); e.name = 'OperationError'; throw e; }, listPurchases: async () => [] });
  B.panelAct('set:open'); await wait(300); out.btn = !!P.btns.find(b => b.act === 'st:check');
  B.panelAct('st:check'); await wait(1500); out.panel = B.S.panel; shots.check = P.c.toDataURL('image/png');
  return { out, shots }; })()
