// Baked light (q316). A map can come with a light volume: worked out ahead of time by tools/lightmap_bake.c, it holds, for every
// 15 cm of air (50 cm on the container terminal, which is thirty times the villa), how open that spot is (corners, under furniture, along walls) and how much daylight reaches it through the windows
// after bouncing round the rooms. Every lit surface looks its own spot up once per pixel, a little way out from its face, so walls,
// furniture, people and what you hold all sit in the same light and nothing needs its own shadow picture.
// A map without one is drawn as before. This must run before any material is made.
import * as THREE from '../vendor/three.module.min.js';

// one texture and three numbers shared by every material: three.js copies a material's uniforms when it first compiles it, so
// these hand out themselves as their own copy
const shared = o => { o.clone = () => o; return o; };
const TEX = shared(new THREE.Data3DTexture(new Uint8Array([255, 255]), 1, 1, 1));
const setup = (d, x, y, z) => {
  TEX.dispose(); TEX.image = { data: d, width: x, height: y, depth: z }; TEX.format = THREE.RGFormat; TEX.type = THREE.UnsignedByteType;
  TEX.minFilter = TEX.magFilter = THREE.LinearFilter; TEX.wrapS = TEX.wrapT = TEX.wrapR = THREE.ClampToEdgeWrapping; TEX.unpackAlignment = 1; TEX.generateMipmaps = false; TEX.needsUpdate = true;
};
setup(new Uint8Array([255, 255]), 1, 1, 1);
const MIN = shared(new THREE.Vector3()), SIZE = shared(new THREE.Vector3(1, 1, 1)), AMT = shared(new THREE.Vector3()), GAP = shared(new THREE.Vector2(1e6, 0));
export const BAKED = { on: false, off: false, tex: TEX };
try { BAKED.off = /[?&]nobake=1/.test(location.search); } catch (e) { }

{
  const C = THREE.ShaderChunk;
  C.lights_pars_begin = `uniform mediump sampler3D blVol; uniform vec3 blMin; uniform vec3 blSize; uniform vec3 blAmt; uniform vec2 blGap;\n` + C.lights_pars_begin;
  // (blN: some of a model's faces, the villa's ceilings, are wound to face away from the room: always look up the side you see)
  // (blE: it fades out over the last metre to the box's sides and top, not its bottom: the lowest floor lies near that)
  // blAmt: x corner shading, y how much daylight matters (day, dusk, night), z how far out from a face it looks (a little over one cell)
  // blGap: a tower's empty middle is left out of the volume (the casino, between its roof and the suites): above height x, y metres are skipped
  C.lights_fragment_end += `
if ( blAmt.x > 0.0 ) {
	vec3 blN = dot( geometryNormal, geometryViewDir ) < - 0.02 ? - geometryNormal : geometryNormal;
	vec3 blP = cameraPosition + ( vec4( geometryPosition + blN * blAmt.z, 0.0 ) * viewMatrix ).xyz - blMin;
	float blG = 1.0;
	if ( blP.y > blGap.x ) { blP.y -= blGap.y; blG = clamp( ( blP.y - blGap.x ) * 4.0, 0.0, 1.0 ); }
	else blG = clamp( blGap.x - blP.y, 0.0, 1.0 );
	vec3 blE = vec3( min( blP.x, blSize.x - blP.x ), blSize.y - blP.y, min( blP.z, blSize.z - blP.z ) );
	float blF = blG * clamp( min( blE.x, min( blE.y, blE.z ) ), 0.0, 1.0 );
	if ( blF > 0.0 ) {
		vec2 blL = texture( blVol, blP / blSize ).rg;
		float blA = smoothstep( 0.12, 0.72, blL.r );
		float blS = min( 1.0, blL.g * 1.25 );
		blA = mix( 1.0, 0.25 + 0.75 * blA, blAmt.x * blF );
		vec3 blD = mix( vec3( 1.0 ), mix( vec3( 0.8, 0.775, 0.74 ), vec3( 1.12 ), blS ), blAmt.y * blF );
		reflectedLight.indirectDiffuse *= blA * blD;
		reflectedLight.indirectSpecular *= blA;
		reflectedLight.directDiffuse *= mix( 1.0, blA, 0.75 );
	}
}
`;
  for (const k of ['lambert', 'phong', 'standard', 'physical', 'toon']) if (THREE.ShaderLib[k]) Object.assign(THREE.ShaderLib[k].uniforms, { blVol: { value: TEX }, blMin: { value: MIN }, blSize: { value: SIZE }, blAmt: { value: AMT }, blGap: { value: GAP } });
}

const DAYLIGHT = { day: 1, dusk: 0.75, night: 0.4 };
let tod = 'day', look = [false, false], gen = 0, mats = null, out = 0.16, strips = false;
// how strong it is now: the time of day, a power cut, the goggles
function apply() {
  const on = BAKED.on && !BAKED.off, [night, nvg] = look;
  AMT.set(on ? (nvg ? 0.8 : 1) : 0, on ? (night || nvg ? 0.3 : DAYLIGHT[tod] ?? 0.75) : 0, out);
  // the simple dark strips along walls and smudges under furniture stand down where the real thing is; with bigger cells
  // (`strips` in the map's `light`: the terminal, the Grand Prix) they stay, as the baked light is too soft to draw the line where a wall meets the floor
  if (mats) for (const k of ['ao', 'aoBlob']) if (mats[k]) mats[k].visible = !on || strips;
}
export function bakedLook(night, nvg) { look = [!!night, !!nvg]; apply(); }
export function bakedToggle() { BAKED.off = !BAKED.off; apply(); return !BAKED.off; }
// v: { url, min: [x, y, z], n: [x, y, z], cell, strips, gap: [height above min, metres left out] }, or nothing for a map without one
export async function bakedLoad(v, t, M) {
  const g = ++gen; BAKED.on = false; tod = t; mats = M; apply(); if (!v) return;
  const r = await fetch(v.url); if (!r.ok) throw new Error('light volume ' + r.status);
  const d = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (g !== gen) return; if (d.length !== v.n[0] * v.n[1] * v.n[2] * 2) throw new Error('light volume size ' + d.length);
  setup(d, ...v.n); MIN.fromArray(v.min); SIZE.fromArray(v.n).multiplyScalar(v.cell); out = v.cell * 1.067; strips = !!v.strips; GAP.fromArray(v.gap || [1e6, 0]); BAKED.on = true; apply();
}
