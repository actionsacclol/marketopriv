import type { AccountSnapshot, IgAccount, Reel, Site } from './types';
import { compare, hasViews, liftsOn } from './lift';
import { bestTime, slotText, sourceText, type BestTime } from './postTime';
import { linkOn, netOf, sameHandle } from './warmup';
import { HOOK_STYLES } from './hooks';

// The self-improving loop (user, 2026-12-12: "we need to work on self improving modules, and its own growth a ton
// more"). The tests (shared/lift.ts) only rotated options until one led; this acts on what the numbers say:
//   - winners: a post that did 2x+ its account's usual gets a follow-up (same style, hook and length) in the next run;
//   - laggards: a style that keeps doing under 0.6x on a platform is kept off it;
//   - stalls: followers flat for a week while posting there: a shake-up week (leaders only, one bold try a day);
//   - the digest: what Marketo has learned per platform, for the Results page and the AI.
// Pure: the hub (get_today, get_performance) and the Results page both read it.

const DAY = 86_400_000;
export const WIN_LIFT = 2;
export const WIN_DAYS = 10;
export const LAG_LIFT = 0.6;
const LAG_MIN = 5;
const STALL_DAYS = 7;
const STALL_POSTS = 4;

export interface Winner {
  reel: Reel;
  site: Site;
  lift: number;
  views: number;
  /** Already followed up (a reel made with follow_up_of it). */
  done: boolean;
}

/** Posts that did WIN_LIFT+ their account's usual, newest first (within WIN_DAYS of going up unless `all`). */
export function winners(reels: Reel[], sites: Site[], o: { handle?: string; all?: boolean; now?: number } = {}): Winner[] {
  const now = o.now ?? Date.now();
  const followed = new Set(reels.map((r) => r.followUpOf).filter(Boolean));
  const out: Winner[] = [];
  for (const site of sites) {
    if (!hasViews(reels, site)) continue;
    const lifts = liftsOn(reels.filter((r) => linkOn(r, site)), site, (r) => r.style ?? 'main');
    for (const r of reels) {
      const l = lifts.get(r.id);
      if (!l || l.lift < WIN_LIFT) continue;
      if (o.handle && !(r.postedBy && sameHandle(r.postedBy, o.handle))) continue;
      const at = Date.parse(linkOn(r, site)?.at ?? '');
      if (!o.all && !(now - at <= WIN_DAYS * DAY)) continue;
      out.push({ reel: r, site, lift: l.lift, views: l.views, done: followed.has(r.id) });
    }
  }
  // One entry per reel (its best platform).
  const best = new Map<string, Winner>();
  for (const w of out) if (!best.has(w.reel.id) || best.get(w.reel.id)!.lift < w.lift) best.set(w.reel.id, w);
  return [...best.values()].sort((x, y) => Date.parse(linkOn(y.reel, y.site)?.at ?? '') - Date.parse(linkOn(x.reel, x.site)?.at ?? ''));
}

/** The follow-up a run should make for an account now (the best open winner), or null. */
export function followUpDue(reels: Reel[], a: Pick<IgAccount, 'handle'>, sites: Site[], now = Date.now(), undo: ReadonlySet<string> = new Set()): Winner | null {
  return winners(reels, sites, { handle: a.handle, now }).filter((w) => !w.done && !undo.has(`double|${w.reel.id}`)).sort((x, y) => y.lift - x.lift)[0] ?? null;
}

export function followUpLine(w: Winner, siteLabel: string, secs: number | null): string {
  const hook = HOOK_STYLES.find((h) => h.id === w.reel.hookStyle);
  const bits = [w.reel.style ? `style "${w.reel.style}"` : '', hook ? `hook style "${hook.id}"` : '', secs ? `about ${Math.round(secs)} s` : ''].filter(Boolean).join(', ');
  return `DOUBLE DOWN: "${w.reel.title}" [${w.reel.id}] did ${w.lift.toFixed(1)}x this account's usual on ${siteLabel} (${w.views} views). Make this run's first new reel a follow-up of it${bits ? ` (${bits})` : ''}: ${w.reel.preset === 'town' ? 'its Part 2 (a town story: the hub copies the narrator, the people, the town and the creature; a new trouble that its ending set up)' : 'a part 2 when its story leaves room, else the same angle and opening on a fresh topic'}. create_reel with follow_up_of "${w.reel.id}" so the hub knows it is done.`;
}

export interface Laggard {
  style: string;
  lift: number;
  measured: number;
}

/** Styles that keep doing under LAG_LIFT on a platform (LAG_MIN+ measured posts) while another one does its usual or better. */
export function laggards(reels: Reel[], site: Site, undo: ReadonlySet<string> = new Set()): Laggard[] {
  if (!hasViews(reels, site)) return [];
  const posted = reels.filter((r) => r.status === 'posted' && linkOn(r, site));
  const ids = [...new Set(posted.map((r) => r.style ?? 'main'))];
  if (ids.length < 2) return [];
  const { stats } = compare(ids, posted, site, (r) => r.style ?? 'main');
  if (!stats.some((x) => x.lift !== null && x.lift >= 1 && x.measured >= 3)) return [];
  return stats.filter((x) => x.lift !== null && x.measured >= LAG_MIN && x.lift < LAG_LIFT && !undo.has(`off|${site}|${x.id}`)).map((x) => ({ style: x.id, lift: x.lift!, measured: x.measured }));
}

export interface Growth {
  site: Site;
  /** Followers now and about a week ago (null when there is no reading that old). */
  now: number | null;
  before: number | null;
  /** Followers gained a day over the readings (null with fewer than two). */
  perDay: number | null;
  /** Posts there in the last 7 days. */
  posts: number;
  stalled: boolean;
  /** Daily follower readings, oldest first (the last 30 days). */
  series: Array<{ at: string; followers: number }>;
}

/** The handles an account's snapshots on a platform can carry (its main one, the platform's own, its YouTube channel). */
export function handlesOn(a: IgAccount, site: Site): string[] {
  const out = [a.handle];
  if (site === 'youtube') {
    if (a.youtube?.channelName) out.push(a.youtube.channelName);
  } else if (site !== 'instagram' && site !== 'discord') {
    const h = netOf(a, site)?.handle;
    if (h) out.push(h);
  }
  return out;
}

/** An account's follower growth on a platform, and whether it stalled (flat for a week while posting there). */
export function growthOn(snaps: AccountSnapshot[], reels: Reel[], a: IgAccount, site: Site, now = Date.now()): Growth {
  const hs = handlesOn(a, site);
  const mine = snaps
    .filter((s) => (s.site ?? 'instagram') === site && hs.some((h) => sameHandle(s.handle, h)))
    .map((s) => ({ at: s.at, t: Date.parse(s.at), followers: s.followers }))
    .filter((s) => Number.isFinite(s.t) && s.t <= now)
    .sort((x, y) => x.t - y.t);
  const posts = reels.filter((r) => r.postedBy && sameHandle(r.postedBy, a.handle) && now - Date.parse(linkOn(r, site)?.at ?? '') <= STALL_DAYS * DAY).length;
  const last = mine[mine.length - 1];
  const old = [...mine].reverse().find((s) => last && last.t - s.t >= (STALL_DAYS - 0.5) * DAY);
  const first = mine[0];
  const perDay = last && first && last.t - first.t >= DAY ? (last.followers - first.followers) / ((last.t - first.t) / DAY) : null;
  const stalled = !!(last && old && now - last.t <= 3 * DAY && posts >= STALL_POSTS && last.followers - old.followers <= Math.max(0, Math.round(old.followers * 0.005)));
  // One reading a day (the last of each day), the last 30 days.
  const byDay = new Map<string, { at: string; followers: number }>();
  for (const s of mine) if (now - s.t <= 30 * DAY) byDay.set(s.at.slice(0, 10), { at: s.at, followers: s.followers });
  return { site, now: last?.followers ?? null, before: old?.followers ?? null, perDay, posts, stalled, series: [...byDay.values()] };
}

export function stallLine(g: Growth, siteLabel: string): string {
  return `STALLED: followers on ${siteLabel} went ${g.before} → ${g.now} in a week with ${g.posts} posts. Shake-up week here: make every reel with what leads in get_performance (style, hook, length, time), plus one bold try a day (a style or hook this account has not used here yet), answer every comment on our posts, and put a question in each caption.`;
}

export interface Learned {
  site: Site;
  time: BestTime;
  style: { id: string; lift: number; measured: number; leader: boolean } | null;
  hook: { id: string; lift: number; measured: number; leader: boolean } | null;
  length: { id: string; lift: number; measured: number; leader: boolean } | null;
  laggards: Laggard[];
  /** Posts there with numbers a test can use. */
  measured: number;
}

const LENGTHS: Array<{ id: string; max: number }> = [
  { id: 'up to 12s', max: 12.5 },
  { id: '13-18s', max: 18.5 },
  { id: '19-30s', max: 30.5 },
  { id: 'over 30s', max: Infinity },
];

function topOf(ids: string[], reels: Reel[], site: Site, of: (r: Reel) => string, group?: (r: Reel) => string): Learned['style'] {
  const { stats, leader } = compare(ids, reels, site, of, group);
  const top = stats.filter((x) => x.lift !== null && x.measured >= 2).sort((a, b) => b.lift! - a.lift!)[0];
  return top ? { id: top.id, lift: top.lift!, measured: top.measured, leader: leader === top.id } : null;
}

/** What the numbers say on a platform so far: best time, style, hook and length, and what to keep off it. */
export function learnedOn(reels: Reel[], site: Site, lengthOf: (r: Reel) => number, undo: ReadonlySet<string> = new Set()): Learned {
  const posted = reels.filter((r) => r.status === 'posted' && linkOn(r, site));
  const styles = [...new Set(posted.map((r) => r.style ?? 'main'))];
  return {
    site,
    time: bestTime(reels, site),
    style: styles.length > 1 ? topOf(styles, posted, site, (r) => r.style ?? 'main') : null,
    hook: topOf(HOOK_STYLES.map((h) => h.id), posted, site, (r) => r.hookStyle ?? '', (r) => r.style ?? 'main'),
    length: topOf(LENGTHS.map((b) => b.id), posted, site, (r) => LENGTHS.find((b) => lengthOf(r) <= b.max)?.id ?? ''),
    laggards: laggards(reels, site, undo),
    measured: liftsOn(posted, site).size,
  };
}

export const timeLine = (b: BestTime): string => `best time ${slotText(b.slot)}, from ${sourceText(b)}`;
