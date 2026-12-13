// The story dealer of the town style. Left alone, a writer drifts to the same story every time (2026-12-11: 29 of our
// reels opened "My name is X. I'm eleven.", 11 counted "Idea one, idea two", 20 closed on "That was six years ago", the
// same Mr. Pell and Nana kept coming back, and the rules were cozy customs with nothing at stake). Five channels with
// 2-35M views a Short (docs/research/in-this-town-2026-12-11-channels.md) all tell one shape instead: a rule with real
// stakes, the narrator as the one it fails, someone close caught up in it, a secret, a choice that costs, and a
// kicker that calls back. So the hub deals every new story a starting point from lists that turn at different
// speeds; two stories in a row never share a part, the lists run through everything before anything comes back, and
// each install starts somewhere else in every list. The seed is a starting point, never a script.

import type { TownPlace } from './town';
import type { StoryReview } from './types';
import { parseWorld, worldProblems } from './townWorld';

export type { StoryReview };

/** What the rule is about: a premise with stakes (what you get, what it costs), never a quaint custom. */
export const SEED_SUBJECTS = [
  'a power everybody gets on one birthday', 'a rank from F to S that a machine gives every kid', 'a number over every head', 'an animal partner that hatches for you',
  'a creature every kid has to face to grow up', 'pain or sickness that can move from one person to another', 'past lives', 'luck you can see and spend',
  'memories that can be taken', 'one wish each, for life', 'feelings that show on your skin', 'swapping lives for a day',
  'gravity that changes with how you feel', 'a timer every person carries', 'a job the town machine picks for you', 'the one person you are matched with',
  'pets that come back as ghosts', 'a reflection that does things on its own', 'strings that move everybody', 'air that has to be bought',
  'sunlight rationed by the hour', 'two sides that have hated each other for 300 years', 'words: everybody gets a few a day', 'time used as money',
  'a crown that picks the next ruler', 'shadows that do what you really want', 'how tall you are decides your rank', 'a voice that everybody has to obey',
  'dreams that come true by morning', 'a school that sorts kids by one test', 'heroes pulled into another world with gifts', 'weather that follows one person',
  'a second life you can give away', 'lies that show on your face', 'getting older only when you are sad', 'one free pick of anything, once',
  'debts that pass to your kids', 'a gift from the sky on your tenth birthday', 'a tournament that decides everything', 'a tower: your floor is your rank',
  'scars that glow when someone is lying', 'friends assigned by the town', 'how smart you are, shown in public', 'strength measured every morning',
  'fame you can see over people', 'a door that opens once a year', 'a sea that leaves for one day', 'your fear made real for one night',
] as const;

/** The shape of the rule. */
export const SEED_MOULDS = [
  'everybody gets one at the same age, and mine is the worst one anybody has ever seen',
  'everybody can see it over your head, and mine is stuck at zero',
  'it is ranked from F to S, and everybody hears theirs in public',
  'it can pass from one person to another, and somebody is taking it',
  'two sides that never mix, and I end up between them',
  'it happens once in a hundred years, and it is this year',
  'everybody has exactly one, and losing it is the end of you',
  'it picks one of us every year, and nobody says what happens to them',
  'it decides who you end up with',
  'it decides your job, your house and your friends',
  'the stronger yours is, the more it costs somebody else',
  'it is a gift, and it skipped me',
] as const;

/** How the rule fails the narrator. */
export const SEED_ANGLES = [
  'I got the most useless one, and everybody laughed',
  'mine is zero, and everybody treats me like nothing',
  'I am the only one who never got one',
  'I got the rarest one, and it looks like the weakest',
  'it does not work on me, and nobody can find out',
  'I just found out mine was taken from me as a baby',
  'mine is the highest anybody has ever had, and it is a curse',
  'my best friend got the one I wanted',
  'I am the one person it cannot read',
] as const;

/** Who close to the narrator is caught up in it. */
export const SEED_CLOSE = [
  'my dad', 'my best friend', 'my older brother', 'the girl I like', 'my mom', 'my little sister', 'my grandpa', 'my rival at school', 'my twin', 'the boy I like', 'my pet', 'my teacher',
] as const;

/** What comes out about two thirds of the way in. */
export const SEED_SECRETS = [
  'the person in charge has been stealing it from everybody',
  'the person closest to me has been using me for it all along',
  'the weakest one is the only thing that can stop what is coming',
  'the ranking is rigged by the people at the top',
  'the thing everybody fears is only protecting something',
  'the rule was made up to hide what happened a long time ago',
  'somebody has been quietly paying the price for the whole town',
  'the one everybody laughs at already saved them once, and nobody knew',
] as const;

/** The choice that costs the narrator something. */
export const SEED_CHOICES = [
  'the prize I always wanted, or the one I care about',
  'save myself, or save the person who hurt me',
  'tell the truth and lose everything, or keep quiet',
  'win in front of everybody, or let my friend win',
  'give it back, or keep it and become what I hated',
  'stay where it is safe, or go after them',
] as const;

/** How it ends. */
export const SEED_ENDINGS = [
  'the rule turns back on the one who abused it',
  'my useless gift turns out to be the only one that works',
  'I give up the prize and get something better',
  'the person who hurt me pays the exact price they set',
  'the whole town changes the rule because of what I did',
  'everybody copies me now',
  'the thing everybody feared ends up protecting us',
  'a sad win: we get what we wanted, and someone is gone',
  'the last line turns the first one around',
  'a funny kicker: the small habit from the start has not changed one bit',
] as const;

/** The tone, as the five channels split it (heroic and warm comes up most). */
export const SEED_TONES = [
  'heroic and warm: the underdog wins big, in front of everybody',
  'dark: a twist about someone close, a cold last line',
  'heroic and warm: the underdog wins big, in front of everybody',
  'bittersweet: a win that costs something real',
  'dumb comedy: everybody in town is an idiot, told completely straight',
  'epic: a chase, a hidden place, a fight, a huge reveal',
  'funny romance: the crush, a rival, an embarrassing win',
] as const;

/** The Creature field (a creature in about one story in four), with the one thing it never breaks. */
export const SEED_CREATURES = [
  'none',
  'giant: it takes one of us every year, by rules it has never once broken',
  'none',
  'none',
  'pale: it keeps every promise to the letter, and that is the problem',
  'none',
  'none',
  'shade: it only moves while nobody is looking at it',
  'none',
  'none',
  'grin: it eats what is promised to it, and nothing else',
  'none',
] as const;

/** Where a story is set, the words its first sentence opens with and the places that belong to it (a story uses
 *  three to six of them, a scene in each). */
export const SEED_WORLDS: ReadonlyArray<{ name: string; opens: string; places: readonly TownPlace[] }> = [
  { name: 'our world: a town with a school', opens: 'In this world', places: ['school', 'classroom', 'home', 'kitchen', 'bedroom', 'street', 'park', 'square', 'hall'] },
  { name: 'a small kingdom', opens: 'In this kingdom', places: ['castle', 'throne', 'arena', 'farm', 'woods', 'cell', 'cave', 'road'] },
  { name: 'a town', opens: 'In this town', places: ['street', 'home', 'kitchen', 'school', 'shops', 'square', 'office', 'basement', 'hill'] },
  { name: 'a school', opens: 'In this school', places: ['school', 'classroom', 'hall', 'park', 'home', 'bedroom', 'office', 'street'] },
  { name: 'a town by the sea', opens: 'In this world', places: ['shore', 'island', 'seabed', 'street', 'home', 'cliff', 'square'] },
  { name: 'a city', opens: 'In this city', places: ['street', 'shops', 'square', 'office', 'home', 'bedroom', 'basement', 'road', 'cell'] },
  { name: 'a world of wild lands', opens: 'In this world', places: ['farm', 'woods', 'cave', 'cliff', 'desert', 'ice', 'road', 'home'] },
  { name: 'a colony on the moon', opens: 'On this moon', places: ['moon', 'office', 'hall', 'basement', 'cell', 'cave'] },
  { name: 'a town under the sea', opens: 'In this town under the sea', places: ['seabed', 'shore', 'home', 'kitchen', 'cave', 'hall'] },
  { name: 'a town built around its arena', opens: 'In this town', places: ['arena', 'square', 'street', 'home', 'cell', 'hall', 'school'] },
];

/** The world each story is built on (2026-12-11, the user: "crazy unique worlds and stories with twist is what we
 *  need"): a world nobody has seen, a rule that comes from how that world works, and a twist that changes what the
 *  world IS (not only who the villain is). Each comes with the world field that builds it (shared/townWorld.ts) or
 *  the fixed places that show it. */
export interface TownPremise {
  name: string;
  /** How the world works and the rule people live by in it. */
  world: string;
  /** What the world really is, found out about two thirds in. */
  twist: string;
  opens: string;
  /** The world field (made places w1 ... w6), or '' when the fixed places below show it. */
  build: string;
  places: readonly TownPlace[];
}
export const SEED_PREMISES: readonly TownPremise[] = [
  {
    name: 'the spire town',
    world: 'everybody lives on top of giant stone spires above an endless drop; houses are joined by rope bridges, kids cross by tightrope, and on your twelfth birthday you cross to your own spire alone, with the whole town watching',
    twist: 'the spires are not rock: they are the fingers of something enormous asleep under the clouds, and they have been closing, a little, every year',
    opens: 'In this world',
    build: 'below: void\ntint: gold\nfar: spires\nlook: walls pastel\nw1 = my spire: spire, houses 3, lights, swing\nw2 = the crossing: bridge\nw3 = the ledge: ledge, ladder\nw4 = the market spire: spire, stalls 3, flags\nw5 = the bell spire: spire, bell, huts 2, tightrope',
    places: ['w1', 'w2', 'w4', 'w3', 'w5', 'home', 'kitchen'],
  },
  {
    name: 'the balloon town',
    world: 'everybody is born holding a balloon; one day, with no warning, yours fills up and carries you into the sky, and nobody ever comes back down, so the town holds a funeral every time',
    twist: 'there is a whole city at the top of the sky, upside down, where everybody who floated away is living, happy, waving down; the funerals were the town\'s mistake (or its lie)',
    opens: 'In this town',
    build: '',
    places: ['balloons', 'home', 'kitchen', 'street', 'square', 'sky', 'upside'],
  },
  {
    name: 'the drifting islands',
    world: 'everybody lives on small islands floating in an endless sky; once a year two of them drift close enough to jump across, and you get one jump in your life to pick where you live',
    twist: 'the islands are not drifting: they are the backs of sleeping sky-whales, and the one nobody lives on is awake',
    opens: 'In this world',
    build: 'below: open\ntint: blue\nfar: islands\nlook: walls warm, grass #7DBF5A\nw1 = our island: island, houses 3, trees 2, fence\nw2 = the jumping edge: island, flags, balloons\nw3 = the far island: island, huts 2, crystals\nw4 = under the island: ledge, ladder',
    places: ['w1', 'w2', 'home', 'w3', 'w4', 'kitchen'],
  },
  {
    name: 'the lava city',
    world: 'the ground is lava, so the whole city lives on rooftops; you are born on your family\'s roof and the richer you are, the higher it is, and nobody has ever touched the ground',
    twist: 'the lava cooled a hundred years ago; the people on the highest roofs keep the glow going with lamps so nobody climbs down and finds the ground is fine, and theirs',
    opens: 'In this city',
    build: 'below: lava\ntint: red\nfar: towers\nlook: walls stone\nw1 = our roof: roof, huts 2, lights\nw2 = the high roofs: roof, towers 2, lamps, flags\nw3 = the crossing: bridge\nw4 = the ground: street, lamps',
    places: ['w1', 'home', 'w3', 'w2', 'kitchen', 'w4'],
  },
  {
    name: 'the raft town',
    world: 'the whole world is ocean and the town is a hundred rafts tied together; cutting your family\'s rope is the worst crime there is, because a raft that drifts away is never found',
    twist: 'the sea is draining, a little every night, and on the sea floor there is a whole town, the one everybody\'s grandparents rowed away from',
    opens: 'In this world',
    build: 'below: sea\ntint: blue\nlook: walls warm\nw1 = our raft: raft, lights\nw2 = the market raft: raft, stalls 2, flags\nw3 = the sea floor: square, houses 4, lamps\nw4 = the far raft: raft, lamps',
    places: ['w1', 'w2', 'home', 'w4', 'w3', 'kitchen'],
  },
  {
    name: 'the great tree',
    world: 'everybody lives on the branches of one tree so tall nobody has seen the bottom or the top; your family\'s branch is your rank, and if your branch breaks, you live with the falling',
    twist: 'the tree is upside down: what everybody calls the top is its roots, and the light above is a whole other world\'s ground',
    opens: 'In this world',
    build: 'below: void\ntint: green\nfar: trees\nlook: walls warm, grass #4E9A4A\nw1 = our branch: branch, huts 2, lights\nw2 = the high branch: branch, houses 2, flags, balloons\nw3 = the rope down: ledge, ladder\nw4 = the crossing: bridge',
    places: ['w1', 'home', 'w2', 'w4', 'w3', 'kitchen'],
  },
  {
    name: 'the cloud farm',
    world: 'the town lives on clouds and farms rain; every family has a cloud, and when a cloud is used up the family has to find a new one or fall',
    twist: 'the town below the clouds is not a myth: everything we pour out lands on them, and they have been building a ladder up for 200 years',
    opens: 'In this world',
    build: 'below: open\ntint: pink\nfar: islands, town below\nlook: walls white\nw1 = our cloud: cloud, houses 2, fence\nw2 = the rain fields: cloud, huts 2, flags\nw3 = the market cloud: cloud, stalls 3, balloons\nw4 = the ladder: ledge, ladder',
    places: ['w1', 'home', 'w2', 'w3', 'w4', 'kitchen'],
  },
  {
    name: 'the endless bridge',
    world: 'the whole world is one rope bridge with no end in sight; every family lives in a hut on the planks and walks forward one hut a year, and nobody has ever seen either end',
    twist: 'the bridge is a circle: the hut at the very front is the one my family started in, and the bones on it are my great-great-grandma\'s',
    opens: 'In this world',
    build: 'below: void\ntint: purple\nfar: spires, mountains\nlook: walls dark\nw1 = our stretch: bridge\nw2 = the rest spire: spire, huts 3, lights\nw3 = the front: bridge\nw4 = the old spire: spire, huts 1, crystals',
    places: ['w1', 'home', 'w2', 'w3', 'w4'],
  },
  {
    name: 'the moon town',
    world: 'a small town on a tiny moon with no air outside the dome; every kid gets one walk outside when they turn twelve, and the planet above watches the whole town all the time',
    twist: 'the planet is not watching: the town is a zoo, and the people up there pay to see us',
    opens: 'On this moon',
    build: 'below: space\nfar: planets\nlook: walls white, grass #B9B4AA\nw1 = the square: square, houses 3, lamps\nw2 = the far crater: square, crystals\nw3 = the dome roof: roof, lights',
    places: ['w1', 'home', 'moon', 'w2', 'w3', 'office'],
  },
  {
    name: 'the deep town',
    world: 'the town is at the bottom of the sea, and the one law is that nobody looks up; kids are told the light above is fire',
    twist: 'the light is the sky, and the shadows that pass over every night are boats: people up there have been fishing us out, one at a time, for years',
    opens: 'In this town under the sea',
    build: 'below: deep\nlook: walls candy, grass #CDB98A\nw1 = the square: square, houses 3, lamps, crystals\nw2 = the kelp edge: square, huts 2, trees 3\nw3 = the drop-off: ledge, ladder',
    places: ['w1', 'seabed', 'home', 'w2', 'w3', 'kitchen'],
  },
  {
    name: 'the wall town',
    world: 'everybody lives on ledges up the face of an endless cliff; climbing is forbidden, and the higher your ledge, the more you matter',
    twist: 'the top of the cliff is the rim of a giant bowl, and we are not living on the wall of a mountain; we are inside a pot',
    opens: 'In this world',
    build: 'below: void\ntint: grey\nfar: mountains\nlook: walls stone\nw1 = our ledge: ledge, huts 1, lights\nw2 = the high ledge: ledge, houses 1, flags\nw3 = the climb: ledge, ladder\nw4 = the top: square, fence',
    places: ['w1', 'home', 'w2', 'w3', 'w4'],
  },
  {
    name: 'the twin town',
    world: 'over every town hangs its twin, upside down, with a copy of everybody in it; on your thirteenth birthday you and your twin trade places for good',
    twist: 'nobody ever traded: the ones who went up were kept, and the "twins" who came down are not copies',
    opens: 'In this town',
    build: 'below: lawn\ntint: blue\nfar: city above\nlook: walls pastel\nw1 = the square: square, houses 4, lamps, flags\nw2 = the street: street\nw3 = the trading roof: roof, balloons, lights',
    places: ['w1', 'home', 'w2', 'kitchen', 'w3', 'upside'],
  },
];

export interface TownSeed {
  n: number;
  subject: string;
  spare: string[];
  mould: string;
  angle: string;
  close: string;
  secret: string;
  choice: string;
  ending: string;
  tone: string;
  creature: string;
  world: string;
  places: string[];
  opening: string;
  format: string;
  premise: TownPremise;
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
  const creature = SEED_CREATURES[((hash(`${salt}|creature`) % SEED_CREATURES.length) + k) % SEED_CREATURES.length];
  const premise = turn(SEED_PREMISES, k, salt, 'premise');
  const tone = turn(SEED_TONES, k, salt, 'tone');
  return {
    n: k,
    subject,
    spare: [turn(SEED_SUBJECTS, k + 20, salt, 'subject'), turn(SEED_SUBJECTS, k + 33, salt, 'subject')].filter((s) => s !== subject),
    mould: turn(SEED_MOULDS, k, salt, 'mould'),
    angle: turn(SEED_ANGLES, k, salt, 'angle'),
    close: turn(SEED_CLOSE, k, salt, 'close'),
    secret: turn(SEED_SECRETS, k, salt, 'secret'),
    choice: turn(SEED_CHOICES, k, salt, 'choice'),
    ending: turn(SEED_ENDINGS, k, salt, 'ending'),
    tone,
    creature,
    world: premise.name,
    places: [...premise.places],
    opening: premise.opens,
    premise,
    format: creature !== 'none' ? 'town-long' : tone.startsWith('dumb comedy') || tone.startsWith('funny romance') ? 'town-loop' : 'town-story',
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

/** What the five channels' scripts measured (2026-12-11), for the rules and the checks. */
// Our narrator (Adam pitched up, the pauses cut) reads 4.4 words a second, the same as theirs (measured on a
// 660-word story: 150 s), so 600-750 words is 2.3-2.8 minutes and 780 is about the most under three.
export const TOWN_WORDS = { min: 450, target: '600-750', max: 780 };
/** Any other voice (no ElevenLabs, or a voice without the rise) reads about 3.3 words a second, not 4.4: the same
 *  story would run past three minutes and stop being a Short (release audit). */
export const TOWN_WORDS_SLOW = { min: 330, target: '400-480', max: 520 };
/** The reel is read by the sped-up narrator (voice_rise 4+ or voice_speed 1.3+). */
export const townFastVoice = (f: Record<string, unknown>): boolean => Number(f.voice_rise ?? 0) >= 4 || Number(f.voice_speed ?? 0) >= 1.3;
export const TOWN_PLACES_MIN = 3;
/** More places than this and a story is hard to follow. */
export const TOWN_PLACES_MAX = 7;
/** A place held for fewer rows than this is a hop, not a scene; a story may hop this many times (a memory, a face back home). */
export const TOWN_SCENE_MIN = 3;
export const TOWN_HOPS_MAX = 5;
/** The most rows in a row at one place before the story has to move (theirs change place every few sentences). */
export const TOWN_SAME_PLACE_MAX = 22;

/** The seed as the AI reads it, with the rules already told on this install. */
export function townSeedText(seed: TownSeed, told: string[]): string {
  const past = [...new Set(told.map((t) => t.trim()).filter(Boolean))].slice(0, 25);
  return [
    `STORY SEED no. ${seed.n + 1} for the next town story (the hub deals a new one after every town reel, so no two stories and no two users' towns are alike; a starting point, never a script).`,
    `THE WORLD comes first (the user, 2026-12-11: "crazy unique worlds and stories with twist is what we need"; our stories were mid because the worlds were ordinary towns): ${seed.premise.name}: ${seed.premise.world}. THE TWIST, about two thirds in, changes what the world IS: ${seed.premise.twist}. Keep the world and the twist; plant two or three small clues to the twist in the first half that only make sense after it (a sound, a shape, a thing nobody explains).`,
    seed.premise.build
      ? `Its world, ready to paste into the reel's world field (change names, parts, the tint or add places as the story needs; rows go there with set=w1 ... set=w6): ${seed.premise.build.split('\n').join(' / ')}. Show the world big: the first row in a place of its own gets the wide aerial shot by itself, and a row with shot=aerial pulls out again at the twist.`
      : 'Its places are built in already (set= on the row): show the world big, and put a shot=aerial row at the twist.',
    `The rest of the seed: its shape: ${seed.mould}; the narrator: ${seed.angle}; caught up in it: ${seed.close}; the choice: ${seed.choice}; how it ends: ${seed.ending}; tone: ${seed.tone}; creature: ${seed.creature === 'none' ? 'none (Creature field none: people carry this one)' : seed.creature}; first sentence opens "${seed.opening}, ..."; places (pick three to six and stay a while in each: a scene is five rows or more; set= on the row where the story goes there): ${seed.places.join(', ')}; start from format ${seed.format}.`,
    `THE SHAPE the big channels share (measured on 40 Shorts with 1-35M views each; every part is required): (1) row 1 is the rule with real stakes: what everybody gets or must do, and what it costs. (2) Row 2 or 3 starts "You see," and two or three quick, concrete, funny pictures of people living with it follow, the last one absurd ("owl kids do their homework at 3 a.m."). (3) By about 20 seconds: the narrator, and how the rule fails them (the worst one, zero, none). A name only when somebody says it; never a "My name is X. I am N." line. (4) ${seed.close} is caught up in it from early on. (5) Escalation in three set pieces, each a scene of its own (five rows or more in one place) that uses the world (a crossing, a fall, a chase over the edge, a climb, a hidden place): the world is the action, not a backdrop. EASY TO FOLLOW: one want the whole way through (what the narrator is after, said by row 12), few places, and before every move one row says where they go and why ("We ran for the hill."); never cut away and back for a single line unless it is a memory. (6) The twist comes out about two thirds in, and it is shown, not told: the narrator goes there and sees it. (7) The choice, and it costs the narrator what they wanted most. (8) The rule, or the narrator's weakness, decides the ending; whoever abused the rule gets it back. (9) The last line is a one-line kicker that calls back to a small detail from the first 30 seconds (a habit, an object, a joke). No lesson, no "years later" epilogue unless it is the kicker itself.`,
    `Length: ${TOWN_WORDS.target} words, 80-100 rows, 2.3-2.8 minutes (a town-loop comedy may be ${TOWN_WORDS.min}-650 words). Write tight: 5-10 words a sentence, a verb that moves in most of them, one fact a sentence, numbers and names of things instead of adjectives. People talk: about one row in six is a quoted line ("Hand over the monster!", "Oh, come on!"), and a sound word now and then ("Clang!", "Click."). Never filler, never three rows of failed ideas, never "just in case".`,
    seed.creature === 'none'
      ? ''
      : 'This one has a CREATURE: the danger is real (it has taken people), it has a rule it never breaks and one thing it is proud of, and the narrator beats it with its own rule or its pride, never by force, luck or a grown-up. Glimpse it in two or three quick rows before the middle; describe it in full only when the narrator first stands in front of it. The showdown is at night or at sunset, with people watching.',
    `How to use it: write five different first sentences from this world first, and keep the one a ten-year-old would retell. Keep the world and the twist; any other part may change when the story gets better for it. An idea from the user always wins: the seed then only fills what they left open.`,
    'Before rendering, all of these must hold: the rule fits one sentence and can be seen on screen; at least three moments could only happen under THIS rule; somebody close to the narrator matters to the ending; something from the first 30 seconds comes back in the last line; the side characters have new names (never one from an earlier story). render_reel checks the words, the places and the stock lines and refuses a story that breaks them.',
    "Then the writers' room: review_story with the reel id gives the story to a fresh reader (a helper agent if you can start one) who scores it against the big channels and lists fixes; rewrite until it passes (at most three rounds). render_reel waits for it.",
    past.length ? `Already told here, so none of these rules, twists or last lines again: ${past.map((t) => `"${t}"`).join(' ')}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

// ── The check before a town reel renders ─────────────────────────────────────
/** Roles that may come back in every story (they are jobs and family, not characters). */
const COMMON_ROLES = new Set([
  'me', 'it', 'crowd', 'all', 'mom', 'dad', 'mum', 'grandpa', 'grandma', 'brother', 'sister', 'baby', 'mayor', 'teacher', 'baker', 'king', 'queen', 'prince', 'princess', 'guard', 'guards',
  'doctor', 'kid', 'kids', 'boy', 'girl', 'man', 'woman', 'friend', 'bully', 'coach', 'judge', 'knight', 'mailman', 'officer', 'cop', 'nurse', 'principal', 'captain', 'soldier', 'farmer',
  'twin', 'rival', 'neighbor', 'neighbour', 'stranger', 'boss', 'chief', 'hunter', 'priest', 'witch', 'wizard',
]);

/** The cast names of a town reel that are characters of their own (not "me", not a job or a family role). */
export function townNames(cast: unknown): string[] {
  return String(cast ?? '')
    .split('\n')
    .map((l) => (l.split('|')[0] ?? '').trim().toLowerCase())
    .filter((n) => n && !COMMON_ROLES.has(n));
}

const spokenRows = (beats: string): string[] => beats.split('\n').map((l) => (l.split('|')[1] ?? '').replace(/\*/g, '').trim()).filter((s) => s && s !== '-');

/**
 * What is wrong with a town story before it renders: too short or too long, too few places or one place held too
 * long, the stock lines our stories kept repeating, and side characters from earlier stories. [] = fine.
 * past = the cast fields of this install's other recent town reels.
 */
/** What a sentence says happens, and the do= that shows it (2026-12-12: "the raft splitting there was no raft split"). */
const SHOW_IT: Array<[RegExp, string, string]> = [
  [/\b(?:tore|torn|tear|split|splits|snapped|cracked|broke)\b[^.]{0,30}\b(?:in half|in two|apart)\b|\bsplit (?:in|into) (?:two|half)\b/i, 'split', 'a raft or floe coming apart'],
  [/(?<!\bto )(?<!\b(?:cheeks?|face|eyes|ears|throat|lungs|skin|legs|arms|muscles|chest|tongue) )\b(?:burn(?:s|ed|t|ing)?(?! into)|lit it|lit them|set (?:it |them )?(?:on )?fire|on fire|went up in flames|caught fire)\b/i, 'burn', 'something burning'],
  [/(?<!\bneed(?:ed)? |\bwant(?:ed)? )\bsmoke\b/i, 'burn|smoke', 'smoke'],
  [/\b(?:a|the|big|giant|huge) wave (?:hit|took|crashed|washed|broke|came)|\bwave (?:took|hit|crashed over|washed over)\b/i, 'wave', 'a wave hitting'],
  [/\b(?:rafts?|boats?|ships?|fleet)\b[^.]{0,40}\b(?:hit the sand|landed|washed up|came in|arrived|ran aground|drifted in)\b/i, 'arrive', 'rafts or boats coming in'],
  [/\b(?:sea|water|ocean)\b[^.]{0,20}\b(?:going down|went down|dropped|drained|draining|sank lower)\b/i, 'drain', 'the sea going down'],
];

/** A line where someone goes somewhere (walked over to, ran to, came in, stormed off, walked away). */
const MOVE_IT = /\b(?:walked|walks|ran|runs|came|comes|went|stormed|marched|crawled|swam|stepped|rushed|charged|wandered|headed)\b(?: [a-z']+){0,3}? (?:to|over|in|into|off|out|away|up to|towards?|back|across|through)\b/i;

/** Figures of speech MOVE_IT would read as someone going somewhere ("We ran out of time", "She went back to sleep"). */
const IDIOM = /\b(?:ran out of|run out of|runs out of|went from\b.*\bto\b|came to mind|comes? to mind|comes? in (?:\d+|a|an|one|two|three|four|five|six|seven|a few) (?:days?|weeks?|hours?|minutes?|months?|years?)|went back to sleep|came out (?:wrong|right|fine|of nowhere)|went through (?:the |our |my )?(?:whole )?(?:town|school|class|city|village|crowd)|came true|went wrong|went quiet|went dark|went silent|went off without)\b/i;

/** Lines that say something happens which nothing in the picture does (no do= on that row or the next). */
function showProblems(rows: string[]): string[] {
  const out: string[] = [];
  const cols = rows.map((l) => l.split('|'));
  const does = cols.map((c) => (c.slice(2).join('|').match(/\bdo=([a-z]+)/g) ?? []).map((d) => d.slice(3)));
  // Someone in the row goes somewhere (to=) or walks or runs.
  const moves = cols.map((c) => /\bto=|:(?:walk|run|climb|float)\b/.test(c[2] ?? ''));
  cols.forEach((c, i) => {
    const said = (c[1] ?? '').trim();
    // What someone says or sings (in quotes) is not what the picture shows.
    const told = said.replace(/["“][^"”]*["”]/g, '');
    if (MOVE_IT.test(told) && !IDIOM.test(told) && !moves[i] && !moves[i + 1]) out.push(`row ${i + 1} ("${said.slice(0, 60)}") says someone goes somewhere, but everybody stands still: give them to= (to=in, to=off, to=back, to=front, to=a prop or to=a person) or walk/run.`);
    for (const [re, want, what] of SHOW_IT) {
      if (!re.test(told)) continue;
      const ok = want.split('|');
      if ([...does[i], ...(does[i + 1] ?? [])].some((d) => ok.includes(d))) continue;
      // A burning prop that is already on fire in the picture counts too.
      if (want === 'burn' && /\bfire\b/.test(c[4] ?? '')) continue;
      out.push(`row ${i + 1} ("${said.slice(0, 60)}") says ${what}, but nothing in the picture does it: add do=${want.split('|')[0]} to that row (or show it some other way, or say less).`);
      if (out.length >= 4) return;
    }
  });
  return out;
}

export function townProblems(fields: Record<string, unknown>, past: unknown[], allowed: ReadonlySet<string> = new Set()): string[] {
  const beats = String(fields.beats ?? '');
  const rows = beats.split('\n').filter((l) => l.trim());
  const said = spokenRows(beats);
  const text = said.join(' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  const out: string[] = [...worldProblems(fields), ...showProblems(rows)];
  const W = townFastVoice(fields) ? TOWN_WORDS : TOWN_WORDS_SLOW;
  const slowNote = W === TOWN_WORDS ? '' : ' (this reel is not read by the sped-up narrator, so it runs shorter)';
  if (words < W.min) out.push(`${words} words: a town story runs ${W.target} words (2.3-2.8 minutes)${slowNote}, a comedy at least ${W.min}. Write the whole arc (the escalation in three set pieces, the secret, the choice, the kicker), not a shorter story.`);
  if (words > W.max) out.push(`${words} words: over ${W.max} it nears three minutes and stops being a Short${slowNote}. Cut it to ${W.target}.`);
  // Places: the starting set (or the first row's), then every set= on a row; each stay is a run of rows.
  const setOf = (l: string): string | undefined => /\bset=([a-z0-9]+)/.exec(l.split('|').slice(2).join('|'))?.[1];
  let place = (rows[0] && setOf(rows[0])) || String(fields.set ?? 'street');
  const seen = new Set([place]);
  const runs: Array<{ place: string; at: number; n: number }> = [];
  rows.forEach((l, i) => {
    const m = setOf(l);
    if (m && m !== place) {
      place = m;
      seen.add(place);
    }
    const last = runs[runs.length - 1];
    if (last && last.place === place) last.n++;
    else runs.push({ place, at: i + 1, n: 1 });
  });
  const long = runs.reduce((a, r) => (r.n > a.n ? r : a), { place, at: 1, n: 0 });
  const hops = runs.filter((r) => r.n < TOWN_SCENE_MIN);
  if (seen.size < TOWN_PLACES_MIN) out.push(`${seen.size} place${seen.size === 1 ? '' : 's'} (${[...seen].join(', ')}): use ${TOWN_PLACES_MIN} to 6, a scene in each.`);
  if (seen.size > TOWN_PLACES_MAX) out.push(`${seen.size} places (${[...seen].join(', ')}): too many to follow. Keep 3 to 6 and tell each part of the story where it already is.`);
  if (hops.length > TOWN_HOPS_MAX) out.push(`the story hops: ${hops.length} stays of under ${TOWN_SCENE_MIN} rows (rows ${hops.map((r) => (r.n > 1 ? `${r.at}-${r.at + r.n - 1} ${r.place}` : `${r.at} ${r.place}`)).join(', ')}). A place gets a scene (${TOWN_SCENE_MIN} rows or more); keep at most ${TOWN_HOPS_MAX} quick flashes (a memory, a face back home), and say how they get to a new place before the cut ("We ran for the hill.").`);
  if (long.n > TOWN_SAME_PLACE_MAX) out.push(`rows ${long.at}-${long.at + long.n - 1} all stay at ${long.place} (${long.n} rows): that scene is too long; move on within ${TOWN_SAME_PLACE_MAX} rows.`);
  const stock: Array<[RegExp, string]> = [
    [/\bidea (one|two|three|1|2|3)\b/i, '"Idea one / two / three": three failed ideas in a row is our old tic; show one real attempt as a scene instead'],
    [/\bjust in case\b/i, '"just in case": our old closing line'],
    [/\b(that was|it has been|it's been) (\w+ )?(years|months) (ago|since)\b/i, '"That was N years ago": our old epilogue; end on the kicker'],
    [/\bmy name(?: is|'s) \w+\.?\s*(i am|i'm) [\w-]+/i, '"My name is X. I am N.": our old intro block; let somebody say the name in a scene, or leave it out'],
  ];
  for (const [re, why] of stock) if (re.test(text)) out.push(why);
  const mine = townNames(fields.cast);
  const used = new Set(past.flatMap((c) => townNames(c)));
  // The account's regulars come back on purpose (shared/regulars.ts).
  const again = mine.filter((n) => used.has(n) && !allowed.has(n));
  if (again.length) out.push(`side characters from earlier stories: ${again.join(', ')}. Give this story its own people (new names in the cast and the rows).`);
  return out;
}

// ── The writers' room ────────────────────────────────────────────────────────
// A town story is not rendered on its first draft: a reader who has never seen it (a fresh helper agent where the AI
// app has them, else the AI itself reading cold) scores it against what the big channels do and lists fixes, and the
// writer rewrites. The hub keeps the reviews on the reel and lets it render once one passes (or after two rounds,
// so it can never loop).

/** What the editor scores, 1-10 each (7 = as good as the big channels). */
export const REVIEW_KEYS = ['world', 'clear', 'hook', 'stakes', 'underdog', 'close', 'escalation', 'secret', 'choice', 'ending', 'kicker', 'lines'] as const;
export type ReviewKey = (typeof REVIEW_KEYS)[number];
export const REVIEW_PASS = 7;
/** After this many reviews the story renders whatever the last verdict was. */
export const REVIEW_ROUNDS = 3;


/** A fingerprint of what the narrator says (not the staging). */
export function storySig(beats: unknown): string {
  const text = spokenRows(String(beats ?? '')).join(' ').toLowerCase().replace(/\s+/g, ' ');
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

const EDITOR_BRIEF = [
  'You are the story editor of a channel whose "In this world / In this town" Shorts get 2-35M views each. You have never seen this story. Read it once straight through as a 13-year-old scrolling Shorts, then again as the editor.',
  `Score each 1-10 and be hard: ${REVIEW_PASS} means as good as the big channels, and most first drafts are 4-6.`,
  'world: is it a world nobody has seen (not a normal town with a custom), is it the action of the story (crossings, falls, climbs, chases that could only happen there), and would you want to watch another story in it? clear: could a ten-year-old say where we are, who wants what and why we moved, at every cut? Does each place get a real scene, or does it hop? hook: would you stop scrolling at sentence 1, and still be there at sentence 3? stakes: does the rule cost something real (a power, a rank, a life, a person), not a quaint custom? underdog: by about sentence 12, do you feel how the rule fails the narrator? close: does someone close to the narrator matter to how it ends? escalation: three set pieces in three different places, each bigger than the last? secret: does the twist come out about two thirds in, shown (the narrator sees it), and change what you thought the WORLD was? Were there clues before it? choice: does it cost the narrator what they wanted most? ending: is it decided by the rule or the narrator\'s weakness, earned, not luck or a grown-up? kicker: does the last line call back to something small from the first 30 seconds, and land? lines: short, concrete, people talk, no filler, no feeling explained, no stock line.',
  'Then the viewer test: stop at sentence 25 and at the middle, and write down what you think happens next. If you guessed right, it is predictable there: say what to change.',
  'List the fixes as orders with sentence numbers, the most important first, at most 10 ("cut 14-17: nothing happens", "31: the secret is told; show it in a scene", "the kicker does not call back: plant the spoon in 3"). Verdict pass only when every score is 7 or more.',
].join(' ');

/** The review pack: the story as the editor reads it, and what to send back. */
export function reviewPack(id: string, fields: Record<string, unknown>, past: StoryReview[]): string {
  const beats = String(fields.beats ?? '');
  let place = String(fields.set ?? 'street');
  const made = parseWorld(fields.world);
  const lines: string[] = [];
  let n = 0;
  for (const l of beats.split('\n').filter((x) => x.trim())) {
    const c = l.split('|');
    const m = /\bset=([a-z0-9]+)/.exec(c.slice(2).join('|'));
    if (m) place = m[1];
    const said = (c[1] ?? '').replace(/\*/g, '').trim();
    if (!said || said === '-') continue;
    n++;
    lines.push(`${n}. [${made?.places[place as 'w1']?.name ?? place}] ${said}`);
  }
  const words = spokenRows(beats).join(' ').split(/\s+/).filter(Boolean).length;
  const last = past[past.length - 1];
  return [
    past.length < REVIEW_ROUNDS ? `WRITERS' ROOM for ${id}: round ${past.length + 1} of at most ${REVIEW_ROUNDS}.` : `WRITERS' ROOM for ${id}: extra round ${past.length + 1} (after ${REVIEW_ROUNDS} rounds the story may render anyway; this one is only to make it better).`,
    'If you can start a helper agent (the Agent or Task tool), give everything below this line to a fresh one and use its answer; otherwise read it yourself as someone who has never seen it.',
    '---',
    EDITOR_BRIEF,
    last ? `The last review asked for: ${last.fixes.join(' | ') || '(nothing)'}. Check that the rewrite did it.` : '',
    `THE STORY (${n} sentences, ${words} words; [place] = where it happens):`,
    lines.join('\n'),
    `Answer with: the ten scores (${REVIEW_KEYS.join(', ')}), the fixes, and the verdict.`,
    '---',
    `Then review_story again with id "${id}", verdict, scores and fixes. On rewrite: make the fixes (update_reel), then review_story for the next round.`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Why a town reel cannot render yet in the writers' room, or '' when it can. */
export function reviewGate(id: string, beats: unknown, reviews: StoryReview[] | undefined): string {
  const list = reviews ?? [];
  const last = list[list.length - 1];
  const sig = storySig(beats);
  if (!last) return `Writers' room first: review_story with id "${id}" gives the story to a fresh reader to score and fix, before it renders.`;
  if (last.verdict === 'pass' && last.sig === sig) return '';
  if (list.length >= REVIEW_ROUNDS) return '';
  if (last.verdict === 'pass') return `The story changed after it passed the writers' room: review_story with id "${id}" once more.`;
  if (last.sig === sig) return `The writers' room asked for a rewrite and the story has not changed: make these fixes (update_reel), then review_story again: ${last.fixes.join(' | ')}`;
  return `Rewritten: review_story with id "${id}" for round ${list.length + 1} before it renders.`;
}
