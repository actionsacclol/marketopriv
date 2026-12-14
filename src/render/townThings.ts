import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TownThing, TownThingMove } from '@shared/town';
import { hash } from './blox3d';

// The creatures of the town: nothing of them is built from the blocks the people are. Each one is a tall body with
// real joints (knees, elbows, jointed fingers with claws), a skull with carved eye sockets and a jaw that opens on
// rows of teeth, a painted skin (veins, blotches, bark) and a face painted on top of it (tear streaks, cracks, gums).
//   shade = black and ragged, two white eyes that glow, a mouth that is a crack of light
//   pale  = bone white and starved, two black holes for eyes that weep black, a jaw that drops far too low
//   grin  = hunched, grey, a head that is mostly a grin of far too many teeth
//   giant = a mossy colossus with antlers, burning eyes and embers in the cracks of its bark
// Our own designs: no other channel's creature is copied here.

const s = Math.sin;
const PI = Math.PI;

export type ThingKind = Exclude<TownThing, 'none'>;

/** How tall each creature stands (the camera needs it). */
export const THING_HEIGHT: Record<ThingKind, number> = { shade: 6.4, giant: 31, pale: 5.7, grin: 4.4 };

interface Cfg {
  /** The whole build is made this much bigger (the giant is a 13-tall build made big). */
  S: number;
  leg: number;
  torso: number;
  /** Upper arm and forearm, each. */
  arm: number;
  neck: number;
  neckR: number;
  headR: number;
  /** Half the shoulder width. */
  sw: number;
  /** Limb radius at the shoulder. */
  thick: number;
  /** How flat the chest is, front to back. */
  depth: number;
  /** How far it stoops when it just stands (radians). */
  hunch: number;
  finger: number;
  ribs: boolean;
  /** The head: width, depth, height above and below the middle, and how much it narrows to the chin. */
  hx: number;
  hz: number;
  hy: [number, number];
  taper: number;
  /** Where the mouth cuts the head (on the unit head), how far round the face it runs, the jaw at rest and wide open. */
  cut: number;
  mouthA: number;
  rest: number;
  gape: number;
  /** How much of an opening mouth is the head tipping back (the rest is the jaw dropping): a jaw must not drop into the chest. */
  lift: number;
  teeth: number;
  toothLen: number;
  toothR: number;
  /** A second row of teeth further in. */
  rows: number;
  /** Eye sockets on the unit head: where, how wide (radians), how deep. */
  sock: { x: number; y: number; z: number; R: number; depth: number };
  brow: number;
  hollow: number;
  /** The eye in the socket (0 = an empty hole), in head radii; the left one this much bigger. */
  eyeR: number;
  uneven: number;
  eye: string;
  /** The glow round the eye, in head radii. */
  halo: number;
  haloColor: string;
  rough: number;
}

const CFG: Record<ThingKind, Cfg> = {
  shade: {
    S: 1, leg: 2.95, torso: 1.75, arm: 1.62, neck: 0.3, neckR: 0.13, headR: 0.5, sw: 0.56, thick: 0.15, depth: 0.6, hunch: 0.1, finger: 0.5, ribs: false,
    hx: 0.86, hz: 0.94, hy: [1.28, 1.22], taper: 0.34, cut: -0.36, mouthA: 1.15, rest: 0, gape: 0.62, lift: 0.25, teeth: 15, toothLen: 0.3, toothR: 0.05, rows: 1,
    sock: { x: 0.4, y: 0.2, z: 0.88, R: 0.3, depth: 0.1 }, brow: 0.05, hollow: 0.03, eyeR: 0.17, uneven: 1.3, eye: '#FFFFFF', halo: 1.05, haloColor: '#BFD8FF', rough: 0.9,
  },
  pale: {
    S: 1, leg: 2.42, torso: 1.5, arm: 1.46, neck: 0.78, neckR: 0.1, headR: 0.44, sw: 0.43, thick: 0.11, depth: 0.58, hunch: 0.07, finger: 0.42, ribs: true,
    hx: 0.9, hz: 0.98, hy: [1.24, 1.5], taper: 0.44, cut: -0.4, mouthA: 0.95, rest: 0, gape: 0.8, lift: 0.25, teeth: 13, toothLen: 0.2, toothR: 0.032, rows: 1,
    sock: { x: 0.37, y: 0.2, z: 0.9, R: 0.43, depth: 0.2 }, brow: 0.07, hollow: 0.09, eyeR: 0.035, uneven: 1, eye: '#D9DCE6', halo: 0.2, haloColor: '#C9D3FF', rough: 0.78,
  },
  grin: {
    S: 1, leg: 1.95, torso: 1.7, arm: 1.78, neck: 0.1, neckR: 0.24, headR: 0.62, sw: 0.72, thick: 0.17, depth: 0.7, hunch: 0.5, finger: 0.55, ribs: true,
    hx: 1.3, hz: 1.06, hy: [0.74, 0.8], taper: 0.06, cut: -0.12, mouthA: 2.05, rest: 0.19, gape: 0.92, lift: 0.72, teeth: 31, toothLen: 0.3, toothR: 0.036, rows: 2,
    sock: { x: 0.56, y: 0.5, z: 0.66, R: 0.17, depth: 0.14 }, brow: 0.04, hollow: 0, eyeR: 0.04, uneven: 1, eye: '#FF2A1E', halo: 0.3, haloColor: '#FF3A22', rough: 0.5,
  },
  giant: {
    S: THING_HEIGHT.giant / 13, leg: 5.4, torso: 4.0, arm: 3.2, neck: 0.4, neckR: 0.7, headR: 1.25, sw: 2.3, thick: 0.9, depth: 0.8, hunch: 0.09, finger: 1.0, ribs: false,
    hx: 1, hz: 0.95, hy: [0.95, 1.06], taper: -0.1, cut: -0.34, mouthA: 1.2, rest: 0.09, gape: 0.6, lift: 0.6, teeth: 11, toothLen: 0.3, toothR: 0.085, rows: 1,
    sock: { x: 0.42, y: 0.2, z: 0.88, R: 0.34, depth: 0.2 }, brow: 0.1, hollow: 0.05, eyeR: 0.15, uneven: 1, eye: '#FFD27A', halo: 1.1, haloColor: '#FF9A2E', rough: 0.95,
  },
};

export interface Thing {
  kind: ThingKind;
  /** How strong the cold edge light is (0 = none). */
  rim: { value: number };
  root: THREE.Group;
  spine: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  headMid: THREE.Object3D;
  jaw: THREE.Group;
  teeth: THREE.Object3D[];
  arms: Array<{ sh: THREE.Group; el: THREE.Group; fingers: Array<{ a: THREE.Group; b: THREE.Group; fan: number }> }>;
  legs: Array<{ hip: THREE.Group; knee: THREE.Group }>;
  halos: THREE.Sprite[];
  /** Rags, vines and roots that hang and sway. */
  sway: Array<{ g: THREE.Object3D; k: number; amp: number; rx: number; rz: number }>;
  h: number;
}

/** What a frame says of the creature. */
export interface ThingPose {
  kind: ThingKind;
  move: TownThingMove;
  local: number;
  dur: number;
  x: number;
  z: number;
  yaw: number;
  y?: number;
}

// ── Paint ───────────────────────────────────────────────────────────────────
type G = CanvasRenderingContext2D;
const rng = (seed: number): (() => number) => {
  let n = seed;
  return () => hash((n += 1) * 1.371 + 0.17);
};

function tex(w: number, h: number, paint: (g: G) => void, colour = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

interface Skin {
  base: string;
  tones: string[];
  vein: string;
  veins: number;
  bark?: boolean;
}

const SKIN: Record<ThingKind, Skin> = {
  shade: { base: '#07080D', tones: ['#10121C', '#040406', '#0B0D16'], vein: '#1B2136', veins: 14 },
  pale: { base: '#E2DCD0', tones: ['#B7B1A8', '#F2EEE5', '#9AA0AA', '#C9BFB0'], vein: '#7A889E', veins: 30 },
  grin: { base: '#6A5A65', tones: ['#4A3D4A', '#86717B', '#392E39', '#5A4450'], vein: '#3A1E36', veins: 34 },
  giant: { base: '#4E5942', tones: ['#3A4231', '#687659', '#5A4A36', '#2F3528'], vein: '#23241A', veins: 10, bark: true },
};
/** The same skin in greys, for the relief: veins stand out, cracks sink in. */
const reliefOf = (k: Skin): Skin => ({ base: '#808080', tones: ['#5E5E5E', '#A2A2A2', '#707070'], vein: k.bark ? '#1E1E1E' : '#D0D0D0', veins: k.veins, bark: k.bark });

function paintSkin(g: G, w: number, h: number, seed: number, k: Skin): void {
  const r = rng(seed);
  g.fillStyle = k.base;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 170; i++) {
    const x = r() * w;
    const y = r() * h;
    const rad = 10 + r() * 0.14 * w;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, k.tones[i % k.tones.length]);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.08 + r() * 0.2;
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.lineCap = 'round';
  g.strokeStyle = k.vein;
  const walk = (x: number, y: number, a: number, steps: number, lw: number, depth: number): void => {
    for (let j = 0; j < steps; j++) {
      const nx = x + Math.cos(a) * 7;
      const ny = y + Math.sin(a) * 7;
      g.lineWidth = Math.max(0.6, lw * (1 - j / (steps * 1.3)));
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      x = nx;
      y = ny;
      a += (r() - 0.5) * 0.9;
      if (depth > 0 && r() < 0.09) walk(x, y, a + (r() > 0.5 ? 0.8 : -0.8), Math.floor(steps * 0.5), lw * 0.7, depth - 1);
    }
  };
  for (let i = 0; i < k.veins; i++) {
    g.globalAlpha = 0.25 + r() * 0.35;
    walk(r() * w, r() * h, k.bark ? PI / 2 + (r() - 0.5) * 0.3 : r() * PI * 2, 26 + Math.floor(r() * 30), 1 + r() * 1.8, 2);
  }
  if (k.bark) {
    // Long cracks down the bark, a lighter edge beside each.
    for (let i = 0; i < 80; i++) {
      let x = r() * w;
      let y = r() * h;
      const len = 8 + Math.floor(r() * 26);
      const lw = 1.2 + r() * 3.2;
      for (let j = 0; j < len; j++) {
        const nx = x + (r() - 0.5) * 5;
        const ny = y + 8;
        g.globalAlpha = 0.55;
        g.strokeStyle = k.vein;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        g.globalAlpha = 0.18;
        g.strokeStyle = k.tones[1];
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x + lw, y);
        g.lineTo(nx + lw, ny);
        g.stroke();
        x = nx;
        y = ny;
      }
    }
  }
  for (let i = 0; i < 2200; i++) {
    g.globalAlpha = 0.04 + r() * 0.09;
    g.fillStyle = r() > 0.5 ? '#000' : '#fff';
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  g.globalAlpha = 1;
}

/** Thin cracks of light, for skin that glows from inside. */
function paintCracks(g: G, w: number, h: number, seed: number, color: string, n: number): void {
  const r = rng(seed);
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 7;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    let x = r() * w;
    let y = r() * h;
    let a = PI / 2 + (r() - 0.5) * 1.2;
    const steps = 6 + Math.floor(r() * 12);
    for (let j = 0; j < steps; j++) {
      const nx = x + Math.cos(a) * 9;
      const ny = y + Math.sin(a) * 9;
      g.lineWidth = 0.8 + 1.6 * (1 - j / steps);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      x = nx;
      y = ny;
      a += (r() - 0.5) * 1.3;
    }
  }
  g.shadowBlur = 0;
}

const HW = 1024;
const HH = 512;
/** Where a direction from the middle of the head lands on the head's picture (the face is in the middle of it). */
function facePx(x: number, y: number, z: number): [number, number] {
  const l = Math.hypot(x, y, z) || 1;
  let ph = Math.atan2(z, -x) + PI / 2;
  ph = ((ph % (PI * 2)) + PI * 2) % (PI * 2);
  return [(ph / (PI * 2)) * HW, (Math.acos(y / l) / PI) * HH];
}

/** The face, painted over the skin: what is dark round the eyes, what runs from them, the mouth. */
function paintFace(g: G, kind: ThingKind, c: Cfg, glow: boolean): void {
  const r = rng(kind.length * 31 + 5);
  const sock = c.sock;
  const eyes = [-1, 1].map((sx) => facePx(sx * sock.x, sock.y, sock.z));
  const Rpx = (sock.R / (PI * 2)) * HW;
  const cutY = (Math.acos(c.cut) / PI) * HH;
  const m0 = HW / 2 - (c.mouthA / (PI * 2)) * HW;
  const m1 = HW / 2 + (c.mouthA / (PI * 2)) * HW;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (glow) {
    // Only what glows: cracks running out of the eyes, and the line of the mouth.
    g.fillStyle = '#000';
    g.fillRect(0, 0, HW, HH);
    const color = kind === 'giant' ? '#FF8A22' : '#A9C8FF';
    g.strokeStyle = color;
    g.shadowColor = color;
    g.shadowBlur = 8;
    for (const [ex, ey] of eyes) {
      for (let i = 0; i < 11; i++) {
        let a = (i / 11) * PI * 2 + r();
        let x = ex + Math.cos(a) * Rpx * 0.9;
        let y = ey + Math.sin(a) * Rpx * 0.9;
        const steps = 3 + Math.floor(r() * 7);
        for (let j = 0; j < steps; j++) {
          const nx = x + Math.cos(a) * 8;
          const ny = y + Math.sin(a) * 8;
          g.lineWidth = 2.2 * (1 - j / steps) + 0.5;
          g.globalAlpha = 0.9 * (1 - j / (steps + 1));
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(nx, ny);
          g.stroke();
          x = nx;
          y = ny;
          a += (r() - 0.5) * 1.1;
        }
      }
    }
    // The mouth: a jagged line, like teeth seen through a slit.
    g.globalAlpha = kind === 'giant' ? 0.9 : 0.75;
    g.lineWidth = kind === 'giant' ? 3 : 2;
    g.beginPath();
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const x = m0 + ((m1 - m0) * i) / n;
      const edge = Math.sin((i / n) * PI);
      const y = cutY + (i % 2 ? -1 : 1) * 5 * edge - 10 * (1 - edge);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
    g.shadowBlur = 0;
    g.globalAlpha = 1;
    return;
  }
  paintSkin(g, HW, HH, kind.length * 17 + 3, SKIN[kind]);
  // Dark round the eyes: the sockets are deep.
  for (const [ex, ey] of eyes) {
    const rad = Rpx * (kind === 'pale' ? 1.55 : 1.7);
    const gr = g.createRadialGradient(ex, ey, Rpx * 0.3, ex, ey, rad);
    gr.addColorStop(0, kind === 'grin' ? 'rgba(20,6,14,0.95)' : 'rgba(0,0,0,0.92)');
    gr.addColorStop(0.62, kind === 'pale' ? 'rgba(52,44,58,0.42)' : 'rgba(0,0,0,0.4)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(ex - rad, ey - rad, rad * 2, rad * 2);
  }
  if (kind === 'pale') {
    // It weeps black: thick streaks out of each socket, down the cheeks, over the jaw and on down the chin.
    for (const [ex, ey] of eyes) {
      for (const [dx, len, w0] of [[-0.45, 150, 7], [-0.1, 235, 11], [0.3, 190, 8], [0.6, 105, 5], [0.05, 70, 14]] as const) {
        const x = ex + dx * Rpx;
        const y = ey + Rpx * 0.35;
        const steps = Math.floor(len / 6);
        for (let pass = 0; pass < 2; pass++) {
          let px = x;
          let py = y;
          const rr = rng(Math.floor(ex + dx * 50 + len));
          for (let j = 0; j < steps; j++) {
            const nx = px + (rr() - 0.5) * 3.4;
            const ny = py + 6;
            g.strokeStyle = pass ? '#040405' : '#3A3540';
            g.globalAlpha = pass ? 0.95 : 0.3;
            g.lineWidth = (pass ? 1 : 2.3) * (w0 * (1 - (j / steps) * 0.72) + 1);
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(nx, ny);
            g.stroke();
            px = nx;
            py = ny;
          }
          if (pass) {
            g.fillStyle = '#040405';
            g.beginPath();
            g.arc(px, py + 2, w0 * 0.42 + 1.5, 0, PI * 2);
            g.fill();
          }
        }
      }
    }
    g.globalAlpha = 1;
    // No nose: two slits.
    for (const sx of [-1, 1]) {
      const [nx, ny] = facePx(sx * 0.055, -0.13, 1);
      g.fillStyle = '#0B090C';
      g.beginPath();
      g.ellipse(nx, ny, 3.5, 10, sx * 0.25, 0, PI * 2);
      g.fill();
    }
    // The mouth: a thin black line that runs on too far and turns up at the ends.
    g.strokeStyle = '#070607';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(m0 - 26, cutY - 30);
    g.quadraticCurveTo(m0 - 8, cutY - 2, m0 + 16, cutY);
    g.lineTo(m1 - 16, cutY);
    g.quadraticCurveTo(m1 + 8, cutY - 2, m1 + 26, cutY - 30);
    g.stroke();
    // Blue veins at the temples.
    g.strokeStyle = '#6F7F9C';
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        let [x, y] = facePx(sx * 0.85, 0.5 - i * 0.07, 0.35);
        let a = -PI / 2 + sx * 0.5 + (r() - 0.5);
        for (let j = 0; j < 11; j++) {
          const nx = x + Math.cos(a) * 6;
          const ny = y + Math.sin(a) * 6;
          g.globalAlpha = 0.5;
          g.lineWidth = 1.6 * (1 - j / 12) + 0.4;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(nx, ny);
          g.stroke();
          x = nx;
          y = ny;
          a += (r() - 0.5) * 0.9;
        }
      }
    }
    g.globalAlpha = 1;
  } else if (kind === 'grin') {
    // No lips: wet red gums along the whole grin, and the skin pulled tight above and below it.
    for (const side of [-1, 1]) {
      const gr = g.createLinearGradient(0, cutY, 0, cutY + side * 26);
      gr.addColorStop(0, '#2A0508');
      gr.addColorStop(0.45, '#6A1218');
      gr.addColorStop(1, 'rgba(90,30,40,0)');
      g.fillStyle = gr;
      g.fillRect(m0 - 8, Math.min(cutY, cutY + side * 26), m1 - m0 + 16, 26);
    }
    g.strokeStyle = '#2C1F2A';
    for (let i = 0; i < 120; i++) {
      const x = m0 + r() * (m1 - m0);
      const side = r() > 0.5 ? 1 : -1;
      const y = cutY + side * (22 + r() * 8);
      g.globalAlpha = 0.25 + r() * 0.3;
      g.lineWidth = 0.8 + r() * 1.2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 8, y + side * (14 + r() * 40));
      g.stroke();
    }
    g.globalAlpha = 1;
  } else if (kind === 'giant') {
    // Moss over the top of the head, a black gash for the mouth.
    for (let i = 0; i < 60; i++) {
      const x = r() * HW;
      const y = r() * HH * 0.3;
      const rad = 14 + r() * 40;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, i % 3 ? '#5F7F3F' : '#7C9A4E');
      gr.addColorStop(1, 'rgba(95,127,63,0)');
      g.globalAlpha = 0.5 + r() * 0.4;
      g.fillStyle = gr;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#0C0D08';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(m0, cutY - 8);
    g.lineTo(m1, cutY - 8);
    g.stroke();
  }
}

/** Soft light for the eyes. */
function glowTex(): THREE.CanvasTexture {
  const t = tex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.14, 'rgba(255,255,255,0.75)');
    gr.addColorStop(0.36, 'rgba(255,255,255,0.22)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.05)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** A rag: solid at the top, torn to nothing at the bottom. */
function ragTex(seed: number): THREE.CanvasTexture {
  const t = tex(64, 256, (g) => {
    const r = rng(seed);
    g.clearRect(0, 0, 64, 256);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(4, 0);
    g.lineTo(60, 0);
    let y = 0;
    let x = 60;
    while (y < 250) {
      y += 10 + r() * 22;
      x = 64 - (y / 256) * 20 - r() * 14;
      g.lineTo(x, Math.min(256, y));
    }
    g.lineTo(32 + (r() - 0.5) * 20, 256);
    while (y > 6) {
      y -= 10 + r() * 22;
      x = (y / 256) * 20 + r() * 14;
      g.lineTo(x, Math.max(0, y));
    }
    g.closePath();
    g.fill();
    // Holes, and thinner towards the hem.
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {
      g.globalAlpha = 0.9;
      g.beginPath();
      g.ellipse(8 + r() * 48, 90 + r() * 150, 2 + r() * 5, 6 + r() * 20, 0, 0, PI * 2);
      g.fill();
    }
    const fade = g.createLinearGradient(0, 110, 0, 256);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,0.75)');
    g.globalAlpha = 1;
    g.fillStyle = fade;
    g.fillRect(0, 110, 64, 146);
    g.globalCompositeOperation = 'source-over';
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ── Building ────────────────────────────────────────────────────────────────
type Bag = THREE.BufferGeometry[];
type V = [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, 1);

function put(bag: Bag, g: THREE.BufferGeometry, pos: V = [0, 0, 0], rot: V | null = null, scale: V | null = null): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))),
    new THREE.Vector3(...(scale ?? [1, 1, 1])),
  );
  g.applyMatrix4(m);
  bag.push(g);
}
/** A tapered piece from a to b. */
function rod(bag: Bag, a: V, b: V, ra: number, rb: number, seg = 8): void {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const len = A.distanceTo(B) || 0.001;
  const g = new THREE.CylinderGeometry(rb, ra, len, seg, 1);
  const m = new THREE.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()), new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  bag.push(g);
}
function seal(bag: Bag, mat: THREE.Material, parent: THREE.Object3D, shadow = true): THREE.Mesh | null {
  if (!bag.length) return null;
  const mesh = new THREE.Mesh(mergeGeometries(bag, false), mat);
  for (const g of bag) g.dispose();
  bag.length = 0;
  mesh.castShadow = shadow;
  parent.add(mesh);
  return mesh;
}
/** A limb piece hanging down from where it is put: this wide at the top, that wide at the bottom. */
const hang = (top: number, bottom: number, len: number, seg = 12): THREE.BufferGeometry => new THREE.CylinderGeometry(top, bottom, len, seg, 1).translate(0, -len / 2, 0);
const ball = (r: number, w = 14, h = 10): THREE.BufferGeometry => new THREE.SphereGeometry(r, w, h);

/** A cold light round the creature's edge, so its outline reads in the dark on a phone (the user, 2026-12-13, on a
 *  night story that went murky). Strength in rim.value, set every frame from the light (strong at night). */
function addRim(m: THREE.MeshStandardMaterial, rim: { value: number }): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.rimK = rim;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform float rimK;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); totalEmissiveRadiance += vec3(0.5, 0.64, 1.0) * rimK * pow(fr, 5.0); }');
  };
  m.customProgramCacheKey = () => 'thing-rim';
}

export function buildThing(scene: THREE.Scene, kind: ThingKind): Thing {
  const c = CFG[kind];
  const r = rng(kind.length * 13 + kind.charCodeAt(0));
  const look = SKIN[kind];
  const skinMap = tex(512, 512, (g) => paintSkin(g, 512, 512, kind.length * 7 + 1, look));
  const relief = tex(512, 512, (g) => paintSkin(g, 512, 512, kind.length * 7 + 1, reliefOf(look)), false);
  const skin = new THREE.MeshStandardMaterial({ map: skinMap, bumpMap: relief, bumpScale: kind === 'giant' ? 3 : 1.4, roughness: c.rough });
  if (kind === 'giant') {
    // Embers in the cracks of the bark.
    skin.emissiveMap = tex(512, 512, (g) => paintCracks(g, 512, 512, 41, '#FF7A1C', 11));
    skin.emissive = new THREE.Color('#FFFFFF');
    skin.emissiveIntensity = 1.5;
  } else if (kind === 'shade') {
    skin.emissive = new THREE.Color('#0C1024');
  }
  const headSkin = new THREE.MeshStandardMaterial({ map: tex(HW, HH, (g) => paintFace(g, kind, c, false)), bumpMap: relief, bumpScale: kind === 'giant' ? 3 : 1.2, roughness: c.rough });
  const rim = { value: 0 };
  addRim(skin, rim);
  addRim(headSkin, rim);
  if (kind === 'giant' || kind === 'shade') {
    headSkin.emissiveMap = tex(HW, HH, (g) => paintFace(g, kind, c, true));
    headSkin.emissive = new THREE.Color('#FFFFFF');
    headSkin.emissiveIntensity = kind === 'giant' ? 1.8 : 1.5;
  }
  const nail = new THREE.MeshStandardMaterial({ color: kind === 'pale' ? '#1B181C' : kind === 'giant' ? '#2B241A' : '#08080B', roughness: 0.45 });
  const hole = new THREE.MeshBasicMaterial({ color: '#020203' });
  const eyeMat = new THREE.MeshBasicMaterial({ color: c.eye, fog: false });
  // The inside of the mouth: black, raw red, or lit from within.
  const gum =
    kind === 'shade'
      ? new THREE.MeshBasicMaterial({ color: '#DCE9FF', fog: false })
      : kind === 'giant'
        ? new THREE.MeshBasicMaterial({ color: '#FF8A1E', fog: false })
        : new THREE.MeshStandardMaterial({ color: kind === 'grin' ? '#3A0A0E' : '#0A0607', roughness: 0.35 });
  const toothTex = tex(4, 64, (g) => {
    const gr = g.createLinearGradient(0, 64, 0, 0);
    const [root, tip] = kind === 'pale' ? ['#6B5A3E', '#E9E2CC'] : kind === 'giant' ? ['#3E3A30', '#B8B2A0'] : ['#5C4322', '#F1E7C6'];
    gr.addColorStop(0, root);
    gr.addColorStop(0.45, tip);
    gr.addColorStop(1, '#FFFFFF');
    g.fillStyle = gr;
    g.fillRect(0, 0, 4, 64);
  });
  const tooth = kind === 'shade' ? new THREE.MeshBasicMaterial({ color: '#020204' }) : new THREE.MeshStandardMaterial({ map: toothTex, roughness: 0.3 });

  const bag: Bag = [];
  const claws: Bag = [];
  const root = new THREE.Group();
  root.scale.setScalar(c.S);
  const hips = new THREE.Group();
  hips.position.y = c.leg;
  root.add(hips);
  const T = c.torso;
  const w = c.sw;
  const th = c.thick;

  // Legs: a thigh, a knee, a shin, a long foot with three claws.
  const thigh = c.leg * 0.5;
  const shin = c.leg * 0.5 - th * 0.5;
  const legs = [-1, 1].map((sx) => {
    const hip = new THREE.Group();
    hip.position.x = sx * w * 0.5;
    hips.add(hip);
    put(bag, ball(th * 1.3));
    put(bag, hang(th * 1.15, th * 0.78, thigh));
    seal(bag, skin, hip);
    const knee = new THREE.Group();
    knee.position.y = -thigh;
    hip.add(knee);
    put(bag, ball(th * 1.0));
    put(bag, hang(th * 0.78, th * 0.5, shin));
    put(bag, ball(th * 0.62), [0, -shin, 0]);
    put(bag, ball(1, 12, 8), [0, -shin - th * 0.15, th * 1.2], null, [th * 1.1, th * 0.5, th * 2.3]);
    seal(bag, skin, knee);
    for (let i = -1; i <= 1; i++) put(claws, new THREE.ConeGeometry(th * 0.3, th * 1.5, 6), [i * th * 0.7, -shin - th * 0.3, th * 3.5], [PI / 2 - 0.15, 0, -i * 0.2]);
    seal(claws, nail, knee);
    return { hip, knee };
  });

  // The body: a pelvis, a waist drawn in, a chest, and what shows through the skin.
  const spine = new THREE.Group();
  hips.add(spine);
  put(bag, ball(1, 18, 12), [0, 0, 0], null, [w * 0.82, w * 0.5, w * 0.56]);
  put(bag, hang(w * 0.36, w * 0.56, T * 0.3, 16), [0, T * 0.3, 0], null, [1, 1, c.depth]);
  put(bag, hang(w * 0.82, w * 0.36, T * 0.36, 16), [0, T * 0.66, 0], null, [1, 1, c.depth]);
  put(bag, ball(1, 20, 14), [0, T * 0.72, 0], null, [w * 0.88, T * 0.3, w * 0.88 * c.depth]);
  put(bag, ball(1, 16, 10), [0, T * 0.92, 0], null, [w * 1.04, th * 1.3, w * 0.5 * c.depth + th * 0.4]);
  if (c.ribs) {
    for (let k = 0; k < 6; k++) {
      const R = w * (0.5 + 0.36 * Math.min(1, k / 3.2));
      put(bag, new THREE.TorusGeometry(R * (1 + 0.04 * s(k * 2.3)), th * (kind === 'grin' ? 0.17 : 0.3), 6, 22, PI), [0, T * (0.47 + k * 0.074), 0], [PI / 2 + 0.17, 0, 0], [1.02, c.depth * 1.1, 1]);
    }
  }
  for (let i = 0; i < 10; i++) {
    const zb = -w * (0.44 + 0.34 * Math.min(1, Math.max(0, (i - 2) / 4))) * c.depth;
    if (kind === 'grin' && i > 2) put(bag, new THREE.ConeGeometry(th * 0.62, th * (2.2 + 1.6 * s((i - 2) * 0.45)), 6), [0, T * (0.05 + i * 0.097), zb - th * 0.9], [-PI / 2 + 0.55, 0, 0]);
    else put(bag, ball(th * 0.5, 8, 6), [0, T * (0.05 + i * 0.097), zb]);
  }
  for (const sx of [-1, 1]) rod(bag, [0, T * 0.9, w * 0.4 * c.depth], [sx * w * 0.98, T * 0.93, 0], th * 0.32, th * 0.4);
  if (kind === 'grin') put(bag, ball(1, 16, 10), [0, T * 0.78, -w * 0.4], null, [w * 0.78, T * 0.24, w * 0.52]);
  seal(bag, skin, spine);

  // Arms: a shoulder, an elbow, a hand with four long jointed fingers and a thumb, a claw on each.
  const A = c.arm;
  const F = c.finger;
  const arms = [-1, 1].map((sx) => {
    const sh = new THREE.Group();
    sh.position.set(sx * w, T * 0.9, 0);
    spine.add(sh);
    put(bag, ball(th * 1.4));
    put(bag, hang(th, th * 0.72, A));
    seal(bag, skin, sh);
    const el = new THREE.Group();
    el.position.y = -A;
    sh.add(el);
    put(bag, ball(th * 0.88));
    put(bag, hang(th * 0.74, th * 0.48, A));
    put(bag, ball(th * 0.58), [0, -A, 0]);
    const pw = th * 1.2;
    put(bag, ball(1, 12, 8), [0, -A - th * 1.1, 0], null, [pw, th * 1.35, th * 0.5]);
    seal(bag, skin, el);
    const fingers: Thing['arms'][number]['fingers'] = [];
    const finger = (x: number, y: number, z: number, fan: number, len: number, thumb: boolean): void => {
      const a = new THREE.Group();
      a.position.set(x, y, z);
      if (thumb) a.rotation.y = sx * 0.5;
      el.add(a);
      put(bag, ball(th * 0.33, 8, 6));
      put(bag, hang(th * 0.3, th * 0.24, len, 7));
      seal(bag, skin, a);
      const b = new THREE.Group();
      b.position.y = -len;
      a.add(b);
      put(bag, ball(th * 0.27, 8, 6));
      put(bag, hang(th * 0.24, th * 0.14, len * 0.85, 7));
      seal(bag, skin, b);
      put(claws, new THREE.ConeGeometry(th * 0.17, len * 0.7, 6), [0, -len * 0.85 - len * 0.3, 0], [PI, 0, 0]);
      seal(claws, nail, b);
      fingers.push({ a, b, fan });
    };
    for (let i = 0; i < 4; i++) finger(((i - 1.5) / 1.5) * pw * 0.8, -A - th * 2.1, 0, (i - 1.5) * 0.11, F * (i === 0 || i === 3 ? 0.86 : 1), false);
    finger(-sx * pw * 0.2, -A - th * 0.9, th * 0.5, -sx * 0.5, F * 0.7, true);
    return { sh, el, fingers };
  });

  // Neck and head.
  const neck = new THREE.Group();
  neck.position.y = T * 0.97;
  spine.add(neck);
  put(bag, new THREE.CylinderGeometry(c.neckR * 0.82, c.neckR, c.neck + c.headR * 0.3, 10), [0, c.neck / 2, 0]);
  if (kind === 'pale') for (let i = 0; i < 5; i++) put(bag, ball(c.neckR * 0.55, 8, 6), [0, c.neck * (0.08 + i * 0.2), -c.neckR * 0.8]);
  seal(bag, skin, neck);
  const head = new THREE.Group();
  head.position.set(0, c.neck + c.headR * c.hy[1] * 0.72, c.headR * 0.12);
  neck.add(head);

  const warp = (v: THREE.Vector3): THREE.Vector3 => {
    const t = v.y < 0 ? -v.y : 0;
    v.x *= c.hx * (1 - c.taper * t);
    v.z *= c.hz * (1 - c.taper * 0.45 * t);
    v.y *= v.y > 0 ? c.hy[0] : c.hy[1];
    return v.multiplyScalar(c.headR);
  };
  const rho = Math.sqrt(1 - c.cut * c.cut);
  const sockets = [-1, 1].map((sx) => new THREE.Vector3(sx * c.sock.x, c.sock.y, c.sock.z).normalize());
  const browY = sockets[0].y + Math.sin(c.sock.R) * 0.98;
  const bumps = [-1, 1].flatMap((sx) => [
    // Cheekbones out, cheeks in.
    { d: new THREE.Vector3(sx * (c.sock.x + 0.3), c.sock.y - 0.4, c.sock.z - 0.12).normalize(), R: 0.3, k: 0.05 },
    { d: new THREE.Vector3(sx * 0.52, -0.42, 0.74).normalize(), R: 0.36, k: -c.hollow },
  ]);
  /** The skull above the mouth, or the jaw below it: one head cut in two along the mouth. */
  const half = (top: boolean): THREE.BufferGeometry => {
    const g = new THREE.SphereGeometry(1, 72, 48, -PI / 2);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    const d = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      d.copy(v).normalize();
      if (top ? v.y < c.cut : v.y > c.cut) {
        // The roof (or the floor) of the mouth.
        const f = top ? (v.y + 1) / (c.cut + 1) : (1 - v.y) / (1 - c.cut);
        const r0 = Math.hypot(v.x, v.z) || 1e-6;
        const r1 = rho * 0.995 * f;
        v.set((v.x * r1) / r0, c.cut, (v.z * r1) / r0);
      } else {
        let k = 1;
        for (const e of sockets) {
          const ang = d.angleTo(e);
          if (ang < c.sock.R) k -= c.sock.depth * Math.cos((ang / c.sock.R) * (PI / 2)) ** 2;
        }
        if (d.z > 0.15) {
          const ax = Math.abs(d.x);
          const side = ax < 0.45 ? 1 : ax > 0.85 ? 0 : (0.85 - ax) / 0.4;
          k += c.brow * Math.exp(-(((d.y - browY) / 0.075) ** 2)) * side;
        }
        for (const b of bumps) {
          const ang = d.angleTo(b.d);
          if (ang < b.R) k += b.k * Math.cos((ang / b.R) * (PI / 2)) ** 2;
        }
        v.copy(d).multiplyScalar(k);
      }
      warp(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  };
  /** The flat of the mouth, in the colour of its inside. */
  const mouthFlat = (top: boolean): THREE.BufferGeometry => {
    const g = new THREE.CircleGeometry(rho * 0.985, 40);
    g.rotateX(top ? PI / 2 : -PI / 2);
    g.translate(0, c.cut + (top ? -0.012 : 0.012), 0);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      warp(v.fromBufferAttribute(p, i));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  };
  /** A row of teeth along the edge of the mouth. */
  const teethRow = (top: boolean, n: number, inset: number, len: number): THREE.BufferGeometry | null => {
    const list: Bag = [];
    const v = new THREE.Vector3();
    for (let j = 0; j < n; j++) {
      const a = -c.mouthA + ((j + (top ? 0.5 : 0)) / n) * 2 * c.mouthA;
      warp(v.set(Math.sin(a) * rho * inset, c.cut, Math.cos(a) * rho * inset));
      // Shorter at the corners of the mouth, never two the same.
      const L = len * c.headR * (0.5 + 0.5 * Math.cos((a / c.mouthA) * 1.2)) * (0.7 + 0.6 * r());
      const R = c.toothR * c.headR * (0.8 + 0.45 * r());
      const g = kind === 'giant' ? new THREE.CylinderGeometry(R * 0.5, R, L, 5) : new THREE.ConeGeometry(R, L, 5);
      put(list, g, [v.x, v.y + (top ? -1 : 1) * (L / 2 - 0.004 * c.headR), v.z], [(top ? PI : 0) + (r() - 0.5) * 0.3, r() * 3, (r() - 0.5) * 0.3]);
    }
    return list.length ? mergeGeometries(list, false) : null;
  };

  const teeth: THREE.Object3D[] = [];
  const skull = new THREE.Mesh(half(true), headSkin);
  skull.castShadow = true;
  head.add(skull, new THREE.Mesh(mouthFlat(true), gum));
  // The jaw hangs from a hinge at the back of the head.
  const hinge = warp(new THREE.Vector3(0, c.cut, -0.6));
  const jaw = new THREE.Group();
  jaw.position.copy(hinge);
  const jawIn = new THREE.Group();
  jawIn.position.copy(hinge).multiplyScalar(-1);
  jaw.add(jawIn);
  head.add(jaw);
  const chin = new THREE.Mesh(half(false), headSkin);
  chin.castShadow = true;
  jawIn.add(chin, new THREE.Mesh(mouthFlat(false), gum));
  for (let row = 0; row < c.rows; row++) {
    const inset = 0.95 - row * 0.2;
    const n = Math.round(c.teeth * (1 - row * 0.3));
    const len = c.toothLen * (1 - row * 0.25);
    for (const top of [true, false]) {
      const g = teethRow(top, top ? n : n - 1, top ? inset : inset - 0.05, len);
      if (!g) continue;
      const m = new THREE.Mesh(g, tooth);
      (top ? head : jawIn).add(m);
      teeth.push(m);
    }
  }
  // The dark at the back of the mouth: whatever the jaw uncovers when it drops is this, never the sky behind it.
  const throat = new THREE.Mesh(ball(1, 18, 12), kind === 'shade' || kind === 'giant' ? gum : new THREE.MeshBasicMaterial({ color: kind === 'grin' ? '#160204' : '#020203' }));
  const tc = warp(new THREE.Vector3(0, c.cut, -0.06));
  throat.position.copy(tc);
  throat.scale.set(c.hx * (1 - c.taper * Math.max(0, -c.cut)) * rho * 0.8 * c.headR, Math.min(c.hy[0], c.hy[1]) * 0.5 * c.headR, c.hz * rho * 0.8 * c.headR);
  head.add(throat);
  if (kind === 'grin') {
    // A dark tongue on the floor of the mouth.
    const tongue = new THREE.Mesh(ball(1, 14, 10), new THREE.MeshStandardMaterial({ color: '#2B070C', roughness: 0.3 }));
    tongue.scale.set(c.headR * 0.42, c.headR * 0.1, c.headR * 0.6);
    tongue.position.copy(warp(new THREE.Vector3(0, c.cut, 0.2))).y += c.headR * 0.04;
    jawIn.add(tongue);
  }

  // The eyes: a black hole in each socket, and in it what looks back.
  const halos: THREE.Sprite[] = [];
  const glow = glowTex();
  const at = (e: THREE.Vector3, k: number): THREE.Vector3 => warp(e.clone().multiplyScalar(k));
  sockets.forEach((e, i) => {
    const pit = new THREE.Mesh(ball(Math.sin(c.sock.R) * 0.9 * c.headR, 16, 12), hole);
    pit.scale.z = 0.35;
    pit.position.copy(at(e, 1 - c.sock.depth * 0.82));
    pit.quaternion.setFromUnitVectors(FWD, e);
    head.add(pit);
    if (!c.eyeR) return;
    const size = i === 0 ? c.uneven : 1;
    const eye = new THREE.Mesh(ball(c.eyeR * c.headR * size, 14, 10), eyeMat);
    eye.position.copy(at(e, 1 - c.sock.depth * 0.55));
    head.add(eye);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: c.haloColor, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    halo.position.copy(at(e, 1 + 0.26 * Math.min(1, c.halo)));
    halo.scale.setScalar(c.halo * c.headR * size);
    halo.userData.size = c.halo * c.headR * size;
    head.add(halo);
    halos.push(halo);
  });

  // What hangs from it and sways.
  const sway: Thing['sway'] = [];
  const dangle = (parent: THREE.Object3D, mesh: THREE.Object3D, pos: V, ry: number, amp: number, rx = 0): void => {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.rotation.set(rx, ry, 0);
    g.add(mesh);
    parent.add(g);
    sway.push({ g, k: r() * 9, amp, rx, rz: 0 });
  };
  if (kind === 'shade') {
    // Ragged black hangs from its shoulders, its arms, its waist and the back of its head.
    const rags = [0, 1, 2].map((i) => new THREE.MeshBasicMaterial({ color: '#030305', map: ragTex(60 + i * 7), transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, depthWrite: false }));
    const rag = (wd: number, len: number): THREE.Mesh => new THREE.Mesh(new THREE.PlaneGeometry(wd, len, 1, 4).translate(0, -len / 2, 0), rags[Math.floor(r() * 3)]);
    for (let i = 0; i < 13; i++) {
      const a = (50 + (i / 12) * 260) * (PI / 180);
      dangle(spine, rag(w * 0.62, T * 1.0 + c.leg * (0.25 + 0.45 * r())), [Math.sin(a) * w * 1.0, T * 0.93, Math.cos(a) * w * 0.62 * c.depth - 0.02], a, 0.07, 0.04);
    }
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * PI * 2 + 0.2;
      dangle(spine, rag(w * 0.5, c.leg * (0.5 + 0.38 * r())), [Math.sin(a) * w * 0.6, T * 0.06, Math.cos(a) * w * 0.4], a, 0.09, 0.05);
    }
    for (const arm of arms) {
      for (let i = 0; i < 5; i++) dangle(arm.el, rag(th * 3.2, A * (0.55 + 0.5 * r())), [0, -A * (0.05 + i * 0.17), 0], r() * PI * 2, 0.12);
      for (let i = 0; i < 2; i++) dangle(arm.sh, rag(th * 3.4, A * (0.6 + 0.4 * r())), [0, -A * (0.3 + i * 0.3), 0], r() * PI * 2, 0.1);
    }
    for (let i = 0; i < 7; i++) {
      const a = (110 + (i / 6) * 140) * (PI / 180);
      dangle(head, rag(c.headR * 0.6, c.headR * (2 + 1.6 * r())), [Math.sin(a) * c.headR * 0.7, c.headR * 0.5, Math.cos(a) * c.headR * 0.75], a, 0.1, 0.08);
    }
  } else if (kind === 'giant') {
    // Antlers of bare branches, moss on the shoulders and the back, vines off the arms, roots for a beard.
    const wood = new THREE.MeshStandardMaterial({ color: '#33281D', roughness: 0.95 });
    const moss = new THREE.MeshStandardMaterial({ color: '#63853F', roughness: 1 });
    const branch = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number): void => {
      const to = from.clone().addScaledVector(dir, len);
      rod(bag, [from.x, from.y, from.z], [to.x, to.y, to.z], rad, rad * 0.62, 6);
      if (depth <= 0) return;
      const bent = (k: number): THREE.Vector3 => dir.clone().add(new THREE.Vector3((r() - 0.5) * k, (r() - 0.2) * k * 0.6, (r() - 0.5) * k)).normalize();
      branch(to, bent(0.7), len * 0.72, rad * 0.62, depth - 1);
      branch(from.clone().addScaledVector(dir, len * (0.4 + 0.3 * r())), bent(1.5), len * 0.6, rad * 0.5, depth - 1);
    };
    for (const sx of [-1, 1]) branch(new THREE.Vector3(sx * c.headR * 0.5, c.headR * 0.62, -c.headR * 0.1), new THREE.Vector3(sx * 0.6, 1, -0.12).normalize(), c.headR * 1.9, c.headR * 0.17, 3);
    seal(bag, wood, head);
    const clump = (p: V, size: number): void => put(bag, new THREE.SphereGeometry(1, 7, 5), p, [r(), r() * 3, r()], [size * (0.8 + 0.5 * r()), size * 0.5, size * (0.8 + 0.5 * r())]);
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) clump([sx * w * (0.6 + 0.16 * i), T * (1.0 - 0.02 * i), (r() - 0.5) * w * 0.5], 0.75 + 0.5 * r());
      for (let i = 0; i < 3; i++) clump([sx * w * 0.5 * r(), T * (0.5 + 0.14 * i), -w * 0.62 * c.depth], 0.8 + 0.5 * r());
    }
    seal(bag, moss, spine);
    for (let i = 0; i < 4; i++) clump([(r() - 0.5) * c.headR * 1.3, c.headR * (0.78 + 0.1 * r()), (r() - 0.6) * c.headR], c.headR * 0.42);
    seal(bag, moss, head);
    const vine = (len: number): THREE.Mesh => new THREE.Mesh(hang(0.07, 0.03, len, 5), moss);
    for (const arm of arms) {
      for (let i = 0; i < 5; i++) dangle(arm.el, vine(1.2 + 2.2 * r()), [(r() - 0.5) * th, -A * (0.1 + 0.18 * i), -th * 0.4], 0, 0.14);
      for (let i = 0; i < 3; i++) dangle(arm.sh, vine(1.4 + 2 * r()), [(r() - 0.5) * th, -A * (0.2 + 0.25 * i), -th * 0.5], 0, 0.12);
    }
    for (let i = 0; i < 9; i++) {
      const a = ((i - 4) / 4) * 0.95;
      const p = warp(new THREE.Vector3(Math.sin(a) * 0.8, -0.86, Math.cos(a) * 0.62));
      dangle(jawIn, new THREE.Mesh(hang(0.11, 0.02, 1.0 + 1.5 * r(), 5), wood), [p.x, p.y, p.z], 0, 0.1);
    }
  }

  const headMid = new THREE.Object3D();
  head.add(headMid);
  root.visible = false;
  scene.add(root);
  return { kind, root, spine, neck, head, headMid, jaw, teeth, arms, legs, halos, sway, h: THING_HEIGHT[kind], rim };
}

// ── Moving ──────────────────────────────────────────────────────────────────
const ease = (x: number): number => {
  const k = x < 0 ? 0 : x > 1 ? 1 : x;
  return k * k * (3 - 2 * k);
};

/** How it holds itself in a move (without the small sways). */
function stance(kind: ThingKind, move: TownThingMove, u: number, dur: number): { y: number; bend: number; neckBend: number; reach: number; stride: number; open: number; scream: number } {
  const c = CFG[kind];
  const H = THING_HEIGHT[kind];
  let y = 0;
  let bend = c.hunch;
  let neckBend = -c.hunch * 0.8;
  let reach = 0;
  let stride = 0;
  let open = c.rest;
  let scream = 0;
  const wide = c.gape - c.rest;
  if (move === 'bend') {
    const k = ease(u / 0.9);
    bend += (1.02 - c.hunch * 0.6) * k;
    neckBend -= 0.62 * k;
    open += wide * 0.4 * k;
  } else if (move === 'reach') {
    const k = ease(u / 0.8);
    bend += 0.42 * k;
    neckBend -= 0.2 * k;
    reach = k;
    open += wide * 0.6 * k;
  } else if (move === 'scream') {
    const k = ease(u / 0.22);
    bend += 0.34 * k;
    neckBend -= 0.16 * k;
    open += wide * k;
    scream = k;
  } else if (move === 'walk') {
    stride = s(u * 2.3);
    open += wide * 0.12;
  } else if (move === 'rise') {
    y = -H * 1.02 * (1 - ease(u / Math.max(1, dur * 0.85)));
    open += wide * 0.25;
  } else if (move === 'sink') y = -H * 1.02 * ease(u / Math.max(1, dur * 0.9));
  else if (move === 'lift') {
    // Up and away: slow off the ground, then gone into the sky.
    const k = u / Math.max(1.5, dur);
    y = H * (0.5 * k + 2.2 * k * k);
  }
  return { y, bend, neckBend, reach, stride, open, scream };
}

/** Where its head is and which way the face looks, from where it stands: for a camera that wants the face. */
export function thingHead(p: Pick<ThingPose, 'kind' | 'move' | 'local' | 'dur'>): { fwd: number; up: number; r: number; pitch: number; open: number } {
  const c = CFG[p.kind];
  const st = stance(p.kind, p.move, p.local, p.dur);
  const L = c.neck + c.headR * c.hy[1] * 0.72;
  const a = st.bend + st.neckBend;
  return {
    fwd: (c.torso * 0.97 * Math.sin(st.bend) + L * Math.sin(a) + c.headR * 0.12 * Math.cos(a)) * c.S,
    up: (c.leg + c.torso * 0.97 * Math.cos(st.bend) + L * Math.cos(a)) * c.S + st.y,
    r: c.headR * c.S,
    // The middle of the open mouth, not the forehead.
    pitch: a + (st.open - c.rest) * (0.5 - c.lift),
    open: (st.open - c.rest) / Math.max(0.1, c.gape - c.rest),
  };
}

export function poseThing(th: Thing, f: ThingPose, t: number): void {
  const c = CFG[th.kind];
  const st = stance(th.kind, f.move, f.local, f.dur);
  const lively = th.kind === 'giant' ? 0.4 : 1;
  // A twitch of the head now and then: it is never quite still.
  const slot = Math.floor((t + 3) / 2.3);
  const dt = t - (slot * 2.3 - 3 + hash(slot * 1.9 + c.headR) * 1.7);
  const twitch = dt > 0 && dt < 0.16 ? s((dt / 0.16) * PI) * (hash(slot * 3.1 + 0.4) - 0.5) * 0.9 * lively : 0;
  const shake = st.scream * lively;
  const bend = st.bend + 0.02 * s(t * 0.8);
  th.root.visible = true;
  th.root.position.set(f.x + shake * 0.03 * s(t * 53), st.y + (f.y ?? 0) + (f.move === 'walk' ? 0.12 * Math.abs(st.stride) : 0), f.z);
  th.root.rotation.y = (f.yaw * PI) / 180;
  th.spine.rotation.set(bend, 0.03 * s(t * 0.6), 0.035 * s(t * 0.9));
  th.neck.rotation.set(st.neckBend, 0, twitch * 0.4);
  // The jaw: the grin chatters when it has nothing to do.
  const open = st.open + (th.kind === 'grin' && f.move === 'loom' ? 0.03 * s(t * 11) * (s(t * 0.9) > 0.3 ? 1 : 0) : 0) + shake * 0.03 * s(t * 39);
  th.head.rotation.set(0.05 * s(t * 0.7) - 0.12 * st.scream - Math.max(0, open - c.rest) * c.lift, 0.1 * s(t * 0.45) * (1 - st.scream), (th.kind === 'grin' ? 0.1 : 0.16) + 0.06 * s(t * 0.5) + twitch + shake * 0.05 * s(t * 47));
  th.jaw.rotation.x = Math.max(0, open);
  const show = c.rest > 0.05 || open > 0.05;
  for (const m of th.teeth) m.visible = show;
  for (const h of th.halos) h.scale.setScalar((h.userData.size as number) * (1 + 0.07 * s(t * 3.1 + h.position.x * 9) + 0.5 * st.scream + 0.3 * ((open - c.rest) / Math.max(0.1, c.gape - c.rest))));
  th.legs.forEach((leg, i) => {
    const hip = (i ? -1 : 1) * st.stride * 0.32;
    leg.hip.rotation.set(hip - 0.5 * Math.abs(st.stride) * 0.2, 0, 0);
    leg.knee.rotation.set(0.3 * Math.abs(st.stride) + Math.max(0, hip) * 0.9, 0, 0);
  });
  th.arms.forEach((a, i) => {
    const sx = i ? 1 : -1;
    const swing = (i ? 1 : -1) * st.stride * 0.22;
    const up = i === 1 ? st.reach : 0;
    // The arms hang straight down however far it stoops; a scream throws them wide.
    a.sh.rotation.set(-bend * 0.85 + swing - 1.25 * up - 0.5 * st.scream + 0.04 * s(t * 0.7 + i), 0, sx * (0.1 + 0.03 * s(t * 0.9 + i) + 0.75 * st.scream));
    a.el.rotation.set(-0.16 - 0.2 * up - 0.7 * st.scream, 0, 0);
    a.fingers.forEach((fg, j) => {
      const curl = up ? 0.08 : 0.24 + 0.1 * s(t * 1.3 + i * 2 + j * 0.8) + 0.5 * st.scream;
      fg.a.rotation.x = -curl;
      fg.a.rotation.z = fg.fan * (1 + up * 1.6 + st.scream * 2);
      fg.b.rotation.x = -curl * 1.4;
    });
  });
  for (const w of th.sway) {
    w.g.rotation.x = w.rx + w.amp * s(t * 1.1 + w.k);
    w.g.rotation.z = w.amp * 0.8 * s(t * 0.8 + w.k * 1.7);
  }
}
