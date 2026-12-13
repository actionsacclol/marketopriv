import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface, uvWorld } from './surfaces';

// Shared plants (2026-12-12, the user said yes to "grass that sways and real-looking trees and bushes"): a grass
// field of single blades that bend in the wind, trees (round oak, pine, birch, palm) with soft lumpy crowns that
// rock gently, bushes and flower patches. Lit by the scene like everything else, with shadows. One wind for every
// plant: setWind(t) once a frame. Sizes are in person heights (scale = a person's height in the style's units).

const wind = { value: 0 };
const gust = { value: 1 };
/** Once a frame: the time (and how windy, 1 = a breeze, 3 = a storm). */
export function setWind(t: number, strength = 1): void {
  wind.value = t;
  gust.value = strength;
}

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A standard material that bends in the wind: the higher a vertex (local y over `tall`), the more it moves. */
function windy(m: THREE.MeshStandardMaterial, tall: number, amp: number, instanced: boolean): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.windT = wind;
    sh.uniforms.windG = gust;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windT; uniform float windG;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          ${instanced ? 'vec4 base = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); mat3 R = mat3(instanceMatrix);' : 'vec4 base = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); mat3 R = mat3(1.0);'}
          float hgt = clamp(position.y / ${tall.toFixed(4)}, 0.0, 1.5);
          float w = sin(windT * 1.6 + base.x * 0.35 + base.z * 0.21) * 0.6 + sin(windT * 2.7 + base.x * 0.9 - base.z * 0.5) * 0.3 + sin(windT * 0.45 + base.z * 0.1) * 0.5;
          vec3 dirW = vec3(1.0, 0.0, 0.35) * w * windG * ${amp.toFixed(4)} * hgt * hgt;
          // Into the instance's own turn, so every blade leans the same way in the world.
          vec3 loc = transpose(R) * dirW;
          float ls = max(length(R[0]), 1e-4);
          transformed += loc / (ls * ls);
        }`,
      );
  };
  m.customProgramCacheKey = () => `windy${tall}|${amp}|${instanced}`;
  return m;
}

// ── Leaf sprays ──────────────────────────────────────────────────────────────
// A crown is made of many small cards, each a painted spray of leaves (or a pine twig) cut out by its alpha. Their
// normals point out of the crown as if it were one soft ball, so the light falls across the whole crown the way it
// does on a real tree, while the edges stay leafy.
const sprays: Partial<Record<'leaf' | 'needle', THREE.CanvasTexture>> = {};
function sprayTexture(kind: 'leaf' | 'needle'): THREE.CanvasTexture {
  const have = sprays[kind];
  if (have) return have;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let n = 1;
  const rnd = (): number => hash(n++ * 1.37 + (kind === 'leaf' ? 0 : 50));
  if (kind === 'leaf') {
    // Twigs from the middle, then leaves round them, lighter ones last (on top).
    g.strokeStyle = 'rgb(70,70,70)';
    g.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const a = rnd() * Math.PI * 2;
      g.beginPath();
      g.moveTo(S / 2, S / 2);
      g.lineTo(S / 2 + Math.cos(a) * S * 0.3, S / 2 + Math.sin(a) * S * 0.3);
      g.stroke();
    }
    const leaves: Array<[number, number, number, number, number]> = [];
    for (let i = 0; i < 110; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * S * 0.36;
      const len = S * (0.075 + 0.05 * rnd());
      leaves.push([S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, a + (rnd() - 0.5) * 1.6, len, 140 + 115 * rnd()]);
    }
    leaves.sort((p, q) => p[4] - q[4]);
    for (const [x, y, a, len, v] of leaves) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      const w = len * 0.42;
      g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
      g.beginPath();
      g.moveTo(-len * 0.15, 0);
      g.quadraticCurveTo(len * 0.35, -w, len, 0);
      g.quadraticCurveTo(len * 0.35, w, -len * 0.15, 0);
      g.fill();
      // The midrib.
      g.strokeStyle = `rgba(60,60,60,0.35)`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(len * 0.85, 0);
      g.stroke();
      g.restore();
    }
  } else {
    // A pine twig lying along the card (base on the left, tip on the right) with needles both sides.
    const twig = (x0: number, y0: number, x1: number, y1: number, nd: number, len: number): void => {
      g.strokeStyle = 'rgb(80,70,60)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      const a = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < nd; i++) {
        const u = i / nd;
        const x = x0 + (x1 - x0) * u;
        const y = y0 + (y1 - y0) * u;
        const l = len * (1 - u * 0.55) * (0.8 + 0.4 * rnd());
        for (const side of [-1, 1]) {
          const b = a + side * (0.75 + 0.3 * rnd());
          const v = 120 + 120 * rnd();
          g.strokeStyle = `rgb(${v | 0},${v | 0},${v | 0})`;
          g.lineWidth = 3.4;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
          g.stroke();
        }
      }
    };
    twig(S * 0.02, S * 0.5, S * 0.97, S * 0.5, 90, S * 0.24);
    for (let i = 0; i < 9; i++) {
      const u = 0.12 + i * 0.09;
      const side = i % 2 ? 1 : -1;
      twig(S * u, S * 0.5, S * (u + 0.22), S * (0.5 + side * 0.3), 30, S * 0.15);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  sprays[kind] = tex;
  return tex;
}

/** The leaf-card material: cut out by the spray's alpha, swaying, and lit the same on both faces. */
function foliageMat(kind: 'leaf' | 'needle', tall: number, amp: number): THREE.MeshStandardMaterial {
  const m = windy(new THREE.MeshStandardMaterial({ map: sprayTexture(kind), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.82 }), tall, amp, false);
  const wind = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    wind(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/, ''));
  };
  m.customProgramCacheKey = () => `foliage${kind}|${tall}|${amp}`;
  return m;
}

interface Clump {
  c: THREE.Vector3;
  r: number;
  n: number;
}
/** Leaf cards over a set of clumps: round normals from the crown's middle, darker inside and underneath. */
function leafCards(clumps: Clump[], mid: THREE.Vector3, squash: THREE.Vector3, col: THREE.Color, seed: number, card: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];
  let lo = Infinity;
  let hi = -Infinity;
  for (const cl of clumps) {
    lo = Math.min(lo, cl.c.y - cl.r);
    hi = Math.max(hi, cl.c.y + cl.r);
  }
  const p = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const t = new THREE.Vector3();
  const b = new THREE.Vector3();
  const v = new THREE.Vector3();
  const cc = new THREE.Color();
  let q = 0;
  clumps.forEach((cl, ci) => {
    for (let i = 0; i < cl.n; i++) {
      const h = (j: number): number => hash(seed * 7.1 + ci * 131 + i * 3.7 + j * 17.3);
      // A point in the clump, mostly near its skin.
      const th = h(1) * Math.PI * 2;
      const ph = Math.acos(2 * h(2) - 1);
      const rr = cl.r * (0.45 + 0.55 * Math.sqrt(h(3)));
      p.set(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.85, Math.sin(ph) * Math.sin(th)).multiplyScalar(rr).add(cl.c);
      // The card faces out of the crown, turned at random about that.
      nrm.copy(p).sub(mid).divide(squash).normalize();
      nrm.x += (h(4) - 0.5) * 1.2;
      nrm.y += (h(5) - 0.5) * 1.2;
      nrm.z += (h(6) - 0.5) * 1.2;
      nrm.normalize();
      t.set(0, 1, 0).cross(nrm);
      if (t.lengthSq() < 1e-4) t.set(1, 0, 0);
      t.normalize();
      b.copy(nrm).cross(t).normalize();
      const roll = h(7) * Math.PI * 2;
      const tt = t.clone().multiplyScalar(Math.cos(roll)).addScaledVector(b, Math.sin(roll));
      const bb = nrm.clone().cross(tt);
      const sz = card * cl.r * (0.8 + 0.45 * h(8));
      // Shade: dark inside and underneath, light on top and at the skin.
      const up = (p.y - lo) / Math.max(1e-3, hi - lo);
      const skin = rr / cl.r;
      const shade = (0.5 + 0.5 * up) * (0.7 + 0.35 * skin) * (0.9 + 0.2 * h(9));
      cc.copy(col).offsetHSL((h(10) - 0.5) * 0.04, (h(11) - 0.5) * 0.08, 0).multiplyScalar(shade);
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        v.copy(p).addScaledVector(tt, su * sz * 0.5).addScaledVector(bb, sv * sz * 0.5);
        pos.push(v.x, v.y, v.z);
        // Each corner's normal from the crown's middle (squashed like the crown), tipped a little up.
        const nn = v.clone().sub(mid).divide(squash).normalize();
        nn.y += 0.25;
        nn.normalize();
        nor.push(nn.x, nn.y, nn.z);
        uv.push((su + 1) / 2, (sv + 1) / 2);
        cols.push(cc.r, cc.g, cc.b);
      }
      idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
      q += 4;
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  return geo;
}

// ── Grass ──────────────────────────────────────────────────────────────────
export interface GrassOpts {
  /** The patch: centre and size (world units). */
  x: number;
  z: number;
  w: number;
  d: number;
  /** Blades per square person height. */
  density?: number;
  /** Ground height under it, and its look. */
  y?: number;
  color?: string;
  tip?: string;
  /** Blade height, person heights. */
  height?: number;
  /** Leave holes: places (x, z, radius) where nothing grows (paths, a house). */
  holes?: Array<[number, number, number]>;
  /** Mown patches (x, z, radius) where the grass is short: where people stand, so it never hides their legs. */
  mown?: Array<[number, number, number]>;
  /** Rectangles (x0, z0, x1, z1) where nothing grows (a paved square). */
  rects?: Array<[number, number, number, number]>;
  seed?: number;
}

/** A field of grass blades. Keep it to what the camera sees: blades are cheap but not free (~60k is fine). */
export function makeGrass(o: GrassOpts & { scale: number }): THREE.InstancedMesh {
  const k = o.scale;
  const h = (o.height ?? 0.075) * k;
  // One blade: tapered, a little curved, two sided.
  const blade = new THREE.BufferGeometry();
  const bw = 0.012 * k;
  const pts = [-bw, 0, 0, bw, 0, 0, -bw * 0.7, h * 0.45, h * 0.04, bw * 0.7, h * 0.45, h * 0.04, -bw * 0.25, h * 0.8, h * 0.12, bw * 0.25, h * 0.8, h * 0.12, 0, h, h * 0.22];
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  blade.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 0.45, 1, 0.45, 0, 0.8, 1, 0.8, 0.5, 1], 2));
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
  blade.computeVertexNormals();
  const per = (o.density ?? 420) / (k * k);
  const n = Math.min(90000, Math.round(o.w * o.d * per));
  const mat = windy(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide }), h, 0.35 * k, true);
  // Darker at the root, lighter at the tip.
  const old = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    old.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTip;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvTip = uv.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTip;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.45, 1.15, vTip);');
  };
  mat.customProgramCacheKey = () => `grass${h}`;
  const mesh = new THREE.InstancedMesh(blade, mat, n);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  const base = new THREE.Color(o.color ?? '#4E8F3A');
  const tip = new THREE.Color(o.tip ?? '#9CC95A');
  const c = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  let placed = 0;
  const seed = (o.seed ?? 1) * 13.7;
  for (let i = 0; i < n * 2 && placed < n; i++) {
    const x = o.x + (hash(i * 1.1 + seed) - 0.5) * o.w;
    const z = o.z + (hash(i * 2.3 + seed) - 0.5) * o.d;
    if (o.holes?.some(([hx, hz, r]) => (x - hx) ** 2 + (z - hz) ** 2 < r * r)) continue;
    if (o.rects?.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) continue;
    // Clumps: some places grow taller and denser.
    const clump = 0.5 + 0.5 * Math.sin(x * 0.7 / k + Math.sin(z * 0.5 / k) * 2) * Math.cos(z * 0.6 / k);
    let sc = 0.55 + 0.7 * hash(i * 3.7 + seed) * (0.6 + 0.6 * clump);
    for (const [mx, mz, r] of o.mown ?? []) {
      const d = Math.sqrt((x - mx) ** 2 + (z - mz) ** 2) / r;
      if (d < 1) sc *= 0.3 + 0.7 * d * d;
    }
    e.set((hash(i * 5.1) - 0.5) * 0.35, hash(i * 4.9 + seed) * Math.PI * 2, (hash(i * 6.3) - 0.5) * 0.35);
    q.setFromEuler(e);
    m4.compose(v.set(x, o.y ?? 0, z), q, s.set(sc, sc, sc));
    mesh.setMatrixAt(placed, m4);
    c.copy(base).lerp(tip, hash(i * 7.9 + seed) * 0.6 + clump * 0.3).multiplyScalar(0.85 + 0.3 * hash(i * 8.3));
    mesh.setColorAt(placed, c);
    placed++;
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

// ── Trees and bushes ──────────────────────────────────────────────────────
export type TreeKind = 'oak' | 'pine' | 'birch' | 'palm' | 'bush' | 'dead';

/** A lumpy ball: an icosphere pushed in and out by noise, coloured lighter on top. */
function blob(r: number, seed: number, color: THREE.Color, detail = 3): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(r, detail);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const g = mergeVertices(raw);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const cols = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = Math.sin(x * 3.1 / r + seed) * Math.sin(y * 2.7 / r + seed * 2) * Math.sin(z * 3.3 / r + seed * 3);
    const k = 1 + 0.16 * n + 0.06 * Math.sin((x + z) * 9 / r + seed);
    p.setXYZ(i, x * k, y * k * 0.92, z * k);
    c.copy(color).multiplyScalar(0.72 + 0.45 * ((y / r) * 0.5 + 0.5) + 0.12 * n);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return g;
}

const LEAF: Record<TreeKind, string[]> = {
  oak: ['#3F8A3A', '#4F9A40', '#5BA84A', '#3A7D3C'],
  pine: ['#24553A', '#2C6342', '#1F4C34'],
  birch: ['#7DB84E', '#8CC25A', '#6FAA48'],
  palm: ['#4A9A3A', '#5BAA42'],
  bush: ['#3E7F36', '#4C8E3E', '#5A9C46'],
  dead: ['#5A4A3A'],
};

export interface TreeOpts {
  scale: number;
  seed?: number;
  /** Crown colour (autumn: '#D9822B'), trunk colour. */
  leaf?: string;
  bark?: string;
  /** Height in person heights. */
  height?: number;
}

/** A tree (or a bush) standing at the group's origin. Add it, place it, turn it. */
export function makeTree(kind: TreeKind, o: TreeOpts): THREE.Group {
  const k = o.scale;
  const seed = (o.seed ?? 1) * 3.7;
  const H = (o.height ?? { oak: 2.6, pine: 3.4, birch: 3, palm: 3.2, bush: 0.55, dead: 2.4 }[kind]) * k;
  const g = new THREE.Group();
  const leafCol = new THREE.Color(o.leaf ?? LEAF[kind][Math.floor(hash(seed) * LEAF[kind].length)]);
  const barkMat = surface('bark', o.bark ?? (kind === 'birch' ? '#E8E4DA' : kind === 'dead' ? '#6A5A4A' : '#6B4A2E'));
  const leafMat = (tall: number): THREE.MeshStandardMaterial => windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, flatShading: false }), tall, 0.06 * k, false);
  const trunk = (r0: number, r1: number, h: number, lean = 0): THREE.Mesh => {
    const geo = new THREE.CylinderGeometry(r1, r0, h, 9, 4);
    geo.translate(0, h / 2, 0);
    // A little bend and lean.
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / h;
      p.setX(i, p.getX(i) + Math.sin(y * 2.5 + seed) * 0.04 * h * y + lean * y * y * h);
    }
    geo.computeVertexNormals();
    uvWorld(geo, 0.6 * k);
    const m = new THREE.Mesh(geo, barkMat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const crown = (parts: THREE.BufferGeometry[], tall: number): void => {
    const geo = mergeGeometries(parts, false);
    if (!geo) return;
    const m = new THREE.Mesh(geo, leafMat(tall));
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };
  const cardMesh = (geo: THREE.BufferGeometry, kindT: 'leaf' | 'needle', tall: number): void => {
    const m = new THREE.Mesh(geo, foliageMat(kindT, tall, 0.06 * k));
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };
  if (kind === 'oak' || kind === 'birch') {
    const birch = kind === 'birch';
    const tH = H * (birch ? 0.55 : 0.42);
    g.add(trunk(0.11 * k * (birch ? 0.7 : 1), 0.06 * k, tH + H * 0.12));
    const R = H * (birch ? 0.21 : 0.3);
    const cy = tH + R * (birch ? 1.15 : 0.8);
    // Boughs: from the top of the trunk up and out into the crown.
    for (let i = 0; i < (birch ? 3 : 4); i++) {
      const a = (i / 4) * Math.PI * 2 + hash(seed + i * 9) * 1.2;
      const bough = trunk(0.05 * k, 0.025 * k, R * (birch ? 1.1 : 1.25));
      bough.position.y = tH * 0.92;
      bough.rotation.set(0, a, birch ? 0.45 : 0.85, 'YXZ');
      g.add(bough);
    }
    const clumps: Clump[] = [];
    const n = birch ? 6 : 8;
    for (let i = 0; i < n; i++) {
      const a = hash(seed + i) * Math.PI * 2;
      const d = i === 0 ? 0 : R * (0.5 + 0.35 * hash(seed + i * 2));
      const r = R * (i === 0 ? 0.95 : 0.55 + 0.3 * hash(seed + i * 3));
      const y = cy + (i === 0 ? 0 : (hash(seed + i * 4) - 0.35) * R * (birch ? 1.5 : 0.9));
      clumps.push({ c: new THREE.Vector3(Math.cos(a) * d, y, Math.sin(a) * d), r, n: i === 0 ? 46 : 30 });
    }
    // A dark core so the sky never shows through the middle.
    const core: THREE.BufferGeometry[] = clumps.map((cl, i) => {
      const b = blob(cl.r * 0.72, seed + i, leafCol.clone().multiplyScalar(0.42), 2);
      b.translate(cl.c.x, cl.c.y, cl.c.z);
      return b;
    });
    crown(core, H);
    const mid = new THREE.Vector3(0, cy, 0);
    cardMesh(leafCards(clumps, mid, new THREE.Vector3(1, birch ? 1.35 : 0.9, 1), leafCol, seed, birch ? 0.85 : 0.95), 'leaf', H);
  } else if (kind === 'pine') {
    g.add(trunk(0.09 * k, 0.04 * k, H * 0.8));
    // A dark inner cone, then tiers of needle branches drooping out from the trunk.
    const core: THREE.BufferGeometry[] = [];
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const u = i / tiers;
      const r = H * (0.13 - u * 0.09);
      const hh = H * 0.3;
      const cone = new THREE.ConeGeometry(r, hh, 8, 1);
      const pp = cone.getAttribute('position') as THREE.BufferAttribute;
      const cols = new Float32Array(pp.count * 3);
      const dark = leafCol.clone().multiplyScalar(0.3);
      for (let j = 0; j < pp.count; j++) cols.set([dark.r, dark.g, dark.b], j * 3);
      cone.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      cone.deleteAttribute('uv');
      cone.translate(0, H * 0.28 + u * H * 0.6 + hh / 2 - hh * 0.25, 0);
      core.push(cone);
    }
    crown(core, H);
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const cols: number[] = [];
    const idx: number[] = [];
    let q = 0;
    const rows = 13;
    const cc = new THREE.Color();
    for (let j = 0; j < rows; j++) {
      const u = j / (rows - 1);
      const y = H * (0.22 + u * 0.7);
      const len = H * (0.34 - u * 0.27) * (0.9 + 0.2 * hash(seed + j));
      const n = Math.max(7, Math.round(15 - u * 7));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + hash(seed + j * 13 + i) * 0.6 + j * 0.7;
        const ox = Math.cos(a);
        const oz = Math.sin(a);
        const droop = len * (0.3 + 0.15 * hash(seed + i * 5 + j));
        const w = len * 0.8;
        const px = -oz;
        const pz = ox;
        // Base (narrow, at the trunk) to tip (wide, out and down).
        const quad = [
          [ox * len * 0.05 - px * w * 0.15, y + len * 0.04, oz * len * 0.05 - pz * w * 0.15, 0, 0.35],
          [ox * len + 0 - px * w * 0.5, y - droop, oz * len - pz * w * 0.5, 1, 0],
          [ox * len + px * w * 0.5, y - droop, oz * len + pz * w * 0.5, 1, 1],
          [ox * len * 0.05 + px * w * 0.15, y + len * 0.04, oz * len * 0.05 + pz * w * 0.15, 0, 0.65],
        ];
        const shade = (0.55 + 0.5 * u) * (0.9 + 0.2 * hash(seed + i * 7 + j * 3));
        cc.copy(leafCol).offsetHSL(0, 0, (hash(seed + i + j * 9) - 0.5) * 0.04).multiplyScalar(shade);
        for (const [x, yy, z, uu, vv] of quad) {
          pos.push(x, yy, z);
          const nn = new THREE.Vector3(x, (yy - H * 0.55) * 0.35 + len * 0.6, z).normalize();
          nor.push(nn.x, nn.y, nn.z);
          uv.push(uu, vv);
          cols.push(cc.r, cc.g, cc.b);
        }
        idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
        q += 4;
      }
    }
    // The leader at the very top: two crossed cards standing up.
    for (const a of [0, Math.PI / 2]) {
      const ox = Math.cos(a) * H * 0.05;
      const oz = Math.sin(a) * H * 0.05;
      const quad = [
        [-ox, H * 0.84, -oz, 0, 0],
        [-ox * 0.15, H * 1.03, -oz * 0.15, 1, 0.42],
        [ox * 0.15, H * 1.03, oz * 0.15, 1, 0.58],
        [ox, H * 0.84, oz, 0, 1],
      ];
      cc.copy(leafCol).multiplyScalar(1.05);
      for (const [x, yy, z, uu, vv] of quad) {
        pos.push(x, yy, z);
        nor.push(0, 1, 0);
        uv.push(uu, vv);
        cols.push(cc.r, cc.g, cc.b);
      }
      idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
      q += 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.setIndex(idx);
    cardMesh(geo, 'needle', H);
  } else if (kind === 'palm') {
    const lean = 0.18;
    g.add(trunk(0.08 * k, 0.06 * k, H, lean));
    const top = new THREE.Vector3(lean * H, H, 0);
    const parts: THREE.BufferGeometry[] = [];
    const fronds = 9;
    for (let i = 0; i < fronds; i++) {
      const a = (i / fronds) * Math.PI * 2 + hash(seed + i);
      const L = H * (0.42 + 0.12 * hash(seed + i * 3));
      // A frond: a long leaf that arches out and droops, with a crease.
      const seg = 8;
      const pos: number[] = [];
      const cols: number[] = [];
      const idx: number[] = [];
      for (let s = 0; s <= seg; s++) {
        const u = s / seg;
        const w = Math.sin(u * Math.PI) * L * 0.16 + 0.01 * k;
        const out = u * L;
        const y = Math.sin(u * 1.6) * L * 0.25 - u * u * L * 0.55;
        const cx = Math.cos(a) * out;
        const cz = Math.sin(a) * out;
        const px = -Math.sin(a) * w;
        const pz = Math.cos(a) * w;
        pos.push(top.x + cx - px, top.y + y - w * 0.25, top.z + cz - pz, top.x + cx, top.y + y, top.z + cz, top.x + cx + px, top.y + y - w * 0.25, top.z + cz + pz);
        const c = leafCol.clone().multiplyScalar(0.8 + 0.35 * (1 - u));
        for (let r = 0; r < 3; r++) cols.push(c.r, c.g, c.b);
        if (s > 0) {
          const b = (s - 1) * 3;
          idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      parts.push(geo);
    }
    const geo = mergeGeometries(parts, false);
    if (geo) {
      const m = new THREE.Mesh(geo, windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), H, 0.08 * k, false));
      m.castShadow = true;
      g.add(m);
    }
    // Coconuts.
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.06 * k, 10, 8), new THREE.MeshStandardMaterial({ color: '#5A3E22', roughness: 0.7 }));
      c.position.set(top.x + Math.cos(i * 2.1) * 0.08 * k, top.y - 0.08 * k, Math.sin(i * 2.1) * 0.08 * k);
      c.castShadow = true;
      g.add(c);
    }
  } else if (kind === 'bush') {
    const clumps: Clump[] = [];
    const n = 4 + Math.floor(hash(seed) * 3);
    for (let i = 0; i < n; i++) {
      const a = hash(seed + i) * Math.PI * 2;
      const d = i === 0 ? 0 : H * 0.55;
      const r = H * (0.55 + 0.3 * hash(seed + i * 3));
      clumps.push({ c: new THREE.Vector3(Math.cos(a) * d, r * 0.7, Math.sin(a) * d), r, n: 22 });
    }
    crown(
      clumps.map((cl, i) => {
        const b = blob(cl.r * 0.75, seed + i, leafCol.clone().multiplyScalar(0.45), 1);
        b.translate(cl.c.x, cl.c.y, cl.c.z);
        return b;
      }),
      H * 2,
    );
    cardMesh(leafCards(clumps, new THREE.Vector3(0, H * 0.5, 0), new THREE.Vector3(1.3, 0.8, 1.3), leafCol, seed, 0.9), 'leaf', H * 2);
  } else {
    // A dead tree: a bare trunk and crooked branches.
    g.add(trunk(0.1 * k, 0.04 * k, H * 0.7));
    for (let i = 0; i < 5; i++) {
      const b = trunk(0.04 * k, 0.012 * k, H * (0.25 + 0.15 * hash(seed + i)));
      b.position.y = H * (0.35 + 0.08 * i);
      b.rotation.set(0.9 + hash(seed + i * 2) * 0.4, hash(seed + i * 3) * Math.PI * 2, 0, 'YXZ');
      g.add(b);
    }
  }
  return g;
}

// ── Flowers ───────────────────────────────────────────────────────────────
/** A patch of small flowers (stem + head), swaying like the grass. */
export function makeFlowers(o: { scale: number; x: number; z: number; w: number; d: number; y?: number; count?: number; colors?: string[]; seed?: number }): THREE.Group {
  const k = o.scale;
  const n = o.count ?? 120;
  const g = new THREE.Group();
  const stem = new THREE.CylinderGeometry(0.004 * k, 0.006 * k, 0.16 * k, 4);
  stem.translate(0, 0.08 * k, 0);
  const head = new THREE.IcosahedronGeometry(0.03 * k, 0);
  head.scale(1, 0.55, 1);
  head.translate(0, 0.165 * k, 0);
  const stems = new THREE.InstancedMesh(stem, windy(new THREE.MeshStandardMaterial({ color: '#3F7A2E', roughness: 0.8 }), 0.16 * k, 0.3 * k, true), n);
  const heads = new THREE.InstancedMesh(head, windy(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), 0.16 * k, 0.3 * k, true), n);
  const colors = (o.colors ?? ['#F7D94C', '#F2F2F2', '#E85D75', '#9B7BE0', '#F59E42']).map((c) => new THREE.Color(c));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const seed = (o.seed ?? 1) * 7.9;
  for (let i = 0; i < n; i++) {
    const sc = 0.7 + 0.6 * hash(i * 3.3 + seed);
    q.setFromEuler(new THREE.Euler((hash(i) - 0.5) * 0.3, hash(i * 2.2) * 6.28, (hash(i * 4.1) - 0.5) * 0.3));
    m4.compose(v.set(o.x + (hash(i * 1.7 + seed) - 0.5) * o.w, o.y ?? 0, o.z + (hash(i * 2.9 + seed) - 0.5) * o.d), q, s.set(sc, sc, sc));
    stems.setMatrixAt(i, m4);
    heads.setMatrixAt(i, m4);
    heads.setColorAt(i, colors[Math.floor(hash(i * 5.5 + seed) * colors.length)]);
  }
  stems.castShadow = heads.castShadow = true;
  g.add(stems, heads);
  return g;
}
