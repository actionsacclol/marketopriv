// Stickman mindsets: 2-4 glowing stick figures, each a mindset (Motivation, Discipline, Obsession, Madness, Fear,
// Ego...) in its own lane and its own neon colour, all facing the same deadly place or the same challenge at once.
// The lanes are stacked under a title ("WHO ESCAPES / PRISON?"); every line shows what each mindset does, the
// danger rises (water, fire, a falling floor count, a timer), some quit and turn grey, one gets out.
// Drawing lives in src/render/presets/mind.ts.
//
// A row: seconds | caption | acts | big word | props | say | flags
//   acts  = one act per lane in lane order, "climb/swim/sad/run"; one act = every lane does it.
//           act>0.8 = go there across the lane (0 = the left wall, 1 = the right wall);
//           act^0.7 = go up to that height (0 = the floor, 1 = the ceiling): climbing, floating, hanging.
//   props = things a lane's figure holds or uses: "a:key; c:rope" (no letter = every lane).

export const MIND_ACTS = [
  'idle', 'walk', 'run', 'sprint', 'pace', 'climb', 'swim', 'float', 'jump', 'hang', 'crawl', 'dig', 'punch', 'kick', 'fight',
  'push', 'pull', 'lift', 'carry', 'knock', 'type', 'read', 'think', 'search', 'panic', 'scream', 'shiver', 'pray', 'meditate',
  'pushup', 'sit', 'sad', 'cry', 'lie', 'sleep', 'fall', 'cheer', 'point', 'wave', 'phone', 'dodge', 'stand',
  'row', 'hammer', 'guard', 'hit', 'flex',
] as const;
export type MindAct = (typeof MIND_ACTS)[number];
export const isMindAct = (v: string): v is MindAct => (MIND_ACTS as readonly string[]).includes(v);

/** What a wall, floor and light look like (the first word of a place). */
export const MIND_WALLS = ['brick', 'concrete', 'metal', 'tile', 'wood', 'rock', 'wallpaper', 'glass', 'sky', 'night', 'sand', 'sea', 'ice', 'car', 'track', 'dark'] as const;
export type MindWall = (typeof MIND_WALLS)[number];

/** Things that stand in a place (name, then where across the lane, 0-1). Exits open with open=. */
export const MIND_PIECES = [
  'bars', 'door', 'hatch', 'window', 'vent', 'ladder', 'pipe', 'chain', 'bed', 'toilet', 'sink', 'desk', 'chair', 'shelf', 'clock',
  'keypad', 'lamp', 'crate', 'barrel', 'rope', 'tree', 'cactus', 'rock', 'raft', 'bench', 'rack', 'mirror', 'poster', 'board',
  'locker', 'painting', 'torch', 'exit', 'stairs', 'panel', 'seat', 'wheel', 'boss', 'ropes', 'crowd', 'tv', 'plant', 'skyline', 'sun', 'moon', 'fin', 'rail', 'display',
  'hurdle', 'finish', 'stone', 'tower', 'tub', 'bar', 'boat',
] as const;
export type MindPiece = (typeof MIND_PIECES)[number];
/** The pieces a figure can get out through, most likely first: open=/break= act on the place's piece marked with ! (vent! 0.5), else the first of these it has. */
export const MIND_EXITS: MindPiece[] = ['hatch', 'exit', 'door', 'bars', 'ladder', 'stairs', 'vent', 'window', 'raft'];

/** Ready places: a wall and its pieces. A reel can make its own in the places field. */
export const MIND_PLACES: Record<string, string> = {
  prison: 'brick: bed 0.14, toilet 0.32, window 0.52, pipe 0.66, bars 0.9',
  elevator: 'metal: panel 0.18, rail 0.5, hatch 0.5, door 0.5, display 0.5, lamp 0.8',
  escape: 'wallpaper: shelf 0.12, painting 0.34, clock 0.55, desk 0.7, keypad 0.84, door 0.92',
  car: 'car: seat 0.25, wheel 0.42, seat 0.62, window 0.82',
  office: 'glass: desk 0.22, chair 0.3, plant 0.5, desk 0.66, exit 0.92',
  fire: 'concrete: desk 0.2, locker 0.45, window 0.62, exit 0.9',
  cave: 'rock: torch 0.2, chain 0.45, crate 0.62, vent 0.9',
  pit: 'rock: chain 0.3, rope 0.62, hatch 0.5',
  desert: 'sand: sun 0.75, cactus 0.2, rock 0.48, cactus 0.85',
  ocean: 'sea: raft 0.45, fin 0.8, sun 0.25',
  gym: 'concrete: rack 0.16, mirror 0.4, bench 0.58, poster 0.8',
  ring: 'dark: crowd 0.5, ropes 0.5',
  arena: 'rock: torch 0.1, torch 0.94',
  bedroom: 'wallpaper: bed 0.18, window 0.45, desk 0.7, lamp 0.78, door 0.92',
  exam: 'wallpaper: board 0.5, clock 0.82, desk 0.3, desk 0.65',
  roof: 'night: skyline 0.5, moon 0.8, hatch 0.12, ladder 0.94',
  lab: 'tile: locker 0.14, desk 0.4, panel 0.62, door 0.88',
  ice: 'ice: rock 0.2, tree 0.7, sun 0.4',
  // Race courses (layout race: pieces sit along the whole course, 0 = the start, 1 = the finish line).
  track: 'track: hurdle 0.3, hurdle 0.55, hurdle 0.8',
  trail: 'night: rock 0.25, tree 0.4, rock 0.6, tree 0.85, moon 0.7',
  dunes: 'sand: cactus 0.2, rock 0.45, cactus 0.7, sun 0.5',
  // Mastery: the work piece grows with work= (a stone rounds off, a tower goes up).
  quarry: 'rock: torch 0.12, stone 0.56, crate 0.88',
  workshop: 'wood: shelf 0.12, lamp 0.45, stone 0.56',
  site: 'sky: crate 0.15, tower 0.6, sun 0.85',
  // Endurance.
  icebath: 'ice: tub 0.5, tree 0.85, moon 0.2',
  pullup: 'concrete: bar 0.5, poster 0.82, lamp 0.5',
  storm: 'sea: boat 0.45, moon 0.8',
};
export const MIND_PLACE_NAMES = Object.keys(MIND_PLACES);

/** Neon colours for the lanes. */
export const MIND_COLORS: Record<string, string> = {
  green: '#3BFF6E', red: '#FF3B52', blue: '#3D8BFF', yellow: '#FFD23D', purple: '#B45CFF', orange: '#FF8A2B',
  cyan: '#2EE6FF', pink: '#FF5FC8', white: '#F2F2F2', lime: '#B6FF3B', gold: '#FFB800', teal: '#22D3A6',
};

/** Things a figure can hold or use (props column). */
export const MIND_PROPS = ['key', 'rope', 'phone', 'book', 'dumbbell', 'pickaxe', 'hammer', 'torch', 'food', 'bottle', 'map', 'sword', 'shield', 'crowbar', 'plank', 'flag', 'lighter', 'bag', 'coin', 'trophy'] as const;
export type MindProp = (typeof MIND_PROPS)[number];

export interface MindLane {
  name: string;
  color: string;
}

/** The lanes field: "Madness:green;Obsession:red;Discipline:blue;Motivation:yellow" (2-4; a #hex works too). */
export function mindLanes(raw: string): MindLane[] {
  const order = ['blue', 'yellow', 'red', 'green'];
  const out = raw
    .split(';')
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 4)
    .map((x, k) => {
      const [n, c] = x.split(':').map((y) => y.trim());
      const col = (c ?? '').toLowerCase();
      return { name: n || `Mind ${k + 1}`, color: MIND_COLORS[col] ?? (/^#[0-9a-f]{6}$/i.test(col) ? col : MIND_COLORS[order[k % 4]]) };
    });
  return out.length ? out : [{ name: 'Motivation', color: MIND_COLORS.yellow }, { name: 'Discipline', color: MIND_COLORS.blue }];
}

/** A lane's opponent: another mindset (a figure in its colour), a boss (a horned monster), or the figure's own shadow. */
export interface MindFoe {
  kind: 'figure' | 'boss' | 'shadow';
  name: string;
  color: string;
}

/** The foes field, one per lane like the lanes field: "Ego:cyan;boss;;shadow" ("" or - = none; boss:FINAL BOSS names it). */
export function mindFoes(raw: string, n: number): Array<MindFoe | null> {
  const parts = raw.split(';').map((x) => x.trim());
  return Array.from({ length: n }, (_, k) => {
    const p = parts[k] ?? '';
    if (!p || p === '-') return null;
    const [a, b = ''] = p.split(':').map((x) => x.trim());
    if (a.toLowerCase() === 'boss') return { kind: 'boss', name: b || 'BOSS', color: '#FF2E3A' };
    if (a.toLowerCase() === 'shadow') return { kind: 'shadow', name: b || 'SHADOW', color: '#2A2D36' };
    const col = b.toLowerCase();
    return { kind: 'figure', name: a, color: MIND_COLORS[col] ?? (/^#[0-9a-f]{6}$/i.test(col) ? col : MIND_COLORS.white) };
  });
}

export interface MindPieceAt {
  kind: MindPiece;
  x: number;
  /** Marked as the way out (bars! 0.9). */
  exit?: boolean;
}
export interface MindPlace {
  wall: MindWall;
  pieces: MindPieceAt[];
}

/** "brick: bed 0.14, bars 0.9" -> a place (unknown words are dropped). */
export function mindPlace(def: string): MindPlace {
  const [w, rest = ''] = def.includes(':') ? [def.slice(0, def.indexOf(':')), def.slice(def.indexOf(':') + 1)] : [def, ''];
  const wall = (MIND_WALLS as readonly string[]).includes(w.trim().toLowerCase()) ? (w.trim().toLowerCase() as MindWall) : 'concrete';
  const pieces: MindPieceAt[] = [];
  for (const part of rest.split(',')) {
    const m = /^\s*([a-z]+)(!)?\s*(-?\d*\.?\d+)?\s*$/i.exec(part);
    if (!m || !(MIND_PIECES as readonly string[]).includes(m[1].toLowerCase())) continue;
    pieces.push({ kind: m[1].toLowerCase() as MindPiece, x: Math.min(1, Math.max(0, m[3] !== undefined ? Number(m[3]) : 0.5)), ...(m[2] ? { exit: true } : {}) });
  }
  return { wall, pieces };
}

/** The places field: one per line, "cell = brick: bed 0.2, bars 0.9" (then set=cell). */
export function mindMadePlaces(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\n|;(?=\s*[a-z][a-z0-9]*\s*=)/i)) {
    const m = /^\s*([a-z][a-z0-9]{0,15})\s*=\s*(.+)$/i.exec(line);
    if (m) out[m[1].toLowerCase()] = m[2].trim();
  }
  return out;
}

export interface MindActAt {
  act: MindAct;
  /** What the lane's foe does ("punch:guard"), null = it reacts by itself. */
  foe: MindAct | null;
  /** Where it goes across the lane (0-1), null = stays. */
  to: number | null;
  /** The height it goes up to (0-1), null = stays. */
  up: number | null;
}

/** The acts column: "climb^0.7/swim/sad/run>0.9", or one act for every lane. */
export function mindActs(raw: string, n: number): MindActAt[] {
  const parts = raw.split('/').map((x) => x.trim().toLowerCase());
  const one = (raw: string): MindActAt => {
    const [s, f = ''] = raw.split(':').map((x) => x.trim());
    const m = /^([a-z]+)?\s*(?:>\s*(\d*\.?\d+))?\s*(?:\^\s*(\d*\.?\d+))?$/.exec(s);
    const act = m && m[1] && isMindAct(m[1]) ? m[1] : 'idle';
    const foe = isMindAct(f) ? f : null;
    return { act, foe, to: m && m[2] !== undefined ? Math.min(1.3, Number(m[2])) : null, up: m && m[3] !== undefined ? Math.min(1, Number(m[3])) : null };
  };
  return Array.from({ length: n }, (_, k) => one(parts.length === 1 ? parts[0] : (parts[k] ?? 'idle')));
}

/** The props column: "a:key; c:rope", no letter = every lane. */
export function mindProps(raw: string, n: number): MindProp[][] {
  const out: MindProp[][] = Array.from({ length: n }, () => []);
  for (const part of raw.split(';')) {
    const m = /^\s*(?:([abcd])\s*:\s*)?([a-z]+)\s*$/i.exec(part);
    if (!m || !(MIND_PROPS as readonly string[]).includes(m[2].toLowerCase())) continue;
    const kind = m[2].toLowerCase() as MindProp;
    if (m[1]) {
      const k = 'abcd'.indexOf(m[1].toLowerCase());
      if (k < n) out[k].push(kind);
    } else for (const l of out) l.push(kind);
  }
  return out;
}

/** Levels a lane can have (0-1): rising water, fire, gas, sand, the spiked ceiling coming down, the walls closing in;
 *  dist = how far along the race course, work = how far the work piece is done, waves = the storm, foehp = the foe's health bar. */
export const MIND_LEVELS = ['water', 'fire', 'gas', 'sand', 'ceiling', 'walls', 'dist', 'work', 'waves', 'foehp'] as const;
export type MindLevel = (typeof MIND_LEVELS)[number];
/** On/off conditions: lights out, freezing cold, a red alarm light, rain, the ground shaking. */
export const MIND_SWITCHES = ['blackout', 'cold', 'alarm', 'rain', 'quake'] as const;
export type MindSwitch = (typeof MIND_SWITCHES)[number];

/** A lane's state at a row: what every flag so far has set for it. */
export interface MindState {
  levels: Record<MindLevel, number>;
  switches: Record<MindSwitch, boolean>;
  floor: number | null;
  /** Seconds on the clock when it was set, the reel time it was set at, and whether it counts up (timer=+0:00). */
  timer: { left: number; at: number; up: boolean } | null;
  deaths: number | null;
  /** The lane's foe is knocked out (ko=). */
  ko: boolean;
  koAt: number;
  hp: number | null;
  day: number | null;
  out: boolean;
  win: boolean;
  open: boolean;
  broke: boolean;
  /** The row the lane went out / won / opened at (-1 = not). */
  outAt: number;
  winAt: number;
  openAt: number;
}

const LANE_FLAG = '(?:[abcd]\\.)?';
const LETTERS = '[abcd]{1,4}';
export const MIND_FLAG = new RegExp(
  `^(?:${LANE_FLAG}(?:${MIND_LEVELS.join('|')})=(?:0|1|0?\\.\\d+)|${LANE_FLAG}(?:no)?(?:${MIND_SWITCHES.join('|')})|${LANE_FLAG}floor=-?\\d{1,4}|${LANE_FLAG}timer=\\+?\\d{1,2}:\\d{2}|${LANE_FLAG}hp=\\d{1,2}|${LANE_FLAG}day=\\d{1,4}|${LANE_FLAG}deaths=\\d{1,5}|` +
    `(?:out|win|open|break|back|ko)=${LETTERS}|cam=(?:all|[abcd])|at=[abcd]|card|set=[a-z][a-z0-9]{0,15})$`,
);

const blank = (): MindState => ({
  levels: { water: 0, fire: 0, gas: 0, sand: 0, ceiling: 0, walls: 0, dist: 0, work: 0, waves: 0, foehp: 1 },
  switches: { blackout: false, cold: false, alarm: false, rain: false, quake: false },
  floor: null,
  timer: null,
  hp: null,
  day: null,
  deaths: null,
  ko: false,
  koAt: -1,
  out: false,
  win: false,
  open: false,
  broke: false,
  outAt: -1,
  winAt: -1,
  openAt: -1,
});

/** Every lane's state at every row (rows' flags in order; starts are the rows' reel times). */
export function mindStates(rowTags: string[][], starts: number[], n: number): MindState[][] {
  const cur = Array.from({ length: n }, blank);
  const out: MindState[][] = [];
  rowTags.forEach((tags, i) => {
    for (const t of tags) {
      const lane = /^([abcd])\./.exec(t);
      const body = lane ? t.slice(2) : t;
      const targets = lane ? ['abcd'.indexOf(lane[1])].filter((k) => k < n) : Array.from({ length: n }, (_, k) => k);
      const [key, val = ''] = body.split('=');
      const letters = (): number[] => [...val].map((c) => 'abcd'.indexOf(c)).filter((k) => k >= 0 && k < n);
      if ((MIND_LEVELS as readonly string[]).includes(key)) for (const k of targets) cur[k].levels[key as MindLevel] = Math.min(1, Math.max(0, Number(val) || 0));
      else if ((MIND_SWITCHES as readonly string[]).includes(key)) for (const k of targets) cur[k].switches[key as MindSwitch] = true;
      else if (key.startsWith('no') && (MIND_SWITCHES as readonly string[]).includes(key.slice(2))) for (const k of targets) cur[k].switches[key.slice(2) as MindSwitch] = false;
      else if (key === 'floor') for (const k of targets) cur[k].floor = Number(val);
      else if (key === 'timer') {
        const [m, s] = val.replace('+', '').split(':').map(Number);
        for (const k of targets) cur[k].timer = { left: m * 60 + s, at: starts[i], up: val.startsWith('+') };
      } else if (key === 'hp') for (const k of targets) cur[k].hp = Number(val);
      else if (key === 'day') for (const k of targets) cur[k].day = Number(val);
      else if (key === 'deaths') for (const k of targets) cur[k].deaths = Number(val);
      else if (key === 'ko') {
        for (const k of letters()) if (!cur[k].ko) Object.assign(cur[k], { ko: true, koAt: i });
      }
      else if (key === 'out') {
        for (const k of letters()) if (!cur[k].out) Object.assign(cur[k], { out: true, outAt: i, win: false });
      }
      else if (key === 'back') for (const k of letters()) Object.assign(cur[k], { out: false, outAt: -1 });
      else if (key === 'win') {
        for (const k of letters()) if (!cur[k].win) Object.assign(cur[k], { win: true, winAt: i, out: false });
      } else if (key === 'open') {
        for (const k of letters()) if (!cur[k].open) Object.assign(cur[k], { open: true, openAt: i });
      } else if (key === 'break') {
        for (const k of letters()) if (!cur[k].open) Object.assign(cur[k], { open: true, broke: true, openAt: i });
      }
    }
    out.push(cur.map((s) => ({ ...s, levels: { ...s.levels }, switches: { ...s.switches }, timer: s.timer ? { ...s.timer } : null })));
  });
  return out;
}

/** The place a row is in: the latest set= so far, else the reel's place field. */
export function mindPlaceAt(rowTags: string[][], i: number, start: string): string {
  let p = start;
  for (let k = 0; k <= i && k < rowTags.length; k++) for (const t of rowTags[k]) if (t.startsWith('set=')) p = t.slice(4);
  return p;
}

/** What the hub refuses: the things that make a mindsets reel fall flat. Every one is something viewers notice. */
export function mindProblems(fields: Record<string, unknown>): string[] {
  const rows = String(fields.beats ?? '').split('\n').filter((l) => l.trim());
  const cols = rows.map((r) => r.split('|').map((x) => x.trim()));
  const flags = cols.map((c) => (c[6] ?? '').toLowerCase());
  const n = mindLanes(String(fields.lanes ?? '')).length;
  const probs: string[] = [];
  const title = String(fields.title ?? '');
  if (!title.includes('|') || !/\?\s*$/.test(title)) probs.push('The title is the question, in two parts: "WHO ESCAPES|THE FLOODED CELL?" (white line | coloured line, ending in ?).');
  if (n < 3) probs.push('Give it 3 or 4 lanes: the format is the side-by-side comparison.');
  if (rows.length < 8 || rows.length > 18) probs.push(`${rows.length} rows: write 8-18 (15-35 s).`);
  if (!flags.some((f) => /\bwin=[abcd]/.test(f))) probs.push('Nobody wins: give the payoff row win=<lane> (open= or break= first when it gets out through something).');
  if (!flags.some((f) => /\bout=[abcd]/.test(f))) probs.push('Nobody fails: at least one mindset quits or loses before the end (out=<lane>: it turns grey).');
  if (!flags[flags.length - 1]?.includes('card')) probs.push('End on the lesson: the last row is a card (one line, one *marked* word).');
  const winRow = flags.findIndex((f) => /\bwin=[abcd]/.test(f));
  if (winRow >= 0 && winRow < rows.length * 0.5) probs.push('The win comes too early: hold it for the last third, after the danger peaks.');
  // The clock: something has to move row after row.
  const clock = flags.filter((f) => /(?:^|\s)(?:[abcd]\.)?(?:water|fire|gas|sand|ceiling|walls|dist|work|waves|foehp|floor|timer|day|hp|deaths)=/.test(f)).length;
  if (clock < 3) probs.push('Nothing rises: raise a danger or a counter on at least 3 rows (water=, fire=, floor=, timer=, day=, dist=, work=, foehp=...). The rising clock is the tension.');
  // Lanes that stand still.
  const acts = cols.map((c) => mindActs(c[2] ?? '', n).map((a) => `${a.act}${a.to ?? ''}${a.up ?? ''}`));
  for (let k = 0; k < n; k++) {
    let run = 1;
    for (let i = 1; i < acts.length; i++) {
      if (flags[i].includes('card')) break;
      const outNow = flags.slice(0, i + 1).some((f) => new RegExp(`\\b(?:out|win)=[abcd]*${'abcd'[k]}`).test(f));
      run = acts[i][k] === acts[i - 1][k] && !outNow ? run + 1 : 1;
      if (run > 3) {
        probs.push(`Lane ${'abcd'[k]} does the same thing for ${run} rows (row ${i + 1}): give it a new act, a move (>0.7, ^0.6) or a prop every row or two.`);
        break;
      }
    }
  }
  const long = cols.findIndex((c, i) => !flags[i].includes('card') && (c[1] ?? '').replace(/\*/g, '').split(/\s+/).filter(Boolean).length > 10);
  if (long >= 0) probs.push(`Row ${long + 1}'s caption is long: 10 words at most (the card can be longer).`);
  return probs;
}

export const MIND_HELP =
  'Kinds (pick one per reel; every kind is lanes of mindsets side by side): ESCAPE/SURVIVE (a deadly place, a rising danger, one gets out), LAST (an endurance test: who lasts longest, a counter going up, they drop out one by one), MASTER (the same job, work= shows how far each got: a stone rounding off, a tower going up), RACE (layout race: one course, dist= moves each along it, hurdles, a finish line), FIGHT (foes field: each lane fights a foe, another mindset, a boss or its own shadow; foehp= its health bar, hp= hearts, deaths= tries, ko= knocks the foe out). ' +
  'One row per line: seconds | caption | acts | big word | props | say | flags. Rows of 1.2-2.5 s. caption = the small line on screen (and what the voice reads when the voice is on; say = something else, - = silent). ' +
  `acts = what each lane's figure does, in lane order, "climb/swim/sad/run" (one act = every lane): ${MIND_ACTS.join(', ')}. act>0.8 = it goes across the lane to there (0 = left wall, 1 = right wall), act^0.7 = it goes up to that height (climb up a pipe, float up as water rises, hang from the ceiling); where it ends it stays. A new act every row or two in every lane: the lanes never stand still. ` +
  'big word = a neon word that flashes over a lane (at=b picks the lane; "INSANITY", "-1 HP", "DAY 30"), empty = none. ' +
  `props (; between them, a: b: c: d: = that lane's, no letter = all): ${MIND_PROPS.join(', ')}. ` +
  `Places (set=<place>, or the place field): ${MIND_PLACE_NAMES.join(', ')}, or your own in the places field: "cell = brick: bed 0.2, pipe 0.6, bars 0.9" = a wall (${MIND_WALLS.join(', ')}) and pieces at 0-1 across (${MIND_PIECES.join(', ')}). The way out is the piece marked with ! (vent! 0.5), else the first of ${MIND_EXITS.join(', ')} the place has. Every lane is the same place; what differs is what each mindset does in it. ` +
  `Flags (no letter = every lane; b.water=0.6 = lane b only): ${MIND_LEVELS.map((l) => `${l}=0-1`).join(', ')} (water rising, fire spreading, gas, sand filling, the spiked ceiling coming down, the walls closing in: raise it row by row, the danger is the clock); ${MIND_SWITCHES.join(', ')} (lights out, freezing, red alarm light, rain, the ground shaking; noblackout etc. ends it); floor=38 (a floor counter that rolls when it changes: the falling elevator), timer=0:15 (counts down live; timer=+0:00 counts up: how long they last), hp=3 (hearts), day=12, deaths=97 (tries so far; a counter pops big when its number changes, so step day= and deaths= up row by row); dist=0-1 (race: how far along the course, finish at 1), work=0-1 (mastery: the stone or tower in the place gets done), waves=0-1 (a storm at sea: the boats rock), foehp=0-1 (the foe health bar); ko=b (lane b foe goes down; ko=, out= and break= freeze the picture on the hit, flash and shake it, so put them on the decisive row); acts for a foe after a colon: "punch:guard" (the lane punches, its foe guards); ` +
  'out=ad (those lanes fail: the figure turns grey and slumps, the lane dims), back=a (un-out), open=c (its way out opens and light pours in), break=c (it smashes its way out), win=c (it escaped or won: its lane lights up, the rest dim), cam=b (lane b fills the screen for a moment, cam=all back), at=b (the caption is lane b\'s own line, inside its lane), card (the caption as the big closing card over the dimmed lanes); the effects flash, shake and zoom work too. ';
