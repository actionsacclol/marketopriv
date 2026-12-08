// The town preset ("In this town"): a narrated story set in one small town, told with our own blocky avatars.
// One row is one spoken sentence and one shot: the row says where it is, who is in the shot and what they do, and
// the app picks the camera (it always moves, and it cuts on every row).
//   seconds | sentence | who does what | word | props | say | flags
// Drawing lives in src/render/town3d.ts (the town, the people, the creature) and src/render/presets/town.ts (the frame).

import { BLOX_LOOK_HELP, BLOX_MOVES, bloxLook, type BloxLook, type BloxMove } from './blox';

/** The town itself (one map: a cut is only the camera going somewhere else on it). */
export const TOWN_HOME_PLACES = ['street', 'home', 'shops', 'square', 'school', 'park', 'hill', 'woods', 'bedroom', 'kitchen', 'classroom'] as const;
/** Places beyond the town, each a world of its own: a story can live in one of them from its first row. */
export const TOWN_FAR_PLACES = ['road', 'farm', 'graveyard', 'wall', 'castle', 'arena', 'shore', 'island', 'seabed', 'desert', 'cliff', 'cave', 'ice', 'moon', 'hall', 'office', 'cell', 'basement', 'throne'] as const;
export const TOWN_PLACES = [...TOWN_HOME_PLACES, ...TOWN_FAR_PLACES] as const;
export type TownPlace = (typeof TOWN_PLACES)[number];
export const TOWN_INDOORS: readonly TownPlace[] = ['bedroom', 'kitchen', 'classroom', 'hall', 'office', 'cell', 'basement', 'throne'];
/** What stands at each place beyond the town, as the AI reads it. */
export const TOWN_PLACE_NOTES: Record<(typeof TOWN_FAR_PLACES)[number], string> = {
  road: 'the road out of town: it runs straight to the horizon, a TOWN LIMIT sign, a guard booth with its barrier, telephone poles (someone who walks back leaves down it)',
  farm: 'a red barn, a windmill that turns, a wheat field, a scarecrow, hay bales',
  graveyard: 'rows of gravestones in the mist, an open grave, a chapel, bare trees, an iron fence',
  wall: 'the great stone wall at the end of everything, its shut gate, two towers, torches (climb works here; the giant shows over it)',
  castle: 'a castle yard: the keep, towers with flags, banners, a curtain wall (climb works here)',
  arena: 'a sand pit ringed by stone stands full of spectators, banners, a barred gate: games, duels, trials, a tug of war',
  shore: 'a beach, the open sea, a pier, a lighthouse on its rock, a rowboat pulled up on the sand (the giant stands in the sea)',
  island: 'a small sand island alone in the sea: palms, a hut, a wreck',
  seabed: 'a town at the bottom of the sea: houses with lit windows, kelp, coral, a shipwreck, fish, bubbles rising (no weather down here)',
  desert: 'dunes, cactuses, bones, a small oasis, far red mesas',
  cliff: 'the edge of a chasm with one rope bridge across it, mountains on the far side (the giant stands in the chasm; someone who walks back crosses the bridge)',
  cave: 'underground: a cavern with glowing crystals, torches, mine rails and a cart, a black pool (always dark)',
  ice: 'a frozen lake: cracked ice, a fishing hole, igloos, snow banks, white peaks (always winter)',
  moon: 'the moon: grey dust, craters, a dome habitat with lit windows, a flag, the Earth in a black sky (no weather, no sound; item=dome gives someone a glass helmet)',
  hall: 'indoors: the meeting hall, benches facing a lectern and a big banner (town meetings, trials, votes)',
  office: 'indoors: the office of whoever is in charge: a big desk, filing cabinets, a portrait, a flag',
  cell: 'indoors: a stone cell, a barred window, a bunk, a bucket',
  basement: 'indoors: a dark basement, shelves of jars, a boiler, one bare bulb, the stairs up',
  throne: 'indoors: a throne room, a red carpet up to the throne, banners, torches',
};
export const isTownPlace = (v: string): v is TownPlace => (TOWN_PLACES as readonly string[]).includes(v);

export const TOWN_MOODS = ['day', 'sunset', 'night', 'rain', 'snow'] as const;
export type TownMood = (typeof TOWN_MOODS)[number];
export const isTownMood = (v: string): v is TownMood => (TOWN_MOODS as readonly string[]).includes(v);

export const TOWN_SHOTS = ['wide', 'full', 'mid', 'close', 'low', 'high', 'over', 'it', 'face'] as const;
export type TownShot = (typeof TOWN_SHOTS)[number];

/** Moves only this preset has, on top of the blocky avatar's own. */
export const TOWN_OWN_MOVES = ['cower', 'kneel', 'reach', 'lookback', 'peek', 'carry', 'frozen', 'ring', 'climb', 'pull'] as const;
export type TownMove = BloxMove | (typeof TOWN_OWN_MOVES)[number];
export const TOWN_MOVES: readonly string[] = [...BLOX_MOVES, ...TOWN_OWN_MOVES];
export const isTownMove = (v: string): v is TownMove => TOWN_MOVES.includes(v);

export const TOWN_FACES = ['smile', 'happy', 'grin', 'flat', 'sad', 'cry', 'scared', 'shock', 'angry', 'smirk', 'hollow', 'sleep', 'side', 'laugh', 'worried', 'blush'] as const;
export type TownFace = (typeof TOWN_FACES)[number];
export const isTownFace = (v: string): v is TownFace => (TOWN_FACES as readonly string[]).includes(v);

/** Which way someone stands: back to the camera, or side on. */
export const TOWN_TURNS = ['back', 'left', 'right', 'front'] as const;
export type TownTurn = (typeof TOWN_TURNS)[number];

/** Things in a hand. */
export const TOWN_HELD = ['lantern', 'envelope', 'letter', 'box', 'bag', 'book', 'flower', 'key', 'balloon', 'shovel', 'umbrella', 'candle', 'bread', 'spoon', 'broom', 'cup', 'bell', 'map', 'coin', 'clock', 'torch', 'sword', 'bucket', 'fish', 'rope'] as const;
export type TownHeld = (typeof TOWN_HELD)[number];
export const isTownHeld = (v: string): v is TownHeld => (TOWN_HELD as readonly string[]).includes(v);

/** Things someone wears that say who they are (in a cast look: item=helmet+badge). */
export const TOWN_ITEMS = ['helmet', 'sash', 'mailbag', 'nightcap', 'apron', 'badge', 'glasses', 'scarf', 'bow', 'crown', 'dome', 'hood'] as const;

/** Things that stand in the place, next to the people. */
export const TOWN_OBJECTS = ['sign', 'board', 'well', 'statue', 'door', 'stage', 'table', 'crate', 'fire', 'rope', 'cage', 'chest', 'tent', 'grave', 'boat'] as const;
export type TownObject = (typeof TOWN_OBJECTS)[number];
/** Things over a head. */
/** Cut-ins: for one row the whole picture is this (a poster on a wall, a front page, a note, a road sign). */
export const TOWN_INSERTS = ['poster', 'news', 'note', 'roadsign'] as const;
export type TownInsert = (typeof TOWN_INSERTS)[number];

export const TOWN_MARKS = ['over', 'bubble', 'think', 'question', 'exclaim'] as const;
export type TownMark = (typeof TOWN_MARKS)[number];

/** The thing the town lives with: our own designs, none of them built from the people's blocks. */
export const TOWN_THINGS = ['none', 'shade', 'giant', 'pale', 'grin'] as const;
export type TownThing = (typeof TOWN_THINGS)[number];
export const TOWN_THING_MOVES = ['loom', 'bend', 'reach', 'walk', 'rise', 'sink', 'lift', 'scream'] as const;
export type TownThingMove = (typeof TOWN_THING_MOVES)[number];

// ── The cast ────────────────────────────────────────────────────────────────
export interface TownLook {
  look: BloxLook;
  /** 1 = an adult; a kid is smaller with a slightly bigger head. */
  scale: number;
  items: string[];
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const SHIRTS = ['#E5484D', '#3B82F6', '#22B8A6', '#F97316', '#A855F7', '#3FB950', '#F5C518', '#EC4899', '#64748B', '#B45309', '#0EA5E9', '#84CC16'];
const PANTS = ['#1F2937', '#111827', '#374151', '#3B4A6B', '#5B4636', '#2F3E46'];
const HAIRS = ['#2B1B10', '#15121C', '#6B4423', '#C9A86A', '#8A8378', '#A0522D'];
const SKINS = ['light', 'tan', 'brown', 'dark'];
const HAIR_KINDS = ['short', 'swoop', 'long', 'spiky', 'short', 'long', 'none'];
const HATS = ['none', 'none', 'none', 'cap', 'beanie', 'none'];

/** A look made up from a name, so anyone the story mentions has a face and clothes that stay the same all video. */
export function townAutoLook(name: string, seed = ''): string {
  const h = hashStr(`${seed}|${name}`);
  const at = <T>(list: readonly T[], shift: number): T => list[(h >>> shift) % list.length];
  const hat = at(HATS, 17);
  const shirt = at(SHIRTS, 3);
  return `skin=${at(SKINS, 7)};shirt=${shirt};pants=${at(PANTS, 11)};hair=${at(HAIR_KINDS, 14)}:${at(HAIRS, 20)}${hat === 'none' ? '' : `;hat=${hat}:${at(SHIRTS, 23)}`}`;
}

/** One cast look: the blocky avatar's look, plus kid (or size=kid|adult|tall) and item=helmet+badge. */
export function townLook(raw: string, fallback: string): TownLook {
  const parts = raw.split(/[;\n]+/).map((x) => x.trim());
  let scale = 1;
  let items: string[] = [];
  for (const p of parts) {
    const low = p.toLowerCase();
    if (low === 'kid' || low === 'size=kid') scale = 0.72;
    else if (low === 'size=tall') scale = 1.12;
    else if (low === 'size=adult') scale = 1;
    else if (low.startsWith('item=')) items = low.slice(5).split(/[+,\s]+/).filter((w) => (TOWN_ITEMS as readonly string[]).includes(w));
  }
  const look = bloxLook(raw, fallback);
  // A crown, a hood or a glass helmet is what is on their head: no hat under it.
  if (items.some((w) => w === 'crown' || w === 'hood' || w === 'dome')) look.hat = 'none';
  if (items.includes('hood')) look.hair = 'none';
  return { look, scale, items };
}

/** The cast field: one "name | look" a line. Anyone not listed gets a made-up look from their name. */
export function townCast(rows: string[][], seed = ''): Map<string, TownLook> {
  const out = new Map<string, TownLook>();
  for (const r of rows) {
    const name = (r[0] ?? '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{0,23}$/.test(name) || RESERVED.includes(name)) continue;
    out.set(name, townLook(r.slice(1).join(';'), townAutoLook(name, seed)));
  }
  return out;
}

const RESERVED = ['crowd', 'it', 'all'];

// ── A row's "who does what" column ──────────────────────────────────────────
export interface TownRole {
  name: string;
  move: TownMove;
  face: TownFace | '';
  turn: TownTurn | '';
  held: TownHeld | '';
}

export interface TownWho {
  /** The people in the shot, the first one is who the camera is on. */
  roles: TownRole[];
  crowd: { move: TownMove; face: TownFace | ''; held: TownHeld | ''; turn: TownTurn | '' } | null;
  it: TownThingMove | '';
}

/** "me:walk:scared, mom:wave, crowd:cheer, it:loom": names with a move, a face, a turn or a held thing after colons. */
export function townWho(raw: string): TownWho {
  const out: TownWho = { roles: [], crowd: null, it: '' };
  for (const part of raw.split(/[,/]+/)) {
    const toks = part
      .split(':')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    const name = toks.shift();
    if (!name || !/^[a-z][a-z0-9_]{0,23}$/.test(name)) continue;
    if (name === 'it') {
      out.it = (TOWN_THING_MOVES as readonly string[]).includes(toks[0] ?? '') ? (toks[0] as TownThingMove) : 'loom';
      continue;
    }
    const role: TownRole = { name, move: 'idle', face: '', turn: '', held: '' };
    // Some words are both a move and a face (sad, angry, shock, laugh, sleep): the first is the move, a later one the face.
    let moved = false;
    for (const t of toks) {
      if (isTownMove(t) && !(moved && isTownFace(t))) {
        role.move = t;
        moved = true;
      } else if (isTownFace(t)) role.face = t;
      else if ((TOWN_TURNS as readonly string[]).includes(t)) role.turn = t as TownTurn;
      else if (isTownHeld(t)) role.held = t;
    }
    if (name === 'crowd') out.crowd = { move: role.move, face: role.face, held: role.held, turn: role.turn };
    else if (name !== 'all' && out.roles.length < 6 && !out.roles.some((r) => r.name === name)) out.roles.push(role);
  }
  return out;
}

// ── A row's props column ────────────────────────────────────────────────────
export interface TownProp {
  kind: TownObject | TownMark | TownInsert;
  /** Whose head a mark is over: a name, 'all', or '' = the first one in the shot. */
  who: string;
  value: string;
}

/** "sign=NEVER LOOK BACK; mom:bubble=not yet; all:over=7": unknown names are dropped. */
export function townProps(raw: string): TownProp[] {
  const out: TownProp[] = [];
  for (const part of raw.split(';')) {
    let s = part.trim();
    if (!s) continue;
    let who = '';
    const own = /^([a-z][a-z0-9_]*)\s*:\s*/i.exec(s);
    if (own && !/^[a-z]+\s*=/i.test(s)) {
      who = own[1].toLowerCase();
      s = s.slice(own[0].length);
    }
    const eq = s.indexOf('=');
    const kind = (eq < 0 ? s : s.slice(0, eq)).trim().toLowerCase();
    if (!(TOWN_OBJECTS as readonly string[]).includes(kind) && !(TOWN_MARKS as readonly string[]).includes(kind) && !(TOWN_INSERTS as readonly string[]).includes(kind)) continue;
    out.push({ kind: kind as TownProp['kind'], who, value: eq < 0 ? '' : s.slice(eq + 1).trim() });
  }
  return out;
}

/** The background sound of a place in a light (a key of the ambience loops, '' = silence). */
export function townAmbience(place: string, mood = 'day'): 'room' | 'rain' | 'outdoor' | 'birds' | 'water' | '' {
  if (place === 'moon') return '';
  if ((TOWN_INDOORS as readonly string[]).includes(place) || place === 'cave') return 'room';
  if (place === 'seabed') return 'water';
  if (mood === 'rain') return 'rain';
  if (place === 'shore' || place === 'island') return 'water';
  if (place === 'desert' || place === 'cliff' || place === 'ice' || place === 'wall' || place === 'graveyard') return 'outdoor';
  return mood === 'night' || mood === 'snow' ? 'outdoor' : 'birds';
}

/** How a crowd stands: fan = gathered behind the shot (the usual), line = single file winding away, pairs = two by
 *  two, ring = a circle around the middle, rows = ranks like an assembly. */
export const TOWN_FORMS = ['fan', 'line', 'pairs', 'ring', 'rows'] as const;
export type TownForm = (typeof TOWN_FORMS)[number];
export const TOWN_CROWD_MAX = 60;

/** Flags only the town preset reads. */
export const TOWN_FLAG = new RegExp(`^(?:set=(?:${TOWN_PLACES.join('|')})|${TOWN_MOODS.join('|')}|shot=(?:${TOWN_SHOTS.join('|')})|crowd=\\d{1,2}|form=(?:${TOWN_FORMS.join('|')})|grade=(?:red|gray)|roll|still|push|alone|people)$`);

export const TOWN_CAST_HELP =
  `One person a line: name | look. The name is what the rows call them (me, mom, mayor, baker; lower case, one word). The look is written like the blocky avatar's: ${BLOX_LOOK_HELP} ` +
  `Two extras here: kid (smaller, for children) and item=${TOWN_ITEMS.join('|')} (what shows who they are: a fire helmet, a mayor's sash, a mail bag, a king's crown, dome = a glass helmet for the moon or the sea floor, hood = a dark hood; + between several). ` +
  'Give the main character one strong shirt colour and one thing nobody else has, and keep them in every video of the series. Anyone a row names who is not listed here gets a made-up look that stays the same all video.';

export const TOWN_HELP =
  'One row is one spoken sentence and one shot: seconds | sentence | who does what | word | props | say | flags. With the voice on a spoken row lasts exactly as long as its sentence (the lines run back to back, pause=0.5 holds one longer); the seconds only time a row with nothing said, or a video with the voice off. Write one row per sentence (2 to 12 words); the camera cuts on every row and always moves, so short sentences make the fast cutting this format has. seconds = 1 (the voice sets the real length). ' +
  'sentence = what the narrator says, shown one word at a time (say = something else to read, - = silent row). Every sentence must name something that can be shown: a person, a place, an action. ' +
  `who does what = the people in the shot, commas between them, the first is who the camera is on: "me:walk:scared, mom:wave". After a name, colons and any of: a move (${TOWN_MOVES.join(', ')}), a face (${TOWN_FACES.join(', ')}), a turn (back = back to the camera, left, right), something in the hand (${TOWN_HELD.join(', ')}). talk moves the mouth with the voice; walk and run really cross the place (back = away from the camera); frozen = stopped dead in the middle of a step, like a statue of themselves (a curse, a spell, time standing still: next to someone who walks it shows who the rule does not touch); ring = shaking what is in the hand high over the head (a bell, a lantern, a letter); climb = they go up the wall behind the place, hand over hand (at set=wall and set=castle; we see their backs, climb:front = facing us, the way you climb when you must not look away; crowd:climb puts the whole town on the wall); pull = heaving on a rope, leaning back (with the rope prop: "me:pull:right, dad:pull:left" is a tug of war, crowd:pull:left joins one side). ` +
  'Two special names: crowd (the townsfolk, all doing one move, with one face or one thing in the hand if you give it: "crowd:cheer", "crowd:idle:scared:lantern", "crowd:walk:back" = all with their backs to the camera; how many with the crowd=12 flag, up to 60 outdoors; how they stand with form=line (single file winding away), form=pairs (two by two), form=ring (a circle around the middle), form=rows (ranks), form=fan (gathered, the usual)) and it (the creature, picked in the Creature field: ' +
  `${TOWN_THING_MOVES.join(', ')}; bend = it bends down to the one in front of it and its mouth comes open, reach = one long arm out at them, scream = jaw wide open, arms thrown wide, shaking (the scare: once a story, at the worst moment), rise = it comes up out of the ground, sink = it goes back down, lift = it goes up into the sky; a move that carries on over several rows carries on). Empty = an empty shot of the place. Up to 6 named people a shot. ` +
  'word = a big word that pops over the picture ("DAY 3", "RULE ONE"), empty = none. ' +
  `props (; between them): things standing next to the people: ${TOWN_OBJECTS.join(', ')} (sign=TEXT a street sign, board=TEXT a notice board, stage=TEXT a wooden stage with a banner; the rest take no text: rope = a long rope across the picture with a red flag in the middle, cage = an iron cage big enough for a person, chest = a locked chest, tent, grave = a fresh grave with its stone, boat = a rowboat; someone who does reach or peek turns to the first one); and things over a head: over=TEXT (a number or word floating over the head: "over=3 DAYS"; all:over=7 puts it over everyone, the way a rule is worn by the whole town), bubble=text, think=text, question, exclaim. name: before one makes it that person's ("mom:bubble=not yet"; it:over=1 and it:bubble=your turn put one on the creature). ` +
  `Flags: set=${TOWN_HOME_PLACES.join('|')} (the place, it stays until the next set=; home = the main character's front yard; bedroom, kitchen and classroom are indoors). ` +
  `Places beyond the town, also with set= (a story can be set in one of these worlds from its first row, and then says so: "In this town under the sea,", "On this island,", "In this kingdom,"; keep to places that belong together): ${TOWN_FAR_PLACES.map((p) => `${p} (${TOWN_PLACE_NOTES[p]})`).join('; ')}. ` +
  `Light: ${TOWN_MOODS.join(' / ')} (it stays until changed: night reads as night, with lit windows and lamps; snow = winter: white ground, cold light, snow falling), ` +
  `shot=${TOWN_SHOTS.join('|')} (only when a row needs one: wide = the whole place, full = head to toe, mid = waist up, close = the face, low = from the ground looking up, high = from above, over = over the first one's shoulder at the second one or the creature, it = the creature with the person small in front, face = the creature's face filling the picture (its eyes, its teeth: the shot for the moment it is first seen up close, and for a scream); empty = the app picks, never the same twice in a row), ` +
  'alone = from this row on the place is empty of the people who belong to it (by day every outdoor place has a few walkers, shoppers or guards of its own, behind the story; never at night, in the rain, with the creature or with a crowd), people = they are back. ' +
  'Cut-ins (in props, on a row of their own): poster=WANTED: THE ONE WHO LOOKED (a poster taped to a brick wall; before the colon is the big top line), news=FISH BANNED AGAIN (a newspaper front page), note=back by six (a hand-written note), roadsign=HOLLOW ROAD 2 MI (a green road sign). For that row the whole picture is the cut-in, so leave who does what empty. The real videos use two to four of these a story: the rule in writing, a warning, a date. ' +
  'grade=red (this row is all red and black: the monster, the worst second) and grade=gray (black and white: a memory, how it used to be); for one row each, they do not carry on. ' +
  'crowd=12 (how many townsfolk; 40 to 60 with shot=wide or shot=high is the whole town in one picture, which a rule story needs at least twice: once living under the rule, once at the showdown), form=line|pairs|ring|rows|fan (how the crowd stands, it stays until the next form=), roll (the camera tips slowly), still (it barely moves: one held breath), push (it moves in hard), pause=0.6, speed=0.95, and the effects (flash on a big turn, shake when the creature steps). ';
