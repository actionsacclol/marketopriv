import * as THREE from 'three';

// Shared atmosphere (2026-12-12, the user said yes to "air in the scene"): what floats in the air of a shot, so a
// still frame feels alive: dust in the light, fireflies, falling leaves and petals, snow, rain, low mist, embers,
// ash, bubbles, blowing sand. One instanced shader: every particle's place is worked out from its seed and the
// time, in a box that follows the camera, so a frame renders the same twice and nothing is stored between frames.

export type AirKind = 'dust' | 'motes' | 'fireflies' | 'pollen' | 'leaves' | 'petals' | 'snow' | 'rain' | 'mist' | 'embers' | 'ash' | 'bubbles' | 'sand';

interface AirSpec {
  count: number;
  /** The box round the centre, in person heights: width, height, depth; and how high its middle sits. */
  box: [number, number, number];
  lift: number;
  /** Drift per second (person heights), sway (amplitude, speed). */
  vel: [number, number, number];
  sway: number;
  swaySpeed: number;
  /** Size (person heights) and how much it varies, 0..1. */
  size: number;
  sizeVar: number;
  color: string;
  color2: string;
  opacity: number;
  /** 0 round, 1 streak, 2 leaf, 3 puff, 4 bubble. */
  shape: number;
  /** Glowing (added light) or not. */
  glow: boolean;
  spin: number;
  /** Flicker of brightness (fireflies, embers). */
  flicker: number;
}

export const AIR: Record<AirKind, AirSpec> = {
  dust: { count: 260, box: [6, 3, 6], lift: 1, vel: [0.03, 0.01, 0.0], sway: 0.08, swaySpeed: 0.4, size: 0.012, sizeVar: 0.6, color: '#FFF1D6', color2: '#FFFFFF', opacity: 0.55, shape: 0, glow: true, spin: 0, flicker: 0.3 },
  motes: { count: 140, box: [5, 2.5, 5], lift: 0.9, vel: [0.02, 0.015, 0.0], sway: 0.1, swaySpeed: 0.3, size: 0.02, sizeVar: 0.5, color: '#FFE3A8', color2: '#FFFFFF', opacity: 0.8, shape: 0, glow: true, spin: 0, flicker: 0.6 },
  fireflies: { count: 70, box: [8, 2, 8], lift: 0.7, vel: [0.0, 0.0, 0.0], sway: 0.35, swaySpeed: 0.35, size: 0.035, sizeVar: 0.3, color: '#E8FF7A', color2: '#FFE066', opacity: 1, shape: 0, glow: true, spin: 0, flicker: 1 },
  pollen: { count: 160, box: [7, 2.5, 7], lift: 0.8, vel: [0.06, 0.01, 0.02], sway: 0.15, swaySpeed: 0.5, size: 0.015, sizeVar: 0.5, color: '#FFF6C8', color2: '#FFFFFF', opacity: 0.7, shape: 0, glow: true, spin: 0, flicker: 0.2 },
  leaves: { count: 90, box: [8, 4, 8], lift: 1.6, vel: [0.25, -0.35, 0.05], sway: 0.45, swaySpeed: 0.9, size: 0.07, sizeVar: 0.4, color: '#D9822B', color2: '#B8432A', opacity: 1, shape: 2, glow: false, spin: 2.5, flicker: 0 },
  petals: { count: 110, box: [8, 4, 8], lift: 1.6, vel: [0.3, -0.22, 0.05], sway: 0.5, swaySpeed: 0.8, size: 0.04, sizeVar: 0.4, color: '#FFC2D6', color2: '#FFFFFF', opacity: 1, shape: 2, glow: false, spin: 3, flicker: 0 },
  snow: { count: 900, box: [9, 5, 9], lift: 2, vel: [0.08, -0.5, 0.02], sway: 0.18, swaySpeed: 0.7, size: 0.022, sizeVar: 0.6, color: '#FFFFFF', color2: '#E6F0FF', opacity: 0.95, shape: 0, glow: false, spin: 0, flicker: 0 },
  rain: { count: 1200, box: [9, 5, 9], lift: 2, vel: [0.25, -5.5, 0.1], sway: 0, swaySpeed: 0, size: 0.008, sizeVar: 0.4, color: '#DCE8F5', color2: '#FFFFFF', opacity: 0.45, shape: 1, glow: false, spin: 0, flicker: 0 },
  mist: { count: 46, box: [14, 0.7, 14], lift: 0.25, vel: [0.08, 0.0, 0.02], sway: 0.2, swaySpeed: 0.1, size: 2.2, sizeVar: 0.5, color: '#FFFFFF', color2: '#E8EEF4', opacity: 0.22, shape: 3, glow: false, spin: 0.05, flicker: 0 },
  embers: { count: 120, box: [3, 4, 3], lift: 1.8, vel: [0.05, 0.6, 0.0], sway: 0.25, swaySpeed: 1.6, size: 0.02, sizeVar: 0.5, color: '#FFB347', color2: '#FF5A1F', opacity: 1, shape: 0, glow: true, spin: 0, flicker: 1 },
  ash: { count: 260, box: [8, 4, 8], lift: 1.6, vel: [0.12, -0.12, 0.03], sway: 0.25, swaySpeed: 0.6, size: 0.02, sizeVar: 0.6, color: '#8A8580', color2: '#C9C4BE', opacity: 0.85, shape: 2, glow: false, spin: 2, flicker: 0 },
  bubbles: { count: 120, box: [6, 4, 6], lift: 1.6, vel: [0.0, 0.5, 0.0], sway: 0.12, swaySpeed: 1.4, size: 0.035, sizeVar: 0.7, color: '#DFFBFF', color2: '#FFFFFF', opacity: 0.7, shape: 4, glow: false, spin: 0, flicker: 0 },
  sand: { count: 700, box: [10, 2.5, 8], lift: 0.8, vel: [2.6, 0.05, 0.3], sway: 0.3, swaySpeed: 1.2, size: 0.012, sizeVar: 0.6, color: '#D9B77A', color2: '#F0D9A6', opacity: 0.7, shape: 1, glow: false, spin: 0, flicker: 0 },
};

const VERT = /* glsl */ `
attribute vec4 seed;
uniform float time; uniform vec3 center; uniform vec3 box; uniform vec3 vel; uniform float sway; uniform float swaySpeed;
uniform float size; uniform float sizeVar; uniform float shape; uniform float spin; uniform float flicker;
varying vec2 vUv; varying float vA; varying float vMix; varying float vRoll;
#include <fog_pars_vertex>
void main(){
  float ph = seed.w * 6.2831;
  vRoll = 0.0;
  vec3 drift = vel * time + sway * vec3(sin(time * swaySpeed + ph), 0.35 * sin(time * swaySpeed * 1.7 + ph * 2.0), cos(time * swaySpeed * 0.8 + ph));
  vec3 rel = fract(seed.xyz + drift / box) - 0.5;
  // Fade out near the box's faces, so a particle wrapping round never pops.
  vec3 e = 1.0 - smoothstep(0.36, 0.5, abs(rel));
  vA = e.x * e.y * e.z * (1.0 - flicker * 0.5 * (0.5 + 0.5 * sin(time * (3.0 + 5.0 * seed.y) + ph * 3.0)));
  vMix = seed.z;
  vec3 wp = center + rel * box;
  float s = size * (1.0 + sizeVar * (seed.w - 0.5) * 2.0);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 q = position.xy;
  vec3 corner;
  if (shape > 0.5 && shape < 1.5) {
    // A streak along the way it moves, as long as it travels in about 1/30 s.
    vec3 dir = normalize(vel + vec3(1e-4));
    float len = max(s * 4.0, length(vel) * 0.045);
    vec3 side = normalize(cross(dir, normalize(cameraPosition - wp)));
    corner = side * q.x * s + dir * q.y * len;
  } else {
    float a = ph + time * spin * (seed.y - 0.5) * 2.0;
    vec2 r = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    // Tumbling: a leaf turns edge-on and back.
    if (shape > 1.5 && shape < 2.5) r.x *= 0.35 + 0.65 * abs(cos(time * spin * 0.7 + ph));
    vRoll = a;
    corner = (right * r.x + up * r.y) * s;
  }
  vUv = position.xy + 0.5;
  vec4 mvPosition = viewMatrix * vec4(wp + corner, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAG = /* glsl */ `
uniform vec3 color; uniform vec3 color2; uniform float opacity; uniform float shape; uniform float time;
varying vec2 vUv; varying float vA; varying float vMix; varying float vRoll;
#include <fog_pars_fragment>
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
void main(){
  vec2 p = vUv - 0.5;
  float a;
  vec3 c = mix(color, color2, vMix);
  if (shape < 0.5) a = pow(smoothstep(0.5, 0.0, length(p)), 1.6);
  else if (shape < 1.5) a = smoothstep(0.5, 0.0, abs(p.x)) * smoothstep(0.5, 0.2, abs(p.y));
  else if (shape < 2.5) {
    // A leaf: a pointed oval with a darker middle vein.
    float d = length(vec2(p.x * 1.7, p.y)) + abs(p.y) * 0.35;
    a = smoothstep(0.5, 0.44, d);
    c *= 1.0 - 0.25 * smoothstep(0.05, 0.0, abs(p.x)) * step(abs(p.y), 0.4);
  } else if (shape < 3.5) {
    float n = vnoise(p * 4.0 + vRoll * 3.0 + time * 0.05) * 0.6 + vnoise(p * 9.0 - vRoll) * 0.4;
    a = smoothstep(0.5, 0.05, length(p)) * smoothstep(0.25, 0.75, n);
  } else {
    // A bubble: a bright ring and a highlight.
    float r = length(p);
    a = smoothstep(0.5, 0.42, r) * (0.25 + 0.75 * smoothstep(0.3, 0.46, r));
    a += smoothstep(0.12, 0.0, length(p - vec2(-0.16, 0.16)));
  }
  a *= vA * opacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export interface Air {
  mesh: THREE.Mesh;
  kind: AirKind;
  /** Each frame: the time and where the camera is looking (the box sits there). */
  update(t: number, at: THREE.Vector3): void;
  /** Change how strong it is (0..1) and its colours (lit by the hour). */
  tune(o: { opacity?: number; color?: THREE.ColorRepresentation; color2?: THREE.ColorRepresentation }): void;
}

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Particles of one kind. scale = a person's height in this style's units. */
export function makeAir(kind: AirKind, o: { scale: number; count?: number; seed?: number }): Air {
  const sp = AIR[kind];
  const n = o.count ?? sp.count;
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  geo.setAttribute('uv', quad.getAttribute('uv'));
  const seeds = new Float32Array(n * 4);
  const s0 = (o.seed ?? 1) * 97.13;
  for (let i = 0; i < n * 4; i++) seeds[i] = hash(i * 1.618 + s0);
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = n;
  const k = o.scale;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: sp.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        time: { value: 0 },
        center: { value: new THREE.Vector3() },
        box: { value: new THREE.Vector3(sp.box[0] * k, sp.box[1] * k, sp.box[2] * k) },
        vel: { value: new THREE.Vector3(sp.vel[0] * k, sp.vel[1] * k, sp.vel[2] * k) },
        sway: { value: sp.sway * k },
        swaySpeed: { value: sp.swaySpeed },
        size: { value: sp.size * k },
        sizeVar: { value: sp.sizeVar },
        shape: { value: sp.shape },
        spin: { value: sp.spin },
        flicker: { value: sp.flicker },
        color: { value: new THREE.Color(sp.color) },
        color2: { value: new THREE.Color(sp.color2) },
        opacity: { value: sp.opacity },
      },
    ]),
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  const u = material.uniforms;
  return {
    mesh,
    kind,
    update(t, at) {
      u.time.value = t;
      (u.center.value as THREE.Vector3).set(at.x, at.y + sp.lift * k, at.z);
    },
    tune(x) {
      if (x.opacity !== undefined) u.opacity.value = sp.opacity * x.opacity;
      if (x.color !== undefined) (u.color.value as THREE.Color).set(x.color);
      if (x.color2 !== undefined) (u.color2.value as THREE.Color).set(x.color2);
    },
  };
}

/** What floats in the air for an hour, a weather and a kind of place (none for most shots: it is a seasoning). */
export function airFor(o: { light: string; place?: 'town' | 'nature' | 'forest' | 'desert' | 'sea' | 'room' | 'underwater' | 'cave' | 'ruin'; season?: 'autumn' | 'spring' }): AirKind[] {
  const out: AirKind[] = [];
  if (o.light === 'rain' || o.light === 'storm') out.push('rain');
  if (o.light === 'snow') out.push('snow');
  if (o.place === 'underwater') return ['bubbles', 'motes'];
  if (o.place === 'cave') return ['dust', 'mist'];
  if (o.place === 'desert' && o.light !== 'night') out.push('sand');
  if (o.place === 'ruin') out.push('ash');
  if (o.light === 'night' && (o.place === 'nature' || o.place === 'forest')) out.push('fireflies');
  if ((o.light === 'golden' || o.light === 'sunset' || o.light === 'interior') && o.place !== 'sea') out.push('motes');
  if ((o.light === 'day' || o.light === 'golden') && (o.place === 'nature' || o.place === 'forest')) out.push(o.season === 'spring' ? 'petals' : o.season === 'autumn' ? 'leaves' : 'pollen');
  if ((o.light === 'dawn' || o.light === 'overcast') && o.place !== 'room') out.push('mist');
  return out;
}
