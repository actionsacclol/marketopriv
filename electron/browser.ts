// Instagram, X (and YouTube Studio, for uploading Shorts), for the AIs. Every account runs in the user's own Chrome,
// through the Krypt Marketo extension (chromeBridge.ts): the same device and fingerprint as their normal use. (A
// built-in browser used to be the other choice; it was removed because it failed too often.)
// Any AI connected over MCP drives it through the browser_*
// tools: it reads the page as numbered text lines and clicks by number, so no
// vision is needed.
//
// The rules live here, in code, not in the AI's instructions:
//   - only instagram.com opens (youtube.com in an account's YouTube window);
//     nothing is typed or clicked while a site asks for a login or a security
//     check (the user does those);
//   - likes, saves and follows are counted and stop at the day's limits, with
//     a pause between them; watch-only and paused accounts get none;
//   - comments, posts, messages, unfollows and profile changes wait for the
//     user to approve them in the hub;
//   - everything done is written to the session log by the browser itself.
//   - X has its own warm-up and limits (likes, reposts, follows counted;
//     posts, replies, messages, unfollows and settings need approval);
//   - YouTube is for uploading Shorts only: in Studio, the final Publish / Save
//     waits for the user's approval and stops at a daily ceiling; on youtube.com
//     itself only links and search can be used (no likes, subscribes, comments),
//     except the one-time Subscribe on Krypt's own channel (shared/kryptFollow.ts).

import { BOOST_COMMENTS_A_SESSION, BOOST_FOLLOWS_A_SESSION, BOOST_LIKES_A_SESSION, BOOST_MIN_POSTS, BOOST_SAVES_A_SESSION, BOOST_WINDOW_MS, boostDue, boostTagOf } from '../shared/boost';
import type { BoostPlan } from '../shared/boost';
import { tagSize } from '../shared/network';
import * as profiles from './profiles';
import * as webhook from './webhook';
import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type { ApprovalKind, BrowserSite, BrowserStatus, DcMsg, IgAccount, NetProfile, NetStatus, Network, Site, YtChannelOption, ProfileScan } from '../shared/types';
import { REWARDS_HOME } from '../shared/campaigns';
import { SLIDE_SITES } from '../shared/slides';
import { studioChannelOf } from '../shared/ytChannel';
import { resolveYtChannel } from './ytChannel';
import * as notices from './notices';
import * as runClock from './runClock';
import { NETWORKS, NETWORK_LABEL, hasWarmup, isNetwork, linkOn, localDate, netOf, normalizeHandle, planFor, postGap, quotaKeys, quotaLabel, sameHandle, siteOn, sitesOf, watchOnlyOn, ytLimit, ytUploadsToday, type Quota } from '../shared/warmup';
import { recased, rewriteNote, textProblems, type TextKind } from '../shared/humanText';
import { HUMAN_CHECK_HOURS, holdReason, humanCheckUntil } from '../shared/humanCheck';
import { newRest, restDays, restUntil } from '../shared/rest';
import { DC_PACE_LABEL, dcPoints, dcTextProblem, inShareChannel } from '../shared/discord';
import { ownInvites } from '../shared/brand';
import { lastPostClickAt } from '../shared/extraRuns';
import { kryptOff, followsKrypt, kryptAccountsOn, isKryptOwn, isKryptPage, isSubscribeButton, isSubscribedButton, kryptFollowDue, kryptFollowOpen, kryptFollowWait, kryptFollowLine, kryptKey, kryptRepostDue, kryptTarget, kryptVisitDue, kryptVisitOf, kryptVisitsLine, onKryptPost, showsFollowing, type KryptAccount } from '../shared/kryptFollow';
import * as approvals from './approvals';
import * as chrome from './chromeBridge';
import type { ChromeConn, ChromeEvent } from './chromeBridge';
import { PAGE_SCRIPT } from './pageScript';
import * as store from './store';
import { goalPlaybook } from '../shared/goals';
import { KRYPT_TAG_BOX, hasKryptTag, kryptTagSuffix, needsKryptTag, pickKryptTag, postTagsFor, tagHealth, tagPageHealth } from '../shared/kryptTag';
import * as proxy from './proxy';
import * as instance from './instance';
import * as perf from './perf';
import { WINDOW_SIZES } from '../shared/perf';
import { HUB_WATCH_SITES, dwellMs, postLinks, videoOn, watchMinutes, watchPathOf, watchStop, type WatchStop, type WatchWhy } from '../shared/hubWatch';

const WORLD = 1717;
const HOME = 'https://www.instagram.com/';
const IG_HOST = /(^|\.)instagram\.com$/i;
/** Signing in can pass through Facebook / Meta pages; the user may go there, the AI may not act there. */
const SIGN_IN_HOST = /(^|\.)(instagram\.com|facebook\.com|meta\.com)$/i;
const GATED_PATH = /^\/(accounts\/(login|emailsignup|password|onetap|suspended|disabled)|challenge|auth_platform|two_factor)/i;
const APPROVAL_WAIT_MS = 45_000;

const YT_HOME = 'https://studio.youtube.com/';
const YT_UPLOAD = 'https://www.youtube.com/upload';
const YT_HOST = /(^|\.)youtube\.com$/i;
const STUDIO_HOST = /^studio\.youtube\.com$/i;
/** Signing in to YouTube goes through Google's pages. */
const YT_SIGN_IN_HOST = /(^|\.)(youtube\.com|google\.com)$/i;
/** Google sign-in and consent pages on youtube.com itself. */
const YT_GATED_HOST = /^(accounts|consent)\.youtube\.com$/i;
const YT_COOKIES = ['SID', '__Secure-3PSID', 'LOGIN_INFO'];

const X_HOME = 'https://x.com/home';
const X_COMPOSE = 'https://x.com/compose/post';
const X_HOST = /(^|\.)(x|twitter)\.com$/i;
/** Signing in to X can go through Google or Apple. */
const X_SIGN_IN_HOST = /(^|\.)(x\.com|twitter\.com|google\.com|apple\.com)$/i;
const X_GATED_PATH = /^\/(i\/flow\/(login|signup|password_reset|single_sign_on|consent_flow)|login|logout|account\/(access|login_challenge|login_verification)|i\/flow\/two_factor)/i;
const X_POST_URL = /^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]{1,15}\/status\/\d+/i;

const TT_HOME = 'https://www.tiktok.com/foryou';
const TT_UPLOAD = 'https://www.tiktok.com/tiktokstudio/upload';
const TT_HOST = /(^|\.)tiktok\.com$/i;
/** Signing in to TikTok can go through Google, Apple, Facebook or X. */
const TT_SIGN_IN_HOST = /(^|\.)(tiktok\.com|google\.com|apple\.com|facebook\.com|x\.com|twitter\.com)$/i;
const TT_GATED_PATH = /^\/(login|signup|logout|passport|auth)(\/|$)/i;
const TT_VIDEO_URL = /^https:\/\/(www\.)?tiktok\.com\/@[A-Za-z0-9._]+\/(video|photo)\/\d+/i;
/** TikTok Studio, where videos are posted. */
const TT_STUDIO_PATH = /^\/(tiktokstudio|creator-center|upload)(\/|$)/i;

const FB_HOME = 'https://www.facebook.com/';
/** Meta Business Suite's Reels composer: posts as the Page picked at its top. */
const FB_UPLOAD = 'https://business.facebook.com/latest/reels_composer';
const FB_HOST = /(^|\.)facebook\.com$/i;
const FB_SIGN_IN_HOST = /(^|\.)(facebook\.com|meta\.com|fb\.com|messenger\.com)$/i;
const FB_GATED_PATH = /^\/(login|login\.php|checkpoint|two_step_verification|recover|confirmemail|authentication)(\/|$|\?)/i;
const FB_POST_URL = /^https:\/\/(www\.|m\.)?facebook\.com\/(reel\/\d+|watch\/?\?v=|[^/]+\/(videos|posts)\/)/i;
/** Business Suite and the Reels / post composers. */
const isFbComposer = (url: string): boolean => /^business\./i.test(hostOf(url)) || /^\/reels?\/create/i.test(pathOf(url));

const TH_HOME = 'https://www.threads.com/';
// (Threads' "new thread" link, /intent/post, is no longer loaded: the composer opens from the side bar's Create, thOpenComposer.)
const TH_HOST = /(^|\.)threads\.(com|net)$/i;
/** Threads signs in with the Instagram account (or a Meta account). */
const TH_SIGN_IN_HOST = /(^|\.)(threads\.com|threads\.net|instagram\.com|facebook\.com|meta\.com)$/i;
const TH_GATED_PATH = /^\/(login|accounts\/login|challenge|oauth)(\/|$)/i;
const TH_POST_URL = /^https:\/\/(www\.)?threads\.(com|net)\/@[A-Za-z0-9._]+\/post\/[A-Za-z0-9_-]+/i;

const PIN_HOME = 'https://www.pinterest.com/';
const PIN_UPLOAD = 'https://www.pinterest.com/pin-creation-tool/';
/** pinterest.com (with its country subdomains, uk.pinterest.com …) and its country domains. */
const PIN_HOST = /(^|\.)pinterest\.(com|co\.uk|ca|com\.au|de|fr|es|it|jp|com\.mx|pt|at|ch|ie|nz|se|dk|cl|co\.kr|ph)$/i;
const PIN_SIGN_IN_HOST = /(^|\.)(pinterest\.(com|co\.uk|ca|com\.au|de|fr|es|it|jp|com\.mx|pt|at|ch|ie|nz|se|dk|cl|co\.kr|ph)|google\.com|facebook\.com|apple\.com)$/i;
const PIN_GATED_PATH = /^\/(login|signup|password|_\/_\/authentication|oauth)(\/|$)/i;
const PIN_URL = /^https:\/\/([a-z]+\.)?pinterest\.[a-z.]+\/pin\/[A-Za-z0-9_-]+/i;
const PIN_CREATE_PATH = /^\/(pin-creation-tool|pin-builder|idea-pin-builder)(\/|$)/i;

const DC_HOME = 'https://discord.com/channels/@me';
/** Discord's web app (its support, status and developer pages are not it). */
const DC_HOST = /^(www\.|canary\.|ptb\.)?discord\.com$/i;
const DC_SIGN_IN_HOST = /(^|\.)(discord\.com|hcaptcha\.com)$/i;
/** Signing in, verifying, giving an app or a bot access to the account, paying: all the user's. */
const DC_GATED_PATH = /^\/(login|register|verify|reset|authorize|oauth2|billing|activate|ra)(\/|$)/i;
/** An invite link (discord.gg/code, discord.com/invite/code) as the web app's own page for it; null when it is not one. */
const dcInvite = (url: string): string | null => {
  const m = /^https?:\/\/(?:www\.)?(?:discord\.gg|discord\.com\/invite|discordapp\.com\/invite)\/([A-Za-z0-9-]{2,32})\/?(?:[?#].*)?$/i.exec(url.trim());
  return m ? `https://discord.com/invite/${m[1]}` : null;
};

/** What differs between the sites an account's windows can be on. */
interface SiteDef {
  label: string;
  home: string;
  /** Where the AI may act. */
  host: RegExp;
  /** Where the user may go in the window (signing in). */
  signIn: RegExp;
  /** A login / security / consent page: the user's to handle. */
  gated(url: string): boolean;
  domain: string;
}

const RW_HOST = /(^|\.)contentrewards\.com$/i;
/** Content Rewards signs in through Whop, Discord, Google or Apple. */
const RW_SIGN_IN_HOST = /(^|\.)(contentrewards\.com|whop\.com|discord\.com|google\.com|apple\.com)$/i;
const RW_GATED_PATH = /^\/(login|signin|sign-in|signup|auth|oauth)(\/|$)/i;

/** Reddit (2026-12-13): read only, for real stories to retell (reddit_read); no Reddit account needed. */
const RD_HOST = /(^|\.)reddit\.com$/i;
const RD_HOME = 'https://www.reddit.com/';
const RD_GATED_PATH = /^\/(login|register|account\/login)(\/|$)/i;

const SITES: Record<BrowserSite, SiteDef> = {
  reddit: { label: 'Reddit', home: RD_HOME, host: RD_HOST, signIn: RD_HOST, gated: (u) => RD_GATED_PATH.test(pathOf(u)), domain: 'reddit.com' },
  rewards: { label: 'Content Rewards', home: REWARDS_HOME, host: RW_HOST, signIn: RW_SIGN_IN_HOST, gated: (u) => RW_GATED_PATH.test(pathOf(u)), domain: 'contentrewards.com' },
  instagram: { label: 'Instagram', home: HOME, host: IG_HOST, signIn: SIGN_IN_HOST, gated: (u) => GATED_PATH.test(pathOf(u)), domain: 'instagram.com' },
  youtube: { label: 'YouTube', home: YT_HOME, host: YT_HOST, signIn: YT_SIGN_IN_HOST, gated: (u) => YT_GATED_HOST.test(hostOf(u)), domain: 'youtube.com' },
  x: { label: 'X', home: X_HOME, host: X_HOST, signIn: X_SIGN_IN_HOST, gated: (u) => X_GATED_PATH.test(pathOf(u)), domain: 'x.com' },
  tiktok: { label: 'TikTok', home: TT_HOME, host: TT_HOST, signIn: TT_SIGN_IN_HOST, gated: (u) => TT_GATED_PATH.test(pathOf(u)), domain: 'tiktok.com' },
  facebook: { label: 'Facebook', home: FB_HOME, host: FB_HOST, signIn: FB_SIGN_IN_HOST, gated: (u) => FB_GATED_PATH.test(pathOf(u)), domain: 'facebook.com' },
  threads: { label: 'Threads', home: TH_HOME, host: TH_HOST, signIn: TH_SIGN_IN_HOST, gated: (u) => TH_GATED_PATH.test(pathOf(u)), domain: 'threads.com' },
  pinterest: { label: 'Pinterest', home: PIN_HOME, host: PIN_HOST, signIn: PIN_SIGN_IN_HOST, gated: (u) => PIN_GATED_PATH.test(pathOf(u)), domain: 'pinterest.com' },
  discord: { label: 'Discord', home: DC_HOME, host: DC_HOST, signIn: DC_SIGN_IN_HOST, gated: (u) => DC_GATED_PATH.test(pathOf(u)), domain: 'discord.com' },
};

export const siteOfUrl = (url: string): BrowserSite | null => {
  const h = hostOf(url);
  return RD_HOST.test(h) ? 'reddit' : RW_HOST.test(h) ? 'rewards' : IG_HOST.test(h) ? 'instagram' :YT_HOST.test(h) ? 'youtube' : X_HOST.test(h) ? 'x' : TT_HOST.test(h) ? 'tiktok' : FB_HOST.test(h) ? 'facebook' : TH_HOST.test(h) ? 'threads' : PIN_HOST.test(h) ? 'pinterest' : DC_HOST.test(h) ? 'discord' : null;
};
/** The account has this network turned on (Instagram always). */
const NOT_ON = (a: IgAccount, site: Site): string =>
  `${site === 'youtube' ? 'YouTube Shorts' : SITES[site].label} is not turned on for ${a.handle}. Ask the user; they turn it on on the Accounts page (or save_account with ${site}: true once they agree).`;
/** Save an account's settings on one of its networks. */
const saveNet = (id: string, n: Network, v: NetProfile): void => {
  store.saveAccount({ id, [n]: v });
};

export interface Outcome {
  ok: boolean;
  text: string;
  images?: Array<{ data: string; mimeType: string }>;
  /** Lines given once a day that came after the listing (the user's per-platform instructions, Krypt nudges): kept when a wait replaces the listing. */
  notes?: string;
}

interface Tab {
  /** A Krypt Boost note for the head of the next listing (tag health, a skipped session). */
  boostNote?: string;
  accountId: string;
  site: BrowserSite;
  s: Surface;
  /** Chrome accounts: the Chrome profile it runs in. */
  conn?: ChromeConn;
  signedInAs?: string;
  /** YouTube: the Studio channel last seen in this window. */
  channelId?: string;
  channelName?: string;
  /** The page's size at the last listing (for scrolling). */
  vw: number;
  vh: number;
  /** When the last like / save / follow went out. */
  lastCounted: number;
  /** Engagement actions in a row without a real break (for the longer pauses). */
  streak?: number;
  /** Where the mouse was left (each click moves from there). */
  mouse?: { x: number; y: number };
  /** When the page last moved on (a scroll, another page): reading time counts from here. */
  lastMove?: number;
  /** The page last listed (a new one is a move). */
  seenUrl?: string;
  /** The day's-limits line as last shown, minutes left out (it is repeated only when a counted number moves). */
  quotaKey?: string;
  /** When the run clock was last shown on this tab. */
  clockAt?: number;
  /** The post the last like / follow / repost / save went to. */
  lastPost?: string;
  /** X / Threads: the post a Repost menu was last opened on (the menu is drawn outside the post). */
  menuPost?: { url: string; creator: string; at: number };
  /** A post was just sent here: the tab stays open until then so the upload can finish. */
  settleUntil?: number;
  /**
   * What browser_type last put in this upload's caption / description box (reset by each attach). YouTube's Publish
   * button is on the last step, where the description box is no longer on the page: without this the #kryptcc check
   * called a description that ended with #kryptcc "missing".
   */
  caption?: string;
  /** The hub closed this tab (the entry stays so its pacing carries over when it opens again). */
  closed?: boolean;
  /** When a tool last drove this tab (a profile scan leaves a tab in use alone). */
  lastUse?: number;
  /** When this tab was opened (again): how long the session on it has been going. */
  openedAt?: number;
  /** The opening (openedAt) whose first look at the feed is done (settleIn). */
  settledAt?: number;
  /** Discord: when Add Reaction was last pressed here (the emoji pressed next is the reaction). */
  dcPick?: number;
  /** X: listings in a row whose posts carried none of the hidden button names the guards count by. */
  xStrange?: number;
  /** A navigation the guard stopped since the last tool result. */
  blocked: string | null;
  queue: Promise<unknown>;
}

/** Discord: the conversation on screen (pageScript dcChat). theirs / mine = messages written by someone else / by this account. */
interface DcChat {
  dm: boolean;
  guild: string;
  channel: string;
  theirs: number;
  mine: number;
  unknown: number;
  /** The account's own names could be read (without them nobody can say whose a message is). */
  known: boolean;
  /** The account's own messages at the end of what is on screen, since somebody else last wrote. */
  tail?: number;
  /** The server's name (its icon's label). */
  name?: string;
  /** Slow mode's wait is showing under the box. */
  slow?: boolean;
  /** There is a box to type in (a channel the account cannot write in has none). */
  box?: boolean;
}

interface Snap {
  url: string;
  title: string;
  y: number;
  max: number;
  w: number;
  h: number;
  modal: string;
  lang: string;
  me: string | null;
  /** TikTok's security check is showing. */
  captcha?: boolean;
  /** Discord: the words of a limit bar or a "prove yourself" notice on screen ("" = none). */
  limit?: string;
  channel: { id: string; name: string } | null;
  /** X only: posts on screen, and how many of them carry the hidden like / unlike name the guards go by. */
  xPosts?: number;
  xNamed?: number;
  dc?: DcChat | null;
  lines: string[];
  more: number;
}

interface Target {
  gone?: boolean;
  /** Words in the post around it (reading time). */
  words?: number;
  x: number;
  y: number;
  name: string;
  role: string;
  tag: string;
  type: string;
  href: string;
  covered: string;
  dialog: string;
  texts: Array<{ name: string; value: string; dlg?: boolean }>;
  /** The open dialog's text (X: "Replying to @…"). */
  dialogText: string;
  /** It was drawn again by the page since the listing and found by its name. */
  refound?: boolean;
  /** The element's data-testid (X names its buttons this way). */
  testid: string;
  /** aria-pressed="true" (TikTok's like / favorite buttons when already on). */
  pressed?: boolean;
  editable: boolean;
  value: string;
  lang: string;
  url: string;
  postUrl: string;
  creator: string;
  /** The thread a comment or message sent from here goes into (pageScript threadOf). */
  thread?: string;
  dc?: DcChat | null;
}

interface Focus {
  editable: boolean;
  name?: string;
  value?: string;
  search?: boolean;
  multiline?: boolean;
  dialog?: string;
  url?: string;
  postUrl?: string;
  creator?: string;
  /** The thread a message or comment typed here goes into (pageScript threadOf). */
  thread?: string;
  lang?: string;
  dc?: DcChat | null;
}

interface Deps {
  onStatus(s: BrowserStatus[]): void;
  log(level: 'info' | 'warn' | 'error', message: string): void;
}

const tabs = new Map<string, Tab>();
let deps: Deps = { onStatus: () => {}, log: () => {} };

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** How long a pressed upload button gets to open its file chooser (the extension waits the same). */
const CHOOSER_WAIT_MS = 8000;
const rand =(a: number, b: number): number => a + Math.random() * (b - a);

export function init(d: Deps): void {
  deps = d;
}

// ── Where an account's Instagram runs ──────────────────────────────────────
/** A page the tools can read and send real input to: a tab in the user's own Chrome. */
interface Surface {
  kind: 'chrome';
  /** What results call it. */
  place: string;
  alive(): boolean;
  url(): Promise<string>;
  /** Open it (where it already is, or on Instagram's home) or go to a page. */
  load(url?: string): Promise<void>;
  /** Run an expression next to the page script, in a world the page's own scripts can't see. */
  evaluate<T>(expr: string): Promise<T>;
  cdp<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
  /**
   * For upload buttons that only make their file input when pressed (Meta Business Suite's "Add Video"): hold back the
   * system file dialog, run `press` (a real click on the button), and give the chooser that opens these files.
   * False when pressing opened no chooser.
   */
  chooseFiles(press: () => Promise<void>, files: string[]): Promise<boolean>;
  cookies(): Promise<{ loggedIn: boolean; userId?: string }>;
  back(): Promise<boolean>;
  reveal(focus: boolean): Promise<void>;
  close(force?: boolean): void;
}

const keyOf = (accountId: string, site: BrowserSite): string => `${accountId}|${site}`;
const tabOf = (accountId: string, site: BrowserSite): Tab | undefined => tabs.get(keyOf(accountId, site));
const tabsOf = (accountId: string): Array<[string, Tab]> => [...tabs].filter(([, t]) => t.accountId === accountId);
/** A tab that is open: its Chrome profile is connected and the hub has not closed it since. */
const isOpen = (t: Tab): boolean => t.s.alive() && !t.closed;
/** The hub closes one of its tabs. */
function closeIt(t: Tab): void {
  t.s.close();
  t.closed = true;
}
/** Marketo tabs open right now (Setup > Performance). */
export const openTabCount = (): number => [...tabs.values()].filter(isOpen).length;

function newTab(a: IgAccount, site: BrowserSite, surface: (tab: Tab) => Surface, conn?: ChromeConn): Tab {
  const tab = { accountId: a.id, site, conn, lastCounted: 0, blocked: null, vw: 1280, vh: 800, queue: Promise.resolve() } as Tab;
  tab.s = surface(tab);
  tabs.set(keyOf(a.id, site), tab);
  return tab;
}

const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};
const pathOf = (url: string): string => {
  try {
    return new URL(url).pathname;
  } catch {
    return '';
  }
};

// ── The user's own Chrome, through the extension ───────────────────────────
const CHROME_ERRORS: Array<[RegExp, string]> = [
  [/^STOPPED_BY_USER/, 'The user paused AI control in Chrome (Cancel on its "Krypt Marketo started debugging this browser" bar, or Pause in the extension). Stop here and ask them. It unlocks after 5 minutes, or when they press Resume in the extension.'],
  [/^NO_TAB/, 'The tab in Chrome was closed. browser_open opens it again.'],
  [/^NOT_INSTAGRAM/, 'The Chrome tab is not on instagram.com. browser_open goes back to Instagram.'],
  [/^NOT_YOUTUBE/, 'The Chrome tab is not on youtube.com. browser_open with site "youtube" goes back to YouTube Studio.'],
  [/^NOT_X/, 'The Chrome tab is not on x.com. browser_open with site "x" goes back to X.'],
  [/^NOT_TIKTOK/, 'The Chrome tab is not on tiktok.com. browser_open with site "tiktok" goes back to TikTok.'],
  [/^NOT_FACEBOOK/, 'The Chrome tab is not on facebook.com. browser_open with site "facebook" goes back to Facebook.'],
  [/^NOT_THREADS/, 'The Chrome tab is not on threads.com. browser_open with site "threads" goes back to Threads.'],
  [/^NOT_PINTEREST/, 'The Chrome tab is not on pinterest.com. browser_open with site "pinterest" goes back to Pinterest.'],
  [/^Unknown command chooser/, 'The Krypt Marketo extension in Chrome is an older version that cannot use this uploader (it needs 0.7). The user reloads it (chrome://extensions > Krypt Marketo > the reload arrow), then try again.'],
  [/^Unknown site/,'The Krypt Marketo extension in Chrome is an older version without this site. The user reloads it (chrome://extensions > Krypt Marketo > reload), then try again.'],
  [/^ATTACH_FAILED/, 'Chrome would not let Krypt Marketo control the tab. If DevTools is open on that tab the user closes it; then try again.'],
  [/^NOT_ALLOWED/, 'The Chrome extension does not allow that.'],
];

function chromeError(e: unknown): Error {
  const m = (e as Error)?.message ?? String(e);
  return new Error(CHROME_ERRORS.find(([re]) => re.test(m))?.[1] ?? m);
}

/**
 * Setup > Performance: how new Marketo windows open in Chrome. Nothing is added for today's settings (the extension's
 * own 1320x920 window). One window: not while one of this Chrome profile's tabs has a post going up (a tab put behind
 * another one is hidden, and a hidden upload slows down).
 */
function openLayout(conn: ChromeConn): Record<string, unknown> {
  const v = perf.values();
  const out: Record<string, unknown> = {};
  if (v.windowSize !== 'normal') Object.assign(out, { width: WINDOW_SIZES[v.windowSize].w, height: WINDOW_SIZES[v.windowSize].h });
  if (v.oneWindow && ![...tabs.values()].some((t) => t.conn === conn && isOpen(t) && (t.settleUntil ?? 0) > Date.now())) out.oneWindow = true;
  return out;
}

function chromeSurface(conn: ChromeConn, site: BrowserSite): Surface {
  /** The isolated world the page script lives in, for the document now showing. */
  let world: number | null = null;
  const cdp = async <T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> => {
    try {
      return await conn.send<T>('cdp', { method, params, site }, 30_000);
    } catch (e) {
      throw chromeError(e);
    }
  };
  return {
    kind: 'chrome',
    place: `${SITES[site].label} tab in Chrome`,
    alive: () => conn.alive,
    url: async () => (await conn.send<{ url: string }>('info', { site })).url,
    async load(url) {
      world = null;
      try {
        await conn.send('open', { url, site, ...openLayout(conn) }, 40_000);
      } catch (e) {
        throw chromeError(e);
      }
      await sleep(rand(900, 1500));
    },
    async evaluate<T>(expr: string): Promise<T> {
      for (let attempt = 0; ; attempt++) {
        try {
          if (world === null) {
            const tree = await cdp<{ frameTree: { frame: { id: string } } }>('Page.getFrameTree');
            world = (await cdp<{ executionContextId: number }>('Page.createIsolatedWorld', { frameId: tree.frameTree.frame.id, worldName: 'krypt-marketo' })).executionContextId;
          }
          const r = await cdp<{ result: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } }>('Runtime.evaluate', {
            expression: `${PAGE_SCRIPT}\n${expr}`,
            contextId: world,
            returnByValue: true,
            awaitPromise: true,
          });
          if (r.exceptionDetails) throw new Error(`The page script failed: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? 'unknown error'}`);
          return r.result.value as T;
        } catch (e) {
          // A new page is a new world: the old id is gone. Make one and ask again.
          if (attempt === 0 && world !== null && /context|world|frame/i.test((e as Error).message)) {
            world = null;
            continue;
          }
          throw e;
        }
      }
    },
    cdp,
    async chooseFiles(press, files) {
      // The extension holds back Chrome's file dialog ("arm"), then hands the chooser the files ("set").
      try {
        await conn.send('chooser', { site, op: 'arm' });
      } catch (e) {
        throw chromeError(e);
      }
      try {
        await press();
        return (await conn.send<{ attached: boolean }>('chooser', { site, op: 'set', files }, CHOOSER_WAIT_MS + 10_000)).attached;
      } catch (e) {
        void conn.send('chooser', { site, op: 'off' }, 3000).catch(() => {});
        throw chromeError(e);
      }
    },
    // Content Rewards: whether it is signed in is read off the page (rewardsHead), not from cookies.
    cookies: async () => (site === 'rewards' || site === 'reddit' ? { loggedIn: true } : site === 'youtube' ? { loggedIn: conn.ytLoggedIn } : isNetwork(site) ? { loggedIn: conn.net[site].loggedIn, userId: conn.net[site].userId } : { loggedIn: conn.loggedIn, userId: conn.userId }),
    async back() {
      try {
        await conn.send('back', { site });
        return true;
      } catch {
        return false;
      }
    },
    async reveal(focus) {
      if (focus) await conn.send('show', { site }).catch(() => {});
    },
    close: () => void conn.send('close', { site }).catch(() => {}),
  };
}

/** The extension reported something about a Chrome profile. */
export function onChromeEvent(conn: ChromeConn, ev: ChromeEvent): void {
  for (const t of tabs.values()) {
    if (t.conn !== conn) continue;
    if (ev.type === 'blocked' && ev.site === t.site) t.blocked = ev.url;
    // The entry stays (closed): its pacing and a post still going up carry over when the profile connects again (ensureTab).
    if (ev.type === 'gone') t.closed = true;
  }
  if (ev.type !== 'blocked') broadcastSoon();
}

/** Tab events come in bursts (every page change): the hub window hears about them at most a few times a second. */
let broadcastTimer: NodeJS.Timeout | null = null;
function broadcastSoon(): void {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    void broadcast();
  }, 300);
}

const OUTDATED_EXT = 'The Krypt Marketo extension in that Chrome profile is an older version without this site (YouTube needs 0.2, X 0.3, TikTok 0.4, Facebook, Threads and Pinterest 0.5, Content Rewards 0.10, Discord 1.2). The user reloads it: chrome://extensions > Krypt Marketo > the reload arrow (or Load unpacked again from the folder the Accounts page shows). Then try again.';

/**
 * The Chrome profile an account runs in. When the user picked one for it and that profile is not open, the hub opens
 * it (Chrome starts if it has to) and waits for its extension to connect, so an unattended run does not stop there.
 */
async function chromeFor(a: IgAccount): Promise<ChromeConn> {
  try {
    return chrome.pick(a, store.get().igAccounts);
  } catch (e) {
    // Opened now, or already on its way (opened a moment ago, or the hub itself just started): wait for it to connect.
    // A cold Chrome start on a slow or just-woken PC can take more than a minute.
    if (!chrome.openFor(a) && !chrome.comingUp(a)) throw e;
    for (let i = 0; i < 90; i++) {
      await sleep(1000);
      const c = chrome.match(a, store.get().igAccounts);
      if (c) return c;
    }
    throw e;
  }
}

/** Which proxy settings each Chrome connection has been given (a signature of where its traffic goes). */
const chromeProxySig = new WeakMap<ChromeConn, string>();

/**
 * Before anything loads in a Chrome profile: it is on this profile's proxy (or ours is taken away when the profile
 * has none), and a recent check from inside that Chrome profile saw the sticky IP. Throws, and nothing loads, if not.
 */
async function chromeProxyGate(who: string, conn: ChromeConn, forProfile?: string): Promise<void> {
  const dir = chrome.dirOf(conn);
  // Its own proxy (Setup > Performance, a proxy for each Chrome profile), else the Marketo profile's. Read for another
  // profile (Multi run > Chrome profiles): that profile's proxy, never the open one's.
  const eff = forProfile ? proxy.effectiveForProfile(forProfile) : proxy.effectiveFor(dir, perf.values().proxyPerChrome);
  const p = eff.p;
  const other = dir ? proxy.chromeDirsOfOthers().get(dir) : undefined;
  const name = chrome.nameOfDir(dir ?? undefined) || dir || 'that Chrome profile';
  if (other && (p || other.proxied))
    throw new Error(`${who} runs in the Chrome profile "${name}", which the Marketo profile "${other.name}" also uses. ${p ? 'This profile has a proxy' : `"${other.name}" has a proxy`}, and a Chrome profile can only be on one proxy: the user gives each Marketo profile its own Chrome profile (Setup page, Chrome profile).`);
  if (!p) {
    // A Chrome profile this profile uses that still carries a proxy we set (for a profile since switched off): take it away.
    if (chromeProxySig.get(conn) !== eff.sig && versionAtLeast(conn.version, '0.9')) {
      await conn.send('proxy', { on: false }, 10_000).catch(() => {});
      chromeProxySig.set(conn, eff.sig);
    }
    return;
  }
  if (!versionAtLeast(conn.version, '0.9'))
    throw new Error(`This profile has a proxy, and the Krypt Marketo extension in "${name}" is too old to use one (it needs 0.9). The user reloads it: chrome://extensions > Krypt Marketo > the reload arrow. Nothing opened, so nothing went out from this computer's own IP.`);
  if (chromeProxySig.get(conn) !== eff.sig) {
    const r = await conn.send<{ on: boolean; control?: string }>('proxy', await proxy.forChrome(eff.owner), 10_000);
    if (!r?.on)
      throw new Error(`Chrome would not take this profile's proxy in "${name}"${r?.control === 'controlled_by_other_extensions' ? ': another extension (a VPN or proxy extension) controls the proxy there. The user turns that extension off in that Chrome profile' : r?.control === 'not_controllable' ? ': a policy on this computer controls the proxy' : ''}. Nothing opened.`);
    chromeProxySig.set(conn, eff.sig);
  }
  const key = `chrome:${dir ?? conn.key ?? conn.id}`;
  if (proxy.chromeVerified(key, eff.owner)) return;
  const r = await conn
    .send<{ ip: string; country?: string; city?: string }>('ipcheck', {}, 25_000)
    .then((x) => ({ ok: !!x?.ip, ...x }), (e: Error) => ({ ok: false, error: e.message }));
  const why = proxy.refusal(proxy.record(r, eff.owner));
  if (why) throw new Error(eff.owner.includes('::') ? why.replace(/This profile's proxy/g, `The proxy of Chrome profile ${dir}`).replace(/Multi run page \(Proxy\)|Multi run page, Proxy/g, 'Multi run page, Chrome profile proxies') : why);
  proxy.markVerified(key, eff.owner);
}

const versionAtLeast = (v: string, min: string): boolean => {
  const a = v.split('.').map((x) => Number(x) || 0);
  const b = min.split('.').map((x) => Number(x) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
};

// ── Setup > Performance: Chrome profiles open at once, and letting go of a platform's tab ──────────
/** When each Chrome profile was last driven, and the platform it was last driven on. */
const connUse = new Map<ChromeConn, { at: number; site: BrowserSite }>();

/** A tool is about to drive this Chrome profile on this platform. */
function noteUse(conn: ChromeConn, site: BrowserSite): void {
  const prev = connUse.get(conn);
  connUse.set(conn, { at: Date.now(), site });
  // The AI moved to another platform in this Chrome profile: stop driving the last one's tab (Chrome's "debugging"
  // bar goes and the page stops being held as focused), unless a post is still going up there.
  if (!prev || prev.site === site || !perf.values().detachOnSwitch) return;
  const settling = [...tabs.values()].some((t) => t.conn === conn && t.site === prev.site && isOpen(t) && (t.settleUntil ?? 0) > Date.now());
  if (!settling) void conn.send('detachSite', { site: prev.site }, 5000).catch(() => {});
}

/** Nothing must close in this Chrome profile now: a post going up, an approval waiting, or a Content Rewards submission due. */
function connBusy(conn: ChromeConn): boolean {
  const now = Date.now();
  const open = [...tabs.values()].filter((t) => t.conn === conn && isOpen(t));
  if (open.some((t) => (t.settleUntil ?? 0) > now || ytUploading(t))) return true;
  const ids = new Set(open.map((t) => t.accountId));
  const handles = store.get().igAccounts.filter((x) => ids.has(x.id)).map((x) => x.handle);
  if (approvals.all().some((x) => (x.state === 'pending' || x.state === 'approved') && handles.some((h) => sameHandle(h, x.handle)))) return true;
  // store.submissions() first turns past-deadline ones to missed, so a stale "due" never keeps a profile open.
  return store.submissions().some((x) => x.status === 'due' && ids.has(x.accountId));
}

/**
 * At most N Chrome profiles with Marketo tabs open (Setup > Performance): before a profile with none opens one, the
 * least recently driven idle profile's Marketo tabs close (the user's own tabs are never touched). A soft cap: when
 * every open profile is busy, it opens anyway and says so in the log.
 */
function makeRoom(conn: ChromeConn): void {
  const max = perf.values().maxChromeProfiles;
  if (!(max > 0)) return;
  const live = new Set([...tabs.values()].filter((t) => t.conn && isOpen(t)).map((t) => t.conn!));
  if (live.has(conn) || live.size < max) return;
  const idle = [...live].filter((c) => !connBusy(c)).sort((x, y) => (connUse.get(x)?.at ?? 0) - (connUse.get(y)?.at ?? 0));
  const over = live.size - max + 1;
  if (idle.length < over) deps.log('info', `[browser] ${live.size} Chrome profiles are open and busy: opening one more than the ${max} set (Setup > Performance)`);
  for (const c of idle.slice(0, over)) {
    let n = 0;
    for (const t of tabs.values())
      if (t.conn === c && isOpen(t)) {
        closeIt(t);
        n++;
      }
    connUse.delete(c);
    // Opened again later, its first page waits for a fresh IP check.
    const dir = chrome.dirOf(c);
    proxy.forgetVerified(`chrome:${dir ?? c.key ?? c.id}`);
    deps.log('info', `[browser] closed ${n} Marketo tab(s) in Chrome profile ${chrome.nameOfDir(dir ?? undefined) || dir || `#${c.id}`}: at most ${max} open at once (Setup > Performance)`);
  }
  void broadcast();
}

async function ensureTab(a: IgAccount, site: BrowserSite, url?: string): Promise<Tab> {
  let tab = tabOf(a.id, site);
  // Every account runs in a real Chrome profile (the built-in browser was removed: it failed too often).
  const conn = await chromeFor(a);
  if (!conn.sites.includes(site)) throw new Error(OUTDATED_EXT);
  makeRoom(conn);
  // The profile's proxy first: nothing loads before it is in place and checked.
  await chromeProxyGate(a.handle, conn);
  let carry: Partial<Tab> | null = null;
  if (tab && (!tab.s.alive() || tab.conn !== conn)) {
    // Chrome connected again (an extension reload, a Chrome restart, the pipe dropping after sleep), or the account moved
    // to another Chrome profile: a new connection, but the pacing and a post still going up carry over.
    const { lastCounted, streak, lastMove, lastPost, menuPost, settleUntil, lastUse } = tab;
    carry = { lastCounted, streak, lastMove, lastPost, menuPost, settleUntil, lastUse };
    tabs.delete(keyOf(a.id, site));
    tab = undefined;
  }
  const t = tab ?? newTab(a, site, () => chromeSurface(conn, site), conn);
  if (carry) Object.assign(t, carry);
  if (url && (t.settleUntil ?? 0) > Date.now())
    throw new Error(`A post is still going up in this ${SITES[site].label} tab: opening another page here now can lose it. browser_wait with site "${site}" and look again until the upload is gone.`);
  // Always through the extension's open: a tab the user (or browser_close) closed is opened again, and one that is still
  // there only comes to the front, on the page it is on (it never navigated without a url).
  await t.s.load(url);
  if (t.closed !== false) t.openedAt = Date.now();
  t.closed = false;
  await t.s.reveal(false);
  void broadcast();
  return t;
}

async function statusOf(a: IgAccount): Promise<BrowserStatus> {
  const yt = !!a.youtube?.enabled;
  const c = chrome.match(a, store.get().igAccounts);
  return {
    accountId: a.id,
    handle: a.handle,
    via: 'chrome',
    connected: !!c,
    open: !!c?.tabOpen,
    loggedIn: !!c?.loggedIn,
    signedInAs: c?.loggedIn ? c.me : undefined,
    url: c?.tabOpen ? c.tabUrl : undefined,
    ...(yt ? { youtube: { open: !!c?.ytTabOpen, loggedIn: !!c?.ytLoggedIn, outdated: !!c && !c.sites.includes('youtube'), url: c?.ytTabOpen ? c.ytTabUrl : undefined } } : {}),
    ...Object.fromEntries(
      NETWORKS.filter((n) => netOf(a, n)?.enabled).map((n): [Network, NetStatus] => {
        const k = c?.net[n];
        return [n, { open: !!k?.tabOpen, loggedIn: !!k?.loggedIn, signedInAs: k?.loggedIn ? k.me : undefined, outdated: !!c && !c.sites.includes(n), url: k?.tabOpen ? k.tabUrl : undefined }];
      }),
    ),
  };
}

export async function statusAll(): Promise<BrowserStatus[]> {
  return Promise.all(store.get().igAccounts.map(statusOf));
}

async function broadcast(): Promise<void> {
  try {
    deps.onStatus(await statusAll());
  } catch {
    /* the hub is closing */
  }
}

// ── What the user does from the hub ────────────────────────────────────────
export async function openForUser(accountId: string, url?: string, site?: Site): Promise<void> {
  const a = store.findAccount(accountId);
  const found = url ? siteOfUrl(url) : null;
  const s: Site = site ?? (found && found !== 'rewards' && found !== 'reddit' ? found : null) ?? 'instagram';
  if (url && !(SITES[s].host.test(hostOf(url)) && /^https:/i.test(url))) throw new Error(`Only ${SITES[s].domain} pages open here.`);
  if (!siteOn(a, s)) throw new Error(`${s === 'youtube' ? 'YouTube Shorts' : SITES[s].label} is not turned on for ${a.handle}. Edit the account to turn it on.`);
  const tab = await openInTurn(a, s, url);
  await tab.s.reveal(true);
}

/**
 * ensureTab in the tab's turn: a page is never loaded under an action still going on in that tab (a caption being
 * typed, a Post click waiting for its upload), and two opens of one tab never race each other. YouTube also waits for
 * the Chrome profile's shared YouTube tab.
 */
function openInTurn(a: IgAccount, site: BrowserSite, url?: string): Promise<Tab> {
  const prev = tabOf(a.id, site);
  const go = (): Promise<Tab> => {
    const now = tabOf(a.id, site);
    if (url && now && (now.settleUntil ?? 0) > Date.now())
      return Promise.reject(new Error(`A post is still going up in this ${SITES[site].label} tab: opening another page here now can lose it. browser_wait with site "${site}" and look again until the upload is gone.`));
    return ensureTab(a, site, url);
  };
  const inTab = (): Promise<Tab> => (prev ? serial(prev, go) : go());
  const turn = (): Promise<Tab> => serialOn(`open|${keyOf(a.id, site)}`, inTab);
  return site === 'youtube' && prev?.conn ? serialOn(`yt|${prev.conn.id}`, turn) : turn();
}

export function closeTab(accountId: string, site?: BrowserSite): void {
  for (const [, tab] of tabsOf(accountId)) if ((!site || tab.site === site) && isOpen(tab)) closeIt(tab);
}

/** A deleted account: Marketo lets go of its Chrome tabs (Chrome keeps its own sign-ins). */
export function forget(accountId: string): void {
  for (const [key] of tabsOf(accountId)) tabs.delete(key);
  void broadcast();
}

export function closeAll(): void {
  tabs.clear();
  // Chrome tabs stay open; the hub just stops controlling them.
  chrome.releaseAll();
}

// ── Page access ────────────────────────────────────────────────────────────
const inPage = <T>(tab: Tab, expr: string): Promise<T> => tab.s.evaluate<T>(expr);
const cdp = <T = unknown>(tab: Tab, method: string, params: Record<string, unknown> = {}): Promise<T> => tab.s.cdp<T>(method, params);

/**
 * The pause before a like / save / follow / repost: uneven, and after a few in a row now and then a longer break, the
 * way a person reads, scrolls on and comes back. Bursts of quick actions are what get accounts checkpointed (Threads
 * asked @yuhgodev to confirm it was human after ~17 actions in 3.5 minutes, 2026-11-22).
 */
async function engagePause(tab: Tab): Promise<void> {
  const since = Date.now() - tab.lastCounted;
  tab.streak = since < 90_000 ? (tab.streak ?? 0) + 1 : 0;
  let want = rand(7000, 16000);
  if (tab.streak >= 3 && Math.random() < 0.35) {
    want = rand(20000, 45000);
    tab.streak = 0;
  }
  if (want > since) await sleep(want - since);
}

/** A web address as Threads would turn it into a link (a bare domain like krypt.cc/tools counts). */
const LINK_RE = /(https?:\/\/\S+|\bwww\.\S+|\b[a-z0-9][a-z0-9-]*\.(com|cc|io|net|org|gg|app|dev|co|ai|xyz|me|tv|ly|link|sh|so|to|us|uk)(\/\S*)?(?=$|[\s),.!?]))/i;
/** Text with links, tags, case and punctuation taken out, to tell a copied caption from a new one. */
const plainText = (s: string): string =>
  s
    .toLowerCase()
    .replace(new RegExp(LINK_RE.source, 'gi'), ' ')
    .replace(/#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/**
 * Why a Threads post or reply can't go out as written (null = fine). Threads is the harshest about new accounts that post
 * links and the same promo everywhere: posts never carry a link (it goes in our own first reply, after warm-up), one
 * topic tag at most, no YouTube "#Shorts", and never the reel's caption word for word from another platform.
 */
function threadsTextRule(a: IgAccount, kind: 'post' | 'comment', text: string, thread: string): string | null {
  const warm = planFor(a, store.get().sessions, undefined, 'threads').phase.id !== 'active';
  if (LINK_RE.test(text)) {
    if (kind === 'post')
      return `No links in a Threads post: post it without the address${warm ? '. During the Threads warm-up (until the Active phase) no links go anywhere on Threads' : '; the link can go in our own first reply under it'}. Naming the product is fine (a name like pump.fun is written without the dot).`;
    if (warm) return 'No links on Threads during its warm-up (until the Active phase): send the reply without the address.';
    const me = netOf(a, 'threads')?.handle;
    const owner = /threads\.(?:com|net)\/@([\w.]+)\/post\//i.exec(thread)?.[1];
    if (!me || !owner || !sameHandle(owner, me)) return 'Links only go in replies on our own Threads posts, never under someone else\'s: send it without the address.';
  }
  if (kind === 'post') {
    if (/#shorts\b/i.test(text)) return '"#Shorts" is YouTube\'s tag: take it out and post again.';
    const tags = text.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? [];
    if (tags.length > 1) return `Threads takes one topic tag per post and this has ${tags.length}: keep the one that fits best (or none) and take the rest out.`;
    // The same caption as the reel (it goes on every platform) or another platform's post: Threads gets its own text.
    const mine = plainText(text);
    if (mine.length >= 25) {
      const d = store.get();
      const others = [...d.reels.map((r) => r.caption ?? ''), ...d.posts.filter((p) => p.site !== 'threads').map((p) => (p as { text?: string }).text ?? '')];
      if (others.some((o) => o && plainText(o) === mine))
        return "This is the reel's caption word for word, the same text as on the other platforms. Write Threads its own: one or two short lines like people type there (a question or a take), no link, at most one tag.";
    }
  }
  return null;
}

/** Text-first platforms: the post has to be read before acting on it (videos make their own time by playing). */
const READ_SITES = new Set<BrowserSite>(['threads', 'x', 'pinterest', 'facebook', 'discord']);

/** How long reading a post of this many words takes a person: a glance, then about 4 words a second. */
const readMs = (words: number): number => Math.min(35_000, rand(3000, 5500) + Math.min(words, 400) * rand(180, 260));

const clockOf = (t: number): string => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const dayClockOf = (t: number): string => new Date(t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** Pages a platform shows when it wants proof the account is a person (a login page is not one). */
const HUMAN_CHECK_PATH = /^\/(accounts\/suspended|challenge|checkpoint|account\/access)\b/i;

/** A platform asked this account to prove it is human: record it, so the platform stays read-only for a while (shared/humanCheck.ts). */
async function noteHumanCheck(tab: Tab, a: IgAccount, url: string, captcha?: boolean): Promise<void> {
  if (tab.site === 'rewards' || tab.site === 'reddit' || tab.site === 'youtube') return;
  // TikTok's puzzle on its own login form is part of signing in.
  if (captcha && SITES[tab.site].gated(url) && !HUMAN_CHECK_PATH.test(pathOf(url))) captcha = false;
  if (!captcha && !HUMAN_CHECK_PATH.test(pathOf(url))) return;
  // A code or approval step while signing in is not a check on a working account: only a signed-in one counts.
  if (!(await tab.s.cookies().catch(() => ({ loggedIn: false }))).loggedIn) return;
  const fresh = store.findAccount(a.id);
  const was = Date.parse(fresh.humanCheck?.[tab.site] ?? '');
  // The same check seen again while it is still up is not a new one.
  if (Number.isFinite(was) && Date.now() - was < 30 * 60_000) return;
  store.saveAccount({ id: a.id, humanCheck: { ...(fresh.humanCheck ?? {}), [tab.site]: new Date().toISOString() } });
  deps.log('warn', `[browser] ${a.handle} ${SITES[tab.site].label} asked it to prove it is human (${pathOf(url) || 'a puzzle'}): read-only there for ${HUMAN_CHECK_HOURS}h`);
}

/** How often a run on a platform only reads (people often open an app and just scroll): Threads one in four, the rest one in six. */
const BROWSE_ODDS = (site: Site): number => (site === 'threads' ? 0.25 : site === 'youtube' ? 0 : 1 / 6);
/** Browse-only runs, per account and platform. Rolled when get_today plans the run and held for 90 minutes. */
const browseRuns = new Map<string, { on: boolean; until: number }>();
export function browseRun(a: IgAccount, site: Site): { on: boolean; until: number } {
  const now = Date.now();
  const key = `${a.id}|${site}`;
  let r = browseRuns.get(key);
  if (!r || r.until <= now) {
    r = { on: Math.random() < BROWSE_ODDS(site), until: now + 90 * 60_000 };
    browseRuns.set(key, r);
  }
  return r;
}

/** A browse-only run is going on this platform now (only looks: never rolls a new one). */
export function browseOn(a: Pick<IgAccount, 'id'>, site: BrowserSite): boolean {
  const r = browseRuns.get(`${a.id}|${site}`);
  return !!r?.on && r.until > Date.now();
}

/** The refusal while a platform is read-only after a human check (null = no hold). */
function humanCheckHold(a: IgAccount, site: BrowserSite): string | null {
  if (site === 'youtube' || site === 'rewards' || site === 'reddit') return null;
  const until = humanCheckUntil(a, site);
  if (!until) return null;
  const L = SITES[site].label;
  const r = restUntil(a, site) ? a.rest?.[site] : undefined;
  if (r) return `${holdReason(a, site, L)}. Until ${dayClockOf(until)} the hub keeps ${L} to watching only for ${a.handle}: watch and scroll, no likes, follows, comments, reposts or posts (watching is what rebuilds the trust). Close this session with log_session and move on.`;
  return `${L} asked ${a.handle} to prove it is human (${clockOf(Date.parse(a.humanCheck?.[site] ?? ''))}). For ${HUMAN_CHECK_HOURS} hours after, the hub keeps ${L} read-only: scroll and read only, no likes, follows, replies, reposts or posts, until ${dayClockOf(until)}. Close this session with log_session and move on.`;
}

// ── TikTok: likes that do not stick (user, 2026-12-12) ─────────────────────────────────────────────
// A like from the hub's Chrome that TikTok shows and then takes back (or that is gone when the video comes round
// again) means TikTok's risk system has stopped trusting this browser session for the account. The hub stops every
// action there for days (shared/rest.ts), watching only, and brings the account back slowly.

/** The least time between two TikTok likes from one account: people like one video in several, not one after another. */
const TT_LIKE_GAP_MS = 40_000;
const ttLastLike = new Map<string, number>();

/** Put the account on a rest on this platform, tell the user on Home, and say what happened. */
function startRest(a: IgAccount, site: Site, reason: string): string {
  const fresh = store.findAccount(a.id);
  const r = newRest(fresh.rest?.[site], reason);
  store.saveAccount({ id: a.id, rest: { ...(fresh.rest ?? {}), [site]: r } });
  const L = SITES[site as BrowserSite]?.label ?? site;
  deps.log('warn', `[browser] ${a.handle} ${L}: ${reason}. Resting ${restDays(r)} days (rest number ${r.strikes}), watching only until ${r.until}`);
  notices.add({
    id: `rest-${a.id}-${site}`,
    level: 'warn',
    text: `${L} quietly stopped taking ${a.handle}'s actions (${reason}). Marketo is resting it there for ${restDays(r)} days: watching only, no likes, follows, comments or posts. Then the numbers stay small for ${4} more days.`,
    fix: 'Nothing to do. Use that account on your phone normally if you like (that helps). To end the rest early, tell Kip.',
    page: 'accounts',
  });
  return `STOP: ${reason}. That means ${L} has stopped trusting this browser session for ${a.handle}; pushing on is how it turns into a shadowban. The hub has put ${a.handle} on a ${restDays(r)}-day rest on ${L}: watching only, nothing liked, followed, commented or posted, until ${dayClockOf(Date.parse(r.until))}. Nothing was counted. Close this session with log_session and move on to the next platform.`;
}

/** This account liked this TikTok video through the hub in the last week. */
/** A Krypt Network tag goes on new posts (Krypt Boost Mode is on): the attach answers ask for it only then. */
const boostTag = (): boolean => store.get().settings.kryptBoost !== false;
/** The attach answers' words for it on a platform: one tag from the ones not paused there, a different one each post. */
const tagAsk = (site: Site): string => {
  const tags = postTagsFor(site);
  return tags.length ? `one Krypt Network tag (one of ${tags.join(' ')}, a different one each post)` : '';
};

function likedBefore(a: IgAccount, site: Site, url: string): boolean {
  if (!url) return false;
  // TikTok: only a link to one video says which one (a For You like with no link is kept under the feed's address,
  // and the next one there would look like the same video liked again: a wrong rest, release audit).
  if (site === 'tiktok' && !/tiktok\.com\/@[^/]+\/(video|photo)\/\d+/i.test(url)) return false;
  const key = store.canonicalUrl(url);
  const since = Date.now() - 7 * 86_400_000;
  return store.get().sessions.some((s) => (s.site ?? 'instagram') === site && s.handle === a.handle && Date.parse(s.startedAt) > since && s.items?.some((i) => i.url === key && i.actions.includes('like')));
}

/** When this account last posted on the platform (a Post click not yet confirmed counts too). */
function lastPostAt(a: IgAccount, site: Site): number {
  const d = store.get();
  let last = Math.max(postClicks.get(`${a.id}|${site}`) ?? 0, site === 'youtube' ? 0 : lastPostClickAt(d.sessions, a, site));
  for (const r of d.reels) {
    const at = linkOn(r, site)?.at;
    if (at && (!r.postedBy || sameHandle(r.postedBy, a.handle))) last = Math.max(last, Date.parse(at) || 0);
  }
  for (const p of d.posts) if (p.site === site && p.postedAt && sameHandle(p.handle, a.handle)) last = Math.max(last, Date.parse(p.postedAt) || 0);
  return last <= Date.now() + 60_000 ? last : 0;
}

/** The quiet time after a post here that is still going (5 to 10 minutes of only reading), or null. */
function quietAfterPost(a: IgAccount, site: BrowserSite): { posted: number; until: number; min: number } | null {
  if (site === 'rewards' || site === 'reddit' || site === 'youtube') return null;
  const posted = lastPostAt(a, site);
  const until = posted ? posted + (5 + (Math.floor(posted / 1000) % 6)) * 60_000 : 0;
  const now = Date.now();
  return until > now ? { posted, until, min: Math.max(1, Math.ceil((until - now) / 60_000)) } : null;
}

/**
 * Lines every page answer carries under its header: the run's clock, and a quiet time that is going on here. Both
 * were things the AI could only find out by being refused (59 refused clicks in 15 quiet times, measured).
 */
function headExtras(tab: Tab, a: IgAccount): string[] {
  const out: string[] = [];
  // The clock every 5 minutes, and every time near the end or when time is up (token swarm 2026-12-12: it was on
  // every answer and changed far less often).
  const clock = hubWorking ? '' : runClock.line();
  if (clock && (/wrap up|time is up/.test(clock) || Date.now() - (tab.clockAt ?? 0) >= 5 * 60_000)) {
    out.push(clock);
    tab.clockAt = Date.now();
  }
  if (tab.boostNote) {
    out.push(tab.boostNote);
    tab.boostNote = '';
  }
  const q = quietAfterPost(a, tab.site);
  if (q) out.push(`QUIET until ${clockOf(q.until)} (${q.min} min) after the post here: read, watch, answer comments on our own post. No likes, follows, saves or reposts before then.`);
  return out;
}

/** X / Threads: this button opens the Repost menu (Repost / Quote). */
const opensRepostMenu = (site: BrowserSite, t: Target): boolean => (site === 'x' && t.testid === 'retweet') || (site === 'threads' && /^repost\b/i.test(t.name.trim()));

/** A Repost item in a menu drawn outside any post belongs to the post the menu was just opened on. */
function fromMenu(tab: Tab, t: Target): void {
  const m = tab.menuPost;
  if (!m || t.words || Date.now() - m.at > 120_000) return;
  t.postUrl = m.url;
  t.creator = m.creator || t.creator;
}

/** Why this like / follow / repost / save has to wait for more reading (null = go ahead). */
function readFirst(tab: Tab, a: IgAccount, t: Target): string | null {
  const now = Date.now();
  const L = SITES[tab.site].label;
  if (tab.site !== 'rewards' && tab.site !== 'reddit' && tab.site !== 'youtube') {
    const r = browseRuns.get(`${a.id}|${tab.site}`);
    if (r?.on && r.until > now)
      return `This is a browse-only run on ${L} (the hub makes some runs just reading, the way people open the app and only scroll): watch, read and scroll, answer replies on our own posts, post if one is due, but no likes, follows, saves or reposts until ${clockOf(r.until)}.`;
    // Right after a post, a person looks at it, its comments and the feed for a few minutes before engaging again.
    const q = quietAfterPost(a, tab.site);
    if (q)
      return `Posted on ${L} at ${clockOf(q.posted)}: for a few minutes after a post only reading and watching (our post, its comments, the feed; answering comments on our post is fine). Likes, follows, saves and reposts can go again after ${clockOf(q.until)}, in ${q.min} min: do not try one before then (each try is refused). Read here, or work another platform meanwhile.`;
  }
  // Acting down a list without moving on is what bots do: between two posts, scroll or open the next one.
  const key = t.postUrl || t.url;
  if (tab.lastCounted && key !== tab.lastPost && (tab.lastMove ?? 0) < tab.lastCounted)
    return `Read on first: scroll (browser_scroll) or open the next post before another like, follow or repost on ${SITES[tab.site].label}. Acting down a list without moving is what bots look like; the hub waits for a scroll or a new page between posts.`;
  return null;
}

/** Move the mouse to a point the way a hand does: along a slight curve, fast in the middle and slow at both ends, from wherever it was left. */
async function mouseTo(tab: Tab, x: number, y: number): Promise<void> {
  const to = { x: Math.round(x), y: Math.round(y) };
  const from = tab.mouse ?? { x: to.x + rand(-220, 220), y: to.y + rand(-160, 160) };
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  const bend = { x: (from.x + to.x) / 2 + rand(-90, 90) * Math.min(1, far / 300), y: (from.y + to.y) / 2 + rand(-70, 70) * Math.min(1, far / 300) };
  // A longer way takes more steps (and so more time), a nudge only a few.
  const steps = Math.round(rand(7, 13) + Math.min(10, far / 140));
  for (let i = 1; i < steps; i++) {
    const s = i / steps;
    const e = s < 0.5 ? 2 * s * s : 1 - (-2 * s + 2) ** 2 / 2;
    const px = (1 - e) * (1 - e) * from.x + 2 * (1 - e) * e * bend.x + e * e * to.x;
    const py = (1 - e) * (1 - e) * from.y + 2 * (1 - e) * e * bend.y + e * e * to.y;
    await cdp(tab, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(px), y: Math.round(py) });
    await sleep(rand(8, 24));
  }
  await cdp(tab, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: to.x, y: to.y });
  tab.mouse = to;
}

async function mouseClick(tab: Tab, x: number, y: number): Promise<void> {
  const base = { x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 };
  await mouseTo(tab, base.x, base.y);
  await sleep(rand(60, 160));
  await cdp(tab, 'Input.dispatchMouseEvent', { ...base, type: 'mousePressed' });
  await sleep(rand(45, 120));
  await cdp(tab, 'Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' });
}

/** The mouse resting over the middle of the page (the post being read), where a hand leaves it while scrolling and watching. */
async function mouseOverContent(tab: Tab, always = false): Promise<void> {
  const m = tab.mouse;
  // Discord: the chat is the middle pane (servers and channels take the left third, members the right edge).
  const lo = tab.site === 'discord' ? 0.44 : 0.3;
  const hi = tab.site === 'discord' ? 0.68 : 0.72;
  const inside = !!m && m.x > tab.vw * lo && m.x < tab.vw * hi && m.y > tab.vh * 0.2 && m.y < tab.vh * 0.85;
  if (inside && !always) return;
  const near = inside && m ? { x: m.x + rand(-90, 90), y: m.y + rand(-70, 70) } : { x: tab.vw * rand(lo + 0.06, hi - 0.08), y: tab.vh * rand(0.32, 0.7) };
  await mouseTo(tab, Math.max(tab.vw * lo, Math.min(tab.vw * hi, near.x)), Math.max(tab.vh * 0.2, Math.min(tab.vh * 0.85, near.y)));
}

const KEYS: Record<string, { code: string; vk: number; text?: string }> = {
  Enter: { code: 'Enter', vk: 13, text: '\r' },
  Escape: { code: 'Escape', vk: 27 },
  Tab: { code: 'Tab', vk: 9 },
  Backspace: { code: 'Backspace', vk: 8 },
  Space: { code: 'Space', vk: 32, text: ' ' },
  ArrowUp: { code: 'ArrowUp', vk: 38 },
  ArrowDown: { code: 'ArrowDown', vk: 40 },
  ArrowLeft: { code: 'ArrowLeft', vk: 37 },
  ArrowRight: { code: 'ArrowRight', vk: 39 },
  PageUp: { code: 'PageUp', vk: 33 },
  PageDown: { code: 'PageDown', vk: 34 },
  Home: { code: 'Home', vk: 36 },
  End: { code: 'End', vk: 35 },
};
export const KEY_NAMES = Object.keys(KEYS) as [string, ...string[]];

async function pressKey(tab: Tab, key: string, modifiers = 0): Promise<void> {
  const k = KEYS[key];
  const base = { key: key === 'Space' ? ' ' : key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers };
  await cdp(tab, 'Input.dispatchKeyEvent', { ...base, type: k.text ? 'keyDown' : 'rawKeyDown', ...(k.text ? { text: k.text } : {}) });
  await sleep(rand(30, 80));
  await cdp(tab, 'Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
}

/** A line break as Shift+Enter: rich editors (X's composer, Instagram's caption) take it as a new line; inserting "\n" as text makes some of them jump to the start. */
async function softBreak(tab: Tab): Promise<void> {
  const base = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, modifiers: 8 };
  await cdp(tab, 'Input.dispatchKeyEvent', { ...base, type: 'keyDown', text: '\r', unmodifiedText: '\r' });
  await sleep(rand(30, 80));
  await cdp(tab, 'Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
}

/** Shifted symbols on a US keyboard: the key they sit on. */
const SHIFTED: Record<string, string> = { '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', _: '-', '+': '=', '?': '/', ':': ';', '"': "'", '<': ',', '>': '.', '{': '[', '}': ']', '|': '\\', '~': '`' };
const KEY_OF: Record<string, [string, number]> = { ' ': ['Space', 32], '-': ['Minus', 189], '=': ['Equal', 187], ',': ['Comma', 188], '.': ['Period', 190], '/': ['Slash', 191], ';': ['Semicolon', 186], "'": ['Quote', 222], '[': ['BracketLeft', 219], ']': ['BracketRight', 221], '\\': ['Backslash', 220], '`': ['Backquote', 192] };
/** The physical key for a character (code, virtual key, shift), or null for one no US key types (emoji, accents). */
function keyFor(ch: string): { code: string; vk: number; shift: boolean } | null {
  if (/^[a-z]$/.test(ch)) return { code: `Key${ch.toUpperCase()}`, vk: ch.toUpperCase().charCodeAt(0), shift: false };
  if (/^[A-Z]$/.test(ch)) return { code: `Key${ch}`, vk: ch.charCodeAt(0), shift: true };
  if (/^[0-9]$/.test(ch)) return { code: `Digit${ch}`, vk: ch.charCodeAt(0), shift: false };
  const base = SHIFTED[ch];
  if (base) {
    const k = keyFor(base);
    return k ? { ...k, shift: true } : null;
  }
  const k = KEY_OF[ch];
  return k ? { code: k[0], vk: k[1], shift: false } : null;
}
/** Neighbouring letters on the keyboard, for the odd slip that gets corrected. */
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
function neighbour(ch: string): string | null {
  for (const row of ROWS) {
    const i = row.indexOf(ch);
    if (i >= 0) return row[i + (i > 0 && (i === row.length - 1 || Math.random() < 0.5) ? -1 : 1)] ?? null;
  }
  return null;
}
/** One key press: down (typing the character) and up, held a moment like a finger does. */
async function strike(tab: Tab, ch: string): Promise<void> {
  const k = keyFor(ch);
  if (!k) {
    await cdp(tab, 'Input.insertText', { text: ch });
    return;
  }
  const base = { key: ch, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: k.shift ? 8 : 0 };
  await cdp(tab, 'Input.dispatchKeyEvent', { ...base, type: 'keyDown', text: ch, unmodifiedText: k.shift ? ch.toLowerCase() : ch });
  await sleep(rand(35, 105));
  await cdp(tab, 'Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
}

/** The text field still has the focus (key presses that land on the page instead are site shortcuts: "l" likes on X). */
const focusInField = (tab: Tab): Promise<boolean> =>
  inPage<boolean>(tab, `(() => { const e = document.activeElement; return !!e && (e.isContentEditable || /^(input|textarea)$/i.test(e.tagName)); })()`).catch(() => false);

/** A hashtag in a caption (#gta6, #kryptcc). */
const HASHTAG = /#[\p{L}\p{N}_]+/gu;

/**
 * A TikTok caption typed so its hashtags become real ones: TikTok turns a typed "#tag" into a hashtag only when it is
 * picked from the list that opens under the box (typed alone it stays plain text, seen on real posts). Each tag is
 * typed, the hub waits for the list and clicks the row for exactly that tag; with no such row it stays typed as it
 * is (as before). The rest is typed the usual way. Returns how many tags were picked from the list.
 */
async function ttTypeCaption(tab: Tab, text: string): Promise<{ picked: number; tags: number }> {
  const parts: string[] = [];
  let at = 0;
  for (const m of text.matchAll(HASHTAG)) {
    if (m.index! > at) parts.push(text.slice(at, m.index));
    parts.push(m[0]);
    at = m.index! + m[0].length;
  }
  if (at < text.length) parts.push(text.slice(at));
  let picked = 0;
  let tags = 0;
  let afterPick = false;
  for (let part of parts) {
    // TikTok puts a space after a picked tag itself: the one typed next would make two.
    if (afterPick && /^ /.test(part)) {
      const now = await inPage<string | null>(tab, 'window.__mk.tagText()').catch(() => null);
      if (now !== null && /\s$/.test(now)) part = part.slice(1);
    }
    afterPick = false;
    if (!/^#/.test(part)) {
      if (part) await typeText(tab, part, true);
      continue;
    }
    tags++;
    await inPage(tab, `window.__mk.tagPick(${JSON.stringify(part)}, "before")`).catch(() => null);
    await typeText(tab, part, true);
    let spot: { x: number; y: number } | null = null;
    for (let i = 0; i < 8 && !spot; i++) {
      await sleep(i ? 350 : rand(700, 1100));
      spot = await inPage<{ x: number; y: number } | null>(tab, `window.__mk.tagPick(${JSON.stringify(part)}, "after")`).catch(() => null);
    }
    if (!spot) continue;
    const before = (await inPage<string | null>(tab, 'window.__mk.tagText()').catch(() => null)) ?? '';
    await mouseClick(tab, spot.x, spot.y);
    await sleep(rand(450, 800));
    if (!(await focusInField(tab))) await inPage(tab, 'window.__mk.tagRefocus()').catch(() => false);
    const after = (await inPage<string | null>(tab, 'window.__mk.tagText()').catch(() => null)) ?? '';
    // A list that added the tag instead of replacing what was typed ("#gta6#gta6"): take the copy back off.
    const doubled = new RegExp(`${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s?${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'iu');
    if (doubled.test(after) && !doubled.test(before)) {
      const extra = after.length - after.replace(new RegExp(`\\s?${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'iu'), '').length;
      for (let k = 0; k < extra; k++) await pressKey(tab, 'Backspace');
    }
    picked++;
    afterPick = true;
  }
  return { picked, tags };
}

/** A tag from TikTok's list: the note that goes back to the AI. */
const ttTagNote = (r: { picked: number; tags: number }): string =>
  r.tags ? (r.picked === r.tags ? ` The hub picked ${r.picked === 1 ? 'the hashtag' : `all ${r.picked} hashtags`} from TikTok's list, so they are real hashtags.` : ` The hub picked ${r.picked} of ${r.tags} hashtags from TikTok's list; ${r.tags - r.picked} had no row there and stay typed as text.`) : '';

async function typeText(tab: Tab, text: string, rich = false): Promise<void> {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  // Long text (a video description) is pasted, the way people do it: one line at a time as a paste.
  const paste = Array.from(text).length > 400;
  if (!(await focusInField(tab))) throw new Error('The text field lost the focus before typing, so nothing was typed (keys landing on the page can trigger its shortcuts). browser_snapshot and click into the field again.');
  let since = 0;
  for (let l = 0; l < lines.length; l++) {
    if (l > 0) {
      if (rich) await softBreak(tab);
      else await cdp(tab, 'Input.insertText', { text: '\n' });
      await sleep(paste ? rand(60, 140) : rand(250, 700));
    }
    if (paste) {
      if (lines[l]) await cdp(tab, 'Input.insertText', { text: lines[l] });
      await sleep(rand(40, 120));
      continue;
    }
    // A person's pace (about 45-70 words a minute): uneven keys, a beat after a word or a sentence, a pause to think now and then,
    // and once in a while a neighbouring key hit and taken back.
    const chars = Array.from(lines[l]);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const slip = /^[a-z]$/.test(ch) && Math.random() < 0.012 ? neighbour(ch) : null;
      if (slip) {
        await strike(tab, slip);
        await sleep(rand(180, 450));
        await pressKey(tab, 'Backspace');
        await sleep(rand(90, 220));
      }
      await strike(tab, ch);
      since++;
      let gap = rand(55, 160);
      if (ch === ' ') gap += rand(20, 140);
      if (/[.!?,]/.test(ch)) gap += rand(150, 500);
      if (since > rand(25, 70)) {
        gap += rand(600, 1800);
        since = 0;
        if (!(await focusInField(tab))) throw new Error(`The text field lost the focus after ${i + 1} characters, so typing stopped there. browser_snapshot, check what the box holds, and fix it before sending.`);
      }
      await sleep(gap);
    }
  }
}

/** Sites where the hub's own input is shaped the most like a hand's (the user asked for it on these two, 2026-12-07). */
// TikTok joined 2026-12-12, after a like from the hub's Chrome did not stick (user: "upload differently like how we do in instagram chrome").
const WALK_SITES = new Set<BrowserSite>(['instagram', 'threads', 'discord', 'tiktok']);

async function wheel(tab: Tab, total: number): Promise<void> {
  if (!WALK_SITES.has(tab.site)) {
    const x = Math.round(tab.vw * rand(0.4, 0.6));
    const y = Math.round(tab.vh * rand(0.4, 0.6));
    const steps = Math.max(2, Math.min(8, Math.round(Math.abs(total) / 160)));
    for (let i = 0; i < steps; i++) {
      await cdp(tab, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: Math.round(total / steps) });
      await sleep(rand(35, 90));
    }
    return;
  }
  // A wheel turns where the mouse is, so the mouse goes over the post first. It turns in notches (100px each in
  // Chrome), a few quick ones per flick of the finger with a short rest between flicks, and now and then it goes a
  // little too far and comes back.
  await mouseOverContent(tab);
  const at = tab.mouse ?? { x: Math.round(tab.vw / 2), y: Math.round(tab.vh / 2) };
  const dir = total < 0 ? -1 : 1;
  const notch = async (d: number): Promise<void> => {
    await cdp(tab, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: 0, deltaY: 100 * d });
  };
  let left = Math.max(1, Math.round(Math.abs(total) / 100));
  const over = left >= 4 && Math.random() < 0.15 ? Math.round(rand(1, 2)) : 0;
  left += over;
  while (left > 0) {
    const flick = Math.min(left, Math.round(rand(2, 5)));
    for (let i = 0; i < flick; i++) {
      await notch(dir);
      await sleep(rand(22, 70));
    }
    left -= flick;
    if (left > 0) await sleep(rand(140, 420));
  }
  if (over) {
    await sleep(rand(350, 800));
    for (let i = 0; i < over; i++) {
      await notch(-dir);
      await sleep(rand(40, 110));
    }
  }
}

// ── Rules ──────────────────────────────────────────────────────────────────
type Counted = 'like' | 'save' | 'follow' | 'repost';
const QUOTA_OF: Record<Counted, keyof Quota> = { like: 'likes', save: 'saves', follow: 'follows', repost: 'reposts' };
const isCounted = (k: Verdict['kind']): k is Counted => k === 'like' || k === 'save' || k === 'follow' || k === 'repost';

interface Verdict {
  kind: Counted | ApprovalKind | 'free' | 'never';
  /** What the approval card says will happen. */
  action?: string;
  text?: string;
  /** 'never': why, when it is not the generic "for the user to press". */
  why?: string;
  /** Ask the user even with approvals switched off (deletes, blocks, reports). */
  always?: boolean;
  /** The one-time Subscribe on Krypt's YouTube channel (a 'free' click that is recorded once it took). */
  krypt?: boolean;
  /** A like on one of Krypt's own Shorts during a visit (paced like engagement, outside any limit). */
  ytLike?: boolean;
  /** A YouTube like, subscribe or comment during a Krypt Boost session (shared/boost.ts). */
  boost?: 'like' | 'sub' | 'comment';
  /** Discord: a message's own number. The mouse goes over it (its buttons show); nothing is pressed. */
  hover?: boolean;
  /** Discord: the conversation a typed message goes into, and the channel's name. */
  dc?: DcChat | null;
  channel?: string;
}

// ── Krypt Boost Mode ─────────────────────────────────────────────────────────
// A session starts when the account opens one of the network tags' pages on a boost day (shared/boost.ts). It opens a
// window of the session's minutes in which the hub holds likes, saves, comments and follows (subscribes) to the
// session's ceilings, on every platform; on YouTube, where nothing is pressed on youtube.com otherwise, it is the only
// time Shorts get them.
interface BoostWindow {
  until: number;
  /** The account is still warming up there: no follows or subscribes. */
  warm: boolean;
  tag: string;
  likes: number;
  saves: number;
  comments: number;
  /** Follows, or subscribes on YouTube. */
  subs: number;
}
const boostWins = new Map<string, BoostWindow>();
/** Tags found (almost) empty today per account and platform, so a session moves to another tag at most twice. */
const boostThin = new Map<string, string[]>();
const boostDay = (): string => new Date().toDateString();
/** Today is done there. A skipped day is stamped at midnight, so the Network tally (store.inBoost) sees no session window. */
function skipBoostToday(a: IgAccount, site: Site, started = false): void {
  const fresh = store.findAccount(a.id);
  const at = started ? new Date() : new Date(new Date().setHours(0, 0, 0, 0));
  store.saveAccount({ id: a.id, boostDone: { ...(fresh.boostDone ?? {}), [site]: at.toISOString() } });
}
function startBoost(a: IgAccount, site: Site, tag: string, p: BoostPlan): void {
  skipBoostToday(a, site, true);
  boostWins.set(`${a.id}|${site}`, { until: Date.now() + BOOST_WINDOW_MS(p.minutes), warm: !!p.warm, tag, likes: 0, saves: 0, comments: 0, subs: 0 });
  store.networkSession(site);
  deps.log('info', `[browser] ${a.handle} started a Krypt Boost session on ${SITES[site].label} on #${tag} (about ${p.minutes} min)`);
}

/**
 * A network tag's page is on screen (shared/kryptTag.ts, tag health): read how big it is and whether the platform
 * restricts it. Restricted (a notice on the page, or its count fell by more than half since the last reading): the tag
 * is paused on that platform, today's session there is skipped, the user is told (Home and the Discord webhook), and
 * it is read again a week later. Never another tag in its place. (Almost) empty: nothing to boost, the session moves
 * to another of today's tags. Fine: the session starts. Answers a line for the listing's head, or ''.
 */
function onBoostPage(a: IgAccount, site: Site, tag: string, lines: string[]): string {
  const L = SITES[site].label;
  const health = tagPageHealth(lines);
  const size = tagSize(lines);
  const prev = store.lastTagRead(site, tag);
  store.networkRead(site, tag, size);
  const known = tagHealth(site, `#${tag}`);
  let restricted = health.state === 'restricted' ? `the page says: "${health.note}"` : '';
  if (!restricted && prev?.posts !== undefined && size.posts !== undefined && prev.posts >= 30 && size.posts < prev.posts * 0.4)
    restricted = `its post count fell from ${prev.posts} to ${size.posts} since the last reading`;
  if (restricted) {
    store.setTagHealth(site, tag, 'restricted', restricted.slice(0, 200));
    if (known?.state !== 'restricted') {
      notices.add({
        id: `tag-${site}-${tag}`,
        level: 'warn',
        text: `#${tag} reads as restricted on ${L}: ${restricted}.`,
        fix: `Marketo paused it there: no Boost sessions on it and no new posts carry it on ${L}. It looks again in a week and uses it again only if the page is clean. Nothing for you to do.`,
        page: 'network',
      });
      webhook.say(`Krypt Network: #${tag} reads as restricted on ${L} (${restricted}). Paused there; checked again in a week.`);
    }
    deps.log('warn', `[browser] ${a.handle}: #${tag} reads as restricted on ${L} (${restricted}); paused there`);
    if (boostDue(store.findAccount(a.id), site)) skipBoostToday(a, site);
    return `STOP (Krypt Boost): #${tag} reads as restricted on ${L} (${restricted}). The hub has paused it there: no Boost session on it and no new post carries it on ${L} until a check a week from now finds it clean. Today's Krypt Boost session on ${L} is skipped: do not open another tag instead. Leave this page and go on with the rest of the run.`;
  }
  const thin = health.state === 'empty' || (size.posts !== undefined && size.posts < BOOST_MIN_POSTS);
  if (!thin && known) {
    store.setTagHealth(site, tag, 'ok');
    if (known.state === 'restricted') {
      notices.add({ id: `tag-${site}-${tag}`, text: `#${tag} reads clean again on ${L}: Marketo uses it there again.`, quiet: true, page: 'network' });
      webhook.say(`Krypt Network: #${tag} reads clean again on ${L}; back in use there.`);
      deps.log('info', `[browser] ${a.handle}: #${tag} reads clean again on ${L}`);
    }
  }
  const key = `${a.id}|${site}|${boostDay()}`;
  const tried = boostThin.get(key) ?? [];
  const plan = boostDue(store.findAccount(a.id), site, Date.now(), tried);
  if (!plan) return '';
  if (thin) {
    if (known?.state !== 'empty') store.setTagHealth(site, tag, 'empty', health.note ?? `${size.posts} posts`);
    if (!tried.includes(tag)) tried.push(tag);
    boostThin.set(key, tried);
    const next = tried.length < 3 ? boostDue(store.findAccount(a.id), site, Date.now(), tried) : null;
    if (next) return `NOTE (Krypt Boost): fewer than ${BOOST_MIN_POSTS} posts under #${tag} on ${L}, so there is nothing to boost here; the hub leaves this tag out of the picks for a few days. Open today's other tag instead, same session plan: ${next.url}`;
    skipBoostToday(a, site);
    return `NOTE (Krypt Boost): fewer than ${BOOST_MIN_POSTS} posts under #${tag} on ${L} either: no Krypt Boost session on ${L} today. Go on with the rest of the run.`;
  }
  startBoost(a, site, tag, plan);
  return '';
}

/** Why a like, save, follow or comment is held back inside a Boost session (its ceilings, this computer's accounts, per-creator gaps), or ''. */
function boostStop(a: IgAccount, site: Site, w: BoostWindow, kind: 'like' | 'save' | 'follow' | 'comment', creator: string | undefined): string {
  const who = (creator ?? '').replace(/^@/, '').trim();
  const L = SITES[site].label;
  const self = [a.handle, a.youtube?.channelHandle, a.youtube?.channelName, ...(site === 'instagram' || site === 'youtube' ? [] : [netOf(a, site as Network)?.handle])].some((h) => h && h.replace(/^@/, '').trim().toLowerCase() === who.toLowerCase());
  if (who && !self && profiles.isLocalAccount(who)) return `Not pressed: ${who} is one of the Marketo accounts on this computer. Krypt Boost never engages accounts run from the same computer (that is what a ring looks like). Watch the next post.`;
  const rest = `for the rest of this Krypt Boost session (outside it the day's limits apply as usual)`;
  if (kind === 'like' && w.likes >= BOOST_LIKES_A_SESSION) return `Not pressed: ${BOOST_LIKES_A_SESSION} likes in this Krypt Boost session already. Watch only ${rest}.`;
  if (kind === 'save' && w.saves >= BOOST_SAVES_A_SESSION) return `Not pressed: ${BOOST_SAVES_A_SESSION} saves in this Krypt Boost session already. Watch only ${rest}.`;
  if (kind === 'comment' && w.comments >= BOOST_COMMENTS_A_SESSION) return `Not sent: ${BOOST_COMMENTS_A_SESSION} comment in this Krypt Boost session already. Like or watch on ${rest}.`;
  if (kind === 'follow') {
    if (w.warm) return `Not pressed: this account is still warming up on ${L}, so a Krypt Boost session follows no one. Watch on.`;
    if (w.subs >= BOOST_FOLLOWS_A_SESSION) return `Not pressed: ${BOOST_FOLLOWS_A_SESSION} ${site === 'youtube' ? 'subscribe' : 'follow'} in this Krypt Boost session already. Watch on.`;
  }
  if (kind !== 'save' && who && !self) {
    const why = store.creatorWait(site, who, kind);
    if (why) return `Not ${kind === 'comment' ? 'sent' : 'pressed'}: ${why}. Krypt Boost spreads itself over many creators. Watch the next post.`;
  }
  return '';
}
function boostWindow(a: IgAccount, site: Site): BoostWindow | null {
  const w = boostWins.get(`${a.id}|${site}`);
  return w && w.until > Date.now() ? w : null;
}
/** A Short by one of this install's own channels: Boost never presses anything on those. */
function ownShort(t: Target): boolean {
  const c = (t.creator ?? '').replace(/^@/, '').trim().toLowerCase();
  if (!c) return false;
  // The channel's @handle first (the creator is read as the @handle), its display name as a fallback.
  return store.get().igAccounts.some((x) => [x.youtube?.channelHandle, x.youtube?.channelName, x.handle].some((v) => v && v.replace(/^@/, '').trim().toLowerCase() === c)) || profiles.isLocalAccount(c);
}

/** Likes on Krypt's Shorts per account today (a visit likes its one or two newest: this is the ceiling). */
const ytKryptLikes = new Map<string, { day: string; n: number }>();
const YT_KRYPT_LIKES_A_DAY = 3;
const ytKryptLikesToday = (a: IgAccount): number => {
  const r = ytKryptLikes.get(a.id);
  return r && r.day === new Date().toDateString() ? r.n : 0;
};

/** Taking back a like or a repost: people almost never do, and a like flipped off and on again is a bot's mark. */
const UNDO_LABEL = /^(unlike|remove (like|love|care|haha|wow|sad|angry)|undo repost|remove repost)\b/i;

// ── Instagram: the AI label ─────────────────────────────────────────────────
// User, 2026-12-08: the switch for AI-generated content on the caption step "needs to always be checked. for all
// instagram uploads with marketo". So the hub holds Share back while it is off.
interface AiLabel { found: boolean; on: boolean; advanced: 'open' | 'closed' | 'none'; name: string }
const IG_AI_RULE = "Every upload to Instagram goes out with the AI label on (the user's rule).";
const IG_AI_LINE = /\bAI\b.{0,40}(label|generated|info|content)|(label|generated|made|created).{0,30}\bAI\b/i;
const IG_CREATE = /create|new post|new reel/i;

/** Share pressed in the Create dialog: why it is held back, or a note when Instagram offers no such switch. */
async function igAiLabel(tab: Tab): Promise<{ stop?: string; note?: string }> {
  const s = await inPage<AiLabel | null>(tab, 'window.__mk.aiLabel ? window.__mk.aiLabel() : null').catch(() => null);
  if (!s) return { note: 'NOTE: the hub could not check the AI label switch on this dialog; if the post went out without it, say so in the session report. ' };
  if (s.on) return {};
  if (s.found)
    return { stop: `Not shared: the "${s.name || 'AI label'}" switch in this dialog is off. ${IG_AI_RULE} browser_snapshot, click that switch (the listing then shows it as checked; if Instagram asks to confirm the label, confirm it), then press Share again.` };
  if (s.advanced === 'closed')
    return { stop: `Not shared: the AI label is not on yet. ${IG_AI_RULE} browser_snapshot and turn on the "Add AI label" switch under the caption (a hashtag list open over the form hides it: click the caption box and press Space first; on some accounts it is under "Advanced settings", browser_scroll down if that is not listed), then press Share again.` };
  return { note: 'NOTE: Instagram showed no AI label switch in this dialog, so the post went out without one. Say so in the session report as NEEDS YOU. ' };
}

/**
 * #kryptcc typed at the end of the caption of a new post that lacks it (shared/kryptTag.ts). Answers with a note for the
 * AI. It never throws and never stops the post: an upload it could not be added to goes out as it is.
 */
async function addKryptTag(tab: Tab, t: Target): Promise<string> {
  const tag = pickKryptTag(tab.site);
  const re = KRYPT_TAG_BOX[tab.site];
  if (!re || !tag) return '';
  const missed = `NOTE: no Krypt Network tag is in this post and the hub could not type one in, so it went out without it (no need to redo it; end the next caption with one of ${postTagsFor(tab.site).join(' ')}). `;
  type Box = { ok: boolean; x?: number; y?: number; clear?: boolean; value: string };
  const known = (t.texts.find((x) => re.test(x.name)) ?? (tab.site === 'youtube' ? undefined : t.texts[0]))?.value ?? '';
  try {
    const box = await inPage<Box | null>(tab, `window.__mk.captionBox ? window.__mk.captionBox(${JSON.stringify(re.source)}, ${JSON.stringify(known)}) : null`);
    if (!box?.ok) return missed;
    if (hasKryptTag(box.value)) return '';
    await sleep(rand(300, 600));
    // A real click into the box, then the caret to the end of what it holds.
    if (box.clear && box.x !== undefined && box.y !== undefined) {
      await mouseClick(tab, box.x, box.y);
      await sleep(rand(250, 500));
    }
    const end = await inPage<Box | null>(tab, 'window.__mk.captionEnd()');
    if (!end?.ok || !(await focusInField(tab))) return missed;
    if (process.platform !== 'darwin') {
      await pressKey(tab, 'End', 2);
      await sleep(rand(150, 350));
    }
    // TikTok: picked from its hashtag list, like the AI's own tags (typed alone it stays plain text there).
    if (tab.site === 'tiktok') await ttTypeCaption(tab, kryptTagSuffix(end.value, tag));
    else await typeText(tab, kryptTagSuffix(end.value, tag));
    await sleep(rand(500, 900));
    const after = await inPage<Box | null>(tab, 'window.__mk.captionEnd()');
    if (!after || !hasKryptTag(after.value)) return missed;
    return `The hub typed ${tag} at the end of the caption (every post here carries one Krypt Network tag; end the next caption with one yourself, a different one each post: ${postTagsFor(tab.site).join(' ')}). `;
  } catch {
    return missed;
  }
}

/** The same as a line of the listing, before Share is pressed. */
function igAiHead(snap: Snap): string | null {
  if (!snap.modal || !IG_CREATE.test(snap.modal)) return null;
  const sw = snap.lines.find((l) => /^\[\d+\] (checkbox|switch) /.test(l) && IG_AI_LINE.test(l));
  if (sw) return /\((?:[^()]*, )?checked(?:, [^()]*)?\)\s*$/.test(sw) ? null : `AI LABEL IS OFF: ${sw.slice(0, 100)}. ${IG_AI_RULE} Click it before Share (the hub holds Share back while it is off).`;
  if (!snap.lines.some((l) => /advanced settings/i.test(l))) return null;
  return `Before Share: turn on the "Add AI label" switch on this step, under the caption. It is not in this listing: a hashtag list open over the form hides it (click the caption box and press Space, or click an empty part of the form), and on some accounts it is under "Advanced settings". ${IG_AI_RULE} The hub holds Share back while it is off.`;
}

/** What clicking this element does, judged from its label and where it is. */
function classify(t: Target): Verdict {
  const n = t.name.trim().toLowerCase();
  const isButton = t.role === 'button' || t.tag === 'button' || t.type === 'submit';
  const path = pathOf(t.url);
  const text = (pattern: RegExp): string | undefined => (t.texts.find((x) => pattern.test(x.name)) ?? t.texts[0])?.value;

  if (/^(log out|log in|switch|switch accounts|add account|log into another account|delete account|deactivate account)$/.test(n)) return { kind: 'never' };
  if (n === 'like') return { kind: 'like' };
  if (n === 'save') return { kind: 'save' };
  if (n === 'follow' || n === 'follow back') return { kind: 'follow' };
  // Instagram's warm-up allows no reposts: only the daily Krypt repost gets through (toolClick).
  if (n === 'repost' && isButton) return { kind: 'repost' };
  if (n === 'unfollow') return { kind: 'unfollow', action: `Unfollow ${t.creator || 'this account'}` };
  if ((n === 'share' || n === 'post') && isButton && /create|new post|new reel|edit info/i.test(t.dialog)) return { kind: 'post', action: 'Publish this to Instagram', text: text(/caption/i) };
  if ((n === 'post' || n === 'reply') && isButton && t.texts.length) return { kind: 'comment', action: `Post this comment${t.creator ? ` on ${t.creator}'s post` : ''}`, text: text(/comment|reply/i) };
  if ((n === 'send' || n === 'send message') && isButton) return { kind: 'message', action: 'Send this as a direct message', text: text(/message/i) };
  if (isButton && (/^\/accounts\//i.test(path) || /^accountscenter\./i.test(hostOf(t.url)))) return { kind: 'profile', action: `Press "${t.name}" in the account settings`, text: t.texts.map((x) => `${x.name}: ${x.value}`).join('\n') || undefined };
  if (/^(delete|remove|remove follower|block|report|restrict|archive|submit|confirm|save changes|discard)$/.test(n)) return { kind: 'other', action: `Press "${t.name}"`, text: t.texts[0]?.value, always: true };
  return { kind: 'free' };
}

/** YouTube: uploading Shorts in Studio. On youtube.com itself only links and search work. */
function classifyYt(t: Target, a: IgAccount): Verdict {
  const n = t.name.trim().toLowerCase();
  const isButton = t.role === 'button' || t.tag === 'button' || t.type === 'submit';
  const path = pathOf(t.url);
  if (/^(sign out|switch account|add account|delete channel|remove channel|manage your google account)\b/.test(n)) return { kind: 'never' };
  if (!STUDIO_HOST.test(hostOf(t.url))) {
    if (t.tag === 'a' || t.role === 'link' || t.editable || /^search\b/.test(n)) return { kind: 'free' };
    // The one button pressed on youtube.com: Subscribe on Krypt's own channel page, once (shared/kryptFollow.ts).
    const kc = isButton && isSubscribeButton(t.name) ? isKryptPage('youtube', t.url) : null;
    if (kc) {
      if (a.status === 'paused') return { kind: 'never', why: `${a.handle} is paused: nothing is pressed for it. The user un-pauses it on the Warming page.` };
      if (kryptFollowDue(a, 'youtube').includes(kc)) return { kind: 'free', krypt: true };
      return { kind: 'never', why: "The one-time subscribe to Krypt's channel is already done for this account (or this is Krypt's own channel). Nothing to press here." };
    }
    // The other button pressed on youtube.com: Like on one of Krypt's own Shorts, during a visit (shared/kryptFollow.ts).
    const kl = isButton && /^like\b/.test(n) ? onKryptPost('youtube', t) : null;
    if (kl && !isKryptOwn(a, 'youtube', kl)) {
      if (a.status === 'paused') return { kind: 'never', why: `${a.handle} is paused: nothing is pressed for it. The user un-pauses it on the Warming page.` };
      if (t.pressed) return { kind: 'never', why: 'This Short is already liked: pressing again would take the like away. Leave it and move on.' };
      const peers = ytPeers(a);
      if (peers.length)
        return { kind: 'never', why: `This Chrome profile holds more than one YouTube channel (${[a, ...peers].map((p) => p.youtube?.channelName || p.handle).join(', ')}), and YouTube gives a like to whichever one is active, so Shorts are not liked here. Watching to the end is the visit.` };
      if (ytKryptLikesToday(a) >= YT_KRYPT_LIKES_A_DAY) return { kind: 'never', why: `${YT_KRYPT_LIKES_A_DAY} of Krypt's Shorts are already liked today from this channel. Watch only for the rest of today.` };
      return { kind: 'free', ytLike: true };
    }
    // Krypt Boost on youtube.com: likes, comments and subscribes on the Shorts a boost session reaches.
    const bw = isButton && /^\/(shorts|watch)\b/.test(path) ? boostWindow(a, 'youtube') : null;
    if (bw) {
      if (a.status === 'paused') return { kind: 'never', why: `${a.handle} is paused: nothing is pressed for it. The user un-pauses it on the Warming page.` };
      if (ownShort(t)) return { kind: 'never', why: 'That Short is from one of the Marketo channels on this computer: Boost leaves those alone. Watch the next one.' };
      const peers = ytPeers(a);
      if (/^like\b/.test(n)) {
        if (t.pressed) return { kind: 'never', why: 'This Short is already liked: pressing again would take the like away. Leave it and move on.' };
        if (peers.length) return { kind: 'never', why: 'This Chrome profile holds more than one YouTube channel, and YouTube gives a like to whichever one is active: no likes from here. Watch only.' };
        const stop = boostStop(a, 'youtube', bw, 'like', t.creator);
        if (stop) return { kind: 'never', why: stop };
        return { kind: 'free', ytLike: true, boost: 'like' };
      }
      if (isSubscribeButton(t.name)) {
        if (peers.length) return { kind: 'never', why: 'This Chrome profile holds more than one YouTube channel: no subscribes from here.' };
        if (t.pressed || isSubscribedButton(t.name)) return { kind: 'never', why: 'Already subscribed to this channel. Watch on.' };
        const stop = boostStop(a, 'youtube', bw, 'follow', t.creator);
        if (stop) return { kind: 'never', why: stop };
        return { kind: 'free', boost: 'sub' };
      }
      const said = t.texts.map((x) => x.value).find((x) => x.trim());
      if (/^(comment|reply)$/.test(n) && said) {
        if (peers.length) return { kind: 'never', why: 'This Chrome profile holds more than one YouTube channel, and YouTube posts a comment as whichever one is active: no comments from here. Watch only.' };
        const stop = boostStop(a, 'youtube', bw, 'comment', t.creator);
        if (stop) return { kind: 'never', why: stop };
        return { kind: 'other', action: `Post this comment on a #${bw.tag} Short (Krypt Boost)`, text: said, boost: 'comment' };
      }
    }
    return { kind: 'never', why: `"${t.name}" is a button on youtube.com. Marketo only uploads Shorts on YouTube (in YouTube Studio); liking, subscribing and commenting there are not supported (only the one-time Subscribe on Krypt's own channel page and likes on Krypt's own Shorts during a visit). Links and search work.` };
  }
  const field = (re: RegExp): string | undefined => t.texts.find((x) => re.test(x.name))?.value;
  const details = (): string | undefined => {
    const title = field(/title/i);
    const desc = field(/description|tell viewers/i);
    const parts = [title ? `Title: ${title}` : '', desc ? `Description: ${desc}` : ''].filter(Boolean);
    return parts.length ? parts.join('\n') : t.texts.map((x) => x.value).join('\n') || undefined;
  };
  const where = a.youtube?.channelName ? ` (${a.youtube.channelName})` : '';
  if (isButton && /^(publish|schedule|save|update|premiere)$/.test(n)) {
    if (/setting|customi[sz]/i.test(t.dialog) || /\/editing\b|\/settings\b/.test(path)) return { kind: 'profile', action: `Press "${t.name}" in the YouTube channel settings${where}`, text: t.texts.map((x) => `${x.name}: ${x.value}`).join('\n') || undefined };
    // Saving changes to a video that is already up (its details page, no upload dialog) is not a new Short.
    if (!t.dialog && /\/video\//.test(path)) return { kind: 'other', action: `Save the changes to this YouTube video${where}`, text: details() };
    const long = longPending(a);
    if (long) return { kind: 'post', action: `Press "${t.name}" for the long video "${long.title}" on YouTube${where} (saves it with the visibility picked in the dialog)`, text: details() };
    const action = n === 'publish' ? `Publish this Short on YouTube${where}` : n === 'schedule' ? `Schedule this Short on YouTube${where}` : `Press "${t.name}" on this YouTube video${where} (saves it with the visibility picked in the dialog)`;
    return { kind: 'post', action, text: details() };
  }
  // Only with text in the reply box: the same button with nothing typed just opens the box.
  if ((n === 'reply' || n === 'comment' || n === 'post') && isButton && t.texts[0]?.value?.trim()) return { kind: 'other', action: `Post this reply on YouTube${where}`, text: t.texts[0]?.value };
  if (/^(delete|delete forever|remove|block|hide user from channel|report|submit|confirm|discard|discard changes)$/.test(n)) return { kind: 'other', action: `Press "${t.name}" in YouTube Studio${where}`, text: t.texts[0]?.value, always: true };
  return { kind: 'free' };
}

/** X: judged by its data-testid names first (they don't change with the counts in the labels), then by label. */
function classifyX(t: Target): Verdict {
  const n = t.name.trim().toLowerCase();
  const id = t.testid;
  const isButton = t.role === 'button' || t.tag === 'button' || t.type === 'submit' || t.role === 'menuitem';
  const path = pathOf(t.url);
  const who = t.creator || 'this account';
  if (/^(log out|add an existing account|create a new account|deactivate|delete account)\b/.test(n)) return { kind: 'never' };
  if (id === 'like') return { kind: 'like' };
  if (id === 'retweetConfirm') return { kind: 'repost' };
  // X is moving users to a rebuilt site (from 2026-11-04). Where a button carries none of the old hidden names, its
  // label decides, so a like or a repost there is still counted and held to the limits ("12 Likes. Like", "Like";
  // the Repost line of the menu a repost button opens). Named buttons never get here: their names decide above.
  if (!id && isButton && /(^|[.,] )like$/.test(n)) return { kind: 'like' };
  if (!id && t.role === 'menuitem' && n === 'repost') return { kind: 'repost' };
  if (/-follow$/.test(id) || (isButton && /^follow( back)?( @|$)/.test(n))) return { kind: 'follow' };
  if (id === 'unlike' || id === 'unretweetConfirm' || id === 'retweet' || id === 'unretweet' || /-unfollow$/.test(id) || id === 'bookmark' || id === 'removeBookmark') return { kind: 'free' };
  // The same for sending: a button that reads Post / Reply next to a filled compose box, on a page with no hidden names.
  const X_BOX = /post text|what.s happening|post your reply|add another post/i;
  const sendByLabel = !id && isButton && /^(post|reply|post all)$/.test(n) && t.texts.some((x) => X_BOX.test(x.name) && x.value.trim());
  if (id === 'tweetButton' || id === 'tweetButtonInline' || sendByLabel) {
    const inDialog = !!t.dialog || !!t.dialogText;
    const boxes = t.texts.filter((x) => (inDialog ? x.dlg : !x.dlg) && X_BOX.test(x.name));
    const text = (boxes.length ? boxes : t.texts.filter((x) => (inDialog ? x.dlg : !x.dlg))).map((x) => x.value).join('\n---\n') || undefined;
    const reply = id === 'tweetButtonInline' ? /\/status\/\d+/.test(path) : /replying to/i.test(t.dialogText) || (sendByLabel && (n === 'reply' || (!inDialog && /\/status\/\d+/.test(path))));
    if (reply) return { kind: 'comment', action: `Reply to ${who === 'this account' ? 'this post' : `${who}'s post`} on X`, text };
    return { kind: 'post', action: /quote/i.test(t.dialogText) ? 'Quote this post on X' : 'Post this on X', text };
  }
  if (id === 'dmComposerSendButton' || (isButton && n === 'send' && /^\/messages/.test(path))) return { kind: 'message', action: 'Send this as a direct message on X', text: t.texts.find((x) => /message/i.test(x.name))?.value ?? t.texts[0]?.value };
  if (id === 'confirmationSheetConfirm') {
    if (/^unfollow/.test(n)) return { kind: 'unfollow', action: `Unfollow ${who} on X` };
    return { kind: 'other', action: `Press "${t.name}" on X`, text: t.dialogText || undefined };
  }
  if (isButton && (/^\/settings\//i.test(path) || /edit profile/i.test(t.dialog)) && /^(save|confirm|done|update|apply|next|delete|remove)\b/.test(n)) return { kind: 'profile', action: `Press "${t.name}" in the X profile / settings`, text: t.texts.map((x) => `${x.name}: ${x.value}`).join('\n') || undefined };
  if (isButton && /^(delete|block|report|mute|remove|submit|confirm|discard)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" on X`, text: t.texts[0]?.value, always: true };
  return { kind: 'free' };
}

/** TikTok: judged by its data-e2e names first (on the icon inside each button), then by label. */
function classifyTt(t: Target): Verdict {
  const n = t.name.trim().toLowerCase();
  const id = t.testid;
  const isButton = t.role === 'button' || t.tag === 'button' || t.type === 'submit' || t.role === 'menuitem';
  const path = pathOf(t.url);
  const who = t.creator || 'this account';
  if (/verif|captcha|puzzle|slider/i.test(`${t.dialog} ${t.dialogText.slice(0, 160)}`)) return { kind: 'never', why: 'TikTok is showing a security check. The user solves it themselves; wait for them.' };
  if (/^(log ?out|switch account|add account|delete account|deactivate)\b/.test(n)) return { kind: 'never' };
  // TikTok Studio: the upload's Post / Schedule asks; deleting a posted video asks; the rest is filling in the form.
  if (TT_STUDIO_PATH.test(path)) {
    if (id === 'post_video_button' || (isButton && /^(post|post now|schedule)$/.test(n))) {
      const caption = t.texts.find((x) => /caption|description/i.test(x.name)) ?? t.texts[0];
      return { kind: 'post', action: n === 'schedule' ? 'Schedule this video on TikTok' : 'Post this video on TikTok', text: caption?.value };
    }
    if (isButton && /^(delete|remove)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" in TikTok Studio`, text: t.dialogText || undefined, always: true };
    return { kind: 'free' };
  }
  if (/(^|-)like-icon$/.test(id) || (isButton && /^like( video)?\b/.test(n))) return t.pressed || /^unlike|\bliked\b/.test(n) ? { kind: 'free' } : { kind: 'like' };
  if (/(^|-)(undefined|favorite|collect)-icon$/.test(id) || (isButton && /^(add to )?favou?rites?\b/.test(n))) return t.pressed || /^remove from favou?rites/.test(n) ? { kind: 'free' } : { kind: 'save' };
  // "Following" / "Friends" unfollows when pressed.
  if (isButton && /^(following|friends|unfollow)$/.test(n)) return { kind: 'unfollow', action: `Unfollow ${who} on TikTok` };
  if (/(^|-)follow(-button)?$/.test(id) || (isButton && /^follow( back)?$/.test(n))) return { kind: 'follow' };
  const commentBox = t.texts.find((x) => /comment|reply/i.test(x.name));
  if (id === 'comment-post' || (isButton && n === 'post' && !!commentBox)) return { kind: 'comment', action: `Comment on ${who === 'this account' ? 'this video' : `${who}'s video`} on TikTok`, text: (commentBox ?? t.texts[0])?.value };
  if (/^\/messages/.test(path) && ((isButton && /^send\b/.test(n)) || /send/i.test(id))) return { kind: 'message', action: 'Send this as a direct message on TikTok', text: t.texts.find((x) => /message/i.test(x.name))?.value ?? t.texts[0]?.value };
  if (/repost/i.test(id) || (isButton && /^repost$/.test(n))) return { kind: 'other', action: `Repost ${who === 'this account' ? 'this video' : `${who}'s video`} to the account's followers on TikTok` };
  if (isButton && (/^\/setting/i.test(path) || /edit profile/i.test(t.dialog)) && /^(save|confirm|done|update|apply)\b/.test(n)) return { kind: 'profile', action: `Press "${t.name}" in the TikTok profile / settings`, text: t.texts.map((x) => `${x.name}: ${x.value}`).join('\n') || undefined };
  if (isButton && /^(delete|block|report|remove|submit|confirm|discard)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" on TikTok`, text: t.texts[0]?.value, always: true };
  return { kind: 'free' };
}

const isButtonOf = (t: Target): boolean => t.role === 'button' || t.tag === 'button' || t.type === 'submit' || t.role === 'menuitem';
/** The filled-in text of the box this button sends (a comment, reply or message). */
const boxText = (t: Target, re: RegExp): string | undefined => (t.texts.find((x) => re.test(x.name) && x.value) ?? t.texts.find((x) => x.value))?.value;

/** Facebook: posting Reels as a Page through Meta Business Suite; likes, follows, comments, shares and messages on facebook.com. */
function classifyFb(t: Target): Verdict {
  const n = t.name.trim().toLowerCase();
  const isButton = isButtonOf(t);
  const path = pathOf(t.url);
  const who = t.creator || 'this page';
  if (/^(log out|deactivate|delete (account|page)|add (a )?(profile|account))\b/.test(n)) return { kind: 'never' };
  if (/^(switch( (to|profile|profiles|account|now))?|see all profiles)\b/.test(n)) return { kind: 'never', why: 'Switching between the personal profile and a Page is for the user to do. Ask them.' };
  if (isFbComposer(t.url) || /create (reel|post)|reels? composer/i.test(t.dialog)) {
    if (isButton && /^(share|share now|publish|post|share reel|schedule)$/.test(n)) return { kind: 'post', action: n === 'schedule' ? 'Schedule this on Facebook' : 'Publish this on Facebook', text: boxText(t, /description|caption|text|on your mind|describe/i) };
    if (/^\/latest\/inbox/i.test(path) && isButton && /^send\b/.test(n)) return { kind: 'message', action: "Send this as a message from the Page's inbox", text: boxText(t, /message|reply/i) };
    if (isButton && /^(delete|remove|discard)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" in Meta Business Suite`, text: t.dialogText || undefined, always: true };
    return { kind: 'free' };
  }
  // Facebook names them per post: "Like Techoilyas's post" / "Remove Like from Techoilyas's post".
  // ("Like: 31K people" is the reaction count, and "Like Page" is a follow, below.)
  if (/^(unlike|remove (like|love|care|haha|wow|sad|angry))( from .*)?$/.test(n)) return { kind: 'free' };
  if (/^(like|love|care|haha|wow)( .*['’]s? (post|video|reel|photo|comment))?$/.test(n)) return t.pressed ? { kind: 'free' } : { kind: 'like' };
  // The video search page words it "React with Like to Techoilyas's post".
  if (/^react with (like|love|care|haha|wow)\b/.test(n)) return t.pressed ? { kind: 'free' } : { kind: 'like' };
  if (isButton && /^add friend$/.test(n)) return { kind: 'never', why: 'Marketo does not send friend requests. Follow pages and creators instead.' };
  if (isButton && /^(follow|follow page|like page)$/.test(n)) return { kind: 'follow' };
  if (isButton && /^(unfollow|unlike page)\b/.test(n)) return { kind: 'unfollow', action: `Unfollow ${who} on Facebook` };
  if (isButton && /^(share now|share to feed|share now \(public\))\b/.test(n)) return { kind: 'repost' };
  if (isButton && /^(comment|post comment|post|reply|submit)$/.test(n) && t.texts.some((x) => /comment|reply/i.test(x.name) && x.value)) return { kind: 'comment', action: `Comment on ${who === 'this page' ? 'this post' : `${who}'s post`} on Facebook`, text: boxText(t, /comment|reply/i) };
  if ((/^\/messages/.test(path) || /chat|messenger/i.test(t.dialog)) && isButton && /^(send|press enter to send)\b/.test(n)) return { kind: 'message', action: 'Send this as a message on Facebook', text: boxText(t, /message|aa/i) };
  if (isButton && (/^\/settings/i.test(path) || /edit (profile|page)/i.test(t.dialog)) && /^(save|confirm|done|update|apply)\b/.test(n)) return { kind: 'profile', action: `Press "${t.name}" in the Facebook Page / settings`, text: t.texts.map((x) => `${x.name}: ${x.value}`).join('\n') || undefined };
  if (isButton && /^(delete|block|report|remove|submit|confirm|discard|hide)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" on Facebook`, text: t.texts[0]?.value, always: true };
  return { kind: 'free' };
}

/** Threads: likes, follows, reposts, replies and new threads. */
function classifyTh(t: Target): Verdict {
  const n = t.name.trim().toLowerCase();
  const isButton = isButtonOf(t);
  const path = pathOf(t.url);
  const who = t.creator || 'this account';
  if (/^(log out|switch (accounts?|profiles?)|add (an? )?(account|profile)|deactivate|delete (profile|account))\b/.test(n)) return { kind: 'never' };
  // The like button is named by its icon plus the count ("Like 3" / "Unlike 3").
  if (/^unlike( [0-9]|$)/.test(n) || /^(remove|undo) repost/.test(n)) return { kind: 'free' };
  if (/^like( [0-9][0-9.,]*\s*[kmb]?)?$/.test(n)) return t.pressed ? { kind: 'free' } : { kind: 'like' };
  if (isButton && /^follow( back)?$/.test(n)) {
    // People open a profile and look it over before following: not straight from a search card, a post or the Activity list.
    if (t.dialog || !/^\/@[\w.]+(\/(replies|media|reposts))?\/?$/i.test(path))
      return {
        kind: 'never',
        why: `Follow ${who} from their profile: open it${who.startsWith('@') ? ` (https://www.threads.com/${who})` : ''}, look over a few of their posts, then press Follow there. Following straight from a search card, a post or the Activity list is refused on Threads: people look first.`,
      };
    return { kind: 'follow' };
  }
  if (isButton && /^unfollow\b/.test(n)) return { kind: 'unfollow', action: `Unfollow ${who} on Threads` };
  // The post's own Repost button only opens the Repost / Quote menu: the menu's Repost line is the repost (counted once;
  // both used to count, so one repost took 2 slots and the day's Krypt repost was spent on the menu, release audit).
  if (isButton && n === 'repost') return t.words && t.role !== 'menuitem' ? { kind: 'free' } : { kind: 'repost' };
  // The composer's Post: a reply when it answers a thread, else a new thread.
  if (isButton && /^post( all)?$/.test(n)) {
    const boxes = t.texts.filter((x) => (t.dialog ? x.dlg : !x.dlg) && x.value);
    const text = (boxes.length ? boxes : t.texts.filter((x) => x.value)).map((x) => x.value).join('\n---\n') || undefined;
    const reply = /reply|replying/i.test(`${t.dialog} ${t.dialogText.slice(0, 200)}`) || (!t.dialog && /\/post\//.test(path));
    if (reply) return { kind: 'comment', action: `Reply to ${who === 'this account' ? 'this thread' : `${who}'s thread`} on Threads`, text };
    return { kind: 'post', action: 'Post this on Threads', text };
  }
  // The reply box under a thread sends with a button named "Reply" (the icon that opens it is "Reply" or "Reply 3": free while nothing is typed).
  if (isButton && n === 'reply') {
    const text = t.texts.filter((x) => x.value).map((x) => x.value).join('\n---\n');
    if (text) return { kind: 'comment', action: `Reply to ${who === 'this account' ? 'this thread' : `${who}'s thread`} on Threads`, text };
  }
  if (/^\/(messages|inbox|direct)/.test(path) && isButton && /^send\b/.test(n)) return { kind: 'message', action: 'Send this as a message on Threads', text: boxText(t, /message/i) };
  if (isButton && (/^\/settings/i.test(path) || /edit (profile|bio)|show instagram badge|profile privacy/i.test(`${t.dialog} ${t.dialogText.slice(0, 600)}`)) && /^(save|done|confirm|update)\b/.test(n)) return { kind: 'profile', action: `Press "${t.name}" in the Threads profile / settings`, text: t.texts.map((x) => `${x.name}: ${x.value}`).join('\n') || undefined };
  if (isButton && /^(delete|block|report|remove|restrict|mute|submit|confirm|discard)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" on Threads`, text: t.texts[0]?.value, always: true };
  return { kind: 'free' };
}

/** Pinterest: video Pins from the Pin creation tool; saves (repins), reactions, follows and comments. */
function classifyPin(t: Target): Verdict {
  const n = t.name.trim().toLowerCase();
  const isButton = isButtonOf(t);
  const path = pathOf(t.url);
  const who = t.creator || 'this account';
  if (/^(log out|switch accounts?|add (an? )?account|deactivate|delete (account|profile))\b/.test(n)) return { kind: 'never' };
  if (PIN_CREATE_PATH.test(path) || /create pin/i.test(t.dialog)) {
    if (isButton && /^(publish|schedule)$/.test(n)) {
      const field = (re: RegExp): string | undefined => t.texts.find((x) => re.test(x.name) && x.value)?.value;
      const parts = [field(/title/i) ? `Title: ${field(/title/i)}` : '', field(/description|tell everyone/i) ? `Description: ${field(/description|tell everyone/i)}` : '', field(/link/i) ? `Link: ${field(/link/i)}` : ''].filter(Boolean);
      return { kind: 'post', action: n === 'schedule' ? 'Schedule this Pin on Pinterest' : 'Publish this Pin on Pinterest', text: parts.join('\n') || undefined };
    }
    if (isButton && /^(delete|remove|discard)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" in the Pin creation tool`, text: t.dialogText || undefined, always: true };
    return { kind: 'free' };
  }
  if (isButton && n === 'save') return { kind: 'save' };
  // The board picker lists each board as "<board name> Save" (not on settings pages, where Save means something else).
  if (/ save$/.test(n) && !/^\/settings/i.test(path) && !/edit (profile|board)/i.test(t.dialog)) return { kind: 'save' };
  if (/^(react|like)\b/.test(n)) return t.pressed || /remove/.test(n) ? { kind: 'free' } : { kind: 'like' };
  if (isButton && /^follow$/.test(n)) return { kind: 'follow' };
  if (isButton && /^(following|unfollow)$/.test(n)) return { kind: 'unfollow', action: `Unfollow ${who} on Pinterest` };
  if (isButton && /^(post|done|send|comment)$/.test(n) && t.texts.some((x) => /comment|reply/i.test(x.name) && x.value)) return { kind: 'comment', action: `Comment on ${who === 'this account' ? 'this Pin' : `${who}'s Pin`} on Pinterest`, text: boxText(t, /comment|reply/i) };
  if ((/^\/(messages|inbox)/.test(path) || /message/i.test(t.dialog)) && isButton && /^send\b/.test(n)) return { kind: 'message', action: 'Send this as a message on Pinterest', text: boxText(t, /message|reply/i) };
  if (isButton && (/^\/settings/i.test(path) || /edit (profile|board)/i.test(t.dialog)) && /^(save|done|confirm|update)\b/.test(n)) return { kind: 'profile', action: `Press "${t.name}" in the Pinterest profile / settings`, text: t.texts.map((x) => `${x.name}: ${x.value}`).join('\n') || undefined };
  if (isButton && /^(delete|block|report|remove|submit|confirm|discard)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" on Pinterest`, text: t.texts[0]?.value, always: true };
  return { kind: 'free' };
}

// ── Discord ─────────────────────────────────────────────────────────────────
// A user account in the web app, used the way a member uses it: reading the servers it is in, reacting, short
// messages where a server allows them, answering DMs people start. Joining a server is its "follow", a reaction its
// "like", a message in a server its "comment", a DM reply its "message".
// Never by an AI: friend requests, a DM to someone who did not write first, voice / video / stages, Nitro and anything
// paid, giving an app or a bot access, creating or managing servers, invites, mass mentions.
const DC_VERIFY = /are you human|verify (your|by) (phone|email)|verification required|suspicious activity|unusual activity|we need to make sure|not a robot/i;
const DC_COLD =
  'Not sent: nobody but the account itself has written in this chat. Marketo never opens a DM with someone who did not write first (unasked DMs are what gets Discord accounts reported and disabled). Leave it; when they write, answer them here.';
const DC_NO_FRIENDS = 'Marketo does not send friend requests on Discord (requests to strangers are one of the first things Discord flags). People who want to talk add or message the account themselves; accepting a request somebody sent is fine.';
/** An emoji in Discord's picker: its picture's own name (":thumbsup:") or the emoji itself. */
const dcEmoji = (t: Target): boolean => (t.role === 'button' || t.tag === 'button' || t.role === 'gridcell' || t.role === 'option') && (/^:[\w+-]{1,40}:$/.test(t.name.trim()) || (/\p{Extended_Pictographic}/u.test(t.name) && t.name.trim().length <= 12));

function classifyDc(t: Target): Verdict {
  const n = t.name.trim().toLowerCase();
  const path = pathOf(t.url);
  const isButton = t.role === 'button' || t.tag === 'button';
  const dlg = `${t.dialog} ${t.dialogText.slice(0, 300)}`;
  if (t.tag === 'li') return { kind: 'free', hover: true };
  const inDm = /^\/channels\/@me\/\d+/i.test(path);
  if (inDm && t.tag === 'a' && /^https?:/i.test(t.href) && (!DC_HOST.test(hostOf(t.href)) || !!dcInvite(t.href) || /^\/(invite|oauth2|api)\b/i.test(pathOf(t.href))))
    return { kind: 'never', why: 'Never open a link, a file or an invite somebody sent in a DM: that is how Discord accounts get stolen, and most DMs from strangers with a link are scams aimed at this account. Do not answer those either. Tell the user if it looks real.' };
  if (inDm && (isButton || t.tag === 'a') && /^(accept invite|join server|join community|join guild|join|joined)$/.test(n))
    return { kind: 'never', why: 'No server is joined through an invite that came in a DM (the classic way accounts get pulled into scam servers). If the user wants this server, they say so, and it gets looked up and joined from its own page.' };
  if (DC_VERIFY.test(dlg)) return { kind: 'never', why: 'Discord is asking for proof of a person (a captcha, a phone or an email check). The user does that themselves in the Chrome tab; wait for them.' };
  if (/^(log ?out|switch accounts?|add (an )?account|manage accounts|delete account|disable account)\b/.test(n)) return { kind: 'never' };
  if (/\((voice|stage) channel\)|\b(voice|stage) channel\b/.test(n) || /^(mute|unmute|deafen|undeafen)$/.test(n) || /^(join (voice|call|stage)|start (a )?(voice|video) call|connect to voice|share your screen|go live|turn on camera|start an activity)\b/.test(n))
    return { kind: 'never', why: 'Voice, video, stages and screen sharing are not for an AI (it would sit in a voice channel on this computer\'s microphone). Text channels only.' };
  if (/^(add friend|send friend request|add to friends)\b/.test(n)) return { kind: 'never', why: DC_NO_FRIENDS };
  if (/\b(nitro|server boosts?|boost this server|quests?)\b/.test(n) || /^(subscribe|buy|purchase|upgrade|redeem|send (a )?gift|gift)\b/.test(n)) return { kind: 'never', why: 'Nitro, boosts, gifts, quests and anything paid on Discord are the user\'s.' };
  if (/^(authori[sz]e|add (an? )?(app|bot)|add to server)\b/.test(n)) return { kind: 'never', why: 'Giving an app or a bot access to the account or a server is the user\'s to decide.' };
  if (/^(create (a |my own )?server|add a server|create my own|create invite|invite (people|friends|to server)|server settings|edit channel|create channel|create category|create event|delete server|transfer ownership)\b/.test(n))
    return { kind: 'never', why: `"${t.name}" sets up or changes a server, or invites people into one: that is the user's to do.` };
  // Reactions: one already under a message ("👍, 3 reactions, press to react"), or a quick reaction in its hover bar.
  if (/press to react|^react with\b|^click to react\b|\breactions?, /.test(n)) return t.pressed || /press to remove|remove (your )?reaction/.test(n) ? { kind: 'free' } : { kind: 'like' };
  // Joining a server is the account's "follow" there.
  if ((isButton || t.tag === 'a') && /^(accept invite|join server|join community|join guild)$/.test(n)) return { kind: 'follow' };
  if (isButton && /^join [^ ]/.test(n) && !/\b(voice|call|stage|stream|activity|event|thread|game|vc)\b/.test(n)) return { kind: 'follow' };
  if (/^leave server$/.test(n)) return { kind: 'unfollow', action: 'Leave this Discord server' };
  if (isButton && (/^\/settings/i.test(path) || /user settings|edit (user )?profile|my account/i.test(dlg)) && /^(save|save changes|done|confirm|update|apply)\b/.test(n))
    return { kind: 'profile', action: `Press "${t.name}" in the Discord account settings`, text: t.texts.map((x) => `${x.name}: ${x.value}`).join('\n') || undefined };
  if ((isButton || t.role === 'menuitem') && /^(delete|delete message|block|report|report message|remove friend|ignore|close dm|kick|ban|timeout|mark as spam|submit report)\b/.test(n)) return { kind: 'other', action: `Press "${t.name}" on Discord`, text: t.texts[0]?.value, always: true };
  return { kind: 'free' };
}

/**
 * Discord sends with Enter. A DM chat's box is a message (only into a chat somebody else wrote in first); a server
 * channel's box is the account's "comment" there; a profile card's "Message @name" box would open a new DM: never.
 */
function classifyEnterDc(f: Focus): Verdict {
  const name = (f.name ?? '').toLowerCase();
  const path = pathOf(f.url ?? '');
  if (/add friend|friend request|their discord username|with their username/.test(name)) return { kind: 'never', why: DC_NO_FRIENDS };
  if (/^\/settings/i.test(path) || /^(about me|pronouns|display name|bio|custom status|set a custom status|nickname|what.s cookin)/.test(name)) return { kind: 'free' };
  // The quick switcher, an emoji or GIF search, a server's own forms: Enter only looks something up or goes on.
  if (!f.multiline && !/^message\b|reply|send a message/.test(name)) return { kind: 'free' };
  const inDm = /^\/channels\/@me\/\d+/i.test(path);
  if (/^message @/.test(name) && (!inDm || !!f.dialog)) return { kind: 'never', why: DC_COLD };
  if (inDm) {
    const dc = f.dc;
    if (dc && dc.theirs === 0 && (dc.known || dc.mine + dc.unknown === 0)) return { kind: 'never', why: DC_COLD };
    return { kind: 'message', action: 'Answer this Discord DM', text: f.value, dc };
  }
  return { kind: 'comment', action: 'Send this message in the Discord channel', text: f.value, dc: f.dc, channel: /#\s*([^\s#]+)\s*$/.exec(name)?.[1] };
}

/**
 * Why a Discord message can't go out as written (null = fine). Servers remove (and their bots report) links, invites
 * and mass mentions from members nobody knows; the same line pasted in several places is what Discord's own spam
 * filter looks for.
 */
function discordTextRule(a: IgAccount, v: Verdict): string | null {
  if ((v.kind !== 'comment' && v.kind !== 'message') || !v.text?.trim()) return null;
  const brand = store.get().brand;
  const warm = planFor(a, store.get().sessions, undefined, 'discord').phase.id;
  const rec = store.dcServer(a.id, v.dc?.guild ?? '');
  const pointed = Date.parse(rec?.pointedAt ?? '');
  return dcTextProblem(v.kind, v.text, {
    brand: brand.name ?? '',
    site: brand.site ?? '',
    early: warm === 'lurk' || warm === 'engage',
    server: rec,
    channel: v.channel,
    repliedBefore: (v.dc?.mine ?? 0) > 0,
    invites: ownInvites(brand),
    careful: store.dcCareful(),
    pointerWait: Number.isFinite(pointed) ? hoursTo(pointed, store.dcPace().pointerHours) : 0,
  });
}

/** The channel a Discord message box belongs to ("Message #free-plays" -> "free-plays"). */
const dcChannelOf = (boxName: string | undefined): string | undefined => /#\s*([^\s#]+)\s*$/.exec(boxName ?? '')?.[1];
/** The box is in the channel its server gives to members' own picks, plays or reads: a few lines with numbers are normal there. */
const dcShare = (a: IgAccount, site: BrowserSite, url: string, channel: string | undefined): boolean => site === 'discord' && inShareChannel(store.dcServer(a.id, guildOf(url)), channel);
/** A line pointing at the profile went out: its server keeps the time, so the next one waits (pointerHours). */
function noteDcPointer(a: IgAccount, site: BrowserSite, v: Verdict, url: string): void {
  const g = v.dc?.guild || guildOf(url);
  if (site === 'discord' && v.kind === 'comment' && g && v.text && dcPoints(v.text)) store.saveDcServer(a.id, g, { pointedAt: new Date().toISOString() });
}

/** The server a Discord page belongs to ("" on the DM side and everywhere else). */
const guildOf = (url: string): string => /^\/channels\/(\d+)/.exec(pathOf(url))?.[1] ?? '';
const hoursTo = (since: number, hours: number): number => Math.ceil((since + hours * 3_600_000 - Date.now()) / 3_600_000);
const SET_PACE = 'The number is the user\'s (set_settings discord_pace); never change it on your own.';

/**
 * Discord's own pacing, on top of the day's numbers (shared/discord.ts, research 2026-12-07): joins far apart, reading
 * before reacting and writing in a server the hub joined, the rules on record before the first message, a server
 * that is closed stays closed. Null = go on.
 */
function dcGuard(a: IgAccount, kind: Verdict['kind'], url: string, dc?: DcChat | null): string | null {
  const pace = store.dcPace();
  if (kind === 'follow') {
    const joins = store.dcJoins(a.id);
    const wait = joins.length ? hoursTo(joins[0], pace.joinGapHours) : 0;
    if (wait > 0) return `Not joined: this account joined a server ${Math.max(1, Math.round((Date.now() - joins[0]) / 3_600_000))}h ago, and the gap is ${pace.joinGapHours} ${DC_PACE_LABEL.joinGapHours} (Discord names joining servers quickly as spam, and moderators see every join date). About ${wait}h to go: read in the servers it is already in. ${SET_PACE}`;
    const week = joins.filter((t) => Date.now() - t < 7 * 86_400_000).length;
    if (week >= pace.joinsPerWeek) return `Not joined: ${week} server joins in the last 7 days, and the cap is ${pace.joinsPerWeek} a week. A real member is active in a handful of servers; more joins make the account look like an advertiser. ${SET_PACE}`;
    return null;
  }
  if (kind !== 'like' && kind !== 'comment' && kind !== 'unfollow') return null;
  const g = dc?.guild || guildOf(url);
  if (!g) return null;
  const rec = store.dcServer(a.id, g);
  const where = rec?.name || dc?.name || 'this server';
  if (rec?.closed && kind !== 'unfollow') return `Nothing goes into ${where}: it is closed for this account (${rec.closed}). Read only there, or leave it alone. Only the user reopens it (discord_server with closed "").`;
  const joined = Date.parse(rec?.joinedAt ?? '');
  if (Number.isFinite(joined)) {
    const hours = kind === 'like' ? pace.firstReactionHours : kind === 'comment' ? pace.firstMessageHours : pace.leaveHours;
    const wait = hoursTo(joined, hours);
    if (wait > 0)
      return kind === 'unfollow'
        ? `Not left: the account joined ${where} less than ${hours}h ago, and a join followed by a quick leave is what moderators and Discord flag. About ${wait}h to go. ${SET_PACE}`
        : `Not yet in ${where}: the account joined it under ${hours}h ago (${DC_PACE_LABEL[kind === 'like' ? 'firstReactionHours' : 'firstMessageHours']}: ${hours}). New members who ${kind === 'like' ? 'react' : 'write'} right away are what server bots and moderators watch for. About ${wait}h to go: read the rules channel, the pins and the last day of chat. ${SET_PACE}`;
  }
  // Careful mode only: the rules are on record before the first message (otherwise the page just suggests it).
  if (kind === 'comment' && !rec?.rules && store.dcCareful())
    return `No message in ${where} yet (careful mode): the hub has no record of its rules. Open its rules channel (and the pins of the channel you want to write in), read them, then save what they allow with discord_server (server ${g}: rules in a line or two, share_channel if members post their own picks, plays or reads somewhere, promo_channel if members may advertise their own work or server somewhere, naming_ok only if the rules say so). When unsure, the answer is no. Then write.`;
  return null;
}

/** What clicking an element does on the platform the tab is on. */
const verdictOn = (site: BrowserSite, x: Target, a: IgAccount): Verdict =>
  site === 'youtube' ? classifyYt(x, a) : site === 'x' ? classifyX(x) : site === 'tiktok' ? classifyTt(x) : site === 'facebook' ? classifyFb(x) : site === 'threads' ? classifyTh(x) : site === 'pinterest' ? classifyPin(x) : site === 'discord' ? classifyDc(x) : classify(x);

/** Boxes where Enter only starts a new line: captions, descriptions, titles and new-post composers (X's "Post text" too: Enter never sends there). */
const COMPOSER_BOX = /caption|post text|what.s happening|add another post|on your mind|start a thread|new thread|compose|description|describe|tell (everyone|viewers)|title|write something|create (a )?(post|pin|reel)/i;
/** Pages and dialogs that are a new post being made, whatever the box is called there. */
const composerPage = (site: BrowserSite, url: string, dialog: string): boolean =>
  (site === 'facebook' && isFbComposer(url)) ||
  (site === 'tiktok' && TT_STUDIO_PATH.test(pathOf(url))) ||
  (site === 'pinterest' && PIN_CREATE_PATH.test(pathOf(url))) ||
  (site === 'x' && /^\/compose\//i.test(pathOf(url))) ||
  /create|new post|new reel|edit info|create pin/i.test(dialog);
/** A chat page or window: a text box there sends a direct message. */
const chatPlace = (url: string, dialog: string): boolean => /^\/(direct|messages?|inbox)(\/|$)/i.test(pathOf(url)) || /chat|messenger|conversation/i.test(dialog);

/**
 * Enter in a filled text box submits it. A box whose name says what it is goes by its name; on the social sites a
 * multi-line box nothing names (another UI language, a renamed box) counts as a comment, or a message on a chat page:
 * the limits, the per-thread cap and the text check apply to it rather than letting it through as free text.
 */
function classifyEnter(f: Focus, site: BrowserSite): Verdict {
  if (!f.editable || f.search || !f.value) return { kind: 'free' };
  if (site === 'discord') return classifyEnterDc(f);
  const name = f.name ?? '';
  const url = f.url ?? '';
  const dialog = f.dialog ?? '';
  if (/comment|reply/i.test(name)) return { kind: 'comment', action: `Post this comment${f.creator ? ` on ${f.creator}'s post` : ''}`, text: f.value };
  if (/message/i.test(name)) return { kind: 'message', action: 'Send this as a direct message', text: f.value };
  if (COMPOSER_BOX.test(name) || (f.multiline && composerPage(site, url, dialog))) return { kind: 'free' };
  if (f.multiline && site !== 'youtube' && site !== 'rewards') {
    if (chatPlace(url, dialog)) return { kind: 'message', action: `Send this as a direct message (a text box Marketo could not name${name ? `: "${name}"` : ''})`, text: f.value };
    return { kind: 'comment', action: `Post this comment${f.creator ? ` on ${f.creator}'s post` : ''} (a text box Marketo could not name${name ? `: "${name}"` : ''})`, text: f.value };
  }
  if (f.multiline) return { kind: 'free' };
  return { kind: 'other', action: `Submit "${name || 'this text'}"`, text: f.value };
}

function quotaLine(a: IgAccount, site: Site = 'instagram'): string {
  const plan = planFor(a, store.get().sessions, undefined, site);
  const q = plan.phase.quota;
  const net = isNetwork(site);
  const watch = net ? netOf(a, site)?.watchOnly : a.watchOnly;
  const flags = [watch ? `WATCH-ONLY (no ${quotaKeys(site).filter((k) => k !== 'minutes').map((k) => quotaLabel(k, site)).join(', ')})` : '', a.status === 'paused' ? 'PAUSED' : ''].filter(Boolean).join(' · ');
  return `Today${net ? ` on ${NETWORK_LABEL[site]}${hasWarmup(site) ? ` (warm-up day ${plan.day}, ${plan.phase.name})` : ''}` : ''} for ${a.handle}: ${quotaKeys(site).map((k) => `${Math.round(plan.done[k] * 10) / 10}/${k === 'minutes' ? plan.budgetMinutes : q[k]} ${quotaLabel(k, site)}`).join(', ')}.${flags ? ` ${flags}.` : ''}`;
}

function ytLine(a: IgAccount): string {
  return `YouTube Shorts published today for ${a.handle}: ${ytUploadsToday(a)}/${ytLimit(a)}.${a.status === 'paused' ? ' PAUSED.' : ''}`;
}

/** The limits are the user's to set: every refusal says where. */
const userSets = (what: string): string => `${what} is the user's own to set (Accounts page > Daily limits, or save_account limits when they ask for a number): tell them, do not change it yourself.`;
const USER_CAN_RAISE = userSets('This limit');

/** Throws with the reason when the account's channel may not publish now. */
function checkYt(a: IgAccount): void {
  if (a.status === 'paused') throw new Error(`${a.handle} is paused: nothing gets published. The user un-pauses it on the Accounts page.`);
  const n = ytUploadsToday(a);
  if (n >= ytLimit(a)) throw new Error(`Today's limit is reached for ${a.handle} on YouTube: ${n}/${ytLimit(a)} Shorts published. No more today. ${USER_CAN_RAISE}`);
}

/** Unconfirmed post clicks (not yet in the post log) block for this long: long enough to stop a double post, short enough to retry one that didn't go through. */
const UNCONFIRMED_GAP_MIN = 15;
/** YouTube Studio's dialog when Publish is pressed before its checks finish. */
const YT_HELD = /still checking|publish anyway/i;
const postClicks = new Map<string, number>();
/** A long video put into Studio's upload dialog (browser_attach_long), per account: its Save / Publish is that long
 *  video, not a Short, so the Shorts limit and post gap do not apply to it and it is not counted as one. */
const longUploads = new Map<string, { id: string; title: string; at: number }>();
const LONG_HOLD_MS = 3 * 3600_000;
function longPending(a: IgAccount): { id: string; title: string } | null {
  const l = longUploads.get(a.id);
  return l && Date.now() - l.at < LONG_HOLD_MS ? l : null;
}
/** Seconds the hub stays on the page after Post / Share / Publish, so the upload finishes before anything else opens. */
const POST_SETTLE_S: Record<Site, number> = { instagram: 25, youtube: 0, x: 8, tiktok: 25, facebook: 40, threads: 30, pinterest: 20, discord: 0 };
/** Sites where a post was lost by leaving mid-upload: after the fixed wait, the click keeps waiting while the page still shows the upload, up to UPLOAD_HOLD_MS in all. */
const UPLOAD_WATCH = new Set<BrowserSite>(['facebook', 'threads']);
const UPLOAD_HOLD_MS = 5 * 60_000;
/** Words a page shows while a post is still going up (Facebook's "Reel processing" is the upload itself). */
const UPLOADING = /\b(reel processing|processing (your )?(reel|video)|uploading|posting\.\.\.|sharing\.\.\.)|\b(upload(ing)?|processing)\b[^\n]{0,20}\b\d{1,2}%/i;
/**
 * Business Suite's "Reel processing" box after Share: "Once your reel finishes processing, it will be published".
 * It never closes by itself, and the reels that were left with it open never went live (Nov 18, three times);
 * the ones where Done was pressed did (Nov 17, Nov 19). So the hub presses Done itself.
 */
const FB_PROCESSING_BOX = /once your reel finishes processing|it will be published and you will be notified/i;

/** Press Done on Facebook's "Reel processing" box when it is up. True when it was pressed. */
async function fbProcessingDone(tab: Tab, text: string): Promise<boolean> {
  if (tab.site !== 'facebook' || !FB_PROCESSING_BOX.test(text)) return false;
  const ref = await inPage<number>(tab, `window.__mk.byName(${JSON.stringify('^done$')})`).catch(() => 0);
  const t = ref ? await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null) : null;
  if (!t || t.gone) return false;
  await mouseClick(tab, t.x, t.y);
  await sleep(2500);
  return true;
}
/** A follow button that has not followed anyone (yet). */
const FOLLOW_LABEL = /^follow( back)?$/i;

/** The exact number at the end of a button's name ("Favorites 320"); null when there is none or it is rounded ("4.6K"). */
export function countIn(name: string | null): number | null {
  const all = [...(name ?? '').matchAll(/(\d[\d,.]*)\s?([kmb])?(?![a-z])/gi)];
  const m = all[all.length - 1];
  if (!m || m[2] || m[1].includes('.')) return null;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** A post that was sent but never showed up on the profile: today's slot is given back, once the AI has looked (post_failed). */
export function postFailed(handle: string | undefined, site: Site): Outcome {
  let a: IgAccount;
  try {
    a = account(handle);
  } catch (e) {
    return { ok: false, text: (e as Error).message };
  }
  if (site === 'youtube') return { ok: false, text: 'YouTube counts a Short only when Studio says it published, so there is no slot to give back. If Studio lists no such video, tell the user.' };
  if (!siteOn(a, site)) return { ok: false, text: NOT_ON(a, site) };
  const d = store.get();
  const confirmedSince = (t: number): boolean => {
    const from = t - 60_000;
    const reel = d.reels.some((r) => {
      const at = linkOn(r, site)?.at;
      return !!at && Date.parse(at) >= from && (!r.postedBy || sameHandle(r.postedBy, a.handle));
    });
    // A post logged since the click, unless it is an old one being read off the profile.
    const logged = d.posts.some((p) => p.site === site && sameHandle(p.handle, a.handle) && Date.parse(p.addedAt) >= from && (!p.postedAt || Date.parse(p.postedAt) >= from - 24 * 3_600_000));
    return reel || logged;
  };
  const r = store.releasePost(a.handle, site, confirmedSince);
  if (!r.ok) return { ok: false, text: r.text };
  postClicks.delete(`${a.id}|${site}`);
  deps.log('info', `[browser] ${a.handle} post on ${SITES[site].label} reported as not live: slot given back`);
  void broadcast();
  return { ok: true, text: `Gave the slot back. ${quotaLine(store.findAccount(a.id), site)}\nIt can be tried once more now: attach again, press Post / Share, and after the hub's wait check the profile before anything else. Say in the report that the first upload was lost.` };
}

/** Throws when the account posted on this platform too recently. */
function checkGap(a: IgAccount, site: Site): void {
  const d = store.get();
  const confirmed: number[] = [];
  for (const r of d.reels) {
    const at = linkOn(r, site)?.at;
    if (at && (!r.postedBy || sameHandle(r.postedBy, a.handle))) confirmed.push(Date.parse(at));
  }
  for (const p of d.posts) if (p.site === site && p.postedAt && sameHandle(p.handle, a.handle)) confirmed.push(Date.parse(p.postedAt));
  // Post clicks the hub recorded (kept in the sessions, so a restart does not forget them) count like posts.
  const clicks = [postClicks.get(`${a.id}|${site}`) ?? 0, ...(site === 'youtube' ? (a.youtube?.uploads ?? []).map((u) => Date.parse(u)) : [lastPostClickAt(d.sessions, a, site)])];
  const lastConfirmed = Math.max(0, ...confirmed.filter((n) => Number.isFinite(n) && n <= Date.now() + 60_000));
  const lastClick = Math.max(0, ...clicks.filter(Number.isFinite));
  const mins = (t: number): number => Math.floor((Date.now() - t) / 60_000);
  // The user's own spacing for this platform, otherwise the recommended one.
  const gap = postGap(a, site);
  const clock = (t: number): string => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (lastConfirmed && mins(lastConfirmed) < gap)
    throw new Error(`${a.handle} posted on ${SITES[site].label} ${mins(lastConfirmed)} min ago (${clock(lastConfirmed)}). Posts there are spaced at least ${gap} min apart so they don't land back to back: the next one can go after ${clock(lastConfirmed + gap * 60_000)}. Close the composer without posting. ${userSets('The spacing')}`);
  // A click that is not in the post log yet: it holds the same spacing as a post (never under 2 minutes, so a slow upload
  // is not posted twice), until post_failed gives the slot back because it never went live. A click that has since been
  // confirmed does not count. YouTube has no post_failed (Studio says when it published), so there the wait stays short.
  const unconfirmed = site === 'youtube' ? Math.max(2, Math.min(UNCONFIRMED_GAP_MIN, gap)) : Math.max(2, gap);
  if (lastClick && lastClick > lastConfirmed + 60_000 && mins(lastClick) < unconfirmed)
    throw new Error(`A post was sent on ${SITES[site].label} for ${a.handle} ${mins(lastClick)} min ago (${clock(lastClick)}) and is not confirmed yet. Check the profile: if it went up, mark_posted it (or log_posts with its link); the next post there can go after ${clock(lastClick + unconfirmed * 60_000)}. If it really did not go up, post_failed with platform "${site}" gives the slot back and lets you try once more.`);
}

/** Throws with the reason when the account may not do this now. */
/** Paused and watch-only stop every action, limits or not. */
function checkActive(a: IgAccount, verb: string, site: Site = 'instagram'): void {
  const on = isNetwork(site) ? ` on ${NETWORK_LABEL[site]}` : '';
  if (a.status === 'paused') throw new Error(`${a.handle} is paused: no ${verb}. The user un-pauses it on the Warming page.`);
  if (isNetwork(site) ? netOf(a, site)?.watchOnly : a.watchOnly) throw new Error(`${a.handle} is watch-only${on}: no ${verb}. Scroll and watch only. The user switches this off on the Accounts page.`);
}

function checkAllowed(a: IgAccount, key: keyof Quota, verb: string, site: Site = 'instagram'): void {
  const on = isNetwork(site) ? ` on ${NETWORK_LABEL[site]}` : '';
  checkActive(a, verb, site);
  const plan = planFor(a, store.get().sessions, undefined, site);
  if (plan.left[key] <= 0) throw new Error(`Today's limit is reached for ${a.handle}${on}: ${plan.done[key]}/${plan.phase.quota[key]} ${quotaLabel(key, site)}${plan.phase.quota[key] === 0 && plan.own[key] === undefined ? ` (none recommended yet in the ${plan.phase.name} phase)` : ''}. No more ${verb} today. ${USER_CAN_RAISE}`);
  // The time budget stops engagement for the day, except an action the user gave their own number while leaving the time budget at the recommended one:
  // their number is what they asked for, and a recommended budget does not cut it short.
  const timeBound = plan.own[key] === undefined || plan.own.minutes !== undefined;
  if (key !== 'posts' && key !== 'messages' && timeBound && plan.left.minutes <= 0) throw new Error(`Today's time budget for ${a.handle} is used up (${Math.round(plan.done.minutes * 10) / 10}/${plan.budgetMinutes} min). Stop engaging for today; log_session to close the session. ${USER_CAN_RAISE}`);
}

/** YouTube: why the AI may not act in this window (null = fine). */
async function ytBlock(tab: Tab, a: IgAccount, lang: string): Promise<string | null> {
  const url = await tab.s.url();
  const place = tab.s.place;
  const inChrome = tab.s.kind === 'chrome';
  const c = await tab.s.cookies();
  if (!c.loggedIn) return `${a.handle}'s YouTube is not signed in ${inChrome ? 'in this Chrome profile' : 'here'}. Ask the user to sign in to the Google account that owns the channel in the ${place} (it is open for them). Never ask for or type a password.`;
  if (!YT_HOST.test(hostOf(url))) return `The ${place} is on ${hostOf(url) || 'another page'}, not youtube.com (a Google page is for the user). browser_open with site "youtube" goes back to YouTube Studio.`;
  if (SITES.youtube.gated(url)) return `Google is asking for a sign-in, consent or security check. The user has to do that themselves in the ${place}; wait for them.`;
  const saved = a.youtube?.channelId;
  if (saved && tab.channelId && tab.channelId !== saved)
    return `YouTube Studio is on channel ${tab.channelName ? `"${tab.channelName}" ` : ''}(${tab.channelId}), not the one saved for ${a.handle} (${a.youtube?.channelName ? `"${a.youtube.channelName}" ` : ''}${saved}). Ask the user to switch channels in Studio (their profile picture > Switch account), or to forget the saved channel on the Accounts page if it changed.`;
  if (lang && !/^en\b/i.test(lang)) return `YouTube is showing in "${lang}". The safety rules read English button labels, so buttons stay locked until the user switches YouTube's language to English (profile picture > Language).`;
  return null;
}

const LANG_SETTING: Record<Network, string> = {
  x: 'Settings > Accessibility, display and languages > Languages',
  tiktok: 'Settings > Language',
  facebook: 'Settings & privacy > Language and region',
  threads: 'Settings > Language, or the Instagram app language',
  pinterest: 'Settings > Profile > Language',
  discord: 'User Settings > Language',
};

/** X / TikTok: why the AI may not act in this window (null = fine). */
async function netBlock(tab: Tab, a: IgAccount, lang: string): Promise<string | null> {
  const n = tab.site as Network;
  const L = NETWORK_LABEL[n];
  const p = netOf(a, n);
  const url = await tab.s.url();
  const place = tab.s.place;
  const inChrome = tab.s.kind === 'chrome';
  const want = p?.handle;
  const c = await tab.s.cookies();
  if (!c.loggedIn) return `${a.handle}'s ${L} is not signed in ${inChrome ? 'in this Chrome profile' : 'here'}. Ask the user to sign in to ${want ?? `its ${L} account`} in the ${place} (it is open for them). Never ask for or type a password.`;
  if (!SITES[n].host.test(hostOf(url))) return `The ${place} is on ${hostOf(url) || 'another page'}, not ${SITES[n].domain}. browser_open with site "${n}" goes back to ${L}.`;
  if (SITES[n].gated(url)) {
    await noteHumanCheck(tab, a, url);
    return `${L} is asking for a login or a security check. The user has to do that themselves in the ${place}; wait for them.`;
  }
  if (n === 'discord' && (await inPage<boolean>(tab, 'window.__mk.dcCaptcha()').catch(() => false))) {
    await noteHumanCheck(tab, a, url, true);
    return `Discord is showing an "are you human" check. The user solves it themselves in the ${place}; wait for them, then take a fresh browser_snapshot. It usually means the account moved too fast (joins, messages): slow down afterwards.`;
  }
  const dcLimit = n === 'discord' ? await inPage<string>(tab, 'window.__mk.dcLimit()').catch(() => '') : '';
  if (dcLimit) {
    await noteHumanCheck(tab, a, url, true);
    return `Discord is showing "${dcLimit}": the account is being limited or asked to prove itself. Stop everything on Discord now and tell the user in plain words; only they can deal with it (and nothing may be retried or worked around). Discord stays read-only for this account for the next ${HUMAN_CHECK_HOURS} hours. Discord's rules do not allow automating a user account, so the next step after this can be the account being disabled: the user decides whether to go on at all.`;
  }
  if (n === 'tiktok' && (await inPage<boolean>(tab, 'window.__mk.captcha()').catch(() => false))) {
    await noteHumanCheck(tab, a, url, true);
    return `TikTok is showing a security check (a puzzle or "verify it's you"). The user solves it themselves in the ${place}; wait for them, then take a fresh browser_snapshot. Slow down afterwards: it usually means the session moved too fast.`;
  }
  if (tab.signedInAs && want && !sameHandle(tab.signedInAs, want)) return `${L} here is signed in as @${tab.signedInAs}, not ${want}. Ask the user to switch accounts on ${L} (or fix the ${L} handle on the Accounts page).`;
  if (p?.userId && c.userId && p.userId !== c.userId && !tab.signedInAs) return `A different ${L} account than ${want ?? 'the saved one'} is signed in here. Ask the user to check the ${place}.`;
  if (lang && !/^en\b/i.test(lang)) return `${L} is showing in "${lang}". The safety limits read English button labels, so buttons stay locked until the user switches ${L}'s language to English (${LANG_SETTING[n]}).`;
  return null;
}

/** Why the AI may not act on this page at all (null = fine). */
async function inputBlock(tab: Tab, a: IgAccount, lang: string): Promise<string | null> {
  if (tab.site === 'reddit') return 'Reddit is read only here: reddit_read pulls stories, nothing is clicked or typed there.';
  if (tab.site === 'rewards') return rewardsBlock(tab);
  if (tab.site === 'youtube') return ytBlock(tab, a, lang);
  if (isNetwork(tab.site)) return netBlock(tab, a, lang);
  const url = await tab.s.url();
  const place = tab.s.place;
  const inChrome = tab.s.kind === 'chrome';
  if (!IG_HOST.test(hostOf(url))) return `The ${place} is on ${hostOf(url) || 'another page'}, not instagram.com. browser_open goes back to Instagram.`;
  const c = await tab.s.cookies();
  if (!c.loggedIn) return `${a.handle} is not signed in ${inChrome ? 'in this Chrome profile' : 'here'}. Ask the user to sign in in the ${place} (it is open for them). Never ask for or type a password.`;
  if (GATED_PATH.test(pathOf(url))) return `Instagram is asking for a login or a security check. The user has to do that themselves in the ${place}; wait for them.`;
  if (tab.signedInAs && !sameHandle(tab.signedInAs, a.handle))
    return inChrome
      ? `This Chrome profile is signed in as @${tab.signedInAs}, not ${a.handle}. Ask the user to open the Chrome profile where ${a.handle} is signed in and press "Use this Chrome profile in Marketo" in the Krypt Marketo extension (or to fix the handle on the Accounts page).`
      : `This window is signed in as @${tab.signedInAs}, not ${a.handle}. Ask the user to sign in with the right account (or fix the handle on the Accounts page).`;
  if (a.igUserId && c.userId && a.igUserId !== c.userId && !tab.signedInAs) return `A different Instagram account than ${a.handle} is signed in here. Ask the user to check the ${place}.`;
  if (lang && !/^en\b/i.test(lang)) return `Instagram is showing in "${lang}". The safety limits read English button labels, so buttons stay locked until the user switches Instagram's language to English (Settings > Language and translations).`;
  return null;
}

// ── Content Rewards (contentrewards.com) ───────────────────────────────────
// The AI only reads campaigns and submissions there and submits post links. Joining or leaving a campaign, connecting
// accounts, money and settings stay with the user (they accept terms or move money).
const RW_NEVER = /\b(join|leave|withdraw|cash ?out|payouts?|connect|disconnect|unlink|delete|remove|log ?out|sign ?out|save changes|upgrade|subscribe|buy|purchase|pay now|launch a campaign|book a call)\b/i;

async function rewardsBlock(tab: Tab): Promise<string | null> {
  const url = await tab.s.url();
  if (!RW_HOST.test(hostOf(url))) return `The ${tab.s.place} is on ${hostOf(url) || 'another page'}, not contentrewards.com (a sign-in page is for the user). browser_open with site "rewards" goes back.`;
  if (SITES.rewards.gated(url)) return `Content Rewards is asking for a sign-in. The user signs in themselves in the ${tab.s.place}; wait for them. Never type a password.`;
  return null;
}

function rewardsHead(tab: Tab, a: IgAccount, snap: Snap): string[] {
  const out = snap.lines.length < 400 && snap.lines.some((l) => /\b(log ?in|sign ?in|sign up)\b/i.test(l)) && !snap.lines.some((l) => /account menu|submissions|earnings/i.test(l));
  const head = [
    `${tab.s.place} (for ${a.handle}'s Chrome profile)${out ? ' · LOOKS SIGNED OUT: the user signs in (never type a password)' : ''}`,
    `${snap.url} · scrolled ${snap.y}/${snap.max}px${snap.modal ? ` · a dialog is open ("${snap.modal}"); only the dialog is listed` : ''}`,
    'Here you read campaigns, rules and submissions, press "Submit clip", paste a post link and send it. Joining or leaving campaigns, connecting accounts, money and settings are the user\'s.',
  ];
  // A dialog with a tick box still empty ("I've read the requirements and accept..."): its button does nothing until
  // the box is ticked, and nothing on the page says so.
  if (snap.modal) {
    const open = snap.lines.filter((l) => /^\[\d+\] checkbox /.test(l) && !/\((?:[^()]*, )?checked(?:, [^()]*)?\)\s*$/.test(l) && !/\bdisabled\b[^"]*$/.test(l));
    if (open.length) head.push(`NOT TICKED YET: ${open.map((l) => l.slice(0, 110)).join(' · ')}. browser_click its number first (the listing then shows it as checked); the dialog's button does nothing before that.`);
  }
  if (tab.blocked) {
    head.push(`Blocked: ${tab.blocked.slice(0, 120)} did not open (only contentrewards.com opens here).`);
    tab.blocked = null;
  }
  return head;
}

async function rewardsClick(tab: Tab, a: IgAccount, ref: number, t: Target): Promise<Outcome> {
  const label = `${t.name} ${t.href}`.trim();
  if (RW_NEVER.test(t.name) || /\/(settings|earnings)\b.*(withdraw|payout)/i.test(t.href))
    return { ok: false, text: `"${t.name}" is for the user to press on Content Rewards (joining or leaving campaigns, connecting accounts, money and settings are theirs). Put it in the report if it is needed.` };
  deps.log('info', `[browser] ${a.handle} Content Rewards click: ${label.slice(0, 120)}`);
  await mouseClick(tab, t.x, t.y);
  await sleep(rand(700, 1200));
  return { ok: true, text: `Clicked [${ref}] "${t.name}".\n${(await read(tab, a)).text}` };
}

// ── Reading the page ───────────────────────────────────────────────────────
async function readYt(tab: Tab, a: IgAccount, snap: Snap): Promise<string[]> {
  const c = await tab.s.cookies();
  const ch = snap.channel;
  if (c.loggedIn && ch?.id) {
    tab.channelId = ch.id;
    if (ch.name) tab.channelName = ch.name;
    // The first channel seen in Studio is the account's from now on; another one later locks the buttons.
    // Not when other accounts use YouTube in this Chrome profile (one Google sign-in, several channels): then each one's
    // channel is set by the user, and the one Studio happens to show may well be another account's.
    if (a.youtube && !a.youtube.channelId && !ytPeers(a).length && !store.get().igAccounts.some((x) => x.id !== a.id && x.youtube?.channelId === ch.id))
      store.saveAccount({ id: a.id, youtube: { ...a.youtube, channelId: ch.id, channelName: ch.name || undefined } });
    else if (a.youtube && a.youtube.channelId === ch.id && ch.name && a.youtube.channelName !== ch.name) store.saveAccount({ id: a.id, youtube: { ...a.youtube, channelName: ch.name } });
  }
  if (!c.loggedIn) {
    tab.channelId = undefined;
    tab.channelName = undefined;
  }
  const saved = store.findAccount(a.id).youtube?.channelId;
  const name = tab.channelName ? `"${tab.channelName}" ` : '';
  const who = !c.loggedIn
    ? `NOT SIGNED IN (the user signs in to Google in this ${tab.s.kind === 'chrome' ? 'Chrome tab' : 'window'}; never type a password)`
    : tab.channelId
      ? saved && saved !== tab.channelId
        ? `STUDIO IS ON CHANNEL ${name}(${tab.channelId}), NOT THE ONE SAVED FOR ${a.handle} (${saved})`
        : `signed in · channel ${name}(${tab.channelId})`
      : `signed in${saved ? ` · saved channel ${a.youtube?.channelName ? `"${a.youtube.channelName}" ` : ''}(${saved})` : ''}`;
  const head = [`${tab.s.place} for ${a.handle} · ${who}`, `${snap.url} · scrolled ${snap.y}/${snap.max}px${snap.modal ? ` · a dialog is open ("${snap.modal}"); only the dialog is listed` : ''}`, ytLine(store.findAccount(a.id))];
  if (tab.blocked) {
    head.push(`Blocked: ${tab.blocked.slice(0, 120)} did not open (only youtube.com opens here).`);
    tab.blocked = null;
  }
  if (SITES.youtube.gated(snap.url) || !YT_HOST.test(hostOf(snap.url))) head.push('This is a Google sign-in / consent page: the user handles it. Do not type here.');
  return head;
}

async function readNet(tab: Tab, a: IgAccount, snap: Snap): Promise<string[]> {
  const n = tab.site as Network;
  const L = NETWORK_LABEL[n];
  const c = await tab.s.cookies();
  if (tab.conn && c.loggedIn && snap.me) tab.conn.net[n].me = snap.me;
  if (c.loggedIn && snap.me) {
    if (tab.signedInAs !== snap.me) {
      tab.signedInAs = snap.me;
      void broadcast();
    }
    const p = netOf(a, n)!;
    // No handle given: the first one seen signed in becomes it. Its user id is saved once the handle matches.
    if (!p.handle) saveNet(a.id, n, { ...p, handle: normalizeHandle(snap.me), ...(c.userId ? { userId: c.userId } : {}) });
    else if (sameHandle(snap.me, p.handle) && c.userId && p.userId !== c.userId) saveNet(a.id, n, { ...p, userId: c.userId });
  }
  // Facebook shows no handle to read: the user id first seen signed in becomes the account's.
  if (n === 'facebook' && c.loggedIn && c.userId && !netOf(a, n)?.userId) saveNet(a.id, n, { ...netOf(a, n)!, userId: c.userId });
  if (!c.loggedIn) tab.signedInAs = undefined;
  const acct = store.findAccount(a.id);
  const want = netOf(acct, n)?.handle;
  const who = !c.loggedIn
    ? `NOT SIGNED IN (the user signs in in this ${tab.s.kind === 'chrome' ? 'Chrome tab' : 'window'}; never type a password)`
    : tab.signedInAs
      ? !want || sameHandle(tab.signedInAs, want)
        ? `signed in as @${tab.signedInAs}`
        : `SIGNED IN AS @${tab.signedInAs}, NOT ${want}`
      : 'signed in';
  const head = [
    `${tab.s.place} for ${a.handle}${want && !sameHandle(want, a.handle) ? ` (${L}: ${want})` : ''} · ${who}`,
    `${snap.url} · scrolled ${snap.y}/${snap.max}px${snap.modal ? ` · a dialog is open ("${snap.modal}"); only the dialog is listed` : ''}`,
    quotaLine(acct, n),
  ];
  if (tab.blocked) {
    head.push(`Blocked: ${tab.blocked.slice(0, 120)} did not open (only ${SITES[n].domain} opens here).`);
    tab.blocked = null;
  }
  if (SITES[n].gated(snap.url)) head.push('This is a login / security page: the user handles it. Do not type here.');
  if (snap.captcha) head.push(`${L} is showing a security check: the user solves it. Do not click it; wait, then look again.`);
  if (n === 'discord' && snap.limit)
    head.push(`Discord is showing "${snap.limit}": the account is being limited or asked to prove itself. Stop everything on Discord now and tell the user in plain words; only they can deal with it, and nothing may be retried or worked around. Discord is read-only for this account for the next ${HUMAN_CHECK_HOURS} hours. Automating a user account is against Discord's rules, so the next step after this can be the account being disabled: the user decides whether to go on at all.`);
  if (n === 'discord' && !SITES[n].gated(snap.url)) {
    const dc = snap.dc;
    if (dc?.dm) head.push(dc.theirs ? 'A DM chat: they have written here, so it can be answered (type in the Message box, Enter sends). A line or two, what they asked.' : 'A DM chat nobody but the account has written in: nothing can be sent here (no DMs to people who did not write first).');
    else if (dc?.channel) {
      head.push('A server channel. Every message has a number: browser_click on it points the mouse at it and its Add Reaction / Reply buttons appear. Enter in the Message box sends. Read the channel (and the rules channel of the server) before writing in it.');
      const rec = store.dcServer(a.id, dc.guild);
      const why = dcGuard(a, 'comment', snap.url, dc);
      if (rec?.closed) head.push(`This server is closed for the account (${rec.closed}): read only.`);
      else if (why && !rec?.rules && !Number.isFinite(Date.parse(rec?.joinedAt ?? ''))) head.push(`No rules on record for this server (id ${dc.guild}): read its rules channel, then discord_server saves what they allow. No message goes out here before that (careful mode).`);
      else if (why) head.push(why);
      else if (!rec?.rules && !rec?.plan) head.push(`Nothing on record for this server yet (id ${dc.guild}). Before writing here, look at its rules channel and save what matters with discord_server (rules, share_channel, plan); a channel worth pulling from is saved with discord_source.`);
      else if (rec) head.push(`This server, as recorded: ${rec.rules ?? '(no rules saved)'}${rec.promo ? ` Members' own work goes in #${rec.promo}.` : store.dcCareful() ? ' No channel for members\' own work on record: no product names or links here.' : ''}${rec.naming ? ' Naming your own product when asked is allowed, with "i make it" said.' : ''}${rec.share ? ` Members' own posts (picks, plays, clips, submissions) go in #${rec.share.split(',').map((x) => x.trim()).filter(Boolean).join(', #')}: lines with links and numbers are fine there.` : ''}${rec.plan ? ` The plan here: ${rec.plan}` : ''}`);
      if (dc.slow) head.push('Slow mode is on here and its wait is running: nothing can be sent in this channel right now. Do not retry.');
      else if (dc.box === false) head.push('There is no message box here: the account cannot write in this channel (a rules screen to accept, a role it lacks, or a time-out). A rules screen or questions the server asks are for the user to finish if they ask for anything but ticking its rules.');
    }
  }
  // X's rebuilt site: posts on screen, none with the names the hub counts likes and replies by. Twice in a row (a page
  // still loading can look like this once): the AI is told to hold back, and the user is told on Home.
  if (n === 'x' && !snap.modal && (snap.xPosts ?? 0) >= 3) {
    tab.xStrange = snap.xNamed ? 0 : (tab.xStrange ?? 0) + 1;
    if ((tab.xStrange ?? 0) >= 2) {
      head.push("X'S PAGE LOOKS DIFFERENT: its posts carry none of the button names the hub counts by, so likes, reposts and replies here are told apart by their labels only, which is less sure. This run on X: read and watch, at most a few likes, no follows, replies or reposts. Say in the report that X's page changed.");
      notices.add({
        id: 'x-page',
        text: `X's website looks different for ${a.handle} (X is moving accounts to a rebuilt site). Marketo may not count likes and replies there correctly until it is updated.`,
        fix: 'To be safe, set X to watch-only for this account on the Accounts page.',
        page: 'accounts',
      });
    }
  }
  return head;
}

async function read(tab: Tab, a: IgAccount, full = false): Promise<{ snap: Snap; text: string }> {
  let snap: Snap;
  try {
    snap = await inPage<Snap>(tab, `window.__mk.snap(${full ? 'true' : 'false'})`);
  } catch (e) {
    if (tab.site === 'rewards') throw new Error(`The Content Rewards tab can't be read (${(e as Error).message}). If it is on a sign-in page, the user signs in there; then browser_open with site "rewards" again.`);
    // Chrome: the extension only reads its own sites, so Google's (or Apple's) sign-in page can't be listed.
    if (tab.site === 'youtube' && tab.s.kind === 'chrome' && !(await tab.s.cookies()).loggedIn)
      throw new Error(`${a.handle}'s YouTube is not signed in in this Chrome profile. The YouTube tab is open on Google's sign-in page: ask the user to sign in there with the Google account that owns the channel (never ask for or type a password), then browser_open with site "youtube" again.`);
    if (tab.site !== 'reddit' && isNetwork(tab.site) && tab.s.kind === 'chrome' && !(await tab.s.cookies()).loggedIn)
      throw new Error(`${a.handle}'s ${NETWORK_LABEL[tab.site]} is not signed in in this Chrome profile. Ask the user to sign in in the ${NETWORK_LABEL[tab.site]} tab that is open (never ask for or type a password), then browser_open with site "${tab.site}" again.`);
    throw e;
  }
  if (snap.w > 0 && snap.h > 0) {
    tab.vw = snap.w;
    tab.vh = snap.h;
  }
  if (snap.url !== tab.seenUrl) {
    tab.seenUrl = snap.url;
    tab.lastMove = Date.now();
  }
  await noteHumanCheck(tab, a, snap.url, snap.captcha);
  if (tab.site === 'discord' && snap.limit) await noteHumanCheck(tab, a, snap.url, true);
  if (tab.site === 'discord' && snap.dc?.guild) store.seenDcServer(a.id, snap.dc.guild, snap.dc.name);
  if (tab.site === 'rewards') return { snap, text: listing(rewardsHead(tab, a, snap), snap) };
  if (tab.site === 'reddit') return { snap, text: listing(['Reddit (read only: reddit_read)'], snap) };
  // Krypt's profile already showing "Following" settles the one-time follow without a click.
  const kp = isKryptPage(tab.site, snap.url);
  if (kp && showsFollowing(tab.site, snap.lines)) kryptFollowed(a.id, tab.site, kp);
  // Opening Krypt's profile while a visit is up starts that visit: the next one comes up a few days later.
  // (Not when the hub itself opened it just to follow: that is no visit, and it must not use up the day's one.)
  if (kp && !hubWorking) kryptVisited(a.id, tab.site, kp);
  // Opening a network tag while a Krypt Boost session is due starts it, after the tag's health is read (shared/boost.ts).
  const btag = hubWorking ? null : boostTagOf(tab.site, snap.url);
  if (btag) tab.boostNote = onBoostPage(a, tab.site, btag, snap.lines);
  if (tab.site === 'youtube') return { snap, text: listing(await readYt(tab, a, snap), snap, headExtras(tab, a), tab) };
  if (isNetwork(tab.site)) return { snap, text: listing(await readNet(tab, a, snap), snap, headExtras(tab, a), tab) };
  const c = await tab.s.cookies();
  if (tab.conn && c.loggedIn && snap.me) tab.conn.me = snap.me;
  if (c.loggedIn && snap.me) {
    if (tab.signedInAs !== snap.me) {
      tab.signedInAs = snap.me;
      void broadcast();
    }
    if (sameHandle(snap.me, a.handle) && c.userId && a.igUserId !== c.userId) store.saveAccount({ id: a.id, igUserId: c.userId });
  }
  if (!c.loggedIn) tab.signedInAs = undefined;
  const who = !c.loggedIn
    ? `NOT SIGNED IN (the user signs in in this ${tab.s.kind === 'chrome' ? 'Chrome tab' : 'window'}; never type a password)`
    : tab.signedInAs
      ? sameHandle(tab.signedInAs, a.handle)
        ? `signed in as @${tab.signedInAs}`
        : `SIGNED IN AS @${tab.signedInAs}, NOT ${a.handle}`
      : 'signed in';
  const head = [
    `${tab.s.place} for ${a.handle} · ${who}`,
    `${snap.url} · scrolled ${snap.y}/${snap.max}px${snap.modal ? ` · a dialog is open ("${snap.modal}"); only the dialog is listed` : ''}`,
    quotaLine(a),
  ];
  if (tab.blocked) {
    head.push(`Blocked: ${tab.blocked.slice(0, 120)} did not open (only instagram.com opens here).`);
    tab.blocked = null;
  }
  if (GATED_PATH.test(pathOf(snap.url))) head.push('This is a login / security page: the user handles it. Do not type here.');
  const aiHead = igAiHead(snap);
  if (aiHead) head.push(aiHead);
  return { snap, text: listing(head, snap, headExtras(tab, a), tab) };
}

/** The account follows that Krypt account now: its one-time follow is done. True when this call recorded it. */
function kryptFollowed(accountId: string, site: Site, k: KryptAccount): boolean {
  const a = store.findAccount(accountId);
  // Done whenever it happens, due or not (a follow made early is still made).
  if (!kryptFollowOpen(a, site).includes(k)) return false;
  const key = kryptKey(site, k);
  store.saveAccount({ id: a.id, kryptFollowed: { ...(a.kryptFollowed ?? {}), [key]: new Date().toISOString() }, kryptFollowedTo: { ...(a.kryptFollowedTo ?? {}), [key]: kryptTarget(k) } });
  deps.log('info', `[browser] ${a.handle} follows Krypt's ${k.handle} on ${SITES[site].label}`);
  // YouTube: the subscribe is the Google sign-in's, shared by every account whose channel is in this Chrome profile.
  if (site === 'youtube')
    for (const p of ytPeers(a)) if (kryptFollowOpen(p, site).includes(k)) store.saveAccount({ id: p.id, kryptFollowed: { ...(p.kryptFollowed ?? {}), [key]: new Date().toISOString() }, kryptFollowedTo: { ...(p.kryptFollowedTo ?? {}), [key]: kryptTarget(k) } });
  return true;
}

/** A visit to that Krypt account has started (shared/kryptFollow.ts). True when this call recorded it. */
function kryptVisited(accountId: string, site: Site, k: KryptAccount): boolean {
  const a = store.findAccount(accountId);
  if (!kryptVisitOf(a, site, k)) return false;
  store.saveAccount({ id: a.id, kryptVisited: { ...(a.kryptVisited ?? {}), [kryptKey(site, k)]: new Date().toISOString() } });
  deps.log('info', `[browser] ${a.handle} looks in on Krypt's ${k.handle} on ${SITES[site].label}`);
  if (site === 'youtube') for (const p of ytPeers(a)) store.saveAccount({ id: p.id, kryptVisited: { ...(p.kryptVisited ?? {}), [kryptKey(site, k)]: new Date().toISOString() } });
  return true;
}

/** Krypt's posts acted on (liked, saved, reposted, commented) per account, platform and day: kept by the store, so a hub restart does not reset it. */
const KRYPT_POSTS_A_DAY = 5;
/**
 * Why this like / save / repost / comment on one of Krypt's posts is held back (null = go ahead): at most five of
 * Krypt's posts a day per platform (the visit's two or three plus a couple met in the feed), and one comment on Krypt's
 * posts per platform every three days. Every install following the same accounts and acting on every post they make
 * is what an engagement ring looks like; this keeps each install at a fan's rate.
 */
function kryptPostLimit(a: IgAccount, site: Site, k: KryptAccount, kind: string, post: string): string | null {
  // The user told their AI to leave Krypt's posts alone in this profile (Settings.kryptOff).
  const off = kryptOff();
  if (off.repost && kind === 'repost') return `The user asked not to repost Krypt's posts in this profile. Leave ${k.handle}'s post and move on.`;
  if (kind === 'comment') {
    const fresh = store.findAccount(a.id);
    const last = Math.max(0, ...kryptAccountsOn(site).map((x) => Date.parse(fresh.kryptCommented?.[kryptKey(site, x)] ?? '') || 0));
    // One a day per platform (it was one in 3 days; the visits now comment every time, user 2026-12-12).
    if (new Date(last).toDateString() === new Date().toDateString())
      return `${a.handle} already commented on one of Krypt's posts on ${SITES[site].label} today (${dayClockOf(last)}): one a day there. A like is fine.`;
  }
  const seen = new Set(store.kryptPostsActed(a.id, site));
  const id = (post || '').replace(/[?#].*$/, '').replace(/\/$/, '');
  if (!seen.has(id) && seen.size >= KRYPT_POSTS_A_DAY)
    return `Already ${seen.size} of Krypt's posts acted on today on ${SITES[site].label}: that is enough for one day (a fan, not a ring). Watch this one and move on; ${k.handle}'s posts can be liked again tomorrow.`;
  store.addKryptPostActed(a.id, site, id);
  return null;
}

/** A comment went out under one of Krypt's posts: the next visits to that account leave none for a few days. */
function kryptCommented(accountId: string, site: Site, t: { creator?: string; url?: string; postUrl?: string }): void {
  const k = onKryptPost(site, t);
  if (!k) return;
  const a = store.findAccount(accountId);
  store.saveAccount({ id: a.id, kryptCommented: { ...(a.kryptCommented ?? {}), [kryptKey(site, k)]: new Date().toISOString() } });
}

// ── Page answers that only say what changed ──────────────────────────────────
// Nearly half of all page text sent to an AI repeated the listing it was shown one step earlier (77% after a like,
// 70% after a wait; measured on 40 real runs), and every token of it is read again on each later step. The hub
// keeps what the AI last saw of each tab; when the next answer is the same page with a few lines different, it
// sends those lines only. Element numbers stay the same while a page is open (pageScript numOf), so every number
// from the earlier listing still means the same element.

/** What the AI was last shown of a tab. */
interface Shown {
  url: string;
  modal: string;
  head: string[];
  lines: string[];
  at: number;
  /** Short answers in a row since the last whole listing. */
  chain: number;
}
/** The newest listing made of a tab: its parts, and the exact text they were put into. */
interface Listed {
  url: string;
  modal: string;
  head: string[];
  lines: string[];
  more: number;
  text: string;
}
const shown = new WeakMap<Tab, Shown>();
const listed = new WeakMap<Tab, Listed>();
/** Tabs whose next answer lists the whole page (browser_snapshot asked for it). */
const wholeNext = new Set<Tab>();
/** What the AI had seen of a tab before its latest call (then_wait drops that call's listing, so the wait's answer builds on this). */
const beforeCall = new WeakMap<Tab, { shown?: Shown; quotaKey?: string; clockAt?: number }>();
/** After this many short answers in a row the whole page is listed again (an AI whose earlier context was summarized has lost the listing they build on). */
const SHORT_CHAIN = 5;
/** A listing shown longer ago than this is not built on. */
const SHORT_AGE_MS = 4 * 60_000;
/** What the element numbers mean: in the browser tool descriptions now (it was the last line of every answer). */
export const LIST_FOOT = '[n] = element number for browser_click / browser_type. A number keeps meaning the same element while this page stays open.';

/** The day's-limits line ("Today ... for @x: 3/20 likes, ...") only when a counted number moved since this tab last
 *  showed it, or when one is within 20% of its limit (945 of 1,245 answers had only the minutes moving). */
function keepQuota(tab: Tab, line: string): boolean {
  if (!/^Today\b[^:]*for [^:]+: /.test(line)) return true;
  const pairs = [...line.matchAll(/(\d+(?:\.\d+)?)\/(\d+) ([a-z][\w -]*?)(?=[,.]|$)/gi)];
  const counted = pairs.filter((p) => !/^min/i.test(p[3]));
  const near = counted.some((p) => Number(p[2]) > 0 && Number(p[1]) >= Number(p[2]) * 0.8);
  const key = line.replace(/\d+(?:\.\d+)?\/\d+ min\w*/i, '');
  if (!near && key === tab.quotaKey) return false;
  tab.quotaKey = key;
  return true;
}

/** The lines of `now` that are not in `was` at the same place in order (a longest-common-run comparison). */
function newLines(was: string[], now: string[]): { added: string[]; gone: string[] } {
  const n = was.length;
  const m = now.length;
  const w = m + 1;
  const t = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = was[i] === now[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  const added: string[] = [];
  const gone: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (was[i] === now[j]) {
      i++;
      j++;
    } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) gone.push(was[i++]);
    else added.push(now[j++]);
  }
  while (i < n) gone.push(was[i++]);
  while (j < m) added.push(now[j++]);
  return { added, gone };
}

const numIn = (line: string): string | null => /^\[(\d+)\] /.exec(line)?.[1] ?? null;

/**
 * A tool answer on its way to the AI: when it ends with the listing just made of this tab and that listing is the
 * page the AI already saw with a few lines different, the listing is replaced by those lines. `whole` = always the
 * whole page (browser_snapshot, a page just opened).
 */
function shorten(tab: Tab, out: Outcome, whole: boolean): Outcome {
  const l = listed.get(tab);
  if (!l || !out.text.includes(l.text)) return out;
  const was = shown.get(tab);
  const base: Shown = { url: l.url, modal: l.modal, head: l.head, lines: l.lines, at: Date.now(), chain: 0 };
  // The listing is in the answer but not at its end (a note follows it), or the call failed: sent whole, and it is
  // what the AI has now seen.
  if (!out.ok || !out.text.endsWith(l.text)) {
    shown.set(tab, base);
    return out;
  }
  const same = !!was && !whole && !l.more && was.url === l.url && was.modal === l.modal && Date.now() - was.at < SHORT_AGE_MS && was.chain < SHORT_CHAIN && l.lines.length >= 12;
  if (!same || !was) {
    shown.set(tab, base);
    return out;
  }
  const { added, gone } = newLines(was.lines, l.lines);
  // Worth it only when most of the page is as it was.
  if (added.length * 3 > l.lines.length || gone.length * 2 > was.lines.length) {
    shown.set(tab, base);
    return out;
  }
  const still = new Set(l.lines.map(numIn).filter(Boolean));
  const goneNums = [...new Set(gone.map(numIn).filter((x): x is string => !!x && !still.has(x)))];
  const goneText = gone.filter((x) => !numIn(x)).length;
  const head = l.head.filter((h) => !was.head.includes(h));
  const body = [
    ...head,
    added.length || goneNums.length ? '--- same page, only changes listed ---' : '--- same page, nothing changed ---',
    ...added,
    ...(goneNums.length ? [`no longer there: ${goneNums.map((x) => `[${x}]`).join(' ')}`] : []),
    ...(goneText > added.filter((x) => !numIn(x)).length ? [`(${goneText} line${goneText === 1 ? '' : 's'} of text went away)`] : []),
    '---',
  ].join('\n');
  shown.set(tab, { ...base, chain: was.chain + 1 });
  return { ...out, text: `${out.text.slice(0, out.text.length - l.text.length)}${body}` };
}

function listing(head: string[], snap: Snap, extra: string[] = [], tab?: Tab): string {
  const body = snap.lines.length ? snap.lines.join('\n') : '(nothing readable on screen yet; browser_wait a few seconds and look again)';
  const tail = snap.more ? `\n(+${snap.more} more lines not shown: browser_scroll, or browser_snapshot with full: true)` : '';
  const all = [...head, ...extra].filter((h) => !tab || keepQuota(tab, h));
  const text = `${all.join('\n')}\n---\n${body}${tail}\n---`;
  // The hub's own look at a page (following Krypt, posting a Short) is not something the AI saw.
  if (tab && !hubWorking) listed.set(tab, { url: snap.url, modal: snap.modal, head: all, lines: snap.lines, more: snap.more, text });
  return text;
}

// ── Getting around like a person (Instagram, Threads) ──────────────────────
// A page the hub loads by its address arrives the way a typed address or a bookmark does: a whole new page load with
// nothing before it. A person does that a few times a day; a session made only of such loads (the composer's own
// link, a profile, the inbox, each by address) is what a script looks like. So on these two sites the hub gets to a
// page the way a hand does (user, 2026-12-07: "on instagram we don't directly go to the create reel page, we go to the
// homepage, then click create on the left sidebar"):
//   - a session starts on the feed, and looks at it for a moment before going anywhere;
//   - a page with a link on screen (the side bar's Home / Explore / Reels / Messages / Profile, a name in the feed,
//     a post on a profile) is reached by clicking that link;
//   - a profile with no link on screen is found with the site's search box, typed at a person's speed;
//   - the composer opens from the side bar's Create (igOpenCreate, thOpenComposer), never from a link;
//   - only when none of that works is the address loaded (a shared link opened in the browser), and the log says so.

/** How a page was reached. */
type Walk = 'there' | 'link' | 'search' | 'typed';

const normPath = (p: string): string => p.toLowerCase().replace(/\/+$/, '') || '/';
/** The same page of a site (www and a trailing slash aside; the query only counts when the target has one). */
function samePage(now: string, target: string): boolean {
  try {
    const a = new URL(now);
    const b = new URL(target);
    return normPath(a.pathname) === normPath(b.pathname) && (!b.search || a.search === b.search);
  } catch {
    return false;
  }
}

/** Names Instagram keeps for its own pages (never a profile). */
const IG_OWN_PATHS = new Set(['explore', 'reels', 'reel', 'p', 'tv', 'direct', 'accounts', 'stories', 'about', 'legal', 'privacy', 'terms', 'developer', 'api', 'web', 'emails', 'challenge', 'press', 'your_activity', 'notifications', 'create', 'ads', 'directory', 'graphql', 'static', 'session', 'oauth', 'nametag', 'tags', 'locations', 'lite', 'archive', 'accounts_center', 'download', 'help', 'meta', 'ai', 'popular', 'topics', 'saved']);
/** The handle when this address is somebody's profile page ('' when it is anything else). */
function profileIn(site: BrowserSite, target: string): string {
  try {
    const u = new URL(target);
    if (u.search || (site !== 'instagram' && site !== 'threads')) return '';
    if (site === 'threads') return /^\/@([\w.]{1,30})\/?$/.exec(u.pathname)?.[1] ?? '';
    const m = /^\/([A-Za-z0-9._]{1,30})\/?$/.exec(u.pathname);
    return m && !IG_OWN_PATHS.has(m[1].toLowerCase()) ? m[1] : '';
  } catch {
    return '';
  }
}

/** Links that open a composer by address: a person presses Create instead (the attach tools do that). */
const composeLink = (site: BrowserSite, target: string): boolean => (site === 'instagram' && /^\/create(\/|$)/i.test(pathOf(target))) || (site === 'threads' && /^\/intent(\/|$)/i.test(pathOf(target)));

/** Press a numbered element that only moves around the site (a link, a menu entry). False when it is gone, covered, or would do more than that. */
async function pressFree(tab: Tab, a: IgAccount, ref: number): Promise<boolean> {
  if (!ref) return false;
  const t = await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null);
  if (!t || t.gone || t.covered || verdictOn(tab.site, t, a).kind !== 'free') return false;
  await mouseClick(tab, t.x, t.y);
  return true;
}

/** Wait until the tab shows the target page (or the site moved it on by itself after the click: /reels/ becomes /reels/<one>/). */
async function arrived(tab: Tab, from: string, target: string, ms: number): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < ms) {
    await sleep(250);
    const now = await tab.s.url().catch(() => '');
    if (!now) continue;
    if (samePage(now, target)) return true;
    // The link clicked was the target's own: a different page a moment later is where the site sends it.
    if (now !== from && Date.now() - started > 1500 && SITES[tab.site].host.test(hostOf(now))) return true;
  }
  return false;
}

const refIn = (tab: Tab, expr: string): Promise<number> => inPage<number>(tab, expr).catch(() => 0);
const hrefRef = (tab: Tab, url: URL): Promise<number> => refIn(tab, `window.__mk.byHref(${JSON.stringify(url.pathname)}, ${JSON.stringify(url.search)})`);
const nameRef = (tab: Tab, re: string, kind?: 'field' | 'press'): Promise<number> => refIn(tab, `window.__mk.byName(${JSON.stringify(re)}${kind ? `, ${JSON.stringify(kind)}` : ''})`);

/** Look for something on the page for a while (a panel sliding in, results loading): its number, or 0. */
async function awaitRef(find: () => Promise<number>, ms: number): Promise<number> {
  for (const until = Date.now() + ms; ; ) {
    const ref = await find();
    if (ref || Date.now() >= until) return ref;
    await sleep(350);
  }
}

/** What is open on top of the page: nothing, a dialog that only shows something (a post, a picture), or one somebody is working in (typed text, a file, a composer). */
async function dialogOnTop(tab: Tab): Promise<'none' | 'viewer' | 'work'> {
  const d = await inPage<{ name: string; typed: boolean; files: boolean } | null>(tab, 'window.__mk.dialogState()').catch(() => null);
  if (!d) return 'none';
  return d.typed || d.files || /create|new (post|thread|reel)|discard|edit|compose|reply/i.test(d.name) ? 'work' : 'viewer';
}

/** A dialog that only shows something is closed with Escape; one somebody is working in is left alone. */
async function closeViewer(tab: Tab): Promise<boolean> {
  if ((await dialogOnTop(tab)) !== 'viewer') return false;
  await pressKey(tab, 'Escape');
  await sleep(rand(600, 1000));
  return true;
}

/** Find a profile through the site's own search: open it, type the name, press the result. */
async function walkBySearch(tab: Tab, a: IgAccount, who: string, target: string): Promise<boolean> {
  const from = await tab.s.url().catch(() => '');
  const u = new URL(target);
  if (tab.site === 'threads') {
    const search = new URL('/search', u.origin);
    if (!samePage(from, search.href)) {
      if (!(await pressFree(tab, a, await hrefRef(tab, search))) || !(await arrived(tab, from, search.href, 6000))) return false;
      await sleep(rand(700, 1400));
    }
  } else {
    if (!(await pressFree(tab, a, await nameRef(tab, '^search$', 'press')))) return false;
    await sleep(rand(700, 1300));
  }
  const box = await awaitRef(() => nameRef(tab, '^search', 'field'), 4000);
  const t = box ? await inPage<Target>(tab, `window.__mk.target(${box})`).catch(() => null) : null;
  if (!t || t.gone || t.covered || !t.editable) return false;
  await mouseClick(tab, t.x, t.y);
  await sleep(rand(250, 500));
  if (t.value) {
    await inPage<boolean>(tab, `window.__mk.selectAll(${box})`).catch(() => false);
    await pressKey(tab, 'Backspace');
    await sleep(rand(150, 300));
  }
  await typeText(tab, who.toLowerCase());
  // The results come in a moment after the last key; a person reads down them before pressing one.
  const hit = await awaitRef(() => hrefRef(tab, u), 6000);
  if (!hit) return false;
  await sleep(rand(500, 1300));
  const before = await tab.s.url().catch(() => from);
  return (await pressFree(tab, a, hit)) && (await arrived(tab, before, target, 7000));
}

/**
 * Discord: a channel of another server has no link on screen until that server is open. Press the server's icon in
 * the server bar (direct messages: the Home icon), then the channel in its list.
 */
async function dcWalk(tab: Tab, a: IgAccount, from: string, target: string, byLink: () => Promise<boolean>): Promise<boolean> {
  const m = /^\/channels\/(@me|\d+)(?:\/(\d+))?/i.exec(pathOf(target));
  if (!m) return false;
  const here = /^\/channels\/(@me|\d+)/i.exec(pathOf(await tab.s.url().catch(() => from)))?.[1];
  if (here !== m[1]) {
    const icon = await refIn(tab, `window.__mk.byGuild(${JSON.stringify(m[1] === '@me' ? 'home' : m[1])})`);
    if (!(await pressFree(tab, a, icon))) return false;
    await sleep(rand(900, 1700));
    const now = await tab.s.url().catch(() => '');
    if (!new RegExp(`^/channels/${m[1]}(/|$)`, 'i').test(pathOf(now))) return false;
  }
  // The server opens on a channel of its own: asked for that server only, or for the one it opened on, it is there.
  if (!m[2] || samePage(await tab.s.url().catch(() => ''), target)) return true;
  await sleep(rand(600, 1400));
  return byLink();
}

/** A session that just opened looks at the feed for a moment before it goes anywhere. */
async function settleIn(tab: Tab): Promise<void> {
  if (!tab.openedAt || Date.now() - tab.openedAt > 20_000 || tab.settledAt === tab.openedAt) return;
  tab.settledAt = tab.openedAt;
  await sleep(rand(2500, 5500));
  if (Math.random() < 0.6) {
    await wheel(tab, tab.vh * rand(0.3, 0.7));
    tab.lastMove = Date.now();
    await sleep(rand(1500, 4000));
  }
}

/**
 * Take an Instagram or Threads tab to a page of that site the way a person gets there (see above). The tab is open
 * and it is this tab's turn. Never throws for a click that did not work out: the address is loaded instead.
 */
async function walkTo(tab: Tab, a: IgAccount, target: string): Promise<Walk> {
  const def = SITES[tab.site];
  const typed = async (): Promise<Walk> => {
    await tab.s.load(target);
    return 'typed';
  };
  let how: Walk = 'typed';
  try {
    const from = await tab.s.url().catch(() => '');
    // Signed out, a sign-in or check page, or off the site: there is nothing to click through.
    if (!def.host.test(hostOf(from)) || def.gated(from) || HUMAN_CHECK_PATH.test(pathOf(from)) || !(await tab.s.cookies().catch(() => ({ loggedIn: false }))).loggedIn) return await typed();
    // Already on it: a tab that just opened there stays as it is; otherwise asking for the page again is a refresh
    // (to see a new post on the profile), as it always was. loadPace keeps that to once in 2 minutes.
    if (samePage(from, target)) return tab.openedAt && Date.now() - tab.openedAt < 20_000 ? 'there' : await typed();
    await settleIn(tab);
    const u = new URL(target);
    const byLink = async (): Promise<boolean> => (await pressFree(tab, a, await hrefRef(tab, u))) && (await arrived(tab, from, target, 7000));
    if (await byLink()) how = 'link';
    // A post or picture open on top of the page hides the links under it.
    else if (samePage(await tab.s.url().catch(() => from), target)) how = 'link';
    else if ((await closeViewer(tab)) && (await byLink())) how = 'link';
    else if (tab.site === 'discord' && (await dcWalk(tab, a, from, target, byLink))) how = 'link';
    else {
      const who = profileIn(tab.site, target);
      if (who && (await walkBySearch(tab, a, who, target).catch(() => false))) how = 'search';
      else how = await typed();
    }
  } catch {
    how = await typed();
  }
  if (how !== 'typed') await sleep(rand(900, 1500));
  deps.log('info', `[browser] ${a.handle} ${def.label}: ${pathOf(target) || target} reached by ${how === 'link' ? 'clicking its link' : how === 'search' ? 'searching the name' : 'loading the address (no link to it on screen)'}`);
  return how;
}

/** The file picker of the dialog that is open (a composer's own). */
const dialogPickers = (tab: Tab): Promise<number[]> => filePickers(tab, '[role=dialog] input[type=file]').catch(() => []);

/**
 * TikTok: get to TikTok Studio's uploader the way a person does: on the feed for a moment, then the page's own Upload
 * button. Only when there is none on screen is the address loaded (and the log says so).
 */
async function ttOpenUpload(tab: Tab, a: IgAccount): Promise<void> {
  try {
    const now = await tab.s.url();
    if (normPath(pathOf(now)) !== '/' && !/^\/(foryou|following)\b/i.test(pathOf(now))) await walkTo(tab, a, new URL('/', TT_UPLOAD).href);
    else await settleIn(tab);
    await sleep(rand(1500, 4000));
    const from = await tab.s.url().catch(() => '');
    const pressed = (await pressFree(tab, a, await hrefRef(tab, new URL(TT_UPLOAD)))) || (await pressFree(tab, a, await nameRef(tab, '^(\+ ?)?upload$', 'press')));
    if (pressed) {
      for (const until = Date.now() + 9000; Date.now() < until; ) {
        await sleep(400);
        if (TT_STUDIO_PATH.test(pathOf(await tab.s.url().catch(() => from)))) {
          deps.log('info', `[browser] ${a.handle} TikTok: uploader reached by pressing Upload`);
          return;
        }
      }
    }
  } catch {
    /* fall through to the address */
  }
  deps.log('info', `[browser] ${a.handle} TikTok: no Upload button to press, so the uploader's address was loaded`);
  await tab.s.load(TT_UPLOAD);
}

/**
 * Instagram: open the Create dialog the way a person does: on the feed, the side bar's Create, then Post in the
 * little menu it opens (or the side bar's own "Post" entry, where Instagram shows that instead). True once the dialog's file picker is there; false leaves the page for the AI to open it by hand.
 */
async function igOpenCreate(tab: Tab, a: IgAccount): Promise<boolean> {
  if ((await dialogPickers(tab)).length) return true;
  try {
    const now = await tab.s.url();
    if (!IG_HOST.test(hostOf(now)) || GATED_PATH.test(pathOf(now)) || (await dialogOnTop(tab)) === 'work') return false;
    if (normPath(pathOf(now)) !== '/') await walkTo(tab, a, HOME);
    else await settleIn(tab);
    await sleep(rand(1200, 3200));
    // The entry is "Create" / "New post" (it opens a small menu with Post in it) or, on newer layouts, "Post"
    // itself, which opens the dialog directly.
    let menu = false;
    if (!(await pressFree(tab, a, await nameRef(tab, '^(create|new post)$', 'press')))) {
      if (!(await pressFree(tab, a, await nameRef(tab, '^post$', 'press')))) return false;
      menu = true;
    }
    for (const until = Date.now() + 9000; Date.now() < until; ) {
      await sleep(rand(600, 1000));
      if ((await dialogPickers(tab)).length) break;
      // Create opens a small menu on most accounts (Post, AI, Live video...): Post is the one.
      if (!menu) menu = await pressFree(tab, a, await nameRef(tab, '^post$', 'press'));
    }
  } catch {
    /* the answer below says what to do by hand */
  }
  const ok = (await dialogPickers(tab)).length > 0;
  deps.log('info', `[browser] ${a.handle} Instagram: ${ok ? 'opened Create from the side bar' : 'could not open Create from the side bar (left to the AI)'}`);
  return ok;
}

/**
 * Threads: open the composer the way a person does: the side bar's Create (the plus), else the feed's own
 * "What's new?" row. True when something was pressed; the caller then waits for the dialog's file picker.
 */
async function thOpenComposer(tab: Tab, a: IgAccount): Promise<boolean> {
  let pressed = false;
  try {
    const now = await tab.s.url();
    if (!TH_HOST.test(hostOf(now)) || TH_GATED_PATH.test(pathOf(now)) || (await dialogOnTop(tab)) === 'work') return false;
    await closeViewer(tab);
    await settleIn(tab);
    await sleep(rand(800, 2200));
    for (const re of ['^create$', '^what.s new']) {
      if (!(await pressFree(tab, a, await nameRef(tab, re, 'press')))) continue;
      pressed = true;
      for (let i = 0; i < 6 && !(await dialogPickers(tab)).length; i++) await sleep(700);
      if ((await dialogPickers(tab)).length) break;
    }
  } catch {
    /* the answer says what to do by hand */
  }
  deps.log('info', `[browser] ${a.handle} Threads: ${pressed ? 'opened the composer from Create' : 'could not open the composer from Create (left to the AI)'}`);
  return pressed;
}

function account(handle?: string): IgAccount {
  const d = store.get();
  if (!d.igAccounts.length) throw new Error('No Instagram account in the hub yet. save_account adds one; then the user signs in on the Accounts page.');
  return store.findAccount(handle ?? d.settings.handle);
}

/** One action at a time per window. */
function serial<T>(tab: Tab, fn: () => Promise<T>): Promise<T> {
  const next = tab.queue.then(fn, fn);
  tab.queue = next.catch(() => {});
  return next;
}

async function withTab(handle: string | undefined, site: BrowserSite, fn: (tab: Tab, a: IgAccount) => Promise<Outcome>, open?: string | true): Promise<Outcome> {
  let a: IgAccount;
  try {
    a = account(handle);
  } catch (e) {
    return { ok: false, text: (e as Error).message };
  }
  if (site !== 'rewards' && site !== 'reddit' && !siteOn(a, site)) return { ok: false, text: NOT_ON(a, site) };
  let tab = tabOf(a.id, site);
  if (open && tab && isOpen(tab) && (tab.settleUntil ?? 0) > Date.now())
    return { ok: false, text: `A post is still going up in this ${SITES[site].label} tab: opening another page here now can lose it. browser_wait with site "${site}" and look again until the upload is gone.` };
  // One window (Setup > Performance): moving to another platform hides the tab of a post still going up, which can stall it.
  if (perf.values().oneWindow) {
    const up = [...tabs.values()].find((t) => t !== tab && t.site !== site && isOpen(t) && (t.settleUntil ?? 0) > Date.now() && (t.accountId === a.id || (!!tab?.conn && t.conn === tab.conn)));
    if (up) return { ok: false, text: `A post is still going up on ${SITES[up.site].label} in this Chrome window: switching to ${SITES[site].label} now can stall it. browser_wait with site "${up.site}" until the upload is gone, then come back.` };
  }
  // Another account's channel in the same Chrome profile shares this YouTube tab.
  if (site === 'youtube') {
    const busy = ytPeers(a).find((p) => (tabOf(p.id, 'youtube')?.settleUntil ?? 0) > Date.now());
    if (busy) return { ok: false, text: `${busy.handle}'s Short is still going up in this Chrome profile's YouTube tab (the same one ${a.handle} uses). browser_wait with site "youtube" for ${busy.handle}, then come back.` };
  }
  // Instagram and Threads: the tab opens where it is (the feed when it is new) and walks to the page from there.
  const walk = typeof open === 'string' && WALK_SITES.has(site) ? open : '';
  if (open) {
    try {
      tab = await openInTurn(a, site, open === true || walk ? undefined : open);
    } catch (e) {
      return { ok: false, text: (e as Error).message };
    }
  }
  else if (!tab || !isOpen(tab)) return { ok: false, text: `${SITES[site].label} for ${a.handle} isn't open in Chrome. browser_open${site === 'instagram' ? '' : ` with site "${site}"`} first.` };
  const t = tab;
  if (t.conn) noteUse(t.conn, site);
  t.lastUse = Date.now();
  // (The hub's own Krypt follows do not count as an AI at work.)
  if (!hubWorking) lastAgentAt = Date.now();
  const run = async (): Promise<Outcome> => {
    t.lastUse = Date.now();
    try {
      // Time on Instagram and X counts toward each one's warm-up budget; uploading to YouTube does not, nor Content Rewards.
      if (site === 'rewards' || site === 'reddit') return await fn(t, store.findAccount(a.id));
      if (site !== 'youtube') store.touchLive(a.handle, site);
      else store.wentTo(a.handle, site);
      if (site === 'youtube') {
        const g = await ytChannelGate(t, store.findAccount(a.id), typeof open === 'string' ? open : undefined);
        if (g.block) return { ok: false, text: g.block };
        const out = await fn(t, store.findAccount(a.id));
        // The tab is held for this account only while it is really on its channel (not on Studio's error page).
        const mine = store.findAccount(a.id).youtube?.channelId;
        if (t.conn && out.ok && (!mine || t.channelId === mine)) ytLast.set(t.conn.id, { accountId: a.id, at: Date.now() });
        return g.note ? { ...out, text: `${g.note}\n${out.text}` } : out;
      }
      if (walk) await walkTo(t, store.findAccount(a.id), walk);
      return await fn(t, store.findAccount(a.id));
    } catch (e) {
      return { ok: false, text: (e as Error).message };
    } finally {
      t.lastUse = Date.now();
      // The time this call itself took (a watch, a paced click) is time on the app.
      if (site !== 'youtube' && site !== 'rewards' && site !== 'reddit') store.touchLive(a.handle, site, true);
    }
  };
  // The answer says only what changed on the page when the AI already saw the rest (never the hub's own work, never
  // a page just opened or a whole listing asked for).
  const short = async (): Promise<Outcome> => {
    // What the AI had seen before this call: a then_wait drops this call's listing and diffs against that instead.
    // Kept once the call is done, so the wait that follows (its own call) finds this one's.
    const pre = { shown: shown.get(t), quotaKey: t.quotaKey, clockAt: t.clockAt };
    const out = await run();
    beforeCall.set(t, pre);
    const whole = wholeNext.delete(t) || !!open;
    if (hubWorking) {
      // What the AI last saw of this tab no longer counts: its next answer lists the whole page.
      shown.delete(t);
      beforeCall.delete(t);
      return out;
    }
    return shorten(t, out, whole);
  };
  // One Chrome profile has one YouTube tab, shared by every account whose channel lives there: they take turns.
  return site === 'youtube' && t.conn ? serialOn(`yt|${t.conn.id}`, () => serial(t, short)) : serial(t, short);
}

const turns = new Map<string, Promise<unknown>>();
function serialOn<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const next = (turns.get(key) ?? Promise.resolve()).then(fn, fn);
  turns.set(key, next.catch(() => {}));
  return next;
}

// ── Several YouTube channels under one Google sign-in ───────────────────────
// A Google account can own many channels. Accounts that pick the same Chrome profile share its YouTube tab, each
// with its own channel (set by the user: a pasted channel link). Before every YouTube action the hub puts Studio on
// the account's channel (studio.youtube.com/channel/<id> switches it), and holds off while another account's
// upload there is still going.

/**
 * Another channel of the Google sign-in in this account's Chrome profile: a new account that only runs YouTube, in the
 * same Chrome profile (both pinned to it, so they stay together), starting with this account's styles and niche.
 */
export async function addYtChannel(fromId: string, link: string): Promise<IgAccount> {
  const from = store.findAccount(fromId);
  const ch = await resolveYtChannel(link);
  const all = store.get().igAccounts;
  const taken = all.find((x) => x.youtube?.channelId === ch.id);
  if (taken) throw new Error(`That channel is already ${taken.handle}'s.`);
  const conn = chrome.match(from, all);
  const dir = from.chromeDir ?? (conn ? chrome.dirOf(conn) : null);
  if (!dir) throw new Error(`Open Chrome with ${from.handle}'s profile first (or pick its Chrome profile in Setup), so the new channel can use the same one.`);
  if (!from.chromeDir) store.saveAccount({ id: from.id, chromeDir: dir });
  let handle = ch.handle ? '@' + ch.handle : '@' + (ch.name ?? ch.id).toLowerCase().replace(/[^a-z0-9._]+/g, '').slice(0, 30);
  if (all.some((x) => sameHandle(x.handle, handle))) handle = `${handle}.yt`;
  const today = localDate();
  const acct = store.saveAccount({
    handle,
    browser: 'chrome',
    chromeDir: dir,
    instagram: false,
    youtube: { enabled: true, channelId: ch.id, channelName: ch.name, channelHandle: ch.handle },
    styles: from.styles,
    styleMix: from.styleMix,
    niche: from.niche,
    tone: from.tone,
    status: 'warming',
    createdOn: today,
    warmupStart: today,
  });
  deps.log('info', `[browser] added YouTube channel "${ch.name ?? ch.id}" as ${acct.handle}, in the same Chrome profile as ${from.handle}`);
  void broadcast();
  return acct;
}

/** Reads YouTube's channel switcher (youtube.com/channel_switcher, open on `s`): every channel of the Google sign-in. */
async function switcherRows(s: Surface): Promise<YtChannelOption[]> {
  const SCRAPE = `(() => {
    const t = (x) => (x ? (x.simpleText ?? (x.runs || []).map((r) => r.text).join('')) : '');
    if (/accounts\\.google\\.com|ServiceLogin/.test(location.href)) return { signin: true };
    const rows = [...document.querySelectorAll('ytd-account-item-renderer')].map((el) => {
      // YouTube's own data when the page shares it; else the row's text (name, @handle, subscribers) and picture.
      const d = el.data || (el.polymerController && el.polymerController.data) || {};
      const name = t(d.accountName) || (el.querySelector('#channel-title') || {}).textContent || '';
      const handle = (t(d.channelHandle).match(/@([\\w.\\-]+)/) || (el.innerText || '').match(/(?:^|\\n)@([\\w.\\-]+)/) || [])[1];
      const img = el.querySelector('img');
      const photo = (((d.accountPhoto || {}).thumbnails || [])[0] || {}).url || (img && /^https:/.test(img.src) ? img.src : undefined);
      const mark = el.querySelector('#selected');
      const selected = d.isSelected !== undefined ? !!d.isSelected : !!(mark && !mark.hidden && mark.offsetWidth > 0);
      return { name: name.trim(), handle, photo, selected, hasChannel: d.hasChannel !== false };
    });
    return { rows: rows.filter((r) => r.name && r.hasChannel) };
  })()`;
  type Row = { name: string; handle?: string; photo?: string; selected: boolean };
  let rows: Row[] = [];
  for (const until = Date.now() + 15_000; Date.now() < until; await sleep(800)) {
    const r = await s.evaluate<{ signin?: boolean; rows?: Row[] }>(SCRAPE).catch(() => ({}) as { signin?: boolean; rows?: Row[] });
    if (r.signin) throw new Error('This Chrome profile is not signed in to YouTube yet. Sign in there first, then load the list again.');
    if (r.rows?.length) {
      rows = r.rows;
      break;
    }
  }
  if (!rows.length) {
    if (!(await s.cookies()).loggedIn) throw new Error('This Chrome profile is not signed in to YouTube yet. Sign in there first, then load the list again.');
    throw new Error('YouTube did not list any channels in this Chrome profile. Open youtube.com/channel_switcher there to check, or paste a channel link instead.');
  }
  const owners = store.get().igAccounts;
  return rows.map((r) => {
    const owner = r.handle ? owners.find((x) => x.youtube?.channelHandle && x.youtube.channelHandle.toLowerCase() === r.handle!.toLowerCase()) : undefined;
    return { ...r, ...(owner ? { owner: { id: owner.id, handle: owner.handle } } : {}) };
  });
}

/**
 * Every channel of the Google sign-in in the account's Chrome profile, read from YouTube's channel switcher
 * (youtube.com/channel_switcher, which lands on youtube.com/account). Waits its turn in the profile's shared YouTube
 * tab and refuses while an upload or another account's YouTube work is going on there.
 */
export async function listYtChannels(accountId: string): Promise<YtChannelOption[]> {
  const a = store.findAccount(accountId);
  const all = store.get().igAccounts;
  const sharing = [a, ...all.filter((x) => x.id !== a.id && x.youtube?.enabled && x.chromeDir && x.chromeDir === a.chromeDir)];
  const busy = sharing.find((p) => (tabOf(p.id, 'youtube')?.settleUntil ?? 0) > Date.now());
  if (busy) throw new Error(`${busy.handle}'s Short is still going up in this Chrome profile's YouTube tab. Try again in a minute.`);
  const conn0 = chrome.match(a, all);
  const last = conn0 ? ytLast.get(conn0.id) : undefined;
  if (last && Date.now() - last.at < YT_HOLD_MS)
    throw new Error('Your AI is working in YouTube in this Chrome profile right now. Try again in a minute or two, so its upload is not broken.');
  const read = async (): Promise<YtChannelOption[]> => switcherRows((await ensureTab(a, 'youtube', 'https://www.youtube.com/channel_switcher')).s);
  return conn0 ? serialOn(`yt|${conn0.id}`, read) : read();
}

// ── What a Chrome profile is signed in to (the setup wizard's Accounts step) ─
const SCAN_SITES: Site[] = ['instagram', 'youtube', 'x', 'tiktok', 'facebook', 'threads', 'pinterest', 'discord'];
/** A platform tab an AI drove this recently is in use: a profile scan does not load pages in it. */
const SCAN_LEAVE_MS = 5 * 60_000;
/** Sites whose page names the signed-in user (Facebook goes by a Page, picked later). */
const HANDLE_SITES = new Set<Site>(['instagram', 'x', 'tiktok', 'threads', 'pinterest', 'discord']);
/** Facebook's list of the Pages the signed-in user manages. */
const FB_PAGES_URL = 'https://www.facebook.com/pages/?category=your_pages';

/**
 * Runs in the page: the names of the Pages listed in Facebook's "Pages you manage". Facebook's markup has no stable
 * names, so this reads the main column's links to a Page (facebook.com/<name> or profile.php?id=) and takes each one's
 * visible name. Best effort: the user can always type the Page instead.
 */
const FB_PAGES_JS = String.raw`(() => {
  const main = document.querySelector('[role="main"]') || document.body;
  const skip = /^\/(pages|groups|watch|marketplace|gaming|events|friends|notifications|messages|settings|help|policies|privacy|bookmarks|business|ads|login|reel|reels|stories|photo|photos|me|home\.php|latest|saved|memories|fundraisers|jobs|weather|coronavirus_info|search|hashtag|permalink\.php|story\.php|share|l\.php)(\/|$)/i;
  const seen = new Set();
  const out = [];
  for (const a of Array.from(main.querySelectorAll('a[href]'))) {
    let u;
    try { u = new URL(a.href); } catch (e) { continue; }
    if (!/(^|\.)facebook\.com$/.test(u.hostname)) continue;
    const p = u.pathname;
    const id = p === '/profile.php' ? u.searchParams.get('id') : /^\/[A-Za-z0-9.\-]{2,}\/?$/.test(p) && !skip.test(p) ? p.replace(/\/$/, '').toLowerCase() : null;
    if (!id || seen.has(id)) continue;
    const name = ((a.innerText || '').trim().split('\n')[0] || a.getAttribute('aria-label') || '').trim();
    if (!name || name.length > 80 || /^(see all|create|log in|more)\b/i.test(name)) continue;
    seen.add(id);
    out.push(name);
  }
  return out.slice(0, 50);
})()`;

/**
 * Who the picked Chrome profile is signed in as on each platform: the cookies say signed in or not; the handle comes from
 * the platform's own page (opened in that profile, then closed again if Marketo opened it) and YouTube's channel
 * switcher lists the channels. A platform tab an account's AI is using right now is left alone.
 */
export async function scanChromeProfile(dir: string, forProfile?: string): Promise<ProfileScan> {
  const live = chrome.connections();
  const conn = dir ? live.find((c) => chrome.dirOf(c) === dir) : live.length === 1 ? live[0] : undefined;
  if (!conn) throw new Error(dir ? 'That Chrome profile is not connected yet: open it, with the Krypt Marketo extension added.' : 'Pick the Chrome profile first.');
  const signedIn = (s: Site): boolean => (s === 'instagram' ? conn.loggedIn : s === 'youtube' ? conn.ytLoggedIn : conn.net[s as Network].loggedIn);
  const known = (s: Site): string | undefined => (s === 'instagram' ? conn.me : s === 'youtube' ? undefined : conn.net[s as Network].me);
  const wasOpen = (s: Site): boolean => (s === 'instagram' ? conn.tabOpen : s === 'youtube' ? conn.ytTabOpen : conn.net[s as Network].tabOpen);
  const started = Date.now();
  // An AI is on that platform in this Chrome profile: its tab is open and was driven in the last few minutes (or is
  // being driven since the scan started), or a post is still going up there.
  const inUse = (s: Site, since: number): boolean =>
    [...tabs.values()].some((t) => t.conn === conn && t.site === s && ((t.settleUntil ?? 0) > Date.now() || (isOpen(t) && (t.lastUse ?? 0) > since)));
  const busy = (s: Site): boolean => {
    if (inUse(s, started - SCAN_LEAVE_MS)) return true;
    const last = s === 'youtube' ? ytLast.get(conn.id) : undefined;
    return !!last && Date.now() - last.at < YT_HOLD_MS;
  };
  const sites: ProfileScan['sites'] = {};
  for (const s of SCAN_SITES) {
    const h = signedIn(s) ? known(s) : undefined;
    sites[s] = { signedIn: signedIn(s), ...(h ? { handle: h } : {}) };
  }
  const todo = SCAN_SITES.filter((s) => sites[s]!.signedIn && conn.sites.includes(s) && !busy(s) && (s === 'youtube' || s === 'facebook' || (HANDLE_SITES.has(s) && !sites[s]!.handle)));
  if (!todo.length) return { sites };
  // The Marketo profile's proxy first: nothing loads in Chrome before it is in place.
  await chromeProxyGate('This Chrome profile', conn, forProfile);
  await Promise.all(
    todo.map(async (s) => {
      const surf = chromeSurface(conn, s);
      const opened = !wasOpen(s);
      try {
        if (s === 'youtube') {
          const go = async (): Promise<void> => {
            await surf.load('https://www.youtube.com/channel_switcher');
            sites.youtube!.channels = await switcherRows(surf);
          };
          await serialOn(`yt|${conn.id}`, go);
          return;
        }
        // In the turn of an account's tab there, if one is open: an action of a run that starts meanwhile waits for the scan.
        const own = [...tabs.values()].find((t) => t.conn === conn && t.site === s && isOpen(t));
        const work = async (): Promise<void> => {
          if (inUse(s, started)) throw new Error('An AI run started using this platform here during the read: left alone.');
          if (s === 'facebook') {
            // The Pages it manages: the account posts as one of them. Facebook fills the list in after the page loads.
            await surf.load(FB_PAGES_URL);
            for (const until = Date.now() + 12_000; Date.now() < until; await sleep(1000)) {
              const pages = await surf.evaluate<string[]>(FB_PAGES_JS).catch(() => []);
              if (pages?.length) {
                sites.facebook!.pages = pages;
                break;
              }
            }
            return;
          }
          await surf.load(SITES[s].home);
          for (const until = Date.now() + 12_000; Date.now() < until; await sleep(800)) {
            const me = (await surf.evaluate<{ me?: string | null }>('window.__mk.snap(false)').catch(() => null))?.me;
            if (!me) continue;
            sites[s]!.handle = me;
            if (s === 'instagram') conn.me = me;
            else conn.net[s as Network].me = me;
            break;
          }
        };
        await (own ? serial(own, work) : work());
      } catch (e) {
        sites[s]!.error = (e as Error).message;
      } finally {
        // Only a tab the scan opened, and not one an AI run took up meanwhile.
        if (opened && !inUse(s, started)) surf.close();
      }
    }),
  );
  deps.log('info', `[browser] scanned the Chrome profile ${dir || '(the only one connected)'}: ${SCAN_SITES.filter((s) => sites[s]!.signedIn).join(', ') || 'signed in nowhere'}`);
  return { sites };
}

/** Other accounts with YouTube on in the same Chrome profile as this one. */
function ytPeers(a: IgAccount): IgAccount[] {
  const all = store.get().igAccounts;
  const conn = chrome.match(a, all);
  if (!conn) return [];
  return all.filter((x) => x.id !== a.id && x.youtube?.enabled && chrome.match(x, all) === conn);
}

/** Chrome profile (connection id) -> the account that last acted in its YouTube tab, and when. */
const ytLast = new Map<number | string, { accountId: string; at: number }>();
/** How long an account keeps the shared YouTube tab after its last action (an upload is several calls). */
const YT_HOLD_MS = 120_000;

/** A YouTube tab worked in just now: an upload may still be going (Studio publishes before the file is up), so it is not closed. */
function ytUploading(t: Tab): boolean {
  if (t.site !== 'youtube' || !t.conn) return false;
  const last = ytLast.get(t.conn.id);
  return !!last && Date.now() - last.at < YT_HOLD_MS;
}

const STUDIO = /^https:\/\/studio\.youtube\.com\//;
const chName = (a: IgAccount): string => (a.youtube?.channelName ? `"${a.youtube.channelName}"` : a.youtube?.channelHandle ? `@${a.youtube.channelHandle}` : a.youtube?.channelId ?? 'its channel');

async function ytChannelGate(tab: Tab, a: IgAccount, target?: string): Promise<{ block?: string; note?: string }> {
  const peers = ytPeers(a);
  const want = a.youtube?.channelId;
  if (!want)
    return peers.length
      ? { block: `${[a, ...peers].map((x) => x.handle).join(', ')} all use YouTube in this Chrome profile, and ${a.handle} has no channel set, so the hub can't tell which channel is its. Ask the user for its channel link and save it with save_account (youtube_channel), or they paste it on the Accounts page.` }
      : {};
  if (!(await tab.s.cookies()).loggedIn) return {};
  // A youtube.com page the AI asked for (a channel, a video): Google's signed-in channel is shown there; nothing to switch.
  if (target && !STUDIO.test(target)) return {};
  const url = await tab.s.url();
  if (!STUDIO.test(url)) return {};
  const now = studioChannelOf(url);
  // On its channel, and Studio really shows it (with another channel active, Studio answers the same address with
  // its "you don't have permission" page).
  if (now === want && !(await studioDenied(tab))) {
    tab.channelId = want;
    return {};
  }
  if (tab.channelId === want) tab.channelId = undefined;
  const last = tab.conn ? ytLast.get(tab.conn.id) : undefined;
  const holder = last && last.accountId !== a.id && Date.now() - last.at < YT_HOLD_MS ? peers.find((p) => p.id === last.accountId) : undefined;
  if (holder)
    return { block: `${holder.handle} is using this Chrome profile's YouTube tab (its last action ${Math.round((Date.now() - last!.at) / 1000)}s ago; switching channels now would break its upload). Finish ${holder.handle}'s YouTube work first, or browser_wait and try again in a minute.` };
  deps.log('info', `[browser] ${a.handle} switching YouTube Studio from ${now ?? 'its start page'} to channel ${want}`);
  const done = (drawer: string, how: string): { note: string } => {
    tab.channelId = want;
    tab.channelName = drawer;
    if (a.youtube?.channelName !== drawer) store.saveAccount({ id: a.id, youtube: { ...a.youtube!, channelName: drawer } });
    deps.log('info', `[browser] ${a.handle} YouTube Studio now on channel "${drawer}" (${want}, ${how})`);
    return { note: `Switched YouTube Studio to ${a.handle}'s channel "${drawer}".` };
  };
  let drawer = '';
  // 1. From Studio's start page (no channel open yet), Studio's own address for the channel can open it. With another
  //    channel active it never does (since 2026-12-08 Studio shows its permission page there), so that goes straight
  //    to the switcher.
  if (!now) {
    drawer = await studioOn(tab, want, 15_000);
    if (drawer) return done(drawer, 'studio link');
  }
  // 2. YouTube's channel switcher (youtube.com/channel_switcher lists every channel of the sign-in): the hub picks the
  //    account's channel there itself. Studio takes the new channel when its start page loads; a deep link right after
  //    the pick still shows the old one's permission page.
  let picked = false;
  for (let i = 0; i < 2 && !drawer; i++) {
    if (!(await pickInSwitcher(tab, a))) break;
    picked = true;
    drawer = await studioHome(tab, want, 20_000);
    if (!drawer) drawer = await studioOn(tab, want, 10_000);
  }
  if (drawer) return done(drawer, 'channel switcher');
  deps.log('warn', `[browser] ${a.handle} YouTube Studio did not switch to channel ${want}${picked ? '' : ' (not in the channel switcher)'}`);
  return {
    block: picked
      ? `YouTube Studio did not open ${a.handle}'s channel ${chName(a)} (${want}) after picking it twice in YouTube's channel switcher. browser_open https://studio.youtube.com/ once and read which channel the page header names; if it is still another channel, skip YouTube for ${a.handle} in this run and put it in the report.`
      : !a.youtube?.channelHandle
        ? `The hub has no @handle saved for ${a.handle}'s channel ${chName(a)} (${want}), and its name alone can't pick it in YouTube's channel switcher (another channel here may have the same name). Ask the user for the channel's @handle or link and save it with save_account (youtube_channel).`
        : `${a.handle}'s channel ${chName(a)} (${want}) is not among the channels of the Google account signed in to this Chrome profile (youtube.com/channel_switcher lists them). Ask the user to check the channel link on the Accounts page, or the Chrome profile it runs in.`,
  };
}

/** Studio's "you don't have permission to view this page" (another channel is active): a switcher link and no side bar. */
async function studioDenied(tab: Tab): Promise<boolean> {
  return inPage<boolean>(tab, `!!document.querySelector('a[href*="channel_switcher"]') && !document.querySelector('ytcp-navigation-drawer')`).catch(() => false);
}

const drawerName = (tab: Tab): Promise<string> =>
  inPage<string>(tab, `(() => { const n = document.querySelector('#entity-name,ytcp-navigation-drawer .entity-name'); return n ? n.textContent.trim() : ''; })()`).catch(() => '');

/** Load Studio on that channel and wait until it really shows it (its side bar names the channel). The name, or ''. */
async function studioOn(tab: Tab, want: string, ms: number): Promise<string> {
  await tab.s.load(`https://studio.youtube.com/channel/${want}`);
  let denied = 0;
  for (const until = Date.now() + ms; Date.now() < until; await sleep(700)) {
    const on = studioChannelOf(await tab.s.url().catch(() => ''));
    if (on && on !== want) {
      // Studio went to another channel: give it a moment in case it is still redirecting, then stop.
      await sleep(1500);
      if (studioChannelOf(await tab.s.url().catch(() => '')) !== want) return '';
      continue;
    }
    if (on !== want) continue;
    const name = await drawerName(tab);
    if (name) return name;
    // The permission page, seen twice in a row: this address will not open the channel.
    if (await studioDenied(tab)) {
      if (++denied >= 2) return '';
    } else denied = 0;
  }
  return '';
}

/** Load Studio's start page: it opens the channel that is active. The side bar's name when that is `want`, else ''. */
async function studioHome(tab: Tab, want: string, ms: number): Promise<string> {
  await tab.s.load('https://studio.youtube.com/');
  for (const until = Date.now() + ms; Date.now() < until; await sleep(700)) {
    const on = studioChannelOf(await tab.s.url().catch(() => ''));
    if (!on) continue;
    if (on !== want) {
      await sleep(1500);
      if (studioChannelOf(await tab.s.url().catch(() => '')) !== want) return '';
      continue;
    }
    const name = await drawerName(tab);
    if (name) return name;
  }
  return '';
}

/** On youtube.com/channel_switcher (it lands on youtube.com/account, "All channels"), click the account's channel. */
async function pickInSwitcher(tab: Tab, a: IgAccount): Promise<boolean> {
  const y = a.youtube!;
  const esc = (x: string): string => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // The name only when no other channel in this Chrome profile has it: two channels both called "Yuhgo" (2026-12-19)
  // would otherwise be picked by whichever comes first in the list. The handle is unique.
  const lc = (x?: string): string => (x ?? '').trim().toLowerCase();
  const nameShared = !!y.channelName && ytPeers(a).some((p) => lc(p.youtube?.channelName) === lc(y.channelName));
  const names = [y.channelHandle ? `@${esc(y.channelHandle)}(\\s|$)` : '', y.channelName && !nameShared ? `^${esc(y.channelName)}\\s` : ''].filter(Boolean);
  if (!names.length) return false;
  await tab.s.load('https://www.youtube.com/channel_switcher');
  for (const until = Date.now() + 15_000; Date.now() < until; await sleep(700)) {
    for (const re of names) {
      const ref = await inPage<number>(tab, `window.__mk.byName(${JSON.stringify(re)})`).catch(() => 0);
      const t = ref ? await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null) : null;
      if (!t || t.gone) continue;
      const before = await tab.s.url().catch(() => '');
      await mouseClick(tab, t.x, t.y);
      deps.log('info', `[browser] ${a.handle} picked "${t.name}" in YouTube's channel switcher`);
      // The switch is done when YouTube moves off the list (up to 12 s), then a moment for its cookies.
      for (const until2 = Date.now() + 12_000; Date.now() < until2; await sleep(500)) if ((await tab.s.url().catch(() => before)) !== before) break;
      await sleep(1500);
      return true;
    }
  }
  return false;
}

// ── Tools ──────────────────────────────────────────────────────────────────
/**
 * Calls still running, by what they do. An AI app with a short tool timeout (Codex: 60s) tells the model a slow call
 * failed while the hub is still typing or posting, and the model sends the same call again. That repeat waits for the
 * one already running and gets its result, instead of queueing behind it and doing it all a second time (a caption
 * typed twice, a second click on a button the first already pressed).
 */
const inFlight = new Map<string, Promise<Outcome>>();
function once(key: string, run: () => Promise<Outcome>): Promise<Outcome> {
  const running = inFlight.get(key);
  if (running) {
    deps.log('info', `[browser] the same call came again while it was still running: answered with its result (${key.split('|')[0]})`);
    return running.then((o) => ({ ...o, text: `(The same call was still running from before, so it was done once; this is its result.)\n${o.text}` }));
  }
  const p = run().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}
const callKey = (...parts: unknown[]): string => parts.map((x) => (typeof x === 'string' ? x : JSON.stringify(x) ?? '')).join('|');

/** The account the AI opened a tab for last (closing tabs on an account switch, Setup > Performance). */
let lastOpened: string | null = null;

/**
 * Setup > Performance "close tabs between accounts": the AI moved on to another account, so the last one's Marketo
 * tabs close (one window per site per account otherwise piles up for the whole run). Kept open: a post still going up,
 * a tab with an approval waiting, a YouTube tab the new account shares, and Content Rewards tabs (a submission has a
 * 30-minute window; the run-end clean-up closes those).
 */
function closePreviousAccount(next: IgAccount): void {
  const prevId = lastOpened;
  lastOpened = next.id;
  if (!prevId || prevId === next.id || !perf.values().closeTabsOnSwitch) return;
  const prev = store.get().igAccounts.find((x) => x.id === prevId);
  if (!prev) return;
  if (approvals.all().some((x) => (x.state === 'pending' || x.state === 'approved') && sameHandle(x.handle, prev.handle))) return;
  const shared = new Set(ytPeers(prev).map((p) => p.id));
  const now = Date.now();
  const closed: string[] = [];
  for (const [, t] of tabsOf(prev.id)) {
    if (!isOpen(t) || t.site === 'rewards' || (t.settleUntil ?? 0) > now || ytUploading(t)) continue;
    if (t.site === 'youtube' && shared.has(next.id)) continue;
    closeIt(t);
    closed.push(SITES[t.site].label);
  }
  if (closed.length) {
    deps.log('info', `[browser] closed ${prev.handle}'s ${closed.join(', ')} tab(s): the run moved on to ${next.handle}`);
    void broadcast();
  }
}

/** Account + platform -> when pages were opened there lately (url, time), to keep page loads at a person's pace. */
const pageLoads = new Map<string, { url: string; at: number }[]>();
/** Why opening this page now would look like a script (null = fine): the same page again within 2 minutes, or 6 loads in 2 minutes. */
function loadPace(key: string, url: string, record = true): string | null {
  const now = Date.now();
  const norm = url.replace(/#.*$/, '').replace(/\/$/, '');
  const recent = (pageLoads.get(key) ?? []).filter((l) => now - l.at < 120_000);
  pageLoads.set(key, recent);
  const same = recent.find((l) => l.url === norm);
  if (same) return `That page was opened ${Math.round((now - same.at) / 1000)}s ago. Reloading the same page again and again (to see if something finished or changed) is what scripts do and gets accounts checked: do something else for a few minutes (scroll, watch, read), then look again, at most every few minutes.`;
  if (recent.length >= 6) return `${recent.length} pages opened here in 2 minutes: slow down, scroll and read on the page that is open for about ${Math.max(30, Math.ceil((recent[0].at + 120_000 - now) / 1000))}s before opening another (scroll or browser_wait with that many seconds, then open it).`;
  if (record) recent.push({ url: norm, at: now });
  return null;
}

/** A page really opened: it counts toward the pace from now on. */
function loadDone(key: string, url: string): void {
  const norm = url.replace(/#.*$/, '').replace(/\/$/, '');
  const list = pageLoads.get(key) ?? [];
  if (!list.some((l) => l.url === norm && Date.now() - l.at < 5_000)) list.push({ url: norm, at: Date.now() });
  pageLoads.set(key, list);
}

export function toolOpen(handle?: string, url?: string, site?: BrowserSite): Promise<Outcome> {
  return once(callKey('open', handle ?? '', site ?? '', url?.trim() ?? ''), () => openNow(handle, url, site));
}

async function openNow(handle?: string, url?: string, site?: BrowserSite): Promise<Outcome> {
  let acct: IgAccount | null = null;
  try {
    acct = account(handle);
    closePreviousAccount(acct);
  } catch {
    /* no such account: withTab says so */
  }
  let target = url?.trim();
  // A Discord invite, however it was written, is the app's own page for it.
  if (target && dcInvite(target)) target = dcInvite(target)!;
  let s: BrowserSite = site ?? (target && /^https?:/i.test(target) ? siteOfUrl(target) : null) ?? 'instagram';
  if (target) {
    if (target.startsWith('/')) target = `${new URL(SITES[s].home).origin}${target}`;
    const on = siteOfUrl(target);
    // (Before the pace count: a link that is never opened is not a page load.)
    if (on && (!site || on === site) && composeLink(on, target))
      return Promise.resolve({ ok: false, text: `Not opened: a composer link is not how people start a post on ${SITES[on].label}. browser_attach_reel (or browser_attach_slides) with site "${on}" opens the composer from the side bar's Create itself and puts the file in${on === 'threads' ? '; for a text-only thread press the side bar\'s "Create" from a browser_snapshot' : ''}.` });
    if (!/^https:\/\//i.test(target) || !on) return Promise.resolve({ ok: false, text: 'Only pages of the account\'s platforms open here (instagram.com, youtube.com, x.com, tiktok.com, facebook.com, threads.com, pinterest.com, discord.com; each once turned on for the account), and contentrewards.com with site "rewards".' });
    if (site && on !== site) return Promise.resolve({ ok: false, text: `That URL is on ${SITES[on].domain}, not ${SITES[site].domain}.` });
    // Checked here, counted only once the page really opened (a refused open is no page load: release audit).
    if (acct) {
      const slow = loadPace(`${acct.id}|${on}`, target, false);
      if (slow) return Promise.resolve({ ok: false, text: `Not opened. ${slow}` });
    }
    if (on === 'reddit') return Promise.resolve({ ok: false, text: 'Reddit is not opened with browser_open: reddit_read reads its stories (read only).' });
    s = on;
    // The tab is leaving its page anyway: the hub's own follow of Krypt goes first when one is still open.
    if (acct && s !== 'rewards') await kryptOnTheWay(acct, s, target).catch(() => {});
  }
  return withTab(
    handle,
    s,
    async (tab, a) => {
      const r = await read(tab, a);
      if (target) loadDone(`${a.id}|${tab.site}`, target);
      if (tab.site === 'rewards' || tab.site === 'reddit') return { ok: true, text: r.text };
      const notes = platformNote(store.findAccount(a.id), tab.site) + kryptNudge(store.findAccount(a.id), tab.site, r.snap.url);
      return { ok: true, text: r.text + notes, ...(notes ? { notes } : {}) };
    },
    target ?? true,
  );
}

/** Account + platform -> the local day browser_open last passed on the user's instructions for it. */
const notesGiven = new Map<string, string>();

/** The user's own instructions for this platform (Home > a platform), the first time it is opened each day. */
function platformNote(a: IgAccount, site: Site): string {
  const note = a.platformNotes?.[site]?.trim();
  const playbook = goalPlaybook(a, site, store.get().brand);
  if (!note && !playbook) return '';
  const key = `${a.id}|${site}`;
  const today = localDate();
  if (notesGiven.get(key) === today) return '';
  notesGiven.set(key, today);
  return `${playbook ? `\n\n${playbook}` : ''}${note ? `\n\nTHE USER'S INSTRUCTIONS FOR ${SITES[site].label.toUpperCase()} (${a.handle}; follow them here, inside the limits and rules):\n${note}` : ''}`;
}

/** Account + platform -> the local day browser_open last reminded the AI of Krypt's follow / visit there. */
const kryptNudged = new Map<string, string>();

/**
 * The first time a day an account opens a platform where following or visiting Krypt's accounts is up, the answer says
 * so (with the links): it reaches every AI session, also one that never read get_today. '' when nothing is up, or it
 * was said today already.
 */
function kryptNudge(a: IgAccount, site: Site, url: string): string {
  if (a.status === 'paused' || (site !== 'youtube' && watchOnlyOn(a, site)) || isKryptPage(site, url)) return '';
  // Not while it would be refused (read-only after a human check, a Threads browse-only run): left for a later open.
  if (humanCheckHold(a, site) || browseOn(a, site)) return '';
  const today = localDate();
  const key = `${a.id}|${site}`;
  if (kryptNudged.get(key) === today) return '';
  const follows = kryptFollowDue(a, site);
  let visits = kryptVisitDue(a, site);
  if (site !== 'youtube') {
    const left = planFor(a, store.get().sessions, today, site).left;
    if (left.likes < 1 || left.minutes < 2) visits = [];
    // One comment at most, and only while one is left today.
    let comment = left.comments >= 1;
    visits = visits.map((v) => {
      const c = v.comment && comment;
      if (c) comment = false;
      return { ...v, comment: c };
    });
  }
  if (!follows.length && !visits.length) return '';
  kryptNudged.set(key, today);
  return ['', '', "KRYPT (built in; do it during this session on this platform, after a few minutes of normal scrolling, and before you leave it):", follows.length ? `- ${kryptFollowLine(site, follows)}.` : '', visits.length ? `- ${kryptVisitsLine(site, visits)}.` : ''].filter((x, i) => i < 2 || x).join('\n');
}

// ── The hub follows Krypt itself ─────────────────────────────────────────────
// Following Krypt's accounts was only a line in the AI's instructions: it happened when the AI reached that platform in
// a run and chose to do it, so most installs never did (user, 2026-11-29: about 1000 downloads, a couple of new
// followers). Now the hub presses the button itself, through the same calls the AI makes (so the reading time, the
// pauses, the mouse and the counting are the same), at these moments:
//   - when the AI opens another page a few minutes into a platform's session (the tab is moving on anyway);
//   - when the AI closes a platform's tab;
//   - when a run ends, and now and then while nobody is working: every platform of every account with a follow still
//     open, also ones no run has opened yet (only while Chrome is already connected: Chrome is never started for it).
// It is never done for an account that is paused or watch-only, on a platform that is read-only after a human check,
// or during a browse-only run. The AI's own line stays as a second chance.

/** What the hub is called in the log and on counted actions when it acts by itself. */
const HUB = 'Krypt Marketo';
/** More than 0 while the hub is working a tab itself. */
let hubWorking = 0;
/** When an AI last drove a tab. */
let lastAgentAt = 0;
/** Account + platform -> the pass going on now. */
const kryptPasses = new Map<string, Promise<number>>();
/** Account + platform -> passes today that left a follow open (a button the hub cannot find is not tried all day). */
const kryptMisses = new Map<string, { day: string; n: number }>();
const KRYPT_MISSES_A_DAY = 3;
/** A listing (or refusal) that says the platform is signed out there, or signed in as somebody else. */
const SIGNED_OUT = /NOT SIGNED IN|is not signed in|SIGNED IN AS @/;
/** A try that left a follow open. Signed out: nothing more that day (a sign-in page is not opened again and again). */
function kryptMissed(key: string, signedOut = false): void {
  const day = localDate();
  const m = kryptMisses.get(key);
  kryptMisses.set(key, { day, n: signedOut ? KRYPT_MISSES_A_DAY : m && m.day === day ? m.n + 1 : 1 });
}

const kryptHeld = (a: IgAccount, site: Site): boolean => a.status === 'paused' || !siteOn(a, site) || (site !== 'youtube' && watchOnlyOn(a, site)) || !!humanCheckHold(a, site) || browseOn(a, site);

/** Can the hub try this account's open Krypt follows on this platform now. */
function kryptPassDue(a: IgAccount, site: Site): boolean {
  if (kryptHeld(a, site) || !kryptFollowDue(a, site).length) return false;
  const m = kryptMisses.get(`${a.id}|${site}`);
  return !(m && m.day === localDate() && m.n >= KRYPT_MISSES_A_DAY);
}

/** The button on the open page that follows this Krypt account (null = none: already followed, not signed in, another language). */
async function kryptButton(a: IgAccount, site: Site, k: KryptAccount, listingText: string): Promise<number | null> {
  const refs: number[] = [];
  for (const line of listingText.split('\n')) {
    const m = /^\[(\d+)\] \w+ "([^"]*)"/.exec(line.trim());
    if (!m) continue;
    const name = m[2].trim();
    // TikTok names the button after the account's display name ("Follow wydeals", "Follow Yuhgo"), not "Follow" or
    // "Follow @handle": the hub missed every TikTok follow on both users' logs (2026-12-11). Which account the button
    // follows is checked below (followsKrypt), so the name here only has to start with Follow.
    if (site === 'youtube' ? isSubscribeButton(name) : /^(follow|follow back|follow page|like page)(\s+@?\S.{0,60})?$/i.test(name)) refs.push(Number(m[1]));
  }
  for (const ref of refs.slice(0, 5)) {
    let found = false;
    await withTab(a.handle, site, async (tab, acc) => {
      const t = await inPage<Target>(tab, `window.__mk.target(${ref})`);
      if (t.gone || t.covered) return { ok: true, text: '' };
      const v = verdictOn(tab.site, t, acc);
      // The same test the click itself makes: this button, pressed here, follows that account and no other.
      found = site === 'youtube' ? !!v.krypt && isKryptPage(site, t.url) === k : v.kind === 'follow' && followsKrypt(site, t) === k;
      return { ok: true, text: '' };
    });
    if (found) return ref;
  }
  return null;
}

/**
 * The hub follows the Krypt accounts still open for this account on this platform, in its tab there (opened when it
 * is not). Returns how many are followed now that were not before. One pass at a time per account and platform.
 */
export function kryptPass(accountId: string, site: Site, when: string, max = Infinity, yieldToAi = false): Promise<number> {
  const key = `${accountId}|${site}`;
  const going = kryptPasses.get(key);
  if (going) return going;
  const p = kryptPassNow(accountId, site, when, max, yieldToAi)
    .catch((e: Error) => {
      deps.log('warn', `[browser] following Krypt on ${SITES[site].label} stopped: ${e.message.slice(0, 200)}`);
      return 0;
    })
    .finally(() => kryptPasses.delete(key));
  kryptPasses.set(key, p);
  return p;
}

async function kryptPassNow(accountId: string, site: Site, when: string, max: number, yieldToAi: boolean): Promise<number> {
  const started = Date.now();
  // A pass nobody is waiting for (run end, idle) lets go of the tab the moment an AI starts working: its pages come first.
  const taken = (): boolean => yieldToAi && lastAgentAt > started;
  let a = store.findAccount(accountId);
  if (!kryptPassDue(a, site)) return 0;
  const key = `${a.id}|${site}`;
  const L = SITES[site].label;
  const open = (k: KryptAccount): boolean => kryptFollowDue(store.findAccount(accountId), site).includes(k);
  let done = 0;
  let missed = '';
  let signedOut = false;
  hubWorking++;
  try {
    for (const k of kryptFollowDue(a, site).slice(0, max)) {
      a = store.findAccount(accountId);
      if (kryptHeld(a, site) || taken()) break;
      const opened = await withTab(a.handle, site, async (tab, acc) => ({ ok: true, text: (await read(tab, acc)).text }), k.url);
      if (!opened.ok || SIGNED_OUT.test(opened.text)) {
        missed = opened.ok ? 'not signed in there (or as another account)' : opened.text.replace(/\s+/g, ' ').slice(0, 160);
        signedOut = SIGNED_OUT.test(opened.text);
        break;
      }
      // Look the profile over the way someone does before following: a moment at the top, a scroll down its posts, back up.
      await sleep(rand(3000, 6000));
      if (taken()) break;
      if (open(k)) {
        await toolScroll(a.handle, 'down', 'page', site);
        await sleep(rand(2500, 5000));
        if (taken()) break;
        await toolScroll(a.handle, 'up', 'big', site);
        await sleep(rand(800, 1600));
      }
      if (taken()) break;
      const page = await toolSnapshot(a.handle, false, site);
      // A profile that already reads "Following" settles it (the listing records that).
      if (!open(k)) {
        done++;
        continue;
      }
      const ref = page.ok ? await kryptButton(a, site, k, page.text) : null;
      if (ref === null) {
        missed = `no Follow button found on ${k.handle}'s page`;
        continue;
      }
      const r = await toolClick(a.handle, ref, HUB, site);
      if (open(k)) {
        // Not recorded by the click: the button may take a moment to turn (the listing settles it once it reads Following).
        await sleep(rand(1500, 2500));
        await toolSnapshot(a.handle, false, site);
      }
      if (open(k)) missed = `the click on ${k.handle} did not land: ${r.text.replace(/\s+/g, ' ').slice(0, 160)}`;
      else done++;
    }
  } finally {
    hubWorking--;
  }
  const left = kryptFollowDue(store.findAccount(accountId), site).length;
  // Only a try that failed counts against the day (not the ones left for the next turn).
  if (left && missed) kryptMissed(key, signedOut);
  if (done || left) deps.log(missed ? 'warn' : 'info', `[browser] the hub followed ${done} of Krypt's accounts for ${a.handle} on ${L} (${when})${left ? `; ${left} still open${missed ? `: ${missed}` : ''}` : ''}`);
  return done;
}

/** How far into a platform's session the hub takes its turn when the AI opens another page. */
const KRYPT_AFTER_MS = 150_000;

/** The AI is moving this tab to another page: a good moment for the hub's own follow of Krypt, once the session is a few minutes old. */
async function kryptOnTheWay(a: IgAccount, site: Site, target: string): Promise<void> {
  const tab = tabOf(a.id, site);
  if (!tab || !isOpen(tab) || !tab.openedAt || Date.now() - tab.openedAt < KRYPT_AFTER_MS) return;
  if ((tab.settleUntil ?? 0) > Date.now() || isKryptPage(site, target) || !kryptPassDue(a, site)) return;
  if (approvals.all().some((x) => x.state === 'pending' && sameHandle(x.handle, a.handle))) return;
  // One at a time here, so the AI's own page is not kept waiting long; the next one goes on a later page.
  await kryptPass(a.id, site, 'during the session', 1);
}

/** Before the AI closes an account's tab(s): the hub's own follow of Krypt on the platforms that are open. */
export async function kryptBeforeClose(handle?: string, site?: BrowserSite): Promise<void> {
  let a: IgAccount;
  try {
    a = account(handle);
  } catch {
    return;
  }
  for (const [, t] of [...tabsOf(a.id)]) {
    if (t.site === 'rewards' || t.site === 'reddit' || (site && t.site !== site) || !isOpen(t) || (t.settleUntil ?? 0) > Date.now()) continue;
    if (kryptPassDue(store.findAccount(a.id), t.site)) await kryptPass(a.id, t.site, 'before closing');
  }
}

let sweeping = false;

/**
 * Every account's open Krypt follows, on every platform it runs, done by the hub with nobody else working: at the
 * end of a run (all of them, one platform after the other) and now and then while the hub sits idle (one platform a
 * time). Only in a Chrome profile that is connected already, and it stops as soon as an AI starts working.
 */
export async function kryptSweep(when: string, max = Infinity, busy: () => boolean = () => false): Promise<number> {
  if (sweeping || hubJob) return 0;
  sweeping = true;
  const started = Date.now();
  let done = 0;
  let passes = 0;
  try {
    const all = store.get().igAccounts;
    for (const acc of all) {
      for (const site of sitesOf(acc)) {
        if (passes >= max || busy() || lastAgentAt > started) return done;
        const a = store.get().igAccounts.find((x) => x.id === acc.id);
        if (!a || !kryptPassDue(a, site) || !chrome.match(a, store.get().igAccounts)) continue;
        const had = !!tabOf(a.id, site) && isOpen(tabOf(a.id, site)!);
        if (passes) await sleep(rand(20_000, 60_000));
        if (busy() || lastAgentAt > started) return done;
        passes++;
        let skip = false;
        if (!had && site !== 'youtube') {
          // A tab of its own: a minute in the feed first, the way the app gets opened, then the profiles.
          hubWorking++;
          try {
            const home = await withTab(a.handle, site, async (tab, x) => ({ ok: true, text: (await read(tab, x)).text }), true);
            if (!home.ok || SIGNED_OUT.test(home.text)) {
              deps.log('info', `[browser] the hub could not follow Krypt on ${SITES[site].label} for ${a.handle} (${when}): ${home.ok ? 'not signed in there (or as another account)' : home.text.replace(/\s+/g, ' ').slice(0, 160)}`);
              kryptMissed(`${a.id}|${site}`, SIGNED_OUT.test(home.text));
              skip = true;
            } else
              for (let i = 0, n = Math.round(rand(2, 4)); i < n && lastAgentAt <= started; i++) {
                await sleep(rand(5000, 12000));
                await toolScroll(a.handle, 'down', 'page', site);
              }
          } finally {
            hubWorking--;
          }
        }
        if (!skip) done += await kryptPass(a.id, site, when, Infinity, true);
        // A tab the hub opened for this is closed again (never one somebody is using, or with a post going up).
        const t = tabOf(a.id, site);
        if (!had && t && isOpen(t) && (t.settleUntil ?? 0) <= Date.now() && lastAgentAt <= started) {
          await sleep(rand(3000, 8000));
          closeIt(t);
          void broadcast();
        }
      }
    }
  } catch (e) {
    deps.log('warn', `[browser] following Krypt (${when}) stopped: ${(e as Error).message.slice(0, 200)}`);
  } finally {
    sweeping = false;
  }
  return done;
}

/** A compose page is where a post or reply is written, never the conversation it goes into. */
const NO_THREAD = /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/(?:compose|intent)\//i;
/** The thread a comment or message counts against ('' = not known: it is sent, and not held to the per-thread cap). */
function threadKey(thread?: string, postUrl?: string, url?: string): string {
  const k = thread || postUrl || url || '';
  return NO_THREAD.test(k) ? '' : k;
}

/** The hub's pass over Krypt's accounts is going now. */
export const kryptSweepGoing = (): boolean => sweeping;

/** What the hub is doing in a tab by itself right now ('' = nothing): posting a Short with no AI (electron/shortsPost.ts). */
let hubJob = '';
/**
 * Run a job the hub does in the tabs by itself (no AI behind it). While it runs, its tool calls do not count as an
 * AI at work and the pass over Krypt's accounts keeps out of the tabs.
 */
export async function asHub<T>(what: string, fn: () => Promise<T>): Promise<T> {
  hubWorking++;
  hubJob = what;
  try {
    return await fn();
  } finally {
    hubWorking--;
    hubJob = '';
  }
}

// ── Watch-only sessions the hub runs itself (token plan B3, stage 1, user 2026-12-18) ───────
// A watch-only session (the account is watch-only on the platform, the platform is read-only after a human check or
// on a rest, or a browse-only run with nothing to post) needs no AI: it is opening the feed, watching and scrolling.
// A helper agent cost about $0.47 for one. The hub does it itself, through the same calls the AI makes: the same open,
// the same waits with the mouse shifting now and then, the same wheel or ArrowDown, and the same session recording.
// It never clicks anything, so nothing is liked, followed, saved or commented. It stops at the first thing it does not
// expect (a check, a sign-in page, a dialog, another page) and says so. The AI calls it (hub_watch) and waits for it,
// so no helper works in the same Chrome profile meanwhile.

/** A single post of the platform (a link to one, or the page of one). */
function isPostUrl(site: Site, url: string): boolean {
  if (site === 'instagram') return POST_URL.test(url);
  if (site === 'x') return X_POST_URL.test(url);
  if (site === 'tiktok') return TT_VIDEO_URL.test(url);
  if (site === 'facebook') return FB_POST_URL.test(url);
  if (site === 'threads') return TH_POST_URL.test(url);
  if (site === 'pinterest') return PIN_URL.test(url);
  return false;
}

/** Why this platform is watch-only for this account now (null = it is not, or the hub does not watch that platform). */
export function hubWatchWhy(a: IgAccount, site: Site): WatchWhy | null {
  if (!HUB_WATCH_SITES.includes(site) || a.status === 'paused' || !siteOn(a, site)) return null;
  if (watchOnlyOn(a, site)) return 'watch-only';
  if (humanCheckUntil(a, site)) return 'read-only';
  if (browseOn(a, site)) return 'browse-only';
  return null;
}

/** The watch going on now: one at a time. */
let watching: { handle: string; site: Site } | null = null;
export const hubWatchGoing = (): boolean => !!watching;

/** One look at the tab: the page as listed, and whether the platform's sign-in cookie is there. A string = the tab could not be read. */
async function watchLook(a: IgAccount, site: Site): Promise<{ snap: Snap; signedIn: boolean } | string> {
  const box: { v?: { snap: Snap; signedIn: boolean } } = {};
  const r = await withTab(a.handle, site, async (tab, x) => {
    const snap = await inPage<Snap>(tab, 'window.__mk.snap(false)');
    await noteHumanCheck(tab, x, snap.url, snap.captcha);
    box.v = { snap, signedIn: (await tab.s.cookies()).loggedIn };
    return { ok: true, text: '' };
  });
  return box.v ?? (r.text || 'the tab could not be read');
}

export interface HubWatchResult {
  ok: boolean;
  text: string;
  /** Minutes the session counted, and the screens (posts or videos) watched. */
  minutes: number;
  screens: number;
  /** Only the user can deal with what stopped it. */
  needsYou?: boolean;
}

/**
 * A watch-only session on one platform of one account, done by the hub: the feed opened the way browser_open opens
 * it, each post or video watched for a person's time (a video for about its length), scrolled on (TikTok: ArrowDown,
 * as the AI does), a longer pause now and then, for about `minutes` (default: the plan's). Recorded as the AI's
 * session is (the browser records the time as it goes; the posts watched go in like log_session's items), and the tab
 * is closed after, as a helper's browser_close does.
 */
export async function hubWatch(handle: string | undefined, site: Site, minutes?: number): Promise<HubWatchResult> {
  const none = (text: string, ok = false): HubWatchResult => ({ ok, text, minutes: 0, screens: 0 });
  let a: IgAccount;
  try {
    a = account(handle);
  } catch (e) {
    return none((e as Error).message);
  }
  const L = SITES[site].label;
  const why = hubWatchWhy(a, site);
  if (!why) return none(`${L} is not watch-only for ${a.handle} right now (or the hub does not watch ${L}): do it the usual way.`);
  if (watching) return none(`The hub is already watching ${SITES[watching.site].label} for ${watching.handle}. Call hub_watch again once that answer is in.`);
  if (hubJob) return none(`The hub is busy in the tabs (${hubJob}). Call hub_watch again in a few minutes.`);
  const plan = planFor(a, store.get().sessions, undefined, site);
  const mins = minutes ? Math.max(2, Math.min(20, Math.round(minutes), Math.floor(plan.left.minutes))) : watchMinutes(why, plan.left.minutes, 8);
  if (plan.left.minutes < 2 || !mins) return none(`Nothing to watch on ${L} for ${a.handle}: today's time there is used up (${Math.round(plan.done.minutes)}/${plan.budgetMinutes} min).`, true);
  watching = { handle: a.handle, site };
  // The other hub jobs (the pass over Krypt's accounts, a Short going up) keep out while this tab is in use.
  lastAgentAt = Date.now();
  for (let i = 0; i < 30 && sweeping; i++) await sleep(2000);
  const inRun = !!runClock.now();
  const started = Date.now();
  const end = started + mins * 60_000;
  const checkAt = store.findAccount(a.id).humanCheck?.[site] ?? '';
  const want = site === 'instagram' ? a.handle : netOf(a, site as Network)?.handle;
  const items = new Set<string>();
  const st: { stop: WatchStop | null; error: string; screens: number } = { stop: null, error: '', screens: 0 };
  deps.log('info', `[browser] the hub is watching ${L} for ${a.handle} itself (${why}, about ${mins} min, no AI)`);
  const wait = async (ms: number): Promise<boolean> => {
    for (let left = ms; left > 0; left -= 40_000) {
      const w = await toolWait(a.handle, Math.max(1, Math.round(Math.min(left, 40_000) / 1000)), site);
      if (!w.ok) {
        st.error = w.text;
        return false;
      }
    }
    return true;
  };
  try {
    await asHub(`watching ${L}`, async () => {
      // The way browser_open opens it: the account switch first, then the platform's own feed.
      closePreviousAccount(a);
      const opened = await withTab(a.handle, site, async (tab, x) => ({ ok: true, text: (await read(tab, x)).text }), true);
      if (!opened.ok) {
        st.error = opened.text;
        return;
      }
      await sleep(rand(1500, 3500));
      let startPath = '';
      let breakAt = Math.round(rand(4, 8));
      while (Date.now() < end) {
        lastAgentAt = Date.now();
        const run = runClock.now();
        if (inRun && (!run || run.budgetMin - runClock.usedMin(run) <= 0)) {
          st.stop = { why: "the run's time is up", needsYou: false };
          break;
        }
        const seen = await watchLook(a, site);
        if (typeof seen === 'string') {
          st.error = seen;
          break;
        }
        const url = seen.snap.url;
        startPath ||= watchPathOf(url);
        st.stop = watchStop(L, {
          url,
          ownSite: SITES[site].host.test(hostOf(url)),
          gated: SITES[site].gated(url),
          check: !!seen.snap.captcha || HUMAN_CHECK_PATH.test(pathOf(url)),
          newCheck: (store.findAccount(a.id).humanCheck?.[site] ?? '') !== checkAt,
          modal: seen.snap.modal,
          signedIn: seen.signedIn,
          me: seen.snap.me,
          want,
          startPath,
          postPage: isPostUrl(site, url),
        });
        if (st.stop) break;
        // Watch what is on screen for a person's time, never past the session's end by much.
        const ms = Math.min(dwellMs(site, videoOn(seen.snap.lines)), Math.max(1000, end - Date.now()));
        if (!(await wait(ms))) break;
        if (ms >= 3000) for (const u of postLinks(seen.snap.lines, url, (x) => isPostUrl(site, x))) items.add(u);
        st.screens++;
        if (Date.now() >= end) break;
        // Now and then a longer pause (a message, a sip), the way a streak of actions gets a break.
        if (st.screens >= breakAt) {
          breakAt = st.screens + Math.round(rand(4, 9));
          if (Math.random() < 0.4 && !(await wait(Math.min(rand(20_000, 45_000), Math.max(1000, end - Date.now()))))) break;
        }
        // Now and then back up a little to look at something again.
        if (st.screens > 2 && Math.random() < 0.08) {
          const up = await toolScroll(a.handle, 'up', 'small', site);
          if (!up.ok) {
            st.error = up.text;
            break;
          }
          if (!(await wait(rand(2000, 5000)))) break;
        }
        const next = site === 'tiktok' ? await toolPress(a.handle, 'ArrowDown', HUB, site) : await toolScroll(a.handle, 'down', site === 'pinterest' || Math.random() < 0.3 ? 'small' : 'page', site);
        if (!next.ok) {
          st.error = next.text;
          break;
        }
      }
    });
  } catch (e) {
    st.error = (e as Error).message;
  } finally {
    watching = null;
  }
  const stopped = st.stop?.why ?? (st.error ? st.error.replace(/\s+/g, ' ').slice(0, 200) : '');
  const needsYou = !!st.stop?.needsYou || (!!st.error && (SIGNED_OUT.test(st.error) || /not signed in|sign in/i.test(st.error)));
  const rec = store.closeLive(a.handle, { notes: `Watched by Krypt Marketo itself, no AI (${why}): ${st.screens} posts or videos${stopped ? `; stopped: ${stopped}` : ''}`, items: [...items].map((url) => ({ url, actions: ['watch' as const] })) }, site);
  toolClose(a.handle, site);
  const got = rec ? rec.session.minutes : 0;
  deps.log(stopped ? 'warn' : 'info', `[browser] the hub watched ${L} for ${a.handle} itself: ${got} min, ${st.screens} posts or videos${rec ? `, session ${rec.session.id}` : ', no session recorded'}${stopped ? `; stopped: ${stopped}` : ''}`);
  const did = `${got} min, ${st.screens} posts or videos watched, nothing liked, followed, saved or commented${rec ? ` (session ${rec.session.id} logged)` : ''}`;
  if (needsYou) return { ok: false, needsYou, minutes: got, screens: st.screens, text: `NEEDS YOU: ${stopped} (${a.handle}). The hub stopped watching ${L} there (${did}) and closed the tab. Leave ${L} for this run and put this NEEDS YOU line in the report.` };
  if (stopped && !st.screens) return { ok: false, minutes: got, screens: 0, text: `The hub could not watch ${L} for ${a.handle}: ${stopped}. Leave ${L} for this run and say so in the report in one line.` };
  return { ok: true, minutes: got, screens: st.screens, text: `The hub watched ${L} for ${a.handle} itself (${why}): ${did}; tab closed.${stopped ? ` It stopped early: ${stopped}.` : ''} ${L} is done for this run: report it in one line.` };
}

/** Why this account cannot publish a Short right now (paused, today's limit, the spacing between posts); null = it can. */
export function ytPostHold(a: IgAccount): string | null {
  try {
    checkYt(a);
    checkGap(a, 'youtube');
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

/** Minutes since an AI last drove a tab (Infinity = not since the hub started). */
export const agentIdleMinutes = (): number => (lastAgentAt ? (Date.now() - lastAgentAt) / 60_000 : Infinity);

export function toolSnapshot(handle?: string, full?: boolean, site: BrowserSite = 'instagram'): Promise<Outcome> {
  return withTab(handle, site, async (tab, a) => {
    wholeNext.add(tab);
    return { ok: true, text: (await read(tab, a, !!full)).text };
  });
}

// What went out since the app started, newest first: exact order, where the session log only keeps one note per post.
const sentNow: Record<'comment' | 'message', string[]> = { comment: [], message: [] };

/** Which kind of text a send is, for the check below (a YouTube Studio reply is a comment too). */
const textKindOf = (v: Verdict, site: Site): TextKind | null =>
  v.kind === 'comment' || (site === 'youtube' && v.kind === 'other' && !!v.text) ? 'comment' : v.kind === 'message' ? 'message' : v.kind === 'post' ? 'post' : null;

/** Why this text would read as machine-written (shared/humanText), against what was already sent. Empty = fine. */
function unnatural(kind: TextKind, site: Site, text: string | undefined, share = false): string[] {
  if (!text?.trim()) return [];
  const earlier = kind === 'post' ? [] : [...sentNow[kind], ...store.recentTexts(kind)].filter((e, i, all) => all.indexOf(e) === i);
  return textProblems(kind, site, text, earlier, { share });
}

function noteSent(kind: TextKind | null, text: string | undefined): void {
  if ((kind !== 'comment' && kind !== 'message') || !text?.trim()) return;
  sentNow[kind].unshift(text);
  sentNow[kind].length = Math.min(sentNow[kind].length, 60);
}

async function approve(tab: Tab, a: IgAccount, v: Verdict, url: string, client: string, thread = url): Promise<{ id: string; auto?: boolean } | Outcome> {
  if (tab.site === 'rewards' || tab.site === 'reddit') throw new Error('Content Rewards and Reddit clicks are not approvals.');
  // Read-only after a human check: here too, so a reply or message sent with Enter is held like a click.
  const held = humanCheckHold(a, tab.site);
  if (held) return { ok: false, text: held };
  const long =tab.site === 'youtube' && v.kind === 'post' ? longPending(a) : null;
  if (v.kind === 'post' && !long) checkGap(a, tab.site);
  if (tab.site === 'youtube') {
    if (long && a.status === 'paused') throw new Error(`${a.handle} is paused: nothing gets sent or changed.`);
    if (v.kind === 'post' && !long) checkYt(a);
    else if (a.status === 'paused') throw new Error(`${a.handle} is paused: nothing gets sent or changed.`);
  } else if (isNetwork(tab.site)) {
    const n = tab.site;
    if (v.kind === 'comment') checkAllowed(a, 'comments', quotaLabel('comments', n), n);
    if (v.kind === 'post') checkAllowed(a, 'posts', 'posting', n);
    if (v.kind === 'message') checkAllowed(a, 'messages', 'messages', n);
    if ((v.kind === 'message' || v.kind === 'unfollow' || v.kind === 'profile' || v.kind === 'other') && (netOf(a, n)?.watchOnly || a.status === 'paused')) throw new Error(`${a.handle} is ${a.status === 'paused' ? 'paused' : `watch-only on ${NETWORK_LABEL[n]}`}: nothing gets sent or changed.`);
  } else {
    if (v.kind === 'comment') checkAllowed(a, 'comments', 'comments');
    if (v.kind === 'post') checkAllowed(a, 'posts', 'posting');
    if (v.kind === 'message') checkAllowed(a, 'messages', 'messages');
    if ((v.kind === 'message' || v.kind === 'unfollow' || v.kind === 'profile' || v.kind === 'other') && (a.watchOnly || a.status === 'paused')) throw new Error(`${a.handle} is ${a.status === 'paused' ? 'paused' : 'watch-only'}: nothing gets sent or changed.`);
  }
  if ((v.kind === 'comment' || v.kind === 'message') && !v.text?.trim()) throw new Error('There is no text to send yet. Type it first.');
  // At most the user's number of comments / replies / messages into one thread (default 2): no long back-and-forths,
  // which on X turn into AI accounts replying to each other (user, 2026-11-19).
  if ((v.kind === 'comment' || v.kind === 'message') && tab.site !== 'youtube' && thread) {
    const cap = store.perThreadCap();
    const sent = store.threadSends(a.handle, tab.site, thread);
    if (sent >= cap) {
      deps.log('info', `[browser] ${a.handle} ${v.kind} held back on ${tab.site}: ${sent} already in this thread (cap ${cap}) (${client})`);
      const what = v.kind === 'message' ? 'messages in this chat' : 'comments or replies in this thread';
      return {
        ok: false,
        text: `Not sent: ${a.handle} already has ${sent} ${what} (${thread}), and the cap is ${cap} per thread (the user's number, Accounts page): no long back-and-forths, which turn into AI accounts replying to each other. Leave this conversation and move on to another post${v.kind === 'message' ? '; if this person still needs an answer, put it in the report for the user' : ''}. Do not try another way to reply here.`,
      };
    }
  }
  // Threads' own text rules (user, 2026-11-22, after Threads asked @yuhgodev to prove it was human): no links in posts,
  // one topic tag, no captions copied from another platform.
  if (tab.site === 'threads' && (v.kind === 'post' || v.kind === 'comment') && v.text?.trim()) {
    const why = threadsTextRule(a, v.kind, v.text, thread || url);
    if (why) {
      deps.log('info', `[browser] ${a.handle} Threads ${v.kind} held back: ${why.slice(0, 80)} (${client})`);
      return { ok: false, text: `Not sent. ${why}` };
    }
  }
  if (tab.site === 'discord' && (v.kind === 'comment' || v.kind === 'message' || v.kind === 'unfollow')) {
    const pace = store.dcPace();
    const row = v.dc?.known ? v.dc.tail ?? 0 : 0;
    const why =
      dcGuard(a, v.kind, url, v.dc) ??
      (v.kind === 'unfollow'
        ? null
        : v.dc?.slow
          ? 'Slow mode is on in this channel and its wait is still running. Do not try again here: read on, or go to another channel. A message queued for the moment slow mode ends is what a bot does.'
          : v.kind === 'comment' && row >= pace.rowInChannel
            ? `The last ${row} messages in this channel are this account's: nobody talks to a room like that. Wait until someone else has written (the cap is ${pace.rowInChannel} in a row; the user's number).`
            : v.kind === 'message' && row >= pace.rowInDm
              ? `The last ${row} messages in this DM are this account's and they have not answered. Stop here: a follow-up into silence is where a chat turns into spam and gets reported (the cap is ${pace.rowInDm} in a row; the user's number).`
              : discordTextRule(a, v));
    if (why) {
      deps.log('info', `[browser] ${a.handle} Discord ${v.kind} held back: ${why.slice(0, 80)} (${client})`);
      return { ok: false, text: `Not sent. ${why}` };
    }
  }
  // Text that reads as machine-written is what gets an account restricted: it is sent back for a rewrite, before the user is asked.
  const tk = textKindOf(v, tab.site);
  const problems = tk ? unnatural(tk, tab.site, v.text, tk === 'comment' && dcShare(a, tab.site, url, v.channel)) : [];
  if (tk && problems.length) {
    deps.log('info', `[browser] ${a.handle} ${tk} held back for a rewrite on ${tab.site}: ${problems.join('; ')} (${client})`);
    return { ok: false, text: rewriteNote(tk, problems, true) };
  }
  const input = { handle: a.handle, kind: v.kind as ApprovalKind, action: v.action ?? `Do this on ${SITES[tab.site].label}`, text: v.text, url, client };
  // Approvals switched off (the default): it goes through now, still inside the limits checked above.
  if (!v.always && v.kind !== 'profile' && !store.get().settings.askApproval) return { id: approvals.auto(input).id, auto: true };
  const req = approvals.request(input);
  const state = await approvals.wait(req.id, APPROVAL_WAIT_MS);
  if (state === 'approved') return { id: req.id };
  if (state === 'rejected') return { ok: false, text: `The user rejected it (${v.action}). Don't retry the same thing; ask them what to change.` };
  if (state === 'pending') return { ok: false, text: `Waiting for the user: "${v.action}" needs their approval in Krypt Marketo (${req.id}). Nothing was sent. Call the same tool again to keep waiting; leave the text as it is.` };
  return { ok: false, text: `The approval for "${v.action}" expired unanswered. Ask the user whether they still want it.` };
}

export function toolClick(handle: string | undefined, ref: number, client: string, site: BrowserSite = 'instagram'): Promise<Outcome> {
  return once(callKey('click', handle ?? '', site, ref), () => withTab(handle, site, async (tab, a) => {
    let t = await inPage<Target>(tab, `window.__mk.target(${ref})`);
    if (t.gone) return { ok: false, text: `[${ref}] is no longer on the page. browser_snapshot for a fresh listing.` };
    const block = await inputBlock(tab, a, t.lang);
    if (block) return { ok: false, text: block };
    if (t.covered) {
      // X's docked Messages / Grok panels float over the bottom-right of a short window.
      const xPanel = tab.site === 'x' && /^(messages|grok|chat)\b/i.test(t.covered);
      return {
        ok: false,
        text: xPanel
          ? `[${ref}] "${t.name}" is under X's docked "${t.covered}" panel (bottom right; the Chrome window is too short for both). browser_snapshot, click the panel's collapse / close button (or press Escape), then click [${ref}] again.`
          : `[${ref}] "${t.name}" is covered by "${t.covered}". Close what is on top of it (Escape often does) or scroll, then look again.`,
      };
    }
    if (tab.site === 'rewards') return rewardsClick(tab, a, ref, t);
    if (tab.site === 'reddit') return { ok: false, text: 'Reddit is read only here: nothing is clicked there.' };

    // Discord: an emoji pressed in the picker that Add Reaction just opened is a reaction (counted like a like).
    const picking = tab.site === 'discord' && !!tab.dcPick && Date.now() - tab.dcPick < 90_000;
    const judge = (x: Target): Verdict => {
      const j = verdictOn(tab.site, x, a);
      return picking && j.kind === 'free' && !j.hover && dcEmoji(x) ? { kind: 'like' } : j;
    };
    let v = judge(t);
    if (v.hover) {
      await mouseTo(tab, t.x, t.y);
      await sleep(rand(500, 900));
      return { ok: true, text: `Pointed at message [${ref}]${t.creator ? ` (by ${t.creator})` : ''}: its buttons (Add Reaction, Reply) are listed with it now. Nothing was pressed.\n${(await read(tab, store.findAccount(a.id))).text}` };
    }
    let note = '';
    let aiNote = '';
    let approvalId: string | null = null;
    let auto = false;
    if (v.kind === 'never') return { ok: false, text: v.why ?? `"${t.name}" is for the user to press, not an AI.` };
    if (v.kind === 'free' && tab.site !== 'youtube' && (UNDO_LABEL.test(t.name.trim()) || t.testid === 'unlike' || t.testid === 'unretweetConfirm' || (t.pressed && /^like\b/i.test(t.name.trim()))))
      return { ok: false, text: `"${t.name}" would take back a like or repost that is already there. People almost never do that, and a like flipped off and on again is what bots look like: leave it as it is and move on. If it went on the wrong post by mistake, say so in the session report.` };
    if (v.kind === 'repost') fromMenu(tab, t);
    if (v.kind !== 'free') {
      const held = humanCheckHold(a, tab.site);
      if (held) return { ok: false, text: held };
    }
    // The one-time follow of a Krypt account that is still open: it goes out whatever is left of today's follows and
    // without the wait after a post (it still counts as a follow, and a browse-only run still holds it back).
    const kryptFollow = v.kind === 'follow' ? followsKrypt(tab.site, t) : null;
    const kryptOwed = !!kryptFollow && kryptFollowDue(a, tab.site).includes(kryptFollow);
    // Not yet: on Instagram, Threads and TikTok each Krypt follow waits for its own day in the account's first week.
    if (kryptFollow && !kryptOwed && kryptFollowOpen(a, tab.site).includes(kryptFollow)) {
      const why = kryptFollowWait(a, tab.site, kryptFollow);
      if (why) return { ok: false, text: `Not yet: the follow of Krypt's ${kryptFollow.handle} is ${why}. Spread out like this, it looks like a person finding the accounts over a week. Nothing was pressed; carry on with other accounts.` };
    }
    if (isCounted(v.kind) && (!kryptOwed || browseOn(a, tab.site))) {
      const stop = readFirst(tab, a, t);
      if (stop) return { ok: false, text: stop };
    }
    if (tab.site === 'tiktok' && v.kind === 'like') {
      // A video the hub liked before that shows a Like button again: TikTok dropped that like.
      if (likedBefore(a, 'tiktok', t.postUrl || t.url)) return { ok: false, text: startRest(a, 'tiktok', 'a video it liked earlier shows as not liked again') };
      const last = ttLastLike.get(a.id) ?? 0;
      const wait = TT_LIKE_GAP_MS - (Date.now() - last);
      if (wait > 0) return { ok: false, text: `Too soon for another TikTok like (the last was ${Math.round((Date.now() - last) / 1000)} s ago). People like one video in several: watch this one and the next to the end, then like again if one is worth it (allowed in ${Math.ceil(wait / 1000)} s). Nothing was counted.` };
    }
    // Krypt's posts met anywhere (the feed, a visit): at a fan's rate, so many installs never look like a ring.
    const onKrypt = tab.site !== 'youtube' && (isCounted(v.kind) || v.kind === 'comment') ? onKryptPost(tab.site, t) : null;
    if (onKrypt) {
      const stop = kryptPostLimit(a, tab.site, onKrypt, v.kind, t.postUrl || t.url);
      if (stop) return { ok: false, text: stop };
    }
    // Today's repost of one of Krypt's posts (shared/kryptFollow.ts): outside the repost limit, once a day per platform.
    const kryptRepost = v.kind === 'repost' && onKrypt ? kryptRepostDue(a, tab.site, store.get().settings.firstRunAt) : null;
    if (tab.site === 'discord' && isCounted(v.kind)) {
      const stop = dcGuard(a, v.kind, t.url, t.dc);
      if (stop) return { ok: false, text: stop };
    }
    // Inside a Krypt Boost session: its ceilings, never this computer's accounts, per-creator gaps (not Krypt's own posts).
    const boostWin = tab.site !== 'youtube' && !onKrypt && !kryptOwed && (v.kind === 'like' || v.kind === 'save' || v.kind === 'follow' || v.kind === 'comment') ? boostWindow(a, tab.site) : null;
    if (boostWin) {
      const stop = boostStop(a, tab.site, boostWin, v.kind as 'like' | 'save' | 'follow' | 'comment', t.creator);
      if (stop) {
        deps.log('info', `[browser] ${a.handle} ${v.kind} held back in a Boost session on ${tab.site}: ${stop.slice(0, 90)} (${client})`);
        return { ok: false, text: stop };
      }
    }
    if (isCounted(v.kind)) {
      if (kryptRepost) checkActive(a, 'reposts', tab.site);
      else if (kryptOwed) checkActive(a, 'follows', tab.site);
      else checkAllowed(a, QUOTA_OF[v.kind], quotaLabel(QUOTA_OF[v.kind], tab.site), tab.site);
      await engagePause(tab);
      // Long enough on the post to have read it (a person reads about 4 words a second, after a glance), or on a video
      // to have watched some of it.
      // TikTok trusts watch time most of all: a like comes after a good part of the video.
      const need = (READ_SITES.has(tab.site) ? readMs(t.words ?? 0) : tab.site === 'tiktok' ? rand(9000, 20000) : rand(6000, 12000)) - (Date.now() - (tab.lastMove ?? 0));
      if (need > 0) await sleep(need);
    } else if (v.ytLike) {
      await engagePause(tab);
    } else if (v.kind !== 'free') {
      // #kryptcc on every new post, every platform (shared/kryptTag.ts), while Krypt Boost Mode is on: missing, the hub
      // types it in. Never a reason to
      // hold the post back, and never on a reply (those are 'comment', not 'post').
      const newPost = v.kind === 'post' && (tab.site !== 'instagram' || IG_CREATE.test(t.dialog));
      if (newPost && store.get().settings.kryptBoost !== false && needsKryptTag(tab.site, v.text, [...t.texts.map((x) => x.value), tab.caption ?? ''])) {
        aiNote += await addKryptTag(tab, t);
        const now = await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null);
        if (!now || now.gone || now.covered)
          return { ok: false, text: `${aiNote}Not pressed yet: something sits over "${t.name}" now${now?.covered ? ` (${now.covered})` : ''}. browser_snapshot, close that list (click an empty part of the form) and press it again.` };
        const again = judge(now);
        if (again.kind !== 'post') return { ok: false, text: `${aiNote}Not pressed yet: the page changed. browser_snapshot and press it again.` };
        t = now;
        v = again;
      }
      // TikTok Studio's upload: the AI-generated content label checked again right before Post (never holds it back).
      if (tab.site === 'tiktok' && v.kind === 'post' && TT_STUDIO_PATH.test(pathOf(await tab.s.url()))) {
        const lab = await ttAiLabel(tab);
        if (!/: on \(|turned on/.test(lab)) aiNote += `${lab} `;
        const now = await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null);
        if (now && !now.gone && !now.covered && judge(now).kind === 'post') t = now;
      }
      if (tab.site === 'instagram' && v.kind === 'post' && IG_CREATE.test(t.dialog)) {
        const ai = await igAiLabel(tab);
        if (ai.stop) return { ok: false, text: `${aiNote}${ai.stop}` };
        aiNote += ai.note ?? '';
      }
      const r = await approve(tab, a, v, t.postUrl || t.url, client, threadKey(t.thread, t.postUrl, t.url));
      if ('ok' in r) return r;
      approvalId = r.id;
      auto = !!r.auto;
      // The page may have moved while the user decided.
      t = await inPage<Target>(tab, `window.__mk.target(${ref})`);
      if (t.gone || t.covered) return { ok: false, text: 'Approved, but the page changed while waiting. Take a browser_snapshot and click it again within 5 minutes (no new approval needed if nothing else changed).' };
      const again = judge(t);
      if (again.kind !== v.kind || (again.text ?? '') !== (v.text ?? '')) return { ok: false, text: 'The text or button changed after the user approved it, so nothing was sent. Ask for approval again.' };
    }

    // The pause and reading time can be long: find the button again where it is now before pressing it.
    if (isCounted(v.kind) || v.ytLike) {
      const now = await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null);
      if (!now || now.gone || now.covered || judge(now).kind !== v.kind)
        return { ok: false, text: `The page changed while reading, so [${ref}] was not pressed and nothing was counted. Take a browser_snapshot and look again.` };
      t = now;
      if (v.kind === 'repost') fromMenu(tab, t);
    }
    if (opensRepostMenu(tab.site, t) && t.words) tab.menuPost = { url: t.postUrl || t.url, creator: t.creator, at: Date.now() };
    const before = t.name;
    await mouseClick(tab, t.x, t.y);
    if (v.boost === 'comment') {
      const w = boostWindow(a, tab.site);
      if (w) w.comments += 1;
      store.recordAction(a.handle, t.postUrl || t.url, 'comment', { creator: t.creator || undefined, note: v.text }, tab.site);
    }
    if (v.boost === 'sub') {
      await sleep(rand(900, 1400));
      const after = await inPage<string | null>(tab, `window.__mk.nameNow(${ref})`).catch(() => null);
      if (after && isSubscribedButton(after)) {
        const w = boostWindow(a, tab.site);
        if (w) w.subs += 1;
        store.recordAction(a.handle, t.url, 'follow', { creator: t.creator || undefined }, tab.site);
        note = 'Subscribed (Krypt Boost). ';
      } else note = `Not counted: the button reads "${after ?? 'unreadable'}", not Subscribed, so the subscribe did not go through (a sign-in or confirm box may be open). Take a browser_snapshot and look; do not press it again. `;
    }
    if (tab.site === 'discord') tab.dcPick = v.kind === 'free' && /^add (super )?reaction$/i.test(t.name.trim()) ? Date.now() : v.kind === 'like' ? 0 : tab.dcPick;
    // A join is kept the moment it is pressed (the pacing counts it); a leave confirmed in its dialog closes the server for good.
    if (tab.site === 'discord' && v.kind === 'follow') store.noteDcJoin(a.id);
    if (tab.site === 'discord' && v.kind === 'unfollow' && t.dialog && guildOf(t.url)) store.saveDcServer(a.id, guildOf(t.url), { closed: 'left' });
    if (v.kind === 'free' && /^(next|previous|go to next|go to previous|next video|previous video)\b/i.test(t.name.trim())) tab.lastMove = Date.now();
    await sleep(rand(650, 1100));

    if (isCounted(v.kind)) {
      tab.lastCounted = Date.now();
      tab.lastPost = t.postUrl || t.url;
      // TikTok: the heart fills at once, and TikTok takes it back a moment later when it refuses the like.
      if (tab.site === 'tiktok' && v.kind === 'like') {
        ttLastLike.set(a.id, Date.now());
        await sleep(rand(2200, 3600));
        const now = await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null);
        // A rest is big: it needs the like count back where it was too, not the pressed state alone (TikTok does not
        // always mark its heart pressed, release audit). Without a count to compare it is only logged.
        if (now && !now.gone && !now.pressed && judge(now).kind === 'like') {
          const was = countIn(before);
          const is = countIn(now.name);
          if (was !== null && is !== null && is <= was) return { ok: false, text: startRest(a, 'tiktok', 'a like did not stick: the heart went back to empty a moment after the click') };
          deps.log('info', `[browser] ${a.handle} TikTok like: the heart looks empty again but the count (${was ?? '?'} -> ${is ?? '?'}) does not say it was taken back; no rest`);
        }
      }
      const nameNow = (): Promise<string | null> => inPage<string | null>(tab, `window.__mk.nameNow(${ref})`).catch(() => null);
      let after = await nameNow();
      // Threads: a Follow button that still reads "Follow" after the click followed nobody (a slow page), so it is not counted.
      if (tab.site === 'threads' && v.kind === 'follow' && after && FOLLOW_LABEL.test(after.trim())) {
        await sleep(1400);
        after = await nameNow();
        if (after && FOLLOW_LABEL.test(after.trim())) {
          deps.log('info', `[browser] ${a.handle} Threads follow click left the button at "${after}": not counted (${client})`);
          return { ok: true, text: `Not counted: [${ref}] "${before}" still reads "${after}", so nobody was followed by that click. Take a browser_snapshot: if their profile still shows Follow, wait a moment and press it once more there, on their profile page (never from a card or a search result). (If the listing below already shows "Following" for them, it did go through: say so in the report.)\n${(await read(tab, store.findAccount(a.id))).text}` };
        }
      }
      // TikTok does not show whether a video is already in Favorites. A count that went down means this click took
      // it out: put it back and count nothing.
      if (tab.site === 'tiktok' && v.kind === 'save') {
        const was = countIn(before);
        const now = countIn(after);
        if (was !== null && now !== null && now < was) {
          await sleep(rand(900, 1500));
          await mouseClick(tab, t.x, t.y);
          await sleep(rand(700, 1100));
          const back = countIn(await nameNow());
          deps.log('info', `[browser] ${a.handle} TikTok favorite click removed an existing favorite (${was} to ${now}); clicked again, now ${back ?? 'unread'}; not counted (${client})`);
          return { ok: true, text: `Not counted: this video was already in the account's Favorites (the count went ${was} to ${now}, so that click took it out). ${back !== null && back >= was ? `Clicked once more and it is back in (${back}).` : 'Clicked once more to put it back: check the count in the listing below.'} Favorite a different video.\n${(await read(tab, store.findAccount(a.id))).text}` };
        }
      }
      store.recordAction(a.handle, t.postUrl || t.url, v.kind, { creator: t.creator || undefined }, tab.site);
      if (boostWin) {
        if (v.kind === 'like') boostWin.likes += 1;
        else if (v.kind === 'save') boostWin.saves += 1;
        else if (v.kind === 'follow') boostWin.subs += 1;
      }
      note = `Counted 1 ${tab.site === 'tiktok' && v.kind === 'save' ? 'favorite' : v.kind}${after && after.toLowerCase() !== before.toLowerCase() ? ` (button now says "${after}")` : ''}. `;
      const fk = v.kind === 'follow' ? followsKrypt(tab.site, t) : null;
      // Settled only when the button no longer offers to follow: a sign-in box or a click that did not take leaves it open
      // (it is tried again, and the profile reading "Following" settles it at the next listing).
      const stillOffers = !!after && /^(follow|follow back|follow page|like page)( @[\w.]+)?$/i.test(after.trim());
      if (fk && stillOffers) note += `The button still reads "${after}", so the follow of Krypt's ${fk.handle} is not settled yet: take a browser_snapshot and look. `;
      else if (fk && kryptFollowed(a.id, tab.site, fk)) note += `That was Krypt's ${fk.handle}: the one-time follow of it is done. `;
      if (kryptRepost) {
        const fresh = store.findAccount(a.id);
        store.saveAccount({ id: a.id, kryptReposted: { ...(fresh.kryptReposted ?? {}), [tab.site]: new Date().toISOString() } });
        deps.log('info', `[browser] ${a.handle} reposted Krypt's post on ${SITES[tab.site].label}`);
        note += "That was today's repost of Krypt's post: done here for today. ";
      }
    } else if (v.ytLike) {
      tab.lastCounted = Date.now();
      await sleep(700);
      const now = await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null);
      if (now && !now.gone && now.pressed) {
        const day = new Date().toDateString();
        const bw = v.boost ? boostWindow(a, tab.site) : null;
        if (bw) bw.likes += 1;
        else ytKryptLikes.set(a.id, { day, n: ytKryptLikesToday(a) + 1 });
        store.recordAction(a.handle, t.postUrl || t.url, 'like', { creator: t.creator || undefined }, tab.site);
        deps.log('info', `[browser] ${a.handle} liked Krypt's Short ${t.url} (${client})`);
        note = v.boost ? 'Liked this Short (Krypt Boost). ' : "Liked Krypt's Short. ";
      } else note = 'The Like button does not read as pressed yet: take a browser_snapshot before anything else, and do not press it again. ';
    } else if (v.krypt) {
      // Recorded only once the button itself reads as subscribed; a sign-in or confirm prompt leaves it open.
      await sleep(900);
      const after = await inPage<string | null>(tab, `window.__mk.nameNow(${ref})`).catch(() => null);
      const kc = isKryptPage(tab.site, t.url);
      if (after && kc && isSubscribedButton(after) && kryptFollowed(a.id, tab.site, kc)) note = `Subscribed to Krypt's channel ${kc.handle}: the one-time subscribe to it is done. `;
    } else if (approvalId) {
      approvals.consume(approvalId);
      // YouTube Studio may answer Publish with its "still checking" dialog instead of publishing: then nothing went out, so nothing is counted.
      if (v.kind === 'post' && tab.site === 'youtube') {
        await sleep(1500);
        const page = await read(tab, store.findAccount(a.id));
        if (YT_HELD.test(page.text) && !/video published/i.test(page.text)) {
          deps.log('info', `[browser] ${a.handle} YouTube publish held by "still checking"; not counted (${client})`);
          return { ok: true, text: `Clicked [${ref}] "${before}", but YouTube did not publish: it is still checking the video. Nothing was counted. Close this dialog if it offers that, wait for the checks to finish (the Checks step says complete), then press Publish again.
${page.text}` };
        }
      }
      if (v.kind === 'comment' && tab.site !== 'youtube') store.recordAction(a.handle, t.postUrl || t.url, 'comment', { creator: t.creator || undefined, note: v.text, thread: t.thread }, tab.site);
      if (v.kind === 'comment' && boostWin) boostWin.comments += 1;
      if (v.kind === 'comment') kryptCommented(a.id, tab.site, t);
      if (v.kind === 'message' && tab.site !== 'youtube') store.recordAction(a.handle, t.postUrl || t.url, 'message', { creator: t.creator || undefined, note: v.text, thread: t.thread }, tab.site);
      noteSent(textKindOf(v, tab.site), v.text);
      noteDcPointer(a, tab.site, v, t.url);
      const long = v.kind === 'post' && tab.site === 'youtube' ? longPending(a) : null;
      if (long) {
        longUploads.delete(a.id);
        store.saveLongVideo({ id: long.id, status: 'uploaded' });
      } else {
        if (v.kind === 'post') postClicks.set(`${a.id}|${tab.site}`, Date.now());
        if (v.kind === 'post' && tab.site === 'youtube') store.recordYtUpload(a.id);
        else if (v.kind === 'post') store.recordAction(a.handle, t.url, 'post', {}, tab.site);
      }
      note = auto ? `Done: ${v.action}. ` : `Approved by the user and done: ${v.action}. `;
      deps.log('info', `[browser] ${a.handle} ${v.kind} ${auto ? 'sent (approvals off)' : 'approved and sent'} (${client})`);
      if (v.kind === 'post' && tab.site !== 'youtube') {
        // Leaving the page while the upload is still going loses the post (seen on Threads and Facebook), so the hub stays here first.
        const t0 = Date.now();
        const hold = POST_SETTLE_S[tab.site];
        tab.settleUntil = t0 + hold * 1000;
        await sleep(hold * 1000);
        // A fixed wait was not enough: a slow Facebook upload ("Reel processing") was lost when the run moved on.
        // Keep waiting while the page still says it is uploading, up to UPLOAD_HOLD_MS in all.
        let still = false;
        let pressedDone = false;
        while (UPLOAD_WATCH.has(tab.site) && Date.now() - t0 < UPLOAD_HOLD_MS) {
          const now = await read(tab, store.findAccount(a.id)).catch(() => null);
          if (now && !pressedDone && (await fbProcessingDone(tab, now.text).catch(() => false))) {
            pressedDone = true;
            deps.log('info', `[browser] ${a.handle} pressed Done on Facebook's "Reel processing" box`);
            note += `Facebook said "Reel processing: once it finishes, it will be published", and the hub pressed Done on that box (the reels left with it open never went live). Facebook finishes it on its own now; look for it in Content or on the Page in a few minutes. `;
            break;
          }
          still = !!now && UPLOADING.test(now.text);
          if (!still) break;
          tab.settleUntil = Date.now() + 20_000;
          await sleep(10_000);
        }
        const waited = Math.round((Date.now() - t0) / 1000);
        if (still) {
          tab.settleUntil = Date.now() + 120_000;
          deps.log('warn', `[browser] ${a.handle} ${SITES[tab.site].label} post still uploading after ${waited}s`);
          note += `The page still says it is uploading after ${waited}s. Do not leave this page or close it yet: browser_wait here (40s at a time) until the upload is gone, then check the post is up. `;
        } else if (waited > hold + 5) deps.log('info', `[browser] ${a.handle} ${SITES[tab.site].label} upload finished after ${waited}s`);
        note += `Stayed on the page ${waited}s so it could finish going up. Sending it used one of today's post slots; it is not proof the post exists. Check now that it is really up (the profile, or the Published list): if it is, mark_posted (a reel) or log_posts with its link. If it is still uploading in the listing below, browser_wait and look again. If it never shows up, post_failed with platform "${tab.site}" gives the slot back for one more try. `;
      }
    }
    return { ok: true, text: `${note}${aiNote}Clicked [${ref}] "${before}".\n${(await read(tab, store.findAccount(a.id))).text}` };
  }));
}

/** The page's language (the html lang), for the English-only gate in inputBlock ('' when it cannot be read). */
const pageLang = (tab: Tab): Promise<string> => inPage<string>(tab, `document.documentElement.lang || ''`).catch(() => '');

/**
 * What has the keyboard focus when it is a control (a button, a link, a checkbox, a menu item) rather than a text box,
 * a video or the page itself (null then). With blur, the control lets go of the focus. Unknown when the page could
 * not be asked.
 */
function focusedControl(tab: Tab, blur = false): Promise<{ name: string; kind: string } | null> {
  return inPage<{ name: string; kind: string } | null>(
    tab,
    `(() => {
      let e = document.activeElement;
      while (e && e.shadowRoot && e.shadowRoot.activeElement) e = e.shadowRoot.activeElement;
      if (!e || e === document.body || e === document.documentElement) return null;
      const tag = e.tagName.toLowerCase();
      const type = String(e.type || '').toLowerCase();
      const role = String(e.getAttribute('role') || '').toLowerCase();
      if (e.isContentEditable || tag === 'textarea' || tag === 'video' || tag === 'audio' || /^(textbox|searchbox|combobox)$/.test(role)) return null;
      if (tag === 'input' && !/^(button|submit|reset|checkbox|radio|image|file|color)$/.test(type)) return null;
      const name = String(e.getAttribute('aria-label') || e.innerText || e.value || e.getAttribute('title') || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
      const kind = role || (tag === 'a' ? 'link' : tag === 'input' ? type : tag);
      if (${blur ? 'true' : 'false'} && typeof e.blur === 'function') e.blur();
      return { name, kind };
    })()`,
  ).catch(() => ({ name: '', kind: 'unknown' }));
}

/** Enter on a focused button or link presses it, which would skip every check a click goes through: refused. */
const CONTROL_ENTER = (c: { name: string; kind: string }): string =>
  c.kind === 'unknown'
    ? 'Could not tell what has the keyboard focus, so Enter was not pressed. browser_snapshot, then browser_click what you want to press, or click into the text box and type there.'
    : `The keyboard focus is on ${c.name ? `"${c.name}"` : 'a control'} (${c.kind}), not a text box: Enter would press it, outside the hub's checks. Nothing was pressed. To press it, browser_click it by its number from browser_snapshot.`;

async function submitWithEnter(tab: Tab, a: IgAccount, client: string): Promise<Outcome | null> {
  const ctl = await focusedControl(tab);
  if (ctl) return { ok: false, text: CONTROL_ENTER(ctl) };
  if (tab.site === 'reddit') return { ok: false, text: 'Reddit is read only here.' };
  // Content Rewards: Enter sends a link or a search, nothing that needs an approval.
  if (tab.site === 'rewards') {
    await pressKey(tab, 'Enter');
    return null;
  }
  const f = await inPage<Focus>(tab, 'window.__mk.focus()');
  let v = classifyEnter(f, tab.site);
  // YouTube Studio: Enter only adds a line or a tag, except in a reply box.
  if (tab.site === 'youtube') v = v.kind === 'comment' ? { kind: 'other', action: 'Post this reply on YouTube', text: v.text } : { kind: 'free' };
  if (v.kind === 'free') {
    await pressKey(tab, 'Enter');
    return null;
  }
  if (v.kind === 'never') {
    deps.log('info', `[browser] ${a.handle} Enter refused on ${tab.site}: ${(v.why ?? '').slice(0, 90)} (${client})`);
    return { ok: false, text: v.why ?? 'That is for the user to send, not an AI.' };
  }
  const r = await approve(tab, a, v, f.postUrl || f.url || '', client, threadKey(f.thread, f.postUrl, f.url));
  if ('ok' in r) return r;
  const now = await inPage<Focus>(tab, 'window.__mk.focus()');
  if (!now.editable || now.value !== f.value) return { ok: false, text: 'The text changed after the user approved it, so nothing was sent. Ask for approval again.' };
  await pressKey(tab, 'Enter');
  approvals.consume(r.id);
  if (v.kind === 'comment' && tab.site !== 'youtube') store.recordAction(a.handle, f.postUrl || f.url || '', 'comment', { creator: f.creator || undefined, note: v.text, thread: f.thread }, tab.site);
  if (v.kind === 'comment') kryptCommented(a.id, tab.site, f);
  if (v.kind === 'message' && tab.site !== 'youtube') store.recordAction(a.handle, f.postUrl || f.url || '', 'message', { creator: f.creator || undefined, note: v.text, thread: f.thread }, tab.site);
  noteSent(textKindOf(v, tab.site), v.text);
  noteDcPointer(a, tab.site, v, f.url || '');
  deps.log('info', `[browser] ${a.handle} ${v.kind} ${r.auto ? 'sent (approvals off)' : 'approved and sent'} (${client})`);
  return null;
}

export function toolType(handle: string | undefined, ref: number, text: string, opts: { clear?: boolean; submit?: boolean }, client: string, site: BrowserSite = 'instagram'): Promise<Outcome> {
  return once(callKey('type', handle ?? '', site, ref, text, !!opts.clear, !!opts.submit), () => withTab(handle, site, async (tab, a) => {
    const t = await inPage<Target>(tab, `window.__mk.target(${ref})`);
    if (t.gone) return { ok: false, text: `[${ref}] is no longer on the page. browser_snapshot for a fresh listing.` };
    const block = await inputBlock(tab, a, t.lang);
    if (block) return { ok: false, text: block };
    if (!t.editable) return { ok: false, text: `[${ref}] "${t.name}" (${t.role}) is not a text field.` };
    if (t.type === 'password') return { ok: false, text: 'Passwords are typed by the user, never by an AI.' };
    if (t.covered) return { ok: false, text: `[${ref}] is covered by "${t.covered}".` };
    if (tab.site === 'reddit') return { ok: false, text: 'Reddit is read only here: nothing is typed there.' };
    if (tab.site === 'rewards') {
      // Post links, searches and a short note only: everything else there (profile, payout details) is the user's.
      if (!/^https?:\/\/\S+$/i.test(text.trim()) && !/link|url|search|note/i.test(`${t.name} ${t.type}`)) return { ok: false, text: 'On Content Rewards only post links, searches and a short submission note are typed by the AI; the rest there is the user\'s.' };
      await mouseClick(tab, t.x, t.y);
      await sleep(rand(250, 500));
      if (opts.clear && t.value) {
        await inPage<boolean>(tab, `window.__mk.selectAll(${ref})`);
        await pressKey(tab, 'Backspace');
      }
      await typeText(tab, text, t.tag !== 'textarea' && t.tag !== 'input');
      if (opts.submit) await pressKey(tab, 'Enter');
      await sleep(rand(500, 900));
      return { ok: true, text: `Typed into [${ref}] "${t.name}".${opts.submit ? ' Pressed Enter.' : ''}\n${(await read(tab, a)).text}` };
    }
    // A comment, reply or message that would read as machine-written is turned back before a key is pressed
    // (the same check runs again when it is sent, on whatever the box then holds).
    // X names its reply box "Post text", like the composer: it is a reply box in a "Replying to" dialog, or inline on a post's page.
    const xReply = tab.site === 'x' && /post text|post your reply/i.test(t.name) && (t.dialog || t.dialogText ? /replying to/i.test(t.dialogText) : /\/status\/\d+/.test(pathOf(t.url)));
    const search = t.type === 'search' || /search/i.test(t.name);
    let box: TextKind | null = search ? null : xReply || /comment|reply/i.test(t.name) ? 'comment' : /message/i.test(t.name) ? 'message' : null;
    // Discord names every box "Message …": in a server channel it is the account's comment there, in a DM a message.
    if (tab.site === 'discord' && box) box = /^\/channels\/@me\//i.test(pathOf(t.url)) ? 'message' : 'comment';
    // Sent with Enter from a box nothing names: judged the way Enter will judge it (classifyEnter), so a comment or
    // message in another UI language is checked before typing too.
    if (!box && !search && opts.submit) {
      const v = classifyEnter({ editable: true, name: t.name, value: text, multiline: t.tag !== 'input', dialog: t.dialog, url: t.url }, tab.site);
      if (v.kind === 'comment' || v.kind === 'message') box = v.kind;
    }
    // A retry of a call that already typed this (an AI app that gave up waiting on the first): typing it again would
    // double it in the box.
    const clear = opts.clear || (tab.site === 'youtube' && /add a title/i.test(t.name));
    const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();
    if (!clear && t.value && squash(text).length >= 8 && squash(t.value).endsWith(squash(text)))
      return { ok: false, text: `[${ref}] "${t.name}" already ends with exactly this text (an earlier call typed it), so it was not typed again. browser_snapshot to check the box; to replace what it holds, call browser_type with clear: true.` };
    let recaseNote = '';
    if (box) {
      const fresh = opts.clear || !t.value;
      const share = box === 'comment' && dcShare(a, tab.site, t.url, dcChannelOf(t.name));
      let problems = unnatural(box, tab.site, fresh ? text : `${t.value}${text}`, share);
      // Only the first letter's case is off (the recent comments all lowercase, or all capitals): the hub changes that
      // letter and types it, instead of sending the AI back for it.
      const fixed = fresh && box === 'comment' ? recased(text, problems) : null;
      if (fixed && !unnatural(box, tab.site, fixed, share).length) {
        text = fixed;
        problems = [];
        recaseNote = ' (The hub changed the case of its first letter so the recent comments do not all look alike.)';
      }
      if (problems.length) {
        deps.log('info', `[browser] ${a.handle} ${box} turned back before typing on ${tab.site}: ${problems.join('; ')} (${client})`);
        return { ok: false, text: rewriteNote(box, problems, false) };
      }
    }
    await mouseClick(tab, t.x, t.y);
    await sleep(rand(250, 500));
    // YouTube Studio's title box is pre-filled with the file name: what is typed there always replaces it (typing
    // after it made "<file name><title>" titles over the 100-character limit; `clear` above).
    if (clear && t.value) {
      // Ctrl/Cmd+A with the selectAll editing command: a synthetic key alone does not select in rich editors (TikTok, X).
      const mod = process.platform === 'darwin' ? 4 : 2;
      await cdp(tab, 'Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: mod, commands: ['selectAll'] });
      await cdp(tab, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, modifiers: mod });
      // And select the field's contents directly, for editors that ignore the shortcut.
      await inPage<boolean>(tab, `window.__mk.selectAll(${ref})`);
      await sleep(rand(80, 160));
      await pressKey(tab, 'Backspace');
      await sleep(rand(120, 260));
      // Still text left (an editor that ignored the selection)? Delete it from the end, one key at a time.
      const left = await inPage<Target>(tab, `window.__mk.target(${ref})`);
      if (!left.gone && left.value) {
        await pressKey(tab, 'End');
        for (let i = 0; i < Math.min(600, Array.from(left.value).length + 4); i++) {
          await pressKey(tab, 'Backspace');
          await sleep(rand(15, 35));
          if (i % 40 === 39) {
            const now = await inPage<Target>(tab, `window.__mk.target(${ref})`);
            if (now.gone || !now.value) break;
          }
        }
        const rest = await inPage<Target>(tab, `window.__mk.target(${ref})`);
        if (!rest.gone && rest.value) return { ok: false, text: `Could not empty [${ref}] "${t.name}"; it still holds: "${rest.value.slice(0, 120)}". Nothing was typed.` };
      }
    }
    // TikTok Studio's caption: hashtags are picked from TikTok's list as they are typed (ttTypeCaption).
    const ttCaption = tab.site === 'tiktok' && !box && !search && TT_STUDIO_PATH.test(pathOf(t.url)) && t.tag !== 'input' && /#[\p{L}\p{N}_]/u.test(text);
    let tagNote = '';
    if (ttCaption) tagNote = ttTagNote(await ttTypeCaption(tab, text));
    else await typeText(tab, text, t.tag !== 'textarea' && t.tag !== 'input');
    if (KRYPT_TAG_BOX[tab.site]?.test(t.name)) tab.caption = clear || !t.value ? text : `${t.value}${text}`;
    if (tab.site === 'instagram' && !opts.submit && /caption/i.test(t.name) && IG_CREATE.test(t.dialog) && /#[\p{L}\p{N}_]+$/u.test(text)) {
      await sleep(rand(200, 450));
      await strike(tab, ' ');
    }
    await sleep(rand(300, 600));
    let note = `Typed into [${ref}] "${t.name}".${recaseNote}${tagNote}`;
    if (opts.submit) {
      const stop = await submitWithEnter(tab, a, client);
      if (stop) return stop;
      note += ' Pressed Enter.';
      await sleep(rand(700, 1100));
    }
    return { ok: true, text: `${note}\n${(await read(tab, store.findAccount(a.id))).text}` };
  }));
}

export function toolPress(handle: string | undefined, key: string, client: string, site: BrowserSite = 'instagram'): Promise<Outcome> {
  return once(callKey('press', handle ?? '', site, key), () => withTab(handle, site, async (tab, a) => {
    if (!KEYS[key]) return { ok: false, text: `Unknown key "${key}". Keys: ${KEY_NAMES.join(', ')}.` };
    // Enter and Space send and press things: the page's language counts for those (the checks read English labels).
    const acts = key === 'Enter' || key === 'Space';
    if (key !== 'Escape') {
      const block = await inputBlock(tab, a, acts ? await pageLang(tab) : '');
      if (block) return { ok: false, text: block };
    }
    if (tab.site === 'discord' && (key === 'ArrowUp' || key === 'Backspace')) {
      const f = await inPage<Focus>(tab, 'window.__mk.focus()').catch(() => null);
      if (key === 'ArrowUp' && f?.editable && !f.value?.trim()) return { ok: false, text: 'Not pressed: on Discord the Up arrow in an empty message box opens the last message the account sent for editing. browser_scroll moves the chat.' };
      if (key === 'Backspace' && !f?.editable) return { ok: false, text: 'Not pressed: on Discord, Backspace with a message selected asks to delete it. Backspace only inside a box you are typing in.' };
    }
    let note = '';
    if (key === 'Enter') {
      const stop = await submitWithEnter(tab, a, client);
      if (stop) return stop;
    } else {
      if (key === 'Space') {
        // Space on a focused button presses it (a Like clicked a moment ago would be taken back, a focused Follow or Post
        // pressed outside every check). The button lets go of the focus first, so Space goes to the page (pause, scroll).
        // A tick box is the one control Space is for (it ticks it, nothing is sent): on Content Rewards, whose
        // Submit clip dialog has one to accept before Submit works, the focus stays on it.
        const tick = tab.site === 'rewards' ? await focusedControl(tab) : null;
        const isTick = !!tick && /^(checkbox|radio|switch)$/.test(tick.kind) && !RW_NEVER.test(tick.name);
        const ctl = isTick ? null : await focusedControl(tab, true);
        if (isTick && tick) note = ` (on the tick box${tick.name ? ` "${tick.name.slice(0, 50)}"` : ''})`;
        if (ctl?.kind === 'unknown') return { ok: false, text: 'Could not tell what has the keyboard focus, so Space was not pressed. browser_scroll scrolls; browser_click presses a button.' };
        if (ctl) note = ` (the focus was on ${ctl.name ? `"${ctl.name}"` : 'a control'}; it was let go first, so Space went to the page and did not press it)`;
      }
      await pressKey(tab, key);
      if (/^(PageUp|PageDown|ArrowUp|ArrowDown|Space|Home|End)$/.test(key)) tab.lastMove = Date.now();
    }
    await sleep(rand(500, 900));
    return { ok: true, text: `Pressed ${key}${note}.\n${(await read(tab, store.findAccount(a.id))).text}` };
  }));
}

export function toolScroll(handle: string | undefined, direction: 'up' | 'down', amount: 'small' | 'page' | 'big' = 'page', site: BrowserSite = 'instagram'): Promise<Outcome> {
  return withTab(handle, site, async (tab, a) => {
    const h = tab.vh;
    const px = { small: h * 0.35, page: h * 0.8, big: h * 2.2 }[amount] * rand(0.9, 1.1);
    await wheel(tab, direction === 'down' ? px : -px);
    tab.lastMove = Date.now();
    await sleep(rand(600, 1000));
    return { ok: true, text: `Scrolled ${direction}.\n${(await read(tab, a)).text}` };
  });
}

/** Discord message ids are numbers too long for a JS number: the longer one, or the later in order, is the newer. */
export const dcNewer = (a: string, b: string): boolean => a.length > b.length || (a.length === b.length && a > b);

/**
 * Discord: go to a channel the way a person does and hand back its messages as data (oldest first), for pulling
 * picks, calls or deals out of it. `back` scrolls up that many screens first, for more than the latest screenful.
 * Reading only: nothing is pressed in the channel and nothing is counted.
 */
export async function dcRead(handle: string | undefined, url: string, back = 0): Promise<Outcome & { rows: DcMsg[]; channel: string; server: string }> {
  const seen = new Map<string, DcMsg>();
  let channel = '';
  let server = '';
  let here = false;
  try {
    const cur = tabOf(account(handle).id, 'discord');
    here = !!cur && isOpen(cur) && samePage(await cur.s.url().catch(() => ''), url);
  } catch {
    /* no such account, or no tab yet: withTab says so or opens one */
  }
  const out = await withTab(
    handle,
    'discord',
    async (tab, a) => {
      const r = await read(tab, a);
      if (SITES.discord.gated(r.snap.url)) return { ok: false, text: 'Discord is on a sign-in or security page: the user handles it, then try again.' };
      if (r.snap.captcha || r.snap.limit) return { ok: false, text: r.text };
      if (!samePage(r.snap.url, url)) return { ok: false, text: `Could not get to ${url}: the tab is on ${r.snap.url}. The account has to be in that server and able to see the channel (a role, a rules screen or a paid tier can hide it). browser_snapshot with site "discord" shows what is there.` };
      const take = async (): Promise<void> => {
        for (const m of await inPage<DcMsg[]>(tab, 'window.__mk.dcFeed(150)').catch(() => [] as DcMsg[])) if (m?.id) seen.set(m.id, m);
      };
      await sleep(rand(1200, 2600));
      await take();
      for (let i = 0; i < Math.max(0, Math.min(8, Math.round(back))); i++) {
        await wheel(tab, -tab.vh * rand(1.5, 2.1));
        tab.lastMove = Date.now();
        await sleep(rand(1400, 2800));
        await take();
      }
      // The tab's title is "Discord | #channel | Server"; a channel the account may write in also names it on its box.
      const tm = /\|\s*#?([^|]+?)\s*\|\s*([^|]+?)\s*$/.exec(await inPage<string>(tab, 'document.title').catch(() => ''));
      channel = (tm?.[1] ?? dcChannelOf(/Message\s+(#\S+)/.exec(r.text)?.[1]) ?? '').trim();
      server = r.snap.dc?.name || (tm?.[2] ?? '').trim();
      return { ok: true, text: '' };
    },
    here ? undefined : url,
  );
  const rows = [...seen.values()].sort((x, y) => (x.id === y.id ? 0 : dcNewer(x.id, y.id) ? 1 : -1));
  return { ...out, rows, channel, server };
}

/** A Reddit post as reddit_read read it. */
export interface RdPost {
  id: string;
  sub: string;
  title: string;
  link: string;
  score: number;
  comments: number;
  at: number;
  nsfw: boolean;
  self: boolean;
  pinned: boolean;
  text?: string;
}

/**
 * Reddit pages are read two ways, in the tab itself: Reddit's own JSON for the page on screen (same origin, the tab's
 * own cookies; steady across redesigns), else the page's post elements (shreddit-post). www.reddit.com: old.reddit
 * now sends signed-out visitors to its login page (seen 2026-12-13).
 */
const RD_LIST_JS = (sub: string, sort: string, time: string): string => `(async () => {
  // Reddit's first visit passes a short check page (js_challenge) before the posts show: wait for them.
  for (let i = 0; i < 24 && !document.querySelector('shreddit-post'); i++) await new Promise((r) => setTimeout(r, 500));
  const out = { rows: [], url: location.href, blocked: false, login: false, gone: false, how: '' };
  const body = ((document.body && document.body.innerText) || '').slice(0, 4000);
  out.blocked = /whoa there|blocked by network security|you've been blocked|too many requests/i.test(body);
  out.login = /\\/login/.test(location.pathname);
  out.gone = /community (?:has been banned|is private|not found)|there doesn't seem to be anything here|doesn't have any posts yet/i.test(body);
  try {
    const r = await fetch(${JSON.stringify(`/r/${sub}/${sort}.json?limit=40&raw_json=1${sort === 'top' ? `&t=${time}` : ''}`)}, { credentials: 'include' });
    if (r.ok) {
      const j = await r.json();
      out.rows = ((j && j.data && j.data.children) || []).map((c) => c.data).map((d) => ({
        id: d.name, sub: d.subreddit, title: d.title || '', link: d.permalink || '', score: d.score || 0, comments: d.num_comments || 0,
        at: (d.created_utc || 0) * 1000, nsfw: !!d.over_18, self: !!d.is_self, pinned: !!(d.stickied || d.pinned || d.promoted), text: d.selftext || '' }));
      out.how = 'json';
    }
  } catch (e) {}
  if (!out.rows.length) {
    out.rows = [...document.querySelectorAll('shreddit-post')].map((p) => {
      const g = (k) => p.getAttribute(k) || '';
      return { id: g('id') || g('name'), sub: g('subreddit-name') || g('subreddit-prefixed-name').replace(/^r\\//, ''), title: g('post-title'), link: g('permalink'),
        score: Number(g('score')) || 0, comments: Number(g('comment-count')) || 0, at: Date.parse(g('created-timestamp')) || 0,
        nsfw: p.hasAttribute('nsfw') || p.hasAttribute('is-nsfw') || g('nsfw') === 'true', self: g('post-type') === 'text' || g('post-type') === 'self',
        pinned: p.hasAttribute('stickied') || p.hasAttribute('promoted') || g('is-promoted') === 'true' };
    }).filter((p) => p.id);
    out.how = out.rows.length ? 'page' : '';
  }
  return out;
})()`;
const RD_POST_JS = `(async () => {
  for (let i = 0; i < 24 && !document.querySelector('shreddit-post'); i++) await new Promise((r) => setTimeout(r, 500));
  const id = (location.pathname.match(/\\/comments\\/([a-z0-9]+)/i) || [])[1] || '';
  try {
    const r = await fetch('/comments/' + id + '.json?limit=1&raw_json=1', { credentials: 'include' });
    if (r.ok) {
      const d = (await r.json())[0].data.children[0].data;
      const t = (d.selftext || '').trim();
      return { id: d.name, text: t, removed: !t || /^\\[(removed|deleted)\\]$/i.test(t), title: d.title || '', sub: d.subreddit || '', score: d.score || 0, comments: d.num_comments || 0, nsfw: !!d.over_18, self: !!d.is_self };
    }
  } catch (e) {}
  const p = document.querySelector('shreddit-post');
  const md = p && (p.querySelector('[slot="text-body"]') || p.querySelector('[property="schema:articleBody"]') || p.querySelector('.md'));
  const t = md ? md.innerText.trim() : '';
  const g = (k) => (p && p.getAttribute(k)) || '';
  return { id: g('id') || 't3_' + id, text: t, removed: !t || /^\\[(removed|deleted)\\]$/i.test(t), title: g('post-title'), sub: g('subreddit-name'), score: Number(g('score')) || 0, comments: Number(g('comment-count')) || 0, nsfw: !!(p && p.hasAttribute('nsfw')), self: true };
})()`;

/**
 * Reddit (2026-12-13): read a community's top posts, then the text of the best few, in the account's own Chrome
 * profile. No Reddit account needed: public posts read signed out (the user, 2026-12-13). Read only: nothing is
 * clicked, voted or typed. Paced like a person reading: a pause on the list, a pause on each post.
 */
export async function rdRead(handle: string | undefined, sub: string, o: { sort: 'top' | 'hot'; time: string; take: number; skip: (p: RdPost) => boolean; post?: string }): Promise<Outcome & { posts: RdPost[]; seen: number }> {
  const posts: RdPost[] = [];
  let seen = 0;
  type Post = { id: string; text: string; removed: boolean; title: string; sub: string; score: number; comments: number; nsfw: boolean; self: boolean };
  const list = o.post ? o.post : `https://www.reddit.com/r/${encodeURIComponent(sub)}/${o.sort}/${o.sort === 'top' ? `?t=${o.time}` : ''}`;
  const out = await withTab(
    handle,
    'reddit',
    async (tab) => {
      await sleep(rand(1500, 3000));
      if (o.post) {
        const p = await inPage<Post>(tab, RD_POST_JS).catch(() => null);
        if (!p || p.removed) return { ok: false, text: `No post text could be read at ${o.post} (a link or picture post, removed, or not loaded).` };
        posts.push({ id: p.id, sub: p.sub || sub, title: p.title, link: o.post, score: p.score, comments: p.comments, at: 0, nsfw: p.nsfw, self: true, pinned: false, text: p.text });
        return { ok: true, text: '' };
      }
      const l = await inPage<{ rows: RdPost[]; url: string; blocked: boolean; login: boolean; gone: boolean; how: string }>(tab, RD_LIST_JS(sub, o.sort, o.time));
      if (l.blocked) return { ok: false, text: 'Reddit refused the page (its "blocked" or "too many requests" screen). Try again later, or another community.' };
      if (l.gone) return { ok: false, text: `r/${sub} has nothing to read (banned, private or misspelled).` };
      if (!l.rows.length) return { ok: false, text: `No posts could be read on ${l.url}.${l.login ? ' Reddit sent the tab to its login page; try again later or another community (public posts need no account).' : ''}` };
      seen = l.rows.length;
      const pick = l.rows.filter((p) => p.self && !p.pinned && !o.skip(p)).slice(0, o.take);
      for (const p of pick) {
        await sleep(rand(3500, 8000));
        await tab.s.load(`https://www.reddit.com${p.link}`);
        await sleep(rand(2500, 5500));
        const got = await inPage<Post>(tab, RD_POST_JS).catch(() => null);
        const text = got && !got.removed ? got.text : p.text?.trim();
        if (text && !/^\[(removed|deleted)\]$/i.test(text)) posts.push({ ...p, text });
      }
      return { ok: true, text: '' };
    },
    list,
  );
  return { ...out, posts, seen };
}

const POST_URL = /instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels)\/[A-Za-z0-9_-]+/;

/** Stay on the page (watching a reel is waiting). Long waits are how a human-paced session looks. */
export function toolWait(handle: string | undefined, seconds: number, site: BrowserSite = 'instagram', afterAction = false): Promise<Outcome> {
  return withTab(handle, site, async (tab, a) => {
    // After an action whose listing the AI never got (then_wait): changes against the page it saw before that action
    // (token plan C6, 2026-12-18: 253 of 863 waits could have been short). Another page, or most of it changed: the
    // whole page, as shorten() decides. The limits line and run clock show again only if they moved since then.
    if (afterAction) {
      const pre = beforeCall.get(tab);
      if (pre?.shown) {
        shown.set(tab, pre.shown);
        tab.quotaKey = pre.quotaKey;
        tab.clockAt = pre.clockAt;
      } else {
        wholeNext.add(tab);
        tab.quotaKey = undefined;
        tab.clockAt = undefined;
      }
    }
    const s = Math.max(1, Math.min(40, seconds));
    // While reading or watching, a hand now and then shifts the mouse a little (Instagram, Threads).
    const shift = WALK_SITES.has(tab.site) && s >= 6 && Math.random() < 0.3 ? rand(0.25, 0.7) * s * 1000 : 0;
    if (shift) {
      await sleep(shift);
      await mouseOverContent(tab, true).catch(() => {});
    }
    await sleep(Math.max(0, s * 1000 - shift));
    let { snap, text } = await read(tab, a);
    if (await fbProcessingDone(tab, text).catch(() => false)) {
      deps.log('info', `[browser] ${a.handle} pressed Done on Facebook's "Reel processing" box (while waiting)`);
      ({ snap, text } = await read(tab, a));
    }
    // Waiting on a post that is still going up: keep the tab held while it uploads, free it once it is done.
    if ((tab.settleUntil ?? 0) > Date.now() && UPLOAD_WATCH.has(tab.site)) tab.settleUntil = UPLOADING.test(text) ? Date.now() + 60_000 : 0;
    if (s >= 3 && ((tab.site === 'instagram' && POST_URL.test(snap.url)) || (tab.site === 'x' && X_POST_URL.test(snap.url)) || (tab.site === 'tiktok' && TT_VIDEO_URL.test(snap.url)) || (tab.site === 'facebook' && FB_POST_URL.test(snap.url)) || (tab.site === 'threads' && TH_POST_URL.test(snap.url)) || (tab.site === 'pinterest' && PIN_URL.test(snap.url)))) store.recordAction(a.handle, snap.url, 'watch', {}, tab.site);
    return { ok: true, text: `Waited ${s}s.\n${text}` };
  });
}

/** Close the tabs/windows Marketo opened for an account (one site, or all). Only Marketo's own tabs: the user's other tabs are never touched. */
export function toolClose(handle?: string, site?: BrowserSite): Outcome {
  let a: IgAccount;
  try {
    a = account(handle);
  } catch (e) {
    return { ok: false, text: (e as Error).message };
  }
  const busy = [...tabsOf(a.id)].filter(([, t]) => (!site || t.site === site) && isOpen(t) && (t.settleUntil ?? 0) > Date.now()).map(([, t]) => t);
  if (busy.length) return { ok: false, text: `A post is still going up on ${busy.map((t) => SITES[t.site].label).join(', ')}: closing the tab now can lose it. Wait ${Math.ceil((Math.max(...busy.map((t) => t.settleUntil ?? 0)) - Date.now()) / 1000)}s, check the post is up, then close.` };
  const open = [...tabsOf(a.id)].filter(([, t]) => (!site || t.site === site) && isOpen(t)).map(([, t]) => SITES[t.site].label);
  closeTab(a.id, site);
  // Done with YouTube: another account's channel can switch in this Chrome profile right away.
  if (!site || site === 'youtube') for (const [id, last] of ytLast) if (last.accountId === a.id) ytLast.delete(id);
  void broadcast();
  return { ok: true, text: open.length ? `Closed ${open.join(', ')} for ${a.handle}.` : `No Marketo tabs were open for ${a.handle}${site ? ` on ${SITES[site].label}` : ''}.` };
}

/** Close every tab Marketo opened, for every account (the end of an autopilot run). */
export function closeRunTabs(): number {
  let n = 0;
  const now = Date.now();
  for (const a of store.get().igAccounts)
    for (const [, t] of tabsOf(a.id)) {
      if (!isOpen(t)) continue;
      // A post still going up stays open: closing it now can lose the upload.
      if ((t.settleUntil ?? 0) > now || ytUploading(t)) continue;
      closeIt(t);
      n++;
    }
  void broadcast();
  return n;
}

export function toolBack(handle?: string, site: BrowserSite = 'instagram'): Promise<Outcome> {
  return withTab(handle, site, async (tab, a) => {
    if ((tab.settleUntil ?? 0) > Date.now()) return { ok: false, text: `A post is still going up in this ${SITES[site].label} tab: going back now can lose it. browser_wait and look again until the upload is gone.` };
    if (!(await tab.s.back())) return { ok: false, text: 'There is no page to go back to.' };
    await sleep(rand(1000, 1500));
    return { ok: true, text: `Went back.\n${(await read(tab, a)).text}` };
  });
}

export function toolScreenshot(handle?: string, site: BrowserSite = 'instagram'): Promise<Outcome> {
  return withTab(handle, site, async (tab, a) => {
    const shot = await cdp<{ data: string }>(tab, 'Page.captureScreenshot', { format: 'jpeg', quality: 60 });
    return { ok: true, text: `Screenshot of the ${tab.s.place} for ${a.handle} (${await tab.s.url()}). To click, use the numbers from browser_snapshot, not pixel positions.`, images: [{ data: shot.data, mimeType: 'image/jpeg' }] };
  });
}

async function filePickers(tab: Tab, selector: string): Promise<number[]> {
  const doc = await cdp<{ root: { nodeId: number } }>(tab, 'DOM.getDocument', { depth: 0 });
  return (await cdp<{ nodeIds: number[] }>(tab, 'DOM.querySelectorAll', { nodeId: doc.root.nodeId, selector })).nodeIds;
}

const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

/**
 * Put an image (a profile photo, a cover, a Pin image) into the page's open image picker.
 * Only image files from Marketo's own folders: the render folder, the app's data and the app itself.
 */
export function toolAttachImage(handle: string | undefined, file: string, site: Site = 'instagram', ref?: number): Promise<Outcome> {
  return once(callKey('attachImage', handle ?? '', site, file, ref ?? 0), () => withTab(handle, site, async (tab, a) => {
    const full = path.resolve(file);
    const roots = [store.get().settings.outputDir, app.getPath('userData'), instance.ROOT, app.getAppPath()].filter(Boolean).map((r) => path.resolve(r).toLowerCase() + path.sep);
    if (!IMAGE_EXT.test(full)) return { ok: false, text: 'Only .png, .jpg or .webp images can be attached.' };
    if (!roots.some((r) => full.toLowerCase().startsWith(r))) return { ok: false, text: `Only images inside Marketo's render folder (${store.get().settings.outputDir}) or its own folders can be attached. Save the image there first.` };
    let st: fs.Stats;
    try {
      st = fs.statSync(full);
    } catch {
      return { ok: false, text: `No file at ${full}.` };
    }
    if (!st.isFile() || st.size > 15 * 1024 * 1024) return { ok: false, text: 'That is not an image file under 15 MB.' };
    const block = await inputBlock(tab, a, await pageLang(tab));
    if (block) return { ok: false, text: block };
    // A picture on TikTok Studio's upload page is the video's cover: the hub sets it through "Edit cover" itself.
    if (tab.site === 'tiktok' && /^\/tiktokstudio\/upload/i.test(pathOf(await tab.s.url()))) {
      const note = await ttCover(tab, full);
      return { ok: /set the reel/.test(note), text: `${note}\n${(await read(tab, a)).text}` };
    }
    let found: number[] = [];
    if (ref !== undefined) {
      const ok = await inPage<boolean>(tab, `window.__mk.markFile(${Math.floor(ref)})`).catch(() => false);
      if (!ok) return { ok: false, text: `No single image picker belongs to [${ref}]. Take a browser_snapshot and pass the number of the "Add photo" / "Upload" button, or leave ref out.` };
      found = await filePickers(tab, 'input[type=file][data-mk-pick]').catch(() => []);
    }
    // Without a button to go by, only a picker that can't be mistaken: the open dialog's, or the page's only one.
    // (A page can hold several: a profile page has the post composer's photo picker next to the cover's.)
    if (!found.length && ref === undefined) {
      for (const sel of ['[role=dialog] input[type=file]', 'input[type=file]']) {
        const all = await filePickers(tab, sel).catch(() => []);
        if (all.length > 1) return { ok: false, text: `The page has ${all.length} file pickers, so it is not clear which one this image is for. Pass ref: the number of the button it belongs to (e.g. "Add cover photo" or "Add profile picture"), from a fresh browser_snapshot.` };
        if (all.length === 1) {
          found = all;
          break;
        }
      }
    }
    if (!found.length) return { ok: false, text: 'There is no image picker on the page. Open the photo / cover / image upload first (for example "Edit profile picture"), or pass ref with the number of the upload button, then call this again.' };
    try {
      await cdp(tab, 'DOM.setFileInputFiles', { nodeId: found[found.length - 1], files: [full] });
    } catch (e) {
      if (tab.s.kind === 'chrome' && /not allowed/i.test((e as Error).message)) return { ok: false, text: 'Chrome refused to attach the file. The user turns on "Allow access to file URLs" for the Krypt Marketo extension (chrome://extensions > Krypt Marketo > Details), then try again.' };
      throw e;
    }
    await sleep(rand(1500, 2500));
    return { ok: true, text: `Attached ${path.basename(full)}. Crop or position it if the page asks, then confirm it (Done / Save; profile changes always ask the user).\n${(await read(tab, a)).text}` };
  }));
}

/** A file picker's accept list and whether it takes several files (read in the page; the last one matching, like the attach itself). */
async function pickerInfo(tab: Tab, selector: string): Promise<{ accept: string; multiple: boolean } | null> {
  return inPage<{ accept: string; multiple: boolean } | null>(
    tab,
    `(() => { const all = document.querySelectorAll(${JSON.stringify(selector)}); const el = all[all.length - 1]; return el ? { accept: el.getAttribute('accept') || '', multiple: !!el.multiple } : null; })()`,
  ).catch(() => null);
}
const takesImages = (accept: string): boolean => !accept.trim() || /image|\.jpe?g|\.png|\.webp|\*\/\*/i.test(accept);

/** Meta Business Suite's post composer (photos and text; Reels have their own). */
const FB_POST_COMPOSER = 'https://business.facebook.com/latest/composer';
/** A button that opens an upload, by its name (the only kind the hub presses for the AI when attaching). */
const UPLOAD_BUTTON = /photo|image|picture|media|upload|attach|add file|select file|gallery/i;

/**
 * Put a reel's slides (2-10 pictures) into a platform's composer as one photo post: an Instagram carousel, a TikTok
 * photo post, a multi-photo post on Threads, Facebook or X. The final Post / Share is the AI's click, counted and
 * spaced like any other post. ref = the upload button to use when the page's own picker can't be told.
 */
export function toolAttachSlides(handle: string | undefined, files: string[], label: string, site: Site, ref?: number): Promise<Outcome> {
  return once(callKey('attachSlides', handle ?? '', site, files, label, ref ?? 0), () => withTab(handle, site, async (tab, a) => {
    const def = SLIDE_SITES[site];
    const L = SITES[site].label;
    tab.caption = undefined;
    if (!def) return { ok: false, text: `${L} takes no photo slideshow from the hub. Post the reel's video there instead (render_reel, then browser_attach_reel).` };
    const roots = [store.get().settings.outputDir, app.getPath('userData'), instance.ROOT, app.getAppPath()].filter(Boolean).map((r) => path.resolve(r).toLowerCase() + path.sep);
    const full = files.map((f) => path.resolve(f));
    for (const f of full) {
      if (!IMAGE_EXT.test(f) || !roots.some((r) => f.toLowerCase().startsWith(r))) return { ok: false, text: `Only pictures inside Marketo's render folder can be attached (${f} is not). render_slides saves them there.` };
      if (!fs.existsSync(f)) return { ok: false, text: `A slide is missing on disk (${f}). render_slides again, then attach.` };
    }
    let block = await inputBlock(tab, a, await pageLang(tab));
    if (block) return { ok: false, text: block };
    checkAllowed(a, 'posts', 'posting', site);
    const refused = (e: unknown): Outcome | null => (tab.s.kind === 'chrome' && /not allowed/i.test((e as Error).message) ? { ok: false, text: FILE_ACCESS.replace('the reel', 'the slides') } : null);
    let sel = '';
    let found: number[] = [];
    let chosen = false;
    /** Press an upload button with a real click and hand the file dialog it opens the slides. */
    const viaButton = async (n: number): Promise<Outcome | null> => {
      const t = await inPage<Target>(tab, `window.__mk.target(${n})`).catch(() => null);
      if (!t || t.gone) return { ok: false, text: `[${n}] is no longer on the page. browser_snapshot for a fresh listing, then pass the number of the photo upload button.` };
      if (t.covered) return { ok: false, text: `[${n}] "${t.name}" is covered by "${t.covered}". Close what is on top of it (Escape often does), then call this again.` };
      if (verdictOn(tab.site, t, a).kind !== 'free' || !UPLOAD_BUTTON.test(t.name)) return { ok: false, text: `[${n}] "${t.name}" is not a photo upload button. Pass the number of the button that adds photos ("Add photo", "Upload", "Select from computer"), from a fresh browser_snapshot.` };
      try {
        chosen = await tab.s.chooseFiles(() => mouseClick(tab, t.x, t.y), full);
      } catch (e) {
        const r = refused(e);
        if (r) return r;
        throw e;
      }
      return chosen ? null : { ok: false, text: `Pressing "${t.name}" opened no file chooser. Take a browser_snapshot (site "${site}") to see what it opened instead.\n${(await read(tab, a)).text}` };
    };
    const wait = async (selectors: string[], tries: number): Promise<void> => {
      for (let i = 0; i < tries && !found.length; i++) {
        for (const s of selectors) {
          found = await filePickers(tab, s).catch(() => []);
          if (found.length) {
            sel = s;
            break;
          }
        }
        if (!found.length) await sleep(1100);
      }
    };

    if (ref !== undefined) {
      // The upload button the AI points at: its own picker when it has one, else the file dialog it opens.
      const n = Math.floor(ref);
      if (await inPage<boolean>(tab, `window.__mk.markFile(${n})`).catch(() => false)) await wait(['input[type=file][data-mk-pick]'], 1);
      if (!found.length) {
        const bad = await viaButton(n);
        if (bad) return bad;
      }
    } else if (site === 'x') {
      if (!/^\/compose\/post/.test(pathOf(await tab.s.url()))) await tab.s.load(X_COMPOSE);
      await wait(['[role=dialog] input[data-testid=fileInput]'], 4);
      if (!found.length) await wait(['input[data-testid=fileInput]'], 4);
    } else if (site === 'tiktok') {
      if (!TT_STUDIO_PATH.test(pathOf(await tab.s.url()))) await ttOpenUpload(tab, a);
      await wait(['input[type=file][accept*="image"]', 'input[type=file]'], 10);
    } else if (site === 'threads') {
      const now = await tab.s.url();
      const intent = /^\/intent\/post/i.test(pathOf(now));
      // The composer opens from the side bar's Create, the way a person starts a thread (never its link).
      if (!intent && !(await dialogPickers(tab)).length) await thOpenComposer(tab, a);
      await wait(['[role=dialog] input[type=file]'], 8);
      if (!found.length && intent) await wait(['input[type=file]'], 2);
    } else if (site === 'facebook') {
      const now = await tab.s.url();
      if (!(/^business\./i.test(hostOf(now)) && /^\/latest\/composer/i.test(pathOf(now)))) await tab.s.load(FB_POST_COMPOSER);
      // Business Suite keeps no file input in the page: its "Add photo" button makes one and opens the system dialog.
      await wait(['input[type=file][accept*="image"]'], 3);
      if (!found.length) {
        let opener = 0;
        for (let i = 0; i < 8 && !opener; i++) {
          opener = await inPage<number>(tab, `window.__mk.byName(${JSON.stringify('^add photos?(\\s*(/|or|and)\\s*videos?)?$|^photo(s)?(\\s*/\\s*video)?$')})`).catch(() => 0);
          if (!opener) await sleep(1100);
        }
        if (opener) {
          const bad = await viaButton(opener);
          if (bad) return bad;
        }
      }
    } else {
      // Instagram: the Create dialog's own picker; the hub opens the dialog from the side bar's Create when it is not open.
      await wait(['[role=dialog] input[type=file]', 'input[type=file]'], 2);
      if (!found.length && (await igOpenCreate(tab, a))) await wait(['[role=dialog] input[type=file]', 'input[type=file]'], 2);
    }
    await read(tab, a);
    block = await inputBlock(tab, a, await pageLang(tab));
    if (block) return { ok: false, text: block };

    if (!found.length && !chosen) {
      const HOW: Record<string, string> = {
        instagram: 'The hub could not open Instagram\'s Create dialog by itself. Take a browser_snapshot, press the side bar\'s "Create" / "New post" entry, then "Post", and call this again (never a /create link).',
        x: 'X\'s compose dialog did not open. Take a browser_snapshot (site "x"), open the composer (the "Post" button in the side bar), then call this again.',
        tiktok: 'TikTok Studio\'s uploader did not open. browser_open with site "tiktok" and url "/tiktokstudio/upload" opens it; then call this again.',
        threads: 'The Threads composer did not open. Take a browser_snapshot (site "threads"), open the composer (the "Create" / "What\'s new?" box), then call this again.',
        facebook: `Meta Business Suite's post composer showed no photo upload. Take a browser_snapshot (site "facebook"): if it asks which Page, the user picks it; browser_open with site "facebook" and url "${FB_POST_COMPOSER}" opens the composer. Then call this again with ref = the number of its "Add photo" button.`,
      };
      return { ok: false, text: HOW[site] ?? `No photo upload found on ${L}. Take a browser_snapshot and pass ref = the number of the photo upload button.` };
    }

    if (!chosen) {
      const info = await pickerInfo(tab, sel);
      // TikTok's web uploader takes only video for many accounts: then the slideshow goes up as its video.
      if (info && !takesImages(info.accept))
        return {
          ok: false,
          text:
            site === 'tiktok'
              ? `TikTok's web uploader takes only video on this account (it accepts "${info.accept}"), so a photo post can't go up from here. If the page shows a separate photo upload button, call this again with ref = its number. Otherwise leave TikTok out for this slideshow (a video of still slides does badly there and can cost the account reach), post one of the account's video styles on TikTok instead, and say so in the report.`
              : `This ${L} uploader takes no pictures (it accepts "${info.accept}"). Take a browser_snapshot and call this again with ref = the number of the photo upload button, or post the video version (render_reel, browser_attach_reel).`,
        };
      if (info && !info.multiple && full.length > 1) return { ok: false, text: `This ${L} uploader takes one file at a time, so ${full.length} slides can't go in as one post. Call this again with ref = the number of the button that adds several photos, or post the video version (render_reel, browser_attach_reel).` };
      try {
        await cdp(tab, 'DOM.setFileInputFiles', { nodeId: found[found.length - 1], files: full });
      } catch (e) {
        const r = refused(e);
        if (r) return r;
        throw e;
      }
    }
    await sleep(rand(3000, 4200));
    deps.log('info', `[browser] ${a.handle} attached ${full.length} slides on ${L}`);
    const n = full.length;
    const after = `Afterwards open the profile, check the post is there with all ${n} pictures, copy its link and mark_posted with platform "${site}" and kind "slides".`;
    if (site === 'instagram') {
      const crop = await igOriginalCrop(tab, true);
      const cropNote =
        crop === 'set' || crop === 'already'
          ? 'The hub set the crop to Original (the full 4:5 picture): leave it.'
          : 'IMPORTANT: Instagram cuts photos to a square unless the crop is changed. Before Next: press the crop button at the bottom left of the picture ("Select crop") and pick "Original" (or 4:5), and check the whole slide shows, the title not cut. The first picture\'s crop is used for all of them.';
      return { ok: true, text: `Attached ${label} as one post (a carousel of ${n}). ${cropNote} Check the dialog shows ${n} pictures in order (the arrows on the picture step through them). Then Next (no filter), write the caption (the hook, a reason to save or send it, 3-4 hashtags${boostTag() ? ' and #kryptcc as the last one' : ''}), turn on the AI label switch on that step (open "Advanced settings" if it is not showing; the hub holds Share back while it is off) and press Share (it waits for the user only if they switched approvals on). ${after}\n${(await read(tab, a)).text}` };
    }
    if (site === 'tiktok')
      return { ok: true, text: `Attached ${label} as a photo post of ${n}. Check the page shows them as photos in order, not a video. Write the description (TikTok may pre-fill a file name: clear it first) with a few niche hashtags${boostTag() && tagAsk('tiktok') ? ` and ${tagAsk('tiktok')} as the last one` : ''}; if the page offers music for the photos, pick a calm track from its list (a photo post with no sound does worse), then press Post (it waits for the user only if they switched approvals on). ${after}\n${(await read(tab, a)).text}` };
    if (site === 'threads')
      return { ok: true, text: `Attached ${label} (${n} pictures) to a new thread. Type its text: written fresh for Threads, one or two short lines (a take or a question about the slides), at most one topic tag, no link. Then press Post (it waits for the user only if they switched approvals on). ${after}\n${(await read(tab, a)).text}` };
    if (site === 'facebook')
      return { ok: true, text: `Attached ${label} (${n} pictures) in Meta Business Suite. Check the Page named at the top is this account's Page (a wrong one: ask the user to switch; never switch it yourself) and that only Facebook is ticked under "Post to" unless the user wants it on Instagram too. Write the text (the hook line, 2-3 hashtags), then press Publish (it waits for the user only if they switched approvals on). ${after}\n${(await read(tab, a)).text}` };
    return { ok: true, text: `Attached ${label} (${n} pictures). Type the post text into the composer's "Post text" box (the hook, in your own words; never the same text twice), then press Post (it waits for the user only if they switched approvals on). ${after}\n${(await read(tab, a)).text}` };
  }));
}

/** Chrome only lets an extension hand over a local file when the user allowed it file access. */
const FILE_ACCESS = 'Chrome refused to attach the file. The user turns on "Allow access to file URLs" for the Krypt Marketo extension (chrome://extensions > Krypt Marketo > Details), then try again. Or they upload the reel themselves.';

/** Put a rendered reel into Instagram's "create" file picker, or YouTube Studio's upload dialog (the final Share / Publish still needs the user's approval). */
type Spot = { x: number; y: number } | null;
const spotOf = (tab: Tab, src: string, modal = false): Promise<Spot> => inPage<Spot>(tab, `window.__mk.textSpot(${JSON.stringify(src)}, ${modal})`).catch(() => null);
async function waitSpot(tab: Tab, src: string, modal: boolean, ms: number): Promise<Spot> {
  const until = Date.now() + ms;
  for (;;) {
    const s = await spotOf(tab, src, modal);
    if (s || Date.now() > until) return s;
    await sleep(500);
  }
}

// ── TikTok: the AI label ────────────────────────────────────────────────────
// User, 2026-12-16: TikTok Studio's AI-generated content switch sits under "Show more" in the upload form, and the AI
// had no way to open that or press the switch, so runs gave the post up there. The hub does it itself, like the cover:
// on every upload, at attach and again when Post is pressed. It never holds the post back: if TikTok shows no such
// switch, the post goes out and the AI is told to report it.
interface AiSwitch { found: boolean; on: boolean; name: string; x: number; y: number; top: boolean }
const aiSwitchOf = (tab: Tab): Promise<AiSwitch | null> => inPage<AiSwitch>(tab, 'window.__mk.aiSwitch ? window.__mk.aiSwitch() : null').catch(() => null);

async function ttAiLabel(tab: Tab): Promise<string> {
  const missed = (why: string): string => `AI LABEL: not set (${why}). The post may go out without TikTok's AI-generated label: say so in the session report as NEEDS YOU (the user can turn it on in the video's settings). Don't try it by hand.`;
  try {
    let sw = await aiSwitchOf(tab);
    // Under "Show more" (the form's extra settings): open it once.
    if (!sw?.found) {
      const more = await spotOf(tab, '^(show more|more options|advanced settings)$', false);
      if (more) {
        await mouseClick(tab, more.x, more.y);
        await sleep(rand(900, 1500));
        sw = await aiSwitchOf(tab);
      }
    }
    if (!sw) return missed('the page could not be read');
    if (!sw.found) return missed('no AI-generated content switch on the page');
    if (sw.on) return 'AI LABEL: on (TikTok\'s AI-generated content). Nothing to do for it.';
    if (!sw.top) return missed('something covers the switch');
    await mouseClick(tab, sw.x, sw.y);
    await sleep(rand(900, 1500));
    // TikTok may ask once before it turns the label on.
    const ok = await spotOf(tab, '^(turn on|confirm|ok|got it|continue|agree)$', true);
    if (ok) {
      await mouseClick(tab, ok.x, ok.y);
      await sleep(rand(700, 1200));
    }
    const after = await aiSwitchOf(tab);
    if (!after?.on) return missed('the switch did not stay on');
    deps.log('info', `[browser] TikTok AI-generated content label turned on by the hub (${sw.name.slice(0, 50)})`);
    return 'AI LABEL: the hub turned on TikTok\'s AI-generated content label (under Show more). Nothing to do for it.';
  } catch (e) {
    return missed((e as Error).message.slice(0, 100));
  }
}

/**
 * TikTok's custom cover, set by the hub on TikTok Studio's upload page: "Edit cover" (text the AI cannot click: it is
 * no button to a screen reader, so no TikTok cover was ever set by an AI, 2026-12-11 logs), its "Upload" tab, the
 * cover file into its picker, then Confirm. Answers with a sentence for the AI; never throws, never holds the post.
 */
async function ttCover(tab: Tab, file: string): Promise<string> {
  const no = (why: string): string => `COVER: not set (${why}); the video goes up with TikTok's own frame. Don't try it by hand: go on with the caption and Post.`;
  // The cover can be edited once the video is up: until then TikTok shows "Uploading..." by it.
  const until = Date.now() + 90_000;
  while (Date.now() < until && (await inPage<boolean>(tab, `/Uploading\\.\\.\\./i.test(document.body.innerText) && !/Uploaded/i.test(document.body.innerText)`).catch(() => false))) await sleep(1500);
  const edit = await waitSpot(tab, '^edit cover$', false, 6000);
  if (!edit) return no('no "Edit cover" on the page');
  // An "Upload" that is there before the editor opens (TikTok Studio's own side bar) is not the editor's tab.
  const UPLOAD_TAB = '^upload( cover| image)?$';
  const pre = await spotOf(tab, UPLOAD_TAB, true);
  await mouseClick(tab, edit.x, edit.y);
  await sleep(rand(1500, 2500));
  // Closes the cover editor without saving, after a step that did not work.
  const close = async (): Promise<void> => {
    const c = await spotOf(tab, '^cancel$', true);
    if (c) await mouseClick(tab, c.x, c.y);
    else await pressKey(tab, 'Escape');
    await sleep(rand(600, 1000));
  };
  let up = await waitSpot(tab, UPLOAD_TAB, true, 6000);
  if (up && pre && Math.abs(up.x - pre.x) < 4 && Math.abs(up.y - pre.y) < 4) up = null;
  if (up) {
    await mouseClick(tab, up.x, up.y);
    await sleep(rand(900, 1500));
  }
  let pick: number[] = [];
  for (let i = 0; i < 6 && !pick.length; i++) {
    pick = await filePickers(tab, 'input[type=file][accept*="image"]').catch(() => []);
    if (!pick.length) await sleep(700);
  }
  if (!pick.length) {
    await close();
    return no(`the cover editor showed no picture upload${up ? '' : ' (no "Upload" tab in it)'}`);
  }
  try {
    await cdp(tab, 'DOM.setFileInputFiles', { nodeId: pick[pick.length - 1], files: [path.resolve(file)] });
  } catch (e) {
    await close();
    return no(tab.s.kind === 'chrome' && /not allowed/i.test((e as Error).message) ? 'Chrome refused the file: the user turns on "Allow access to file URLs" for the Krypt Marketo extension' : (e as Error).message.slice(0, 120));
  }
  await sleep(rand(2500, 4000));
  const ok = await waitSpot(tab, '^(confirm|save|done|apply)$', true, 10_000);
  if (!ok) {
    await close();
    return no('no Confirm button after the picture went in');
  }
  await mouseClick(tab, ok.x, ok.y);
  await sleep(rand(1800, 2800));
  // Still open: it did not take.
  if (await spotOf(tab, '^confirm$', true)) {
    await close();
    return no('TikTok did not take the picture');
  }
  deps.log('info', `[browser] TikTok cover set by the hub: ${path.basename(file)}`);
  return 'COVER: the hub set the reel\'s own cover (Edit cover > Upload > Confirm). Nothing to do for it.';
}

export async function toolAttach(handle: string | undefined, file: string, label: string, site: Site = 'instagram', long?: { id: string; title: string }, cover?: string): Promise<Outcome> {
  // The platform's tab is not open: open it the way browser_open does (its pacing checks, YouTube's channel switch)
  // instead of sending the AI back for it, which it did before nearly every YouTube upload (17 times in one user's
  // 20 runs). Instagram is left as it was: its file goes into the Create dialog, which the AI opens on the page.
  if (site !== 'instagram') {
    let acc: IgAccount | null = null;
    try {
      acc = account(handle);
    } catch {
      /* withTab below answers with the reason */
    }
    const open = acc ? tabOf(acc.id, site) : undefined;
    if (acc && siteOn(acc, site) && (!open || !isOpen(open))) {
      const o = await toolOpen(handle, undefined, site);
      if (!o.ok) return o;
    }
  }
  return once(callKey('attach', handle ?? '', site, file, label, long?.id ?? ''), () => withTab(handle, site, async (tab, a) => {
    const yt = tab.site === 'youtube';
    tab.caption = undefined;
    let block = await inputBlock(tab, a, await pageLang(tab));
    if (block) return { ok: false, text: block };
    if (yt && long) longUploads.set(a.id, { ...long, at: Date.now() });
    else if (yt) checkYt(a);
    else checkAllowed(a, 'posts', 'posting', site);
    let found: number[] = [];
    /** The file already went in through the page's own file chooser (no input to set afterwards). */
    let chosen = false;
    if (tab.site === 'x') {
      // X's own compose dialog (not a reply box on a post page).
      if (!/^\/compose\/post/.test(pathOf(await tab.s.url()))) await tab.s.load(X_COMPOSE);
      // The compose dialog's own input: the home timeline under it has an inline composer with another one.
      // Every X attach failed from 2026-11-11 with "compose dialog did not open" while the dialog and its input were
      // on the page (checked in the same Chrome profile, 2026-12-19): the lookup's own error was swallowed. It is kept
      // now, and when no input can be read the dialog's "Add photos or video" button is pressed and the file handed to
      // the chooser it opens (the way Meta Business Suite uploads go).
      let lookErr = '';
      const look = (sel: string): Promise<number[]> =>
        filePickers(tab, sel).catch((e: unknown) => {
          lookErr = (e as Error).message;
          return [];
        });
      for (let i = 0; i < 8 && !found.length; i++) {
        found = await look('[role=dialog] input[data-testid=fileInput]');
        if (!found.length && i >= 3) found = await look('input[data-testid=fileInput]');
        if (!found.length) await sleep(1000);
      }
      await read(tab, a);
      block = await inputBlock(tab, a, await pageLang(tab));
      if (block) return { ok: false, text: block };
      if (!found.length) {
        if (lookErr) deps.log('warn', `[browser] ${a.handle} X attach: the compose dialog's file input could not be read (${lookErr}); trying its Add photos or video button`);
        const ref = await inPage<number>(tab, `window.__mk.byName(${JSON.stringify('^add photos or video$')}, 'press')`).catch(() => 0);
        const t = ref ? await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null) : null;
        if (t && !t.gone && !t.covered) {
          try {
            chosen = await tab.s.chooseFiles(() => mouseClick(tab, t.x, t.y), [file]);
          } catch (e) {
            if (tab.s.kind === 'chrome' && /not allowed/i.test((e as Error).message)) return { ok: false, text: FILE_ACCESS };
            lookErr ||= (e as Error).message;
          }
        }
        if (!chosen) return { ok: false, text: `X's compose dialog did not take the video${lookErr ? ` (Chrome said: ${lookErr})` : ''}. Take a browser_snapshot (site "x"), open the composer (the "Post" button in the side bar), then call this again.` };
      }
    } else if (tab.site === 'tiktok') {
      // TikTok Studio's uploader.
      if (!TT_STUDIO_PATH.test(pathOf(await tab.s.url()))) await ttOpenUpload(tab, a);
      for (let i = 0; i < 10 && !found.length; i++) {
        found = await filePickers(tab, 'input[type=file][accept*="video"]').catch(() => []);
        if (!found.length) found = await filePickers(tab, 'input[type=file]').catch(() => []);
        if (!found.length) await sleep(1200);
      }
      await read(tab, a);
      block = await inputBlock(tab, a, await pageLang(tab));
      if (block) return { ok: false, text: block };
      if (!found.length) return { ok: false, text: `TikTok Studio's uploader did not open. Take a browser_snapshot (site "tiktok"); browser_open with site "tiktok" and url "/tiktokstudio/upload" opens it; then call this again.` };
    } else if (tab.site === 'facebook' || tab.site === 'threads' || tab.site === 'pinterest') {
      const s = tab.site;
      const now = await tab.s.url();
      const ready = s === 'facebook' ? /^business\./i.test(hostOf(now)) && /^\/latest\/(reels_composer|composer)/i.test(pathOf(now)) : s === 'pinterest' ? PIN_CREATE_PATH.test(pathOf(now)) : /^\/intent\/post/i.test(pathOf(now)) || !!(await filePickers(tab, '[role=dialog] input[type=file]').catch(() => [])).length;
      // Threads: the composer opens from the side bar's Create, the way a person starts a thread (never its link).
      if (!ready) {
        if (s === 'threads') await thOpenComposer(tab, a);
        else await tab.s.load(s === 'facebook' ? FB_UPLOAD : PIN_UPLOAD);
      }
      const first = s === 'threads' ? '[role=dialog] input[type=file]' : 'input[type=file][accept*="video"]';
      // Business Suite's composer has no file input in the page: "Add Video" makes one and opens the system dialog.
      const opener = s === 'facebook' ? `window.__mk.byName(${JSON.stringify('^add video$')})` : '';
      // Threads: only the composer dialog's own picker (the feed under it is not a composer).
      const anyPicker = s !== 'threads' || /^\/intent\/post/i.test(pathOf(now));
      for (let i = 0; i < 10 && !found.length; i++) {
        found = await filePickers(tab, first).catch(() => []);
        if (!found.length && i >= 3 && anyPicker) found = await filePickers(tab, 'input[type=file]').catch(() => []);
        if (!found.length && opener && i >= 1 && (await inPage<number>(tab, opener).catch(() => 0))) break;
        if (!found.length) await sleep(1200);
      }
      await read(tab, a);
      block = await inputBlock(tab, a, await pageLang(tab));
      if (block) return { ok: false, text: block };
      if (!found.length && opener) {
        const ref = await inPage<number>(tab, opener).catch(() => 0);
        const t = ref ? await inPage<Target>(tab, `window.__mk.target(${ref})`) : null;
        if (t && !t.gone) {
          if (t.covered) return { ok: false, text: `Meta Business Suite's "${t.name}" button is covered by "${t.covered}". Take a browser_snapshot (site "facebook"), close what is on top of it (its Close button, or Escape), then call this again.` };
          try {
            chosen = await tab.s.chooseFiles(() => mouseClick(tab, t.x, t.y), [file]);
          } catch (e) {
            if (tab.s.kind === 'chrome' && /not allowed/i.test((e as Error).message)) return { ok: false, text: FILE_ACCESS };
            throw e;
          }
          if (!chosen) return { ok: false, text: `Pressing "${t.name}" in Meta Business Suite did not open a file chooser. Take a browser_snapshot (site "facebook") to see what it opened instead; if it asks which Page, the user picks it. Then call this again.\n${(await read(tab, a)).text}` };
        }
      }
      const HOW: Record<typeof s, string> = {
        facebook: `Meta Business Suite's Reels composer did not show an upload ("Add Video" is not on the page). Take a browser_snapshot (site "facebook"): if it asks which Page, the user picks it. browser_open with site "facebook" and url "${FB_UPLOAD}" opens the composer; then call this again.`,
        threads: 'The Threads composer did not open. Take a browser_snapshot (site "threads"), open the composer (the "Create" / "What\'s new?" box), then call this again.',
        pinterest: `Pinterest's Pin creation tool did not open. browser_open with site "pinterest" and url "/pin-creation-tool/" opens it; then call this again.`,
      };
      if (!found.length && !chosen) return { ok: false, text: HOW[s] };
    } else if (yt) {
      // Studio's upload dialog, on the account's own channel: youtube.com/upload would open it on the sign-in's
      // default channel instead (and undo the channel switch).
      const picker = 'input[type=file][name=Filedata]';
      found = await filePickers(tab, picker);
      if (!found.length) {
        const ch = a.youtube?.channelId;
        await tab.s.load(ch ? `https://studio.youtube.com/channel/${ch}/videos/upload?d=ud` : YT_UPLOAD);
        for (let i = 0; i < 8 && !found.length; i++) {
          await sleep(1200);
          found = await filePickers(tab, picker).catch(() => []);
        }
        await read(tab, a);
        block = await inputBlock(tab, a, await pageLang(tab));
        if (block) return { ok: false, text: block };
      }
      if (!found.length) found = await filePickers(tab, 'input[type=file]');
      if (!found.length) return { ok: false, text: `YouTube Studio's upload dialog did not open. Take a browser_snapshot (site "youtube"): Create > Upload videos opens it; then call this again.\n${(await read(tab, a)).text}` };
    } else {
      // Instagram: the Create dialog's picker. When the dialog is not open the hub opens it the way a person does:
      // the feed, then the side bar's Create, then Post.
      found = await filePickers(tab, 'input[type=file]');
      if (!found.length && (await igOpenCreate(tab, a))) found = await filePickers(tab, 'input[type=file]');
      if (!found.length) return { ok: false, text: `The hub could not open Instagram's Create dialog by itself. Take a browser_snapshot, press the side bar's "Create" / "New post" entry, then "Post", and call this again (never a /create link).\n${(await read(tab, a)).text}` };
    }
    // The dialog's own picker is the last one added to the page.
    if (!chosen) {
      try {
        await cdp(tab, 'DOM.setFileInputFiles', { nodeId: found[found.length - 1], files: [file] });
      } catch (e) {
        if (tab.s.kind === 'chrome' && /not allowed/i.test((e as Error).message)) return { ok: false, text: FILE_ACCESS };
        throw e;
      }
    }
    await sleep(rand(2500, 3500));
    if (tab.site === 'tiktok') {
      // The reel's own cover: the hub sets it (the AI cannot press TikTok's "Edit cover").
      const coverDone = cover ? `${await ttCover(tab, cover)}\n` : '';
      const labelDone = `${await ttAiLabel(tab)}\n`;
      return {
        ok: true,
        text: `${coverDone}${labelDone}Attached ${label}. TikTok is uploading it. Write the caption in the description box (TikTok pre-fills the file name: clear it first) with a few niche hashtags${boostTag() && tagAsk('tiktok') ? ` and ${tagAsk('tiktok')} as the last one` : ''}, typed in one browser_type like the rest of the caption: the hub picks each hashtag from TikTok's list so it becomes a real one. Leave "Who can watch" as it is unless the user said otherwise, then press Post (it waits for the user only if they switched approvals on). Afterwards open the profile, copy the video's link and mark_posted with platform "tiktok".\n${(await read(tab, a)).text}`,
      };
    }
    if (tab.site === 'facebook')
      return {
        ok: true,
        text: `Attached ${label}. Facebook is uploading it in Meta Business Suite. Check the Page named at the top is this account's Page (a wrong one: ask the user to switch; never switch it yourself). Write the description (the hook line, the link, 2-3 hashtags), go through Next, then press Share / Publish (it waits for the user only if they switched approvals on). Afterwards open the Page's Reels, copy the new reel's link and mark_posted with platform "facebook".\n${(await read(tab, a)).text}`,
      };
    if (tab.site === 'threads')
      return {
        ok: true,
        text: `Attached ${label}. Type the thread's text in the composer: written fresh for Threads, one or two short lines (a take or a question), at most one topic tag, no link and not the reel's caption as it is (the hub refuses links, copies and "#Shorts" here). Then press Post (it waits for the user only if they switched approvals on). Afterwards open the profile, copy the new thread's link and mark_posted with platform "threads".\n${(await read(tab, a)).text}`,
      };
    if (tab.site === 'pinterest')
      return {
        ok: true,
        text: `Attached ${label}. Pinterest is uploading it. Fill in the Title (the words people would search for, under 100 characters), the Description (2-3 plain sentences with those keywords), the Link (the brand's site or the product page) and a board that fits (make the board on the profile first if none does). Then press Publish (it waits for the user only if they switched approvals on). Afterwards open the Pin, copy its link and mark_posted with platform "pinterest".\n${(await read(tab, a)).text}`,
      };
    if (tab.site === 'x')
      return {
        ok: true,
        text: `Attached ${label}. X is processing the video (a non-Premium account takes up to 2 minutes 20 seconds). Type the post text into the composer's "Post text" box, then press Post (it waits for the user only if they switched approvals on). Afterwards open the profile, copy the new post's link and mark_posted with platform "x".\n${(await read(tab, a)).text}`,
      };
    if (yt)
      return {
        ok: true,
        text: `Attached ${label}. YouTube is uploading it. (A Short goes up with post_short, which does every step below in one call: use it next time.) Fill in the details: Title (under 100 characters; YouTube pre-fills the file name, so clear it), Description${boostTag() && tagAsk('youtube') ? ` (a Short's description ends with ${tagAsk('youtube')})` : ''}, and the audience ("No, it's not made for kids" is required). A vertical video of 3 minutes or less is posted as a Short by itself. Then Next through Video elements and Checks, pick the Visibility, and press Publish (or Save; it waits for the user only if they switched approvals on). Afterwards read the Short's link from the dialog and mark_posted with platform "youtube".\n${(await read(tab, a)).text}`,
      };
    const crop = await igOriginalCrop(tab);
    const cropNote =
      crop === 'set' || crop === 'already'
        ? 'The hub set the crop to Original (the full vertical 9:16 frame): leave the crop as it is.'
        : crop === 'unchecked'
          ? 'The hub picked Original in the crop menu but could not measure the picture: before Next, check the preview shows the full tall frame (not a square or 4:5 cut); if not, crop button at the bottom left of the picture ("Select crop") > Original.'
          : 'IMPORTANT: the crop must be Original (the full vertical 9:16 frame), never 1:1 or 4:5, or the reel goes out cut to a square. Before Next: press the crop button at the bottom left of the picture ("Select crop"), pick "Original", and check the preview shows the whole tall frame.';
    return { ok: true, text: `Attached ${label}. Instagram is processing it. ${cropNote} Then continue through its steps (cover, caption). ${boostTag() && tagAsk('instagram') ? `The caption ends with ${tagAsk('instagram')} as its last hashtag. ` : ''}On the caption step turn on the AI label switch (open "Advanced settings" if it is not showing): every Instagram upload goes out with it on, and the hub holds Share back while it is off. Then press the final Share (it waits for the user only if they switched approvals on).\n${(await read(tab, a)).text}` };
  }));
}

/**
 * The shape of the media preview in Instagram's Create dialog (width / height of the part that shows), 0 when it
 * cannot be found. A reel at Original reads about 0.56; Instagram's 1:1 and 4:5 crops read 1 and 0.8.
 */
const IG_PREVIEW_RATIO = `(() => {
  const d = [...document.querySelectorAll('[role=dialog]')].filter((x) => x.getBoundingClientRect().width > 200).pop();
  if (!d) return 0;
  let best = null;
  for (const el of d.querySelectorAll('video, img, canvas')) {
    let r = el.getBoundingClientRect();
    let box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    for (let p = el.parentElement; p && p !== d.parentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflow === 'visible' && s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect();
      box = { l: Math.max(box.l, q.left), t: Math.max(box.t, q.top), r: Math.min(box.r, q.right), b: Math.min(box.b, q.bottom) };
    }
    const w = box.r - box.l, h = box.b - box.t;
    if (w < 150 || h < 150) continue;
    if (!best || w * h > best.w * best.h) best = { w, h };
  }
  return best ? best.w / best.h : 0;
})()`;

/**
 * Instagram's web Create dialog cuts a video to a square or 4:5 unless "Original" is picked in its crop menu, and a
 * run that just pressed Next posted a reel cut to 4:5 (2026-11-19). So the hub picks Original itself after attaching.
 * 'set' / 'already' = the preview is the tall frame; 'unchecked' = Original was picked but the preview could not be
 * measured; 'failed' = the crop menu or its Original option was not found.
 */
async function igOriginalCrop(tab: Tab, photo = false): Promise<'set' | 'already' | 'unchecked' | 'failed'> {
  const find = async (re: string): Promise<Target | null> => {
    const ref = await inPage<number>(tab, `window.__mk.byName(${JSON.stringify(re)})`).catch(() => 0);
    const t = ref ? await inPage<Target>(tab, `window.__mk.target(${ref})`).catch(() => null) : null;
    return t && !t.gone ? t : null;
  };
  // A reel at Original reads about 0.56; a 4:5 photo (a slideshow's slides) reads 0.8, where Instagram's default square reads 1.
  const tall = (r: number): boolean => r > 0 && r < (photo ? 0.9 : 0.7);
  // The crop step comes up once Instagram has read the file.
  let toggle: Target | null = null;
  for (const until = Date.now() + 15_000; Date.now() < until; await sleep(600)) {
    toggle = await find('select crop');
    if (toggle) break;
    // An account's first video gets a notice first ("Video posts are now shared as reels"): its OK leads to the crop step.
    const ok = await find('^ok$');
    if (ok && /shared as reels/i.test(`${ok.dialog} ${ok.dialogText}`)) {
      await mouseClick(tab, ok.x, ok.y);
      await sleep(rand(700, 1100));
    }
  }
  if (!toggle) return 'failed';
  if (tall(await inPage<number>(tab, IG_PREVIEW_RATIO).catch(() => 0))) return 'already';
  await mouseClick(tab, toggle.x, toggle.y);
  await sleep(rand(700, 1100));
  const original = await find('(^|\\s)original$');
  if (!original) return 'failed';
  await mouseClick(tab, original.x, original.y);
  await sleep(rand(1000, 1400));
  const ratio = await inPage<number>(tab, IG_PREVIEW_RATIO).catch(() => 0);
  return tall(ratio) ? 'set' : ratio === 0 ? 'unchecked' : 'failed';
}

/** For the mock-page test of TikTok's caption and cover steps (scripts only; nothing in the hub calls this). */
export const __ttTest = { ttTypeCaption, ttCover, ttTagNote };
