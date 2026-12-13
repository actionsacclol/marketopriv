import { num, rows, storyBeats, str, type StoryBeat } from '@shared/presets';
import type { Fields } from '@shared/types';
import {
  TOWN_SHOTS, TOWN_SHOWPIECES, TOWN_FORMS, TOWN_CROWD_MAX, type TownForm,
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
import { WORLD_ENV, type WorldEnv } from '../townWorlds';
import { madeEnv, madeLip } from '../townMade';
import { MADE_SLOTS, parseWorld, type MadeWorld } from '@shared/townWorld';

// The story being drawn has its own world (its world field): set once a frame, read by the place lookups below.
let curMade: MadeWorld | null = null;
let curMadeSrc = '';
const envOf = (place: TownPlace): WorldEnv => ((MADE_SLOTS as readonly string[]).includes(place) && curMade ? { ...madeEnv(curMade), lip: madeLip(curMade, place) } : (WORLD_ENV[place] ?? {}));
import { thingHead } from '../townThings';
import { splitShift, type TownEvent } from '../townEvents';
import type { TownDo } from '@shared/town';
import { THING_HEIGHT, TOWN_LOCAL_POOL, TOWN_SPOT, type TownLocal, loadTownSurfaces, renderTown, townCrowdReach, townIndoor, type TownActor, type TownCam, type TownFrame, type TownHead } from '../town3d';
import { applyView, fxMoves, fxPost, fxView } from './fx';
import { bigWord, bubble, mark } from './blox';
import { focusLines, townMarks } from './townMarks';
import { captions, wordTimesOf } from './narrated';
import { FONT, H, W, clamp01, easeOut, font, lerp, markLightFrame, prog, registerPreloader, registerPreset, wrap, type Ctx, type Env } from '../engine';

// The town's real surfaces (town3d.ts loadTownSurfaces) load before frames are drawn for good.
registerPreloader(async (fields) => {
  if (fields.toon !== 'town') return;
  await loadTownSurfaces();
});

// "In this town": a narrated story told with our own blocky people in one small town (town3d.ts). One row is one
// sentence and one shot. This file reads the rows (shared/town.ts), stands everyone where they belong, picks the
// camera (it never stops moving, it cuts on every row, and it never takes the same kind of shot twice in a row),
// and draws what sits on top: the one-word captions, the big word, what floats over heads.

type V3 = [number, number, number];
const D = Math.PI / 180;
const HIGHLIGHTS: Record<string, string> = { yellow: '#FDE047', green: '#4ADE80', orange: '#FB923C', red: '#F87171', cyan: '#67E8F9', white: '#FFFFFF' };
const SPEED: Partial<Record<TownMove, number>> = { walk: 1.7, run: 3.9, sneak: 0.9 };
/** How far apart two people stand for what they do to each other. */
const TOGETHER_GAP: Partial<Record<TownMove, number>> = { give: 1.15, hug: 0.62, shake: 0.95, whisper: 0.55, push: 0.85, drag: 0.95 };
/** What the other one does, when the row leaves them idle. */
const TOGETHER_REPLY: Partial<Record<TownMove, TownMove>> = { give: 'take', hug: 'hug', shake: 'shake', whisper: 'listen', push: 'shoved', drag: 'dragged' };
/** Moves that leave the head free to turn to whoever talks. */
const STANDERS = new Set<TownMove>(['idle', 'think', 'cross', 'hips', 'sad', 'shock', 'listen', 'frozen', 'carry', 'phone', 'sit']);
/** Everyone in a together move, either side of it. */
const PAIRED = new Set<TownMove>([...(Object.keys(TOGETHER_GAP) as TownMove[]), ...(Object.values(TOGETHER_REPLY) as TownMove[])]);
/** Who the one doing it does it to: to=name, else the next person in the row (-1: nobody). */
function partnerOf(roles: Array<{ name: string; to: string }>, k: number): number {
  const named = roles[k].to ? roles.findIndex((o, q) => q !== k && o.name === roles[k].to) : -1;
  if (named >= 0) return named;
  return roles.length > 1 ? (k === 0 ? 1 : 0) : -1;
}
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
  planes: boolean;
  roll: boolean;
  /** What happens in the picture (do=). */
  does: Array<{ kind: TownDo; what: string }>;
}

const tagOf = (b: StoryBeat, name: string): string => {
  const hit = b.tags.find((t) => t.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : '';
};

let memo: { key: string; rows: Row[] } | null = null;
/** The 2.5D cards (set each frame): they cannot be looked at from straight above. */
let flatPeople = false;

/** What every row shows: the place and the light carry on from row to row, and each row gets its shot. */
function rowsOf(beats: StoryBeat[], f: Fields): Row[] {
  const key = `${str(f, 'beats')}\u0001${str(f, 'set')}\u0001${str(f, 'time')}`;
  if (memo && memo.key === key && memo.rows.length === beats.length) return memo.rows;
  let place: TownPlace = isTownPlace(str(f, 'set')) ? (str(f, 'set') as TownPlace) : 'street';
  let mood: TownMood = isTownMood(str(f, 'time')) ? (str(f, 'time') as TownMood) : 'day';
  let crowdN = 12;
  let form: TownForm = 'fan';
  let last: TownShot | '' = '';
  const shown = new Set<TownPlace>();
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
    const props = townProps(b.b);
    let shot: TownShot;
    if ((TOWN_SHOTS as readonly string[]).includes(asked)) shot = asked;
    else if (!m) shot = who.it ? 'it' : 'wide';
    // A world of its own opens on the world itself, from the air (the world is the hook), like every first visit there.
    else if ((i === 0 || place !== before) && TOWN_SHOWPIECES.includes(place) && !shown.has(place)) shot = 'aerial';
    else if (i === 0) shot = 'mid';
    else if (place !== before) shot = who.crowd ? 'wide' : 'full';
    else {
      // Mostly the people, near: a medium shot or a face, with the place now and then (2026-12-11, the five channels
      // with 2-35M views a Short: most frames are a character from the waist or the shoulders up, a face filling
      // the picture at every feeling, a wide shot only to show where we are).
      const pool: TownShot[] = who.it ? ['it', 'low', 'face', 'over', 'mid', 'close', 'it'] : m >= 2 ? ['mid', 'over', 'close', 'mid', 'full', 'over', 'close', 'mid', 'wide', 'low'] : ['mid', 'close', 'mid', 'full', 'close', 'low', 'mid', 'close', 'wide', 'high'];
      let k = Math.floor(hash(i * 7.3 + 1.1 + salt) * pool.length);
      if (pool[k] === last) k = (k + 1) % pool.length;
      shot = pool[k];
      if (walking && (shot === 'close' || shot === 'low' || shot === 'high')) shot = last === 'full' ? 'wide' : 'full';
      if (who.crowd && shot === 'close' && last !== 'wide') shot = 'wide';
    }
    if (shot === 'over' && m < 2 && !who.it) shot = last === 'mid' ? 'close' : 'mid';
    if (shot === 'it' && !who.it) shot = 'wide';
    if (shot === 'face' && !who.it) shot = m ? 'close' : 'wide';
    if ((shot === 'eyes' || shot === 'thru' || shot === 'top') && !m) shot = 'wide';
    if (shot === 'eyes' && walking) shot = 'full';
    if (shot === 'thing' && !props.some((p) => (TOWN_OBJECTS as readonly string[]).includes(p.kind)) && !who.roles[0]?.held) shot = m ? 'close' : 'wide';
    // A fleet, a smoke column or a wave is far behind the people: a shot from above or up close would miss it.
    if (b.tags.some((g) => /^do=(?:arrive|smoke|wave)/.test(g)) && (shot === 'high' || shot === 'close' || shot === 'face' || shot === 'aerial')) shot = 'wide';
    last = shot;
    shown.add(place);
    const insert = props.find((p) => (TOWN_INSERTS as readonly string[]).includes(p.kind) && p.value) ?? null;
    const grade: Row['grade'] = b.tags.includes('grade=red') ? 'red' : b.tags.includes('grade=gray') ? 'gray' : '';
    return { place, mood, who, props, insert, grade, shot, crowdN, form, still: b.tags.includes('still'), alone, push: b.tags.includes('push'), planes: b.tags.includes('planes'), roll: b.tags.includes('roll'), does: b.tags.filter((g) => g.startsWith('do=')).map((g) => { const [kind, what] = g.slice(3).split(':'); return { kind: kind as TownDo, what: what ?? '' }; }) };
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
  rail: [{ at: [0, -2.3], move: 'walk', walk: 1 }, { at: [-7.4, 0.4], yaw: 40, move: 'idle', held: 'bag' }],
  airfield: [{ at: [3.2, -4.2], yaw: -50, move: 'carry', held: 'box' }],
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

/** Where the props of a row stand, next to the spot (the same places standing() puts them). */
function propSpots(row: Row): Map<string, { x: number; z: number }> {
  const out = new Map<string, { x: number; z: number }>();
  const SLOTS: Array<[number, number]> = [[2.1, -1.2], [-2.7, -1.7], [4, -2.9]];
  let slot = 0;
  const out1 = townIndoor(row.place) ? 1 : 1.5;
  for (const p of row.props) {
    if (!(TOWN_OBJECTS as readonly string[]).includes(p.kind) || out.has(p.kind)) continue;
    if (p.kind === 'stage') out.set(p.kind, { x: 0, z: -3.4 });
    else if (p.kind === 'rope') out.set(p.kind, { x: 0, z: 0.3 });
    else {
      const [dx, dz] = SLOTS[Math.min(slot++, SLOTS.length - 1)];
      const wide = p.kind === 'tent' || p.kind === 'cage' || p.kind === 'boat';
      out.set(p.kind, wide ? { x: dx * out1, z: dz - (out1 > 1 ? 1.6 : 0.4) } : { x: dx, z: dz - (p.kind === 'well' || p.kind === 'statue' ? 0.9 : 0) });
    }
  }
  return out;
}

interface Block {
  /** Where they stand when the line starts and where they are when it ends (from the spot of the place). */
  sx: number;
  sz: number;
  ex: number;
  ez: number;
  /** Which way they face once there (degrees), or null: the usual way. */
  face: number | null;
}

let blockMemo: { all: Row[]; out: Array<Map<string, Block>> } | null = null;

/**
 * The staging of the whole story: a person with to= goes somewhere during their line, and at that place they stay
 * where they got to in the lines after (until they go somewhere else or the story moves on); everyone else stands on
 * the usual spots.
 */
function blocking(all: Row[]): Array<Map<string, Block>> {
  if (blockMemo?.all === all) return blockMemo.out;
  const out: Array<Map<string, Block>> = [];
  let kept = new Map<string, { x: number; z: number; face: number | null }>();
  all.forEach((row, i) => {
    if (i > 0 && all[i - 1].place !== row.place) kept = new Map();
    const sp = spots(row.who.roles.length, i);
    const props = propSpots(row);
    const starts = row.who.roles.map((r, k) => {
      const was = kept.get(r.name);
      if (r.to === 'in') return { x: (k % 2 ? 1 : -1) * 7.5, z: sp[k].z };
      return was ? { x: was.x, z: was.z } : { x: sp[k].x, z: sp[k].z };
    });
    const here = new Map<string, Block>();
    const pairs: Array<[number, number]> = [];
    row.who.roles.forEach((r, k) => {
      const s = starts[k];
      let e = { x: s.x, z: s.z };
      let face: number | null = kept.get(r.name)?.face ?? null;
      const toward = (p: { x: number; z: number }, gap: number): void => {
        const dx = s.x - p.x;
        const dz = s.z - p.z;
        const d = Math.hypot(dx, dz) || 1;
        e = d <= gap ? { x: s.x, z: s.z } : { x: p.x + (dx / d) * gap, z: p.z + (dz / d) * gap };
        face = (Math.atan2(p.x - e.x, p.z - e.z) * 180) / Math.PI;
      };
      const other = row.who.roles.findIndex((o) => o.name === r.to);
      if (r.to === 'in') {
        e = { x: sp[k].x, z: sp[k].z };
        face = null;
      } else if (r.to === 'off') e = { x: s.x + (s.x < 0 ? -1 : 1) * 10, z: s.z };
      else if (r.to === 'back') e = { x: s.x * 0.6, z: s.z - 16 };
      else if (r.to === 'front') {
        e = { x: s.x * 0.5, z: s.z + 3.6 };
        face = 0;
      } else if (r.to === 'edge') {
        const lip = envOf(row.place).lip;
        if (lip) {
          e = { x: lip.x - lip.ox * 0.75 + k * 1.1 * Math.abs(lip.oz), z: lip.z - lip.oz * 0.75 + k * 1.1 * Math.abs(lip.ox) };
          face = (Math.atan2(lip.ox, lip.oz) * 180) / Math.PI;
        }
      } else if (props.has(r.to)) toward(props.get(r.to)!, 1.25);
      else if (TOGETHER_GAP[r.move] && partnerOf(row.who.roles, k) >= 0) {
        const pk = partnerOf(row.who.roles, k);
        const pb = here.get(row.who.roles[pk].name);
        // The partner did theirs first (both hug): stay put, only turn to them.
        if (pb && TOGETHER_GAP[row.who.roles[pk].move] && partnerOf(row.who.roles, pk) === k) face = (Math.atan2(pb.ex - s.x, pb.ez - s.z) * 180) / Math.PI;
        else {
          toward(starts[pk], TOGETHER_GAP[r.move]!);
          // The thing is in the right hand: the one giving (or offering a hand) stands on the right, so that hand is on the camera's side.
          if ((r.move === 'give' || r.move === 'shake') && e.x < starts[pk].x) {
            e = { x: starts[pk].x + TOGETHER_GAP[r.move]!, z: starts[pk].z };
            face = -90;
          }
          // Three quarters to the camera, so their faces show (side on, a near shot saw the back of a head).
          if (face !== null) face *= 0.6;
          if (r.to !== row.who.roles[pk].name) {
            s.x = e.x;
            s.z = e.z;
          }
          pairs.push([k, pk]);
        }
      } else if (other >= 0 && other !== k) toward(starts[other], 1.05);
      here.set(r.name, { sx: s.x, sz: s.z, ex: e.x, ez: e.z, face });
      // Gone off or away: next time they are back on their spot.
      if (r.to === 'off' || r.to === 'back') kept.delete(r.name);
      else if (r.to) kept.set(r.name, { x: e.x, z: e.z, face });
    });
    // The other one turns to whoever does it to them (unless they are going somewhere themselves).
    for (const [k, pk] of pairs) {
      const a = here.get(row.who.roles[k].name)!;
      const p = here.get(row.who.roles[pk].name);
      if (!p || p.ex !== p.sx || p.ez !== p.sz) continue;
      p.face = ((Math.atan2(a.ex - p.ex, a.ez - p.ez) * 180) / Math.PI) * 0.6;
    }
    out.push(here);
  });
  blockMemo = { all, out };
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
  const env = envOf(row.place);
  const pullers = { left: 0, right: 0 };
  const actors = row.who.roles.map((r, k): TownActor => {
    const look = cast.get(r.name) ?? townLook('', townAutoLook(r.name, seed));
    let j = i;
    while (j > 0 && samePart(all[j - 1], row.place, r.name, r.move, r.turn)) j--;
    let e = i;
    while (e < all.length - 1 && samePart(all[e + 1], row.place, r.name, r.move, r.turn)) e++;
    const since = t - beats[j].start;
    const before = j > 0 && all[j - 1].place === row.place ? all[j - 1].who.roles.find((x) => x.name === r.name) : undefined;
    const blk = blocking(all)[i].get(r.name);
    let x = base.x + (blk ? blk.sx : sp[k].x);
    let z = base.z + (blk ? blk.sz : sp[k].z);
    let yaw = r.turn === 'back' ? 180 + (k ? -14 : 12) : r.turn === 'left' ? -80 : r.turn === 'right' ? 80 : r.move === 'lookback' ? sp[k].yaw - 105 : blk?.face ?? sp[k].yaw;
    const v = SPEED[r.move];
    // Going somewhere (to=): they walk (or run) there from the start of the line, then do their move.
    let going: { move: TownMove; local: number; arrived: number } | null = null;
    if (blk && (blk.ex !== blk.sx || blk.ez !== blk.sz)) {
      const dist = Math.hypot(blk.ex - blk.sx, blk.ez - blk.sz);
      const gait: TownMove = r.move === 'run' ? 'run' : 'walk';
      const speed = Math.max((SPEED[gait] ?? 1.7) * look.scale, dist / Math.max(0.6, b.dur * 0.85));
      const t0 = 0.12;
      const arrive = t0 + dist / speed;
      const k1 = Math.min(1, Math.max(0, (local - t0) / (arrive - t0)));
      x = base.x + blk.sx + (blk.ex - blk.sx) * k1;
      z = base.z + blk.sz + (blk.ez - blk.sz) * k1;
      if (k1 < 1) yaw = (Math.atan2(blk.ex - blk.sx, blk.ez - blk.sz) * 180) / Math.PI;
      going = { move: k1 < 1 ? gait : r.move === 'walk' || r.move === 'run' ? 'idle' : r.move, local: k1 < 1 ? local : local - arrive, arrived: arrive };
    } else if (v) {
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
    // Carried up by a balloon: slowly at first, then faster (and they stay up there).
    if (r.move === 'float') lift = Math.min(40, 0.25 + since * 0.45 + since * since * 0.08);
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
    // At the edge of a drop: hanging off it, leaping off it, falling off it (and they keep falling).
    let move: TownMove = r.move;
    let rope: [number, number, number] | undefined;
    const lip = env.lip;
    if (lip) {
      const L = { x: base.x + lip.x + k * 1.2 * Math.abs(lip.oz), z: base.z + lip.z + k * 1.2 * Math.abs(lip.ox) };
      const wasEdge = !!before && (before.move === 'hang' || before.to === 'edge' || before.move === 'fall' || (before.move === 'jump' && !!before.to));
      const off = r.move === 'hang' || r.move === 'fall' || (r.move === 'jump' && (r.to === 'edge' || wasEdge));
      if (off) {
        const sc = look.scale;
        const faceOut = (Math.atan2(lip.ox, lip.oz) * 180) / Math.PI;
        if (r.move === 'hang') {
          const onRope = r.held === 'rope';
          const sway = Math.sin(since * 1.9 + k) * (onRope ? 0.18 : 0.05);
          x = L.x + lip.ox * (onRope ? 0.75 : 0.5) + sway * Math.abs(lip.oz);
          z = L.z + lip.oz * (onRope ? 0.75 : 0.5) + sway * Math.abs(lip.ox);
          lift = -(onRope ? 3.6 : 2.5) * sc;
          // Facing the camera side, turned a little out over the drop.
          yaw = faceOut * 0.35;
          rope = [L.x + lip.ox * 0.25, 0.05, L.z + lip.oz * 0.25];
        } else {
          // Off they go: a short leap out (from the edge), then down, faster and faster.
          const leap = r.move === 'jump' ? 0.5 : 0;
          const u = Math.min(1, since / Math.max(0.01, leap));
          const out = r.move === 'jump' ? -1 + 2.4 * u : 1.1;
          const down = Math.max(0, since - leap);
          x = L.x + lip.ox * (out + down * 0.5);
          z = L.z + lip.oz * (out + down * 0.5);
          lift = (r.move === 'jump' && since < leap ? 1.3 * Math.sin(Math.PI * u) : 0) - Math.min(120, 1.2 * down + 2.6 * down * down);
          yaw = faceOut * 0.3 + 25 * Math.sin(since * 3.1 + k);
          // Flailing, arms up (the hang pose kicks), not lying flat on air.
          move = 'hang';
        }
      }
    }
    const talk = r.move === 'talk' ? (voiced ? mouthAt(b.say, local, b.voStart, b.voDur) : mouthAt(b.headline, local, 0.1, Math.max(0.4, b.dur - 0.3))) : 0;
    if (going && !rope && move === r.move) return { id: r.name, look, move: going.move, local: going.local, from: local < going.arrived ? (before ? before.move : null) : r.move === 'run' ? 'run' : 'walk', fromLocal: local < going.arrived ? local : going.arrived, blend: local < going.arrived ? prog(local, 0, 0.24) : prog(local - going.arrived, 0, 0.3), talk, x, z, y: lift, yaw, face: r.face, held: r.held };
    return { id: r.name, look, move, local: since * (move !== r.move ? 2.4 : 1), from: move !== r.move ? null : before ? before.move : null, fromLocal: j > 0 ? t - beats[j - 1].start : 0, blend: move !== r.move ? 1 : prog(since, 0, 0.24), talk, x, z, y: lift, yaw, face: r.face, held: r.move === 'hang' && rope ? '' : r.held, rope };
  });

  // Idle life (2026-12-12): whoever stands about turns their head to whoever is talking (or to the one the line is
  // about), a beat late, the way people do; the one talking glances back at them now and then.
  if (actors.length >= 2) {
    const talker = row.who.roles.findIndex((r) => r.move === 'talk' || row.props.some((p) => p.kind === 'bubble' && p.who === r.name));
    const lead = talker >= 0 ? talker : 0;
    const L = actors[lead];
    const angTo = (a: TownActor, o: TownActor): number => {
      let rel = (Math.atan2(o.x - a.x, o.z - a.z) * 180) / Math.PI - a.yaw;
      while (rel > 180) rel -= 360;
      while (rel < -180) rel += 360;
      return Math.max(-55, Math.min(55, rel));
    };
    actors.forEach((a, k) => {
      if (k === lead || !STANDERS.has(a.move) || (a.y ?? 0) < -0.5) return;
      const late = 0.2 + 0.35 * hash(i * 4.1 + k);
      a.headTo = angTo(a, L) * prog(local, late, late + 0.35);
    });
    const o = actors[lead === 0 ? 1 : 0];
    if (STANDERS.has(L.move) || L.move === 'talk') {
      // A glance: over to them and back, once or twice a line.
      const g = Math.max(0, Math.sin((local + hash(i * 2.3) * 3) * 1.4));
      L.headTo = angTo(L, o) * 0.8 * Math.pow(g, 3);
    }
  }

  // Two people together: the other one reacts, the thing changes hands, a shove sends them back, a drag takes both along.
  row.who.roles.forEach((r, k) => {
    if (!TOGETHER_GAP[r.move] || actors[k].move !== r.move) return;
    const pk = partnerOf(row.who.roles, k);
    if (pk < 0) return;
    const a = actors[k];
    const p = actors[pk];
    const pr = row.who.roles[pk];
    if (pr.move === 'idle' && !SPEED[p.move]) {
      p.move = TOGETHER_REPLY[r.move]!;
      p.from = null;
      p.blend = 1;
      p.local = a.local;
    }
    const dx = p.x - a.x;
    const dz = p.z - a.z;
    const d = Math.hypot(dx, dz) || 1;
    const since = a.local;
    if (r.move === 'give' && a.held && since > Math.min(1.1, b.dur * 0.5)) {
      p.held = a.held;
      a.held = '';
    } else if (r.move === 'push') {
      const back = Math.min(1.2, Math.max(0, since - 0.2) * 3);
      p.x += (dx / d) * back;
      p.z += (dz / d) * back;
      a.x += (dx / d) * Math.min(0.25, since);
      a.z += (dz / d) * Math.min(0.25, since);
    } else if (r.move === 'drag') {
      // Away from the one dragged, both together.
      const go = Math.min(3.2, since * 1.0);
      a.x -= (dx / d) * go;
      a.z -= (dz / d) * go;
      p.x -= (dx / d) * go;
      p.z -= (dz / d) * go;
      a.yaw = (Math.atan2(-dx, -dz) * 180) / Math.PI;
      p.yaw = a.yaw;
    }
  });

  // The ground splits under them: each rides the half they stand on.
  if (row.does.some((d) => d.kind === 'split')) {
    const run = runOf(all, beats, i, 'split', t);
    const d = 0.08 + splitShift(run.local, run.dur);
    for (const a of actors) a.x += (a.x < base.x ? -1 : 1) * d;
  }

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
    if (kind === 'pile' || kind === 'crack') {
      // It grows: by how many rows in a row at this place have had it, and through this one.
      let back = 0;
      for (let j = i - 1; j >= 0 && all[j].place === row.place && all[j].props.some((q) => q.kind === kind); j--) back++;
      const grow = back + clamp01(local / Math.max(0.5, b.dur * 0.8));
      if (kind === 'crack') objects.push({ kind, text: '', x: base.x + 0.4, z: base.z + 0.9, grow });
      else {
        const [dx] = SLOTS[Math.min(slot++, SLOTS.length - 1)];
        objects.push({ kind, text: '', x: base.x + (dx > 0 ? 1.9 : -2.2), z: base.z - 1.1, grow });
      }
    } else if (kind === 'stage') objects.push({ kind, text: p.value, x: base.x, z: base.z - 3.4 });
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

/** A happening that goes on over several rows in a row at one place (the halves keep drifting, the fire keeps
 *  growing): how long it has been going and how long it lasts in all. */
function runOf(all: Row[], beats: StoryBeat[], i: number, kind: TownDo, t: number): { local: number; dur: number } {
  const has = (k: number): boolean => all[k].place === all[i].place && all[k].does.some((d) => d.kind === kind);
  let j = i;
  while (j > 0 && has(j - 1)) j--;
  let e = i;
  while (e < all.length - 1 && has(e + 1)) e++;
  return { local: t - beats[j].start, dur: beats[e].start + beats[e].dur - beats[j].start };
}

/** What happens in the picture during a row: a burn catches on the row's first prop. */
function eventsOf(all: Row[], beats: StoryBeat[], i: number, t: number, objects: TownFrame['objects']): TownEvent[] {
  const row = all[i];
  if (!row.does.length) return [];
  const spot = TOWN_SPOT[row.place];
  const ground = (curMade?.places as Record<string, { ground: string } | undefined> | undefined)?.[row.place]?.ground ?? '';
  const first = objects.find((o) => o.kind !== 'stage' && o.kind !== 'rope' && o.kind !== 'sign' && o.kind !== 'board');
  return row.does.map((d) => ({ kind: d.kind, what: d.what, ...runOf(all, beats, i, d.kind, t), x: spot.x, z: spot.z, at: d.kind === 'burn' && first ? { x: first.x, z: first.z } : null, ground }));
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
  const env = envOf(row.place);
  // Someone on the wall: the camera goes up with them.
  const up = a0 && (a0.move === 'climb' || a0.move === 'float') ? (a0.y ?? 0) : 0;

  let at: V3;
  let dist: number;
  let camY: number;
  let fov: number;
  let fy: number;
  let pos: V3 | null = null;
  let orbit = (hash(i * 3.7 + 0.4) > 0.5 ? 1 : -1) * (7 + 19 * hash(i * 1.7 + 2));
  switch (row.shot) {
    case 'top':
      // Steeply down on them (about 70 degrees: straight down would turn the flat people into a line).
      at = [cx, 0.4, cz];
      pos = [cx, indoor ? 4.6 : 8.5 + spread * 1.4, cz + (indoor ? 1.8 : (flatPeople ? 5.4 : 2.6) + spread * 0.5)];
      dist = 1;
      camY = pos[1];
      fov = indoor ? 72 : 50;
      fy = 0.5;
      break;
    case 'eyes':
      at = [F[0], hh + 0.06 * k0, F[1]];
      dist = 1.2 * (0.75 + 0.25 * k0);
      camY = hh + 0.06 * k0;
      fov = 34;
      fy = 0.48;
      break;
    case 'thru': {
      // Waist up from further off, through what is in front (drawn over the picture, see foreground()).
      const o = st.actors[1];
      at = o ? [F[0] * 0.7 + o.x * 0.3, hh - 0.5, F[1] * 0.7 + o.z * 0.3] : [F[0], hh - 0.5, F[1]];
      dist = (n >= 2 ? 6.2 : 5.2) * (0.8 + 0.2 * k0);
      camY = hh + 0.3;
      fov = 46;
      fy = 0.45;
      break;
    }
    case 'thing': {
      // The object the story is about, big in the picture, the people small behind it.
      const ob = st.objects.find((x) => x.kind !== 'rope' && x.kind !== 'stage') ?? st.objects[0];
      const side = i % 2 ? 1 : -1;
      if (ob) {
        const heap = ob.kind === 'pile';
        const tall = heap ? 0.8 : ob.kind === 'statue' || ob.kind === 'door' || ob.kind === 'tent' || ob.kind === 'cage' ? 1.4 : ob.kind === 'sign' || ob.kind === 'board' ? 1.6 : 0.55;
        at = [ob.x, tall, ob.z];
        pos = [ob.x + side * (heap ? 1.6 : 1.1), tall + (heap ? 0.9 : 0.35), ob.z + (heap ? 4.2 : tall > 1 ? 3.2 : 2.1)];
        fov = 48;
      } else {
        // What they hold: low, near the hands.
        at = [F[0], hh - 0.75 * k0, F[1]];
        pos = [F[0] + side * 0.5, hh - 0.6 * k0, F[1] + 1.5];
        fov = 42;
      }
      dist = 1;
      camY = pos[1];
      fy = 0.5;
      break;
    }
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
    case 'aerial': {
      // Far out and high, a little to one side: the whole world, the people small in the middle of it.
      const side = hash(i * 2.3 + 0.7) > 0.5 ? 1 : -1;
      at = [cx, 1, cz - 4];
      pos = [cx + side * 22, 24, cz + 48];
      dist = 1;
      camY = pos[1];
      fov = 52;
      fy = 0.56;
      orbit = 0;
      break;
    }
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
  if (a0 && (a0.move === 'sleep' || a0.move === 'fall') && row.shot !== 'wide' && (a0.y ?? 0) > -0.5) {
    const bed = (a0.y ?? 0) > 0;
    at = bed ? [a0.x + 1.2 * k0, (a0.y ?? 0) + 0.4, a0.z - 0.9 * k0] : [a0.x + 0.3 * k0, 0.4, a0.z];
    pos = null;
    dist = row.shot === 'close' ? 2.6 : 3.6;
    camY = at[1] + (row.shot === 'high' ? 4 : 2.4);
    fov = 48;
    fy = 0.48;
    if (bed) orbit = 40 + 12 * hash(i * 1.3);
  }
  // Someone hanging off the edge or going over it: from out over the drop, so the edge is above them and nothing
  // below; a fall is watched from the edge looking straight down after them.
  const edgeA = env.lip ? st.actors.find((a) => a.rope || (a.move === 'hang' && (a.y ?? 0) < -0.5)) : undefined;
  if (edgeA && env.lip && row.shot !== 'wide' && row.shot !== 'aerial') {
    const lp = env.lip;
    const L: V3 = [base.x + lp.x, 0, base.z + lp.z];
    // Sideways along the edge, towards the camera's usual side.
    const sx = lp.oz !== 0 ? (i % 2 ? 1 : -1) : 0;
    const sz = lp.oz !== 0 ? 0 : 1;
    const ay = edgeA.y ?? 0;
    const sc = edgeA.look.scale;
    if (edgeA.rope) {
      // On a long rope the body is the subject; hanging by the hands, the head and the hands at the edge.
      const long = ay < -3 * sc;
      at = [edgeA.x, ay + (long ? 1.5 : 2.1) * sc, edgeA.z];
      const d = row.shot === 'close' ? 2.6 : row.shot === 'mid' ? 4 : 6.2;
      pos = [L[0] + lp.ox * d * 0.95 + sx * d * 0.45, ay + (long ? 1.2 : 1.7) * sc, L[2] + lp.oz * d * 0.95 + sz * d * 0.45];
      fov = 52;
      fy = 0.42;
    } else {
      // Falling: from just out past the edge (never inside the rock), looking down after them.
      at = [edgeA.x, ay + 0.6, edgeA.z];
      // The camera drops a little after them, so they shrink into the drop instead of vanishing.
      pos = [L[0] + lp.ox * 1.7 + sx * 1.4, 3.2 + ay * 0.72, L[2] + lp.oz * 1.7 + sz * 1.4];
      fov = 56;
      fy = 0.5;
    }
    camY = pos[1];
    dist = 1;
  }
  // Two people turned to each other: the camera on the side the first one faces, so it sees a face.
  if (a0 && (PAIRED.has(a0.move) || row.shot === 'close') && Math.abs(a0.yaw) > 10) orbit = Math.sign(a0.yaw) * (18 + 8 * hash(i * 2.9));
  if (!pos) {
    if (indoor) orbit *= 0.55;
    pos = [at[0] + Math.sin(orbit * D) * dist, camY, at[2] + Math.cos(orbit * D) * dist];
  }
  // The move in: one steady speed from the first frame to the cut.
  // Something happening holds the camera back, so the whole of it stays in the picture.
  const p = row.still || row.does.length ? 0.02 : row.push ? 0.3 : 0.1 + 0.13 * hash(i * 2.3 + 0.9);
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
export function overHead(ctx: Ctx, text: string, head: TownHead, color: string): void {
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
export function oneWord(ctx: Ctx, env: Env, b: StoryBeat, local: number, hi: string): void {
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

export function drawInsert(ctx: Ctx, p: TownProp, mood: TownMood, through: number, i: number): void {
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

/** A row this long (seconds) is shown from two angles. */
const SPLIT_FROM = 2.0;
/** Neither part of a split row is shorter than this. */
const SPLIT_PART = 0.8;

/** Where a long row cuts to its second angle (seconds into the row, on the start of a word near the middle), or null. */
function splitAt(b: StoryBeat, row: Row): number | null {
  if (b.dur < SPLIT_FROM || row.still || row.insert || row.does.length) return null;
  // The creature's big moments, a world's establishing shot and empty places are held on purpose.
  if (row.shot === 'it' || row.shot === 'face' || row.shot === 'aerial' || (!row.who.roles.length && !row.who.crowd)) return null;
  const mid = b.dur / 2;
  let best = mid;
  if (b.voWords?.length) {
    let gap = Infinity;
    for (const w of b.voWords) {
      const at = b.voStart + w;
      if (at < SPLIT_PART || at > b.dur - SPLIT_PART) continue;
      if (Math.abs(at - mid) < gap) {
        gap = Math.abs(at - mid);
        best = at;
      }
    }
  }
  return best;
}

/** Whether a split row's second half cuts to the second person's face. */
function reactionCut(row: Row, i: number, st: Standing): boolean {
  const [r0, r1] = row.who.roles;
  if (!r0 || !r1 || st.actors.length < 2 || hash(i * 5.3 + 0.7) > 0.55) return false;
  if (r1.to === 'off' || r1.to === 'back' || r1.to === 'in' || r1.turn === 'back') return false;
  if (SPEED[r0.move] || SPEED[r1.move] || TOGETHER_GAP[r0.move]) return false;
  if (['top', 'thing', 'thru', 'eyes', 'face', 'it'].includes(row.shot)) return false;
  const a1 = st.actors[1];
  return Math.abs(a1.y ?? 0) < 0.5 && !a1.rope;
}

/** The second angle of a split row: nearer after a wide one, wider after a near one (never over the shoulder, which
 *  turns the people round). */
function altShot(row: Row): TownShot {
  const m = row.who.roles.length;
  if (!m) return row.shot === 'high' ? 'wide' : 'high';
  const walking = !!SPEED[row.who.roles[0].move];
  if (walking) return row.shot === 'full' ? 'wide' : 'full';
  switch (row.shot) {
    case 'aerial':
      return 'wide';
    case 'wide':
    case 'high':
      return 'mid';
    case 'full':
      return 'close';
    case 'mid':
      return m >= 2 ? 'full' : 'close';
    case 'close':
    case 'over':
      return 'mid';
    case 'low':
    case 'eyes':
      return 'close';
    case 'thing':
    case 'thru':
      return 'mid';
    case 'top':
      return 'full';
    default:
      return 'low';
  }
}

/** What the thru shot looks through, near the lens and out of focus: bars (a cage, a cell, a fence), a window frame
 *  indoors, leaves in the wilds. Drawn dark and blurred over the picture's edges, drifting a little. */
function foreground(ctx: Ctx, row: Row, i: number, local: number): void {
  const indoor = townIndoor(row.place);
  const caged = row.props.some((p) => p.kind === 'cage');
  const kind = caged ? 'bars' : indoor ? 'window' : hash(i * 3.1) > 0.5 ? 'leaves' : 'bars';
  const drift = Math.sin(local * 0.6 + i) * W * 0.012 + local * W * 0.006;
  const dark = row.mood === 'night' ? 'rgba(4,5,10,0.96)' : 'rgba(14,12,10,0.94)';
  ctx.save();
  ctx.filter = `blur(${Math.round(W * 0.012)}px)`;
  ctx.fillStyle = dark;
  if (kind === 'bars') {
    const n = 3;
    for (let k = 0; k < n; k++) {
      const x = (k === 0 ? -0.02 : k === 1 ? 0.83 : 0.36 + (hash(i) - 0.5) * 0.1) * W + drift;
      const w = (k === 2 ? 0.05 : 0.14) * W;
      if (k === 2 && hash(i * 5) > 0.5) continue;
      ctx.fillRect(x, -20, w, H + 40);
    }
  } else if (kind === 'window') {
    const f = W * 0.1;
    ctx.fillRect(-20 + drift, -20, f, H + 40);
    ctx.fillRect(W - f + 20 + drift, -20, f, H + 40);
    ctx.fillRect(-20, -20, W + 40, H * 0.08);
    ctx.fillRect(-20, H * 0.9, W + 40, H * 0.12);
    ctx.fillRect(W * 0.49 + drift, -20, W * 0.035, H + 40);
  } else {
    for (let k = 0; k < 14; k++) {
      const left = k % 2 === 0;
      const y = (hash(i * 7 + k) * 1.1 - 0.05) * H;
      const x = (left ? -0.06 + hash(k * 3 + i) * 0.16 : 0.86 + hash(k * 5 + i) * 0.18) * W + drift;
      const r = (0.07 + hash(k + i * 2) * 0.07) * W;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.6, r * 0.7, (hash(k * 9) - 0.5) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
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
  const worldSrc = str(env.fields, 'world');
  if (worldSrc !== curMadeSrc) {
    curMadeSrc = worldSrc;
    curMade = parseWorld(worldSrc);
  }
  const st = standing(beats, all, i, t, cast, seed, thingKind);
  // A long line gets a second angle on a word near its middle, so no shot runs much past two seconds.
  const cut = splitAt(b, row);
  const second = cut !== null && local >= cut;
  // Reaction cut (2026-12-12): in about half the long lines with two people, the second angle is the other one's face
  // instead, the way a show cuts to the one listening.
  const react = second && reactionCut(row, i, st);
  const shotRow = react ? { ...row, shot: 'close' as TownShot } : second ? { ...row, shot: altShot(row) } : row;
  const through = cut === null ? local / b.dur : second ? (local - cut) / (b.dur - cut) : local / cut;
  flatPeople = str(env.fields, 'people') === 'flat';
  const cam = camOf(shotRow, second ? i + 0.5 : i, react ? { ...st, actors: [st.actors[1], st.actors[0], ...st.actors.slice(2)] } : st, clamp01(through));
  const out = renderTown({ t, place: row.place, mood: row.mood, cam, dof: shotRow.shot === 'mid' || shotRow.shot === 'close' || shotRow.shot === 'over' || shotRow.shot === 'face' || shotRow.shot === 'it' || shotRow.shot === 'eyes' || shotRow.shot === 'thing' || shotRow.shot === 'thru', actors: st.actors, crowd: st.crowd, thing: st.thing, objects: st.objects, locals: st.locals, made: curMade, planes: row.planes, events: eventsOf(all, beats, i, t, st.objects), flat: str(env.fields, 'people') === 'flat' }, hi);
  // Red: the shapes have to stay readable under the red, so a night picture is lifted first.
  const lift = row.mood === 'night' ? 2.6 : row.mood === 'day' ? 1.1 : 1.6;
  if (row.grade) ctx.filter = row.grade === 'red' ? `grayscale(1) contrast(1.3) brightness(${lift})` : 'grayscale(1) contrast(1.1)';
  ctx.drawImage(out.canvas, 0, 0, W, H);
  ctx.filter = 'none';
  if (shotRow.shot === 'thru') foreground(ctx, row, i, local);
  gradeOver(ctx, row.grade);
  // Darker towards the bottom, where the platform's own text sits.
  const g = ctx.createLinearGradient(0, H * 0.74, 0, H);
  g.addColorStop(0, 'rgba(6,6,10,0)');
  g.addColorStop(1, 'rgba(6,6,10,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.74, W, H * 0.26);

  // A shocked close face or a scream: speed lines burst in from the edges for a moment.
  const near = shotRow.shot === 'close' || shotRow.shot === 'mid' || shotRow.shot === 'face' || shotRow.shot === 'it';
  if (near && out.thing && row.who.it === 'scream') focusLines(ctx, out.thing.x, out.thing.y, local, i, 1.2);
  else if (near && out.heads[0] && row.who.roles[0]?.face === 'shock') focusLines(ctx, out.heads[0].x, out.heads[0].y, local, i);

  // What floats over heads.
  out.heads.forEach((head, k) => {
    townMarks(ctx, head, row.who.roles[k]?.face ?? '', local);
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
// The 2.5D style: the same engine, its people drawn flat.
registerPreset('flat', draw);
