import * as THREE from 'three';
import { modelUrl } from '../scene3d/assets';

// The shared surface library (2026-12-12, the user: "textures in general so we can just apply them to props and
// assets later on"). 47 real scanned surfaces (Poly Haven, CC0; credits in public/licenses): the town's 14 plus 33
// more (scripts/models/build-surfaces.mjs). Every one is light grey, so the material's own colour tints it: one
// "wood" makes a pine table, a walnut door or a painted fence. Each comes with its normal map (the bumps catch the
// light) and its roughness map (what shines and what doesn't).
//
//   const m = surface('rust', '#8A4B2A', { per: 2 });   // a material, ready now, its maps land when loaded
//   await loadSurfaces();                               // before frames are drawn (or let them land)
//   box.material = m; uvWorld(box.geometry, 2);         // repeat every 2 world units, whatever the box's size

/** Town surfaces (models/textures/town). */
const TOWN = ['siding', 'brick', 'shingle', 'asphalt', 'grass', 'cobble', 'planks', 'concrete', 'tile', 'bark', 'sand', 'rock', 'dirt', 'stone'] as const;
/** Kit surfaces (models/textures/kit). Keep in step with LIST in scripts/models/build-surfaces.mjs. */
const KIT = [
  'wood', 'oak', 'darkwood', 'oldwood', 'painted', 'plywood',
  'metal', 'rust', 'corrugated', 'grate',
  'marble', 'granite', 'sandstone', 'mossy', 'plaster', 'stucco',
  'clayroof', 'thatch',
  'forest', 'mud', 'cracked', 'snow', 'gravel', 'pebbles', 'rockground', 'woodchips',
  'denim', 'fabric', 'velvet', 'leather', 'carpet',
  'terrazzo', 'checker', 'rubber',
] as const;

export type Surface = (typeof TOWN)[number] | (typeof KIT)[number];
export const SURFACES: readonly Surface[] = [...TOWN, ...KIT];

/** What each surface is like when nothing else is said: its usual colour, how many world units one tile covers,
 *  roughness and metalness. A prop can pass its own. */
export const SURFACE_LOOK: Record<Surface, { color: string; per: number; rough: number; metal?: number }> = {
  siding: { color: '#D8D2C4', per: 2, rough: 0.85 },
  brick: { color: '#B5583F', per: 2, rough: 0.9 },
  shingle: { color: '#5B5F66', per: 2, rough: 0.85 },
  asphalt: { color: '#4A4C50', per: 4, rough: 0.92 },
  grass: { color: '#5DA648', per: 5, rough: 0.95 },
  cobble: { color: '#A39C90', per: 3, rough: 0.9 },
  planks: { color: '#A87A4E', per: 2.4, rough: 0.75 },
  concrete: { color: '#B9B6AE', per: 3, rough: 0.9 },
  tile: { color: '#E4E0D8', per: 2, rough: 0.4 },
  bark: { color: '#7A5230', per: 1.5, rough: 0.95 },
  sand: { color: '#E2CE9C', per: 6, rough: 0.95 },
  rock: { color: '#8C877F', per: 7, rough: 0.9 },
  dirt: { color: '#7D5E3E', per: 5, rough: 0.95 },
  stone: { color: '#9B958A', per: 3, rough: 0.9 },
  wood: { color: '#B9864F', per: 1.6, rough: 0.6 },
  oak: { color: '#A97A4A', per: 2.4, rough: 0.65 },
  darkwood: { color: '#5A3A22', per: 1.6, rough: 0.55 },
  oldwood: { color: '#8E8577', per: 2.4, rough: 0.85 },
  painted: { color: '#5E86A8', per: 2.4, rough: 0.75 },
  plywood: { color: '#CDA977', per: 2, rough: 0.7 },
  metal: { color: '#A9ADB3', per: 1.5, rough: 0.4, metal: 0.85 },
  rust: { color: '#8A4B2A', per: 2, rough: 0.8, metal: 0.4 },
  corrugated: { color: '#9CA3A8', per: 2, rough: 0.55, metal: 0.7 },
  grate: { color: '#6A5546', per: 1, rough: 0.7, metal: 0.6 },
  marble: { color: '#ECE8E2', per: 3, rough: 0.25 },
  granite: { color: '#8E8C88', per: 2, rough: 0.45 },
  sandstone: { color: '#D2B48A', per: 3, rough: 0.9 },
  mossy: { color: '#7F8A6A', per: 3, rough: 0.92 },
  plaster: { color: '#EEEAE2', per: 3, rough: 0.9 },
  stucco: { color: '#E5D3B6', per: 3, rough: 0.88 },
  clayroof: { color: '#B5583A', per: 2, rough: 0.8 },
  thatch: { color: '#C2A060', per: 2, rough: 0.95 },
  forest: { color: '#6E5A3C', per: 4, rough: 0.95 },
  mud: { color: '#5E4630', per: 4, rough: 0.75 },
  cracked: { color: '#B39572', per: 5, rough: 0.95 },
  snow: { color: '#F4F7FA', per: 5, rough: 0.6 },
  gravel: { color: '#9A9288', per: 3, rough: 0.95 },
  pebbles: { color: '#A8A29A', per: 2, rough: 0.85 },
  rockground: { color: '#8A8278', per: 4, rough: 0.92 },
  woodchips: { color: '#8A6440', per: 2, rough: 0.95 },
  denim: { color: '#3D5A80', per: 0.6, rough: 0.95 },
  fabric: { color: '#B8443C', per: 0.8, rough: 0.95 },
  velvet: { color: '#7A1F3D', per: 0.6, rough: 0.9 },
  leather: { color: '#6B3E22', per: 0.8, rough: 0.55 },
  carpet: { color: '#8C3A3A', per: 1.5, rough: 1 },
  terrazzo: { color: '#E6E1D8', per: 2, rough: 0.35 },
  checker: { color: '#E8E8E8', per: 2, rough: 0.5 },
  rubber: { color: '#3A3C40', per: 1.5, rough: 0.9 },
};

const folder = (k: Surface): string => ((TOWN as readonly string[]).includes(k) ? 'town' : 'kit');
const maps = new Map<Surface, { c: THREE.Texture; n: THREE.Texture; r: THREE.Texture }>();
const loading = new Map<Surface, Promise<void>>();
/** Materials waiting for their maps. */
const waiting = new Map<Surface, Set<THREE.MeshStandardMaterial>>();

function dress(m: THREE.MeshStandardMaterial, k: Surface): void {
  const t = maps.get(k);
  if (!t) return;
  m.map = t.c;
  m.normalMap = t.n;
  m.normalScale.set(1, 1);
  m.roughnessMap = t.r;
  m.needsUpdate = true;
}

function load(k: Surface): Promise<void> {
  let p = loading.get(k);
  if (p) return p;
  p = (async () => {
    const loader = new THREE.TextureLoader();
    const [c, n, r] = await Promise.all(['c', 'n', 'r'].map((s) => loader.loadAsync(modelUrl(`textures/${folder(k)}/${k}_${s}.webp`))));
    for (const t of [c, n, r]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    }
    c.colorSpace = THREE.SRGBColorSpace;
    maps.set(k, { c, n, r });
    for (const m of waiting.get(k) ?? []) dress(m, k);
    waiting.delete(k);
  })().catch((e) => console.warn(`[surfaces] ${k} did not load`, e));
  loading.set(k, p);
  return p;
}

/** Load surfaces before frames are drawn (all of them by default: ~6.5 MB, once). */
export function loadSurfaces(kinds: readonly Surface[] = SURFACES): Promise<void> {
  return Promise.all(kinds.map(load)).then(() => undefined);
}

export const isSurface = (k: string): k is Surface => (SURFACES as readonly string[]).includes(k);

/**
 * A material with a real surface. The maps repeat once per UV unit: scale the geometry's UVs to world units with
 * uvWorld (or use the texture's own repeat). Ready to use at once; the maps are put on it when they have loaded.
 */
export function surface(k: Surface, color?: THREE.ColorRepresentation, o: { rough?: number; metal?: number; bump?: number } = {}): THREE.MeshStandardMaterial {
  const look = SURFACE_LOOK[k];
  const m = new THREE.MeshStandardMaterial({ color: color ?? look.color, roughness: o.rough ?? look.rough, metalness: o.metal ?? look.metal ?? 0 });
  if (maps.has(k)) dress(m, k);
  else {
    let w = waiting.get(k);
    if (!w) waiting.set(k, (w = new Set()));
    w.add(m);
    void load(k);
  }
  if (o.bump !== undefined) m.normalScale.set(o.bump, o.bump);
  return m;
}

/**
 * Box-project a geometry's UVs so its surface repeats every `per` world units whatever its size or shape (each face
 * takes the two axes it lies across). For boxes, slabs, walls, cylinders and most props. Changes the geometry.
 */
export function uvWorld(geo: THREE.BufferGeometry, per: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!nor) geo.computeVertexNormals();
  const n = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    uv[i * 2] = u / per;
    uv[i * 2 + 1] = v / per;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
