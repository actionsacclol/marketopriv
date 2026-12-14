import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildThing, poseThing, type Thing } from './townThings';
import { modelUrl } from './scene3d/assets';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GRADE_SHADER } from './scene3d/stage';
import { SKY_LOOKS, makeSky, type Sky } from './kit/sky';
import { makeHills } from './kit/land';
import { skipCutoutsInAO } from './kit/ao';
import { setWaterFrame } from './kit/water';
import { airFor, makeAir, type Air, type AirKind } from './kit/air';
import { makeGrass, makeTree, setWind, type TreeKind } from './kit/foliage';
import type { BloxMove } from '@shared/blox';
import { DOOR_KNOCKS, THROW_RELEASE, TOWN_CROWD_MAX, TOWN_INDOORS, type TownForm, type TownTurn, townAutoLook, townLook, type TownFace, type TownHeld, type TownLook, type TownMood, type TownMove, type TownObject, type TownAnimal, isTownAnimal, type TownPlace, type TownThing, type TownThingMove } from '@shared/town';
import { perfNow } from '../lib/perf';
import { makeRenderer } from './char3d';
import { WORLDS, WORLD_ENV, worldMood, type World, type WorldKit } from './townWorlds';
import { buildMade, madeEnv } from './townMade';
import { townEvents, type TownEvent, type TownEvents } from './townEvents';
import { MADE_SLOTS, type MadeSlot, type MadeWorld } from '@shared/townWorld';

const isMadeSlot = (p: string): p is MadeSlot => (MADE_SLOTS as readonly string[]).includes(p);
import { cardFor, dropCard, flatLight, flatTint, paintFlat, type FlatCard, type FlatFace } from './flatPeople';
import { animalCard, animalCollar, animalSize, animalSpec, herdSpots, paintAnimal, type AnimalCard } from './flatAnimals';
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
  spikes: { x: 6600, z: 0 },
  bridge: { x: 7000, z: 0 },
  void: { x: 7400, z: 0 },
  balloons: { x: 7800, z: 0 },
  sky: { x: 8200, z: 0 },
  upside: { x: 8600, z: 0 },
  // A story's own world, place by place (townMade.ts).
  w1: { x: 10000, z: 0 },
  w2: { x: 10400, z: 0 },
  w3: { x: 10800, z: 0 },
  w4: { x: 11200, z: 0 },
  w5: { x: 11600, z: 0 },
  w6: { x: 12000, z: 0 },
  rail: { x: 13000, z: 0 },
  trench: { x: 13400, z: 0 },
  airfield: { x: 13800, z: 0 },
  lab: { x: 320, z: 300 },
  cinema: { x: 360, z: 300 },
  store: { x: 400, z: 300 },
  diner: { x: 440, z: 300 },
  living: { x: 480, z: 300 },
  drive: { x: 520, z: 300 },
};

/** A real seat in a place: where (from its spot), which way the one in it faces, and how high its top is (0 = the
 *  body's own little seat, at a table). */
export interface TownSeat {
  x: number;
  z: number;
  yaw: number;
  top: number;
}
/** The seats of the places that have them, best first (2026-12-13): whoever sits takes the next free one. */
export const TOWN_SEATS: Partial<Record<TownPlace, TownSeat[]>> = {
  cinema: [
    ...[-0.62, 0.62, -1.87, 1.87].map((x) => ({ x, z: 1.0, yaw: 0, top: 0.5 })),
    ...[-0.62, 0.62, -1.87, 1.87].map((x) => ({ x, z: -0.9, yaw: 0, top: 0.85 })),
    ...[-3.12, 3.12].map((x) => ({ x, z: 1.0, yaw: 0, top: 0.5 })),
    ...[-0.62, 0.62, -1.87, 1.87].map((x) => ({ x, z: -2.75, yaw: 0, top: 1.2 })),
  ],
  diner: [
    { x: -1.05, z: -0.3, yaw: 55, top: 0.5 },
    { x: 1.05, z: -0.3, yaw: -55, top: 0.5 },
    { x: -0.5, z: -1.45, yaw: 10, top: 0.52 },
    { x: 0.5, z: -1.45, yaw: -10, top: 0.52 },
  ],
  living: [
    { x: -0.65, z: -1.6, yaw: 8, top: 0.62 },
    { x: 0.65, z: -1.6, yaw: -8, top: 0.62 },
    { x: 2.95, z: -0.3, yaw: -55, top: 0.6 },
    { x: -1.85, z: -1.6, yaw: 12, top: 0.62 },
    { x: 1.85, z: -1.6, yaw: -12, top: 0.62 },
  ],
  // Through the windshield: the driver is on the right of the picture (the left of the car), the passenger beside them.
  drive: [
    { x: 0.72, z: 0, yaw: 0, top: 0.62 },
    { x: -0.72, z: 0, yaw: 0, top: 0.62 },
    { x: 0.7, z: -1.5, yaw: 0, top: 0.7 },
    { x: -0.7, z: -1.5, yaw: 0, top: 0.7 },
  ],
};
/** The road under the car (the drive place): it runs by a little every frame. */
let driveRoad: THREE.CanvasTexture | null = null;
/** What a room adds to the usual indoor light: how dim it is, and a light that is on at any hour. */
const ROOM_LIGHT: Partial<Record<TownPlace, { dim: number; lamp: number }>> = { cinema: { dim: 0.5, lamp: 16 }, cell: { dim: 0.72, lamp: 10 }, basement: { dim: 0.42, lamp: 30 }, throne: { dim: 0.8, lamp: 18 } };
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
  spikes: [5.6, -6.4],
  bridge: null,
  void: null,
  balloons: [-8, -6],
  sky: null,
  upside: [-9, 2],
  w1: null,
  w2: null,
  w3: null,
  w4: null,
  w5: null,
  w6: null,
  rail: [-6, -1.8],
  trench: [-4, 1.5],
  airfield: [-8, -4],
  lab: null,
  cinema: null,
  store: null,
  diner: null,
  living: null,
  drive: null,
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
  /** Lifted off the ground (in bed, in a seat). */
  y?: number;
  /** In a real seat (a room's own): the body's own little seat is not shown. */
  seated?: boolean;
  /** Degrees: 0 = facing the camera side, 180 = back to it. */
  yaw: number;
  face: TownFace | '';
  held: TownHeld | '';
  /** Hanging on a rope: where its top is tied (the line runs from there to the hand). */
  rope?: [number, number, number];
  /** The head turned (degrees, on top of the body) towards whoever is talking. */
  headTo?: number;
  /** The baby in their arms is crying (flag babycry). */
  cry?: boolean;
  /** On a phone call (call=): the phone at the ear, whatever else they do. */
  onPhone?: boolean;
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
  /** A near shot: blur what is behind the subject. */
  dof?: boolean;
  actors: TownActor[];
  crowd: { n: number; form?: TownForm; turn?: TownTurn | ''; move: TownMove; face: TownFace | ''; held: TownHeld | ''; x: number; z: number; seed: number; /** Seconds since the crowd began this move (climbers go up with it). */ local?: number; /** The wall they climb: its face and its height. */ climb?: { z: number; top: number; x: number } } | null;
  thing: { kind: Exclude<TownThing, 'none'>; move: TownThingMove; local: number; dur: number; x: number; z: number; yaw: number; /** Below the ground (standing in the sea, in a chasm). */ y?: number } | null;
  objects: Array<{ kind: TownObject | TownAnimal; text: string; x: number; z: number; /** How far a pile or crack has grown (rows, 0 up). */ grow?: number; /** A door: how far open (0 shut, 1 wide) and how hard it shakes. */ open?: number; jolt?: number; /** An animal on a leash: whose hand (index in actors) and which way it faces along x (+1 / -1). */ lead?: number; face?: number }>;
  /** Things in the air: thrown, flying across (where, and how far round they have spun). */
  flying?: Array<{ held: TownHeld; x: number; y: number; z: number; spin: number }>;
  /** What thrown things left on the floor: a splash and pieces, food, money, the thing itself. */
  mess?: Array<{ held: TownHeld; x: number; z: number; seed: number }>;
  /** The people who belong to the place (not shown with a crowd). */
  locals?: TownLocal[];
  /** The story's own world, when the place is one of its (w1 ... w6). */
  made?: MadeWorld | null;
  /** Paper planes gliding down everywhere. */
  planes?: boolean;
  /** What happens in the picture during the row (do=: a raft splitting, a fire, a fleet coming in ...). */
  events?: TownEvent[];
  /** Draw the people flat (the 2.5D style): cartoon people on cards in the 3D world. */
  flat?: boolean;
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

// Real surfaces (2026-12-11): scanned CC0 materials from Poly Haven (public/models/textures/town, credits in
// public/licenses), a light-grey colour map so the material's colour still tints it, plus its normal and roughness
// maps. They load before frames are drawn (loadTownSurfaces, presets/town.ts); until then the drawn ones stand in,
// and every surface material made so far is dressed the moment they land.
const TEX_KINDS: Tex[] = ['siding', 'brick', 'shingle', 'asphalt', 'grass', 'cobble', 'planks', 'concrete', 'tile', 'bark', 'sand', 'rock', 'dirt', 'stone'];
const real = new Map<Tex, { c: THREE.Texture; n: THREE.Texture; r: THREE.Texture }>();
const dressed = new Map<THREE.MeshStandardMaterial, Tex>();
function dress(m: THREE.MeshStandardMaterial, kind: Tex): void {
  const t = real.get(kind);
  if (!t) return;
  m.map = t.c;
  m.normalMap = t.n;
  m.normalScale.set(1.1, 1.1);
  m.roughnessMap = t.r;
  m.needsUpdate = true;
}
let surfaces: Promise<void> | null = null;
export function loadTownSurfaces(): Promise<void> {
  return (surfaces ??= (async () => {
    const loader = new THREE.TextureLoader();
    await Promise.all(
      TEX_KINDS.map(async (kind) => {
        const [c, n, r] = await Promise.all(['c', 'n', 'r'].map((s) => loader.loadAsync(modelUrl(`textures/town/${kind}_${s}.webp`))));
        for (const t of [c, n, r]) {
          t.wrapS = t.wrapT = THREE.RepeatWrapping;
          t.anisotropy = 8;
        }
        c.colorSpace = THREE.SRGBColorSpace;
        real.set(kind, { c, n, r });
      }),
    ).catch((e) => console.warn('[town] real surfaces did not load; the drawn ones stay', e));
    for (const [m, kind] of dressed) dress(m, kind);
  })());
}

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
  private objs: THREE.Object3D[] = [];
  private m4 = new THREE.Matrix4();
  /** A whole object that goes into the group as it is (a water surface, which moves in its shader). */
  obj(o: THREE.Object3D): void {
    this.objs.push(o);
  }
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
    if (this.objs.length) out.add(...this.objs);
    this.objs = [];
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
  night: { top: '#050A24', mid: '#12235E', low: '#2C4C92', fog: '#16275A', fogNear: 30, fogFar: 150, sun: '#97B0FF', sunPower: 1.55, sunAt: [6, 10, 5], hemiSky: '#6C88F2', hemiGround: '#182050', hemi: 1.0, fill: 0.62, fillColor: '#9FB4FF', cloud: '#2A3A70', glow: 1, env: 0.12 },
  snow: { top: '#8E9BAD', mid: '#B9C4D2', low: '#E2E8F0', fog: '#DCE4EE', fogNear: 14, fogFar: 70, sun: '#EAF1FA', sunPower: 0.95, sunAt: [-4, 12, 6], hemiSky: '#DDE6F2', hemiGround: '#B9C2CE', hemi: 1.2, fill: 0.22, fillColor: '#EEF4FC', cloud: '#A7B2C0', glow: 0.5, env: 0.34 },
  rain: { top: '#55606F', mid: '#8591A0', low: '#B5BEC8', fog: '#A9B3BE', fogNear: 16, fogFar: 85, sun: '#DCE6F2', sunPower: 0.85, sunAt: [-4, 12, 6], hemiSky: '#C3CDD8', hemiGround: '#5C6258', hemi: 1.05, fill: 0.18, fillColor: '#E6EEF8', cloud: '#77828F', glow: 0.55, env: 0.3 },
};

// ── People ──────────────────────────────────────────────────────────────────
/** One rope someone hangs on, from where it is tied down to the hand. */
function hangRope(st: Stage, i: number, top: THREE.Vector3, hand: THREE.Vector3): void {
  let m = st.hangRopes[i];
  if (!m) {
    m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), new THREE.MeshStandardMaterial({ color: "#C9B48A", roughness: 0.95 }));
    m.castShadow = true;
    st.scene.add(m);
    st.hangRopes[i] = m;
  }
  const d = new THREE.Vector3().subVectors(hand, top);
  const len = d.length();
  m.visible = len > 0.05;
  m.position.copy(top).addScaledVector(d, 0.5);
  m.scale.set(1, Math.max(0.01, len), 1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
}

/** A dog's leash: a thin red line from its collar to the hand that holds it, sagging a little. */
function leashLine(st: Stage, i: number, a: THREE.Vector3, b: THREE.Vector3): void {
  let m = st.leashes[i];
  if (!m) {
    m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), 1, 0.016, 6), new THREE.MeshStandardMaterial({ color: '#C8453A', roughness: 0.6 }));
    m.castShadow = true;
    st.scene.add(m);
    st.leashes[i] = m;
  }
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= Math.min(0.25, a.distanceTo(b) * 0.12);
  m.geometry.dispose();
  m.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, 0.016, 6);
  m.visible = true;
}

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
  // Lifted off the ground by a balloon: one arm up on the string, legs dangling and kicking a little.
  float: (u) => ({ p: { ra: 168 + 4 * s(u * 1.6), ro: 4, la: 30 + 8 * s(u * 1.3), lo: 20, ll: 14 + 10 * s(u * 2.1), rl: -6 - 10 * s(u * 2.1 + 1), lean: 4 * s(u * 0.9), hp: -14, tilt: 4 * s(u * 0.7) }, eyes: 'wide', mouth: 'o' }),
  // Two people (2026-12-12, the user: "full send"): what one does to the other, and how the other one reacts.
  give: (u) => {
    const k = Math.min(1, u / 0.6);
    return { p: { ra: 30 + 58 * k, ro: 4, la: -4, lo: 5, lean: 4 + 6 * k, hp: 6 * k }, eyes: 'open', mouth: 'smile' };
  },
  take: (u) => {
    const k = Math.min(1, Math.max(0, (u - 0.25) / 0.5));
    return { p: { ra: 20 + 60 * k, ro: 2, la: -3, lo: 5, lean: 3 * k, hp: 4 }, eyes: 'wide', mouth: 'o' };
  },
  hug: (u) => ({ p: { la: 84, ra: 84, lo: -32 - 4 * s(u * 1.5), ro: -32 - 4 * s(u * 1.5 + 1), lean: 10, hp: 4, hr: 8, tilt: 3 * s(u * 1.2) }, eyes: 'happy', mouth: 'smile' }),
  shake: (u) => ({ p: { ra: 58 + 9 * s(u * 13), ro: -10, la: -4, lo: 5, lean: 4 }, eyes: 'open', mouth: 'smile' }),
  whisper: () => ({ p: { ra: 132, ro: -40, la: -2, lo: 6, lean: 14, hp: 8, tilt: -6 }, eyes: 'side', mouth: 'tiny' }),
  listen: (u) => ({ p: { hr: 12, hy: 14 + 2 * s(u * 0.8), hp: 4, lean: 2, la: -3, ra: -3, lo: 4, ro: 4 }, eyes: 'wide', mouth: 'o' }),
  push: (u) => {
    const k = Math.min(1, u / 0.22);
    return { p: { la: 30 + 60 * k, ra: 30 + 60 * k, lo: -6, ro: -6, lean: 4 + 16 * k, ll: 22 * k, rl: -16 * k }, eyes: 'angry', mouth: 'flat' };
  },
  shoved: (u) => {
    const k = Math.min(1, Math.max(0, (u - 0.18) / 0.4));
    return { p: { lean: -26 * k, la: 40 + 40 * k, ra: 40 + 40 * k, lo: 30 * k, ro: 30 * k, ll: -18 * k, rl: 22 * k, hp: -10 * k }, eyes: 'scared', mouth: 'o' };
  },
  drag: (u) => ({ p: { ll: 28 * s(u * 7), rl: -28 * s(u * 7), la: 25 * s(u * 7 + 3), lo: 6, ra: -48, ro: 6, lean: 22, hp: -6, y: 0.02 * Math.abs(s(u * 7)) }, eyes: 'angry', mouth: 'flat' }),
  dragged: (u) => ({ p: { lean: -24, ra: 78, ro: -4, la: 35, lo: 30, ll: 34 + 4 * s(u * 9), rl: 12, hp: -4, y: -0.04 }, eyes: 'scared', mouth: 'wavy' }),
  // Alone.
  clap: (u) => {
    const c = 0.5 + 0.5 * s(u * 15);
    return { p: { la: 62, ra: 62, lo: -14 - 20 * c, ro: -14 - 20 * c, lean: 2, hp: -3 }, eyes: 'happy', mouth: 'grin' };
  },
  cross: () => ({ p: { la: 76, ra: 80, lo: -58, ro: -54, lean: -4, hp: -3 }, eyes: 'half', mouth: 'flat' }),
  hips: (u) => ({ p: { la: -12, ra: -12, lo: 22, ro: 22, lean: -5, hp: -4, tilt: 2 * s(u * 0.8) }, eyes: 'open', mouth: 'smirk' }),
  sneak: (u) => ({ p: { ll: 16 * s(u * 5), rl: -16 * s(u * 5), la: 48 + 8 * s(u * 5), ra: 48 - 8 * s(u * 5), lo: 14, ro: 14, lean: 16, hp: -8, y: 0.04 + 0.03 * Math.abs(s(u * 5)) }, eyes: 'side', mouth: 'tiny' }),
  eat: (u) => {
    const c = 0.5 + 0.5 * s(u * 4.5);
    return { p: { ra: 96 + 30 * c, ro: -26, la: 30, lo: -8, lean: 4, hp: 4 }, eyes: 'happy', mouth: c > 0.6 ? 'open' : 'smile' };
  },
  lookup: (u) => ({ p: { hp: -38 + 2 * s(u * 0.9), lean: -7, la: 8, ra: 8, lo: 6, ro: 6 }, eyes: 'wide', mouth: 'o' }),
  // Hanging off an edge by the hands (or a rope): both arms straight up, legs dangling and kicking.
  hang: (u) => ({ p: { la: 172 + 4 * s(u * 1.7), ra: 172 - 4 * s(u * 1.7), lo: 4, ro: 4, ll: 10 + 14 * s(u * 2.6), rl: -4 - 14 * s(u * 2.6 + 1.3), lean: 3 * s(u * 0.8), hp: -10, tilt: 3 * s(u * 0.6) }, eyes: 'scared', mouth: 'o' }),
  ring: (u) => ({ p: { ra: 152 + 16 * s(u * 13), ro: 10 + 6 * s(u * 13 + 1), la: -6, lo: 5, lean: -3, hp: -6 }, eyes: 'open', mouth: 'open' }),
  // Overarm: the arm goes up and back, then whips forward; it lets go at THROW_RELEASE and follows through.
  throw: (u) => {
    const wind = Math.min(1, u / (THROW_RELEASE * 0.75));
    const fling = Math.min(1, Math.max(0, (u - THROW_RELEASE * 0.75) / (THROW_RELEASE * 0.5)));
    const rest = Math.min(1, Math.max(0, (u - THROW_RELEASE - 0.7) / 0.5));
    return { p: { ra: (30 + 170 * wind - 165 * fling) * (1 - rest) + 10 * rest, ro: 6, la: 20 + 30 * fling - 40 * rest, lo: 10, lean: -10 * wind + 24 * fling * (1 - rest), twist: -22 * wind + 30 * fling * (1 - rest), ll: 22 * fling * (1 - rest), rl: -14 * fling * (1 - rest), hp: -4 }, eyes: 'angry', mouth: fling > 0 && rest < 1 ? 'open' : 'flat' };
  },
  // Knocking on a door: the fist raps at the same moments the door shakes, then they wait.
  knock: (u) => {
    let rap = 0;
    for (const k of DOOR_KNOCKS) rap = Math.max(rap, Math.exp(-(((u - k + 0.03) / 0.05) ** 2)));
    const done = Math.min(1, Math.max(0, (u - 1.05) / 0.4));
    return { p: { ra: (108 - 18 * rap) * (1 - done) + 8 * done, ro: -14 * (1 - done) + 5 * done, lean: 4 + 5 * rap * (1 - done), hp: -4, la: -4, lo: 5 }, eyes: 'open', mouth: 'flat' };
  },
  // A phone held to the ear, the head leaning into it, the other hand moving a little as they talk.
  call: (u) => ({ p: { ra: 156, ro: -7, hr: 9 + 2 * s(u * 0.8), hp: 3, la: -2 + 12 * Math.max(0, s(u * 0.9)), lo: 10, lean: 2 }, eyes: 'open', mouth: 'flat', phone: true }),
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
  /** The avatar's own blocks (hidden when the people are drawn flat). */
  skin: THREE.Object3D[];
  /** The flat person's card, when drawn flat. */
  card: FlatCard | null;
  face: FlatFace;
}

interface Stage {
  renderer: THREE.WebGLRenderer;
  /** The film finish: soft shade where blocks meet (AO, not on fast), background blur on close shots, glow, grade. */
  composer: EffectComposer;
  ao: GTAOPass | null;
  bokeh: BokehPass;
  bloom: UnrealBloomPass;
  grade: ShaderPass;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  fast: boolean;
  kit: Kit;
  sky: THREE.ShaderMaterial;
  /** The shared sky (src/render/kit/sky.ts): clouds, sun, stars, Milky Way and moon in one dome. */
  skyKit: Sky;
  /** What floats in the air (kit/air.ts), made the first time a shot needs each kind. */
  air: Map<AirKind, Air>;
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
  planes: THREE.InstancedMesh;
  events: TownEvents;
  /** Winter: the ground and roof surfaces, their own colours, and whether they are white right now. */
  mats: Map<string, THREE.MeshStandardMaterial>;
  ground: THREE.Mesh;
  snowBase: Map<THREE.MeshStandardMaterial, THREE.Color>;
  outdoor: THREE.Group;
  /** The worlds beyond the town, built when a story first goes there. */
  /** Built worlds by place (a made world: "place|its description"). */
  worlds: Map<string, World>;
  wkit: WorldKit;
  /** How many surfaces were tinted white the last time (-1 = none are). */
  snowKey: number;
  rooms: Partial<Record<TownPlace, THREE.Group>>;
  glassLit: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
  bulbs: THREE.MeshBasicMaterial;
  pane: THREE.MeshBasicMaterial;
  bodies: Map<string, Body>;
  /** Ropes people hang on, reused frame to frame. */
  hangRopes: THREE.Mesh[];
  leashes: THREE.Mesh[];
  flyers: Map<string, THREE.Object3D>;
  messes: Map<string, THREE.Group>;
  crowd: Body[];
  things: Partial<Record<Exclude<TownThing, 'none'>, Thing>>;
  /** The animals, painted on cards (one list per kind, as many as the biggest herd so far). */
  animals: Map<TownAnimal, AnimalCard[]>;
  objects: Map<TownObject, TownObj>;
  blobGeo: THREE.CircleGeometry;
  blobMat: THREE.MeshBasicMaterial;
  /** This frame draws the people flat (the 2.5D style). */
  flat: boolean;
}

let stage: Stage | null = null;

function build(fast: boolean): Stage {
  const renderer = makeRenderer(RW, RH, !fast);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = fast ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  const scene = new THREE.Scene();
  // Far enough for the balloon world, where each town sees the other one 300 up (the haze ends the rest sooner).
  const camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 1200);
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
    if (!m) {
      mats.set(k, (m = new THREE.MeshStandardMaterial({ color, roughness: rough, map: detail(kind) })));
      dressed.set(m, kind);
      dress(m, kind);
    }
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
  // The shared sky (kit/sky.ts, 2026-12-12): soft lit clouds, the sun and its glow, stars, the Milky Way and a moon.
  // The old blocky clouds, point stars and moon ball below stay built but hidden.
  const skyKit = makeSky(420);
  const sky = skyKit.material;
  const dome = skyKit.mesh;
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
  // Paper planes: a folded dart, two wings and a keel, white paper.
  const planeGeo = new THREE.BufferGeometry();
  planeGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.32, -0.16, 0.02, -0.2, 0, 0, -0.2, 0, 0, 0.32, 0, 0, -0.2, 0.16, 0.02, -0.2, 0, 0, 0.32, 0, 0, -0.2, 0, -0.07, -0.2], 3));
  planeGeo.computeVertexNormals();
  const planes = new THREE.InstancedMesh(planeGeo, new THREE.MeshStandardMaterial({ color: '#FBF8F0', roughness: 0.85, side: THREE.DoubleSide }), 160);
  planes.frustumCulled = false;
  planes.castShadow = true;
  planes.visible = false;
  scene.add(planes);
  const events = townEvents(scene);

  // ── Ground ──
  // The lawn repeats its grass every 5 units: its coordinates are scaled, so it shares the surface (and the real one).
  const lawn = new THREE.PlaneGeometry(1300, 1300);
  const luv = lawn.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < luv.count; i++) luv.setXY(i, luv.getX(i) * 260, luv.getY(i) * 260);
  const lawnMat = new THREE.MeshStandardMaterial({ color: '#5DA648', roughness: 0.95, map: detail('grass') });
  dressed.set(lawnMat, 'grass');
  dress(lawnMat, 'grass');
  const ground = new THREE.Mesh(lawn, lawnMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(210, 0, 100);
  ground.receiveShadow = true;
  scene.add(ground);

  // ── Pieces every place uses ──
  // Trees from the shared kit (kit/foliage.ts, 2026-12-12): lumpy lit crowns that rock in the wind.
  const tree = (b: Batch, x: number, z: number, k: number, seed = 0): void => {
    const h = hash(x * 3.1 + z + seed);
    const kind: TreeKind = h < 0.62 ? 'oak' : h < 0.86 ? 'birch' : 'pine';
    const t = makeTree(kind, { scale: 2 * k, seed: x * 1.7 + z * 0.3 + seed });
    t.position.set(x, 0, z);
    t.rotation.y = h * 6.28;
    b.obj(t);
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
  const backdrop = (b: Batch, x: number, trees = true, z0 = -36): void => {
    // Ranges of hills (kit/land.ts, 2026-12-12): fields and hedges in front, woods behind, a blue range at the back.
    b.obj(makeHills({ scale: 3.2, x, z: z0, seed: Math.round(x / 50) + 1 }).group);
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
    // Grass that sways (kit/foliage.ts): in front of the path and behind it, round the pond and the play set.
    b.obj(makeGrass({ scale: 3.2, x: PX, z: 6, w: 64, d: 9.4, y: 0, seed: 3, mown: [[PX, 2, 10]] }));
    b.obj(makeGrass({ scale: 3.2, x: PX, z: -14, w: 64, d: 25, y: 0, seed: 4, holes: [[PX - 9.5, -11, 5.9], [PX + 9, -7, 3.2], [PX + 15, -8, 2.6], [PX + 3.6, -2.4, 1.6], [PX - 6.4, -4.6, 1.6]] }));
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
    for (let i = 0; i < 26; i++) b.add(new THREE.ConeGeometry(0.1, 0.5, 4), LEAVES[i % 3], HX - 9 + hash(i * 2) * 18, 0.25, -4.6 + hash(i * 7) * 6);
    b.box(1.1, 0.6, 0.9, mat('#8C8A84', 0.95), HX - 5.6, 0.3, -2.8, 0, 0.5);
    b.box(0.6, 0.4, 0.6, mat('#9A978F', 0.95), HX - 4.8, 0.2, -2.3, 0, 1.1);
    backdrop(b, HX, false, -74);
    b.obj(makeGrass({ scale: 3.2, x: HX, z: 3, w: 46, d: 16, y: 0, seed: 5, height: 0.12, holes: [[HX + 4.8, -3.6, 1], [HX - 5.4, -2.6, 1.3]], mown: [[HX, 1, 12]] }));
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
    backdrop(b, WX, false, -50);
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

  // The laboratory: benches of glassware, shelves of jars, a blackboard, a microscope.
  room('lab', '#E4ECE8', tmat('tile', '#DCE3DF'), PER.tile, 2.6, '#5F7F8F', (b, x, z) => {
    const BENCH = mat('#E9EEF0', 0.6);
    const TOP = mat('#22252B', 0.4);
    const GLASS = [mat('#4FC3F7', 0.15), mat('#81C784', 0.15), mat('#F06292', 0.15), mat('#FFB74D', 0.15), mat('#BA68C8', 0.15)];
    b.box(7.2, 1.15, 1.1, BENCH, x - 2.2, 0.575, z - 3.9);
    b.box(7.4, 0.1, 1.2, TOP, x - 2.2, 1.2, z - 3.9);
    for (let i = 0; i < 9; i++) {
      const gx = x - 5.4 + i * 0.78;
      const m = GLASS[i % GLASS.length];
      if (i % 3 === 0) {
        b.add(new THREE.ConeGeometry(0.26, 0.5, 12), m, gx, 1.5, z - 3.9);
        b.cyl(0.07, 0.07, 0.3, 8, mat('#DDE7EE', 0.2), gx, 1.9, z - 3.9);
      } else if (i % 3 === 1) {
        b.add(new THREE.SphereGeometry(0.24, 12, 10), m, gx, 1.5, z - 3.8);
        b.cyl(0.06, 0.06, 0.34, 8, mat('#DDE7EE', 0.2), gx, 1.86, z - 3.8);
      } else b.cyl(0.12, 0.12, 0.55, 10, m, gx, 1.52, z - 4.0);
    }
    // The microscope.
    b.box(0.5, 0.1, 0.5, METAL, x + 0.6, 1.3, z - 3.8);
    b.box(0.12, 0.7, 0.12, METAL, x + 0.75, 1.65, z - 3.9);
    b.cyl(0.08, 0.1, 0.6, 10, METAL, x + 0.6, 1.85, z - 3.8, 0.4);
    // The blackboard and its formulas.
    b.box(3.6, 2.0, 0.08, mat('#24443A', 0.9), x - 2.6, 3.3, z - 4.45);
    b.box(3.8, 0.12, 0.2, DARKWOOD, x - 2.6, 2.25, z - 4.4);
    for (let i = 0; i < 5; i++) b.box(0.6 + hash(i * 3) * 1.6, 0.06, 0.02, mat('#F4F1EA', 0.9), x - 3.8 + hash(i) * 0.6 + (0.3 + hash(i * 3) * 0.8), 3.95 - i * 0.32, z - 4.4);
    // Shelves of jars on the right wall.
    for (let k = 0; k < 3; k++) b.box(0.6, 0.08, 3.6, WOOD, x + 5.7, 1.4 + k * 0.9, z - 1.2);
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < 6; i++) b.cyl(0.15, 0.15, 0.38, 8, GLASS[(k + i) % GLASS.length], x + 5.7, 1.64 + k * 0.9, z - 2.7 + i * 0.6);
    // Two stools and a light over the bench.
    for (const dx of [-3.6, -0.8]) {
      b.cyl(0.32, 0.32, 0.08, 12, TOP, x + dx, 0.85, z - 2.9);
      b.cyl(0.05, 0.05, 0.85, 6, METAL, x + dx, 0.42, z - 2.9);
    }
    b.box(3.2, 0.12, 0.5, METAL, x - 2.2, 4.6, z - 3.2);
    b.box(3, 0.04, 0.4, WARM, x - 2.2, 4.53, z - 3.2);
  });

  // A movie theater seen from the screen (2026-12-13, for Reddit stories; turned round the same day so the faces show):
  // rows of red seats facing the camera, stepping up to the back wall, the projector's beam over them, the film's
  // cold light on the faces.
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(3.4, 10, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: '#FFF1C9', transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.rotation.x = -Math.PI / 2 - 0.1;
  beam.position.set(TOWN_SPOT.cinema.x, 4.0, TOWN_SPOT.cinema.z + 0.4);
  const filmLight = new THREE.PointLight('#A9C8FF', 9, 16, 1.4);
  filmLight.position.set(TOWN_SPOT.cinema.x, 2.6, TOWN_SPOT.cinema.z + 5.5);
  room(
    'cinema',
    '#3A2433',
    mat('#4A1824', 0.98),
    PER.planks,
    0,
    '',
    (b, x, z) => {
      const SEAT = mat('#B3261E', 0.8);
      const DARK = mat('#5C1714', 0.85);
      const STEP = mat('#3E1520', 0.95);
      for (const [zr, rise] of [[1.0, 0], [-0.9, 0.35], [-2.75, 0.7]] as const) {
        if (rise) b.box(11.8, rise, 1.85, STEP, x, rise / 2, z + zr - 0.1);
        for (const sx of [-4.37, -3.12, -1.87, -0.62, 0.62, 1.87, 3.12, 4.37]) {
          const cx = x + sx;
          b.box(1.0, 0.14, 0.72, SEAT, cx, rise + 0.43, z + zr);
          b.box(1.0, 1.0, 0.16, SEAT, cx, rise + 0.95, z + zr - 0.42);
          b.box(0.86, 0.36, 0.5, DARK, cx, rise + 0.18, z + zr - 0.05);
          b.box(0.12, 0.3, 0.72, DARK, cx + 0.57, rise + 0.62, z + zr);
        }
      }
      // The projector's window up on the back wall, little lights on the side walls, the exit sign.
      b.box(1.1, 0.62, 0.05, new THREE.MeshBasicMaterial({ color: '#FFF3C4' }), x, 4.5, z - 4.47);
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.08, 0.34, 0.22, WARM, x + sx * 5.98, 3.3, z - 3 + i * 3);
      b.box(1, 0.36, 0.08, new THREE.MeshBasicMaterial({ color: '#3FB950' }), x - 5.2, 4.9, z - 4.45);
    },
    beam,
    filmLight,
  );

  // A supermarket (2026-12-13): aisles running away from the camera, shelves full of goods, freezers glowing at the
  // back, a checkout lane by the camera, carts.
  room('store', '#E9E6DE', tmat('tile', '#E4E1D8'), PER.tile, 0, '', (b, x, z) => {
    const SHELF = mat('#D4D8DE', 0.55, 0.2);
    const GOODS = ['#E5484D', '#F5C518', '#3FB950', '#4C8FD1', '#F08A24', '#8E5BD0', '#F4F1EA', '#2BB3A3'].map((c) => mat(c, 0.7));
    for (const sx of [-1, 1]) {
      for (const ax of [2.1, 4.75]) {
        const cx = x + sx * ax;
        b.box(0.5, 2.4, 4.0, SHELF, cx, 1.2, z - 2.6);
        for (let lv = 0; lv < 4; lv++) {
          const y = 0.18 + lv * 0.55;
          b.box(0.98, 0.05, 4.0, SHELF, cx, y, z - 2.6);
          for (let n = 0; n < 11; n++) {
            const h = 0.2 + hash(n * 3.3 + lv * 1.7 + ax) * 0.22;
            for (const face of [-1, 1]) b.box(0.2, h, 0.3, GOODS[Math.floor(hash(sx * 31 + ax * 7 + lv * 13 + n + face) * 8)], cx + face * 0.37, y + 0.025 + h / 2, z - 4.45 + n * 0.36);
          }
        }
        b.box(1.4, 0.42, 0.06, mat('#1F5FBF', 0.6), cx - sx * 1.3, 4.25, z - 1.6);
        b.box(0.9, 0.1, 0.07, WHITE, cx - sx * 1.3, 4.27, z - 1.6);
      }
    }
    // Freezers along the back wall, their glass doors lit.
    b.box(3.4, 2.5, 0.5, mat('#C9D2DC', 0.5, 0.2), x, 1.25, z - 4.35);
    for (let i = 0; i < 3; i++) b.box(1.0, 2.0, 0.04, new THREE.MeshBasicMaterial({ color: '#DDF2FF' }), x - 1.1 + i * 1.1, 1.3, z - 4.08);
    // Long lights on the ceiling.
    for (const sx of [-3.4, 0, 3.4]) b.box(0.3, 0.06, 9, new THREE.MeshBasicMaterial({ color: '#FFFFFF' }), x + sx, 5.58, z + 0.5);
    // A checkout lane by the camera on the left, a line of carts on the right.
    counterParts((w, h, d, m, px, py, pz) => b.box(w, h, d, m, x - 5.0 + px, py, z + 1.2 + pz), mat);
    for (let i = 0; i < 3; i++) cartParts((w, h, d, m, px, py, pz) => b.box(w, h, d, m, x + 4.9 + px, py, z + 0.4 + i * 0.5 + pz), mat);
  });

  // A restaurant (2026-12-13): the table in the middle that people sit at (chairs each side, a booth bench behind),
  // booths and their lamps along the walls, a counter at the back, a menu board over it.
  room('diner', '#EAD9BF', tmat('tile', '#E9E2D2'), PER.tile, 3.6, '#C23B30', (b, x, z) => {
    const BOOTH = mat('#B3261E', 0.55);
    const TOP = mat('#EDE8DC', 0.45);
    const CHROME = mat('#B8BEC6', 0.3, 0.6);
    const table = (tx: number, tz: number): void => {
      b.box(1.3, 0.08, 1.0, TOP, tx, 1.0, tz);
      b.box(1.34, 0.05, 1.04, CHROME, tx, 0.95, tz);
      b.cyl(0.06, 0.06, 0.95, 8, CHROME, tx, 0.48, tz);
      b.cyl(0.32, 0.32, 0.04, 16, CHROME, tx, 0.02, tz);
    };
    // The middle table, two plates and two glasses, two chairs and the bench behind.
    table(x, z - 0.35);
    for (const sx of [-1, 1]) {
      b.cyl(0.2, 0.2, 0.025, 18, WHITE, x + sx * 0.36, 1.055, z - 0.3);
      b.box(0.18, 0.06, 0.12, mat(sx < 0 ? '#E9A23B' : '#7FB04A', 0.8), x + sx * 0.36, 1.09, z - 0.3);
      b.cyl(0.055, 0.045, 0.2, 10, mat('#DCE8F2', 0.15), x + sx * 0.4, 1.14, z - 0.66);
      b.box(0.62, 0.1, 0.6, BOOTH, x + sx * 1.05, 0.45, z - 0.3);
      b.cyl(0.04, 0.04, 0.4, 6, CHROME, x + sx * 1.05, 0.2, z - 0.3);
      b.box(0.1, 0.75, 0.6, BOOTH, x + sx * 1.38, 0.85, z - 0.3);
    }
    b.box(2.0, 0.46, 0.62, BOOTH, x, 0.24, z - 1.5);
    b.box(2.0, 1.15, 0.22, BOOTH, x, 0.88, z - 1.9);
    // Booths and their tables along both walls, a lamp over each.
    for (const sx of [-1, 1]) {
      for (const bz of [-3.2, 0.6]) {
        table(x + sx * 4.6, z + bz);
        for (const dz of [-0.85, 0.85]) {
          b.box(1.5, 0.46, 0.55, BOOTH, x + sx * 4.6, 0.24, z + bz + dz);
          b.box(1.5, 1.1, 0.2, BOOTH, x + sx * 4.6, 0.85, z + bz + dz * 1.28);
        }
      }
    }
    for (const [lx, lz] of [[0, -0.35], [-4.6, -3.2], [4.6, -3.2], [-4.6, 0.6], [4.6, 0.6]]) {
      b.box(0.02, 2.2, 0.02, METAL, x + lx, 4.6, z + lz);
      b.cyl(0.12, 0.42, 0.34, 14, mat('#C2873A', 0.5, 0.3), x + lx, 3.4, z + lz);
      b.box(0.2, 0.08, 0.2, WARM, x + lx, 3.24, z + lz);
    }
    // The counter at the back with its stools, the menu board over it.
    b.box(5.2, 1.1, 0.7, mat('#7A3B2E', 0.7), x, 0.55, z - 3.9);
    b.box(5.4, 0.08, 0.85, TOP, x, 1.12, z - 3.85);
    b.box(3.6, 1.1, 0.06, mat('#22252B', 0.8), x, 3.6, z - 4.48);
    for (let i = 0; i < 5; i++) b.box(2.4 - (i % 2) * 0.7, 0.07, 0.02, mat('#F4F1EA', 0.8), x - 0.3, 3.95 - i * 0.18, z - 4.44);
  });

  // A living room (2026-12-13): the couch facing the camera (the seats people sit in), an armchair, the TV on its
  // stand, a rug, lamps, family photos over the couch.
  room('living', '#D9CDB8', tmat('planks', '#9C7650'), PER.planks, -3.6, '#6E8FB8', (b, x, z) => {
    const SOFA = mat('#5B6E8C', 0.9);
    const SOFA2 = mat('#4C5D78', 0.9);
    b.box(4.6, 0.42, 1.0, SOFA2, x, 0.21, z - 1.75);
    for (const cx of [-1.5, 0, 1.5]) b.box(1.46, 0.2, 0.92, SOFA, x + cx, 0.52, z - 1.68);
    b.box(4.6, 0.85, 0.32, SOFA2, x, 0.85, z - 2.28);
    for (const cx of [-1.5, 0, 1.5]) b.box(1.4, 0.55, 0.2, SOFA, x + cx, 1.0, z - 2.08);
    for (const sx of [-1, 1]) b.box(0.32, 0.72, 1.0, SOFA2, x + sx * 2.45, 0.36, z - 1.75);
    // The armchair, turned in.
    b.box(1.1, 0.42, 1.0, SOFA2, x + 2.95, 0.21, z - 0.3, 0, -0.96);
    b.box(1.0, 0.2, 0.9, SOFA, x + 2.95, 0.5, z - 0.3, 0, -0.96);
    b.box(1.1, 0.8, 0.26, SOFA2, x + 3.33, 0.85, z - 0.55, 0, -0.96);
    // The rug, a low table to the side, the TV on its stand on the left.
    b.box(5, 0.02, 3, mat('#B9854F', 0.95), x, 0.012, z - 0.5);
    b.box(4.4, 0.022, 2.4, mat('#D9B07A', 0.95), x, 0.014, z - 0.5);
    b.box(1.6, 0.6, 0.6, DARKWOOD, x - 4.6, 0.3, z - 0.9, 0, 0.9);
    b.box(1.9, 1.1, 0.08, mat('#15171C', 0.3), x - 4.55, 1.2, z - 0.95, 0, 0.9);
    b.box(1.75, 0.96, 0.02, new THREE.MeshBasicMaterial({ color: '#3B5C8F' }), x - 4.5, 1.2, z - 0.9, 0, 0.9);
    for (const sx of [-1, 1]) {
      b.box(0.6, 0.6, 0.6, WOOD, x + sx * 3.1, 0.3, z - 2.0);
      b.cyl(0.04, 0.04, 0.6, 6, METAL, x + sx * 3.1, 0.9, z - 2.0);
      b.cyl(0.18, 0.3, 0.36, 12, mat('#F1E4C8', 0.9), x + sx * 3.1, 1.36, z - 2.0);
    }
    // Family photos over the couch, a plant in the corner.
    for (const [px, py, w, h] of [[-1.3, 3.1, 0.8, 1.0], [0, 3.3, 1.1, 0.8], [1.3, 3.0, 0.7, 0.9]]) {
      b.box(w, h, 0.06, DARKWOOD, x + px, py, z - 4.45);
      b.box(w - 0.14, h - 0.14, 0.02, mat(['#9DB9D6', '#E3C48F', '#B7D3A8'][Math.round(px + 1.3) % 3], 0.8), x + px, py, z - 4.41);
    }
    b.cyl(0.3, 0.24, 0.6, 12, mat('#C26B3A', 0.8), x + 5.2, 0.3, z - 3.8);
    for (let i = 0; i < 7; i++) b.box(0.12, 0.9, 0.3, mat('#3F8A44', 0.8), x + 5.2 + Math.cos(i) * 0.15, 1.05, z - 3.8 + Math.sin(i) * 0.15, Math.sin(i) * 0.5, i, Math.cos(i) * 0.4);
  });

  // Inside a car (2026-12-13), seen through the windshield: the driver and a passenger in front, a back seat, the road
  // running away behind them through the back window (it moves: renderTown), fields each side, the hood at the bottom.
  {
    const { x, z } = TOWN_SPOT.drive;
    const b = new Batch();
    const BODY = mat('#4A78B8', 0.35, 0.3);
    const SEATM = mat('#3A3D45', 0.9);
    const DASH = mat('#26282D', 0.7);
    const GLASS = new THREE.MeshStandardMaterial({ color: '#2A3A4C', roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.28 });
    b.box(2.7, 0.2, 4.8, DASH, x, 0.32, z - 0.1);
    for (const sx of [-1, 1]) {
      b.box(0.12, 1.0, 4.0, BODY, x + sx * 1.36, 0.82, z - 0.3);
      b.box(0.14, 1.4, 0.14, BODY, x + sx * 1.3, 1.82, z + 1.42, -0.36);
      b.box(0.14, 1.2, 0.14, BODY, x + sx * 1.33, 1.85, z - 0.75);
      b.box(0.16, 1.3, 0.16, BODY, x + sx * 1.3, 1.85, z - 2.25, 0.3);
      b.box(0.04, 0.95, 3.6, GLASS, x + sx * 1.34, 1.78, z - 0.4);
      // The front seats: cushion, back, headrest.
      b.box(0.9, 0.16, 0.8, SEATM, x + sx * 0.72, 0.54, z - 0.02);
      b.box(0.9, 1.0, 0.18, SEATM, x + sx * 0.72, 1.12, z - 0.5, 0.12);
      b.box(0.5, 0.3, 0.14, SEATM, x + sx * 0.72, 1.78, z - 0.62);
    }
    b.box(2.8, 0.12, 3.5, BODY, x, 2.52, z - 0.55);
    b.box(2.7, 0.32, 0.14, BODY, x, 1.22, z - 2.45);
    // The back seat.
    b.box(2.4, 0.18, 0.8, SEATM, x, 0.61, z - 1.5);
    b.box(2.4, 0.95, 0.2, SEATM, x, 1.12, z - 1.98);
    // The dashboard, the console, the wheel in front of the driver, the mirror.
    b.box(2.62, 0.34, 0.6, DASH, x, 1.06, z + 1.05);
    b.box(2.62, 0.62, 0.4, DASH, x, 0.6, z + 1.2);
    b.box(0.36, 0.5, 1.0, DASH, x, 0.62, z + 0.45);
    b.add(new THREE.TorusGeometry(0.26, 0.035, 8, 24), DASH, x + 0.72, 1.36, z + 0.74, -0.55);
    b.cyl(0.04, 0.04, 0.4, 6, DASH, x + 0.72, 1.28, z + 0.92, -0.55);
    b.box(0.42, 0.12, 0.05, DASH, x, 2.3, z + 1.18);
    // The hood, the wheels under it all.
    b.box(2.7, 0.14, 1.4, BODY, x, 1.06, z + 2.0, 0.07);
    for (const sx of [-1, 1]) for (const wz of [1.75, -1.65]) b.add(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 16), mat('#1E1F24', 0.9), x + sx * 1.32, 0.38, z + wz, 0, 0, Math.PI / 2);
    // The road (moving), the fields each side of it, the sky and hills far behind.
    driveRoad = canvasTex(256, 1024, (g) => {
      g.fillStyle = '#5E8C3E';
      g.fillRect(0, 0, 256, 1024);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = i % 2 ? 'rgba(40,80,30,0.35)' : 'rgba(150,190,90,0.3)';
        const px = hash(i * 1.7) * 256;
        if (px > 80 && px < 176) continue;
        g.fillRect(px, hash(i * 2.9) * 1024, 6 + hash(i) * 10, 14 + hash(i * 3.1) * 30);
      }
      g.fillStyle = '#4A4D52';
      g.fillRect(84, 0, 88, 1024);
      g.fillStyle = '#F4F1EA';
      g.fillRect(88, 0, 4, 1024);
      g.fillRect(164, 0, 4, 1024);
      g.fillStyle = '#F2C230';
      for (let y = 0; y < 1024; y += 128) g.fillRect(126, y, 4, 64);
    });
    driveRoad.wrapS = driveRoad.wrapT = THREE.RepeatWrapping;
    driveRoad.repeat.set(1, 10);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(36, 140), new THREE.MeshStandardMaterial({ map: driveRoad, roughness: 0.95 }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.0, z - 50);
    const far = canvasTex(1024, 256, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, 256);
      sky.addColorStop(0, '#5E9BE0');
      sky.addColorStop(0.7, '#CFE6F7');
      g.fillStyle = sky;
      g.fillRect(0, 0, 1024, 256);
      g.fillStyle = '#7FA36A';
      g.beginPath();
      g.moveTo(0, 256);
      for (let i = 0; i <= 32; i++) g.lineTo(i * 32, 200 - Math.sin(i * 0.7) * 22 - (i % 4) * 6);
      g.lineTo(1024, 256);
      g.fill();
    });
    const horizon = new THREE.Mesh(new THREE.PlaneGeometry(260, 64), new THREE.MeshBasicMaterial({ map: far }));
    horizon.position.set(x, 18, z - 118);
    // Daylight through the windshield, on their faces.
    const day = new THREE.PointLight('#FFF3DE', 14, 12, 1.2);
    day.position.set(x, 2.3, z + 3.2);
    const g = new THREE.Group();
    g.add(b.done(true), road, horizon, day);
    g.visible = false;
    rooms.drive = g;
    scene.add(g);
  }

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

  // The finish (2026-12-11, "viral viral" quality): the same chain as the 3D scene style, tuned for blocks.
  const target = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: fast ? 0 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(1);
  composer.setSize(RW, RH);
  composer.addPass(new RenderPass(scene, camera));
  let ao: GTAOPass | null = null;
  if (!fast) {
    ao = new GTAOPass(scene, camera, RW, RH);
    skipCutoutsInAO(ao);
    ao.output = GTAOPass.OUTPUT.Default;
    ao.blendIntensity = 1;
    ao.updateGtaoMaterial({ radius: 0.8, distanceExponent: 1.2, thickness: 1.4, scale: 1.15 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 10 });
    composer.addPass(ao);
  }
  const bokeh = new BokehPass(scene, camera, { focus: 6, aperture: 0.0001, maxblur: 0.006 });
  bokeh.enabled = false;
  composer.addPass(bokeh);
  const bloom = new UnrealBloomPass(new THREE.Vector2(RW / 2, RH / 2), 0.2, 0.35, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE_SHADER);
  composer.addPass(grade);

  return { renderer, composer, ao, bokeh, bloom, grade, scene, camera, fast, kit, sky, skyKit, air: new Map(), dome, fog, sun, hemi, fill: fillLight, lamp, hand, clouds, cloudMat, stars, moon, rain, planes, events, mats, ground, snowBase: new Map(), snowKey: -1, outdoor, worlds: new Map(), wkit, rooms, glassLit, glassDark, bulbs, pane, bodies: new Map(), hangRopes: [], leashes: [], flyers: new Map(), messes: new Map(), crowd: [], things: {}, objects: new Map(), animals: new Map(), blobGeo, blobMat, flat: false };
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
  // Work clothes (2026-12-13): the colours come with the look (townLook); here the name tag, badge, stripe, bow tie.
  if (has('cashier') || has('scrubs') || has('nametag')) av.torso.add(box(0.2, 0.1, 0.02, mat('#FBFAF5', 0.7), 0.2, 0.62, 0.21));
  if (has('police') || has('security')) av.torso.add(box(0.12, 0.14, 0.03, has('police') ? gold : mat('#C9CED6', 0.3, 0.6), 0.2, 0.62, 0.21));
  if (has('paramedic')) av.torso.add(box(0.82, 0.08, 0.42, mat('#E8E36A', 0.5), 0, 0.48, 0));
  if (has('waiter')) {
    av.torso.add(box(0.3, 0.7, 0.02, mat('#F7F7F8', 0.7), 0, 0.42, 0.205));
    for (const sx of [-1, 1]) av.torso.add(box(0.1, 0.08, 0.03, mat('#141416', 0.6), sx * 0.06, 0.74, 0.22));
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
  // A balloon on a string tied to the shoulder (bigballoon: a huge full one, the kind that lifts you). Its colour
  // follows the shirt, so every balloon in a crowd is different.
  if (has('balloon') || has('bigballoon')) {
    const big = has('bigballoon');
    const tones = ['#E5484D', '#F5C518', '#3B82F6', '#22B8A6', '#F472B6', '#A855F7', '#F97316', '#84CC16'];
    const tone = tones[Math.floor(hash(look.look.shirt.length * 7.7 + parseInt(look.look.shirt.slice(1, 7), 16) % 997) * tones.length)];
    const r = big ? 1.15 : 0.5;
    const up = big ? 4.2 : 2.6;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), new THREE.MeshStandardMaterial({ color: tone, roughness: 0.22, metalness: 0.05 }));
    ball.scale.set(1, 1.18, 1);
    ball.position.set(0.5, up + r, 0);
    ball.castShadow = true;
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.09 * (big ? 2 : 1), 0.14 * (big ? 2 : 1), 8), ball.material);
    knot.position.set(0.5, up - 0.02, 0);
    knot.rotation.x = Math.PI;
    const cord = box(0.02, up - 0.6, 0.02, mat('#F4F1EA', 0.8), 0.5, 0.6 + (up - 0.6) / 2, 0);
    ball.userData.keep = knot.userData.keep = cord.userData.keep = true;
    av.torso.add(ball, knot, cord);
  }
  const handGroup = new THREE.Group();
  handGroup.position.set(0, -0.72, 0.1);
  av.rArm.add(handGroup);
  const blob = new THREE.Mesh(st.blobGeo, st.blobMat);
  blob.rotation.x = -Math.PI / 2;
  blob.renderOrder = 1;
  st.scene.add(av.stand, blob);
  // The blocks that make the person (not what they hold, sit at or carry): hidden when they are drawn flat.
  const skin: THREE.Object3D[] = [];
  const keep = new Set<THREE.Object3D>([av.phone, av.seat, av.desk, handGroup, av.sign, av.coin]);
  const walk = (o: THREE.Object3D): void => {
    if (keep.has(o) || o.userData.keep) return;
    // Only what shows by default: a part hidden by its own switch keeps that switch.
    if ((o as THREE.Mesh).isMesh && o.visible) skin.push(o);
    for (const c of o.children) walk(c);
  };
  walk(av.stand);
  return { av, look, scale: look.scale, hand: handGroup, held: new Map(), blob, skin, card: null, face: { eyes: 'open', mouth: 'smile', extra: '' } };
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
  } else if (kind === 'baby') {
    // A baby in a blanket, held in front: a small round bundle with its face turned to the camera.
    const blanket = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), mat('#9CC7EA', 0.9));
    blanket.scale.set(1.3, 0.95, 0.8);
    blanket.position.set(0, -0.04, 0.14);
    const skin = new THREE.MeshStandardMaterial({ color: '#F2C9A4', roughness: 0.7 });
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), skin);
    face.scale.set(1, 1, 0.6);
    face.position.set(-0.07, 0.02, 0.24);
    const eyeL = box(0.022, 0.01, 0.01, mat('#2A1E1A', 0.6), -0.095, 0.04, 0.285);
    const eyeR = box(0.022, 0.01, 0.01, mat('#2A1E1A', 0.6), -0.045, 0.04, 0.285);
    const lips = box(0.03, 0.02, 0.01, mat('#B5484A', 0.6), -0.07, -0.01, 0.285);
    const wail = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), new THREE.MeshBasicMaterial({ color: '#5A1A1E' }));
    wail.position.set(-0.07, -0.012, 0.283);
    wail.scale.set(1, 1, 0.35);
    wail.visible = false;
    const arms = [-1, 1].map((sx) => {
      const arm = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), skin);
      arm.position.set(-0.07 + sx * 0.13, 0.04, 0.2);
      arm.visible = false;
      return arm;
    });
    add(blanket, face, eyeL, eyeR, lips, wail, ...arms);
    const calm = new THREE.Color('#F2C9A4');
    const red = new THREE.Color('#EE9A84');
    g.userData.cry = (on: boolean, t: number): void => {
      const k = on ? 1 : 0;
      g.rotation.z = on ? 0.16 * Math.sin(t * 9) + 0.06 * Math.sin(t * 23) : 0;
      g.position.y = on ? 0.025 * Math.abs(Math.sin(t * 7)) : 0;
      skin.color.copy(calm).lerp(red, 0.8 * k);
      eyeL.rotation.z = on ? -0.45 : 0;
      eyeR.rotation.z = on ? 0.45 : 0;
      lips.visible = !on;
      wail.visible = on;
      wail.scale.set(1, 0.8 + 0.5 * Math.abs(Math.sin(t * 3.1)), 0.35);
      arms.forEach((arm, n) => {
        arm.visible = on;
        arm.position.y = 0.04 + 0.05 * Math.sin(t * 11 + n * 2.1);
      });
    };
  } else if (kind === 'plate') {
    // A dinner plate held out flat, something on it.
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.035, 20), mat('#FBFAF5', 0.4));
    disc.position.set(0, -0.02, 0.2);
    add(disc, box(0.2, 0.07, 0.14, mat('#E9A23B', 0.8), -0.03, 0.03, 0.2, 0.03), box(0.08, 0.06, 0.08, mat('#5FA845', 0.8), 0.08, 0.03, 0.24, 0.02));
  } else if (kind === 'glass') {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.16, 12), mat('#E3EEF6', 0.1, 0.1));
    bowl.position.set(0, 0.16, 0.08);
    const wine = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.05, 0.08, 12), mat('#8E1B2E', 0.3));
    wine.position.set(0, 0.125, 0.08);
    add(bowl, wine, box(0.02, 0.14, 0.02, mat('#E3EEF6', 0.1, 0.1), 0, 0.02, 0.08), box(0.1, 0.015, 0.1, mat('#E3EEF6', 0.1, 0.1), 0, -0.05, 0.08));
  } else if (kind === 'bottle') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.3, 12), mat('#2E5E3A', 0.2, 0.1));
    body.position.set(0, 0.02, 0.08);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 0.16, 10), mat('#2E5E3A', 0.2, 0.1));
    neck.position.set(0, 0.25, 0.08);
    add(body, neck, box(0.12, 0.1, 0.02, mat('#F1E4C8', 0.8), 0, 0.02, 0.155));
  } else if (kind === 'groceries') {
    add(box(0.42, 0.5, 0.3, mat('#C9A46A', 0.95), 0, -0.2, 0.12, 0.02), box(0.08, 0.4, 0.08, mat('#D9A45A', 0.9), 0.1, 0.12, 0.12, 0.03), box(0.16, 0.2, 0.12, mat('#3FB950', 0.8), -0.08, 0.1, 0.1, 0.05), box(0.12, 0.16, 0.1, mat('#E5484D', 0.7), -0.02, 0.06, 0.18, 0.04));
  } else if (kind === 'sandwich') {
    add(box(0.32, 0.07, 0.2, mat('#E6C48A', 0.9), 0, -0.04, 0.12, 0.03), box(0.34, 0.03, 0.22, mat('#6DB04A', 0.8), 0, 0.01, 0.12), box(0.3, 0.03, 0.18, mat('#D7453A', 0.7), 0, 0.04, 0.12), box(0.32, 0.07, 0.2, mat('#E6C48A', 0.9), 0, 0.09, 0.12, 0.03));
  } else if (kind === 'donut') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.05, 10, 20), mat('#D9A15A', 0.8));
    ring.position.set(0, 0.08, 0.12);
    const icing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 20), mat('#F28AB8', 0.6));
    icing.position.set(0, 0.08, 0.145);
    add(ring, icing);
  } else if (kind === 'cash') {
    for (let i = 0; i < 4; i++) {
      const bill = box(0.34, 0.16, 0.006, mat(i % 2 ? '#7FB077' : '#8CC184', 0.85), 0, 0.06, 0.1 + i * 0.008);
      bill.rotation.z = -0.35 + i * 0.22;
      add(bill);
    }
  } else if (kind === 'card') add(box(0.2, 0.13, 0.01, mat('#2F6FD0', 0.4, 0.2), 0, 0.08, 0.1), box(0.05, 0.035, 0.012, mat('#E7C24A', 0.35, 0.3), -0.05, 0.09, 0.106));
  else if (kind === 'receipt') {
    add(box(0.13, 0.5, 0.006, mat('#FBFAF5', 0.9), 0, -0.1, 0.1));
    for (let i = 0; i < 6; i++) add(box(0.08 - (i % 3) * 0.015, 0.012, 0.007, mat('#9AA1AB', 0.9), -0.01, 0.08 - i * 0.06, 0.101));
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
  // On a call: the phone stays at the ear whatever else they do.
  if (a.onPhone && a.move !== 'call') {
    p.ra = 156;
    p.ro = -7;
    p.hr += 8;
    phone = true;
  }
  if (a.held && a.move !== 'carry') {
    p.ra = Math.max(p.ra, HELD_HIGH.includes(a.held) ? 76 : 50);
    p.ro = Math.min(p.ro, 8);
    // A baby is held in both arms against the chest, not by one hand like a bag.
    if (a.held === 'baby' && !a.onPhone) {
      p.ra = Math.max(p.ra, 64);
      p.ro = -34;
      p.la = Math.max(p.la, 58);
      p.lo = -40;
    }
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
  if (a.headTo) p.hy = Math.max(-60, Math.min(60, p.hy + a.headTo));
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
  const onCall = phone && (a.move === 'call' || !!a.onPhone);
  b.face = { eyes, mouth, extra, call: onCall };
  // Flat people: shoulders and hips closer in (a cartoon body), the blocks hidden; the card is painted after the camera is set.
  const flatNow = st.flat;
  av.lArm.position.x = flatNow ? 0.3 : 0.6;
  av.rArm.position.x = flatNow ? -0.3 : -0.6;
  av.lLeg.position.x = flatNow ? 0.12 : 0.2;
  av.rLeg.position.x = flatNow ? -0.12 : -0.2;
  for (const m of b.skin) m.visible = !flatNow;
  const tex = faceTexture(eyes, mouth, extra);
  if (av.face.map !== tex) {
    av.face.map = tex;
    av.face.needsUpdate = true;
  }
  av.seat.visible = seat && !a.seated;
  av.desk.visible = desk;
  av.phone.visible = phone && !a.held && !(onCall && flatNow);
  av.sign.visible = false;

  // The thing in the hand hangs upright whatever the arm does.
  b.hand.rotation.set(p.ra * D, 0, p.ro * D);
  if (a.held && !b.held.has(a.held)) {
    const o = heldThing(st, a.held, hi);
    b.held.set(a.held, o);
    b.hand.add(o);
  }
  for (const [kind, o] of b.held) o.visible = kind === a.held;
  const baby = b.held.get('baby');
  if (baby?.userData.cry) (baby.userData.cry as (on: boolean, t: number) => void)(a.held === 'baby' && !!a.cry, t + seed);

  b.blob.visible = !a.y;
  b.blob.position.set(av.stand.position.x, 0.03, av.stand.position.z);
  b.blob.scale.setScalar(k * (seat ? 1.2 : 1));
}

// ── Things that stand in the place ──────────────────────────────────────────
type Put = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => void;
type MatFn = (color: string, rough?: number, metal?: number) => THREE.MeshStandardMaterial;

/** A shop counter seen end on (2026-12-13): long away from the camera, the one serving on its right, the customer on its
 *  left; a register with its lit screen, a card reader, a few things on the belt. */
function counterParts(put: Put, mat: MatFn): void {
  put(0.78, 1.0, 1.5, mat('#2F6FD0', 0.6), 0, 0.5, 0);
  put(0.9, 0.07, 1.6, mat('#2A2C31', 0.5), 0, 1.035, 0);
  put(0.8, 0.12, 1.52, mat('#E9EBEF', 0.6), 0, 0.86, 0);
  put(0.5, 0.02, 0.7, mat('#18191C', 0.8), -0.05, 1.075, 0.35);
  put(0.34, 0.22, 0.42, mat('#3A3D45', 0.5), 0.14, 1.18, -0.45);
  put(0.05, 0.28, 0.38, new THREE.MeshBasicMaterial({ color: '#8FE3C0' }) as unknown as THREE.MeshStandardMaterial, 0.33, 1.42, -0.45);
  put(0.06, 0.32, 0.06, mat('#3A3D45', 0.5), 0.26, 1.28, -0.45);
  put(0.12, 0.16, 0.1, mat('#22252B', 0.5), -0.25, 1.14, -0.1);
  put(0.16, 0.14, 0.12, mat('#E5484D', 0.7), -0.1, 1.15, 0.3);
  put(0.12, 0.2, 0.1, mat('#F5C518', 0.7), 0.08, 1.17, 0.5);
  put(0.18, 0.1, 0.14, mat('#3FB950', 0.7), -0.12, 1.13, 0.62);
}

/** A shopping cart, its handle towards the camera. */
function cartParts(put: Put, mat: MatFn): void {
  const wire = mat('#B8BEC6', 0.35, 0.6);
  put(0.7, 0.03, 1.0, wire, 0, 0.55, 0);
  for (const sx of [-1, 1]) put(0.03, 0.5, 1.0, wire, sx * 0.35, 0.8, 0);
  for (const sz of [-1, 1]) put(0.7, 0.5, 0.03, wire, 0, 0.8, sz * 0.5);
  for (let i = -3; i <= 3; i++) for (const sx of [-1, 1]) put(0.035, 0.5, 0.02, wire, sx * 0.36, 0.8, i * 0.14);
  put(0.76, 0.03, 0.03, wire, 0, 0.92, 0.5);
  put(0.78, 0.07, 0.07, mat('#D8452E', 0.6), 0, 1.15, 0.64);
  for (const sx of [-1, 1]) put(0.04, 0.6, 0.04, wire, sx * 0.34, 0.86, 0.58);
  put(0.6, 0.04, 0.9, wire, 0, 0.2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    put(0.04, 0.4, 0.04, wire, sx * 0.3, 0.38, sz * 0.4);
    put(0.06, 0.14, 0.14, mat('#1E1F24', 0.9), sx * 0.3, 0.08, sz * 0.4);
  }
}

/** What a thrown thing leaves on the floor (2026-12-13): a glass, cup or bottle a dark splash and pieces, a plate its
 *  food and pieces, food on its own in a heap, groceries all over, cash everywhere, anything else lying where it fell. */
function messOf(st: Stage, held: TownHeld, n: number, hi: string): THREE.Group {
  const { mat, box } = st.kit;
  const g = new THREE.Group();
  const r = (k: number): number => hash(n * 31 + k * 7.7 + held.length * 3.1);
  const around = (k: number, reach: number): [number, number] => {
    const a = r(k) * Math.PI * 2;
    const d = reach * (0.3 + 0.7 * r(k + 50));
    return [Math.cos(a) * d, Math.sin(a) * d];
  };
  const splash: Partial<Record<TownHeld, string>> = { glass: '#9B1B34', cup: '#5A341C', bottle: '#7A4E22', bucket: '#8FB8D8' };
  const shards: Partial<Record<TownHeld, string>> = { glass: '#DDE9F2', cup: '#F4F1EA', bottle: '#2E5E3A', plate: '#FBFAF5' };
  const wet = splash[held];
  if (wet) {
    const m = new THREE.MeshStandardMaterial({ color: wet, roughness: 0.1, metalness: 0.05 });
    for (let k = 0; k < 6; k++) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(k ? 0.1 + r(k) * 0.16 : 0.62, 24), m);
      d.rotation.x = -Math.PI / 2;
      const [x, z] = k ? around(k + 10, 0.95) : [0, 0];
      d.position.set(x, 0.034 + k * 0.0006, z);
      if (!k) d.scale.set(1.2, 0.75, 1);
      g.add(d);
    }
  }
  const bits = shards[held];
  if (bits) {
    const m = mat(bits, 0.15, 0.1);
    for (let k = 0; k < 10; k++) {
      const [x, z] = around(k + 20, 0.7);
      const b = box(0.04 + r(k + 30) * 0.1, 0.016, 0.03 + r(k + 40) * 0.07, m, x, 0.045, z);
      b.rotation.y = r(k + 60) * 6;
      g.add(b);
    }
  }
  const chunk = (cols: string[], count: number, reach: number, size: number): void => {
    for (let k = 0; k < count; k++) {
      const [x, z] = around(k + 70, reach);
      const b = box(size * (0.6 + r(k + 80) * 0.8), size * 0.5, size * (0.6 + r(k + 90) * 0.8), mat(cols[k % cols.length], 0.85), x, size * 0.25, z, 0.02);
      b.rotation.y = r(k + 100) * 6;
      g.add(b);
    }
  };
  if (held === 'plate') chunk(['#E9A23B', '#5FA845', '#C8453A'], 6, 0.5, 0.1);
  else if (held === 'sandwich') chunk(['#E2B878', '#E2B878', '#5FA845', '#C8453A', '#F2D27A'], 5, 0.45, 0.13);
  else if (held === 'groceries') {
    chunk(['#C8453A', '#F5C518', '#3FB950', '#E9EBEF', '#D9A45A'], 9, 1.0, 0.14);
    const bag = box(0.42, 0.3, 0.5, mat('#C9A46A', 0.95), 0, 0.15, 0, 0.02);
    bag.rotation.y = 0.7;
    g.add(bag);
  } else if (held === 'cash' || held === 'coin') {
    const m = held === 'cash' ? mat('#7FAF6A', 0.85) : mat('#E7C24A', 0.35, 0.4);
    for (let k = 0; k < 14; k++) {
      const [x, z] = around(k + 120, 1.1);
      const b = held === 'cash' ? box(0.2, 0.004, 0.09, m, x, 0.036 + k * 0.002, z) : box(0.07, 0.015, 0.07, m, x, 0.04, z, 0.03);
      b.rotation.y = r(k + 140) * 6;
      g.add(b);
    }
  } else if (!wet && !bits) {
    // Anything else lies on its side where it landed.
    const o = heldThing(st, held, hi);
    o.rotation.set(0, 0, Math.PI / 2);
    o.position.y = 0.1;
    g.add(o);
  }
  g.visible = false;
  return g;
}

type TownObj = { g: THREE.Group; text: THREE.MeshStandardMaterial | null; key: string; flame?: THREE.Object3D; grow?: (n: number) => void; swing?: (open: number, jolt: number) => void };

function objectOf(st: Stage, kind: TownObject): TownObj {
  const hit = st.objects.get(kind);
  if (hit) return hit;
  const { mat, box } = st.kit;
  const g = new THREE.Group();
  const wood = mat('#9A6B3F', 0.85);
  const stone = mat('#C9C2B2', 0.95);
  let text: THREE.MeshStandardMaterial | null = null;
  let flame: THREE.Object3D | undefined;
  let grow: ((n: number) => void) | undefined;
  let swing: ((open: number, jolt: number) => void) | undefined;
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
    const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 2.97), new THREE.MeshStandardMaterial({ color: '#1C1612', roughness: 1 }));
    inside.position.set(0, 1.5, -0.13);
    g.add(inside);
    // The door swings on its hinge on the left, into the house (away from the camera).
    const hinge = new THREE.Group();
    hinge.position.set(-0.63, 0, 0);
    const knob = mat('#E7C24A', 0.35, 0.3);
    hinge.add(box(1.26, 2.95, 0.1, mat('#D8452E', 0.6), 0.63, 1.5, 0), box(0.1, 0.1, 0.1, knob, 1.07, 1.45, 0.09), box(0.1, 0.1, 0.1, knob, 1.07, 1.45, -0.09));
    for (const y of [0.85, 2.15]) hinge.add(box(0.9, 0.04, 0.03, mat('#B83A26', 0.6), 0.63, y, 0.06));
    g.add(hinge);
    swing = (open, jolt) => {
      hinge.rotation.y = open * 1.75 + jolt * 0.05;
      hinge.position.z = jolt * 0.03;
      g.rotation.z = jolt * 0.012;
    };
  } else if (kind === 'table') {
    g.add(box(2.2, 0.08, 1.2, mat('#F4F1EA', 0.9), 0, 1.02, 0), box(2.24, 0.5, 1.24, mat('#D8452E', 0.9), 0, 0.76, 0));
    for (const [x, z] of [[-0.95, -0.45], [0.95, -0.45], [-0.95, 0.45], [0.95, 0.45]]) g.add(box(0.1, 1, 0.1, wood, x, 0.5, z));
  } else if (kind === 'counter') {
    counterParts((w, h, d, m, x, y, z) => g.add(box(w, h, d, m, x, y, z, 0.01)), mat);
  } else if (kind === 'cart') {
    cartParts((w, h, d, m, x, y, z) => g.add(box(w, h, d, m, x, y, z)), mat);
  } else if (kind === 'car') {
    // A parked car, side on: body, cabin, windows, wheels, lights.
    const paint = mat('#C8453A', 0.3, 0.3);
    const glass = mat('#22303F', 0.15, 0.4);
    g.add(box(4.2, 0.72, 1.8, paint, 0, 0.66, 0, 0.12), box(2.3, 0.72, 1.62, paint, -0.25, 1.36, 0, 0.12), box(2.16, 0.5, 1.66, glass, -0.25, 1.38, 0, 0.04));
    for (const px of [-1.32, -0.25, 0.82]) g.add(box(0.14, 0.52, 1.7, paint, px, 1.38, 0));
    g.add(box(0.02, 0.5, 1.83, mat('#3A2220', 0.8), 0.3, 0.72, 0), box(0.16, 0.16, 1.84, mat('#C9CED6', 0.25, 0.7), 2.12, 0.42, 0), box(0.16, 0.16, 1.84, mat('#C9CED6', 0.25, 0.7), -2.12, 0.42, 0));
    for (const sz of [-0.6, 0.6]) g.add(box(0.06, 0.16, 0.32, new THREE.MeshBasicMaterial({ color: '#FFF6D0' }), 2.1, 0.82, sz), box(0.06, 0.14, 0.32, mat('#C0392B', 0.5), -2.1, 0.82, sz));
    for (const wx of [-1.35, 1.35])
      for (const wz of [-0.86, 0.86]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 18), mat('#1E1F24', 0.9));
        tire.rotation.x = Math.PI / 2;
        tire.position.set(wx, 0.38, wz);
        tire.castShadow = true;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 14), mat('#C9CED6', 0.25, 0.7));
        hub.rotation.x = Math.PI / 2;
        hub.position.set(wx, 0.38, wz);
        g.add(tire, hub);
      }
  } else if (kind === 'meal') {
    // A small table laid for two: a white cloth, two plates with food, two glasses of wine, a candle.
    g.add(box(1.3, 0.06, 1.0, mat('#F4F1EA', 0.9), 0, 1.0, 0), box(1.34, 0.32, 1.04, mat('#ECE6D8', 0.9), 0, 0.84, 0));
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8), mat('#30343C', 0.5));
    leg.position.y = 0.35;
    g.add(leg);
    for (const sx of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.025, 18), mat('#FBFAF5', 0.4));
      plate.position.set(sx * 0.36, 1.045, 0.05);
      const wine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.16, 10), mat('#8E1B2E', 0.3));
      wine.position.set(sx * 0.4, 1.12, -0.3);
      g.add(plate, wine, box(0.18, 0.06, 0.12, mat(sx < 0 ? '#E9A23B' : '#7FB04A', 0.8), sx * 0.36, 1.08, 0.05, 0.03));
    }
    const candle = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 8), new THREE.MeshBasicMaterial({ color: '#FFD27A' }));
    candle.position.set(0, 1.25, -0.1);
    g.add(box(0.06, 0.18, 0.06, mat('#FBFAF5', 0.8), 0, 1.12, -0.1), candle);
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
  } else if (kind === 'chair') {
    // A wooden armchair: seat, back, arms, legs.
    const dark = mat('#6B4A2E', 0.85);
    const cushion = mat('#B0453A', 0.9);
    g.add(box(1.1, 0.14, 1, wood, 0, 0.62, 0), box(1, 0.16, 0.9, cushion, 0, 0.75, 0.02), box(1.1, 1.2, 0.14, wood, 0, 1.25, -0.46), box(0.9, 0.9, 0.08, cushion, 0, 1.25, -0.37));
    for (const x of [-0.5, 0.5]) g.add(box(0.12, 0.12, 1, dark, x, 1.02, 0), box(0.1, 0.36, 0.1, dark, x, 0.86, 0.42));
    for (const [x, z] of [[-0.48, -0.42], [0.48, -0.42], [-0.48, 0.42], [0.48, 0.42]]) g.add(box(0.12, 0.62, 0.12, dark, x, 0.31, z));
    g.rotation.y = -0.35;
  } else if (kind === 'pile') {
    // A heap that grows: forty things (boxes, sacks, letters) stacked in a mound, more of them show as it grows.
    const parts: THREE.Mesh[] = [];
    const tones = ['#C9A274', '#B58A5A', '#E8DCC4', '#9A6B3F', '#D9C9A3', '#F4F1EA'];
    for (let i = 0; i < 44; i++) {
      const a = hash(i * 3.3) * Math.PI * 2;
      const ring = Math.sqrt(hash(i * 1.7));
      const layer = Math.floor(i / 9);
      const r = (1.5 - layer * 0.28) * ring;
      const kind = i % 3;
      const geo = kind === 0 ? new THREE.BoxGeometry(0.5, 0.42, 0.5) : kind === 1 ? new THREE.SphereGeometry(0.3, 8, 6) : new THREE.BoxGeometry(0.46, 0.05, 0.32);
      const m = new THREE.Mesh(geo, mat(tones[i % tones.length], 0.85));
      m.position.set(Math.cos(a) * r, 0.2 + layer * 0.34 + (kind === 2 ? 0.1 : 0), Math.sin(a) * r * 0.8);
      m.rotation.set((hash(i) - 0.5) * 0.5, hash(i * 7) * 3, (hash(i * 9) - 0.5) * 0.5);
      if (kind === 1) m.scale.set(1, 0.75, 1);
      m.castShadow = true;
      g.add(m);
      parts.push(m);
    }
    grow = (n) => {
      const show = Math.round(Math.min(44, 8 + n * 12));
      parts.forEach((m, i) => (m.visible = i < show));
    };
  } else if (kind === 'crack') {
    // A crack in the ground: a jagged main line with branches, drawn from the middle out as it grows.
    const dark = new THREE.MeshBasicMaterial({ color: '#120C08' });
    const segs: Array<{ m: THREE.Mesh; at: number }> = [];
    const line = (x0: number, z0: number, ang: number, n: number, w: number, at0: number, seed: number): void => {
      let x = x0;
      let z = z0;
      for (let i = 0; i < n; i++) {
        const len = 0.35 + hash(seed + i) * 0.35;
        const a = ang + (hash(seed + i * 3) - 0.5) * 1.1;
        const nx = x + Math.cos(a) * len;
        const nz = z + Math.sin(a) * len * 0.8;
        const m = new THREE.Mesh(new THREE.BoxGeometry(len * 1.08, 0.02, Math.max(0.03, w * (1 - i / (n + 2)))), dark);
        m.position.set((x + nx) / 2, 0.035, (z + nz) / 2);
        m.rotation.y = -Math.atan2(nz - z, nx - x);
        g.add(m);
        segs.push({ m, at: at0 + i / n });
        if (i === 2 || i === 5) line(nx, nz, a + (i === 2 ? 0.9 : -0.9), Math.max(2, n - i - 2), w * 0.55, at0 + i / n, seed + 40 + i);
        x = nx;
        z = nz;
      }
    };
    line(0, 0, 0, 9, 0.2, 0, 3);
    line(0, 0, Math.PI, 9, 0.2, 0, 11);
    grow = (n) => {
      const reach = Math.min(1.6, 0.15 + n * 0.55);
      for (const s of segs) s.m.visible = s.at <= reach;
    };
  } else if (kind === 'raft') {
    // A small raft pulled up on the ground: logs, a plank across, a stub of mast.
    const logs = mat('#8A5A3A', 0.9);
    for (let i = 0; i < 6; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 3.4, 8), logs);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.26, -1.25 + i * 0.5);
      log.castShadow = true;
      g.add(log);
    }
    g.add(box(3, 0.1, 0.4, wood, 0, 0.55, -0.6), box(3, 0.1, 0.4, wood, 0, 0.55, 0.7), box(0.12, 2.2, 0.12, wood, 0.9, 1.6, 0));
    g.rotation.y = 0.4;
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
  const o = { g, text, key: '', flame, grow, swing };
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

const FLAT_WARM = new THREE.Color('#FFD39A');
const AIR_AT = new THREE.Vector3();
const SKY_SHADE = new THREE.Color();
const SKY_TMP = new THREE.Color();

/** Per mood: shadows lift, highlight gain, saturation, contrast, vignette, glow. Blocks stay bright and toy-like by day;
 *  night and rain get colder and moodier, with windows, lamps and eyes glowing. */
const FINISH: Record<TownMood, { lift: V3; gain: V3; sat: number; contrast: number; vignette: number; bloom: number }> = {
  day: { lift: [0.01, 0.012, 0.025], gain: [1.03, 1.01, 0.98], sat: 1.12, contrast: 1.07, vignette: 0.26, bloom: 0.12 },
  sunset: { lift: [0.03, 0.012, 0.0], gain: [1.08, 0.98, 0.86], sat: 1.16, contrast: 1.07, vignette: 0.34, bloom: 0.12 },
  // A little brighter since 2026-12-13 (a night creature story went murky on a phone): still night, readable.
  night: { lift: [0.012, 0.024, 0.055], gain: [0.97, 1.02, 1.1], sat: 1.0, contrast: 1.08, vignette: 0.38, bloom: 0.4 },
  rain: { lift: [0.01, 0.02, 0.035], gain: [0.95, 1.0, 1.04], sat: 0.86, contrast: 1.08, vignette: 0.4, bloom: 0.25 },
  snow: { lift: [0.02, 0.025, 0.04], gain: [0.98, 1.0, 1.04], sat: 0.95, contrast: 1.05, vignette: 0.3, bloom: 0.15 },
};

function finish(st: Stage, f: TownFrame, night: boolean, indoor: boolean): void {
  const look = FINISH[f.mood] ?? FINISH.day;
  // Background blur only where a real camera would have it: a near subject (mid, close, over, face).
  const dist = Math.hypot(f.cam.pos[0] - f.cam.at[0], f.cam.pos[1] - f.cam.at[1], f.cam.pos[2] - f.cam.at[2]);
  st.bokeh.enabled = !st.fast && !!f.dof && dist < 9;
  if (st.bokeh.enabled) {
    const u = st.bokeh.uniforms as Record<string, { value: number }>;
    u.focus.value = dist;
    u.aperture.value = dist < 4.5 ? 0.0012 : 0.0007;
    u.maxblur.value = dist < 4.5 ? 0.012 : 0.008;
  }
  st.bloom.strength = indoor && !night ? Math.min(look.bloom, 0.12) : look.bloom;
  const u = st.grade.uniforms as Record<string, { value: unknown }>;
  (u.uLift.value as THREE.Vector3).set(...look.lift);
  (u.uGain.value as THREE.Vector3).set(...look.gain);
  // The 2.5D finish: a deeper vignette that pulls the eye to the people, a touch more contrast, colour and glow.
  u.uSat.value = st.flat ? look.sat * 1.05 : look.sat;
  u.uContrast.value = st.flat ? look.contrast * 1.05 : look.contrast;
  u.uVignette.value = st.flat ? Math.min(0.62, look.vignette + 0.18) : look.vignette;
  if (st.flat) st.bloom.strength += 0.05;
  u.uGrain.value = st.fast ? 0.012 : 0.022;
  u.uTime.value = f.t;
  u.uMono.value = 0;
  u.uRed.value = 0;
}

export function renderTown(f: TownFrame, hi = '#FDE047'): TownOut {
  const fast = perfNow().fast3d;
  if (stage && stage.fast !== fast) {
    stage.renderer.dispose();
    stage.renderer.forceContextLoss();
    stage = null;
  }
  const st = (stage ??= build(fast));
  st.flat = !!f.flat;
  const indoor = townIndoor(f.place);
  const spot = TOWN_SPOT[f.place];
  const night = f.mood === 'night';
  // A place beyond the town: its own world (built the first time), its own light.
  // A story's own world: built from its description, one build per description and place.
  const made = isMadeSlot(f.place) && f.made?.places[f.place] ? f.made : null;
  const env = made ? madeEnv(made) : (WORLD_ENV[f.place] ?? {});
  const maker = made ? (k: WorldKit, x: number): World => buildMade(k, x, made, f.place as MadeSlot) : WORLDS[f.place];
  const worldKey = made ? `${f.place}|${made.key}` : f.place;
  let world: World | null = null;
  if (maker) {
    world = st.worlds.get(worldKey) ?? null;
    if (!world) {
      world = maker(st.wkit, spot.x);
      st.worlds.set(worldKey, world);
      st.scene.add(world.g);
      // Keep the last few made worlds only: each story has its own.
      const old = [...st.worlds.keys()].filter((key) => key.includes('|') && key !== worldKey);
      for (const key of old.slice(0, Math.max(0, old.length - 8))) {
        const w = st.worlds.get(key)!;
        st.scene.remove(w.g);
        w.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        st.worlds.delete(key);
      }
    }
  }
  for (const [id, w] of st.worlds) w.g.visible = id === worldKey;
  world?.tick?.(f.t);
  st.events.update(indoor ? [] : (f.events ?? []), world, f.t);
  const M0 = MOODS[f.mood] ?? MOODS.day;
  const M = made ? { ...M0, ...(env.mood?.(f.mood, M0) ?? {}) } : worldMood(f.place, f.mood, M0);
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
  // The 2.5D look (the user, 2026-12-12: "vignette and a little lighting to really make the vids pop"): a warmer,
  // stronger sun and a softer fill, so the world has light and shade behind the flat people.
  if (st.flat) {
    st.sun.intensity *= indoor ? 1.1 : 1.18;
    if (!night) st.sun.color.lerp(FLAT_WARM, 0.22);
    st.hemi.intensity *= 0.82;
  }
  st.fill.position.set(f.cam.pos[0], f.cam.pos[1] + 1.5, f.cam.pos[2]);
  st.fill.target.position.set(f.cam.at[0], f.cam.at[1], f.cam.at[2]);
  st.cloudMat.color.set(M.cloud);
  st.clouds.position.set(f.cam.at[0], 0, f.cam.at[2]);
  for (const c of st.clouds.children) c.position.x = ((((c.userData.x0 as number) + f.t * 0.6 + 120) % 240) + 240) % 240 - 120;
  st.clouds.visible = false;
  st.stars.visible = false;
  st.moon.visible = false;
  // The shared sky: the hour's clouds, sun and stars over the mood's colours (a world's own colours included). The sun
  // in the sky is placed for the picture (in front, low at sunset), the light that casts shadows stays where it was.
  const SL = SKY_LOOKS[f.mood === 'sunset' || f.mood === 'night' || f.mood === 'rain' || f.mood === 'snow' ? f.mood : 'day'];
  const starsAlways = !!env.stars;
  st.skyKit.set(
    {
      top: M.top,
      mid: M.mid,
      low: M.low,
      sunDir: SL.sunDir,
      sun: M.sun,
      cover: SL.cover,
      cloudLit: M.cloud,
      cloudShade: SKY_SHADE.set(M.cloud).lerp(SKY_TMP.set(M.mid), 0.4).multiplyScalar(night ? 0.7 : 0.9).getStyle(),
      night: night || starsAlways ? 1 : 0,
      disc: starsAlways ? 0 : SL.disc,
      wind: SL.wind,
    },
    f.t,
  );
  st.skyKit.parts({ clouds: !env.noClouds, stars: !env.noClouds || starsAlways });
  // Every water surface in the scene (seas, made seas) reflects this sky.
  setWaterFrame(f.t, { skyTop: M.mid, skyLow: M.low, sunDir: SL.sunDir, sun: M.sun, dim: night ? 0.3 : f.mood === 'rain' ? 0.55 : 1 });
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
  if (driveRoad && f.place === 'drive') driveRoad.offset.y = (f.t * 1.6) % 1;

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
  // What floats in the air (kit/air.ts): rain and snow, motes in low sun, fireflies at night in the green places,
  // pollen by day there, mist; bubbles stay the old ones under the sea.
  const pl = String(f.place);
  const placeKind = indoor ? 'room' : /^(park|hill|farm|graveyard|road)$/.test(pl) ? 'nature' : /^(woods)$/.test(pl) ? 'forest' : /^(desert)$/.test(pl) ? 'desert' : /^(shore|island)$/.test(pl) ? 'sea' : /^(cave|basement)$/.test(pl) ? 'cave' : /^(trench)$/.test(pl) ? 'ruin' : 'town';
  const wantAir = env.bubbles ? [] : airFor({ light: f.mood, place: placeKind as 'town' }).filter((k) => !(env.noWeather && (k === 'rain' || k === 'snow')));
  for (const [kind, a] of st.air) a.mesh.visible = wantAir.includes(kind);
  for (const kind of wantAir) {
    let a = st.air.get(kind);
    if (!a) {
      a = makeAir(kind, { scale: 3.2 });
      st.air.set(kind, a);
      st.scene.add(a.mesh);
    }
    a.mesh.visible = true;
    a.update(f.t, AIR_AT.set(f.cam.at[0], 0, f.cam.at[2]));
    if (kind === 'mist') a.tune({ color: M.fog, color2: M.low });
  }
  setWind(f.t, f.mood === 'rain' ? 2.2 : 1);
  st.rain.visible = !indoor && !!env.bubbles;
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

  // Paper planes: each glides down in a slow curve around the camera's subject, nose first, rocking.
  st.planes.visible = !!f.planes && !indoor;
  if (st.planes.visible) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(2.2, 2.2, 2.2);
    const at = new THREE.Vector3();
    for (let i = 0; i < 160; i++) {
      const fall = 1.1 + hash(i + 41) * 0.9;
      const span = 26;
      const y = span - ((f.t * fall + hash(i + 7) * span) % span) - 2;
      const a = hash(i) * Math.PI * 2 + f.t * (0.25 + hash(i + 3) * 0.3) * (i % 2 ? 1 : -1);
      const r = 2 + hash(i + 11) * 16;
      at.set(f.cam.at[0] + Math.cos(a) * r, f.cam.at[1] + y, f.cam.at[2] + Math.sin(a) * r * 0.8);
      e.set(-0.35 + Math.sin(f.t * 2 + i) * 0.15, -a + (i % 2 ? 0 : Math.PI), Math.sin(f.t * 1.7 + i * 1.3) * 0.4);
      q.setFromEuler(e);
      m.compose(at, q, one);
      st.planes.setMatrixAt(i, m);
    }
    st.planes.instanceMatrix.needsUpdate = true;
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
  // The ropes people hang on: from where it is tied to the hand.
  let ropes = 0;
  f.actors.forEach((a, i) => {
    if (!a.rope) return;
    const top = new THREE.Vector3(...a.rope);
    const hand = cast[i].hand.getWorldPosition(new THREE.Vector3());
    hangRope(st, ropes++, top, hand);
  });
  for (let i = ropes; i < st.hangRopes.length; i++) st.hangRopes[i].visible = false;
  if (f.crowd) {
    const c = f.crowd;
    const tight = indoor || f.place === 'home';
    const n = Math.min(tight ? 24 : TOWN_CROWD_MAX, c.n);
    const form = tight ? 'fan' : (c.form ?? 'fan');
    // Standing: rows fanned out behind the middle of the shot, each row holding only as many as fit side by side.
    const slots: Array<{ row: number; i: number; of: number }> = [];
    for (let row = 0, left = n; left > 0; row++) {
      const fit = Math.max(4, Math.floor((2.3 * (3.3 + row * 1.45)) / 1.25) + 1);
      const take = Math.min(fit, left);
      for (let i = 0; i < take; i++) slots.push({ row, i, of: take });
      left -= take;
    }
    // On the move (walking, running): a pack in staggered lanes behind the leads, all going the same way together.
    const pace = c.move === 'run' ? 3.9 : c.move === 'walk' ? 1.7 : 0;
    const away = c.turn === 'back';
    const dir = c.turn === 'left' ? -1 : 1;
    const lanes = Math.min(5, Math.max(1, Math.ceil(n / 6)));
    while (st.crowd.length < n) {
      const k = st.crowd.length;
      st.crowd.push(makeBody(st, townLook(hash(k * 5 + 2) < 0.22 ? 'kid' : '', townAutoLook(`crowd${k}`, 'town'))));
    }
    for (let k = 0; k < n; k++) {
      const b = st.crowd[k];
      used.add(b);
      const { row, i, of } = slots[k];
      const rad = 3.3 + row * 1.45 + hash(k * 3 + c.seed) * 0.25;
      const ang = (i - (of - 1) / 2) * (1.25 / rad) + (row % 2 ? 0.6 / rad : 0) + (hash(k + c.seed) - 0.5) * 0.06;
      let x = c.x + Math.sin(ang) * rad;
      let z = c.z - Math.cos(ang) * rad * 0.8 - 0.3;
      let yaw = NaN;
      if (pace && !tight && (form === 'fan' || form === 'rows')) {
        const lane = k % lanes;
        const at = Math.floor(k / lanes);
        const per = Math.ceil(n / lanes);
        const along = (at - (per - 1) / 2) * 1.7 + (lane % 2 ? 0.85 : 0) + (hash(k + c.seed) - 0.5) * 0.3;
        const go = pace * ((c.local ?? 0) - 2);
        if (away) {
          x = c.x + (lane - (lanes - 1) / 2) * 1.5 + (hash(k * 3 + c.seed) - 0.5) * 0.2;
          z = c.z - 1.8 - along - per * 0.4 - go;
          yaw = 180;
        } else {
          x = c.x + dir * (along + go);
          z = c.z - 1.8 - lane * 1.5 + (hash(k * 3 + c.seed) - 0.5) * 0.2;
          yaw = dir * 72;
        }
      } else if (form !== 'fan') {
        const p = townCrowdSpot(form, n, k);
        x = c.x + p.x + (hash(k + c.seed) - 0.5) * 0.14;
        z = c.z + p.z + (hash(k * 3 + c.seed) - 0.5) * 0.14;
        yaw = p.yaw;
      }
      let lift = 0;
      // Carried up by their balloons, each at their own pace.
      if (c.move === 'float') lift = Math.min(40, 0.3 + hash(k * 5 + c.seed) * 3 + (c.local ?? 0) * (0.45 + hash(k + c.seed) * 0.4));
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
      const packed = pace > 0 && !tight && (form === 'fan' || form === 'rows') && !(c.move === 'climb' && c.climb);
      poseBody(st, b, { id: `crowd${k}`, look: b.look, move: c.move, local: f.t + hash(k) * 4, from: null, fromLocal: 0, blend: 1, talk: 0, x, z, y: lift, yaw: (c.move === 'climb' && c.climb) || c.move === 'pull' || packed ? yaw : (Number.isNaN(yaw) ? (Math.atan2(c.x - x, c.z + 0.6 - z) * 180) / Math.PI : yaw) - (c.move === 'lookback' ? 105 : 0) + (c.turn === 'back' ? 180 : c.turn === 'left' ? 90 : c.turn === 'right' ? -90 : 0), face: c.face, held: c.held }, f.t + k * 0.7, hi);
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
    // The edge light: strong at night and in the dark places, a hint by day.
    thingRig.rim.value = f.mood === 'night' ? 0.55 : f.mood === 'rain' || indoor ? 0.3 : 0.1;
  }

  // Things standing in the place.
  for (const o of st.objects.values()) o.g.visible = false;
  for (const cards of st.animals.values()) for (const c of cards) c.mesh.visible = false;
  for (const ob of f.objects) {
    if (isTownAnimal(ob.kind)) continue;
    const o = objectOf(st, ob.kind);
    o.g.visible = true;
    o.g.position.set(ob.x, 0, ob.z);
    if (o.grow) o.grow(ob.grow ?? 0);
    if (o.swing) o.swing(ob.open ?? 0, ob.jolt ?? 0);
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
  for (const o of st.flyers.values()) o.visible = false;
  (f.flying ?? []).forEach((fl, n) => {
    const key = `${fl.held}#${n}`;
    let o = st.flyers.get(key);
    if (!o) {
      o = heldThing(st, fl.held, hi);
      st.scene.add(o);
      st.flyers.set(key, o);
    }
    o.visible = true;
    o.position.set(fl.x, fl.y, fl.z);
    o.rotation.set(fl.spin, fl.spin * 0.6, fl.spin * 0.3);
  });
  for (const g of st.messes.values()) g.visible = false;
  (f.mess ?? []).forEach((m, n) => {
    const key = `${m.held}#${n}`;
    let g = st.messes.get(key);
    if (!g) {
      g = messOf(st, m.held, n, hi);
      st.scene.add(g);
      st.messes.set(key, g);
    }
    g.visible = true;
    g.position.set(m.x, 0, m.z);
    g.rotation.y = m.seed;
  });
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
  cam.updateMatrixWorld(true);
  // Flat people: each painted on its card, facing this camera, at a resolution that fits its size on screen.
  const tint = flatTint(f.mood, indoor);
  // Animals: each painted on its card, facing this camera (a herd spread round the spot).
  {
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    right.y = 0;
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, new THREE.Vector3().crossVectors(right, up)));
    let leashes = 0;
    for (const ob of f.objects) {
      if (!isTownAnimal(ob.kind)) continue;
      const kind = ob.kind;
      const { n, pose } = animalSpec(ob.text);
      const { w, h } = animalSize(kind);
      let cards = st.animals.get(kind);
      if (!cards) st.animals.set(kind, (cards = []));
      while (cards.length < n) {
        const c = animalCard(kind);
        st.scene.add(c.mesh);
        cards.push(c);
      }
      const seed0 = Math.round(ob.x * 7 + ob.z * 13);
      const spots = herdSpots(n, seed0, w);
      // Facing the middle of the shot by default.
      const toMid = ob.face ? Math.sign(ob.face * right.x) || 1 : Math.sign((f.cam.at[0] - ob.x) * right.x + (f.cam.at[2] - ob.z) * right.z) || 1;
      for (let i = 0; i < n; i++) {
        const c = cards[i];
        const sp = spots[i];
        c.mesh.visible = true;
        c.mesh.quaternion.copy(q);
        const led = ob.lead !== undefined && i === 0;
        const dx = led ? 0 : sp.dx;
        c.mesh.position.set(ob.x + right.x * dx, h / 2 - 0.06, ob.z + right.z * dx + (led ? 0 : sp.dz));
        c.mesh.scale.set(toMid * (led || (ob.face && i === 0) ? 1 : sp.face), 1, 1);
        if (led && cast[ob.lead!]) {
          const [cx, cy] = animalCollar(kind, seed0 * 3 + 1);
          const collar = c.mesh.position.clone().addScaledVector(right, cx * c.mesh.scale.x);
          collar.y = cy;
          leashLine(st, leashes++, collar, cast[ob.lead!].hand.getWorldPosition(new THREE.Vector3()));
        }
        c.mat.color.copy(tint);
        const key = `${pose}:${Math.floor(f.t * 15)}`;
        if (c.key !== key) {
          paintAnimal(c.canvas, kind, pose, f.t, seed0 * 3 + i * 17 + 1, i === 0);
          c.tex.needsUpdate = true;
          c.key = key;
        }
      }
    }
  }
  for (let i = f.objects.filter((o) => o.lead !== undefined).length; i < st.leashes.length; i++) st.leashes[i].visible = false;
  const cardLight = flatLight(f.mood, indoor, new THREE.Vector3().subVectors(st.sun.position, st.sun.target.position));
  const half = Math.tan((cam.fov * D) / 2);
  for (const b of [...st.bodies.values(), ...st.crowd]) {
    const show = st.flat && used.has(b) && b.av.stand.visible;
    if (!show) {
      if (b.card) b.card.mesh.visible = false;
      if (!st.flat && b.card) {
        dropCard(st.scene, b.card);
        b.card = null;
      }
      continue;
    }
    b.av.stand.getWorldPosition(tmp);
    const dist = Math.max(0.3, tmp.distanceTo(cam.position));
    const pxTall = (3.6 * b.scale * RH) / (2 * dist * half);
    b.card = cardFor(st.scene, b.card, pxTall);
    b.card.mesh.visible = true;
    paintFlat(b.card, b.av, b.look, b.face, cam, tint, f.t, b.look.look.shirt.length + b.scale, cardLight);
  }
  finish(st, f, night, indoor);
  st.composer.render();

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
