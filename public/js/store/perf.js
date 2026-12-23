// Store build: keeps the frame rate up on every headset (VRC.Quest.Performance.1 wants at least 60 fps; we aim for 72).
//
// - Before VR starts: if this browser cannot scale the viewport per frame (Quest Browser 35+ can), the dynamic step below has
//   nothing to work with, so the render target starts a little smaller instead (Quest 2 more than Quest 3).
// - When VR starts: ask for 72 Hz (both headsets support it; Quest 3 could do 90, but 72 leaves headroom for the busy maps).
// - Every frame: watch for late frames. A second with several lowers the render resolution a step (dynamic viewport scaling: the
//   browser renders a smaller part of the same target and stretches it, no shader or texture changes, so the step itself costs
//   nothing); eight clean seconds raise it a step again. Foveated rendering is set to its maximum as the session starts.
//   q276: a frame counts as late past 1.1 frame times (15 ms at 72 Hz). It was 1.5 (21 ms), so a steady 50-60 fps (17-20 ms a
//   frame, every one late) never counted and the resolution never came down. A step up that turns bad again within 4 s doubles
//   the clean time the next step up needs (up to 32 s), so a scene on the edge settles instead of flipping every few seconds.
//   Steps: 100%, 90%, 80%, 72%, 66% of the headset's normal resolution.
// - q315: while a board (menu, briefing, mission options) is up in front of you, its small text needs every pixel: the whole eye
//   buffer is used and foveation is off (P.board), whatever step the scene is on. The scene's own step waits and comes back with
//   the board's closing. Should that cost too many frames (under 55 fps for 2 s), the board steps down: normal size, then 85%.
const BOARD = [null, 1, 0.85];   // null: the whole buffer
export const SCALES = [1, 0.9, 0.8, 0.72, 0.66];

export function makePerf(renderer) {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const P = { device: /Quest 2/.test(ua) ? 'quest2' : /Quest 3/.test(ua) ? 'quest3' : /Quest Pro/.test(ua) ? 'questpro' : 'other', level: 0, scale: 1, hz: 72,
    vs: typeof XRView !== 'undefined' && !!XRView.prototype && 'requestViewportScale' in XRView.prototype, drops: 0, frames: 0, winT: 0, clean: 0, cool: 0, upWait: 8, upT: -99, log: [] };

  P.boardOn = false; P.boardLv = 0; P.boardBad = 0;
  P.want = layer => P.boardOn ? (BOARD[P.boardLv] === null ? 1 : BOARD[P.boardLv] * P.base(layer)) : P.scale * P.base(layer);
  P.board = on => { on = !!on; if (on === P.boardOn) return; P.boardOn = on; P.boardBad = 0; P.tried = null; P.winT = P.drops = P.frames = P.clean = 0; P.cool = Math.max(P.cool, 2); try { renderer.xr.setFoveation(on ? 0 : P.fov ?? 1); } catch (e) { } };
  // dynamic viewport scaling: three.js asks the layer for each eye's viewport once a frame; ask for the scaled one first
  if (typeof XRWebGLLayer !== 'undefined' && XRWebGLLayer.prototype && !XRWebGLLayer.prototype.__blScaled) {
    const orig = XRWebGLLayer.prototype.getViewport;
    XRWebGLLayer.prototype.getViewport = function (view) { P.hooked = true; if (view && view.requestViewportScale) { try { view.requestViewportScale(P.want(null)); } catch (e) { } } return orig.call(this, view); };
    XRWebGLLayer.prototype.__blScaled = true;
  }
  // q311: the Quest draws through a WebXR layer (XRWebGLBinding), not the older XRWebGLLayer above, so until now the request never
  // reached it there and the resolution stayed at 100% however late the frames were. (q30 sent it this way too; q31 took it out
  // because the frames were late on the CPU side then and it gained nothing: the check in P.tick now covers that case.)
  // q312: full size here is the headset's usual 1680 x 1760 per eye. A newer system hands out 2016 x 2016 (OVR Metrics, Dec 23), 37%
  // more pixels to fill in every frame; the extra is left unused in PERFORMANCE mode. P.sharp (QUALITY mode) takes it all.
  P.base = layer => { if (P.sharp || !layer || !layer.textureWidth) return 1; let w = layer.textureWidth; const h = layer.textureHeight; if (!(layer.textureArrayLength > 1) && w > h * 1.5) w /= 2; P.full = [w, h]; return Math.min(1, Math.sqrt(1680 * 1760 / (w * h))); };
  if (typeof XRWebGLBinding !== 'undefined' && XRWebGLBinding.prototype && XRWebGLBinding.prototype.getViewSubImage && !XRWebGLBinding.prototype.__blScaled) {
    const orig = XRWebGLBinding.prototype.getViewSubImage;
    XRWebGLBinding.prototype.getViewSubImage = function (layer, view) { P.hooked = true; if (view && view.requestViewportScale) { try { view.requestViewportScale(P.want(layer)); } catch (e) { } } return orig.call(this, layer, view); };
    XRWebGLBinding.prototype.__blScaled = true;
  }

  P.beforeSession = () => { try { renderer.xr.setFramebufferScaleFactor(P.vs ? 1 : P.device === 'quest2' ? 0.8 : 0.88); } catch (e) { } };
  P.onSession = s => {
    // fixed foveated rendering: three.js only hands its foveation setting to a layer that already exists, and the layer is made
    // when the session starts, so it has to be set again now (OVR Metrics showed FOV 0 until this)
    try { renderer.xr.setFoveation(P.boardOn ? 0 : P.fov ?? 1); } catch (e) { }
    P.boardLv = 0; P.boardBad = 0; P.level = 0; P.scale = 1; P.winT = 0; P.drops = 0; P.frames = 0; P.clean = 0; P.cool = 5; P.upWait = 8; P.upT = -99; P.t = 0; P.tried = null; P.hold = 0; P.holdN = 6;   // the first seconds in VR are loading hitches, not a slow scene
    try { const rates = s.supportedFrameRates ? [...s.supportedFrameRates] : []; if (s.updateTargetFrameRate && rates.includes(72)) s.updateTargetFrameRate(72).catch(() => { }); } catch (e) { }
  };
  P.set = lv => { lv = Math.max(0, Math.min(SCALES.length - 1, lv)); if (lv === P.level) return; P.level = lv; P.scale = SCALES[lv]; P.log.push([Math.round(performance.now() / 1000), lv]); if (P.log.length > 20) P.log.shift(); console.info('[perf] resolution ' + Math.round(P.scale * 100) + '%'); };
  // dt: seconds since the last frame, unclamped. presenting: only judge frames drawn in the headset.
  P.tick = (dt, presenting) => {
    if (!presenting || !(dt > 0) || dt > 0.5) return;   // a long gap is a pause (menu, loading), not a slow frame
    const hz = renderer.xr.getSession && renderer.xr.getSession() && renderer.xr.getSession().frameRate || 72; P.hz = hz;
    P.frames++; if (dt > 1.1 / hz) P.drops++; P.winT += dt; P.t = (P.t || 0) + dt; if (P.cool > 0) P.cool -= dt;
    if (P.winT < 1) return;
    // Foveation watchdog: OVR Metrics showed FOV 0 in the installed game (PERFORMANCE mode) while the browser showed 3, so the
    // setting is not always reaching the layer the headset draws from. Once a second, check that layer itself and put it back.
    try { const s = renderer.xr.getSession(), rs = s && s.renderState, ly = rs && ((rs.layers && rs.layers[0]) || rs.baseLayer), want = renderer.xr.getFoveation() ?? 1;
      if (ly && 'fixedFoveation' in ly && Math.abs((ly.fixedFoveation ?? -1) - want) > 0.01) { const was = ly.fixedFoveation; ly.fixedFoveation = want; P.fovFix = (P.fovFix || 0) + 1; if (P.fovFix <= 3) console.info('[BL vr] foveation was ' + was + ' on the ' + (rs.layers ? 'projection layer' : 'base layer') + ', set to ' + want); }
      P.fovNow = ly && 'fixedFoveation' in ly ? ly.fixedFoveation : 'n/a'; P.fovLayer = rs && rs.layers ? 'proj' : 'base'; } catch (e) { }
    if (P.boardOn) { const f = P.frames / P.winT; P.boardBad = P.cool <= 0 && f < 55 ? P.boardBad + 1 : 0; if (P.boardBad >= 2 && P.boardLv < BOARD.length - 1) { P.boardLv++; P.boardBad = 0; P.cool = 2; } P.winT = 0; P.drops = 0; P.frames = 0; return; }
    const bad = P.drops >= Math.max(3, P.frames * 0.05), clean = P.drops === 0;
    // q312: each step down has to earn its keep. If the frame rate in the next window is no better, the GPU is not what holds it
    // back: that one step is given back and nothing lower is tried for a while (12 s, then up to 60). (q311 went straight back to
    // full size, measured against the wrong moment, and the frame rate fell with it: 67 to 35 on the villa's street.)
    const fps = P.frames / P.winT; if (P.hold > 0) P.hold -= P.winT;
    if (P.tried && P.cool <= 0) { const t = P.tried; P.tried = null; if (bad && fps < t * 1.03 && P.level > 0) { P.set(P.level - 1); P.holdN = Math.min(60, (P.holdN || 6) * 2); P.hold = P.holdN; P.cool = 1; P.clean = 0; P.gaveUp = (P.gaveUp || 0) + 1; P.winT = 0; P.drops = 0; P.frames = 0; return; } P.holdN = 6; }
    if (P.cool <= 0 && bad && !(P.hold > 0)) { if (P.level < SCALES.length - 1) { if (P.t - P.upT < 4) P.upWait = Math.min(32, P.upWait * 2); P.tried = fps; P.set(P.level + 1); P.cool = 2; } P.clean = 0; }
    else if (clean) { if (++P.clean >= P.upWait && P.cool <= 0 && P.level > 0) { P.set(P.level - 1); P.upT = P.t; P.clean = 0; P.cool = 2; } }
    else P.clean = 0;
    P.winT = 0; P.drops = 0; P.frames = 0;
  };
  // CPU side of each frame, averaged: game update, handing the scene to the GPU (draw calls), and the AI tick (solo host)
  P.cpu = { up: 0, draw: 0, calls: 0, sim: 0, peak: 0 };
  const ease = (a, b) => a + (b - a) * 0.05;
  P.cpuNote = (up, draw, calls) => { const c = P.cpu; c.up = ease(c.up, up); c.draw = ease(c.draw, draw); c.calls = ease(c.calls, calls); c.peak = Math.max(c.peak * 0.995, up + draw); };
  P.simNote = ms => { P.cpu.sim = ease(P.cpu.sim, ms); };
  P.report = () => { const c = P.cpu, f = v => v.toFixed(1); return (P.hooked ? 'res ' + Math.round(P.scale * 100) + '%' + (P.boardOn ? ' (board: full' + (P.boardLv ? ' -' + P.boardLv : '') + ')' : '') + '   ' : '') + (P.fovNow !== undefined ? 'fov ' + (typeof P.fovNow === 'number' ? P.fovNow.toFixed(2) : P.fovNow) + (P.fovFix ? ' (fixed ' + P.fovFix + 'x)' : '') + ' ' + (P.fovLayer || '') + '   ' : '') + 'cpu ' + f(c.up) + '+' + f(c.draw) + ' ms (' + Math.round(c.calls) + ' draws)   ai ' + f(c.sim) + ' ms'; };
  return P;
}
