// Video screens: the studio's trailers in turn (q310: Danger Back's launch trailer, from the studio site's public/media/
// danger-back-launch-wide-v2.mp4, then Pitside's holiday trailer, public/video/pitside-trailer-holiday.mp4; both 640x360) playing on the game's theatre screens and TVs (mansion,
// villa, cruise ship, the club's big screen, the Grand Prix garages and hospitality). One <video> for the whole map, made
// when a map adds its first screen and dropped when the map goes (screensStop, from the map's dispose).
// Sound (q275): a screen made with { sound: radius } is heard from where it hangs, in 3D through the game's audio (audio.js
// mediaVoice): fading with distance, muffled through walls and floors, so it is heard from outside the room, out to twice `radius`.
// Screens without it are silent (the club's music and the race already fill those rooms).
// Cost (q275): the picture is copied to the GPU 15 times a second, at 640x360, and only while a screen is in view (the copy
// happens when it is drawn): at 720p every frame, looking at a theatre dropped the headset to 30 fps.
// The browser only plays a video with sound after the player has pressed something; until then it plays muted, and the
// sound comes on at the next frame after that (entering VR counts).
import * as THREE from '../../vendor/three.module.min.js';
import { mediaVoice } from '../audio.js';

const SRC = ['/media/danger_back_trailer.mp4', '/media/pitside_trailer.mp4'];   // played one after the other, round and round
let video = null, tex = null, mats = [], sounds = [], tried = 0, voice = null, lastUp = 0, lastSet = 0;

function ensure() {
  if (video) return;
  video = document.createElement('video');
  // (the same <video> moves on to the next file, so its sound and the screens' texture carry on; a file that won't load is passed over)
  const v = video; let at = 0;
  const next = () => { if (video !== v) return; at = (at + 1) % SRC.length; tried = performance.now(); v.src = SRC[at]; v.play().catch(() => { }); };
  v.addEventListener('ended', next); v.addEventListener('error', () => setTimeout(next, 3000));
  video.src = SRC[0]; video.muted = true; video.playsInline = true; video.preload = 'auto';
  video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
  // (a plain texture marked as a video one, so it is sized and copied like one, but only when screensTick says: a VideoTexture asks
  // for a copy on every video frame)
  tex = new THREE.Texture(video); tex.isVideoTexture = true; tex.update = () => { }; tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
}

// a lit screen of width w (16:9) centred at (x, y, z), its picture facing the direction ry (0 = +z, PI/2 = +x, PI = -z,
// -PI/2 = -x); a thin black bezel round it unless bezel is 0
export function addScreen(root, x, y, z, w, ry, { sound = 0, bezel = 0.04 } = {}) {
  ensure();
  const h = w * 9 / 16, g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }); mats.push(m);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); pic.position.z = 0.004; g.add(pic);
  if (bezel > 0) {
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 2 * bezel, h + 2 * bezel, 0.035), new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.45, metalness: 0.3 }));
    fr.position.z = -0.016; g.add(fr);
  }
  g.position.set(x, y, z); g.rotation.y = ry; root.add(g);
  if (sound > 0) sounds.push({ x, y, z, r: sound });
  return g;
}

// every frame from the map's tick: keeps the video going, copies a new picture 15 times a second, and places its sound at the
// nearest screen that has sound
export function screensTick(head) {
  if (!video) return;
  const now = performance.now();
  if (video.paused && now - tried > 1500) { tried = now; video.play().catch(() => { }); }
  if (video.readyState >= 2 && now - lastUp > 66) { lastUp = now; tex.needsUpdate = true; }
  if (!sounds.length || !head || !head.pos || now - lastSet < 200) return;
  lastSet = now;
  if (!voice && navigator.userActivation && navigator.userActivation.hasBeenActive) { voice = mediaVoice(video); if (voice) { video.muted = false; video.volume = 1; } }
  if (!voice) return;
  let best = null, bd = Infinity;
  for (const s of sounds) { const d = Math.hypot(head.pos.x - s.x, (head.pos.y - s.y) * 1.5, head.pos.z - s.z); if (d < bd) { bd = d; best = s; } }
  voice.set(best.x, best.y, best.z, bd < best.r * 2 ? 0.5 : 0);
}

// the map is going: stop and free the video
export function screensStop() {
  if (!video) return;
  if (voice) { voice.stop(); voice = null; }
  try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { }
  if (tex) tex.dispose(); for (const m of mats) m.dispose();
  video = null; tex = null; mats = []; sounds = [];
}
