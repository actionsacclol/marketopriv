import * as THREE from 'three';

// The shared water (2026-12-12, the user: "water high quality waves sand seas"). One shader for seas, lakes,
// rivers and pools: real rolling waves (Gerstner: the surface moves round in circles, so crests are sharp and troughs
// wide), small ripples on top that catch the sun, the sky reflected more at a glancing look (Fresnel), clear shallow
// colour over a deep one, light through the crests, foam on the crests and a wash of foam where it meets the shore.
// The time is a uniform, so a frame renders the same twice. Nothing is loaded.

export type WaterKind = 'sea' | 'ocean' | 'lake' | 'river' | 'pool' | 'swamp';

interface WaterSpec {
  deep: string;
  shallow: string;
  /** Wave height (world units: a person is ~3.6 tall) and length. */
  amp: number;
  len: number;
  /** Ripple strength and foam on the crests. */
  ripple: number;
  foam: number;
  /** Flow direction and speed (rivers). */
  flow?: [number, number];
  clear: number;
}

export const WATER: Record<WaterKind, WaterSpec> = {
  sea: { deep: '#0B4C78', shallow: '#2FA6B8', amp: 0.16, len: 9, ripple: 0.55, foam: 0.55, clear: 0.55 },
  ocean: { deep: '#06304F', shallow: '#1C7FA0', amp: 0.42, len: 18, ripple: 0.6, foam: 0.8, clear: 0.35 },
  lake: { deep: '#123F52', shallow: '#3B8A86', amp: 0.035, len: 5, ripple: 0.4, foam: 0.05, clear: 0.45 },
  river: { deep: '#18465A', shallow: '#4A9A92', amp: 0.04, len: 3.5, ripple: 0.7, foam: 0.25, flow: [0, 1.1], clear: 0.5 },
  pool: { deep: '#0E78B8', shallow: '#4FD6E6', amp: 0.012, len: 2.2, ripple: 0.35, foam: 0, clear: 0.85 },
  swamp: { deep: '#1F2A16', shallow: '#4C5A2A', amp: 0.01, len: 4, ripple: 0.2, foam: 0, clear: 0.15 },
};

const VERT = /* glsl */ `
uniform float time; uniform float amp; uniform float len; uniform vec2 flow; uniform float shoreOn; uniform vec3 shore;
varying vec3 vWorld; varying vec3 vNormal; varying float vCrest;
#include <fog_pars_vertex>
// One Gerstner wave: direction, steepness, wavelength. Adds to the offset, the normal and the crest.
float lift = 0.0;
void wave(vec2 dir, float steep, float wl, vec2 p, inout vec3 off, inout vec3 tx, inout vec3 tz, inout float crest){
  float k = 6.28318 / wl;
  float c = sqrt(9.8 / k);
  vec2 d = normalize(dir);
  float f = k * (dot(d, p) - c * time * 0.55);
  float a = steep / k;
  lift += a;
  off += vec3(d.x * a * cos(f), a * sin(f), d.y * a * cos(f));
  tx += vec3(-d.x * d.x * steep * sin(f), d.x * steep * cos(f), -d.x * d.y * steep * sin(f));
  tz += vec3(-d.x * d.y * steep * sin(f), d.y * steep * cos(f), -d.y * d.y * steep * sin(f));
  crest += max(sin(f), 0.0) * steep;
}
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec2 p = wp.xz - flow * time;
  vec3 off = vec3(0.0); vec3 tx = vec3(1.0, 0.0, 0.0); vec3 tz = vec3(0.0, 0.0, 1.0); float crest = 0.0;
  float s = clamp(amp / max(len, 0.1) * 6.0, 0.0, 0.5);
  // Calm near the beach: the waves grow over the first ~20 units out.
  if (shoreOn > 0.5) s *= smoothstep(0.0, 20.0, dot(wp.xz, shore.xy) - shore.z) * 0.85 + 0.15;
  wave(vec2(1.0, 0.6), s, len, p, off, tx, tz, crest);
  wave(vec2(-0.7, 1.0), s * 0.7, len * 0.62, p, off, tx, tz, crest);
  wave(vec2(0.3, -1.0), s * 0.5, len * 0.41, p, off, tx, tz, crest);
  wave(vec2(-1.0, -0.2), s * 0.35, len * 0.27, p, off, tx, tz, crest);
  // The troughs never dip below the surface's own height (a floor laid just under the water stays hidden).
  off.y += lift;
  wp.xyz += off;
  vWorld = wp.xyz;
  vNormal = normalize(cross(tz, tx));
  vCrest = crest;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform vec3 deep; uniform vec3 shallow; uniform vec3 skyTop; uniform vec3 skyLow; uniform vec3 sunDir; uniform vec3 sunCol;
uniform float time; uniform float ripple; uniform float foam; uniform float clear; uniform float dim; uniform vec2 flow;
uniform float shoreOn; uniform vec3 shore;
varying vec3 vWorld; varying vec3 vNormal; varying float vCrest;
#include <fog_pars_fragment>
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
// Ripples: the slope of two noise layers drifting different ways.
vec2 slope(vec2 p){
  float e = 0.05;
  vec2 a = p * 1.3 + vec2(time * 0.21, time * 0.13) + flow * time;
  vec2 b = p * 2.9 - vec2(time * 0.17, -time * 0.23) + flow * time * 1.3;
  float h = fbm(a) + 0.5 * fbm(b);
  float hx = fbm(a + vec2(e, 0.0)) + 0.5 * fbm(b + vec2(e * 2.23, 0.0));
  float hz = fbm(a + vec2(0.0, e)) + 0.5 * fbm(b + vec2(0.0, e * 2.23));
  return vec2(hx - h, hz - h) / e;
}
void main(){
  vec3 V = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  // Ripples fade with distance (they would only flicker).
  float near = 1.0 - smoothstep(25.0, 140.0, dist);
  vec2 sl = slope(vWorld.xz) * ripple * 0.16 * (0.5 + 0.5 * near);
  vec3 N = normalize(vNormal + vec3(-sl.x, 0.0, -sl.y));
  vec3 L = normalize(sunDir);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 R = reflect(-V, N);
  vec3 sky = mix(skyLow, skyTop, smoothstep(0.0, 0.6, R.y));
  // Body colour: shallow and clear looking down, deep at a glance; light through the crests.
  float down = max(dot(N, V), 0.0);
  vec3 body = mix(deep, shallow, clear * pow(down, 1.5));
  body += shallow * 0.35 * clamp(vCrest * 3.0, 0.0, 1.0) * max(dot(V, -L) * 0.5 + 0.5, 0.0);
  body *= 0.55 + 0.45 * max(L.y, 0.0) + 0.25 * max(dot(N, L), 0.0);
  vec3 c = mix(body, sky, fres * 0.85);
  // The sun on the water: a hard glint and a broad sheen.
  vec3 H = normalize(L + V);
  // Glints mostly far off (the sun's path); close by they would only speckle.
  float sp = pow(max(dot(N, H), 0.0), 380.0) * (1.2 + 3.0 * smoothstep(15.0, 80.0, dist)) + pow(max(dot(N, H), 0.0), 40.0) * 0.15;
  c += sunCol * sp * dim;
  // Foam: on the crests, and in a moving wash along the shore.
  float fn = fbm(vWorld.xz * 0.9 + vec2(time * 0.08, -time * 0.05));
  float crestFoam = smoothstep(0.35, 0.75, vCrest * 2.2 + fn * 0.6 - 0.35) * foam;
  float wash = 0.0;
  if (shoreOn > 0.5) {
    float d = dot(vWorld.xz, shore.xy) - shore.z;
    float pulse = 0.5 + 0.5 * sin(time * 0.9 - d * 0.9);
    wash = smoothstep(2.6 * pulse + 0.4, 0.0, d) * smoothstep(0.3, 0.6, fbm(vWorld.xz * 1.6 + time * 0.2) + 0.25);
    wash += smoothstep(0.45, 0.0, abs(d - 1.6 * pulse - 0.6)) * 0.6 * smoothstep(0.35, 0.6, fn);
  }
  float fo = clamp(crestFoam + wash, 0.0, 1.0);
  c = mix(c, vec3(0.92, 0.96, 0.98) * (0.55 + 0.45 * max(L.y, 0.2)) * dim, fo);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export interface Water {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  /** Each frame: the time, and the sky's light (so the water reflects the sky it is under). */
  update(t: number, light: WaterLight): void;
}

export interface WaterLight {
  skyTop: THREE.ColorRepresentation;
  skyLow: THREE.ColorRepresentation;
  sunDir: THREE.Vector3Tuple | THREE.Vector3;
  sun: THREE.ColorRepresentation;
  /** 1 by day, lower at night (glints and foam darken). */
  dim?: number;
}

export interface WaterOpts {
  kind?: WaterKind;
  /** Width and depth of the surface (world units). */
  w: number;
  d: number;
  /** Mesh detail: vertices across the longer side (the waves need ~1 per half unit near the camera). */
  detail?: number;
  /** A shoreline for the foam wash: the water side is where dot(xz, dir) - at > 0 ... the foam is at 0. */
  shore?: { dir: [number, number]; at: number };
  /** Own colours. */
  deep?: string;
  shallow?: string;
}

// The frame every water surface draws with: a renderer sets it once a frame (setWaterFrame) and every surface in its
// scene picks it up as it is drawn, wherever it was built (a world, a set, a made place).
const frame: { t: number; light: WaterLight } = { t: 0, light: { skyTop: '#5FA9EE', skyLow: '#C9E6FF', sunDir: [-0.4, 0.6, -0.6], sun: '#FFF3DA' } };
export function setWaterFrame(t: number, light: WaterLight): void {
  frame.t = t;
  frame.light = light;
}

/** A water surface, flat in its own XZ plane (place it with position; do not rotate it about x). */
export function makeWater(o: WaterOpts): Water {
  const spec = WATER[o.kind ?? 'sea'];
  const seg = Math.min(400, o.detail ?? Math.round(Math.max(o.w, o.d) * 0.6));
  const geo = new THREE.PlaneGeometry(o.w, o.d, Math.max(2, Math.round((seg * o.w) / Math.max(o.w, o.d))), Math.max(2, Math.round((seg * o.d) / Math.max(o.w, o.d))));
  geo.rotateX(-Math.PI / 2);
  const col = (c: string): { value: THREE.Color } => ({ value: new THREE.Color(c) });
  const sh = o.shore;
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        time: { value: 0 },
        amp: { value: spec.amp },
        len: { value: spec.len },
        flow: { value: new THREE.Vector2(...(spec.flow ?? [0, 0])) },
        deep: col(o.deep ?? spec.deep),
        shallow: col(o.shallow ?? spec.shallow),
        skyTop: col('#5FA9EE'),
        skyLow: col('#C9E6FF'),
        sunDir: { value: new THREE.Vector3(-0.4, 0.6, -0.6) },
        sunCol: col('#FFF3DA'),
        ripple: { value: spec.ripple },
        foam: { value: spec.foam },
        clear: { value: spec.clear },
        dim: { value: 1 },
        shoreOn: { value: sh ? 1 : 0 },
        shore: { value: new THREE.Vector3(sh?.dir[0] ?? 0, sh?.dir[1] ?? 1, sh?.at ?? 0) },
      },
    ]),
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const u = material.uniforms;
  const update = (t: number, l: WaterLight): void => {
      u.time.value = t;
      (u.skyTop.value as THREE.Color).set(l.skyTop);
      (u.skyLow.value as THREE.Color).set(l.skyLow);
      (u.sunCol.value as THREE.Color).set(l.sun);
      const v = u.sunDir.value as THREE.Vector3;
      if (Array.isArray(l.sunDir)) v.set(...l.sunDir);
      else v.copy(l.sunDir);
      v.normalize();
      u.dim.value = l.dim ?? 1;
  };
  mesh.onBeforeRender = () => update(frame.t, frame.light);
  return { mesh, material, update };
}
