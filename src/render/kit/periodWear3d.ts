import * as THREE from 'three';
import type { BloxLook } from '@shared/blox';
import type { PeriodItem } from '@shared/town';
import type { Avatar } from '../blox3d';

/** Clothes of the past on the blocky 3D avatars (2026-12-14, the user: "clothes of the period"). The shirt and pants
 *  colours already come with the look (townLook, PERIOD_CLOTHES); this adds the pieces on top that make each outfit
 *  read at a glance. Plain colours only: no flags, insignia, emblems or sacred symbols, and the face stays clear.
 *
 *  Robes, skirts, kilts and hanging strips hang from the hips (not the legs) and follow the legs each frame: they open
 *  out as the legs swing apart and bend forward with them when someone sits, so a walking leg never pokes through.
 *  Cloaks and coat tails swing back with the back leg. Both work through updateMatrixWorld, so nothing else has to
 *  drive them. Call it before the body's blocks are listed (makeBody's walk), so the new pieces hide with the rest
 *  when people are drawn flat. */
export function periodWear3d(
  kit: {
    mat: (color: string, rough?: number, metal?: number) => THREE.MeshStandardMaterial;
    box: (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, round?: number) => THREE.Mesh;
  },
  av: Avatar,
  items: readonly string[],
  look: BloxLook,
): void {
  const { mat, box } = kit;
  const hips: THREE.Object3D = av.lLeg.parent ?? av.torso;
  const hatFree = look.hat === 'none';
  const made: THREE.Object3D[] = [];
  const put = (parent: THREE.Object3D, ...objs: THREE.Object3D[]): void => {
    parent.add(...objs);
    made.push(...objs);
  };
  const T = (...o: THREE.Object3D[]): void => put(av.torso, ...o);
  const H = (...o: THREE.Object3D[]): void => put(av.head, ...o);
  const arms: [THREE.Group, number][] = [
    [av.lArm, 1],
    [av.rArm, -1],
  ];
  const legs = [av.lLeg, av.rLeg];

  // ── Materials ──
  const GOLD = mat('#E7C24A', 0.35, 0.3);
  const IRON = mat('#8F98A3', 0.32, 0.35);
  const STEEL = mat('#BAC2CB', 0.28, 0.35);
  const BRONZE = mat('#B8863B', 0.32, 0.35);
  const BRONZE_D = mat('#94672A', 0.4, 0.3);
  const LEATHER = mat('#5E3F27', 0.8);
  const ROPE = mat('#C9B07A', 0.95);
  const WHITE = mat('#F4F1EA', 0.85);
  const BLACK = mat('#1C1B20', 0.7);
  const BLUE = mat('#2F5FA8', 0.6);
  const SHIRT = mat(look.shirt, 0.6);
  const SKIN = mat(look.skin, 0.55);
  const HAIR = mat(look.hairColor, 0.8);
  const shade = (hex: string, f: number): string => `#${new THREE.Color(hex).multiplyScalar(f).getHexString()}`;
  const tone = (list: readonly string[]): string => {
    const s = `${look.shirt}|${look.hairColor}|${look.skin}|${look.hatColor}|${look.hair}`;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return list[(h >>> 0) % list.length];
  };
  const jit = (i: number): number => {
    const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  };

  // ── Shapes ──
  const rot = <O extends THREE.Object3D>(o: O, x: number, y: number, z: number, order: 'XYZ' | 'YXZ' = 'XYZ'): O => {
    o.rotation.order = order;
    o.rotation.set(x, y, z);
    return o;
  };
  const cyl = (rt: number, rb: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 20): THREE.Mesh => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    o.position.set(x, y, z);
    return o;
  };
  const dome = (r: number, m: THREE.Material, x: number, y: number, z: number, sy = 1): THREE.Mesh => {
    const o = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m);
    o.position.set(x, y, z);
    o.scale.y = sy;
    return o;
  };
  const striped = (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, n: number, a: THREE.Material, b: THREE.Material): void => {
    for (let i = 0; i < n; i++) put(parent, box(w, h / n + 0.002, d, i % 2 ? b : a, x, y + h / 2 - (i + 0.5) * (h / n), z, 0.01));
  };

  /** Hair under a helmet or hat goes: all of it, or only what sits on top (cones, the top block, the swoop). */
  const dropHair = (all: boolean): void => {
    const hc = new THREE.Color(look.hairColor).getHex();
    for (const o of [...av.head.children]) {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!(o as THREE.Mesh).isMesh || o.userData.beard || !m || !m.color || m.roughness !== 0.8 || m.color.getHex() !== hc) continue;
      if (all || o.position.y >= 0.42) o.removeFromParent();
    }
  };

  /** A piece hung from the hips that follows the legs: it opens out (depth and width) as the legs swing apart or
   *  sideways, and bends forward with them (sitting, kneeling). hw/hd: the garment's own half width and depth at the
   *  hem, the same for every piece of one garment so they move together. */
  const hang = (mesh: THREE.Mesh, hw: number, hd: number): void => {
    mesh.updateMatrix();
    const M = mesh.matrix.clone();
    const Mi = M.clone().invert();
    const N = new THREE.Matrix3().getNormalMatrix(M);
    const Ni = N.clone().invert();
    const geo = mesh.geometry.clone();
    mesh.geometry = geo;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const nor = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
    const n = pos.count;
    const base = new Float32Array(n * 3);
    const baseN = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      base[i * 3] = v.x;
      base[i * 3 + 1] = v.y;
      base[i * 3 + 2] = v.z;
      if (nor) {
        v.fromBufferAttribute(nor, i).applyMatrix3(N);
        baseN[i * 3] = v.x;
        baseN[i * 3 + 1] = v.y;
        baseN[i * 3 + 2] = v.z;
      }
    }
    mesh.frustumCulled = false;
    const HW = Math.max(hw, 0.42);
    const HD = Math.max(hd, 0.24);
    let key = '';
    const orig = mesh.updateMatrixWorld.bind(mesh);
    mesh.updateMatrixWorld = (force?: boolean): void => {
      const lx = av.lLeg.rotation.x;
      const rx = av.rLeg.rotation.x;
      const side = Math.max(0, av.lLeg.rotation.z, -av.rLeg.rotation.z);
      const k = `${lx.toFixed(3)},${rx.toFixed(3)},${side.toFixed(3)}`;
      if (k !== key) {
        key = k;
        const mean = -(lx + rx) / 2;
        const sinH = Math.sin(Math.min(Math.PI / 2, Math.abs(lx - rx) / 2));
        const sinS = Math.sin(Math.min(Math.PI / 2, side));
        for (let i = 0; i < n; i++) {
          const X0 = base[i * 3];
          const Y = base[i * 3 + 1];
          const Z0 = base[i * 3 + 2];
          const r = Math.max(0, -Y);
          const kz = Math.max(1, (r * sinH + 0.235) / HD);
          const kx = Math.max(1, (0.415 + r * sinS) / HW);
          const X = X0 * kx;
          const Z = Z0 * kz;
          let w = Math.min(1, r / 0.35);
          w = w * w * (3 - 2 * w);
          const a = -mean * w;
          const c = Math.cos(a);
          const s = Math.sin(a);
          v.set(X, Y * c - Z * s, Y * s + Z * c).applyMatrix4(Mi);
          pos.setXYZ(i, v.x, v.y, v.z);
          if (nor) {
            const nx = baseN[i * 3] / kx;
            const ny = baseN[i * 3 + 1];
            const nz = baseN[i * 3 + 2] / kz;
            v.set(nx, ny * c - nz * s, ny * s + nz * c).applyMatrix3(Ni).normalize();
            nor.setXYZ(i, v.x, v.y, v.z);
          }
        }
        pos.needsUpdate = true;
        if (nor) nor.needsUpdate = true;
      }
      orig(force);
    };
  };

  /** Bakes a taper into a box: top width/depth at the top, its own size at the bottom (flare < 1 widens early). */
  const taper = (mesh: THREE.Mesh, tw: number, td: number, flare: number): void => {
    const geo = mesh.geometry.clone();
    mesh.geometry = geo;
    geo.computeBoundingBox();
    const bb = geo.boundingBox as THREE.Box3;
    const W = bb.max.x - bb.min.x;
    const Dp = bb.max.z - bb.min.z;
    const span = bb.max.y - bb.min.y || 1;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const t = Math.pow(Math.min(1, Math.max(0, (bb.max.y - pos.getY(i)) / span)), flare);
      pos.setX(i, pos.getX(i) * (tw / W + (1 - tw / W) * t));
      pos.setZ(i, pos.getZ(i) * (td / Dp + (1 - td / Dp) * t));
    }
    // Normals kept as they were: recomputing them creases the rounded edges, and the slope is small.
    pos.needsUpdate = true;
  };

  /** A skirt, robe or kilt hung from the hips. Returns its hem's half width/depth for the pieces that go with it. */
  const skirt = (m: THREE.Material, len: number, top: [number, number], hem: [number, number], y0 = 0.08, flare = 1): [number, number] => {
    const s = box(hem[0], len, hem[1], m, 0, y0 - len / 2, 0, 0.05);
    taper(s, top[0], top[1], flare);
    put(hips, s);
    hang(s, hem[0] / 2, hem[1] / 2);
    return [hem[0] / 2, hem[1] / 2];
  };
  /** A band round a skirt's hem. */
  const hemBand = (m: THREE.Material, len: number, hem: [number, number], y0 = 0.08, h = 0.06): void => {
    const b = box(hem[0] + 0.02, h, hem[1] + 0.02, m, 0, y0 - len + h / 2, 0, 0.02);
    put(hips, b);
    hang(b, hem[0] / 2, hem[1] / 2);
  };
  /** One loose piece on the hips (a strip, a panel, a sash end) that moves with a garment of hem hw/hd. */
  const hangPiece = (o: THREE.Mesh, hw: number, hd: number): void => {
    put(hips, o);
    hang(o, hw, hd);
  };
  /** Pteruges / tassets: strips all round the hips. */
  const strips = (mA: THREE.Material, mB: THREE.Material, len: number, y0 = 0.06, w = 0.1): void => {
    const hd = 0.25;
    const hw = 0.46;
    let i = 0;
    for (const z of [hd, -hd]) for (let x = -0.33; x < 0.34; x += 0.11) hangPiece(box(w, len, 0.03, i++ % 2 ? mB : mA, x, y0 - len / 2, z, 0.01), hw, hd);
    for (const sx of [-1, 1]) for (let z = -0.16; z < 0.17; z += 0.107) hangPiece(rot(box(w, len, 0.03, i++ % 2 ? mB : mA, sx * hw, y0 - len / 2, z, 0.01), 0, Math.PI / 2, 0), hw, hd);
  };

  /** Something that hangs and swings back with the back leg: a cloak from the shoulders (torso) or coat tails from
   *  the hips. Seated, a cloak shortens to the seat and tails lie back on it. */
  const swing = (parent: THREE.Object3D, g: THREE.Group, base: number, gain: number, fromTorso: boolean, len: number): void => {
    put(parent, g);
    const orig = g.updateMatrixWorld.bind(g);
    g.updateMatrixWorld = (force?: boolean): void => {
      const lx = av.lLeg.rotation.x;
      const rx = av.rLeg.rotation.x;
      const sit = Math.min(-lx, -rx);
      let r = base + gain * Math.max(0, lx, rx);
      let sy = 1;
      if (fromTorso) {
        r -= av.torso.rotation.x;
        if (sit > 0.6) sy = Math.max(0.3, Math.min(1, (g.position.y + 0.02) / len));
      } else if (sit > 0.6) r = Math.max(r, sit * 0.95);
      g.rotation.x = r;
      g.scale.y = sy;
      orig(force);
    };
  };
  const cloak = (m: THREE.Material, len: number, w = 0.86, x = 0, trim: THREE.Material | null = null): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 0.78, -0.25);
    g.add(box(w, len, 0.04, m, 0, -len / 2, 0, 0.02));
    if (trim) g.add(box(w + 0.02, 0.05, 0.05, trim, 0, -len + 0.025, 0, 0.015));
    swing(av.torso, g, 0.08, 0.6, true, len);
    return g;
  };
  const tails = (m: THREE.Material, len: number): void => {
    const g = new THREE.Group();
    g.position.set(0, 0.12, -0.235);
    for (const sx of [-1, 1]) g.add(box(0.37, len, 0.04, m, sx * 0.19, -len / 2, 0, 0.015));
    swing(hips, g, 0.05, 0.85, false, len);
  };

  // ── Shared pieces ──
  const belt = (m: THREE.Material, y = 0.1, h = 0.07, buckle: THREE.Material | null = null): void => {
    T(box(0.85, h, 0.45, m, 0, y, 0, 0.02));
    if (buckle) T(box(0.12, h + 0.03, 0.03, buckle, 0, y, 0.235, 0.01));
  };
  const boots = (m: THREE.Material): void => {
    for (const leg of legs) put(leg, box(0.43, 0.44, 0.43, m, 0, -0.58, 0, 0.04), box(0.47, 0.1, 0.47, m, 0, -0.34, 0, 0.03));
  };
  const collar = (rows: number): void => {
    T(box(0.84, 0.04, 0.44, GOLD, 0, 0.8, 0, 0.015));
    for (let i = 0; i < rows; i++) {
      const m = i % 2 ? BLUE : GOLD;
      const w = 0.82 - i * 0.09;
      for (const z of [0.212, -0.212]) T(box(w, 0.075, 0.03, m, 0, 0.75 - i * 0.075, z, 0.012));
    }
  };
  const tricorn = (m: THREE.Material, trim: THREE.Material | null): void => {
    if (!hatFree) return;
    dropHair(false);
    // A triangular brim plate (a three-sided cylinder has a corner at the front), the crown, three cocked-up sides.
    H(cyl(0.5, 0.5, 0.03, m, 0, 0.52, 0, 3), box(0.48, 0.2, 0.48, m, 0, 0.62, -0.01, 0.08));
    const ri = 0.25;
    const len = 2 * Math.sqrt(3) * ri + 0.05;
    for (const yaw of [Math.PI, Math.PI / 3, -Math.PI / 3]) {
      const side = rot(box(len, 0.17, 0.05, m, Math.sin(yaw) * ri, 0.6, Math.cos(yaw) * ri, 0.02), 0.28, yaw, 0, 'YXZ');
      if (trim) side.add(box(len, 0.025, 0.06, trim, 0, 0.085, 0));
      H(side);
    }
  };
  const brimHat = (m: THREE.Material, band: THREE.Material, rBrim: number, rCrown: number, hCrown: number, curl: boolean): void => {
    if (!hatFree) return;
    dropHair(false);
    H(cyl(rBrim, rBrim, 0.035, m, 0, 0.53, 0, 26), cyl(rCrown * 0.88, rCrown, hCrown, m, 0, 0.53 + hCrown / 2, 0, 20), cyl(rCrown + 0.008, rCrown + 0.008, 0.05, band, 0, 0.575, 0, 20));
    if (curl) for (const sx of [-1, 1]) H(rot(box(0.14, 0.03, rBrim * 1.25, m, sx * (rBrim - 0.05), 0.565, 0, 0.012), 0, 0, sx * 0.55));
  };
  const topHat = (m: THREE.Material): void => {
    if (!hatFree) return;
    dropHair(false);
    H(cyl(0.4, 0.4, 0.04, m, 0, 0.52, 0, 24), cyl(0.25, 0.25, 0.44, m, 0, 0.75, 0, 20), cyl(0.256, 0.256, 0.07, mat('#3A3A44', 0.6), 0, 0.58, 0, 20));
  };
  /** A diagonal drape across the chest and back (one shoulder): +1 over the left shoulder, -1 over the right. */
  const drape = (m: THREE.Material, w: number, over: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(0, 0.43, 0);
    g.rotation.z = -over * 0.66;
    g.add(box(w, 1.12, 0.47, m, 0, 0, 0, 0.05));
    T(g);
    return g;
  };
  /** A crossed collar (kimono, hanfu): two bands meeting at the chest. */
  const crossCollar = (m: THREE.Material, deep: number): void => {
    const band = (x0: number, y0: number, x1: number, y1: number, z: number): void => {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      T(rot(box(0.09, len, 0.03, m, (x0 + x1) / 2, (y0 + y1) / 2, z, 0.01), 0, 0, Math.atan2(-dx, dy)));
    };
    band(-0.17, 0.8, 0.02, deep, 0.212);
    band(0.17, 0.8, -0.3, deep - 0.06, 0.218);
    T(box(0.44, 0.06, 0.1, m, 0, 0.8, -0.16, 0.02));
  };
  const wideSleeves = (m: THREE.Material, cuff: THREE.Material | null, big: boolean): void => {
    for (const [arm] of arms) {
      put(arm, box(0.43, 0.5, 0.43, m, 0, -0.15, 0, 0.04), box(0.41, big ? 0.46 : 0.4, big ? 0.24 : 0.2, m, 0, big ? -0.4 : -0.37, big ? -0.29 : -0.27, 0.05));
      if (big) put(arm, box(0.52, 0.26, 0.5, m, 0, -0.32, -0.02, 0.06));
      if (cuff) put(arm, box(big ? 0.53 : 0.44, 0.05, big ? 0.51 : 0.44, cuff, 0, big ? -0.44 : -0.39, -0.02, 0.015));
    }
  };

  // ── The outfits ──
  const outfits: Record<PeriodItem, () => void> = {
    toga: () => {
      const cloth = mat('#FAF6EC', 0.9);
      const border = mat('#7A2E5A', 0.8);
      const g = drape(cloth, 0.34, -1);
      g.add(box(0.06, 1.12, 0.48, border, 0.17, 0, 0, 0.02));
      const len = 0.62;
      const hem: [number, number] = [0.94, 0.58];
      skirt(cloth, len, [0.84, 0.44], hem, 0.06);
      hemBand(border, len, hem, 0.06, 0.05);
      // A laurel wreath, open at the front.
      const leaf = mat('#5C8A3A', 0.7);
      const R = 0.335;
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        if (a < 0.5 || a > Math.PI * 2 - 0.5) continue;
        const sa = Math.sin(a);
        const ca = Math.cos(a);
        const x = R * Math.sign(sa) * Math.pow(Math.abs(sa), 0.6);
        const z = R * Math.sign(ca) * Math.pow(Math.abs(ca), 0.6);
        for (const row of [0, 1]) H(rot(box(0.11, 0.045, 0.06, leaf, x, 0.45 + row * 0.055, z, 0.015), 0, a, (row ? -1 : 1) * 0.4));
      }
    },
    legionary: () => {
      for (let i = 0; i < 5; i++) T(box(0.87, 0.105, 0.47, IRON, 0, 0.2 + i * 0.12, 0, 0.03));
      for (const sx of [-1, 1]) T(box(0.3, 0.06, 0.48, IRON, sx * 0.27, 0.8, 0, 0.02));
      for (const [arm] of arms) put(arm, box(0.44, 0.1, 0.44, IRON, 0, 0.04, 0, 0.03), box(0.43, 0.1, 0.43, IRON, 0, -0.06, 0, 0.03));
      belt(LEATHER, 0.07, 0.08);
      for (const x of [-0.24, -0.08, 0.08, 0.24]) T(box(0.06, 0.06, 0.02, BRONZE, x, 0.07, 0.235, 0.01));
      strips(LEATHER, mat('#4A3020', 0.8), 0.32, 0.04);
      if (hatFree) {
        dropHair(true);
        H(box(0.62, 0.24, 0.62, IRON, 0, 0.6, -0.01, 0.11), box(0.64, 0.06, 0.64, IRON, 0, 0.5, 0, 0.02));
        H(box(0.6, 0.16, 0.06, IRON, 0, 0.42, -0.31, 0.02), rot(box(0.64, 0.05, 0.2, IRON, 0, 0.36, -0.37, 0.02), -0.35, 0, 0));
        for (const sx of [-1, 1]) H(box(0.05, 0.28, 0.22, IRON, sx * 0.305, 0.3, 0.1, 0.02));
        H(box(0.05, 0.08, 0.05, IRON, 0, 0.76, 0), box(0.12, 0.2, 0.66, mat('#C62828', 0.9), 0, 0.86, -0.02, 0.05));
      }
    },
    hoplite: () => {
      T(box(0.87, 0.66, 0.47, BRONZE, 0, 0.44, 0, 0.08));
      for (const sx of [-1, 1]) T(box(0.3, 0.12, 0.03, BRONZE_D, sx * 0.17, 0.6, 0.24, 0.02), box(0.2, 0.06, 0.48, BRONZE, sx * 0.28, 0.79, 0, 0.02));
      T(box(0.04, 0.3, 0.03, BRONZE_D, 0, 0.3, 0.24));
      skirt(SHIRT, 0.36, [0.84, 0.44], [0.9, 0.52], 0.08);
      strips(WHITE, mat('#E2DACA', 0.85), 0.26, 0.08);
      const red = mat('#B3261E', 0.85);
      cloak(red, 1.4);
      T(box(0.86, 0.06, 0.16, red, 0, 0.8, -0.16, 0.02));
      for (const sx of [-1, 1]) T(box(0.08, 0.08, 0.04, BRONZE, sx * 0.3, 0.76, 0.22, 0.02));
      if (hatFree) {
        dropHair(true);
        // Open at the front: the face shows between the cheek pieces.
        H(box(0.62, 0.26, 0.62, BRONZE, 0, 0.6, -0.01, 0.12), box(0.64, 0.06, 0.08, BRONZE, 0, 0.5, 0.29, 0.02));
        for (const sx of [-1, 1]) H(box(0.06, 0.42, 0.46, BRONZE, sx * 0.3, 0.3, 0, 0.03));
        H(box(0.62, 0.42, 0.06, BRONZE, 0, 0.3, -0.3, 0.03));
        const crest = mat('#C62828', 0.95);
        H(box(0.06, 0.14, 0.24, BRONZE, 0, 0.78, 0), box(0.12, 0.28, 0.72, crest, 0, 0.95, -0.04, 0.06), box(0.12, 0.34, 0.12, crest, 0, 0.8, -0.42, 0.05));
      }
    },
    pharaoh: () => {
      collar(4);
      for (const [arm] of arms) put(arm, box(0.42, 0.07, 0.42, GOLD, 0, -0.02, 0, 0.02));
      const hem: [number, number] = [0.9, 0.56];
      skirt(mat('#FBF8EF', 0.85), 0.42, [0.84, 0.44], hem, 0.08);
      belt(GOLD, 0.08, 0.08);
      hangPiece(rot(box(0.22, 0.34, 0.03, GOLD, 0, -0.11, 0.27, 0.01), -0.14, 0, 0), hem[0] / 2, hem[1] / 2);
      if (hatFree) {
        dropHair(true);
        // Striped nemes: the cap, sides and back, with flaps down the chest on each side of the face.
        H(box(0.62, 0.1, 0.62, GOLD, 0, 0.54, -0.01, 0.05));
        for (let k = -2; k <= 2; k++) H(box(0.06, 0.102, 0.62, BLUE, k * 0.12, 0.54, -0.01));
        for (const sx of [-1, 1]) striped(av.head, 0.07, 0.5, 0.52, sx * 0.315, 0.28, -0.03, 7, GOLD, BLUE);
        striped(av.head, 0.64, 0.52, 0.08, 0, 0.28, -0.3, 7, GOLD, BLUE);
        H(box(0.64, 0.06, 0.05, GOLD, 0, 0.49, 0.29, 0.02), box(0.16, 0.24, 0.08, GOLD, 0, -0.04, -0.3, 0.03));
        for (const sx of [-1, 1]) striped(av.torso, 0.15, 0.4, 0.06, sx * 0.27, 0.62, 0.228, 5, GOLD, BLUE);
      }
    },
    egyptian: () => {
      collar(2);
      skirt(mat('#FBF8EF', 0.85), 0.36, [0.84, 0.44], [0.9, 0.54], 0.08);
      belt(mat('#FBF8EF', 0.85), 0.08, 0.07);
      if (hatFree) H(box(0.59, 0.06, 0.59, BLUE, 0, 0.45, 0, 0.02), box(0.08, 0.06, 0.03, GOLD, 0, 0.45, 0.3, 0.01));
    },
    caveman: () => {
      const fur = mat('#9B7046', 1);
      const dark = mat('#6E4B2C', 1);
      // Bare right side: skin on the right chest and arm, the fur over the left shoulder.
      T(box(0.41, 0.41, 0.41, SKIN, -0.205, 0.605, 0, 0.03));
      put(av.rArm, box(0.4, 0.51, 0.4, SKIN, 0, -0.15, 0, 0.035));
      const g = drape(fur, 0.42, 1);
      g.add(box(0.12, 0.08, 0.02, dark, 0.06, 0.2, 0.24), box(0.1, 0.07, 0.02, dark, -0.08, -0.15, 0.24), box(0.12, 0.08, 0.02, dark, 0.04, 0.1, -0.24));
      const len = 0.34;
      const hem: [number, number] = [0.94, 0.56];
      skirt(fur, len, [0.86, 0.46], hem, 0.08);
      // Jagged hem: diamonds half hidden in the hem, points down.
      const hy = 0.08 - len;
      for (const z of [hem[1] / 2 + 0.005, -hem[1] / 2 - 0.005]) for (let x = -0.4; x < 0.41; x += 0.133) hangPiece(rot(box(0.12, 0.12, 0.03, fur, x, hy, z, 0.01), 0, 0, Math.PI / 4), hem[0] / 2, hem[1] / 2);
      for (const sx of [-1, 1]) for (const z of [-0.14, 0.0, 0.14]) hangPiece(rot(box(0.12, 0.12, 0.03, fur, sx * (hem[0] / 2 + 0.005), hy, z, 0.01), 0, Math.PI / 2, Math.PI / 4, 'YXZ'), hem[0] / 2, hem[1] / 2);
      hangPiece(box(0.14, 0.08, 0.02, dark, 0.2, -0.1, 0.27), hem[0] / 2, hem[1] / 2);
      for (const leg of legs) put(leg, box(0.4, 0.36, 0.4, SKIN, 0, -0.5, 0, 0.035), box(0.42, 0.13, 0.42, fur, 0, -0.74, 0, 0.03));
      // Messy hair tufts on top, the sides and the back (never the face).
      if (hatFree) {
        if (look.hair === 'none') H(box(0.56, 0.14, 0.56, HAIR, 0, 0.49, 0, 0.04));
        const tuft = (x: number, y: number, z: number, rx: number, rz: number, i: number): void => {
          const c = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2 + 0.07 * jit(i), 4), HAIR);
          c.position.set(x, y, z);
          c.rotation.set(rx + (jit(i + 1) - 0.5) * 0.5, jit(i + 2) * 3, rz + (jit(i + 3) - 0.5) * 0.5);
          H(c);
        };
        for (let i = 0; i < 11; i++) {
          const a = i * 2.39996;
          const rr = i === 0 ? 0 : 0.08 + (i % 3) * 0.075;
          tuft(Math.sin(a) * rr, 0.58 + 0.03 * jit(i + 7), Math.cos(a) * rr - 0.03, Math.cos(a) * rr * 3, -Math.sin(a) * rr * 3, i);
        }
        for (const sx of [-1, 1]) tuft(sx * 0.29, 0.42, -0.1, 0, -sx * 1.2, 20 + sx);
        tuft(0, 0.38, -0.29, -1.2, 0, 30);
        for (const sx of [-1, 1]) tuft(sx * 0.16, 0.3, -0.28, -1.1, -sx * 0.4, 33 + sx);
      }
    },
    knight: () => {
      const coat = mat(tone(['#B3261E', '#2F5FA8', '#2E7D4F', '#D9B44A', '#6B2A4E', '#EDE6D6', '#1F3A5F']), 0.75);
      T(box(0.84, 0.6, 0.44, coat, 0, 0.36, 0, 0.04));
      skirt(coat, 0.4, [0.86, 0.46], [0.92, 0.54], 0.08);
      belt(LEATHER, 0.12, 0.07, GOLD);
      for (const [arm] of arms) put(arm, box(0.47, 0.2, 0.47, STEEL, 0, 0.04, 0, 0.06));
      for (const leg of legs) put(leg, box(0.42, 0.34, 0.42, STEEL, 0, -0.6, 0, 0.04), box(0.42, 0.08, 0.46, STEEL, 0, -0.76, 0.02, 0.02));
      if (hatFree) {
        dropHair(true);
        H(box(0.62, 0.2, 0.62, STEEL, 0, 0.6, -0.01, 0.1));
        for (const sx of [-1, 1]) H(box(0.06, 0.44, 0.58, STEEL, sx * 0.3, 0.3, -0.02, 0.03), box(0.05, 0.08, 0.08, IRON, sx * 0.335, 0.5, 0.05, 0.02));
        H(box(0.62, 0.44, 0.06, STEEL, 0, 0.3, -0.3, 0.03));
        // The visor, raised up off the face.
        const visor = rot(box(0.64, 0.2, 0.08, STEEL, 0, 0.66, 0.26, 0.03), -0.9, 0, 0);
        visor.add(box(0.48, 0.03, 0.02, BLACK, 0, 0.02, 0.04));
        H(visor);
      }
    },
    peasant: () => {
      const hem: [number, number] = [0.9, 0.52];
      skirt(SHIRT, 0.3, [0.84, 0.44], hem, 0.08);
      T(box(0.85, 0.05, 0.45, ROPE, 0, 0.1, 0, 0.02), box(0.08, 0.07, 0.06, ROPE, 0.18, 0.1, 0.23, 0.02));
      hangPiece(box(0.035, 0.22, 0.035, ROPE, 0.16, -0.02, 0.27, 0.01), hem[0] / 2, hem[1] / 2);
      const hood = mat('#6E5638', 0.95);
      T(box(0.7, 0.1, 0.5, hood, 0, 0.78, -0.01, 0.05), rot(box(0.5, 0.34, 0.14, hood, 0, 0.64, -0.27, 0.06), 0.12, 0, 0), box(0.5, 0.16, 0.18, hood, 0, 0.84, -0.25, 0.06));
    },
    noble: () => {
      const cape = mat(tone(['#22395B', '#2F5D50', '#8E1B2B', '#3A2A4A']), 0.7);
      cloak(cape, 0.86, 0.6, 0.14, GOLD);
      T(box(0.34, 0.06, 0.5, cape, 0.24, 0.82, 0, 0.02), box(0.3, 0.3, 0.04, cape, 0.24, 0.68, 0.225, 0.02));
      for (let i = 0; i < 4; i++) T(box(0.05, 0.05, 0.02, GOLD, 0, 0.66 - i * 0.14, 0.21, 0.01));
      belt(LEATHER, 0.08, 0.06);
      skirt(SHIRT, 0.22, [0.84, 0.44], [0.94, 0.54], 0.06, 0.7);
      if (hatFree) {
        dropHair(false);
        H(rot(box(0.66, 0.1, 0.64, BLACK, 0.03, 0.55, 0, 0.05), 0, 0, -0.08));
        H(rot(box(0.05, 0.42, 0.09, mat('#F1EBDD', 0.9), 0.26, 0.72, -0.08, 0.025), -0.7, 0, -0.25));
      }
    },
    monk: () => {
      const len = 0.78;
      const hem: [number, number] = [0.98, 0.62];
      skirt(SHIRT, len, [0.84, 0.44], hem, 0.06);
      T(box(0.86, 0.05, 0.46, ROPE, 0, 0.12, 0, 0.02));
      hangPiece(box(0.04, 0.5, 0.04, ROPE, 0.3, -0.16, 0.32, 0.01), hem[0] / 2, hem[1] / 2);
      T(box(0.72, 0.1, 0.5, SHIRT, 0, 0.78, -0.01, 0.05), box(0.56, 0.4, 0.2, SHIRT, 0, 0.82, -0.32, 0.08));
      for (const [arm] of arms) put(arm, box(0.48, 0.24, 0.48, SHIRT, 0, -0.26, 0, 0.05));
    },
    viking: () => {
      const fur = mat('#7A6650', 1);
      cloak(mat('#5A2E24', 0.9), 1.1);
      T(box(0.96, 0.18, 0.56, fur, 0, 0.77, -0.01, 0.08));
      for (let i = 0; i < 6; i++) T(rot(box(0.14, 0.1, 0.1, fur, -0.4 + i * 0.16, 0.84, -0.22 + (i % 2) * 0.05, 0.04), 0, jit(i) * 1.5, (jit(i + 3) - 0.5) * 0.6));
      belt(LEATHER, 0.1, 0.08, IRON);
      skirt(SHIRT, 0.28, [0.84, 0.44], [0.9, 0.52], 0.08);
      if (hatFree) {
        dropHair(false);
        const d = dome(0.355, IRON, 0, 0.45, 0, 0.9);
        for (const yaw of [0, Math.PI / 2]) {
          const band = new THREE.Mesh(new THREE.TorusGeometry(0.356, 0.02, 6, 20, Math.PI), IRON);
          band.rotation.y = yaw;
          d.add(band);
        }
        H(d, cyl(0.36, 0.365, 0.08, IRON, 0, 0.46, 0, 22));
      }
    },
    samurai: () => {
      const lac = mat('#1E1E24', 0.35);
      const lace = mat('#B3261E', 0.7);
      for (let i = 0; i < 5; i++) T(box(0.87, 0.1, 0.47, lac, 0, 0.18 + i * 0.12, 0, 0.03));
      for (let i = 0; i < 4; i++) T(box(0.875, 0.022, 0.475, lace, 0, 0.24 + i * 0.12, 0));
      T(box(0.6, 0.1, 0.47, lac, 0, 0.75, 0, 0.03));
      // Sode: big plates on the outside of each upper arm.
      for (const [arm, side] of arms) {
        put(arm, box(0.45, 0.06, 0.48, lac, side * 0.02, 0.1, 0, 0.02));
        for (let j = 0; j < 4; j++) put(arm, box(0.07, 0.12, 0.48, lac, side * 0.25, 0.02 - j * 0.13, 0, 0.02), box(0.075, 0.02, 0.485, lace, side * 0.25, -0.05 - j * 0.13, 0));
      }
      // Kusazuri: plated panels round the hips.
      const hw = 0.47;
      const hd = 0.27;
      const len = 0.34;
      const panel = (w: number, d: number, x: number, z: number): void => {
        hangPiece(box(w, len, d, lac, x, 0.06 - len / 2, z, 0.015), hw, hd);
        for (const y of [-0.05, -0.16]) hangPiece(box(w + 0.005, 0.02, d + 0.005, lace, x, 0.06 + y - 0.02, z), hw, hd);
      };
      for (const z of [0.25, -0.25]) for (const sx of [-1, 1]) panel(0.4, 0.04, sx * 0.21, z);
      for (const sx of [-1, 1]) panel(0.04, 0.44, sx * 0.45, 0);
      if (hatFree) {
        dropHair(false);
        H(dome(0.36, lac, 0, 0.46, 0, 0.85), cyl(0.05, 0.06, 0.05, lac, 0, 0.77, 0, 10));
        H(rot(box(0.56, 0.04, 0.14, lac, 0, 0.48, 0.3, 0.015), -0.3, 0, 0));
        for (let i = 0; i < 3; i++) {
          H(rot(box(0.74 + i * 0.1, 0.1, 0.07, lac, 0, 0.42 - i * 0.1, -(0.33 + i * 0.04), 0.02), -0.35, 0, 0));
          H(rot(box(0.76 + i * 0.1, 0.02, 0.075, lace, 0, 0.37 - i * 0.1, -(0.345 + i * 0.04)), -0.35, 0, 0));
          for (const sx of [-1, 1]) H(rot(box(0.07, 0.1, 0.46, lac, sx * (0.36 + i * 0.04), 0.42 - i * 0.1, -0.08, 0.02), 0, 0, sx * 0.35));
        }
        for (const sx of [-1, 1]) H(rot(box(0.06, 0.16, 0.14, lac, sx * 0.39, 0.44, 0.18, 0.02), 0, sx * 0.5, 0));
        // A small plain crest at the front.
        H(box(0.1, 0.05, 0.03, GOLD, 0, 0.56, 0.34, 0.01));
        for (const sx of [-1, 1]) H(rot(box(0.04, 0.2, 0.02, GOLD, sx * 0.07, 0.65, 0.34, 0.01), 0, 0, -sx * 0.5));
      }
    },
    kimono: () => {
      skirt(SHIRT, 0.8, [0.84, 0.44], [0.92, 0.54], 0.06);
      crossCollar(mat('#F2EEE4', 0.8), 0.4);
      const obi = mat('#D6B25E', 0.6);
      T(box(0.86, 0.24, 0.46, obi, 0, 0.22, 0, 0.03), box(0.87, 0.03, 0.47, mat('#7A2E2E', 0.7), 0, 0.22, 0), box(0.4, 0.22, 0.14, obi, 0, 0.26, -0.29, 0.05));
      wideSleeves(SHIRT, null, false);
    },
    hanfu: () => {
      const trim = mat('#2A1E1E', 0.8);
      const len = 0.8;
      const hem: [number, number] = [1.0, 0.62];
      skirt(SHIRT, len, [0.84, 0.44], hem, 0.06);
      hemBand(trim, len, hem, 0.06, 0.06);
      crossCollar(trim, 0.38);
      const sash = mat('#E3C16F', 0.7);
      T(box(0.86, 0.12, 0.46, sash, 0, 0.18, 0, 0.02));
      for (const sx of [-1, 1]) hangPiece(box(0.06, 0.36, 0.03, sash, sx * 0.06, -0.05, 0.27, 0.01), hem[0] / 2, hem[1] / 2);
      wideSleeves(SHIRT, trim, true);
    },
    desert: () => {
      skirt(SHIRT, 0.8, [0.84, 0.44], [0.96, 0.6], 0.06);
      belt(mat('#8A6A3A', 0.85), 0.14, 0.07);
      if (hatFree) {
        dropHair(true);
        const scarf = mat('#F4F1EA', 0.95);
        const cord = mat('#1C1B20', 0.8);
        H(box(0.63, 0.12, 0.63, scarf, 0, 0.54, -0.01, 0.05), box(0.64, 0.06, 0.06, scarf, 0, 0.49, 0.29, 0.02));
        for (const sx of [-1, 1]) H(box(0.07, 0.62, 0.5, scarf, sx * 0.315, 0.22, -0.04, 0.03));
        H(box(0.66, 0.72, 0.08, scarf, 0, 0.18, -0.31, 0.03));
        for (const yy of [0.56, 0.62]) {
          H(box(0.68, 0.045, 0.045, cord, 0, yy, 0.33), box(0.68, 0.045, 0.045, cord, 0, yy, -0.34));
          for (const sx of [-1, 1]) H(box(0.045, 0.045, 0.68, cord, sx * 0.335, yy, -0.005));
        }
      }
    },
    pirate: () => {
      const sash = mat('#B3261E', 0.85);
      T(box(0.87, 0.16, 0.47, sash, 0, 0.12, 0, 0.03), box(0.14, 0.14, 0.08, sash, 0.3, 0.12, 0.22, 0.03));
      hangPiece(rot(box(0.1, 0.3, 0.04, sash, 0.33, -0.1, 0.24, 0.015), 0, 0, 0.08), 0.42, 0.26);
      hangPiece(rot(box(0.08, 0.24, 0.04, sash, 0.42, -0.08, 0.2, 0.015), 0, 0, 0.2), 0.42, 0.26);
      tricorn(BLACK, null);
      boots(mat('#1E1A18', 0.55));
    },
    colonial: () => {
      const vest = mat('#D8C9A3', 0.8);
      T(box(0.34, 0.66, 0.03, vest, 0, 0.42, 0.205, 0.01));
      for (let i = 0; i < 4; i++) T(box(0.04, 0.04, 0.02, GOLD, 0, 0.62 - i * 0.13, 0.222, 0.01));
      T(box(0.16, 0.12, 0.04, WHITE, 0, 0.72, 0.215, 0.02));
      for (const [arm] of arms) put(arm, box(0.43, 0.1, 0.43, mat('#E6DFCF', 0.8), 0, -0.36, 0, 0.03));
      tails(SHIRT, 0.62);
      for (const sx of [-1, 1]) hangPiece(box(0.16, 0.3, 0.04, SHIRT, sx * 0.33, -0.05, 0.225, 0.015), 0.42, 0.245);
      tricorn(BLACK, null);
    },
    musketeer: () => {
      for (const s of [-1, 1]) T(rot(box(0.09, 1.1, 0.46, WHITE, 0, 0.42, 0, 0.02), 0, 0, s * 0.72));
      T(box(0.86, 0.06, 0.46, WHITE, 0, 0.1, 0, 0.02));
      for (const [arm] of arms) put(arm, box(0.43, 0.12, 0.43, mat('#A8322B', 0.75), 0, -0.35, 0, 0.03));
      tails(SHIRT, 0.6);
      tricorn(BLACK, WHITE);
    },
    cowboy: () => {
      const hat = mat('#7A5634', 0.85);
      brimHat(hat, mat('#3A2A1E', 0.7), 0.5, 0.28, 0.26, true);
      const vest = mat('#4A3426', 0.8);
      for (const sx of [-1, 1]) T(box(0.3, 0.6, 0.03, vest, sx * 0.255, 0.44, 0.205, 0.01), box(0.03, 0.6, 0.42, vest, sx * 0.405, 0.44, 0, 0.01));
      T(box(0.82, 0.6, 0.03, vest, 0, 0.44, -0.205, 0.01));
      const red = mat('#B3261E', 0.85);
      T(box(0.62, 0.09, 0.45, red, 0, 0.77, 0, 0.03), rot(box(0.22, 0.22, 0.03, red, 0, 0.66, 0.218, 0.01), 0, 0, Math.PI / 4));
      belt(LEATHER, 0.06, 0.07, mat('#C9CED6', 0.3, 0.35));
      boots(mat('#5A3A22', 0.6));
    },
    pioneer: () => {
      const susp = mat('#3A2A1E', 0.8);
      for (const sx of [-1, 1]) T(box(0.07, 0.72, 0.03, susp, sx * 0.18, 0.44, 0.207, 0.01), box(0.07, 0.03, 0.42, susp, sx * 0.18, 0.805, 0), box(0.05, 0.05, 0.02, GOLD, sx * 0.18, 0.1, 0.225, 0.01));
      for (const sx of [-1, 1]) T(rot(box(0.07, 0.78, 0.03, susp, 0, 0.44, -0.207, 0.01), 0, 0, sx * 0.42));
      brimHat(mat('#D9BC6A', 1), mat('#7A4A2A', 0.8), 0.52, 0.27, 0.22, false);
    },
    gentleman: () => {
      T(box(0.22, 0.46, 0.03, WHITE, 0, 0.55, 0.205, 0.01), box(0.16, 0.07, 0.04, mat('#141416', 0.6), 0, 0.74, 0.22, 0.02));
      const lapel = mat(shade(look.shirt, 0.7), 0.5);
      for (const sx of [-1, 1]) T(rot(box(0.08, 0.4, 0.03, lapel, sx * 0.14, 0.56, 0.212, 0.01), 0, 0, -sx * 0.3));
      // Frock coat skirts to the knee, open at the front.
      const hw = 0.45;
      const hd = 0.245;
      const len = 0.52;
      const y = 0.08 - len / 2;
      hangPiece(box(0.86, len, 0.04, SHIRT, 0, y, -0.235, 0.015), hw, hd);
      for (const sx of [-1, 1]) {
        hangPiece(box(0.04, len, 0.5, SHIRT, sx * 0.45, y, 0, 0.015), hw, hd);
        hangPiece(box(0.24, len, 0.04, SHIRT, sx * 0.33, y, 0.245, 0.015), hw, hd);
      }
      topHat(mat('#1C1B20', 0.65));
    },
    lady: () => {
      const len = 0.86;
      const hem: [number, number] = [1.3, 1.0];
      skirt(SHIRT, len, [0.84, 0.44], hem, 0.08, 0.75);
      hemBand(WHITE, len, hem, 0.08, 0.06);
      T(box(0.86, 0.07, 0.46, mat(shade(look.shirt, 0.75), 0.6), 0, 0.1, 0, 0.02), box(0.5, 0.05, 0.03, WHITE, 0, 0.78, 0.205, 0.01));
      if (hatFree) {
        dropHair(false);
        const bon = mat('#F1E6D2', 0.9);
        H(box(0.62, 0.56, 0.4, bon, 0, 0.3, -0.09, 0.1), rot(box(0.7, 0.08, 0.24, bon, 0, 0.6, 0.16, 0.03), -0.35, 0, 0));
        for (const sx of [-1, 1]) H(rot(box(0.06, 0.5, 0.22, bon, sx * 0.34, 0.3, 0.16, 0.02), 0, sx * 0.25, 0), box(0.04, 0.24, 0.04, SHIRT, sx * 0.2, 0.02, 0.18, 0.01));
        H(box(0.16, 0.07, 0.06, SHIRT, 0, -0.04, 0.26, 0.02));
      }
    },
    dress: () => {
      skirt(SHIRT, 0.86, [0.84, 0.44], [1.1, 0.8], 0.08);
      T(box(0.86, 0.06, 0.46, mat(shade(look.shirt, 0.8), 0.6), 0, 0.1, 0, 0.02));
    },
  };

  for (const it of items) if (Object.prototype.hasOwnProperty.call(outfits, it)) outfits[it as PeriodItem]();

  for (const o of made)
    o.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
}
