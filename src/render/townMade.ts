import * as THREE from 'three';
import { makeWater } from './kit/water';
import { ERA_SPEC } from '@shared/eras';
import { histHome } from './kit/histHomes';
import { histObject } from './kit/histObjects';
import { landmarkFoot } from './kit/footprint';
import { prop, type PropKind } from './kit/props';
import type { TownMood } from '@shared/town';
import type { MadeGround, MadePlace, MadeSlot, MadeWorld } from '@shared/townWorld';
import { hash } from './blox3d';
import type { Batch, Mood, Tex } from './town3d';
import type { World, WorldEnv, WorldKit } from './townWorlds';
import { cloudSea, hamlet, jag, lights, rope, ropeBridge, skyline, spire, swing, uvScale } from './townSpikes';
import { GAP, TONES, balloon, city, cityOverhead, cloudsAround, landSlab, street, tower } from './townBalloons';
import { bigMoon, iceFloe, pier, placeParts, ruins, shipDeck } from './townParts';

// A made world (shared/townWorld.ts): a story's own world, written by the AI, built here place by place from parts.
// Same rules as every world: the camera stands on the +z side looking towards -z, the people at the spot (y 0),
// with room for a crowd to each side and behind.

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

// ── The world's light ───────────────────────────────────────────────────────
const TINT: Record<MadeWorld['tint'], Partial<Mood>> = {
  blue: {},
  pink: { top: '#9E3F8E', mid: '#F29CC4', low: '#FFE0EC', fog: '#F6CFE0', hemiSky: '#FFD9EA', sun: '#FFE6F0' },
  gold: { top: '#B8621C', mid: '#F2B86A', low: '#FFF0CF', fog: '#F5DDAF', hemiSky: '#FFE3B5', sun: '#FFE2B0' },
  green: { top: '#17705F', mid: '#7FD1B9', low: '#E2FFF2', fog: '#CBEFE0', hemiSky: '#D6FFF0', sun: '#F0FFF6' },
  purple: { top: '#33196E', mid: '#9A72E0', low: '#E6D9FF', fog: '#D3C4F2', hemiSky: '#E2D6FF', sun: '#F2EAFF' },
  red: { top: '#5E0C10', mid: '#D9503A', low: '#FFC09A', fog: '#E89A7A', hemiSky: '#FFC4A8', sun: '#FFD2B8' },
  grey: { top: '#4E5866', mid: '#93A0AF', low: '#D7DEE6', fog: '#C2CBD5', hemiSky: '#DCE3EA', sun: '#EEF2F6', sunPower: 1.6 },
};

/** The edge of the drop on each raised ground, from the spot, and which way is out (see WorldEnv.lip). */
const MADE_LIP: Partial<Record<MadeGround, { x: number; z: number; ox: number; oz: number }>> = {
  ledge: { x: 3.2, z: 1.6, ox: 0, oz: 1 },
  spire: { x: -15, z: 0, ox: -1, oz: 0 },
  island: { x: -15.7, z: 0, ox: -1, oz: 0 },
  cloud: { x: -18.4, z: 0, ox: -1, oz: 0 },
  bridge: { x: -5, z: 1.55, ox: 0, oz: 1 },
  roof: { x: -15.4, z: 0, ox: -1, oz: 0 },
  branch: { x: -15.2, z: -1, ox: -1, oz: 0 },
};

/** Where a made place's drop is (none under the sea: nobody falls there). */
export function madeLip(w: MadeWorld, slot: string): WorldEnv['lip'] {
  if (w.below === 'deep') return undefined;
  const p = w.places[slot as MadeSlot];
  return p ? MADE_LIP[p.ground] : undefined;
}

/** How far the eye sees in a world: further when something is meant to be seen far off. */
const reach = (w: MadeWorld): number => (w.far.includes('city above') || w.far.includes('town below') ? 820 : w.far.includes('planets') ? 700 : 430);

/** The light, the weather and the giant's footing of a made world. */
export function madeEnv(w: MadeWorld): WorldEnv {
  const far = reach(w);
  const tinted = (mood: TownMood, m: Mood): Partial<Mood> => (mood === 'day' ? TINT[w.tint] : mood === 'sunset' && w.tint !== 'blue' ? { mid: TINT[w.tint].mid ?? m.mid } : {});
  if (w.below === 'space')
    return {
      ground: 'own',
      noWeather: true,
      noClouds: true,
      stars: true,
      farSink: 0,
      mood: (mood) => ({ top: '#020308', mid: '#05071A', low: '#0A0E2A', fog: '#030512', fogNear: 400, fogFar: 1100, sun: mood === 'night' ? '#AFC2FF' : '#FFFFFF', sunPower: mood === 'night' ? 1.3 : 2.8, sunAt: [-9, 7, 6], hemiSky: '#8FA4D8', hemiGround: '#3A3C50', hemi: 0.45, fill: 0.45, fillColor: '#DDE6FF', glow: 1, env: 0.12 }),
    };
  if (w.below === 'deep')
    return {
      ground: 'own',
      noWeather: true,
      noClouds: true,
      bubbles: true,
      mood: (mood) =>
        mood === 'night'
          ? { top: '#103C60', mid: '#0A2644', low: '#061630', fog: '#081E38', fogNear: 4, fogFar: 60, sun: '#7FB4E8', sunPower: 0.8, hemiSky: '#5F9BD8', hemiGround: '#0C2238', hemi: 0.75, fill: 0.55, fillColor: '#9FD0F5', glow: 1, env: 0.15 }
          : { top: '#8FE9E2', mid: '#2E9CB8', low: '#155F80', fog: '#1F7896', fogNear: 6, fogFar: 90, sun: '#C5F6F0', sunPower: 1.5, hemiSky: '#A5E8EA', hemiGround: '#3A7F86', hemi: 1.05, fill: 0.32, fillColor: '#CFFBF7', glow: 0.75, env: 0.3 },
    };
  if (w.below === 'lava')
    return {
      ground: 'own',
      noWeather: true,
      farSink: 60,
      mood: (mood, m) => ({ ...tinted(mood, m), top: mood === 'night' ? '#12040A' : '#3A0E10', mid: mood === 'night' ? '#4A1210' : '#B8401E', low: '#FF8A4A', fog: mood === 'night' ? '#3A100A' : '#8A3418', fogNear: 70, fogFar: 460, hemiGround: '#FF6A2A', sunPower: mood === 'night' ? m.sunPower : 1.9, glow: Math.max(m.glow, 0.7) }),
    };
  const high = w.below === 'void' || w.below === 'open';
  return {
    ground: 'own',
    farSink: high ? 60 : 0,
    mood: (mood, m) => ({
      ...(mood === 'day' ? { top: '#2A6FD6', mid: '#7DB8EF', low: '#DDEBF7', fog: '#CFE2F4', sunPower: 2.9 } : {}),
      ...tinted(mood, m),
      fogNear: mood === 'night' ? 60 : 90,
      fogFar: mood === 'night' ? far * 0.75 : far,
      ...(w.below === 'snow' ? { hemiGround: '#C9D6E4' } : w.below === 'desert' ? { hemiGround: '#C9A66B' } : {}),
    }),
  };
}

// ── Looks ───────────────────────────────────────────────────────────────────
const WALLS: Record<MadeWorld['walls'], { tex: Tex[]; colors: Array<[string, string]> }> = {
  pastel: { tex: ['siding', 'siding', 'planks'], colors: [['#F2A7A0', '#2F6F7A'], ['#8FD3C8', '#3A4A6A'], ['#F1D98A', '#7A4B6E'], ['#C8B5E8', '#3F3A6A'], ['#F4F1EA', '#8A3B2E']] },
  warm: { tex: ['brick', 'planks', 'siding'], colors: [['#D7A17E', '#6B3A2A'], ['#E9C79A', '#7A4B3A'], ['#C9785A', '#3E2A22'], ['#F0D9B5', '#8A3B2E']] },
  stone: { tex: ['stone', 'stone', 'brick'], colors: [['#B9B2A4', '#4A4E58'], ['#9C968A', '#3A3D44'], ['#C9C2B2', '#5A3A2E']] },
  white: { tex: ['siding', 'concrete', 'siding'], colors: [['#F4F1EA', '#2F5F94'], ['#EDEAE2', '#3A7FA6'], ['#FFFFFF', '#2E6E9A']] },
  dark: { tex: ['planks', 'stone', 'planks'], colors: [['#4A4458', '#1E1A28'], ['#3A3D44', '#6B2A2A'], ['#55505F', '#2A2A35']] },
  candy: { tex: ['siding', 'siding', 'tile'], colors: [['#FF9EC7', '#7A3FD1'], ['#9EE6FF', '#FF5FA2'], ['#FFE27A', '#3FB8A6'], ['#C9A2FF', '#FF8A3D']] },
};
const DOORS = ['#2F5F94', '#D8452E', '#2F7D4F', '#7A2E22', '#3A4A6A'];

/** Where a ground keeps room for buildings (behind the people) and for small things (to the sides). */
interface Room {
  back: Array<[number, number, number]>;
  side: Array<[number, number]>;
  /** The top of the ground's edge, for a swing or a tightrope post. */
  edge: [number, number];
  /** Where a rope ladder hangs (against a wall). */
  ladder?: [number, number];
}
const SPIRE_ROOM: Room = { back: [[-10.8, -7.5, 6.4], [10.8, -7.5, 6.4], [3.4, -14, 5.6], [-5.2, -15, 5]], side: [[-15, -2], [15, -3], [-9, 6], [9, 7], [0, -9], [13, 4]], edge: [-14.5, 2] };
const SQUARE_ROOM: Room = { back: [[-16, -12, 8.4], [-5, -15, 8.4], [6, -15, 8.4], [17, -12, 8.4]], side: [[-22, -2], [22, -4], [-14, 4], [14, 5], [-24, 8], [24, 9]], edge: [-20, 6] };

// ── Grounds ─────────────────────────────────────────────────────────────────
function island(b: Batch, k: WorldKit, w: MadeWorld, x: number, z: number, r: number, seed: number): void {
  const rock = k.tmat('rock', w.rock);
  b.add(jag(uvScale(new THREE.ConeGeometry(r, r * 1.5, 16, 4), (2 * Math.PI * r) / k.per.rock, (r * 1.5) / k.per.rock), 0.18, seed), rock, x, -r * 0.75 - 0.5, z, Math.PI, 0, 0);
  b.add(uvScale(new THREE.CylinderGeometry(r * 1.01, r, 0.6, 32), (2 * r) / k.per.grass, (2 * r) / k.per.grass), k.tmat('grass', w.grass), x, -0.3, z);
  b.add(jag(new THREE.CylinderGeometry(r * 1.03, r * 0.98, 1.1, 32, 1), 0.08, seed + 9), k.tmat('dirt', '#6B5038'), x, -1.1, z);
  const root = k.tmat('bark', '#4E3A28');
  for (let i = 0; i < 12; i++) {
    const a = hash(seed + i) * Math.PI * 2;
    const d = r * (0.3 + hash(seed + i * 3) * 0.6);
    const len = 3 + hash(seed + i * 5) * 7;
    b.cyl(0.08, 0.02, len, 4, root, x + Math.cos(a) * d, -2 - len / 2 - hash(i) * r * 0.5, z + Math.sin(a) * d);
  }
}

function cloudFloor(b: Batch, k: WorldKit, x: number, z: number, r: number, seed: number): void {
  const white = k.mat('#FFFFFF', 1);
  const shade = k.mat('#E6EDF5', 1);
  for (let i = 0; i < 26; i++) {
    const a = hash(seed + i) * Math.PI * 2;
    const d = Math.sqrt(hash(seed + i * 3)) * r;
    const s = 3 + hash(seed + i * 7) * 3.5;
    b.add(new THREE.SphereGeometry(s, 14, 10), i % 5 ? white : shade, x + Math.cos(a) * d, -s * 0.55, z + Math.sin(a) * d, 0, 0, 0, 1.2, 0.6, 1.2);
  }
}

function giantTree(b: Batch, k: WorldKit, x: number, z: number, r: number, h: number, seed: number, y0 = -200): void {
  const bark = k.tmat('bark', '#5E4630');
  b.add(uvScale(new THREE.CylinderGeometry(r * 0.8, r * 1.2, h, 16, 6), (2 * Math.PI * r) / k.per.bark, h / k.per.bark), bark, x, y0 + h / 2, z);
  const leaves = [k.mat('#3E8A46', 0.9), k.mat('#52A657', 0.9), k.mat('#2F7040', 0.9)];
  for (let i = 0; i < 9; i++) b.add(new THREE.SphereGeometry(r * (1.6 + hash(seed + i) * 1.4), 12, 9), leaves[i % 3], x + (hash(seed + i * 3) - 0.5) * r * 5, y0 + h + (hash(seed + i * 5) - 0.3) * r * 2.5, z + (hash(seed + i * 7) - 0.5) * r * 4, 0, 0, 0, 1, 0.7, 1);
}

/** The ground at the spot; returns where things can go. */
function ground(b: Batch, flat: Batch, k: WorldKit, extra: THREE.Object3D[], w: MadeWorld, g: MadeGround, X: number, seed: number): Room {
  const grass = k.tmat('grass', w.grass);
  switch (g) {
    case 'spire':
      spire(b, k, X, -5, 0, 15.5, seed);
      b.tbox(26, 0.06, 3.6, k.tmat('cobble', '#B9B2A4'), k.per.cobble, X, 0.03, -2.5);
      return SPIRE_ROOM;
    case 'island':
      island(b, k, w, X, -4, 16, seed);
      b.tbox(24, 0.06, 3.4, k.tmat('cobble', '#B9B2A4'), k.per.cobble, X, 0.03, -2.5);
      return SPIRE_ROOM;
    case 'cloud':
      cloudFloor(b, k, X, -4, 19, seed);
      return SPIRE_ROOM;
    case 'bridge': {
      const deck = k.tmat('planks', '#A47A4C');
      const cord = k.mat('#C9B48A', 0.95);
      for (let x = -20; x <= 20; x += 0.55) b.add(new THREE.BoxGeometry(0.42, 0.1, 3 * (0.95 + hash(x) * 0.08)), hash(x * 3) > 0.85 ? k.tmat('planks', '#6E4E32') : deck, X + x, -0.05, 0, 0, 0, (hash(x + 1) - 0.5) * 0.04);
      for (const s of [1, -1]) {
        rope(b, cord, new THREE.Vector3(X - 20, 1.15, s * 1.5), new THREE.Vector3(X + 20, 1.15, s * 1.5), 0.35, 0.06);
        for (let x = -19; x <= 19; x += 1.65) b.add(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 4), cord, X + x, 0.55, s * 1.5);
      }
      ropeBridge(b, k, new THREE.Vector3(X - 20, 0, 0), new THREE.Vector3(X - 40, 5, 0), 0.8, 3, seed);
      ropeBridge(b, k, new THREE.Vector3(X + 20, 0, 0), new THREE.Vector3(X + 40, 5, 0), 0.8, 3, seed + 1);
      hamlet(k, extra, X - 52, 0, 5, 12, seed + 2, 2);
      hamlet(k, extra, X + 52, 0, 5, 12, seed + 3, 2);
      return { back: [], side: [[-12, 0], [12, 0]], edge: [-18, 1.6] };
    }
    case 'ledge': {
      // A shelf on the face of a cliff that has no top and no bottom (2026-12-12, the user: on the ledges people "just
      // stand in the center platform"). The shelf is shallow, so the people stand near its lip with the drop right in
      // front of them (where the camera hangs), and the face is dotted with other ledges, huts on them, up and down as
      // far as the eye goes, ropes and ladders between them: it reads as a ledge on an endless cliff from every shot.
      const rock = k.tmat('rock', w.rock);
      const FACE = -9;
      b.add(jag(uvScale(new THREE.BoxGeometry(360, 520, 40, 60, 80, 3), 360 / k.per.rock, 520 / k.per.rock), 0.035, seed, 59), rock, X, -150, FACE - 20);
      hamlet(k, extra, X + 30, FACE - 30, 110, 18, seed + 1, 2);
      // The shelf the people stand on: from the face to just in front of the spot.
      b.add(jag(uvScale(new THREE.BoxGeometry(30, 3.2, 10.6, 14, 2, 6), 30 / k.per.rock, 10.6 / k.per.rock), 0.05, seed + 2, 1.5), rock, X, -1.6, FACE + 5.3);
      b.add(jag(new THREE.CylinderGeometry(10, 1, 18, 10, 3), 0.15, seed + 3), rock, X, -12, FACE + 4.5, 0, 0, 0, 1.4, 1, 0.55);
      // Loose stones along the lip.
      for (let i = 0; i < 13; i++) {
        const lx = -14 + i * 2.3 + hash(i) * 1.2;
        if (Math.abs(lx - 3.2) < 1.6) continue;
        b.add(new THREE.DodecahedronGeometry(0.3 + hash(seed + i) * 0.35, 0), rock, X + lx, 0.08, FACE + 10.1 - hash(i * 3) * 0.4);
      }
      // A peg and coil of rope at the edge, where people tie off.
      b.cyl(0.12, 0.14, 0.9, 6, k.tmat('bark', '#5E4630'), X + 3.2, 0.45, FACE + 9.6);
      // The other ledges, each with a hut or two and its own lights, above and below.
      const cord = k.mat('#C9B48A', 0.95);
      const SHELVES: Array<[number, number, number, number]> = [
        [-34, 16, 18, 1], [30, 27, 16, 2], [-12, 41, 14, 1], [52, 9, 14, 1], [-58, 33, 16, 2],
        [-26, -17, 18, 2], [36, -12, 14, 1], [6, -31, 16, 1], [-48, -42, 14, 1], [58, -36, 16, 2], [-8, -58, 14, 1], [24, 58, 12, 1],
      ];
      SHELVES.forEach(([dx, dy, wide, huts], i) => {
        const sb = k.batch();
        sb.add(jag(uvScale(new THREE.BoxGeometry(wide, 2.6, 8, 8, 2, 4), wide / k.per.rock, 8 / k.per.rock), 0.06, seed + 20 + i, 1.4), rock, 0, -1.3, FACE + 4);
        sb.add(jag(new THREE.CylinderGeometry(wide * 0.32, 0.6, 9, 8, 2), 0.15, seed + 40 + i), rock, 0, -7, FACE + 3.6, 0, 0, 0, 1.3, 1, 0.5);
        const pal = [['#F2A7A0', '#2F6F7A'], ['#8FD3C8', '#3A4A6A'], ['#F1D98A', '#7A4B6E'], ['#E9D3B0', '#7A4B3A']][(seed + i) % 4];
        for (let h = 0; h < huts; h++) {
          const hx = (h - (huts - 1) / 2) * (wide / Math.max(2, huts + 0.4));
          k.house(sb, hx, FACE + 3.4, { w: 4.2, d: 3.6, floors: 1, wall: (['planks', 'siding'] as Tex[])[(i + h) % 2], color: pal[0], roof: pal[1], door: '#5E4630', chimney: hash(seed + i + h) > 0.6 });
        }
        lights(sb, k, new THREE.Vector3(-wide / 2 + 0.6, 2.2, FACE + 7.4), new THREE.Vector3(wide / 2 - 0.6, 2.2, FACE + 7.4), 0.6, 8);
        const g = sb.done(true);
        g.position.set(X + dx, dy, 0);
        extra.push(g);
        // A rope ladder down to the next one now and then.
        if (i % 3 === 0) for (const dz of [-0.4, 0.4]) b.cyl(0.035, 0.035, 14, 4, cord, X + dx + wide * 0.3 + dz, dy - 7, FACE + 0.6);
      });
      return { back: [[-8, FACE + 1, 4.4], [8, FACE + 1, 4.4]], side: [[-10, -1.5], [10, -1], [-5, -5.5], [5, -5.5]], edge: [12.5, -1], ladder: [-3, FACE + 0.6] };
    }
    case 'street':
      street(flat, b, k, X, 200);
      city(b, k, X, seed, 12);
      flat.tbox(400, 0.04, 400, k.tmat('concrete', '#8E8A82'), k.per.concrete, X, -0.03, -100);
      return { back: [], side: [[-9, -4], [9, -6], [-9, 6], [9, 8]], edge: [-9, 2] };
    case 'roof': {
      // A tower whose roof is the place, other towers all round at different heights.
      b.tbox(30, 200, 30, k.tmat('concrete', '#B9B4AA'), k.per.concrete, X, -100.2, -4);
      flat.tbox(30, 0.05, 30, k.tmat('concrete', '#8E8A82'), k.per.concrete, X, 0.01, -4);
      for (const [dx, dz, w2, d2] of [[0, 11, 30, 0.6], [0, -19, 30, 0.6], [-15, -4, 0.6, 30], [15, -4, 0.6, 30]] as number[][]) b.box(w2, 1.1, d2, k.mat('#9A958C', 0.9), X + dx, 0.55, dz);
      b.cyl(2.2, 2.2, 4, 16, k.tmat('planks', '#7A5A3A'), X + 9, 4.6, -14);
      for (const [dx, dz] of [[7.5, -12.5], [10.5, -12.5], [7.5, -15.5], [10.5, -15.5]]) b.cyl(0.12, 0.12, 2.6, 5, k.mat('#3A3D44', 0.6, 0.4), X + dx, 1.3, dz);
      // Other towers all round, rising from far below, their roofs above and below this one.
      const tb = k.batch();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.3;
        const d = 45 + hash(seed + i) * 40;
        if (Math.sin(a) > 0.6) continue;
        tower(tb, k, X + Math.cos(a) * d, -4 + Math.sin(a) * d - 20, 14, 14, 180 + hash(seed + i * 3) * 70, i % 2 ? 'concrete' : 'brick', i % 2 ? '#C9C4BA' : '#B5674A', seed + i);
      }
      const tg = tb.done(true);
      tg.position.y = -200;
      extra.push(tg);
      return { back: [[-8, -12, 6], [0, -15, 6]], side: [[-11, 2], [11, 3], [-11, -8], [4, 6]], edge: [-14, 8] };
    }
    case 'raft': {
      // Logs side by side under a plank deck, centred on the spot, with a mast and a sail behind.
      const deck = k.tmat('planks', '#9A7048');
      for (let i = 0; i < 17; i++) b.add(new THREE.CylinderGeometry(0.42, 0.42, 13, 10), deck, X - 7.2 + i * 0.9, -0.38, -2, Math.PI / 2, 0, 0);
      b.tbox(15.4, 0.12, 12.4, deck, k.per.planks, X, 0.06, -2);
      b.cyl(0.18, 0.22, 8, 8, k.tmat('bark', '#5E4630'), X - 4, 4, -7);
      b.box(0.06, 5, 4.2, k.mat('#EDE6D4', 0.9), X - 4, 5, -5);
      for (const [dx, dz] of [[-6.8, 3.6], [6.8, 3.6], [-6.8, -7.6], [6.8, -7.6]]) b.cyl(0.12, 0.14, 1.2, 6, k.tmat('bark', '#5E4630'), X + dx, 0.6, dz);
      return { back: [[3, -6.5, 4]], side: [[-6, 2.5], [6, 2.5], [6, -5]], edge: [-7, 2] };
    }
    case 'branch': {
      const bark = k.tmat('bark', '#5E4630');
      giantTree(b, k, X + 2, -26, 11, 300, seed, -260);
      b.add(new THREE.CylinderGeometry(2.4, 3.2, 44, 12), bark, X - 6, -2.6, -16, 0, 0, Math.PI / 2 - 0.08);
      b.tbox(30, 0.3, 14, k.tmat('planks', '#A47A4C'), k.per.planks, X, -0.15, -3);
      for (const s of [-1, 1]) {
        b.box(30, 0.14, 0.14, k.tmat('planks', '#6E4E32'), X, 1.05, -3 + s * 7);
        for (let x = -14; x <= 14; x += 2) b.box(0.14, 1.1, 0.14, k.tmat('planks', '#6E4E32'), X + x, 0.55, -3 + s * 7);
      }
      return { back: [[-8, -8.5, 6], [7, -8.5, 6]], side: [[-13, 1], [13, 1], [-13, -6], [13, -6]], edge: [-15, 4] };
    }
    case 'ship':
      return shipDeck(b, k, X);
    case 'pier':
      return pier(b, k, X);
    case 'ice':
      return iceFloe(b, flat, k, X, seed);
    case 'beach': {
      // Sand from the camera back to the water line, a slope down into the sea, foam along the edge, wet sand.
      const sand = k.tmat('sand', '#E2CE9C');
      flat.tbox(220, 0.1, 60, sand, k.per.sand, X, -0.05, -14);
      flat.tbox(220, 0.06, 6, k.tmat('sand', '#BFA878'), k.per.sand, X, -0.12, -46);
      b.add(new THREE.BoxGeometry(220, 0.1, 14), sand, X, -0.75, -52, -0.1, 0, 0);
      const foam = k.mat('#F4FBFF', 0.6);
      for (let i = 0; i < 26; i++) b.box(4 + hash(seed + i) * 7, 0.05, 0.5 + hash(seed + i * 3) * 0.5, foam, X - 100 + i * 8 + hash(i) * 4, -0.26, -49.5 + hash(seed + i * 5) * 1.4);
      return { back: [[-9, -12, 6], [9, -12, 6], [0, -20, 8]], side: [[-12, 1], [12, 1], [-13, -7], [13, -7]], edge: [-15, 2] };
    }
    case 'ruins':
      if (w.below === 'void' || w.below === 'open' || w.below === 'lava' || w.below === 'sea') island(b, k, w, X, -6, 26, seed);
      return ruins(b, flat, k, X, seed);
    case 'square':
    default:
      if (w.below === 'void' || w.below === 'open' || w.below === 'lava' || w.below === 'sea') island(b, k, w, X, -4, 30, seed);
      else if (w.below === 'desert' || w.below === 'snow' || w.below === 'space' || w.below === 'deep') {
        const tex: Tex = w.below === 'desert' || w.below === 'deep' ? 'sand' : w.below === 'snow' ? 'concrete' : 'rock';
        flat.tbox(760, 0.04, 760, k.tmat(tex, w.below === 'space' ? w.grass : w.below === 'snow' ? '#F4F7FA' : '#E2CC98'), k.per[tex], X, -0.02, -60);
      } else flat.tbox(760, 0.04, 760, grass, k.per.grass, X, -0.02, -60);
      flat.tbox(26, 0.05, 20, k.tmat('cobble', '#B9B2A4'), k.per.cobble, X, 0.035, -4);
      return SQUARE_ROOM;
  }
}

// ── Parts ───────────────────────────────────────────────────────────────────
/** An era's home standing at (x, z), its front toward the people, made to fit a slot of the given width. */
function eraHome(extra: THREE.Object3D[], w: MadeWorld, n: number, x: number, z: number, width: number, seed: number): void {
  if (!w.era) return;
  const homes = ERA_SPEC[w.era].homes;
  const kind = homes[n % homes.length];
  const g = histHome(kind, seed + n);
  const f = landmarkFoot(kind);
  const k = Math.min(1, Math.max(0.55, width / Math.max(1, f.hw * 2)));
  g.scale.setScalar(k);
  // Its front edge at z, turned a little toward the middle.
  g.position.set(x - f.cx * k, 0, z - (f.cz + f.hd) * k);
  g.rotation.y = Math.max(-0.35, Math.min(0.35, -x / 60));
  extra.push(g);
}

function dress(b: Batch, k: WorldKit, w: MadeWorld, p: MadePlace, X: number, room: Room, seed: number, extra: THREE.Object3D[]): void {
  const look = WALLS[w.walls];
  let slot = 0;
  const nextBack = (): [number, number, number] | null => room.back[slot++] ?? null;
  const builds: Array<'houses' | 'huts' | 'towers' | 'stalls'> = ['houses', 'huts', 'towers', 'stalls'];
  for (const kind of builds) {
    const n = Math.min(4, p.dress[kind] ?? 0);
    for (let i = 0; i < n; i++) {
      const at = nextBack();
      if (!at) break;
      const [dx, front, width] = at;
      const [color, roof] = look.colors[(seed + slot) % look.colors.length];
      const wall = look.tex[(seed + slot) % look.tex.length];
      if ((kind === 'houses' || kind === 'huts') && w.era) eraHome(extra, w, slot, X + dx, front, width + 2, seed);
      else if (kind === 'houses') k.house(b, X + dx, front, { w: width, d: Math.min(6.4, width), floors: 1 + ((seed + slot) % 2), wall, color, roof, door: DOORS[(seed + slot) % DOORS.length], shutters: '#F4F1EA', chimney: hash(seed + slot) > 0.6 });
      else if (kind === 'huts') k.house(b, X + dx, front, { w: Math.min(4.6, width), d: 4, floors: 1, wall: 'planks', color: '#B58A5A', roof: '#6B4A2E', door: '#4A3020' });
      else if (kind === 'towers') tower(b, k, X + dx, front - 4, Math.min(8, width), 7, 24 + hash(seed + slot) * 20, wall, color, seed + slot);
      else {
        // A stall: a counter, four posts, a striped roof, goods.
        const sx = X + dx;
        const sz = front - 1.5;
        const wood = k.tmat('planks', '#8A6A47');
        b.tbox(3.6, 1, 1.4, wood, k.per.planks, sx, 0.5, sz);
        for (const [ox, oz] of [[-1.7, -0.7], [1.7, -0.7], [-1.7, 0.7], [1.7, 0.7]]) b.box(0.12, 2.6, 0.12, wood, sx + ox, 1.3, sz + oz);
        for (let s = 0; s < 6; s++) b.box(0.62, 0.08, 1.9, k.mat(s % 2 ? '#F4F1EA' : TONES[(seed + slot) % TONES.length], 0.8), sx - 1.55 + s * 0.62, 2.65, sz, 0.18, 0, 0);
        for (let g = 0; g < 7; g++) b.add(new THREE.SphereGeometry(0.16, 8, 6), k.mat(TONES[(g + slot) % TONES.length], 0.6), sx - 1.3 + g * 0.42, 1.12, sz + 0.2);
      }
    }
  }
  // Never a bare lawn (2026-12-14, the user on a made shrine ground: "two tiny houses and grass"): on open ground the
  // back slots nobody built on get a clump of trees, and a second row stands further off (a village if the place has
  // houses or huts, else a tree line), so the frame behind the people is full the way a real place is.
  const open = p.ground === 'square' && (w.below === 'lawn' || w.below === 'desert' || w.below === 'snow' || !w.below);
  if (open) {
    const used = slot;
    for (let i = used; i < room.back.length; i++) {
      const [dx, front, width] = room.back[i];
      for (let j = 0; j < 3; j++) k.tree(b, X + dx + (j - 1) * width * 0.32, front - 1 - hash(seed + i * 5 + j) * 3, 1.1 + hash(seed + i + j) * 0.4, seed + i * 3 + j);
    }
    const village = (p.dress.houses ?? 0) + (p.dress.huts ?? 0) > 0 || !!w.era;
    for (let i = 0; i < 9; i++) {
      const fx = -40 + i * 10 + (hash(seed + i * 11) - 0.5) * 4;
      const fz = -27 - hash(seed + i * 13) * 8;
      if (village && i % 2 === 0 && w.era) eraHome(extra, w, i / 2 + 1, X + fx, fz + 4, 12, seed + 7);
      else if (village && i % 2 === 0) {
        const [color, roof] = look.colors[(seed + i) % look.colors.length];
        const huts = (p.dress.huts ?? 0) > (p.dress.houses ?? 0);
        k.house(b, X + fx, fz, huts ? { w: 4.6, d: 4, floors: 1, wall: 'planks', color: '#B58A5A', roof: '#6B4A2E', door: '#4A3020' } : { w: 6, d: 6, floors: 1 + (i % 2), wall: look.tex[i % look.tex.length], color, roof, door: DOORS[i % DOORS.length], shutters: '#F4F1EA' });
      } else {
        k.tree(b, X + fx, fz, 1.3 + hash(seed + i) * 0.6, seed + 40 + i);
        k.tree(b, X + fx + 3.5, fz - 4, 1.2 + hash(seed + i * 2) * 0.5, seed + 60 + i);
      }
    }
  }
  // The era's things about (2026-12-14): beside the stage and behind the lane people walk across, never on it.
  if (w.era) {
    const things = ERA_SPEC[w.era].props;
    const spots: Array<[number, number]> = [[-7.2, -5.4], [7.4, -5.8], [-10.5, -8], [10.8, -8.4]];
    spots.slice(0, Math.min(4, things.length + 1)).forEach(([sx, sz], i) => {
      const g = histObject(things[(seed + i) % things.length], seed + i);
      g.position.set(X + sx, 0, sz);
      g.rotation.y = (sx < 0 ? 0.5 : -0.5) + (hash(seed + i * 3) - 0.5) * 0.4;
      const lights: THREE.Object3D[] = [];
      g.traverse((o) => void ((o as THREE.Light).isLight && lights.push(o)));
      for (const l of lights) l.parent?.remove(l);
      extra.push(g);
    });
  }
  const sides = [...room.side];
  const nextSide = (): [number, number] | null => sides.shift() ?? null;
  lived(b, w, p, X, room, slot, seed);
  for (let i = 0; i < Math.min(6, p.dress.trees ?? 0); i++) {
    const at = nextSide();
    if (at) k.tree(b, X + at[0], at[1], 0.9 + hash(seed + i) * 0.3, seed + i);
  }
  if (p.dress.lamps) for (const at of [nextSide(), nextSide()]) if (at) k.lampPost(b, X + at[0], at[1]);
  if (p.dress.lights) {
    const pts = room.back.length >= 2 ? room.back.slice(0, 2) : [[-10, -6, 0], [10, -6, 0]];
    lights(b, k, new THREE.Vector3(X + pts[0][0], 5.8, pts[0][1] - 0.4), new THREE.Vector3(X + pts[1][0], 5.8, pts[1][1] - 0.4), 1.2, 16);
  }
  if (p.dress.flags) for (let i = 0; i < 18; i++) b.add(new THREE.ConeGeometry(0.28, 0.5, 3), k.mat(TONES[i % TONES.length], 0.7), X - 17 + i * 2, 5.4 - Math.sin((i / 17) * Math.PI) * 0.9, -8, Math.PI, 0, 0);
  if (p.dress.fence) {
    const post = k.tmat('planks', '#F4F1EA');
    for (let i = 0; i < 16; i++) b.box(0.16, 1, 0.16, post, X - 15 + i * 2, 0.5, -9);
    b.box(30, 0.1, 0.08, post, X, 0.8, -9);
  }
  if (p.dress.balloons) for (let i = 0; i < 14; i++) balloon(b, k, X - 16 + i * 2.4 + hash(seed + i) * 0.6, 0.2, -9 - hash(seed + i * 3) * 3, 1.6 + hash(i) * 2, seed * 9 + i);
  if (p.dress.bell) {
    const at = nextSide() ?? [-6, -12];
    const wood = k.tmat('bark', '#5E4630');
    b.cyl(0.18, 0.2, 4.2, 8, wood, X + at[0], 2.1, at[1]);
    b.box(2.4, 0.3, 0.3, wood, X + at[0], 4.2, at[1]);
    b.add(new THREE.CylinderGeometry(0.35, 0.7, 0.9, 12, 1, true), k.mat('#B08A3E', 0.35, 0.6), X + at[0], 3.5, at[1]);
  }
  if (p.dress.swing) swing(b, k, X + room.edge[0], room.edge[1], room.edge[0] < 0 ? -4.2 : 4.2);
  if (p.dress.ladder) {
    const cord = k.mat('#C9B48A', 0.95);
    const lx = X + (room.ladder?.[0] ?? room.side[0]?.[0] ?? -8);
    const lz = room.ladder?.[1] ?? (room.side[0]?.[1] ?? -6) - 3;
    for (const dx of [-0.6, 0.6]) b.cyl(0.04, 0.04, 60, 4, cord, lx + dx, 30, lz);
    for (let y = 0.6; y < 60; y += 0.6) b.box(1.3, 0.08, 0.2, k.tmat('planks', '#8A6A47'), lx, y, lz);
  }
  if (p.dress.zipline) {
    rope(b, k.mat('#5A5A60', 0.5, 0.4), new THREE.Vector3(X - 30, 40, -110), new THREE.Vector3(X - 6, 5, -14), 2, 0.04);
    b.cyl(0.16, 0.2, 5.4, 7, k.tmat('bark', '#5E4630'), X - 6, 2.7, -14);
  }
  if (p.dress.tightrope) {
    rope(b, k.mat('#D8CDB4', 0.9), new THREE.Vector3(X + 8, 3.4, -16), new THREE.Vector3(X + 34, 4.4, -120), 1.2, 0.035);
    b.cyl(0.14, 0.17, 3.6, 7, k.tmat('bark', '#5E4630'), X + 8, 1.8, -16);
  }
  if (p.dress.crystals) {
    const glow = new THREE.MeshStandardMaterial({ color: '#B98CFF', emissive: '#8A4DFF', emissiveIntensity: 1.4, roughness: 0.2 });
    for (let i = 0; i < 9; i++) {
      const at = room.side[i % Math.max(1, room.side.length)] ?? [0, -10];
      const h = 1.2 + hash(seed + i) * 2.6;
      b.add(new THREE.ConeGeometry(0.35 + hash(i) * 0.3, h, 6), glow, X + at[0] + (hash(seed + i * 3) - 0.5) * 3, h / 2 - 0.1, at[1] + (hash(seed + i * 5) - 0.5) * 3, (hash(i) - 0.5) * 0.5, hash(i + 1) * 3, (hash(i + 2) - 0.5) * 0.5);
    }
  }
}

/** Life around the buildings (2026-12-12, from the frame study: the big channels never show a bare set): by every
 *  door a barrel, a crate or pots, along the sides a bench, a cart, sacks, and small things lying about. Kept clear of
 *  the spot where the people stand. Not on a raft or a bridge (no room), and fewer in the wilds. */
function lived(b: Batch, w: MadeWorld, p: MadePlace, X: number, room: Room, used: number, seed: number): void {
  if (p.ground === 'raft' || p.ground === 'bridge' || p.ground === 'ice' || p.ground === 'cloud') return;
  const SC = 1.8;
  const put = (kind: PropKind, x: number, z: number, ry: number, n: number, color?: string): void => {
    if (Math.abs(x) < 4.2 && z > -3.6 && z < 3.2) return;
    const g = prop(kind, { scale: SC, seed: seed + n, color });
    g.position.set(X + x, 0, z);
    g.rotation.y = ry;
    b.obj(g);
  };
  const BY_DOOR: PropKind[][] = [['barrel', 'crate'], ['pot', 'pot', 'bucket'], ['sack', 'crate', 'barrel'], ['bench'], ['mailbox', 'pot'], ['haybale', 'sack']];
  room.back.slice(0, used).forEach(([dx, front, width], i) => {
    const set = BY_DOOR[(seed + i) % BY_DOOR.length];
    set.forEach((kind, j) => put(kind, dx + (j % 2 ? 1 : -1) * (width * 0.3 + j * 0.5), front + 0.9 + (j > 1 ? 0.7 : 0), (hash(seed + i + j) - 0.5) * 0.8, i * 7 + j));
  });
  const ALONG: PropKind[] = w.walls === 'warm' || w.walls === 'stone' || w.walls === 'dark' ? ['cart', 'haybale', 'barrel', 'log', 'sack', 'bucket', 'crate', 'stump'] : ['bench', 'trashcan', 'crate', 'barrel', 'pallet', 'cone', 'tire', 'sack'];
  const spots = room.side.length ? room.side : [[-10, -2], [10, -2]];
  for (let i = 0; i < 6; i++) {
    const [sx, sz] = spots[i % spots.length];
    const kind = ALONG[(seed + i) % ALONG.length];
    put(kind, sx + (hash(seed + i * 3) - 0.5) * 3 + (i >= spots.length ? (sx < 0 ? 2 : -2) : 0), sz + 1.6 + hash(seed + i * 5) * 1.5, hash(seed + i) * Math.PI * 2, 50 + i);
  }
}

// ── Around and far off ──────────────────────────────────────────────────────
function below(b: Batch, flat: Batch, k: WorldKit, w: MadeWorld, g: MadeGround, X: number, seed: number): void {
  const low = g === 'square' || g === 'street' || g === 'raft' || g === 'ruins' || g === 'pier' || g === 'ice' || g === 'beach' ? 0 : -80;
  switch (w.below) {
    case 'void':
      cloudSea(b, k, X, -120, seed);
      break;
    case 'open':
      cloudsAround(b, k, X, seed, -110, 90, 60);
      break;
    case 'sea':
    case 'lava': {
      const lava = w.below === 'lava';
      const y = g === 'raft' ? -0.45 : g === 'ship' ? -2.2 : g === 'pier' ? -1.6 : g === 'ice' ? -0.55 : low === 0 ? -0.3 : -60;
      if (lava) flat.add(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: '#7A1C08', emissive: '#FF4A12', emissiveIntensity: 0.9, roughness: 0.6 }), X, y, -200, -Math.PI / 2, 0, 0);
      else {
        // The shared water (kit/water.ts): a sea close by, an ocean seen from high up.
        const water = makeWater({ kind: low === 0 ? 'sea' : 'ocean', w: 1600, d: 1600, detail: 420 });
        water.mesh.position.set(X, y, -200);
        flat.obj(water.mesh);
      }
      if (lava) {
        // Crust plates floating on it, close together near the spot and further apart far off, so the glow shows as cracks.
        const crust = [k.tmat('rock', '#2A1E1A'), k.tmat('rock', '#3A2A22'), k.tmat('rock', '#1E1614')];
        for (let i = 0; i < 260; i++) {
          const a = hash(seed + i * 1.3) * Math.PI * 2;
          const d = 8 + Math.pow(hash(seed + i * 2.7), 0.8) * 380;
          const r = 3 + hash(i * 5.1) * 6 + d * 0.03;
          b.add(new THREE.CylinderGeometry(r, r * 1.05, 0.8, 6 + (i % 3)), crust[i % 3], X + Math.cos(a) * d, y + 0.15, -60 + Math.sin(a) * d * 0.9, 0, hash(i) * 3, 0, 1, 1, 0.7 + hash(i * 7) * 0.6);
        }
      }
      break;
    }
    case 'desert':
    case 'snow':
    case 'lawn': {
      if (g === 'square') break;
      const tex: Tex = w.below === 'desert' ? 'sand' : w.below === 'snow' ? 'concrete' : 'grass';
      const color = w.below === 'desert' ? '#E8D5A4' : w.below === 'snow' ? '#F4F7FA' : w.grass;
      flat.tbox(1600, 0.04, 1600, k.tmat(tex, color), k.per[tex], X, low - 0.02, -200);
      break;
    }
    case 'deep':
      if (g !== 'square') flat.tbox(1000, 0.04, 1000, k.tmat('sand', '#CDB98A'), k.per.sand, X, low - 0.02, -100);
      for (let i = 0; i < 40; i++) b.cyl(0.1, 0.18, 4 + hash(i) * 8, 5, k.mat(i % 2 ? '#3E8A56' : '#5FA65A', 0.9), X + (hash(i * 3) - 0.5) * 120, low + 3, -10 - hash(i * 5) * 120);
      break;
    case 'space':
      break;
  }
}

function far(b: Batch, k: WorldKit, extra: THREE.Object3D[], w: MadeWorld, X: number, seed: number): void {
  for (const f of w.far)
    switch (f) {
      case 'spires':
        skyline(k, extra, X, seed);
        break;
      case 'islands':
        for (let i = 0; i < 9; i++) {
          const ib = k.batch();
          const ix = X + (hash(seed + i) - 0.5) * 300;
          const iz = -40 - hash(seed + i * 3) * 220;
          if (Math.abs(ix - X) < 30 && iz > -60) continue;
          const r = 6 + hash(seed + i * 5) * 8;
          island(ib, k, w, ix, iz, r, seed + i);
          const [color, roof] = WALLS[w.walls].colors[i % WALLS[w.walls].colors.length];
          k.house(ib, ix, iz + r * 0.3, { w: Math.min(6, r), d: 5, floors: 1, wall: WALLS[w.walls].tex[0], color, roof, door: DOORS[i % DOORS.length] });
          const grp = ib.done(true);
          grp.position.y = (hash(seed + i * 7) - 0.5) * 60;
          extra.push(grp);
        }
        break;
      case 'city above':
        cityOverhead(k, extra, X, seed, GAP);
        break;
      case 'town below': {
        const g = new THREE.Group();
        g.add(landSlab(k, X, seed));
        g.position.y = -GAP * 0.6;
        extra.push(g);
        break;
      }
      case 'towers':
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          if (Math.sin(a) > 0.5) continue;
          const d = 90 + hash(seed + i) * 120;
          tower(b, k, X + Math.cos(a) * d, Math.sin(a) * d - 40, 14 + hash(i) * 10, 14, 50 + hash(seed + i * 3) * 120, i % 2 ? 'concrete' : 'brick', i % 2 ? '#C9C4BA' : '#9A5A44', seed + i);
        }
        break;
      case 'trees':
        for (let i = 0; i < 7; i++) giantTree(b, k, X + (i - 3) * 60 + (hash(seed + i) - 0.5) * 30, -80 - hash(seed + i * 3) * 160, 8 + hash(i) * 6, 320, seed + i, -220);
        break;
      case 'mountains':
        for (let i = 0; i < 12; i++) b.add(new THREE.ConeGeometry(60 + hash(seed + i) * 70, 120 + hash(seed + i * 3) * 140, 7), k.tmat('rock', w.rock), X + (i - 6) * 70 + (hash(i) - 0.5) * 40, -40, -260 - hash(seed + i * 5) * 160);
        break;
      case 'moon':
        bigMoon(extra, X);
        break;
      case 'planets':
        for (const [dx, dy, dz, r, c] of [[-160, 120, -520, 90, '#E8A86A'], [210, 60, -600, 50, '#8FB8E8'], [60, 210, -640, 26, '#D9D2C4']] as Array<[number, number, number, number, string]>) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, fog: false }));
          m.position.set(X + dx, dy, dz);
          extra.push(m);
        }
        break;
    }
}

/** One place of a made world. */
export function buildMade(k: WorldKit, X: number, w: MadeWorld, slot: MadeSlot): World {
  const p = w.places[slot];
  const seed = MADE_SEED(slot, w.key);
  return make(k, (b, flat, extra) => {
    if (!p) return;
    const room = ground(b, flat, k, extra, w, p.ground, X, seed);
    dress(b, k, w, p, X, room, seed, extra);
    placeParts(k, extra, p.parts, X, seed);
    below(b, flat, k, w, p.ground, X, seed);
    far(b, k, extra, w, X, seed + 50);
  });
}

const MADE_SEED = (slot: MadeSlot, key: string): number => {
  let h = Number(slot.slice(1)) * 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 9973;
  return h;
};
