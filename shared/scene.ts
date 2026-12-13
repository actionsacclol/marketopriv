// The Studio's 3D scenes ("scene" preset): real rigged people, real models, real skies. One row is one spoken
// sentence and one shot, written like the town's rows so an AI that knows one knows both:
//   seconds | sentence | who does what | word | props | say | flags
// The AI only writes rows and a cast: sets, light, cameras and the look come from the set and the style, so a whole
// video costs a few hundred tokens. Drawing: src/render/scene3d/ (engine) and src/render/presets/scene.ts (frame).

// ── Moves ───────────────────────────────────────────────────────────────────
export interface MoveSpec {
  /** Clip in the animation library. */
  clip: string;
  loop: boolean;
  /** Playback speed (1 = as made). */
  speed?: number;
  /** Seconds into the clip it starts at. */
  from?: number;
  /** Metres a second it carries someone forward (walk, run). */
  travel?: number;
  /** Made by turning arm bones over the clip (the library has no clip for it). */
  gesture?: 'wave' | 'point' | 'cheer' | 'handsup' | 'facepalm' | 'shrug' | 'look';
  /** How the AI reads it. */
  note: string;
}

const MOVES = {
  idle: { clip: 'Idle_Loop', loop: true, note: 'standing, breathing' },
  talk: { clip: 'Idle_Talking_Loop', loop: true, note: 'talking with the hands' },
  walk: { clip: 'Walk_Loop', loop: true, travel: 1.35, note: 'walks (crosses the place)' },
  stroll: { clip: 'Walk_Formal_Loop', loop: true, travel: 1.2, note: 'walks upright, formal' },
  run: { clip: 'Jog_Fwd_Loop', loop: true, travel: 3.2, note: 'runs' },
  sprint: { clip: 'Sprint_Loop', loop: true, travel: 5.5, note: 'sprints flat out' },
  sneak: { clip: 'Crouch_Fwd_Loop', loop: true, travel: 0.8, note: 'creeps forward crouched' },
  crouch: { clip: 'Crouch_Idle_Loop', loop: true, note: 'crouched, hiding' },
  sit: { clip: 'Sitting_Idle_Loop', loop: true, note: 'sitting (on a chair or bench)' },
  sittalk: { clip: 'Sitting_Talking_Loop', loop: true, note: 'sitting and talking' },
  phone: { clip: 'Idle_TalkingPhone_Loop', loop: true, note: 'on the phone' },
  arms: { clip: 'Idle_FoldArms_Loop', loop: true, note: 'arms folded' },
  no: { clip: 'Idle_No_Loop', loop: true, note: 'shakes the head, no' },
  yes: { clip: 'Yes', loop: true, note: 'nods, yes' },
  call: { clip: 'Idle_Rail_Call', loop: true, note: 'calls out to someone far off' },
  lean: { clip: 'Idle_Rail_Loop', loop: true, note: 'leans on a rail, looking out' },
  lantern: { clip: 'Idle_Lantern_Loop', loop: true, note: 'holds up a lantern' },
  torch: { clip: 'Idle_Torch_Loop', loop: true, note: 'holds up a torch' },
  carry: { clip: 'Walk_Carry_Loop', loop: true, travel: 1.1, note: 'walks carrying something heavy' },
  dance: { clip: 'Dance_Loop', loop: true, note: 'dances' },
  jump: { clip: 'Jump_Loop', loop: true, note: 'in the air, jumping' },
  fall: { clip: 'Death01', loop: false, note: 'collapses to the ground and stays down' },
  getup: { clip: 'LayToIdle', loop: false, note: 'gets up off the ground' },
  hit: { clip: 'Hit_Chest', loop: false, note: 'gets hit, staggers' },
  knocked: { clip: 'Hit_Knockback', loop: false, note: 'knocked back hard' },
  punch: { clip: 'Punch_Cross', loop: true, note: 'throws punches' },
  kneel: { clip: 'Fixing_Kneeling', loop: true, note: 'kneels, working at something on the ground' },
  pickup: { clip: 'PickUp_Table', loop: false, note: 'picks something up off a table' },
  press: { clip: 'Interact', loop: false, note: 'reaches out and presses or opens something' },
  open: { clip: 'Chest_Open', loop: false, note: 'opens a chest' },
  push: { clip: 'Push_Loop', loop: true, travel: 0.5, note: 'pushes something heavy' },
  throw: { clip: 'OverhandThrow', loop: false, note: 'throws something overhand' },
  eat: { clip: 'Consume', loop: true, note: 'eats or drinks' },
  plant: { clip: 'Farm_PlantSeed', loop: true, note: 'plants seeds' },
  water: { clip: 'Farm_Watering', loop: true, note: 'waters plants' },
  harvest: { clip: 'Farm_Harvest', loop: true, note: 'harvests crops' },
  chop: { clip: 'TreeChopping_Loop', loop: true, note: 'chops wood' },
  swim: { clip: 'Swim_Fwd_Loop', loop: true, travel: 0.9, note: 'swims' },
  drive: { clip: 'Driving_Loop', loop: true, note: 'sits at a wheel, driving' },
  roll: { clip: 'Roll', loop: false, note: 'dives into a roll' },
  slide: { clip: 'Slide_Loop', loop: true, travel: 3, note: 'slides along the ground' },
  climb: { clip: 'ClimbUp_1m_RM', loop: false, note: 'climbs up a ledge' },
  sword: { clip: 'Sword_Idle', loop: true, note: 'stands ready with a sword' },
  slash: { clip: 'Sword_Regular_Combo', loop: true, note: 'swings a sword' },
  block: { clip: 'Sword_Block', loop: true, note: 'blocks a blow' },
  shield: { clip: 'Idle_Shield_Loop', loop: true, note: 'braced behind a shield' },
  cast: { clip: 'Spell_Simple_Shoot', loop: true, note: 'casts a spell from the hands' },
  magic: { clip: 'Spell_Simple_Idle_Loop', loop: true, note: 'holds magic in the hands' },
  zombie: { clip: 'Zombie_Walk_Fwd_Loop', loop: true, travel: 0.6, note: 'shambles like a zombie' },
  undead: { clip: 'Zombie_Idle_Loop', loop: true, note: 'stands swaying like a zombie' },
  wave: { clip: 'Idle_Loop', loop: true, gesture: 'wave', note: 'waves' },
  point: { clip: 'Idle_Loop', loop: true, gesture: 'point', note: 'points ahead' },
  cheer: { clip: 'Idle_Loop', loop: true, gesture: 'cheer', note: 'both arms up, cheering' },
  scared: { clip: 'Crouch_Idle_Loop', loop: true, gesture: 'handsup', note: 'hands up, cowering' },
  facepalm: { clip: 'Idle_Loop', loop: true, gesture: 'facepalm', note: 'hand to the face' },
  shrug: { clip: 'Idle_Loop', loop: true, gesture: 'shrug', note: 'shrugs' },
  look: { clip: 'Idle_Loop', loop: true, gesture: 'look', note: 'looks around' },
} satisfies Record<string, MoveSpec>;
export type SceneMove = keyof typeof MOVES;
export const SCENE_MOVES: Record<SceneMove, MoveSpec> = MOVES;
export const SCENE_MOVE_NAMES = Object.keys(SCENE_MOVES) as SceneMove[];
export const isSceneMove = (v: string): v is SceneMove => v in SCENE_MOVES;
/** Words from the town's rows that mean one of these moves. */
const MOVE_ALIAS: Record<string, SceneMove> = { cower: 'scared', shock: 'scared', reach: 'press', peek: 'crouch', frozen: 'idle', ring: 'cheer', pull: 'push', sad: 'idle', angry: 'arms', think: 'arms', laugh: 'yes', sleep: 'fall', type: 'sit', read: 'idle', lookback: 'look' };
export const sceneMoveOf = (v: string): SceneMove | null => (isSceneMove(v) ? v : (MOVE_ALIAS[v] ?? null));

// ── Looks ───────────────────────────────────────────────────────────────────
export const SCENE_HAIR = ['none', 'buzzed', 'buzzedfemale', 'simpleparted', 'long', 'buns'] as const;
export const SCENE_OUTFITS = ['plain', 'peasant', 'ranger'] as const;
export const SCENE_SKINS = ['light', 'tan', 'brown', 'dark'] as const;

export interface PersonLook {
  body: 'm' | 'f';
  skin: string;
  hair: (typeof SCENE_HAIR)[number];
  hairColor: string;
  beard: boolean;
  outfit: (typeof SCENE_OUTFITS)[number];
  shirt: string;
  pants: string;
  shoes: string;
  sleeves: 'short' | 'long';
  /** 1 = an adult, 0.72 = a kid. */
  scale: number;
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const SHIRTS = ['#E5484D', '#3B82F6', '#22B8A6', '#F97316', '#7C5CFF', '#3FB950', '#F5C518', '#EC4899', '#64748B', '#B45309', '#0EA5E9', '#F1F5F9'];
const PANTS = ['#1F2937', '#111827', '#374151', '#3B4A6B', '#5B4636', '#2F3E46', '#4B5563'];
const HAIR_COLORS = ['#2B1B10', '#15121C', '#6B4423', '#C9A86A', '#8A8378', '#A0522D'];
const FEMALE = /^(mom|mum|mother|grandma|gran|nan|sister|sis|aunt|girl|woman|lady|queen|princess|wife|her|she|daughter|teacher_f|mrs|ms|miss)/;

/** A look made up from a name, so anyone the story names has a face and clothes that stay the same all video. */
export function autoLook(name: string, seed = ''): PersonLook {
  const h = hashStr(`${seed}|${name}`);
  const at = <T>(list: readonly T[], shift: number): T => list[(h >>> shift) % list.length];
  const body: 'm' | 'f' = FEMALE.test(name) ? 'f' : (h >>> 5) % 3 === 0 ? 'f' : 'm';
  const hair = body === 'f' ? at(['long', 'buns', 'long', 'buzzedfemale'] as const, 9) : at(['simpleparted', 'buzzed', 'simpleparted', 'none'] as const, 9);
  return {
    body,
    skin: at(SCENE_SKINS, 7),
    hair,
    hairColor: at(HAIR_COLORS, 20),
    beard: body === 'm' && (h >>> 13) % 4 === 0,
    outfit: 'plain',
    shirt: at(SHIRTS, 3),
    pants: at(PANTS, 11),
    shoes: '#E9E9EC',
    sleeves: (h >>> 17) % 3 === 0 ? 'long' : 'short',
    scale: /^(kid|boy|girl|son|daughter|child|baby)/.test(name) ? 0.72 : 1,
  };
}

const COLOR = /^#[0-9a-f]{6}$/i;

/** One cast look: "f; skin=tan; hair=long:#2B1B10; shirt=#E5484D; pants=#1F2937; outfit=peasant; beard; kid". */
export function personLook(raw: string, fallback: PersonLook): PersonLook {
  const l = { ...fallback };
  const parts = raw.split(/[;\n]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  // A body set here that is not the made-up one: hair and beard made up for that body, unless the look names them.
  const body = parts.find((p) => ['m', 'man', 'male', 'f', 'woman', 'female'].includes(p));
  if (body) {
    const b: 'm' | 'f' = body.startsWith('f') || body === 'woman' ? 'f' : 'm';
    if (b !== l.body) {
      const h = hashStr(`${l.hairColor}|${l.shirt}`);
      l.hair = b === 'f' ? (['long', 'buns', 'long'] as const)[h % 3] : (['simpleparted', 'buzzed', 'simpleparted'] as const)[h % 3];
      l.beard = false;
      l.body = b;
    }
  }
  for (const part of parts) {
    const [k, v = ''] = part.split('=').map((x) => x.trim());
    if (k === 'm' || k === 'man' || k === 'male') l.body = 'm';
    else if (k === 'f' || k === 'woman' || k === 'female') l.body = 'f';
    else if (k === 'kid') l.scale = 0.72;
    else if (k === 'tall') l.scale = 1.1;
    else if (k === 'beard') l.beard = l.body === 'm';
    else if (k === 'shaved' || k === 'nobeard') l.beard = false;
    else if (k === 'skin' && v) l.skin = (SCENE_SKINS as readonly string[]).includes(v) || COLOR.test(v) ? v : l.skin;
    else if (k === 'hair') {
      const [kind, color] = v.split(':');
      if ((SCENE_HAIR as readonly string[]).includes(kind)) l.hair = kind as PersonLook['hair'];
      else if (kind === 'short') l.hair = l.body === 'f' ? 'buzzedfemale' : 'simpleparted';
      else if (kind === 'bald') l.hair = 'none';
      if (color && COLOR.test(color)) l.hairColor = color;
    } else if (k === 'outfit' && (SCENE_OUTFITS as readonly string[]).includes(v)) l.outfit = v as PersonLook['outfit'];
    else if (k === 'shirt' && COLOR.test(v)) l.shirt = v;
    else if (k === 'pants' && COLOR.test(v)) l.pants = v;
    else if (k === 'shoes' && COLOR.test(v)) l.shoes = v;
    else if (k === 'sleeves' && (v === 'short' || v === 'long')) l.sleeves = v;
  }
  return l;
}

const RESERVED = ['crowd', 'all'];

/** The cast field: one "name | look" a line. Anyone not listed gets a made-up look from their name. */
export function sceneCast(rows: string[][], seed = ''): Map<string, PersonLook> {
  const out = new Map<string, PersonLook>();
  for (const r of rows) {
    const name = (r[0] ?? '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{0,23}$/.test(name) || RESERVED.includes(name)) continue;
    out.set(name, personLook(r.slice(1).join(';'), autoLook(name, seed)));
  }
  return out;
}

// ── A row's "who does what" ─────────────────────────────────────────────────
export const SCENE_TURNS = ['back', 'left', 'right', 'front'] as const;
export type SceneTurn = (typeof SCENE_TURNS)[number];

export interface SceneRole {
  name: string;
  move: SceneMove;
  turn: SceneTurn | '';
  /** Which mark of the set they stand on (a, b, c...), '' = the app places them. */
  mark: string;
}

export interface SceneWho {
  roles: SceneRole[];
  crowd: { move: SceneMove; turn: SceneTurn | '' } | null;
}

/** "me:walk:back, mom:talk@b, crowd:cheer": a name, then colons and a move or a turn, @mark to stand on a mark. */
export function sceneWho(raw: string): SceneWho {
  const out: SceneWho = { roles: [], crowd: null };
  for (const part of raw.split(/[,/]+/)) {
    let s = part.trim().toLowerCase();
    let mark = '';
    const at = /@([a-z0-9]+)\s*$/.exec(s);
    if (at) {
      mark = at[1];
      s = s.slice(0, at.index);
    }
    const toks = s.split(':').map((x) => x.trim()).filter(Boolean);
    const name = toks.shift();
    if (!name || !/^[a-z][a-z0-9_]{0,23}$/.test(name)) continue;
    const role: SceneRole = { name, move: 'idle', turn: '', mark };
    let moved = false;
    for (const t of toks) {
      const m = sceneMoveOf(t);
      if (m && !moved) {
        role.move = m;
        moved = true;
      } else if ((SCENE_TURNS as readonly string[]).includes(t)) role.turn = t as SceneTurn;
    }
    if (name === 'crowd') out.crowd = { move: role.move, turn: role.turn };
    else if (name !== 'all' && out.roles.length < 6 && !out.roles.some((r) => r.name === name)) out.roles.push(role);
  }
  return out;
}

// ── Sets, light, shots ──────────────────────────────────────────────────────
export const SCENE_SETS = ['village', 'forest', 'studio', 'void'] as const;
export type SceneSet = (typeof SCENE_SETS)[number];
export const SCENE_SET_NOTES: Record<SceneSet, string> = {
  village: 'a village square: timber-and-stone houses, a well, market stalls, a cart, lanterns, trees',
  forest: 'a forest clearing: tall trees, rocks, ferns, mushrooms, a fallen log, a path',
  studio: 'a clean photo studio: a seamless backdrop and soft light (products, explainers, a talk to camera)',
  void: 'an endless floor under the sky, nothing else (dreams, the afterlife, a mind)',
};
export const isSceneSet = (v: string): v is SceneSet => (SCENE_SETS as readonly string[]).includes(v);

export const SCENE_LIGHTS = ['day', 'dawn', 'sunset', 'night', 'overcast'] as const;
export type SceneLight = (typeof SCENE_LIGHTS)[number];
export const isSceneLight = (v: string): v is SceneLight => (SCENE_LIGHTS as readonly string[]).includes(v);

export const SCENE_SHOTS = ['wide', 'full', 'mid', 'close', 'low', 'high', 'over', 'orbit', 'follow'] as const;
export type SceneShot = (typeof SCENE_SHOTS)[number];

export const SCENE_GRADES = ['film', 'warm', 'cold', 'bleach', 'noir', 'clean'] as const;
export type SceneGrade = (typeof SCENE_GRADES)[number];

/** Flags only the scene preset reads. */
export const SCENE_FLAG = new RegExp(
  `^(?:set=(?:${SCENE_SETS.join('|')}|[a-z0-9_-]{1,40})|light=(?:${SCENE_LIGHTS.join('|')})|shot=(?:${SCENE_SHOTS.join('|')})|crowd=\\d{1,2}|grade=(?:${SCENE_GRADES.join('|')}|red|gray)|dof|nodof|still|push|roll|slowmo)$`,
);

export const SCENE_CAST_HELP =
  `One person a line: name | look. The name is what the rows call them (me, mom, mayor; lower case, one word). Look, ; between: m or f (body), kid, tall, skin=${SCENE_SKINS.join('|')} (or #hex), hair=${SCENE_HAIR.join('|')}:#hex (style and colour), beard, outfit=${SCENE_OUTFITS.join('|')} (plain = a t-shirt and trousers in shirt= and pants= colours, sleeves=long|short; peasant = village clothes; ranger = a hooded adventurer), shirt=#hex, pants=#hex, shoes=#hex. ` +
  'Anyone a row names who is not listed gets a made-up look that stays the same all video.';

export const SCENE_HELP =
  'One row is one spoken sentence and one shot: seconds | sentence | who does what | word | props | say | flags. With the voice on a row lasts as long as its sentence; seconds only time silent rows. ' +
  `who does what = the people in the shot, commas between them, the first is who the camera is on: "me:walk, mom:talk". After a name, colons and a move: ${SCENE_MOVE_NAMES.map((m) => `${m} (${SCENE_MOVES[m].note})`).join(', ')}; and a turn (back = back to the camera, left, right). @a, @b... stands them on one of the set's marks. crowd:cheer fills the place with townsfolk doing that move (how many: crowd=12). ` +
  'word = a big word over the picture ("DAY 3"), empty = none. props = what floats over heads or fills the screen, ; between: bubble=text (a speech bubble), think=text, over=text (a short label over a head), question, exclaim; a name and a colon first puts it over that person (mom:bubble=not yet); poster=, news=, note=, roadsign= cut to a full-screen close-up of that text. ' +
  `Flags: set=${SCENE_SETS.join('|')} or a set the user made in the Studio (it stays until the next set=): ${SCENE_SETS.map((s) => `${s} (${SCENE_SET_NOTES[s]})`).join('; ')}. ` +
  `light=${SCENE_LIGHTS.join('|')} (it stays until changed), shot=${SCENE_SHOTS.join('|')} (only when a row needs one; orbit = the camera circles them, follow = it tracks someone walking; empty = the app picks and never repeats a shot twice in a row), grade=red|gray (one row in red and black, or black and white), dof (blurred background) / nodof, still, push (moves in hard), roll, slowmo, pause=0.5, and the effects. `;

// ── Sets (the places a scene happens) ─────────────────────────────────────────
// Built-in sets live in src/render/scene3d/sets.ts; the user's own are saved in the hub's data (db.sceneSets).
export type Kit = 'village' | 'nature' | 'props';
export type V2 = [number, number];
export type V3 = [number, number, number];

export interface HouseItem {
  k: 'house';
  at: V2;
  /** Degrees about the vertical (0 = its front faces +z, the camera). */
  rot?: number;
  /** Size in metres along x and z: 4, 6 or 8 by 4 to 14 (even). */
  w: number;
  d: number;
  floors?: 1 | 2;
  wall?: 'plaster' | 'brick' | 'mixed';
  /** Shutters open beside each window. */
  shutters?: boolean;
  chimney?: boolean;
}
export interface PieceItem {
  k: 'piece';
  kit: Kit;
  piece: string;
  at: V3;
  rot?: number;
  scale?: number;
}
export interface ScatterItem {
  k: 'scatter';
  kit: Kit;
  pieces: string[];
  /** x0, z0, x1, z1 */
  area: [number, number, number, number];
  n: number;
  seed?: number;
  scale?: [number, number];
  /** Keep this round area clear (where the story happens): x, z, radius. */
  clear?: [number, number, number];
}
/** A model file of the user's own (.glb), placed by hand. */
export interface ModelItem {
  k: 'model';
  /** Its full path on this computer. */
  file: string;
  at: V3;
  rot?: number;
  scale?: number;
}
export type SetItem = HouseItem | PieceItem | ScatterItem | ModelItem;

export interface SetDef {
  id: string;
  name: string;
  light: SceneLight;
  /** A soft studio light instead of the sky. */
  studio?: boolean;
  /** The sky turned this many degrees (which way the sun comes from). */
  skyYaw?: number;
  /** surface: one of the shared kit's surfaces (src/render/kit/surfaces.ts: grass, sand, dirt, snow, cobble, ...);
   *  without one (and without a tile) the hub picks one from the colour. */
  ground: { tile?: { kit: Kit; piece: string; size: number }; color: string; size: number; surface?: string };
  /** Water (the shared kit's: sea, ocean, lake, river, pool, swamp) over an area x0, z0, x1, z1, at a height. */
  water?: { kind: string; area: [number, number, number, number]; y?: number };
  /** Swaying grass on a green ground: on unless false (studio and clean backdrops never have it). */
  grass?: boolean;
  /** A second ground patch (a plaza on the grass): x0, z0, x1, z1. */
  plaza?: { tile: { kit: Kit; piece: string; size: number }; area: [number, number, number, number] };
  items: SetItem[];
  /** Where people stand (x, z, degrees they face; 0 = towards the camera). a is the hero's. */
  marks: Record<string, [number, number, number]>;
  /** The middle of the action. */
  center: V2;
  /** How far a wide shot stands back. */
  wide: number;
  /** What people the story made up wear here (village clothes in the village). */
  outfit?: 'plain' | 'peasant' | 'ranger';
  /** A clean backdrop (studio): a curved wall behind the floor. */
  cyc?: string;
  /** Made by the user in Create > 3D sets (built-in sets have none). */
  own?: boolean;
  updatedAt?: string;
}


export const SCENE_KITS: readonly Kit[] = ['village', 'nature', 'props'];
export const OWN_SETS_MAX = 40;

const n = (v: unknown, lo: number, hi: number, d = 0): number => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
};
const nm = (v: unknown): string => String(v ?? '').replace(/[^A-Za-z0-9_.]/g, '').slice(0, 60);
const hex = (v: unknown, d: string): string => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : d);
const kitOf = (v: unknown): Kit => (SCENE_KITS.includes(v as Kit) ? (v as Kit) : 'props');
const v3of = (v: unknown): V3 => {
  const a = Array.isArray(v) ? v : [];
  return [n(a[0], -200, 200), n(a[1], -50, 100), n(a[2], -200, 200)];
};
const v2of = (v: unknown): V2 => {
  const a = Array.isArray(v) ? v : [];
  return [n(a[0], -200, 200), n(a[1], -200, 200)];
};

/** The id a set's name gives (lower case letters, numbers and dashes). */
export const setIdOf = (name: string): string =>
  String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** A set from anywhere (the Studio page, a file someone shared) made safe: numbers in range, names clean, at most
 *  400 things in it. Throws when it cannot be a set at all. */
export function cleanSetDef(raw: unknown): SetDef {
  const r = (raw ?? {}) as Record<string, unknown>;
  const name = String(r.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  if (name.length < 2) throw new Error('Give the set a name.');
  const id = setIdOf(String(r.id ?? '') || name);
  if (!id || (SCENE_SETS as readonly string[]).includes(id)) throw new Error(`"${id || name}" is the name of a built-in set. Give yours another name.`);
  const g = (r.ground ?? {}) as Record<string, unknown>;
  const tile = g.tile as Record<string, unknown> | undefined;
  const items: SetItem[] = [];
  for (const it of (Array.isArray(r.items) ? r.items : []).slice(0, 400) as Array<Record<string, unknown>>) {
    if (it.k === 'house') items.push({ k: 'house', at: v2of(it.at), rot: n(it.rot, -360, 360), w: n(it.w, 4, 8, 6), d: n(it.d, 4, 14, 6), floors: it.floors === 2 ? 2 : 1, wall: it.wall === 'brick' || it.wall === 'mixed' ? it.wall : 'plaster', shutters: !!it.shutters, chimney: !!it.chimney });
    else if (it.k === 'piece' && nm(it.piece)) items.push({ k: 'piece', kit: kitOf(it.kit), piece: nm(it.piece), at: v3of(it.at), rot: n(it.rot, -360, 360), scale: n(it.scale, 0.05, 20, 1) });
    else if (it.k === 'scatter' && Array.isArray(it.pieces)) {
      const pieces = (it.pieces as unknown[]).map(nm).filter(Boolean).slice(0, 20);
      const a = Array.isArray(it.area) ? (it.area as unknown[]) : [];
      const sc = Array.isArray(it.scale) ? (it.scale as unknown[]) : [];
      const cl = Array.isArray(it.clear) ? (it.clear as unknown[]) : null;
      if (pieces.length) items.push({ k: 'scatter', kit: kitOf(it.kit), pieces, area: [n(a[0], -200, 200, -10), n(a[1], -200, 200, -10), n(a[2], -200, 200, 10), n(a[3], -200, 200, 10)], n: n(it.n, 1, 300, 20), seed: n(it.seed, 0, 1e6), scale: [n(sc[0], 0.05, 10, 0.8), n(sc[1], 0.05, 10, 1.2)], ...(cl ? { clear: [n(cl[0], -200, 200), n(cl[1], -200, 200), n(cl[2], 0, 100)] as [number, number, number] } : {}) });
    } else if (it.k === 'model' && /\.glb$/i.test(String(it.file ?? ''))) items.push({ k: 'model', file: String(it.file).slice(0, 500), at: v3of(it.at), rot: n(it.rot, -360, 360), scale: n(it.scale, 0.01, 100, 1) });
  }
  const marks: Record<string, [number, number, number]> = {};
  const rm = (r.marks ?? {}) as Record<string, unknown>;
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const m = rm[k];
    if (Array.isArray(m)) marks[k] = [n(m[0], -200, 200), n(m[1], -200, 200), n(m[2], -360, 360)];
  }
  if (!marks.a) marks.a = [0, 0.5, 0];
  if (!marks.b) marks.b = [marks.a[0] + 1.5, marks.a[1] - 0.5, -30];
  if (!marks.c) marks.c = [marks.a[0] - 1.5, marks.a[1] - 0.5, 30];
  const light = String(r.light ?? '');
  const out = r.outfit;
  return {
    id,
    name,
    light: isSceneLight(light) ? light : 'day',
    ...(r.studio ? { studio: true } : {}),
    skyYaw: n(r.skyYaw, -360, 360),
    ground: { ...(tile && nm(tile.piece) ? { tile: { kit: kitOf(tile.kit), piece: nm(tile.piece), size: n(tile.size, 0.5, 20, 2) } } : {}), color: hex(g.color, '#6F8F4A'), size: n(g.size, 10, 600, 220) },
    items,
    marks,
    center: r.center ? v2of(r.center) : [marks.a[0], marks.a[1]],
    wide: n(r.wide, 4, 60, 14),
    ...(out === 'plain' || out === 'peasant' || out === 'ranger' ? { outfit: out } : {}),
    ...(r.cyc ? { cyc: hex(r.cyc, '#E4E0DA') } : {}),
    own: true,
  };
}
