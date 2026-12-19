import * as THREE from 'three';
import type { HistObject, TownLandmark } from '@shared/town';
import { histObject } from './histObjects';
import { landmark } from './landmarks';

/** How much ground a thing takes up (2026-12-14, the user: "make sure characters dont cut into buildings and such"):
 *  half its width (x) and half its depth (z) as built (facing +z), and where that box sits off its origin. Only what
 *  stands on the ground counts: a roof's eaves, sails or a crane arm overhead do not stop anyone, and nor do flat
 *  things lying on it (a rug, a pad of snow, a mill race), which are walked over. */
export interface Foot {
  hw: number;
  hd: number;
  cx: number;
  cz: number;
  /** How tall it stands. */
  h: number;
}

const cache = new Map<string, Foot>();

function measure(g: THREE.Object3D): Foot {
  g.updateMatrixWorld(true);
  const all = new THREE.Box3();
  const one = new THREE.Box3();
  let h = 1;
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    one.setFromObject(m);
    if (!one.isEmpty()) h = Math.max(h, one.max.y);
    if (one.isEmpty() || one.min.y > 1.2 || one.max.y - one.min.y < 0.15) return;
    all.union(one);
  });
  if (all.isEmpty()) return { hw: 0.5, hd: 0.5, cx: 0, cz: 0, h };
  return { hw: (all.max.x - all.min.x) / 2, hd: (all.max.z - all.min.z) / 2, cx: (all.max.x + all.min.x) / 2, cz: (all.max.z + all.min.z) / 2, h };
}

function dispose(g: THREE.Object3D): void {
  g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
}

export function landmarkFoot(kind: TownLandmark): Foot {
  const key = `lm:${kind}`;
  let f = cache.get(key);
  if (!f) {
    const g = landmark(kind, 3);
    f = measure(g);
    dispose(g);
    cache.set(key, f);
  }
  return f;
}

export function histObjectFoot(kind: HistObject): Foot {
  const key = `obj:${kind}`;
  let f = cache.get(key);
  if (!f) {
    const g = histObject(kind, kind.length);
    f = measure(g);
    dispose(g);
    cache.set(key, f);
  }
  return f;
}

/** A ground box in the place's own coordinates (x0 < x1, z0 < z1). */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** The box a footprint covers once the thing stands at (x, z) turned yaw degrees about y. */
export function footRect(f: Foot, x: number, z: number, yaw: number): Rect {
  const a = (yaw * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  // The centre offset turns with it (three.js turns +x toward -z for a positive yaw).
  const ox = f.cx * c + f.cz * s;
  const oz = -f.cx * s + f.cz * c;
  const hx = Math.abs(c) * f.hw + Math.abs(s) * f.hd;
  const hz = Math.abs(s) * f.hw + Math.abs(c) * f.hd;
  return { x0: x + ox - hx, x1: x + ox + hx, z0: z + oz - hz, z1: z + oz + hz };
}

export const grow = (r: Rect, by: number): Rect => ({ x0: r.x0 - by, x1: r.x1 + by, z0: r.z0 - by, z1: r.z1 + by });
export const inRect = (r: Rect, x: number, z: number): boolean => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
export const overlap = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
