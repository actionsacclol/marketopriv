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
  /** How far in front of the feet the card is depth-tested (world units): the front of the body, see paintFlat. */
  push: { value: number };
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
  // The card stands through the middle of the body, so a seat back, a sofa or a booth cut through it (the user,
  // 2026-12-14: z overlap). It is tested for depth as if it stood at the front of the body instead: same place on
  // screen, same shadow (the depth material is not touched), only what covers what changes.
  const push = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPush = push;
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'uniform float uPush;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  {\n    float pz = min(mvPosition.z + uPush, -0.15);\n    vec4 pq = projectionMatrix * vec4(mvPosition.xy, pz, 1.0);\n    gl_Position.z = pq.z / pq.w * gl_Position.w;\n  }');
  };
  mat.customProgramCacheKey = () => 'flatcard-push';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), mat);
  mesh.customDepthMaterial = depth;
  aoSolid(mesh);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;
  return { mesh, mat, depth, canvas, ctx, tex, size, push };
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


/** A fine weave over cloth: specks and faint threads, one tile per canvas. */
const WEAVES = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();
function weaveFor(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (WEAVES.has(ctx)) return WEAVES.get(ctx) ?? null;
  const c = document.createElement('canvas');
  c.width = 40;
  c.height = 40;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 520; i++) {
    const h = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const r = h - Math.floor(h);
    const h2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const r2 = h2 - Math.floor(h2);
    g.fillStyle = i % 2 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)';
    g.fillRect(r * 40, r2 * 40, 1.4, 1.4);
  }
  g.strokeStyle = 'rgba(0,0,0,0.035)';
  for (let y = 0.5; y < 40; y += 2.5) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(40, y);
    g.stroke();
  }
  const pat = ctx.createPattern(c, 'repeat');
  WEAVES.set(ctx, pat);
  return pat;
}

const shade = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
};
/** shade() as a #hex, for colours that are shaded again later. */
const hex6 = (hex: string, k: number): string => {
  const n = parseInt(hex.slice(1, 7), 16);
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('')}`;
};

/** Chainmail: rows of small rings (light on top, dark below), one tile per canvas, sized to the person. */
const MAILS = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();
function mailFor(ctx: CanvasRenderingContext2D, s: number): CanvasPattern | null {
  let pat = MAILS.get(ctx);
  if (pat === undefined) {
    const c = document.createElement('canvas');
    c.width = 12;
    c.height = 10;
    const g = c.getContext('2d')!;
    g.lineWidth = 1.3;
    for (const [x, y] of [[0, 0], [12, 0], [6, 5], [0, 10], [12, 10]]) {
      g.strokeStyle = 'rgba(0,0,0,0.4)';
      g.beginPath();
      g.arc(x, y + 0.7, 3.3, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.34)';
      g.beginPath();
      g.arc(x, y - 0.6, 3.1, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    }
    pat = ctx.createPattern(c, 'repeat');
    MAILS.set(ctx, pat);
  }
  if (pat && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scaleSelf(Math.max(0.5, s / 230)));
  return pat;
}

type Pt = [number, number];
const lp = (a: Pt, b: Pt, f: number): Pt => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];

/** The convex hull of some points (a robe or a cloak is the hull of the hips, knees, hem and shoulders it hangs from). */
function hullOf(ps: Pt[]): Pt[] {
  const a = ps.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  if (a.length < 3) return a;
  const cross = (o: Pt, p: Pt, q: Pt): number => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const lo: Pt[] = [];
  for (const p of a) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop();
    lo.push(p);
  }
  const up: Pt[] = [];
  for (let i = a.length - 1; i >= 0; i--) {
    const p = a[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop();
    up.push(p);
  }
  lo.pop();
  up.pop();
  return lo.concat(up);
}

/** A polygon with its corners rounded off (cloth, not cut paper). */
function roundPoly(ctx: CanvasRenderingContext2D, h: Pt[], rad: number): void {
  ctx.beginPath();
  const n = h.length;
  for (let i = 0; i < n; i++) {
    const v = h[i];
    const a = h[(i + n - 1) % n];
    const b = h[(i + 1) % n];
    const da = Math.hypot(a[0] - v[0], a[1] - v[1]) || 1;
    const db = Math.hypot(b[0] - v[0], b[1] - v[1]) || 1;
    const ra = Math.min(rad, da / 2);
    const rb = Math.min(rad, db / 2);
    const x1 = v[0] + ((a[0] - v[0]) / da) * ra;
    const y1 = v[1] + ((a[1] - v[1]) / da) * ra;
    if (i === 0) ctx.moveTo(x1, y1);
    else ctx.lineTo(x1, y1);
    ctx.quadraticCurveTo(v[0], v[1], v[0] + ((b[0] - v[0]) / db) * rb, v[1] + ((b[1] - v[1]) / db) * rb);
  }
  ctx.closePath();
}

/** Clothes of the past (2026-12-14): the names in shared/town.ts PERIOD_ITEMS. */
const PERIODS = ['toga', 'legionary', 'hoplite', 'pharaoh', 'egyptian', 'caveman', 'knight', 'peasant', 'noble', 'monk', 'viking', 'samurai', 'kimono', 'hanfu', 'desert', 'pirate', 'colonial', 'musketeer', 'cowboy', 'pioneer', 'gentleman', 'lady', 'dress'] as const;
type Period = (typeof PERIODS)[number];

/** A skirt, a robe, a tunic's lower half or a coat's tails: painted over the legs from the hips down. */
interface Robe {
  color: string;
  /** How far down the legs: 0.5 = the knees, 1 = the ankles (the feet show under the hem). */
  len: number;
  /** How much wider than the hips the hem gets. */
  flare: number;
  /** A band of colour along the hem. */
  trim: string | null;
  /** Open in front below the waist (a coat's tails): the legs show through. */
  open: boolean;
  /** What the cloth shows: folds, linen pleats, armour lames, mail rings, fur (spots and a ragged hem), puffed
   *  slashes, a surcoat's split, a wrapped robe's overlapping edge. */
  deco: 'folds' | 'pleats' | 'lames' | 'mail' | 'fur' | 'slash' | 'split' | 'wrap';
  /** A second colour the deco uses (a kilt's front panel, slashes, lacing, fur spots). */
  panel: string | null;
}

/** What someone wears, from the cast's items: uniforms, coats, caps and faces that say who they are. */
interface Outfit {
  coat: string | null;
  shirt: string;
  pants: string;
  belt: string | null;
  buttons: string | null;
  collar: string | null;
  hat:
    | 'none' | 'cap' | 'beanie' | 'crown' | 'tophat' | 'headphones' | 'helmet' | 'army' | 'peaked' | 'pilot' | 'bearskin' | 'nightcap' | 'hood' | 'conductor' | 'chef' | 'hardhat'
    | 'laurel' | 'galea' | 'corinth' | 'nemes' | 'headband' | 'mane' | 'bascinet' | 'cowl' | 'feathercap' | 'spangen' | 'kabuto' | 'keffiyeh' | 'tricorn' | 'cowboy' | 'straw' | 'bonnet';
  hatColor: string;
  glasses: boolean;
  goggles: boolean;
  mustache: boolean;
  beard: boolean;
  /** A small chin beard, or a shadow of stubble (2026-12-15). */
  goatee: boolean;
  stubble: boolean;
  /** Bands across a striped top, this colour. */
  stripes: string | null;
  /** Shorts: the legs bare from just above the knee. */
  shorts: boolean;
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
  /** Gloves over the hands (uniforms, work), and boots up the shin. */
  gloves: string | null;
  boots: string | null;
  // Clothes of the past (2026-12-14).
  /** Which outfit of the past (the drawing has a part for each), or null. */
  period: Period | null;
  /** The period part paints its own chest: no neckline, pocket or open coat from the everyday clothes. */
  ownFront: boolean;
  /** A second colour: a surcoat, a waistcoat, a sash, an obi, a bandana, braces, a fur, a cape. */
  accent: string | null;
  robes: Robe[];
  /** A cloak hanging from the shoulders to this far down the legs (0.5 = the knees). */
  cloak: { color: string; len: number } | null;
  /** The sleeves: whole, short (bare forearms) or none (bare arms). */
  arm: 'sleeve' | 'fore' | 'bare';
  /** Where a short sleeve ends: 0 the shoulder, 1 the elbow, 2 the hand. */
  sleeveEnd: number;
  /** The sleeves' own colour, when it is not the shirt's or the coat's. */
  sleeve: string | null;
  sleeveW: number;
  /** Wide hanging sleeves: 0 none, about 1 wide (a kimono), 1.7 very wide (a hanfu). */
  wide: number;
  /** A puff at the top of the sleeve, this colour. */
  puff: string | null;
  /** Chainmail rings on the sleeves and legs. */
  mail: boolean;
  /** Armour plates hanging over the upper arms (a samurai's sode). */
  sode: string | null;
  /** Bands on the upper arm and the wrist. */
  armband: string | null;
  /** A coat's turned-back cuff, a lace cuff or a wide sleeve's trim. */
  cuff: string | null;
  feet: 'shoe' | 'sandal' | 'bare' | 'tabi';
  shoe: string;
  greaves: string | null;
  stockings: string | null;
  /** Cloth wrapped round the shins. */
  wraps: string | null;
  /** Leg width (wide trousers). */
  legW: number;
  /** Where a boot starts on the shin: 0 the knee, 1 the ankle. */
  bootTop: number;
  eyepatch: boolean;
  /** A helmet's crest, front to back. */
  crest: string | null;
}

function hashOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Clothes of the past (2026-12-14, the user: clothes of the period for history stories). Plain colours only: no
 *  flags, insignia, emblems or sacred marks. The look's shirt and pants already carry the outfit's colours. */
function dressPeriod(o: Outfit, per: Period, look: TownLook): void {
  const l = look.look;
  const has = (i: string): boolean => look.items.includes(i);
  const shirt = l.shirt;
  const skin = l.skin;
  const h = hashOf(`${l.skin}|${l.hair}|${l.hairColor}|${l.shirt}|${l.pants}`);
  const robe = (color: string, len: number, flare: number, more: Partial<Robe> = {}): Robe => ({ color, len, flare, trim: null, open: false, deco: 'folds', panel: null, ...more });
  // The period's own hat, unless the cast gave a hat, a hood or a helmet (a crown stays a crown, except on a toga:
  // a laurel wreath, and on a pharaoh: the headcloth).
  const ownHat = l.hat !== 'none' || has('hood') || has('helmet') || (has('crown') && per !== 'toga' && per !== 'pharaoh');
  const hat = (name: Outfit['hat'], color: string): void => {
    if (ownHat) return;
    o.hat = name;
    o.hatColor = color;
  };
  o.period = per;
  o.ownFront = per !== 'cowboy' && per !== 'pioneer';
  switch (per) {
    case 'toga':
      Object.assign(o, { pants: skin, arm: 'fore', sleeveEnd: 0.8, feet: 'sandal' });
      o.robes = [robe(shirt, 0.84, 0.1, { trim: '#5A2370' })];
      if (has('crown') && l.hat === 'none') Object.assign(o, { hat: 'laurel', hatColor: '#4E8A3A' });
      break;
    case 'legionary':
      Object.assign(o, { pants: skin, arm: 'fore', sleeveEnd: 0.7, feet: 'sandal', greaves: '#AEB6BE', crest: '#B8282B' });
      o.robes = [robe(shirt, 0.46, 0.08)];
      hat('galea', '#AEB6BE');
      break;
    case 'hoplite':
      Object.assign(o, { pants: skin, arm: 'fore', sleeveEnd: 0.6, feet: 'sandal', greaves: '#C08A3E', crest: '#2F2522', cloak: { color: '#9C2B22', len: 0.62 } });
      o.robes = [robe(shirt, 0.4, 0.08)];
      hat('corinth', '#C08A3E');
      break;
    case 'pharaoh':
      Object.assign(o, { pants: skin, arm: 'bare', armband: '#E2B33C', feet: 'sandal' });
      o.robes = [robe(shirt, 0.5, 0.12, { deco: 'pleats', panel: '#E2B33C' })];
      hat('nemes', '#E2B33C');
      break;
    case 'egyptian':
      Object.assign(o, { pants: skin, arm: 'bare', feet: 'sandal', accent: '#2F6FB0' });
      o.robes = [robe(shirt, 1, 0.05, { deco: 'pleats' })];
      hat('headband', '#2F6FB0');
      break;
    case 'caveman':
      Object.assign(o, { pants: skin, arm: 'bare', feet: 'bare' });
      o.robes = [robe(shirt, 0.36, 0.12, { deco: 'fur', panel: hex6(shirt, -0.35) })];
      hat('mane', l.hair === 'none' ? '#3A2616' : l.hairColor);
      break;
    case 'knight': {
      const coats = ['#2F4A8A', '#8A2A2A', '#2F6B3A', '#E9E4D6', '#5A3A78', '#B8862E'];
      const sur = coats[h % coats.length];
      Object.assign(o, { accent: sur, mail: true, gloves: '#B8C0C8', boots: '#8E969F', bootTop: 0.55 });
      o.robes = [robe(shirt, 0.56, 0.06, { deco: 'mail' }), robe(sur, 0.5, 0.1, { deco: 'split' })];
      hat('bascinet', '#B4BCC4');
      break;
    }
    case 'peasant':
      Object.assign(o, { shoe: '#4A3826', accent: '#C8B07A' });
      o.robes = [robe(shirt, 0.34, 0.08)];
      hat('cowl', '#7A6243');
      break;
    case 'noble':
      Object.assign(o, { accent: '#1E1A22', puff: shirt, shoe: '#1E1A22', cuff: '#F2EEE4' });
      o.robes = [robe(hex6(shirt, -0.15), 0.2, 0.18, { deco: 'slash', panel: '#E2C36A' })];
      hat('feathercap', '#1E1A22');
      break;
    case 'monk':
      Object.assign(o, { wide: 0.7, feet: 'sandal', accent: '#D8C9A3' });
      o.robes = [robe(shirt, 1, 0.1)];
      hat('cowl', shirt);
      break;
    case 'viking':
      Object.assign(o, { accent: '#8A7A66', wraps: '#C8B898', shoe: '#4A3424', cloak: { color: '#4E3B2A', len: 0.5 } });
      o.robes = [robe(shirt, 0.38, 0.1, { trim: '#B5843A' })];
      hat('spangen', '#7D848C');
      break;
    case 'samurai':
      Object.assign(o, { sleeve: '#2A2730', sode: shirt, gloves: '#3A2A22', legW: 1.5, feet: 'tabi', accent: '#E6D7B0' });
      o.robes = [robe(shirt, 0.36, 0.16, { deco: 'lames', panel: '#E6D7B0' })];
      hat('kabuto', '#2A2226');
      break;
    case 'kimono':
      Object.assign(o, { wide: 1.3, feet: 'tabi', accent: '#D8B25A' });
      o.robes = [robe(shirt, 1, 0.03, { deco: 'wrap' })];
      break;
    case 'hanfu':
      Object.assign(o, { wide: 1.7, cuff: '#231C22', shoe: '#231C22', accent: '#E8D9B0' });
      o.robes = [robe(shirt, 1, 0.16, { deco: 'wrap', trim: '#231C22' })];
      break;
    case 'desert':
      Object.assign(o, { wide: 0.45, feet: 'sandal' });
      o.robes = [robe(shirt, 1, 0.1)];
      hat('keffiyeh', '#F4F0E6');
      break;
    case 'pirate':
      Object.assign(o, { sleeveW: 1.3, boots: '#1C1A1F', bootTop: 0.04, accent: '#B3262B', eyepatch: h % 3 === 0 });
      hat('tricorn', '#1C1A1F');
      break;
    case 'colonial':
      Object.assign(o, { coat: shirt, shirt: '#F4F2EC', accent: '#C9B27A', stockings: '#F4F2EC', shoe: '#1C1A1F', cuff: hex6(shirt, -0.25) });
      o.robes = [robe(shirt, 0.5, 0.14, { open: true })];
      hat('tricorn', '#1C1A1F');
      break;
    case 'musketeer':
      Object.assign(o, { coat: shirt, shirt: '#F4F2EC', accent: '#E6DFCF', boots: '#1C1A1F', bootTop: 0.0, cuff: hex6(shirt, -0.25) });
      o.robes = [robe(shirt, 0.48, 0.14, { open: true })];
      hat('tricorn', '#1C1A1F');
      break;
    case 'cowboy':
      Object.assign(o, { vest: '#4A3222', belt: '#3A2616', boots: '#6B4226', bootTop: 0.4, accent: '#B0262B' });
      hat('cowboy', '#7A5230');
      break;
    case 'pioneer':
      Object.assign(o, { arm: 'fore', sleeveEnd: 1.3, boots: '#3A2A1C', bootTop: 0.5, accent: '#3E2E22' });
      hat('straw', '#D9BE7A');
      break;
    case 'gentleman':
      Object.assign(o, { coat: shirt, shirt: '#F7F7F8', accent: '#6E5E4A', shoe: '#141416' });
      // A frock coat: skirts all round to the knee, the front edges meeting.
      o.robes = [robe(shirt, 0.52, 0.1, { deco: 'split' })];
      hat('tophat', '#1B1B20');
      break;
    case 'lady':
      Object.assign(o, { puff: shirt, accent: hex6(shirt, -0.3) });
      o.robes = [robe(shirt, 1, 0.34, { trim: hex6(shirt, -0.3) })];
      hat('bonnet', '#E9DFC9');
      break;
    case 'dress':
      Object.assign(o, { accent: hex6(shirt, -0.25) });
      o.robes = [robe(shirt, 1, 0.24)];
      break;
  }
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
    mustache: has('mustache') || l.beard === 'mustache' || l.beard === 'full' || l.beard === 'goatee',
    beard: has('beard') || l.beard === 'full',
    goatee: l.beard === 'goatee',
    stubble: l.beard === 'stubble',
    stripes: null,
    shorts: false,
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
    gloves: null,
    boots: null,
    period: null,
    ownFront: false,
    accent: null,
    robes: [],
    cloak: null,
    arm: 'sleeve',
    sleeveEnd: 0.75,
    sleeve: null,
    sleeveW: 1,
    wide: 0,
    puff: null,
    mail: false,
    sode: null,
    armband: null,
    cuff: null,
    feet: 'shoe',
    shoe: '#2A221D',
    greaves: null,
    stockings: null,
    wraps: null,
    legW: 1,
    bootTop: 0.5,
    eyepatch: false,
    crest: null,
  };
  // Everyday tops, shorts, skirts and shoes (2026-12-15, the same look the blocky people wear).
  if (l.top === 'jacket') o.coat = l.topColor;
  else if (l.top === 'vest') o.vest = l.topColor;
  else if (l.top === 'stripes') o.stripes = l.topColor;
  else if (l.top === 'polo') o.collar = hex6(l.shirt, 0.3);
  else if (l.top === 'hoodie') o.collar = hex6(l.shirt, -0.15);
  if (l.top === 'tee' || l.top === 'polo') Object.assign(o, { arm: 'fore', sleeveEnd: 0.55 });
  if (l.bottom === 'shorts') o.shorts = true;
  else if (l.bottom === 'skirt') {
    o.pants = l.skin;
    o.robes = [{ color: l.pants, len: 0.42, flare: 0.14, trim: null, open: false, deco: 'folds', panel: null }];
  }
  if (l.shoes) o.shoe = l.shoes;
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
  if (has('army') || has('officer') || has('pilot')) Object.assign(o, { gloves: '#6B4A2E', boots: '#2E241B' });
  if (has('worker')) Object.assign(o, { gloves: '#C9A13A', boots: '#3A2A1C' });
  if (has('police') || has('security') || has('guard')) o.boots = '#141416';
  if (has('helmet')) Object.assign(o, { hat: 'helmet', hatColor: '#D8452E' });
  if (has('nightcap')) o.hat = 'nightcap';
  if (has('hood')) o.hat = 'hood';
  if (has('crown')) o.hat = 'crown';
  const per = PERIODS.find((w) => has(w));
  if (per) dressPeriod(o, per, look);
  return o;
}

/** Hats that leave the hair on top showing (a wreath, a band, a hood down), and brimmed hats the hair shows under. */
const OPEN_HATS: ReadonlyArray<Outfit['hat']> = ['none', 'headphones', 'crown', 'laurel', 'headband', 'cowl', 'mane'];
const BRIM_HATS: ReadonlyArray<Outfit['hat']> = ['feathercap', 'tricorn', 'cowboy', 'straw'];
/** Headwear long hair does not hang out of. */
const HIDE_LONG: ReadonlyArray<Outfit['hat']> = ['hood', 'nemes', 'keffiyeh', 'bascinet', 'bonnet', 'kabuto', 'galea'];
/** Headwear that covers the ears. */
const EARLESS: ReadonlyArray<Outfit['hat']> = ['nemes', 'keffiyeh', 'bascinet', 'bonnet'];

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
  /** Talking, how open the mouth is this frame (0 = not talking). */
  talk?: number;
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
  // The front of the body (knees when sitting, the belly or the head when leaning), not the hands: a hug or a handshake
  // reaching into the other one must not pull a whole body in front of them.
  // Sitting (the thighs level): the town body has straight legs out in front, which from the front are no legs at all.
  // A 2.5D person bends them at the knee and hangs the shins down to the floor, in front of the seat's edge.
  const sitting = Math.abs(J.knee[0].y - J.hip[0].y) < 0.22 * k && Math.abs(J.knee[1].y - J.hip[1].y) < 0.22 * k;
  if (sitting)
    for (const i of [0, 1]) {
      const kn = J.hip[i].clone().lerp(J.foot[i], 0.55);
      const shin = Math.max(0.12 * k, Math.min(0.46 * k, kn.y - 0.03));
      J.knee[i] = kn;
      J.foot[i] = kn.clone().setY(kn.y - shin);
    }
  card.push.value = Math.max(0.14 * k, (sitting ? 0.2 : 0.08) * k - Math.min(depth(J.head), depth(J.neck), depth(J.pelvis), ...J.knee.map(depth), ...J.foot.map(depth)));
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
  const drawLeg = (i: number): void => {
    const far = i === legs[0];
    const hip = P(J.hip[i]);
    const knee = P(J.knee[i]);
    const foot = P(J.foot[i]);
    const lw = 0.125 * s * o.legW;
    stroke([hip, knee, foot], far ? shade(pants, -0.18) : pants, lw);
    if (o.shorts) {
      const k0: [number, number] = [hip[0] + (knee[0] - hip[0]) * 0.72, hip[1] + (knee[1] - hip[1]) * 0.72];
      stroke([k0, knee, foot], far ? shade(l.skin, -0.12) : l.skin, lw * 0.9);
    }
    if (o.mail) {
      const mp = mailFor(ctx, s);
      if (mp) {
        ctx.beginPath();
        ctx.moveTo(...hip);
        ctx.lineTo(...knee);
        ctx.lineTo(...foot);
        ctx.strokeStyle = mp;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    }
    // A hem at the ankle, or a boot up the shin (stockings, shin guards, leg wraps for the clothes of the past).
    const at = (f: number): [number, number] => [knee[0] + (foot[0] - knee[0]) * f, knee[1] + (foot[1] - knee[1]) * f];
    const bareLeg = pants === l.skin || o.shorts;
    if (o.stockings) stroke([at(0.04), at(0.9)], far ? shade(o.stockings, -0.12) : o.stockings, 0.112 * s);
    if (o.wraps) {
      stroke([at(0.08), at(0.86)], far ? shade(o.wraps, -0.14) : o.wraps, 0.13 * s);
      const dl = Math.hypot(foot[0] - knee[0], foot[1] - knee[1]) || 1;
      const qx = -(foot[1] - knee[1]) / dl;
      const qy = (foot[0] - knee[0]) / dl;
      ctx.strokeStyle = shade(o.wraps, -0.35);
      ctx.lineWidth = LW * 0.55;
      for (let f = 0.16; f < 0.84; f += 0.13) {
        const c = at(f);
        ctx.beginPath();
        ctx.moveTo(c[0] + qx * 0.06 * s, c[1] + qy * 0.06 * s - 0.025 * s);
        ctx.lineTo(c[0] - qx * 0.06 * s, c[1] - qy * 0.06 * s + 0.025 * s);
        ctx.stroke();
      }
    }
    if (o.greaves) {
      stroke([at(0.08), at(0.78)], far ? shade(o.greaves, -0.15) : o.greaves, 0.14 * s);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = LW * 0.6;
      ctx.beginPath();
      ctx.moveTo(...at(0.14));
      ctx.lineTo(...at(0.7));
      ctx.stroke();
    }
    if (o.boots) {
      stroke([at(o.bootTop), foot], o.boots, 0.14 * s);
      // Tall boots and gaiters turn over at the top.
      if (o.bootTop < 0.3) stroke([at(o.bootTop), at(o.bootTop + 0.1)], shade(o.boots, 0.14), 0.165 * s);
    } else if (!bareLeg && !o.stockings) {
      ctx.strokeStyle = shade(pants, -0.3);
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(...at(0.84));
      ctx.lineTo(...at(0.92));
      ctx.stroke();
    }
    // The shoe points where the body faces (towards the camera: a round toe; sideways: forward).
    const dir = profile || back ? (Math.abs(sideways) > 0.2 ? Math.sign(sideways) : 0) : 0;
    const fx = foot[0] + dir * 0.06 * s;
    const fy = foot[1] + 0.02 * s;
    const frx = (dir ? 0.15 : 0.115) * s;
    ctx.beginPath();
    ctx.ellipse(fx, fy, frx, 0.075 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = o.boots ?? (o.feet === 'shoe' ? o.shoe : o.feet === 'tabi' ? '#F2F0EA' : far ? shade(l.skin, -0.1) : l.skin);
    ctx.fill();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    // Sandals: a sole under the foot, a strap across it and one up the ankle; tabi socks: a thong strap.
    if (!o.boots && (o.feet === 'sandal' || o.feet === 'tabi')) {
      ctx.strokeStyle = o.feet === 'tabi' ? '#3A2A22' : '#7A5030';
      ctx.lineWidth = LW * 1.1;
      ctx.beginPath();
      ctx.ellipse(fx, fy, frx * 0.96, 0.07 * s, 0, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.lineWidth = LW * 0.8;
      ctx.beginPath();
      ctx.moveTo(fx - frx * 0.55, fy - 0.03 * s);
      ctx.lineTo(fx + frx * 0.55, fy - 0.03 * s);
      if (o.feet === 'sandal') {
        ctx.moveTo(foot[0], fy - 0.04 * s);
        ctx.lineTo(...at(0.86));
      }
      ctx.stroke();
    }
  };

  // Where a leg is, this far down it: 0 the hip, 0.5 the knee, 1 the foot.
  const legAt = (i: number, f: number): Pt => {
    const hip = P(J.hip[i]);
    const kn = P(J.knee[i]);
    const ft = P(J.foot[i]);
    return f <= 0.5 ? lp(hip, kn, f * 2) : lp(kn, ft, Math.min(1, (f - 0.5) * 2));
  };

  // Arms: the one further from the camera goes behind the body.
  const arms = [0, 1].sort((a, b) => depth(J.sh[b]) - depth(J.sh[a]));
  const sleeve = o.sleeve ?? o.coat ?? o.shirt;
  const drawArm = (i: number, far: boolean): void => {
    const sh = P(J.sh[i]);
    const el = P(J.el[i]);
    const hd = P(J.hand[i]);
    const sc = far ? shade(sleeve, -0.16) : sleeve;
    const aw = 0.115 * s * o.sleeveW;
    // Along the arm: 0 the shoulder, 1 the elbow, 2 the hand.
    const along = (u: number): Pt => (u <= 1 ? lp(sh, el, u) : lp(el, hd, Math.min(1, u - 1)));
    if (o.arm === 'sleeve') stroke([sh, el, hd], sc, aw);
    else {
      // Bare arms (a pharaoh, a caveman) or bare forearms under a short sleeve (a toga, a tunic, rolled-up sleeves).
      stroke([sh, el, hd], far ? shade(l.skin, -0.12) : l.skin, 0.105 * s);
      if (o.arm === 'fore') {
        const e = o.sleeveEnd;
        stroke(e <= 1 ? [sh, along(e)] : [sh, el, along(e)], sc, aw * 1.12);
        if (e > 1) stroke([along(e - 0.14), along(e)], shade(sleeve, far ? -0.26 : -0.1), aw * 1.28);
      }
    }
    if (o.mail && o.arm === 'sleeve') {
      const mp = mailFor(ctx, s);
      if (mp) {
        ctx.beginPath();
        ctx.moveTo(...sh);
        ctx.lineTo(...el);
        ctx.lineTo(...hd);
        ctx.strokeStyle = mp;
        ctx.lineWidth = aw;
        ctx.stroke();
      }
    }
    // A puffed shoulder (a noble's slashed sleeve, a lady's gown).
    if (o.puff) {
      const c = along(0.26);
      const ang = Math.atan2(el[1] - sh[1], el[0] - sh[0]);
      ctx.beginPath();
      ctx.ellipse(c[0], c[1], 0.15 * s, 0.11 * s, ang, 0, Math.PI * 2);
      ctx.fillStyle = far ? shade(o.puff, -0.16) : o.puff;
      ctx.fill();
      ctx.lineWidth = LW;
      ctx.strokeStyle = INK;
      ctx.stroke();
      if (o.period === 'noble') {
        ctx.strokeStyle = '#E2C36A';
        ctx.lineWidth = 0.022 * s;
        for (const k of [-0.05, 0.05]) {
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          ctx.beginPath();
          ctx.moveTo(c[0] - ca * 0.08 * s - sa * k * s, c[1] - sa * 0.08 * s + ca * k * s);
          ctx.lineTo(c[0] + ca * 0.08 * s - sa * k * s, c[1] + sa * 0.08 * s + ca * k * s);
          ctx.stroke();
        }
      }
    }
    // A cuff before the hand.
    const cf = (f: number): [number, number] => [el[0] + (hd[0] - el[0]) * f, el[1] + (hd[1] - el[1]) * f];
    if (o.arm === 'sleeve' && !o.wide) {
      if (o.cuff) stroke([cf(0.62), cf(0.84)], far ? shade(o.cuff, -0.14) : o.cuff, aw * 1.3);
      else if (o.period === 'knight') stroke([cf(0.6), cf(0.84)], o.gloves ?? '#B8C0C8', aw * 1.35);
      else {
        ctx.strokeStyle = shade(sleeve, far ? -0.34 : -0.24);
        ctx.lineWidth = aw;
        ctx.beginPath();
        ctx.moveTo(...cf(0.74));
        ctx.lineTo(...cf(0.82));
        ctx.stroke();
      }
    }
    if (o.armband) {
      stroke([along(0.46), along(0.6)], o.armband, 0.12 * s);
      stroke([along(1.66), along(1.8)], o.armband, 0.115 * s);
    }
    // Wide hanging sleeves: a bell from the elbow, the low side sagging down.
    if (o.wide > 0) {
      const op = along(1.78);
      const dx = hd[0] - el[0];
      const dy = hd[1] - el[1];
      const dl = Math.hypot(dx, dy) || 1;
      const qx = -dy / dl;
      const qy = dx / dl;
      const half = (0.09 + 0.07 * o.wide) * s;
      const c1: Pt = [op[0] + qx * half, op[1] + qy * half];
      const c2: Pt = [op[0] - qx * half, op[1] - qy * half];
      const sag = 0.1 * o.wide * s;
      if (c1[1] > c2[1]) c1[1] += sag;
      else c2[1] += sag;
      const midp = lp(el, op, 0.55);
      const belly: Pt = [midp[0] + (c1[1] > c2[1] ? qx : -qx) * half * 0.8, midp[1] + Math.abs(qy) * half * 0.8 + sag * 0.5];
      const shape = hullOf([[el[0] + qx * aw * 0.6, el[1] + qy * aw * 0.6], [el[0] - qx * aw * 0.6, el[1] - qy * aw * 0.6], c1, c2, belly]);
      roundPoly(ctx, shape, 0.05 * s);
      ctx.fillStyle = sc;
      ctx.fill();
      ctx.lineWidth = LW;
      ctx.strokeStyle = INK;
      ctx.stroke();
      if (o.cuff) {
        ctx.strokeStyle = o.cuff;
        ctx.lineWidth = 0.05 * s;
        ctx.beginPath();
        ctx.moveTo(...lp(c1, c2, 0.06));
        ctx.lineTo(...lp(c1, c2, 0.94));
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = LW * 0.5;
      ctx.beginPath();
      ctx.moveTo(...lp(el, op, 0.3));
      ctx.lineTo(...lp(lp(c1, c2, 0.5), lp(el, op, 0.3), 0.15));
      ctx.stroke();
    }
    // Armour plates hanging over the upper arm (a samurai's sode): rows of lacquered lames.
    if (o.sode) {
      const dx = el[0] - sh[0];
      const dy = el[1] - sh[1];
      const dl = Math.hypot(dx, dy) || 1;
      const ux = dx / dl;
      const uy = dy / dl;
      const qx = -uy;
      const qy = ux;
      const w2 = 0.15 * s;
      const top: Pt = [sh[0] - ux * 0.05 * s, sh[1] - uy * 0.05 * s];
      const bot = along(0.7);
      const quad: Pt[] = [[top[0] + qx * w2, top[1] + qy * w2], [top[0] - qx * w2, top[1] - qy * w2], [bot[0] - qx * w2 * 1.15, bot[1] - qy * w2 * 1.15], [bot[0] + qx * w2 * 1.15, bot[1] + qy * w2 * 1.15]];
      roundPoly(ctx, quad, 0.03 * s);
      ctx.fillStyle = far ? shade(o.sode, -0.2) : o.sode;
      ctx.fill();
      ctx.lineWidth = LW;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = LW * 0.5;
      for (const f of [0.3, 0.55, 0.8]) {
        const a = lp(quad[1], quad[2], f);
        const b = lp(quad[0], quad[3], f);
        ctx.strokeStyle = INK;
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.stroke();
        ctx.strokeStyle = o.accent ?? '#E6D7B0';
        for (const g of [0.25, 0.5, 0.75]) {
          const c = lp(a, b, g);
          ctx.beginPath();
          ctx.moveTo(c[0] - ux * 0.035 * s, c[1] - uy * 0.035 * s);
          ctx.lineTo(c[0] - ux * 0.075 * s, c[1] - uy * 0.075 * s);
          ctx.stroke();
        }
      }
    }
    ctx.beginPath();
    ctx.arc(hd[0], hd[1], 0.085 * s, 0, Math.PI * 2);
    ctx.fillStyle = o.gloves ?? l.skin;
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
    // A bean (2026-12-14, after Segment Zero): a little narrower at the shoulders, round and full below.
    const wt = (across * s) / 2 * 0.9;
    const wb = wt * 1.16;
    const pts: Array<[number, number]> = [
      [n[0] + nx * wt, n[1] + ny * wt],
      [p[0] + nx * wb - (ax / len) * -0.06 * s, p[1] + ny * wb + (ay / len) * 0.06 * s],
      [p[0] - nx * wb + (ax / len) * 0.06 * s, p[1] - ny * wb + (ay / len) * 0.06 * s],
      [n[0] - nx * wt, n[1] - ny * wt],
    ];
    const L = (a: [number, number], b2: [number, number], f: number, out = 0): [number, number] => [a[0] + (b2[0] - a[0]) * f + nx * out, a[1] + (b2[1] - a[1]) * f + ny * out];
    const dx = (ax / len) * 0.05 * s;
    const dy = (ay / len) * 0.05 * s;
    const bodyPath = (): void => {
      const top = L(pts[3], pts[0], 0.5);
      ctx.beginPath();
      ctx.moveTo(top[0], top[1]);
      let q = L(pts[0], pts[1], 0.2);
      ctx.quadraticCurveTo(pts[0][0], pts[0][1], q[0], q[1]);
      let c = L(pts[0], pts[1], 0.58, 0.06 * s);
      q = L(pts[0], pts[1], 0.86);
      ctx.quadraticCurveTo(c[0], c[1], q[0], q[1]);
      const bot = L(pts[1], pts[2], 0.5);
      ctx.quadraticCurveTo(pts[1][0] + dx, pts[1][1] + dy, bot[0] + dx, bot[1] + dy);
      q = L(pts[3], pts[2], 0.86);
      ctx.quadraticCurveTo(pts[2][0] + dx, pts[2][1] + dy, q[0], q[1]);
      c = L(pts[3], pts[2], 0.58, -0.06 * s);
      q = L(pts[3], pts[2], 0.2);
      ctx.quadraticCurveTo(c[0], c[1], q[0], q[1]);
      ctx.quadraticCurveTo(pts[3][0], pts[3][1], top[0], top[1]);
      ctx.closePath();
    };
    bodyPath();
    ctx.fillStyle = o.coat ?? o.vest ?? o.shirt;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const mid = (a: number, b2: number, f: number): [number, number] => [n[0] + (p[0] - n[0]) * f + nx * a * wt, n[1] + (p[1] - n[1]) * f + ny * a * wt + b2];
    // The front of the body (2026-12-14, the user: things break sideways): what is on the chest (an apron, buttons, a
    // pocket, a badge) sits where the chest faces and narrows as they turn, instead of always in the middle of the card.
    // a > 0 is the picture's left; turned to the picture's right, the chest slides right.
    const fw = Math.max(0.3, Math.min(1, Math.abs(toward) * 1.1));
    const fc = -Math.max(-1, Math.min(1, sideways)) * 0.62 * (1 - fw * 0.5);
    const F = (a: number): number => fc + a * fw;
    const chest = !back && toward > -0.25;
    // The middle of the back, seen from behind (opposite the chest).
    const Bk = (a: number): number => -fc + a * fw;
    const per = o.period;
    const S0 = P(J.sh[0]);
    const S1 = P(J.sh[1]);
    const H0 = P(J.hip[0]);
    const H1 = P(J.hip[1]);
    const fillPoly = (q: Pt[], col: string, ink = 0): void => {
      ctx.beginPath();
      q.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
      if (ink) {
        ctx.lineWidth = LW * ink;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
    };
    const fillAll = (col: string | CanvasPattern): void => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.min(n[0], p[0]) - wb * 2, Math.min(n[1], p[1]) - wb * 2, wb * 4 + Math.abs(p[0] - n[0]), Math.abs(p[1] - n[1]) + wb * 4);
    };
    /** A band right round the body, from f0 to f1 down it (plates, belts, sashes: they go round the back too). */
    const band = (f0: number, f1: number, col: string): void => fillPoly([mid(-2.4, 0, f0), mid(2.4, 0, f0), mid(2.4, 0, f1), mid(-2.4, 0, f1)], col);
    const seg = (a: Pt, b2: Pt, col: string, w: number): void => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b2[0], b2[1]);
      ctx.stroke();
    };
    /** A strap with an ink edge on each side. */
    const strap = (a: Pt, b2: Pt, col: string, w: number): void => {
      seg(a, b2, INK, w + LW * 0.9);
      seg(a, b2, col, w);
    };
    const rowLine = (f: number, col: string, w: number): void => seg(mid(-2.4, 0, f), mid(2.4, 0, f), col, w);
    const dot = (c: Pt, rr: number, col: string): void => {
      ctx.beginPath();
      ctx.arc(c[0], c[1], rr, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = LW * 0.4;
      ctx.strokeStyle = INK;
      ctx.stroke();
    };
    // One-shoulder clothes (a toga, a fur): the edge runs from over the left shoulder down to the right side, joint to
    // joint, so it turns with the body and crosses the back the same way. q points to the covered side (null side on).
    const diag = ((): { A: Pt; B: Pt; q: Pt | null } | null => {
      if (per !== 'toga' && per !== 'caveman') return null;
      const A: Pt = per === 'toga' ? [S0[0], S0[1] - 0.12 * s] : [lp(n, S0, 0.4)[0], lp(n, S0, 0.4)[1] - 0.1 * s];
      const B2: Pt = per === 'toga' ? [H1[0], H1[1] + 0.06 * s] : lp(S1, H1, 0.36);
      const dl = Math.hypot(B2[0] - A[0], B2[1] - A[1]) || 1;
      const qx = -(B2[1] - A[1]) / dl;
      const qy = (B2[0] - A[0]) / dl;
      const side = (H0[0] - A[0]) * qx + (H0[1] - A[1]) * qy;
      if (Math.abs(side) < 0.025 * s) return { A, B: B2, q: null };
      return { A, B: B2, q: side > 0 ? [qx, qy] : [-qx, -qy] };
    })();
    const leftNear = depth(J.sh[0]) <= depth(J.sh[1]);
    const coverDiag = (col: string): void => {
      if (!diag) return;
      if (!diag.q) {
        if (leftNear) fillAll(col);
        else band(0.42, 1.6, col);
        return;
      }
      const { A, B: B2, q } = diag;
      const dl = Math.hypot(B2[0] - A[0], B2[1] - A[1]) || 1;
      const ex = ((B2[0] - A[0]) / dl) * 6 * s;
      const ey = ((B2[1] - A[1]) / dl) * 6 * s;
      const big = 6 * s;
      fillPoly([[A[0] - ex, A[1] - ey], [B2[0] + ex, B2[1] + ey], [B2[0] + ex + q[0] * big, B2[1] + ey + q[1] * big], [A[0] - ex + q[0] * big, A[1] - ey + q[1] * big]], col);
    };
    // The first layer of the clothes of the past, under the light, the weave and the folds.
    const periodBase = (): void => {
      if (per === 'toga') {
        fillAll(hex6(o.shirt, -0.1));
        coverDiag(o.shirt);
      } else if (per === 'caveman') {
        fillAll(l.skin);
        coverDiag(o.shirt);
      } else if (per === 'hoplite') band(-0.4, 0.93, '#C08A3E');
      else if (per === 'knight') {
        const mp = mailFor(ctx, s);
        if (mp) fillAll(mp);
        // A plain surcoat over the mail: the mail shows at the shoulders.
        fillPoly([mid(-0.62, 0, -0.2), mid(0.62, 0, -0.2), mid(2.4, 0, 0.32), mid(2.4, 0, 1.5), mid(-2.4, 0, 1.5), mid(-2.4, 0, 0.32)], o.accent ?? '#2F4A8A');
      } else if (per === 'samurai') {
        band(-0.4, 0.2, '#231F24');
      }
    };
    // Where two lines cross (a soldier's crossbelts).
    const cross = (a: Pt, b2: Pt, c: Pt, d: Pt): Pt | null => {
      const r1x = b2[0] - a[0];
      const r1y = b2[1] - a[1];
      const r2x = d[0] - c[0];
      const r2y = d[1] - c[1];
      const den = r1x * r2y - r1y * r2x;
      if (Math.abs(den) < 1e-6) return null;
      const u = ((c[0] - a[0]) * r2y - (c[1] - a[1]) * r2x) / den;
      return u > 0 && u < 1 ? [a[0] + r1x * u, a[1] + r1y * u] : null;
    };
    // The clothes of the past, on top of the cloth (still inside the body's outline).
    const periodDetails = (): void => {
      const soft = 'rgba(0,0,0,0.14)';
      switch (per) {
        case 'toga':
          // The coloured border along the drape's edge, and the folds that follow it.
          if (diag && diag.q) {
            const { A, B: B2, q } = diag;
            const off = (k: number): [Pt, Pt] => [[A[0] + q[0] * k * s, A[1] + q[1] * k * s], [B2[0] + q[0] * k * s, B2[1] + q[1] * k * s]];
            const [a1, b1] = off(0.045);
            strap(a1, b1, '#5A2370', 0.07 * s);
            for (const k of [0.17, 0.3]) {
              const [a2, b3] = off(k);
              seg(a2, b3, soft, LW * 0.55);
            }
          }
          break;
        case 'caveman':
          // A ragged edge where the fur crosses the chest, and spots.
          if (diag && diag.q) {
            const { A, B: B2, q } = diag;
            const zig: Pt[] = [];
            for (let k = 0; k <= 9; k++) {
              const c = lp(A, B2, k / 9);
              const out = k % 2 ? -0.045 : 0;
              zig.push([c[0] + q[0] * out * s, c[1] + q[1] * out * s]);
            }
            fillPoly([...zig, [B2[0] + q[0] * 0.06 * s, B2[1] + q[1] * 0.06 * s], [A[0] + q[0] * 0.06 * s, A[1] + q[1] * 0.06 * s]], o.shirt);
            ctx.beginPath();
            zig.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.lineWidth = LW * 0.8;
            ctx.strokeStyle = INK;
            ctx.stroke();
          }
          ctx.fillStyle = hex6(o.shirt, -0.35);
          for (const [a, f] of [[0.5, 0.58], [-0.35, 0.72], [0.1, 0.92], [-0.7, 0.55], [0.8, 0.86], [-0.15, 0.5]]) {
            const c = mid(a, 0, f);
            ctx.beginPath();
            ctx.ellipse(c[0], c[1], 0.045 * s, 0.03 * s, 0.3, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        case 'legionary':
          // Segmented plates right round the chest, closed down the front, and a studded belt.
          for (let k = 0; k < 5; k++) {
            const f0 = 0.12 + k * 0.145;
            band(f0, f0 + 0.145, k % 2 ? '#A3ABB4' : '#B5BDC6');
            rowLine(f0 + 0.03, 'rgba(255,255,255,0.4)', LW * 0.45);
            rowLine(f0 + 0.145, INK, LW * 0.6);
          }
          rowLine(0.12, INK, LW * 0.6);
          if (chest) {
            seg(mid(F(0), 0, 0.12), mid(F(0), 0, 0.845), INK, LW * 0.5);
            for (let k = 0; k < 5; k++) for (const sx of [-1, 1]) dot(mid(F(sx * 0.14), 0, 0.19 + k * 0.145), 0.016 * s, '#D9B54A');
          }
          band(0.86, 0.98, '#5A3A22');
          rowLine(0.86, INK, LW * 0.5);
          rowLine(0.98, INK, LW * 0.5);
          if (chest) for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) dot(mid(F(a), 0, 0.92), 0.018 * s, '#D9B54A');
          break;
        case 'hoplite':
          // A bronze breastplate: its lower edge right round, the chest shaped on the front, a shine.
          rowLine(0.93, INK, LW * 0.7);
          if (chest) {
            ctx.strokeStyle = 'rgba(70,35,0,0.5)';
            ctx.lineWidth = LW * 0.6;
            for (const sx of [-1, 1]) {
              const c = mid(F(sx * 0.3), 0, 0.24);
              ctx.beginPath();
              ctx.ellipse(c[0], c[1], wt * 0.3 * fw, wt * 0.17, 0, 0.15 * Math.PI, 0.85 * Math.PI);
              ctx.stroke();
            }
            seg(mid(F(0), 0, 0.42), mid(F(0), 0, 0.84), 'rgba(70,35,0,0.45)', LW * 0.5);
            for (const f of [0.56, 0.7]) seg(mid(F(-0.22), 0, f), mid(F(0.22), 0, f + 0.02), 'rgba(70,35,0,0.3)', LW * 0.45);
            const hl = mid(F(0.35), 0, 0.2);
            ctx.beginPath();
            ctx.ellipse(hl[0], hl[1], wt * 0.22 * fw, wt * 0.1, -0.4, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,240,200,0.35)';
            ctx.fill();
          }
          break;
        case 'pharaoh':
          band(0.84, 0.97, '#E2B33C');
          rowLine(0.905, '#2E4E9A', 0.025 * s);
          rowLine(0.84, INK, LW * 0.5);
          rowLine(0.97, INK, LW * 0.5);
          break;
        case 'egyptian':
          band(0.84, 0.92, o.accent ?? '#2F6FB0');
          rowLine(0.84, INK, LW * 0.45);
          rowLine(0.92, INK, LW * 0.45);
          break;
        case 'knight':
          band(0.84, 0.93, '#4A3222');
          rowLine(0.84, INK, LW * 0.5);
          rowLine(0.93, INK, LW * 0.5);
          if (chest) {
            const c = mid(F(0), 0, 0.885);
            ctx.fillStyle = '#C9CED4';
            ctx.fillRect(c[0] - 0.04 * s, c[1] - 0.035 * s, 0.08 * s, 0.07 * s);
            ctx.lineWidth = LW * 0.5;
            ctx.strokeStyle = INK;
            ctx.strokeRect(c[0] - 0.04 * s, c[1] - 0.035 * s, 0.08 * s, 0.07 * s);
          }
          break;
        case 'peasant':
        case 'monk': {
          // A rope belt (twisted), knotted at the side; a patch on a peasant's tunic.
          const f = per === 'monk' ? 0.9 : 0.86;
          const rope = o.accent ?? '#C8B07A';
          rowLine(f, INK, 0.05 * s + LW * 0.8);
          rowLine(f, rope, 0.05 * s);
          ctx.setLineDash([0.025 * s, 0.025 * s]);
          rowLine(f, 'rgba(0,0,0,0.3)', 0.05 * s);
          ctx.setLineDash([]);
          if (chest) dot(mid(F(0.32), 0, f), 0.035 * s, rope);
          if (per === 'peasant' && chest && toward > 0.35) {
            fillPoly([mid(F(-0.58), 0, 0.42), mid(F(-0.26), 0, 0.42), mid(F(-0.26), 0, 0.64), mid(F(-0.58), 0, 0.64)], hex6(o.shirt, 0.14));
            ctx.setLineDash([0.02 * s, 0.018 * s]);
            ctx.lineWidth = LW * 0.4;
            ctx.strokeStyle = INK;
            ctx.stroke();
            ctx.setLineDash([]);
          }
          break;
        }
        case 'noble':
          // A rich doublet: gold trim to a point at the waist, gold buttons, a gold chain across the shoulders.
          if (chest) {
            for (const sx of [-1, 1]) seg(mid(F(sx * 0.5), 0, -0.05), mid(F(0), 0, 0.98), '#E2C36A', 0.022 * s);
            for (let k = 0; k < 5; k++) dot(mid(F(0), 0, 0.16 + k * 0.15), 0.022 * s, '#E2C36A');
            const a = mid(F(0.66), 0, 0.02);
            const c = mid(F(0), 0, 0.62);
            const b2 = mid(F(-0.66), 0, 0.02);
            ctx.fillStyle = '#E2C36A';
            for (let k = 0; k <= 12; k++) {
              const u = k / 12;
              ctx.beginPath();
              ctx.arc((1 - u) * (1 - u) * a[0] + 2 * u * (1 - u) * c[0] + u * u * b2[0], (1 - u) * (1 - u) * a[1] + 2 * u * (1 - u) * c[1] + u * u * b2[1], 0.016 * s, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          rowLine(0.97, INK, LW * 0.5);
          break;
        case 'viking':
          band(0.82, 0.9, '#3A2616');
          rowLine(0.82, INK, LW * 0.5);
          rowLine(0.9, INK, LW * 0.5);
          if (chest) {
            const c = mid(F(0), 0, 0.86);
            ctx.fillStyle = '#B8BEC4';
            ctx.fillRect(c[0] - 0.035 * s, c[1] - 0.03 * s, 0.07 * s, 0.06 * s);
            ctx.lineWidth = LW * 0.5;
            ctx.strokeStyle = INK;
            ctx.strokeRect(c[0] - 0.035 * s, c[1] - 0.03 * s, 0.07 * s, 0.06 * s);
          }
          break;
        case 'samurai':
          // Rows of lacquered lames right round, each with a shine along its top, laced together in a few columns.
          rowLine(0.2, INK, LW * 0.6);
          for (let k = 0; k < 6; k++) {
            const f = 0.32 + k * 0.12;
            rowLine(f - 0.1, 'rgba(255,255,255,0.22)', 0.02 * s);
            rowLine(f, INK, LW * 0.6);
            for (let a = -2.1; a <= 2.11; a += 0.6) seg(mid(a, 0, f - 0.08), mid(a, 0, f - 0.035), o.accent ?? '#E6D7B0', 0.012 * s);
          }
          break;
        case 'kimono':
        case 'hanfu': {
          // The crossed collar: the wearer's left side over the right (a "y" from the front), the under collar showing
          // only above the crossing; then the obi (a bow on the back) or a sash.
          const top: [Pt, Pt] = [mid(F(-0.42), 0, -0.08), mid(F(0.14), 0, 0.62)];
          const under: [Pt, Pt] = [mid(F(0.42), 0, -0.08), mid(F(-0.08), 0, 0.5)];
          if (chest) {
            const dl = Math.hypot(top[1][0] - top[0][0], top[1][1] - top[0][1]) || 1;
            const ex = ((top[1][0] - top[0][0]) / dl) * 6 * s;
            const ey = ((top[1][1] - top[0][1]) / dl) * 6 * s;
            let qx = -ey;
            let qy = ex;
            if ((under[0][0] - top[0][0]) * qx + (under[0][1] - top[0][1]) * qy < 0) {
              qx = -qx;
              qy = -qy;
            }
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(top[0][0] - ex, top[0][1] - ey);
            ctx.lineTo(top[1][0] + ex, top[1][1] + ey);
            ctx.lineTo(top[1][0] + ex + qx, top[1][1] + ey + qy);
            ctx.lineTo(top[0][0] - ex + qx, top[0][1] - ey + qy);
            ctx.closePath();
            ctx.clip();
            strap(under[0], under[1], per === 'kimono' ? '#F2EEE6' : o.cuff ?? '#231C22', 0.065 * s);
            ctx.restore();
            strap(top[0], top[1], per === 'kimono' ? hex6(o.shirt, -0.22) : o.cuff ?? '#231C22', 0.075 * s);
          }
          if (per === 'kimono') {
            const obi = o.accent ?? '#D8B25A';
            band(0.56, 1.5, obi);
            rowLine(0.56, INK, LW * 0.6);
            rowLine(0.71, '#8A3A2A', 0.022 * s);
            if (!chest && toward < -0.25) {
              fillPoly([mid(Bk(-0.5), 0, 0.36), mid(Bk(0.5), 0, 0.36), mid(Bk(0.56), 0, 1.0), mid(Bk(-0.56), 0, 1.0)], hex6(obi, -0.08), 1);
              seg(mid(Bk(-0.5), 0, 0.5), mid(Bk(0.5), 0, 0.5), 'rgba(0,0,0,0.25)', LW * 0.5);
            }
          } else {
            band(0.64, 0.8, o.accent ?? '#E8D9B0');
            rowLine(0.64, INK, LW * 0.5);
            rowLine(0.8, INK, LW * 0.5);
          }
          break;
        }
        case 'desert':
          if (chest) {
            seg(mid(F(0), 0, -0.05), mid(F(0), 0, 0.4), INK, LW * 0.5);
            for (const sx of [-1, 1]) seg(mid(F(sx * 0.5), 0, 0.2), mid(F(sx * 0.62), 0, 1.2), 'rgba(0,0,0,0.1)', LW * 0.5);
          }
          break;
        case 'pirate':
          // A loose shirt open at the neck and laced, and a red sash.
          if (chest && toward > 0.2) {
            fillPoly([mid(F(-0.22), 0, -0.06), mid(F(0.22), 0, -0.06), mid(F(0), 0, 0.38)], l.skin, 0.6);
            seg(mid(F(-0.14), 0, 0.1), mid(F(0.08), 0, 0.22), '#6B4A2E', LW * 0.5);
            seg(mid(F(0.14), 0, 0.1), mid(F(-0.08), 0, 0.22), '#6B4A2E', LW * 0.5);
          }
          band(0.74, 0.92, o.accent ?? '#B3262B');
          rowLine(0.74, INK, LW * 0.5);
          rowLine(0.92, INK, LW * 0.5);
          break;
        case 'colonial':
        case 'musketeer':
        case 'gentleman':
          // A long coat open over a waistcoat: buttons, a neckcloth (or a white shirt and a bow tie); from behind, the
          // coat's seam and two buttons at the waist. A soldier's white crossbelts go over all of it, front and back.
          if (chest) {
            fillPoly([mid(F(-0.36), 0, -0.1), mid(F(0.36), 0, -0.1), mid(F(0.32), 0, 1.4), mid(F(-0.32), 0, 1.4)], o.accent ?? '#C9B27A');
            for (const sx of [-1, 1]) seg(mid(F(sx * 0.36), 0, -0.1), mid(F(sx * 0.32), 0, 1.4), INK, LW * 0.7);
            for (let k = 0; k < 5; k++) dot(mid(F(0), 0, 0.26 + k * 0.14), 0.019 * s, per === 'gentleman' ? '#2A2A30' : '#D9B54A');
            if (per === 'gentleman') {
              fillPoly([mid(F(-0.2), 0, -0.1), mid(F(0.2), 0, -0.1), mid(F(0), 0, 0.3)], o.shirt, 0.5);
              const c = mid(F(0), 0, 0.04);
              ctx.fillStyle = '#141416';
              for (const sx of [-1, 1]) {
                ctx.beginPath();
                ctx.moveTo(c[0], c[1]);
                ctx.lineTo(c[0] + sx * 0.08 * s, c[1] - 0.04 * s);
                ctx.lineTo(c[0] + sx * 0.08 * s, c[1] + 0.04 * s);
                ctx.fill();
              }
            } else {
              fillPoly([mid(F(-0.15), 0, -0.1), mid(F(0.15), 0, -0.1), mid(F(0.07), 0, 0.3), mid(F(-0.07), 0, 0.3)], '#F4F2EC', 0.5);
              seg(mid(F(0), 0, 0), mid(F(0), 0, 0.26), 'rgba(0,0,0,0.2)', LW * 0.4);
            }
          } else {
            seg(mid(Bk(0), 0, 0.05), mid(Bk(0), 0, 1.4), 'rgba(0,0,0,0.3)', LW * 0.5);
            for (const sx of [-1, 1]) dot(mid(Bk(sx * 0.22), 0, 0.92), 0.019 * s, '#D9B54A');
          }
          if (per === 'musketeer') {
            const a0: Pt = [S0[0], S0[1] - 0.04 * s];
            const b0: Pt = [H1[0], H1[1] + 0.06 * s];
            const a1: Pt = [S1[0], S1[1] - 0.04 * s];
            const b1: Pt = [H0[0], H0[1] + 0.06 * s];
            strap(a0, b0, '#F4F2EC', 0.06 * s);
            strap(a1, b1, '#F4F2EC', 0.06 * s);
            const x = cross(a0, b0, a1, b1);
            if (x && chest) dot(x, 0.035 * s, '#D9B54A');
          }
          break;
        case 'cowboy':
          if (chest) {
            const c = mid(F(0), 0, 0.84);
            ctx.fillStyle = '#C9CED4';
            ctx.fillRect(c[0] - 0.05 * s, c[1] - 0.035 * s, 0.1 * s, 0.07 * s);
            ctx.lineWidth = LW * 0.5;
            ctx.strokeStyle = INK;
            ctx.strokeRect(c[0] - 0.05 * s, c[1] - 0.035 * s, 0.1 * s, 0.07 * s);
          }
          break;
        case 'pioneer': {
          // Braces: straight down the front, crossed into a Y on the back.
          const br = o.accent ?? '#3E2E22';
          if (chest)
            for (const sx of [-1, 1]) {
              strap(mid(F(sx * 0.64), 0, -0.2), mid(F(sx * 0.55), 0, 1.3), br, 0.05 * s);
              dot(mid(F(sx * 0.55), 0, 0.9), 0.02 * s, '#B8BEC4');
            }
          else {
            const j = mid(Bk(0), 0, 0.42);
            strap(mid(Bk(0.6), 0, -0.2), j, br, 0.05 * s);
            strap(mid(Bk(-0.6), 0, -0.2), j, br, 0.05 * s);
            strap(j, mid(Bk(0), 0, 1.3), br, 0.05 * s);
          }
          break;
        }
        case 'lady':
        case 'dress':
          // A fitted top: seams to the waist and a lace neckline (a lady), a round neckline (a dress); a waist band.
          if (chest) {
            if (per === 'lady') {
              ctx.strokeStyle = 'rgba(0,0,0,0.25)';
              ctx.lineWidth = LW * 0.5;
              for (const sx of [-1, 1]) {
                const a = mid(F(sx * 0.46), 0, 0.05);
                const c = mid(F(sx * 0.2), 0, 0.45);
                const b2 = mid(F(sx * 0.24), 0, 0.9);
                ctx.beginPath();
                ctx.moveTo(a[0], a[1]);
                ctx.quadraticCurveTo(c[0], c[1], b2[0], b2[1]);
                ctx.stroke();
              }
              for (let k = 0; k <= 6; k++) {
                const u = k / 6;
                dot(mid(F(-0.4 + u * 0.8), 0, 0.03 + Math.sin(u * Math.PI) * 0.1), 0.026 * s, '#F7F4EC');
              }
            } else {
              ctx.strokeStyle = 'rgba(0,0,0,0.3)';
              ctx.lineWidth = LW * 0.5;
              const c0 = mid(F(0), 0, 0);
              ctx.beginPath();
              ctx.ellipse(c0[0], c0[1], wt * 0.36 * fw, wt * 0.24, 0, 0.1, Math.PI - 0.1);
              ctx.stroke();
            }
          } else if (per === 'lady' && toward < -0.25) for (let k = 0; k < 5; k++) dot(mid(Bk(0), 0, 0.12 + k * 0.15), 0.017 * s, hex6(o.shirt, -0.4));
          band(0.8, 0.93, o.accent ?? o.shirt);
          rowLine(0.8, INK, LW * 0.5);
          rowLine(0.93, INK, LW * 0.5);
          break;
        default:
      }
    };
    // What hangs over the outline: straps and strips below the waist, a broad collar, a bandana.
    const periodOver = (): void => {
      switch (per) {
        case 'legionary':
          if (chest)
            for (const a of [-0.24, -0.08, 0.08, 0.24]) {
              const a1 = mid(F(a), 0, 1.42);
              strap(mid(F(a), 0, 0.97), a1, '#5A3A22', 0.035 * s);
              dot(a1, 0.02 * s, '#D9B54A');
            }
          break;
        case 'hoplite':
          // Leather strips right round below the breastplate.
          for (let a = -1.05; a <= 1.06; a += 0.3) fillPoly([mid(a - 0.12, 0, 0.92), mid(a + 0.12, 0, 0.92), mid(a + 0.12, 0, 1.32), mid(a - 0.12, 0, 1.32)], '#E2D2A8', 0.7);
          break;
        case 'pharaoh':
        case 'egyptian': {
          // A broad collar of coloured bead rows round the neck (seen from every side).
          const cols = per === 'pharaoh' ? ['#E2B33C', '#2E4E9A', '#C0472E', '#2E8A7A', '#E2B33C'] : ['#2E4E9A', '#C0472E', '#E2B33C'];
          const step = per === 'pharaoh' ? 0.14 : 0.2;
          const rot = Math.atan2(ay, ax) - Math.PI / 2;
          const cx = n[0] + (ax / len) * 0.02 * s;
          const cy = n[1] + (ay / len) * 0.02 * s;
          cols.forEach((col, k) => {
            const f = 1 - k * step;
            ctx.beginPath();
            ctx.ellipse(cx, cy, wt * 1.12 * f, 0.3 * s * f, rot, 0, Math.PI);
            ctx.closePath();
            ctx.fillStyle = col;
            ctx.fill();
            ctx.lineWidth = LW * (k ? 0.45 : 1);
            ctx.strokeStyle = INK;
            ctx.stroke();
          });
          ctx.fillStyle = '#F4EEDD';
          const cr = Math.cos(rot);
          const sr = Math.sin(rot);
          for (let k = 1; k < 12; k++) {
            const th = (k / 12) * Math.PI;
            const ex = Math.cos(th) * wt * 1.12 * (1 - step / 2);
            const ey = Math.sin(th) * 0.3 * s * (1 - step / 2);
            ctx.beginPath();
            ctx.arc(cx + ex * cr - ey * sr, cy + ex * sr + ey * cr, 0.014 * s, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'monk':
          if (chest) {
            strap(mid(F(0.32), 0, 0.92), mid(F(0.38), 0, 1.6), o.accent ?? '#D8C9A3', 0.03 * s);
            dot(mid(F(0.38), 0, 1.6), 0.025 * s, o.accent ?? '#D8C9A3');
          }
          break;
        case 'hanfu':
          if (chest)
            for (const [a, e] of [[0.1, 1.7], [-0.04, 1.55]]) strap(mid(F(a), 0, 0.8), mid(F(a + 0.05), 0, e), o.accent ?? '#E8D9B0', 0.045 * s);
          break;
        case 'pirate':
          if (chest) {
            strap(mid(F(0.55), 0, 0.85), mid(F(0.62), 0, 1.45), o.accent ?? '#B3262B', 0.055 * s);
            dot(mid(F(0.55), 0, 0.84), 0.04 * s, o.accent ?? '#B3262B');
          }
          break;
        case 'cowboy':
          if (chest) {
            fillPoly([mid(F(-0.42), 0, -0.07), mid(F(0.42), 0, -0.07), mid(F(0.06), 0, 0.34)], o.accent ?? '#B0262B', 0.7);
            for (const [a, f] of [[-0.2, 0.02], [0.18, 0.04], [0.02, 0.16], [-0.05, 0.02]]) {
              const c = mid(F(a), 0, f);
              ctx.beginPath();
              ctx.arc(c[0], c[1], 0.012 * s, 0, Math.PI * 2);
              ctx.fillStyle = '#F4F1EA';
              ctx.fill();
            }
          } else if (toward < -0.25) fillPoly([mid(Bk(-0.22), 0, -0.06), mid(Bk(0.22), 0, -0.06), mid(Bk(0), 0, 0.14)], o.accent ?? '#B0262B', 0.7);
          break;
        default:
      }
    };
    if (per) periodBase();
    // Shading down one side, from the mood's sun.
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.moveTo(pts[3][0], pts[3][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.lineTo(pts[2][0] + nx * wb * 0.55, pts[2][1] + ny * wb * 0.55);
    ctx.lineTo(pts[3][0] + nx * wt * 0.55, pts[3][1] + ny * wt * 0.55);
    ctx.fill();
    // Cloth (2026-12-14, after Segment Zero's people): light from above fading down the body, a weave, a darker hem
    // and two soft folds at the waist, so a shirt reads as fabric and not a flat colour.
    const lg = ctx.createLinearGradient(n[0], n[1], p[0], p[1] + 0.08 * s);
    lg.addColorStop(0, 'rgba(255,255,255,0.13)');
    lg.addColorStop(0.45, 'rgba(255,255,255,0)');
    lg.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = lg;
    ctx.fillRect(Math.min(n[0], p[0]) - wb * 1.6, Math.min(n[1], p[1]) - wb, wb * 3.2 + Math.abs(p[0] - n[0]), Math.abs(p[1] - n[1]) + wb * 2);
    const wv = weaveFor(ctx);
    if (wv) {
      ctx.fillStyle = wv;
      ctx.fillRect(Math.min(n[0], p[0]) - wb * 1.6, Math.min(n[1], p[1]) - wb, wb * 3.2 + Math.abs(p[0] - n[0]), Math.abs(p[1] - n[1]) + wb * 2);
    }
    {
      const h0 = mid(-1.5, 0, 0.93);
      const h1 = mid(1.5, 0, 0.93);
      const h2 = mid(1.5, 0, 1.3);
      const h3 = mid(-1.5, 0, 1.3);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.beginPath();
      ctx.moveTo(...h0);
      ctx.lineTo(...h1);
      ctx.lineTo(...h2);
      ctx.lineTo(...h3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.16)';
      ctx.lineWidth = LW * 0.45;
      for (const sx of [-1, 1]) {
        const f0 = mid(sx * 0.62, 0, 0.66);
        const f1 = mid(sx * 0.38, 0, 0.86);
        ctx.beginPath();
        ctx.moveTo(...f0);
        ctx.quadraticCurveTo(...mid(sx * 0.56, 0, 0.78), ...f1);
        ctx.stroke();
      }
    }
    if (chest && !o.coat && !o.apron && !o.vest && !o.ownFront && toward > 0.5) {
      // A round neckline, and a pocket on the chest.
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = LW * 0.5;
      const c0 = mid(F(0), 0, 0);
      ctx.beginPath();
      ctx.ellipse(c0[0], c0[1], wt * 0.34 * fw, wt * 0.2, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
      if (!o.tag && !o.medal && !o.badge && !o.stripe) {
        const pk = mid(F(0.42), 0, 0.3);
        ctx.strokeRect(pk[0] - wt * 0.14 * fw, pk[1] - wt * 0.1, wt * 0.28 * fw, wt * 0.24);
      }
    }
    if (chest) {
      // A coat (or a vest) open over the shirt.
      if ((o.coat || o.vest) && !o.ownFront) {
        ctx.fillStyle = o.shirt;
        ctx.beginPath();
        const [a1, a2] = [mid(F(-0.22), 0, 0), mid(F(0.22), 0, 0)];
        const c = mid(F(0), 0, 0.62);
        ctx.moveTo(a1[0], a1[1]);
        ctx.lineTo(a2[0], a2[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = LW * 0.7;
        ctx.beginPath();
        const low = mid(F(0), 0, 1);
        ctx.moveTo(c[0], c[1]);
        ctx.lineTo(low[0], low[1]);
        ctx.stroke();
      }
      if (o.collar) {
        ctx.fillStyle = o.collar;
        for (const sx of [-1, 1]) {
          const a = mid(F(sx * 0.05), 0, 0);
          const b2 = mid(F(sx * 0.5), 0, 0.02);
          const c = mid(F(sx * 0.12), 0, 0.22);
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b2[0], b2[1]);
          ctx.lineTo(c[0], c[1]);
          ctx.fill();
        }
      }
      if (o.apron) {
        ctx.fillStyle = '#F4F1EA';
        const a = mid(F(-0.6), 0, 0.32);
        const b2 = mid(F(0.6), 0, 0.32);
        const c = mid(F(0.7), 0, 1.15);
        const d = mid(F(-0.7), 0, 1.15);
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
          const b2 = mid(F(o.coat ? 0.18 : 0), 0, f);
          ctx.beginPath();
          ctx.arc(b2[0], b2[1], 0.026 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (o.sash) {
        ctx.strokeStyle = '#D8452E';
        ctx.lineWidth = 0.09 * s;
        const a = mid(F(0.9), 0, 0.02);
        const b2 = mid(F(-0.9), 0, 0.8);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b2[0], b2[1]);
        ctx.stroke();
      }
      if (o.stripes && !o.ownFront) {
        ctx.fillStyle = o.stripes;
        for (const v of [0.2, 0.46, 0.72]) {
          const q = [mid(-1.3, 0, v), mid(1.3, 0, v), mid(1.3, 0, v + 0.1), mid(-1.3, 0, v + 0.1)];
          ctx.beginPath();
          ctx.moveTo(q[0][0], q[0][1]);
          for (const p of q.slice(1)) ctx.lineTo(p[0], p[1]);
          ctx.fill();
        }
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
        const c = mid(F(0.42), 0, 0.3);
        ctx.fillStyle = '#FBFAF5';
        ctx.fillRect(c[0] - 0.075 * s, c[1] - 0.035 * s, 0.15 * s, 0.07 * s);
        ctx.lineWidth = LW * 0.5;
        ctx.strokeStyle = INK;
        ctx.strokeRect(c[0] - 0.075 * s, c[1] - 0.035 * s, 0.15 * s, 0.07 * s);
        ctx.fillStyle = '#2F6FD0';
        ctx.fillRect(c[0] - 0.075 * s, c[1] - 0.035 * s, 0.15 * s, 0.022 * s);
      }
      if (o.tie) {
        const c = mid(F(0), 0, 0.04);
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
        const b2 = mid(F(-0.42), 0, 0.26);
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
    if (per) periodDetails();
    ctx.restore();
    // The outline goes round the body itself (it went round whatever was painted on it last: a line down the shirt).
    bodyPath();
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    if (per) periodOver();
    if (o.scarf) {
      ctx.fillStyle = o.hat === 'pilot' ? '#F4F1EA' : o.hatColor;
      ctx.beginPath();
      ctx.ellipse(n[0], n[1] + 0.02 * s, across * 0.42 * s, 0.07 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = LW * 0.8;
      ctx.stroke();
    }
  };

  // The body's lines as drawBody has them (neck, pelvis, which way is down it and across it, the bean's widths), and
  // where the chest faces, for what hangs below the body.
  const G = ((): { n: Pt; p: Pt; ux: number; uy: number; nx: number; ny: number; wt: number; wb: number } => {
    const n = P(J.neck);
    const p = P(J.pelvis);
    const ax = (p[0] - n[0]) || 0.0001;
    const ay = p[1] - n[1];
    const len = Math.hypot(ax, ay) || 1;
    const wt = (across * s) / 2 * 0.9;
    return { n, p, ux: ax / len, uy: ay / len, nx: -ay / len, ny: ax / len, wt, wb: wt * 1.16 };
  })();
  const fwO = Math.max(0.3, Math.min(1, Math.abs(toward) * 1.1));
  const fcO = -Math.max(-1, Math.min(1, sideways)) * 0.62 * (1 - fwO * 0.5);
  const FO = (a: number): number => fcO + a * fwO;
  const chestO = !back && toward > -0.25;
  const inkSeg = (a: Pt, b2: Pt, col: string, w: number): void => {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b2[0], b2[1]);
    ctx.stroke();
  };

  /**
   * A robe, a skirt, a tunic's lower half or a coat's tails (2026-12-14): the hull of the hips, the knees and the hem
   * round each foot, so it follows the hips, swings out with each stride, drapes over the knees when sitting (the hem
   * at the shins) and lets the feet show under a long hem. Drawn over the legs, under the body.
   */
  const drawRobe = (rb: Robe): void => {
    const { p, ux, uy, nx, ny, wb } = G;
    const ps: Pt[] = [];
    const hems: Pt[] = [];
    for (const i of [0, 1]) {
      const hip = P(J.hip[i]);
      const kn = P(J.knee[i]);
      const ft = P(J.foot[i]);
      let hp: Pt;
      let d: Pt;
      if (rb.len >= 1) {
        hp = [ft[0], ft[1] - 0.045 * s];
        d = [ft[0] - kn[0], ft[1] - kn[1]];
      } else if (rb.len <= 0.5) {
        hp = lp(hip, kn, rb.len * 2);
        d = [kn[0] - hip[0], kn[1] - hip[1]];
      } else {
        hp = lp(kn, ft, (rb.len - 0.5) * 2);
        d = [ft[0] - kn[0], ft[1] - kn[1]];
      }
      const dl = Math.hypot(d[0], d[1]) || 1;
      const pad = (0.11 + rb.flare * 0.4) * s;
      ps.push([hp[0] - (d[1] / dl) * pad, hp[1] + (d[0] / dl) * pad], [hp[0] + (d[1] / dl) * pad, hp[1] - (d[0] / dl) * pad]);
      hems.push(hp);
      if (rb.len > 0.5) {
        const tx = kn[0] - hip[0];
        const ty = kn[1] - hip[1];
        const tl = Math.hypot(tx, ty) || 1;
        ps.push([kn[0] - (ty / tl) * 0.11 * s, kn[1] + (tx / tl) * 0.11 * s], [kn[0] + (ty / tl) * 0.11 * s, kn[1] - (tx / tl) * 0.11 * s]);
      }
    }
    const hc = lp(hems[0], hems[1], 0.5);
    const hw = wb * (1 + rb.flare * 2.2);
    // A point across the robe: a > 0 the picture's left (as on the body), down = further down the body.
    const at = (c: Pt, a: number, w: number, down = 0): Pt => [c[0] + nx * a * w + ux * down, c[1] + ny * a * w + uy * down];
    ps.push(at(hc, 1, hw), at(hc, -1, hw));
    for (const sx of [-1, 1]) ps.push(at(p, sx, wb * 0.9, -0.14 * s), at(p, sx, wb * (1 + rb.flare * 0.4), 0.08 * s));
    const hull = hullOf(ps);
    if (hull.length < 3) return;
    const xs = hull.map((q) => q[0]);
    const ys = hull.map((q) => q[1]);
    const bx = Math.min(...xs) - 4;
    const by = Math.min(...ys) - 4;
    const bw = Math.max(...xs) - bx + 8;
    const bh = Math.max(...ys) - by + 8;
    // A coat's tails part in front below the waist.
    const open = rb.open && chestO && toward > 0.15;
    const w0 = at(p, FO(0), wb, 0.02 * s);
    const w1 = at(hc, FO(-0.45), hw, 0.25 * s);
    const w2 = at(hc, FO(0.45), hw, 0.25 * s);
    ctx.save();
    if (open) {
      const cut = new Path2D();
      cut.rect(0, 0, W, H);
      cut.moveTo(w0[0], w0[1]);
      cut.lineTo(w1[0], w1[1]);
      cut.lineTo(w2[0], w2[1]);
      cut.closePath();
      ctx.clip(cut, 'evenodd');
    }
    roundPoly(ctx, hull, 0.08 * s);
    ctx.fillStyle = rb.color;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Light across and a shadow under the body, then the weave.
    const g = ctx.createLinearGradient(...at(hc, 1, hw), ...at(hc, -1, hw));
    g.addColorStop(0, 'rgba(255,255,255,0.06)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(bx, by, bw, bh);
    const g2 = ctx.createLinearGradient(p[0], p[1], p[0] + ux * 0.3 * s, p[1] + uy * 0.3 * s);
    g2.addColorStop(0, 'rgba(0,0,0,0.2)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(bx, by, bw, bh);
    const wv = weaveFor(ctx);
    if (wv) {
      ctx.fillStyle = wv;
      ctx.fillRect(bx, by, bw, bh);
    }
    const soft = 'rgba(0,0,0,0.15)';
    // Which side of the robe each leg's hem is on.
    const sideOf = (q: Pt): number => Math.sign((q[0] - hc[0]) * nx + (q[1] - hc[1]) * ny);
    switch (rb.deco) {
      case 'folds':
        // Folds from the waist down to each foot, and one between them: they swing with the stride.
        for (const i of [0, 1]) inkSeg(at(p, (sideOf(hems[i]) || (i ? -1 : 1)) * 0.38, wb, 0.1 * s), lp(hems[i], hc, 0.25), soft, LW * 0.5);
        if (rb.len > 0.6) inkSeg(at(p, 0, wb, 0.25 * s), hc, soft, LW * 0.5);
        break;
      case 'pleats':
        for (let a = -1.2; a <= 1.21; a += 0.2) inkSeg(at(p, a, wb), at(hc, a, hw), 'rgba(0,0,0,0.12)', LW * 0.4);
        // A pharaoh's kilt: a gold panel down the front with blue stripes.
        if (rb.panel && chestO) {
          const q: Pt[] = [at(p, FO(-0.22), wb, -0.05 * s), at(p, FO(0.22), wb, -0.05 * s), at(hc, FO(0.32), hw, 0.05 * s), at(hc, FO(-0.32), hw, 0.05 * s)];
          ctx.beginPath();
          q.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
          ctx.fillStyle = rb.panel;
          ctx.fill();
          ctx.lineWidth = LW * 0.6;
          ctx.strokeStyle = INK;
          ctx.stroke();
          for (const f of [0.3, 0.55, 0.8]) inkSeg(lp(q[0], q[3], f), lp(q[1], q[2], f), '#2E4E9A', 0.03 * s);
        }
        break;
      case 'lames':
        // Armour skirt: rows of plates, split into panels, laced.
        for (const f of [0.3, 0.55, 0.8]) {
          const c = lp(p, hc, f);
          inkSeg(at(c, 3, hw), at(c, -3, hw), INK, LW * 0.5);
        }
        for (const a of [-0.5, 0, 0.5]) inkSeg(at(p, a, wb), at(hc, a, hw), INK, LW * 0.5);
        ctx.fillStyle = rb.panel ?? '#E6D7B0';
        for (const f of [0.18, 0.43, 0.68, 0.92])
          for (const a of [-0.75, -0.25, 0.25, 0.75]) {
            const c = lp(at(p, a, wb), at(hc, a, hw), f);
            ctx.beginPath();
            ctx.arc(c[0], c[1], 0.014 * s, 0, Math.PI * 2);
            ctx.fill();
          }
        break;
      case 'mail': {
        const mp = mailFor(ctx, s);
        if (mp) {
          ctx.fillStyle = mp;
          ctx.fillRect(bx, by, bw, bh);
        }
        break;
      }
      case 'fur':
        ctx.fillStyle = rb.panel ?? 'rgba(0,0,0,0.3)';
        for (const [a, f] of [[0.5, 0.35], [-0.4, 0.55], [0.1, 0.75], [-0.8, 0.25], [0.75, 0.8], [-0.2, 0.2]]) {
          const c = lp(at(p, a, wb), at(hc, a, hw), f);
          ctx.beginPath();
          ctx.ellipse(c[0], c[1], 0.045 * s, 0.03 * s, -0.3, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'slash':
        // Puffed trunk hose: gold showing through slashes all round.
        for (let a = -1.2; a <= 1.21; a += 0.4) inkSeg(at(p, a, wb, 0.04 * s), at(hc, a, hw), rb.panel ?? '#E2C36A', 0.032 * s);
        break;
      case 'split':
        if (chestO) inkSeg(at(p, FO(0), wb, 0.06 * s), at(hc, FO(0), hw, 0.2 * s), INK, LW * 0.8);
        break;
      case 'wrap':
        // A wrapped robe's overlapping edge, carrying on from the crossed collar.
        if (chestO) {
          const a0 = at(p, FO(0.12), wb, -0.1 * s);
          const a1 = at(hc, FO(0.45), hw, 0.2 * s);
          if (rb.trim) inkSeg(a0, a1, rb.trim, 0.07 * s);
          inkSeg(a0, a1, INK, LW * 0.6);
        }
        break;
      default:
    }
    if (rb.trim) {
      const th = 0.07 * s;
      ctx.beginPath();
      const q = [at(hc, 4, hw, -th), at(hc, -4, hw, -th), at(hc, -4, hw, 0.8 * s), at(hc, 4, hw, 0.8 * s)];
      q.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = rb.trim;
      ctx.fill();
      inkSeg(q[0], q[1], 'rgba(0,0,0,0.35)', LW * 0.45);
    }
    ctx.restore();
    roundPoly(ctx, hull, 0.08 * s);
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
    if (open) {
      // The inner edges of the opening, inside the robe.
      ctx.save();
      roundPoly(ctx, hull, 0.08 * s);
      ctx.clip();
      inkSeg(w0, w1, INK, LW * 1.6);
      inkSeg(w0, w2, INK, LW * 1.6);
      ctx.restore();
    }
    // A fur's ragged hem: tufts hanging over the edge.
    if (rb.deco === 'fur') {
      const A = at(hc, 1, hw, -0.03 * s);
      const B2 = at(hc, -1, hw, -0.03 * s);
      for (let q = 0; q < 7; q++) {
        const l0 = lp(A, B2, q / 7);
        const l1 = lp(A, B2, (q + 1) / 7);
        const c = lp(l0, l1, 0.5);
        const tip: Pt = [c[0] + ux * 0.09 * s, c[1] + uy * 0.09 * s];
        ctx.beginPath();
        ctx.moveTo(l0[0], l0[1]);
        ctx.lineTo(tip[0], tip[1]);
        ctx.lineTo(l1[0], l1[1]);
        ctx.fillStyle = rb.color;
        ctx.fill();
        ctx.lineWidth = LW * 0.8;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
    }
  };

  /** A cloak from the shoulders: behind the body seen from the front or the side (trailing back), over it from behind. */
  const drawCloak = (c: { color: string; len: number }, front: boolean): void => {
    const { n, p, nx, ny, wb } = G;
    const S0 = P(J.sh[0]);
    const S1 = P(J.sh[1]);
    const drift = -Math.max(-1, Math.min(1, sideways)) * 0.26 * s * (front ? 0.3 : 1);
    const sway = Math.sin(t * 1.7 + seed) * 0.025 * s;
    const hl = lp(legAt(0, c.len), legAt(1, c.len), 0.5);
    const hw = Math.max(wb * 1.3, Math.abs(S0[0] - S1[0]) / 2 + 0.16 * s);
    const hc: Pt = [hl[0] + drift + sway, hl[1]];
    const at = (q: Pt, a: number, w: number): Pt => [q[0] + nx * a * w, q[1] + ny * a * w];
    const out = (q: Pt): Pt => [q[0] + (Math.sign(q[0] - n[0]) || 0) * 0.07 * s, q[1] - 0.05 * s];
    const hips: Pt = [p[0] + drift * 0.5, p[1]];
    const hull = hullOf([out(S0), out(S1), [n[0], n[1] - 0.02 * s], at(hips, 1, wb * 1.2), at(hips, -1, wb * 1.2), at(hc, 1, hw), at(hc, -1, hw)]);
    if (hull.length < 3) return;
    roundPoly(ctx, hull, 0.12 * s);
    ctx.fillStyle = c.color;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const xs = hull.map((q) => q[0]);
    const ys = hull.map((q) => q[1]);
    const bx = Math.min(...xs) - 4;
    const by = Math.min(...ys) - 4;
    const bw = Math.max(...xs) - bx + 8;
    const bh = Math.max(...ys) - by + 8;
    // The inside of a cloak seen behind someone is in its own shadow.
    if (!front) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(bx, by, bw, bh);
    }
    const wv = weaveFor(ctx);
    if (wv) {
      ctx.fillStyle = wv;
      ctx.fillRect(bx, by, bw, bh);
    }
    const top = lp(S0, S1, 0.5);
    for (const a of [-0.55, 0, 0.55]) inkSeg(at(top, a, wb * 0.6), at(hc, a * 1.1, hw), 'rgba(0,0,0,0.16)', LW * 0.55);
    ctx.restore();
    roundPoly(ctx, hull, 0.12 * s);
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };

  /** A noble's short cape over the left shoulder, down to the hip. */
  const drawCape = (): void => {
    const { n, p } = G;
    const S0 = P(J.sh[0]);
    const H0 = P(J.hip[0]);
    const out = Math.sign(S0[0] - n[0]) || 1;
    const lo = lp(S0, H0, 0.85);
    const hull = hullOf([
      [lp(n, S0, 0.2)[0], n[1] - 0.06 * s],
      [S0[0] + out * 0.13 * s, S0[1] - 0.05 * s],
      [lo[0] + out * 0.18 * s, lo[1]],
      [lo[0] - out * 0.12 * s, lo[1] + 0.06 * s],
      lp(n, p, 0.5),
    ]);
    roundPoly(ctx, hull, 0.07 * s);
    ctx.fillStyle = o.accent ?? '#1E1A22';
    ctx.fill();
    ctx.save();
    ctx.clip();
    const wv = weaveFor(ctx);
    if (wv) {
      ctx.fillStyle = wv;
      ctx.fillRect(Math.min(n[0], lo[0]) - 0.5 * s, n[1] - 0.2 * s, 1.0 * s + Math.abs(lo[0] - n[0]), Math.abs(lo[1] - n[1]) + 0.4 * s);
    }
    inkSeg([S0[0], S0[1]], [lo[0] + out * 0.06 * s, lo[1]], 'rgba(255,255,255,0.12)', LW * 0.6);
    ctx.restore();
    roundPoly(ctx, hull, 0.07 * s);
    ctx.lineWidth = LW;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };

  /** What goes over the near arm, before the head: shoulder plates, a fur mantle, a cape on the near shoulder. */
  const drawOver = (): void => {
    const { n, ux, uy, wt } = G;
    const S0 = P(J.sh[0]);
    const S1 = P(J.sh[1]);
    if (o.period === 'legionary')
      for (const i of arms) {
        const sh = P(J.sh[i]);
        ctx.beginPath();
        ctx.ellipse(sh[0], sh[1] + 0.05 * s, 0.15 * s, 0.11 * s, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fillStyle = '#B5BDC6';
        ctx.fill();
        ctx.lineWidth = LW;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.lineWidth = LW * 0.5;
        for (const k of [0.04, 0.08]) {
          ctx.beginPath();
          ctx.ellipse(sh[0], sh[1] + 0.05 * s + k * s, 0.15 * s, 0.11 * s, 0, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
        }
      }
    if (o.period === 'viking') {
      // A fur mantle on the shoulders: a ragged ring round the neck, and a plain round pin.
      const cx = n[0] + ux * 0.05 * s;
      const cy = n[1] + uy * 0.05 * s;
      const rx = Math.max(wt * 1.22, Math.abs(S0[0] - S1[0]) / 2 + 0.13 * s);
      const ry = 0.17 * s;
      ctx.beginPath();
      for (let k = 0; k < 32; k++) {
        const th = (k / 32) * Math.PI * 2;
        const rr = k % 2 ? 0.88 : 1;
        const x = cx + Math.cos(th) * rx * rr;
        const y = cy + Math.sin(th) * ry * rr;
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = o.accent ?? '#8A7A66';
      ctx.fill();
      ctx.lineWidth = LW;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = LW * 0.5;
      for (let k = 0; k < 9; k++) {
        const th = Math.PI * (0.1 + (k / 8) * 0.8);
        const x = cx + Math.cos(th) * rx * 0.8;
        const y = cy + Math.sin(th) * ry * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y - 0.03 * s);
        ctx.lineTo(x + 0.01 * s, y + 0.03 * s);
        ctx.stroke();
      }
      if (chestO) {
        const pin = lp(n, S1, 0.55);
        ctx.beginPath();
        ctx.arc(pin[0], pin[1] + 0.12 * s, 0.035 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#C9CED4';
        ctx.fill();
        ctx.lineWidth = LW * 0.6;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
    }
    if (o.period === 'noble' && arms[1] === 0) drawCape();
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
    // Brimmed hats leave the hair showing under them; wreaths, bands and hoods down leave all of it.
    const brim = BRIM_HATS.includes(o.hat);
    const covered = !OPEN_HATS.includes(o.hat) && !brim;
    // Long hair falls behind the head.
    if (l.hair === 'long' && !HIDE_LONG.includes(o.hat)) {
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
    // The other cuts' parts behind the head (2026-12-15): an afro's mass, a bob to the jaw, a bun on top, braids and a
    // ponytail hanging down.
    if (l.hair !== 'none' && !HIDE_LONG.includes(o.hat)) {
      ctx.fillStyle = hair;
      ctx.lineWidth = LW;
      ctx.strokeStyle = INK;
      const px = profile ? -look2d : 0;
      const shape = (draw: () => void): void => {
        ctx.beginPath();
        draw();
        ctx.fill();
        ctx.stroke();
      };
      if (l.hair === 'afro' && !covered) shape(() => ctx.ellipse(px * r * 0.15, -r * 0.3, r * 1.42, r * 1.22, 0, 0, Math.PI * 2));
      else if (l.hair === 'afro') shape(() => ctx.ellipse(px * r * 0.2, -r * 0.05, r * 1.3, r * 0.95, 0, 0, Math.PI * 2));
      if (l.hair === 'bob')
        shape(() => {
          ctx.ellipse(px * r * 0.15, -r * 0.08, r * 1.14, r * 1.04, 0, 0, Math.PI * 2);
          for (const sx of back ? [-1, 1] : profile ? [-look2d] : [-1, 1]) ctx.roundRect(sx * r * (profile ? 0.5 : 0.8) - r * 0.32, -r * 0.2, r * 0.64, r * 0.95, r * 0.25);
        });
      if (l.hair === 'bun' && !covered) shape(() => ctx.arc(px * r * 0.3, -r * 1.12, r * 0.36, 0, Math.PI * 2));
      if (l.hair === 'braids')
        for (const sx of back ? [-1, 1] : profile ? [-look2d] : [-1, 1])
          for (let i = 0; i < 5; i++) shape(() => ctx.ellipse(sx * r * (profile ? 0.55 : 0.86), r * (0.15 + i * 0.27), r * 0.17, r * 0.16, 0, 0, Math.PI * 2));
      if (l.hair === 'ponytail') {
        if (profile || back) shape(() => ctx.roundRect((profile ? -look2d * r * 1.05 : 0) - r * 0.2, -r * 0.35, r * 0.4, r * 1.35, r * 0.2));
        else shape(() => ctx.ellipse(r * 0.92, r * 0.55, r * 0.2, r * 0.42, -0.2, 0, Math.PI * 2));
      }
    }
    // What hangs behind the head (a headcloth's lappets, a mail neck guard, a hood down, a bonnet's crown).
    drawHatBack(ctx, r, o, back, profile ? look2d : 0, s);
    // Ears.
    ctx.fillStyle = l.skin;
    ctx.strokeStyle = INK;
    ctx.lineWidth = LW;
    if (!back && !profile && !EARLESS.includes(o.hat)) {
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
        // Clipped close or shaved at the sides: a thinner cap; a fringe (bob) comes further down.
        if (l.hair === 'buzz' || l.hair === 'mohawk') ctx.ellipse(0, -r * 0.86, r * 1.02, r * 0.36, 0, 0, Math.PI * 2);
        else if (l.hair === 'bob') ctx.ellipse(0, -r * 0.6, r * 1.06, r * 0.6, 0, 0, Math.PI * 2);
        else ctx.ellipse(0, -r * 0.72, r * 1.05, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        if (l.hair === 'side') {
          ctx.beginPath();
          ctx.ellipse(-r * 0.3, -r * 0.48, r * 0.62, r * 0.3, 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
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
    if (l.hair === 'mohawk' && !covered && !brim) {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.roundRect(-r * 0.17 + (profile ? -look2d * r * 0.1 : 0), -r * 1.42, r * 0.34, r * 0.6, r * 0.12);
      ctx.fill();
      ctx.stroke();
    }
    if (l.hair === 'curly' && !covered && !brim) {
      ctx.fillStyle = hair;
      for (let q = 0; q < 9; q++) {
        const th = Math.PI * (1.08 + (q / 8) * 0.84);
        ctx.beginPath();
        ctx.arc(Math.cos(th) * r * 0.9, Math.sin(th) * r * 0.92, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (l.hair === 'spiky' && !covered && !brim) {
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
    if (!back) drawFace(ctx, r, face, profile ? look2d : 0, hSide * (profile ? 0 : 1), o, l.skin, t, seed, l.hairColor);
    drawHat(ctx, r, o, back, profile ? look2d : 0, profile ? 0 : hSide);
    ctx.restore();
  };

  // A cloak hangs behind everything, except seen from behind, when it covers the back.
  const cloakFront = toward < -0.2;
  if (o.cloak && !cloakFront) drawCloak(o.cloak, false);
  for (const i of legs) drawLeg(i);
  const onCall = !!face.call && !back;
  if (o.period === 'noble' && arms[1] !== 0) drawCape();
  // Robes and skirts over the legs, under the body. Side on, the far arm (and its hand) goes behind the robe too; from
  // the front both hands stay in front of it.
  const robeFirst = Math.abs(sideways) < 0.5;
  if (robeFirst) for (const rb of o.robes) drawRobe(rb);
  if (!(onCall && arms[0] === 1)) drawArm(arms[0], true);
  if (!robeFirst) for (const rb of o.robes) drawRobe(rb);
  // From behind, the near arm is also behind the body only when it points away.
  drawBody();
  if (o.cloak && cloakFront) drawCloak(o.cloak, true);
  if (!(onCall && arms[1] === 1)) drawArm(arms[1], false);
  if (o.period) drawOver();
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

function drawFace(ctx: CanvasRenderingContext2D, r: number, f: FlatFace, profile: number, turn: number, o: Outfit, skin: string, t: number, seed: number, hairColor = '#4A3424'): void {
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
  // An eyepatch over the left eye (the picture's right from the front), its strap round the head; side on, the patch
  // shows only when that side is turned to us, otherwise just the strap across the temple.
  if (o.eyepatch) {
    ctx.lineWidth = LW * 0.9;
    ctx.strokeStyle = INK;
    if (profile > 0) {
      ctx.beginPath();
      ctx.moveTo(r * 0.62, -r * 0.5);
      ctx.lineTo(-r * 0.86, -r * 0.22);
      ctx.stroke();
    } else {
      const x = ex(profile ? 0 : 1);
      ctx.beginPath();
      if (profile) {
        ctx.moveTo(x, eyeY);
        ctx.lineTo(r * 0.84, -r * 0.3);
      } else {
        ctx.moveTo(x - r * 0.1, eyeY - r * 0.1);
        ctx.lineTo(-r * 0.62, -r * 0.8);
        ctx.moveTo(x + r * 0.12, eyeY - r * 0.04);
        ctx.lineTo(r * 0.98, eyeY - r * 0.12);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, eyeY, r * 0.17, r * 0.15, 0, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
    }
  }
  if (o.glasses || o.goggles) {
    ctx.lineWidth = LW * (o.goggles ? 1.4 : 0.9);
    for (const sx of sides) {
      const x = ex(profile ? 0 : sx);
      ctx.beginPath();
      // Side on (2026-12-14, the user: things on faces break sideways): the lens is seen edge on, and the arm runs back to the ear.
      if (profile) ctx.ellipse(x + profile * r * 0.1, eyeY, r * (o.goggles ? 0.1 : 0.07), r * (o.goggles ? 0.2 : 0.17), 0, 0, Math.PI * 2);
      else ctx.arc(x, eyeY, r * (o.goggles ? 0.2 : 0.17), 0, Math.PI * 2);
      if (profile) {
        ctx.moveTo(x + profile * r * 0.04, eyeY);
        ctx.lineTo(-profile * r * 0.42, eyeY - r * 0.04);
      }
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
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.ellipse(mx, my - r * 0.14, r * (profile ? 0.2 : 0.32), r * 0.1, 0, Math.PI, 0);
    ctx.fill();
  }
  if (o.beard) {
    // The beard (2026-12-14): the colour of the hair, kept inside the head, and along the jaw when side on (a front
    // beard stuck to a turned face read as a patch on the cheek).
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.98, r, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    if (profile) ctx.ellipse(profile * r * 0.36, r * 0.6, r * 0.66, r * 0.4, profile * 0.3, 0, Math.PI * 2);
    else ctx.ellipse(shift * 0.85, r * 0.66, r * 0.74, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (o.goatee || o.stubble) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.98, r, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    if (o.goatee) ctx.ellipse(mx, my + r * 0.24, r * (profile ? 0.12 : 0.16), r * 0.15, 0, 0, Math.PI * 2);
    else {
      ctx.globalAlpha = 0.22;
      if (profile) ctx.ellipse(profile * r * 0.36, r * 0.6, r * 0.66, r * 0.4, profile * 0.3, 0, Math.PI * 2);
      else ctx.ellipse(shift * 0.85, r * 0.66, r * 0.74, r * 0.42, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }
  const w = profile ? r * 0.2 : r * 0.32;
  ctx.lineWidth = LW;
  ctx.strokeStyle = INK;
  // Talking: the mouth they have, opened as far as the syllable (a smile talks in a D, the rest in an oval).
  const tk = f.talk ?? 0;
  if (tk > 0.12 && f.mouth !== 'wide' && f.mouth !== 'grin') {
    const glad = f.mouth === 'smile' || f.mouth === 'smirk' || f.eyes === 'happy';
    const tw = w * (glad ? 0.62 : 0.48);
    const th = r * (0.05 + 0.12 * Math.min(1, tk));
    const mouthPath = (): void => {
      ctx.beginPath();
      if (glad) {
        ctx.moveTo(mx - tw, my - th * 0.4);
        ctx.quadraticCurveTo(mx, my - th * 0.15, mx + tw, my - th * 0.4);
        ctx.bezierCurveTo(mx + tw * 0.9, my + th * 1.15, mx - tw * 0.9, my + th * 1.15, mx - tw, my - th * 0.4);
        ctx.closePath();
      } else ctx.ellipse(mx, my, tw, th, 0, 0, Math.PI * 2);
    };
    mouthPath();
    ctx.fillStyle = '#5A1E22';
    ctx.fill();
    if (tk > 0.45) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#E2707A';
      ctx.beginPath();
      ctx.ellipse(mx, my + th * 0.8, tw * 0.55, th * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    mouthPath();
    ctx.lineWidth = LW;
    ctx.stroke();
  } else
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
      const hh = f.mouth === 'wide' ? r * 0.27 : r * 0.26;
      const top = my - hh * 0.45;
      const lips = (): void => {
        ctx.beginPath();
        if (f.mouth === 'wide') ctx.ellipse(mx, my, w * 1.05, hh, 0, 0, Math.PI * 2);
        else {
          ctx.moveTo(mx - w * 1.15, top - r * 0.04);
          ctx.quadraticCurveTo(mx, top + r * 0.05, mx + w * 1.15, top - r * 0.04);
          ctx.bezierCurveTo(mx + w * 1.05, my + hh * 0.9, mx - w * 1.05, my + hh * 0.9, mx - w * 1.15, top - r * 0.04);
        }
        ctx.closePath();
      };
      lips();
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
      // The line round the lips, not round the tongue (the last path drawn).
      lips();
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

/**
 * What of a headdress hangs behind the head (2026-12-14): a headcloth's lappets, a mail neck guard, a hood down, a
 * headscarf's drape, a bonnet's crown, a caveman's mane. Painted before the head, so the face is always in front.
 * Units are the head's radius; profile is +1 / -1 for the way a side-on head faces.
 */
function drawHatBack(ctx: CanvasRenderingContext2D, r: number, o: Outfit, back: boolean, profile: number, s: number): void {
  const c = o.hatColor;
  const X = (x: number): number => (profile || 1) * x;
  const poly = (q: Array<[number, number]>): void => {
    ctx.beginPath();
    q.forEach(([x, y], k) => (k ? ctx.lineTo(x * r, y * r) : ctx.moveTo(x * r, y * r)));
    ctx.closePath();
  };
  const fsc = (col: string): void => {
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };
  const stripes = (base: string, line: string): void => {
    ctx.fillStyle = base;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = line;
    for (let y = -2.2; y < 2.4; y += 0.2) ctx.fillRect(-2.5 * r, y * r, 5 * r, 0.09 * r);
    ctx.restore();
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };
  switch (o.hat) {
    case 'nemes': {
      const blue = '#2E4E9A';
      if (back) {
        poly([[-1.15, -0.3], [-1.38, 1.25], [1.38, 1.25], [1.15, -0.3]]);
        stripes(c, blue);
        poly([[-0.16, 0.9], [0.16, 0.9], [0.12, 1.75], [-0.12, 1.75]]);
        fsc(c);
      } else if (profile) {
        poly([[X(-0.55), -0.55], [X(-1.3), 0.5], [X(-0.95), 1.15], [X(-0.25), 0.7]]);
        stripes(c, blue);
        poly([[X(-0.35), 0.25], [X(0.18), 0.25], [X(0.22), 1.6], [X(-0.38), 1.6]]);
        stripes(c, blue);
      } else
        for (const sx of [-1, 1]) {
          poly([[sx * 0.95, -0.3], [sx * 1.32, 0.3], [sx * 1.38, 1.58], [sx * 0.62, 1.58], [sx * 0.6, 0.6]]);
          stripes(c, blue);
        }
      break;
    }
    case 'bascinet': {
      // A mail neck guard, round the sides and under the chin.
      ctx.beginPath();
      if (profile) {
        poly([[X(-1.0), -0.3], [X(-1.25), 1.2], [X(0.55), 1.42], [X(0.45), 0.85]]);
      } else {
        ctx.moveTo(-1.02 * r, -0.3 * r);
        ctx.lineTo(-1.3 * r, 1.25 * r);
        ctx.quadraticCurveTo(0, 1.55 * r, 1.3 * r, 1.25 * r);
        ctx.lineTo(1.02 * r, -0.3 * r);
        ctx.closePath();
      }
      ctx.fillStyle = '#9AA3AD';
      ctx.fill();
      const mp = mailFor(ctx, s);
      if (mp) {
        ctx.fillStyle = mp;
        ctx.fill();
      }
      ctx.lineWidth = r * 0.1;
      ctx.strokeStyle = INK;
      ctx.stroke();
      break;
    }
    case 'cowl':
      // A hood down: a soft roll round the neck, lying on the back.
      if (back) {
        ctx.beginPath();
        ctx.moveTo(-0.95 * r, 0.5 * r);
        ctx.quadraticCurveTo(-1.1 * r, 1.6 * r, 0, 1.95 * r);
        ctx.quadraticCurveTo(1.1 * r, 1.6 * r, 0.95 * r, 0.5 * r);
        ctx.closePath();
        fsc(c);
      } else {
        if (profile) {
          ctx.beginPath();
          ctx.ellipse(X(-0.6) * r, 0.75 * r, 0.7 * r, 0.55 * r, 0, 0, Math.PI * 2);
          fsc(c);
        }
        ctx.beginPath();
        ctx.ellipse(0, 0.95 * r, (profile ? 0.95 : 1.15) * r, (profile ? 0.36 : 0.42) * r, 0, 0, Math.PI * 2);
        fsc(c);
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.lineWidth = r * 0.05;
        ctx.beginPath();
        ctx.ellipse(0, 0.95 * r, (profile ? 0.7 : 0.86) * r, 0.26 * r, 0, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      }
      break;
    case 'keffiyeh':
      // The headscarf falls behind the neck onto the shoulders.
      if (back) {
        poly([[-1.12, -0.4], [-1.5, 1.7], [1.5, 1.7], [1.12, -0.4]]);
        fsc(c);
      } else if (profile) {
        poly([[X(-0.2), -0.5], [X(-1.2), -0.3], [X(-1.5), 1.5], [X(-0.2), 1.45], [X(-0.05), 0.6]]);
        fsc(c);
      } else
        // From the front only the two ends show, falling onto the shoulders on each side; the chest stays clear.
        for (const sx of [-1, 1]) {
          poly([[sx * 1.0, -0.4], [sx * 1.38, 0.3], [sx * 1.46, 1.42], [sx * 0.78, 1.36], [sx * 0.72, 0.7]]);
          fsc(c);
        }
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.lineWidth = r * 0.05;
      for (const sx of profile ? [-profile] : [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx * 1.12 * r, 0.1 * r);
        ctx.lineTo(sx * 1.32 * r, 1.4 * r);
        ctx.stroke();
      }
      break;
    case 'bonnet':
      ctx.beginPath();
      if (back) ctx.ellipse(0, -0.2 * r, 1.15 * r, 1.12 * r, 0, 0, Math.PI * 2);
      else if (profile) ctx.ellipse(X(-0.3) * r, -0.25 * r, 1.12 * r, 1.1 * r, 0, 0, Math.PI * 2);
      else ctx.ellipse(0, -0.25 * r, 1.22 * r, 1.12 * r, 0, 0, Math.PI * 2);
      fsc(c);
      break;
    case 'mane': {
      // A shaggy mass of hair framing the face down to the jaw.
      const cx = profile ? X(-0.22) : 0;
      ctx.beginPath();
      const N = 22;
      for (let k = 0; k <= N; k++) {
        const th = Math.PI * 0.85 + (k / N) * Math.PI * 1.3;
        const rr = k % 2 ? 1.0 : 1.24;
        const x = cx + Math.cos(th) * rr * 1.02;
        const y = -0.1 + Math.sin(th) * rr * (Math.sin(th) > 0 ? 0.8 : 1.0);
        if (k) ctx.lineTo(x * r, y * r);
        else ctx.moveTo(x * r, y * r);
      }
      ctx.lineTo(cx * r, 0.3 * r);
      ctx.closePath();
      fsc(c);
      break;
    }
    default:
  }
}

function drawHat(ctx: CanvasRenderingContext2D, r: number, o: Outfit, back: boolean, profile: number, turn = 0): void {
  const c = o.hatColor;
  ctx.lineWidth = r * 0.1;
  ctx.strokeStyle = INK;
  ctx.fillStyle = c;
  const fs = (): void => {
    ctx.fill();
    ctx.stroke();
  };
  const brimX = profile ? profile * r * 0.5 : 0;
  // For the headwear of the past (2026-12-14): units of the head's radius, mirrored for a side view, and how far the
  // face has slid in a three-quarter view (as in drawFace), so nothing covers the eyes or the mouth.
  const X = (x: number): number => (profile || 1) * x;
  const shiftU = profile ? 0 : Math.max(-0.35, Math.min(0.35, turn)) * 0.6;
  const poly = (q: Array<[number, number]>): void => {
    ctx.beginPath();
    q.forEach(([x, y], k) => (k ? ctx.lineTo(x * r, y * r) : ctx.moveTo(x * r, y * r)));
    ctx.closePath();
  };
  const fsc = (col: string): void => {
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };
  const stripes = (base: string, line: string): void => {
    ctx.fillStyle = base;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = line;
    for (let y = -2.2; y < 2.4; y += 0.2) ctx.fillRect(-2.5 * r, y * r, 5 * r, 0.09 * r);
    ctx.restore();
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };
  // A crest running front to back: a fan seen from the side, a narrow brush from the front (wider as the head turns).
  const crest = (col: string, y0: number, hh: number): void => {
    const path = (): void => {
      ctx.beginPath();
      if (profile) ctx.ellipse(X(-0.08) * r, y0 * r, 1.02 * r, hh * r, 0, Math.PI, 0);
      else ctx.ellipse(0, y0 * r, (0.2 + Math.min(0.78, Math.abs(turn) * 0.9)) * r, hh * r, 0, Math.PI, 0);
      ctx.closePath();
    };
    path();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = r * 0.05;
    for (let k = -7; k <= 7; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 0.14 * r, y0 * r);
      ctx.lineTo(k * 0.22 * r, (y0 - hh - 0.1) * r);
      ctx.stroke();
    }
    ctx.restore();
    path();
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };
  switch (o.hat) {
    case 'laurel': {
      // A wreath of small leaves round the head, the two ends meeting over the brow.
      const leaf = (x: number, y: number, ang: number): void => {
        ctx.beginPath();
        ctx.ellipse(x * r, y * r, 0.17 * r, 0.075 * r, ang, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
        ctx.lineWidth = r * 0.04;
        ctx.strokeStyle = INK;
        ctx.stroke();
      };
      for (const sx of profile ? [0] : [-1, 1])
        for (let k = 0; k < 7; k++) {
          const tw = k % 2 ? 0.55 : -0.55;
          if (profile) {
            const b = Math.PI * (1 + (k / 6) * 0.72);
            leaf(X(-0.1 + Math.cos(b) * 0.95), -0.25 + Math.sin(b) * 0.72, Math.atan2(Math.cos(b) * 0.72, X(-Math.sin(b) * 0.95)) + tw);
          } else {
            const a = Math.PI * (1 + (k / 6) * 0.44);
            leaf(-sx * Math.cos(a), -0.2 + Math.sin(a) * 0.78, Math.atan2(Math.cos(a) * 0.78, sx * Math.sin(a)) + tw);
          }
        }
      break;
    }
    case 'galea': {
      // A Roman helmet: a crest front to back, a brow band, a neck guard, cheek guards beside the face.
      crest(o.crest ?? '#B8282B', -1.12, 0.6);
      if (!back) {
        const guard = (x0: number): void => {
          ctx.beginPath();
          ctx.roundRect((x0 - 0.15) * r, -0.5 * r, 0.3 * r, 1.0 * r, 0.12 * r);
          fsc(c);
          ctx.beginPath();
          ctx.arc(x0 * r, -0.28 * r, 0.05 * r, 0, Math.PI * 2);
          ctx.fillStyle = '#C9A24A';
          ctx.fill();
        };
        if (profile) guard(X(0.06));
        else for (const sx of [-1, 1]) guard(sx * 0.9 + shiftU * (sx === Math.sign(turn) ? 0.3 : 0.9));
      }
      if (profile) {
        poly([[X(-0.7), -0.52], [X(-1.34), -0.32], [X(-1.3), -0.14], [X(-0.84), -0.3]]);
        fsc(c);
      } else
        for (const sx of [-1, 1]) {
          poly([[sx * 0.9, -0.54], [sx * 1.3, -0.36], [sx * 1.26, -0.2], [sx * 0.98, -0.36]]);
          fsc(c);
        }
      ctx.beginPath();
      ctx.ellipse(0, -0.48 * r, 1.06 * r, 0.7 * r, 0, Math.PI, 0);
      ctx.closePath();
      fsc(c);
      ctx.beginPath();
      ctx.rect(-1.06 * r, -0.58 * r, 2.12 * r, 0.11 * r);
      fsc('#C9A24A');
      break;
    }
    case 'corinth': {
      // A Greek bronze helmet worn pushed up: its face (eye holes, nose guard) sits above the brow, the face shows.
      crest(o.crest ?? '#2F2522', -1.28, 0.6);
      ctx.beginPath();
      ctx.ellipse(0, -0.55 * r, 1.08 * r, 0.84 * r, 0, Math.PI, 0);
      ctx.closePath();
      fsc(c);
      ctx.strokeStyle = '#8A5F28';
      ctx.lineWidth = r * 0.06;
      ctx.beginPath();
      ctx.moveTo(-1.0 * r, -0.62 * r);
      ctx.lineTo(1.0 * r, -0.62 * r);
      ctx.stroke();
      if (profile) {
        poly([[X(0.45), -0.56], [X(1.2), -0.72], [X(1.1), -1.08], [X(0.32), -1.22]]);
        fsc(c);
        ctx.beginPath();
        ctx.ellipse(X(0.82) * r, -0.88 * r, 0.15 * r, 0.06 * r, 0, 0, Math.PI * 2);
        ctx.fillStyle = INK;
        ctx.fill();
      } else if (!back) {
        for (const sx of [-1, 1]) {
          poly([[sx * 0.84, -0.58], [sx * 1.12, -0.55], [sx * 1.1, -0.18], [sx * 0.92, -0.14]]);
          fsc(c);
        }
        const cx = shiftU * 0.5;
        ctx.beginPath();
        ctx.ellipse(cx * r, -0.82 * r, 0.82 * r, 0.3 * r, 0, 0, Math.PI * 2);
        fsc(c);
        ctx.fillStyle = INK;
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse((cx + sx * 0.34) * r, -0.86 * r, 0.17 * r, 0.065 * r, sx * -0.15, 0, Math.PI * 2);
          ctx.fill();
        }
        poly([[cx - 0.07, -0.76], [cx + 0.07, -0.76], [cx + 0.05, -0.52], [cx - 0.05, -0.52]]);
        fsc(c);
      }
      break;
    }
    case 'nemes': {
      // A striped headcloth: over the top and down behind the ears, a gold band on the brow.
      const blue = '#2E4E9A';
      const k = shiftU * 0.3;
      ctx.beginPath();
      if (back) {
        ctx.moveTo(-1.18 * r, 0.35 * r);
        ctx.bezierCurveTo(-1.25 * r, -1.0 * r, -0.62 * r, -1.3 * r, 0, -1.28 * r);
        ctx.bezierCurveTo(0.62 * r, -1.3 * r, 1.25 * r, -1.0 * r, 1.18 * r, 0.35 * r);
      } else if (profile) {
        ctx.moveTo(X(0.72) * r, -0.48 * r);
        ctx.bezierCurveTo(X(0.8) * r, -1.18 * r, X(-0.4) * r, -1.42 * r, X(-1.12) * r, -0.9 * r);
        ctx.lineTo(X(-1.25) * r, 0.3 * r);
        ctx.lineTo(X(0.1) * r, 0.32 * r);
        ctx.lineTo(X(0.22) * r, -0.36 * r);
      } else {
        ctx.moveTo(-1.18 * r, 0.08 * r);
        ctx.bezierCurveTo(-1.25 * r, -1.0 * r, -0.62 * r, -1.3 * r, 0, -1.28 * r);
        ctx.bezierCurveTo(0.62 * r, -1.3 * r, 1.25 * r, -1.0 * r, 1.18 * r, 0.08 * r);
        ctx.lineTo((0.94 + k) * r, 0.08 * r);
        ctx.lineTo((0.88 + k) * r, -0.4 * r);
        ctx.quadraticCurveTo(shiftU * 0.5 * r, -0.62 * r, (-0.88 + k) * r, -0.4 * r);
        ctx.lineTo((-0.94 + k) * r, 0.08 * r);
      }
      ctx.closePath();
      stripes(c, blue);
      if (!back) {
        ctx.beginPath();
        if (profile) {
          ctx.moveTo(X(0.72) * r, -0.48 * r);
          ctx.lineTo(X(0.22) * r, -0.36 * r);
        } else {
          ctx.moveTo((0.88 + k) * r, -0.4 * r);
          ctx.quadraticCurveTo(shiftU * 0.5 * r, -0.62 * r, (-0.88 + k) * r, -0.4 * r);
        }
        ctx.strokeStyle = INK;
        ctx.lineWidth = r * 0.18;
        ctx.stroke();
        ctx.strokeStyle = c;
        ctx.lineWidth = r * 0.1;
        ctx.stroke();
      }
      break;
    }
    case 'headband': {
      // A plain band round the brow, above the eyebrows.
      ctx.beginPath();
      if (profile) {
        ctx.moveTo(X(-0.97) * r, -0.32 * r);
        ctx.quadraticCurveTo(0, -0.78 * r, X(0.9) * r, -0.5 * r);
      } else if (back) {
        ctx.moveTo(-0.9 * r, -0.45 * r);
        ctx.quadraticCurveTo(0, -0.62 * r, 0.9 * r, -0.45 * r);
      } else {
        ctx.moveTo(-0.9 * r, -0.48 * r);
        ctx.quadraticCurveTo(shiftU * 0.4 * r, -0.85 * r, 0.9 * r, -0.48 * r);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = INK;
      ctx.lineWidth = r * 0.2;
      ctx.stroke();
      ctx.strokeStyle = c;
      ctx.lineWidth = r * 0.12;
      ctx.stroke();
      break;
    }
    case 'mane': {
      // A ragged fringe over the brow and tufts on top (all over the head from behind).
      ctx.beginPath();
      if (back) {
        for (let q = 0; q < 26; q++) {
          const th = (q / 26) * Math.PI * 2;
          const rr = q % 2 ? 0.98 : 1.12;
          const x = Math.cos(th) * rr * 1.02;
          const y = -0.05 + Math.sin(th) * rr * (Math.sin(th) > 0 ? 0.62 : 1.05);
          if (q) ctx.lineTo(x * r, y * r);
          else ctx.moveTo(x * r, y * r);
        }
      } else {
        const ox = profile ? X(-0.12) : shiftU * 0.2;
        const N = 10;
        ctx.moveTo((ox - 1.04) * r, 0.05 * r);
        for (let q = 0; q <= N; q++) {
          const xu = -1 + (2 * q) / N;
          const base = -1.02 * Math.sqrt(Math.max(0, 1 - xu * xu));
          ctx.lineTo((ox + xu) * r, base * (q % 2 ? 0.55 : 0.72) * r);
        }
        ctx.lineTo((ox + 1.04) * r, 0.05 * r);
        for (let q = N; q >= 0; q--) {
          const xu = -1.04 + (2.08 * q) / N;
          const base = -1.02 * Math.sqrt(Math.max(0, 1 - Math.min(1, xu * xu)));
          ctx.lineTo((ox + xu) * r, (base * 1.12 - (q % 2 ? 0.16 : 0) * (1 - Math.abs(xu) * 0.5)) * r);
        }
      }
      ctx.closePath();
      fsc(c);
      break;
    }
    case 'bascinet': {
      // A steel helmet down the sides of the face, its visor raised up over the brow.
      const lift = '#A2AAB3';
      if (back) {
        ctx.beginPath();
        ctx.rect(-1.08 * r, -0.5 * r, 2.16 * r, 0.86 * r);
        fsc(c);
      } else if (profile) {
        poly([[X(-1.08), -0.5], [X(-1.08), 0.34], [X(0.2), 0.38], [X(0.26), -0.5]]);
        fsc(c);
      } else {
        const k = shiftU * 0.35;
        for (const sx of [-1, 1]) {
          poly([[sx * 1.08, -0.5], [sx * 1.08, 0.3], [sx * 0.88 + k, 0.36], [sx * 0.84 + k, -0.5]]);
          fsc(c);
        }
      }
      ctx.beginPath();
      ctx.ellipse(0, -0.5 * r, 1.08 * r, 0.82 * r, 0, Math.PI, 0);
      ctx.closePath();
      fsc(c);
      if (!back) {
        if (profile) {
          poly([[X(0.05), -0.54], [X(0.62), -0.64], [X(1.12), -1.24], [X(0.36), -1.42], [X(-0.12), -1.0]]);
          fsc(lift);
          ctx.lineWidth = r * 0.06;
          ctx.beginPath();
          ctx.moveTo(X(0.45) * r, -1.0 * r);
          ctx.lineTo(X(0.95) * r, -1.2 * r);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(X(0.04) * r, -0.52 * r, 0.06 * r, 0, Math.PI * 2);
          fsc(c);
        } else {
          const cx = shiftU * 0.7;
          ctx.beginPath();
          ctx.ellipse(cx * r, -1.02 * r, 0.72 * r, 0.36 * r, 0, 0, Math.PI * 2);
          fsc(lift);
          ctx.lineWidth = r * 0.06;
          for (const y of [-1.08, -0.94]) {
            ctx.beginPath();
            ctx.moveTo((cx - 0.45) * r, y * r);
            ctx.lineTo((cx + 0.45) * r, y * r);
            ctx.stroke();
          }
          for (const sx of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(sx * 0.96 * r, -0.5 * r, 0.06 * r, 0, Math.PI * 2);
            fsc(c);
          }
        }
      }
      break;
    }
    case 'spangen': {
      // A round iron helmet, no horns: a frame band over the top, a rim, a thin nose guard between the eyes.
      const dark = '#5E646B';
      const bowl = (): void => {
        ctx.beginPath();
        ctx.ellipse(0, -0.5 * r, 1.05 * r, 0.8 * r, 0, Math.PI, 0);
        ctx.closePath();
      };
      bowl();
      fsc(c);
      ctx.save();
      bowl();
      ctx.clip();
      const bx = profile ? 0 : shiftU * 0.5;
      ctx.fillStyle = dark;
      ctx.fillRect((bx - 0.07) * r, -1.4 * r, 0.14 * r, 0.95 * r);
      ctx.restore();
      ctx.beginPath();
      ctx.rect(-1.05 * r, -0.6 * r, 2.1 * r, 0.12 * r);
      fsc(dark);
      if (!back) {
        const nx2 = profile ? X(0.93) : shiftU;
        poly([[nx2 - 0.06, -0.52], [nx2 + 0.06, -0.52], [nx2 + 0.045, -0.04], [nx2 - 0.045, -0.04]]);
        fsc(dark);
      }
      break;
    }
    case 'kabuto': {
      // A samurai helmet: a lacquered bowl, a flared neck guard of laced lames, turn-backs, a small gold crest.
      const lac = '#7A2626';
      const gold = '#E2B33C';
      const lace = o.accent ?? '#E6D7B0';
      const blades = (): void => {
        if (profile) {
          ctx.beginPath();
          ctx.moveTo(X(0.62) * r, -0.62 * r);
          ctx.quadraticCurveTo(X(0.8) * r, -1.05 * r, X(1.0) * r, -1.45 * r);
          ctx.lineTo(X(0.88) * r, -1.47 * r);
          ctx.quadraticCurveTo(X(0.66) * r, -1.05 * r, X(0.5) * r, -0.66 * r);
          ctx.closePath();
          fsc(gold);
        } else {
          const cx = back ? 0 : shiftU * 0.5;
          for (const sx of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo((cx + sx * 0.04) * r, -0.64 * r);
            ctx.quadraticCurveTo((cx + sx * 0.16) * r, -1.05 * r, (cx + sx * 0.44) * r, -1.48 * r);
            ctx.lineTo((cx + sx * 0.33) * r, -1.5 * r);
            ctx.quadraticCurveTo((cx + sx * 0.04) * r, -1.05 * r, (cx - sx * 0.06) * r, -0.66 * r);
            ctx.closePath();
            fsc(gold);
          }
          ctx.beginPath();
          ctx.arc(cx * r, -0.66 * r, 0.1 * r, 0, Math.PI * 2);
          fsc(gold);
        }
      };
      const lames = (q: Array<[number, number]>): void => {
        poly(q);
        ctx.fillStyle = c;
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = lac;
        ctx.lineWidth = r * 0.06;
        for (const y of [-0.22, 0.02, 0.24]) {
          ctx.beginPath();
          ctx.moveTo(-2 * r, y * r);
          ctx.lineTo(2 * r, y * r);
          ctx.stroke();
        }
        ctx.strokeStyle = lace;
        ctx.lineWidth = r * 0.035;
        for (let x = -1.8; x <= 1.81; x += 0.2)
          for (const y of [-0.34, -0.1, 0.12]) {
            ctx.beginPath();
            ctx.moveTo(x * r, y * r);
            ctx.lineTo(x * r, (y + 0.07) * r);
            ctx.stroke();
          }
        ctx.restore();
        poly(q);
        ctx.lineWidth = r * 0.1;
        ctx.strokeStyle = INK;
        ctx.stroke();
      };
      if (back) blades();
      if (back) lames([[-1.0, -0.52], [1.0, -0.52], [1.62, 0.32], [-1.62, 0.32]]);
      else if (profile) lames([[X(-0.15), -0.52], [X(-1.05), -0.48], [X(-1.55), 0.3], [X(-0.55), 0.42], [X(-0.12), 0.05]]);
      else for (const sx of [-1, 1]) lames([[sx * 0.92, -0.52], [sx * 1.3, -0.44], [sx * 1.62, 0.3], [sx * 1.02, 0.4], [sx * 0.95, 0.0]]);
      const bowl = (): void => {
        ctx.beginPath();
        ctx.ellipse(0, -0.5 * r, 1.04 * r, 0.78 * r, 0, Math.PI, 0);
        ctx.closePath();
      };
      bowl();
      fsc(c);
      ctx.save();
      bowl();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = r * 0.04;
      for (let x = -0.8; x <= 0.81; x += 0.2) {
        ctx.beginPath();
        ctx.moveTo(x * 0.4 * r, -1.28 * r);
        ctx.lineTo(x * r, -0.5 * r);
        ctx.stroke();
      }
      ctx.restore();
      if (!back) {
        if (profile) {
          poly([[X(0.55), -0.56], [X(1.18), -0.5], [X(1.0), -0.64]]);
          fsc(c);
          poly([[X(0.05), -0.62], [X(0.35), -0.8], [X(0.42), -0.5], [X(0.12), -0.44]]);
          fsc(lac);
        } else {
          ctx.strokeStyle = INK;
          ctx.lineWidth = r * 0.12;
          ctx.beginPath();
          ctx.moveTo(-0.85 * r, -0.52 * r);
          ctx.quadraticCurveTo(shiftU * 0.5 * r, -0.64 * r, 0.85 * r, -0.52 * r);
          ctx.stroke();
          for (const sx of [-1, 1]) {
            poly([[sx * 0.86, -0.62], [sx * 1.16, -0.82], [sx * 1.22, -0.5], [sx * 0.94, -0.42]]);
            fsc(lac);
          }
        }
        blades();
      }
      break;
    }
    case 'keffiyeh': {
      // A headscarf framing the face, held by a dark cord band twice round.
      const k = shiftU * 0.3;
      ctx.beginPath();
      if (back) ctx.ellipse(0, -0.15 * r, 1.12 * r, 1.08 * r, 0, 0, Math.PI * 2);
      else if (profile) {
        ctx.moveTo(X(0.72) * r, -0.5 * r);
        ctx.bezierCurveTo(X(0.8) * r, -1.18 * r, X(-0.4) * r, -1.44 * r, X(-1.14) * r, -0.9 * r);
        ctx.lineTo(X(-1.22) * r, 0.55 * r);
        ctx.lineTo(X(0.12) * r, 0.58 * r);
        ctx.lineTo(X(0.24) * r, -0.38 * r);
        ctx.closePath();
      } else {
        ctx.moveTo(-1.14 * r, 0.55 * r);
        ctx.lineTo(-1.14 * r, -0.3 * r);
        ctx.bezierCurveTo(-1.18 * r, -1.05 * r, -0.6 * r, -1.3 * r, 0, -1.28 * r);
        ctx.bezierCurveTo(0.6 * r, -1.3 * r, 1.18 * r, -1.05 * r, 1.14 * r, -0.3 * r);
        ctx.lineTo(1.14 * r, 0.55 * r);
        ctx.lineTo((0.9 + k) * r, 0.58 * r);
        ctx.lineTo((0.86 + k) * r, -0.42 * r);
        ctx.quadraticCurveTo(shiftU * 0.5 * r, -0.62 * r, (-0.86 + k) * r, -0.42 * r);
        ctx.lineTo((-0.9 + k) * r, 0.58 * r);
        ctx.closePath();
      }
      fsc(c);
      ctx.strokeStyle = '#1C1A1F';
      ctx.lineWidth = r * 0.11;
      for (const dy of [0, 0.14]) {
        ctx.beginPath();
        if (profile) {
          ctx.moveTo(X(-1.1) * r, (-0.55 + dy) * r);
          ctx.quadraticCurveTo(X(-0.1) * r, (-0.85 + dy) * r, X(0.7) * r, (-0.74 + dy) * r);
        } else {
          ctx.moveTo(-1.1 * r, (-0.64 + dy) * r);
          ctx.quadraticCurveTo(shiftU * 0.4 * r, (-0.92 + dy) * r, 1.1 * r, (-0.64 + dy) * r);
        }
        ctx.stroke();
      }
      break;
    }
    case 'tricorn': {
      // A three-cornered hat: a point over the brow (and one behind), the brim turned up, a pale edge.
      const edge = (): void => {
        ctx.strokeStyle = '#CDBF9A';
        ctx.lineWidth = r * 0.05;
        ctx.stroke();
      };
      if (profile) {
        ctx.beginPath();
        ctx.moveTo(X(-1.35) * r, -1.22 * r);
        ctx.quadraticCurveTo(0, -0.52 * r, X(1.28) * r, -0.86 * r);
        ctx.quadraticCurveTo(X(0.55) * r, -1.0 * r, X(0.2) * r, -1.42 * r);
        ctx.quadraticCurveTo(X(-0.6) * r, -1.56 * r, X(-1.35) * r, -1.22 * r);
        ctx.closePath();
        fsc(c);
        ctx.beginPath();
        ctx.moveTo(X(-1.25) * r, -1.16 * r);
        ctx.quadraticCurveTo(0, -0.6 * r, X(1.18) * r, -0.86 * r);
        edge();
      } else {
        const fx = back ? 0 : shiftU * 0.8;
        ctx.beginPath();
        ctx.ellipse(0, -1.0 * r, 0.72 * r, 0.42 * r, 0, 0, Math.PI * 2);
        fsc(c);
        ctx.beginPath();
        ctx.moveTo(-1.38 * r, -1.16 * r);
        ctx.quadraticCurveTo(-0.75 * r, -0.62 * r, fx * r, -0.5 * r);
        ctx.quadraticCurveTo(0.75 * r, -0.62 * r, 1.38 * r, -1.16 * r);
        ctx.quadraticCurveTo(0.7 * r, -0.9 * r, fx * 0.4 * r, -1.02 * r);
        ctx.quadraticCurveTo(-0.7 * r, -0.9 * r, -1.38 * r, -1.16 * r);
        ctx.closePath();
        fsc(c);
        ctx.beginPath();
        ctx.moveTo(-1.28 * r, -1.08 * r);
        ctx.quadraticCurveTo(-0.72 * r, -0.66 * r, fx * r, -0.57 * r);
        ctx.quadraticCurveTo(0.72 * r, -0.66 * r, 1.28 * r, -1.08 * r);
        edge();
      }
      break;
    }
    case 'cowboy': {
      // A creased crown with a band, a wide brim curling up at the sides.
      ctx.beginPath();
      ctx.moveTo(-0.66 * r, -0.76 * r);
      ctx.lineTo(-0.62 * r, -1.46 * r);
      ctx.quadraticCurveTo(-0.3 * r, -1.62 * r, 0, -1.44 * r);
      ctx.quadraticCurveTo(0.3 * r, -1.62 * r, 0.62 * r, -1.46 * r);
      ctx.lineTo(0.66 * r, -0.76 * r);
      ctx.closePath();
      fsc(c);
      ctx.beginPath();
      ctx.rect(-0.66 * r, -0.98 * r, 1.32 * r, 0.16 * r);
      fsc(hex6(c, -0.45));
      ctx.beginPath();
      if (profile) {
        ctx.moveTo(X(-1.6) * r, -0.98 * r);
        ctx.quadraticCurveTo(0, -0.66 * r, X(1.66) * r, -0.86 * r);
        ctx.quadraticCurveTo(0, -0.84 * r, X(-1.6) * r, -0.98 * r);
      } else {
        ctx.moveTo(-1.72 * r, -1.05 * r);
        ctx.quadraticCurveTo(-1.2 * r, -0.5 * r, 0, -0.55 * r);
        ctx.quadraticCurveTo(1.2 * r, -0.5 * r, 1.72 * r, -1.05 * r);
        ctx.quadraticCurveTo(1.25 * r, -0.72 * r, 0, -0.8 * r);
        ctx.quadraticCurveTo(-1.25 * r, -0.72 * r, -1.72 * r, -1.05 * r);
      }
      ctx.closePath();
      fsc(c);
      break;
    }
    case 'straw': {
      // A wide flat straw hat with a dark band and a woven look.
      ctx.beginPath();
      ctx.ellipse(0, -0.76 * r, 1.62 * r, (profile ? 0.16 : 0.26) * r, 0, 0, Math.PI * 2);
      fsc(c);
      ctx.beginPath();
      ctx.moveTo(-0.7 * r, -0.78 * r);
      ctx.lineTo(-0.64 * r, -1.34 * r);
      ctx.quadraticCurveTo(0, -1.5 * r, 0.64 * r, -1.34 * r);
      ctx.lineTo(0.7 * r, -0.78 * r);
      ctx.closePath();
      fsc(c);
      ctx.beginPath();
      ctx.rect(-0.7 * r, -0.96 * r, 1.4 * r, 0.14 * r);
      fsc('#7A5A2E');
      ctx.strokeStyle = 'rgba(120,80,30,0.45)';
      ctx.lineWidth = r * 0.035;
      for (const y of [-1.1, -1.22]) {
        ctx.beginPath();
        ctx.moveTo(-0.64 * r, y * r);
        ctx.lineTo(0.64 * r, y * r);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, -0.76 * r, 1.25 * r, (profile ? 0.11 : 0.19) * r, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
      break;
    }
    case 'feathercap': {
      // A flat cap worn a little to one side, a white feather curling back from it.
      const fx = profile ? X(-1) : 1;
      ctx.beginPath();
      ctx.moveTo(0.4 * fx * r, -0.98 * r);
      ctx.bezierCurveTo(0.85 * fx * r, -1.62 * r, 1.45 * fx * r, -1.55 * r, 1.58 * fx * r, -1.2 * r);
      ctx.bezierCurveTo(1.3 * fx * r, -1.34 * r, 0.95 * fx * r, -1.28 * r, 0.4 * fx * r, -0.98 * r);
      ctx.closePath();
      fsc('#F4F1EA');
      ctx.lineWidth = r * 0.04;
      ctx.beginPath();
      ctx.moveTo(0.42 * fx * r, -1.0 * r);
      ctx.quadraticCurveTo(1.0 * fx * r, -1.42 * r, 1.5 * fx * r, -1.24 * r);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0.05 * r, -0.98 * r, 0.8 * r, 0.32 * r, 0, Math.PI, 0);
      ctx.closePath();
      fsc(c);
      ctx.beginPath();
      ctx.ellipse(0.05 * r, -0.8 * r, 1.18 * r, (profile ? 0.18 : 0.26) * r, 0, 0, Math.PI * 2);
      fsc(c);
      break;
    }
    case 'bonnet': {
      // A bonnet framing the face, tied under the chin with a ribbon in the dress's colour.
      const rib = o.shirt;
      const bow = (x: number, y: number): void => {
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse((x + sx * 0.14) * r, y * r, 0.14 * r, 0.08 * r, sx * 0.4, 0, Math.PI * 2);
          fsc(rib);
        }
        ctx.beginPath();
        ctx.arc(x * r, y * r, 0.06 * r, 0, Math.PI * 2);
        fsc(rib);
      };
      const ribbon = (a: [number, number], b: [number, number]): void => {
        ctx.beginPath();
        ctx.moveTo(a[0] * r, a[1] * r);
        ctx.lineTo(b[0] * r, b[1] * r);
        ctx.strokeStyle = INK;
        ctx.lineWidth = r * 0.14;
        ctx.stroke();
        ctx.strokeStyle = rib;
        ctx.lineWidth = r * 0.08;
        ctx.stroke();
      };
      if (back) {
        ctx.beginPath();
        ctx.ellipse(0, -0.15 * r, 1.1 * r, 1.06 * r, 0, 0, Math.PI * 2);
        fsc(c);
        bow(0, 0.8);
      } else if (profile) {
        const pts: Array<[number, number]> = [[X(-1.15), 0.35], [X(-1.22), -0.5], [X(-0.9), -1.2], [X(0), -1.38], [X(1.2), -1.06], [X(0.86), -0.7], [X(0.3), -0.58], [X(0.2), -0.2], [X(0.14), 0.4]];
        roundPoly(ctx, pts.map(([x, y]): Pt => [x * r, y * r]), 0.15 * r);
        fsc(c);
        ribbon([X(0.14), 0.38], [X(0.46), 1.0]);
        bow(X(0.46), 1.02);
      } else {
        const k = shiftU * 0.3;
        const inner = (): void => {
          ctx.lineTo((0.9 + k) * r, 0.3 * r);
          ctx.bezierCurveTo((0.98 + k) * r, -0.45 * r, (0.6 + k) * r, -0.68 * r, shiftU * 0.5 * r, -0.68 * r);
          ctx.bezierCurveTo((-0.6 + k) * r, -0.68 * r, (-0.98 + k) * r, -0.45 * r, (-0.9 + k) * r, 0.3 * r);
        };
        ctx.beginPath();
        ctx.moveTo(-1.2 * r, 0.35 * r);
        ctx.bezierCurveTo(-1.36 * r, -1.05 * r, -0.7 * r, -1.46 * r, 0, -1.43 * r);
        ctx.bezierCurveTo(0.7 * r, -1.46 * r, 1.36 * r, -1.05 * r, 1.2 * r, 0.35 * r);
        inner();
        ctx.closePath();
        fsc(c);
        ctx.beginPath();
        ctx.moveTo((0.9 + k) * r, 0.24 * r);
        inner();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = r * 0.06;
        ctx.stroke();
        for (const sx of [-1, 1]) ribbon([sx * 0.9 + k, 0.32], [shiftU * 0.6, 1.02]);
        bow(shiftU * 0.6, 1.04);
      }
      break;
    }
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
