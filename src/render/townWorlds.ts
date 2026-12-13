import * as THREE from 'three';
import { makeWater } from './kit/water';
import type { TownMood, TownPlace } from '@shared/town';
import { canvasTex, hash } from './blox3d';
import type { Batch, Mood, Tex } from './town3d';
import { SPIKE_WORLDS } from './townSpikes';
import { BALLOON_WORLDS } from './townBalloons';
import { FLAT_WORLDS } from './flatWorlds';

// The places beyond the town: each is a world of its own, far from the town's map and from each other, built the
// first time a story goes there and hidden the rest of the time. The same rules as the town hold: the camera stands
// on the +z side looking towards -z, the people stand at the place's spot, and about 14 to each side and 10 behind
// it stays clear for a crowd. Every world is static geometry merged by material, plus a few moving parts (tick).

export interface HouseSpec {
  w: number;
  d: number;
  floors: number;
  wall: Tex;
  color: string;
  roof: string;
  door: string;
  shutters?: string;
  porch?: boolean;
  chimney?: boolean;
}

/** What the town's own builder lends a world. */
export interface WorldKit {
  fast: boolean;
  batch: () => Batch;
  mat: (color: string, rough?: number, metal?: number) => THREE.MeshStandardMaterial;
  tmat: (kind: Tex, color: string, rough?: number) => THREE.MeshStandardMaterial;
  box: (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, round?: number) => THREE.Mesh;
  per: Record<Tex, number>;
  tree: (b: Batch, x: number, z: number, k: number, seed?: number) => void;
  pine: (b: Batch, x: number, z: number, k: number) => void;
  bush: (b: Batch, x: number, z: number, k: number) => void;
  lampPost: (b: Batch, x: number, z: number) => void;
  door: (b: Batch, x: number, z: number, color: string, trim: THREE.Material, w?: number, h?: number) => void;
  house: (b: Batch, x: number, front: number, o: HouseSpec) => void;
  sign: (text: string, w: number, h: number, x: number, y: number, z: number, o: { bg: string; fg: string; border?: string }, ry?: number) => THREE.Mesh;
  /** Windows that light up when the lights come on, and lamp bulbs. */
  glassLit: THREE.Material;
  bulbs: THREE.Material;
}

export interface World {
  g: THREE.Group;
  /** The parts that move (sails, kelp, fish, waves). */
  tick?: (t: number) => void;
}

export interface WorldEnv {
  /** The world lays its own ground: the town's lawn is hidden. */
  ground?: 'own';
  /** No rain, no snow, no white ground (under the sea, underground, on the moon). */
  noWeather?: boolean;
  noClouds?: boolean;
  /** Stars in every light. */
  stars?: boolean;
  /** Bubbles rise where rain would fall. */
  bubbles?: boolean;
  /** A light that is on whatever the hour: [dx, dz, power]. */
  lamp?: [number, number, number];
  /** Where the giant stands, from the spot, and how deep it stands in something (the sea, a chasm). */
  farX?: number;
  farZ?: number;
  farSink?: number;
  /** The edge of the drop nearest the spot (from the spot) and which way is out over it: where people hang, step
   *  off and fall. */
  lip?: { x: number; z: number; ox: number; oz: number };
  /** A wall that can be climbed: its face from the spot, and how high it is. */
  climb?: { z: number; top: number; x: number };
  /** The light of this world, on top of the hour's. */
  mood?: (mood: TownMood, m: Mood) => Partial<Mood>;
}

const SEA_DAY: Partial<Mood> = { top: '#8FE9E2', mid: '#2E9CB8', low: '#155F80', fog: '#1F7896', fogNear: 5, fogFar: 58, sun: '#C5F6F0', sunPower: 1.5, sunAt: [-3, 14, 4], hemiSky: '#A5E8EA', hemiGround: '#3A7F86', hemi: 1.05, fill: 0.32, fillColor: '#CFFBF7', glow: 0.75, env: 0.3 };
const SEA_NIGHT: Partial<Mood> = { top: '#103C60', mid: '#0A2644', low: '#061630', fog: '#081E38', fogNear: 4, fogFar: 42, sun: '#7FB4E8', sunPower: 0.8, sunAt: [-3, 14, 4], hemiSky: '#5F9BD8', hemiGround: '#0C2238', hemi: 0.75, fill: 0.55, fillColor: '#9FD0F5', glow: 1, env: 0.15 };

// The spike town: high, bright air with the far spires fading into it (the void below is the same haze).
const HIGH_AIR = (mood: TownMood): Partial<Mood> =>
  mood === 'night' ? { fogNear: 60, fogFar: 330, hemiGround: '#2A3A6A' } : mood === 'sunset' ? { fogNear: 70, fogFar: 380, hemiGround: '#8A6A78' } : mood === 'day' ? { top: '#2A6FD6', mid: '#7DB8EF', low: '#DDEBF7', fog: '#CFE2F4', fogNear: 80, fogFar: 430, hemiGround: '#A9B8C6', sunPower: 2.9 } : {};

// The balloon world: air clear enough that each town can see the other one 300 up.
const CLEAR_AIR = (mood: TownMood): Partial<Mood> =>
  mood === 'night' ? { fogNear: 140, fogFar: 620 } : mood === 'sunset' ? { fogNear: 160, fogFar: 700 } : mood === 'day' ? { top: '#1E66D0', mid: '#6FB0EE', low: '#D4E8FA', fog: '#CFE4F7', fogNear: 180, fogFar: 820, sunPower: 2.9 } : { fogNear: 90, fogFar: 420 };

export const WORLD_ENV: Partial<Record<TownPlace, WorldEnv>> = {
  balloons: { ground: 'own', mood: CLEAR_AIR },
  sky: { ground: 'own', farX: 12, farZ: -50, farSink: 0, mood: CLEAR_AIR },
  upside: { ground: 'own', mood: CLEAR_AIR },
  spikes: { ground: 'own', farX: 10, farZ: -70, farSink: 60, mood: HIGH_AIR, lip: { x: -14.9, z: 0, ox: -1, oz: 0 } },
  bridge: { ground: 'own', farX: 12, farZ: -60, farSink: 60, mood: HIGH_AIR, lip: { x: -5, z: 1.55, ox: 0, oz: 1 } },
  void: { ground: 'own', farX: 14, farZ: -60, farSink: 80, mood: HIGH_AIR, lip: { x: 9.2, z: 0, ox: 1, oz: 0 } },
  road: {},
  farm: {},
  graveyard: {
    mood: (mood, m) => (mood === 'day' ? { top: '#5F7A99', mid: '#9FB4C4', low: '#D5DDDD', fog: '#C6D0CE', fogNear: 12, fogFar: 92, sunPower: 1.7, hemi: 1.05 } : { fogNear: Math.min(m.fogNear, 12), fogFar: Math.min(m.fogFar, 80) }),
  },
  wall: { ground: 'own', climb: { z: -11.6, top: 13, x: 8 }, farX: 6, farZ: -22 },
  castle: { ground: 'own', climb: { z: -15.6, top: 9, x: 13 }, farX: 15, farZ: -27 },
  arena: { ground: 'own', farX: 0, farZ: -50 },
  shore: { ground: 'own', farX: 3, farZ: -30, farSink: 4, mood: () => ({ hemiGround: '#9DB7C4' }) },
  island: { ground: 'own', farX: 6, farZ: -36, farSink: 4, mood: () => ({ hemiGround: '#9DB7C4' }) },
  seabed: {
    ground: 'own',
    noWeather: true,
    noClouds: true,
    bubbles: true,
    farZ: -24,
    mood: (mood) => (mood === 'night' ? SEA_NIGHT : mood === 'sunset' ? { ...SEA_DAY, top: '#F2C9A2', mid: '#3B8FA6', low: '#17506E', fog: '#2A6F86', sun: '#FFD2A8' } : SEA_DAY),
  },
  desert: { ground: 'own', mood: (mood) => (mood === 'day' ? { low: '#F6E3BC', fog: '#F0DDB4', hemiGround: '#C9A66B', sunPower: 3 } : {}) },
  cliff: { ground: 'own', farX: 8, farZ: -22, farSink: 15, lip: { x: -5, z: -9.9, ox: 0, oz: -1 } },
  cave: {
    ground: 'own',
    noWeather: true,
    noClouds: true,
    lamp: [-6, -3.2, 30],
    farZ: -36,
    farSink: 7,
    mood: (mood) => ({ top: '#07060C', mid: '#07060C', low: '#07060C', fog: '#0A0911', fogNear: 16, fogFar: 82, sun: '#9DA8E0', sunPower: mood === 'night' ? 0.7 : 1.15, sunAt: [3, 12, 9], hemiSky: '#8A90C4', hemiGround: '#4A4258', hemi: mood === 'night' ? 0.75 : 1.1, fill: 0.9, fillColor: '#FFD9A8', glow: 1, env: 0.1 }),
  },
  rail: { ground: 'own', farX: 10, farZ: -40, mood: (mood) => (mood === 'day' ? { low: '#F4E6C8', fog: '#EADCC0', fogNear: 60, fogFar: 260, sunPower: 2.8 } : {}) },
  trench: { ground: 'own', farZ: -40, mood: (mood) => (mood === 'day' ? { top: '#7F8B96', mid: '#AEB6BA', low: '#D4CFC2', fog: '#C4BEB0', fogNear: 30, fogFar: 170, sun: '#FFF1D8', sunPower: 1.7, hemi: 1.15 } : mood === 'sunset' ? { fog: '#B98A6A', fogNear: 30, fogFar: 170 } : {}) },
  airfield: { ground: 'own', farX: 12, farZ: -50 },
  ice: { ground: 'own', mood: (mood) => (mood === 'night' ? { hemiGround: '#3A4A78' } : { hemiGround: '#C9D6E4' }) },
  moon: {
    ground: 'own',
    noWeather: true,
    noClouds: true,
    stars: true,
    mood: (mood) => ({ top: '#020308', mid: '#020308', low: '#020308', fog: '#020308', fogNear: 260, fogFar: 520, sun: mood === 'night' ? '#AFC2FF' : '#FFFFFF', sunPower: mood === 'night' ? 1.3 : 3, sunAt: [-9, 7, 6], hemiSky: '#8FA4D8', hemiGround: '#5A5C66', hemi: 0.34, fill: 0.42, fillColor: '#DDE6FF', glow: 1, env: 0.1 }),
  },
};

/** The light of a place at an hour. */
export function worldMood(place: TownPlace, mood: TownMood, m: Mood): Mood {
  const fn = WORLD_ENV[place]?.mood;
  return fn ? { ...m, ...fn(mood, m) } : m;
}

// ── Pieces several worlds use ───────────────────────────────────────────────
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

/** The ground of a world, wide enough that the fog hides its edge. */
const floor = (flat: Batch, k: WorldKit, tex: Tex, color: string, x: number): void => flat.tbox(760, 0.04, 760, k.tmat(tex, color), k.per[tex], x, -0.02, -60);

const boulder = (b: Batch, m: THREE.Material, x: number, z: number, r: number, seed: number, sink = 0.35): void =>
  b.add(new THREE.DodecahedronGeometry(r, 0), m, x, r * (0.72 - sink), z, hash(seed) * 3, hash(seed + 1) * 3, hash(seed + 2), 1, 0.72 + hash(seed + 3) * 0.3, 1);

const hillsFar = (b: Batch, k: WorldKit, x: number, colors: string[], at: Array<[number, number, number]>, flatness = 0.75): void =>
  at.forEach(([dx, dz, r], i) => b.add(new THREE.SphereGeometry(r, 18, 10), k.mat(colors[i % colors.length], 0.98), x + dx, -r * 0.42, dz, 0, 0, 0, 1, flatness, 1));

function deadTree(b: Batch, k: WorldKit, x: number, z: number, s: number): void {
  const bare = k.tmat('bark', '#4A3526');
  b.tbox(0.8 * s, 5.4 * s, 0.8 * s, bare, k.per.bark, x, 2.7 * s, z);
  ([[1.3, 5.2, 0, 0.9, 3.2], [-1.2, 5.6, 0.3, -0.8, 2.8], [0.5, 6.6, -0.6, 0.35, 2.4], [-0.5, 4.4, 0.5, -1.15, 2], [1.9, 6.6, 0.3, 0.3, 1.6]] as number[][]).forEach(([dx, y, dz, rz, len]) => b.box(0.3 * s, len * s, 0.3 * s, bare, x + dx * s, y * s, z + dz * s, 0, 0, -rz));
}

export function palm(b: Batch, k: WorldKit, x: number, z: number, h: number, lean: number): void {
  const trunk = k.tmat('bark', '#8A6A47');
  const n = 6;
  for (let i = 0; i < n; i++) b.cyl(0.2 - i * 0.012, 0.24 - i * 0.012, h / n + 0.05, 7, trunk, x + lean * (i / n) * (i / n) * 1.6, (i + 0.5) * (h / n), z);
  const tx = x + lean * 1.6 * 0.72;
  const fronds = [k.mat('#3E9A46', 0.9), k.mat('#52AE55', 0.9)];
  for (let i = 0; i < 8; i++) {
    const ry = (i / 8) * Math.PI * 2 + hash(x + i) * 0.4;
    const len = 2.5 + hash(x * 2 + i) * 0.7;
    b.box(0.55, 0.06, len, fronds[i % 2], tx + Math.sin(ry) * len * 0.45, h - 0.32, z + Math.cos(ry) * len * 0.45, 0.42, ry);
  }
  for (let i = 0; i < 3; i++) b.add(new THREE.SphereGeometry(0.17, 8, 6), k.mat('#5E3F27', 0.8), tx + Math.sin(i * 2.1) * 0.25, h - 0.3, z + Math.cos(i * 2.1) * 0.25);
}

/** A flame on a bracket: always bright. */
function torch(b: Batch, k: WorldKit, glow: THREE.Material, x: number, y: number, z: number): void {
  b.box(0.1, 0.7, 0.1, k.mat('#3A2617', 0.8), x, y - 0.35, z);
  b.box(0.24, 0.1, 0.24, k.mat('#30343C', 0.5), x, y, z);
  b.add(new THREE.ConeGeometry(0.2, 0.62, 7), glow, x, y + 0.36, z);
}

const FLAME = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color: '#FFA63D' });

/** Battlements along a wall top that runs along x. */
function merlons(b: Batch, m: THREE.Material, x0: number, x1: number, y: number, z: number): void {
  for (let x = x0; x <= x1; x += 2.4) b.box(1.3, 1.1, 0.7, m, x, y + 0.55, z);
}

/** Gulls circling over the water. */
function gulls(x: number, z: number): { g: THREE.Group; tick: (t: number) => void } {
  const g = new THREE.Group();
  const white = new THREE.MeshBasicMaterial({ color: '#F4F6FA' });
  const birds = [0, 1, 2, 3].map((i) => {
    const bird = new THREE.Group();
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.22), white);
      w.position.x = sx * 0.33;
      w.rotation.z = sx * 0.35;
      bird.add(w);
    }
    g.add(bird);
    return { bird, r: 9 + i * 4.5, y: 13 + i * 2.2, v: 0.32 - i * 0.04, ph: i * 1.7 };
  });
  return {
    g,
    tick: (t) => {
      for (const o of birds) {
        const a = t * o.v + o.ph;
        o.bird.position.set(x + Math.cos(a) * o.r, o.y + Math.sin(t * 0.7 + o.ph) * 0.6, z + Math.sin(a) * o.r * 0.6);
        o.bird.rotation.y = -a;
        o.bird.children.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (0.3 + 0.35 * Math.sin(t * 5 + o.ph))));
      }
    },
  };
}

/** The open sea from z0 back: the shared water (kit/water.ts), rolling waves, glints, foam on the crests and a wash
 *  of foam along the beach at z0 (line = false: no straight shore, an island has its own surf ring). */
function sea(extra: THREE.Object3D[], x: number, z0: number, y: number, deep = 760, line = true): (t: number) => void {
  const water = makeWater({ kind: 'sea', w: 760, d: deep, detail: 480, ...(line ? { shore: { dir: [0, -1] as [number, number], at: -z0 } } : {}) });
  water.mesh.position.set(x, y, z0 - deep / 2);
  extra.push(water.mesh);
  return () => undefined;
}

/** A rowboat as one group (its bow towards +z). */
function rowboat(k: WorldKit, color: string): THREE.Group {
  const g = new THREE.Group();
  const hull = k.mat(color, 0.6);
  const wood = k.mat('#9A6B3F', 0.85);
  g.add(k.box(1.5, 0.12, 3.4, hull, 0, 0.1, 0), k.box(0.12, 0.6, 3.4, hull, -0.72, 0.4, 0), k.box(0.12, 0.6, 3.4, hull, 0.72, 0.4, 0), k.box(1.5, 0.6, 0.12, hull, 0, 0.4, -1.66));
  for (const sx of [-1, 1]) {
    const bow = k.box(0.12, 0.6, 1.2, hull, sx * 0.4, 0.4, 2.1);
    bow.rotation.y = -sx * 0.62;
    g.add(bow);
  }
  g.add(k.box(1.36, 0.08, 0.4, wood, 0, 0.5, -0.5), k.box(1.36, 0.08, 0.4, wood, 0, 0.5, 0.7));
  const oar = k.box(0.07, 0.07, 2.6, wood, 0.5, 0.62, 0.2);
  oar.rotation.y = 0.25;
  g.add(oar);
  return g;
}

function mountains(b: Batch, k: WorldKit, x: number, color: string, at: Array<[number, number, number, number]>): void {
  const rock = k.mat(color, 0.95);
  const snow = k.mat('#F4F8FD', 0.9);
  at.forEach(([dx, dz, r, h], i) => {
    b.add(new THREE.ConeGeometry(r, h, 6), rock, x + dx, h / 2 - 2, dz, 0, hash(i + 3) * 2);
    b.add(new THREE.ConeGeometry(r * 0.4, h * 0.4, 6), snow, x + dx, h * 0.8 - 1.9, dz, 0, hash(i + 3) * 2, 0, 1.03, 1, 1.03);
  });
}

// ── The worlds ──────────────────────────────────────────────────────────────
export const WORLDS: Partial<Record<TownPlace, (k: WorldKit, X: number) => World>> = {
  ...SPIKE_WORLDS,
  ...BALLOON_WORLDS,
  ...FLAT_WORLDS,
  // The road out of town: straight to the horizon.
  road: (k, X) =>
    make(k, (b, flat, extra) => {
      const line = k.mat('#F2D34A', 0.9);
      const edge = k.mat('#E9E6DC', 0.9);
      flat.tbox(9, 0.03, 470, k.tmat('asphalt', '#3D4048'), k.per.asphalt, X, 0.006, -205);
      for (let i = 0; i < 74; i++) flat.box(0.22, 0.036, 2.4, line, X, 0.012, 26 - i * 6);
      for (const sx of [-1, 1]) {
        flat.box(0.18, 0.036, 470, edge, X + sx * 4.1, 0.012, -205);
        flat.tbox(2.4, 0.03, 470, k.tmat('dirt', '#A58D6A'), k.per.dirt, X + sx * 5.8, 0.004, -205);
      }
      // Telephone poles down the right side, their wires from pole to pole.
      const pole = k.tmat('bark', '#5E4630');
      for (let i = 0; i < 13; i++) {
        const z = 8 - i * 16;
        b.tbox(0.3, 8.6, 0.3, pole, k.per.bark, X + 8.6, 4.3, z);
        b.box(2.3, 0.16, 0.16, pole, X + 8.6, 8, z);
        for (const dx of [-0.95, 0.95]) b.box(0.035, 0.035, 16, k.mat('#1D1E24', 0.6), X + 8.6 + dx, 8.02, z - 8);
      }
      // The sign every town has at its edge, and the booth with its barrier, up.
      for (const dx of [-2.3, 2.3]) b.box(0.18, 4.6, 0.18, k.mat('#8C9099', 0.5), X - 9 + dx, 2.3, -7.1);
      b.box(5.5, 2.5, 0.1, k.mat('#17502F', 0.8), X - 9, 3.6, -7);
      extra.push(k.sign('TOWN LIMIT', 5.3, 2.3, X - 9, 3.6, -6.94, { bg: '#1F6B45', fg: '#FFFFFF', border: '#FFFFFF' }));
      b.box(2.6, 3, 2.6, k.mat('#F4F1EA', 0.8), X + 7.2, 1.5, -13);
      b.box(3.1, 0.22, 3.1, k.mat('#C0392B', 0.7), X + 7.2, 3.1, -13);
      b.box(1.5, 1, 0.08, k.glassLit, X + 7.2, 2, -11.68);
      b.box(0.9, 1, 0.08, k.glassLit, X + 5.88, 2, -13);
      b.box(0.3, 1.25, 0.3, k.mat('#F4F1EA', 0.8), X + 5, 0.62, -11.4);
      for (let i = 0; i < 7; i++) {
        const d = 0.5 + i * 0.95;
        b.box(0.95, 0.16, 0.16, k.mat(i % 2 ? '#F4F1EA' : '#D8452E', 0.7), X + 5 - Math.cos(0.96) * d, 1.2 + Math.sin(0.96) * d, -11.4, 0, 0, -0.96);
      }
      // A fence along the left, fields, a few trees, hills a long way off.
      const wood = k.tmat('planks', '#9A6B3F');
      for (let i = 0; i < 30; i++) b.box(0.16, 1.2, 0.16, wood, X - 12.5, 0.6, 6 - i * 3);
      for (const y of [0.45, 0.95]) b.tbox(0.08, 0.12, 90, wood, k.per.planks, X - 12.5, y, -39);
      flat.box(70, 0.05, 60, k.mat('#D9B94E', 0.95), X - 50, 0.012, -48);
      flat.box(60, 0.05, 50, k.mat('#6FAE4E', 0.95), X + 46, 0.012, -70);
      ([[-19, -17, 1.4], [17, -28, 1.7], [-26, -50, 1.5], [24, -62, 1.8], [31, -15, 1.3], [-34, -9, 1.6], [15, -96, 1.6]] as number[][]).forEach(([dx, dz, s], i) => k.tree(b, X + dx, dz, s, i));
      k.bush(b, X + 12.2, -4.5, 1.1);
      k.bush(b, X - 15, -2, 1);
      hillsFar(b, k, X, ['#4E9A44', '#448A3C', '#3C7D38'], [[-90, -170, 46], [84, -190, 54], [-150, -130, 40], [150, -140, 44], [-40, -260, 60], [50, -280, 66]]);
    }),

  // The farm: a barn, a windmill, wheat to the hills.
  farm: (k, X) =>
    make(k, (b, flat, extra) => {
      const RED = k.tmat('siding', '#B5382E');
      const WHITE = k.mat('#F4F1EA', 0.8);
      const wood = k.tmat('planks', '#9A6B3F');
      flat.tbox(40, 0.03, 22, k.tmat('dirt', '#A58D6A'), k.per.dirt, X, 0.006, -1);
      // The barn, gable to the camera.
      const BX = X - 15;
      b.tbox(11, 6.5, 10, RED, k.per.siding, BX, 3.25, -14);
      const tri = new THREE.Shape();
      tri.moveTo(-5.5, 0);
      tri.lineTo(5.5, 0);
      tri.lineTo(0, 3.75);
      tri.closePath();
      b.add(new THREE.ExtrudeGeometry(tri, { depth: 10, bevelEnabled: false }), k.mat('#B5382E', 0.9), BX, 6.5, -19);
      for (const side of [-1, 1]) b.tbox(6.9, 0.26, 10.9, k.tmat('shingle', '#4A3A36'), k.per.shingle, BX + side * 2.78, 8.44, -14, 0, 0, -side * 0.6);
      b.box(4.6, 4.9, 0.12, WHITE, BX, 2.45, -8.96);
      b.box(4.2, 4.6, 0.12, k.mat('#7A1F1A', 0.8), BX, 2.3, -8.92);
      for (const rz of [0.83, -0.83]) b.box(0.2, 6, 0.06, WHITE, BX, 2.3, -8.84, 0, 0, rz);
      b.box(1.5, 1.5, 0.12, WHITE, BX, 7.7, -8.96);
      b.box(1.2, 1.2, 0.12, k.mat('#2A1512', 0.8), BX, 7.7, -8.93);
      b.box(0.24, 0.3, 0.2, k.bulbs, BX + 3.2, 5.2, -8.86);
      b.cyl(2.2, 2.2, 10, 16, k.mat('#C9C9CF', 0.5, 0.3), BX - 8.4, 5, -13.5);
      b.add(new THREE.SphereGeometry(2.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), k.mat('#AEB2BA', 0.5, 0.3), BX - 8.4, 10, -13.5, 0, 0, 0, 1, 0.7, 1);
      // The windmill: its sails turn.
      const WX = X + 15.5;
      b.cyl(1.3, 2.4, 11, 8, k.tmat('planks', '#E9E1CE'), WX, 5.5, -17);
      b.add(new THREE.ConeGeometry(1.8, 2.3, 8), k.tmat('shingle', '#6B4A3A'), WX, 12.15, -17);
      k.door(b, WX, -14.72, '#6B4A3A', WHITE, 1.1, 2.5);
      b.cyl(0.2, 0.2, 1.4, 8, k.mat('#3A2617', 0.8), WX, 10.5, -15.6, Math.PI / 2);
      const sails = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.add(k.box(0.22, 6.6, 0.1, k.mat('#5E3F27', 0.8), 0, 3.4, 0), k.box(1.35, 5.1, 0.04, k.mat('#F1E9D4', 0.9), 0.72, 4, 0));
        arm.rotation.z = (i * Math.PI) / 2;
        sails.add(arm);
      }
      sails.position.set(WX, 10.5, -14.85);
      extra.push(sails);
      // The wheat, behind its fence.
      flat.box(72, 0.04, 46, k.mat('#B8952F', 0.95), X, 0.012, -44);
      for (let i = 0; i < 28; i++) b.box(72, 0.95, 0.6, k.mat(i % 2 ? '#D9B23F' : '#E3C257', 0.95), X, 0.475, -22.4 - i * 1.5);
      for (let x = -34; x <= 34; x += 2.6) b.box(0.16, 1.25, 0.16, wood, X + x, 0.62, -20.8);
      for (const y of [0.5, 1]) b.tbox(68, 0.12, 0.08, wood, k.per.planks, X, y, -20.8);
      // The scarecrow, hay, hens.
      const SX = X + 6;
      const straw = k.mat('#E3C98A', 0.95);
      b.box(0.14, 3.1, 0.14, wood, SX, 1.55, -12.5);
      b.box(2.3, 0.12, 0.12, wood, SX, 2.25, -12.5);
      b.box(0.95, 0.95, 0.42, k.mat('#C0463A', 0.9), SX, 2, -12.5);
      b.box(0.56, 0.56, 0.56, straw, SX, 2.86, -12.5);
      b.box(0.95, 0.06, 0.95, k.mat('#5E3F27', 0.9), SX, 3.16, -12.5);
      b.box(0.5, 0.32, 0.5, k.mat('#5E3F27', 0.9), SX, 3.33, -12.5);
      for (const sx of [-1, 1]) b.box(0.28, 0.2, 0.2, straw, SX + sx * 1.2, 2.25, -12.5);
      const hay = k.mat('#D9B94E', 0.95);
      for (const [dx, dz, ry] of [[10.5, -6.4, 0.3], [12.4, -7.6, -0.2], [-5.4, -10.4, 0.9], [11.3, -6.9, 0]] as number[][]) b.cyl(0.85, 0.85, 1.4, 14, hay, X + dx, ry === 0 ? 2.5 : 0.85, dz, 0, ry, Math.PI / 2);
      for (let i = 0; i < 5; i++) {
        const hx = BX + 4.5 + hash(i * 3) * 5;
        const hz = -7.6 + hash(i * 5 + 1) * 3;
        b.box(0.3, 0.3, 0.46, WHITE, hx, 0.3, hz, 0, hash(i) * 3);
        b.box(0.1, 0.1, 0.1, k.mat('#D8452E', 0.7), hx, 0.5, hz + 0.16);
      }
      k.tree(b, X + 27, -9, 1.5, 1);
      k.tree(b, X - 31, -5, 1.4, 2);
      k.tree(b, X + 31, -18, 1.7, 3);
      hillsFar(b, k, X, ['#4E9A44', '#448A3C', '#3C7D38'], [[-60, -110, 34], [20, -126, 44], [70, -104, 30], [-10, -150, 52]]);
      return (t) => {
        sails.rotation.z = t * 0.45;
      };
    }),

  // The graveyard.
  graveyard: (k, X) =>
    make(k, (b, flat) => {
      const stones = [k.mat('#A9A8A4', 0.95), k.mat('#8F8E8B', 0.95), k.mat('#BDBBB4', 0.95)];
      const iron = k.mat('#1E2026', 0.5, 0.3);
      const STONE = k.tmat('stone', '#B4AFA2');
      flat.tbox(150, 0.03, 130, k.tmat('grass', '#4F7048'), k.per.grass, X, 0.006, -30);
      flat.tbox(4.2, 0.035, 36, k.tmat('dirt', '#8F7B62'), k.per.dirt, X, 0.012, -4);
      // Gravestones on both sides of the path.
      let n = 0;
      for (const side of [-1, 1])
        for (let col = 0; col < 5; col++)
          for (let row = 0; row < 5; row++) {
            n++;
            if (hash(n * 3.3) > 0.86) continue;
            const x = X + side * (5.4 + col * 3) + (hash(n) - 0.5) * 0.5;
            const z = -1.4 - row * 2.7 + (hash(n * 2) - 0.5) * 0.4;
            const m = stones[n % 3];
            const lean = (hash(n * 5) - 0.5) * 0.22;
            const kind = Math.floor(hash(n * 7) * 4);
            b.box(1.1, 0.14, 0.5, m, x, 0.07, z);
            if (kind === 0) {
              b.box(0.22, 1.7, 0.2, m, x, 0.95, z, 0, 0, lean);
              b.box(0.9, 0.22, 0.2, m, x - lean * 0.4, 1.3, z, 0, 0, lean);
            } else if (kind === 1) {
              b.box(0.9, 1.05, 0.2, m, x, 0.62, z, 0, 0, lean);
              b.cyl(0.45, 0.45, 0.2, 14, m, x - lean * 1.1, 1.14, z, Math.PI / 2, 0, lean);
            } else if (kind === 2) b.box(0.95, 1.25, 0.22, m, x, 0.72, z, 0, 0, lean);
            else {
              b.box(0.5, 2.1, 0.5, m, x, 1.15, z);
              b.add(new THREE.ConeGeometry(0.36, 0.5, 4), m, x, 2.45, z, 0, Math.PI / 4);
            }
          }
      // An open grave by the path, the earth beside it.
      flat.box(1.2, 0.05, 2.4, new THREE.MeshBasicMaterial({ color: '#07060A' }), X + 3.6, 0.016, -3.2);
      b.add(new THREE.SphereGeometry(1.1, 12, 8), k.tmat('dirt', '#6E5B46'), X + 3.6, 0, -5.4, 0, 0, 0, 1, 0.55, 1);
      b.box(0.06, 1.3, 0.06, k.mat('#8A5A33', 0.8), X + 3.3, 0.85, -5.2, 0.2, 0, 0.12);
      // The iron fence and its gate.
      for (let x = -44; x <= 44; x += 0.55) {
        if (Math.abs(x) < 2.3) continue;
        b.box(0.07, 2.2, 0.07, iron, X + x, 1.1, -15);
        b.add(new THREE.ConeGeometry(0.09, 0.26, 4), iron, X + x, 2.33, -15);
      }
      for (const [x0, x1] of [[-44, -2.6], [2.6, 44]]) for (const y of [0.4, 1.9]) b.box(x1 - x0, 0.08, 0.06, iron, X + (x0 + x1) / 2, y, -15);
      for (const sx of [-1, 1]) {
        b.tbox(0.9, 3.6, 0.9, STONE, k.per.stone, X + sx * 2.8, 1.8, -15);
        b.box(1.15, 0.25, 1.15, stones[1], X + sx * 2.8, 3.7, -15);
        for (let i = 1; i < 6; i++) b.tbox(0.8, 2.9, 0.8, STONE, k.per.stone, X + sx * (2.8 + i * 8.2), 1.45, -15);
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 8) * Math.PI;
        b.box(0.75, 0.1, 0.1, iron, X - Math.cos(a) * 2.3, 3.95 + Math.sin(a) * 1.1, -15, 0, 0, Math.PI / 2 - a);
      }
      b.box(0.26, 0.34, 0.26, k.bulbs, X - 2.8, 4.02, -15);
      k.lampPost(b, X - 3.4, -1.6);
      // The chapel.
      const CX = X - 13;
      b.tbox(8, 7, 12, STONE, k.per.stone, CX, 3.5, -28.5);
      for (const side of [-1, 1]) b.tbox(5.7, 0.26, 12.6, k.tmat('shingle', '#3F4750'), k.per.shingle, CX + side * 2, 8.95, -28.5, 0, 0, -side * 0.8);
      const gable = new THREE.Shape();
      gable.moveTo(-4, 0);
      gable.lineTo(4, 0);
      gable.lineTo(0, 4.1);
      gable.closePath();
      b.add(new THREE.ExtrudeGeometry(gable, { depth: 12, bevelEnabled: false }), k.mat('#B4AFA2', 0.9), CX, 7, -34.5);
      b.tbox(3.2, 13.5, 3.2, STONE, k.per.stone, CX, 6.75, -21.6);
      b.add(new THREE.ConeGeometry(2.5, 5.6, 4), k.tmat('shingle', '#3F4750'), CX, 16.3, -21.6, 0, Math.PI / 4);
      b.box(0.14, 1.5, 0.14, iron, CX, 19.8, -21.6);
      b.box(0.8, 0.14, 0.14, iron, CX, 20.05, -21.6);
      k.door(b, CX, -20.05, '#3A2617', stones[1], 1.4, 3);
      b.cyl(0.85, 0.85, 0.12, 18, k.glassLit, CX, 8.2, -19.96, Math.PI / 2);
      for (const dz of [-25.5, -29.5]) b.box(0.1, 2.4, 0.9, k.glassLit, CX + 4.03, 3.9, dz);
      // A crypt, bare trees, crows.
      const VX = X + 16;
      b.tbox(4.4, 3.2, 5, STONE, k.per.stone, VX, 1.6, -9.5);
      b.box(5, 0.3, 5.6, stones[1], VX, 3.35, -9.5);
      const ped = new THREE.Shape();
      ped.moveTo(-2.5, 0);
      ped.lineTo(2.5, 0);
      ped.lineTo(0, 1.2);
      ped.closePath();
      b.add(new THREE.ExtrudeGeometry(ped, { depth: 5.6, bevelEnabled: false }), stones[1], VX, 3.5, -12.3);
      b.box(1.3, 2.3, 0.1, k.mat('#17141D', 0.6), VX, 1.15, -6.96);
      for (const sx of [-1, 1]) b.cyl(0.22, 0.25, 3, 10, stones[2], VX + sx * 1.5, 1.5, -6.7);
      deadTree(b, k, X - 21, -7, 1.1);
      deadTree(b, k, X + 9.5, -18.5, 1.25);
      deadTree(b, k, X + 26, -22, 1);
      deadTree(b, k, X - 30, -24, 1.3);
      for (const [dx, y, dz] of [[-5.4, 1.42, -4.1], [8.4, 1.5, -1.5], [2.8, 3.95, -15]] as number[][]) {
        b.box(0.2, 0.2, 0.42, k.mat('#101014', 0.7), X + dx, y, dz, 0, dx);
        b.box(0.14, 0.14, 0.16, k.mat('#101014', 0.7), X + dx, y + 0.14, dz + 0.2);
      }
      for (let i = 0; i < 16; i++) k.pine(b, X - 46 + i * 6.2 + hash(i) * 2, -46 - hash(i * 3) * 14, 1.7 + hash(i * 2) * 0.9);
      hillsFar(b, k, X, ['#3F6B3A', '#35603A'], [[-50, -110, 40], [40, -120, 48]]);
    }),

  // The wall at the end of everything.
  wall: (k, X) =>
    make(k, (b, flat) => {
      const STONE = k.tmat('stone', '#A39C8E');
      const DARK = k.tmat('stone', '#8A8478');
      const glow = FLAME();
      // The gate stands to the left, so the long stretch in the middle is bare wall to climb.
      const G = X - 16;
      floor(flat, k, 'dirt', '#A8926E', X);
      flat.tbox(6, 0.03, 46, k.tmat('dirt', '#8F7B5C'), k.per.dirt, G, 0.008, 9);
      b.tbox(320, 13, 4, STONE, k.per.stone, X, 6.5, -14);
      b.box(320, 0.3, 4.7, k.mat('#8A8478', 0.95), X, 13.15, -14);
      merlons(b, k.mat('#A39C8E', 0.95), X - 158.4, X + 158.4, 13.3, -12.2);
      // Two towers and the gate between them, shut and barred.
      for (const sx of [-1, 1]) {
        b.add(new THREE.CylinderGeometry(3.5, 3.9, 18.5, 14), DARK, G + sx * 7.5, 9.25, -12.6);
        b.cyl(4, 4, 0.5, 14, k.mat('#8A8478', 0.95), G + sx * 7.5, 18.6, -12.6);
        b.add(new THREE.ConeGeometry(4.3, 4.8, 14), k.tmat('shingle', '#5A4A44'), G + sx * 7.5, 21.2, -12.6);
        b.box(0.3, 1.6, 0.2, k.mat('#17141D', 0.6), G + sx * 7.5, 11.5, -8.85);
        b.box(0.3, 1.6, 0.2, k.mat('#17141D', 0.6), G + sx * 7.5, 5.6, -8.72);
      }
      b.tbox(9.6, 10.4, 0.9, DARK, k.per.stone, G, 5.2, -11.8);
      const leaf = k.tmat('planks', '#4A3324');
      const band = k.mat('#22242A', 0.5, 0.3);
      for (const sx of [-1, 1]) {
        b.tbox(3.7, 8.6, 0.3, leaf, k.per.planks, G + sx * 1.9, 4.3, -11.3);
        for (const y of [1.6, 4.4, 7.2]) b.box(3.7, 0.26, 0.36, band, G + sx * 1.9, y, -11.3);
        for (const y of [3, 5.8]) for (const dx of [0.7, 1.9, 3.1]) b.box(0.16, 0.16, 0.4, band, G + sx * dx, y, -11.3);
      }
      b.tbox(8.4, 0.5, 0.5, k.tmat('planks', '#6B4A3A'), k.per.planks, G, 3.5, -10.95);
      for (const sx of [-1, 1]) b.box(0.4, 0.9, 0.7, band, G + sx * 3.9, 3.5, -11);
      for (const sx of [-1, 1]) torch(b, k, glow, G + sx * 5.6, 4.4, -11.2);
      for (const dx of [-2, 9, 20, 31]) torch(b, k, glow, X + dx, 4.4, -11.9);
      // A ladder somebody left, rocks, dry grass.
      const wood = k.mat('#8A5A33', 0.85);
      for (const dx of [-0.36, 0.36]) b.box(0.12, 9.2, 0.12, wood, X + 23.5 + dx, 4.3, -10.5, -0.32);
      for (let i = 0; i < 10; i++) b.box(0.82, 0.08, 0.08, wood, X + 23.5, 0.6 + i * 0.84, -9.24 - i * 0.275);
      const rock = k.mat('#8C8A84', 0.95);
      ([[-9, -8, 0.9], [-10.3, -7.3, 0.5], [13.5, -5, 1.2], [-19, -3, 1.5], [21, -8.6, 0.8], [6.5, 4, 0.6]] as number[][]).forEach(([dx, dz, r], i) => boulder(b, rock, X + dx, dz, r, i * 4));
      const dry = [k.mat('#B9A45E', 0.95), k.mat('#9C9A56', 0.95)];
      for (let i = 0; i < 70; i++) {
        const x = X - 30 + hash(i * 2.1) * 60;
        const z = -10.6 + hash(i * 3.7) * 18;
        if (Math.abs(x - G) < 3.4) continue;
        b.add(new THREE.ConeGeometry(0.12, 0.55, 4), dry[i % 2], x, 0.27, z);
      }
    }),

  // A castle yard.
  castle: (k, X) =>
    make(k, (b, flat, extra) => {
      const STONE = k.tmat('stone', '#ABA598');
      const KEEP = k.tmat('stone', '#B9B3A6');
      const cap = k.mat('#8F8A7E', 0.95);
      const glow = FLAME();
      floor(flat, k, 'dirt', '#9C8A6C', X);
      flat.tbox(51, 0.03, 70, k.tmat('cobble', '#A9A294'), k.per.cobble, X, 0.008, 18);
      // The curtain wall, its side walls, the gate with its portcullis.
      b.tbox(54, 9, 3, STONE, k.per.stone, X, 4.5, -17.5);
      b.box(54, 0.3, 3.6, cap, X, 9.15, -17.5);
      merlons(b, k.mat('#ABA598', 0.95), X - 25.2, X + 25.2, 9.3, -16.2);
      for (const sx of [-1, 1]) {
        b.tbox(3, 9, 76, STONE, k.per.stone, X + sx * 27, 4.5, 19);
        b.box(3.6, 0.3, 76, cap, X + sx * 27, 9.15, 19);
        for (let z = -14; z <= 54; z += 2.4) b.box(0.7, 1.1, 1.3, k.mat('#ABA598', 0.95), X + sx * 25.8, 9.85, z);
        b.add(new THREE.CylinderGeometry(3.7, 4.1, 20, 14), STONE, X + sx * 27, 10, -17.5);
        b.cyl(4.2, 4.2, 0.5, 14, cap, X + sx * 27, 20.1, -17.5);
        b.add(new THREE.ConeGeometry(4.5, 6.2, 14), k.tmat('shingle', sx < 0 ? '#2F4F7A' : '#7A2E2E'), X + sx * 27, 23.4, -17.5);
        b.cyl(0.07, 0.07, 3.4, 6, k.mat('#30343C', 0.5), X + sx * 27, 28, -17.5);
        b.box(0.3, 1.7, 0.2, k.mat('#17141D', 0.6), X + sx * 25.2, 12, -14.3);
      }
      b.box(5.6, 7, 0.5, cap, X, 3.5, -15.9);
      b.box(4.4, 6, 0.4, k.mat('#0E0D12', 0.9), X, 3, -15.72);
      const iron = k.mat('#2A2C33', 0.5, 0.3);
      for (let i = -3; i <= 3; i++) b.box(0.12, 6, 0.12, iron, X + i * 0.62, 3, -15.5);
      for (let j = 0; j < 6; j++) b.box(4.4, 0.12, 0.12, iron, X, 0.6 + j * 1.05, -15.5);
      for (const sx of [-1, 1]) {
        torch(b, k, glow, X + sx * 3.8, 4.2, -15.7);
        b.box(1.7, 5.2, 0.06, k.mat(sx < 0 ? '#2F4F7A' : '#B3261E', 0.85), X + sx * 9, 5.7, -15.93);
        b.box(0.7, 0.7, 0.05, k.mat('#E7C24A', 0.4, 0.3), X + sx * 9, 6.6, -15.88, 0, 0, Math.PI / 4);
        b.box(1.9, 0.14, 0.14, k.mat('#5E3F27', 0.8), X + sx * 9, 8.36, -15.9);
      }
      // The keep, over the wall.
      b.tbox(17, 21, 11, KEEP, k.per.stone, X, 10.5, -30);
      b.box(17.6, 0.4, 11.6, cap, X, 21.2, -30);
      merlons(b, k.mat('#B9B3A6', 0.95), X - 7.9, X + 7.9, 21.4, -24.6);
      for (const y of [12.6, 16.8]) for (const dx of [-5.2, 0, 5.2]) b.box(0.8, 2, 0.1, k.glassLit, X + dx, y, -24.46);
      b.box(2.4, 6.5, 0.06, k.mat('#B3261E', 0.85), X + 2.6, 15.2, -24.44);
      b.box(2.4, 6.5, 0.06, k.mat('#B3261E', 0.85), X - 2.6, 15.2, -24.44);
      // The yard: barrels, a straw dummy, a stall, hay.
      const wood = k.tmat('planks', '#9A6B3F');
      for (const [dx, dz] of [[13, -13.2], [14.3, -12.6], [13.6, -11.6]]) {
        b.cyl(0.55, 0.5, 1.2, 12, wood, X + dx, 0.6, dz);
        for (const y of [0.3, 0.9]) b.cyl(0.57, 0.57, 0.08, 12, iron, X + dx, y, dz);
      }
      const DX = X - 12;
      b.box(0.16, 2.3, 0.16, wood, DX, 1.15, -9.5);
      b.box(1.8, 0.14, 0.14, wood, DX, 1.75, -9.5);
      b.box(0.8, 1, 0.5, k.mat('#D9B94E', 0.95), DX, 1.5, -9.5);
      b.box(0.5, 0.5, 0.5, k.mat('#D9B94E', 0.95), DX, 2.4, -9.5);
      const SX = X + 17;
      for (const [dx, dz] of [[-1.6, -1], [1.6, -1], [-1.6, 1], [1.6, 1]]) b.box(0.14, 2.8, 0.14, wood, SX + dx, 1.4, -5 + dz);
      b.tbox(3.5, 0.9, 2.3, wood, k.per.planks, SX, 0.55, -5);
      b.box(3.9, 0.1, 2.8, k.mat('#B3261E', 0.85), SX, 2.86, -5, 0.14);
      for (let i = 0; i < 6; i++) b.add(new THREE.SphereGeometry(0.2, 8, 6), k.mat(['#D8452E', '#F5C518', '#3FB950'][i % 3], 0.6), SX - 1.2 + i * 0.48, 1.15, -4.7 + (i % 2) * 0.4);
      b.cyl(0.85, 0.85, 1.4, 14, k.mat('#D9B94E', 0.95), X - 19, 0.85, -12.5, 0, 0.4, Math.PI / 2);
      b.cyl(0.85, 0.85, 1.4, 14, k.mat('#D9B94E', 0.95), X - 20.2, 0.85, -10.8, 0, -0.3, Math.PI / 2);
      // Flags on the towers.
      const flags = [-1, 1].map((sx) => {
        const f = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 0.05), k.mat(sx < 0 ? '#E7C24A' : '#F4F1EA', 0.8));
        f.geometry.translate(1.1, 0, 0);
        f.position.set(X + sx * 27, 29, -17.5);
        extra.push(f);
        return f;
      });
      return (t) => flags.forEach((f, i) => (f.rotation.y = 0.35 * Math.sin(t * 2.2 + i) + 0.2));
    }),

  // The arena: a sand pit, stone stands, everybody watching.
  arena: (k, X) =>
    make(k, (b, flat) => {
      const STONE = k.tmat('stone', '#B9AE98');
      const TIER = [k.mat('#B3A891', 0.95), k.mat('#A69B85', 0.95)];
      const glow = FLAME();
      const CZ = -3;
      floor(flat, k, 'sand', '#DDBF88', X);
      const N = 46;
      const at = (a: number, r: number): [number, number] => [X + Math.sin(a) * r, CZ + Math.cos(a) * r];
      const shirts = ['#D8452E', '#3B82F6', '#3FB950', '#F5C518', '#A78BFA', '#F4F1EA', '#FB923C'].map((c) => k.mat(c, 0.85));
      const skins = ['#F2C9A0', '#C68E5E', '#8D5B3A'].map((c) => k.mat(c, 0.8));
      for (let i = 0; i < N; i++) {
        const a = ((40 + ((i + 0.5) / N) * 280) * Math.PI) / 180;
        const gate = Math.abs(a - Math.PI) < 0.16;
        // The pit wall, then the tiers rising behind it.
        if (!gate) {
          const [x, z] = at(a, 15.6);
          b.tbox(1.78, 2.4, 0.8, STONE, k.per.stone, x, 1.2, z, 0, a);
          if (i % 6 === 2) torch(b, k, glow, X + Math.sin(a) * 15.1, 3.1, CZ + Math.cos(a) * 15.1);
        }
        for (let j = 0; j < 5; j++) {
          const r = 17.3 + j * 2.3;
          const h = 2.7 + j * 1.5;
          const [x, z] = at(a, r);
          if (gate && j < 2) continue;
          b.box((2 * Math.PI * r * 280) / 360 / N + 0.12, h, 2.34, TIER[j % 2], x, h / 2, z, 0, a);
          for (const off of [-0.011, 0.011]) {
            const s = i * 31 + j * 7 + (off > 0 ? 3 : 0);
            if (hash(s) < 0.14 || (gate && j < 3)) continue;
            const [px, pz] = at(a + off * (30 / r), r - 0.2);
            b.box(0.56, 0.62, 0.42, shirts[Math.floor(hash(s + 1) * shirts.length)], px, h + 0.31, pz, 0, a);
            b.box(0.36, 0.36, 0.36, skins[Math.floor(hash(s + 2) * 3)], px, h + 0.8, pz, 0, a);
          }
        }
        if (i % 5 === 0) {
          const [x, z] = at(a, 28.6);
          b.cyl(0.08, 0.1, 5.4, 6, k.mat('#30343C', 0.5), x, 8.7 + 2.7, z);
          b.box(1.7, 0.95, 0.05, k.mat(['#B3261E', '#E7C24A', '#2F4F7A'][(i / 5) % 3], 0.85), x + Math.cos(a) * 0.9, 13.4, z - Math.sin(a) * 0.9, 0, a);
        }
      }
      // The barred gate at the far end, the box of whoever runs the games above it.
      const [gx, gz] = at(Math.PI, 15.7);
      b.box(5.2, 4.4, 1.2, k.mat('#8F8672', 0.95), gx, 2.2, gz - 0.2);
      b.box(4, 3.6, 1.1, k.mat('#0E0D12', 0.9), gx, 1.8, gz);
      const iron = k.mat('#2A2C33', 0.5, 0.3);
      for (let i = -3; i <= 3; i++) b.box(0.12, 3.6, 0.12, iron, gx + i * 0.58, 1.8, gz + 0.6);
      for (let j = 0; j < 4; j++) b.box(4, 0.12, 0.12, iron, gx, 0.5 + j * 0.95, gz + 0.6);
      b.box(7.4, 0.4, 5, TIER[0], gx, 5.9, gz - 3.4);
      for (const [dx, dz] of [[-3.4, -1.2], [3.4, -1.2], [-3.4, -5.6], [3.4, -5.6]]) b.box(0.2, 3.6, 0.2, k.mat('#E7C24A', 0.4, 0.3), gx + dx, 7.9, gz + dz);
      b.box(7.8, 0.2, 5.4, k.mat('#B3261E', 0.85), gx, 9.8, gz - 3.4);
      b.box(1.5, 2, 1.2, k.mat('#B3261E', 0.85), gx, 7.1, gz - 3.8);
      b.box(1.7, 1.2, 0.3, k.mat('#E7C24A', 0.4, 0.3), gx, 8.4, gz - 4.3);
      for (const sx of [-1, 1]) b.box(1.3, 3.4, 0.06, k.mat('#B3261E', 0.85), gx + sx * 2.9, 4, gz + 0.45);
      // Marks in the sand: a line down the middle, weapon racks at the sides.
      flat.box(0.2, 0.03, 22, k.mat('#F4F1EA', 0.9), X, 0.012, CZ);
      for (const sx of [-1, 1]) {
        b.box(2.4, 0.12, 0.12, k.mat('#5E3F27', 0.8), X + sx * 12.2, 1.5, CZ - 5.2);
        for (const dx of [-1.1, 1.1]) b.box(0.12, 1.5, 0.12, k.mat('#5E3F27', 0.8), X + sx * 12.2 + dx, 0.75, CZ - 5.2);
        for (const dx of [-0.6, 0, 0.6]) b.box(0.07, 1.7, 0.07, k.mat('#9AA1AB', 0.4, 0.3), X + sx * 12.2 + dx, 1, CZ - 5.05, 0.12);
      }
    }),

  // The shore.
  shore: (k, X) =>
    make(k, (b, flat, extra) => {
      floor(flat, k, 'sand', '#E6D3A3', X);
      flat.box(760, 0.03, 3, k.mat('#C9B584', 0.95), X, 0.01, -11.3);
      const waves = sea(extra, X, -11.6, 0.06);
      const surf = new THREE.Mesh(new THREE.PlaneGeometry(760, 0.55), new THREE.MeshBasicMaterial({ color: '#F6FBFF', transparent: true, opacity: 0.85 }));
      surf.rotation.x = -Math.PI / 2;
      extra.push(surf);
      // The pier.
      const wood = k.tmat('planks', '#8A6A47');
      const PXX = X + 11;
      b.tbox(2.8, 0.18, 31, wood, k.per.planks, PXX, 1.15, -22.5);
      b.tbox(2.8, 0.18, 3.6, wood, k.per.planks, PXX, 0.57, -5.3, 0.34);
      for (let z = -7; z >= -38; z -= 4.4) for (const sx of [-1, 1]) b.cyl(0.17, 0.17, 2.9, 8, k.tmat('bark', '#5E4630'), PXX + sx * 1.3, 0.55, z);
      b.box(0.12, 2.4, 0.12, k.mat('#30343C', 0.5), PXX + 1.3, 2.9, -37.8);
      b.box(0.3, 0.36, 0.3, k.bulbs, PXX + 1.3, 4.2, -37.8);
      b.box(0.12, 2.2, 0.12, k.mat('#30343C', 0.5), PXX - 1.3, 2.3, -7);
      b.box(0.3, 0.36, 0.3, k.bulbs, PXX - 1.3, 3.5, -7);
      // The lighthouse on its rock.
      const LX = X - 19;
      const rock = k.mat('#77767A', 0.95);
      ([[0, -24, 5], [-4.5, -22, 3.4], [4, -21.4, 3], [1.5, -27.5, 3.8], [-2.6, -19.4, 2.2], [5.6, -25.5, 2.4], [-7, -25, 2.2]] as number[][]).forEach(([dx, dz, r], i) => boulder(b, rock, LX + dx, dz, r, i * 5, 0.5));
      for (let i = 0; i < 5; i++) b.cyl(2.25 - (i + 1) * 0.15, 2.25 - i * 0.15, 3.1, 16, k.mat(i % 2 ? '#D8452E' : '#F4F1EA', 0.7), LX, 4.2 + i * 3.1, -24);
      b.cyl(2.3, 2.3, 0.3, 16, k.mat('#30343C', 0.5), LX, 18.3, -24);
      b.cyl(1.25, 1.25, 2, 10, k.bulbs, LX, 19.4, -24);
      b.add(new THREE.ConeGeometry(1.75, 1.7, 12), k.mat('#B3261E', 0.7), LX, 21.25, -24);
      b.box(0.9, 1.7, 0.1, k.mat('#3A2617', 0.8), LX, 3.6, -21.73);
      // A boat on the sand, driftwood, crates, grass on the dunes.
      const boat = rowboat(k, '#3F6F9F');
      boat.position.set(X - 6.4, 0, -7.6);
      boat.rotation.set(0, 2.2, 0.1);
      extra.push(boat);
      b.cyl(0.22, 0.26, 3.2, 8, k.tmat('bark', '#A39078'), X + 5, 0.22, -8.6, 0, 0.5, Math.PI / 2);
      b.box(0.9, 0.9, 0.9, k.mat('#B98548', 0.85), PXX - 3, 0.45, -5.2, 0, 0.3);
      b.box(0.7, 0.7, 0.7, k.mat('#A9763E', 0.85), PXX - 3.9, 0.35, -4.4, 0, -0.2);
      ([[-13, -4.6, 0.9], [15.5, -8.6, 0.7], [-22, -9, 1.3], [20, 2, 1]] as number[][]).forEach(([dx, dz, r], i) => boulder(b, rock, X + dx, dz, r, i * 3 + 40));
      const grassy = [k.mat('#9DAE62', 0.95), k.mat('#B7BC6C', 0.95)];
      for (let i = 0; i < 90; i++) {
        const x = X - 34 + hash(i * 2.3) * 68;
        const z = 1.5 + hash(i * 4.1) * 16;
        if (Math.abs(x - X) < 7 && z < 9) continue;
        b.add(new THREE.ConeGeometry(0.11, 0.7, 4), grassy[i % 2], x, 0.34, z);
      }
      hillsFar(b, k, X, ['#D9C48F', '#CDB67E'], [[-40, 34, 16], [36, 38, 20], [0, 46, 22]], 0.3);
      // Far out: an island, a sail.
      b.add(new THREE.SphereGeometry(30, 18, 10), k.mat('#5F8F5A', 0.98), X + 90, -6, -210, 0, 0, 0, 1, 0.4, 0.6);
      const sail = new THREE.Group();
      sail.add(k.box(5, 1.1, 1.6, k.mat('#5E3F27', 0.8), 0, 0.5, 0), k.box(0.16, 7, 0.16, k.mat('#5E3F27', 0.8), 0, 4.4, 0));
      const cloth = new THREE.Shape();
      cloth.moveTo(0, 0);
      cloth.lineTo(3.4, 0);
      cloth.lineTo(0, 5.8);
      cloth.closePath();
      const canvas = new THREE.Mesh(new THREE.ShapeGeometry(cloth), new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 0.9, side: THREE.DoubleSide }));
      canvas.position.set(0.15, 1.6, 0);
      sail.add(canvas);
      extra.push(sail);
      const birds = gulls(X - 6, -26);
      extra.push(birds.g);
      return (t) => {
        waves(t);
        surf.position.set(X, 0.075, -11.9 + Math.sin(t * 0.9) * 0.42);
        sail.position.set(X - 56 + ((t * 0.5) % 90), 0.1 + Math.sin(t * 1.1) * 0.12, -96);
        sail.rotation.z = Math.sin(t * 0.9) * 0.04;
        birds.tick(t);
      };
    }),

  // An island alone in the sea.
  island: (k, X) =>
    make(k, (b, _flat, extra) => {
      const CZ = -4;
      const sand = k.tmat('sand', '#E8D5A4');
      const waves = sea(extra, X, 330, -0.3, 760, false);
      b.add(new THREE.CylinderGeometry(17.5, 22, 1.3, 44), sand, X, -0.65, CZ);
      b.add(new THREE.CylinderGeometry(22, 27, 1, 44), k.mat('#CDBE8E', 0.95), X, -1.1, CZ);
      const surf = new THREE.Mesh(new THREE.RingGeometry(21.4, 22.3, 56), new THREE.MeshBasicMaterial({ color: '#F6FBFF', transparent: true, opacity: 0.8 }));
      surf.rotation.x = -Math.PI / 2;
      surf.position.set(X, -0.27, CZ);
      extra.push(surf);
      // Palms, a hut, a wreck in the sand.
      palm(b, k, X - 10.5, -9.5, 6.4, -1);
      palm(b, k, X - 13, -3.5, 5.4, -1.3);
      palm(b, k, X + 11.5, -11.5, 6.8, 1.1);
      palm(b, k, X + 8.4, -15.4, 5.6, 0.6);
      palm(b, k, X - 3.4, -17.4, 6, -0.4);
      const HX = X - 8.6;
      b.tbox(4, 2.6, 3.4, k.tmat('planks', '#C9A46A'), k.per.planks, HX, 1.3, -14.4);
      b.add(new THREE.ConeGeometry(3.5, 2.5, 4), k.mat('#B8923F', 0.95), HX, 3.85, -14.4, 0, Math.PI / 4);
      b.box(1.1, 1.9, 0.1, k.mat('#2A1D12', 0.8), HX + 0.4, 0.95, -12.66);
      const wreck = new THREE.Group();
      const dark = k.mat('#4A3324', 0.9);
      wreck.add(k.box(3.4, 3, 8, dark, 0, 0, 0), k.box(3.6, 0.3, 8.2, k.mat('#6B4A3A', 0.9), 0, 1.6, 0));
      for (let i = 0; i < 4; i++) wreck.add(k.box(0.24, 2.6, 0.24, dark, i % 2 ? 1.5 : -1.5, 2.6, -3 + i * 1.6));
      const mast = k.box(0.3, 7, 0.3, dark, 0, 3.6, 1.5);
      mast.rotation.z = 0.5;
      wreck.add(mast);
      wreck.position.set(X + 13.5, -0.3, -5.5);
      wreck.rotation.set(-0.3, 0.6, 0.35);
      extra.push(wreck);
      const rock = k.mat('#8C8A84', 0.95);
      ([[-15.5, -9, 1.3], [15.8, 1.5, 1], [3, -20, 1.6], [-6, 9.5, 0.9], [10, 9, 0.7], [-16.5, 3, 1.1]] as number[][]).forEach(([dx, dz, r], i) => boulder(b, rock, X + dx, dz, r, i * 6 + 9));
      b.cyl(0.5, 0.46, 1.1, 12, k.tmat('planks', '#9A6B3F'), X + 6.4, 0.4, -9.4, 0.4, 0.3, 1.3);
      b.box(0.8, 0.8, 0.8, k.mat('#B98548', 0.85), X + 5, 0.36, -10.6, 0.1, 0.5, 0.1);
      // Another rock far out, and the gulls.
      b.add(new THREE.SphereGeometry(16, 14, 8), k.mat('#6E7A6A', 0.98), X - 110, -3, -170, 0, 0, 0, 1, 0.5, 0.7);
      const birds = gulls(X + 2, -14);
      extra.push(birds.g);
      return (t) => {
        waves(t);
        surf.scale.setScalar(1 + 0.012 * Math.sin(t * 0.9));
        birds.tick(t);
      };
    }),

  // A town at the bottom of the sea.
  seabed: (k, X) =>
    make(k, (b, flat, extra) => {
      floor(flat, k, 'sand', '#CDBE93', X);
      k.house(b, X - 13.5, -12, { w: 8, d: 7, floors: 2, wall: 'siding', color: '#F2A7A0', roof: '#2F6F7A', door: '#2F5F94', shutters: '#F4F1EA', porch: true });
      k.house(b, X - 1, -12.5, { w: 7.6, d: 6.6, floors: 1, wall: 'siding', color: '#8FD3C8', roof: '#3A4A6A', door: '#D8452E', shutters: '#F4F1EA' });
      k.house(b, X + 11.5, -12, { w: 8, d: 7, floors: 2, wall: 'siding', color: '#F1D98A', roof: '#7A4B6E', door: '#2F7D4F', porch: true, chimney: true });
      k.lampPost(b, X - 4.2, -1.5);
      // Coral, rocks, an anchor.
      const corals = ['#F2708A', '#F59E4B', '#B678E8', '#F4E06B', '#FF8FB1'].map((c) => k.mat(c, 0.7));
      ([[-8.5, -5, 1], [9.5, -4.4, 1.2], [-17, -3, 1.4], [18.5, -8, 1.1], [5.5, -8.6, 0.8], [-21, -13, 1.6], [22, -1, 1], [-6, 4.5, 0.9], [13, 5, 1.2]] as number[][]).forEach(([dx, dz, s], i) => {
        const m = corals[i % corals.length];
        const x = X + dx;
        b.cyl(0.16 * s, 0.26 * s, 1.5 * s, 7, m, x, 0.75 * s, dz);
        for (let j = 0; j < 5; j++) {
          const a = j * 1.26 + i;
          b.cyl(0.1 * s, 0.14 * s, (0.9 + hash(i * 5 + j) * 0.6) * s, 6, m, x + Math.sin(a) * 0.42 * s, (0.9 + j * 0.16) * s, dz + Math.cos(a) * 0.42 * s, Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6);
        }
        b.add(new THREE.SphereGeometry(0.5 * s, 10, 7), corals[(i + 2) % corals.length], x + 0.9 * s, 0.2 * s, dz + 0.3 * s, 0, 0, 0, 1, 0.6, 1);
      });
      const rock = k.mat('#5F7480', 0.95);
      ([[-12, -2.6, 1], [15, -2, 1.3], [26, -14, 3], [-27, -6, 2.4], [-2, -24, 3.4], [20, -26, 4], [-34, -22, 5], [36, -30, 6]] as number[][]).forEach(([dx, dz, r], i) => boulder(b, rock, X + dx, dz, r, i * 7 + 2));
      const iron = k.mat('#3A3F48', 0.6, 0.3);
      b.box(0.22, 2.4, 0.22, iron, X + 7.4, 1.1, -3.6, 0, 0, 0.5);
      b.box(1.5, 0.2, 0.2, iron, X + 6.9, 2.06, -3.6, 0, 0, 0.5);
      b.add(new THREE.TorusGeometry(0.75, 0.11, 6, 12, Math.PI), iron, X + 7.95, 0.22, -3.6, 0, 0, Math.PI + 0.5);
      // A wreck lying on its side.
      const wreck = new THREE.Group();
      const dark = k.mat('#4A3A30', 0.9);
      wreck.add(k.box(6, 5, 20, dark, 0, 0, 0), k.box(6.4, 0.4, 20.4, k.mat('#5E4A3A', 0.9), 0, 2.7, 0));
      const mast = k.box(0.45, 13, 0.45, dark, 0.5, 8.5, 2);
      mast.rotation.z = 0.2;
      const yard = k.box(6, 0.26, 0.26, dark, 0.8, 11, 2);
      wreck.add(mast, yard);
      for (let i = 0; i < 6; i++) wreck.add(k.box(0.3, 3, 0.3, dark, i % 2 ? 2.8 : -2.8, 3.6, -8 + i * 3));
      wreck.position.set(X - 25, 1.2, -25);
      wreck.rotation.set(0.05, 0.55, 0.3);
      extra.push(wreck);
      // Kelp that sways, fish, light coming down.
      const greens = [k.mat('#2F8F5A', 0.8), k.mat('#3FA56A', 0.8), k.mat('#237A52', 0.8)];
      const kelp: THREE.Mesh[] = [];
      ([[-19, -8], [-20.2, -9.4], [-18, -10], [19.5, -11], [21, -12.4], [17.5, -15.5], [-7.5, -17.5], [5.5, -18], [-30, -4], [-29, -5.6], [30, -8], [31.4, -6.4], [-11, 6], [16, 7], [0.5, -19.5], [25, -20], [-16, -19]] as number[][]).forEach(([dx, dz], i) => {
        const h = 4.5 + hash(i * 3 + 1) * 6;
        const geo = new THREE.BoxGeometry(0.46, h, 0.1, 1, 6, 1);
        geo.translate(0, h / 2, 0);
        const m = new THREE.Mesh(geo, greens[i % 3]);
        m.position.set(X + dx, 0, dz);
        m.rotation.y = hash(i) * 3;
        kelp.push(m);
        extra.push(m);
      });
      const fishMat = ['#F59E4B', '#E7EEF5', '#F4E06B'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
      const fish = Array.from({ length: 16 }, (_, i) => {
        const g = new THREE.Group();
        const m = fishMat[i % 3];
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.09), m);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.05), m);
        tail.position.x = -0.38;
        g.add(body, tail);
        extra.push(g);
        return { g, dir: i % 4 < 2 ? 1 : -1, y: 3.2 + hash(i * 3) * 6.5, z: -3 - hash(i * 5) * 20, off: hash(i * 7) * 70, v: 1.1 + hash(i * 9) * 1.2 };
      });
      const shaftMat = new THREE.MeshBasicMaterial({ color: '#C9FBF4', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const shafts = [-22, -9, 4, 15, 27].map((dx, i) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(4 + (i % 2) * 2.5, 60), shaftMat);
        m.position.set(X + dx, 22, -14 - i * 5);
        m.rotation.z = 0.32;
        extra.push(m);
        return m;
      });
      return (t) => {
        kelp.forEach((m, i) => {
          m.rotation.z = 0.13 * Math.sin(t * 0.8 + i * 1.7);
          m.rotation.x = 0.07 * Math.sin(t * 0.6 + i * 2.3);
        });
        for (const f of fish) {
          const u = ((t * f.v + f.off) % 70) - 35;
          f.g.position.set(X + f.dir * u, f.y + Math.sin(t * 1.3 + f.off) * 0.25, f.z);
          f.g.rotation.y = (f.dir > 0 ? 0 : Math.PI) + Math.sin(t * 6 + f.off) * 0.12;
        }
        shafts.forEach((m, i) => (m.position.x += Math.sin(t * 0.3 + i) * 0.002));
        shaftMat.opacity = 0.06 + 0.02 * Math.sin(t * 0.7);
      };
    }),

  // The desert.
  desert: (k, X) =>
    make(k, (b, flat) => {
      floor(flat, k, 'sand', '#E3C58B', X);
      const dune = [k.tmat('sand', '#DDBB7E'), k.tmat('sand', '#E8CC95'), k.tmat('sand', '#D6B272')];
      ([[-46, -62, 36, 0.22], [34, -78, 46, 0.2], [-6, -118, 64, 0.2], [66, -42, 28, 0.2], [-76, -30, 30, 0.2], [-24, -19, 9, 0.2], [26, -23, 11, 0.2], [-110, -90, 50, 0.22], [110, -100, 56, 0.2]] as number[][]).forEach(([dx, dz, r, sy], i) =>
        b.add(new THREE.SphereGeometry(r, 20, 10), dune[i % 3], X + dx, -r * sy * 0.3, dz, 0, 0, 0, 1, sy, 1),
      );
      // Mesas a long way off.
      const red = [k.tmat('rock', '#B7694A'), k.tmat('rock', '#A95C40')];
      ([[-90, -165, 44, 40, 30], [56, -185, 64, 32, 40], [124, -130, 30, 48, 26], [-150, -120, 36, 34, 30], [-10, -215, 50, 26, 34]] as number[][]).forEach(([dx, dz, w, h, d], i) => {
        b.tbox(w, h, d, red[i % 2], 12, X + dx, h / 2 - 1, dz);
        b.tbox(w * 0.78, h * 0.28, d * 0.8, red[(i + 1) % 2], 12, X + dx + w * 0.04, h + h * 0.14 - 1, dz);
        b.box(w + 0.6, 1.2, d + 0.6, k.mat('#8F4A33', 0.95), X + dx, h * 0.62, dz);
      });
      // Cactuses, bones, a small oasis.
      const green = k.mat('#3F8F4A', 0.9);
      ([[-9.5, -8, 1], [11, -6.6, 1.15], [-16, -15, 1.3], [17, -17, 1], [5.4, -19, 1.2], [-4.6, -13.6, 0.7], [23, -9, 0.9], [-26, -4, 1.1]] as number[][]).forEach(([dx, dz, s], i) => {
        const x = X + dx;
        b.cyl(0.4 * s, 0.46 * s, 3.6 * s, 9, green, x, 1.8 * s, dz);
        b.add(new THREE.SphereGeometry(0.4 * s, 9, 6), green, x, 3.6 * s, dz);
        const side = i % 2 ? 1 : -1;
        b.cyl(0.26 * s, 0.26 * s, 1.1 * s, 8, green, x + side * 0.75 * s, 1.7 * s, dz, 0, 0, Math.PI / 2);
        b.cyl(0.26 * s, 0.26 * s, 1.3 * s, 8, green, x + side * 1.2 * s, 2.3 * s, dz);
        if (i % 3 !== 1) {
          b.cyl(0.22 * s, 0.22 * s, 0.9 * s, 8, green, x - side * 0.65 * s, 2.3 * s, dz, 0, 0, Math.PI / 2);
          b.cyl(0.22 * s, 0.22 * s, 0.9 * s, 8, green, x - side * 1.0 * s, 2.7 * s, dz);
        }
      });
      const bone = k.mat('#EFE9DA', 0.85);
      const RX = X + 7;
      b.box(0.24, 0.24, 3.2, bone, RX, 0.5, -3.8);
      for (let i = 0; i < 5; i++)
        for (const sx of [-1, 1]) {
          b.box(0.12, 1.25, 0.12, bone, RX + sx * 0.42, 0.85, -5 + i * 0.6, 0, 0, -sx * 0.55);
          b.box(0.12, 0.7, 0.12, bone, RX + sx * 0.72, 0.5, -5 + i * 0.6, 0, 0, sx * 0.35);
        }
      b.box(0.75, 0.6, 0.95, bone, RX, 0.4, -1.75, 0.15);
      for (const sx of [-1, 1]) b.box(0.6, 0.12, 0.12, bone, RX + sx * 0.6, 0.7, -2, 0, 0, sx * 0.5);
      const OX = X - 16.5;
      flat.cyl(3.4, 3.4, 0.05, 26, k.mat('#3E9FCC', 0.15), OX, 0.02, -8.4);
      flat.cyl(4.6, 4.6, 0.04, 26, k.mat('#8FAE5A', 0.95), OX, 0.012, -8.4);
      palm(b, k, OX - 3.4, -10.4, 6.2, -1);
      palm(b, k, OX + 2.8, -11.4, 5.2, 0.9);
      const rock = k.mat('#B08A62', 0.95);
      ([[-12.6, -6.4, 0.8], [3.2, -8, 0.6], [14, -11, 1.2], [-21, -12, 1], [20, -3, 0.7]] as number[][]).forEach(([dx, dz, r], i) => boulder(b, rock, X + dx, dz, r, i * 5 + 3));
      // A signpost nobody can read any more.
      const wood = k.mat('#9A7B55', 0.9);
      b.box(0.14, 2.8, 0.14, wood, X + 3.6, 1.35, -6.4, 0, 0, 0.12);
      b.box(1.3, 0.3, 0.06, wood, X + 3.9, 2.4, -6.34, 0, 0, 0.1);
      b.box(1.1, 0.3, 0.06, wood, X + 3, 1.95, -6.34, 0, 0, -0.14);
    }),

  // The edge of a chasm, one bridge across.
  cliff: (k, X) =>
    make(k, (b, flat) => {
      const ROCK = k.tmat('rock', '#7B766E');
      const GRASS = k.tmat('grass', '#6FA356');
      b.tbox(420, 76, 86, ROCK, k.per.rock, X, -38, 33);
      flat.tbox(420, 0.04, 86, GRASS, k.per.grass, X, 0, 33);
      b.tbox(420, 76, 180, ROCK, k.per.rock, X, -38, -124);
      flat.tbox(420, 0.04, 180, GRASS, k.per.grass, X, 0, -124);
      flat.box(420, 0.1, 24, new THREE.MeshBasicMaterial({ color: '#10141C' }), X, -62, -22);
      flat.box(420, 0.1, 4.5, k.mat('#5FA9D8', 0.3), X, -61.9, -23);
      // Stones along both edges.
      const rock = k.mat('#8C8A84', 0.95);
      for (let i = 0; i < 46; i++) {
        const x = X - 50 + i * 2.2 + hash(i) * 0.8;
        if (Math.abs(x - X) > 2.2) boulder(b, rock, x, -9.7 + hash(i * 3) * 0.5, 0.45 + hash(i * 5) * 0.5, i);
        if (Math.abs(x - X) > 2.2 && i % 2) boulder(b, rock, x + 0.6, -34.3 - hash(i * 7) * 0.6, 0.5 + hash(i * 9) * 0.5, i + 80);
      }
      // The bridge: planks, two ropes, four posts.
      const wood = k.tmat('planks', '#8A6A47');
      const rope = k.mat('#C9B48A', 0.9);
      const sag = (u: number): number => -0.15 * Math.sin(Math.PI * u);
      for (let i = 0; i < 31; i++) {
        const u = i / 30;
        const z = -10.1 - u * 24;
        b.box(1.9, 0.08, 0.64, wood, X, 0.02 + sag(u), z);
        for (const sx of [-1, 1]) {
          b.box(0.06, 0.06, 0.84, rope, X + sx * 0.98, 1.08 + sag(u) * 3.2, z);
          if (i % 3 === 0) b.box(0.035, 1.06 + sag(u) * 2.2, 0.035, rope, X + sx * 0.98, 0.55 + sag(u) * 2, z);
        }
      }
      for (const z of [-9.7, -34.5]) for (const sx of [-1, 1]) b.box(0.26, 2, 0.26, k.mat('#5E4630', 0.85), X + sx * 0.98, 1, z);
      b.box(0.26, 0.3, 0.26, k.bulbs, X + 0.98, 2.15, -9.7);
      // A bare tree, a cairn, grass, pines and mountains on the far side.
      deadTree(b, k, X - 7.5, -6.4, 0.95);
      for (let i = 0; i < 5; i++) b.add(new THREE.DodecahedronGeometry(0.62 - i * 0.09, 0), rock, X + 6, 0.3 + i * 0.5, -7.4, hash(i), hash(i + 1) * 3, 0, 1, 0.6, 1);
      ([[-14, -5, 1.1], [12.5, -3.6, 0.8], [-22, 2, 1.5], [18, -8, 1.3]] as number[][]).forEach(([dx, dz, r], i) => boulder(b, rock, X + dx, dz, r, i * 4 + 30));
      const tuft = [k.mat('#5E9A4A', 0.95), k.mat('#7DB45E', 0.95)];
      for (let i = 0; i < 80; i++) b.add(new THREE.ConeGeometry(0.1, 0.5, 4), tuft[i % 2], X - 32 + hash(i * 2.1) * 64, 0.25, -9 + hash(i * 3.7) * 22);
      for (let i = 0; i < 34; i++) k.pine(b, X - 62 + hash(i * 1.7) * 124, -38 - hash(i * 2.9) * 40, 1.5 + hash(i) * 1.3);
      mountains(b, k, X, '#6E7A8C', [[-100, -200, 56, 86], [30, -240, 76, 118], [150, -190, 60, 92], [-200, -160, 50, 74], [240, -230, 70, 100]]);
    }),

  // Underground.
  cave: (k, X) =>
    make(k, (b, flat) => {
      const ROCK = k.tmat('rock', '#4F4A58');
      const DARK = k.tmat('rock', '#3A3642');
      const glow = FLAME();
      floor(flat, k, 'rock', '#5E5964', X);
      b.tbox(150, 34, 8, ROCK, k.per.rock, X, 15, -52);
      for (const sx of [-1, 1]) b.tbox(8, 34, 130, ROCK, k.per.rock, X + sx * 34, 15, -6, 0, -sx * 0.12);
      b.tbox(150, 6, 140, DARK, k.per.rock, X, 29, -8);
      const lump = k.mat('#48434F', 0.95);
      for (let i = 0; i < 22; i++) {
        const side = i % 2 ? 1 : -1;
        const back = i < 8;
        boulder(b, lump, back ? X - 40 + i * 11 : X + side * (27 + hash(i) * 4), back ? -46 - hash(i * 3) * 3 : -40 + (i - 8) * 3.6, 3.5 + hash(i * 5) * 5, i * 3, 0.3);
      }
      // Stone teeth from the roof and from the floor.
      const tooth = k.mat('#575260', 0.95);
      for (let i = 0; i < 46; i++) {
        const h = 3 + hash(i * 3.1) * 8;
        b.add(new THREE.ConeGeometry(0.5 + hash(i * 1.3) * 1.1, h, 6), tooth, X - 30 + hash(i * 2.7) * 60, 26 - h / 2, -46 + hash(i * 4.3) * 56, Math.PI, hash(i));
      }
      for (let i = 0; i < 30; i++) {
        const x = X - 28 + hash(i * 3.9 + 1) * 56;
        const z = -44 + hash(i * 2.3 + 2) * 50;
        if (Math.abs(x - X) < 15 && z > -12) continue;
        const h = 1.4 + hash(i * 1.9) * 5;
        b.add(new THREE.ConeGeometry(0.4 + h * 0.13, h, 6), tooth, x, h / 2 - 0.1, z, 0, hash(i));
      }
      // Crystals and mushrooms that give their own light.
      const cry = [new THREE.MeshStandardMaterial({ color: '#8FF0FF', emissive: '#35C8F5', emissiveIntensity: 1.5, roughness: 0.3 }), new THREE.MeshStandardMaterial({ color: '#D9A8FF', emissive: '#9B5CF0', emissiveIntensity: 1.4, roughness: 0.3 })];
      ([[-13, -11, 1], [15, -15, 1.3], [6.5, -24, 1.6], [-21, -24, 1.4], [23, -4, 0.9], [-6, -32, 1.8], [-24, -2, 0.8]] as number[][]).forEach(([dx, dz, s], i) => {
        for (let j = 0; j < 6; j++) {
          const h = (1.3 + hash(i * 7 + j) * 2.4) * s;
          const a = j * 1.05 + i;
          b.box(0.42 * s, h, 0.42 * s, cry[i % 2], X + dx + Math.sin(a) * 0.55 * s, h * 0.42, dz + Math.cos(a) * 0.55 * s, Math.cos(a) * 0.4, a, -Math.sin(a) * 0.4);
        }
      });
      const shroom = new THREE.MeshStandardMaterial({ color: '#A8FFD0', emissive: '#3FE0A0', emissiveIntensity: 1.2, roughness: 0.5 });
      for (let i = 0; i < 18; i++) {
        const side = i % 2 ? 1 : -1;
        const x = X + side * (16 + hash(i * 3) * 10);
        const z = -2 - hash(i * 5) * 30;
        const s = 0.5 + hash(i * 7) * 0.7;
        b.cyl(0.07 * s, 0.09 * s, 0.6 * s, 6, k.mat('#E9E4D6', 0.8), x, 0.3 * s, z);
        b.add(new THREE.SphereGeometry(0.32 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), shroom, x, 0.56 * s, z);
      }
      // The mine: rails into a tunnel, timber, a cart of ore.
      const MX = X - 10.5;
      const wood = k.tmat('planks', '#6B4A3A');
      const iron = k.mat('#3A3C44', 0.5, 0.3);
      for (const dx of [-0.6, 0.6]) b.box(0.12, 0.12, 62, iron, MX + dx, 0.12, -18);
      for (let i = 0; i < 40; i++) b.box(1.9, 0.1, 0.3, wood, MX, 0.05, 12 - i * 1.55);
      b.box(5.4, 5.6, 0.5, new THREE.MeshBasicMaterial({ color: '#020204' }), MX, 2.8, -47.6);
      for (const z of [-47.2, -36, -24]) {
        for (const dx of [-2.6, 2.6]) b.tbox(0.5, 5.6, 0.5, wood, k.per.planks, MX + dx, 2.8, z);
        b.tbox(6.2, 0.5, 0.5, wood, k.per.planks, MX, 5.8, z);
      }
      b.box(1.7, 1, 2.3, k.mat('#5A4A44', 0.6, 0.3), MX, 1, -8.6);
      b.box(1.9, 0.12, 2.5, iron, MX, 1.52, -8.6);
      for (const dx of [-0.75, 0.75]) for (const dz of [-0.7, 0.7]) b.cyl(0.3, 0.3, 0.14, 12, iron, MX + dx, 0.36, -8.6 + dz, 0, 0, Math.PI / 2);
      for (let i = 0; i < 6; i++) b.box(0.42, 0.42, 0.42, i % 3 ? k.mat('#6E6A72', 0.9) : cry[0], MX - 0.5 + hash(i) * 1, 1.72, -9.3 + hash(i * 3) * 1.4, hash(i), hash(i * 2), 0);
      // Torches, a black pool.
      for (const [dx, dz] of [[-5.2, -3.2], [7.6, -9.4], [-17, -16], [14.5, -24]]) {
        b.box(0.16, 2.7, 0.16, wood, X + dx, 1.35, dz);
        torch(b, k, glow, X + dx, 2.9, dz);
      }
      flat.cyl(5.2, 5.2, 0.04, 30, k.mat('#0E1A2B', 0.08, 0.3), X + 16.5, 0.02, -8.5);
    }),

  // A frozen lake.
  ice: (k, X) =>
    make(k, (b, flat) => {
      floor(flat, k, 'sand', '#EEF3F9', X);
      const snow = k.tmat('sand', '#F4F7FB');
      flat.add(new THREE.CylinderGeometry(38, 38, 0.04, 56), k.mat('#BBDCF0', 0.16, 0.2), X, 0.012, -15, 0, 0, 0, 1.3, 1, 0.82);
      // The crack that runs across it, and its branches.
      const crack = k.mat('#3D6E94', 0.5);
      let cx = X - 13;
      let cz = -2.5;
      for (let i = 0; i < 12; i++) {
        const a = -0.55 + (hash(i * 3.3) - 0.5) * 1.3;
        const len = 2 + hash(i * 1.7) * 1.8;
        const nx = cx + Math.cos(a) * len;
        const nz = cz + Math.sin(a) * len;
        flat.box(len + 0.06, 0.05, 0.1, crack, (cx + nx) / 2, 0.03, (cz + nz) / 2, 0, -a);
        if (i % 3 === 1) flat.box(1.6, 0.05, 0.06, crack, cx + 0.5, 0.03, cz - 0.6, 0, -a + 1.1);
        cx = nx;
        cz = nz;
      }
      // A fishing hole, a stool, a rod.
      const HX = X + 4.4;
      flat.cyl(0.85, 0.85, 0.06, 18, new THREE.MeshBasicMaterial({ color: '#0C2238' }), HX, 0.03, -3.4);
      b.add(new THREE.TorusGeometry(0.95, 0.14, 6, 18), snow, HX, 0.05, -3.4, Math.PI / 2);
      b.box(0.5, 0.08, 0.5, k.mat('#9A6B3F', 0.85), HX + 1.5, 0.55, -3.6);
      for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) b.box(0.06, 0.55, 0.06, k.mat('#9A6B3F', 0.85), HX + 1.5 + dx, 0.275, -3.6 + dz);
      b.box(0.04, 1.9, 0.04, k.mat('#5E3F27', 0.8), HX + 0.75, 0.9, -3.5, 0, 0, 0.7);
      // Igloos, blocks of ice, a sled, a pole with a lantern and a red flag where the ice is thin.
      for (const [dx, dz, r] of [[-14, -13, 2.8], [-20, -8.6, 2.2]]) {
        b.add(new THREE.SphereGeometry(r, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), snow, X + dx, 0, dz);
        b.add(new THREE.CylinderGeometry(r * 0.42, r * 0.42, r * 0.8, 12, 1, false, 0, Math.PI), snow, X + dx + r * 0.5, 0, dz + r * 0.86, Math.PI / 2, 0.52, Math.PI / 2);
        b.box(r * 0.5, r * 0.56, 0.1, k.mat('#141B2A', 0.8), X + dx + r * 0.72, r * 0.28, dz + r * 1.2, 0, 0.52);
      }
      const blue = k.mat('#A5D6F2', 0.14, 0.2);
      for (let i = 0; i < 8; i++) {
        const h = 2 + hash(i * 3) * 4.6;
        b.box(0.9 + hash(i) * 0.9, h, 0.8 + hash(i * 2) * 0.7, blue, X + 14 + hash(i * 5) * 5, h * 0.45, -15 + hash(i * 7) * 5, (hash(i * 9) - 0.5) * 0.5, hash(i) * 3, (hash(i * 11) - 0.5) * 0.5);
      }
      const wood = k.mat('#9A6B3F', 0.85);
      b.box(0.8, 0.08, 1.8, wood, X - 6.4, 0.34, -5.4, 0, 0.4);
      for (const dx of [-0.34, 0.34]) b.box(0.07, 0.26, 2, k.mat('#5E3F27', 0.8), X - 6.4 + dx, 0.14, -5.4, 0, 0.4);
      b.box(0.14, 3.4, 0.14, wood, X - 4.6, 1.7, -2);
      b.box(0.3, 0.36, 0.3, k.bulbs, X - 4.6, 3.56, -2);
      b.box(0.08, 2.6, 0.08, wood, X + 8.6, 1.3, -9.4);
      b.box(0.9, 0.55, 0.04, k.mat('#D8452E', 0.8), X + 9.08, 2.3, -9.4);
      // Snow banks round the lake, pines, white peaks.
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const r = 6 + hash(i * 3) * 7;
        if (Math.cos(a) > 0.6 && Math.abs(Math.sin(a)) < 0.55) continue;
        b.add(new THREE.SphereGeometry(r, 14, 8), snow, X + Math.sin(a) * 54, -r * 0.55, -15 + Math.cos(a) * 36, 0, 0, 0, 1.4, 0.7, 1);
      }
      for (let i = 0; i < 18; i++) k.pine(b, X - 56 + i * 6.6 + hash(i) * 3, -56 - hash(i * 3) * 16, 1.6 + hash(i * 2));
      mountains(b, k, X, '#B7C6DA', [[-110, -200, 60, 80], [20, -250, 84, 116], [140, -200, 64, 88], [-220, -170, 52, 70]]);
    }),

  // The moon.
  moon: (k, X) =>
    make(k, (b, flat, extra) => {
      floor(flat, k, 'rock', '#9B9DA4', X);
      const rim = k.mat('#B3B5BC', 0.95);
      const pit = k.mat('#7C7E86', 0.98);
      ([[-9.5, -8.4, 3], [12.5, -13.5, 4.6], [3, -27, 7.5], [-24, -22, 6], [24.5, -4, 2.6], [-17, 3, 2], [7, 5, 1.5], [36, -30, 9], [-44, -40, 11], [-3.2, -5.6, 0.9]] as number[][]).forEach(([dx, dz, r]) => {
        b.add(new THREE.TorusGeometry(r, r * 0.17, 8, 26), rim, X + dx, 0, dz, Math.PI / 2, 0, 0, 1, 1, 0.55);
        flat.cyl(r * 0.92, r * 0.92, 0.04, 24, pit, X + dx, 0.012, dz);
      });
      const rock = k.mat('#8A8C94', 0.95);
      for (let i = 0; i < 26; i++) {
        const x = X - 34 + hash(i * 2.9) * 68;
        const z = -34 + hash(i * 4.7) * 42;
        if (Math.abs(x - X) < 4 && z > -6) continue;
        boulder(b, rock, x, z, 0.25 + hash(i * 1.3) * 0.8, i * 3);
      }
      hillsFar(b, k, X, ['#8E9098', '#84868E', '#989AA2'], [[-70, -130, 40], [30, -160, 56], [100, -120, 36], [-150, -110, 44], [170, -170, 60], [-20, -230, 70]], 0.5);
      // The habitat: a dome, its airlock, a second dome down a tube.
      const HX = X - 14.5;
      const shell = k.mat('#E9EDF2', 0.4, 0.2);
      const trim = k.mat('#9AA1AB', 0.4, 0.3);
      b.add(new THREE.SphereGeometry(5.6, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), shell, HX, 0.6, -16);
      b.cyl(5.8, 6, 0.8, 24, trim, HX, 0.4, -16);
      b.box(2.4, 2.8, 3.4, shell, HX + 3.4, 1.4, -11.4, 0, 0.6);
      b.box(1.2, 2.1, 0.1, k.mat('#2A2C33', 0.5, 0.3), HX + 4.38, 1.15, -10, 0, 0.6);
      for (const a of [-0.9, -0.3, 0.3]) b.box(1.1, 0.8, 0.12, k.glassLit, HX + Math.sin(a) * 5.05, 2.6, -16 + Math.cos(a) * 5.05, -0.3, a);
      b.cyl(1.1, 1.1, 7, 12, trim, HX - 6.6, 1.3, -20.5, 0, 0.9, Math.PI / 2);
      b.add(new THREE.SphereGeometry(3.4, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), shell, HX - 10.8, 0.4, -25.5);
      b.cyl(3.6, 3.7, 0.6, 18, trim, HX - 10.8, 0.3, -25.5);
      b.cyl(0.08, 0.08, 4.4, 6, trim, HX - 1, 7.6, -17);
      b.add(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: '#FF4A3D' }), HX - 1, 9.9, -17);
      // Solar panels, a dish, a rover, a flag of nobody's.
      const cell = k.mat('#1F3F78', 0.2, 0.3);
      for (let i = 0; i < 3; i++) {
        b.cyl(0.08, 0.1, 1.6, 6, trim, X + 12 + i * 3.1, 0.8, -9.2 - i * 0.6);
        b.box(2.7, 0.08, 1.7, cell, X + 12 + i * 3.1, 1.75, -9.2 - i * 0.6, -0.6);
        b.box(2.8, 0.04, 0.06, trim, X + 12 + i * 3.1, 1.76, -9.2 - i * 0.6, -0.6);
      }
      b.cyl(0.1, 0.14, 2.6, 6, trim, X - 5.6, 1.3, -22);
      b.add(new THREE.ConeGeometry(1.7, 0.7, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#E9EDF2', roughness: 0.4, side: THREE.DoubleSide }), X - 5.6, 3, -21.8, -2.2, 0.3);
      const RX = X + 18;
      b.box(2.2, 0.5, 1.4, shell, RX, 0.95, -19);
      for (const dx of [-0.9, 0, 0.9]) for (const dz of [-0.85, 0.85]) b.cyl(0.36, 0.36, 0.24, 10, k.mat('#2A2C33', 0.7), RX + dx, 0.36, -19 + dz, Math.PI / 2);
      b.cyl(0.05, 0.05, 1.4, 6, trim, RX + 0.7, 1.9, -19);
      b.box(0.4, 0.26, 0.3, k.mat('#2A2C33', 0.5), RX + 0.7, 2.65, -19);
      b.box(1.3, 0.05, 0.9, cell, RX - 0.5, 1.3, -19, 0, 0, 0.2);
      b.cyl(0.04, 0.04, 3.5, 6, trim, X + 6.6, 1.75, -5.6);
      b.box(1.5, 0.04, 0.04, trim, X + 7.35, 3.46, -5.6);
      b.box(1.5, 0.95, 0.03, k.mat('#F28C28', 0.8), X + 7.35, 2.96, -5.6);
      b.cyl(0.26, 0.26, 0.04, 16, k.mat('#F4F1EA', 0.8), X + 7.35, 2.96, -5.58, Math.PI / 2);
      // The Earth.
      const earthTex = canvasTex(256, 128, (g) => {
        g.fillStyle = '#2B6CD4';
        g.fillRect(0, 0, 256, 128);
        for (let i = 0; i < 26; i++) {
          g.fillStyle = i % 3 ? '#3F9A52' : '#8FB35A';
          g.beginPath();
          g.ellipse(hash(i * 3.1) * 256, 18 + hash(i * 5.3) * 92, 8 + hash(i * 7.7) * 22, 5 + hash(i * 9.1) * 12, hash(i) * 3, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = 'rgba(255,255,255,0.8)';
        for (let i = 0; i < 30; i++) {
          g.beginPath();
          g.ellipse(hash(i * 2.3 + 40) * 256, hash(i * 4.1 + 40) * 128, 10 + hash(i * 6.7) * 26, 2 + hash(i * 8.3) * 5, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillRect(0, 0, 256, 9);
        g.fillRect(0, 119, 256, 9);
      });
      const earth = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 20), new THREE.MeshBasicMaterial({ map: earthTex, fog: false }));
      earth.position.set(X - 62, 84, -330);
      earth.rotation.z = 0.4;
      extra.push(earth);
      return (t) => {
        earth.rotation.y = t * 0.02;
      };
    }),
};
