import * as THREE from 'three';
import { aoSolid } from './kit/ao';
import { BARK_EVERY, type TownAnimal } from '@shared/town';

// Animals for the 2.5D style (the user, 2026-12-13: "add animal props 2.5d as well"): painted the way the flat people
// are, a flat cartoon with a bold ink outline on a card that always faces the camera, seen side on. One outline round
// the whole animal (every part stroked in ink first, then every part filled), a soft belly shade, then the face and
// the markings on top. They stand, sit, graze, lie, or bow (the Nara deer), and they breathe, blink and wag.

const INK = '#17161C';

export type AnimalPose = 'stand' | 'sit' | 'eat' | 'lie' | 'bow' | 'bark' | 'growl' | 'walk';
export const ANIMAL_POSES: readonly AnimalPose[] = ['stand', 'sit', 'eat', 'lie', 'bow', 'bark', 'growl', 'walk'];

/** How big each one is in the world (the flat people stand about 2.6 tall) and its card. */
const SIZE: Record<TownAnimal, { w: number; h: number }> = {
  dog: { w: 1.9, h: 1.5 },
  cat: { w: 1.4, h: 1.0 },
  horse: { w: 4.2, h: 3.8 },
  cow: { w: 3.8, h: 2.9 },
  pig: { w: 2.2, h: 1.5 },
  sheep: { w: 2.2, h: 1.8 },
  chicken: { w: 0.9, h: 1.0 },
  deer: { w: 2.8, h: 3.2 },
  monkey: { w: 1.4, h: 1.4 },
  fox: { w: 1.9, h: 1.2 },
  crane: { w: 2.0, h: 2.8 },
  crow: { w: 0.8, h: 0.7 },
  rabbit: { w: 1.0, h: 1.0 },
  bear: { w: 3.4, h: 2.4 },
};

export const animalSize = (k: TownAnimal): { w: number; h: number } => SIZE[k];

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const shade = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

type Pt = [number, number];
type Part =
  | { k: 'ell'; x: number; y: number; rx: number; ry: number; rot?: number; c: string }
  | { k: 'limb'; pts: Pt[]; w: number; c: string }
  | { k: 'poly'; pts: Pt[]; c: string };

/** The painter: world units in, canvas pixels out (x to the right = the way it faces, y up from the ground). */
class Pen {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    readonly s: number,
    readonly ox: number,
    readonly oy: number,
  ) {}
  X = (x: number): number => this.ox + x * this.s;
  Y = (y: number): number => this.oy - y * this.s;
  get lw(): number {
    return Math.max(1.2, 0.03 * this.s);
  }
  path(p: Part): void {
    const { ctx } = this;
    ctx.beginPath();
    if (p.k === 'ell') ctx.ellipse(this.X(p.x), this.Y(p.y), Math.max(0.5, p.rx * this.s), Math.max(0.5, p.ry * this.s), -(p.rot ?? 0), 0, Math.PI * 2);
    else p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(this.X(x), this.Y(y)) : ctx.moveTo(this.X(x), this.Y(y))));
    if (p.k === 'poly') ctx.closePath();
  }
  /** One outline round all the parts, then their colours. */
  group(parts: Part[]): void {
    const { ctx } = this;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const p of parts) {
      this.path(p);
      ctx.strokeStyle = INK;
      ctx.fillStyle = INK;
      if (p.k === 'limb') {
        ctx.lineWidth = p.w * this.s + this.lw * 2;
        ctx.stroke();
      } else {
        ctx.lineWidth = this.lw * 2;
        ctx.stroke();
        ctx.fill();
      }
    }
    for (const p of parts) {
      this.path(p);
      if (p.k === 'limb') {
        ctx.strokeStyle = p.c;
        ctx.lineWidth = p.w * this.s;
        ctx.stroke();
      } else {
        ctx.fillStyle = p.c;
        ctx.fill();
      }
    }
  }
  /** Shapes with no outline of their own (markings, inner ear), kept inside what is already painted. */
  inside(parts: Part[]): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    for (const p of parts) {
      this.path(p);
      if (p.k === 'limb') {
        ctx.strokeStyle = p.c;
        ctx.lineWidth = p.w * this.s;
        ctx.stroke();
      } else {
        ctx.fillStyle = p.c;
        ctx.fill();
      }
    }
    ctx.restore();
  }
  /** Light from above, the belly and the far side in shade (only over what is painted). */
  shadeAll(top: number, bottom: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const g = ctx.createLinearGradient(0, this.Y(top), 0, this.Y(bottom));
    g.addColorStop(0, 'rgba(255,248,235,0.16)');
    g.addColorStop(0.45, 'rgba(255,248,235,0)');
    g.addColorStop(0.62, 'rgba(40,24,18,0)');
    g.addColorStop(1, 'rgba(40,24,18,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }
  eye(x: number, y: number, r: number, blink: boolean): void {
    const { ctx } = this;
    if (blink) {
      ctx.beginPath();
      ctx.moveTo(this.X(x - r), this.Y(y));
      ctx.lineTo(this.X(x + r), this.Y(y));
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, r * 0.5 * this.s);
      ctx.stroke();
      return;
    }
    ctx.beginPath();
    ctx.ellipse(this.X(x), this.Y(y), r * this.s, r * 1.15 * this.s, 0, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(this.X(x + r * 0.3), this.Y(y + r * 0.4), r * 0.38 * this.s, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }
  dot(x: number, y: number, r: number, c: string): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(this.X(x), this.Y(y), r * this.s, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  }
  line(pts: Pt[], w: number, c: string): void {
    const { ctx } = this;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(this.X(x), this.Y(y)) : ctx.moveTo(this.X(x), this.Y(y))));
    ctx.strokeStyle = c;
    ctx.lineWidth = Math.max(1, w * this.s);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

const rot = (x: number, y: number, a: number): Pt => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];

/** A four-legged animal: body, legs, neck, head, ears, tail, all from one spec. */
interface Quad {
  len: number; // body half length
  bh: number; // body half height
  leg: number; // leg length (ground to body underside)
  lw: number; // leg width
  neckLen: number;
  neckUp: number; // neck angle up from level (radians)
  neckW: number;
  head: [number, number]; // head half sizes
  snout: [number, number];
  ear: 'point' | 'flop' | 'round' | 'long' | 'none';
  earSize: number;
  tail: 'wag' | 'long' | 'bush' | 'tuft' | 'stub' | 'curl' | 'puff' | 'none';
  c: { body: string; belly?: string; leg?: string; head?: string; snout?: string; ear?: string; nose: string; tail?: string; hoof?: string };
}

const QUADS: Partial<Record<TownAnimal, (seed: number) => Quad>> = {
  dog: (seed) => {
    const coats = ['#C98A4B', '#E0A458', '#6B4A33', '#2E2A2B', '#E8D8C0'];
    const body = coats[Math.floor(hash(seed) * coats.length)];
    const shiba = hash(seed + 1) < 0.5;
    return { len: 0.48, bh: 0.2, leg: 0.38, lw: 0.1, neckLen: 0.18, neckUp: 1.0, neckW: 0.18, head: [0.17, 0.15], snout: [0.12, 0.075], ear: shiba ? 'point' : 'flop', earSize: 0.11, tail: shiba ? 'curl' : 'wag', c: { body, belly: shade(body, 0.55), nose: INK, snout: shiba ? '#F5EBDD' : undefined } };
  },
  cat: (seed) => {
    const coats = ['#E39A4C', '#8F8F96', '#2B2A2E', '#F2EEE6', '#C47A3E'];
    const body = coats[Math.floor(hash(seed) * coats.length)];
    return { len: 0.33, bh: 0.13, leg: 0.24, lw: 0.07, neckLen: 0.08, neckUp: 1.1, neckW: 0.12, head: [0.13, 0.12], snout: [0.05, 0.04], ear: 'point', earSize: 0.09, tail: 'long', c: { body, nose: '#E58A9A' } };
  },
  horse: (seed) => {
    const coats = ['#8B5A34', '#5A3A24', '#C9A27A', '#3A302C', '#E7E1D6'];
    const body = coats[Math.floor(hash(seed) * coats.length)];
    return { len: 0.95, bh: 0.42, leg: 1.15, lw: 0.17, neckLen: 0.75, neckUp: 1.05, neckW: 0.34, head: [0.3, 0.17], snout: [0.2, 0.14], ear: 'point', earSize: 0.13, tail: 'tuft', c: { body, nose: shade(body, -0.4), tail: shade(body, -0.55), hoof: '#2B2420' } };
  },
  cow: () => ({ len: 0.92, bh: 0.45, leg: 0.8, lw: 0.2, neckLen: 0.3, neckUp: 0.35, neckW: 0.42, head: [0.26, 0.22], snout: [0.17, 0.15], ear: 'flop', earSize: 0.13, tail: 'tuft', c: { body: '#F4F1EA', snout: '#F0B7B0', nose: '#8E4A48', tail: '#F4F1EA', hoof: '#3A3330' } }),
  pig: () => ({ len: 0.6, bh: 0.32, leg: 0.3, lw: 0.13, neckLen: 0.05, neckUp: 0.3, neckW: 0.3, head: [0.24, 0.21], snout: [0.1, 0.1], ear: 'flop', earSize: 0.12, tail: 'curl', c: { body: '#F2B4AE', snout: '#E99A94', nose: '#B4625E', hoof: '#B4625E' } }),
  sheep: () => ({ len: 0.6, bh: 0.36, leg: 0.48, lw: 0.09, neckLen: 0.12, neckUp: 0.7, neckW: 0.22, head: [0.18, 0.14], snout: [0.1, 0.08], ear: 'flop', earSize: 0.1, tail: 'stub', c: { body: '#F7F3EA', leg: '#2E2A2B', head: '#2E2A2B', snout: '#2E2A2B', ear: '#2E2A2B', nose: INK, tail: '#F7F3EA', hoof: '#1C1A1A' } }),
  deer: () => ({ len: 0.68, bh: 0.28, leg: 0.95, lw: 0.1, neckLen: 0.55, neckUp: 1.15, neckW: 0.2, head: [0.2, 0.13], snout: [0.13, 0.09], ear: 'point', earSize: 0.15, tail: 'stub', c: { body: '#B57A47', belly: '#F2E6D2', nose: INK, tail: '#F7F1E6', hoof: '#2B2420' } }),
  fox: () => ({ len: 0.45, bh: 0.15, leg: 0.3, lw: 0.08, neckLen: 0.12, neckUp: 0.8, neckW: 0.14, head: [0.15, 0.12], snout: [0.14, 0.06], ear: 'point', earSize: 0.13, tail: 'bush', c: { body: '#E07A2E', belly: '#F7EFE3', leg: '#2E2A2B', nose: INK, snout: '#F7EFE3', tail: '#E07A2E' } }),
  bear: () => ({ len: 0.95, bh: 0.5, leg: 0.6, lw: 0.3, neckLen: 0.12, neckUp: 0.35, neckW: 0.45, head: [0.3, 0.27], snout: [0.16, 0.12], ear: 'round', earSize: 0.11, tail: 'stub', c: { body: '#4A3426', snout: '#8A6A4E', nose: INK, tail: '#4A3426' } }),
};

function paintQuad(p: Pen, q: Quad, pose: AnimalPose, t: number, seed: number, kind: TownAnimal, lead: boolean): void {
  const breathe = 1 + 0.02 * Math.sin(t * 2.4 + seed);
  const ph = (((t / BARK_EVERY) % 1) + 1) % 1;
  const open = pose === 'bark' ? (ph < 0.26 ? Math.sin((ph / 0.26) * Math.PI) : 0) : pose === 'growl' ? 0.22 + 0.04 * Math.sin(t * 30) : 0;
  const leg = pose === 'lie' ? 0.02 : q.leg;
  const bodyY = leg + q.bh * 0.85;
  // Sitting: the body tips up at the front, pivoting at the rump.
  const tilt = pose === 'sit' ? 0.6 : 0;
  const rump: Pt = [-q.len * 0.8, (pose === 'sit' ? q.bh * 1.1 : bodyY)];
  const B = (x: number, y: number): Pt => (tilt ? add(rump, rot(x + q.len * 0.8, y - (bodyY - (pose === 'sit' ? q.bh * 1.1 : bodyY)), tilt)) : [x, y]);
  const bc = B(0, bodyY);
  const legC = q.c.leg ?? q.c.body;
  const far = shade(legC, -0.22);
  const hoof = q.c.hoof;
  const parts: Part[] = [];
  const farParts: Part[] = [];
  // Legs: back and front pairs; the far ones darker and drawn first.
  const legAt = (x: number, near: boolean, front: boolean): void => {
    const top = B(x, bodyY - q.bh * 0.3);
    if (pose === 'lie') {
      const foot: Pt = [top[0] + q.lw * (front ? 2.2 : -1), 0.06];
      (near ? parts : farParts).push({ k: 'limb', pts: [[top[0], 0.12], foot], w: q.lw, c: near ? legC : far });
      return;
    }
    if (pose === 'sit' && !front) {
      // A haunch on the ground and the paw in front of it.
      (near ? parts : farParts).push({ k: 'ell', x: rump[0] + q.len * 0.25, y: q.bh * 0.75, rx: q.len * 0.42, ry: q.bh * 0.8, c: near ? q.c.body : shade(q.c.body, -0.2) });
      (near ? parts : farParts).push({ k: 'limb', pts: [[rump[0] + q.len * 0.3, 0.07], [rump[0] + q.len * 0.62, 0.06]], w: q.lw * 0.9, c: near ? legC : far });
      return;
    }
    const sway = pose === 'eat' && front ? 0.04 : 0;
    const step = pose === 'walk' ? t * 8.5 + (front ? 0 : Math.PI) + (near ? 0 : Math.PI * 0.5) : 0;
    const foot: Pt = pose === 'walk' ? [top[0] + Math.sin(step) * q.leg * 0.32, 0.04 + Math.max(0, Math.cos(step)) * q.leg * 0.14] : [top[0] + sway, 0.04];
    const knee: Pt = [(top[0] + foot[0]) / 2 + (front ? 0 : -q.lw * 0.4), (top[1] + foot[1]) / 2 + (pose === 'walk' ? Math.max(0, Math.cos(step)) * q.leg * 0.06 : 0)];
    (near ? parts : farParts).push({ k: 'limb', pts: [top, knee, foot], w: q.lw, c: near ? legC : far });
    if (hoof) (near ? parts : farParts).push({ k: 'limb', pts: [[foot[0] - q.lw * 0.1, 0.06], [foot[0] + q.lw * 0.15, 0.05]], w: q.lw * 0.9, c: hoof });
  };
  for (const [x, front] of [[-q.len * 0.62, false], [q.len * 0.6, true]] as Array<[number, boolean]>) {
    legAt(x + q.len * 0.1, false, front);
    legAt(x, true, front);
  }
  // Tail.
  const tailBase = B(-q.len * 0.95, bodyY + q.bh * 0.35);
  const wag = Math.sin(t * (pose === 'bark' ? 16 : q.tail === 'wag' ? 9 : 2.2) + seed * 3) * (pose === 'growl' ? 0.15 : 1);
  const tailC = q.c.tail ?? q.c.body;
  if (q.tail === 'wag') parts.push({ k: 'limb', pts: [tailBase, add(tailBase, [-0.12, 0.12 + 0.03 * wag]), add(tailBase, [-0.2 + 0.05 * wag, 0.26])], w: q.lw * 0.6, c: tailC });
  else if (q.tail === 'long') parts.push({ k: 'limb', pts: [tailBase, add(tailBase, [-0.18, 0.05]), add(tailBase, [-0.26 + 0.04 * wag, 0.25]), add(tailBase, [-0.2 + 0.05 * wag, 0.36])], w: q.lw * 0.55, c: tailC });
  else if (q.tail === 'curl') parts.push({ k: 'limb', pts: [tailBase, add(tailBase, [-0.06, 0.14]), add(tailBase, [0.06, 0.2]), add(tailBase, [0.08, 0.1])], w: q.lw * (kind === 'pig' ? 0.35 : 0.7), c: tailC });
  else if (q.tail === 'tuft') {
    const end = add(tailBase, [-0.12 + 0.03 * wag, -q.bh * 1.5]);
    parts.push({ k: 'limb', pts: [tailBase, add(tailBase, [-0.12, -0.1]), end], w: q.lw * (kind === 'horse' ? 0.9 : 0.25), c: tailC });
    if (kind === 'cow') parts.push({ k: 'ell', x: end[0], y: end[1], rx: 0.06, ry: 0.1, c: '#3A3330' });
  } else if (q.tail === 'bush') parts.push({ k: 'ell', x: tailBase[0] - 0.22, y: tailBase[1] - 0.04 + 0.02 * wag, rx: 0.3, ry: 0.11, rot: -0.35 + 0.08 * wag, c: tailC });
  else if (q.tail === 'stub') parts.push({ k: 'ell', x: tailBase[0] - 0.03, y: tailBase[1] + 0.03, rx: 0.07, ry: 0.06, c: tailC });
  // Body.
  parts.push({ k: 'ell', x: bc[0], y: bc[1], rx: q.len, ry: q.bh * breathe, rot: tilt, c: q.c.body });
  if (kind === 'sheep') for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    parts.push({ k: 'ell', x: bc[0] + Math.cos(a) * q.len * 0.9, y: bc[1] + Math.sin(a) * q.bh * 0.85 * breathe, rx: q.bh * 0.42, ry: q.bh * 0.42, c: q.c.body });
  }
  if (kind === 'bear') parts.push({ k: 'ell', x: bc[0] + q.len * 0.35, y: bc[1] + q.bh * 0.35, rx: q.len * 0.45, ry: q.bh * 0.7, c: q.c.body });
  // Neck and head: up, grazing (head to the ground), or bowing (down and up again, the Nara deer's bow).
  const shoulder = B(q.len * 0.72, bodyY + q.bh * 0.35);
  let up = q.neckUp + tilt * 0.4;
  if (pose === 'eat') up = -1.05;
  else if (pose === 'lie') up = q.neckUp * 0.7;
  else if (pose === 'bark') up = q.neckUp + 0.12 + 0.22 * open;
  else if (pose === 'growl') up = Math.min(q.neckUp, 0.18);
  else if (pose === 'bow') {
    const cyc = (t * 0.55 + hash(seed) * 3) % 3;
    const dip = cyc < 1 ? Math.sin(cyc * Math.PI) ** 2 : 0;
    up = q.neckUp - dip * (q.neckUp + 0.85);
  }
  const lookAround = pose === 'stand' || pose === 'sit' ? 0.06 * Math.sin(t * 0.7 + seed) : 0;
  const growl = pose === 'growl';
  const reach = q.neckLen + (pose === 'eat' ? q.leg * 0.55 : 0);
  const headC: Pt = add(shoulder, [Math.cos(up + lookAround) * reach + q.head[0] * 0.4, Math.sin(up + lookAround) * reach]);
  if (pose === 'eat') headC[1] = Math.max(headC[1], q.head[1] * 0.9);
  if (q.neckLen > 0.06) parts.push({ k: 'limb', pts: [shoulder, add(shoulder, [(headC[0] - shoulder[0]) * 0.55, (headC[1] - shoulder[1]) * 0.55]), headC], w: q.neckW, c: q.c.body });
  const hc = q.c.head ?? q.c.body;
  // The head tips to follow the neck when it goes down.
  const tip = pose === 'eat' || pose === 'bow' ? Math.min(0, up) * 0.9 : 0;
  const H = (x: number, y: number): Pt => add(headC, rot(x, y, tip));
  const earBase = H(-q.head[0] * 0.35, q.head[1] * 0.75);
  const earC = q.c.ear ?? hc;
  const flick = hash(seed + Math.floor(t * 0.5)) < 0.12 ? 0.25 * Math.sin(t * 20) : 0;
  if (q.ear === 'point') parts.push({ k: 'poly', pts: [add(earBase, [-q.earSize * 0.55, -0.02]), growl ? add(earBase, [-q.earSize * 1.25, q.earSize * 0.55]) : add(earBase, [-q.earSize * 0.25 + flick * 0.1, q.earSize * 1.3]), add(earBase, [q.earSize * 0.45, 0])], c: earC });
  else if (q.ear === 'round') parts.push({ k: 'ell', x: earBase[0], y: earBase[1] + 0.04, rx: q.earSize, ry: q.earSize, c: earC });
  else if (q.ear === 'long') parts.push({ k: 'ell', x: earBase[0] - 0.04, y: earBase[1] + q.earSize * 1.2, rx: q.earSize * 0.4, ry: q.earSize * 1.4, rot: 0.25, c: earC });
  // Antlers on the deer that leads the herd.
  if (kind === 'deer' && lead) {
    const a0 = H(-q.head[0] * 0.1, q.head[1] * 0.85);
    const beam: Pt[] = [a0, add(a0, [-0.08, 0.28]), add(a0, [-0.02, 0.5]), add(a0, [0.06, 0.62])];
    parts.push({ k: 'limb', pts: beam, w: 0.045, c: '#E9DCC2' });
    parts.push({ k: 'limb', pts: [add(a0, [-0.07, 0.25]), add(a0, [0.1, 0.36])], w: 0.035, c: '#E9DCC2' });
    parts.push({ k: 'limb', pts: [add(a0, [-0.03, 0.46]), add(a0, [-0.16, 0.6])], w: 0.03, c: '#E9DCC2' });
  }
  if (kind === 'cow') parts.push({ k: 'limb', pts: [H(-q.head[0] * 0.2, q.head[1] * 0.85), H(-q.head[0] * 0.05, q.head[1] * 1.35)], w: 0.06, c: '#EDE3CC' });
  if (kind === 'horse') {
    // The mane down the back of the neck.
    const m0 = add(shoulder, [-0.12, q.neckW * 0.35]);
    parts.push({ k: 'limb', pts: [m0, add(m0, [(headC[0] - m0[0]) * 0.5 - 0.06, (headC[1] - m0[1]) * 0.5 + 0.06]), H(-q.head[0] * 0.6, q.head[1] * 0.9)], w: 0.13, c: shade(q.c.body, -0.55) });
  }
  parts.push({ k: 'ell', x: headC[0], y: headC[1], rx: q.head[0], ry: q.head[1], rot: tip, c: hc });
  if (open > 0.02) {
    const gap = H(q.head[0] * 0.85, -q.head[1] * 0.25 - q.snout[1] * (0.45 + open * 0.7));
    const jaw = H(q.head[0] * 0.75, -q.head[1] * 0.25 - q.snout[1] * (0.8 + open * 1.4));
    parts.push({ k: 'ell', x: gap[0], y: gap[1], rx: q.snout[0] * 0.85, ry: q.snout[1] * (0.35 + open * 0.75), rot: tip - 0.3 * open, c: '#4A1A20' });
    parts.push({ k: 'ell', x: jaw[0], y: jaw[1], rx: q.snout[0] * 0.85, ry: q.snout[1] * 0.42, rot: tip - 0.4 * open, c: q.c.snout ?? hc });
  }
  const sn = H(q.head[0] * 0.85, -q.head[1] * 0.25);
  parts.push({ k: 'ell', x: sn[0], y: sn[1], rx: q.snout[0], ry: q.snout[1], rot: tip, c: q.c.snout ?? hc });
  if (q.ear === 'flop') {
    const fe = H(-q.head[0] * 0.45, q.head[1] * 0.4);
    parts.push({ k: 'ell', x: fe[0] - 0.02, y: fe[1] - q.earSize * 0.6, rx: q.earSize * 0.5, ry: q.earSize, rot: tip - 0.35, c: q.ear === 'flop' ? shade(earC, -0.12) : earC });
  }
  p.group(farParts);
  p.group(parts);
  // Markings and colour inside the outline.
  const marks: Part[] = [];
  if (q.c.belly) marks.push({ k: 'ell', x: bc[0] + q.len * 0.1, y: bc[1] - q.bh * 0.65, rx: q.len * 0.75, ry: q.bh * 0.45, rot: tilt, c: q.c.belly });
  if (kind === 'cow') for (let i = 0; i < 4; i++) marks.push({ k: 'ell', x: bc[0] + (hash(seed * 7 + i) - 0.5) * q.len * 1.5, y: bc[1] + (hash(seed * 11 + i) - 0.4) * q.bh, rx: 0.16 + hash(i + seed) * 0.14, ry: 0.12 + hash(i * 3 + seed) * 0.1, rot: hash(i) * 2, c: '#2B2627' });
  if (kind === 'deer') for (let i = 0; i < 9; i++) marks.push({ k: 'ell', x: bc[0] + (-0.75 + (i % 5) * 0.32 + (i > 4 ? 0.16 : 0)) * q.len, y: bc[1] + q.bh * (i > 4 ? 0.15 : 0.45), rx: 0.035, ry: 0.03, c: '#F7EEDF' });
  if (kind === 'fox') marks.push({ k: 'ell', x: tailBase[0] - 0.46, y: tailBase[1] - 0.12, rx: 0.1, ry: 0.08, c: '#F7EFE3' });
  if (kind === 'dog' && q.c.snout) marks.push({ k: 'ell', x: bc[0] + q.len * 0.55, y: bc[1] - q.bh * 0.3, rx: q.len * 0.35, ry: q.bh * 0.6, c: q.c.snout });
  p.inside(marks);
  p.shadeAll(bodyY + q.bh + 0.4, 0);
  // Face.
  const blink = (t + hash(seed) * 4) % 3.7 < 0.13;
  const eyeAt = H(q.head[0] * 0.2, q.head[1] * 0.25);
  p.eye(eyeAt[0], eyeAt[1], Math.max(0.022, q.head[1] * 0.17), blink);
  const noseAt = H(q.head[0] * 0.85 + q.snout[0] * 0.85, -q.head[1] * 0.18);
  p.dot(noseAt[0], noseAt[1], Math.max(0.018, q.snout[1] * 0.32), q.c.nose);
  if (kind === 'pig') {
    p.dot(noseAt[0] - 0.015, noseAt[1] - 0.02, 0.018, '#7A3A38');
    p.dot(noseAt[0] - 0.015, noseAt[1] + 0.03, 0.018, '#7A3A38');
  }
  if (kind === 'cat') for (const dy of [-0.015, 0.015]) p.line([add(noseAt, [-0.02, dy]), add(noseAt, [0.12, dy * 3])], 0.008, '#FFFFFF');
  if (open > 0.15) {
    const lip = -q.head[1] * 0.25 - q.snout[1] * 0.62;
    for (let k = 0; k < 4; k++) {
      const at = H(q.head[0] * (0.55 + k * 0.16), lip);
      p.line([at, add(at, rot(0, -0.03, tip))], 0.02, '#FFFFFF');
    }
  }
  if (growl) for (let k = 0; k < 2; k++) {
    const w0 = H(q.head[0] * (0.75 + k * 0.14), -q.head[1] * 0.02);
    p.line([w0, add(w0, [0.03, 0.03])], 0.01, INK);
  }
  if (pose === 'bark' && open > 0.45) {
    const m0 = H(q.head[0] + q.snout[0] * 1.6, -q.head[1] * 0.3);
    for (const a of [-0.5, 0, 0.5]) p.line([add(m0, rot(0.04, 0, a + tip)), add(m0, rot(0.16, 0, a + tip))], 0.018, INK);
  }
}

/** Birds: a round body on thin legs, a small head, a beak, and what marks the kind (the chicken's comb, the crane's red cap). */
function paintBird(p: Pen, kind: 'chicken' | 'crane' | 'crow', pose: AnimalPose, t: number, seed: number): void {
  const crane = kind === 'crane';
  const body = kind === 'chicken' ? '#F5EFE2' : crane ? '#F7F6F2' : '#24222A';
  const legH = crane ? 1.05 : kind === 'chicken' ? 0.18 : 0.12;
  const br: Pt = crane ? [0.42, 0.24] : kind === 'chicken' ? [0.26, 0.21] : [0.2, 0.13];
  const bodyY = legH + br[1] * 0.8;
  const legC = crane ? '#2E2A2B' : kind === 'chicken' ? '#E8A43A' : '#3A3640';
  const peck = pose === 'eat' || pose === 'bow' ? Math.max(0, Math.sin(t * (crane ? 1.6 : 4.5) + seed)) ** 2 : 0;
  const parts: Part[] = [];
  const far: Part[] = [];
  for (const [dx, near] of [[0.05, false], [-0.04, true]] as Array<[number, boolean]>) {
    (near ? parts : far).push({ k: 'limb', pts: [[dx, bodyY - br[1] * 0.5], [dx + 0.02, 0.03]], w: crane ? 0.035 : 0.03, c: near ? legC : shade(legC, -0.2) });
    (near ? parts : far).push({ k: 'limb', pts: [[dx - 0.04, 0.02], [dx + 0.1, 0.02]], w: 0.025, c: near ? legC : shade(legC, -0.2) });
  }
  // Tail.
  if (kind === 'chicken') parts.push({ k: 'poly', pts: [[-br[0] * 0.7, bodyY + 0.02], [-br[0] * 1.35, bodyY + br[1] * 1.5], [-br[0] * 0.95, bodyY - br[1] * 0.2]], c: '#C2412E' });
  else if (crane) parts.push({ k: 'poly', pts: [[-br[0] * 0.6, bodyY + 0.05], [-br[0] * 1.35, bodyY - br[1] * 0.4], [-br[0] * 0.5, bodyY - br[1] * 0.6]], c: '#1F1D22' });
  else parts.push({ k: 'poly', pts: [[-br[0] * 0.6, bodyY + 0.03], [-br[0] * 1.5, bodyY - 0.05], [-br[0] * 0.6, bodyY - br[1] * 0.5]], c: body });
  parts.push({ k: 'ell', x: 0, y: bodyY, rx: br[0], ry: br[1] * (1 + 0.02 * Math.sin(t * 3 + seed)), rot: crane ? 0.12 : 0.18, c: body });
  // Neck and head (down to peck).
  const neck0: Pt = [br[0] * 0.65, bodyY + br[1] * 0.4];
  const nl = crane ? 0.72 : kind === 'chicken' ? 0.2 : 0.1;
  const a = 1.25 - peck * 2.2;
  const head: Pt = add(neck0, [Math.cos(a) * nl + 0.04, Math.sin(a) * nl]);
  const hr = crane ? 0.09 : kind === 'chicken' ? 0.11 : 0.08;
  if (head[1] < hr) head[1] = hr;
  parts.push({ k: 'limb', pts: [neck0, add(neck0, [(head[0] - neck0[0]) * 0.5 + (crane ? 0.08 : 0), (head[1] - neck0[1]) * 0.55]), head], w: crane ? 0.07 : hr * 1.3, c: crane ? '#F7F6F2' : body });
  if (crane) parts.push({ k: 'limb', pts: [add(neck0, [(head[0] - neck0[0]) * 0.45 + 0.06, (head[1] - neck0[1]) * 0.45]), add(head, [-0.03, -0.06])], w: 0.075, c: '#1F1D22' });
  if (kind === 'chicken') parts.push({ k: 'poly', pts: [add(head, [-0.07, 0.08]), add(head, [-0.04, 0.17]), add(head, [0, 0.11]), add(head, [0.03, 0.18]), add(head, [0.07, 0.08])], c: '#D8352A' });
  parts.push({ k: 'ell', x: head[0], y: head[1], rx: hr, ry: hr, c: body });
  const tipA = a - 1.25;
  const beakLen = crane ? 0.26 : 0.09;
  parts.push({ k: 'poly', pts: [add(head, rot(hr * 0.7, hr * 0.3, tipA)), add(head, rot(hr * 0.7 + beakLen, -hr * 0.05, tipA)), add(head, rot(hr * 0.7, -hr * 0.35, tipA))], c: crane ? '#5C6E4A' : kind === 'chicken' ? '#E8A43A' : '#3A3640' });
  if (kind === 'chicken') parts.push({ k: 'ell', x: head[0] + hr * 0.6, y: head[1] - hr * 0.75, rx: 0.03, ry: 0.05, c: '#D8352A' });
  p.group(far);
  p.group(parts);
  p.inside(crane ? [{ k: 'ell', x: head[0] - hr * 0.05, y: head[1] + hr * 0.75, rx: hr * 0.6, ry: hr * 0.4, c: '#D8352A' }] : kind === 'chicken' ? [{ k: 'ell', x: -br[0] * 0.15, y: bodyY + 0.02, rx: br[0] * 0.5, ry: br[1] * 0.45, rot: 0.2, c: '#EADCC4' }] : []);
  p.shadeAll(bodyY + br[1] + 0.3, 0);
  const blink = (t + hash(seed) * 4) % 3.3 < 0.12;
  p.eye(head[0] + hr * 0.25, head[1] + hr * 0.15, hr * 0.22, blink);
}

/** The monkey (a snow monkey, sitting): round furry body, red face, arms on the knees. */
function paintMonkey(p: Pen, t: number, seed: number): void {
  const fur = '#8E7A68';
  const face = '#E07D7D';
  const sway = 0.03 * Math.sin(t * 0.9 + seed);
  const parts: Part[] = [];
  parts.push({ k: 'ell', x: -0.1, y: 0.12, rx: 0.24, ry: 0.12, c: shade(fur, -0.15) });
  parts.push({ k: 'ell', x: 0, y: 0.36, rx: 0.28, ry: 0.32, c: fur });
  parts.push({ k: 'limb', pts: [[0.1, 0.5], [0.24, 0.28], [0.2, 0.1]], w: 0.1, c: fur });
  parts.push({ k: 'ell', x: 0.22, y: 0.1, rx: 0.08, ry: 0.05, c: shade(fur, -0.1) });
  const head: Pt = [0.08 + sway, 0.78];
  parts.push({ k: 'ell', x: head[0], y: head[1], rx: 0.21, ry: 0.2, c: fur });
  parts.push({ k: 'ell', x: head[0] - 0.12, y: head[1] + 0.04, rx: 0.06, ry: 0.07, c: fur });
  p.group(parts);
  p.inside([{ k: 'ell', x: head[0] + 0.07, y: head[1] - 0.02, rx: 0.13, ry: 0.13, c: face }, { k: 'ell', x: head[0] + 0.06, y: head[1] - 0.1, rx: 0.1, ry: 0.06, c: face }]);
  p.shadeAll(1.0, 0);
  const blink = (t + hash(seed) * 4) % 4.1 < 0.13;
  p.eye(head[0] + 0.1, head[1] + 0.02, 0.028, blink);
  p.line([[head[0] + 0.09, head[1] - 0.11], [head[0] + 0.15, head[1] - 0.12]], 0.012, '#5A2A2A');
}

/** The rabbit, crouched: haunch, body, long ears up, a white puff of a tail. */
function paintRabbit(p: Pen, t: number, seed: number): void {
  const fur = hash(seed) < 0.5 ? '#B89878' : '#F2EEE6';
  const parts: Part[] = [];
  const twitch = 0.04 * Math.sin(t * 14) * (hash(seed + Math.floor(t)) < 0.3 ? 1 : 0);
  parts.push({ k: 'ell', x: -0.24, y: 0.14, rx: 0.08, ry: 0.07, c: '#FFFFFF' });
  parts.push({ k: 'ell', x: -0.08, y: 0.2, rx: 0.2, ry: 0.18, c: fur });
  parts.push({ k: 'ell', x: 0.06, y: 0.24, rx: 0.2, ry: 0.15, c: fur });
  parts.push({ k: 'limb', pts: [[0.16, 0.18], [0.2, 0.04]], w: 0.06, c: fur });
  parts.push({ k: 'limb', pts: [[-0.12, 0.05], [0.06, 0.04]], w: 0.07, c: fur });
  const head: Pt = [0.24, 0.4];
  parts.push({ k: 'ell', x: head[0] - 0.08, y: head[1] + 0.22, rx: 0.045, ry: 0.17, rot: 0.25 + twitch, c: fur });
  parts.push({ k: 'ell', x: head[0] - 0.02, y: head[1] + 0.22, rx: 0.045, ry: 0.17, rot: 0.1, c: fur });
  parts.push({ k: 'ell', x: head[0], y: head[1], rx: 0.13, ry: 0.11, c: fur });
  p.group(parts);
  p.inside([{ k: 'ell', x: head[0] - 0.02, y: head[1] + 0.24, rx: 0.018, ry: 0.11, rot: 0.1, c: '#E8A8B0' }]);
  p.shadeAll(0.8, 0);
  const blink = (t + hash(seed) * 4) % 3.9 < 0.13;
  p.eye(head[0] + 0.04, head[1] + 0.03, 0.026, blink);
  p.dot(head[0] + 0.125, head[1] - 0.02, 0.016, '#E58A9A');
}

/** Paint one animal into its own canvas: feet on the bottom edge, facing right. */
export function paintAnimal(canvas: HTMLCanvasElement, kind: TownAnimal, pose: AnimalPose, t: number, seed: number, lead: boolean): void {
  const ctx = canvas.getContext('2d')!;
  const { w } = SIZE[kind];
  const s = canvas.width / w;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const p = new Pen(ctx, s, canvas.width / 2, canvas.height - 0.06 * s);
  const quad = QUADS[kind];
  if (quad) return paintQuad(p, quad(seed), pose, t, seed, kind, lead);
  if (kind === 'chicken' || kind === 'crane' || kind === 'crow') return paintBird(p, kind, pose, t, seed);
  if (kind === 'monkey') return paintMonkey(p, t, seed);
  if (kind === 'rabbit') return paintRabbit(p, t, seed);
}

/** Where an animal's collar is (x along the way it faces, y up from its feet): a leash ties there. */
export function animalCollar(kind: TownAnimal, seed: number): [number, number] {
  const quad = QUADS[kind];
  if (!quad) return [0, SIZE[kind].h * 0.5];
  const q = quad(seed);
  return [q.len * 0.72 + q.neckLen * 0.35, q.leg + q.bh * 1.2 + q.neckLen * 0.45];
}

/** What a prop's value asks of the animals: how many (1-8) and the pose ("deer=3 bow", "dog=sit", "horse"). */
export function animalSpec(value: string): { n: number; pose: AnimalPose } {
  const words = value.toLowerCase().split(/[\s+,]+/).filter(Boolean);
  const num = words.map((w) => parseInt(w, 10)).find((n) => Number.isFinite(n));
  const pose = (words.find((w) => (ANIMAL_POSES as readonly string[]).includes(w)) as AnimalPose | undefined) ?? 'stand';
  return { n: Math.max(1, Math.min(8, num ?? 1)), pose };
}

export interface AnimalCard {
  mesh: THREE.Mesh;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  mat: THREE.MeshBasicMaterial;
  key: string;
}

/** A card for one animal: lit by the mood, casting its own shadow, the way the flat people's cards do. */
export function animalCard(kind: TownAnimal): AnimalCard {
  const { w, h } = SIZE[kind];
  const canvas = document.createElement('canvas');
  const px = Math.round(Math.min(640, Math.max(256, w * 150)));
  canvas.width = px;
  canvas.height = Math.round((px * h) / w);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  aoSolid(mesh);
  mesh.castShadow = true;
  mesh.renderOrder = 2;
  return { mesh, canvas, tex, mat, key: '' };
}

/** Where each of a herd stands around the prop's spot, and which way it faces (+1 right, -1 left). */
export function herdSpots(n: number, seed: number, w: number): Array<{ dx: number; dz: number; face: number }> {
  const out: Array<{ dx: number; dz: number; face: number }> = [];
  for (let i = 0; i < n; i++) {
    const row = i % 2;
    out.push({ dx: (i - (n - 1) / 2) * w * 0.75 + (hash(seed + i * 5) - 0.5) * w * 0.3, dz: -row * w * 0.45 - (hash(seed + i * 9) - 0.5) * 0.4, face: hash(seed + i * 13) < 0.7 ? 1 : -1 });
  }
  return out;
}
