// Krypt Boost Mode (user, 2026-12-12): Marketo accounts go to #kryptcc on the platforms that carry the tag and watch,
// like, comment on, save and follow each other's posts, so everyone using Marketo grows. On by default; a switch on
// Home (and set_settings krypt_boost through Kip).
//
// The numbers are kept at what a real person browsing a hashtag does (agreed with the user): one session a day per
// platform on about 5 days in 7, 6-12 minutes, likes on 15-35% of what was watched, a comment on 2-6% (at most 2 a
// session), saves on 5-10%, follows on 1-3%. Never the account's own posts or another account of this install, never the
// same post twice, from the start for an account that was already running, partway through its warm-up for a new one (BOOST_FROM_DAY, a lighter session with no follows until the warm-up ends), never during a rest. Everything counts in
// the day's limits. A pod everyone can see is what platforms look for; this keeps each account at a fan's rate.

import type { IgAccount, Site } from './types';

import { SITE_LABEL, boostHeldOn, localDate, warmingOn } from './warmup';
import { onProbation, restUntil } from './rest';
import { KRYPT_TAG_SITES } from './kryptTag';

export const BOOST_TAG = 'kryptcc';
export const BOOST_SITES = KRYPT_TAG_SITES as readonly Site[];
export const BOOST_COMMENTS_A_SESSION = 2;
export const BOOST_FOLLOWS_A_SESSION = 2;
export const BOOST_LIKES_A_SESSION = 14;

/** The #kryptcc page on each platform. */
export const BOOST_URL: Partial<Record<Site, string>> = {
  youtube: `https://www.youtube.com/hashtag/${BOOST_TAG}/shorts`,
  tiktok: `https://www.tiktok.com/tag/${BOOST_TAG}`,
  instagram: `https://www.instagram.com/explore/tags/${BOOST_TAG}/`,
  facebook: `https://www.facebook.com/hashtag/${BOOST_TAG}`,
  pinterest: `https://www.pinterest.com/search/pins/?q=%23${BOOST_TAG}`,
};

/** A page that is that platform's #kryptcc page. */
export function isBoostPage(site: Site, url: string): boolean {
  const u = (url || '').toLowerCase();
  if (!u.includes(BOOST_TAG)) return false;
  if (site === 'youtube') return /youtube\.com\/hashtag\/kryptcc/.test(u);
  if (site === 'tiktok') return /tiktok\.com\/tag\/kryptcc/.test(u);
  if (site === 'instagram') return /instagram\.com\/explore\/(tags|search\/keyword)\b/.test(u);
  if (site === 'facebook') return /facebook\.com\/hashtag\/kryptcc/.test(u);
  if (site === 'pinterest') return /pinterest\.[a-z.]+\/search\//.test(u);
  return false;
}

let on: () => boolean = () => true;
/** main.ts: Boost on or off in the open profile (Settings.kryptBoost; left out = on). */
export function useBoostSetting(get: () => boolean | undefined): void {
  on = () => get() !== false;
}
export const boostOn = (): boolean => on();

export interface BoostPlan {
  site: Site;
  minutes: number;
  /** Shares of the posts watched, in percent. */
  like: number;
  comment: number;
  save: number;
  follow: number;
  url: string;
  /** The account is still in its warm-up there. */
  warm?: boolean;
}

const DAY = 86_400_000;
const dayOf = (t: number): string => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** A stable number for a key (FNV-1a). */
function hashKey(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pick = (key: string, lo: number, hi: number): number => lo + (hashKey(key) % (hi - lo + 1));

/** Why this account does not boost on that platform today, or '' when a session is up (for get_today and Kip). */
export function boostWait(a: IgAccount, site: Site, now = Date.now()): string {
  if (!boostOn()) return 'Krypt Boost Mode is off in this profile';
  if (!BOOST_SITES.includes(site)) return 'no #kryptcc on this platform';
  if (a.status === 'paused') return 'the account is paused';
  const today = dayOf(now);
  if (a.boostDone?.[site] && dayOf(Date.parse(a.boostDone[site]!)) === today) return 'already boosted there today';
  const held = boostHeldOn(a, site, localDate(new Date(now)));
  if (held) return `warming up on ${SITE_LABEL[site]} (day ${held.day}): boosting starts on day ${held.from}`;
  if (restUntil(a, site, now) || onProbation(a, site, now)) return 'the account is resting there';
  // About 5 days in 7, rolled per account, platform and day.
  if (hashKey(`${a.id}|${site}|${today}|boost`) % 7 >= 5) return 'not a boost day there';
  // From its own hour of the day, 9:00 to 20:00.
  if (new Date(now).getHours() < 9 + (hashKey(`${a.id}|${site}|${today}|boosthour`) % 12)) return 'later today';
  return '';
}

/** Today's boost session on a platform, or null. */
export function boostDue(a: IgAccount, site: Site, now = Date.now()): BoostPlan | null {
  if (boostWait(a, site, now)) return null;
  const k = `${a.id}|${site}|${dayOf(now)}`;
  // Still in its warm-up: a shorter session and no follows (its follows that day are for its niche).
  const warm = !!warmingOn(a, site, localDate(new Date(now)));
  return {
    site,
    warm,
    minutes: warm ? pick(`${k}|min`, 4, 8) : pick(`${k}|min`, 6, 12),
    like: pick(`${k}|like`, 15, 35),
    comment: pick(`${k}|comment`, 2, 6),
    save: pick(`${k}|save`, 5, 10),
    follow: warm ? 0 : pick(`${k}|follow`, 1, 3),
    url: BOOST_URL[site] ?? '',
  };
}

const SAVE_WORD: Partial<Record<Site, string>> = { instagram: 'save', tiktok: 'add to Favorites', pinterest: 'save to a board', facebook: 'save' };
const FOLLOW_WORD: Partial<Record<Site, string>> = { youtube: 'subscribe to', pinterest: 'follow' };

/** The line for the AI: one boost session on that platform. */
export function boostLine(p: BoostPlan): string {
  const how =
    p.site === 'instagram'
      ? `search #${BOOST_TAG} in Instagram's search and open the tag (address ${p.url} only if search fails)`
      : `open ${p.url} with site "${p.site}"`;
  const save = SAVE_WORD[p.site] && p.site !== 'youtube' ? `, ${SAVE_WORD[p.site]} about ${p.save}%` : '';
  return (
    `KRYPT BOOST (built in, on in this profile): during this platform's engagement, ${how} and spend about ${p.minutes} minutes on the posts there, ` +
    `newest and most watched mixed, each watched or read to the end. Of the posts watched, like about ${p.like}%${save}, ` +
    `comment on about ${p.comment}% (at most ${BOOST_COMMENTS_A_SESSION}, one short line about what is in it, as a viewer, by the writing rules), ${p.warm ? 'and follow no one (this account is still warming up there: a short session, the warm-up limits hold)' : `and ${FOLLOW_WORD[p.site] ?? 'follow'} the account behind about ${p.follow}% (at most ${BOOST_FOLLOWS_A_SESSION})`}. ` +
    `Skip this account's own posts and those of this install's other accounts, and never act on a post twice. It all counts in today's limits; when a limit is used up, keep watching only. Then log_session as usual`
  );
}

/** The date a boost session started there (recorded when the #kryptcc page opens). */
export const boostStamp = (now = Date.now()): string => new Date(now).toISOString();
export const BOOST_WINDOW_MS = (minutes: number): number => (minutes + 8) * 60_000;
export { DAY as BOOST_DAY };
