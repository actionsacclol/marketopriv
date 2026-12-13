import * as THREE from 'three';
import { hash } from './blox3d';
import type { Batch } from './town3d';
import type { World, WorldKit } from './townWorlds';

// Worlds for true stories (made for the 2.5D style, open to every town story too): a railway valley with a steam
// train at its platform, the front line, an airfield. Same rules as the town's worlds: the camera looks towards -z,
// the people stand at the spot, and the space around it stays clear.

type Fill = (b: Batch, flat: Batch, extra: THREE.Object3D[]) => ((t: number) => void) | void;

function make(k: WorldKit, fill: Fill): World {
  const b = k.batch();
  const flat = k.batch();
  const extra: THREE.Object3D[] = [];
  const tick = fill(b, flat, extra) ?? undefined;
  const g = new THREE.Group();
  g.add(b.done(true), flat.done(false), ...extra);
  return { g, tick };
}

const hills = (b: Batch, k: WorldKit, x: number, colors: string[], at: Array<[number, number, number]>, flatness = 0.7): void =>
  at.forEach(([dx, dz, r], i) => b.add(new THREE.SphereGeometry(r, 18, 10), k.mat(colors[i % colors.length], 0.98), x + dx, -r * 0.42, dz, 0, 0, 0, 1, flatness, 1));

/** A soft round tree in autumn colours (or green), the low-poly kind. */
function softTree(b: Batch, k: WorldKit, x: number, z: number, s: number, seed: number, palette: string[]): void {
  b.cyl(0.22 * s, 0.3 * s, 2.6 * s, 7, k.mat('#5A3E2A', 0.9), x, 1.3 * s, z);
  const c = palette[Math.floor(hash(seed) * palette.length)];
  b.add(new THREE.IcosahedronGeometry(1.6 * s, 1), k.mat(c, 0.95), x, 3.3 * s, z, hash(seed + 1), hash(seed + 2), 0, 1, 1.15, 1);
  b.add(new THREE.IcosahedronGeometry(1.05 * s, 1), k.mat(palette[Math.floor(hash(seed + 3) * palette.length)], 0.95), x + 0.9 * s, 2.7 * s, z + 0.3 * s);
}

const AUTUMN = ['#E07B2E', '#E8A23A', '#C9502C', '#D9B443', '#9BAE45'];

/** Smoke puffs that rise from (x, y, z), grow and fade, on a loop. */
function smoke(extra: THREE.Object3D[], x: number, y: number, z: number, n: number, color: string, size: number, rise: number, drift: number): (t: number) => void {
  const puffs: Array<{ m: THREE.Mesh; mat: THREE.MeshStandardMaterial; off: number }> = [];
  const geo = new THREE.IcosahedronGeometry(1, 3);
  for (let i = 0; i < n; i++) {
    const mat = new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.45), roughness: 1, transparent: true, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = false;
    puffs.push({ m, mat, off: i / n });
    extra.push(m);
  }
  return (t) => {
    for (const p of puffs) {
      const u = (t * 0.32 + p.off) % 1;
      p.m.position.set(x + u * drift + Math.sin(u * 5 + p.off * 9) * 0.3, y + u * rise, z + Math.cos(u * 4 + p.off * 7) * 0.3);
      p.m.scale.setScalar(size * (0.45 + u * 1.6));
      p.mat.opacity = Math.min(1, u * 6) * (1 - u) * 0.9;
    }
  };
}

/** A steam locomotive (tender behind, front to +x) with its wheels on rails at height y. */
function locomotive(b: Batch, k: WorldKit, x: number, y: number, z: number): { chimney: [number, number, number] } {
  const BODY = k.mat('#1E2128', 0.55, 0.35);
  const RED = k.mat('#B3261E', 0.6, 0.2);
  const BRASS = k.mat('#D9AE4A', 0.35, 0.6);
  const GREEN = k.mat('#2F5D3A', 0.6, 0.2);
  const steel = k.mat('#3A3D44', 0.5, 0.5);
  // Frame and buffer beam.
  b.box(10.6, 0.55, 2.5, BODY, x, y + 1.35, z);
  b.box(0.35, 0.8, 3, RED, x + 5.4, y + 1.35, z);
  for (const s of [-1, 1]) b.cyl(0.22, 0.22, 0.5, 10, steel, x + 5.8, y + 1.45, z + s * 0.95, 0, 0, Math.PI / 2);
  // The boiler, the smokebox, the chimney, the steam dome and the sand dome.
  b.cyl(1.25, 1.25, 6.6, 22, GREEN, x + 0.9, y + 2.9, z, 0, 0, Math.PI / 2);
  for (const dx of [-1.6, 0.6, 2.8]) b.cyl(1.29, 1.29, 0.12, 22, BRASS, x + dx, y + 2.9, z, 0, 0, Math.PI / 2);
  b.cyl(1.32, 1.32, 1.3, 22, BODY, x + 4.6, y + 2.9, z, 0, 0, Math.PI / 2);
  b.cyl(1.0, 1.0, 0.1, 22, steel, x + 5.28, y + 2.9, z, 0, 0, Math.PI / 2);
  b.cyl(0.42, 0.55, 1.5, 14, BODY, x + 4.6, y + 4.6, z);
  b.cyl(0.55, 0.55, 0.16, 14, BODY, x + 4.6, y + 5.35, z);
  b.add(new THREE.SphereGeometry(0.55, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), BRASS, x + 2.3, y + 4.0, z);
  b.add(new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), GREEN, x + 0.2, y + 4.0, z);
  b.cyl(0.5, 0.5, 0.25, 14, GREEN, x + 0.2, y + 4.0, z);
  // The sand pipes down to the rail in front of the driving wheels.
  for (const s of [-1, 1]) b.cyl(0.05, 0.05, 2.6, 6, BRASS, x + 0.9, y + 2.4, z + s * 1.15, 0, 0, 0.35);
  // The headlamp.
  b.cyl(0.25, 0.25, 0.3, 10, BRASS, x + 5.45, y + 4.0, z, 0, 0, Math.PI / 2);
  b.add(new THREE.CircleGeometry(0.2, 12), k.bulbs, x + 5.61, y + 4.0, z, 0, Math.PI / 2, 0);
  // The cab.
  const cx = x - 3.6;
  b.box(2.6, 2.8, 2.9, GREEN, cx, y + 3.0, z);
  b.box(3.0, 0.18, 3.2, BODY, cx, y + 4.5, z);
  for (const s of [-1, 1]) {
    b.box(1.0, 0.9, 0.05, k.glassLit, cx + 0.3, y + 3.6, z + s * 1.46);
    b.box(2.62, 0.1, 0.06, BRASS, cx, y + 2.2, z + s * 1.46);
  }
  // Wheels: three big drivers a side, a small pair in front, the rods between them.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const wx = x + 1.8 - i * 1.95;
      b.cyl(0.9, 0.9, 0.24, 22, RED, wx, y + 0.9, z + s * 1.15, Math.PI / 2);
      b.cyl(0.22, 0.22, 0.3, 10, steel, wx, y + 0.9, z + s * 1.2, Math.PI / 2);
      for (let q = 0; q < 6; q++) b.box(0.08, 1.6, 0.06, RED, wx, y + 0.9, z + s * 1.25, 0, 0, (q * Math.PI) / 6);
    }
    b.box(4.2, 0.16, 0.08, steel, x - 0.15, y + 0.65, z + s * 1.36);
    for (const dx of [3.9, 4.9]) b.cyl(0.5, 0.5, 0.2, 16, RED, x + dx, y + 0.5, z + s * 1.0, Math.PI / 2);
    b.cyl(0.32, 0.32, 1.5, 12, BODY, x + 4.0, y + 1.3, z + s * 1.25, 0, 0, Math.PI / 2);
  }
  // The tender with its coal.
  const tx = x - 7.6;
  b.box(4.8, 2.3, 2.8, GREEN, tx, y + 2.15, z);
  b.box(4.4, 0.5, 2.4, k.mat('#141418', 0.9), tx, y + 3.4, z);
  for (let i = 0; i < 10; i++) b.add(new THREE.DodecahedronGeometry(0.32, 0), k.mat('#18181C', 0.95), tx - 1.9 + hash(i) * 3.8, y + 3.65, z - 1 + hash(i + 7) * 2);
  b.box(4.8, 0.12, 2.84, BRASS, tx, y + 2.6, z);
  for (const s of [-1, 1]) for (const dx of [-1.4, 1.4]) b.cyl(0.55, 0.55, 0.2, 16, RED, tx + dx, y + 0.55, z + s * 1.1, Math.PI / 2);
  b.box(4.8, 0.45, 2.4, BODY, tx, y + 0.95, z);
  return { chimney: [x + 4.6, y + 5.5, z] };
}

/** A passenger carriage, front to +x. */
function carriage(b: Batch, k: WorldKit, x: number, y: number, z: number, color: string): void {
  const BODY = k.mat(color, 0.6, 0.15);
  const steel = k.mat('#2A2C33', 0.6, 0.4);
  b.box(11.4, 2.9, 2.9, BODY, x, y + 2.55, z);
  b.box(11.4, 0.14, 2.94, k.mat('#E9D9A8', 0.5), x, y + 2.0, z);
  const roof = new THREE.CylinderGeometry(1.9, 1.9, 11.6, 20, 1, false, -Math.PI / 4.2, Math.PI / 2.1);
  b.add(roof, k.mat('#5A5E66', 0.8), x, y + 2.75, z, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) b.box(1.05, 0.95, 0.05, k.glassLit, x - 4.6 + i * 1.53, y + 2.95, z + s * 1.46);
  for (const dx of [-3.8, 3.8]) {
    b.box(2.6, 0.5, 2.2, steel, x + dx, y + 0.85, z);
    for (const s of [-1, 1]) for (const ex of [-0.8, 0.8]) b.cyl(0.45, 0.45, 0.18, 14, steel, x + dx + ex, y + 0.45, z + s * 1.0, Math.PI / 2);
  }
  b.box(0.3, 2.2, 1.6, steel, x + 5.85, y + 2.2, z);
}

/** Rails along x at height y (sleepers under them), from x0 to x1. */
function track(b: Batch, flat: Batch, k: WorldKit, x0: number, x1: number, y: number, z: number): void {
  const len = x1 - x0;
  const mid = (x0 + x1) / 2;
  flat.tbox(len, 0.3, 4.2, k.tmat('dirt', '#8A8278'), k.per.dirt, mid, y - 0.15, z);
  const sleeper = k.tmat('planks', '#6B4E36');
  for (let x = x0; x < x1; x += 1.15) b.box(0.42, 0.18, 3.0, sleeper, x, y + 0.09, z);
  const rail = k.mat('#8D9097', 0.35, 0.8);
  for (const s of [-1, 1]) b.box(len, 0.16, 0.12, rail, mid, y + 0.26, z + s * 1.0);
}

export const FLAT_WORLDS = {
  // A railway valley: a sunken track along the platform, a steam train standing at it, a little station, autumn hills.
  rail: (k: WorldKit, X: number): World =>
    make(k, (b, flat, extra) => {
      const TY = -1.0;
      const TZ = -6.2;
      // The platform (where the people stand), its edge, the cutting the track runs in, the ground beyond.
      flat.tbox(120, 0.06, 40, k.tmat('concrete', '#BDB6A8'), k.per.concrete, X, -0.03, 16);
      flat.tbox(120, 0.06, 760, k.tmat('grass', '#7FA54A'), k.per.grass, X, -0.03, -390);
      flat.tbox(760, 0.06, 760, k.tmat('grass', '#86AA4E'), k.per.grass, X, -0.06, -60);
      b.box(120, 1.0, 0.5, k.mat('#A9A296', 0.9), X, -0.5, -3.85);
      b.box(120, 0.03, 0.35, k.mat('#F2D34A', 0.8), X, 0.005, -3.4);
      b.box(120, 1.0, 0.5, k.mat('#8F8878', 0.9), X, -0.5, -8.6);
      flat.tbox(120, 0.06, 4.4, k.tmat('dirt', '#7C746A'), k.per.dirt, X, TY - 0.05, TZ);
      track(b, flat, k, X - 60, X + 60, TY, TZ);
      track(b, flat, k, X - 60, X + 60, -0.05, -14);
      // The train: the engine broadside behind the people, two carriages behind it.
      const { chimney } = locomotive(b, k, X + 6, TY + 0.3, TZ);
      carriage(b, k, X - 8.2, TY + 0.3, TZ, '#7A2E2A');
      carriage(b, k, X - 20, TY + 0.3, TZ, '#7A2E2A');
      // The station: red brick, a canopy over the platform on iron posts, its name board, a clock.
      const SX = X - 16;
      b.tbox(12, 5.2, 7, k.tmat('brick', '#A5462F'), k.per.brick, SX, 2.6, 6);
      b.box(13, 0.4, 8, k.mat('#3D3A3A', 0.8), SX, 5.4, 6);
      for (let i = 0; i < 4; i++) {
        b.box(1.2, 1.8, 0.1, k.glassLit, SX - 4.5 + i * 3, 2.6, 2.46);
        b.box(1.4, 0.16, 0.2, k.mat('#F1E9D4', 0.7), SX - 4.5 + i * 3, 1.6, 2.5);
      }
      k.door(b, SX + 1.5, 2.47, '#2F5D3A', k.mat('#F1E9D4', 0.7), 1.3, 2.6);
      const IRON = k.mat('#2F5D3A', 0.5, 0.4);
      b.box(22, 0.2, 5, k.mat('#E9E3D3', 0.8), X - 13, 4.4, -0.6);
      for (let i = 0; i < 5; i++) b.cyl(0.1, 0.12, 4.4, 8, IRON, X - 22.5 + i * 4.6, 2.2, -2.6);
      b.box(22, 0.3, 0.12, IRON, X - 13, 4.2, -3.05);
      extra.push(k.sign('PLATFORM 1', 4.2, 0.9, X - 6, 3.4, -2.5, { bg: '#1F3B6B', fg: '#FFFFFF', border: '#FFFFFF' }));
      b.cyl(0.08, 0.08, 3.6, 8, IRON, X + 9, 1.8, -2.6);
      b.cyl(0.5, 0.5, 0.2, 18, IRON, X + 9, 3.9, -2.6, Math.PI / 2);
      b.add(new THREE.CircleGeometry(0.42, 18), k.mat('#FBF7EC', 0.6), X + 9, 3.9, -2.49);
      b.box(0.05, 0.32, 0.03, k.mat('#111', 0.5), X + 9, 3.98, -2.47);
      b.box(0.24, 0.05, 0.03, k.mat('#111', 0.5), X + 9.08, 3.9, -2.47);
      // A bench and luggage on the platform, out of the way.
      b.box(2.4, 0.12, 0.6, k.tmat('planks', '#8A5E36'), X + 13, 0.55, -1.8);
      for (const dx of [-1, 1]) b.box(0.1, 0.55, 0.5, IRON, X + 13 + dx, 0.27, -1.8);
      b.box(1.0, 0.7, 0.5, k.mat('#6B4426', 0.8), X - 8, 0.35, 1.2, 0, 0.3);
      b.box(0.8, 0.5, 0.4, k.mat('#2F4F7A', 0.8), X - 8.1, 0.95, 1.2, 0, 0.1);
      // Telegraph poles along the far side, a signal, trees, hills.
      const pole = k.tmat('bark', '#5E4630');
      for (let i = 0; i < 9; i++) {
        const px = X - 48 + i * 12;
        b.tbox(0.26, 7.5, 0.26, pole, k.per.bark, px, 3.7, -18);
        b.box(1.8, 0.14, 0.14, pole, px, 7, -18);
        for (const dx of [-0.7, 0.7]) b.box(12, 0.03, 0.03, k.mat('#1D1E24', 0.6), px + 6, 6.95, -18 + dx * 0);
      }
      b.box(0.2, 6, 0.2, k.mat('#2A2C33', 0.6), X + 24, 3, -9.5);
      b.box(0.3, 1.6, 0.12, k.mat('#C9302C', 0.6), X + 24.3, 5.4, -9.5, 0, 0, 0.6);
      b.box(0.3, 1.0, 0.12, k.mat('#F4F1EA', 0.6), X + 24.3, 5.4, -9.42, 0, 0, 0.6);
      ([[-30, -22, 1.4], [-22, -27, 1.7], [-12, -24, 1.3], [3, -26, 1.6], [15, -23, 1.5], [27, -28, 1.8], [36, -21, 1.3], [-40, -30, 1.6], [44, -33, 1.7], [-4, -36, 1.9], [20, -40, 2], [-26, -44, 2]] as number[][]).forEach(([dx, dz, s], i) => softTree(b, k, X + dx, dz, s, i + 11, AUTUMN));
      hills(b, k, X, ['#8DAA4F', '#9FB255', '#C79A45', '#7E9B48'], [[-80, -120, 44], [70, -130, 52], [-150, -100, 40], [150, -110, 46], [-30, -210, 70], [60, -230, 76]]);
      return smoke(extra, chimney[0], chimney[1], chimney[2], 9, '#ECEAE6', 0.8, 7, -5);
    }),

  // The front line: duckboards, a wall of sandbags behind the people, wire, craters, broken trees, a tank, smoke.
  trench: (k: WorldKit, X: number): World =>
    make(k, (b, flat, extra) => {
      flat.tbox(760, 0.06, 760, k.tmat('dirt', '#6E5D47'), k.per.dirt, X, -0.03, -60);
      const plank = k.tmat('planks', '#7A5E40');
      for (let x = -30; x <= 30; x += 0.7) b.box(0.55, 0.08, 2.4, plank, X + x, 0.04, 0.2);
      for (const s of [-1, 1]) b.box(61, 0.1, 0.16, plank, X, 0.09, 0.2 + s * 1.1);
      // Sandbags, three high, in a slightly ragged wall; posts holding them.
      const BAG = [k.mat('#B9A57A', 0.95), k.mat('#A99567', 0.95), k.mat('#C4B288', 0.95)];
      const bag = new THREE.CapsuleGeometry(0.26, 0.55, 3, 8);
      for (let row = 0; row < 3; row++)
        for (let x = -30; x <= 30; x += 0.92) {
          const j = hash(x * 3.1 + row * 17);
          b.add(bag, BAG[Math.floor(j * 3)], X + x + (row % 2) * 0.46, 0.26 + row * 0.44, -3.2 - row * 0.08, 0, 0.08 * (j - 0.5), Math.PI / 2, 1, 1, 0.8);
        }
      for (let x = -28; x <= 28; x += 4) b.tbox(0.22, 2.2, 0.22, k.tmat('bark', '#5A4430'), k.per.bark, X + x, 1.1, -2.85);
      // No man's land: craters, wire on crossed posts, dead trees.
      for (let i = 0; i < 9; i++) {
        const cx = X - 34 + hash(i * 5) * 68;
        const cz = -10 - hash(i * 7 + 2) * 30;
        const r = 1.6 + hash(i) * 2.4;
        b.add(new THREE.TorusGeometry(r, r * 0.28, 6, 18), k.mat('#5E4F3C', 0.98), cx, 0.05, cz, Math.PI / 2, 0, 0, 1, 1, 0.5);
        flat.add(new THREE.CircleGeometry(r * 0.95, 18), k.mat('#3E3428', 0.98), cx, 0.02, cz, -Math.PI / 2);
      }
      const WIRE = k.mat('#3B3A38', 0.6, 0.6);
      for (let x = -32; x <= 32; x += 3.2) {
        const wz = -8.5 + Math.sin(x) * 0.4;
        for (const s of [-1, 1]) b.box(0.1, 1.9, 0.1, k.mat('#4A3A2A', 0.9), X + x, 0.8, wz, 0, 0, s * 0.35);
        for (const y of [0.4, 0.8, 1.2]) b.add(new THREE.TorusGeometry(0.45, 0.025, 4, 10), WIRE, X + x + 1.6, y, wz, 0, Math.PI / 2, 0, 3.6, 1, 1);
      }
      const dead = k.tmat('bark', '#4A3D32');
      ([[-14, -16, 1], [9, -22, 1.2], [22, -14, 0.9], [-26, -28, 1.3], [32, -30, 1.1]] as number[][]).forEach(([dx, dz, s], i) => {
        b.tbox(0.6 * s, 5 * s, 0.6 * s, dead, k.per.bark, X + dx, 2.5 * s, dz, 0, 0, (hash(i) - 0.5) * 0.3);
        b.box(0.25 * s, 1.8 * s, 0.25 * s, dead, X + dx + 0.6 * s, 4 * s, dz, 0, 0, -0.8);
      });
      // A tank, broadside, far off on the right.
      const OL = k.mat('#55603A', 0.75, 0.15);
      const tx = X + 15;
      const tz = -26;
      b.box(7.2, 1.4, 3.4, OL, tx, 1.5, tz);
      b.box(5.2, 0.9, 2.6, OL, tx - 0.3, 2.6, tz);
      b.cyl(0.16, 0.2, 4.4, 10, OL, tx + 2.8, 2.7, tz, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) {
        b.box(7.8, 1.2, 0.7, k.mat('#2C2C28', 0.9), tx, 0.6, tz + s * 1.75);
        for (let i = 0; i < 6; i++) b.cyl(0.42, 0.42, 0.75, 12, k.mat('#3A3A34', 0.8), tx - 3.1 + i * 1.24, 0.55, tz + s * 1.75, Math.PI / 2);
      }
      // A tent and crates on our side, out of the way.
      b.add(new THREE.ConeGeometry(2.6, 2.8, 4), k.mat('#6E6A48', 0.95), X - 17, 1.4, 4.5, 0, Math.PI / 4);
      for (let i = 0; i < 3; i++) b.box(1, 0.8, 0.8, k.tmat('planks', '#8A6A44'), X + 14 + i * 1.05, 0.4 + (i === 2 ? 0 : 0), 2.8 - (i % 2) * 0.2);
      b.box(1, 0.8, 0.8, k.tmat('planks', '#8A6A44'), X + 14.5, 1.2, 2.8);
      hills(b, k, X, ['#7D7A5A', '#6E6B50', '#8A8462'], [[-80, -110, 40], [70, -120, 46], [-10, -170, 60], [150, -100, 44], [-150, -90, 40]]);
      const s1 = smoke(extra, X - 20, 0.5, -40, 10, '#6B6862', 2.2, 22, 6);
      const s2 = smoke(extra, X + 30, 0.5, -55, 10, '#7D7A74', 2.6, 26, 7);
      return (t) => {
        s1(t);
        s2(t + 0.37);
      };
    }),

  // An airfield: a grass strip, a hangar with its doors open, a biplane parked by the people, a windsock, a tower.
  airfield: (k: WorldKit, X: number): World =>
    make(k, (b, flat, extra) => {
      flat.tbox(760, 0.06, 760, k.tmat('grass', '#7EAE4C'), k.per.grass, X, -0.03, -60);
      flat.tbox(240, 0.06, 10, k.tmat('dirt', '#A79A72'), k.per.dirt, X, -0.005, -12);
      for (let i = -10; i <= 10; i++) flat.box(3, 0.04, 0.5, k.mat('#F4F1EA', 0.9), X + i * 10, 0.02, -12);
      // The hangar: a half barrel open on our side, dark inside.
      const HX = X - 16;
      const HZ = -18;
      const shell = new THREE.MeshStandardMaterial({ color: '#A8ADB3', roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide });
      b.add(new THREE.CylinderGeometry(7, 7, 16, 24, 1, true, 0, Math.PI), shell, HX, 0, HZ, 0, Math.PI / 2, Math.PI / 2);
      b.add(new THREE.CircleGeometry(7, 24, 0, Math.PI), k.mat('#3A3D42', 0.9), HX, 0, HZ - 7.9);
      flat.box(14, 0.05, 15.6, k.mat('#5A5C60', 0.9), HX, 0.01, HZ);
      for (const s of [-1, 1]) b.box(0.3, 7.2, 0.3, k.mat('#8C9198', 0.5, 0.4), HX + s * 7, 3.4, HZ + 8);
      extra.push(k.sign('HANGAR 2', 5, 1.1, HX, 5.6, HZ + 8.05, { bg: '#F4F1EA', fg: '#1F2937', border: '#1F2937' }));
      // A second plane inside the hangar.
      // The biplane, nose to the right, by the people.
      const plane = (px: number, pz: number, ry: number, color: string, s: number): THREE.Group => {
        const P = k.mat(color, 0.55, 0.1);
        const W = k.mat('#EDE3C8', 0.7);
        const dark = k.mat('#2A2A2E', 0.7);
        const g = new THREE.Group();
        const pb = k.batch();
        pb.add(new THREE.CylinderGeometry(0.55, 0.32, 5.4, 12), P, 0, 1.6, 0, 0, 0, Math.PI / 2);
        pb.add(new THREE.CylinderGeometry(0.56, 0.56, 0.6, 12), dark, 2.6, 1.6, 0, 0, 0, Math.PI / 2);
        pb.box(1.3, 0.1, 8.6, W, 1.1, 2.75, 0);
        pb.box(1.3, 0.1, 8.0, W, 1.0, 1.25, 0);
        for (const sz of [-3.2, -1.2, 1.2, 3.2]) pb.box(0.07, 1.5, 0.07, dark, 1.1, 2.0, sz);
        pb.box(1.1, 0.08, 2.8, W, -2.6, 1.75, 0);
        pb.box(0.9, 1.0, 0.08, P, -2.7, 2.2, 0);
        pb.add(new THREE.TorusGeometry(0.4, 0.07, 6, 12), dark, 0.1, 2.2, 0, Math.PI / 2);
        for (const sz of [-0.9, 0.9]) {
          pb.cyl(0.36, 0.36, 0.16, 14, dark, 1.4, 0.36, sz, Math.PI / 2);
          pb.box(0.08, 1.0, 0.08, dark, 1.4, 0.85, sz * 0.6, 0, 0, 0);
        }
        pb.box(0.15, 0.4, 0.15, dark, -2.6, 0.9, 0);
        g.add(pb.done(true));
        const prop = new THREE.Group();
        prop.add(k.box(0.08, 2.6, 0.22, k.mat('#5A3E2A', 0.6), 0, 0, 0));
        prop.position.set(2.95, 1.6, 0);
        g.add(prop);
        g.userData.prop = prop;
        g.position.set(px, 0, pz);
        g.rotation.y = ry;
        g.scale.setScalar(s);
        return g;
      };
      const near = plane(X + 6.5, -6.5, -0.35, '#C0392B', 1.25);
      const far = plane(HX + 1, HZ + 1, 0.2, '#2F5D8A', 1.15);
      const away = plane(X + 40, -30, 2.6, '#E8B931', 1.2);
      extra.push(near, far, away);
      // The windsock, the tower, fuel drums.
      b.cyl(0.08, 0.1, 6, 8, k.mat('#C9CDD4', 0.4, 0.5), X + 20, 3, -9);
      const sock = new THREE.Group();
      const sb = k.batch();
      for (let i = 0; i < 4; i++) sb.add(new THREE.CylinderGeometry(0.42 - i * 0.07, 0.35 - i * 0.07, 0.6, 12, 1, true), new THREE.MeshStandardMaterial({ color: i % 2 ? '#F4F1EA' : '#F26B1D', roughness: 0.8, side: THREE.DoubleSide }), 0.3 + i * 0.6, 0, 0, 0, 0, Math.PI / 2);
      sock.add(sb.done(true));
      sock.position.set(X + 20, 5.8, -9);
      extra.push(sock);
      const TX = X + 24;
      const TZ = -24;
      b.tbox(4, 7, 4, k.tmat('concrete', '#E3DDD0'), k.per.concrete, TX, 3.5, TZ);
      b.box(5, 2, 5, k.glassLit, TX, 8, TZ);
      b.box(5.6, 0.3, 5.6, k.mat('#3D4048', 0.7), TX, 9.15, TZ);
      b.box(5.2, 0.2, 5.2, k.mat('#E3DDD0', 0.8), TX, 6.95, TZ);
      for (let i = 0; i < 4; i++) b.cyl(0.4, 0.4, 1.1, 12, k.mat(i % 2 ? '#B3261E' : '#2F5D3A', 0.6, 0.3), X - 6 + i * 0.85, 0.55, -4.6);
      ([[-34, -14, 1.5], [-40, -24, 1.7], [36, -12, 1.4], [44, -26, 1.8], [-30, -40, 2], [10, -48, 2], [30, -46, 1.6]] as number[][]).forEach(([dx, dz, s], i) => softTree(b, k, X + dx, dz, s, i + 40, ['#5E9A3E', '#6FAE4E', '#4F8A38', '#8DB24A']));
      hills(b, k, X, ['#6FA54A', '#5E9A3E', '#7DB250'], [[-90, -140, 50], [80, -150, 56], [0, -230, 80], [170, -120, 50], [-170, -110, 46]]);
      return (t) => {
        (near.userData.prop as THREE.Group).rotation.x = t * 1.2;
        (far.userData.prop as THREE.Group).rotation.x = 0.4;
        (away.userData.prop as THREE.Group).rotation.x = 1.1;
        sock.rotation.y = Math.PI + Math.sin(t * 0.8) * 0.25;
        sock.rotation.z = -0.2 + Math.sin(t * 2.3) * 0.06;
      };
    }),
};
