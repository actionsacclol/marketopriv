import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildThing, poseThing, type Thing } from './townThings';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { BloxMove } from '@shared/blox';
import { TOWN_CROWD_MAX, TOWN_INDOORS, type TownForm, type TownTurn, townAutoLook, townLook, type TownFace, type TownHeld, type TownLook, type TownMood, type TownMove, type TownObject, type TownPlace, type TownThing, type TownThingMove } from '@shared/town';
import { perfNow } from '../lib/perf';
import { makeRenderer } from './char3d';
import { WORLDS, WORLD_ENV, worldMood, type World, type WorldKit } from './townWorlds';
import { KEYS, act, buildAvatar, canvasTex, faceTexture, full, hash, snap, type Act, type Avatar, type Eyes, type FaceExtra, type Kit, type Mouth } from './blox3d';

// The town: one small map with named places (a street of houses, the main character's front yard, a shop row, the
// square with its town hall and clock tower, the school, a park, a hill over the town, the woods, and three rooms),
// our own blocky people in it, a crowd, and a tall creature that is not built from their blocks. A cut is only the
// camera going somewhere else on the same map. Every frame is a pure function of its input.

const D = Math.PI / 180;
const RW = 810;
const RH = 1440;
const s = Math.sin;
type V3 = [number, number, number];

/** Where each place is on the map. The camera always stands on the +z side of a place, looking towards -z. */
export const TOWN_SPOT: Record<TownPlace, { x: number; z: number }> = {
  street: { x: -5, z: 0 },
  home: { x: 0, z: -4.4 },
  shops: { x: 70, z: 0 },
  square: { x: 140, z: 0 },
  school: { x: 210, z: 0 },
  park: { x: 280, z: 0 },
  hill: { x: 350, z: 0 },
  woods: { x: 420, z: 0 },
  bedroom: { x: 0, z: 300 },
  kitchen: { x: 40, z: 300 },
  classroom: { x: 80, z: 300 },
  hall: { x: 120, z: 300 },
  office: { x: 160, z: 300 },
  cell: { x: 200, z: 300 },
  basement: { x: 240, z: 300 },
  throne: { x: 280, z: 300 },
  // The worlds beyond the town: far from it and from each other (multiples of 5, so the lawn's pattern lines up).
  road: { x: 1000, z: 0 },
  farm: { x: 1400, z: 0 },
  graveyard: { x: 1800, z: 0 },
  wall: { x: 2200, z: 0 },
  castle: { x: 2600, z: 0 },
  arena: { x: 3000, z: 0 },
  shore: { x: 3400, z: 0 },
  island: { x: 3800, z: 0 },
  seabed: { x: 4200, z: 0 },
  desert: { x: 4600, z: 0 },
  cliff: { x: 5000, z: 0 },
  cave: { x: 5400, z: 0 },
  ice: { x: 5800, z: 0 },
  moon: { x: 6200, z: 0 },
};
/** What a room adds to the usual indoor light: how dim it is, and a light that is on at any hour. */
const ROOM_LIGHT: Partial<Record<TownPlace, { dim: number; lamp: number }>> = { cell: { dim: 0.72, lamp: 10 }, basement: { dim: 0.42, lamp: 30 }, throne: { dim: 0.8, lamp: 18 } };
/** Where the street lamp of a place stands, from its spot (null = none: the hill and the woods are dark at night). */
const LAMP: Record<TownPlace, [number, number] | null> = {
  hall: null,
  office: null,
  cell: null,
  basement: null,
  throne: null,
  road: [6.4, -11.4],
  farm: [-12.6, -8.6],
  graveyard: [-3.4, -1.6],
  wall: [-6.4, -10.9],
  castle: [-4.6, -15.3],
  arena: [-10.8, -14],
  shore: [8.9, -7],
  island: null,
  seabed: [-4.2, -1.5],
  desert: null,
  cliff: [0.2, -9.7],
  cave: null,
  ice: [-5.4, -2],
  moon: null,
  street: [-4.2, -1.3],
  home: [2.6, -2.4],
  shops: [-4.2, -1.5],
  square: [-4.4, -1.6],
  school: [-4.4, -1.4],
  park: [-4.2, -1.8],
  hill: null,
  woods: null,
  bedroom: null,
  kitchen: null,
  classroom: null,
};
export const townIndoor = (p: TownPlace): boolean => (TOWN_INDOORS as readonly string[]).includes(p);

export interface TownActor {
  /** Who it is: the same id gets the same body all video. */
  id: string;
  look: TownLook;
  move: TownMove;
  /** Seconds since this move began. */
  local: number;
  from: TownMove | null;
  fromLocal: number;
  blend: number;
  /** Mouth open 0..1 (only when they talk). */
  talk: number;
  x: number;
  z: number;
  /** Lifted off the ground (in bed). */
  y?: number;
  /** Degrees: 0 = facing the camera side, 180 = back to it. */
  yaw: number;
  face: TownFace | '';
  held: TownHeld | '';
}

/** Somebody who belongs to the place (a walker, a shopper, a guard): one of the townsfolk the crowd is made of. */
export interface TownLocal {
  /** Which of the townsfolk. */
  k: number;
  x: number;
  z: number;
  yaw: number;
  move: TownMove;
  held: TownHeld | '';
}
/** How many of the townsfolk the places share out between them. */
export const TOWN_LOCAL_POOL = 24;

export interface TownCam {
  pos: V3;
  at: V3;
  /** Vertical field of view, degrees. */
  fov: number;
  /** Degrees the picture is tipped. */
  roll: number;
  /** Where the looked-at point sits down the frame, 0..1. */
  fy: number;
}

export interface TownFrame {
  t: number;
  place: TownPlace;
  mood: TownMood;
  cam: TownCam;
  actors: TownActor[];
  crowd: { n: number; form?: TownForm; turn?: TownTurn | ''; move: TownMove; face: TownFace | ''; held: TownHeld | ''; x: number; z: number; seed: number; /** Seconds since the crowd began this move (climbers go up with it). */ local?: number; /** The wall they climb: its face and its height. */ climb?: { z: number; top: number; x: number } } | null;
  thing: { kind: Exclude<TownThing, 'none'>; move: TownThingMove; local: number; dur: number; x: number; z: number; yaw: number; /** Below the ground (standing in the sea, in a chasm). */ y?: number } | null;
  objects: Array<{ kind: TownObject; text: string; x: number; z: number }>;
  /** The people who belong to the place (not shown with a crowd). */
  locals?: TownLocal[];
}

export interface TownHead {
  x: number;
  y: number;
  top: number;
  r: number;
}

export interface TownOut {
  canvas: HTMLCanvasElement;
  heads: TownHead[];
  /** The creature's head in the frame, when it is in the shot. */
  thing: TownHead | null;
}

/** How tall each creature stands (the camera needs it). */
export { THING_HEIGHT } from './townThings';

// ── Surfaces ────────────────────────────────────────────────────────────────
export type Tex = 'siding' | 'brick' | 'shingle' | 'asphalt' | 'grass' | 'cobble' | 'planks' | 'concrete' | 'tile' | 'bark' | 'sand' | 'rock' | 'dirt' | 'stone';
/** World units one repeat of each surface covers. */
const PER: Record<Tex, number> = { siding: 2, brick: 2, shingle: 2, asphalt: 4, grass: 5, cobble: 3, planks: 2.4, concrete: 3, tile: 2, bark: 1.5, sand: 6, rock: 7, dirt: 5, stone: 4 };
const details = new Map<Tex, THREE.CanvasTexture>();

/** A surface drawn in light greys, so the material's colour tints it. */
function detail(kind: Tex): THREE.CanvasTexture {
  const hit = details.get(kind);
  if (hit) return hit;
  const t = canvasTex(256, 256, (g) => {
    const speck = (n: number, a: number, w: number, h: number): void => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = hash(i * 3.1) > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 1.2})`;
        g.fillRect(hash(i + 0.37) * 256, hash(i * 1.7 + 9) * 256, w, h);
      }
    };
    g.fillStyle = '#F2F2F2';
    g.fillRect(0, 0, 256, 256);
    if (kind === 'siding') {
      for (let r = 0; r < 8; r++) {
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.fillRect(0, r * 32, 256, 3);
        g.fillStyle = 'rgba(0,0,0,0.2)';
        g.fillRect(0, r * 32 + 27, 256, 5);
      }
    } else if (kind === 'brick') {
      g.fillStyle = '#FFFFFF';
      g.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 8; r++)
        for (let c = -1; c < 4; c++) {
          const v = Math.round(178 + hash(r * 9 + c * 5 + 2) * 42);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(c * 64 + (r % 2 ? 32 : 0) + 3, r * 32 + 3, 58, 26);
        }
    } else if (kind === 'shingle') {
      for (let r = 0; r < 8; r++) {
        for (let c = -1; c < 7; c++) {
          const v = Math.round(200 + hash(r * 7 + c * 3) * 40);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(c * 42.67 + (r % 2 ? 21 : 0) + 2, r * 32, 39, 28);
        }
        g.fillStyle = 'rgba(0,0,0,0.3)';
        g.fillRect(0, r * 32 + 27, 256, 5);
      }
    } else if (kind === 'asphalt') speck(1100, 0.1, 3, 3);
    else if (kind === 'grass') speck(900, 0.07, 3, 7);
    else if (kind === 'cobble') {
      g.fillStyle = '#C4C4C4';
      g.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 8; r++)
        for (let c = -1; c < 6; c++) {
          const v = Math.round(214 + hash(r * 11 + c * 7) * 38);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.beginPath();
          g.roundRect(c * 51.2 + (r % 2 ? 25 : 0) + 3, r * 32 + 3, 45, 26, 8);
          g.fill();
        }
    } else if (kind === 'planks') {
      for (let r = 0; r < 6; r++) {
        g.fillStyle = 'rgba(0,0,0,0.24)';
        g.fillRect(0, r * 42.67, 256, 3);
        g.fillRect(hash(r * 3 + 1) * 230, r * 42.67, 3, 42.67);
        for (let k = 0; k < 3; k++) {
          g.fillStyle = 'rgba(0,0,0,0.05)';
          g.fillRect(0, r * 42.67 + 8 + k * 11 + hash(r + k) * 4, 256, 2);
        }
      }
    } else if (kind === 'concrete') {
      speck(500, 0.05, 3, 3);
      g.strokeStyle = 'rgba(0,0,0,0.2)';
      g.lineWidth = 5;
      g.strokeRect(0, 0, 256, 256);
    } else if (kind === 'tile') {
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 4; c++) {
          g.fillStyle = (r + c) % 2 ? '#D2D2D2' : '#FFFFFF';
          g.fillRect(c * 64 + 1, r * 64 + 1, 62, 62);
        }
    } else if (kind === 'sand') {
      speck(700, 0.045, 2, 2);
      for (let r = 0; r < 9; r++) {
        g.fillStyle = 'rgba(0,0,0,0.04)';
        g.fillRect(0, r * 28.4 + hash(r) * 6, 256, 3);
      }
    } else if (kind === 'dirt') speck(1300, 0.08, 4, 3);
    else if (kind === 'rock') {
      for (let i = 0; i < 60; i++) {
        g.fillStyle = `rgba(0,0,0,${0.04 + hash(i) * 0.1})`;
        g.beginPath();
        g.ellipse(hash(i + 3) * 256, hash(i * 1.9 + 7) * 256, 8 + hash(i * 2.3) * 30, 5 + hash(i * 3.1) * 16, hash(i) * 3, 0, Math.PI * 2);
        g.fill();
      }
      speck(500, 0.07, 3, 3);
    } else if (kind === 'stone') {
      g.fillStyle = '#B4B4B4';
      g.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 4; r++)
        for (let c = -1; c < 3; c++) {
          const v = Math.round(206 + hash(r * 13 + c * 5 + 1) * 44);
          g.fillStyle = `rgb(${v},${v},${v})`;
          g.fillRect(c * 128 + (r % 2 ? 64 : 0) + 3, r * 64 + 3, 122, 58);
        }
      speck(300, 0.05, 3, 3);
    } else {
      for (let i = 0; i < 46; i++) {
        g.fillStyle = `rgba(0,0,0,${0.06 + hash(i) * 0.14})`;
        g.fillRect(hash(i + 5) * 256, 0, 3 + hash(i + 9) * 5, 256);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  details.set(kind, t);
  return t;
}

function stripeTexture(color: string): THREE.CanvasTexture {
  const t = canvasTex(128, 32, (g) => {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#F6F3EC' : color;
      g.fillRect(i * 32, 0, 32, 32);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A board with words on it: shop names, the school sign, a street sign, a banner. */
function textTexture(text: string, o: { w: number; h: number; bg: string; fg: string; border?: string; font?: string }): THREE.CanvasTexture {
  const cw = 512;
  const ch = Math.max(64, Math.round((cw * o.h) / o.w));
  return canvasTex(cw, ch, (g) => {
    g.fillStyle = o.bg;
    g.fillRect(0, 0, cw, ch);
    if (o.border) {
      g.strokeStyle = o.border;
      g.lineWidth = 18;
      g.strokeRect(9, 9, cw - 18, ch - 18);
    }
    const lines = wrapWords(text, cw > ch * 2.4 ? 18 : 12);
    const fam = o.font ?? '900 100px Montserrat, "Arial Black", Arial, sans-serif';
    let size = Math.min((ch * 0.74) / lines.length, 150);
    const setFont = (px: number): void => void (g.font = fam.replace('100px', `${Math.round(px)}px`));
    setFont(size);
    const widest = Math.max(1, ...lines.map((l) => g.measureText(l).width));
    if (widest > cw - 70) size *= (cw - 70) / widest;
    setFont(size);
    g.fillStyle = o.fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * size * 1.08 + size * 0.04));
  });
}

function wrapWords(text: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const w of text.trim().split(/\s+/).filter(Boolean)) {
    if (cur && (cur + ' ' + w).length > max) {
      out.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) out.push(cur);
  return out.slice(0, 3).length ? out.slice(0, 3) : [''];
}

/** Scenery is collected here and merged into one mesh a material, so a whole place costs a handful of draws. */
export class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  add(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    this.e.set(rx, ry, rz, 'YXZ');
    this.q.setFromEuler(this.e);
    g.applyMatrix4(this.m4.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(sx, sy, sz)));
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    const list = this.parts.get(m);
    if (list) list.push(g);
    else this.parts.set(m, [g]);
  }
  box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.add(new THREE.BoxGeometry(w, h, d), m, x, y, z, rx, ry, rz);
  }
  /** A box whose surface repeats every `per` world units whatever its size. */
  tbox(w: number, h: number, d: number, m: THREE.Material, per: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const size: Array<[number, number]> = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) uv.setXY(f * 4 + v, (uv.getX(f * 4 + v) * size[f][0]) / per, (uv.getY(f * 4 + v) * size[f][1]) / per);
    this.add(g, m, x, y, z, rx, ry, rz);
  }
  cyl(r0: number, r1: number, h: number, seg: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.add(new THREE.CylinderGeometry(r0, r1, h, seg), m, x, y, z, rx, ry, rz);
  }
  done(cast = true): THREE.Group {
    const out = new THREE.Group();
    for (const [m, list] of this.parts) {
      const geo = mergeGeometries(list, false);
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      out.add(mesh);
      for (const g of list) g.dispose();
    }
    this.parts.clear();
    return out;
  }
}

// ── Light ───────────────────────────────────────────────────────────────────
export interface Mood {
  top: string;
  mid: string;
  low: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  sun: string;
  sunPower: number;
  sunAt: V3;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  /** A soft light from the camera's side, so faces read in the dark. */
  fill: number;
  fillColor: string;
  cloud: string;
  /** Lit windows and street lamps, 0..1. */
  glow: number;
  env: number;
}

const MOODS: Record<TownMood, Mood> = {
  day: { top: '#1F63CF', mid: '#5FA9EE', low: '#C9E6FF', fog: '#CBE5FB', fogNear: 55, fogFar: 230, sun: '#FFF3DA', sunPower: 2.7, sunAt: [-7, 11, 7], hemiSky: '#DCEBFF', hemiGround: '#7F8F6C', hemi: 0.95, fill: 0.12, fillColor: '#FFFFFF', cloud: '#FFFFFF', glow: 0, env: 0.35 },
  sunset: { top: '#2B2C78', mid: '#E9875C', low: '#FFD39B', fog: '#F3B98E', fogNear: 40, fogFar: 190, sun: '#FFA45E', sunPower: 2.5, sunAt: [-10, 4.2, 5], hemiSky: '#FFC29A', hemiGround: '#55465E', hemi: 0.62, fill: 0.22, fillColor: '#FFD9B0', cloud: '#FFB89A', glow: 0.7, env: 0.25 },
  night: { top: '#050A24', mid: '#12235E', low: '#2C4C92', fog: '#16275A', fogNear: 30, fogFar: 150, sun: '#97B0FF', sunPower: 1.3, sunAt: [6, 10, 5], hemiSky: '#6C88F2', hemiGround: '#182050', hemi: 0.85, fill: 0.5, fillColor: '#9FB4FF', cloud: '#2A3A70', glow: 1, env: 0.12 },
  snow: { top: '#8E9BAD', mid: '#B9C4D2', low: '#E2E8F0', fog: '#DCE4EE', fogNear: 14, fogFar: 70, sun: '#EAF1FA', sunPower: 0.95, sunAt: [-4, 12, 6], hemiSky: '#DDE6F2', hemiGround: '#B9C2CE', hemi: 1.2, fill: 0.22, fillColor: '#EEF4FC', cloud: '#A7B2C0', glow: 0.5, env: 0.34 },
  rain: { top: '#55606F', mid: '#8591A0', low: '#B5BEC8', fog: '#A9B3BE', fogNear: 16, fogFar: 85, sun: '#DCE6F2', sunPower: 0.85, sunAt: [-4, 12, 6], hemiSky: '#C3CDD8', hemiGround: '#5C6258', hemi: 1.05, fill: 0.18, fillColor: '#E6EEF8', cloud: '#77828F', glow: 0.55, env: 0.3 },
};

// ── People ──────────────────────────────────────────────────────────────────
const OWN: Partial<Record<TownMove, (u: number) => Act>> = {
  // Six stiff parts and no knees: crouching is the whole body dropping with the legs out in front.
  cower: (u) => ({ p: { y: -0.42, ll: 62, rl: 62, lean: 34, hp: 24, lo: 152, ro: 152, la: 28, ra: 28, hy: 3 * s(u * 23) }, eyes: 'scared', mouth: 'wavy' }),
  kneel: (u) => ({ p: { y: -0.6, ll: -88, rl: -88, lean: 7, hp: 10 + 2 * s(u * 1.4), lo: 5, ro: 5, la: 14, ra: 14 }, eyes: 'sad', mouth: 'flat' }),
  reach: (u) => ({ p: { ra: 86 + 3 * s(u * 2.2), ro: 5, lean: 12, hp: -5, la: -8, lo: 5 }, eyes: 'open', mouth: 'flat' }),
  lookback: (u) => ({ p: { twist: 36, hy: 74 + 3 * s(u * 1.1), hp: -3, la: -5, ra: 5, lo: 4, ro: 4 }, eyes: 'wide', mouth: 'tiny' }),
  peek: (u) => ({ p: { x: 0.28, tilt: -15 + 2 * s(u * 1.8), hr: -8, lo: 18, ro: 4, hy: -10 }, eyes: 'side', mouth: 'tiny' }),
  carry: (u) => ({ p: { la: 72, ra: 72, lo: -4, ro: -4, lean: -4, y: 0.01 * s(u * 3) }, eyes: 'open', mouth: 'flat' }),
  // Stopped dead in the middle of a step: nothing moves at all.
  frozen: () => ({ p: { ll: 30, rl: -26, la: -34, ra: 38, lean: 7, hp: -4 }, eyes: 'wide', mouth: 'tiny' }),
  // Hand over hand up a wall, and heaving on a rope with the whole body.
  climb: (u) => ({ p: { la: 138 + 30 * s(u * 5.2), ra: 138 - 30 * s(u * 5.2), lo: 6, ro: 6, ll: 22 - 24 * s(u * 5.2), rl: 22 + 24 * s(u * 5.2), lean: 5, hp: -16 }, eyes: 'open', mouth: 'flat' }),
  pull: (u) => ({ p: { la: 64, ra: 58, lo: -6, ro: -6, ll: 34, rl: -14, lean: -24 + 6 * s(u * 5.5), hp: 10, y: -0.06 }, eyes: 'angry', mouth: 'wavy' }),
  ring: (u) => ({ p: { ra: 152 + 16 * s(u * 13), ro: 10 + 6 * s(u * 13 + 1), la: -6, lo: 5, lean: -3, hp: -6 }, eyes: 'open', mouth: 'open' }),
};
const townAct = (move: TownMove, u: number, talk: number): Act => OWN[move]?.(u) ?? act(move as BloxMove, u, talk, false);

const FACES: Record<TownFace, [Eyes, Mouth, FaceExtra]> = {
  smile: ['open', 'smile', ''],
  happy: ['happy', 'grin', ''],
  grin: ['open', 'grin', ''],
  flat: ['open', 'flat', ''],
  sad: ['sad', 'frown', ''],
  cry: ['sad', 'frown', 'tears'],
  scared: ['scared', 'wavy', 'sweat'],
  shock: ['wide', 'o', ''],
  angry: ['angry', 'frown', ''],
  smirk: ['half', 'smirk', ''],
  hollow: ['hollow', 'flat', ''],
  sleep: ['shut', 'flat', ''],
  side: ['side', 'flat', ''],
  laugh: ['happy', 'wide', ''],
  worried: ['sad', 'tiny', 'sweat'],
  blush: ['happy', 'smile', 'blush'],
};
/** Things held up in front (the arm comes up further for them). */
const HELD_HIGH = ['lantern', 'candle', 'balloon', 'torch', 'sword'];

interface Body {
  av: Avatar;
  look: TownLook;
  scale: number;
  /** Stays upright at the hand whatever the arm does. */
  hand: THREE.Group;
  held: Map<string, THREE.Object3D>;
  blob: THREE.Mesh;
}

interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  fast: boolean;
  kit: Kit;
  sky: THREE.ShaderMaterial;
  dome: THREE.Mesh;
  fog: THREE.Fog;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fill: THREE.DirectionalLight;
  lamp: THREE.PointLight;
  hand: THREE.PointLight;
  clouds: THREE.Group;
  cloudMat: THREE.MeshBasicMaterial;
  stars: THREE.Points;
  moon: THREE.Mesh;
  rain: THREE.LineSegments;
  /** Winter: the ground and roof surfaces, their own colours, and whether they are white right now. */
  mats: Map<string, THREE.MeshStandardMaterial>;
  ground: THREE.Mesh;
  snowBase: Map<THREE.MeshStandardMaterial, THREE.Color>;
  outdoor: THREE.Group;
  /** The worlds beyond the town, built when a story first goes there. */
  worlds: Map<TownPlace, World>;
  wkit: WorldKit;
  /** How many surfaces were tinted white the last time (-1 = none are). */
  snowKey: number;
  rooms: Partial<Record<TownPlace, THREE.Group>>;
  glassLit: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
  bulbs: THREE.MeshBasicMaterial;
  pane: THREE.MeshBasicMaterial;
  bodies: Map<string, Body>;
  crowd: Body[];
  things: Partial<Record<Exclude<TownThing, 'none'>, Thing>>;
  objects: Map<TownObject, { g: THREE.Group; text: THREE.MeshStandardMaterial | null; key: string; flame?: THREE.Object3D }>;
  blobGeo: THREE.CircleGeometry;
  blobMat: THREE.MeshBasicMaterial;
}

let stage: Stage | null = null;

function build(fast: boolean): Stage {
  const renderer = makeRenderer(RW, RH, !fast);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = fast ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 520);
  const fog = new THREE.Fog(0xcbe5fb, 55, 230);
  scene.fog = fog;
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

  const mats = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (color: string, rough = 0.75, metal = 0): THREE.MeshStandardMaterial => {
    const k = `${color}|${rough}|${metal}`;
    let m = mats.get(k);
    if (!m) mats.set(k, (m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: Math.min(metal, 0.35) })));
    return m;
  };
  const tmat = (kind: Tex, color: string, rough = 0.9): THREE.MeshStandardMaterial => {
    const k = `${kind}:${color}|${rough}`;
    let m = mats.get(k);
    if (!m) mats.set(k, (m = new THREE.MeshStandardMaterial({ color, roughness: rough, map: detail(kind) })));
    return m;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, round = 0): THREE.Mesh => {
    const geo = round > 0 ? new RoundedBoxGeometry(w, h, d, fast ? 1 : 2, Math.min(round, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d);
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    return o;
  };
  const kit: Kit = { mat, box };

  // Windows: some are lit at night, some stay dark, and the panes of a room show the sky outside.
  const glassLit = new THREE.MeshStandardMaterial({ color: '#9CC7EA', roughness: 0.25, emissive: '#FFD27A', emissiveIntensity: 0 });
  const glassDark = new THREE.MeshStandardMaterial({ color: '#8DB8DC', roughness: 0.25 });
  const bulbs = new THREE.MeshBasicMaterial({ color: '#9A9DA6' });
  const pane = new THREE.MeshBasicMaterial({ color: '#8EC5F4' });
  const WHITE = mat('#F4F1EA', 0.8);
  const STONE = tmat('concrete', '#D9D2C2');
  const WOOD = tmat('planks', '#9A6B3F');
  const DARKWOOD = tmat('planks', '#5E3F27');
  const METAL = mat('#30343C', 0.5, 0.3);
  const LEAVES = [mat('#2F8F3A', 0.95), mat('#3FA548', 0.95), mat('#57B85A', 0.95)];
  const TRUNK = tmat('bark', '#7A5230');

  // ── Sky ──
  const sky = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() } },
    vertexShader: 'varying float vy; void main(){ vy = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying float vy; void main(){ vec3 c = vy > 0.1 ? mix(mid, top, smoothstep(0.07, 0.45, vy)) : mix(low, mid, smoothstep(-0.02, 0.07, vy)); gl_FragColor = vec4(c,1.0);\n#include <colorspace_fragment>\n}',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 12), sky);
  scene.add(dome);
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
  const clouds = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    const n = 3 + Math.floor(hash(i) * 3);
    for (let k = 0; k < n; k++) {
      const w = 7 + hash(i * 9 + k) * 9;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2 + hash(i + k * 5) * 2, 6), cloudMat);
      b.position.set(k * 4.6 - n * 2.3, hash(i * 3 + k) * 1.8, hash(i + k) * 3);
      c.add(b);
    }
    c.position.set(-110 + i * 27, 30 + hash(i + 40) * 26, -120 - hash(i + 50) * 60);
    c.userData.x0 = c.position.x;
    clouds.add(c);
  }
  scene.add(clouds);
  const starPos: number[] = [];
  for (let i = 0; i < 340; i++) {
    const a = hash(i) * Math.PI * 2;
    const e = 0.06 + hash(i + 500) * 1.3;
    starPos.push(Math.cos(a) * Math.cos(e) * 400, Math.sin(e) * 400, Math.sin(a) * Math.cos(e) * 400);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, fog: false }));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(13, 20, 14), new THREE.MeshBasicMaterial({ color: '#EEF2FF', fog: false }));
  scene.add(stars, moon);
  const rainPos = new Float32Array(700 * 6);
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#DCE8F5', transparent: true, opacity: 0.55 }));
  rain.frustumCulled = false;
  scene.add(rain);

  // ── Ground ──
  const grass = detail('grass').clone();
  grass.repeat.set(260, 260);
  grass.needsUpdate = true;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1300, 1300), new THREE.MeshStandardMaterial({ color: '#5DA648', roughness: 0.95, map: grass }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(210, 0, 100);
  ground.receiveShadow = true;
  scene.add(ground);

  // ── Pieces every place uses ──
  const tree = (b: Batch, x: number, z: number, k: number, seed = 0): void => {
    b.tbox(0.55 * k, 2.2 * k, 0.55 * k, TRUNK, PER.bark, x, 1.1 * k, z);
    const ry = hash(x * 3.1 + z + seed) * 1.2;
    b.box(2.6 * k, 1.3 * k, 2.6 * k, LEAVES[0], x, 2.7 * k, z, 0, ry);
    b.box(2.0 * k, 1.1 * k, 2.0 * k, LEAVES[1], x + 0.1 * k, 3.8 * k, z, 0, ry + 0.5);
    b.box(1.2 * k, 0.9 * k, 1.2 * k, LEAVES[2], x, 4.7 * k, z + 0.1 * k, 0, ry + 0.9);
  };
  const pine = (b: Batch, x: number, z: number, k: number): void => {
    b.tbox(0.45 * k, 2 * k, 0.45 * k, TRUNK, PER.bark, x, k, z);
    const dark = [mat('#1F5A34', 0.95), mat('#26683C', 0.95), mat('#2E7A45', 0.95)];
    for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry((1.9 - i * 0.45) * k, (2.4 - i * 0.2) * k, 7), dark[i], x, (2.6 + i * 1.5) * k, z, 0, hash(x + i) * 2);
  };
  const bush = (b: Batch, x: number, z: number, k: number): void => {
    b.box(1.5 * k, 0.9 * k, 1.1 * k, LEAVES[0], x, 0.45 * k, z, 0, hash(x + z));
    b.box(0.9 * k, 0.6 * k, 0.9 * k, LEAVES[1], x + 0.4 * k, 0.95 * k, z, 0, hash(x * 2 + z));
  };
  const flowers = (b: Batch, x0: number, x1: number, z0: number, z1: number, n: number, seed: number): void => {
    const petals = ['#F472B6', '#FDE047', '#F4F4F6', '#FB7185', '#A78BFA', '#FB923C'];
    for (let i = 0; i < n; i++) {
      const x = x0 + hash(i + seed) * (x1 - x0);
      const z = z0 + hash(i * 1.9 + seed + 3) * (z1 - z0);
      b.box(0.05, 0.26, 0.05, LEAVES[0], x, 0.13, z);
      b.box(0.17, 0.17, 0.17, mat(petals[i % petals.length], 0.8), x, 0.33, z);
    }
  };
  const lampPost = (b: Batch, x: number, z: number): void => {
    b.cyl(0.09, 0.13, 5.4, 8, METAL, x, 2.7, z);
    b.box(0.9, 0.1, 0.1, METAL, x + 0.4, 5.4, z);
    b.box(0.5, 0.2, 0.34, METAL, x + 0.8, 5.34, z);
    b.box(0.42, 0.08, 0.26, bulbs, x + 0.8, 5.2, z);
  };
  const bench = (b: Batch, x: number, z: number, ry = 0): void => {
    const c = Math.cos(ry);
    const n = Math.sin(ry);
    const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * n, z - dx * n + dz * c];
    b.tbox(2, 0.1, 0.6, WOOD, PER.planks, x, 0.55, z, 0, ry);
    const [bx, bz] = at(0, -0.3);
    b.tbox(2, 0.6, 0.1, WOOD, PER.planks, bx, 1.0, bz, 0, ry);
    for (const dx of [-0.85, 0.85]) {
      const [lx, lz] = at(dx, 0);
      b.box(0.1, 0.55, 0.55, METAL, lx, 0.275, lz, 0, ry);
    }
  };
  /** A window on a wall that faces the camera side (its front at z). */
  const win = (b: Batch, x: number, y: number, z: number, w: number, h: number, lit: boolean, trim: THREE.Material, shutters = ''): void => {
    b.box(w + 0.22, h + 0.22, 0.14, trim, x, y, z + 0.03);
    b.box(w, h, 0.1, lit ? glassLit : glassDark, x, y, z + 0.07);
    b.box(0.07, h, 0.12, trim, x, y, z + 0.08);
    b.box(w, 0.07, 0.12, trim, x, y, z + 0.08);
    b.box(w + 0.4, 0.1, 0.26, trim, x, y - h / 2 - 0.14, z + 0.1);
    if (shutters) for (const sx of [-1, 1]) b.box(0.34, h + 0.1, 0.07, mat(shutters, 0.8), x + sx * (w / 2 + 0.3), y, z + 0.05);
  };
  const door = (b: Batch, x: number, z: number, color: string, trim: THREE.Material, w = 1.25, h = 2.9): void => {
    b.box(w + 0.3, h + 0.18, 0.16, trim, x, h / 2 + 0.06, z + 0.04);
    b.box(w, h, 0.1, mat(color, 0.6), x, h / 2, z + 0.1);
    b.box(w * 0.62, h * 0.2, 0.12, glassDark, x, h * 0.78, z + 0.1);
    b.box(0.1, 0.1, 0.1, mat('#E7C24A', 0.35, 0.3), x + w * 0.36, h * 0.47, z + 0.17);
  };
  /** A gable roof whose ridge runs along x. */
  const roof = (b: Batch, x: number, y: number, zc: number, w: number, d: number, color: string, wall: THREE.Material): void => {
    const rh = d * 0.36;
    const half = d / 2 + 0.45;
    const len = Math.hypot(half, rh);
    const pitch = Math.atan2(rh, half);
    const m = tmat('shingle', color);
    for (const side of [-1, 1]) b.tbox(w + 0.9, 0.2, len + 0.1, m, PER.shingle, x, y + rh / 2 + 0.08, zc + (side * half) / 2, side * pitch);
    const tri = new THREE.Shape();
    tri.moveTo(-d / 2, 0);
    tri.lineTo(d / 2, 0);
    tri.lineTo(0, rh + 0.02);
    tri.closePath();
    for (const side of [-1, 1]) b.add(new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), wall, x + side * (w / 2 - 0.06) - 0.06, y, zc, 0, Math.PI / 2);
  };
  interface House {
    w: number;
    d: number;
    floors: number;
    wall: Tex;
    color: string;
    roof: string;
    door: string;
    shutters?: string;
    porch?: boolean;
    chimney?: boolean;
  }
  const FLOOR = 3.4;
  /** A house whose front wall is at z = front. */
  const house = (b: Batch, x: number, front: number, o: House): void => {
    const h = o.floors * FLOOR + 0.4;
    const zc = front - o.d / 2;
    const wall = tmat(o.wall, o.color);
    b.tbox(o.w, h, o.d, wall, PER[o.wall], x, h / 2, zc);
    b.box(o.w + 0.24, 0.36, o.d + 0.24, STONE, x, 0.18, zc);
    roof(b, x, h, zc, o.w, o.d, o.roof, mat(o.color, 0.9));
    const doorX = x + (o.floors > 1 ? 0 : o.w * 0.2);
    door(b, doorX, front, o.door, WHITE);
    for (let f = 0; f < o.floors; f++) {
      const y = f * FLOOR + 2.15;
      const xs = f === 0 ? (o.floors > 1 ? [-o.w * 0.31, o.w * 0.31] : [-o.w * 0.24]) : [-o.w * 0.31, 0, o.w * 0.31];
      xs.forEach((dx, i) => win(b, x + dx, y, front, 1.25, 1.5, hash(x * 1.3 + f * 7 + i * 3) > 0.35, WHITE, o.shutters ?? ''));
    }
    if (o.porch) {
      b.tbox(3.6, 0.3, 1.7, WOOD, PER.planks, doorX, 0.15, front + 0.85);
      b.box(1.6, 0.15, 0.4, STONE, doorX, 0.075, front + 1.9);
      for (const sx of [-1.6, 1.6]) b.box(0.18, 2.9, 0.18, WHITE, doorX + sx, 1.75, front + 1.55);
      b.tbox(4, 0.16, 2.1, tmat('shingle', o.roof), PER.shingle, doorX, 3.32, front + 0.95, 0.2);
    } else b.box(1.6, 0.16, 0.7, STONE, doorX, 0.08, front + 0.4);
    if (o.chimney) b.tbox(0.9, 2.4, 0.9, tmat('brick', '#A4553F'), PER.brick, x + o.w * 0.28, h + 1.6, zc - 0.6);
    // The path from the door to the pavement, and flowers under the windows.
    b.tbox(1.4, 0.04, Math.max(0.5, -1.9 - (front + 0.8)), tmat('concrete', '#D5D2CA'), PER.concrete, doorX, 0.02, (front + 0.8 - 1.9) / 2);
    flowers(b, x - o.w / 2 + 0.3, x + o.w / 2 - 0.3, front + 0.3, front + 0.9, 9, x);
  };
  const road = (b: Batch, x: number, len: number): void => {
    b.tbox(len, 0.04, 2.7, tmat('concrete', '#D5D2CA'), PER.concrete, x, 0.01, -0.35);
    b.box(len, 0.1, 0.26, mat('#C9C9CF', 0.9), x, 0.05, 1.13);
    b.tbox(len, 0.03, 8.4, tmat('asphalt', '#3D4048'), PER.asphalt, x, 0.005, 5.5);
    for (let i = 0; i < Math.floor(len / 4); i++) b.box(2, 0.036, 0.2, mat('#F2D34A', 0.9), x - len / 2 + 2 + i * 4, 0.012, 5.5);
    b.box(len, 0.1, 0.26, mat('#C9C9CF', 0.9), x, 0.05, 9.85);
  };
  /** Far hills and a line of trees behind a place. */
  const backdrop = (b: Batch, x: number, trees = true): void => {
    const hill = [mat('#4E9A44', 0.98), mat('#448A3C', 0.98), mat('#3C7D38', 0.98)];
    [[-34, -70, 30], [10, -86, 38], [44, -66, 26], [-8, -110, 46]].forEach(([dx, dz, r], i) => b.add(new THREE.SphereGeometry(r, 18, 10), hill[i % 3], x + dx, -r * 0.42, dz, 0, 0, 0, 1, 0.75, 1));
    if (trees) for (let i = 0; i < 12; i++) tree(b, x - 33 + i * 6 + hash(i + x) * 2, -23 - hash(i * 3 + x) * 5, 1.5 + hash(i + x * 2) * 0.7, i);
  };
  const sign = (text: string, w: number, h: number, x: number, y: number, z: number, o: { bg: string; fg: string; border?: string }, ry = 0): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textTexture(text, { w, h, ...o }), roughness: 0.85 }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    return m;
  };

  const wkit: WorldKit = { fast, batch: () => new Batch(), mat, tmat, box, per: PER, tree, pine, bush, lampPost, door, house, sign, glassLit, bulbs };

  const outdoor = new THREE.Group();
  const place = (fill: (b: Batch, flat: Batch) => THREE.Object3D[] | void): void => {
    const b = new Batch();
    const flat = new Batch();
    const extra = fill(b, flat) ?? [];
    const g = new THREE.Group();
    g.add(b.done(true), flat.done(false), ...extra);
    outdoor.add(g);
  };

  // ── The street (and the main character's front yard, the house in the middle) ──
  const HOUSES: Array<[number, House]> = [
    [-20, { w: 8, d: 7, floors: 2, wall: 'siding', color: '#E8DFC6', roof: '#6B4A3A', door: '#2F6F8F', shutters: '#3E6B4A', porch: true, chimney: true }],
    [-10, { w: 7.6, d: 6.6, floors: 1, wall: 'brick', color: '#C0624A', roof: '#3F4750', door: '#F2EEE6' }],
    [0, { w: 8, d: 7, floors: 2, wall: 'siding', color: '#A9C4DE', roof: '#4A4F5C', door: '#D8452E', shutters: '#F4F1EA', porch: true, chimney: true }],
    [10, { w: 7.6, d: 6.6, floors: 1, wall: 'siding', color: '#EDCB74', roof: '#7A4B3A', door: '#3C6E47', shutters: '#7A4B3A' }],
    [20, { w: 8, d: 7, floors: 2, wall: 'siding', color: '#C9DAB8', roof: '#55433A', door: '#7A4B8E', porch: true }],
  ];
  place((b, flat) => {
    road(flat, 0, 76);
    for (const [x, o] of HOUSES) house(b, x, -8, o);
    // The picket fence, with a gate gap at every path.
    const gates = HOUSES.map(([x, o]) => x + (o.floors > 1 ? 0 : o.w * 0.2));
    // The gate of the middle house (the main character's yard) is wide, so the fence is not across the people in it.
    const gap = (g: number): number => (g === 0 ? 2.6 : 0.95);
    for (let x = -30; x <= 30; x += 0.26) if (!gates.some((g) => Math.abs(x - g) < gap(g))) b.box(0.13, 0.9, 0.05, WHITE, x, 0.45, -1.9);
    for (let i = 0; i < gates.length + 1; i++) {
      const x0 = i === 0 ? -30 : gates[i - 1] + gap(gates[i - 1]);
      const x1 = i === gates.length ? 30 : gates[i] - gap(gates[i]);
      for (const y of [0.28, 0.66]) b.box(x1 - x0, 0.09, 0.04, WHITE, (x0 + x1) / 2, y, -1.93);
    }
    gates.forEach((g, i) => {
      b.box(0.1, 1.15, 0.1, DARKWOOD, g + gap(g) + 0.3, 0.575, -1.7);
      b.box(0.3, 0.26, 0.5, mat(['#D8452E', '#3B82F6', '#3FB950', '#F5C518', '#7A4B8E'][i % 5], 0.6), g + gap(g) + 0.3, 1.24, -1.7);
    });
    for (const x of [-25.4, -15, -5, 5, 15, 25.4]) tree(b, x, -10.5, 1.2 + hash(x) * 0.35);
    for (const x of [-27, -13.4, 3.6, 13.6, 27]) bush(b, x, -6.6, 1);
    lampPost(b, -9.2, -1.3);
    lampPost(b, 12.4, -1.3);
    // A porch light on the middle house: the yard's lamp.
    b.box(0.2, 0.28, 0.2, bulbs, 2.2, 2.9, -7.86);
    b.box(0.3, 0.6, 0.3, mat('#E5484D', 0.6), 16.6, 0.3, 0.6);
    backdrop(b, 0);
  });

  // ── The shop row ──
  const SX = TOWN_SPOT.shops.x;
  const SHOPS: Array<{ name: string; wall: Tex; color: string; awning: string; board: string; ink: string; door: string }> = [
    { name: 'BAKERY', wall: 'siding', color: '#F0E2C4', awning: '#D8452E', board: '#7A2E22', ink: '#FFF4DC', door: '#7A2E22' },
    { name: 'TOYS', wall: 'siding', color: '#8DB6E0', awning: '#F5C518', board: '#1F3F78', ink: '#FDE047', door: '#1F3F78' },
    { name: 'POST', wall: 'brick', color: '#B5553C', awning: '#2F6F8F', board: '#F4F1EA', ink: '#22344E', door: '#22344E' },
    { name: 'CAFE', wall: 'siding', color: '#B9D4B0', awning: '#2F7D4F', board: '#234B33', ink: '#F4F1EA', door: '#234B33' },
  ];
  place((b, flat) => {
      const shopSigns: THREE.Object3D[] = [];
      road(flat, SX, 60);
      flat.tbox(60, 0.04, 2.2, tmat('concrete', '#D5D2CA'), PER.concrete, SX, 0.012, -2.7);
      SHOPS.forEach((o, i) => {
        const x = SX - 10.5 + i * 7;
        const w = 6.6;
        b.tbox(w, 5.6, 7, tmat(o.wall, o.color), PER[o.wall], x, 2.8, -6.3);
        b.box(w + 0.2, 0.4, 7.2, STONE, x, 5.8, -6.3);
        b.box(w - 0.5, 0.9, 0.12, mat(o.board, 0.8), x, 4.55, -2.76);
        // The shop window (always lit when the lights come on), the door, the striped awning.
        b.box(3.5, 2.5, 0.14, WHITE, x - 1.1, 1.85, -2.77);
        b.box(3.2, 2.2, 0.1, glassLit, x - 1.1, 1.85, -2.73);
        b.box(3.7, 0.5, 0.3, mat(o.board, 0.8), x - 1.1, 0.35, -2.7);
        door(b, x + 2.05, -2.8, o.door, WHITE);
        const stripes = new THREE.MeshStandardMaterial({ map: stripeTexture(o.awning), roughness: 0.85 });
        const g = new THREE.BoxGeometry(w - 0.5, 0.08, 1.9);
        const uv = g.attributes.uv as THREE.BufferAttribute;
        for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * 3);
        b.add(g, stripes, x, 3.62, -1.95, 0.32);
        b.box(w - 0.5, 0.3, 0.06, mat(o.awning, 0.85), x, 3.2, -1.06);
        b.box(0.5, 0.5, 0.5, mat('#B0683F', 0.8), x + 3, 0.25, -2.3);
        b.box(0.6, 0.5, 0.6, LEAVES[i % 3], x + 3, 0.72, -2.3);
        shopSigns.push(sign(o.name, w - 0.9, 0.72, x, 4.55, -2.69, { bg: o.board, fg: o.ink }));
      });
      bench(b, SX + 5.5, -1.75);
      lampPost(b, SX - 4.2, -1.5);
      lampPost(b, SX + 10, -1.5);
      for (const dx of [-18, 18]) tree(b, SX + dx, -3.2, 1.25);
      backdrop(b, SX);
      return shopSigns;
  });

  // ── The square: town hall, clock tower, a fountain ──
  const QX = TOWN_SPOT.square.x;
  const clockTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#FBF6E6';
    g.beginPath();
    g.arc(128, 128, 122, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#1D1A22';
    g.lineWidth = 12;
    g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.lineWidth = i % 3 ? 5 : 10;
      g.beginPath();
      g.moveTo(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
      g.lineTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112);
      g.stroke();
    }
    g.lineCap = 'round';
    g.lineWidth = 13;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 - 30, 128 - 54);
    g.stroke();
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 - 44, 128 - 86);
    g.stroke();
  });
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(1.75, 28), new THREE.MeshBasicMaterial({ map: clockTex }));
  clockFace.position.set(QX + 15, 16.4, -9.87);
  place((b, flat) => {
      flat.tbox(46, 0.04, 28, tmat('cobble', '#BDB3A4'), PER.cobble, QX, 0.012, -7);
      // The town hall.
      const HALL = tmat('concrete', '#E9E1CE');
      b.tbox(18, 8.6, 9, HALL, PER.concrete, QX - 1, 4.3, -20);
      for (let i = 0; i < 3; i++) b.box(13 - i * 0.9, 0.3, 2.4 - i * 0.6, STONE, QX - 1, 0.15 + i * 0.3, -14.6 - i * 0.3);
      for (let i = 0; i < 6; i++) b.cyl(0.42, 0.46, 6.3, 12, WHITE, QX - 6.5 + i * 2.2, 4.05, -14.7);
      b.box(13.4, 0.7, 2, HALL, QX - 1, 7.55, -14.9);
      const ped = new THREE.Shape();
      ped.moveTo(-7, 0);
      ped.lineTo(7, 0);
      ped.lineTo(0, 2.5);
      ped.closePath();
      b.add(new THREE.ExtrudeGeometry(ped, { depth: 1.9, bevelEnabled: false }), HALL, QX - 1, 7.9, -15.85);
      b.box(2.9, 3.9, 0.16, DARKWOOD, QX - 1, 2.85, -15.46);
      b.box(0.08, 3.9, 0.2, mat('#3A2617', 0.8), QX - 1, 2.85, -15.44);
      for (const dx of [-6.6, -4.2, 4.2, 6.6]) win(b, QX - 1 + dx, 3.6, -15.5, 1.3, 2.6, true, WHITE);
      // The clock tower.
      b.tbox(4.4, 19, 4.4, tmat('brick', '#B5553C'), PER.brick, QX + 15, 9.5, -12.1);
      b.box(5, 0.9, 5, STONE, QX + 15, 19.4, -12.1);
      b.box(4, 4.2, 0.16, STONE, QX + 15, 16.4, -9.96);
      b.add(new THREE.ConeGeometry(3.7, 5, 4), tmat('shingle', '#3F4750'), QX + 15, 22.3, -12.1, 0, Math.PI / 4);
      door(b, QX + 15, -9.9, '#5E3F27', STONE);
      // The fountain.
      b.cyl(2.5, 2.7, 0.7, 20, STONE, QX - 11, 0.35, -5.5);
      b.cyl(2.2, 2.2, 0.06, 20, mat('#4FA3E0', 0.15), QX - 11, 0.72, -5.5);
      b.cyl(0.3, 0.4, 1.9, 10, STONE, QX - 11, 1.3, -5.5);
      b.cyl(0.95, 0.5, 0.3, 14, STONE, QX - 11, 2.3, -5.5);
      // Bunting across the back of the square.
      const flags = ['#E5484D', '#F5C518', '#3B82F6', '#3FB950', '#F472B6'];
      for (const px of [-11, 9]) b.cyl(0.08, 0.1, 6.2, 8, METAL, QX + px, 3.1, -11);
      for (let i = 0; i < 19; i++) {
        const u = i / 18;
        b.box(0.5, 0.56, 0.03, mat(flags[i % 5], 0.8), QX - 11 + u * 20, 6.1 - 1.3 * Math.sin(Math.PI * u), -11, 0, 0, Math.PI / 4);
      }
      bench(b, QX + 5.2, -3.4);
      bench(b, QX - 5.6, -9.4);
      lampPost(b, QX - 4.4, -1.6);
      lampPost(b, QX + 8.6, -4);
      house(b, QX - 24, -14, { w: 8, d: 7, floors: 2, wall: 'brick', color: '#C98A5A', roof: '#55433A', door: '#234B33', shutters: '#234B33' });
      house(b, QX + 27, -13, { w: 7.6, d: 6.6, floors: 2, wall: 'siding', color: '#EAD7B5', roof: '#6B4A3A', door: '#7A2E22' });
      for (const dx of [-17, 22.5]) tree(b, QX + dx, -12, 1.4);
      backdrop(b, QX);
      return [clockFace, sign('TOWN HALL', 6.4, 0.56, QX - 1, 7.55, -13.88, { bg: '#E9E1CE', fg: '#3A332A' })];
  });

  // ── The school ──
  const CX = TOWN_SPOT.school.x;
  place((b, flat) => {
      road(flat, CX, 64);
      flat.tbox(34, 0.03, 9, tmat('asphalt', '#55585F'), PER.asphalt, CX, 0.012, -6.2);
      const BR = tmat('brick', '#A8503A');
      b.tbox(26, 7.8, 9, BR, PER.brick, CX, 3.9, -15.5);
      b.box(26.4, 0.5, 9.4, STONE, CX, 8.05, -15.5);
      b.box(26.2, 0.3, 0.2, STONE, CX, 4.05, -10.95);
      for (const f of [0, 1]) for (const dx of [-10.4, -7.2, -4, 4, 7.2, 10.4]) win(b, CX + dx, 2.3 + f * 3.7, -11, 2, 1.8, hash(dx + f * 5) > 0.3, WHITE);
      // The way in: steps, double doors, a canopy.
      for (let i = 0; i < 2; i++) b.box(6.4 - i, 0.25, 1.8 - i * 0.6, STONE, CX, 0.125 + i * 0.25, -10.3 - i * 0.3);
      for (const dx of [-0.72, 0.72]) door(b, CX + dx, -11.02, '#2F5F94', WHITE, 1.35, 3.2);
      b.box(6.6, 0.3, 2.4, STONE, CX, 4.25, -10);
      for (const dx of [-2.9, 2.9]) b.box(0.3, 3.7, 0.3, WHITE, CX + dx, 2.35, -9.1);
      // The flag, the bus stop, the bus, a hopscotch.
      b.cyl(0.07, 0.09, 8.4, 8, mat('#E7E7EC', 0.4), CX - 9.5, 4.2, -6);
      b.box(1.7, 1, 0.04, mat('#D8452E', 0.8), CX - 8.6, 7.7, -6);
      b.cyl(0.06, 0.06, 2.9, 8, METAL, CX + 8.6, 1.45, 0.7);
      bench(b, CX + 6.6, -1.2);
      const BUS = mat('#F5B81C', 0.55);
      b.box(8, 2.3, 2.5, BUS, CX - 13.5, 1.75, 5.2);
      b.box(1.4, 1.2, 2.3, BUS, CX - 8.9, 1.2, 5.2);
      b.box(7.4, 0.75, 2.54, mat('#1D2430', 0.3), CX - 13.5, 2.25, 5.2);
      b.box(8.02, 0.14, 2.52, mat('#22242A', 0.6), CX - 13.5, 1.15, 5.2);
      for (const dx of [-16, -10.4]) for (const dz of [4, 6.4]) b.cyl(0.52, 0.52, 0.4, 14, mat('#1A1B20', 0.8), CX + dx, 0.52, dz, Math.PI / 2);
      for (let i = 0; i < 5; i++) flat.box(0.9, 0.034, 0.9, mat(i % 2 ? '#F4F1EA' : '#F5C518', 0.9), CX + 4.2 + (i % 2 ? 0.5 : 0), 0.016, -3 - i * 0.95);
      lampPost(b, CX - 4.4, -1.4);
      for (const dx of [-17, 17]) tree(b, CX + dx, -6, 1.5);
      backdrop(b, CX);
      return [sign('SCHOOL', 5.4, 1, CX, 5.6, -10.93, { bg: '#234B33', fg: '#F4F1EA' }), sign('BUS', 0.9, 0.9, CX + 8.6, 2.95, 0.74, { bg: '#2F5F94', fg: '#FFFFFF', border: '#FFFFFF' })];
  });

  // ── The park ──
  const PX = TOWN_SPOT.park.x;
  place((b, flat) => {
    flat.tbox(66, 0.04, 2.5, tmat('concrete', '#DCC591'), PER.concrete, PX, 0.012, -0.3);
    flat.cyl(5.4, 5.4, 0.05, 28, mat('#B9B3A6', 0.9), PX - 9.5, 0.02, -11);
    flat.cyl(5, 5, 0.06, 28, mat('#4FA3E0', 0.12), PX - 9.5, 0.03, -11);
    [[-19, -6], [-15, -17], [-3, -15], [5, -11], [17, -15], [22, -6], [12, -20], [-24, -13], [26, -18]].forEach(([dx, dz], i) => tree(b, PX + dx, dz, 1.2 + hash(i + 4) * 0.7, i));
    bench(b, PX + 3.6, -2.2);
    bench(b, PX - 6.4, -4.6, 0.5);
    // A swing set and a slide.
    const BAR = mat('#D8452E', 0.5);
    for (const dx of [-1.9, 1.9]) for (const lean of [-0.28, 0.28]) b.box(0.14, 3.4, 0.14, BAR, PX + 9 + dx, 1.62, -7 + lean * 1.7, lean);
    b.box(4.1, 0.14, 0.14, BAR, PX + 9, 3.24, -7);
    for (const dx of [-0.85, 0.85]) {
      for (const cx of [-0.3, 0.3]) b.box(0.04, 2.3, 0.04, METAL, PX + 9 + dx + cx, 2.05, -7);
      b.box(0.74, 0.08, 0.34, mat('#22242A', 0.8), PX + 9 + dx, 0.9, -7);
    }
    b.box(0.9, 0.12, 4.2, mat('#3B82F6', 0.4), PX + 15, 1.35, -7.4, 0.55);
    for (const dx of [-0.4, 0.4]) b.box(0.1, 2.5, 0.1, METAL, PX + 15 + dx, 1.25, -9.3);
    b.box(1, 0.1, 0.9, METAL, PX + 15, 2.5, -9.5);
    flowers(b, PX - 16, PX + 16, -6, -2.6, 46, 31);
    for (const [dx, dz] of [[-12, -3.8], [7.4, -3.2], [19, -10]]) bush(b, PX + dx, dz, 1.1);
    lampPost(b, PX - 4.2, -1.8);
    backdrop(b, PX);
  });

  // ── The hill over the town ──
  const HX = TOWN_SPOT.hill.x;
  place((b) => {
    const WALL = tmat('cobble', '#A9A294');
    for (const [x0, x1] of [[-16, -1.6], [1.6, 16]]) b.tbox(x1 - x0, 0.95, 0.7, WALL, PER.cobble, HX + (x0 + x1) / 2, 0.475, -5.6);
    // One bare tree.
    const BARE = tmat('bark', '#4A3526');
    b.tbox(0.8, 5.4, 0.8, BARE, PER.bark, HX + 4.8, 2.7, -3.6);
    [[1.3, 5.2, 0, 0.9, 3.2], [-1.2, 5.6, 0.3, -0.8, 2.8], [0.5, 6.6, -0.6, 0.35, 2.4], [-0.5, 4.4, 0.5, -1.15, 2], [1.9, 6.6, 0.3, 0.3, 1.6]].forEach(([dx, y, dz, rz, len]) => b.box(0.3, len, 0.3, BARE, HX + 4.8 + dx, y, -3.6 + dz, 0, 0, -rz));
    // The town below: small houses far away, their windows lit at night.
    for (let i = 0; i < 20; i++) {
      const x = HX - 46 + hash(i * 3) * 92;
      const z = -34 - hash(i * 5 + 1) * 36;
      const w = 2.2 + hash(i) * 1.2;
      const c = ['#E8DFC6', '#C0624A', '#A9C4DE', '#EDCB74', '#C9DAB8'][i % 5];
      b.box(w, 1.7, 2.2, mat(c, 0.9), x, 0.85, z);
      for (const side of [-1, 1]) b.box(w + 0.3, 0.1, 1.5, mat('#5A4A44', 0.9), x, 2.05, z + side * 0.58, side * 0.62);
      b.box(0.5, 0.5, 0.06, glassLit, x - 0.4, 1, z + 1.12);
      if (i % 2) b.box(0.5, 0.5, 0.06, glassLit, x + 0.5, 1, z + 1.12);
    }
    const hill = mat('#4C9442', 0.98);
    b.add(new THREE.SphereGeometry(20, 18, 10), hill, HX - 30, -6, -20, 0, 0, 0, 1, 0.55, 1);
    b.add(new THREE.SphereGeometry(24, 18, 10), hill, HX + 34, -8, -24, 0, 0, 0, 1, 0.55, 1);
    for (let i = 0; i < 26; i++) b.add(new THREE.ConeGeometry(0.1, 0.5, 4), LEAVES[i % 3], HX - 9 + hash(i * 2) * 18, 0.25, -4.6 + hash(i * 7) * 6);
    b.box(1.1, 0.6, 0.9, mat('#8C8A84', 0.95), HX - 5.6, 0.3, -2.8, 0, 0.5);
    b.box(0.6, 0.4, 0.6, mat('#9A978F', 0.95), HX - 4.8, 0.2, -2.3, 0, 1.1);
    backdrop(b, HX, false);
  });

  // ── The woods ──
  const WX = TOWN_SPOT.woods.x;
  place((b, flat) => {
    flat.tbox(74, 0.03, 60, tmat('grass', '#3F6B3A'), PER.grass, WX, 0.008, -20);
    flat.tbox(2.8, 0.03, 54, tmat('concrete', '#8B6B4A'), PER.concrete, WX, 0.014, -16);
    for (let i = 0; i < 96; i++) {
      const x = -34 + hash(i * 1.3) * 68;
      const z = -2.6 - hash(i * 2.9 + 4) * 42;
      if (Math.abs(x) < 3 || (Math.abs(x) < 5.5 && z > -5)) continue;
      pine(b, WX + x, z, 1.4 + hash(i * 0.7) * 1.4);
    }
    for (const dx of [-5.4, 5.8]) pine(b, WX + dx, 1.6, 2.6);
    b.add(new THREE.CylinderGeometry(0.42, 0.48, 3.6, 10), TRUNK, WX + 3.6, 0.44, -1.9, 0, 0.5, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const x = WX - 4 + hash(i + 60) * 8;
      const z = -3.6 + hash(i + 70) * 3;
      b.cyl(0.05, 0.06, 0.22, 6, WHITE, x, 0.11, z);
      b.add(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#D8452E', 0.6), x, 0.2, z);
    }
    backdrop(b, WX, false);
  });
  scene.add(outdoor);

  // ── Rooms: a floor, three walls and a ceiling that let the light in, open on the camera's side ──
  const rooms: Partial<Record<TownPlace, THREE.Group>> = {};
  const room = (id: TownPlace, wall: string, floor: THREE.Material, per: number, winX: number, curtain: string, fill: (b: Batch, x: number, z: number) => void, ...extra: THREE.Object3D[]): void => {
    const { x, z } = TOWN_SPOT[id];
    const shell = new Batch();
    const b = new Batch();
    const W = mat(wall, 0.95);
    shell.tbox(13, 0.2, 15, floor, per, x, -0.08, z + 2.5);
    // The back wall, with a hole where the window is (curtain '' = no window, 'bars' = a barred one).
    const bare = !!ROOM_LIGHT[id];
    if (!curtain) shell.box(12.6, 5.6, 0.3, W, x, 2.8, z - 4.65);
    else {
      shell.box(12.6, 1.7, 0.3, W, x, 0.85, z - 4.65);
      shell.box(12.6, 1.6, 0.3, W, x, 4.8, z - 4.65);
      shell.box(6.3 + winX - 1.2, 2.3, 0.3, W, x + (-6.3 + winX - 1.2) / 2, 2.85, z - 4.65);
      shell.box(6.3 - winX - 1.2, 2.3, 0.3, W, x + (6.3 + winX + 1.2) / 2, 2.85, z - 4.65);
    }
    for (const sx of [-1, 1]) shell.box(0.3, 5.6, 15, W, x + sx * 6.15, 2.8, z + 2.5);
    shell.box(12.6, 0.2, 15, bare ? W : mat('#F3EEE2', 0.95), x, 5.7, z + 2.5);
    if (!bare) shell.box(12, 0.22, 0.08, WHITE, x, 0.11, z - 4.46);
    if (curtain === 'bars') {
      shell.box(2.4, 2.3, 0.05, pane, x + winX, 2.85, z - 4.7);
      for (let i = -2; i <= 2; i++) b.box(0.09, 2.3, 0.09, METAL, x + winX + i * 0.44, 2.85, z - 4.56);
      b.box(2.4, 0.09, 0.09, METAL, x + winX, 2.85, z - 4.55);
    } else if (curtain) {
      shell.box(2.4, 2.3, 0.05, pane, x + winX, 2.85, z - 4.7);
      b.box(2.7, 0.14, 0.36, WHITE, x + winX, 1.66, z - 4.5);
      b.box(0.08, 2.3, 0.14, WHITE, x + winX, 2.85, z - 4.58);
      b.box(2.4, 0.08, 0.14, WHITE, x + winX, 2.85, z - 4.58);
      for (const sx of [-1, 1]) b.box(0.5, 2.6, 0.1, mat(curtain, 0.9), x + winX + sx * 1.42, 2.9, z - 4.44);
      b.box(3.5, 0.1, 0.16, DARKWOOD, x + winX, 4.22, z - 4.42);
    }
    fill(b, x, z);
    const g = new THREE.Group();
    g.add(shell.done(false), b.done(true), ...extra);
    g.visible = false;
    rooms[id] = g;
    scene.add(g);
  };

  room('bedroom', '#E5D1B3', tmat('planks', '#A07C52'), PER.planks, 0.8, '#D8452E', (b, x, z) => {
    b.tbox(2.5, 0.5, 4.3, WOOD, PER.planks, x - 4.4, 0.25, z - 2.2);
    b.box(2.3, 0.34, 4.1, WHITE, x - 4.4, 0.66, z - 2.2);
    b.box(2.36, 0.16, 2.7, mat('#3B6FB6', 0.9), x - 4.4, 0.86, z - 1.4);
    b.box(1.6, 0.24, 0.8, mat('#FBFAF5', 0.9), x - 4.4, 0.92, z - 3.7);
    b.tbox(2.5, 1.7, 0.2, WOOD, PER.planks, x - 4.4, 0.85, z - 4.38);
    b.tbox(0.9, 0.9, 0.8, WOOD, PER.planks, x - 2.5, 0.45, z - 4);
    b.cyl(0.1, 0.16, 0.4, 8, METAL, x - 2.5, 1.1, z - 4);
    b.cyl(0.2, 0.34, 0.4, 10, bulbs, x - 2.5, 1.48, z - 4);
    b.tbox(2.2, 3.5, 1, DARKWOOD, PER.planks, x + 4.7, 1.75, z - 3.95);
    b.box(0.04, 3.2, 0.04, mat('#3A2617', 0.8), x + 4.7, 1.75, z - 3.44);
    for (const sx of [-0.14, 0.14]) b.box(0.07, 0.3, 0.07, mat('#E7C24A', 0.35, 0.3), x + 4.7 + sx, 1.8, z - 3.42);
    b.cyl(2.1, 2.1, 0.04, 26, mat('#C0463A', 0.95), x + 0.4, 0.02, z - 0.4);
    b.cyl(1.5, 1.5, 0.045, 26, mat('#EBD9B0', 0.95), x + 0.4, 0.022, z - 0.4);
    b.tbox(1.3, 0.7, 0.8, mat('#4C8FD1', 0.7), 2, x + 2.7, 0.35, z - 3.9);
    for (let i = 0; i < 3; i++) b.box(0.3, 0.3, 0.3, mat(['#F5C518', '#D8452E', '#3FB950'][i], 0.6), x + 2.3 + i * 0.4, 0.85, z - 3.9 + (i % 2) * 0.1, 0, i * 0.5);
    b.box(1.5, 1.1, 0.04, mat('#22344E', 0.8), x - 2.1, 3.5, z - 4.47);
    b.add(new THREE.CircleGeometry(0.3, 16), mat('#F5C518', 0.8), x - 2.4, 3.6, z - 4.44);
    b.box(0.5, 0.08, 0.02, WHITE, x - 1.75, 3.3, z - 4.44, 0, 0, 0.5);
  });

  room('kitchen', '#F1E3B0', tmat('tile', '#EFEBE1'), PER.tile, -0.4, '#F4F1EA', (b, x, z) => {
    const CAB = mat('#F4F1EA', 0.7);
    const TOP = mat('#5C4A3A', 0.5);
    b.box(8.6, 1.15, 0.95, CAB, x - 1.5, 0.575, z - 4);
    b.box(8.7, 0.1, 1.05, TOP, x - 1.5, 1.2, z - 3.98);
    for (let i = 0; i < 6; i++) {
      b.box(0.03, 0.95, 0.02, mat('#C9C3B6', 0.8), x - 5.1 + i * 1.44, 0.6, z - 3.52);
      b.box(0.08, 0.08, 0.06, METAL, x - 4.5 + i * 1.44, 0.85, z - 3.5);
    }
    // The stove, the sink under the window, the fridge.
    b.box(1.4, 0.04, 0.9, mat('#1D1E24', 0.4), x - 4.6, 1.27, z - 4);
    for (const [dx, dz] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) b.cyl(0.17, 0.17, 0.03, 12, mat('#3A3C44', 0.5), x - 4.6 + dx, 1.3, z - 4 + dz);
    b.box(1.2, 0.5, 0.03, mat('#1D1E24', 0.3), x - 4.6, 0.62, z - 3.5);
    b.box(1.3, 0.05, 0.7, mat('#B9C0C8', 0.3, 0.3), x - 0.4, 1.26, z - 4);
    b.cyl(0.04, 0.04, 0.45, 8, mat('#B9C0C8', 0.3, 0.3), x - 0.4, 1.5, z - 4.3);
    b.box(0.05, 0.05, 0.3, mat('#B9C0C8', 0.3, 0.3), x - 0.4, 1.72, z - 4.18);
    b.box(1.6, 3.2, 1.2, mat('#DDE3EA', 0.35), x + 4.9, 1.6, z - 3.85);
    b.box(1.62, 0.03, 1.22, mat('#A9B1BA', 0.5), x + 4.9, 2.1, z - 3.85);
    for (const y of [1.5, 2.6]) b.box(0.06, 0.6, 0.06, METAL, x + 4.3, y, z - 3.2);
    for (const [dx, w] of [[-4.6, 2.2], [2.5, 2.4]]) b.box(w, 1.3, 0.55, CAB, x + dx, 3.75, z - 4.24);
    // The table and two chairs.
    b.tbox(2.4, 0.1, 1.5, WOOD, PER.planks, x - 3.5, 1.1, z - 1.3);
    for (const [dx, dz] of [[-1.05, -0.6], [1.05, -0.6], [-1.05, 0.6], [1.05, 0.6]]) b.box(0.12, 1.1, 0.12, WOOD, x - 3.5 + dx, 0.55, z - 1.3 + dz);
    for (const sx of [-1, 1]) {
      b.box(0.6, 0.08, 0.6, WOOD, x - 3.5 + sx * 1.75, 0.65, z - 1.3);
      b.box(0.08, 0.9, 0.6, WOOD, x - 3.5 + sx * 2.05, 1.1, z - 1.3);
      for (const dz of [-0.24, 0.24]) b.box(0.08, 0.65, 0.08, WOOD, x - 3.5 + sx * 1.5, 0.325, z - 1.3 + dz);
    }
    b.cyl(0.34, 0.2, 0.16, 12, mat('#3B82F6', 0.5), x - 3.5, 1.23, z - 1.3);
    for (let i = 0; i < 3; i++) b.add(new THREE.SphereGeometry(0.11, 10, 8), mat(['#D8452E', '#F5C518', '#3FB950'][i], 0.5), x - 3.6 + i * 0.12, 1.36, z - 1.3 + (i % 2) * 0.1);
  });

  const chalk = canvasTex(512, 180, (g) => {
    g.fillStyle = '#2F4F3E';
    g.fillRect(0, 0, 512, 180);
    g.strokeStyle = 'rgba(244,241,234,0.9)';
    g.fillStyle = 'rgba(244,241,234,0.9)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.font = '700 54px "Comic Sans MS", "Segoe Print", cursive';
    g.fillText('2 + 2 = 4', 40, 78);
    g.beginPath();
    g.arc(410, 62, 30, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(410 + Math.cos(a) * 40, 62 + Math.sin(a) * 40);
      g.lineTo(410 + Math.cos(a) * 54, 62 + Math.sin(a) * 54);
      g.stroke();
    }
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.moveTo(40, 118 + i * 28);
      g.lineTo(300 - i * 80, 118 + i * 28);
      g.stroke();
    }
  });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.1), new THREE.MeshStandardMaterial({ map: chalk, roughness: 0.95 }));
  board.position.set(TOWN_SPOT.classroom.x - 1.2, 2.95, TOWN_SPOT.classroom.z - 4.43);
  room(
    'classroom',
    '#DCE7D0',
    tmat('planks', '#C9A774'),
    PER.planks,
    4.3,
    '#3B6FB6',
    (b, x, z) => {
      b.tbox(6.4, 2.5, 0.1, WOOD, PER.planks, x - 1.2, 2.95, z - 4.48);
      b.box(6.2, 0.1, 0.24, WOOD, x - 1.2, 1.74, z - 4.38);
      b.box(0.3, 0.07, 0.07, WHITE, x - 2.6, 1.82, z - 4.36);
      // The teacher's desk, with an apple on it.
      b.tbox(2.2, 1.1, 1, DARKWOOD, PER.planks, x + 4.2, 0.55, z - 2.9);
      b.box(2.4, 0.08, 1.2, WOOD, x + 4.2, 1.14, z - 2.9);
      b.add(new THREE.SphereGeometry(0.14, 12, 9), mat('#D8452E', 0.4), x + 4.7, 1.32, z - 2.9);
      // Six desks facing the board.
      for (const dz of [-1.5, -3]) {
        for (const dx of [-4, -1.6, 0.8]) {
          b.tbox(1.4, 0.08, 0.85, WOOD, PER.planks, x + dx, 1, z + dz);
          for (const sx of [-0.62, 0.62]) b.box(0.07, 1, 0.75, METAL, x + dx + sx, 0.5, z + dz);
          b.box(0.6, 0.07, 0.55, mat('#3B6FB6', 0.6), x + dx, 0.6, z + dz + 0.8);
          b.box(0.6, 0.65, 0.07, mat('#3B6FB6', 0.6), x + dx, 1, z + dz + 1.08);
          for (const sx of [-0.25, 0.25]) b.box(0.06, 0.6, 0.06, METAL, x + dx + sx, 0.3, z + dz + 0.8);
        }
      }
      b.cyl(0.42, 0.42, 0.06, 20, WHITE, x - 5.2, 4.4, z - 4.46, Math.PI / 2);
      b.box(0.05, 0.3, 0.02, METAL, x - 5.2, 4.52, z - 4.42);
      b.box(0.2, 0.05, 0.02, METAL, x - 5.1, 4.4, z - 4.42);
    },
    board,
  );

  // ── Rooms beyond the town ──
  const GOLD = mat('#E7C24A', 0.4, 0.3);
  const RED = mat('#B3261E', 0.85);
  const EMBER = new THREE.MeshBasicMaterial({ color: '#FFA63D' });
  const WARM = new THREE.MeshBasicMaterial({ color: '#FFE7A8' });

  // The meeting hall: a lectern on a low platform, a banner, benches down both sides.
  room('hall', '#E6DCC6', tmat('planks', '#B08B5E'), PER.planks, -4.4, '#7A2E22', (b, x, z) => {
    b.tbox(6.4, 0.26, 2.3, WOOD, PER.planks, x + 0.8, 0.13, z - 3.3);
    b.tbox(1.1, 1.25, 0.7, DARKWOOD, PER.planks, x + 0.8, 0.88, z - 2.9);
    b.box(1.3, 0.08, 0.9, DARKWOOD, x + 0.8, 1.54, z - 2.9, 0.25);
    b.box(3.2, 2.5, 0.06, RED, x + 0.8, 3.5, z - 4.46);
    b.box(3.4, 0.14, 0.14, DARKWOOD, x + 0.8, 4.8, z - 4.44);
    b.add(new THREE.CircleGeometry(0.72, 20), GOLD, x + 0.8, 3.6, z - 4.42);
    for (const sx of [-1, 1])
      for (let r = 0; r < 3; r++) {
        const bx = x + sx * 4.4;
        const bz = z - 1.9 + r * 1.7;
        b.tbox(2.7, 0.1, 0.55, WOOD, PER.planks, bx, 0.55, bz);
        b.tbox(2.7, 0.62, 0.09, WOOD, PER.planks, bx, 1, bz + 0.26);
        for (const dx of [-1.2, 1.2]) b.box(0.1, 0.55, 0.5, DARKWOOD, bx + dx, 0.275, bz);
      }
    b.cyl(0.05, 0.05, 3.6, 6, METAL, x + 5.3, 1.8, z - 4);
    b.box(1.2, 0.8, 0.04, mat('#2F5F94', 0.8), x + 4.7, 3.1, z - 4);
    b.cyl(0.5, 0.5, 0.06, 20, WHITE, x + 3.9, 4.3, z - 4.46, Math.PI / 2);
    b.box(0.05, 0.34, 0.02, METAL, x + 3.9, 4.44, z - 4.42);
    b.box(0.24, 0.05, 0.02, METAL, x + 4, 4.3, z - 4.42);
  });

  // The office of whoever is in charge.
  room('office', '#D9D0BE', tmat('planks', '#8A6A47'), PER.planks, -1.2, '#2F4F3A', (b, x, z) => {
    b.tbox(12.3, 1.25, 0.08, DARKWOOD, PER.planks, x, 0.625, z - 4.46);
    b.tbox(3.6, 1.05, 1.5, DARKWOOD, PER.planks, x + 2.4, 0.525, z - 2.5);
    b.tbox(3.9, 0.1, 1.8, WOOD, PER.planks, x + 2.4, 1.1, z - 2.5);
    b.box(1.1, 0.14, 1, mat('#7A1F1A', 0.6), x + 2.4, 0.7, z - 3.9);
    b.box(1.1, 2, 0.16, mat('#7A1F1A', 0.6), x + 2.4, 1.6, z - 4.3);
    b.cyl(0.14, 0.18, 0.06, 10, METAL, x + 3.8, 1.18, z - 2.7);
    b.box(0.05, 0.5, 0.05, METAL, x + 3.8, 1.42, z - 2.7);
    b.box(0.46, 0.16, 0.26, mat('#2F7D4F', 0.5), x + 3.7, 1.7, z - 2.62);
    b.box(0.36, 0.04, 0.2, bulbs, x + 3.7, 1.61, z - 2.62);
    b.box(0.6, 0.16, 0.8, mat('#FBFAF5', 0.9), x + 1.5, 1.23, z - 2.5, 0, 0.1);
    b.box(0.24, 0.3, 0.24, RED, x + 2.5, 1.3, z - 2.2);
    b.box(0.9, 0.16, 0.08, GOLD, x + 2.4, 1.23, z - 1.72);
    for (let i = 0; i < 3; i++) {
      const cx = x - 5.2 + i * 1.02;
      b.box(0.96, 2.5, 0.9, mat('#8C9099', 0.5, 0.2), cx, 1.25, z - 3.95);
      for (let j = 0; j < 4; j++) {
        b.box(0.84, 0.03, 0.02, mat('#5A5E68', 0.6), cx, 0.62 + j * 0.6, z - 3.49);
        b.box(0.24, 0.06, 0.05, METAL, cx, 0.4 + j * 0.6, z - 3.47);
      }
    }
    b.box(1.7, 2.1, 0.08, GOLD, x + 2.4, 3.95, z - 4.46);
    b.box(1.4, 1.8, 0.06, mat('#2B3A55', 0.8), x + 2.4, 3.95, z - 4.42);
    b.box(0.6, 0.7, 0.03, mat('#C68E5E', 0.8), x + 2.4, 4.2, z - 4.39);
    b.box(1, 0.6, 0.03, mat('#17141D', 0.8), x + 2.4, 3.4, z - 4.39);
    b.cyl(0.05, 0.05, 3.6, 6, METAL, x + 5.3, 1.8, z - 4);
    b.box(1.2, 0.8, 0.04, RED, x + 4.7, 3.1, z - 4);
    b.box(5, 0.03, 3.2, mat('#7A2E2E', 0.95), x + 0.5, 0.016, z - 0.2);
    b.box(4.4, 0.035, 2.6, mat('#C9A46A', 0.95), x + 0.5, 0.018, z - 0.2);
  });

  // A stone cell: a bunk on chains, a bucket, the days scratched into the wall.
  room('cell', '#8E8B86', tmat('cobble', '#8F8A80'), PER.cobble, 2.6, 'bars', (b, x, z) => {
    b.box(2.2, 0.12, 4, METAL, x - 4.7, 0.8, z - 2.3);
    b.box(2, 0.2, 3.8, mat('#B9B4A6', 0.95), x - 4.7, 0.96, z - 2.3);
    b.box(1.3, 0.18, 0.7, mat('#D9D5CA', 0.95), x - 4.7, 1.12, z - 3.8);
    b.box(2, 0.08, 2.2, mat('#6E7A5E', 0.95), x - 4.7, 1.1, z - 1.6);
    for (const dz of [-4.1, -0.5]) b.box(0.05, 3.15, 0.05, METAL, x - 4.8, 1.93, z + dz, 0, 0, 0.82);
    b.cyl(0.32, 0.26, 0.6, 12, mat('#7C828C', 0.5, 0.3), x + 4.9, 0.3, z - 3.7);
    b.box(0.6, 0.08, 0.6, WOOD, x + 3.3, 0.6, z - 3.3);
    for (const [dx, dz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) b.box(0.07, 0.6, 0.07, WOOD, x + 3.3 + dx, 0.3, z - 3.3 + dz);
    const chalk = mat('#D9D5CA', 0.9);
    for (let g = 0; g < 4; g++) {
      for (let i = 0; i < 4; i++) b.box(0.035, 0.42, 0.02, chalk, x - 2 + g * 0.75 + i * 0.12, 2.5, z - 4.48);
      b.box(0.035, 0.62, 0.02, chalk, x - 1.82 + g * 0.75, 2.5, z - 4.47, 0, 0, 1);
    }
    for (const dz of [-2.6, -1.8]) {
      b.box(0.05, 0.9, 0.05, METAL, x + 5.92, 2.7, z + dz);
      b.box(0.1, 0.16, 0.3, METAL, x + 5.9, 2.2, z + dz);
    }
  });

  // The basement: jars, a boiler, the stairs up, one bare bulb.
  room('basement', '#7A6E66', tmat('concrete', '#8C8A86'), PER.concrete, 0, '', (b, x, z) => {
    for (let k = 0; k < 4; k++) b.tbox(3.6, 0.08, 0.6, WOOD, PER.planks, x - 4.1, 0.5 + k * 0.85, z - 4.15);
    for (const dx of [-1.76, 1.76]) b.box(0.1, 3.3, 0.6, DARKWOOD, x - 4.1 + dx, 1.65, z - 4.15);
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 6; i++) {
        if (hash(k * 7 + i) < 0.25) continue;
        b.cyl(0.16, 0.16, 0.38, 8, mat(['#C9833F', '#8FB35A', '#B3261E', '#E7D27A', '#7A4B8E'][(k + i) % 5], 0.3), x - 5.5 + i * 0.56, 0.75 + k * 0.85, z - 4.15);
        b.cyl(0.13, 0.13, 0.05, 8, METAL, x - 5.5 + i * 0.56, 0.96 + k * 0.85, z - 4.15);
      }
    const TANK = mat('#4A4640', 0.6, 0.3);
    b.cyl(1.1, 1.1, 3.2, 16, TANK, x + 0.6, 1.7, z - 3.4);
    b.add(new THREE.SphereGeometry(1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), TANK, x + 0.6, 3.3, z - 3.4);
    b.box(0.9, 0.7, 0.08, METAL, x + 0.6, 0.9, z - 2.3);
    b.box(0.7, 0.5, 0.06, EMBER, x + 0.6, 0.9, z - 2.25);
    for (let i = -1; i <= 1; i++) b.box(0.05, 0.5, 0.05, METAL, x + 0.6 + i * 0.2, 0.9, z - 2.2);
    b.cyl(0.14, 0.14, 1.9, 8, METAL, x + 0.6, 4.7, z - 3.4);
    b.cyl(0.1, 0.1, 5.4, 8, mat('#7C5A3A', 0.5, 0.3), x + 3, 4.9, z - 4.2, 0, 0, Math.PI / 2);
    for (let i = 0; i < 7; i++) b.tbox(1.9, 0.24, 0.6, WOOD, PER.planks, x + 4.95, 0.25 + i * 0.45, z - 1.7 - i * 0.42);
    b.box(1.5, 2.1, 0.1, DARKWOOD, x + 4.95, 4.45, z - 4.44);
    b.box(1.4, 0.07, 0.05, WARM, x + 4.95, 3.42, z - 4.36);
    b.box(0.02, 1.3, 0.02, METAL, x - 0.6, 4.95, z - 0.6);
    b.add(new THREE.SphereGeometry(0.14, 10, 8), WARM, x - 0.6, 4.22, z - 0.6);
    b.box(1, 1, 1, mat('#B98548', 0.85), x - 5.2, 0.5, z - 1.4, 0, 0.2);
    b.box(0.8, 0.8, 0.8, mat('#A9763E', 0.85), x - 5.1, 1.4, z - 1.5, 0, -0.3);
  });

  // The throne room.
  room('throne', '#9A958C', tmat('cobble', '#B5AFA4'), PER.cobble, 0, '', (b, x, z) => {
    b.box(2.9, 0.028, 13, GOLD, x, 0.014, z + 2);
    b.box(2.6, 0.03, 13, RED, x, 0.016, z + 2);
    for (let i = 0; i < 2; i++) b.tbox(5.4 - i * 1.2, 0.3, 2.6 - i * 0.6, STONE, PER.concrete, x, 0.15 + i * 0.3, z - 3.2 - i * 0.3);
    b.box(1.7, 0.6, 1.3, RED, x, 0.9, z - 3.6);
    b.box(1.9, 3.6, 0.3, GOLD, x, 2.4, z - 4.2);
    b.box(1.5, 3.1, 0.1, RED, x, 2.45, z - 4.02);
    b.add(new THREE.ConeGeometry(0.4, 0.7, 4), GOLD, x, 4.5, z - 4.2, 0, Math.PI / 4);
    for (const sx of [-1, 1]) {
      b.box(0.26, 1.1, 1.3, GOLD, x + sx * 0.95, 1.15, z - 3.6);
      b.add(new THREE.SphereGeometry(0.2, 10, 8), GOLD, x + sx * 0.95, 4.35, z - 4.2);
      b.box(1.5, 3.4, 0.05, mat('#2F4F7A', 0.85), x + sx * 3.5, 3.4, z - 4.46);
      b.box(0.6, 0.6, 0.04, GOLD, x + sx * 3.5, 3.9, z - 4.42, 0, 0, Math.PI / 4);
      b.box(1.7, 0.12, 0.12, DARKWOOD, x + sx * 3.5, 5.14, z - 4.44);
      b.cyl(0.5, 0.56, 5.6, 14, STONE, x + sx * 5.2, 2.8, z - 3.4);
      b.box(1.3, 0.3, 1.3, STONE, x + sx * 5.2, 0.15, z - 3.4);
      b.box(1.3, 0.3, 1.3, STONE, x + sx * 5.2, 5.45, z - 3.4);
      b.box(0.1, 0.6, 0.1, DARKWOOD, x + sx * 1.95, 2.5, z - 4.4);
      b.box(0.24, 0.1, 0.24, METAL, x + sx * 1.95, 2.85, z - 4.38);
      b.add(new THREE.ConeGeometry(0.2, 0.6, 7), EMBER, x + sx * 1.95, 3.2, z - 4.38);
    }
  });

  // ── Lights ──
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(fast ? 1024 : 2048, fast ? 1024 : 2048);
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  const fillLight = new THREE.DirectionalLight(0xffffff, 0.2);
  const lamp = new THREE.PointLight(0xffd9a0, 0, 26, 1.6);
  const hand = new THREE.PointLight(0xffc97a, 0, 12, 1.5);
  scene.add(sun, sun.target, hemi, fillLight, fillLight.target, lamp, hand);

  const blobTex = canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    r.addColorStop(0, 'rgba(0,0,0,0.5)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const blobGeo = new THREE.CircleGeometry(0.85, 20);

  return { renderer, scene, camera, fast, kit, sky, dome, fog, sun, hemi, fill: fillLight, lamp, hand, clouds, cloudMat, stars, moon, rain, mats, ground, snowBase: new Map(), snowKey: -1, outdoor, worlds: new Map(), wkit, rooms, glassLit, glassDark, bulbs, pane, bodies: new Map(), crowd: [], things: {}, objects: new Map(), blobGeo, blobMat };
}

// ── A body: the avatar, what it wears, what it can hold ─────────────────────
function makeBody(st: Stage, look: TownLook): Body {
  const { mat, box } = st.kit;
  const av = buildAvatar(st.kit, look.look);
  const has = (i: string): boolean => look.items.includes(i);
  const gold = mat('#E7C24A', 0.35, 0.3);
  if (has('helmet')) av.head.add(box(0.62, 0.3, 0.62, mat('#D8452E', 0.45), 0, 0.6, 0, 0.1), box(0.74, 0.05, 0.86, mat('#D8452E', 0.45), 0, 0.47, -0.04, 0.02), box(0.16, 0.16, 0.03, gold, 0, 0.6, 0.315));
  if (has('nightcap')) {
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.62, 12), mat('#3B6FB6', 0.9));
    cap.position.set(0, 0.76, -0.06);
    cap.rotation.x = -0.45;
    cap.castShadow = true;
    av.head.add(cap, box(0.6, 0.12, 0.6, mat('#F4F1EA', 0.9), 0, 0.5, 0, 0.04), box(0.14, 0.14, 0.14, mat('#F4F1EA', 0.9), 0, 0.98, -0.34, 0.05));
  }
  if (has('glasses')) {
    const dark = mat('#17141D', 0.4);
    for (const sx of [-1, 1]) av.head.add(box(0.21, 0.03, 0.03, dark, sx * 0.115, 0.38, 0.275), box(0.21, 0.03, 0.03, dark, sx * 0.115, 0.23, 0.275), box(0.03, 0.18, 0.03, dark, sx * 0.02, 0.305, 0.275), box(0.03, 0.18, 0.03, dark, sx * 0.21, 0.305, 0.275));
  }
  if (has('bow')) for (const sx of [-1, 0, 1]) av.head.add(box(sx ? 0.2 : 0.1, sx ? 0.18 : 0.12, 0.1, mat('#F472B6', 0.7), 0.16 + sx * 0.13, 0.6, 0.12, 0.03));
  if (has('scarf')) av.torso.add(box(0.86, 0.16, 0.48, mat(look.look.hatColor, 0.9), 0, 0.76, 0, 0.05), box(0.18, 0.5, 0.07, mat(look.look.hatColor, 0.9), 0.2, 0.46, 0.23, 0.02));
  if (has('sash')) {
    const band = box(0.17, 1.12, 0.45, mat('#D8452E', 0.7), 0, 0.42, 0);
    band.rotation.z = 0.72;
    av.torso.add(band, box(0.15, 0.15, 0.03, gold, -0.18, 0.56, 0.24));
  }
  if (has('mailbag')) {
    const strap = box(0.08, 1.1, 0.44, mat('#5E3F27', 0.8), 0, 0.42, 0);
    strap.rotation.z = -0.7;
    av.torso.add(strap, box(0.2, 0.42, 0.5, mat('#8A5A33', 0.8), -0.5, 0.05, 0, 0.04));
  }
  if (has('apron')) av.torso.add(box(0.66, 0.6, 0.03, mat('#F4F1EA', 0.9), 0, 0.3, 0.215), box(0.36, 0.26, 0.03, mat('#F4F1EA', 0.9), 0, 0.68, 0.215));
  if (has('crown')) {
    av.head.add(box(0.6, 0.13, 0.6, gold, 0, 0.5, 0));
    for (const [x, z] of [[-0.24, 0.24], [0, 0.26], [0.24, 0.24], [-0.24, -0.24], [0.24, -0.24], [-0.26, 0], [0.26, 0], [0, -0.26]]) av.head.add(box(0.1, 0.2, 0.1, gold, x, 0.63, z));
    av.head.add(box(0.09, 0.09, 0.04, mat('#D8452E', 0.4), 0, 0.5, 0.31));
  }
  if (has('dome')) {
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14), new THREE.MeshStandardMaterial({ color: '#DDF3FF', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.15, depthWrite: false }));
    glass.position.set(0, 0.28, 0);
    av.head.add(glass, box(0.7, 0.1, 0.56, mat('#C9CED6', 0.4, 0.3), 0, -0.04, 0, 0.04));
  }
  if (has('hood')) av.head.add(box(0.64, 0.5, 0.6, mat('#2A2630', 0.95), 0, 0.36, -0.05, 0.08), box(0.66, 0.16, 0.2, mat('#2A2630', 0.95), 0, 0.57, 0.24, 0.05));
  if (has('badge')) av.torso.add(box(0.15, 0.17, 0.03, gold, 0.2, 0.58, 0.212));
  const handGroup = new THREE.Group();
  handGroup.position.set(0, -0.72, 0.1);
  av.rArm.add(handGroup);
  const blob = new THREE.Mesh(st.blobGeo, st.blobMat);
  blob.rotation.x = -Math.PI / 2;
  blob.renderOrder = 1;
  st.scene.add(av.stand, blob);
  return { av, look, scale: look.scale, hand: handGroup, held: new Map(), blob };
}

function heldThing(st: Stage, kind: TownHeld, hi: string): THREE.Object3D {
  const { mat, box } = st.kit;
  const g = new THREE.Group();
  const glow = new THREE.MeshBasicMaterial({ color: '#FFD27A' });
  const add = (...o: THREE.Object3D[]): void => void g.add(...o);
  if (kind === 'lantern') {
    add(box(0.03, 0.2, 0.03, mat('#30343C', 0.5), 0, -0.1, 0), box(0.26, 0.05, 0.26, mat('#30343C', 0.5), 0, -0.22, 0), box(0.26, 0.05, 0.26, mat('#30343C', 0.5), 0, -0.58, 0));
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.3, 0.19), glow);
    core.position.y = -0.4;
    add(core);
    for (const [x, z] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]]) add(box(0.03, 0.34, 0.03, mat('#30343C', 0.5), x, -0.4, z));
  } else if (kind === 'candle') {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 8), glow);
    flame.position.y = 0.28;
    add(box(0.09, 0.34, 0.09, mat('#FBFAF5', 0.8), 0, 0.02, 0, 0.03), flame, box(0.26, 0.04, 0.26, mat('#B9A26A', 0.5), 0, -0.17, 0));
  } else if (kind === 'envelope' || kind === 'letter') {
    add(box(0.36, 0.24, 0.02, mat(kind === 'envelope' ? '#E7C24A' : '#FBFAF5', 0.6), 0, 0.02, 0.1));
    add(box(0.07, 0.07, 0.03, mat('#C0392B', 0.5), 0, 0.02, 0.11));
  } else if (kind === 'box') add(box(0.42, 0.36, 0.42, mat('#B98548', 0.85), 0, 0, 0.14, 0.02), box(0.44, 0.06, 0.1, mat('#E5484D', 0.7), 0, 0.02, 0.14));
  else if (kind === 'bag') add(box(0.4, 0.46, 0.3, mat('#C9A46A', 0.95), 0, -0.14, 0.04, 0.1), box(0.14, 0.1, 0.14, mat('#8A6A3A', 0.9), 0, 0.13, 0.04));
  else if (kind === 'book') add(box(0.26, 0.34, 0.07, mat(hi, 0.7), 0, 0.02, 0.1), box(0.22, 0.3, 0.075, mat('#FBFAF5', 0.9), 0.012, 0.02, 0.1));
  else if (kind === 'flower') {
    add(box(0.03, 0.4, 0.03, mat('#2F8F3A', 0.9), 0, 0.14, 0.06), box(0.1, 0.1, 0.1, mat('#F5C518', 0.7), 0, 0.38, 0.06));
    for (const [x, y] of [[-0.09, 0.38], [0.09, 0.38], [0, 0.47], [0, 0.29]]) add(box(0.09, 0.09, 0.05, mat('#F472B6', 0.7), x, y, 0.06));
  } else if (kind === 'key') {
    const m = mat('#E7C24A', 0.35, 0.3);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16), m);
    ring.position.set(0, 0.17, 0.08);
    add(ring, box(0.035, 0.26, 0.035, m, 0, -0.02, 0.08), box(0.09, 0.04, 0.035, m, 0.04, -0.12, 0.08), box(0.07, 0.04, 0.035, m, 0.03, -0.05, 0.08));
  } else if (kind === 'balloon') {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), mat('#E5484D', 0.3));
    ball.position.set(0, 1.5, 0);
    ball.scale.y = 1.15;
    ball.castShadow = true;
    add(ball, box(0.012, 1.2, 0.012, mat('#F4F1EA', 0.8), 0, 0.6, 0));
  } else if (kind === 'shovel') add(box(0.05, 1.5, 0.05, mat('#8A5A33', 0.8), 0, 0.2, 0.06), box(0.24, 0.32, 0.03, mat('#9AA1AB', 0.4, 0.3), 0, -0.68, 0.06), box(0.16, 0.05, 0.05, mat('#8A5A33', 0.8), 0, 0.96, 0.06));
  else if (kind === 'bread') {
    add(box(0.5, 0.22, 0.24, mat('#C98A3C', 0.9), 0, 0.02, 0.14, 0.1));
    for (const x of [-0.13, 0, 0.13]) add(box(0.035, 0.03, 0.2, mat('#EBCB92', 0.9), x, 0.125, 0.14));
  } else if (kind === 'spoon') add(box(0.045, 0.52, 0.045, mat('#B98548', 0.8), 0, 0.14, 0.08), box(0.15, 0.2, 0.06, mat('#B98548', 0.8), 0, 0.48, 0.08, 0.05));
  else if (kind === 'broom') add(box(0.05, 1.5, 0.05, mat('#8A5A33', 0.8), 0, 0.2, 0.06), box(0.36, 0.34, 0.1, mat('#D9B45A', 0.95), 0, -0.7, 0.06), box(0.38, 0.06, 0.11, mat('#C0392B', 0.7), 0, -0.52, 0.06));
  else if (kind === 'cup') add(box(0.2, 0.22, 0.2, mat('#F4F1EA', 0.5), 0, 0.02, 0.12, 0.03), box(0.06, 0.13, 0.05, mat('#F4F1EA', 0.5), 0.13, 0.02, 0.12), box(0.15, 0.02, 0.15, mat('#6B3F22', 0.6), 0, 0.135, 0.12));
  else if (kind === 'bell') {
    const brass = mat('#E7C24A', 0.35, 0.3);
    const cup = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.28, 12), brass);
    cup.position.set(0, -0.1, 0.08);
    cup.castShadow = true;
    add(cup, box(0.05, 0.2, 0.05, mat('#8A5A33', 0.8), 0, 0.12, 0.08), box(0.06, 0.06, 0.06, mat('#30343C', 0.5), 0, -0.26, 0.08));
  } else if (kind === 'map') {
    add(box(0.46, 0.34, 0.02, mat('#E9DDB8', 0.9), 0, 0.02, 0.1), box(0.2, 0.02, 0.025, mat('#7A6A45', 0.9), -0.08, 0.08, 0.105), box(0.02, 0.14, 0.025, mat('#7A6A45', 0.9), 0.02, 0.02, 0.105));
    for (const turn of [0.78, -0.78]) {
      const stroke = box(0.11, 0.025, 0.026, mat('#C0392B', 0.6), 0.13, -0.07, 0.106);
      stroke.rotation.z = turn;
      add(stroke);
    }
  } else if (kind === 'coin') {
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.035, 18), mat('#E7C24A', 0.35, 0.3));
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, 0.08, 0.1);
    add(disc);
  } else if (kind === 'clock') {
    add(box(0.32, 0.32, 0.1, mat('#E5484D', 0.5), 0, 0.02, 0.1, 0.07), box(0.24, 0.24, 0.02, mat('#FBFAF5', 0.7), 0, 0.02, 0.16), box(0.025, 0.1, 0.02, mat('#17141D', 0.5), 0, 0.06, 0.172), box(0.07, 0.025, 0.02, mat('#17141D', 0.5), 0.03, 0.02, 0.172));
    for (const sx of [-1, 1]) add(box(0.09, 0.07, 0.07, mat('#9AA1AB', 0.4, 0.3), sx * 0.11, 0.2, 0.1, 0.03));
  } else if (kind === 'torch') {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 7), new THREE.MeshBasicMaterial({ color: '#FFA63D' }));
    flame.position.set(0, 0.62, 0.06);
    add(box(0.07, 0.8, 0.07, mat('#5E3F27', 0.8), 0, 0.02, 0.06), box(0.16, 0.14, 0.16, mat('#30343C', 0.5), 0, 0.42, 0.06), flame);
  } else if (kind === 'sword') add(box(0.09, 1.15, 0.03, mat('#C9CED6', 0.3, 0.35), 0, 0.72, 0.06), box(0.38, 0.07, 0.08, mat('#E7C24A', 0.35, 0.3), 0, 0.12, 0.06), box(0.07, 0.24, 0.07, mat('#5E3F27', 0.8), 0, -0.02, 0.06));
  else if (kind === 'bucket') {
    const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.34, 12), mat('#8C9099', 0.5, 0.3));
    pail.position.set(0, -0.36, 0.06);
    pail.castShadow = true;
    add(pail, box(0.03, 0.2, 0.03, mat('#30343C', 0.5), 0, -0.1, 0.06), box(0.3, 0.02, 0.3, mat('#4FA3E0', 0.15), 0, -0.21, 0.06));
  } else if (kind === 'fish') add(box(0.14, 0.5, 0.2, mat('#9FB7C8', 0.4, 0.2), 0, -0.3, 0.06, 0.05), box(0.05, 0.18, 0.3, mat('#7F97A8', 0.4, 0.2), 0, -0.63, 0.06), box(0.04, 0.04, 0.04, mat('#17141D', 0.5), 0.08, -0.14, 0.1));
  else if (kind === 'rope') {
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.17 + i * 0.012, 0.035, 6, 14), mat('#C9B48A', 0.9));
      coil.position.set(0.03 * i - 0.03, -0.22, 0.06);
      coil.rotation.y = Math.PI / 2 + i * 0.12;
      add(coil);
    }
  } else {
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.36, 10), mat(hi, 0.7));
    top.position.y = 1.02;
    top.castShadow = true;
    add(top, box(0.035, 1.15, 0.035, mat('#30343C', 0.5), 0, 0.44, 0));
  }
  g.visible = false;
  return g;
}

function poseBody(st: Stage, b: Body, a: TownActor, t: number, hi: string): void {
  const cur = townAct(a.move, a.local, a.talk);
  let p = full(cur.p);
  let eyes = cur.eyes;
  let mouth = cur.mouth;
  let extra: FaceExtra = '';
  let seat = !!cur.seat;
  let desk = !!cur.desk;
  let phone = !!cur.phone;
  if (a.from && a.from !== a.move && a.blend < 1) {
    const old = townAct(a.from, a.fromLocal, 0);
    const o = full(old.p);
    const k = snap(a.blend);
    if (a.from === 'spin') o.yaw = 0;
    const out = { ...p };
    for (const key of KEYS) out[key] = o[key] + (p[key] - o[key]) * k;
    p = out;
    if (a.blend < 0.4) {
      eyes = old.eyes;
      mouth = old.mouth;
      seat = !!old.seat;
      desk = !!old.desk;
      phone = !!old.phone;
    }
  }
  // Walkers are turned the way they go by whoever places them.
  if (a.move === 'walk' || a.move === 'run') p.yaw = 0;
  if (a.held && a.move !== 'carry') {
    p.ra = Math.max(p.ra, HELD_HIGH.includes(a.held) ? 76 : 50);
    p.ro = Math.min(p.ro, 8);
  }
  const av = b.av;
  const k = b.scale;
  av.stand.visible = true;
  av.stand.scale.setScalar(k);
  av.stand.position.set(a.x + p.x * k, a.y ?? 0, a.z + p.z * k);
  av.stand.rotation.y = (a.yaw + p.yaw) * D;
  av.root.rotation.order = 'YXZ';
  av.root.position.y = p.y;
  av.root.rotation.set(p.pitch * D, 0, p.roll * D);
  av.torso.rotation.set(p.lean * D, p.twist * D, p.tilt * D);
  av.head.rotation.set(p.hp * D, p.hy * D, p.hr * D);
  av.head.scale.setScalar(k < 0.9 ? 1.14 : 1);
  av.lArm.rotation.set(-p.la * D, 0, p.lo * D);
  av.rArm.rotation.set(-p.ra * D, 0, -p.ro * D);
  av.lLeg.rotation.set(-p.ll * D, 0, p.lso * D);
  av.rLeg.rotation.set(-p.rl * D, 0, -p.rso * D);
  if (av.cape) av.cape.rotation.x = (9 + 5 * s(t * 2.3) + (a.move === 'run' ? 38 : a.move === 'walk' ? 18 : 0) + Math.max(0, p.lean) * 0.6) * D;

  if (a.face) [eyes, mouth, extra] = FACES[a.face];
  const seed = a.id.length * 1.7 + a.id.charCodeAt(0) * 0.31;
  const slot = Math.floor((t + seed) / 3.4);
  const blinkAt = slot * 3.4 + 0.5 + hash(slot + seed) * 2.4;
  if (eyes === 'open' && Math.abs(t + seed - blinkAt) < 0.06) eyes = 'shut';
  if (a.talk > 0.12) mouth = a.talk > 0.55 ? 'wide' : 'open';
  const tex = faceTexture(eyes, mouth, extra);
  if (av.face.map !== tex) {
    av.face.map = tex;
    av.face.needsUpdate = true;
  }
  av.seat.visible = seat;
  av.desk.visible = desk;
  av.phone.visible = phone && !a.held;
  av.sign.visible = false;

  // The thing in the hand hangs upright whatever the arm does.
  b.hand.rotation.set(p.ra * D, 0, p.ro * D);
  if (a.held && !b.held.has(a.held)) {
    const o = heldThing(st, a.held, hi);
    b.held.set(a.held, o);
    b.hand.add(o);
  }
  for (const [kind, o] of b.held) o.visible = kind === a.held;

  b.blob.visible = !a.y;
  b.blob.position.set(av.stand.position.x, 0.03, av.stand.position.z);
  b.blob.scale.setScalar(k * (seat ? 1.2 : 1));
}

// ── Things that stand in the place ──────────────────────────────────────────
function objectOf(st: Stage, kind: TownObject): { g: THREE.Group; text: THREE.MeshStandardMaterial | null; key: string; flame?: THREE.Object3D } {
  const hit = st.objects.get(kind);
  if (hit) return hit;
  const { mat, box } = st.kit;
  const g = new THREE.Group();
  const wood = mat('#9A6B3F', 0.85);
  const stone = mat('#C9C2B2', 0.95);
  let text: THREE.MeshStandardMaterial | null = null;
  let flame: THREE.Object3D | undefined;
  const face = (w: number, h: number, x: number, y: number, z: number): void => {
    text = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), text);
    m.position.set(x, y, z);
    g.add(m);
  };
  if (kind === 'sign') {
    g.add(box(0.14, 2.6, 0.14, mat('#8C9099', 0.5), 0, 1.3, 0), box(1.7, 1.05, 0.06, mat('#F4F1EA', 0.7), 0, 2.5, 0.08));
    face(1.62, 0.97, 0, 2.5, 0.115);
  } else if (kind === 'board') {
    g.add(box(0.14, 2.3, 0.14, wood, -1.1, 1.15, 0), box(0.14, 2.3, 0.14, wood, 1.1, 1.15, 0), box(2.5, 1.7, 0.1, wood, 0, 1.75, 0.02), box(2.8, 0.14, 0.4, wood, 0, 2.7, 0.02));
    face(1.9, 1.3, 0, 1.75, 0.08);
  } else if (kind === 'stage') {
    g.add(box(5.6, 0.7, 2.6, wood, 0, 0.35, 0), box(5.8, 0.1, 2.8, mat('#7A5230', 0.85), 0, 0.74, 0));
    for (const sx of [-1, 1]) g.add(box(0.14, 4.2, 0.14, wood, sx * 2.6, 2.1, -1.2));
    g.add(box(5.4, 1.2, 0.06, mat('#F4F1EA', 0.8), 0, 3.6, -1.2));
    face(5.2, 1.05, 0, 3.6, -1.16);
  } else if (kind === 'well') {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.08, 1, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#B9B2A2', roughness: 0.95, side: THREE.DoubleSide }));
    ring.position.y = 0.5;
    ring.castShadow = true;
    const dark = new THREE.Mesh(new THREE.CircleGeometry(0.98, 18), new THREE.MeshBasicMaterial({ color: '#05060A' }));
    dark.rotation.x = -Math.PI / 2;
    dark.position.y = 0.55;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.1, 8, 20), stone);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1;
    g.add(ring, dark, rim, box(0.14, 2.4, 0.14, wood, -1.05, 1.2, 0), box(0.14, 2.4, 0.14, wood, 1.05, 1.2, 0), box(2.3, 0.1, 0.1, wood, 0, 2.1, 0));
    for (const sz of [-1, 1]) {
      const r = box(2.7, 0.1, 1, mat('#6B4A3A', 0.9), 0, 2.62, sz * 0.36);
      r.rotation.x = sz * 0.6;
      g.add(r);
    }
    g.add(box(0.03, 0.7, 0.03, mat('#D9D2C2', 0.9), 0.2, 1.75, 0), box(0.3, 0.3, 0.3, wood, 0.2, 1.3, 0, 0.04));
  } else if (kind === 'statue') {
    const bronze = mat('#6E9486', 0.6, 0.3);
    g.add(box(1.5, 1.2, 1.5, stone, 0, 0.6, 0), box(1.8, 0.2, 1.8, stone, 0, 0.1, 0));
    g.add(box(0.36, 0.8, 0.36, bronze, -0.2, 1.6, 0), box(0.36, 0.8, 0.36, bronze, 0.2, 1.6, 0), box(0.8, 0.8, 0.4, bronze, 0, 2.4, 0), box(0.5, 0.5, 0.5, bronze, 0, 3.05, 0, 0.1), box(0.36, 0.8, 0.36, bronze, -0.6, 2.4, 0));
    const arm = box(0.36, 0.8, 0.36, bronze, 0.66, 2.95, 0);
    arm.rotation.z = -0.5;
    g.add(arm);
  } else if (kind === 'door') {
    g.add(box(0.18, 3.1, 0.3, mat('#F4F1EA', 0.8), -0.72, 1.55, 0), box(0.18, 3.1, 0.3, mat('#F4F1EA', 0.8), 0.72, 1.55, 0), box(1.62, 0.18, 0.3, mat('#F4F1EA', 0.8), 0, 3.1, 0));
    g.add(box(1.26, 2.95, 0.1, mat('#D8452E', 0.6), 0, 1.5, 0), box(0.1, 0.1, 0.1, mat('#E7C24A', 0.35, 0.3), 0.44, 1.45, 0.09));
  } else if (kind === 'table') {
    g.add(box(2.2, 0.08, 1.2, mat('#F4F1EA', 0.9), 0, 1.02, 0), box(2.24, 0.5, 1.24, mat('#D8452E', 0.9), 0, 0.76, 0));
    for (const [x, z] of [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]]) g.add(box(0.1, 1, 0.1, wood, x, 0.5, z));
  } else if (kind === 'crate') {
    g.add(box(1, 1, 1, mat('#B98548', 0.85), 0, 0.5, 0, 0.03));
    for (const z of [0.505, -0.505]) g.add(box(1.04, 0.12, 0.02, mat('#8F6233', 0.85), 0, 0.86, z), box(1.04, 0.12, 0.02, mat('#8F6233', 0.85), 0, 0.14, z), box(0.12, 0.9, 0.02, mat('#8F6233', 0.85), -0.42, 0.5, z), box(0.12, 0.9, 0.02, mat('#8F6233', 0.85), 0.42, 0.5, z));
  } else if (kind === 'rope') {
    // A long rope across the picture at hand height, a red flag at its middle.
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 70, 8), mat('#C9B48A', 0.9));
    line.rotation.z = Math.PI / 2;
    line.position.y = 1.02;
    line.castShadow = true;
    g.add(line, box(0.05, 0.5, 0.34, mat('#D8452E', 0.8), 0, 0.76, 0));
  } else if (kind === 'cage') {
    const iron = mat('#2A2C33', 0.5, 0.3);
    g.add(box(2.1, 0.14, 2.1, iron, 0, 0.07, 0), box(2.1, 0.14, 2.1, iron, 0, 2.6, 0));
    for (let i = 0; i < 7; i++) for (const sz of [-1, 1]) g.add(box(0.07, 2.5, 0.07, iron, -0.96 + i * 0.32, 1.33, sz * 0.96), box(0.07, 2.5, 0.07, iron, sz * 0.96, 1.33, -0.96 + i * 0.32));
    g.add(box(0.3, 0.36, 0.1, mat('#E7C24A', 0.4, 0.3), 0.5, 1.3, 1.02));
  } else if (kind === 'chest') {
    const band = mat('#E7C24A', 0.4, 0.3);
    g.add(box(1.5, 0.75, 0.95, mat('#7A4E2B', 0.85), 0, 0.375, 0, 0.04), box(1.54, 0.4, 0.99, mat('#8C5A33', 0.85), 0, 0.92, 0, 0.16));
    for (const x of [-0.5, 0.5]) g.add(box(0.14, 1.16, 1.02, band, x, 0.57, 0));
    g.add(box(0.24, 0.3, 0.08, band, 0, 0.72, 0.5));
  } else if (kind === 'tent') {
    const cloth = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.7, 4), mat('#C9B48A', 0.95));
    cloth.position.y = 1.35;
    cloth.rotation.y = Math.PI / 4;
    cloth.castShadow = true;
    g.add(cloth, box(0.9, 1.5, 0.06, mat('#3A2E22', 0.95), 0, 0.75, 1.2), box(0.1, 3, 0.1, wood, 0, 1.5, 0));
  } else if (kind === 'grave') {
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), mat('#6E5B46', 0.95));
    earth.scale.set(0.75, 0.3, 1.25);
    earth.position.set(0, 0.02, 0.5);
    earth.castShadow = true;
    g.add(earth, box(0.95, 1.25, 0.22, stone, 0, 0.7, -0.9, 0.06), box(1.15, 0.16, 0.5, stone, 0, 0.08, -0.9));
  } else if (kind === 'boat') {
    const hull = mat('#3F6F9F', 0.6);
    g.add(box(1.5, 0.12, 3.4, hull, 0, 0.1, 0), box(0.12, 0.6, 3.4, hull, -0.72, 0.4, 0), box(0.12, 0.6, 3.4, hull, 0.72, 0.4, 0), box(1.5, 0.6, 0.12, hull, 0, 0.4, -1.66), box(1.5, 0.6, 0.12, hull, 0, 0.4, 1.66));
    g.add(box(1.36, 0.08, 0.4, wood, 0, 0.5, -0.5), box(1.36, 0.08, 0.4, wood, 0, 0.5, 0.7));
    g.rotation.y = 1.1;
  } else {
    for (let i = 0; i < 4; i++) {
      const log = box(0.9, 0.16, 0.16, mat('#5E3F27', 0.9), 0, 0.1 + (i % 2) * 0.1, 0);
      log.rotation.y = (i * Math.PI) / 4;
      g.add(log);
    }
    flame = new THREE.Group();
    for (const [x, z, k, c] of [[0, 0, 1, '#FF8A1F'], [0.14, 0.06, 0.7, '#FFC53D'], [-0.12, -0.05, 0.6, '#FF5A1F']] as Array<[number, number, number, string]>) {
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.22 * k, 0.8 * k, 7), new THREE.MeshBasicMaterial({ color: c }));
      fl.position.set(x, 0.3 + 0.4 * k, z);
      flame.add(fl);
    }
    g.add(flame);
  }
  g.visible = false;
  st.scene.add(g);
  const o = { g, text, key: '', flame };
  st.objects.set(kind, o);
  return o;
}

const OBJECT_TEXT: Partial<Record<TownObject, { w: number; h: number; bg: string; fg: string; border?: string }>> = {
  sign: { w: 1.62, h: 0.97, bg: '#FFFFFF', fg: '#B3261E', border: '#B3261E' },
  board: { w: 1.9, h: 1.3, bg: '#F6EFD9', fg: '#2B2620' },
  stage: { w: 5.2, h: 1.05, bg: '#F4F1EA', fg: '#B3261E' },
};

const tmp = new THREE.Vector3();
const SNOW_WHITE = new THREE.Color('#F4F8FD');
const tmp2 = new THREE.Vector3();

/** Where the k-th of n townsfolk stands in a formation, from the crowd's spot (x to the right, z towards the camera),
 *  and which way they look. Everything stays within about 6 to the sides and 9 back, so no place is outgrown. */
export function townCrowdSpot(form: TownForm, n: number, k: number): { x: number; z: number; yaw: number } {
  if (form === 'line') {
    // Single file along the place, out of both sides of the picture (it folds back once the town is very big):
    // everyone looks at the back of the one in front.
    const len = 40;
    const at = (i: number): [number, number] => {
      const r = Math.floor(i / len);
      const j = i % len;
      return [(r % 2 ? -1 : 1) * (j - (Math.min(n, len) - 1) / 2) * 0.68, -1.0 - r * 2.2];
    };
    const [x, z] = at(k);
    const [px, pz] = k ? at(k - 1) : [x - 1, z];
    return { x, z, yaw: (Math.atan2(px - x, pz - z) * 180) / Math.PI };
  }
  if (form === 'pairs') {
    // Two by two, snaking the same way.
    const len = 20;
    const p = Math.floor(k / 2);
    const r = Math.floor(p / len);
    const dir = r % 2 ? -1 : 1;
    return { x: dir * ((p % len) - (Math.min(Math.ceil(n / 2), len) - 1) / 2) * 1.02, z: -1.0 - r * 3 - (k % 2) * 0.8, yaw: -dir * 90 };
  }
  if (form === 'ring') {
    // Around the one in the middle, the camera's side left open; two circles when the town is big.
    const outer = n > 26 ? Math.ceil(n * 0.6) : n;
    const inner = k >= outer;
    const count = inner ? n - outer : outer;
    const R = Math.max(2.7, outer * 0.185);
    const r = inner ? R - 1.5 : R;
    const a = ((35 + (((inner ? k - outer : k) + 0.5) / count) * 290) * Math.PI) / 180;
    const x = Math.sin(a) * r;
    const z = -0.2 + Math.cos(a) * r * 0.8;
    return { x, z, yaw: (Math.atan2(-x, -0.2 - z) * 180) / Math.PI };
  }
  // rows: ranks like an assembly, facing the camera.
  const wide = n > 24 ? 10 : 6;
  return { x: ((k % wide) - (wide - 1) / 2) * 1.02, z: -1.5 - Math.floor(k / wide) * 1.12, yaw: 0 };
}

/** The middle of a crowd behind its spot and how far it reaches from there, for the camera. */
export function townCrowdReach(n: number, form: TownForm): { back: number; r: number; side: number } {
  if (form === 'fan') {
    if (n <= 24) return { back: 2.8, r: 3.2, side: 3.2 };
    const deep = (3.3 + (Math.ceil(n / 10) - 1) * 1.35) * 0.8;
    return { back: deep * 0.55, r: Math.max(4.5, deep * 0.6 + 1.5), side: 5 };
  }
  let lo = 0;
  let far = 0;
  let side = 0;
  for (let k = 0; k < n; k++) {
    const p = townCrowdSpot(form, n, k);
    lo = Math.max(lo, p.z);
    far = Math.min(far, p.z);
    side = Math.max(side, Math.abs(p.x));
  }
  return { back: -(lo + far) / 2, r: Math.max(side, (lo - far) / 2) + 0.6, side: side + 0.5 };
}

export function renderTown(f: TownFrame, hi = '#FDE047'): TownOut {
  const fast = perfNow().fast3d;
  if (stage && stage.fast !== fast) {
    stage.renderer.dispose();
    stage.renderer.forceContextLoss();
    stage = null;
  }
  const st = (stage ??= build(fast));
  const indoor = townIndoor(f.place);
  const spot = TOWN_SPOT[f.place];
  const night = f.mood === 'night';
  // A place beyond the town: its own world (built the first time), its own light.
  const env = WORLD_ENV[f.place] ?? {};
  const maker = WORLDS[f.place];
  let world: World | null = null;
  if (maker) {
    world = st.worlds.get(f.place) ?? null;
    if (!world) {
      world = maker(st.wkit, spot.x);
      st.worlds.set(f.place, world);
      st.scene.add(world.g);
    }
  }
  for (const [id, w] of st.worlds) w.g.visible = id === f.place;
  world?.tick?.(f.t);
  const M = worldMood(f.place, f.mood, MOODS[f.mood] ?? MOODS.day);
  const room = ROOM_LIGHT[f.place];

  // Sky and light.
  (st.sky.uniforms.top.value as THREE.Color).set(M.top);
  (st.sky.uniforms.mid.value as THREE.Color).set(M.mid);
  (st.sky.uniforms.low.value as THREE.Color).set(M.low);
  st.fog.color.set(M.fog);
  st.fog.near = indoor ? 200 : M.fogNear;
  st.fog.far = indoor ? 500 : M.fogFar;
  st.renderer.setClearColor(st.fog.color, 1);
  st.scene.environmentIntensity = M.env;
  st.sun.color.set(M.sun);
  // Indoors the light comes in from the open side, so the walls do not shade the room.
  st.sun.intensity = indoor ? Math.max(0.5, M.sunPower * 0.62) * (room?.dim ?? 1) : M.sunPower;
  const sa: V3 = indoor ? [2.5, 10, 8] : M.sunAt;
  const tx = Math.round(f.cam.at[0]);
  const tz = Math.round(f.cam.at[2]);
  st.sun.position.set(tx + sa[0] * 2, sa[1] * 2, tz + sa[2] * 2);
  st.sun.target.position.set(tx, 0, tz);
  const reach = Math.min(24, Math.max(8, Math.hypot(f.cam.pos[0] - f.cam.at[0], f.cam.pos[2] - f.cam.at[2]) * 1.5 + (f.thing ? 8 : 0)));
  const sc = st.sun.shadow.camera;
  if (sc.right !== reach) {
    sc.left = -reach;
    sc.right = reach;
    sc.top = reach;
    sc.bottom = -reach;
    sc.updateProjectionMatrix();
  }
  st.hemi.color.set(indoor && night ? '#FFD9A8' : M.hemiSky);
  st.hemi.groundColor.set(indoor ? '#8A7A62' : M.hemiGround);
  st.hemi.intensity = indoor ? (night ? 0.55 : 0.95) * (room?.dim ?? 1) : M.hemi;
  st.fill.color.set(M.fillColor);
  st.fill.intensity = M.fill;
  st.fill.position.set(f.cam.pos[0], f.cam.pos[1] + 1.5, f.cam.pos[2]);
  st.fill.target.position.set(f.cam.at[0], f.cam.at[1], f.cam.at[2]);
  st.cloudMat.color.set(M.cloud);
  st.clouds.position.set(f.cam.at[0], 0, f.cam.at[2]);
  for (const c of st.clouds.children) c.position.x = ((((c.userData.x0 as number) + f.t * 0.6 + 120) % 240) + 240) % 240 - 120;
  st.clouds.visible = !env.noClouds;
  st.stars.visible = (night && !env.noClouds) || !!env.stars;
  st.moon.visible = night && !env.noClouds;
  st.dome.position.set(f.cam.pos[0], 0, f.cam.pos[2]);
  st.stars.position.copy(st.dome.position);
  st.moon.position.set(f.cam.pos[0] + 70, 150, f.cam.pos[2] - 300);
  st.glassLit.emissiveIntensity = M.glow * 1.5;
  st.glassLit.color.set(M.glow > 0.6 ? '#5A4A2C' : '#9CC7EA');
  st.glassDark.color.set(night ? '#141B33' : f.mood === 'sunset' ? '#C59A86' : '#8DB8DC');
  st.bulbs.color.set(M.glow > 0.5 ? '#FFE7A8' : '#9A9DA6');
  st.pane.color.set(M.mid);
  const lampAt = LAMP[f.place];
  st.lamp.intensity = indoor ? (night ? 26 : (room?.lamp ?? 0)) : env.lamp ? env.lamp[2] : lampAt && M.glow > 0.5 ? 34 * M.glow : 0;
  if (indoor) st.lamp.position.set(spot.x, 4.4, spot.z + 0.5);
  else if (env.lamp) st.lamp.position.set(spot.x + env.lamp[0], 3.6, spot.z + env.lamp[1]);
  else if (lampAt) st.lamp.position.set(spot.x + lampAt[0] + 0.8, 5, spot.z + lampAt[1]);

  st.outdoor.visible = !indoor && !maker;
  // The lawn goes with the story to a world that has grass, and is put away in one that lays its own ground.
  st.ground.visible = env.ground !== 'own';
  st.ground.position.set(maker ? spot.x : 210, 0, maker ? 0 : 100);
  for (const id of Object.keys(st.rooms) as TownPlace[]) st.rooms[id]!.visible = id === f.place;

  // Rain falls round the camera.
  const snowing = f.mood === 'snow';
  const white = snowing && !indoor && !env.noWeather;
  // (Counted by surfaces, so a world built while it snows turns white too.)
  const snowKey = white ? st.mats.size : -1;
  if (snowKey !== st.snowKey) {
    st.snowKey = snowKey;
    const list: THREE.MeshStandardMaterial[] = [st.ground.material as THREE.MeshStandardMaterial];
    for (const [k, m] of st.mats) if (/^(?:grass|asphalt|cobble|concrete|shingle|sand|dirt):/.test(k)) list.push(m);
    for (const m of list) {
      if (!st.snowBase.has(m)) st.snowBase.set(m, m.color.clone());
      m.color.copy(st.snowBase.get(m)!);
      if (white) m.color.lerp(SNOW_WHITE, 0.86);
    }
  }
  st.rain.visible = !indoor && (env.bubbles || ((f.mood === 'rain' || snowing) && !env.noWeather));
  if (st.rain.visible && env.bubbles) {
    // Under the sea: bubbles going up, far fewer than drops.
    const pos = st.rain.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 700; i++) {
      const on = i < 150;
      const x = f.cam.at[0] + (hash(i) - 0.5) * 30 + Math.sin(f.t * 1.3 + i) * 0.12;
      const z = f.cam.at[2] + (hash(i + 900) - 0.5) * 26;
      const y = on ? (f.t * (0.8 + hash(i + 77) * 0.9) + hash(i + 333) * 14) % 14 : -40;
      pos.setXYZ(i * 2, x, y, z);
      pos.setXYZ(i * 2 + 1, x + 0.05, y + 0.09, z);
    }
    pos.needsUpdate = true;
  } else if (st.rain.visible) {
    const pos = st.rain.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 700; i++) {
      const x = f.cam.at[0] + (hash(i) - 0.5) * 34 + (snowing ? Math.sin(f.t * 0.9 + i) * 0.35 : 0);
      const z = f.cam.at[2] + (hash(i + 900) - 0.5) * 30 + 4;
      const y = 16 - ((f.t * (snowing ? 1.6 + hash(i + 77) * 0.9 : 15 + hash(i + 77) * 6) + hash(i + 333) * 16) % 16);
      pos.setXYZ(i * 2, x, y, z);
      pos.setXYZ(i * 2 + 1, x + (snowing ? 0.07 : 0.05), y - (snowing ? 0.07 : 0.55), z);
    }
    pos.needsUpdate = true;
  }

  // People.
  const used = new Set<Body>();
  const bodyOf = (a: TownActor): Body => {
    const key = `${a.id}|${JSON.stringify(a.look)}`;
    let b = st.bodies.get(key);
    if (!b) st.bodies.set(key, (b = makeBody(st, a.look)));
    return b;
  };
  const lit: { at: THREE.Vector3 | null } = { at: null };
  const cast = f.actors.map((a) => {
    const b = bodyOf(a);
    used.add(b);
    poseBody(st, b, a, f.t, hi);
    if (!lit.at && (a.held === 'lantern' || a.held === 'candle' || a.held === 'torch')) lit.at = b.hand.getWorldPosition(new THREE.Vector3());
    return b;
  });
  if (f.crowd) {
    const c = f.crowd;
    const tight = indoor || f.place === 'home';
    const n = Math.min(tight ? 24 : TOWN_CROWD_MAX, c.n);
    const form = tight ? 'fan' : (c.form ?? 'fan');
    const per = n > 24 ? 10 : 7;
    while (st.crowd.length < n) {
      const k = st.crowd.length;
      st.crowd.push(makeBody(st, townLook(hash(k * 5 + 2) < 0.22 ? 'kid' : '', townAutoLook(`crowd${k}`, 'town'))));
    }
    for (let k = 0; k < n; k++) {
      const b = st.crowd[k];
      used.add(b);
      // Rows fanned out behind the middle of the shot, everyone turned towards it.
      const row = Math.floor(k / per);
      const inRow = Math.min(per, n - row * per);
      const ang = (((k % per) + 0.5) / inRow - 0.5) * ((per > 7 ? 2.2 : 1.9) + row * 0.12) + (hash(k + c.seed) - 0.5) * 0.12;
      const rad = 3.3 + row * 1.35 + hash(k * 3 + c.seed) * 0.4;
      let x = c.x + Math.sin(ang) * rad;
      let z = c.z - Math.cos(ang) * rad * 0.8 - 0.3;
      let yaw = NaN;
      if (form !== 'fan') {
        const p = townCrowdSpot(form, n, k);
        x = c.x + p.x + (hash(k + c.seed) - 0.5) * 0.14;
        z = c.z + p.z + (hash(k * 3 + c.seed) - 0.5) * 0.14;
        yaw = p.yaw;
      }
      let lift = 0;
      if (c.move === 'climb' && c.climb) {
        // On the wall, spread along it, each as high as they have got.
        const cols = Math.min(n, 20);
        x = c.x + c.climb.x + ((k % cols) - (cols - 1) / 2) * 1.18 + (hash(k + c.seed) - 0.5) * 0.3;
        z = c.z - 0.2 + c.climb.z + 0.36;
        lift = Math.min(c.climb.top - 1.3, 0.2 + hash(k * 7 + c.seed) * c.climb.top * 0.55 + Math.floor(k / cols) * 2.2 + (c.local ?? 0) * 0.5);
        yaw = c.turn === 'front' ? 0 : 180;
      } else if (c.move === 'pull') {
        // One team on the rope: two files leaning back, on the side they pull towards.
        const side = c.turn === 'right' ? -1 : 1;
        x = c.x + side * (2.6 + Math.floor(k / 2) * 0.86);
        z = c.z - 0.2 + (k % 2 ? 0.34 : -0.34);
        yaw = side > 0 ? -90 : 90;
      }
      // No room behind (a house right there, or a wall): they stand to both sides instead.
      if (tight) {
        const col = Math.floor(k / 2);
        x = c.x + (k % 2 ? 1 : -1) * (2.1 + (col % 4) * (indoor ? 0.98 : 1.2) + hash(k + c.seed) * 0.25);
        z = c.z - 0.9 + Math.floor(col / 4) * 1.3 + (hash(k * 3 + c.seed) - 0.5) * 0.5;
      }
      poseBody(st, b, { id: `crowd${k}`, look: b.look, move: c.move, local: f.t + hash(k) * 4, from: null, fromLocal: 0, blend: 1, talk: 0, x, z, y: lift, yaw: (c.move === 'climb' && c.climb) || c.move === 'pull' ? yaw : (Number.isNaN(yaw) ? (Math.atan2(c.x - x, c.z + 0.6 - z) * 180) / Math.PI : yaw) - (c.move === 'lookback' ? 105 : 0) + (c.turn === 'back' ? 180 : c.turn === 'left' ? 90 : c.turn === 'right' ? -90 : 0), face: c.face, held: c.held }, f.t + k * 0.7, hi);
    }
  }
  // The people who belong to the place, when the town itself is not in the shot.
  if (f.locals?.length && !f.crowd) {
    while (st.crowd.length < TOWN_LOCAL_POOL) {
      const k = st.crowd.length;
      st.crowd.push(makeBody(st, townLook(hash(k * 5 + 2) < 0.22 ? 'kid' : '', townAutoLook(`crowd${k}`, 'town'))));
    }
    for (const l of f.locals) {
      const b = st.crowd[l.k % TOWN_LOCAL_POOL];
      if (used.has(b)) continue;
      used.add(b);
      poseBody(st, b, { id: `local${l.k}`, look: b.look, move: l.move, local: f.t + hash(l.k) * 4, from: null, fromLocal: 0, blend: 1, talk: 0, x: l.x, z: l.z, y: 0, yaw: l.yaw, face: '', held: l.held }, f.t + l.k * 0.7, hi);
    }
  }
  for (const b of [...st.bodies.values(), ...st.crowd])
    if (!used.has(b)) {
      b.av.stand.visible = false;
      b.blob.visible = false;
    }

  // The creature.
  for (const th of Object.values(st.things)) if (th) th.root.visible = false;
  let thingRig: Thing | null = null;
  if (f.thing) {
    thingRig = st.things[f.thing.kind] ??= buildThing(st.scene, f.thing.kind);
    poseThing(thingRig, f.thing, f.t);
  }

  // Things standing in the place.
  for (const o of st.objects.values()) o.g.visible = false;
  for (const ob of f.objects) {
    const o = objectOf(st, ob.kind);
    o.g.visible = true;
    o.g.position.set(ob.x, 0, ob.z);
    const spec = OBJECT_TEXT[ob.kind];
    if (o.text && spec && o.key !== ob.text) {
      o.text.map?.dispose();
      o.text.map = textTexture(ob.text.toUpperCase().slice(0, 40) || ' ', spec);
      o.text.needsUpdate = true;
      o.key = ob.text;
    }
    if (o.flame) {
      o.flame.scale.set(1 + 0.08 * s(f.t * 17), 1 + 0.16 * s(f.t * 23 + 1), 1 + 0.08 * s(f.t * 13));
      if (!lit.at) lit.at = new THREE.Vector3(ob.x, 0.9, ob.z);
    }
  }
  st.hand.intensity = lit.at ? (night ? 16 : M.glow > 0.4 ? 8 : 2.5) * (1 + 0.06 * s(f.t * 19)) : 0;
  if (lit.at) st.hand.position.copy(lit.at);

  // Camera.
  const cam = st.camera;
  cam.fov = f.cam.fov;
  cam.position.set(f.cam.pos[0], Math.max(0.14, f.cam.pos[1]), f.cam.pos[2]);
  cam.up.set(0, 1, 0);
  cam.lookAt(f.cam.at[0], f.cam.at[1], f.cam.at[2]);
  cam.rotateZ(f.cam.roll * D);
  cam.setViewOffset(RW, RH, 0, (0.5 - f.cam.fy) * RH, RW, RH);
  cam.updateProjectionMatrix();
  st.renderer.render(st.scene, cam);

  const headAt = (mid: THREE.Object3D, top: THREE.Object3D | null, size: number): TownHead => {
    mid.getWorldPosition(tmp);
    const d = tmp.distanceTo(cam.position);
    const front = tmp.clone().sub(cam.position).dot(cam.getWorldDirection(tmp2)) > 0.1;
    const m = tmp.project(cam);
    const x = front ? (m.x + 1) / 2 : -1;
    const y = (1 - m.y) / 2;
    const r = size / (2 * d * Math.tan((cam.fov * D) / 2));
    let topY = y - r;
    if (top) {
      top.getWorldPosition(tmp2);
      topY = Math.min(topY, (1 - tmp2.project(cam).y) / 2);
    }
    return { x, y, top: topY, r };
  };
  const heads = cast.map((b) => headAt(b.av.headMid, b.av.headTop, 0.27 * b.scale));
  return { canvas: st.renderer.domElement, heads, thing: thingRig ? headAt(thingRig.headMid, null, 0.5) : null };
}
