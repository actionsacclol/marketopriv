import * as THREE from 'three';
import type { HistBig } from '@shared/town';
import { maker, S, P, glow, hash, gable, prism } from './landmarks';
import { uvWorld } from './surfaces';

// History kit, the big things (2026-12-14, the user: "fucking all we can historically prop wise that can be reused
// across videos"): ships, carts, engines, flying machines and siege engines, low-poly and warm like the landmarks.
// Ships and vehicles lie along x so the camera on +z sees their long side; each stands on the ground at the group's
// origin (ships: the waterline at y=0; air craft: the bottom of the craft, the caller lifts it). A person is about
// 2.1 tall. No flags, roundels or markings of anyone. What moves carries userData.tick(t), t in seconds: ships rock,
// the water wheel turns, propellers spin, the locomotive puffs, the balloon bobs.

type M = ReturnType<typeof maker>;
type Mat = THREE.Material;
type V3 = [number, number, number];

const UP = new THREE.Vector3(0, 1, 0);
const AX = new THREE.Vector3(1, 0, 0);

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Smoothstep from a to b (either way round). */
const ss = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const pick = <T>(arr: readonly T[], seed: number, k = 0): T => arr[Math.floor(hash(seed * 13.7 + k) * arr.length) % arr.length];
const ds = <T extends THREE.Material>(mat: T): T => {
  mat.side = THREE.DoubleSide;
  return mat;
};
const dim = (c: string, k = 0.45): THREE.MeshStandardMaterial => {
  const g = glow(c);
  g.emissiveIntensity = k;
  return g;
};

/** A child maker at (x, y, z): parts that turn together, or things built round their own centre. */
function sub(m: M, x: number, y: number, z: number): M {
  const s = maker();
  s.g.position.set(x, y, z);
  m.g.add(s.g);
  return s;
}

/** A round rod from a to b (stays, ropes, struts, necks). */
function rod(m: M, a: V3, b: V3, r: number, mat: Mat, seg = 6): THREE.Mesh {
  const A = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(A);
  const mesh = m.cyl(r, r, d.length(), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, seg);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  return mesh;
}
const rope = (m: M, a: V3, b: V3, mat: Mat, r = 0.025): THREE.Mesh => rod(m, a, b, r, mat, 4);

/** A squared timber from a to b, w across and h deep. */
function beam(m: M, a: V3, b: V3, w: number, h: number, mat: Mat): THREE.Mesh {
  const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const mesh = m.box(d.length(), h, w, mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  mesh.quaternion.setFromUnitVectors(AX, d.normalize());
  return mesh;
}

/** A grid surface: fn(a, b) for a, b in 0..1. Faces point along d(b) x d(a) (flip turns them round). */
function sheet(nu: number, nv: number, fn: (a: number, b: number) => V3, flip = false): THREE.BufferGeometry {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3);
  let p = 0;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const v = fn(i / nu, j / nv);
      pos[p++] = v[0];
      pos[p++] = v[1];
      pos[p++] = v[2];
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + 1;
      const c = a + nu + 1;
      const d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return uvWorld(geo, 1);
}

/** A spoked wheel standing in the xy plane (axle along z). Returns its maker so a caller may turn it. */
function wheel(m: M, r: number, x: number, y: number, z: number, wood: Mat, iron: Mat, spokes: number, w = 0.14): M {
  const s = sub(m, x, y, z);
  s.add(new THREE.TorusGeometry(r - 0.1, 0.07, 5, 22), wood, 0, 0, 0).scale.z = w / 0.14;
  s.add(new THREE.TorusGeometry(r - 0.03, 0.04, 4, 22), iron, 0, 0, 0).scale.z = w / 0.08;
  const hub = 0.12 + r * 0.07;
  s.cyl(hub, hub, w + 0.2, wood, 0, 0, 0, 10, Math.PI / 2);
  s.cyl(hub * 0.6, hub * 0.6, w + 0.3, iron, 0, 0, 0, 8, Math.PI / 2);
  const L = r - 0.12;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    s.box(0.07, L, 0.06, wood, (Math.sin(a) * L) / 2, (Math.cos(a) * L) / 2, 0, 0, 0, -a);
  }
  return s;
}

// ---- Hulls ------------------------------------------------------------------------------------------------------
// A hull runs along x from -half (stern) to +half (bow), u = x / half in -1..1. At each u its cross-section is half
// an ellipse: hw wide at the rail, from top (the rail) down to keel. th goes round the section, 0 at the rail and
// pi/2 at the keel; rf < 1 pulls a point in (clinker steps, the inside of the hull).

interface Hull {
  half: number;
  hw: (u: number) => number;
  top: (u: number) => number;
  keel: (u: number) => number;
  /** Fullness of the section (below 1: fuller, boxier). */
  q?: number;
}

function hp(h: Hull, u: number, th: number, rf: number, side: number): V3 {
  const w = Math.max(0.02, h.hw(u));
  const t = h.top(u);
  const k = h.keel(u);
  const c = Math.pow(Math.max(0, Math.cos(th)), h.q ?? 1);
  return [u * h.half, t - (t - k) * Math.sin(th) * rf, side * w * c * rf];
}

/** One band of the hull, th0..th1, both sides. inner: faces turned in (the inside of the hull). */
function band(m: M, h: Hull, th0: number, th1: number, rf0: number, rf1: number, mat: Mat, nu = 32, nv = 3, inner = false): void {
  for (const side of [-1, 1]) {
    m.add(sheet(nu, nv, (a, b) => hp(h, -1 + 2 * a, lerp(th0, th1, b), lerp(rf0, rf1, b), side), side < 0 !== inner), mat, 0, 0, 0);
  }
}

/** Half the hull's width at height y (0 where the hull does not reach). */
function widthAt(h: Hull, u: number, y: number): number {
  const t = h.top(u);
  const k = h.keel(u);
  const s = Math.max(0, (t - y) / (t - k));
  if (s >= 1) return 0;
  return Math.max(0, h.hw(u)) * Math.pow(Math.sqrt(1 - s * s), h.q ?? 1);
}

/** A flat deck at y between u0 and u1, inside the hull. */
function deck(m: M, h: Hull, y: number, mat: Mat, u0 = -1, u1 = 1, inset = 0.92): void {
  const n = 36;
  const edge: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const u = lerp(u0, u1, i / n);
    const w = widthAt(h, u, y) * inset;
    if (w > 0.03) edge.push(new THREE.Vector2(u * h.half, w));
  }
  if (edge.length < 2) return;
  const pts = [...edge, ...edge.slice().reverse().map((p) => new THREE.Vector2(p.x, -p.y))];
  const geo = new THREE.ShapeGeometry(new THREE.Shape(pts));
  geo.rotateX(-Math.PI / 2);
  m.add(uvWorld(geo, 1), mat, 0, y, 0);
}

/** A flat end (a transom) closing the hull at u = end. */
function cap(m: M, h: Hull, end: 1 | -1, mat: Mat): void {
  const w = h.hw(end);
  const t = h.top(end);
  const k = h.keel(end);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const th = (i / 16) * Math.PI;
    const c = Math.cos(th);
    pts.push(new THREE.Vector2(Math.sign(c) * Math.pow(Math.abs(c), h.q ?? 1) * w, t - (t - k) * Math.sin(th)));
  }
  const geo = new THREE.ShapeGeometry(new THREE.Shape(pts));
  geo.rotateY(end < 0 ? -Math.PI / 2 : Math.PI / 2);
  geo.translate(end * h.half, 0, 0);
  m.add(uvWorld(geo, 1), mat, 0, 0, 0);
}

/** A square sail hung from a yard at (x, y), braced round by ry so the camera sees its face; bellied forward. */
function squareSail(m: M, x: number, y: number, ry: number, w: number, hgt: number, bulge: number, cloth: Mat[], panels: number, yard: Mat): M {
  const s = sub(m, x, y, 0);
  s.g.rotation.y = ry;
  s.cyl(0.1, 0.1, w + 0.9, yard, 0.3, 0, 0, 8, Math.PI / 2);
  for (const e of [-1, 1]) s.ball(0.12, yard, 0.3, 0, (e * (w + 0.9)) / 2);
  for (let i = 0; i < panels; i++) {
    const geo = sheet(3, 6, (a, b) => {
      const z = -w / 2 + (w * (i + a)) / panels;
      const e = 1 - ((2 * z) / w) ** 2;
      return [0.34 + bulge * e * Math.sin(Math.PI * b * 0.75), -0.08 - b * hgt + 0.25 * e * b * b, z];
    });
    s.add(geo, cloth[i % cloth.length], 0, 0, 0);
  }
  return s;
}

/** Where a square sail's lower corner hangs, in the ship's frame. */
function sailCorner(x: number, y: number, ry: number, w: number, hgt: number, e: number): THREE.Vector3 {
  return new THREE.Vector3(0.34, -0.08 - hgt, (e * w) / 2).applyAxisAngle(UP, ry).add(new THREE.Vector3(x, y, 0));
}

/** A long plain streamer at a masthead, streaming aft (-x). */
function pennant(m: M, x: number, y: number, len: number, mat: Mat): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  const sh = new THREE.Shape([new THREE.Vector2(0, 0.24), new THREE.Vector2(0, -0.24), new THREE.Vector2(-len, -0.05)]);
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat);
  mesh.castShadow = true;
  g.add(mesh);
  m.g.add(g);
  return g;
}

/** Ships ride the water: a slow roll and pitch on an inner group, so the caller's own placing stays put. */
function afloat(m: M, seed: number, more?: (t: number) => void): THREE.Group {
  const g = new THREE.Group();
  g.add(m.g);
  const p = hash(seed + 0.5) * 6;
  g.userData.tick = (t: number) => {
    m.g.rotation.x = Math.sin(t * 0.9 + p) * 0.018;
    m.g.rotation.z = Math.sin(t * 0.6 + p) * 0.012;
    m.g.position.y = Math.sin(t * 1.1 + p) * 0.06;
    more?.(t);
  };
  return g;
}

// ---- Ships ------------------------------------------------------------------------------------------------------

function longship(seed: number): THREE.Group {
  const m = maker();
  const H = 7.3;
  const h: Hull = {
    half: H,
    hw: (u) => 1.75 * Math.pow(Math.max(0, 1 - u * u), 0.6),
    top: (u) => 0.95 + 1.45 * u ** 4,
    keel: (u) => {
      const a = Math.abs(u) ** 3;
      return -0.7 * (1 - a) + a * 1.3;
    },
  };
  // Clinker: every strake starts a little inside the one above, so the planks step down the side.
  const woods = [S('oldwood', '#7E5A38'), S('oldwood', '#8C6640'), S('oldwood', '#74522F')].map(ds);
  const N = 5;
  for (let j = 0; j < N; j++) band(m, h, (j / N) * (Math.PI / 2), ((j + 1) / N) * (Math.PI / 2), 0.955, 1, woods[j % 3], 32, 2);
  band(m, h, 0, Math.PI / 2, 0.92, 0.92, ds(S('darkwood', '#4E3826')), 32, 5, true);
  band(m, h, 0, 0, 0.97, 0.92, woods[1], 32, 1, true);
  const plank = S('planks', '#9A7650');
  deck(m, h, 0.25, plank);
  for (let i = 0; i < 7; i++) {
    const x = -4.2 + i * 1.4;
    m.box(0.3, 0.1, widthAt(h, x / H, 0.62) * 1.8, plank, x, 0.62, 0);
  }

  // Stems, then the carved necks: a dragon at the bow, a curl at the stern.
  const carve = S('darkwood', '#5E4128');
  for (const s of [-1, 1]) beam(m, [s * (H - 0.9), -0.5, 0], [s * (H + 0.05), 2.45, 0], 0.26, 0.3, carve);
  const neck = (pts: Array<[number, number]>, s: number): void => {
    for (let i = 0; i < pts.length - 1; i++) {
      const r = lerp(0.2, 0.11, i / (pts.length - 1));
      const a: V3 = [s * (H + pts[i][0]), 2.45 + pts[i][1], 0];
      const b: V3 = [s * (H + pts[i + 1][0]), 2.45 + pts[i + 1][1], 0];
      rod(m, a, b, r, carve, 8);
      m.ball(r, carve, ...b);
    }
  };
  neck([[0, 0], [0.45, 0.6], [0.8, 1.3], [0.9, 2.0], [0.75, 2.6], [0.45, 2.95]], 1);
  neck([[0, 0], [0.45, 0.6], [0.8, 1.3], [0.9, 2.0], [0.7, 2.55], [0.3, 2.7], [0.05, 2.45], [0.12, 2.1], [0.35, 2.05]], -1);
  const hx = H + 0.45;
  const hy = 5.45;
  m.box(0.8, 0.44, 0.36, carve, hx + 0.3, hy + 0.05, 0);
  m.box(0.55, 0.26, 0.28, carve, hx + 0.85, hy, 0);
  m.box(0.5, 0.08, 0.24, carve, hx + 0.8, hy - 0.22, 0, 0, 0, -0.25);
  m.box(0.3, 0.04, 0.08, P('#B8362B', 0.6), hx + 1.1, hy - 0.14, 0, 0, 0, -0.15);
  for (const z of [-1, 1]) {
    m.cyl(0.09, 0.01, 0.5, carve, hx + 0.05, hy + 0.45, z * 0.12, 6, 0, 0, 0.8);
    m.ball(0.065, P('#E8C35A', 0.4, 0.3), hx + 0.55, hy + 0.14, z * 0.18);
  }
  for (let i = 0; i < 4; i++) m.cyl(0.08, 0.01, 0.32, carve, H + 0.95 - i * 0.05, 3.2 + i * 0.55, 0, 5, 0, 0, -0.9);

  // The shield row, plain colours, both sides.
  const cols = ['#B8362B', '#E2B13C', '#EFE6D2', '#3E5C86', '#2F5D3A', '#2A2A2E'].map((c) => P(c, 0.7));
  const boss = S('metal', '#6A6D72', 0.45, 0.7);
  const off = Math.floor(hash(seed) * 6);
  let i = 0;
  for (let x = -4.9; x <= 4.95; x += 0.82, i++) {
    const u = x / H;
    const y = h.top(u) - 0.3;
    const z = h.hw(u) * 0.99 + 0.06;
    for (const sd of [-1, 1]) {
      m.cyl(0.4, 0.4, 0.07, cols[(i + off + (sd < 0 ? 3 : 0)) % 6], x, y, sd * z, 14, Math.PI / 2);
      m.ball(0.1, boss, x, y, sd * (z + 0.05), 1, 1, 0.6);
    }
  }

  // Mast, a striped square sail braced round, and its ropes.
  const wood = S('wood', '#9A7046');
  m.cyl(0.17, 0.11, 9.4, wood, 0.3, 4.95, 0, 10);
  const pairs = [['#B8362B', '#F1E9D6'], ['#2F5A8A', '#F1E9D6'], ['#B8362B', '#E2B13C'], ['#3B6E4A', '#EFE3C4']];
  const cloth = pick(pairs, seed, 3).map((c) => ds(S('fabric', c, 0.95)));
  const ry = 0.85;
  const sy = 8.9;
  const sw = 6.2;
  const sh = 4.4;
  squareSail(m, 0.3, sy, ry, sw, sh, 0.7, cloth, 7, wood);
  const line = P('#3A2C20', 0.9);
  rope(m, [0.3, 9.6, 0], [H + 0.1, 2.5, 0], line);
  rope(m, [0.3, 9.6, 0], [-H - 0.1, 2.5, 0], line);
  for (const sd of [-1, 1]) {
    for (const dx of [-1.4, -0.4]) {
      const u = (0.3 + dx) / H;
      rope(m, [0.3, 8.6, 0], [0.3 + dx, h.top(u) + 0.02, sd * h.hw(u) * 0.97], line);
    }
  }
  for (const e of [-1, 1]) {
    const c = sailCorner(0.3, sy, ry, sw, sh, e);
    const u = THREE.MathUtils.clamp(c.x / H, -0.9, 0.9);
    rope(m, [c.x, c.y, c.z], [c.x, h.top(u) + 0.02, Math.sign(c.z) * h.hw(u) * 0.95], line);
  }
  // The steering oar on the starboard (+z) quarter.
  rod(m, [-5.9, 2.0, 1.15], [-6.3, -0.5, 1.3], 0.09, wood, 8);
  m.box(0.55, 1.4, 0.1, wood, -6.3, -0.3, 1.3, 0, 0, 0.16);
  rod(m, [-5.95, 1.95, 1.15], [-5.95, 1.95, 0.3], 0.05, wood, 6);
  return afloat(m, seed);
}

function galleon(seed: number): THREE.Group {
  const m = maker();
  const H = 10;
  const h: Hull = {
    half: H,
    hw: (u) => (u < 0 ? 2.9 * (1 - 0.3 * Math.abs(u) ** 3) : 2.9 * Math.sqrt(Math.max(0, 1 - u ** 2.2))),
    top: (u) => 3.0 + 0.9 * u * u + 1.4 * ss(0.5, 0.62, u) + 2.2 * ss(-0.5, -0.62, u) + 1.5 * ss(-0.78, -0.86, u),
    keel: (u) => (u < 0 ? -1.6 + 0.5 * u ** 4 : -1.6 * (1 - u ** 3) + 1.5 * u ** 3),
    q: 0.85,
  };
  const upper = ds(S('painted', pick(['#9E3B2B', '#C99A45', '#3E5E46', '#33506E'], seed), 0.6));
  const gold = ds(P('#D2A64A', 0.4, 0.5));
  const wale = ds(S('darkwood', '#33261B'));
  const mid = ds(S('planks', '#6E4C31'));
  band(m, h, 0, 0.08, 1, 1, upper, 40, 2);
  band(m, h, 0.08, 0.1, 1.012, 1.012, gold, 40, 1);
  band(m, h, 0.1, 0.2, 1, 1, upper, 40, 2);
  band(m, h, 0.2, 0.245, 1.035, 1.035, wale, 40, 1);
  band(m, h, 0.245, 0.5, 1, 1, mid, 40, 3);
  band(m, h, 0.5, 0.54, 1.035, 1.035, wale, 40, 1);
  band(m, h, 0.54, Math.PI / 2, 1, 1, ds(S('darkwood', '#4A3524')), 40, 5);
  band(m, h, 0, Math.PI / 2, 0.94, 0.94, ds(S('planks', '#8A6A48')), 40, 6, true);
  band(m, h, 0, 0, 1, 0.94, wale, 40, 1, true);
  cap(m, h, -1, mid);

  // Decks: the waist, the forecastle, the sterncastle and the poop above it, each with its bulkhead.
  const planks = S('planks', '#A07C55');
  deck(m, h, 2.4, planks);
  deck(m, h, 4.1, planks, 0.6, 1);
  deck(m, h, 5.0, planks, -1, -0.62);
  deck(m, h, 6.6, planks, -1, -0.86);
  const dark = S('darkwood', '#2E2219');
  const bulk = (x: number, y0: number, y1: number, doors: number[]): void => {
    const wd = 2 * widthAt(h, x / H, (y0 + y1) / 2) * 0.94;
    m.box(0.18, y1 - y0, wd, upper, x, (y0 + y1) / 2, 0);
    m.box(0.22, 0.12, wd + 0.1, gold, x, y1 + 0.02, 0);
    for (const z of doors) m.box(0.22, Math.min(1.5, y1 - y0 - 0.3), 0.7, dark, x, y0 + Math.min(1.5, y1 - y0 - 0.3) / 2, z);
    for (let k = 0; k < 7; k++) m.box(0.08, 0.6, 0.08, gold, x - Math.sign(x) * 0.05, y1 + 0.35, -wd / 2 + 0.3 + (k * (wd - 0.6)) / 6);
    m.box(0.12, 0.08, wd, dark, x - Math.sign(x) * 0.05, y1 + 0.68, 0);
  };
  bulk(6.0, 2.4, 4.1, [0]);
  bulk(-6.2, 2.4, 5.0, [-0.9, 0.9]);
  bulk(-8.6, 5.0, 6.6, [0]);

  // The stern: windows, a painted panel, quarter galleries both sides, a lantern.
  const lit = dim('#FFD27A', 0.35);
  m.box(0.06, 2.4, 3.2, upper, -H - 0.03, 6.3, 0);
  for (const y of [5.6, 7.0]) for (const z of [-1.0, 0, 1.0]) m.box(0.08, 0.6, 0.55, lit, -H - 0.06, y, z);
  for (const sd of [-1, 1]) {
    const z = sd * (widthAt(h, -0.9, 5.6) + 0.3);
    m.box(1.6, 1.8, 0.6, upper, -9.0, 5.6, z);
    for (const x of [-9.4, -8.6]) m.box(0.5, 0.8, 0.06, lit, x, 5.7, z + sd * 0.31);
    m.cyl(0.62, 0.05, 0.8, gold, -9.0, 6.9, z, 6);
    m.cyl(0.05, 0.62, 0.7, upper, -9.0, 4.35, z, 6);
  }
  rod(m, [-9.9, 7.5, 0], [-9.9, 8.4, 0], 0.06, dark);
  m.box(0.4, 0.5, 0.4, dim('#FFD27A', 0.8), -9.9, 8.65, 0);
  m.cyl(0.32, 0.05, 0.35, gold, -9.9, 9.07, 0, 6);

  // Gun ports with their lids up and the guns run out, a lower row and two on the sterncastle.
  const iron = S('metal', '#2E3136', 0.5, 0.8);
  const lid = P('#9E3B2B', 0.6);
  const port = (x: number, y: number): void => {
    const z0 = widthAt(h, x / H, y);
    for (const sd of [-1, 1]) {
      m.box(0.52, 0.5, 0.1, dark, x, y, sd * (z0 + 0.02));
      m.box(0.54, 0.46, 0.05, lid, x, y + 0.26 - 0.23 * Math.cos(1.2), sd * (z0 + 0.04 + 0.23 * Math.sin(1.2)), -sd * 1.2);
      m.cyl(0.11, 0.09, 0.7, iron, x, y, sd * (z0 + 0.2), 8, Math.PI / 2);
    }
  };
  for (let x = -4.2; x <= 4.9; x += 1.5) port(x, 1.25);
  port(-7.2, 4.2);
  port(-8.4, 4.2);

  // Stem, beakhead and figurehead, bowsprit, rudder, an anchor at the bow.
  const wood = S('wood', '#8A6440');
  beam(m, [9.0, -1.0, 0], [H + 0.05, 4.0, 0], 0.3, 0.35, dark);
  beam(m, [9.6, 2.5, 0], [11.6, 3.0, 0], 0.5, 0.4, upper);
  m.ball(0.3, gold, 11.75, 3.1, 0, 1.2, 1, 0.8);
  rod(m, [8.6, 3.7, 0], [13.0, 6.2, 0], 0.17, wood, 8);
  beam(m, [-H - 0.05, -1.0, 0], [-H - 0.2, 3.4, 0], 0.25, 0.7, dark);
  {
    const z = widthAt(h, 0.8, 2.6) + 0.15;
    rod(m, [8.0, 3.3, z], [8.0, 1.6, z], 0.06, iron);
    m.add(new THREE.TorusGeometry(0.35, 0.05, 5, 10, Math.PI), iron, 8.0, 1.85, z, 0, 0, Math.PI);
    rod(m, [8.0, 3.2, z - 0.4], [8.0, 3.2, z + 0.4], 0.05, wood);
  }

  // Three masts with fighting tops, five square sails braced round, plain pennants.
  const masts: Array<[number, number, number, number, number]> = [
    // x, foot, lower top, topmast top, lower radius
    [5.2, 2.4, 10.8, 17.2, 0.27],
    [0.3, 2.4, 12.4, 20.3, 0.3],
    [-5.6, 5.0, 10.6, 13.8, 0.2],
  ];
  for (const [x, y0, y1, y2, r] of masts) {
    m.cyl(r, r * 0.8, y1 - y0 + 0.3, wood, x, (y0 + y1 + 0.3) / 2, 0, 10);
    m.cyl(r * 3.2, r * 3.2, 0.2, dark, x, y1, 0, 12);
    m.cyl(r * 0.6, r * 0.38, y2 - y1, wood, x, (y1 + y2) / 2, 0, 8);
  }
  const cloth = [ds(S('fabric', '#EFE6CF', 0.95)), ds(S('fabric', '#E3D8BC', 0.95))];
  const ry = 0.7;
  const sails: Array<[number, number, number, number, number]> = [
    [0.3, 11.6, 8.4, 5.0, 0.9],
    [0.3, 18.6, 6.0, 5.2, 0.7],
    [5.2, 10.1, 7.2, 4.4, 0.85],
    [5.2, 16.2, 5.2, 4.4, 0.65],
    [-5.6, 12.8, 4.8, 4.0, 0.6],
  ];
  for (const [x, y, w, hh, b] of sails) squareSail(m, x, y, ry, w, hh, b, cloth, 4, wood);
  const pcols = ['#B8362B', '#F1E9D6', '#2F5A8A', '#E2B13C'];
  const flags = masts.map(([x, , , y2], k) => pennant(m, x, y2 - 0.15, 3 - k * 0.4, ds(P(pick(pcols, seed, k + 5), 0.8))));
  rod(m, [0.3, 20.5, 0], [0.3, 19.9, 0], 0.05, gold);

  // Rigging: stays, shrouds with a few ratlines, sheets down to the rail.
  const line = P('#2E2419', 0.9);
  rope(m, [0.3, 20.0, 0], [5.2, 11.0, 0], line);
  rope(m, [0.3, 12.4, 0], [5.2, 4.4, 0], line);
  rope(m, [5.2, 17.0, 0], [13.0, 6.2, 0], line);
  rope(m, [5.2, 10.8, 0], [11.5, 5.35, 0], line);
  rope(m, [-5.6, 13.6, 0], [0.3, 12.4, 0], line);
  for (const [x, , y1, y2, r] of masts) {
    for (const sd of [-1, 1]) {
      const ends: V3[] = [-1.6, -0.8, 0].map((dx) => {
        const u = (x + dx) / H;
        return [x + dx, h.top(u) + 0.02, sd * h.hw(u) * 0.99] as V3;
      });
      const top: V3 = [x, y1 - 0.1, sd * r * 2.6];
      for (const e of ends) rope(m, top, e, line);
      for (let k = 1; k <= 5; k++) {
        const f = k / 6;
        rope(m, lerp3(ends[0], top, f), lerp3(ends[2], top, f), line, 0.015);
      }
      rope(m, [x, y2 - 0.5, 0], [x - 0.5, y1 + 0.1, sd * r * 3], line);
    }
  }
  for (const [x, y, w, hh] of sails.slice(0, 1).concat(sails.slice(2, 3))) {
    for (const e of [-1, 1]) {
      const c = sailCorner(x, y, ry, w, hh, e);
      const u = THREE.MathUtils.clamp(c.x / H, -0.95, 0.95);
      rope(m, [c.x, c.y, c.z], [c.x, h.top(u) + 0.02, Math.sign(c.z) * h.hw(u) * 0.97], line);
    }
  }
  const ph = hash(seed + 2) * 6;
  return afloat(m, seed, (t) => {
    flags.forEach((f, k) => {
      f.rotation.y = Math.sin(t * 2.6 + k + ph) * 0.25;
      f.rotation.x = Math.sin(t * 3.7 + k * 2) * 0.2;
    });
  });
}

/** A junk's battened sail: panels between battens that fan up towards the stern, in the xy plane at z. */
function junkSail(m: M, mx: number, foot: number, H: number, W: number, z: number, mats: Mat[], batten: Mat, line: Mat, sheetTo: V3): void {
  const N = 6;
  const F: V3[] = [];
  const B: V3[] = [];
  for (let i = 0; i <= N; i++) {
    const f = i / N;
    const tan = Math.tan(0.05 + 0.45 * f ** 1.6);
    const L = W * (1 - 0.18 * f);
    const y = foot + H * f;
    F.push([mx + 0.28 * L, y - 0.28 * L * tan, z]);
    B.push([mx - 0.72 * L, y + 0.72 * L * tan, z]);
  }
  for (let i = 0; i < N; i++) {
    const geo = sheet(4, 2, (a, b) => {
      const p = lerp3(lerp3(F[i], B[i], a), lerp3(F[i + 1], B[i + 1], a), b);
      p[2] += 0.14 * Math.sin(Math.PI * a) * Math.sin(Math.PI * b);
      return p;
    });
    m.add(geo, mats[i % mats.length], 0, 0, 0);
  }
  for (let i = 0; i <= N; i++) {
    const d = new THREE.Vector3(...B[i]).sub(new THREE.Vector3(...F[i])).normalize().multiplyScalar(0.18);
    rod(m, [F[i][0] - d.x, F[i][1] - d.y, z + 0.04], [B[i][0] + d.x, B[i][1] + d.y, z + 0.04], 0.05, batten, 5);
    rope(m, B[i], sheetTo, line, 0.018);
  }
}

function junk(seed: number): THREE.Group {
  const m = maker();
  const H = 8;
  const h: Hull = {
    half: H,
    hw: (u) => 2.3 * (1 - (u < 0 ? 0.35 : 0.6) * Math.abs(u) ** 2.5),
    top: (u) => 1.7 + (u < 0 ? 2.6 * u ** 4 + 1.3 * ss(-0.55, -0.66, u) : 1.2 * u ** 3),
    keel: (u) => -0.9 + (u < 0 ? 0.5 : 1.1) * u ** 4,
    q: 0.6,
  };
  const paint = ds(S('painted', pick(['#9C2F24', '#2E5A4A', '#B0822F'], seed), 0.6));
  const black = ds(S('darkwood', '#2A211B'));
  const hullM = ds(S('oldwood', '#6E4E33'));
  band(m, h, 0, 0.28, 1, 1, paint, 36, 2);
  band(m, h, 0.28, 0.33, 1.03, 1.03, black, 36, 1);
  band(m, h, 0.33, Math.PI / 2, 1, 1, hullM, 36, 5);
  band(m, h, 0, Math.PI / 2, 0.93, 0.93, ds(S('planks', '#8A6A48')), 36, 6, true);
  band(m, h, 0, 0, 1, 0.93, black, 36, 1, true);
  cap(m, h, -1, paint);
  cap(m, h, 1, hullM);
  const planks = S('planks', '#A58358');
  deck(m, h, 1.25, planks);
  deck(m, h, 3.0, planks, -1, -0.66);
  const wd = 2 * widthAt(h, -0.66, 2.1) * 0.93;
  m.box(0.16, 1.75, wd, paint, -5.3, 2.125, 0);
  m.box(0.2, 1.1, 0.6, black, -5.3, 1.8, 0);
  // A gold disc on the high stern, a red lantern above it.
  m.cyl(0.55, 0.55, 0.06, P('#D2A64A', 0.4, 0.5), -H - 0.04, 3.6, 0, 16, 0, 0, Math.PI / 2);
  rod(m, [-7.8, 5.2, 0], [-7.8, 6.1, 0], 0.05, black);
  m.ball(0.28, dim('#E0482F', 0.7), -7.8, 6.3, 0, 1, 1.3, 1);
  m.cyl(0.2, 0.2, 0.08, black, -7.8, 6.65, 0, 10);

  // Deckhouses with tiled roofs.
  const wood = S('wood', '#A07A4E');
  const tiles = S('clayroof', '#4A4F55');
  const dh = sub(m, -2.6, 0, 0);
  dh.box(2.2, 1.3, 2.4, wood, 0, 1.9, 0);
  dh.box(0.5, 0.45, 0.05, dim('#FFD27A', 0.3), 0.3, 2.0, 1.22);
  gable(dh, 2.2, 2.4, 0.7, 2.55, tiles, 0, 0.35);
  const ph = sub(m, -7.2, 0, 0);
  ph.box(1.2, 1.2, 1.9, wood, 0, 3.6, 0);
  gable(ph, 1.2, 1.9, 0.6, 4.2, tiles, 0, 0.3);

  // Rudder, windlass.
  beam(m, [-7.6, -0.9, 0], [-8.05, 3.0, 0], 0.22, 1.2, black);
  m.cyl(0.2, 0.2, 1.6, S('darkwood', '#5E4430'), 6.3, 1.65, 0, 10, Math.PI / 2);

  // The painted eye on each side of the bow.
  const eu = 0.8625;
  const ey = 1.25;
  const slope = (h.hw(eu + 0.01) - h.hw(eu - 0.01)) / (0.02 * H);
  const phi = Math.atan2(-slope, 1);
  const eyeParts: Array<[number, Mat, number, number]> = [
    [0.55, P('#B8362B', 0.6), 0, 0.0],
    [0.45, P('#F4EFE4', 0.6), 0.012, 0.0],
    [0.22, P('#141416', 0.5), 0.024, 0.14],
  ];
  for (const sd of [-1, 1]) {
    const ry = sd > 0 ? phi : Math.PI - phi;
    const n = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const z0 = sd * (widthAt(h, eu, ey) + 0.04);
    for (const [r, mat, out, fwd] of eyeParts) {
      const e = m.add(new THREE.CircleGeometry(r, 18), mat, eu * H + n.x * out + fwd, ey, z0 + n.z * out, 0, ry, 0);
      e.scale.set(1.45, 1, 1);
      e.castShadow = false;
    }
  }

  // Masts and the battened sails.
  const mastW = S('wood', '#8A6440');
  m.cyl(0.2, 0.13, 12.6, mastW, 0.8, 7.55, 0, 10);
  m.cyl(0.16, 0.1, 9.0, mastW, 5.3, 5.75, 0, 10, 0, 0, -0.08);
  m.cyl(0.14, 0.09, 7.0, mastW, -5.9, 6.5, 0, 10);
  const cloth = pick(
    [
      ['#B35A33', '#C46E3E'],
      ['#C9A15E', '#D8B676'],
      ['#8E4A34', '#A35A40'],
    ],
    seed,
    4,
  ).map((c) => ds(S('fabric', c, 0.95)));
  const batten = S('darkwood', '#3B2A1E');
  const line = P('#2E2419', 0.9);
  junkSail(m, 0.8, 3.6, 9.6, 7.2, 0.3, cloth, batten, line, [-4.9, 1.9, 0.3]);
  junkSail(m, 5.3, 2.4, 6.6, 4.6, 0.3, cloth, batten, line, [1.4, 1.9, 0.3]);
  junkSail(m, -5.9, 5.0, 4.6, 3.2, 0.3, cloth, batten, line, [-8.0, 5.6, 0.3]);
  const flag = pennant(m, 0.8, 13.7, 3.2, ds(P(pick(['#B8362B', '#E2B13C', '#F1E9D6'], seed, 6), 0.8)));
  rope(m, [0.8, 13.6, 0], [6.0, 2.9, 0], line);
  rope(m, [0.8, 13.6, 0], [-7.6, 5.6, 0], line);
  const p0 = hash(seed + 7) * 6;
  return afloat(m, seed, (t) => {
    flag.rotation.y = Math.sin(t * 2.6 + p0) * 0.25;
    flag.rotation.x = Math.sin(t * 3.7) * 0.2;
  });
}

// ---- Wheeled things ---------------------------------------------------------------------------------------------

function wagon(seed: number): THREE.Group {
  const m = maker();
  const wood = S('wood', '#8A6440');
  const dark = S('darkwood', '#5A3F2A');
  const paint = S('painted', pick(['#4F6E8C', '#7A4A2E', '#5E7348', '#8A6440'], seed), 0.7);
  const iron = S('metal', '#3A3C40', 0.5, 0.7);
  const rear = -1.5;
  const front = 1.6;
  for (const sd of [-1, 1]) {
    wheel(m, 0.95, rear, 0.95, sd * 1.2, wood, iron, 12);
    wheel(m, 0.72, front, 0.72, sd * 1.15, wood, iron, 10);
  }
  m.cyl(0.08, 0.08, 2.6, dark, rear, 0.95, 0, 8, Math.PI / 2);
  m.cyl(0.08, 0.08, 2.5, dark, front, 0.72, 0, 8, Math.PI / 2);
  m.box(0.3, 0.3, 2.0, dark, rear, 1.15, 0);
  m.box(0.3, 0.5, 2.0, dark, front, 1.05, 0);
  m.box(3.4, 0.16, 0.2, dark, 0.05, 0.92, 0);

  // The bed: floor, painted sides with plank lines, end boards.
  m.box(4.6, 0.12, 2.0, wood, 0, 1.36, 0);
  for (const sd of [-1, 1]) {
    m.box(4.6, 0.75, 0.1, paint, 0, 1.75, sd * 1.0);
    m.box(4.7, 0.08, 0.14, wood, 0, 2.14, sd * 1.0);
    for (const y of [1.6, 1.87]) m.box(4.6, 0.03, 0.02, dark, 0, y, sd * 1.06).castShadow = false;
    for (const x of [-1.6, 0, 1.6]) m.box(0.1, 0.8, 0.05, iron, x, 1.75, sd * 1.07);
  }
  for (const s of [-1, 1]) m.box(0.1, 0.75, 2.0, paint, s * 2.3, 1.75, 0);

  // The canvas on its hoops, flaring out at the ends; ridges where it is tied to each hoop.
  const canvas = ds(S('fabric', '#EEE4CC', 0.95));
  const R = (x: number): number => 1.1 + 0.1 * (x / 2.35) ** 2;
  m.add(
    sheet(12, 14, (a, b) => {
      const x0 = lerp(-2.35, 2.35, a);
      const th = b * Math.PI;
      const flare = Math.sign(x0) * 0.45 * Math.sin(th) * (Math.abs(x0) / 2.35) ** 4;
      return [x0 + flare, 2.15 + R(x0) * 1.2 * Math.sin(th), R(x0) * Math.cos(th)];
    }),
    canvas,
    0,
    0,
    0,
  );
  const ridge = S('fabric', '#D9CDB0', 0.95);
  for (const x of [-1.6, -0.8, 0, 0.8, 1.6]) m.add(new THREE.TorusGeometry(R(x) + 0.02, 0.035, 4, 14, Math.PI), ridge, x, 2.15, 0, 0, Math.PI / 2, 0).scale.y = 1.2;
  for (const s of [-1, 1]) {
    const hole = m.add(new THREE.CircleGeometry(R(2.2), 14, 0, Math.PI), P('#3B3026', 1), s * 2.2, 2.15, 0, 0, (s * Math.PI) / 2, 0);
    hole.scale.y = 1.2;
    hole.castShadow = false;
  }

  // Tongue and hounds, a doubletree, and the ox yoke lying at the tongue's end.
  rod(m, [front, 0.75, 0], [4.7, 0.3, 0], 0.09, dark, 8);
  for (const sd of [-1, 1]) rod(m, [front - 0.6, 0.85, sd * 0.5], [front + 0.5, 0.72, 0], 0.05, dark);
  m.box(0.14, 0.12, 1.4, dark, 4.0, 0.42, 0);
  m.box(0.24, 0.2, 2.3, wood, 4.65, 0.5, 0);
  for (const sd of [-1, 1]) m.add(new THREE.TorusGeometry(0.28, 0.04, 5, 10, Math.PI), wood, 4.65, 0.45, sd * 0.65, 0, Math.PI / 2, Math.PI);

  // A water barrel on a side shelf, a bucket at the back, a toolbox.
  const oak = S('oak', '#8A5E36');
  m.box(0.9, 0.08, 0.5, wood, 0.25, 1.05, 1.35);
  m.cyl(0.3, 0.3, 0.75, oak, 0.25, 1.47, 1.35, 12);
  for (const y of [1.25, 1.7]) m.cyl(0.31, 0.31, 0.05, iron, 0.25, y, 1.35, 12);
  rod(m, [-2.35, 1.45, 0], [-2.55, 1.15, 0], 0.02, iron, 4);
  m.cyl(0.2, 0.26, 0.4, oak, -2.6, 0.95, 0, 10);
  m.box(0.9, 0.35, 0.3, dark, 0.3, 1.1, -1.25);
  return m.g;
}

function carriage(seed: number): THREE.Group {
  const m = maker();
  const paint = S('painted', pick(['#2F4A3A', '#5A2230', '#22314A', '#2A2A2E'], seed), 0.45);
  const wpaint = S('painted', pick(['#B8862F', '#8C2A22', '#2A2A2E'], seed, 1), 0.55);
  const trim = P('#C9A14A', 0.35, 0.7);
  const black = P('#1E1E22', 0.5);
  const iron = S('metal', '#3A3C40', 0.5, 0.7);
  const leather = S('leather', '#3A2A20', 0.7);
  const dark = S('darkwood', '#3B2A1E');
  const glass = P('#2E3440', 0.15, 0.3);

  for (const sd of [-1, 1]) {
    wheel(m, 1.0, -1.7, 1.0, sd * 1.05, wpaint, iron, 14, 0.12);
    wheel(m, 0.72, 1.75, 0.72, sd * 0.95, wpaint, iron, 12, 0.12);
    // Leaf springs on the axles.
    for (const [x, y] of [[-1.7, 1.22], [1.75, 0.95]] as const) {
      m.ball(0.6, iron, x, y, sd * 0.55, 1, 0.12, 0.16);
      m.ball(0.45, iron, x, y + 0.08, sd * 0.55, 1, 0.1, 0.15);
    }
  }
  m.cyl(0.07, 0.07, 2.3, iron, -1.7, 1.0, 0, 8, Math.PI / 2);
  m.cyl(0.07, 0.07, 2.1, iron, 1.75, 0.72, 0, 8, Math.PI / 2);
  m.box(3.8, 0.14, 0.18, dark, 0.05, 1.05, 0);

  // The cab: a bellied lower body, the upper box with door and windows, the roof with a trunk on it.
  m.box(2.6, 1.0, 1.7, paint, -0.3, 1.95, 0);
  m.cyl(0.5, 0.5, 1.7, paint, -0.3, 1.5, 0, 12, Math.PI / 2).scale.x = 2.6;
  m.box(2.4, 1.2, 1.6, paint, -0.3, 3.05, 0);
  m.box(2.65, 0.12, 1.8, black, -0.3, 3.7, 0);
  m.box(2.35, 0.1, 1.5, paint, -0.3, 3.8, 0);
  for (const sd of [-1, 1]) {
    const z = sd * 0.81;
    m.box(0.72, 0.62, 0.04, glass, -0.3, 3.15, z);
    m.box(0.48, 0.55, 0.04, glass, -1.15, 3.15, z);
    m.box(0.48, 0.55, 0.04, glass, 0.55, 3.15, z);
    for (const x of [-0.72, 0.12]) m.box(0.05, 2.0, 0.03, trim, x, 2.45, sd * 0.86);
    m.box(0.9, 0.05, 0.03, trim, -0.3, 2.45, sd * 0.86);
    m.box(2.62, 0.05, 0.03, trim, -0.3, 1.46, sd * 0.86);
    m.ball(0.05, trim, 0.0, 2.6, sd * 0.88);
    m.box(0.5, 0.05, 0.3, iron, -0.3, 1.15, sd * 1.0);
    rod(m, [-0.3, 1.15, sd * 0.88], [-0.3, 1.45, sd * 0.86], 0.025, iron);
    // Lamps at the front corners.
    m.box(0.22, 0.36, 0.22, black, 0.95, 3.0, sd * 0.95);
    m.box(0.05, 0.22, 0.16, dim('#FFE2A0', 0.7), 1.07, 3.0, sd * 0.95);
    m.cyl(0.17, 0.02, 0.22, black, 0.95, 3.3, sd * 0.95, 6);
    rod(m, [0.88, 2.85, sd * 0.82], [0.95, 2.85, sd * 0.95], 0.025, iron);
  }
  for (const [x, z] of [[-1.55, -0.85], [-1.55, 0.85], [0.95, -0.85], [0.95, 0.85]] as const) {
    rod(m, [x, 3.85, z], [x, 4.1, z], 0.025, trim);
  }
  for (const sd of [-1, 1]) rod(m, [-1.55, 4.1, sd * 0.85], [0.95, 4.1, sd * 0.85], 0.025, trim);
  m.box(1.2, 0.45, 0.9, leather, -0.5, 4.08, 0);
  m.box(1.24, 0.05, 0.1, iron, -0.5, 4.2, 0);

  // Driver's box at the front, a boot at the back.
  m.box(0.9, 0.9, 1.4, paint, 1.45, 2.05, 0);
  m.box(0.65, 0.15, 1.5, leather, 1.45, 2.58, 0);
  m.box(0.1, 0.45, 1.5, leather, 1.15, 2.85, 0);
  m.box(0.65, 0.06, 1.4, dark, 2.1, 2.05, 0, 0, 0, -0.6);
  for (const sd of [-1, 1]) rod(m, [1.2, 2.65, sd * 0.78], [1.75, 2.9, sd * 0.78], 0.025, iron);
  m.box(0.55, 0.8, 1.4, dark, -1.85, 2.0, 0);

  // Shafts for the horse, resting on the ground; a splinter bar across them.
  for (const sd of [-1, 1]) rod(m, [1.6, 0.98, sd * 0.55], [4.6, 0.12, sd * 0.62], 0.06, dark, 6);
  m.box(0.12, 0.12, 1.3, dark, 2.3, 0.77, 0);
  return m.g;
}

function locomotive(seed: number): THREE.Group {
  const m = maker();
  const k = sub(m, -0.6, 0, 0);
  const black = S('metal', '#24262A', 0.55, 0.6);
  const boilerM = S('painted', pick(['#2F4A3A', '#3E4A56', '#2B2D30'], seed), 0.45, 0.2);
  const red = S('painted', '#8C2A22', 0.5);
  const brass = P('#C9A14A', 0.3, 0.75);
  const iron = S('metal', '#4A4D52', 0.45, 0.75);
  const wood = S('oldwood', '#5E4A38');

  // A short piece of track: ballast, ties, rails.
  k.box(14.0, 0.12, 3.2, S('gravel', '#8E877A'), 0.6, 0.06, 0);
  for (let i = 0; i < 18; i++) k.box(0.32, 0.16, 2.7, wood, -6.1 + i * 0.78, 0.17, 0);
  for (const sd of [-1, 1]) k.box(14.0, 0.16, 0.12, iron, 0.6, 0.33, sd * 0.86);

  // Wheels: two pairs of tall drivers, a leading truck, the tender's trucks.
  const W = 0.41;
  for (const sd of [-1, 1]) {
    const z = sd * 0.86;
    for (const x of [1.6, 3.65]) {
      wheel(k, 1.0, x, W + 1.0, z, red, iron, 14, 0.16);
      k.box(0.55, 0.32, 0.08, red, x, W + 0.42, z + sd * 0.05);
      k.ball(0.07, brass, x + 0.45, W + 1.0, sd * 1.02);
    }
    for (const x of [5.1, 6.15]) wheel(k, 0.5, x, W + 0.5, z, red, iron, 8, 0.14);
    for (const x of [-4.5, -3.6, -2.4, -1.5]) wheel(k, 0.45, x, W + 0.45, z, red, iron, 8, 0.14);
    // Cylinders and rods.
    k.cyl(0.36, 0.36, 1.1, black, 5.6, 1.55, sd * 0.98, 12, 0, 0, Math.PI / 2);
    k.box(0.9, 0.35, 0.4, black, 5.6, 2.0, sd * 0.95);
    beam(k, [5.05, 1.55, sd * 1.12], [4.1, W + 1.0, sd * 1.12], 0.08, 0.14, iron);
    beam(k, [2.05, W + 1.0, sd * 1.1], [4.1, W + 1.0, sd * 1.1], 0.08, 0.12, iron);
    k.box(5.2, 0.08, 0.32, black, 3.85, 2.5, sd * 1.0);
  }
  k.box(6.8, 0.35, 1.3, black, 3.1, 1.25, 0);

  // Boiler, smokebox, headlamp, the funnel chimney, domes and bell.
  k.cyl(0.85, 0.85, 4.0, boilerM, 3.4, 3.0, 0, 16, 0, 0, Math.PI / 2);
  for (const x of [2.2, 3.4, 4.6]) k.cyl(0.87, 0.87, 0.08, brass, x, 3.0, 0, 16, 0, 0, Math.PI / 2);
  k.cyl(0.9, 0.9, 1.1, black, 5.95, 3.0, 0, 16, 0, 0, Math.PI / 2);
  k.cyl(0.78, 0.78, 0.08, black, 6.53, 3.0, 0, 16, 0, 0, Math.PI / 2);
  k.ball(0.08, brass, 6.6, 3.0, 0);
  k.box(0.12, 0.5, 0.12, black, 6.2, 3.95, 0);
  k.box(0.7, 0.75, 0.7, black, 6.2, 4.4, 0);
  k.add(new THREE.CircleGeometry(0.26, 14), glow('#FFE7A3'), 6.56, 4.4, 0, 0, Math.PI / 2, 0).castShadow = false;
  k.cyl(0.5, 0.12, 0.3, black, 6.2, 4.92, 0, 4, 0, Math.PI / 4, 0);
  const cx = 5.95;
  k.cyl(0.3, 0.3, 0.75, black, cx, 4.15, 0, 12);
  k.cyl(0.32, 0.78, 1.2, black, cx, 5.1, 0, 12);
  k.cyl(0.82, 0.82, 0.14, black, cx, 5.77, 0, 12);
  k.cyl(0.08, 0.08, 0.2, brass, cx, 3.85, 0.33, 6, Math.PI / 2);
  k.cyl(0.4, 0.34, 0.5, boilerM, 2.5, 4.0, 0, 12);
  k.ball(0.34, boilerM, 2.5, 4.25, 0, 1, 0.6, 1);
  k.cyl(0.42, 0.36, 0.6, brass, 4.3, 4.05, 0, 12);
  k.ball(0.36, brass, 4.3, 4.35, 0, 1, 0.6, 1);
  for (const sd of [-1, 1]) k.box(0.06, 0.5, 0.06, black, 3.4, 4.05, sd * 0.3);
  k.box(0.06, 0.06, 0.66, black, 3.4, 4.3, 0);
  k.cyl(0.26, 0.12, 0.36, brass, 3.4, 4.05, 0, 10);
  k.cyl(0.06, 0.06, 0.5, brass, 1.75, 4.0, 0, 6);

  // The pilot (cowcatcher) and its buffer beam.
  k.box(0.3, 0.45, 2.1, red, 6.65, 1.2, 0);
  for (let i = -4; i <= 4; i++) {
    const z = i * 0.22;
    k.box(1.05, 0.06, 0.06, iron, 7.12 - Math.abs(z) * 0.35, 0.75, z, 0, 0, -0.615);
  }
  for (const sd of [-1, 1]) beam(k, [7.55, 0.47, 0], [7.55 - 0.88 * 0.35, 0.47, sd * 0.88], 0.08, 0.08, iron);

  // The cab.
  k.box(1.9, 1.25, 2.3, red, 0.45, 2.075, 0);
  for (const [x, z] of [[-0.43, -1.08], [-0.43, 1.08], [1.33, -1.08], [1.33, 1.08]] as const) k.box(0.14, 1.4, 0.14, red, x, 3.4, z);
  k.box(0.12, 1.4, 2.3, red, 1.38, 3.4, 0);
  for (const z of [-0.6, 0.6]) k.box(0.04, 0.5, 0.5, P('#2E3440', 0.15, 0.3), 1.45, 3.55, z);
  for (const sd of [-1, 1]) k.box(1.9, 0.08, 0.06, brass, 0.45, 2.72, sd * 1.16);
  k.box(0.3, 1.0, 1.4, black, 1.2, 3.2, 0);
  k.box(2.3, 0.12, 2.7, black, 0.45, 4.18, 0);
  k.box(2.0, 0.12, 2.2, red, 0.45, 4.3, 0);

  // The tender with its load of firewood.
  k.box(5.2, 0.3, 1.4, black, -3.0, 1.3, 0);
  k.box(4.4, 1.5, 2.3, red, -3.1, 2.2, 0);
  for (const sd of [-1, 1]) k.box(4.5, 0.1, 0.08, brass, -3.1, 2.9, sd * 1.17);
  const logs = S('bark', '#5A4030');
  for (let r = 0; r < 3; r++) {
    for (let x = -5.0 + r * 0.17; x <= -1.3 - r * 0.17; x += 0.34) {
      k.cyl(0.16, 0.16, 1.9, logs, x, 3.08 + r * 0.27, (hash(x * 9 + r) - 0.5) * 0.15, 7, Math.PI / 2);
    }
  }
  k.box(0.6, 0.15, 0.2, black, -0.7, 1.35, 0);

  // Smoke puffs that rise from the chimney, drift back, swell and fade.
  const puffs: Array<[THREE.Mesh, THREE.MeshStandardMaterial]> = [];
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: '#ECE8E0', roughness: 1, transparent: true, opacity: 0, depthWrite: false });
    const b = k.ball(0.5, mat, cx, 6, 0);
    b.castShadow = false;
    b.receiveShadow = false;
    puffs.push([b, mat]);
  }
  m.g.userData.tick = (t: number) => {
    puffs.forEach(([b, mat], i) => {
      const p = (t * 0.42 + i / puffs.length) % 1;
      b.position.set(cx - p * 2.8 + Math.sin(t * 1.3 + i) * 0.1, 5.85 + p * 4.4, Math.sin(i * 2.3) * 0.5 * p);
      b.scale.setScalar(0.45 + p * 1.7);
      mat.opacity = 0.85 * (1 - p) * Math.min(1, p * 8);
    });
  };
  return m.g;
}

// ---- Flying machines (origin at the bottom of the craft) ---------------------------------------------------------

/** A two-bladed propeller turning about x, at (x, y, z). */
function propeller(m: M, x: number, y: number, z: number, len: number, wood: Mat, hubM: Mat): M {
  const p = sub(m, x, y, z);
  p.ball(len * 0.13, hubM, 0, 0, 0, 1.4, 1, 1);
  for (const a of [0, Math.PI]) {
    const b = sub(p, 0, 0, 0);
    b.g.rotation.x = a;
    b.box(0.08, len, 0.2, wood, 0, len / 2 + 0.05, 0, 0, 0.35, 0);
  }
  return p;
}

function biplane(seed: number): THREE.Group {
  const m = maker();
  const pal = pick(
    [
      ['#D8CBA8', '#7A6A4A'],
      ['#7B7F4C', '#5F6340'],
      ['#B8443A', '#8E2F28'],
      ['#C9B27A', '#4A5A6A'],
    ],
    seed,
  );
  const wing = S('fabric', pal[0], 0.85);
  const wingDark = S('fabric', new THREE.Color(pal[0]).multiplyScalar(0.82).getStyle(), 0.85);
  const body = S('painted', pal[1], 0.6);
  const metal = S('metal', '#9EA3A8', 0.35, 0.8);
  const dark = P('#1E1A16', 0.8);
  const wood = S('oak', '#9A6A3A', 0.5);
  const wire = P('#2A2A2A', 0.6, 0.4);
  const fy = 1.55;

  // Fuselage: a square front, a tapering tail, cockpit, windscreen.
  m.box(2.9, 0.92, 0.92, body, 0.85, fy, 0);
  m.cyl(0.65, 0.12, 3.6, body, -2.4, fy, 0, 4, 0, 0, Math.PI / 2).geometry.rotateY(Math.PI / 4);
  m.box(0.8, 0.04, 0.6, dark, 0.05, fy + 0.46, 0);
  m.add(new THREE.TorusGeometry(0.34, 0.06, 5, 14), S('leather', '#4A3020', 0.7), 0.05, fy + 0.47, 0, Math.PI / 2).scale.x = 1.25;
  m.box(0.04, 0.26, 0.45, P('#BFD6E0', 0.1, 0.2), 0.6, fy + 0.6, 0, 0, 0, -0.4);
  // Nose: the cowling, its face, the propeller.
  m.cyl(0.56, 0.5, 0.55, metal, 2.57, fy, 0, 14, 0, 0, -Math.PI / 2);
  m.cyl(0.42, 0.42, 0.06, P('#2A2A2E', 0.6), 2.86, fy, 0, 14, 0, 0, Math.PI / 2);
  for (const sd of [-1, 1]) rod(m, [1.9, fy - 0.3, sd * 0.47], [0.9, fy - 0.42, sd * 0.5], 0.05, P('#4A4440', 0.5, 0.5));
  const prop = propeller(m, 2.95, fy, 0, 1.2, wood, metal);

  // Wings with rounded tips, rib lines and ailerons.
  m.box(1.5, 0.12, 7.6, wing, 1.15, 3.15, 0);
  m.box(1.4, 0.11, 6.8, wing, 1.0, 1.12, 0);
  for (const sd of [-1, 1]) {
    m.cyl(0.75, 0.75, 0.12, wing, 1.15, 3.15, sd * 3.8, 14);
    m.cyl(0.7, 0.7, 0.11, wing, 1.0, 1.12, sd * 3.4, 14);
    m.box(0.42, 0.125, 2.2, wingDark, 0.55, 3.15, sd * 2.8);
  }
  for (let z = -3.6; z <= 3.61; z += 0.6) {
    if (Math.abs(z) < 0.5) continue;
    m.box(1.42, 0.02, 0.05, wingDark, 1.15, 3.215, z).castShadow = false;
    if (Math.abs(z) < 3.3) m.box(1.32, 0.02, 0.05, wingDark, 1.0, 1.18, z).castShadow = false;
  }

  // Struts and bracing wires.
  for (const sd of [-1, 1]) {
    for (const xs of [1.6, 0.55]) rod(m, [xs - 0.05, 1.18, sd * 2.9], [xs + 0.05, 3.09, sd * 2.9], 0.05, wood);
    for (const xs of [1.45, 0.6]) rod(m, [xs, fy + 0.46, sd * 0.4], [xs + 0.12, 3.09, sd * 0.55], 0.04, metal);
    rope(m, [1.55, 1.18, sd * 0.5], [1.65, 3.09, sd * 2.85], wire, 0.015);
    rope(m, [1.6, 1.18, sd * 2.85], [1.55, 3.09, sd * 0.6], wire, 0.015);
    rope(m, [0.5, 1.18, sd * 0.5], [0.6, 3.09, sd * 2.85], wire, 0.015);
    rope(m, [0.55, 1.18, sd * 2.85], [0.5, 3.09, sd * 0.6], wire, 0.015);
  }

  // Tail: stabiliser and elevator, fin and rudder.
  m.box(1.0, 0.07, 3.0, wing, -3.75, fy + 0.05, 0);
  m.box(0.35, 0.075, 2.8, wingDark, -4.35, fy + 0.05, 0);
  prism(m, 1.1, 1.0, 0.07, wing, -3.75, fy + 0.08, 0);
  m.box(0.5, 1.25, 0.07, wingDark, -4.5, fy + 0.55, 0);
  rod(m, [-3.9, fy - 0.3, 0], [-4.2, fy - 0.75, 0], 0.04, wood);

  // Undercarriage.
  const tyre = P('#232325', 0.85);
  for (const sd of [-1, 1]) {
    m.add(new THREE.TorusGeometry(0.29, 0.09, 6, 16), tyre, 1.45, 0.38, sd * 0.75);
    m.cyl(0.3, 0.3, 0.12, wing, 1.45, 0.38, sd * 0.75, 14, Math.PI / 2);
    rod(m, [1.45, 0.38, sd * 0.68], [2.0, fy - 0.45, sd * 0.4], 0.04, metal);
    rod(m, [1.45, 0.38, sd * 0.68], [0.9, fy - 0.45, sd * 0.4], 0.04, metal);
  }
  m.cyl(0.05, 0.05, 1.6, metal, 1.45, 0.38, 0, 6, Math.PI / 2);
  m.g.userData.tick = (t: number) => {
    prop.g.rotation.x = t * 28;
  };
  return m.g;
}

function zeppelin(seed: number): THREE.Group {
  const m = maker();
  const skin = P(pick(['#C9C7BE', '#BFC4C8', '#D2C9B2'], seed), 0.55, 0.15);
  const ring = P('#A9A79F', 0.6, 0.2);
  const finM = P('#B4B2AA', 0.6, 0.15);
  const L = 40;
  const R = 4.2;
  const cy = 6.6;
  const prof = (s: number): number =>
    s > 0.78 ? Math.sqrt(Math.max(0, 1 - ((s - 0.78) / 0.22) ** 2)) : s < 0.4 ? 1 - ((0.4 - s) / 0.4) ** 1.8 : 1;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 26; i++) {
    const s = i / 26;
    pts.push(new THREE.Vector2(Math.max(0.001, R * prof(s)), (s - 0.5) * L));
  }
  m.add(new THREE.LatheGeometry(pts, 16), skin, 0, cy, 0, 0, 0, -Math.PI / 2);
  for (const x of [-12, -6, 0, 6, 12]) m.add(new THREE.TorusGeometry(R * prof(x / L + 0.5) + 0.02, 0.07, 4, 24), ring, x, cy, 0, 0, Math.PI / 2, 0);
  m.ball(0.3, P('#6A6A6A', 0.5, 0.5), L / 2, cy, 0);

  // Four tail fins, a darker rudder or elevator on each.
  const fin = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-11.5, 0), new THREE.Vector2(-19.6, 0), new THREE.Vector2(-19.6, 4.5), new THREE.Vector2(-16.8, 4.5)]), { depth: 0.18, bevelEnabled: false });
  fin.translate(0, 0, -0.09);
  const flap = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-19.6, 1.2), new THREE.Vector2(-20.6, 1.2), new THREE.Vector2(-20.6, 4.5), new THREE.Vector2(-19.6, 4.5)]), { depth: 0.14, bevelEnabled: false });
  flap.translate(0, 0, -0.07);
  for (let k = 0; k < 4; k++) {
    m.add(fin, finM, 0, cy, 0, (k * Math.PI) / 2, 0, 0);
    m.add(flap, P('#8E8C85', 0.6, 0.15), 0, cy, 0, (k * Math.PI) / 2, 0, 0);
  }

  // The control car underneath, on struts.
  const car = P('#6E6A60', 0.55, 0.25);
  const glass = dim('#FFE2A0', 0.25);
  m.box(4.6, 1.3, 1.5, car, 8.0, 0.65, 0);
  m.ball(0.75, car, 10.3, 0.65, 0, 0.9, 0.87, 1);
  m.ball(0.75, car, 5.7, 0.65, 0, 0.7, 0.87, 1);
  for (const sd of [-1, 1]) for (let i = 0; i < 7; i++) m.box(0.42, 0.36, 0.04, glass, 6.3 + i * 0.6, 0.85, sd * 0.76);
  const strut = P('#55534D', 0.5, 0.5);
  for (const sd of [-1, 1]) {
    rope(m, [6.2, 1.25, sd * 0.6], [5.6, 2.5, sd * 0.9], strut, 0.04);
    rope(m, [9.8, 1.25, sd * 0.5], [10.3, 2.5, sd * 0.9], strut, 0.04);
    rope(m, [8.0, 1.3, sd * 0.6], [8.0, 2.45, sd * 1.2], strut, 0.04);
  }

  // Engine cars: two on the sides, one at the rear, each with a pusher propeller.
  const props: M[] = [];
  const blade = S('wood', '#7A5634', 0.5);
  const engine = (x: number, y: number, z: number): void => {
    m.ball(0.6, car, x, y, z, 2.2, 1, 1);
    const ey = cy - Math.sqrt(Math.max(0, R * R - z * z * 0.85));
    for (const dx of [-0.6, 0.6]) rope(m, [x + dx, y + 0.45, z * 0.95], [x + dx, ey + 0.1, z * 0.9], strut, 0.04);
    props.push(propeller(m, x - 1.45, y, z, 0.8, blade, strut));
  };
  engine(-4, 2.0, 3.2);
  engine(-4, 2.0, -3.2);
  engine(-9, 1.8, 0);
  m.g.userData.tick = (t: number) => {
    props.forEach((p, i) => {
      p.g.rotation.x = t * 22 + i;
    });
  };
  return m.g;
}

function airballoon(seed: number): THREE.Group {
  const m = maker();
  const pal = pick(
    [
      ['#C8372D', '#F2E9D8'],
      ['#E2A43A', '#2F5A8A'],
      ['#3E7A5A', '#F2D27A'],
      ['#7A3E8C', '#F2B23A'],
      ['#D9622B', '#2B8A8A'],
    ],
    seed,
  ).map((c) => ds(P(c, 0.75)));

  // The wicker basket: four walls, a floor, a padded leather rim.
  const wicker = S('thatch', '#B8874E');
  const leather = S('leather', '#5A3A22', 0.7);
  m.box(1.4, 0.08, 1.4, wicker, 0, 0.04, 0);
  for (const sd of [-1, 1]) {
    m.box(1.4, 1.05, 0.1, wicker, 0, 0.525, sd * 0.65);
    m.box(0.1, 1.05, 1.2, wicker, sd * 0.65, 0.525, 0);
    m.box(1.5, 0.14, 0.14, leather, 0, 1.08, sd * 0.7);
    m.box(0.14, 0.14, 1.5, leather, sd * 0.7, 1.08, 0);
  }

  // Burner frame, burner and its flame.
  const metal = S('metal', '#8A8E94', 0.35, 0.8);
  const line = P('#4A3A28', 0.9);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(m, [sx * 0.62, 1.1, sz * 0.62], [sx * 0.35, 2.3, sz * 0.35], 0.03, metal);
  m.cyl(0.32, 0.28, 0.35, metal, 0, 2.45, 0, 10);
  const flame = m.cyl(0.18, 0.02, 0.6, glow('#FFB347'), 0, 2.95, 0, 8);
  flame.castShadow = false;

  // Ropes up to the mouth of the envelope.
  m.add(new THREE.TorusGeometry(0.85, 0.05, 4, 16), metal, 0, 3.3, 0, Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      rope(m, [sx * 0.68, 1.1, sz * 0.68], [sx * 0.6, 3.3, sz * 0.6], line, 0.02);
      rope(m, [sx * 0.68, 1.1, sz * 0.68], [sx * 0.85, 3.3, 0], line, 0.02);
    }
  }

  // The envelope in coloured gores: a cone up from the mouth, then a round top.
  const yc = 7.0;
  const Rb = 3.4;
  const prof: THREE.Vector2[] = [];
  const phi0 = (-37 * Math.PI) / 180;
  const r0 = Rb * Math.cos(phi0);
  const y0 = yc + Rb * Math.sin(phi0);
  for (let i = 0; i < 5; i++) {
    const t = i / 5;
    prof.push(new THREE.Vector2(lerp(0.85, r0, t ** 0.85), lerp(3.3, y0, t)));
  }
  for (let i = 0; i <= 12; i++) {
    const phi = phi0 + ((Math.PI / 2 - phi0) * i) / 12;
    prof.push(new THREE.Vector2(Math.max(0.001, Rb * Math.cos(phi)), yc + Rb * Math.sin(phi)));
  }
  const G = 12;
  for (let i = 0; i < G; i++) m.add(new THREE.LatheGeometry(prof, 2, (i / G) * Math.PI * 2, (Math.PI * 2) / G), pal[i % pal.length], 0, 0, 0);
  m.add(new THREE.TorusGeometry(r0 + 0.02, 0.06, 4, 24), leather, 0, y0, 0, Math.PI / 2);

  const g = new THREE.Group();
  g.add(m.g);
  const p = hash(seed + 1) * 6;
  g.userData.tick = (t: number) => {
    m.g.position.y = Math.sin(t * 0.8 + p) * 0.3;
    m.g.rotation.y = Math.sin(t * 0.25 + p) * 0.15;
    m.g.rotation.z = Math.sin(t * 0.6 + p) * 0.02;
    flame.scale.set(1, 0.75 + 0.45 * Math.abs(Math.sin(t * 13 + p)), 1);
  };
  return g;
}

// ---- Siege engines ----------------------------------------------------------------------------------------------

function catapult(): THREE.Group {
  const m = maker();
  const oak = S('oak', '#8A6440');
  const dark = S('darkwood', '#5E4430');
  const iron = S('metal', '#3A3C40', 0.5, 0.7);
  const ropeM = S('fabric', '#A88B5E', 0.95);
  const stoneM = S('rock', '#8E887E');
  for (const x of [-1.6, 1.6]) {
    for (const sd of [-1, 1]) wheel(m, 0.55, x, 0.55, sd * 1.12, oak, iron, 8, 0.16);
    m.cyl(0.08, 0.08, 2.5, dark, x, 0.55, 0, 8, Math.PI / 2);
  }
  for (const sd of [-1, 1]) m.box(5.0, 0.36, 0.34, oak, 0, 0.95, sd * 0.85);
  for (const x of [-2.3, -0.9, 2.3]) m.box(0.32, 0.3, 1.9, dark, x, 0.95, 0);

  // The torsion skein of twisted rope between two uprights, iron collars and levers on its ends.
  for (const sd of [-1, 1]) {
    m.box(0.4, 0.9, 0.34, oak, 0.6, 1.4, sd * 0.85);
    m.cyl(0.42, 0.42, 0.12, iron, 0.6, 1.45, sd * 1.06, 12, Math.PI / 2);
    m.box(0.08, 0.7, 0.06, iron, 0.6, 1.45, sd * 1.14, 0, 0, 0.5);
  }
  m.cyl(0.26, 0.26, 1.5, ropeM, 0.6, 1.45, 0, 12, Math.PI / 2);

  // The arm, wound back, a stone in its cup.
  beam(m, [0.75, 1.43, 0], [-1.95, 1.78, 0], 0.24, 0.26, oak);
  for (const t of [0.3, 0.65]) {
    const x = lerp(0.75, -1.95, t);
    const y = lerp(1.43, 1.78, t);
    m.box(0.08, 0.3, 0.28, iron, x, y, 0, 0, 0, -0.13);
  }
  m.add(new THREE.SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ds(S('darkwood', '#4E3826')), -2.05, 2.1, 0);
  m.ball(0.32, stoneM, -2.05, 2.08, 0);

  // The stop frame at the front, padded where the arm strikes.
  for (const sd of [-1, 1]) {
    m.box(0.3, 2.3, 0.3, oak, 1.6, 2.0, sd * 0.85);
    beam(m, [2.4, 1.1, sd * 0.85], [1.65, 2.6, sd * 0.85], 0.2, 0.2, oak);
  }
  m.box(0.34, 0.34, 2.0, dark, 1.6, 3.0, 0);
  m.cyl(0.24, 0.24, 1.2, S('fabric', '#B8A07A', 0.95), 1.4, 2.9, 0, 10, Math.PI / 2);

  // The winch at the back, its rope to the arm, a few stones ready.
  for (const sd of [-1, 1]) m.box(0.3, 0.5, 0.25, oak, -2.25, 1.36, sd * 0.85);
  m.cyl(0.2, 0.2, 1.5, oak, -2.25, 1.45, 0, 10, Math.PI / 2);
  for (const sd of [-1, 1]) {
    m.box(0.08, 0.9, 0.08, dark, -2.25, 1.45, sd * 0.98);
    m.box(0.9, 0.08, 0.08, dark, -2.25, 1.45, sd * 0.98);
  }
  rope(m, [-2.25, 1.62, 0], [-1.85, 1.8, 0], ropeM, 0.04);
  for (const [x, y, z, r] of [[-2.9, 0.3, 0.9, 0.3], [-3.3, 0.28, 0.5, 0.28], [-3.05, 0.27, 1.35, 0.27], [-3.1, 0.68, 0.9, 0.26]] as const) m.ball(r, stoneM, x, y, z);
  return m.g;
}

function trebuchet(): THREE.Group {
  const m = maker();
  const oak = S('oak', '#8A6440');
  const dark = S('darkwood', '#5E4430');
  const iron = S('metal', '#3A3C40', 0.5, 0.7);
  const ropeM = S('fabric', '#A88B5E', 0.95);
  const stoneM = S('rock', '#8E887E');
  const PY = 9.0;

  // Ground frame and the sling trough.
  for (const sd of [-1, 1]) m.box(9.0, 0.45, 0.45, dark, 0, 0.225, sd * 1.35);
  for (const x of [-3.8, -1.9, 1.9, 3.8]) m.box(0.4, 0.4, 3.1, dark, x, 0.65, 0);
  m.box(4.6, 0.08, 0.8, S('planks', '#9A7650'), -1.6, 0.89, 0);

  // The A-frames, rails and outer braces, the axle on top.
  const legX = (y: number): number => 2.8 - 2.65 * ((y - 0.5) / (PY - 0.5));
  for (const sd of [-1, 1]) {
    const z = sd * 1.2;
    beam(m, [-2.8, 0.5, z], [-0.15, PY, z], 0.42, 0.42, oak);
    beam(m, [2.8, 0.5, z], [0.15, PY, z], 0.42, 0.42, oak);
    for (const y of [4.0, 6.6]) m.box(2 * legX(y) + 0.3, 0.3, 0.36, oak, 0, y, z);
    beam(m, [-4.3, 0.5, sd * 1.35], [-1.6, 4.4, z], 0.3, 0.3, oak);
    beam(m, [4.3, 0.5, sd * 1.35], [1.6, 4.4, z], 0.3, 0.3, oak);
    m.box(0.6, 0.5, 0.5, dark, 0, PY, z);
    // A ladder up the near frame.
    if (sd > 0) for (let i = 0; i < 8; i++) m.box(0.06, 0.06, 0.5, dark, legX(1.0 + i * 0.9) + 0.1, 1.0 + i * 0.9, z + 0.35);
  }
  m.cyl(0.22, 0.22, 3.0, iron, 0, PY, 0, 10, Math.PI / 2);

  // The arm, cocked: long end down at the back, short end up with the counterweight.
  const T: V3 = [-4.5, 1.1, 0];
  const d = new THREE.Vector2(-T[0], PY - T[1]).normalize();
  const Sx = d.x * 3.0;
  const Sy = PY + d.y * 3.0;
  beam(m, T, [Sx, Sy, 0], 0.45, 0.5, oak);
  for (const t of [0.15, 0.4, 0.92]) m.box(0.12, 0.56, 0.5, iron, lerp(T[0], Sx, t), lerp(T[1], Sy, t), 0, 0, 0, Math.atan2(PY - T[1], -T[0]));
  m.cyl(0.12, 0.12, 1.0, iron, Sx, Sy, 0, 8, Math.PI / 2);
  for (const sd of [-1, 1]) m.box(0.1, 1.2, 0.1, iron, Sx, Sy - 0.6, sd * 0.35);
  const cwY = Sy - 1.2 - 0.95;
  m.box(1.9, 1.9, 1.6, S('planks', '#7A5634'), Sx, cwY, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.08, 1.95, 0.08, iron, Sx + sx * 0.95, cwY, sz * 0.8);
  for (let i = 0; i < 6; i++) m.ball(0.3, stoneM, Sx - 0.55 + (i % 3) * 0.55, cwY + 1.0, i < 3 ? -0.35 : 0.35);

  // The sling laid in the trough, a stone in its pouch; the trigger rope to a stake.
  for (const z of [-0.08, 0.08]) rope(m, T, [-1.4, 1.05, z], ropeM, 0.03);
  m.ball(0.32, S('leather', '#5A3A22', 0.7), -1.3, 1.08, 0, 1.3, 0.5, 1);
  m.ball(0.28, stoneM, -1.3, 1.25, 0);
  rope(m, T, [-5.6, 0.25, 0], ropeM, 0.03);
  m.box(0.15, 0.5, 0.15, dark, -5.65, 0.25, 0);
  for (const [x, z, r] of [[3.4, 2.2, 0.3], [3.9, 2.0, 0.28], [3.6, 2.6, 0.26]] as const) m.ball(r, stoneM, x, r, z);
  return m.g;
}

// ---- Water mill -------------------------------------------------------------------------------------------------

function watermill(seed: number): THREE.Group {
  const m = maker();
  const stone = S('stone', '#A39C8E');
  const plaster = S('plaster', '#EDE3CF');
  const timber = S('darkwood', '#4A3423');
  const roof = hash(seed) > 0.5 ? S('thatch', '#7A6A4E') : S('clayroof', '#7A4A3A');
  const oak = S('oak', '#7A5634');
  const wet = S('oldwood', '#5E4632');
  const iron = S('metal', '#3A3C40', 0.5, 0.7);

  // The house: a stone ground floor, a timber-framed upper floor, a gabled roof, a chimney.
  m.box(8, 3, 5, stone, 0, 1.5, -0.5);
  m.box(8.3, 2.6, 5.3, plaster, 0, 4.3, -0.5);
  const fz = 2.17;
  for (const x of [-4.05, -2.0, 0, 2.0, 4.05]) m.box(0.22, 2.6, 0.08, timber, x, 4.3, fz);
  for (const y of [3.05, 5.55]) m.box(8.4, 0.22, 0.1, timber, 0, y, fz);
  for (const x of [-3.0, -1.0, 1.0, 3.0]) m.box(0.16, 2.9, 0.06, timber, x, 4.3, fz + 0.01, 0, 0, x < 0 ? 0.62 : -0.62);
  for (const s of [-1, 1]) for (const z of [-3.1, -0.5, 2.1]) m.box(0.08, 2.6, 0.22, timber, s * 4.17, 4.3, z);
  gable(m, 8.3, 5.3, 2.9, 5.6, roof, -0.5, 0.6, plaster);
  m.box(0.8, 2.6, 0.8, stone, -2.6, 8.0, -1.5);
  m.box(1.2, 2.1, 0.1, S('planks', '#6B4A30'), -2.5, 1.05, 2.03);
  m.box(1.6, 0.3, 0.15, S('stone', '#8E877A'), -2.5, 2.25, 2.05);
  const pane = P('#2E3440', 0.2, 0.3);
  m.box(0.9, 0.8, 0.08, pane, -0.9, 1.9, 2.03);
  const shutter = S('painted', '#4F6E6A', 0.7);
  for (const x of [-2.9, -1.0]) {
    m.box(0.8, 0.9, 0.06, pane, x, 4.4, 2.2);
    for (const s of [-1, 1]) m.box(0.4, 0.9, 0.06, shutter, x + s * 0.62, 4.4, 2.22);
  }

  // The water wheel on the front, turning on its axle.
  const WX = 3.0;
  const WY = 3.75;
  const WZ = 3.15;
  const R = 3.5;
  m.cyl(0.2, 0.2, 1.4, oak, WX, WY, 2.55, 10, Math.PI / 2);
  m.box(0.8, 0.8, 0.35, stone, WX, WY, 2.3);
  const w = sub(m, WX, WY, WZ);
  for (const sd of [-0.45, 0.45]) {
    w.add(new THREE.TorusGeometry(R - 0.12, 0.12, 5, 28), oak, 0, 0, sd);
    w.add(new THREE.TorusGeometry(R * 0.55, 0.08, 4, 20), oak, 0, 0, sd);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (sd > 0 ? 0 : Math.PI / 8);
      const L = R - 0.3;
      w.box(0.16, L, 0.14, oak, (Math.sin(a) * L) / 2, (Math.cos(a) * L) / 2, sd, 0, 0, -a);
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    w.box(0.12, 0.75, 1.0, wet, Math.sin(a) * (R - 0.3), Math.cos(a) * (R - 0.3), 0, 0, 0, -a);
  }
  w.cyl(0.45, 0.45, 1.1, oak, 0, 0, 0, 12, Math.PI / 2);
  w.cyl(0.22, 0.22, 1.2, iron, 0, 0, 0, 8, Math.PI / 2);

  // The mill race: stone walls, water, streaks riding the current and foam where the paddles dip.
  const cx = 3.85;
  const len = 9.3;
  for (const s of [-1, 1]) m.box(len, 0.7, 0.4, stone, cx, 0.35, WZ + s * 0.85);
  m.box(len, 0.1, 1.3, P('#2E4A52', 0.9), cx, 0.05, WZ);
  const water = m.box(len, 0.06, 1.3, P('#4C86A8', 0.15, 0.1), cx, 0.48, WZ);
  water.castShadow = false;
  const streaks: Array<[THREE.Mesh, number]> = [];
  const foamM = new THREE.MeshStandardMaterial({ color: '#E4F2F7', roughness: 0.4, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 10; i++) {
    const s = m.box(0.6, 0.02, 0.06, foamM, 0, 0.52, WZ + (hash(i + seed) - 0.5) * 1.0);
    s.castShadow = false;
    streaks.push([s, hash(i * 3.3 + 1)]);
  }
  const foam: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const b = m.ball(0.22, foamM, WX + (i - 1.5) * 0.35, 0.52, WZ + (hash(i * 5) - 0.5) * 0.6, 1, 0.4, 1);
    b.castShadow = false;
    foam.push(b);
  }

  // Flour sacks and a spare millstone by the door.
  const sack = S('fabric', '#E3D6B8', 0.95);
  for (const [x, y, z] of [[-1.5, 0.35, 2.55], [-1.0, 0.35, 2.75], [-1.3, 0.85, 2.6]] as const) m.ball(0.42, sack, x, y, z, 1, 0.85, 0.8);
  m.cyl(0.7, 0.7, 0.25, S('granite', '#9A968E'), -3.7, 0.7, 2.3, 14, Math.PI / 2 - 0.15);
  m.cyl(0.14, 0.14, 0.27, P('#3A3530', 0.9), -3.7, 0.7, 2.3, 8, Math.PI / 2 - 0.15);

  m.g.userData.tick = (t: number) => {
    w.g.rotation.z = t * 0.45;
    for (const [s, ph] of streaks) {
      s.position.x = cx - len / 2 + 0.4 + (((t * 1.6) / (len - 0.8) + ph) % 1) * (len - 0.8);
    }
    foam.forEach((b, i) => {
      const k = 0.8 + 0.35 * Math.sin(t * 5 + i * 1.7);
      b.scale.set(k, 0.4 * k, k);
    });
  };
  return m.g;
}

/** Build one of the big history things (seed varies colours and the ships' rhythm). */
export function histBig(kind: HistBig, seed = 1): THREE.Group {
  switch (kind) {
    case 'longship': return longship(seed);
    case 'galleon': return galleon(seed);
    case 'junk': return junk(seed);
    case 'wagon': return wagon(seed);
    case 'carriage': return carriage(seed);
    case 'locomotive': return locomotive(seed);
    case 'biplane': return biplane(seed);
    case 'zeppelin': return zeppelin(seed);
    case 'airballoon': return airballoon(seed);
    case 'catapult': return catapult();
    case 'trebuchet': return trebuchet();
    case 'watermill': return watermill(seed);
  }
}
