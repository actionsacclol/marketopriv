import * as THREE from 'three';
import type { HistObject } from '@shared/town';
import { glow, hash, maker, P, S } from './landmarks';
import { uvWorld } from './surfaces';

// History kit objects (2026-12-14): the things that stand right next to the people in a 2.5D history shot (a
// blacksmith at his anvil, a printer at his press). Seen close, so chunky and readable with small details, in the
// kit's real surfaces and warm colours. Each stands on the ground at the group's origin and faces +z (the camera
// side); a person is about 2.1 tall. What moves (coals, flames, a wheel, a globe) carries userData.tick(t), t in
// seconds. No text, no logos, no flags or insignia.

type Mk = ReturnType<typeof maker>;
type Mat = THREE.Material;
type V3 = [number, number, number];

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

/** A child maker: its group sits inside m's at (x, y, z), turned by (rx, ry, rz). For parts that move or tilt. */
function part(m: Mk, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Mk {
  const p = maker();
  p.g.position.set(x, y, z);
  p.g.rotation.set(rx, ry, rz);
  m.g.add(p.g);
  return p;
}

/** A round rod from a to b (radius r at a, r2 at b). */
function rod(m: Mk, a: V3, b: V3, r: number, mat: Mat, seg = 8, r2 = r): THREE.Mesh {
  const A = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(A);
  const mesh = m.cyl(r, r2, d.length(), mat, A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2, seg);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  return mesh;
}

/** A flat board from a to b, w wide and t thick. */
function slat(m: Mk, a: V3, b: V3, w: number, t: number, mat: Mat): THREE.Mesh {
  const A = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(A);
  const mesh = m.box(w, d.length(), t, mat, A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  return mesh;
}

/** A ring (flat on the ground by default: rx = PI/2). */
function ring(m: Mk, R: number, r: number, mat: Mat, x: number, y: number, z: number, rx = Math.PI / 2, ry = 0, rz = 0, arc = TAU, seg = 24): THREE.Mesh {
  return m.add(new THREE.TorusGeometry(R, r, 6, seg, arc), mat, x, y, z, rx, ry, rz);
}

/** A turned shape from [radius, height] pairs, bottom up. */
function lathe(m: Mk, pts: [number, number][], mat: Mat, x: number, y: number, z: number, seg = 16): THREE.Mesh {
  return m.add(uvWorld(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg), 1), mat, x, y, z);
}

/** A rectangular block narrowing to top (a fraction) at its top: a forge hood. */
function frustum(m: Mk, w: number, d: number, top: number, h: number, mat: Mat, x: number, y: number, z: number): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(top * Math.SQRT1_2, Math.SQRT1_2, h, 4, 1).rotateY(Math.PI / 4);
  const mesh = m.add(uvWorld(geo, 0.5), mat, x, y, z);
  mesh.scale.set(w, 1, d);
  return mesh;
}

const leatherOf = (): THREE.MeshStandardMaterial => S('leather', '#5C3A22');

/** A small low-poly ball for little details (drips, flames, coals, rivets, fruit). */
const DOT = new THREE.SphereGeometry(1, 9, 6);
function dot(m: Mk, r: number, mat: Mat, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const b = m.add(DOT, mat, x, y, z);
  b.scale.set(r * sx, r * sy, r * sz);
  return b;
}

/** Light-giving meshes cast no shadow. */
function lit<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** A hot glow material at its own strength. */
function hot(color: string, k: number): THREE.MeshStandardMaterial {
  const g = glow(color);
  g.emissiveIntensity = k;
  return g;
}

/** A flicker around 1 (0.7..1.1), different for every k. */
const flick = (t: number, k: number): number =>
  0.9 + 0.1 * Math.sin(t * 9.1 + k * 3.7) + 0.07 * Math.sin(t * 21.3 + k * 1.3) + 0.04 * Math.sin(t * 37.9 + k * 5.1);

interface Flame {
  g: THREE.Group;
  outer: THREE.MeshStandardMaterial;
  k: number;
}

/** A small candle flame standing on (x, y, z), s times the usual size. */
function flame(m: Mk, x: number, y: number, z: number, s: number, k: number): Flame {
  const f = part(m, x, y, z);
  const outer = hot('#FFA03A', 1.6);
  lit(dot(f, 0.034 * s, outer, 0, 0.068 * s, 0, 1, 2.1, 1));
  lit(dot(f, 0.018 * s, hot('#FFF2BE', 2.2), 0, 0.045 * s, 0.006 * s, 1, 1.7, 1));
  return { g: f.g, outer, k };
}

function flicker(fl: Flame[], t: number): void {
  for (const f of fl) {
    const v = flick(t, f.k);
    f.g.scale.set(1.05 - (v - 0.9) * 0.5, v, 1.05 - (v - 0.9) * 0.5);
    f.g.rotation.z = 0.09 * Math.sin(t * 4.3 + f.k * 2.1);
    f.outer.emissiveIntensity = 1.6 * v;
  }
}

/** A wax candle h tall on (x, y, z), lit. */
function candle(m: Mk, x: number, y: number, z: number, h: number, r: number, k: number): Flame {
  const wax = P('#F3E8CF', 0.55);
  m.cyl(r, r * 0.94, h, wax, x, y + h / 2, z, 10);
  dot(m, r * 0.42, wax, x + r * 0.75, y + h * 0.78, z + r * 0.4, 1, 2.4, 1);
  dot(m, r * 0.32, wax, x - r * 0.6, y + h * 0.86, z + r * 0.6, 1, 2, 1);
  m.cyl(0.006, 0.005, 0.03, P('#231C16', 0.9), x, y + h + 0.012, z, 4);
  return flame(m, x, y + h + 0.012, z, r / 0.04, k);
}

/** A warm point light (no shadow). */
function glowLight(m: Mk, color: string, intensity: number, dist: number, x: number, y: number, z: number): THREE.PointLight {
  const l = new THREE.PointLight(color, intensity, dist, 1.6);
  l.position.set(x, y, z);
  m.g.add(l);
  return l;
}

/** An open wooden tub with iron hoops, water inside if wet. */
function tub(m: Mk, x: number, z: number, rb: number, rt: number, h: number, wet: boolean): void {
  const wood = S('oak', '#8A5A32');
  wood.side = THREE.DoubleSide;
  lathe(m, [[0, 0], [rb, 0], [rt, h], [rt - 0.03, h], [rb - 0.03, 0.03], [0, 0.03]], wood, x, 0, z, 14);
  const iron = S('metal', '#4A4D53', 0.5, 0.7);
  for (const f of [0.18, 0.8]) ring(m, rb + (rt - rb) * f + 0.006, 0.014, iron, x, h * f, z, Math.PI / 2, 0, 0, TAU, 18);
  if (wet) m.cyl(rt - 0.03, rt - 0.03, 0.01, P('#3D5D6A', 0.12), x, h * 0.84, z, 14);
}

/** A woven basket, open on top. */
function basket(m: Mk, x: number, y: number, z: number, r: number, h: number): void {
  const wicker = S('thatch', '#B58A4A');
  wicker.side = THREE.DoubleSide;
  lathe(m, [[0, 0], [r * 0.78, 0], [r, h], [r * 0.94, h], [r * 0.72, 0.02], [0, 0.02]], wicker, x, y, z, 14);
  ring(m, r, 0.018, S('thatch', '#9A7038'), x, y + h, z, Math.PI / 2, 0, 0, TAU, 18);
}

/** A clay pot s times the usual size. */
function claypot(m: Mk, x: number, y: number, z: number, s: number, color: string): void {
  const pts: [number, number][] = [[0, 0], [0.07, 0], [0.11, 0.05], [0.125, 0.11], [0.11, 0.17], [0.07, 0.21], [0.075, 0.24], [0.06, 0.24], [0.05, 0.2]];
  lathe(m, pts.map(([r, h]) => [r * s, h * s] as [number, number]), S('clayroof', color), x, y, z, 14);
}

/** A barrel standing on its base in m's space: bulging oak, recessed heads, iron hoops. */
function barrel(m: Mk, R: number, L: number, wood: Mat, iron: Mat): void {
  const rAt = (y: number): number => R * (0.84 + 0.16 * Math.sin((Math.PI * y) / L));
  const pts: [number, number][] = [[0, 0.035], [R * 0.76, 0.035], [R * 0.78, 0]];
  for (let i = 0; i <= 8; i++) pts.push([rAt((i / 8) * L), (i / 8) * L]);
  pts.push([R * 0.78, L], [R * 0.76, L - 0.035], [0, L - 0.035]);
  lathe(m, pts, wood, 0, 0, 0, 16);
  for (const f of [0.07, 0.25, 0.75, 0.93]) ring(m, rAt(f * L) + 0.004, 0.017, iron, 0, f * L, 0, Math.PI / 2, 0, 0, TAU, 20);
  // The bung on the belly.
  m.cyl(0.035, 0.035, 0.03, P('#3B2A1C', 0.8), 0, L / 2, -rAt(L / 2), 8, Math.PI / 2);
}

// ---------------------------------------------------------------------------------------------------------------

function anvil(seed: number): THREE.Group {
  const m = maker();
  const bark = S('bark', '#6E4B2E');
  const grain = S('wood', '#C49A68');
  const steel = S('metal', '#5B6068', 0.42, 0.75);
  const face = S('metal', '#A3AAB3', 0.25, 0.85);
  const handle = S('wood', '#B07D4A');
  // The block: a stump on its roots, an iron band against splitting.
  m.cyl(0.42, 0.37, 0.52, bark, 0, 0.26, 0, 14);
  m.cyl(0.365, 0.365, 0.025, grain, 0, 0.53, 0, 14);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.5;
    rod(m, [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3], [Math.cos(a) * 0.58, 0.01, Math.sin(a) * 0.58], 0.08, bark, 6, 0.03);
  }
  ring(m, 0.388, 0.016, steel, 0, 0.4, 0);
  // The anvil: foot, waist, body, polished face, horn, heel, hardy hole.
  const y = 0.54;
  m.cyl(0.27, 0.18, 0.12, steel, 0, y + 0.06, 0, 4, 0, Math.PI / 4);
  m.box(0.18, 0.12, 0.16, steel, 0, y + 0.18, 0);
  m.box(0.58, 0.16, 0.24, steel, 0.02, y + 0.32, 0);
  m.box(0.56, 0.016, 0.22, face, 0.02, y + 0.405, 0);
  m.cyl(0.11, 0.012, 0.36, steel, -0.45, y + 0.3, 0, 12, 0, 0, Math.PI / 2);
  m.box(0.1, 0.1, 0.2, steel, 0.36, y + 0.35, 0);
  m.box(0.045, 0.006, 0.045, P('#15171A', 0.9), 0.22, y + 0.414, 0);
  // The hammer, put down on the face.
  const a = 0.3 + hash(seed * 3.3) * 0.2;
  const hx = -0.05;
  const hy = y + 0.452;
  m.box(0.2, 0.075, 0.075, steel, hx, hy, -0.02, 0, -a, 0);
  m.box(0.05, 0.05, 0.05, face, hx - Math.cos(a) * 0.12, hy, -0.02 - Math.sin(a) * 0.12, 0, -a, 0);
  rod(m, [hx, hy, -0.02], [hx + Math.sin(a) * 0.5, hy - 0.02, -0.02 + Math.cos(a) * 0.5], 0.02, handle, 8, 0.024);
  // Tongs leaning on the block, a slack tub of water beside it.
  const tong = S('metal', '#3C3F44', 0.55, 0.7);
  rod(m, [-0.36, 0.01, 0.56], [-0.22, 0.78, 0.38], 0.014, tong, 6);
  rod(m, [-0.28, 0.01, 0.6], [-0.16, 0.78, 0.4], 0.014, tong, 6);
  tub(m, 0.8, 0.3, 0.17, 0.2, 0.36, true);
  return m.g;
}

function forge(seed: number): THREE.Group {
  const m = maker();
  const brick = S('brick', '#A9573C');
  const stone = S('granite', '#8E8880');
  const soot = P('#2A2420', 0.95);
  const iron = S('metal', '#4A4D53', 0.5, 0.7);
  const wood = S('darkwood', '#5A3A22');
  // The hearth, its stone top and the fire pit.
  m.box(1.8, 0.92, 1.2, brick, 0, 0.46, -0.1);
  m.box(1.96, 0.1, 1.36, stone, 0, 0.97, -0.1);
  m.box(1.0, 0.03, 0.72, soot, 0, 1.03, 0);
  const heat = [hot('#FFD36A', 1.6), hot('#FF9A2E', 1.3), hot('#FF5A1A', 1.0), hot('#C8321A', 0.7)];
  const base = heat.map((h) => h.emissiveIntensity);
  lit(m.ball(0.3, heat[1], 0, 1.04, 0, 1.4, 0.2, 1.05));
  const coal = P('#26201C', 0.9);
  for (let i = 0; i < 30; i++) {
    const x = (hash(seed + i * 1.37) - 0.5) * 0.88;
    const z = (hash(seed + i * 2.71) - 0.5) * 0.62;
    const d = Math.hypot(x / 0.44, z / 0.31);
    const r = 0.045 + hash(seed + i * 4.13) * 0.04;
    const mat = d > 0.85 || i % 5 === 0 ? coal : heat[Math.min(3, Math.floor(d * 3.2))];
    const b = dot(m, r, mat, x, 1.06 + (1 - d) * 0.03, z, 1, 0.65, 1);
    if (mat !== coal) lit(b);
  }
  // A bar heating in the coals, tongs left on the edge.
  lit(rod(m, [0.04, 1.08, 0.05], [0.34, 1.09, 0.12], 0.02, heat[0], 4));
  rod(m, [0.34, 1.09, 0.12], [1.0, 1.1, 0.27], 0.02, iron, 4);
  const tong = S('metal', '#3C3F44', 0.55, 0.7);
  rod(m, [0.12, 1.08, -0.2], [1.2, 1.05, 0.06], 0.014, tong, 6);
  rod(m, [0.14, 1.09, -0.16], [1.2, 1.06, 0.13], 0.014, tong, 6);
  // The back wall, the hood on its stone lintel and iron posts, the chimney.
  m.box(1.8, 1.56, 0.32, brick, 0, 1.8, -0.6);
  for (const s of [-1, 1]) rod(m, [s * 0.74, 1.02, 0.3], [s * 0.74, 1.79, 0.3], 0.03, iron, 8);
  m.box(1.62, 0.14, 1.1, stone, 0, 1.86, -0.2);
  m.box(1.5, 0.01, 1.0, soot, 0, 1.785, -0.2);
  frustum(m, 1.5, 1.04, 0.42, 0.72, brick, 0, 2.29, -0.2);
  m.box(0.64, 1.85, 0.46, brick, 0, 3.525, -0.2);
  m.box(0.8, 0.1, 0.62, stone, 0, 4.5, -0.2);
  // Tools on the wall: two hammers on a peg board, a horseshoe for luck.
  m.box(0.5, 0.05, 0.05, wood, -0.5, 1.68, -0.41);
  const handle = S('wood', '#B07D4A');
  for (const x of [-0.62, -0.4]) {
    rod(m, [x, 1.66, -0.39], [x, 1.32, -0.39], 0.017, handle, 6);
    m.box(0.14, 0.06, 0.06, iron, x, 1.3, -0.39);
  }
  ring(m, 0.08, 0.017, iron, 0.55, 1.45, -0.42, 0, 0, -1.2 * Math.PI, 1.4 * Math.PI, 14);
  // The bellows on its stand, its nose in the side of the hearth.
  const leather = S('leather', '#6B3E22');
  for (const z of [-0.22, 0.22]) m.box(0.07, 0.78, 0.07, wood, -1.45, 0.39, z);
  m.box(0.1, 0.06, 0.55, wood, -1.45, 0.78, 0);
  m.box(0.8, 0.04, 0.5, wood, -1.4, 0.83, 0);
  m.ball(0.3, leather, -1.43, 0.92, 0, 1.3, 0.3, 0.78);
  m.box(0.8, 0.04, 0.5, wood, -1.4, 1.0, 0, 0, 0, -0.14);
  rod(m, [-1.02, 0.87, 0], [-0.86, 0.86, 0], 0.045, iron, 8, 0.03);
  rod(m, [-1.74, 1.05, 0], [-1.86, 1.4, 0], 0.025, wood, 6);
  m.box(0.05, 0.05, 0.22, wood, -1.86, 1.4, 0);
  // The quench tub.
  tub(m, 1.3, 0.52, 0.3, 0.32, 0.5, true);
  const light = glowLight(m, '#FF8A3D', 4, 3.2, 0, 1.35, 0.3);
  m.g.userData.tick = (t: number) => {
    heat.forEach((h, i) => (h.emissiveIntensity = base[i] * flick(t * 0.6, i + 1)));
    light.intensity = 4 * flick(t * 0.6, 9);
  };
  return m.g;
}

function cauldron(seed: number): THREE.Group {
  const m = maker();
  // The fire: a ring of stones, logs, embers and licking flames.
  const rock = S('rock', '#86817A');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + hash(seed + i) * 0.2;
    const s = 0.85 + hash(seed + i * 3.1) * 0.4;
    const r = m.add(new THREE.DodecahedronGeometry(0.1, 0), rock, Math.cos(a) * 0.6, 0.05, Math.sin(a) * 0.6, hash(i * 7.7) * 3, a, 0);
    r.scale.set(s * 1.1, s * 0.7, s);
  }
  const bark = S('bark', '#5E4026');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    rod(m, [Math.cos(a) * 0.5, 0.04, Math.sin(a) * 0.5], [Math.cos(a) * 0.08, 0.16, Math.sin(a) * 0.08], 0.05, bark, 8);
  }
  const ember = [hot('#FF6A1F', 1.2), hot('#FFB040', 1.5)];
  for (let i = 0; i < 9; i++) {
    const a = hash(seed + i * 5.3) * TAU;
    const d = 0.08 + hash(seed + i * 2.2) * 0.25;
    lit(dot(m, 0.035 + hash(i * 3.9) * 0.03, ember[i % 2], Math.cos(a) * d, 0.03, Math.sin(a) * d, 1, 0.6, 1));
  }
  const fireMat = [hot('#FF7A22', 1.6), hot('#FFC24A', 1.9)];
  const tongues: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const d = i === 0 ? 0 : 0.14;
    tongues.push(lit(m.ball(i === 0 ? 0.09 : 0.065, fireMat[i % 2], Math.cos(a) * d, 0.17, Math.sin(a) * d, 1, 2.2, 1)));
  }
  // The pot: round iron belly, rolled rim, three legs, ear lugs and a bail handle.
  const ironPot = S('metal', '#3E3B3A', 0.55, 0.6);
  ironPot.side = THREE.DoubleSide;
  const py = 0.42;
  lathe(m, [[0, 0], [0.16, 0], [0.3, 0.04], [0.41, 0.13], [0.46, 0.25], [0.46, 0.36], [0.42, 0.47], [0.38, 0.53], [0.4, 0.57], [0.4, 0.6], [0.36, 0.6], [0.35, 0.52]], ironPot, 0, py, 0, 18);
  ring(m, 0.39, 0.026, ironPot, 0, py + 0.6, 0, Math.PI / 2, 0, 0, TAU, 20);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2;
    rod(m, [Math.cos(a) * 0.28, py + 0.06, Math.sin(a) * 0.28], [Math.cos(a) * 0.4, 0.02, Math.sin(a) * 0.4], 0.045, ironPot, 8, 0.03);
    dot(m, 0.045, ironPot, Math.cos(a) * 0.4, 0.03, Math.sin(a) * 0.4, 1.2, 0.6, 1.2);
  }
  for (const s of [-1, 1]) ring(m, 0.05, 0.014, ironPot, s * 0.43, py + 0.55, 0, 0, Math.PI / 2, 0, TAU, 12);
  ring(m, 0.44, 0.016, S('metal', '#4A4D53', 0.5, 0.7), 0, py + 0.56, 0, -1.0, 0, 0, Math.PI, 18);
  // The brew and its bubbles, a ladle left in it.
  const brew = new THREE.MeshStandardMaterial({ color: '#7BC24E', emissive: '#3E8A22', emissiveIntensity: 0.55, roughness: 0.25 });
  lit(m.cyl(0.365, 0.365, 0.02, brew, 0, py + 0.515, 0, 18));
  const froth = new THREE.MeshStandardMaterial({ color: '#A8E27A', emissive: '#4E9A2E', emissiveIntensity: 0.5, roughness: 0.2 });
  const bubbles: { b: THREE.Mesh; s: number; p: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const a = hash(seed + i * 6.1) * TAU;
    const d = hash(seed + i * 1.9) * 0.26;
    const s = 0.035 + hash(seed + i * 8.3) * 0.045;
    bubbles.push({ b: lit(m.ball(s, froth, Math.cos(a) * d, py + 0.53, Math.sin(a) * d)), s, p: hash(i * 4.4) });
  }
  const ladle = S('wood', '#A87A4E');
  rod(m, [0.06, py + 0.45, 0.02], [0.3, py + 0.86, 0.2], 0.018, ladle, 6);
  const light = glowLight(m, '#FF8A3D', 3, 2.6, 0, 0.25, 0.2);
  m.g.userData.tick = (t: number) => {
    tongues.forEach((f, i) => {
      const v = flick(t, i + 2);
      f.scale.set(1.1 - (v - 0.9), 2.2 * v, 1.1 - (v - 0.9));
    });
    fireMat.forEach((f, i) => (f.emissiveIntensity = (1.6 + i * 0.3) * flick(t, i + 7)));
    ember.forEach((e, i) => (e.emissiveIntensity = (1.2 + i * 0.3) * flick(t * 0.5, i + 4)));
    light.intensity = 3 * flick(t, 11);
    for (const { b, s, p } of bubbles) {
      const c = (t * 0.7 + p) % 1;
      const k = 0.3 + c * 0.9;
      b.scale.set(k, k * 0.85, k);
      b.position.y = py + 0.52 + s * k * 0.4;
      b.visible = c < 0.94;
    }
  };
  return m.g;
}

function spinwheel(seed: number): THREE.Group {
  const m = maker();
  const wood = S('wood', '#B08050');
  const dark = S('darkwood', '#6B4429');
  const iron = S('metal', '#4A4D53', 0.5, 0.7);
  const wool = P(['#EFE6D2', '#E2D2B0', '#D9C7A8'][Math.floor(hash(seed * 2.9) * 3)], 0.95);
  // The bench on three splayed legs.
  m.box(1.15, 0.09, 0.32, wood, 0, 0.5, 0);
  for (const z of [-1, 1]) rod(m, [-0.45, 0.46, z * 0.1], [-0.56, 0.01, z * 0.32], 0.035, dark, 8, 0.025);
  rod(m, [0.48, 0.46, 0], [0.62, 0.01, 0], 0.035, dark, 8, 0.025);
  // The wheel's uprights and axle.
  const wx = 0.2;
  const wy = 1.05;
  for (const z of [-0.1, 0.1]) m.box(0.06, 0.56, 0.06, dark, wx, 0.8, z);
  rod(m, [wx, wy, -0.14], [wx, wy, 0.15], 0.018, iron, 8);
  // The wheel: a double rim, ten spokes, a hub and the crank.
  const W = part(m, wx, wy, 0);
  for (const z of [-0.022, 0.022]) ring(W, 0.47, 0.024, wood, 0, 0, z, 0, 0, 0, TAU, 28);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    rod(W, [Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0], [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0], 0.013, wood, 6, 0.011);
    dot(W, 0.022, wood, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0);
  }
  W.cyl(0.06, 0.06, 0.12, dark, 0, 0, 0, 12, Math.PI / 2);
  W.box(0.12, 0.03, 0.02, iron, 0.05, 0, 0.13);
  // The treadle and the footman rod up to the crank.
  m.box(0.28, 0.03, 0.42, dark, wx - 0.05, 0.1, 0.12);
  rod(m, [-0.45, 0.06, -0.12], [0.62, 0.06, -0.12], 0.02, dark, 6);
  rod(m, [wx + 0.08, 0.11, 0.13], [wx + 0.08, wy, 0.13], 0.011, wood, 6);
  // The mother-of-all and the flyer: maidens, spindle, bobbin of yarn, flyer arms and whorl.
  const fx = -0.38;
  const fy = 0.98;
  m.box(0.06, 0.3, 0.06, dark, fx, 0.69, 0);
  m.box(0.38, 0.06, 0.08, dark, fx, 0.86, 0);
  for (const x of [-0.18, 0.18]) m.box(0.04, 0.16, 0.05, wood, fx + x, 0.96, 0);
  const F = part(m, fx, fy, 0);
  rod(F, [-0.2, 0, 0], [0.2, 0, 0], 0.008, iron, 6);
  F.cyl(0.032, 0.032, 0.2, wood, 0, 0, 0, 10, 0, 0, Math.PI / 2);
  F.cyl(0.058, 0.058, 0.13, wool, 0, 0, 0, 12, 0, 0, Math.PI / 2);
  for (const z of [-0.08, 0.08]) F.box(0.22, 0.016, 0.016, wood, 0.02, 0, z);
  F.box(0.02, 0.016, 0.18, wood, 0.13, 0, 0);
  F.cyl(0.05, 0.05, 0.03, dark, -0.14, 0, 0, 12, 0, 0, Math.PI / 2);
  // The drive band, wheel to whorl.
  const band = P('#E6D9B8', 0.9);
  rod(m, [fx - 0.14, fy + 0.05, 0], [wx, wy + 0.47, 0], 0.005, band, 3);
  rod(m, [fx - 0.14, fy - 0.05, 0], [wx, wy - 0.47, 0], 0.005, band, 3);
  // The distaff with a fluff of wool on it.
  rod(m, [-0.5, 0.55, -0.1], [-0.62, 1.42, -0.12], 0.014, dark, 6);
  m.ball(0.1, wool, -0.6, 1.3, -0.12, 1, 1.5, 1);
  m.ball(0.06, wool, -0.55, 1.18, -0.08);
  m.g.userData.tick = (t: number) => {
    W.g.rotation.z = -t * 2.2;
    F.g.rotation.x = t * 8;
  };
  return m.g;
}

function loom(seed: number): THREE.Group {
  const m = maker();
  const oak = S('oak', '#9C6E42');
  const dark = S('darkwood', '#6B4429');
  const palettes = [
    ['#B8392C', '#E8C26A', '#2E5E8C', '#F1E6D0'],
    ['#3E6E4A', '#E3C98A', '#7A2E28', '#EFE4CC'],
    ['#2F4E7E', '#F0E2C0', '#C0702C', '#8A3A5A'],
  ];
  const pal = palettes[Math.floor(hash(seed * 2.3) * palettes.length)];
  const thread = pal.map((c) => P(c, 0.9));
  // The frame: four posts, side beams and the top castle.
  for (const x of [-0.8, 0.8]) {
    for (const z of [-0.55, 0.55]) m.box(0.1, 1.95, 0.1, oak, x, 0.975, z);
    m.box(0.12, 0.1, 1.22, oak, x, 1.95, 0);
    m.box(0.1, 0.08, 1.2, oak, x, 0.15, 0);
  }
  m.box(1.72, 0.1, 0.12, oak, 0, 1.95, 0);
  // The warp beam at the back, the breast beam in front and the cloth beam below it.
  rod(m, [-0.76, 0.75, -0.55], [0.76, 0.75, -0.55], 0.06, dark, 12);
  m.cyl(0.1, 0.1, 1.3, P(pal[3], 0.95), 0, 0.75, -0.55, 14, 0, 0, Math.PI / 2);
  m.box(1.7, 0.1, 0.1, oak, 0, 0.94, 0.55);
  rod(m, [-0.76, 0.5, 0.42], [0.76, 0.5, 0.42], 0.05, dark, 12);
  const N = 24;
  const col = (i: number): number => Math.floor(i / 3) % pal.length;
  // The warp: threads from the back beam through the shed (alternate up and down) to the cloth.
  for (let i = 0; i < N; i++) {
    const x = -0.6 + (i / (N - 1)) * 1.2;
    const hy = i % 2 ? 1.06 : 0.95;
    rod(m, [x, 0.85, -0.55], [x, hy, 0], 0.006, thread[col(i)], 3);
    rod(m, [x, hy, 0], [x, 1.0, 0.22], 0.006, thread[col(i)], 3);
  }
  // The cloth so far: warp stripes crossed by weft bands, over the breast beam and down to the cloth beam.
  const cloth = P(pal[3], 0.95);
  m.box(1.24, 0.014, 0.34, cloth, 0, 1.0, 0.39);
  m.box(1.24, 0.46, 0.014, cloth, 0, 0.76, 0.5);
  for (let b = 0; b < N / 3; b++) {
    const x = -0.6 + ((b * 3 + 1) / (N - 1)) * 1.2;
    const c = thread[b % pal.length];
    if (b % pal.length === 3) continue;
    m.box(0.1, 0.004, 0.34, c, x, 1.009, 0.39);
    m.box(0.1, 0.46, 0.004, c, x, 0.76, 0.509);
  }
  [0.27, 0.33, 0.45].forEach((z, i) => m.box(1.24, 0.006, 0.025, thread[i % 3], 0, 1.011, z));
  for (const y of [0.62, 0.84]) m.box(1.24, 0.03, 0.006, thread[2], 0, y, 0.511);
  // Two heddle shafts hanging from the castle, the beater swung from the side beams.
  for (const z of [-0.04, 0.04]) {
    m.box(1.35, 0.03, 0.03, oak, 0, 1.25, z);
    m.box(1.35, 0.03, 0.03, oak, 0, 0.8, z);
    for (const x of [-0.66, 0.66]) m.box(0.025, 0.45, 0.025, oak, x, 1.025, z);
    for (const x of [-0.5, 0.5]) rod(m, [x, 1.265, z], [x, 1.9, 0], 0.006, P('#D9C9A3', 0.9), 3);
  }
  for (const x of [-0.72, 0.72]) slat(m, [x, 1.9, 0.08], [x, 1.0, 0.17], 0.04, 0.04, dark);
  m.box(1.42, 0.12, 0.05, dark, 0, 1.06, 0.17);
  m.box(1.44, 0.05, 0.07, dark, 0, 1.15, 0.17);
  // Treadles under the cloth, a bench for the weaver.
  for (const x of [-0.2, 0, 0.2]) m.box(0.07, 0.03, 0.8, dark, x, 0.06, 0.05);
  m.box(1.0, 0.06, 0.3, oak, 0, 0.55, 0.95);
  for (const x of [-0.42, 0.42]) for (const z of [0.85, 1.05]) m.box(0.05, 0.52, 0.05, oak, x, 0.26, z);
  // The shuttle lying on the cloth, its little bobbin.
  m.ball(0.05, S('wood', '#C49A68'), 0.32, 1.03, 0.36, 3, 0.45, 0.8);
  m.cyl(0.02, 0.02, 0.1, thread[0], 0.32, 1.045, 0.36, 8, 0, 0, Math.PI / 2);
  // A basket of yarn balls beside it.
  basket(m, 1.15, 0, 0.35, 0.22, 0.2);
  for (let i = 0; i < 3; i++) m.ball(0.075, thread[i], 1.15 + (i - 1) * 0.09, 0.22, 0.35 + (i === 1 ? -0.05 : 0.04));
  return m.g;
}

function press(seed: number): THREE.Group {
  const m = maker();
  const oak = S('oak', '#7A5434');
  const dark = S('darkwood', '#5A3A22');
  const light = S('wood', '#B98A55');
  const iron = S('metal', '#3E4147', 0.5, 0.7);
  const z0 = -0.1;
  // The cheeks on their sledge feet, the head beam and its cap.
  for (const s of [-1, 1]) {
    m.box(0.24, 2.5, 0.34, oak, s * 0.62, 1.25, z0);
    m.box(0.32, 0.14, 1.0, dark, s * 0.62, 0.07, z0);
  }
  m.box(1.58, 0.32, 0.42, oak, 0, 2.42, z0);
  m.box(1.7, 0.08, 0.5, dark, 0, 2.62, z0);
  // The great screw with its thread, the collar and the bar.
  m.cyl(0.075, 0.075, 0.68, light, 0, 1.96, z0, 12);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * 5 * TAU;
    pts.push(new THREE.Vector3(Math.cos(a) * 0.08, 1.76 + (i / 60) * 0.48, Math.sin(a) * 0.08));
  }
  m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.016, 5, false), light, 0, 0, z0);
  m.cyl(0.1, 0.1, 0.12, dark, 0, 1.68, z0, 12);
  rod(m, [0, 1.68, z0], [0.62, 1.68, z0 + 0.36], 0.022, iron, 8);
  rod(m, [0.62, 1.68, z0 + 0.36], [0.86, 1.68, z0 + 0.5], 0.035, light, 8);
  // The hose and the platen hung under it.
  m.box(0.22, 0.2, 0.22, dark, 0, 1.52, z0);
  m.box(0.7, 0.08, 0.5, oak, 0, 1.38, z0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(m, [sx * 0.1, 1.45, z0 + sz * 0.1], [sx * 0.3, 1.42, z0 + sz * 0.2], 0.008, iron, 4);
  // The winter beam, the rails running out to the front, and the coffin with the forme of type in it.
  m.box(1.24, 0.2, 0.36, dark, 0, 0.85, z0);
  for (const x of [-0.36, 0.36]) {
    m.box(0.1, 0.1, 1.9, oak, x, 1.0, 0.2);
    m.box(0.08, 0.95, 0.08, oak, x, 0.475, 1.08);
  }
  m.box(0.75, 0.1, 0.66, oak, 0, 1.1, z0);
  const ink = P('#2E2F33', 0.35, 0.5);
  m.box(0.6, 0.03, 0.46, ink, 0, 1.165, z0);
  for (let i = 0; i < 9; i++) m.box(0.54, 0.012, 0.026, P('#4A4C52', 0.4, 0.6), 0, 1.185, z0 - 0.18 + i * 0.045);
  // The tympan swung open at the front, a clean sheet in it.
  const T = part(m, 0, 1.16, 0.24, -0.35);
  T.box(0.68, 0.012, 0.56, P('#F2EAD6', 0.9), 0, 0.01, 0.29);
  for (const x of [-0.35, 0.35]) T.box(0.03, 0.03, 0.6, dark, x, 0.01, 0.3);
  T.box(0.73, 0.03, 0.03, dark, 0, 0.01, 0.6);
  // A stool with a stack of paper and the two ink balls.
  const sx = 1.25;
  const sz = 0.35;
  m.box(0.7, 0.05, 0.45, light, sx, 0.55, sz);
  for (const x of [-0.3, 0.3]) for (const z of [-0.18, 0.18]) m.box(0.05, 0.53, 0.05, light, sx + x, 0.265, sz + z);
  const paper = [P('#F4ECD8', 0.9), P('#EADFC6', 0.9)];
  for (let i = 0; i < 12; i++) {
    m.box(0.42, 0.02, 0.32, paper[i % 2], sx + 0.08 + (hash(seed + i) - 0.5) * 0.03, 0.585 + i * 0.02, sz + (hash(seed + i * 2.3) - 0.5) * 0.03, 0, (hash(seed + i * 3.7) - 0.5) * 0.12, 0);
  }
  for (let i = 0; i < 5; i++) m.box(0.3, 0.003, 0.02, P('#5A5550', 0.8), sx + 0.08, 0.817, sz - 0.1 + i * 0.05);
  const leather = S('leather', '#5C3A22');
  for (const [x, z, a] of [[-0.2, -0.05, 0.4], [-0.22, 0.12, -0.3]] as V3[]) {
    m.ball(0.08, leather, sx + x, 0.62, sz + z, 1, 0.6, 1);
    rod(m, [sx + x, 0.64, sz + z], [sx + x - 0.05, 0.62 + 0.18, sz + z + a * 0.3], 0.018, light, 6);
  }
  return m.g;
}

/** A low-poly world: faceted sea with rough green and tan land (generic, not any real map). */
function globeGeo(r: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(r, 4);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const n = pos.count / 3;
  const p = [0, 1, 2, 3].map((i) => hash(seed * (1.7 + i)) * 6);
  const v = new THREE.Vector3();
  const field: number[] = [];
  const dry: number[] = [];
  const lat: number[] = [];
  for (let f = 0; f < n; f++) {
    v.set(0, 0, 0);
    for (let k = 0; k < 3; k++) v.add(new THREE.Vector3().fromBufferAttribute(pos, f * 3 + k));
    v.normalize();
    field.push(
      Math.sin(v.x * 3.1 + p[0]) + 0.9 * Math.sin(v.y * 2.6 + v.z * 1.3 + p[1]) + 0.8 * Math.sin(v.z * 3.4 - v.x * 1.1 + p[2]) +
        0.35 * Math.sin(v.x * 7.3 + v.y * 6.1 + p[3]) + 0.3 * Math.sin(v.z * 8.1 - v.y * 5.3 + p[0]),
    );
    dry.push(Math.sin(v.x * 4.2 + v.z * 2.3 + p[3]) - 0.8 * Math.abs(v.y));
    lat.push(Math.abs(v.y));
  }
  const sorted = [...field].sort((a, b) => a - b);
  const land = sorted[Math.floor(n * 0.66)];
  const shore = sorted[Math.floor(n * 0.57)];
  const C = {
    sea: new THREE.Color('#3B76A8'),
    shallow: new THREE.Color('#5B96C2'),
    green: new THREE.Color('#7FA65A'),
    tan: new THREE.Color('#D6B878'),
    ice: new THREE.Color('#ECE8DA'),
  };
  const col = new Float32Array(pos.count * 3);
  for (let f = 0; f < n; f++) {
    const c = lat[f] > 0.93 ? C.ice : field[f] >= land ? (dry[f] > 0.1 ? C.tan : C.green) : field[f] >= shore ? C.shallow : C.sea;
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (f * 3 + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function globe(seed: number): THREE.Group {
  const m = maker();
  const wood = S('darkwood', '#6B4429');
  const brass = P('#C9A04A', 0.35, 0.65);
  // Three legs with ball feet, a turned column, four arms up to the horizon ring.
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i / 3) * TAU;
    rod(m, [Math.cos(a) * 0.1, 0.5, Math.sin(a) * 0.1], [Math.cos(a) * 0.42, 0.04, Math.sin(a) * 0.42], 0.04, wood, 8, 0.028);
    dot(m, 0.045, brass, Math.cos(a) * 0.43, 0.035, Math.sin(a) * 0.43);
  }
  lathe(m, [[0, 0], [0.07, 0], [0.085, 0.04], [0.05, 0.09], [0.09, 0.16], [0.05, 0.24], [0.075, 0.27], [0, 0.28]], wood, 0, 0.44, 0, 12);
  for (let k = 0; k < 4; k++) {
    const b = Math.PI / 4 + (k * Math.PI) / 2;
    rod(m, [Math.cos(b) * 0.07, 0.7, Math.sin(b) * 0.07], [Math.cos(b) * 0.5, 1.11, Math.sin(b) * 0.5], 0.022, wood, 6);
  }
  const cy = 1.13;
  const hz = ring(m, 0.52, 0.045, wood, 0, cy, 0, Math.PI / 2, 0, 0, TAU, 32);
  hz.scale.set(1, 1, 0.45);
  ring(m, 0.48, 0.01, brass, 0, cy + 0.02, 0, Math.PI / 2, 0, 0, TAU, 32);
  // The meridian ring, tilted, and the world turning inside it.
  const G = part(m, 0, cy, 0, 0, -0.5, 0.41);
  ring(G, 0.465, 0.016, brass, 0, 0, 0, 0, 0, 0, TAU, 32);
  for (const s of [-1, 1]) dot(G, 0.022, brass, 0, s * 0.47, 0);
  const W = part(G);
  W.add(globeGeo(0.44, seed), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true }), 0, 0, 0);
  m.g.userData.tick = (t: number) => {
    W.g.rotation.y = t * 0.35;
  };
  return m.g;
}

function telescope(seed: number): THREE.Group {
  void seed;
  const m = maker();
  const wood = S('darkwood', '#6B4429');
  const brass = P('#C9A04A', 0.32, 0.65);
  const dull = P('#A8823A', 0.45, 0.55);
  // The tripod: three legs from a brass head, brass toes, a spreader at knee height.
  const apex: V3 = [0, 1.22, 0];
  const feet: V3[] = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6].map((a) => [Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55] as V3);
  const at = (f: V3, k: number): V3 => [apex[0] + (f[0] - apex[0]) * k, apex[1] + (f[1] - apex[1]) * k, apex[2] + (f[2] - apex[2]) * k];
  for (const f of feet) {
    rod(m, at(f, 0.04), f, 0.034, wood, 8, 0.024);
    m.cyl(0.028, 0.02, 0.06, brass, f[0], 0.04, f[2], 8);
  }
  for (let i = 0; i < 3; i++) rod(m, at(feet[i], 0.62), at(feet[(i + 1) % 3], 0.62), 0.008, brass, 4);
  m.cyl(0.09, 0.09, 0.08, brass, 0, 1.22, 0, 12);
  // The yoke the tube swings in.
  m.cyl(0.03, 0.03, 0.12, brass, 0, 1.3, 0, 8);
  m.box(0.08, 0.025, 0.3, brass, 0, 1.36, 0);
  for (const z of [-0.13, 0.13]) m.box(0.06, 0.16, 0.02, brass, 0, 1.43, z);
  // The tube, tilted up: dew cap and lens, wooden main tube with brass bands, draw tubes, eyepiece, finder.
  const T = part(m, 0, 1.45, 0, 0, 0.35, 0.5);
  const along = (r: number, r2: number, x0: number, x1: number, mat: Mat, seg = 14): THREE.Mesh => rod(T, [x0, 0, 0], [x1, 0, 0], r, mat, seg, r2);
  along(0.105, 0.11, 0.58, 0.86, brass);
  T.cyl(0.09, 0.09, 0.01, P('#9CC4E0', 0.08, 0.3), 0.861, 0, 0, 14, 0, 0, Math.PI / 2);
  along(0.085, 0.09, -0.26, 0.6, wood);
  for (const x of [0.6, 0.18, -0.26]) along(0.096, 0.096, x - 0.025, x + 0.025, brass);
  along(0.06, 0.06, -0.56, -0.26, brass);
  along(0.045, 0.045, -0.8, -0.55, dull);
  along(0.05, 0.04, -0.88, -0.8, brass);
  T.cyl(0.03, 0.03, 0.005, P('#111316', 0.2), -0.882, 0, 0, 10, 0, 0, Math.PI / 2);
  along(0.1, 0.1, -0.06, 0.06, dull);
  T.cyl(0.02, 0.02, 0.3, brass, 0, 0, 0, 8, Math.PI / 2);
  rod(T, [-0.1, 0.135, 0], [0.32, 0.135, 0], 0.024, brass, 8);
  for (const x of [-0.02, 0.24]) T.box(0.02, 0.06, 0.02, brass, x, 0.1, 0);
  return m.g;
}

/** A board with half-round notches on one long edge (the stocks' holes), extruded t deep. */
function notchedBoard(w: number, h: number, t: number, notches: [number, number][], top: boolean): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (top) {
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    for (const [x, r] of [...notches].sort((a, b) => b[0] - a[0])) {
      s.lineTo(x + r, h);
      s.absarc(x, h, r, 0, Math.PI, true);
    }
    s.lineTo(-w / 2, h);
  } else {
    s.moveTo(-w / 2, 0);
    for (const [x, r] of [...notches].sort((a, b) => a[0] - b[0])) {
      s.lineTo(x - r, 0);
      s.absarc(x, 0, r, Math.PI, 0, true);
    }
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    s.lineTo(-w / 2, h);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 10 });
  geo.translate(0, 0, -t / 2);
  return uvWorld(geo, 1);
}

function stocks(seed: number): THREE.Group {
  const m = maker();
  const planks = S('planks', '#9C7A55');
  const wood = S('oldwood', '#8E7458');
  const dark = S('darkwood', '#5A3A22');
  const iron = S('metal', '#3E4147', 0.55, 0.65);
  // The platform and its step.
  m.box(2.1, 0.24, 1.3, planks, 0, 0.12, 0);
  m.box(2.14, 0.06, 1.34, dark, 0, 0.215, 0);
  m.box(0.9, 0.12, 0.3, planks, 0, 0.06, 0.8);
  // The posts, braces and cap beam.
  const z = -0.1;
  for (const s of [-1, 1]) {
    m.box(0.18, 1.32, 0.18, wood, s * 0.78, 0.9, z);
    slat(m, [s * 0.4, 0.25, z], [s * 0.72, 0.62, z], 0.08, 0.08, wood);
    for (const dz of [-1, 1]) slat(m, [s * 0.78, 0.25, z + dz * 0.42], [s * 0.78, 0.66, z + dz * 0.09], 0.08, 0.08, wood);
  }
  m.box(1.8, 0.12, 0.24, dark, 0, 1.6, z);
  // The two boards with a neck hole and two wrist holes, empty.
  const holes: [number, number][] = [[-0.42, 0.055], [0, 0.1], [0.42, 0.055]];
  m.add(notchedBoard(1.4, 0.2, 0.12, holes, true), wood, 0, 0.98, z);
  m.add(notchedBoard(1.4, 0.22, 0.12, holes, false), wood, 0, 1.18, z);
  // Hinge straps on one end, a hasp and padlock on the other.
  for (const y of [1.08, 1.29]) m.box(0.22, 0.04, 0.01, iron, -0.55, y, z + 0.066);
  dot(m, 0.02, iron, -0.66, 1.18, z + 0.07);
  m.box(0.05, 0.16, 0.012, iron, 0.6, 1.18, z + 0.066);
  m.box(0.1, 0.11, 0.045, iron, 0.6, 1.08, z + 0.09);
  ring(m, 0.035, 0.008, iron, 0.6, 1.14, z + 0.09, 0, 0, 0, Math.PI, 10);
  // A bit of straw on the boards of the platform.
  const straw = P('#D9BC68', 0.9);
  for (let i = 0; i < 9; i++) m.box(0.2, 0.008, 0.012, straw, (hash(seed + i) - 0.5) * 1.6, 0.25, 0.2 + hash(seed + i * 2.2) * 0.35, 0, hash(seed + i * 3.3) * 3, 0);
  return m.g;
}

function plow(seed: number): THREE.Group {
  const m = maker();
  const wood = S('wood', '#8E6440');
  const iron = S('metal', '#55595F', 0.45, 0.7);
  const rust = S('rust', '#6E4A32', 0.7, 0.4);
  // The beam, the standard down to the sole, the coulter knife.
  slat(m, [1.3, 0.62, 0], [-1.13, 0.6, 0], 0.12, 0.12, wood);
  m.box(1.0, 0.08, 0.1, wood, -0.35, 0.06, 0);
  slat(m, [-0.05, 0.08, 0], [0.0, 0.62, 0], 0.1, 0.1, wood);
  slat(m, [0.52, 0.7, 0], [0.64, 0.08, 0.02], 0.05, 0.09, rust);
  // The share (an iron point) and the mouldboard turning off to the camera side.
  const share = m.cyl(0.1, 0, 0.42, iron, 0.32, 0.07, 0.04, 4, 0, 0, -Math.PI / 2);
  share.scale.set(0.55, 1, 1);
  m.box(0.4, 0.3, 0.03, rust, 0.08, 0.22, 0.12, 0.25, -0.35, 0);
  m.box(0.35, 0.26, 0.03, rust, -0.22, 0.3, 0.22, 0.4, -0.7, 0);
  // The handles with two rungs and grips.
  const hz = [-0.06, 0.06];
  const top = (s: number): V3 => [-1.5, 1.0, s * 0.3];
  for (const s of [-1, 1]) {
    rod(m, [-0.6, 0.1, hz[s > 0 ? 1 : 0]], top(s), 0.04, wood, 8, 0.035);
    rod(m, [-1.42, 0.92, s * 0.29], [-1.58, 1.07, s * 0.31], 0.045, S('wood', '#B08458'), 8);
  }
  // Rungs between the handles; the lower one takes the end of the beam.
  for (const k of [0.555, 0.8]) {
    const a: V3 = [-0.6 - 0.9 * k, 0.1 + 0.9 * k, 0];
    rod(m, [a[0], a[1], -0.06 - 0.24 * k], [a[0], a[1], 0.06 + 0.24 * k], 0.026, wood, 6);
  }
  // Iron clevis on the nose and a short length of chain.
  const links: [V3, number][] = [[[1.35, 0.58, 0], 0], [[1.41, 0.44, 0], Math.PI / 2], [[1.45, 0.3, 0], 0], [[1.49, 0.16, 0], Math.PI / 2]];
  for (const [p, ry] of links) ring(m, 0.055, 0.013, iron, p[0], p[1], p[2], 0, ry, 0, TAU, 12);
  ring(m, 0.055, 0.013, iron, 1.57, 0.014, 0, Math.PI / 2, 0, 0, TAU, 12);
  // A few clods of earth by the share.
  const dirt = S('dirt', '#6E5038');
  for (let i = 0; i < 4; i++) dot(m, 0.06 + hash(seed + i) * 0.05, dirt, 0.4 + hash(seed + i * 2.1) * 0.4, 0.02, 0.18 + hash(seed + i * 3.3) * 0.25, 1.2, 0.5, 1);
  return m.g;
}

function barrels(seed: number): THREE.Group {
  const m = maker();
  const iron = S('metal', '#3E4147', 0.55, 0.65);
  const dark = S('darkwood', '#5A3A22');
  const tones = ['#8A5A32', '#94633A', '#7E5230'];
  const n = 3 + Math.floor(hash(seed * 3.1) * 3);
  const bottom = n === 3 ? 2 : 3;
  const R = 0.5;
  const L = 1.15;
  const lift = 0.1;
  // The stillage the bottom row rests on.
  for (const z of [-0.35, 0.35]) m.box(bottom * 1.0 + 0.2, 0.1, 0.12, dark, 0, 0.05, z);
  const spots: [number, number][] = [];
  for (let i = 0; i < bottom; i++) spots.push([(i - (bottom - 1) / 2) * 1.0, R + lift]);
  const topRow = bottom === 2 ? [0] : n === 4 ? [-0.5] : [-0.5, 0.5];
  for (const x of topRow) spots.push([x, R + lift + Math.sqrt(3) * R]);
  spots.forEach(([x, y], i) => {
    const b = part(m, x, y, -L / 2, Math.PI / 2, hash(seed + i * 5.7) * TAU, 0);
    barrel(b, R, L, S('oak', tones[i % 3]), iron);
    // A brass tap in the head of the middle bottom barrel.
    if (i === Math.floor(bottom / 2)) {
      const brass = P('#C9A04A', 0.35, 0.65);
      const t = part(m, x, y, 0);
      t.cyl(0.03, 0.03, 0.17, brass, 0, -0.22, L / 2 + 0.035, 8, Math.PI / 2);
      t.cyl(0.02, 0.015, 0.07, brass, 0, -0.26, L / 2 + 0.11, 8);
      t.box(0.08, 0.02, 0.02, brass, 0, -0.18, L / 2 + 0.1);
    }
  });
  // Wedges keeping the bottom row from rolling.
  for (const s of [-1, 1]) for (const z of [-0.35, 0.35]) m.box(0.14, 0.12, 0.14, dark, s * ((bottom - 1) * 0.5 + 0.3), 0.16, z, 0, 0, s * 0.6);
  return m.g;
}

function cannonballs(seed: number): THREE.Group {
  const m = maker();
  const r = 0.14;
  const ballGeo = new THREE.SphereGeometry(r, 12, 9);
  const shot = [S('metal', '#3A3C40', 0.5, 0.7), S('metal', '#45474C', 0.55, 0.65)];
  const wood = S('oldwood', '#8A6E50');
  // A low wooden tray with a lip.
  m.box(1.3, 0.06, 1.3, wood, 0, 0.03, 0);
  for (const s of [-1, 1]) {
    m.box(1.36, 0.08, 0.05, wood, 0, 0.07, s * 0.655);
    m.box(0.05, 0.08, 1.3, wood, s * 0.655, 0.07, 0);
  }
  // Four layers, 4x4 up to one.
  let k = 0;
  for (let layer = 0; layer < 4; layer++) {
    const n = 4 - layer;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        m.add(ballGeo, shot[hash(seed + k++ * 1.3) > 0.7 ? 1 : 0], (i - (n - 1) / 2) * 2 * r, 0.06 + r + layer * r * Math.SQRT2, (j - (n - 1) / 2) * 2 * r);
      }
    }
  }
  // One that rolled off.
  m.add(ballGeo, shot[0], 0.88, r, 0.55);
  return m.g;
}

function armor(seed: number): THREE.Group {
  const m = maker();
  const steel = S('metal', '#BAC1C9', 0.3, 0.8);
  const dim = S('metal', '#858C95', 0.4, 0.75);
  const brass = P('#C9A04A', 0.35, 0.65);
  const leather = S('leather', '#5C3A22');
  const slit = P('#121417', 0.9);
  // The plinth and the pole that holds it all up.
  m.box(0.8, 0.12, 0.55, S('darkwood', '#5A3A22'), 0, 0.06, 0);
  m.box(0.72, 0.04, 0.48, S('darkwood', '#6B4429'), 0, 0.14, 0);
  m.cyl(0.03, 0.03, 0.9, dim, 0, 0.6, -0.05, 8);
  // Legs: sabatons, greaves, knee cops, cuisses.
  for (const s of [-1, 1]) {
    const x = s * 0.13;
    m.box(0.14, 0.08, 0.26, steel, x, 0.2, 0.04);
    m.ball(0.07, steel, x, 0.2, 0.17, 1, 0.55, 1.3);
    m.cyl(0.07, 0.085, 0.44, steel, x, 0.46, 0, 12);
    m.ball(0.09, steel, x, 0.71, 0.02);
    m.cyl(0.05, 0.05, 0.02, dim, x + s * 0.06, 0.71, 0.02, 10, 0, 0, Math.PI / 2);
    m.cyl(0.095, 0.11, 0.36, steel, x, 0.92, 0, 12);
  }
  // Fauld lames and the belt.
  for (let i = 0; i < 3; i++) m.cyl(0.29 - i * 0.02, 0.26 - i * 0.02, 0.08, i % 2 ? dim : steel, 0, 1.06 + i * 0.065, 0, 16).scale.set(1, 1, 0.75);
  m.cyl(0.25, 0.25, 0.05, leather, 0, 1.22, 0, 16).scale.set(1, 1, 0.78);
  m.box(0.07, 0.06, 0.02, brass, 0, 1.22, 0.2);
  // The breastplate with its ridge and rivets, the gorget.
  m.cyl(0.25, 0.31, 0.42, steel, 0, 1.43, 0, 16).scale.set(1, 1, 0.72);
  m.ball(0.27, steel, 0, 1.45, 0.03, 1.08, 1.0, 0.78);
  m.box(0.02, 0.36, 0.02, dim, 0, 1.45, 0.235);
  for (const s of [-1, 1]) for (const y of [1.3, 1.45, 1.58]) dot(m, 0.012, brass, s * 0.22, y, 0.16);
  m.cyl(0.16, 0.12, 0.1, steel, 0, 1.69, 0, 14);
  m.cyl(0.12, 0.11, 0.06, dim, 0, 1.76, 0, 14);
  // Pauldrons, arms, elbow cops and gauntlets hanging at the sides.
  for (const s of [-1, 1]) {
    m.ball(0.14, steel, s * 0.32, 1.6, 0, 1.1, 0.85, 1.0);
    m.ball(0.12, dim, s * 0.35, 1.52, 0, 1.05, 0.8, 0.95);
    rod(m, [s * 0.36, 1.5, 0], [s * 0.39, 1.25, 0.01], 0.075, steel, 10, 0.065);
    m.ball(0.075, steel, s * 0.39, 1.24, 0.01);
    m.cyl(0.08, 0.08, 0.02, dim, s * 0.46, 1.24, 0.01, 10, 0, 0, Math.PI / 2);
    rod(m, [s * 0.39, 1.24, 0.02], [s * 0.4, 0.99, 0.05], 0.062, steel, 10, 0.055);
    m.cyl(0.06, 0.075, 0.07, dim, s * 0.4, 0.97, 0.05, 10);
    m.ball(0.065, steel, s * 0.4, 0.89, 0.05, 0.8, 1.3, 1.0);
  }
  // The helmet: skull, face guard, visor with slits, hinge rivets, a ridge and a plume.
  m.ball(0.15, steel, 0, 1.88, 0, 1, 1.08, 1.05);
  m.cyl(0.14, 0.15, 0.17, steel, 0, 1.79, 0, 14);
  m.ball(0.12, steel, 0, 1.84, 0.07, 1.05, 0.95, 1.15);
  for (const y of [1.88, 1.85]) m.box(0.17, 0.016, 0.02, slit, 0, y, 0.2);
  for (const s of [-1, 1]) dot(m, 0.02, brass, s * 0.15, 1.86, 0.0);
  m.box(0.02, 0.05, 0.28, dim, 0, 2.03, 0);
  const plumes = ['#B8342A', '#F2EDE2', '#2E5E8C'];
  const plume = P(plumes[Math.floor(hash(seed * 4.1) * 3)], 0.9);
  for (const [x, ry] of [[-0.04, -0.3], [0, 0], [0.04, 0.3]]) {
    const f = m.ball(0.05, plume, x, 2.07, -0.08, 0.8, 2.4, 0.8);
    f.rotation.set(-0.6, ry, 0);
  }
  return m.g;
}

function treasure(seed: number): THREE.Group {
  const m = maker();
  const wood = S('darkwood', '#6A4428');
  const brass = P('#C9A04A', 0.35, 0.65);
  const gold = P('#E8B83A', 0.3, 0.75);
  const coin = P('#F0C24B', 0.28, 0.8);
  const coinGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.012, 10);
  // The chest with its brass straps, trims and lock plate.
  m.box(1.05, 0.48, 0.66, wood, 0, 0.24, 0);
  for (const x of [-0.32, 0.32]) m.box(0.06, 0.5, 0.68, brass, x, 0.25, 0);
  m.box(1.08, 0.05, 0.69, brass, 0, 0.025, 0);
  m.box(1.08, 0.04, 0.69, brass, 0, 0.48, 0);
  m.box(0.12, 0.14, 0.02, brass, 0, 0.38, 0.335);
  m.box(0.02, 0.05, 0.01, P('#1A1410', 0.9), 0, 0.37, 0.347);
  // The lid thrown open: a rounded top, lined in velvet inside.
  const L = part(m, 0, 0.5, -0.33, -1.85);
  const dome = new THREE.CylinderGeometry(0.33, 0.33, 1.05, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
  dome.scale(1, 0.55, 1);
  dome.translate(0, 0, 0.33);
  L.add(uvWorld(dome, 1), wood, 0, 0, 0);
  L.box(1.03, 0.02, 0.64, S('velvet', '#7A1F3D'), 0, 0.012, 0.33);
  for (const x of [-0.32, 0.32]) ring(L, 0.335, 0.025, brass, x, 0, 0.33, 0, Math.PI / 2, 0, Math.PI, 12).scale.set(1, 0.55, 1);
  // The heap of gold, coins all over it and gems in it.
  m.ball(0.5, gold, 0, 0.46, 0, 1.0, 0.32, 0.6);
  for (const [x, z, r] of [[-0.25, 0.05, 0.2], [0.2, -0.05, 0.24], [0.05, 0.12, 0.16]]) m.ball(r, gold, x, 0.55, z, 1, 0.5, 1);
  const surface = (x: number, z: number): number => 0.46 + 0.16 * Math.sqrt(Math.max(0, 1 - (x / 0.5) ** 2 - (z / 0.3) ** 2));
  for (let i = 0; i < 26; i++) {
    const x = (hash(seed + i * 1.1) - 0.5) * 0.86;
    const z = (hash(seed + i * 2.3) - 0.5) * 0.5;
    m.add(coinGeo, coin, x, surface(x, z) + 0.02, z, (hash(i * 3.1) - 0.5) * 1.2, 0, (hash(i * 4.7) - 0.5) * 1.2);
  }
  // Coins tipping over the front edge and spilled on the ground, a few little stacks.
  for (let i = 0; i < 6; i++) m.add(coinGeo, coin, -0.4 + i * 0.16, 0.49, 0.34, 0.9 + hash(i) * 0.4, 0, (hash(i * 2.2) - 0.5) * 0.6);
  for (let i = 0; i < 18; i++) {
    const x = (hash(seed + i * 7.3) - 0.5) * 1.3;
    const z = 0.42 + hash(seed + i * 5.9) * 0.45;
    m.add(coinGeo, coin, x, 0.008, z, (hash(i * 6.1) - 0.5) * 0.3, 0, (hash(i * 8.9) - 0.5) * 0.3);
  }
  for (const [x, z, n] of [[0.45, 0.55, 5], [-0.55, 0.7, 3], [0.15, 0.8, 4]]) for (let i = 0; i < n; i++) m.add(coinGeo, coin, x + (hash(i + x) - 0.5) * 0.01, 0.006 + i * 0.013, z, 0, 0, 0);
  for (const [x, z, a] of [[-0.2, 0.36, 0.3], [0.25, 0.36, -0.2]]) m.add(coinGeo, coin, x, 0.05, z, 1.35, a, 0);
  const gems = ['#D0213A', '#1FA35A', '#2E62D8', '#8E44C9', '#D0213A'];
  gems.forEach((c, i) => {
    const x = (hash(seed + i * 9.1) - 0.5) * 0.7;
    const z = (hash(seed + i * 3.9) - 0.5) * 0.35;
    const mat = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25, roughness: 0.12, metalness: 0.1 });
    const g = m.add(new THREE.OctahedronGeometry(0.055, 0), mat, x, surface(x, z) + 0.05, z, hash(i) * 2, hash(i * 2) * 2, 0);
    g.scale.set(1, 1.3, 1);
  });
  m.add(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({ color: '#1FA35A', emissive: '#1FA35A', emissiveIntensity: 0.25, roughness: 0.12 }), -0.25, 0.04, 0.6, 0.5, 0.3, 0);
  // A gold cup standing in the heap.
  lathe(m, [[0, 0], [0.07, 0], [0.07, 0.015], [0.02, 0.03], [0.015, 0.12], [0.03, 0.14], [0.065, 0.2], [0.07, 0.26], [0.06, 0.26], [0, 0.2]], gold, -0.28, 0.55, 0.04, 14);
  return m.g;
}

function desk(seed: number): THREE.Group {
  const m = maker();
  const oak = S('oak', '#8A5A34');
  const dark = S('darkwood', '#5A3A22');
  const brass = P('#C9A04A', 0.35, 0.65);
  const parch = P('#EADCB8', 0.85);
  // Top, turned legs, apron with two drawers.
  m.box(1.3, 0.06, 0.68, oak, 0, 0.77, 0);
  for (const x of [-0.58, 0.58]) for (const z of [-0.28, 0.28]) lathe(m, [[0, 0], [0.035, 0], [0.042, 0.08], [0.03, 0.2], [0.046, 0.45], [0.03, 0.62], [0.04, 0.7], [0.04, 0.74], [0, 0.74]], dark, x, 0, z, 10);
  m.box(1.2, 0.12, 0.6, oak, 0, 0.68, 0);
  for (const x of [-0.3, 0.3]) {
    m.box(0.45, 0.09, 0.012, dark, x, 0.68, 0.302);
    dot(m, 0.015, brass, x, 0.68, 0.312);
  }
  // A low cabinet of pigeonholes at the back, scrolls in it.
  m.box(1.2, 0.02, 0.24, oak, 0, 0.81, -0.22);
  m.box(1.2, 0.34, 0.02, dark, 0, 0.98, -0.33);
  m.box(1.24, 0.03, 0.26, oak, 0, 1.165, -0.22);
  m.box(1.2, 0.015, 0.24, oak, 0, 0.98, -0.22);
  for (let i = 0; i < 5; i++) m.box(0.02, 0.34, 0.24, oak, -0.59 + i * 0.295, 0.98, -0.22);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 2; r++) {
      const cx = -0.44 + c * 0.295;
      const cy = r ? 1.02 : 0.85;
      const k = 1 + Math.floor(hash(seed + c * 3 + r) * 3);
      for (let i = 0; i < k; i++) m.cyl(0.028, 0.028, 0.2, parch, cx - 0.06 + i * 0.06, cy, -0.19, 8, Math.PI / 2);
    }
  }
  // An open book with lines (no letters), a rolled scroll tied with a ribbon.
  m.box(0.46, 0.015, 0.32, S('leather', '#6B2E22'), -0.12, 0.808, 0.12);
  const ink = P('#8A7F6A', 0.9);
  for (const s of [-1, 1]) {
    const pg = part(m, -0.12 + s * 0.11, 0.83, 0.12, 0, 0, -s * 0.07);
    pg.box(0.21, 0.035, 0.3, P('#F3EBD6', 0.9), 0, 0, 0);
    for (let i = 0; i < 6; i++) pg.box(0.15, 0.002, 0.008, ink, 0, 0.018, -0.1 + i * 0.04);
  }
  m.cyl(0.04, 0.04, 0.36, parch, -0.42, 0.84, 0.18, 10, 0, 0.3, Math.PI / 2);
  for (const s of [-1, 1]) m.cyl(0.014, 0.014, 0.04, dark, -0.42 + s * 0.2 * Math.cos(0.3), 0.84, 0.18 - s * 0.2 * Math.sin(0.3), 6, 0, 0.3, Math.PI / 2);
  ring(m, 0.042, 0.008, P('#A82A2A', 0.7), -0.42, 0.84, 0.18, 0, 0.3 + Math.PI / 2, 0, TAU, 12);
  // The inkwell with a quill standing in it.
  m.cyl(0.05, 0.045, 0.06, P('#1B1E2B', 0.15, 0.2), 0.2, 0.83, -0.04, 12);
  m.cyl(0.025, 0.03, 0.02, P('#1B1E2B', 0.15, 0.2), 0.2, 0.87, -0.04, 10);
  const Q = part(m, 0.2, 0.86, -0.04, 0.15, 0, -0.35);
  rod(Q, [0, -0.02, 0], [0, 0.3, 0], 0.004, P('#E9E2D0', 0.6), 4);
  Q.ball(0.03, P('#F6F2E8', 0.8), 0, 0.2, 0, 0.6, 3.5, 0.18);
  // A candle in a brass holder.
  m.cyl(0.08, 0.08, 0.015, brass, 0.45, 0.808, 0.1, 14);
  m.cyl(0.015, 0.02, 0.07, brass, 0.45, 0.85, 0.1, 8);
  m.cyl(0.04, 0.03, 0.03, brass, 0.45, 0.895, 0.1, 10);
  ring(m, 0.04, 0.008, brass, 0.53, 0.86, 0.1, 0, 0, 0, TAU, 10);
  const fl = [candle(m, 0.45, 0.91, 0.1, 0.24, 0.035, 1)];
  m.g.userData.tick = (t: number) => flicker(fl, t);
  return m.g;
}

function candelabra(seed: number): THREE.Group {
  void seed;
  const m = maker();
  const iron = S('metal', '#3B3C40', 0.45, 0.7);
  // Three splayed feet, the shaft with its knops.
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i / 3) * TAU;
    rod(m, [Math.cos(a) * 0.05, 0.34, Math.sin(a) * 0.05], [Math.cos(a) * 0.38, 0.04, Math.sin(a) * 0.38], 0.022, iron, 6);
    dot(m, 0.04, iron, Math.cos(a) * 0.4, 0.035, Math.sin(a) * 0.4);
    ring(m, 0.05, 0.012, iron, Math.cos(a) * 0.22, 0.26, Math.sin(a) * 0.22, 0, -a, 0, Math.PI * 1.5, 10);
  }
  m.cyl(0.03, 0.022, 1.48, iron, 0, 1.06, 0, 8);
  for (const [y, r] of [[0.34, 0.06], [0.9, 0.05], [1.45, 0.05]]) m.ball(r, iron, 0, y, 0, 1, 0.8, 1);
  // Four arms curving out and up in a fan, a pan and socket on each, and the centre one.
  const arms: [number, number, number, number][] = [[-0.42, 1.66, 1.33, 0.44], [-0.22, 1.74, 1.5, 0.24], [0.22, 1.74, 1.5, 0.24], [0.42, 1.66, 1.33, 0.44]];
  const cups: V3[] = [[0, 1.8, 0]];
  for (const [x, y, y0, c] of arms) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, y0, 0), new THREE.Vector3(Math.sign(x) * c, y0 - 0.06, 0), new THREE.Vector3(x, y, 0));
    m.add(new THREE.TubeGeometry(curve, 12, 0.017, 6, false), iron, 0, 0, 0);
    cups.push([x, y, 0]);
  }
  const fl: Flame[] = [];
  cups.forEach(([x, y, z], i) => {
    m.cyl(0.055, 0.07, 0.022, iron, x, y + 0.011, z, 12);
    m.cyl(0.03, 0.036, 0.05, iron, x, y + 0.045, z, 10);
    dot(m, 0.02, P('#F3E8CF', 0.55), x + 0.045, y + 0.03, z + 0.02, 1.4, 0.5, 1.4);
    fl.push(candle(m, x, y + 0.07, z, i ? 0.22 : 0.24, 0.035, i + 1));
  });
  const light = glowLight(m, '#FFC46A', 2.5, 3, 0, 2.0, 0.15);
  m.g.userData.tick = (t: number) => {
    flicker(fl, t);
    light.intensity = 2.5 * flick(t, 13);
  };
  return m.g;
}

function stall(seed: number): THREE.Group {
  const m = maker();
  const planks = S('planks', '#A87A4E');
  const post = S('oldwood', '#8E7458');
  const dark = S('darkwood', '#5A3A22');
  const pairs = [['#C8402F', '#F2E8D0'], ['#2F6E9E', '#F2E8D0'], ['#3E7D4A', '#F0E2B8'], ['#D98A2B', '#F4EAD2']];
  const pair = pairs[Math.floor(hash(seed * 5.3) * pairs.length)];
  const cloth = pair.map((c) => S('fabric', c));
  // The counter.
  m.box(3.1, 0.07, 0.9, planks, 0, 0.95, 0.05);
  m.box(3.0, 0.88, 0.05, planks, 0, 0.46, 0.45);
  for (const s of [-1, 1]) m.box(0.05, 0.88, 0.8, planks, s * 1.5, 0.46, 0.05);
  m.box(3.0, 0.06, 0.06, dark, 0, 0.88, 0.47);
  // Posts, beams and the striped awning with a scalloped edge.
  for (const s of [-1, 1]) {
    m.box(0.12, 2.47, 0.12, post, s * 1.48, 1.235, 0.5);
    m.box(0.12, 2.7, 0.12, post, s * 1.48, 1.35, -0.4);
  }
  m.box(3.1, 0.08, 0.08, dark, 0, 2.44, 0.5);
  m.box(3.1, 0.08, 0.08, dark, 0, 2.67, -0.4);
  const N = 9;
  const sw = 3.5 / N;
  for (let i = 0; i < N; i++) {
    const x = -1.75 + sw * (i + 0.5);
    slat(m, [x, 2.74, -0.5], [x, 2.4, 0.96], sw + 0.002, 0.025, cloth[i % 2]);
    m.box(sw, 0.2, 0.02, cloth[i % 2], x, 2.29, 0.965);
    m.ball(sw / 2, cloth[i % 2], x, 2.19, 0.965, 1, 0.5, 0.05);
  }
  // A string of garlic hanging from the front beam.
  const garlic = P('#EDE3CC', 0.8);
  rod(m, [-1.15, 2.42, 0.5], [-0.6, 2.42, 0.5], 0.006, P('#B59A6A', 0.9), 3);
  for (let i = 0; i < 4; i++) {
    const x = -1.08 + i * 0.15;
    rod(m, [x, 2.42, 0.5], [x, 2.2 - (i % 2) * 0.06, 0.5], 0.005, P('#B59A6A', 0.9), 3);
    dot(m, 0.05, garlic, x, 2.17 - (i % 2) * 0.06, 0.5, 1, 1.1, 1);
  }
  // Goods: loaves on a tray, a basket of fruit, clay pots.
  const top = 0.985;
  m.cyl(0.36, 0.38, 0.05, S('thatch', '#B58A4A'), -0.9, top + 0.025, 0.1, 14);
  const crust = P('#C98A45', 0.75);
  const slash = P('#E8C48A', 0.8);
  for (const [x, z, ry] of [[-1.05, 0.0, 0.3], [-0.78, 0.15, -0.2], [-1.0, 0.22, 1.2]]) {
    const L = part(m, x, top + 0.1, z, 0, ry, 0);
    L.ball(0.12, crust, 0, 0, 0, 1.55, 0.6, 0.85);
    for (const dx of [-0.07, 0, 0.07]) L.box(0.02, 0.01, 0.1, slash, dx, 0.07, 0, 0, 0, 0.3);
  }
  m.ball(0.13, P('#B8773A', 0.75), -0.72, top + 0.12, -0.05, 1, 0.65, 1);
  basket(m, 0.05, top, 0.1, 0.24, 0.14);
  const apple = [P('#C0392B', 0.45), P('#D35400', 0.45), P('#B8C24A', 0.5)];
  for (let i = 0; i < 9; i++) {
    const a = (i / 7) * TAU + hash(seed + i) * 0.4;
    const d = i < 7 ? 0.14 : 0.04;
    dot(m, 0.055, apple[i % 3], 0.05 + Math.cos(a) * d, top + 0.15 + (i < 7 ? 0 : 0.05), 0.1 + Math.sin(a) * d);
  }
  claypot(m, 0.8, top, 0.0, 1.3, '#B5583A');
  claypot(m, 1.12, top, 0.15, 1.0, '#9C4A30');
  claypot(m, 1.25, top, -0.12, 1.5, '#3E6E8E');
  // A crate of cabbages and a grain sack on the ground.
  m.box(0.5, 0.32, 0.4, planks, -1.15, 0.16, 0.85);
  for (let i = 0; i < 4; i++) m.ball(0.1, P('#7FAF4A', 0.7), -1.27 + (i % 2) * 0.22, 0.36, 0.78 + Math.floor(i / 2) * 0.16);
  m.ball(0.2, S('denim', '#C9B38A'), 1.2, 0.22, 0.85, 1, 1.15, 0.85);
  m.cyl(0.04, 0.07, 0.08, S('denim', '#C9B38A'), 1.2, 0.47, 0.85, 8);
  return m.g;
}

function haycart(seed: number): THREE.Group {
  const m = maker();
  const wood = S('oldwood', '#9A7A52');
  const wheelWood = S('wood', '#7A5634');
  const iron = S('metal', '#3E4147', 0.55, 0.65);
  const hay = S('thatch', '#D8B864');
  const cx = -0.45;
  // The bed, the shafts running out to handles, a prop leg under them.
  m.box(1.5, 0.06, 1.0, wood, cx, 0.75, 0);
  for (const z of [-0.42, 0.42]) {
    m.box(2.45, 0.08, 0.08, wood, cx + 0.47, 0.68, z);
    m.cyl(0.035, 0.035, 0.22, S('wood', '#B08458'), 1.15, 0.68, z, 8, 0, 0, Math.PI / 2);
  }
  rod(m, [0.75, 0.64, 0], [0.8, 0.0, 0], 0.035, wood, 6);
  m.box(0.08, 0.06, 0.88, wood, 0.75, 0.64, 0);
  // Slatted sides: stakes and two rails, low boards front and back.
  for (const z of [-0.48, 0.48]) {
    for (const x of [-1.15, -0.7, -0.2, 0.25]) m.box(0.06, 0.48, 0.05, wood, x, 1.02, z);
    for (const y of [0.95, 1.2]) m.box(1.5, 0.06, 0.04, wood, cx, y, z);
  }
  for (const x of [-1.18, 0.28]) m.box(0.04, 0.22, 1.0, wood, x, 0.89, 0);
  // The axle, its blocks and two spoked wheels.
  rod(m, [cx, 0.55, -0.74], [cx, 0.55, 0.74], 0.04, iron, 8);
  for (const z of [-0.42, 0.42]) m.box(0.14, 0.17, 0.1, wood, cx, 0.635, z);
  for (const z of [-0.62, 0.62]) {
    const W = part(m, cx, 0.55, z);
    ring(W, 0.5, 0.045, wheelWood, 0, 0, 0, 0, 0, 0, TAU, 24);
    ring(W, 0.54, 0.018, iron, 0, 0, 0, 0, 0, 0, TAU, 24);
    W.cyl(0.09, 0.09, 0.18, wheelWood, 0, 0, 0, 12, Math.PI / 2);
    W.cyl(0.05, 0.05, 0.2, iron, 0, 0, 0, 10, Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + hash(seed) * 0.4;
      rod(W, [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0], [Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0], 0.024, wheelWood, 6, 0.02);
    }
  }
  // The load of hay heaped high and spilling, loose straws, a pitchfork stuck in it.
  m.ball(0.75, hay, cx, 1.05, 0, 1.0, 0.62, 0.7);
  for (const [x, y, z, r] of [[-0.85, 1.32, 0.08, 0.38], [-0.12, 1.4, -0.1, 0.4], [-0.5, 1.55, 0.04, 0.36], [-0.3, 1.2, 0.42, 0.3], [-0.75, 1.15, -0.45, 0.28]]) {
    m.ball(r, hay, x, y, z, 1.1, 0.7, 1);
  }
  const straw = P('#E8CF7E', 0.9);
  for (let i = 0; i < 26; i++) {
    const a = hash(seed + i * 1.7) * TAU;
    const x = cx + Math.cos(a) * 0.6 * hash(seed + i * 2.9);
    const z = Math.sin(a) * 0.5;
    m.box(0.012, 0.28, 0.012, straw, x, 1.2 + hash(seed + i * 3.3) * 0.45, z, (hash(i * 4.1) - 0.5) * 2.4, 0, (hash(i * 5.3) - 0.5) * 2.4);
  }
  for (const [x, z] of [[-1.3, 0.55], [0.4, 0.7], [-0.9, -0.85]]) m.ball(0.16, hay, x, 0.02, z, 1.3, 0.25, 1);
  rod(m, [-0.2, 1.25, 0.1], [0.42, 1.82, 0.22], 0.018, S('wood', '#B08458'), 6);
  return m.g;
}

function rack(seed: number): THREE.Group {
  const m = maker();
  const oak = S('oak', '#7E5A38');
  const dark = S('darkwood', '#5A3A22');
  const shaft = S('wood', '#B98A55');
  const steel = S('metal', '#AEB5BD', 0.32, 0.8);
  const iron = S('metal', '#3E4147', 0.5, 0.7);
  // Feet, uprights with finials, the butt trough and the top rail with pegs.
  for (const x of [-0.9, 0.9]) {
    m.box(0.12, 0.1, 0.6, dark, x, 0.05, 0);
    m.box(0.1, 1.9, 0.1, oak, x, 1.0, 0);
    m.ball(0.07, dark, x, 1.99, 0);
  }
  m.box(1.9, 0.08, 0.3, oak, 0, 0.2, 0);
  m.box(1.9, 0.08, 0.03, dark, 0, 0.26, 0.14);
  m.box(1.9, 0.1, 0.1, oak, 0, 1.55, -0.02);
  for (const x of [-0.79, -0.65, -0.51, -0.37, 0.3, 0.45, 0.54, 0.69]) rod(m, [x, 1.55, 0.03], [x, 1.57, 0.16], 0.018, dark, 6);
  // Three spears.
  for (const x of [-0.72, -0.58, -0.44]) {
    rod(m, [x, 0.24, 0.1], [x, 1.95, 0.05], 0.021, shaft, 8);
    m.cyl(0.026, 0.02, 0.09, iron, x, 1.96, 0.05, 8);
    const h = m.add(new THREE.OctahedronGeometry(1, 0), steel, x, 2.08, 0.05);
    h.scale.set(0.045, 0.13, 0.012);
  }
  // Two old muskets, side on (barrel up the -x side): stock, lock, trigger guard, ramrod, brass butt plate.
  const brass = P('#C9A04A', 0.35, 0.65);
  const stock = S('wood', '#7A4A2A');
  for (const x of [0.38, 0.62]) {
    const G = part(m, x, 0.24, 0.1, 0, 0, 0.03);
    G.box(0.11, 0.34, 0.05, stock, 0.02, 0.17, 0);
    G.box(0.115, 0.025, 0.055, brass, 0.02, 0.0125, 0);
    G.box(0.05, 0.24, 0.045, stock, -0.005, 0.44, 0, 0, 0, -0.1);
    G.box(0.045, 0.82, 0.045, stock, -0.02, 0.96, 0);
    G.cyl(0.016, 0.016, 1.2, iron, -0.045, 1.15, 0, 8);
    G.cyl(0.006, 0.006, 0.8, dark, 0.008, 1.0, 0, 4);
    G.box(0.025, 0.07, 0.008, iron, -0.03, 0.6, 0.026);
    G.box(0.012, 0.035, 0.012, iron, -0.05, 0.645, 0.03, 0, 0, 0.4);
    ring(G, 0.03, 0.006, brass, 0.02, 0.55, 0, 0, 0, -Math.PI / 2, Math.PI, 8);
  }
  // A round shield hanging on the rail: plain painted boards, iron rim and boss.
  const paints = ['#7A2E28', '#2F4E6E', '#8A6A3A'];
  const face = S('planks', paints[Math.floor(hash(seed * 6.7) * paints.length)]);
  m.cyl(0.28, 0.28, 0.05, face, -0.05, 1.2, 0.14, 16, Math.PI / 2);
  ring(m, 0.28, 0.022, iron, -0.05, 1.2, 0.14, 0, 0, 0, TAU, 24);
  m.ball(0.075, iron, -0.05, 1.2, 0.17, 1, 1, 0.6);
  rod(m, [-0.05, 1.48, 0.12], [-0.05, 1.57, 0.06], 0.012, leatherOf(), 4);
  return m.g;
}

function drum(seed: number): THREE.Group {
  const m = maker();
  const pairs = [['#A3302A', '#F0E4C8'], ['#2C4F80', '#D9B45A'], ['#2F5D3A', '#E9DFC6'], ['#6B3A22', '#D9B45A']];
  const [shellC, hoopC] = pairs[Math.floor(hash(seed * 7.9) * pairs.length)];
  const D = part(m, 0, 0, 0, 0, 0.55, 0);
  const wood = S('oak', '#8A6440');
  // The cradle: two crossed trestles and stretchers.
  for (const x of [-0.2, 0.2]) {
    slat(D, [x, 0.0, -0.32], [x, 0.46, 0.3], 0.06, 0.05, wood);
    slat(D, [x, 0.0, 0.32], [x, 0.46, -0.3], 0.06, 0.05, wood);
  }
  rod(D, [-0.23, 0.23, 0], [0.23, 0.23, 0], 0.025, wood, 6);
  for (const z of [-0.31, 0.31]) rod(D, [-0.23, 0.03, z], [0.23, 0.03, z], 0.022, wood, 6);
  // The drum lying on it: painted shell, skin heads, hoops, rope tension in a zigzag.
  const cy = 0.75;
  D.cyl(0.4, 0.4, 0.56, S('painted', shellC), 0, cy, 0, 20, 0, 0, Math.PI / 2);
  const skin = P('#EFE3C8', 0.8);
  for (const s of [-1, 1]) {
    D.cyl(0.39, 0.39, 0.02, skin, s * 0.29, cy, 0, 20, 0, 0, Math.PI / 2);
    const h = ring(D, 0.41, 0.04, S('painted', hoopC), s * 0.28, cy, 0, 0, Math.PI / 2, 0, TAU, 24);
    h.scale.set(1, 1, 1.5);
  }
  const rope = P('#E8DCB8', 0.9);
  const N = 10;
  const at = (x: number, a: number): V3 => [x, cy + Math.cos(a) * 0.425, Math.sin(a) * 0.425];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    const b = a + Math.PI / N;
    rod(D, at(-0.24, a), at(0.24, b), 0.008, rope, 3);
    rod(D, at(0.24, b), at(-0.24, a + TAU / N), 0.008, rope, 3);
    // A leather tug on each pair, lying flat on the shell.
    D.box(0.04, 0.05, 0.02, leatherOf(), 0.16, cy + Math.cos(b - 0.06) * 0.43, Math.sin(b - 0.06) * 0.43, b - 0.06 - Math.PI / 2);
  }
  ring(D, 0.025, 0.007, P('#C9A04A', 0.35, 0.65), 0, cy + 0.402, 0.0, Math.PI / 2, 0, 0, TAU, 10);
  // The sling hanging in front, two sticks crossed on top.
  const sling = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.28, cy + 0.36, 0.2), new THREE.Vector3(0, cy - 0.15, 0.75), new THREE.Vector3(0.28, cy + 0.36, 0.2));
  D.add(new THREE.TubeGeometry(sling, 14, 0.016, 5, false), leatherOf(), 0, 0, 0);
  const stick = S('wood', '#D2A86E');
  for (const [a, b] of [[[-0.3, 1.19, 0.12], [0.28, 1.2, -0.14]], [[-0.28, 1.21, -0.12], [0.3, 1.2, 0.1]]] as [V3, V3][]) {
    rod(D, a, b, 0.016, stick, 6, 0.012);
    dot(D, 0.026, stick, b[0], b[1], b[2]);
  }
  return m.g;
}

/** A history object, standing at the origin and facing +z. seed varies colours and small details. */
export function histObject(kind: HistObject, seed = 1): THREE.Group {
  const g = build(kind, seed);
  g.userData.hist = kind;
  return g;
}

function build(kind: HistObject, seed: number): THREE.Group {
  switch (kind) {
    case 'anvil':
      return anvil(seed);
    case 'forge':
      return forge(seed);
    case 'cauldron':
      return cauldron(seed);
    case 'spinwheel':
      return spinwheel(seed);
    case 'loom':
      return loom(seed);
    case 'press':
      return press(seed);
    case 'globe':
      return globe(seed);
    case 'telescope':
      return telescope(seed);
    case 'stocks':
      return stocks(seed);
    case 'plow':
      return plow(seed);
    case 'barrels':
      return barrels(seed);
    case 'cannonballs':
      return cannonballs(seed);
    case 'armor':
      return armor(seed);
    case 'treasure':
      return treasure(seed);
    case 'desk':
      return desk(seed);
    case 'candelabra':
      return candelabra(seed);
    case 'stall':
      return stall(seed);
    case 'haycart':
      return haycart(seed);
    case 'rack':
      return rack(seed);
    case 'drum':
      return drum(seed);
  }
}
