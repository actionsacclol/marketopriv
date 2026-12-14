import { aoSolid } from './kit/ao';
import * as THREE from 'three';
import type { Avatar, Eyes, FaceExtra, Mouth } from './blox3d';
import type { TownLook } from '@shared/town';

// Flat people for the 2.5D style: the town's posed skeleton (every move, blend, seat and walk it already has) read
// joint by joint, seen from the camera, and painted as a flat cartoon person with a bold outline on a card that
// always faces the camera. Front, three-quarter, side and back come from where the head and body point relative to
// the camera, so a turn or a walk across the shot reads right. The card stands in the 3D world: it is lit by the
// mood, blurred by the lens, hidden by what is in front of it and casts its own shadow.

const INK = '#17161C';
const D3 = (): THREE.Vector3 => new THREE.Vector3();

export interface FlatCard {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  depth: THREE.MeshDepthMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  size: number;
}

/** The card's size in world units around the feet: wide enough for a person lying down, tall enough for arms up. */
const CW = 3.2;
const CH = 3.6;
const BELOW = 0.45;

function newCard(size: number): FlatCard {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = Math.round((size * CH) / CW);
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), mat);
  mesh.customDepthMaterial = depth;
  aoSolid(mesh);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;
  return { mesh, mat, depth, canvas, ctx, tex, size };
}

/** A card for this body at a resolution that fits how big it is on screen (sizes change in steps). */
export function cardFor(scene: THREE.Scene, old: FlatCard | null, pxTall: number): FlatCard {
  const want = pxTall > 900 ? 1024 : pxTall > 380 ? 640 : pxTall > 150 ? 384 : 224;
  if (old && old.size === want) return old;
  if (old) {
    scene.remove(old.mesh);
    old.tex.dispose();
    old.mat.dispose();
    old.depth.dispose();
    old.mesh.geometry.dispose();
  }
  const c = newCard(want);
  scene.add(c.mesh);
  return c;
}

export function dropCard(scene: THREE.Scene, c: FlatCard | null): void {
  if (!c) return;
  scene.remove(c.mesh);
  c.tex.dispose();
  c.mat.dispose();
  c.depth.dispose();
  c.mesh.geometry.dispose();
}

const shade = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

/** What someone wears, from the cast's items: uniforms, coats, caps and faces that say who they are. */
interface Outfit {
  coat: string | null;
  shirt: string;
  pants: string;
  belt: string | null;
  buttons: string | null;
  collar: string | null;
  hat: 'none' | 'cap' | 'beanie' | 'crown' | 'tophat' | 'headphones' | 'helmet' | 'army' | 'peaked' | 'pilot' | 'bearskin' | 'nightcap' | 'hood' | 'conductor' | 'chef' | 'hardhat';
  hatColor: string;
  glasses: boolean;
  goggles: boolean;
  mustache: boolean;
  beard: boolean;
  apron: boolean;
  sash: boolean;
  scarf: boolean;
  bow: boolean;
  badge: boolean;
  medal: boolean;
  /** A vest over the shirt (the sleeves stay the shirt's). */
  vest: string | null;
  /** A white name tag on the chest. */
  tag: boolean;
  /** A bright band across the chest (a paramedic). */
  stripe: string | null;
  /** A black bow tie. */
  tie: boolean;
}

function outfitOf(look: TownLook): Outfit {
  const l = look.look;
  const has = (i: string): boolean => look.items.includes(i);
  const o: Outfit = {
    coat: null,
    shirt: l.shirt,
    pants: l.pants,
    belt: null,
    buttons: null,
    collar: null,
    hat: l.hat as Outfit['hat'],
    hatColor: l.hatColor,
    glasses: has('glasses') || l.wear.includes('shades'),
    goggles: has('goggles'),
    mustache: has('mustache'),
    beard: has('beard'),
    apron: has('apron'),
    sash: has('sash'),
    scarf: has('scarf'),
    bow: has('bow'),
    badge: has('badge'),
    medal: has('medal'),
    vest: null,
    tag: has('nametag'),
    stripe: null,
    tie: false,
  };
  if (has('army')) Object.assign(o, { shirt: '#5E6B3A', pants: '#4F5A31', belt: '#3B2E1E', buttons: '#2E3420', hat: 'army', hatColor: '#56633A' });
  if (has('officer')) Object.assign(o, { shirt: '#59603F', pants: '#3E4430', belt: '#3B2A1A', buttons: '#D9B54A', collar: '#3E4430', hat: 'peaked', hatColor: '#4C5236', medal: true });
  if (has('labcoat')) Object.assign(o, { coat: '#F3F4F6', buttons: '#C9CDD4' });
  if (has('pilot')) Object.assign(o, { shirt: '#7A4E2C', pants: '#4A3A2A', belt: '#2E2218', hat: 'pilot', hatColor: '#6B4426', goggles: true, scarf: true });
  if (has('guard')) Object.assign(o, { shirt: '#C2262E', pants: '#1E2130', belt: '#F4F1EA', buttons: '#E7C24A', hat: 'bearskin', hatColor: '#141317' });
  if (has('conductor')) Object.assign(o, { shirt: '#22305A', pants: '#1A2240', buttons: '#E7C24A', hat: 'conductor', hatColor: '#1C2547' });
  if (has('chef')) Object.assign(o, { shirt: '#F4F4F6', pants: '#2A2B33', buttons: '#9AA1AB', hat: 'chef', hatColor: '#FFFFFF', apron: true });
  if (has('worker')) Object.assign(o, { shirt: '#3D6FB6', pants: '#2C3E66', hat: 'hardhat', hatColor: '#F5B70F' });
  if (has('suit')) Object.assign(o, { coat: '#2B2E38', shirt: '#F4F4F6', collar: '#F4F4F6' });
  // Work clothes for everyday stories (2026-12-13).
  if (has('cashier')) Object.assign(o, { shirt: '#E8EBF0', vest: '#2F6FD0', tag: true });
  if (has('waiter')) Object.assign(o, { shirt: '#F7F7F8', vest: '#1E1F24', pants: '#1E1F24', tie: true });
  if (has('scrubs')) Object.assign(o, { shirt: '#3E9C95', pants: '#3E9C95', tag: true });
  if (has('police')) Object.assign(o, { shirt: '#1F2E4F', pants: '#1B2335', belt: '#111215', badge: true, hat: 'peaked', hatColor: '#1A2440' });
  if (has('security')) Object.assign(o, { shirt: '#1D1E22', pants: '#24262C', belt: '#111215', badge: true });
  if (has('paramedic')) Object.assign(o, { shirt: '#1F3E66', pants: '#1F3E66', belt: '#111215', stripe: '#E8E36A' });
  if (has('gown')) Object.assign(o, { shirt: '#BFD8EA', pants: '#BFD8EA', collar: '#A9C7DD' });
  if (has('helmet')) Object.assign(o, { hat: 'helmet', hatColor: '#D8452E' });
  if (has('nightcap')) o.hat = 'nightcap';
  if (has('hood')) o.hat = 'hood';
  if (has('crown')) o.hat = 'crown';
  return o;
}

interface Joints {
  head: THREE.Vector3;
  headFwd: THREE.Vector3;
  headUp: THREE.Vector3;
  neck: THREE.Vector3;
  pelvis: THREE.Vector3;
  bodyFwd: THREE.Vector3;
  sh: [THREE.Vector3, THREE.Vector3];
  el: [THREE.Vector3, THREE.Vector3];
  hand: [THREE.Vector3, THREE.Vector3];
  hip: [THREE.Vector3, THREE.Vector3];
  knee: [THREE.Vector3, THREE.Vector3];
  foot: [THREE.Vector3, THREE.Vector3];
}

function jointsOf(av: Avatar): Joints {
  av.stand.updateMatrixWorld(true);
  const w = (o: THREE.Object3D, x: number, y: number, z: number): THREE.Vector3 => o.localToWorld(new THREE.Vector3(x, y, z));
  const head = w(av.head, 0, 0.27, 0);
  const headFwd = w(av.head, 0, 0.27, 1).sub(head);
  const headUp = w(av.head, 0, 1.27, 0).sub(head);
  const neck = w(av.torso, 0, 0.8, 0);
  const pelvis = w(av.torso, 0, 0.02, 0);
  const bodyFwd = w(av.torso, 0, 0.4, 1).sub(w(av.torso, 0, 0.4, 0));
  const arm = (a: THREE.Object3D): [THREE.Vector3, THREE.Vector3, THREE.Vector3] => [w(a, 0, 0, 0), w(a, 0, -0.36, 0.02), w(a, 0, -0.7, 0)];
  const leg = (g: THREE.Object3D): [THREE.Vector3, THREE.Vector3, THREE.Vector3] => [w(g, 0, 0, 0), w(g, 0, -0.4, 0.02), w(g, 0, -0.8, 0)];
  const [ls, le, lh] = arm(av.lArm);
  const [rs, re, rh] = arm(av.rArm);
  const [lp, lk, lf] = leg(av.lLeg);
  const [rp, rk, rf] = leg(av.rLeg);
  return { head, headFwd, headUp, neck, pelvis, bodyFwd, sh: [ls, rs], el: [le, re], hand: [lh, rh], hip: [lp, rp], knee: [lk, rk], foot: [lf, rf] };
}

export interface FlatFace {
  eyes: Eyes;
  mouth: Mouth;
  extra: FaceExtra;
  /** On a phone call: the right hand holds a phone to the ear (painted here, the arm bent up to it). */
  call?: boolean;
}

/**
 * Paint one person on their card and stand the card where they are, facing the camera.
 * tint = the mood's light on flat colour (white by day, warm at sunset, blue at night).
 */
export function paintFlat(card: FlatCard, av: Avatar, look: TownLook, face: FlatFace, cam: THREE.Camera, tint: THREE.Color, t: number, seed: number, light?: FlatLight): void {
  const J = jointsOf(av);
  const base = new THREE.Vector3();
  av.stand.getWorldPosition(base);
  const k = look.scale;
  // The camera's sideways direction, level, and its forward direction, level.
  const right = D3().set(1, 0, 0).applyQuaternion(cam.quaternion);
  right.y = 0;
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const fwd = D3().set(0, 0, -1).applyQuaternion(cam.quaternion);
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  fwd.normalize();
  const up = D3().set(0, 1, 0);
  const normal = D3().crossVectors(right, up);
  // The card: its bottom a little under the feet, centred on them.
  const cw = CW * k;
  const ch = CH * k;
  const bottom = base.y - BELOW * k;
  card.mesh.scale.set(k, k, 1);
  const m = new THREE.Matrix4().makeBasis(right, up, normal);
  card.mesh.quaternion.setFromRotationMatrix(m);
  card.mesh.position.set(base.x, bottom + ch / 2, base.z);
  card.mat.color.copy(tint);

  const { ctx, canvas } = card;
  const W = canvas.width;
  const H = canvas.height;
  const s = W / cw;
  const P = (v: THREE.Vector3): [number, number] => {
    const dx = v.x - base.x;
    const dz = v.z - base.z;
    const u = dx * right.x + dz * right.z;
    return [W / 2 + u * s, H - (v.y - bottom) * s];
  };
  const depth = (v: THREE.Vector3): number => (v.x - base.x) * fwd.x + (v.z - base.z) * fwd.z;
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const o = outfitOf(look);
  const l = look.look;
  const LW = 0.034 * s;

  // Which way they face, from the camera: front, side (which side) or back.
  const bf = J.bodyFwd.clone();
  bf.y = 0;
  bf.normalize();
  const toward = -(bf.x * fwd.x + bf.z * fwd.z);
  const sideways = bf.x * right.x + bf.z * right.z;
  const hf = J.headFwd.clone();
  hf.y = 0;
  const hlen = hf.length() || 1;
  hf.divideScalar(hlen);
  const hToward = -(hf.x * fwd.x + hf.z * fwd.z);
  const hSide = hf.x * right.x + hf.z * right.z;
  const back = hToward < -0.4;
  const profile = !back && hToward < 0.45;
  const look2d = Math.sign(hSide) || 1;

  const stroke = (pts: Array<[number, number]>, color: string, w: number): void => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = INK;
    ctx.lineWidth = w + LW * 2;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke();
  };

  // Legs, the far one first.
  const legs = [0, 1].sort((a, b) => depth(J.hip[b]) - depth(J.hip[a]));
  const pants = o.pants;
  const shoe = '#2A221D';
  const drawLeg = (i: number): void => {
    const hip = P(J.hip[i]);
    const knee = P(J.knee[i]);
    const foot = P(J.foot[i]);
    stroke([hip, knee, foot], i === legs[0] ? shade(pants, -0.18) : pants, 0.15 * s);
    // The shoe points where the body faces (towards the camera: a round toe; sideways: forward).
    const dir = profile || back ? (Math.abs(sideways) > 0.2 ? Math.sign(sideways) : 0) : 0;
    ctx.beginPath();
    ctx.ellipse(foot[0] + dir * 0.06 * s, foot[1] + 0.02 * s, (dir ? 0.13 : 0.1) * s, 0.065 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = shoe;
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };

  // Arms: the one further from the camera goes behind the body.
  const arms = [0, 1].sort((a, b) => depth(J.sh[b]) - depth(J.sh[a]));
  const sleeve = o.coat ?? o.shirt;
  const drawArm = (i: number, far: boolean): void => {
    const sh = P(J.sh[i]);
    const el = P(J.el[i]);
    const hd = P(J.hand[i]);
    stroke([sh, el, hd], far ? shade(sleeve, -0.16) : sleeve, 0.15 * s);
    ctx.beginPath();
    ctx.arc(hd[0], hd[1], 0.075 * s, 0, Math.PI * 2);
    ctx.fillStyle = l.skin;
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };

  // The body: a soft trapezoid from the shoulders to the hips, as wide as it looks from here.
  const across = Math.max(0.42, Math.abs(toward) * 0.62 + Math.abs(sideways) * 0.34);
  const drawBody = (): void => {
    const n = P(J.neck);
    const p = P(J.pelvis);
    const ax = (p[0] - n[0]) || 0.0001;
    const ay = p[1] - n[1];
    const len = Math.hypot(ax, ay) || 1;
    const nx = -ay / len;
    const ny = ax / len;
    const wt = (across * s) / 2;
    const wb = wt * 0.86;
    const pts: Array<[number, number]> = [
      [n[0] + nx * wt, n[1] + ny * wt],
      [p[0] + nx * wb - (ax / len) * -0.06 * s, p[1] + ny * wb + (ay / len) * 0.06 * s],
      [p[0] - nx * wb + (ax / len) * 0.06 * s, p[1] - ny * wb + (ay / len) * 0.06 * s],
      [n[0] - nx * wt, n[1] - ny * wt],
    ];
    const r = 0.09 * s;
    ctx.beginPath();
    for (let q = 0; q < 4; q++) {
      const [x0, y0] = pts[q];
      const [x1, y1] = pts[(q + 1) % 4];
      const [x2, y2] = pts[(q + 2) % 4];
      if (q === 0) ctx.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
      ctx.arcTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2, r);
    }
    ctx.closePath();
    ctx.fillStyle = o.coat ?? o.vest ?? o.shirt;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Shading down one side, from the mood's sun.
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.moveTo(pts[3][0], pts[3][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.lineTo(pts[2][0] + nx * wb * 0.55, pts[2][1] + ny * wb * 0.55);
    ctx.lineTo(pts[3][0] + nx * wt * 0.55, pts[3][1] + ny * wt * 0.55);
    ctx.fill();
    const mid = (a: number, b2: number, f: number): [number, number] => [n[0] + (p[0] - n[0]) * f + nx * a * wt, n[1] + (p[1] - n[1]) * f + ny * a * wt + b2];
    if (!back) {
      // A coat (or a vest) open over the shirt.
      if (o.coat || o.vest) {
        ctx.fillStyle = o.shirt;
        ctx.beginPath();
        const [a1, a2] = [mid(-0.22, 0, 0), mid(0.22, 0, 0)];
        const c = mid(0, 0, 0.62);
        ctx.moveTo(a1[0], a1[1]);
        ctx.lineTo(a2[0], a2[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = LW * 0.7;
        ctx.beginPath();
        const low = mid(0, 0, 1);
        ctx.moveTo(c[0], c[1]);
        ctx.lineTo(low[0], low[1]);
        ctx.stroke();
      }
      if (o.collar) {
        ctx.fillStyle = o.collar;
        for (const sx of [-1, 1]) {
          const a = mid(sx * 0.05, 0, 0);
          const b2 = mid(sx * 0.5, 0, 0.02);
          const c = mid(sx * 0.12, 0, 0.22);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b2[0], b2[1]);
          ctx.lineTo(c[0], c[1]);
          ctx.fill();
        }
      }
      if (o.apron) {
        ctx.fillStyle = '#F4F1EA';
        const a = mid(-0.6, 0, 0.32);
        const b2 = mid(0.6, 0, 0.32);
        const c = mid(0.7, 0, 1.15);
        const d = mid(-0.7, 0, 1.15);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b2[0], b2[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.lineTo(d[0], d[1]);
        ctx.fill();
      }
      if (o.buttons && Math.abs(toward) > 0.3) {
        ctx.fillStyle = o.buttons;
        for (const f of [0.25, 0.45, 0.65]) {
          const b2 = mid(o.coat ? 0.18 : 0, 0, f);
          ctx.beginPath();
          ctx.arc(b2[0], b2[1], 0.026 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (o.sash) {
        ctx.strokeStyle = '#D8452E';
        ctx.lineWidth = 0.09 * s;
        const a = mid(0.9, 0, 0.02);
        const b2 = mid(-0.9, 0, 0.8);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b2[0], b2[1]);
        ctx.stroke();
      }
      if (o.stripe) {
        ctx.fillStyle = o.stripe;
        const a = mid(-1.3, 0, 0.46);
        const b2 = mid(1.3, 0, 0.46);
        const c = mid(1.3, 0, 0.56);
        const d = mid(-1.3, 0, 0.56);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b2[0], b2[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.lineTo(d[0], d[1]);
        ctx.fill();
      }
      if (o.tag) {
        const c = mid(0.42, 0, 0.3);
        ctx.fillStyle = '#FBFAF5';
        ctx.fillRect(c[0] - 0.075 * s, c[1] - 0.035 * s, 0.15 * s, 0.07 * s);
        ctx.lineWidth = LW * 0.5;
        ctx.strokeStyle = INK;
        ctx.strokeRect(c[0] - 0.075 * s, c[1] - 0.035 * s, 0.15 * s, 0.07 * s);
        ctx.fillStyle = '#2F6FD0';
        ctx.fillRect(c[0] - 0.075 * s, c[1] - 0.035 * s, 0.15 * s, 0.022 * s);
      }
      if (o.tie) {
        const c = mid(0, 0, 0.04);
        ctx.fillStyle = '#141416';
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(c[0], c[1]);
          ctx.lineTo(c[0] + sx * 0.08 * s, c[1] - 0.04 * s);
          ctx.lineTo(c[0] + sx * 0.08 * s, c[1] + 0.04 * s);
          ctx.fill();
        }
      }
      if (o.medal || o.badge) {
        const b2 = mid(-0.42, 0, 0.26);
        ctx.fillStyle = '#E7C24A';
        ctx.beginPath();
        ctx.arc(b2[0], b2[1], 0.04 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = LW * 0.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
    }
    if (o.belt) {
      ctx.strokeStyle = o.belt;
      ctx.lineWidth = 0.07 * s;
      const a = mid(-1.2, 0, 0.84);
      const b2 = mid(1.2, 0, 0.84);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b2[0], b2[1]);
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (o.scarf) {
      ctx.fillStyle = o.hat === 'pilot' ? '#F4F1EA' : o.hatColor;
      ctx.beginPath();
      ctx.ellipse(n[0], n[1] + 0.02 * s, across * 0.42 * s, 0.07 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = LW * 0.8;
      ctx.stroke();
    }
  };

  // The head: big and round, the face drawn the way it points.
  const HR = (k < 0.9 ? 0.36 : 0.33) / 1;
  let headAt = { x: W / 2, y: H * 0.25, r: HR * s, back: false };
  const drawHead = (): void => {
    const [hx, hy] = P(J.head);
    const r = HR * s;
    headAt = { x: hx, y: hy, r, back };
    const roll = Math.atan2(J.headUp.x * right.x + J.headUp.z * right.z, J.headUp.y);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(roll);
    const hair = l.hairColor;
    const covered = o.hat !== 'none' && o.hat !== 'headphones' && o.hat !== 'crown';
    // Long hair falls behind the head.
    if (l.hair === 'long' && o.hat !== 'hood') {
      // Behind the head and down to the shoulders on each side, never under the chin (that reads as a beard).
      ctx.fillStyle = hair;
      ctx.lineWidth = LW;
      ctx.strokeStyle = INK;
      const sides = back ? [-1, 1] : profile ? [-look2d] : [-1, 1];
      ctx.beginPath();
      ctx.ellipse(profile ? -look2d * r * 0.15 : 0, -r * 0.05, r * 1.14, r * 1.06, 0, 0, Math.PI * 2);
      for (const sx of sides) {
        const x0 = sx * r * (profile ? 0.55 : 0.78);
        ctx.moveTo(x0 - r * 0.3, 0);
        ctx.roundRect(x0 - r * 0.3, -r * 0.2, r * 0.6, r * (back ? 1.55 : 1.45), r * 0.28);
      }
      ctx.fill();
      ctx.stroke();
      if (back) {
        ctx.fillRect(-r * 0.8, 0, r * 1.6, r * 1.3);
      }
    }
    // Ears.
    ctx.fillStyle = l.skin;
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW;
    if (!back && !profile) {
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx * r * 0.98, r * 0.1, r * 0.17, r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.02, 0, 0, Math.PI * 2);
    ctx.fillStyle = l.skin;
    ctx.fill();
    // Soft shade on the side away from the light.
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(70,30,20,0.1)';
    ctx.beginPath();
    ctx.ellipse(r * 0.55, r * 0.25, r * 0.7, r * 1.1, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Hair on top (and all over from behind).
    if (l.hair !== 'none' && !covered) {
      ctx.fillStyle = hair;
      if (back) ctx.fillRect(-r * 1.1, -r * 1.2, r * 2.2, r * 1.7);
      else if (profile) {
        ctx.beginPath();
        ctx.ellipse(-look2d * r * 0.25, -r * 0.55, r * 0.95, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.72, r * 1.05, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        if (l.hair === 'swoop') {
          ctx.beginPath();
          ctx.ellipse(r * 0.35, -r * 0.4, r * 0.55, r * 0.28, -0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.02, 0, 0, Math.PI * 2);
    ctx.lineWidth = LW * 1.1;
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (l.hair === 'spiky' && !covered) {
      ctx.fillStyle = hair;
      for (let q = -2; q <= 2; q++) {
        ctx.beginPath();
        ctx.moveTo(q * r * 0.35 - r * 0.18, -r * 0.82);
        ctx.lineTo(q * r * 0.35, -r * 1.3);
        ctx.lineTo(q * r * 0.35 + r * 0.18, -r * 0.82);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (!back) drawFace(ctx, r, face, profile ? look2d : 0, hSide * (profile ? 0 : 1), o, l.skin, t, seed);
    drawHat(ctx, r, o, back, profile ? look2d : 0);
    ctx.restore();
  };

  for (const i of legs) drawLeg(i);
  const onCall = !!face.call && !back;
  if (!(onCall && arms[0] === 1)) drawArm(arms[0], true);
  // From behind, the near arm is also behind the body only when it points away.
  drawBody();
  if (!(onCall && arms[1] === 1)) drawArm(arms[1], false);
  drawHead();
  // On a call (2026-12-13): the elbow out at the shoulder, the forearm up, the phone against the side of the head.
  if (onCall) {
    const sh = P(J.sh[1]);
    const side = Math.sign(sh[0] - headAt.x) || -1;
    const ear: [number, number] = [headAt.x + side * headAt.r * 0.92, headAt.y + headAt.r * 0.12];
    const el: [number, number] = [sh[0] + side * 0.24 * s, sh[1] + 0.04 * s];
    const hand: [number, number] = [ear[0] + side * 0.05 * s, ear[1] + 0.16 * s];
    stroke([sh, el, hand], sleeve, 0.15 * s);
    ctx.save();
    ctx.translate(ear[0], ear[1]);
    ctx.rotate(side * 0.18);
    ctx.beginPath();
    ctx.roundRect(-0.065 * s, -0.17 * s, 0.13 * s, 0.32 * s, 0.035 * s);
    ctx.fillStyle = '#1B1C22';
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(hand[0], hand[1], 0.075 * s, 0, Math.PI * 2);
    ctx.fillStyle = l.skin;
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  if (light && light.power > 0) shadeCard(card, right, light, headAt, LW);
  card.tex.needsUpdate = true;
}

/** The light on a flat person: where it comes from (towards the light, in the world) and how strong and warm it is. */
export interface FlatLight {
  dir: THREE.Vector3;
  power: number;
  warm: string;
  /** The colour the side away from the light falls to (multiplied), and how far. */
  shade: string;
  shadeA: number;
  /** The bright edge on the side facing the light, inside the outline, and how strong. */
  rim: string;
  rimA: number;
  /** The shine on top of the head. */
  gloss: number;
}

const rgba = (hex: string, a: number): string => {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};

/** A second scratch canvas, for the softened rim. */
let scratch2: HTMLCanvasElement | null = null;
function softFor(W: number, H: number): CanvasRenderingContext2D {
  if (!scratch2) scratch2 = document.createElement('canvas');
  if (scratch2.width !== W || scratch2.height !== H) {
    scratch2.width = W;
    scratch2.height = H;
  }
  const c = scratch2.getContext('2d')!;
  c.globalCompositeOperation = 'source-over';
  c.filter = 'none';
  c.clearRect(0, 0, W, H);
  return c;
}

/** A scratch canvas the size of the card, for masks. */
let scratch: HTMLCanvasElement | null = null;
function scratchFor(W: number, H: number): CanvasRenderingContext2D {
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width !== W || scratch.height !== H) {
    scratch.width = W;
    scratch.height = H;
  }
  const c = scratch.getContext('2d')!;
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  c.clearRect(0, 0, W, H);
  return c;
}

/**
 * The card is not lit by the scene (2026-12-12, the user: "a little lighting to really make the vids pop", then "do
 * it" on the Rick's Clips look): the side away from the light falls to the mood's shade colour, the side facing it gets
 * a warm wash and a bright rim just inside the outline, the head gets a soft shine, and the legs darken toward the
 * ground, so the flat people sit in the world's light instead of on top of it. Only what is drawn is painted.
 */
function shadeCard(card: FlatCard, right: THREE.Vector3, light: FlatLight, head: { x: number; y: number; r: number; back: boolean }, LW: number): void {
  const { ctx, canvas } = card;
  const W = canvas.width;
  const H = canvas.height;
  const d = light.dir.clone();
  d.y = 0;
  // +1: the light comes from the picture's right; 0: from in front or behind (a soft wash both ways).
  const side = d.lengthSq() > 1e-6 ? d.normalize().dot(right) : 0;
  const sx = side >= 0 ? 1 : -1;
  const a = Math.min(1, Math.abs(side) + 0.35) * light.power;
  // Across the person, not the whole card: from the lit edge to the far one.
  const half = head.r * 1.6;
  const lit = head.x + sx * half;
  const far = head.x - sx * half;

  // 1. The shaded side, multiplied, so colours go deeper instead of grey.
  let m = scratchFor(W, H);
  const g = m.createLinearGradient(lit, 0, far, 0);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.45, '#FFFFFF');
  g.addColorStop(1, rgba(light.shade, 1));
  m.fillStyle = g;
  m.fillRect(0, 0, W, H);
  const v = m.createLinearGradient(0, H, 0, H * 0.55);
  v.addColorStop(0, rgba(light.shade, 0.5));
  v.addColorStop(1, rgba(light.shade, 0));
  m.fillStyle = v;
  m.fillRect(0, 0, W, H);
  m.globalCompositeOperation = 'destination-in';
  m.drawImage(canvas, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = Math.min(1, light.shadeA * (0.6 + 0.4 * Math.min(1, a)));
  ctx.drawImage(m.canvas, 0, 0);
  ctx.restore();

  // 2. The warm wash on the lit side.
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const w = ctx.createLinearGradient(lit, 0, far, 0);
  w.addColorStop(0, rgba(light.warm, 0.24 * a));
  w.addColorStop(0.45, rgba(light.warm, 0));
  ctx.fillStyle = w;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 3. The rim: the band just inside the outline on the edge that faces the light (and a little from above).
  // Always a side rim (lamps and candles light people from the side), on the side the light leans to.
  const ux = sx;
  const uy = -0.6;
  const ul = Math.hypot(ux, uy);
  const nx = ux / ul;
  const ny = uy / ul;
  const inner = LW * 0.95;
  const band = LW * 1.25;
  m = scratchFor(W, H);
  // The silhouette moved back by the outline's width: keeps the outline itself dark.
  m.drawImage(canvas, -nx * inner, -ny * inner);
  m.globalCompositeOperation = 'source-in';
  m.fillStyle = rgba(light.rim, 1);
  m.fillRect(0, 0, W, H);
  m.globalCompositeOperation = 'destination-out';
  m.drawImage(canvas, -nx * (inner + band), -ny * (inner + band));
  // Softened, then cut back so the glow never spills onto the outline.
  const soft = softFor(W, H);
  soft.filter = `blur(${Math.max(1, LW * 0.45).toFixed(1)}px)`;
  soft.drawImage(m.canvas, 0, 0);
  soft.filter = 'none';
  // Cut back to the person moved in by the outline's width, so the outline stays dark.
  soft.globalCompositeOperation = 'destination-in';
  soft.drawImage(canvas, -nx * inner, -ny * inner);
  soft.drawImage(canvas, 0, 0);
  m = soft;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.min(1, light.rimA * (0.75 + 0.25 * Math.min(1, Math.abs(side))) * Math.min(1.2, light.power));
  ctx.drawImage(m.canvas, 0, 0);
  ctx.restore();

  // 4. The shine on the head: a soft spot up on the lit side and a small one beside it.
  if (light.gloss > 0) {
    m = scratchFor(W, H);
    const spot = (x: number, y: number, r: number, al: number): void => {
      const rg = m.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(255,255,255,${al.toFixed(3)})`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      m.fillStyle = rg;
      m.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const r = head.r;
    spot(head.x + sx * r * 0.32, head.y - r * 0.5, r * 0.34, 1);
    spot(head.x + sx * r * 0.62, head.y - r * 0.12, r * 0.14, 0.8);
    m.globalCompositeOperation = 'destination-in';
    m.drawImage(canvas, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = light.gloss * (head.back ? 0.6 : 1);
    ctx.drawImage(m.canvas, 0, 0);
    ctx.restore();
  }
}

function drawFace(ctx: CanvasRenderingContext2D, r: number, f: FlatFace, profile: number, turn: number, o: Outfit, skin: string, t: number, seed: number): void {
  const LW = r * 0.1;
  // Features slide towards the side the head is turned to (a three-quarter view), all the way in profile.
  const shift = profile ? profile * r * 0.52 : Math.max(-0.35, Math.min(0.35, turn)) * r * 0.6;
  const gap = profile ? 0 : r * 0.36 * (1 - Math.abs(turn) * 0.3);
  const ex = (sx: number): number => shift + sx * gap;
  const eyeY = -r * 0.08;
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  const sides = profile ? [profile] : [-1, 1];
  // Brows say how they feel.
  const brow = (sx: number): void => {
    const x = ex(profile ? 0 : sx);
    let tilt = 0;
    let y = eyeY - r * 0.3;
    if (f.eyes === 'angry') tilt = 0.45;
    else if (f.eyes === 'sad' || f.eyes === 'scared') tilt = -0.4;
    else if (f.eyes === 'wide') y -= r * 0.1;
    else if (f.eyes === 'happy') y -= r * 0.04;
    const dir = profile ? -profile : sx;
    ctx.lineWidth = LW * 1.6;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.16, y + dir * -tilt * r * 0.16 * -1);
    ctx.lineTo(x + r * 0.16, y + dir * tilt * r * 0.16 * -1);
    ctx.stroke();
  };
  const eye = (sx: number): void => {
    const x = ex(profile ? 0 : sx);
    const y = eyeY;
    ctx.lineWidth = LW;
    switch (f.eyes) {
      case 'happy':
        ctx.beginPath();
        ctx.arc(x, y + r * 0.06, r * 0.12, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        break;
      case 'shut':
        ctx.beginPath();
        ctx.moveTo(x - r * 0.12, y);
        ctx.lineTo(x + r * 0.12, y);
        ctx.stroke();
        break;
      case 'half':
        ctx.beginPath();
        ctx.ellipse(x, y + r * 0.03, r * 0.075, r * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(x - r * 0.12, y - r * 0.02);
        ctx.lineTo(x + r * 0.12, y - r * 0.02);
        ctx.stroke();
        break;
      case 'wide':
      case 'scared':
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(x, y, r * 0.15, r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(x + (profile ? profile * r * 0.05 : 0), y, r * 0.055, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'hollow':
        ctx.beginPath();
        ctx.ellipse(x, y, r * 0.1, r * 0.13, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'side':
        ctx.beginPath();
        ctx.ellipse(x + r * 0.05, y, r * 0.07, r * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      default: {
        ctx.beginPath();
        ctx.ellipse(x + (profile ? profile * r * 0.03 : 0), y, r * 0.075, r * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(x + r * 0.025, y - r * 0.04, r * 0.025, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
      }
    }
  };
  for (const sx of sides) {
    eye(sx);
    brow(sx);
  }
  if (o.glasses || o.goggles) {
    ctx.lineWidth = LW * (o.goggles ? 1.4 : 0.9);
    for (const sx of sides) {
      const x = ex(profile ? 0 : sx);
      ctx.beginPath();
      ctx.arc(x, eyeY, r * (o.goggles ? 0.2 : 0.17), 0, Math.PI * 2);
      if (o.goggles) {
        ctx.fillStyle = 'rgba(170,210,230,0.45)';
        ctx.fill();
      }
      ctx.stroke();
    }
    if (!profile) {
      ctx.beginPath();
      ctx.moveTo(ex(-1) + r * 0.17, eyeY);
      ctx.lineTo(ex(1) - r * 0.17, eyeY);
      ctx.stroke();
    }
  }
  // Cheeks and nose.
  if (f.extra === 'blush') {
    ctx.fillStyle = 'rgba(240,110,120,0.5)';
    for (const sx of sides) {
      ctx.beginPath();
      ctx.ellipse(ex(profile ? 0 : sx) + (profile ? -profile * r * 0.12 : 0), eyeY + r * 0.28, r * 0.13, r * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (profile) {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(profile * r * 0.98, r * 0.12, r * 0.14, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = LW * 0.9;
    ctx.stroke();
  }
  const mx = shift + (profile ? profile * r * 0.12 : 0);
  const my = r * 0.42;
  if (o.mustache) {
    ctx.fillStyle = '#3A2A1E';
    ctx.beginPath();
    ctx.ellipse(mx, my - r * 0.14, r * (profile ? 0.2 : 0.32), r * 0.1, 0, Math.PI, 0);
    ctx.fill();
  }
  if (o.beard) {
    ctx.fillStyle = '#4A3424';
    ctx.beginPath();
    ctx.ellipse(mx, my + r * 0.25, r * 0.55, r * 0.35, 0, 0, Math.PI);
    ctx.fill();
  }
  const w = profile ? r * 0.2 : r * 0.32;
  ctx.lineWidth = LW;
  ctx.strokeStyle = INK;
  switch (f.mouth) {
    case 'smile':
      ctx.beginPath();
      ctx.arc(mx, my - r * 0.12, w, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
      break;
    case 'grin':
    case 'wide': {
      // A big toothy grin (or a shout when wide).
      // grin = a big open smile (a D: straight on top, round below, a row of top teeth, a tongue); wide = a shout.
      const hh = f.mouth === 'wide' ? r * 0.34 : r * 0.3;
      const top = my - hh * 0.45;
      ctx.beginPath();
      if (f.mouth === 'wide') ctx.ellipse(mx, my, w * 1.05, hh, 0, 0, Math.PI * 2);
      else {
        ctx.moveTo(mx - w * 1.15, top - r * 0.04);
        ctx.quadraticCurveTo(mx, top + r * 0.05, mx + w * 1.15, top - r * 0.04);
        ctx.bezierCurveTo(mx + w * 1.05, my + hh * 0.9, mx - w * 1.05, my + hh * 0.9, mx - w * 1.15, top - r * 0.04);
      }
      ctx.closePath();
      ctx.fillStyle = '#5A1E22';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(mx - w * 1.2, my - hh * 1.2, w * 2.4, f.mouth === 'wide' ? hh * 0.62 : hh * 0.68);
      ctx.fillStyle = '#E2707A';
      ctx.beginPath();
      ctx.ellipse(mx, my + hh * (f.mouth === 'wide' ? 0.75 : 0.62), w * 0.6, hh * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = LW;
      ctx.stroke();
      break;
    }
    case 'open':
      ctx.beginPath();
      ctx.ellipse(mx, my, w * 0.55, r * 0.15, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5A1E22';
      ctx.fill();
      ctx.stroke();
      break;
    case 'o':
      ctx.beginPath();
      ctx.ellipse(mx, my, r * 0.1, r * 0.13, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5A1E22';
      ctx.fill();
      ctx.stroke();
      break;
    case 'frown':
      ctx.beginPath();
      ctx.arc(mx, my + r * 0.2, w * 0.8, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
      break;
    case 'wavy':
      ctx.beginPath();
      for (let q = 0; q <= 8; q++) {
        const x = mx - w + (q / 8) * w * 2;
        const y = my + Math.sin(q * 1.6 + t * 9) * r * 0.04;
        if (q) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
      break;
    case 'smirk':
      ctx.beginPath();
      ctx.moveTo(mx - w * 0.6, my);
      ctx.quadraticCurveTo(mx + w * 0.3, my + r * 0.04, mx + w * 0.8, my - r * 0.1);
      ctx.stroke();
      break;
    case 'tiny':
      ctx.beginPath();
      ctx.moveTo(mx - w * 0.25, my);
      ctx.lineTo(mx + w * 0.25, my);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(mx - w * 0.55, my);
      ctx.lineTo(mx + w * 0.55, my);
      ctx.stroke();
  }
  if (f.extra === 'tears')
    for (const sx of sides) {
      const u = (t * 1.3 + seed + sx) % 1;
      ctx.fillStyle = `rgba(120,190,255,${1 - u})`;
      ctx.beginPath();
      ctx.ellipse(ex(profile ? 0 : sx), eyeY + r * 0.15 + u * r * 0.6, r * 0.05, r * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  if (f.extra === 'sweat') {
    ctx.fillStyle = '#9AD3FF';
    ctx.beginPath();
    ctx.ellipse(r * 0.7, -r * 0.45, r * 0.08, r * 0.13, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = LW * 0.6;
    ctx.stroke();
  }
}

function drawHat(ctx: CanvasRenderingContext2D, r: number, o: Outfit, back: boolean, profile: number): void {
  const c = o.hatColor;
  ctx.lineWidth = r * 0.1;
  ctx.strokeStyle = INK;
  ctx.fillStyle = c;
  const fs = (): void => {
    ctx.fill();
    ctx.stroke();
  };
  const brimX = profile ? profile * r * 0.5 : 0;
  switch (o.hat) {
    case 'army':
    case 'helmet':
    case 'hardhat': {
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.42, r * 1.08, r * 0.8, 0, Math.PI, 0);
      ctx.lineTo(r * 1.3, -r * 0.4);
      ctx.lineTo(-r * 1.3, -r * 0.4);
      ctx.closePath();
      fs();
      if (o.hat === 'hardhat') {
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.2);
        ctx.lineTo(0, -r * 0.45);
        ctx.stroke();
      }
      break;
    }
    case 'peaked':
    case 'conductor': {
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.82, r * 1.12, r * 0.36, 0, 0, Math.PI * 2);
      fs();
      ctx.beginPath();
      ctx.rect(-r * 0.82, -r * 0.82, r * 1.64, r * 0.36);
      fs();
      if (!back) {
        ctx.fillStyle = '#17161C';
        ctx.beginPath();
        ctx.ellipse(brimX, -r * 0.44, r * (profile ? 0.55 : 0.78), r * 0.14, 0, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = o.hat === 'peaked' ? '#D9B54A' : '#E7C24A';
        ctx.beginPath();
        ctx.arc(profile ? profile * r * 0.4 : 0, -r * 0.66, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'pilot':
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.25, r * 1.06, r * 0.92, 0, Math.PI * 1.02, -0.02);
      ctx.lineTo(r * 1.0, r * 0.45);
      ctx.lineTo(r * 0.78, r * 0.45);
      ctx.lineTo(r * 0.78, -r * 0.1);
      ctx.lineTo(-r * 0.78, -r * 0.1);
      ctx.lineTo(-r * 0.78, r * 0.45);
      ctx.lineTo(-r * 1.0, r * 0.45);
      ctx.closePath();
      fs();
      break;
    case 'bearskin':
      ctx.beginPath();
      ctx.ellipse(0, -r * 1.25, r * 0.95, r * 1.05, 0, 0, Math.PI * 2);
      fs();
      break;
    case 'cap':
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.55, r * 1.0, r * 0.6, 0, Math.PI, 0);
      ctx.closePath();
      fs();
      if (!back) {
        ctx.beginPath();
        ctx.ellipse(brimX + (profile ? profile * r * 0.4 : 0), -r * 0.55, r * (profile ? 0.6 : 0.85), r * 0.13, 0, 0, Math.PI * 2);
        fs();
      }
      break;
    case 'beanie':
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.5, r * 1.02, r * 0.72, 0, Math.PI, 0);
      ctx.closePath();
      fs();
      ctx.fillStyle = '#F4F4F6';
      ctx.beginPath();
      ctx.arc(0, -r * 1.22, r * 0.18, 0, Math.PI * 2);
      fs();
      break;
    case 'tophat':
      ctx.beginPath();
      ctx.rect(-r * 0.62, -r * 1.75, r * 1.24, r * 1.05);
      fs();
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.7, r * 1.1, r * 0.16, 0, 0, Math.PI * 2);
      fs();
      break;
    case 'crown': {
      ctx.fillStyle = '#F2C230';
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.7);
      for (let q = 0; q <= 4; q++) {
        ctx.lineTo(-r * 0.7 + q * r * 0.35, -r * (q % 2 ? 1.0 : 1.35));
      }
      ctx.lineTo(r * 0.7, -r * 0.7);
      ctx.closePath();
      fs();
      break;
    }
    case 'chef':
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.rect(-r * 0.7, -r * 1.2, r * 1.4, r * 0.55);
      fs();
      ctx.beginPath();
      ctx.ellipse(0, -r * 1.35, r * 0.95, r * 0.5, 0, 0, Math.PI * 2);
      fs();
      break;
    case 'nightcap':
      ctx.beginPath();
      ctx.moveTo(-r * 0.95, -r * 0.55);
      ctx.quadraticCurveTo(-r * 0.2, -r * 1.9, r * 1.2, -r * 1.1);
      ctx.quadraticCurveTo(r * 0.5, -r * 1.0, r * 0.95, -r * 0.55);
      ctx.closePath();
      fs();
      break;
    case 'hood':
      ctx.fillStyle = '#2A2630';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.1, r * 1.18, r * 1.22, 0, Math.PI * 0.98, Math.PI * 0.02);
      ctx.closePath();
      fs();
      break;
    case 'headphones':
      ctx.lineWidth = r * 0.16;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.fillStyle = '#1B1C22';
      for (const sx of profile ? [-profile] : [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx * r * 0.98, r * 0.05, r * 0.2, r * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    default:
  }
  if (o.bow) {
    ctx.fillStyle = '#F472B6';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(r * 0.55 + sx * r * 0.2, -r * 0.85, r * 0.2, r * 0.13, sx * 0.4, 0, Math.PI * 2);
      fs();
    }
  }
}

/**
 * The painted light on the flat people for a mood (2026-12-12, the user, from Rick's Clips: the people take the scene's
 * light: blue at night, a warm rim by candles, orange at sunset, a shine on the head).
 */
export function flatLight(mood: string, indoor: boolean, dir: THREE.Vector3): FlatLight {
  if (mood === 'night')
    return indoor
      ? { dir, power: 0.9, warm: '#FFC27A', shade: '#2A1630', shadeA: 0.5, rim: '#FFB15C', rimA: 0.8, gloss: 0.32 }
      : { dir, power: 0.8, warm: '#BCD0FF', shade: '#141C48', shadeA: 0.5, rim: '#A9C0FF', rimA: 0.65, gloss: 0.24 };
  if (mood === 'sunset') return { dir, power: 1.15, warm: '#FFB066', shade: '#3B2160', shadeA: 0.42, rim: '#FFC27A', rimA: 0.8, gloss: 0.3 };
  if (mood === 'rain') return { dir, power: 0.7, warm: '#E6EEF8', shade: '#1E2838', shadeA: 0.36, rim: '#D8E4F2', rimA: 0.35, gloss: 0.34 };
  if (mood === 'snow') return { dir, power: 0.8, warm: '#FFF4E0', shade: '#2A3A60', shadeA: 0.3, rim: '#FFFFFF', rimA: 0.45, gloss: 0.3 };
  return indoor
    ? { dir, power: 0.9, warm: '#FFD9A0', shade: '#3A2A40', shadeA: 0.34, rim: '#FFE6B8', rimA: 0.5, gloss: 0.34 }
    : { dir, power: 1, warm: '#FFE2B0', shade: '#2A3A6A', shadeA: 0.36, rim: '#FFF3D6', rimA: 0.45, gloss: 0.34 };
}

/** The light on flat colour for a mood (the card is not shaded by the scene's lights). */
export function flatTint(mood: string, indoor: boolean): THREE.Color {
  const hex = mood === 'night' ? (indoor ? '#F2DCC0' : '#9AA9D4') : mood === 'sunset' ? '#FFE0C2' : mood === 'rain' ? '#C9D1DC' : mood === 'snow' ? '#EEF3FA' : '#FFFFFF';
  return new THREE.Color(hex);
}
