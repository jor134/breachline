// Video screens: the Pitside trailer (the holiday trailer, from the studio site's public/video/pitside-trailer-holiday.mp4, at 720p) (Brecciastudio's racing app) playing on the game's theatre screens and TVs (mansion,
// villa, cruise ship, the club's big screen, the Grand Prix garages and hospitality). One <video> for the whole map, made
// when a map adds its first screen and dropped when the map goes (screensStop, from the map's dispose).
// Sound: a screen made with { sound: radius } is heard from where it hangs: full in the room, fading out at `radius` metres
// and on other floors. Screens without it are silent (the club's music and the race already fill those rooms).
// The browser only plays a video with sound after the player has pressed something; until then it plays muted, and the
// sound comes on at the next frame after that (entering VR counts).
import * as THREE from '../../vendor/three.module.min.js';

const SRC = '/media/pitside_trailer.mp4';
let video = null, tex = null, mats = [], sounds = [], tried = 0;

function ensure() {
  if (video) return;
  video = document.createElement('video');
  video.src = SRC; video.loop = true; video.muted = true; video.playsInline = true; video.preload = 'auto';
  video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
  tex = new THREE.VideoTexture(video); tex.colorSpace = THREE.SRGBColorSpace;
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

// every frame from the map's tick: keeps the video going and sets its loudness from where the player's head is
export function screensTick(head) {
  if (!video) return;
  if (video.paused && performance.now() - tried > 1500) { tried = performance.now(); video.play().catch(() => { }); }
  let v = 0;
  if (head && head.pos) for (const s of sounds) {
    const dy = Math.abs(head.pos.y - (s.y - 0.6)); if (dy > 2.6) continue;
    const d = Math.hypot(head.pos.x - s.x, head.pos.z - s.z), k = 1 - Math.max(0, d - 2) / Math.max(1, s.r - 2);
    if (k > v) v = k;
  }
  v = Math.min(1, Math.max(0, v)) * 0.8;
  if (v > 0.001) {
    if (video.muted && navigator.userActivation && navigator.userActivation.hasBeenActive) video.muted = false;
    video.volume += (v - video.volume) * 0.2;
  } else if (!video.muted) video.volume *= 0.8;
}

// the map is going: stop and free the video
export function screensStop() {
  if (!video) return;
  try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { }
  if (tex) tex.dispose(); for (const m of mats) m.dispose();
  video = null; tex = null; mats = []; sounds = [];
}
