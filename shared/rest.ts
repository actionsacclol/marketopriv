import type { IgAccount, Site } from './types';

// A rest for an account on one platform after the platform quietly stopped taking its actions (user, 2026-12-12: a
// TikTok like from the hub's Chrome "did not stick" while the same like from the phone did). A like that does not
// stick is the platform's risk system distrusting that browser session: it is not yet a shadowban of the videos,
// but pushing on is how it becomes one. So the hub stops every action there for a few days (watching and scrolling
// only, which rebuilds trust), then lets the account back in slowly: for PROBATION_DAYS the day's numbers are capped
// at the warm-up's first phase, and the first like after the rest is checked like a test.
//
// Each new rest within 30 days of the last one is longer (3, then 5, then 7 days). The user can end one early through
// Kip (set_rest); the hub never ends one by itself.

export interface Rest {
  /** When the trouble was seen (ISO). */
  at: string;
  /** When the platform opens again (ISO). */
  until: string;
  /** What was seen, in plain words. */
  reason: string;
  /** How many rests in a row (each within 30 days of the one before). */
  strikes: number;
  /** The user ended it early (ISO): no probation after. */
  ended?: string;
}

export const REST_DAYS = [3, 5, 7] as const;
export const PROBATION_DAYS = 4;
const DAY = 86_400_000;

type WithRest = Pick<IgAccount, 'rest'>;

export const restOf = (a: WithRest, site: Site): Rest | undefined => a.rest?.[site];

/** When the rest on this platform ends (null = none going). */
export function restUntil(a: WithRest, site: Site, now = Date.now()): number | null {
  const r = restOf(a, site);
  if (!r || r.ended) return null;
  const until = Date.parse(r.until);
  return Number.isFinite(until) && until > now ? until : null;
}

/** The days right after a rest: the numbers stay at the warm-up's first phase. */
export function onProbation(a: WithRest, site: Site, now = Date.now()): boolean {
  const r = restOf(a, site);
  if (!r || r.ended) return false;
  const until = Date.parse(r.until);
  return Number.isFinite(until) && until <= now && now < until + PROBATION_DAYS * DAY;
}

/** A new rest, longer when the last one was recent. */
export function newRest(prev: Rest | undefined, reason: string, now = Date.now()): Rest {
  const recent = prev && now - Date.parse(prev.at) < 30 * DAY;
  const strikes = recent ? prev!.strikes + 1 : 1;
  const days = REST_DAYS[Math.min(strikes, REST_DAYS.length) - 1];
  return { at: new Date(now).toISOString(), until: new Date(now + days * DAY).toISOString(), reason, strikes };
}

export const restDays = (r: Rest): number => Math.round((Date.parse(r.until) - Date.parse(r.at)) / DAY);
