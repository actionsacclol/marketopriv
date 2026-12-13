import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GRADE_SHADER } from '../scene3d/stage';
import type { SKY_LOOKS } from './sky';
import { skipCutoutsInAO } from './ao';

// Shared light (2026-12-12, the user: "if we apply good lighting to every scene ... the videos look insane quality"):
// one tested light setup per hour and weather, a light rig that applies it (a sun with soft shadows, sky and ground
// light, a soft fill from the camera, a rim light that cuts people out of the background), and the film finish (soft
// shade where things meet, glow, colour grade, vignette, grain) that town and the 3D studio already had.
// Distances are in heights of a person, so a style at any scale gets the same look (scale = its person's height).

export type LightName = 'day' | 'golden' | 'sunset' | 'dawn' | 'night' | 'overcast' | 'rain' | 'snow' | 'storm' | 'interior' | 'interiorNight' | 'studio' | 'neon' | 'underwater' | 'cave';

export interface LightPreset {
  /** The sun (or the moon, or a room's window light): colour, strength, where it comes from (towards it). */
  sun: string;
  sunPower: number;
  sunDir: [number, number, number];
  /** Sky light from above, bounce from the ground. */
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  /** A soft light from the camera's side, so faces read. */
  fill: number;
  fillColor: string;
  /** A light from behind the people, an edge on their outline. */
  rim: number;
  rimColor: string;
  /** Fog, in person heights from the camera. */
  fog: string;
  fogNear: number;
  fogFar: number;
  /** The grade: shadows lifted to, highlights gained to, saturation, contrast, vignette, glow, exposure. */
  lift: [number, number, number];
  gain: [number, number, number];
  sat: number;
  contrast: number;
  vignette: number;
  bloom: number;
  exposure: number;
  /** The sky that goes with it (kit/sky.ts), or none (a room). */
  sky: keyof typeof SKY_LOOKS | null;
}

export const LIGHTS: Record<LightName, LightPreset> = {
  day: { sun: '#FFF3DA', sunPower: 2.8, sunDir: [-0.5, 0.75, 0.45], hemiSky: '#DCEBFF', hemiGround: '#7F8F6C', hemi: 0.9, fill: 0.15, fillColor: '#FFFFFF', rim: 0.6, rimColor: '#FFF6E0', fog: '#CBE5FB', fogNear: 15, fogFar: 64, lift: [0.01, 0.012, 0.025], gain: [1.03, 1.01, 0.98], sat: 1.12, contrast: 1.07, vignette: 0.28, bloom: 0.14, exposure: 1.02, sky: 'day' },
  golden: { sun: '#FFD9A0', sunPower: 2.7, sunDir: [-0.7, 0.35, 0.4], hemiSky: '#FFE3C0', hemiGround: '#6E6048', hemi: 0.75, fill: 0.18, fillColor: '#FFE8CC', rim: 1.1, rimColor: '#FFC27A', fog: '#F4D8B4', fogNear: 12, fogFar: 56, lift: [0.025, 0.015, 0.0], gain: [1.07, 1.0, 0.9], sat: 1.15, contrast: 1.07, vignette: 0.32, bloom: 0.18, exposure: 1.02, sky: 'sunset' },
  sunset: { sun: '#FFA45E', sunPower: 2.5, sunDir: [-0.85, 0.2, 0.35], hemiSky: '#FFC29A', hemiGround: '#55465E', hemi: 0.6, fill: 0.22, fillColor: '#FFD9B0', rim: 1.4, rimColor: '#FF9A55', fog: '#F3B98E', fogNear: 11, fogFar: 52, lift: [0.03, 0.012, 0.0], gain: [1.08, 0.98, 0.86], sat: 1.16, contrast: 1.07, vignette: 0.36, bloom: 0.16, exposure: 1.0, sky: 'sunset' },
  dawn: { sun: '#FFD2A6', sunPower: 1.9, sunDir: [0.8, 0.22, 0.4], hemiSky: '#C9C2E0', hemiGround: '#5E5A6E', hemi: 0.75, fill: 0.2, fillColor: '#F0E2FF', rim: 0.9, rimColor: '#FFC8A0', fog: '#DCCFE0', fogNear: 9, fogFar: 46, lift: [0.02, 0.02, 0.035], gain: [1.03, 0.99, 0.97], sat: 1.05, contrast: 1.05, vignette: 0.34, bloom: 0.16, exposure: 1.0, sky: 'dawn' },
  night: { sun: '#97B0FF', sunPower: 1.2, sunDir: [0.4, 0.7, 0.5], hemiSky: '#6C88F2', hemiGround: '#182050', hemi: 0.8, fill: 0.5, fillColor: '#9FB4FF', rim: 1.0, rimColor: '#8EA8FF', fog: '#16275A', fogNear: 8, fogFar: 42, lift: [0.0, 0.012, 0.04], gain: [0.95, 1.0, 1.08], sat: 1.0, contrast: 1.1, vignette: 0.46, bloom: 0.42, exposure: 1.0, sky: 'night' },
  overcast: { sun: '#EEF2F8', sunPower: 1.1, sunDir: [-0.3, 0.85, 0.4], hemiSky: '#DDE4EE', hemiGround: '#8A8F86', hemi: 1.25, fill: 0.2, fillColor: '#F2F5FA', rim: 0.3, rimColor: '#FFFFFF', fog: '#C9D1DB', fogNear: 6, fogFar: 34, lift: [0.02, 0.022, 0.03], gain: [0.99, 1.0, 1.02], sat: 0.95, contrast: 1.06, vignette: 0.3, bloom: 0.1, exposure: 1.02, sky: 'overcast' },
  rain: { sun: '#DCE6F2', sunPower: 0.85, sunDir: [-0.3, 0.85, 0.4], hemiSky: '#C3CDD8', hemiGround: '#5C6258', hemi: 1.05, fill: 0.2, fillColor: '#E6EEF8', rim: 0.4, rimColor: '#DDE8F5', fog: '#A9B3BE', fogNear: 4.5, fogFar: 24, lift: [0.01, 0.02, 0.035], gain: [0.95, 1.0, 1.04], sat: 0.86, contrast: 1.08, vignette: 0.4, bloom: 0.25, exposure: 1.0, sky: 'rain' },
  snow: { sun: '#EAF1FA', sunPower: 1.0, sunDir: [-0.3, 0.8, 0.45], hemiSky: '#DDE6F2', hemiGround: '#B9C2CE', hemi: 1.2, fill: 0.22, fillColor: '#EEF4FC', rim: 0.4, rimColor: '#FFFFFF', fog: '#DCE4EE', fogNear: 4, fogFar: 20, lift: [0.02, 0.025, 0.04], gain: [0.98, 1.0, 1.04], sat: 0.95, contrast: 1.05, vignette: 0.3, bloom: 0.15, exposure: 1.02, sky: 'snow' },
  storm: { sun: '#C8D2E0', sunPower: 0.6, sunDir: [-0.3, 0.85, 0.4], hemiSky: '#7E8898', hemiGround: '#3A3E44', hemi: 0.9, fill: 0.25, fillColor: '#C8D4E4', rim: 0.6, rimColor: '#B8C8E0', fog: '#5E6774', fogNear: 4, fogFar: 22, lift: [0.0, 0.01, 0.025], gain: [0.92, 0.97, 1.04], sat: 0.8, contrast: 1.14, vignette: 0.5, bloom: 0.2, exposure: 0.98, sky: 'storm' },
  interior: { sun: '#FFF1DC', sunPower: 1.8, sunDir: [0.4, 0.8, 0.6], hemiSky: '#FFF4E6', hemiGround: '#8A7A62', hemi: 0.95, fill: 0.25, fillColor: '#FFF1E0', rim: 0.7, rimColor: '#FFE3BE', fog: '#E8DCCB', fogNear: 60, fogFar: 140, lift: [0.015, 0.012, 0.01], gain: [1.04, 1.0, 0.95], sat: 1.08, contrast: 1.06, vignette: 0.34, bloom: 0.12, exposure: 1.02, sky: null },
  interiorNight: { sun: '#FFD9A8', sunPower: 0.7, sunDir: [0.4, 0.8, 0.6], hemiSky: '#FFD9A8', hemiGround: '#3A2E22', hemi: 0.55, fill: 0.3, fillColor: '#FFCF94', rim: 0.9, rimColor: '#9FB4FF', fog: '#2A2018', fogNear: 60, fogFar: 140, lift: [0.01, 0.006, 0.0], gain: [1.06, 0.98, 0.88], sat: 1.05, contrast: 1.1, vignette: 0.46, bloom: 0.35, exposure: 1.0, sky: null },
  studio: { sun: '#FFFFFF', sunPower: 2.4, sunDir: [-0.45, 0.7, 0.55], hemiSky: '#FFFFFF', hemiGround: '#9A96A8', hemi: 0.85, fill: 0.35, fillColor: '#FFFFFF', rim: 1.6, rimColor: '#C4D4FF', fog: '#E8E8EE', fogNear: 60, fogFar: 140, lift: [0.0, 0.0, 0.0], gain: [1.0, 1.0, 1.0], sat: 1.05, contrast: 1.04, vignette: 0.22, bloom: 0.1, exposure: 1.02, sky: null },
  neon: { sun: '#8A6CFF', sunPower: 0.8, sunDir: [0.4, 0.7, 0.5], hemiSky: '#5A3CB0', hemiGround: '#0A0620', hemi: 0.6, fill: 0.3, fillColor: '#FF5AD2', rim: 2.0, rimColor: '#38E8FF', fog: '#120A2E', fogNear: 6, fogFar: 36, lift: [0.01, 0.0, 0.03], gain: [1.02, 0.96, 1.08], sat: 1.2, contrast: 1.12, vignette: 0.5, bloom: 0.6, exposure: 1.0, sky: 'night' },
  underwater: { sun: '#C5F6F0', sunPower: 1.5, sunDir: [-0.2, 0.95, 0.2], hemiSky: '#A5E8EA', hemiGround: '#3A7F86', hemi: 1.05, fill: 0.32, fillColor: '#CFFBF7', rim: 0.5, rimColor: '#BDF8FF', fog: '#1F7896', fogNear: 1.4, fogFar: 16, lift: [0.0, 0.02, 0.03], gain: [0.9, 1.0, 1.02], sat: 1.05, contrast: 1.04, vignette: 0.45, bloom: 0.3, exposure: 1.0, sky: null },
  cave: { sun: '#FFB870', sunPower: 0.5, sunDir: [0.3, 0.9, 0.3], hemiSky: '#4A4050', hemiGround: '#1A1612', hemi: 0.45, fill: 0.35, fillColor: '#FFC890', rim: 0.8, rimColor: '#FF9A4A', fog: '#120E0C', fogNear: 3, fogFar: 22, lift: [0.0, 0.0, 0.0], gain: [1.05, 0.97, 0.88], sat: 1.05, contrast: 1.14, vignette: 0.55, bloom: 0.4, exposure: 1.0, sky: null },
};

export interface LightRig {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fill: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
  /** Light a frame: the preset, what the camera looks at and where it stands. reach = how wide the shadows go (world). */
  apply(p: LightPreset, at: THREE.Vector3, cam: THREE.Vector3, reach?: number): void;
}

/** The shared light rig, added to the scene. scale = a person's height in this style's units. */
export function makeLightRig(scene: THREE.Scene, o: { scale: number; shadows?: boolean; mapSize?: number }): LightRig {
  const sun = new THREE.DirectionalLight('#ffffff', 1);
  if (o.shadows !== false) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(o.mapSize ?? 2048, o.mapSize ?? 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02 * o.scale;
    sun.shadow.radius = 4;
  }
  const hemi = new THREE.HemisphereLight('#ffffff', '#888888', 1);
  const fill = new THREE.DirectionalLight('#ffffff', 0.2);
  const rim = new THREE.DirectionalLight('#ffffff', 0.5);
  scene.add(sun, sun.target, hemi, fill, fill.target, rim, rim.target);
  let lastReach = -1;
  return {
    sun,
    hemi,
    fill,
    rim,
    apply(p, at, cam, reach = o.scale * 7) {
      const d = new THREE.Vector3(...p.sunDir).normalize();
      sun.color.set(p.sun);
      sun.intensity = p.sunPower;
      sun.position.copy(at).addScaledVector(d, o.scale * 12);
      sun.target.position.copy(at);
      if (sun.castShadow && reach !== lastReach) {
        const c = sun.shadow.camera;
        c.left = -reach;
        c.right = reach;
        c.top = reach;
        c.bottom = -reach;
        c.near = 0.1;
        c.far = o.scale * 40;
        c.updateProjectionMatrix();
        lastReach = reach;
      }
      hemi.color.set(p.hemiSky);
      hemi.groundColor.set(p.hemiGround);
      hemi.intensity = p.hemi;
      fill.color.set(p.fillColor);
      fill.intensity = p.fill;
      fill.position.set(cam.x, cam.y + o.scale * 0.4, cam.z);
      fill.target.position.copy(at);
      // The rim: from behind what the camera looks at, a little above.
      const back = new THREE.Vector3().subVectors(at, cam).setY(0).normalize();
      rim.color.set(p.rimColor);
      rim.intensity = p.rim;
      rim.position.copy(at).addScaledVector(back, o.scale * 3).setY(at.y + o.scale * 1.6);
      rim.target.position.copy(at);
    },
  };
}

/** Fog for a preset, at a scale. */
export function applyFog(scene: THREE.Scene, p: LightPreset, scale: number): void {
  if (!(scene.fog instanceof THREE.Fog)) scene.fog = new THREE.Fog(p.fog, p.fogNear * scale, p.fogFar * scale);
  const f = scene.fog as THREE.Fog;
  f.color.set(p.fog);
  f.near = p.fogNear * scale;
  f.far = p.fogFar * scale;
}

export interface Finish {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  grade: ShaderPass;
  ao: GTAOPass | null;
  /** The grade for a frame. look overrides parts of the preset (a style's own taste). */
  set(p: LightPreset, t: number, look?: Partial<Pick<LightPreset, 'vignette' | 'bloom' | 'sat' | 'contrast'>> & { grain?: number; mono?: boolean }): void;
  render(): void;
}

/**
 * The film finish: soft shade where things meet (AO, not when fast), glow, tone mapping, grade, vignette, grain.
 * The renderer's own tone mapping is set to neutral; the output is drawn by render().
 */
export function makeFinish(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number, o: { fast?: boolean; scale?: number } = {}): Finish {
  renderer.toneMapping = THREE.NeutralToneMapping;
  const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: o.fast ? 0 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(1);
  composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  let ao: GTAOPass | null = null;
  if (!o.fast) {
    const k = o.scale ?? 1;
    ao = new GTAOPass(scene, camera, w, h);
    skipCutoutsInAO(ao);
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 0.9;
    ao.updateGtaoMaterial({ radius: 0.25 * k, distanceExponent: 1.3, thickness: 0.35 * k, scale: 1 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 10 });
    composer.addPass(ao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.15, 0.4, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE_SHADER);
  composer.addPass(grade);
  return {
    composer,
    bloom,
    grade,
    ao,
    set(p, t, look = {}) {
      renderer.toneMappingExposure = p.exposure;
      bloom.strength = look.bloom ?? p.bloom;
      const u = grade.uniforms as Record<string, { value: unknown }>;
      (u.uLift.value as THREE.Vector3).set(...p.lift);
      (u.uGain.value as THREE.Vector3).set(...p.gain);
      u.uSat.value = look.sat ?? p.sat;
      u.uContrast.value = look.contrast ?? p.contrast;
      u.uVignette.value = look.vignette ?? p.vignette;
      u.uGrain.value = look.grain ?? (o.fast ? 0.012 : 0.022);
      u.uTime.value = t;
      u.uMono.value = look.mono ? 1 : 0;
      u.uRed.value = 0;
    },
    render() {
      composer.render();
    },
  };
}
