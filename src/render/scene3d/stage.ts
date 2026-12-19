import * as THREE from 'three';
import { skipCutoutsInAO } from '../kit/ao';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { SceneGrade, SceneLight } from '@shared/scene';
import { hdr, picture } from './assets';
import { gpuUsed, onGpuIdle } from '../kit/gpuIdle';

// The stage every 3D scene is drawn on: one WebGL renderer at full reel size with a film pipeline after it
// (ambient occlusion, depth of field, bloom, tone mapping, a colour grade, vignette and grain). The sky is a real
// photographed sky (Poly Haven, CC0): its HDR lights the scene and its picture is what you see behind it; the sun's
// direction is read off the HDR, so shadows fall the way the sky says.

export const SW = 1080;
export const SH = 1920;

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  ao: GTAOPass | null;
  bokeh: BokehPass;
  bloom: UnrealBloomPass;
  grade: ShaderPass;
  sun: THREE.DirectionalLight;
  fill: THREE.HemisphereLight;
  /** A warm light where people are, at night (a lantern, a lit window). */
  lamp: THREE.PointLight;
  /** The world the set builds into (cleared when the set changes). */
  world: THREE.Group;
  /** People and things placed per frame. */
  cast: THREE.Group;
  fog: THREE.Fog;
  lightKey: string;
  pmrem: THREE.PMREMGenerator;
  envs: Map<string, THREE.Texture>;
  studioEnv: THREE.Texture;
  fast: boolean;
}

let stage: Stage | null = null;

export const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uSat: { value: 1 },
    uContrast: { value: 1 },
    uVignette: { value: 0.35 },
    uGrain: { value: 0.035 },
    uMono: { value: 0 },
    uRed: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uLift; uniform vec3 uGain; uniform float uSat;
    uniform float uContrast; uniform float uVignette; uniform float uGrain; uniform float uMono; uniform float uRed;
    varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 7.13) * 43758.5453); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c = uLift + c * (uGain - uLift);
      c = (c - 0.5) * uContrast + 0.5;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      if (uMono > 0.5) c = vec3(l);
      if (uRed > 0.5) c = vec3(pow(l, 0.8) * 1.15, l * 0.12, l * 0.1);
      vec2 d = vUv - 0.5; d.x *= 0.5625;
      c *= 1.0 - uVignette * smoothstep(0.18, 0.62, length(d));
      c += (rnd(vUv * 1080.0) - 0.5) * uGrain;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

/** Colour grades: lift (shadows), gain (highlights), saturation, contrast. */
const GRADES: Record<SceneGrade, { lift: [number, number, number]; gain: [number, number, number]; sat: number; contrast: number; vignette: number }> = {
  film: { lift: [0.02, 0.025, 0.04], gain: [1.02, 1, 0.97], sat: 1.08, contrast: 1.06, vignette: 0.38 },
  warm: { lift: [0.035, 0.018, 0.0], gain: [1.1, 0.99, 0.84], sat: 1.15, contrast: 1.05, vignette: 0.36 },
  cold: { lift: [0.0, 0.02, 0.05], gain: [0.94, 1.0, 1.06], sat: 0.92, contrast: 1.08, vignette: 0.42 },
  bleach: { lift: [0.03, 0.03, 0.03], gain: [1, 1, 1], sat: 0.62, contrast: 1.18, vignette: 0.45 },
  noir: { lift: [0, 0, 0], gain: [1, 1, 1], sat: 0, contrast: 1.3, vignette: 0.55 },
  clean: { lift: [0, 0, 0], gain: [1, 1, 1], sat: 1.04, contrast: 1.02, vignette: 0.15 },
};

function build(fast: boolean): Stage {
  const canvas = document.createElement('canvas');
  canvas.width = SW;
  canvas.height = SH;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(SW, SH, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, SW / SH, 0.1, 800);
  const fog = new THREE.Fog(0xcfd8e3, 60, 420);
  scene.fog = fog;

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(fast ? 2048 : 4096, fast ? 2048 : 4096);
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 3;
  const sc = sun.shadow.camera;
  sc.near = 1;
  sc.far = 200;
  sc.left = -22;
  sc.right = 22;
  sc.top = 22;
  sc.bottom = -22;
  scene.add(sun, sun.target);
  const fill = new THREE.HemisphereLight(0xffffff, 0x404040, 0);
  scene.add(fill);
  const lamp = new THREE.PointLight(0xffb46b, 0, 26, 1.6);
  lamp.castShadow = !fast;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  scene.add(lamp);

  const world = new THREE.Group();
  const cast = new THREE.Group();
  scene.add(world, cast);

  // Multisampled HDR target: smooth edges and room for bloom above white.
  const target = new THREE.WebGLRenderTarget(SW, SH, { type: THREE.HalfFloatType, samples: fast ? 0 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(1);
  composer.setSize(SW, SH);
  composer.addPass(new RenderPass(scene, camera));
  let ao: GTAOPass | null = null;
  if (!fast) {
    ao = new GTAOPass(scene, camera, SW, SH);
    skipCutoutsInAO(ao);
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 0.85;
    ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    composer.addPass(ao);
  }
  const bokeh = new BokehPass(scene, camera, { focus: 5, aperture: 0.0008, maxblur: 0.008 });
  bokeh.enabled = false;
  composer.addPass(bokeh);
  const bloom = new UnrealBloomPass(new THREE.Vector2(SW / 2, SH / 2), 0.25, 0.6, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE_SHADER);
  composer.addPass(grade);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const studioEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  return { renderer, scene, camera, composer, ao, bokeh, bloom, grade, sun, fill, lamp, world, cast, fog, lightKey: '', pmrem, envs: new Map(), studioEnv, fast };
}

export function getStage(fast: boolean): Stage {
  gpuUsed();
  if (stage && stage.fast !== fast) {
    stage.composer.dispose();
    stage.renderer.dispose();
    stage.renderer.forceContextLoss();
    stage = null;
  }
  return (stage ??= build(fast));
}

// ── Light ───────────────────────────────────────────────────────────────────
export const SKY_FILES = (l: SceneLight): string[] => [`skies/${l}.hdr`, `skies/${l}.jpg`];

/** The brightest direction in an equirect HDR: where its sun is. */
function sunOf(tex: THREE.DataTexture): { dir: THREE.Vector3; power: number } {
  const img = tex.image as unknown as { data: Uint16Array | Float32Array; width: number; height: number };
  const { width: w, height: h, data } = img;
  const half = data instanceof Uint16Array;
  let best = 0;
  let bx = 0;
  let by = 0;
  // Only the upper half: the sun is in the sky.
  for (let y = 0; y < h / 2; y += 2)
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      const r = half ? THREE.DataUtils.fromHalfFloat(data[i] as number) : (data[i] as number);
      const g = half ? THREE.DataUtils.fromHalfFloat(data[i + 1] as number) : (data[i + 1] as number);
      const lum = r * 0.3 + g * 0.6;
      if (lum > best) {
        best = lum;
        bx = x;
        by = y;
      }
    }
  const phi = (bx / w) * Math.PI * 2 - Math.PI / 2;
  const theta = (by / h) * Math.PI;
  // Equirect u=0.5 looks down -z in three's mapping.
  const dir = new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), -Math.sin(phi) * Math.sin(theta)).normalize();
  if (dir.y < 0.12) dir.y = 0.12;
  return { dir: dir.normalize(), power: best };
}

const LIGHT_LOOK: Record<SceneLight, { sun: number; sunColor: string; env: number; exposure: number; fog: string; fogNear: number; fogFar: number; minUp: number }> = {
  day: { sun: 3.2, sunColor: '#FFF4E6', env: 0.9, exposure: 1.0, fog: '#C9D7E6', fogNear: 70, fogFar: 520, minUp: 0.45 },
  dawn: { sun: 2.2, sunColor: '#FFD2A8', env: 0.85, exposure: 1.05, fog: '#D9C8C0', fogNear: 50, fogFar: 380, minUp: 0.22 },
  sunset: { sun: 3.4, sunColor: '#FF9548', env: 0.55, exposure: 1.0, fog: '#D29A74', fogNear: 40, fogFar: 320, minUp: 0.12 },
  night: { sun: 1.1, sunColor: '#8FA8FF', env: 0.28, exposure: 0.95, fog: '#0B1122', fogNear: 18, fogFar: 150, minUp: 0.55 },
  overcast: { sun: 0.9, sunColor: '#E8EEF5', env: 1.1, exposure: 1.05, fog: '#B9C2CC', fogNear: 35, fogFar: 300, minUp: 0.7 },
};
const sunCache = new Map<string, { dir: THREE.Vector3; power: number }>();

/** Set the sky and its light. Indoors / studio sets use a soft studio light instead of the sky. */
export function setLight(st: Stage, light: SceneLight, opts: { studio?: boolean; yaw?: number; lamp?: [number, number, number] }): void {
  st.lamp.intensity = 0;
  const key = `${light}|${opts.studio ? 1 : 0}|${opts.yaw ?? 0}`;
  const L = LIGHT_LOOK[light];
  if (opts.studio) {
    st.scene.environment = st.studioEnv;
    st.scene.background = new THREE.Color('#D8D4CE');
    st.scene.environmentIntensity = 0.5;
    st.sun.intensity = 1.7;
    st.sun.color.set('#FFFFFF');
    st.sun.position.set(4, 9, 6);
    st.fog.near = 400;
    st.fog.far = 900;
    st.renderer.toneMappingExposure = 0.88;
    st.lightKey = key;
    return;
  }
  const h = hdr(`skies/${light}.hdr`);
  const pic = picture(`skies/${light}.jpg`);
  if (h) {
    let env = st.envs.get(light);
    if (!env) {
      env = st.pmrem.fromEquirectangular(h).texture;
      st.envs.set(light, env);
    }
    st.scene.environment = env;
    let s = sunCache.get(light);
    if (!s) sunCache.set(light, (s = sunOf(h)));
    const yaw = ((opts.yaw ?? 0) * Math.PI) / 180;
    const d = s.dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    // Never a sun straight down or under the horizon: long shadows read as film.
    d.y = Math.max(d.y, 0.25);
    if (d.y > L.minUp + 0.3) d.y = L.minUp + 0.3;
    d.normalize();
    st.sun.position.copy(d.multiplyScalar(60));
    st.scene.environmentRotation.set(0, yaw, 0);
    st.scene.backgroundRotation.set(0, yaw, 0);
  } else st.scene.environment = st.studioEnv;
  if (pic) {
    pic.mapping = THREE.EquirectangularReflectionMapping;
    st.scene.background = pic;
    st.scene.backgroundIntensity = light === 'night' ? 0.22 : 1;
  } else st.scene.background = new THREE.Color(L.fog);
  st.scene.environmentIntensity = L.env;
  if (light === 'night' && opts.lamp) {
    st.lamp.position.set(...opts.lamp);
    st.lamp.intensity = 60;
  }
  st.sun.intensity = L.sun;
  st.sun.color.set(L.sunColor);
  st.fog.color.set(L.fog);
  st.fog.near = L.fogNear;
  st.fog.far = L.fogFar;
  st.renderer.toneMappingExposure = L.exposure;
  st.lightKey = key;
}

// ── A frame ─────────────────────────────────────────────────────────────────
export interface CamSpec {
  pos: THREE.Vector3;
  at: THREE.Vector3;
  fov: number;
  roll: number;
  /** Depth of field on what the camera looks at. */
  dof: boolean;
}

export function renderFrame(st: Stage, cam: CamSpec, look: { grade: SceneGrade; mono?: boolean; red?: boolean; t: number; bloom?: number }): HTMLCanvasElement {
  const c = st.camera;
  c.fov = cam.fov;
  c.aspect = SW / SH;
  c.position.copy(cam.pos);
  c.up.set(0, 1, 0);
  c.lookAt(cam.at);
  if (cam.roll) c.rotateZ((cam.roll * Math.PI) / 180);
  c.updateProjectionMatrix();
  // Shadows follow the camera's subject so they stay sharp wherever the scene is.
  const dir = st.sun.position.clone().normalize();
  st.sun.target.position.copy(cam.at);
  st.sun.position.copy(cam.at).addScaledVector(dir, 60);
  st.sun.target.updateMatrixWorld();

  const dist = cam.pos.distanceTo(cam.at);
  st.bokeh.enabled = cam.dof && !st.fast;
  if (st.bokeh.enabled) {
    const u = st.bokeh.uniforms as Record<string, { value: number }>;
    u.focus.value = dist;
    u.aperture.value = 0.00012 * Math.max(0.6, 6 / dist);
    u.maxblur.value = 0.006;
  }
  st.bloom.strength = look.bloom ?? 0.22;
  const g = GRADES[look.grade] ?? GRADES.film;
  const u = st.grade.uniforms as Record<string, { value: unknown }>;
  (u.uLift.value as THREE.Vector3).set(...g.lift);
  (u.uGain.value as THREE.Vector3).set(...g.gain);
  u.uSat.value = g.sat;
  u.uContrast.value = g.contrast;
  u.uVignette.value = g.vignette;
  u.uGrain.value = st.fast ? 0.02 : 0.03;
  u.uTime.value = look.t;
  u.uMono.value = look.mono ? 1 : 0;
  u.uRed.value = look.red ? 1 : 0;
  st.composer.render();
  return st.renderer.domElement;
}

// Three minutes without a render: give this module's graphics memory back (src/render/kit/gpuIdle.ts).
onGpuIdle('scene', () => {
  if (!stage) return;
  stage.composer.dispose();
  stage.renderer.dispose();
  stage.renderer.forceContextLoss();
  stage = null;
});
