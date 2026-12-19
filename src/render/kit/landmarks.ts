import * as THREE from 'three';
import { type Surface, surface, uvWorld } from './surfaces';
import { HIST_BIG, HIST_HOMES, type HistBig, type HistHome, type TownLandmark } from '@shared/town';
import { histBig } from './histBig';
import { histHome } from './histHomes';

// Landmarks (2026-12-14, the user on a 2.5D video about the Ise shrine: "we invent props for most popular historical
// stuff, buildings and whatnot"; the shrine was two cabins on a lawn). The big things history stories are about,
// built from simple shapes in the kit's real surfaces, low-poly and warm like the rest of the world. Each stands on
// the ground at the group's origin and faces +z (the camera side). World units: a person is about 2.1 tall.
// A group may carry userData.tick(t) for what moves (a windmill's sails, a lantern's flame).

type Mat = THREE.Material;

export function maker(): {
  g: THREE.Group;
  box: (w: number, h: number, d: number, m: Mat, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => THREE.Mesh;
  cyl: (rb: number, rt: number, h: number, m: Mat, x: number, y: number, z: number, seg?: number, rx?: number, ry?: number, rz?: number) => THREE.Mesh;
  ball: (r: number, m: Mat, x: number, y: number, z: number, sx?: number, sy?: number, sz?: number) => THREE.Mesh;
  add: (geo: THREE.BufferGeometry, m: Mat, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => THREE.Mesh;
} {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: Mat, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  return {
    g,
    add,
    box: (w, h, d, m, x, y, z, rx, ry, rz) => add(uvWorld(new THREE.BoxGeometry(w, h, d), 1), m, x, y, z, rx, ry, rz),
    cyl: (rb, rt, h, m, x, y, z, seg = 16, rx, ry, rz) => add(uvWorld(new THREE.CylinderGeometry(rt, rb, h, seg), 1), m, x, y, z, rx, ry, rz),
    ball: (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const b = add(new THREE.SphereGeometry(r, 14, 10), m, x, y, z);
      b.scale.set(sx, sy, sz);
      return b;
    },
  };
}

export const S = (s: Surface, color?: string, rough?: number, metal?: number): THREE.MeshStandardMaterial => surface(s, color, { rough, metal });
export const P = (color: string, rough = 0.7, metal = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
export const glow = (color: string): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.4 });

/** A triangle w wide and h tall standing on y, d deep (a pediment, a gable end). */
export function prism(m: ReturnType<typeof maker>, w: number, h: number, d: number, mat: Mat, x: number, y: number, z: number): THREE.Mesh {
  const sh = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d / 2);
  return m.add(uvWorld(geo, 1), mat, x, y, z);
}

export const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const VERMILION = '#D2452B';
const ROOF_DARK = '#33383F';

/** A hipped roof: a four-sided pyramid squashed to w by d, its eaves out past the walls. */
export function hipRoof(m: ReturnType<typeof maker>, w: number, d: number, h: number, y: number, mat: Mat, z = 0): void {
  const r = Math.SQRT1_2;
  const mesh = m.add(new THREE.ConeGeometry(r, 1, 4, 1), mat, 0, y + h / 2, z, 0, Math.PI / 4, 0);
  mesh.scale.set(w, h, d);
  // The rotation turns the scale: put it back on the right axes.
  mesh.rotation.set(0, 0, 0);
  mesh.geometry.rotateY(Math.PI / 4);
}

/** A gabled roof running along x: two sloped planes meeting at the ridge. */
export function gable(m: ReturnType<typeof maker>, w: number, d: number, h: number, y: number, mat: Mat, z = 0, over = 0.6, ends?: Mat): void {
  if (ends) for (const s of [-1, 1]) prism(m, d, h, 0.2, ends, (s * w) / 2, y, z).rotation.y = Math.PI / 2;
  const half = d / 2 + over;
  const len = Math.hypot(half, h);
  const a = Math.atan2(h, half);
  for (const s of [-1, 1]) m.box(w + over * 2, 0.28, len, mat, 0, y + h / 2, z + (s * half) / 2, s * a, 0, 0);
}

function torii(): THREE.Group {
  const m = maker();
  const red = P(VERMILION, 0.55);
  const black = P('#1E1E22', 0.6);
  for (const s of [-1, 1]) {
    m.cyl(0.36, 0.3, 6.3, red, s * 2.8, 3.15, 0, 14);
    m.cyl(0.42, 0.42, 0.7, black, s * 2.8, 0.35, 0, 14);
  }
  m.box(6.9, 0.36, 0.36, red, 0, 5.15, 0);
  m.box(0.34, 0.9, 0.28, red, 0, 5.75, 0);
  m.box(8.0, 0.5, 0.62, red, 0, 6.35, 0);
  m.box(8.4, 0.26, 0.76, black, 0, 6.72, 0);
  // The ends of the top beam turn up.
  for (const s of [-1, 1]) m.box(1.2, 0.26, 0.76, black, s * 4.6, 6.86, 0, 0, 0, s * 0.28);
  return m.g;
}

function shrine(): THREE.Group {
  // A Shinto shrine hall the old way (Ise's own style): raised on posts, plain cypress, a thick thatched roof with
  // logs along the ridge and crossed boards at the gable ends, a fence of posts round it.
  const m = maker();
  const cypress = S('wood', '#C9A577');
  const dark = S('darkwood', '#6B4E33');
  const thatch = S('thatch', '#7A6A4E');
  const gold = P('#D9B24A', 0.35, 0.6);
  m.box(11, 0.5, 8, S('gravel', '#CFC8B8'), 0, 0.25, 0);
  for (const x of [-3.6, -1.2, 1.2, 3.6]) for (const z of [-2.2, 2.2]) m.cyl(0.24, 0.24, 2.0, cypress, x, 1.5, z, 10);
  m.box(8.4, 0.25, 5.4, cypress, 0, 2.5, 0);
  m.box(7.6, 3.2, 4.4, cypress, 0, 4.2, 0);
  for (const x of [-3.6, -1.2, 1.2, 3.6]) m.box(0.26, 3.2, 0.26, dark, x, 4.2, 2.22);
  m.box(1.6, 2.4, 0.1, dark, 0, 3.9, 2.24);
  for (const x of [-0.3, 0.3]) m.ball(0.08, gold, x, 3.9, 2.32);
  // Steps up to the door.
  for (let i = 0; i < 5; i++) m.box(2.0, 0.22, 0.5, cypress, 0, 0.6 + i * 0.42, 3.2 + (4 - i) * 0.42);
  // The veranda rail.
  m.box(8.6, 0.14, 0.14, cypress, 0, 3.2, 2.75);
  gable(m, 8.2, 4.4, 2.6, 5.8, thatch, 0, 1.1, cypress);
  m.box(9.2, 0.4, 0.5, dark, 0, 8.5, 0);
  // Katsuogi: short logs across the ridge.
  for (let i = 0; i < 8; i++) m.cyl(0.24, 0.24, 1.3, dark, -3.5 + i * 1.0, 8.85, 0, 10, Math.PI / 2, 0, 0);
  // Chigi: the crossed boards at each gable end.
  for (const s of [-1, 1]) for (const t of [-1, 1]) m.box(0.22, 2.6, 0.3, dark, s * 4.5 + t * 0.45, 9.0, 0, 0, 0, t * 0.5);
  // The fence of plain posts.
  const post = S('wood', '#B89268');
  for (let i = 0; i < 13; i++) for (const z of [-5.2]) m.box(0.2, 2.2, 0.2, post, -6 + i, 1.1, z);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) m.box(0.2, 2.2, 0.2, post, s * 6, 1.1, -5.2 + i * 1.1);
  for (const s of [-1, 1]) m.box(0.12, 0.12, 9, post, s * 6, 1.9, -0.8);
  m.box(12, 0.12, 0.12, post, 0, 1.9, -5.2);
  return m.g;
}

function pagoda(): THREE.Group {
  const m = maker();
  const wall = S('plaster', '#EFE7D8');
  const wood = P(VERMILION, 0.6);
  const roof = S('clayroof', ROOF_DARK);
  const gold = P('#D9B24A', 0.3, 0.7);
  m.box(7.6, 1.0, 7.6, S('stone', '#B8B0A2'), 0, 0.5, 0);
  let y = 1.0;
  for (let i = 0; i < 5; i++) {
    const w = 5.4 - i * 0.55;
    const h = i ? 1.9 : 2.5;
    m.box(w, h, w, wall, 0, y + h / 2, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(0.28, h, 0.28, wood, (sx * w) / 2, y + h / 2, (sz * w) / 2);
    m.box(w * 0.36, h * 0.62, 0.08, wood, 0, y + h * 0.36, w / 2 + 0.02);
    m.box(w + 0.3, 0.3, w + 0.3, wood, 0, y + h, 0);
    y += h;
    hipRoof(m, w + 3.4, w + 3.4, 1.05, y, roof);
    y += 0.45;
  }
  m.cyl(0.12, 0.08, 4.6, gold, 0, y + 2.3, 0, 8);
  for (let i = 0; i < 6; i++) m.cyl(0.42 - i * 0.03, 0.42 - i * 0.03, 0.1, gold, 0, y + 0.9 + i * 0.5, 0, 12);
  m.ball(0.3, gold, 0, y + 4.7, 0);
  return m.g;
}

function jcastle(): THREE.Group {
  const m = maker();
  const stone = S('granite', '#9C968C');
  const wall = S('plaster', '#F3EFE6');
  const roof = S('clayroof', '#3E4650');
  const wood = S('darkwood', '#3B3026');
  const gold = P('#D9B24A', 0.3, 0.7);
  // The sloped stone base.
  const base = m.cyl(9.6, 7.8, 5, stone, 0, 2.5, 0, 4, 0, Math.PI / 4, 0);
  base.scale.set(1, 1, 0.8);
  let y = 5;
  const tiers = [[11, 8, 3.6], [8.6, 6.4, 3.0], [6.4, 4.8, 2.8], [4.6, 3.6, 2.6]];
  tiers.forEach(([w, d, h], i) => {
    m.box(w, h, d, wall, 0, y + h / 2, 0);
    for (let x = 0; x < 3; x++) m.box(0.7, 0.6, 0.06, wood, -w / 3 + (x * w) / 3, y + h * 0.55, d / 2 + 0.02);
    y += h;
    hipRoof(m, w + 2.4, d + 2.4, 1.2 + (i === tiers.length - 1 ? 0.8 : 0), y, roof);
    // A triangular gable on the front of every other roof.
    if (i % 2 === 0 && i < tiers.length - 1) {
      prism(m, 3.6, 1.5, 1.2, wall, 0, y - 0.2, d / 2 + 0.9);
    }
    y += 0.5;
  });
  for (const s of [-1, 1]) m.box(0.3, 0.7, 0.2, gold, s * 1.9, y + 1.1, 0, 0, 0, s * 0.4);
  return m.g;
}

function temple(): THREE.Group {
  const m = maker();
  const marble = S('marble', '#ECE6DA');
  for (let i = 0; i < 3; i++) m.box(15 - i * 0.8, 0.5, 10 - i * 0.8, marble, 0, 0.25 + i * 0.5, 0);
  for (const z of [-3.6, 3.6]) for (let i = 0; i < 6; i++) {
    const x = -5.6 + i * 2.24;
    m.cyl(0.48, 0.4, 6.4, marble, x, 4.7, z, 16);
    m.box(1.1, 0.3, 1.1, marble, x, 8.0, z);
  }
  for (const s of [-1, 1]) for (let i = 1; i < 3; i++) m.cyl(0.48, 0.4, 6.4, marble, s * 5.6, 4.7, -3.6 + i * 2.4, 16);
  m.box(9.4, 6, 5.2, S('marble', '#DCD3C2'), 0, 4.5, 0);
  m.box(13.2, 1.2, 8.6, marble, 0, 8.75, 0);
  prism(m, 13.4, 2.6, 8.6, marble, 0, 9.35, 0);
  return m.g;
}

function colosseum(): THREE.Group {
  const m = maker();
  const stone = S('sandstone', '#D8C49E');
  const dark = P('#3A2E22', 0.95);
  const R = 15;
  const N = 40;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    // The far side stands to its full height; the near side is broken down, so the inside shows.
    const near = Math.cos(a) > 0.35;
    const floors = near ? (i % 3) + 1 : 4;
    const x = Math.sin(a) * R;
    const z = Math.cos(a) * R;
    for (let f = 0; f < floors; f++) {
      const h = f === 3 ? 2.6 : 3.4;
      const y = f * 3.4;
      m.box(2.0, h, 1.6, stone, x, y + h / 2, z, 0, a, 0);
      if (f < 3) m.box(1.1, 2.0, 0.1, dark, x + Math.sin(a) * 0.82, y + 1.5, z + Math.cos(a) * 0.82, 0, a, 0);
    }
  }
  m.cyl(R - 1.2, R - 1.2, 0.2, S('sand', '#D9C79A'), 0, 0.1, 0, 32);
  for (let k = 0; k < 4; k++) m.cyl(R - 2 - k * 1.6, R - 2 - k * 1.6, 0.9, stone, 0, 0.45 + k * 0.9, 0, 32).scale.set(1, 1, 1);
  return m.g;
}

function cathedral(): THREE.Group {
  const m = maker();
  const stone = S('stone', '#B9B2A4');
  const roof = S('clayroof', '#55606B');
  m.box(8, 9, 15, stone, 0, 4.5, -3);
  gable(m, 15, 8, 4, 9, roof, -3, 0.6, stone);
  // The two towers at the front, each with its spire.
  for (const s of [-1, 1]) {
    m.box(3.4, 17, 3.4, stone, s * 3.6, 8.5, 5.4);
    m.cyl(2.5, 0.02, 7, roof, s * 3.6, 20.5, 5.4, 4, 0, Math.PI / 4, 0);
    for (const y of [11, 14.5]) m.box(0.9, 2.2, 0.08, P('#2E3440', 0.4), s * 3.6, y, 7.12);
  }
  m.box(3.8, 12, 1.2, stone, 0, 6, 5.6);
  const rose = m.add(new THREE.CircleGeometry(1.3, 20), glow('#5C79C9'), 0, 8.6, 6.22);
  rose.castShadow = false;
  m.box(2, 3.6, 0.1, S('darkwood', '#4A3020'), 0, 1.8, 6.22);
  m.cyl(1, 1, 0.1, S('darkwood', '#4A3020'), 0, 3.6, 6.22, 16, Math.PI / 2);
  return m.g;
}

function lighthouse(): THREE.Group {
  const m = maker();
  const white = S('plaster', '#F2EEE6');
  const red = P('#C8372D', 0.6);
  m.ball(4, S('rock', '#7D7A74'), 0, -1.4, 0, 1.2, 0.7, 1.2);
  for (let i = 0; i < 6; i++) {
    const r0 = 1.8 - i * 0.12;
    m.cyl(r0, r0 - 0.12, 2.4, i % 2 ? red : white, 0, 1 + i * 2.4 + 1.2, 0, 20);
  }
  const top = 1 + 6 * 2.4;
  m.cyl(1.7, 1.7, 0.3, P('#2B2D31'), 0, top + 0.15, 0, 20);
  m.add(new THREE.CylinderGeometry(0.95, 0.95, 1.6, 12, 1, true), glow('#FFE7A3'), 0, top + 1.1, 0);
  m.cyl(1.2, 0.2, 1.2, red, 0, top + 2.5, 0, 16);
  m.box(0.8, 1.6, 0.1, P('#2B2D31'), 0, 2.0, 1.78);
  return m.g;
}

function clocktower(): THREE.Group {
  const m = maker();
  const stone = S('sandstone', '#C9B48A');
  const roof = S('clayroof', '#3F4A4E');
  const gold = P('#D9B24A', 0.3, 0.7);
  m.box(4.2, 16, 4.2, stone, 0, 8, 0);
  for (let y = 2; y < 14; y += 2.4) for (const x of [-0.9, 0.9]) m.box(0.5, 1.5, 0.08, P('#2E3440', 0.4), x, y, 2.12);
  m.box(4.8, 4.2, 4.8, stone, 0, 18, 0);
  for (const [x, z, ry] of [[0, 2.42, 0], [2.42, 0, Math.PI / 2], [0, -2.42, Math.PI], [-2.42, 0, -Math.PI / 2]] as const) {
    const face = m.add(new THREE.CircleGeometry(1.6, 24), P('#F6F1E2', 0.5), x, 18, z, 0, ry, 0);
    face.castShadow = false;
    const hand = m.box(0.12, 1.2, 0.04, P('#1C1C20'), x + Math.sin(ry) * 0.05, 18.4, z + Math.cos(ry) * 0.05, 0, ry, 0.5);
    hand.castShadow = false;
    m.box(0.12, 0.9, 0.04, P('#1C1C20'), x + Math.sin(ry) * 0.06, 17.7, z + Math.cos(ry) * 0.06, 0, ry, 2.2).castShadow = false;
  }
  m.box(5.2, 0.4, 5.2, stone, 0, 20.3, 0);
  m.cyl(3.4, 0.05, 6, roof, 0, 23.5, 0, 4, 0, Math.PI / 4, 0);
  m.cyl(0.08, 0.06, 2, gold, 0, 27.4, 0, 6);
  return m.g;
}

function windmill(): THREE.Group {
  const m = maker();
  m.cyl(3.0, 2.0, 10, S('plaster', '#EFE6D2'), 0, 5, 0, 10);
  m.cyl(2.3, 0.4, 2.6, S('thatch', '#8A6A47'), 0, 11.3, 0, 10);
  m.box(1.2, 2.2, 0.1, S('darkwood', '#4A3020'), 0, 1.1, 2.75);
  const hub = new THREE.Group();
  hub.position.set(0, 10, 2.4);
  const sail = S('wood', '#C9A577');
  const cloth = P('#F4EEDD', 0.9);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 7.6, 0.18), sail);
    beam.position.y = 3.8;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.4, 0.05), cloth);
    sheet.position.set(0.8, 4.6, 0);
    for (const o of [beam, sheet]) {
      o.castShadow = true;
      arm.add(o);
    }
    hub.add(arm);
  }
  m.g.add(hub);
  m.g.userData.tick = (t: number) => {
    hub.rotation.z = -t * 0.6;
  };
  return m.g;
}

function factory(): THREE.Group {
  const m = maker();
  const brick = S('brick', '#A4533A');
  m.box(16, 7, 9, brick, 0, 3.5, 0);
  for (let i = 0; i < 4; i++) {
    m.box(4, 0.3, 9.4, S('corrugated', '#5E6670'), -6 + i * 4, 8.2, 0, 0, 0, 0.5);
    m.box(0.2, 2.2, 9.2, P('#8FB3C9', 0.3), -6 + i * 4 + 1.6, 8.1, 0);
  }
  for (let y = 0; y < 2; y++) for (let x = 0; x < 6; x++) m.box(1.4, 1.8, 0.08, P('#2E3440', 0.4), -6.2 + x * 2.5, 2.2 + y * 2.6, 4.52);
  for (const x of [-5, 4.5]) {
    m.cyl(0.9, 0.65, 18, brick, x, 9, -3, 14);
    m.cyl(0.8, 0.8, 0.6, P('#2E2420'), x, 18.2, -3, 14);
  }
  m.box(3, 3.4, 0.1, S('darkwood', '#4A3020'), 0, 1.7, 4.52);
  return m.g;
}

function stonehenge(): THREE.Group {
  const m = maker();
  const st = S('granite', '#9A978F');
  const N = 14;
  const R = 6.5;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    // A few have fallen; the gap faces the camera.
    if (i === 3 || i === 10) {
      m.box(1.3, 0.9, 4.2, st, Math.sin(a) * (R + 1.2), 0.45, Math.cos(a) * (R + 1.2), 0, a + 0.4, 0);
      continue;
    }
    if (i === 0) continue;
    m.box(1.4, 4.6 + hash(i) * 0.6, 0.9, st, Math.sin(a) * R, 2.4, Math.cos(a) * R, 0, a, (hash(i * 3) - 0.5) * 0.06);
    if (i % 2 === 1 && i < N - 1 && i !== 9 && i !== 2) {
      const b = a + Math.PI / N;
      m.box(3.4, 0.8, 1.0, st, Math.sin(b) * R, 5.2, Math.cos(b) * R, 0, b + Math.PI / 2, 0);
    }
  }
  for (const s of [-1, 1]) {
    m.box(1.8, 6.4, 1.1, st, s * 1.6, 3.2, -1.2, 0, s * 0.2, 0);
  }
  m.box(4.8, 1, 1.2, st, 0, 6.9, -1.2);
  return m.g;
}

function pyramid(): THREE.Group {
  const m = maker();
  const mesh = m.add(uvWorld(new THREE.ConeGeometry(1, 1, 4, 6), 0.05), S('sandstone', '#D9BE86'), 0, 15, 0, 0, Math.PI / 4, 0);
  mesh.scale.set(34, 30, 34);
  return m.g;
}

function greatwall(): THREE.Group {
  // A stretch of wall walking over the hills, towers along it.
  const m = maker();
  const stone = S('stone', '#A9A08E');
  const hill = S('grass', '#6E8F3A');
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i <= 30; i++) {
    const x = -90 + i * 6;
    const z = Math.sin(i * 0.45) * 10;
    const y = 4 + Math.sin(i * 0.3 + 1) * 4 + Math.sin(i * 0.9) * 1.5;
    pts.push([x, y, z]);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0, z0] = pts[i];
    const [x1, y1, z1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const a = Math.atan2(z1 - z0, x1 - x0);
    const ym = (y0 + y1) / 2;
    m.box(len + 0.4, ym + 4, 3, stone, (x0 + x1) / 2, (ym + 4) / 2 - 0.5, (z0 + z1) / 2, 0, -a, 0);
    for (let c = 0; c < 4; c++) m.box(0.8, 0.8, 0.5, stone, x0 + ((x1 - x0) * (c + 0.5)) / 4, ym + 3.9, z0 + ((z1 - z0) * (c + 0.5)) / 4 + 1.3, 0, -a, 0);
    m.ball(9, hill, (x0 + x1) / 2, ym - 7, (z0 + z1) / 2, 1.2, 0.9, 1.4);
    if (i % 5 === 2) {
      m.box(5.4, ym + 8, 5.4, stone, x0, (ym + 8) / 2 - 0.5, z0, 0, -a, 0);
      hipRoof(m, 6.6, 6.6, 2.2, ym + 7.5, S('clayroof', '#5A4A3E'), z0);
      m.g.children[m.g.children.length - 1].position.x = x0;
    }
  }
  return m.g;
}

function fuji(): THREE.Group {
  const m = maker();
  const body = m.add(new THREE.CylinderGeometry(14, 150, 80, 36, 4), P('#5D6E8C', 0.95), 0, 40, 0);
  body.castShadow = false;
  const snow = m.add(new THREE.CylinderGeometry(13.6, 44, 26, 36, 1), P('#F4F6FA', 0.8), 0, 67.5, 0);
  snow.castShadow = false;
  return m.g;
}

function aqueduct(): THREE.Group {
  const m = maker();
  const stone = S('sandstone', '#CDB58A');
  const SPAN = 6;
  for (let i = -6; i <= 6; i++) {
    m.box(1.6, 9, 2.4, stone, i * SPAN, 4.5, 0);
    m.box(1.0, 5, 1.8, stone, i * SPAN, 11.5, 0);
  }
  for (let i = -6; i < 6; i++) {
    const cx = i * SPAN + SPAN / 2;
    const arch = m.add(new THREE.TorusGeometry((SPAN - 1.6) / 2, 0.7, 6, 16, Math.PI), stone, cx, 9, 0);
    arch.scale.set(1, 1, 1.7);
    const small = m.add(new THREE.TorusGeometry((SPAN - 1.0) / 2, 0.45, 6, 16, Math.PI), stone, cx, 14, 0);
    small.scale.set(1, 0.7, 2);
  }
  m.box(SPAN * 13, 1.4, 2.4, stone, 0, 15.4, 0);
  m.box(SPAN * 13, 1.1, 2.2, stone, 0, 9.9, 0);
  return m.g;
}

function obelisk(): THREE.Group {
  const m = maker();
  const st = S('granite', '#C8B28C');
  m.box(3, 1, 3, st, 0, 0.5, 0);
  m.box(2.2, 0.8, 2.2, st, 0, 1.4, 0);
  m.cyl(1.25, 0.78, 13, st, 0, 8.3, 0, 4, 0, Math.PI / 4, 0);
  m.cyl(0.78, 0.01, 1.3, P('#D9B24A', 0.3, 0.7), 0, 15.45, 0, 4, 0, Math.PI / 4, 0);
  for (let i = 0; i < 6; i++) m.box(0.32, 0.32, 0.05, P('#8A7656', 0.9), (hash(i) - 0.5) * 0.6, 4 + i * 1.7, 0.98 - i * 0.03).castShadow = false;
  return m.g;
}

function sphinx(): THREE.Group {
  const m = maker();
  const st = S('sandstone', '#D4B47E');
  m.box(5, 1.2, 14, st, 0, 0.6, -1);
  m.box(4.2, 3.2, 9, st, 0, 2.6, -3);
  m.ball(2.2, st, 0, 3.4, -7.4, 1, 0.9, 1);
  for (const s of [-1, 1]) m.box(1.2, 1.1, 5.2, st, s * 1.5, 1.3, 4.0);
  m.box(3.4, 4.4, 3, st, 0, 5.4, 1.6);
  // The headdress: wide at the shoulders, narrow at the brow.
  const cloth = m.cyl(2.5, 1.5, 3.6, st, 0, 5.6, 1.2, 4, 0, Math.PI / 4, 0);
  cloth.scale.set(1, 1, 0.7);
  m.box(1.9, 2.4, 1.4, st, 0, 6.2, 2.7);
  m.box(0.4, 0.9, 0.5, st, 0, 6.0, 3.5);
  return m.g;
}

function moai(seed: number): THREE.Group {
  // A stone head on its platform: long face, heavy brow, long nose and ears, and on some a red stone topknot.
  const m = maker();
  const st = S('rock', '#9A9286');
  m.box(3.4, 0.9, 2.6, S('stone', '#8C857A'), 0, 0.45, 0);
  m.cyl(1.05, 0.95, 2.4, st, 0, 2.1, 0, 10);
  const head = m.cyl(0.95, 1.05, 3.8, st, 0, 5.2, 0, 10);
  head.scale.set(1, 1, 0.8);
  m.box(2.0, 0.55, 0.7, st, 0, 6.3, 0.62);
  m.box(0.6, 1.7, 0.75, st, 0, 5.2, 0.85, -0.12, 0, 0);
  m.box(1.2, 0.22, 0.35, st, 0, 4.05, 0.82);
  m.box(1.5, 0.5, 0.5, st, 0, 3.55, 0.55);
  for (const s of [-1, 1]) {
    m.box(0.25, 2.0, 0.5, st, s * 0.98, 5.2, 0.05);
    m.box(0.36, 2.2, 0.5, st, s * 0.95, 1.9, 0.55, 0.0, 0, s * 0.08);
  }
  m.box(2.0, 0.3, 1.7, st, 0, 7.2, 0);
  if (hash(seed) > 0.5) m.cyl(0.85, 0.8, 1.0, S('rock', '#9C5A44'), 0, 7.85, -0.1, 12);
  return m.g;
}

function sakura(seed: number): THREE.Group {
  const m = maker();
  const bark = S('bark', '#4E3A2C');
  const pinks = [P('#F4B6C8', 0.9), P('#F8CAD7', 0.9), P('#EBA0B6', 0.9)];
  const lean = (hash(seed) - 0.5) * 0.4;
  m.cyl(0.42, 0.3, 4.2, bark, 0, 2.1, 0, 9, 0, 0, lean);
  for (const s of [-1, 1]) m.cyl(0.22, 0.12, 2.8, bark, s * 1.0, 4.6, 0, 7, 0, 0, -s * 0.8);
  for (let i = 0; i < 11; i++) {
    const a = hash(seed + i) * Math.PI * 2;
    const d = 0.6 + hash(seed + i * 3) * 2.2;
    m.ball(1.1 + hash(seed + i * 5) * 0.8, pinks[i % 3], Math.cos(a) * d, 5.2 + hash(seed + i * 7) * 1.8, Math.sin(a) * d * 0.8, 1, 0.75, 1);
  }
  // Fallen petals round the foot.
  const petals = m.add(new THREE.CircleGeometry(2.6, 18), P('#F6C3D1', 0.95), 0, 0.03, 0, -Math.PI / 2, 0, 0);
  petals.castShadow = false;
  return m.g;
}

function stoneLantern(): THREE.Group {
  const m = maker();
  const st = S('stone', '#A8A399');
  m.cyl(0.7, 0.6, 0.4, st, 0, 0.2, 0, 6);
  m.cyl(0.24, 0.24, 1.2, st, 0, 1.0, 0, 8);
  m.cyl(0.6, 0.45, 0.3, st, 0, 1.7, 0, 6);
  m.box(0.75, 0.6, 0.75, st, 0, 2.15, 0);
  const light = m.box(0.45, 0.4, 0.8, glow('#FFD58A'), 0, 2.15, 0);
  light.castShadow = false;
  m.cyl(0.95, 0.1, 0.55, st, 0, 2.72, 0, 6);
  m.ball(0.14, st, 0, 3.05, 0);
  return m.g;
}

function bamboo(seed: number): THREE.Group {
  const m = maker();
  const greens = [P('#6E9E3C', 0.6), P('#86B34A', 0.6), P('#5A8A33', 0.6)];
  const leaf = P('#4E8A34', 0.8);
  for (let i = 0; i < 16; i++) {
    const x = (hash(seed + i) - 0.5) * 4;
    const z = (hash(seed + i * 3) - 0.5) * 3;
    const h = 7 + hash(seed + i * 5) * 5;
    const tilt = (hash(seed + i * 7) - 0.5) * 0.12;
    m.cyl(0.13, 0.1, h, greens[i % 3], x, h / 2, z, 7, tilt, 0, tilt);
    for (let y = 1.2; y < h; y += 1.3) m.cyl(0.15, 0.15, 0.08, greens[(i + 1) % 3], x + tilt * y, y, z - tilt * y, 7);
    for (let l = 0; l < 3; l++) m.ball(0.7, leaf, x + tilt * h + (hash(i + l) - 0.5) * 1.2, h - l * 0.8, z + (hash(i * l + 2) - 0.5), 1.4, 0.35, 0.8);
  }
  return m.g;
}

function cannon(): THREE.Group {
  const m = maker();
  const wood = S('wood', '#7A5634');
  const iron = S('metal', '#2E3136', 0.5, 0.8);
  m.box(1.2, 0.6, 2.6, wood, 0, 0.75, -0.3);
  for (const s of [-1, 1]) {
    const w = m.cyl(0.75, 0.75, 0.18, wood, s * 0.75, 0.75, 0.3, 14, 0, 0, Math.PI / 2);
    w.castShadow = true;
    m.cyl(0.18, 0.18, 0.25, iron, s * 0.75, 0.75, 0.3, 8, 0, 0, Math.PI / 2);
  }
  m.cyl(0.36, 0.26, 3.0, iron, 0, 1.3, 0.5, 14, Math.PI / 2 - 0.12, 0, 0);
  m.ball(0.38, iron, 0, 1.18, -0.95);
  for (let i = 0; i < 4; i++) m.ball(0.2, iron, -1.4 + (i % 2) * 0.4, 0.2 + (i > 1 ? 0.32 : 0), 0.6 + (i % 2) * 0.1);
  return m.g;
}

function tank(): THREE.Group {
  // A plain old tank, no markings of any army.
  const m = maker();
  const paint = S('painted', '#5E6B45', 0.7, 0.2);
  const dark = P('#2B2D2A', 0.9);
  m.box(3.6, 1.2, 6.4, paint, 0, 1.3, 0);
  m.box(3.2, 0.5, 5.2, paint, 0, 2.1, -0.2, -0.05, 0, 0);
  for (const s of [-1, 1]) {
    m.box(0.8, 1.2, 6.8, dark, s * 2.1, 0.7, 0);
    for (let i = 0; i < 5; i++) m.cyl(0.42, 0.42, 0.3, P('#4A4C46', 0.8), s * 2.5, 0.55, -2.4 + i * 1.2, 12, 0, 0, Math.PI / 2);
  }
  m.cyl(1.3, 1.2, 1.0, paint, 0, 2.85, -0.4, 14);
  m.box(1.8, 0.8, 1.6, paint, 0, 2.85, 0.4);
  m.cyl(0.14, 0.14, 4.0, dark, 0, 2.95, 2.8, 10, Math.PI / 2, 0, 0);
  m.cyl(0.3, 0.3, 0.3, paint, 0, 3.45, -0.6, 10);
  return m.g;
}

function arch(): THREE.Group {
  const m = maker();
  const marble = S('marble', '#E2D9C6');
  for (const s of [-1, 1]) {
    m.box(3.4, 8, 3, marble, s * 3.6, 4, 0);
    for (const c of [-1, 1]) m.cyl(0.32, 0.28, 6.8, marble, s * 3.6 + c * 1.2, 3.6, 1.65, 12);
  }
  const top = m.add(new THREE.TorusGeometry(1.9, 0.55, 6, 18, Math.PI), marble, 0, 6.6, 0);
  top.scale.set(1, 1, 5.2);
  m.box(10.6, 3.2, 3.2, marble, 0, 9.6, 0);
  m.box(11.2, 0.5, 3.6, marble, 0, 8.1, 0);
  m.box(11.2, 0.5, 3.6, marble, 0, 11.4, 0);
  m.box(5.2, 1.8, 0.1, P('#CFC4AE', 0.8), 0, 9.7, 1.62).castShadow = false;
  return m.g;
}

/** Build one landmark (seed varies the trees). */
export function landmark(kind: TownLandmark, seed = 1): THREE.Group {
  if ((HIST_HOMES as readonly string[]).includes(kind)) return histHome(kind as HistHome, seed);
  if ((HIST_BIG as readonly string[]).includes(kind)) return histBig(kind as HistBig, seed);
  switch (kind) {
    case 'torii': return torii();
    case 'shrine': return shrine();
    case 'pagoda': return pagoda();
    case 'jcastle': return jcastle();
    case 'temple': return temple();
    case 'colosseum': return colosseum();
    case 'cathedral': return cathedral();
    case 'lighthouse': return lighthouse();
    case 'clocktower': return clocktower();
    case 'windmill': return windmill();
    case 'factory': return factory();
    case 'stonehenge': return stonehenge();
    case 'pyramid': return pyramid();
    case 'greatwall': return greatwall();
    case 'fuji': return fuji();
    case 'aqueduct': return aqueduct();
    case 'obelisk': return obelisk();
    case 'sphinx': return sphinx();
    case 'moai': return moai(seed);
    case 'sakura': return sakura(seed);
    case 'lanterns': return stoneLantern();
    case 'bamboo': return bamboo(seed);
    case 'cannon': return cannon();
    case 'tank': return tank();
    default: return new THREE.Group();
    case 'arch': return arch();
  }
}
