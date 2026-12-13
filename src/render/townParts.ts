import * as THREE from 'three';
import type { MadeDress, MadePart } from '@shared/townWorld';
import { hash } from './blox3d';
import type { Batch } from './town3d';
import { palm, type WorldKit } from './townWorlds';
import { TONES, balloon, tower } from './townBalloons';

// The parts of a made world one at a time (shared/townWorld.ts): each is built at its own origin, standing on y 0
// and facing the camera (+z), so the AI can put it anywhere, any size and any colour. A part with nothing but a
// count is still dressed by townMade.ts the classic way.

type Build = (b: Batch, k: WorldKit, color: string | null, seed: number) => void;
const glow = (color: string, power = 1.4): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power, roughness: 0.4 });
const pick = (list: readonly string[], seed: number): string => list[Math.floor(hash(seed) * list.length) % list.length];

const BUILD: Partial<Record<MadeDress, Build>> = {
  houses: (b, k, c, s) => k.house(b, 0, 3.2, { w: 7, d: 6.4, floors: 1 + (s % 2), wall: 'siding', color: c ?? pick(['#F2A7A0', '#8FD3C8', '#F1D98A', '#C8B5E8', '#F4F1EA'], s), roof: pick(['#2F6F7A', '#3A4A6A', '#7A4B6E', '#8A3B2E'], s + 1), door: pick(['#2F5F94', '#D8452E', '#2F7D4F'], s + 2), shutters: '#F4F1EA', chimney: hash(s + 3) > 0.5 }),
  huts: (b, k, c) => k.house(b, 0, 2, { w: 4.4, d: 4, floors: 1, wall: 'planks', color: c ?? '#B58A5A', roof: '#6B4A2E', door: '#4A3020' }),
  towers: (b, k, c, s) => tower(b, k, 0, 0, 8, 7, 26 + hash(s) * 18, 'concrete', c ?? '#C9C4BA', s),
  stalls: (b, k, c, s) => {
    const wood = k.tmat('planks', '#8A6A47');
    b.tbox(3.6, 1, 1.4, wood, k.per.planks, 0, 0.5, 0);
    for (const [ox, oz] of [[-1.7, -0.7], [1.7, -0.7], [-1.7, 0.7], [1.7, 0.7]]) b.box(0.12, 2.6, 0.12, wood, ox, 1.3, oz);
    for (let i = 0; i < 6; i++) b.box(0.62, 0.08, 1.9, k.mat(i % 2 ? '#F4F1EA' : (c ?? pick(TONES, s)), 0.8), -1.55 + i * 0.62, 2.65, 0, 0.18, 0, 0);
    for (let g = 0; g < 7; g++) b.add(new THREE.SphereGeometry(0.16, 8, 6), k.mat(TONES[(g + s) % TONES.length], 0.6), -1.3 + g * 0.42, 1.12, 0.2);
  },
  trees: (b, k, _c, s) => k.tree(b, 0, 0, 1, s),
  lamps: (b, k) => k.lampPost(b, 0, 0),
  balloons: (b, k, _c, s) => {
    b.cyl(0.08, 0.1, 1.2, 6, k.tmat('planks', '#8A6A47'), 0, 0.6, 0);
    for (let i = 0; i < 7; i++) balloon(b, k, 0, 1.1, 0, 1.4 + hash(s + i) * 1.6, s * 7 + i);
  },
  bell: (b, k, c) => {
    const wood = k.tmat('bark', '#5E4630');
    for (const x of [-1.2, 1.2]) b.cyl(0.18, 0.2, 4.2, 8, wood, x, 2.1, 0);
    b.box(2.8, 0.3, 0.3, wood, 0, 4.2, 0);
    b.add(new THREE.CylinderGeometry(0.4, 0.8, 1, 14, 1, true), k.mat(c ?? '#B08A3E', 0.35, 0.6), 0, 3.5, 0);
  },
  crystals: (b, _k, c, s) => {
    const m = glow(c ?? '#B98CFF', 1.2);
    for (let i = 0; i < 6; i++) {
      const h = 1.2 + hash(s + i) * 2.4;
      b.add(new THREE.ConeGeometry(0.3 + hash(i + s) * 0.3, h, 6), m, (hash(s + i * 3) - 0.5) * 2.4, h / 2 - 0.1, (hash(s + i * 5) - 0.5) * 2, (hash(i) - 0.5) * 0.5, hash(i + 1) * 3, (hash(i + 2) - 0.5) * 0.5);
    }
  },
  statue: (b, k, c) => {
    const stone = k.tmat('stone', c ?? '#C9C2B2');
    b.tbox(1.8, 1.2, 1.8, stone, k.per.stone, 0, 0.6, 0);
    b.box(0.42, 1.3, 0.5, stone, -0.25, 1.85, 0);
    b.box(0.42, 1.3, 0.5, stone, 0.25, 1.85, 0);
    b.box(1.1, 1.2, 0.6, stone, 0, 3.1, 0);
    b.box(0.34, 1.1, 0.4, stone, -0.72, 3.1, 0, 0);
    b.add(new THREE.BoxGeometry(0.34, 1.2, 0.4), stone, 0.78, 3.95, 0, 0, 0, 0.35);
    b.box(0.8, 0.8, 0.8, stone, 0, 4.15, 0);
  },
  well: (b, k, c) => {
    const stone = k.tmat('stone', c ?? '#A8A296');
    b.add(new THREE.CylinderGeometry(1.1, 1.15, 1, 18, 1, true), stone, 0, 0.5, 0);
    b.add(new THREE.CircleGeometry(1.05, 18), k.mat('#1E2A33', 0.2), 0, 0.6, 0, -Math.PI / 2, 0, 0);
    const wood = k.tmat('planks', '#6E4E32');
    for (const x of [-1, 1]) b.box(0.14, 2.4, 0.14, wood, x, 1.2, 0);
    b.add(new THREE.ConeGeometry(1.6, 0.9, 4), k.mat('#8A3B2E', 0.8), 0, 2.8, 0, 0, Math.PI / 4, 0);
  },
  windmill: (b, k, c) => {
    b.add(new THREE.CylinderGeometry(1.4, 2.2, 9, 10), k.tmat('stone', c ?? '#E8E2D4'), 0, 4.5, 0);
    b.add(new THREE.ConeGeometry(1.9, 2, 10), k.mat('#8A3B2E', 0.8), 0, 10, 0);
    const sail = k.mat('#F4F1EA', 0.9);
    for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(0.9, 6, 0.08), sail, Math.sin((i * Math.PI) / 2 + 0.4) * 3, 8.6 + Math.cos((i * Math.PI) / 2 + 0.4) * 3, 1.6, 0, 0, -(i * Math.PI) / 2 - 0.4);
  },
  tent: (b, k, c, s) => {
    b.add(new THREE.ConeGeometry(2, 2.8, 4), k.mat(c ?? pick(['#C9A66B', '#3F7A5A', '#B5503A', '#5A6FA8'], s), 0.9), 0, 1.4, 0, 0, Math.PI / 4, 0);
    b.add(new THREE.PlaneGeometry(0.9, 1.4), k.mat('#2A2420', 0.9), 0, 0.7, 1.05);
  },
  campfire: (b, k) => {
    const stone = k.mat('#6E6A64', 0.9);
    for (let i = 0; i < 9; i++) b.add(new THREE.DodecahedronGeometry(0.22, 0), stone, Math.cos((i / 9) * Math.PI * 2) * 0.8, 0.12, Math.sin((i / 9) * Math.PI * 2) * 0.8);
    const log = k.tmat('bark', '#4E3A28');
    for (let i = 0; i < 4; i++) b.add(new THREE.CylinderGeometry(0.1, 0.1, 1.3, 6), log, 0, 0.25, 0, Math.PI / 2 - 0.5, (i / 4) * Math.PI, 0);
    b.add(new THREE.ConeGeometry(0.45, 1.3, 7), glow('#FF8A2A', 2), 0, 0.8, 0);
    b.add(new THREE.ConeGeometry(0.25, 0.9, 7), glow('#FFE08A', 2.4), 0.1, 0.7, 0.1);
  },
  boat: (b, k, c) => {
    const hull = k.tmat('planks', c ?? '#8A5A3A');
    b.add(new THREE.CylinderGeometry(0.85, 0.85, 4.4, 14, 1, true, Math.PI / 2, Math.PI), hull, 0, 0.75, 0, 0, 0, Math.PI / 2);
    for (const x of [-0.8, 0.6]) b.box(0.3, 0.08, 1.5, k.tmat('planks', '#A47A4C'), x, 0.55, 0);
    b.add(new THREE.ConeGeometry(0.84, 1, 14, 1, true, 0, Math.PI), hull, 2.7, 0.75, 0, 0, 0, -Math.PI / 2);
  },
  rafts: (b, k, c, s) => {
    const log = k.tmat('planks', '#8A5A3A');
    for (let i = 0; i < 9; i++) b.add(new THREE.CylinderGeometry(0.3, 0.3, 6, 8), log, 0, -0.2, -2.4 + i * 0.6, 0, 0, Math.PI / 2);
    const hut = k.tmat('planks', c ?? pick(['#B58A5A', '#9A7B5A', '#C49A6C'], s));
    b.tbox(2.6, 1.9, 2.2, hut, k.per.planks, -1, 0.95, -0.6);
    b.add(new THREE.ConeGeometry(2.1, 1.2, 4), k.mat(pick(['#6B4A2E', '#8A3B2E', '#3A4A6A'], s + 1), 0.8), -1, 2.5, -0.6, 0, Math.PI / 4, 0);
    b.box(0.5, 1.1, 0.08, k.mat('#4A3020', 0.8), -1, 0.55, 0.52);
    b.cyl(0.07, 0.09, 3.2, 6, log, 1.9, 1.6, 1.2);
    b.add(new THREE.SphereGeometry(0.28, 10, 8), glow('#FFC46A', 2), 1.9, 3.2, 1.2);
  },
  palms: (b, _k, _c, s) => palm(b, _k, 0, 0, 5.5 + hash(s) * 2.5, (hash(s + 1) - 0.5) * 2.4),
  mushroom: (b, k, c) => {
    b.cyl(0.32, 0.42, 1.7, 10, k.mat('#EDE6D4', 0.8), 0, 0.85, 0);
    b.add(new THREE.SphereGeometry(1.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), k.mat(c ?? '#D8452E', 0.6), 0, 1.6, 0, 0, 0, 0, 1, 0.7, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.add(new THREE.SphereGeometry(0.16, 8, 6), k.mat('#FFFFFF', 0.7), Math.cos(a) * 0.85, 2.15 + (i % 2) * 0.12, Math.sin(a) * 0.85, 0, 0, 0, 1, 0.5, 1);
    }
  },
  rocks: (b, k, c, s) => {
    for (let i = 0; i < 5; i++) b.add(new THREE.DodecahedronGeometry(0.5 + hash(s + i) * 0.9, 0), k.tmat('rock', c ?? '#8A8278'), (hash(s + i * 3) - 0.5) * 3, 0.3, (hash(s + i * 5) - 0.5) * 2.4, hash(i) * 3, hash(i + 1) * 3, 0);
  },
  pillar: (b, k, c, s) => {
    const stone = k.tmat('stone', c ?? '#D8D0BE');
    const h = 4 + hash(s) * 2;
    b.box(1.3, 0.4, 1.3, stone, 0, 0.2, 0);
    b.add(new THREE.CylinderGeometry(0.45, 0.5, h, 14), stone, 0, h / 2 + 0.4, 0);
    b.box(1.3, 0.4, 1.3, stone, 0, h + 0.6, 0);
  },
  arch: (b, k, c) => {
    const stone = k.tmat('stone', c ?? '#C9C2B2');
    for (const x of [-2, 2]) b.tbox(0.9, 5, 0.9, stone, k.per.stone, x, 2.5, 0);
    b.add(new THREE.TorusGeometry(2, 0.45, 8, 16, Math.PI), stone, 0, 5, 0);
  },
  lantern: (b, k, c) => {
    b.cyl(0.06, 0.07, 2.2, 6, k.mat('#2A2A30', 0.6, 0.4), 0, 1.1, 0);
    b.box(0.4, 0.5, 0.4, glow(c ?? '#FFC86A', 1.8), 0, 2.4, 0);
  },
  signpost: (b, k, c) => {
    const wood = k.tmat('planks', '#8A6A47');
    b.box(0.16, 2.6, 0.16, wood, 0, 1.3, 0);
    b.add(new THREE.BoxGeometry(1.6, 0.4, 0.08), k.tmat('planks', c ?? '#B58A5A'), 0.5, 2.2, 0, 0, 0, 0.08);
    b.add(new THREE.BoxGeometry(1.4, 0.36, 0.08), k.tmat('planks', c ?? '#B58A5A'), -0.4, 1.7, 0, 0, 0, -0.06);
  },
  flowers: (b, k, c, s) => {
    for (let i = 0; i < 16; i++) {
      const x = (hash(s + i) - 0.5) * 2.6;
      const z = (hash(s + i * 3) - 0.5) * 1.8;
      b.cyl(0.02, 0.02, 0.4, 3, k.mat('#3E8A46', 0.9), x, 0.2, z);
      b.add(new THREE.SphereGeometry(0.12, 8, 6), k.mat(c ?? TONES[(i + s) % TONES.length], 0.7), x, 0.42, z);
    }
  },
  fountain: (b, k, c) => {
    const stone = k.tmat('stone', c ?? '#C9C2B2');
    b.add(new THREE.CylinderGeometry(2.2, 2.3, 0.7, 24, 1, true), stone, 0, 0.35, 0);
    b.add(new THREE.CircleGeometry(2.15, 24), new THREE.MeshStandardMaterial({ color: '#4FA3C8', roughness: 0.1, metalness: 0.1 }), 0, 0.55, 0, -Math.PI / 2, 0, 0);
    b.cyl(0.3, 0.4, 2.2, 10, stone, 0, 1.1, 0);
    b.add(new THREE.CylinderGeometry(0.12, 0.6, 1, 12, 1, true), new THREE.MeshStandardMaterial({ color: '#BFE6F5', transparent: true, opacity: 0.55, roughness: 0.1 }), 0, 2.6, 0);
  },
  portal: (b, k, c) => {
    const col = c ?? '#9A6BFF';
    b.add(new THREE.TorusGeometry(2.2, 0.28, 12, 40), glow(col, 1.6), 0, 2.5, 0);
    b.add(new THREE.CircleGeometry(2, 40), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, transparent: true, opacity: 0.45, side: THREE.DoubleSide }), 0, 2.5, 0);
    b.box(2, 0.3, 1, k.tmat('stone', '#8A8278'), 0, 0.15, 0);
  },
  stairs: (b, k, c) => {
    const stone = k.tmat('stone', c ?? '#C9C2B2');
    for (let i = 0; i < 40; i++) {
      const a = i * 0.32;
      b.box(1.8, 0.3, 0.9, stone, Math.sin(a) * 3.2, 0.3 + i * 0.55, -3.2 + Math.cos(a) * 3.2 - 3.2, 0);
    }
  },
  cage: (b, k, c) => {
    const iron = k.mat(c ?? '#3A3D44', 0.5, 0.6);
    b.cyl(1.1, 1.1, 0.15, 16, iron, 0, 0.08, 0);
    b.cyl(1.1, 1.1, 0.15, 16, iron, 0, 2.6, 0);
    for (let i = 0; i < 14; i++) b.cyl(0.04, 0.04, 2.5, 4, iron, Math.cos((i / 14) * Math.PI * 2) * 1.05, 1.33, Math.sin((i / 14) * Math.PI * 2) * 1.05);
  },
  barrels: (b, k, c, s) => {
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.95 + (hash(s + i) - 0.5) * 0.2;
      b.add(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12), k.tmat('planks', c ?? '#8A5A3A'), x, 0.55, (hash(s + i * 3) - 0.5) * 0.6);
      for (const y of [0.25, 0.85]) b.add(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 12), k.mat('#3A3D44', 0.5, 0.5), x, y, (hash(s + i * 3) - 0.5) * 0.6);
    }
  },
  crates: (b, k, c, s) => {
    const wood = k.tmat('planks', c ?? '#A47A4C');
    b.tbox(1.1, 1.1, 1.1, wood, k.per.planks, -0.6, 0.55, 0);
    b.tbox(1.1, 1.1, 1.1, wood, k.per.planks, 0.6, 0.55, 0.1);
    b.add(new THREE.BoxGeometry(1.1, 1.1, 1.1), wood, hash(s) * 0.4 - 0.2, 1.65, 0.05, 0, 0.4, 0);
  },
};

/** How much room one of a part takes side by side (before its size). */
const FOOT: Partial<Record<MadeDress, number>> = { houses: 8.5, huts: 5.5, towers: 10, stalls: 4.6, trees: 4, statue: 3, well: 3.2, windmill: 6, tent: 4.4, boat: 5.5, palms: 4, rafts: 7.5, mushroom: 3.4, rocks: 3.6, pillar: 3, arch: 6, fountain: 5.4, portal: 5.4, stairs: 8, cage: 3, bell: 3.6, crystals: 3, balloons: 2.4 };

/** Can this part be put anywhere (the rest, the strings of lights, ropes and ladders, go where the ground has room)? */
export const placeable = (kind: MadeDress): boolean => !!BUILD[kind];
/** Was it written only with a count (the classic way), for a kind that has always been dressed that way? */
const CLASSIC: readonly MadeDress[] = ['houses', 'huts', 'towers', 'stalls', 'trees', 'lamps', 'lights', 'balloons', 'bell', 'swing', 'ladder', 'zipline', 'tightrope', 'flags', 'fence', 'crystals'];
export const classic = (p: MadePart): boolean => CLASSIC.includes(p.kind) && !p.at && !p.color && p.size === 1;

/** Room for a part nobody placed: beside and behind the people, outward ring by ring. */
const RING: Array<[number, number]> = [[-12, -6], [12, -6], [-16, -14], [16, -14], [-7, -18], [7, -18], [0, -24], [-22, -24], [22, -24], [-12, -30], [12, -30], [-28, -10], [28, -10]];

/** Build the parts a made place places itself (anything with a spot, a colour or a size, and every new kind). */
export function placeParts(k: WorldKit, extra: THREE.Object3D[], parts: MadePart[], X: number, seed: number): void {
  let ring = 0;
  parts.forEach((p, pi) => {
    const build = BUILD[p.kind];
    if (!build || classic(p)) return;
    const step = (FOOT[p.kind] ?? 3) * p.size;
    const base = p.at ?? RING[ring++ % RING.length];
    for (let i = 0; i < p.n; i++) {
      const s = seed * 31 + pi * 7 + i;
      const b = k.batch();
      build(b, k, p.color, s);
      const g = b.done(true);
      const off = (i - (p.n - 1) / 2) * step;
      // Several of one part: in a row across, every other one a little back, never quite in line.
      g.position.set(X + base[0] + off, 0, base[1] - (i % 2) * step * 0.25 + (hash(s) - 0.5) * 0.4);
      g.rotation.y = (hash(s + 9) - 0.5) * 0.5;
      g.scale.setScalar(p.size * (0.92 + hash(s + 4) * 0.16));
      extra.push(g);
    }
  });
}

// ── New grounds ─────────────────────────────────────────────────────────────
export interface PartsRoom {
  back: Array<[number, number, number]>;
  side: Array<[number, number]>;
  edge: [number, number];
}

/** The deck of a sailing ship, along the frame, the people amidships. */
export function shipDeck(b: Batch, k: WorldKit, X: number): PartsRoom {
  const deck = k.tmat('planks', '#A47A4C');
  const hull = k.tmat('planks', '#5E3E26');
  b.tbox(30, 0.3, 10, deck, k.per.planks, X, -0.15, -2);
  b.tbox(30, 4.2, 10.4, hull, k.per.planks, X, -2.4, -2);
  b.add(new THREE.ConeGeometry(5.2, 9, 4, 1), hull, X + 19.5, -1.4, -2, 0, Math.PI / 4, -Math.PI / 2, 1, 1, 0.8);
  for (const z of [-7, 3]) {
    b.box(30, 0.14, 0.14, k.tmat('planks', '#6E4E32'), X, 1.1, z);
    for (let x = -14; x <= 14; x += 1.6) b.box(0.12, 1.1, 0.12, k.tmat('planks', '#6E4E32'), X + x, 0.55, z);
  }
  const mast = k.tmat('bark', '#5E4630');
  for (const mx of [-7, 5]) {
    b.cyl(0.3, 0.38, 18, 10, mast, X + mx, 9, -3);
    b.box(0.2, 0.2, 9, mast, X + mx, 15, -3);
    b.add(new THREE.BoxGeometry(0.08, 7.5, 8.4), k.mat('#F1ECDD', 0.9), X + mx + 0.3, 11, -3, 0, 0, 0.04);
  }
  b.add(new THREE.BoxGeometry(1.3, 0.8, 0.02), k.mat('#B5503A', 0.8), X + 5.2, 18.6, -3);
  return { back: [[-11, -4.5, 3.4], [10, -4.5, 3.4]], side: [[-12, 1], [12, 1], [0, -5]], edge: [-13, 2] };
}

/** A long pier out over the water, the camera on the shore end. */
export function pier(b: Batch, k: WorldKit, X: number): PartsRoom {
  const deck = k.tmat('planks', '#9A7048');
  b.tbox(6, 0.25, 80, deck, k.per.planks, X, -0.12, -32);
  const post = k.tmat('bark', '#4E3A28');
  for (let z = 6; z > -72; z -= 4) for (const x of [-3, 3]) b.cyl(0.18, 0.2, 5, 7, post, X + x, -1.6, z);
  for (const x of [-3, 3]) b.box(0.08, 0.08, 78, k.mat('#C9B48A', 0.9), X + x, 0.9, -32);
  for (let z = 6; z > -72; z -= 4) for (const x of [-3, 3]) b.cyl(0.12, 0.12, 1, 6, post, X + x, 0.5, z);
  return { back: [], side: [[-2.4, -10], [2.4, -18], [-2.4, -26]], edge: [3, -6] };
}

/** A flat white ice floe with cracks. */
export function iceFloe(b: Batch, flat: Batch, k: WorldKit, X: number, seed: number): PartsRoom {
  const ice = k.mat('#EEF5FA', 0.35);
  const geo = new THREE.CylinderGeometry(24, 23, 1.2, 28, 1);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    if (r > 20) {
      const f = 1 + (hash(seed + Math.round(Math.atan2(pos.getZ(i), pos.getX(i)) * 9)) - 0.5) * 0.25;
      pos.setX(i, pos.getX(i) * f);
      pos.setZ(i, pos.getZ(i) * f);
    }
  }
  geo.computeVertexNormals();
  b.add(geo, ice, X, -0.6, -6);
  const crack = k.mat('#8FB4C8', 0.5);
  for (let i = 0; i < 12; i++) flat.add(new THREE.BoxGeometry(0.06, 0.02, 2 + hash(seed + i) * 5), crack, X + (hash(seed + i * 3) - 0.5) * 30, 0.01, -6 + (hash(seed + i * 5) - 0.5) * 30, 0, hash(i) * 3, 0);
  for (let i = 0; i < 7; i++) b.add(new THREE.BoxGeometry(2 + hash(i) * 3, 0.9, 2 + hash(i + 1) * 3), ice, X + (hash(seed + i) - 0.5) * 120, -0.4, -40 - hash(seed + i * 7) * 100, 0, hash(i + 2) * 3, 0);
  return { back: [[-9, -10, 6], [8, -12, 6]], side: [[-14, -2], [14, -3], [-9, 5], [9, 6]], edge: [-18, 2] };
}

/** The cracked floor of an old temple: broken pillars round it, steps up at the back. */
export function ruins(b: Batch, flat: Batch, k: WorldKit, X: number, seed: number): PartsRoom {
  const stone = k.tmat('stone', '#C9C2B2');
  flat.tbox(36, 0.06, 30, stone, k.per.stone, X, 0.02, -6);
  for (let i = 0; i < 4; i++) b.tbox(20 - i * 2.4, 0.5, 1.4, stone, k.per.stone, X, 0.25 + i * 0.5, -20 - i * 1.4);
  const spots: Array<[number, number]> = [[-15, -2], [15, -2], [-15, -12], [15, -12], [-10, -19], [10, -19], [-17, 7], [17, 7]];
  spots.forEach(([x, z], i) => {
    const h = 1.5 + hash(seed + i) * 6;
    b.add(new THREE.CylinderGeometry(0.6, 0.65, h, 14), stone, X + x, h / 2, z);
    if (hash(seed + i * 3) > 0.5) b.add(new THREE.CylinderGeometry(0.6, 0.6, 1.8, 14), stone, X + x + 1.4, 0.6, z + 0.8, Math.PI / 2, hash(i) * 3, 0);
  });
  for (let i = 0; i < 10; i++) b.add(new THREE.BoxGeometry(0.9, 0.6, 0.7), stone, X + (hash(seed + i) - 0.5) * 30, 0.3, -6 + (hash(seed + i * 5) - 0.5) * 24, 0, hash(i) * 3, 0);
  return { back: [[-6, -14, 5], [6, -14, 5]], side: [[-11, 2], [11, 3], [-12, -8], [12, -8]], edge: [-15, 6] };
}

/** One enormous moon, close enough to see its craters. */
export function bigMoon(extra: THREE.Object3D[], X: number): void {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: '#E2DED2', emissive: '#D8D4C6', emissiveIntensity: 0.85, roughness: 1, fog: false });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(170, 48, 32), body));
  const crater = new THREE.MeshStandardMaterial({ color: '#B9B4A6', emissive: '#A8A496', emissiveIntensity: 0.7, roughness: 1, fog: false });
  for (let i = 0; i < 14; i++) {
    const a = hash(i) * Math.PI * 2;
    const e = (hash(i + 5) - 0.3) * 1.2;
    const m = new THREE.Mesh(new THREE.SphereGeometry(10 + hash(i + 9) * 22, 16, 10), crater);
    m.position.set(Math.cos(a) * Math.cos(e) * 163, Math.sin(e) * 163, Math.abs(Math.sin(a) * Math.cos(e)) * 163);
    m.scale.set(1, 1, 0.25);
    m.lookAt(0, 0, 0);
    g.add(m);
  }
  g.position.set(X + 90, 230, -720);
  extra.push(g);
}
