// Made worlds (2026-12-11, the user: "crazy unique worlds and stories with twist is what we need"): a town story
// can build its own world instead of picking from the fixed places. The AI writes it in the reel's `world` field,
// one line each:
//
//   below: void                      what is under and around everything
//   tint: pink                       the colour of the sky
//   far: spires, city above          what is seen all around, far off
//   look: walls candy, rock #6B5B8A, grass #7FD1B9
//   w1 = the top of my spire: spire, houses 3, lights, swing
//   w2 = the crossing: bridge
//
// Each wN line is one place of that world (up to six), and rows go there with set=w1 ... set=w6. The app builds
// every place from the parts named (src/render/townMade.ts).

export const MADE_SLOTS = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6'] as const;
export type MadeSlot = (typeof MADE_SLOTS)[number];

/** What is under and around the whole world. */
export const MADE_BELOW = {
  void: 'an endless drop with a sea of clouds far below',
  open: 'open sky with clouds at every height',
  sea: 'an ocean to the horizon',
  lava: 'a glowing sea of lava far below, red haze',
  desert: 'sand dunes to the horizon',
  snow: 'snowfields to the horizon',
  lawn: 'green meadows to the horizon',
  space: 'black space full of stars (no air, no weather)',
  deep: 'the bottom of the sea: blue water, light from above, bubbles',
} as const;
export type MadeBelow = keyof typeof MADE_BELOW;

/** What the people stand on at a place. */
export const MADE_GROUNDS = {
  spire: 'the flat grassy top of a giant stone spire, the drop all round',
  island: 'a small floating island, roots and rocks hanging under it',
  bridge: 'a rope bridge in the middle of the air between two spires',
  ledge: 'a narrow ledge on the side of a sheer cliff, the drop in front',
  street: 'a city street between tall towers with lit windows',
  square: 'a cobbled town square',
  roof: 'the flat roof of a tower, other towers all round',
  raft: 'a wooden raft (with below: sea or lava it floats on it)',
  cloud: 'standing on a cloud',
  branch: 'a platform on the branch of a giant tree, a treehouse, the trunk behind',
  ship: 'the deck of a wooden sailing ship, rails, a mast and sails (with below: sea it sails, with open or void it flies)',
  pier: 'a long wooden pier out over the water, posts and ropes',
  ice: 'a flat white ice floe, cracks, the cold water around it',
  ruins: 'a cracked stone floor of an old temple, broken pillars and steps',
  beach: 'a sandy beach running down into the sea, foam at the edge (land after the sea: with below: sea)',
} as const;
export type MadeGround = keyof typeof MADE_GROUNDS;

/** What can be put at a place (a number = how many). */
export const MADE_DRESS = {
  houses: 'houses (up to 4)',
  towers: 'tall towers (up to 4)',
  huts: 'little wooden huts (up to 4)',
  stalls: 'market stalls with awnings (up to 4)',
  trees: 'trees (up to 6)',
  lights: 'strings of little lights (glow at night)',
  balloons: 'balloons tied everywhere',
  bell: 'a big bell on a frame',
  swing: 'a swing out over the edge',
  ladder: 'a rope ladder going up',
  zipline: 'a zip line coming down from far above',
  tightrope: 'a tightrope out to a far spire',
  lamps: 'street lamps',
  flags: 'bunting',
  fence: 'a wooden fence',
  crystals: 'big glowing crystals',
  statue: 'a stone statue of a person on a plinth (huge or giant: a colossus towering over everything)',
  well: 'a stone well with a little roof',
  windmill: 'a windmill with four sails',
  tent: 'a canvas tent',
  campfire: 'a campfire with logs (glows)',
  boat: 'a small wooden rowing boat',
  palms: 'palm trees',
  rafts: 'a family raft on the water: logs, a little hut and a lantern pole (rafts 6 far: a town of rafts around)',
  mushroom: 'a mushroom (big or giant: a mushroom bigger than a house)',
  rocks: 'a pile of boulders',
  pillar: 'a stone column',
  arch: 'a stone archway to walk through',
  lantern: 'a lantern on a post (glows)',
  signpost: 'a wooden signpost',
  flowers: 'a patch of flowers',
  fountain: 'a stone fountain with water',
  portal: 'a glowing ring standing on its edge, a door to somewhere else',
  stairs: 'stone steps floating up into the sky, nothing holding them',
  cage: 'an iron cage',
  barrels: 'wooden barrels',
  crates: 'wooden crates',
} as const;
export type MadeDress = keyof typeof MADE_DRESS;

/** What is seen far off, all round. */
export const MADE_FAR = {
  spires: 'more stone spires with houses on top',
  islands: 'more floating islands',
  'city above': 'a whole city hanging upside down from the top of the sky',
  'town below': 'a town far, far below',
  towers: 'a city skyline',
  trees: 'giant trees taller than towers',
  mountains: 'mountains',
  planets: 'huge planets and moons in the sky',
  moon: 'one enormous moon filling the sky, close enough to see its craters',
} as const;
export type MadeFar = keyof typeof MADE_FAR;

export const MADE_TINTS = ['blue', 'pink', 'gold', 'green', 'purple', 'red', 'grey'] as const;
export type MadeTint = (typeof MADE_TINTS)[number];
export const MADE_WALLS = ['pastel', 'warm', 'stone', 'white', 'dark', 'candy'] as const;
export type MadeWalls = (typeof MADE_WALLS)[number];

/** Where a part stands: a named spot, or x z from the people (x to the right, z towards the camera; the people stand at 0 0). */
export const MADE_SPOTS = {
  left: [-12, -4],
  right: [12, -4],
  behind: [0, -14],
  far: [0, -48],
  farleft: [-34, -42],
  farright: [34, -42],
  nearleft: [-7, 3],
  nearright: [7, 3],
} as const;
export const MADE_SIZES = { small: 0.6, big: 1.7, huge: 3.5, giant: 8 } as const;
export interface MadePart {
  kind: MadeDress;
  n: number;
  /** x z from the spot, or null for the app to find room. */
  at: [number, number] | null;
  color: string | null;
  size: number;
}
export interface MadePlace {
  slot: MadeSlot;
  name: string;
  ground: MadeGround;
  /** Parts with nothing but a count, placed by the app (the classic way). */
  dress: Partial<Record<MadeDress, number>>;
  /** Every part as written, in order. */
  parts: MadePart[];
}

/** Read one part: "kind [n] [left|right|behind|far|farleft|farright|nearleft|nearright | at x z] [#hex] [small|big|huge|giant]". */
export function parsePart(text: string): MadePart | string {
  const words = text.trim().toLowerCase().split(/\s+/);
  const kind = words.shift() ?? '';
  if (!Object.prototype.hasOwnProperty.call(MADE_DRESS, kind)) return `"${kind}" is not a part (${Object.keys(MADE_DRESS).join(', ')})`;
  const part: MadePart = { kind: kind as MadeDress, n: 1, at: null, color: null, size: 1 };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (/^\d{1,2}$/.test(w)) part.n = Math.max(1, Math.min(12, Number(w)));
    else if (Object.prototype.hasOwnProperty.call(MADE_SPOTS, w)) part.at = [...MADE_SPOTS[w as keyof typeof MADE_SPOTS]] as [number, number];
    else if (w === 'at' && /^-?\d+(\.\d+)?$/.test(words[i + 1] ?? '') && /^-?\d+(\.\d+)?$/.test(words[i + 2] ?? '')) {
      part.at = [Math.max(-150, Math.min(150, Number(words[i + 1]))), Math.max(-300, Math.min(20, Number(words[i + 2])))];
      i += 2;
    } else if (/^#[0-9a-f]{6}$/.test(w)) part.color = w;
    else if (Object.prototype.hasOwnProperty.call(MADE_SIZES, w)) part.size = MADE_SIZES[w as keyof typeof MADE_SIZES];
    else return `"${text.trim()}": "${w}" is not a count, a spot (${Object.keys(MADE_SPOTS).join(', ')}, at x z), a #hex colour or a size (${Object.keys(MADE_SIZES).join(', ')})`;
  }
  return part;
}
export interface MadeWorld {
  below: MadeBelow;
  tint: MadeTint;
  far: MadeFar[];
  walls: MadeWalls;
  rock: string;
  grass: string;
  places: Partial<Record<MadeSlot, MadePlace>>;
  /** The time it is set in ('' = none): its homes and things dress the places. */
  era: Era | '';
  /** Changes whenever anything that is drawn changes (the app keeps one build per key). */
  key: string;
  /** What could not be read, for the AI. */
  notes: string[];
}

const HEX = /^#[0-9a-f]{6}$/i;
const lower = (s: string): string => s.trim().toLowerCase();
const known = <T extends string>(list: readonly T[] | Record<T, unknown>, v: string): v is T => (Array.isArray(list) ? list.includes(v as T) : Object.prototype.hasOwnProperty.call(list, v));

/** Read a world field (null when there is none). */
export function parseWorld(text: unknown): MadeWorld | null {
  const src = String(text ?? '').trim();
  if (!src) return null;
  const w: MadeWorld = { below: 'void', tint: 'blue', far: [], walls: 'pastel', rock: '#8A8278', grass: '#6FA356', places: {}, era: '', key: '', notes: [] };
  // One line each; " / " between lines also works (the dealt seed shows a world that way).
  for (const raw of src.split(/\n|\s\/\s/)) {
    const line = raw.trim();
    if (!line) continue;
    const slot = /^(w[1-6])\s*(?:=\s*([^:]*))?:\s*(.*)$/i.exec(line);
    if (slot) {
      const id = slot[1].toLowerCase() as MadeSlot;
      const parts = slot[3].split(',').map(lower).filter(Boolean);
      const ground = parts.shift() ?? '';
      if (!known(MADE_GROUNDS, ground)) {
        w.notes.push(`${id}: "${ground}" is not a ground (${Object.keys(MADE_GROUNDS).join(', ')}).`);
        continue;
      }
      const dress: MadePlace['dress'] = {};
      const made: MadePart[] = [];
      for (const p of parts) {
        const part = parsePart(p);
        if (typeof part === 'string') {
          w.notes.push(`${id}: ${part}.`);
          continue;
        }
        made.push(part);
        if (!part.at && !part.color && part.size === 1) dress[part.kind] = Math.min(6, (dress[part.kind] ?? 0) + part.n);
      }
      w.places[id] = { slot: id, name: (slot[2] ?? '').trim() || ground, ground, dress, parts: made };
      continue;
    }
    const kv = /^([a-z]+)\s*:\s*(.*)$/i.exec(line);
    if (!kv) {
      w.notes.push(`"${line}" is not a world line.`);
      continue;
    }
    const [, key, value] = kv;
    const v = lower(value);
    switch (key.toLowerCase()) {
      case 'below':
        if (known(MADE_BELOW, v)) w.below = v;
        else w.notes.push(`below: "${v}" is not one of ${Object.keys(MADE_BELOW).join(', ')}.`);
        break;
      case 'tint':
        if (known(MADE_TINTS, v)) w.tint = v;
        else w.notes.push(`tint: "${v}" is not one of ${MADE_TINTS.join(', ')}.`);
        break;
      case 'far':
        for (const f of v.split(',').map(lower).filter(Boolean)) {
          if (known(MADE_FAR, f)) w.far.push(f);
          else w.notes.push(`far: "${f}" is not one of ${Object.keys(MADE_FAR).join(', ')}.`);
        }
        break;
      case 'look':
        for (const p of v.split(',').map(lower).filter(Boolean)) {
          const [what, val = ''] = p.split(/\s+/);
          if (what === 'walls' && known(MADE_WALLS, val)) w.walls = val;
          else if (what === 'rock' && HEX.test(val)) w.rock = val;
          else if (what === 'grass' && HEX.test(val)) w.grass = val;
          else w.notes.push(`look: "${p}" (walls ${MADE_WALLS.join('|')}, rock #hex, grass #hex).`);
        }
        break;
      case 'era':
        if (isEra(v.replace(/\s+/g, ''))) w.era = v.replace(/\s+/g, '') as Era;
        else w.notes.push(`era: "${v}" is not one of ${ERAS.join(', ')}.`);
        break;
      default:
        w.notes.push(`"${key}" is not a world line (below, tint, far, look, era, w1 ... w6).`);
    }
  }
  w.key = JSON.stringify([w.below, w.tint, w.far, w.walls, w.rock, w.grass, w.places, w.era]);
  return w;
}

export const MADE_HELP =
  `The world (only for a world of the story's own; leave empty to use the fixed places): one line each. ` +
  `below: ${Object.entries(MADE_BELOW).map(([k, v]) => `${k} (${v})`).join(', ')}. ` +
  `tint: the sky's colour, ${MADE_TINTS.join(' / ')}. ` +
  `far: what is seen far off, any of ${Object.entries(MADE_FAR).map(([k, v]) => `${k} (${v})`).join(', ')}. ` +
  `${ERA_HELP} ` +
  `look: walls ${MADE_WALLS.join('|')}, rock #hex, grass #hex (grass is the colour of whatever covers the ground: white for snow, sand yellow, purple moss). ` +
  `Then up to six places, "wN = its name: ground, parts": grounds ${Object.entries(MADE_GROUNDS).map(([k, v]) => `${k} (${v})`).join(', ')}; parts ${Object.entries(MADE_DRESS).map(([k, v]) => `${k} (${v})`).join(', ')}. ` +
  `Each part can say how many, where, what colour and how big, in any order: "statue giant far #E8D9A8", "trees 4 left big", "windmill farright huge", "house at -6 -20 #F2A7A0" (where: ${Object.keys(MADE_SPOTS).join(', ')}, or at x z from the people: x to the right, z negative is behind them; sizes ${Object.keys(MADE_SIZES).join(', ')}). Keep the space just in front of the people (z 0 to 6, x -5 to 5) clear. ` +
  `Rows go there with set=w1 ... set=w6 (the indoor rooms still work for scenes inside); preview_reel shows it. Example: "below: void / tint: gold / far: spires, city above / look: walls pastel / w1 = my spire: spire, houses 3, lights, swing / w2 = the crossing: bridge / w3 = under the ledge: ledge, ladder / w4 = the market spire: spire, stalls 3, balloons".`;

/** What is wrong with a story's world, for render_reel to refuse (and why). */
export function worldProblems(fields: Record<string, unknown>): string[] {
  const out: string[] = [];
  const used = new Set<string>();
  for (const row of String(fields.beats ?? '').split('\n')) {
    const m = /\bset=(w[1-6])\b/.exec(row.split('|').slice(2).join('|'));
    if (m) used.add(m[1]);
  }
  if (!used.size && !String(fields.world ?? '').trim()) return out;
  const w = parseWorld(fields.world);
  if (!w) {
    out.push(`Rows go to ${[...used].join(', ')} but the story has no world: write the world field (${MADE_SLOTS.join(', ')} are its places).`);
    return out;
  }
  for (const n of w.notes) out.push(`world: ${n}`);
  for (const s of used) if (!w.places[s as MadeSlot]) out.push(`Rows go to set=${s}, but the world has no ${s} line.`);
  return out;
}import { ERAS, ERA_HELP, isEra, type Era } from './eras';

