import * as THREE from 'three';
import { autoLook, personLook, type SceneLight, type SetDef } from '@shared/scene';
import { gltf, gltfReady, hdrReady, pictureReady } from './assets';
import { lookFiles, makePerson, posePerson, type Person } from './people';
import { buildSet, KIT_FILE, setKits, setModels, type Kit } from './sets';
import { getStage, renderFrame, setLight, SKY_FILES } from './stage';
import { perfNow } from '../../lib/perf';

// The Studio's 3D sets page: one picture of a set with three people standing on its first marks, from a few camera
// spots, redrawn whenever the set changes. It shares the reels' stage (one WebGL context for the whole app).

export type PreviewShot = 'wide' | 'full' | 'high' | 'low' | 'top';

const STAND_INS = ['m;outfit=peasant;beard;hair=simpleparted:#4A3426', 'f;outfit=peasant;hair=long:#8A5A35', 'm;skin=brown;hair=buzzed:#1A1410;outfit=plain;shirt=#3B82F6;pants=#2F3542'];
const looks = STAND_INS.map((s, i) => personLook(s, autoLook(`stand${i}`, 'studio')));
const people: Person[] = [];

/** Everything the preview of this set needs, loaded. */
export async function loadSetPreview(def: SetDef, light: SceneLight): Promise<void> {
  await Promise.all([
    ...setKits(def).map((k) => gltfReady(KIT_FILE(k))),
    ...setModels(def).map((m) => gltfReady(m).catch(() => undefined)),
    ...looks.flatMap(lookFiles).map(gltfReady),
    ...(def.studio ? [] : [hdrReady(SKY_FILES(light)[0]), pictureReady(SKY_FILES(light)[1])]),
  ]);
}

/** Load one kit (for its piece names). */
export const loadKit = (k: Kit): Promise<void> => gltfReady(KIT_FILE(k));

/** The names of a kit's pieces, once it has loaded. */
export function kitPieces(k: Kit): string[] {
  const g = gltf(KIT_FILE(k));
  if (!g) return [];
  return g.scene.children.map((c) => c.name.replace(/\.\d{3}$/, '')).filter(Boolean).sort();
}

let built: { key: string; group: THREE.Group } | null = null;

/** Draw the set into the stage and return its canvas (1080x1920), or null while something is loading. */
export function previewSet(def: SetDef, opts: { shot: PreviewShot; turn: number; light: SceneLight; t?: number }): HTMLCanvasElement | null {
  const st = getStage(perfNow().fast3d);
  const key = JSON.stringify(def);
  if (!built || built.key !== key) {
    const g = buildSet(def);
    if (!g) return null;
    built = { key, group: g };
  }
  st.world.clear();
  st.world.add(built.group);
  st.cast.clear();
  const marks = Object.values(def.marks);
  for (let i = 0; i < Math.min(3, marks.length); i++) {
    people[i] ??= makePerson(looks[i])!;
    const p = people[i];
    if (!p) return null;
    const [x, z, yaw] = marks[i];
    p.root.position.set(x, 0, z);
    p.root.rotation.y = (yaw * Math.PI) / 180;
    st.cast.add(p.root);
    posePerson(p, [{ move: i === 0 ? 'talk' : i === 1 ? 'idle' : 'arms', time: (opts.t ?? 0.6) + i * 1.3, weight: 1 }]);
  }
  setLight(st, opts.light, { studio: def.studio, yaw: def.skyYaw, lamp: [def.center[0] + 1.5, 3.2, def.center[1] + 2.5] });
  const [cx, cz] = def.center;
  const turn = (opts.turn * Math.PI) / 180;
  const around = (dist: number, y: number): THREE.Vector3 => new THREE.Vector3(cx + Math.sin(turn) * dist, y, cz + Math.cos(turn) * dist);
  const shots: Record<PreviewShot, { pos: THREE.Vector3; at: THREE.Vector3; fov: number }> = {
    wide: { pos: around(def.wide, 3.2), at: new THREE.Vector3(cx, 2.2, cz - 3), fov: 50 },
    full: { pos: around(6.5, 1.9), at: new THREE.Vector3(cx, 1.1, cz), fov: 45 },
    high: { pos: around(14, 13), at: new THREE.Vector3(cx, 0.4, cz - 2), fov: 45 },
    low: { pos: around(3.4, 0.4), at: new THREE.Vector3(cx, 1.8, cz), fov: 55 },
    top: { pos: new THREE.Vector3(cx, 60, cz + 0.01), at: new THREE.Vector3(cx, 0, cz), fov: 50 },
  };
  const s = shots[opts.shot];
  return renderFrame(st, { pos: s.pos, at: s.at, fov: s.fov, roll: 0, dof: false }, { grade: opts.light === 'night' ? 'cold' : 'film', t: opts.t ?? 0 });
}
