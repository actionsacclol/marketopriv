import * as THREE from 'three';
import { makeAir } from './air';

// Shared effects (2026-12-12, the user said yes to "fire, smoke and explosions done well"): flames that lick and
// flicker (layered cards with a moving noise flame, a hot core, embers, a flickering light), a smoke column of soft
// lit puffs that swell and lean with the wind, and an explosion (a flash, a fireball rolling into smoke, a shock
// ring on the ground, thrown debris, then a lingering column). Every frame is a pure function of the time.
// Sizes are in person heights (scale = a person's height in the style's units).

const NOISE = /* glsl */ `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vnoise(p); p = p * 2.02 + 3.1; a *= 0.5; } return s; }
`;

// A camera-facing card standing on its bottom edge (flames) or centred (puffs).
const BILLBOARD = /* glsl */ `
vec3 billboard(vec3 at, vec2 q, float w, float h){
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(0.0, 1.0, 0.0);
  return at + right * q.x * w + up * q.y * h;
}
`;

// ── Fire ───────────────────────────────────────────────────────────────────
const FLAME_VERT = /* glsl */ `
uniform vec3 at; uniform float w; uniform float h;
varying vec2 vUv;
#include <fog_pars_vertex>
${BILLBOARD}
void main(){
  vUv = position.xy + vec2(0.5, 0.5);
  vec3 wp = billboard(at, vec2(position.x, position.y + 0.5), w, h);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const FLAME_FRAG = /* glsl */ `
uniform float time; uniform float seed; uniform float power;
varying vec2 vUv;
#include <fog_pars_fragment>
${NOISE}
void main(){
  vec2 p = vUv;
  float n = fbm(vec2(p.x * 3.0 + seed, p.y * 2.2 - time * 2.6));
  float n2 = fbm(vec2(p.x * 6.0 - seed, p.y * 4.0 - time * 4.1));
  // Wider at the base, licking to a point, torn by the noise as it climbs.
  float x = (p.x - 0.5 + (n - 0.5) * 0.5 * p.y) * 2.0;
  float width = mix(0.85, 0.05, pow(p.y, 0.7)) * (0.75 + 0.5 * n2);
  float body = 1.0 - smoothstep(width * 0.55, width, abs(x));
  float heat = body * (1.0 - smoothstep(0.05, 0.95, p.y + (n2 - 0.5) * 0.8)) * smoothstep(0.0, 0.08, p.y);
  heat *= power;
  vec3 c = mix(vec3(0.75, 0.12, 0.02), vec3(1.0, 0.45, 0.05), smoothstep(0.08, 0.35, heat));
  c = mix(c, vec3(1.0, 0.82, 0.3), smoothstep(0.35, 0.65, heat));
  c = mix(c, vec3(1.0, 0.97, 0.85), smoothstep(0.7, 0.95, heat));
  float a = smoothstep(0.03, 0.25, heat);
  if (a < 0.01) discard;
  gl_FragColor = vec4(c * 1.25, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export interface Fire {
  group: THREE.Group;
  light: THREE.PointLight;
  /** t: seconds; at: where it burns (its base); size: 1 = a campfire, 3 = a burning house; power 0..1 (it grows). */
  update(t: number, at: THREE.Vector3, size: number, power: number): void;
}

export function makeFire(o: { scale: number }): Fire {
  const k = o.scale;
  const group = new THREE.Group();
  const quad = new THREE.PlaneGeometry(1, 1);
  const cards = [0, 1, 2, 3, 4, 5].map((i) => {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { at: { value: new THREE.Vector3() }, w: { value: 1 }, h: { value: 1 }, time: { value: 0 }, seed: { value: i * 7.3 }, power: { value: 1 } }]),
      vertexShader: FLAME_VERT,
      fragmentShader: FLAME_FRAG,
    });
    const m = new THREE.Mesh(quad, material);
    m.frustumCulled = false;
    m.renderOrder = 6;
    group.add(m);
    return { m, material, dx: [0, -0.3, 0.32, 0.12, -0.14, 0.4][i], dz: [0, 0.12, -0.1, 0.2, -0.18, 0.05][i], s: [1, 0.72, 0.78, 0.6, 0.55, 0.45][i] };
  });
  const embers = makeAir('embers', { scale: k * 0.6 });
  group.add(embers.mesh);
  const light = new THREE.PointLight('#FF9A40', 0, 8 * k, 1.6);
  group.add(light);
  return {
    group,
    light,
    update(t, at, size, power) {
      group.visible = power > 0.01;
      if (!group.visible) {
        light.intensity = 0;
        return;
      }
      for (const c of cards) {
        const u = c.material.uniforms;
        (u.at.value as THREE.Vector3).set(at.x + c.dx * k * size * 0.55, at.y, at.z + c.dz * k * size * 0.55);
        u.w.value = 0.3 * k * size * c.s;
        u.h.value = 0.75 * k * size * c.s * (0.82 + 0.18 * Math.sin(t * (6 + c.s * 4) + c.dx * 20));
        u.time.value = t + c.dx * 3;
        u.power.value = Math.min(1, power * 1.1);
      }
      embers.update(t, at);
      embers.tune({ opacity: power });
      const flick = 0.75 + 0.15 * Math.sin(t * 13.1) + 0.1 * Math.sin(t * 23.7 + 1.3);
      light.position.set(at.x, at.y + 0.5 * k * size, at.z);
      // A point light's reach goes with distance squared: the same glow at any scale (town's 3.2 is the reference).
      light.intensity = 30 * size * size * power * flick * (k / 3.2) ** 2;
      light.distance = 8 * k * size;
    },
  };
}

// ── Smoke ──────────────────────────────────────────────────────────────────
const PUFF_VERT = /* glsl */ `
attribute vec4 seed;
uniform float time; uniform vec3 at; uniform float rise; uniform float spread; uniform float size; uniform vec2 wind; uniform float rate;
uniform float burst; uniform float age;
varying vec2 vUv; varying float vLife; varying float vSeed;
#include <fog_pars_vertex>
${BILLBOARD}
void main(){
  float life;
  vec3 c;
  if (burst > 0.5) {
    // A fireball: every puff leaves the middle at once and slows.
    life = clamp(age / (1.2 + seed.w * 1.4), 0.0, 1.0);
    vec3 dir = normalize(vec3(seed.x - 0.5, seed.y * 0.9 + 0.15, seed.z - 0.5));
    float reach = (1.0 - pow(1.0 - life, 3.0)) * spread;
    c = at + dir * reach + vec3(0.0, rise * life * life, 0.0);
  } else {
    // A column: puffs leave the source one after another, climb, swell and lean with the wind.
    life = fract(time * rate + seed.w);
    float l2 = life * life;
    c = at + vec3((seed.x - 0.5) * spread * (0.3 + life), rise * life, (seed.z - 0.5) * spread * (0.3 + life));
    c.xz += wind * l2 * rise;
  }
  vLife = life;
  vSeed = seed.y;
  float s = size * (0.35 + 1.6 * sqrt(life)) * (0.8 + 0.4 * seed.y);
  vUv = position.xy + 0.5;
  float a = seed.x * 6.2831 + time * 0.3 * (seed.z - 0.5);
  vec2 q = vec2(position.x * cos(a) - position.y * sin(a), position.x * sin(a) + position.y * cos(a));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = c + (right * q.x + up * q.y) * s;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const PUFF_FRAG = /* glsl */ `
uniform vec3 lit; uniform vec3 shade; uniform float opacity; uniform float time; uniform float burst; uniform float age;
varying vec2 vUv; varying float vLife; varying float vSeed;
#include <fog_pars_fragment>
${NOISE}
void main(){
  vec2 p = vUv - 0.5;
  float n = fbm(p * 3.0 + vSeed * 9.0 + vec2(0.0, -time * 0.15));
  float a = smoothstep(0.5, 0.1, length(p)) * smoothstep(0.2, 0.7, n + 0.25);
  // Lit from above, darker below; a fireball is fire first, then smoke.
  vec3 c = mix(shade, lit, smoothstep(-0.35, 0.35, p.y + (n - 0.5) * 0.4));
  float fade = smoothstep(0.0, 0.08, vLife) * (1.0 - smoothstep(0.55, 1.0, vLife));
  if (burst > 0.5) {
    float hot = 1.0 - smoothstep(0.08, 0.45, vLife);
    vec3 fireC = mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.92, 0.7), smoothstep(0.6, 0.0, length(p)) * hot);
    c = mix(c, fireC * 2.2, hot);
    fade = (1.0 - smoothstep(0.6, 1.0, vLife));
  }
  a *= fade * opacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function puffs(n: number, seed0: number, burst: boolean, k: number): { mesh: THREE.Mesh; u: Record<string, THREE.IUniform> } {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const seeds = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) seeds[i] = hash(i * 1.31 + seed0);
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = n;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        time: { value: 0 },
        at: { value: new THREE.Vector3() },
        rise: { value: 6 * k },
        spread: { value: 0.8 * k },
        size: { value: 0.7 * k },
        wind: { value: new THREE.Vector2(0.25, -0.05) },
        rate: { value: 0.12 },
        burst: { value: burst ? 1 : 0 },
        age: { value: 0 },
        lit: { value: new THREE.Color('#9A9590') },
        shade: { value: new THREE.Color('#3C3936') },
        opacity: { value: 0.85 },
      },
    ]),
    vertexShader: PUFF_VERT,
    fragmentShader: PUFF_FRAG,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, u: material.uniforms };
}

export interface Smoke {
  mesh: THREE.Mesh;
  /** t: seconds; at: the source; height: how high the column climbs (person heights); dark: 0 white steam .. 1 black. */
  update(t: number, at: THREE.Vector3, o: { height?: number; width?: number; dark?: number; wind?: [number, number]; strength?: number; lit?: THREE.ColorRepresentation }): void;
}

export function makeSmoke(o: { scale: number; count?: number; seed?: number }): Smoke {
  const k = o.scale;
  const { mesh, u } = puffs(o.count ?? 48, (o.seed ?? 1) * 11.7, false, k);
  const lit = new THREE.Color();
  const shade = new THREE.Color();
  return {
    mesh,
    update(t, at, x) {
      const h = (x.height ?? 6) * k;
      mesh.visible = (x.strength ?? 1) > 0.01;
      u.time.value = t;
      (u.at.value as THREE.Vector3).copy(at);
      u.rise.value = h;
      u.spread.value = (x.width ?? 0.8) * k;
      u.size.value = (x.width ?? 0.8) * k * 0.9;
      u.rate.value = 0.7 / Math.max(1, h / k);
      (u.wind.value as THREE.Vector2).set(...(x.wind ?? [0.25, -0.05]));
      const d = x.dark ?? 0.7;
      lit.set(x.lit ?? '#E8E4DE').lerp(new THREE.Color('#5A5450'), d * 0.8);
      shade.copy(lit).multiplyScalar(0.45);
      (u.lit.value as THREE.Color).copy(lit);
      (u.shade.value as THREE.Color).copy(shade);
      u.opacity.value = 0.85 * (x.strength ?? 1);
    },
  };
}

// ── Explosion ──────────────────────────────────────────────────────────────
export interface Explosion {
  group: THREE.Group;
  light: THREE.PointLight;
  /** How long it lasts before only the column is left. */
  dur: number;
  /** t: seconds; t0: when it went off; at: where; size: 1 = a car, 3 = a building. Hidden before t0. */
  update(t: number, t0: number, at: THREE.Vector3, size: number): void;
}

export function makeExplosion(o: { scale: number; seed?: number }): Explosion {
  const k = o.scale;
  const group = new THREE.Group();
  const ball = puffs(40, (o.seed ?? 1) * 5.1, true, k);
  group.add(ball.mesh);
  const column = makeSmoke({ scale: k, count: 40, seed: (o.seed ?? 1) + 3 });
  group.add(column.mesh);
  // The flash: one bright card.
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { a: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float a; varying vec2 vUv; void main(){ float d = length(vUv - 0.5); gl_FragColor = vec4(vec3(1.0, 0.85, 0.6) * 2.0, a * pow(smoothstep(0.5, 0.0, d), 2.0)); }`,
    }),
  );
  flash.frustumCulled = false;
  flash.renderOrder = 7;
  group.add(flash);
  // The shock ring on the ground.
  const ringMat = new THREE.MeshBasicMaterial({ color: '#FFE9C8', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  group.add(ring);
  // Debris: dark chunks thrown out on arcs.
  const N = 26;
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#3A332E', roughness: 0.9 }), N);
  debris.castShadow = true;
  debris.frustumCulled = false;
  group.add(debris);
  const light = new THREE.PointLight('#FFB060', 0, 20 * k, 1.5);
  group.add(light);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const dur = 3.2;
  return {
    group,
    light,
    dur,
    update(t, t0, at, size) {
      const age = t - t0;
      group.visible = age >= 0;
      if (!group.visible) {
        light.intensity = 0;
        return;
      }
      ball.u.time.value = t;
      ball.u.age.value = age;
      (ball.u.at.value as THREE.Vector3).copy(at).setY(at.y + 0.3 * k * size);
      ball.u.spread.value = 1.6 * k * size;
      ball.u.rise.value = 1.2 * k * size;
      ball.u.size.value = 0.9 * k * size;
      (ball.u.lit.value as THREE.Color).set('#7A726C');
      (ball.u.shade.value as THREE.Color).set('#2E2A27');
      ball.mesh.visible = age < 3.2;
      // The column rises from where it was, thickening over the first seconds.
      column.update(t, at, { height: 8 * size, width: 1.1 * size, dark: 0.85, strength: Math.min(1, Math.max(0, (age - 0.6) / 1.5)) });
      const fa = Math.max(0, 1 - age / 0.35);
      (flash.material as THREE.ShaderMaterial).uniforms.a.value = fa;
      flash.visible = fa > 0;
      flash.position.copy(at).setY(at.y + 0.6 * k * size);
      flash.scale.setScalar(5 * k * size * (0.6 + 0.4 * (1 - fa)));
      const ra = Math.min(1, age / 0.9);
      ring.visible = ra < 1;
      ring.position.set(at.x, at.y + 0.03 * k, at.z);
      ring.scale.setScalar((0.3 + ra * 4.5) * k * size);
      ringMat.opacity = (1 - ra) * 0.8;
      for (let i = 0; i < N; i++) {
        const a = hash(i * 3.1) * Math.PI * 2;
        const sp = (1.5 + hash(i * 5.3) * 3.5) * k * size;
        const up = (2 + hash(i * 7.7) * 5) * k * size;
        const tt = Math.min(age, 3);
        const y = Math.max(0, up * tt - 4.9 * k * tt * tt * 0.6);
        v.set(at.x + Math.cos(a) * sp * tt * 0.6, at.y + y, at.z + Math.sin(a) * sp * tt * 0.6);
        const s = (0.08 + hash(i * 9.1) * 0.14) * k * size;
        e.set(tt * (3 + i), tt * (2 + i * 0.5), 0);
        q.setFromEuler(e);
        m4.compose(v, q, sc.set(s, s * 0.7, s * 0.9));
        debris.setMatrixAt(i, m4);
      }
      debris.instanceMatrix.needsUpdate = true;
      debris.visible = age < 4;
      light.position.copy(at).setY(at.y + 1.2 * k * size);
      light.intensity = 400 * size * size * Math.max(0, 1 - age / 1.6) ** 2 * (k / 3.2) ** 2;
    },
  };
}
