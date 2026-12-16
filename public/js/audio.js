import { unpackBlx } from './store/obf.js';   // bought voice packs and the theme ship as .blx so they aren't plain downloads
// Audio: recorded sound effects (public/sfx, see CREDITS.md) played through head-related (HRTF) 3D panning, muffled when a wall is in
// the way, with a short room reverb indoors. Rain, thunder, smoke hiss, ear ringing and the night-vision whine are still synthesised:
// no free recordings of those were found in a repository.
let ctx = null, noiseBuf = null, master = null, dry = null, send = null, occluder = null, inside = false;
const L = { x: 0, y: 0, z: 0 };
export function initAudio() {
  primeSpeech();
  if (ctx) { ctx.resume?.(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.18; comp.connect(ctx.destination);   // keeps close gunfire from clipping
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(comp); dry = master;
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // room reverb: a generated impulse response (dense early reflections, ~1.1 s decay) fed by a send whose level follows indoors / outdoors
  const n = Math.floor(ctx.sampleRate * 1.3), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; a[i] = (Math.random() * 2 - 1) * Math.exp(-t * 5.2) * (t < 0.012 ? t / 0.012 : 1); } }
  const conv = ctx.createConvolver(); conv.buffer = ir; const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5200;
  send = ctx.createGain(); send.gain.value = 0.1; send.connect(conv); conv.connect(tone); tone.connect(master);
  loadSamples();
  if (musicWant) setMusic(true);   // music was asked for before the first tap made audio possible
}
// quest-store: background music for the main menu and the training room (sfx/music_menu.mp3, the "You Can't Hide" theme supplied by Jordan).
// The track has its own ending, so it simply repeats from the top. setMusic(true) fades it in.
const MUSIC = { url: 'sfx/music_menu.blx', gain: 0.28 };   // .blx: obfuscated mp3 (tools/obf_audio.py), like the bought voice packs
let musicBuf = null, musicLoading = false, musicSrc = null, musicGain = null, musicWant = false;
// the theme is fetched as soon as the page loads (q224), so it is ready to play with the splash banner instead of arriving partway
// through the training room's loading
const musicBytes = fetch(MUSIC.url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('music ' + r.status))).catch(e => { console.warn('music not fetched', e); return null; });
// q292: the game's opening film carries the theme in its own sound, so the live theme goes quiet while it plays, then comes back up
let musicDuck = 1;
export function duckMusic(on) { musicDuck = on ? 0 : 1; if (ctx && musicGain) musicGain.gain.setTargetAtTime(MUSIC.gain * musicDuck, ctx.currentTime, 0.6); }
export function setMusic(on) {
  musicWant = !!on; if (!ctx) return;
  if (on && !musicBuf) { if (!musicLoading) { musicLoading = true; musicBytes.then(b => b || fetch(MUSIC.url).then(r => r.arrayBuffer())).then(b => ctx.decodeAudioData(unpackBlx(b.slice(0)))).then(buf => { musicBuf = buf; if (musicWant) setMusic(true); }).catch(e => console.warn('music not loaded', e)); } return; }
  if (on && !musicSrc) { musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(ctx.destination); musicSrc = ctx.createBufferSource(); musicSrc.buffer = musicBuf; musicSrc.loop = true; musicSrc.connect(musicGain); musicSrc.start(0); musicGain.gain.setTargetAtTime(MUSIC.gain * musicDuck, ctx.currentTime, 0.8); }
  else if (!on && musicSrc) { const s = musicSrc, g = musicGain; musicSrc = musicGain = null; g.gain.setTargetAtTime(0, ctx.currentTime, 0.4); setTimeout(() => { try { s.stop(); } catch (e) { } g.disconnect(); }, 2500); }
}
// A venue's own music (the club's DJ set): one looping track through a low-pass and a gain the map sets every frame from where you
// stand (full in the hall, a muffled thump through the walls, fainter outside). venueLevel() is the track's bass, 0..1, for lights.
let venue = null;
export function setVenueMusic(url, on) {
  if (!ctx) return;
  if (!on) { if (venue) { const v = venue; venue = null; v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => { try { v.s && v.s.stop(); } catch (e) { } v.g.disconnect(); }, 2000); } return; }
  if (venue && venue.url === url) return;
  if (venue) setVenueMusic(null, false);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000; f.Q.value = 0.8; const g = ctx.createGain(); g.gain.value = 0; const an = ctx.createAnalyser(); an.fftSize = 256;
  f.connect(g); g.connect(master); const v = venue = { url, f, g, an, s: null, bins: new Uint8Array(an.frequencyBinCount) };
  fetch(url).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(url.endsWith('.blx') ? unpackBlx(b) : b)).then(buf => {
    if (venue !== v) return; const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(f); src.connect(an); src.start(0); v.s = src;
  }).catch(e => console.warn('venue music not loaded', e));
}
export function setVenueMix(gain, cutoff) { if (!venue || !ctx) return; const t = ctx.currentTime; venue.g.gain.setTargetAtTime(gain, t, 0.25); venue.f.frequency.setTargetAtTime(cutoff, t, 0.25); }
export function venueLevel() { if (!venue || !venue.s) return 0; venue.an.getByteFrequencyData(venue.bins); let e = 0; for (let i = 1; i < 6; i++) e += venue.bins[i]; return e / (5 * 255); }
// occluded(x, y, z) -> true when a solid surface lies between the listener and that point
export function setOccluder(fn) { occluder = fn; }
export function setListener(p, f, isInside) {
  L.x = p.x; L.y = p.y; L.z = p.z; if (!ctx) return; const l = ctx.listener;
  if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
  else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  if (isInside !== inside) { inside = isInside; send.gain.setTargetAtTime(inside ? 0.32 : 0.07, ctx.currentTime, 0.3); }
}
// Route a sound: pos null = in your own head (your gun, your hands); otherwise placed in 3D, muffled through walls, with reverb.
function out(pos, wet = 1) {
  if (!pos) { const g = ctx.createGain(); g.connect(dry); if (wet > 0) { const s = ctx.createGain(); s.gain.value = 0.5 * wet; g.connect(s); s.connect(send); } return g; }
  const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.6; p.rolloffFactor = 1.1; p.maxDistance = 80;
  if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
  p.connect(dry); let head = p;
  if (occluder && occluder(pos.x, pos.y, pos.z)) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 650; const g = ctx.createGain(); g.gain.value = 0.55; f.connect(g); g.connect(p); head = f; }
  if (wet > 0) { const s = ctx.createGain(); s.gain.value = wet; p.connect(s); s.connect(send); }
  return head;
}
function burst(pos, dur, freq, gain, type = 'lowpass', q = 0.7) {
  if (!ctx) return; const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.6 + Math.random() * 0.8;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(out(pos)); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function tone(pos, f0, f1, dur, gain, type = 'sine') {
  if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(out(pos, 0)); o.start(t); o.stop(t + dur + 0.02);
}
// the helicopter: low rotor thump (noise through a low-pass, beaten at the blade rate) and a turbine whine, placed at pos. Call it every
// frame while it should be heard; it fades out by itself a moment after the calls stop.
let rotor = null;
export function setRotor(pos, k = 1) {
  if (!ctx || !pos) return; const t = ctx.currentTime;
  if (!rotor) {
    const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 7; p.rolloffFactor = 0.9; p.maxDistance = 600; p.connect(dry);
    const g = ctx.createGain(); g.gain.value = 0; g.connect(p);
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 1.2;
    const beat = ctx.createGain(); beat.gain.value = 0.5; const lfo = ctx.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 4.3; const depth = ctx.createGain(); depth.gain.value = 0.5; lfo.connect(depth); depth.connect(beat.gain);
    s.connect(f); f.connect(beat); beat.connect(g); const w = ctx.createOscillator(); w.type = 'sawtooth'; w.frequency.value = 410; const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 820; wf.Q.value = 6; const wg = ctx.createGain(); wg.gain.value = 0.05;
    w.connect(wf); wf.connect(wg); wg.connect(g); s.start(); lfo.start(); w.start(); rotor = { p, g };
  }
  const P = rotor.p; if (P.positionX) { P.positionX.value = pos.x; P.positionY.value = pos.y; P.positionZ.value = pos.z; } else P.setPosition(pos.x, pos.y, pos.z);
  const G = rotor.g.gain; G.cancelScheduledValues(t); G.setTargetAtTime(1.4 * k, t, 0.15); G.setTargetAtTime(0, t + 0.4, 0.3);
}
// ---- recorded sounds: sfx/manifest.json maps a name to one file or a list of variants ----
const samples = {};
async function loadSamples() {
  try {
    const man = await (await fetch('sfx/manifest.json')).json();
    await Promise.all(Object.entries(man).map(async ([name, files]) => {
      const list = [];
      for (const f of Array.isArray(files) ? files : [files]) { try { list.push(await new Promise((res, rej) => fetch('sfx/' + f).then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(f.endsWith('.blx') ? unpackBlx(b) : b, res, rej)).catch(rej))); } catch { } }
      if (list.length) samples[name] = list;
    }));
  } catch { }
}
const lastVar = {};
function sample(name, pos, gain = 1, opt = {}) {
  const list = samples[name]; if (!list || !ctx) return false;
  let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastVar[name]) i = (i + 1) % list.length; lastVar[name] = i;   // never the same variant twice in a row
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = list[i]; s.playbackRate.value = (opt.rate || 1) * (0.97 + Math.random() * 0.06); g.gain.value = gain;
  s.connect(g); g.connect(out(pos, opt.wet ?? 1)); s.start(ctx.currentTime + (opt.delay || 0)); return true;
}
const dist = p => p ? Math.hypot(p.x - L.x, p.y - L.y, p.z - L.z) : 0;
// Continuous rain: one looping noise source; quieter and duller under a roof.
let amb = null;
export function setAmbience(rain, isInside) {
  if (!ctx) return;
  if (!amb) { const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; const g = ctx.createGain(); g.gain.value = 0; src.connect(f); f.connect(g); g.connect(master); src.start(); amb = { f, g }; }
  const t = ctx.currentTime; amb.g.gain.setTargetAtTime(rain * (isInside ? 0.1 : 0.34), t, 0.4); amb.f.frequency.setTargetAtTime(isInside ? 520 : 5200, t, 0.4);
}
// the AK shares the rifle's handling sounds
const P = k => k === 'pistol' ? 'pistol_' : '';
export const sfx = {
  // weapons: rifles from Snake's Authentic Gun Sounds (5.56 for SWAT, 7.62x39 AK for suspects and terrorist players: kind 'ak');
  // the pistol from the Free Firearm Sound Library (Walther PPQ)
  shot(pos, kind) {
    // the Assault's less-lethal shotgun: the AK recording, slowed and fuller
    if (kind === 'shotgun' && sample(dist(pos) > 16 && samples.ak_far ? 'ak_far' : 'ak', pos, pos ? 1.3 : 1.0, { wet: pos ? 1 : 0.8, rate: 0.72 })) return;
    // distant rifle fire: the open-air recording with its echo, duller
    const r = kind === 'ak' ? 'ak' : 'rifle', far = kind !== 'pistol' && dist(pos) > 16 && samples[r + '_far'];
    if (sample(far ? r + '_far' : kind === 'pistol' ? 'pistol' : r, pos, pos ? (far ? 1.4 : 1.15) : 0.85, { wet: pos ? 1 : 0.8 })) return;
    burst(pos, 0.2, 2400, 1.6); tone(pos, 160, 40, 0.14, 1.2);
  },
  shotSupp() { if (!sample('pistol', null, 0.26, { wet: 0.25, rate: 1.35 })) burst(null, 0.06, 1800, 0.5); burst(null, 0.05, 6000, 0.35, 'highpass'); },   // quest-store: the suppressed pistol
  dry(kind) { sample(P(kind) + 'click', null, 0.9, { wet: 0 }) || burst(null, 0.03, 4000, 0.4, 'highpass'); },
  magOut(kind) { sample(P(kind) + 'magout', null, 1, { wet: 0.2 }) || burst(null, 0.06, 1800, 0.5, 'bandpass', 3); },
  magIn(kind) { sample(P(kind) + 'magin', null, 1, { wet: 0.2 }) || burst(null, 0.05, 2400, 0.6, 'bandpass', 3); },
  rack(kind) { sample(P(kind) + 'rack', null, 1, { wet: 0.2 }) || burst(null, 0.07, 3000, 0.6, 'bandpass', 2); },
  bolt(kind) { sample(P(kind) + 'bolt', null, 1, { wet: 0.2 }) || burst(null, 0.06, 2200, 0.7, 'bandpass', 2); },
  lock() { sample('lock', null, 0.8, { wet: 0 }) || tone(null, 900, 500, 0.05, 0.3, 'square'); },
  selector() { sample('selector', null, 1, { wet: 0 }) || burst(null, 0.02, 5000, 0.3, 'highpass'); },
  pickTick() { sample('selector', null, 0.45, { wet: 0, rate: 1.3 + Math.random() * 0.5 }); },
  // doors, locks, cuffs, wires (Kenney RPG Audio and Impact Sounds)
  door(pos, open) { sample(open ? 'door_open' : 'door_close', pos, 1.1) || tone(pos, 140, 70, 0.25, 0.5, 'triangle'); },
  rattle(pos) { sample('locked', pos, 1.2) || burst(pos, 0.04, 1500, 0.5, 'bandpass', 4); },
  unlock(pos) { sample('unlock', pos, 1.2) || burst(pos, 0.03, 3500, 0.5, 'highpass'); },
  kick(pos, ok) { if (!sample('kick', pos, 1.6)) tone(pos, 90, 35, 0.25, 1.6); if (ok) sample('door_open', pos, 1.3, { rate: 1.6, delay: 0.05 }); },
  cuff(pos) { sample('cuff', pos, 1.2) || burst(pos, 0.03, 5000, 0.5, 'highpass'); },
  cut(pos, ok) { sample('snip', pos, 1.1); if (ok) sample('ok', pos, 0.5, { delay: 0.15 }); else sample('error', pos, 0.8, { delay: 0.1 }) || tone(pos, 220, 110, 0.5, 0.35, 'square'); },
  shatter(pos) { sample('impact_glass', pos, 2.2, { rate: 0.6 }); sample('impact_glass', pos, 1.6, { rate: 0.85, delay: 0.06 }) || burst(pos, 0.5, 4200, 1.2, 'highpass'); burst(pos, 0.9, 6000, 0.5, 'highpass'); },
  impact(pos, glass) { sample(glass ? 'impact_glass' : 'impact', pos, 0.9) || burst(pos, 0.05, 3500, 0.35, 'bandpass', 1.5); },
  chime(pos) { tone(pos, 1318, 1316, 0.5, 0.3); setTimeout(() => tone(pos, 1046, 1044, 0.7, 0.3), 220); },   // the lift's arrival bell
  clink(pos) { sample('clink', pos, 1.1) || burst(pos, 0.05, 4000, 0.3, 'bandpass', 2); },
  step(pos, mat, gain) { sample('step_' + mat, pos, gain, { wet: 0.5 }); },
  hurt() { sample('hurt', null, 1.1, { wet: 0 }); tone(null, 110, 50, 0.3, 0.5, 'sawtooth'); },
  power(pos, on) { sample('power', pos, 1.3) || burst(pos, 0.08, 1200, 0.9); if (on) tone(null, 50, 110, 0.5, 0.25, 'sawtooth'); else tone(null, 110, 28, 1.3, 0.35, 'sawtooth'); },
  // explosives (Kenney Sci-Fi Sounds explosions, layered)
  boom(pos) { if (!sample('boom', pos, 2.2)) { burst(pos, 2.5, 300, 2.5); } tone(pos, 70, 22, 1.6, 1.4); },
  bang(pos) { sample('flashbang', pos, 2.4) || burst(pos, 0.5, 6000, 3.2); burst(pos, 0.12, 7000, 2.2, 'highpass'); tone(pos, 160, 40, 0.25, 1.6); },
  // interface (Kenney Interface Sounds)
  click() { sample('ui', null, 0.7, { wet: 0 }) || burst(null, 0.02, 4000, 0.3, 'highpass'); },
  // the vault bomb's countdown alarm, from the bomb itself: a hard square chirp, higher in its last minute
  // Carries much further than other sounds (fading slowly with distance, and only lightly muffled through walls and floors), so it can
  // be heard from the hall, two floors and a corridor away.
  alarm(pos, urgent) {
    if (!ctx || !pos) return; const t = ctx.currentTime, f = urgent ? 2300 : 1750, o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 6; p.rolloffFactor = 0.6; p.maxDistance = 200;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
    p.connect(dry); let head = p;
    if (occluder && occluder(pos.x, pos.y, pos.z)) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const k = ctx.createGain(); k.gain.value = 0.75; lp.connect(k); k.connect(p); head = lp; }
    o.connect(g); g.connect(head); o.start(t); o.stop(t + 0.12);
  },
  beep(pos, f = 1200) { if (!sample(f <= 300 ? 'error' : 'ui', null, 0.8, { wet: 0 })) tone(pos, f, f, 0.08, 0.25, 'square'); },
  ok() { sample('ok', null, 0.8, { wet: 0 }) || tone(null, 660, 660, 0.12, 0.3, 'triangle'); },
  // still synthesised
  ring(k) { if (!ctx || k < 0.05) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 4100; g.gain.setValueAtTime(0.22 * Math.min(1, k * 1.5), t); g.gain.exponentialRampToValueAtTime(0.001, t + 1 + k * 4); o.connect(g); g.connect(master); o.start(t); o.stop(t + 1.2 + k * 4); },
  hiss(pos) { burst(pos, 3.5, 5000, 0.6, 'highpass'); },
  thunder() { burst(null, 3.2, 160, 2.2); tone(null, 70, 24, 2.6, 1.6); setTimeout(() => burst(null, 2.2, 110, 1.2), 500); },
  nvg(on) { tone(null, on ? 500 : 2600, on ? 2800 : 400, on ? 0.5 : 0.25, 0.12, 'sine'); burst(null, 0.03, 4000, 0.3, 'highpass'); },
  say(text, pitch = 1) { speak(text, pitch); },
  vo(name, pos, gain = 1.6) { return sample(name, pos, gain); },   // quest-store: recorded voice lines (sfx/vo_*.mp3); false when there is none
};

// A race-car engine, panned in 3D: the recorded F1 loop (sfx/engine_f1.mp3, built by tools/engine_loop.py) once it has loaded,
// two detuned saws through a low-pass before that. The caller moves it, sets its pitch (doppler included; 520 Hz = the recording's
// own pitch) and loudness every frame. Each voice starts at its own point in the loop so cars side by side don't sound as one.
// Returns null until the audio is running.
const ENGINE = { pad: 0.25, len: 16.0, hz: 520 };   // the loop's lead-in and length in the file (tools/engine_loop.py), its reference pitch
export const engineLoaded = () => !!samples.engine_f1;
export function engineVoice() {
  if (!ctx) return null;
  const f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createPanner(), buf = samples.engine_f1 && samples.engine_f1[0];
  f.type = 'lowpass'; f.Q.value = buf ? 0.7 : 2; g.gain.value = 0;
  p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.refDistance = 1; p.maxDistance = 1e4; p.rolloffFactor = 0;   // loudness is set by hand
  f.connect(g); g.connect(p); p.connect(dry);
  let src = null, o1 = null, o2 = null;
  if (buf) { src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = ENGINE.pad; src.loopEnd = ENGINE.pad + ENGINE.len; src.connect(f); src.start(0, ENGINE.pad + Math.random() * ENGINE.len); }
  else { o1 = ctx.createOscillator(); o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'square'; o1.connect(f); o2.connect(f); o1.start(); o2.start(); }
  return { real: !!buf,
    set(x, y, z, hz, gain, muffle) {
      const t = ctx.currentTime; if (p.positionX) { p.positionX.setTargetAtTime(x, t, 0.02); p.positionY.value = y; p.positionZ.setTargetAtTime(z, t, 0.02); } else p.setPosition(x, y, z);
      if (src) { src.playbackRate.setTargetAtTime(Math.min(2.5, Math.max(0.3, hz / ENGINE.hz)), t, 0.03); f.frequency.setTargetAtTime(muffle ? 900 : 12000, t, 0.1); g.gain.setTargetAtTime(gain * 1.6, t, 0.04); }
      else { o1.frequency.setTargetAtTime(hz, t, 0.03); o2.frequency.setTargetAtTime(hz * 0.502, t, 0.03); f.frequency.setTargetAtTime(muffle ? 700 : 2600, t, 0.1); g.gain.setTargetAtTime(gain, t, 0.04); }
    },
    stop() { try { (src || o1).stop(); if (o2) o2.stop(); g.disconnect(); p.disconnect(); } catch (e) { } },
  };
}

// A looping recording in 3D (the Technician's drone: sfx drone_loop): the caller moves it and sets its loudness every frame;
// further than 1 m it falls off with distance like the other sounds. Returns null until the audio and the sample are in.
export function loopVoice(name) {
  const buf = ctx && samples[name] && samples[name][0]; if (!buf) return null;
  const g = ctx.createGain(), p = ctx.createPanner(), src = ctx.createBufferSource();
  p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.5; p.rolloffFactor = 1.2; p.maxDistance = 60; g.gain.value = 0;
  src.buffer = buf; src.loop = true; src.connect(g); g.connect(p); p.connect(dry); src.start(0, Math.random() * buf.duration);
  return {
    set(x, y, z, gain, rate = 1) { const t = ctx.currentTime; if (p.positionX) { p.positionX.setTargetAtTime(x, t, 0.03); p.positionY.setTargetAtTime(y, t, 0.03); p.positionZ.setTargetAtTime(z, t, 0.03); } else p.setPosition(x, y, z); g.gain.setTargetAtTime(gain, t, 0.08); src.playbackRate.setTargetAtTime(rate, t, 0.1); },
    stop() { try { src.stop(); g.disconnect(); p.disconnect(); } catch (e) { } },
  };
}

// A fire in 3D (q274: the villa's fireplace): synthesised, no recording. A 6 s loop made once: a low roar (brown noise), a soft hiss
// that breathes, and crackles (bursts of a few sharp clicks, about nine a second, some loud pops). Its tail is crossfaded into its
// head so it loops without a seam. Moved and set like loopVoice. Null until the audio is in.
let fireBuf = null;
function makeFireBuf() {
  const sr = ctx.sampleRate, n = Math.floor(sr * 6), x = Math.floor(sr * 0.25), a = new Float32Array(n + x);
  let br = 0, lp = 0, env = 0.5, envT = 0.5;
  for (let i = 0; i < a.length; i++) {
    const w = Math.random() * 2 - 1; br = (br + 0.02 * w) / 1.02; lp += (w - lp) * 0.08;
    if (i % 2000 === 0) envT = 0.3 + Math.random() * 0.7; env += (envT - env) * 0.0004;
    a[i] = br * 2.2 + (w - lp) * 0.035 * env;
  }
  for (let t = 0; t < a.length / sr; t += -Math.log(1 - Math.random()) / 9) {
    const loud = Math.random() < 0.12 ? 0.9 : 0.15 + Math.random() * 0.35, clicks = 1 + Math.floor(Math.random() * 5);
    for (let c = 0; c < clicks; c++) {
      const i0 = Math.floor((t + Math.random() * 0.03) * sr), amp = loud * (0.4 + Math.random() * 0.6), dec = sr * (0.0006 + Math.random() * 0.0018);
      for (let k = 0; k < dec * 6 && i0 + k < a.length; k++) a[i0 + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / dec);
    }
  }
  const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = a[i] * 0.6;
  for (let i = 0; i < x; i++) { const k = i / x; d[i] = (a[i] * k + a[n + i] * (1 - k)) * 0.6; }
  return buf;
}
export function fireVoice() {
  if (!ctx) return null; if (!fireBuf) fireBuf = makeFireBuf();
  const g = ctx.createGain(), p = ctx.createPanner(), src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.2; p.rolloffFactor = 1.4; p.maxDistance = 40; g.gain.value = 0;
  f.type = 'lowpass'; f.frequency.value = 9000;
  src.buffer = fireBuf; src.loop = true; src.connect(f); f.connect(g); g.connect(p); p.connect(dry); src.start(0, Math.random() * 6);
  return {
    set(x, y, z, gain, muffle) { const t = ctx.currentTime; if (p.positionX) { p.positionX.setTargetAtTime(x, t, 0.03); p.positionY.setTargetAtTime(y, t, 0.03); p.positionZ.setTargetAtTime(z, t, 0.03); } else p.setPosition(x, y, z); g.gain.setTargetAtTime(gain, t, 0.15); f.frequency.setTargetAtTime(muffle ? 900 : 9000, t, 0.2); },
    stop() { try { src.stop(); g.disconnect(); p.disconnect(); } catch (e) { } },
  };
}

// A <video>'s sound in 3D (q275: the theatre screens' Pitside trailer): from where its screen hangs, fading with distance, and
// muffled (low-passed, quieter) when a wall or floor is between it and you, so it is heard from outside the room instead of cutting
// in. The element itself plays at full volume; this sets the level. Made once per element (the browser allows one source each).
export function mediaVoice(el) {
  if (!ctx || !el) return null;
  let src; try { src = ctx.createMediaElementSource(el); } catch (e) { return null; }
  const f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createPanner();
  f.type = 'lowpass'; f.frequency.value = 12000; g.gain.value = 0;
  p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.5; p.rolloffFactor = 1.0; p.maxDistance = 60;
  src.connect(f); f.connect(g); g.connect(p); p.connect(dry);
  return {
    set(x, y, z, gain) {
      const t = ctx.currentTime, hid = !!(occluder && occluder(x, y, z));
      if (p.positionX) { p.positionX.setTargetAtTime(x, t, 0.1); p.positionY.setTargetAtTime(y, t, 0.1); p.positionZ.setTargetAtTime(z, t, 0.1); } else p.setPosition(x, y, z);
      g.gain.setTargetAtTime(gain * (hid ? 0.45 : 1), t, 0.35); f.frequency.setTargetAtTime(hid ? 700 : 12000, t, 0.3);
    },
    stop() { try { src.disconnect(); g.disconnect(); p.disconnect(); } catch (e) { } },
  };
}

// ---- spoken lines (suspects, hostages, your own shout) through the browser's text-to-speech ----
// Chrome-based browsers (the Quest's included) can leave the speech queue paused or stuck after the page enters VR, loses
// focus or plays a long line, and then every later line waits silently behind it. So: unlock it on the first tap, resume a
// paused queue, clear one that has been stuck, keep the queue short, and use a fixed English voice once the list is known.
const TTS = typeof window !== 'undefined' && window.speechSynthesis ? window.speechSynthesis : null;
let ttsVoice = null, ttsLast = 0, ttsPrimed = false;
export const voiceState = { ok: !!TTS, voices: 0, error: TTS ? '' : 'no speech in this browser' };
function pickVoice() {
  if (!TTS) return; const v = TTS.getVoices(); voiceState.voices = v.length;
  ttsVoice = v.find(x => /^en(-|_)(US|GB)/i.test(x.lang) && x.localService) || v.find(x => /^en/i.test(x.lang)) || v[0] || null;
}
if (TTS) { pickVoice(); try { TTS.addEventListener('voiceschanged', pickVoice); } catch { TTS.onvoiceschanged = pickVoice; } }
export function primeSpeech() {   // call from a tap / click / entering VR: browsers only allow speech after the user has acted
  if (!TTS || ttsPrimed) return; ttsPrimed = true;
  try { TTS.cancel(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; TTS.speak(u); pickVoice(); } catch (e) { voiceState.error = String(e); }
}
function speak(text, pitch) {
  if (!TTS) return; const now = performance.now();
  try {
    if (TTS.paused) TTS.resume();
    if ((TTS.speaking || TTS.pending) && now - ttsLast > 4000) TTS.cancel();   // stuck: nothing has finished for 4 s
    if (TTS.pending) TTS.cancel();                                             // never let lines pile up behind each other
    if (!ttsVoice) pickVoice();
    const u = new SpeechSynthesisUtterance(text); u.rate = 1.2; u.pitch = pitch; u.volume = 1; if (ttsVoice) { u.voice = ttsVoice; u.lang = ttsVoice.lang; } else u.lang = 'en-US';
    u.onend = () => { ttsLast = performance.now(); }; u.onerror = e => { voiceState.error = 'speech: ' + (e.error || 'failed'); ttsLast = 0; };
    TTS.speak(u); ttsLast = now;
    if (voiceState.voices === 0) voiceState.error = voiceState.error || 'no voices installed for speech';
  } catch (e) { voiceState.error = 'speech: ' + e; }
}
