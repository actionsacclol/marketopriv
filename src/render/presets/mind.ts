import { num, storyBeats, str, type StoryBeat } from '@shared/presets';
import {
  MIND_EXITS, MIND_LEVELS, MIND_PLACES, mindActs, mindFoes, mindLanes, mindMadePlaces, mindPlace, mindPlaceAt, mindProps, mindStates,
  type MindAct, type MindActAt, type MindFoe, type MindLane, type MindLevel, type MindPiece, type MindPlace, type MindProp, type MindState, type MindWall,
} from '@shared/mind';
import { FONT, H, W, clamp01, easeInOut, easeOut, lerp, markLightFrame, registerPreset, type Ctx, type Env } from '../engine';
import { fxPost } from './fx';

// Stickman mindsets: 2-4 lanes stacked under a title, one glowing stick figure each, all in the same place.
// Every lane is a little room (a world 1080 wide and 360 tall: floor at FY, ceiling at CY) drawn through its own
// camera: the four-lane view shows the whole room, two lanes or a focused lane (cam=b) zoom in and follow the
// figure. Figures are neon tubes (a coloured glow round a light core) on a joint rig; their place across the room
// and their height persist from row to row, the way they were sent there (act>0.8, act^0.7).

type P = { x: number; y: number };
const RW = 1080;
const RH = 360;
const FY = 322;
const CY = 34;
/** How far up a figure's feet go at height 1. */
const HR = 112;
const TOP = 282;
const BOTTOM = 1600;
const GAP = 10;

const THIGH = 36;
const SHIN = 36;
const SPINE = 56;
const NECK = 6;
const HEAD = 15;
const UPPER = 30;
const FORE = 28;

const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const rad = (d: number): number => (d * Math.PI) / 180;
const wx = (x: number): number => 90 + x * 900;

function mixHex(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s: number): number => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, k));
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
const rgba = (hex: string, a: number): string => {
  const p = parseInt(hex.slice(1), 16);
  return `rgba(${(p >> 16) & 255},${(p >> 8) & 255},${p & 255},${a})`;
};

// ── The rig ────────────────────────────────────────────────────────────────
interface Pose {
  sp: number;
  hd: number;
  a1: [number, number];
  a2: [number, number];
  l1: [number, number];
  l2: [number, number];
  lift: number;
  /** Whole-body turn around the feet (deg, + = falls forward). */
  rot: number;
  dx: number;
}
const base = (o: Partial<Pose> = {}): Pose => ({ sp: 0, hd: 0, a1: [8, 4], a2: [-8, -4], l1: [6, 0], l2: [-6, 0], lift: 0, rot: 0, dx: 0, ...o });
const S = Math.sin;

/** A gait: legs and arms swinging at a speed (steps a second) and stride. */
function gait(p: Pose, t: number, rate: number, A: number, bend: number, arm: number, armBend: number): void {
  const ph = t * rate;
  for (const [leg, off] of [[p.l1, 0], [p.l2, Math.PI]] as const) {
    const th = A * S(ph + off);
    leg[0] = th;
    leg[1] = th - bend * Math.max(0, Math.cos(ph + off));
  }
  p.a1 = [-arm * S(ph), -arm * S(ph) + armBend];
  p.a2 = [arm * S(ph), arm * S(ph) + armBend];
}

/** The pose of an act at time t (seconds into the reel; seed staggers lanes). */
function poseOf(act: MindAct, t: number, seed: number, local: number): Pose {
  const T = t + seed * 1.37;
  const breath = S(T * 2.3);
  const p = base({ sp: 1.2 * breath });
  switch (act) {
    case 'idle':
    case 'stand':
      p.a1 = [8 + 2 * breath, 4];
      p.a2 = [-8 - 2 * breath, -4];
      p.dx = 2 * S(T * 0.8);
      break;
    case 'walk':
    case 'pace':
    case 'search':
      gait(p, T, 7, 26, 38, 22, 18);
      if (act === 'search') p.hd = 18 * S(T * 1.8);
      break;
    case 'run':
      p.sp = 14;
      gait(p, T, 11.5, 44, 80, 42, 85);
      p.lift = 6 * Math.abs(S(T * 11.5));
      break;
    case 'sprint':
      p.sp = 24;
      p.hd = -10;
      gait(p, T, 14, 52, 95, 55, 90);
      p.lift = 8 * Math.abs(S(T * 14));
      break;
    case 'carry':
      gait(p, T, 6, 20, 30, 0, 0);
      p.sp = -4;
      p.a1 = [62, 120];
      p.a2 = [56, 118];
      break;
    case 'climb': {
      const ph = T * 5.2;
      p.a1 = [170 + 10 * S(ph), 178];
      p.a2 = [150 - 25 * S(ph), 175];
      p.l1 = [40 + 35 * Math.max(0, S(ph)), -10];
      p.l2 = [40 + 35 * Math.max(0, -S(ph)), -10];
      p.sp = 6;
      p.hd = -14;
      break;
    }
    case 'hang': {
      const sw = 14 * S(T * 2.2);
      p.a1 = [178, 180];
      p.a2 = [172, 178];
      p.l1 = [sw + 8, sw + 2];
      p.l2 = [sw - 6, sw - 10];
      p.hd = -10;
      p.rot = sw * 0.4;
      break;
    }
    case 'swim': {
      const ph = T * 6;
      p.rot = 78;
      p.a1 = [150 + 60 * S(ph), 160 + 60 * S(ph)];
      p.a2 = [150 + 60 * S(ph + Math.PI), 160 + 60 * S(ph + Math.PI)];
      p.l1 = [-10 + 18 * S(ph * 1.6), -14 + 18 * S(ph * 1.6)];
      p.l2 = [-10 - 18 * S(ph * 1.6), -14 - 18 * S(ph * 1.6)];
      p.hd = -30;
      break;
    }
    case 'float': {
      const ph = T * 4;
      p.a1 = [70 + 25 * S(ph), 100 + 30 * S(ph)];
      p.a2 = [-70 - 25 * S(ph), -100 - 30 * S(ph)];
      p.l1 = [15 + 20 * S(ph * 0.8), 5];
      p.l2 = [-15 - 20 * S(ph * 0.8), -5];
      p.hd = -16;
      break;
    }
    case 'jump': {
      const ph = (T * 1.8) % 1;
      const up = Math.sin(Math.PI * ph);
      p.lift = 70 * up;
      p.l1 = [30 * (1 - up), -20 * (1 - up)];
      p.l2 = [-10 - 20 * (1 - up), -40 * (1 - up)];
      p.a1 = [120 + 50 * up, 150];
      p.a2 = [-120 - 50 * up, -150];
      break;
    }
    case 'crawl': {
      const ph = T * 5;
      p.rot = 62;
      p.sp = 12;
      p.hd = -60;
      p.l1 = [80 + 18 * S(ph), -10];
      p.l2 = [80 - 18 * S(ph), -10];
      p.a1 = [105 + 22 * S(ph + Math.PI), 120];
      p.a2 = [105 - 22 * S(ph + Math.PI), 120];
      break;
    }
    case 'dig': {
      const ph = (T * 1.9) % 1;
      const swing = ph < 0.55 ? easeInOut(ph / 0.55) : 1 - easeOut((ph - 0.55) / 0.45);
      p.sp = 10 + 32 * (1 - swing);
      p.a1 = [lerp(165, 60, 1 - swing), lerp(175, 70, 1 - swing)];
      p.a2 = [lerp(158, 55, 1 - swing), lerp(170, 65, 1 - swing)];
      p.l1 = [22, -6];
      p.l2 = [-22, -30];
      break;
    }
    case 'punch': {
      const ph = (T * 3.2) % 2;
      const a = Math.max(0, S(Math.PI * Math.min(1, ph)));
      const b = Math.max(0, S(Math.PI * Math.max(0, ph - 1)));
      p.sp = 8;
      p.a1 = [lerp(40, 92, a), lerp(150, 92, a)];
      p.a2 = [lerp(30, 92, b), lerp(140, 92, b)];
      p.l1 = [24, 6];
      p.l2 = [-20, -24];
      p.dx = 4 * (a - b);
      break;
    }
    case 'kick': {
      const ph = (T * 2) % 1;
      const k = Math.sin(Math.PI * Math.min(1, ph * 1.6));
      p.sp = -14 * k;
      p.l1 = [lerp(10, 100, k), lerp(-20, 95, k)];
      p.l2 = [-10, -4];
      p.a1 = [-40, -10];
      p.a2 = [60, 140];
      break;
    }
    case 'fight': {
      const ph = Math.floor(T * 2.6) % 3;
      return poseOf(ph === 2 ? 'kick' : 'punch', t, seed, local);
    }
    case 'push':
    case 'pull': {
      const pull = act === 'pull';
      const strain = 3 * S(T * 30);
      p.sp = pull ? -22 : 30;
      p.a1 = pull ? [70, 84 + strain] : [86 + strain, 90];
      p.a2 = pull ? [64, 80] : [80, 84 + strain];
      p.l1 = pull ? [38, 30] : [-30, -12];
      p.l2 = pull ? [-6, -20] : [22, 4];
      p.dx = strain;
      break;
    }
    case 'lift': {
      const ph = (T * 1.4) % 1;
      const up = S(Math.PI * ph);
      p.a1 = [lerp(40, 172, up), lerp(160, 178, up)];
      p.a2 = [lerp(-40, -172, up), lerp(-160, -178, up)];
      p.l1 = [lerp(55, 8, up), lerp(-40, 0, up)];
      p.l2 = [lerp(-55, -8, up), lerp(-95, 0, up)];
      break;
    }
    case 'knock': {
      const ph = (T * 4) % 1;
      p.a1 = [110, 150 - 40 * Math.max(0, S(Math.PI * 2 * ph))];
      p.sp = 6;
      break;
    }
    case 'type':
      p.a1 = [62, 98 + 8 * S(T * 19)];
      p.a2 = [54, 92 + 8 * S(T * 17 + 1)];
      p.hd = 10;
      p.sp = 6;
      break;
    case 'read':
    case 'phone':
      p.a1 = [40, 150];
      p.a2 = [30, 140];
      p.hd = 24;
      p.sp = 4;
      break;
    case 'think':
      p.a1 = [30, 172];
      p.a2 = [-40, 40];
      p.hd = -12 + 3 * S(T * 0.9);
      break;
    case 'panic': {
      const ph = T * 13;
      p.a1 = [150 + 25 * S(ph), 170 + 30 * S(ph * 1.3)];
      p.a2 = [-150 + 25 * S(ph + 2), -170 + 30 * S(ph * 1.1)];
      gait(p, T, 13, 18, 50, 0, 0);
      p.a1 = [150 + 25 * S(ph), 170 + 30 * S(ph * 1.3)];
      p.a2 = [-150 + 25 * S(ph + 2), -170 + 30 * S(ph * 1.1)];
      p.dx = 6 * S(T * 9);
      p.hd = 12 * S(T * 7);
      break;
    }
    case 'scream':
      p.sp = -14;
      p.hd = -20;
      p.a1 = [150, 205];
      p.a2 = [-150, -205];
      p.dx = 1.5 * S(T * 50);
      break;
    case 'shiver':
      p.a1 = [40, 150];
      p.a2 = [-30, 140];
      p.hd = 10;
      p.sp = 6;
      p.dx = 2 * S(T * 48);
      p.l1 = [4, 0];
      p.l2 = [-4, 0];
      break;
    case 'pray':
      p.l1 = [92, -2];
      p.l2 = [88, -4];
      p.a1 = [55, 165];
      p.a2 = [50, 160];
      p.hd = 8 + 2 * S(T);
      break;
    case 'meditate':
      p.l1 = [88, -88];
      p.l2 = [92, -92];
      p.a1 = [20, 70];
      p.a2 = [-20, -70];
      p.lift = 6 + 4 * S(T * 1.4);
      break;
    case 'pushup': {
      const ph = (T * 1.6) % 1;
      const down = S(Math.PI * ph);
      p.rot = 72 + 10 * down;
      p.a1 = [lerp(170, 120, down), lerp(178, 200, down)];
      p.a2 = p.a1;
      p.l1 = [0, 0];
      p.l2 = [-4, -2];
      p.hd = -55;
      break;
    }
    case 'sit':
      p.l1 = [88, 4];
      p.l2 = [80, -2];
      p.a1 = [25, 70];
      p.a2 = [18, 60];
      break;
    case 'sad':
    case 'cry':
      p.l1 = [120, -40];
      p.l2 = [116, -44];
      p.sp = 30;
      p.hd = 30 + 3 * S(T * 1.2);
      p.a1 = [100, 30];
      p.a2 = [96, 26];
      if (act === 'cry') p.sp += 3 * S(T * 9);
      break;
    case 'lie':
    case 'sleep':
      p.rot = 90;
      p.hd = -6;
      p.a1 = [12, 6];
      p.a2 = [-6, -2];
      p.sp = 1.5 * breath;
      break;
    case 'fall': {
      const k = easeOut(clamp01(local / 0.5));
      p.rot = 90 * k;
      p.a1 = [lerp(8, 160, k), lerp(4, 170, k)];
      p.a2 = [lerp(-8, -150, k), lerp(-4, -160, k)];
      break;
    }
    case 'cheer':
      p.a1 = [150, 170 + 8 * S(T * 10)];
      p.a2 = [-150, -170 - 8 * S(T * 10)];
      p.lift = 26 * Math.abs(S(T * 5));
      p.hd = -10;
      break;
    case 'point':
      p.a1 = [100, 106];
      p.a2 = [-14, -8];
      p.hd = -4;
      break;
    case 'wave':
      p.a1 = [145, 176 + 24 * S(T * 9)];
      break;
    case 'row': {
      const ph = T * 3.2;
      const u = S(ph);
      p.l1 = [88, 30];
      p.l2 = [82, 26];
      p.sp = -6 + 22 * u;
      p.a1 = [70 - 30 * u, 95 - 20 * u];
      p.a2 = [64 - 30 * u, 90 - 20 * u];
      break;
    }
    case 'hammer': {
      const ph = (T * 2.1) % 1;
      const swing = ph < 0.6 ? easeInOut(ph / 0.6) : 1 - easeOut((ph - 0.6) / 0.4);
      p.sp = 6 + 20 * swing;
      p.a1 = [lerp(170, 75, swing), lerp(200, 90, swing)];
      p.a2 = [lerp(160, 70, swing), lerp(190, 85, swing)];
      p.l1 = [20, 4];
      p.l2 = [-18, -14];
      break;
    }
    case 'guard': {
      const bob = S(T * 5);
      p.sp = 8;
      p.hd = 6;
      p.a1 = [62, 165];
      p.a2 = [48, 158];
      p.l1 = [26, 8];
      p.l2 = [-22, -26];
      p.lift = 3 * Math.abs(bob);
      p.dx = 3 * bob;
      break;
    }
    case 'hit': {
      const k = Math.abs(S(T * 6));
      p.sp = -20 * k;
      p.hd = -22 * k;
      p.dx = -10 * k;
      p.a1 = [-30, 20];
      p.a2 = [40, 90];
      p.l1 = [14, 4];
      p.l2 = [-18, -10];
      break;
    }
    case 'flex':
      p.sp = -6;
      p.hd = -10;
      p.a1 = [95 + 4 * S(T * 3), 190];
      p.a2 = [-95 - 4 * S(T * 3), -190];
      p.l1 = [14, 2];
      p.l2 = [-14, -2];
      break;
    case 'dodge': {
      const k = S(T * 3.5);
      p.sp = -26 * k;
      p.dx = -14 * k;
      p.a1 = [60, 120];
      p.a2 = [-60, -120];
      p.l1 = [20, -10];
      p.l2 = [-24, -14];
      break;
    }
  }
  return p;
}

const LOCO: MindAct[] = ['walk', 'run', 'sprint', 'crawl', 'swim', 'climb', 'pace', 'carry', 'search'];
const AIRBORNE: MindAct[] = ['climb', 'hang', 'float', 'swim'];
const SPEED: Partial<Record<MindAct, number>> = { run: 330, sprint: 470, crawl: 90, swim: 150, climb: 110, carry: 130 };

interface Joints {
  hip: P;
  neck: P;
  head: P;
  e1: P;
  h1: P;
  e2: P;
  h2: P;
  k1: P;
  f1: P;
  k2: P;
  f2: P;
}

function jointsOf(p: Pose, x: number, feetY: number, face: number, sc: number): Joints {
  const dn = (d: number): P => ({ x: Math.sin(rad(d)), y: Math.cos(rad(d)) });
  const add = (a: P, d: P, k: number): P => ({ x: a.x + d.x * k, y: a.y + d.y * k });
  const d1 = THIGH * Math.cos(rad(p.l1[0])) + SHIN * Math.cos(rad(p.l1[1]));
  const d2 = THIGH * Math.cos(rad(p.l2[0])) + SHIN * Math.cos(rad(p.l2[1]));
  const hip: P = { x: p.dx, y: -Math.max(d1, d2) - p.lift };
  const up: P = { x: Math.sin(rad(p.sp)), y: -Math.cos(rad(p.sp)) };
  const neck = add(hip, up, SPINE);
  const sh = add(hip, up, SPINE - 6);
  const hdv: P = { x: Math.sin(rad(p.sp + p.hd)), y: -Math.cos(rad(p.sp + p.hd)) };
  const head = add(neck, hdv, NECK + HEAD);
  const e1 = add(sh, dn(p.a1[0]), UPPER);
  const h1 = add(e1, dn(p.a1[1]), FORE);
  const e2 = add(sh, dn(p.a2[0]), UPPER);
  const h2 = add(e2, dn(p.a2[1]), FORE);
  const k1 = add(hip, dn(p.l1[0]), THIGH);
  const f1 = add(k1, dn(p.l1[1]), SHIN);
  const k2 = add(hip, dn(p.l2[0]), THIGH);
  const f2 = add(k2, dn(p.l2[1]), SHIN);
  const pts = { hip, neck, head, e1, h1, e2, h2, k1, f1, k2, f2 };
  const pivot: P = { x: (f1.x + f2.x) / 2, y: Math.max(f1.y, f2.y) };
  const c = Math.cos(rad(p.rot));
  const s = Math.sin(rad(p.rot));
  const out = {} as Joints;
  for (const [k, v] of Object.entries(pts) as Array<[keyof Joints, P]>) {
    let X = v.x;
    let Y = v.y;
    if (p.rot) {
      const dx = X - pivot.x;
      const dy = Y - pivot.y;
      X = pivot.x + dx * c - dy * s;
      Y = pivot.y + dx * s + dy * c;
    }
    out[k] = { x: x + X * face * sc, y: feetY + Y * sc };
  }
  return out;
}

function limbs(ctx: Ctx, j: Joints): void {
  ctx.beginPath();
  ctx.moveTo(j.f1.x, j.f1.y);
  ctx.lineTo(j.k1.x, j.k1.y);
  ctx.lineTo(j.hip.x, j.hip.y);
  ctx.lineTo(j.k2.x, j.k2.y);
  ctx.lineTo(j.f2.x, j.f2.y);
  ctx.moveTo(j.hip.x, j.hip.y);
  ctx.lineTo(j.neck.x, j.neck.y);
  ctx.moveTo(j.h1.x, j.h1.y);
  ctx.lineTo(j.e1.x, j.e1.y);
  ctx.lineTo(j.neck.x + (j.hip.x - j.neck.x) * 0.1, j.neck.y + (j.hip.y - j.neck.y) * 0.1);
  ctx.lineTo(j.e2.x, j.e2.y);
  ctx.lineTo(j.h2.x, j.h2.y);
  ctx.stroke();
}

/** The neon figure: a soft coloured glow, the coloured tube, then a light core. */
function figure(ctx: Ctx, j: Joints, col: string, sc: number, glow: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (glow > 0) {
    ctx.shadowColor = col;
    ctx.shadowBlur = 22 * glow * sc;
  }
  ctx.strokeStyle = col;
  ctx.lineWidth = 8.5 * sc;
  limbs(ctx, j);
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(j.head.x, j.head.y, HEAD * sc, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  if (glow > 0) {
    const core = mixHex(col, '#FFFFFF', 0.55);
    ctx.strokeStyle = core;
    ctx.lineWidth = 3.2 * sc;
    limbs(ctx, j);
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(j.head.x, j.head.y, HEAD * 0.55 * sc, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Things in a figure's hands. */
function heldProp(ctx: Ctx, kind: MindProp, j: Joints, face: number, sc: number, t: number, col: string): void {
  const h = j.h1;
  const o = j.h2;
  ctx.save();
  ctx.lineCap = 'round';
  const fill = (c: string): void => void (ctx.fillStyle = c);
  const stroke = (c: string, w: number): void => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w * sc;
  };
  const glowAt = (x: number, y: number, r: number, c: string, a: number): void => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * sc);
    g.addColorStop(0, rgba(c, a));
    g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r * sc, y - r * sc, 2 * r * sc, 2 * r * sc);
  };
  switch (kind) {
    case 'key':
      stroke('#FFD24A', 3.5);
      ctx.beginPath();
      ctx.arc(h.x, h.y - 6 * sc, 6 * sc, 0, Math.PI * 2);
      ctx.moveTo(h.x, h.y);
      ctx.lineTo(h.x + 14 * face * sc, h.y + 4 * sc);
      ctx.lineTo(h.x + 14 * face * sc, h.y + 9 * sc);
      ctx.stroke();
      glowAt(h.x, h.y, 22, '#FFD24A', 0.35);
      break;
    case 'rope':
      stroke('#C8A16A', 3);
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.ellipse(h.x, h.y + 8 * sc, (12 - k * 2) * sc, (7 - k) * sc, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case 'phone':
      fill('#0E1116');
      ctx.fillRect(h.x - 5 * sc, h.y - 10 * sc, 10 * sc, 17 * sc);
      fill('#8FD8FF');
      ctx.fillRect(h.x - 3.6 * sc, h.y - 8.6 * sc, 7.2 * sc, 13 * sc);
      glowAt(h.x, h.y, 40, '#8FD8FF', 0.35);
      break;
    case 'book':
      fill('#7A3B2E');
      ctx.fillRect(h.x - 4 * sc, h.y - 12 * sc, 20 * face * sc, 15 * sc);
      fill('#EFE6D2');
      ctx.fillRect(h.x - 2 * sc, h.y - 10 * sc, 16 * face * sc, 11 * sc);
      break;
    case 'dumbbell':
      stroke('#9AA3AE', 3.5);
      ctx.beginPath();
      ctx.moveTo(h.x - 12 * sc, h.y);
      ctx.lineTo(h.x + 12 * sc, h.y);
      ctx.stroke();
      fill('#4A515B');
      ctx.fillRect(h.x - 16 * sc, h.y - 8 * sc, 7 * sc, 16 * sc);
      ctx.fillRect(h.x + 9 * sc, h.y - 8 * sc, 7 * sc, 16 * sc);
      break;
    case 'pickaxe':
    case 'hammer':
    case 'crowbar':
    case 'sword': {
      const dx = h.x - j.e1.x;
      const dy = h.y - j.e1.y;
      const L = Math.hypot(dx, dy) || 1;
      const ux = dx / L;
      const uy = dy / L;
      const tip = { x: h.x + ux * (kind === 'sword' ? 52 : 34) * sc, y: h.y + uy * (kind === 'sword' ? 52 : 34) * sc };
      stroke(kind === 'sword' ? '#DDE6F0' : kind === 'crowbar' ? '#B03030' : '#8A6A48', kind === 'sword' ? 4 : 3.5);
      if (kind === 'sword') {
        ctx.shadowColor = '#DDE6F0';
        ctx.shadowBlur = 10 * sc;
      }
      ctx.beginPath();
      ctx.moveTo(h.x - ux * 6 * sc, h.y - uy * 6 * sc);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (kind === 'pickaxe' || kind === 'hammer') {
        stroke('#AEB6C0', 5);
        ctx.beginPath();
        const w = kind === 'pickaxe' ? 16 : 9;
        ctx.moveTo(tip.x - uy * w * sc, tip.y + ux * w * sc);
        ctx.lineTo(tip.x + uy * w * sc, tip.y - ux * w * sc);
        ctx.stroke();
      }
      break;
    }
    case 'torch':
    case 'lighter': {
      const big = kind === 'torch';
      stroke('#6B4A2E', big ? 4 : 2.5);
      ctx.beginPath();
      ctx.moveTo(h.x, h.y + 6 * sc);
      ctx.lineTo(h.x, h.y - (big ? 18 : 6) * sc);
      ctx.stroke();
      const fy = h.y - (big ? 24 : 10) * sc;
      const fl = (big ? 11 : 5) * (1 + 0.15 * S(t * 23));
      glowAt(h.x, fy, big ? 120 : 50, '#FF9A3C', 0.45);
      fill('#FFB347');
      ctx.beginPath();
      ctx.ellipse(h.x, fy, fl * 0.55 * sc, fl * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      fill('#FFF2C2');
      ctx.beginPath();
      ctx.ellipse(h.x, fy + 2 * sc, fl * 0.25 * sc, fl * 0.5 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'food':
      fill('#D9822B');
      ctx.beginPath();
      ctx.arc(h.x, h.y - 4 * sc, 8 * sc, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'bottle':
      fill('#5FA8D3');
      ctx.fillRect(h.x - 4 * sc, h.y - 16 * sc, 8 * sc, 18 * sc);
      ctx.fillRect(h.x - 2 * sc, h.y - 22 * sc, 4 * sc, 7 * sc);
      break;
    case 'map':
      fill('#E8D7A8');
      ctx.fillRect(h.x - 2 * sc, h.y - 14 * sc, 22 * face * sc, 16 * sc);
      stroke('#B0443A', 1.5);
      ctx.beginPath();
      ctx.moveTo(h.x + 2 * face * sc, h.y - 8 * sc);
      ctx.lineTo(h.x + 16 * face * sc, h.y - 4 * sc);
      ctx.stroke();
      break;
    case 'shield':
      fill('#5A6B7D');
      ctx.beginPath();
      ctx.ellipse(o.x + 6 * face * sc, o.y - 6 * sc, 10 * sc, 16 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      stroke(col, 2);
      ctx.stroke();
      break;
    case 'plank':
      fill('#8A6440');
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(-0.4 * face);
      ctx.fillRect(-40 * sc, -5 * sc, 80 * sc, 10 * sc);
      ctx.restore();
      break;
    case 'flag':
      stroke('#C9CED6', 2.5);
      ctx.beginPath();
      ctx.moveTo(h.x, h.y + 4 * sc);
      ctx.lineTo(h.x, h.y - 50 * sc);
      ctx.stroke();
      fill(col);
      ctx.beginPath();
      ctx.moveTo(h.x, h.y - 50 * sc);
      ctx.lineTo(h.x + (24 + 3 * S(t * 8)) * face * sc, h.y - 43 * sc);
      ctx.lineTo(h.x, h.y - 36 * sc);
      ctx.fill();
      break;
    case 'bag':
      fill('#6E5A44');
      ctx.fillRect(h.x - 9 * sc, h.y, 18 * sc, 20 * sc);
      break;
    case 'coin':
      fill('#FFC83D');
      ctx.beginPath();
      ctx.arc(h.x, h.y - 4 * sc, 6 * sc, 0, Math.PI * 2);
      ctx.fill();
      glowAt(h.x, h.y, 26, '#FFC83D', 0.3);
      break;
    case 'trophy':
      fill('#FFC83D');
      ctx.beginPath();
      ctx.moveTo(h.x - 10 * sc, h.y - 26 * sc);
      ctx.lineTo(h.x + 10 * sc, h.y - 26 * sc);
      ctx.lineTo(h.x + 5 * sc, h.y - 10 * sc);
      ctx.lineTo(h.x - 5 * sc, h.y - 10 * sc);
      ctx.fill();
      ctx.fillRect(h.x - 2 * sc, h.y - 10 * sc, 4 * sc, 8 * sc);
      ctx.fillRect(h.x - 7 * sc, h.y - 3 * sc, 14 * sc, 4 * sc);
      glowAt(h.x, h.y - 16 * sc, 40, '#FFC83D', 0.35);
      break;
  }
  ctx.restore();
}

// ── Places ─────────────────────────────────────────────────────────────────
interface WallLook {
  wall: string;
  wall2: string;
  floor: string;
  ceil: string;
  light: string;
  outdoor: boolean;
}
const WALLS: Record<MindWall, WallLook> = {
  brick: { wall: '#36303D', wall2: '#221D29', floor: '#1C1A1F', ceil: '#121016', light: '#BFD4FF', outdoor: false },
  concrete: { wall: '#2C3139', wall2: '#22262D', floor: '#1E2126', ceil: '#14171B', light: '#E8EEF8', outdoor: false },
  metal: { wall: '#3A414B', wall2: '#2A3038', floor: '#23272D', ceil: '#181B20', light: '#FFF4D6', outdoor: false },
  tile: { wall: '#34404A', wall2: '#2A343D', floor: '#222A31', ceil: '#161C21', light: '#E6FFF6', outdoor: false },
  wood: { wall: '#3A2A20', wall2: '#2C1F18', floor: '#2A1D15', ceil: '#1A120D', light: '#FFD9A0', outdoor: false },
  rock: { wall: '#2B2622', wall2: '#211D1A', floor: '#1E1B18', ceil: '#141210', light: '#FFB070', outdoor: false },
  wallpaper: { wall: '#2E2436', wall2: '#251D2C', floor: '#2A1F1A', ceil: '#17121B', light: '#FFE2B0', outdoor: false },
  glass: { wall: '#121A2C', wall2: '#0D1322', floor: '#1D2129', ceil: '#12151B', light: '#CFE0FF', outdoor: false },
  car: { wall: '#0E2A36', wall2: '#0A1F29', floor: '#1A1D22', ceil: '#14171B', light: '#9FD9FF', outdoor: false },
  sky: { wall: '#E9825F', wall2: '#5B3D7A', floor: '#2A2333', ceil: '#000000', light: '#FFD7A8', outdoor: true },
  night: { wall: '#0E1430', wall2: '#060915', floor: '#16171D', ceil: '#000000', light: '#B8C8FF', outdoor: true },
  sand: { wall: '#F29A4A', wall2: '#7A3A52', floor: '#C98A4F', ceil: '#000000', light: '#FFD7A0', outdoor: true },
  sea: { wall: '#F08A5D', wall2: '#3E3A6E', floor: '#123B5C', ceil: '#000000', light: '#FFD7A8', outdoor: true },
  ice: { wall: '#1B2A4A', wall2: '#0B1226', floor: '#BFD9EA', ceil: '#000000', light: '#DDEBFF', outdoor: true },
  dark: { wall: '#0A0B0E', wall2: '#060709', floor: '#131418', ceil: '#000000', light: '#FFFFFF', outdoor: false },
  track: { wall: '#E9825F', wall2: '#33285A', floor: '#9E3B2B', ceil: '#000000', light: '#FFD7A8', outdoor: true },
};

function glowAt(ctx: Ctx, x: number, y: number, r: number, c: string, a: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function drawWall(ctx: Ctx, w: MindWall, t: number, seed: number, X0 = -700, X1 = RW + 700, waves = 0): void {
  const L = WALLS[w];
  if (L.outdoor) {
    const g = ctx.createLinearGradient(0, -400, 0, FY);
    g.addColorStop(0, L.wall2);
    g.addColorStop(1, L.wall);
    ctx.fillStyle = g;
    ctx.fillRect(X0, -900, X1 - X0, FY + 900);
    if (w === 'night' || w === 'ice')
      for (let k = 0; k < 60; k++) {
        const x = hash(k + seed) * 2400 - 700;
        const y = hash(k * 3 + 1) * (FY + 600) - 600;
        ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.5 * hash(k * 7) * (0.6 + 0.4 * S(t * 2 + k))})`;
        ctx.fillRect(x, y, 2.2, 2.2);
      }
    if (w === 'sand') {
      ctx.fillStyle = '#B5733F';
      ctx.beginPath();
      ctx.moveTo(X0, FY);
      for (let x = X0; x <= X1; x += 40) ctx.lineTo(x, FY - 40 - 26 * S(x * 0.006 + seed) - 14 * S(x * 0.017));
      ctx.lineTo(X1, FY);
      ctx.fill();
    }
    if (w === 'sea' || w === 'sky') {
      ctx.fillStyle = w === 'sea' ? '#1C4C74' : '#3A2C46';
      ctx.fillRect(X0, FY - 70, X1 - X0, 70);
      ctx.fillStyle = 'rgba(255,210,160,0.35)';
      for (let k = 0; k < 14; k++) ctx.fillRect(hash(k + 4) * 1600 - 260 + S(t + k) * 10, FY - 64 + hash(k) * 56, 50 + hash(k * 2) * 60, 2);
    }
    if (w === 'track') {
      // The stands: a dark block of crowd under lights, flashes going off.
      ctx.fillStyle = '#1A1628';
      ctx.fillRect(X0, FY - 170, X1 - X0, 110);
      for (let x = X0; x < X1; x += 26) {
        const hx = x + hash(x * 0.13) * 10;
        ctx.fillStyle = 'rgba(8,8,14,0.95)';
        ctx.beginPath();
        ctx.arc(hx, FY - 150 + hash(x) * 40 + 3 * Math.abs(S(t * 5 + x)), 9, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let k = 0; k < 8; k++) if (hash(Math.floor(t * 4) * 7 + k) > 0.75) glowAt(ctx, X0 + hash(k + Math.floor(t * 4)) * (X1 - X0), FY - 140, 26, '#FFFFFF', 0.8);
      ctx.fillStyle = '#2C2440';
      ctx.fillRect(X0, FY - 60, X1 - X0, 60);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      for (let x = X0; x < X1; x += 400) ctx.fillRect(x, FY - 56, 180, 30);
    }
    // The ground.
    const gg = ctx.createLinearGradient(0, FY, 0, FY + 120);
    gg.addColorStop(0, L.floor);
    gg.addColorStop(1, mixHex(L.floor, '#000000', 0.6));
    ctx.fillStyle = gg;
    ctx.fillRect(X0, FY, X1 - X0, 900);
    if (w === 'track') {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(X0, FY, X1 - X0, 3);
      ctx.fillRect(X0, FY + 34, X1 - X0, 3);
      for (let x = X0 - (X0 % 300); x < X1; x += 300) ctx.fillRect(x, FY + 14, 60, 3);
    }
    if (w === 'sea') {
      // The surface heaves with the storm.
      ctx.fillStyle = L.floor;
      ctx.beginPath();
      ctx.moveTo(X0, FY + 60);
      for (let x = X0; x <= X1; x += 20) ctx.lineTo(x, FY - waves * 22 * (0.5 + 0.5 * S(x * 0.008 + t * 1.6 + seed)) + 3 * S(x * 0.03 + t * 2));
      ctx.lineTo(X1, FY + 60);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,210,255,0.35)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        for (let x = X0; x <= X1; x += 30) ctx.lineTo(x, FY + 10 + k * 14 + (3 + waves * 10) * S(x * 0.03 + t * 2 + k));
        ctx.stroke();
      }
      if (waves > 0.3)
        for (let k = 0; k < 30; k++) {
          const x = hash(k + seed) * (X1 - X0) + X0;
          ctx.fillStyle = `rgba(230,245,255,${0.5 * waves})`;
          ctx.fillRect(x + 20 * S(t + k), FY - waves * 20 * hash(k * 3) - 4, 14, 3);
        }
    }
    return;
  }
  // A room: the wall between the ceiling and the floor, the slab above, the floor below.
  const g = ctx.createLinearGradient(0, CY, 0, FY);
  g.addColorStop(0, L.wall2);
  g.addColorStop(0.5, L.wall);
  g.addColorStop(1, L.wall2);
  ctx.fillStyle = g;
  ctx.fillRect(X0, CY, X1 - X0, FY - CY);
  ctx.save();
  ctx.beginPath();
  ctx.rect(X0, CY, X1 - X0, FY - CY);
  ctx.clip();
  const line = (c: string, wd: number): void => {
    ctx.strokeStyle = c;
    ctx.lineWidth = wd;
  };
  if (w === 'brick') {
    line('rgba(0,0,0,0.35)', 2);
    for (let r = 0, y = CY; y < FY; r++, y += 26) {
      ctx.beginPath();
      ctx.moveTo(X0, y);
      ctx.lineTo(X1, y);
      for (let x = X0 + (r % 2) * 30; x < X1; x += 60) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 26);
      }
      ctx.stroke();
      for (let x = X0 + (r % 2) * 30; x < X1; x += 60) {
        const h = hash(x * 0.31 + r * 7.7 + seed);
        if (h > 0.72) {
          ctx.fillStyle = `rgba(255,255,255,${(h - 0.72) * 0.12})`;
          ctx.fillRect(x + 2, y + 2, 56, 22);
        }
      }
    }
  } else if (w === 'concrete' || w === 'tile') {
    const step = w === 'tile' ? 36 : 120;
    line(w === 'tile' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.3)', 2);
    ctx.beginPath();
    for (let x = X0; x < X1; x += step) {
      ctx.moveTo(x, CY);
      ctx.lineTo(x, FY);
    }
    for (let y = CY; y < FY; y += w === 'tile' ? 36 : 96) {
      ctx.moveTo(X0, y);
      ctx.lineTo(X1, y);
    }
    ctx.stroke();
    if (w === 'concrete')
      for (let k = 0; k < 8; k++) {
        const x = hash(k + seed) * 1200 - 60;
        const gr = ctx.createLinearGradient(0, CY, 0, FY);
        gr.addColorStop(0, 'rgba(0,0,0,0.25)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(x, CY, 6 + hash(k * 5) * 14, 90 + hash(k) * 120);
      }
  } else if (w === 'metal') {
    for (let x = X0; x < X1; x += 90) {
      const gr = ctx.createLinearGradient(x, 0, x + 90, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0.05)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      gr.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = gr;
      ctx.fillRect(x + 3, CY + 10, 84, FY - CY - 20);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      for (const y of [CY + 18, FY - 18]) ctx.fillRect(x + 8, y, 3, 3);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(X0, FY - 60, X1 - X0, 4);
  } else if (w === 'wood') {
    line('rgba(0,0,0,0.3)', 2);
    ctx.beginPath();
    for (let x = X0; x < X1; x += 44) {
      ctx.moveTo(x, CY);
      ctx.lineTo(x, FY);
    }
    ctx.stroke();
  } else if (w === 'rock') {
    for (let k = 0; k < 40; k++) {
      const x = hash(k + seed * 3) * 2000 - 460;
      const y = CY + hash(k * 9 + 2) * (FY - CY);
      ctx.fillStyle = `rgba(${hash(k) > 0.5 ? '255,220,190' : '0,0,0'},${0.05 + hash(k * 4) * 0.08})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 40 + hash(k * 2) * 70, 20 + hash(k * 3) * 30, hash(k) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (w === 'wallpaper') {
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let x = X0; x < X1; x += 48) ctx.fillRect(x, CY, 22, FY - CY);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(X0, FY - 80, X1 - X0, 80);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(X0, FY - 82, X1 - X0, 3);
  } else if (w === 'glass') {
    // Big windows on a city at night.
    for (let k = 0; k < 26; k++) {
      const x = -400 + k * 80 + hash(k) * 30;
      const h = 60 + hash(k * 3) * 160;
      ctx.fillStyle = '#0A0F1C';
      ctx.fillRect(x, FY - 40 - h, 64, h + 40);
      for (let r = 0; r < h / 18; r++)
        for (let c = 0; c < 3; c++)
          if (hash(k * 31 + r * 7 + c) > 0.55) {
            ctx.fillStyle = `rgba(255,214,140,${0.25 + hash(k + r + c) * 0.4})`;
            ctx.fillRect(x + 8 + c * 18, FY - 30 - h + r * 18, 9, 8);
          }
    }
    ctx.fillStyle = 'rgba(20,26,36,0.9)';
    for (let x = X0; x < X1; x += 220) ctx.fillRect(x, CY, 12, FY - CY);
    ctx.fillRect(X0, FY - 50, X1 - X0, 50);
  } else if (w === 'car') {
    // Murky water outside the car; the roof and door panels.
    for (let k = 0; k < 18; k++) {
      const x = hash(k + 2) * 1400 - 160;
      const y = FY - ((t * 40 + hash(k) * 400) % 300);
      ctx.fillStyle = 'rgba(180,230,255,0.18)';
      ctx.beginPath();
      ctx.arc(x, y, 3 + hash(k * 3) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#15181D';
    ctx.beginPath();
    ctx.moveTo(X0, CY);
    ctx.lineTo(X1, CY);
    ctx.lineTo(X1, CY + 40);
    ctx.quadraticCurveTo(540, CY + 10, X0, CY + 40);
    ctx.fill();
    ctx.fillRect(X0, FY - 110, X1 - X0, 110);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(X0, FY - 112, X1 - X0, 3);
  } else if (w === 'dark') {
    const sp = ctx.createRadialGradient(540, CY - 60, 10, 540, FY, 420);
    sp.addColorStop(0, 'rgba(255,255,255,0.22)');
    sp.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sp;
    ctx.fillRect(X0, CY, X1 - X0, FY - CY);
  }
  ctx.restore();
  // Slab above and floor below.
  ctx.fillStyle = L.ceil;
  ctx.fillRect(X0, -900, X1 - X0, CY + 900);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(X0, CY - 4, X1 - X0, 4);
  const fg = ctx.createLinearGradient(0, FY, 0, FY + 60);
  fg.addColorStop(0, mixHex(L.floor, '#FFFFFF', 0.06));
  fg.addColorStop(1, mixHex(L.floor, '#000000', 0.5));
  ctx.fillStyle = fg;
  ctx.fillRect(X0, FY, X1 - X0, 900);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(X0, FY, X1 - X0, 2);
  // The room light from above.
  const lg = ctx.createRadialGradient(540, CY, 20, 540, CY + 140, 560);
  lg.addColorStop(0, rgba(L.light, 0.26));
  lg.addColorStop(1, rgba(L.light, 0));
  ctx.fillStyle = lg;
  ctx.fillRect(X0, CY, X1 - X0, FY - CY);
}

/** One piece of a place, standing at world x. open = its way out is opening (0-1). */
/** How a boat moves on the swell (and sinks when its lane is out). */
const boatBob = (t: number, k: number, waves: number, sink: number): { dy: number; tilt: number } => ({
  dy: (3 + waves * 12) * S(t * 1.7 + k) + sink * 70,
  tilt: (0.02 + waves * 0.12) * S(t * 1.3 + k * 2) + sink * 0.35,
});

function drawPiece(ctx: Ctx, kind: MindPiece, X: number, wall: MindWall, t: number, open: number, k: number, broke: boolean, floor: number | null, work = 0, waves = 0, sink = 0): void {
  const L = WALLS[wall];
  const dark = mixHex(L.wall, '#000000', 0.45);
  const edge = 'rgba(255,255,255,0.12)';
  const box = (x: number, y: number, w: number, h: number, c: string): void => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = edge;
    ctx.fillRect(x, y, w, 2);
  };
  const lightOut = (x: number, y: number, w: number, h: number): void => {
    if (open <= 0) return;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, `rgba(255,248,220,${0.95 * open})`);
    g.addColorStop(1, `rgba(255,220,150,${0.75 * open})`);
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    glowAt(ctx, x + w / 2, y + h / 2, Math.max(w, h) * 1.6, '#FFE7B0', 0.45 * open);
  };
  switch (kind) {
    case 'bars': {
      box(X - 60, CY, 120, FY - CY, 'rgba(0,0,0,0.55)');
      lightOut(X - 56, CY + 4, 112, FY - CY - 4);
      ctx.strokeStyle = '#8B95A3';
      ctx.lineWidth = 6;
      ctx.lineCap = 'butt';
      const lift = broke ? 0 : open * (FY - CY - 10);
      for (let b = 0; b < 6; b++) {
        const x = X - 50 + b * 20;
        ctx.beginPath();
        if (broke && open > 0) {
          const bend = (b % 2 ? 1 : -1) * 40 * open;
          ctx.moveTo(x, CY);
          ctx.quadraticCurveTo(x + bend, (CY + FY) / 2, x, FY);
        } else {
          ctx.moveTo(x, CY - lift);
          ctx.lineTo(x, FY - lift);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#6C7480';
      ctx.fillRect(X - 56, CY + 60 - lift, 112, 6);
      ctx.fillRect(X - 56, FY - 60 - lift, 112, 6);
      break;
    }
    case 'door':
    case 'exit': {
      const w = 86;
      const h = 168;
      box(X - w / 2 - 6, FY - h - 6, w + 12, h + 6, dark);
      ctx.fillStyle = '#07080A';
      ctx.fillRect(X - w / 2, FY - h, w, h);
      lightOut(X - w / 2, FY - h, w, h);
      const sw = 1 - 0.85 * open;
      ctx.fillStyle = kind === 'exit' ? '#3B4652' : mixHex(L.wall, '#6B5240', 0.5);
      ctx.fillRect(X - w / 2, FY - h, w * sw, h);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(X - w / 2 + 8 * sw, FY - h + 10, w * sw - 16 * sw, 3);
      ctx.fillStyle = '#C9B37A';
      ctx.fillRect(X - w / 2 + w * sw - 14 * sw, FY - h / 2, 6 * sw + 1, 6);
      if (kind === 'exit') {
        ctx.fillStyle = '#1FCB5E';
        ctx.fillRect(X - 30, FY - h - 30, 60, 18);
        ctx.fillStyle = '#E9FFF0';
        ctx.font = `800 13px ${FONT.meme}`;
        ctx.textAlign = 'center';
        ctx.fillText('EXIT', X, FY - h - 16);
        glowAt(ctx, X, FY - h - 21, 60, '#1FCB5E', 0.4);
      }
      break;
    }
    case 'hatch': {
      ctx.fillStyle = '#0B0C0F';
      ctx.fillRect(X - 44, CY - 6, 88, 10);
      lightOut(X - 44, CY - 30, 88, 34);
      ctx.save();
      ctx.translate(X - 44, CY - 2);
      ctx.rotate(-open * 1.6);
      ctx.fillStyle = '#56606C';
      ctx.fillRect(0, -4, 88, 8);
      ctx.restore();
      if (open > 0) {
        const g = ctx.createLinearGradient(0, CY, 0, FY);
        g.addColorStop(0, `rgba(255,240,200,${0.4 * open})`);
        g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(X - 44, CY);
        ctx.lineTo(X + 44, CY);
        ctx.lineTo(X + 110, FY);
        ctx.lineTo(X - 110, FY);
        ctx.fill();
      }
      break;
    }
    case 'window': {
      const y = CY + 40;
      box(X - 50, y - 4, 100, 78, dark);
      const sky = wall === 'car' ? '#0D3B52' : '#16223F';
      ctx.fillStyle = sky;
      ctx.fillRect(X - 44, y, 88, 70);
      if (wall !== 'car') {
        ctx.fillStyle = '#E8EEFF';
        ctx.beginPath();
        ctx.arc(X + 18, y + 20, 9, 0, Math.PI * 2);
        ctx.fill();
        glowAt(ctx, X, y + 35, 140, L.light, 0.16);
      }
      lightOut(X - 44, y, 88, 70);
      if (!open) {
        ctx.fillStyle = '#4F5763';
        for (let b = 0; b < 4; b++) ctx.fillRect(X - 34 + b * 22, y, 4, 70);
      }
      // A shaft of light down to the floor.
      const g = ctx.createLinearGradient(0, y, 0, FY);
      g.addColorStop(0, rgba(L.light, 0.12));
      g.addColorStop(1, rgba(L.light, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(X - 44, y + 70);
      ctx.lineTo(X + 44, y + 70);
      ctx.lineTo(X + 110, FY);
      ctx.lineTo(X - 20, FY);
      ctx.fill();
      break;
    }
    case 'vent': {
      const y = CY + 26;
      box(X - 34, y, 68, 40, dark);
      lightOut(X - 30, y + 4, 60, 32);
      if (open < 1) {
        ctx.fillStyle = '#5C6570';
        for (let b = 0; b < 5; b++) ctx.fillRect(X - 30, y + 6 + b * 7 + open * 60, 60, 3);
      }
      break;
    }
    case 'ladder':
    case 'stairs': {
      if (kind === 'ladder') {
        ctx.strokeStyle = '#7C858F';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(X - 20, FY);
        ctx.lineTo(X - 20, CY - 40);
        ctx.moveTo(X + 20, FY);
        ctx.lineTo(X + 20, CY - 40);
        for (let y = FY - 20; y > CY - 40; y -= 26) {
          ctx.moveTo(X - 20, y);
          ctx.lineTo(X + 20, y);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = dark;
        for (let s = 0; s < 9; s++) ctx.fillRect(X - 70 + s * 16, FY - (s + 1) * 30, 140 - s * 16, 30);
      }
      if (open > 0) glowAt(ctx, X, CY - 10, 160, '#FFE7B0', 0.5 * open);
      break;
    }
    case 'pipe': {
      ctx.fillStyle = '#4A525C';
      ctx.fillRect(X - 9, CY, 18, FY - CY - 30);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(X - 5, CY, 3, FY - CY - 30);
      ctx.fillStyle = '#3A4048';
      ctx.fillRect(X - 13, FY - 40, 26, 12);
      // A drip.
      const d = (t * 1.3 + k) % 1;
      ctx.fillStyle = 'rgba(150,200,255,0.8)';
      ctx.beginPath();
      ctx.arc(X, FY - 28 + d * 28, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'chain':
    case 'rope': {
      ctx.strokeStyle = kind === 'chain' ? '#6F7883' : '#A8865A';
      ctx.lineWidth = kind === 'chain' ? 4 : 5;
      ctx.setLineDash(kind === 'chain' ? [8, 4] : []);
      const sw = 6 * S(t * 1.5 + k);
      ctx.beginPath();
      ctx.moveTo(X, CY);
      ctx.quadraticCurveTo(X + sw, (CY + FY) / 2, X + sw * 1.6, FY - 70);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }
    case 'bed':
      box(X - 80, FY - 44, 160, 30, '#3B4250');
      box(X - 80, FY - 56, 48, 14, '#C9CFD8');
      ctx.fillStyle = '#2A2F38';
      ctx.fillRect(X - 80, FY - 14, 8, 14);
      ctx.fillRect(X + 72, FY - 14, 8, 14);
      break;
    case 'toilet':
      box(X - 20, FY - 40, 40, 40, '#B8C0CA');
      box(X - 24, FY - 70, 30, 34, '#A7AFB9');
      break;
    case 'sink':
      box(X - 30, FY - 96, 60, 18, '#B8C0CA');
      ctx.fillStyle = '#7C858F';
      ctx.fillRect(X - 4, FY - 78, 8, 78);
      break;
    case 'desk':
      box(X - 75, FY - 70, 150, 12, '#4B3B30');
      ctx.fillStyle = '#3A2D25';
      ctx.fillRect(X - 70, FY - 58, 10, 58);
      ctx.fillRect(X + 60, FY - 58, 10, 58);
      box(X - 30, FY - 108, 50, 34, '#1B1F26');
      ctx.fillStyle = '#4FA3FF';
      ctx.globalAlpha = 0.6 + 0.2 * S(t * 3 + k);
      ctx.fillRect(X - 26, FY - 104, 42, 26);
      ctx.globalAlpha = 1;
      glowAt(ctx, X - 5, FY - 90, 70, '#4FA3FF', 0.18);
      break;
    case 'chair':
    case 'seat':
      box(X - 24, FY - 46, 48, 10, kind === 'seat' ? '#2C3038' : '#4B3B30');
      box(X + (kind === 'seat' ? -28 : 16), FY - (kind === 'seat' ? 110 : 96), kind === 'seat' ? 22 : 8, kind === 'seat' ? 70 : 52, kind === 'seat' ? '#2C3038' : '#4B3B30');
      ctx.fillStyle = '#20242B';
      ctx.fillRect(X - 20, FY - 36, 6, 36);
      ctx.fillRect(X + 14, FY - 36, 6, 36);
      break;
    case 'wheel':
      ctx.strokeStyle = '#1A1D22';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(X, FY - 130, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#1A1D22';
      ctx.fillRect(X - 4, FY - 106, 8, 40);
      break;
    case 'shelf':
      for (let s = 0; s < 3; s++) {
        box(X - 55, FY - 60 - s * 60, 110, 8, '#4B3B30');
        for (let b = 0; b < 6; b++) {
          ctx.fillStyle = ['#7A3B2E', '#2E5A7A', '#7A6A2E', '#3E7A4E'][(b + s + k) % 4];
          ctx.fillRect(X - 50 + b * 17, FY - 60 - s * 60 - 34 + (b % 2) * 4, 13, 34 - (b % 2) * 4);
        }
      }
      break;
    case 'clock': {
      const y = CY + 56;
      ctx.fillStyle = '#E9E4D8';
      ctx.beginPath();
      ctx.arc(X, y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(X, y);
      ctx.lineTo(X + 14 * Math.sin(t * 2), y - 14 * Math.cos(t * 2));
      ctx.moveTo(X, y);
      ctx.lineTo(X + 9 * Math.sin(t * 0.2), y - 9 * Math.cos(t * 0.2));
      ctx.stroke();
      break;
    }
    case 'keypad': {
      box(X - 16, FY - 130, 32, 44, '#1B1F26');
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          ctx.fillStyle = '#56606C';
          ctx.fillRect(X - 11 + c * 8, FY - 120 + r * 9, 6, 6);
        }
      ctx.fillStyle = open > 0 ? '#2EE66B' : S(t * 4) > 0 ? '#FF3B3B' : '#7A1D1D';
      ctx.fillRect(X - 11, FY - 127, 22, 4);
      break;
    }
    case 'panel': {
      box(X - 18, FY - 170, 36, 90, '#2A3038');
      for (let r = 0; r < 5; r++) {
        ctx.fillStyle = r === Math.floor(t * 2 + k) % 5 ? '#FFB84A' : '#56606C';
        ctx.beginPath();
        ctx.arc(X, FY - 160 + r * 17, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'lamp': {
      const fl = S(t * 17 + k) > 0.93 ? 0.4 : 1;
      ctx.fillStyle = '#2A2F38';
      ctx.fillRect(X - 30, CY, 60, 8);
      ctx.fillStyle = rgba(L.light, 0.9 * fl);
      ctx.fillRect(X - 26, CY + 8, 52, 4);
      const g = ctx.createLinearGradient(0, CY, 0, FY);
      g.addColorStop(0, rgba(L.light, 0.22 * fl));
      g.addColorStop(1, rgba(L.light, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(X - 26, CY + 10);
      ctx.lineTo(X + 26, CY + 10);
      ctx.lineTo(X + 160, FY);
      ctx.lineTo(X - 160, FY);
      ctx.fill();
      break;
    }
    case 'crate':
      box(X - 34, FY - 64, 68, 64, '#5A4330');
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(X - 34, FY - 64);
      ctx.lineTo(X + 34, FY);
      ctx.moveTo(X + 34, FY - 64);
      ctx.lineTo(X - 34, FY);
      ctx.stroke();
      break;
    case 'barrel':
      box(X - 26, FY - 70, 52, 70, '#4A3A2C');
      ctx.fillStyle = '#2F2A26';
      ctx.fillRect(X - 26, FY - 56, 52, 5);
      ctx.fillRect(X - 26, FY - 20, 52, 5);
      break;
    case 'tree':
      ctx.fillStyle = '#2B2019';
      ctx.fillRect(X - 7, FY - 120, 14, 120);
      ctx.fillStyle = wall === 'ice' ? '#DDEBFF' : '#1E3A2A';
      for (let s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.moveTo(X - 50 + s * 10, FY - 70 - s * 40);
        ctx.lineTo(X + 50 - s * 10, FY - 70 - s * 40);
        ctx.lineTo(X, FY - 140 - s * 40);
        ctx.fill();
      }
      break;
    case 'cactus':
      ctx.fillStyle = '#2F5A3A';
      ctx.fillRect(X - 10, FY - 120, 20, 120);
      ctx.fillRect(X - 34, FY - 80, 14, 40);
      ctx.fillRect(X - 34, FY - 52, 30, 12);
      ctx.fillRect(X + 20, FY - 100, 14, 44);
      ctx.fillRect(X + 4, FY - 68, 30, 12);
      break;
    case 'rock':
      ctx.fillStyle = mixHex(L.floor, '#000000', 0.35);
      ctx.beginPath();
      ctx.ellipse(X, FY, 60, 34, 0, Math.PI, 0);
      ctx.fill();
      break;
    case 'raft':
      box(X - 110, FY - 14 + 4 * S(t * 1.5), 220, 16, '#6B4F35');
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (let b = 0; b < 8; b++) ctx.fillRect(X - 108 + b * 28, FY - 14 + 4 * S(t * 1.5), 2, 16);
      break;
    case 'bench':
      box(X - 70, FY - 40, 140, 12, '#2C3038');
      ctx.fillStyle = '#1C1F24';
      ctx.fillRect(X - 60, FY - 28, 8, 28);
      ctx.fillRect(X + 52, FY - 28, 8, 28);
      break;
    case 'rack':
      ctx.fillStyle = '#2C3038';
      ctx.fillRect(X - 50, FY - 160, 8, 160);
      ctx.fillRect(X + 42, FY - 160, 8, 160);
      ctx.strokeStyle = '#9AA3AE';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(X - 80, FY - 120);
      ctx.lineTo(X + 80, FY - 120);
      ctx.stroke();
      ctx.fillStyle = '#4A515B';
      ctx.fillRect(X - 86, FY - 140, 14, 40);
      ctx.fillRect(X + 72, FY - 140, 14, 40);
      break;
    case 'mirror':
      box(X - 60, CY + 30, 120, 170, '#1A1F28');
      ctx.fillStyle = 'rgba(180,210,255,0.08)';
      ctx.fillRect(X - 54, CY + 36, 108, 158);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(X - 40, CY + 36);
      ctx.lineTo(X - 20, CY + 36);
      ctx.lineTo(X - 54, CY + 110);
      ctx.lineTo(X - 54, CY + 70);
      ctx.fill();
      break;
    case 'poster':
    case 'painting':
      box(X - 34, CY + 40, 68, 86, kind === 'painting' ? '#6B5230' : '#1A1F28');
      ctx.fillStyle = kind === 'painting' ? '#2E4A5A' : '#C23B3B';
      ctx.fillRect(X - 28, CY + 46, 56, 74);
      if (kind === 'painting') {
        ctx.fillStyle = '#E9C46A';
        ctx.beginPath();
        ctx.arc(X + 10, CY + 66, 8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#F5F5F5';
        ctx.font = `900 14px ${FONT.meme}`;
        ctx.textAlign = 'center';
        ctx.fillText('NO', X, CY + 80);
        ctx.fillText('EXCUSES', X, CY + 98);
      }
      break;
    case 'board':
      box(X - 150, CY + 30, 300, 120, '#1F3A2C');
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(X - 120, CY + 70);
      ctx.lineTo(X + 40, CY + 70);
      ctx.moveTo(X - 120, CY + 100);
      ctx.lineTo(X + 90, CY + 100);
      ctx.stroke();
      break;
    case 'locker':
      for (let s = 0; s < 3; s++) {
        box(X - 60 + s * 40, FY - 190, 38, 190, '#3E4C5A');
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        for (let v = 0; v < 4; v++) ctx.fillRect(X - 52 + s * 40, FY - 178 + v * 6, 22, 2);
      }
      break;
    case 'torch': {
      const y = CY + 90;
      ctx.fillStyle = '#3A2D25';
      ctx.fillRect(X - 4, y, 8, 34);
      const fl = 1 + 0.18 * S(t * 21 + k * 3);
      glowAt(ctx, X, y - 8, 200, '#FF8A3C', 0.35);
      ctx.fillStyle = '#FFB347';
      ctx.beginPath();
      ctx.ellipse(X, y - 10, 8 * fl, 16 * fl, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF0C0';
      ctx.beginPath();
      ctx.ellipse(X, y - 6, 3.5, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'boss': {
      const bob = 5 * S(t * 2);
      const y = FY - 10 + bob;
      ctx.fillStyle = '#3A1F4A';
      ctx.beginPath();
      ctx.ellipse(X, y - 110, 80, 100, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5A2F72';
      ctx.fillRect(X - 110, y - 150, 40, 90);
      ctx.fillRect(X + 70, y - 150, 40, 90);
      ctx.fillStyle = '#E8D9B0';
      ctx.beginPath();
      ctx.moveTo(X - 50, y - 190);
      ctx.lineTo(X - 70, y - 250);
      ctx.lineTo(X - 30, y - 200);
      ctx.moveTo(X + 50, y - 190);
      ctx.lineTo(X + 70, y - 250);
      ctx.lineTo(X + 30, y - 200);
      ctx.fill();
      ctx.fillStyle = '#FF2E3A';
      ctx.shadowColor = '#FF2E3A';
      ctx.shadowBlur = 16;
      ctx.fillRect(X - 36, y - 150, 18, 8);
      ctx.fillRect(X + 18, y - 150, 18, 8);
      ctx.shadowBlur = 0;
      break;
    }
    case 'ropes': {
      ctx.strokeStyle = '#C23B3B';
      ctx.lineWidth = 4;
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        ctx.moveTo(-200, FY - 40 - r * 40);
        ctx.lineTo(RW + 200, FY - 40 - r * 40);
        ctx.stroke();
      }
      ctx.fillStyle = '#2A2F38';
      ctx.fillRect(40, FY - 150, 14, 150);
      ctx.fillRect(RW - 54, FY - 150, 14, 150);
      break;
    }
    case 'crowd': {
      for (let c = 0; c < 40; c++) {
        const x = -300 + c * 44 + hash(c) * 20;
        const y = CY + 150 + hash(c * 3) * 30 + 6 * Math.abs(S(t * 4 + c));
        ctx.fillStyle = 'rgba(10,11,14,0.95)';
        ctx.beginPath();
        ctx.arc(x, y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x - 16, y + 12, 32, 60);
      }
      for (let f = 0; f < 6; f++) if (hash(Math.floor(t * 3) + f * 11) > 0.8) glowAt(ctx, hash(f * 5 + Math.floor(t * 3)) * 1080, CY + 140, 30, '#FFFFFF', 0.8);
      break;
    }
    case 'tv':
      box(X - 50, FY - 150, 100, 64, '#0E1116');
      ctx.fillStyle = `rgba(120,180,255,${0.55 + 0.25 * S(t * 7)})`;
      ctx.fillRect(X - 44, FY - 144, 88, 52);
      glowAt(ctx, X, FY - 118, 120, '#78B4FF', 0.2);
      break;
    case 'plant':
      ctx.fillStyle = '#4A3A2C';
      ctx.fillRect(X - 16, FY - 34, 32, 34);
      ctx.fillStyle = '#2F5A3A';
      for (let l = 0; l < 5; l++) {
        ctx.beginPath();
        ctx.ellipse(X - 20 + l * 10, FY - 56 - (l % 2) * 14, 7, 22, (l - 2) * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'skyline':
      for (let b = 0; b < 30; b++) {
        const x = -500 + b * 72;
        const h = 60 + hash(b * 7) * 170;
        ctx.fillStyle = '#080B16';
        ctx.fillRect(x, FY - h, 66, h);
        for (let r = 0; r < h / 20; r++)
          if (hash(b * 13 + r) > 0.6) {
            ctx.fillStyle = 'rgba(255,210,140,0.45)';
            ctx.fillRect(x + 10 + (r % 3) * 16, FY - h + 8 + r * 20, 8, 8);
          }
      }
      break;
    case 'sun':
    case 'moon': {
      const y = CY + 50;
      glowAt(ctx, X, y, 160, kind === 'sun' ? '#FFD08A' : '#DDE6FF', 0.4);
      ctx.fillStyle = kind === 'sun' ? '#FFE2A8' : '#EEF2FF';
      ctx.beginPath();
      ctx.arc(X, y, kind === 'sun' ? 34 : 24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'hurdle':
      ctx.fillStyle = '#E9E4D8';
      ctx.fillRect(X - 4, FY - 62, 6, 62);
      ctx.fillRect(X + 34, FY - 62, 6, 62);
      ctx.fillStyle = '#F04A3A';
      ctx.fillRect(X - 6, FY - 66, 48, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(X + 6, FY - 66, 10, 12);
      ctx.fillRect(X + 26, FY - 66, 10, 12);
      break;
    case 'finish': {
      for (let r = 0; r < 12; r++)
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = (r + c) % 2 ? '#FFFFFF' : '#111111';
          ctx.fillRect(X + c * 10, FY - r * 10 + 30, 10, 10);
        }
      ctx.fillStyle = '#D9D9D9';
      ctx.fillRect(X - 40, FY - 230, 8, 230);
      ctx.fillRect(X + 52, FY - 230, 8, 230);
      ctx.fillStyle = '#111111';
      ctx.fillRect(X - 40, FY - 236, 100, 34);
      ctx.fillStyle = '#FFD23D';
      ctx.font = `900 22px ${FONT.meme}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('FINISH', X + 10, FY - 218);
      glowAt(ctx, X + 10, FY - 120, 200, '#FFD23D', 0.12);
      break;
    }
    case 'stone': {
      // Rough at work=0, a perfect glowing sphere at work=1; break= splits it in two.
      const r = 72;
      const cy = FY - r - 4;
      const polish = clamp01((work - 0.55) / 0.45);
      const halves = broke ? [-1, 1] : [0];
      for (const side of halves) {
        ctx.save();
        if (side) {
          ctx.beginPath();
          ctx.rect(side < 0 ? X - 200 : X, cy - 200, 200, 400);
          ctx.clip();
          ctx.translate(X, FY);
          ctx.rotate(side * 0.22);
          ctx.translate(-X + side * 16, -FY);
        }
        ctx.beginPath();
        for (let q = 0; q <= 24; q++) {
          const a = (q / 24) * Math.PI * 2;
          const rough = (1 - work) * (0.28 * (hash(q * 7.3 + k) - 0.5) + 0.18 * S(a * 3 + k));
          const rr = r * (1 + rough) * (1 - 0.2 * (1 - work) * Math.max(0, Math.cos(a - 1)));
          ctx.lineTo(X + Math.cos(a) * rr, cy + Math.sin(a) * rr * (0.82 + 0.18 * work));
        }
        const g = ctx.createRadialGradient(X - 18, cy - 22, 6, X, cy, r * 1.3);
        g.addColorStop(0, mixHex('#9A938A', '#F0F3F8', polish));
        g.addColorStop(1, mixHex('#4A4540', '#5C6470', polish));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (side) {
          ctx.fillStyle = '#2A2622';
          ctx.fillRect(side < 0 ? X - 4 : X, cy - r - 10, 4, r * 2 + 20);
        }
        ctx.restore();
      }
      if (work > 0.9 && !broke) glowAt(ctx, X, cy, 150, '#FFFFFF', 0.18 * (work - 0.9) * 10);
      break;
    }
    case 'tower': {
      const blocks = work * 9;
      for (let q = 0; q < Math.ceil(blocks); q++) {
        const part = Math.min(1, blocks - q);
        const drop = (1 - easeOut(part)) * 60;
        const y = FY - (q + 1) * 28 - drop;
        ctx.globalAlpha = Math.min(1, part * 2);
        ctx.fillStyle = q % 2 ? '#8A6440' : '#A27850';
        ctx.fillRect(X - 44 + (q % 2) * 8, y, 80, 26);
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.fillRect(X - 44 + (q % 2) * 8, y, 80, 3);
        ctx.globalAlpha = 1;
      }
      if (work >= 0.999) {
        ctx.fillStyle = '#FFD23D';
        ctx.beginPath();
        ctx.moveTo(X - 4, FY - 9 * 28 - 4);
        ctx.lineTo(X - 4, FY - 9 * 28 - 50);
        ctx.lineTo(X + 30, FY - 9 * 28 - 38);
        ctx.lineTo(X - 4, FY - 9 * 28 - 28);
        ctx.fill();
      }
      break;
    }
    case 'tub':
      // The back rim and the icy water; the front wall is drawn over whoever sits in it.
      ctx.fillStyle = '#2B3442';
      ctx.fillRect(X - 140, FY - 108, 280, 12);
      break;
    case 'bar':
      ctx.fillStyle = '#3A4048';
      ctx.fillRect(X - 120, CY + 10, 10, FY - CY - 10);
      ctx.fillRect(X + 110, CY + 10, 10, FY - CY - 10);
      ctx.fillStyle = '#C9CFD8';
      ctx.fillRect(X - 120, CY + 8, 240, 7);
      break;
    case 'boat': {
      const m = boatBob(t, k, waves, sink);
      ctx.save();
      ctx.translate(X, FY + m.dy);
      ctx.rotate(m.tilt);
      ctx.fillStyle = '#5A3E2A';
      ctx.beginPath();
      ctx.moveTo(-110, -30);
      ctx.lineTo(110, -30);
      ctx.lineTo(80, 6);
      ctx.lineTo(-80, 6);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'rail':
      ctx.fillStyle = '#9AA3AE';
      ctx.fillRect(-200, FY - 92, RW + 400, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(-200, FY - 92, RW + 400, 2);
      for (let x = 40; x < RW; x += 250) ctx.fillRect(x, FY - 92, 5, 26);
      break;
    case 'display': {
      const y = FY - 205;
      box(X - 40, y, 80, 30, '#0B0C0F');
      ctx.save();
      ctx.fillStyle = '#FF4A3D';
      ctx.shadowColor = '#FF4A3D';
      ctx.shadowBlur = 10;
      ctx.font = `800 22px ${FONT.mono}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(floor === null ? '--' : String(floor), X, y + 16);
      ctx.restore();
      break;
    }
    case 'fin': {
      const x = X + 60 * S(t * 0.7 + k);
      ctx.fillStyle = '#2A3440';
      ctx.beginPath();
      ctx.moveTo(x - 20, FY + 8);
      ctx.lineTo(x + 6, FY - 40);
      ctx.lineTo(x + 22, FY + 8);
      ctx.fill();
      break;
    }
  }
}

function drawFront(ctx: Ctx, kind: MindPiece, X: number, t: number, k: number, waves: number, sink: number): void {
  if (kind === 'tub') {
    // The ice water, over the body of whoever is in it.
    const wy = FY - 92;
    const wg = ctx.createLinearGradient(0, wy, 0, FY);
    wg.addColorStop(0, 'rgba(150,215,255,0.75)');
    wg.addColorStop(1, 'rgba(60,120,170,0.9)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(X - 132, FY);
    for (let x = X - 132; x <= X + 132; x += 12) ctx.lineTo(x, wy + 2 * S(x * 0.08 + t * 3));
    ctx.lineTo(X + 132, FY);
    ctx.fill();
    for (let q = 0; q < 5; q++) {
      ctx.fillStyle = 'rgba(215,238,255,0.85)';
      ctx.save();
      ctx.translate(X - 100 + q * 50 + 14 * hash(q * 5.1) + 3 * S(t * 1.2 + q), wy + 1 + 2 * S(t * 2 + q));
      ctx.rotate(0.5 * S(q * 2.1));
      ctx.fillRect(-8, -6, 16, 12);
      ctx.restore();
    }
    // The tub's front wall.
    const g = ctx.createLinearGradient(0, FY - 100, 0, FY);
    g.addColorStop(0, '#5A6C84');
    g.addColorStop(1, '#2A3444');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(X - 145, FY - 62, 290, 62, 16);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(X - 138, FY - 60, 276, 3);
    for (let q = 0; q < 4; q++) {
      const u = (t * 0.35 + q / 4) % 1;
      ctx.fillStyle = `rgba(225,242,255,${0.12 * Math.sin(u * Math.PI)})`;
      ctx.beginPath();
      ctx.ellipse(X - 90 + q * 60 + 20 * u, wy - 20 - u * 70, 30 + u * 30, 12 + u * 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'boat') {
    const m = boatBob(t, k, waves, sink);
    ctx.save();
    ctx.translate(X, FY + m.dy);
    ctx.rotate(m.tilt);
    ctx.fillStyle = '#6E4C33';
    ctx.beginPath();
    ctx.moveTo(-118, -22);
    ctx.lineTo(118, -22);
    ctx.lineTo(86, 12);
    ctx.lineTo(-86, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(-116, -22, 232, 3);
    ctx.restore();
    // The sea in front of the hull.
    ctx.fillStyle = 'rgba(18,59,92,0.85)';
    ctx.beginPath();
    ctx.moveTo(X - 300, FY + 80);
    for (let x = X - 300; x <= X + 300; x += 20) ctx.lineTo(x, FY + 4 + (2 + waves * 9) * S(x * 0.03 + t * 2.4 + k));
    ctx.lineTo(X + 300, FY + 80);
    ctx.fill();
  }
}

// ── Hazards ────────────────────────────────────────────────────────────────
const surfaceY = (level: number): number => FY - level * (FY - CY + 8);

function drawHazards(ctx: Ctx, lv: Record<MindLevel, number>, t: number, seed: number, outdoor: boolean): void {
  const X0 = -700;
  const X1 = RW + 700;
  if (lv.gas > 0.01) {
    const top = FY - lv.gas * (FY - CY + 40);
    for (let k = 0; k < 14; k++) {
      const x = ((hash(k + seed) * 1800 + t * 30 * (k % 2 ? 1 : -1)) % 1800) - 360;
      const y = top + 30 + hash(k * 3) * Math.max(10, FY - top - 20);
      glowAt(ctx, x, y, 120 + 60 * hash(k * 5), '#7CFF6B', 0.16);
    }
    const g = ctx.createLinearGradient(0, top, 0, FY);
    g.addColorStop(0, 'rgba(110,255,120,0)');
    g.addColorStop(1, 'rgba(110,255,120,0.3)');
    ctx.fillStyle = g;
    ctx.fillRect(X0, top, X1 - X0, FY - top);
  }
  if (lv.sand > 0.01) {
    const top = FY - lv.sand * (FY - CY);
    ctx.fillStyle = '#B98B52';
    ctx.beginPath();
    ctx.moveTo(X0, FY + 200);
    for (let x = X0; x <= X1; x += 30) ctx.lineTo(x, top + 8 * S(x * 0.02 + seed) + 14 * Math.exp(-Math.pow((x - 540) / 120, 2)) * -1);
    ctx.lineTo(X1, FY + 200);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,180,0.25)';
    ctx.fillRect(X0, top - 2, X1 - X0, 3);
    // The stream pouring in from above.
    ctx.fillStyle = 'rgba(210,170,110,0.85)';
    ctx.fillRect(536 + 3 * S(t * 9), CY, 10, top - CY);
  }
  if (lv.water > 0.01) {
    const top = surfaceY(lv.water);
    const g = ctx.createLinearGradient(0, top, 0, FY + 40);
    g.addColorStop(0, 'rgba(40,150,230,0.42)');
    g.addColorStop(1, 'rgba(10,50,110,0.62)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(X0, FY + 300);
    for (let x = X0; x <= X1; x += 20) ctx.lineTo(x, top + 4 * S(x * 0.025 + t * 3 + seed) + 2 * S(x * 0.07 - t * 5));
    ctx.lineTo(X1, FY + 300);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,235,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = X0; x <= X1; x += 20) ctx.lineTo(x, top + 4 * S(x * 0.025 + t * 3 + seed) + 2 * S(x * 0.07 - t * 5));
    ctx.stroke();
    // Bubbles and light ripples underneath.
    for (let k = 0; k < 16; k++) {
      const x = hash(k + seed * 7) * 1080;
      const span = Math.max(20, FY - top);
      const y = FY - ((t * 60 + hash(k * 3) * 400) % span);
      ctx.fillStyle = 'rgba(200,240,255,0.35)';
      ctx.beginPath();
      ctx.arc(x + 4 * S(t * 3 + k), y, 2 + hash(k) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // The inflow: water pouring from the left wall while it rises.
    if (lv.water < 0.98 && !outdoor) {
      ctx.fillStyle = 'rgba(120,200,255,0.6)';
      ctx.beginPath();
      ctx.moveTo(-10, CY + 60);
      ctx.quadraticCurveTo(60, CY + 70, 70 + 6 * S(t * 11), top);
      ctx.lineTo(40, top);
      ctx.quadraticCurveTo(40, CY + 84, -10, CY + 80);
      ctx.fill();
    }
  }
  if (lv.fire > 0.01) {
    const f = lv.fire;
    const reach = f * 0.55 * 1080;
    // Smoke under the ceiling.
    const sg = ctx.createLinearGradient(0, CY - 20, 0, CY + 40 + f * 140);
    sg.addColorStop(0, `rgba(20,16,14,${0.85 * f})`);
    sg.addColorStop(1, 'rgba(20,16,14,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(X0, CY - 20, X1 - X0, 60 + f * 160);
    for (const side of [0, 1]) {
      for (let k = 0; k < 18; k++) {
        const u = k / 17;
        const x = side ? RW + 40 - u * reach : -40 + u * reach;
        const hh = (40 + 110 * f) * (1 - u * 0.7) * (0.75 + 0.35 * S(t * 9 + k * 1.7 + side));
        glowAt(ctx, x, FY - hh * 0.5, hh * 1.3, '#FF6A1A', 0.22);
        ctx.fillStyle = '#FF7A1F';
        ctx.beginPath();
        ctx.moveTo(x - 22, FY);
        ctx.quadraticCurveTo(x - 18, FY - hh * 0.6, x + 6 * S(t * 7 + k), FY - hh);
        ctx.quadraticCurveTo(x + 18, FY - hh * 0.6, x + 22, FY);
        ctx.fill();
        ctx.fillStyle = '#FFD36A';
        ctx.beginPath();
        ctx.moveTo(x - 10, FY);
        ctx.quadraticCurveTo(x - 8, FY - hh * 0.35, x + 3 * S(t * 7 + k), FY - hh * 0.55);
        ctx.quadraticCurveTo(x + 8, FY - hh * 0.35, x + 10, FY);
        ctx.fill();
      }
    }
    for (let k = 0; k < 24; k++) {
      const x = hash(k + seed) * 1080;
      const y = FY - ((t * 90 + hash(k * 7) * 300) % 300);
      ctx.fillStyle = `rgba(255,${150 + hash(k) * 80},60,${0.8 * f})`;
      ctx.fillRect(x + 10 * S(t * 2 + k), y, 3, 3);
    }
  }
  if (lv.ceiling > 0.01) {
    const bottom = CY + lv.ceiling * (FY - CY - 60);
    ctx.fillStyle = '#2B2F36';
    ctx.fillRect(X0, -900, X1 - X0, bottom - 24 + 900);
    ctx.fillStyle = '#9AA3AE';
    ctx.beginPath();
    for (let x = X0; x < X1; x += 30) {
      ctx.moveTo(x, bottom - 24);
      ctx.lineTo(x + 15, bottom);
      ctx.lineTo(x + 30, bottom - 24);
    }
    ctx.fill();
  }
  if (lv.walls > 0.01) {
    const inset = lv.walls * 0.42 * 1080;
    for (const side of [0, 1]) {
      const x = side ? RW - inset : inset;
      ctx.fillStyle = '#2B2F36';
      if (side) ctx.fillRect(x, -900, 2000, 2000);
      else ctx.fillRect(-2000 + x, -900, 2000, 2000);
      ctx.fillStyle = '#9AA3AE';
      ctx.beginPath();
      for (let y = CY; y < FY; y += 30) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + (side ? -22 : 22), y + 15);
        ctx.lineTo(x, y + 30);
      }
      ctx.fill();
    }
  }
}

// ── Story state ────────────────────────────────────────────────────────────
interface Spot {
  x0: number;
  x1: number;
  h0: number;
  h1: number;
  face: number;
  /** Seconds into the row the move takes. */
  moveDur: number;
  gaitAct: MindAct;
}

interface Plan {
  key: string;
  lanes: MindLane[];
  states: MindState[][];
  acts: MindActAt[][];
  spots: Spot[][];
  places: MindPlace[];
  exits: Array<{ kind: MindPiece; x: number } | null>;
  foes: Array<MindFoe | null>;
  race: boolean;
}
let planMemo: Plan | null = null;

function planOf(env: Env, beats: StoryBeat[]): Plan {
  const key = `${str(env.fields, 'beats')}§${str(env.fields, 'lanes')}§${str(env.fields, 'place')}§${str(env.fields, 'places')}§${str(env.fields, 'foes')}§${str(env.fields, 'layout')}§${beats.length}§${beats[beats.length - 1]?.start}`;
  if (planMemo?.key === key) return planMemo;
  const lanes = mindLanes(str(env.fields, 'lanes'));
  const n = lanes.length;
  const tags = beats.map((b) => b.tags);
  const states = mindStates(tags, beats.map((b) => b.start), n);
  const acts = beats.map((b) => mindActs(b.visual, n));
  const made = mindMadePlaces(str(env.fields, 'places'));
  const foes = mindFoes(str(env.fields, 'foes'), n);
  const race = str(env.fields, 'layout') === 'race';
  const placeName = str(env.fields, 'place') || 'prison';
  const places = beats.map((_, i) => {
    const nm = mindPlaceAt(tags, i, placeName);
    return mindPlace(made[nm] ?? MIND_PLACES[nm] ?? MIND_PLACES.prison);
  });
  const exits = places.map((p) => {
    const e = p.pieces.find((q) => q.exit) ?? MIND_EXITS.map((kind) => p.pieces.find((q) => q.kind === kind)).find((q) => !!q);
    return e ? { kind: e.kind, x: e.x } : null;
  });
  const spots: Spot[][] = [];
  const cur = lanes.map((_, k) => ({ x: [0.3, 0.36, 0.28, 0.34][k], h: 0, face: 1 }));
  beats.forEach((b, i) => {
    const row: Spot[] = [];
    for (let k = 0; k < n; k++) {
      const a = acts[i][k];
      const st = states[i][k];
      const c = cur[k];
      const newPlace = i > 0 && places[i] !== places[i - 1] && JSON.stringify(places[i]) !== JSON.stringify(places[i - 1]);
      if (newPlace) Object.assign(c, { x: [0.3, 0.36, 0.28, 0.34][k], h: 0 });
      let x1 = a.to ?? c.x;
      let h1 = a.up ?? (AIRBORNE.includes(a.act) ? c.h : 0);
      if (a.act === 'hang' && a.up === null && c.h < 0.5) h1 = 0.9;
      // The winner leaves through its open way out.
      const ex = exits[i];
      const escaping = st.win && st.winAt === i && st.open && ex;
      if (escaping && ex) {
        // Out through it: up through a hatch, ladder or vent, up to a window, or on through a door or bars and off the side.
        x1 = ex.x;
        if (ex.kind === 'hatch' || ex.kind === 'ladder' || ex.kind === 'vent' || ex.kind === 'stairs') h1 = 1.35;
        else if (ex.kind === 'window') h1 = 0.75;
        else x1 = ex.x + (ex.x >= 0.5 ? 0.2 : -0.2);
      }
      const dist = Math.abs(x1 - c.x) * 900 + Math.abs(h1 - c.h) * HR * 3;
      const moving = dist > 4;
      const gaitAct: MindAct = LOCO.includes(a.act) ? a.act : Math.abs(h1 - c.h) > 0.05 && Math.abs(x1 - c.x) < 0.04 ? 'climb' : dist > 300 ? 'run' : 'walk';
      const speed = SPEED[gaitAct] ?? 170;
      const moveDur = moving ? Math.min(b.dur * 0.9, Math.max(0.35, dist / speed)) : 0;
      const exitDir = ex ? Math.sign(ex.x - c.x) || 1 : 1;
      const job = places[i].pieces.find((q) => q.kind === 'stone' || q.kind === 'tower');
      const toward = foes[k] ? Math.sign(0.7 - x1) || 1 : job ? Math.sign(job.x - x1) || 1 : exitDir;
      const face = race ? 1 : moving && Math.abs(x1 - c.x) > 0.01 ? Math.sign(x1 - c.x) : a.act === 'pace' || a.act === 'search' ? c.face : st.out ? c.face : toward;
      row.push({ x0: c.x, x1, h0: c.h, h1, face, moveDur, gaitAct });
      Object.assign(c, { x: x1, h: h1, face });
    }
    spots.push(row);
  });
  planMemo = { key, lanes, states, acts, spots, places, exits, foes, race };
  return planMemo;
}

/** A level eases from the row before to this row's over the first 70% of the row. */
function levelsAt(plan: Plan, i: number, k: number, local: number, dur: number): Record<MindLevel, number> {
  const now = plan.states[i][k].levels;
  const was = i > 0 ? plan.states[i - 1][k].levels : now;
  const u = easeInOut(clamp01(local / Math.max(0.3, dur * 0.7)));
  const out = {} as Record<MindLevel, number>;
  for (const l of MIND_LEVELS) out[l] = lerp(was[l], now[l], u);
  return out;
}

// ── Screen layout ──────────────────────────────────────────────────────────
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
function laneRects(n: number): Rect[] {
  const h = (BOTTOM - TOP - GAP * (n - 1)) / n;
  return Array.from({ length: n }, (_, k) => ({ x: 0, y: TOP + k * (h + GAP), w: W, h }));
}

/** How far a lane is zoomed to the full screen (cam=b), easing in and out at row edges. */
function focusOf(beats: StoryBeat[], i: number, local: number): { lane: number; k: number } {
  const camOf = (b: StoryBeat | undefined): number => {
    const c = b?.tags.find((x) => x.startsWith('cam='))?.slice(4) ?? '';
    return c && c !== 'all' ? 'abcd'.indexOf(c) : -1;
  };
  const me = camOf(beats[i]);
  const prev = camOf(beats[i - 1]);
  const next = camOf(beats[i + 1]);
  const b = beats[i];
  if (me >= 0) {
    const inK = prev === me ? 1 : easeInOut(clamp01(local / 0.35));
    const outK = next === me ? 1 : easeInOut(clamp01((b.dur - local) / 0.3));
    return { lane: me, k: Math.min(inK, outK) };
  }
  return { lane: -1, k: 0 };
}

function neonText(ctx: Ctx, text: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `900 ${size}px ${FONT.meme}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.shadowColor = col;
  ctx.shadowBlur = size * 0.45;
  ctx.strokeStyle = col;
  ctx.lineWidth = size * 0.09;
  ctx.strokeText(text, x, y);
  ctx.shadowBlur = size * 0.2;
  ctx.fillStyle = mixHex(col, '#FFFFFF', 0.7);
  ctx.fillText(text, x, y);
  ctx.restore();
}

function plainText(ctx: Ctx, text: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign, weight = 900): void {
  ctx.font = `${weight} ${size}px ${FONT.meme}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.lineWidth = size * 0.16;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = col;
  ctx.fillText(text, x, y);
}

function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const rows: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const nx = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(nx).width > maxW && cur) {
      rows.push(cur);
      cur = w;
    } else cur = nx;
  }
  if (cur) rows.push(cur);
  return rows;
}

/** How many of a row's words are on screen: from the voice's timings, else the reading speed. */
function wordsShown(b: StoryBeat, local: number, words: number, wps: number): number {
  if (b.voDur > 0) {
    if (b.voWords && b.voWords.length === words) return b.voWords.filter((w) => local >= b.voStart + w - 0.02).length;
    return Math.ceil(clamp01((local - b.voStart) / b.voDur) * words);
  }
  return Math.min(words, Math.ceil((local - 0.1) * wps) + 1);
}

// ── Draw ───────────────────────────────────────────────────────────────────
function drawLane(ctx: Ctx, env: Env, plan: Plan, beats: StoryBeat[], i: number, k: number, R: Rect, t: number, local: number, dim: number): void {
  const b = beats[i];
  const lane = plan.lanes[k];
  const st = plan.states[i][k];
  const sp = plan.spots[i][k];
  const a = plan.acts[i][k];
  const place = plan.places[i];
  const L = WALLS[place.wall];
  const lv = levelsAt(plan, i, k, local, b.dur);
  const props = mindProps(b.b, plan.lanes.length)[k];

  // Where the figure is now.
  const mu = sp.moveDur > 0 ? easeInOut(clamp01((local - 0.05) / sp.moveDur)) : 1;
  const moving = sp.moveDur > 0 && local < sp.moveDur + 0.05;
  const fx = lerp(sp.x0, sp.x1, mu);
  const fh = lerp(sp.h0, sp.h1, mu);
  let act: MindAct = moving && !LOCO.includes(a.act) ? sp.gaitAct : a.act;
  if (st.out && (act === 'idle' || act === 'stand')) act = 'sad';
  const fsc = 1.12;
  const race = plan.race;
  if (race && act === 'jump') act = 'sprint';
  const foe = race ? null : plan.foes[k];
  const outK = st.out ? (st.outAt === i ? clamp01(local / 0.5) : 1) : 0;
  const px = (x: number): number => (race ? 160 + x * 3000 : wx(x));
  // In water over the chest, anyone just standing about treads water at the surface.
  if (!st.out && surfaceY(lv.water) < FY - fh * HR - 112 * fsc && ['idle', 'stand', 'walk', 'panic', 'scream', 'think', 'search', 'point', 'wave', 'shiver', 'pace'].includes(act)) act = 'float';
  if (st.win && !st.out && act === 'idle') act = 'cheer';
  const ex = plan.exits[i];
  const gone = st.win && st.open && !!ex && (st.winAt < i || (st.winAt === i && local > sp.moveDur + 0.15));
  const fading = st.win && st.open && !!ex && st.winAt === i ? clamp01((local - sp.moveDur) / 0.4) : gone ? 1 : 0;
  // Water carries swimmers and floaters at its surface.
  const surf = surfaceY(lv.water);
  let feetY = FY - fh * HR;
  if ((act === 'float' || act === 'swim') && lv.water > 0.05) feetY = Math.min(FY, act === 'swim' ? surf + 10 : surf + 132 * fsc);
  if (act === 'hang') feetY = Math.min(feetY, CY + 4 + 160 * fsc);
  // In a boat or a tub: ride the boat, sit down in the tub.
  const X = race ? px(lv.dist) : wx(fx);
  const boat = place.pieces.find((p) => p.kind === 'boat' && Math.abs(px(p.x) - X) < 120);
  if (boat) feetY = FY - 26 + boatBob(t, k, lv.waves, outK).dy;
  const tub = place.pieces.find((p) => p.kind === 'tub' && Math.abs(px(p.x) - X) < 140);
  if (tub && ['sit', 'shiver', 'sad', 'meditate', 'idle', 'cry', 'pray', 'think', 'scream'].includes(act)) feetY = FY - (act === 'sit' || act === 'meditate' || act === 'sad' || act === 'cry' ? 40 : 8);
  if (race && !st.out && ['run', 'sprint', 'walk', 'jump'].includes(act))
    for (const p of place.pieces) {
      if (p.kind !== 'hurdle') continue;
      const d = (X - px(p.x) - 20) / 75;
      if (Math.abs(d) < 1) feetY -= 78 * (1 - d * d);
    }

  // The camera: whole room when it fits, else following the figure.
  const sc = Math.min(R.h / RH, 2.6);
  const viewW = R.w / sc;
  const viewH = R.h / sc;
  let cx = race ? Math.max(viewW / 2 - 60, X + Math.min(200, viewW * 0.18)) : viewW >= RW ? RW / 2 : Math.min(RW - viewW / 2 + 60, Math.max(viewW / 2 - 60, X));
  let cy = viewH > RH + 4 ? Math.min(FY + 30 - viewH / 2 + viewH, Math.max(feetY - 90, CY)) : RH / 2;
  if (viewH > RH + 4) cy = lerp(RH / 2, feetY - 90, 0.6);
  const drift = 1 + 0.012 * S(t * 0.35 + k);
  cx += 5 * S(t * 0.27 + k * 1.3);
  const quake = st.switches.quake || (st.openAt === i && st.broke && local < 0.5);
  const shake = quake ? 5 * S(t * 61 + k) : 0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(R.x, R.y, R.w, R.h);
  ctx.clip();
  ctx.translate(R.x + R.w / 2 + shake, R.y + R.h / 2 + shake * 0.6);
  ctx.scale(sc * drift, sc * drift);
  ctx.translate(-cx, -cy);

  drawWall(ctx, place.wall, t, k * 7 + 3, -700, race ? 4600 : RW + 700, lv.waves);
  const openK = st.open ? (st.openAt === i ? easeOut(clamp01(local / 0.6)) : 1) : 0;
  const wasFloor = i > 0 ? plan.states[i - 1][k].floor : null;
  const floorNow = st.floor !== null && wasFloor !== null && wasFloor !== st.floor ? Math.round(lerp(wasFloor, st.floor, easeInOut(clamp01(local / Math.min(1.2, b.dur * 0.8))))) : st.floor;
  place.pieces.forEach((p, n) => drawPiece(ctx, p.kind, px(p.x), place.wall, t, ex && p.kind === ex.kind && Math.abs(p.x - ex.x) < 1e-6 ? openK : 0, n + k, st.broke, floorNow, lv.work, lv.waves, p.kind === 'boat' ? outK : 0));
  if (race) drawPiece(ctx, 'finish', px(0.975), place.wall, t, 0, k, false, null);
  // Speed lines behind a sprinter.
  if (race && (act === 'run' || act === 'sprint') && lv.dist < 0.999)
    for (let q = 0; q < 7; q++) {
      const y = FY - 30 - hash(q + Math.floor(t * 8)) * 160;
      ctx.fillStyle = rgba(lane.color, 0.25);
      ctx.fillRect(X - 120 - hash(q * 3) * 160, y, 70 + hash(q) * 90, 3);
    }
  if (st.switches.blackout) {
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillRect(-900, -900, RW + 1800, RH + 1800);
  }

  // The foe: another mindset, a boss or the figure's own shadow, facing it from across the lane.
  const T = t + k * 1.37;
  const hitting = !!foe && !st.ko && (act === 'punch' || act === 'fight' || act === 'kick');
  const pulse = hitting ? Math.pow(Math.max(0, Math.cos(2 * Math.PI * (act === 'kick' ? T * 2 - 0.31 : T * 3.2 - 0.5))), 10) : 0;
  let foeChest: P | null = null;
  if (foe) {
    const fxw = wx(0.7) + pulse * 10;
    const koK = st.ko ? (st.koAt === i ? clamp01(local / 0.6) : 1) : 0;
    const fAct: MindAct = st.ko ? (st.koAt === i ? 'fall' : 'lie') : a.foe ?? (hitting ? (pulse > 0.2 ? 'hit' : 'guard') : act === 'guard' || act === 'dodge' ? 'punch' : foe.kind === 'shadow' ? act : 'guard');
    if (foe.kind === 'boss') {
      ctx.save();
      ctx.translate(fxw, FY);
      ctx.scale(1.15, 1.15 * (1 - 0.55 * koK));
      ctx.translate(-fxw, -FY);
      ctx.globalAlpha = 1 - 0.5 * koK;
      drawPiece(ctx, 'boss', fxw + 40, place.wall, t, 0, k, false, null);
      ctx.restore();
      if (pulse > 0.3) glowAt(ctx, fxw + 30, FY - 150, 140, '#FFFFFF', 0.4 * pulse);
      foeChest = { x: fxw - 50, y: FY - 140 };
      // The boss swings when its lane goes down.
      if (!st.ko && (act === 'fall' || act === 'hit') && local < 0.55) {
        const u = local / 0.55;
        ctx.save();
        ctx.strokeStyle = `rgba(255,60,70,${1 - u})`;
        ctx.lineWidth = 10;
        ctx.shadowColor = '#FF2E3A';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(fxw - 20, FY - 120, 150, Math.PI * (0.75 + 0.5 * u), Math.PI * (1.15 + 0.5 * u));
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const fp = poseOf(fAct, t + 0.4, k + 2, st.koAt === i ? local : 1);
      const fj = jointsOf(fp, fxw, FY, -1, fsc);
      const fcol = mixHex(foe.color, '#5E6470', koK * 0.85);
      if (foe.kind === 'shadow') {
        figure(ctx, fj, '#6A4CFF', fsc, 0.8, 0.45);
        figure(ctx, fj, '#101218', fsc, 0, 1);
      } else figure(ctx, fj, fcol, fsc, 1 - koK * 0.9, 1);
      foeChest = { x: fj.neck.x + 6, y: (fj.neck.y + fj.hip.y) / 2 };
    }
  }
  // The figure: its colour, greyed when out, brighter when it won.
  const col = mixHex(lane.color, '#5E6470', outK * 0.85);
  const pose = poseOf(act, t, k, moving ? local : Math.max(0, local - sp.moveDur));
  const j = jointsOf(pose, X, feetY, sp.face, fsc);
  // Oars in the water when rowing.
  if (act === 'row' && !gone) {
    ctx.strokeStyle = '#8A6440';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(j.h1.x, j.h1.y);
    ctx.lineTo(j.h1.x - 70 * sp.face, FY + 10);
    ctx.stroke();
  }
  // An aura when flexing.
  if (act === 'flex' && !gone && outK < 1)
    for (let q = 0; q < 3; q++) {
      const u = (t * 0.9 + q / 3) % 1;
      ctx.strokeStyle = rgba(lane.color, 0.5 * (1 - u));
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(X, feetY - 90, 50 + u * 90, 90 + u * 120, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  if (!gone) {
    // Its colour on the floor round it.
    if (outK < 1) glowAt(ctx, X, FY - 6, 110, lane.color, 0.16 * (1 - outK));
    if (st.win && st.winAt <= i) {
      const pulse = 0.5 + 0.5 * S(t * 6);
      glowAt(ctx, X, feetY - 80, 170, lane.color, 0.25 + 0.15 * pulse);
    }
    for (const pr of props) heldProp(ctx, pr, j, sp.face, fsc, t, lane.color);
    figure(ctx, j, col, fsc, 1 - outK * 0.9, 1 - fading);
    // The hit lands: a burst where it connects.
    if (foeChest && pulse > 0.25) {
      ctx.save();
      ctx.translate(foeChest.x, foeChest.y);
      ctx.strokeStyle = rgba('#FFFFFF', pulse);
      ctx.lineWidth = 4;
      for (let q = 0; q < 8; q++) {
        const a2 = (q / 8) * Math.PI * 2 + T;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a2) * 10, Math.sin(a2) * 10);
        ctx.lineTo(Math.cos(a2) * (24 + 22 * pulse), Math.sin(a2) * (24 + 22 * pulse));
        ctx.stroke();
      }
      ctx.restore();
      glowAt(ctx, foeChest.x, foeChest.y, 60, lane.color, 0.5 * pulse);
    }
    // Chips fly off the stone while it is worked on.
    const stone = place.pieces.find((p) => (p.kind === 'stone' || p.kind === 'tower') && Math.abs(px(p.x) - X) < 160);
    if (stone && (act === 'hammer' || act === 'dig' || act === 'punch') && lv.work < 0.999)
      for (let q = 0; q < 8; q++) {
        const u = (t * 2.1 + q / 8) % 1;
        const sx = px(stone.x) + (X < px(stone.x) ? -50 : 50);
        ctx.fillStyle = `rgba(210,200,185,${1 - u})`;
        ctx.fillRect(sx + (hash(q) - 0.5) * 140 * u, FY - 80 - 90 * u + 160 * u * u, 4, 4);
      }
    if (act === 'cry' || (act === 'sad' && st.out))
      for (let d = 0; d < 2; d++) {
        const u = (t * 1.4 + d * 0.5) % 1;
        ctx.fillStyle = `rgba(140,200,255,${0.8 * (1 - u)})`;
        ctx.beginPath();
        ctx.arc(j.head.x + (d ? 6 : -6) * sp.face, j.head.y + 4 + u * 40, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    if (act === 'sleep')
      for (let z = 0; z < 3; z++) {
        const u = (t * 0.6 + z / 3) % 1;
        ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - u)})`;
        ctx.font = `900 ${12 + z * 4}px ${FONT.meme}`;
        ctx.fillText('z', j.head.x + 20 + u * 30, j.head.y - 20 - u * 50);
      }
  }

  for (const p of place.pieces) if (p.kind === 'tub' || p.kind === 'boat') drawFront(ctx, p.kind, px(p.x), t, k, lv.waves, p.kind === 'boat' ? outK : 0);
  drawHazards(ctx, lv, t, k * 13 + 1, L.outdoor);
  // Breath, frost, snow when it is freezing.
  if (st.switches.cold) {
    const fg = ctx.createRadialGradient(540, 180, 200, 540, 180, 700);
    fg.addColorStop(0, 'rgba(180,220,255,0)');
    fg.addColorStop(1, 'rgba(200,235,255,0.45)');
    ctx.fillStyle = fg;
    ctx.fillRect(-900, -900, RW + 1800, RH + 1800);
    for (let s = 0; s < 40; s++) {
      const x = (hash(s + k) * 1300 + t * 20) % 1300 - 110;
      const y = ((hash(s * 3) * 500 + t * 40) % 420) - 30;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(x, y, 3, 3);
    }
    if (!gone) {
      const u = (t * 0.8 + k * 0.3) % 1;
      ctx.fillStyle = `rgba(230,245,255,${0.4 * (1 - u)})`;
      ctx.beginPath();
      ctx.arc(j.head.x + (18 + u * 30) * sp.face, j.head.y + 4 - u * 10, 5 + u * 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (st.switches.rain)
    for (let r = 0; r < 60; r++) {
      const x = hash(r + k * 5) * 1300 - 110;
      const y = ((hash(r * 7) * 600 + t * 900) % 600) - 200;
      ctx.strokeStyle = 'rgba(170,200,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 24);
      ctx.stroke();
    }
  if (st.switches.quake)
    for (let d = 0; d < 20; d++) {
      const x = hash(d + k * 3) * 1080;
      const y = CY + ((t * 200 + hash(d * 5) * 300) % (FY - CY));
      ctx.fillStyle = 'rgba(200,190,170,0.5)';
      ctx.fillRect(x, y, 3, 3);
    }
  ctx.restore();

  // Screen-space light over the lane: the alarm, the darkening when it lost, the dim when another won.
  if (st.switches.alarm) {
    // A turning red beacon: a sweep of red light from the top corner and a faint pulse over the lane.
    const a2 = Math.max(0, S(t * 6 + k * 0.7));
    ctx.save();
    ctx.beginPath();
    ctx.rect(R.x, R.y, R.w, R.h);
    ctx.clip();
    const g = ctx.createRadialGradient(R.x + R.w - 90, R.y + 10, 4, R.x + R.w - 90, R.y + 10, R.h * 1.3);
    g.addColorStop(0, `rgba(255,40,40,${0.55 * a2})`);
    g.addColorStop(1, 'rgba(255,40,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(R.x, R.y, R.w, R.h);
    ctx.fillStyle = `rgba(255,20,30,${0.08 * a2})`;
    ctx.fillRect(R.x, R.y, R.w, R.h);
    ctx.restore();
  }
  const shade = Math.max(outK * 0.35, dim);
  if (shade > 0) {
    ctx.fillStyle = `rgba(0,0,0,${shade})`;
    ctx.fillRect(R.x, R.y, R.w, R.h);
  }
  // Edges: a soft vignette and a thin lane-coloured frame.
  const vg = ctx.createLinearGradient(R.x, 0, R.x + R.w, 0);
  vg.addColorStop(0, 'rgba(0,0,0,0.45)');
  vg.addColorStop(0.12, 'rgba(0,0,0,0)');
  vg.addColorStop(0.88, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(R.x, R.y, R.w, R.h);
  ctx.strokeStyle = rgba(st.win ? lane.color : '#FFFFFF', st.win ? 0.7 + 0.3 * S(t * 6) : 0.08);
  ctx.lineWidth = st.win ? 5 : 2;
  ctx.strokeRect(R.x + 1, R.y + 1, R.w - 2, R.h - 2);

  // The label: a dot and the mindset's name; OUT or the win word after it.
  const lc = outK > 0.5 ? '#8A8F98' : lane.color;
  ctx.save();
  ctx.shadowColor = lc;
  ctx.shadowBlur = outK > 0.5 ? 0 : 12;
  ctx.fillStyle = lc;
  ctx.beginPath();
  ctx.arc(R.x + 30, R.y + 32, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `900 30px ${FONT.meme}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(lane.name.toUpperCase(), R.x + 48, R.y + 33);
  const nameW = ctx.measureText(lane.name.toUpperCase()).width;
  ctx.restore();
  const chip = (text: string, bg: string, fg: string): void => {
    ctx.font = `900 22px ${FONT.meme}`;
    const w = ctx.measureText(text).width + 22;
    const x = R.x + 60 + nameW;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x, R.y + 18, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 11, R.y + 34);
  };
  if (st.out && outK > 0.3) chip(str(env.fields, 'outtext') || 'OUT', '#3A3D44', '#C9CDD4');
  else if (st.win) chip(str(env.fields, 'wintext') || 'ESCAPED', lane.color, '#0A0A0A');

  // Counters: top right.
  let cxr = R.x + R.w - 24;
  const counter = (text: string, col: string, changed = false): void => {
    ctx.font = `800 30px ${FONT.mono}`;
    const w = ctx.measureText(text).width + 26;
    // A new number pops: big and white, settling back over a beat (2026-12-12).
    const pop = changed ? 1 - easeOut(clamp01(local / 0.45)) : 0;
    ctx.save();
    if (pop > 0) {
      // Grows to the left from its right edge, so it never leaves the picture.
      const ox = cxr;
      const oy = R.y + 34;
      ctx.translate(ox, oy);
      ctx.scale(1 + 0.5 * pop, 1 + 0.5 * pop);
      ctx.translate(-ox, -oy);
      col = mixHex(col, '#FFFFFF', pop * 0.8);
    }
    ctx.fillStyle = 'rgba(8,9,12,0.85)';
    ctx.beginPath();
    ctx.roundRect(cxr - w, R.y + 14, w, 40, 8);
    ctx.fill();
    ctx.strokeStyle = rgba(col, 0.6);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    ctx.fillStyle = col;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cxr - 13, R.y + 35);
    ctx.restore();
    ctx.restore();
    cxr -= w + 10;
  };
  const was = i > 0 ? plan.states[i - 1][k] : null;
  if (st.floor !== null) {
    const was = i > 0 ? plan.states[i - 1][k].floor : null;
    const u = easeInOut(clamp01(local / Math.min(1.2, b.dur * 0.8)));
    const f = was !== null && was !== st.floor ? Math.round(lerp(was, st.floor, u)) : st.floor;
    const dir = was !== null && was !== st.floor ? (st.floor < was ? '▼' : '▲') : '';
    counter(`${f}${dir}`, '#FF4A3D');
  }
  if (st.timer) {
    // Counting up (how long it lasted) stops when the lane is out or has won.
    const stopAt = st.out ? beats[st.outAt].start : st.win ? beats[st.winAt].start + beats[st.winAt].dur * 0.4 : Infinity;
    const left = st.timer.up ? st.timer.left + Math.max(0, Math.min(t, stopAt) - st.timer.at) : Math.max(0, st.timer.left - (t - st.timer.at));
    const sec = st.timer.up ? Math.floor(left) : Math.ceil(left);
    counter(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, !st.timer.up && left <= 5 && S(t * 12) > -0.3 ? '#FF3B3B' : st.timer.up ? '#E6E9EF' : '#FFD23D');
  }
  if (st.deaths !== null) counter(`DEATHS ${st.deaths}`, '#FF3B52', !!was && was.deaths !== st.deaths);
  // The foe's name and health bar.
  if (foe) {
    const w = 340;
    const x = cxr - w;
    ctx.font = `900 24px ${FONT.meme}`;
    ctx.fillStyle = foe.kind === 'shadow' ? '#B9A8FF' : foe.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(foe.name.toUpperCase(), x, R.y + 24);
    ctx.fillStyle = 'rgba(8,9,12,0.85)';
    ctx.fillRect(x, R.y + 38, w, 18);
    ctx.fillStyle = foe.kind === 'boss' ? '#FF2E3A' : foe.kind === 'shadow' ? '#7A5CFF' : foe.color;
    ctx.fillRect(x + 2, R.y + 40, Math.max(lv.foehp > 0 && !st.ko ? 3 : 0, (w - 4) * clamp01(st.ko ? 0 : lv.foehp)), 14);
    cxr = x - 12;
  }
  // The race: how far along each lane is, start to finish.
  if (race) {
    const x0 = R.x + 40;
    const x1 = R.x + R.w - 60;
    const y = R.y + R.h - 16;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x0, y - 2, x1 - x0, 4);
    ctx.fillStyle = lane.color;
    ctx.fillRect(x0, y - 2, (x1 - x0) * lv.dist, 4);
    ctx.save();
    ctx.shadowColor = lane.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x0 + (x1 - x0) * lv.dist, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x1 + 8, y - 10, 4, 20);
  }
  if (st.day !== null) counter(`DAY ${st.day}`, '#E6E9EF', !!was && was.day !== st.day);
  if (st.hp !== null) {
    const was = i > 0 ? plan.states[i - 1][k].hp : null;
    const hit = was !== null && st.hp < was && local < 0.5;
    ctx.save();
    for (let hgt = 0; hgt < Math.max(st.hp, was ?? 0); hgt++) {
      const lost = hgt >= st.hp;
      const x = cxr - 18 - hgt * 34;
      const y = R.y + 34;
      if (lost && !hit) continue;
      ctx.globalAlpha = lost ? clamp01(1 - local / 0.5) : 1;
      ctx.fillStyle = '#FF3B52';
      ctx.shadowColor = '#FF3B52';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(x, y + 10);
      ctx.bezierCurveTo(x - 18, y - 2, x - 10, y - 16, x, y - 6);
      ctx.bezierCurveTo(x + 10, y - 16, x + 18, y - 2, x, y + 10);
      ctx.fill();
    }
    ctx.restore();
  }

  // The lane's own line (at=): typed out near the top of the lane.
  const atLane = b.tags.find((x) => x.startsWith('at='))?.slice(3);
  const text = b.headline.replace(/\*/g, '').trim();
  if (atLane && 'abcd'.indexOf(atLane) === k && text && str(env.fields, 'captions') !== 'off') {
    const words = text.split(/\s+/);
    const shown = wordsShown(b, local, words.length, num(env.fields, 'wps', 3.2));
    ctx.font = `800 34px ${FONT.meme}`;
    const rows = wrap(ctx, words.slice(0, shown).join(' '), R.w - 160);
    const y0 = b.a.trim() ? R.y + R.h * 0.74 - (rows.length - 1) * 20 : R.y + 92;
    rows.forEach((r, n) => plainText(ctx, r, R.x + R.w / 2, y0 + n * 40, 34, '#FFFFFF', 'center', 800));
  }
}

function draw(ctx: Ctx, env: Env): void {
  const beats = storyBeats(env.fields);
  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 0, W, H);
  if (!beats.length) return;
  const t = Math.min(env.t, env.timing.body - 0.001);
  const i = Math.max(0, beats.findIndex((x) => t >= x.start && t < x.start + x.dur));
  const b = beats[i];
  const local = t - b.start;
  const plan = planOf(env, beats);
  const n = plan.lanes.length;
  const rects = laneRects(n);
  const hi = str(env.fields, 'highlight') || '#FFB020';
  const hiCol = /^#[0-9a-f]{6}$/i.test(hi) ? hi : '#FFB020';

  // Who has won by now: the rest dim after the win lands.
  const winners = plan.states[i].map((s, k) => (s.win ? k : -1)).filter((k) => k >= 0);
  const winRow = winners.length ? Math.min(...winners.map((k) => plan.states[i][k].winAt)) : -1;
  const winDim = winners.length ? (winRow === i ? clamp01((local - 0.3) / 0.6) : 1) * 0.5 : 0;
  const card = b.tags.includes('card');
  const focus = focusOf(beats, i, local);
  const full: Rect = { x: 0, y: TOP, w: W, h: BOTTOM - TOP };

  // Hit-stop (2026-12-12): on a knockout, a break-out or someone going out, the lanes hold still for a moment on the
  // hit, flash, then shake. The words and the voice keep going; only the picture waits.
  const hit = plan.states[i].some((s) => (s.ko && s.koAt === i) || (s.open && s.broke && s.openAt === i) || (s.out && s.outAt === i));
  const HIT_AT = 0.07;
  const HOLD = 0.16;
  const lLocal = !hit || local <= HIT_AT ? local : local < HIT_AT + HOLD ? HIT_AT : local - HOLD;
  const lT = b.start + lLocal;
  const after = hit ? local - HIT_AT - HOLD : -1;
  // A row that already flashes or shakes (the flash / shake effects) keeps only the freeze.
  const jolt = after >= 0 && after < 0.4 && !b.tags.includes('shake') ? (1 - after / 0.4) * 16 : 0;
  ctx.save();
  if (jolt) ctx.translate(jolt * S(local * 90), jolt * 0.7 * S(local * 73 + 1));
  for (let k = 0; k < n; k++) {
    if (focus.lane === k && focus.k > 0.999) continue;
    drawLane(ctx, env, plan, beats, i, k, rects[k], lT, lLocal, winners.length && !winners.includes(k) ? winDim : 0);
  }
  if (focus.lane >= 0 && focus.lane < n) {
    const r0 = rects[focus.lane];
    const R: Rect = { x: lerp(r0.x, full.x, focus.k), y: lerp(r0.y, full.y, focus.k), w: lerp(r0.w, full.w, focus.k), h: lerp(r0.h, full.h, focus.k) };
    drawLane(ctx, env, plan, beats, i, focus.lane, R, lT, lLocal, 0);
  }
  ctx.restore();
  if (hit && !b.tags.includes('flash') && local > HIT_AT && local < HIT_AT + HOLD) {
    const f = 1 - (local - HIT_AT) / HOLD;
    ctx.fillStyle = `rgba(255,255,255,${0.42 * f})`;
    ctx.fillRect(0, TOP, W, BOTTOM - TOP);
  }

  // The closing card over the dimmed lanes.
  if (card) {
    const u = easeOut(clamp01(local / 0.4));
    ctx.fillStyle = `rgba(3,4,6,${0.72 * u})`;
    ctx.fillRect(0, TOP, W, BOTTOM - TOP);
    const text = b.headline.trim();
    ctx.font = `900 74px ${FONT.meme}`;
    const rows = wrap(ctx, text.replace(/\*/g, ''), W - 160);
    const marked = new Set((text.match(/\*([^*]+)\*/g) ?? []).flatMap((m) => m.replace(/\*/g, '').toLowerCase().split(/\s+/)));
    const y0 = (TOP + BOTTOM) / 2 - ((rows.length - 1) * 92) / 2;
    ctx.save();
    ctx.globalAlpha = u;
    rows.forEach((r, n2) => {
      const ws = r.split(' ');
      ctx.font = `900 74px ${FONT.meme}`;
      let x = W / 2 - ctx.measureText(r).width / 2;
      for (const w of ws) {
        const isHi = marked.has(w.toLowerCase().replace(/[^a-z0-9']/g, ''));
        plainText(ctx, w, x, y0 + n2 * 92, 74, isHi ? hiCol : '#FFFFFF', 'left');
        x += ctx.measureText(w + ' ').width;
      }
    });
    ctx.restore();
  }

  // The big neon word over a lane (or the middle).
  if (b.a.trim()) {
    const at = b.tags.find((x) => x.startsWith('at='))?.slice(3);
    const k = at ? 'abcd'.indexOf(at) : -1;
    const R = focus.lane >= 0 && focus.k > 0.5 ? full : k >= 0 && k < n ? rects[k] : full;
    const col = k >= 0 && k < n ? plan.lanes[k].color : hiCol;
    const flick = local < 0.25 ? (Math.floor(local * 40) % 2 ? 0.35 : 1) : 1;
    const pop = 0.8 + 0.2 * easeOut(clamp01(local / 0.25));
    const size = Math.min(110, R.h * 0.3) * pop;
    neonText(ctx, b.a.replace(/\*/g, '').toUpperCase(), W / 2, R.y + R.h * (k >= 0 ? 0.36 : 0.45), size, col, 'center', flick);
  }

  // The title band.
  const [l1, l2 = ''] = (str(env.fields, 'title') || 'WHO ESCAPES|PRISON?').split('|');
  const tu = easeOut(clamp01(t / 0.35));
  ctx.save();
  ctx.globalAlpha = tu;
  // Each title line shrinks to fit the width.
  const fitSize = (s: string, size: number): number => {
    ctx.font = `900 ${size}px ${FONT.meme}`;
    return Math.min(size, Math.floor((size * (W - 90)) / Math.max(1, ctx.measureText(s).width)));
  };
  plainText(ctx, l1.toUpperCase(), W / 2, 150, fitSize(l1.toUpperCase(), l2 ? 70 : 84), '#FFFFFF', 'center');
  if (l2) {
    ctx.save();
    ctx.shadowColor = hiCol;
    ctx.shadowBlur = 18;
    plainText(ctx, l2.toUpperCase(), W / 2, 232, fitSize(l2.toUpperCase(), 84), hiCol, 'center');
    ctx.restore();
  }
  ctx.restore();

  // The caption under the lanes (rows without at= and not the card).
  const text = b.headline.replace(/\*/g, '').trim();
  const atAny = b.tags.some((x) => x.startsWith('at='));
  if (text && !card && !atAny && str(env.fields, 'captions') !== 'off') {
    const words = text.split(/\s+/);
    const shown = wordsShown(b, local, words.length, num(env.fields, 'wps', 3.2));
    const marked = new Set((b.headline.match(/\*([^*]+)\*/g) ?? []).flatMap((m) => m.replace(/\*/g, '').toLowerCase().split(/\s+/)));
    ctx.font = `900 50px ${FONT.meme}`;
    const rows = wrap(ctx, text, W - 140);
    let left = shown;
    rows.forEach((r, n2) => {
      const ws = r.split(' ');
      ctx.font = `900 50px ${FONT.meme}`;
      let x = W / 2 - ctx.measureText(r).width / 2;
      for (const w of ws) {
        if (left <= 0) break;
        left--;
        const isHi = marked.has(w.toLowerCase().replace(/[^a-z0-9']/g, ''));
        plainText(ctx, w, x, 1662 + n2 * 60, 50, isHi ? hiCol : '#FFFFFF', 'left');
        ctx.font = `900 50px ${FONT.meme}`;
        x += ctx.measureText(w + ' ').width;
      }
    });
  }
  fxPost(ctx, b, local);
  markLightFrame(false);
}

registerPreset('mind', draw);
