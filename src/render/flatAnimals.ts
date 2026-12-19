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
  // 2026-12-14: the working animals (wagons, carriages, plows). The elephant's back is about 3.5 up (a person ~2.1, the
  // horse's back ~1.9): its card is tall enough for the trunk raised.
  ox: { w: 4.2, h: 2.8 },
  donkey: { w: 3.2, h: 2.7 },
  camel: { w: 4.2, h: 3.4 },
  elephant: { w: 5.2, h: 4.6 },
  goat: { w: 1.8, h: 1.5 },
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
  ear: 'point' | 'flop' | 'round' | 'long' | 'side' | 'none';
  earSize: number;
  tail: 'wag' | 'long' | 'bush' | 'tuft' | 'stub' | 'curl' | 'puff' | 'up' | 'none';
  /** Steps a second against the default (big animals walk slower). */
  gait?: number;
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
  // A big working ox: heavy shoulders (a hump over them), short curved horns, a dewlap under the throat.
  ox: (seed) => {
    const coats = ['#8A5236', '#6B4630', '#B88A5A', '#3F3532', '#D9CDB6'];
    const body = coats[Math.floor(hash(seed) * coats.length)];
    return { len: 1.05, bh: 0.5, leg: 0.82, lw: 0.24, neckLen: 0.3, neckUp: 0.25, neckW: 0.5, head: [0.28, 0.24], snout: [0.17, 0.16], ear: 'flop', earSize: 0.12, tail: 'tuft', gait: 0.75, c: { body, snout: shade(body, 0.3), nose: '#3A2E2A', tail: body, hoof: '#2B2420' } };
  },
  // Grey, long ears, a pale muzzle and belly, a dark stripe down the mane and back.
  donkey: (seed) => {
    const coats = ['#8F8A86', '#7D7672', '#9C9289', '#6E6865', '#7A6150'];
    const body = coats[Math.floor(hash(seed) * coats.length)];
    return { len: 0.7, bh: 0.32, leg: 0.8, lw: 0.13, neckLen: 0.48, neckUp: 0.9, neckW: 0.27, head: [0.26, 0.15], snout: [0.16, 0.13], ear: 'long', earSize: 0.16, tail: 'tuft', gait: 1.1, c: { body, belly: '#E4DFD7', snout: '#E4DFD7', nose: '#3A3634', tail: body, hoof: '#2B2420' } };
  },
  // One hump (a dromedary), a long neck curving down and up, knobbly knees, padded feet.
  camel: (seed) => {
    const coats = ['#C9A06A', '#C29A64', '#D4B07A', '#B08656'];
    const body = coats[Math.floor(hash(seed) * coats.length)];
    return { len: 0.85, bh: 0.36, leg: 1.55, lw: 0.12, neckLen: 1.0, neckUp: 0.75, neckW: 0.22, head: [0.26, 0.13], snout: [0.14, 0.11], ear: 'round', earSize: 0.055, tail: 'tuft', gait: 0.7, c: { body, snout: shade(body, 0.18), nose: '#5A4030', tail: body, hoof: '#8C6A48' } };
  },
  // Big and grey: pillar legs, a big ear, a swaying trunk, small tusks (painted by kind in paintQuad).
  elephant: (seed) => {
    const coats = ['#9A979C', '#8E8B8F', '#A39C98'];
    const body = coats[Math.floor(hash(seed) * coats.length)];
    return { len: 1.2, bh: 0.82, leg: 1.95, lw: 0.44, neckLen: 0.22, neckUp: 0.5, neckW: 0.95, head: [0.52, 0.55], snout: [0.2, 0.3], ear: 'none', earSize: 0, tail: 'tuft', gait: 0.55, c: { body, nose: INK, tail: body } };
  },
  // Small, short horns curving back, a little beard, a short tail up.
  goat: (seed) => {
    const coats = ['#F2EEE6', '#8A5A3C', '#3A3436', '#C9B49A', '#B5763E'];
    const body = coats[Math.floor(hash(seed) * coats.length)];
    return { len: 0.45, bh: 0.21, leg: 0.5, lw: 0.075, neckLen: 0.22, neckUp: 1.0, neckW: 0.15, head: [0.16, 0.105], snout: [0.1, 0.07], ear: 'side', earSize: 0.08, tail: 'up', c: { body, nose: INK, hoof: '#2B2420' } };
  },
};

const lerpPt = (a: Pt, b: Pt, u: number): Pt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

/** A point along a polyline (0 = its start, 1 = its end) and the way it runs there. */
function along(pts: Pt[], f: number): { at: Pt; d: Pt } {
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(l);
    total += l;
  }
  let want = Math.max(0, Math.min(1, f)) * total;
  for (let i = 0; i < lens.length; i++) {
    if (want <= lens[i] || i === lens.length - 1) {
      const u = lens[i] > 1e-6 ? Math.min(1, want / lens[i]) : 0;
      const a = pts[i];
      const b = pts[i + 1];
      const l = lens[i] > 1e-6 ? lens[i] : 1;
      return { at: lerpPt(a, b, u), d: lens[i] > 1e-6 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : [1, 0] };
    }
    want -= lens[i];
  }
  return { at: pts[0], d: [1, 0] };
}

function paintQuad(p: Pen, q: Quad, pose: AnimalPose, t: number, seed: number, kind: TownAnimal, lead: boolean, harness: boolean): void {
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
  const elephant = kind === 'elephant';
  const parts: Part[] = [];
  const farParts: Part[] = [];
  // Painted after the body's own outline, with an outline of their own: the harness, the tusks.
  const over: Part[] = [];
  // The elephant's ear, over everything else.
  const topParts: Part[] = [];
  const feet: Pt[] = [];
  const gait = 8.5 * (q.gait ?? 1);
  // The elephant stands on its feet (not through the ground), each a wide round pad.
  const footY = elephant ? q.lw * 0.42 : 0.04;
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
    const step = pose === 'walk' ? t * gait + (front ? 0 : Math.PI) + (near ? 0 : Math.PI * 0.5) : 0;
    const foot: Pt = pose === 'walk' ? [top[0] + Math.sin(step) * q.leg * 0.32, footY + Math.max(0, Math.cos(step)) * q.leg * 0.14] : [top[0] + sway, footY];
    const knee: Pt = [(top[0] + foot[0]) / 2 + (front ? 0 : -q.lw * 0.4), (top[1] + foot[1]) / 2 + (pose === 'walk' ? Math.max(0, Math.cos(step)) * q.leg * 0.06 : 0)];
    const into = near ? parts : farParts;
    into.push({ k: 'limb', pts: [top, knee, foot], w: q.lw, c: near ? legC : far });
    // The camel's knobbly knees; the elephant's wide feet.
    if (kind === 'camel') into.push({ k: 'ell', x: knee[0], y: knee[1], rx: q.lw * 0.78, ry: q.lw * 0.7, c: near ? legC : far });
    if (elephant) into.push({ k: 'ell', x: foot[0] + 0.02, y: foot[1] - q.lw * 0.12, rx: q.lw * 0.62, ry: q.lw * 0.32, c: near ? legC : far });
    // The hoof goes with the foot when it lifts (it used to stay on the ground while walking).
    if (hoof) into.push({ k: 'limb', pts: [[foot[0] - q.lw * 0.1, foot[1] + 0.02], [foot[0] + q.lw * 0.15, foot[1] + 0.01]], w: q.lw * 0.9, c: hoof });
    if (near) feet.push(foot);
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
    else if (kind !== 'horse') parts.push({ k: 'ell', x: end[0], y: end[1], rx: Math.max(0.035, q.lw * 0.26), ry: Math.max(0.06, q.lw * 0.42), c: shade(tailC, -0.5) });
  } else if (q.tail === 'bush') parts.push({ k: 'ell', x: tailBase[0] - 0.22, y: tailBase[1] - 0.04 + 0.02 * wag, rx: 0.3, ry: 0.11, rot: -0.35 + 0.08 * wag, c: tailC });
  else if (q.tail === 'stub') parts.push({ k: 'ell', x: tailBase[0] - 0.03, y: tailBase[1] + 0.03, rx: 0.07, ry: 0.06, c: tailC });
  else if (q.tail === 'up') parts.push({ k: 'limb', pts: [tailBase, add(tailBase, [-0.04 + 0.015 * wag, 0.09]), add(tailBase, [-0.02 + 0.03 * wag, 0.15])], w: q.lw * 0.75, c: tailC });
  // Body.
  parts.push({ k: 'ell', x: bc[0], y: bc[1], rx: q.len, ry: q.bh * breathe, rot: tilt, c: q.c.body });
  if (kind === 'sheep') for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    parts.push({ k: 'ell', x: bc[0] + Math.cos(a) * q.len * 0.9, y: bc[1] + Math.sin(a) * q.bh * 0.85 * breathe, rx: q.bh * 0.42, ry: q.bh * 0.42, c: q.c.body });
  }
  if (kind === 'bear') parts.push({ k: 'ell', x: bc[0] + q.len * 0.35, y: bc[1] + q.bh * 0.35, rx: q.len * 0.45, ry: q.bh * 0.7, c: q.c.body });
  if (kind === 'ox') {
    // The heavy shoulders.
    const s0 = B(q.len * 0.42, bodyY + q.bh * 0.28);
    parts.push({ k: 'ell', x: s0[0], y: s0[1], rx: q.len * 0.5, ry: q.bh * 0.82, rot: tilt, c: q.c.body });
  }
  if (kind === 'camel') {
    // The one hump.
    const h0 = B(-q.len * 0.08, bodyY + q.bh * 0.75);
    parts.push({ k: 'ell', x: h0[0], y: h0[1], rx: q.len * 0.5, ry: q.bh * 0.95 * breathe, rot: tilt + 0.05, c: q.c.body });
  }
  // Neck and head: up, grazing (head to the ground), or bowing (down and up again, the Nara deer's bow).
  const shoulder = B(q.len * 0.72, bodyY + q.bh * 0.35);
  let up = q.neckUp + tilt * 0.4;
  if (pose === 'eat') up = elephant ? q.neckUp - 0.25 : -1.05;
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
  // The elephant feeds with its trunk, the head stays up.
  const reach = q.neckLen + (pose === 'eat' && !elephant ? q.leg * 0.55 : 0);
  const headC: Pt = add(shoulder, [Math.cos(up + lookAround) * reach + q.head[0] * 0.4, Math.sin(up + lookAround) * reach]);
  if (pose === 'eat') headC[1] = Math.max(headC[1], q.head[1] * 0.9);
  const hc = q.c.head ?? q.c.body;
  // The head tips to follow the neck when it goes down.
  const tip = pose === 'eat' || pose === 'bow' ? Math.min(0, up) * 0.9 : 0;
  const H = (x: number, y: number): Pt => add(headC, rot(x, y, tip));
  // The neck: straight, or the camel's, forward and down from the chest and then up to the head.
  let neck: Pt[] = [shoulder, add(shoulder, [(headC[0] - shoulder[0]) * 0.55, (headC[1] - shoulder[1]) * 0.55]), headC];
  if (kind === 'camel' && headC[1] > shoulder[1] + 0.1) {
    const ctl: Pt = [shoulder[0] + (headC[0] - shoulder[0]) * 0.95, shoulder[1] - 0.12];
    neck = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      neck.push([(1 - u) ** 2 * shoulder[0] + 2 * (1 - u) * u * ctl[0] + u * u * headC[0], (1 - u) ** 2 * shoulder[1] + 2 * (1 - u) * u * ctl[1] + u * u * headC[1]]);
    }
    parts.push({ k: 'limb', pts: [shoulder, along(neck, 0.3).at], w: q.neckW * 1.45, c: q.c.body });
  }
  if (q.neckLen > 0.06) parts.push({ k: 'limb', pts: neck, w: q.neckW, c: q.c.body });
  if (kind === 'ox') {
    // The dewlap: a fold of skin hanging from the throat to the chest.
    const jaw = H(-q.head[0] * 0.05, -q.head[1] * 0.75);
    const chest = B(q.len * 0.8, bodyY - q.bh * 0.3);
    const sw = 0.02 * Math.sin(t * 2 + seed);
    const L = (u: number, dy: number): Pt => [jaw[0] + (chest[0] - jaw[0]) * u + (dy > 0 ? sw : 0), jaw[1] + (chest[1] - jaw[1]) * u - dy];
    parts.push({ k: 'poly', pts: [jaw, L(0.35, 0.16), L(0.7, 0.2), chest, L(0.5, -0.12)], c: q.c.body });
  }
  const earBase = H(-q.head[0] * 0.35, q.head[1] * 0.75);
  const earC = q.c.ear ?? hc;
  const flick = hash(seed + Math.floor(t * 0.5)) < 0.12 ? 0.25 * Math.sin(t * 20) : 0;
  let earTip: Pt | null = null;
  if (q.ear === 'point') parts.push({ k: 'poly', pts: [add(earBase, [-q.earSize * 0.55, -0.02]), growl ? add(earBase, [-q.earSize * 1.25, q.earSize * 0.55]) : add(earBase, [-q.earSize * 0.25 + flick * 0.1, q.earSize * 1.3]), add(earBase, [q.earSize * 0.45, 0])], c: earC });
  else if (q.ear === 'round') parts.push({ k: 'ell', x: earBase[0], y: earBase[1] + 0.04, rx: q.earSize, ry: q.earSize, c: earC });
  else if (q.ear === 'long') {
    // Long ears (the donkey's), leaning back, following the head when it goes down.
    const lean = 0.25 + tip + (growl ? 0.7 : 0) + flick * 0.3;
    const ec = add(earBase, rot(-0.04, q.earSize * 1.2, tip));
    parts.push({ k: 'ell', x: ec[0], y: ec[1], rx: q.earSize * 0.4, ry: q.earSize * 1.4, rot: lean, c: earC });
    earTip = add(ec, [-Math.sin(lean) * q.earSize * 1.1, Math.cos(lean) * q.earSize * 1.1]);
  } else if (q.ear === 'side') {
    // Ears out to the side and back (the goat's).
    const ec = add(earBase, rot(-q.earSize * 0.6, -q.earSize * 0.3, tip));
    parts.push({ k: 'ell', x: ec[0], y: ec[1], rx: q.earSize, ry: q.earSize * 0.38, rot: tip + 0.35 + flick * 0.4, c: earC });
  }
  // Antlers on the deer that leads the herd.
  if (kind === 'deer' && lead) {
    const a0 = H(-q.head[0] * 0.1, q.head[1] * 0.85);
    const beam: Pt[] = [a0, add(a0, [-0.08, 0.28]), add(a0, [-0.02, 0.5]), add(a0, [0.06, 0.62])];
    parts.push({ k: 'limb', pts: beam, w: 0.045, c: '#E9DCC2' });
    parts.push({ k: 'limb', pts: [add(a0, [-0.07, 0.25]), add(a0, [0.1, 0.36])], w: 0.035, c: '#E9DCC2' });
    parts.push({ k: 'limb', pts: [add(a0, [-0.03, 0.46]), add(a0, [-0.16, 0.6])], w: 0.03, c: '#E9DCC2' });
  }
  if (kind === 'cow') parts.push({ k: 'limb', pts: [H(-q.head[0] * 0.2, q.head[1] * 0.85), H(-q.head[0] * 0.05, q.head[1] * 1.35)], w: 0.06, c: '#EDE3CC' });
  if (kind === 'ox') {
    // Short horns curving forward and up; the far one behind the head.
    const horn = (bx: number, into: Part[], c: string): void => {
      const b0 = H(bx, q.head[1] * 0.8);
      into.push({ k: 'limb', pts: [b0, add(b0, rot(-0.03, 0.13, tip)), add(b0, rot(0.06, 0.23, tip)), add(b0, rot(0.16, 0.26, tip))], w: 0.065, c });
    };
    horn(-q.head[0] * 0.02, farParts, '#CFC3A8');
    horn(-q.head[0] * 0.22, parts, '#E9DFC6');
  }
  if (kind === 'goat') {
    // Short horns curving back.
    const h0 = H(-q.head[0] * 0.05, q.head[1] * 0.8);
    parts.push({ k: 'limb', pts: [h0, add(h0, rot(-0.05, 0.1, tip)), add(h0, rot(-0.14, 0.14, tip)), add(h0, rot(-0.2, 0.11, tip))], w: 0.035, c: '#B8AD98' });
  }
  if (kind === 'horse' || kind === 'donkey') {
    // The mane down the back of the neck (the donkey's short, upright and dark).
    const m0 = add(shoulder, [-0.12, q.neckW * 0.35]);
    parts.push({ k: 'limb', pts: [m0, add(m0, [(headC[0] - m0[0]) * 0.5 - 0.06, (headC[1] - m0[1]) * 0.5 + 0.06]), H(-q.head[0] * 0.6, q.head[1] * 0.9)], w: kind === 'horse' ? 0.13 : 0.085, c: shade(q.c.body, kind === 'horse' ? -0.55 : -0.6) });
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
  if (kind === 'goat') {
    // The little beard under the chin.
    parts.push({ k: 'poly', pts: [H(q.head[0] * 0.5, -q.head[1] * 0.7), H(q.head[0] * 0.4 + 0.01 * Math.sin(t * 1.7 + seed), -q.head[1] * 0.7 - 0.13), H(q.head[0] * 0.78, -q.head[1] * 0.78)], c: shade(q.c.body, -0.12) });
  }
  // The elephant's trunk: hanging and swaying, raised to trumpet (bark), or reaching to the ground and back to the mouth (eat).
  let trunk: Pt[] = [];
  let earE: { at: Pt; rx: number; ry: number; r: number } | null = null;
  if (elephant) {
    const b0 = H(q.head[0] * 0.85 + q.snout[0] * 0.55, -q.head[1] * 0.25 - q.snout[1] * 0.45);
    const sw = 0.07 * Math.sin(t * 1.3 + seed * 2);
    const hang: Pt[] = [[0, 0], [0.22, -0.7], [0.2 + sw, -1.4], [0.28 + sw * 1.4, -1.9], [0.42 + sw * 1.5, -1.86]];
    const raised: Pt[] = [[0, 0], [0.3, 0.2], [0.42, 0.7], [0.32, 1.1], [0.18, 1.22]];
    let set = hang.map((h, i) => lerpPt(h, raised[i], pose === 'bark' ? 0.75 + 0.25 * open : 0));
    if (pose === 'eat') {
      const ground: Pt[] = [[0, 0], [0.25, -0.8], [0.38, -(b0[1] - 0.55)], [0.5, -(b0[1] - 0.15)], [0.62, -(b0[1] - 0.12)]];
      const mouth: Pt[] = [[0, 0], [0.35, -0.55], [0.2, -0.85], [-0.05, -0.6], [-0.12, -0.35]];
      const c = Math.max(0, Math.sin(t * 1.1 + seed)) ** 2;
      set = ground.map((g, i) => lerpPt(g, mouth[i], c));
    }
    trunk = set.map(([x, y]) => [b0[0] + x, Math.max(0.1, b0[1] + y)] as Pt);
    parts.push({ k: 'limb', pts: [trunk[0], trunk[1]], w: 0.32, c: hc });
    parts.push({ k: 'limb', pts: [trunk[1], trunk[2], trunk[3]], w: 0.22, c: hc });
    parts.push({ k: 'limb', pts: [trunk[3], trunk[4]], w: 0.15, c: hc });
    // Small tusks beside it.
    const tb = H(q.head[0] * 0.7, -q.head[1] * 0.62);
    over.push({ k: 'limb', pts: [tb, add(tb, rot(0.16, -0.1, tip)), add(tb, rot(0.3, -0.02, tip))], w: 0.075, c: '#F4EEDC' });
    // The big ear, flapping slowly (spread wide when it trumpets or growls).
    const at = H(-q.head[0] * 0.5, -q.head[1] * 0.08);
    const r = tip + 0.12 + 0.1 * Math.sin(t * 1.5 + seed) + (pose === 'bark' || growl ? 0.25 : 0);
    earE = { at, rx: q.head[0] * 0.62, ry: q.head[1] * 0.9, r };
    topParts.push({ k: 'ell', x: at[0], y: at[1], rx: earE.rx, ry: earE.ry, rot: r, c: shade(q.c.body, -0.04) });
  }
  // The harness (2026-12-14, for wagons, carriages and plows): a padded collar round the neck with traces back along
  // the body, a back pad and girth, a strap round the rump; the ox (and the cow) a wooden yoke on the neck with its bow.
  const yoke = kind === 'ox' || kind === 'cow';
  const sc = Math.max(0.5, Math.min(1.8, q.bh / 0.42));
  const leather = '#4A2E1C';
  if (harness) {
    const nw = Math.max(q.neckW, 0.12);
    const { at: P, d } = along(neck, yoke ? 0.4 : 0.22);
    const nrm: Pt = [-d[1], d[0]];
    const at = (b: Pt, a: number, n: number): Pt => [b[0] + d[0] * a + nrm[0] * n, b[1] + d[1] * a + nrm[1] * n];
    let from: Pt;
    if (yoke) {
      const crest = at(P, 0, nw * 0.5);
      // The bow: down the side of the neck from the bar and round under the throat.
      over.push({ k: 'limb', pts: [add(crest, [0.05 * sc, 0.06 * sc]), at(P, 0.08 * sc, nw * 0.1), at(P, 0.07 * sc, -nw * 0.45), at(P, -0.04 * sc, -nw * 0.62)], w: 0.05 * sc, c: '#D2A86A' });
      // The bar across the top of the neck, its near end cut square toward us, the bow's pegs through it.
      const b0 = add(crest, [-0.24 * sc, 0.06 * sc]);
      const b1 = add(crest, [0.24 * sc, 0.06 * sc]);
      over.push({ k: 'limb', pts: [b0, add(crest, [0, 0.09 * sc]), b1], w: 0.13 * sc, c: '#8B5A2B' });
      over.push({ k: 'ell', x: b1[0] + 0.02 * sc, y: b1[1] - 0.01 * sc, rx: 0.06 * sc, ry: 0.075 * sc, c: '#C99A5E' });
      over.push({ k: 'limb', pts: [add(crest, [0.05 * sc, 0.1 * sc]), add(crest, [0.05 * sc, 0.2 * sc])], w: 0.04 * sc, c: '#D2A86A' });
      over.push({ k: 'limb', pts: [add(crest, [-0.1 * sc, 0.1 * sc]), add(crest, [-0.1 * sc, 0.2 * sc])], w: 0.04 * sc, c: '#D2A86A' });
      from = at(P, -0.04 * sc, -nw * 0.62);
    } else {
      // The padded collar round the neck, the hames down its front.
      over.push({ k: 'ell', x: P[0], y: P[1], rx: Math.max(0.06, nw * 0.26), ry: nw * 0.74, rot: Math.atan2(d[1], d[0]), c: '#6B4226' });
      over.push({ k: 'limb', pts: [at(P, 0.03, nw * 0.62), at(P, 0.045, -nw * 0.62)], w: 0.035 * sc, c: '#C9A050' });
      from = at(P, 0.02, -nw * 0.2);
      // The back pad and girth (in front of the camel's hump), and the strap round the rump.
      const gx = kind === 'camel' ? q.len * 0.52 : q.len * 0.12;
      const gy = q.bh * Math.sqrt(Math.max(0, 1 - (gx / q.len) ** 2)) * 1.02;
      const pad = B(gx, bodyY + gy);
      over.push({ k: 'limb', pts: [pad, B(gx - 0.03, bodyY - gy)], w: 0.075 * sc, c: leather });
      over.push({ k: 'ell', x: pad[0], y: pad[1], rx: 0.13 * sc, ry: 0.07 * sc, rot: tilt, c: '#6B4226' });
      over.push({ k: 'limb', pts: [B(-q.len * 0.62, bodyY + q.bh * 0.7), B(-q.len * 0.9, bodyY + q.bh * 0.1), B(-q.len * 0.78, bodyY - q.bh * 0.55)], w: 0.05 * sc, c: leather });
    }
    // The traces (the ox's chain) back along the body to what it pulls.
    const trY = bodyY - q.bh * 0.1;
    over.push({ k: 'limb', pts: [from, B(q.len * 0.45, trY), B(-q.len * 0.5, trY - q.bh * 0.05), B(-q.len * 1.2, bodyY - q.bh * 0.3)], w: 0.055 * sc, c: yoke ? '#5A4632' : leather });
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
  const eyeAt = H(q.head[0] * 0.2, q.head[1] * 0.25);
  if (kind === 'donkey') {
    // The dark stripe down the back and across the shoulders, dark ear tips, a pale ring round the eye.
    const back: Pt[] = [];
    for (let i = 0; i <= 6; i++) {
      const x = q.len * (0.6 - i * 0.25);
      back.push(B(x, bodyY + q.bh * Math.sqrt(Math.max(0, 1 - (x / q.len) ** 2)) * 0.97));
    }
    marks.push({ k: 'limb', pts: back, w: 0.05, c: shade(q.c.body, -0.55) });
    marks.push({ k: 'limb', pts: [B(q.len * 0.5, bodyY + q.bh), B(q.len * 0.58, bodyY + q.bh * 0.25)], w: 0.04, c: shade(q.c.body, -0.5) });
    if (earTip) marks.push({ k: 'ell', x: earTip[0], y: earTip[1], rx: q.earSize * 0.4, ry: q.earSize * 0.45, c: shade(q.c.body, -0.6) });
    marks.push({ k: 'ell', x: eyeAt[0], y: eyeAt[1], rx: q.head[1] * 0.3, ry: q.head[1] * 0.32, c: '#E4DFD7' });
  }
  if (elephant) for (const f of feet) for (const dx of [0.3, 0.02]) marks.push({ k: 'ell', x: f[0] + 0.02 + q.lw * dx, y: q.lw * 0.1, rx: 0.055, ry: 0.045, c: '#E6DFCF' });
  p.inside(marks);
  p.group(over);
  p.group(topParts);
  p.shadeAll(bodyY + q.bh + 0.4, 0);
  // The fold of the elephant's ear, the creases across its trunk.
  if (earE) {
    const e = earE;
    const fold: Pt[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = -1.1 + (i / 8) * 2.3;
      fold.push(add(e.at, rot(e.rx * 0.78 * Math.cos(a), e.ry * 0.78 * Math.sin(a), e.r)));
    }
    p.line(fold, 0.016, 'rgba(23,22,28,0.45)');
  }
  for (let i = 0; i + 1 < trunk.length; i++) {
    const a = trunk[i];
    const b = trunk[i + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n: Pt = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    const half = (i === 0 ? 0.32 : i < 3 ? 0.22 : 0.15) * 0.36;
    for (const u of i === 0 ? [0.6] : [0.3, 0.7]) {
      const m = lerpPt(a, b, u);
      p.line([add(m, [n[0] * half, n[1] * half]), add(m, [-n[0] * half, -n[1] * half])], 0.012, 'rgba(23,22,28,0.5)');
    }
  }
  // The bridle (horse, donkey, camel in harness).
  if (harness && (kind === 'horse' || kind === 'donkey' || kind === 'camel')) {
    const bw = 0.03 * sc;
    p.line([H(-q.head[0] * 0.22, q.head[1] * 0.92), H(-q.head[0] * 0.12, -q.head[1] * 0.8)], bw, leather);
    p.line([H(q.head[0] * 0.62, q.head[1] * 0.3), H(q.head[0] * 0.62, -q.head[1] * 0.25 - q.snout[1] * 0.85)], bw, leather);
    p.line([H(-q.head[0] * 0.12, -q.head[1] * 0.1), H(q.head[0] * 0.62, -q.head[1] * 0.1)], bw, leather);
    const ring = H(q.head[0] * 0.75, -q.head[1] * 0.55);
    p.dot(ring[0], ring[1], 0.035 * sc, '#C9A050');
  }
  // Face.
  const blink = (t + hash(seed) * 4) % 3.7 < 0.13;
  p.eye(eyeAt[0], eyeAt[1], elephant ? 0.05 : Math.max(0.022, q.head[1] * 0.17), blink);
  const noseAt = H(q.head[0] * 0.85 + q.snout[0] * 0.85, -q.head[1] * 0.18);
  if (elephant) {
    const e = trunk[trunk.length - 1];
    p.dot(e[0] + 0.03, e[1] - 0.02, 0.035, INK);
  } else p.dot(noseAt[0], noseAt[1], Math.max(0.018, q.snout[1] * 0.32), q.c.nose);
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
    // The marks of the sound: at the mouth, or at the raised trunk's end.
    const m0 = elephant ? add(trunk[trunk.length - 1], [0.05, 0.12]) : H(q.head[0] + q.snout[0] * 1.6, -q.head[1] * 0.3);
    const aim = elephant ? 0.9 : tip;
    for (const a of [-0.5, 0, 0.5]) p.line([add(m0, rot(0.04, 0, a + aim)), add(m0, rot(0.16, 0, a + aim))], 0.018, INK);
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

/** Paint one animal into its own canvas: feet on the bottom edge, facing right. harness (from animalSpec) puts the
 *  four-legged ones in harness for a wagon, carriage or plow (an ox or cow gets a yoke). */
export function paintAnimal(canvas: HTMLCanvasElement, kind: TownAnimal, pose: AnimalPose, t: number, seed: number, lead: boolean, harness = false): void {
  const ctx = canvas.getContext('2d')!;
  const { w } = SIZE[kind];
  const s = canvas.width / w;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const p = new Pen(ctx, s, canvas.width / 2, canvas.height - 0.06 * s);
  const quad = QUADS[kind];
  if (quad) return paintQuad(p, quad(seed), pose, t, seed, kind, lead, harness);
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

/** Where a harnessed animal's traces end behind it (x along the way it faces, y up from its feet): the wagon,
 *  carriage or plow hitches there. */
export function animalHitch(kind: TownAnimal, seed: number): [number, number] {
  const quad = QUADS[kind];
  if (!quad) return [-SIZE[kind].w * 0.3, SIZE[kind].h * 0.3];
  const q = quad(seed);
  return [-q.len * 1.2, q.leg + q.bh * 0.55];
}

/** The words in a prop's value that put an animal in harness ("horse=2 harness walk", "ox=yoke"). */
export const ANIMAL_HARNESS_WORDS: readonly string[] = ['harness', 'harnessed', 'yoke', 'yoked'];

/** What a prop's value asks of the animals: how many (1-8), the pose ("deer=3 bow", "dog=sit", "horse") and whether
 *  they are in harness ("horse=2 harness walk"; harness goes with any pose). */
export function animalSpec(value: string): { n: number; pose: AnimalPose; harness: boolean } {
  const words = value.toLowerCase().split(/[\s+,]+/).filter(Boolean);
  const num = words.map((w) => parseInt(w, 10)).find((n) => Number.isFinite(n));
  const pose = (words.find((w) => (ANIMAL_POSES as readonly string[]).includes(w)) as AnimalPose | undefined) ?? 'stand';
  const harness = words.some((w) => ANIMAL_HARNESS_WORDS.includes(w));
  return { n: Math.max(1, Math.min(8, num ?? 1)), pose, harness };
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
