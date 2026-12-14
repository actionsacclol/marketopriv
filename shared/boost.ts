// Krypt Boost Mode (user, 2026-12-12): Marketo accounts go to the Krypt Network tags on the platforms that carry them
// and watch, like, comment on, save and follow each other's posts, so everyone using Marketo grows. On by default; a
// switch on Home (and set_settings krypt_boost through Kip).
//
// 2026-12-13, after the network research (the user: "lower the amt", "each boost can randomly rotate between these"):
// six tags instead of one (shared/kryptTag.ts), each session goes to one of them picked for the day, and the numbers
// are lower than a fan's top rate: one session a day per platform on about 4 days in 7, 5-10 minutes, likes on 10-25% of
// what was watched, a comment on 1-4% (at most 1 a session), saves on 3-8%, follows on 0-2% (at most 1). The hub holds
// each session to those ceilings on every platform, never the same creator liked twice in 3 days or commented on twice
// in 14, never an account of any Marketo profile on this computer, never the same post twice; partway through its
// warm-up for a new account (BOOST_FROM_DAY, a lighter session with no follows until the warm-up ends), never during a
// rest. A tag whose page reads as restricted is paused on that platform (no sessions, no posts) and looked at again a
// week later; a tag with almost nothing under it is skipped for a few days. Never a new tag to get round a restriction.

import type { IgAccount, Site } from './types';

import { SITE_LABEL, boostHeldOn, localDate, warmingOn } from './warmup';
import { onProbation, restUntil } from './rest';
import { KRYPT_TAGS, KRYPT_TAG_SITES, TAG_RECHECK_MS, tagHealth } from './kryptTag';

/** The tags without their #, in the user's order. */
export const BOOST_TAGS: readonly string[] = KRYPT_TAGS.map((t) => t.slice(1));
/** The first one, where a text names the network by one tag. */
export const BOOST_TAG = BOOST_TAGS[0];
export const BOOST_SITES = KRYPT_TAG_SITES as readonly Site[];
export const BOOST_COMMENTS_A_SESSION = 1;
export const BOOST_FOLLOWS_A_SESSION = 1;
export const BOOST_LIKES_A_SESSION = 8;
export const BOOST_SAVES_A_SESSION = 3;
/** The longest session, in minutes. */
export const BOOST_MAX_MINUTES = 10;
/** Per creator met on the tags: a like at most every 3 days, a comment every 14, a follow once. */
export const CREATOR_LIKE_DAYS = 3;
export const CREATOR_COMMENT_DAYS = 14;
/** Fewer posts than this under a tag: nothing to boost there, it is skipped for a few days. */
export const BOOST_MIN_POSTS = 10;
/** How long a tag that read as (almost) empty is left out of the picks. */
export const TAG_EMPTY_SKIP_MS = 3 * 86_400_000;

/** A tag's page on each platform. */
export function boostUrl(site: Site, tag: string): string {
  if (site === 'youtube') return `https://www.youtube.com/hashtag/${tag}/shorts`;
  if (site === 'tiktok') return `https://www.tiktok.com/tag/${tag}`;
  if (site === 'instagram') return `https://www.instagram.com/explore/tags/${tag}/`;
  if (site === 'facebook') return `https://www.facebook.com/hashtag/${tag}`;
  if (site === 'pinterest') return `https://www.pinterest.com/search/pins/?q=%23${tag}`;
  return '';
}

/** Which network tag (without #) a page is on that platform, or null when it is none of them. */
export function boostTagOf(site: Site, url: string): string | null {
  let u = (url || '').toLowerCase();
  try {
    u = decodeURIComponent(u);
  } catch {
    /* kept as it is */
  }
  const m =
    site === 'youtube'
      ? /youtube\.com\/hashtag\/(\w+)/.exec(u)
      : site === 'tiktok'
        ? /tiktok\.com\/tag\/(\w+)/.exec(u)
        : site === 'instagram'
          ? /instagram\.com\/explore\/tags\/(\w+)/.exec(u) ?? /instagram\.com\/explore\/search\/keyword\/?\?(?:[^#]*&)?q=#?(\w+)/.exec(u)
          : site === 'facebook'
            ? /facebook\.com\/hashtag\/(\w+)/.exec(u)
            : site === 'pinterest'
              ? /pinterest\.[a-z.]+\/search\/\w+\/?\?(?:[^#]*&)?q=#?(\w+)/.exec(u)
              : null;
  return m && BOOST_TAGS.includes(m[1]) ? m[1] : null;
}

/** A page that is one of the network tags' pages on that platform. */
export const isBoostPage = (site: Site, url: string): boolean => !!boostTagOf(site, url);

let on: () => boolean = () => true;
/** main.ts: Boost on or off in the open profile (Settings.kryptBoost; left out = on). */
export function useBoostSetting(get: () => boolean | undefined): void {
  on = () => get() !== false;
}
export const boostOn = (): boolean => on();

export interface BoostPlan {
  site: Site;
  /** Today's tag there, without #. */
  tag: string;
  minutes: number;
  /** Shares of the posts watched, in percent. */
  like: number;
  comment: number;
  save: number;
  follow: number;
  url: string;
  /** The account is still in its warm-up there. */
  warm?: boolean;
  /** The tag was found restricted a week or more ago: this session looks at it again first. */
  recheck?: boolean;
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

/** The tag is paused there: found restricted (until a later read finds it clean). */
export const tagPaused = (site: Site, tag: string): boolean => tagHealth(site, `#${tag}`)?.state === 'restricted';
/** The tag read as (almost) empty there in the last few days. */
const tagThin = (site: Site, tag: string, now: number): boolean => {
  const h = tagHealth(site, `#${tag}`);
  return h?.state === 'empty' && now - Date.parse(h.at) < TAG_EMPTY_SKIP_MS;
};

/**
 * Today's tag for this account there (stable through the day), or null when every one is paused there. A paused tag
 * whose week is up comes first: it is looked at again, never swapped for another.
 */
export function boostTagFor(a: IgAccount, site: Site, now = Date.now(), skip: string[] = []): { tag: string; recheck?: boolean } | null {
  const recheck = BOOST_TAGS.find((t) => {
    const h = tagHealth(site, `#${t}`);
    return h?.state === 'restricted' && now - Date.parse(h.at) >= TAG_RECHECK_MS && !skip.includes(t);
  });
  if (recheck) return { tag: recheck, recheck: true };
  const open = BOOST_TAGS.filter((t) => !tagPaused(site, t) && !skip.includes(t));
  const full = open.filter((t) => !tagThin(site, t, now));
  const from = full.length ? full : open;
  if (!from.length) return null;
  return { tag: from[hashKey(`${a.id}|${site}|${dayOf(now)}|tag|${skip.join(',')}`) % from.length] };
}

/** Why this account does not boost on that platform today, or '' when a session is up (for get_today and Kip). */
export function boostWait(a: IgAccount, site: Site, now = Date.now()): string {
  if (!boostOn()) return 'Krypt Boost Mode is off in this profile';
  if (!BOOST_SITES.includes(site)) return 'no Krypt Network tag on this platform';
  if (a.status === 'paused') return 'the account is paused';
  const today = dayOf(now);
  if (a.boostDone?.[site] && dayOf(Date.parse(a.boostDone[site]!)) === today) return 'already boosted there today';
  const held = boostHeldOn(a, site, localDate(new Date(now)));
  if (held) return `warming up on ${SITE_LABEL[site]} (day ${held.day}): boosting starts on day ${held.from}`;
  if (restUntil(a, site, now) || onProbation(a, site, now)) return 'the account is resting there';
  if (!boostTagFor(a, site, now)) return `every Krypt Network tag is paused on ${SITE_LABEL[site]} (its page read as restricted)`;
  // About 4 days in 7, rolled per account, platform and day.
  if (hashKey(`${a.id}|${site}|${today}|boost`) % 7 >= 4) return 'not a boost day there';
  // From its own hour of the day, 9:00 to 20:00.
  if (new Date(now).getHours() < 9 + (hashKey(`${a.id}|${site}|${today}|boosthour`) % 12)) return 'later today';
  return '';
}

/** Today's boost session on a platform, or null. skip = tags already found empty today. */
export function boostDue(a: IgAccount, site: Site, now = Date.now(), skip: string[] = []): BoostPlan | null {
  if (boostWait(a, site, now)) return null;
  const t = boostTagFor(a, site, now, skip);
  if (!t) return null;
  const k = `${a.id}|${site}|${dayOf(now)}`;
  // Still in its warm-up: a shorter session and no follows (its follows that day are for its niche).
  const warm = !!warmingOn(a, site, localDate(new Date(now)));
  return {
    site,
    tag: t.tag,
    ...(t.recheck ? { recheck: true } : {}),
    warm,
    minutes: warm ? pick(`${k}|min`, 3, 6) : pick(`${k}|min`, 5, BOOST_MAX_MINUTES),
    like: pick(`${k}|like`, 10, 25),
    comment: pick(`${k}|comment`, 1, 4),
    save: pick(`${k}|save`, 3, 8),
    follow: warm ? 0 : pick(`${k}|follow`, 0, 2),
    url: boostUrl(site, t.tag),
  };
}

const SAVE_WORD: Partial<Record<Site, string>> = { instagram: 'save', tiktok: 'add to Favorites', pinterest: 'save to a board', facebook: 'save' };
const FOLLOW_WORD: Partial<Record<Site, string>> = { youtube: 'subscribe to', pinterest: 'follow' };

/** The line for the AI: one boost session on that platform. */
export function boostLine(p: BoostPlan): string {
  const how =
    p.site === 'instagram'
      ? `search #${p.tag} in Instagram's search and open the tag (address ${p.url} only if search fails)`
      : `open ${p.url} with site "${p.site}"`;
  const save = SAVE_WORD[p.site] && p.site !== 'youtube' ? `, ${SAVE_WORD[p.site]} about ${p.save}%` : '';
  const follow = p.warm || !p.follow
    ? `and ${FOLLOW_WORD[p.site] ?? 'follow'} no one${p.warm ? ' (this account is still warming up there: a short session, the warm-up limits hold)' : ' this time'}`
    : `and ${FOLLOW_WORD[p.site] ?? 'follow'} the account behind about ${p.follow}% (at most ${BOOST_FOLLOWS_A_SESSION})`;
  const limits =
    p.site === 'youtube'
      ? `The hub holds the session to ${BOOST_LIKES_A_SESSION} likes, ${BOOST_COMMENTS_A_SESSION} comment and ${BOOST_FOLLOWS_A_SESSION} subscribe and refuses past that (Marketo keeps no day limits on youtube.com: the session's ceilings are the limit)`
      : `The hub holds the session to ${BOOST_LIKES_A_SESSION} likes, ${BOOST_SAVES_A_SESSION} saves, ${BOOST_COMMENTS_A_SESSION} comment and ${BOOST_FOLLOWS_A_SESSION} follow, and it all counts in today's limits too; when a limit is used up, keep watching only`;
  return (
    `KRYPT BOOST (built in, on in this profile): during this platform's engagement, ${how} (today's Krypt Network tag there${p.recheck ? '; it was found restricted a week ago, so the hub reads it again first' : ''}) and spend about ${p.minutes} minutes on the posts there, ` +
    `each watched or read to the end. Of the posts watched, like about ${p.like}%${save}, ` +
    `comment on about ${p.comment}% (at most ${BOOST_COMMENTS_A_SESSION}, one short line about what is in it, as a viewer, by the writing rules), ${follow}. ` +
    `${limits}. Skip this account's own posts and those of every Marketo account on this computer, never act on a post twice, and never on the same creator again within days (the hub refuses). ` +
    `If the hub says the tag is restricted or nearly empty, do what it says (never look for another tag on your own). Then log_session as usual`
  );
}

/** The date a boost session started there (recorded when the tag page opens). */
export const boostStamp = (now = Date.now()): string => new Date(now).toISOString();
export const BOOST_WINDOW_MS = (minutes: number): number => (minutes + 8) * 60_000;
export { DAY as BOOST_DAY };
