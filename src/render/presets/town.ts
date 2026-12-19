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
  isTownAnimal,
  isTownLandmark,
  HIST_HOMES,
  HIST_OBJECTS,
  type HistObject,
  type TownAnimal,
  type TownLandmark,
  isTownFace,
  type TownFace,
  type TownPlace,
  type TownProp,
  type TownShot,
  TOWN_INSERTS,
  TOWN_OBJECTS,
  type TownThing,
  type TownWho,
  type TownHeld,
  DOOR_KNOCKS,
  DOOR_OPEN_AT,
  DOOR_SLAM_AT,
  DOOR_STATES,
  THROW_FLIGHT,
  THROW_RELEASE,
} from '@shared/town';
import { mouthAt } from '../char3d';
import { drawMap, hasMap, loadMap } from './townMap';
import { eraOf } from '@shared/eras';
import { footRect, grow, histObjectFoot, inRect, landmarkFoot, overlap, type Rect } from '../kit/footprint';
import { animalSize } from '../flatAnimals';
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
import { THING_HEIGHT, TOWN_LOCAL_POOL, townSolidRects, townSightSolids, type Solid, TOWN_SEATS, TOWN_SPOT, type TownSeat, type TownLocal, loadTownSurfaces, renderTown, townCrowdReach, townCrowdTravel, streetRoomBehind, townIndoor, type TownActor, type TownCam, type TownFrame, type TownHead } from '../town3d';
import { applyView, fxMoves, fxPost, fxView } from './fx';
import { bigWord, bubble, mark } from './blox';
import { focusLines, townMarks } from './townMarks';
import { captions, redditCard, wordTimesOf } from './narrated';
import { FONT, H, W, clamp01, easeOut, font, lerp, markLightFrame, prog, registerPreloader, registerPreset, wrap, type Ctx, type Env } from '../engine';

// The town's real surfaces (town3d.ts loadTownSurfaces) load before frames are drawn for good.
registerPreloader(async (fields) => {
  if (fields.toon !== 'town') return;
  await loadTownSurfaces();
});
// The map data, only for a story with a map cut-in.
registerPreloader(async (fields) => {
  if (hasMap(String(fields.beats ?? ''))) await loadMap();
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
const TOGETHER_GAP: Partial<Record<TownMove, number>> = { give: 1.15, hug: 0.62, shake: 0.95, whisper: 0.55, push: 0.85, drag: 0.95, throw: 2.6 };
/** What the other one does, when the row leaves them idle. */
const TOGETHER_REPLY: Partial<Record<TownMove, TownMove>> = { give: 'take', hug: 'hug', shake: 'shake', whisper: 'listen', push: 'shoved', drag: 'dragged', throw: 'cower' };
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

export interface Row {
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
  /** Every baby held in the row cries. */
  babycry: boolean;
  /** The row has the big title word (the camera leaves room over the heads for it), or a Reddit post card. */
  title: boolean;
  card: boolean;
  /** The things in the row that the line names (the camera keeps them in the picture). */
  named: string[];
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
  // The world first, so everything worked out from these rows (where people stand, the title word) is for this world;
  // and in the key, so a new world gets new rows (and with them new staging).
  const worldSrc = str(f, 'world');
  if (worldSrc !== curMadeSrc) {
    curMadeSrc = worldSrc;
    curMade = parseWorld(worldSrc);
  }
  const key = `${str(f, 'beats')}\u0001${str(f, 'set')}\u0001${str(f, 'time')}\u0001${str(f, 'people')}\u0001${worldSrc}`;
  const flat = str(f, 'people') === 'flat';
  if (memo && memo.key === key && memo.rows.length === beats.length) return memo.rows;
  let place: TownPlace = isTownPlace(str(f, 'set')) ? (str(f, 'set') as TownPlace) : 'street';
  let mood: TownMood = isTownMood(str(f, 'time')) ? (str(f, 'time') as TownMood) : 'day';
  let crowdN = 12;
  let form: TownForm = 'fan';
  let last: TownShot | '' = '';
  let nearRun = 0;
  let cutaways = 0;
  // Wides of a crowd in a row (2026-12-14: five near-identical crowd wides in the first ten seconds).
  let wideRun = 0;
  // A world of its own owed its look from the air: the first row opens on a face instead (2026-12-14, the opener
  // was the world with its people as specks), the air shot comes right after it.
  let owed: TownPlace | '' = '';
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
    const headWords = b.headline.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/);
    // The first shot is a face with the place behind it, never the place from far off or a back (2026-12-14).
    if (i === 0 && m && (asked === 'aerial' || asked === 'wide' || asked === 'top' || asked === 'high' || asked === 'over')) shot = 'mid';
    else if ((TOWN_SHOTS as readonly string[]).includes(asked)) shot = asked;
    else if (!m) shot = who.it ? 'it' : 'wide';
    // A world of its own opens on the world itself, from the air (the world is the hook), like every first visit there.
    else if (i === 0 && TOWN_SHOWPIECES.includes(place) && !shown.has(place)) {
      shot = 'mid';
      owed = place;
    } else if ((place !== before || owed === place) && TOWN_SHOWPIECES.includes(place) && (!shown.has(place) || owed === place)) shot = 'aerial';
    else if (i === 0) shot = 'mid';
    else if (place !== before) shot = who.crowd ? 'wide' : 'full';
    else {
      // Mostly the people, near: a medium shot or a face, with the place now and then (2026-12-11, the five channels
      // with 2-35M views a Short: most frames are a character from the waist or the shoulders up, a face filling
      // the picture at every feeling, a wide shot only to show where we are).
      // 2.5D (2026-12-14, the user: "further back", after Segment Zero and Coded Shorts): mostly the whole person in
      // their place, the world around them; a face only now and then.
      const pool: TownShot[] = who.it
        ? ['it', 'low', 'face', 'over', 'mid', 'close', 'it']
        : flat
          ? m >= 2
            ? ['full', 'mid', 'over', 'wide', 'mid', 'close', 'full', 'low', 'mid', 'high']
            : ['full', 'mid', 'close', 'wide', 'mid', 'low', 'full', 'high', 'mid', 'close']
          : m >= 2
            ? ['mid', 'over', 'close', 'mid', 'full', 'over', 'close', 'mid', 'wide', 'low']
            : ['mid', 'close', 'mid', 'full', 'close', 'low', 'mid', 'close', 'wide', 'high'];
      let k = Math.floor(hash(i * 7.3 + 1.1 + salt) * pool.length);
      if (pool[k] === last) k = (k + 1) % pool.length;
      shot = pool[k];
      if (walking && (shot === 'close' || shot === 'low' || shot === 'high')) shot = last === 'full' ? 'wide' : 'full';
      if (who.crowd && shot === 'close' && last !== 'wide') shot = 'wide';
    }
    if (shot === 'aerial' || i > 0) owed = owed === place && shot !== 'aerial' && i === 0 ? owed : '';
    if (shot === 'over' && m < 2 && !who.it) shot = last === 'mid' ? 'close' : 'mid';
    // Never a back in the first seconds.
    if (shot === 'over' && i < 2) shot = 'mid';
    // A line that names what they hold, seen near: the thing in their hands, with their face (2026-12-14: "baby" on a
    // face with no baby).
    const held = who.roles[0]?.held;
    if (held && !(TOWN_SHOTS as readonly string[]).includes(asked) && (shot === 'close' || shot === 'mid') && headWords.includes(held)) shot = 'thing';
    // A landmark the line brings in: the look past the people at it, the first time.
    const newLm = props.find((p) => isTownLandmark(p.kind) && !(i > 0 && before === place && townProps(beats[i - 1].b).some((q) => q.kind === p.kind)));
    if (newLm && m && !(TOWN_SHOTS as readonly string[]).includes(asked) && shot !== 'aerial' && headWords.some((w) => w.length > 3 && newLm.kind.includes(w))) shot = 'wide';
    // No more than two crowd wides in a row: then from above, then closer.
    if (shot === 'wide' && (who.crowd || !m) && wideRun >= 2) shot = m ? 'full' : 'high';
    wideRun = shot === 'wide' && (who.crowd || !m) ? wideRun + 1 : 0;
    if (shot === 'it' && !who.it) shot = 'wide';
    if (shot === 'face' && !who.it) shot = m ? 'close' : 'wide';
    if ((shot === 'eyes' || shot === 'thru' || shot === 'top') && !m) shot = 'wide';
    if (shot === 'eyes' && walking) shot = 'full';
    if (shot === 'thing' && !props.some((p) => (TOWN_OBJECTS as readonly string[]).includes(p.kind)) && !who.roles[0]?.held) shot = m ? 'close' : 'wide';
    // A fleet, a smoke column or a wave is far behind the people: a shot from above or up close would miss it.
    if (b.tags.some((g) => /^do=(?:arrive|smoke|wave)/.test(g)) && (shot === 'high' || shot === 'close' || shot === 'face' || shot === 'aerial')) shot = 'wide';
    // A cutaway after four near shots in a row (the user, 2026-12-13: too many talking faces): the thing they talk
    // about filling the screen, or the place from above, then back to the faces. Only where the row left it to us.
    const near = shot === 'mid' || shot === 'close' || shot === 'face' || shot === 'over' || shot === 'low' || shot === 'eyes';
    if (near && nearRun >= 4 && !(TOWN_SHOTS as readonly string[]).includes(asked) && !walking) {
      const thing = props.some((p) => (TOWN_OBJECTS as readonly string[]).includes(p.kind)) || !!who.roles[0]?.held;
      shot = thing ? 'thing' : (['high', 'wide', 'top'] as TownShot[])[cutaways++ % 3];
    }
    nearRun = shot === 'mid' || shot === 'close' || shot === 'face' || shot === 'over' || shot === 'low' || shot === 'eyes' ? nearRun + 1 : 0;
    last = shot;
    shown.add(place);
    const insert = props.find((p) => (TOWN_INSERTS as readonly string[]).includes(p.kind) && p.value) ?? null;
    const grade: Row['grade'] = b.tags.includes('grade=red') ? 'red' : b.tags.includes('grade=gray') ? 'gray' : '';
    // The last shot is near, not the place from far off.
    if (i === beats.length - 1 && m && !(TOWN_SHOTS as readonly string[]).includes(asked) && (shot === 'wide' || shot === 'high' || shot === 'aerial' || shot === 'top')) shot = 'mid';
    return { named: [...props.filter((p) => headWords.includes(p.kind)).map((p) => p.kind), ...(held && headWords.includes(held) ? [held] : [])], title: !!b.a.replace(/\*/g, '').trim(), card: b.tags.includes('card'), place, mood, who, props, insert, grade, shot, crowdN, form, still: b.tags.includes('still'), alone, push: b.tags.includes('push'), planes: b.tags.includes('planes'), roll: b.tags.includes('roll'), babycry: b.tags.includes('babycry'), does: b.tags.filter((g) => g.startsWith('do=')).map((g) => { const [kind, what] = g.slice(3).split(':'); return { kind: kind as TownDo, what: what ?? '' }; }) };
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

// 2.5D (2026-12-14, the user: busier sets, people doing things): a few more of them at work, further back.
const FLAT_LOCALS: Partial<Record<TownPlace, LocalSpec[]>> = {
  square: [{ at: [5.6, -6.6], yaw: -20, move: 'sweep' }, { at: [-6.2, -7.2], yaw: 30, move: 'read' }],
  shops: [{ at: [6.4, -1.3], yaw: -60, move: 'sweep' }],
  school: [{ at: [5.4, -6.2], yaw: -20, move: 'read' }],
  park: [{ at: [5.6, -6.4], yaw: -30, move: 'dig' }],
  farm: [{ at: [-3.8, -5.8], yaw: 30, move: 'dig' }, { at: [5.6, -6.8], yaw: -30, move: 'lift' }],
  castle: [{ at: [-2.4, -7.2], yaw: 20, move: 'sweep' }],
  airfield: [{ at: [-4.4, -5.4], yaw: 40, move: 'hammer' }],
  shore: [{ at: [-4.6, -5.6], yaw: 30, move: 'dig' }],
};

function localsOf(row: Row, t: number, taken: Array<{ x: number; z: number }>): TownLocal[] {
  const specs = [...(LOCALS[row.place] ?? []), ...((flatPeople && FLAT_LOCALS[row.place]) || [])];
  if (!specs.length) return [];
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
    out.push({ k: first + j * 3, x, z, yaw, move: sp.move, held: sp.held ?? '', pace: sp.walk ? 1.25 : undefined });
  });
  return out;
}

/** Where the people of a shot stand, from the place's spot (the first one is who the camera is on). */
function spots(m: number, _i: number): Array<{ x: number; z: number; yaw: number }> {
  // One person: a little turned, the same way every line (it flipped every cut, 2026-12-14).
  if (m <= 1) return [{ x: 0, z: 0, yaw: 9 }];
  // Two: one a step nearer than the other and turned to each other, open to the camera (2026-12-14: side by side
  // facing the lens read as a class photo, and a tall picture cannot hold two people side by side).
  if (m === 2) return [{ x: -0.78, z: 0.32, yaw: 38 }, { x: 0.82, z: -0.38, yaw: -42 }];
  if (m === 3) return [{ x: -1.2, z: 0.15, yaw: 30 }, { x: 0.35, z: -0.5, yaw: -8 }, { x: 1.6, z: 0, yaw: -36 }];
  const out = [{ x: 0, z: 0.5, yaw: 0 }];
  for (let k = 1; k < m; k++) {
    // An arc behind the lead with the middle of it left open (2026-12-14: with four, one stood right behind them).
    const q = Math.floor((k - 1) / 2);
    const ang = (k % 2 ? -1 : 1) * (0.45 + q * 0.42);
    const x = Math.sin(ang) * 2.4;
    const z = -Math.cos(ang) * 1.5 - 0.3;
    out.push({ x, z, yaw: (Math.atan2(-x, 0.5 - z) * 180) / Math.PI });
  }
  return out;
}

/** Everyday things with a spot of their own (2026-12-13): the counter between the first two (one on each side, facing
 *  each other across it), the meal table in the middle (whoever sits sits at it), a car back out of the way. */
function ownSpot(kind: string, row: Row): { x: number; z: number } | null {
  const m = row.who.roles.length;
  if (kind === 'counter') {
    if (m < 2) return { x: 1.6, z: -0.7 };
    const sp = spots(m, 0);
    return { x: (sp[0].x + sp[1].x) / 2, z: Math.min(sp[0].z, sp[1].z) - 0.66 };
  }
  if (kind === 'meal') return { x: 0, z: -0.35 };
  // Outdoors a car stands beside them on the road side (towards the camera); indoors (a garage, a lot) further back.
  if (kind === 'car') return townIndoor(row.place) ? { x: 3.4, z: -3.6 } : { x: 3.7, z: 1.6 };
  if (kind === 'cart') return { x: 2.0, z: 0.5 };
  return null;
}

/** The history things (an anvil, a press, a market stall) are bigger than the everyday ones (2026-12-14): each goes on
 *  the first spot around the people where its whole footprint is clear of them and of the things already standing,
 *  so a stall is never put on top of whoever is in the line. From the place's spot, the same in the staging and the
 *  picture. */
const HIST_SPOTS: Array<[number, number]> = [[2.1, -1.2], [-2.7, -1.7], [2.8, -3], [-3, -3.4], [0, -3.2], [4.4, -1.4], [-4.6, -1.2], [4.2, -4.6], [-4.4, -4.8], [0.4, -5.4], [6.2, -3], [-6.4, -3]];
const histMemo = new WeakMap<Row, Map<string, { x: number; z: number; r: Rect }>>();
const isHistObject = (k: string): k is HistObject => (HIST_OBJECTS as readonly string[]).includes(k);
function histPlaces(row: Row): Map<string, { x: number; z: number; r: Rect }> {
  const hit = histMemo.get(row);
  if (hit) return hit;
  const out = new Map<string, { x: number; z: number; r: Rect }>();
  const people = spots(row.who.roles.length, 0);
  // The everyday things take the first of the usual spots in turn: keep off those.
  const plain = row.props.filter((q) => (TOWN_OBJECTS as readonly string[]).includes(q.kind) && !isHistObject(q.kind) && !ownSpot(q.kind, row) && q.kind !== 'stage' && q.kind !== 'rope' && q.kind !== 'crack').length;
  const taken: Rect[] = [[2.1, -1.2], [-2.7, -1.7], [4, -2.9]].slice(0, plain).map(([x, z]) => ({ x0: x - 0.7, x1: x + 0.7, z0: z - 0.7, z1: z + 0.7 }));
  for (const q of row.props) {
    if (!isHistObject(q.kind) || out.has(q.kind)) continue;
    const f = histObjectFoot(q.kind);
    const bad = (x: number, z: number): number => {
      const r = footRect(f, x, z, 0);
      return people.filter((o) => inRect(grow(r, 0.5), o.x, o.z)).length * 10 + taken.filter((t) => overlap(grow(r, 0.3), t)).length * 3;
    };
    const best = HIST_SPOTS.map(([x, z], k) => ({ x, z, k, b: bad(x, z) })).sort((a, b) => a.b - b.b || a.k - b.k)[0];
    const r = footRect(f, best.x, best.z, 0);
    taken.push(r);
    out.set(q.kind, { x: best.x, z: best.z, r });
  }
  histMemo.set(row, out);
  return out;
}

// ── Landmarks ───────────────────────────────────────────────────────────────
// (2026-12-14, the user: "invent props for most popular historical stuff, buildings and whatnot".) A landmark named
// in any row at a place stands there in every row at that place, so the shrine does not come and go between cuts.
const GATE_LM = new Set<TownLandmark>(['torii', 'arch']);
const FAR_LM: Partial<Record<TownLandmark, Array<[number, number]>>> = {
  pyramid: [[0, -72], [-58, -96], [52, -118]],
  greatwall: [[0, -56]],
  fuji: [[0, -330]],
  colosseum: [[0, -40]],
  aqueduct: [[0, -30]],
  mayan: [[0, -36]],
  ziggurat: [[0, -44]],
};
/** Homes stand in a row along the back like a street (cottage=4 is a village); the sky things fly. */
const HOME_LM = new Set<string>(HIST_HOMES);
const AIR_LM: Partial<Record<TownLandmark, number>> = { biplane: 13, zeppelin: 30, airballoon: 11 };
const BIG_LM = new Set<TownLandmark>(['longship', 'galleon', 'junk', 'locomotive', 'trebuchet', 'watermill', 'keep', 'chapel', 'shrine', 'pagoda', 'jcastle', 'temple', 'cathedral', 'lighthouse', 'clocktower', 'windmill', 'factory', 'stonehenge']);
const BIG_SLOTS: Array<[number, number]> = [[0, -15], [-14, -17], [14, -17]];
const SIDE_SLOTS: Array<[number, number]> = [[-7.5, -6.5], [7.5, -7.5], [-11, -11], [11, -12], [-15, -4], [15, -5], [-18, -12], [18, -13]];
/** How tall each landmark stands (world units), for the camera. */
const LM_HEIGHT: Partial<Record<TownLandmark, number>> = { logcabin: 7, cottage: 7, tudor: 10, adobe: 6, igloo: 4, yurt: 5, tipi: 7, minka: 9, machiya: 8, villa: 7, longhouse: 7, roundhut: 6, colonial: 11, victorian: 13, saloon: 9, chapel: 15, keep: 18, watchtower: 10, mayan: 24, ziggurat: 18, chinahouse: 9, longship: 12, galleon: 20, junk: 14, wagon: 4, carriage: 4, locomotive: 6, biplane: 3, zeppelin: 10, airballoon: 10, catapult: 5, trebuchet: 12, watermill: 9, torii: 7, shrine: 9.5, pagoda: 18, jcastle: 20, lanterns: 3, sakura: 7, bamboo: 11, fuji: 80, pyramid: 30, sphinx: 8, obelisk: 16, temple: 12, colosseum: 13, arch: 12, aqueduct: 16, greatwall: 14, stonehenge: 7, moai: 7, cathedral: 24, lighthouse: 19, clocktower: 28, windmill: 15, factory: 19, cannon: 2, tank: 3.6 };
/** The landmarks of the place being drawn (set before the camera is worked out). */
let lmNow: NonNullable<TownFrame['landmarks']> = [];
const lmCache = new WeakMap<Row[], Map<string, Array<{ kind: TownLandmark; n: number }>>>();
function landmarksOf(all: Row[], place: TownPlace): NonNullable<TownFrame['landmarks']> {
  if (townIndoor(place)) return [];
  let byPlace = lmCache.get(all);
  if (!byPlace) {
    byPlace = new Map();
    for (const r of all)
      for (const p of r.props) {
        if (!isTownLandmark(p.kind)) continue;
        const list = byPlace.get(r.place) ?? [];
        const n = Math.max(1, Math.min(8, Math.round(Number(p.value) || 1)));
        const had = list.find((l) => l.kind === p.kind);
        if (had) had.n = Math.max(had.n, n);
        else list.push({ kind: p.kind, n });
        byPlace.set(r.place, list);
      }
    lmCache.set(all, byPlace);
  }
  const list = byPlace.get(place);
  if (!list?.length) return [];
  const base = TOWN_SPOT[place];
  const out: NonNullable<TownFrame['landmarks']> = [];
  let big = 0;
  let side = 0;
  let homes = 0;
  const face = (x: number, z: number, k = 1): number => ((Math.atan2(-x, -z + 8) * 180) / Math.PI) * k;
  for (const { kind, n } of list) {
    const far = FAR_LM[kind];
    const air = AIR_LM[kind];
    if (air !== undefined) for (let i = 0; i < Math.min(n, 3); i++) out.push({ kind, i, x: base.x + (i - (Math.min(n, 3) - 1) / 2) * 16 + (kind === 'zeppelin' ? 0 : 4), y: air + i * 2.5, z: base.z - (kind === 'zeppelin' ? 46 : 22) - i * 6, yaw: 0 });
    // (The pyramid-sized homes, mayan and ziggurat, stand far back in their own slots: in the home row their bases
    // reached over where the people stand.)
    else if (HOME_LM.has(kind) && !BIG_LM.has(kind) && !far) for (let i = 0; i < Math.min(n, 6); i++) {
      const k2 = Math.min(n, 6);
      const x = k2 === 1 ? [0, 16, -16, 32, -32, 48][Math.min(5, homes++)] : (i - (k2 - 1) / 2) * 15 + homes * 6;
      out.push({ kind, i, x: base.x + x, z: base.z - 16 - Math.abs(x) * 0.12, yaw: face(x, -16, 0.35) });
    }
    else if (far) far.slice(0, kind === 'pyramid' ? n : 1).forEach(([x, z], i) => out.push({ kind, i, x: base.x + x, z: base.z + z, yaw: kind === 'pyramid' ? 0 : 0 }));
    else if (GATE_LM.has(kind)) for (let i = 0; i < (kind === 'torii' ? n : 1); i++) out.push({ kind, i, x: base.x, z: base.z + (kind === 'arch' ? -10 : -5.6 - i * 2.4), yaw: 0 });
    else if (BIG_LM.has(kind)) {
      const [x, z] = BIG_SLOTS[Math.min(big++, BIG_SLOTS.length - 1)];
      out.push({ kind, i: 0, x: base.x + x, z: base.z + z, yaw: face(x, z, 0.5) });
    } else if (kind === 'lanterns') for (let i = 0; i < n; i++) out.push({ kind, i, x: base.x + (i % 2 ? 3.4 : -3.4), z: base.z - 3 - Math.floor(i / 2) * 2.6, yaw: 0 });
    else if (kind === 'moai') for (let i = 0; i < n; i++) out.push({ kind, i, x: base.x + (i - (n - 1) / 2) * 3.4, z: base.z - 10 - Math.abs(i - (n - 1) / 2) * 0.5, yaw: 0 });
    else if (kind === 'cannon') {
      const [x, z] = SIDE_SLOTS[Math.min(side++, SIDE_SLOTS.length - 1)];
      for (let i = 0; i < n; i++) out.push({ kind, i, x: base.x + x + Math.sign(x) * i * 2.2, z: base.z + z - i * 0.6, yaw: face(x, z, 0.4) });
    } else
      for (let i = 0; i < n; i++) {
        const [x, z] = SIDE_SLOTS[Math.min(side++, SIDE_SLOTS.length - 1)];
        out.push({ kind, i, x: base.x + x, z: base.z + z, yaw: face(x, z, kind === 'sphinx' ? 0.3 : 0.6) });
      }
  }
  // Nothing stands where the people do (2026-12-14): each one's ground box is kept off the stage (where they stand,
  // and the lane they walk across) and off the ones placed before it, moving back and out until it is clear. The
  // gates and the lanterns line the way on purpose, and the far ones and the sky ones are nowhere near.
  const placed: Rect[] = [];
  for (const l of out) {
    if (l.y !== undefined || GATE_LM.has(l.kind) || l.kind === 'lanterns' || FAR_LM[l.kind]) continue;
    const f0 = landmarkFoot(l.kind);
    const f = l.kind === 'wagon' || l.kind === 'carriage' ? { ...f0, hw: f0.hw + 2.4, cx: f0.cx + 2.4 } : f0;
    let x = l.x - base.x;
    let z = l.z - base.z;
    for (let n = 0; n < 60; n++) {
      const r = footRect(f, x, z, l.yaw);
      if (!overlap(r, STAGE_RECT) && !placed.some((q) => overlap(grow(r, 0.8), q))) break;
      z -= 1;
      x *= 1.03;
    }
    l.x = base.x + x;
    l.z = base.z + z;
    placed.push(footRect(f, x, z, l.yaw));
  }
  return out;
}

/** Where the people stand and the lane they walk across: no landmark comes into it. */
const STAGE_RECT: Rect = { x0: -16, x1: 16, z0: -3.8, z1: 4.5 };

/** The beasts that pull a wagon or carriage at a place: the first draught animal any row there names, else oxen for a
 *  wagon and horses for a carriage. */
function teamOf(all: Row[], place: TownPlace, kind: 'wagon' | 'carriage'): TownAnimal {
  const DRAUGHT: TownAnimal[] = ['horse', 'ox', 'donkey', 'camel', 'cow'];
  for (const r of all) if (r.place === place) for (const q of r.props) if ((DRAUGHT as string[]).includes(q.kind)) return q.kind as TownAnimal;
  return kind === 'wagon' ? 'ox' : 'horse';
}

/** The ground the landmarks of a place take up, from its spot (for the staging: nobody walks into one). */
function lmRects(all: Row[], place: TownPlace): Rect[] {
  const base = TOWN_SPOT[place];
  return landmarksOf(all, place)
    .filter((l) => l.y === undefined && !GATE_LM.has(l.kind))
    .map((l) => footRect(landmarkFoot(l.kind), l.x - base.x, l.z - base.z, l.yaw));
}

/** Seats at a table or a meal: one each side facing each other, three quarters to the camera, then two behind it. */
function tableSeats(at: { x: number; z: number }): TownSeat[] {
  return [
    { x: at.x - 1.05, z: at.z + 0.05, yaw: 55, top: 0 },
    { x: at.x + 1.05, z: at.z + 0.05, yaw: -55, top: 0 },
    { x: at.x - 0.5, z: at.z - 1.1, yaw: 12, top: 0 },
    { x: at.x + 0.5, z: at.z - 1.1, yaw: -12, top: 0 },
  ];
}

/** Moves someone does without getting up: seated, they stay seated for these. */
/** Places where people sit unless the row says otherwise. */
const SIT_PLACES = new Set<TownPlace>(['cinema', 'diner', 'drive', 'living']);
const SEATED_OK = new Set<TownMove>(['sit', 'idle', 'talk', 'listen', 'think', 'sad', 'shock', 'laugh', 'facepalm', 'shrug', 'phone', 'eat', 'frozen', 'cross', 'type', 'whisper', 'sleep', 'lookback']);

/** Where the props of a row stand, next to the spot (the same places standing() puts them). */
function propSpots(row: Row): Map<string, { x: number; z: number }> {
  const out = new Map<string, { x: number; z: number }>();
  const SLOTS: Array<[number, number]> = [[2.1, -1.2], [-2.7, -1.7], [4, -2.9]];
  let slot = 0;
  const out1 = townIndoor(row.place) ? 1 : 1.5;
  for (const p of row.props) {
    if (!(TOWN_OBJECTS as readonly string[]).includes(p.kind) || out.has(p.kind)) continue;
    const own = ownSpot(p.kind, row);
    if (own) out.set(p.kind, own);
    else if (isHistObject(p.kind)) out.set(p.kind, histPlaces(row).get(p.kind)!);
    else if (p.kind === 'stage') out.set(p.kind, { x: 0, z: -3.4 });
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
  /** Sitting in a seat (a room's own, or at a table): where, from the spot of the place. */
  seat?: TownSeat;
}

/** How far a point is from a box (0 inside it). */
const rectDist = (r: Rect, p: { x: number; z: number }): number => Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.z0 - p.z, 0, p.z - r.z1));

/** A walk from s to e stops where it would first go into something standing there (not one it started inside). */
function clipWalk(s: { x: number; z: number }, e: { x: number; z: number }, solid: Rect[]): { x: number; z: number } {
  const live = solid.filter((r) => !inRect(r, s.x, s.z));
  if (!live.length) return e;
  const n = Math.max(8, Math.ceil(Math.hypot(e.x - s.x, e.z - s.z) / 0.15));
  let last = { x: s.x, z: s.z };
  for (let k = 1; k <= n; k++) {
    const p = { x: s.x + ((e.x - s.x) * k) / n, z: s.z + ((e.z - s.z) * k) / n };
    if (live.some((r) => inRect(r, p.x, p.z))) return last;
    last = p;
  }
  return e;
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
  let seated = new Map<string, TownSeat>();
  all.forEach((row, i) => {
    if (i > 0 && all[i - 1].place !== row.place) {
      kept = new Map();
      seated = new Map();
    }
    const sp = spots(row.who.roles.length, i);
    const props = propSpots(row);
    // The seats of this row: the room's own, or around a meal or a table standing in it.
    const at = props.get('meal') ?? props.get('table');
    const seats: TownSeat[] = TOWN_SEATS[row.place] ?? (at ? tableSeats(at) : []);
    const seatOf = new Map<string, TownSeat>();
    for (const r of row.who.roles) {
      const was = seated.get(r.name);
      if (r.to || !seats.length) continue;
      if (was && SEATED_OK.has(r.move)) seatOf.set(r.name, was);
    }
    for (const r of row.who.roles) {
      // In a cinema, a diner, a car or on the couch people sit by default (2026-12-14: a whole cinema story was played
      // standing among the seats, hidden behind the row in front): anyone just being there takes a seat.
      const sits = r.move === 'sit' || (SIT_PLACES.has(row.place) && SEATED_OK.has(r.move) && r.move !== 'sleep' && r.turn !== 'back');
      if (r.to || !seats.length || !sits || seatOf.has(r.name)) continue;
      const taken = (q: TownSeat): boolean => [...seatOf.values(), ...seated.values()].some((o) => o === q);
      const free = seats.find((q) => !taken(q));
      if (free) seatOf.set(r.name, free);
    }
    for (const r of row.who.roles) {
      if (seatOf.has(r.name)) seated.set(r.name, seatOf.get(r.name)!);
      else seated.delete(r.name);
    }
    const starts = row.who.roles.map((r, k) => {
      const seat = seatOf.get(r.name);
      if (seat) return { x: seat.x, z: seat.z };
      const was = kept.get(r.name);
      // Indoors from the side of the room, half way to the front (never past the camera) (2026-12-14: in the cinema someone came
      // in through the side wall); outside from off to the side.
      if (r.to === 'in') return townIndoor(row.place) ? { x: (k % 2 ? 1 : -1) * 5.5, z: 3 } : { x: (k % 2 ? 1 : -1) * 7.5, z: sp[k].z };
      return was ? { x: was.x, z: was.z } : { x: sp[k].x, z: sp[k].z };
    });
    // A meal table takes up the middle: nobody is put fresh inside it (a counter stands between the first two on purpose).
    const blocked = [props.get('meal')].filter((p): p is { x: number; z: number } => !!p);
    // What stands in the place (2026-12-14): the history things and the landmarks. Nobody is put inside one, nobody
    // stays inside one, and whoever walks toward one stops at its edge.
    const solid = [...[...histPlaces(row).values()].map((h) => grow(h.r, 0.35)), ...lmRects(all, row.place).map((r) => grow(r, 0.45)), ...townSolidRects(row.place, curMade).map((r) => grow(r, 0.3))];
    const inSolid = (p: { x: number; z: number }): boolean => solid.some((r) => inRect(r, p.x, p.z));
    // Someone placed fresh never stands inside someone kept from an earlier row (2026-12-13: the narrator was put on
    // the very spot the mom had walked to, so they were one person and his bubble floated over her).
    row.who.roles.forEach((r, k) => {
      if (r.to === 'in' || seatOf.has(r.name)) return;
      // Someone still standing where an earlier line left them moves only if that is on top of someone before them in
      // this line (2026-12-14: two people kept on the same spot were one body, the one behind hidden).
      if (kept.has(r.name) && Math.min(99, ...starts.slice(0, k).map((o) => Math.hypot(o.x - starts[k].x, o.z - starts[k].z))) >= 0.9 && !inSolid(starts[k])) return;
      const near = (p: { x: number; z: number }): number => Math.min(...starts.filter((_, j) => j !== k).map((o) => Math.hypot(o.x - p.x, o.z - p.z)), ...blocked.map((o) => Math.hypot(o.x - p.x, o.z - p.z) - 0.2), ...solid.map((q) => rectDist(q, p) * 3), 99);
      if (near(starts[k]) >= 1.2) return;
      const cand = [...sp, ...sp.map((p) => ({ x: p.x + 1.7, z: p.z })), ...sp.map((p) => ({ x: p.x - 1.7, z: p.z })), { x: 2.4, z: 0.6 }, { x: -2.4, z: 0.6 }].map((p) => ({ x: p.x, z: p.z }));
      const best = cand.sort((a, b) => near(b) - near(a) || Math.abs(a.x) - Math.abs(b.x))[0];
      if (best) starts[k] = best;
    });
    const here = new Map<string, Block>();
    const pairs: Array<[number, number]> = [];
    row.who.roles.forEach((r, k) => {
      const s = starts[k];
      const seat = seatOf.get(r.name);
      if (seat) {
        here.set(r.name, { sx: seat.x, sz: seat.z, ex: seat.x, ez: seat.z, face: seat.yaw, seat });
        kept.set(r.name, { x: seat.x, z: seat.z, face: seat.yaw });
        return;
      }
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
      } else if (r.to === 'off') e = townIndoor(row.place) ? { x: s.x < 0 ? -5.5 : 5.5, z: 3 } : { x: s.x + (s.x < 0 ? -1 : 1) * 10, z: s.z };
      else if (r.to === 'back') e = townIndoor(row.place) ? { x: s.x * 0.6, z: -3.4 } : { x: s.x * 0.6, z: s.z - 16 };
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
      // To someone not in this line but still standing where they were: walk over to them there.
      else if (r.to && kept.has(r.to) && r.to !== r.name) toward(kept.get(r.to)!, 1.05);
      e = clipWalk(s, e, solid);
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

export interface Standing {
  actors: TownActor[];
  crowd: TownFrame['crowd'];
  thing: TownFrame['thing'];
  objects: TownFrame['objects'];
  locals: TownLocal[];
  flying?: TownFrame['flying'];
  mess?: TownFrame['mess'];
  /** Who is talking (index in actors), or -1: the camera's near shots are on them. */
  talker?: number;
}

/** A throw in a row (2026-12-13): who throws what, and where it lands (from the place's spot). At someone (to=name or
 *  the next one in the row) it lands at their feet; with nobody to throw at, across the room. */
interface Thrown { held: TownHeld; k: number; at: { x: number; z: number }; dir: number }
function throwOf(all: Row[], j: number): Thrown | null {
  const row = all[j];
  const roles = row.who.roles;
  const k = roles.findIndex((r) => r.move === 'throw' && !!r.held);
  if (k < 0) return null;
  const sp = spots(roles.length, j);
  const blk = blocking(all)[j];
  const pos = (q: number): { x: number; z: number } => {
    const b = blk.get(roles[q].name);
    return b ? { x: b.ex, z: b.ez } : { x: sp[q].x, z: sp[q].z };
  };
  const from = pos(k);
  const held = roles[k].held as TownHeld;
  const pk = partnerOf(roles, k);
  if (pk >= 0) {
    const to = pos(pk);
    const d = Math.hypot(to.x - from.x, to.z - from.z) || 1;
    return { held, k, at: { x: to.x - ((to.x - from.x) / d) * 0.45, z: to.z - ((to.z - from.z) / d) * 0.45 + 0.25 }, dir: Math.sign(to.x - from.x) || 1 };
  }
  const dir = from.x > 0.2 ? -1 : 1;
  return { held, k, at: { x: from.x + dir * 2.1, z: from.z - 1.6 }, dir };
}

/** How a door stands during a row: the way it was left at this place, or what the row does to it (open, close, slam,
 *  knock), timed by the row's own clock (the sounds go by the same times). */
function doorState(all: Row[], i: number, local: number): { open: number; jolt: number } {
  const val = (j: number): string => (all[j].props.find((q) => q.kind === 'door')?.value ?? '').trim().toLowerCase();
  let was = 0;
  for (let j = i - 1; j >= 0 && all[j].place === all[i].place; j--) {
    const v = val(j);
    if (!(DOOR_STATES as readonly string[]).includes(v)) continue;
    was = v === 'open' ? 1 : 0;
    break;
  }
  const ease = (x: number): number => x * x * (3 - 2 * x);
  const v = val(i);
  if (v === 'open') return { open: ease(clamp01((local - DOOR_OPEN_AT) / 0.6)), jolt: 0 };
  if (v === 'close') return { open: 1 - ease(clamp01((local - DOOR_OPEN_AT) / 0.55)), jolt: 0 };
  if (v === 'slam') {
    const k = clamp01((local - (DOOR_SLAM_AT - 0.12)) / 0.12);
    const after = local - DOOR_SLAM_AT;
    return { open: 1 - k * k, jolt: after > 0 ? Math.exp(-after * 6) * Math.sin(after * 55) : 0 };
  }
  if (v === 'knock') {
    let j = 0;
    for (const k of DOOR_KNOCKS) {
      const d = local - k;
      if (d >= 0 && d < 0.15) j = Math.max(j, Math.exp(-d * 28));
    }
    return { open: 0, jolt: j * 0.6 };
  }
  return { open: was, jolt: 0 };
}

function standing(beats: StoryBeat[], all: Row[], i: number, t: number, cast: Map<string, TownLook>, seed: string, thingKind: Exclude<TownThing, 'none'>, shotNow: TownShot = all[i].shot): Standing {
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
    const look = cast.get(r.name) ?? townLook('', townAutoLook(r.name, seed, curMade?.era ?? ''));
    let j = i;
    while (j > 0 && samePart(all[j - 1], row.place, r.name, r.move, r.turn)) j--;
    let e = i;
    while (e < all.length - 1 && samePart(all[e + 1], row.place, r.name, r.move, r.turn)) e++;
    const since = t - beats[j].start;
    const before = j > 0 && all[j - 1].place === row.place ? all[j - 1].who.roles.find((x) => x.name === r.name) : undefined;
    const blk = blocking(all)[i].get(r.name);
    if (blk?.seat) {
      const q = blk.seat;
      const wasSeated = !!before && (before.move === 'sit' || !!blocking(all)[i - 1]?.get(r.name)?.seat);
      const face: TownFace | '' = r.face || (isTownFace(r.move) ? r.move : '');
      const talk = r.move === 'talk' ? (voiced ? mouthAt(b.say, local, b.voStart, b.voDur) : mouthAt(b.headline, local, 0.1, Math.max(0.4, b.dur - 0.3))) : 0;
      return {
        id: r.name,
        look,
        move: 'sit',
        local: wasSeated ? t : since,
        from: wasSeated || !before ? null : before.move,
        fromLocal: j > 0 ? t - beats[j - 1].start : 0,
        blend: wasSeated ? 1 : prog(since, 0, 0.3),
        talk,
        x: base.x + q.x,
        z: base.z + q.z,
        y: q.top ? q.top - 0.24 * look.scale : 0,
        seated: q.top > 0,
        yaw: q.yaw,
        face,
        held: r.held,
      };
    }
    let x = base.x + (blk ? blk.sx : sp[k].x);
    let z = base.z + (blk ? blk.sz : sp[k].z);
    let yaw = r.turn === 'back' ? 180 + (k ? -14 : 12) : r.turn === 'left' ? -80 : r.turn === 'right' ? 80 : r.move === 'lookback' ? sp[k].yaw - 105 : blk?.face ?? sp[k].yaw;
    const v = SPEED[r.move];
    // Going somewhere (to=): they walk (or run) there from the start of the line, then do their move.
    let going: { move: TownMove; local: number; arrived: number } | null = null;
    // How fast they cover the ground, for their steps (poseBody's gait).
    let pace: number | undefined;
    if (blk && (blk.ex !== blk.sx || blk.ez !== blk.sz)) {
      const dist = Math.hypot(blk.ex - blk.sx, blk.ez - blk.sz);
      const gait: TownMove = r.move === 'run' ? 'run' : 'walk';
      const speed = Math.max((SPEED[gait] ?? 1.7) * look.scale, dist / Math.max(0.6, b.dur * 0.85));
      const t0 = 0.12;
      const arrive = t0 + dist / speed;
      const k1 = Math.min(1, Math.max(0, (local - t0) / (arrive - t0)));
      x = base.x + blk.sx + (blk.ex - blk.sx) * k1;
      z = base.z + blk.sz + (blk.ez - blk.sz) * k1;
      if (k1 < 1) {
        yaw = (Math.atan2(blk.ex - blk.sx, blk.ez - blk.sz) * 180) / Math.PI;
        pace = speed;
      }
      going = { move: k1 < 1 ? gait : r.move === 'walk' || r.move === 'run' ? 'idle' : r.move, local: k1 < 1 ? local : local - arrive, arrived: arrive };
    } else if (v) {
      const total = beats[e].start + beats[e].dur - beats[j].start;
      const speed = v * look.scale;
      pace = speed;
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
    if (going && !rope && move === r.move) return { id: r.name, pace, look, move: going.move, local: going.local, from: local < going.arrived ? (before ? before.move : null) : r.move === 'run' ? 'run' : 'walk', fromLocal: local < going.arrived ? local : going.arrived, blend: local < going.arrived ? prog(local, 0, 0.24) : prog(local - going.arrived, 0, 0.3), talk, x, z, y: lift, yaw, face: r.face, held: r.held };
    return { id: r.name, pace: move === r.move ? pace : undefined, look, move, local: since * (move !== r.move ? 2.4 : 1), from: move !== r.move ? null : before ? before.move : null, fromLocal: j > 0 ? t - beats[j - 1].start : 0, blend: move !== r.move ? 1 : prog(since, 0, 0.24), talk, x, z, y: lift, yaw, face: r.face, held: r.move === 'hang' && rope ? '' : r.held, rope };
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
  // Over the shoulder: the one in front turns to what the camera looks at, and the other one turns back to them,
  // cheated a little toward the lens (2026-12-14: the far one stood in profile). Only in the angle that is over the
  // shoulder (a long row's second angle is not: the one in front stood turned away in a medium shot).
  if (shotNow === 'over' && actors[0] && !row.who.roles[0].turn && !SPEED[row.who.roles[0].move]) {
    const to = actors[1] ?? thing;
    if (to) actors[0].yaw = (Math.atan2(to.x - actors[0].x, to.z - actors[0].z) * 180) / Math.PI;
    const r1 = row.who.roles[1];
    if (actors[1] && r1 && !r1.turn && !SPEED[r1.move] && !actors[1].seated) actors[1].yaw = (0.8 * Math.atan2(actors[0].x - actors[1].x, actors[0].z - actors[1].z) * 180) / Math.PI;
  }

  // How long the crowd has been at what it does (climbers get higher with it).
  let cj = i;
  while (cj > 0 && all[cj - 1].place === row.place && all[cj - 1].who.crowd?.move === row.who.crowd?.move) cj--;
  const crowd = row.who.crowd ? { n: row.crowdN, form: row.form, turn: row.who.crowd.turn, move: row.who.crowd.move, face: row.who.crowd.face, held: row.who.crowd.held, x: base.x, z: base.z + 0.2, seed: row.place.length * 3, local: t - beats[cj].start, climb: env.climb, back: row.place === 'street' ? streetRoomBehind(base.z + 0.2) : undefined } : null;
  const SLOTS: Array<[number, number]> = [[2.1, -1.2], [-2.7, -1.7], [4, -2.9]];
  let slot = 0;
  // Reaching for or peeking at something: it stands right beside them, so they are seen side on, not from behind.
  const lead = row.who.roles[0];
  const beside = !!lead && !lead.turn && !!actors[0] && (lead.move === 'reach' || lead.move === 'peek');
  const knocking = !!lead && !!actors[0] && lead.move === 'knock';
  const objects: TownFrame['objects'] = [];
  const pets = new Set<string>();
  for (const p of row.props) {
    if (isTownAnimal(p.kind)) {
      // One of a kind per owner: two people can each have their dog (2026-12-14; the renderer gives each its own cards).
      if (pets.has(`${p.kind}|${p.who}`)) continue;
      pets.add(`${p.kind}|${p.who}`);
      // Beside the person named before it, else in the next free spot.
      // Far enough out that a big one (a horse, a cow) stands clear of the person instead of behind them.
      const half = animalSize(p.kind).w / 2;
      const owner = p.who ? actors.find((a) => a.id === p.who) : undefined;
      const words = p.value.toLowerCase().split(/[\s+,]+/);
      if (owner && words.includes('leash')) {
        const moving = !!SPEED[owner.move];
        const dir = moving ? (Math.sin((owner.yaw * Math.PI) / 180) >= 0 ? 1 : -1) : owner.x < base.x - 0.3 ? -1 : 1;
        const pose = moving && !words.some((w) => w === 'bark' || w === 'growl' || w === 'sit' || w === 'lie') ? `${p.value} walk` : p.value;
        objects.push({ kind: p.kind, text: pose, x: owner.x + dir * (0.45 + half * 0.85), z: owner.z + 0.25, lead: actors.indexOf(owner), face: moving ? dir : undefined, owner: p.who });
      } else if (owner) objects.push({ kind: p.kind, text: p.value, x: owner.x + 0.7 + half, z: owner.z - 0.3, owner: p.who });
      else if (actors[0] && words.some((w) => w === 'bark' || w === 'growl')) {
        // Barking or growling at someone: out in front of them, side on, facing them.
        const side = actors[0].x > base.x + 0.5 ? -1 : 1;
        objects.push({ kind: p.kind, text: p.value, x: actors[0].x + side * (0.75 + half * 0.8), z: actors[0].z + 0.35, face: -side });
      }
      else {
        const [dx, dz] = SLOTS[Math.min(slot++, SLOTS.length - 1)];
        objects.push({ kind: p.kind, text: p.value, x: base.x + Math.sign(dx) * Math.max(Math.abs(dx), 0.8 + half), z: base.z + dz });
      }
      continue;
    }
    if (!(TOWN_OBJECTS as readonly string[]).includes(p.kind)) continue;
    if (objects.some((o) => o.kind === p.kind)) continue;
    const kind = p.kind as TownObject;
    if (kind === 'door') {
      // Someone knocking stands at it, half turned away; otherwise it stands where things stand.
      const d = doorState(all, i, local);
      if (knocking) objects.push({ kind, text: '', x: actors[0].x + 0.85, z: actors[0].z - 0.95, ...d });
      else {
        const [dx, dz] = SLOTS[Math.min(slot++, SLOTS.length - 1)];
        objects.push({ kind, text: '', x: base.x + dx, z: base.z + dz, ...d });
      }
      continue;
    }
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
    } else if (isHistObject(kind)) {
      const o = histPlaces(row).get(kind)!;
      objects.push({ kind, text: p.value, x: base.x + o.x, z: base.z + o.z });
    } else if (ownSpot(kind, row)) {
      const o = ownSpot(kind, row)!;
      objects.push({ kind, text: p.value, x: base.x + o.x, z: base.z + o.z });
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
  // A wagon or a carriage standing here has its team in front of it, in harness (2026-12-14): oxen for a wagon,
  // horses for a carriage, unless the story has other beasts here (a donkey, a camel, horses for the wagon).
  for (const L of landmarksOf(all, row.place)) {
    if (L.kind !== 'wagon' && L.kind !== 'carriage') continue;
    const team = teamOf(all, row.place, L.kind);
    const f = landmarkFoot(L.kind);
    const len = animalSize(team).w * 0.62;
    const a = (L.yaw * Math.PI) / 180;
    for (let j = 0; j < 2; j++) {
      // Along the shaft (+x of the vehicle, turned with it), the second one a step behind in depth.
      const along = f.cx + f.hw - len * 0.35 + j * 0.25;
      const side = j ? -0.9 : 0.5;
      objects.push({ kind: team, text: 'harness', x: L.x + Math.cos(a) * along + Math.sin(a) * side, z: L.z - Math.sin(a) * along + Math.cos(a) * side, face: 1 });
    }
  }
  const first = objects.find((o) => o.kind !== 'stage');
  if (beside && first) actors[0].yaw = (Math.atan2(first.x - actors[0].x, first.z - actors[0].z) * 180) / Math.PI;
  const door = objects.find((o) => o.kind === 'door');
  if (knocking && door) actors[0].yaw = (Math.atan2(door.x - actors[0].x, door.z - actors[0].z) * 180) / Math.PI;

  // A crying baby (flag babycry).
  if (row.babycry) for (const a of actors) if (a.held === 'baby') a.cry = true;

  // Throwing: it leaves the hand at THROW_RELEASE (by the row's own clock, so the sound lands with it), flies over in
  // THROW_FLIGHT, and what it leaves stays on the floor at this place for the rows after.
  const flying: NonNullable<TownFrame['flying']> = [];
  const th = throwOf(all, i);
  if (th && actors[th.k]) {
    const a = actors[th.k];
    if (a.move === 'throw') {
      a.local = local;
      a.from = null;
      a.blend = 1;
      if (partnerOf(row.who.roles, th.k) < 0) a.yaw = th.dir * 80;
      if (local >= THROW_RELEASE) {
        a.held = '';
        const u = (local - THROW_RELEASE) / THROW_FLIGHT;
        if (u < 1) {
          const x0 = a.x + th.dir * 0.3;
          const y0 = 1.95 * a.look.scale;
          const x1 = base.x + th.at.x;
          const z1 = base.z + th.at.z;
          flying.push({ held: th.held, x: x0 + (x1 - x0) * u, y: y0 + (0.08 - y0) * u * u + 2.4 * u * (1 - u), z: a.z + (z1 - a.z) * u, spin: u * Math.PI * 3 });
        }
      }
    }
  }
  const mess: NonNullable<TownFrame['mess']> = [];
  for (let j = i; j >= 0 && all[j].place === row.place && mess.length < 4; j--) {
    const tj = throwOf(all, j);
    if (!tj || (j === i && local < THROW_RELEASE + THROW_FLIGHT)) continue;
    mess.push({ held: tj.held, x: base.x + tj.at.x, z: base.z + tj.at.z, seed: j * 1.7 });
  }
  const locals = localsOf(row, t, [...actors, ...objects, ...(thing ? [thing] : [])]);
  const talker = row.who.roles.findIndex((r) => r.move === 'talk' || row.props.some((p) => p.kind === 'bubble' && p.who === r.name));
  // Someone walking in or out: the camera keeps room in front of them, the way they go (2026-12-14: one coming in was
  // caught at the edge of the picture; holding still on where they end up left the picture empty most of the line).
  const blkAll = blocking(all)[i];
  for (const r of row.who.roles) {
    const bk = blkAll.get(r.name);
    const a = actors.find((q) => q.id === r.name);
    if (!bk || !a) continue;
    if (r.to !== 'in' && r.to !== 'off' && r.to !== 'back') continue;
    const ex = base.x + bk.ex;
    const ez = base.z + bk.ez;
    const left = Math.hypot(ex - a.x, ez - a.z);
    if (left < 0.05) continue;
    const room = Math.min(0.7, left);
    holdOf.set(a, [a.x + ((ex - a.x) / left) * room, a.z + ((ez - a.z) / left) * room]);
  }
  return { actors, crowd, thing, objects, locals, flying, mess, talker };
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

/** From the script itself, so two stories do not get the same camera (set by shotFrame). */
let camSalt = 0;
/** What could stand between the camera and the people at this row's place (set by shotFrame). */
let sightNow: Solid[] = [];
/** The side and swing of a row's camera round the people (each row its own, from the script). */
const baseOrbit = (i: number): number => (hash(i * 3.7 + 0.4 + camSalt) > 0.5 ? 1 : -1) * (7 + 19 * hash(i * 1.7 + 2 + camSalt));

/** The shot just before this one at the same place (for the 30-degree rule), or null. */
interface PrevShot { shot: TownShot; lead: string; i: number }
function prevShot(all: Row[], beats: StoryBeat[], i: number, second: boolean): PrevShot | null {
  const row = all[i];
  if (second) return { shot: row.shot, lead: row.who.roles[0]?.name ?? '', i };
  const j = i - 1;
  if (j < 0 || all[j].place !== row.place) return null;
  const split = splitAt(beats[j], all[j]) !== null;
  return { shot: split ? altShot(all[j]) : all[j].shot, lead: all[j].who.roles[0]?.name ?? '', i: split ? j + 0.5 : j };
}

/** Where the camera frames someone walking in or out (see standing()). */
const holdOf = new WeakMap<TownActor, [number, number]>();

/** A shot's choices, made once at its first frame (2026-12-16: made again every frame, they flipped when someone
 *  stopped walking or turned, and the camera jumped in the middle of the shot). Who leads, which shot, who counts as
 *  on the set, the side the camera is on, and the framing (where it stands from what it looks at, the lens, the
 *  height in the picture). Each frame then follows the people with these and moves in. */
interface CamPlan {
  order: string[];
  shot: TownShot;
  down: number;
  pool: string[];
  o: string;
  orbit: number;
  fr: { off: V3; fov: number; fy: number } | null;
}
const planMemo = new WeakMap<Row[], Map<string, CamPlan>>();

/** The camera of a row. It starts a little far and moves in at one steady speed until the cut. With a plan, the
 *  shot's choices are the plan's; without one, they are made from this frame and handed back in made.plan. */
function camOf(row: Row, i: number, st: Standing, through: number, prev: PrevShot | null = null, plan: CamPlan | null = null, made?: { plan?: CamPlan }): TownCam {
  if (st.actors.some((a) => holdOf.has(a)))
    st = {
      ...st,
      actors: st.actors.map((a) => {
        const h = holdOf.get(a);
        return h ? { ...a, x: h[0], z: h[1] } : a;
      }),
    };
  // The near shots are on whoever is talking (2026-12-14: the camera was always on the first one named, so a close-up
  // went to the one listening while the bubble hung at the edge). Not when the first one is up a wall or off an edge.
  const tk = st.talker ?? -1;
  if (plan) {
    // The same lead and the same shot as at the shot's first frame.
    const first = plan.order.map((id) => st.actors.find((a) => a.id === id)).filter((a): a is TownActor => !!a);
    st = { ...st, actors: [...first, ...st.actors.filter((a) => !plan.order.includes(a.id))] };
    row = { ...row, shot: plan.shot };
  } else {
    if (tk > 0 && st.actors[tk] && (row.shot === 'close' || row.shot === 'eyes' || row.shot === 'low' || row.shot === 'mid') && Math.abs(st.actors[0].y ?? 0) < 0.3 && (STANDERS.has(st.actors[0].move) || st.actors[0].move === 'talk'))
      st = { ...st, actors: [st.actors[tk], ...st.actors.filter((_, k) => k !== tk)] };
    // A face shot of someone with their back to us is the back of a head filling the picture (2026-12-14): on whoever
    // else faces us, or wider if nobody does.
    const away = (a: TownActor): boolean => Math.cos(a.yaw * D) < -0.3;
    if (st.actors[0] && away(st.actors[0]) && (row.shot === 'close' || row.shot === 'eyes' || row.shot === 'low' || row.shot === 'mid')) {
      const k = st.actors.findIndex((a) => !away(a) && Math.abs(a.y ?? 0) < 0.3);
      if (k > 0) st = { ...st, actors: [st.actors[k], ...st.actors.filter((_, j) => j !== k)] };
      else if (row.shot !== 'mid') row = { ...row, shot: 'mid' };
    }
    // 2.5D: two people right up against each other (a whisper, a hug) seen over one shoulder is just the back of that one.
    if (flatPeople && row.shot === 'over' && st.actors[0] && PAIRED.has(st.actors[0].move)) row = { ...row, shot: 'mid' };
  }
  // Inside a car only the shots through the windshield work (low is under the dashboard, over is the back of a head).
  if (row.place === 'drive' && !['wide', 'full', 'mid', 'close'].includes(row.shot)) row = { ...row, shot: row.shot === 'eyes' || row.shot === 'face' ? 'close' : 'mid' };
  const base = TOWN_SPOT[row.place];
  const indoor = townIndoor(row.place);
  const a0 = st.actors[0];
  const k0 = a0 ? a0.look.scale : 1;
  // Sitting, kneeling and crouching bring the head down.
  const down = plan ? plan.down : a0 ? (a0.move === 'sit' || a0.move === 'type' ? 0.36 : a0.move === 'kneel' ? 0.6 : a0.move === 'cower' ? 0.55 : 0) * k0 : 0;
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
  // A crowd on the move: how far it has gone, so every shot of it goes along with it.
  const [gx, gz] = st.crowd ? townCrowdTravel(st.crowd, Math.min(tight ? 24 : 60, st.crowd.n), tight, indoor) : [0, 0];
  if (mob && reach) {
    F[0] = mob.x + gx;
    F[1] = mob.z - reach.back + gz;
  }
  // Whoever is still off at the side (walking in, or already gone off) does not pull the shot away from those on it.
  const onSet = plan ? st.actors.filter((a) => plan.pool.includes(a.id)) : st.actors.filter((a) => Math.abs(a.x - base.x) < 4.5);
  const pool = onSet.length ? onSet : st.actors;
  // The other one the waist-up shots lean toward (not someone still off at the side, walking in).
  const o1 = st.actors[1] && (plan ? plan.o === st.actors[1].id : Math.abs(st.actors[1].x - base.x) < 4.5) ? st.actors[1] : undefined;
  const cx = n ? pool.reduce((s, a) => s + a.x, 0) / pool.length : F[0];
  const cz = n ? pool.reduce((s, a) => s + a.z, 0) / pool.length : F[1];
  const spread = n > 1 ? Math.max(0, ...pool.map((a) => Math.hypot(a.x - cx, a.z - cz))) : mob && reach ? reach.r : 0;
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
  let orbit = baseOrbit(i);
  // The 30-degree rule: the same shot of the same person right after another swings well round, or it reads as a
  // jump in the picture.
  if (prev && prev.shot === row.shot && a0 && prev.lead === a0.id) {
    const po = baseOrbit(prev.i);
    if (Math.abs(orbit - po) < 30) orbit = -Math.sign(po || 1) * Math.max(Math.abs(orbit), 17);
  }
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
      dist = (flatPeople ? 2.8 : 1.2) * (0.75 + 0.25 * k0);
      camY = hh + 0.06 * k0;
      fov = 34;
      fy = 0.48;
      break;
    case 'thru': {
      // Waist up from further off, through what is in front (drawn over the picture, see foreground()).
      const o = o1;
      at = o ? [F[0] * 0.7 + o.x * 0.3, hh - 0.5, F[1] * 0.7 + o.z * 0.3] : [F[0], hh - 0.5, F[1]];
      dist = (n >= 2 ? 6.2 : 5.2) * (0.8 + 0.2 * k0) * (flatPeople ? 1.2 : 1);
      camY = hh + 0.3;
      fov = 46;
      fy = 0.45;
      break;
    }
    case 'thing': {
      // The object the story is about, big in the picture, the people small behind it.
      // What they hold, when the line names it, comes before what stands about.
      const heldNamed = !!a0?.held && row.named.includes(a0.held);
      const ob = heldNamed ? undefined : (st.objects.find((x) => row.named.includes(x.kind)) ?? st.objects.find((x) => x.kind !== 'rope' && x.kind !== 'stage') ?? st.objects[0]);
      const side = i % 2 ? 1 : -1;
      if (ob) {
        const heap = ob.kind === 'pile';
        const tall = heap ? 0.8 : ob.kind === 'statue' || ob.kind === 'door' || ob.kind === 'tent' || ob.kind === 'cage' ? 1.4 : ob.kind === 'sign' || ob.kind === 'board' ? 1.6 : 0.55;
        at = [ob.x, tall, ob.z];
        const fb = flatPeople ? 1.35 : 1;
        pos = [ob.x + side * (heap ? 1.6 : 1.1) * fb, tall + (heap ? 0.9 : 0.35) * fb, ob.z + (heap ? 4.2 : tall > 1 ? 3.2 : 2.1) * fb];
        fov = 48;
      } else if (row.who.roles[0]?.held === 'balloon') {
        // A balloon floats over their head on its string: look up at it from further back, the person under it
        // (aimed at the hands, the shot was all shirt: 2026-12-13).
        at = [F[0], hh + 1.0 * k0, F[1]];
        pos = [F[0] + side * 0.9, hh + 0.2 * k0, F[1] + 3.6];
        fov = 48;
      } else {
        // What they hold: low, near the hands.
        // (2.5D: from further off, the hands and the face both in the picture: from 1.5 the card's shirt filled it.)
        at = [F[0], hh - (flatPeople ? 0.6 : 0.75) * k0, F[1]];
        // (Blocky people too, 2026-12-14: from 1.5 the shot was all shirt.)
        if (!flatPeople) at = [F[0], hh - 0.45 * k0, F[1]];
        pos = flatPeople ? [F[0] + side * 1.0, hh - 0.3 * k0, F[1] + 3.4] : [F[0] + side * 1.0, hh - 0.2 * k0, F[1] + 3.0];
        fov = 44;
      }
      dist = 1;
      camY = pos[1];
      fy = 0.5;
      break;
    }
    case 'close':
      if (flatPeople) {
        // The head and the body to the waist, room over the head: never a face filling the picture.
        at = [F[0], hh - 0.42 * k0, F[1]];
        dist = 4.2 * (0.75 + 0.25 * k0);
        camY = hh + 0.12;
        fov = 44;
        fy = 0.46;
        break;
      }
      at = [F[0], hh - 0.04, F[1]];
      // Head and chest (2026-12-14: from 2.05 the head alone filled the picture and hats were cut off).
      dist = 2.5 * (0.75 + 0.25 * k0);
      camY = hh + 0.04;
      fov = 44;
      fy = 0.4;
      break;
    case 'full':
      at = [cx, 1.0 * k0, cz];
      // Far enough back that two people standing apart both fit the tall frame.
      // (Blocky people nearer, 2026-12-14: at 6 they filled under a third of the picture, the rest floor.)
      dist = flatPeople ? Math.max(7.4 + spread * 1.3, 2.4 + spread * 3.5) : Math.max(4.4 + spread * 1.2, 2 + spread * 3.3);
      // About chest high (2026-12-14: from over their heads, looking down, half the picture was floor); the framing
      // below puts their feet low in the picture and the place behind them over it.
      camY = indoor ? 1.45 : 1.6;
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
      at = [mob ? cx : base.x + (cx - base.x) * 0.6, indoor ? 1.6 : 1.9, base.z - (indoor ? 1.2 : 2.2) - (big && reach ? reach.back * 0.35 : 0) + (mob ? gz : 0)];
      dist = indoor ? 8.4 : 12.5 + (st.crowd ? 2.5 : 0) + (big && reach ? Math.min(6, reach.r * 0.55) : 0);
      camY = indoor ? 2.2 : 2.9 + (big && reach ? Math.min(3.2, reach.r * 0.4) : 0);
      fov = indoor ? 54 : 56;
      fy = 0.47;
      break;
    case 'low':
      at = th ? [F[0] * 0.45 + th.x * 0.55, Math.max(hh + 0.25, thH * 0.52), F[1] * 0.45 + th.z * 0.55] : [F[0], hh + 0.2, F[1]];
      // With the creature: from the ground in front of the one it stands over.
      if (th) pos = [F[0] + (i % 2 ? 1.5 : -1.5), 0.3, F[1] + 3.4];
      dist = flatPeople ? 4.6 : 2.5;
      camY = 0.32;
      fov = th ? 64 : 58;
      fy = th ? 0.5 : 0.44;
      break;
    case 'high':
      at = big && reach && st.crowd ? [st.crowd.x + gx, 0.9, st.crowd.z - reach.back + gz] : [cx, 0.9, cz];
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
      // On the same side of the two as every other shot (the camera side, toward +z): from the other side they swapped
      // places in the picture (2026-12-14).
      const side = Math.abs(dx) < 0.2 ? (i % 2 ? 1 : -1) : dx > 0 ? -1 : 1;
      // Further behind and well to the side, so the near one is a cheek and a shoulder at the edge, not the whole
      // picture (2026-12-14: blocky people from 2.2 behind and 0.8 aside filled the frame with a shirt).
      const ob = flatPeople ? 4.2 : 3.3;
      let os = flatPeople ? 2.1 : 1.4;
      const hy = flatPeople ? hh + 0.4 : hh - 0.1;
      const posAt = (o: number): V3 => [F[0] - (dx / len) * ob + (dz / len) * o * side, hy, F[1] - (dz / len) * ob - (dx / len) * o * side];
      pos = posAt(os);
      // The near head never over the far face: further to the side until they part.
      if (a0 && st.actors[1]) {
        const a1 = st.actors[1];
        for (let n = 0; n < 4; n++) {
          const c = { pos: posAt(os), at: T, fov: 50, fy: 0.42, roll: 0 };
          const p0 = projectCam(c, bodyOf(a0).head);
          const p1 = projectCam(c, bodyOf(a1).head);
          const r0 = Math.abs(p0.y - projectCam(c, [a0.x, bodyOf(a0).top, a0.z]).y) / ASPECT;
          const r1 = Math.abs(p1.y - projectCam(c, [a1.x, bodyOf(a1).top, a1.z]).y) / ASPECT;
          if (Math.abs(p0.x - p1.x) > (r0 + r1) * 1.05 || p0.d < 0.3) break;
          os += 0.45;
        }
        pos = posAt(os);
      }
      at = T;
      dist = 1;
      camY = pos[1];
      // The giant far off is as tall as the frame: look up at its chest, wide, the shoulder low in the picture.
      const big = !!to && 'kind' in to && to.kind === 'giant' && !indoor;
      if (big) at = [T[0], thH * 0.55, T[2]];
      fov = big ? 64 : 50;
      fy = big ? 0.36 : 0.42;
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
      // (Not toward someone still off at the side, walking in: the one on the set would leave the picture.)
      const o = o1;
      const dn = flatPeople ? 0.8 : 0.5;
      at = o ? [F[0] * 0.7 + o.x * 0.3, hh - dn, F[1] * 0.7 + o.z * 0.3] : [F[0], hh - dn + 0.02, F[1]];
      // 2.5D: the knees up and the place around them.
      dist = (n >= 3 ? 5 : n === 2 ? 4.4 : 3.7) * (0.8 + 0.2 * k0) * (flatPeople ? 1.7 : 1);
      // Eye high for blocky people, chest high for 2.5D (whole in the picture, the place behind them, not the floor).
      camY = flatPeople ? hh - 0.3 : hh + (indoor ? 0.1 : 0.2);
      fov = 54;
      fy = flatPeople ? 0.46 : 0.43;
    }
  }
  // Indoors the camera looks at the room, not after someone walking out through its wall (2026-12-14: a black frame).
  if (indoor) at = [Math.min(base.x + 4.6, Math.max(base.x - 4.6, at[0])), at[1], Math.min(base.z + 7, Math.max(base.z - 4, at[2]))];
  // Someone sitting: the camera over the seat backs in front of them (2026-12-14: in a cinema the row in front hid
  // everyone but the top of their heads).
  if (a0 && (a0.seated || a0.move === 'sit') && !pos) camY = Math.max(camY, hh + 0.45);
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
  // A row that names a landmark, seen wide: from behind the people, looking past them at it (2026-12-14), so the
  // pagoda or the pyramids fill the back of the frame and the people stand small in front.
  const lmRow = !pos && (row.shot === 'wide' || row.shot === 'aerial') ? row.props.find((p) => isTownLandmark(p.kind)) : undefined;
  const L0 = lmRow ? lmNow.find((l) => l.kind === lmRow.kind && l.i === 0) : undefined;
  if (L0) {
    const H = LM_HEIGHT[L0.kind] ?? 10;
    const cx0 = a0 ? cx : base.x;
    const cz0 = a0 ? cz : base.z;
    let ux = L0.x - cx0;
    let uz = L0.z - cz0;
    const dL = Math.hypot(ux, uz) || 1;
    ux /= dL;
    uz /= dL;
    const ahead = Math.min(dL * 0.5, 25);
    const back = Math.max(9, Math.min(14, H * 0.6));
    const side = hash(i * 3.1) > 0.5 ? 1 : -1;
    // Something in the sky (a zeppelin, a balloon): the camera stays low and tilts up at it, people at the bottom.
    const up = L0.y ?? 0;
    at = [cx0 + ux * ahead, up ? Math.min(up * 0.55, 16) : Math.max(2.2, Math.min(9, H * 0.3)), cz0 + uz * ahead];
    pos = [cx0 - ux * back - uz * side * 2.2, up ? 2.2 : 3.2, cz0 - uz * back + ux * side * 2.2];
    camY = pos[1];
    dist = 1;
    fov = 58;
    fy = 0.5;
    orbit = 0;
  }
  // Two people turned to each other: the camera on the side the first one faces, so it sees a face.
  if (!plan && a0 && (PAIRED.has(a0.move) || row.shot === 'close') && Math.abs(a0.yaw) > 10) orbit = Math.sign(a0.yaw) * (18 + 8 * hash(i * 2.9));
  if (!pos && plan) orbit = plan.orbit;
  else if (!pos) {
    if (indoor) orbit *= 0.55;
    // 2.5D: flat people lined up one behind the other hide whoever is at the back (the user, 2026-12-14: overlap).
    // Swing round until the others stand beside the one in the shot, not behind them.
    // (Not while anyone walks: the camera would jump mid-shot as they cross.)
    if (flatPeople && a0 && pool.length > 1 && !pool.some((q) => SPEED[q.move])) {
      const others = pool.filter((o) => o !== a0);
      const gap = (o: number): number => {
        const cx0 = at[0] + Math.sin(o * D) * dist;
        const cz0 = at[2] + Math.cos(o * D) * dist;
        const dx = a0.x - cx0;
        const dz = a0.z - cz0;
        const dl = Math.hypot(dx, dz) || 1;
        let worst = 9;
        for (const q of others) {
          const ex = q.x - cx0;
          const ez = q.z - cz0;
          if (ex * dx + ez * dz <= 0) continue;
          worst = Math.min(worst, Math.abs(dx * ez - dz * ex) / dl);
        }
        return worst;
      };
      if (gap(orbit) < 0.8) {
        let best = orbit;
        for (const o of [orbit + 28, orbit - 28, orbit + 50, orbit - 50]) if (gap(o) > gap(best) + 0.05) best = o;
        orbit = best;
      }
    }
  }
  if (!pos) pos = [at[0] + Math.sin(orbit * D) * dist, camY, at[2] + Math.cos(orbit * D) * dist];
  // The move in: one steady speed from the first frame to the cut.
  // Something happening holds the camera back, so the whole of it stays in the picture.
  const p = row.still || row.does.length ? 0.02 : row.push ? 0.3 : 0.1 + 0.13 * hash(i * 2.3 + 0.9 + camSalt);
  // Indoors the camera stays inside the room.
  const room = (q: V3): V3 => (indoor ? [Math.min(base.x + 5.4, Math.max(base.x - 5.4, q[0])), Math.min(5.2, q[1]), Math.min(base.z + 9.6, Math.max(base.z - 3.6, q[2]))] : q);
  // The framing check (2026-12-14): where everyone lands in the picture, before it is drawn.
  const solve = !!a0 && !up && !L0 && !(edgeA && row.shot !== 'wide' && row.shot !== 'aerial') && a0.move !== 'sleep' && a0.move !== 'fall' && !tug && a0.move !== 'pull' && row.place !== 'drive' && !['top', 'aerial', 'face', 'it'].includes(row.shot);
  let fr: CamPlan['fr'] = null;
  if (solve && a0 && plan) {
    // The framing worked out at the shot's first frame, kept where it is from what the camera looks at.
    if (plan.fr) {
      pos = [at[0] + plan.fr.off[0], at[1] + plan.fr.off[1], at[2] + plan.fr.off[2]];
      fy = plan.fr.fy;
      fov = plan.fr.fov;
    }
  } else if (solve && a0) {
    const got = frameShot(row, st, a0, pool, { pos, at, fov, fy, roll: 0 }, 1 - p / 2, room);
    pos = got.pos;
    fy = got.fy;
    fov = got.fov;
    fr = { off: [pos[0] - at[0], pos[1] - at[1], pos[2] - at[2]], fov, fy };
  }
  if (made && !plan) made.plan = { order: st.actors.map((a) => a.id), shot: row.shot, down, pool: onSet.map((a) => a.id), o: o1?.id ?? '', orbit, fr };
  const k = 1 + p / 2 - p * through;
  pos = [at[0] + (pos[0] - at[0]) * k, at[1] + (pos[1] - at[1]) * k, at[2] + (pos[2] - at[2]) * k];
  pos = room(pos);
  // A tilt only when the row asks for one (2026-12-14: three rows in ten tilted for no reason).
  const rolls = row.roll;
  const roll = rolls ? (hash(i * 5.1) > 0.5 ? 1 : -1) * (2 + 3 * hash(i * 9.7)) * (through - 0.5) * 2 : 0;
  return { pos, at, fov, roll, fy };
}

/** The framing of a shot (2026-12-14, after the camera research): everyone who belongs in it fully in the picture
 *  (pulled back until they fit), nobody cut in half at an edge (swung round until they are in or out), and the lead at
 *  the height the shot wants, with no face under the caption or under the big word. pos and the picture's height
 *  (fy) change; what is looked at does not. Checked at the nearest point of the move in (near). */
/** The biggest the head may be (of the picture's height) in a shot. The face, the eyes and a held thing are meant to be close. */
function HEAD_CAP(shot: TownShot): number {
  if (shot === 'eyes' || shot === 'face' || shot === 'thing' || shot === 'it') return 1;
  if (shot === 'close') return flatPeople ? 0.26 : 0.23;
  return flatPeople ? 0.2 : 0.17;
}

function frameShot(row: Row, st: Standing, a0: TownActor, pool: TownActor[], cam: TownCam, near: number, room: (p: V3) => V3): { pos: V3; fy: number; fov: number } {
  const shot = row.shot;
  const at = cam.at;
  let fov = cam.fov;
  const scaled = (pos: V3, k: number): V3 => room([at[0] + (pos[0] - at[0]) * k, at[1] + (pos[1] - at[1]) * k, at[2] + (pos[2] - at[2]) * k]);
  const turned = (pos: V3, deg: number): V3 => {
    const c = Math.cos(deg * D);
    const sn = Math.sin(deg * D);
    const dx = pos[0] - at[0];
    const dz = pos[2] - at[2];
    return [at[0] + dx * c + dz * sn, pos[1], at[2] - dx * sn + dz * c];
  };
  const camAt = (pos: V3, fy = cam.fy): TownCam => ({ ...cam, fov, pos: scaled(pos, near), fy });
  const head = (c: TownCam, a: TownActor): { x: number; y: number; d: number; rw: number; top: number; feet: number } => {
    const b = bodyOf(a);
    const h = projectCam(c, b.head);
    const top = projectCam(c, [b.head[0], b.top, b.head[2]]).y;
    return { ...h, rw: Math.abs(h.y - top) / ASPECT, top, feet: projectCam(c, b.feet).y };
  };
  // Who must be in it: everyone on the set in the shots of them all, the lead alone in the near ones, and what the
  // line names (2026-12-14: "baby" on a face with no baby).
  const group = shot === 'full' || shot === 'wide' || shot === 'mid' || shot === 'high' || shot === 'over';
  const must = group ? pool.filter((a) => Math.abs(a.y ?? 0) < 3) : [a0];
  if (!must.includes(a0)) must.push(a0);
  const named = st.objects.filter((o) => row.named.includes(o.kind));
  const fits = (pos: V3): boolean => {
    const c = camAt(pos);
    for (const a of must) {
      const h = head(c, a);
      if (h.d < 0.3 || h.x - h.rw < 0.06 || h.x + h.rw > 0.94) return false;
    }
    for (const o of named) {
      const q = projectCam(c, [o.x, 0.7, o.z]);
      if (q.d < 0.3 || q.x < 0.08 || q.x > 0.92) return false;
    }
    return true;
  };
  let pos = room(cam.pos);
  const most = flatPeople ? 1.45 : shot === 'close' || shot === 'eyes' ? 1.25 : 1.8;
  if (!fits(pos)) {
    for (let k = 1.07; k <= most + 1e-6; k *= 1.07)
      if (fits(scaled(cam.pos, k))) {
        pos = scaled(cam.pos, k);
        break;
      }
  }
  // Still not all in (a room's walls, or the most it may go back): a wider lens, up to 72 degrees.
  while (!fits(pos) && fov < 72) fov += 4;
  if (!fits(pos)) fov = cam.fov;
  // Not too close (2026-12-14, user: "zoomed in too far on characters for some scenes"; blocky close-ups had the head
  // at a third of the picture): the head at most this much of the picture's height at the closest point of the move.
  const cap = HEAD_CAP(shot);
  const headSize = (p0: V3): number => {
    const h = head(camAt(p0), a0);
    return h.d < 0.3 ? 0 : Math.abs(h.y - h.top) * 2.1;
  };
  if (cap < 1 && headSize(pos) > cap) {
    let k = 1;
    while (k < 2.2 && headSize(scaled(pos, k)) > cap) k *= 1.05;
    const q = scaled(pos, k);
    if (fits(q)) pos = q;
    // The room's walls stop it: a wider lens instead.
    while (headSize(pos) > cap && fov < 64) fov += 3;
    if (!fits(pos)) fov = Math.max(cam.fov, fov - 3);
  }
  // Nobody half in at an edge: swing round a little until they are wholly in or wholly out.
  const everyone = [...st.actors];
  const straddles = (p: V3): boolean => {
    const c = camAt(p);
    return everyone.some((a) => {
      const h = head(c, a);
      if (h.d < 0.3) return false;
      return (h.x + h.rw > 0 && h.x - h.rw < 0.04) || (h.x - h.rw < 1 && h.x + h.rw > 0.96);
    });
  };
  if (straddles(pos)) {
    for (const deg of [9, -9, 18, -18, 27, -27]) {
      const q = turned(pos, deg);
      if (!straddles(q) && fits(q)) {
        pos = q;
        break;
      }
    }
  }
  // Nothing between the camera and the lead (2026-12-14: a crown of leaves over two thirds of the picture, a trunk
  // where the person was): swing round, then go up over it. (The renderer still pulls the camera in as a last resort.)
  const lead = bodyOf(a0);
  const live = sightNow.filter((q) => !(at[0] > q.x0 - 0.1 && at[0] < q.x1 + 0.1 && at[2] > q.z0 - 0.1 && at[2] < q.z1 + 0.1 && at[1] < q.y1) && !(a0.x > q.x0 - 0.1 && a0.x < q.x1 + 0.1 && a0.z > q.z0 - 0.1 && a0.z < q.z1 + 0.1));
  const blocked = (p0: V3): boolean => {
    if (!live.length) return false;
    for (const c of [scaled(p0, near), scaled(p0, 2 - near)]) {
      const to = lead.head;
      const len = Math.hypot(to[0] - c[0], to[1] - c[1], to[2] - c[2]);
      const n = Math.max(8, Math.ceil(len / 0.25));
      for (let k = 0; k < n; k++) {
        const u = k / n;
        if (u * len > len - 0.6) break;
        const x = c[0] + (to[0] - c[0]) * u;
        const y = c[1] + (to[1] - c[1]) * u;
        const z = c[2] + (to[2] - c[2]) * u;
        if (live.some((q) => x > q.x0 - 0.15 && x < q.x1 + 0.15 && z > q.z0 - 0.15 && z < q.z1 + 0.15 && y > q.y0 - 0.15 && y < q.y1 + 0.15)) return true;
      }
    }
    return false;
  };
  if (blocked(pos)) {
    const tries: V3[] = [20, -20, 40, -40].map((deg) => turned(pos, deg));
    tries.push([pos[0], pos[1] + 1.5, pos[2]], [pos[0], pos[1] + 3, pos[2]]);
    const ok = tries.find((q) => !blocked(q) && fits(q));
    if (ok) pos = ok;
    else {
      // In closer, to the last clear point, with a wider lens so the picture holds about the same (2026-12-14: a wide
      // shot of the street from behind the houses across it came out a wall).
      for (let k = 0.9; k >= 0.5; k -= 0.05) {
        const q: V3 = [at[0] + (pos[0] - at[0]) * k, at[1] + (pos[1] - at[1]) * k, at[2] + (pos[2] - at[2]) * k];
        if (!blocked(q)) {
          pos = q;
          fov = Math.min(76, (2 * Math.atan(Math.tan((fov * D) / 2) / k)) / D);
          break;
        }
      }
    }
  }
  // The height in the picture: the eyes on the upper third in the near shots, the feet low in the shots of the whole
  // person (the place behind them over their heads, not floor in front of them).
  let fy = cam.fy;
  const L = head(camAt(pos), shot === 'over' && st.actors[1] ? st.actors[1] : a0);
  const tall = L.feet - L.top;
  let want = 0;
  if (shot === 'close') want = (flatPeople ? 0.4 : 0.36) - L.y;
  else if (shot === 'over') want = 0.37 - L.y;
  // A medium shot that shows them whole anyway (three or more, or a 2.5D one): the feet low, like a full shot.
  else if (shot === 'mid') want = L.feet + (0.35 - L.y) < 0.92 ? 0.8 - L.feet : 0.35 - L.y;
  else if (shot === 'full') want = tall < 0.65 ? 0.8 - L.feet : 0.35 - L.y;
  else if (shot === 'wide' && tall > 0.05) want = (tall < 0.2 ? 0.64 : 0.74) - L.feet;
  fy += want;
  let y = L.y + want;
  let top = L.top + want;
  // The big word over their heads (its band ends about a third down), the Reddit card over them (to half way).
  const over = row.card ? 0.52 : row.title ? 0.36 : 0.03;
  if (top < over) {
    fy += over - top;
    y += over - top;
    top = over;
  }
  // No face under the caption.
  if (y > 0.6 && y < 0.8 && (tall > 0.12 || shot !== 'wide')) {
    fy -= y - 0.57;
    top -= y - 0.57;
  }
  // Nor anyone else's: up a little if the top of the lead's head still clears the word, else down under the caption.
  const c0 = camAt(pos);
  for (const a of must) {
    if (a === a0) continue;
    const yo = head(c0, a).y + (fy - cam.fy);
    if (yo > 0.62 && yo < 0.77) {
      if (top - (yo - 0.59) >= over) {
        fy -= yo - 0.59;
        top -= yo - 0.59;
      } else if (y + (0.79 - yo) < 0.6) fy += 0.79 - yo;
      break;
    }
  }
  return { pos, fy: Math.min(0.9, Math.max(0.15, fy)), fov };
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
export function oneWord(ctx: Ctx, env: Env, b: StoryBeat, local: number, hi: string, at = Math.round(H * 0.69)): void {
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
  const y = at;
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

/** "mom> where are you / me> at the movies": who sent each one (me = the owner of the phone) and what it says. */
export function textsOf(value: string): Array<{ from: string; text: string }> {
  return value
    .split(/\s*\/\s*/)
    .map((m) => {
      const k = m.indexOf('>');
      const from = k > 0 ? m.slice(0, k).trim().toLowerCase() : 'them';
      return { from: from || 'them', text: (k > 0 ? m.slice(k + 1) : m).trim() };
    })
    .filter((m) => m.text)
    .slice(0, 6);
}

const SANS = 'Helvetica, Arial, sans-serif';
const cap1 = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A phone held up to the camera, its chat filling in as the row goes (our own plain look: blue on the right for the
 *  owner, grey on the left for the others, the other person's name and a round initial at the top). */
function drawTexts(ctx: Ctx, value: string, mood: TownMood, through: number, i: number): void {
  const raw = textsOf(value);
  const senders = [...new Set(raw.map((m) => m.from))];
  const owner = senders.includes('me') ? 'me' : (senders[1] ?? '');
  const msgs = raw.map((m) => ({ from: m.from === owner ? 'me' : m.from, text: m.text }));
  const night = mood === 'night';
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, night ? '#0B1024' : '#3A3F4E');
  bg.addColorStop(1, night ? '#1C1A33' : '#6A6074');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let k = 0; k < 14; k++) {
    ctx.fillStyle = `rgba(255,${200 + Math.round(hash(k * 2.1) * 50)},${150 + Math.round(hash(k * 3.7) * 80)},${0.06 + hash(k) * 0.08})`;
    ctx.beginPath();
    ctx.arc(hash(k * 5.3 + i) * W, hash(k * 7.9 + i) * H, 60 + hash(k * 1.3) * 120, 0, Math.PI * 2);
    ctx.fill();
  }
  const zoom = 1 + 0.04 * through;
  ctx.translate(W / 2, H * 0.5);
  ctx.scale(zoom, zoom);
  ctx.rotate((hash(i * 4.7 + 2) - 0.5) * 0.04);
  const PW = 900;
  const PH = 1700;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = '#121216';
  roundRect(ctx, -PW / 2, -PH / 2, PW, PH, 90);
  ctx.fill();
  ctx.restore();
  const SX = -PW / 2 + 24;
  const SY = -PH / 2 + 24;
  const SW = PW - 48;
  const SH = PH - 48;
  ctx.save();
  roundRect(ctx, SX, SY, SW, SH, 70);
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(SX, SY, SW, SH);
  // The top: back arrow, the other person's initial and name.
  const others = [...new Set(msgs.filter((m) => m.from !== 'me').map((m) => m.from))];
  const who = others.length > 1 ? others.map(cap1).join(', ') : cap1(others[0] ?? 'them');
  ctx.fillStyle = '#F4F4F7';
  ctx.fillRect(SX, SY, SW, 250);
  ctx.fillStyle = '#D9D9DE';
  ctx.fillRect(SX, SY + 250, SW, 2);
  ctx.fillStyle = '#2F80ED';
  font(ctx, 64, 500, SANS);
  ctx.textAlign = 'left';
  ctx.fillText('‹', SX + 34, SY + 150);
  const hue = Math.round(hash(who.length * 3.1 + (who.charCodeAt(0) || 0)) * 360);
  ctx.fillStyle = `hsl(${hue},45%,62%)`;
  ctx.beginPath();
  ctx.arc(0, SY + 118, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  font(ctx, 52, 700, SANS);
  ctx.textAlign = 'center';
  ctx.fillText(who.charAt(0), 0, SY + 136);
  ctx.fillStyle = '#1C1C1E';
  font(ctx, 34, 600, SANS);
  ctx.fillText(who.length > 22 ? who.slice(0, 21) + '…' : who, 0, SY + 222);
  // The messages, each one in when its turn in the row comes; the newest at the bottom once they fill the screen.
  const n = msgs.length;
  const shown = msgs.map((_, k) => clamp01((through - (0.04 + (k / Math.max(1, n)) * 0.8)) / 0.06));
  const FS = 60;
  const MAXW = SW * 0.74;
  type Laid = { lines: string[]; w: number; h: number; mine: boolean; name: string; k: number };
  const laid: Laid[] = msgs.map((m, k) => {
    font(ctx, FS, 400, SANS);
    const lines = wrap(ctx, m.text, MAXW - 64).slice(0, 5);
    const w = Math.min(MAXW, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 64);
    const name = m.from !== 'me' && others.length > 1 ? cap1(m.from) : '';
    return { lines, w, h: lines.length * FS * 1.22 + 40 + (name ? 40 : 0), mine: m.from === 'me', name, k };
  });
  const GAP = 22;
  const top = SY + 290;
  const bottom = SY + SH - 60;
  const inNow = laid.filter((l) => shown[l.k] > 0);
  let total = inNow.reduce((a, l) => a + l.h + GAP, 0);
  let y = Math.min(top, bottom - total);
  for (const l of inNow) {
    const k = shown[l.k];
    const pop = easeOut(k);
    const x = l.mine ? SX + SW - 34 - l.w : SX + 34;
    let by = y;
    if (l.name) {
      ctx.fillStyle = '#8E8E93';
      font(ctx, 30, 500, SANS);
      ctx.textAlign = 'left';
      ctx.fillText(l.name, x + 20, by + 28);
      by += 40;
    }
    const bh = l.h - (l.name ? 40 : 0);
    ctx.save();
    ctx.translate(l.mine ? x + l.w : x, by + bh);
    ctx.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
    ctx.globalAlpha = Math.min(1, k * 2);
    ctx.translate(l.mine ? -l.w : 0, -bh);
    ctx.fillStyle = l.mine ? '#2F80ED' : '#E9E9EB';
    roundRect(ctx, 0, 0, l.w, bh, 40);
    ctx.fill();
    ctx.fillStyle = l.mine ? '#FFFFFF' : '#1C1C1E';
    font(ctx, FS, 400, SANS);
    ctx.textAlign = 'left';
    l.lines.forEach((line, q) => ctx.fillText(line, 32, 20 + FS * 0.92 + q * FS * 1.22));
    ctx.restore();
    y += l.h + GAP;
  }
  total = 0;
  // The last one read, under the owner's newest message.
  const lastMine = [...inNow].reverse().find((l) => l.mine);
  if (lastMine && lastMine === inNow[inNow.length - 1] && shown[lastMine.k] >= 1) {
    ctx.fillStyle = '#8E8E93';
    font(ctx, 28, 500, SANS);
    ctx.textAlign = 'right';
    ctx.fillText('Read', SX + SW - 40, y + 14);
  }
  ctx.restore();
  ctx.textAlign = 'center';
}

export function drawInsert(ctx: Ctx, p: TownProp, mood: TownMood, through: number, i: number): void {
  if (p.kind === 'map') {
    drawMap(ctx, p.value, through, i);
    return;
  }
  if (p.kind === 'texts') {
    ctx.save();
    drawTexts(ctx, p.value, mood, through, i);
    ctx.restore();
    return;
  }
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

/** A phone call seen from both ends (call=PLACE, 2026-12-13): the first one on top where the row is set, the second
 *  one at the bottom at the other place, each waist up with the phone at the ear, a dark bar between them with the
 *  time on the call. Each half is the middle of its own picture, cut round the head. */
function drawCall(ctx: Ctx, beats: StoryBeat[], all: Row[], i: number, t: number, st: Standing, where: string, hi: string): void {
  const row = all[i];
  const b = beats[i];
  const local = t - b.start;
  const asked = where.trim().toLowerCase();
  const other: TownPlace = isTownPlace(asked) && asked !== row.place ? asked : row.place === 'home' ? 'kitchen' : 'home';
  let j = i;
  while (j > 0 && all[j - 1].props.some((p) => p.kind === 'call')) j--;
  const since = Math.max(0, t - beats[j].start);
  const sides: Array<{ place: TownPlace; k: number; top: number }> = [
    { place: row.place, k: 0, top: 0 },
    { place: other, k: 1, top: H / 2 },
  ];
  for (const side of sides) {
    const a: TownActor = { ...st.actors[side.k], headTo: 0 };
    if (side.k === 1) {
      // Over there: in a seat of that place if it has seats (the car, the couch), else standing in the middle of it.
      const sb = TOWN_SPOT[other];
      const q = TOWN_SEATS[other]?.[0];
      if (q) {
        a.x = sb.x + q.x;
        a.z = sb.z + q.z;
        a.y = q.top ? q.top - 0.24 * a.look.scale : 0;
        a.seated = q.top > 0;
        a.yaw = q.yaw;
        a.move = 'sit';
      } else {
        a.x = sb.x + 0.2;
        a.z = sb.z + 0.5;
        a.y = 0;
        a.seated = false;
        a.yaw = -16;
        if (a.move === 'sit') a.move = 'idle';
      }
    } else if (!a.seated && a.move !== 'sit') a.yaw = 16;
    if (a.move === 'idle' || a.move === 'talk' || a.move === 'phone') {
      a.move = 'call';
      a.from = null;
      a.blend = 1;
    } else a.onPhone = true;
    const half: Standing = { actors: [a], crowd: null, thing: null, objects: side.k === 0 ? st.objects : [], locals: [], flying: side.k === 0 ? st.flying : [], mess: side.k === 0 ? st.mess : [] };
    const r2: Row = { ...row, place: side.place, shot: 'mid', who: { ...row.who, roles: [row.who.roles[side.k]] } };
    lmNow = landmarksOf(all, side.place);
    const cam = camOf(r2, i + side.k * 0.5, half, clamp01(local / b.dur));
    const out = renderTown({ t, place: side.place, mood: row.mood, cam, dof: true, actors: half.actors, crowd: null, thing: null, objects: half.objects, landmarks: landmarksOf(all, side.place), locals: [], flying: half.flying, mess: half.mess, made: curMade, flat: flatPeople }, hi);
    const sw = out.canvas.width;
    const sh = out.canvas.height;
    const head = out.heads[0];
    const cy = Math.max(0, Math.min(sh / 2, (head ? head.y : 0.35) * sh - sh * 0.2));
    const lift = row.mood === 'night' ? 2.6 : row.mood === 'day' ? 1.1 : 1.6;
    if (row.grade) ctx.filter = row.grade === 'red' ? `grayscale(1) contrast(1.3) brightness(${lift})` : 'grayscale(1) contrast(1.1)';
    ctx.drawImage(out.canvas, 0, cy, sw, sh / 2, 0, side.top, W, H / 2);
    ctx.filter = 'none';
    if (head) {
      const h2: TownHead = { ...head, y: side.top / H + head.y - cy / sh, top: side.top / H + head.top - cy / sh };
      const role = row.who.roles[side.k];
      townMarks(ctx, h2, role.face ?? '', local);
      const mine = row.props.filter((p) => p.who === role.name || (!p.who && side.k === 0));
      const said = mine.find((p) => p.kind === 'bubble');
      const thought = mine.find((p) => p.kind === 'think');
      const over = mine.find((p) => p.kind === 'over');
      const minY = side.top + 200;
      if (said) bubble(ctx, said.value, h2, false, local, minY);
      else if (thought) bubble(ctx, thought.value, h2, true, local, minY);
      else if (over) overHead(ctx, over.value, h2, hi);
    }
  }
  gradeOver(ctx, row.grade);
  // The bar between the two ends, and the call on it: a green phone and how long they have been talking.
  ctx.fillStyle = '#0B0C10';
  ctx.fillRect(0, H / 2 - 7, W, 14);
  const secs = Math.floor(since);
  const label = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  font(ctx, 44, 700, SANS);
  const tw = ctx.measureText(label).width;
  const pw = tw + 130;
  const ph = 84;
  const px = 36;
  const py = H / 2 - ph / 2;
  ctx.fillStyle = 'rgba(18,19,24,0.94)';
  roundRect(ctx, px, py, pw, ph, ph / 2);
  ctx.fill();
  ctx.fillStyle = '#34C759';
  ctx.beginPath();
  ctx.arc(px + 44, H / 2, 28, 0, Math.PI * 2);
  ctx.fill();
  // The handset: a bar with an ear and a mouth piece, tipped.
  ctx.save();
  ctx.translate(px + 44, H / 2);
  ctx.rotate(-0.75);
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, -15, -4, 30, 8, 4);
  ctx.fill();
  roundRect(ctx, -17, -4, 9, 15, 3);
  ctx.fill();
  roundRect(ctx, 8, -4, 9, 15, 3);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + 88, H / 2 + 2);
  // Darker towards the bottom, where the platform's own text sits.
  const g = ctx.createLinearGradient(0, H * 0.74, 0, H);
  g.addColorStop(0, 'rgba(6,6,10,0)');
  g.addColorStop(1, 'rgba(6,6,10,0.45)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.74, W, H * 0.26);
}

/** Everything about the shot at time t: the row, where everyone stands, which angle (a long row's second angle or a
 *  reaction cut) and the camera. Shared by the drawing and by the camera check (scripts/camera-check.ts). */
export interface ShotFrame {
  beats: StoryBeat[];
  all: Row[];
  i: number;
  st: Standing;
  /** The people as the camera takes them (the reaction cut puts the one listening first). */
  camSt: Standing;
  shotRow: Row;
  cam: TownCam;
  second: boolean;
  react: boolean;
}
export function shotFrame(f: Fields, t: number, beats = storyBeats(f)): ShotFrame | null {
  if (!beats.length) return null;
  const i = Math.max(0, beats.findIndex((x) => t >= x.start && t < x.start + x.dur));
  const b = beats[i];
  const local = t - b.start;
  flatPeople = str(f, 'people') === 'flat';
  // (rowsOf also brings the world up to date.)
  const all = rowsOf(beats, f);
  const row = all[i];
  const seed = str(f, 'cast_seed');
  const cast = townCast(rows(f, 'cast'), seed, eraOf(f.world));
  const kindField = str(f, 'thing');
  const thingKind = (kindField === 'giant' || kindField === 'pale' || kindField === 'grin' ? kindField : 'shade') as Exclude<TownThing, 'none'>;
  // A long line gets a second angle on a word near its middle, so no shot runs much past two seconds.
  const cut = splitAt(b, row);
  const second = cut !== null && local >= cut;
  const st = standing(beats, all, i, t, cast, seed, thingKind, second ? altShot(row) : row.shot);
  // Reaction cut (2026-12-12): in about half the long lines with two people, the second angle is the other one's face
  // instead, the way a show cuts to the one listening.
  const react = second && reactionCut(row, i, st);
  const shotRow = react ? { ...row, shot: 'close' as TownShot } : second ? { ...row, shot: altShot(row) } : row;
  // The one listening: whoever is not talking (2026-12-14: the reaction cut went to the talker half the time).
  const listener = st.talker === 1 ? 0 : 1;
  const camSt: Standing = react ? { ...st, talker: -1, actors: [st.actors[listener], ...st.actors.filter((_, k) => k !== listener)] } : st;
  const through = cut === null ? local / b.dur : second ? (local - cut) / (b.dur - cut) : local / cut;
  lmNow = landmarksOf(all, row.place);
  camSalt = (str(f, 'beats').length % 89) * 0.41;
  sightNow = townSightSolids(row.place, curMade);
  const prev = prevShot(all, beats, i, second);
  // The shot's choices, made once from where everyone is at its first frame (the same whichever frame is drawn first,
  // so a preview and the export agree), then kept for the whole shot.
  let plans = planMemo.get(all);
  if (!plans) planMemo.set(all, (plans = new Map()));
  const planKey = `${i}:${second ? 1 : 0}:${react ? 1 : 0}:${seed}:${kindField}:${JSON.stringify(f.cast ?? '')}`;
  let plan = plans.get(planKey);
  if (!plan) {
    const t0 = b.start + (second && cut !== null ? cut : 0);
    const st0 = t0 === t ? st : standing(beats, all, i, t0, cast, seed, thingKind, second ? altShot(row) : row.shot);
    const l0 = st0.talker === 1 ? 0 : 1;
    const camSt0: Standing = react && st0.actors[l0] ? { ...st0, talker: -1, actors: [st0.actors[l0], ...st0.actors.filter((_, k) => k !== l0)] } : st0;
    const made: { plan?: CamPlan } = {};
    camOf(shotRow, second ? i + 0.5 : i, camSt0, 0, prev, null, made);
    plan = made.plan!;
    plans.set(planKey, plan);
  }
  const cam = camOf(shotRow, second ? i + 0.5 : i, camSt, clamp01(through), prev, plan);
  return { beats, all, i, st, camSt, shotRow, cam, second, react };
}

// ── The camera check (2026-12-14) ───────────────────────────────────────────
// The user: "camera angles and character positions ... i know its hard to diagnose". Every row's picture is worked out
// without drawing it (the same projection the renderer uses) and scored: faces under the words, people cut by the
// edge, people too small, empty floor, sides swapped between cuts, the same shot again, nobody in the picture.

/** Where a point lands in a camera's picture: across and down as 0..1 (like TownHead), and its depth in front. */
export function projectCam(cam: TownCam, p: V3): { x: number; y: number; d: number } {
  let fx = cam.at[0] - cam.pos[0];
  let fy = cam.at[1] - cam.pos[1];
  let fz = cam.at[2] - cam.pos[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  // Right = forward x up, up = right x forward (three.js lookAt).
  let rx = -fz;
  let rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;
  const vx = p[0] - cam.pos[0];
  const vy = p[1] - cam.pos[1];
  const vz = p[2] - cam.pos[2];
  const d = vx * fx + vy * fy + vz * fz;
  const cx = vx * rx + vz * rz;
  const cy = vx * ux + vy * uy + vz * uz;
  const th = Math.tan((cam.fov * D) / 2);
  const dd = Math.max(0.05, d);
  return { x: (1 + cx / (dd * th * ASPECT)) / 2, y: (1 - cy / (dd * th)) / 2 - (0.5 - cam.fy), d };
}
/** The picture's width over its height (9:16). */
const ASPECT = 9 / 16;

/** A person's head (centre, radius) and feet, in the world. */
function bodyOf(a: TownActor): { head: V3; r: number; top: number; feet: V3 } {
  const k = a.look.scale;
  const down = a.move === 'sit' || a.move === 'type' ? 0.36 * k : a.move === 'kneel' ? 0.6 * k : a.move === 'cower' ? 0.55 * k : 0;
  const y = a.y ?? 0;
  // Measured on the avatar (2026-12-14): the middle of the head at 1.85, its top at 2.17; 2.5D faces are painted bigger.
  const r = (flatPeople ? 0.42 : 0.32) * k;
  const hc = y + 1.85 * k - down;
  return { head: [a.x, hc, a.z], r, top: hc + r, feet: [a.x, y, a.z] };
}

export interface CamCheckRow {
  row: number;
  half: 0 | 1;
  shot: TownShot;
  place: TownPlace;
  /** The lead's height in the picture (head top to feet), 0..1. */
  lead: number;
  flags: string[];
}

/** The camera check of a whole story: one line per shot (each half of a split row), with what is wrong in it. */
export let TOO_CLOSE = 0.03;
export const setTooClose = (v: number): void => {
  TOO_CLOSE = v;
};
export function townCameraCheck(f: Fields): CamCheckRow[] {
  const beats = storyBeats(f);
  const out: CamCheckRow[] = [];
  let prev: { place: TownPlace; order: Map<string, number>; lead: string; shot: TownShot; az: number } | null = null;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    for (const half of [0, 1] as const) {
      const t = b.start + b.dur * (half ? 0.85 : 0.3);
      const sf = shotFrame(f, t, beats);
      if (!sf) continue;
      if (half && !sf.second) continue;
      const row = sf.all[i];
      if (row.insert || row.props.some((p) => p.kind === 'call')) {
        prev = null;
        continue;
      }
      const { cam, st, shotRow } = sf;
      const flags: string[] = [];
      const actors = sf.camSt.actors;
      const seen = actors.map((a) => {
        const bd = bodyOf(a);
        const h = projectCam(cam, bd.head);
        const top = projectCam(cam, [bd.head[0], bd.top, bd.head[2]]);
        const feet = projectCam(cam, bd.feet);
        return { a, h, r: Math.abs(h.y - top.y), top: top.y, feet: feet.y, front: h.d > 0.3 };
      });
      const onScreen = seen.filter((s) => s.front && s.h.x > -0.05 && s.h.x < 1.05 && s.h.y > -0.05 && s.h.y < 1.05);
      const title = !!b.a.replace(/\*/g, '').trim() || b.tags.includes('card');
      for (const s of onScreen) {
        // The face from the top of the head to the chin, against the word (about 0.21-0.33) and the caption (0.65-0.73).
        const chin = s.h.y + s.r * 1.1;
        if (title && s.top < 0.33 && chin > 0.21 && !b.tags.includes('card')) flags.push('face-under-title');
        if (b.tags.includes('card') && s.top < 0.5) flags.push('face-under-card');
        if (s.h.y > 0.64 && s.h.y < 0.75) flags.push('face-under-caption');
        if ((s.h.x < 0.08 || s.h.x > 0.92) && s.h.x > -0.05 && s.h.x < 1.05) flags.push('cut-at-edge');
        if (s.top < -0.01 && s.h.y > 0) flags.push('head-cut-top');
      }
      // The head alone over a fifth of the picture (2026-12-14, user: "zoomed in too far on characters"). The close-up
      // of a face, the eyes and the face shot are meant to be that close.
      const lead0 = seen[0];
      if (lead0 && lead0.front && lead0.r * 2.1 > HEAD_CAP(shotRow.shot) + TOO_CLOSE) flags.push('too-close');
      // Someone indoors outside the room's walls (2026-12-14: in the cinema one ran through the side wall).
      if (townIndoor(row.place)) {
        const bs = TOWN_SPOT[row.place];
        if (actors.some((a) => Math.abs(a.x - bs.x) > 5.95 || a.z < bs.z - 4.5)) flags.push('through-wall');
      }
      const lead = seen[0];
      const share = lead && lead.front ? Math.max(0, lead.feet - lead.top) : 0;
      const establishing = ['wide', 'aerial', 'high', 'top', 'it', 'face'].includes(shotRow.shot);
      if (lead && lead.front && !establishing && share < 0.18 && !st.thing) flags.push('lead-small');
      if (lead && lead.front && ['full', 'mid'].includes(shotRow.shot) && lead.feet < 0.68 && lead.feet > 0) flags.push('empty-floor');
      // People in the row, none of them in the picture (not the air shot of a whole world).
      if (actors.length && !onScreen.length && !st.thing && shotRow.shot !== 'aerial') flags.push('nobody');
      // Sides swapped since the last shot at this place.
      const order = new Map(onScreen.map((s) => [s.a.id, s.h.x] as [string, number]));
      const az = Math.atan2(cam.pos[0] - cam.at[0], cam.pos[2] - cam.at[2]) / D;
      if (prev && prev.place === row.place) {
        const ids = [...order.keys()].filter((id) => prev!.order.has(id));
        for (let p = 0; p < ids.length; p++)
          for (let q = p + 1; q < ids.length; q++) {
            const now = order.get(ids[p])! - order.get(ids[q])!;
            const was = prev.order.get(ids[p])! - prev.order.get(ids[q])!;
            if (Math.abs(now) > 0.1 && Math.abs(was) > 0.1 && Math.sign(now) !== Math.sign(was)) flags.push('sides-swapped');
          }
        if (lead && prev.lead === lead.a.id && prev.shot === shotRow.shot && Math.abs(((az - prev.az + 540) % 360) - 180) < 30) flags.push('same-shot-again');
      }
      prev = { place: row.place, order, lead: lead?.a.id ?? '', shot: shotRow.shot, az };
      out.push({ row: i, half, shot: shotRow.shot, place: row.place, lead: Math.round(share * 100) / 100, flags: [...new Set(flags)] });
    }
  }
  return out;
}

/** Where the big title word sits: at its usual height unless a face is there, else just over the heads, else under the
 *  chins, else the biggest empty band (2026-12-14: "61 YEARS" was printed across a forehead). Picked once a shot, so
 *  it does not wander with the people. */
const wordMemo = new WeakMap<Row[], Map<string, number>>();
function wordY(sf: ShotFrame, heads: TownHead[]): number {
  let memo = wordMemo.get(sf.all);
  if (!memo) wordMemo.set(sf.all, (memo = new Map()));
  const key = `${sf.i}:${sf.second ? 1 : 0}`;
  const had = memo.get(key);
  if (had !== undefined) return had;
  const HALF = 135;
  const boxes = heads.filter((h) => h.x > 0.06 && h.x < 0.94 && h.y > -0.05 && h.y < 1.05).map((h) => [h.top * H, (h.y + 1.2 * h.r) * H] as [number, number]);
  const clear = (y: number): boolean => boxes.every(([a, b]) => b < y - HALF || a > y + HALF);
  let y = 520;
  if (!clear(y)) {
    const top = Math.min(...boxes.map((x) => x[0]));
    const low = Math.max(...boxes.map((x) => x[1]));
    if (top - HALF - 20 >= 300 && clear(top - HALF - 20)) y = top - HALF - 20;
    else if (low + HALF + 20 <= H * 0.58 && clear(low + HALF + 20)) y = low + HALF + 20;
    else {
      // The biggest band with no face in it, between the platform's top bar and the caption.
      const edges = [270, ...boxes.flat().filter((v) => v > 270 && v < H * 0.6), H * 0.6].sort((p, q) => p - q);
      let best = 0;
      for (let k = 0; k + 1 < edges.length; k++) {
        const mid = (edges[k] + edges[k + 1]) / 2;
        if (clear(mid) && edges[k + 1] - edges[k] > best) {
          best = edges[k + 1] - edges[k];
          y = mid;
        }
      }
    }
  }
  memo.set(key, Math.round(y));
  return Math.round(y);
}

function draw(ctx: Ctx, env: Env): void {
  const beats = storyBeats(env.fields);
  if (!beats.length) return;
  const t = Math.min(env.t, env.timing.body - 0.001);
  const i = Math.max(0, beats.findIndex((x) => t >= x.start && t < x.start + x.dur));
  const b = beats[i];
  const local = t - b.start;
  flatPeople = str(env.fields, 'people') === 'flat';
  const all = rowsOf(beats, env.fields);
  const row = all[i];
  const hl = str(env.fields, 'highlight');
  const hi = HIGHLIGHTS[hl] ?? (hl === 'accent' ? env.accent[1] : HIGHLIGHTS.yellow);

  const view = fxView(b, local);
  ctx.save();
  if (fxMoves(view)) applyView(ctx, view);
  if (row.insert) {
    drawInsert(ctx, row.insert, row.mood, clamp01(local / b.dur), i);
    gradeOver(ctx, row.grade);
    // The words stay where they are while the picture zooms or shakes (2026-12-14: a zoom carried them off).
    ctx.restore();
    bigWord(ctx, b.a, local, 520, hi);
    const m = str(env.fields, 'captions') || 'one';
    if (m === 'one') oneWord(ctx, env, b, local, hi);
    else if (m !== 'off') captions(ctx, env, b, local, Math.round(H * 0.69), hi);
    fxPost(ctx, b, local);
    markLightFrame(false);
    return;
  }
  const sf = shotFrame(env.fields, t);
  if (!sf) return;
  const { st, shotRow, cam } = sf;
  const call = row.props.find((p) => p.kind === 'call');
  if (call && st.actors.length >= 2) {
    flatPeople = str(env.fields, 'people') === 'flat';
    drawCall(ctx, beats, all, i, t, st, call.value, hi);
    ctx.restore();
    // The words go on the bar between the two ends, off both faces.
    bigWord(ctx, b.a, local, 300, hi);
    const m = str(env.fields, 'captions') || 'one';
    if (m === 'one') oneWord(ctx, env, b, local, hi, Math.round(H / 2));
    else if (m !== 'off') captions(ctx, env, b, local, Math.round(H / 2), hi);
    fxPost(ctx, b, local);
    markLightFrame(false);
    return;
  }
  flatPeople = str(env.fields, 'people') === 'flat';
  lmNow = landmarksOf(all, row.place);
  const out = renderTown({ t, place: row.place, mood: row.mood, cam, dof: shotRow.shot === 'mid' || shotRow.shot === 'close' || shotRow.shot === 'over' || shotRow.shot === 'face' || shotRow.shot === 'it' || shotRow.shot === 'eyes' || shotRow.shot === 'thing' || shotRow.shot === 'thru', actors: st.actors, crowd: st.crowd, thing: st.thing, objects: st.objects, landmarks: landmarksOf(all, row.place), locals: st.locals, flying: st.flying, mess: st.mess, made: curMade, planes: row.planes, events: eventsOf(all, beats, i, t, st.objects), flat: str(env.fields, 'people') === 'flat' }, hi);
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

  // A Reddit story's post card (rows flagged card): one card across a run of such rows, its title their sentences.
  const card = str(env.fields, 'reddit').trim();
  if (card && b.tags.includes('card')) {
    let s = i;
    let e = i;
    while (s > 0 && beats[s - 1].tags.includes('card')) s--;
    while (e < beats.length - 1 && beats[e + 1].tags.includes('card')) e++;
    const meta = card.split('·').map((x) => x.trim()).filter(Boolean);
    const votes = (meta.find((m) => m.includes(';')) ?? '').split(';').map((x) => x.trim());
    const by = meta.filter((m, k) => k > 0 && !m.includes(';')).join(' · ') || 'u/anonymous';
    const title = beats.slice(s, e + 1).map((x) => x.headline.replace(/\*/g, '').trim()).join(' ');
    const end = beats[e].start + beats[e].dur;
    ctx.restore();
    redditCard(ctx, { sub: meta[0] || 'r/stories', by, ups: votes[0] ?? '', comments: votes[1] ?? '', title, part: str(env.fields, 'part') }, t - beats[s].start, end - beats[s].start, 700);
    fxPost(ctx, b, local);
    markLightFrame(false);
    return;
  }
  ctx.restore();
  bigWord(ctx, b.a, local, wordY(sf, out.heads), hi);
  const mode = str(env.fields, 'captions') || 'one';
  if (mode === 'one') oneWord(ctx, env, b, local, hi);
  else if (mode !== 'off') captions(ctx, env, b, local, Math.round(H * 0.69), hi);
  fxPost(ctx, b, local);
  markLightFrame(false);
}

registerPreset('town', draw);
// The 2.5D style: the same engine, its people drawn flat.
registerPreset('flat', draw);
