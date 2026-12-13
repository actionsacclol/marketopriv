// The mindsets scenario bank: premises that work in this format, each with the setup, what every mindset does,
// the turn and the closing lesson. The hub deals the next one with the style's rules (rulesWithSeed in
// electron/mcp/tools.ts), kinds take turns and titles already made are skipped, so an account's reels do not
// repeat and do not all end on "Discipline wins".

export type MindKind = 'escape' | 'last' | 'master' | 'race' | 'fight';

export interface MindScene {
  kind: MindKind;
  /** The title field: white line | coloured line. */
  title: string;
  /** Fields to set: place, layout, foes, and how the clock runs. */
  setup: string;
  lanes: string;
  /** What each mindset does, in lane order. */
  methods: string;
  turn: string;
  card: string;
}

export const MIND_SCENES: MindScene[] = [
  // ── Escape / survive ──
  {
    kind: 'escape',
    title: 'WHO ESCAPES|THE FLOODED CELL?',
    setup: 'place prison; water=0.1 rising to 0.9 by the win.',
    lanes: 'Discipline:blue;Obsession:red;Madness:green;Motivation:yellow',
    methods: 'Motivation charges the bars, then sits to rest and goes out; Obsession digs the floor with a pickaxe and never comes up; Madness climbs the pipe and hangs from the ceiling laughing; Discipline tests every bar, one moves, pulls it a little more every row.',
    turn: 'The bar Discipline worked on all along gives (break=, win=) while the water is at the ceiling.',
    card: 'Motivation starts it. *Discipline* gets you out.',
  },
  {
    kind: 'escape',
    title: 'WHO SURVIVES|THE FALLING ELEVATOR?',
    setup: 'place elevator; floor=40 counting down to 0; alarm on.',
    lanes: 'Fear:purple;Motivation:orange;Ego:cyan;Discipline:blue',
    methods: 'Fear hits every button, then freezes on the floor; Motivation plans to jump right before it hits; Ego films it on his phone; Discipline climbs the rail to the hatch, it is stuck, hits it again and again.',
    turn: 'The hatch gives on floor 4 (open=), Discipline climbs out (win=) before 0; the impact takes the rest (out=).',
    card: 'Jumping once is a plan. *Climbing* is a habit.',
  },
  {
    kind: 'escape',
    title: 'WHO ESCAPES|THE ESCAPE ROOM?',
    setup: 'place escape; timer=1:00 counting down.',
    lanes: 'Genius:gold;Ego:cyan;Laziness:white;Patience:teal',
    methods: 'Genius solves three puzzles in his head and runs out of time thinking; Ego kicks the door until it hurts; Laziness naps on the desk; Patience reads every clue on the shelf one by one and types the code.',
    turn: 'The keypad goes green for Patience (open=, win=) with 3 seconds left; Genius was one step away.',
    card: 'Smart is fast. *Patient* is first.',
  },
  {
    kind: 'escape',
    title: 'WHO ESCAPES|THE BURNING FLOOR?',
    setup: 'place fire; fire=0.15 rising to 0.8; alarm; blackout for one row in the middle.',
    lanes: 'Fear:purple;Ego:cyan;Motivation:orange;Focus:green',
    methods: 'Fear hides behind the lockers; Ego goes back for his bag; Motivation runs fast, the wrong way, into the smoke; Focus drops low and crawls along the floor to the exit.',
    turn: 'In the blackout only Focus keeps moving; the exit opens (open=, win=).',
    card: 'Stay *low*. Keep moving.',
  },
  {
    kind: 'escape',
    title: 'WHO ESCAPES|THE CLOSING WALLS?',
    setup: 'place lab with a marked way out (places: lab2 = tile: locker 0.14, desk 0.4, vent! 0.55, panel 0.8); walls=0.1 rising to 0.7.',
    lanes: 'Rage:red;Fear:purple;Doubt:white;Focus:green',
    methods: 'Rage punches the walls; Fear curls up in the middle; Doubt reaches for the vent, stops, steps back, reaches again; Focus stacks the crate under the vent and climbs.',
    turn: 'Doubt saw the way out first and never took it; Focus is gone through the vent (open=, win=).',
    card: 'Doubt sees the door. *Focus* walks through it.',
  },
  {
    kind: 'escape',
    title: 'WHO CLIMBS OUT|OF THE SAND PIT?',
    setup: 'place pit; sand=0.1 rising to 0.75.',
    lanes: 'Panic:red;Ego:cyan;Hunger:orange;Patience:teal',
    methods: 'Panic thrashes and sinks faster; Ego shouts for someone to come; Hunger digs with both hands; Patience moves slowly to the rope and climbs a little every row.',
    turn: 'Patience reaches the hatch (open=, win=) while the others are buried to the chest (out=).',
    card: 'Thrashing sinks you. *Slow* gets you out.',
  },
  {
    kind: 'escape',
    title: 'WHO SURVIVES|THE SPIKE CEILING?',
    setup: 'place escape; ceiling=0.1 coming down to 0.7; timer=0:30.',
    lanes: 'Comfort:pink;Obsession:red;Motivation:yellow;Discipline:blue',
    methods: 'Comfort lies down and waits; Obsession pushes up against the ceiling with everything; Motivation searches the room in a rush; Discipline tries the keypad code by code, in order.',
    turn: 'Obsession holds it up just long enough; Discipline\'s code opens the door (open=, win=), Obsession collapses (out=).',
    card: 'Pushing buys time. *Systems* buy the way out.',
  },
  {
    kind: 'escape',
    title: 'WHO ESCAPES|THE SINKING CAR?',
    setup: 'place car; water=0.1 rising to 0.9.',
    lanes: 'Panic:red;Ego:cyan;Fear:purple;Calm:teal',
    methods: 'Panic pulls the door handle over and over; Ego calls for help on his phone; Fear freezes in the seat; Calm takes a breath, waits for the right moment and goes for the window.',
    turn: 'Calm breaks the window (break=, win=) and swims out; the door never opened.',
    card: 'Panic pulls harder. *Calm* finds another way.',
  },
  // ── Last / endurance ──
  {
    kind: 'last',
    title: 'WHO LASTS|365 DAYS?',
    setup: 'place gym; day=1 rising row by row (1, 3, 12, 40, 90, 180, 300, 365).',
    lanes: 'Motivation:yellow;Obsession:red;Ego:cyan;Discipline:blue',
    methods: 'Motivation trains like crazy for 3 days, then lies on the bench and goes out on day 12; Obsession lifts twice a day until he is injured on day 90 (out=); Ego flexes in the mirror and quits when nobody is watching; Discipline does the same push-ups every day.',
    turn: 'Day 365: only Discipline is still training, and now he flexes (win=).',
    card: 'Motivation gets you to day 3. *Discipline* gets you to 365.',
  },
  {
    kind: 'last',
    title: 'WHO STAYS IN|THE ICE BATH LONGEST?',
    setup: 'place icebath (the tub is at 0.5: jump>0.5 in, sit/shiver/meditate in it, run>0.95 out); cold on; timer=+0:00 counting up, jump it for the lanes still in (a.timer=+2:00).',
    lanes: 'Ego:cyan;Motivation:orange;Obsession:red;Patience:teal',
    methods: 'Ego jumps in first and shivers hardest; Motivation sits in, screams, climbs out; Obsession stays in way too long and has to be pulled out (out=); Patience sits still and breathes slowly (meditate).',
    turn: 'The one who looked calmest from the start is the last one in (win=).',
    card: '*Breathe* first. Then hold on.',
  },
  {
    kind: 'last',
    title: 'WHO HANGS|THE LONGEST?',
    setup: 'place pullup; every lane hangs from the bar (hang>0.5); timer=+0:00 counting up, jump it for the lanes still on (a.timer=+1:30); off the bar = fall, then out=.',
    lanes: 'Rage:red;Fear:purple;Ego:cyan;Consistency:green',
    methods: 'Rage jumps up and swings angrily, burns out first; Fear lets go to check the floor is there; Ego hangs one-handed for the camera and drops; Consistency hangs still, grip trained every day.',
    turn: 'Consistency drops a hand, shakes it out, grips again, and is still there at the end (win=).',
    card: 'Strength shows off. *Consistency* hangs on.',
  },
  {
    kind: 'last',
    title: 'WHO SURVIVES|THE STORM AT SEA?',
    setup: 'place storm (each lane is a boat at 0.45: row>0.45 puts the figure in it); waves=0.1 rising to 0.9; rain; out= sinks that boat.',
    lanes: 'Motivation:yellow;Fear:purple;Ego:cyan;Patience:teal',
    methods: 'Motivation rows as hard as he can and is exhausted by the big waves; Fear just bails and freezes; Ego stands up in the boat to film the storm; Patience rows only between the waves.',
    turn: 'Ego\'s boat flips (out=), Motivation sinks tired (out=); Patience is still afloat when the storm ends (win=).',
    card: 'Fight the waves and you tire. *Ride* them.',
  },
  {
    kind: 'last',
    title: 'WHO STUDIES|ALL NIGHT?',
    setup: 'place bedroom; timer=+0:00 or day=; blackout for the late rows.',
    lanes: 'Distraction:pink;Comfort:white;Motivation:yellow;Focus:green',
    methods: 'Distraction picks up the phone "for one second"; Comfort lies on the bed and sleeps; Motivation reads fast for 10 minutes and quits; Focus reads, stands, stretches, reads.',
    turn: 'Focus is the only light left on at 4 AM (win=).',
    card: 'You don\'t need more time. You need *fewer* tabs.',
  },
  {
    kind: 'last',
    title: 'WHO MAKES IT|ACROSS THE DESERT?',
    setup: 'place desert; day=1 rising; one row with blackout as night; props bottle.',
    lanes: 'Motivation:yellow;Ego:cyan;Fear:purple;Patience:teal',
    methods: 'Motivation runs through the midday sun and collapses; Ego drinks all his water on day 1; Fear sits and waits for rescue; Patience walks only at night and rests in the shade by day.',
    turn: 'On day 5 Patience is the only one walking (win=).',
    card: 'Speed is great. *Pace* is better.',
  },
  // ── Master: the same job ──
  {
    kind: 'master',
    title: 'SAME STONE.|WHO MAKES IT PERFECTLY ROUND?',
    setup: 'place quarry (the stone is at 0.56; stand at 0.41 to work it: hammer>0.41); work= per lane (b.work=0.3), day= climbs; break=b cracks an over-worked stone; hammer prop each.',
    lanes: 'Motivation:yellow;Obsession:red;Genius:gold;Discipline:blue',
    methods: 'Motivation hammers fast and stops when it gets boring (work stuck at 0.3, out=); Obsession hammers day and night and breaks the stone (out=); Genius plans the perfect strike and never starts; Discipline taps a little every row.',
    turn: 'Discipline\'s stone is round and glowing (work=1, win=) while Genius is still thinking.',
    card: 'Big hits crack it. *Small* ones shape it.',
  },
  {
    kind: 'master',
    title: 'SAME BRICKS.|WHO BUILDS THE TALLEST TOWER?',
    setup: 'place site (the tower is at 0.6, crates at 0.15): carry>0.15 and carry>0.5 fetch bricks, work= per lane is each lane\'s tower height, day= climbs.',
    lanes: 'Motivation:yellow;Ego:cyan;Laziness:white;Consistency:green',
    methods: 'Motivation carries ten at a time and gives up halfway; Ego builds fast and stops to admire it; Laziness sits on the bricks; Consistency carries one at a time, every row.',
    turn: 'Consistency\'s tower is the tallest and gets the flag (work=1, win=).',
    card: 'One brick a day is still a *tower*.',
  },
  {
    kind: 'master',
    title: 'WHO HAS|THE MOST AURA?',
    setup: 'place gym; day= climbs (1, 30, 90, 180, 365); the flex act shows the aura, so only the winner flexes at the end.',
    lanes: 'Ego:cyan;Rage:red;Comfort:pink;Discipline:blue',
    methods: 'Ego flexes from row 1 and never trains; Rage punches the bag and breaks his hand (out=); Comfort skips every session; Discipline trains quietly, then flexes once at the end.',
    turn: 'The one who flexed last has the biggest aura (flex, win=).',
    card: 'Aura is not *shown*. It is built.',
  },
  {
    kind: 'master',
    title: 'SAME ROPE.|WHO REACHES THE TOP?',
    setup: 'place pit (the rope hangs at 0.62, the hatch above 0.5): climb>0.62^0.3, ^0.5 ... up to ^1, then open= and win= takes the winner out through the hatch; sliding back = a lower ^.',
    lanes: 'Motivation:yellow;Fear:purple;Ego:cyan;Patience:teal',
    methods: 'Motivation races up halfway and slides back down; Fear looks down and freezes; Ego climbs with one hand for the camera and falls; Patience climbs a bit, rests, climbs.',
    turn: 'Patience reaches the hatch (open=, win=) and pulls himself out.',
    card: 'It is not how fast. It is *not letting go*.',
  },
  // ── Race ──
  {
    kind: 'race',
    title: '4 MINDSETS.|ONE RACE. WHO WINS?',
    setup: 'layout race; place track; dist= per lane, rising row by row.',
    lanes: 'Motivation:yellow;Ego:cyan;Fear:purple;Discipline:blue',
    methods: 'Motivation sprints out first and leads (a.dist ahead), then collapses at 0.6 (out=); Ego keeps looking back at the others and trips on a hurdle; Fear stops at the first hurdle; Discipline runs the same pace the whole way.',
    turn: 'Discipline passes Motivation lying on the track and crosses the finish (dist=1, win=).',
    card: 'Fast starts fade. *Steady* finishes.',
  },
  {
    kind: 'race',
    title: 'WHO FINISHES|THE NIGHT MARATHON?',
    setup: 'layout race; place trail; timer=+0:00; dist= per lane.',
    lanes: 'Hype:orange;Doubt:white;Obsession:red;Patience:teal',
    methods: 'Hype sprints the first mile and walks the rest; Doubt stops to check if it is worth it; Obsession runs through the pain and finishes on his knees (out= right after the line); Patience walks the hills and runs the flats.',
    turn: 'Patience finishes upright (win=); Obsession finished first but cannot stand.',
    card: 'Finishing is not enough. *Finish standing*.',
  },
  {
    kind: 'race',
    title: 'WHO WINS|THE HURDLES?',
    setup: 'layout race; place track; dist= per lane; jump at the hurdles (0.3, 0.55, 0.8).',
    lanes: 'Fear:purple;Doubt:white;Ego:cyan;Practice:green',
    methods: 'Fear stops at every hurdle; Doubt slows before each one and knocks it; Ego jumps too early showing off and falls; Practice hits every hurdle in stride.',
    turn: 'Practice is the only one who jumped them all (win=).',
    card: 'Talent jumps once. *Practice* jumps every time.',
  },
  {
    kind: 'race',
    title: 'WHO CROSSES|THE DUNES FIRST?',
    setup: 'layout race; place dunes; day or timer; dist= per lane.',
    lanes: 'Rush:orange;Comfort:pink;Ego:cyan;Consistency:green',
    methods: 'Rush runs in the heat and stops dead; Comfort keeps sitting under every cactus; Ego takes the "shortcut" and gets lost; Consistency walks the same pace all day.',
    turn: 'Consistency arrives alone (win=).',
    card: 'Slow is smooth. Smooth is *far*.',
  },
  // ── Fight ──
  {
    kind: 'fight',
    title: '4 MINDSETS VS|THE FINAL BOSS (1 HP)?',
    setup: 'place arena; foes boss in every lane (boss:FINAL BOSS;boss:FINAL BOSS;boss:FINAL BOSS;boss:FINAL BOSS); deaths= counters rising; foehp=0.01 by the end for the winner.',
    lanes: 'Motivation:yellow;Rage:red;Fear:purple;Discipline:blue',
    methods: 'Motivation dies 12 times and quits (out=); Rage spams attacks and dies 300 times; Fear never walks in; Discipline dies 97 times, watching the pattern every time.',
    turn: 'Attempt 98: Discipline dodges, punches once, the boss goes down (ko=, win=).',
    card: 'Every death was a *lesson*.',
  },
  {
    kind: 'fight',
    title: 'WHO WINS|THE MINDSET TOURNAMENT?',
    setup: 'place ring; foes are other mindsets (Ego:cyan;Laziness:white;Fear:purple); foehp= drops per lane; hp= hearts for each lane.',
    lanes: 'Discipline:blue;Motivation:yellow;Obsession:red',
    methods: 'Discipline guards and counters Ego; Motivation wins round one against Laziness, then gasses out; Obsession throws everything at Fear and wins ugly.',
    turn: 'Ego knocks himself out showing off (ko=a); Motivation loses on hearts (out=b); the final is Discipline, cool, untouched (win=a).',
    card: 'Hype wins *rounds*. Discipline wins fights.',
  },
  {
    kind: 'fight',
    title: 'WHO BEATS|THEIR OWN SHADOW?',
    setup: 'place dark; foes "shadow;shadow;shadow;shadow" (the shadow copies whatever its lane does); foehp= drops when a hit lands.',
    lanes: 'Rage:red;Discipline:blue;Ego:cyan;Madness:green',
    methods: 'Rage punches harder, the shadow punches harder; Discipline repeats the same combo, the shadow blocks it; Ego poses, the shadow poses; Madness does something new every row (sits, dances, meditates).',
    turn: 'The shadow cannot copy what Madness has never done: it falls (ko=, win=).',
    card: 'You cannot beat your habits by *fighting* them. You change them.',
  },
  {
    kind: 'fight',
    title: 'WHO BEATS|THE GIANT?',
    setup: 'place arena; foes boss in every lane; hp=3 hearts each; foehp= drops.',
    lanes: 'Ego:cyan;Fear:purple;Rage:red;Patience:teal',
    methods: 'Ego charges straight in (-1 HP, out=); Fear runs in circles; Rage hits the armour until his hands break; Patience waits for the giant to swing and strikes after.',
    turn: 'Patience lands three clean hits after three misses by the giant (ko=, win=).',
    card: 'Let them *swing*. Then move.',
  },
];

export const MIND_KINDS: MindKind[] = ['escape', 'last', 'master', 'race', 'fight'];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The nth scenario for this install: kinds take turns, each kind's list starts where the install's salt puts it,
 *  and titles already made are skipped (made = the title fields of the account's mindsets reels). */
export function dealMindScene(n: number, salt: string, made: string[]): MindScene {
  const done = new Set(made.map((t) => t.trim().toUpperCase()));
  const kinds = MIND_KINDS;
  for (let tries = 0; tries < MIND_SCENES.length * 2; tries++) {
    const k = n + tries;
    const kind = kinds[k % kinds.length];
    const list = MIND_SCENES.filter((s) => s.kind === kind);
    const pick = list[(Math.floor(k / kinds.length) + (hash(`${salt}|${kind}`) % list.length)) % list.length];
    if (!done.has(pick.title.toUpperCase())) return pick;
  }
  return MIND_SCENES[n % MIND_SCENES.length];
}

export function mindSceneText(s: MindScene, made: string[]): string {
  return (
    `THIS REEL'S SCENARIO (dealt by the hub; use it unless the user asked for something else, and write it in your own rows): ` +
    `kind ${s.kind}. Title "${s.title}". Setup: ${s.setup} Lanes: "${s.lanes}". What each does: ${s.methods} The turn: ${s.turn} Card: "${s.card}". ` +
    `Make every mindset's method readable at a glance (its act, its props, where it goes), raise the clock every row, and let the loser lose a row or two before the win.` +
    (made.length ? ` Already made on this install (do not repeat): ${made.slice(0, 15).join(' / ')}.` : '')
  );
}
