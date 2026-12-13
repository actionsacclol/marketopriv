import type { IgAccount, Reel, Site } from './types';
import { compare, type OptionStat } from './lift';
import { linkOn, localDate, sameHandle } from './warmup';

// Best posting time (user, 2026-12-12: "best posting time would help too"). The day is cut into five slots; each
// posted reel falls in the slot of the local hour it went up. The best slot on a platform comes from the account's own
// posts (lift: shared/lift.ts, each post against its account's usual at the same age), else from every account of this
// install, else a starting guess per platform. Posts owed today are held for that slot when a run will be there to post
// them (extra runs, or a scheduled run inside it), and about one day in four the hub tries another slot instead, so the
// test keeps learning. "Any time" (Settings.postTime) turns the holding off.

export type SlotId = 'morning' | 'midday' | 'afternoon' | 'evening' | 'night';
export interface Slot {
  id: SlotId;
  label: string;
  /** Local hours, from (inclusive) to (exclusive). */
  from: number;
  to: number;
}
export const SLOTS: Slot[] = [
  { id: 'morning', label: 'Morning', from: 6, to: 11 },
  { id: 'midday', label: 'Midday', from: 11, to: 15 },
  { id: 'afternoon', label: 'Afternoon', from: 15, to: 18 },
  { id: 'evening', label: 'Evening', from: 18, to: 21 },
  { id: 'night', label: 'Night', from: 21, to: 24 },
];
export const SLOT_IDS = SLOTS.map((s) => s.id);
export const slotById = (id: string): Slot | undefined => SLOTS.find((s) => s.id === id);

/**
 * Starting guesses before an account has numbers of its own: the windows most published posting-time studies agree
 * on for short video and posts on each platform (people off work and on their phones). Replaced as soon as the
 * account's (or this install's) own posts show a leader.
 */
export const SLOT_GUESS: Record<Site, SlotId> = {
  instagram: 'evening',
  tiktok: 'evening',
  youtube: 'afternoon',
  x: 'morning',
  facebook: 'midday',
  threads: 'morning',
  pinterest: 'night',
  discord: 'evening',
};

/** The slot a time falls in ('' between midnight and 6:00: those posts are left out of the test). */
export function slotOf(t: number | string | undefined): SlotId | '' {
  const ms = typeof t === 'string' ? Date.parse(t) : t ?? NaN;
  if (!Number.isFinite(ms)) return '';
  const h = new Date(ms).getHours();
  return SLOTS.find((s) => h >= s.from && h < s.to)?.id ?? '';
}

const slotOfReel = (site: Site) => (r: Reel): string => slotOf(linkOn(r, site)?.at);

export type TimeSource = 'account' | 'all' | 'guess';
export interface BestTime {
  slot: Slot;
  source: TimeSource;
  /** The slot's lift when it was measured. */
  lift: number | null;
  /** Every slot's numbers on the platform (for this account when it has a leader, else every account). */
  stats: OptionStat[];
}

const mineOn = (reels: Reel[], handle: string): Reel[] => reels.filter((r) => r.postedBy && sameHandle(r.postedBy, handle));

/** The best slot for an account on a platform: its own leader, else this install's, else the starting guess. */
export function bestTime(reels: Reel[], site: Site, handle?: string): BestTime {
  const posted = reels.filter((r) => linkOn(r, site));
  if (handle) {
    const own = compare(SLOT_IDS, mineOn(posted, handle), site, slotOfReel(site));
    if (own.leader) return { slot: slotById(own.leader)!, source: 'account', lift: own.stats.find((x) => x.id === own.leader)?.lift ?? null, stats: own.stats };
  }
  const all = compare(SLOT_IDS, posted, site, slotOfReel(site));
  if (all.leader) return { slot: slotById(all.leader)!, source: 'all', lift: all.stats.find((x) => x.id === all.leader)?.lift ?? null, stats: all.stats };
  return { slot: slotById(SLOT_GUESS[site] ?? 'evening')!, source: 'guess', lift: null, stats: all.stats };
}

/** A stable number for a key (FNV-1a). */
function hashKey(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface TimePlan {
  /** The slot today's posts there aim for. */
  slot: Slot;
  /** A test day: another slot than the best one, so the test keeps learning. */
  trying: boolean;
  best: BestTime;
}

/**
 * Today's slot for an account on a platform. About one day in four it is a test day: the slot with the fewest
 * measured posts (other than the best), so every slot gets numbers.
 */
export function timePlan(reels: Reel[], a: Pick<IgAccount, 'id' | 'handle'>, site: Site, now = Date.now()): TimePlan {
  const best = bestTime(reels, site, a.handle);
  const day = localDate(new Date(now));
  if (hashKey(`${a.id}|${site}|${day}|time`) % 4 === 0) {
    const others = SLOTS.filter((s) => s.id !== best.slot.id);
    const n = (id: string): number => best.stats.find((x) => x.id === id)?.measured ?? 0;
    const least = Math.min(...others.map((s) => n(s.id)));
    const pool = others.filter((s) => n(s.id) === least);
    return { slot: pool[hashKey(`${a.id}|${site}|${day}|try`) % pool.length], trying: true, best };
  }
  return { slot: best.slot, trying: false, best };
}

const at = (now: number, hour: number, min = 0): number => {
  const d = new Date(now);
  d.setHours(hour, min, 0, 0);
  return d.getTime();
};

/**
 * When the next post there should wait for (ms), or 0 to post when the spacing allows. Holds only for a slot still
 * ahead today that has room for the posts left at the platform's spacing; a slot already past (or under way) never
 * holds anything back. `left` = posts still owed today, `gapMin` = minutes between posts there.
 */
export function holdUntil(plan: TimePlan, a: Pick<IgAccount, 'id'>, site: Site, left: number, gapMin: number, now = Date.now()): number {
  if (left <= 0) return 0;
  const start = at(now, plan.slot.from) + (hashKey(`${a.id}|${site}|${localDate(new Date(now))}|jit`) % 25) * 60_000;
  const end = at(now, plan.slot.to);
  if (now >= at(now, plan.slot.from)) return 0;
  const fits = 1 + Math.floor((end - start) / 60_000 / Math.max(1, gapMin));
  if (left > fits) return 0;
  return start;
}

export const slotText = (s: Slot): string => `${s.label.toLowerCase()} (${s.from}:00-${s.to === 24 ? '0' : s.to}:00)`;

export const sourceText = (b: BestTime): string =>
  b.source === 'account' ? `this account's own posts there (${b.lift!.toFixed(1)}x its usual)` : b.source === 'all' ? `your accounts' posts there (${b.lift!.toFixed(1)}x usual)` : 'a starting guess for the platform until your posts show one';

/** The hold for the next post of an account there, under the user's setting ('any' = never hold). */
export function holdFor(reels: Reel[], setting: 'best' | 'any' | undefined, a: Pick<IgAccount, 'id' | 'handle'>, site: Site, left: number, gapMin: number, now = Date.now(), undo: ReadonlySet<string> = new Set()): number {
  // The user undid this account's learned time there (More > What Marketo changed): extra runs do not hold for it either.
  if (setting === 'any' || site === 'discord' || undo.has(`time|${a.handle.toLowerCase()}|${site}`)) return 0;
  return holdUntil(timePlan(reels, a, site, now), a, site, left, gapMin, now);
}
