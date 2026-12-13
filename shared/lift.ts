import type { Reel, Site } from './types';
import { metricsOn } from './score';
import { linkOn } from './warmup';

// How a post did against what its own account usually gets on that platform at the same age ("lift"). Raw view
// counts mislead the tests: a 699-subscriber channel and a 19-subscriber one were averaged together, a 5-hour-old
// Short was compared with a 7-day-old one, and an account that grew made its newer posts look better. A lift of
// 1.5 means half again what that account's neighbouring posts got there by the same age.

const HOUR = 3_600_000;
/** A post's numbers are compared at about a week, or at about two days when it has no week-old reading. */
type Age = 'week' | 'days';

export interface Reading {
  views: number;
  age: Age;
  /** When it went up (ms). */
  at: number;
  account: string;
}

/** The reading a test uses for a post on a platform: the one nearest 7 days old, else nearest 2 days; none younger. */
export function readingOf(r: Reel, site: Site): Reading | null {
  const link = linkOn(r, site);
  const at = Date.parse(link?.at ?? '');
  if (!Number.isFinite(at)) return null;
  const ms = metricsOn(r, site)
    .filter((m) => typeof m.views === 'number')
    .map((m) => ({ views: m.views!, h: (Date.parse(m.at) - at) / HOUR }))
    .filter((m) => Number.isFinite(m.h));
  const near = (target: number, min: number): (typeof ms)[number] | undefined => ms.filter((m) => m.h >= min).sort((x, y) => Math.abs(x.h - target) - Math.abs(y.h - target))[0];
  const week = near(168, 120);
  if (week) return { views: week.views, age: 'week', at, account: (r.postedBy ?? '').toLowerCase() };
  const days = near(48, 36);
  return days ? { views: days.views, age: 'days', at, account: (r.postedBy ?? '').toLowerCase() } : null;
}

export const median = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Platforms with no view numbers at all (Pinterest shows none): left out of every test, so zeros never pick a "leader". */
export function hasViews(reels: Reel[], site: Site): boolean {
  return reels.some((r) => metricsOn(r, site).some((m) => (m.views ?? 0) > 0));
}

const WINDOW = 21 * 24 * HOUR;
const NEIGHBOURS = 3;

/**
 * Lift of every measured post on a platform: its views over the median of the same account's other posts there, read
 * at the same age and posted within three weeks of it (the whole history when that is too few). `group` narrows the
 * neighbours to the same kind of post (the same style) when there are enough of those, so a style that always does
 * well does not make whatever else it carries (a hook, a voice) look good.
 */
export function liftsOn(reels: Reel[], site: Site, group?: (r: Reel) => string): Map<string, { lift: number; views: number }> {
  const read = reels.map((r) => ({ r, x: readingOf(r, site) })).filter((p): p is { r: Reel; x: Reading } => !!p.x);
  const out = new Map<string, { lift: number; views: number }>();
  for (const p of read) {
    const peers = read.filter((q) => q !== p && q.x.account === p.x.account && q.x.age === p.x.age);
    const pick = (list: typeof peers): typeof peers => {
      const near = list.filter((q) => Math.abs(q.x.at - p.x.at) <= WINDOW);
      return near.length >= NEIGHBOURS ? near : list;
    };
    const same = group ? pick(peers.filter((q) => group(q.r) === group(p.r))) : [];
    const pool = same.length >= NEIGHBOURS ? same : pick(peers);
    if (pool.length < NEIGHBOURS) continue;
    const base = median(pool.map((q) => q.x.views));
    if (!(base > 0)) continue;
    out.set(p.r.id, { lift: p.x.views / base, views: p.x.views });
  }
  return out;
}

export interface OptionStat {
  id: string;
  posted: number;
  /** Posts with a lift (measured at a comparable age, with enough neighbours). */
  measured: number;
  lift: number | null;
  views: number | null;
}

/** Posts needed on each side before a leader is named, and how far ahead it must be. */
export const LEAD_MIN = 5;
export const LEAD_GAP = 1.25;

/** The options' numbers on a platform, and the leader when one is clearly ahead (enough posts on both sides, a real gap). */
export function compare(options: string[], reels: Reel[], site: Site, of: (r: Reel) => string, group?: (r: Reel) => string): { stats: OptionStat[]; leader: string | null } {
  const posted = reels.filter((r) => linkOn(r, site));
  const lifts = liftsOn(posted, site, group);
  const stats = options.map((id) => {
    const mine = posted.filter((r) => of(r) === id);
    const got = mine.map((r) => lifts.get(r.id)).filter((x): x is { lift: number; views: number } => !!x);
    return { id, posted: mine.length, measured: got.length, lift: got.length ? median(got.map((x) => x.lift)) : null, views: got.length ? median(got.map((x) => x.views)) : null };
  });
  // A leader has LEAD_MIN+ measured posts, another option has as many to be measured against, and it is LEAD_GAP ahead
  // of every option with 3+ (one with fewer is still too thin to block it, or to lead).
  const ready = stats.filter((x) => x.measured >= LEAD_MIN && x.lift !== null).sort((a, b) => b.lift! - a.lift!);
  const top = ready[0];
  const rivals = stats.filter((x) => x !== top && x.measured >= 3 && x.lift !== null);
  const leader = top && ready.length >= 2 && rivals.every((x) => top.lift! >= x.lift! * LEAD_GAP) ? top.id : null;
  return { stats, leader };
}

/** "gap 12 posted, 8 measured: 1.4x usual (median 310 views)". */
export function statText(x: OptionStat, label = x.id, fmt: (n: number) => string = (n) => String(Math.round(n))): string {
  return `${label} ${x.posted} posted${x.measured ? `, ${x.measured} measured: ${x.lift!.toFixed(2)}x usual (median ${fmt(Math.round(x.views!))} views)` : ''}`;
}

export const LIFT_NOTE = `Numbers are "lift": a post's views over the median of the same account's other posts on that platform, read at the same age (about 7 days, else about 2; younger posts are not counted) and posted within three weeks of it. 1.0x is that account's usual. A leader needs ${LEAD_MIN}+ measured posts (and another option with as many) and ${LEAD_GAP}x every option with 3+; until then keep rotating.`;
