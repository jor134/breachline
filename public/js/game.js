// BREACHLINE client: WebXR rig, manual weapon handling, interactions, networking, HUD.
import { mergeStatic } from './merge.js';
import { packReset, packScan, packSync, packShow, packDue, nearOnly, singlePass, packStats } from './drawpack.js';
import { storeyCuts, storeysReset, storeysCollect, storeysHide, storeysShow, storeyStats } from './storeys.js';
import * as THREE from '../vendor/three.module.min.js';
import { buildWorld, label, freeUnused, MATS } from './gfx.js';
import { Human, Officer, Bomb, Body, NEAR, RIG, GOG, SELF_BACK, GROUND, SUPP, GUN_LOD, setSuppressor, makeRifle, makePistol, makeMag, makeTool, makeNade } from './actors.js';
import { loadCar, loadParkedCars } from './car.js';
import { setEnvInside } from './mats.js';
import { gfxMode, gfxLabel, toggleGfx, applyGfx } from './store/gfxmode.js';
import { DBG } from './store/debug.js';
import { BAKED, bakedLoad, bakedLook, bakedToggle } from './lightmap.js';
// motion-captured movement: the debug switch in SETTINGS
import { MOCAP } from './mocap.js';
// the news bulletin on the welcome menu
import { newsItems, LINKS } from './store/news.js';
import { CHARS, charReady, charsIdle, setCivMap } from './chars.js';
import { voiceState, initAudio, setListener, setAmbience, setOccluder, sfx, setMusic, duckMusic } from './audio.js';
import { makeWeather } from './weather.js';
import { loadVegetation } from './veg.js';
import { resolveCircle, rayStatic, ledgeNear, solidAt, MAP_IDS, MAPS, MISSION_IDS, registerMap } from './core/level.js';
import { STORE } from './store/config.js';
import { RW } from './ragdoll.js';
import { compile as compileCustom } from './core/maps/custom.js';
import { createVoice } from './voice.js';
import { createRace } from './race.js';
import { createTutorial } from './tutorial.js';
import { createRopes } from './rope.js';
import { createVREditor } from './vredit.js';
import { createGun, pullTrigger, ejectMag, insertMag, release, rack, toggleMode, GUNS } from './core/weapon.js';
import { RoomHost, TICK } from './core/host.js';
import { fmtT, ROLES, DIFFS } from './core/sim.js';
import { createTech } from './techgear.js';
import { ObfLoader } from './store/obf.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { makeStoreUI } from './store/ui.js';
import { isRoomCode, randomRoomCode } from './store/roomcode.js';
import { TEST } from './store/tester.js';
import { storeLaunch } from './store/launch.js';
import { makeNvgFlip } from './store/nvgflip.js';
import { makePerf } from './store/perf.js';   // quest-store: 72 Hz and dynamic resolution to hold the frame rate   // quest-store: straight into VR, start menu inside the headset   // quest-store: PLAYERS (mute / remove) and CREDITS in the VR menu

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
// q312: a pixel out of a lamp's or torch's reach skips that light's shading (three.js worked it out and added zero). Same picture.
{ const C = THREE.ShaderChunk; C.lights_fragment_begin = C.lights_fragment_begin.replace(/(get(?:Point|Spot)LightInfo\([\s\S]*?)\n(\s*)RE_Direct\(/g, '$1\n$2if ( directLight.visible ) RE_Direct('); }
// Soft sun shadows from 5 shadow-map reads per pixel instead of three.js's 17 (same blur width; every lit pixel pays for this)
{ const C = THREE.ShaderChunk, s = C.shadowmap_pars_fragment, a = s.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), e = s.indexOf('( 1.0 / 17.0 );', a);
  if (a >= 0 && e > a) C.shadowmap_pars_fragment = s.slice(0, a) + `#if defined( SHADOWMAP_TYPE_PCF )
			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
			vec2 o = texelSize * shadowRadius * 0.75; vec2 p = vec2( o.x, - o.y );
			shadow = ( texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) * 2.0 +
				texture2DCompare( shadowMap, shadowCoord.xy + o, shadowCoord.z ) + texture2DCompare( shadowMap, shadowCoord.xy - o, shadowCoord.z ) +
				texture2DCompare( shadowMap, shadowCoord.xy + p, shadowCoord.z ) + texture2DCompare( shadowMap, shadowCoord.xy - p, shadowCoord.z ) ) * ( 1.0 / 6.0 );` + s.slice(e + '( 1.0 / 17.0 );'.length); }
// The GPU context is made VR-ready from the start (xrCompatible): left to three.js, it is converted as VR begins, and on a PC with
// two graphics chips (the processor's and the card the headset streams from) that conversion moves it to the other chip, which
// loses the context mid-start and leaves desktop Chrome showing "This page isn't responding" in the headset (PC VR, Virtual Desktop).
const renderer = (() => {
  const canvas = document.createElement('canvas'), A = { alpha: false, depth: true, stencil: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', xrCompatible: true };
  // (only off the Quest: in the headset this path is where fixed foveation stopped showing in OVR Metrics, so the Quest keeps three.js's own)
  if (/OculusBrowser|Quest|Pacific/.test(navigator.userAgent)) return new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  let context = null; try { context = canvas.getContext('webgl2', A); } catch (e) { }
  return context ? new THREE.WebGLRenderer({ canvas, context, antialias: true }) : new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
})();
// problems worth reporting (a model that failed to load, a shader the headset rejected, a lost GPU context) show on the HUD and the wrist display
const ERRS = []; const noteErr = m => { m = String(m).replace(/\s+/g, ' ').slice(0, 90); if (!ERRS.includes(m)) { ERRS.push(m); if (ERRS.length > 4) ERRS.shift(); const el = document.getElementById('errs'); if (el) { el.textContent = ERRS.join('\n'); el.style.display = 'block'; } } };
for (const k of ['error', 'warn']) { const f = console[k].bind(console); console[k] = (...a) => { f(...a); const t = a.map(x => x && x.message ? x.message : String(x)).join(' '); if (k === 'error' || /not loaded|failed/i.test(t)) noteErr(t); }; }
addEventListener('error', e => noteErr(e.message)); addEventListener('unhandledrejection', e => noteErr(e.reason && e.reason.message || e.reason));
renderer.domElement.addEventListener('webglcontextlost', () => noteErr('GPU context lost (out of graphics memory?)'));
renderer.domElement.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'envMap', 'emissiveMap', 'alphaMap']) if (m[k]) m[k].needsUpdate = true; }); });   // back: everything re-sent from its (kept) pictures, the sun's shadows redrawn
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(innerWidth, innerHeight); renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.08;   // rolls off hot spots (flashlight, glass glare) without washing out colour
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;   // static sun shadows, drawn once
try { renderer.xr.setFoveation(1); } catch { }
// PC VR: three.js draws through the WebXR Layers API wherever a browser exposes it. The Quest browser does it properly; desktop
// Chrome and Edge expose it too, but over OpenXR (Virtual Desktop) they then never hand the page a single headset frame
// ("This page isn't responding", 0 frames in the trace below). Outside the Quest browser, hide it so three.js uses the classic
// XRWebGLLayer, which desktop Chrome renders fine (the official WebXR samples use it).
// On the headset no model texture is bigger than 1024 px: the character atlases and some maps' sheets are 2048 (16 MB each on the
// GPU against 4 MB), and the stadium after a few missions ran out of graphics memory (white surfaces). Every model's textures come
// through createImageBitmap (GLTFLoader), so they are shrunk there, once, as they are decoded.
if (/OculusBrowser|Quest|Pacific/.test(navigator.userAgent) && window.createImageBitmap) {
  const CIB = window.createImageBitmap.bind(window), CAP = 1024;
  window.createImageBitmap = async (src, ...a) => {
    const bm = await CIB(src, ...a); const w = bm.width, h = bm.height, m = Math.max(w, h);
    if (m <= CAP || a.length > 1 || !(src instanceof Blob)) return bm;
    const k = CAP / m, o = Object.assign({}, a[0] || {}, { imageOrientation: 'none', resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'high' });
    try { const r = await CIB(bm, o); bm.close(); return r; } catch (e) { return bm; }
  };
}
if (!/OculusBrowser|Quest|Pacific/.test(navigator.userAgent) && typeof XRRenderState !== 'undefined' && 'layers' in XRRenderState.prototype) {
  try { Object.defineProperty(XRRenderState.prototype, 'layers', { get() { return undefined; }, configurable: true }); } catch (e) { }
}
// Start-up trace for PC VR (desktop Chrome/Edge through Virtual Desktop or SteamVR): each step of going into VR, any frame or task
// that holds the page over a quarter of a second, and a count of headset frames every 5 s, all in the browser console as [BL vr].
const VRT = { t0: performance.now(), frames: 0, first: false, beat: 0 }; const vrlog = (...a) => console.info('[BL vr]', '+' + Math.round(performance.now() - VRT.t0) + 'ms', ...a);
// the feedback keyboard (q218): focus on the trigger's release, read the text back when the keyboard closes
renderer.xr.addEventListener('sessionstart', () => { { const ses = renderer.xr.getSession();
    ses.addEventListener('select', () => { if (FBK.want && FBK.el) { FBK.want = false; try { FBK.el.focus(); } catch (e) { } } if (LNK.url) linkNow(); });
    ses.addEventListener('visibilitychange', e => { if (e.session.visibilityState === 'visible' && FBK.el && S.fb) { FBK.want = false; S.fb.text = FBK.el.value.slice(0, 500); if (S.fb.status.startsWith('Type on')) S.fb.status = ''; FBK.el.blur(); if (S.panel === 'fb') showFeedback(); } }); } VRT.frames = 0; VRT.first = false; VRT.beat = performance.now(); const s = renderer.xr.getSession(); vrlog('session started: blend', s.environmentBlendMode, 'rates', s.supportedFrameRates ? [...s.supportedFrameRates].join(',') : '-', 'layer', s.renderState.baseLayer ? s.renderState.baseLayer.framebufferWidth + 'x' + s.renderState.baseLayer.framebufferHeight : 'none');
  s.addEventListener('visibilitychange', () => vrlog('visibility', s.visibilityState)); s.addEventListener('end', () => vrlog('session ended after', VRT.frames, 'frames'));
  s.addEventListener('inputsourceschange', e => vrlog('controllers', [...s.inputSources].map(i => i.handedness + ':' + (i.profiles || []).join('/') + (i.hand ? ':hand' : '')).join(' '))); });
try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration > 250) vrlog('page busy', Math.round(e.duration) + 'ms', (e.attribution || []).map(a => a.containerSrc || a.name).join(' ')); }).observe({ type: 'longtask', buffered: false }); } catch (e) { }
const perf = makePerf(renderer); perf.fov = gfxMode() === 'quality' ? 0.35 : 1;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.04, 640), rig = new THREE.Group();
camera.rotation.order = 'YXZ'; rig.add(camera); scene.add(rig);
addEventListener('resize', () => { if (renderer.xr.isPresenting) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
// The world is rebuilt when the squad picks another map in the lobby: geometry, doors, lights, the breaker, the exit, plants and cars.
let world = null, level = null, M = null, extras = [], mapGen = 0, ready = false;
// the Technician's cameras and drone (techgear.js): made before the first map loads
const tech = createTech({ scene, level: () => level, doorOpen: () => S.doorOpen, sfx, hint: t => hint(head.pos.x + head.fwd.x, head.pos.y, head.pos.z + head.fwd.z, t) });
GROUND.y = (x, z, y) => level ? level.groundY(x, z, y) : null;   // feet on stairs and slopes (actors.js)
// ragdolls (q219, ragdoll.js): the highest floor at or just under a body point (not a table top above it), and walls and furniture
RW.ground = (x, z, y) => { if (!level) return null; let best = null; for (const sf of level.surfaces(x, z)) if (sf[0] <= y + 0.08 && (best === null || sf[0] > best)) best = sf[0]; return best === null && level.map.terrainY ? level.map.terrainY(x, z) : best; };
RW.solid = (x, y, z) => !!level && solidAt(level, S.doorOpen, x, y, z);

// ---------- training targets: plywood cut-outs on a hinge; red = armed, blue = no-shoot ----------
let targets = [];
const tgTex = (() => { const mk = hostile => { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#c9a26a'; g.fillRect(0, 0, 128, 256); g.fillStyle = hostile ? '#a8231e' : '#2858a8';
  g.beginPath(); g.arc(64, 46, 26, 0, 7); g.fill(); g.beginPath(); g.moveTo(18, 250); g.lineTo(22, 110); g.quadraticCurveTo(26, 80, 64, 78); g.quadraticCurveTo(102, 80, 106, 110); g.lineTo(110, 250); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 3; for (const r of [14, 30]) { g.beginPath(); g.ellipse(64, 150, r * 1.2, r * 1.6, 0, 0, 7); g.stroke(); }
  g.fillStyle = '#111'; if (hostile) { g.fillRect(84, 128, 40, 12); g.fillRect(104, 136, 10, 22); } else { g.fillRect(8, 40, 12, 60); g.fillRect(108, 40, 12, 60); g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('NO', 64, 210); g.fillText('SHOOT', 64, 234); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); };
  return { h: mk(true), n: mk(false), post: new THREE.MeshLambertMaterial({ color: 0x3a3d42 }) }; })();
function buildTargets() {
  for (const t of targets) { scene.remove(t.g); t.board.geometry.dispose(); } targets = [];
  if (!M.training) return;
  for (const d of M.targets) {
    const g = new THREE.Group(), hinge = new THREE.Group(), board = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), tgTex.h); board.position.y = d.h / 2; board.castShadow = true;
    hinge.add(board); g.add(hinge); g.position.set(d.x, d.y, d.z); g.rotation.y = d.face || 0;
    if (d.y > 0.1) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, d.y, 0.05), tgTex.post); post.position.y = -d.y / 2; g.add(post); }
    scene.add(g); targets.push({ d, g, hinge, board, up: d.kind === 'static' || d.kind === 'move' ? 1 : 0, cur: 0, x: d.x, tx: d.x, hostile: 1 });
  }
}
function updateTargets(dt) {
  for (const t of targets) { const want = t.up ? 0 : -Math.PI / 2; t.cur += (want - t.cur) * Math.min(1, dt * 10); t.hinge.rotation.x = t.cur;
    if (t.d.kind === 'move') { t.x += (t.tx - t.x) * Math.min(1, dt * 8); t.g.position.x = t.x; } }
}
function trainLine() {
  const mine = (S.tstats || []).find(r => r[0] === S.me.id) || [0, 0, 0, 0], H = S.house || [0, 0, 0, 0, 0];
  return { hits: mine[1], shots: mine[2], ns: mine[3], acc: mine[2] ? Math.round(100 * mine[1] / mine[2]) : 0, run: H[0] ? H[1].toFixed(1) + 's' : H[3] ? 'last ' + H[3] + 's' : '-', best: H[2] ? H[2] + 's' : '-', on: !!H[0] };
}
let race = null;
// Compile every material's shader while the map loads instead of the first time each one comes into view: on the headset each
// first sight costs a hitch, which is what stuttered walking into new parts of a map (the casino's suites after the rappel).
// Character models that are loaded but not yet in the scene are compiled against the scene's lights too. Already-built shaders
// come straight from the cache, so calling this again is cheap.
function prewarm(gen) {
  if (gen !== mapGen) return;
  try { const p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera); if (p && p.catch) p.catch(() => { });
    for (const id of Object.keys(CHARS)) { const t = charReady(id); if (t) renderer.compile(t.scene, camera, scene); } } catch (e) { console.warn('prewarm', e); }
}
// the loading screen: gen is the map generation that has fully loaded on this device; wait is the room's [ready, players, seconds]
// while it holds the start for the squad
const loading = { gen: 0, t0: 0, wait: null, sent: 0 };
// holding: a mission has started but this map is not loaded here yet, or the room is waiting for someone else's; or the training
// facility is still loading (q213: it stuttered badly until everything was in; at most 45 s, in case something never arrives)
// q224: the game's banner (the splash) stays at least 3 s the first time, even if the training room is ready sooner
const holding = () => !!S.mode && !S.watch && (M.training ? (loading.gen !== mapGen && performance.now() - loading.t0 < 45000) || (!!loading.splash && performance.now() - loading.splash < 3000)
  || introOn() : S.phase === 'active' && (!!loading.wait || loading.gen !== mapGen || introOn()));
// q278: a map's intro film (M.intro: the villa's van arriving), played on the loading screen as its mission starts. The start waits
// for it (this headset tells the room it is ready only once it has ended), at most 12 s; any trigger (or a key) skips it after 1 s
// q290: the film only starts once the map has fully loaded (models, shaders, textures) and the film itself has buffered, so nothing
// loads under it and it plays smoothly; the map is ready the moment it ends. The game's opening film (media/intro_game.mp4, the
// montage with the titles and the theme in its sound) plays the same way over the training room's first load, the live theme silent under it
const introOn = () => !!loading.intro && loading.intro.gen === mapGen && !loading.intro.done;
// the screen itself: a dark sphere round your head with a line of text, drawn over everything (VR and flat alike)
const loadScr = (() => {
  const g = new THREE.Group(), top = { transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false };
  const sph = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 16), new THREE.MeshBasicMaterial({ color: 0x06090e, side: THREE.BackSide, ...top })); sph.renderOrder = 1e6; g.add(sph);
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshBasicMaterial({ map: tx, ...top })); pl.position.z = -1.3; pl.renderOrder = 1e6 + 1; g.add(pl);
  // the splash (q224): the game's banner above the line of text while the training room loads (img/splash.jpg, the store banner, 3:2)
  const bt = new THREE.TextureLoader().load('img/splash.jpg'); bt.colorSpace = THREE.SRGBColorSpace;
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.76), new THREE.MeshBasicMaterial({ map: bt, ...top, opacity: 0 })); ban.position.set(0, 0.12, -1.3); ban.renderOrder = 1e6 + 1; g.add(ban);
  // q278: the intro film, 16:9 over the line of text (which moves down and shrinks)
  const vid = document.createElement('video'); vid.muted = true; vid.setAttribute('playsinline', ''); vid.playsInline = true; vid.preload = 'auto'; vid.crossOrigin = 'anonymous';
  const vt = new THREE.VideoTexture(vid); vt.colorSpace = THREE.SRGBColorSpace;
  const film = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), new THREE.MeshBasicMaterial({ map: vt, ...top, opacity: 0 })); film.position.set(0, 0.1, -1.3); film.renderOrder = 1e6 + 1; film.visible = false; g.add(film);
  // q279: fixed in the room, not on your face: it hangs in the play space (the rig) where you were looking when it came up, so you can
  // look round it and it doesn't swing with your head (it followed the head before, which made people queasy)
  g.visible = false; rig.add(g); let last = '';
  const anchor = () => { camera.updateMatrix(); g.position.copy(camera.position); g.rotation.set(0, new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y, 0); };
  return { vid, film(on, dt) { const m = film.material; m.opacity = on ? Math.min(1, m.opacity + dt * 2) : 0; film.visible = on; if (on) { pl.position.y = -0.5; pl.scale.setScalar(0.55); } },
    banner(on, dt) { const m = ban.material; m.opacity = on ? Math.min(1, m.opacity + dt * 1.5) : 0; ban.visible = on; pl.position.y = on ? -0.4 : 0; pl.scale.setScalar(on ? 0.7 : 1); },
    set(on, a = '', b = '') { if (on && !g.visible) anchor(); g.visible = on; if (!on) return; const k = a + '|' + b; if (k === last) return; last = k; const c = cv.getContext('2d');
    c.clearRect(0, 0, 1024, 256); c.textAlign = 'center'; c.fillStyle = '#e8eef5'; c.font = 'bold 72px sans-serif'; c.fillText(a, 512, 105); c.fillStyle = '#9fb3c8'; c.font = '44px sans-serif'; c.fillText(b, 512, 190); tx.needsUpdate = true; } };
})();
function loadScreen(dt = 0.016) {
  if (S.mode && M.training && !loading.splash) loading.splash = performance.now();
  // q296: the theme comes back once the opening film is over, however it ended (it ended on its own and the theme stayed silent)
  { const I = loading.intro; if (I && I.game && I.done && !I.undone) { I.undone = true; duckMusic(false); } }
  const on = holding(); if (!on) { if (loading.intro && !loading.intro.done && S.mode) { loading.intro.done = true; loadScr.vid.pause(); if (loading.intro.game) duckMusic(false); } loadScr.film(false, dt); return loadScr.set(false); } loadScr.banner(!!M.training, dt);
  if (introOn()) {
    const I = loading.intro, v = loadScr.vid, now = performance.now(), dots = '.'.repeat(1 + Math.floor(now / 500) % 3);
    if (!I.ready) { I.ready = now; v.src = I.src; v.preload = 'auto'; v.load(); v.onerror = () => { I.done = true; }; }
    // waits: the map still loading, the film not buffered (readyState 4: it can play through), or the half second after both
    const loaded = loading.gen === mapGen, buffered = v.readyState >= 4 || now - I.ready > 20000;
    if (!I.t0 && loaded && buffered) { if (!I.settle) I.settle = now; else if (now - I.settle > 500) {
      // q281: with its own sound: played aloud, or muted if the browser won't allow sound yet
      I.t0 = now; v.currentTime = 0; v.muted = false; v.volume = 0.8; if (I.game) duckMusic(true);
      v.play().catch(() => { v.muted = true; v.play().catch(() => { I.done = true; }); }); v.onended = () => { I.done = true; }; } }
    if (I.t0) { const skip = now - I.t0 > 1000 && (hands.some(h => h.in.trig > 0.5) || I.key);
      if (skip || now - I.t0 > ((v.duration || 15) + 2) * 1000) { I.done = true; v.pause(); } }
    if (I.done && I.game) duckMusic(false);
    if (I.t0 && !I.done) loadScr.banner(false, dt); loadScr.film(!!I.t0 && !I.done, dt);
    if (!I.done) return loadScr.set(true, I.game ? '' : (M.op || M.name || '').toUpperCase(), I.t0 ? 'TRIGGER: SKIP' : (loaded ? 'Starting' : 'Loading the map') + dots);
  } else loadScr.film(false, dt);
  const w = loading.wait, mine = loading.gen === mapGen, dots = '.'.repeat(1 + Math.floor(performance.now() / 500) % 3);
  loadScr.set(true, 'LOADING ' + (M.name || '').toUpperCase(), !mine ? 'Loading the map' + dots : w ? 'Waiting for the squad  ' + w[0] + ' / ' + w[1] + dots : 'Starting' + dots);
}
// how a room is named on screen: no room codes in the store build (players join friends or strangers, never by code), except for
// support with the debug line on
function roomTag() { return storeUI.store && !DBG.on ? 'Online' : 'Room ' + S.room; }
function loadMap(id, tod, force) {
  const T = MAPS[id] && MAPS[id].tods ? (MAPS[id].tods.includes(tod) ? tod : (world && world.level.id === id ? world.tod : MAPS[id].tods[0])) : 'dusk';
  if (!force && world && world.level.id === id && world.tod === T) return;
  if (world) world.dispose(); if (race) { race.dispose(); race = null; } for (const o of extras) scene.remove(o); freeUnused(extras, scene); extras = []; const gen = ++mapGen;
  world = buildWorld(scene, id, T); level = world.level; M = level.map; if (M.race) race = createRace(scene);
  tech.setMap(M, M.H || 3.2, extras);
  buildTargets();
  if (ready) { S.doorTrap = level.doors.map(() => 0); S.doorOpen = level.doors.map(() => false); S.doorLocked = level.doors.map(() => false); S.deskCam = null; S.deskPick = null; for (const h of hands) h.hold = null; placeMapProps(); applyLook(); }
  // q290: the timed refreshes wait while a film plays (they compile shaders, which made it stutter)
  const later = (f, t) => setTimeout(function go() { if (gen !== mapGen) return; if (introOn() && loading.intro.t0) return setTimeout(go, 500); f(); }, t);
  applyGfx(world, renderer); for (const t of [2000, 4000, 12000]) later(() => applyGfx(world, renderer), t);   // glass that arrives with the map's models
  renderer.shadowMap.needsUpdate = true; prewarm(gen); later(() => prewarm(gen), 4000); later(() => prewarm(gen), 12000);   // again once the models have arrived
  storeysReset(M); packReset(scene);
  const jobs = [bakedLoad(M.light, T, MATS).catch(e => console.warn('baked light not loaded', e))];
  if (!Q.get('lite')) {   // ?lite=1 skips the heavy models (used by the automated tests)
    const keep = m => { if (!m || gen !== mapGen) { if (m) scene.remove(m); return; } if (m.isMesh) m.castShadow = m.receiveShadow = true; extras.push(m); renderer.shadowMap.needsUpdate = true; };
    if (M.veg) jobs.push(loadVegetation(scene, M).then(v => keep(v && v.mesh)).catch(e => console.warn('vegetation not loaded', e)));
    for (const c of M.cars || []) jobs.push(loadCar(scene, c.x, 0, c.z, Math.PI, c.length).then(keep).catch(e => console.warn('car not loaded', e)));
    if (M.parked) jobs.push(loadParkedCars(scene, M.parked).then(keep).catch(e => console.warn('parked cars not loaded', e)));
    if (world.gfx.load) jobs.push(world.gfx.load().then(m => { if (m && world.gfx.merge) try { const r = mergeStatic(m, 80, world.gfx.merge === 'byName', storeyCuts(M)); console.info('[BL] merged map pieces', r.before, '->', r.after); } catch (e) { console.warn('merge failed', e); } if (gen === mapGen) { scene.add(m); storeysCollect(m); } keep(m); }).catch(e => console.warn('map model not loaded', e)));   // e.g. the airport's jet
  }
  // the map counts as loaded once its models, the people's models, their glass and every shader and texture are on the GPU
  loading.gen = 0; loading.t0 = performance.now();
  // the opening film plays once per session, over the training room's first load
  loading.intro = M.intro && !M.training ? { gen, src: M.intro, t0: 0, done: false } : M.training && !loading.opened ? { gen, src: 'media/intro_game.mp4', game: true, t0: 0, done: false } : null;
  if (M.training) loading.opened = true;
  Promise.allSettled(jobs).then(() => charsIdle()).then(() => { if (gen !== mapGen) return; applyGfx(world, renderer); singlePass(scene); packTick(true); renderer.shadowMap.needsUpdate = true; return warmAll(gen); })
    .catch(e => console.warn('loading', e)).then(() => { if (gen !== mapGen) return; loading.gen = gen; console.info('[BL] map loaded in', ((performance.now() - loading.t0) / 1000).toFixed(1), 's'); });
}
// every texture the renderer has sent to the GPU (it asks its property store for each one as it uploads it), so the next map can
// take back whatever it does not use: labels, panels and decals made during a mission too, not just the map's models
const GPU_TEX = new Set();
{ const pg = renderer.properties.get.bind(renderer.properties);
  renderer.properties.get = o => { if (o && o.isTexture && !GPU_TEX.has(o)) { GPU_TEX.add(o); o.addEventListener('dispose', () => GPU_TEX.delete(o)); } return pg(o); }; }
// shaders compiled and textures uploaded now, under the loading screen, rather than as each first comes into view
function warmAll(gen) {
  prewarm(gen);
  const p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera));
  return Promise.resolve(p).catch(() => { }).then(() => { if (gen !== mapGen) return; const seen = new Set([BAKED.tex]);
    scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const t = m[k]; if (t && t.isTexture && !seen.has(t)) { seen.add(t); try { renderer.initTexture(t); } catch (e) { } } } });
    // and everything uploaded for earlier maps that nothing in this one uses comes off the GPU (people, props and maps from before:
    // they used to stay, about 100 MB after a few missions, until the headset ran out and new textures came out white). Anything
    // drawn again later is simply sent again.
    for (const t of [...GPU_TEX]) if (!seen.has(t) && !t.isRenderTargetTexture) t.dispose();
    return new Promise(r => setTimeout(r, 250)); });
}
loadMap(MAP_IDS.includes(Q.get('map')) ? Q.get('map') : 'training');
// ?draft=1: the level editor's TEST button. The draft from this device's editor plays solo, straight into the mission.
const DRAFT = (() => { if (!Q.get('draft')) return null; try { const d = JSON.parse(localStorage.getItem('bl_draft') || 'null'); if (!d) return null; registerMap(compileCustom(d, 'draft')); return d; } catch (e) { console.warn('draft not loaded', e); return null; } })();
// the tutorial: from the start screen (TUTORIAL button, the first-visit offer or ?tut=1) it runs solo; from the mission board, in place
let TUT = false; let tutSeen = false; try { tutSeen = !!localStorage.getItem('bl_tutseen'); } catch (e) { }
function armTutorial() { TUT = true; $('solo').checked = true; $('tutoffer').style.display = 'none'; try { localStorage.setItem('bl_tutseen', '1'); } catch (e) { } status('Tutorial: now pick ENTER VR, PLAY ON THIS PHONE / TABLET or Desktop. It runs solo in the training facility.'); $('tutbtn').classList.add('on'); }
$('tutbtn').onclick = armTutorial; $('tutgo').onclick = armTutorial; $('tutno').onclick = e => { e.preventDefault(); $('tutoffer').style.display = 'none'; try { localStorage.setItem('bl_tutseen', '1'); } catch (er) { } };
if (!tutSeen && !Q.get('draft')) $('tutoffer').style.display = 'block'; if (Q.get('tut')) setTimeout(armTutorial, 0);
if (DRAFT) { $('solo').checked = true; setTimeout(() => { status('Testing your draft "' + DRAFT.name + '": pick VR, phone or desktop. It plays solo.'); const a = $('editlink'); a.textContent = 'BACK TO THE EDITOR'; }, 0); }   // everyone arrives at the training facility; the mission board sends the squad out

const S = { drags: new Map(), doorBroken: [], hvtIds: [], rope: null, fly: null, fadeT: 0, ropeHint: '', mode: null, me: { id: 0, slot: 0, hp: 100, down: false, w: 0, med: false, fl: 2, sm: 1 }, doorTrap: level.doors.map(() => 0), deskCam: null, touch: false, tmove: { x: 0, y: 0 }, tmenu: false, figT: 0, lastPart: '', phase: 'lobby', timer: 600, doorOpen: level.doors.map(() => false), actors: new Map(), officers: new Map(), bombs: [], feetY: 0,
  net: 'offline', room: '', report: null, doorLocked: level.doors.map(() => false), bodyYaw: 0, panel: 'lobby', menu: false, deskPick: null, night: false, nvg: false, tool: 'hands', hintT: 0, wx: 'clear', wxPick: 'random', squad: [], secured: 0, civs: 5, defused: 0, light: false, now: 0, eye: 1.66, crouch: false, yaw: 0, pitch: 0, ads: false, reloading: false, tilt: +(localStorage.getItem('bl_tilt') || 0) };
S.nextMap = MISSION_IDS[0]; S.todPick = 'random'; S.raceT = 0;
// KILL HOUSE mode (lobby option): khPick the choice, kh this mission, khTop the boards fetched per map, khRank the last run's place
// SWAT role, remembered on this device (core ROLES)
S.role = (() => { try { return ROLES.includes(localStorage.getItem('bl_role')) ? localStorage.getItem('bl_role') : 'assault'; } catch (e) { return 'assault'; } })(); S.me.bag = 0;
S.khPick = false; S.diffPick = 'casual'; S.kh = false; S.khLeft = 0; S.khTop = {}; S.khRank = null;
const head = { pos: V(), quat: new THREE.Quaternion(), fwd: V(), yaw: 0 };
const status = t => { $('status').textContent = t; };
const lostHint = n => { if (n % 2 === 0) hint(head.pos.x + head.fwd.x * 1.2, head.pos.y - 0.1, head.pos.z + head.fwd.z * 1.2, 'CONNECTION LOST - REJOINING...'); };

// ---------- networking ----------
const net = {
  ws: null, host: null, timer: null,
  connect(room, name, solo) {
    return new Promise(res => {
      if (solo) { this.local(name); return res('solo'); }
      // quest-store: a dropped connection rejoins the same room by itself (a server update restarts every room; a headset can drop
      // off the network for a moment). Before, the world simply froze: nobody moved and shots went nowhere.
      let done = false; const fail = (e) => { if (done) { if (S.net === 'online' && this.ws === ws) { const code = e && e.code;
        if (code === 4001 || code === 4000 || code === 4002 || code === 4003) { S.net = 'lost'; status(code === 4001 ? 'Removed from the room.' : code === 4002 ? 'That game is no longer open.' : code === 4003 ? 'Your friend is on a full-game mission: join from their lobby, as a terrorist.' : 'Room full.'); return; }
        S.net = 'lost'; this.ws = null; status('Connection lost: rejoining room ' + room + '...'); this.rejoin(room, name, 0); } return; } done = true; this.ws = null; this.local(name); res('solo'); };
      let ws;
      try {
        ws = this.ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/' + room + '?name=' + encodeURIComponent(name) + storeUI.wsExtra(room, false));
        ws.onopen = () => { done = true; res('online'); }; ws.onmessage = e => { try { onMsg(JSON.parse(e.data)); } catch (err) { console.error(err); } }; ws.onerror = fail; ws.onclose = fail;
        setTimeout(() => { if (!done) { try { ws.close(); } catch { } fail(); } }, 5000);
      } catch { fail(); }
    });
  },
  rejoin(room, name, n) {
    if (S.net !== 'lost') return; lostHint(n);
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/' + room + '?name=' + encodeURIComponent(name) + storeUI.wsExtra(room, true)); let ok = false;
    ws.onopen = () => { ok = true; this.ws = ws; S.net = 'online'; status('Back in room ' + room + '.'); hint(head.pos.x + head.fwd.x * 1.2, head.pos.y - 0.1, head.pos.z + head.fwd.z * 1.2, 'RECONNECTED'); sfx.ok();
      ws.onclose = ws.onerror = (e) => { if (this.ws !== ws) return; const code = e && e.code; if (code === 4001 || code === 4000 || code === 4002 || code === 4003) { S.net = 'lost'; return; } S.net = 'lost'; this.ws = null; this.rejoin(room, name, 0); }; };
    ws.onmessage = e => { try { onMsg(JSON.parse(e.data)); } catch (err) { console.error(err); } };
    ws.onerror = ws.onclose = () => { if (ok) return; setTimeout(() => this.rejoin(room, name, n + 1), Math.min(5000, 1000 + n * 500)); };
  },
  local(name) { this.host = new RoomHost((id, o) => onMsg(JSON.parse(JSON.stringify(o)))); this.host.join(1, name); this.timer = setInterval(() => { const t = performance.now(); this.host.tick(); perf.simNote(performance.now() - t); }, TICK * 1000); },
  leave() { if (this.ws) { const w = this.ws; this.ws = null; w.onclose = w.onerror = w.onmessage = null; try { w.close(1000); } catch (e) { } } if (this.timer) { clearInterval(this.timer); this.timer = null; } this.host = null; },
  send(o) { if (o && window.__tut) window.__tut.note(o.t);
    // test mode: a pick of a test map carries this headset's tester token, so the room never has to have heard it before
    if (o && /^(choose|map|restart|start)$/.test(o.t) && TEST.ok && TEST.token && MAPS[o.m || o.map] && MAPS[o.m || o.map].test) o = { ...o, tt: TEST.token };
    // the role goes ahead of every mission start, so a tester switch flipped in between is honoured
    if (o && (o.t === 'start' || o.t === 'restart')) this.send({ t: 'role', r: myRole() });
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); else if (this.host) this.host.message(1, o); },
};

// ---------- voice chat (online rooms) ----------
const voice = createVoice(o => net.send(o));
$('voiceon').checked = voice.on; $('voiceon').onchange = e => { voice.setOn(e.target.checked); if (e.target.checked && !$('solo').checked) voice.startMic().then(ok => status(ok ? 'Microphone ready for squad voice chat.' : voice.err)); };
voice.getIce();
// a small speaker over a teammate's head while they talk
const TALK_MAT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#40e070'; g.beginPath(); g.moveTo(10, 24); g.lineTo(22, 24); g.lineTo(36, 10); g.lineTo(36, 54); g.lineTo(22, 40); g.lineTo(10, 40); g.fill(); g.strokeStyle = '#40e070'; g.lineWidth = 5; for (const r of [12, 22]) { g.beginPath(); g.arc(36, 32, r, -0.8, 0.8); g.stroke(); } const t = new THREE.CanvasTexture(c); return new THREE.SpriteMaterial({ map: t, depthTest: false, fog: false }); })();
function voiceLine() { if (S.net !== 'online' || !voice.on) return ''; return voice.mic ? (voice.muted ? 'MIC OFF' : 'MIC ON') : 'NO MIC'; }
function toggleMic() {
  if (!voice.mic) {   // quest-store: no microphone yet: ask for it now (the app's first request shows Android's permission prompt)
    if (!voice.on) voice.setOn(true);
    hint(head.pos.x + head.fwd.x, head.pos.y, head.pos.z + head.fwd.z, 'ASKING FOR THE MICROPHONE...');
    voice.startMic().then(ok => { if (ok) voice.unlock(); hint(head.pos.x + head.fwd.x, head.pos.y, head.pos.z + head.fwd.z, ok ? 'MIC ON' : 'NO MIC: ' + (voice.err || 'blocked').split(':')[0].toUpperCase()); if (S.menu) toggleMenu(true); });
    return;
  } voice.setMuted(!voice.muted); sfx.beep(null, voice.muted ? 500 : 900); hint(head.pos.x + head.fwd.x * 1.2, head.pos.y - 0.2, head.pos.z + head.fwd.z * 1.2, voice.muted ? 'MIC MUTED' : 'MIC ON'); }

// ---------- hands & guns ----------
const mkIn = () => ({ trig: 0, grip: 0, a: 0, b: 0, stick: 0, sx: 0, sy: 0, thumb: 0, trigT: 0 });
// the SWAT roles' props (models/props, tools/handheld_glb.py: pointing down the hand's -z, the grip at the origin): an empty slot in
// each hand that gets the model once it has loaded
// q295: the Breacher's breaching ram ("Battering Ram" by thecrazy_craft, Sketchfab Standard: obfuscated, tools/obf_glb.py) under
// the old sledgehammer's key: the network, the AI and the server still call it 'sledge'
const PROPS = { shotgun: 'models/props/shotgun.glb', sledge: 'models/props/ram.blx', shield: 'models/props/shield.glb' }, propP = {};
const propModel = k => propP[k] || (propP[k] = new Promise(res => (k === 'shield' || k === 'sledge' ? new ObfLoader() : new GLTFLoader()).load(PROPS[k], g => res(g.scene), undefined, () => res(null))));
// the riot shield is drawn at 115%. The ram (tools/handheld_glb.py: 0.86 m, its axis along -z, its two handles on top) has its
// origin in the rear handle's grip; the front handle's grip is RAM_FRONT, its striking face RAM_HEAD m in front of the rear grip
const PROP_SCALE = { shield: 1.15 }, RAM_HEAD = 0.75, RAM_FRONT = new THREE.Vector3(0, 0, -0.339);
// the riot shield's model came in with its printed front towards you: it is turned round so the back faces you, and moved so it
// still sits in front of the hand (the plate is SHIELD_DEPTH deep, grip at its back); it is drawn solid (cut out, not blended), so
// only its window, clear in the texture, is see-through
const SHIELD_DEPTH = 0.13;
function propSlot(k) { const g = new THREE.Group(); propModel(k).then(m => { if (m) { const c = m.clone(true); c.scale.multiplyScalar(PROP_SCALE[k] || 1); if (k === 'shield') { c.rotation.y = Math.PI; c.position.z = -SHIELD_DEPTH * PROP_SCALE.shield; c.traverse(o => { if (o.isMesh) { const mt = o.material = o.material.clone(); mt.transparent = false; mt.alphaTest = 0.5; mt.depthWrite = true; } }); } c.traverse(o => { if (o.isMesh) o.castShadow = false; }); g.add(c); } }); return g; }
const hands = [0, 1].map(i => { const h = { i, pos: V(), quat: new THREE.Quaternion(), active: false, item: null, magKind: null, support: false, rackG: null, rackStart: V(), rackDone: false, hold: null, aT: 0, vel: V(), last: V(), zone: null, in: mkIn(), prev: mkIn(), pad: null, xr: null, mags: { rifle: makeMag('rifle', true), pistol: makeMag('pistol', true) }, tools: { pick: makeTool('pick'), cutters: makeTool('cutters'), cam: makeTool('cam'), shotgun: propSlot('shotgun'), shield: propSlot('shield'), sledge: propSlot('sledge'), drone: tech.handModel() }, nades: { flash: makeNade('flash'), smoke: makeNade('smoke') }, pin: false }; for (const m of [...Object.values(h.mags), ...Object.values(h.tools), ...Object.values(h.nades)]) { m.visible = false; scene.add(m); }
  for (const m of Object.values(h.nades)) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0028, 6, 16), new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.8, roughness: 0.35 })); r.name = 'pin'; m.add(r); }
  return h; });
// The grenade's pin ring (q217): it sits at the top of the grenade in your hand, off to the side of its spoon; its place is found
// from the grenade's shape (the downloaded models arrive after the built-in ones, so it is found again when the shape changes).
function pinRing(m) { const r = m.getObjectByName('pin'); if (m.userData.pinGeo !== m.geometry) { m.userData.pinGeo = m.geometry; m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; r.position.set(b.min.x - 0.006, b.max.y - 0.012, 0); r.rotation.set(0, Math.PI / 2, 0); } return r; }
const PIN_TIP = { n: (() => { try { return +localStorage.getItem('bl_pintip') || 0; } catch (e) { return 0; } })() };
const press = (h, k) => h.in[k] > 0.5 && !(h.prev[k] > 0.5), released = (h, k) => !(h.in[k] > 0.5) && h.prev[k] > 0.5;
const buzz = (h, s, ms) => { try { h.pad && h.pad.hapticActuators && h.pad.hapticActuators[0] && h.pad.hapticActuators[0].pulse(s, ms); } catch { } };
const mkGun = (kind, mesh) => { scene.add(mesh); return { kind, st: createGun(kind), mesh, ud: mesh.userData, where: 'holster', mags: GUNS[kind].mags, kick: 0, flashT: 0 }; };
const guns = { rifle: mkGun('rifle', makeRifle(true, true)), pistol: mkGun('pistol', makePistol(true, true)) };
// quest-store: the sidearm drawn 1.6x its modelled size (it read as a toy in the hand). Its points (muzzle, sight, magwell) are in the
// mesh's own frame, so they scale with it; the grip stays at the hand because the gun frame's origin is the top of the grip.
// 1.6 asked for with the old .22; the 9 mm model a third smaller, a quarter larger (18 Nov), a sixth smaller (22 Nov), then 10% smaller (2 Dec)
const PISTOL_SCALE = 1.256;
guns.pistol.mesh.scale.setScalar(PISTOL_SCALE); for (const h of hands) h.mags.pistol.scale.setScalar(PISTOL_SCALE);
// quest-store: hands lock onto the gun. A held gun follows the controller (or, two-handed, the line to the support hand), and the
// hand drawn on it takes its pose from the gun: the gun hand round the pistol grip, the support hand round the foregrip, wherever
// the controllers really are. GRIP_AT: where the controller origin would be for a proper grip, in the gun's frame.
const GRIP_AT = { rifle: new THREE.Vector3(0, -0.035, 0.02), pistol: new THREE.Vector3(0, -0.03, 0.012), fore: new THREE.Vector3(0, -0.035, 0) };
let PISTOL_UNTILT = null; const lockQ = [new THREE.Quaternion(), new THREE.Quaternion()], lockP = [new THREE.Vector3(), new THREE.Vector3()];
function handOnGun(h) {
  if (!h.active) return null;
  const G = gunIn(h), o = hands[1 - h.i], OG = gunIn(o), q = lockQ[h.i], p = lockP[h.i];
  if (G) { q.copy(G.mesh.quaternion); if (G.kind === 'pistol' && S.mode === 'vr') q.multiply(PISTOL_UNTILT || (PISTOL_UNTILT = PISTOL_TILT.clone().invert())); G.mesh.localToWorld(p.copy(GRIP_AT[G.kind]).multiplyScalar(G.kind === 'pistol' ? 1 / PISTOL_SCALE : 1)); }
  else if (h.support && OG && OG.kind === 'rifle') { q.copy(OG.mesh.quaternion); OG.mesh.localToWorld(p.copy(OG.ud.fore).add(GRIP_AT.fore)); }
  // the ram: each hand drawn round its handle, palm down (the second hand on the front handle, the first on the rear one)
  else if (h.sledgeSup && sledgeIn(o)) { const m = o.tools.sledge; q.copy(m.quaternion).multiply(RAM_HAND[h.i]); sledgeHandle(m, h.pos, p); p.sub(v3.copy(FIST).applyQuaternion(q)); }
  else if (sledgeIn(h)) { const m = h.tools.sledge; q.copy(m.quaternion).multiply(RAM_HAND[h.i]); p.copy(m.position).sub(v3.copy(FIST).applyQuaternion(q)); }
  // the pump hand has a set grip, as the rifle's foregrip does: turned so its fist runs along the barrel, fingers round the pump
  else if (h.pumpSup && shotgunIn(o)) { const m = o.tools.shotgun; q.copy(m.quaternion).multiply(PUMP_GRIP[h.i]); m.localToWorld(p.copy(SG_PUMP).setZ(SG_PUMP.z + S.pump)).sub(v3.copy(FIST).applyQuaternion(q)); }
  // the shotgun's own hand stays on the wrist grip, however the gun is aimed
  else if (shotgunIn(h)) { const m = h.tools.shotgun; q.copy(m.quaternion); m.localToWorld(p.copy(SG_WRIST)).sub(v3.copy(FIST).applyQuaternion(q)); }
  else return h;
  return { pos: p, quat: q, pose: h.pose, i: h.i };
}
const gunIn = h => (h.item === 'rifle' || h.item === 'pistol') ? guns[h.item] : null;
// The SWAT role's gear is carried on your back, out of sight: reach over either shoulder and grip to draw it, grip again with that
// hand to put it back. The Technician's tablet is over the left shoulder and his drone over the right; every other role has one
// piece, the same over both. S.propHand: which hand holds the drawn piece (null: picked from the desktop tool keys instead).
const PERK_SLOTS = { breacher: ['sledge', 'sledge'], assault: ['shotgun', 'shotgun'], medic: ['shield', 'shield'], tech: ['cams', 'drone'] };
const PERK_NAME = { sledge: 'BREACHING RAM', shotgun: 'SHOTGUN', shield: 'RIOT SHIELD', cams: 'CAMERAS', drone: 'DRONE' };
const isPerk = k => !!PERK_NAME[k];
const perkSlot = side => { const r = PERK_SLOTS[myRole()]; return r && S.mode === 'vr' && !S.me.down && S.phase === 'active' ? r[side === 'L' ? 0 : 1] : null; };
function placeSlung() { if (!isPerk(S.tool)) S.propHand = null; }
// the ram's front handle: its grip (out), and how far p is from it
function sledgeHandle(m, p, out) { out.copy(RAM_FRONT).applyQuaternion(m.quaternion).add(m.position); return out.distanceTo(p); }
// How a hand sits on a ram handle: palm down on the bar across the top, the back of the hand up, the thumb side of the fist pointing
// in across the ram (right hand to the ram's left, left hand to its right). RAM_HAND[i]: the hand's turn in the ram's frame, from its
// fist line (FIST's slant, the same line the old sledgehammer's handle took) and its back (+x on the right hand, -x on the left)
const RAM_HAND = [1, -1].map(sg => {
  const xh = new THREE.Vector3(1, 0, 0), gh = new THREE.Vector3(0, Math.sin(1.22), -Math.cos(1.22)), A = new THREE.Matrix4().makeBasis(xh, gh, new THREE.Vector3().crossVectors(xh, gh));
  const bx = new THREE.Vector3(0, -sg, 0), bg = new THREE.Vector3(sg, 0, 0), B = new THREE.Matrix4().makeBasis(bx, bg, new THREE.Vector3().crossVectors(bx, bg));
  return new THREE.Quaternion().setFromRotationMatrix(B.multiply(A.transpose()));
});
const ramBoth = h => sledgeIn(h) && hands[1 - h.i].sledgeSup && hands[1 - h.i].active;
// q295: each squad member's role gear slung on his back, the same models as in the hand (sharing their geometry): the Breacher's
// ram, the Medic's riot shield, Assault's shotgun, the Technician's drone. Not on terrorists. SLING: [x, y, z, turn x, y, z] in the
// vest's frame (from the head: +z his back, +x his right)
const ROLE_GEAR = { breacher: 'sledge', assault: 'shotgun', medic: 'shield', tech: 'drone' };
// (q296: 10-15 cm further out: the shield and the ram went into the body's back)
const SLING = { sledge: [0.12, -0.86, 0.48, Math.PI / 2, 0, 0.55], shotgun: [-0.1, -0.74, 0.32, Math.PI / 2, 0, -0.45], shield: [0, -0.56, 0.33, 0, 0, 0], drone: [0, -0.48, 0.38, Math.PI / 2, 0, 0] };
function slungGear(o, role) {
  const k = role && o.team !== 'tango' ? ROLE_GEAR[role] || null : null; if (o.gearK === k) return; o.gearK = k;
  if (o.gearG) { if (o.gearG.parent) o.gearG.parent.remove(o.gearG); o.gearG = null; } if (!k) return;
  const g = o.gearG = new THREE.Group(), [x, y, z, rx, ry, rz] = SLING[k]; g.position.set(x, y, z); g.rotation.set(rx, ry, rz, 'ZXY'); o.body.torso.add(g);
  if (k === 'drone') g.add(tech.handModel());
  else propModel(k).then(m => { if (!m || o.gearG !== g) return; const c = m.clone(true); c.scale.multiplyScalar(PROP_SCALE[k] || 1); g.add(c); });
}
const sledgeIn = o => S.tool === 'sledge' && S.propHand === o.i && o.tools.sledge.visible;
const shotgunIn = o => S.tool === 'shotgun' && S.propHand === o.i && o.tools.shotgun.visible;
// Where a closed fist holds something, from the hand's own origin: the same spot the rifle's pistol grip sits in (FIST), and the
// line through the fist (a pistol grip's slant): the ram's handle bars run along it (RAM_HAND); the shotgun's wrist sits in the fist
// like the rifle's grip.
const FIST = new THREE.Vector3(0, -0.025, 0.015);
// the shotgun: its wrist just behind the trigger guard (model space) goes in the fist, so the index finger reaches the trigger;
// the pump (fore-end) is under the barrel, and racks back PUMP_TRAVEL
// The pump hand cups the fore-end from underneath, palm up, fingers curling up round the far side: in the gun's space the line
// through the fist runs along the barrel, the palm faces up, rolled 25 degrees toward the hand's own side. PUMP_GRIP[i] is that turn
// for hand i (0 left: palm is its +x; 1 right: palm is its -x).
const PUMP_GRIP = [1, -1].map(sg => {
  const g = new THREE.Vector3(0, Math.cos(0.35), -Math.sin(0.35)), x = new THREE.Vector3(sg, 0, 0), hand = new THREE.Matrix4().makeBasis(x, g, new THREE.Vector3().crossVectors(x, g));
  const Y = new THREE.Vector3(0, 1, 0), F = new THREE.Vector3(0, 0, -1), gun = new THREE.Matrix4().makeBasis(Y, F, new THREE.Vector3().crossVectors(Y, F));
  const q = new THREE.Quaternion().setFromRotationMatrix(gun.multiply(hand.transpose()));
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sg * 0.44).multiply(q);
});
const SG_WRIST = new THREE.Vector3(0, 0.05, -0.015), SG_PUMP = new THREE.Vector3(0, 0.062, -0.46), PUMP_TRAVEL = 0.09;
const fistAt = (h, out) => out.copy(FIST).applyQuaternion(h.quat).add(h.pos);
const PISTOL_TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.3);
// the rifle hangs across your front, muzzle to the left and a little down; the ram and shotgun hang head down on the left hip
// grab zones sit exactly where the holders are drawn on the vest and belt
const HOLSTER = Object.assign({}, RIG, { 'perk:L': [-0.17, -0.22, 0.2], 'perk:R': [0.17, -0.22, 0.2] }), HOLSTER_ROT = { rifle: [0, 1.45, 0.25, 'ZYX'], pistol: [-1.5, 0, 0, 'XYZ'] }, _he = new THREE.Euler();
const bodyPt = (off, out) => out.set(off[0], 0, off[2] + (S.mode === 'vr' ? (myBody.back || 0) - (myBody.skin ? SELF_BACK.gear : 0) : 0)).applyAxisAngle(UP, S.bodyYaw)   // gear moves back with your body as you look down
  .add(head.pos).setY(head.pos.y + off[1] + (S.mode === 'vr' ? SELF_BACK.up + (myBody.skin ? SELF_BACK.gup : 0) : 0));
// (q305) another player's gear in hand: built as your own is (the shield turned to face out, the drone's hand model)
Officer.prop = k => k === 'drone' ? tech.handModel() : propSlot(k);
const myBody = new Body(true); myBody.g.visible = false; scene.add(myBody.g);
const ropes = createRopes({ THREE, S, rig, head, get hands() { return hands; }, sfx, buzz: (...a) => buzz(...a), hint: (...a) => hint(...a), M: () => M, level: () => level, gunIn: h => gunIn(h), headWorld: () => headWorld(),
  climb: () => (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - S.tmove.y });
// the VR map editor (vredit.js): MAP EDITOR on the training board. It builds the draft map around you and hands it back for TEST PLAY.
const ED = createVREditor({ THREE, scene, rig, head, hands, S, sfx, buzz, headWorld, map: () => M, level: () => level, worldRoot: () => world.root,
  rebuild: doc => { registerMap(compileCustom(doc, 'draft')); loadMap('draft', 'day', true); }, refreshList: () => loadCustomList(), test: map => testDraft(map), exit: () => leaveEditor() });
function openEditor() {
  if (S.mode !== 'vr' || ED.on) return; sfx.click(); if (!S.edTest) ED.prev = { id: M.id, tod: world.tod };
  panel.mesh.visible = false; S.panel = null; S.menu = false; coach.mesh.visible = false; for (const h of hands) { h.hold = null; }
  ED.enter();
}
function leaveEditor() {   // back to the training facility (or wherever the room is now)
  const P = ED.pendingInit; ED.pendingInit = null;
  if (S.edTest) { S.edTest = false; net.send({ t: 'restart', wx: S.wxPick, map: 'training' }); }
  else if (P) { applyInit(P); placeAtSpawn(); showLobbyPanel(); }
  else { const pv = ED.prev || { id: 'training', tod: 'day' }; loadMap(pv.id, pv.tod, true); placeAtSpawn(); showLobbyPanel(); }
}
// TEST PLAY: the draft as a solo mission. From an online room this drops you to solo play (the server cannot load a draft).
function testDraft(map) {
  S.edTest = true; try { localStorage.setItem('bl_draft', JSON.stringify(map)); } catch (e) { } registerMap(compileCustom(map, 'draft'));
  const go = () => net.send({ t: 'start', wx: 'clear', map: 'draft', tod: map.style && map.style.night ? 'night' : 'day' });
  if (net.ws) { const w = net.ws; net.ws = null; w.onclose = w.onerror = w.onmessage = null; try { w.close(); } catch { } S.net = 'solo'; net.local((nameIn.value.trim() || 'Officer').slice(0, 14)); setTimeout(go, 400); }
  else go();
}
const angd = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
// quest-store: the flashlight is switched by its intensity, never by visible. Three.js builds every shader for the number of lights
// in view, so showing or hiding a light rebuilds them all: on a headset that was seconds of stutter each time a gun was drawn or
// holstered with the light on (in the casino, right after the rappel through the suite window). TORCH_I: its brightness when on.
const TORCH_I = 16, torch = new THREE.SpotLight(0xfff2dd, 0, 30, 0.44, 0.8, 1.6); scene.add(torch, torch.target);
const xrc = [0, 1].map(i => { const ray = renderer.xr.getController(i), grip = renderer.xr.getControllerGrip(i); rig.add(ray, grip); const o = { ray, grip, src: null }; ray.addEventListener('connected', e => { o.src = e.data; }); ray.addEventListener('disconnected', () => { o.src = null; }); return o; });
const TOOL_TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 4);   // cutters, door cam, lockpick: 45 degrees up
const tiltQ = new THREE.Quaternion(); const setTilt = d => { S.tilt = d; tiltQ.setFromAxisAngle(new THREE.Vector3(1, 0, 0), d * Math.PI / 180); localStorage.setItem('bl_tilt', d); }; setTilt(S.tilt);

function resetLoadout() {
  for (const m of RUB.list) scene.remove(m); RUB.list.length = 0;
  tech.reset(); SG.shells = 2; SG.spare = 10; SG.rl = 0;
  // fresh ammunition; whatever is already in your hands stays there
  // Assault carries two more rifle mags and one more pistol mag
  for (const k in guns) { const G = guns[k], mode = G.st.mode; G.st = createGun(k); G.st.mode = mode; G.mags = GUNS[k].mags + (myRole() === 'assault' ? (k === 'rifle' ? 2 : 1) : 0); G.kick = 0; }
  for (const h of hands) { if (h.item === 'mag') h.item = null; h.rackG = null; h.hold = null; }
  if (S.mode === 'desktop' && !gunIn(hands[1])) { guns.rifle.where = 1; hands[1].item = 'rifle'; }
  S.reloading = false;
}
// The casino's fly-in: everyone starts aboard the helicopter far out over the boulevard and it carries them to the hover over the roof.
// The rig rides along (moved by the helicopter's offset each frame); you can look around but not walk; the server keeps you at the hover
// point all along (poses go out with the offset taken off), and other officers aboard are drawn riding with it.
function flyIn() { S.fly = null; if (!M.fly || S.mode == null || !M.fly.aboard(head.pos.x, head.pos.z, S.feetY)) return; S.fly = { t: 0, off: new THREE.Vector3() }; S.fadeT = 1.2; carry(0); }
function carry(dt) {
  if (!S.fly) return; const F = M.fly; if (!F || S.phase !== 'active') { rig.position.sub(S.fly.off); S.feetY -= S.fly.off.y; S.fly = null; return; }
  S.fly.t += dt; const o = F.at(S.fly.t); v1.set(o[0], o[1], o[2]).sub(S.fly.off); rig.position.add(v1); S.feetY += v1.y; S.fly.off.add(v1);
  if (S.fly.t > F.T + F.drop) S.fly = null;
}
const flyV = new THREE.Vector3(), fo = p => S.fly ? flyV.copy(p).sub(S.fly.off) : p;   // a position as the server should see it
// Climbing: onto anything solid between knee and shoulder height with room on top (a counter, a crate, a parapet).
// VR: grip its top edge with an empty hand and pull down. Desktop: SPACE (or USE with nothing else in reach). Phone: USE.
function climbTo(L) { S.perch = L.b; S.crouch = false; headWorld(); rig.position.x += L.x - head.pos.x; rig.position.z += L.z - head.pos.z; S.feetY = L.y; headWorld(); sfx.step && sfx.step(v1.set(L.x, L.y, L.z), 'concrete'); for (const h of hands) { h.ledge = null; if (S.mode === 'vr') buzz(h, 0.6, 60); } }
function liftHint() {   // in the lift, or waiting at its door on the other floor
  const Lf = M.lift; if (!Lf || S.phase !== 'active') return ''; const c = Lf.car, x = head.pos.x, z = head.pos.z, k = Lf.stops.findIndex(y => Math.abs(S.feetY - y) < 1.5); if (k < 0) return '';
  const di = level.doors.findIndex(d => d.lift === k), open = !!S.doorOpen[di];
  if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return open ? 'STAY IN THE LIFT TO RIDE' : '';
  return !open && Math.hypot(x - (c.x0 + c.x1) / 2, z - (c.z1 + 1.1)) < 1.3 ? 'WAIT HERE: THE LIFT IS COMING' : '';
}
function tryClimb() { if (S.me.down || S.rope || S.fly || S.spec) return false; const L = ledgeNear(level, S.doorOpen, head.pos.x + head.fwd.x * 0.45, head.pos.z + head.fwd.z * 0.45, S.feetY, 0.6); if (!L) return false; climbTo(L); return true; }
function ledgeGrab(h) {
  if (S.rope || S.fly || S.spec) return; const L = ledgeNear(level, S.doorOpen, h.pos.x, h.pos.z, S.feetY, 0.3); if (!L || Math.abs(h.pos.y - L.y) > 0.35) return;
  h.ledge = { L, y: h.pos.y }; buzz(h, 0.4, 30); hint(h.pos.x, L.y + 0.35, h.pos.z, 'PULL DOWN TO CLIMB UP');
}
function ledgePull() { for (const h of hands) if (h.ledge && h.active) { if (!(h.in.grip > 0.5)) h.ledge = null; else if (h.pos.y < h.ledge.y - 0.2) climbTo(h.ledge.L); } }
// q286: the way a squad faces at the start: the map's own spawnYaw, or else toward the middle of its rooms (the club's, the winery's and
// the casino's squads start with the building behind the -z they faced by default)
function startYaw() {
  if (M.spawnYaw != null) return M.spawnYaw;
  const R = (M.rooms || []).filter(r => r[0] >= 0); if (!R.length || !M.spawn || !M.spawn.length) return 0;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const r of R) { x0 = Math.min(x0, r[2]); x1 = Math.max(x1, r[4]); z0 = Math.min(z0, r[3]); z1 = Math.max(z1, r[5]); }
  const [sx, sz] = M.spawn[0], dx = (x0 + x1) / 2 - sx, dz = (z0 + z1) / 2 - sz; return Math.hypot(dx, dz) < 1 ? 0 : Math.atan2(-dx, -dz);
}
function placeAtSpawn() {
  if (ED.on) return;   // building in the map editor: the editor keeps you where you are
  const sp = S.spawnAt, [x, z] = sp ? [sp[0], sp[2]] : M.spawn[S.me.slot % 4], fy = sp ? sp[1] : M.spawnY ?? (M.yAt ? M.yAt(0, x, z) : 0); S.feetY = fy; ropes.reset(); S.perch = null; rig.rotation.y = startYaw(); S.yaw = rig.rotation.y; S.pitch = 0;   // (spawnYaw: a map can face the squad where it is going, as the cruise ship's fly-in)
    // terrorist players start inside
  // q279: in the headset the whole play space is turned so that the way you are looking is the mission's start direction (toward the
  // house; it was the rig alone that turned, so you faced wherever you happened to be looking, often the road)
  if (S.mode === 'vr') { rig.rotation.y = startYaw() - new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y; S.yaw = rig.rotation.y;
    rig.position.y = fy; headWorld(); rig.position.x += x - head.pos.x; rig.position.z += z - head.pos.z; headWorld(); } else rig.position.set(x, fy, z);
}

// ---------- effects ----------
const tracers = Array.from({ length: 14 }, () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.8 })); l.visible = false; l.frustumCulled = false; l.userData.t = 0; scene.add(l); return l; });
let tracerI = 0;
function tracer(a, b) { const l = tracers[tracerI = (tracerI + 1) % tracers.length], p = l.geometry.attributes.position; p.setXYZ(0, a.x, a.y, a.z); p.setXYZ(1, b.x, b.y, b.z); p.needsUpdate = true; l.visible = true; l.userData.t = 0.07; }
const puffs = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: 0xcccccc, transparent: true })); m.visible = false; m.userData.t = 0; scene.add(m); return m; });
let puffI = 0;
function puff(p, color) { const m = puffs[puffI = (puffI + 1) % puffs.length]; m.position.set(p[0], p[1], p[2]); m.material.color.set(color); m.visible = true; m.userData.t = 0.3; }
const says = [];
// glass bursting out of a breach window: a spray of glints that falls and fades
const SHARDS = []; const shardM = new THREE.PointsMaterial({ color: 0xcfe6ff, size: 0.035, transparent: true, opacity: 0.9, depthWrite: false });
{ const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -500, 0]), 3)); scene.add(new THREE.Points(g, shardM)); }   // quest-store: one far-away point, so the shard shader is built with the rest at load (no hitch at the first broken window)
function shards(x, y, z, horiz) {
  const n = 90, pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = x + (Math.random() - 0.5) * (horiz ? 2 : 0.1); pos[i * 3 + 1] = y + (Math.random() - 0.5) * 2.4; pos[i * 3 + 2] = z + (Math.random() - 0.5) * (horiz ? 0.1 : 2); vel.push([(Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const p = new THREE.Points(g, shardM.clone()); scene.add(p); SHARDS.push({ p, vel, t: 0 });
}
function tickShards(dt) {
  for (let k = SHARDS.length - 1; k >= 0; k--) { const S2 = SHARDS[k], a = S2.p.geometry.attributes.position; S2.t += dt;
    for (let i = 0; i < S2.vel.length; i++) { const v = S2.vel[i]; v[1] -= 9.8 * dt; a.array[i * 3] += v[0] * dt; a.array[i * 3 + 1] = Math.max(-50, a.array[i * 3 + 1] + v[1] * dt); a.array[i * 3 + 2] += v[2] * dt; }
    a.needsUpdate = true; S2.p.material.opacity = Math.max(0, 0.9 - S2.t / 1.8); if (S2.t > 1.8) { scene.remove(S2.p); S2.p.geometry.dispose(); SHARDS.splice(k, 1); } }
}
function sayAt(x, y, z, text, color) { const s = label(text, color); s.position.set(x, y, z); scene.add(s); says.push({ s, t: 2.2 }); }
function say(actor, text, color) { const p = actor.g.position; sayAt(p.x, p.y + (actor.body.position.y < 0 ? 1.5 : 2.0), p.z, text, color); }
const bars = hands.map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.014), new THREE.MeshBasicMaterial({ color: 0x40ff80, depthTest: false, fog: false })); m.renderOrder = 997; m.visible = false; scene.add(m); return m; });
const veil = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ color: 0xaa0000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false })); veil.position.z = -0.3; veil.renderOrder = 998; camera.add(veil);
const downTag = label('OFFICER DOWN - WAIT FOR A TEAMMATE', '#ff8080', 768, 64); downTag.scale.set(1.2, 0.1, 1); downTag.position.set(0, 0, -1.2); downTag.visible = false; camera.add(downTag);
let hurtT = 0, flashWhite = 0;
// night vision: the scene is relit in amplified green (see gfx look), and a goggle mask narrows the view
const nvgMask = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 128, 60, 128, 128, 104); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, fog: false })); m.position.z = -0.32; m.renderOrder = 996; m.visible = false; camera.add(m); return m; })();
const nvgFlip = makeNvgFlip(camera, on => { S.nvg = on; applyLook(); });
// The vault bomb's clock, head-locked at the top of the view (VR and desktop) while it runs: red, flashing in its last minute.
// Its alarm chirps from the bomb itself: every second, twice a second in the last minute, four times in the last ten seconds.
const fuseTag = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 72; const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.031), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  m.position.set(0, 0.135, -0.5); m.renderOrder = 997; m.visible = false; camera.add(m); return { c, tex, m, shown: '', beepT: 0 }; })();
function fuseTick(dt) {
  const s = S.fuse, on = s != null && s >= 0 && S.phase === 'active' && !S.watch; fuseTag.m.visible = on && (s > 60 || (performance.now() % 1000) < 700);
  if (!on) { fuseTag.beepT = 0; return; }
  const txt = 'VAULT ' + Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  if (txt !== fuseTag.shown) { fuseTag.shown = txt; const k = fuseTag.c.getContext('2d'); k.clearRect(0, 0, 256, 72); k.fillStyle = 'rgba(20,0,0,0.65)'; k.fillRect(0, 0, 256, 72);
    k.strokeStyle = '#ff2a2a'; k.lineWidth = 3; k.strokeRect(2, 2, 252, 68); k.fillStyle = '#ff3a2a'; let px = 44; do k.font = 'bold ' + px + 'px monospace'; while (k.measureText(txt).width > 228 && (px -= 2) > 20); k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(txt, 128, 38); fuseTag.tex.needsUpdate = true; }
  const every = s <= 10 ? 0.25 : s <= 60 ? 0.5 : 1;
  if ((fuseTag.beepT -= dt) <= 0) { fuseTag.beepT = every; const b = S.fuseBomb; if (b) sfx.alarm(b.g.position.clone().setY(b.g.position.y + 0.3), s <= 60); }
}
// Bullet marks: a hole where a shot stops on a wall, floor or anything fixed; a starred hole in every pane it went through on the
// way (bullets pass glass). Worked out here from each shot's two ends against the level, so remote players' and suspects' shots
// mark the same spots. Pools of quads, oldest reused first; cleared with each new mission. Doors take none (they swing).
const marks = (() => {
  const tex = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const hole = tex(64, (k, n) => { const r = n / 2; let g = k.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, 'rgba(8,6,5,1)'); g.addColorStop(0.22, 'rgba(12,10,8,1)'); g.addColorStop(0.34, 'rgba(40,34,28,0.9)'); g.addColorStop(0.55, 'rgba(70,62,52,0.45)'); g.addColorStop(1, 'rgba(70,62,52,0)');
    k.fillStyle = g; k.fillRect(0, 0, n, n); });
  const star = tex(128, (k, n) => { const r = n / 2; k.strokeStyle = 'rgba(235,245,255,0.85)'; k.lineCap = 'round';
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + (i % 3) * 0.21, l = r * (0.55 + ((i * 37) % 10) / 22); k.lineWidth = 1.4 + (i % 2); k.beginPath(); k.moveTo(r, r);
      const mx = r + Math.cos(a + 0.12) * l * 0.5, my = r + Math.sin(a + 0.12) * l * 0.5; k.lineTo(mx, my); k.lineTo(r + Math.cos(a) * l, r + Math.sin(a) * l); k.stroke(); }
    k.lineWidth = 1.2; for (const q of [0.22, 0.38]) { k.beginPath(); for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI * 2, rr = r * q * (0.9 + (i % 3) * 0.08); i ? k.lineTo(r + Math.cos(a) * rr, r + Math.sin(a) * rr) : k.moveTo(r + rr, r); } k.stroke(); }
    const g = k.createRadialGradient(r, r, 0, r, r, r * 0.13); g.addColorStop(0, 'rgba(10,10,12,1)'); g.addColorStop(1, 'rgba(10,10,12,0)'); k.fillStyle = g; k.beginPath(); k.arc(r, r, r * 0.13, 0, 7); k.fill(); });
  const pool = (n, size, map, side) => { const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side, fog: true });
    const g = new THREE.PlaneGeometry(size, size), L = []; for (let i = 0; i < n; i++) { const q = new THREE.Mesh(g, m); q.visible = false; q.matrixAutoUpdate = false; q.renderOrder = 2; scene.add(q); L.push(q); } return { L, i: 0 }; };
  const W = pool(160, 0.07, hole, THREE.FrontSide), G = pool(60, 0.2, star, THREE.DoubleSide), up = new THREE.Vector3(), at = new THREE.Vector3(), hit = { box: null, glass: [] };
  const put = (P, p, n, spin) => { const q = P.L[P.i]; P.i = (P.i + 1) % P.L.length; q.position.set(p[0] + n[0] * 0.004, p[1] + n[1] * 0.004, p[2] + n[2] * 0.004);
    q.lookAt(at.set(q.position.x + n[0], q.position.y + n[1], q.position.z + n[2])); q.rotateZ(spin); q.updateMatrix(); q.visible = true; };
  // the face of a box nearest the point: its outward normal
  const faceN = (b, x, y, z) => { const c = [[x - b.x0, -1, 0, 0], [b.x1 - x, 1, 0, 0], [y - b.y0, 0, -1, 0], [b.y1 - y, 0, 1, 0], [z - b.z0, 0, 0, -1], [b.z1 - z, 0, 0, 1]]; let m = c[0]; for (const e of c) if (Math.abs(e[0]) < Math.abs(m[0])) m = e; return [m[1], m[2], m[3]]; };
  return {
    shot(o, h, stops) {   // o, h: Vector3; stops: did it stop on something fixed (not a person)?
      const dx = h.x - o.x, dy = h.y - o.y, dz = h.z - o.z, d = Math.hypot(dx, dy, dz); if (d < 0.05) return;
      const t = rayStatic(level, S.doorOpen, o.x, o.y, o.z, dx / d, dy / d, dz / d, d + 0.08, 'bullet', hit);
      for (const [tg, b] of hit.glass) { if (tg > d) break; const p = [o.x + dx / d * tg, o.y + dy / d * tg, o.z + dz / d * tg], thinX = b.x1 - b.x0 < b.z1 - b.z0;
        if (thinX) p[0] = (b.x0 + b.x1) / 2; else p[2] = (b.z0 + b.z1) / 2; put(G, p, thinX ? [dx > 0 ? -1 : 1, 0, 0] : [0, 0, dz > 0 ? -1 : 1], tg * 7.3); }
      if (!stops || !hit.box || hit.box === 'door' || t > d + 0.07) return;
      const p = [o.x + dx / d * t, o.y + dy / d * t, o.z + dz / d * t], n = hit.box === 'floor' ? [0, dy > 0 ? -1 : 1, 0] : faceN(hit.box, p[0], p[1], p[2]);
      put(W, p, n, t * 5.1);
    },
    clear() { for (const P of [W, G]) { for (const q of P.L) q.visible = false; P.i = 0; } },
  };
})();
const irLamp = new THREE.PointLight(0x58ff68, 0, 34, 1.1); camera.add(irLamp);   // the goggles' own illuminator: nearby surfaces read brighter, which gives depth
const weather = makeWeather(scene, () => level), WXS = ['random', 'clear', 'rain', 'fog', 'storm'];
const pickTeam = () => { const t = S.me.team === 'tango' ? 'swat' : 'tango'; S.me.team = t; myBody.setTeam(t); sfx.click(); net.send({ t: 'team', team: t }); showLobbyPanel(); };
const TODS = ['random', 'day', 'dusk', 'night'], cycleTod = () => { const T = (MAPS[S.nextMap] && MAPS[S.nextMap].tods) || ['day', 'night']; do S.todPick = TODS[(TODS.indexOf(S.todPick) + 1) % TODS.length]; while (S.todPick !== 'random' && !T.includes(S.todPick)); sfx.click(); if (M.training) net.send({ t: 'choose', tod: S.todPick }); };
const ROLE_NAME = { breacher: 'BREACHER', tech: 'TECHNICIAN', assault: 'ASSAULT', medic: 'MEDIC' };
// role gear is on your back: reach over a shoulder to draw it
const ROLE_INFO = { breacher: 'Breacher: breaching ram (on your back, two hands) for doors and marked walls; door camera.', tech: 'Technician: tablet over the left shoulder, drone over the right; defuses bombs by hand.', assault: 'Assault: pump shotgun (on your back), +2 rifle mags, +1 pistol mag, body armour.', medic: 'Medic: riot shield (on your back); heals officers who used their own med kit (4 a mission).' };
// SWAT roles are part of the main game (since q189; before that they were behind the tester switch)
const rolesOn = () => true;
const myRole = () => rolesOn() ? S.role : null;
const cycleRole = () => { if (S.phase === 'active' && !M.training) return; S.role = ROLES[(ROLES.indexOf(S.role) + 1) % ROLES.length]; try { localStorage.setItem('bl_role', S.role); } catch (e) { } sfx.click(); net.send({ t: 'role', r: myRole() }); };
const roleBtn = () => ['ROLE: ' + ROLE_NAME[S.role], 'role'];
const cycleKh = () => { S.khPick = !S.khPick; sfx.click(); net.send({ t: 'choose', kh: S.khPick }); if (S.khPick) khFetch(M.training ? S.nextMap : M.id); };
const khFetch = id => { if (!id || id.includes('_')) return; fetch('/api/kh?map=' + encodeURIComponent(id)).then(r => r.json()).then(j => { S.khTop[id] = j.top || []; if (S.panel === 'lobby' || S.panel === 'end') (S.panel === 'end' ? showEndPanel() : showLobbyPanel()); }).catch(() => { S.khTop[id] = 'off'; if (S.panel === 'lobby') showLobbyPanel(); }); };
const khRow = (r, i) => (i + 1) + '.  ' + fmtT(r.ms / 1000) + '   ' + r.names;
const khBoard = (id, k = 5) => { const t = S.khTop[id]; return !t ? ['Kill House board: loading...'] : t === 'off' ? ['Kill House board: needs the server (online rooms).'] : !t.length ? ['Kill House board: no times yet. Be the first.'] : ['KILL HOUSE BOARD', ...t.slice(0, k).map(khRow)]; };
const khBtn = () => ['KILL HOUSE: ' + (S.khPick ? 'ON' : 'OFF'), 'kh'];
// q240: difficulty, picked by the room owner with the mission: SWAT health, crossfire and revives (the sim has the numbers)
const noRevive = () => S.diff === 'expert' && !M.training && S.phase === 'active';   // q240
const BOT_R = 0.5;   // q240: how near you can stand to an AI officer (he gives way at 0.62)
const DIFF_TXT = { beginner: 'BEGINNER: 1.5x health, no crossfire.', casual: 'CASUAL: normal health, crossfire on.', expert: 'EXPERT: 0.75x health, crossfire on, no revives. +5 score.' };
const cycleDiff = () => { S.diffPick = DIFFS[(DIFFS.indexOf(S.diffPick) + 1) % DIFFS.length]; sfx.click(); net.send({ t: 'choose', df: S.diffPick }); };
const diffBtn = () => ['DIFFICULTY: ' + S.diffPick.toUpperCase(), 'df'];
const cycleWx = () => { S.wxPick = WXS[(WXS.indexOf(S.wxPick) + 1) % WXS.length]; sfx.click(); if (M.training) net.send({ t: 'choose', wx: S.wxPick }); };
// main breaker in the plant room: throw the lever to cut every light in the house
const breaker = (() => { const g = new THREE.Group(); const box = (w, h, d, c, x, y, z, basic) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic ? new THREE.MeshBasicMaterial({ color: c }) : new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); return m; };
  const lever = new THREE.Group(); lever.position.set(0.08, 0, 0.07); lever.add(box(0.05, 0.2, 0.04, 0xc02020, 0, 0.09, 0.03)); const led = box(0.035, 0.035, 0.01, 0x30ff60, -0.1, 0.2, 0.062, true);
  g.add(box(0.42, 0.62, 0.12, 0x555a60, 0, 0, 0), box(0.36, 0.5, 0.01, 0x3a3e44, 0, -0.03, 0.062), box(0.2, 0.05, 0.012, 0xe8d040, -0.02, 0.26, 0.062, true), lever, led);
  for (let i = 0; i < 6; i++) g.add(box(0.06, 0.035, 0.02, 0x15171a, -0.1, 0.1 - i * 0.06, 0.07)); scene.add(g); return { g, lever, led, cur: 0 }; })();
// The security laptop (map.laptop, chosen by core/level.js): the Technician hacks it to open the building's cameras to his tablet.
// The model is the club kit's laptop (tools/glb_pick.py), whose screen opens toward -z; a small screen glow turns green once hacked.
const laptop = (() => { const g = new THREE.Group(); g.visible = false; scene.add(g);
  new ObfLoader().load('models/props/laptop.glb', gl => { gl.scene.traverse(o => { if (o.isMesh) o.castShadow = false; }); g.add(gl.scene); }, undefined, () => { });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.17), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.35, depthWrite: false, fog: false })); glow.position.set(0, 0.13, -0.1); glow.rotation.x = -0.2; glow.rotation.y = Math.PI; g.add(glow);
  return { g, glow }; })();
const nearLaptop = (p, d) => !!M.laptop && !M.training && Math.hypot(p.x - M.laptop.x, p.y - M.laptop.y, p.z - M.laptop.z) < d;
const camsOpen = () => S.camsOn || M.training || !M.laptop;
const nearBreaker = (p, d) => !!M.breaker && Math.hypot(p.x - M.breaker.x, p.y - M.breaker.y, p.z - M.breaker.z) < d;
const lookFog = { c: new THREE.Color(), bg: new THREE.Color(), d: 0, on: false };   // the scene's own fog, for smoke to thicken without re-running the whole look
const applyLook = () => { GOG.night = S.night; world.look(S.night, S.nvg, S.wx); bakedLook(S.night, S.nvg); weather.set(S.wx, S.night, S.nvg); nvgMask.visible = S.nvg; irLamp.intensity = S.nvg ? (S.night ? 3.2 : 1.2) : 0; lookFog.on = false; };
function toggleNVG() { if (nvgFlip.busy()) return; const on = !S.nvg; sfx.nvg(on); nvgFlip.start(on); }   // the goggles flip down / up (js/store/nvgflip.js)
function hint(x, y, z, text) { if (S.now - S.hintT < 1.2) return; S.hintT = S.now; sayAt(x, y, z, text, '#ffd060'); sfx.beep(null, 300); }
// wounds: a leg hit slows you, an arm hit shakes your aim; a body diagram shows where you were hit
const PARTS = ['head', 'torso', 'armL', 'armR', 'legL', 'legR'], FIG = { head: [14, 0, 12, 12], torso: [10, 13, 20, 26], armL: [2, 13, 7, 26], armR: [31, 13, 7, 26], legL: [10, 40, 9, 34], legR: [21, 40, 9, 34] };
const legMul = () => [1, 0.65, 0.4][(S.me.w >> 4 & 1) + (S.me.w >> 5 & 1)] * (S.me.holding ? 0.5 : 1), armShake = () => [0, 0.012, 0.026][(S.me.w >> 2 & 1) + (S.me.w >> 3 & 1)];
// The damage figure (wrist and hit diagram): a SWAT officer in outline, helmet with ear cups, plate carrier, gloves, knee pads and
// boots, rifle hanging at the right side. Same six parts and the same 40 x 74 box as before (FIG); each part fills red when hurt.
// quest-store: the damage figure (wrist and HUD) is the soldier silhouette Jordan picked (22 Nov), traced into its six hit zones
// (tools: threshold, split at the neck, shoulders, hips and between the legs, a small gap between zones), 40 x 74 units.
const SWAT_FIG = (() => {
  const polys = list => (g, M) => { for (const pts of list) { pts.forEach(([a, b], i) => i ? g.lineTo(...M(a, b)) : g.moveTo(...M(a, b))); g.closePath(); } };
  return { head: polys([[[18.4,0.8],[17.3,2.0],[16.4,4.0],[16.4,7.0],[17.6,7.8],[17.7,9.3],[24.5,9.3],[24.7,8.9],[24.5,7.6],[25.4,7.0],[25.6,5.4],[25.3,3.8],[24.1,1.5],[23.1,0.6],[22.0,0.2],[19.7,0.2]]]),torso: polys([[[15.1,10.0],[14.5,10.6],[14.4,11.5],[12.5,13.0],[12.5,30.3],[13.2,30.6],[13.3,32.0],[13.5,32.3],[13.5,32.9],[13.2,33.6],[13.3,35.3],[13.0,36.2],[12.9,38.6],[12.5,40.0],[12.5,41.4],[29.5,41.4],[29.5,37.3],[29.1,35.6],[29.1,33.8],[28.8,33.3],[28.8,32.6],[29.5,32.4],[29.5,12.3],[28.6,11.6],[28.7,10.2],[28.5,9.8],[28.2,9.5],[26.2,9.5],[24.5,9.9],[24.5,9.5],[17.7,9.5],[17.4,10.3],[16.8,10.3],[16.4,9.8]]]),armL: polys([[[12.3,40.7],[11.8,42.0],[12.2,42.9],[12.1,46.5],[12.3,47.7]],[[12.3,13.1],[10.9,15.3],[9.3,17.3],[9.5,17.6],[9.5,18.2],[8.7,20.1],[8.6,22.2],[7.6,24.7],[6.1,29.5],[5.7,32.1],[5.7,34.2],[6.3,36.4],[6.0,39.6],[6.7,40.1],[6.7,40.7],[6.0,42.5],[8.4,42.5],[8.7,40.6],[9.5,40.5],[9.8,40.1],[9.8,37.9],[11.0,36.7],[11.2,36.1],[11.2,34.8],[10.9,34.2],[10.5,34.1],[10.5,33.6],[11.2,32.3],[11.6,30.0],[12.3,30.0]]]),armR: polys([[[29.7,38.9],[29.7,41.4],[30.6,41.4]],[[29.7,12.3],[29.7,32.4],[30.9,31.9],[31.6,31.8],[31.8,33.2],[32.3,34.1],[32.6,36.6],[31.5,38.5],[31.1,41.0],[31.9,41.0],[32.3,39.8],[32.9,39.8],[32.8,41.8],[32.2,43.0],[32.3,43.5],[32.6,43.6],[34.2,42.8],[35.7,41.0],[35.9,38.8],[35.7,36.1],[36.3,35.4],[36.4,32.7],[36.0,30.0],[36.0,27.8],[34.8,22.6],[34.0,20.4],[34.0,18.9],[33.3,17.4],[33.3,16.4],[31.6,14.3],[31.1,13.5]]]),legL: polys([[[21.0,41.6],[12.5,41.6],[12.5,48.1],[13.0,49.8],[12.9,51.4],[12.5,52.9],[12.5,54.2],[13.0,56.2],[13.5,57.3],[13.5,59.3],[14.2,60.8],[14.1,62.6],[15.5,63.8],[16.1,66.6],[16.1,67.7],[15.5,68.8],[12.7,71.9],[12.5,73.1],[13.2,73.6],[16.7,73.9],[17.7,73.6],[18.5,72.9],[20.0,72.7],[20.7,72.1],[20.1,68.3],[20.0,63.1],[20.8,62.3],[20.8,59.6],[20.2,57.6],[19.8,51.9],[20.1,51.2],[19.9,49.9],[20.5,48.2],[20.5,46.2],[21.0,44.2]]]),legR: polys([[[30.6,41.6],[21.2,41.6],[21.2,43.3],[21.7,43.3],[23.1,51.2],[23.1,53.0],[22.5,54.1],[22.2,56.6],[21.7,58.0],[21.6,58.9],[22.2,59.7],[22.2,60.6],[21.8,62.3],[21.2,63.6],[21.2,65.9],[22.4,67.3],[22.5,69.3],[22.8,70.1],[23.7,71.0],[25.2,71.5],[26.7,71.3],[27.3,70.4],[27.3,68.9],[26.0,65.4],[25.8,63.1],[26.5,61.0],[27.9,60.0],[27.9,58.6],[28.8,57.5],[28.9,56.3],[29.7,55.1],[30.2,53.5],[30.2,51.8],[30.0,51.3],[29.7,48.1],[30.5,46.5],[30.6,44.6],[30.2,42.4],[30.6,42.0]]]),
    lines: [], rifle: [[8.4,42.7],[5.8,42.7],[5.0,46.4],[4.9,48.5],[4.3,48.9],[4.4,49.5],[5.0,50.2],[4.9,51.6],[3.8,56.1],[3.5,56.1],[3.5,57.1],[4.3,57.1],[5.6,51.1],[6.4,49.1],[7.0,48.7],[7.3,47.4],[8.1,46.7],[8.6,44.7]] };
})();
function drawBody(g, x, y, k, flash) {
  const M = (a, b) => [x + a * k, y + b * k];
  PARTS.forEach((p, i) => { g.beginPath(); SWAT_FIG[p](g, M); g.fillStyle = p === flash ? '#ffffff' : S.me.w & (1 << i) ? '#e03030' : '#46505c'; g.fill('nonzero'); });
  g.save(); g.strokeStyle = 'rgba(8,12,18,0.55)'; g.lineWidth = Math.max(0.6, k * 0.55); g.lineJoin = 'round';
  for (const L of SWAT_FIG.lines) { g.beginPath(); L.forEach(([a, b], i) => i ? g.lineTo(...M(a, b)) : g.moveTo(...M(a, b))); if (L.length > 2) g.closePath(); g.stroke(); }
  g.beginPath(); SWAT_FIG.rifle.forEach(([a, b], i) => i ? g.lineTo(...M(a, b)) : g.moveTo(...M(a, b))); g.closePath(); g.fillStyle = '#1b222b'; g.fill(); g.strokeStyle = '#7d8794'; g.lineWidth = Math.max(0.6, k * 0.4); g.stroke();
  g.restore();
}
const fig = (() => { const c = document.createElement('canvas'); c.width = 96; c.height = 176; const tex = new THREE.CanvasTexture(c); const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.156), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, fog: false })); mesh.position.set(-0.17, -0.05, -0.5); mesh.renderOrder = 994; mesh.visible = false; camera.add(mesh); return { c, tex, mesh }; })();
function drawFig() { const g = fig.c.getContext('2d'); g.clearRect(0, 0, 96, 176); g.fillStyle = 'rgba(5,8,12,0.7)'; g.fillRect(0, 0, 96, 176); drawBody(g, 8, 8, 2, Math.floor(S.now * 5) % 2 ? S.lastPart : ''); g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.fillText(S.lastPart ? ({ head: 'HEAD', torso: 'TORSO', armL: 'LEFT ARM', armR: 'RIGHT ARM', legL: 'LEFT LEG', legR: 'RIGHT LEG' })[S.lastPart] : 'TREATED', 48, 170); fig.tex.needsUpdate = true; }
// the Medic's bag goes to the nearest hurt officer within reach first; then his own kit
function useMed() { if (S.me.down) return;
  if (myRole() === 'medic' && S.me.bag > 0) { let best = null, bd = 2; for (const [id, o] of S.officers) { if (o.down || o.team !== S.me.team || o.health >= 100) continue; const d = Math.hypot(o.g.position.x - head.pos.x, o.g.position.z - head.pos.z); if (d < bd) { bd = d; best = id; } } if (best != null) { net.send({ t: 'medheal', p: best }); return; } } if (S.me.med) { hint(head.pos.x + head.fwd.x, head.pos.y, head.pos.z + head.fwd.z, 'MED KIT USED'); return; } net.send({ t: 'heal' }); }
// tool wheel: hold the free hand's lower button, move the hand toward a wedge, let go
// PvP terrorist players: the lockpick locks a door, the cutters rig a wire trap (two of each)
const tangoTools = () => S.pvp && S.me.team === 'tango';
const toolLabel = (k, text) => !tangoTools() ? text : k === 'pick' ? 'LOCK (' + (S.me.locks || 0) + ')' : k === 'cutters' ? 'TRAP (' + (S.me.traps || 0) + ')' : text;
const WEDGE = [['pick', 'LOCKPICK', -90], ['cutters', 'CUTTERS', -30], ['cam', 'DOOR CAM', 30], ['med', 'MED KIT', 90], ['hands', 'HANDS', 150], ['nvg', 'NVG', 210]];
const wheel = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, fog: false })); mesh.renderOrder = 995; mesh.visible = false; scene.add(mesh); return { c, tex, mesh, open: false, hand: null, sel: undefined, items: WEDGE, kind: 'tools', title: '' }; })();
function drawWheel(sel) {
  if (sel === wheel.sel) return; wheel.sel = sel; const g = wheel.c.getContext('2d'); g.clearRect(0, 0, 256, 256);
  const tools = wheel.kind === 'tools'; for (const [k, text, deg] of wheel.items) { const a = deg * Math.PI / 180, on = k === sel, cur = tools && (k === S.tool || (k === 'nvg' && S.nvg)), used = tools && k === 'med' && S.me.med, span = Math.min(0.5, Math.PI / wheel.items.length - 0.02);
    g.beginPath(); g.moveTo(128, 128); g.arc(128, 128, 124, a - span, a + span); g.closePath(); g.fillStyle = on ? (used ? '#5a2a2a' : '#1f7a3d') : 'rgba(12,17,24,0.86)'; g.fill(); g.strokeStyle = cur ? '#7dffa0' : '#3a6ea5'; g.lineWidth = cur ? 5 : 2; g.stroke();
    g.fillStyle = used ? '#8a8f96' : '#fff'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold ' + (wheel.items.length > 6 ? 13 : 15) + 'px sans-serif'; const words = (used ? 'USED' : tools ? toolLabel(k, text) : text).split(' & '); words.forEach((w, i) => g.fillText(w + (i < words.length - 1 ? ' &' : ''), 128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84 + (i - (words.length - 1) / 2) * 16)); }
  g.beginPath(); g.arc(128, 128, 30, 0, 7); g.fillStyle = '#0c1118'; g.fill(); if (wheel.title) { g.fillStyle = '#7dffa0'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText(wheel.title, 128, 129); } wheel.tex.needsUpdate = true;
}
// who may use which tool (q295: the door cam is the Breacher's; anyone may try it in the training room)
const TOOL_ROLE = { cam: 'breacher', cams: 'tech', drone: 'tech', shotgun: 'assault', shield: 'medic', sledge: 'breacher' }, TOOL_LABEL = { cam: 'DOOR CAM', cams: 'CAMERAS', drone: 'DRONE', shotgun: 'SHOTGUN', shield: 'RIOT SHIELD', sledge: 'BREACHING RAM' };
// the Technician's wheel adds the camera tablet and the drone (the wedges spread round evenly)
const ROLE_TOOLS = { tech: [['cams', 'CAMERAS'], ['drone', 'DRONE']], assault: [['shotgun', 'SHOTGUN']], medic: [['shield', 'RIOT SHIELD']], breacher: [['sledge', 'BREACHING RAM']] };
const toolWedge = () => { const extra = ROLE_TOOLS[myRole()]; if (!extra || S.mode === 'vr') return WEDGE; const it = [...WEDGE.map(w => [w[0], w[1]]), ...extra]; return it.map((w, i) => [w[0], w[1], -90 + i * 360 / it.length]); };
function openWheel(h, items = toolWedge(), kind = 'tools', title = '') { wheel.items = items; wheel.kind = kind; wheel.title = title; wheel.open = true; wheel.hand = h; wheel.mesh.position.copy(h.pos); wheel.mesh.lookAt(head.pos); wheel.mesh.updateMatrixWorld(true); wheel.mesh.visible = true; wheel.sel = undefined; drawWheel(null); buzz(h, 0.4, 20); }
function wheelPick(h) {
  const p = wheel.mesh.worldToLocal(v1.copy(h.pos)); if (Math.hypot(p.x, p.y) < 0.04) return null;
  const a = Math.atan2(-p.y, p.x) * 180 / Math.PI; let best = null, bd = 999; for (const [k, , deg] of wheel.items) { let d = Math.abs(a - deg) % 360; if (d > 180) d = 360 - d; if (d < bd) { bd = d; best = k; } } return best;
}
function closeWheel(h) { const k = wheelPick(h); wheel.open = false; wheel.mesh.visible = false; if (wheel.kind === 'orders') { hideOrderAim(); if (k) { giveOrder(k, wheel.target); buzz(h, 0.6, 30); } return; } if (k === 'nvg') toggleNVG(); else if (k === 'med') useMed(); else if (TOOL_ROLE[k] && myRole() !== TOOL_ROLE[k] && !(k === 'cam' && M.training)) { hint(head.pos.x + head.fwd.x, head.pos.y, head.pos.z + head.fwd.z, (TOOL_LABEL[k] || k.toUpperCase()) + ': ' + ROLE_NAME[TOOL_ROLE[k]] + ' ONLY'); buzz(h, 0.3, 30); } else if (k) { S.tool = k; sfx.click(); buzz(h, 0.6, 30); } }

// ---------- squad orders (SWAT bots) ----------
// Point at something (free hand in VR, crosshair otherwise) and open the order wheel: the orders that fit what you point at, plus
// FOLLOW ME and HOLD. VR: hold Y/B (a tap still shouts). Desktop: hold G, move the mouse toward an order, let go. Phone: SQUAD.
const ORD = { follow: 'FOLLOW ME', hold: 'HOLD', move: 'MOVE THERE', open: 'OPEN', pick: 'PICK LOCK', kick: 'KICK', breach: 'BREACH & CLEAR', unwire: 'CUT WIRE', defuse: 'DEFUSE', detain: 'DETAIN', revive: 'REVIVE' };
const BOT_ST = ['FOLLOW', 'HOLD', 'MOVING', 'DOOR', 'BOMB', 'DETAIN', 'REVIVE', 'FIGHT'];
const BSAY = { reload: ['RELOADING', 'Reloading!'], follow: ['ON YOU', 'Moving with you'], hold: ['HOLDING', 'Holding here'], onit: ['COPY', 'Copy'], contact: ['CONTACT!', 'Contact!'], up: ["YOU'RE GOOD", 'Get up, you are good'], cuffed: ['RESTRAINED', 'Restrained'], bomb: ['ON THE BOMB', 'Working the bomb'], defused: ['BOMB SAFE', 'Bomb is safe'], wire: ['WIRE ON THE DOOR', 'Tripwire, cutting it'], nowire: ['NO WIRE', 'Door is clean'], locked: ['LOCKED', 'It is locked'], flash: ['FLASHBANG OUT', 'Flashbang out'], smoke: ['SMOKE OUT', 'Smoke out, I have you'], clear: ['CLEAR', 'Room clear'], breach: ['BREACHING', 'Breaching'], leave: ['HANDING OVER', ''] };
const botsUp = () => S.phase === 'active' && !M.training && S.me.team !== 'tango' && [...S.officers.values()].some(o => o.bot && !o.down);
const orderMark = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 28), new THREE.MeshBasicMaterial({ color: 0x40ff80, depthTest: false, fog: false, transparent: true })); orderMark.renderOrder = 996; orderMark.visible = false; scene.add(orderMark);
// while Y/B is held: a green laser from the hand and a ring on whatever it points at, with its name; let go to lock it and open the wheel
const orderLaser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0x40ff80, depthTest: false, fog: false, transparent: true, opacity: 0.8 })); orderLaser.renderOrder = 996; orderLaser.visible = false; orderLaser.frustumCulled = false; scene.add(orderLaser);
const orderTag = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, fog: false })); sp.scale.set(0.5, 0.125, 1); sp.renderOrder = 997; sp.visible = false; scene.add(sp); sp.userData = { c, t, txt: '' }; return sp; })();
function markOrder(T) {
  if (!T || T.kind === 'none') { orderMark.visible = orderTag.visible = false; return; }
  const far = Math.max(1, head.pos.distanceTo(v1.set(T.x, T.y, T.z)) / 4), sc = (T.kind === 'door' ? 1.7 : T.kind === 'bomb' ? 0.8 : T.kind === 'spot' ? 1 : 1.3); orderMark.scale.setScalar(sc * far); orderMark.visible = true;   // bigger with distance so it stays easy to see
  orderMark.position.set(T.x, T.kind === 'spot' ? T.y + 0.05 : T.y, T.z); if (T.kind === 'spot') orderMark.rotation.set(-Math.PI / 2, 0, 0); else orderMark.lookAt(head.pos);
  const u = orderTag.userData, txt = T.kind === 'door' ? (S.doorOpen[T.d] ? 'OPEN DOOR' : S.doorLocked[T.d] ? 'LOCKED DOOR' : 'DOOR') : T.name;
  if (u.txt !== txt) { u.txt = txt; const g = u.c.getContext('2d'); g.clearRect(0, 0, 256, 64); g.fillStyle = 'rgba(8,20,12,0.75)'; g.fillRect(0, 8, 256, 48); g.fillStyle = '#7dffa0'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 33); u.t.needsUpdate = true; }
  orderTag.scale.set(0.9 * far, 0.225 * far, 1); orderTag.position.set(T.x, T.y + (0.32 * sc + 0.12) * far, T.z); orderTag.visible = true;
}
function aimOrders(h) {   // the live pointer, every frame the button is held
  const o = h.pos, d = v2.set(0, 0, -1).applyQuaternion(h.quat).clone(), T = orderTarget(o.clone(), d); wheel.target = T; markOrder(T);
  const end = T.kind === 'none' ? o.clone().addScaledVector(d, 8) : new THREE.Vector3(T.x, T.y, T.z), pa = orderLaser.geometry.attributes.position;
  pa.setXYZ(0, o.x, o.y, o.z); pa.setXYZ(1, end.x, end.y, end.z); pa.needsUpdate = true; orderLaser.visible = true; return T;
}
function hideOrderAim() { orderLaser.visible = false; orderMark.visible = false; orderTag.visible = false; }
function orderTarget(o, d) {   // o, d: THREE.Vector3 ray
  let best = null, bs = 1e9; const v = new THREE.Vector3();
  const consider = (T, x, y, z, maxAng, maxD) => { v.set(x - o.x, y - o.y, z - o.z); const dist = v.length(); if (dist > maxD || dist < 0.2) return; v.normalize(); const a = v.angleTo(d); if (a > maxAng) return; const sc = a + dist * 0.004; if (sc >= bs) return;
    if (rayStatic(level, S.doorOpen, o.x, o.y, o.z, v.x, v.y, v.z, dist) < dist - 0.6) return;   // only what you can see: not a door behind a wall
    bs = sc; best = Object.assign(T, { x, y, z }); };
  S.bombs.forEach((b, i) => { if (!b.defused) consider({ kind: 'bomb', b: i, name: 'BOMB' }, b.g.position.x, b.g.position.y, b.g.position.z, 0.18, 20); });
  // (q246: a marked wall panel too, while the squad has an AI Breacher on his feet: only he can take it down)
  const aiBr = [...S.officers.values()].some(o => o.bot && !o.down && o.role === 'breacher');
  level.doors.forEach((D, i) => { if (D.hidden || Math.abs(D.y - (head.pos.y - 1.6)) >= 2) return;
    if (!D.panel) consider({ kind: 'door', d: i, name: 'DOOR' }, D.cx, D.y + 1.1, D.cz, 0.26, 18); else if (aiBr && !S.doorOpen[i]) consider({ kind: 'panel', d: i, name: 'WALL PANEL' }, D.cx, D.y + 1.1, D.cz, 0.26, 18); });
  for (const [id, a] of S.actors) { const st = a.st; if (a.kind === 'c' ? (st === 'u' || st === 'd' || st === 'x') : !(st === 's' || st === 'k' || st === 'i')) continue; const p = a.g.position; consider({ kind: 'npc', n: id, name: a.kind === 'c' ? 'HOSTAGE' : 'SUSPECT' }, p.x, p.y + (st === 'i' ? 0.3 : 1.0), p.z, 0.16, 20); }
  for (const [id, of] of S.officers) if (of.down && of.team !== 'tango') { const p = of.head.position; consider({ kind: 'down', p: id, name: of.name }, p.x, p.y, p.z, 0.2, 20); }
  if (best) return best;
  const t = rayStatic(level, S.doorOpen, o.x, o.y, o.z, d.x, d.y, d.z, 30); if (t < 30) { const x = o.x + d.x * (t - 0.3), z = o.z + d.z * (t - 0.3), y = level.groundY(x, z, o.y + d.y * t + 0.3); return { kind: 'spot', name: 'HERE', x, y, z }; }
  return { kind: 'none', name: '' };
}
function orderList(T) {
  const k = T.kind === 'door' ? (S.doorOpen[T.d] ? ['breach'] : [...(S.doorTrap[T.d] ? ['unwire'] : []), 'open', ...(S.doorLocked[T.d] ? ['pick'] : []), 'kick', 'breach']) : T.kind === 'panel' ? ['breach'] : T.kind === 'bomb' ? ['defuse'] : T.kind === 'npc' ? ['detain'] : T.kind === 'down' ? ['revive'] : T.kind === 'spot' ? ['move'] : [];
  const all = ['follow', 'hold', ...k], n = all.length; return all.map((key, i) => [key, ORD[key], -90 + i * 360 / n]);
}
function openOrders(h) { const o = h ? h.pos.clone() : head.pos.clone(), d = h ? new THREE.Vector3(0, 0, -1).applyQuaternion(h.quat) : head.fwd.clone(); const T = orderTarget(o, d); wheel.target = T; markOrder(T); return T; }
function giveOrder(k, T) { if (!k || !T) return; net.send({ t: 'order', k, d: T.d, b: T.b, n: T.n, p: T.p, x: T.x, y: T.y, z: T.z }); sfx.click(); }
// desktop / phone: the same wheel drawn as a ring of buttons over the screen
const OW = { open: false, mx: 0, my: 0, sel: null, items: [], T: null };
function openOW() {
  if (!botsUp()) { hint(head.pos.x + head.fwd.x * 1.5, head.pos.y, head.pos.z + head.fwd.z * 1.5, 'NO SQUAD BOTS'); return; }
  const T = openOrders(null), el = $('ow'); OW.T = T; OW.items = orderList(T); OW.open = true; OW.mx = OW.my = 0; OW.sel = null; el.innerHTML = '';
  const c = document.createElement('div'); c.className = 'owc'; c.textContent = T.name || 'SQUAD'; el.appendChild(c); c.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); closeOW(false); });
  for (const [k, text, deg] of OW.items) { const b = document.createElement('div'), a = deg * Math.PI / 180; b.className = 'owb'; b.textContent = text; b.dataset.k = k; b.style.left = (150 + Math.cos(a) * 112 - 52) + 'px'; b.style.top = (150 + Math.sin(a) * 112 - 22) + 'px';
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); OW.sel = k; closeOW(true); }); el.appendChild(b); }
  el.style.display = 'block';
}
function owMove(dx, dy) { OW.mx += dx; OW.my += dy; if (Math.hypot(OW.mx, OW.my) < 30) OW.sel = null; else { const a = Math.atan2(OW.my, OW.mx) * 180 / Math.PI; let bd = 999; for (const [k, , deg] of OW.items) { let d = Math.abs(a - deg) % 360; if (d > 180) d = 360 - d; if (d < bd) { bd = d; OW.sel = k; } } } for (const b of $('ow').querySelectorAll('.owb')) b.classList.toggle('on', b.dataset.k === OW.sel); }
function closeOW(pick) { if (!OW.open) return; OW.open = false; $('ow').style.display = 'none'; hideOrderAim(); if (pick && OW.sel) giveOrder(OW.sel, OW.T); }
function botSay(e) { const o = S.officers.get(e.p), L = BSAY[e.k]; if (!o || !L) return; const p = o.head.position; sayAt(p.x, p.y + 0.5, p.z, o.name + ': ' + L[0], '#a8ffb8');
  const now = performance.now(); if (now - (botSay.t[e.k] || 0) < 900) return;   // one voice per call-out: the whole squad answering "copy" at once is a mess
  if (sfx.vo('vo_o_' + e.k, p, 1.4)) { botSay.t[e.k] = now; return; }   // recorded radio line (SWAT walkie-talkie pack)
  if (L[1] && (e.k !== 'contact' || p.distanceTo(head.pos) < 25)) { botSay.t[e.k] = now; sfx.say(L[1], 0.9 + (o.slot || 0) * 0.08); } }
botSay.t = {};

// ---------- panels ----------
const BOARD_K = 1.3;   // quest-store: the start menu and mission board on the wall are drawn 30% larger (easier to read in the headset)
// the tactical look (2 Dec, from the radar reference): every board and menu
// menu boards are drawn 20% larger than their 1.6 x 1.2 m plane
const PANEL_SCALE = 1.2;
const TAC = { bg: '#030c06', grid: 'rgba(80,255,130,0.06)', dim: '#1f6a38', mid: '#5fd88a', hi: '#59ff8f', text: '#b8f5c9' };
// where each mission sits on the mission selector's maps: city, longitude, latitude, region
const GEO = { mansion: ['LOS ANGELES', -118.2, 34.1, 'na'], terminal: ['ROTTERDAM', 4.5, 51.9, 'eu'], grandprix: ['SPA', 5.9, 50.5, 'eu'], airport: ['FRANKFURT', 8.7, 50.1, 'eu'],
  casino: ['MACAU', 113.5, 22.2, 'as'], stadium: ['LONDON', -0.1, 51.5, 'eu'], club: ['BERLIN', 13.4, 52.5, 'eu'], winery: ['MENDOZA', -68.8, -32.9, 'sa'], bank: ['NEW YORK', -74.0, 40.7, 'na'],
  villa: ['SANTA BARBARA', -119.7, 34.4, 'na'], cruise: ['SOUTH ATLANTIC', -52.0, -36.0, 'sa'] };
// the world map shows regions; picking one zooms in to its missions. Region: name, west, east, top, bottom (degrees), where its
// label sits on the world map. Keep the bounds in step with tools/region_maps.py, which draws img/worldmap.png and img/map-<id>.png
const REGIONS = { na: ['NORTH AMERICA', -128, -62, 50.5, 25.5, 60, 300], sa: ['SOUTH AMERICA', -90, -30, -16.7, -39.3, 60, 420],
  eu: ['EUROPE', -8, 20, 56.3, 45.7, 260, 196], as: ['ASIA', 95, 135, 33.6, 18.4, 764, 360] };
const WORLD = [-180, 180, 78, -58];
const MAPBOX = { x: 40, y: 150, w: 944, h: 357 }, geoXY = (lon, lat, v = WORLD) => [MAPBOX.x + (lon - v[0]) / (v[1] - v[0]) * MAPBOX.w, MAPBOX.y + (v[2] - lat) / (v[2] - v[3]) * MAPBOX.h];
// mission pictures (img/maps/<id>.jpg, rendered from the game: tools/mapshots): beside the board on the options page, and in the news
const MAP_PHOTOS = ['villa', 'mansion', 'terminal', 'grandprix', 'airport', 'casino', 'stadium', 'club', 'winery', 'bank', 'cruise'], PHOTO = {}, mapPhoto = id => PHOTO[id] || (PHOTO[id] = Object.assign(new Image(), { src: 'img/maps/' + id + '.jpg' }));
const MAP_IMG = {}, mapImg = id => MAP_IMG[id] || (MAP_IMG[id] = Object.assign(new Image(), { src: id === 'world' ? 'img/worldmap.png' : 'img/map-' + id + '.png' }));
// The gear pictures (tools/kitshots: the game's own models) and simple drawings for the rest, for the briefing window
const KIT_FILES = ['rifle', 'pistol', 'suppressor', 'flash', 'smoke', 'sledge', 'shotgun', 'shield', 'drone'], KIT = {}, KIT_READY = { n: 0 };
const kitImg = k => KIT[k] || (KIT[k] = Object.assign(new Image(), { src: 'img/kit/' + k + '.png', onload: () => { KIT_READY.n++; } }));
function kitPic(g, k, x, y, s, again) {
  g.save(); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, y, s, s);
  const img = KIT_FILES.includes(k) ? kitImg(k) : k === 'butt' ? kitImg('rifle') : null;
  if (img) { if (img.complete && img.naturalWidth) { if (k === 'butt') { g.translate(x + s * 0.55, y + s * 0.5); g.rotate(-0.7); g.drawImage(img, -s * 0.62, -s * 0.62, s * 1.24, s * 1.24); g.restore(); g.save();
        g.strokeStyle = '#ffe08a'; g.lineWidth = 3; for (const r of [0.34, 0.42]) { g.beginPath(); g.arc(x + s * 0.55, y + s * 0.5, s * r, 1.9, 2.9); g.stroke(); } g.fillStyle = '#ffe08a'; g.font = 'bold ' + Math.round(s * 0.22) + 'px monospace'; g.fillText('!', x + s * 0.08, y + s * 0.85); }
      else g.drawImage(img, x, y, s, s); } else img.addEventListener('load', again, { once: true }); g.restore(); return; }
  const c = TAC.hi, w = s / 100; g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 3.5 * w; g.lineCap = 'round'; g.lineJoin = 'round'; g.translate(x, y); g.scale(w, w);
  const L = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }, C = (cx, cy, r, f) => { g.beginPath(); g.arc(cx, cy, r, 0, 6.283); f ? g.fill() : g.stroke(); };
  if (k === 'tablet') { g.strokeRect(14, 22, 72, 56); const im = mapPhoto('mansion'); if (im.complete && im.naturalWidth) g.drawImage(im, 19, 27, 62, 46); else im.addEventListener('load', again, { once: true }); g.fillStyle = '#ff4040'; C(74, 33, 3, true); g.fillStyle = '#e8fff0'; g.font = 'bold 9px monospace'; g.fillText('CAM 2', 22, 69); }
  else if (k === 'doorcam') { g.strokeRect(12, 28, 42, 32); g.fillStyle = '#e8fff0'; g.font = 'bold 9px monospace'; g.fillText('REC', 18, 54); L(54, 46, 82, 58, 82, 72); C(82, 76, 5, true); L(70, 84, 94, 84); }
  else if (k === 'cuffs') { C(35, 55, 17); C(65, 55, 17); L(48, 45, 52, 45); }
  else if (k === 'shout') { L(20, 42, 34, 42, 54, 26, 54, 74, 34, 58, 20, 58, 20, 42); for (const r of [12, 22, 32]) { g.beginPath(); g.arc(56, 50, r + 6, -0.6, 0.6); g.stroke(); } }
  else if (k === 'orders') { L(50, 18, 50, 82); L(18, 50, 82, 50); C(50, 50, 30); g.fillStyle = '#e8fff0'; C(50, 50, 6, true); }
  else if (k === 'nvg') { L(22, 40, 78, 40); C(36, 56, 12); C(64, 56, 12); L(50, 40, 50, 22); g.fillStyle = 'rgba(89,255,143,0.35)'; C(36, 56, 8, true); C(64, 56, 8, true); }
  else if (k === 'medkit') { g.strokeRect(22, 30, 56, 44); g.fillStyle = '#ff5050'; g.fillRect(45, 38, 10, 28); g.fillRect(36, 47, 28, 10); }
  else if (k === 'stopwatch') { C(50, 56, 28); L(50, 56, 50, 38); L(50, 56, 62, 62); L(44, 22, 56, 22); L(50, 22, 50, 28); }
  else if (k === 'pvp') { C(32, 38, 10); L(32, 48, 32, 72); C(68, 38, 10); L(68, 48, 68, 72); g.strokeStyle = '#ff6060'; L(42, 56, 58, 56); L(52, 50, 58, 56, 52, 62); }
  else if (k === 'clear' || k === 'day') { C(50, 50, 16); for (let a = 0; a < 8; a++) { const t = a * 0.785; L(50 + Math.cos(t) * 24, 50 + Math.sin(t) * 24, 50 + Math.cos(t) * 32, 50 + Math.sin(t) * 32); } }
  // q278: sunset, a half sun on the horizon
  else if (k === 'dusk') { g.beginPath(); g.arc(50, 58, 20, Math.PI, 0); g.stroke(); L(18, 58, 82, 58); for (let a = 1; a < 6; a++) { const t = Math.PI + a * 0.524; L(50 + Math.cos(t) * 26, 58 + Math.sin(t) * 26, 50 + Math.cos(t) * 34, 58 + Math.sin(t) * 34); } L(30, 68, 70, 68); }
  else if (k === 'night') { g.beginPath(); g.arc(50, 50, 26, 0.8, 5.5); g.arc(60, 40, 22, 5.0, 1.3, true); g.closePath(); g.stroke(); }
  else if (k === 'rain' || k === 'storm') { g.beginPath(); g.arc(38, 40, 14, 3.1, 4.9); g.arc(56, 36, 16, 3.8, 6.0); g.arc(68, 48, 10, 4.7, 1.6); g.lineTo(30, 58); g.arc(30, 48, 10, 1.6, 3.1); g.stroke();
    if (k === 'rain') for (const xx of [34, 50, 66]) L(xx, 66, xx - 6, 82); else { g.strokeStyle = '#ffe08a'; L(54, 62, 44, 76, 56, 76, 46, 92); } }
  else if (k === 'fog') { for (const yy of [34, 48, 62, 76]) L(18 + (yy % 3) * 4, yy, 82 - (yy % 4) * 3, yy); }
  else if (k === 'random') { g.strokeRect(26, 26, 48, 48); for (const [a, b] of [[38, 38], [62, 62], [50, 50], [38, 62], [62, 38]]) C(a, b, 4, true); }
  g.restore();
}
// what the briefing shows for your role, everyone, and the mission picked
const ROLE_KIT = {
  breacher: [['sledge', 'BREACHING RAM', 'Reach over a shoulder and grip the rear handle, then grip the front handle with your other hand. Drive it hard into a door or a cracked wall. Both hands, or it will not breach.'], ['doorcam', 'DOOR CAMERA', 'Tool wheel. Slide it under a door to see the room and any tripwire before you go in.']],
  tech: [['tablet', 'CAMERA TABLET', 'Left shoulder. Hack the security laptop, then flick through every camera in the building.'], ['drone', 'DRONE', 'Right shoulder. Trigger launches it; fly it ahead to scout. Three hits bring it down.']],
  assault: [['shotgun', 'STUN SHOTGUN', 'On your back. Stuns whoever it hits; suspects often give up. Pump between shots.'], ['rifle', 'MORE AMMO, ARMOUR', '+2 rifle magazines, +1 pistol magazine and body armour.']],
  medic: [['shield', 'RIOT SHIELD', 'On your back. Stops shots from the front; pistol only while you hold it.'], ['medkit', 'HEAL THE SQUAD', 'Tops up officers who already used their own med kit, 4 times a mission.']],
};
const EVERY_KIT = [
  ['flash', 'FLASHBANG', 'On your vest. Grip it, pull the ring with your other hand, throw. Stuns whoever sees it.'],
  ['smoke', 'SMOKE', 'Same three steps. Hides you crossing open ground or pulling a hostage out.'],
  ['butt', 'RIFLE BUTT', 'Swing the stock into a suspect. If he is flashed or stunned, he gives up.'],
  ['suppressor', 'SUPPRESSOR', 'On your sidearm (SETTINGS). Quieter shots: suspects hear less.'],
  ['cuffs', 'CUFFS', 'Grip a surrendered suspect or a hostage and hold to cuff them.'],
  ['shout', 'SHOUT', 'Tap B or Y: "POLICE!" Suspects may give up, hostages get down.'],
  ['orders', 'SQUAD ORDERS', 'Hold B or Y and point: stack up, breach, hold, follow.'],
  ['nvg', 'NIGHT VISION', 'Touch your helmet. For a power cut or a night mission.'],
];
const WX_TXT = { random: 'Weather picked when the mission starts.', clear: 'Clear: suspects see you from 22 m.', rain: 'Rain: they see a fifth less and hear less.', fog: 'Fog: they see less than half as far.', storm: 'Storm: noise carries half as far.' };
const TOD_TXT = { random: 'Day or night, picked at the start.', day: 'Daylight through the windows.', dusk: 'Sunset: low sun, long shadows, the lamps coming on.', night: 'Night: dark rooms. A flashlight gives you away. Night vision helps.' };
function briefFor(nx) {
  const mis = [[S.wxPick === 'random' ? 'random' : S.wxPick, 'WEATHER: ' + S.wxPick.toUpperCase(), WX_TXT[S.wxPick] || '']];
  if (nx && nx.tods) mis.push([S.todPick === 'random' ? 'random' : S.todPick, 'TIME: ' + S.todPick.toUpperCase(), TOD_TXT[S.todPick] || '']);
  if (S.khPick) mis.push(['stopwatch', 'KILL HOUSE', 'Kill every suspect, fastest time wins. No AI, no bombs, no surrenders.']);
  if (pvpOn()) mis.push(['pvp', 'PVP', 'Other players are the crew. Terrorists against the squad.']);
  return [{ head: 'YOUR ROLE: ' + (ROLE_NAME[S.role] || ''), items: ROLE_KIT[S.role] || [], big: true }, { head: 'EVERY OFFICER', items: EVERY_KIT }, { head: 'THIS MISSION', items: mis }];
}
// q315: the boards' canvases have half as many pixels again each way as the coordinates everything is drawn in (small text)
const BOARD_PX = 1.5, boardCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w * BOARD_PX; c.height = h * BOARD_PX; c.getContext('2d').setTransform(BOARD_PX, 0, 0, BOARD_PX, 0, 0); return c; };
class Panel {
  constructor() {
    this.c = boardCanvas(1024, 768); this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ map: this.tex, fog: false, toneMapped: false })); this.mesh.scale.setScalar(PANEL_SCALE); scene.add(this.mesh);
    this.cursor = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), new THREE.MeshBasicMaterial({ color: 0x40ff80, depthTest: false })); this.cursor.renderOrder = 999; this.cursor.visible = false; scene.add(this.cursor);
    this.btns = []; this.key = '';
    // the mission photo (quest-store, 8 Dec): a framed picture of the picked mission hung beside the board on its options page
    { const c = document.createElement('canvas'); c.width = 768; c.height = 480; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      this.photoC = c; this.photoT = t; this.photo = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.6), new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false }));
      this.photo.position.set(-1.36, 0.08, 0.02); this.photo.rotation.y = 0.15; this.photo.visible = false; this.mesh.add(this.photo); this.photoId = ''; }
    // the news window (quest-store, 9 Dec): its own board to the right of the welcome menu, so the menu keeps its room
    { const c = boardCanvas(768, 960); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      this.newsC = c; this.newsT = t; this.news = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.2), new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false }));
      this.news.position.set(1.36, 0, 0.02); this.news.rotation.y = -0.15; this.news.visible = false; this.mesh.add(this.news); this.newsKey = ''; }
    // the mission map's scan line: a soft bright band sweeping across the map, its own layer over the board (no redraw of the board)
    { const c = document.createElement('canvas'); c.width = 64; c.height = 4; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(90,255,140,0)'); gr.addColorStop(0.85, 'rgba(90,255,140,0.28)'); gr.addColorStop(1, 'rgba(180,255,200,0.9)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 4);
      const t = new THREE.CanvasTexture(c); this.scan = new THREE.Mesh(new THREE.PlaneGeometry(64 / 1024 * 1.6, MAPBOX.h / 768 * 1.2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
      this.scan.position.set(0, (0.5 - (MAPBOX.y + MAPBOX.h / 2) / 768) * 1.2, 0.003); this.scan.visible = false; this.mesh.add(this.scan); }
  }
  // the scan line crosses the map every 4 s while the map is up
  tickScan(t) { const on = this.mesh.visible && this.mapOn; this.scan.visible = on; if (on) this.scan.position.x = ((MAPBOX.x + ((t % 4) / 4) * MAPBOX.w - 32) / 1024 - 0.5) * 1.6; }
  // the tactical screen (2 Dec): dark green glass, a faint grid, bright green frame with corner brackets, monospace headings
  frame(g, title, sub) {
    g.fillStyle = TAC.bg; g.fillRect(0, 0, 1024, 768); g.strokeStyle = TAC.grid; g.lineWidth = 1;
    for (let x = 32; x < 1024; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 768); g.stroke(); } for (let y = 32; y < 768; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
    g.strokeStyle = TAC.dim; g.lineWidth = 2; g.strokeRect(10, 10, 1004, 748); g.strokeStyle = TAC.hi; g.lineWidth = 5;
    for (const [x, y, sx, sy] of [[10, 10, 1, 1], [1014, 10, -1, 1], [10, 758, 1, -1], [1014, 758, -1, -1]]) { g.beginPath(); g.moveTo(x + sx * 46, y); g.lineTo(x, y); g.lineTo(x, y + sy * 46); g.stroke(); }
    g.fillStyle = TAC.hi; let tf = 58; g.font = 'bold 58px monospace'; while (tf > 28 && g.measureText(title).width > 940) { tf -= 2; g.font = 'bold ' + tf + 'px monospace'; } g.textAlign = 'center'; g.fillText(title, 512, 84);
    g.font = '26px monospace'; g.fillStyle = TAC.mid; let sf = 26; while (sf > 16 && g.measureText(sub).width > 960) { sf -= 1; g.font = sf + 'px monospace'; } g.fillText(sub, 512, 128);
    g.strokeStyle = TAC.dim; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 146); g.lineTo(964, 146); g.stroke();
  }
  // drawn 14 px slimmer than its hit area (60 of 74), so rows of buttons have room between them
  button(g, b) {
    const back = b.act === 'close' || b.act === 'wx' || b.act === 'gfx' || b.act === 'tod' || b.act === 'kh' || b.act === 'df' || b.act === 'role' || b.act === 'home' || /back$|menu$/.test(b.act), red = b.act === 'team' && S.me.team === 'tango', gold = b.locked;
    g.fillStyle = red ? '#2a0c0a' : back ? '#08160d' : '#0b2a15'; g.fillRect(b.x, b.y + 7, b.w, b.h - 14); g.strokeStyle = red ? '#ff5a4a' : gold ? '#e0b040' : back ? TAC.dim : TAC.hi; g.lineWidth = 2.5; g.strokeRect(b.x + 1.5, b.y + 8.5, b.w - 3, b.h - 17);
    g.fillStyle = red ? '#ffb0a8' : gold ? '#ffe0a0' : back ? TAC.mid : '#d8ffe2'; let f = 26; g.font = 'bold ' + f + 'px monospace'; g.textAlign = 'center'; while (f > 14 && g.measureText(b.text).width > b.w - 48) { f -= 2; g.font = 'bold ' + f + 'px monospace'; } g.fillText(b.text, b.x + b.w / 2, b.y + b.h / 2 + f * 0.36);
  }
  // btns: [[label, action], ...] stacked upward from the bottom edge
  // opts.photo: a mission id whose picture hangs beside the board. A line may be { imgs: [mission ids], h } instead of text: a row
  // of small mission pictures with their names, h pixels tall
  draw(title, sub, lines, btns, opts) {
    this.setPhoto(opts && opts.photo); this.drawNews(opts && opts.news); if (opts && opts.brief) this.drawBrief(opts.brief);
    const imgKey = lines.map(l => l && l.imgs ? l.imgs.map(id => id + (mapPhoto(id).complete ? 1 : 0)).join() : '').join('');
    const key = title + sub + lines.map(l => l && l.imgs ? '#' : l && l.wrap ? l.wrap : l).join('|') + btns.join('|') + imgKey; if (key === this.key) return; this.key = key; this.mapOn = false;
    const g = this.c.getContext('2d'); this.frame(g, title, sub);
    // quest-store: the text lines squeeze (closer, then smaller) to fit above the buttons instead of running under them
    const nb = btns.length, rowsB = nb <= 3 ? nb : Math.ceil((nb - 1) / (nb - 1 > 8 ? 3 : 2)) + 1, topB = 676 - (rowsB - 1) * 86, rowsH = lines.reduce((a, l) => a + (l && l.imgs ? l.h : 0), 0), room = topB - 18 - 190 - rowsH;
    // q315: the biggest letters whose lines still clear each other (nine lines used to print over one another); a { wrap: text } line
    // is a paragraph, broken to the board's width at that size
    let fs = 29, step = 39, src = lines;
    do { fs--; g.font = fs + 'px sans-serif';
      lines = src.flatMap(l => { if (!l || !l.wrap) return [l]; const out = []; let q = ''; for (const w of l.wrap.split(/\s+/)) { const tr = q ? q + ' ' + w : w; if (q && g.measureText(tr).width > 904) { out.push(q); q = w; } else q = tr; } if (q) out.push(q); return out; });
      const n = lines.filter(l => !(l && l.imgs)).length; step = n > 1 ? Math.min(39, room / (n - 1)) : 39; } while (fs > 13 && step < fs * 1.24);
    g.textAlign = 'left'; let y = 190;
    for (const l of lines) {
      if (l && l.imgs) { this.photoRow(g, l.imgs, y - fs * 0.6, l.h - 12); y += l.h; g.font = fs + 'px sans-serif'; g.textAlign = 'left'; continue; }
      const [a, b] = Array.isArray(l) ? l : [l, null]; g.fillStyle = b != null && b < 0 ? '#ff8a8a' : TAC.text; { let f = fs; g.font = f + 'px sans-serif'; while (f > 13 && g.measureText(a).width > (b != null ? 820 : 904)) g.font = --f + 'px sans-serif'; } g.fillText(a, 60, y); g.font = fs + 'px sans-serif'; if (b != null) { g.textAlign = 'right'; g.fillText((b > 0 ? '+' : '') + b, 964, y); g.textAlign = 'left'; } y += step; }
    // up to three buttons stack full width; more than that, the settings go two to a row and the last (START) runs full width
    if (btns.length <= 3) this.btns = btns.map(([text, act], i) => ({ x: 232, y: 676 - (btns.length - 1 - i) * 86, w: 560, h: 74, text, act }));
    else { const n = btns.length - 1, cols = n > 8 ? 3 : 2, rows = Math.ceil(n / cols), bw = cols === 3 ? 292 : 447; this.btns = btns.slice(0, n).map(([text, act], i) => ({ x: 60 + (i % cols) * (bw + (cols === 3 ? 14 : 10)), y: 676 - 86 * (rows - Math.floor(i / cols)), w: bw, h: 74, text, act })); const [t, a] = btns[n]; this.btns.push({ x: 60, y: 676, w: 904, h: 74, text: t, act: a }); }   // more than 8 settings: three to a row
    for (const b of this.btns) this.button(g, b);
    this.tex.needsUpdate = true;
  }
  // the mission selector. region null: the world, with a labelled box per region that has missions (the box and the region are its
  // button). A region: its zoomed map, with a blip and a labelled box per mission (the box is its button). Buttons below.
  drawMap(sub, items, btns, info, region) {
    this.setPhoto(null); this.drawNews(null);
    const img = mapImg(region || 'world'), key = 'map' + (region || '') + sub + items.map(m => m.id + m.locked).join() + btns.join('|') + info + (img.complete ? 1 : 0); if (key === this.key) return; this.key = key; this.mapOn = true;
    const R = region && REGIONS[region], view = R ? R.slice(1, 5) : WORLD, xy = (lon, lat) => geoXY(lon, lat, view);
    const g = this.c.getContext('2d'); this.frame(g, R ? R[0] : 'SELECT MISSION', sub); const M0 = MAPBOX;
    // grid lines every 30 degrees on the world, every 5 on a region
    const gs = R ? 5 : 30; g.strokeStyle = TAC.dim; g.lineWidth = 1;
    for (let lon = Math.ceil(view[0] / gs) * gs; lon < view[1]; lon += gs) { const [x] = xy(lon, 0); g.beginPath(); g.moveTo(x, M0.y); g.lineTo(x, M0.y + M0.h); g.stroke(); }
    for (let lat = Math.floor(view[2] / gs) * gs; lat > view[3]; lat -= gs) { const [, y] = xy(0, lat); g.beginPath(); g.moveTo(M0.x, y); g.lineTo(M0.x + M0.w, y); g.stroke(); }
    if (img.complete && img.naturalWidth) { g.globalAlpha = 0.55; g.drawImage(img, M0.x, M0.y, M0.w, M0.h); g.globalAlpha = 1; } else img.onload = () => { this.key = ''; showLobbyPanel(); };
    g.strokeStyle = TAC.dim; g.lineWidth = 2; g.strokeRect(M0.x, M0.y, M0.w, M0.h);
    this.btns = [];
    const box = (bx, by, bw, bh, col, top, bottom, locked) => {
      g.fillStyle = 'rgba(3,14,7,0.88)'; g.fillRect(bx, by, bw, bh); g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      g.textAlign = 'left'; g.fillStyle = locked ? '#ffe0a0' : '#d8ffe2'; g.font = 'bold 19px monospace'; g.fillText(top, bx + 8, by + 19); g.fillStyle = locked ? '#c09040' : TAC.mid; g.font = '14px monospace'; g.fillText(bottom, bx + 8, by + 37);
    };
    const blip = (x, y, col, big) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, big ? 6 : 4, 0, 6.283); g.fill(); if (big) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 12, 0, 6.283); g.stroke(); } };
    if (!R) {
      // the world: each region with missions gets a bracket round its area, small blips for its missions and a label box
      for (const id of Object.keys(REGIONS)) {
        const ms = items.filter(m => m.region === id); if (!ms.length) continue;
        const [name, w, e, n, s, lx, ly] = REGIONS[id], [x0, y0] = xy(w, n), [x1, y1] = xy(e, s), all = ms.every(m => m.locked), col = all ? '#e0b040' : TAC.hi, bw = 210, bh = 44;
        g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([6, 5]); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]);
        for (const m of ms) blip(m.wx, m.wy, m.locked ? '#e0b040' : TAC.hi, false);
        const cx = Math.max(x0, Math.min(x1, lx + bw / 2)), cy = Math.max(y0, Math.min(y1, ly + bh / 2)), ex = lx + bw < x0 ? lx + bw : lx > x1 ? lx : lx + bw / 2, ey = ly + bh < y0 ? ly + bh : ly > y1 ? ly : ly + bh / 2;
        g.strokeStyle = col; g.globalAlpha = 0.7; g.beginPath(); g.moveTo(ex, ey); g.lineTo(cx, cy); g.stroke(); g.globalAlpha = 1;
        box(lx, ly, bw, bh, col, name, ms.length + (ms.length > 1 ? ' MISSIONS' : ' MISSION') + (all ? '  [FULL]' : ''), all);
        const pad = 12, rx = Math.min(x0, (x0 + x1) / 2 - 30) - pad, ry = Math.min(y0, (y0 + y1) / 2 - 20) - pad;
        this.btns.push({ x: lx, y: ly, w: bw, h: bh, text: name, act: 'region:' + id }, { x: rx, y: ry, w: Math.max(x1 - x0, 60) + 2 * pad, h: Math.max(y1 - y0, 40) + 2 * pad, text: '', act: 'region:' + id });
      }
    } else {
      // a region: the missions' label boxes stand in two columns at the map's sides (left half's missions on the left), each in
      // line with its blip where there is room, with a line to the blip
      const bw = 176, bh = 44, gap = 8, side = { L: [], R: [] };
      for (const m of items) { [m.x, m.y] = xy(m.lon, m.lat); side[m.x < M0.x + M0.w / 2 ? 'L' : 'R'].push(m); }
      for (const k of ['L', 'R']) {
        const col = side[k].sort((a, b) => a.y - b.y); let y = M0.y + 6;
        for (const m of col) { m.by = Math.max(y, m.y - bh / 2); y = m.by + bh + gap; }
        const over = y - gap - (M0.y + M0.h - 6); if (over > 0) for (const m of col) m.by -= over;
        // a blip too close to the map's edge for the column: its box goes on the blip's inner side instead of covering it
        for (const m of col) m.bx = k === 'L' ? (m.x - 30 < M0.x + 10 + bw ? m.x + 30 : M0.x + 10) : (m.x + 30 > M0.x + M0.w - 10 - bw ? m.x - 30 - bw : M0.x + M0.w - 10 - bw);
      }
      for (const m of items) {
        const col = m.locked ? '#e0b040' : TAC.hi, bx = m.bx, by = m.by;
        g.strokeStyle = col; g.globalAlpha = 0.7; g.lineWidth = 2; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(bx + (bx > m.x ? 0 : bw), by + bh / 2); g.stroke(); g.globalAlpha = 1;
        blip(m.x, m.y, col, true);
        box(bx, by, bw, bh, col, (m.name + (m.test ? ' (TEST)' : '')).slice(0, 15), m.city + (m.locked ? '  [FULL]' : ''), m.locked);
        this.btns.push({ x: bx, y: by, w: bw, h: bh, text: m.name, act: 'pick:' + m.id }, { x: m.x - 14, y: m.y - 14, w: 28, h: 28, text: '', act: 'pick:' + m.id });
      }
    }
    g.textAlign = 'center'; g.fillStyle = TAC.text; g.font = '24px sans-serif'; g.fillText(info, 512, 548);
    const n = btns.length, bw = n > 3 ? 292 : 300, per = n > 3 ? 3 : n, rows = Math.ceil(n / per);
    btns.forEach(([text, act], i) => { const r = Math.floor(i / per), c = i % per, inRow = Math.min(per, n - r * per), x0 = 512 - (inRow * bw + (inRow - 1) * 14) / 2; const b = { x: x0 + c * (bw + 14), y: 676 - (rows - 1 - r) * 86, w: bw, h: 74, text, act }; this.btns.push(b); this.button(g, b); });
    this.tex.needsUpdate = true;
  }
  // the news window: each item's heading, its text wrapped to the window, and its row of mission pictures; null or none hides it
  drawNews(items) {
    this.news.visible = !!(items && items.length); if (!this.news.visible) { this.newsBtns = []; return; } this.news.scale.setScalar(1); this.news.position.x = 1.36;
    const key = items.map(n => n.head + n.text + (n.btn ? n.btn[0] : '') + (n.imgs || []).map(id => id + (mapPhoto(id).complete ? 1 : 0)).join()).join('|'); if (key === this.newsKey) return; this.newsKey = key;
    const g = this.newsC.getContext('2d'), W = 768, Hh = 960;
    g.fillStyle = TAC.bg; g.fillRect(0, 0, W, Hh); g.strokeStyle = TAC.grid; g.lineWidth = 1;
    for (let x = 32; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, Hh); g.stroke(); } for (let y = 32; y < Hh; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = TAC.dim; g.lineWidth = 2; g.strokeRect(10, 10, W - 20, Hh - 20); g.strokeStyle = TAC.hi; g.lineWidth = 5;
    for (const [x, y, sx, sy] of [[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, Hh - 10, 1, -1], [W - 10, Hh - 10, -1, -1]]) { g.beginPath(); g.moveTo(x + sx * 46, y); g.lineTo(x, y); g.lineTo(x, y + sy * 46); g.stroke(); }
    g.fillStyle = TAC.hi; g.font = 'bold 54px monospace'; g.textAlign = 'center'; g.fillText('NEWS', W / 2, 82);
    g.strokeStyle = TAC.dim; g.lineWidth = 2; g.beginPath(); g.moveTo(48, 108); g.lineTo(W - 48, 108); g.stroke();
    // the text shrinks a step at a time until every item fits the window
    const wrap = (t, w) => { const out = []; let line = ''; for (const word of String(t).split(/\s+/)) { const tr = line ? line + ' ' + word : word; if (line && g.measureText(tr).width > w) { out.push(line); line = word; } else line = tr; } if (line) out.push(line); return out; };
    let fs = 30, lay;
    for (; fs >= 18; fs -= 2) {
      g.font = fs + 'px sans-serif'; lay = items.map(n => ({ n, lines: wrap(n.text || '', W - 120) }));
      const h = lay.reduce((a, it) => a + fs * 1.5 + it.lines.length * fs * 1.28 + (it.n.imgs ? 150 : 0) + (it.n.btn ? 84 : 0) + 30, 0); if (h <= Hh - 150) break;
    }
    let y = 156; g.textAlign = 'left'; this.newsBtns = [];
    for (const { n, lines } of lay) {
      g.fillStyle = TAC.hi; g.font = 'bold ' + Math.round(fs * 1.05) + 'px monospace'; g.fillText(n.head || '', 60, y); y += fs * 1.5;
      g.fillStyle = TAC.text; g.font = fs + 'px sans-serif'; for (const l of lines) { g.fillText(l, 60, y); y += fs * 1.28; }
      if (n.imgs) { const k = n.imgs.length, gap = 14, w = (W - 120 - gap * (k - 1)) / k, h = Math.min(130, w * 9 / 16);
        n.imgs.forEach((id, i) => { const x = 60 + i * (w + gap), im = mapPhoto(id), y0 = y - fs * 0.5;
          if (im.complete && im.naturalWidth) g.drawImage(im, x, y0, w, h); else { g.fillStyle = 'rgba(40,80,50,0.5)'; g.fillRect(x, y0, w, h); im.addEventListener('load', () => { this.newsKey = ''; showLobbyPanel(); }, { once: true }); }
          g.fillStyle = 'rgba(0,0,0,0.62)'; g.fillRect(x, y0 + h - 26, w, 26); g.fillStyle = '#e8fff0'; g.font = 'bold 16px monospace'; g.textAlign = 'center'; g.fillText(((MAPS[id] && MAPS[id].name) || id).slice(0, 14), x + w / 2, y0 + h - 8); if (MAPS[id] && MAPS[id].early) { g.fillStyle = '#ffd84a'; g.fillRect(x, y0, Math.min(w, 120), 20); g.fillStyle = '#111'; g.font = 'bold 13px monospace'; g.fillText('EARLY BUILD', x + Math.min(w, 120) / 2, y0 + 15); } g.textAlign = 'left';
          g.strokeStyle = TAC.hi; g.lineWidth = 2; g.strokeRect(x, y0, w, h); });
        y += 150; }
      // a news button (q221): drawn like the menu's, its place in the news canvas kept for probe()
      if (n.btn) { const b = { x: 60, y: y - fs * 0.4, w: W - 120, h: 66, text: n.btn[0], act: n.btn[1] }; this.button(g, b); g.textAlign = 'left'; this.newsBtns.push(b); y += 84; }
      y += 30;
    }
    this.newsT.needsUpdate = true;
  }
  // The briefing window (q217): on the mission options page, the same board as the news, to the right: your role's gear, what every
  // officer carries and can do, and this mission's settings, each with a picture (the gear as the game draws it, img/kit/; simple
  // drawings for the rest) and a line on how to use it.
  drawBrief(b) {
    const key = 'brief' + JSON.stringify(b) + KIT_READY.n; if (key === this.newsKey && this.news.visible) return; this.newsKey = key; this.news.visible = true;
    this.news.scale.setScalar(1.25); this.news.position.x = 1.48;   // a size up from the news: more to read
    const g = this.newsC.getContext('2d'), W = 768, Hh = 960;
    g.fillStyle = TAC.bg; g.fillRect(0, 0, W, Hh); g.strokeStyle = TAC.grid; g.lineWidth = 1;
    for (let x = 32; x < W; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, Hh); g.stroke(); } for (let y = 32; y < Hh; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = TAC.dim; g.lineWidth = 2; g.strokeRect(10, 10, W - 20, Hh - 20); g.strokeStyle = TAC.hi; g.lineWidth = 5;
    for (const [x, y, sx, sy] of [[10, 10, 1, 1], [W - 10, 10, -1, 1], [10, Hh - 10, 1, -1], [W - 10, Hh - 10, -1, -1]]) { g.beginPath(); g.moveTo(x + sx * 46, y); g.lineTo(x, y); g.lineTo(x, y + sy * 46); g.stroke(); }
    g.fillStyle = TAC.hi; g.font = 'bold 44px monospace'; g.textAlign = 'center'; g.fillText('BRIEFING', W / 2, 66);
    const wrap = (t, w) => { const out = []; let line = ''; for (const word of String(t).split(/\s+/)) { const tr = line ? line + ' ' + word : word; if (line && g.measureText(tr).width > w) { out.push(line); line = word; } else line = tr; } if (line) out.push(line); return out; };
    let y = 92;
    for (const sec of b) {
      g.textAlign = 'left'; g.fillStyle = TAC.mid; g.font = 'bold 22px monospace'; g.fillText(sec.head, 40, y + 22); g.strokeStyle = TAC.dim; g.lineWidth = 2; g.beginPath(); g.moveTo(40, y + 32); g.lineTo(W - 40, y + 32); g.stroke(); y += 42;
      const cols = 2, cw = (W - 80 - 16) / cols, th = sec.big ? 112 : 96, pic = th - 8;
      sec.items.forEach((it, i) => { const x = 40 + (i % cols) * (cw + 16), ty = y + Math.floor(i / cols) * (th + 8);
        g.fillStyle = 'rgba(20,60,35,0.55)'; g.fillRect(x, ty, cw, th); g.strokeStyle = TAC.dim; g.lineWidth = 1.5; g.strokeRect(x, ty, cw, th);
        kitPic(g, it[0], x + 4, ty + 4, pic, () => { this.newsKey = ''; showLobbyPanel(); });
        g.fillStyle = '#e8fff0'; g.font = 'bold 19px monospace'; g.textAlign = 'left'; g.fillText(it[1], x + pic + 14, ty + 26);
        g.fillStyle = TAC.text; g.font = '16px sans-serif'; wrap(it[2], cw - pic - 22).slice(0, 4).forEach((l, k) => g.fillText(l, x + pic + 14, ty + 48 + k * 18)); });
      y += Math.ceil(sec.items.length / cols) * (th + 8) + 10;
    }
    this.newsT.needsUpdate = true;
  }
  // a row of mission pictures, each with its name across the bottom (redrawn once each picture has loaded)
  photoRow(g, ids, y0, h) {
    const n = ids.length, gap = 18, w = Math.min((904 - gap * (n - 1)) / n, h * 16 / 9), x0 = 512 - (n * w + (n - 1) * gap) / 2;
    ids.forEach((id, i) => { const x = x0 + i * (w + gap), im = mapPhoto(id);
      if (im.complete && im.naturalWidth) g.drawImage(im, x, y0, w, h); else { g.fillStyle = 'rgba(40,80,50,0.5)'; g.fillRect(x, y0, w, h); im.addEventListener('load', () => { this.key = ''; showLobbyPanel(); }, { once: true }); }
      g.fillStyle = 'rgba(0,0,0,0.62)'; g.fillRect(x, y0 + h - 30, w, 30); g.fillStyle = '#e8fff0'; g.font = 'bold 18px monospace'; g.textAlign = 'center'; g.fillText(((MAPS[id] && MAPS[id].name) || id).slice(0, 18), x + w / 2, y0 + h - 9); if (MAPS[id] && MAPS[id].early) { g.fillStyle = '#ffd84a'; g.fillRect(x, y0, Math.min(w, 120), 20); g.fillStyle = '#111'; g.font = 'bold 13px monospace'; g.fillText('EARLY BUILD', x + Math.min(w, 120) / 2, y0 + 15); }
      g.strokeStyle = TAC.hi; g.lineWidth = 2; g.strokeRect(x, y0, w, h); });
  }
  // the framed mission picture beside the board: its picture, the mission's name and city under it; null hides it
  setPhoto(id) {
    id = id && MAP_PHOTOS.includes(id) ? id : ''; const im = id ? mapPhoto(id) : null, ready = im && im.complete && im.naturalWidth, k = id + (ready ? 1 : 0);
    this.photo.visible = !!id; if (!id || k === this.photoId) return; this.photoId = k;
    const c = this.photoC, g = c.getContext('2d'); g.fillStyle = TAC.bg; g.fillRect(0, 0, 768, 480);
    if (ready) g.drawImage(im, 14, 14, 740, 416); else { g.fillStyle = 'rgba(40,80,50,0.5)'; g.fillRect(14, 14, 740, 416); im.addEventListener('load', () => this.setPhoto(id), { once: true }); }
    g.strokeStyle = TAC.hi; g.lineWidth = 4; g.strokeRect(6, 6, 756, 468); g.fillStyle = TAC.hi; g.font = 'bold 26px monospace'; g.textAlign = 'left'; g.fillText((MAPS[id] && MAPS[id].name) || id, 18, 462);
    g.textAlign = 'right'; g.fillStyle = TAC.mid; g.font = '22px monospace'; g.fillText(GEO[id] ? GEO[id][0] : '', 750, 462); this.photoT.needsUpdate = true;
  }
  place(x, y, z, tx, tz, k) { if (k) this.mesh.scale.setScalar(k); this.mesh.position.set(x, y, z); this.mesh.lookAt(tx, y, tz); this.mesh.updateMatrixWorld(true); }
  // returns null = miss, '' = on the panel, or the action of the button under the ray; moves the cursor
  probe(o, d, show) {
    if (!this.mesh.visible) return null;
    const n = v3.set(0, 0, 1).applyQuaternion(this.mesh.quaternion), den = d.dot(n); if (den > -1e-4) return null;
    const t = v4.copy(this.mesh.position).sub(o).dot(n) / den; if (t < 0 || t > 30) return null;
    const p = v4.copy(d).multiplyScalar(t).add(o); if (show) this.cursor.position.copy(p);
    this.mesh.worldToLocal(p);
    // the news window beside the menu (a child of this panel, 768 x 960 canvas on a 0.96 x 1.2 plane): its buttons
    if (this.news && this.news.visible && this.newsBtns && this.newsBtns.length) { const N = this.news, nu = ((p.x - N.position.x) / (0.96 * N.scale.x) + 0.5) * 768, nw = (0.5 - (p.y - N.position.y) / (1.2 * N.scale.y)) * 960;
      if (nu >= 0 && nu <= 768 && nw >= 0 && nw <= 960) { if (show) this.cursor.visible = true; for (const b of this.newsBtns) if (nu > b.x && nu < b.x + b.w && nw > b.y && nw < b.y + b.h) return b.act; return ''; } }
    const u = (p.x / 1.6 + 0.5) * 1024, w = (0.5 - p.y / 1.2) * 768; if (u < 0 || u > 1024 || w < 0 || w > 768) return null;
    if (show) this.cursor.visible = true; for (const b of this.btns) if (u > b.x && u < b.x + b.w && w > b.y && w < b.y + b.h) return b.act; return '';
  }
}
const panel = new Panel();
const storeUI = makeStoreUI({ panel, S, voice, net, sfx, status, notify: t => hint(head.pos.x + head.fwd.x * 1.2, head.pos.y - 0.1, head.pos.z + head.fwd.z * 1.2, t), back: Object.assign(() => toggleMenu(true), { lobby: () => showLobbyPanel(), settings: () => showSettings() }), placeBoard: () => { const P = M.lobby; panel.place(P.x, P.y, P.z, P.tx, P.tz, BOARD_K); },
  play: (solo, name, room, tut) => { nameIn.value = name; roomIn.value = room; if (tut) TUT = true; initAudio(); if (connecting && S.room !== room) leaveRoom(); return connect(solo); } });
const coach = new Panel(); coach.mesh.scale.setScalar(0.7); coach.mesh.visible = false;   // the tutorial's own panel (VR)
const tut = window.__tut = createTutorial({ step: s => storeUI.social.step(s), THREE, scene, S, M: () => M, head, coach, sfx,
  hits: () => trainLine().hits, mag: k => guns[k].st.mag, yaw: () => S.mode === 'vr' ? head.yaw : S.yaw, holding: k => hands.some(h => h.item === k), botsUp: () => botsUp(),
  groundY: (x, z) => level.groundY(x, z, S.feetY + 0.5), say: t => sayAt(head.pos.x + head.fwd.x * 1.2, head.pos.y + 0.2, head.pos.z + head.fwd.z * 1.2, t, '#7dffa0'),
  toTraining: () => net.send({ t: 'restart', wx: S.wxPick, map: 'training' }),
  pickMission: (m, wx, tod) => { S.nextMap = m; S.wxPick = wx; S.todPick = tod; net.send({ t: 'choose', m, wx, tod }); showLobbyPanel(); } });
// PvP: each player picks a side on the board; one terrorist is enough to make the next mission a PvP round
const pvpOn = () => (S.squadT || []).some(t => t === 'tango');
const teamBtn = () => ['TEAM: ' + (S.me.team === 'tango' ? 'TERRORIST' : 'SWAT'), 'team'];
const squadLine = () => { const q = S.squad || [], T = S.squadT || [], cut = n => q.length > 4 ? String(n).slice(0, 7) : n;   // up to eight in a room: names shortened to fit
  if (!pvpOn()) return 'Squad: ' + (q.map(cut).join(', ') || '-');
  return 'PvP  -  SWAT: ' + (q.filter((n, i) => T[i] !== 'tango').map(cut).join(', ') || '-') + '   vs   T: ' + q.filter((n, i) => T[i] === 'tango').map(cut).join(', '); };
function showLobbyPanel() {
  if (S.menu) return;
  if (S.watch) { if (storeUI.holdsPanel()) return storeUI.redraw(); panel.mesh.visible = false; S.panel = null; return; }   // spectators get no boards: B or Y opens their menu
  if (storeUI.holdsPanel()) return storeUI.redraw(); if (S.panel === 'fit' && M.training) return showFit(false); if (S.panel === 'settings' && M.training) return showSettings(); if (M.training) return showBoard(); S.panel = 'lobby'; panel.mesh.visible = true; const P = M.lobby; panel.place(P.x, P.y, P.z, P.tx, P.tz, BOARD_K);
  panel.draw("YOU CAN'T HIDE", M.op + '  -  ' + (S.net === 'online' ? roomTag() : S.net === 'solo' ? 'Offline (no connection)' : 'connecting'),
    [squadLine(), ...M.brief, 'Free hand: grip/trigger = doors, stick click = KICK,', 'HOLD A/X = TOOL WHEEL, tap = light, tap B/Y = SHOUT, hold = SQUAD. Helmet = NVG.',
      'Gun hand A/X: drop mag  B/Y: bolt  stick: semi/auto. Radio: MENU', M.hint ? M.hint : M.id === 'mansion' ? 'Lights out: MAIN BREAKER in the basement plant room.' : M.id === 'grandprix' ? 'Lights out: MAIN BREAKER in the electrical room behind the garages.' : M.id === 'airport' ? 'Lights out: MAIN BREAKER in the electrical room behind airport police.' : 'Lights out: MAIN BREAKER in the operations building.'], [['MAP: ' + M.name + (M.test ? ' (TEST)' : ''), 'map'], ['WEATHER: ' + S.wxPick.toUpperCase(), 'wx'], ...(M.tods ? [['TIME: ' + S.todPick.toUpperCase(), 'tod']] : []), khBtn(), diffBtn(), ...(rolesOn() ? [roleBtn()] : []), teamBtn(), ...(storeUI.store ? [['MAIN MENU', 'home']] : []), ['START ' + (pvpOn() ? 'PVP ' : '') + 'MISSION', 'start']]);
}
// the mission board in the training room, in two steps (quest-store, 22 Nov): 1. pick the mission (built-in, published, a friend's
// map, or the map editor); 2. its options (weather, time where the map has it, team) and START MISSION. Online, the room owner picks;
// everyone else sees the choice. BODY FIT and TUTORIAL are on the main menu.
const BOARD_PAGE = 6;
function showBoard() {
  S.panel = 'lobby'; panel.mesh.visible = true; const P = M.lobby; panel.place(P.x, P.y, P.z, P.tx, P.tz, BOARD_K); const T = trainLine(), cu = S.customList.find(c => c.id === S.nextMap), nx = MAPS[S.nextMap] || (cu ? { name: cu.name + ' (LOADING)', op: cu.name + '  (by ' + cu.creator + ')' } : MAPS[MISSION_IDS[0]]);
  const sub = 'Training facility  -  ' + (S.net === 'online' ? roomTag() : S.net === 'solo' ? (TUT ? 'Tutorial' : 'Offline') : 'connecting'), range = 'Range: hits ' + T.hits + '/' + T.shots + ' (' + T.acc + '%)   kill house ' + T.run + ' (best ' + T.best + ')';
  const label = (id, m) => (m ? m.name + (m.test ? ' (TEST)' : '') : id) + storeUI.lockTag(id).replace('   [FULL GAME]', ' [FULL]');
  // the menu (quest-store, 2 Dec): SETTINGS, FRIENDS & PLAYERS, LAUNCH MISSION, and online OPEN ROOMS; offline, it says so at the top
  if (S.bstep === 'menu' || !S.bstep) {
    const req = storeUI.requests ? storeUI.requests() : 0, off = S.net !== 'online';
    // the news has its own window to the right of the menu (Panel.drawNews)
    return panel.draw(off ? 'OFFLINE MODE' : "YOU CAN'T HIDE", off ? 'No connection: you play alone, with AI officers' : sub,
      [squadLine(), ...(off ? ['Friends and other players come back when the connection does.'] : ['Friends can join you here. LAUNCH MISSION picks the job;', 'its settings open your squad to other players.']), range],
      [['LAUNCH MISSION', 'bmaps'], ...(off ? [] : [['OPEN ROOMS', 'st:rooms:home']]), ['FRIENDS & PLAYERS' + (req ? '  (' + req + ' NEW)' : ''), 'st:online'], ['SETTINGS', 'set:open']], { news: newsItems(Date.now(), !storeUI.unlock || storeUI.unlock.full()) });
  }
  if (!storeUI.isOwner()) return panel.draw('MISSION BOARD', sub, [squadLine(), 'Next: ' + nx.op + '  (' + nx.name + ')', ...(nx.story || []).map(l => '  ' + l), 'Weather ' + S.wxPick.toUpperCase() + (nx.tods ? ', time ' + S.todPick.toUpperCase() : '') + (S.khPick ? ',  KILL HOUSE' : ', ' + S.diffPick.toUpperCase()), '', 'The room owner picks the mission and starts it.', range], [teamBtn(), ...(rolesOn() ? [roleBtn()] : []), ['MAP EDITOR', 'edit'], ['BACK', 'bmenu']], { brief: briefFor(nx) });
  // step 1: which mission. The world map shows the regions; pick one to zoom in to its missions (player-made and unplaced maps: PLAYER MAPS)
  if (S.bstep === 'maps') {
    const geo = missions().filter(id => GEO[id]), items = geo.map(id => { const [city, lon, lat, region] = GEO[id], [wx, wy] = geoXY(lon, lat), m = MAPS[id]; return { id, name: m.name, city, lon, lat, region, wx, wy, locked: !!storeUI.lockTag(id), test: !!m.test }; });
    if (S.bcont && !items.some(m => m.region === S.bcont)) S.bcont = null;
    const others = [...missions().filter(id => !GEO[id]), ...S.customList.map(c => c.id).filter(id => !MISSION_IDS.includes(id))], buy = storeUI.unlock && !storeUI.unlock.full();
    if (S.bcont) return panel.drawMap(sub, items.filter(m => m.region === S.bcont), [['WORLD MAP', 'bworld'], ...(buy ? [['BUY THE FULL GAME', 'st:buyopen']] : []), ['BACK', 'bmenu']],
      'Point at a mission and pull the trigger.' + (buy ? '  Gold: full game.' : ''), S.bcont);
    return panel.drawMap(sub, items, [...(others.length ? [['PLAYER MAPS (' + others.length + ')', 'blist']] : []), ["FRIEND'S MAP", 'st:friend'], ...(S.mode === 'vr' ? [['MAP EDITOR', 'edit']] : []), ...(buy ? [['BUY THE FULL GAME', 'st:buyopen']] : []), ['BACK', 'bmenu']],
      'Point at a region to see its missions.' + (buy ? '  Gold: full game.' : ''), null);
  }
  if (S.bstep !== 'opts') {   // the list: player-made maps and any mission not on the world map
    const ids = [...missions().filter(id => !GEO[id]), ...S.customList.map(c => c.id).filter(id => !MISSION_IDS.includes(id))], pages = Math.max(1, Math.ceil(ids.length / BOARD_PAGE)); S.bpage = ((S.bpage | 0) % pages + pages) % pages;
    const page = ids.slice(S.bpage * BOARD_PAGE, S.bpage * BOARD_PAGE + BOARD_PAGE).map(id => [label(id, MAPS[id] || (S.customList.find(c => c.id === id) || {})), 'pick:' + id]);
    return panel.draw('PLAYER MAPS', sub + (pages > 1 ? '   ·   page ' + (S.bpage + 1) + ' of ' + pages : ''), [squadLine(), ids.length ? 'Maps made with the map editor, yours and published ones.' : 'No player maps yet: make one with the MAP EDITOR.'], [...page, ...(pages > 1 ? [['MORE MAPS', 'bpage']] : []), ['BACK', 'bmaps']]);
  }
  // step 2: its options, then go
  // (q315: the role and the range score are left to the briefing beside it and the first page: this one has the least room for text)
  const sq = squadLine(), opl = nx.op + '  (' + nx.name + ')' + storeUI.lockTag(S.nextMap), test = nx.test ? '   ·   Test map, test mode ' + (TEST.ok ? (TEST.off ? 'OFF' : 'ON') : 'NOT SET') + ', ' + BUILD : '';
  panel.draw('MISSION OPTIONS', sub, [...(sq.length < 28 ? [opl + '   ·   ' + sq] : [opl, sq]), ...(S.khPick ? [] : nx.story ? [{ wrap: nx.story.join(' ') }] : []), ...(S.khPick ? ['KILL HOUSE: kill every suspect, fastest time wins.' + test, 'No AI officers, no bombs, no surrenders. +10 s per hostage shot.', ...(nx.test || S.nextMap.includes('_') ? ['(No leaderboard on test or player-made maps.)'] : khBoard(S.nextMap, 3))] : [DIFF_TXT[S.diffPick] + test])],
    [['WEATHER: ' + S.wxPick.toUpperCase(), 'wx'], ...(nx.tods ? [['TIME: ' + S.todPick.toUpperCase(), 'tod']] : []), khBtn(), ...(S.khPick ? [] : [diffBtn()]), ...(rolesOn() ? [roleBtn()] : []), teamBtn(), ...(S.net === 'online' ? [['OTHER PLAYERS: ' + (storeUI.isOpen() ? 'WELCOME' : 'FRIENDS ONLY'), 'st:hostopen']] : []), ['CHANGE MISSION', 'bmaps'], ...(S.nextMap.startsWith('s_') ? [['REPORT THIS MAP', 'st:freport']] : []), ['START ' + (pvpOn() ? 'PVP ' : '') + 'MISSION', 'start']], { photo: S.nextMap, brief: briefFor(nx) });
}
// SETTINGS: on the board in the training room, or from the radio menu (then in front of you); BODY FIT only on the board
function showSettings() {
  const inMenu = S.menu; S.panel = 'settings'; panel.mesh.visible = true; if (inMenu) frontOfHead(1.3); else { const P = M.lobby; panel.place(P.x, P.y, P.z, P.tx, P.tz, BOARD_K); }
  const c = storeUI.callsign ? storeUI.callsign() : nameIn.value;
  panel.draw('SETTINGS', 'Callsign ' + c + (storeUI.edition ? '   ·   ' + storeUI.edition() : ''), ['Your callsign is what other players see.', 'Voice chat: ' + (voice.on ? (voice.mic ? 'on' : 'on, the microphone is not allowed yet') : 'off') + '.', 'Point at a button and pull the trigger.'],
    [['CALLSIGN: ' + String(c).split('-')[0], 'st:word'], ['NUMBER: ' + (String(c).split('-')[1] || ''), 'st:num'], [voice.on && !voice.mic ? 'VOICE CHAT: ALLOW MIC' : 'VOICE CHAT: ' + (voice.on ? 'ON' : 'OFF'), 'st:voice'], ['MUSIC: ' + (S.music === false ? 'OFF' : 'ON'), 'st:music'],
      ['SUPPRESSOR: ' + (SUPP.on ? 'ON' : 'OFF'), 'supp'], [gfxLabel(), 'gfx'], ...(DBG.on ? [['MOVEMENT: ' + (MOCAP.off ? 'CLASSIC' : 'RECORDED'), 'set:mocap'], ...(BAKED.on ? [['BAKED LIGHT: ' + (BAKED.off ? 'OFF' : 'ON'), 'set:baked']] : [])] : []), ...(S.mode === 'vr' && !inMenu ? [['BODY FIT', 'fit:open']] : []), ...(!inMenu ? [['TUTORIAL', 'st:tut']] : []), ['CREDITS', 'st:credits:0'], ['STORE CHECK', 'st:check'], ['BACK', 'set:back']]);
}
function pickMission(id) {
  sfx.click(); S.nextMap = id; S.bstep = 'opts'; if (S.khPick) khFetch(id); showLobbyPanel();
  ensureCustom(id).then(ok => { if (ok && S.nextMap === id) { net.send({ t: 'choose', m: id }); showLobbyPanel(); } });
}
// BODY FIT (training board, VR): slide your own body forward/back and up/down under the headset; kept on this device
// BODY FIT defaults (and what RESET goes back to): body 16 cm up, vest and belt gear 10 cm forward
const FIT0 = { d: SELF_BACK.d, up: 0.16, gear: 0.1, gup: 0 };
SELF_BACK.up = FIT0.up; SELF_BACK.gear = FIT0.gear; SELF_BACK.gup = FIT0.gup;
try { const f = JSON.parse(localStorage.getItem('bl_fit') || 'null'); if (f && Number.isFinite(f.d) && Number.isFinite(f.up)) { SELF_BACK.d = f.d; SELF_BACK.up = f.up; SELF_BACK.gear = Number.isFinite(f.gear) ? f.gear : Number.isFinite(f.nade) ? f.nade : 0; SELF_BACK.gup = Number.isFinite(f.gup) ? f.gup : 0; } } catch (e) { }
function fitStep(k) {
  if (k === 'reset') { SELF_BACK.d = FIT0.d; SELF_BACK.up = FIT0.up; SELF_BACK.gear = FIT0.gear; SELF_BACK.gup = FIT0.gup; }
  else { const [key, dv] = { fwd: ['d', -0.02], back: ['d', 0.02], up: ['up', 0.02], down: ['up', -0.02], nfwd: ['gear', 0.02], nback: ['gear', -0.02], gup: ['gup', 0.02], gdown: ['gup', -0.02] }[k]; SELF_BACK[key] = Math.round(Math.max(-0.2, Math.min(0.3, SELF_BACK[key] + dv)) * 100) / 100; }
  try { localStorage.setItem('bl_fit', JSON.stringify({ d: SELF_BACK.d, up: SELF_BACK.up, gear: SELF_BACK.gear, gup: SELF_BACK.gup })); } catch (e) { } sfx.click();
}
function showFit(place = true) {
  S.panel = 'fit'; panel.mesh.visible = true; if (place) frontOfHead(1.1);
  const cm = v => (v >= 0 ? '+' : '') + Math.round(v * 100) + ' cm';
  panel.draw('BODY FIT', 'Look down at yourself, then nudge the body until it sits right', ['Body  back ' + cm(SELF_BACK.d - FIT0.d) + ', up ' + cm(SELF_BACK.up) + '     Gear  forward ' + cm(SELF_BACK.gear) + ', up ' + cm(SELF_BACK.gup), 'GEAR moves everything on the vest and belt and where you grab it.'],
    [['BODY BACK', 'fit:back'], ['BODY FORWARD', 'fit:fwd'], ['BODY UP', 'fit:up'], ['BODY DOWN', 'fit:down'], ['GEAR FORWARD', 'fit:nfwd'], ['GEAR BACK', 'fit:nback'], ['GEAR UP', 'fit:gup'], ['GEAR DOWN', 'fit:gdown'], ['RESET', 'fit:reset'], ['DONE', 'fit:done']]);
}
function showEndPanel() {
  const R = S.report; if (!R || S.menu || S.panel === 'fb') return; S.panel = 'end'; panel.mesh.visible = true; frontOfHead(1.9);
  const tm = Math.floor(R.time / 60) + ':' + String(R.time % 60).padStart(2, '0');
  if (R.kh) {
    const k = S.khRank && S.khRank.ms === R.ms ? S.khRank : null, posted = R.ms && S.net === 'online' && !(MAPS[R.map] || {}).test && !String(R.map).includes('_');
    const extra = !R.ms ? [] : !posted ? ['Practice run: only online rooms post to the leaderboard.'] : k ? ['Leaderboard place: #' + k.rank + (k.best ? '  (your squad\'s best)' : ''), ...k.top.slice(0, 5).map(khRow)] : ['Posting your time...'];
    return panel.draw(R.result, R.ms ? 'KILL HOUSE   Time ' + fmtT(R.ms / 1000) : 'KILL HOUSE', [...R.lines.map(l => l[0]), ...extra], [...(S.edTest ? [['BACK TO THE EDITOR', 'edit']] : []), ['RESTART', 'start'], ['FEEDBACK & IDEAS', 'fb:open'], ['TRAINING', 'train']]);
  }
  panel.draw(R.result, R.pvp ? (R.winner === S.me.team ? 'YOUR SIDE WON' : 'YOUR SIDE LOST') + '   Time ' + tm : 'Grade ' + R.grade + '   Score ' + R.total + '/100   Time ' + tm, R.lines, [...(S.edTest ? [['BACK TO THE EDITOR', 'edit']] : []), ['RESTART', 'start'], ['FEEDBACK & IDEAS', 'fb:open'], ['TRAINING', 'train']]);
}
// A news button's page (q221, store/news.js LINKS), e.g. the Discord invite. Opened in its own window while the trigger's press
// still counts as the player's action, and VR is left running (q222): the Quest shows the window beside the game, as Kerbside's
// old stream-window button did. Ending the session here closed the store app. If the browser blocks it, the address is shown.
// q241: in the headset the window opens on the trigger's release (the session's 'select' event), which the browser counts as the
// player's action; the press itself is read in the frame loop, which only counted while an earlier action was still fresh, so the
// first press after coming back from another window was refused ("open it on your phone") and the second worked.
const LNK = { url: '', t: 0 };
function openLink(id) {
  const url = LINKS[id]; if (!url) return; sfx.click();
  if (renderer.xr.isPresenting) { LNK.url = url; LNK.t = performance.now(); return; }
  LNK.url = url; linkNow();
}
function linkNow() {
  const url = LNK.url; LNK.url = ''; if (!url || performance.now() - LNK.t > 3000 && renderer.xr.isPresenting) return; let w = null;
  try { w = window.open(url, '_blank'); if (w) w.opener = null; } catch (e) { }
  const say = t => hint(head.pos.x + head.fwd.x * 1.2, head.pos.y - 0.1, head.pos.z + head.fwd.z * 1.2, t);
  say(w ? 'Opening in its own window: the game keeps running' : 'Open ' + url.replace(/^https?:\/\//, '') + ' on your phone');
}
// FEEDBACK & IDEAS (q218): from the end-of-mission screen and the radio menu. Pick a topic, type with the headset's own keyboard (the
// Quest browser shows it for a text field in VR; elsewhere the page's own prompt), send: it goes to the studio's Discord channel
// (src/worker.js /api/feedback). The Quest keyboard starts a fresh text each time it opens, so typing again replaces the message.
const FB_TOPICS = ['idea', 'bug', 'map', 'other'], FB_NAME = { idea: 'IDEA / FEATURE', bug: 'BUG', map: 'MAP REQUEST', other: 'OTHER' };
const FBK = { el: null, want: false, from: 'end' };
function showFeedback() {
  S.panel = 'fb'; panel.mesh.visible = true; const F = S.fb || (S.fb = { topic: 'idea', text: '', status: '' });
  const words = F.text ? F.text.split(/\s+/) : [], lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > 58) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); } if (cur) lines.push(cur);
  panel.draw('FEEDBACK & IDEAS', 'Tell us anything: bugs, ideas for new features, maps you want to play', ['We read every one. Please leave out personal details.', 'Sent without your name, so we can\'t answer it here. Want a reply?', 'Ask on our Discord: JOIN THE DISCORD on the news board.', 'Topic: ' + FB_NAME[F.topic],
    ...(lines.length ? ['Your message (' + F.text.length + '/500):', ...lines.slice(0, 6).map(l => '  ' + l), ...(lines.length > 6 ? ['  ...'] : [])] : ['Your message: nothing yet. Pick TYPE A MESSAGE.']), ...(F.status ? ['', F.status] : [])],
    [['TOPIC: ' + FB_NAME[F.topic], 'fb:topic'], [F.text ? 'TYPE AGAIN' : 'TYPE A MESSAGE', 'fb:type'], ['SEND', 'fb:send'], ['BACK', 'fb:back']]);
}
function fbAct(k) {
  const F = S.fb || (S.fb = { topic: 'idea', text: '', status: '' }); sfx.click();
  if (k === 'open') { FBK.from = S.menu ? 'radio' : 'end'; F.status = ''; return showFeedback(); }
  if (k === 'topic') { F.topic = FB_TOPICS[(FB_TOPICS.indexOf(F.topic) + 1) % FB_TOPICS.length]; return showFeedback(); }
  if (k === 'back') { S.panel = null; if (S.menu) return toggleMenu(true); if (S.phase === 'ended') return showEndPanel(); return toggleMenu(false); }
  if (k === 'type') {
    let el = FBK.el; if (!el) { el = FBK.el = document.createElement('textarea'); el.maxLength = 500; el.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;border:0;padding:0';
      document.body.appendChild(el); el.addEventListener('input', () => { F.text = el.value.slice(0, 500); F.status = ''; if (S.panel === 'fb') showFeedback(); }); }
    const ses = renderer.xr.getSession && renderer.xr.getSession();
    if (!ses) { const t = prompt('Your feedback or idea (up to 500 characters):', F.text); if (t != null) { F.text = t.slice(0, 500); F.status = ''; } return showFeedback(); }
    if (!ses.isSystemKeyboardSupported) { F.status = 'This headset has no keyboard in VR: send it from the game on a computer or phone instead.'; return showFeedback(); }
    // focus now, and again on the trigger's release: the keyboard wants a user's action
    el.value = F.text; FBK.want = true; try { el.focus(); } catch (e) { }
    F.status = 'Type on the keyboard, then close it to come back.'; return showFeedback();
  }
  if (k === 'send') {
    if ((F.text || '').trim().length < 3) { F.status = 'Type a message first.'; return showFeedback(); }
    F.status = 'Sending...'; showFeedback();
    const body = { topic: F.topic, text: F.text, map: M.training ? (S.report && S.report.map) || 'training' : M.id, build: BUILD, plat: storeUI.store ? 'Quest app' : S.mode === 'vr' ? 'VR browser' : S.touch ? 'phone' : 'desktop', full: !!(storeUI.unlock && storeUI.unlock.full()), where: FBK.from };
    fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json()).catch(() => ({ ok: false, why: 'net' })).then(r => {
      if (r.ok) { F.text = ''; if (FBK.el) FBK.el.value = ''; F.status = 'Sent. Thank you! It goes straight to the studio.'; sfx.ok && sfx.ok(); }
      else F.status = r.why === 'slow' ? 'That is a lot at once: try again in a few minutes.' : r.why === 'off' ? 'Feedback is not switched on yet. Sorry!' : r.why === 'empty' ? 'Type a message first.' : 'Could not send it (no connection?). Try again later.';
      if (S.panel === 'fb') showFeedback(); });
  }
}
function frontOfHead(d) { const f = v1.copy(head.fwd).setY(0).normalize(); panel.place(head.pos.x + f.x * d, Math.max(head.pos.y, S.feetY + 1.2), head.pos.z + f.z * d, head.pos.x, head.pos.z, 1); }
// back to the start screen (or, testing a draft, to the editor): leave VR first, then reload the page fresh
// quest-store: MAIN MENU inside VR goes back to the start menu (SOLO / ONLINE / TUTORIAL) without leaving VR. It used to end the
// VR session and reload the page, which drops you out of the headset view. The room is left, the world goes back to the
// training facility, the microphone is kept (asking for it again would take the headset out of VR).
// q238: out of the room this headset is in, so it can go to another (a friend's, a room from OPEN ROOMS, a code): every headset
// has its own room from the moment it enters VR, and connect() kept that connection, so a join changed nothing. The microphone stays.
function leaveRoom() {
  try { voice.stop(true); } catch (e) { }
  net.leave(); connecting = null; S.net = 'offline'; S.watch = false; voice.listenOnly = false; S.phase = 'lobby'; S.rope = null; S.fly = null; S.tmenu = false; S.me.down = false; S.me.hp = 100;
  for (const o of S.officers.values()) scene.remove(o.g); S.officers.clear();
  applyInit({ map: 'training', npcs: [], bombs: [], ph: 'lobby' });
}
function backToStart() {
  sfx.click(); try { voice.stop(true); } catch (e) { } try { tut.stop(); } catch (e) { } TUT = false;
  net.leave(); connecting = null; S.net = 'offline'; S.watch = false; S.bstep = 'menu'; S.bpage = 0; voice.listenOnly = false; S.phase = 'lobby'; S.rope = null; S.fly = null; S.tmenu = false; S.me.down = false; S.me.hp = 100;
  for (const o of S.officers.values()) scene.remove(o.g); S.officers.clear();
  applyInit({ map: 'training', npcs: [], bombs: [], ph: 'lobby' });
  begin('vr'); storeUI.showStart(); status('Back in your own training room.');
}
function goHome() { if (renderer.xr.isPresenting && !DRAFT) return backToStart(); const to = DRAFT ? 'editor.html' : 'play.html'; sfx.click(); try { voice.stop(); } catch (e) { } const s = renderer.xr.getSession && renderer.xr.getSession(); if (s) s.end().catch(() => { }).finally(() => { location.href = to; }); else location.href = to; }
function toggleMenu(open = !S.menu) {
  S.menu = open; sfx.beep(null, open ? 900 : 600);
  if (open && S.watch) { panel.mesh.visible = true; frontOfHead(1.3); panel.draw('SPECTATING', roomTag(), ['You are watching: nobody sees or hears you.', 'Left stick: fly where you look (push all the way: faster).', 'Right stick: up / down, and turn.', 'Point at a button and pull the trigger.'], [[gfxLabel(), 'gfx'], ['MAIN MENU', 'home'], ['CLOSE', 'close']]); return; }
  // the radio menu (2 Dec): RETURN TO TRAINING (the score first) and RESTART in a mission, then FRIENDS & PLAYERS and SETTINGS
  if (open && S.panel === 'fb' && S.menu) S.panel = null;
  if (open) { if (storeUI.menuOpened) storeUI.menuOpened(); panel.mesh.visible = true; frontOfHead(1.3);
    const live = S.phase === 'active' && !M.training, mb = [...(live ? [['RETURN TO TRAINING', 'end'], ['RESTART MISSION', 'start']] : !M.training ? [['RETURN TO TRAINING', 'train']] : []), ...storeUI.menuButtons(), ['FEEDBACK & IDEAS', 'fb:open'], ['SETTINGS', 'set:open'], ...(S.net === 'online' && voice.on && DBG.on ? [[voice.mic ? (voice.muted ? 'MIC: MUTED' : 'MIC: ON') : 'MIC: NONE', 'mic']] : []), ...(S.edTest && S.mode === 'vr' ? [['BACK TO THE MAP EDITOR', 'edit']] : []), ...(DRAFT ? [['BACK TO EDITOR', 'home']] : []), ['CLOSE', 'close']];
    const ml = live ? ['Return to Training: the score for what is done now,', 'then back to the training room.', 'Restart: a new mission here (new suspect, hostage and bomb positions).'] : ['FRIENDS & PLAYERS: join friends, find other players,', 'and the players in this room.'];
    panel.draw(S.net === 'online' || TUT ? 'MENU' : 'MENU  -  OFFLINE MODE', (S.net === 'online' ? roomTag() : TUT ? 'Tutorial' : 'No connection: playing alone') + (DBG.on ? '   ·   ' + perf.report() : ''), ml, mb); }
  else if (S.phase === 'ended') showEndPanel(); else if (S.phase === 'lobby' || M.training) showLobbyPanel(); else { panel.mesh.visible = false; S.panel = null; }
}
function tryPanel(o, d) {
  const ca = coach.probe(o, d, false); if (ca) return tut.act(ca); if (ca === '') return true;
  const act = panel.probe(o, d, false); if (!act) return act === '';
  if (act === 'tut') { sfx.click(); tut.showMenu(); return true; }
  if ((act === 'edit' || act === 'start') && storeUI.gate(act === 'edit' ? 'editor' : M.training ? S.nextMap : M.id)) { if (S.menu) { S.menu = false; } return true; }   // quest-store: demo limits (js/store/ui.js)
  if (act === 'edit') { if (S.menu) toggleMenu(false); openEditor(); return true; }   // a pull on the panel background is swallowed, not fired
  if (act === 'mic') { toggleMic(); toggleMenu(true); return true; }
  if (act.startsWith('fb:')) { fbAct(act.slice(3)); return true; }
  if (act.startsWith('link:')) { openLink(act.slice(5)); return true; }
  if (storeUI.act(act)) return true;
  if (act === 'home') { goHome(); return true; }
  if (act === 'gfx') { toggleGfx(); perf.fov = gfxMode() === 'quality' ? 0.35 : 1; applyGfx(world, renderer); if (S.panel === 'settings') showSettings(); else toggleMenu(true); return true; }
  if (act === 'wx') { cycleWx(); if (S.menu) toggleMenu(true); else showLobbyPanel(); return true; }
  if (act === 'tod') { cycleTod(); showLobbyPanel(); return true; }
  if (act === 'kh') { cycleKh(); showLobbyPanel(); return true; }
  if (act === 'df') { cycleDiff(); showLobbyPanel(); return true; }
  if (act === 'role') { cycleRole(); showLobbyPanel(); return true; }
  if (act.startsWith('fit:')) { const k = act.slice(4); if (k === 'done') { sfx.click(); if (storeUI.store && !storeUI.started()) storeUI.showStart(); else if (M.training) showSettings(); else { S.panel = 'lobby'; showLobbyPanel(); } } else { if (k !== 'open') fitStep(k); showFit(k === 'open'); } return true; }
  if (act === 'team') { pickTeam(); return true; }
  if (act === 'supp') { setSuppressor(!SUPP.on); sfx.click(); if (S.panel === 'settings') showSettings(); else toggleMenu(true); return true; }   // quest-store: the pistol's suppressor
  if (act === 'map') { cycleMap(); return true; }
  if (act.startsWith('pick:')) { pickMission(act.slice(5)); return true; }
  // from the menu the selector opens on the world; from CHANGE MISSION, on the region it was left at
  if (act === 'bmaps') { sfx.click(); if (S.bstep === 'menu' || !S.bstep) S.bcont = null; S.bstep = 'maps'; showLobbyPanel(); return true; }
  if (act.startsWith('region:')) { sfx.click(); S.bcont = act.slice(7); showLobbyPanel(); return true; }
  if (act === 'bworld') { sfx.click(); S.bcont = null; showLobbyPanel(); return true; }
  if (act === 'blist') { sfx.click(); S.bstep = 'list'; S.bpage = 0; showLobbyPanel(); return true; }
  if (act === 'bmenu') { sfx.click(); S.bstep = 'menu'; showLobbyPanel(); return true; }
  if (act === 'set:open') { sfx.click(); showSettings(); return true; }
  // debug: the motion-captured walk or the old hand-made one, to compare (js/mocap.js)
  if (act === 'set:mocap') { sfx.click(); MOCAP.set(MOCAP.off); showSettings(); return true; }
  if (act === 'set:baked') { sfx.click(); bakedToggle(); showSettings(); return true; }
  if (act === 'set:back') { sfx.click(); if (S.menu) toggleMenu(true); else { S.panel = 'lobby'; S.bstep = 'menu'; showLobbyPanel(); } return true; }
  if (act === 'bpage') { sfx.click(); S.bpage = (S.bpage | 0) + 1; showLobbyPanel(); return true; }
  if (act === 'end') { net.send({ t: 'end' }); toggleMenu(false); return true; }
  if (act === 'train') { net.send({ t: 'restart', wx: S.wxPick, map: 'training' }); sfx.beep(null, 900); return true; }
  if (act === 'close') toggleMenu(false); else { net.send({ t: 'restart', wx: S.wxPick, tod: S.todPick, map: nextMission() }); if (S.menu) toggleMenu(false); else sfx.beep(null, 900); }
  return true;
}

// wrist display (VR) + DOM HUD (desktop)
// a hand-held screen's frame: a dark rubber bezel with a thin green edge, sitting just behind the screen (pad: its width in metres)
function bezel(w, h, pad, front) {
  const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 * (h + 2 * pad) / (w + 2 * pad)); const g = c.getContext('2d');
  g.fillStyle = '#14181c'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = '#3fae6a'; g.lineWidth = 3; g.strokeRect(2, 2, c.width - 4, c.height - 4);
  g.strokeStyle = '#05070a'; g.lineWidth = 2; const ix = pad / (w + 2 * pad) * c.width, iy = pad / (h + 2 * pad) * c.height; g.strokeRect(ix - 1, iy - 1, c.width - 2 * ix + 2, c.height - 2 * iy + 2);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * pad, h + 2 * pad), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), fog: false, toneMapped: false, depthTest: !front, side: THREE.DoubleSide }));
  m.position.z = -0.002; if (front) m.renderOrder = 991; return m;
}
const wc = document.createElement('canvas'); wc.width = 512; wc.height = 352; const wtex = new THREE.CanvasTexture(wc); wtex.anisotropy = 4;
const WRIST_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));   // face +x (the palm side of a left hand), text up toward the fingers
const wrist = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.11), new THREE.MeshBasicMaterial({ map: wtex, fog: false, toneMapped: false })); wrist.visible = false; wrist.add(bezel(0.16, 0.11, 0.008, false)); scene.add(wrist);
// the wrist display's hide/show button: a small green disc with a dot (hidden display) or a bar (shown)
const wBtn = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, toneMapped: false })); m.visible = false; scene.add(m);
  m.userData.draw = off => { g.clearRect(0, 0, 64, 64); g.fillStyle = '#0b2a15'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.strokeStyle = '#59ff8f'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#59ff8f'; if (off) { g.beginPath(); g.arc(32, 32, 9, 0, 7); g.fill(); } else g.fillRect(18, 29, 28, 6); tex.needsUpdate = true; };
  m.userData.draw(false); return m; })();
try { S.wristOff = localStorage.getItem('bl_wrist') === 'off'; } catch (e) { } wBtn.userData.draw(S.wristOff);
let hudT = 0;
function hudText() {
  const t = Math.max(0, S.timer), mm = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  if (M.training) { const T = trainLine(); return { mm: 'RANGE', hp: S.me.hp, err: ERRS[ERRS.length - 1] || '', obj: 'HITS ' + T.hits + '/' + T.shots + '  NO-SHOOT ' + T.ns + '  HOUSE ' + T.run + ' (best ' + T.best + ')', mags: 'MAGS R' + guns.rifle.mags + ' P' + guns.pistol.mags + ' ' + guns.rifle.st.mode.toUpperCase() }; }
  if (S.spec) return { mm, hp: S.me.hp, err: '', obj: 'DOWN - SPECTATING ' + S.spec, mags: S.me.team === 'tango' ? 'TERRORIST' : 'SWAT' };
  if (S.pvp && S.me.team === 'tango') return { mm, hp: S.me.hp, err: ERRS[ERRS.length - 1] || '', obj: 'TERRORIST  HOSTAGES RESCUED ' + S.secured + '/' + S.civs + '  BOMBS LIVE ' + (S.bombs.length - S.defused) + (S.fuse != null ? '  VAULT ' + Math.floor(S.fuse / 60) + ':' + String(S.fuse % 60).padStart(2, '0') : '') + '  LOCKS ' + (S.me.locks || 0) + '  TRAPS ' + (S.me.traps || 0), mags: 'MAGS R' + guns.rifle.mags + ' P' + guns.pistol.mags + ' ' + guns.rifle.st.mode.toUpperCase() };
  if (S.kh) { const el = Math.max(0, M.time - S.timer); return { mm: Math.floor(el / 60) + ':' + String(el % 60).padStart(2, '0'), hp: S.me.hp, err: ERRS[ERRS.length - 1] || '', obj: (voiceLine() ? voiceLine() + '  ' : '') + 'KILL HOUSE  SUSPECTS LEFT ' + S.khLeft, mags: 'MAGS R' + guns.rifle.mags + ' P' + guns.pistol.mags + ' ' + guns.rifle.st.mode.toUpperCase() }; }
  for (const [id, o] of S.officers) { const talk = !o.bot && voice.level(id) > 0.12; if (talk && !o.talk) { o.talk = new THREE.Sprite(TALK_MAT); o.talk.scale.set(0.14, 0.14, 1); o.talk.position.y = 0.48; o.talk.renderOrder = 998; o.head.add(o.talk); } if (o.talk) o.talk.visible = talk; }
  const squad = [...S.officers.values()].filter(o => o.bot).map(o => o.name + ' ' + (o.down ? 'DOWN' : BOT_ST[o.bst] || '')).join('  ');
  return { mm, hp: S.me.hp, err: ERRS[ERRS.length - 1] || '', obj: (voiceLine() ? voiceLine() + '  ' : '') + (S.pvp ? 'SWAT  ' : '') + (squad ? squad + '  ' : '') + 'HOSTAGES ' + S.secured + '/' + S.civs + '  BOMBS ' + S.defused + '/' + S.bombs.length + (S.fuse != null ? '  VAULT ' + Math.floor(S.fuse / 60) + ':' + String(S.fuse % 60).padStart(2, '0') : '') + (S.hvt ? '  HVT ' + S.hvt : '') + (S.wx !== 'clear' ? '  ' + S.wx.toUpperCase() : ''), mags: 'MAGS R' + guns.rifle.mags + ' P' + guns.pistol.mags + ' ' + guns.rifle.st.mode.toUpperCase() + '  ' + ({ hands: 'HANDS', pick: 'PICK', cutters: 'CUTTERS', cam: 'CAM', cams: 'CAMERAS', drone: 'DRONE', shotgun: 'SHOTGUN ' + SG.shells + '+' + SG.spare * 2, shield: 'SHIELD', sledge: 'SLEDGE' })[S.tool] + (S.nvg ? ' NVG' : '') + ' F' + S.me.fl + ' S' + S.me.sm };
}
function drawHud() {
  const h = hudText();
  if (S.mode === 'vr') {
    // wrist panel: 512 x 352. Timer and status figure on top, health bar, then one objective per line; long lines shrink to fit
    const g = wc.getContext('2d'), W = 512, fit = (t, x, y, w, px, bold) => { let f = px; g.font = (bold ? 'bold ' : '') + f + 'px monospace'; while (f > 12 && g.measureText(t).width > w) { f -= 1; g.font = (bold ? 'bold ' : '') + f + 'px monospace'; } g.fillText(t, x, y); };
    g.fillStyle = '#05080c'; g.fillRect(0, 0, W, 352); g.strokeStyle = '#1f3a2a'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, 348);
    g.textAlign = 'left'; g.fillStyle = S.phase === 'active' && S.timer < 60 ? '#ff5050' : '#7dffa0'; fit(S.phase === 'active' ? h.mm : S.phase.toUpperCase(), 18, 86, 360, 88, true);
    drawBody(g, 452, 12, 1.1, '');   // 44 x 81 px, above the health bar
    g.fillStyle = '#333'; g.fillRect(18, 104, 476, 22); g.fillStyle = h.hp > 40 ? '#40c060' : '#e04040'; g.fillRect(18, 104, 476 * h.hp / 100, 22);
    g.fillStyle = '#cfd8e3'; const lines = h.obj.split(/\s{2,}/).filter(Boolean); let y = 162;
    for (let k = 0; k < lines.length; k += 2) { fit(lines.slice(k, k + 2).join('   '), 18, y, 476, 32); y += 38; }
    fit(h.mags, 18, y, 476, 30); y += 36;
    if (h.err) { g.fillStyle = '#ff8060'; fit(h.err.slice(0, 70), 18, Math.min(y, 314), 476, 20); }
    g.fillStyle = S.net === 'online' ? '#7dffa0' : '#ffb060'; g.textAlign = 'right'; fit(S.net === 'online' ? roomTag().toUpperCase() : S.net.toUpperCase(), 494, 338, 300, 24); g.textAlign = 'left'; wtex.needsUpdate = true;
  } else if (S.mode === 'desktop') {
    const G = gunIn(hands[1]);
    $('hud').textContent = (S.phase === 'active' ? h.mm : S.phase.toUpperCase()) + '   HP ' + h.hp + '   ' + h.obj + '   ' + h.mags + (G ? (G.st.mag === null ? '   NO MAG' : G.st.locked ? '   BOLT OPEN' : !G.st.chamber ? '   CHAMBER EMPTY' : '') : '') + (S.me.down ? '   ** DOWN **' : '') + (S.me.w ? '   HIT: ' + PARTS.filter((p, i) => S.me.w & (1 << i)).join(',') : '') + (S.me.med ? '' : '   MED 1') + (myRole() ? '   ' + ROLE_NAME[S.role] + (S.role === 'medic' ? ' BAG ' + S.me.bag : '') : '');
    if (S.touch) { $('bMic').style.display = S.net === 'online' && voice.on ? '' : 'none'; $('bMic').textContent = voice.mic ? (voice.muted ? 'MIC OFF' : 'MIC ON') : 'NO MIC'; $('bOrd').style.display = botsUp() ? '' : 'none'; $('tstart').style.display = S.phase !== 'active' || S.tmenu || M.training ? 'flex' : 'none'; $('tstart').classList.toggle('tr', !!M.training && !S.tmenu); $('bMap').textContent = M.training ? 'MISSION: ' + (MAPS[S.nextMap] || MAPS[MISSION_IDS[0]]).name : 'MAP: ' + M.name; $('bEnd').style.display = S.phase === 'active' && !M.training ? 'flex' : 'none'; $('bTool').textContent = tangoTools() && (S.tool === 'pick' || S.tool === 'cutters') ? toolLabel(S.tool, '') : ({ hands: 'HANDS', pick: 'PICK', cutters: 'CUTTER', cam: 'CAM' })[S.tool]; $('bFlash').textContent = 'FLASH ' + S.me.fl; $('bSmoke').textContent = 'SMOKE ' + S.me.sm; $('bMed').style.opacity = S.me.med ? 0.3 : 1; $('bWx').textContent = 'WEATHER: ' + S.wxPick.toUpperCase(); { const nx = M.training ? MAPS[S.nextMap] : M; $('bTod').style.display = $('tstart').style.display !== 'none' && nx && nx.tods ? 'flex' : 'none'; $('bTod').textContent = 'TIME: ' + S.todPick.toUpperCase(); } $('bKh').style.display = $('tstart').style.display; $('bKh').textContent = 'KILL HOUSE: ' + (S.khPick ? 'ON' : 'OFF'); $('bRole').style.display = rolesOn() ? $('tstart').style.display : 'none'; $('bRole').textContent = 'ROLE: ' + ROLE_NAME[S.role]; $('bTeam').style.display = $('tstart').style.display; $('bTeam').textContent = 'TEAM: ' + (S.me.team === 'tango' ? 'TERRORIST' : 'SWAT');  $('bMap').style.display = S.phase !== 'active' || M.training ? 'flex' : 'none'; $('bAim').classList.toggle('on', S.ads); }
  }
}

// ---------- server messages ----------
function applyInit(init) {
  if (ED.on) { ED.pendingInit = init; return; }   // the room moved on while you build: catch up when you leave the editor
  S.pvp = !!init.pvp; S.spawnAt = init.ph === 'active' && init.sp && init.sp[S.me.id] || null;
  if (init.rt != null) S.raceT = init.rt;
  if (init.map && (init.map !== M.id || (init.tod && init.tod !== world.tod))) { loadMap(init.map, init.tod); localStorage.setItem('bl_map', init.map); if (S.mode && S.watch) placeWatch(); else if (S.mode && S.phase !== 'active') placeAtSpawn(); }
  marks.clear(); for (const a of S.actors.values()) scene.remove(a.g, a.blob); S.actors.clear(); for (const b of S.bombs) scene.remove(b.g); S.bombs = []; S.hvtId = 0;
  setCivMap(init.map || M.id);   // which people hostages can be here (the worker on some maps)
  S.hvtIds = []; for (const [id, kind, v, hvt] of init.npcs) { const a = new Human(kind, v, id); scene.add(a.g, a.blob); S.actors.set(id, a); if (hvt) { S.hvtId = id; S.hvtIds.push(id); } }
  S.civs = init.npcs.filter(n => n[1] === 'c').length; S.camsOn = !!init.cams; if (S.night !== !!init.night || S.wx !== init.weather) { S.night = !!init.night; S.wx = init.weather || 'clear'; applyLook(); }
  for (const [x, y, z, wires, order, yaw] of init.bombs) { const b = new Bomb(x, y, z, wires, order, yaw); b.order = order; b.n = 0; scene.add(b.g); S.bombs.push(b); }
}
// Player-made maps: fetched from the library the first time anything names them, then registered like a built-in map.
const customLoads = new Map();
function ensureCustom(mid) {
  if (typeof mid !== 'string' || !(mid.startsWith('u_') || mid.startsWith('s_')) || MAPS[mid]) return Promise.resolve(true);
  if (!customLoads.has(mid)) customLoads.set(mid, fetch((mid[0] === 's' ? 'api/share/' : 'api/maps/') + mid.slice(2), { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(new Error('map ' + r.status))).then(d => { registerMap(compileCustom(d, mid)); return true; }).catch(e => { customLoads.delete(mid); console.warn('custom map not loaded', e); return false; }));
  return customLoads.get(mid);
}
S.customList = [];
function loadCustomList() { return fetch('api/maps', { cache: 'no-store' }).then(r => r.ok ? r.json() : { maps: [] }).then(j => { S.customList = (j.maps || []).map(m => ({ id: 'u_' + m.id, name: String(m.name || '').toUpperCase(), creator: m.creator })); }).catch(() => { }); }
loadCustomList();
// quest-store: maps players share with friends (8-digit codes; js/store/ui.js has the keypad, src/worker.js the library)
// OPEN ROOMS shows each room's mission by name
storeUI.mapName = id => (MAPS[id] && MAPS[id].name) || '';
storeUI.friendMap = code => ensureCustom('s_' + code).then(ok => { if (!ok) return false; S.nextMap = 's_' + code; S.bstep = 'opts'; net.send({ t: 'choose', m: S.nextMap }); showLobbyPanel(); return true; });
storeUI.reportMap = () => { const id = S.nextMap; if (!id.startsWith('s_')) return; fetch('api/share/' + id.slice(2) + '/report', { method: 'POST' }).catch(() => { });
  S.nextMap = MISSION_IDS[0]; net.send({ t: 'choose', m: S.nextMap }); status('Map reported. It is hidden from everyone until it has been looked at.'); showLobbyPanel(); };
// a message about a map we have not got yet waits (with everything after it) until the map has arrived
let msgGate = null;
function onMsg(m) {
  if (msgGate) { msgGate.push(m); return; }
  const mid = (m.t === 'init' || m.t === 'welcome') && m.init && m.init.map;
  if (typeof mid === 'string' && mid.startsWith('u_') && !MAPS[mid]) { msgGate = [m]; ensureCustom(mid).then(() => { const q = msgGate; msgGate = null; for (const x of q) onMsg(x); }); return; }
  onMsg2(m);
}
function onMsg2(m) {
  if (m.t === 'sig') { voice.signal(m.from, m.data); return; }
  if (storeUI.onMsg(m)) return;
  if (m.t === 'welcome' && m.spec) { S.watch = true; S.me.id = m.id; applyInit(m.init); placeWatch(); showLobbyPanel(); status('Spectating ' + (storeUI.store ? 'your friend' : 'room ' + S.room) + '. Left stick flies, right stick up and down; B or Y: menu.'); return; }   // quest-store: spectate
  if (m.t === 'welcome') { S.watch = false; S.bstep = 'menu'; S.bpage = 0; const want = M.id; S.me.id = m.id; S.me.slot = m.slot; net.send({ t: 'role', r: myRole() }); applyInit(m.init); placeAtSpawn(); resetLoadout(); if (m.n === 1 && (m.ph !== 'active' || m.init.map === 'training') && want !== m.init.map) net.send({ t: 'map', m: want }); }   // first in an empty room: it loads the map you picked
  else if (m.t === 'init') { applyInit(m.init); if (S.phase !== 'active' || M.training) showLobbyPanel(); }
  else if (m.t === 'full') status('That room is full (4 SWAT and 4 terrorists, or the mission has started). Try another code.');
  else if (m.t === 's') applySnap(m);
  else if (m.t === 'kh') { S.khRank = m; S.khTop[m.map] = m.top || []; if (S.panel === 'end') showEndPanel(); }
}
// the mission chain (q231): a finished run as SWAT (q265: any grade; was a B or better) opens the next mission, for everyone in the
// squad (each on their own headset); a run that didn't finish counts towards the skip (store/unlock.js). Returns the mission it
// opened, if any.
function chainReport(R) {
  const id = R.map || M.id, U = storeUI.unlock;
  if (R.pvp || R.kh || !S.me || S.me.team === 'tango' || S.watch || !U) return '';
  if (!STORE.passes(R)) { U.fail(id); return ''; }
  if (!U.earn(id)) return '';
  const o = STORE.order, nx = o.slice(o.indexOf(id) + 1).find(k => MAPS[k] && !MAPS[k].test) || '';
  if (!STORE.chain) return '';
  if (nx) sayAt(head.pos.x + head.fwd.x * 1.5, head.pos.y + 0.3, head.pos.z + head.fwd.z * 1.5, 'UNLOCKED: ' + MAPS[nx].name, '#7dffa0');
  return nx;
}
function applySnap(m) {
  loading.wait = m.W || null;
  if (loading.wait && loading.gen === mapGen && !introOn() && performance.now() - loading.sent > 1000) { loading.sent = performance.now(); net.send({ t: 'loaded' }); }
  const prev = S.phase; S.phase = m.ph; S.timer = m.tm;
  if (S.mode && S.stepKey !== M.id + m.ph && !M.training && !S.watch && MAPS[M.id]) { S.stepKey = M.id + m.ph; if (m.ph === 'active') storeUI.social.step('go:' + M.id); if (m.ph === 'ended') storeUI.social.step('end:' + M.id); }
  S.extract = m.X || 0; if (S.mode && performance.now() - (S.startAt || 0) > 2000 && level.objective(head.pos.x, head.pos.z)) S.everInside = true; if (m.ph !== 'active') S.everInside = false; let sec = 0;
  S.hvt = ''; for (const [id, x, y, z, yaw, st, armed] of m.N) { const a = S.actors.get(id); if (a) a.target(x, y, z, yaw, st, armed); if (id > 100 && st === 'u') sec++; if (S.hvtIds.length === 1 && id === S.hvtId) S.hvt = st === 'u' || st === 'j' ? 'ARRESTED' : st === 'd' ? 'DOWN' : 'AT LARGE'; }
  if (S.hvtIds.length > 1) { const done = m.N.filter(r => S.hvtIds.includes(r[0]) && (r[5] === 'u' || r[5] === 'j' || r[5] === 'd')).length; S.hvt = done + '/' + S.hvtIds.length; }
  for (const a of S.actors.values()) a.g.visible = a.blob.visible = m.ph !== 'lobby'; for (const b of S.bombs) b.g.visible = m.ph !== 'lobby';
  S.kh = !!m.K; if (S.kh) S.khLeft = m.N.filter(r => r[0] <= 100 && r[5] !== 'd').length;
  S.secured = sec; for (let i = 0; i < S.doorOpen.length; i++) { S.doorOpen[i] = m.D[i] === '1' ? true : m.D[i] === '2' ? 2 : false; S.doorBroken[i] = m.D[i] === '2'; S.doorLocked[i] = m.L[i] === '1'; }
  S.defused = 0; S.fuse = null; S.fuseBomb = null; m.B.forEach((b, i) => { const o = S.bombs[i]; if (o) { o.set(b[0], b[1]); o.n = b[2]; o.timer(b[3]); } if (b[1]) S.defused++; else if (b[3] >= 0) { S.fuse = b[3]; S.fuseBomb = o; } });
  const seen = new Set(); S.squad = m.P.map(p => p[1]); S.squadT = m.P.map(p => p[9] & 2048 ? 'tango' : 'swat');
  if (m.pw != null && S.night === !!m.pw) { S.night = !m.pw; applyLook(); }
  if (m.T) for (let i = 0; i < S.doorTrap.length; i++) { const v = +m.T[i]; S.doorTrap[i] = v; const d = world.doors[i]; d.trap.visible = v > 0 && m.ph === 'active'; if (v) { const o = (v === 1 ? 0.3 : -0.3); d.trap.position.set(level.doors[i].x0 + (d.horiz ? 0 : o), level.doors[i].y, level.doors[i].z0 + (d.horiz ? o : 0)); } }
  nadeView(m.G || [], m.SM || []); tech.sync(m.DR, S.me.id);
  for (const [id, name, , hp, down, h, l, r, g, w, ts, pp] of m.P) {
    if (id === S.me.id) { const tm = w & 2048 ? 'tango' : 'swat'; if (tm !== S.me.team) { S.me.team = tm; myBody.setTeam(tm); } S.me.locks = w >> 13 & 3; S.me.traps = w >> 15 & 3; const hd = !!(w & 4096); if (hd !== !!S.me.holding) { S.me.holding = hd; if (!hd) for (const q of hands) q.shield = false; } S.me.hp = hp; S.me.down = !!down; S.me.w = w & 63; S.me.med = !!(w & 64); S.me.fl = w >> 7 & 3; S.me.sm = w >> 9 & 3; S.me.role = ROLES[(w >> 22 & 7) - 1] || null; S.me.bag = w >> 25 & 7; continue; }
    seen.add(id); let o = S.officers.get(id); const bot = !!(w & 1 << 17); if (!o) { o = new Officer(name, label(bot ? name + ' (AI)' : name, bot ? '#a8ffb8' : '#9fd0ff', 0, 64, 0.07)); scene.add(o.g); S.officers.set(id, o); }
    o.set(h, l, r, g, down, ts, pp); o.down = !!down; o.id = id; o.name = name; o.team = w & 2048 ? 'tango' : 'swat'; o.body.setTeam(o.team); o.tag.visible = !(S.pvp && o.team !== S.me.team); /* PvP: no name over the other side's heads (it gave them away) */ o.bot = bot; o.bst = w >> 18 & 7; o.role = ROLES[(w >> 22 & 7) - 1] || null; o.health = hp; o.used = !!(w & 64); o.slot = id - 900; slungGear(o, o.role);
    // (q305) gear in hand is off the back
    if (o.gearG) o.gearG.visible = !(pp && HELD[pp[1]] === o.gearK);
  }
  for (const [id, o] of S.officers) if (!seen.has(id)) { scene.remove(o.g); S.officers.delete(id); }
  voice.sync(S.me.id, [...[...S.officers.entries()].filter(([, o]) => !o.bot).map(([id]) => id), ...(S.watch ? [] : storeUI.specIds())], S.net === 'online');   // spectators: they hear the players, nobody hears them
  if (m.R) { const fresh = !S.report || S.report.time !== m.R.time || S.report.total !== m.R.total; S.report = m.R; if (fresh) chainReport(m.R); }
  if (m.RT != null) { const d = m.RT - S.raceT; S.raceT = Math.abs(d) > 0.6 ? m.RT : S.raceT + d * 0.25; }
  if (m.TP && S.net !== 'offline') S.todPick = m.TP;
  if (m.DF && DIFFS.includes(m.DF)) { if (M.training) { if (S.net !== 'offline' && S.diffPick !== m.DF) { S.diffPick = m.DF; if (S.panel === 'lobby') showLobbyPanel(); } } else S.diff = m.DF; }
  if (m.TG) { m.TG.forEach((r, i) => { const t = targets[i]; if (!t) return; t.up = r[0]; t.tx = r[1]; if (t.hostile !== r[2]) { t.hostile = r[2]; t.board.material = r[2] ? tgTex.h : tgTex.n; } }); S.house = m.HS; S.tstats = m.TS; if (m.NM) { S.nextMap = m.NM; ensureCustom(m.NM); } if (m.WP && S.net !== 'offline') S.wxPick = m.WP; if (m.KH != null && S.net !== 'offline' && S.khPick !== !!m.KH) { S.khPick = !!m.KH; if (S.khPick) khFetch(S.nextMap); } }
  for (const e of m.E) onEvent(e);
  if (S.phase !== prev) { S.menu = false; if (S.phase === 'ended') showEndPanel(); else if (S.phase === 'active' && !M.training) { panel.mesh.visible = false; S.panel = null; } else showLobbyPanel(); }
}
const CIV_VO = { plead: 'help', comply: 'sigh' };   // hostage lines with a recording: grabbed or still tied up 'help!', a relieved sigh when told to stay down
const LINES = { spot: ['THERE!', '#ff7070', ''], medic: ['HANG ON!', '#ffb070', "Hang on, I've got you!"], surrender: ["DON'T SHOOT!", '#ffe080', "Don't shoot! I give up!"], defy: ['NO!', '#ff7070', 'No way!'], comply: ['OK! OK!', '#a0e0ff', 'Okay, okay!'], plead: ['PLEASE!', '#a0e0ff', 'Please help us!'], threat: ['BACK OFF OR THEY DIE!', '#ff3030', 'Back off or the hostage dies!'], fake: ['(draws weapon)', '#ff4040', ''] };
const DRILL_SAY = { good: ['JUSTIFIED: HE FOUGHT BACK', '#7dffa0', 1400], early: ['UNJUSTIFIED: SHOUT FIRST', '#ff6a5a', 300], gaveup: ['UNJUSTIFIED: HE GAVE UP', '#ff6a5a', 300], arrest: ['ARRESTED: BEST SCORE', '#7dffa0', 1600], slow: ['TOO SLOW: HE SHOT YOU', '#ffd060', 400] };
const UNJUST_SAY = { early: ['UNJUSTIFIED: SHOUT FIRST  -5', '#ffa090'], gaveup: ['UNJUSTIFIED: HE GAVE UP  -10', '#ffa090'], down: ['UNJUSTIFIED: HE WAS DOWN  -10', '#ffa090'], struck: ['UNJUSTIFIED: HE GAVE UP  -5', '#ffa090'] };
function onEvent(e) {
  tut.event(e, S.me.id);
  const a = e.n != null ? S.actors.get(e.n) : null;
  ragEvent(e, a);
  switch (e.e) {
    case 'start': S.startAt = performance.now(); S.everInside = false; if (!S.watch) { resetLoadout(); placeAtSpawn(); flyIn(); } S.report = null; S.menu = false; S.panel = null; panel.mesh.visible = false; if (M.training) showLobbyPanel(); sfx.ok(); break;
    case 'fuse': sayAt(head.pos.x, head.pos.y, head.pos.z - 1.5, 'VAULT BOMB ARMED - ' + Math.floor(e.s / 60) + ':' + String(e.s % 60).padStart(2, '0'), '#ff5a3a'); sfx.beep(null, 900); break;
    // q319: the SHOUT BEFORE YOU SHOOT station in training: the verdict on every shot and arrest, and the next man
    case 'drill': if (a) { const [t, c, f] = DRILL_SAY[e.k], p = a.g.position; sayAt(p.x, p.y + 2.25, p.z + 0.4, t, c); { const q = says[says.length - 1]; q.s.scale.multiplyScalar(1.5); q.t = 3.5; } if (e.p === S.me.id) sfx.beep(p, f); } break;
    // q320: the same in missions, for the shooter alone: up to 2.8 m away on the line to the suspect, so it can be read at any range
    case 'unjust': if (a && e.p === S.me.id) { const [t, c] = UNJUST_SAY[e.k], q0 = a.g.position; v1.set(q0.x, q0.y + 2.1, q0.z).sub(head.pos); v1.setLength(Math.min(2.8, Math.max(1.5, v1.length()))).add(head.pos); sayAt(v1.x, v1.y, v1.z, t, c); { const q = says[says.length - 1]; q.s.scale.multiplyScalar(1.4); q.t = 3; } sfx.beep(null, 300); } break;
    case 'drillnew': if (a) { scene.remove(a.g, a.blob); const h = new Human('s', e.v, e.n); scene.add(h.g, h.blob); S.actors.set(e.n, h); } break;
    case 'teamfull': if (e.p === S.me.id) { sayAt(head.pos.x, head.pos.y, head.pos.z - 1.5, (e.team === 'tango' ? 'TERRORIST' : 'SWAT') + ' SIDE IS FULL (4)', '#ffd060'); sfx.beep(null, 300); } break;
    case 'th': { const t = targets[e.t]; if (t) { const p = t.g.position; if (e.ns) sayAt(p.x, p.y + t.d.h + 0.4, p.z, 'NO-SHOOT!', '#6fa8ff'); if (e.p === S.me.id) sfx.beep(p, e.ns ? 300 : 1400); } break; }
    case 'house': sfx.ok(); sayAt(head.pos.x, head.pos.y + 0.5, head.pos.z - 1.5, 'HOUSE CLEAR ' + e.time + 's' + (e.ns ? '  (' + e.ns + ' no-shoot)' : '') + (e.time <= e.best ? '  BEST' : ''), '#80ff9a'); break;
    case 'bombreset': { const o = S.bombs[e.b]; if (o) { const b = new Bomb(o.g.position.x, o.g.position.y, o.g.position.z, e.wires, e.order, o.g.rotation.y); b.order = e.order; b.n = 0; scene.remove(o.g); scene.add(b.g); S.bombs[e.b] = b; sayAt(b.g.position.x, b.g.position.y + 0.5, b.g.position.z, 'BOMB RESET', '#ffb060'); } break; }
    case 'ps': { v1.set(e.o[0], e.o[1], e.o[2]); v2.set(e.h[0], e.h[1], e.h[2]); if (e.p !== S.me.id) { sfx.shot(v1, e.w === 'rifle' && S.officers.get(e.p)?.team === 'tango' ? 'ak' : e.w); tracer(v1, v2); } puff(e.h, e.k === 'w' ? 0xcfcfcf : 0xa01010); marks.shot(v1, v2, e.k === 'w'); if (e.k === 'w' || v2.distanceTo(head.pos) > 1.2) sfx.impact(v2); break; }   // walls, things and other people (a hit on you plays the hurt sound instead)
    case 'block': { v1.set(e.at[0], e.at[1], e.at[2]); sfx.impact(v1); if (e.p === S.me.id) buzz(hands[0], 0.9, 60); break; }
    case 'smash': { const D = level.doors[e.d]; v1.set(D.cx, D.y + 1, D.cz); sfx.kick && sfx.kick(v1); sfx.impact(v1); rubble(D); puff([D.cx, D.y + 1, D.cz], 0xd8d0c4); break; }
    case 'ddown': if (e.p === S.me.id) tech.downed(); sfx.impact && sfx.impact(v1.set(e.at[0], e.at[1], e.at[2])); break;
    case 'ns': if (a) { for (const c of S.actors.values()) if (c.kind === 'c' && Math.hypot(c.g.position.x - e.to[0], c.g.position.z - e.to[2]) < 0.6) { c.dieAs = 'exec'; c.dieAsT = performance.now() / 1000; }   // a suspect firing into a hostage: if she dies now, it was an execution (actors.js civDeath)
      a.muzzle(v1); v2.set(e.to[0], e.to[1], e.to[2]); tracer(v1, v2); { const me = v2.distanceTo(head.pos) < 1.1; marks.shot(v1, me ? v2.clone() : v2.clone().sub(v1).multiplyScalar(1.6).add(v1), !me); } sfx.shot(v1, 'ak'); a.flashT = 0.05; } break;
    case 'hurt': if (e.p === S.me.id) { hudT = 0; hurtT = 1; sfx.hurt(); for (const h of hands) buzz(h, 1, 150); S.lastPart = e.part; S.figT = 4; } break;
    case 'heal': if (e.p === S.me.id) { sfx.ok(); S.lastPart = ''; S.figT = 2.5; } else if (e.by === S.me.id) sfx.ok(); break;
    case 'down': if (e.p === S.me.id) { sfx.hurt(); if (noRevive()) sayAt(head.pos.x + head.fwd.x * 1.2, head.pos.y, head.pos.z + head.fwd.z * 1.2, 'DOWN: NO REVIVES ON EXPERT', '#ff8a7a'); } break;
    case 'tlock': case 'ttrap': { const d = level.doors[e.d]; if (e.p === S.me.id && d) { hint(d.cx, d.y + 1.3, d.cz, (e.e === 'tlock' ? 'DOOR LOCKED' : 'WIRE SET') + ' - ' + e.left + ' LEFT'); sfx.click(); } break; }
    case 'bsay': botSay(e); break;
    case 'hvtrun': { const a = S.actors.get(e.n), hv = M.hvts ? M.hvts[e.i || 0] : null; if (a) sayAt(a.g.position.x, a.g.position.y + 2.2, a.g.position.z, S.pvp && S.me.team === 'tango' ? (hv && hv.runT || 'THE BOSS IS HEADING FOR THE JET') : (hv && hv.run || 'HVT IS RUNNING FOR THE JET'), '#ff8040'); break; }
    case 'grab': { const a = S.actors.get(e.n); if (e.p === S.me.id && a) { hint(a.g.position.x, a.g.position.y + 2.0, a.g.position.z, 'SHIELD: PISTOL ONLY'); if (S.mode !== 'vr' && hands[1].item === 'rifle') deskKey('Digit2'); } break; }   // phone / desktop: switch to the pistol for you
    case 'drop': { const a = S.actors.get(e.n); if (a && e.why !== 'let go') sayAt(a.g.position.x, a.g.position.y + 2.0, a.g.position.z, e.why === 'flash' ? 'HOSTAGE BROKE FREE (FLASHED)' : e.why === 'shot' ? 'HOSTAGE BROKE FREE (SHOT)' : 'HOSTAGE FREE', '#80d0ff'); break; }
    case 'carhit': if (e.p != null) { sfx.boom({ x: e.x, y: 0.5, z: e.z }); if (e.p === S.me.id) sayAt(head.pos.x + head.fwd.x * 1.5, head.pos.y, head.pos.z + head.fwd.z * 1.5, 'HIT BY A RACE CAR', '#ff6060'); } break;
    case 'revive': if (e.p === S.me.id) { sfx.ok(); if (e.by) sayAt(head.pos.x + head.fwd.x * 1.2, head.pos.y, head.pos.z + head.fwd.z * 1.2, 'BACK ON YOUR FEET', '#7dffa0'); } break;
    case 'hit': if (a) { a.flinch = 1; if (a.kind === 'c' && !e.dead) a.hitT = 0;   // a hostage hit and alive: the flinch clip if (a.kind === 's' && (e.dead || Math.random() < 0.7)) sfx.vo(e.dead ? 'vo_s_die' : 'vo_s_pain', v1.set(a.g.position.x, a.g.position.y + 1.4, a.g.position.z));
      else if (a.kind === 'c') sfx.vo('vo_c_die_' + (a.female ? 'f' : 'm'), v1.set(a.g.position.x, a.g.position.y + 1.2, a.g.position.z), e.dead ? 1.6 : 1.1); } break;   // a hostage hit: their cry (a man's or a woman's)
    case 'cams': S.camsOn = true; sfx.click(); if (myRole() === 'tech') hint(head.pos.x + head.fwd.x, head.pos.y, head.pos.z + head.fwd.z, 'CAMERAS ONLINE: ALL OF THEM ON YOUR TABLET'); break;
    case 'power': if (M.breaker) sfx.power(v1.set(M.breaker.x, M.breaker.y, M.breaker.z), e.on); break;
    case 'door': { const d = level.doors[e.d]; sfx.door(v1.set(d.cx, d.y + 1, d.cz), e.open); break; }
    case 'locked': { const d = level.doors[e.d]; sfx.rattle(v1.set(d.cx, d.y + 1, d.cz)); sayAt(d.cx, d.y + 1.5, d.cz, 'LOCKED', '#ffb060'); break; }
    case 'unlock': { const d = level.doors[e.d]; if (e.k === 'cut') { sfx.cut(v1.set(d.cx, d.y + 1.1, d.cz), true); sayAt(d.cx, d.y + 1.6, d.cz, 'LOCK CUT', '#80ff9a'); } else { sfx.unlock(v1.set(d.cx, d.y + 1, d.cz)); sayAt(d.cx, d.y + 1.5, d.cz, 'UNLOCKED', '#80ff9a'); } break; }
    case 'shatter': { const d = level.doors[e.d]; shards(d.cx, d.y + 1.4, d.cz, d.horiz); sfx.shatter(v1.set(d.cx, d.y + 1.4, d.cz)); break; }
    case 'clip': { const o = S.officers.get(e.p); if (o) sfx.clink(o.head.position); break; }
    case 'lift': { const L = M.lift; if (L) { const y = L.stops[e.from], c = L.car; sfx.chime(v1.set((c.x0 + c.x1) / 2, y + 2, c.z1)); sayAt((c.x0 + c.x1) / 2, y + 2.4, c.z1 + 0.3, e.to > e.from ? 'GOING UP' : 'GOING DOWN', '#9fd8ff'); } break; }
    case 'liftmove': { if (e.ids.includes(S.me.id)) { rig.position.y += e.dy; S.feetY += e.dy; headWorld(); for (const h of hands) buzz(h, 0.4, 120); } const L = M.lift; if (L) { const y = L.stops[e.at], c = L.car; sfx.chime(v1.set((c.x0 + c.x1) / 2, y + 2, c.z1)); } break; }
    case 'butt': if (a) sfx.impact(v1.set(a.g.position.x, a.g.position.y + 1.3, a.g.position.z)); break;
    case 'kick': { const d = level.doors[e.d]; const ko = S.officers.get(e.p); if (ko) ko.body.kick(); if (e.p === S.me.id) myBody.kick(); sfx.kick(v1.set(d.cx, d.y + 1, d.cz), e.ok); if (e.ok) world.doors[e.d].cur = 0.9; else sayAt(d.cx, d.y + 1.5, d.cz, 'HELD', '#ffb060'); break; }
    case 'say': if (a) { const L = LINES[e.k]; if (L) { say(a, L[0], L[1]); if (a.kind === 's' && sfx.vo('vo_s_' + e.k, v1.set(a.g.position.x, a.g.position.y + 1.6, a.g.position.z))) { /* recorded suspect line */ }
      else if (a.kind === 'c' && CIV_VO[e.k] && sfx.vo('vo_c_' + CIV_VO[e.k] + '_' + (a.female ? 'f' : 'm'), v1.set(a.g.position.x, a.g.position.y + 1.5, a.g.position.z), 1.5)) { cryT.set(e.n, 6 + Math.random() * 6); /* recorded hostage line */ } else if (L[2] && a.g.position.distanceTo(head.pos) < 14) { sfx.say(L[2], a.kind === 'c' ? 1.4 : 0.8); if (voiceState.error) noteErr(voiceState.error); } } } break;
    case 'shout': if (e.p !== S.me.id) { const o = S.officers.get(e.p), p = o && o.head.position; if (!sfx.vo('vo_p_shout', p || null, 1.3)) sfx.say('Police! Hands up!', 1); } break;
    case 'cuff': if (a) { sfx.cuff(a.g.position); if (a.kind === 's') sfx.vo('vo_s_cuffed', v1.set(a.g.position.x, a.g.position.y + 0.9, a.g.position.z), 1.3); } break;
    case 'flash': { v1.set(e.x, e.y, e.z); sfx.bang(v1); puff([e.x, e.y + 0.2, e.z], 0xffffff); const d = v1.distanceTo(head.pos);
      if (d < 12) { v2.copy(v1).sub(head.pos).multiplyScalar(1 / Math.max(d, 0.01)); if (rayStatic(level, S.doorOpen, head.pos.x, head.pos.y, head.pos.z, v2.x, v2.y, v2.z, d) >= d - 0.15) { const k = (1 - d / 12) * (v2.dot(head.fwd) > 0.15 ? 1 : 0.35) * (S.nvg ? 1.4 : 1); flashWhite = Math.max(flashWhite, k * 2.2); sfx.ring(k); for (const h of hands) buzz(h, 1, 200); } } break; }
    case 'smoke': sfx.hiss(v1.set(e.x, e.y, e.z)); break;
    case 'clink': sfx.clink(v1.set(e.x, e.y, e.z)); break;
    case 'trap': { const d = level.doors[e.d]; sfx.boom(v1.set(d.cx, d.y + 1, d.cz)); puff([d.cx, d.y + 0.4, d.cz], 0xffc070); if (Math.hypot(d.cx - head.pos.x, d.cz - head.pos.z) < 6) flashWhite = Math.max(flashWhite, 0.7); sayAt(d.cx, d.y + 1.5, d.cz, 'TRIPWIRE!', '#ff5050'); break; }
    case 'disarm': { const d = level.doors[e.d]; sfx.cut(v1.set(d.cx, d.y + 0.3, d.cz), true); sayAt(d.cx, d.y + 1.2, d.cz, 'WIRE CUT', '#80ff9a'); break; }
    case 'cut': { const b = S.bombs[e.b]; if (b) { sfx.cut(b.g.position, e.ok); if (M.training && !e.ok) sayAt(b.g.position.x, b.g.position.y + 0.5, b.g.position.z, 'WRONG WIRE - BOOM', '#ff5050'); } if (e.defused) sfx.ok(); break; }
    case 'end': if (e.result === 'DETONATION') { sfx.boom(); flashWhite = 1; } else if (e.result === 'MISSION COMPLETE') sfx.ok(); break;
  }
}

// ---------- input ----------
const keys = {}; let mouseL = false, mouseLPrev = false;
addEventListener('keydown', e => { if (S.mode !== 'desktop') return; keys[e.code] = true; if (!e.repeat) deskKey(e.code); });
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyG' && OW.open && !S.touch) closeOW(true); });
renderer.domElement.addEventListener('mousedown', e => { if (S.mode !== 'desktop' || S.touch) return; initAudio(); if (document.pointerLockElement !== renderer.domElement) { renderer.domElement.requestPointerLock?.(); } if (e.button === 0) mouseL = true; if (e.button === 2) S.ads = true; });
addEventListener('mouseup', e => { if (e.button === 0) mouseL = false; if (e.button === 2) S.ads = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (OW.open && !S.touch) { owMove(e.movementX, e.movementY); return; } if (S.mode === 'desktop' && document.pointerLockElement === renderer.domElement) { S.yaw -= e.movementX * 0.0022; S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch - e.movementY * 0.0022)); } });
function deskKey(code) {
  const G = gunIn(hands[1]);
  // q278: skip the intro film
  if (loading.intro && (code === 'Space' || code === 'Enter' || code === 'Escape')) loading.intro.key = true;
  if (code === 'Space') tryClimb();
  if (code === 'Enter' && (S.phase !== 'active' || M.training)) net.send({ t: 'restart', wx: S.wxPick, tod: S.todPick, map: nextMission() });
  if (code === 'KeyO') cycleWx();
  if (code === 'KeyP' && (S.phase !== 'active' || M.training)) cycleMap();
  if (code === 'KeyM') return toggleMenu();
  if (code === 'KeyB') return toggleMic();
  if (S.me.down) return;
  if (code === 'KeyF') doShout();
  else if (code === 'KeyC') S.crouch = !S.crouch;
  else if (code === 'KeyT') S.light = !S.light;
  else if (code === 'KeyV' && G) { toggleMode(G.st); sfx.selector(); }
  else if (code === 'KeyL' && S.phase === 'active') net.send({ t: 'end' });
  else if (code === 'KeyE') deskInteract();
  else if (code === 'KeyG') openOW();
  else if (code === 'KeyK') tut.key();
  else if (code === 'KeyQ') doKick();
  else if (code === 'KeyN') toggleNVG();
  else if (code === 'KeyH') useMed();
  else if (code === 'Digit3' || code === 'Digit4' || code === 'Digit5' || code === 'Digit8') { S.tool = { Digit3: 'hands', Digit4: 'pick', Digit5: 'cutters', Digit8: myRole() === 'breacher' || M.training ? 'cam' : S.tool }[code]; sfx.click(); }
  else if ((code === 'Digit9' || code === 'Digit0') && myRole() === 'tech') { S.tool = code === 'Digit9' ? 'cams' : 'drone'; sfx.click(); }
  else if (code === 'Digit6' || code === 'Digit7') { const k = code === 'Digit6' ? 'flash' : 'smoke'; if (S.me[k === 'flash' ? 'fl' : 'sm'] > 0) { v1.copy(head.pos).addScaledVector(head.fwd, 0.4); net.send({ t: 'throw', k, o: [v1.x, v1.y - 0.1, v1.z], v: [head.fwd.x * 11, head.fwd.y * 11 + 3, head.fwd.z * 11] }); sfx.click(); } else sfx.beep(null, 200); }
  else if ((code === 'Digit1' || code === 'Digit2') && !S.reloading) { const k = code === 'Digit1' ? 'rifle' : 'pistol'; if (G) G.where = 'holster'; guns[k].where = 1; hands[1].item = k; sfx.click(); }
  else if (code === 'KeyR' && G && !S.reloading) {
    S.reloading = true; if (G.st.mag !== null) { ejectMag(G.st); sfx.magOut(G.kind); }
    setTimeout(() => { if (G.mags > 0) { G.mags--; insertMag(G.st, GUNS[G.kind].cap); sfx.magIn(G.kind); } setTimeout(() => { if (!G.st.chamber && G.st.mag > 0) { if (G.st.locked) { release(G.st); sfx.bolt(G.kind); } else { rack(G.st); sfx.rack(G.kind); } } S.reloading = false; }, 350); }, 750);
  }
}
function nearestCuffable(p, maxD) { let best = null, bd = maxD; for (const [id, a] of S.actors) { if (a.st !== 's' && a.st !== 'k' && a.st !== 'y' && a.st !== 'i') continue; const d = Math.hypot(a.g.position.x - p.x, a.g.position.z - p.z) + Math.abs(a.g.position.y + 0.9 - p.y) * 0.3; if (d < bd) { bd = d; best = id; } } return best; }
function nearestDowned(p, maxD) { let best = null, bd = maxD; for (const o of S.officers.values()) { if (!o.down) continue; const d = downPt(o).distanceTo(p); if (d < bd) { bd = d; best = o.id; } } return best; }
// where a downed officer is to reach: his ragdoll's chest (it may have been dragged), else his head
const _dp = new THREE.Vector3();
function downPt(o) { return o.body.ragPt(_dp) || o.head.position; }
// Ragdolls (q219): which way a hit pushes a body. The shot just before it gives its line (the room sends the shot, then the hit),
// a rifle-butt blow the striker's side, a suspect's shot at a hostage or an officer his position. Harder from a rifle than a pistol.
const RAGH = { ps: null, ns: null, butt: null }, RAGDV = { rifle: 3.2, pistol: 2.2, shotgun: 3.6 };
function ragEvent(e, a) {
  const now = performance.now(), fresh = x => x && now - x.at < 300;
  if (e.e === 'ps') RAGH.ps = { o: e.o, h: e.h, w: e.w, at: now };
  else if (e.e === 'ns') RAGH.ns = { n: e.n, at: now };
  else if (e.e === 'butt') RAGH.butt = { n: e.n, p: e.p, at: now };
  else if (e.e === 'hit' && a && a.ragHit) {
    const B = RAGH.butt, P = RAGH.ps, N2 = RAGH.ns, pt = new THREE.Vector3(a.g.position.x, a.g.position.y + 1.2, a.g.position.z), dir = new THREE.Vector3(); let dv = 2.5, stag = false;
    if (fresh(B) && B.n === e.n) { const o = B.p === S.me.id ? head.pos : S.officers.get(B.p)?.head.position; if (o) dir.set(pt.x - o.x, 0, pt.z - o.z); dv = 2.8; stag = true; }
    else if (fresh(P)) { dir.set(P.h[0] - P.o[0], P.h[1] - P.o[1], P.h[2] - P.o[2]); pt.set(P.h[0], P.h[1], P.h[2]); dv = RAGDV[P.w] || 2.5; stag = P.w === 'shotgun'; }
    else if (fresh(N2) && S.actors.get(N2.n)) { const sp = S.actors.get(N2.n).g.position; dir.set(pt.x - sp.x, 0, pt.z - sp.z); dv = 3; }
    if (dir.lengthSq() < 1e-6) dir.set(-Math.sin(a.g.rotation.y), 0, -Math.cos(a.g.rotation.y));
    a.ragHit(pt, dir.normalize(), dv, stag, !!e.dead);
  }
  else if (e.e === 'hurt' && e.p !== S.me.id) { const o = S.officers.get(e.p); if (o) { const pt = o.head.position.clone(), dir = new THREE.Vector3(), P = RAGH.ps, N2 = RAGH.ns; pt.y -= 0.4;
      if (fresh(N2) && S.actors.get(N2.n)) { const sp = S.actors.get(N2.n).g.position; dir.set(pt.x - sp.x, 0, pt.z - sp.z); } else if (fresh(P)) dir.set(P.h[0] - P.o[0], 0, P.h[2] - P.o[2]);
      if (dir.lengthSq() > 1e-6) o.body.hitInfo = { pt, dir: dir.normalize(), dv: 3, at: now }; } }
  else if (e.e === 'drag') { if (e.end) S.drags.delete(e.p); else if (e.by !== S.me.id && Array.isArray(e.g)) { const D = S.drags.get(e.p) || { g: new THREE.Vector3(), s: null }; D.by = e.by; D.g.set(e.g[0], e.g[1], e.g[2]); D.at = now; S.drags.set(e.p, D); } }
}
// Dragging a downed teammate (q219, co-op): grip him by the vest (as for a revive) and move your hand: the hold turns into a drag. His
// ragdoll hangs from your hand (on every headset, from your hand's place sent by the room), you walk at half speed, and his own
// headset is pulled along so he is revived where you leave him. Let go of the grip to drop him; hold still 3 s to revive as before.
function dragPins(dt) {
  const now = performance.now(); for (const [id, D] of S.drags) if (now - D.at > 700) S.drags.delete(id);
  for (const o of S.officers.values()) { const D = o.down ? S.drags.get(o.id) : null; if (!D) { o.body.dragPin = null; continue; }
    if (!D.s) D.s = D.g.clone(); else if (D.by === S.me.id) D.s.copy(D.g); else D.s.lerp(D.g, Math.min(1, dt * 12)); o.body.dragPin = D.s; }
  // being dragged yourself: your view (and so your place for the room) follows the hand holding you, your head trailing it
  const D = S.drags.get(S.me.id); if (!D || !S.me.down) return;
  headWorld(); const dx = head.pos.x - D.g.x, dz = head.pos.z - D.g.z, d = Math.hypot(dx, dz) || 1, keep = Math.min(d, 0.45), k = Math.min(1, dt * 5);
  rig.position.x += (D.g.x + dx / d * keep - head.pos.x) * k; rig.position.z += (D.g.z + dz / d * keep - head.pos.z) * k;
  const gy = level.groundY(head.pos.x, head.pos.z, S.feetY); if (Number.isFinite(gy) && Math.abs(gy - S.feetY) < 0.7) { rig.position.y += gy - S.feetY; S.feetY = gy; }
}
const dragging = () => hands.some(h => h.hold && h.hold.kind === 'drag');
function dragTick(h, H, dt) {
  const o = S.officers.get(H.id); if (!o || !o.down || S.me.down || S.phase !== 'active' || downPt(o).distanceTo(h.pos) > 1.6) return endDrag(h);
  const D = S.drags.get(H.id) || { g: new THREE.Vector3(), s: null }; D.by = S.me.id; D.g.copy(h.pos); D.at = performance.now(); S.drags.set(H.id, D);
  H.t += dt; if (H.t - (H.sent || -1) > 0.1) { H.sent = H.t; net.send({ t: 'drag', p: H.id, g: [+h.pos.x.toFixed(2), +h.pos.y.toFixed(2), +h.pos.z.toFixed(2)] }); }
  buzz(h, 0.15, 20);
}
function endDrag(h) { const H = h.hold; if (H && H.kind === 'drag') { net.send({ t: 'drag', p: H.id, end: 1 }); S.drags.delete(H.id); } h.hold = null; }
// PvP human shield (terrorist players): the nearest hostage still free within reach of p
const shieldOn = () => S.pvp && S.me.team === 'tango' && S.phase === 'active' && !S.me.down;
function nearestHostage(p, maxD) { let best = null, bd = maxD; for (const [id, a] of S.actors) { if (a.kind !== 'c' || a.st === 'u' || a.st === 'd' || a.st === 'x') continue; const d = Math.hypot(a.g.position.x - p.x, a.g.position.z - p.z) + Math.abs(a.g.position.y + 1.1 - p.y) * 0.5; if (d < bd) { bd = d; best = id; } } return best; }
// the Technician's tablet and drone take the free hand's trigger (E on a desktop): next camera, or launch / recall the drone
function techUse(at, h = null) {
  if (S.phase !== 'active' || S.me.down) return false;
  if (S.tool === 'shotgun' && myRole() === 'assault' && (!h || h.tools.shotgun.visible || S.propHand == null)) { fireShotgun(h); return true; }
  if (S.tool === 'sledge' && myRole() === 'breacher' && !h) { const i = nearDoor(head.pos, 1.8); if (i >= 0) net.send({ t: 'smash', d: i }); else hint(head.pos.x + head.fwd.x, head.pos.y, head.pos.z + head.fwd.z, 'SWING AT A DOOR OR A MARKED WALL'); return true; }
  if (myRole() !== 'tech') return false;
  if (S.tool === 'cams') { if (camsOpen()) tech.nextCam(1); else hint(head.pos.x + head.fwd.x, head.pos.y, head.pos.z + head.fwd.z, 'NO ACCESS: HACK THE SECURITY LAPTOP'); return true; }
  if (S.tool === 'drone') { tech.droneUse(at, S.mode === 'vr' ? head.yaw : S.yaw); return true; }
  return false;
}
// the Assault's shotgun: two shells, then a reload (2.4 s, a pump at each end); SG.spare reloads a mission
const SG = { shells: 2, spare: 10, rl: 0 };
// the pump in VR: the hand on the fore-end slides it back along the barrel and forward again; that stroke reloads (both shells, one
// of the spare reloads). S.pump is how far back it is, 0 to PUMP_TRAVEL (towards the stock, +z in the gun's space).
S.pump = 0; S.pumpBack = false;
function pumpTick(h, o) {
  if (!shotgunIn(h)) return;
  if (!o.pumpSup || !o.active) { S.pump += (0 - S.pump) * 0.3; return; }
  const m = h.tools.shotgun, fwd = v1.set(0, 0, -1).applyQuaternion(m.quaternion), front = m.localToWorld(v2.copy(SG_PUMP));
  S.pump = Math.max(0, Math.min(PUMP_TRAVEL, -fistAt(o, v3).sub(front).dot(fwd)));
  if (!S.pumpBack && S.pump > PUMP_TRAVEL * 0.75) { S.pumpBack = true; sfx.click(); buzz(o, 0.5, 30); }
  else if (S.pumpBack && S.pump < PUMP_TRAVEL * 0.2) { S.pumpBack = false; sfx.rack('rifle'); buzz(o, 0.8, 50); buzz(h, 0.5, 40);
    if (SG.shells < 2 && SG.spare > 0) { SG.shells = 2; SG.spare--; SG.rl = 0; } }
}
function fireShotgun(h) {
  if (SG.rl > 0) return;
  if (SG.shells <= 0) { if (SG.spare <= 0) { sfx.click(); return; } SG.rl = 2.4; sfx.rack('rifle'); return; }
  const m = h ? h.tools.shotgun : null, o = v1, d = v2;
  if (m && m.visible) { o.set(0, 0.04, -0.72).applyQuaternion(m.quaternion).add(m.position); d.set(0, 0, -1).applyQuaternion(m.quaternion); } else { o.copy(head.pos).addScaledVector(head.fwd, 0.6); d.copy(head.fwd); }
  SG.shells--; net.send({ t: 'shot', w: 'shotgun', o: [o.x, o.y, o.z], d: [d.x, d.y, d.z] }); sfx.shot(null, 'shotgun'); if (h) buzz(h, 1, 90);
  // with a hand on the pump (VR) you rack it yourself; otherwise the reload runs on its own
  if (!SG.shells && SG.spare > 0 && !(S.propHand != null && hands[1 - S.propHand].pumpSup)) SG.rl = 2.4;
}
// the nearest closed door or wall panel to a point (the ram's face, or the officer on a desktop)
// what a smashed wall panel or door leaves: low chunks of broken concrete (the texture from "Bomb Crack_Ground_00" by paulyang,
// CC BY 4.0) on both sides of the opening; cleared with the next mission
const RUB = { geo: null, mat: null, list: [] };
function rubble(D) {
  if (!RUB.geo) { RUB.geo = new THREE.IcosahedronGeometry(1, 0); const t = new THREE.TextureLoader().load('models/props/rubble.jpg'); t.colorSpace = THREE.SRGBColorSpace; RUB.mat = new THREE.MeshLambertMaterial({ map: t, color: D.panel ? 0xd8d2c8 : 0x9a7a58 }); }
  const len = D.horiz ? D.x1 - D.x0 : D.z1 - D.z0, n = D.panel ? 14 : 6;
  for (let k = 0; k < n; k++) { const m = new THREE.Mesh(RUB.geo, RUB.mat), u = Math.random() * len, sd = (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.7), r = 0.04 + Math.random() * (D.panel ? 0.11 : 0.05);
    m.scale.set(r * (0.8 + Math.random() * 0.6), r * 0.6, r * (0.8 + Math.random() * 0.6)); m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    m.position.set(D.horiz ? D.x0 + u : D.x0 + sd, D.y + r * 0.35, D.horiz ? D.z0 + sd : D.z0 + u); scene.add(m); RUB.list.push(m); }
}
function nearDoor(p, r) { let best = -1, bd = r; level.doors.forEach((d, i) => { if (S.doorOpen[i] || d.lift !== undefined || d.solid || d.pad !== undefined || (d.sealed && !d.panel)) return; const dd = Math.hypot(d.cx - p.x, d.y + 1.1 - p.y, d.cz - p.z); if (dd < bd) { bd = dd; best = i; } }); return best; }
function deskInteract() {
  if (techUse(head.pos)) return;
  if (ropes.use()) return;   // clip in to a rope, or swing in / climb over at its end
  if (shieldOn()) { if (S.me.holding) return net.send({ t: 'release' }); const n = nearestHostage(head.pos, 1.5); if (n != null) return net.send({ t: 'hold', n }); }
  for (let i = 0; i < S.bombs.length; i++) { const b = S.bombs[i]; if (!b.defused && b.g.position.distanceTo(head.pos) < 1.7) { const p = b.g.position; return myRole() === 'tech' && S.tool !== 'cutters' ? net.send({ t: 'hack', b: i }) : S.tool === 'cutters' ? net.send({ t: 'cut', b: i, w: b.order[b.n] }) : hint(p.x, p.y + 0.4, p.z, 'SELECT CUTTERS'); } }
  if (nearBreaker(head.pos, 1.7)) return net.send({ t: 'breaker' });
  if (nearLaptop(head.pos, 1.7) && !camsOpen() && myRole() === 'tech') return net.send({ t: 'laptop' });
  const n = tangoTools() ? null : nearestCuffable(v1.copy(head.pos).setY(head.pos.y - 0.7), 1.6); if (n != null) return net.send({ t: 'cuff', n });
  const p = nearestDowned(head.pos, 2); if (p != null) return net.send({ t: 'revive', p });
  const bi = nearestDoor(head.pos, 2.2);
  if (bi < 0 && tryClimb()) return;
  if (shieldOn() && bi < 0) { hint(head.pos.x + head.fwd.x * 1.2, head.pos.y - 0.3, head.pos.z + head.fwd.z * 1.2, 'NO HOSTAGE OR DOOR IN REACH'); return; }
  if (bi < 0) return;
  if (tangoTools() && !S.doorOpen[bi] && (S.tool === 'pick' || S.tool === 'cutters')) { const D = level.doors[bi], lock = S.tool === 'pick';
    if (lock ? S.doorLocked[bi] || D.pad !== undefined : S.doorTrap[bi]) return hint(D.cx, D.y + 1.2, D.cz, lock ? 'ALREADY LOCKED' : 'ALREADY RIGGED');
    if (!(lock ? S.me.locks : S.me.traps)) return hint(D.cx, D.y + 1.2, D.cz, lock ? 'NO LOCKS LEFT' : 'NO TRAPS LEFT');
    S.deskPick = { id: bi, t: lock ? 2 : 1, lock, trap: !lock }; return; }
  if (S.tool === 'cam' && !S.doorOpen[bi]) { S.deskCam = { id: bi, t: 6 }; if (S.doorTrap[bi]) hint(level.doors[bi].cx, level.doors[bi].y + 1.3, level.doors[bi].cz, 'TRIPWIRE BEHIND DOOR'); return; }
  if (S.tool === 'cutters' && S.doorTrap[bi] && !S.doorOpen[bi]) { S.deskPick = { id: bi, t: 1.5, disarm: true }; return; }
  const D = level.doors[bi];
  if (D.pad !== undefined && S.doorLocked[bi]) { if (S.tool === 'cutters') S.deskPick = { id: bi, t: 2.5, snip: true }; else hint(D.cx, D.y + 1.2, D.cz, 'PADLOCKED: USE CUTTERS'); return; }
  net.send({ t: 'door', d: bi });
  if (S.doorLocked[bi] && !S.doorOpen[bi] && !tangoTools()) { if (S.tool === 'pick') S.deskPick = { id: bi, t: 0 }; else hint(D.cx, D.y + 1.2, D.cz, 'NEED LOCKPICK OR KICK'); }
}
// Gun-butt strikes (q216), VR only and only by really doing it: swing the gun so its stock (the pistol: the bottom of its grip) or
// its muzzle lands on a suspect or hostage at speed (over 2.2 m/s at the point of contact). The server checks the reach: a suspect
// still dazed by a flashbang (or the shotgun, or an earlier blow) gives up; one who isn't staggers for a moment, so a second blow
// does it. No button: there is nothing to press.
const BUTT = { prev: [null, null], t: 0, at: {} };
function buttPoint(G) {   // where the stock ends, in the gun's own frame (found once from its shape)
  if (BUTT.at[G.kind]) return BUTT.at[G.kind];
  const m = G.mesh, bb = new THREE.Box3(), mt = new THREE.Matrix4(); m.updateMatrixWorld(true); const inv = m.matrixWorld.clone().invert();
  m.traverse(o => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); bb.union(o.geometry.boundingBox.clone().applyMatrix4(mt.multiplyMatrices(inv, o.matrixWorld))); } });
  return (BUTT.at[G.kind] = G.kind === 'pistol' ? new THREE.Vector3(0, bb.min.y + 0.02, Math.min(bb.max.z - 0.02, 0.03)) : new THREE.Vector3(0, (bb.min.y + bb.max.y) / 2, bb.max.z - 0.03));
}
function buttSwing(dt) {
  if (S.mode !== 'vr' || S.watch || S.me.down || S.phase !== 'active' || M.training || !(dt > 0)) { BUTT.prev = [null, null]; return; }
  BUTT.t -= dt;
  for (const h of hands) {
    const G = h.active ? gunIn(h) : null; if (!G) { BUTT.prev[h.i] = null; continue; }
    const pts = [G.mesh.localToWorld(buttPoint(G).clone()), G.mesh.localToWorld(G.ud.muzzle.clone())], prev = BUTT.prev[h.i]; BUTT.prev[h.i] = pts;
    if (!prev || BUTT.t > 0) continue;
    for (let k = 0; k < 2; k++) {
      if (pts[k].distanceTo(prev[k]) / dt < 2.2) continue;
      for (const [id, a] of S.actors) {
        const st = a.st; if (st === 'd' || st === 'i' || st === 'j') continue; const P = a.g.position, kn = 'kswy'.includes(st) ? 0.62 : 1;
        if (Math.hypot(P.x - pts[k].x, P.z - pts[k].z) > 0.6) continue;
        for (const [hy, r] of [[1.6, 0.16], [1.32, 0.24], [1.02, 0.24]]) if (pts[k].distanceTo(v1.set(P.x, P.y + hy * kn, P.z)) < r + 0.05) {
          net.send({ t: 'butt', n: id }); BUTT.t = 0.6; buzz(h, 1, 140); return; }
      }
    }
  }
}
// nearest door whose opening is within reach of a point (hand or head), on the same storey
function nearestDoor(p, maxD) { let bd = maxD, bi = -1; level.doors.forEach((d, i) => { if (d.panel) return; const dd = Math.hypot(d.cx - p.x, d.cz - p.z); if (Math.abs(d.y - S.feetY) < 1.2 && dd < bd) { bd = dd; bi = i; } }); return bi; }
function doKick() {
  if (S.me.down) return; let bd = 2.0, bi = -1;
  level.doors.forEach((d, i) => { const dx = d.cx - head.pos.x, dz = d.cz - head.pos.z, dd = Math.hypot(dx, dz); if (!S.doorOpen[i] && Math.abs(d.y - S.feetY) < 1.2 && dd < bd && (dx * head.fwd.x + dz * head.fwd.z) / Math.max(dd, 0.01) > 0.2) { bd = dd; bi = i; } });
  if (bi >= 0) { net.send({ t: 'kick', d: bi }); for (const h of hands) buzz(h, 1, 80); }
}
// Your shout: a recorded line when sfx/manifest.json has 'vo_p_shout' (or 'vo_t_shout' as a terrorist), else the headset's speech
// voice, which Quest's browser may not have, so the words also show in front of you and the controller buzzes.
function doShout() { if (S.me.down) return; net.send({ t: 'shout' }); const t = S.pvp && S.me.team === 'tango', line = t ? 'GET DOWN! NOBODY MOVE!' : 'POLICE! HANDS UP!';
  if (!sfx.vo(t ? 'vo_t_shout' : 'vo_p_shout', null, 1.3)) { sfx.say(line.toLowerCase(), 1); sayAt(head.pos.x + head.fwd.x * 1.6, head.pos.y - 0.15, head.pos.z + head.fwd.z * 1.6, line, '#ffffff'); }   // the words show only when there's no recorded line to hear
  for (const h of hands) buzz(h, 0.5, 60); }

function readVR() {
  for (const h of hands) { Object.assign(h.prev, h.in); h.active = false; }
  for (const o of xrc) {
    const s = o.src; if (!s || !s.gamepad || (s.handedness !== 'left' && s.handedness !== 'right')) continue;
    const h = hands[s.handedness === 'left' ? 0 : 1], b = s.gamepad.buttons, a = s.gamepad.axes; h.active = true; h.xr = o; h.pad = s.gamepad;
    h.in.trig = b[0] ? b[0].value : 0; h.in.grip = b[1] ? b[1].value : 0; h.in.stick = b[3] && b[3].pressed ? 1 : 0; h.in.a = b[4] && b[4].pressed ? 1 : 0; h.in.b = b[5] && b[5].pressed ? 1 : 0;
    h.in.thumb = [3, 4, 5].some(k => b[k] && (b[k].touched || b[k].pressed)) ? 1 : 0; h.in.trigT = b[0] && (b[0].touched || b[0].value > 0.05) ? 1 : 0;   // capacitive touch: a resting thumb or finger
    h.in.sx = a.length >= 4 ? a[2] : (a[0] || 0); h.in.sy = a.length >= 4 ? a[3] : (a[1] || 0);
    // q275: is the thumb on the stick (its capacitive touch; 1 on controllers that don't report it). Walking needs it, so a stick
    // that rests off centre, or reads late as it springs back, can't keep you walking once the thumb is off it
    h.in.stickT = !b[3] ? 1 : b[3].touched || b[3].pressed || Math.hypot(h.in.sx, h.in.sy) > 0.85 ? 1 : 0;
    // Steam: HTC Vive wands have a touchpad and no thumbstick or A/B. The pad moves (left) and snap-turns (right) only while the
    // thumb is on it; clicking it gives B at the top, A at the bottom and the stick click in the middle
    if (!b[4] && b[2] && a.length < 4) {
      const pad = b[2], on = pad.touched || pad.pressed, px = a[0] || 0, py = a[1] || 0;
      h.in.sx = on ? px : 0; h.in.sy = on ? py : 0;
      const zone = !pad.pressed ? '' : py < -0.4 ? 'b' : py > 0.4 ? 'a' : 'stick';
      h.in.a = zone === 'a' ? 1 : 0; h.in.b = zone === 'b' ? 1 : 0; h.in.stick = zone === 'stick' ? 1 : 0;
      h.in.thumb = on ? 1 : 0;
      // a pad click is not a walk or a turn
      if (pad.pressed) { h.in.sx = 0; h.in.sy = 0; }
    }
  }
  for (const h of hands) if (!h.active) Object.assign(h.in, mkIn());
}
let snapLatch = false;
function moveVR(dt) {
  if (holding()) return;
  const L = hands[0].in, R = hands[1].in;
  // flying the drone: the officer stands still, the left stick moves it, the right stick turns it and takes it up and down
  if (S.tool === 'drone' && tech.flying() && !S.me.down) { const dz = (v, k = 0.15) => Math.abs(v) > k ? v : 0; tech.steer(-dz(L.sy), dz(L.sx), dz(R.sx, 0.2), -dz(R.sy, 0.2), dt); return; }
  if (!S.me.down && !S.fly) {
    if (Math.abs(R.sx) > 0.6 && !snapLatch) { snapLatch = true; headWorld(); const bx = head.pos.x, bz = head.pos.z; rig.rotation.y -= Math.sign(R.sx) * Math.PI / 6; headWorld(); rig.position.x += bx - head.pos.x; rig.position.z += bz - head.pos.z; }
    else if (Math.abs(R.sx) < 0.3) snapLatch = false;
    // q263: a round dead zone of 0.25 (was 0.15 on each axis): a stick that rests a little off centre no longer walks on after it's let go
    const lm = L.stickT === 0 ? 0 : Math.hypot(L.sx, L.sy), dz = lm > 0.25 ? L.sy : 0, dx = lm > 0.25 ? L.sx : 0;
    if ((dx || dz) && !S.rope) { const sp = (Math.hypot(dx, dz) > 0.92 ? 3.4 : 2.3) * legMul() * (dragging() ? 0.5 : 1) * dt, s = Math.sin(head.yaw), c = Math.cos(head.yaw); rig.position.x += (-s * -dz + c * dx) * sp; rig.position.z += (-c * -dz - s * dx) * sp; }
  }
}
// quest-store: spectate. Free flight through walls: the left stick flies where you look (pitch included), the right stick goes up and
// down and snap-turns. B or Y (either hand) opens the spectator menu; the trigger presses its buttons.
const WATCH_UP = 2.2;
function placeWatch() { placeAtSpawn(); headWorld(); rig.position.y += WATCH_UP; S.feetY = rig.position.y; }
function watchMove(dt) {
  const L = hands[0].in, R = hands[1].in;
  if (Math.abs(R.sx) > 0.6 && !snapLatch) { snapLatch = true; headWorld(); const bx = head.pos.x, bz = head.pos.z; rig.rotation.y -= Math.sign(R.sx) * Math.PI / 6; headWorld(); rig.position.x += bx - head.pos.x; rig.position.z += bz - head.pos.z; }
  else if (Math.abs(R.sx) < 0.3) snapLatch = false;
  const lm = Math.hypot(L.sx, L.sy), dz = lm > 0.25 ? -L.sy : 0, dx = lm > 0.25 ? L.sx : 0, up = Math.abs(R.sy) > 0.3 && Math.abs(R.sx) < 0.5 ? -R.sy : 0;
  const sp = (Math.hypot(dx, dz) > 0.92 ? 9 : 4) * dt; v2.set(0, 0, -1).applyQuaternion(head.quat); v3.set(1, 0, 0).applyQuaternion(head.quat).setY(0).normalize();
  rig.position.addScaledVector(v2, dz * sp).addScaledVector(v3, dx * sp); rig.position.y += up * 3 * dt;
  rig.position.y = Math.max(-1, Math.min(60, rig.position.y)); S.feetY = rig.position.y;
}
function watchDesk(dt) {   // desktop spectating: WASD flies along the view, Q / E down and up
  rig.rotation.y = S.yaw; camera.rotation.set(S.pitch, 0, 0); camera.position.set(0, S.eye, 0); camera.updateMatrixWorld(true);
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), u = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0), sp = (keys.ShiftLeft ? 12 : 5) * dt;
  v2.set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())); v3.set(1, 0, 0).applyAxisAngle(UP, S.yaw);
  rig.position.addScaledVector(v2, f * sp).addScaledVector(v3, r * sp); rig.position.y += u * sp; headWorld();
}
function watchHands() {
  for (const h of hands) { if (!h.active) continue; h.item = null;
    if (press(h, 'b')) { toggleMenu(); continue; }
    if (press(h, 'trig')) { v2.set(0, 0, -1).applyQuaternion(h.quat); tryPanel(h.pos, v2); } }
}
function moveDesktop(dt) {
  rig.rotation.y = S.yaw; camera.rotation.set(S.pitch, 0, 0); S.eye += ((S.crouch ? 1.0 : 1.66) - S.eye) * Math.min(1, dt * 10); camera.position.set(0, S.eye, 0);
  if (holding()) return;
  if (S.me.down || S.rope || S.fly) { if (S.rope || S.fly) { const h = hands[1]; Object.assign(h.prev, h.in); h.active = true; h.in.trig = mouseL ? 1 : 0; } return; }   // on a rope: W / S climb and descend (rope.js)
  const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - S.tmove.y, r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + S.tmove.x, len = Math.hypot(f, r);
  // flying the drone: W/S forward and back, A/D turn, Q/E down and up
  if (S.tool === 'drone' && tech.flying() && !S.me.down) { tech.steer(f, 0, r, (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0), dt); const h = hands[1]; Object.assign(h.prev, h.in); h.active = true; h.in.trig = mouseL ? 1 : 0; return; }
  if (len > 0.08) { const sp = (keys.ShiftLeft || (S.touch && len > 0.92) ? 3.5 : 2.3) * legMul() * Math.min(1, len) * dt / len, s = Math.sin(S.yaw), c = Math.cos(S.yaw); rig.position.x += (-s * f + c * r) * sp; rig.position.z += (-c * f - s * r) * sp; }
  const h = hands[1]; Object.assign(h.prev, h.in); h.active = true; h.in.trig = mouseL ? 1 : 0;
}
// PvP, one life: three seconds after you go down the view floats behind a teammate who is still up (shoulder height,
// 2 m back). Your own head still looks around freely. Back to your body as soon as you are revived or the round ends.
let specT = 0; const specAt = new THREE.Vector3(0, -99, 0);
function spectate(dt) {
  const want = S.pvp && S.me.down && S.phase === 'active';
  const now = performance.now(); if (!want) specT = 0; else if (!specT) specT = now;
  const mates = want && now - specT > 3000 ? [...S.officers.values()].filter(o => o.team === S.me.team && !o.down) : [];
  const o = mates.find(q => q.id === S.specId) || mates[0];
  if (!o) { if (S.spec) { S.spec = null; S.specId = 0; placeAtSpawn(); } return; }
  S.spec = o.name || 'TEAMMATE'; S.specId = o.id;
  const hp = o.head.position, yaw = o.e.y, tx = hp.x + Math.sin(yaw) * 2.0, tz = hp.z + Math.cos(yaw) * 2.0, ty = hp.y + 0.6;
  if (specAt.y < -50 || specAt.distanceTo(hp) > 12) specAt.set(tx, ty, tz); else specAt.lerp(v1.set(tx, ty, tz), Math.min(1, dt * 4));
  if (S.mode === 'vr') { headWorld(); rig.position.x += specAt.x - head.pos.x; rig.position.y += specAt.y - head.pos.y; rig.position.z += specAt.z - head.pos.z; }
  else { rig.position.set(specAt.x, specAt.y - S.eye, specAt.z); }
}
function headWorld() {
  rig.updateMatrixWorld(true); head.pos.copy(camera.position).applyMatrix4(rig.matrixWorld); head.quat.copy(rig.quaternion).multiply(camera.quaternion);
  head.fwd.set(0, 0, -1).applyQuaternion(head.quat); head.yaw = Math.atan2(-head.fwd.x, -head.fwd.z);
  // quest-store: your body faces between where you look and where your hands are (both hands out in front: halfway to them),
  // and catches up smoothly past 5 degrees. It used to turn only once you looked 40 degrees off it, so turning to aim left the
  // body behind: the far hand (usually the left, on the foregrip) had to reach across the chest and the arm looked broken.
  let want = head.yaw;
  if (S.mode === 'vr' && hands[0].active && hands[1].active) { const mx = (hands[0].pos.x + hands[1].pos.x) / 2 - head.pos.x, mz = (hands[0].pos.z + hands[1].pos.z) / 2 - head.pos.z;
    if (mx * mx + mz * mz > 0.04) { const hy = Math.atan2(-mx, -mz), dh = angd(hy, head.yaw); if (Math.abs(dh) < 1.2) want = head.yaw + dh * 0.5; } }
  const d = angd(want, S.bodyYaw); if (S.mode !== 'vr') S.bodyYaw += d; else if (Math.abs(d) > 0.08) S.bodyYaw += (d - Math.sign(d) * 0.08) * 0.15;
}
function collide() {
  if (S.spec) return;   // spectating: the camera floats behind a teammate
  if (S.rope || S.fly) { S.perch = null; headWorld(); return; }   // hanging on a rope, or riding in the helicopter
  if (S.perch) {   // standing on something you climbed: stay at its height while over it; step off where the drop is survivable
    const b = S.perch, m = 0.1; headWorld(); let x = head.pos.x, z = head.pos.z;
    if (!(x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m)) {
      const nb = ledgeNear(level, S.doorOpen, x, z, b.y1 - 1, 0.05, 0.7, 1.3);   // straight onto the next thing at about this height
      if (nb) S.perch = nb.b; else if (b.y1 - level.groundY(x, z, b.y1) > 2.5 || S.me.down) { x = Math.max(b.x0 - m, Math.min(x, b.x1 + m)); z = Math.max(b.z0 - m, Math.min(z, b.z1 + m)); } else S.perch = null;
    }
    if (S.perch) { const y = S.perch.y1; [x, z] = resolveCircle(level, S.doorOpen, x, z, 0.25, y); rig.position.x += x - head.pos.x; rig.position.z += z - head.pos.z; S.feetY = y; rig.position.y += (y - rig.position.y) * 0.3; headWorld(); return; }
  }
  headWorld(); let [x, z] = resolveCircle(level, S.doorOpen, head.pos.x, head.pos.z, 0.25, S.feetY);
  // q240: an AI officer is solid: walk into him and you stop at his edge (he steps back out of the way on the server), off walls again
  for (const o of S.officers.values()) { if (!o.bot || o.down || o.team !== S.me.team) continue; const q = o.head.position; if (Math.abs(q.y - 1.5 - S.feetY) > 1) continue;
    const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < BOT_R && d > 1e-3) { [x, z] = resolveCircle(level, S.doorOpen, q.x + dx / d * BOT_R, q.z + dz / d * BOT_R, 0.25, S.feetY); } }
  if (M.maxDrop) { if (S.feetY - level.groundY(x, z, S.feetY) > M.maxDrop && S.safe) [x, z] = S.safe; else S.safe = [x, z]; }   // no walking off a tower (out of a broken window, off a roof's edge)
  rig.position.x += x - head.pos.x; rig.position.z += z - head.pos.z; S.feetY = level.groundY(x, z, S.feetY); rig.position.y += (S.feetY - rig.position.y) * 0.35; headWorld();
}

// ---------- weapon handling ----------
function placeGuns(dt) {
  for (const k in guns) {
    const G = guns[k], m = G.mesh; G.kick *= Math.exp(-14 * dt);
    if (G.where === 'holster') {
      m.visible = S.mode === 'vr'; bodyPt(HOLSTER[k], m.position); q1.setFromAxisAngle(UP, head.yaw); m.quaternion.copy(q1).multiply(q1.setFromEuler(_he.set(...HOLSTER_ROT[k])));   // (x, y, z, order)
    } else {
      const h = hands[G.where], o = hands[1 - G.where]; m.visible = true; m.position.copy(h.pos);
      if (k === 'rifle' && o.support) { v1.set(0, 1, 0).applyQuaternion(h.quat); m1.lookAt(h.pos, v2.copy(o.pos).addScaledVector(v1, -0.02), v1); m.quaternion.setFromRotationMatrix(m1); }
      else { m.quaternion.copy(h.quat); if (k === 'pistol' && S.mode === 'vr') m.quaternion.multiply(PISTOL_TILT); }   // a controller is held at a steeper angle than a pistol grip
      const sh = armShake(); if (sh) { const t = S.now; m.quaternion.multiply(q1.setFromEuler(new THREE.Euler(sh * (Math.sin(t * 2.3) + 0.6 * Math.sin(t * 5.3 + 1)), sh * (Math.sin(t * 1.9 + 2) + 0.6 * Math.sin(t * 4.7)), 0))); }
      m.quaternion.multiply(q1.setFromAxisAngle(v1.set(1, 0, 0), G.kick)); m.position.addScaledVector(v1.set(0, 0, 1).applyQuaternion(m.quaternion), G.kick * 0.25);
    }
    G.ud.mag.visible = G.st.mag !== null; if (G.ud.bolt) G.ud.bolt.visible = G.st.locked; if (G.ud.slide) G.ud.slide.position.z = G.ud.slideZ + (G.st.locked ? 0.03 : 0);
    if (G.flashT > 0) G.flashT -= dt; G.ud.flash.visible = G.flashT > 0; m.updateMatrixWorld(true);
  }
  guns.rifle.ud.ret.visible = guns.rifle.where !== 'holster'; if (guns.pistol.ud.ret) guns.pistol.ud.ret.visible = guns.pistol.where !== 'holster';   // the reticle's own shader decides, per eye, how much of it shows through the sight window
  // flashlight follows the gun in hand
  const A = gunIn(hands[1]) || gunIn(hands[0]); torch.intensity = A && S.light ? TORCH_I : 0;
  if (A) { A.mesh.localToWorld(torch.position.copy(A.ud.light)); torch.target.position.set(0, 0, -6).add(A.ud.light); A.mesh.localToWorld(torch.target.position); torch.target.updateMatrixWorld(); }
}
function fire(h, G, o) {
  const held = h.in.trig > 0.6, edge = held && !(h.prev.trig > 0.6);
  if (G.kind === 'rifle' && S.tool === 'shield' && myRole() === 'medic') { if (edge) { hint(head.pos.x + head.fwd.x, head.pos.y - 0.2, head.pos.z + head.fwd.z, 'RIOT SHIELD UP: PISTOL ONLY'); sfx.click(); } return; }
  if (S.me.holding && G.kind === 'rifle') { if (edge) { hint(head.pos.x + head.fwd.x, head.pos.y - 0.2, head.pos.z + head.fwd.z, 'PISTOL ONLY WHILE HOLDING A HOSTAGE'); sfx.click(); } return; }
  if (h.block && !held) h.block = false;
  if (!held && !press(h, 'a') && !press(h, 'b') && !press(h, 'stick')) return;
  G.mesh.localToWorld(v1.copy(G.ud.muzzle)); v2.set((Math.random() - 0.5) * 0.008, (Math.random() - 0.5) * 0.008, -1).normalize().applyQuaternion(G.mesh.quaternion);
  if (edge && tryPanel(v1, v2)) { h.block = true; return; }
  if (h.block) return;
  if (S.me.down) return;
  const r = pullTrigger(G.st, S.now, edge, held);
  if (r === 'fire') {
    net.send({ t: 'shot', o: [v1.x, v1.y, v1.z], d: [v2.x, v2.y, v2.z], w: G.kind });
    const d = rayStatic(level, S.doorOpen, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, 60, 'bullet'); tracer(v1, v3.copy(v2).multiplyScalar(d).add(v1));
    if (G.kind === 'pistol' && SUPP.on) sfx.shotSupp(); else sfx.shot(null, G.kind === 'rifle' && S.pvp && S.me.team === 'tango' ? 'ak' : G.kind); G.kick += (o.support ? 0.03 : 0.07) * GUNS[G.kind].recoil; G.flashT = 0.045; buzz(h, 1, 50); if (o.support) buzz(o, 0.5, 40);
    if (G.st.locked) sfx.lock();
  } else if (r === 'click') sfx.dry(G.kind);
  if (S.mode !== 'vr') return;
  if (press(h, 'a') && G.st.mag !== null) { ejectMag(G.st); sfx.magOut(G.kind); buzz(h, 0.4, 30); }
  if (press(h, 'b') && release(G.st)) { sfx.bolt(G.kind); buzz(h, 0.6, 40); }
  if (press(h, 'stick') && G.kind === 'rifle') { toggleMode(G.st); sfx.selector(); }
}
function grab(h, o) {   // grip pressed on hand h; o is the other hand
  // the other hand holds a grenade with its pin in, and this hand closes on the ring: the pin comes out (q217: a grenade is three
  // steps: take it off the vest, pull the pin with the other hand, throw it; let go with the pin still in and it goes back on the vest)
  if ((o.item === 'flash' || o.item === 'smoke') && o.pin) { const m = o.nades[o.item], r = pinRing(m); m.updateMatrixWorld(true); r.getWorldPosition(v4);
    if (v4.distanceTo(h.pos) < 0.13) { o.pin = false; sfx.selector(); buzz(h, 0.8, 50); buzz(o, 0.4, 30); return; } }
  const G = gunIn(h); if (G) { G.where = 'holster'; h.item = null; o.support = false; o.rackG = null; sfx.click(); return; }
  if (h.item) return;
  if (S.propHand === h.i && isPerk(S.tool)) { if (S.tool === 'drone' && tech.flying()) tech.droneUse(h.pos, head.yaw); S.tool = 'hands'; S.propHand = null; o.sledgeSup = false; o.pumpSup = false; sfx.click(); buzz(h, 0.5, 30); return; }
  if (ropes.grabVR(h)) return;   // a rope: hand over hand
  if (shieldOn() && !S.me.holding) { const n = nearestHostage(h.pos, 0.75); if (n != null) { h.shield = true; buzz(h, 0.6, 60); return net.send({ t: 'hold', n }); } }   // free hand on a hostage: take them as a shield
  const OG = gunIn(o), z = zoneFor(h, o);   // the same lookup that draws the highlight, so you grab exactly what is lit
  if (z) {
    buzz(h, 0.5, 30);
    if (z === 'nvg') toggleNVG(); else if (z === 'radio') toggleMenu();
    else if (z === 'rack') { h.rackG = OG; h.rackStart.copy(h.pos); h.rackDone = false; }
    else if (z === 'fore') h.support = true;
    else if (z === 'sgrip') h.sledgeSup = true;
    else if (z === 'pump') { h.pumpSup = true; S.pumpBack = false; }
    else if (z.startsWith('perk:')) { const k = perkSlot(z.slice(5)); if (k) { S.tool = k; S.propHand = h.i; o.sledgeSup = false; o.pumpSup = false; sfx.click(); if (k === 'drone' && !tech.flying()) hint(h.pos.x, h.pos.y + 0.12, h.pos.z, 'TRIGGER: LAUNCH  GRIP: PUT BACK'); } }
    else if (z === 'rifle' || z === 'pistol') { guns[z].where = h.i; h.item = z; sfx.click(); }
    else if (z === 'pouch') { const kind = OG ? OG.kind : 'rifle'; if (guns[kind].mags > 0) { guns[kind].mags--; h.item = 'mag'; h.magKind = kind; sfx.click(); } else sfx.beep(null, 200); }
    else if (z === 'flash' || z === 'smoke') { h.item = z; h.pin = true; sfx.click();
      if (PIN_TIP.n < 3) { PIN_TIP.n++; try { localStorage.setItem('bl_pintip', PIN_TIP.n); } catch (e) { } hint(h.pos.x, h.pos.y + 0.15, h.pos.z, 'PULL THE PIN WITH YOUR OTHER HAND'); } }
    return;
  }
  if (S.me.down) return;
  if (useWorld(h)) return;
  ledgeGrab(h);
}
// empty hand, grip or trigger: cuff, revive, or work a door
function useWorld(h) {
  if (S.me.down) return false;
  if (nearBreaker(h.pos, 0.45)) { net.send({ t: 'breaker' }); buzz(h, 1, 60); return true; }
  if (nearLaptop(h.pos, 0.5) && !camsOpen()) { if (myRole() === 'tech') { net.send({ t: 'laptop' }); buzz(h, 1, 60); } else hint(M.laptop.x, M.laptop.y + 0.3, M.laptop.z, 'SECURITY LAPTOP: TECHNICIAN ONLY'); return true; }
  const n = nearestCuffable(h.pos, 1.0); if (n != null) { h.hold = { kind: 'cuff', id: n, t: 0, need: 1.2 }; return true; }
  const p = nearestDowned(h.pos, 0.9); if (p != null) { h.hold = { kind: 'revive', id: p, t: 0, need: 3, p0: h.pos.clone() }; return true; }
  const d = nearestDoor(h.pos, 0.95); if (d < 0) return false;
  if (tangoTools() && !S.doorOpen[d] && (S.tool === 'pick' || S.tool === 'cutters')) { const D = level.doors[d], lock = S.tool === 'pick';
    if (lock ? S.doorLocked[d] || D.pad !== undefined : S.doorTrap[d]) { hint(D.cx, D.y + 1.2, D.cz, lock ? 'ALREADY LOCKED' : 'ALREADY RIGGED'); return true; }
    if (!(lock ? S.me.locks : S.me.traps)) { hint(D.cx, D.y + 1.2, D.cz, lock ? 'NO LOCKS LEFT' : 'NO TRAPS LEFT'); return true; }
    h.hold = { kind: lock ? 'lockdoor' : 'trapdoor', id: d, t: 0, need: lock ? 2 : 3 }; return true; }   // terrorist: keep holding on the door to lock it / rig the wire
  if (S.tool === 'cam' && !S.doorOpen[d]) { h.hold = { kind: 'cam', id: d, t: 0, need: 1e9 }; if (S.doorTrap[d]) hint(level.doors[d].cx, level.doors[d].y + 1.3, level.doors[d].cz, 'TRIPWIRE BEHIND DOOR'); return true; }   // slide the camera under: keep holding to watch
  if (S.tool === 'cutters' && S.doorTrap[d] && !S.doorOpen[d]) { h.hold = { kind: 'disarm', id: d, t: 0, need: 2.5 }; return true; }
  const D0 = level.doors[d]; if (D0.pad !== undefined && S.doorLocked[d]) { if (S.tool === 'cutters') h.hold = { kind: 'snip', id: d, t: 0, need: 1.5 }; else hint(D0.cx, D0.y + 1.2, D0.cz, 'PADLOCKED: USE CUTTERS'); return true; }   // squeeze the cutters through the shackle
  net.send({ t: 'door', d }); buzz(h, 0.5, 30);
  if (S.doorLocked[d] && !S.doorOpen[d] && !tangoTools()) { const D = level.doors[d]; if (S.tool === 'pick') h.hold = { kind: 'pick', id: d, t: 0, need: 4 }; else hint(D.cx, D.y + 1.2, D.cz, 'NEED LOCKPICK OR KICK'); }   // with the lockpick out, keep holding to pick
  return true;
}
// The ram hangs from the rear handle in the hand that drew it. One hand: it hangs nose down and forward, heavy. Two hands: it runs from
// the rear fist through the front one, handles up.
function ramPose(h, o, m) {
  fistAt(h, m.position); const up = v4.set(0, 1, 0), z = v1;
  if (ramBoth(h) && fistAt(o, v2).distanceTo(m.position) > 0.12) z.copy(m.position).sub(v2).normalize();
  else { z.set(0, 0, -1).applyQuaternion(h.quat).setY(0); if (z.lengthSq() < 1e-4) z.copy(head.fwd).setY(0); z.normalize().multiplyScalar(-Math.cos(0.8)).setY(Math.sin(0.8)); }
  if (Math.abs(z.y) > 0.97) up.set(0, 0, -1).applyQuaternion(h.quat);
  const x = v2.crossVectors(up, z).normalize(), y = v3.crossVectors(z, x); m1.makeBasis(x, y, z); m.quaternion.setFromRotationMatrix(m1);
}
function handVR(h, o, dt) {
  if (!h.active) return;
  if (press(h, 'grip')) grab(h, o);
  if (released(h, 'grip')) { ropes.releaseVR(h); h.ledge = null; if (h.shield) { h.shield = false; net.send({ t: 'release' }); } h.support = false; h.sledgeSup = false; h.pumpSup = false; h.rackG = null; if (h.item === 'mag') { guns[h.magKind].mags++; h.item = null; }
    else if ((h.item === 'flash' || h.item === 'smoke') && h.pin) { h.item = null; h.pin = false; sfx.click(); }   // pin still in: back on the vest
    else if (h.item === 'flash' || h.item === 'smoke') { net.send({ t: 'throw', k: h.item, o: [h.pos.x, h.pos.y, h.pos.z], v: [h.vel.x * 1.3, h.vel.y * 1.3 + 0.6, h.vel.z * 1.3] }); h.item = null; buzz(h, 0.7, 40); } }   // let go to throw: it leaves with your hand's speed
  if (h.hold && !(h.in.grip > 0.5) && !(h.in.trig > 0.5)) endDrag(h);
  const G = gunIn(h), OG = gunIn(o);
  if (G) fire(h, G, o);
  else {
    // order wheel open on this hand: trigger or Y/B picks the order under the hand (or cancels from the middle)
    const confirm = wheel.open && wheel.hand === h && wheel.kind === 'orders' && (press(h, 'trig') || press(h, 'b')); if (confirm) { closeWheel(h); h.bLock = true; }
    if (!confirm && press(h, 'trig')) {
      let cut = null, cd = 0.07;   // nearest wire to the hand, so neighbouring wires are not cut by mistake
      const tip = v2.set(0, 0, -0.09).applyQuaternion(h.quat).add(h.pos);   // the cutter jaws reach past the hand
      if (!S.me.down) for (let i = 0; i < S.bombs.length; i++) { const b = S.bombs[i]; if (b.defused) continue; for (let w = 0; w < 4; w++) if (b.wires[w].visible) { b.wirePos(w, v1); const d = Math.min(v1.distanceTo(h.pos), v1.distanceTo(tip)); if (d < cd) { cd = d; cut = { t: 'cut', b: i, w }; } } }
      if (cut && myRole() === 'tech' && S.tool !== 'cutters') { net.send({ t: 'hack', b: cut.b }); buzz(h, 0.8, 60); }
      else if (cut) { if (S.tool === 'cutters') { net.send(cut); buzz(h, 0.8, 40); } else { const p = S.bombs[cut.b].g.position; hint(p.x, p.y + 0.4, p.z, 'SELECT CUTTERS'); } }
      else { v2.set(0, 0, -1).applyQuaternion(h.quat); if (!tryPanel(h.pos, v2) && !h.item && !h.hold) { if (techUse(h.pos, h)) buzz(h, 0.5, 30); else useWorld(h); } }
    }
    // Y/B: tap = shout; hold = point (green laser and ring on the target), let go = lock it and open the order wheel
    if (press(h, 'b') && !confirm) { h.bT = 0; h.bAim = false; }
    if (h.in.b > 0.5 && !h.bLock) { h.bT += dt; if (!h.bAim && h.bT > 0.25 && !wheel.open && botsUp()) h.bAim = true; if (h.bAim) aimOrders(h); }
    if (released(h, 'b')) { if (h.bLock) h.bLock = false; else if (h.bAim) { h.bAim = false; orderLaser.visible = false; const T = wheel.target || { kind: 'none', name: '' }; markOrder(T); openWheel(h, orderList(T), 'orders', T.kind === 'door' ? orderTag.userData.txt : T.name); } else if (!wheel.open) doShout(); }
    if (press(h, 'a')) h.aT = 0;
    if (h.in.a > 0.5) { h.aT += dt; if (h.aT > 0.22 && !wheel.open) openWheel(h); }
    if (released(h, 'a')) { if (wheel.open && wheel.hand === h && wheel.kind === 'tools') closeWheel(h); else S.light = !S.light; }
    if (wheel.open && wheel.hand === h) drawWheel(wheelPick(h));
    if (press(h, 'stick')) doKick();
  }
  if (h.item === 'mag') {
    const mm = h.mags[h.magKind]; mm.position.copy(h.pos); mm.quaternion.copy(h.quat);
    if (OG && OG.kind === h.magKind && OG.st.mag === null && OG.mesh.localToWorld(v1.copy(OG.ud.magwell)).distanceTo(h.pos) < 0.1) { insertMag(OG.st, GUNS[OG.kind].cap); h.item = null; sfx.magIn(OG.kind); buzz(h, 0.8, 40); buzz(o, 0.5, 40); }
  }
  for (const k in h.mags) h.mags[k].visible = h.item === 'mag' && h.magKind === k;
  for (const k in h.nades) { const m = h.nades[k]; m.visible = h.item === k; if (m.visible) { m.position.copy(h.pos); m.quaternion.copy(h.quat); pinRing(m).visible = h.pin; } }
  // the ram: a hard thrust (both hands driving it forward past 1.6 m/s) with its face on a closed door or wall panel smashes it. It
  // only works with both hands on its handles; one hand on it and a thrust at a door says so
  { const m = h.tools.sledge; if (m.visible && h.vel && S.now - (S.smashT || 0) > 0.6) { const fwd = v1.set(0, 0, -1).applyQuaternion(m.quaternion), both = ramBoth(h), sp = (both ? v2.copy(h.vel).add(o.vel).multiplyScalar(0.5) : v2.copy(h.vel)).dot(fwd);
    if (sp > 1.6) { const i = nearDoor(v3.set(0, 0, -RAM_HEAD).applyQuaternion(m.quaternion).add(m.position), 0.5); if (i >= 0) { S.smashT = S.now;
      if (both) { net.send({ t: 'smash', d: i }); buzz(h, 1, 120); buzz(o, 1, 120); } else { hint(v3.x, v3.y + 0.25, v3.z, 'BOTH HANDS ON THE RAM'); buzz(h, 0.3, 40); } } } } }
  for (const k in h.tools) { const m = h.tools[k], prop = !!PROPS[k]; m.visible = !h.item && S.tool === k && (isPerk(k) && S.propHand != null ? S.propHand === h.i : k === 'shield' ? h.i === 0 : (!!OG || h.i === 0)) && !(k === 'drone' && (S.mode !== 'vr' || tech.flying())) && (!prop || !!myRole());
    // tools sit tilted up out of the fist, not straight along the pointing line; a second hand on the ram's front handle aims it from the first hand to the second
    if (m.visible) { m.position.copy(h.pos); m.quaternion.copy(h.quat); if (!prop) m.quaternion.multiply(TOOL_TILT);
      if (k === 'drone') { m.quaternion.copy(h.quat); m.position.copy(v1.set(0, -0.07, -0.1).applyQuaternion(h.quat).add(h.pos)); }
      if (k === 'sledge') ramPose(h, o, m);
      if (k === 'shotgun') {
        // two hands: aimed from the wrist hand along the barrel to the pump hand (as the rifle is to its foregrip)
        if (o.pumpSup && o.active) { v1.set(0, 1, 0).applyQuaternion(h.quat); fistAt(h, v2); fistAt(o, v3).addScaledVector(v1, -(SG_PUMP.y - SG_WRIST.y)); if (v3.distanceTo(v2) > 0.15) { m1.lookAt(v2, v3, v1); m.quaternion.setFromRotationMatrix(m1); } }
        m.position.copy(fistAt(h, v2)).sub(v1.copy(SG_WRIST).applyQuaternion(m.quaternion)); } } }
  pumpTick(h, o);
  if (h.rackG && !h.rackDone) { const back = v1.set(0, 0, 1).applyQuaternion(h.rackG.mesh.quaternion); if (v2.copy(h.pos).sub(h.rackStart).dot(back) > 0.045) { rack(h.rackG.st); h.rackDone = true; sfx.rack(h.rackG.kind); buzz(h, 0.8, 50); buzz(o, 0.4, 50); } }
  const bar = bars[h.i]; bar.visible = !!h.hold;
  // a revive hold with the hand moving off (30 cm): a drag instead (co-op only; in PvP a downed player is out of the round)
  if (h.hold && h.hold.kind === 'revive' && !S.pvp && h.hold.p0 && h.pos.distanceTo(h.hold.p0) > 0.3) { h.hold = { kind: 'drag', id: h.hold.id, t: 0 }; sfx.click(); buzz(h, 0.6, 40); }
  if (h.hold && h.hold.kind === 'drag') { bar.visible = false; dragTick(h, h.hold, dt); }
  else if (h.hold) {
    const H = h.hold; let tx, tz, ok = true;
    if (H.kind === 'pick' || H.kind === 'cam' || H.kind === 'disarm' || H.kind === 'snip' || H.kind === 'lockdoor' || H.kind === 'trapdoor') { const d = level.doors[H.id]; tx = d.cx; tz = d.cz; ok = !S.doorOpen[H.id] && (H.kind === 'pick' || H.kind === 'snip' ? S.doorLocked[H.id] : H.kind === 'disarm' ? S.doorTrap[H.id] > 0 : H.kind === 'lockdoor' ? !S.doorLocked[H.id] : H.kind === 'trapdoor' ? !S.doorTrap[H.id] : true); if (H.kind === 'cam') { dcam.door = H.id; dcam.hand = h; } }
    else { const tgt = H.kind === 'cuff' ? S.actors.get(H.id) : S.officers.get(H.id), tp = tgt && (H.kind === 'cuff' ? tgt.g.position : downPt(tgt)); ok = !!tp; if (tp) { tx = tp.x; tz = tp.z; } }
    if (!ok || Math.hypot(tx - h.pos.x, tz - h.pos.z) > 1.3) h.hold = null;
    else {
      H.t += dt; if (H.kind !== 'cam') buzz(h, H.kind === 'pick' ? 0.12 + 0.2 * Math.random() : 0.2, 20); if (H.kind === 'pick' && Math.floor(H.t * 3) !== Math.floor((H.t - dt) * 3)) sfx.pickTick();
      bar.position.copy(h.pos).y += 0.09; bar.quaternion.copy(head.quat); bar.scale.x = Math.max(0.02, Math.min(1, H.t / H.need)); bar.material.color.set(H.kind === 'pick' ? 0xffc040 : 0x40ff80);
      if (H.kind === 'cam') bar.visible = false;
      if (H.t >= H.need && H.kind === 'revive' && noRevive()) { sayAt(h.pos.x, h.pos.y + 0.2, h.pos.z, 'NO REVIVES ON EXPERT', '#ff8a7a'); h.hold = null; }
      else if (H.t >= H.need) { net.send(H.kind === 'cuff' ? { t: 'cuff', n: H.id } : H.kind === 'revive' ? { t: 'revive', p: H.id } : { t: H.kind, d: H.id }); h.hold = null; }
    }
  }
}

// ---------- vest zones: what an empty hand would grab, lit up and labelled before you grab it ----------
const ZONES = [['rifle', 0.22], ['pistol', 0.2], ['pouch', 0.17], ['radio', 0.14], ['flash', 0.12], ['smoke', 0.12], ['nvg', 0.17], ['perk:L', 0.2], ['perk:R', 0.2]];
function zonePos(k, out) { return k === 'nvg' ? out.copy(head.pos).addScaledVector(head.fwd, 0.05).setY(head.pos.y + 0.07) : k === 'rifle' || k === 'pistol' ? out.copy(guns[k].mesh.position) : bodyPt(HOLSTER[k], out); }
function zoneFor(h, o) {
  const OG = gunIn(o);
  if (sledgeIn(o) && sledgeHandle(o.tools.sledge, h.pos, v3) < 0.16) return 'sgrip';
  if (shotgunIn(o) && o.tools.shotgun.localToWorld(v3.copy(SG_PUMP)).distanceTo(fistAt(h, v2)) < 0.14) return 'pump';
  if (OG) { if (OG.mesh.localToWorld(v3.copy(OG.ud.rack)).distanceTo(h.pos) < 0.11) return 'rack'; if (OG.kind === 'rifle' && OG.mesh.localToWorld(v3.copy(OG.ud.fore)).distanceTo(h.pos) < 0.2) return 'fore'; }
  let best = null, bd = 1e9;
  for (const [k, r] of ZONES) { if ((k === 'rifle' || k === 'pistol') && guns[k].where !== 'holster') continue; if ((k === 'flash' && S.me.fl <= 0) || (k === 'smoke' && S.me.sm <= 0)) continue; if (k.startsWith('perk:') && !perkSlot(k.slice(5))) continue; const d = zonePos(k, v3).distanceTo(h.pos); if (d < r && d < bd) { bd = d; best = k; } }
  return best;
}
const hintFx = hands.map(() => { const ring = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.32, depthTest: false, fog: false })); ring.renderOrder = 993; ring.visible = false;
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const tex = new THREE.CanvasTexture(c), tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false })); tag.scale.set(0.2, 0.0375, 1); tag.renderOrder = 993; tag.visible = false; scene.add(ring, tag); return { ring, tag, c, tex, text: '' }; });
function vestHints() {
  hands.forEach((h, i) => {
    const F = hintFx[i], o = hands[1 - i], z = S.mode === 'vr' && h.active && !h.item && !h.support && !h.sledgeSup && !h.pumpSup && S.propHand !== h.i && !h.rackG && !h.hold && !(h.in.grip > 0.5) ? zoneFor(h, o) : null;
    if (z && z !== h.zone) buzz(h, 0.25, 15); h.zone = z; F.ring.visible = F.tag.visible = !!z; if (!z) return;
    const OG = gunIn(o); if (z === 'rack') OG.mesh.localToWorld(F.ring.position.copy(OG.ud.rack)); else if (z === 'fore') OG.mesh.localToWorld(F.ring.position.copy(OG.ud.fore)); else if (z === 'sgrip') sledgeHandle(o.tools.sledge, h.pos, F.ring.position); else if (z === 'pump') o.tools.shotgun.localToWorld(F.ring.position.copy(SG_PUMP)); else zonePos(z, F.ring.position);
    const text = { rifle: 'RIFLE', pistol: 'PISTOL', pouch: 'MAGAZINE x' + guns[OG ? OG.kind : 'rifle'].mags, radio: 'RADIO: MENU', flash: 'FLASHBANG x' + S.me.fl, smoke: 'SMOKE x' + S.me.sm, nvg: 'NIGHT VISION', rack: 'CHARGING HANDLE', fore: 'FOREGRIP', sgrip: 'FRONT HANDLE', pump: 'PUMP' }[z] || (z.startsWith('perk:') ? PERK_NAME[perkSlot(z.slice(5))] : undefined);
    if (text !== F.text) { F.text = text; const g = F.c.getContext('2d'); g.clearRect(0, 0, 256, 48); g.fillStyle = 'rgba(5,10,8,0.75)'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#7dffa0'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 25); F.tex.needsUpdate = true; }
    F.tag.position.copy(F.ring.position); F.tag.position.y += 0.11;
  });
}
// ---------- grenades in flight and smoke clouds (positions come from the server) ----------
const softTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const nadePool = Array.from({ length: 6 }, (_, i) => { const m = makeNade(i % 2 ? 'smoke' : 'flash'); m.visible = false; scene.add(m); return m; });
// Smoke is drawn as a handful of soft quads turned to face you (not point sprites, which headsets cap in size).
const SMOKE_N = 14, smokePool = Array.from({ length: 4 }, () => {
  const off = new Float32Array(SMOKE_N * 4), pos = new Float32Array(SMOKE_N * 12), uv = new Float32Array(SMOKE_N * 8), idx = [];
  for (let i = 0; i < SMOKE_N; i++) { const u = Math.random() * 6.28, r = Math.cbrt(Math.random()) * 0.8; off.set([Math.cos(u) * r, Math.random() * 0.7 + 0.1, Math.sin(u) * r, 0.75 + Math.random() * 0.5], i * 4); uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: softTex, color: 0xb8bcc0, transparent: true, opacity: 0.5, depthWrite: false })); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh); return { mesh, off, pos, g, s: null };
});
function nadeView(G, SM) {
  const used = [0, 0]; for (const m of nadePool) m.visible = false;
  for (const [k, x, y, z] of G) { const m = nadePool[k + 2 * used[k]++]; if (m) { m.visible = true; m.position.set(x, y + 0.03, z); m.rotation.x += 0.6; } }
  smokePool.forEach((c, i) => { c.s = SM[i] || null; });
}
let smokeFog = 0, smokeFogCur = 0; const smokeCol = new THREE.Color();
function smokeDraw() {
  smokeFog = 0; const R = v1.set(1, 0, 0).applyQuaternion(head.quat), U = v2.set(0, 1, 0).applyQuaternion(head.quat);
  for (const c of smokePool) {
    const s = c.s; c.mesh.visible = !!s; if (!s) continue; const [x, y, z, t] = s, r = Math.min(3.4, 0.8 + t * 1.6), op = Math.min(1, t / 1.5) * (t > 16 ? (20 - t) / 4 : 1);
    // standing inside a cloud would mean many screen-filling layers; thick fog does the same job for almost nothing
    const dx = head.pos.x - x, dy = head.pos.y - y - 1, dz = head.pos.z - z; if (dx * dx + dy * dy * 0.5 + dz * dz < r * r * 0.8) { c.mesh.visible = false; smokeFog = Math.max(smokeFog, op); continue; }
    for (let i = 0; i < SMOKE_N; i++) { const cx = x + c.off[i * 4] * r, cy = y + c.off[i * 4 + 1] * r, cz = z + c.off[i * 4 + 2] * r, h = 0.62 * r * c.off[i * 4 + 3], p = c.pos, k = i * 12;
      p[k] = cx - (R.x + U.x) * h; p[k + 1] = cy - (R.y + U.y) * h; p[k + 2] = cz - (R.z + U.z) * h; p[k + 3] = cx + (R.x - U.x) * h; p[k + 4] = cy + (R.y - U.y) * h; p[k + 5] = cz + (R.z - U.z) * h;
      p[k + 6] = cx + (R.x + U.x) * h; p[k + 7] = cy + (R.y + U.y) * h; p[k + 8] = cz + (R.z + U.z) * h; p[k + 9] = cx - (R.x - U.x) * h; p[k + 10] = cy - (R.y - U.y) * h; p[k + 11] = cz - (R.z - U.z) * h; }
    c.g.attributes.position.needsUpdate = true; c.mesh.material.opacity = 0.5 * op; c.mesh.material.color.setHex(S.nvg ? 0x5aa868 : S.night ? 0x5a6068 : 0xb8bcc0);
  }
}
// ---------- under-door camera: a second small view rendered to a hand-held screen ----------
const dcam = { cam: new THREE.PerspectiveCamera(105, 4 / 3, 0.03, 40), rt: new THREE.WebGLRenderTarget(256, 192), door: -1, hand: null, n: 0 };
dcam.cam.layers.enable(5);   // (layer 5: people hidden from the headset view; nobody is any more, see q166)
// the Technician's tablet: the same little screen as the door cam, with the camera's name over it
dcam.lab = null; dcam.labText = '';
dcam.screen = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.15), new THREE.MeshBasicMaterial({ map: dcam.rt.texture, fog: false, toneMapped: false, depthTest: false })); dcam.screen.renderOrder = 992; dcam.screen.visible = false; dcam.screen.add(bezel(0.2, 0.15, 0.01, true)); scene.add(dcam.screen);
function doorCam(dt) {
  if (S.deskCam) { if ((S.deskCam.t -= dt) <= 0 || S.doorOpen[S.deskCam.id] || S.tool !== 'cam') S.deskCam = null; else { dcam.door = S.deskCam.id; dcam.hand = null; } }
  const i = dcam.door; dcam.door = -1;
  // the Technician's tablet: a security camera or the drone, over his free hand (bottom right of the screen on a desktop)
  const locked = S.tool === 'cams' && !camsOpen(), tl = i < 0 && myRole() === 'tech' && S.phase === 'active' && !S.me.down ? (locked ? (tech.view(S.tool, dcam.cam.position, v3) && 'NO ACCESS: FIND THE SECURITY LAPTOP') : tech.view(S.tool, dcam.cam.position, v3)) : null;
  if (dcam.lab && tl !== dcam.labText) { dcam.screen.remove(dcam.lab); dcam.lab.material.map.dispose(); dcam.lab.material.dispose(); dcam.lab = null; dcam.labText = ''; }
  if (tl) {
    if (!dcam.lab) { dcam.lab = label(tl, '#9fd8ff', 0, 48, 0.022); dcam.lab.position.set(0, 0.088, 0.001); dcam.screen.add(dcam.lab); dcam.labText = tl; }
    dcam.cam.lookAt(v3); const fh = S.mode === 'vr' ? (S.propHand != null ? hands[S.propHand] : hands[0].item ? hands[1] : hands[0]) : null; dcam.screen.visible = true;
    if (fh && fh.active) { dcam.screen.position.copy(fh.pos).y += 0.14; dcam.screen.lookAt(head.pos); } else { dcam.screen.position.copy(head.pos).addScaledVector(head.fwd, 0.55).addScaledVector(v1.set(1, 0, 0).applyQuaternion(head.quat), 0.24).addScaledVector(v1.set(0, 1, 0).applyQuaternion(head.quat), -0.12); dcam.screen.quaternion.copy(head.quat); }
    if (dcam.n++ % 2) return;
    // cameras locked: a dark screen under the label, cleared once
    if (locked) { if (!dcam.blank) { const rt = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setRenderTarget(dcam.rt); renderer.setClearColor(0x06090c, 1); renderer.clear(); renderer.setClearColor(cc, ca); renderer.setRenderTarget(rt); dcam.blank = true; } return; }
    dcam.blank = false;
    const xe = renderer.xr.enabled, rt = renderer.getRenderTarget(); renderer.xr.enabled = false; dcam.screen.visible = false; myBody.g.visible = false; tech.feed(true);
    renderer.setRenderTarget(dcam.rt); renderer.render(scene, dcam.cam); renderer.setRenderTarget(rt); renderer.xr.enabled = xe; dcam.screen.visible = true; myBody.g.visible = S.mode === 'vr'; tech.feed(false); return;
  }
  dcam.screen.visible = i >= 0; if (i < 0) return;
  const d = level.doors[i], side = d.horiz ? (Math.sign(d.cz - head.pos.z) || 1) : (Math.sign(d.cx - head.pos.x) || 1);   // look away from whoever is holding it
  dcam.cam.position.set(d.cx + (d.horiz ? 0 : side * 0.22), d.y + 0.1, d.cz + (d.horiz ? side * 0.22 : 0)); dcam.cam.lookAt(d.cx + (d.horiz ? 0 : side * 3), d.y + 0.9, d.cz + (d.horiz ? side * 3 : 0));
  if (dcam.hand) { dcam.screen.position.copy(dcam.hand.pos).y += 0.14; dcam.screen.lookAt(head.pos); } else { dcam.screen.position.copy(head.pos).addScaledVector(head.fwd, 0.55).addScaledVector(v1.set(1, 0, 0).applyQuaternion(head.quat), 0.24).addScaledVector(v1.set(0, 1, 0).applyQuaternion(head.quat), -0.12); dcam.screen.quaternion.copy(head.quat); }
  // refresh every other frame
  if (dcam.n++ % 2) return;
  dcam.blank = false;
  const xe = renderer.xr.enabled, rt = renderer.getRenderTarget(); renderer.xr.enabled = false; dcam.screen.visible = false; myBody.g.visible = false;
  renderer.setRenderTarget(dcam.rt); renderer.render(scene, dcam.cam); renderer.setRenderTarget(rt); renderer.xr.enabled = xe; dcam.screen.visible = true; myBody.g.visible = S.mode === 'vr';
}

// ---------- finger pose from what the hand holds and what the controller senses ----------
function handPose(h, o) {
  const I = h.in, P = h.pose || (h.pose = { i: 0, g: 0, t: 0 });
  if (gunIn(h)) { P.i = 0.3 + 0.5 * I.trig; P.g = 0.95; P.t = 0.85; }                                   // wrapped round the grip, index on the trigger
  else if (h.item) { P.i = 0.8; P.g = 0.88; P.t = 0.7; }                                               // magazine, grenade
  // the drawn shotgun (index on the trigger) or ram (whole fist) in this hand
  else if (shotgunIn(h)) { P.i = 0.3 + 0.5 * I.trig; P.g = 0.95; P.t = 0.85; }
  else if (sledgeIn(h)) { P.i = 0.9; P.g = 0.95; P.t = 0.8; }
  // on the foregrip
  else if (h.support || h.sledgeSup || h.pumpSup) { P.i = 0.75; P.g = 0.85; P.t = 0.5; }
  else if (h.rackG) { P.i = 0.9; P.g = 0.9; P.t = 0.8; }                                               // pinching the charging handle
  else if (S.tool !== 'hands' && h.tools[S.tool] && h.tools[S.tool].visible) { P.i = 0.55; P.g = 0.85; P.t = 0.6; }
  else { P.i = Math.max(I.trigT ? 0.22 : 0.05, I.trig * 0.95); P.g = 0.08 + I.grip * 0.87; P.t = I.thumb ? 0.55 : 0.1; }   // empty: point, fist, open
  return P;
}
// ---------- hostages who are still held (waiting to be freed) sob now and then: a man's or a woman's voice to match their model,
// one at a time, only within earshot, each on their own few-second rhythm. Dead, freed and shielded hostages are quiet ----------
const cryT = new Map(); let cryHold = 0;
function hostageCries(dt) {
  cryHold -= dt; if (!S.mode || S.phase !== 'active') return;
  for (const [id, a] of S.actors) {
    if (a.kind !== 'c' || a.st !== 'w') { cryT.delete(id); continue; }   // (heard through walls too: a hidden actor is only not drawn)
    let t = cryT.get(id); if (t === undefined) t = 2 + Math.random() * 10; t -= dt;
    if (t <= 0 && cryHold <= 0) { const p = a.g.position, d = Math.hypot(p.x - head.pos.x, p.z - head.pos.z);
      if (d < 16 && Math.abs(p.y - head.pos.y) < 4 && sfx.vo('vo_c_cry_' + (a.female ? 'f' : 'm'), v1.set(p.x, p.y + 1.0, p.z), 0.9)) { cryHold = 3.5; t = 9 + Math.random() * 10; } else t = 1.5; }
    cryT.set(id, t);
  }
}
// ---------- footsteps: suspects, hostages and teammates are heard walking (muffled through walls); your own steps are quieter ----------
const stepAcc = new Map(), stepPos = new THREE.Vector3(), myStep = { x: 0, z: 0, acc: 0, init: false };
function stepSound(key, x, y, z, moved, gainK, self) {
  let a = (stepAcc.get(key) || 0) + moved; const stride = 0.7;
  if (a > stride) { a -= stride; if (Math.hypot(x - head.pos.x, z - head.pos.z) < 26 || self) sfx.step(self ? null : stepPos.set(x, y + 0.05, z), level.floorAt(x, z, y), gainK); }
  stepAcc.set(key, Math.min(a, stride));
}
function footsteps() {
  for (const [id, a] of S.actors) { const st = a.st; if (!a.g.visible || !(st === 'g' || st === 'a' || st === 'c' || st === 'h') || a.moved < 0.003) continue; stepSound('n' + id, a.g.position.x, a.g.position.y, a.g.position.z, a.moved, Math.min(1.4, 0.5 + a.speed * 0.35)); }
  for (const [id, o] of S.officers) { const p = o.head.position, prev = o.lastStep || (o.lastStep = p.clone()), moved = Math.hypot(p.x - prev.x, p.z - prev.z); prev.copy(p); if (moved > 0.003 && moved < 1 && !o.down && !S.fly) stepSound('o' + id, p.x, p.y - 1.65, p.z, moved, 0.9); }
  if (!S.mode || S.me.down || S.fly) { myStep.init = false; return; } const moved = myStep.init ? Math.hypot(head.pos.x - myStep.x, head.pos.z - myStep.z) : 0; myStep.x = head.pos.x; myStep.z = head.pos.z; myStep.init = true;
  if (moved > 0.002 && moved < 1) stepSound('me', head.pos.x, S.feetY, head.pos.z, moved, S.crouch ? 0.12 : 0.28, true);
}
// sounds behind a wall, floor or closed door come through muffled
setOccluder((x, y, z) => { const dx = x - head.pos.x, dy = y - head.pos.y, dz = z - head.pos.z, d = Math.hypot(dx, dy, dz); return d > 0.5 && rayStatic(level, S.doorOpen, head.pos.x, head.pos.y, head.pos.z, dx / d, dy / d, dz / d, d, true) < d - 0.3; });
// ---------- walking out: a marked zone at the front gate, and a countdown while the squad stands in it ----------
const exitMat = new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.55, toneMapped: false }), exitTag = label('EXIT - LEAVE MISSION', '#7dffa0', 512, 64), exitMark = new THREE.Group(); scene.add(exitMark);
function buildExitMark() {   // a marked rectangle on the ground at the map's way out
  for (const c of [...exitMark.children]) { exitMark.remove(c); if (c.geometry) c.geometry.dispose(); }
  const E = M.exit, w = E.x1 - E.x0, d = E.z1 - E.z0;
  const cx = (E.x0 + E.x1) / 2, cz = (E.z0 + E.z1) / 2, gy = M.yAt && E.y == null ? (x, z) => M.yAt(0, cx + x, cz + z) : () => E.y || 0;
  // (q264: on a map whose ground isn't level, as the villa's street, each side in pieces that follow it: it stood in the air there)
  for (const [x, z, sx, sz] of [[0, -d / 2, w, 0.08], [0, d / 2, w, 0.08], [-w / 2, 0, 0.08, d], [w / 2, 0, 0.08, d]]) {
    const n = M.yAt && E.y == null ? 8 : 1;
    for (let i = 0; i < n; i++) { const px = sx > sz ? x - sx / 2 + (i + 0.5) * sx / n : x, pz = sz > sx ? z - sz / 2 + (i + 0.5) * sz / n : z;
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx > sz ? sx / n + 0.02 : sx, 0.01, sz > sx ? sz / n + 0.02 : sz), exitMat); b.position.set(px, gy(px, pz) + 0.035, pz); exitMark.add(b); }
  }
  exitTag.scale.set(1.6, 0.2, 1); exitTag.position.set(0, gy(0, 0) + 2.2, M.id === 'mansion' ? -d / 2 + 0.3 : 0); exitMark.add(exitTag); exitMark.position.set(cx, 0, cz);
}
function placeMapProps() { const LT = M.laptop; laptop.g.visible = !!LT && !M.training; if (laptop.g.visible) { laptop.g.position.set(LT.x, LT.y, LT.z); laptop.g.rotation.y = Math.atan2(-(LT.sx - LT.x), -(LT.sz - LT.z)); } breaker.g.visible = !!M.breaker; if (M.breaker) { breaker.g.position.set(M.breaker.x, M.breaker.y, M.breaker.z); breaker.g.rotation.y = breakerFacing(M.breaker); } buildExitMark(); }
// The panel's front is its +z: it turns to face away from the wall it hangs on (the nearest wall within 0.4 m at its height)
function breakerFacing(b) {
  let best = null; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let r = 0.05; r <= 0.4; r += 0.05) {
    const x = b.x + dx * r, z = b.z + dz * r; if (level.boxes.some(w => (w.kind === 'wall' || w.kind === 'lintel') && x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1 && b.y > w.y0 && b.y < w.y1)) { if (!best || r < best.r) best = { r, dx, dz }; break; } }
  return best ? Math.atan2(-best.dx, -best.dz) : 0;
}
const missions = () => MISSION_IDS.filter(TEST.shown);   // quest-store: maps marked test only show in test mode (js/store/tester.js)
function nextMission() { return M.training ? (missions().includes(S.nextMap) ? S.nextMap : missions()[0]) : M.id; }
function cycleMap() {
  if (M.training) {   // built-in missions, then the published ones from the map library
    const ids = [...missions(), ...S.customList.map(c => c.id).filter(id => !MISSION_IDS.includes(id))], next = ids[(ids.indexOf(S.nextMap) + 1) % ids.length]; sfx.click();
    S.nextMap = next; showLobbyPanel(); ensureCustom(next).then(ok => { if (ok && S.nextMap === next) { net.send({ t: 'choose', m: next }); showLobbyPanel(); } }); return; }
  const vis = MAP_IDS.filter(TEST.shown), id = vis[(vis.indexOf(M.id) + 1) % vis.length]; sfx.click(); net.send({ t: 'map', m: id }); if (!net.ws && !net.host) { loadMap(id); showLobbyPanel(); } }
placeMapProps(); applyLook(); ready = true;
let exitT = 0, exitShown = -1;
function exitPrompt(dt) {
  exitMark.visible = S.phase === 'active' && !M.training && !(S.pvp && S.me.team === 'tango');
  const E = M.exit, inZone = S.phase === 'active' && head.pos.x > E.x0 && head.pos.x < E.x1 && head.pos.z > E.z0 && head.pos.z < E.z1, n = S.extract || 0;
  if ((exitT -= dt) > 0 || !inZone) return; exitT = 1;
  const text = n > 0 ? 'LEAVING IN ' + n : S.everInside ? 'WAITING FOR SQUAD' : null; if (!text) return;
  sayAt(head.pos.x + head.fwd.x * 1.4, head.pos.y + 0.1, head.pos.z + head.fwd.z * 1.4, text, n > 0 ? '#7dffa0' : '#ffd060'); if (n > 0 && n !== exitShown) sfx.beep(null, 900); exitShown = n;
}

// ---------- frame loop ----------
let last = performance.now(), poseT = 0, lobbyT = 0;
const arr7 = (p, q) => [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3), +q.x.toFixed(4), +q.y.toFixed(4), +q.z.toFixed(4), +q.w.toFixed(4)];
const code = h => h.item === 'rifle' ? 1 : h.item === 'pistol' ? 2 : h.item === 'mag' ? 3 : 0;
// (q305) the role gear in your hand, for everyone else to see: [hand, piece, its position and turn against that hand's pose as sent]
// (so it rides on the hand they already draw); null when nothing is out
const eyeV = new THREE.Vector3(), storeyL = [];
// q312: what may be drawn together (doors, cameras, people and what they carry), looked over again every 2 s for newcomers; and the
// small things left out of the draw from afar
function packTick(now) {
  if (!world || !(packDue(performance.now() / 1000) || now)) return;
  packScan([...world.doors.flatMap(d => [d.g, d.g2]), tech.camGroup, ...[...S.actors.values()].map(a => a.g), ...[...S.officers.values()].map(o => o.g), ...scene.children.filter(o => o.userData.packT)]);
  for (const b of S.bombs) for (const c of b.g.children) if (c !== b.box && !(c.userData && c.userData.bombBody)) nearOnly(c, 9);
  for (const o of world.gfx.nearOnly ? world.gfx.nearOnly() : []) nearOnly(o.o, o.d);
}
// (another officer's group stays at the map's origin and his parts are placed by themselves, so his own spot is under his head; only
// his body and what he holds are left out, never his head group, which carries his name tag)
function storeyPeople() {
  storeyL.length = 0; for (const a of S.actors.values()) storeyL.push({ g: a.g, p: a.g.position, y: 0 });
  for (const o of S.officers.values()) if (o.body) for (const g of [o.body.g, ...o.items]) storeyL.push({ g, p: o.head.position, y: -1.95 });
  return storeyL;
}
const HELD = ['sledge', 'shield', 'shotgun', 'drone'], ppQ = new THREE.Quaternion(), ppV = new THREE.Vector3();
function propPose() {
  if (!isPerk(S.tool) || S.propHand == null || S.me.down) return null;
  const k = HELD.indexOf(S.tool), h = hands[S.propHand]; if (k < 0 || !h.active) return null;
  const m = h.tools[S.tool]; if (!m || !m.visible) return null;
  const at = handOnGun(h); ppQ.copy(at.quat).invert(); ppV.copy(m.position).sub(at.pos).applyQuaternion(ppQ); ppQ.multiply(m.quaternion);
  return [h.i, k, +ppV.x.toFixed(3), +ppV.y.toFixed(3), +ppV.z.toFixed(3), +ppQ.x.toFixed(4), +ppQ.y.toFixed(4), +ppQ.z.toFixed(4), +ppQ.w.toFixed(4)];
}
// (Until q167 people behind walls stopped being drawn to save frame time: it made suspects and hostages pop in and out, so
// everyone is always drawn now.)
// q315: is a board up and in view? (within about 60 degrees of where you look, a little more to let go of it again, and near)
const bdV = new THREE.Vector3();
function boardAhead() {
  for (const p of [panel, coach]) { if (!p.mesh.visible) continue; p.mesh.getWorldPosition(bdV).sub(head.pos); const d = bdV.length(); if (d > 7) continue; if (d < 0.4 || bdV.dot(head.fwd) / d > (perf.boardOn ? 0.4 : 0.55)) return true; }
  return false;
}
function frame(t) {
  const c0 = performance.now();
  if (renderer.xr.isPresenting) { VRT.calls = (VRT.calls || 0) + 1; if (c0 - VRT.beat > 5000) { VRT.beat = c0; vrlog(VRT.calls, 'headset frames asked for,', VRT.frames, 'drawn, ready', ready, 'mode', S.mode); } }
  perf.sharp = gfxMode() === 'quality'; perf.board(boardAhead()); perf.tick((t - last) / 1000, renderer.xr.isPresenting);
  { const want = !!S.mode && (!!M.training || !storeUI.started()) && S.music !== false; if (want !== S.musicOn) { S.musicOn = want; setMusic(want); } }   // quest-store: theme music on the main menu and in the training room (MUSIC toggle on the start menu)
  const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); last = t; S.now += dt;
  nvgFlip.tick(dt);
  if (ED.on) {   // building in the map editor: only the hands, the editor and the map
    readVR(); headWorld(); for (const h of hands) if (h.active) { (h.xr.src && h.xr.src.gripSpace ? h.xr.grip : h.xr.ray).getWorldPosition(h.pos); h.xr.ray.getWorldQuaternion(h.quat).multiply(tiltQ); }
    ED.tick(dt); setListener(head.pos, head.fwd, false); renderer.render(scene, camera); return;
  }
  if (S.spawnIn && --S.spawnIn === 0) { headWorld(); placeAtSpawn(); showLobbyPanel(); }
  carry(dt);
  GUN_LOD.eye.copy(head.pos); GUN_LOD.quality = gfxMode() === 'quality';   // others' guns: detailed up close in QUALITY only
  if (TUT && S.mode && !S.spawnIn && S.me.id) { TUT = false; tut.start('core'); }   // the tutorial starts once you stand in the facility
  if (S.mode === 'vr') { readVR(); headWorld(); if (S.watch) watchMove(dt); else { moveVR(dt); collide(); } for (const h of hands) if (h.active) { (h.xr.src && h.xr.src.gripSpace ? h.xr.grip : h.xr.ray).getWorldPosition(h.pos); h.xr.ray.getWorldQuaternion(h.quat).multiply(tiltQ); } if (!S.watch) { ropes.tick(dt, hands[0].in); ledgePull(); } }
  else if (S.mode === 'desktop') {
    if (S.watch) watchDesk(dt); else moveDesktop(dt); ropes.tick(dt); collide(); camera.updateMatrixWorld(true);
    const h = hands[1]; h.pos.copy(S.ads ? v1.set(0, -guns[h.item || 'rifle'].ud.sightY, -0.3) : v1.set(0.16, -0.17, -0.34)).applyMatrix4(camera.matrixWorld); h.quat.copy(head.quat);
  } else { const a = t * 0.00005, Y = M.YARD, cx = (Y.x0 + Y.x1) / 2, cz = (Y.z0 + Y.z1) / 2, k = M.id === 'mansion' ? 1 : 2.6; camera.position.set(cx + Math.sin(a) * 26 * k, 9 * k, cz + 14 + Math.cos(a) * 14 * k); camera.lookAt(cx, 2, cz - 7); headWorld(); }
  for (const h of hands) { if (h.active) { v1.copy(h.pos).sub(h.last).multiplyScalar(1 / dt); if (v1.lengthSq() < 900) h.vel.lerp(v1, 0.45); h.last.copy(h.pos); } }
  placeGuns(dt); placeSlung(); buttSwing(dt);
  for (const h of hands) h.pose = handPose(h, hands[1 - h.i]);
  if (S.watch) { for (const g of Object.values(guns)) g.mesh.visible = false; }
  myBody.g.visible = S.mode === 'vr' && !S.watch; if (S.mode === 'vr' && !S.watch) myBody.update(head.pos, S.bodyYaw, [handOnGun(hands[0]), handOnGun(hands[1])], S.feetY, head.quat, { down: !!S.me.down, stride: 0.5, nvg: S.nvg });   // your own legs step, smaller
  loadScreen(dt);
  if (S.mode === 'vr' && S.watch) watchHands(); else if (S.mode === 'vr' && !holding()) { handVR(hands[0], hands[1], dt); handVR(hands[1], hands[0], dt); }
  else if (S.mode === 'desktop' && !S.watch && !holding()) { const h = hands[1], G = gunIn(h); if (G && !S.reloading) fire(h, G, hands[0]); mouseLPrev = mouseL; }
  if (S.deskPick) { const P = S.deskPick, d = level.doors[P.id]; if (S.doorOpen[P.id] && (P.lock || P.trap) || !(P.lock ? !S.doorLocked[P.id] : P.trap ? !S.doorTrap[P.id] : P.disarm ? S.doorTrap[P.id] : S.doorLocked[P.id]) || Math.hypot(d.cx - head.pos.x, d.cz - head.pos.z) > 2.2) S.deskPick = null; else if ((P.t += dt) >= 4) { net.send({ t: P.lock ? 'lockdoor' : P.trap ? 'trapdoor' : P.disarm ? 'disarm' : P.snip ? 'snip' : 'pick', d: P.id }); S.deskPick = null; } else if (Math.floor(P.t * 3) !== Math.floor((P.t - dt) * 3)) sfx.click(); }
  laptop.glow.material.color.setHex(camsOpen() ? 0x30ff60 : 0xff3a2a);
  if (myRole() === 'tech' && !camsOpen() && S.phase === 'active' && nearLaptop(head.pos, 2.5) && S.now - (S.lapHintT || -9) > 6) { S.lapHintT = S.now; hint(M.laptop.x, M.laptop.y + 0.35, M.laptop.z, S.mode === 'vr' ? 'SECURITY LAPTOP: TOUCH IT AND PULL THE TRIGGER' : 'SECURITY LAPTOP: USE IT TO HACK THE CAMERAS'); }
  vestHints(); tech.tick(dt); doorCam(dt); smokeDraw(); panel.tickScan(S.now);
  if (SG.rl > 0 && (SG.rl -= dt) <= 0) { SG.rl = 0; SG.shells = 2; SG.spare--; sfx.rack('rifle'); }
  if (smokeFog > 0.01 || smokeFogCur > 0.01) { if (!lookFog.on) { lookFog.on = true; lookFog.c.copy(scene.fog.color); lookFog.d = scene.fog.density; if (scene.background && scene.background.isColor) lookFog.bg.copy(scene.background); }
    smokeFogCur += (smokeFog - smokeFogCur) * Math.min(1, dt * 4); scene.fog.color.copy(lookFog.c); scene.fog.density = lookFog.d; if (scene.background && scene.background.isColor) scene.background.copy(lookFog.bg); if (smokeFogCur > 0.01) { scene.fog.density += smokeFogCur * 0.6; scene.fog.color.lerp(smokeCol.setRGB(S.nvg ? 0.2 : 0.5, S.nvg ? 0.5 : 0.51, S.nvg ? 0.25 : 0.53), smokeFogCur * 0.8); scene.background.copy(scene.fog.color); } else lookFog.on = false; }
  // a door lever lights up when an empty hand can work it
  for (const d of world.doors) d.hot = false;
  if (S.mode === 'vr') for (const h of hands) if (h.active && !h.item) { const i = nearestDoor(h.pos, 0.95); if (i >= 0) world.doors[i].hot = true; }
  for (const d of world.doors) d.hm.emissive.setHex(d.hot ? 0x30c060 : 0);
  // panel cursor
  panel.cursor.visible = false; coach.cursor.visible = false;
  if (coach.mesh.visible && S.mode === 'vr') for (const h of hands) { if (!h.active) continue; const G = gunIn(h); if (G) { G.mesh.localToWorld(v1.copy(G.ud.muzzle)); v2.set(0, 0, -1).applyQuaternion(G.mesh.quaternion); } else { v1.copy(h.pos); v2.set(0, 0, -1).applyQuaternion(h.quat); } if (coach.probe(v1, v2, true) !== null) break; }
  if (panel.mesh.visible && S.mode) for (const h of hands) { if (!h.active) continue; const G = gunIn(h); if (G) { G.mesh.localToWorld(v1.copy(G.ud.muzzle)); v2.set(0, 0, -1).applyQuaternion(G.mesh.quaternion); } else { v1.copy(h.pos); v2.set(0, 0, -1).applyQuaternion(h.quat); } if (panel.probe(v1, v2, true) !== null) break; }
  if ((S.phase === 'lobby' || M.training && S.phase === 'active') && !S.menu && (lobbyT -= dt) < 0) { lobbyT = 0.5; showLobbyPanel(); }
  updateTargets(dt); tut.tick(dt); dragPins(dt); for (const o of S.officers.values()) o.tick(dt); tickShards(dt);
  for (const o of S.officers.values()) { const p = o.head.position; if (S.fly && M.fly.aboard(p.x, p.z, p.y)) o.g.position.copy(S.fly.off); else o.g.position.set(0, 0, 0); }   // others aboard the helicopter ride in with it
  if (world && world.lampTick) world.lampTick(head.pos, dt);
  if (world && world.gfx.tick) world.gfx.tick(dt, { S, head, officers: S.officers, level, M, renderer, scene });
  { const rt = S.mode && S.phase !== 'ended' ? (S.ropeHint || ropes.prompt() || liftHint()) : ''; if (rt !== S.ropeSaid && !rt) S.ropeSaid = ''; if (rt && (rt !== S.ropeSaid || (S.rope && S.now - (S.ropeHintT || 0) > 7))) { S.ropeSaid = rt; S.ropeHintT = S.now;   /* once as it comes up; repeated now and then only while you hang on the rope */ sayAt(head.pos.x + head.fwd.x * 1.1, head.pos.y - 0.25, head.pos.z + head.fwd.z * 1.1, rt, '#9fffb0'); } }
  if (!S.watch) spectate(dt);
  if (race) { S.raceT += dt; race.update(S.raceT, head.pos, level.inside(head.pos.x, head.pos.z, head.pos.y)); }
  // world animation
  NEAR.length = 0; NEAR.push(head.pos); for (const o of S.officers.values()) if (o.g && o.g.visible) NEAR.push(o.g.position);   // where the officers are, for the hostages (actors.js hostageAnim)
  for (const a of S.actors.values()) a.update(dt);
  // people's level of detail by distance from your eyes (a little slack either side, so nobody flickers between two): the full model
  // within 9 m, a quarter of its triangles to 22 m, a twelfth beyond.
  if ((S.lodT = (S.lodT || 0) - dt) <= 0) { S.lodT = 0.2;
    for (const a of S.actors.values()) { const sk = a.skin; if (!sk || !a.g) continue; const d = a.g.position.distanceTo(head.pos), cur = sk.lv || 0;
      const lv = d < (cur > 0 ? 8.2 : 9.8) ? 0 : d < (cur > 1 ? 21 : 23) ? 1 : 2; sk.setLod(lv); } }
  breaker.cur += ((S.night ? 1 : 0) - breaker.cur) * Math.min(1, dt * 14); breaker.lever.rotation.x = breaker.cur * 2.2; breaker.led.material.color.setHex(S.night ? 0x401010 : 0x30ff60);
  world.doors.forEach((d, i) => { d.cur += ((S.doorOpen[i] ? 1.65 : 0) - d.cur) * Math.min(1, dt * 7); const D = level.doors[i];
    // (a panel's cracks only while roles are on: for everyone else it is plain wall)
    if (D.panel) { d.g.visible = !S.doorOpen[i]; const on = !!myRole() || rolesOn(); for (const c of d.g.children) if (c.userData.crack) c.visible = on; return; }
    if (D.win) { d.g.visible = !S.doorOpen[i]; return; }   // a breach window or wall panel: there, or burst
    if (S.doorBroken[i]) { d.g.visible = false; return; }   // off its hinges (the Breacher's ram)
    // a garage door tips up under the ceiling, into the garage (-z of a door across x)
    if (D.roll) { d.g.visible = true; d.g.rotation.set(d.cur / 1.65 * 1.5, d.base, 0, 'YXZ'); return; }
    if (D.lift !== undefined) { d.g.visible = !(world.gfx.liftDoors && world.gfx.liftDoors()); d.g.rotation.y = d.base; d.g.position.x = D.x0 - (D.x1 - D.x0) * 0.95 * d.cur / 1.65; return; }   // the lift's door slides aside
    d.g.visible = true; d.g.rotation.y = d.base + d.swing * d.cur; if (d.g2) d.g2.rotation.y = d.base + Math.PI - d.swing * d.cur; if (d.lock) d.lock.visible = !!S.doorLocked[i] && !S.doorOpen[i]; });
  for (const l of tracers) if (l.visible && (l.userData.t -= dt) <= 0) l.visible = false;
  for (const m of puffs) if (m.visible) { m.userData.t -= dt; m.material.opacity = Math.max(0, m.userData.t / 0.3); m.scale.setScalar(1 + (0.3 - m.userData.t) * 4); if (m.userData.t <= 0) m.visible = false; }
  for (let i = says.length - 1; i >= 0; i--) { const s = says[i]; s.t -= dt; s.s.position.y += dt * 0.1; if (s.t <= 0) { scene.remove(s.s); s.s.material.map.dispose(); s.s.material.dispose(); says.splice(i, 1); } }
  const blink = S.phase === 'active' && Math.floor(S.now * (S.timer < 60 ? 6 : 2)) % 2 === 0; for (const b of S.bombs) if (!b.defused) b.led.visible = blink; else b.led.visible = true;
  hurtT = Math.max(0, hurtT - dt * 1.5); flashWhite = Math.max(0, flashWhite - dt * 0.4);
  S.fadeT = Math.max(0, S.fadeT - dt); const vm = veil.material; if (flashWhite > 0) { vm.color.set(0xffffff); vm.opacity = flashWhite; } else if (S.fadeT > 0) { vm.color.set(0x000000); vm.opacity = Math.min(1, S.fadeT / 0.8); } else if (S.me.down) { vm.color.set(0x200000); vm.opacity = 0.72; } else { vm.color.set(0xaa0000); vm.opacity = hurtT * 0.45 + (S.me.hp < 40 && S.mode ? 0.12 : 0); }
  veil.visible = vm.opacity > 0.01; downTag.visible = S.me.down && S.phase === 'active';
  // wrist display on the left forearm, floating 7 cm above it so the sleeve doesn't cut into it
  fuseTick(dt);
  // inside of the wrist: turn the palm up to read it. Its round button (top right corner; alone in its place once the display is
  // hidden) is tapped with the other hand's fingertip to hide or show it.
  const wOn = S.mode === 'vr' && hands[0].active && !S.watch;
  if (wOn) { const h = hands[0]; wrist.position.copy(v1.set(0.07, -0.01, 0.12).applyQuaternion(h.quat).add(h.pos)); wrist.quaternion.copy(h.quat).multiply(WRIST_Q); wrist.updateMatrixWorld(); }
  wrist.visible = wOn && !S.wristOff; wBtn.visible = wOn;
  if (wOn) { wBtn.position.copy(S.wristOff ? v1.set(0, 0, 0.004) : v1.set(0.072, 0.047, 0.004)).applyMatrix4(wrist.matrixWorld); wBtn.quaternion.copy(wrist.quaternion);
    const t = hands[1]; if (t.active && !t.item && performance.now() / 1000 - (S.wristT || -9) > 0.7 && v2.set(0, -0.02, -0.09).applyQuaternion(t.quat).add(t.pos).distanceTo(wBtn.position) < 0.035) {
      S.wristT = performance.now() / 1000; S.wristOff = !S.wristOff; wBtn.userData.draw(S.wristOff); try { localStorage.setItem('bl_wrist', S.wristOff ? 'off' : 'on'); } catch (e) { } sfx.click(); buzz(t, 0.5, 30); buzz(hands[0], 0.3, 30); } }
  if ((hudT -= dt) < 0) { hudT = 0.25; drawHud(); if (S.figT > 0) drawFig(); }
  S.figT = Math.max(0, S.figT - dt); fig.mesh.visible = S.figT > 0 && !!S.mode; fig.mesh.material.opacity = Math.min(1, S.figT);
  weather.update(dt, head.pos, () => sfx.thunder());
  setAmbience(S.wx === 'storm' ? 1 : S.wx === 'rain' ? 0.7 : 0, weather.state.inside);
  { const ins = level.inside(head.pos.x, head.pos.z, head.pos.y); setListener(head.pos, head.fwd, ins); setEnvInside(ins); }   // the reflections show pot lights indoors, the sky outside
  if (!S.watch) { footsteps(dt); exitPrompt(dt); }
  hostageCries(dt);
  if (S.mode && !S.watch && (poseT -= dt) < 0) { poseT = 1 / 20; net.send({ t: 'pose', dr: myRole() === 'tech' ? tech.pose() : null, sh: myRole() === 'medic' && S.tool === 'shield' ? 1 : 0, ts: Math.round(performance.now()), h: arr7(fo(head.pos), head.quat), l: hands[0].active ? (lh => arr7(fo(lh.pos), lh.quat))(handOnGun(hands[0])) : null, r: hands[1].active ? (rh => arr7(fo(rh.pos), rh.quat))(handOnGun(hands[1])) : null, g: [code(hands[0]), code(hands[1])], pp: propPose(), f: S.light && torch.intensity > 0 ? 1 : 0 }); }
  // q311: what a solid floor hides is left out of the draw (not on a frame that redraws the sun's shadows: they need everything)
  // q312: the world's matrices are worked out here, once, so that the grouped draws (drawpack.js) can follow their originals
  const watching = S.watch && S.mode !== 'vr', cull = !renderer.shadowMap.needsUpdate && !watching;
  const c1 = performance.now(); scene.updateMatrixWorld(); camera.getWorldPosition(eyeV); packTick();
  if (cull) storeysHide(eyeV, storeyPeople(), S.bombs.map(b => b.g)); packSync(cull ? eyeV : null);
  scene.matrixWorldAutoUpdate = false; renderer.render(scene, camera); scene.matrixWorldAutoUpdate = true; const c2 = performance.now(); packShow(); if (cull) storeysShow(); perf.cpuNote(c1 - c0, c2 - c1, renderer.info.render.calls);
  if (renderer.xr.isPresenting) { VRT.frames++; if (!VRT.first) { VRT.first = true; vrlog('first headset frame drawn, map', (M && M.id) || '?', renderer.info.render.calls, 'draws'); }
    if (c2 - c0 > 250) vrlog('slow frame', Math.round(c1 - c0) + 'ms update', Math.round(c2 - c1) + 'ms draw', renderer.info.render.calls, 'draws', renderer.info.programs ? renderer.info.programs.length + ' shaders' : '');
  }
}
renderer.setAnimationLoop(frame);

// ---------- lobby UI ----------
const nameIn = $('name'), roomIn = $('room');
nameIn.value = localStorage.getItem('bl_name') || ''; roomIn.value = [Q.get('room'), localStorage.getItem('bl_room')].map(c => (c || '').toUpperCase()).find(isRoomCode) || randomRoomCode();   // quest-store: 6-character codes
$('tilt').value = S.tilt; $('tiltv').textContent = S.tilt + '°'; $('tilt').oninput = e => { setTilt(+e.target.value); $('tiltv').textContent = S.tilt + '°'; };
let connecting = null;
function connect(solo) {
  if (connecting) return connecting;
  const name = (nameIn.value.trim() || 'Officer').slice(0, 14), typed = roomIn.value.toUpperCase().replace(/[^A-Z0-9]/g, ''), room = solo ? (typed || 'SOLO') : isRoomCode(typed) ? typed : (roomIn.value = randomRoomCode());
  localStorage.setItem('bl_name', name); localStorage.setItem('bl_room', room); S.room = room; history.replaceState(null, '', '?room=' + room);
  if (DRAFT) solo = true;
  return connecting = net.connect(room, name, solo).then(r => { S.net = r; if (r === 'solo' && !solo) status('Can\'t reach the server: playing offline with AI officers.'); if (DRAFT) setTimeout(() => net.send({ t: 'start', wx: 'clear', map: 'draft', tod: DRAFT.style && DRAFT.style.night ? 'night' : 'day' }), 300); status(r === 'online' ? 'Connected to room ' + room + '. Friends join with the same code.' : solo ? 'Solo practice.' : 'Server not reachable: running solo practice on this device.'); return r; });
}
function begin(mode) { S.mode = mode; $('ui').style.display = 'none'; $('hud').style.display = mode === 'desktop' ? 'block' : 'none'; camera.rotation.set(0, 0, 0); camera.position.set(0, 1.66, 0); S.spawnIn = mode === 'vr' ? 4 : 0; placeAtSpawn(); resetLoadout(); showLobbyPanel(); }
$('vr').onclick = async () => {
  initAudio(); const solo = $('solo').checked;
  // the headset cannot show the microphone prompt once inside VR: ask on the page first, then enter VR with a second tap
  if (!solo && voice.on && !voice.mic && !voice.asked && await voice.permission() !== 'granted') { voice.asked = true; status('Allow the microphone for squad voice chat...'); const ok = await voice.startMic(); status(ok ? 'Microphone ready. Press ENTER VR again.' : voice.err + ' Press ENTER VR again to play without talking.'); return; }
  if (!solo && voice.on) voice.startMic().then(() => voice.unlock());
  try {
    vrlog('ENTER VR pressed'); const sp = navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'high-fixed-foveation-level'] }); connect(solo);
    const session = await sp; vrlog('session granted'); perf.beforeSession(); await renderer.xr.setSession(session); vrlog('three.js has the session'); perf.onSession(session); begin('vr'); vrlog('game in VR mode'); storeUI.social.step('vr'); for (const n of [2, 5, 10, 20]) setTimeout(() => { if (renderer.xr.isPresenting) storeUI.social.step('min' + n); }, n * 6e4);
    session.addEventListener('end', () => { S.mode = null; $('ui').style.display = 'flex'; });
  } catch (e) { status('Could not start VR: ' + (e && e.message || e)); }
};
// the 2D page's tester box: the code is checked by the Worker, which hands back a token kept in this browser (store/tester.js)
{ const st = $('tstat'), names = () => MAP_IDS.filter(TEST.isTest).map(id => MAPS[id].name).join(', ');
  const show = () => { if (st) st.textContent = TEST.on() ? 'Test mode ON: ' + names() + '. Unlock before you start; then press P in the training room (or tap MAP) to pick one.' : TEST.ok ? 'Test mode is switched OFF on this browser.' : 'Not a tester on this browser.'; };
  TEST.ready.then(show);
  if ($('tgo')) $('tgo').onclick = () => { const c = $('tcode').value.trim(); if (!c) return; st.textContent = 'Checking...'; TEST.enter(c).then(j => { $('tcode').value = ''; if (j.token) { TEST.setOff(false); show(); } else st.textContent = j.error || 'That did not work'; }); }; }
$('desk').onclick = () => { initAudio(); if (!$('solo').checked && voice.on) voice.startMic().then(() => voice.unlock()); connect($('solo').checked); begin('desktop'); };
if (storeLaunch({ renderer, begin, resume: () => { S.mode = 'vr'; $('ui').style.display = 'none'; camera.position.set(0, 1.66, 0); camera.rotation.set(0, 0, 0); try { voice.unlock(); } catch (e) { } }, storeUI, voice, perf, initAudio, status, $ })) { /* store build: js/store/launch.js owns ENTER VR */ }
else if (navigator.xr && navigator.xr.isSessionSupported) navigator.xr.isSessionSupported('immersive-vr').then(ok => { $('vr').disabled = !ok; if (!ok) $('vrnote').textContent = 'No VR headset detected on this device. Open this page in the Quest browser.'; }).catch(() => { $('vr').disabled = true; });
else { $('vr').disabled = true; $('vrnote').textContent = 'This browser has no WebXR. Open this page in the Quest browser.'; }
// ---------- phone / tablet controls: left thumb moves, right thumb looks, buttons do the rest ----------
function initTouch() {
  // iOS zooms the page on a double tap unless the touch itself is cancelled; pointer handlers alone do not stop it.
  for (const ev of ['touchstart', 'touchend', 'touchmove']) document.addEventListener(ev, e => { if (S.touch) e.preventDefault(); }, { passive: false });
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  S.touch = true; $('touch').style.display = 'block'; document.body.classList.add('touching');
  const bind = (id, down, up) => { const el = $(id); el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); initAudio(); el.classList.add('on'); down(); }); const end = () => { el.classList.remove('on'); if (up) up(); }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('pointerleave', end); };
  bind('bFire', () => { mouseL = true; }, () => { mouseL = false; }); bind('bAim', () => { S.ads = !S.ads; }); bind('bReload', () => deskKey('KeyR')); bind('bUse', () => deskKey('KeyE')); bind('bShout', () => deskKey('KeyF')); bind('bKick', () => deskKey('KeyQ'));
  bind('bMic', () => toggleMic()); bind('bOrd', () => { if (OW.open) closeOW(false); else openOW(); }); bind('bSwap', () => deskKey(hands[1].item === 'rifle' ? 'Digit2' : 'Digit1')); bind('bTool', () => deskKey({ hands: 'Digit4', pick: 'Digit5', cutters: myRole() === 'tech' ? 'Digit8' : 'Digit3', cam: 'Digit3' }[S.tool])); bind('bFlash', () => deskKey('Digit6')); bind('bSmoke', () => deskKey('Digit7')); bind('bMed', () => deskKey('KeyH')); bind('bNvg', () => deskKey('KeyN')); bind('bLight', () => deskKey('KeyT')); bind('bCrouch', () => deskKey('KeyC'));
  bind('bMenu', () => { S.tmenu = !S.tmenu; hudT = 0; }); bind('bDusk', () => { net.send({ t: 'restart', wx: S.wxPick, tod: S.todPick, map: nextMission() }); S.tmenu = false; }); bind('bMap', () => { cycleMap(); hudT = 0; }); bind('bEnd', () => { net.send({ t: 'end' }); S.tmenu = false; }); bind('bHome', () => goHome()); bind('bTutT', () => { tut.showMenu(); S.tmenu = false; }); if (DRAFT) $('bHome').textContent = 'EDITOR'; bind('bWx', () => { cycleWx(); hudT = 0; }); bind('bTod', () => { cycleTod(); hudT = 0; }); bind('bKh', () => { cycleKh(); hudT = 0; }); bind('bRole', () => { cycleRole(); hudT = 0; }); bind('bTeam', () => { pickTeam(); hudT = 0; });
  const stick = $('tstick'), knob = $('tknob'); let sid = null;
  const sMove = e => { const r = stick.getBoundingClientRect(), dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2), l = Math.max(1, Math.hypot(dx, dy)); S.tmove.x = dx / l; S.tmove.y = dy / l; knob.style.transform = `translate(${S.tmove.x * 34}px,${S.tmove.y * 34}px)`; };
  const sEnd = e => { if (e.pointerId !== sid) return; sid = null; S.tmove.x = S.tmove.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); initAudio(); sid = e.pointerId; try { stick.setPointerCapture(sid); } catch { } sMove(e); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === sid) sMove(e); }); stick.addEventListener('pointerup', sEnd); stick.addEventListener('pointercancel', sEnd);
  let lid = null, lx = 0, ly = 0; const cv = renderer.domElement;
  cv.addEventListener('pointerdown', e => { if (lid !== null) return; initAudio(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; S.yaw -= (e.clientX - lx) * 0.0055; S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch - (e.clientY - ly) * 0.0055)); lx = e.clientX; ly = e.clientY; });
  const lEnd = e => { if (e.pointerId === lid) lid = null; }; cv.addEventListener('pointerup', lEnd); cv.addEventListener('pointercancel', lEnd);
}
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
if (isTouch) $('tplay').style.display = 'block';
$('tplay').onclick = () => { initAudio(); if (!$('solo').checked && voice.on) voice.startMic().then(() => voice.unlock()); connect($('solo').checked); begin('desktop'); initTouch(); try { document.documentElement.requestFullscreen?.().catch(() => { }); screen.orientation?.lock?.('landscape').catch(() => { }); } catch { } };
let installEvt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('install').style.display = 'inline-block'; });
$('install').onclick = async () => { if (installEvt) { installEvt.prompt(); installEvt = null; $('install').style.display = 'none'; } };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
// Self-update: a home-screen app can sit in memory for days; when it comes back to the front, check for a newer build and reload (never mid-mission)
const BUILD = 'q327';   // quest-store builds: q1, q2... (main uses vNN)
DBG.build = BUILD;
function checkBuild() { fetch('version.txt', { cache: 'no-store' }).then(r => r.ok ? r.text() : BUILD).then(v => { v = v.trim(); if (v && v !== BUILD && S.phase !== 'active' && !renderer.xr.isPresenting) location.reload(); }).catch(() => { }); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkBuild(); });
setTimeout(checkBuild, 3000);
window.__bl = { BAKED, bakedToggle, bakedLook, mapExtras: () => extras, packSync, packShow, packStats, packTick, storeysHide, storeysShow, storeyStats, storeyPeople, propPose, handOnGun, slungGear, loading, loadScr, introOn, TEST, chainReport, rig, ragEvent, dragPins, downPt, fbAct, toggleMenu, buttSwing, buttPoint, grab, pinRing, wrist, wBtn, perkSlot, tech, SG, perf, storeUI, voice, drawBody, sfx, marks, headAt: () => [head.pos.x, head.pos.y, head.pos.z, head.fwd.x, head.fwd.y, head.fwd.z], onEvent: e => onEvent(e), panelAct: a => { const pr = panel.probe; panel.probe = () => a; try { return tryPanel(v1.set(0, 0, 0), v2.set(0, 0, -1)); } finally { panel.probe = pr; } }, onMsg: m => onMsg(m), cycleMap: () => cycleMap(), showLobbyPanel: () => showLobbyPanel(), toggleMenu, goHome, ropes, ED, openEditor, get wheel() { return wheel; }, rifleMesh: guns.rifle.mesh, coach, tut, OW, orderTag, orderMark, showFit, fitStep, tryPanel, HOLSTER_ROT, camera, myBody, loadMap, get level() { return level; }, get M() { return M; }, get world() { return world; }, dcam, zoneFor, breaker, weather, initTouch, useMed, S, hands, guns, net, rig, camera, head, panel, renderer, begin, connect, keys, deskKey, bodyPt, HOLSTER, myBody, toggleMenu, toggleNVG, wheel, THREE, setMouse: v => { mouseL = v; } };
if (Q.get('auto')) { connect(true); begin(Q.get('auto') === 'touch' ? 'desktop' : Q.get('auto')); if (Q.get('auto') === 'touch') initTouch(); }
