import type { IgAccount, LimitKey, NetProfile, Network, Reel, Session, SiteLimits, Site } from './types';
import { onProbation } from './rest';

/** After a rest the first phase's numbers, but never below one post, one comment and one follow a day (a week with no posts would hurt a grown account). */
const PROBATION_FLOOR: Partial<Record<string, number>> = { likes: 3, posts: 1, comments: 1, follows: 1 };

// The warm-up ramp for a new account. These are our own conservative house
// numbers (not numbers Instagram publishes), and they are RECOMMENDED, not
// forced: the user can put their own number on any of them, per platform
// (IgAccount.limits, the Accounts page). The hub then holds the account to
// the user's number instead. A missing number is the recommended one.

export interface Quota {
  minutes: number;
  likes: number;
  saves: number;
  follows: number;
  comments: number;
  posts: number;
  /** X only. */
  reposts: number;
  /** Direct messages sent (replies in the inbox). */
  messages: number;
}

export interface Phase {
  id: 'lurk' | 'engage' | 'ramp' | 'build' | 'active';
  name: string;
  /** First and last warm-up day of the phase (last = Infinity for active). */
  from: number;
  to: number;
  quota: Quota;
  tasks: string[];
}

export const PHASES: Phase[] = [
  {
    id: 'lurk',
    name: 'Lurk',
    from: 1,
    to: 3,
    quota: { minutes: 25, likes: 12, saves: 4, follows: 3, comments: 0, posts: 0, reposts: 0, messages: 0 },
    tasks: ['Scroll niche reels and search terms; watch most of each video', 'Like only what fits the niche', 'Add a profile photo (day 2 or 3)'],
  },
  {
    id: 'engage',
    name: 'Engage',
    from: 4,
    to: 6,
    quota: { minutes: 30, likes: 20, saves: 6, follows: 4, comments: 2, posts: 0, reposts: 0, messages: 5 },
    tasks: ['Write the bio (no link yet)', 'A couple of real comments on niche posts (user approves each)', 'Follow a few accounts the feed keeps serving'],
  },
  {
    id: 'ramp',
    name: 'Ramp',
    from: 7,
    to: 10,
    quota: { minutes: 35, likes: 30, saves: 8, follows: 6, comments: 4, posts: 1, reposts: 0, messages: 10 },
    tasks: ['The first reel goes up on day 7, then one a day at most', 'Reply to every comment on our posts', 'Keep the daily scroll going'],
  },
  {
    // A slower climb to Active (user, 2026-11-22): Instagram ramps a little more gently than it used to.
    id: 'build',
    name: 'Build',
    from: 11,
    to: 14,
    quota: { minutes: 40, likes: 45, saves: 12, follows: 10, comments: 6, posts: 1, reposts: 0, messages: 20 },
    tasks: ['One reel a day', 'Reply to every comment on our posts', 'Engage before and after posting'],
  },
  {
    id: 'active',
    name: 'Active',
    from: 15,
    to: Infinity,
    quota: { minutes: 45, likes: 60, saves: 15, follows: 15, comments: 10, posts: 1, reposts: 0, messages: 30 },
    tasks: ['The link in bio waits until about day 30 on a brand-new account (an early link can get it restricted); then add it', 'One reel a day', 'Record follower stats daily', 'Engage before and after posting'],
  },
];

/** YYYY-MM-DD in local time. */
export const localDate = (d: Date | string = new Date()): string => {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

const dayIndex = (ymd: string): number => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.round(new Date(y, m - 1, d).getTime() / 86_400_000);
};

/** Warm-up day number (1 = the start date). */
export const warmupDay = (a: Pick<IgAccount, 'warmupStart'>, today = localDate()): number => Math.max(1, dayIndex(today) - dayIndex(a.warmupStart) + 1);

export const phaseFor = (day: number): Phase => PHASES.find((p) => day >= p.from && day <= p.to) ?? PHASES[PHASES.length - 1];

export interface DayTotals extends Quota {
  sessions: number;
}

/**
 * Sessions grouped by site, handle and day, built once per list instead of filtering every session on every call
 * (the warm-up math asks for many days, accounts and platforms each time). Rebuilt when sessions are added or
 * removed (length, first or last changed) or the list is a new one; forgetDayIndex after changing a session's
 * handle, site or start in place.
 */
const DAY_INDEX = new WeakMap<Session[], { len: number; first?: Session; last?: Session; map: Map<string, Session[]> }>();
const dayKey = (site: Site, handle: string, ymd: string): string => `${site}|${normalizeHandle(handle)}|${ymd}`;
function sessionsOn(sessions: Session[], handle: string, ymd: string, site: Site): Session[] {
  let e = DAY_INDEX.get(sessions);
  if (!e || e.len !== sessions.length || e.first !== sessions[0] || e.last !== sessions[sessions.length - 1]) {
    const map = new Map<string, Session[]>();
    for (const s of sessions) {
      const k = dayKey(s.site ?? 'instagram', s.handle, localDate(s.startedAt));
      const l = map.get(k);
      if (l) l.push(s);
      else map.set(k, [s]);
    }
    e = { len: sessions.length, first: sessions[0], last: sessions[sessions.length - 1], map };
    DAY_INDEX.set(sessions, e);
  }
  return e.map.get(dayKey(site, handle, ymd)) ?? [];
}
export const forgetDayIndex = (sessions: Session[]): void => void DAY_INDEX.delete(sessions);

export function totalsOn(sessions: Session[], handle: string, ymd: string, site: Site = 'instagram'): DayTotals {
  const list = sessionsOn(sessions, handle, ymd, site);
  return {
    sessions: list.length,
    minutes: list.reduce((n, s) => n + s.minutes, 0),
    likes: list.reduce((n, s) => n + s.likes, 0),
    saves: list.reduce((n, s) => n + s.saves, 0),
    follows: list.reduce((n, s) => n + s.follows, 0),
    comments: list.reduce((n, s) => n + s.comments, 0),
    posts: list.reduce((n, s) => n + (s.posts ?? (s.kind === 'post' ? 1 : 0)), 0),
    reposts: list.reduce((n, s) => n + (s.reposts ?? 0), 0),
    messages: list.reduce((n, s) => n + (s.messages ?? 0), 0),
  };
}

export const normalizeHandle = (h: string): string => `@${h.trim().replace(/^@+/, '').toLowerCase()}`;
export const sameHandle = (a: string, b: string): boolean => normalizeHandle(a) === normalizeHandle(b);

export const QUOTA_KEYS: Array<keyof Quota> = ['minutes', 'likes', 'saves', 'follows', 'comments', 'messages', 'posts'];
/** What X counts (bookmarks are private and not counted; replies are "comments"). */
export const X_QUOTA_KEYS: Array<keyof Quota> = ['minutes', 'likes', 'reposts', 'follows', 'comments', 'messages', 'posts'];
/** Facebook: shares are counted as reposts; saving a post is private and not counted. */
export const FB_QUOTA_KEYS: Array<keyof Quota> = ['minutes', 'likes', 'reposts', 'follows', 'comments', 'messages', 'posts'];
/** Discord: reactions are likes, joining a server is a follow, a message in a server is a comment, a DM reply is a message. Nothing is posted or saved there. */
export const DC_QUOTA_KEYS: Array<keyof Quota> = ['minutes', 'likes', 'follows', 'comments', 'messages'];
export const quotaKeys = (site: Site): Array<keyof Quota> => (site === 'x' || site === 'threads' ? X_QUOTA_KEYS : site === 'facebook' ? FB_QUOTA_KEYS : site === 'discord' ? DC_QUOTA_KEYS : QUOTA_KEYS);
/** How a quota key reads on a network (X and Threads call comments replies; TikTok calls saves favorites; Pinterest likes are reactions). */
const DC_LABEL: Partial<Record<keyof Quota, string>> = { likes: 'reactions', follows: 'server joins', comments: 'server messages', messages: 'DM replies' };
export const quotaLabel = (k: keyof Quota, site: Site): string =>
  site === 'discord'
    ? DC_LABEL[k] ?? k
    : (site === 'x' || site === 'threads') && k === 'comments'
    ? 'replies'
    : site === 'tiktok' && k === 'saves'
      ? 'favorites'
      : site === 'pinterest' && k === 'likes'
        ? 'reactions'
        : site === 'facebook' && k === 'reposts'
          ? 'shares'
          : k;

export const NETWORKS: Network[] = ['x', 'tiktok', 'facebook', 'threads', 'pinterest', 'discord'];
export const NETWORK_LABEL: Record<Network, string> = { x: 'X', tiktok: 'TikTok', facebook: 'Facebook', threads: 'Threads', pinterest: 'Pinterest', discord: 'Discord' };
export const isNetwork = (s: Site): s is Network => s !== 'instagram' && s !== 'youtube';
/** The account's settings on one of those networks. */
export const netOf = (a: IgAccount, n: Network): NetProfile | undefined => a[n];

/** Every platform, in the order the hub lists them. */
export const SITES: Site[] = ['instagram', 'youtube', 'x', 'tiktok', 'facebook', 'threads', 'pinterest', 'discord'];
/** Platforms where reels and Shorts go up (Discord is conversation only: no post target, no post gap, no reel link). */
export const postsTo = (site: Site): boolean => site !== 'discord';
/** Is the platform turned on for the account: Instagram unless switched off, the others once switched on. */
export const siteOn = (a: IgAccount, site: Site): boolean => (site === 'instagram' ? a.instagram !== false : site === 'youtube' ? !!a.youtube?.enabled : !!netOf(a, site)?.enabled);
/** The platforms the account runs on. */
export const sitesOf = (a: IgAccount): Site[] => SITES.filter((s) => siteOn(a, s));

// TikTok's own ramp. House limits: TikTok shadow-limits new accounts that like, follow or comment in bursts, so the
// first days are mostly watching the For You feed to teach it the niche, and posting starts after the feed has settled.
export const TT_PHASES: Phase[] = [
  // Slow on purpose (user, 2026-12-12, after a like from the hub's Chrome did not stick on a new account: "warm super slow
  // on tiktok"). TikTok trusts a new account, and a new browser, by watch time first: five days of watching with a
  // handful of likes, the first video in the second week, full numbers only after a month.
  { id: 'lurk', name: 'Lurk', from: 1, to: 5, quota: { minutes: 20, likes: 3, saves: 1, follows: 0, comments: 0, posts: 0, reposts: 0, messages: 0 }, tasks: ['Search the niche and watch videos to the end; skip off-niche ones quickly', 'Like only a video watched to the end, and only a few a day', 'Profile photo and bio (no link yet); account public', 'No posts, follows, comments or DMs yet'] },
  { id: 'build', name: 'Settle', from: 6, to: 10, quota: { minutes: 25, likes: 8, saves: 2, follows: 2, comments: 1, posts: 1, reposts: 0, messages: 0 }, tasks: ['Keep watching most of the time: about one like in five videos watched', 'First short real comment on day 7 or 8', 'First video on day 8 at the earliest, then stay about 15 minutes to answer comments', 'Check the first video has views within 24 hours; if not, wait 48 hours before the next'] },
  { id: 'engage', name: 'Engage', from: 11, to: 21, quota: { minutes: 30, likes: 15, saves: 3, follows: 4, comments: 3, posts: 1, reposts: 0, messages: 0 }, tasks: ['One video a day, only while the recent ones get views', 'Reply to every comment on our videos', 'No cold DMs'] },
  { id: 'ramp', name: 'Ramp', from: 22, to: 35, quota: { minutes: 30, likes: 25, saves: 5, follows: 6, comments: 5, posts: 2, reposts: 0, messages: 0 }, tasks: ['Up to 2 videos a day, the second only while the recent ones get views', 'Reply to every comment on our videos', 'No cold DMs'] },
  { id: 'active', name: 'Active', from: 36, to: Infinity, quota: { minutes: 35, likes: 40, saves: 8, follows: 10, comments: 8, posts: 2, reposts: 0, messages: 5 }, tasks: ['Link in bio when TikTok allows it (1,000 followers on a personal account)', 'Post daily; reply early to comments; 3 a day only once views hold', 'Record follower stats'] },
];

// X's own ramp. House limits, far under X's published ones (around 400 follows and 1,000 likes a day): X's automation
// rules single out automated likes and aggressive following, and it locks new accounts for them quickly.
// Facebook (posting as a Page): Meta links it to the Instagram side, so the same slow start; Reels can go up from week one.
export const FB_PHASES: Phase[] = [
  // One week (research 2026-11-20): read 3 days, first comments day 4, first Reel day 5; no reposts (originality rules) and
  // no cold messages (unwanted messages trigger blocks): messages are replies to people who wrote first.
  { id: 'lurk', name: 'Lurk', from: 1, to: 3, quota: { minutes: 20, likes: 10, saves: 0, follows: 2, comments: 0, posts: 0, reposts: 0, messages: 5 }, tasks: ['Page photo, cover, category and About filled in (website field can wait)', 'Read the niche: groups, pages and Reels the feed serves; react to what you watched to the end', 'Join one niche group on day 3 and only read it', 'Messenger: only answer people who wrote to the Page'] },
  { id: 'engage', name: 'Engage', from: 4, to: 7, quota: { minutes: 25, likes: 20, saves: 0, follows: 4, comments: 3, posts: 1, reposts: 0, messages: 5 }, tasks: ['Day 4: two or three short comments as the Page, no links, no Reel yet', 'First original Reel on day 5, then one a day', 'In groups only comments, no posts yet'] },
  { id: 'ramp', name: 'Ramp', from: 8, to: 14, quota: { minutes: 30, likes: 35, saves: 0, follows: 8, comments: 6, posts: 2, reposts: 0, messages: 10 }, tasks: ['Up to 2 Reels a day, hours apart', 'First group post: original, no link, one group', 'Reply to every comment on our posts'] },
  { id: 'active', name: 'Active', from: 15, to: Infinity, quota: { minutes: 35, likes: 50, saves: 0, follows: 12, comments: 15, posts: 3, reposts: 1, messages: 20 }, tasks: ['Post daily; reply early to comments', 'Links only from day 30 (and they are scarce)', 'Record follower stats'] },
];

// Threads: text-first, signed in through Instagram. Replies are what grow an account there.
export const TH_PHASES: Phase[] = [
  // One week (research 2026-11-20): read 2 days, first text post day 3, replies carry growth, no links or cold DMs in week 1.
  { id: 'lurk', name: 'Lurk', from: 1, to: 2, quota: { minutes: 20, likes: 8, saves: 0, follows: 3, comments: 1, posts: 0, reposts: 0, messages: 0 }, tasks: ['Bio and profile topics filled in (no link yet)', 'Read the niche feed and search; like only what fits', 'Check Instagram and Threads Account status first'] },
  { id: 'engage', name: 'Engage', from: 3, to: 7, quota: { minutes: 25, likes: 12, saves: 0, follows: 4, comments: 4, posts: 1, reposts: 1, messages: 0 }, tasks: ['First post on day 3: a short text post with one topic tag, no link', 'Short real replies on fresh niche posts', 'Answer every reply on our posts'] },
  { id: 'ramp', name: 'Ramp', from: 8, to: 14, quota: { minutes: 30, likes: 18, saves: 0, follows: 6, comments: 8, posts: 2, reposts: 1, messages: 2 }, tasks: ['Screen clips and screenshots with a line of text, plus text posts', 'Links only in our own first reply', 'DMs only back to people who wrote first'] },
  // A slower climb to Active (user, 2026-11-22, after Threads asked @yuhgodev to prove it was human on day 12).
  { id: 'build', name: 'Build', from: 15, to: 21, quota: { minutes: 30, likes: 30, saves: 0, follows: 10, comments: 12, posts: 2, reposts: 2, messages: 5 }, tasks: ['Text posts plus clips and screenshots with a line of text', 'Most of the session on early replies', 'DMs only back to people who wrote first'] },
  { id: 'active', name: 'Active', from: 22, to: Infinity, quota: { minutes: 35, likes: 50, saves: 0, follows: 15, comments: 20, posts: 3, reposts: 3, messages: 10 }, tasks: ['Post daily; most of the session on early replies', 'Record follower stats'] },
];

// Pinterest: a search engine more than a feed. Saves (repins into our boards) teach it the niche; Pins keep being found for months.
export const PIN_PHASES: Phase[] = [
  // One week (research 2026-11-20): new accounts get suspended mostly over links, so Pins carry no link until day 4.
  { id: 'lurk', name: 'Lurk', from: 1, to: 3, quota: { minutes: 20, likes: 5, saves: 8, follows: 3, comments: 0, posts: 1, reposts: 0, messages: 0 }, tasks: ['Profile photo and a short bio (no link yet); suggest claiming the account\'s own website', 'Make 3-5 boards named for what people search', 'Save niche Pins from many different websites', 'From day 2, one Pin a day of our own with NO link'] },
  { id: 'engage', name: 'Engage', from: 4, to: 7, quota: { minutes: 25, likes: 10, saves: 12, follows: 5, comments: 1, posts: 2, reposts: 0, messages: 0 }, tasks: ['Links from day 4: one Pin a day at most with a direct link, no shortener', 'Fresh image or video on every Pin', 'Keep saving niche Pins from many websites'] },
  { id: 'ramp', name: 'Ramp', from: 8, to: 14, quota: { minutes: 25, likes: 15, saves: 15, follows: 8, comments: 2, posts: 3, reposts: 0, messages: 2 }, tasks: ['Video and image Pins with keyword titles and the link', 'Spread Pins across boards; at least 30-60 minutes apart'] },
  { id: 'active', name: 'Active', from: 15, to: Infinity, quota: { minutes: 30, likes: 20, saves: 20, follows: 10, comments: 3, posts: 5, reposts: 0, messages: 5 }, tasks: ['Pin daily, fresh designs only', 'Record follower stats'] },
];

// Discord (2026-12-07). No warm-up phase (user, 2026-12-07: "no need for warmup phase on discord"): one steady
// phase from the first day. The daily numbers are recommended ones the user can change like any limit; what keeps a
// session human is the pacing (shared/discord.ts) and real, human-speed input, not a ramp.
// likes = reactions, follows = servers joined, comments = messages in servers, messages = replies in DMs people started.
export const DC_PHASES: Phase[] = [
  { id: 'active', name: 'Steady', from: 1, to: Infinity, quota: { minutes: 60, likes: 25, saves: 0, follows: 1, comments: 30, posts: 0, reposts: 0, messages: 8 }, tasks: ['Pull from the channels the user named as sources (discord_read)', 'Post where the user\'s plan for a server says', 'Answer DMs people started; check Message Requests'] },
];

export const X_PHASES: Phase[] = [
  // One week to the first posts (research 2026-11-20): read 3 days, first replies day 4, first post day 5, then a 10-day ramp.
  { id: 'lurk', name: 'Lurk', from: 1, to: 3, quota: { minutes: 20, likes: 10, saves: 0, follows: 5, comments: 0, posts: 0, reposts: 0, messages: 0 }, tasks: ['Read the niche feed and search; like only what fits', 'Profile photo, banner and bio (no link yet)', 'No posts, replies or DMs yet'] },
  { id: 'engage', name: 'Engage', from: 4, to: 4, quota: { minutes: 20, likes: 15, saves: 0, follows: 5, comments: 2, posts: 0, reposts: 1, messages: 0 }, tasks: ['One or two real replies on big niche accounts (no links)', 'Follow accounts the feed keeps serving'] },
  { id: 'ramp', name: 'Ramp', from: 5, to: 14, quota: { minutes: 30, likes: 30, saves: 0, follows: 10, comments: 8, posts: 2, reposts: 3, messages: 3 }, tasks: ['First post on day 5: a native video, no link', 'Reply to everyone who replies to our posts', 'DMs only back to people who wrote first; no links until day 15'] },
  { id: 'active', name: 'Active', from: 15, to: Infinity, quota: { minutes: 40, likes: 50, saves: 0, follows: 15, comments: 10, posts: 4, reposts: 6, messages: 30 }, tasks: ['Link in bio now', 'Post daily; reply early to replies', 'Record follower stats'] },
];

// ── The user's own limits ──────────────────────────────────────────────────
/** Recommended minutes between two posts on the same platform. Back-to-back uploads look automated and split the first post's reach. */
export const POST_GAP_MIN: Record<Site, number> = { instagram: 120, youtube: 120, x: 90, tiktok: 120, facebook: 120, threads: 120, pinterest: 120, discord: 0 };
/** Recommended Shorts per channel per day (YouTube's own limit is far higher; this keeps a new channel looking normal). */
export const YT_UPLOADS_PER_DAY = 3;

/** The limits the user can set on a platform, in the order the hub lists them (YouTube only posts). */
export const limitKeys = (site: Site): LimitKey[] => (site === 'youtube' ? ['posts', 'gap'] : site === 'discord' ? [...quotaKeys(site)] : [...quotaKeys(site), 'gap']);
export const limitLabel = (k: LimitKey, site: Site): string => (k === 'gap' ? 'minutes between posts' : k === 'minutes' ? (site === 'discord' ? 'minutes on Discord' : 'minutes of scrolling') : quotaLabel(k, site));

/** A limit as typed or sent: a whole number from 0 up, or undefined for "the recommended one". */
export const cleanLimit = (v: unknown): number | undefined => {
  if (v === null || v === undefined || v === '') return undefined;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};
/** The user's own limits with everything that is not one dropped (undefined when none are left). */
export function cleanLimits(all: Partial<Record<Site, SiteLimits>> | undefined): Partial<Record<Site, SiteLimits>> | undefined {
  const out: Partial<Record<Site, SiteLimits>> = {};
  for (const site of SITES) {
    const mine: SiteLimits = {};
    for (const k of limitKeys(site)) {
      const n = cleanLimit(all?.[site]?.[k]);
      if (n !== undefined) mine[k] = n;
    }
    if (Object.keys(mine).length) out[site] = mine;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The user's own limits on a platform ({} = all recommended). */
export const limitsOf = (a: Pick<IgAccount, 'limits'>, site: Site): SiteLimits => a.limits?.[site] ?? {};
/** Minutes that must pass between two posts on a platform: the user's number, otherwise the recommended one. */
export const postGap = (a: Pick<IgAccount, 'limits'>, site: Site): number => limitsOf(a, site).gap ?? POST_GAP_MIN[site];
/** Shorts a day for the account's channel: the user's number, otherwise the recommended one. */
/** The channel's YouTube warm-up day (1 = its first day), or undefined for an established channel. */
export const ytWarmDay = (a: Pick<IgAccount, 'youtube'>, today = localDate()): number | undefined =>
  a.youtube?.warmupStart && /^\d{4}-\d{2}-\d{2}$/.test(a.youtube.warmupStart) ? Math.max(1, dayIndex(today) - dayIndex(a.youtube.warmupStart) + 1) : undefined;
/** Recommended Shorts today: 0 on warm-up days 1-4, 1 on days 5-7, 2 in week 2, then YT_UPLOADS_PER_DAY. */
export function ytRecommended(a: Pick<IgAccount, 'youtube'>, today = localDate()): number {
  const day = ytWarmDay(a, today);
  if (day === undefined || day > 14) return YT_UPLOADS_PER_DAY;
  return day <= 4 ? 0 : day <= 7 ? 1 : Math.min(2, YT_UPLOADS_PER_DAY);
}
/** One line for the run while a channel warms up (empty once it is done). */
export function ytWarmupLine(a: Pick<IgAccount, 'youtube'>, today = localDate()): string {
  const day = ytWarmDay(a, today);
  if (day === undefined || day > 14) return '';
  if (day <= 4)
    return `YOUTUBE WARM-UP day ${day} of 7: no uploads yet (the first Short goes up on day 5). Watch 20-30 minutes of niche Shorts and videos with natural skips, the way a person would; no comments, no links`;
  if (day <= 7) return `YOUTUBE WARM-UP day ${day} of 7: one Short a day at most, each one its own script and footage; reply to every comment on our Shorts`;
  return `YOUTUBE RAMP day ${day}: up to 2 Shorts a day, at least 2 hours apart; 3 a day from day 15 if there are no held comments, warnings or upload-limit messages`;
}
export const ytLimit = (a: Pick<IgAccount, 'limits' | 'youtube'>, today = localDate()): number => limitsOf(a, 'youtube').posts ?? ytRecommended(a, today);

export interface WarmupPlan {
  day: number;
  /** The phase the account is in. Its quota is what the hub holds the account to today: the user's own numbers where they set any, the recommended ones otherwise. */
  phase: Phase;
  /** The recommended numbers for today (the phase's own), whatever the user set. */
  recommended: Quota;
  /** The limits the user set themselves on this platform. */
  own: SiteLimits;
  next?: Phase;
  done: DayTotals;
  left: Quota;
  /** Today's time budget in minutes: the phase's minutes plus the allowance each post made today adds. */
  budgetMinutes: number;
  /** Days with any session in the last 7 (including today). */
  activeDays7: number;
}

/** Minutes of app time each post gets on top of the phase budget (upload, caption, checks). */
export const POST_MINUTES = 8;

/** The warm-up ladder a platform runs on (Instagram's for Instagram and YouTube). */
export const phasesFor = (site: Site): Phase[] => (site === 'x' ? X_PHASES : site === 'tiktok' ? TT_PHASES : site === 'facebook' ? FB_PHASES : site === 'threads' ? TH_PHASES : site === 'pinterest' ? PIN_PHASES : site === 'discord' ? DC_PHASES : PHASES);

/** The platform ramps up over its first weeks (Discord does not: one steady phase from day one). */
export const hasWarmup = (site: Site): boolean => phasesFor(site).length > 1;

/** Watch-only on that platform (Instagram's own switch, or the network's). */
export const watchOnlyOn = (a: IgAccount, site: Site): boolean => (isNetwork(site) ? !!netOf(a, site)?.watchOnly : !!a.watchOnly);

export function planFor(a: IgAccount, sessions: Session[], today = localDate(), site: Site = 'instagram'): WarmupPlan {
  const net = isNetwork(site);
  const phases = phasesFor(site);
  const day = warmupDay(net ? { warmupStart: netOf(a, site)?.warmupStart ?? today } : a, today);
  const ramp = !net && a.status === 'active' ? PHASES[PHASES.length - 1] : phases.find((p) => day >= p.from && day <= p.to) ?? phases[phases.length - 1];
  // The user's own numbers win over the ramp's, with no upper bound: the limits are theirs to set.
  const own = limitsOf(a, site);
  const recommended = site === 'youtube' ? { ...ramp.quota, posts: YT_UPLOADS_PER_DAY } : ramp.quota;
  const quota = { ...recommended };
  for (const k of Object.keys(quota) as Array<keyof Quota>) if (own[k] !== undefined) quota[k] = own[k]!;
  // Just after a rest (shared/rest.ts) the numbers stay at the first phase's, whatever the user's own are: the platform
  // has shown it distrusts this account, and the user can end the rest early through Kip if they disagree.
  if (onProbation(a, site)) for (const k of Object.keys(quota) as Array<keyof Quota>) if (k !== 'minutes') quota[k] = Math.min(quota[k], Math.max(phases[0].quota[k], PROBATION_FLOOR[k] ?? 0));
  const phase: Phase = { ...ramp, quota };
  const done = totalsOn(sessions, a.handle, today, site);
  const left = Object.fromEntries((['minutes', 'likes', 'saves', 'follows', 'comments', 'posts', 'reposts', 'messages'] as Array<keyof Quota>).map((k) => [k, Math.max(0, phase.quota[k] - done[k])])) as unknown as Quota;
  // Uploading and writing a caption is time on the app too, but it shouldn't eat the engagement budget: each post today adds its own allowance.
  const budgetMinutes = phase.quota.minutes + POST_MINUTES * done.posts;
  left.minutes = Math.max(0, budgetMinutes - done.minutes);
  let activeDays7 = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    if (totalsOn(sessions, a.handle, localDate(d), site).sessions > 0) activeDays7++;
  }
  const next = phases[phases.indexOf(ramp) + 1];
  return { day, phase, recommended, own, next, done, left, budgetMinutes, activeDays7 };
}

/** A ready-to-paste instruction for any connected AI to run today's warm-up. */
export function warmupPrompt(a: IgAccount, plan: WarmupPlan, site: Site = 'instagram'): string {
  const { left, phase, day } = plan;
  const where = SITE_LABEL[site];
  const open = site === 'instagram' ? 'browser_open' : `browser_open with site "${site}"`;
  const allowed = quotaKeys(site).filter((k) => k !== 'minutes' && k !== 'posts' && k !== 'messages' && phase.quota[k] > 0);
  return [
    `Warm up ${a.handle} on ${where} for about ${Math.max(10, Math.round(left.minutes))} minutes using Krypt Marketo's browser tools.`,
    hasWarmup(site) ? `It's ${where} warm-up day ${day} (${phase.name} phase). Call get_warmup_plan for ${a.handle} first, then ${open}.` : `Call get_warmup_plan for ${a.handle} first (today's numbers on ${where}), then ${open}.`,
    watchOnlyOn(a, site) ? `The account is watch-only on ${where} right now: scroll and watch, nothing else.` : `Left today: ${allowed.map((k) => `${Math.round(left[k])} ${quotaLabel(k, site)}`).join(', ')}. The browser enforces these.`,
    a.niche ? `Niche: ${a.niche}.` : '',
    "Don't like everything and vary the pace. Comments wait for my approval in the hub. When done, log_session with the niche and a note on what the feed showed.",
  ]
    .filter(Boolean)
    .join(' ');
}

// ── YouTube Shorts ─────────────────────────────────────────────────────────
/** Shorts the account's channel published today (local time). */
export const ytUploadsToday = (a: Pick<IgAccount, 'youtube'>, today = localDate()): number => (a.youtube?.uploads ?? []).filter((t) => localDate(t) === today).length;

// ── Daily posting targets ───────────────────────────────────────────────────
/** Posts a day the AI aims for when the user has not set one (the user's plan: 1 reel, 2 Shorts, X up to its limit, 1 TikTok). */
export const DEFAULT_TARGETS: Record<Site, number> = { instagram: 1, youtube: 2, x: 4, tiktok: 1, facebook: 1, threads: 2, pinterest: 2, discord: 0 };
export const SITE_LABEL: Record<Site, string> = { instagram: 'Instagram', youtube: 'YouTube Shorts', x: 'X', tiktok: 'TikTok', facebook: 'Facebook', threads: 'Threads', pinterest: 'Pinterest', discord: 'Discord' };
/** A reel's link and date on a platform, if it went up there. */
export const linkOn = (r: Reel, site: Site): { url: string; at?: string } | null => {
  const pair = (url?: string, at?: string): { url: string; at?: string } | null => (url ? { url, at } : null);
  if (site === 'instagram') return pair(r.postedUrl, r.postedAt);
  if (site === 'youtube') return pair(r.shortsUrl, r.shortsPostedAt);
  if (site === 'x') return pair(r.xUrl, r.xPostedAt);
  if (site === 'tiktok') return pair(r.tiktokUrl, r.tiktokPostedAt);
  if (site === 'discord') return null;
  return r.links?.[site] ?? null;
};
/** The fields that record a reel going up on a platform. */
export const linkPatch = (r: Reel, site: Site, url: string, at: string): Partial<Reel> =>
  site === 'instagram'
    ? { postedUrl: url, postedAt: at }
    : site === 'youtube'
      ? { shortsUrl: url, shortsPostedAt: at }
      : site === 'x'
        ? { xUrl: url, xPostedAt: at }
        : site === 'tiktok'
          ? { tiktokUrl: url, tiktokPostedAt: at }
          : site === 'discord'
            ? {}
            : { links: { ...(r.links ?? {}), [site]: { url, at } } };

/** When a reel went up on a platform (mark_posted), if it did. */
export const postedAtOn = (r: Reel, site: Site): string | undefined => linkOn(r, site)?.at;

/** The post limit on a platform today: the user's own number, otherwise the recommended one (the warm-up phase's, or the Shorts number). */
export function postLimit(a: IgAccount, site: Site, sessions: Session[], today = localDate()): { limit: number; recommended: number; own: boolean } {
  if (site === 'youtube') return { limit: ytLimit(a), recommended: ytRecommended(a), own: limitsOf(a, 'youtube').posts !== undefined };
  const plan = planFor(a, sessions, today, site);
  return { limit: plan.phase.quota.posts, recommended: plan.recommended.posts, own: plan.own.posts !== undefined };
}

/**
 * Today's posts on a platform against the account's target and that day's post limit (wanted = the target as the user
 * set it; target = what can be done of it today, never past the limit). Reels the user posted by hand count once they are marked posted.
 */
export function postTarget(a: IgAccount, site: Site, sessions: Session[], today = localDate(), reels: Reel[] = [], solo = false): { target: number; wanted: number; ceiling: number; done: number } {
  const marked = reels.filter((r) => { const at = postedAtOn(r, site); return !!at && localDate(at) === today && (r.postedBy ? sameHandle(r.postedBy, a.handle) : solo); }).length;
  const wanted = a.targets?.[site] ?? DEFAULT_TARGETS[site];
  const ceiling = postLimit(a, site, sessions, today).limit;
  const done = site === 'youtube' ? Math.max(ytUploadsToday(a, today), marked) : Math.max(planFor(a, sessions, today, site).done.posts, marked);
  return { target: Math.min(wanted, ceiling), wanted, ceiling, done };
}

/**
 * A new account still in its warm-up on that platform, or null: warmed up, or added as an account that was already
 * running there (its warm-up start is its creation date, or none). Krypt Boost waits for it (user, 2026-12-12:
 * "it should be instant unless the user needs to warm up new accounts").
 */
/** The warm-up day a new account starts boosting on #kryptcc (user, 2026-12-12: partway through warm-up, not at its end).
 *  The day the platform's warm-up first has it posting and commenting like a normal account, so it has tagged posts to be
 *  boosted and can give back: Instagram ramp (first post), TikTok engage (after its first videos settle), Facebook the
 *  first Reel, Pinterest engage, YouTube halfway through its week. */
export const BOOST_FROM_DAY: Partial<Record<Site, number>> = { instagram: 7, tiktok: 11, facebook: 5, pinterest: 4, youtube: 4 };

/** Still too early in the warm-up to boost there: today's warm-up day and the day boosting starts. */
export function boostHeldOn(a: IgAccount, site: Site, today = localDate()): { day: number; from: number } | null {
  const warm = warmingOn(a, site, today);
  if (!warm) return null;
  const from = Math.min(BOOST_FROM_DAY[site] ?? warm.until, warm.until);
  return warm.day < from ? { day: warm.day, from } : null;
}

export function warmingOn(a: IgAccount, site: Site, today = localDate()): { day: number; until: number } | null {
  if (site === 'youtube') {
    const d = ytWarmDay(a, today);
    return d !== undefined && d <= 7 ? { day: d, until: 8 } : null;
  }
  if (!hasWarmup(site)) return null;
  const phases = phasesFor(site);
  const last = phases[phases.length - 1];
  if (site === 'instagram') {
    if (a.status === 'active') return null;
    const d = warmupDay(a, today);
    return d < last.from ? { day: d, until: last.from } : null;
  }
  if (!isNetwork(site)) return null;
  const start = netOf(a, site)?.warmupStart;
  if (!start) return null;
  const d = warmupDay({ warmupStart: start }, today);
  return d < last.from ? { day: d, until: last.from } : null;
}
