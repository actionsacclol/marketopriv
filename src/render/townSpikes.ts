import * as THREE from 'three';
import { hash } from './blox3d';
import type { Batch, Tex } from './town3d';
import type { World, WorldKit } from './townWorlds';

// The spike town (2026-12-11, the user's idea): a town on top of giant stone spires over an endless void, its houses
// joined by rope bridges, tightropes, zip lines and swings. Three places: the village on top of the main spire
// (spikes), a rope bridge in the middle of the air (bridge) and a narrow ledge on a spire's side over the drop
// (void). Same rules as every world: the camera stands on the +z side looking towards -z and the people stand at
// the place's spot (y 0), with room to each side for a crowd.

// ── Shapes ──────────────────────────────────────────────────────────────────
/** Stretch a shape's texture coordinates so its surface repeats every `per` units, not once over the whole shape. */
export function uvScale(g: THREE.BufferGeometry, su: number, sv: number): THREE.BufferGeometry {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}

/** Rough up a shape: every point moves in and out a little, the same for points that sit together (no seams). */
export function jag(g: THREE.BufferGeometry, amount: number, seed: number, keepTop = Infinity): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (y >= keepTop) continue;
    const key = Math.round(x * 3) * 7.13 + Math.round(y * 3) * 3.71 + Math.round(z * 3) * 1.37 + seed;
    const k = 1 + (hash(key) - 0.5) * amount;
    p.setXYZ(i, x * k, y + (hash(key + 2) - 0.5) * amount * 2, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A stone spire whose flat top (grass, a rim of rocks) is at y = top, narrowing as it falls into the void. Its
 * centre is (x, z).
 */
export function spire(b: Batch, k: WorldKit, x: number, z: number, top: number, r: number, seed: number, depth = 420): void {
  const rock = k.tmat('rock', ['#8A8278', '#7E7A72', '#948A7C'][seed % 3]);
  const per = k.per.rock;
  // Bands, each narrower than the one above, so the spire reads as stacked stone, not a pipe.
  let y = top - 0.6;
  let rr = r;
  const bands = [0.06, 0.08, 0.1, 0.14, 0.2, 0.42];
  for (let i = 0; i < bands.length; i++) {
    const h = depth * bands[i];
    const r1 = rr * (0.8 - hash(seed + i) * 0.1);
    const g = jag(uvScale(new THREE.CylinderGeometry(rr, r1, h, 14, 4), (2 * Math.PI * rr) / per, h / per), 0.12, seed * 13 + i);
    b.add(g, rock, x, y - h / 2, z, 0, hash(seed + i * 3) * 6, 0);
    // A ledge of broken stone where two bands meet.
    if (i < 3) b.add(jag(new THREE.CylinderGeometry(rr * 1.04, rr * 0.98, 1.4, 14, 1), 0.2, seed * 7 + i), rock, x, y - h, z, 0, hash(seed + i) * 6, 0);
    y -= h;
    rr = r1;
  }
  // Rocks sticking out of the sides near the top.
  for (let i = 0; i < 7; i++) {
    const a = hash(seed * 3 + i) * Math.PI * 2;
    const d = r * (0.92 + hash(seed + i * 5) * 0.08);
    const s = 1.4 + hash(seed + i * 7) * 2.4;
    b.add(new THREE.DodecahedronGeometry(s, 0), rock, x + Math.cos(a) * d, top - 3 - hash(seed + i) * 26, z + Math.sin(a) * d, hash(i) * 3, hash(i + 1) * 3, 0, 1, 0.7, 1);
  }
  // The grass on top and the soil lip under it.
  const grass = k.tmat('grass', '#6FA356');
  b.add(uvScale(new THREE.CylinderGeometry(r * 1.01, r * 1.01, 0.5, 32), (2 * r) / k.per.grass, (2 * r) / k.per.grass), grass, x, top - 0.25, z);
  b.add(jag(new THREE.CylinderGeometry(r * 1.03, r * 0.99, 1.2, 32, 1), 0.08, seed + 99), k.tmat('dirt', '#6B5038'), x, top - 1.05, z);
  // Stones around the rim, leaving the front (+z, where the camera is) open.
  const stone = k.mat('#9A958C', 0.95);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + hash(seed + i) * 0.2;
    if (Math.sin(a) > 0.55) continue;
    const s = 0.4 + hash(seed * 5 + i) * 0.55;
    b.add(new THREE.DodecahedronGeometry(s, 0), stone, x + Math.cos(a) * (r - 0.5), top + s * 0.3, z + Math.sin(a) * (r - 0.5), hash(i) * 3, hash(i + 2) * 3, 0, 1, 0.7, 1);
  }
}

/** A curve between two points that sags by `sag` in the middle. */
export const sagAt = (a: THREE.Vector3, c: THREE.Vector3, sag: number, t: number): THREE.Vector3 => new THREE.Vector3().lerpVectors(a, c, t).add(new THREE.Vector3(0, -sag * Math.sin(Math.PI * t), 0));

/** A rope (or a cable) along a sagging curve. */
export function rope(b: Batch, m: THREE.Material, a: THREE.Vector3, c: THREE.Vector3, sag: number, r = 0.06, n = 18): void {
  const pts = Array.from({ length: n + 1 }, (_, i) => sagAt(a, c, sag, i / n));
  b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, r, 5, false), m, 0, 0, 0);
}

/** A rope bridge: planks hanging between two points, two hand ropes, posts at both ends. */
export function ropeBridge(b: Batch, k: WorldKit, a: THREE.Vector3, c: THREE.Vector3, sag: number, width = 2.4, seed = 1): void {
  const plank = k.tmat('planks', '#A47A4C');
  const dark = k.tmat('planks', '#6E4E32');
  const cord = k.mat('#C9B48A', 0.95);
  const len = a.distanceTo(c);
  const n = Math.max(6, Math.round(len / 0.55));
  const dir = new THREE.Vector3().subVectors(c, a);
  const yaw = Math.atan2(-dir.z, dir.x);
  const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(width / 2);
  for (let i = 0; i <= n; i++) {
    // One plank in fifteen is missing.
    if (i > 1 && i < n - 1 && hash(seed * 17 + i) < 0.07) continue;
    const t = i / n;
    const p = sagAt(a, c, sag, t);
    const slope = Math.atan2((sagAt(a, c, sag, Math.min(1, t + 0.01)).y - sagAt(a, c, sag, Math.max(0, t - 0.01)).y) / 0.02, len);
    b.add(new THREE.BoxGeometry(0.42, 0.09, width * (0.94 + hash(seed + i) * 0.1)), hash(i * 3 + seed) > 0.8 ? dark : plank, p.x, p.y, p.z, 0, yaw, slope * 0.9);
  }
  // Hand ropes and the cords down to the planks.
  for (const s of [1, -1]) {
    const off = side.clone().multiplyScalar(s);
    const ha = a.clone().add(off).add(new THREE.Vector3(0, 1.1, 0));
    const hc = c.clone().add(off).add(new THREE.Vector3(0, 1.1, 0));
    rope(b, cord, ha, hc, sag * 0.92, 0.055);
    rope(b, cord, a.clone().add(off), c.clone().add(off), sag, 0.045);
    for (let i = 2; i < n - 1; i += 3) {
      const t = i / n;
      const lo = sagAt(a.clone().add(off), c.clone().add(off), sag, t);
      const hi = sagAt(ha, hc, sag * 0.92, t);
      b.add(new THREE.CylinderGeometry(0.025, 0.025, hi.y - lo.y, 4), cord, lo.x, (lo.y + hi.y) / 2, lo.z);
    }
    for (const e of [a, c]) b.cyl(0.14, 0.17, 2.2, 7, dark, e.x + off.x, e.y + 0.6, e.z + off.z);
  }
}

/** A string of little lights between two points (they glow at night). */
export function lights(b: Batch, k: WorldKit, a: THREE.Vector3, c: THREE.Vector3, sag: number, n = 12): void {
  rope(b, k.mat('#3A3530', 0.8), a, c, sag, 0.02, 10);
  const bulb = new THREE.SphereGeometry(0.13, 8, 6);
  for (let i = 1; i < n; i++) {
    const p = sagAt(a, c, sag, i / n);
    b.add(bulb, k.bulbs, p.x, p.y - 0.16, p.z);
  }
}

/** A swing on an arm reaching out over the edge: (x, z) is the post, the seat hangs `reach` towards +x. */
export function swing(b: Batch, k: WorldKit, x: number, z: number, reach: number): void {
  const wood = k.tmat('bark', '#5E4630');
  b.cyl(0.22, 0.26, 7.5, 8, wood, x, 3.75, z);
  b.box(Math.abs(reach) + 1, 0.32, 0.32, wood, x + reach / 2, 7.4, z);
  const cord = k.mat('#C9B48A', 0.95);
  const sx = x + reach;
  for (const dz of [-0.5, 0.5]) b.cyl(0.03, 0.03, 5.2, 4, cord, sx, 4.8, z + dz);
  b.box(0.5, 0.1, 1.3, k.tmat('planks', '#A47A4C'), sx, 2.2, z);
}

/** A cloud sea far below: wide soft lumps the fog melts into. */
export function cloudSea(b: Batch, k: WorldKit, X: number, y: number, seed: number): void {
  const white = k.mat('#F4F8FC', 1);
  const shade = k.mat('#D9E4EE', 1);
  for (let i = 0; i < 70; i++) {
    const dx = (hash(seed + i) - 0.5) * 760;
    const dz = 40 - hash(seed + i * 3) * 620;
    const r = 18 + hash(seed + i * 7) * 34;
    b.add(new THREE.SphereGeometry(r, 14, 8), i % 4 ? white : shade, X + dx, y + hash(i) * 12, dz, 0, 0, 0, 1.5, 0.38, 1);
  }
}

/** A small spire with houses on it, at any height: its own batch, lifted into place. */
export function hamlet(k: WorldKit, extra: THREE.Object3D[], x: number, z: number, top: number, r: number, seed: number, houses: number): void {
  const b = k.batch();
  spire(b, k, x, z, 0, r, seed);
  const palette = [
    ['#F2A7A0', '#2F6F7A', '#2F5F94'],
    ['#8FD3C8', '#3A4A6A', '#D8452E'],
    ['#F1D98A', '#7A4B6E', '#2F7D4F'],
    ['#C8B5E8', '#3F3A6A', '#B5462E'],
    ['#F4F1EA', '#8A3B2E', '#2F5F94'],
  ];
  for (let i = 0; i < houses; i++) {
    const [color, roof, door] = palette[(seed + i) % palette.length];
    const w = Math.min(7.4, (r * 1.5) / houses);
    const hx = x + (i - (houses - 1) / 2) * (w + 1.2);
    k.house(b, hx, z + r * 0.35, { w, d: Math.min(6.4, r * 0.8), floors: 1 + ((seed + i) % 2), wall: (['siding', 'planks', 'brick'] as Tex[])[(seed + i) % 3], color, roof, door, chimney: hash(seed + i) > 0.5 });
  }
  if (r > 8) k.tree(b, x + r * 0.62, z - r * 0.2, 0.9, seed);
  const g = b.done(true);
  g.position.y = top;
  extra.push(g);
}

// ── The worlds ──────────────────────────────────────────────────────────────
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

/** The spires every spike place has around it (each place its own arrangement). */
export function skyline(k: WorldKit, extra: THREE.Object3D[], X: number, seed: number, skip: Array<[number, number]> = []): void {
  const at: Array<[number, number, number, number, number]> = [
    [-48, -34, 7, 9, 1],
    [46, -46, -5, 11, 2],
    [-22, -96, 15, 8, 1],
    [30, -122, 2, 10, 2],
    [-78, -74, -12, 7, 1],
    [92, -86, 10, 9, 2],
    [-140, -170, 20, 12, 2],
    [150, -200, -8, 14, 3],
    [-6, -230, 26, 10, 2],
    [-210, -110, -20, 9, 1],
    [220, -130, 14, 10, 2],
  ];
  at.forEach(([dx, dz, top, r, houses], i) => {
    if (skip.some(([sx, sz]) => Math.abs(sx - dx) < 20 && Math.abs(sz - dz) < 20)) return;
    hamlet(k, extra, X + dx, dz, top + (hash(seed + i) - 0.5) * 6, r, seed + i, houses);
  });
}

export const SPIKE_WORLDS: Record<'spikes' | 'bridge' | 'void', (k: WorldKit, X: number) => World> = {
  // The village on top of the main spire.
  spikes: (k, X) =>
    make(k, (b, _flat, extra) => {
      // A small top, so the edge and the drop show in every wide shot: houses to the sides and at the back, a gap in
      // the middle where the next spires show.
      const CZ = -5;
      spire(b, k, X, CZ, 0, 15.5, 3);
      b.tbox(26, 0.06, 3.6, k.tmat('cobble', '#B9B2A4'), k.per.cobble, X, 0.03, -2.5);
      k.house(b, X - 10.8, -7.5, { w: 6.4, d: 6, floors: 2, wall: 'siding', color: '#F2A7A0', roof: '#2F6F7A', door: '#2F5F94', shutters: '#F4F1EA' });
      k.house(b, X + 10.8, -7.5, { w: 6.4, d: 6, floors: 2, wall: 'brick', color: '#D7A17E', roof: '#3A4A6A', door: '#2F7D4F', shutters: '#F4F1EA' });
      k.house(b, X + 3.4, -14, { w: 5.6, d: 5, floors: 1, wall: 'planks', color: '#E9D3B0', roof: '#7A4B3A', door: '#D8452E', chimney: true });
      k.bush(b, X - 4.4, -11, 0.9);
      k.lampPost(b, X + 5.6, -6.4);
      // The bell that rings when somebody falls (a story will find a use for it).
      b.cyl(0.18, 0.2, 4.2, 8, k.tmat('bark', '#5E4630'), X - 6.5, 2.1, -15);
      b.box(2.4, 0.3, 0.3, k.tmat('bark', '#5E4630'), X - 6.5, 4.2, -15);
      b.add(new THREE.CylinderGeometry(0.35, 0.7, 0.9, 12, 1, true), k.mat('#B08A3E', 0.35, 0.6), X - 6.5, 3.5, -15);
      // Out over the edge: a swing, and rope bridges to the next spires.
      swing(b, k, X - 14.5, 2, -4.2);
      ropeBridge(b, k, new THREE.Vector3(X - 13, 0, -12), new THREE.Vector3(X - 42, 7, -30), 2.4, 2.4, 3);
      ropeBridge(b, k, new THREE.Vector3(X + 12, 0, -14), new THREE.Vector3(X + 38, -5, -40), 2, 2.4, 5);
      // A tightrope to a far spire, and a zip line coming down from a high one.
      rope(b, k.mat('#D8CDB4', 0.9), new THREE.Vector3(X + 8, 3.4, -24), new THREE.Vector3(X + 28, 4.4, -118), 1.2, 0.035);
      b.cyl(0.14, 0.17, 3.6, 7, k.tmat('bark', '#5E4630'), X + 8, 1.8, -24);
      rope(b, k.mat('#5A5A60', 0.5, 0.4), new THREE.Vector3(X - 22, 17, -96), new THREE.Vector3(X - 6, 5, -20), 2, 0.04);
      b.cyl(0.16, 0.2, 5.4, 7, k.tmat('bark', '#5E4630'), X - 6, 2.7, -20);
      lights(b, k, new THREE.Vector3(X - 10.8, 6.2, -7.8), new THREE.Vector3(X + 10.8, 6.2, -7.8), 1.4, 16);
      skyline(k, extra, X, 10);
      cloudSea(b, k, X, -120, 7);
    }),

  // On a rope bridge in the middle of the air: planks under the people, nothing under the planks.
  bridge: (k, X) =>
    make(k, (b, _flat, extra) => {
      const deck = k.tmat('planks', '#A47A4C');
      const cord = k.mat('#C9B48A', 0.95);
      // A flat run of planks where the people stand, then the bridge climbs to a spire at each end.
      for (let x = -20; x <= 20; x += 0.55) b.add(new THREE.BoxGeometry(0.42, 0.1, 3 * (0.95 + hash(x) * 0.08)), hash(x * 3) > 0.85 ? k.tmat('planks', '#6E4E32') : deck, X + x, -0.05, 0, 0, 0, (hash(x + 1) - 0.5) * 0.04);
      for (const s of [1, -1]) {
        rope(b, cord, new THREE.Vector3(X - 20, 1.15, s * 1.5), new THREE.Vector3(X + 20, 1.15, s * 1.5), 0.35, 0.06);
        rope(b, cord, new THREE.Vector3(X - 20, -0.02, s * 1.5), new THREE.Vector3(X + 20, -0.02, s * 1.5), 0.05, 0.05);
        for (let x = -19; x <= 19; x += 1.65) b.add(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 4), cord, X + x, 0.55, s * 1.5);
      }
      ropeBridge(b, k, new THREE.Vector3(X - 20, 0, 0), new THREE.Vector3(X - 40, 5, 0), 0.8, 3, 11);
      ropeBridge(b, k, new THREE.Vector3(X + 20, 0, 0), new THREE.Vector3(X + 40, 5, 0), 0.8, 3, 12);
      hamlet(k, extra, X - 52, 0, 5, 12, 21, 2);
      hamlet(k, extra, X + 52, 0, 5, 12, 22, 2);
      // Spires behind and below, so the drop shows in every direction.
      skyline(k, extra, X, 30, [[-48, -34]]);
      hamlet(k, extra, X - 30, 46, -26, 8, 33, 1);
      hamlet(k, extra, X + 34, 60, -40, 9, 34, 1);
      cloudSea(b, k, X, -110, 13);
    }),

  // A ledge on the side of a spire: a sheer wall behind, the drop in front, the town far above.
  void: (k, X) =>
    make(k, (b, _flat, extra) => {
      const rock = k.tmat('rock', '#857F75');
      // The wall runs along the left, so the camera (looking -z) sees the ledge, the drop ahead and the spires.
      // Its top (and a village) is 60 up.
      // The wall stops short of the camera side (an aerial shot from its side would stand inside it).
      b.add(jag(uvScale(new THREE.BoxGeometry(30, 380, 220, 3, 60, 34), 220 / k.per.rock, 380 / k.per.rock), 0.04, 41, 59), rock, X - 26, -130, -80);
      hamlet(k, extra, X - 26, -40, 60, 16, 42, 2);
      // The ledge: broken stone out from the wall, a lip of rocks at its edge, then nothing.
      b.add(jag(uvScale(new THREE.BoxGeometry(24, 4, 26, 12, 2, 12), 24 / k.per.rock, 26 / k.per.rock), 0.05, 5, 1.9), rock, X - 3, -2, -2);
      for (let i = 0; i < 16; i++) b.add(new THREE.DodecahedronGeometry(0.3 + hash(i) * 0.5, 0), k.mat('#9A958C', 0.95), X + 8.6 + hash(i + 9) * 0.6, 0.1, -14 + i * 1.7, hash(i) * 3, hash(i + 1) * 3, 0, 1, 0.6, 1);
      // Underneath, the ledge narrows into the wall.
      b.add(jag(new THREE.CylinderGeometry(12, 1, 22, 10, 3), 0.15, 8), rock, X - 6, -15, -2, 0, 0, 0, 1, 1, 1.1);
      // A rope ladder down the wall from the top, roots hanging over the face, a lantern on a peg.
      const cord = k.mat('#C9B48A', 0.95);
      for (const dz of [-0.6, 0.6]) b.cyl(0.04, 0.04, 60, 4, cord, X - 10.6, 30, -8 + dz);
      for (let y = 0.6; y < 60; y += 0.6) b.box(0.2, 0.08, 1.3, k.tmat('planks', '#8A6A47'), X - 10.6, y, -8);
      const root = k.tmat('bark', '#4E3A28');
      for (let i = 0; i < 18; i++) b.cyl(0.05 + hash(i) * 0.08, 0.02, 8 + hash(i + 3) * 18, 4, root, X - 10.7 - hash(i + 7) * 0.4, 54 - hash(i + 5) * 26, 10 - i * 3.2, 0, 0, (hash(i + 9) - 0.5) * 0.1);
      b.add(new THREE.BoxGeometry(0.5, 0.7, 0.5), k.bulbs, X - 10.4, 2.8, 2);
      // Other spires falling away ahead, and the cloud sea a long way down.
      skyline(k, extra, X, 50);
      hamlet(k, extra, X + 26, -30, -14, 9, 51, 1);
      hamlet(k, extra, X + 60, -10, -40, 10, 52, 2);
      cloudSea(b, k, X, -140, 17);
    }),
};
