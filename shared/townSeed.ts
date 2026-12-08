// The story dealer of the town style. Left alone, a writer drifts to the same few stories (a monster, a wish, a rule
// about looking); so the hub deals every new story a starting point from several lists that turn at different
// speeds: what the rule is about, its shape, how it hits the narrator, the tone, what drives the middle, where it
// ends up, the creature, the place. Two stories in a row never share a part, the lists run through everything before
// anything comes back, and each install starts somewhere else in every list, so two users' towns do not tell the
// same stories either. The seed is a starting point, never a script: the AI writes the rule and the story itself.

import { TOWN_HOME_PLACES, type TownPlace } from './town';

/** What the rule is about: everyday things everybody can picture. */
export const SEED_SUBJECTS = [
  'shadows', 'names', 'doors', 'clocks', 'rain', 'shoes', 'mirrors', 'bread', 'bells', 'stairs', 'keys', 'birthdays', 'sleep', 'teeth', 'maps',
  'the colour blue', 'echoes', 'hats', 'the number seven', 'left hands', 'whispers', 'windows', 'the mail', 'lost things', 'lies', 'hiccups',
  'footprints', 'the moon', 'cats', 'how much you weigh', 'hair', 'coins', 'songs', 'chairs', 'the last house on the street', 'the school bus',
  'the lake', 'fog', 'kites', 'photographs', 'pockets', 'buttons', 'the bell tower', 'Tuesdays', 'the first snow', 'smells', 'dreams', 'questions',
  'promises', 'the word sorry', 'laughing', 'crying', 'handwriting', 'vegetables', 'the bridge', 'the well', 'scarecrows', 'the lost-and-found box',
  'how tall you are', 'goodbyes', 'streetlights',
] as const;

/** The shape of the rule. */
export const SEED_MOULDS = [
  'everybody has it or does it, except me',
  'every time you do it, something happens to your body or your things',
  'nobody is allowed to do it, and one person just did',
  'once a year, one of us has to do it',
  'you get exactly one in your whole life',
  'it picks someone, every day or every year',
  'it is how you pay for things here',
  'it is counted and read out in public',
  'everybody knows the exact day theirs arrives or runs out',
  'it only works, or only exists, for one hour a day',
  "you can lend, swap or take somebody else's",
  'nobody has ever done it, and the town is proud of that',
  'somebody has the job of looking after it, and nobody wants the job',
] as const;

/** How the rule hits the narrator differently from everyone else. */
export const SEED_ANGLES = [
  'it does not work on me',
  'I have far too much of it',
  'I am the only one who breaks it, and nothing happens to me',
  'my family is in charge of it',
  'we just moved here and nobody explained it',
  'this year it picked me',
  'I am the only one who likes it',
  'I found out who started it',
  'everybody blames me for the day it went wrong',
] as const;

export const SEED_TONES = [
  'deadpan funny',
  'warm and a little sad',
  'eerie, with a save in the last seconds',
  'a mystery solved at night',
  'absurd town-hall paperwork',
  'a tall tale that keeps getting bigger',
  'cozy spooky: the scary thing turns out ordinary',
] as const;

/** What drives the middle of the story. */
export const SEED_ENGINES = [
  'a countdown to a date',
  'the yearly festival or contest',
  'a night of watching to see who really does it',
  'a new family arrives and does it wrong',
  'one morning it stops working',
  'one mistake that spreads through the whole town',
  'a list, a ledger or a map somebody keeps hidden',
  'a trade that goes wrong',
  'a dare from another kid',
  'a town meeting and a vote',
  'a storm that puts everybody in one room',
] as const;

/** What makes the whole town keep the rule: the price of breaking it. */
export const SEED_ENFORCERS = [
  'something huge that only moves while nobody is doing it',
  'the ground: it gives way under whoever stops',
  'the dark: whatever is not doing it at sunset is gone by morning',
  'a count that has to come out right every single day',
  'a line that moves a little closer every night',
  'the cold: stop and you freeze where you stand',
  'the town itself: streets and doors turn against whoever breaks it',
  'everybody forgets you by sunset',
  'the sky: it comes down a little each time',
  'the weight: the town tips when too many do it on one side',
  'nothing at all, and nobody has ever dared to find that out',
] as const;

/** What the rule runs into: the day it cannot be kept the usual way. */
export const SEED_WALLS = [
  'a wall across the only road',
  'a river with no bridge',
  'a baby who is born unable to do it',
  'the one night everybody has to sleep at the same time',
  'a stranger who walks in and does not know',
  'the thing they all depend on breaks or runs out',
  'two rules that cannot both be kept',
  'the edge of the map: there is nowhere further to go',
  'somebody has to stay behind so the rest can go on',
] as const;

/** Where the story ends up. */
export const SEED_ENDINGS = [
  'one tired person has been keeping it going by hand',
  'it was protecting us from something, and it still is',
  'it was never a rule: a misunderstanding a hundred years old',
  'I take over the job',
  'my exception becomes the new rule',
  'it works backwards for me, and that turns out to be the point',
  'what it wanted was small and ordinary',
  'somebody we met early has been paying for it all along',
  'the town finds out and votes to keep it anyway',
  'the last line makes the first line mean the opposite',
] as const;

/** The Creature field and what it is like: every other story is a monster story, and the monster is dangerous for
 *  real, with a rule of its own that it never breaks (a creature never twice in a row). */
export const SEED_CREATURES = [
  'none',
  'giant: it takes one of us every year, by rules it has never once broken',
  'none',
  'pale: it keeps every promise to the letter, and that is the problem',
  'none',
  'shade: it only moves while nobody is looking at it',
  'none',
  'grin: it eats what is promised to it, down to the last crumb, and nothing else',
  'none',
  'giant: it is far too proud to ever lose, and everybody knows it',
  'none',
  'pale: it has to be invited in, and it is very good at getting invited',
  'none',
  'shade: it follows whoever is last',
  'none',
  'grin: it only takes whoever stops smiling back at it',
] as const;

/** Where a story is set when it leaves the town: a world of its own, the places that belong to it (most of it
 *  happens at the first one) and the words its first sentence opens with. */
export const SEED_WORLDS: ReadonlyArray<{ name: string; opens: string; places: readonly TownPlace[] }> = [
  { name: 'a village at the bottom of the sea', opens: 'In this town under the sea', places: ['seabed', 'shore'] },
  { name: 'the last town before the great wall', opens: 'In this town by the wall', places: ['wall', 'road', 'farm'] },
  { name: 'a small kingdom', opens: 'In this kingdom', places: ['castle', 'throne', 'cell', 'arena'] },
  { name: 'an island nobody leaves', opens: 'On this island', places: ['island', 'shore'] },
  { name: 'a mining town under the ground', opens: 'In this town under the ground', places: ['cave', 'basement', 'cell'] },
  { name: 'a town on a frozen lake', opens: 'In this town on the ice', places: ['ice', 'cliff'] },
  { name: 'a colony on the moon', opens: 'In this town on the moon', places: ['moon', 'office', 'hall'] },
  { name: 'a town in the desert', opens: 'In this desert town', places: ['desert', 'road', 'arena'] },
  { name: 'a farming village', opens: 'In this village', places: ['farm', 'road', 'graveyard', 'hall'] },
  { name: 'a town at the edge of a chasm', opens: 'In this town at the edge', places: ['cliff', 'cave', 'road'] },
  { name: 'a town built around its arena', opens: 'In this town', places: ['arena', 'hall', 'cell'] },
];

/** The town's own places a town story is dealt: the eleven it always had, and the ones a town has anyway. */
const SEED_TOWN_PLACES: readonly TownPlace[] = [...TOWN_HOME_PLACES, 'hall', 'graveyard', 'office', 'road', 'basement', 'farm'];

/** How the first sentence is built ("In this town" becomes the world's own opening when the story is set in one). */
export const SEED_OPENINGS = ['In this town, everybody ...', 'In this town, there is a ... that ...', 'In this town, nobody ...', 'In this town, you ...', 'In this town, we ...', 'In this town, the ... decides ...'] as const;

/** Which format to start from: mostly the default, sometimes the comedy loop, now and then the long one. */
export const SEED_FORMATS = ['town-story', 'town-loop', 'town-story', 'town-long', 'town-story', 'town-loop', 'town-story'] as const;

export interface TownSeed {
  n: number;
  subject: string;
  spare: string[];
  mould: string;
  angle: string;
  tone: string;
  engine: string;
  ending: string;
  enforcer: string;
  wall: string;
  creature: string;
  place: string;
  /** The world the story is set in ('' = the town itself) and the places that belong to it. */
  world: string;
  places: string[];
  opening: string;
  format: string;
}

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** The n-th value of a list for this install: a start and a step of its own, the step sharing no factor with the
 *  list's length, so the list runs through every value before one comes back and two deals in a row always differ. */
function turn<T>(list: readonly T[], n: number, salt: string, axis: string): T {
  const len = list.length;
  const h = hash(`${salt}|${axis}`);
  let step = 1 + ((h >>> 8) % (len - 1));
  while (gcd(step, len) !== 1) step = step === len - 1 ? 1 : step + 1;
  return list[(((h % len) + n * step) % len + len) % len];
}

/** The story seed for an install's n-th town story (salt = something only that install has, such as its handles). */
export function dealTownSeed(n: number, salt: string): TownSeed {
  const k = Math.max(0, Math.floor(n));
  const subject = turn(SEED_SUBJECTS, k, salt, 'subject');
  // Creatures: a story with one never follows another with one.
  const creature = SEED_CREATURES[((hash(`${salt}|creature`) % SEED_CREATURES.length) + k) % SEED_CREATURES.length];
  // Every other story leaves the town for a world of its own.
  const away = (hash(`${salt}|away`) + k) % 2 === 1;
  const world = away ? turn(SEED_WORLDS, k >> 1, salt, 'world') : null;
  const opening = turn(SEED_OPENINGS, k, salt, 'opening');
  return {
    n: k,
    subject,
    spare: [turn(SEED_SUBJECTS, k + 20, salt, 'subject'), turn(SEED_SUBJECTS, k + 40, salt, 'subject')].filter((s) => s !== subject),
    mould: turn(SEED_MOULDS, k, salt, 'mould'),
    angle: turn(SEED_ANGLES, k, salt, 'angle'),
    tone: turn(SEED_TONES, k, salt, 'tone'),
    engine: turn(SEED_ENGINES, k, salt, 'engine'),
    ending: turn(SEED_ENDINGS, k, salt, 'ending'),
    enforcer: turn(SEED_ENFORCERS, k, salt, 'enforcer'),
    wall: turn(SEED_WALLS, k, salt, 'wall'),
    creature,
    place: world ? world.places[0] : turn(SEED_TOWN_PLACES, k >> 1, salt, 'place'),
    world: world?.name ?? '',
    places: world ? [...world.places] : [],
    opening: world ? opening.replace('In this town', world.opens) : opening,
    format: creature === 'none' ? turn(SEED_FORMATS, k, salt, 'format') : 'town-long',
  };
}

/** The first sentence of a town reel's rows (its rule), for the list of stories already told. */
export function townRuleOf(beats: unknown): string {
  for (const line of String(beats ?? '').split('\n')) {
    const said = (line.split('|')[1] ?? '').replace(/\*/g, '').trim();
    if (said && said !== '-') return said;
  }
  return '';
}

/** The seed as the AI reads it, with the rules already told on this install. */
export function townSeedText(seed: TownSeed, told: string[]): string {
  const past = [...new Set(told.map((t) => t.trim()).filter(Boolean))].slice(0, 25);
  return [
    `STORY SEED no. ${seed.n + 1} for the next town story (the hub deals a new one after every town reel, so no two stories and no two users' towns are alike; a starting point, never a script):`,
    `the rule is about ${seed.subject}; its shape: ${seed.mould}; how it hits the narrator: ${seed.angle}; what makes them keep it: ${seed.enforcer}; what it runs into: ${seed.wall}; tone: ${seed.tone}; what drives the middle: ${seed.engine}; where it ends up: ${seed.ending};`,
    `creature: ${seed.creature === 'none' ? 'none (Creature field none: the town and its people carry this one)' : seed.creature}; ${seed.world ? `set in ${seed.world}, not in the usual town (its places: ${seed.places.join(', ')}; set= one of them from the first row, another place only when the story has to go there); most of it happens at ${seed.place}` : `most of it happens at ${seed.place}`}; first sentence built like "${seed.opening}"; start from format ${seed.format}.`,
    'Make it a predicament, not a quirk (the stories that travel are big and strange): the whole town lives under the rule at the same moment, and one wide shot of everybody doing the same odd thing tells it without a word; breaking it costs everything; then the rule runs into something that makes it impossible, and they get past that by using the rule, not by dropping it; a twist changes what the danger was; and the last rows are a conclusion, how the town lives now, never a cliffhanger.',
    'What the big ones share: somebody we met by name has already paid the price; the narrator is the last person who should manage it, and the town says goodbye to them; the thing that saves the day is planted early and kept hidden until it is used; and it closes some years later on ordinary life in the changed town, with a last line that turns the first one around.',
    seed.creature === 'none'
      ? ''
      : 'This one is a MONSTER story: the danger is real (it has taken people, one of them somebody we just met), the creature has rules it never breaks and one thing it is proud of, and the narrator beats it with its own rules or its pride, never by force, luck or a grown-up; say the rules out loud early (carved, posted or recited); glimpse the creature in two or three quick rows before the middle, each a small joke or a scare of its own, and describe it in full only when the narrator first stands in front of it (how tall, the arms, the eyes, the mouth); the whole town watches the showdown; it comes within a breath of going wrong before the hidden thing is used. A monster story may be up to half night; the showdown is at night or at sunset.',
    `How to use it: write five different one-sentence rules from this seed first, and keep the strangest one that a seven-year-old could still draw. Keep the subject and where it ends up; any other part may change when the story gets better for it${seed.spare.length ? ` (if ${seed.subject} really cannot carry a story, take ${seed.spare.join(' or ')})` : ''}. An idea from the user always wins: the seed then only fills what they left open.`,
    'Keep it simple enough to retell: one rule, said in the first sentence; if there is a creature, at most three rules of its own, and the ending uses one of them; no second system on top (no forms, no extra counts, no special power the first twenty seconds did not show). A ten-year-old who watched once should be able to tell it to a friend in three sentences. If your story needs a paragraph to explain why the ending works, pick a plainer rule.',
    'Before rendering, all five must hold: the rule fits one sentence and can be seen on screen; at least three moments could only happen in a town with THIS rule (not in any other story); something from the first 20 seconds comes back in the last line; the ending changes what the first line meant; and it is strange in a way that makes sense one second later, never random.',
    past.length ? `Already told here, so none of these rules, twists or last lines again: ${past.map((t) => `"${t}"`).join(' ')}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
