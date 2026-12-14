// The town preset ("In this town"): a narrated story set in one small town, told with our own blocky avatars.
// One row is one spoken sentence and one shot: the row says where it is, who is in the shot and what they do, and
// the app picks the camera (it always moves, and it cuts on every row).
//   seconds | sentence | who does what | word | props | say | flags
// Drawing lives in src/render/town3d.ts (the town, the people, the creature) and src/render/presets/town.ts (the frame).

import { BLOX_LOOK_HELP, BLOX_MOVES, bloxLook, type BloxLook, type BloxMove } from './blox';
import { MADE_SLOTS } from './townWorld';

/** The town itself (one map: a cut is only the camera going somewhere else on it). */
export const TOWN_HOME_PLACES = ['street', 'home', 'shops', 'square', 'school', 'park', 'hill', 'woods', 'bedroom', 'kitchen', 'classroom'] as const;
/** Places beyond the town, each a world of its own: a story can live in one of them from its first row. */
export const TOWN_FAR_PLACES = ['road', 'farm', 'graveyard', 'wall', 'castle', 'arena', 'shore', 'island', 'seabed', 'desert', 'cliff', 'cave', 'ice', 'moon', 'spikes', 'bridge', 'void', 'balloons', 'sky', 'upside', 'rail', 'trench', 'airfield', 'hall', 'office', 'cell', 'basement', 'throne', 'lab', 'cinema', 'store', 'diner', 'living', 'drive'] as const;
/** The places of a story's own world (shared/townWorld.ts): what each one is, the story's world field says. */
export const TOWN_PLACES = [...TOWN_HOME_PLACES, ...TOWN_FAR_PLACES, ...MADE_SLOTS] as const;
export type TownPlace = (typeof TOWN_PLACES)[number];
export const TOWN_INDOORS: readonly TownPlace[] = ['bedroom', 'kitchen', 'classroom', 'hall', 'office', 'cell', 'basement', 'throne', 'lab', 'cinema', 'store', 'diner', 'living', 'drive'];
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
  spikes: 'the spike town: a village on top of a giant stone spire over an endless void, more spires with houses all around at different heights, rope bridges, a tightrope and a zip line between them, a swing out over the edge, a cloud sea far below (the drop is everywhere; the same world as bridge and void)',
  bridge: 'a rope bridge in the middle of the air between two spires of the spike town: planks under the people, nothing under the planks, other spires and the cloud sea far below (crossing, falling, a plank that breaks)',
  void: 'a narrow ledge on the side of a spire in the spike town: a sheer rock wall behind, a rope ladder up to the village 70 metres above, the endless drop in front (hanging on, climbing, falling, someone lowered down)',
  balloons: 'the balloon town: a pretty town square where every fence post, cart and child has a balloon tied to it, bunting, lamps, a few balloons rising away, and far overhead, if you look up, a whole city hanging upside down from the top of the sky (the same world as sky and upside; item=balloon / bigballoon, move float lifts someone)',
  sky: 'the open sky between the balloon town and the upside-down city: nothing underfoot, clouds all round, the town tiny far below, the city hanging far above (people here are floating: move float, item=bigballoon)',
  upside: 'the upside-down city, from its own streets: tall towers with lit windows, lamps, a street that ends at a railing over open sky, balloons tied along it, and hanging over everyone\'s heads the balloon town they all came from (to the people here it is the other town that is upside down)',
  moon: 'the moon: grey dust, craters, a dome habitat with lit windows, a flag, the Earth in a black sky (no weather, no sound; item=dome gives someone a glass helmet)',
  rail: 'a railway in a valley: the people on a station platform, a steam train standing at it (engine, coal tender, two carriages; smoke from its chimney), a red-brick station with a canopy, a clock, a second track behind, telegraph poles, autumn trees and hills',
  trench: 'the front line of a war: duckboards underfoot, a wall of sandbags behind the people, barbed wire, shell craters, broken trees, a tank far off, smoke rising on the horizon under a grey sky',
  airfield: 'an airfield: a grass strip, a hangar with its doors open (a plane inside), a red biplane parked by the people (its propeller turning), a windsock, a control tower, fuel drums, green hills',
  hall: 'indoors: the meeting hall, benches facing a lectern and a big banner (town meetings, trials, votes)',
  office: 'indoors: the office of whoever is in charge: a big desk, filing cabinets, a portrait, a flag',
  cell: 'indoors: a stone cell, a barred window, a bunk, a bucket',
  basement: 'indoors: a dark basement, shelves of jars, a boiler, one bare bulb, the stairs up',
  throne: 'indoors: a throne room, a red carpet up to the throne, banners, torches',
  cinema: 'indoors: a dark movie theater seen from the screen: rows of red seats facing the camera, stepping up to the back wall, the projector beam over them, faces lit by the film (a night out, a date, a bad neighbour in the next seat; sit = in a seat)',
  store: 'indoors: a supermarket: aisles of shelves full of goods, glass-door freezers, a checkout counter with a register, shopping carts (shopping, a rude customer, working retail, the self-checkout)',
  diner: 'indoors: a restaurant: red booths along the wall, small tables laid with plates and glasses, warm hanging lamps, a counter at the back (a date, a family dinner, a server\'s shift; sit = at a table)',
  living: 'indoors: a living room: a couch facing the camera, a coffee table, the TV on its stand, a rug, a lamp, family photos on the wall (a family fight, a talk on the couch, the roommate; sit = on the couch)',
  drive: 'inside a car, seen through the windshield: the driver on the left, a passenger beside them and a back seat, the road running away behind them through the back window (a road trip, a ride home, a fight in the car; sit = in a seat, the first one sat drives)',
  lab: 'indoors: a laboratory: benches of glass flasks and bottles in every colour, shelves of jars, a blackboard of formulas, a microscope, a big window',
};
export const isTownPlace = (v: string): v is TownPlace => (TOWN_PLACES as readonly string[]).includes(v);

export const TOWN_MOODS = ['day', 'sunset', 'night', 'rain', 'snow'] as const;
export type TownMood = (typeof TOWN_MOODS)[number];
export const isTownMood = (v: string): v is TownMood => (TOWN_MOODS as readonly string[]).includes(v);

export const TOWN_SHOTS = ['wide', 'full', 'mid', 'close', 'low', 'high', 'over', 'it', 'face', 'aerial', 'top', 'thru', 'eyes', 'thing'] as const;
/** Worlds big enough that the first shot there pulls far out to show them (2026-12-11: the town on spikes read as a
 *  lawn from up close). */
export const TOWN_SHOWPIECES: readonly TownPlace[] = ['rail', 'airfield', 'spikes', 'bridge', 'void', 'balloons', 'sky', 'upside', 'island', 'castle', 'wall', 'cliff', 'shore', 'seabed', 'moon', 'arena', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6'];
export type TownShot = (typeof TOWN_SHOTS)[number];

/** Moves only this preset has, on top of the blocky avatar's own. */
export const TOWN_OWN_MOVES = ['cower', 'kneel', 'reach', 'lookback', 'peek', 'carry', 'frozen', 'ring', 'climb', 'pull', 'float', 'hang', 'give', 'take', 'hug', 'shake', 'whisper', 'listen', 'push', 'shoved', 'drag', 'dragged', 'clap', 'cross', 'hips', 'sneak', 'eat', 'lookup', 'throw', 'knock', 'call'] as const;
/** Moves two people do to each other: the first one named does it to the other one in the row (or to=name). */
export const TOWN_TOGETHER = ['give', 'hug', 'shake', 'whisper', 'push', 'drag', 'throw'] as const;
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
export const TOWN_HELD = ['lantern', 'envelope', 'letter', 'box', 'bag', 'book', 'flower', 'key', 'balloon', 'shovel', 'umbrella', 'candle', 'bread', 'spoon', 'broom', 'cup', 'bell', 'map', 'coin', 'clock', 'torch', 'sword', 'bucket', 'fish', 'rope', 'baby', 'plate', 'glass', 'bottle', 'groceries', 'sandwich', 'donut', 'cash', 'card', 'receipt'] as const;
export type TownHeld = (typeof TOWN_HELD)[number];
export const isTownHeld = (v: string): v is TownHeld => (TOWN_HELD as readonly string[]).includes(v);

/** Things someone wears that say who they are (in a cast look: item=helmet+badge). */
export const TOWN_ITEMS = ['helmet', 'sash', 'mailbag', 'nightcap', 'apron', 'badge', 'glasses', 'scarf', 'bow', 'crown', 'dome', 'hood', 'balloon', 'bigballoon'] as const;
/** What the flat (2.5D) people can wear on top: whole outfits that say who someone is, and faces. */
export const FLAT_ITEMS = ['army', 'officer', 'labcoat', 'pilot', 'guard', 'conductor', 'chef', 'worker', 'suit', 'goggles', 'mustache', 'beard', 'medal', 'cashier', 'waiter', 'scrubs', 'police', 'security', 'paramedic', 'gown', 'nametag'] as const;
/** Work clothes (2026-12-13, for everyday stories): their colours, for both kinds of people. */
export const WORK_CLOTHES: Record<string, { shirt: string; pants: string; hat?: string }> = {
  cashier: { shirt: '#2F6FD0', pants: '#2A2E38' },
  waiter: { shirt: '#1E1F24', pants: '#1E1F24' },
  scrubs: { shirt: '#3E9C95', pants: '#3E9C95' },
  police: { shirt: '#1F2E4F', pants: '#1B2335', hat: 'cap:#1A2440' },
  security: { shirt: '#1D1E22', pants: '#24262C' },
  paramedic: { shirt: '#1F3E66', pants: '#1F3E66' },
  gown: { shirt: '#BFD8EA', pants: '#BFD8EA' },
};

/** Things that stand in the place, next to the people. */
export const TOWN_OBJECTS = ['sign', 'board', 'well', 'statue', 'door', 'stage', 'table', 'crate', 'fire', 'rope', 'cage', 'chest', 'tent', 'grave', 'boat', 'chair', 'raft', 'pile', 'crack', 'counter', 'cart', 'car', 'meal'] as const;

/** Animals that stand in the place, painted flat (the 2.5D style; the user, 2026-12-13). In the props column like the
 *  things: "deer=3 bow", "dog=sit", "samurai:horse" (beside that person). */
export const TOWN_ANIMALS = ['dog', 'cat', 'horse', 'cow', 'pig', 'sheep', 'chicken', 'deer', 'monkey', 'fox', 'crane', 'crow', 'rabbit', 'bear'] as const;
export type TownAnimal = (typeof TOWN_ANIMALS)[number];
export const isTownAnimal = (k: string): k is TownAnimal => (TOWN_ANIMALS as readonly string[]).includes(k);

/** Things that happen in the picture during a row (do=): what the narrator says is seen, not only said. */
export const TOWN_DOES = ['split', 'burn', 'smoke', 'arrive', 'wave', 'drain'] as const;
export type TownDo = (typeof TOWN_DOES)[number];
export type TownObject = (typeof TOWN_OBJECTS)[number];
/** Things over a head. */
/** Cut-ins: for one row the whole picture is this (a poster on a wall, a front page, a note, a road sign). */
export const TOWN_INSERTS = ['poster', 'news', 'note', 'roadsign', 'texts'] as const;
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
    else if (low.startsWith('item=')) items = low.slice(5).split(/[+,\s]+/).filter((w) => (TOWN_ITEMS as readonly string[]).includes(w) || (FLAT_ITEMS as readonly string[]).includes(w));
  }
  const look = bloxLook(raw, fallback);
  // An outfit (a lab coat, a suit, a uniform) brings its own hat or none: not the made-up look's cap.
  if (!/(^|;)\s*hat=/i.test(raw) && items.some((w) => (FLAT_ITEMS as readonly string[]).includes(w))) look.hat = 'none';
  // A crown, a hood or a glass helmet is what is on their head: no hat under it.
  if (items.some((w) => w === 'crown' || w === 'hood' || w === 'dome')) look.hat = 'none';
  if (items.includes('hood')) look.hair = 'none';
  for (const w of items) {
    const c = WORK_CLOTHES[w];
    if (!c) continue;
    if (!/(^|;)\s*shirt=/i.test(raw)) look.shirt = c.shirt;
    if (!/(^|;)\s*pants=/i.test(raw)) look.pants = c.pants;
    if (c.hat && !/(^|;)\s*hat=/i.test(raw)) {
      const [h, col] = c.hat.split(':');
      look.hat = h as typeof look.hat;
      look.hatColor = col;
    }
  }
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
  /** Where they go during the line (to=): a prop of the row, another person in it, in, off, back, front or edge. */
  to: string;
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
    const role: TownRole = { name, move: 'idle', face: '', turn: '', held: '', to: '' };
    // Some words are both a move and a face (sad, angry, shock, laugh, sleep): the first is the move, a later one the face.
    let moved = false;
    for (const t of toks) {
      if (isTownMove(t) && !(moved && isTownFace(t))) {
        role.move = t;
        moved = true;
      } else if (isTownFace(t)) role.face = t;
      else if ((TOWN_TURNS as readonly string[]).includes(t)) role.turn = t as TownTurn;
      else if (isTownHeld(t)) role.held = t;
      else if (/^to=[a-z][a-z0-9_]{0,23}$/.test(t)) role.to = t.slice(3);
    }
    if (name === 'crowd') out.crowd = { move: role.move, face: role.face, held: role.held, turn: role.turn };
    else if (name !== 'all' && out.roles.length < 6 && !out.roles.some((r) => r.name === name)) out.roles.push(role);
  }
  return out;
}

// ── A row's props column ────────────────────────────────────────────────────
export interface TownProp {
  kind: TownObject | TownMark | TownInsert | TownAnimal | 'call';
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
    if (!(TOWN_OBJECTS as readonly string[]).includes(kind) && !(TOWN_MARKS as readonly string[]).includes(kind) && !(TOWN_INSERTS as readonly string[]).includes(kind) && !isTownAnimal(kind) && kind !== 'call') continue;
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
  if (place === 'desert' || place === 'cliff' || place === 'ice' || place === 'wall' || place === 'graveyard' || place === 'trench') return 'outdoor';
  return mood === 'night' || mood === 'snow' ? 'outdoor' : 'birds';
}

/** How a crowd stands: fan = gathered behind the shot (the usual), line = single file winding away, pairs = two by
 *  two, ring = a circle around the middle, rows = ranks like an assembly. */
export const TOWN_FORMS = ['fan', 'line', 'pairs', 'ring', 'rows'] as const;
export type TownForm = (typeof TOWN_FORMS)[number];
export const TOWN_CROWD_MAX = 60;

/** Flags only the town preset reads. */
/** When things happen in a row, in seconds from its start: the picture and its sounds both go by these
 *  (2026-12-13). A throw lets go, the thing flies, the door opens, slams or is knocked on, a dog barks. */
export const THROW_RELEASE = 0.42;
export const THROW_FLIGHT = 0.42;
export const DOOR_OPEN_AT = 0.15;
export const DOOR_SLAM_AT = 0.4;
export const DOOR_KNOCKS = [0.2, 0.5, 0.8] as const;
export const DOOR_STATES = ['open', 'close', 'slam', 'knock'] as const;
/** A barking dog barks every this many seconds of reel time. */
export const BARK_EVERY = 0.8;
/** What a thrown thing leaves on the floor: a splash and pieces, food, money everywhere, or the thing itself. */
export const THROW_BREAKS = ['glass', 'cup', 'bottle', 'plate'] as const;
export const THROW_SPLASH = ['glass', 'cup', 'bottle', 'bucket'] as const;
export const THROW_FOOD = ['plate', 'sandwich', 'donut', 'bread', 'fish', 'groceries'] as const;

/** The silence before a town story's twist line (flag twist), seconds. */
export const TWIST_PAUSE = 0.7;

export const TOWN_FLAG = new RegExp(`^(?:set=(?:${TOWN_PLACES.join('|')})|${TOWN_MOODS.join('|')}|shot=(?:${TOWN_SHOTS.join('|')})|crowd=\\d{1,2}|form=(?:${TOWN_FORMS.join('|')})|grade=(?:red|gray)|roll|still|push|planes|alone|people|twist|card|babycry|do=(?:split|burn|smoke|wave|drain|arrive(?::(?:rafts|boats))?))$`);

export const TOWN_CAST_HELP =
  `One person a line: name | look. The name is what the rows call them (me, mom, mayor, baker; lower case, one word). The look is written like the blocky avatar's: ${BLOX_LOOK_HELP} ` +
  `Two extras here: kid (smaller, for children) and item=${TOWN_ITEMS.join('|')} (what shows who they are: a fire helmet, a mayor's sash, a mail bag, a king's crown, dome = a glass helmet for the moon or the sea floor, hood = a dark hood, balloon = a balloon on a string tied to them, bigballoon = a huge full one, the kind that lifts you; + between several), and work clothes: cashier, waiter, scrubs, police, security, paramedic, gown, nametag. ` +
  'Give the main character one strong shirt colour and one thing nobody else has, and keep them in every video of the series. Anyone a row names who is not listed here gets a made-up look that stays the same all video.';

export const TOWN_HELP =
  'One row is one spoken sentence and one shot: seconds | sentence | who does what | word | props | say | flags. With the voice on a spoken row lasts exactly as long as its sentence (the lines run back to back, pause=0.5 holds one longer); the seconds only time a row with nothing said, or a video with the voice off. Write one row per sentence (2 to 12 words); the camera cuts on every row and always moves, so short sentences make the fast cutting this format has. seconds = 1 (the voice sets the real length). ' +
  'sentence = what the narrator says, shown one word at a time (say = something else to read, - = silent row). Every sentence must name something that can be shown: a person, a place, an action. ' +
  `who does what = the people in the shot, commas between them, the first is who the camera is on: "me:walk:scared, mom:wave". After a name, colons and any of: a move (${TOWN_MOVES.join(', ')}), a face (${TOWN_FACES.join(', ')}), a turn (back = back to the camera, left, right), something in the hand (${TOWN_HELD.join(', ')}), and where they go during the line: to=chair (a prop of the row), to=grandma (someone else in the row), to=in (walks in from the side), to=off (walks out of the picture), to=back (walks away into the distance), to=front (comes up to the camera). They walk there (run with run), then do their move: "me:cheer:happy:to=grandma" walks over to Grandma and cheers, "wick:run:to=me" runs to me, "orrin:walk:angry:to=off" storms off. At that place they stay where they got to in the next lines. Move people the way the story does: whoever arrives walks in, whoever reaches for something walks to it, whoever leaves walks off; a story where nobody goes anywhere looks frozen. talk moves the mouth with the voice; walk and run really cross the place (back = away from the camera); frozen = stopped dead in the middle of a step, like a statue of themselves (a curse, a spell, time standing still: next to someone who walks it shows who the rule does not touch); ring = shaking what is in the hand high over the head (a bell, a lantern, a letter); climb = they go up the wall behind the place, hand over hand (at set=wall and set=castle; we see their backs, climb:front = facing us, the way you climb when you must not look away; crowd:climb puts the whole town on the wall); pull = heaving on a rope, leaning back (with the rope prop: "me:pull:right, dad:pull:left" is a tug of war, crowd:pull:left joins one side). At a place with a drop (a ledge, a spire top, an island, a cloud, a bridge, a roof, a branch, the cliff, the spike town): hang = hanging off the edge by their hands, legs over the drop (with :rope in the hand, lower down on a rope tied at the edge), to=edge = they walk to the edge and stand at it looking down, jump with to=edge = they leap off it, and fall there = falling off into the drop, the camera following them down. Use those instead of float or idle when someone hangs, steps off, slips or dives: "me:hang:scared:rope", "sola:walk:worried:to=edge", "me:jump:scared:to=edge", "sola:fall:scared". Two people together (the app puts them face to face and the other one reacts by itself): give = hands what they hold to the other one, who has it from the middle of the line ("me:give:smile:key, mom:idle" and from then on mom holds the key: write it in her hand in the next rows), hug, shake = a handshake, whisper = into the other one's ear (they listen, eyes wide), push = a shove (the other one stumbles back; never a hit), drag = pulls the other one along by the arm (they lean back, feet sliding), throw = throws what is in their hand at the other one (it flies across, lands at their feet and STAYS there in the next rows at that place: a glass, cup, bottle or plate smashes into a splash and pieces, food lands in a mess, cash scatters everywhere, anything else lies where it fell; with nobody else in the row it is thrown across the room: "me:throw:angry:glass, ex:idle" and from then on nobody holds the glass). The other one is the next person in the row, or to=name, which also walks them over first ("me:hug:cry:to=dad"). The other one's move can stay idle: it becomes take, hug, shake, listen, shoved, dragged or cower (ducking what is thrown). Alone: clap, cross = arms crossed, hips = hands on hips, sneak = tiptoeing across (moves like walk), eat (with bread, fish or a spoon), lookup = staring up at something huge, knock = knocking on a door (with door=knock: they stand at the door and knock three times), call = on the phone, held to the ear (a call seen from one end; for both ends see call= in props). ` +
  'Two special names: crowd (the townsfolk, all doing one move, with one face or one thing in the hand if you give it: "crowd:cheer", "crowd:idle:scared:lantern", "crowd:walk:back" = all with their backs to the camera; how many with the crowd=12 flag, up to 60 outdoors; how they stand with form=line (single file winding away), form=pairs (two by two), form=ring (a circle around the middle), form=rows (ranks), form=fan (gathered, the usual)) and it (the creature, picked in the Creature field: ' +
  `${TOWN_THING_MOVES.join(', ')}; bend = it bends down to the one in front of it and its mouth comes open, reach = one long arm out at them, scream = jaw wide open, arms thrown wide, shaking (the scare: once a story, at the worst moment), rise = it comes up out of the ground, sink = it goes back down, lift = it goes up into the sky; a move that carries on over several rows carries on). Empty = an empty shot of the place. Up to 6 named people a shot. ` +
  'word = a big word that pops over the picture ("DAY 3", "RULE ONE"), empty = none. ' +
  `props (; between them): things standing next to the people: ${TOWN_OBJECTS.join(', ')} (sign=TEXT a street sign, board=TEXT a notice board, stage=TEXT a wooden stage with a banner; the rest take no text: rope = a long rope across the picture with a red flag in the middle, cage = an iron cage big enough for a person, chest = a locked chest, tent, grave = a fresh grave with its stone, boat = a rowboat, chair = a wooden armchair, counter = a shop counter with a cash register on it (a checkout, a deli, a bakery, a jeweller, a front desk: the one serving stands behind it, to=counter walks up to it), door = a front door in its frame, shut; door=open (it swings open during the row), door=close (it swings shut), door=slam (open, then slammed hard: the frame shakes), door=knock (shut, three knocks shake it; with someone doing knock); the door stays the way it was left in the next rows at that place, cart = a shopping cart, car = a parked car (a driveway, a parking lot, someone pulling up or getting out), meal = a small table laid for two with plates and glasses (a date, a dinner: people who sit beside it sit at it, facing each other), raft = a small raft pulled up on the ground, pile = a heap of boxes, sacks and letters that GROWS: bigger every row it is in, row after row at the same place (debts, unread letters, the stuff someone hoards, the work piling up: shown growing, not told), crack = a crack in the ground at their feet that spreads during the row and keeps spreading in the next rows at that place (the ground giving way, a rule breaking, something coming up from below); someone who does reach or peek turns to the first one); and things over a head: over=TEXT (a number or word floating over the head: "over=3 DAYS"; all:over=7 puts it over everyone, the way a rule is worn by the whole town), bubble=text, think=text, question, exclaim. name: before one makes it that person's ("mom:bubble=not yet"; it:over=1 and it:bubble=your turn put one on the creature). ` +
  `Flags: set=${TOWN_HOME_PLACES.join('|')} (the place, it stays until the next set=; home = the main character's front yard; bedroom, kitchen and classroom are indoors). ` +
  `Places beyond the town, also with set= (a story can be set in one of these worlds from its first row, and then says so: "In this town under the sea,", "On this island,", "In this kingdom,"; keep to places that belong together): ${TOWN_FAR_PLACES.map((p) => `${p} (${TOWN_PLACE_NOTES[p]})`).join('; ')}. ` +
  `Light: ${TOWN_MOODS.join(' / ')} (it stays until changed: night reads as night, with lit windows and lamps; snow = winter: white ground, cold light, snow falling), ` +
  `shot=${TOWN_SHOTS.join('|')} (only when a row needs one: wide = the whole place, full = head to toe, mid = waist up, close = the face, low = from the ground looking up, high = from above, over = over the first one's shoulder at the second one or the creature, it = the creature with the person small in front, face = the creature's face filling the picture (its eyes, its teeth: the shot for the moment it is first seen up close, and for a scream), aerial = far out and high above, the whole world with the people small in it (the first row in a big world gets one by itself: use it again for the moment the world itself matters), top = straight down from above (the people small on the ground: someone lost, a body of a crowd, a plan laid out), thru = through something in the foreground, blurred bars or a window frame or leaves in front (someone watched, someone trapped, a secret), eyes = the eyes filling the picture (the moment they realise), thing = the row's first prop (or what the first one holds) filling the picture, the people small behind it (the object the story is about: give that object three or more of its own thing shots across the story); empty = the app picks, never the same twice in a row), ` +
  'alone = from this row on the place is empty of the people who belong to it (by day every outdoor place has a few walkers, shoppers or guards of its own, behind the story; never at night, in the rain, with the creature or with a crowd), people = they are back. ' +
  'Sitting (2026-12-13): sit in a place with seats (cinema, diner, living, drive) puts them in a real seat, and sit next to a meal or table puts them at it; seated, they stay seated in the rows after (talking, listening, shocked, crying) until they walk, run, go somewhere (to=) or stand up with another move like cheer, point or angry. Phone calls from both ends: call=PLACE in props on a row with two people splits the picture in two, the first one on top where the row is set, the second one at the bottom at that other place (call=kitchen, call=office, call=drive ...), both with a phone to the ear, a call timer between them; put call= on every row of the call, with the one talking first in who does what. Crying baby: the flag babycry makes every baby held in the row cry and squirm (mouth wide, eyes screwed shut, little arms waving). Cut-ins (in props, on a row of their own): texts=mom> where are you / me> at the movies / mom> CALL ME NOW (a phone screen with the text messages popping in one by one during the row: name> before each message, / between them; me is the owner of the phone, on the right in blue; up to 6 short messages, written the way people text), poster=WANTED: THE ONE WHO LOOKED (a poster taped to a brick wall; before the colon is the big top line), news=FISH BANNED AGAIN (a newspaper front page), note=back by six (a hand-written note), roadsign=HOLLOW ROAD 2 MI (a green road sign). For that row the whole picture is the cut-in, so leave who does what empty. Up to two a story (texts: up to three, when the story is told in texts), each one the rule in writing or a fact the story needs (a warning, a date); never one that starts something new. ' +
  'grade=red (this row is all red and black: the monster, the worst second) and grade=gray (black and white: a memory, how it used to be); for one row each, they do not carry on. ' +
  'crowd=12 (how many townsfolk; 40 to 60 with shot=wide or shot=high is the whole town in one picture, which a rule story needs at least twice: once living under the rule, once at the showdown), form=line|pairs|ring|rows|fan (how the crowd stands, it stays until the next form=), roll (the camera tips slowly), still (it barely moves: one held breath), push (it moves in hard), planes (paper planes glide down all over the place: letters from the sky, a reveal, a celebration), do= (something HAPPENS in the picture during the row, so the big moments are seen, not only said: do=split = the raft or ice floe the people stand on cracks in two and the halves drift apart, each person riding their half; do=burn = the first prop (chair, raft, crate, table, boat, or a fire) catches, the flames grow, embers fly and a smoke column climbs out of the picture; do=smoke = a tall smoke column far off, a signal seen from a distance; do=arrive (or do=arrive:boats) = a fleet of rafts (boats) comes in from far out, one after another, and bumps to a stop behind the people; do=wave = a wall of water rises behind them and breaks over them; do=drain = the sea drops while we watch. Every line that says the raft split, something burned, smoke went up, a wave hit, rafts or boats landed or the sea went down needs its do= on that row or the next, or the hub refuses the story), pause=0.6, speed=0.95, and the effects (flash on a big turn, shake when the creature steps). ';

// ── The account's signature hero (Create > Town studio) ─────────────────────
// A series people follow has the same main character every time. The user designs them once per account; the hub puts
// them in every town story's cast as "me" (the narrator), whatever look the AI wrote, and tells the AI their name.

export interface TownHero {
  /** What the narrator is called when someone says their name. */
  name: string;
  /** A cast look: kid;skin=tan;shirt=#E5484D;pants=#1F2937;hair=swoop:#2B1B10;hat=cap:#E5484D;item=glasses */
  look: string;
}

/** The hero for a town reel: the account named by cast_seed (the rules set it to the handle), else the active one. */
export function heroFor(heroes: Record<string, TownHero> | undefined, castSeed: unknown, active: string | undefined): TownHero | null {
  if (!heroes) return null;
  const key = (v: unknown): string => String(v ?? '').trim().replace(/^@/, '').toLowerCase();
  const seed = key(castSeed);
  const hit = Object.entries(heroes).find(([h]) => key(h) === seed) ?? (seed ? undefined : Object.entries(heroes).find(([h]) => key(h) === key(active)));
  return hit && hit[1].look.trim() ? hit[1] : null;
}

/** The cast with the hero as "me": their line replaces the AI's, or goes first when the story had no "me". */
export function castWithHero(cast: string, hero: TownHero): string {
  const lines = String(cast ?? '').split('\n');
  const line = `me | ${hero.look.trim()}`;
  const at = lines.findIndex((l) => (l.split('|')[0] ?? '').trim().toLowerCase() === 'me');
  if (at >= 0) lines[at] = line;
  else lines.unshift(line);
  return lines.filter((l, i) => l.trim() || i === 0).join('\n');
}

/** One line for the AI: who the hero is. */
export function heroText(handle: string, hero: TownHero): string {
  const look = hero.look.toLowerCase();
  const age = /(^|;)\s*(kid|size=kid)\s*(;|$)/.test(look) ? 'a kid' : /size=tall/.test(look) ? 'a tall adult' : 'an adult';
  return `${handle.startsWith('@') ? handle : `@${handle}`}'s hero is ${hero.name.trim() || 'unnamed'} (${age}): the narrator, "me" in the cast; the hub draws their look`;
}


/** The 2.5D style's animals, for its row help. */
export const FLAT_ANIMALS_HELP =
  ` Animals (2.5D), in props like the things: ${TOWN_ANIMALS.join(', ')} (deer = a spotted sika deer, the first of a herd with antlers; crane = the red-capped Japanese crane; monkey = a red-faced snow monkey, sitting; dog and cat coats vary). After = how many (1-8) and what they do: stand (the default), sit, eat (head down, grazing or pecking), lie, bow (head down and up again, like the deer of Nara), bark (head up, mouth snapping open, a bark every beat, heard), growl (head low, teeth bared, ears back), walk: "deer=5 bow", "dog=sit", "chicken=3 eat", "dog=bark". leash = on a leash held by the person named before it ("me:dog=leash"): it walks beside them when they walk, and leash goes with the rest ("me:dog=leash bark"). A name before one puts it beside that person ("samurai:horse", "farmer:cow"). Use one when the story is about it or it belongs in the place (the deer in Nara, the horse of a messenger, the crows over a battlefield), never as decoration in every row.`;

/** The cast of the 2.5D style: the town's looks plus whole outfits. */
export const FLAT_CAST_HELP =
  'One person a line: name | look. The name is what the rows call them (me, soldier, driver, chemist; lower case, one word). The look: ; between the parts: skin=light|tan|brown|dark (or #RRGGBB), shirt=#RRGGBB, pants=#RRGGBB, hair=none|short|swoop|long|spiky with its colour after a colon (hair=short:#2B1B10), hat=none|cap|beanie|crown|tophat|headphones (hat=cap:#F97316), and item= (+ between several): an outfit that says who they are at a glance: army (an olive uniform and a round helmet), officer (a peaked cap, collar, gold buttons, a medal), labcoat (a white coat open over the shirt), pilot (a leather jacket, a flying cap, goggles, a white scarf), guard (a red tunic and a tall black bearskin), conductor (a navy uniform and a peaked cap), chef (whites and a tall hat), worker (blue overalls and a yellow hard hat), suit (a dark jacket over a white shirt); and on the face: mustache, beard, glasses, goggles, medal, badge, sash, scarf, bow, apron, helmet, crown, hood. Work clothes for everyday stories: cashier (a store vest and a name tag), waiter (a black vest and bow tie over a white shirt), scrubs (hospital scrubs and an ID badge: nurses, doctors), police (a navy uniform, a peaked cap, a badge), security (all black, a badge), paramedic (navy with a bright stripe), gown (a hospital gown), nametag (a name tag on anyone). kid = smaller (children), size=tall. Give every real person of the story the outfit of their job and era, and keep each one the same all video. Anyone a row names who is not listed gets a made-up look that stays the same.';
