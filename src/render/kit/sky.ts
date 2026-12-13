import * as THREE from 'three';
import { makeCumulus } from './cumulus';

// The shared sky (2026-12-12, the user: "universal good quality animations built in we can reuse ... the sky, night
// sky high quality and normal sky"). One shader for every 3D style: a graded dome, a sun with its glow, soft lit
// clouds that drift, and at night twinkling stars, the Milky Way and a moon with its halo. Every frame is a pure
// function of its uniforms and the time, so a frame renders the same twice. Nothing is loaded: no files, no tokens.

/** How a sky looks right now. Colours are CSS strings or THREE colours. */
export interface SkyLook {
  /** The dome's gradient: overhead, the middle, at the horizon. */
  top: THREE.ColorRepresentation;
  mid: THREE.ColorRepresentation;
  low: THREE.ColorRepresentation;
  /** Towards the sun (any length). Below the horizon is fine: then only its glow shows. */
  sunDir: THREE.Vector3Tuple;
  sun: THREE.ColorRepresentation;
  /** 0 = clear, 1 = covered. */
  cover: number;
  /** The lit and the shaded side of the clouds. */
  cloudLit: THREE.ColorRepresentation;
  cloudShade: THREE.ColorRepresentation;
  /** 0 = day, 1 = night (stars, Milky Way, moon). */
  night: number;
  /** The sun's disc, 0 = hidden (overcast, night). */
  disc?: number;
  /** Cloud drift speed, 1 = a calm breeze. */
  wind?: number;
}

/** Ready looks for the usual hours and weathers. A style can start from one and change what it needs. */
export const SKY_LOOKS: Record<'day' | 'sunset' | 'dawn' | 'night' | 'overcast' | 'rain' | 'snow' | 'storm', SkyLook> = {
  day: { top: '#2B6FD6', mid: '#6BB0EE', low: '#D2E9FB', sunDir: [-0.45, 0.62, -0.64], sun: '#FFF1D6', cover: 0.42, cloudLit: '#FFFFFF', cloudShade: '#AFC0D6', night: 0, disc: 1 },
  sunset: { top: '#27306F', mid: '#D9785A', low: '#FFC98E', sunDir: [-0.55, 0.06, -0.83], sun: '#FFB56B', cover: 0.38, cloudLit: '#FFB38A', cloudShade: '#6C4A6E', night: 0, disc: 1 },
  dawn: { top: '#33508F', mid: '#B69BB6', low: '#FFD9B4', sunDir: [0.6, 0.08, -0.8], sun: '#FFD2A6', cover: 0.3, cloudLit: '#FFD7C0', cloudShade: '#8A7E9E', night: 0, disc: 1 },
  night: { top: '#03081E', mid: '#0D1C4C', low: '#243F80', sunDir: [0.3, -0.4, -0.86], sun: '#9DB4FF', cover: 0.22, cloudLit: '#3C4E86', cloudShade: '#141C3C', night: 1, disc: 0 },
  overcast: { top: '#7F8C9E', mid: '#A9B4C2', low: '#D6DDE6', sunDir: [-0.4, 0.7, -0.6], sun: '#EEF2F8', cover: 0.85, cloudLit: '#E3E8EF', cloudShade: '#8B96A6', night: 0, disc: 0 },
  rain: { top: '#4C5765', mid: '#7D8999', low: '#AEB8C4', sunDir: [-0.4, 0.7, -0.6], sun: '#D8E2EE', cover: 0.95, cloudLit: '#9AA5B3', cloudShade: '#525C69', night: 0, disc: 0, wind: 2.2 },
  snow: { top: '#8A97A9', mid: '#B6C1CF', low: '#E0E6EE', sunDir: [-0.4, 0.7, -0.6], sun: '#EEF3FA', cover: 0.8, cloudLit: '#EEF2F7', cloudShade: '#A2ADBC', night: 0, disc: 0, wind: 0.6 },
  storm: { top: '#252B36', mid: '#434C5A', low: '#6E7785', sunDir: [-0.4, 0.7, -0.6], sun: '#C8D2E0', cover: 1, cloudLit: '#6A7482', cloudShade: '#1E232C', night: 0.15, disc: 0, wind: 3.2 },
};

const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 6; i++){ s += a * vnoise(p); p = m * p; a *= 0.5; } return s; }
`;

const VERT = /* glsl */ `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`;

const FRAG = /* glsl */ `
uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; uniform vec3 sunCol;
uniform vec3 cloudLit; uniform vec3 cloudShade; uniform float cover; uniform float night; uniform float disc;
uniform float time; uniform float wind; uniform vec3 moonDir; uniform float clouds; uniform float starsOn;
varying vec3 vDir;
${NOISE}
// The cloud field: billows (domain-warped noise), thicker where the noise is high.
float cloudField(vec2 uv){
  vec2 w = vec2(fbm(uv * 0.7 + 3.1), fbm(uv * 0.7 - 1.7));
  float n = fbm(uv + w * 0.9);
  return n;
}
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 c = y > 0.1 ? mix(mid, top, smoothstep(0.07, 0.5, y)) : mix(low, mid, smoothstep(-0.02, 0.1, y));
  vec3 sd3 = normalize(sunDir);
  float sd = max(dot(d, sd3), 0.0);
  float day = 1.0 - night;
  // The sun's glow: wide and warm low in the sky, a tight bright core.
  float lowSun = 1.0 - smoothstep(0.0, 0.5, sd3.y);
  c += sunCol * (pow(sd, 4.0) * (0.10 + 0.25 * lowSun) + pow(sd, 48.0) * 0.35) * day;
  // A warm band along the horizon on the sun's side.
  c += sunCol * lowSun * 0.18 * day * pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sd3.x, 0.0, sd3.z))), 0.0), 3.0) * (1.0 - smoothstep(0.0, 0.25, abs(y)));

  // Night: stars, twinkling, in cells over the dome; the Milky Way; the moon.
  if (night > 0.0 && y > -0.02 && starsOn > 0.5) {
    vec3 sp = d * 260.0;
    vec3 cell = floor(sp);
    float r = h31(cell);
    if (r > 0.93) {
      vec3 at = cell + 0.25 + 0.5 * vec3(h31(cell + 1.7), h31(cell + 5.3), h31(cell + 9.1));
      float k = length(sp - at);
      float b = pow((r - 0.93) / 0.07, 2.2);
      float tw = 0.65 + 0.35 * sin(time * (1.5 + 3.0 * h31(cell + 2.0)) + r * 60.0);
      vec3 sc = mix(vec3(1.0, 0.86, 0.72), vec3(0.75, 0.85, 1.0), h31(cell + 4.0));
      c += sc * smoothstep(0.28, 0.0, k) * (0.35 + 1.6 * b) * tw * night * smoothstep(-0.02, 0.15, y);
    }
    vec3 nb = normalize(vec3(0.35, 0.55, 0.76));
    float band = exp(-pow(dot(d, nb), 2.0) * 22.0);
    vec2 mw = vec2(atan(d.z, d.x) * 3.0, dot(d, nb) * 9.0);
    float dust = fbm(mw * 2.0);
    c += vec3(0.62, 0.66, 0.85) * band * smoothstep(0.35, 0.85, dust) * 0.22 * night * smoothstep(0.0, 0.3, y);
    c -= vec3(0.05) * band * smoothstep(0.55, 0.75, fbm(mw * 4.0 + 7.0)) * night;
    // The moon: a lit disc with darker seas, and a soft halo.
    vec3 md = normalize(moonDir);
    float m = dot(d, md);
    float rim = 0.99965;
    if (m > rim) {
      vec3 tang = normalize(cross(md, vec3(0.0, 1.0, 0.0)));
      vec3 bit = cross(tang, md);
      vec2 q = vec2(dot(d - md, tang), dot(d - md, bit)) / sqrt(1.0 - rim * rim);
      float seas = smoothstep(0.45, 0.7, fbm(q * 3.0 + 2.0));
      vec3 mc = mix(vec3(0.95, 0.95, 0.9), vec3(0.62, 0.64, 0.7), seas * 0.7);
      float lit = smoothstep(-0.25, 0.35, q.x + 0.35);
      c = mix(c, mc * (0.25 + 0.95 * lit), smoothstep(rim, rim + 0.00004, m) * night);
    }
    c += vec3(0.55, 0.62, 0.85) * (pow(max(m, 0.0), 900.0) * 0.5 + pow(max(m, 0.0), 60.0) * 0.08) * night;
  }

  // The sun's disc, behind the clouds.
  c = mix(c, sunCol * 1.5 + 0.35, smoothstep(0.99955, 0.9998, sd) * disc * day);

  // Clouds: a layer overhead seen in perspective, thinning to the horizon.
  if (y > 0.0 && clouds > 0.5) {
    vec2 uv = d.xz / (y + 0.22) * 1.4 + vec2(time * 0.010, time * 0.0035) * wind;
    float n = cloudField(uv);
    float cut = 1.0 - cover;
    float dens = smoothstep(cut * 0.62 + 0.12, cut * 0.62 + 0.42, n);
    // Light: thinner towards the sun means brighter (two looks along the sun's direction).
    vec2 ts = normalize(sd3.xz + vec2(1e-4)) * 0.09;
    float n2 = cloudField(uv + ts);
    float n3 = cloudField(uv + ts * 2.0);
    float lit = clamp(0.55 + (n - n2) * 4.0 + (n - n3) * 1.5, 0.0, 1.0);
    vec3 cc = mix(cloudShade, cloudLit, lit);
    // Silver edges round the sun, a little sky colour in the shade.
    cc += sunCol * pow(sd, 10.0) * (1.0 - smoothstep(0.0, 0.6, dens)) * 1.2 * day;
    cc = mix(cc, low, 0.18 * (1.0 - lit));
    float fade = smoothstep(0.0, 0.16, y);
    c = mix(c, cc, dens * fade);
  }
  // Below the horizon: the haze colour (worlds lay their own ground over it).
  c = mix(c, low, smoothstep(0.0, -0.08, y));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;

export interface Sky {
  /** The dome. Keep it on the camera (x, z); it is drawn behind everything. */
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  /** Put a look on the sky, at a time in seconds (the clouds drift and the stars twinkle with it). */
  set(look: SkyLook, t: number): void;
  /** Turn parts off (a world with its own sky over it). */
  parts(o: { clouds?: boolean; stars?: boolean }): void;
}

/** The shared sky dome. radius: inside the camera's far plane. */
export function makeSky(radius = 420): Sky {
  const col = (): { value: THREE.Color } => ({ value: new THREE.Color() });
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: col(),
      mid: col(),
      low: col(),
      sunCol: col(),
      cloudLit: col(),
      cloudShade: col(),
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      moonDir: { value: new THREE.Vector3(0.22, 0.42, -0.88) },
      cover: { value: 0.4 },
      night: { value: 0 },
      disc: { value: 1 },
      time: { value: 0 },
      wind: { value: 1 },
      clouds: { value: 1 },
      starsOn: { value: 1 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  const u = material.uniforms;
  // Puffy cumulus round the horizon (kit/cumulus.ts), riding with the dome.
  const cumulus = makeCumulus(radius);
  mesh.add(cumulus.group);
  const tmp = { lit: new THREE.Color(), shade: new THREE.Color(), sun: new THREE.Color(), haze: new THREE.Color(), dir: new THREE.Vector3() };
  return {
    mesh,
    material,
    set(look, t) {
      (u.top.value as THREE.Color).set(look.top);
      (u.mid.value as THREE.Color).set(look.mid);
      (u.low.value as THREE.Color).set(look.low);
      (u.sunCol.value as THREE.Color).set(look.sun);
      (u.cloudLit.value as THREE.Color).set(look.cloudLit);
      (u.cloudShade.value as THREE.Color).set(look.cloudShade);
      (u.sunDir.value as THREE.Vector3).set(...look.sunDir).normalize();
      u.cover.value = look.cover;
      u.night.value = look.night;
      u.disc.value = look.disc ?? (look.night > 0.5 ? 0 : 1);
      u.wind.value = look.wind ?? 1;
      u.time.value = t;
      cumulus.set({
        lit: tmp.lit.set(look.cloudLit),
        shade: tmp.shade.set(look.cloudShade),
        sun: tmp.sun.set(look.sun).multiplyScalar(1 - look.night),
        sunDir: tmp.dir.set(...look.sunDir).normalize(),
        haze: tmp.haze.set(look.low),
        cover: look.cover,
        t,
        wind: look.wind ?? 1,
      });
    },
    parts(o) {
      if (o.clouds !== undefined) {
        u.clouds.value = o.clouds ? 1 : 0;
        cumulus.group.visible = o.clouds;
      }
      if (o.stars !== undefined) u.starsOn.value = o.stars ? 1 : 0;
    },
  };
}
