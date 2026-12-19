import * as THREE from 'three';
import type { HistHome } from '@shared/town';
import { uvWorld } from './surfaces';
import { maker, S, P, glow, hash, hipRoof, prism } from './landmarks';

// History homes (2026-12-14): the houses, halls and towers history stories happen in, from a frontier log cabin to
// a Mayan pyramid. Same rules as the landmarks: simple shapes in the kit's real surfaces, chunky and warm, the
// origin at ground centre and the front (door) facing +z, a person about 2.1 tall and a door about 3. `seed` varies
// the small things (door paint, shutters, which window has a lamp in it).
//
// Note: landmarks.ts imports this file and this file imports landmarks.ts, so nothing here may call an import at
// module load time (only inside functions).

type Mat = THREE.Material;
type Mk = ReturnType<typeof maker>;

const PI = Math.PI;
const UP = new THREE.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

function pick<T>(list: readonly T[], seed: number, salt = 0): T {
  return list[Math.floor(hash(seed * 13.7 + salt * 3.1) * list.length) % list.length];
}

/** A window with a lamp behind it: warm, but not a night-time blaze. */
const lamp = (): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color: '#F2C77E', emissive: '#E89A3C', emissiveIntensity: 0.45, roughness: 0.4 });
const pane = (): THREE.MeshStandardMaterial => P('#3E4C5E', 0.2, 0.1);
const dark = (c = '#241D18'): THREE.MeshStandardMaterial => P(c, 0.95);

/** Build a few pieces in their own frame (moved to x,y,z and turned ry), so a roof or a window can face any way. */
function part(m: Mk, x: number, y: number, z: number, ry: number, build: (k: Mk) => void): THREE.Group {
  const k = maker();
  build(k);
  k.g.position.set(x, y, z);
  k.g.rotation.y = ry;
  m.g.add(k.g);
  return k.g;
}

/** A round pole from a to b. */
function beam(m: Mk, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: Mat, seg = 6): THREE.Mesh {
  const d = b.clone().sub(a);
  const mesh = m.cyl(r, r, d.length(), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, seg);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  return mesh;
}

/** A flat board from a to b: w across (x when it runs in the yz plane), t thick. */
function board(m: Mk, a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, mat: Mat): THREE.Mesh {
  const d = b.clone().sub(a);
  const mesh = m.box(w, d.length(), t, mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  return mesh;
}

/** Tilt (rx) first, then turn (ry): for things laid round a dome or a cone. */
function yxz(o: THREE.Object3D, rx: number, ry: number): void {
  o.rotation.set(rx, ry, 0, 'YXZ');
}

/** A block w by d at the foot whose sides lean in (k = top size / foot size), standing on y. Flat-shaded. */
function frustum(m: Mk, w: number, d: number, h: number, k: number, mat: Mat, x: number, y: number, z: number): THREE.Mesh {
  const R = Math.SQRT1_2;
  const geo = new THREE.CylinderGeometry(R * k, R, h, 4, 1).rotateY(PI / 4).scale(w, 1, d).toNonIndexed();
  geo.computeVertexNormals();
  return m.add(uvWorld(geo, 1), mat, x, y + h / 2, z);
}

/** A hipped roof with a ridge: four slopes, eaves w by d, the ridge `ridge` long along x, h tall. */
function hipRidge(m: Mk, w: number, d: number, h: number, ridge: number, mat: Mat, x: number, y: number, z: number): THREE.Mesh {
  const a = [-w / 2, 0, d / 2];
  const b = [w / 2, 0, d / 2];
  const c = [w / 2, 0, -d / 2];
  const e = [-w / 2, 0, -d / 2];
  const r1 = [-ridge / 2, h, 0];
  const r2 = [ridge / 2, h, 0];
  const tris = [a, b, r2, a, r2, r1, c, e, r1, c, r1, r2, b, c, r2, e, a, r1, a, e, c, a, c, b];
  const pos: number[] = [];
  for (const p of tris) pos.push(p[0], p[1], p[2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return m.add(uvWorld(geo, 1), mat, x, y, z);
}

/** A gabled roof along x like the landmarks' gable, but t thick (thatch) with a rounded ridge, and rolled eaves if asked. */
function thickGable(m: Mk, w: number, d: number, h: number, y: number, mat: Mat, z = 0, over = 0.6, t = 0.3, ends?: Mat, eaveRoll = false): void {
  if (ends) for (const s of [-1, 1]) prism(m, d, h, 0.2, ends, (s * w) / 2, y, z).rotation.y = PI / 2;
  const half = d / 2 + over;
  const len = Math.hypot(half, h);
  const a = Math.atan2(h, half);
  const ny = (Math.cos(a) * t) / 2;
  const nz = (Math.sin(a) * t) / 2;
  for (const s of [-1, 1]) {
    m.box(w + over * 2, t, len, mat, 0, y + h / 2 + ny, z + (s * half) / 2 + s * nz, s * a, 0, 0);
    if (eaveRoll) m.cyl(t / 2, t / 2, w + over * 2, mat, 0, y + ny, z + s * (half + nz), 8, 0, 0, PI / 2);
  }
  m.cyl(t * 0.8, t * 0.8, w + over * 2, mat, 0, y + h + ny, z, 8, 0, 0, PI / 2);
}

/** The height of a curved roof at s across (|s| <= W): p > 1 bulges like a hull, p < 1 sags and flicks up (Chinese). */
const curve = (s: number, W: number, H: number, low: number, p: number): number => low + (H - low) * (1 - Math.pow(Math.min(1, Math.abs(s) / W), p));

/** A thick curved roof along x, len long, its eaves W either side of z at height low, the ridge at H. */
function curvedRoof(m: Mk, len: number, W: number, H: number, low: number, p: number, t: number, mat: Mat, x: number, y: number, z: number, n = 10): void {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= n * 2; i++) {
    const s = -W + (i / n) * W;
    pts.push(new THREE.Vector2(s, curve(s, W, H, low, p)));
  }
  for (let i = n * 2; i >= 0; i--) {
    const s = -W + (i / n) * W;
    pts.push(new THREE.Vector2(s, curve(s, W, H, low, p) - t));
  }
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2);
  geo.rotateY(PI / 2);
  m.add(uvWorld(geo, 1), mat, x, y, z);
}

/** The end wall under a curved roof: from base up to the roof's underside, half wide either side of z. */
function curvedEnd(m: Mk, W: number, H: number, low: number, p: number, t: number, half: number, base: number, mat: Mat, x: number, y: number, z: number, n = 8): void {
  const pts = [new THREE.Vector2(-half, base)];
  for (let i = 0; i <= n * 2; i++) {
    const s = -half + (i / (n * 2)) * half * 2;
    pts.push(new THREE.Vector2(s, Math.max(base + 0.01, curve(s, W, H, low, p) - t)));
  }
  pts.push(new THREE.Vector2(half, base));
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.2, bevelEnabled: false });
  geo.translate(0, 0, -0.1);
  geo.rotateY(PI / 2);
  m.add(uvWorld(geo, 1), mat, x, y, z);
}

interface WinOpt {
  ry?: number;
  mull?: 'cross' | 'grid' | 'bars' | 'sash' | 'none';
  sill?: Mat;
  shutter?: Mat;
  top?: 'arch' | 'point';
}

/** A window centred on x,y on a wall face at z (facing +z, or turned by ry): frame, glass, glazing bars. */
function win(m: Mk, w: number, h: number, x: number, y: number, z: number, frame: Mat, glass: Mat, o: WinOpt = {}): void {
  part(m, x, y, z, o.ry ?? 0, (k) => {
    const f = 0.13;
    k.box(w + f * 2, h + f * 2, 0.12, frame, 0, 0, 0);
    k.box(w, h, 0.06, glass, 0, 0, 0.05);
    if (o.top === 'arch') {
      k.cyl(w / 2 + f, w / 2 + f, 0.12, frame, 0, h / 2, 0, 12, PI / 2);
      k.cyl(w / 2, w / 2, 0.06, glass, 0, h / 2, 0.05, 12, PI / 2);
    } else if (o.top === 'point') {
      prism(k, w + f * 2, w * 0.75 + f, 0.12, frame, 0, h / 2, 0);
      prism(k, w, w * 0.7, 0.06, glass, 0, h / 2, 0.05);
    }
    const b = 0.055;
    const mull = o.mull ?? 'cross';
    if (mull === 'cross') {
      k.box(b, h, 0.05, frame, 0, 0, 0.09);
      k.box(w, b, 0.05, frame, 0, h * 0.12, 0.09);
    } else if (mull === 'grid') {
      for (const s of [-1, 1]) {
        k.box(b, h, 0.05, frame, (s * w) / 6, 0, 0.09);
        k.box(w, b, 0.05, frame, 0, (s * h) / 6, 0.09);
      }
    } else if (mull === 'bars') {
      for (let i = 1; i < 4; i++) k.box(b * 1.4, h, 0.06, frame, -w / 2 + (i * w) / 4, 0, 0.09);
    } else if (mull === 'sash') {
      k.box(w, b * 1.4, 0.06, frame, 0, 0, 0.09);
    }
    if (o.sill) k.box(w + 0.45, 0.12, 0.32, o.sill, 0, -h / 2 - f - 0.04, 0.12);
    if (o.shutter) for (const s of [-1, 1]) k.box(w / 2, h + f, 0.08, o.shutter, s * (w * 0.75 + f + 0.05), 0, 0.02);
  });
}

interface DoorOpt {
  ry?: number;
  y?: number;
  top?: 'arch' | 'point';
  battens?: Mat;
  knob?: boolean;
  trim?: number;
}

/** A door w by h standing on y (default the ground) on a wall face at z, in its frame. */
function door(m: Mk, w: number, h: number, x: number, z: number, mat: Mat, frame: Mat, o: DoorOpt = {}): void {
  part(m, x, o.y ?? 0, z, o.ry ?? 0, (k) => {
    const f = o.trim ?? 0.16;
    k.box(w + f * 2, h + f, 0.12, frame, 0, (h + f) / 2, 0);
    k.box(w, h, 0.1, mat, 0, h / 2, 0.06);
    if (o.top === 'arch') {
      k.cyl(w / 2 + f, w / 2 + f, 0.12, frame, 0, h, 0, 14, PI / 2);
      k.cyl(w / 2, w / 2, 0.1, mat, 0, h, 0.06, 14, PI / 2);
    } else if (o.top === 'point') {
      prism(k, w + f * 2, w * 0.8 + f, 0.12, frame, 0, h, 0);
      prism(k, w, w * 0.75, 0.1, mat, 0, h, 0.06);
    }
    if (o.battens) for (const fy of [0.2, 0.78]) k.box(w * 0.94, 0.12, 0.05, o.battens, 0, h * fy, 0.13);
    if (o.knob !== false) k.ball(0.07, P('#C9A24A', 0.35, 0.7), w * 0.32, h * 0.47, 0.15);
  });
}

/** A wooden barrel with two iron hoops. */
function barrel(m: Mk, x: number, y: number, z: number, h = 1.0): void {
  m.cyl(0.4, 0.4, h, S('oak', '#7A5634'), x, y + h / 2, z, 12);
  for (const f of [0.2, 0.8]) m.cyl(0.42, 0.42, 0.06, P('#3A3836', 0.5, 0.6), x, y + h * f, z, 12);
}

function logcabin(seed: number): THREE.Group {
  const m = maker();
  const log = S('bark', '#7B5A3C');
  const chink = P('#CDBB98', 0.95);
  const stone = S('stone', '#8E897F');
  const plank = S('planks', '#8C6844');
  const roof = S('shingle', '#5E4A3A');
  const trim = S('wood', '#6A4A2E');
  const doorMat = S('wood', pick(['#6B4A2E', '#7E3B2A', '#4F5E3A', '#5A4632'], seed));
  const W = 8;
  const D = 6;
  const r = 0.27;
  const step = 0.48;
  const rows = 7;
  m.box(W + 0.4, 0.5, D + 0.4, stone, 0, 0.25, 0);
  const y0 = 0.5 + r;
  const top = y0 + (rows - 1) * step + step / 2 + r;
  // The chinking between the logs.
  m.box(W + 0.32, top - 0.5, D + 0.32, chink, 0, (top + 0.5) / 2, 0);
  // Round logs, the side ones half a log higher so the corners cross; the front ones leave a gap for the door.
  for (let i = 0; i < rows; i++) {
    const y = y0 + i * step;
    for (const s of [-1, 1]) {
      if (s === 1 && i < 5) {
        const L = W / 2 + 0.55 - 0.85;
        for (const t of [-1, 1]) m.cyl(r, r, L, log, t * (0.85 + L / 2), y, D / 2, 9, 0, 0, PI / 2);
      } else m.cyl(r, r, W + 1.1, log, 0, y, (s * D) / 2, 9, 0, 0, PI / 2);
      m.cyl(r, r, D + 1.1, log, (s * W) / 2, y + step / 2, 0, 9, PI / 2, 0, 0);
    }
  }
  door(m, 1.5, 2.4, 0, D / 2 + 0.12, doorMat, trim, { y: 0.5, battens: trim, trim: 0.12 });
  const lit = hash(seed * 2.1) > 0.55;
  for (const s of [-1, 1]) win(m, 0.95, 0.95, s * 2.5, 2.1, D / 2 + 0.28, trim, lit && s === 1 ? lamp() : pane(), { sill: trim, shutter: plank });
  thickGable(m, W + 0.6, D + 0.6, 2.5, top - 0.05, roof, 0, 0.6, 0.3, plank);
  // The porch: plank floor, log posts, a shed roof, a rail each side of the steps.
  const pf = D / 2 + 2.25;
  m.box(W + 0.6, 0.22, 2.3, plank, 0, 0.42, D / 2 + 1.3);
  for (const x of [-3.9, -1.3, 1.3, 3.9]) m.cyl(0.15, 0.15, 2.85, log, x, 0.53 + 1.425, pf, 8);
  m.box(W + 0.8, 0.22, 0.26, trim, 0, 3.42, pf);
  board(m, V(0, 3.75, D / 2 + 0.1), V(0, 3.3, D / 2 + 2.8), W + 0.9, 0.16, roof);
  for (const s of [-1, 1]) {
    m.box(2.6, 0.1, 0.1, trim, s * 2.6, 1.45, pf);
    for (let i = 0; i < 6; i++) m.box(0.07, 0.9, 0.07, trim, s * (1.6 + i * 0.4), 1.0, pf);
  }
  m.box(2, 0.3, 0.5, stone, 0, 0.15, D / 2 + 2.7);
  // The stone chimney up the right gable end.
  const cx = W / 2 + 0.8;
  frustum(m, 1.9, 1.6, 2.6, 0.8, stone, cx, 0, -0.4);
  m.box(1.1, 5.4, 1.0, stone, cx, 5.1, -0.4);
  m.box(1.3, 0.25, 1.2, stone, cx, 7.9, -0.4);
  m.box(0.7, 0.1, 0.6, dark(), cx, 8.05, -0.4);
  // Firewood stacked by the left wall, ends to the camera, and the chopping block.
  const fire = S('oak', '#9C7448');
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) m.cyl(0.2, 0.2, 1.3, fire, -W / 2 - 2.0 + (i + row / 2) * 0.42, 0.2 + row * 0.36, 1.0, 8, PI / 2, 0, 0);
  m.cyl(0.36, 0.32, 0.6, fire, -W / 2 - 1.0, 0.3, 2.7, 10);
  m.box(0.07, 0.8, 0.07, trim, -W / 2 - 0.95, 0.85, 2.7, 0, 0, 0.35);
  m.box(0.1, 0.22, 0.32, P('#5A5D62', 0.4, 0.7), -W / 2 - 1.05, 0.62, 2.7);
  return m.g;
}

function cottage(seed: number): THREE.Group {
  const m = maker();
  const W = 7.6;
  const D = 5.2;
  const stone = S('stone', '#B0A898');
  const moss = S('mossy', '#8E8A72');
  const thatch = S('thatch', '#9A8155');
  const wood = S('oldwood', '#6B5038');
  const doorMat = S('wood', pick(['#6E4B2E', '#4F6A3E', '#7A3A2C', '#3F5A6E'], seed));
  m.box(W + 0.3, 0.5, D + 0.3, moss, 0, 0.25, 0);
  m.box(W, 3.0, D, stone, 0, 1.9, 0);
  const top = 3.4;
  thickGable(m, W, D, 3.6, top, thatch, 0, 0.9, 0.8, stone, true);
  // The chimney on the right gable end, through the thatch.
  m.box(1.1, 5.3, 1.0, stone, W / 2 - 0.6, 5.65, -0.7);
  m.box(1.3, 0.25, 1.2, stone, W / 2 - 0.6, 8.35, -0.7);
  m.box(0.6, 0.1, 0.5, dark(), W / 2 - 0.6, 8.5, -0.7);
  door(m, 1.2, 2.1, 0.3, D / 2 + 0.02, doorMat, wood, { y: 0.5, top: 'arch', battens: wood });
  m.box(1.8, 0.16, 0.8, S('stone', '#9E978A'), 0.3, 0.08, D / 2 + 0.5);
  const lit = hash(seed * 1.7) > 0.5;
  win(m, 0.8, 0.8, -2.2, 2.0, D / 2 + 0.04, wood, lit ? lamp() : pane(), { sill: wood, shutter: doorMat });
  win(m, 0.8, 0.8, 2.5, 2.0, D / 2 + 0.04, wood, pane(), { sill: wood, shutter: doorMat });
  // A flower box under the left window.
  m.box(1.2, 0.3, 0.35, wood, -2.2, 1.35, D / 2 + 0.3);
  const flowers = ['#D9534F', '#F2C14E', '#E8E3F0', '#C65A9B'];
  for (let i = 0; i < 4; i++) m.ball(0.15, P(flowers[(i + Math.floor(seed)) % 4], 0.8), -2.6 + i * 0.27, 1.62, D / 2 + 0.3);
  // Stepping stones, a rain barrel at the corner.
  for (let i = 0; i < 3; i++) m.cyl(0.36, 0.38, 0.08, S('stone', '#9E978A'), 0.3 + (i % 2) * 0.3 - 0.15, 0.04, D / 2 + 1.4 + i * 0.85, 8);
  barrel(m, -W / 2 - 0.55, 0, D / 2 - 0.6);
  return m.g;
}

function tudor(seed: number): THREE.Group {
  const m = maker();
  const W = 8;
  const D = 6;
  const h1 = 3.0;
  const j = 0.6;
  const plaster = S('plaster', '#F1EADB');
  const bm = S('darkwood', '#3A2A1E');
  const brick = S('brick', '#9A5038');
  const useThatch = hash(seed * 3.3) > 0.6;
  const roof = useThatch ? S('thatch', '#8E7650') : S('clayroof', '#7C4C3A');
  const rt = useThatch ? 0.7 : 0.3;
  const glass = P('#56677A', 0.2, 0.1);
  // Ground floor on a brick plinth.
  m.box(W + 0.2, 0.5, D + 0.2, brick, 0, 0.25, 0);
  m.box(W, h1, D, plaster, 0, 0.5 + h1 / 2, 0);
  const y1 = 0.5 + h1;
  // The upper floor sticks out over the front (the jetty), on joist ends.
  const D2 = D + j;
  const z2 = j / 2;
  const h2 = 2.8;
  m.box(W + 0.4, 0.3, D2 + 0.1, bm, 0, y1 + 0.15, z2);
  m.box(W + 0.3, h2, D2, plaster, 0, y1 + 0.3 + h2 / 2, z2);
  const top = y1 + 0.3 + h2;
  for (let x = -W / 2 + 0.3; x <= W / 2 - 0.2; x += 0.6) m.box(0.2, 0.2, j + 0.1, bm, x, y1 - 0.1, D / 2 + j / 2);
  // Ground floor timbers: posts, sill and head rails, braces in the end bays.
  const zf = D / 2 + 0.04;
  for (const x of [-W / 2 + 0.1, -2.6, -0.85, 0.85, 2.6, W / 2 - 0.1]) m.box(0.2, h1, 0.1, bm, x, 0.5 + h1 / 2, zf);
  for (const y of [0.65, 3.4]) m.box(W, 0.2, 0.1, bm, 0, y, zf);
  for (const s of [-1, 1]) board(m, V(s * 2.75, 0.75, zf), V(s * 3.85, 3.3, zf), 0.18, 0.1, bm);
  for (const s of [-1, 1]) win(m, 1.0, 1.2, s * 1.72, 2.0, zf + 0.04, bm, glass, { mull: 'grid' });
  door(m, 1.3, 2.4, 0, zf, S('oak', '#6A4428'), bm, { y: 0.5, battens: bm, trim: 0.1 });
  // Upper floor: close studding, three rails, three windows.
  const zf2 = D / 2 + j + 0.04;
  for (let x = -(W + 0.3) / 2 + 0.08; x <= (W + 0.3) / 2; x += 0.55) m.box(0.16, h2, 0.1, bm, x, y1 + 0.3 + h2 / 2, zf2);
  for (const y of [y1 + 0.4, y1 + 0.3 + h2 * 0.45, top - 0.1]) m.box(W + 0.3, 0.18, 0.1, bm, 0, y, zf2);
  const lit = Math.floor(hash(seed * 4.4) * 4);
  [-2.7, 0, 2.7].forEach((x, i) => win(m, 1.3, 1.0, x, y1 + 1.5, zf2 + 0.05, bm, i === lit ? lamp() : glass, { mull: 'grid' }));
  // Side timbers.
  for (const s of [-1, 1]) {
    const xg = s * (W / 2 + 0.04);
    for (const y of [0.65, 3.4]) m.box(0.1, 0.2, D, bm, xg, y, 0);
    m.box(0.1, h1, 0.2, bm, xg, 0.5 + h1 / 2, 0);
    const xu = s * ((W + 0.3) / 2 + 0.04);
    for (let z = -D2 / 2 + z2 + 0.1; z <= D2 / 2 + z2; z += 0.8) m.box(0.1, h2, 0.16, bm, xu, y1 + 0.3 + h2 / 2, z);
    m.box(0.1, 0.18, D2, bm, xu, top - 0.1, z2);
  }
  // The steep main roof, its gable ends timbered.
  thickGable(m, W + 0.3, D2, 4.2, top, roof, z2, 0.5, rt, plaster);
  for (const s of [-1, 1]) {
    const x = s * ((W + 0.3) / 2 + 0.12);
    m.box(0.1, 3.6, 0.18, bm, x, top + 1.8, z2);
    m.box(0.1, 0.18, 4.4, bm, x, top + 1.3, z2);
    for (const t of [-1, 1]) board(m, V(x, top + 0.1, z2 + t * 2.7), V(x, top + 2.4, z2 + t * 0.2), 0.1, 0.18, bm);
  }
  // A jettied front gable over the left half.
  part(m, -1.9, top, 2.05, PI / 2, (k) => thickGable(k, 4.1, 3.6, 3.2, 0, roof, 0, 0.35, rt, plaster));
  m.box(3.9, 0.25, 0.6, bm, -1.9, top - 0.05, 3.85);
  const zg = 4.22;
  m.box(0.16, 2.9, 0.1, bm, -1.9, top + 1.45, zg);
  m.box(3.0, 0.16, 0.1, bm, -1.9, top + 0.15, zg);
  for (const t of [-1, 1]) board(m, V(-1.9 + t * 1.6, top + 0.2, zg), V(-1.9 + t * 0.15, top + 2.6, zg), 0.16, 0.1, bm);
  win(m, 0.8, 0.6, -1.9, top + 1.1, zg + 0.05, bm, glass, { mull: 'cross' });
  // Tall brick chimney with two pots.
  m.box(1.2, 11.4, 1.1, brick, 2.6, 0.5 + 5.7, -1.2);
  m.box(1.4, 0.25, 1.3, brick, 2.6, 11.7, -1.2);
  for (const x of [2.35, 2.85]) m.cyl(0.18, 0.15, 0.6, P('#9A5A3A', 0.8), x, 12.1, -1.2, 8);
  return m.g;
}

function adobe(seed: number): THREE.Group {
  const m = maker();
  const mud = S('stucco', '#C9946A');
  const mud2 = S('mud', '#B98458');
  const viga = S('oldwood', '#7A5A3E');
  const doorMat = S('painted', pick(['#3E7F8C', '#2F5E8E', '#7A4B2C', '#4E7A4A'], seed));
  /** A low wall round a flat roof. */
  const parapet = (w: number, d: number, y: number, x: number, z: number): void => {
    for (const s of [-1, 1]) {
      m.box(w, 0.45, 0.3, mud, x, y + 0.22, z + s * (d / 2 - 0.15));
      m.box(0.3, 0.45, d, mud, x + s * (w / 2 - 0.15), y + 0.22, z);
    }
  };
  // The lower block, its walls leaning in a little, and the smaller upper block set back on its roof.
  frustum(m, 9, 6.6, 3.4, 0.97, mud, 0, 0, 0);
  const t1 = 3.4;
  const pw = 9 * 0.97;
  const pd = 6.6 * 0.97;
  parapet(pw, pd, t1, 0, 0);
  frustum(m, 4.8, 3.8, 2.8, 0.96, mud, -1.8, t1, -1.2);
  parapet(4.8 * 0.96, 3.8 * 0.96, t1 + 2.8, -1.8, -1.2);
  // Roof beams (vigas) poking out of the walls, and two spouts.
  for (let i = 0; i < 7; i++) m.cyl(0.14, 0.14, 1.0, viga, -3.8 + i * 1.27, t1 - 0.35, pd / 2 + 0.3, 8, PI / 2);
  const fu = -1.2 + (3.8 * 0.96) / 2;
  for (let i = 0; i < 4; i++) m.cyl(0.13, 0.13, 0.9, viga, -3.5 + i * 1.15, t1 + 2.45, fu + 0.3, 8, PI / 2);
  for (const s of [-1, 1]) m.box(1.2, 0.2, 0.3, viga, s * (pw / 2 + 0.45), t1 + 0.1, 1.2);
  // Door with a beam lintel, deep small windows.
  door(m, 1.1, 2.2, 1.7, 3.28, doorMat, viga, { battens: viga, trim: 0.1 });
  m.box(1.8, 0.25, 0.4, viga, 1.7, 2.5, 3.32);
  win(m, 0.8, 0.8, -2.2, 1.9, 3.3, viga, hash(seed * 2.9) > 0.6 ? lamp() : dark('#2E2620'), { mull: 'bars' });
  m.box(1.4, 0.2, 0.35, viga, -2.2, 2.45, 3.32);
  win(m, 0.6, 0.6, -2.4, t1 + 1.3, fu + 0.03, viga, dark('#2E2620'), { mull: 'none' });
  // The ladder to the roof, its rails sticking up above the parapet.
  const lx = 3.5;
  for (const s of [-1, 1]) beam(m, V(lx + s * 0.32, 0, 4.4), V(lx + s * 0.32, 4.9, 3.3), 0.07, viga, 6);
  for (let i = 1; i < 10; i++) {
    const f = i / 10.5;
    beam(m, V(lx - 0.32, 4.9 * f, 4.4 - 1.1 * f), V(lx + 0.32, 4.9 * f, 4.4 - 1.1 * f), 0.045, viga, 5);
  }
  // A string of red chiles by the door.
  const chile = P('#B3261E', 0.5);
  for (let i = 0; i < 7; i++) m.ball(0.11, chile, 2.6 + (i % 2) * 0.06, 2.35 - i * 0.15, 3.48, 0.8, 1.4, 0.8);
  // The beehive oven and two clay pots.
  m.cyl(1.3, 1.3, 0.25, mud2, -6.0, 0.12, 1.6, 14);
  m.ball(1.15, mud2, -6.0, 0.2, 1.6, 1, 0.85, 1);
  m.box(0.55, 0.5, 0.1, dark('#1E1814'), -6.0, 0.55, 2.72);
  const clay = P('#A9603B', 0.85);
  m.cyl(0.3, 0.42, 0.7, clay, -0.6, 0.35, 3.75, 10);
  m.cyl(0.18, 0.22, 0.15, clay, -0.6, 0.77, 3.75, 10);
  m.cyl(0.22, 0.3, 0.5, clay, 0.1, 0.25, 3.85, 10);
  return m.g;
}

function igloo(seed: number): THREE.Group {
  const m = maker();
  const R = 3.5;
  const snow = S('snow', '#F2F6FA');
  const blockA = S('snow', '#EEF3F8');
  const blockB = S('snow', pick(['#E1E9F2', '#DCE6F0', '#E6ECF4'], seed));
  m.cyl(R + 2.6, R + 2.9, 0.16, snow, 0, 0.08, 0.6, 18);
  m.add(new THREE.SphereGeometry(R - 0.25, 16, 8, 0, PI * 2, 0, PI / 2), snow, 0, 0, 0);
  // Rings of snow blocks, each row offset half a block.
  const rows = 6;
  const span = (PI / 2) * 0.9;
  for (let j = 0; j < rows; j++) {
    const phi = ((j + 0.5) / rows) * span;
    const rr = R * Math.cos(phi);
    const n = Math.max(5, Math.round((2 * PI * rr) / 1.2));
    const bw = (2 * PI * rr) / n - 0.07;
    const bh = (R * span) / rows - 0.07;
    const c = R - 0.25;
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) * 0.5) / n) * 2 * PI;
      const b = m.box(bw, bh, 0.5, (i * 7 + j * 3) % 5 === 0 ? blockB : blockA, Math.sin(a) * Math.cos(phi) * c, Math.sin(phi) * c, Math.cos(a) * Math.cos(phi) * c);
      yxz(b, -phi, a);
    }
  }
  m.ball(0.8, blockA, 0, R - 0.35, 0, 1, 0.45, 1);
  // The entrance tunnel: a half tube of snow, ringed with blocks, dark inside.
  const tr = 1.3;
  const tz = R + 0.4;
  const tun = S('snow', '#EDF2F7');
  tun.side = THREE.DoubleSide;
  m.add(uvWorld(new THREE.CylinderGeometry(tr, tr, 2.8, 12, 1, true, -PI / 2, PI), 1), tun, 0, 0, tz, -PI / 2, 0, 0);
  for (const zz of [tz - 0.6, tz + 0.3, tz + 1.15]) {
    for (let k = 0; k < 6; k++) {
      const th = ((k + 0.5) / 6) * PI;
      m.box(0.62, 0.3, 0.82, k % 2 ? blockA : blockB, Math.cos(th) * (tr + 0.1), Math.sin(th) * (tr + 0.1), zz, 0, 0, th - PI / 2);
    }
  }
  const rim = m.add(new THREE.TorusGeometry(tr + 0.05, 0.16, 6, 12, PI), blockA, 0, 0, tz + 1.4);
  rim.castShadow = false;
  const hole = m.add(new THREE.CircleGeometry(tr * 0.8, 12, 0, PI), dark('#26303C'), 0, 0.02, R + 0.05);
  hole.castShadow = false;
  // An ice window on one side, snow lumps and a few spare blocks.
  const side = hash(seed * 5.5) > 0.5 ? 1 : -1;
  const wa = side * 1.15;
  const wp = 0.5;
  const wnd = m.box(0.75, 0.55, 0.14, P('#BFE4F2', 0.15, 0.1), Math.sin(wa) * Math.cos(wp) * (R + 0.02), Math.sin(wp) * (R + 0.02), Math.cos(wa) * Math.cos(wp) * (R + 0.02));
  yxz(wnd, -wp, wa);
  for (let i = 0; i < 3; i++) m.ball(0.6 + hash(seed + i) * 0.4, snow, -side * (R + 1.6 + i * 0.6), 0, 1.5 - i * 1.4, 1.2, 0.55, 1);
  for (let i = 0; i < 3; i++) m.box(1.0, 0.5, 0.55, i === 1 ? blockB : blockA, side * (R + 1.3), 0.25 + (i === 2 ? 0.5 : 0), 1.8 + (i === 1 ? 0.6 : 0) - (i === 2 ? 0.3 : 0), 0, 0.2 * i, 0);
  return m.g;
}

function yurt(seed: number): THREE.Group {
  const m = maker();
  const R = 3.6;
  const felt = S('fabric', '#EEE7D7');
  const wood = S('wood', '#A8743E');
  const rope = P('#6B4A2E', 0.9);
  const paint = P(pick(['#D9772B', '#C2412F', '#2F6DA8', '#B8862F'], seed), 0.6);
  const accent = P(pick(['#A9322A', '#2E4F8C', '#2F6B4F'], seed, 2), 0.8);
  m.cyl(R + 0.45, R + 0.5, 0.25, S('planks', '#8C6A48'), 0, 0.125, 0, 18);
  m.cyl(R - 0.08, R - 0.08, 2.0, dark('#3A2E24'), 0, 1.25, 0, 18);
  // The felt skirt is rolled up, so the lattice wall shows at the bottom.
  const N = 22;
  const yb = 0.25;
  const yt = 0.95;
  for (let i = 0; i < N; i++) {
    for (const d of [-1, 1]) {
      const a0 = (i / N) * 2 * PI;
      const a1 = a0 + (d * 2 * PI) / N;
      beam(m, V(Math.sin(a0) * R, yb, Math.cos(a0) * R), V(Math.sin(a1) * R, yt, Math.cos(a1) * R), 0.035, wood, 4);
    }
  }
  m.cyl(R, R, 1.3, felt, 0, yt + 0.65, 0, 20);
  m.add(new THREE.TorusGeometry(R + 0.04, 0.13, 6, 28), felt, 0, yt, 0, PI / 2, 0, 0);
  for (const y of [1.3, 1.85]) m.cyl(R + 0.03, R + 0.03, 0.07, rope, 0, y, 0, 20);
  m.cyl(R + 0.04, R + 0.04, 0.2, accent, 0, 2.15, 0, 20);
  // The roof cone, its edge band, ropes running down it, the crown ring and the stove pipe.
  m.cyl(R + 0.35, 0.75, 1.5, felt, 0, 3.0, 0, 20);
  m.cyl(R + 0.42, R + 0.32, 0.14, accent, 0, 2.29, 0, 20);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * PI + PI / 8;
    beam(m, V(Math.sin(a) * 0.82, 3.78, Math.cos(a) * 0.82), V(Math.sin(a) * (R + 0.38), 2.3, Math.cos(a) * (R + 0.38)), 0.04, rope, 4);
  }
  m.cyl(0.85, 0.8, 0.22, S('painted', '#B0402F'), 0, 3.86, 0, 14);
  m.cyl(0.6, 0.6, 0.06, dark('#2A221C'), 0, 3.95, 0, 14);
  m.cyl(0.13, 0.13, 1.4, S('metal', '#3A3C40', 0.5, 0.6), 0.3, 4.3, -0.25, 8);
  m.cyl(0.2, 0.2, 0.1, S('metal', '#3A3C40', 0.5, 0.6), 0.3, 5.0, -0.25, 8);
  // The painted door: frame, panel with plain squares, step.
  m.box(1.5, 2.0, 0.25, paint, 0, 1.25, R + 0.05);
  m.box(1.05, 1.55, 0.08, accent, 0, 1.22, R + 0.2);
  for (const y of [0.75, 1.68]) m.box(0.5, 0.32, 0.06, paint, 0, y, R + 0.26);
  m.ball(0.06, P('#C9A24A', 0.35, 0.7), 0.35, 1.22, R + 0.27);
  m.box(1.6, 0.18, 0.6, wood, 0, 0.09, R + 0.75);
  return m.g;
}

function tipi(seed: number): THREE.Group {
  const m = maker();
  const R0 = 2.9;
  const H = 6.4;
  const rt = 0.3;
  const canvas = S('fabric', '#E9DCC0');
  const pole = S('wood', '#8A6A45');
  const rAt = (y: number): number => R0 - ((R0 - rt) * y) / H;
  const lean = Math.atan((R0 - rt) / H);
  m.cyl(R0, rt, H, canvas, 0, H / 2, 0, 14);
  // Plain painted bands round the foot and near the top.
  const cols = ['#A9472F', '#3F5E78', '#B8862F', '#5B6E3A'];
  const band = (y0: number, y1: number, c: string): void => {
    m.cyl(rAt(y0) + 0.03, rAt(y1) + 0.03, y1 - y0, P(c, 0.85), 0, (y0 + y1) / 2, 0, 14);
  };
  band(0.25, 0.85, pick(cols, seed));
  band(0.95, 1.08, '#2F2A26');
  band(4.3, 4.75, pick(cols, seed, 5));
  band(4.85, 4.97, '#2F2A26');
  // The poles: hidden in the canvas, crossing at the top and fanning out above it.
  const NP = 11;
  for (let i = 0; i < NP; i++) {
    const a = (i / NP) * 2 * PI + 0.2;
    const base = V(Math.sin(a) * R0, 0, Math.cos(a) * R0);
    const c = V(Math.sin(a + 2.2) * 0.12, H + 0.3, Math.cos(a + 2.2) * 0.12);
    const dir = c.clone().sub(base);
    beam(m, base.clone().addScaledVector(dir, 0.8), base.clone().addScaledVector(dir, 1.28 + hash(seed + i) * 0.08), 0.06, pole, 5);
  }
  // Smoke flaps either side of the front, standing a little off the cone.
  for (const s of [-1, 1]) {
    const a = s * 0.42;
    const r = rAt(5.5) + 0.12;
    const f = m.box(0.95, 1.9, 0.05, canvas, Math.sin(a) * r, 5.5, Math.cos(a) * r);
    yxz(f, -lean + 0.18, a);
  }
  // The door: an oval opening, its flap rolled to one side, lacing pins up the seam above it.
  const dy = 0.95;
  const hole = m.add(new THREE.CircleGeometry(0.55, 14), dark('#2A211B'), 0, dy, rAt(dy) + 0.05);
  hole.scale.set(1, 1.45, 1);
  yxz(hole, -lean, 0);
  hole.castShadow = false;
  m.cyl(0.13, 0.13, 1.5, canvas, 0.66, dy + 0.05, rAt(dy) - 0.1, 8);
  for (let y = 1.95; y < 4.2; y += 0.37) {
    const pin = m.box(0.45, 0.05, 0.05, pole, 0, y, rAt(y) + 0.05);
    yxz(pin, -lean, 0);
  }
  // Pegs round the foot.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * PI + 0.13;
    m.box(0.09, 0.35, 0.09, pole, Math.sin(a) * (R0 + 0.12), 0.12, Math.cos(a) * (R0 + 0.12));
  }
  // A small fire ring off to the side.
  const fx = 3.9;
  const fz = 2.4;
  const rock = S('rock', '#8A857C');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * PI;
    m.ball(0.2, rock, fx + Math.sin(a) * 0.6, 0.08, fz + Math.cos(a) * 0.6, 1, 0.7, 1);
  }
  for (let i = 0; i < 3; i++) m.cyl(0.08, 0.08, 0.9, S('bark', '#5E4632'), fx, 0.15, fz, 6, PI / 2, (i * PI) / 3, 0);
  return m.g;
}

function minka(seed: number): THREE.Group {
  const m = maker();
  const W = 10;
  const D = 7;
  const post = S('darkwood', '#3E2E22');
  const wall = S('plaster', '#CDB993');
  const deck = S('planks', '#8C6B4A');
  const thatch = S('thatch', pick(['#8B7651', '#7E6C4C', '#958058'], seed));
  const stone = S('granite', '#9B968C');
  const boards = S('oldwood', '#5E4632');
  const paper = P('#F4EFE3', 0.9);
  // Posts on stone footings.
  for (const x of [-5, -2.5, 0, 2.5, 5]) {
    for (const z of [-D / 2, D / 2]) {
      m.box(0.5, 0.35, 0.5, stone, x, 0.17, z);
      m.box(0.3, 3.55, 0.3, post, x, 2.12, z);
    }
  }
  // The raised floor runs x -5..2.5 (a dark crawl space under it); the right bay is the earth-floored entrance.
  m.box(7.3, 0.75, D - 0.4, dark('#2B241D'), -1.25, 0.72, 0);
  m.box(7.5, 0.22, D, deck, -1.25, 1.0, 0);
  m.box(7.3, 2.8, D - 0.2, wall, -1.25, 2.5, 0);
  m.box(2.3, 3.9, D - 0.2, wall, 3.75, 1.95, 0);
  for (const s of [-1, 1]) m.box(W + 0.4, 0.35, 0.35, post, 0, 3.95, (s * D) / 2);
  for (const s of [-1, 1]) m.box(0.35, 0.35, D + 0.4, post, s * (W / 2), 3.95, 0);
  m.box(W, 0.18, 0.12, post, 0, 3.2, D / 2 + 0.1);
  const zf = D / 2 + 0.08;
  // Shoji (paper sliding doors) across the middle and right bays of the raised part; one slid open.
  const shoji = (x: number, z: number): void => {
    const w = 1.15;
    const h = 2.0;
    m.box(w, h, 0.06, paper, x, 2.15, z);
    for (const s of [-1, 1]) m.box(0.07, h, 0.08, post, x + (s * w) / 2, 2.15, z);
    for (const s of [-1, 1]) m.box(0.05, h, 0.08, post, x + (s * w) / 6, 2.15, z);
    for (let i = 0; i < 5; i++) m.box(w, 0.05, 0.08, post, x, 1.15 + i * 0.5, z);
  };
  m.box(1.2, 2.0, 0.04, dark('#2A221C'), -0.62, 2.15, D / 2 - 0.05);
  shoji(-1.85, zf);
  shoji(-1.6, zf + 0.07);
  shoji(0.62, zf);
  shoji(1.88, zf);
  // The left bay: board wall with a small barred window.
  m.box(2.2, 2.0, 0.08, boards, -3.75, 2.15, zf);
  win(m, 0.9, 0.6, -3.75, 2.5, zf + 0.06, post, dark('#2A221C'), { mull: 'bars' });
  // The entrance: dark opening, plank sliding door half open, a stone threshold.
  m.box(1.6, 2.6, 0.05, dark('#1E1814'), 3.75, 1.3, D / 2 - 0.05);
  m.box(0.95, 2.6, 0.08, boards, 4.45, 1.3, D / 2 + 0.05);
  m.box(1.9, 0.2, 0.3, post, 3.75, 2.7, D / 2 + 0.02);
  m.box(1.8, 0.12, 0.6, stone, 3.75, 0.06, D / 2 + 0.35);
  // The engawa veranda and the shoe stone.
  m.box(7.5, 0.16, 1.3, deck, -1.25, 1.03, D / 2 + 0.8);
  for (const x of [-4.9, -2.5, 0, 2.4]) m.box(0.18, 0.7, 0.18, post, x, 0.45, D / 2 + 1.3);
  m.box(1.3, 0.4, 0.8, stone, -1.25, 0.2, D / 2 + 1.85);
  // The big thatch: a thick cut slab at the eaves and a tall hipped roof on it, a dark ridge with crossed sticks.
  m.box(W + 3.0, 0.9, D + 3.6, thatch, 0, 4.57, 0);
  hipRidge(m, W + 2.8, D + 3.4, 5.0, W * 0.5, thatch, 0, 5.02, 0);
  m.box(W * 0.5 + 0.8, 0.55, 1.0, post, 0, 10.0, 0);
  for (let i = 0; i < 6; i++) for (const t of [-1, 1]) m.box(0.12, 1.3, 0.12, post, -2.2 + i * 0.88, 10.4, 0, t * 0.55, 0, 0);
  // A water tub by the entrance.
  m.cyl(0.4, 0.34, 0.6, S('wood', '#9C7448'), 5.6, 0.3, D / 2 + 0.9, 12);
  m.cyl(0.42, 0.42, 0.06, P('#3A3836', 0.5, 0.6), 5.6, 0.45, D / 2 + 0.9, 12);
  return m.g;
}

function machiya(seed: number): THREE.Group {
  const m = maker();
  const W = 6.4;
  const D = 9;
  const dw = S('darkwood', '#3A2B20');
  const plaster = S('plaster', '#ECE4D3');
  const tile = S('clayroof', '#4C525B');
  const slat = S('wood', '#5A4030');
  const noren = S('fabric', pick(['#2C3E66', '#7A4A2A', '#2F4A3A', '#6E2E2E'], seed));
  const zf = D / 2;
  m.box(W + 0.1, 0.25, D + 0.1, S('granite', '#9B968C'), 0, 0.12, 0);
  m.box(W, 5.5, D, plaster, 0, 3.0, 0);
  for (const s of [-1, 1]) m.box(0.3, 5.5, 0.3, dw, (s * W) / 2, 3.0, zf);
  m.box(W, 3.0, 0.16, dw, 0, 1.75, zf + 0.08);
  // The wooden lattice front (koshi) over a dark backing.
  m.box(3.5, 2.3, 0.05, dark('#2A2520'), -1.25, 1.75, zf + 0.18);
  for (let x = -2.91; x < 0.5; x += 0.18) m.box(0.08, 2.3, 0.08, slat, x, 1.75, zf + 0.25);
  for (const y of [0.6, 2.9]) m.box(3.6, 0.14, 0.14, dw, -1.25, y, zf + 0.27);
  // The doorway with its noren curtain.
  m.box(1.8, 2.6, 0.05, dark('#1F1A16'), 1.85, 1.55, zf + 0.18);
  for (const x of [0.85, 2.85]) m.box(0.18, 2.8, 0.2, dw, x, 1.65, zf + 0.22);
  m.cyl(0.04, 0.04, 2.1, dw, 1.85, 2.75, zf + 0.3, 6, 0, 0, PI / 2);
  for (let i = 0; i < 3; i++) m.box(0.58, 1.05, 0.03, noren, 1.85 + (i - 1) * 0.61, 2.2, zf + 0.33);
  // The small tiled pent roof between the floors.
  board(m, V(0, 3.75, zf + 0.05), V(0, 3.25, zf + 1.1), W + 0.3, 0.22, tile);
  m.box(W + 0.1, 0.2, 0.2, dw, 0, 3.85, zf + 0.05);
  // The low upper floor with two plastered slat windows (mushiko-mado).
  for (const s of [-1, 1]) {
    m.box(1.8, 0.85, 0.06, dark('#2A2520'), s * 1.5, 4.7, zf + 0.02);
    for (let i = 0; i < 7; i++) m.box(0.12, 0.85, 0.12, plaster, s * 1.5 - 0.78 + i * 0.26, 4.7, zf + 0.06);
    m.box(1.95, 0.12, 0.16, plaster, s * 1.5, 5.18, zf + 0.06);
    m.box(1.95, 0.12, 0.16, plaster, s * 1.5, 4.22, zf + 0.06);
  }
  // The main tiled roof, ridge along the street, end tiles on the ridge.
  thickGable(m, W, D, 1.9, 5.75, tile, 0, 0.55, 0.28, plaster);
  m.box(W + 1.2, 0.3, 0.45, P('#3E434A', 0.6), 0, 7.95, 0);
  for (const s of [-1, 1]) m.box(0.35, 0.55, 0.5, P('#3E434A', 0.6), s * (W / 2 + 0.55), 8.1, 0);
  // Inuyarai: the curved bamboo guard along the foot of the lattice.
  const bam = P('#B89E62', 0.6);
  for (let i = 0; i < 13; i++) {
    const x = -2.95 + i * 0.29;
    beam(m, V(x, 0.02, zf + 0.85), V(x, 0.45, zf + 0.72), 0.035, bam, 4);
    beam(m, V(x, 0.45, zf + 0.72), V(x, 0.95, zf + 0.3), 0.035, bam, 4);
  }
  m.cyl(0.05, 0.05, 3.7, bam, -1.2, 0.45, zf + 0.72, 6, 0, 0, PI / 2);
  m.cyl(0.05, 0.05, 3.7, bam, -1.2, 0.95, zf + 0.3, 6, 0, 0, PI / 2);
  // A paper lantern by the door and a potted plant.
  m.cyl(0.22, 0.22, 0.5, lamp(), 0.55, 2.75, zf + 0.6, 10);
  for (const y of [2.47, 3.03]) m.cyl(0.18, 0.18, 0.06, dw, 0.55, y, zf + 0.6, 10);
  m.cyl(0.03, 0.03, 0.3, dw, 0.55, 3.2, zf + 0.6, 4);
  m.cyl(0.25, 0.2, 0.4, P('#6E5A48', 0.8), 2.95, 0.2, zf + 0.5, 10);
  m.ball(0.35, P('#4E7A3A', 0.85), 2.95, 0.65, zf + 0.5, 1, 0.9, 1);
  return m.g;
}

function villa(seed: number): THREE.Group {
  const m = maker();
  const W = 13;
  const D = 8;
  const H = 4.0;
  const stucco = S('stucco', pick(['#EFE3C6', '#F2E8D5', '#E9D3B0'], seed));
  const red = P(pick(['#A8432E', '#B5652F', '#8E3A2C'], seed, 1), 0.8);
  const roof = S('clayroof', '#B5533A');
  const marble = S('marble', '#ECE6DA');
  const stone = S('stone', '#B9AE98');
  const wood = S('wood', '#6E4A2C');
  m.box(W + 0.8, 0.5, D + 0.8, stone, 0, 0.25, 0);
  m.box(W, H, D, stucco, 0, 0.5 + H / 2, 0);
  m.box(W + 0.04, 1.0, D + 0.04, red, 0, 1.0, 0);
  m.box(W + 0.25, 0.3, D + 0.25, stucco, 0, 4.55, 0);
  // Low hipped roof of red clay tiles, a ridge, little end tiles along the front eave.
  hipRidge(m, W + 1.4, D + 1.4, 2.2, W * 0.45, roof, 0, 4.7, 0);
  m.box(W * 0.45 + 0.2, 0.25, 0.35, roof, 0, 6.9, 0);
  for (let x = -W / 2; x <= W / 2 + 0.01; x += 0.8) m.box(0.2, 0.22, 0.1, roof, x, 4.82, D / 2 + 0.72);
  // The portico: podium, four columns, entablature and a pediment.
  const pz = D / 2 + 1.4;
  m.box(7.8, 0.5, 2.9, stone, 0, 0.25, pz);
  m.box(4.4, 0.34, 0.4, stone, 0, 0.17, pz + 1.65);
  m.box(4.4, 0.17, 0.4, stone, 0, 0.085, pz + 2.05);
  const cz = D / 2 + 2.4;
  for (const x of [-2.85, -0.95, 0.95, 2.85]) {
    m.box(0.75, 0.22, 0.75, marble, x, 0.61, cz);
    m.cyl(0.3, 0.26, 3.6, marble, x, 2.52, cz, 14);
    m.box(0.8, 0.25, 0.8, marble, x, 4.44, cz);
  }
  m.box(7.2, 0.55, 2.9, stucco, 0, 4.845, pz);
  part(m, 0, 5.12, pz, PI / 2, (k) => thickGable(k, 2.9, 7.2, 1.5, 0, roof, 0, 0.3, 0.25, stucco));
  prism(m, 5.6, 1.05, 0.08, marble, 0, 5.3, pz + 1.58);
  // The double door and small high windows with grilles.
  door(m, 1.9, 3.0, 0, D / 2 + 0.02, wood, marble, { y: 0.5, knob: false });
  m.box(0.05, 3.0, 0.05, dark(), 0, 2.0, D / 2 + 0.16);
  for (const s of [-1, 1]) for (const y of [1.6, 2.4]) m.ball(0.07, P('#B08A3E', 0.35, 0.7), s * 0.2, y, D / 2 + 0.16);
  for (const s of [-1, 1]) {
    win(m, 0.8, 0.9, s * 4.8, 3.2, D / 2 + 0.02, wood, dark('#2A2420'), { mull: 'bars', sill: marble, shutter: wood });
    for (const z of [-2, 1.6]) win(m, 0.8, 0.9, s * (W / 2 + 0.02), 3.2, z, wood, dark('#2A2420'), { ry: (s * PI) / 2, mull: 'bars', sill: marble });
  }
  // Urns on the podium and a cypress at each front corner.
  const clay = P('#B5653A', 0.85);
  for (const s of [-1, 1]) {
    m.cyl(0.25, 0.4, 0.7, clay, s * 3.55, 0.85, pz + 1.0, 10);
    m.cyl(0.32, 0.25, 0.15, clay, s * 3.55, 1.27, pz + 1.0, 10);
    m.cyl(0.15, 0.12, 0.8, S('bark', '#5A4636'), s * (W / 2 + 1.3), 0.4, D / 2 - 0.5, 6);
    m.ball(0.9, P('#3E5A2E', 0.9), s * (W / 2 + 1.3), 3.1, D / 2 - 0.5, 1, 3.0, 1);
  }
  return m.g;
}

function longhouse(seed: number): THREE.Group {
  const m = maker();
  const L = 16;
  const D = 6.4;
  const WH = 3.0;
  const wood = S('oldwood', '#6E5842');
  const dk = S('darkwood', '#3E2E22');
  const stone = S('stone', '#8F8A80');
  const turf = hash(seed * 5.1) > 0.4;
  const roof = turf ? S('grass', '#6F8A3E') : S('thatch', '#8A7550');
  m.box(L + 0.4, 0.35, D + 0.4, stone, 0, 0.17, 0);
  m.box(L, WH, D, wood, 0, 0.35 + WH / 2, 0);
  // The long roof bellies down almost to the ground like an upturned hull.
  const Wr = D / 2 + 1.3;
  const Hr = 7.0;
  const low = 1.6;
  const p = 1.7;
  const t = 0.6;
  curvedRoof(m, L + 1.2, Wr, Hr, low, p, t, roof, 0, 0, 0);
  const ex = (L + 1.2) / 2;
  for (const s of [-1, 1]) {
    curvedEnd(m, Wr, Hr, low, p, t, D / 2, 0.35 + WH, wood, (s * L) / 2, 0, 0);
    // Carved bargeboards along the curve, and the crossed boards over the ridge.
    const x = s * (ex + 0.06);
    for (let i = 0; i < 6; i++) {
      for (const side of [-1, 1]) {
        const z0 = (side * i * Wr) / 6;
        const z1 = (side * (i + 1) * Wr) / 6;
        board(m, V(x, curve(z0, Wr, Hr, low, p) + 0.02, z0), V(x, curve(z1, Wr, Hr, low, p) + 0.02, z1), 0.12, 0.3, dk);
      }
    }
    for (const side of [-1, 1]) {
      m.box(0.16, 2.8, 0.3, dk, x, Hr + 0.3, side * 0.45, side * 0.5, 0, 0);
      m.ball(0.18, dk, x, Hr + 1.55, side * 1.18, 1, 1.3, 1.6);
    }
  }
  // Slanted posts propping the walls.
  for (const s of [-1, 1]) for (const x of [-6.5, -4, 4, 6.5]) beam(m, V(x, 0, s * (D / 2 + 1.0)), V(x, 2.9, s * (D / 2 + 0.1)), 0.13, dk, 6);
  // The entrance porch through the eave, with its own small roof.
  m.box(2.8, WH, 1.9, wood, 0, 0.35 + WH / 2, D / 2 + 0.95);
  part(m, 0, 0.35 + WH, D / 2 + 0.7, PI / 2, (k) => thickGable(k, 2.4, 2.8, 1.5, 0, roof, 0, 0.35, 0.35, wood));
  door(m, 1.3, 2.4, 0, D / 2 + 1.92, S('oak', '#5E4430'), dk, { y: 0.35, battens: dk, trim: 0.22 });
  // Shields leaning by the porch, barrels and a woodpile.
  const shield = [pick(['#B33A2A', '#2F4E6E', '#C9A03A'], seed), pick(['#E8D9B0', '#5B6E3A', '#8C3A2A'], seed, 4)];
  for (const s of [-1, 1]) {
    const sh = m.cyl(0.55, 0.55, 0.08, P(shield[s > 0 ? 0 : 1], 0.7), s * 2.0, 0.7, D / 2 + 1.25, 14, PI / 2 - 0.2, 0, 0);
    sh.castShadow = true;
    m.ball(0.14, P('#8A8A86', 0.4, 0.7), s * 2.0, 0.71, D / 2 + 1.33, 1, 1, 0.6);
  }
  barrel(m, 3.6, 0, D / 2 + 1.6);
  barrel(m, 4.4, 0, D / 2 + 1.3, 0.9);
  const fire = S('oak', '#9C7448');
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) m.cyl(0.18, 0.18, 1.1, fire, -4.6 + (i + row / 2) * 0.38, 0.18 + row * 0.32, D / 2 + 1.5, 8, PI / 2, 0, 0);
  return m.g;
}

function roundhut(seed: number): THREE.Group {
  const m = maker();
  const R = 2.6;
  const mud = S('mud', '#A9714A');
  const thatch = S('thatch', '#A58A58');
  const wood = S('oldwood', '#6E5238');
  m.cyl(R + 0.35, R + 0.45, 0.3, S('mud', '#8E5E3E'), 0, 0.15, 0, 16);
  m.cyl(R, R * 0.97, 2.3, mud, 0, 1.45, 0, 16);
  m.cyl(R + 0.02, R + 0.01, 0.55, P(pick(['#5E3524', '#3B3A36', '#7A4A2E'], seed), 0.95), 0, 0.62, 0, 16);
  m.cyl(R + 0.01, R + 0.005, 0.1, P('#E7DCC6', 0.9), 0, 1.1, 0, 16);
  // The thatch in two tiers, a thick fringe at the eave, a clay pot on the very top.
  m.cyl(R + 1.0, R + 0.9, 0.35, thatch, 0, 2.62, 0, 18);
  m.cyl(R + 0.95, 0.9, 2.0, thatch, 0, 3.8, 0, 18);
  m.cyl(1.4, 1.3, 0.25, thatch, 0, 4.7, 0, 14);
  m.cyl(1.35, 0.12, 1.5, thatch, 0, 5.4, 0, 14);
  m.cyl(0.08, 0.05, 0.9, wood, 0, 6.4, 0, 6);
  m.cyl(0.3, 0.2, 0.35, P('#A9603B', 0.85), 0, 6.15, 0, 10);
  // The doorway, its frame, and a woven door leaned beside it.
  m.box(1.0, 1.8, 0.1, dark('#2A1E16'), 0, 1.2, R - 0.02);
  for (const s of [-1, 1]) m.box(0.14, 1.95, 0.18, wood, s * 0.58, 1.27, R + 0.02);
  m.box(1.35, 0.15, 0.2, wood, 0, 2.25, R + 0.02);
  const mat = m.box(0.9, 1.6, 0.08, thatch, 1.1, 1.05, R + 0.15);
  mat.rotation.set(-0.12, 0.45, 0);
  // A clay pot, a mortar with its pestle, a log bench.
  const clay = P('#A9603B', 0.85);
  m.cyl(0.3, 0.42, 0.55, clay, -1.6, 0.28, R + 0.8, 10);
  m.cyl(0.18, 0.24, 0.16, clay, -1.6, 0.62, R + 0.8, 10);
  m.cyl(0.32, 0.28, 0.6, S('wood', '#8A6440'), 1.9, 0.3, R + 0.9, 10);
  beam(m, V(1.9, 0.5, R + 0.9), V(2.1, 1.9, R + 0.8), 0.06, S('wood', '#B08A5A'), 6);
  m.cyl(0.22, 0.22, 1.6, S('bark', '#5E4632'), -2.9, 0.22, 1.4, 8, 0, 0.4, PI / 2);
  return m.g;
}

function colonial(seed: number): THREE.Group {
  const m = maker();
  const W = 11;
  const D = 7.5;
  const F = 3.4;
  const brick = S('brick', '#9C4A35');
  const white = S('painted', '#F4F1EA');
  const roof = S('shingle', '#555A62');
  const stone = S('stone', '#A39C8E');
  const shut = P(pick(['#25352A', '#1F2630', '#5A2A24'], seed), 0.6);
  const doorMat = S('painted', pick(['#1F3A5C', '#5A1F1F', '#1E3B2C', '#2A2A2A'], seed, 2));
  const base = 0.6;
  m.box(W + 0.2, base, D + 0.2, stone, 0, base / 2, 0);
  m.box(W, F * 2, D, brick, 0, base + F, 0);
  const top = base + F * 2;
  m.box(W + 0.12, 0.2, D + 0.12, white, 0, base + F, 0);
  m.box(W + 0.4, 0.35, D + 0.4, white, 0, top + 0.1, 0);
  thickGable(m, W + 0.2, D + 0.2, 3.2, top + 0.25, roof, 0, 0.45, 0.3, brick);
  const ridge = top + 0.25 + 3.2;
  // A chimney in each gable end.
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.55);
    m.box(1.3, ridge + 1.3 - top, 2.0, brick, x, (top + ridge + 1.3) / 2, 0);
    m.box(1.5, 0.25, 2.2, brick, x, ridge + 1.35, 0);
    for (const z of [-0.45, 0.45]) m.cyl(0.18, 0.16, 0.5, P('#8E4A32', 0.8), x, ridge + 1.72, z, 8);
  }
  // Five bays of white-framed sash windows with shutters, the door in the middle.
  const zf = D / 2 + 0.02;
  const lit = Math.floor(hash(seed * 6.1) * 9);
  [-4.35, -2.25, 0, 2.25, 4.35].forEach((x, i) => {
    win(m, 0.85, 1.6, x, 5.75, zf, white, i === lit ? lamp() : pane(), { mull: 'grid', shutter: shut, sill: white });
    if (x !== 0) win(m, 0.85, 1.6, x, 2.3, zf, white, i + 5 === lit ? lamp() : pane(), { mull: 'grid', shutter: shut, sill: white });
  });
  door(m, 1.25, 2.3, 0, zf, doorMat, white, { y: base, trim: 0.12 });
  const fan = m.add(new THREE.CircleGeometry(0.62, 12, 0, PI), pane(), 0, 2.96, zf + 0.04);
  fan.castShadow = false;
  for (const s of [-1, 1]) m.box(0.28, 3.1, 0.2, white, s * 0.98, base + 1.55, zf + 0.1);
  m.box(2.6, 0.28, 0.3, white, 0, 3.72, zf + 0.12);
  prism(m, 2.9, 0.65, 0.32, white, 0, 3.86, zf + 0.12);
  for (let i = 0; i < 3; i++) m.box(2.4 + i * 0.4, base - i * 0.2, 0.4, stone, 0, (base - i * 0.2) / 2, zf + 0.3 + i * 0.4);
  // Two dormers in the front slope.
  for (const s of [-1, 1]) {
    const x = s * 2.6;
    m.box(1.4, 1.3, 1.6, S('siding', '#F1EDE5'), x, 9.9, 1.7);
    part(m, x, 10.55, 1.7, PI / 2, (k) => thickGable(k, 1.8, 1.4, 0.6, 0, roof, 0, 0.15, 0.15, white));
    win(m, 0.6, 0.72, x, 9.95, 2.53, white, pane(), { mull: 'grid' });
  }
  // Clipped shrubs by the steps.
  for (const s of [-1, 1]) m.ball(0.7, P('#3F6B34', 0.85), s * 2.0, 0.6, zf + 0.75, 1, 0.8, 1);
  return m.g;
}

function victorian(seed: number): THREE.Group {
  const m = maker();
  const paint = pick(['#9CC5B0', '#C7B2D6', '#F0D98C', '#A9C8E0', '#E8A9A0'], seed);
  const accent = pick(['#6E4A7A', '#3F6E8C', '#8C4A3A', '#4E7A5A'], seed, 3);
  const wall = S('siding', paint);
  const trim = S('painted', '#F7F3EA');
  const roof = S('shingle', '#5A4E5E');
  const scales = S('shingle', accent);
  const stone = S('stone', '#9C958A');
  const glass = pane();
  const W = 8;
  const D = 7;
  const base = 0.7;
  const H = 6.4;
  const top = base + H;
  m.box(W + 0.2, base, D + 0.2, stone, 0, base / 2, 0);
  m.box(W, H, D, wall, 0, base + H / 2, 0);
  m.box(W + 0.25, 0.3, D + 0.25, trim, 0, top - 0.1, 0);
  m.box(W + 0.06, 0.16, D + 0.06, trim, 0, base + H / 2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.22, H, 0.22, trim, (sx * W) / 2, base + H / 2, (sz * D) / 2);
  thickGable(m, W, D, 3.6, top, roof, 0, 0.5, 0.3, wall);
  // The front bay on the right with its own steep gable, fish-scale shingles and a round attic window.
  m.box(3.6, H, 1.2, wall, 2.0, base + H / 2, D / 2 + 0.6);
  for (const x of [0.2, 3.8]) m.box(0.2, H, 0.2, trim, x, base + H / 2, D / 2 + 1.2);
  part(m, 2.0, top, 2.6, PI / 2, (k) => thickGable(k, 4.2, 3.6, 3.0, 0, roof, 0, 0.35, 0.28, scales));
  m.cyl(0.42, 0.42, 0.1, trim, 2.0, top + 1.0, D / 2 + 1.32, 14, PI / 2);
  m.cyl(0.3, 0.3, 0.1, glass, 2.0, top + 1.0, D / 2 + 1.36, 14, PI / 2);
  const lit = Math.floor(hash(seed * 7.3) * 6);
  [1.2, 2.8].forEach((x, i) => {
    win(m, 0.8, 2.0, x, 2.4, D / 2 + 1.22, trim, i === lit ? lamp() : glass, { mull: 'sash', sill: trim });
    win(m, 0.8, 1.8, x, 5.5, D / 2 + 1.22, trim, i + 2 === lit ? lamp() : glass, { mull: 'sash', sill: trim });
  });
  win(m, 0.8, 1.8, -1.2, 5.5, D / 2 + 0.02, trim, glass, { mull: 'sash', sill: trim });
  for (const z of [-1.6, 1.4]) for (const y of [2.4, 5.5]) win(m, 0.8, 1.8, W / 2 + 0.02, y, z, trim, glass, { ry: PI / 2, mull: 'sash', sill: trim });
  // The round turret on the front-left corner, its pointed roof and finial.
  const tx = -3.6;
  const tz = D / 2 - 0.3;
  const rT = 1.55;
  const tH = H + 1.8;
  m.cyl(rT, rT, tH, wall, tx, base + tH / 2, tz, 12);
  for (const y of [base + H / 2, top - 0.1, base + tH - 0.1]) m.cyl(rT + 0.07, rT + 0.07, 0.18, trim, tx, y, tz, 12);
  for (const a of [-0.7, 0.25]) {
    for (const y of [2.4, 5.5]) win(m, 0.7, 1.7, tx + Math.sin(a) * (rT + 0.02), y, tz + Math.cos(a) * (rT + 0.02), trim, glass, { ry: a, mull: 'sash' });
  }
  win(m, 0.6, 0.8, tx, 7.95, tz + rT + 0.02, trim, glass, { mull: 'none' });
  m.cyl(rT + 0.45, 0.03, 4.4, roof, tx, base + tH + 2.2, tz, 12);
  m.cyl(rT + 0.47, rT + 0.47, 0.12, trim, tx, base + tH + 0.05, tz, 12);
  m.cyl(0.05, 0.03, 1.0, P('#3A3C40', 0.4, 0.7), tx, base + tH + 4.7, tz, 6);
  m.ball(0.12, P('#3A3C40', 0.4, 0.7), tx, base + tH + 4.6, tz);
  // The porch between turret and bay: floor, turned posts, railing, shed roof, brackets, steps.
  const pz = D / 2 + 1.2;
  const pf = D / 2 + 2.25;
  m.box(5.4, 0.5, 2.4, dark('#3A332E'), -2.3, 0.25, pz);
  m.box(5.4, 0.2, 2.4, S('planks', '#B5A58C'), -2.3, base - 0.1, pz);
  m.box(5.5, 0.2, 0.08, trim, -2.3, base - 0.1, D / 2 + 2.42);
  for (const x of [-4.85, -2.3, 0.25]) {
    m.cyl(0.1, 0.1, 2.9, trim, x, base + 1.45, pf, 8);
    for (const s of [-1, 1]) m.box(0.5, 0.08, 0.08, trim, x + s * 0.2, base + 2.65, pf, 0, 0, s * 0.7);
  }
  m.box(2.55, 0.1, 0.1, trim, -3.575, base + 0.95, pf);
  for (let i = 1; i < 10; i++) m.box(0.06, 0.8, 0.06, trim, -4.85 + i * 0.255, base + 0.5, pf);
  board(m, V(-2.3, base + 3.25, D / 2 + 0.05), V(-2.3, base + 2.9, D / 2 + 2.6), 5.6, 0.16, roof);
  m.box(5.6, 0.25, 0.1, trim, -2.3, base + 2.85, D / 2 + 2.62);
  m.box(1.6, 0.47, 0.35, S('planks', '#B5A58C'), -1.2, 0.235, D / 2 + 2.6);
  m.box(1.6, 0.23, 0.35, S('planks', '#B5A58C'), -1.2, 0.115, D / 2 + 2.95);
  // The door with a glass panel and a transom window.
  door(m, 1.1, 2.4, -1.2, D / 2 + 0.02, S('painted', accent), trim, { y: base });
  m.box(0.6, 0.8, 0.04, glass, -1.2, base + 1.75, D / 2 + 0.15);
  win(m, 1.1, 0.35, -1.2, base + 2.8, D / 2 + 0.02, trim, glass, { mull: 'none' });
  // Brick chimney.
  m.box(1.0, 4.7, 1.0, S('brick', '#9A5038'), 1.0, top + 2.35, -1.6);
  m.box(1.2, 0.2, 1.2, S('brick', '#9A5038'), 1.0, top + 4.75, -1.6);
  return m.g;
}

function saloon(seed: number): THREE.Group {
  const m = maker();
  const W = 9;
  const D = 10;
  const H = 4.6;
  const plank = S('planks', '#9A7650');
  const face = S('painted', pick(['#A8743F', '#8E5B3B', '#B9A07A', '#6F7F86', '#9C4F3A'], seed));
  const trim = S('wood', '#5A3E28');
  const white = S('painted', '#EFE8D8');
  const roof = S('corrugated', '#7C746A');
  const zf = D / 2;
  m.box(W + 0.2, 0.3, D + 0.2, S('oldwood', '#6E5842'), 0, 0.15, 0);
  m.box(W, H, D, plank, 0, 0.3 + H / 2, 0);
  part(m, 0, 0.3 + H, -0.3, PI / 2, (k) => thickGable(k, D - 0.6, W, 1.8, 0, roof, 0, 0.3, 0.16, plank));
  // The tall false front: cornice on brackets, a raised crest, a blank sign board.
  m.box(W + 0.6, 7.6, 0.35, face, 0, 3.8, zf + 0.18);
  m.box(W + 1.1, 0.3, 0.7, trim, 0, 7.75, zf + 0.25);
  m.box(3.8, 0.9, 0.3, face, 0, 8.35, zf + 0.18);
  m.box(4.2, 0.2, 0.5, trim, 0, 8.85, zf + 0.25);
  for (const s of [-1, 1]) m.box(0.3, 7.6, 0.15, trim, s * (W / 2 + 0.15), 3.8, zf + 0.42);
  for (let x = -4; x <= 4.01; x += 1.6) m.box(0.18, 0.45, 0.35, trim, x, 7.4, zf + 0.5);
  m.box(W - 1.2, 1.3, 0.1, trim, 0, 6.45, zf + 0.4);
  m.box(W - 1.5, 1.05, 0.08, P(pick(['#EFE3C4', '#E8D6A8', '#F2EBDD'], seed, 2), 0.8), 0, 6.45, zf + 0.46);
  // Boardwalk with posts, the balcony on top of it, rail and balusters.
  m.box(W + 1.4, 0.3, 3.1, plank, 0, 0.15, zf + 1.9);
  for (const x of [-5.0, -1.6, 1.6, 5.0]) m.box(0.24, 3.5, 0.24, trim, x, 2.05, zf + 3.0);
  m.box(W + 1.4, 0.25, 3.0, plank, 0, 3.9, zf + 1.85);
  m.box(W + 1.4, 0.3, 0.1, trim, 0, 3.75, zf + 3.36);
  for (const x of [-5.0, -1.6, 1.6, 5.0]) m.box(0.12, 1.0, 0.12, trim, x, 4.53, zf + 3.2);
  m.box(W + 1.4, 0.12, 0.12, trim, 0, 5.0, zf + 3.2);
  for (let x = -4.75; x < 4.8; x += 0.45) m.box(0.06, 0.9, 0.06, trim, x, 4.5, zf + 3.2);
  // Upper windows over the balcony, big many-paned windows below.
  const lit = hash(seed * 8.1) > 0.5;
  for (const s of [-1, 1]) {
    win(m, 1.0, 1.3, s * 2.6, 4.75, zf + 0.36, white, pane(), { mull: 'grid' });
    win(m, 1.7, 1.9, s * 3.1, 1.95, zf + 0.36, white, lit && s < 0 ? lamp() : pane(), { mull: 'grid' });
  }
  // The doorway and its swinging half doors.
  m.box(2.0, 2.9, 0.05, dark('#2B1F16'), 0, 1.75, zf + 0.37);
  for (const s of [-1, 1]) m.box(0.2, 3.1, 0.12, trim, s * 1.1, 1.85, zf + 0.42);
  m.box(2.4, 0.2, 0.12, trim, 0, 3.35, zf + 0.42);
  const bat = S('painted', pick(['#7E3B2A', '#3F5A6E', '#5A6E3A'], seed, 3));
  for (const s of [-1, 1]) {
    m.box(0.9, 1.25, 0.07, bat, s * 0.5, 1.85, zf + 0.6, 0, s * 0.3, 0);
    m.box(0.9, 0.1, 0.09, trim, s * 0.5, 2.42, zf + 0.6, 0, s * 0.3, 0);
  }
  // Lanterns under the balcony, a hitching rail, barrels on the boardwalk.
  for (const s of [-1, 1]) {
    m.box(0.25, 0.35, 0.25, lamp(), s * 1.6, 3.3, zf + 2.6);
    m.box(0.32, 0.08, 0.32, trim, s * 1.6, 3.52, zf + 2.6);
  }
  for (const x of [-4.6, -1.6]) m.box(0.22, 1.2, 0.22, trim, x, 0.6, zf + 4.3);
  m.cyl(0.08, 0.08, 3.2, trim, -3.1, 1.1, zf + 4.3, 6, 0, 0, PI / 2);
  barrel(m, 4.3, 0.3, zf + 2.2);
  barrel(m, 3.5, 0.3, zf + 2.7, 0.9);
  return m.g;
}

function chapel(seed: number): THREE.Group {
  const m = maker();
  const W = 6;
  const D = 10;
  const H = 4.2;
  const zc = -1.2;
  const white = S('siding', '#F2EEE5');
  const trim = S('painted', '#FBF9F4');
  const roof = S('shingle', pick(['#5C5F66', '#6E4A3A', '#4E5A4A'], seed));
  const stone = S('stone', '#A39C8E');
  const glass = P(pick(['#7D93A8', '#8FA3B8', '#A2B4C2'], seed, 1), 0.3, 0.1);
  m.box(W + 0.4, 0.5, D + 0.4, stone, 0, 0.25, zc);
  m.box(W, H, D, white, 0, 0.5 + H / 2, zc);
  const top = 0.5 + H;
  part(m, 0, top, zc, PI / 2, (k) => thickGable(k, D, W, 3.6, 0, roof, 0, 0.5, 0.25, white));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.2, H, 0.2, trim, (sx * W) / 2, 0.5 + H / 2, zc + (sz * D) / 2);
  m.box(W + 0.1, 0.22, D + 0.1, trim, 0, top - 0.1, zc);
  // The bell tower at the front: belfry posts, the bell, a steeple and a small plain cross.
  const T = 2.6;
  const tz = zc + D / 2 + 1.0;
  m.box(T + 0.3, 0.5, T + 0.3, stone, 0, 0.25, tz);
  m.box(T, 9.0, T, white, 0, 5.0, tz);
  m.box(T + 0.2, 0.25, T + 0.2, trim, 0, 4.7, tz);
  m.box(T + 0.3, 0.3, T + 0.3, trim, 0, 9.6, tz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.32, 2.2, 0.32, trim, sx * (T / 2 - 0.05), 10.85, tz + sz * (T / 2 - 0.05));
  for (const s of [-1, 1]) {
    m.box(T, 0.1, 0.1, trim, 0, 10.2, tz + (s * T) / 2);
    m.box(0.1, 0.1, T, trim, (s * T) / 2, 10.2, tz);
  }
  const bronze = P('#B08A3E', 0.35, 0.7);
  m.cyl(0.6, 0.28, 0.85, bronze, 0, 10.6, tz, 12);
  m.ball(0.2, bronze, 0, 11.05, tz);
  m.box(T, 0.15, 0.15, S('darkwood', '#4A3828'), 0, 11.3, tz);
  m.box(T + 0.5, 0.3, T + 0.5, trim, 0, 12.1, tz);
  m.cyl(1.95, 0.03, 6.4, roof, 0, 12.25 + 3.2, tz, 8, 0, PI / 8, 0);
  m.box(0.12, 1.1, 0.12, trim, 0, 19.1, tz);
  m.box(0.6, 0.12, 0.12, trim, 0, 19.3, tz);
  // Doors, a round window above, steps.
  door(m, 1.5, 2.6, 0, tz + T / 2 + 0.02, S('painted', pick(['#7A2E26', '#2F4A6E', '#6E5038'], seed, 2)), trim, { y: 0.5, top: 'point' });
  m.box(0.04, 2.6, 0.04, dark(), 0, 1.8, tz + T / 2 + 0.15);
  m.cyl(0.42, 0.42, 0.1, trim, 0, 6.3, tz + T / 2 + 0.03, 14, PI / 2);
  m.cyl(0.3, 0.3, 0.1, glass, 0, 6.3, tz + T / 2 + 0.07, 14, PI / 2);
  m.box(2.4, 0.34, 0.45, stone, 0, 0.17, tz + T / 2 + 0.3);
  m.box(2.8, 0.17, 0.45, stone, 0, 0.085, tz + T / 2 + 0.75);
  // Pointed windows on the front either side of the tower and down both sides.
  for (const s of [-1, 1]) {
    win(m, 0.6, 1.4, s * 2.15, 2.4, zc + D / 2 + 0.02, trim, glass, { top: 'point' });
    for (const z of [-3.4, -0.8, 1.8]) win(m, 0.75, 1.7, s * (W / 2 + 0.02), 2.4, zc + z, trim, glass, { ry: (s * PI) / 2, top: 'point' });
  }
  return m.g;
}

function keep(seed: number): THREE.Group {
  const m = maker();
  const W = 8;
  const H = 13;
  const st = S('stone', pick(['#A39C8E', '#9A9488', '#B0A898'], seed));
  const moss = S('mossy', '#8E8B78');
  const slate = S('clayroof', '#4E5660');
  const slit = dark('#1C1A18');
  // The battered foot, the tower, corbels under an overhanging parapet, merlons.
  frustum(m, W + 1.6, W + 1.6, 2.2, (W + 0.1) / (W + 1.6), moss, 0, 0, 0);
  m.box(W, H - 2.0, W, st, 0, 2.0 + (H - 2.0) / 2, 0);
  const ph = 1.2;
  for (const s of [-1, 1]) {
    m.box(W + 0.8, ph, 0.5, st, 0, H + ph / 2, s * (W / 2 + 0.15));
    m.box(0.5, ph, W + 0.8, st, s * (W / 2 + 0.15), H + ph / 2, 0);
    for (let i = 0; i < 11; i++) {
      const p = -3.5 + i * 0.7;
      m.box(0.3, 0.45, 0.4, st, p, H - 0.22, s * (W / 2 + 0.2));
      m.box(0.4, 0.45, 0.3, st, s * (W / 2 + 0.2), H - 0.22, p);
    }
    for (let i = 0; i < 7; i++) {
      const p = -3.3 + i * 1.1;
      m.box(0.6, 0.75, 0.5, st, p, H + ph + 0.37, s * (W / 2 + 0.15));
      m.box(0.5, 0.75, 0.6, st, s * (W / 2 + 0.15), H + ph + 0.37, p);
    }
  }
  m.box(W, 0.2, W, st, 0, H + 0.1, 0);
  // Round corner turrets on corbelled cones, with slate caps.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (W / 2 + 0.1);
      const cz = sz * (W / 2 + 0.1);
      m.cyl(0.4, 1.0, 1.0, st, cx, H - 0.4, cz, 10);
      m.cyl(1.0, 1.0, 2.2, st, cx, H + 1.0, cz, 10);
      m.cyl(1.25, 0.03, 2.2, slate, cx, H + 3.2, cz, 10);
    }
  }
  // Cross-shaped arrow slits on the front and sides, an arched window high up.
  const cross = (x: number, y: number, z: number, ry: number): void => {
    part(m, x, y, z, ry, (k) => {
      k.box(0.16, 1.3, 0.06, slit, 0, 0, 0);
      k.box(0.55, 0.14, 0.06, slit, 0, 0.15, 0);
    });
  };
  for (const [x, y] of [[-2.3, 6.0], [2.3, 6.0], [-2.3, 9.8], [2.3, 9.8]] as const) cross(x, y, W / 2 + 0.01, 0);
  for (const s of [-1, 1]) for (const z of [-1.8, 1.8]) cross(s * (W / 2 + 0.01), 7.5, z, (s * PI) / 2);
  win(m, 0.9, 1.3, 0, 10.0, W / 2 + 0.02, S('darkwood', '#4A3828'), slit, { top: 'arch', mull: 'none' });
  // The forebuilding with the door: arched, iron straps, a torch either side.
  m.box(3.6, 4.4, 1.8, st, 0, 2.2, W / 2 + 0.9);
  for (const x of [-1.4, 0, 1.4]) m.box(0.6, 0.6, 0.4, st, x, 4.7, W / 2 + 1.6);
  const iron = P('#2E2C2A', 0.5, 0.6);
  door(m, 1.6, 2.4, 0, W / 2 + 1.82, S('darkwood', '#5A3B22'), S('stone', '#8C857A'), { top: 'arch', battens: iron, trim: 0.25 });
  for (const s of [-1, 1]) {
    m.box(0.1, 0.4, 0.15, iron, s * 1.45, 3.0, W / 2 + 1.88);
    m.ball(0.12, glow('#FFB347'), s * 1.45, 3.3, W / 2 + 1.92, 1, 1.4, 1);
  }
  m.box(2.4, 0.3, 0.6, st, 0, 0.15, W / 2 + 2.1);
  return m.g;
}

function watchtower(seed: number): THREE.Group {
  const m = maker();
  const log = S('bark', '#6E5236');
  const wood = S('wood', '#9C7448');
  const plank = S('planks', '#8A6844');
  const roof = S(hash(seed * 2.3) > 0.5 ? 'shingle' : 'planks', '#5E4A3A');
  const B = 2.3;
  const T = 1.7;
  const PH = 7.0;
  const half = (y: number): number => B - ((B - T) * y) / PH;
  // Four log legs leaning in, on stone footings.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      beam(m, V(sx * B, 0, sz * B), V(sx * T, PH, sz * T), 0.2, log, 8);
      m.box(0.6, 0.25, 0.6, S('stone', '#8F8A80'), sx * B, 0.12, sz * B);
    }
  }
  // Girts and X braces on every face, in two tiers.
  const pt = (face: number, side: number, y: number): THREE.Vector3 => {
    const h = half(y);
    const s = face % 2 === 0 ? 1 : -1;
    return face < 2 ? V(side * h, y, s * h) : V(s * h, y, side * h);
  };
  const levels = [0.4, 3.7, PH - 0.2];
  for (let f = 0; f < 4; f++) {
    for (const y of [3.7, PH - 0.25]) beam(m, pt(f, -1, y), pt(f, 1, y), 0.11, wood, 6);
    for (let k = 0; k < 2; k++) {
      beam(m, pt(f, -1, levels[k]), pt(f, 1, levels[k + 1]), 0.08, wood, 5);
      beam(m, pt(f, 1, levels[k]), pt(f, -1, levels[k + 1]), 0.08, wood, 5);
    }
  }
  // The platform, its plank walls (a gap at the front for the ladder), corner posts and a hipped roof.
  m.box(4.6, 0.3, 4.6, plank, 0, PH + 0.15, 0);
  const wy = PH + 0.85;
  m.box(4.6, 1.1, 0.14, plank, 0, wy, -2.23);
  for (const s of [-1, 1]) {
    m.box(0.14, 1.1, 4.6, plank, s * 2.23, wy, 0);
    m.box(1.75, 1.1, 0.14, plank, s * 1.425, wy, 2.23);
    m.box(1.75, 0.1, 0.24, wood, s * 1.425, wy + 0.58, 2.23);
    m.box(0.24, 0.1, 4.6, wood, s * 2.23, wy + 0.58, 0);
  }
  m.box(4.6, 0.1, 0.24, wood, 0, wy + 0.58, -2.23);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.2, 2.6, 0.2, log, sx * 2.1, PH + 1.6, sz * 2.1);
  for (const s of [-1, 1]) {
    m.box(4.4, 0.2, 0.2, wood, 0, PH + 2.8, s * 2.1);
    m.box(0.2, 0.2, 4.4, wood, s * 2.1, PH + 2.8, 0);
  }
  hipRoof(m, 5.6, 5.6, 1.9, PH + 2.9, roof);
  m.cyl(0.08, 0.05, 0.7, wood, 0, PH + 5.1, 0, 6);
  // The alarm bell and a lantern under the roof.
  m.cyl(0.3, 0.14, 0.45, P('#B08A3E', 0.35, 0.7), 0, PH + 2.35, 0, 10);
  m.cyl(0.03, 0.03, 0.3, wood, 0, PH + 2.7, 0, 4);
  m.box(0.22, 0.32, 0.22, lamp(), 1.75, PH + 2.3, 1.75);
  m.box(0.28, 0.06, 0.28, wood, 1.75, PH + 2.5, 1.75);
  // The ladder up through the gap.
  const zb = 3.6;
  const zt = 2.25;
  const yt = PH + 1.3;
  const zAt = (y: number): number => zb - ((zb - zt) * y) / yt;
  for (const s of [-1, 1]) beam(m, V(s * 0.42, 0, zb), V(s * 0.42, yt, zt), 0.07, wood, 6);
  for (let y = 0.4; y < PH + 0.1; y += 0.42) beam(m, V(-0.42, y, zAt(y)), V(0.42, y, zAt(y)), 0.045, wood, 5);
  return m.g;
}

function mayan(seed: number): THREE.Group {
  const m = maker();
  const st = S('stone', pick(['#CDBF9F', '#C8B898', '#D4C6A6'], seed));
  const band = S('stone', '#DED3B6');
  const stair = S('stone', '#C2B393');
  const paint = P(pick(['#A9432E', '#B8633A', '#3F6E7A'], seed, 1), 0.8);
  const N = 9;
  const TH = 2.0;
  const H0 = 12;
  const IN = 1.1;
  // Nine terraces, each with a moulding round its top.
  for (let i = 0; i < N; i++) {
    const hs = H0 - i * IN;
    const y = i * TH;
    frustum(m, hs * 2, hs * 2, TH, 0.955, st, 0, y, 0);
    m.box(hs * 2 * 0.955 + 0.45, 0.32, hs * 2 * 0.955 + 0.45, band, 0, y + TH - 0.2, 0);
  }
  const top = N * TH;
  // The great stair up the front between two sloping balustrades.
  const steps = 36;
  const rise = top / steps;
  const z0 = H0 + 0.9;
  const z1 = H0 - (N - 1) * IN + 0.45;
  const run = (z0 - z1) / steps;
  for (let i = 0; i < steps; i++) m.box(4.6, rise, 2.8, stair, 0, i * rise + rise / 2, z0 - i * run - 1.4);
  for (const s of [-1, 1]) board(m, V(s * 2.75, 0, z0 + 0.1), V(s * 2.75, top, z1 + 0.1), 0.9, 1.1, band);
  // The temple on top: three doorways, a painted frieze, a sloped roof and a pierced roof comb.
  const tz = -0.2;
  m.box(5.2, 3.4, 4.0, band, 0, top + 1.7, tz);
  m.box(3.4, 2.3, 0.1, dark('#2A241E'), 0, top + 1.15, tz + 2.02);
  for (const s of [-1, 1]) m.box(0.45, 2.3, 0.3, band, s * 0.6, top + 1.15, tz + 2.1);
  m.box(5.6, 0.7, 4.4, paint, 0, top + 3.75, tz);
  frustum(m, 5.6, 4.4, 1.0, 0.75, st, 0, top + 4.1, tz);
  m.box(3.8, 2.6, 0.6, band, 0, top + 6.4, tz - 0.6);
  for (const x of [-1.2, 0, 1.2]) m.box(0.55, 0.9, 0.62, dark('#3A3128'), x, top + 6.6, tz - 0.6);
  // A few bushes taking hold at the foot and on the ledges.
  const spots: Array<[number, number, number]> = [
    [-12.8, 0.3, 11.2], [12.9, 0.3, 10.6], [-13.0, 0.3, -5.5], [12.6, 0.3, -9.0],
    [-9.6, 4.3, 9.3], [8.4, 6.3, 8.1], [-6.4, 10.3, -6.3], [7.4, 8.3, -7.2],
  ];
  const green = [P('#4E7A3A', 0.85), P('#5E8A3E', 0.85)];
  spots.forEach(([x, y, z], i) => {
    if (hash(seed * 3.7 + i) < 0.55) m.ball(0.7 + hash(i + seed) * 0.5, green[i % 2], x, y, z, 1.2, 0.75, 1.1);
  });
  return m.g;
}

function ziggurat(seed: number): THREE.Group {
  const m = maker();
  const b1 = S('brick', '#B48A60');
  const b2 = S('brick', '#BC9468');
  const b3 = S('brick', '#C49D70');
  const stair = S('brick', '#A9805A');
  const shrine = S('stucco', '#D2B486');
  const blue = S('tile', pick(['#2E5F8F', '#2F6E7E'], seed));
  // Three mud-brick terraces, each smaller and further back.
  frustum(m, 26, 20, 6, 0.94, b1, 0, 0, 0);
  frustum(m, 17, 13, 5, 0.94, b2, 0, 6, -1.5);
  frustum(m, 10.5, 8, 4, 0.94, b3, 0, 11, -2.5);
  m.box(26 * 0.94 + 0.3, 0.3, 20 * 0.94 + 0.3, b2, 0, 6.0, 0);
  m.box(17 * 0.94 + 0.3, 0.3, 13 * 0.94 + 0.3, b3, 0, 11.0, -1.5);
  // Buttresses down the sides of the first terrace and across the front of the second.
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) m.box(0.5, 6.05, 0.9, b1, s * (13 - 0.39 + 0.1), 3.0, -7.8 + i * 2.6, 0, 0, s * 0.129);
  for (const x of [-7.4, -5.2, -2.6, 2.6, 5.2, 7.4]) m.box(0.8, 5.05, 0.5, b2, x, 8.5, 4.95, -0.078, 0, 0);
  // The three stairs that meet on the first terrace: one straight out, two along the face.
  for (let i = 0; i < 12; i++) {
    const h = (i + 1) * 0.5;
    m.box(4.0, h, 0.8, stair, 0, h / 2, 19.0 - (i + 0.5) * 0.8);
    for (const s of [-1, 1]) m.box(0.917, h, 2.4, stair, s * (13 - (i + 0.5) * 0.917), h / 2, 10.6);
  }
  for (const s of [-1, 1]) {
    board(m, V(s * 2.1, 0, 19.0), V(s * 2.1, 6, 9.6), 0.4, 0.7, b1);
    board(m, V(s * 13.1, 0, 11.85), V(s * 2.0, 6, 11.85), 0.7, 0.4, b1);
  }
  // The gatehouse at the stair head, then the stairs on up to the top.
  m.box(5.4, 3.4, 2.4, b2, 0, 7.7, 8.6);
  m.box(1.8, 2.6, 0.1, dark('#2A2018'), 0, 7.3, 9.82);
  for (let i = 0; i < 5; i++) m.box(0.5, 0.5, 0.4, b2, -2.4 + i * 1.2, 9.65, 9.6);
  for (let i = 0; i < 10; i++) m.box(3.0, (i + 1) * 0.5, 0.28, stair, 0, 6 + (i + 1) * 0.25, 7.4 - (i + 0.5) * 0.28);
  for (let i = 0; i < 8; i++) m.box(2.6, (i + 1) * 0.5, 0.38, stair, 0, 11 + (i + 1) * 0.25, 4.4 - (i + 0.5) * 0.38);
  // The shrine on top with its blue glazed band and stepped merlons.
  m.box(6, 3.4, 4.2, shrine, 0, 16.7, -2.8);
  m.box(6.1, 0.5, 4.3, blue, 0, 18.65, -2.8);
  for (let i = 0; i < 7; i++) m.box(0.5, 0.6, 0.4, shrine, -2.7 + i * 0.9, 19.2, -0.85);
  m.box(1.3, 2.2, 0.08, dark('#2A2018'), 0, 16.1, -0.68);
  m.cyl(0.65, 0.65, 0.08, dark('#2A2018'), 0, 17.2, -0.68, 12, PI / 2);
  // Two date palms at the foot.
  const frond = P('#5E7F36', 0.8);
  for (const s of [-1, 1]) {
    const x = s * 15.5;
    const z = 12;
    m.cyl(0.3, 0.22, 6.5, S('bark', '#7A6450'), x, 3.25, z, 8);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 2 * PI + seed;
      const f = m.box(0.55, 0.06, 2.8, frond, x + Math.sin(a) * 1.25, 6.6, z + Math.cos(a) * 1.25);
      yxz(f, 0.38, a);
    }
    for (let k = 0; k < 3; k++) m.ball(0.18, P('#8A5A2A', 0.7), x + Math.sin(k * 2.1) * 0.35, 6.2, z + Math.cos(k * 2.1) * 0.35);
  }
  return m.g;
}

function chinahouse(seed: number): THREE.Group {
  const m = maker();
  const granite = S('granite', '#A9A59C');
  const red = P('#B3332A', 0.55);
  const wallMat = S('plaster', '#A84436');
  const wood = S('painted', '#8A3A26');
  const tile = S('clayroof', pick(['#4A5058', '#2F6A5E', '#4E4A46'], seed));
  const ridgeMat = P('#3A3E44', 0.6);
  const teal = P('#2F6E6A', 0.7);
  const blue = P('#3E5E9A', 0.7);
  const gold = P('#D9B24A', 0.35, 0.6);
  const paper = P('#EDE3CC', 0.9);
  const BH = 1.2;
  const zc = -0.8;
  // The raised stone base and its steps.
  m.box(14, BH, 9.6, granite, 0, BH / 2, 0);
  m.box(14.3, 0.2, 9.9, granite, 0, BH - 0.1, 0);
  m.box(3.8, 0.8, 0.45, granite, 0, 0.4, 5.03);
  m.box(3.8, 0.4, 0.45, granite, 0, 0.2, 5.48);
  // The hall, a row of red columns in front of it, painted beams and a row of brackets.
  const HW = 11;
  const HD = 6.4;
  const HH = 4.0;
  m.box(HW, HH, HD, wallMat, 0, BH + HH / 2, zc);
  m.box(HW, 1.1, HD, wallMat, 0, 5.75, zc);
  const colZ = zc + HD / 2 + 1.0;
  for (const x of [-5.0, -3.0, -1.0, 1.0, 3.0, 5.0]) {
    m.cyl(0.36, 0.36, 0.25, granite, x, BH + 0.12, colZ, 12);
    m.cyl(0.26, 0.24, HH, red, x, BH + HH / 2, colZ, 12);
  }
  m.box(HW + 0.6, 0.4, 0.42, red, 0, 5.4, colZ);
  m.box(HW + 0.6, 0.06, 0.47, gold, 0, 5.62, colZ);
  m.box(HW + 0.6, 0.4, 0.45, teal, 0, 5.8, colZ);
  for (let i = 0; i < 19; i++) m.box(0.32, 0.3, 0.6, i % 2 ? blue : teal, -5.4 + i * 0.6, 6.15, colZ + 0.1);
  // Lattice doors in the middle three bays, lattice windows in the end bays.
  const zw = zc + HD / 2 + 0.02;
  for (const x of [-2, 0, 2]) {
    m.box(1.7, 3.5, 0.1, wood, x, BH + 1.8, zw);
    m.box(1.4, 2.0, 0.06, paper, x, BH + 2.4, zw + 0.06);
    for (const s of [-1, 0, 1]) m.box(0.05, 2.0, 0.05, wood, x + s * 0.35, BH + 2.4, zw + 0.1);
    for (let k = 0; k < 5; k++) m.box(1.4, 0.05, 0.05, wood, x, BH + 1.6 + k * 0.4, zw + 0.1);
  }
  for (const s of [-1, 1]) {
    m.box(1.6, 1.4, 0.1, wood, s * 4, BH + 2.4, zw);
    m.box(1.35, 1.15, 0.06, paper, s * 4, BH + 2.4, zw + 0.06);
    for (let k = 1; k < 5; k++) {
      m.box(0.05, 1.15, 0.05, wood, s * 4 - 0.675 + k * 0.27, BH + 2.4, zw + 0.1);
      m.box(1.35, 0.05, 0.05, wood, s * 4, BH + 1.83 + k * 0.23, zw + 0.1);
    }
  }
  // The sweeping roof: sagging curve, gable ends, a heavy ridge with curled ends, upturned corners.
  const Wr = 5.4;
  const Hr = 3.4;
  const pr = 0.55;
  const tr = 0.42;
  const yr = 6.15;
  curvedRoof(m, 13.4, Wr, Hr, 0, pr, tr, tile, 0, yr, zc);
  for (const s of [-1, 1]) curvedEnd(m, Wr, Hr, 0, pr, tr, HD / 2, 0.15, wallMat, (s * HW) / 2, yr, zc);
  m.box(13.0, 0.5, 0.55, ridgeMat, 0, yr + Hr + 0.15, zc);
  for (const s of [-1, 1]) {
    m.box(0.45, 1.0, 0.5, ridgeMat, s * 6.35, yr + Hr + 0.6, zc, 0, 0, -s * 0.25);
    m.box(0.5, 0.3, 0.5, ridgeMat, s * 6.75, yr + Hr + 1.05, zc, 0, 0, -s * 0.9);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tip = m.box(0.45, 0.25, 1.7, tile, sx * 6.95, yr + 0.3, zc + sz * 5.65);
      yxz(tip, -0.5, Math.atan2(sx, sz));
    }
  }
  // Red lanterns under the eaves and two stone guardians by the steps.
  const redLamp = new THREE.MeshStandardMaterial({ color: '#D3352B', emissive: '#B0221A', emissiveIntensity: 0.5, roughness: 0.5 });
  for (const s of [-1, 1]) {
    const x = s * 2.0;
    m.cyl(0.02, 0.02, 0.4, gold, x, 5.0, colZ, 4);
    m.ball(0.42, redLamp, x, 4.5, colZ, 1, 1.2, 1);
    for (const y of [4.97, 4.03]) m.cyl(0.2, 0.2, 0.1, gold, x, y, colZ, 10);
    m.box(0.06, 0.5, 0.06, red, x, 3.7, colZ);
  }
  for (const s of [-1, 1]) {
    m.box(0.8, 0.6, 0.8, granite, s * 2.6, BH + 0.3, 4.2);
    m.ball(0.45, granite, s * 2.6, BH + 0.95, 4.2, 1, 1.15, 0.9);
  }
  return m.g;
}

/** Build one history home (seed varies paint, shutters, lit windows and the like). */
export function histHome(kind: HistHome, seed = 1): THREE.Group {
  switch (kind) {
    case 'logcabin': return logcabin(seed);
    case 'cottage': return cottage(seed);
    case 'tudor': return tudor(seed);
    case 'adobe': return adobe(seed);
    case 'igloo': return igloo(seed);
    case 'yurt': return yurt(seed);
    case 'tipi': return tipi(seed);
    case 'minka': return minka(seed);
    case 'machiya': return machiya(seed);
    case 'villa': return villa(seed);
    case 'longhouse': return longhouse(seed);
    case 'roundhut': return roundhut(seed);
    case 'colonial': return colonial(seed);
    case 'victorian': return victorian(seed);
    case 'saloon': return saloon(seed);
    case 'chapel': return chapel(seed);
    case 'keep': return keep(seed);
    case 'watchtower': return watchtower(seed);
    case 'mayan': return mayan(seed);
    case 'ziggurat': return ziggurat(seed);
    case 'chinahouse': return chinahouse(seed);
  }
}
