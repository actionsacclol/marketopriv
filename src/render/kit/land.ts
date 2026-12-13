import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Far land (2026-12-12, the user: "hills ass in bg still"): ranges of hills one behind the other, each a real
// ridgeline instead of a ball. The nearest is a patchwork of fields with hedges of trees; behind it a wooded range;
// at the back a taller one, blue with distance (and white-topped in snow). The haze comes from the scene's own fog
// colour, so every hour and weather matches the sky. Sizes are in person heights (scale = one person).

export type LandLook = 'green' | 'autumn' | 'dry' | 'snow';

export interface HillsOpts {
  scale: number;
  /** Where the land starts to rise: the middle of the nearest range's front edge. Ranges go back from here (-z). */
  x: number;
  z: number;
  /** How wide, in person heights (default 110). */
  width?: number;
  /** How many ranges (1 to 3, default 3). */
  ranges?: number;
  look?: LandLook;
  /** How tall, 1 = rolling hills (default); 2 = big hills; 3 = mountains at the back. */
  height?: number;
  /** Woods and hedge trees on them (default on). */
  trees?: boolean;
  /** Fields on the nearest range (default on). */
  fields?: boolean;
  seed?: number;
}

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const h2 = (x: number, z: number): number => hash(x * 157.31 + z * 311.7);
const smooth = (t: number): number => t * t * (3 - 2 * t);
function noise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = h2(ix, iz);
  const b = h2(ix + 1, iz);
  const c = h2(ix, iz + 1);
  const d = h2(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function fbm(x: number, z: number, oct = 4): number {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += amp * noise(x * f, z * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return s / (1 - Math.pow(0.5, oct));
}
const sstep = (a: number, b: number, t: number): number => smooth(Math.min(1, Math.max(0, (t - a) / (b - a))));

const PALETTES: Record<LandLook, { fields: string[]; wood: string[]; mid: string; far: string; top?: string }> = {
  green: { fields: ['#6BA84C', '#7DB552', '#5D9A45', '#A9B65C', '#8FBF5A', '#C2B66A'], wood: ['#2F6433', '#3A7038', '#2A5A30'], mid: '#4F8A44', far: '#6E9488' },
  autumn: { fields: ['#A6A04A', '#C29A4A', '#8E9A48', '#B8A85E', '#9AA552'], wood: ['#B9652A', '#D08A2E', '#8E4A26', '#6F7A34'], mid: '#8A7A3E', far: '#8C8A80' },
  dry: { fields: ['#C9B27A', '#B89E66', '#D6C08A', '#A99A60'], wood: ['#5E6B3A', '#6E7442'], mid: '#A99470', far: '#A8A296' },
  snow: { fields: ['#EEF2F6', '#E4EAF0', '#F6F8FA'], wood: ['#2E4A3A', '#3A5444'], mid: '#DDE5EC', far: '#C9D4E0', top: '#FFFFFF' },
};

export interface Hills {
  group: THREE.Group;
  /** The ground height at a world point (0 off the land). */
  heightAt(x: number, z: number): number;
}

interface Range {
  z0: number;
  depth: number;
  amp: number;
  freq: number;
  ridged: boolean;
  haze: number;
}

/** Ranges of hills behind a place. Add the group to the scene; nothing to update each frame. */
export function makeHills(o: HillsOpts): Hills {
  const k = o.scale;
  const seed = (o.seed ?? 1) * 13.7;
  const W = (o.width ?? 110) * k;
  const tall = o.height ?? 1;
  const look = o.look ?? 'green';
  const P = PALETTES[look];
  const n = Math.max(1, Math.min(3, o.ranges ?? 3));
  const ranges: Range[] = [
    { z0: 0, depth: 16 * k, amp: 3.2 * k * tall, freq: 1 / (14 * k), ridged: false, haze: 0.08 },
    { z0: -11 * k, depth: 18 * k, amp: 5.5 * k * tall, freq: 1 / (17 * k), ridged: false, haze: 0.22 },
    { z0: -24 * k, depth: 22 * k, amp: (tall >= 3 ? 16 : 9) * k * tall ** 0.5, freq: 1 / (20 * k), ridged: true, haze: 0.45 },
  ].slice(0, n);
  const group = new THREE.Group();
  group.position.set(o.x, 0, o.z);

  // Height of range r at local (x, z): rises from its front edge to its ridgeline, with bumps.
  const ridge = (r: Range, i: number, x: number): number => {
    const v = fbm(x * r.freq + seed + i * 9.1, i * 3.3, 4);
    return r.ridged ? r.amp * (0.35 + 0.65 * (1 - Math.abs(2 * v - 1)) ** 1.6) : r.amp * (0.35 + 0.65 * v);
  };
  const heightOf = (r: Range, i: number, x: number, z: number): number => {
    const v = (r.z0 - z) / r.depth;
    if (v < 0) return -1;
    const rise = sstep(0, 0.6, v);
    const bumps = (fbm(x / (5 * k) + seed, z / (5 * k) + i * 7, 3) - 0.5) * r.amp * 0.18;
    // A slight dip below the ground at the front so the edge never shows.
    return ridge(r, i, x) * rise + bumps * rise - 0.4 * k * (1 - rise);
  };

  const fieldCol = new THREE.Color();
  const c = new THREE.Color();
  ranges.forEach((r, i) => {
    const segX = i === 0 ? 260 : 180;
    const segZ = i === 0 ? 34 : 22;
    const geo = new THREE.PlaneGeometry(W, r.depth, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, r.z0 - r.depth / 2);
    geo.deleteAttribute('uv');
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    const cols = new Float32Array(p.count * 3);
    const base = new THREE.Color(i === 0 ? P.fields[0] : i === 1 ? P.mid : P.far);
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j);
      const z = p.getZ(j);
      // The sides sink so the range never ends in a wall.
      const edge = sstep(W / 2, W / 2 - 8 * k, Math.abs(x));
      const y = heightOf(r, i, x, z) * edge - (1 - edge) * 2 * k;
      p.setY(j, y);
      const wood = fbm(x / (9 * k) + seed + i * 5, z / (9 * k), 3);
      if (i === 0 && o.fields !== false) {
        // Fields: crooked cells, each its own crop.
        const fx = x / (6.5 * k) + (fbm(x / (12 * k), z / (12 * k)) - 0.5) * 0.9;
        const fz = z / (4.5 * k) + (fbm(z / (12 * k) + 4, x / (12 * k)) - 0.5) * 0.9;
        const cell = h2(Math.floor(fx) + seed, Math.floor(fz));
        fieldCol.set(P.fields[Math.floor(cell * P.fields.length)]);
        // Rows ploughed in some fields, and a darker hedge line round each.
        const ex = Math.min(fx - Math.floor(fx), 1 - (fx - Math.floor(fx)));
        const ez = Math.min(fz - Math.floor(fz), 1 - (fz - Math.floor(fz)));
        const hedge = 1 - sstep(0.02, 0.07, Math.min(ex, ez));
        c.copy(fieldCol).multiplyScalar(cell > 0.7 ? 0.92 + 0.08 * Math.sin(fx * 40) : 1);
        c.lerp(new THREE.Color(P.wood[0]), hedge * 0.75);
      } else {
        c.copy(base).offsetHSL(0, 0, (fbm(x / (3 * k), z / (3 * k) + i) - 0.5) * 0.08);
      }
      // Woods on the dark patches.
      if (wood > 0.6 && o.trees !== false && i < 2) c.lerp(new THREE.Color(P.wood[1 % P.wood.length]), sstep(0.6, 0.66, wood));
      // Snow on the high tops.
      if (P.top && i === 2) c.lerp(new THREE.Color(P.top), sstep(r.amp * 0.55, r.amp * 0.8, y));
      // Lighter on the tops, darker in the folds.
      c.multiplyScalar(0.86 + 0.22 * Math.min(1, Math.max(0, y / r.amp)));
      cols.set([c.r, c.g, c.b], j * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = i === 0;
    hazed(mesh, mat, r.haze);
    group.add(mesh);

    // Trees: woods where the patches are, and a few along the hedges.
    if (o.trees !== false && i < 2) {
      const want = i === 0 ? 2600 : 3400;
      // One tree a unit tall: a lumpy crown, darker underneath (instance colours tint it).
      const blob = clusterCrown(seed + i);
      const pine = tieredPine(seed + i + 5);
      const tMat = new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true });
      const blobs = new THREE.InstancedMesh(blob, tMat, want);
      const pines = new THREE.InstancedMesh(pine, tMat, want);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const s = new THREE.Vector3();
      const v = new THREE.Vector3();
      let nb = 0;
      let np = 0;
      for (let t = 0; t < want * 8 && nb + np < want; t++) {
        const x = (hash(t * 1.7 + seed + i * 100) - 0.5) * (W - 16 * k);
        const z = r.z0 - hash(t * 2.9 + seed + i * 100) * r.depth * 0.95;
        const wood = fbm(x / (9 * k) + seed + i * 5, z / (9 * k), 3);
        const inWood = wood > 0.6;
        if (!inWood && hash(t * 4.1 + seed) > (i === 0 ? 0.01 : 0.004)) continue;
        const y = heightOf(r, i, x, z);
        if (y < 0) continue;
        const sz = k * (inWood ? 1.7 + 1.1 * hash(t * 5.3) : 1.6 + 0.8 * hash(t * 5.3));
        q.setFromAxisAngle(v.set(0, 1, 0), hash(t * 6.7) * 6.28);
        m4.compose(v.set(x, y - 0.1 * k, z), q, s.set(sz, sz * (0.85 + 0.3 * hash(t * 7.7)), sz));
        c.set(P.wood[Math.floor(hash(t * 8.1) * P.wood.length)]).offsetHSL(0, 0, (hash(t * 9.3) - 0.5) * 0.06);
        if (look !== 'dry' && hash(t * 3.3) < (look === 'snow' ? 0.8 : 0.3)) {
          pines.setMatrixAt(np, m4);
          pines.setColorAt(np, c.clone().multiplyScalar(0.8));
          np++;
        } else {
          blobs.setMatrixAt(nb, m4);
          blobs.setColorAt(nb, c);
          nb++;
        }
      }
      blobs.count = nb;
      pines.count = np;
      for (const im of [blobs, pines]) {
        im.castShadow = i === 0;
        im.frustumCulled = false;
        hazed(im, tMat, r.haze);
        if (im.count) group.add(im);
      }
    }
  });

  return {
    group,
    heightAt(wx: number, wz: number): number {
      const x = wx - o.x;
      const z = wz - o.z;
      let best = 0;
      ranges.forEach((r, i) => {
        best = Math.max(best, heightOf(r, i, x, z));
      });
      return best;
    },
  };
}

/** A far broadleaf a unit tall: a cluster of lumps (the outline of a real canopy), lit as one round crown. */
function clusterCrown(seed: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lumps: Array<[number, number, number, number]> = [[0, 0.62, 0, 0.3]];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + hash(seed + i) * 0.6;
    const up = hash(seed + i * 3);
    lumps.push([Math.cos(a) * 0.22, 0.42 + up * 0.38, Math.sin(a) * 0.22, 0.17 + 0.07 * hash(seed + i * 5)]);
  }
  for (const [x, y, z, r] of lumps) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.deleteAttribute('uv');
    g.translate(x, y, z);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false)!;
  // Normals from the crown's middle, so the light rolls over the whole cluster; shade darker low and inside.
  const p = merged.getAttribute('position') as THREE.BufferAttribute;
  const nor = new Float32Array(p.count * 3);
  const cols = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let j = 0; j < p.count; j++) {
    v.set(p.getX(j), p.getY(j) - 0.55, p.getZ(j));
    const out = v.length() / 0.45;
    v.normalize();
    v.y += 0.2;
    v.normalize();
    nor.set([v.x, v.y, v.z], j * 3);
    const c = (0.45 + 0.6 * Math.min(1, p.getY(j) / 0.95)) * (0.75 + 0.3 * Math.min(1, out));
    cols.set([c, c, c], j * 3);
  }
  merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return merged;
}

/** A far conifer a unit tall: three stacked cones, ragged, darker low. */
function tieredPine(seed: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const r = 0.27 - i * 0.07;
    const h = 0.48 - i * 0.08;
    const g = new THREE.ConeGeometry(r, h, 8, 1);
    g.deleteAttribute('uv');
    g.translate(0, 0.2 + i * 0.25 + h / 2, 0);
    parts.push(g);
  }
  return lumpy(mergeGeometries(parts, false)!, seed, 1);
}

/** Rough up a crown and shade it darker underneath (vertex colours, no uv). */
function lumpy(g0: THREE.BufferGeometry, seed: number, wide: number): THREE.BufferGeometry {
  g0.deleteAttribute('uv');
  g0.deleteAttribute('normal');
  const g = mergeVertices(g0);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const cols = new Float32Array(p.count * 3);
  const box = new THREE.Box3().setFromBufferAttribute(p);
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j);
    const y = p.getY(j);
    const z = p.getZ(j);
    const n = 1 + 0.16 * Math.sin(x * 23 + seed) * Math.sin(y * 19 + seed * 2) * Math.sin(z * 21 + seed * 3);
    p.setXYZ(j, x * n * wide, y * (0.9 + 0.1 * n), z * n * wide);
    const u = (y - box.min.y) / Math.max(1e-3, box.max.y - box.min.y);
    const v = 0.55 + 0.55 * u;
    cols.set([v, v, v], j * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

/** Fade a far thing towards the scene's fog colour (on top of the fog itself): blue with distance. */
function hazed(mesh: THREE.Mesh, mat: THREE.MeshStandardMaterial, amt: number): void {
  if (amt <= 0) return;
  mesh.onBeforeRender = (_r, scene) => {
    const fog = scene.fog as THREE.Fog | THREE.FogExp2 | null;
    if (!fog) return;
    mat.color.setScalar(1 - amt);
    mat.emissive.copy(fog.color).multiplyScalar(amt * 0.85);
  };
}
