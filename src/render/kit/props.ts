import * as THREE from 'three';
import { type Surface, surface, uvWorld } from './surfaces';

// Shared props (2026-12-12, the user said yes to "props using the textures"): everyday things built from simple
// shapes but dressed in the real surfaces (kit/surfaces.ts), so a crate is wood with grain, a barrel has iron hoops,
// a rock is rock. Each stands on the ground at the group's origin, facing +z; sizes in person heights (scale = a
// person's height in the style's units). A prop can be recoloured: prop('crate', { scale, color: '#7A5A3A' }).

export const PROPS = [
  'crate', 'barrel', 'table', 'chair', 'bench', 'lamppost', 'fence', 'sign', 'rock', 'boulder', 'log', 'stump', 'cart',
  'ladder', 'shelf', 'door', 'well', 'tent', 'campfire', 'mailbox', 'trashcan', 'bucket', 'haybale', 'sack', 'chest',
  'pot', 'bed', 'desk', 'streetlight', 'hydrant', 'cone', 'pallet', 'pipe', 'tire', 'anvil', 'lantern',
] as const;
export type PropKind = (typeof PROPS)[number];

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

interface Kit {
  k: number;
  g: THREE.Group;
  box: (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => THREE.Mesh;
  cyl: (r0: number, r1: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg?: number, rx?: number, rz?: number) => THREE.Mesh;
  ball: (r: number, m: THREE.Material, x: number, y: number, z: number) => THREE.Mesh;
  mat: (s: Surface, color?: string, rough?: number, metal?: number) => THREE.MeshStandardMaterial;
  plain: (color: string, rough?: number, metal?: number, emissive?: string) => THREE.MeshStandardMaterial;
}

function kit(k: number): Kit {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x * k, y * k, z * k);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  return {
    k,
    g,
    box: (w, h, d, m, x, y, z, rx, ry, rz) => add(uvWorld(new THREE.BoxGeometry(w * k, h * k, d * k), 0.5 * k), m, x, y, z, rx, ry, rz),
    cyl: (r0, r1, h, m, x, y, z, seg = 16, rx = 0, rz = 0) => add(uvWorld(new THREE.CylinderGeometry(r1 * k, r0 * k, h * k, seg), 0.5 * k), m, x, y, z, rx, 0, rz),
    ball: (r, m, x, y, z) => add(new THREE.SphereGeometry(r * k, 16, 12), m, x, y, z),
    mat: (s, color, rough, metal) => surface(s, color, { rough, metal }),
    plain: (color, rough = 0.6, metal = 0, emissive) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(emissive ? { emissive, emissiveIntensity: 1.4 } : {}) }),
  };
}

/** A rock: an icosphere pushed out of round by noise, in the rock surface. */
function rockGeo(r: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, 3);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 2.3 / r + seed) * Math.sin(v.y * 2.9 / r + seed * 1.7) * Math.sin(v.z * 2.1 / r + seed * 2.3);
    const f = Math.sin(v.x * 7 / r + seed * 3) * Math.sin(v.z * 6 / r) * 0.05;
    v.multiplyScalar(1 + 0.22 * n + f);
    v.y = v.y > 0 ? v.y * 0.75 : v.y * 0.4;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return uvWorld(g, r * 1.5);
}

/** A prop, standing at the origin. color recolours its main surface. */
export function prop(kind: PropKind, o: { scale: number; color?: string; seed?: number; lit?: boolean }): THREE.Group {
  const K = kit(o.scale);
  const { box, cyl, ball, mat, plain } = K;
  const seed = o.seed ?? 1;
  const iron = mat('metal', '#3A3D42', 0.55, 0.8);
  switch (kind) {
    case 'crate': {
      const w = mat('planks', o.color ?? '#B08350');
      box(0.32, 0.32, 0.32, w, 0, 0.16, 0);
      const edge = mat('wood', '#8A6238');
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.04, 0.33, 0.04, edge, x * 0.145, 0.165, z * 0.145);
      box(0.33, 0.04, 0.04, edge, 0, 0.3, 0.145);
      box(0.33, 0.04, 0.04, edge, 0, 0.02, 0.145);
      break;
    }
    case 'barrel': {
      const w = mat('oak', o.color ?? '#8A5A32');
      cyl(0.12, 0.12, 0.38, w, 0, 0.19, 0, 18);
      cyl(0.135, 0.135, 0.18, w, 0, 0.19, 0, 18);
      for (const y of [0.05, 0.19, 0.33]) cyl(0.137, 0.137, 0.025, iron, 0, y, 0, 18);
      break;
    }
    case 'table': {
      const w = mat('wood', o.color ?? '#9A6A3C');
      box(0.7, 0.04, 0.42, w, 0, 0.42, 0);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.04, 0.4, 0.04, w, x * 0.31, 0.2, z * 0.17);
      break;
    }
    case 'chair': {
      const w = mat('wood', o.color ?? '#9A6A3C');
      box(0.24, 0.03, 0.24, w, 0, 0.25, 0);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.03, 0.25, 0.03, w, x * 0.1, 0.125, z * 0.1);
      box(0.24, 0.28, 0.03, w, 0, 0.4, -0.105);
      break;
    }
    case 'bench': {
      const w = mat('oldwood', o.color ?? '#A07A52');
      for (let i = 0; i < 3; i++) box(0.9, 0.025, 0.06, w, 0, 0.25, -0.07 + i * 0.07);
      for (let i = 0; i < 2; i++) box(0.9, 0.06, 0.025, w, 0, 0.36 + i * 0.08, -0.12, -0.15);
      for (const x of [-0.38, 0.38]) {
        box(0.04, 0.25, 0.2, iron, x, 0.125, 0);
        box(0.04, 0.22, 0.03, iron, x, 0.38, -0.12, -0.15);
      }
      break;
    }
    case 'lamppost':
    case 'streetlight': {
      const pole = plain(o.color ?? '#2B2E33', 0.45, 0.7);
      cyl(0.03, 0.04, kind === 'lamppost' ? 1.0 : 1.5, pole, 0, kind === 'lamppost' ? 0.5 : 0.75, 0, 10);
      cyl(0.07, 0.08, 0.05, pole, 0, 0.02, 0, 12);
      const top = kind === 'lamppost' ? 1.0 : 1.5;
      const glow = plain('#FFE7A8', 0.3, 0, o.lit ? '#FFD27A' : undefined);
      if (kind === 'lamppost') {
        box(0.12, 0.16, 0.12, glow, 0, top + 0.08, 0);
        cyl(0.0, 0.1, 0.06, pole, 0, top + 0.19, 0, 4);
      } else {
        box(0.3, 0.03, 0.03, pole, 0.15, top, 0);
        box(0.16, 0.04, 0.08, glow, 0.3, top - 0.02, 0);
      }
      if (o.lit) {
        const l = new THREE.PointLight('#FFD9A0', 6, 3 * o.scale, 1.6);
        l.position.set(kind === 'lamppost' ? 0 : 0.3 * o.scale, (top + 0.05) * o.scale, 0);
        K.g.add(l);
      }
      break;
    }
    case 'fence': {
      const w = mat('painted', o.color ?? '#EDE7DA');
      for (let i = 0; i < 5; i++) {
        box(0.05, 0.3, 0.025, w, -0.4 + i * 0.2, 0.15, 0);
        box(0.05, 0.05, 0.025, w, -0.4 + i * 0.2, 0.31, 0, 0, 0, Math.PI / 4);
      }
      for (const y of [0.09, 0.22]) box(0.9, 0.04, 0.02, w, 0, y, -0.02);
      break;
    }
    case 'sign': {
      const w = mat('oldwood', o.color ?? '#A88458');
      box(0.04, 0.55, 0.04, w, 0, 0.275, 0);
      box(0.36, 0.2, 0.025, w, 0, 0.45, 0.025);
      break;
    }
    case 'rock':
    case 'boulder': {
      const r = kind === 'rock' ? 0.12 : 0.45;
      const m = new THREE.Mesh(rockGeo(r * o.scale, seed), mat('rock', o.color ?? '#8C877F'));
      m.position.y = r * 0.25 * o.scale;
      m.rotation.y = hash(seed) * 6.28;
      m.castShadow = m.receiveShadow = true;
      K.g.add(m);
      break;
    }
    case 'log': {
      const b = mat('bark', o.color ?? '#6B4A2E');
      cyl(0.08, 0.08, 0.7, b, 0, 0.08, 0, 12, 0, Math.PI / 2);
      for (const x of [-0.35, 0.35]) cyl(0.075, 0.075, 0.01, plain('#C9A57A', 0.9), x, 0.08, 0, 12, 0, Math.PI / 2);
      break;
    }
    case 'stump': {
      cyl(0.12, 0.1, 0.16, mat('bark', o.color ?? '#6B4A2E'), 0, 0.08, 0, 12);
      cyl(0.1, 0.1, 0.01, plain('#C9A57A', 0.9), 0, 0.165, 0, 12);
      break;
    }
    case 'cart': {
      const w = mat('oldwood', o.color ?? '#9A7A52');
      box(0.6, 0.04, 0.36, w, 0, 0.24, 0);
      for (const z of [-0.17, 0.17]) box(0.6, 0.12, 0.02, w, 0, 0.32, z);
      box(0.02, 0.12, 0.36, w, -0.3, 0.32, 0);
      for (const z of [-0.2, 0.2]) {
        cyl(0.16, 0.16, 0.03, mat('wood', '#6E4E2E'), 0.05, 0.16, z, 14, Math.PI / 2);
        cyl(0.04, 0.04, 0.05, iron, 0.05, 0.16, z, 8, Math.PI / 2);
      }
      for (const z of [-0.08, 0.08]) box(0.4, 0.025, 0.025, w, 0.5, 0.25, z, 0, 0, 0.15);
      break;
    }
    case 'ladder': {
      const w = mat('wood', o.color ?? '#A07A4A');
      for (const x of [-0.1, 0.1]) box(0.03, 1.1, 0.03, w, x, 0.55, 0);
      for (let i = 0; i < 6; i++) box(0.2, 0.025, 0.025, w, 0, 0.12 + i * 0.17, 0);
      K.g.rotation.x = -0.18;
      break;
    }
    case 'shelf': {
      const w = mat('wood', o.color ?? '#8E6440');
      for (const x of [-0.3, 0.3]) box(0.03, 0.9, 0.22, w, x, 0.45, 0);
      for (let i = 0; i < 4; i++) box(0.6, 0.025, 0.22, w, 0, 0.05 + i * 0.27, 0);
      box(0.6, 0.9, 0.015, w, 0, 0.45, -0.105);
      break;
    }
    case 'door': {
      const w = mat('painted', o.color ?? '#7A3E2E');
      box(0.42, 0.95, 0.04, w, 0, 0.475, 0);
      for (const y of [0.25, 0.7]) box(0.32, 0.3, 0.01, mat('painted', o.color ?? '#7A3E2E'), 0, y, 0.025);
      ball(0.025, plain('#D9B65A', 0.3, 0.9), 0.15, 0.48, 0.04);
      break;
    }
    case 'well': {
      const s = mat('stone', o.color ?? '#A39C90');
      cyl(0.3, 0.3, 0.3, s, 0, 0.15, 0, 18);
      cyl(0.24, 0.24, 0.31, plain('#1A1A1A', 1), 0, 0.16, 0, 18);
      const w = mat('oldwood', '#8A6A48');
      for (const x of [-0.28, 0.28]) box(0.04, 0.6, 0.04, w, x, 0.55, 0);
      box(0.7, 0.04, 0.4, mat('clayroof', '#9A4A32'), 0, 0.88, 0, 0, 0, 0);
      cyl(0.025, 0.025, 0.56, w, 0, 0.7, 0, 8, 0, Math.PI / 2);
      break;
    }
    case 'tent': {
      const c = mat('fabric', o.color ?? '#C2A266');
      const geo = new THREE.ConeGeometry(0.55 * o.scale, 0.6 * o.scale, 4, 1, true);
      geo.rotateY(Math.PI / 4);
      const m = new THREE.Mesh(uvWorld(geo, 0.5 * o.scale), c);
      m.material.side = THREE.DoubleSide;
      m.position.y = 0.3 * o.scale;
      m.castShadow = m.receiveShadow = true;
      K.g.add(m);
      break;
    }
    case 'campfire': {
      const st = mat('rock', '#7E7870');
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const r = new THREE.Mesh(rockGeo(0.05 * o.scale, seed + i), st);
        r.position.set(Math.cos(a) * 0.18 * o.scale, 0.02 * o.scale, Math.sin(a) * 0.18 * o.scale);
        r.castShadow = true;
        K.g.add(r);
      }
      const b = mat('bark', '#5A3E26');
      for (let i = 0; i < 4; i++) cyl(0.025, 0.025, 0.3, b, 0, 0.06, 0, 8, 0.9, 0).rotation.set(1.2, (i * Math.PI) / 2, 0, 'YXZ');
      // Light it with kit/fx makeFire at the group's position.
      break;
    }
    case 'mailbox': {
      box(0.03, 0.32, 0.03, mat('wood', '#7A5A3A'), 0, 0.16, 0);
      const m = plain(o.color ?? '#2F5E9E', 0.4, 0.5);
      box(0.1, 0.09, 0.18, m, 0, 0.36, 0);
      cyl(0.05, 0.05, 0.18, m, 0, 0.405, 0, 12, Math.PI / 2);
      box(0.01, 0.06, 0.02, plain('#D8402E'), 0.055, 0.42, -0.05);
      break;
    }
    case 'trashcan': {
      const m = mat('corrugated', o.color ?? '#6E767C', 0.5, 0.6);
      cyl(0.11, 0.12, 0.34, m, 0, 0.17, 0, 16);
      cyl(0.125, 0.125, 0.03, plain('#5A6066', 0.4, 0.7), 0, 0.35, 0, 16);
      box(0.06, 0.02, 0.02, plain('#5A6066', 0.4, 0.7), 0, 0.375, 0);
      break;
    }
    case 'bucket': {
      cyl(0.07, 0.085, 0.13, mat('metal', o.color ?? '#9AA0A6', 0.45, 0.8), 0, 0.065, 0, 14);
      break;
    }
    case 'haybale': {
      cyl(0.18, 0.18, 0.32, mat('thatch', o.color ?? '#D9B868'), 0, 0.18, 0, 16, 0, Math.PI / 2);
      break;
    }
    case 'sack': {
      const m = mat('denim', o.color ?? '#C9B38A');
      const s = ball(0.13, m, 0, 0.12, 0);
      s.scale.set(1, 1.2, 0.85);
      cyl(0.03, 0.05, 0.06, m, 0, 0.27, 0, 8);
      break;
    }
    case 'chest': {
      const w = mat('darkwood', o.color ?? '#6A4A2E');
      box(0.4, 0.2, 0.26, w, 0, 0.1, 0);
      cyl(0.13, 0.13, 0.4, w, 0, 0.2, 0, 16, 0, Math.PI / 2).scale.set(1, 1, 0.55);
      const gold = plain('#D9B65A', 0.3, 0.9);
      for (const x of [-0.15, 0.15]) box(0.03, 0.34, 0.27, gold, x, 0.17, 0);
      box(0.06, 0.07, 0.02, gold, 0, 0.19, 0.135);
      break;
    }
    case 'pot': {
      const m = mat('clayroof', o.color ?? '#B5583A');
      const pts = [0.0, 0.07, 0.11, 0.12, 0.1, 0.07, 0.08].map((r, i) => new THREE.Vector2(r * o.scale, i * 0.04 * o.scale));
      const geo = new THREE.LatheGeometry(pts, 18);
      const p = new THREE.Mesh(uvWorld(geo, 0.3 * o.scale), m);
      p.castShadow = p.receiveShadow = true;
      K.g.add(p);
      break;
    }
    case 'bed': {
      const w = mat('wood', o.color ?? '#8E6440');
      box(0.55, 0.18, 1.0, w, 0, 0.09, 0);
      box(0.53, 0.08, 0.96, mat('fabric', '#F2EEE6'), 0, 0.22, 0);
      box(0.53, 0.05, 0.6, mat('velvet', '#3D5A80'), 0, 0.27, 0.17);
      box(0.4, 0.06, 0.18, mat('fabric', '#FFFFFF'), 0, 0.29, -0.36);
      box(0.55, 0.4, 0.04, w, 0, 0.2, -0.5);
      break;
    }
    case 'desk': {
      const w = mat('oak', o.color ?? '#A27A4E');
      box(0.8, 0.04, 0.45, w, 0, 0.42, 0);
      box(0.3, 0.4, 0.43, w, 0.24, 0.2, 0);
      for (const z of [-0.18, 0.18]) box(0.04, 0.4, 0.04, w, -0.37, 0.2, z);
      for (let i = 0; i < 3; i++) box(0.26, 0.1, 0.01, mat('oak', '#8E6440'), 0.24, 0.07 + i * 0.13, 0.22);
      break;
    }
    case 'hydrant': {
      const m = plain(o.color ?? '#C8322B', 0.45, 0.3);
      cyl(0.07, 0.07, 0.3, m, 0, 0.15, 0, 14);
      ball(0.07, m, 0, 0.3, 0);
      for (const s of [-1, 1]) cyl(0.03, 0.03, 0.06, m, s * 0.08, 0.2, 0, 10, 0, Math.PI / 2);
      break;
    }
    case 'cone': {
      cyl(0.09, 0.01, 0.28, plain(o.color ?? '#F2652A', 0.5), 0, 0.15, 0, 16);
      cyl(0.06, 0.04, 0.05, plain('#F2F2F2', 0.5), 0, 0.16, 0, 16);
      box(0.2, 0.015, 0.2, plain(o.color ?? '#F2652A', 0.5), 0, 0.008, 0);
      break;
    }
    case 'pallet': {
      const w = mat('plywood', o.color ?? '#C9A877');
      for (let i = 0; i < 5; i++) box(0.12, 0.02, 0.6, w, -0.26 + i * 0.13, 0.12, 0);
      for (const z of [-0.26, 0, 0.26]) box(0.66, 0.1, 0.08, w, 0, 0.05, z);
      break;
    }
    case 'pipe': {
      cyl(0.08, 0.08, 1.0, mat('rust', o.color ?? '#8A4B2A', 0.7, 0.5), 0, 0.08, 0, 16, 0, Math.PI / 2);
      break;
    }
    case 'tire': {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.13 * o.scale, 0.055 * o.scale, 12, 24), mat('rubber', o.color ?? '#2A2B2E'));
      t.rotation.x = Math.PI / 2;
      t.position.y = 0.055 * o.scale;
      t.castShadow = t.receiveShadow = true;
      K.g.add(t);
      break;
    }
    case 'anvil': {
      const m = mat('metal', o.color ?? '#3A3D42', 0.45, 0.85);
      box(0.12, 0.12, 0.12, mat('bark', '#6B4A2E'), 0, 0.06, 0);
      box(0.08, 0.06, 0.08, m, 0, 0.15, 0);
      box(0.24, 0.06, 0.1, m, 0.02, 0.21, 0);
      cyl(0.0, 0.05, 0.1, m, -0.14, 0.21, 0, 8, 0, Math.PI / 2);
      break;
    }
    case 'lantern': {
      const m = plain(o.color ?? '#2B2E33', 0.45, 0.7);
      box(0.1, 0.02, 0.1, m, 0, 0.01, 0);
      box(0.1, 0.02, 0.1, m, 0, 0.17, 0);
      cyl(0.04, 0.04, 0.14, plain('#FFE7A8', 0.2, 0, o.lit === false ? undefined : '#FFC46A'), 0, 0.09, 0, 10);
      cyl(0.0, 0.06, 0.05, m, 0, 0.2, 0, 4);
      if (o.lit !== false) {
        const l = new THREE.PointLight('#FFC46A', 3, 2 * o.scale, 1.6);
        l.position.set(0, 0.09 * o.scale, 0);
        K.g.add(l);
      }
      break;
    }
  }
  K.g.userData.prop = kind;
  return K.g;
}
