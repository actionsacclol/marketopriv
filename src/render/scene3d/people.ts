import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gltf } from './assets';
import { SCENE_MOVES, type PersonLook, type SceneMove } from '@shared/scene';

// People: a rigged body (male or female), hair, eyebrows, and an outfit (a modelled one, or clothes painted on the
// body), all moved by one skeleton. Every animation in the library is made for that skeleton, so anyone can do any
// move. Bodies and clothes: Quaternius' Universal Base Characters and Modular Character Outfits (CC0); moves:
// Universal Animation Library 1 + 2 (CC0).

const ANIM_FILES = ['people/anims_1.glb', 'people/anims_2.glb'];
export const PEOPLE_FILES = ['people/body_m.glb', 'people/body_f.glb', ...ANIM_FILES];

/** Every file someone with this look needs. */
export function lookFiles(l: PersonLook): string[] {
  const out = [`people/body_${l.body}.glb`, ...ANIM_FILES];
  if (l.hair !== 'none') out.push(`people/hair_${l.hair}.glb`);
  if (l.beard) out.push('people/hair_beard.glb');
  if (l.outfit !== 'plain') out.push(`people/outfit_${l.body === 'f' ? 'female' : 'male'}_${l.outfit}.glb`);
  return out;
}

let clips: Map<string, THREE.AnimationClip> | null = null;

/** The animation library by clip name, once both files are in. Position tracks are dropped except the hips'. */
function library(): Map<string, THREE.AnimationClip> | null {
  if (clips) return clips;
  const files = ANIM_FILES.map((f) => gltf(f));
  if (files.some((f) => !f)) return null;
  const out = new Map<string, THREE.AnimationClip>();
  for (const g of files) {
    for (const c of g!.animations) {
      // Only the bones the bodies have (the libraries add finger-tip and toe-tip leaves and their armature object).
      const tracks = c.tracks.filter((t) => {
        const bone = t.name.slice(0, t.name.lastIndexOf('.'));
        if (/_(?:end|leaf)(?:_[lr])?$|^(?:Rig|Armature)$/.test(bone)) return false;
        return !t.name.endsWith('.scale') && (!t.name.endsWith('.position') || bone === 'pelvis');
      });
      out.set(c.name, new THREE.AnimationClip(c.name, c.duration, tracks));
    }
  }
  clips = out;
  return out;
}

export interface Person {
  root: THREE.Group;
  /** The body's own scene (holds the armature). */
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  bones: Map<string, THREE.Bone>;
  /** Rest-pose local rotations, for the hand-made gestures. */
  rest: Map<string, THREE.Quaternion>;
  height: number;
  look: PersonLook;
  key: string;
}

const lookKey = (l: PersonLook): string => JSON.stringify(l);

// ── Clothes painted on the body (when there is no modelled outfit) ───────────
// The body is in a T-pose at bind time, 1.8 m tall: heights and widths there say what is torso, arm and leg.
function paintClothes(mat: THREE.MeshStandardMaterial, l: PersonLook): THREE.MeshStandardMaterial {
  const m = mat.clone();
  const shirt = new THREE.Color(l.shirt);
  const pants = new THREE.Color(l.pants);
  const shoes = new THREE.Color(l.shoes);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uShirt = { value: shirt };
    sh.uniforms.uPants = { value: pants };
    sh.uniforms.uShoes = { value: shoes };
    sh.uniforms.uSleeve = { value: l.sleeves === 'long' ? 0.82 : 0.2 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBind;\nuniform vec3 uShirt; uniform vec3 uPants; uniform vec3 uShoes; uniform float uSleeve;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float ax = abs(vBind.x);
        float y = vBind.y;
        // 0 = skin, 1 = shirt, 2 = pants, 3 = shoes
        float cloth = 0.0;
        // A crew neck: the collar dips a little at the front.
        float collar = 1.52 - smoothstep(0.0, 0.09, 0.09 - ax) * 0.05 - (vBind.z > 0.0 ? 0.02 : 0.0);
        if (y < 0.085) cloth = 3.0;
        else if (y < 0.98 && ax < 0.3) cloth = 2.0;
        else if (y < collar && ax < 0.2) cloth = 1.0;
        else if (y > 1.28 && y < 1.6 && ax >= 0.16 && ax < 0.18 + uSleeve) cloth = 1.0;
        if (cloth > 0.5) {
          vec3 c = cloth < 1.5 ? uShirt : cloth < 2.5 ? uPants : uShoes;
          // Keep the body's shading but not its skin tone: a cloth colour with a little of the texture's light and dark.
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = c * mix(0.78, 1.12, clamp(lum * 1.6, 0.0, 1.0));
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (cloth > 0.5) roughnessFactor = max(roughnessFactor, 0.88);')
      // Cloth hides the body's muscle detail: the normal map is mostly turned off under it.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (cloth > 0.5) normal = normalize(mix(normal, nonPerturbedNormal, 0.9));');
  };
  m.customProgramCacheKey = () => `paint:${l.sleeves}`;
  return m;
}

/** Skin tone: the body texture times a tint (light keeps the texture as it is). */
const SKIN_TINT: Record<string, string> = { light: '#FFFFFF', tan: '#E8C3A0', brown: '#B07A55', dark: '#6E4A35' };

function styleBody(obj: THREE.Object3D, l: PersonLook): void {
  obj.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh && !(mesh as unknown as THREE.Mesh).isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat?.isMeshStandardMaterial) return;
    const name = mat.name.toLowerCase();
    if (name.includes('superhero')) {
      const m = l.outfit === 'plain' ? paintClothes(mat, l) : mat.clone();
      m.color = new THREE.Color(SKIN_TINT[l.skin] ?? l.skin);
      mesh.material = m;
    } else if (name.includes('hair')) {
      const m = mat.clone();
      m.color = new THREE.Color(l.hairColor);
      mesh.material = m;
    }
  });
}

/** Put a part (hair, an outfit) on the body: its skinned meshes follow the body's bones by name. */
function attach(person: THREE.Object3D, bones: Map<string, THREE.Bone>, file: string, l: PersonLook, tint?: string): void {
  const g = gltf(file);
  if (!g) return;
  const part = cloneSkinned(g.scene);
  part.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const mine = mesh.skeleton.bones.map((b) => bones.get(b.name) ?? b);
    mesh.bind(new THREE.Skeleton(mine, mesh.skeleton.boneInverses), mesh.bindMatrix);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (tint) {
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      m.color = new THREE.Color(tint);
      mesh.material = m;
    }
    // A modelled outfit's "Size" shape fits it over a heavier body: the base bodies need none of it.
    if (mesh.morphTargetInfluences) mesh.morphTargetInfluences.fill(0);
  });
  // The part's own armature stays in the tree, unused (its meshes now ride the body's bones).
  person.add(part);
  void l;
}

/** Hide the body where a modelled outfit covers it, so it never pokes through the cloth when it bends. */
function hideUnderOutfit(body: THREE.Object3D): void {
  body.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (!mesh.isSkinnedMesh || !mat?.name.toLowerCase().includes('superhero')) return;
    const m = mat;
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position;');
      // Keep the head, the neck, the hands and forearms: the rest is under the clothes.
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBind;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vBind.y < 1.5 && abs(vBind.x) < 0.62) discard;');
    };
    m.customProgramCacheKey = () => 'under-outfit';
  });
}

/** A person with this look, or null while their files load. */
export function makePerson(l: PersonLook): Person | null {
  const files = lookFiles(l);
  const loaded = files.map((f) => gltf(f));
  if (loaded.some((g) => !g) || !library()) return null;
  const root = new THREE.Group();
  const body = cloneSkinned(loaded[0]!.scene);
  root.add(body);
  styleBody(body, l);
  const bones = new Map<string, THREE.Bone>();
  body.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
  });
  if (l.hair !== 'none') attach(root, bones, `people/hair_${l.hair}.glb`, l, l.hairColor);
  if (l.beard) attach(root, bones, 'people/hair_beard.glb', l, l.hairColor);
  if (l.outfit !== 'plain') {
    attach(root, bones, `people/outfit_${l.body === 'f' ? 'female' : 'male'}_${l.outfit}.glb`, l);
    hideUnderOutfit(body);
  }
  const rest = new Map<string, THREE.Quaternion>();
  for (const [n, b] of bones) rest.set(n, b.quaternion.clone());
  root.scale.setScalar(l.scale);
  const mixer = new THREE.AnimationMixer(body);
  return { root, body, mixer, bones, rest, height: 1.8 * l.scale, look: l, key: lookKey(l) };
}

// ── Moves ────────────────────────────────────────────────────────────────────
export interface Layer {
  move: SceneMove;
  /** Seconds into the move. */
  time: number;
  weight: number;
}

/** Pose someone for this frame: the moves' clips at their times, blended by weight. Deterministic (no clock). */
export function posePerson(p: Person, layers: Layer[]): void {
  const lib = library();
  if (!lib) return;
  p.mixer.stopAllAction();
  let total = 0;
  const used: Array<{ action: THREE.AnimationAction; weight: number }> = [];
  for (const layer of layers) {
    const spec = SCENE_MOVES[layer.move];
    const clip = lib.get(spec.clip);
    if (!clip || layer.weight <= 0.001) continue;
    const action = p.mixer.clipAction(clip);
    action.enabled = true;
    action.setLoop(spec.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = true;
    action.timeScale = 1;
    const len = clip.duration;
    const t = Math.max(0, layer.time * (spec.speed ?? 1) + (spec.from ?? 0));
    action.time = spec.loop ? t % len : Math.min(t, len - 0.001);
    action.play();
    used.push({ action, weight: layer.weight });
    total += layer.weight;
  }
  for (const u of used) u.action.setEffectiveWeight(u.weight / (total || 1));
  p.mixer.update(0);
  gesture(p, layers);
}

// Moves the library has no clip for, made over the clip underneath (idle): each arm bone is aimed at a direction
// in the body's own space (x = their left, y = up, z = forward), so it works the same on both sides of the rig
// whatever way its bones are turned.
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const qp = new THREE.Quaternion();
const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const vd = new THREE.Vector3();
const CHILD: Record<string, string> = { upperarm_r: 'lowerarm_r', upperarm_l: 'lowerarm_l', lowerarm_r: 'hand_r', lowerarm_l: 'hand_l', neck_01: 'Head' };

function aim(p: Person, name: string, dir: [number, number, number], k: number): void {
  const b = p.bones.get(name);
  const c = p.bones.get(CHILD[name]);
  if (!b || !c || k <= 0 || !b.parent) return;
  b.updateWorldMatrix(true, true);
  b.getWorldPosition(va);
  c.getWorldPosition(vb);
  const now = vb.sub(va).normalize();
  p.root.getWorldQuaternion(qp);
  const want = vd.set(...dir).normalize().applyQuaternion(qp);
  b.getWorldQuaternion(qa);
  qb.setFromUnitVectors(now, want).multiply(qa);
  b.parent.getWorldQuaternion(qp).invert();
  qb.premultiply(qp);
  b.quaternion.slerp(qb, k);
  b.updateWorldMatrix(false, true);
}

function turnHead(p: Person, yaw: number, pitch: number, k: number): void {
  const b = p.bones.get('Head');
  if (!b || k <= 0) return;
  // The head's own axes differ from the body's: turn it about the body's up and side axes, in world space.
  b.getWorldQuaternion(qa);
  p.root.getWorldQuaternion(qp);
  const up = vd.set(0, 1, 0).applyQuaternion(qp);
  const side = va.set(1, 0, 0).applyQuaternion(qp);
  qb.setFromAxisAngle(up, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(side, pitch)).multiply(qa);
  b.parent!.getWorldQuaternion(qp).invert();
  qb.premultiply(qp);
  b.quaternion.slerp(qb, k);
}

function gesture(p: Person, layers: Layer[]): void {
  p.root.updateMatrixWorld(true);
  for (const l of layers) {
    const g = SCENE_MOVES[l.move].gesture;
    if (!g || l.weight <= 0.01) continue;
    const k = l.weight;
    const t = l.time;
    const wob = Math.sin(t * 8);
    // Their right is -x.
    if (g === 'wave') {
      aim(p, 'upperarm_r', [-0.75, 0.55, 0.25], k);
      aim(p, 'lowerarm_r', [-0.25 + wob * 0.45, 1, 0.15], k);
    } else if (g === 'point') {
      aim(p, 'upperarm_r', [-0.2, 0.12, 1], k);
      aim(p, 'lowerarm_r', [-0.1, 0.12, 1], k);
    } else if (g === 'cheer') {
      aim(p, 'upperarm_r', [-0.55, 0.85, 0.12], k);
      aim(p, 'upperarm_l', [0.55, 0.85, 0.12], k);
      aim(p, 'lowerarm_r', [-0.35 - wob * 0.1, 1, 0.1], k);
      aim(p, 'lowerarm_l', [0.35 + wob * 0.1, 1, 0.1], k);
    } else if (g === 'handsup') {
      aim(p, 'upperarm_r', [-0.9, 0.2, 0.35], k);
      aim(p, 'upperarm_l', [0.9, 0.2, 0.35], k);
      aim(p, 'lowerarm_r', [-0.15, 1, 0.2], k);
      aim(p, 'lowerarm_l', [0.15, 1, 0.2], k);
    } else if (g === 'facepalm') {
      aim(p, 'upperarm_r', [-0.3, -0.35, 0.9], k);
      aim(p, 'lowerarm_r', [0.35, 0.85, 0.2], k);
      turnHead(p, 0, 0.3, k);
    } else if (g === 'shrug') {
      aim(p, 'upperarm_r', [-0.3, -0.92, 0.1], k);
      aim(p, 'upperarm_l', [0.3, -0.92, 0.1], k);
      aim(p, 'lowerarm_r', [-0.55, 0.2, 0.8], k);
      aim(p, 'lowerarm_l', [0.55, 0.2, 0.8], k);
    } else if (g === 'look') {
      turnHead(p, 0.75 * Math.sin(t * 1.3), 0, k);
    }
  }
}

/** Where a bone is in the world (the head, a hand) after posing. */
export function boneWorld(p: Person, name: string, out = new THREE.Vector3()): THREE.Vector3 {
  const b = p.bones.get(name);
  if (!b) return out.setFromMatrixPosition(p.root.matrixWorld);
  p.root.updateMatrixWorld(true);
  return b.getWorldPosition(out);
}
