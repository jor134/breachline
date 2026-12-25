// Store build settings. gate: 'iap' = free download, the full game is one durable add-on bought through Meta (Digital Goods API);
// 'none' = everything unlocked (use this if the game is ever listed as a paid app instead).
export const STORE = {
  appId: '1766163904906396',                 // Meta Horizon App ID (not secret)
  billing: 'https://quest.meta.com/billing', // Meta's Digital Goods / PaymentRequest method
  sku: 'full_game',                          // the add-on's SKU in the Developer Dashboard (durable)
  gate: 'iap',
  // q278: the villa (was the mansion)
  demoMaps: ['training', 'villa'],
  // q231: the missions open one after another, as SWAT; q265: a finished run (MISSION COMPLETE, any grade) on the one before opens
  // the next (it was a B or better), and 3 runs there that didn't finish offer to skip it (store/unlock.js). A mission not yet
  // released (still a test map) is skipped in the chain; maps not in this list (player-made, test-only) are not chained.
  // q278: the villa first, the mansion (its early build) last; a mansion cleared before then counts for the villa (store/unlock.js)
  // q317: chain false: every mission the player owns is open from the start (true: each opens once the one before it is finished)
  chain: false,
  order: ['villa', 'terminal', 'grandprix', 'airport', 'casino', 'club', 'stadium', 'winery', 'bank', 'cruise', 'mansion'], passes: r => !!r && !r.pvp && !r.kh && r.result === 'MISSION COMPLETE', skipAfter: 3,
  // everything unlocked for everyone until then (q229: Meta's purchase check failed for buyers; free to try until Fri 11 Dec, 1 PM
  // Toronto time). Checked by the page (store/unlock.js) and the Worker (/api/me, rooms).
  freeUntil: '2026-12-11T13:00:00-05:00',
  // Steam (PC VR): the paid game and its free demo are two Steam apps. 0 = not set up yet. The same numbers go in desktop/steam.json.
  // identity: the name the launcher's Web API ticket is made for, checked again by the Worker.
  steam: { full: 0, demo: 0, identity: 'youcanthide' },         // free to lead as SWAT (online): the training facility and the villa; any mission as a terrorist
};
