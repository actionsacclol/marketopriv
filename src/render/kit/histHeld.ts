import * as THREE from 'three';
import type { HistHeld } from '@shared/town';
import { maker, S, P, hash } from './landmarks';
import { uvWorld } from './surfaces';

// History kit, things in the hand (2026-12-14): muskets, spears, scrolls, banners for the 2.5D history Shorts.
// Same rules as the town's held things (town3d heldThing): the group's origin is the GRIP, where the hand closes;
// +y runs along the item; the item sits a little forward in +z so it shows in front of the hand. A person is about
// 2.1 tall and a hand ~0.17 across, so these are chunky and a touch oversized, like cartoon props. Held in the right
// hand: anything that sticks out sideways (a bow's string, an axe blade) goes to -x, away from the body.
// A group may carry userData.tick(t) for what moves (the banner's cloth, the compass needle).

type M = ReturnType<typeof maker>;

/** How far in front of the hand things sit. */
const Z = 0.08;
const PI = Math.PI;

const wood = (c = '#8A5A34'): THREE.MeshStandardMaterial => S('wood', c, 0.75);
const dark = (c = '#5A3A22'): THREE.MeshStandardMaterial => S('darkwood', c, 0.8);
const steel = (): THREE.MeshStandardMaterial => P('#B4BAC2', 0.35, 0.55);
const iron = (): THREE.MeshStandardMaterial => P('#4E5258', 0.55, 0.5);
const brass = (): THREE.MeshStandardMaterial => P('#C9A24A', 0.35, 0.6);
const gold = (): THREE.MeshStandardMaterial => P('#E5B63E', 0.3, 0.65);
const ink = (): THREE.MeshStandardMaterial => P('#2B231C', 0.8);

/** A random number in 0..1, the same every time for the same seed and slot. */
const rnd = (seed: number, k: number): number => hash(seed * 13.1 + k * 7.7);
const pick = <T,>(list: readonly T[], seed: number, k: number): T => list[Math.floor(rnd(seed, k) * list.length) % list.length];

/** A child maker turned as one piece (a barrel aimed forward-up, a needle that spins). */
function sub(m: M, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): M {
  const s = maker();
  s.g.position.set(x, y, z);
  s.g.rotation.set(rx, ry, rz);
  m.g.add(s.g);
  return s;
}

/** Flintlock musket, ~1.63 long, at shoulder arms: held at the wrist, barrel up, lock facing the camera. */
function musket(m: M): void {
  const w = wood('#8B5530');
  const st = steel();
  const ir = iron();
  const br = brass();
  // Barrel and the forestock under it (the "under" side is +x: trigger guard and ramrod).
  m.cyl(0.024, 0.02, 1.1, st, -0.015, 0.62, Z, 10);
  m.box(0.008, 0.02, 0.012, st, -0.015, 1.17, Z + 0.018);
  m.box(0.06, 0.78, 0.06, w, 0.018, 0.47, Z);
  for (const y of [0.42, 0.78]) m.box(0.088, 0.026, 0.074, br, 0.008, y, Z);
  m.cyl(0.007, 0.007, 0.98, P('#3E3A36', 0.6, 0.4), 0.054, 0.6, Z, 6);
  m.cyl(0.011, 0.011, 0.018, br, 0.054, 1.08, Z, 6);
  // Wrist (the grip), then the butt dropping toward +x and its brass plate.
  m.box(0.062, 0.22, 0.064, w, 0.012, 0.0, Z);
  m.box(0.12, 0.36, 0.07, w, 0.04, -0.27, Z, 0, 0, 0.12);
  m.box(0.13, 0.026, 0.076, br, 0.062, -0.45, Z, 0, 0, 0.12);
  // Lock on the camera side: plate, cock, frizzen and pan.
  m.box(0.045, 0.14, 0.012, ir, 0.0, 0.1, Z + 0.036);
  m.box(0.022, 0.065, 0.016, ir, -0.024, 0.165, Z + 0.046, 0, 0, 0.5);
  m.box(0.016, 0.05, 0.02, ir, -0.034, 0.215, Z + 0.042);
  m.box(0.03, 0.012, 0.03, ir, -0.026, 0.188, Z + 0.04);
  // Trigger guard bulging to +x, a trigger inside it.
  m.add(new THREE.TorusGeometry(0.045, 0.008, 6, 10, PI), br, 0.045, 0.0, Z, 0, 0, -PI / 2);
  m.box(0.03, 0.01, 0.012, ir, 0.06, 0.01, Z, 0, 0, -0.4);
}

/** Flintlock pistol, ~0.45 long: a curved wooden grip in the hand, the barrel aimed forward and a little up. */
function pistol(m: M): void {
  const w = wood('#7E4B2A');
  const st = steel();
  const ir = iron();
  const br = brass();
  // Grip, its butt swept back, a brass cap on the end.
  m.box(0.056, 0.17, 0.076, w, 0, -0.01, 0.05, 0.32);
  m.box(0.062, 0.06, 0.09, w, 0, -0.1, 0.01, 0.55);
  m.ball(0.045, br, 0, -0.13, -0.01, 0.75, 0.6, 1);
  // Everything forward of the hand, built along +z and tipped up.
  const a = sub(m, 0, 0.07, 0.06, -0.3);
  a.box(0.052, 0.055, 0.28, w, 0, 0, 0.12);
  a.cyl(0.021, 0.018, 0.34, st, 0, 0.034, 0.19, 10, PI / 2);
  a.box(0.006, 0.016, 0.01, st, 0, 0.058, 0.35);
  a.cyl(0.024, 0.024, 0.02, br, 0, 0.034, 0.35, 10, PI / 2);
  // Lock on the +x side, the cock standing up behind it.
  a.box(0.012, 0.04, 0.1, ir, 0.032, 0.01, 0.02);
  a.box(0.014, 0.06, 0.022, ir, 0.026, 0.055, -0.03, -0.4);
  a.box(0.016, 0.05, 0.014, ir, 0.024, 0.055, 0.02);
  // Ramrod under the barrel, trigger guard below.
  a.cyl(0.006, 0.006, 0.26, P('#3E3A36', 0.6, 0.4), 0, -0.034, 0.16, 6, PI / 2);
  a.add(new THREE.TorusGeometry(0.035, 0.007, 6, 10, PI), br, 0, -0.03, 0.0, 0, PI / 2, PI);
  a.box(0.01, 0.035, 0.012, ir, 0, -0.04, 0.0, 0.3);
}

/** Spear, ~2.7 overall (a 2.2 shaft plus its head): held low on the shaft, the leaf-shaped head up top. */
function spear(m: M): void {
  const shaft = wood('#9A6A3C');
  const st = steel();
  m.cyl(0.026, 0.022, 2.2, shaft, 0, 0.3, Z, 8);
  m.cyl(0.032, 0.032, 0.18, S('leather', '#5A3B26', 0.9), 0, 0.02, Z, 8);
  m.cyl(0.03, 0.03, 0.05, P('#4E5258', 0.55, 0.5), 0, -0.79, Z, 8);
  // Socket, then the leaf blade (flattened toward the camera so it reads) with a raised midrib.
  m.cyl(0.03, 0.02, 0.14, st, 0, 1.46, Z, 8);
  m.ball(0.07, st, 0, 1.71, Z, 1, 3.1, 0.3);
  m.box(0.014, 0.36, 0.03, steel(), 0, 1.7, Z);
}

/** Longbow, 1.7 tip to tip: an arc in the camera's plane, grip at the origin, string out on the -x side. */
function longbow(m: M): void {
  const chord = 1.7;
  const sag = 0.22;
  const R = (chord * chord) / 4 / (2 * sag) + sag / 2;
  const half = Math.asin(chord / 2 / R);
  const bow = wood('#A0683A');
  // The stave: an arc of a circle centred out at -R, so its middle (the grip) sits on the origin.
  m.add(new THREE.TorusGeometry(R, 0.024, 6, 18, half * 2), bow, -R, 0, Z, 0, 0, -half);
  m.cyl(0.036, 0.036, 0.18, S('leather', '#5A3B26', 0.9), 0, 0, Z, 8);
  const tipX = -R + R * Math.cos(half);
  for (const s of [-1, 1]) m.ball(0.026, P('#E8DCC0', 0.6), tipX, (s * chord) / 2, Z);
  m.box(0.008, chord, 0.008, P('#EDE6D2', 0.8), tipX, 0, Z);
}

/** Round shield, 0.8 across: two painted halves, iron rim and boss, its face to +z, centred on the hand. */
function shield(m: M, seed: number): void {
  const pairs: readonly [string, string][] = [
    ['#8E3B34', '#D8C79C'],
    ['#2F4E6E', '#C9B27A'],
    ['#3F6146', '#C8A06A'],
    ['#6B4A2E', '#B9A27A'],
    ['#7A3A4A', '#2F4A5C'],
    ['#9A7A2E', '#4A3A2A'],
  ];
  const [a, b] = pick(pairs, seed, 1);
  const r = 0.4;
  const d = 0.05;
  const z = Z + 0.04;
  // Halves split down the middle (a cylinder's theta runs from +z toward +x, so 0..PI is the +x half).
  for (const [start, col] of [[0, a], [PI, b]] as const) {
    m.add(new THREE.CylinderGeometry(r, r, d, 16, 1, false, start, PI), S('painted', col, 0.85), 0, 0, z, PI / 2);
  }
  // Plank seams showing through the paint.
  for (const x of [-0.2, 0.2]) m.box(0.01, 2 * Math.sqrt(r * r - x * x) - 0.04, 0.004, P('#3A2A1E', 0.9), x, 0, z + d / 2 + 0.001);
  const ir = iron();
  m.add(new THREE.TorusGeometry(r, 0.026, 6, 24), ir, 0, 0, z);
  m.ball(0.1, ir, 0, 0, z + d / 2, 1, 1, 0.55);
  for (let n = 0; n < 8; n++) {
    const t = (n / 8) * PI * 2 + PI / 8;
    m.cyl(0.018, 0.012, 0.014, ir, Math.cos(t) * (r - 0.05), Math.sin(t) * (r - 0.05), z + d / 2 + 0.005, 6, PI / 2);
  }
  // The arm strap and handle on the back.
  m.box(0.05, 0.3, 0.03, S('leather', '#4A3020', 0.9), 0, 0, z - d / 2 - 0.012);
}

/** Axe, handle 0.9: held low, the steel head at the top with its blade out to -x. */
function axe(m: M): void {
  m.cyl(0.03, 0.026, 0.9, wood('#9A6A3C'), 0, 0.25, Z, 8);
  m.cyl(0.034, 0.034, 0.04, dark(), 0, -0.19, Z, 8);
  const st = steel();
  m.box(0.09, 0.12, 0.07, iron(), -0.01, 0.64, Z);
  m.box(0.05, 0.06, 0.05, iron(), 0.05, 0.64, Z);
  // The blade: a flaring profile, extruded thin.
  const sh = new THREE.Shape([
    new THREE.Vector2(-0.05, -0.045),
    new THREE.Vector2(-0.22, -0.13),
    new THREE.Vector2(-0.27, -0.1),
    new THREE.Vector2(-0.28, 0.06),
    new THREE.Vector2(-0.24, 0.12),
    new THREE.Vector2(-0.05, 0.045),
  ]);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false });
  geo.translate(0, 0, -0.015);
  m.add(uvWorld(geo, 1), st, 0, 0.64, Z);
  m.box(0.02, 0.24, 0.034, P('#DDE2E8', 0.3, 0.6), -0.272, 0.62, Z, 0, 0, -0.08);
}

/** Pickaxe, handle 0.9: a double pick head across the top, both points drooping a little. */
function pickaxe(m: M): void {
  m.cyl(0.03, 0.026, 0.9, wood('#9A6A3C'), 0, 0.25, Z, 8);
  const ir = iron();
  m.box(0.08, 0.11, 0.08, ir, 0, 0.68, Z);
  const droop = 0.22;
  for (const s of [-1, 1]) {
    const len = 0.34;
    const cx = s * (0.04 + (len / 2) * Math.cos(droop));
    const cy = 0.69 - (len / 2) * Math.sin(droop);
    m.cyl(0.038, 0.008, len, ir, cx, cy, Z, 8, 0, 0, -s * (PI / 2 + droop));
  }
  m.box(0.035, 0.035, 0.035, P('#3A2A1E', 0.9), 0, 0.75, Z);
}

/** Pitchfork, handle 1.6: three steel tines on a crossbar at the top. */
function pitchfork(m: M): void {
  m.cyl(0.026, 0.022, 1.6, wood('#A87A48'), 0, 0.2, Z, 8);
  const st = steel();
  m.cyl(0.032, 0.026, 0.1, st, 0, 1.03, Z, 8);
  m.box(0.26, 0.03, 0.03, st, 0, 1.08, Z);
  for (const x of [-0.115, 0, 0.115]) {
    m.cyl(0.013, 0.005, 0.42, st, x, 1.3, Z, 6, 0, 0, x * -0.25);
  }
}

/** A partly unrolled scroll, ~0.4 tall: rolled top, paper hanging toward the camera, a few ink lines. */
function scroll(m: M, seed: number): void {
  const paper = P('#EBDDB8', 0.9);
  const roll = wood('#7A4A2A');
  const z = Z + 0.06;
  m.box(0.32, 0.34, 0.006, paper, 0, 0.05, z);
  // Top: the rolled bulk of the paper on its roller; bottom: a thinner roller with a curl.
  m.cyl(0.04, 0.04, 0.33, paper, 0, 0.235, z, 12, 0, 0, PI / 2);
  m.cyl(0.026, 0.026, 0.33, paper, 0, -0.13, z, 10, 0, 0, PI / 2);
  for (const y of [0.235, -0.13]) {
    m.cyl(0.012, 0.012, 0.44, roll, 0, y, z, 6, 0, 0, PI / 2);
    for (const s of [-1, 1]) m.ball(0.022, roll, s * 0.22, y, z);
  }
  const k = ink();
  let y = 0.17;
  for (let n = 0; n < 6; n++) {
    const w = 0.12 + 0.13 * rnd(seed, n + 3);
    m.box(w, 0.012, 0.003, k, -0.125 + w / 2, y, z + 0.004);
    y -= n === 1 ? 0.05 : 0.035;
  }
}

/** A quill pen, 0.35 long, held tip down: dark nib, white feather up top, leaning a little. */
function quill(m: M): void {
  const q = sub(m, 0, 0, Z, 0, 0, 0.2);
  q.cyl(0.008, 0.006, 0.34, P('#F2ECDF', 0.6), 0, 0.06, 0, 6);
  q.cyl(0.0, 0.011, 0.06, ink(), 0, -0.135, 0, 6);
  const vane = q.ball(0.05, P('#F7F4EC', 0.85), 0.018, 0.13, 0, 0.62, 2.5, 0.14);
  vane.rotation.z = -0.12;
  for (const y of [0.04, 0.1, 0.17]) q.box(0.012, 0.006, 0.014, P('#D8D1C2', 0.85), 0.042, y, 0, 0, 0, -0.5);
}

/** Brass spyglass, 0.6 extended: three drawn tubes aimed forward-up, the hand on the middle one. */
function spyglass(m: M): void {
  const a = sub(m, 0, 0.02, 0.04, -0.45);
  const br = brass();
  const ring = P('#9C7A30', 0.4, 0.6);
  a.cyl(0.026, 0.026, 0.14, br, 0, 0, -0.15, 12, PI / 2);
  a.cyl(0.034, 0.034, 0.2, br, 0, 0, 0.02, 12, PI / 2);
  a.cyl(0.046, 0.046, 0.26, S('leather', '#5A3B26', 0.85), 0, 0, 0.25, 12, PI / 2);
  for (const z of [-0.22, -0.08, 0.12, 0.38]) {
    const r = z < -0.1 ? 0.03 : z < 0 ? 0.038 : 0.05;
    a.cyl(r, r, 0.025, ring, 0, 0, z, 12, PI / 2);
  }
  a.cyl(0.04, 0.04, 0.006, P('#26323A', 0.15, 0.2), 0, 0, 0.394, 12, PI / 2);
}

/** Old brass compass, 0.2 across: round case, face to +z, lid open above it, the needle settling. */
function compass(m: M, seed: number): void {
  const br = brass();
  const z = Z + 0.02;
  m.cyl(0.1, 0.1, 0.04, br, 0, 0.05, z, 20, PI / 2);
  m.cyl(0.084, 0.084, 0.006, P('#EFE3C2', 0.7), 0, 0.05, z + 0.02, 20, PI / 2);
  const k = ink();
  for (let n = 0; n < 4; n++) {
    const t = (n * PI) / 2;
    m.box(0.008, 0.02, 0.003, k, Math.sin(t) * 0.068, 0.05 + Math.cos(t) * 0.068, z + 0.024, 0, 0, -t);
  }
  // Lid: hinged at the top of the case, swung up and back a little, its inside to the camera.
  m.cyl(0.012, 0.012, 0.06, br, 0, 0.15, z - 0.012, 8, 0, 0, PI / 2);
  m.cyl(0.1, 0.1, 0.014, br, 0, 0.25, z - 0.04, 20, PI / 2 - 0.3);
  m.cyl(0.08, 0.08, 0.004, P('#A88838', 0.3, 0.6), 0, 0.25, z - 0.03, 20, PI / 2 - 0.3);
  // The needle: red north, dark south, on a pin.
  const n = sub(m, 0, 0.05, z + 0.026);
  n.box(0.014, 0.065, 0.004, P('#B8392E', 0.5), 0, 0.03, 0);
  n.box(0.014, 0.065, 0.004, P('#2E3238', 0.5), 0, -0.03, 0);
  m.ball(0.008, br, 0, 0.05, z + 0.03);
  const base = (rnd(seed, 2) - 0.5) * 0.6;
  m.g.userData.tick = (t: number): void => {
    n.g.rotation.z = base + 0.12 * Math.sin(t * 1.7) * Math.exp(-0.15 * (t % 12));
  };
}

/** Wicker basket, ~0.45 tall, hanging from the hand: handle up to the grip, apples and bread inside. */
function basket(m: M, seed: number): void {
  const wick = S('wood', '#B88A50', 0.9);
  const band = S('wood', '#8E6436', 0.9);
  const rim = -0.21;
  const z = Z - 0.02;
  m.cyl(0.16, 0.21, 0.24, wick, 0, rim - 0.12, z, 14);
  for (const [y, r] of [[rim - 0.07, 0.195], [rim - 0.15, 0.18]] as const) {
    m.add(new THREE.TorusGeometry(r, 0.012, 5, 18), band, 0, y, z, PI / 2);
  }
  m.add(new THREE.TorusGeometry(0.21, 0.022, 6, 20), band, 0, rim, z, PI / 2);
  m.add(new THREE.TorusGeometry(0.205, 0.018, 6, 14, PI), band, 0, rim, z);
  // What is in it: apples, maybe a loaf.
  const red = P('#B8332A', 0.55);
  const spots: readonly [number, number][] = [[-0.09, 0.05], [0.04, 0.08], [0.1, -0.04], [-0.03, -0.08]];
  const loaf = rnd(seed, 4) > 0.35;
  spots.forEach(([x, dz], i) => {
    if (loaf && i === 0) return;
    if (rnd(seed, i + 9) < 0.2) return;
    m.ball(0.052, i % 3 === 2 ? P('#7FA640', 0.55) : red, x, rim + 0.02, z + dz);
  });
  if (loaf) m.ball(0.07, S('bark', '#C8873E', 0.85), -0.07, rim + 0.03, z + 0.02, 1.6, 0.75, 1);
}

/** Banner on a 2.4 pole: a plain cloth hanging from a crossbar, a seed-picked muted colour and one stripe, swaying. */
function banner(m: M, seed: number): void {
  const pole = dark('#5E3E26');
  m.cyl(0.026, 0.022, 2.4, pole, 0, 0.9, Z, 8);
  m.ball(0.045, brass(), 0, 2.14, Z);
  m.cyl(0.016, 0.016, 0.74, pole, 0, 1.98, Z + 0.03, 6, 0, 0, PI / 2);
  for (const s of [-1, 1]) m.ball(0.026, brass(), s * 0.37, 1.98, Z + 0.03);
  const col = pick(['#8E3B34', '#2F4E6E', '#3F6146', '#6B4E7A', '#8A6A2A', '#7A4A2A', '#3A5A5E'] as const, seed, 1);
  const stripe = pick(['#D9C79A', '#C9A24A', '#E6DCC4', '#2E2A26'] as const, seed, 2);
  const vertical = rnd(seed, 3) > 0.5;
  // The cloth: a grid hanging down from y 0 (the bar), hard-edged colour per face.
  const W = 0.62;
  const H = 0.92;
  const geo = new THREE.PlaneGeometry(W, H, 6, 9).toNonIndexed();
  geo.translate(0, -H / 2, 0);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cA = new THREE.Color(col);
  const cB = new THREE.Color(stripe);
  for (let f = 0; f < pos.count; f += 3) {
    const cx = (pos.getX(f) + pos.getX(f + 1) + pos.getX(f + 2)) / 3;
    const cy = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
    const on = vertical ? Math.abs(cx) < W / 6 : cy < -H * 0.55 && cy > -H * 0.78;
    const c = on ? cB : cA;
    for (let v = 0; v < 3; v++) colors.set([c.r, c.g, c.b], (f + v) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const cloth = S('fabric', '#FFFFFF', 0.95);
  cloth.vertexColors = true;
  cloth.side = THREE.DoubleSide;
  m.add(geo, cloth, 0, 1.97, Z + 0.05);
  const base = Float32Array.from(pos.array as ArrayLike<number>);
  const phase = rnd(seed, 5) * 6;
  m.g.userData.tick = (t: number): void => {
    for (let i = 0; i < pos.count; i++) {
      const x0 = base[i * 3];
      const d = -base[i * 3 + 1] / H;
      pos.setXYZ(
        i,
        x0 + 0.015 * d * Math.sin(t * 1.6 + phase + d * 3),
        base[i * 3 + 1],
        0.07 * d * Math.sin(t * 2.1 + phase + d * 2.4 + x0 * 2.2),
      );
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
}

/** Gold goblet, 0.3 tall: held at the stem, foot below, cup above with a little wine in it. */
function goblet(m: M): void {
  const g = gold();
  const z = Z;
  m.cyl(0.075, 0.06, 0.02, g, 0, -0.1, z, 16);
  m.cyl(0.02, 0.016, 0.14, g, 0, -0.02, z, 10);
  m.ball(0.028, g, 0, 0.0, z, 1, 0.7, 1);
  m.ball(0.05, g, 0, 0.065, z, 1, 0.6, 1);
  m.cyl(0.045, 0.085, 0.13, g, 0, 0.13, z, 16);
  m.cyl(0.078, 0.078, 0.004, P('#5A1420', 0.3), 0, 0.185, z, 16);
  m.add(new THREE.TorusGeometry(0.085, 0.008, 5, 18), g, 0, 0.195, z, PI / 2);
  m.ball(0.016, P('#9C2030', 0.25, 0.1), 0, 0.12, z + 0.07, 1, 1, 0.6);
}

/** Money bag, ~0.45 tall, hanging from the hand by its tied neck, two coins showing at the top. */
function moneybag(m: M): void {
  const cloth = S('fabric', '#B8955E', 0.95);
  const z = Z - 0.01;
  m.ball(0.17, cloth, 0, -0.24, z, 1, 1.02, 0.95);
  m.cyl(0.075, 0.04, 0.09, cloth, 0, -0.08, z, 10);
  m.add(new THREE.TorusGeometry(0.042, 0.013, 5, 12), P('#5A3B26', 0.85), 0, -0.04, z, PI / 2);
  m.cyl(0.03, 0.065, 0.08, cloth, 0, 0.03, z, 10);
  const g = gold();
  m.cyl(0.036, 0.036, 0.01, g, -0.02, 0.08, z + 0.02, 14, PI / 2 - 0.4, 0, 0.3);
  m.cyl(0.036, 0.036, 0.01, g, 0.025, 0.075, z - 0.01, 14, PI / 2 - 0.6, 0, -0.4);
  m.box(0.05, 0.006, 0.05, P('#8E7044', 0.9), 0.0, -0.24, z + 0.162, 0.2);
}

/** Stone tablet, 0.5 tall with a rounded top, face to +z, rows of carved marks (no real script). */
function tablet(m: M, seed: number): void {
  const w = 0.34;
  const r = w / 2;
  const hRect = 0.5 - r;
  const sh = new THREE.Shape();
  sh.moveTo(-r, 0);
  sh.lineTo(r, 0);
  sh.lineTo(r, hRect);
  sh.absarc(0, hRect, r, 0, PI, false);
  sh.lineTo(-r, 0);
  const depth = 0.05;
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1, curveSegments: 10 });
  geo.translate(0, 0, -depth / 2);
  const bottom = -0.12;
  m.add(uvWorld(geo, 1), S('sandstone', '#B0A48C', 0.9), 0, bottom, Z + 0.02);
  const cut = P('#6E6455', 0.95);
  const face = Z + 0.02 + depth / 2 + 0.009;
  m.box(0.24, 0.01, 0.004, cut, 0, bottom + hRect + 0.02, face);
  let y = bottom + hRect - 0.03;
  for (let row = 0; row < 6; row++) {
    let x = -0.12;
    for (let k = 0; k < 4 && x < 0.11; k++) {
      const len = 0.025 + 0.045 * rnd(seed, row * 5 + k);
      if (x + len > 0.125) break;
      m.box(len, 0.012, 0.004, cut, x + len / 2, y, face);
      x += len + 0.018;
    }
    y -= 0.045;
  }
}

/** A thing in a hand, for the history kit. Origin = the grip; +y along the item; it sits a little toward +z. */
export function histHeld(kind: HistHeld, seed = 1): THREE.Group {
  const m = maker();
  m.g.name = `held:${kind}`;
  switch (kind) {
    case 'musket':
      musket(m);
      return m.g;
    case 'pistol':
      pistol(m);
      return m.g;
    case 'spear':
      spear(m);
      return m.g;
    case 'longbow':
      longbow(m);
      return m.g;
    case 'shield':
      shield(m, seed);
      return m.g;
    case 'axe':
      axe(m);
      return m.g;
    case 'pickaxe':
      pickaxe(m);
      return m.g;
    case 'pitchfork':
      pitchfork(m);
      return m.g;
    case 'scroll':
      scroll(m, seed);
      return m.g;
    case 'quill':
      quill(m);
      return m.g;
    case 'spyglass':
      spyglass(m);
      return m.g;
    case 'compass':
      compass(m, seed);
      return m.g;
    case 'basket':
      basket(m, seed);
      return m.g;
    case 'banner':
      banner(m, seed);
      return m.g;
    case 'goblet':
      goblet(m);
      return m.g;
    case 'moneybag':
      moneybag(m);
      return m.g;
    case 'tablet':
      tablet(m, seed);
      return m.g;
  }
}
