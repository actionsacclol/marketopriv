import { num, rows, storyBeats, str, type StoryBeat } from '@shared/presets';
import type { Fields } from '@shared/types';
import {
  TOWN_SHOTS, TOWN_FORMS, TOWN_CROWD_MAX, type TownForm,
  isTownMood,
  isTownPlace,
  townAutoLook,
  townCast,
  townLook,
  townProps,
  townWho,
  type TownLook,
  type TownMood,
  type TownMove,
  type TownObject,
  type TownPlace,
  type TownProp,
  type TownShot,
  TOWN_INSERTS,
  TOWN_OBJECTS,
  type TownThing,
  type TownWho,
} from '@shared/town';
import { mouthAt } from '../char3d';
import { WORLD_ENV } from '../townWorlds';
import { thingHead } from '../townThings';
import { THING_HEIGHT, TOWN_LOCAL_POOL, TOWN_SPOT, type TownLocal, renderTown, townCrowdReach, townIndoor, type TownActor, type TownCam, type TownFrame, type TownHead } from '../town3d';
import { applyView, fxMoves, fxPost, fxView } from './fx';
import { bigWord, bubble, mark } from './blox';
import { captions, wordTimesOf } from './narrated';
import { FONT, H, W, clamp01, easeOut, font, lerp, markLightFrame, prog, registerPreset, wrap, type Ctx, type Env } from '../engine';

// "In this town": a narrated story told with our own blocky people in one small town (town3d.ts). One row is one
// sentence and one shot. This file reads the rows (shared/town.ts), stands everyone where they belong, picks the
// camera (it never stops moving, it cuts on every row, and it never takes the same kind of shot twice in a row),
// and draws what sits on top: the one-word captions, the big word, what floats over heads.

type V3 = [number, number, number];
const D = Math.PI / 180;
const HIGHLIGHTS: Record<string, string> = { yellow: '#FDE047', green: '#4ADE80', orange: '#FB923C', red: '#F87171', cyan: '#67E8F9', white: '#FFFFFF' };
const SPEED: Partial<Record<TownMove, number>> = { walk: 1.7, run: 3.9 };
const hash = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

interface Row {
  place: TownPlace;
  mood: TownMood;
  who: TownWho;
  props: TownProp[];
  shot: TownShot;
  crowdN: number;
  form: TownForm;
  /** A cut-in that takes the whole picture for this row. */
  insert: TownProp | null;
  grade: '' | 'red' | 'gray';
  still: boolean;
  /** Nobody else around: the place without the people who belong to it. */
  alone: boolean;
  push: boolean;
  roll: boolean;
}

const tagOf = (b: StoryBeat, name: string): string => {
  const hit = b.tags.find((t) => t.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : '';
};

let memo: { key: string; rows: Row[] } | null = null;

/** What every row shows: the place and the light carry on from row to row, and each row gets its shot. */
function rowsOf(beats: StoryBeat[], f: Fields): Row[] {
  const key = `${str(f, 'beats')}\u0001${str(f, 'set')}\u0001${str(f, 'time')}`;
  if (memo && memo.key === key && memo.rows.length === beats.length) return memo.rows;
  let place: TownPlace = isTownPlace(str(f, 'set')) ? (str(f, 'set') as TownPlace) : 'street';
  let mood: TownMood = isTownMood(str(f, 'time')) ? (str(f, 'time') as TownMood) : 'day';
  let crowdN = 12;
  let form: TownForm = 'fan';
  let last: TownShot | '' = '';
  let alone = false;
  // From the script itself, so two stories do not get the same run of shots.
  const salt = (str(f, 'beats').length % 97) * 0.37;
  const out = beats.map((b, i) => {
    const before = place;
    const set = tagOf(b, 'set');
    if (isTownPlace(set)) place = set;
    for (const t of b.tags) if (isTownMood(t)) mood = t;
    // alone empties the place from this row on, people brings them back.
    if (b.tags.includes('alone')) alone = true;
    else if (b.tags.includes('people')) alone = false;
    const c = Number(tagOf(b, 'crowd'));
    if (c > 0) crowdN = Math.min(TOWN_CROWD_MAX, c);
    const fm = tagOf(b, 'form') as TownForm;
    if ((TOWN_FORMS as readonly string[]).includes(fm)) form = fm;
    const who = townWho(b.visual);
    const m = who.roles.length;
    const walking = m > 0 && !!SPEED[who.roles[0].move];
    const asked = tagOf(b, 'shot') as TownShot;
    let shot: TownShot;
    if ((TOWN_SHOTS as readonly string[]).includes(asked)) shot = asked;
    else if (!m) shot = who.it ? 'it' : 'wide';
    else if (i === 0) shot = 'mid';
    else if (place !== before) shot = who.crowd ? 'wide' : 'full';
    else {
      // Mostly the place with its people in it (full, wide, from above), a face only now and then: what the videos that
      // travel do (about half wide or full, a third medium, a tenth close).
      const pool: TownShot[] = who.it ? ['it', 'low', 'face', 'over', 'mid', 'close', 'it'] : m >= 2 ? ['mid', 'full', 'over', 'wide', 'mid', 'high', 'full', 'close', 'mid', 'wide'] : ['mid', 'full', 'wide', 'mid', 'high', 'full', 'close', 'mid', 'wide', 'low'];
      let k = Math.floor(hash(i * 7.3 + 1.1 + salt) * pool.length);
      if (pool[k] === last) k = (k + 1) % pool.length;
      shot = pool[k];
      if (walking && (shot === 'close' || shot === 'low' || shot === 'high')) shot = last === 'full' ? 'wide' : 'full';
      if (who.crowd && shot === 'close' && last !== 'wide') shot = 'wide';
    }
    if (shot === 'over' && m < 2 && !who.it) shot = last === 'mid' ? 'close' : 'mid';
    if (shot === 'it' && !who.it) shot = 'wide';
    if (shot === 'face' && !who.it) shot = m ? 'close' : 'wide';
    last = shot;
    const props = townProps(b.b);
    const insert = props.find((p) => (TOWN_INSERTS as readonly string[]).includes(p.kind) && p.value) ?? null;
    const grade: Row['grade'] = b.tags.includes('grade=red') ? 'red' : b.tags.includes('grade=gray') ? 'gray' : '';
    return { place, mood, who, props, insert, grade, shot, crowdN, form, still: b.tags.includes('still'), alone, push: b.tags.includes('push'), roll: b.tags.includes('roll') };
  });
  memo = { key, rows: out };
  return out;
}

// ── The people who belong to a place ────────────────────────────────────────
// A street with only the hero in it reads as a dead set: every outdoor place has a few of the townsfolk in it, behind
// and beside the story (never in front of it), doing what the place is for. Not at night or in the rain, not with the
// creature, not when the town itself is in the shot, and not from a row that says alone.
interface LocalSpec { at: [number, number]; yaw?: number; move: TownMove; held?: TownActor['held']; walk?: 1 | -1 }
const WALK_A: LocalSpec = { at: [0, -6.8], move: 'walk', walk: 1 };
const WALK_B: LocalSpec = { at: [9, -8.8], move: 'walk', walk: -1 };
const PAIR: LocalSpec[] = [{ at: [-3.2, -4.8], yaw: 70, move: 'talk' }, { at: [-2, -4.4], yaw: -75, move: 'idle' }];
const LOCALS: Partial<Record<TownPlace, LocalSpec[]>> = {
  // The street and the shops have houses right behind the pavement: their people stand along it.
  street: [{ at: [-3.7, -0.8], yaw: 75, move: 'talk' }, { at: [-2.5, -0.5], yaw: -80, move: 'idle' }, { at: [4.3, -0.7], yaw: -20, move: 'phone' }],
  square: [WALK_A, ...PAIR, { at: [3.2, -4], yaw: -24, move: 'phone' }, WALK_B],
  shops: [{ at: [-3.7, -1.4], yaw: 165, move: 'idle', held: 'bag' }, { at: [3.7, -1.3], yaw: -25, move: 'carry', held: 'bread' }, { at: [-6.7, -1.2], yaw: 70, move: 'talk' }, { at: [-5.5, -1], yaw: -80, move: 'idle' }],
  school: [{ at: [-3.2, -4.9], yaw: 64, move: 'jump' }, { at: [-2, -4.4], yaw: -72, move: 'laugh' }, { at: [3.1, -4.2], yaw: -30, move: 'idle', held: 'book' }],
  park: [{ at: [3.3, -4.6], yaw: -28, move: 'sit' }, WALK_A, { at: [-3.1, -5], yaw: 36, move: 'idle', held: 'balloon' }],
  hill: [{ at: [3.4, -5.2], yaw: -32, move: 'sit' }],
  farm: [{ at: [3.2, -4.6], yaw: -40, move: 'carry', held: 'bucket' }, WALK_B],
  road: [WALK_B],
  graveyard: [{ at: [-3.2, -4.8], yaw: 160, move: 'kneel', held: 'flower' }],
  castle: [{ at: [-4.6, -9.4], yaw: 0, move: 'idle', held: 'sword' }, { at: [4.6, -9.4], yaw: 0, move: 'idle', held: 'sword' }, WALK_A],
  shore: [{ at: [3.3, -5], yaw: 170, move: 'idle', held: 'bucket' }, WALK_A],
  island: [{ at: [-3.2, -4.8], yaw: 40, move: 'sit' }],
  seabed: [WALK_A, ...PAIR],
  desert: [WALK_B],
  ice: [{ at: [3.3, -4.8], yaw: -30, move: 'sit' }, WALK_A],
  cave: [{ at: [-3.1, -4.8], yaw: 110, move: 'carry', held: 'shovel' }],
};

function localsOf(row: Row, t: number, taken: Array<{ x: number; z: number }>): TownLocal[] {
  const specs = LOCALS[row.place];
  if (!specs || row.alone || row.who.crowd || row.who.it || row.insert || row.mood === 'night' || row.mood === 'rain') return [];
  const base = TOWN_SPOT[row.place];
  // Each place has its own regulars.
  const first = Math.floor(hash(row.place.length * 3.1 + row.place.charCodeAt(0)) * TOWN_LOCAL_POOL);
  const out: TownLocal[] = [];
  specs.forEach((sp, j) => {
    let x = base.x + sp.at[0];
    const z = base.z + sp.at[1];
    let yaw = sp.yaw ?? 0;
    if (sp.walk) {
      // Along the place and round again, on the clock of the whole video, so a cut does not move them.
      const along = (((t * 1.25 + hash(first + j * 5.3) * 30) % 30) + 30) % 30;
      x = base.x + sp.walk * (along - 15);
      yaw = sp.walk * 90;
    }
    if (taken.some((p) => Math.hypot(p.x - x, p.z - z) < 1.7)) return;
    out.push({ k: first + j * 3, x, z, yaw, move: sp.move, held: sp.held ?? '' });
  });
  return out;
}

/** Where the people of a shot stand, from the place's spot (the first one is who the camera is on). */
function spots(m: number, i: number): Array<{ x: number; z: number; yaw: number }> {
  if (m <= 1) return [{ x: 0, z: 0, yaw: i % 2 ? 9 : -9 }];
  if (m === 2) return [{ x: -0.85, z: 0.1, yaw: 26 }, { x: 0.95, z: -0.15, yaw: -34 }];
  if (m === 3) return [{ x: -1.2, z: 0.15, yaw: 30 }, { x: 0.35, z: -0.5, yaw: -8 }, { x: 1.6, z: 0, yaw: -36 }];
  const out = [{ x: 0, z: 0.5, yaw: 0 }];
  for (let k = 1; k < m; k++) {
    const ang = (k / m - 0.5) * 2.3;
    const x = Math.sin(ang) * 2.4;
    const z = -Math.cos(ang) * 1.5 - 0.3;
    out.push({ x, z, yaw: (Math.atan2(-x, 0.5 - z) * 180) / Math.PI });
  }
  return out;
}

const samePart = (row: Row, place: TownPlace, name: string, move: TownMove, turn: string): boolean => row.place === place && row.who.roles.some((r) => r.name === name && r.move === move && r.turn === turn);

interface Standing {
  actors: TownActor[];
  crowd: TownFrame['crowd'];
  thing: TownFrame['thing'];
  objects: TownFrame['objects'];
  locals: TownLocal[];
}

function standing(beats: StoryBeat[], all: Row[], i: number, t: number, cast: Map<string, TownLook>, seed: string, thingKind: Exclude<TownThing, 'none'>): Standing {
  const row = all[i];
  const b = beats[i];
  const base = TOWN_SPOT[row.place];
  const local = t - b.start;
  const m = row.who.roles.length;
  const sp = spots(m, i);
  const voiced = b.voDur > 0;
  const env = WORLD_ENV[row.place] ?? {};
  const pullers = { left: 0, right: 0 };
  const actors = row.who.roles.map((r, k): TownActor => {
    const look = cast.get(r.name) ?? townLook('', townAutoLook(r.name, seed));
    let j = i;
    while (j > 0 && samePart(all[j - 1], row.place, r.name, r.move, r.turn)) j--;
    let e = i;
    while (e < all.length - 1 && samePart(all[e + 1], row.place, r.name, r.move, r.turn)) e++;
    const since = t - beats[j].start;
    const before = j > 0 && all[j - 1].place === row.place ? all[j - 1].who.roles.find((x) => x.name === r.name) : undefined;
    let x = base.x + sp[k].x;
    let z = base.z + sp[k].z;
    let yaw = r.turn === 'back' ? 180 + (k ? -14 : 12) : r.turn === 'left' ? -80 : r.turn === 'right' ? 80 : r.move === 'lookback' ? sp[k].yaw - 105 : sp[k].yaw;
    const v = SPEED[r.move];
    if (v) {
      const total = beats[e].start + beats[e].dur - beats[j].start;
      const speed = v * look.scale;
      // Away from the camera they end where they belong; across the frame they pass through it.
      if (r.turn === 'back') z -= speed * (since - total);
      else x += (r.turn === 'left' ? -1 : 1) * speed * (since - total / 2);
      yaw = r.turn === 'back' ? 180 : r.turn === 'left' ? -72 : 72;
    }
    let lift = 0;
    // Up the wall behind the place, hand over hand (from the row they start on, and they stay up there).
    if (r.move === 'climb' && env.climb) {
      x = base.x + env.climb.x + (k - (m - 1) / 2) * 1.5 + (m === 1 ? (i % 2 ? 1.6 : -1.6) : 0);
      z = base.z + env.climb.z + 0.36;
      lift = Math.min(env.climb.top - 1.3, 0.3 + since * 0.55);
      yaw = r.turn === 'front' ? 0 : 180;
    }
    // On a rope: in a line, each team on the side it pulls towards, facing the other.
    if (r.move === 'pull') {
      const side = r.turn === 'left' ? 1 : -1;
      const nth = side > 0 ? pullers.left++ : pullers.right++;
      x = base.x + side * (1.5 + nth * 1.1);
      z = base.z;
      yaw = side > 0 ? -90 : 90;
    }
    // Asleep in the bedroom is asleep in the bed, head on the pillow.
    if (r.move === 'sleep' && row.place === 'bedroom' && k === 0) {
      x = base.x - 4.4 - 1.2 * look.scale;
      z = base.z - 3.5 + 1.8 * look.scale;
      yaw = -90;
      lift = 0.78;
    }
    const talk = r.move === 'talk' ? (voiced ? mouthAt(b.say, local, b.voStart, b.voDur) : mouthAt(b.headline, local, 0.1, Math.max(0.4, b.dur - 0.3))) : 0;
    return { id: r.name, look, move: r.move, local: since, from: before ? before.move : null, fromLocal: j > 0 ? t - beats[j - 1].start : 0, blend: prog(since, 0, 0.24), talk, x, z, y: lift, yaw, face: r.face, held: r.held };
  });

  // The creature stands behind them (the giant far off, over the roofs), turned to the one in front.
  let thing: TownFrame['thing'] = null;
  if (row.who.it) {
    let j = i;
    while (j > 0 && all[j - 1].place === row.place && all[j - 1].who.it === row.who.it) j--;
    let e = i;
    while (e < all.length - 1 && all[e + 1].place === row.place && all[e + 1].who.it === row.who.it) e++;
    const far = thingKind === 'giant' && !townIndoor(row.place);
    const since = t - beats[j].start;
    // The giant stands behind the houses, where a low roof lets it show from the chest up.
    const x = far ? (row.place === 'street' || row.place === 'home' ? 10.5 : base.x + (env.farX ?? 7)) : base.x + 1.1;
    let z = far ? TOWN_SPOT[row.place === 'home' ? 'street' : row.place].z + (env.farZ ?? -30) : base.z + (townIndoor(row.place) ? -3.5 : -4.6);
    if (row.who.it === 'walk') z += Math.min(far ? 8 : 2.2, since * (far ? 1.6 : 0.55));
    const fx = actors[0]?.x ?? base.x;
    const fz = actors[0]?.z ?? base.z + 3;
    thing = { kind: thingKind, move: row.who.it, local: since, dur: beats[e].start + beats[e].dur - beats[j].start, x, z, yaw: (Math.atan2(fx - x, fz - z) * 180) / Math.PI, y: far ? -(env.farSink ?? 0) : 0 };
  }
  // Over the shoulder: the one in front turns to what the camera looks at.
  if (row.shot === 'over' && actors[0] && !row.who.roles[0].turn && !SPEED[row.who.roles[0].move]) {
    const to = actors[1] ?? thing;
    if (to) actors[0].yaw = (Math.atan2(to.x - actors[0].x, to.z - actors[0].z) * 180) / Math.PI;
  }

  // How long the crowd has been at what it does (climbers get higher with it).
  let cj = i;
  while (cj > 0 && all[cj - 1].place === row.place && all[cj - 1].who.crowd?.move === row.who.crowd?.move) cj--;
  const crowd = row.who.crowd ? { n: row.crowdN, form: row.form, turn: row.who.crowd.turn, move: row.who.crowd.move, face: row.who.crowd.face, held: row.who.crowd.held, x: base.x, z: base.z + 0.2, seed: row.place.length * 3, local: t - beats[cj].start, climb: env.climb } : null;
  const SLOTS: Array<[number, number]> = [[2.1, -1.2], [-2.7, -1.7], [4, -2.9]];
  let slot = 0;
  // Reaching for or peeking at something: it stands right beside them, so they are seen side on, not from behind.
  const lead = row.who.roles[0];
  const beside = !!lead && !lead.turn && !!actors[0] && (lead.move === 'reach' || lead.move === 'peek');
  const objects: TownFrame['objects'] = [];
  for (const p of row.props) {
    if (!(TOWN_OBJECTS as readonly string[]).includes(p.kind)) continue;
    if (objects.some((o) => o.kind === p.kind)) continue;
    const kind = p.kind as TownObject;
    if (kind === 'stage') objects.push({ kind, text: p.value, x: base.x, z: base.z - 3.4 });
    // The rope runs through the hands of whoever pulls on it.
    else if (kind === 'rope') objects.push({ kind, text: '', x: base.x, z: base.z + 0.3 });
    else if (kind === 'tent' || kind === 'cage' || kind === 'boat') {
      const [dx, dz] = SLOTS[Math.min(slot++, SLOTS.length - 1)];
      const out = townIndoor(row.place) ? 1 : 1.5;
      objects.push({ kind, text: '', x: base.x + dx * out, z: base.z + dz - (out > 1 ? 1.6 : 0.4) });
    }
    else if (beside && !slot) {
      slot++;
      objects.push({ kind, text: p.value, x: actors[0].x + (kind === 'statue' || kind === 'well' ? 1.9 : 1.45), z: actors[0].z + 0.1 });
    } else {
      const [dx, dz] = SLOTS[Math.min(slot++, SLOTS.length - 1)];
      objects.push({ kind, text: p.value, x: base.x + dx, z: base.z + dz - (kind === 'well' || kind === 'statue' ? 0.9 : 0) });
    }
  }
  const first = objects.find((o) => o.kind !== 'stage');
  if (beside && first) actors[0].yaw = (Math.atan2(first.x - actors[0].x, first.z - actors[0].z) * 180) / Math.PI;
  const locals = localsOf(row, t, [...actors, ...objects, ...(thing ? [thing] : [])]);
  return { actors, crowd, thing, objects, locals };
}

/** The camera of a row. It starts a little far and moves in at one steady speed until the cut. */
function camOf(row: Row, i: number, st: Standing, through: number): TownCam {
  const base = TOWN_SPOT[row.place];
  const indoor = townIndoor(row.place);
  const a0 = st.actors[0];
  const k0 = a0 ? a0.look.scale : 1;
  // Sitting, kneeling and crouching bring the head down.
  const down = a0 ? (a0.move === 'sit' || a0.move === 'type' ? 0.36 : a0.move === 'kneel' ? 0.6 : a0.move === 'cower' ? 0.55 : 0) * k0 : 0;
  const hh = 1.86 * k0 + (k0 < 0.9 ? 0.06 : 0) - down;
  // Nobody in the shot: the camera is on the first thing standing there, or on the place itself.
  const thing0 = st.objects.find((o) => o.kind !== 'stage');
  const F: [number, number] = a0 ? [a0.x, a0.z] : thing0 ? [thing0.x, thing0.z] : [base.x, base.z];
  const n = st.actors.length;
  // Only the crowd in the shot: the camera is on the middle of it.
  const mob = !n && st.crowd ? st.crowd : null;
  const tight = indoor || row.place === 'home';
  const reach = st.crowd ? townCrowdReach(Math.min(tight ? 24 : 60, st.crowd.n), tight ? 'fan' : (st.crowd.form ?? 'fan')) : null;
  // A whole town, or a crowd standing in a formation: wide and high shots take all of it in.
  const big = !!st.crowd && !!reach && !tight && (st.crowd.n > 24 || (st.crowd.form ?? 'fan') !== 'fan');
  if (mob && reach) {
    F[0] = mob.x;
    F[1] = mob.z - reach.back;
  }
  const cx = n ? st.actors.reduce((s, a) => s + a.x, 0) / n : F[0];
  const cz = n ? st.actors.reduce((s, a) => s + a.z, 0) / n : F[1];
  const spread = n > 1 ? Math.max(...st.actors.map((a) => Math.hypot(a.x - cx, a.z - cz))) : mob && reach ? reach.r : 0;
  const th = st.thing;
  // What shows of the creature (less when it stands in the sea or in a chasm).
  const thH = th ? THING_HEIGHT[th.kind] + (th.y ?? 0) : 0;
  const env = WORLD_ENV[row.place] ?? {};
  // Someone on the wall: the camera goes up with them.
  const up = a0 && a0.move === 'climb' ? (a0.y ?? 0) : 0;

  let at: V3;
  let dist: number;
  let camY: number;
  let fov: number;
  let fy: number;
  let pos: V3 | null = null;
  let orbit = (hash(i * 3.7 + 0.4) > 0.5 ? 1 : -1) * (7 + 19 * hash(i * 1.7 + 2));
  switch (row.shot) {
    case 'close':
      at = [F[0], hh - 0.04, F[1]];
      dist = 2.05 * (0.75 + 0.25 * k0);
      camY = hh + 0.04;
      fov = 44;
      fy = 0.4;
      break;
    case 'full':
      at = [cx, 1.0 * k0, cz];
      dist = 6 + spread * 1.2;
      // Over their heads, looking down a little: the place and whoever is in it stay in the picture.
      camY = indoor ? 2.1 : 2.9;
      fov = 56;
      fy = 0.5;
      break;
    case 'wide':
      at = [base.x + (cx - base.x) * 0.6, indoor ? 1.6 : 1.9, base.z - (indoor ? 1.2 : 2.2) - (big && reach ? reach.back * 0.35 : 0)];
      dist = indoor ? 8.4 : 12.5 + (st.crowd ? 2.5 : 0) + (big && reach ? Math.min(6, reach.r * 0.55) : 0);
      camY = indoor ? 2.5 : 4.1 + (big && reach ? Math.min(3.2, reach.r * 0.4) : 0);
      fov = indoor ? 54 : 56;
      fy = 0.47;
      break;
    case 'low':
      at = th ? [F[0] * 0.45 + th.x * 0.55, Math.max(hh + 0.25, thH * 0.52), F[1] * 0.45 + th.z * 0.55] : [F[0], hh + 0.2, F[1]];
      // With the creature: from the ground in front of the one it stands over.
      if (th) pos = [F[0] + (i % 2 ? 1.5 : -1.5), 0.3, F[1] + 3.4];
      dist = 2.5;
      camY = 0.32;
      fov = th ? 64 : 58;
      fy = th ? 0.5 : 0.44;
      break;
    case 'high':
      at = big && reach && st.crowd ? [st.crowd.x, 0.9, st.crowd.z - reach.back] : [cx, 0.9, cz];
      dist = big && reach ? Math.min(22, Math.max(6 + reach.r * 1.25, reach.side * 3.2 + 2)) : 5.4 + spread;
      camY = indoor ? 4.7 : big && reach ? Math.max(7.2, dist * 0.8) : 7.2;
      fov = 48;
      fy = 0.5;
      break;
    case 'over': {
      const to = st.actors[1] ?? th;
      const T: V3 = to ? ('kind' in to ? [to.x, Math.min(thH * 0.78, hh + 3.2), to.z] : [to.x, 1.7 * to.look.scale, to.z]) : [base.x, 2, base.z - 6];
      const dx = T[0] - F[0];
      const dz = T[2] - F[1];
      const len = Math.hypot(dx, dz) || 1;
      const side = i % 2 ? 1 : -1;
      pos = [F[0] - (dx / len) * 2.2 + (dz / len) * 0.8 * side, hh + 0.42, F[1] - (dz / len) * 2.2 - (dx / len) * 0.8 * side];
      at = T;
      dist = 1;
      camY = pos[1];
      // The giant far off is as tall as the frame: look up at its chest, wide, the shoulder low in the picture.
      const big = !!to && 'kind' in to && to.kind === 'giant' && !indoor;
      if (big) at = [T[0], thH * 0.55, T[2]];
      fov = big ? 64 : 50;
      fy = big ? 0.36 : 0.45;
      break;
    }
    case 'face': {
      // The creature's face fills the picture: from in front of it, a little below, wherever its head is in the move.
      const h = thingHead(th!);
      const yw = th!.yaw * D;
      const hx = th!.x + Math.sin(yw) * h.fwd;
      const hz = th!.z + Math.cos(yw) * h.fwd;
      const hy = Math.max(h.r, h.up + (th!.y ?? 0));
      const side = yw + (i % 2 ? 1 : -1) * 0.2;
      const d = h.r * 6.1;
      const out = Math.cos(h.pitch) * d;
      pos = [hx + Math.sin(side) * out, Math.max(0.3, hy - Math.sin(h.pitch) * d - h.r * 0.5), hz + Math.cos(side) * out];
      at = [hx, hy - h.r * (0.12 + 0.4 * h.open), hz];
      dist = 1;
      camY = pos[1];
      fov = 40;
      fy = 0.42;
      break;
    }
    case 'it': {
      const far = !!th && th.kind === 'giant' && !indoor;
      const T: [number, number] = th ? [th.x, th.z] : [base.x, base.z - 5];
      pos = [F[0] + (i % 2 ? 1 : -1) * 0.9, 0.6, F[1] + (far ? 4 : 3.1)];
      at = [(F[0] + T[0]) / 2, (thH || 5) * (far ? 0.27 : 0.5), (F[1] + T[1]) / 2];
      dist = 1;
      camY = pos[1];
      fov = 68;
      fy = 0.5;
      break;
    }
    default: {
      // mid: waist up, a little towards whoever else is there.
      const o = st.actors[1];
      at = o ? [F[0] * 0.7 + o.x * 0.3, hh - 0.5, F[1] * 0.7 + o.z * 0.3] : [F[0], hh - 0.48, F[1]];
      dist = (n >= 3 ? 5 : n === 2 ? 4.4 : 3.7) * (0.8 + 0.2 * k0);
      camY = hh + (indoor ? 0.3 : 0.55);
      fov = 54;
      fy = 0.43;
    }
  }
  if (up) {
    const part = row.shot === 'wide' || row.shot === 'high' ? 0.5 : 1;
    at = [at[0], at[1] + up * part, at[2]];
    camY += up * part * 0.8;
    if (pos) pos = [pos[0], pos[1] + up * part * 0.8, pos[2]];
    if (row.shot === 'high') dist += 3;
  }
  // A rope pulled both ways: the whole rope in the picture. With the town on one end, from beside the other end,
  // so the line of them runs away into the distance.
  const tug = st.crowd?.move === 'pull';
  if ((tug || a0?.move === 'pull') && (row.shot === 'wide' || row.shot === 'high' || row.shot === 'full')) {
    if (tug) {
      const s = st.crowd!.turn === 'right' ? 1 : -1;
      pos = [base.x + s * 8.5, row.shot === 'high' ? 8.5 : 4.4, base.z + 8.5];
      at = [base.x - s * 3, 0.9, base.z];
      dist = 1;
      camY = pos[1];
      fov = 60;
      fy = 0.5;
    } else {
      const reach = 1.5 + Math.max(0, Math.ceil(n / 2) - 1) * 1.1;
      at = [base.x, at[1], base.z];
      pos = null;
      dist = Math.max(dist, reach * 3.3);
    }
  }
  // The whole town on the wall: all of it in one picture.
  if (!n && st.crowd && st.crowd.move === 'climb' && env.climb) {
    at = [base.x + env.climb.x, env.climb.top * 0.45, base.z + env.climb.z];
    pos = null;
    dist = 21;
    camY = 5;
    fov = 56;
    fy = 0.5;
  }
  // Someone lying down (asleep, fallen over): from above and to the side, on the body, whatever the shot.
  if (a0 && (a0.move === 'sleep' || a0.move === 'fall') && row.shot !== 'wide') {
    const bed = (a0.y ?? 0) > 0;
    at = bed ? [a0.x + 1.2 * k0, (a0.y ?? 0) + 0.4, a0.z - 0.9 * k0] : [a0.x + 0.3 * k0, 0.4, a0.z];
    pos = null;
    dist = row.shot === 'close' ? 2.6 : 3.6;
    camY = at[1] + (row.shot === 'high' ? 4 : 2.4);
    fov = 48;
    fy = 0.48;
    if (bed) orbit = 40 + 12 * hash(i * 1.3);
  }
  if (!pos) {
    if (indoor) orbit *= 0.55;
    pos = [at[0] + Math.sin(orbit * D) * dist, camY, at[2] + Math.cos(orbit * D) * dist];
  }
  // The move in: one steady speed from the first frame to the cut.
  const p = row.still ? 0.02 : row.push ? 0.3 : 0.1 + 0.13 * hash(i * 2.3 + 0.9);
  const k = 1 + p / 2 - p * through;
  pos = [at[0] + (pos[0] - at[0]) * k, at[1] + (pos[1] - at[1]) * k, at[2] + (pos[2] - at[2]) * k];
  if (indoor) {
    pos[0] = Math.min(base.x + 5.4, Math.max(base.x - 5.4, pos[0]));
    pos[1] = Math.min(5.2, pos[1]);
    pos[2] = Math.min(base.z + 9.6, Math.max(base.z - 3.6, pos[2]));
  }
  const rolls = row.roll || (!row.still && hash(i * 3.3 + 5) < 0.3);
  const roll = rolls ? (hash(i * 5.1) > 0.5 ? 1 : -1) * (2 + 3 * hash(i * 9.7)) * (through - 0.5) * 2 : 0;
  return { pos, at, fov, roll, fy };
}

// ── On top of the picture ───────────────────────────────────────────────────
/** A word or a number floating over a head: how a rule is worn by the whole town. */
function overHead(ctx: Ctx, text: string, head: TownHead, color: string): void {
  const s = text.replace(/\*/g, '').trim().slice(0, 14);
  if (!s) return;
  const size = Math.max(46, Math.min(120, head.r * H * 0.95));
  font(ctx, size, 900, FONT.meme);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const w = ctx.measureText(s).width;
  const x = Math.min(W - 24 - w / 2, Math.max(24 + w / 2, head.x * W));
  const y = Math.max(size + 230, head.top * H - size * 0.28);
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = 'rgba(8,8,12,0.95)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** One word at a time, lower case, white with a black edge: the caption this format is known by. */
function oneWord(ctx: Ctx, env: Env, b: StoryBeat, local: number, hi: string): void {
  const raw = b.headline.trim().split(/\s+/).filter(Boolean);
  if (!raw.length) return;
  const hot: boolean[] = [];
  let on = false;
  for (const w of raw) {
    if (w.startsWith('*')) on = true;
    hot.push(on || w.includes('*'));
    if (w.replace(/[^*\p{L}\p{N}]+$/u, '').endsWith('*')) on = false;
  }
  const words = raw.map((w) => w.replace(/\*/g, ''));
  const times = wordTimesOf(b, words, num(env.fields, 'wps', 3.4));
  let idx = -1;
  for (let i = 0; i < words.length; i++) if (local >= times[i]) idx = i;
  if (idx < 0) return;
  const bare = words[idx].replace(/^[^\p{L}\p{N}$#]+|[^\p{L}\p{N}%!?']+$/gu, '');
  const word = hot[idx] ? bare.toUpperCase() : bare.toLowerCase();
  if (!word) return;
  let size = hot[idx] ? 118 : 106;
  font(ctx, size, 900, FONT.meme);
  const w = ctx.measureText(word).width;
  if (w > 900) size = Math.floor((size * 900) / w);
  const y = Math.round(H * 0.69);
  const pop = lerp(1.1, 1, easeOut(prog(local, times[idx], 0.07)));
  ctx.save();
  ctx.translate(W / 2, y);
  ctx.scale(pop, pop);
  font(ctx, size, 900, FONT.meme);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = '#0A0A0E';
  ctx.strokeText(word, 0, 0);
  ctx.fillStyle = hot[idx] ? hi : '#FFFFFF';
  ctx.fillText(word, 0, 0);
  ctx.restore();
}

// ── Cut-ins: for one row the whole picture is a poster, a front page, a note or a road sign ──────────────────
const SERIF = 'Georgia, "Times New Roman", serif';
const HAND = '"Segoe Print", "Comic Sans MS", "Bradley Hand", cursive';

/** The biggest size (from `from` down) at which the text fits in `maxLines` lines of `maxW`. */
function fit(ctx: Ctx, text: string, maxW: number, maxLines: number, from: number, weight: number, family: string): { lines: string[]; size: number } {
  let size = from;
  for (;;) {
    font(ctx, size, weight, family);
    const lines = wrap(ctx, text, maxW);
    // No word is ever broken in two: a long word makes the text smaller instead.
    const whole = text.split(/\s+/).every((w) => ctx.measureText(w).width <= maxW);
    if ((whole && lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxW)) || size <= 34) return { lines: lines.slice(0, maxLines), size };
    size = Math.floor(size * 0.92);
  }
}

function linesAt(ctx: Ctx, lines: string[], size: number, x: number, y: number, gap = 1.12): number {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  lines.forEach((l, k) => ctx.fillText(l, x, y + size * (k * gap + 0.85)));
  return y + size * lines.length * gap;
}

function woodTable(ctx: Ctx): void {
  ctx.fillStyle = '#6E4A2C';
  ctx.fillRect(0, 0, W, H);
  for (let k = 0; k < 7; k++) {
    ctx.fillStyle = k % 2 ? 'rgba(255,220,170,0.05)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(k * 160, 0, 156, H);
    ctx.fillStyle = 'rgba(30,16,6,0.5)';
    ctx.fillRect(k * 160 + 156, 0, 4, H);
  }
}

function paperShadow(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function drawInsert(ctx: Ctx, p: TownProp, mood: TownMood, through: number, i: number): void {
  const tilt = (hash(i * 4.7 + 2) - 0.5) * 0.09;
  const zoom = 1 + 0.07 * through;
  // "_" = a blank sheet.
  const text = p.value.replace(/\*/g, '').trim().replace(/^_$/, '');
  ctx.save();
  if (p.kind === 'roadsign') {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    const tones = mood === 'night' ? ['#050A24', '#1C2C74'] : mood === 'sunset' ? ['#3B2A7A', '#FFA45C'] : mood === 'rain' ? ['#5A6A7E', '#A9B6C4'] : mood === 'snow' ? ['#8E9BAD', '#E2E8F0'] : ['#1E6FE6', '#BFE4FF'];
    sky.addColorStop(0, tones[0]);
    sky.addColorStop(0.8, tones[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = mood === 'night' ? '#123A22' : '#3FA34D';
    ctx.fillRect(0, H * 0.8, W, H * 0.2);
    ctx.fillStyle = mood === 'night' ? '#0E2F1B' : '#348C41';
    for (let k = 0; k < 9; k++) ctx.fillRect(k * 130 - 20, H * 0.8 - 26 - 30 * hash(k * 3.1), 90, 60);
    ctx.translate(W / 2, H * 0.5);
    ctx.scale(zoom, zoom);
    ctx.rotate(tilt * 0.4);
    ctx.fillStyle = '#8A9099';
    ctx.fillRect(-250, 0, 26, 760);
    ctx.fillRect(224, 0, 26, 760);
    paperShadow(ctx, -410, -330, 820, 560, '#F4F7F4');
    ctx.fillStyle = '#1B7A3E';
    ctx.fillRect(-396, -316, 792, 532);
    ctx.strokeStyle = '#F4F7F4';
    ctx.lineWidth = 8;
    ctx.strokeRect(-372, -292, 744, 484);
    const f = fit(ctx, text.toUpperCase(), 680, 3, 150, 800, 'Arial, Helvetica, sans-serif');
    ctx.fillStyle = '#FFFFFF';
    linesAt(ctx, f.lines, f.size, 0, -50 - (f.size * f.lines.length * 1.12) / 2);
  } else if (p.kind === 'poster') {
    ctx.fillStyle = '#5A2A20';
    ctx.fillRect(0, 0, W, H);
    for (let r = 0; r < 30; r++)
      for (let c = -1; c < 8; c++) {
        const v = hash(r * 13.1 + c * 7.7);
        ctx.fillStyle = `rgb(${Math.round(150 + v * 34)},${Math.round(62 + v * 20)},${Math.round(48 + v * 14)})`;
        ctx.fillRect(c * 168 + (r % 2 ? 84 : 0) + 4, r * 66 + 4, 160, 58);
      }
    ctx.translate(W / 2, H * 0.44);
    ctx.scale(zoom, zoom);
    ctx.rotate(tilt);
    paperShadow(ctx, -390, -540, 780, 1080, '#EFE3C2');
    ctx.strokeStyle = 'rgba(60,40,20,0.75)';
    ctx.lineWidth = 7;
    ctx.strokeRect(-350, -500, 700, 1000);
    const colon = text.indexOf(':');
    const head = (colon > 0 ? text.slice(0, colon) : text).trim().toUpperCase();
    const body = colon > 0 ? text.slice(colon + 1).trim() : '';
    ctx.fillStyle = '#2A1B10';
    const h = fit(ctx, head, 620, body ? 2 : 5, body ? 190 : 170, 900, SERIF);
    let y = linesAt(ctx, h.lines, h.size, 0, body ? -470 : -(h.size * h.lines.length * 1.12) / 2 - 20, 1.05);
    if (body) {
      ctx.fillRect(-300, y + 30, 600, 9);
      const bd = fit(ctx, body.toUpperCase(), 600, 5, 112, 800, SERIF);
      y = linesAt(ctx, bd.lines, bd.size, 0, y + 80);
      ctx.fillRect(-300, Math.min(440, y + 40), 600, 9);
    }
    ctx.fillStyle = 'rgba(214,206,176,0.82)';
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as Array<[number, number]>) {
      ctx.save();
      ctx.translate(sx * 372, sy * 520);
      ctx.rotate(sx * sy * 0.78);
      ctx.fillRect(-70, -24, 140, 48);
      ctx.restore();
    }
  } else if (p.kind === 'news') {
    woodTable(ctx);
    ctx.translate(W / 2, H * 0.46);
    ctx.scale(zoom, zoom);
    ctx.rotate(tilt);
    paperShadow(ctx, -450, -640, 900, 1300, '#F3F0E6');
    ctx.fillStyle = '#17171A';
    const mast = fit(ctx, 'THE TOWN TIMES', 780, 1, 96, 900, SERIF);
    linesAt(ctx, mast.lines, mast.size, 0, -516 - mast.size);
    ctx.fillRect(-400, -486, 800, 8);
    ctx.fillRect(-400, -432, 800, 3);
    font(ctx, 26, 600, SERIF);
    linesAt(ctx, ['MORNING EDITION  ·  ONE COIN'], 26, 0, -480);
    const hd = fit(ctx, text.toUpperCase(), 790, 4, 170, 900, SERIF);
    const y = linesAt(ctx, hd.lines, hd.size, 0, -400, 1.04);
    ctx.fillStyle = '#B9B5A8';
    ctx.fillRect(-400, y + 40, 370, Math.max(120, 600 - y - 60));
    ctx.fillStyle = '#8D897E';
    for (let yy = y + 48; yy < 610; yy += 30) ctx.fillRect(0, yy, 400 - 90 * hash(yy), 12);
  } else {
    woodTable(ctx);
    ctx.translate(W / 2, H * 0.45);
    ctx.scale(zoom, zoom);
    ctx.rotate(tilt);
    paperShadow(ctx, -400, -470, 800, 940, '#FFF4B0');
    ctx.fillStyle = 'rgba(70,120,200,0.35)';
    for (let yy = -330; yy < 450; yy += 96) ctx.fillRect(-400, yy, 800, 4);
    ctx.fillStyle = 'rgba(220,70,70,0.4)';
    ctx.fillRect(-310, -470, 4, 940);
    const n = fit(ctx, text, 620, 6, 120, 700, HAND);
    ctx.fillStyle = '#1C2A5A';
    linesAt(ctx, n.lines, n.size, 30, -(n.size * n.lines.length * 1.25) / 2 - 10, 1.25);
  }
  ctx.restore();
  if (p.kind !== 'roadsign' && (mood === 'night' || mood === 'rain')) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = mood === 'night' ? '#6F7FD2' : '#AEB8C6';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

/** The red of the worst second: red and black over a picture already drawn without colour. */
function gradeOver(ctx: Ctx, grade: string): void {
  if (grade !== 'red') return;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = '#FF2B1C';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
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
  const seed = str(env.fields, 'cast_seed');
  const cast = townCast(rows(env.fields, 'cast'), seed);
  const kindField = str(env.fields, 'thing');
  const thingKind = (kindField === 'giant' || kindField === 'pale' || kindField === 'grin' ? kindField : 'shade') as Exclude<TownThing, 'none'>;

  const view = fxView(b, local);
  ctx.save();
  if (fxMoves(view)) applyView(ctx, view);
  if (row.insert) {
    drawInsert(ctx, row.insert, row.mood, clamp01(local / b.dur), i);
    gradeOver(ctx, row.grade);
    bigWord(ctx, b.a, local, 520, hi);
    const m = str(env.fields, 'captions') || 'one';
    if (m === 'one') oneWord(ctx, env, b, local, hi);
    else if (m !== 'off') captions(ctx, env, b, local, Math.round(H * 0.69), hi);
    ctx.restore();
    fxPost(ctx, b, local);
    markLightFrame(false);
    return;
  }
  const st = standing(beats, all, i, t, cast, seed, thingKind);
  const cam = camOf(row, i, st, clamp01(local / b.dur));
  const out = renderTown({ t, place: row.place, mood: row.mood, cam, actors: st.actors, crowd: st.crowd, thing: st.thing, objects: st.objects, locals: st.locals }, hi);
  // Red: the shapes have to stay readable under the red, so a night picture is lifted first.
  const lift = row.mood === 'night' ? 2.6 : row.mood === 'day' ? 1.1 : 1.6;
  if (row.grade) ctx.filter = row.grade === 'red' ? `grayscale(1) contrast(1.3) brightness(${lift})` : 'grayscale(1) contrast(1.1)';
  ctx.drawImage(out.canvas, 0, 0, W, H);
  ctx.filter = 'none';
  gradeOver(ctx, row.grade);
  // Darker towards the bottom, where the platform's own text sits.
  const g = ctx.createLinearGradient(0, H * 0.74, 0, H);
  g.addColorStop(0, 'rgba(6,6,10,0)');
  g.addColorStop(1, 'rgba(6,6,10,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.74, W, H * 0.26);

  // What floats over heads.
  out.heads.forEach((head, k) => {
    if (head.x < 0.04 || head.x > 0.96 || head.y < 0.02 || head.y > 0.98) return;
    const name = row.who.roles[k].name;
    const mine = row.props.filter((p) => p.who === name || p.who === 'all' || (!p.who && k === 0));
    const over = mine.find((p) => p.kind === 'over');
    const said = mine.find((p) => p.kind === 'bubble' && p.who !== 'all');
    const thought = mine.find((p) => p.kind === 'think' && p.who !== 'all');
    if (said) bubble(ctx, said.value, head, false, local, 250);
    else if (thought) bubble(ctx, thought.value, head, true, local, 250);
    else if (over) overHead(ctx, over.value, head, hi);
    if (mine.some((p) => p.kind === 'question' && p.who !== 'all')) mark(ctx, '?', head, local, t, hi);
    if (mine.some((p) => p.kind === 'exclaim' && p.who !== 'all')) mark(ctx, '!', head, local, t, hi);
    if (st.actors[k].move === 'sleep') mark(ctx, 'z', head, local, t, hi);
  });
  // The creature can wear a number or say a line too ("it:over=1", "it:bubble=pick your game").
  if (out.thing && out.thing.x > 0.04 && out.thing.x < 0.96 && out.thing.y > 0.02 && out.thing.y < 0.98) {
    const its = row.props.filter((p) => p.who === 'it');
    const said = its.find((p) => p.kind === 'bubble');
    const over = its.find((p) => p.kind === 'over');
    if (said) bubble(ctx, said.value, out.thing, false, local, 250);
    else if (over) overHead(ctx, over.value, out.thing, hi);
  }

  bigWord(ctx, b.a, local, 520, hi);
  const mode = str(env.fields, 'captions') || 'one';
  if (mode === 'one') oneWord(ctx, env, b, local, hi);
  else if (mode !== 'off') captions(ctx, env, b, local, Math.round(H * 0.69), hi);
  ctx.restore();
  fxPost(ctx, b, local);
  markLightFrame(false);
}

registerPreset('town', draw);
