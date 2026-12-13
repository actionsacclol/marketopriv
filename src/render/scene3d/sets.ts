import * as THREE from 'three';
import { gltf, gltfFailed } from './assets';
import { WATER, isSurface, makeGrass, makeWater, surface, type Surface, type WaterKind } from '../kit';
import type { HouseItem, Kit, SetDef } from '@shared/scene';

// Sets: where a scene happens. A set is plain data (a ground, houses built from a recipe, pieces placed by name,
// nature scattered over an area, marks where people stand), so the Studio can show it, change it and save a user's
// own. The pieces come from the kits in public/models/kits (Quaternius' Medieval Village, Stylized Nature and
// Fantasy Props MegaKits, CC0). The camera stands on the +z side of a set's centre, looking towards -z: what is
// behind the story is built at -z.

export type { Kit, V2, V3, HouseItem, PieceItem, ScatterItem, ModelItem, SetItem, SetDef } from '@shared/scene';
export const KIT_FILE = (k: Kit): string => `kits/${k}.glb`;

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ── Pieces ─────────────────────────────────────────────────────────────────
const pieceCache = new Map<string, THREE.Object3D | null>();

/** A kit's piece by name (a fresh copy sharing geometry and materials), or null while the kit loads. */
export function piece(kit: Kit, name: string): THREE.Object3D | null {
  const g = gltf(KIT_FILE(kit));
  if (!g) return null;
  const key = `${kit}/${name}`;
  let src = pieceCache.get(key);
  if (src === undefined) {
    src = g.scene.getObjectByName(name) ?? g.scene.getObjectByName(`${name}.001`) ?? null;
    if (src) {
      src.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
    }
    pieceCache.set(key, src);
    if (!src) console.warn(`[studio] no piece "${name}" in the ${kit} kit`);
  }
  if (!src) return null;
  const c = src.clone(true);
  c.position.set(0, 0, 0);
  c.rotation.set(0, 0, 0);
  return c;
}

function place(parent: THREE.Object3D, o: THREE.Object3D | null, x: number, y: number, z: number, rotDeg = 0, scale = 1): void {
  if (!o) return;
  o.position.set(x, y, z);
  o.rotation.y = (rotDeg * Math.PI) / 180;
  o.scale.setScalar(scale);
  parent.add(o);
}

// ── A house from its recipe ────────────────────────────────────────────────
const ROOF_SIZES = ['4x4', '6x4', '6x6', '6x8', '6x10', '6x12', '6x14', '8x8', '8x10', '8x12', '8x14'];
const WALL_H = 3.12;

function house(h: HouseItem, seed: number): THREE.Group {
  const g = new THREE.Group();
  const w = Math.max(4, Math.min(8, Math.round(h.w / 2) * 2));
  const d = Math.max(4, Math.min(14, Math.round(h.d / 2) * 2));
  const floors = h.floors ?? 1;
  const style = h.wall ?? 'plaster';
  type Slot = 'Straight' | 'Door' | 'Wide' | 'Thin';
  const WALL: Record<Slot, string> = { Straight: 'Straight', Door: 'Door_Round', Wide: 'Window_Wide_Round', Thin: 'Window_Thin_Round' };
  const W = (slot: Slot, f: number): string => {
    const brick = style === 'brick' || (style === 'mixed' && f === 0);
    return `Wall_${brick ? 'UnevenBrick' : 'Plaster'}_${WALL[slot]}`;
  };
  // Along one face: slot k of n; the front door in the middle slot of the ground floor, windows here and there.
  const face = (len: number, f: number, front: boolean, side: number): Array<{ kind: Slot; off: number }> => {
    const n = len / 2;
    const out: Array<{ kind: Slot; off: number }> = [];
    for (let k = 0; k < n; k++) {
      const off = -len / 2 + 1 + k * 2;
      const mid = k === Math.floor((n - 1) / 2);
      let kind: Slot = 'Straight';
      if (front && f === 0 && mid) kind = 'Door';
      else if (hash(seed + k * 3.1 + f * 7 + side * 13) > (front ? 0.25 : 0.55)) kind = f > 0 && hash(seed + k + side) > 0.6 ? 'Thin' : 'Wide';
      out.push({ kind, off });
    }
    return out;
  };
  for (let f = 0; f < floors; f++) {
    const y = f * WALL_H;
    // front (+z), back (-z), right (+x), left (-x). A wall piece's outside is its +z side.
    const sides: Array<{ len: number; pos: (o: number) => [number, number]; rot: number; front: boolean; s: number }> = [
      { len: w, pos: (o) => [o, d / 2], rot: 0, front: true, s: 0 },
      { len: w, pos: (o) => [-o, -d / 2], rot: 180, front: false, s: 1 },
      { len: d, pos: (o) => [w / 2, -o], rot: 90, front: false, s: 2 },
      { len: d, pos: (o) => [-w / 2, o], rot: -90, front: false, s: 3 },
    ];
    for (const sd of sides) {
      for (const slot of face(sd.len, f, sd.front, sd.s)) {
        const [x, z] = sd.pos(slot.off);
        place(g, piece('village', W(slot.kind, f)) ?? piece('village', W('Straight', f)), x, y, z, sd.rot);
        if (slot.kind === 'Wide' || slot.kind === 'Thin') {
          const thin = slot.kind === 'Thin';
          place(g, piece('village', thin ? 'Window_Thin_Round1' : 'Window_Wide_Round1'), x, y, z, sd.rot);
          if (h.shutters) place(g, piece('village', thin ? 'WindowShutters_Thin_Round_Open' : 'WindowShutters_Wide_Round_Open'), x, y, z, sd.rot);
        }
        // The door leaf hangs from its left edge: half a door to the left of the doorway's middle.
        if (slot.kind === 'Door') place(g, piece('village', 'Door_1_Round'), x - 0.53 * Math.cos((sd.rot * Math.PI) / 180), y, z + 0.53 * Math.sin((sd.rot * Math.PI) / 180), sd.rot);
      }
    }
    for (const [cx, cz, r] of [[w / 2, d / 2, 0], [-w / 2, d / 2, -90], [-w / 2, -d / 2, 180], [w / 2, -d / 2, 90]] as Array<[number, number, number]>) {
      place(g, piece('village', style === 'plaster' && f > 0 ? 'Corner_Exterior_Wood' : 'Corner_Exterior_Brick'), cx, y, cz, r);
    }
  }
  const top = floors * WALL_H;
  const roof = ROOF_SIZES.includes(`${w}x${d}`) ? `Roof_RoundTiles_${w}x${d}` : `Roof_RoundTiles_${w}x${Math.min(14, d)}`;
  place(g, piece('village', roof), 0, top, 0, 0);
  const gable = `Roof_Front_Brick${w}`;
  place(g, piece('village', gable), 0, top, d / 2, 0);
  place(g, piece('village', gable), 0, top, -d / 2, 180);
  if (h.chimney) place(g, piece('village', 'Prop_Chimney'), w / 4, top + 1.2, -d / 4, 0);
  // A floor so the doorway does not look into the grass.
  for (let x = -w / 2 + 1; x < w / 2; x += 2) for (let z = -d / 2 + 1; z < d / 2; z += 2) place(g, piece('village', 'Floor_WoodDark'), x, 0.02, z, 0);
  g.position.set(h.at[0], 0, h.at[1]);
  g.rotation.y = ((h.rot ?? 0) * Math.PI) / 180;
  return g;
}

// ── Ground ─────────────────────────────────────────────────────────────────
function tiledMaterial(kit: Kit, name: string, size: number, tile: number): THREE.Material | null {
  const p = piece(kit, name);
  if (!p) return null;
  let src: THREE.MeshStandardMaterial | null = null;
  p.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!src && m?.isMeshStandardMaterial) src = m;
  });
  if (!src) return null;
  const m = (src as THREE.MeshStandardMaterial).clone();
  for (const key of ['map', 'normalMap', 'roughnessMap', 'aoMap'] as const) {
    const t = m[key];
    if (!t) continue;
    const c = t.clone();
    c.wrapS = c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(size / tile, size / tile);
    c.needsUpdate = true;
    m[key] = c;
  }
  return m;
}

/** The ground's surface: the set's own, or one read from its colour (green grass, tan sand, grey concrete...). */
function groundSurface(def: SetDef): Surface | null {
  if (def.cyc || def.studio) return null;
  if (def.ground.surface) return isSurface(def.ground.surface) ? def.ground.surface : null;
  const c = new THREE.Color(def.ground.color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.l > 0.86) return 'snow';
  if (hsl.s < 0.12) return hsl.l > 0.45 ? 'concrete' : 'asphalt';
  const h = hsl.h * 360;
  if (h > 65 && h < 170) return hsl.l < 0.3 ? 'forest' : 'grass';
  if (h >= 35 && h <= 65) return 'sand';
  return 'dirt';
}

/** Swaying grass (kit/foliage.ts) round the middle of a green set, short where people stand, none on the plaza. */
function grassOf(def: SetDef): THREE.Object3D | null {
  if (def.grass === false || groundSurface(def) !== 'grass') return null;
  const [cx, cz] = def.center;
  const w = Math.min(def.ground.size, def.wide * 4.2);
  return makeGrass({
    scale: 1.8,
    x: cx,
    z: cz - w * 0.15,
    w,
    d: w * 0.9,
    density: 300,
    color: new THREE.Color(def.ground.color).multiplyScalar(0.85).getStyle(),
    tip: new THREE.Color(def.ground.color).offsetHSL(0.02, 0, 0.18).getStyle(),
    rects: def.plaza ? [def.plaza.area] : [],
    mown: Object.values(def.marks).map(([x, z]) => [x, z, 3.2] as [number, number, number]),
    seed: cx * 0.7 + cz * 1.3 + 1,
  });
}

/** The set's water (kit/water.ts). */
function waterOf(def: SetDef): THREE.Object3D | null {
  if (!def.water) return null;
  const kind = (def.water.kind in WATER ? def.water.kind : 'lake') as WaterKind;
  const [x0, z0, x1, z1] = def.water.area;
  const w = makeWater({ kind, w: Math.abs(x1 - x0), d: Math.abs(z1 - z0) });
  w.mesh.position.set((x0 + x1) / 2, def.water.y ?? 0.05, (z0 + z1) / 2);
  return w.mesh;
}

function groundOf(def: SetDef): THREE.Object3D {
  const g = new THREE.Group();
  const size = def.ground.size;
  // A real surface (kit/surfaces.ts) when the set names one or its colour says what it is (2026-12-12).
  const surf = groundSurface(def);
  const mat = (def.ground.tile && tiledMaterial(def.ground.tile.kit, def.ground.tile.piece, size, def.ground.tile.size)) || (surf ? surface(surf, def.ground.color, { rough: 0.95 }) : null) || new THREE.MeshStandardMaterial({ color: def.ground.color, roughness: 0.95 });
  const plane = new THREE.PlaneGeometry(size, size);
  if (surf && !def.ground.tile) {
    // The surface repeats every few units, whatever the ground's size.
    const per = { grass: 5, sand: 6, dirt: 5, snow: 5, concrete: 3, cobble: 3, forest: 4, mud: 4, gravel: 3, rockground: 4, asphalt: 4 }[surf as string] ?? 4;
    const uv = plane.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * size) / per, (uv.getY(i) * size) / per);
  }
  const base = new THREE.Mesh(plane, mat);
  base.rotation.x = -Math.PI / 2;
  base.receiveShadow = true;
  base.position.set(def.center[0], 0, def.center[1]);
  g.add(base);
  if (def.plaza) {
    const [x0, z0, x1, z1] = def.plaza.area;
    const pw = x1 - x0;
    const pd = z1 - z0;
    const pm = tiledMaterial(def.plaza.tile.kit, def.plaza.tile.piece, Math.max(pw, pd), def.plaza.tile.size);
    if (pm) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), pm);
      p.rotation.x = -Math.PI / 2;
      p.position.set((x0 + x1) / 2, 0.015, (z0 + z1) / 2);
      p.receiveShadow = true;
      g.add(p);
    }
  }
  if (def.cyc) {
    // A studio's seamless backdrop: the floor curves up into the wall.
    const R = 4;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * (Math.PI / 2);
      pts.push(new THREE.Vector3(0, R - Math.cos(a) * R, -(Math.sin(a) * R)));
    }
    pts.push(new THREE.Vector3(0, 30, -R));
    const geo = new THREE.BufferGeometry();
    const verts: number[] = [];
    const idx: number[] = [];
    const cols = 2;
    pts.forEach((p) => {
      verts.push(-40, p.y, p.z - 6, 40, p.y, p.z - 6);
    });
    for (let i = 0; i < pts.length - 1; i++) {
      const a = i * cols;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const wall = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: def.cyc, roughness: 0.9, side: THREE.DoubleSide }));
    wall.receiveShadow = true;
    g.add(wall);
  }
  return g;
}

// ── Building a set ─────────────────────────────────────────────────────────
/** The kits a set needs. */
export function setKits(def: SetDef): Kit[] {
  const out = new Set<Kit>();
  if (def.ground.tile) out.add(def.ground.tile.kit);
  if (def.plaza) out.add(def.plaza.tile.kit);
  for (const it of def.items) if (it.k !== 'model') out.add(it.k === 'house' ? 'village' : it.kit);
  return [...out];
}

/** The user's own model files a set needs. */
export function setModels(def: SetDef): string[] {
  return [...new Set(def.items.flatMap((it) => (it.k === 'model' ? [it.file] : [])))];
}

/** A user model, sized as saved, standing on the ground, casting shadows. */
function userModel(file: string): THREE.Object3D | null {
  const g = gltf(file);
  if (!g) return null;
  const c = g.scene.clone(true);
  c.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return c;
}

/** The set as a scene graph, or null while a kit it needs is still loading. */
export function buildSet(def: SetDef): THREE.Group | null {
  if (setKits(def).some((k) => !gltf(KIT_FILE(k)))) return null;
  // A model that will not load is left out rather than holding the whole set back.
  if (setModels(def).some((m) => !gltf(m) && !gltfFailed(m))) return null;
  const root = new THREE.Group();
  root.add(groundOf(def));
  const grass = grassOf(def);
  if (grass) root.add(grass);
  const water = waterOf(def);
  if (water) root.add(water);
  def.items.forEach((it, i) => {
    if (it.k === 'house') root.add(house(it, i * 17.3 + it.at[0] * 0.7 + it.at[1] * 1.3));
    else if (it.k === 'piece') place(root, piece(it.kit, it.piece), it.at[0], it.at[1], it.at[2], it.rot ?? 0, it.scale ?? 1);
    else if (it.k === 'model') place(root, userModel(it.file), it.at[0], it.at[1], it.at[2], it.rot ?? 0, it.scale ?? 1);
    else {
      const [x0, z0, x1, z1] = it.area;
      const s = it.seed ?? i * 31;
      let placed = 0;
      for (let k = 0; placed < it.n && k < it.n * 6; k++) {
        const x = x0 + hash(s + k * 1.7) * (x1 - x0);
        const z = z0 + hash(s + k * 2.9 + 5) * (z1 - z0);
        if (it.clear && Math.hypot(x - it.clear[0], z - it.clear[1]) < it.clear[2]) continue;
        const [a, b] = it.scale ?? [0.85, 1.15];
        place(root, piece(it.kit, it.pieces[Math.floor(hash(s + k * 4.3) * it.pieces.length)]), x, 0, z, hash(s + k * 6.1) * 360, a + (b - a) * hash(s + k * 8.7));
        placed++;
      }
    }
  });
  // Nothing in a set moves: freeze its matrices once.
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    o.matrixAutoUpdate = false;
  });
  return root;
}

// ── The built-in sets ──────────────────────────────────────────────────────
const TREES = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5'];
const PINES = ['Pine_1', 'Pine_2', 'Pine_3', 'Pine_4', 'Pine_5'];
const SMALL = ['Bush_Common', 'Bush_Common_Flowers', 'Fern_1', 'Plant_1', 'Plant_1_Big', 'Grass_Common_Tall', 'Grass_Wispy_Tall', 'Flower_3_Group', 'Flower_4_Group'];
const GRASS = ['Grass_Common_Short', 'Grass_Wispy_Short', 'Grass_Common_Tall', 'Plant_7'];

export const BUILTIN_SETS: Record<string, SetDef> = {
  village: {
    id: 'village',
    name: 'Village square',
    outfit: 'peasant',
    light: 'day',
    skyYaw: 30,
    ground: { color: '#6F8F4A', size: 220 },
    plaza: { tile: { kit: 'village', piece: 'Floor_UnevenBrick', size: 2 }, area: [-14, -16, 14, 12] },
    center: [0, 0],
    wide: 15,
    marks: { a: [0, 0.5, 0], b: [1.5, 0, -30], c: [-1.6, -0.3, 30], d: [3, -2, -20], e: [-3.2, -2.2, 25] },
    items: [
      // The row of houses behind the square, and two on its sides.
      { k: 'house', at: [-9, -11], w: 6, d: 6, floors: 2, wall: 'mixed', shutters: true, chimney: true },
      { k: 'house', at: [-1, -12], w: 6, d: 8, floors: 2, wall: 'plaster', shutters: true },
      { k: 'house', at: [7, -11], w: 6, d: 6, floors: 1, wall: 'brick', chimney: true },
      { k: 'house', at: [14, -10], w: 4, d: 6, floors: 2, wall: 'mixed', shutters: true },
      { k: 'house', at: [-15, -3], rot: 90, w: 6, d: 6, floors: 2, wall: 'plaster', shutters: true },
      { k: 'house', at: [15, -1], rot: -90, w: 6, d: 8, floors: 1, wall: 'mixed', chimney: true },
      // Things on the square.
      { k: 'piece', kit: 'props', piece: 'Stall_Empty', at: [-5.5, 0, -4.5], rot: 20 },
      { k: 'piece', kit: 'props', piece: 'Stall_Cart_Empty', at: [6, 0, -5], rot: -25 },
      { k: 'piece', kit: 'props', piece: 'Barrel_Apples', at: [-4.2, 0, -3.4] },
      { k: 'piece', kit: 'props', piece: 'Barrel', at: [-3.6, 0, -4.4] },
      { k: 'piece', kit: 'props', piece: 'Crate_Wooden', at: [4.6, 0, -3.6], rot: 15 },
      { k: 'piece', kit: 'props', piece: 'Bench', at: [-7, 0, 1], rot: 80 },
      { k: 'piece', kit: 'village', piece: 'Prop_Wagon', at: [9.5, 0, 0.5], rot: 35 },
      { k: 'piece', kit: 'props', piece: 'Torch_Metal', at: [-1.5, 2.2, -7.95], rot: 0 },
      { k: 'piece', kit: 'nature', piece: 'CommonTree_2', at: [-11, 0, 5], scale: 1 },
      { k: 'piece', kit: 'nature', piece: 'CommonTree_4', at: [11, 0, 7], scale: 0.9 },
      { k: 'scatter', kit: 'nature', pieces: TREES, area: [-45, -45, 45, -22], n: 26, seed: 3, scale: [0.9, 1.3] },
      { k: 'scatter', kit: 'nature', pieces: GRASS, area: [-30, -20, 30, 30], n: 120, seed: 9, scale: [0.3, 0.5], clear: [0, -2, 15] },
      { k: 'scatter', kit: 'nature', pieces: SMALL, area: [-24, -18, 24, 20], n: 30, seed: 11, scale: [0.45, 0.7], clear: [0, -2, 14] },
    ],
  },
  forest: {
    id: 'forest',
    name: 'Forest clearing',
    outfit: 'ranger',
    light: 'day',
    skyYaw: -40,
    ground: { color: '#4F6B36', size: 220 },
    center: [0, 0],
    wide: 13,
    marks: { a: [0, 0.6, 0], b: [1.6, 0, -35], c: [-1.6, -0.2, 35], d: [2.8, -2, -20], e: [-3, -2.4, 20] },
    items: [
      { k: 'piece', kit: 'nature', piece: 'TwistedTree_2', at: [-8, 0, -14], scale: 0.8 },
      { k: 'piece', kit: 'nature', piece: 'TwistedTree_4', at: [10, 0, -16], scale: 0.75 },
      { k: 'piece', kit: 'nature', piece: 'Rock_Medium_1', at: [-5, 0, -6], rot: 30 },
      { k: 'piece', kit: 'nature', piece: 'Rock_Medium_3', at: [6.5, 0, -4.5], rot: -60, scale: 0.8 },
      { k: 'piece', kit: 'nature', piece: 'Mushroom_Laetiporus', at: [-3.6, 0, -4] },
      { k: 'piece', kit: 'nature', piece: 'RockPath_Round_Wide', at: [0, 0, 3] },
      { k: 'piece', kit: 'nature', piece: 'RockPath_Round_Thin', at: [0.4, 0, 5.2], rot: 20 },
      { k: 'piece', kit: 'nature', piece: 'RockPath_Round_Wide', at: [-0.3, 0, -3.5], rot: 50 },
      { k: 'scatter', kit: 'nature', pieces: [...TREES, ...PINES], area: [-40, -45, 40, -9], n: 46, seed: 5, scale: [0.9, 1.35], clear: [0, 0, 9] },
      { k: 'scatter', kit: 'nature', pieces: [...TREES, ...PINES], area: [-40, -9, 40, 25], n: 22, seed: 7, scale: [0.9, 1.3], clear: [0, 0, 11] },
      { k: 'scatter', kit: 'nature', pieces: SMALL, area: [-20, -16, 20, 16], n: 70, seed: 13, scale: [0.4, 0.75], clear: [0, 0, 4.5] },
      { k: 'scatter', kit: 'nature', pieces: GRASS, area: [-20, -16, 20, 18], n: 180, seed: 17, scale: [0.3, 0.55], clear: [0, 0.5, 2.5] },
    ],
  },
  studio: {
    id: 'studio',
    name: 'Photo studio',
    light: 'day',
    studio: true,
    ground: { color: '#E4E0DA', size: 80 },
    cyc: '#E4E0DA',
    center: [0, 0],
    wide: 7,
    marks: { a: [0, 0.5, 0], b: [1.4, 0, -25], c: [-1.4, 0, 25] },
    items: [],
  },
  void: {
    id: 'void',
    name: 'Endless floor',
    light: 'sunset',
    ground: { color: '#B7B2A8', size: 600 },
    center: [0, 0],
    wide: 12,
    marks: { a: [0, 0.5, 0], b: [1.5, 0, -30], c: [-1.5, 0, 30] },
    items: [],
  },
};
