// You Can't Hide for PC VR (Steam). Stage 1: does WebXR reach the headset from inside Electron?
// Opens a check page first (check.html). It reports what this Electron build can see and has a button that tries a real
// immersive-vr session; a second button opens the game itself from youcanthidegame.com.
// Stock Electron is expected to fail the session test: its Chromium is normally built without the OpenXR backend. If it fails,
// the next step is a custom Electron build with VR turned on (see README.md in this folder).
const { app, BrowserWindow, session, ipcMain } = require('electron');
const path = require('path');

// ask Chromium for its OpenXR runtime (SteamVR, Meta Link, WMR: whichever is the system OpenXR runtime)
app.commandLine.appendSwitch('enable-features', 'WebXR,OpenXR,WebXRIncubations');
app.commandLine.appendSwitch('force-webxr-runtime', 'openxr');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

const GAME = 'https://youcanthidegame.com/play.html';

function open() {
  const win = new BrowserWindow({
    width: 1280, height: 800, backgroundColor: '#030c06', title: "You Can't Hide",
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'check.html'));
  return win;
}

app.whenReady().then(() => {
  // VR, microphone (voice chat) and fullscreen are what the game asks for: allow them, refuse the rest
  const OK = new Set(['xr-spatial-tracking', 'media', 'fullscreen', 'pointerLock', 'clipboard-sanitized-write']);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(OK.has(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => OK.has(perm));
  const win = open();
  ipcMain.handle('info', () => ({ electron: process.versions.electron, chrome: process.versions.chrome, gpu: app.getGPUFeatureStatus() }));
  ipcMain.handle('game', () => win.loadURL(GAME));
});
app.on('window-all-closed', () => app.quit());
