// Store build settings. gate: 'iap' = free download, the full game is one durable add-on bought through Meta (Digital Goods API);
// 'none' = everything unlocked (use this if the game is ever listed as a paid app instead).
export const STORE = {
  appId: '1766163904906396',                 // Meta Horizon App ID (not secret)
  billing: 'https://quest.meta.com/billing', // Meta's Digital Goods / PaymentRequest method
  sku: 'full_game',                          // the add-on's SKU in the Developer Dashboard (durable)
  gate: 'iap',
  demoMaps: ['training', 'mansion'],
  // everything unlocked for everyone until then (q229: Meta's purchase check failed for buyers; free to try until Fri 11 Dec, 1 PM
  // Toronto time). Checked by the page (store/unlock.js) and the Worker (/api/me, rooms).
  freeUntil: '2026-12-11T13:00:00-05:00',
  // Steam (PC VR): the paid game and its free demo are two Steam apps. 0 = not set up yet. The same numbers go in desktop/steam.json.
  // identity: the name the launcher's Web API ticket is made for, checked again by the Worker.
  steam: { full: 0, demo: 0, identity: 'youcanthide' },         // free to lead as SWAT (online): the training facility and the mansion; any mission as a terrorist
};
