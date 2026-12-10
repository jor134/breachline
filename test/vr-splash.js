// q224: the training room's loading screen shows the banner: the clock the splash uses is held still so the page's screenshot
// (taken after this returns) still shows it
(async () => { const t = performance.now(); performance.now = () => t; await new Promise(r => setTimeout(r, 1500)); return { ok: true }; })()
