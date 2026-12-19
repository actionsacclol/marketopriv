import type { Site } from './types';

// Watch-only sessions the hub runs by itself (token plan B3, stage 1, user 2026-12-18: "we can try it").
// A watch-only session is opening the feed, watching and scrolling: no AI is needed for it, and a helper agent cost
// about $0.47 for each one. The hub does it through the same calls the AI makes (electron/browser.ts hubWatch); this
// file is the part with no browser in it: which platforms, how long, how long on each screen, and when to stop.
// Watch-only means watch-only: nothing is liked, followed, saved or commented, and nothing is clicked at all.

/** Platforms the hub watches by itself (YouTube is for posting; Discord is reading channels the AI picks). */
export const HUB_WATCH_SITES: readonly Site[] = ['instagram', 'x', 'tiktok', 'facebook', 'threads', 'pinterest'];

/**
 * Why a platform is watch-only for an account now: the user made it watch-only, it is read-only after a human check
 * or on a rest, or this is a browse-only run (one in four on Threads, one in six elsewhere).
 */
export type WatchWhy = 'watch-only' | 'read-only' | 'browse-only';

/** The setting on the Autopilot page. Left out = on. */
export const hubWatchOn = (s: { hubWatch?: boolean }): boolean => s.hubWatch !== false;

/** Feeds where an item is a video that plays: it is watched for about its length. */
const VIDEO_SITES = new Set<Site>(['tiktok', 'instagram', 'facebook']);

/**
 * How long the session runs, in minutes. A browse-only run is 5-8 minutes (as get_today says); the others take the
 * run's share for the platform, 5 to 12 minutes. Never more than is left of the day's time budget there. 0 = none
 * (the day's time is used up).
 */
export function watchMinutes(why: WatchWhy, leftMin: number, share: number, rnd: () => number = Math.random): number {
  if (!(leftMin >= 2)) return 0;
  const want = why === 'browse-only' ? 5 + Math.round(rnd() * 3) : Math.max(5, Math.min(12, Math.round(share) || 8));
  return Math.max(2, Math.min(want, Math.floor(leftMin)));
}

/** The video on screen, from the listing ("video playing 3s of 24s"): where it is and how long it is. null = none. */
export function videoOn(lines: string[]): { at: number; of: number } | null {
  let paused: { at: number; of: number } | null = null;
  for (const l of lines) {
    const m = /\bvideo (playing|paused) (\d+)s of (\d+)s/.exec(l);
    if (!m || !(Number(m[3]) > 0)) continue;
    const v = { at: Number(m[2]), of: Number(m[3]) };
    // The one playing is the one on screen; feeds load the next ones paused.
    if (m[1] === 'playing') return v;
    paused ??= v;
  }
  return paused;
}

/**
 * How long to stay on this screen, in ms. A video: about a quarter get a look of a few seconds and are skipped, most
 * are watched most of the way, some to the end (capped at a minute). Text and pictures: a few seconds of reading.
 */
export function dwellMs(site: Site, video: { at: number; of: number } | null, rnd: () => number = Math.random): number {
  const r = (lo: number, hi: number): number => lo + rnd() * (hi - lo);
  if (VIDEO_SITES.has(site) && video) {
    const left = Math.max(0, video.of - video.at);
    const roll = rnd();
    const s = roll < 0.25 ? r(2, 5) : roll < 0.8 ? Math.max(3, left * r(0.55, 0.9)) : left + r(0.5, 2);
    return Math.round(Math.min(60, Math.max(2, s)) * 1000);
  }
  if (site === 'pinterest') return Math.round(r(3, 9) * 1000);
  return Math.round(r(4, 14) * 1000);
}

/** The links on screen that go to one post (the posts that were in view while the hub watched), at most `max`. */
export function postLinks(lines: string[], pageUrl: string, isPost: (url: string) => boolean, max = 2): string[] {
  let origin = '';
  try {
    origin = new URL(pageUrl).origin;
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const l of lines) {
    const m = / -> (\S+)/.exec(l);
    if (!m) continue;
    const href = m[1].startsWith('/') ? origin + m[1] : m[1];
    const url = href.replace(/[?#].*$/, '');
    if (!isPost(url) || out.includes(url)) continue;
    out.push(url);
    if (out.length >= max) break;
  }
  return out;
}

/** What one look at the tab saw, in plain data. */
export interface WatchSeen {
  url: string;
  /** The page is on the platform's own site. */
  ownSite: boolean;
  /** A login / sign-up / security page. */
  gated: boolean;
  /** A page or puzzle that asks the account to prove it is human. */
  check: boolean;
  /** The hub recorded a new human check while it watched. */
  newCheck: boolean;
  /** The open dialog's name ('' = none). */
  modal: string;
  signedIn: boolean;
  /** Who the page says is signed in, and who it should be (either may be unknown). */
  me?: string | null;
  want?: string;
  /** The page's path when the session began, and whether this page is a single post of the platform. */
  startPath: string;
  postPage: boolean;
}

export interface WatchStop {
  why: string;
  /** Only the user can deal with it (a sign-in, a check): the report says NEEDS YOU. */
  needsYou: boolean;
}

const bare = (h: string): string => h.trim().replace(/^@+/, '').toLowerCase();
const pathOf = (u: string): string => {
  try {
    return new URL(u).pathname.replace(/\/+$/, '') || '/';
  } catch {
    return '';
  }
};

/** Why the hub stops watching now (null = go on). It stops at the first thing it does not expect. */
export function watchStop(label: string, s: WatchSeen): WatchStop | null {
  if (s.check || s.newCheck) return { why: `${label} asked the account to prove it is human (${s.url}). Only the user can do that; ${label} stays read-only for a while`, needsYou: true };
  if (s.gated) return { why: `${label} is on a sign-in or security page (${s.url})`, needsYou: true };
  if (!s.signedIn) return { why: `${label} is not signed in in this Chrome profile`, needsYou: true };
  if (s.me && s.want && bare(s.me) !== bare(s.want)) return { why: `${label} is signed in as @${bare(s.me)}, not ${s.want}`, needsYou: true };
  if (!s.ownSite) return { why: `the tab left ${label} for ${s.url}`, needsYou: false };
  if (s.modal) return { why: `a dialog the hub does not know is open on ${label} ("${s.modal}")`, needsYou: false };
  if (pathOf(s.url) !== s.startPath && !s.postPage) return { why: `${label} moved to a page the hub did not expect (${s.url})`, needsYou: false };
  return null;
}

export { pathOf as watchPathOf };
