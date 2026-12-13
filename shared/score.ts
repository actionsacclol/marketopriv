import type { Reel, ReelMetrics, Site } from './types';
import { timingFor } from './presets';

// How a posted reel did, from its latest metrics snapshot. Rates are per
// account reached (views when reach wasn't recorded), the way Instagram says
// it ranks reels: watch time first, then sends and likes per reach. The score
// is a rough 0-100 guide for comparing our own reels, not an Instagram number.

export interface ReelResult {
  reel: Reel;
  m: ReelMetrics;
  length: number;
  /** Average watch / length, 0..1+ (null without avg watch). */
  hold: number | null;
  /** Percent that skipped (null when not recorded). */
  skip: number | null;
  base: number;
  /** Rates per reach; null when the platform's number was not read (never shown as 0%). */
  shareRate: number | null;
  saveRate: number | null;
  likeRate: number | null;
  commentRate: number | null;
  followRate: number | null;
  score: number;
}

// Rates (per reach) that count as excellent for a small account.
const GOOD = { share: 0.02, save: 0.02, like: 0.08, comment: 0.01, follow: 0.01 };

/** Snapshots from one platform, oldest first (missing site = Instagram). */
export const metricsOn = (reel: Reel, site: Site = 'instagram'): ReelMetrics[] => (reel.metrics ?? []).filter((m) => (m.site ?? 'instagram') === site);

export function resultOf(reel: Reel, site: Site = 'instagram'): ReelResult | null {
  const all = metricsOn(reel, site);
  const m = all[all.length - 1];
  if (!m) return null;
  const base = m.reach || m.views || 0;
  const length = timingFor(reel.preset, reel.fields).total;
  const per = (n?: number): number => (base > 0 && n ? n / base : 0);
  const rate = (n?: number): number | null => (n === undefined || !(base > 0) ? null : n / base);
  const hold = m.avgWatch !== undefined && length > 0 ? m.avgWatch / length : null;
  const skip = m.skipRate ?? null;
  // A number that was not read is left out of the score (it used to count as 0, which sank posts whose likes were
  // simply not recorded).
  const parts: Array<[number, number]> = (
    [
      [m.shares, GOOD.share, 20],
      [m.saves, GOOD.save, 10],
      [m.likes, GOOD.like, 10],
      [m.comments, GOOD.comment, 5],
      [m.follows, GOOD.follow, 15],
    ] as Array<[number | undefined, number, number]>
  )
    .filter(([n]) => n !== undefined)
    .map(([n, good, w]) => [Math.min(1, per(n) / good), w] as [number, number]);
  if (hold !== null) parts.push([Math.min(1, hold), 30]);
  if (skip !== null) parts.push([Math.max(0, 1 - skip / 100), 10]);
  const weight = parts.reduce((n, [, w]) => n + w, 0);
  const score = base > 0 && weight > 0 ? Math.round((100 * parts.reduce((n, [v, w]) => n + v * w, 0)) / weight) : 0;
  return {
    reel,
    m,
    length,
    hold,
    skip,
    base,
    shareRate: rate(m.shares),
    saveRate: rate(m.saves),
    likeRate: rate(m.likes),
    commentRate: rate(m.comments),
    followRate: rate(m.follows),
    score,
  };
}

export const pct = (v: number | null, digits = 1): string => (v === null ? '—' : `${(v * 100).toFixed(digits)}%`);

/** Reels grouped by hook test, each group best first. */
export function hookGroups(reels: Reel[]): Array<{ group: string; reels: Array<{ reel: Reel; result: ReelResult | null }> }> {
  const map = new Map<string, Reel[]>();
  for (const r of reels) if (r.group) map.set(r.group, [...(map.get(r.group) ?? []), r]);
  return [...map.entries()].map(([group, rs]) => ({
    group,
    reels: rs
      .map((reel) => ({ reel, result: resultOf(reel) }))
      .sort((a, b) => (b.result?.score ?? -1) - (a.result?.score ?? -1) || (a.reel.variant ?? '').localeCompare(b.reel.variant ?? ''))
      .sort(bySkip(rs)),
  }));
}

/** The versions differ only in their opening, so the share who swiped away in the first seconds (skip rate) is what
 *  judges them once two of them have it: lowest first. Before that the score order stays. */
function bySkip(rs: Reel[]): (a: { result: ReelResult | null }, b: { result: ReelResult | null }) => number {
  const withSkip = rs.map((r) => resultOf(r)).filter((x) => x?.skip !== null && x?.skip !== undefined).length;
  if (withSkip < 2) return () => 0;
  return (a, b) => (a.result?.skip ?? 101) - (b.result?.skip ?? 101);
}

/** Hook duels: across finished hook tests (two or more versions with a skip rate), how often each hook style won. */
export function hookDuels(reels: Reel[]): Array<{ style: string; won: number; lost: number }> {
  const tally = new Map<string, { won: number; lost: number }>();
  const add = (s: string, k: 'won' | 'lost'): void => {
    const t = tally.get(s) ?? { won: 0, lost: 0 };
    t[k]++;
    tally.set(s, t);
  };
  for (const g of hookGroups(reels)) {
    const done = g.reels.filter((x) => x.result?.skip !== null && x.result?.skip !== undefined && x.reel.hookStyle);
    if (done.length < 2) continue;
    const [win, ...rest] = done;
    for (const l of rest) {
      if (l.reel.hookStyle === win.reel.hookStyle) continue;
      add(win.reel.hookStyle!, 'won');
      add(l.reel.hookStyle!, 'lost');
    }
  }
  return [...tally.entries()].map(([style, t]) => ({ style, ...t })).sort((a, b) => b.won - b.lost - (a.won - a.lost));
}

/** The opening line of a reel, for comparing hooks. */
export function hookLine(reel: Reel): string {
  const f = reel.fields;
  if (reel.preset === 'story' || typeof f.beats === 'string') {
    const first = String(f.beats ?? '').split('\n').find((l) => l.trim());
    return (first?.split('|')[1] ?? '').replace(/\*/g, '').trim();
  }
  return String(f.headline ?? '').replace(/\n/g, ' ').trim();
}
