// The town preset ("In this town"): a narrated story set in one small town, told with our own blocky avatars.
// One row is one spoken sentence and one shot: the row says where it is, who is in the shot and what they do, and
// the app picks the camera (it always moves, and it cuts on every row).
//   seconds | sentence | who does what | word | props | say | flags
// Drawing lives in src/render/town3d.ts (the town, the people, the creature) and src/render/presets/town.ts (the frame).

import { ERA_SPEC, type Era } from './eras';
import { BLOX_BEARDS, BLOX_HAIR, BLOX_LOOK_HELP, BLOX_MOVES, BLOX_SKINS, BLOX_TOPS, bloxLook, type BloxLook, type BloxMove } from './blox';
import { MADE_SLOTS } from './townWorld';

/** The town itself (one map: a cut is only the camera going somewhere else on it). */
export const TOWN_HOME_PLACES = ['street', 'home', 'shops', 'square', 'school', 'park', 'hill', 'woods', 'bedroom', 'kitchen', 'classroom'] as const;
/** Places beyond the town, each a world of its own: a story can live in one of them from its first row. */
export const TOWN_FAR_PLACES = ['road', 'farm', 'graveyard', 'wall', 'castle', 'arena', 'shore', 'island', 'seabed', 'desert', 'cliff', 'cave', 'ice', 'moon', 'spikes', 'bridge', 'void', 'balloons', 'sky', 'upside', 'rail', 'trench', 'airfield', 'hall', 'office', 'cell', 'basement', 'throne', 'lab', 'cinema', 'store', 'diner', 'living', 'drive', 'tavern', 'temple', 'library', 'hut', 'smithy', 'cabin', 'warcamp'] as const;
/** The places of a story's own world (shared/townWorld.ts): what each one is, the story's world field says. */
export const TOWN_PLACES = [...TOWN_HOME_PLACES, ...TOWN_FAR_PLACES, ...MADE_SLOTS] as const;
export type TownPlace = (typeof TOWN_PLACES)[number];
export const TOWN_INDOORS: readonly TownPlace[] = ['bedroom', 'kitchen', 'classroom', 'hall', 'office', 'cell', 'basement', 'throne', 'lab', 'cinema', 'store', 'diner', 'living', 'drive', 'tavern', 'temple', 'library', 'hut', 'smithy', 'cabin', 'warcamp'];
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
  tavern: 'indoors: an old inn: a long wooden table with a bench behind it, mugs and plates on it, a bar counter with barrels stacked beside it, a big stone fireplace burning, lanterns hanging from the beams (a traveller walks in, a deal struck, a fight breaks out, news from far away; sit = on the bench at the long table)',
  temple: 'indoors: inside an old stone temple: two rows of columns with arches, an altar at the back lit by candles, tall arched windows letting in shafts of warm light, benches along the sides, an iron ring of candles overhead (an oath, a wedding, a hiding place, a secret told in the quiet)',
  library: 'indoors: an old library: bookshelves full of coloured books up to the ceiling, a ladder against them, a big reading desk with candles, open books and scrolls, a globe, a lectern (a scholar, a secret found in a book, studying all night; sit = at the desk)',
  hut: 'indoors: inside a peasant cottage: a fire on the hearth with a pot hanging over it, a straw bed, a rough table with stools, herbs and onions hanging from the beams, a small shuttered window (a poor family, a stranger at the door, a winter night, a meal; sit = on a stool at the table)',
  smithy: 'indoors: a blacksmith\'s workshop: the forge glowing under its hood, sparks in the air, an anvil on a stump, tools hanging on the wall, a water barrel (the smith at work, a sword ordered, an apprentice; move hammer works at the anvil)',
  cabin: 'indoors: a ship captain\'s cabin: a row of stern windows with the open sea and sky outside, a map table with a chart, lanterns, a sea chest, curved wooden beams (a captain\'s orders, a mutiny, a storm at sea, a stowaway; sit = at the map table)',
  warcamp: 'indoors: inside a commander\'s tent in a war camp: canvas walls and roof, a map table with markers on the map, a camp bed, a lantern, plain cloth banners (the night before a battle, a plan, a messenger with news; sit = on the stool at the map table)',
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
export const TOWN_OWN_MOVES = ['cower', 'kneel', 'reach', 'lookback', 'peek', 'carry', 'frozen', 'ring', 'climb', 'pull', 'float', 'hang', 'give', 'take', 'hug', 'shake', 'whisper', 'listen', 'push', 'shoved', 'drag', 'dragged', 'clap', 'cross', 'hips', 'sneak', 'eat', 'lookup', 'throw', 'knock', 'call', 'sweep', 'dig', 'hammer', 'read', 'write', 'lift'] as const;
/** Work moves bring their own tool when the hand is empty (2026-12-14: people doing a job, not standing about). */
export const TOWN_MOVE_TOOL: Partial<Record<(typeof TOWN_OWN_MOVES)[number], (typeof TOWN_HELD)[number]>> = { sweep: 'broom', dig: 'shovel', hammer: 'hammer', read: 'book', write: 'letter', lift: 'box' };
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
/** History kit, big (2026-12-14, the user: "pyramids, old homes, muskets, fucking all we can historically prop wise that can be reused across videos"): homes of every era, then what stands or moves beside them. */
export const HIST_HOMES = ['logcabin', 'cottage', 'tudor', 'adobe', 'igloo', 'yurt', 'tipi', 'minka', 'machiya', 'villa', 'longhouse', 'roundhut', 'colonial', 'victorian', 'saloon', 'chapel', 'keep', 'watchtower', 'mayan', 'ziggurat', 'chinahouse'] as const;
export const HIST_BIG = ['longship', 'galleon', 'junk', 'wagon', 'carriage', 'locomotive', 'biplane', 'zeppelin', 'airballoon', 'catapult', 'trebuchet', 'watermill'] as const;
export type HistHome = (typeof HIST_HOMES)[number];
export type HistBig = (typeof HIST_BIG)[number];
/** History kit, things that stand next to the people in a row (like the town's things). */
export const HIST_OBJECTS = ['anvil', 'forge', 'cauldron', 'spinwheel', 'loom', 'press', 'globe', 'telescope', 'stocks', 'plow', 'barrels', 'cannonballs', 'armor', 'treasure', 'desk', 'candelabra', 'stall', 'haycart', 'rack', 'drum'] as const;
export type HistObject = (typeof HIST_OBJECTS)[number];
/** History kit, things in the hand. */
export const HIST_HELD = ['musket', 'pistol', 'spear', 'longbow', 'shield', 'axe', 'pickaxe', 'pitchfork', 'scroll', 'quill', 'spyglass', 'compass', 'basket', 'banner', 'goblet', 'moneybag', 'tablet'] as const;
export type HistHeld = (typeof HIST_HELD)[number];

export const TOWN_HELD = ['lantern', 'envelope', 'letter', 'box', 'bag', 'book', 'flower', 'key', 'balloon', 'shovel', 'umbrella', 'candle', 'bread', 'spoon', 'broom', 'cup', 'bell', 'map', 'coin', 'clock', 'torch', 'sword', 'bucket', 'fish', 'rope', 'baby', 'plate', 'glass', 'bottle', 'groceries', 'sandwich', 'donut', 'cash', 'card', 'receipt', 'hammer', ...HIST_HELD] as const;
export type TownHeld = (typeof TOWN_HELD)[number];
export const isTownHeld = (v: string): v is TownHeld => (TOWN_HELD as readonly string[]).includes(v);

/** Things someone wears that say who they are (in a cast look: item=helmet+badge). */
export const TOWN_ITEMS = ['helmet', 'sash', 'mailbag', 'nightcap', 'apron', 'badge', 'glasses', 'scarf', 'bow', 'crown', 'dome', 'hood', 'balloon', 'bigballoon'] as const;
/** What the flat (2.5D) people can wear on top: whole outfits that say who someone is, and faces. */
export const FLAT_ITEMS = ['army', 'officer', 'labcoat', 'pilot', 'guard', 'conductor', 'chef', 'worker', 'suit', 'goggles', 'mustache', 'beard', 'medal', 'cashier', 'waiter', 'scrubs', 'police', 'security', 'paramedic', 'gown', 'nametag'] as const;
/** Clothes of the past (2026-12-14, the user: "clothes of the period"): whole outfits for history stories, worn by
 *  both kinds of people (the 2.5D painter and the blocky 3D avatars). Plain colours only: no real army's insignia, no
 *  flags, no sacred dress. */
export const PERIOD_ITEMS = ['toga', 'legionary', 'hoplite', 'pharaoh', 'egyptian', 'caveman', 'knight', 'peasant', 'noble', 'monk', 'viking', 'samurai', 'kimono', 'hanfu', 'desert', 'pirate', 'colonial', 'musketeer', 'cowboy', 'pioneer', 'gentleman', 'lady', 'dress'] as const;
export type PeriodItem = (typeof PERIOD_ITEMS)[number];
/** Their colours (shirt = the top or the robe, pants = what shows below it), for both kinds of people. dress keeps the
 *  look's own shirt colour, so a cast can have dresses of any colour. */
export const PERIOD_CLOTHES: Record<PeriodItem, { shirt?: string; pants: string }> = {
  toga: { shirt: '#F1EBDD', pants: '#F1EBDD' },
  legionary: { shirt: '#A8322B', pants: '#A8322B' },
  hoplite: { shirt: '#8C3A2B', pants: '#8C3A2B' },
  pharaoh: { shirt: '#F4EEDD', pants: '#F4EEDD' },
  egyptian: { shirt: '#F4EEDD', pants: '#F4EEDD' },
  caveman: { shirt: '#8A6239', pants: '#8A6239' },
  knight: { shirt: '#9AA3AD', pants: '#6F7780' },
  peasant: { shirt: '#8B6B47', pants: '#5E4A33' },
  noble: { shirt: '#6B2A4E', pants: '#2E2433' },
  monk: { shirt: '#6B4B2E', pants: '#6B4B2E' },
  viking: { shirt: '#5D6B4A', pants: '#5A4632' },
  samurai: { shirt: '#7A2626', pants: '#2B2B33' },
  kimono: { shirt: '#3E5E8A', pants: '#3E5E8A' },
  hanfu: { shirt: '#B23A3A', pants: '#B23A3A' },
  desert: { shirt: '#E9DFC8', pants: '#E9DFC8' },
  pirate: { shirt: '#EDE6D6', pants: '#3A3F55' },
  colonial: { shirt: '#4A5E7A', pants: '#E6DFCF' },
  musketeer: { shirt: '#2F3F66', pants: '#E6DFCF' },
  cowboy: { shirt: '#B5763C', pants: '#3C4E6E' },
  pioneer: { shirt: '#7B8FA6', pants: '#4A3C30' },
  gentleman: { shirt: '#2B2B33', pants: '#3A3A44' },
  lady: { shirt: '#7E3A5C', pants: '#7E3A5C' },
  dress: { pants: '' },
};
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
export const TOWN_OBJECTS = ['sign', 'board', 'well', 'statue', 'door', 'stage', 'table', 'crate', 'fire', 'rope', 'cage', 'chest', 'tent', 'grave', 'boat', 'chair', 'raft', 'pile', 'crack', 'counter', 'cart', 'car', 'meal', ...HIST_OBJECTS] as const;

/** Animals that stand in the place, painted flat (the 2.5D style; the user, 2026-12-13). In the props column like the
 *  things: "deer=3 bow", "dog=sit", "samurai:horse" (beside that person). */
export const TOWN_ANIMALS = ['dog', 'cat', 'horse', 'cow', 'pig', 'sheep', 'chicken', 'deer', 'monkey', 'fox', 'crane', 'crow', 'rabbit', 'bear', 'ox', 'donkey', 'camel', 'elephant', 'goat'] as const;
export type TownAnimal = (typeof TOWN_ANIMALS)[number];
export const isTownAnimal = (k: string): k is TownAnimal => (TOWN_ANIMALS as readonly string[]).includes(k);
/** Landmarks (2026-12-14, the user: "invent props for most popular historical stuff, buildings and whatnot"): big
 *  things that stand behind the people and stay at that place for the whole story, written in the props column like the
 *  things ("torii=3; lanterns=4; pagoda"; = how many, for the ones that come in rows). Outdoors only. */
export const TOWN_LANDMARKS = ['torii', 'shrine', 'pagoda', 'jcastle', 'lanterns', 'sakura', 'bamboo', 'fuji', 'pyramid', 'sphinx', 'obelisk', 'temple', 'colosseum', 'arch', 'aqueduct', 'greatwall', 'stonehenge', 'moai', 'cathedral', 'lighthouse', 'clocktower', 'windmill', 'factory', 'cannon', 'tank', ...HIST_HOMES, ...HIST_BIG] as const;
export type TownLandmark = (typeof TOWN_LANDMARKS)[number];
export const isTownLandmark = (k: string): k is TownLandmark => (TOWN_LANDMARKS as readonly string[]).includes(k);

/** Things that happen in the picture during a row (do=): what the narrator says is seen, not only said. */
export const TOWN_DOES = ['split', 'burn', 'smoke', 'arrive', 'wave', 'drain'] as const;
export type TownDo = (typeof TOWN_DOES)[number];
export type TownObject = (typeof TOWN_OBJECTS)[number];
/** Things over a head. */
/** Cut-ins: for one row the whole picture is this (a poster on a wall, a front page, a note, a road sign). */
export const TOWN_INSERTS = ['poster', 'news', 'note', 'roadsign', 'texts', 'map'] as const;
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

// The made-up looks (2026-12-15, the user: "all in this town characters have the same shit hair ... more diff color
// clothing and hair"): bright and muted tops, jeans and chinos, natural hair with the odd dyed head, thirteen cuts.
const SHIRTS = [
  '#E5484D', '#3B82F6', '#22B8A6', '#F97316', '#A855F7', '#3FB950', '#F5C518', '#EC4899', '#0EA5E9', '#84CC16',
  '#64748B', '#B45309', '#F4F1EA', '#2A2D34', '#8B1E2D', '#1E3A8A', '#5F7A2E', '#D4A017', '#B9A7E8', '#F29E8E',
  '#8FD6C2', '#C9CCD1', '#0F766E', '#A21C5B', '#6D4C9F', '#E07B39',
];
const PANTS = ['#1F2937', '#111827', '#374151', '#3B4A6B', '#2F5D8A', '#5E83B0', '#C2A878', '#8B7D6B', '#5B4636', '#55613A', '#9CA3AF', '#E3DCCB', '#2F3E46', '#6B2737'];
const HAIRS = ['#2B1B10', '#15121C', '#15121C', '#6B4423', '#4A2E1E', '#C9A86A', '#E6CC85', '#F0E4C2', '#A0522D', '#B9542A', '#8A8378', '#D8D4CC'];
const DYED = ['#E0559A', '#3B82F6', '#8B5CF6', '#22B8A6', '#D63B3B', '#F2C94C'];
const SKINS = Object.keys(BLOX_SKINS);
/** Each cut with how often it comes up. */
const HAIR_KINDS: ReadonlyArray<[(typeof BLOX_HAIR)[number], number]> = [
  ['short', 3], ['swoop', 2], ['side', 2], ['buzz', 2], ['curly', 2], ['afro', 1.2], ['spiky', 1], ['mohawk', 0.5],
  ['bob', 1.6], ['long', 2], ['ponytail', 1.6], ['bun', 1.2], ['braids', 1.1], ['none', 0.9],
];
const TOPS: ReadonlyArray<[(typeof BLOX_TOPS)[number], number]> = [['long', 3], ['tee', 3.2], ['jacket', 2], ['hoodie', 1.8], ['vest', 0.8], ['stripes', 1.4], ['polo', 1.4]];
/** Jackets and vests: denim, black, olive, tan, navy, burgundy, grey, brown leather. */
const OVER = ['#3E5F8A', '#1C1D22', '#56603A', '#B89A6A', '#1F2A44', '#6E1F2B', '#6B7280', '#5A3A24', '#E8E4DA'];
const SHOES = ['#F4F4F2', '#F4F4F2', '#1A1A1E', '#1A1A1E', '#5A3A24', '#8A8F98', '#C0392B', '#1F3A6E', '#C9B79A'];
/** Cuts that read as long-haired, where a skirt sometimes goes. */
const LONGISH = ['long', 'bob', 'ponytail', 'bun', 'braids'];
const BEARDS: ReadonlyArray<[(typeof BLOX_BEARDS)[number], number]> = [['none', 14], ['full', 2.2], ['stubble', 1.8], ['goatee', 1.4], ['mustache', 1]];

/** A look made up from a name, so anyone the story mentions has a face and clothes that stay the same all video. */
export function townAutoLook(name: string, seed = '', era: Era | '' = ''): string {
  // One hash per part, so the parts do not move together (one hash cut into bit ranges paired colours with cuts).
  const u = (part: string): number => hashStr(`${seed}|${name}|${part}`) / 4294967296;
  const at = <T>(list: readonly T[], part: string): T => list[Math.floor(u(part) * list.length)];
  const weighted = <T>(list: ReadonlyArray<[T, number]>, part: string): T => {
    let r = u(part) * list.reduce((a, [, w]) => a + w, 0);
    for (const [v, w] of list) if ((r -= w) < 0) return v;
    return list[0][0];
  };
  const hair = weighted(HAIR_KINDS, 'cut');
  const hairColor = u('dye') < 0.07 ? at(DYED, 'dyed') : at(HAIRS, 'hair');
  const beard = LONGISH.includes(hair) && hair !== 'bun' && hair !== 'long' ? 'none' : weighted(BEARDS, 'beard');
  const shirt = at(SHIRTS, 'shirt');
  const face = `skin=${at(SKINS, 'skin')};hair=${hair}:${hairColor}${beard === 'none' ? '' : `;beard=${beard}`}`;
  // In an era (2026-12-14) they wear its clothes instead of today's cap, jacket and trainers.
  if (era) return `${face};shirt=${shirt};pants=${at(PANTS, 'pants')};item=${at(ERA_SPEC[era].wear, 'wear')}`;
  const top = weighted(TOPS, 'top');
  // A jacket or a vest in its own colour; stripes in another top colour; a polo's collar a shade of the shirt.
  let second = top === 'stripes' ? at(SHIRTS, 'stripe') : top === 'jacket' || top === 'vest' ? at(OVER, 'over') : '';
  if (second === shirt) second = top === 'stripes' ? '#F4F1EA' : '#1C1D22';
  const bottom = LONGISH.includes(hair) && u('skirt') < 0.3 ? 'skirt' : u('shorts') < 0.16 ? 'shorts' : 'pants';
  const hat = u('hat') < 0.13 ? (u('hatkind') < 0.6 ? 'cap' : 'beanie') : 'none';
  return [
    face,
    `shirt=${shirt}`,
    `pants=${at(PANTS, 'pants')}`,
    `top=${top}${second ? `:${second}` : ''}`,
    bottom === 'pants' ? '' : `bottom=${bottom}`,
    `shoes=${at(SHOES, 'shoes')}`,
    hat === 'none' ? '' : `hat=${hat}:${at(SHIRTS, 'hatcolor')}`,
  ]
    .filter(Boolean)
    .join(';');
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
    else if (low.startsWith('item=')) items = low.slice(5).split(/[+,\s]+/).filter((w) => (TOWN_ITEMS as readonly string[]).includes(w) || (FLAT_ITEMS as readonly string[]).includes(w) || (PERIOD_ITEMS as readonly string[]).includes(w));
  }
  // A made-up look can carry an outfit too (an era's clothes, 2026-12-14): used when the look itself names none.
  if (!/(^|;)\s*item=/i.test(raw)) {
    const fi = /(^|;)\s*item=([^;]*)/i.exec(fallback);
    if (fi) items = fi[2].toLowerCase().split(/[+,\s]+/).filter((w) => (TOWN_ITEMS as readonly string[]).includes(w) || (FLAT_ITEMS as readonly string[]).includes(w) || (PERIOD_ITEMS as readonly string[]).includes(w));
  }
  const look = bloxLook(raw, fallback);
  // An outfit (a uniform, a suit, clothes of the past) is the whole top and bottom: not the made-up look's jacket,
  // hoodie, shorts or skirt, unless the look itself asks for one.
  if (items.some((w) => OUTFITS.includes(w))) {
    if (!/(^|;)\s*top=/i.test(raw)) look.top = 'long';
    if (!/(^|;)\s*bottom=/i.test(raw)) look.bottom = 'pants';
  }
  // A cast look that names its own hair is a whole head: no beard or skirt carried over from the made-up look
  // (that one was picked for a different cut, and a "mom | hair=long" grew a beard).
  if (/(^|;)\s*hair=/i.test(raw)) {
    if (!/(^|;)\s*beard=/i.test(raw)) look.beard = 'none';
    if (!/(^|;)\s*bottom=/i.test(raw) && look.bottom === 'skirt') look.bottom = 'pants';
  }
  if (items.includes('beard') && look.beard === 'none') look.beard = 'full';
  if (items.includes('mustache') && look.beard === 'none') look.beard = 'mustache';
  if (scale < 0.9) look.beard = 'none';
  // An outfit (a lab coat, a suit, a uniform) brings its own hat or none: not the made-up look's cap.
  if (!/(^|;)\s*hat=/i.test(raw) && items.some((w) => (FLAT_ITEMS as readonly string[]).includes(w) || (PERIOD_ITEMS as readonly string[]).includes(w))) look.hat = 'none';
  for (const w of items) {
    const c = PERIOD_CLOTHES[w as PeriodItem];
    if (!c) continue;
    if (c.shirt && !/(^|;)\s*shirt=/i.test(raw)) look.shirt = c.shirt;
    if (!/(^|;)\s*pants=/i.test(raw)) look.pants = c.pants || look.shirt;
  }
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

/** Items that are a whole set of clothes. */
const OUTFITS: readonly string[] = ['army', 'officer', 'labcoat', 'pilot', 'guard', 'conductor', 'chef', 'worker', 'suit', 'cashier', 'waiter', 'scrubs', 'police', 'security', 'paramedic', 'gown', ...PERIOD_ITEMS];

/** The cast field: one "name | look" a line. Anyone not listed gets a made-up look from their name. */
export function townCast(rows: string[][], seed = '', era: Era | '' = ''): Map<string, TownLook> {
  const out = new Map<string, TownLook>();
  for (const r of rows) {
    const name = (r[0] ?? '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{0,23}$/.test(name) || RESERVED.includes(name)) continue;
    const auto = townAutoLook(name, seed, era);
    const raw = r.slice(1).join(';');
    // In an era, a cast look without an outfit wears the era's clothes too (it keeps its own colours and face).
    const wear = era && !/(^|;)\s*item=/i.test(raw) ? `;${/item=[a-z]+/.exec(auto)?.[0] ?? ''}` : '';
    out.set(name, townLook(raw + wear, auto));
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
  kind: TownObject | TownMark | TownInsert | TownAnimal | TownLandmark | 'call';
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
    if (!(TOWN_OBJECTS as readonly string[]).includes(kind) && !(TOWN_MARKS as readonly string[]).includes(kind) && !(TOWN_INSERTS as readonly string[]).includes(kind) && !isTownAnimal(kind) && !isTownLandmark(kind) && kind !== 'call') continue;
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
  `Two extras here: kid (smaller, for children) and item=${TOWN_ITEMS.join('|')} (what shows who they are: a fire helmet, a mayor's sash, a mail bag, a king's crown, dome = a glass helmet for the moon or the sea floor, hood = a dark hood, balloon = a balloon on a string tied to them, bigballoon = a huge full one, the kind that lifts you; + between several), and work clothes: cashier, waiter, scrubs, police, security, paramedic, gown, nametag. Clothes of the past, for history stories (item= like the others, one outfit each): toga (Rome or Greece: a white toga, laurel), legionary (a Roman soldier: red tunic, metal plates, crested helmet), hoplite (a Greek soldier: bronze helmet and breastplate, red cloak), pharaoh (the striped headdress, gold collar), egyptian (white linen, a collar), caveman (furs), knight (mail, a plain surcoat, helmet with the visor up), peasant (a rough tunic, rope belt, hood down), noble (doublet, short cape, feathered cap), monk (a long robe, rope belt), viking (tunic, fur cloak, round helmet, no horns), samurai (armour plates, kabuto), kimono, hanfu (an old Chinese robe), desert (a long robe and headscarf), pirate (sash, tricorn, boots), colonial (1700s: long coat, waistcoat, tricorn), musketeer (a plain 1700s soldier coat, white crossbelts, tricorn), cowboy (hat, vest, bandana), pioneer (suspenders, straw hat), gentleman (frock coat, top hat), lady (a long dress and bonnet), dress (a long dress in the shirt colour). Give every person of a history story the clothes of their time and job (a farmer = peasant, a lord = noble, a soldier = the soldier of their era), keep each one the same all video, and set the era in the world field so everyone else matches. ` +
  'Give the main character one strong shirt colour and one thing nobody else has, and keep them in every video of the series. Anyone a row names who is not listed here gets a made-up look that stays the same all video.';

export const TOWN_HELP =
  'One row is one spoken sentence and one shot: seconds | sentence | who does what | word | props | say | flags. With the voice on a spoken row lasts exactly as long as its sentence (the lines run back to back, pause=0.5 holds one longer); the seconds only time a row with nothing said, or a video with the voice off. Write one row per sentence (2 to 12 words); the camera cuts on every row and always moves, so short sentences make the fast cutting this format has. seconds = 1 (the voice sets the real length). ' +
  'sentence = what the narrator says, shown one word at a time (say = something else to read, - = silent row). Every sentence must name something that can be shown: a person, a place, an action. ' +
  `who does what = the people in the shot, commas between them, the first is who the camera is on: "me:walk:scared, mom:wave". After a name, colons and any of: a move (${TOWN_MOVES.join(', ')}), a face (${TOWN_FACES.join(', ')}), a turn (back = back to the camera, left, right), something in the hand (${TOWN_HELD.join(', ')}), and where they go during the line: to=chair (a prop of the row), to=grandma (someone else in the row), to=in (walks in from the side), to=off (walks out of the picture), to=back (walks away into the distance), to=front (comes up to the camera). They walk there (run with run), then do their move: "me:cheer:happy:to=grandma" walks over to Grandma and cheers, "wick:run:to=me" runs to me, "orrin:walk:angry:to=off" storms off. At that place they stay where they got to in the next lines. Move people the way the story does: whoever arrives walks in, whoever reaches for something walks to it, whoever leaves walks off; a story where nobody goes anywhere looks frozen. talk moves the mouth with the voice; walk and run really cross the place (back = away from the camera); frozen = stopped dead in the middle of a step, like a statue of themselves (a curse, a spell, time standing still: next to someone who walks it shows who the rule does not touch); ring = shaking what is in the hand high over the head (a bell, a lantern, a letter); climb = they go up the wall behind the place, hand over hand (at set=wall and set=castle; we see their backs, climb:front = facing us, the way you climb when you must not look away; crowd:climb puts the whole town on the wall); pull = heaving on a rope, leaning back (with the rope prop: "me:pull:right, dad:pull:left" is a tug of war, crowd:pull:left joins one side). At a place with a drop (a ledge, a spire top, an island, a cloud, a bridge, a roof, a branch, the cliff, the spike town): hang = hanging off the edge by their hands, legs over the drop (with :rope in the hand, lower down on a rope tied at the edge), to=edge = they walk to the edge and stand at it looking down, jump with to=edge = they leap off it, and fall there = falling off into the drop, the camera following them down. Use those instead of float or idle when someone hangs, steps off, slips or dives: "me:hang:scared:rope", "sola:walk:worried:to=edge", "me:jump:scared:to=edge", "sola:fall:scared". Two people together (the app puts them face to face and the other one reacts by itself): give = hands what they hold to the other one, who has it from the middle of the line ("me:give:smile:key, mom:idle" and from then on mom holds the key: write it in her hand in the next rows), hug, shake = a handshake, whisper = into the other one's ear (they listen, eyes wide), push = a shove (the other one stumbles back; never a hit), drag = pulls the other one along by the arm (they lean back, feet sliding), throw = throws what is in their hand at the other one (it flies across, lands at their feet and STAYS there in the next rows at that place: a glass, cup, bottle or plate smashes into a splash and pieces, food lands in a mess, cash scatters everywhere, anything else lies where it fell; with nobody else in the row it is thrown across the room: "me:throw:angry:glass, ex:idle" and from then on nobody holds the glass). The other one is the next person in the row, or to=name, which also walks them over first ("me:hug:cry:to=dad"). The other one's move can stay idle: it becomes take, hug, shake, listen, shoved, dragged or cower (ducking what is thrown). Alone: clap, cross = arms crossed, hips = hands on hips, sneak = tiptoeing across (moves like walk), eat (with bread, fish or a spoon), work moves that bring their tool if the hand is empty: sweep (a broom), dig (a shovel), hammer (banging a hammer down on what is in front), read (a book), write (on a letter), lift (a box held up over the head); give people a job like these whenever the line lets them (someone who waits sweeps, someone who builds hammers), lookup = staring up at something huge, knock = knocking on a door (with door=knock: they stand at the door and knock three times), call = on the phone, held to the ear (a call seen from one end; for both ends see call= in props). ` +
  'Two special names: crowd (the townsfolk, all doing one move, with one face or one thing in the hand if you give it: "crowd:cheer", "crowd:idle:scared:lantern", "crowd:walk:back" = all with their backs to the camera; how many with the crowd=12 flag, up to 60 outdoors; how they stand with form=line (single file winding away), form=pairs (two by two), form=ring (a circle around the middle), form=rows (ranks), form=fan (gathered, the usual)) and it (the creature, picked in the Creature field: ' +
  `${TOWN_THING_MOVES.join(', ')}; bend = it bends down to the one in front of it and its mouth comes open, reach = one long arm out at them, scream = jaw wide open, arms thrown wide, shaking (the scare: once a story, at the worst moment), rise = it comes up out of the ground, sink = it goes back down, lift = it goes up into the sky; a move that carries on over several rows carries on). Empty = an empty shot of the place. Up to 6 named people a shot. ` +
  'word = a big word that pops over the picture ("DAY 3", "RULE ONE"), empty = none. ' +
  `props (; between them): things standing next to the people: ${TOWN_OBJECTS.join(', ')} (sign=TEXT a street sign, board=TEXT a notice board, stage=TEXT a wooden stage with a banner; the rest take no text: rope = a long rope across the picture with a red flag in the middle, cage = an iron cage big enough for a person, chest = a locked chest, tent, grave = a fresh grave with its stone, boat = a rowboat, chair = a wooden armchair, counter = a shop counter with a cash register on it (a checkout, a deli, a bakery, a jeweller, a front desk: the one serving stands behind it, to=counter walks up to it), door = a front door in its frame, shut; door=open (it swings open during the row), door=close (it swings shut), door=slam (open, then slammed hard: the frame shakes), door=knock (shut, three knocks shake it; with someone doing knock); the door stays the way it was left in the next rows at that place, cart = a shopping cart, car = a parked car (a driveway, a parking lot, someone pulling up or getting out), meal = a small table laid for two with plates and glasses (a date, a dinner: people who sit beside it sit at it, facing each other), raft = a small raft pulled up on the ground, pile = a heap of boxes, sacks and letters that GROWS: bigger every row it is in, row after row at the same place (debts, unread letters, the stuff someone hoards, the work piling up: shown growing, not told), crack = a crack in the ground at their feet that spreads during the row and keeps spreading in the next rows at that place (the ground giving way, a rule breaking, something coming up from below); someone who does reach or peek turns to the first one); and things over a head: over=TEXT (a number or word floating over the head: "over=3 DAYS"; all:over=7 puts it over everyone, the way a rule is worn by the whole town), bubble=text, think=text, question, exclaim. name: before one makes it that person's ("mom:bubble=not yet"; it:over=1 and it:bubble=your turn put one on the creature). History things, for any story set in the past (the same props column): anvil (on a stump, a hammer on it), forge (glowing coals, bellows), cauldron (bubbling over a fire), spinwheel (a spinning wheel that turns), loom, press (a wooden printing press), globe (an old globe that turns), telescope (brass, on a tripod), stocks (the town pillory, empty), plow, barrels (a stack), cannonballs (a pile), armor (a knight's suit on a stand), treasure (an open chest spilling gold), desk (an old writing desk: ink, quill, candle, scrolls), candelabra (lit), stall (a market stall with an awning), haycart, rack (spears, muskets and a shield), drum. History things in the hand (after a name like the others): musket (held upright), pistol (flintlock), spear, longbow, shield, axe, pickaxe, pitchfork, scroll, quill, spyglass, compass, basket, banner (a plain cloth banner on a pole, never a real flag), goblet, moneybag, tablet (stone). ` +
  `Flags: set=${TOWN_HOME_PLACES.join('|')} (the place, it stays until the next set=; home = the main character's front yard; bedroom, kitchen and classroom are indoors). ` +
  `Places beyond the town, also with set= (a story can be set in one of these worlds from its first row, and then says so: "In this town under the sea,", "On this island,", "In this kingdom,"; keep to places that belong together): ${TOWN_FAR_PLACES.map((p) => `${p} (${TOWN_PLACE_NOTES[p]})`).join('; ')}. ` +
  `Light: ${TOWN_MOODS.join(' / ')} (it stays until changed: night reads as night, with lit windows and lamps; snow = winter: white ground, cold light, snow falling), ` +
  `shot=${TOWN_SHOTS.join('|')} (only when a row needs one: wide = the whole place, full = head to toe, mid = waist up, close = the face, low = from the ground looking up, high = from above, over = over the first one's shoulder at the second one or the creature, it = the creature with the person small in front, face = the creature's face filling the picture (its eyes, its teeth: the shot for the moment it is first seen up close, and for a scream), aerial = far out and high above, the whole world with the people small in it (the first row in a big world gets one by itself: use it again for the moment the world itself matters), top = straight down from above (the people small on the ground: someone lost, a body of a crowd, a plan laid out), thru = through something in the foreground, blurred bars or a window frame or leaves in front (someone watched, someone trapped, a secret), eyes = the eyes filling the picture (the moment they realise), thing = the row's first prop (or what the first one holds) filling the picture, the people small behind it (the object the story is about: give that object three or more of its own thing shots across the story); empty = the app picks, never the same twice in a row), ` +
  'alone = from this row on the place is empty of the people who belong to it (by day every outdoor place has a few walkers, shoppers or guards of its own, behind the story; never at night, in the rain, with the creature or with a crowd), people = they are back. ' +
  'Sitting (2026-12-13): sit in a place with seats (cinema, diner, living, drive, tavern, library, hut, cabin, warcamp) puts them in a real seat, and sit next to a meal or table puts them at it; seated, they stay seated in the rows after (talking, listening, shocked, crying) until they walk, run, go somewhere (to=) or stand up with another move like cheer, point or angry. Phone calls from both ends: call=PLACE in props on a row with two people splits the picture in two, the first one on top where the row is set, the second one at the bottom at that other place (call=kitchen, call=office, call=drive ...), both with a phone to the ear, a call timer between them; put call= on every row of the call, with the one talking first in who does what. Crying baby: the flag babycry makes every baby held in the row cry and squirm (mouth wide, eyes screwed shut, little arms waving). Cut-ins (in props, on a row of their own): texts=mom> where are you / me> at the movies / mom> CALL ME NOW (a phone screen with the text messages popping in one by one during the row: name> before each message, / between them; me is the owner of the phone, on the right in blue; up to 6 short messages, written the way people text), poster=WANTED: THE ONE WHO LOOKED (a poster taped to a brick wall; before the colon is the big top line), news=FISH BANNED AGAIN (a newspaper front page), note=back by six (a hand-written note), roadsign=HOLLOW ROAD 2 MI (a green road sign), map=europe lit france+spain dot paris from spain to mexico (a map: first what it shows, a region (world, europe, westerneurope, easterneurope, scandinavia, britain, mediterranean, middleeast, africa, northafrica, asia, eastasia, southasia, southeastasia, centralasia, northamerica, centralamerica, southamerica, americas, caribbean, oceania, pacific, atlantic, balkans, arabia) or one country; then lit A+B = countries glowing red with their names, dot A+B = pins dropping on famous cities (rome, athens, cairo, kyoto, ise, edo, london, paris, constantinople, jerusalem, babylon, tenochtitlan, cusco, jamestown, pearl harbor and many more) or countries, from A to B = a route drawing itself across, zoom = it starts from far out and zooms in; borders as they are now, so name the countries of now (persia = iran, gaul = france, rome = italy work too); use it where the story moves across the world or says where something is). For that row the whole picture is the cut-in, so leave who does what empty. Up to two a story (texts: up to three, when the story is told in texts), each one the rule in writing or a fact the story needs (a warning, a date); never one that starts something new. ' +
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
  ` Animals (2.5D), in props like the things: ${TOWN_ANIMALS.join(', ')} (deer = a spotted sika deer, the first of a herd with antlers; crane = the red-capped Japanese crane; monkey = a red-faced snow monkey, sitting; dog and cat coats vary). After = how many (1-8) and what they do: stand (the default), sit, eat (head down, grazing or pecking), lie, bow (head down and up again, like the deer of Nara), bark (head up, mouth snapping open, a bark every beat, heard), growl (head low, teeth bared, ears back), walk: "deer=5 bow", "dog=sit", "chicken=3 eat", "dog=bark". leash = on a leash held by the person named before it ("me:dog=leash"): it walks beside them when they walk, and leash goes with the rest ("me:dog=leash bark"). A name before one puts it beside that person ("samurai:horse", "farmer:cow"). Use one when the story is about it or it belongs in the place (the deer in Nara, the horse of a messenger, the crows over a battlefield), never as decoration in every row. ox, donkey, camel, elephant and goat are there too; harness puts working gear on one (a collar and traces, a yoke on an ox: "ox=2 harness walk" pulling a plow), and a wagon or carriage landmark comes with its own team in harness (oxen for a wagon, horses for a carriage, or whichever of horse, ox, donkey or camel the story names at that place).`;

/** The 2.5D style's landmarks, for its row help. */
export const FLAT_LANDMARKS_HELP =
  ` Landmarks, in props like the things, for the place a story is about: ${TOWN_LANDMARKS.join(', ')} (torii = a red shrine gate over the path, shrine = an old Shinto shrine hall with a thatched roof and its fence, pagoda = a five-storey pagoda, jcastle = a Japanese castle keep on its stone base, lanterns = stone lanterns lining the path, sakura = a cherry tree in bloom, bamboo = a bamboo grove, fuji = a snow-capped volcano on the horizon, pyramid, sphinx, obelisk, temple = a Greek temple of columns, colosseum = a Roman arena, half broken, arch = a Roman triumphal arch, aqueduct = a Roman aqueduct of arches, greatwall = a great wall winding over hills with towers, stonehenge = a ring of standing stones, moai = an Easter Island stone head, cathedral, lighthouse, clocktower, windmill (it turns), factory = a brick mill with chimneys, cannon, tank = an old tank with no markings). After = how many, for the ones that come in rows: torii=5 (a tunnel of gates), lanterns=6, pyramid=3, moai=5, sakura=3, cannon=2. Name one once at a place and it stands there behind the people in every row at that place, all story long (write it on the first row there). Homes and buildings of the past, the same way (they stand in a row behind the people like a street; cottage=4 is a village): logcabin, cottage (stone, thatched), tudor (timber-framed), adobe, igloo, yurt, tipi, minka (a Japanese farmhouse), machiya (a Japanese townhouse), villa (Roman), longhouse (Viking), roundhut, colonial (a Georgian brick house), victorian, saloon (the Wild West), chapel, keep (a castle tower), watchtower, mayan (a stepped pyramid), ziggurat, chinahouse. Ships and machines: longship, galleon, junk, wagon (a covered wagon), carriage, locomotive (a steam engine, smoking), catapult, trebuchet, watermill (its wheel turns); in the sky: biplane, zeppelin, airballoon. Outdoors only, and best on open ground (a made place's square, desert, hill, farm, shore, road, park, woods): a town set's own houses can stand in front of it. The row that names it with shot=wide looks past the people at it. Use them to show where a real story happens: a story about the Ise shrine gets shrine and torii, Giza gets pyramid=3 and sphinx, Rome gets colosseum.`;

/** The cast of the 2.5D style: the town's looks plus whole outfits. */
export const FLAT_CAST_HELP =
  'One person a line: name | look. The name is what the rows call them (me, soldier, driver, chemist; lower case, one word). The look: ; between the parts: skin=light|tan|brown|dark (or #RRGGBB), shirt=#RRGGBB, pants=#RRGGBB, hair=none|short|swoop|long|spiky with its colour after a colon (hair=short:#2B1B10), hat=none|cap|beanie|crown|tophat|headphones (hat=cap:#F97316), and item= (+ between several): an outfit that says who they are at a glance: army (an olive uniform and a round helmet), officer (a peaked cap, collar, gold buttons, a medal), labcoat (a white coat open over the shirt), pilot (a leather jacket, a flying cap, goggles, a white scarf), guard (a red tunic and a tall black bearskin), conductor (a navy uniform and a peaked cap), chef (whites and a tall hat), worker (blue overalls and a yellow hard hat), suit (a dark jacket over a white shirt); and on the face: mustache, beard, glasses, goggles, medal, badge, sash, scarf, bow, apron, helmet, crown, hood. Work clothes for everyday stories: cashier (a store vest and a name tag), waiter (a black vest and bow tie over a white shirt), scrubs (hospital scrubs and an ID badge: nurses, doctors), police (a navy uniform, a peaked cap, a badge), security (all black, a badge), paramedic (navy with a bright stripe), gown (a hospital gown), nametag (a name tag on anyone). Clothes of the past, for history stories (item= like the others, one outfit each): toga (Rome or Greece: a white toga, laurel), legionary (a Roman soldier: red tunic, metal plates, crested helmet), hoplite (a Greek soldier: bronze helmet and breastplate, red cloak), pharaoh (the striped headdress, gold collar), egyptian (white linen, a collar), caveman (furs), knight (mail, a plain surcoat, helmet with the visor up), peasant (a rough tunic, rope belt, hood down), noble (doublet, short cape, feathered cap), monk (a long robe, rope belt), viking (tunic, fur cloak, round helmet, no horns), samurai (armour plates, kabuto), kimono, hanfu (an old Chinese robe), desert (a long robe and headscarf), pirate (sash, tricorn, boots), colonial (1700s: long coat, waistcoat, tricorn), musketeer (a plain 1700s soldier coat, white crossbelts, tricorn), cowboy (hat, vest, bandana), pioneer (suspenders, straw hat), gentleman (frock coat, top hat), lady (a long dress and bonnet), dress (a long dress in the shirt colour). Give every person of a history story the clothes of their time and job (a farmer = peasant, a lord = noble, a soldier = the soldier of their era), keep each one the same all video, and set the era in the world field so everyone else matches. kid = smaller (children), size=tall. Give every real person of the story the outfit of their job and era, and keep each one the same all video. Anyone a row names who is not listed gets a made-up look that stays the same.';
