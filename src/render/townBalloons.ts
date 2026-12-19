import * as THREE from 'three';
import { hash } from './blox3d';
import type { Batch, Tex } from './town3d';
import type { World, WorldKit } from './townWorlds';

// The balloon world (2026-12-11, the user's idea): everyone is born with a balloon, and one day it fills and carries
// them up into the sky, where the twist is waiting: a city hanging upside down from the top of the sky, where they
// all live. Three places: the town on the ground (balloons), the open sky between the two (sky) and the city itself
// (upside), whose people stand on its streets the right way up while the ground town hangs over them.
// Same rules as every world: the camera stands on the +z side looking towards -z, the people at the spot (y 0).

/** How high the other town is, seen from either one (far enough to be small, near enough to read). */
export const GAP = 300;

type Fill = (b: Batch, flat: Batch, extra: THREE.Object3D[]) => ((t: number) => void) | void;
const make = (k: WorldKit, fill: Fill): World => {
  const b = k.batch();
  const flat = k.batch();
  const extra: THREE.Object3D[] = [];
  const tick = fill(b, flat, extra) ?? undefined;
  const g = new THREE.Group();
  g.add(b.done(true), flat.done(false), ...extra);
  return { g, tick };
};

export const TONES = ['#E5484D', '#F5C518', '#3B82F6', '#22B8A6', '#F472B6', '#A855F7', '#F97316', '#84CC16'];

/** A balloon on a string from (x, y, z), `up` above it. */
export function balloon(b: Batch, k: WorldKit, x: number, y: number, z: number, up: number, seed: number, r = 0.5): void {
  const tone = k.mat(TONES[Math.floor(hash(seed) * TONES.length)], 0.22);
  b.add(new THREE.SphereGeometry(r, 16, 12), tone, x + (hash(seed + 1) - 0.5) * 0.6, y + up + r, z + (hash(seed + 2) - 0.5) * 0.6, 0, 0, 0, 1, 1.18, 1);
  b.cyl(0.015, 0.015, up, 3, k.mat('#F4F1EA', 0.8), x, y + up / 2, z);
}

/** A tower block: a body, rows of windows on its front and sides, a roof edge. */
export function tower(b: Batch, k: WorldKit, x: number, z: number, w: number, d: number, h: number, wall: Tex, color: string, seed: number): void {
  b.tbox(w, h, d, k.tmat(wall, color), k.per[wall], x, h / 2, z);
  b.box(w + 0.4, 0.5, d + 0.4, k.mat('#5A5E66', 0.7), x, h + 0.25, z);
  const dark = k.mat('#7FA9CC', 0.2, 0.2);
  const cols = Math.max(2, Math.floor(w / 2.4));
  const rows = Math.floor((h - 2) / 3.2);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const wx = x - w / 2 + (c + 0.5) * (w / cols);
      const lit = hash(seed * 31 + r * 7 + c) > 0.55 ? k.glassLit : dark;
      b.box(1.2, 1.7, 0.08, lit, wx, 2.2 + r * 3.2, z + d / 2 + 0.04);
    }
  const scols = Math.max(2, Math.floor(d / 2.4));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < scols; c++)
      for (const s of [-1, 1]) {
        const wz = z - d / 2 + (c + 0.5) * (d / scols);
        b.box(0.08, 1.7, 1.2, hash(seed * 17 + r * 5 + c + s) > 0.55 ? k.glassLit : dark, x + s * (w / 2 + 0.04), 2.2 + r * 3.2, wz);
      }
}

/** A city block: towers of different heights around a street running towards the camera. */
export function city(b: Batch, k: WorldKit, X: number, seed: number, near = 12): void {
  const walls: Array<[Tex, string]> = [
    ['concrete', '#C9C4BA'],
    ['brick', '#B5674A'],
    ['concrete', '#9FB0C2'],
    ['brick', '#8E5A44'],
    ['concrete', '#E3DED3'],
    ['siding', '#D9CBB0'],
  ];
  let n = 0;
  for (const side of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const w = 8 + hash(seed + i * 3 + side) * 6;
      const d = 8 + hash(seed + i * 5 + side) * 5;
      const h = 14 + hash(seed + i * 7 + side) * (i < 2 ? 18 : 46);
      const [wall, color] = walls[(seed + n++) % walls.length];
      tower(b, k, X + side * (near + w / 2 + hash(i) * 2), 6 - i * 16 - d / 2, w, d, h, wall, color, seed + n);
    }
  // Towers further out on both sides, for the skyline.
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const [wall, color] = walls[(seed + i) % walls.length];
    tower(b, k, X + side * (40 + hash(seed + i) * 60), -20 - hash(seed + i * 2) * 140, 10 + hash(i) * 8, 10, 24 + hash(i + 3) * 60, wall, color, seed + 50 + i);
  }
}

/** The street the city's people walk on, with pavements and lamps. */
export function street(flat: Batch, b: Batch, k: WorldKit, X: number, len: number): void {
  flat.tbox(16, 0.05, len, k.tmat('asphalt', '#4E5158'), k.per.asphalt, X, 0.02, 10 - len / 2);
  for (const s of [-1, 1]) flat.tbox(5, 0.22, len, k.tmat('concrete', '#BDB8AE'), k.per.concrete, X + s * 10.5, 0.11, 10 - len / 2);
  for (let z = 4; z > 10 - len; z -= 6) flat.box(0.25, 0.06, 2.6, k.mat('#F4F1EA', 0.8), X, 0.06, z);
  for (let z = 2; z > -120; z -= 22) for (const s of [-1, 1]) k.lampPost(b, X + s * 9, z);
}

/** A ground town seen from far off: a slab of land with a lawn, houses, trees and a rock underside. */
export function landSlab(k: WorldKit, X: number, seed: number): THREE.Group {
  const b = k.batch();
  b.tbox(300, 18, 300, k.tmat('rock', '#857F75'), k.per.rock, X, -9.1, -60);
  b.tbox(300, 0.3, 300, k.tmat('grass', '#6FA356'), k.per.grass, X, 0.05, -60);
  const colors = [['#F2A7A0', '#2F6F7A'], ['#8FD3C8', '#3A4A6A'], ['#F1D98A', '#7A4B6E'], ['#C8B5E8', '#3F3A6A'], ['#F4F1EA', '#8A3B2E']];
  for (let i = 0; i < 36; i++) {
    const [color, roof] = colors[(seed + i) % colors.length];
    const hx = X - 120 + (i % 9) * 30 + hash(seed + i) * 8;
    const hz = 50 - Math.floor(i / 9) * 50 - hash(seed + i * 3) * 10;
    k.house(b, hx, hz, { w: 8, d: 7, floors: 1 + (i % 2), wall: 'siding', color, roof, door: '#2F5F94' });
    k.tree(b, hx + 9, hz - 4, 1.2, seed + i);
  }
  return b.done(true);
}

/** Clouds drifting at all heights around a place in the open sky. */
export function cloudsAround(b: Batch, k: WorldKit, X: number, seed: number, y0: number, y1: number, n: number): void {
  const white = k.mat('#FFFFFF', 1);
  for (let i = 0; i < n; i++) {
    const dx = (hash(seed + i) - 0.5) * 420;
    const dz = 30 - hash(seed + i * 3) * 380;
    if (Math.abs(dx) < 16 && dz > -30) continue;
    const r = 8 + hash(seed + i * 7) * 16;
    const y = y0 + hash(seed + i * 11) * (y1 - y0);
    for (let j = 0; j < 4; j++) b.add(new THREE.SphereGeometry(r * (0.6 + hash(i + j) * 0.5), 12, 8), white, X + dx + (j - 1.5) * r * 0.7, y + hash(j + i) * r * 0.3, dz + (hash(j * 3 + i) - 0.5) * r * 0.6, 0, 0, 0, 1, 0.62, 1);
  }
}

/** The upside-down city as the ground town sees it: hanging from the top of the sky, its towers pointing down. */
export function cityOverhead(k: WorldKit, extra: THREE.Object3D[], X: number, seed: number, height: number): void {
  const b = k.batch();
  const flat = k.batch();
  street(flat, b, k, X, 200);
  city(b, k, X, seed, 12);
  b.tbox(320, 30, 320, k.tmat('rock', '#7E786E'), k.per.rock, X, -15.2, -60);
  const g = new THREE.Group();
  g.add(b.done(true), flat.done(false));
  g.rotation.z = Math.PI;
  g.position.set(2 * X, height, 0);
  extra.push(g);
}

/** The ground town as the upside-down city sees it: hanging over their heads. */
export function townOverhead(k: WorldKit, extra: THREE.Object3D[], X: number, seed: number, height: number): void {
  const g = new THREE.Group();
  g.add(landSlab(k, X, seed));
  g.rotation.z = Math.PI;
  g.position.set(2 * X, height, 0);
  extra.push(g);
}

export const BALLOON_WORLDS: Record<'balloons' | 'sky' | 'upside', (k: WorldKit, X: number) => World> = {
  // The town on the ground: a square full of balloons, the upside-down city far overhead.
  balloons: (k, X) =>
    make(k, (b, flat, extra) => {
      flat.tbox(760, 0.04, 760, k.tmat('grass', '#6FA356'), k.per.grass, X, -0.02, -60);
      flat.tbox(26, 0.05, 20, k.tmat('cobble', '#B9B2A4'), k.per.cobble, X, 0.035, -4);
      const houses: Array<[number, number, string, string, string, Tex]> = [
        [-16, -12, '#F2A7A0', '#2F6F7A', '#2F5F94', 'siding'],
        [-5, -15, '#F1D98A', '#7A4B6E', '#2F7D4F', 'siding'],
        [6, -15, '#8FD3C8', '#3A4A6A', '#D8452E', 'planks'],
        [17, -12, '#D7A17E', '#3A4A6A', '#2F5F94', 'brick'],
      ];
      for (const [dx, front, color, roof, door, wall] of houses) k.house(b, X + dx, front, { w: 8.4, d: 7, floors: 2, wall, color, roof, door, shutters: '#F4F1EA', porch: dx === -16 });
      // A fence along the front of the houses with a balloon tied to every post.
      const post = k.tmat('planks', '#F4F1EA');
      for (let i = 0; i < 22; i++) {
        const x = X - 21 + i * 2;
        b.box(0.18, 1.1, 0.18, post, x, 0.55, -10);
        if (i % 2 === 0) balloon(b, k, x, 1.1, -10, 1.6 + hash(i) * 1.4, i * 3.3);
      }
      b.box(42, 0.12, 0.08, post, X, 0.9, -10);
      // A balloon stall: a cart heaped with balloons.
      b.tbox(3.6, 1, 1.8, k.tmat('planks', '#B5462E'), k.per.planks, X + 14, 0.8, -3);
      for (let i = 0; i < 16; i++) balloon(b, k, X + 13 + hash(i) * 2, 1.3, -3.6 + hash(i + 4) * 1.2, 1.8 + hash(i + 8) * 2.6, 40 + i * 1.7, 0.42);
      // Bunting over the square, lamps, a tree, a bench.
      for (let i = 0; i < 18; i++) b.add(new THREE.ConeGeometry(0.28, 0.5, 3), k.mat(TONES[i % TONES.length], 0.7), X - 17 + i * 2, 5.6 - Math.sin((i / 17) * Math.PI) * 0.9, -8, Math.PI, 0, 0);
      k.lampPost(b, X - 8, -6);
      k.lampPost(b, X + 8, -6);
      k.tree(b, X - 22, -2, 1.1, 3);
      k.tree(b, X + 22, -4, 1, 5);
      // A few balloons that got away, rising.
      for (let i = 0; i < 9; i++) balloon(b, k, X - 30 + hash(i * 3) * 60, 14 + hash(i * 5) * 40, -30 - hash(i * 7) * 60, 1.2, 70 + i);
      cityOverhead(k, extra, X, 9, GAP);
      cloudsAround(b, k, X, 3, 120, GAP - 60, 26);
    }),

  // The open sky: nothing underfoot, clouds all round, the town far below and the city far above.
  sky: (k, X) =>
    make(k, (b, _flat, extra) => {
      cloudsAround(b, k, X, 11, -90, 120, 70);
      const below = new THREE.Group();
      below.add(landSlab(k, X, 21));
      below.position.y = -GAP * 0.55;
      extra.push(below);
      cityOverhead(k, extra, X, 9, GAP * 0.55);
      for (let i = 0; i < 14; i++) balloon(b, k, X - 40 + hash(i * 3) * 80, -30 + hash(i * 5) * 70, -20 - hash(i * 7) * 90, 1.2, 90 + i, 0.7);
    }),

  // The upside-down city, from its own streets: towers, lamps, the street's end open to the sky, and the ground
  // town hanging overhead.
  upside: (k, X) =>
    make(k, (b, flat, extra) => {
      street(flat, b, k, X, 200);
      city(b, k, X, 17, 13);
      // Where the street ends, a railing, and then nothing: the sky, with the ground town in it.
      b.box(32, 1.1, 0.2, k.mat('#3A3D44', 0.5, 0.4), X, 0.55, 12);
      for (let x = -15; x <= 15; x += 1.5) b.box(0.08, 1.1, 0.08, k.mat('#3A3D44', 0.5, 0.4), X + x, 0.55, 12);
      b.tbox(320, 30, 300, k.tmat('rock', '#7E786E'), k.per.rock, X, -15.1, -138);
      // Balloons tied along the railing: how everyone got here.
      for (let i = 0; i < 12; i++) balloon(b, k, X - 14 + i * 2.5, 1.1, 12, 1.2 + hash(i) * 1.8, 120 + i, 0.45);
      townOverhead(k, extra, X, 33, GAP);
      cloudsAround(b, k, X, 23, -140, -20, 30);
    }),
};
