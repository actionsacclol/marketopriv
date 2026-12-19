// The story dealer of the town style.
// 2026-12-11: our stories all told the same cozy skeleton, so the hub began dealing every story a seed from lists that
// turn at different speeds. 2026-12-13 (docs/research/in-this-town-2026-12-13-stories.md, 40 Shorts with 1-36M views
// against our 15 newest): that seed made the stories thread. It dealt about nine parts that never had to fit (a
// world, a rule shape, someone close, a secret, a choice, an ending, a creature...) and called every one required, so
// the AI wrote each as its own subplot: 6.5 threads a story against the hits' 3.4, a second and third rule bolted on,
// a twist about something row 1 never said. The user: "our stories come out too threaded and split up ... some towns
// have multiple unrelated rules". The hits tell ONE rule, and everything else grows out of it: the rules that follow
// from it ("we must always turn the wheel": so we sleep pushing it, we eat pushing it), the people (each enters with
// their place in the rule), the danger, the twist (it re-reads sentence 1) and the way out.
// So a seed is now one STORY CARD (a world and its one rule, the rules that follow from it, one odd detail and the
// twist that explains it) plus four small deals that are all said in terms of that rule (where the narrator stands
// in it, who close to them is where in it, how it ends, the tone). The lists turn at different speeds from a start
// that depends on the install's handles, so two stories in a row never share a card and two users get different
// sequences. A seed is a starting point, never a script.

import type { TownPlace } from './town';
import type { StoryReview } from './types';
import { parseWorld, worldProblems } from './townWorld';

export type { StoryReview };

/** One story: a world with ONE rule, what follows from it, the odd detail and the twist that re-reads it. */
export interface TownCard {
  name: string;
  /** The first words of sentence 1. */
  opens: string;
  /** Where it happens and how life works there, in a few words. */
  world: string;
  /** The one rule, with what it costs. Sentence 1 says it. */
  rule: string;
  /** Rules that exist only because of the main one (each answers "because of the rule"). They are the "You see" pictures, never new engines. */
  follows: string;
  /** One odd fact nobody explains, said early ("But here's the weird part"); the twist explains it. */
  weird: string;
  /** What the rule really is, about two thirds in: it re-reads sentence 1, explains the weird part and drives the crisis. */
  twist: string;
  /** The creature, only when the creature IS the rule. */
  creature?: 'shade' | 'pale' | 'grin' | 'giant';
  /** The world field (made places w1 ... w6), or '' when the fixed places below show it. */
  build: string;
  places: readonly TownPlace[];
}

export const SEED_CARDS: readonly TownCard[] = [
  {
    name: 'the spire town',
    opens: 'In this world',
    world: 'everybody lives on stone spires above an endless drop, joined by rope bridges',
    rule: 'nobody ever stands still on a bridge, not for one second, because the bridges shake when you stop',
    follows: 'so we eat walking, weddings happen mid-crossing, babies are rocked by walking laps, and the slowest walker in town is a hero',
    weird: 'every morning the bridges are a little shorter than the night before',
    twist: 'the bridges never shook because of us: the spires are the fingers of a hand asleep under the clouds, it feels anything that stands still on it, and every time it feels one, it closes a little',
    build: 'below: void\ntint: gold\nfar: spires\nlook: walls pastel\nw1 = my spire: spire, houses 3, lights, swing\nw2 = the crossing: bridge\nw3 = the ledge: ledge, ladder\nw4 = the market spire: spire, stalls 3, flags\nw5 = the bell spire: spire, bell, huts 2, tightrope',
    places: ['w1', 'w2', 'w4', 'w3', 'w5', 'home', 'kitchen'],
  },
  {
    name: 'the balloon town',
    opens: 'In this town',
    world: 'a town where everybody is born holding a balloon',
    rule: 'one day, with no warning, your balloon fills up and carries you into the sky, and nobody ever comes back down',
    follows: 'so we say goodbye every morning, kids tie their balloon to the bed at night, nobody plants a tree taller than a house, and the town holds a funeral every time',
    weird: 'every spring, letters fall from the sky with no stamp and no name',
    twist: 'the balloons never took anybody away, they took them home: at the top of the sky there is a city, upside down, where everybody who floated is living and writing to us',
    build: '',
    places: ['balloons', 'home', 'kitchen', 'street', 'square', 'sky', 'upside'],
  },
  {
    name: 'the drifting islands',
    opens: 'In this world',
    world: 'everybody lives on small islands floating in an endless sky',
    rule: 'once in your life the islands drift close, and you get one jump to pick the island you will live on forever',
    follows: 'so kids train to jump from the age of four, families beg their kids to jump home, and nobody ever builds a bridge',
    weird: 'our island hums when it rains',
    twist: 'the islands are not drifting and we never picked: they are the backs of sleeping sky-whales, and each whale swims close to the kid it wants',
    build: 'below: open\ntint: blue\nfar: islands\nlook: walls warm, grass #7DBF5A\nw1 = our island: island, houses 3, trees 2, fence\nw2 = the jumping edge: island, flags, balloons\nw3 = the far island: island, huts 2, crystals\nw4 = under the island: ledge, ladder',
    places: ['w1', 'w2', 'home', 'w3', 'w4', 'kitchen'],
  },
  {
    name: 'the lava city',
    opens: 'In this city',
    world: 'the ground is lava, so the whole city lives on rooftops',
    rule: 'the higher your roof, the more you are worth, and nobody ever touches the ground',
    follows: 'so kids learn to jump before they walk, the rich build up every year, the poor live one roof above the glow, and falling is the worst word you can say',
    weird: 'the lamps on the high roofs burn even at noon, all pointed down',
    twist: 'the lava cooled a hundred years ago: the glow is the high roofs\' lamps, pointed down so nobody climbs off and finds out the ground is fine, and theirs',
    build: 'below: lava\ntint: red\nfar: towers\nlook: walls stone\nw1 = our roof: roof, huts 2, lights\nw2 = the high roofs: roof, towers 2, lamps, flags\nw3 = the crossing: bridge\nw4 = the ground: street, lamps',
    places: ['w1', 'home', 'w3', 'w2', 'kitchen', 'w4'],
  },
  {
    name: 'the raft town',
    opens: 'In this world',
    world: 'the whole world is ocean and the town is a hundred rafts tied together',
    rule: 'nobody ever cuts a rope, because a raft cut loose drifts away and is never found',
    follows: 'so knots are taught before reading, kids are tied to the raft by the ankle, and the elders check every rope at dawn',
    weird: 'the elders\' raft is the only one that never gets wet',
    twist: 'a cut raft is never found because it lands: there is a beach one day away, the elders have known for fifty years, and the rope rule keeps the town rowing for them',
    build: 'below: sea\ntint: blue\nlook: walls warm\nw1 = our raft: raft, lights\nw2 = the market raft: raft, stalls 2, flags\nw3 = the beach: beach, palms\nw4 = the elders\' raft: raft, lamps',
    places: ['w1', 'w2', 'home', 'w4', 'w3', 'kitchen'],
  },
  {
    name: 'the great tree',
    opens: 'In this world',
    world: 'everybody lives on the branches of one endless tree',
    rule: 'your branch is your rank: the higher you live, the better you are, and you may only ever climb up',
    follows: 'so the top families never look down, low kids carry water up all day, and moving down a branch is a punishment worse than jail',
    weird: 'the rain up here falls up, from below',
    twist: 'the tree is upside down: what everybody climbs toward is its roots, and the lowest branch, ours, is the one nearest the real sky',
    build: 'below: void\ntint: green\nfar: trees\nlook: walls warm, grass #4E9A4A\nw1 = our branch: branch, huts 2, lights\nw2 = the high branch: branch, houses 2, flags, balloons\nw3 = the rope down: ledge, ladder\nw4 = the crossing: bridge',
    places: ['w1', 'home', 'w2', 'w4', 'w3', 'kitchen'],
  },
  {
    name: 'the cloud farm',
    opens: 'In this world',
    world: 'the town lives on clouds and every family farms the rain of its own cloud',
    rule: 'you may never pour more rain than you are told, or your cloud thins and your family falls',
    follows: 'so we bathe in a cup, crying is done into jars, and the mayor weighs every family\'s cloud on Sunday',
    weird: 'the mayor pours rain all day long, and his cloud only gets bigger',
    twist: 'a cloud never thinned from pouring, it thins from holding it in: the rain is what keeps a cloud alive, and the mayor made the rule so his would be the only big one',
    build: 'below: open\ntint: pink\nfar: islands\nlook: walls white\nw1 = our cloud: cloud, houses 2, fence\nw2 = the rain fields: cloud, huts 2, flags\nw3 = the mayor\'s cloud: cloud, towers 1, balloons\nw4 = the edge: ledge, ladder',
    places: ['w1', 'home', 'w2', 'w3', 'w4', 'kitchen'],
  },
  {
    name: 'the endless bridge',
    opens: 'In this world',
    world: 'the whole world is one rope bridge with no end in sight, and every family lives in a hut on the planks',
    rule: 'every family walks one hut forward a year, and nobody may ever walk back',
    follows: 'so goodbyes are forever, old people live at the front, and kids leave notes for the family behind them',
    weird: 'the hut at the very front always has fresh paint and our family\'s name scratched in the door',
    twist: 'the bridge is a circle: walking forward has always been walking home, and the front hut is the one my family started in',
    build: 'below: void\ntint: purple\nfar: spires, mountains\nlook: walls dark\nw1 = our stretch: bridge\nw2 = the rest spire: spire, huts 3, lights\nw3 = the front: bridge\nw4 = the old spire: spire, huts 1, crystals',
    places: ['w1', 'home', 'w2', 'w3', 'w4'],
  },
  {
    name: 'the moon town',
    opens: 'On this moon',
    world: 'a small town under a dome on a tiny moon',
    rule: 'the planet above watches us all the time, so everybody smiles whenever they are outside',
    follows: 'so we brush our teeth twice, the grumpiest man in town has a smile painted on his helmet, and crying is done in the basement',
    weird: 'on days the whole town smiles, food crates fall from the sky',
    twist: 'the planet is not watching us, it is paying to: the town is a zoo, the crates are the ticket money, and the smiles are the show',
    build: 'below: space\nfar: planets\nlook: walls white, grass #B9B4AA\nw1 = the square: square, houses 3, lamps\nw2 = the far crater: square, crystals\nw3 = the dome roof: roof, lights',
    places: ['w1', 'home', 'moon', 'w2', 'w3', 'office'],
  },
  {
    name: 'the deep town',
    opens: 'In this town under the sea',
    world: 'a town at the bottom of the sea',
    rule: 'nobody ever looks up, because the light above is fire',
    follows: 'so hats have brims down to the nose, kids walk looking at their shoes, and the tallest man in town lives in a basement',
    weird: 'every morning a shiny worm hangs on a string over the square',
    twist: 'the light is not fire, it is a sky, and the shadows are boats: people up there have been fishing us out, and the ones who looked up were the ones who got away',
    build: 'below: deep\nlook: walls candy, grass #CDB98A\nw1 = the square: square, houses 3, lamps, crystals\nw2 = the kelp edge: square, huts 2, trees 3\nw3 = the drop-off: ledge, ladder',
    places: ['w1', 'seabed', 'home', 'w2', 'w3', 'kitchen'],
  },
  {
    name: 'the wall town',
    opens: 'In this world',
    world: 'everybody lives on ledges up the face of an endless cliff',
    rule: 'climbing is forbidden: you live and die on the ledge you were born on',
    follows: 'so ropes are only for lowering food, marriages are shouted between ledges, and the high ledge is a story told to babies',
    weird: 'every evening a warm wind blows down the cliff and smells like soup',
    twist: 'the cliff is the inside of a giant pot, somebody up there is cooking, and climbing was forbidden because the ones who climbed got seen',
    build: 'below: void\ntint: grey\nfar: mountains\nlook: walls stone\nw1 = our ledge: ledge, huts 1, lights\nw2 = the high ledge: ledge, houses 1, flags\nw3 = the climb: ledge, ladder\nw4 = the rim: square, fence',
    places: ['w1', 'home', 'w2', 'w3', 'w4'],
  },
  {
    name: 'the twin town',
    opens: 'In this town',
    world: 'over our town hangs its twin, upside down, with a copy of everybody in it',
    rule: 'on your thirteenth birthday you and your twin trade places for good',
    follows: 'so kids wave at the sky every morning, parents keep two bedrooms, and the town throws a trading party on the roof',
    weird: 'the kids who come down never remember their own birthday',
    twist: 'nobody ever traded: the kids who go up stay up, and the ones who come down are the twins, living our lives',
    build: 'below: lawn\ntint: blue\nfar: city above\nlook: walls pastel\nw1 = the square: square, houses 4, lamps, flags\nw2 = the street: street\nw3 = the trading roof: roof, balloons, lights',
    places: ['w1', 'home', 'w2', 'kitchen', 'w3', 'upside'],
  },
  {
    name: 'the ranking machine',
    opens: 'In this school',
    world: 'a school with a machine in the hall',
    rule: 'at twelve the machine ranks every kid from F to S, and your rank is your seat, your lunch and your friends for life',
    follows: 'so S kids eat first, F kids carry the trays, the rank is printed on your shirt, and parents brag about it at the bakery',
    weird: 'the machine\'s screen has a letter nobody has ever been given: an E',
    twist: 'the machine never ranked how strong you are, it ranks what you would give up for somebody else, and it was installed upside down: F is the top',
    build: '',
    places: ['school', 'classroom', 'hall', 'home', 'kitchen', 'park'],
  },
  {
    name: 'the ten words',
    opens: 'In this town',
    world: 'a quiet town where everybody talks with their hands',
    rule: 'everybody gets ten words a day, and the eleventh takes your voice for a year',
    follows: 'so people point a lot, love letters are drawings, the radio host has a band, and "pass the salt" is a big spend',
    weird: 'the mayor talks all day long and never loses his voice',
    twist: 'unused words never vanished at midnight, they piled up: the mayor has been collecting everybody\'s leftovers for years, and the kid who never talks has more saved than anyone',
    build: '',
    places: ['street', 'home', 'kitchen', 'square', 'school', 'office'],
  },
  {
    name: 'the shadows',
    opens: 'In this town',
    world: 'a sunny town where your shadow does things on its own',
    rule: 'your shadow shows what you really want, so nobody here can lie',
    follows: 'so kids hide behind walls when their crush walks by, poker is banned, and weddings are at noon when shadows are shortest',
    weird: 'the streetlamps are never lit at night',
    twist: 'shadows never showed what you want, they show what you are about to do, and the mayor\'s has been reaching for the same thing all year',
    build: '',
    places: ['street', 'square', 'home', 'school', 'park', 'office'],
  },
  {
    name: 'the held hands',
    opens: 'In this world',
    world: 'a world where pain moves through your hands',
    rule: 'you can take somebody\'s pain by holding their hand, and it never goes back',
    follows: 'so nurses have the strongest grip, grandmas hold babies at their shots, and the boxer pays kids to hold his hand after a fight',
    weird: 'my mom wears gloves, even in summer',
    twist: 'I am not the kid who feels nothing: Mom has been holding my hand every night since I was born, and the gloves hide what it did to hers',
    build: '',
    places: ['home', 'kitchen', 'bedroom', 'school', 'street', 'hall'],
  },
  {
    name: 'the luck colours',
    opens: 'In this world',
    world: 'a world where luck floats over your head as a colour',
    rule: 'gold over your head is lucky, gray is not, and everybody can see yours',
    follows: 'so gold kids get picked first, gray kids never cross the road alone, and the casino only lets in grays',
    weird: 'my gray gets darker every time my best friend wins something',
    twist: 'luck does not come from nowhere, it is pulled from whoever stands closest, and I have been standing next to my best friend since we were four',
    build: '',
    places: ['school', 'street', 'home', 'park', 'shops', 'square'],
  },
  {
    name: 'the light hearts',
    opens: 'In this town',
    world: 'a town where feelings have weight',
    rule: 'the happier you are, the lighter you get, and the happiest float away',
    follows: 'so jokes are told in basements, comedians are tied down, Grandpa wears iron boots to weddings, and birthday parties are held under nets',
    weird: 'the town anchor chain goes down into the ground and nobody knows what holds it',
    twist: 'it was never people who could float away, it was the town: it floats on its sadness, and the chain is tied to the one person who has been kept unhappy on purpose',
    build: '',
    places: ['street', 'home', 'square', 'basement', 'park', 'hill'],
  },
  {
    name: 'the ten-year mirrors',
    opens: 'In this town',
    world: 'a town full of mirrors',
    rule: 'every mirror shows you as you will be in ten years, and everybody plans their life by it',
    follows: 'so kids pick jobs at age eight, couples break up over a reflection, and the barber only cuts what the mirror shows',
    weird: 'the mirrors in the school show nobody at all',
    twist: 'mirrors never showed the future, they show who you will be if you keep doing exactly what you are doing right now',
    build: '',
    places: ['home', 'bedroom', 'school', 'street', 'shops', 'square'],
  },
  {
    name: 'the falling crown',
    opens: 'In this kingdom',
    world: 'a small kingdom with a castle on a hill',
    rule: 'when the king grows old, his crown falls from the sky and lands on the next ruler\'s head',
    follows: 'so nobody wears a hat, the whole kingdom stands in the square on crown day, and princes practise standing still',
    weird: 'the crown has always landed inside the castle walls',
    twist: 'the crown never fell, the king threw it from his balcony every time, aiming at his own son, and this year the wind took it',
    build: '',
    places: ['castle', 'throne', 'square', 'farm', 'road', 'home'],
  },
  {
    name: 'never turn around',
    opens: 'In this town',
    world: 'a town where something walks behind everybody after dark',
    rule: 'you must never turn around after dark, because the thing behind you only moves when you look at it',
    follows: 'so the town walks home in lines, facing forward, mirrors are covered at sunset, and the barber cuts hair only from the front',
    weird: 'every morning, the footprints in the snow go only one way: toward the town',
    twist: 'it never followed us, it walked us home: the thing behind everybody has been standing between us and something worse in the woods, and turning around lets that one see you',
    creature: 'shade',
    build: '',
    places: ['street', 'home', 'square', 'woods', 'road', 'kitchen'],
  },
  {
    name: 'the promise bridge',
    opens: 'In this town',
    world: 'a town split by a river with one old bridge',
    rule: 'the thing under the bridge eats whatever you promise it, so nobody here ever makes a promise',
    follows: 'so weddings end with "probably", kids swear with "maybe", and the mayor\'s speeches have no plans in them',
    weird: 'every year the bridge gets a little wider',
    twist: 'it never ate promises, it eats broken ones, and the bridge is made of every promise somebody kept',
    creature: 'grin',
    build: '',
    places: ['street', 'square', 'home', 'road', 'shore', 'kitchen'],
  },
  {
    name: 'the bravest kid',
    opens: 'In this kingdom',
    world: 'a kingdom under a mountain where a giant lives',
    rule: 'every winter the giant takes the bravest kid in the kingdom, so kids here train to be scared',
    follows: 'so trophies are for running away, knights hide in barrels, and parents cheer when their kid screams',
    weird: 'every spring, the giant\'s footprints come back down the mountain, one more pair each year',
    twist: 'the giant never took the bravest to eat them, it takes them to help hold up the mountain that is sliding onto the kingdom, and it is getting tired',
    creature: 'giant',
    build: '',
    places: ['castle', 'farm', 'road', 'cliff', 'cave', 'home'],
  },
  {
    name: 'the well that pays',
    opens: 'In this town',
    world: 'a town with an old well in the square',
    rule: 'the pale one in the well grants any wish, and takes the same thing from somebody else in town',
    follows: 'so nobody wishes for money, the baker wished for bread once and the town starved, and kids wish for small things only',
    weird: 'the well has never once taken anything from the mayor',
    twist: 'it never took from somebody else, it took from the one who loved the wisher most, and nobody loves the mayor',
    creature: 'pale',
    build: '',
    places: ['square', 'street', 'home', 'kitchen', 'woods', 'office'],
  },
  {
    name: 'the sad rain',
    opens: 'In this town',
    world: 'a town with strange weather',
    rule: 'it rains whatever the saddest person in town is thinking about',
    follows: 'so umbrellas are made of steel, the weather report is a list of sad people, and everybody is extra nice on Mondays',
    weird: 'it has rained the same thing every Thursday for three years',
    twist: 'it never rained for the saddest person, it rains for the one who hides it best, and that is the one who smiles at everybody',
    build: '',
    places: ['street', 'home', 'square', 'school', 'shops', 'park'],
  },
  {
    name: 'the honest height',
    opens: 'In this world',
    world: 'a world where honesty shows in how tall you are',
    rule: 'you stop growing the day you tell your first lie',
    follows: 'so the tallest people are the most honest, judges are giants, and politicians fit in a shoebox',
    weird: 'my little brother is taller than my dad, and he lies all day',
    twist: 'you never stopped growing when you lied, you stop the day you are lied to, and somebody lied to me when I was six',
    build: '',
    places: ['home', 'school', 'street', 'kitchen', 'classroom', 'square'],
  },
  {
    name: 'the night swap',
    opens: 'In this town',
    world: 'a sleepy town',
    rule: 'when you fall asleep you swap bodies with whoever fell asleep at the same second, until morning',
    follows: 'so people set alarms to fall asleep at odd times, couples nap at the same second, and the night shift is a lottery',
    weird: 'every morning I wake up with homework I never did, done perfectly',
    twist: 'it is never random: the principal has been falling asleep at my exact second for a year, and he has been using my nights',
    build: '',
    places: ['bedroom', 'home', 'school', 'classroom', 'office', 'street'],
  },
  {
    name: 'the red string',
    opens: 'In this world',
    world: 'a world where everybody is born with a red string on one finger',
    rule: 'the other end of your string is tied to the person who will save your life',
    follows: 'so kids follow their string on weekends, lifeguards have a hundred strings, and nobody trusts a person whose string goes nowhere',
    weird: 'my string goes straight up',
    twist: 'the string was never tied to who saves you, it is tied to who you will save, and mine goes up because the one I will save has not fallen yet',
    build: '',
    places: ['street', 'home', 'park', 'school', 'hill', 'square'],
  },
  {
    name: 'the minute money',
    opens: 'In this city',
    world: 'a busy city where time is money, really',
    rule: 'you pay for everything with minutes of your life',
    follows: 'so a coffee costs ten minutes, the rich live to 300, kids get an allowance of one week, and grandpas tip in hours',
    weird: 'the bank\'s clock runs backward',
    twist: 'nobody was ever paid: the bank takes your minutes and sells them back to you, and every coin in the city is somebody\'s birthday',
    build: '',
    places: ['street', 'shops', 'office', 'home', 'square', 'basement'],
  },
  {
    name: 'the class hamster',
    opens: 'In this school',
    world: 'a school where the class pet runs the exams',
    rule: 'whoever the class hamster sits on during the exam passes, everybody else repeats the year',
    follows: 'so kids wear cheese-scented shirts, the smartest kid in school is in third grade for the fifth time, and the hamster has a bodyguard',
    weird: 'the hamster always sits on the same kid, and that kid has never studied',
    twist: 'the hamster never picked the smartest, it picks whoever smells like the sandwich shop, and that kid\'s dad owns it',
    build: '',
    places: ['classroom', 'school', 'hall', 'home', 'shops', 'kitchen'],
  },
  {
    name: 'the stopped clock',
    opens: 'In this town',
    world: 'a town around an old clock tower',
    rule: 'once a day the clock stops time for everybody except one person it chooses',
    follows: 'so everybody tries to be chosen, kids freeze mid-jump in photos, and the chosen get one free hour to do anything',
    weird: 'the keeper of the tower has been standing in the same spot for forty years',
    twist: 'the clock never chooses, it stops for everybody except whoever stands closest to it, and the keeper never moves so it is always him',
    build: '',
    places: ['square', 'street', 'home', 'shops', 'school', 'hill'],
  },
];

/** Where the narrator stands in the rule. */
export const SEED_RUNGS = [
  'at the bottom of it: the worst one, the lowest rank, the zero, and everybody knows',
  'the one person it does not work on, and nobody can find out',
  'the one it works too well on',
  'the one who believes the rule most and keeps it best',
  'the one who just lost what the rule gave them',
  'the one the rule marks as useless, and the mark is wrong',
] as const;

/** Who close to the narrator is caught up in it. */
export const SEED_CLOSE = [
  'my dad', 'my best friend', 'my older brother', 'the girl I like', 'my mom', 'my little sister', 'my grandpa', 'my rival at school', 'my twin', 'the boy I like', 'my grandma', 'my teacher',
] as const;

/** Where that person stands in the rule. */
export const SEED_CLOSE_PLACES = [
  'at the top of the rule, the best at it',
  'the one the rule is about to take',
  'the one who keeps the rule for everybody',
  'the one who already broke it once',
  'the one who believes it most',
] as const;

/** How it ends, said in terms of the rule. */
export const SEED_ENDINGS = [
  'the rule stays, but now it means something else to everybody',
  'the town drops the rule because of what the narrator did',
  'the rule turns back on whoever kept it for themselves (when the rule has a keeper)',
  'the narrator\'s weak spot in the rule turns out to be the only thing that works',
  'a sad win: the rule is beaten, and it costs someone',
  'it ends dark: the rule wins, and the last line shows what it cost',
  'the last line says sentence 1 again, and now it means the opposite',
  'a funny kicker: the habit from the start has not changed one bit',
] as const;

/** The tone (heroic and warm comes up most). Only the feel: no plot in it. */
export const SEED_TONES = [
  'heroic and warm',
  'dark',
  'heroic and warm',
  'bittersweet',
  'dumb comedy, told completely straight',
  'epic and loud',
  'funny romance, told completely straight',
] as const;

export interface TownSeed {
  n: number;
  card: TownCard;
  rung: string;
  close: string;
  closePlace: string;
  ending: string;
  tone: string;
  /** The creature (Creature field), or 'none'. */
  creature: string;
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
  const card = turn(SEED_CARDS, k, salt, 'card');
  const tone = turn(SEED_TONES, k, salt, 'tone');
  const creature = card.creature ?? 'none';
  return {
    n: k,
    card,
    rung: turn(SEED_RUNGS, k, salt, 'rung'),
    close: turn(SEED_CLOSE, k, salt, 'close'),
    closePlace: turn(SEED_CLOSE_PLACES, k, salt, 'closePlace'),
    ending: turn(SEED_ENDINGS, k, salt, 'ending'),
    tone,
    creature,
    world: card.name,
    places: [...card.places],
    opening: card.opens,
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

/** What the big channels' scripts measured, for the rules and the checks. */
// Our narrator (Adam pitched up, the pauses cut) reads 4.4 words a second, the same as theirs (measured on a
// 660-word story: 150 s). The 40 hits of 2026-12-13 run 194-828 words, median 658; their four biggest are 439, 399,
// 774 and 417: a one-line story must never be padded to reach a floor (user, 2026-12-13: floor 400).
export const TOWN_WORDS = { min: 400, target: '550-700', max: 780 };
/** Any other voice (no ElevenLabs, or a voice without the rise) reads about 3.3 words a second, not 4.4: the same
 *  story would run past three minutes and stop being a Short (release audit). */
export const TOWN_WORDS_SLOW = { min: 300, target: '400-480', max: 520 };
/** The short cut (town_length "short", about 90 seconds), tested against the full length (the user, 2026-12-13). */
export const TOWN_WORDS_SHORT = { min: 280, target: '320-400', max: 430 };
export const TOWN_WORDS_SHORT_SLOW = { min: 210, target: '240-300', max: 330 };
/** The reel is read by the sped-up narrator (voice_rise 4+ or voice_speed 1.3+). */
export const townFastVoice = (f: Record<string, unknown>): boolean => Number(f.voice_rise ?? 0) >= 4 || Number(f.voice_speed ?? 0) >= 1.3;
/** Places: the hits average 3.8 and several barely move (user, 2026-12-13: one or two places are fine). */
export const TOWN_PLACES_MIN = 1;
/** More places than this and a story is hard to follow. */
export const TOWN_PLACES_MAX = 6;
/** A place held for fewer rows than this is a hop, not a scene; a story may hop this many times (a memory, a face back home). */
export const TOWN_SCENE_MIN = 3;
export const TOWN_HOPS_MAX = 5;
/** The most rows in a row at one place (a one-set story still needs the picture to change now and then). */
export const TOWN_SAME_PLACE_MAX = 40;

/** The shape every town story follows (from the 40 hits), shared by the seed, the style and the formats. */
export const TOWN_SPINE =
  'THE SPINE (how the 1M+ Shorts tell it, measured 2026-12-13 on 40 of them): ONE rule, and everything grows out of it. ' +
  '(1) Sentence 1 is the rule with what it costs. ' +
  '(2) "You see," and the rule at work: the rules that follow from it and three or four quick pictures of people living with it ("we must always turn the wheel: we sleep pushing it, we eat pushing it, my mom had me pushing it"); the last picture is absurd. A second rule is allowed only when it exists BECAUSE of the first (its reason, its limit, how it is kept, what people do because of it); a rule with a cause of its own (a trial day, a creature\'s promises, a sorting test on top of a world rule) is a second story: cut it. ' +
  '(3) "But here\'s the weird part": one odd fact, said plainly, never explained yet. ' +
  '(4) The narrator and where they stand in the rule, by about sentence 15, and one plain fact about them that will decide the end (plant it flat: "When it is wet, I stick even harder."). ' +
  '(5) Until: the rule itself causes the trouble, about a third in. ' +
  '(6) The crisis: the rule said again as the wall ("Nobody goes below the line."), and the people from the pictures try and fail by the rule\'s own logic. ' +
  '(7) The twist, about two thirds in: it re-reads sentence 1 ("It never X. It Y."), explains the weird part, and turns the crisis; it is seen, not told, and the narrator gets to it by doing something the crisis pushed them to (never the mist just parting, never a lucky overheard line). ' +
  '(8) The narrator ends it with the part of the rule nobody valued: the planted fact, the weak power, the exact wording. ' +
  '(9) The last line calls back to a word from the start. ' +
  'PEOPLE come in only through the rule: a name and their place in it in one sentence ("Rex got bull."), one thing they do to the narrator, and one job at the end (the one in danger, the one who says the line that matters, the one who fails first). At most one person who is only a joke. ' +
  'THE TEST for every sentence: it happens because of the sentence before, or because of the rule. Cut anything that needs its own explanation: a second rule, a subplot, a secret overheard by chance, a second reveal, a second climax, a trip that ends with "I told nobody". When a story feels thin, go deeper into the one line (more of the town fails, the plant fails once before it works, a beat of silence after the win), never wider.';

/** The seed as the AI reads it, with the rules already told on this install. */
export function townSeedText(seed: TownSeed, told: string[]): string {
  const past = [...new Set(told.map((t) => t.trim()).filter(Boolean))].slice(0, 25);
  const c = seed.card;
  return [
    `STORY SEED no. ${seed.n + 1} for the next town story (the hub deals a new one after every town reel, so no two stories and no two users' towns are alike; a starting point, never a script).`,
    `THE STORY CARD: ${c.name}. The world: ${c.world}. THE RULE (sentence 1 says it, opening "${c.opens}, ..."): ${c.rule}. What follows from it (the "You see" pictures, not new rules): ${c.follows}. The weird part: ${c.weird}. THE TWIST (it re-reads sentence 1): ${c.twist}.`,
    c.build
      ? `Its world, ready to paste into the reel's world field (change names, parts, the tint or add places as the story needs; rows go there with set=w1 ... set=w6): ${c.build.split('\n').join(' / ')}. Show the world big: the first row in a place of its own gets the wide aerial shot by itself, and a row with shot=aerial pulls out again at the twist.`
      : `Its places are built in already (set= on the row): ${c.places.join(', ')}.`,
    `In terms of that rule: the narrator is ${seed.rung}; ${seed.close} is ${seed.closePlace}; how it ends: ${seed.ending}; tone: ${seed.tone}; creature: ${seed.creature === 'none' ? 'none (Creature field none)' : `${seed.creature} (Creature field ${seed.creature}): the creature IS the rule, so it is not a second danger; glimpse it early, show it in full only when the narrator first stands in front of it, and the narrator beats it with its own rule, never by force or luck`}; places: ${c.places.join(', ')} (use one to six, a scene in each; set= on the row where the story goes there); start from format ${seed.format}.`,
    TOWN_SPINE,
    `Length: ${TOWN_WORDS.target} words, 70-100 rows, about 2-2.7 minutes (never pad: a story that says it all in ${TOWN_WORDS.min} words is done). Write tight: 5-10 words a sentence, one picture a sentence, numbers and names of things instead of adjectives. People talk: about one row in six is a quoted line ("Hand over the monster!", "Oh, come on!"), and a sound word now and then ("Clang!", "Click."). Never filler, never three rows of failed ideas, never "just in case".`,
    `How to use it: write five different first sentences for this rule, and keep the one a ten-year-old would retell. The card is a start: change any part when the story gets better for it (a better rule, a better twist), as long as it stays ONE rule whose twist re-reads sentence 1. An idea from the user always wins: the seed then only fills what they left open. Side characters get new names (never one from an earlier story). render_reel checks the words, the places and the stock lines and refuses a story that breaks them.`,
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
  const short = fields.town_length === 'short';
  const fast = townFastVoice(fields);
  const W = short ? (fast ? TOWN_WORDS_SHORT : TOWN_WORDS_SHORT_SLOW) : fast ? TOWN_WORDS : TOWN_WORDS_SLOW;
  const slowNote = (fast ? '' : ' (this reel is not read by the sped-up narrator, so it runs shorter)') + (short ? ' (town_length short: the 90-second cut)' : '');
  if (short && words > W.max) out.push(`${words} words: the short cut runs ${W.target} words (about 90 seconds)${slowNote}. Same spine, fewer pictures in "you see", one or two failed tries instead of four, no second subplot.`);
  else if (words < W.min) out.push(`${words} words: a town story runs ${W.target} words (${short ? 'about 90 seconds' : 'about 2-2.7 minutes'})${slowNote}, a comedy at least ${W.min}. Go deeper into the one line, never wider: more of the town fails in the crisis, the planted fact fails once before it works, a beat after the win. Never add a person, a rule or a place to reach the length.`);
  // The twist row carries the flag twist (a beat of silence and a hit as it lands): exactly one.
  const twists = rows.filter((l) => /(?:^|\s)twist(?:\s|$)/.test(l.split('|')[6] ?? '')).length;
  if (!twists) out.push('no row has the flag twist: put it on the twist line (the one that re-reads sentence 1), so the hub drops everything for a beat and lands it with a hit.');
  else if (twists > 1) out.push(`${twists} rows have the flag twist: only the one twist line gets it.`);
  if (!short && words > W.max) out.push(`${words} words: over ${W.max} it nears three minutes and stops being a Short${slowNote}. Cut it to ${W.target}.`);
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
  if (seen.size < TOWN_PLACES_MIN) out.push(`${seen.size} place${seen.size === 1 ? '' : 's'} (${[...seen].join(', ')}): use ${TOWN_PLACES_MIN} to ${TOWN_PLACES_MAX}, a scene in each.`);
  if (seen.size > TOWN_PLACES_MAX) out.push(`${seen.size} places (${[...seen].join(', ')}): too many to follow. Keep ${TOWN_PLACES_MAX} or fewer and tell each part of the story where it already is.`);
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
// writer rewrites. The hub keeps the reviews on the reel and lets it render once one passes (or after REVIEW_ROUNDS
// rounds, so it can never loop). 2026-12-13: the editor used to score whether each ingredient was there and ask for
// more ("plant X", "make Y matter"), so every round added a thread; it now scores the one line first and cuts first.

/** What the editor scores, 1-10 each (7 = as good as the big channels). */
export const REVIEW_KEYS = ['one_rule', 'spine', 'world', 'hook', 'stakes', 'underdog', 'cast', 'twist', 'ending', 'kicker', 'lines'] as const;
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
  'What the big ones do: ONE rule, and everything grows out of it. The rules that follow from it are fine ("we must always turn the wheel: we sleep pushing it, we eat pushing it"); a rule with a cause of its own is a second story. Every person enters with their place in the rule and has one job at the end. The twist re-reads sentence 1 and explains the one weird detail. Every sentence happens because of the one before or because of the rule.',
  'one_rule: list every rule-like fact in the story. Is every one after sentence 1 a consequence of it (its reason, its limit, how it is kept, what people do because of it)? Any rule, test, trial, promise or curse with a cause of its own scores 5 or less. ' +
    'spine: mark each sentence so (caused by the one before), but (turns it), then (only follows in time) or new (starts something the story has not caused). Many "then" and any "new" outside a quick joke = a low score; name the sentences. ' +
    'world: is it a world nobody has seen, and does the rule come from how it works? ' +
    'hook: would you stop scrolling at sentence 1, and still be there at sentence 3? ' +
    'stakes: does the rule cost something real (a power, a rank, a life, a person), not a quaint custom? ' +
    'underdog: by about sentence 15, do you know where the narrator stands in the rule and feel it? ' +
    'cast: does every named person come in through the rule and do something at the end? A person who matters only to a side story, or first shows up after the middle, lowers it. ' +
    'twist: does it re-read sentence 1 (not a new fact the start never touched), explain the weird detail, and turn the crisis? Is it seen, not told? ' +
    'ending: is it decided by the rule or the narrator\'s planted fact, earned, not luck or a grown-up? One ending, not a second climax after the twist. ' +
    'kicker: does the last line call back to a word from the start, and land? ' +
    'lines: short, concrete, people talk, no filler, no feeling explained, no stock line.',
  'Then the viewer test: stop at sentence 25 and at the middle, and write down what you think happens next. If you guessed right, say how to turn it with the same rule (a "but" from inside the story), never by adding something new.',
  'List the fixes as orders with sentence numbers, the most important first, at most 10. CUT FIRST: when one_rule or spine is under 7, at least half the fixes are cuts or merges ("cut 33-44: the market trip is a side story", "merge Tam into the brother: one person, the rule gives him the job"). A fix never adds a person, a place or a rule; when something is missing, it comes out of what the story already has ("the plant is never used: the scarf from 27 catches the rope in 70"). Verdict pass only when every score is 7 or more.',
].join(' ');

/** Lines that say something was found out by chance (the hits never need one). */
const CHANCE = /\b(?:overheard|over ?heard|i heard (?:two|them|some|the) [a-z ]{0,20}talking|out of nowhere|by accident,? i (?:saw|found|heard)|i happened to|just then,? i (?:saw|heard))\b/i;
/** A new rule announced after the opening. */
const NEW_RULE = /\b(?:another rule|second rule|new rule|one more rule|the other rule|there was also a rule|rule (?:two|three|2|3)\b|a different rule)/i;

/**
 * What the hub can count about a town story's line, as warnings for the writers' room (not refusals): people who
 * enter late or never come back, too many names, a secret found by chance, a rule announced after the opening.
 */
export function townFlowNotes(fields: Record<string, unknown>): string[] {
  const beats = String(fields.beats ?? '');
  const rows = beats.split('\n').filter((l) => l.trim());
  const said = rows.map((l) => (l.split('|')[1] ?? '').replace(/\*/g, '').trim());
  const who = rows.map((l) => (l.split('|')[2] ?? '').toLowerCase());
  const n = rows.length || 1;
  const out: string[] = [];
  const names = townNames(fields.cast).filter((x) => x !== 'me');
  if (names.length > 7) out.push(`${names.length} named people in the cast (${names.join(', ')}): the big ones carry about five; merge the ones the rule does not need.`);
  for (const name of names) {
    const re = new RegExp(`(?:^|[\\s,])${name.replace(/[^a-z0-9]/g, '')}(?=[:\\s,]|$)`);
    const at = who.findIndex((w) => re.test(w));
    if (at < 0) continue;
    const last = who.reduce((a, w, i) => (re.test(w) ? i : a), at);
    if (at > n * 0.6) out.push(`${name} first appears at row ${at + 1} of ${n}, after the middle: people come in through the rule early, or not at all.`);
    else if (last < n * 0.6 && last - at < n * 0.25) out.push(`${name} is only in rows ${at + 1}-${last + 1} and never comes back: give them a job at the end, or cut them.`);
  }
  said.forEach((s, i) => {
    if (CHANCE.test(s)) out.push(`row ${i + 1} ("${s.slice(0, 60)}"): found out by chance. Let the rule lead the narrator to it.`);
    if (i > n / 3 && NEW_RULE.test(s.replace(/["“][^"”]*["”]/g, ''))) out.push(`row ${i + 1} ("${s.slice(0, 60)}"): a rule announced after the opening. If it does not follow from sentence 1, it is a second story.`);
  });
  return out.slice(0, 8);
}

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
  const flow = townFlowNotes(fields);
  return [
    `${reviewRound(id, past)} You are the fresh reader: read it as someone who has never seen it.`,
    EDITOR_BRIEF,
    last ? `The last review asked for: ${last.fixes.join(' | ') || '(nothing)'}. Check that the rewrite did it.` : '',
    flow.length ? `What the hub counted (warnings to weigh, not orders): ${flow.join(' ')}` : '',
    `THE STORY (${n} sentences, ${words} words; [place] = where it happens):`,
    lines.join('\n'),
    `Then save your review: review_story with id "${id}", verdict, the ${REVIEW_KEYS.length} scores (${REVIEW_KEYS.join(', ')}) and the fixes. Answer in a few lines: the verdict and the fixes.`,
  ]
    .filter(Boolean)
    .join('\n');
}

const reviewRound = (id: string, past: StoryReview[]): string =>
  past.length < REVIEW_ROUNDS ? `WRITERS' ROOM for ${id}: round ${past.length + 1} of at most ${REVIEW_ROUNDS}.` : `WRITERS' ROOM for ${id}: extra round ${past.length + 1} (after ${REVIEW_ROUNDS} rounds the story may render anyway; this one is only to make it better).`;

/**
 * The writer's call (review_story with no verdict): who reads the story. A fresh helper gets a one-line prompt and
 * fetches the pack itself, so the writer never copies the whole story and the editor's brief into it (token plan B2).
 */
export function reviewStart(id: string, past: StoryReview[]): string {
  return [
    reviewRound(id, past),
    `If you can start a helper agent (the Agent or Task tool), start a fresh one whose whole prompt is: Call review_story with id "${id}" and reader: true, and do what it says. Its answer gives the verdict and the fixes (it saves the review itself).`,
    `Otherwise call review_story with id "${id}" and reader: true yourself, and read it as someone who has never seen it.`,
    'On rewrite: make the fixes (update_reel), then review_story for the next round.',
  ].join('\n');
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
