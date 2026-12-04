// Store build settings. gate: 'iap' = free download, the full game is one durable add-on bought through Meta (Digital Goods API);
// 'none' = everything unlocked (use this if the game is ever listed as a paid app instead).
export const STORE = {
  appId: '1766163904906396',                 // Meta Horizon App ID (not secret)
  billing: 'https://quest.meta.com/billing', // Meta's Digital Goods / PaymentRequest method
  sku: 'full_game',                          // the add-on's SKU in the Developer Dashboard (durable)
  gate: 'iap',
  demoMaps: ['training', 'mansion'],
  // Steam (PC VR): the paid game and its free demo are two Steam apps. 0 = not set up yet. The same numbers go in desktop/steam.json.
  // identity: the name the launcher's Web API ticket is made for, checked again by the Worker.
  steam: { full: 0, demo: 0, identity: 'youcanthide' },         // free to lead as SWAT (online): the training facility and the mansion; any mission as a terrorist
};
