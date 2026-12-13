import * as THREE from 'three';
const sceneAir = new Map<AirKind, Air>();
const SCENE_AT = new THREE.Vector3();
import { rows, storyBeats, str, type StoryBeat } from '@shared/presets';
import type { Fields } from '@shared/types';
import { townProps, TOWN_INSERTS, type TownMood, type TownProp } from '@shared/town';
import {
  autoLook,
  isSceneLight,
  sceneCast,
  sceneWho,
  SCENE_MOVES,
  SCENE_SHOTS,
  type PersonLook,
  type SceneGrade,
  type SceneLight,
  type SceneShot,
  type SceneWho,
} from '@shared/scene';
import { perfNow } from '../../lib/perf';
import { SKY_LOOKS, airFor, makeAir, setWaterFrame, setWind, type Air, type AirKind } from '../kit';
import { gltfReady, hdrReady, onAssetLoad, pictureReady } from '../scene3d/assets';
import { boneWorld, lookFiles, makePerson, posePerson, type Layer, type Person } from '../scene3d/people';
import { BUILTIN_SETS, buildSet, KIT_FILE, piece, setKits, setModels, type SetDef } from '../scene3d/sets';
import { getStage, renderFrame, setLight, SH, SKY_FILES, SW, type Stage } from '../scene3d/stage';
import { applyView, fxMoves, fxPost, fxView } from './fx';
import { bigWord, bubble, mark } from './blox';
import { captions } from './narrated';
import { drawInsert, oneWord, overHead } from './town';
import { FONT, H, W, clamp01, font, markLightFrame, registerPreloader, registerPreset, type Ctx, type Env } from '../engine';

// The Studio's 3D scenes: real rigged people (src/render/scene3d/people.ts) in real sets (sets.ts) under a real sky
// with a film finish (stage.ts). One row is one sentence and one shot, written like the town's rows (shared/scene.ts).
// This file reads the rows, stands everyone on the set's marks, picks each move and blends into it, picks the camera
// (it never stops moving, it cuts on every row and never takes the same kind of shot twice running) and draws what
// sits on top: captions, the big word, bubbles over heads, cut-ins.

const HIGHLIGHTS: Record<string, string> = { yellow: '#FDE047', green: '#4ADE80', orange: '#FB923C', red: '#F87171', cyan: '#67E8F9', white: '#FFFFFF' };
const D = Math.PI / 180;
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Sets the user made in the Studio (id -> set), loaded by the hub; built-in ones come first. */
const userSets = new Map<string, SetDef>();
export function setUserSets(defs: SetDef[]): void {
  const seen = new Set<string>();
  for (const d of defs) {
    seen.add(d.id);
    const old = userSets.get(d.id);
    if (old && JSON.stringify(old) !== JSON.stringify(d)) forgetSet(d.id);
    userSets.set(d.id, d);
  }
  for (const id of [...userSets.keys()]) if (!seen.has(id)) {
    userSets.delete(id);
    forgetSet(id);
  }
  memo = null;
}
export const setById = (id: string): SetDef | null => BUILTIN_SETS[id] ?? userSets.get(id) ?? null;

interface Row {
  set: SetDef;
  light: SceneLight;
  who: SceneWho;
  shot: SceneShot;
  props: TownProp[];
  insert: TownProp | null;
  grade: SceneGrade;
  mono: boolean;
  red: boolean;
  dof: boolean | null;
  still: boolean;
  push: boolean;
  roll: boolean;
  slow: boolean;
  crowd: number;
}

const tagOf = (b: StoryBeat, name: string): string => {
  const hit = b.tags.find((t) => t.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : '';
};

let memo: { key: string; rows: Row[] } | null = null;

function rowsOf(beats: StoryBeat[], f: Fields): Row[] {
  const key = `${str(f, 'beats')}\u0001${str(f, 'set')}\u0001${str(f, 'light')}\u0001${str(f, 'grade')}\u0001${userSets.size}`;
  if (memo && memo.key === key && memo.rows.length === beats.length) return memo.rows;
  let set = setById(str(f, 'set')) ?? BUILTIN_SETS.village;
  let light: SceneLight = isSceneLight(str(f, 'light')) ? (str(f, 'light') as SceneLight) : set.light;
  const baseGrade = (str(f, 'grade') || 'film') as SceneGrade;
  let crowd = 10;
  let last: SceneShot | '' = '';
  const salt = (str(f, 'beats').length % 89) * 0.41;
  const out = beats.map((b, i): Row => {
    const before = set;
    const s = setById(tagOf(b, 'set'));
    if (s && s !== set) {
      set = s;
      // A new set brings its own light unless the row names one.
      light = set.light;
    }
    const l = tagOf(b, 'light');
    if (isSceneLight(l)) light = l;
    for (const t of b.tags) if (isSceneLight(t)) light = t;
    const c = Number(tagOf(b, 'crowd'));
    if (c > 0) crowd = Math.min(24, c);
    const who = sceneWho(b.visual);
    const n = who.roles.length;
    const walking = n > 0 && !!SCENE_MOVES[who.roles[0].move].travel;
    const asked = tagOf(b, 'shot') as SceneShot;
    let shot: SceneShot;
    if ((SCENE_SHOTS as readonly string[]).includes(asked)) shot = asked;
    else if (!n) shot = who.crowd ? 'high' : 'wide';
    else if (i === 0) shot = 'full';
    else if (set !== before) shot = 'wide';
    else if (walking) shot = last === 'follow' ? 'full' : 'follow';
    else {
      // Mostly people in their place (full, mid), a face now and then, the whole place to breathe: what travels.
      const pool: SceneShot[] = n >= 2 ? ['mid', 'over', 'full', 'mid', 'close', 'wide', 'over', 'orbit', 'mid', 'low'] : ['mid', 'full', 'close', 'mid', 'orbit', 'wide', 'low', 'mid', 'high', 'close'];
      let k = Math.floor(hash(i * 7.3 + 1.1 + salt) * pool.length);
      if (pool[k] === last) k = (k + 1) % pool.length;
      shot = pool[k];
    }
    if (shot === 'over' && n < 2) shot = last === 'mid' ? 'close' : 'mid';
    if (shot === 'follow' && !walking) shot = 'full';
    last = shot;
    const props = townProps(b.b);
    const insert = props.find((p) => (TOWN_INSERTS as readonly string[]).includes(p.kind) && p.value) ?? null;
    const g = tagOf(b, 'grade');
    const dof = b.tags.includes('dof') ? true : b.tags.includes('nodof') ? false : null;
    return {
      set,
      light,
      who,
      shot,
      props,
      insert,
      grade: (['film', 'warm', 'cold', 'bleach', 'noir', 'clean'].includes(g) ? g : light === 'night' ? 'cold' : (light === 'sunset' || light === 'dawn') && baseGrade === 'film' ? 'warm' : baseGrade) as SceneGrade,
      mono: g === 'gray',
      red: g === 'red',
      dof,
      still: b.tags.includes('still'),
      push: b.tags.includes('push'),
      roll: b.tags.includes('roll'),
      slow: b.tags.includes('slowmo'),
      crowd,
    };
  });
  memo = { key, rows: out };
  return out;
}

// ── People ─────────────────────────────────────────────────────────────────
const people = new Map<string, Person>();

function lookFor(name: string, cast: Map<string, PersonLook>, seed: string, set: SetDef): PersonLook {
  const own = cast.get(name);
  if (own) return own;
  const l = autoLook(name, seed);
  // Someone the story made up dresses like the place (village clothes in the village).
  if (set.outfit) l.outfit = set.outfit;
  return l;
}

function personOf(id: string, look: PersonLook): Person | null {
  const key = `${id}|${JSON.stringify(look)}`;
  let p = people.get(key);
  if (!p) {
    const made = makePerson(look);
    if (!made) return null;
    people.set(key, (p = made));
  }
  return p;
}

interface Actor {
  name: string;
  p: Person;
  x: number;
  z: number;
  yaw: number;
  layers: Layer[];
}

const sameMove = (a: Row, b: Row, name: string): boolean => a.set === b.set && a.who.roles.some((r) => r.name === name) && b.who.roles.some((r) => r.name === name) && a.who.roles.find((r) => r.name === name)!.move === b.who.roles.find((r) => r.name === name)!.move && a.who.roles.find((r) => r.name === name)!.turn === b.who.roles.find((r) => r.name === name)!.turn;

/** Who stands where this frame, doing what. */
function standing(beats: StoryBeat[], all: Row[], i: number, t: number, cast: Map<string, PersonLook>, seed: string): Actor[] | null {
  const row = all[i];
  const set = row.set;
  const markNames = Object.keys(set.marks);
  const taken = new Set(row.who.roles.map((r) => r.mark).filter(Boolean));
  const free = markNames.filter((m) => !taken.has(m));
  const n = row.who.roles.length;
  const out: Actor[] = [];
  let ready = true;
  row.who.roles.forEach((r, k) => {
    const markName = r.mark && set.marks[r.mark] ? r.mark : free.shift() ?? markNames[k % markNames.length];
    const [mx, mz, myaw] = set.marks[markName];
    const p = personOf(r.name, lookFor(r.name, cast, seed, set));
    if (!p) {
      ready = false;
      return;
    }
    // How long they have been doing this (rows in a row with the same move carry on), and what they did before.
    let j = i;
    while (j > 0 && sameMove(all[j - 1], row, r.name)) j--;
    let e = i;
    while (e < all.length - 1 && sameMove(all[e + 1], row, r.name)) e++;
    const since = t - beats[j].start;
    const total = beats[e].start + beats[e].dur - beats[j].start;
    const prev = j > 0 ? all[j - 1].who.roles.find((x) => x.name === r.name) : undefined;
    const spec = SCENE_MOVES[r.move];
    let x = mx;
    let z = mz;
    // Facing: towards the camera, turned a little towards whoever else is in the shot.
    let yaw = myaw;
    if (n >= 2 && !r.turn) {
      yaw = myaw + (mx > 0 ? -25 : mx < 0 ? 25 : 0);
    }
    if (r.turn === 'back') yaw = 180;
    else if (r.turn === 'left') yaw = -90;
    else if (r.turn === 'right') yaw = 90;
    if (spec.travel) {
      const v = spec.travel * p.look.scale * (row.slow ? 0.5 : 1);
      if (r.turn === 'back') {
        z = mz - v * Math.max(0, since - 0.2);
        yaw = 180;
      } else if (r.turn === 'front') {
        z = mz + v * (since - total);
        yaw = 0;
      } else {
        const dir = r.turn === 'left' ? -1 : 1;
        x = mx + dir * v * (since - total / 2);
        yaw = dir * 90;
      }
    }
    const blend = clamp01((t - beats[j].start) / 0.3);
    const layers: Layer[] = [{ move: r.move, time: since, weight: prev && prev.move !== r.move ? blend : 1 }];
    if (prev && prev.move !== r.move && blend < 1) layers.push({ move: prev.move, time: t - beats[Math.max(0, j - 1)].start, weight: 1 - blend });
    out.push({ name: r.name, p, x, z, yaw, layers });
  });
  if (!ready) return null;
  // The crowd: townsfolk in a loose arc behind the story, all doing one move.
  if (row.who.crowd) {
    const cm = row.who.crowd;
    const [cx, cz] = set.center;
    for (let k = 0; k < row.crowd; k++) {
      const look = lookFor(`crowd${k}`, new Map(), seed, set);
      const p = personOf(`crowd${k}`, look);
      if (!p) return null;
      const ring = 3.6 + (k % 3) * 1.25 + hash(k * 3.3) * 0.5;
      const ang = ((k / Math.max(1, row.crowd - 1)) - 0.5) * 2.3 + (hash(k * 7.7) - 0.5) * 0.25;
      const x = cx + Math.sin(ang) * ring * 1.3;
      const z = cz - 1.2 - Math.cos(ang) * ring;
      const yaw = cm.turn === 'back' ? 180 : (Math.atan2(cx - x, cz + 1 - z) * 180) / Math.PI;
      out.push({ name: `crowd${k}`, p, x, z, yaw, layers: [{ move: cm.move, time: t * (0.9 + hash(k) * 0.2) + hash(k * 9.1) * 3, weight: 1 }] });
    }
  }
  return out;
}

// ── Camera ─────────────────────────────────────────────────────────────────
interface Cam {
  pos: THREE.Vector3;
  at: THREE.Vector3;
  fov: number;
  roll: number;
  dof: boolean;
}

const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** How far back a camera with this (vertical) field of view stands so a row of people this wide fits across a 9:16 frame. */
const fitDist = (width: number, fov: number): number => width / 2 / (Math.tan(((fov * D) / 2)) * (W / H));

function camOf(row: Row, i: number, actors: Actor[], through: number, t: number): Cam {
  const set = row.set;
  const [cx0, cz0] = set.center;
  const named = actors.filter((a) => !a.name.startsWith('crowd'));
  const a0 = named[0];
  const head = a0 ? boneWorld(a0.p, 'Head') : v3(cx0, 1.6, cz0);
  const hh = head.y;
  const n = named.length;
  const cx = n ? named.reduce((s, a) => s + a.x, 0) / n : cx0;
  const cz = n ? named.reduce((s, a) => s + a.z, 0) / n : cz0;
  const spread = n > 1 ? Math.max(...named.map((a) => Math.hypot(a.x - cx, a.z - cz))) : 0;
  let orbit = (hash(i * 3.7 + 0.4) > 0.5 ? 1 : -1) * (6 + 22 * hash(i * 1.7 + 2));
  let at: THREE.Vector3;
  let dist: number;
  let camY: number;
  let fov: number;
  let pos: THREE.Vector3 | null = null;
  let dof = false;
  switch (row.shot) {
    case 'close':
      at = v3(head.x, hh + 0.02, head.z);
      dist = 1.25;
      camY = hh + 0.04;
      fov = 30;
      dof = true;
      break;
    case 'mid':
      at = n > 1 ? v3(cx, hh - 0.35, cz) : v3(head.x, hh - 0.32, head.z);
      dist = n > 1 ? Math.max(3.1, fitDist(spread * 2 + 0.9, 36)) : 2.3;
      camY = hh - 0.1;
      fov = 36;
      dof = true;
      break;
    case 'full':
      at = v3(cx, 1.05, cz);
      dist = Math.max(5.4, fitDist(spread * 2 + 1.2, 40));
      camY = 1.75;
      fov = 40;
      break;
    case 'low':
      at = v3(head.x, hh + 0.15, head.z);
      dist = 2.6;
      camY = 0.32;
      fov = 52;
      dof = true;
      break;
    case 'high':
      at = v3(cx, 0.6, cz - 1);
      dist = 8 + spread;
      camY = 9.5 + spread;
      fov = 44;
      break;
    case 'over': {
      const b = named[1];
      const bh = boneWorld(b.p, 'Head');
      const dx = bh.x - head.x;
      const dz = bh.z - head.z;
      const len = Math.hypot(dx, dz) || 1;
      const side = i % 2 ? 1 : -1;
      pos = v3(head.x - (dx / len) * 1.6 + (dz / len) * 0.75 * side, hh + 0.25, head.z - (dz / len) * 1.6 - (dx / len) * 0.75 * side);
      at = v3(bh.x, bh.y - 0.05, bh.z);
      dist = 1;
      camY = pos.y;
      fov = 34;
      dof = true;
      break;
    }
    case 'orbit':
      at = v3(cx, hh - 0.4, cz);
      dist = Math.max(3.2, fitDist(spread * 2 + 0.9, 38));
      camY = hh + 0.2;
      fov = 38;
      orbit = -35 + 70 * through;
      dof = true;
      break;
    case 'follow': {
      // Beside them as they walk, a step ahead.
      const dir = Math.sin(a0.yaw * D) || 0.0001;
      at = v3(a0.x + dir * 0.6, hh - 0.4, a0.z);
      pos = v3(a0.x + dir * 2.2, hh + 0.05, a0.z + 3.4);
      dist = 1;
      camY = pos.y;
      fov = 40;
      dof = true;
      break;
    }
    default: {
      // wide: the whole place, the people small in it.
      at = v3(cx * 0.5 + cx0 * 0.5, 2.2, cz0 - 3.5);
      dist = set.wide;
      camY = 3.4;
      fov = 48;
    }
  }
  if (!pos) pos = v3(at.x + Math.sin(orbit * D) * dist, camY, at.z + Math.cos(orbit * D) * dist);
  // The move in: one steady speed from the first frame to the cut.
  const p = row.still ? 0.02 : row.push ? 0.28 : 0.08 + 0.1 * hash(i * 2.3 + 0.9);
  const k = 1 + p / 2 - p * through;
  pos = at.clone().add(pos.clone().sub(at).multiplyScalar(k));
  // A little handheld drift so nothing is ever dead still.
  pos.x += Math.sin(t * 0.7 + i) * 0.03;
  pos.y += Math.sin(t * 0.9 + i * 2) * 0.02;
  if (pos.y < 0.2) pos.y = 0.2;
  const rolls = row.roll || (!row.still && hash(i * 3.3 + 5) < 0.2);
  const roll = rolls ? (hash(i * 5.1) > 0.5 ? 1 : -1) * (1.5 + 2.5 * hash(i * 9.7)) * (through - 0.5) * 2 : 0;
  return { pos, at, fov, roll, dof: row.dof ?? dof };
}

// ── Heads on screen (for bubbles and marks) ────────────────────────────────
interface Head {
  x: number;
  y: number;
  top: number;
  r: number;
}
const proj = new THREE.Vector3();
function headOnScreen(st: Stage, a: Actor): Head {
  const h = boneWorld(a.p, 'Head');
  proj.copy(h).project(st.camera);
  const x = (proj.x + 1) / 2;
  const y = (1 - proj.y) / 2;
  proj.copy(h).add(new THREE.Vector3(0, 0.22 * a.p.look.scale, 0)).project(st.camera);
  const top = (1 - proj.y) / 2;
  return { x, y, top, r: Math.max(0.01, y - top) };
}

/** Moves that need something to sit on: a stool appears under them. */
const SEATED = new Set<string>(['sit', 'sittalk']);
const seats: THREE.Object3D[] = [];

// ── Loading ────────────────────────────────────────────────────────────────
/** Every file a scene reel needs (sets' kits, skies, people). */
function filesOf(f: Fields): { gltfs: string[]; skies: SceneLight[] } {
  const beats = storyBeats(f);
  const all = rowsOf(beats, f);
  const cast = sceneCast(rows(f, 'cast'), str(f, 'cast_seed'));
  const seed = str(f, 'cast_seed');
  const gl = new Set<string>();
  const skies = new Set<SceneLight>();
  for (const r of all) {
    for (const k of setKits(r.set)) gl.add(KIT_FILE(k));
    for (const m of setModels(r.set)) gl.add(m);
    if (r.who.roles.some((x) => SEATED.has(x.move))) gl.add(KIT_FILE('props'));
    if (!r.set.studio) skies.add(r.light);
    for (const role of r.who.roles) for (const file of lookFiles(lookFor(role.name, cast, seed, r.set))) gl.add(file);
    if (r.who.crowd) for (let k = 0; k < r.crowd; k++) for (const file of lookFiles(lookFor(`crowd${k}`, new Map(), seed, r.set))) gl.add(file);
  }
  return { gltfs: [...gl], skies: [...skies] };
}

registerPreloader(async (fields, onLoad) => {
  if (fields.toon !== 'scene') return;
  const { gltfs, skies } = filesOf(fields);
  const off = onLoad ? onAssetLoad(onLoad) : null;
  try {
    await Promise.all([...gltfs.map(gltfReady), ...skies.flatMap((s) => [hdrReady(SKY_FILES(s)[0]), pictureReady(SKY_FILES(s)[1])])]);
  } finally {
    off?.();
  }
});

function loadingCard(ctx: Ctx): void {
  ctx.fillStyle = '#101216';
  ctx.fillRect(0, 0, W, H);
  font(ctx, 46, 700, FONT.sans);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.textAlign = 'center';
  ctx.fillText('Loading the 3D scene...', W / 2, H / 2);
}

// ── A frame ────────────────────────────────────────────────────────────────
const builtSets = new Map<string, THREE.Group>();
let shownSet = '';

function showSet(st: Stage, def: SetDef): boolean {
  let g = builtSets.get(def.id);
  if (!g) {
    const made = buildSet(def);
    if (!made) return false;
    builtSets.set(def.id, (g = made));
  }
  if (shownSet !== def.id || !st.world.children.includes(g)) {
    st.world.clear();
    st.world.add(g);
    shownSet = def.id;
  }
  return true;
}

/** Drop built sets made with an older user set (the Studio saved a change). */
export function forgetSet(id: string): void {
  builtSets.delete(id);
  if (shownSet === id) shownSet = '';
}

function draw(ctx: Ctx, env: Env): void {
  const beats = storyBeats(env.fields);
  if (!beats.length) return;
  const t = Math.min(env.t, env.timing.body - 0.001);
  const i = Math.max(0, beats.findIndex((x) => t >= x.start && t < x.start + x.dur));
  const b = beats[i];
  const local = t - b.start;
  const all = rowsOf(beats, env.fields);
  const row = all[i];
  const hl = str(env.fields, 'highlight');
  const hi = HIGHLIGHTS[hl] ?? (hl === 'accent' ? env.accent[1] : HIGHLIGHTS.yellow);
  const through = clamp01(local / b.dur);
  const view = fxView(b, local);
  ctx.save();
  if (fxMoves(view)) applyView(ctx, view);

  const capMode = str(env.fields, 'captions') || 'one';
  const top = (): void => {
    bigWord(ctx, b.a, local, 520, hi);
    if (capMode === 'one') oneWord(ctx, env, b, local, hi);
    else if (capMode !== 'off') captions(ctx, env, b, local, Math.round(H * 0.69), hi);
    ctx.restore();
    fxPost(ctx, b, local);
    markLightFrame(false);
  };

  if (row.insert) {
    drawInsert(ctx, row.insert, (row.light === 'night' ? 'night' : row.light === 'overcast' ? 'rain' : row.light === 'sunset' ? 'sunset' : 'day') as TownMood, through, i);
    top();
    return;
  }

  const st = getStage(perfNow().fast3d);
  if (!showSet(st, row.set)) {
    loadingCard(ctx);
    top();
    return;
  }
  setLight(st, row.light, { studio: row.set.studio, yaw: row.set.skyYaw, lamp: [row.set.center[0] + 1.5, 3.2, row.set.center[1] + 2.5] });
  const cast = sceneCast(rows(env.fields, 'cast'), str(env.fields, 'cast_seed'));
  const actors = standing(beats, all, i, t, cast, str(env.fields, 'cast_seed'));
  if (!actors) {
    loadingCard(ctx);
    top();
    return;
  }
  st.cast.clear();
  for (const a of actors) {
    a.p.root.position.set(a.x, 0, a.z);
    a.p.root.rotation.y = a.yaw * D;
    st.cast.add(a.p.root);
    posePerson(a.p, a.layers);
  }
  // A stool under whoever sits, a hand's width behind where they stand.
  let seat = 0;
  for (const a of actors) {
    if (!SEATED.has(a.layers[0].move) || a.layers[0].weight < 0.5) continue;
    const stool = (seats[seat] ??= piece('props', 'Stool')!);
    if (!stool) break;
    seat++;
    const back = 0.12 * a.p.look.scale;
    stool.position.set(a.x - Math.sin(a.yaw * D) * back, 0, a.z - Math.cos(a.yaw * D) * back);
    stool.rotation.y = a.yaw * D;
    stool.scale.setScalar(a.p.look.scale);
    st.cast.add(stool);
  }
  const cam = camOf(row, i, actors, through, t);
  // The shared kit (2026-12-12): grass sways, water moves and reflects the hour, and what floats in the air.
  setWind(t, row.light === 'overcast' ? 1.8 : 1);
  const SL = SKY_LOOKS[row.light === 'night' ? 'night' : row.light === 'sunset' ? 'sunset' : row.light === 'dawn' ? 'dawn' : row.light === 'overcast' ? 'overcast' : 'day'];
  setWaterFrame(t, { skyTop: SL.mid, skyLow: SL.low, sunDir: SL.sunDir, sun: SL.sun, dim: row.light === 'night' ? 0.3 : 1 });
  const green = /^#?[0-9a-f]{6}$/i.test(row.set.ground.color) && new THREE.Color(row.set.ground.color).getHSL({ h: 0, s: 0, l: 0 }).h * 360 > 65;
  const wantAir = row.set.studio || row.set.cyc ? [] : airFor({ light: row.light, place: green ? (row.set.id === 'forest' ? 'forest' : 'nature') : 'town' });
  for (const [kind, a] of sceneAir) a.mesh.visible = wantAir.includes(kind);
  for (const kind of wantAir) {
    let a = sceneAir.get(kind);
    if (!a) {
      a = makeAir(kind, { scale: 1.8, seed: 5 });
      sceneAir.set(kind, a);
    }
    if (a.mesh.parent !== st.scene) st.scene.add(a.mesh);
    a.mesh.visible = true;
    a.update(t, SCENE_AT.set(row.set.center[0], 0, row.set.center[1]));
  }
  const out = renderFrame(st, cam, { grade: row.grade, mono: row.mono, red: row.red, t, bloom: row.light === 'night' ? 0.4 : 0.22 });
  ctx.drawImage(out, 0, 0, SW, SH, 0, 0, W, H);
  // Darker towards the bottom, where the platform's own text sits.
  const g = ctx.createLinearGradient(0, H * 0.74, 0, H);
  g.addColorStop(0, 'rgba(6,6,10,0)');
  g.addColorStop(1, 'rgba(6,6,10,0.4)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.74, W, H * 0.26);

  // What floats over heads.
  const named = actors.filter((a) => !a.name.startsWith('crowd'));
  named.forEach((a, k) => {
    const head = headOnScreen(st, a);
    if (head.x < 0.04 || head.x > 0.96 || head.y < 0.02 || head.y > 0.98) return;
    const mine = row.props.filter((p) => p.who === a.name || p.who === 'all' || (!p.who && k === 0));
    const over = mine.find((p) => p.kind === 'over');
    const said = mine.find((p) => p.kind === 'bubble' && p.who !== 'all');
    const thought = mine.find((p) => p.kind === 'think' && p.who !== 'all');
    if (said) bubble(ctx, said.value, head, false, local, 250);
    else if (thought) bubble(ctx, thought.value, head, true, local, 250);
    else if (over) overHead(ctx, over.value, head, hi);
    if (mine.some((p) => p.kind === 'question' && p.who !== 'all')) mark(ctx, '?', head, local, t, hi);
    if (mine.some((p) => p.kind === 'exclaim' && p.who !== 'all')) mark(ctx, '!', head, local, t, hi);
  });
  top();
}

registerPreset('scene', draw);
