// You Can't Hide for PC VR (Steam). Stage 2: the Edge launcher.
// Electron's own Chromium is built without OpenXR, but Microsoft Edge (on every Windows 10/11 PC) drives PC VR headsets through
// the system OpenXR runtime (SteamVR, Virtual Desktop's VDXR, Meta Link). So this app opens the game in an Edge app window
// (no address bar or tabs) with its own profile, and stays running until that window closes, so Steam sees the game as running.
// Steam: the app starts the Steam API (steamworks.js), gets a Web API ticket and trades it at the Worker (/api/steam) for a
// 5-minute code. The game page gets that code as ?steam=<code> and the Worker decides from it whether this Steam account owns the
// full game. The same exe ships as the paid game and as the free demo; edition.json (written by the build) says which.
// Run with --check to get the stage 1 check page instead.
const { app, BrowserWindow, session, ipcMain, dialog } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SITE = 'https://youcanthidegame.com/';
const GAME = SITE + 'play.html';
const STEAM = require('./steam.json');
const EDITION = (() => { try { return require('./edition.json').edition; } catch (e) { return 'full'; } })();
const APP_ID = EDITION === 'demo' ? STEAM.demo : STEAM.full;

// Steam sign-in -> the code for the game page ('' when Steam or the Worker can't be reached: the page then uses its last answer)
async function steamCode() {
  if (!APP_ID) return '';
  let sw, client;
  try { sw = require('steamworks.js'); client = sw.init(APP_ID); } catch (e) { return ''; }
  let ticket = null, identity = false;
  try {
    // a Web API ticket made for our identity; older steamworks.js builds only have session tickets
    if (client.auth.getAuthTicketForWebApi) { ticket = await client.auth.getAuthTicketForWebApi(STEAM.identity, 10); identity = true; }
    else ticket = await client.auth.getSessionTicketWithSteamId(client.localplayer.getSteamId().steamId64, 10);
    const r = await fetch(SITE + 'api/steam', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: APP_ID, ticket: ticket.getBytes().toString('hex'), identity }) });
    const j = await r.json();
    return j.code || '';
  } catch (e) { return ''; }
  finally { try { if (ticket) ticket.cancel(); } catch (e) { } }
}

// where Edge (or, failing that, Chrome) is installed
function findBrowser() {
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean);
  const rel = [['Microsoft', 'Edge', 'Application', 'msedge.exe'], ['Google', 'Chrome', 'Application', 'chrome.exe']];
  for (const r of rel) for (const root of roots) { const p = path.join(root, ...r); if (fs.existsSync(p)) return p; }
  return null;
}

async function launch() {
  // started from the exe instead of Steam: Steam starts it again properly and this copy quits
  if (APP_ID) { try { if (require('steamworks.js').restartAppIfNecessary(APP_ID)) { app.quit(); return; } } catch (e) { } }
  const exe = findBrowser();
  if (!exe) {
    dialog.showErrorBox("You Can't Hide", 'Microsoft Edge was not found. Install or repair Edge from microsoft.com/edge, then start the game again.');
    app.quit(); return;
  }
  // its own profile: the game window is never mixed into the player's normal browsing, and Edge stays open as its own process
  const profile = path.join(app.getPath('userData'), 'edge-profile');
  const code = await steamCode();
  const args = [
    '--app=' + GAME + (code ? '?steam=' + encodeURIComponent(code) : ''), '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--start-maximized',
    '--autoplay-policy=no-user-gesture-required', '--disable-features=msEdgeSidebarV2,msHubApps,msImplicitSignin',
  ];
  const child = spawn(exe, args, { stdio: 'ignore', windowsHide: false });
  child.on('error', e => { dialog.showErrorBox("You Can't Hide", 'Could not start Edge: ' + e.message); app.quit(); });
  child.on('exit', () => app.quit());
}

function check() {
  app.commandLine.appendSwitch('enable-features', 'WebXR,OpenXR,WebXRIncubations');
  app.commandLine.appendSwitch('force-webxr-runtime', 'openxr');
  app.whenReady().then(() => {
    const OK = new Set(['xr-spatial-tracking', 'media', 'fullscreen', 'pointerLock', 'clipboard-sanitized-write']);
    session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(OK.has(perm)));
    session.defaultSession.setPermissionCheckHandler((wc, perm) => OK.has(perm));
    const win = new BrowserWindow({ width: 1280, height: 800, backgroundColor: '#030c06', title: "You Can't Hide", webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false } });
    win.setMenuBarVisibility(false);
    win.loadFile(path.join(__dirname, 'check.html'));
    ipcMain.handle('info', () => ({ electron: process.versions.electron, chrome: process.versions.chrome, gpu: app.getGPUFeatureStatus() }));
    ipcMain.handle('game', () => win.loadURL(GAME));
  });
  app.on('window-all-closed', () => app.quit());
}

if (!app.requestSingleInstanceLock()) app.quit();
else if (process.argv.includes('--check')) check();
else app.whenReady().then(launch);
