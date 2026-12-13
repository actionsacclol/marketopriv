import { loc } from '../i18n';
import type { AutopilotStatus, BrowserStatus, ChatState, ChromeStatus, ClientInfo, Db, IgAccount, McpStatus, Site } from '@shared/types';
import { DEFAULT_TARGETS, SITES, SITE_LABEL, isNetwork, limitsOf, linkOn, localDate, netOf, postTarget, sameHandle, sitesOf, warmupDay, ytRecommended, ytWarmDay } from '@shared/warmup';
import { isLongform } from '@shared/longform';
import { extensionCheck } from '../components/ExtensionSetup';
import { accountSites } from './platforms';
import { runWhen } from './autopilotWindow';

// What stands between a new install and its first post, as one list: Chrome and the extension, an account that is
// signed in, an AI app (or "No AI clips"), autopilot or a run by hand, the first run, the first post. Home shows it
// until the first post is out, and the setup wizard's last screen shows the same lines, so "Finish" cannot claim
// more than is true. Nothing here asks the main process anything: it reads what the window already has.

export type SetupKey = 'chrome' | 'account' | 'ai' | 'autopilot' | 'run' | 'post';
/** Where a line's button goes (the card and the wizard each know how to do these). */
export type SetupFix = 'get-chrome' | 'extension' | 'open-chrome' | 'add-account' | 'sign-in' | 'connect-ai' | 'autopilot' | 'run-now' | 'reports' | 'warmup' | 'targets' | 'long';

export interface SetupLine {
  key: SetupKey;
  done: boolean;
  /** Not done because something is wrong, not only "not yet". */
  warn?: boolean;
  title: string;
  detail?: string;
  fix?: { kind: SetupFix; label: string; /** open-chrome: the Chrome profile to open. */ dir?: string };
}

/** When the first post is due on the platform that gets there first. */
export interface FirstPost {
  site: Site;
  /** YYYY-MM-DD, local. */
  date: string;
  /** 0 = today. */
  inDays: number;
  /** That platform's warm-up day today, and the day its posts start (missing: not warming up there). */
  day?: number;
  firstDay?: number;
}

export interface SetupState {
  lines: SetupLine[];
  /** How many of the lines are done. */
  done: number;
  /** A post went out: the checklist has done its job. */
  posted: boolean;
  /** The wizard was left early ("Look around first", or "Skip setup" before the brand was saved) and not finished since. */
  unfinished: boolean;
  /** The active account's first post, when today's plan has none yet. */
  firstPost: FirstPost | null;
  /** The AI app that can run by itself here (found and connected), if any. */
  runner?: AutopilotStatus['ais'][number];
  /** A run can be started now: an AI app that runs by itself, an account, and the extension in Chrome. */
  canRun: boolean;
}

export interface SetupInput {
  db: Db;
  browser: BrowserStatus[];
  chrome: ChromeStatus | null;
  mcp: McpStatus | null;
  chat: ChatState | null;
  autopilot: AutopilotStatus | null;
  /** The AI apps Marketo can connect to (null = not read yet). */
  clients: ClientInfo[] | null;
}

/** Something went up: a reel marked posted or linked on a platform, a Short uploaded, or a session that posted. */
export const firstPostOut = (db: Db): boolean =>
  db.reels.some((r) => r.status === 'posted' || SITES.some((s) => !!linkOn(r, s))) ||
  db.igAccounts.some((a) => (a.youtube?.uploads?.length ?? 0) > 0) ||
  (db.longVideos ?? []).some((v) => !!v.url || !!v.uploadedAt) ||
  db.sessions.some((s) => (s.posts ?? (s.kind === 'post' ? 1 : 0)) > 0);

/** The account Home is about: the active one, else the first. */
export const activeAccount = (db: Db): IgAccount | undefined => db.igAccounts.find((a) => sameHandle(a.handle, db.settings.handle)) ?? db.igAccounts[0];

/**
 * The AI app scheduled runs can use on this computer: installed as a command-line program and connected to Marketo.
 * The one autopilot is set to wins; otherwise the first that qualifies (Claude Code, Codex, OpenCode, in that order).
 */
export function autopilotRunner(ap: AutopilotStatus | null, clients: ClientInfo[] | null): AutopilotStatus['ais'][number] | undefined {
  if (!ap?.supported) return undefined;
  // An app Marketo hands its tools to for each run needs no Connect; the others must be connected.
  const ok = ap.ais.filter((x) => x.found && (x.selfConnects || !!clients?.some((c) => c.id === x.client && c.connected)));
  return ok.find((x) => x.id === ap.ai) ?? ok[0];
}

const dayFrom = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return localDate(d);
};

/** Posts the account can make on a platform on that day: its target, held to that day's post limit (shared/warmup.ts). */
function targetOn(a: IgAccount, site: Site, db: Db, ymd: string): number {
  // postLimit reads YouTube's limit for today only, so the Shorts ramp is asked for the day itself.
  if (site === 'youtube') return Math.min(a.targets?.youtube ?? DEFAULT_TARGETS.youtube, limitsOf(a, 'youtube').posts ?? ytRecommended(a, ymd));
  return postTarget(a, site, db.sessions, ymd).target;
}

/** The platform's warm-up day on that date (undefined: no warm-up running there). */
const warmDayOn = (a: IgAccount, site: Site, ymd: string): number | undefined =>
  site === 'youtube' ? ytWarmDay(a, ymd) : isNetwork(site) ? warmupDay({ warmupStart: netOf(a, site)?.warmupStart ?? ymd }, ymd) : a.status === 'warming' ? warmupDay(a, ymd) : undefined;

/**
 * The first day the account's plan has a post, looking up to `horizon` days ahead, on the platform that gets there
 * first. It walks the same warm-up plan the runs follow, day by day, so it also follows the user's own limits.
 * Null when no platform has a post in that time (every target is 0, or a limit of 0 posts).
 */
export function firstPostDue(a: IgAccount, db: Db, horizon = 30): FirstPost | null {
  let best: FirstPost | null = null;
  const today = localDate();
  for (const site of sitesOf(a)) {
    const last = best ? best.inDays - 1 : horizon;
    for (let i = 0; i <= last; i++) {
      const ymd = dayFrom(i);
      if (targetOn(a, site, db, ymd) <= 0) continue;
      const day = warmDayOn(a, site, today);
      best = { site, date: ymd, inDays: i, day, firstDay: day === undefined ? undefined : day + i };
      break;
    }
  }
  return best;
}

/** "today", "tomorrow (Dec 1)" or "Dec 4". */
export function dueWord(p: FirstPost): string {
  const [y, m, d] = p.date.split('-').map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString(loc(), { month: 'short', day: 'numeric' });
  return p.inDays === 0 ? 'today' : p.inDays === 1 ? `tomorrow (${date})` : date;
}

const list = (names: string[]): string => [...new Set(names)].join(', ');

export function setupState(i: SetupInput): SetupState {
  const { db, browser, chrome, mcp, chat, autopilot: ap, clients } = i;
  const posted = firstPostOut(db);
  // Left early with "Look around first", or skipped on the first screens in an earlier version (the brand was never saved).
  const unfinished = !!db.settings.setupLeft || !db.brand.name.trim();
  const account = activeAccount(db);
  const lines: SetupLine[] = [];

  // 1 · Chrome and the extension
  const check = extensionCheck(chrome, account?.chromeDir || undefined);
  const live = (chrome?.profiles.length ?? 0) > 0;
  const withIt = chrome?.local.filter((p) => p.hasExtension) ?? [];
  const openDir = account?.chromeDir || (withIt.length === 1 ? withIt[0].dir : '');
  if (!chrome) lines.push({ key: 'chrome', done: false, title: 'Chrome and the Marketo extension', detail: 'Checking.' });
  else if (chrome.chromeInstalled === false && !live)
    lines.push({ key: 'chrome', done: false, warn: true, title: 'Google Chrome is not on this computer', detail: 'Your accounts run in your own Chrome. Get it and open it once, then add the Marketo extension.', fix: { kind: 'get-chrome', label: 'Get Chrome' } });
  else if (!check.added) lines.push({ key: 'chrome', done: false, title: 'The Marketo extension is not in Chrome yet', detail: 'Four steps by hand in Chrome, once. About a minute.', fix: { kind: 'extension', label: 'Add the extension' } });
  else if (!check.connected)
    lines.push({
      key: 'chrome',
      done: false,
      title: 'The extension is in Chrome, but Chrome is not connected right now',
      detail: 'Open that Chrome profile. It connects a few seconds after it opens.',
      fix: openDir ? { kind: 'open-chrome', label: 'Open Chrome', dir: openDir } : { kind: 'extension', label: 'Show the steps' },
    });
  else if (check.outdated) lines.push({ key: 'chrome', done: false, warn: true, title: 'Chrome is running an older copy of the extension', detail: 'It needs one reload in Chrome.', fix: { kind: 'extension', label: 'Show how' } });
  else lines.push({ key: 'chrome', done: true, title: 'Chrome is connected' });

  // 2 · An account, signed in on at least one platform
  const signed: string[] = [];
  const signedOut: string[] = [];
  for (const a of db.igAccounts) {
    const st = browser.find((b) => b.accountId === a.id);
    for (const s of accountSites(a, st, db)) (s.tone === 'ok' ? signed : signedOut).push(SITE_LABEL[s.site]);
  }
  if (!db.igAccounts.length) lines.push({ key: 'account', done: false, title: 'No account added yet', detail: 'Pick your platforms, then sign in to them in Chrome yourself. Marketo never sees your passwords.', fix: { kind: 'add-account', label: 'Add an account' } });
  else if (!signed.length)
    lines.push({
      key: 'account',
      done: false,
      title: 'Not signed in on any platform yet',
      detail: check.connected ? `Sign in to ${list(signedOut) || 'your platforms'} in Chrome.` : 'Marketo reads your sign-ins once Chrome is connected.',
      fix: { kind: 'sign-in', label: 'Sign in' },
    });
  else lines.push({ key: 'account', done: true, title: `Signed in on ${list(signed)}`, detail: signedOut.length ? `Not signed in yet: ${list(signedOut)}. Runs skip those.` : undefined });

  // 3 · An AI app, or "No AI clips"
  const liveAi = mcp?.clients.map((c) => c.name) ?? [];
  const linked = (clients ?? []).filter((c) => c.connected).map((c) => c.name);
  const builtIn = !!(chat?.hasKey && db.agent.model);
  const aiDone = liveAi.length > 0 || linked.length > 0 || builtIn;
  const noAiClips = !!db.settings.autoClips?.on;
  if (aiDone)
    lines.push({
      key: 'ai',
      done: true,
      title: linked.length ? `Connected to ${list(linked)}` : liveAi.length ? `An AI is talking to Marketo (${list(liveAi)})` : 'The built-in chat has a key and a model',
      detail: linked.length && !liveAi.length ? 'It shows as live once it makes its first call. If it never does, restart that app and check it is signed in.' : undefined,
    });
  else if (noAiClips) lines.push({ key: 'ai', done: true, title: 'Auto clips are on: Marketo makes stream clips by itself, no AI needed', detail: 'Other video styles, posting outside YouTube, warm-up and comments need an AI app.' });
  else if (clients === null) lines.push({ key: 'ai', done: false, title: 'An AI app', detail: 'Checking.' });
  else lines.push({ key: 'ai', done: false, title: 'No AI app is connected', detail: 'Marketo is driven by an AI app you already use, like Claude Code. No AI app? Auto clips (Setup page) make stream clips without one.', fix: { kind: 'connect-ai', label: 'Connect an AI' } });

  // 4 · Autopilot on, or a run started by hand
  const runner = autopilotRunner(ap, clients);
  const reports = ap?.reports ?? [];
  const handRun = reports.length > 0 || db.sessions.length > 0;
  const aiName = ap?.ais.find((x) => x.id === ap.ai)?.name ?? 'your AI app';
  if (!ap) lines.push({ key: 'autopilot', done: false, title: 'Autopilot', detail: 'Checking.' });
  else if (ap.on) lines.push({ key: 'autopilot', done: true, title: 'Autopilot is on', detail: `${aiName} starts at about ${ap.times.join(', ')} every day. Keep the computer on.` });
  else if (handRun) lines.push({ key: 'autopilot', done: true, title: 'A run was started by hand', detail: 'Autopilot is off, so the next run is up to you.' });
  else if (!aiDone && noAiClips) lines.push({ key: 'autopilot', done: true, title: 'Marketo makes the clips by itself', detail: 'Autopilot needs an AI app.' });
  else
    lines.push({
      key: 'autopilot',
      done: false,
      title: 'Autopilot is off, and no run was started yet',
      detail: !ap.supported
        ? 'Scheduled runs work on Windows and macOS. Here, say the first prompt to your AI yourself.'
        : runner
          ? `Turn it on and ${runner.name} runs the accounts by itself every day.`
          : 'Scheduled runs need an AI app installed as a command-line program (Claude Code, Codex, OpenCode, Gemini CLI, Cursor or Copilot). Or say the first prompt to your AI yourself.',
      fix: { kind: 'autopilot', label: 'Set it up' },
    });

  // 5 · The first run
  const canRun = !!runner && !!account && check.added && !ap?.running;
  const died = reports.find((r) => !r.ended && !r.running);
  if (db.sessions.length > 0 || reports.some((r) => r.ended)) lines.push({ key: 'run', done: true, title: 'First run done' });
  else if (ap?.running) lines.push({ key: 'run', done: false, title: 'The first run is going now', detail: 'It works in the background. Its report shows up on the Autopilot page when it ends.' });
  else if (died) lines.push({ key: 'run', done: false, warn: true, title: 'The first run stopped before the end', detail: 'Its report may say why.', fix: { kind: 'reports', label: 'See the report' } });
  else
    lines.push({
      key: 'run',
      done: false,
      title: 'No run yet',
      detail: canRun ? (ap?.on ? `The next one starts ${runWhen(ap.task.nextRun)}. Or start one now.` : 'You can start one now.') : ap?.on ? `The next one starts ${runWhen(ap.task.nextRun)}.` : 'Comes after the lines above.',
      fix: canRun ? { kind: 'run-now', label: 'Run now' } : { kind: 'autopilot', label: 'Autopilot page' },
    });

  // 6 · The first post
  const todayPosts = account ? sitesOf(account).filter((s) => targetOn(account, s, db, localDate()) > 0) : [];
  const firstPost = account && !todayPosts.length ? firstPostDue(account, db) : null;
  if (posted) lines.push({ key: 'post', done: true, title: 'First post is out' });
  else if (!account) lines.push({ key: 'post', done: false, title: 'No post yet', detail: 'Comes after the lines above.' });
  else if (todayPosts.length) lines.push({ key: 'post', done: false, title: 'No post yet', detail: `Today's plan has posts on ${list(todayPosts.map((s) => SITE_LABEL[s]))}. They go out during a run.` });
  else if (firstPost)
    lines.push({
      key: 'post',
      done: false,
      title: `First post due ${dueWord(firstPost)} on ${SITE_LABEL[firstPost.site]}`,
      detail: firstPost.day !== undefined ? `Warm-up day ${firstPost.day}: watching and a few likes, no posts yet. Posting starts on day ${firstPost.firstDay}.` : undefined,
      fix: { kind: 'warmup', label: 'Warm-up plan' },
    });
  else if (isLongform(db.settings)) lines.push({ key: 'post', done: false, title: 'No long video is up yet', detail: 'Your AI makes the next one in Krypt Editor and uploads it during a run.', fix: { kind: 'long', label: 'Long videos' } });
  else lines.push({ key: 'post', done: false, title: 'No post is planned', detail: 'No platform has a post in its plan for the next 30 days. Posts a day and the daily limits are set on the Accounts page.', fix: { kind: 'targets', label: 'Accounts' } });

  return { lines, done: lines.filter((l) => l.done).length, posted, unfinished, firstPost, runner, canRun };
}
