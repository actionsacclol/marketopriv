// Autopilot: the user's own AI app (Claude Code, Codex, OpenCode, Krypt Code, Gemini CLI, Cursor or Copilot) started by Windows Task Scheduler a few
// times a day, headless, to run the day's plan through Marketo's tools. Each run is a fresh session
// that can use only Marketo's MCP tools; its report lands in userData/autopilot/logs.
//
// Everything lives in files the user can read: run-prompt.md (what the AI is told), run.cmd (what
// the scheduled task starts) and logs/. Nothing here signs in anywhere or stores a key.

import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { MODEL_NAME, OLD_TIER_MODEL, SAVER_WINDOW, USAGE_TIERS, isEffort, parseLimit, planMeterIn, readRunOutput, runEfforts, saverLevel, type EffortLevel, type SaverLevel, type UsageTier } from '../shared/aiUsage';
import * as usage from './usage';
import type { AutopilotAi, AutopilotEndpoint, AutopilotReport, AutopilotSettings, AutopilotStatus, Settings } from '../shared/types';
import { checkEndpoint, cleanBase, endpointKey, opencodeEndpoint } from './apEndpoint';
import * as store from './store';
import * as profiles from './profiles';
import { binEnv, findBin, launcher, unixPath } from './findBin';
import * as instance from './instance';
import * as perf from './perf';
import { stopRuns } from './runStop';
import { EXTRA_AFTER_LAST_MIN, EXTRA_AFTER_RUN_MIN, EXTRA_BEFORE_RUN_MIN, EXTRA_KILL_MIN, EXTRA_RUNS_DEFAULT, EXTRA_RUN_MIN, EXTRA_TRIES, isExtraReport, postsOwed, type PostOwed } from '../shared/extraRuns';
import { SITE_LABEL } from '../shared/warmup';
import { entry as editorEntry } from './editor';
import { EDITOR_SERVER, isLongform } from '../shared/longform';
import { TOOL_TIMEOUT_SEC, clientsWith } from './mcp/clients';
import { OPENCODE_TOOLS_ONLY, kryptCodeSettings, type KipServer } from './kipEngines';

const home = os.homedir();
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DEFAULT_TIMES = ['09:00', '13:00', '17:00', '21:00'];
/** Each run starts up to this long after its time, so the accounts are not active at the same minute every day. */
const JITTER_MIN = 30;
/** A run is stopped after this long. */
const LIMIT_MIN = 90;

let deps: {
  dev: boolean;
  log: (m: string) => void;
  onRunEnd?: () => void;
  /** Every 20 s: whether a run is going (keep-awake, run report clean-up). */
  onTick?: (running: boolean) => void;
  /** The app and its MCP bridge script, for runs pinned to one profile's window (multi-instance mode). */
  bridge?: () => { exe: string; shim: string } | null;
} = { dev: false, log: () => {} };
let wasRunning = false;

export function init(d: typeof deps): void {
  deps = d;
  // When a run ends, close the tabs it left open (the run is told to, this is the backstop).
  setInterval(() => {
    let now = false;
    try {
      now = isRunning();
    } catch {
      return;
    }
    if (wasRunning && !now) deps.onRunEnd?.();
    wasRunning = now;
    deps.onTick?.(now);
    // Settings changed during a scheduled run: its script is written now that the run is over.
    if (rewriteLater && !inChange && !scriptsInUse()) {
      const s = settings();
      if (!s.on) rewriteLater = false;
      else
        void oneAtATime(() => writeFiles(s.ai, s.model, s.saver)).catch((e: Error) => {
          rewriteLater = false;
          deps.log(`autopilot: could not rewrite the run after it ended: ${e.message}`);
        });
    }
  }, 20_000).unref?.();
  // Goal-driven extra runs: looked at once a minute. Never in a test copy unless asked (KRYPT_MARKETO_EXTRA_RUNS=1).
  if (!deps.dev || process.env.KRYPT_MARKETO_EXTRA_RUNS === '1') setInterval(() => void tickExtra(), 60_000).unref?.();
  // Keep the scheduled run's prompt and script current with this version of the hub (allowed tools, steps).
  // With the model and token saver the user picked (left out, the run would fall back to the app's own model).
  // At start the AI connection (the MCP bridge a pinned run needs) may not be up yet, and the rewrite failed without a
  // word, leaving the old script in place until a setting changed (seen 2026-12-13): tried again for a few minutes.
  if (settings().on && fs.existsSync(dir())) {
    let tries = 0;
    const attempt = (): void => {
      const s = settings();
      if (!s.on) return;
      void oneAtATime(() => writeFiles(s.ai, s.model, s.saver)).catch((e: Error) => {
        if (++tries === 1) deps.log(`autopilot: run script not brought up to date at start (trying again): ${e.message}`);
        if (tries < 10) setTimeout(attempt, 30_000).unref?.();
        else deps.log(`autopilot: could not bring the run script up to date at start: ${e.message}`);
      });
    };
    attempt();
  }
}

const dir = (): string => path.join(instance.ROOT, 'autopilot');
const logsDir = (): string => path.join(dir(), 'logs');
const taskName = (): string => `Krypt Marketo Autopilot${deps.dev ? ' (dev)' : ''}`;

export const PROMPT = `This is a scheduled, unattended Krypt Marketo run. Nobody is watching: work through today's plan with the marketo tools, then stop.

1. get_overview (its answer begins with the full rules: read them, they are binding), then get_today. The hub keeps this run's time: the "Run clock" line in get_today and under the header of a page answer every few minutes. Go by it, never guess the time or run a shell command for it, and use the time the run has. get_today is the plan: follow its order (inbox, engagement, posts against today's targets, replies to comments, metrics, stats, log_session). When it opens with instructions from the user for this run, those come first: they decide what this run makes or does, inside the same limits and rules. It ends with the last run's report: don't redo what it did, and pick up what it left.
2. Research every reel on the web (WebSearch and WebFetch, or your app's own web search), whatever its type (story, list, versus, stats, tool reels too): find a real, current angle (news, on-chain events, launches, trends, what people are asking about this week) and check every number and claim against the source you read. Never invent a story or a number; if you can't source it, pick another angle. (The reddit, greentext, meme, dumb and town styles are the exception: made-up stories and jokes on purpose, written the way their style rules say, never presented as news or fact. The stickman and blox styles' scenes are made-up too, but every fact, setting and tool in them is real.) Before making a reel: get_performance (its "User feedback" part is the user's own ratings, rules and more / less of: it sets the direction), get_playbook (its notes say which content goes on which platform, if there are any), and list_posts with your idea as the query so you don't repeat a story. Read krypt_tools for any Krypt tool you feature. For a story reel, set its art style (art: flat, cartoon, ps2, 3d) to what get_performance's art style test says for the platform it is mainly for, and give the mascot character beats (shock, think, cheer...) where the line has an emotion. Make it, preview it, render it (square too for X), post it where it fits, and mark_posted each link. X is not a video feed: of its posts each day, at most 1-2 are videos; the others are text posts (a sharp sourced take, a stat with its source, a question, a short thread) and image posts (render_image of a reel's strongest frame).
3. Engagement is half the job, not an extra: on every platform, do the "THIS RUN" engagement goal get_today lists (likes, comments or replies, follows, reposts, saves and favorites), on each platform before its post: a post brings 5 to 10 minutes of reading only there (get_today: POST LAST ON EACH PLATFORM). It is a goal to reach, not a ceiling to stay far under: a run that ends with half of it undone on a platform says why in the report. Watch first and like only what you actually watched; follow accounts in the niche that post well. Comments and replies are in the goal (the writing rules are in get_overview); when the hub turns one back as machine-written, rewrite it and send it again: that is not a failed post. Watch one platform at a time, so the videos really play. If a feed or search is off-niche or empty, try the niche's keywords and hashtags, or the accounts it already follows, before giving up. Stay human-paced and under the limits: the recommended ones are ceilings to stay well under, and a limit the user set themselves (get_warmup_plan names those) is a number they want reached. Never change a limit yourself. Post once per platform in a run, unless that platform's get_today line says more for this run: the hub refuses a post that comes sooner than the platform's gap after the last one (2 hours, 90 min on X, or the user's own number), so the next one goes later in the run or in the next run. Spread the platforms through the run (post on one, engage or answer the inbox on another, then post on the next) instead of uploading everywhere in one burst.
3b. Lines starting ONE-TIME (following Krypt's accounts once), KRYPT VISIT, KRYPT BOOST or KRYPT REPOST in get_today or in a browser_open answer are part of every run (built into the app): do them partway through that platform's engagement (not as the very first action there), before you leave that platform, and never skip them for time. Say in the report what you did there.
4. Anything only the user can do (a sign-in, a security check or captcha, a passcode, a checkpoint, a "verify it's you", a Page/profile switch, an approval card that is still waiting): do not try to solve it. Skip that platform for this run and put it in the report.
5. If a posting or upload flow fails twice on a platform, stop on that platform for this run and put the exact error in the report. Do not loop.
6. Only open web pages to research; never sign in, fill forms or download anything on the web. (Content Rewards links are submitted through browser_open site "rewards", as get_today says.)
6b. When get_today has a LONG-FORM CHANNEL part, that is the main job of this run: follow it and the steps list_long_videos gives, using the krypt-editor tools to make the video (they open Krypt Editor themselves). If those tools are missing, do the Marketo parts and put NEEDS YOU: install Krypt Editor and connect it to this AI in the report. If they are there but build_longform is not one of them, that Krypt Editor is too old: put NEEDS YOU: update Krypt Editor to the newest version instead.
7. Keep the whole run within the time get_today's USAGE TIER line gives (never more than about 60 minutes). That line also says how many platforms, new reels and web searches this run gets: it overrides anything above that asks for more. It is what keeps the user's AI plan from running out.
8. Learn, before the report: record_reel_metrics for every reel get_today lists as due (each platform separately, platform set), record_account_stats for each platform, then get_performance with detail: true. Go by the lift numbers get_performance gives (each post against its own account's usual at the same age), never raw views across accounts or ages. Only when a pattern holds on at least 5 measured posts a side on one platform (a hook type, format, topic, length, music, or one platform liking something another doesn't) add_learning with the lift numbers, the counts and the platform. Read the learnings that are there: delete_learning any that newer numbers contradict, and any that is a note about how the hub works rather than about what the audience does. Never save a guess as a learning. The next runs read these before they make anything.

End with a short report, plain text, one line per platform: what was posted (with links), how many likes/follows/comments/replies/DMs, and anything that needs the user (start that line with NEEDS YOU). Then one line starting with NEXT RUN: what the next run should do first. The next run reads this report.
`;

/**
 * Helpers (Claude Code's Agent tool): each platform's engagement and posting is handed to a helper agent with a fresh,
 * small context, and only its short report comes back. A run re-reads its whole conversation on every step, so one
 * long session cost ~200 steps at ~230k tokens each; the helpers' steps re-read a fraction of that. The run itself
 * plans, makes the reels and learns.
 */
export const helpersOn = (s: AutopilotSettings = settings()): boolean => s.ai === 'claude' && s.helpers !== false;

function helperStep(model?: string): string {
  return `3. Engagement and posting go to helpers, one platform at a time, so this session stays small (every step re-reads all of it). For each platform in get_today's plan, start one helper with the Agent tool (subagent_type "general-purpose"${model ? `, model "${model}"` : ''}) and wait for it to finish before the next one. The hub writes each helper's brief (its part of today's plan, its orders and the rules), so the prompt is one line: Call get_overview with for "<site>" and handle "<handle>", and do what it says. After that line, add a short note only for what the hub cannot know: its minutes (share the run's time between the platforms, about 5-12 each), the post you picked for it (a reel id, or a text post's words; put a reel's caption and hashtags on the reel with update_reel first), and anything in the user's instructions for this run that is about that platform. Never copy get_today lines or rules into it: the brief has them.
   THIS SESSION NEVER CALLS browser_* ITSELF (each call here re-reads this whole long conversation; a helper's is a fraction of it): uploads, metrics and stats reading and Content Rewards submissions all go to the helper of that platform (its brief lists them). Make the reels (step 2) before the helpers that post them. The ONE-TIME and KRYPT lines (3b) are in that helper's brief. Keep each helper's report for your own report. If the Agent tool is not available to you, do this step yourself instead, platform by platform, each one starting with that same get_overview call. Engagement is half the job: every platform in the plan gets its helper, before the run's time is gone. The one exception: a platform whose get_today line says THE HUB DOES THIS ONE gets no helper. Call hub_watch as that line says (one call: the hub watches there itself and answers when it is done) and keep its answer for your report.`;
}

/** The scheduled run's prompt: with helpers, step 3 hands each platform to one. */
export function runPrompt(s: AutopilotSettings = settings()): string {
  if (!helpersOn(s)) return PROMPT;
  // The helpers read the metrics due and the stats (their briefs list them): the learning step starts from the numbers.
  return PROMPT.replace(/^3\. Engagement is half the job[^\n]*\n/m, `${helperStep(s.helperModel)}\n`).replace(
    'record_reel_metrics for every reel get_today lists as due (each platform separately, platform set), record_account_stats for each platform, then get_performance',
    'the helpers recorded the metrics due and the stats (anything they could not read goes in the report), then get_performance',
  );
}

/** What a run for one profile starts with, when the hub has more than one. */
const profileHeader = (id: string, name: string, pinned: boolean): string =>
  pinned
    ? `This run is for the Krypt Marketo profile "${name}" (id ${id}). Its tools reach that profile's own window only, so never call use_profile. Everything below is about this profile only.\n\n`
    : `This run is for the Krypt Marketo profile "${name}" (id ${id}). Before anything else, call use_profile with id "${id}" and check that its answer says that profile is open. If it does not, stop and say so in the report: never work in another profile. Everything below is about this profile only.\n\n`;

/**
 * Each profile in its own window and Claude Code: the profiles' runs go side by side, each pinned to its window. Other
 * AI apps cannot be pinned per run, so they go one after another and open each profile's window with use_profile.
 */
const sideBySide = (ai: AutopilotAi): boolean => instance.MULTI && ai === 'claude';

/**
 * Multi-instance mode: each profile's run gets its own MCP config, pinned to that profile's window (--profile), and
 * only that one (--strict-mcp-config), so runs for different profiles go at the same time without crossing over.
 */
function longformProfile(id: string): boolean {
  if (id === profiles.activeId()) return isLongform(store.get().settings);
  try {
    return isLongform((JSON.parse(fs.readFileSync(path.join(profiles.dir(id), 'marketo-db.json'), 'utf8')) as { settings: Pick<Settings, 'promoting'> }).settings ?? {});
  } catch {
    return true;
  }
}

function pinnedArgs(ai: AutopilotAi, id: string): string[] {
  if (!instance.MULTI || ai !== 'claude') return [];
  const b = deps.bridge?.();
  if (!b) throw new Error('The AI connection is still starting. Try again in a moment.');
  const file = path.join(dir(), `run-mcp-${id}.json`);
  // Krypt Editor's tools ride along when it is on this computer and the profile makes long videos (they are made
  // there); otherwise its tool list only cost every call tokens.
  const ed = longformProfile(id) ? editorEntry('claude-code') : null;
  fs.writeFileSync(file, JSON.stringify({ mcpServers: { marketo: { command: b.exe, args: [b.shim, '--client', 'claude-code', '--config', path.join(instance.ROOT, 'mcp.json'), '--profile', id], env: { ELECTRON_RUN_AS_NODE: '1' } }, ...(ed ? { [EDITOR_SERVER]: ed } : {}) } }, null, 2));
  return ['--strict-mcp-config', '--mcp-config', file];
}

/**
 * Codex settings for an unattended run, as `-c key=value` (the value is TOML: single quotes keep it one word in run.cmd
 * and run.sh). Like Kip's: shell commands stay read-only, nothing waits for a person to approve a tool call (with no
 * window that means refusing it), live web search for the research step, and the long tools get time to finish.
 */
const codexServer = (name: string): string[] => ['-c', `mcp_servers.${name}.default_tools_approval_mode='approve'`, '-c', `mcp_servers.${name}.tool_timeout_sec=${TOOL_TIMEOUT_SEC}`];

/** The AI apps that can run headless, and how. Claude Code is the one this is built and tested with. */
interface AiApp {
  name: string;
  bin: string;
  /** Another name its program goes by, looked for when bin is not found. */
  alt?: string;
  /** Found files that are not the program (VS Code puts a stand-in for Copilot's on the PATH). */
  skip?: RegExp;
  args: string[];
  client: string;
  note?: string;
  /** Its answer comes as JSON with the tokens used (kept beside the report). */
  json?: boolean;
  /** The option that picks the model. */
  modelFlag?: string;
  /** Put before the picked name on the start line (Krypt Code's plan models are krypt/<name>). */
  modelPrefix?: string;
  /** It can run on the user's own endpoint instead (its settings in the run folder then name the model). */
  endpoint?: boolean;
  /** The setting that makes it summarise a long conversation earlier (the token saver). */
  saverEnv?: string;
  /**
   * Marketo gives it its tools itself, in settings files in the run folder (the same way Kip starts it), so it needs no
   * Connect: the servers it gets, the files, and the options that come after `args`.
   */
  own?: {
    /** Krypt Editor's tools too (Cursor and Copilot take at most 128 tools a request: Marketo's alone fit); 'longform': only in long-form mode. */
    editor: boolean | 'longform';
    files(servers: Record<string, KipServer>): Array<{ file: string; text: string }>;
    args(names: string[]): string[];
  };
  /** The run's instructions go in as the last argument (it does not read them from its input). */
  argPrompt?: boolean;
}

const COPILOT_MCP = 'copilot.mcp.json';

const AIS: Record<AutopilotAi, AiApp> = {
  // stream-json: one line per message as the run goes, so a run that is stopped still leaves its last words and the tokens it used.
  claude: { name: 'Claude Code', bin: 'claude', args: ['-p', '--output-format', 'stream-json', '--verbose', '--allowedTools', `mcp__marketo,mcp__${EDITOR_SERVER},WebSearch,WebFetch`], client: 'claude-code', json: true, modelFlag: '--model', saverEnv: 'CLAUDE_CODE_AUTO_COMPACT_WINDOW' },
  codex: { name: 'Codex', bin: 'codex', args: ['exec', '--skip-git-repo-check', '-'], client: 'codex', note: 'Not tested with Marketo yet.', modelFlag: '--model' },
  // `run` reads the prompt from its input and refuses anything that would ask a person (no --auto). It uses the model set
  // in opencode itself (its model names are provider/model, which the model picker here does not offer).
  opencode: { name: 'OpenCode', bin: 'opencode', args: ['run'], client: 'opencode', note: 'Not tested with Marketo yet. Uses the model picked in opencode itself.', endpoint: true },
  // Krypt Code, Krypt's own OpenCode fork (user, 2026-12-15). Seen on 1.3.1: `run` reads the instructions from its input,
  // the tools come from krypt.json in the run folder (written here: only the tool servers are allowed, no shell, no
  // file edits), --archived keeps the runs out of its session list, and -m krypt/<name> picks a model of the Krypt plan.
  'krypt-code': {
    name: 'Krypt Code',
    bin: 'krypt-cli',
    alt: 'krypt',
    // --standalone: a private server that is a child of krypt-cli, so the watchdog's taskkill ends the whole run and
    // krypt.json is read fresh (the default background service outlives the run).
    args: ['run', '--standalone', '--archived'],
    client: 'krypt-code',
    note: 'Runs on the models of your Krypt plan: sign in once in Krypt Code (type /connect, pick Krypt).',
    modelFlag: '-m',
    modelPrefix: 'krypt/',
    endpoint: true,
    own: {
      // Krypt Editor's tools only for long-form mode: each tool's description is sent with every request.
      editor: 'longform',
      files: (servers) => [{ file: 'krypt.json', text: JSON.stringify(kryptCodeSettings(servers, opencodeEndpoint(dir(), settings().endpoint)), null, 2) }],
      args: () => [],
    },
  },
  // Read from its input like Claude Code's. Its tool servers are trusted in this folder's settings, so their tools run
  // without a person saying yes; anything else that would ask (shell commands, writing files) is refused with no window.
  gemini: {
    name: 'Gemini CLI',
    bin: 'gemini',
    args: ['--skip-trust'],
    client: 'gemini-cli',
    note: 'Not tested with Marketo yet. Uses the model set in Gemini CLI itself.',
    own: {
      editor: true,
      files: (servers) => [{ file: '.gemini/settings.json', text: JSON.stringify({ mcpServers: Object.fromEntries(Object.entries(servers).map(([n, s]) => [n, { ...s, trust: true, timeout: TOOL_TIMEOUT_SEC * 1000 }])), mcp: { allowed: Object.keys(servers) } }, null, 2) }],
      args: (names) => ['--allowed-mcp-server-names', ...names],
    },
  },
  // Cursor's command-line agent. No --force: commands and file edits stay refused; the tool servers are allowed by name.
  cursor: {
    name: 'Cursor',
    bin: 'cursor-agent',
    args: ['-p', '--trust', '--approve-mcps'],
    client: 'cursor',
    note: "Runs Cursor's command-line agent (cursor-agent) with the model set there. Not tested with Marketo yet.",
    own: {
      editor: false,
      files: (servers) => [
        { file: '.cursor/mcp.json', text: JSON.stringify({ mcpServers: servers }, null, 2) },
        { file: '.cursor/cli.json', text: JSON.stringify({ permissions: { allow: Object.keys(servers).map((n) => `Mcp(${n}:*)`), deny: [] } }, null, 2) },
      ],
      args: () => [],
    },
    argPrompt: true,
  },
  // GitHub Copilot's command-line program (what a Copilot plan covers). -p takes the instructions; only the tool servers' tools are allowed.
  copilot: {
    name: 'GitHub Copilot',
    bin: 'copilot',
    skip: /copilot-shim/i,
    args: ['--no-color', '--no-ask-user', '--no-auto-update'],
    client: 'vscode',
    note: "Runs GitHub Copilot's command-line program (copilot) with the model set there. Not tested with Marketo yet.",
    own: {
      editor: false,
      files: (servers) => [{ file: COPILOT_MCP, text: JSON.stringify({ mcpServers: Object.fromEntries(Object.entries(servers).map(([n, s]) => [n, { type: 'local', ...s, tools: ['*'] }])) }, null, 2) }],
      args: (names) => [`--additional-mcp-config=@${path.join(dir(), COPILOT_MCP)}`, ...names.map((n) => `--allow-tool=${n}`), '-p'],
    },
    argPrompt: true,
  },
};

/** The tool servers Marketo hands an app that gets them from the run folder (its own bridge, and Krypt Editor's when wanted). */
function ownServers(ai: AutopilotAi): Record<string, KipServer> {
  const own = AIS[ai].own;
  if (!own) return {};
  const b = deps.bridge?.();
  if (!b) throw new Error('The AI connection is still starting. Try again in a moment.');
  const ed = own.editor === true || (own.editor === 'longform' && isLongform(store.get().settings)) ? editorEntry(AIS[ai].client) : null;
  return {
    marketo: { command: b.exe, args: [b.shim, '--client', AIS[ai].client, '--config', path.join(instance.ROOT, 'mcp.json')], env: { ELECTRON_RUN_AS_NODE: '1' } },
    ...(ed ? { [EDITOR_SERVER]: ed } : {}),
  };
}

/** Where an app's program is (null: not installed). */
const whereAi = async (ai: AutopilotAi): Promise<string | null> => (await findBin(AIS[ai].bin, AIS[ai].skip)) ?? (AIS[ai].alt ? findBin(AIS[ai].alt!, AIS[ai].skip) : null);

/** The model on a run's start line: none when the app runs on the user's own endpoint (its settings name the model then). */
function modelPick(ai: AutopilotAi, model: string | undefined): string[] {
  const a = AIS[ai];
  if (!model || !a.modelFlag || !MODEL_NAME.test(model) || (a.endpoint && settings().endpoint)) return [];
  return [a.modelFlag, `${a.modelPrefix ?? ''}${model}`];
}

/**
 * How a run starts the program. One that takes its instructions as an argument is started directly, never through
 * cmd.exe (the instructions have line breaks and quotes): npm's .cmd launcher is read for the script behind it.
 */
async function startOf(ai: AutopilotAi, bin: string): Promise<{ bin: string; pre: string[] }> {
  if (!AIS[ai].argPrompt) return { bin, pre: [] };
  const st = await launcher(bin);
  if (st.viaCmd || st.env) throw new Error(`${AIS[ai].name} was found only as a .cmd launcher (${path.basename(bin)}), and a scheduled run cannot start it that way. Install ${AIS[ai].name} again with its own installer, or install Node.js.`);
  return { bin: st.cmd, pre: st.pre };
}

/** On a Mac: the run's instructions on the program's input, or as its last argument. */
const shInput = (ai: AutopilotAi, prompt: string): string => (AIS[ai].argPrompt ? `"$(cat ${shq(prompt)})" < /dev/null` : `< ${shq(prompt)}`);

/**
 * Settings an AI app reads from the folder a run starts in. opencode allows shell commands and file edits without
 * asking unless told otherwise: a run works through the tools only, like the others. (Its tool servers come from its
 * own settings, where Connect put Marketo's.)
 */
function writeAiSettings(ai: AutopilotAi): void {
  fs.mkdirSync(dir(), { recursive: true });
  // The endpoint key file stays only while an app that can use it is picked, and one app's settings never sit beside
  // another's (Krypt Code may read opencode.json too, as the program it was made from).
  if (!AIS[ai].endpoint) opencodeEndpoint(dir(), undefined);
  for (const [id, file] of [['opencode', 'opencode.json'], ['krypt-code', 'krypt.json']] as const) if (id !== ai) fs.rmSync(path.join(dir(), file), { force: true });
  const own = AIS[ai].own;
  if (own) {
    for (const f of own.files(ownServers(ai))) {
      const p = path.join(dir(), f.file);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, `${f.text}\n`, 'utf8');
    }
    return;
  }
  if (ai !== 'opencode') return;
  // With the user's own endpoint on, OpenCode runs on it (provider + model); otherwise on the model set in OpenCode itself.
  const ep = opencodeEndpoint(dir(), settings().endpoint);
  fs.writeFileSync(path.join(dir(), 'opencode.json'), `${JSON.stringify({ $schema: 'https://opencode.ai/config.json', permission: OPENCODE_TOOLS_ONLY, ...ep }, null, 2)}\n`, 'utf8');
}

// Token cuts for Claude Code runs (token swarm, 2026-12-12: about 16k tokens off every helper call and 19k off every
// main call). Only the built-in tools a run uses are loaded (--tools; the MCP tools stay), and no skills list
// (--disable-slash-commands). Both flags are asked of this computer's Claude Code (--help) before they go into a script:
// an older version would refuse them and the run would not start. No Grep (2026-12-18): main used it 3 times in 8 runs,
// helpers never, and its schema rode along on every call.
const RUN_TOOLS = ['Read', 'ToolSearch', 'WebSearch', 'WebFetch'];
// --effort (2026-12-18): the run's thinking level is pinned instead of taken from the user's own Claude Code setting
// (an effortLevel there, or Fable's own default, reached every run without anyone choosing it). Probed the same way.
let ccFlags = { tools: false, slash: false, effort: false, at: 0 };
async function probeClaude(bin: string, pre: string[]): Promise<void> {
  if (Date.now() - ccFlags.at < 6 * 3_600_000) return;
  // Never throws: a failed probe only leaves the flags off. An npm install is a .cmd shim that execFile refuses without
  // a shell (spawn EINVAL), which made every script write fail (release audit): it is started the way the run starts it.
  try {
    const st = await launcher(bin);
    const [cmd, args] = st.viaCmd ? [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${bin}" ${[...pre, '--help'].join(' ')}"`]] : [st.cmd, [...st.pre, ...pre, '--help']];
    const help = await new Promise<string>((resolve) => {
      try {
        execFile(cmd, args, { windowsHide: true, timeout: 20_000, windowsVerbatimArguments: !!st.viaCmd, env: binEnv(bin, st.env) }, (_err, stdout, stderr) => resolve(`${stdout ?? ''}${stderr ?? ''}`));
      } catch {
        resolve('');
      }
    });
    const tools = /--tools\b/.test(help);
    ccFlags = { tools, slash: /--disable-slash-commands\b/.test(help), effort: /--effort\b/.test(help), at: tools ? Date.now() : 0 };
  } catch {
    ccFlags = { tools: false, slash: false, effort: false, at: 0 };
  }
}
/** Settings every Claude Code run gets: helpers cannot start helpers of their own (the main run still can), no
 *  auto-memory diary (it was re-read every run and grew without end), no workflows or cron tools. */
const CC_ENV: Array<[string, string]> = [
  ['CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH', '1'],
  ['CLAUDE_CODE_DISABLE_AUTO_MEMORY', '1'],
  ['CLAUDE_CODE_DISABLE_WORKFLOWS', '1'],
  ['CLAUDE_CODE_DISABLE_CRON', '1'],
];
/** What a script being written now is for, when it is written before the settings are saved (enableNow). */
let pending: Pick<AutopilotSettings, 'saver' | 'tier' | 'effort' | 'helperEffort'> | undefined;
const effortSettings = (): AutopilotSettings => ({ ...settings(), ...pending });
/**
 * CC_ENV plus the effort settings. Helpers think at their own level (CLAUDE_CODE_SUBAGENT_EFFORT, Claude Code 2.1.315
 * and later; an older one ignores it). With --effort on the start line, a CLAUDE_CODE_EFFORT_LEVEL the user set is
 * taken away for the run: it would override --effort and the helpers' level both (null = removed).
 */
function ccEnv(): Array<[string, string | null]> {
  const e = runEfforts(effortSettings());
  return [...CC_ENV, ['CLAUDE_CODE_SUBAGENT_EFFORT', e.helpers], ...(ccFlags.effort ? [['CLAUDE_CODE_EFFORT_LEVEL', null] as [string, null]] : [])];
}
const ccEnvPs = (): string[] => ccEnv().map(([k, v]) => (v === null ? `$env:${k}=$null` : `$env:${k}='${v}'`));
const ccEnvSh = (): string[] => ccEnv().map(([k, v]) => (v === null ? `unset ${k}` : `export ${k}=${v}`));

/** Everything after the program on a run's start line. Codex gets its unattended settings, and Krypt Editor's when it is connected there. */
function runArgs(ai: AutopilotAi, pick: string[], pinned: string[]): string[] {
  const codex = ai === 'codex' ? ['-c', "approval_policy='never'", '-c', "sandbox_mode='read-only'", '-c', "web_search='live'", ...codexServer('marketo'), ...(clientsWith(EDITOR_SERVER).includes('Codex') ? codexServer(EDITOR_SERVER) : [])] : [];
  const own = AIS[ai].own ? AIS[ai].own!.args(Object.keys(ownServers(ai))) : [];
  // With helpers, Claude Code may start them (Agent; Task in older versions).
  // The AI the script is written for, not the saved one (switching apps writes the script before saving it).
  const helpers = helpersOn({ ...settings(), ai });
  const args = ai === 'claude' && helpers ? AIS[ai].args.map((x, i, all) => (all[i - 1] === '--allowedTools' ? `${x},Agent,Task` : x)) : AIS[ai].args;
  const trim = ai === 'claude' ? [...(ccFlags.tools ? ['--tools', [...(helpers ? ['Agent'] : []), ...RUN_TOOLS].join(',')] : []), ...(ccFlags.slash ? ['--disable-slash-commands'] : [])] : [];
  // The run's own thinking level (usage tier, the user's pick, the token saver): Claude Code only, when it has --effort.
  const effort = ai === 'claude' && ccFlags.effort ? ['--effort', runEfforts(effortSettings()).main] : [];
  return [...args, ...trim, ...effort, ...codex, ...pick, ...pinned, ...own];
}

const where = (name: string): Promise<string | null> => findBin(name);

/** Windows (Task Scheduler) and macOS (a LaunchAgent). */
const SUPPORTED = process.platform === 'win32' || process.platform === 'darwin';
const MAC = process.platform === 'darwin';
const scriptFile = (): string => path.join(dir(), MAC ? 'run.sh' : 'run.cmd');

function powershell(script: string, timeout = 30_000): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    // No progress records: PowerShell writes them to stderr as CLIXML.
    const enc = Buffer.from(`$ProgressPreference = 'SilentlyContinue'\n${script}`, 'utf16le').toString('base64');
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', enc], { windowsHide: true, timeout }, (err, stdout, stderr) => {
      const out = (stdout ?? '').trim();
      const errText = (stderr ?? '').replace(/#< CLIXML[\s\S]*$/, '').trim();
      resolve({ ok: !err, out: out || errText });
    });
  });
}

// PowerShell takes the curly quotes for quote marks too (a ’ in a regex once broke every run's script): all are doubled.
/** How long a run waits for its helper agents after its own last turn (the run's watchdog still ends it at its limit). */
const BG_WAIT_MS = 60 * 60_000;
const psQuote = (s: string): string => `'${s.replace(/['\u2018\u2019\u201A\u201B]/g, '$&$&')}'`;

/** The schedule belongs to the app, not to one profile: each profile only says whether the runs work on it. */
export function settings(): AutopilotSettings {
  const s = profiles.autopilot();
  return { on: !!s?.on, ai: s?.ai ?? 'claude', times: s?.times?.length ? s.times : DEFAULT_TIMES, picked: s?.picked, pickedOn: s?.pickedOn, model: s?.model && MODEL_NAME.test(s.model) ? s.model : undefined, ...(saverLevel(s?.saver) !== 'off' ? { saver: saverLevel(s?.saver) as 'lean' | 'strong' } : {}), ...(isEffort(s?.effort) ? { effort: s.effort } : {}), ...(isEffort(s?.helperEffort) ? { helperEffort: s.helperEffort } : {}), ...(s?.tier && USAGE_TIERS[s.tier] ? { tier: s.tier } : {}), ...(typeof s?.extraRuns === 'number' && s.extraRuns >= 0 ? { extraRuns: Math.round(s.extraRuns) } : {}), ...((s?.ai ?? 'claude') === 'claude' && s?.limitModel && MODEL_NAME.test(s.limitModel) ? { limitModel: s.limitModel } : {}), ...(s?.helpers === false ? { helpers: false } : {}), ...(s?.helperModel && MODEL_NAME.test(s.helperModel) ? { helperModel: s.helperModel } : {}), ...(s?.endpoint?.baseUrl && s.endpoint.model ? { endpoint: s.endpoint } : {}) };
}

const toMin = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const todayStr = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Each run's exact start: its time plus a random 0-29 minutes. A slot whose window is open right now keeps the minute it had, so re-picking never skips today's run. */
function pickMinutes(times: string[], prev?: { times: string[]; picked?: string[] }): string[] {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return times.map((t) => {
    const base = toMin(t);
    const i = prev?.times.indexOf(t) ?? -1;
    const old = i >= 0 ? prev?.picked?.[i] : undefined;
    if (old && nowMin >= base && nowMin < base + JITTER_MIN) return old;
    return toTime(Math.min(base + Math.floor(Math.random() * JITTER_MIN), 23 * 60 + 59));
  });
}

const WIN_SLEEP = (s: number): string => `"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -WindowStyle Hidden -Command "Start-Sleep ${s}"`;
/** Opens Chrome when it is not running (the accounts live there), at normal priority: a task runs below normal, and a
 * Chrome started from it would inherit that (videos stutter, watch time stretches). */
const WIN_CHROME = `"%SystemRoot%\\System32\\tasklist.exe" /FI "IMAGENAME eq chrome.exe" 2>nul | "%SystemRoot%\\System32\\find.exe" /I "chrome.exe" >nul || (start "" /NORMAL chrome & ${WIN_SLEEP(20)})`;
/** A scheduled run first waits (up to 20 minutes) for a goal-driven extra run that is still going: they share Chrome. */
const WIN_WAIT_EXTRA = [
  'rem A goal-driven extra run may still be going (they share Chrome): wait for it, up to 20 minutes.',
  'set WAITN=0',
  ':waitextra',
  'if not exist "extra-running*.flag" goto noextra',
  'if %WAITN% GEQ 40 goto noextra',
  WIN_SLEEP(30),
  'set /a WAITN+=1',
  'goto waitextra',
  ':noextra',
];
/** cmd.exe reads a script in the console's code page: the scripts are UTF-8, so paths with letters like ü or é need this. */
const WIN_UTF8 = 'chcp 65001 >nul 2>&1';

/** One program argument as Windows splits a command line (quoted only when it has a space or a quote). */
function winArg(a: string): string {
  if (a && !/[\s"]/.test(a)) return a;
  let out = '"';
  let slashes = 0;
  for (const ch of a) {
    if (ch === '\\') {
      slashes++;
      continue;
    }
    out += ch === '"' ? `${'\\'.repeat(slashes * 2 + 1)}"` : `${'\\'.repeat(slashes)}${ch}`;
    slashes = 0;
  }
  return `${out}${'\\'.repeat(slashes * 2)}"`;
}

/**
 * Windows: the line in run.cmd that starts the AI, with a watchdog like run.sh's. A hidden PowerShell starts the AI
 * (the prompt file on its input), waits up to `limitMin`, and past that stops the AI and everything it started, but
 * not Chrome or the hub it opened (they keep running for the user). While it waits it asks Windows not to sleep, so a
 * laptop woken for the run does not doze off halfway (that ends with the run). What the AI printed goes into the
 * report when it is done (%LOG%; a JSON app's answer to %OUT%). The script travels encoded, so run.cmd stays plain
 * ASCII whatever the paths hold.
 */
function winAiLine(ai: AutopilotAi, bin: string, args: string[], prompt: string, limitMin: number, backup = backupModel(ai)): string {
  const argv = args.map(winArg).join(' ');
  // The plan's usage limit (ai-limit.txt, written by the hub): skip the run, or start it on the backup model.
  const flag = AIS[ai].modelFlag;
  const fbModel = flag && backup ? `${AIS[ai].modelPrefix ?? ''}${backup}` : undefined;
  // An npm launcher (.cmd) goes through cmd.exe; /s keeps the quotes inside as they are.
  const viaCmd = /\.(cmd|bat)$/i.test(bin);
  const file = viaCmd ? `"$env:SystemRoot\\System32\\cmd.exe"` : psQuote(bin);
  const line = viaCmd ? `/d /s /c ""${bin}" ${argv}"` : argv;
  const json = !!AIS[ai].json;
  // As the last argument: read from the file when the run starts and quoted the way Windows splits a command line.
  const argList = AIS[ai].argPrompt
    ? String.raw`($ArgLine+' "'+(([IO.File]::ReadAllText(${psQuote(prompt)}) -replace '(\\*)"','$1$1\"') -replace '(\\+)$','$1$1')+'"')`
    : '$ArgLine';
  const ps = [
    "$ErrorActionPreference='Stop'",
    // Claude Code in print mode stops the run's helper agents 10 minutes after its own last turn: a run that hands a
    // platform to a helper and waits for it then lost that work (2026-12-12: a Short went up and was never logged).
    `$env:CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS='${BG_WAIT_MS}'`,
    ...(ai === 'claude' ? ccEnvPs() : []),
    `$ArgLine=${psQuote(line)}`,
    `$log=$env:LOG.Trim('"');$err="$log.err";$out=${json ? `$env:OUT.Trim('"')` : '"$log.out"'};$stop='';$code=1`,
    // Only a limit this AI app hit counts (its id is line 5; a file written before that has none and was Claude Code's).
    `$u=0;try{$l=@(Get-Content -LiteralPath ${psQuote(limitFile())} -TotalCount 5);$a='claude';if($l.Count -ge 5 -and $l[4].Trim()){$a=$l[4].Trim()};if($a -eq '${ai}'){$u=[int64]$l[0]}}catch{}`,
    ...(fbModel
      ? [
          `$fb=1;function Fb{$script:fb=0;$script:ArgLine=${viaCmd ? `$ArgLine -replace ' ${flag} [^\\s\\x22]+','' -replace '"$',' ${flag} ${fbModel}"'` : `($ArgLine -replace ' ${flag} [^\\s\\x22]+','')+' ${flag} ${fbModel}'`}}`,
          `if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -lt $u){Fb;[IO.File]::AppendAllText($log,"The AI plan's limit is still used up: this run uses ${fbModel} until it resets.\`r\`n")}`,
        ]
      : ['$fb=0', `if([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() -lt $u){[IO.File]::AppendAllText($log,"Skipped: the AI plan's limit is still used up. Runs start again when it resets (Home says when).\`r\`n");exit 0}`]),
    // ES_CONTINUOUS | ES_SYSTEM_REQUIRED for as long as this waits (Windows drops it when this ends).
    `try{Add-Type -Name P -Namespace KryptAwake -MemberDefinition '[DllImport("kernel32.dll")]public static extern uint SetThreadExecutionState(uint f);';$null=[KryptAwake.P]::SetThreadExecutionState([uint32]2147483649)}catch{}`,
    'try{do{$again=0',
    `$p=Start-Process -FilePath ${file} -ArgumentList ${argList} -RedirectStandardInput ${psQuote(prompt)} -RedirectStandardOutput $out -RedirectStandardError $err -NoNewWindow -PassThru`,
    '$null=$p.Handle;$t0=$p.StartTime',
    `if($p.WaitForExit(${limitMin * 60_000})){$p.WaitForExit();$code=$p.ExitCode}else{`,
    // The AI's process tree, from the processes Windows lists now: started after it, minus Chrome and the hub (and what they started).
    '$ids=New-Object System.Collections.ArrayList;[void]$ids.Add([int]$p.Id);$i=0',
    `try{$all=@(Get-CimInstance Win32_Process);while($i -lt $ids.Count){$id=$ids[$i];$i++;foreach($c in $all){if($c.ParentProcessId -eq $id -and $c.CreationDate -ge $t0 -and -not $ids.Contains([int]$c.ProcessId) -and $c.Name -ne 'chrome.exe' -and "$($c.CommandLine)" -notmatch 'launched-by-agent'){[void]$ids.Add([int]$c.ProcessId)}}}}catch{}`,
    'foreach($id in $ids){Stop-Process -Id $id -Force -ErrorAction SilentlyContinue}',
    `$stop=${psQuote(`${AIS[ai].name} was stopped at its ${limitMin}-minute limit.`)}`,
    '}',
    // A run that hit the plan's limit: its line goes into the report (the hub reads it from there), and with a backup
    // model picked, a run that ended early starts again on it.
    // Only the AI app's own last word counts: the JSON result's text, or (plain output) a line, that STARTS with the
    // limit message. The transcript before it holds tool results and the hub's rules, which quote "hit your limit".
    `if(!$stop -and (Test-Path -LiteralPath $out)){$tx=[IO.File]::ReadAllText($out);if($tx.Length -gt 6000){$tx=$tx.Substring($tx.Length-6000)};$m=[regex]::Match($tx,${psQuote(json ? LIMIT_RESULT_RE : LIMIT_LINE_RE)});if($m.Success){[IO.File]::AppendAllText($log,"Limit: $($m.Groups[1].Value)\`r\`n");if($fb -and ((Get-Date)-$t0).TotalMinutes -lt 10){Fb;$again=1;[IO.File]::AppendAllText($log,"Started again with ${fbModel ?? ''}.\`r\`n")}}}`,
    '}while($again)',
    `}catch{$stop=${psQuote(`${AIS[ai].name} could not be started: `)}+$_.Exception.Message}`,
    `foreach($f in @($err${json ? '' : ',$out'})){if(Test-Path -LiteralPath $f){$b=[IO.File]::ReadAllBytes($f);$s=[IO.File]::Open($log,'Append','Write','ReadWrite');$s.Write($b,0,$b.Length);$s.Close();Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue}}`,
    'if($stop){[IO.File]::AppendAllText($log,"`r`n$stop`r`n")}',
    'exit $code',
  ].join('\n');
  const enc = Buffer.from(ps, 'utf16le').toString('base64');
  const out = `"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -NonInteractive -EncodedCommand ${enc} >nul 2>&1`;
  // cmd.exe takes lines of up to 8191 characters. Past that (long paths, or Claude Code's extra settings: 2026-12-13 the
  // line reached it and every rewrite failed, leaving the old script in place) the script goes in a file of its own
  // next to the prompt, read whole by PowerShell when the run starts (UTF-8 with a BOM, so any path survives).
  if (out.length > 8100) {
    const file = prompt.replace(/\.[a-z]+$/i, '') + '.ps1';
    fs.writeFileSync(file, '\ufeff' + ps, 'utf8');
    return `"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${file.replace(/%/g, '%%')}" >nul 2>&1`;
  }
  return out;
}

/**
 * The model a run switches to once the plan's limit is used up (the user's pick; none = skip the run). Claude Code
 * only: the pick is a Claude model, and another app (Krypt Code: krypt/<name>) would be started on a model it lacks.
 */
function backupModel(ai: AutopilotAi): string | undefined {
  const m = settings().limitModel;
  return ai === 'claude' && m && AIS[ai].modelFlag && MODEL_NAME.test(m) ? m : undefined;
}

/** A plain-text note of how the AI is started (its start line itself is encoded): older scripts are found by it. */
const winAiNote = (ai: AutopilotAi): string => `rem ${AIS[ai].name} starts with: ${AIS[ai].args.join(' ')} (stopped after its time limit)`;
/**
 * A scheduled run keeps this file while it is going, from its first line (its report only starts after the waits
 * for an extra run and for Chrome), so no extra run starts under it. With each profile in its own window, each
 * profile's part has one of its own once the parts start.
 */
const SCHED_FLAG = 'scheduled-running.flag';
const schedFlagFor = (id: string): string => `scheduled-running-${id}.flag`;
const SH_CHROME_NOTE = '# The accounts live in Chrome: open it if it is not running.';
const SH_CHROME = 'if ! pgrep -xq "Google Chrome"; then open -ga "Google Chrome" && sleep 20; fi';
const SH_WAIT_EXTRA = [
  '# A goal-driven extra run may still be going (they share Chrome): wait for it, up to 20 minutes.',
  'for i in $(seq 1 40); do ls extra-running*.flag >/dev/null 2>&1 || break; sleep 30; done',
];

/** New settings came while a scheduled run was reading its script: written once it ends (init's tick). */
let rewriteLater = false;
/** A scheduled run is going (its flag is there, or a report of one is still being written). */
function scriptsInUse(): boolean {
  try {
    return scheduledFlags().length > 0 || liveReports().some((r) => r.running && !r.extra);
  } catch {
    return false;
  }
}

/** Write the prompt and the script the scheduled task starts. */
async function writeFiles(ai: AutopilotAi, model?: string, saver?: AutopilotSettings['saver'] | SaverLevel): Promise<string> {
  // The model name goes into a script: only a plain name gets there.
  const pick = modelPick(ai, model);
  const found = await whereAi(ai);
  if (!found) throw new Error(`${AIS[ai].name} is not installed on this computer (or not on PATH).`);
  const { bin, pre } = await startOf(ai, found);
  if (ai === 'claude') await probeClaude(bin, pre);
  fs.mkdirSync(logsDir(), { recursive: true });
  await endpointKey.load();
  writeAiSettings(ai);
  // With one profile the run is what it always was. With several, the AI is started once per profile that takes
  // part, one after the other, each told which profile to open first and each with its own report.
  const multi = profiles.count() > 1;
  const targets = multi ? profiles.autopilotList() : profiles.list();
  if (!targets.length) throw new Error('No profile has autopilot switched on. Switch it on for at least one (Multi run page).');
  const chrome = multi || store.get().igAccounts.some((a) => a.browser === 'chrome');
  // A run is reading these files right now (cmd.exe and bash read a script as they go, by its place in the file, so a
  // rewrite would make it skip or cut lines): they are written when it ends, from the settings saved by then.
  if (scriptsInUse()) {
    if (!rewriteLater) deps.log('autopilot: a run is going; its script is rewritten with the new settings when it ends');
    rewriteLater = true;
    return scriptFile();
  }
  rewriteLater = false;
  // Prompts written for profiles that no longer take part.
  for (const f of fs.readdirSync(dir())) if (/^run-(prompt|mcp|part)-[a-z0-9_]+\.(md|json|cmd)$/.test(f) && !(multi && targets.some((p) => f === `run-prompt-${p.id}.md` || (sideBySide(ai) && (f === `run-mcp-${p.id}.json` || f === `run-part-${p.id}.cmd`))))) fs.rmSync(path.join(dir(), f), { force: true });
  // The app being written for, not the saved one: it is saved after the files are (audit 2026-12-19).
  const prompt = runPrompt({ ...settings(), ai });
  for (const p of targets) fs.writeFileSync(promptFile(multi, p.id), multi ? `${profileHeader(p.id, p.name, sideBySide(ai))}${prompt}` : prompt, 'utf8');
  if (process.platform === 'darwin') return writeShScript(ai, bin, pre, pick, saver, multi, targets, chrome);
  const q = (s: string): string => `"${s.replace(/%/g, '%%')}"`;
  const lines = [
    '@echo off',
    WIN_UTF8,
    'rem Krypt Marketo autopilot: one unattended run. Written by Krypt Marketo (Autopilot page); turning autopilot on again rewrites it.',
    'setlocal',
    `cd /d ${q(dir())}`,
    `echo running > "${SCHED_FLAG}"`,
    ...WIN_WAIT_EXTRA,
    'for /f %%i in (\'powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"\') do set STAMP=%%i',
    ...(chrome ? ['rem The accounts live in Chrome: open it if it is not running.', WIN_CHROME] : []),
  ];
  // Side by side: every profile's run is a script of its own, all started together; this one waits for them.
  const together = sideBySide(ai) && multi;
  const parts: string[] = [];
  for (const p of targets) {
    const prompt = promptFile(multi, p.id);
    // Only letters, digits, spaces, dots and dashes go into the script itself.
    const shown = p.name.replace(/[^\w .-]+/g, '_');
    const pinned = pinnedArgs(ai, p.id);
    const block: string[] = [];
    block.push(
      `set LOG=${q(logsDir()).slice(0, -1)}\\run-%STAMP%${multi ? `--${p.id}` : ''}.txt"`,
      `echo Run started %DATE% %TIME% with ${AIS[ai].name}${multi ? ` for profile ${shown}` : ''} > %LOG%`,
      // An app that answers in JSON writes it to its own file beside the report (the hub reads both); anything it says on the side still lands in the report.
      ...(AIS[ai].json ? [`set OUT=${q(logsDir()).slice(0, -1)}\\run-%STAMP%${multi ? `--${p.id}` : ''}.json"`] : []),
      // Token saver (Lean and Strong): the app summarises its conversation at this size at the latest (a safety net).
      ...(saverLevel(saver) !== 'off' && AIS[ai].saverEnv ? [`set ${AIS[ai].saverEnv}=${SAVER_WINDOW}`] : []),
      winAiNote(ai),
      winAiLine(ai, bin, [...pre, ...runArgs(ai, pick, pinned)], prompt, LIMIT_MIN),
      `echo ${AIS[ai].name} exited with code %ERRORLEVEL% >> %LOG%`,
      'echo. >> %LOG%',
      'echo Run ended %DATE% %TIME% >> %LOG%',
    );
    if (!together) {
      lines.push(...block);
      continue;
    }
    const part = path.join(dir(), `run-part-${p.id}.cmd`);
    // Setup > Performance: a random wait before this profile starts, and at most N profiles' AI working at once.
    const { staggerMin, aiAtOnce } = perf.values();
    const ps = '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile';
    const slotDir = (n: string): string => `"${path.join(dir(), 'slots').replace(/%/g, '%%')}\\${n}"`;
    const before: string[] = [];
    if (staggerMin > 0)
      before.push(
        'rem Staggered start (Setup > Performance): a random wait, new every run.',
        `for /f %%w in ('powershell -NoProfile -Command "Get-Random -Maximum ${staggerMin * 60}"') do set WAITS=%%w`,
        'if not defined WAITS set WAITS=0',
        `${ps} -WindowStyle Hidden -Command "Start-Sleep %WAITS%"`,
      );
    const slotted = aiAtOnce > 0 && aiAtOnce < targets.length;
    if (slotted)
      before.push(
        `rem AI runs at once (Setup > Performance): wait for one of the ${aiAtOnce} slots.`,
        ':slot',
        `for /L %%s in (1,1,${aiAtOnce}) do mkdir ${slotDir('%%s')} 2>nul && (set SLOT=%%s&& goto haveslot)`,
        `${ps} -WindowStyle Hidden -Command "Start-Sleep 30"`,
        'goto slot',
        ':haveslot',
      );
    // An extra run on this profile that started before this part's flag was there: wait for it, up to 20 minutes.
    before.push(
      'set WAITN=0',
      ':waitextra',
      `if not exist ${q(extraFlag(p.id))} goto noextra`,
      'if %WAITN% GEQ 40 goto noextra',
      WIN_SLEEP(30),
      'set /a WAITN+=1',
      'goto waitextra',
      ':noextra',
    );
    const after = slotted ? [`rmdir ${slotDir('%SLOT%')} 2>nul`] : [];
    fs.writeFileSync(part, ['@echo off', WIN_UTF8, 'setlocal', ...before, ...block, ...after, `del /q ${q(path.join(dir(), schedFlagFor(p.id)))} 2>nul`, `echo done > ${q(path.join(dir(), `done-${p.id}.flag`))}`, 'endlocal', ''].join('\r\n'), 'utf8');
    parts.push(p.id);
  }
  if (together) {
    lines.push('rem Each profile runs in its own window: their runs go at the same time, and this waits for all of them.', 'del /q "done-*.flag" 2>nul', 'rmdir /s /q "slots" 2>nul', 'mkdir "slots" 2>nul');
    // From here each profile's part keeps a flag of its own (a profile whose part ended can have extra runs again).
    for (const id of parts) lines.push(`echo running > "${schedFlagFor(id)}"`);
    lines.push(`del /q "${SCHED_FLAG}" 2>nul`);
    for (const id of parts) lines.push(`start "" /b cmd /c ${q(path.join(dir(), `run-part-${id}.cmd`))}`);
    lines.push(':wait', '"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -WindowStyle Hidden -Command "Start-Sleep 15"');
    for (const id of parts) lines.push(`if not exist "done-${id}.flag" goto wait`);
    lines.push('del /q "done-*.flag" 2>nul');
  }
  lines.push(`del /q "${SCHED_FLAG}" 2>nul`, 'endlocal', '');
  const cmd = path.join(dir(), 'run.cmd');
  fs.writeFileSync(cmd, lines.join('\r\n'), 'utf8');
  return cmd;
}

// ── macOS ──────────────────────────────────────────────────────────────────
// The same run as run.cmd, as a bash script (run.sh) that a LaunchAgent starts at the picked minutes. launchd
// starts a job with a bare PATH, so the script sets one; it never starts a second copy of a job that is still
// running (like the Windows task's IgnoreNew), and a time missed while the Mac slept runs when it wakes.

/** The prompt file for a profile (one file with a single profile). */
const promptFile = (multi: boolean, id: string): string => path.join(dir(), multi ? `run-prompt-${id}.md` : 'run-prompt.md');

/** A shell word: single quotes, with any quote inside closed and reopened. */
const shq = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * macOS: the lines that start the AI with a watchdog (stopped after `limitMin`), set $CODE. Like the Windows line, it
 * reads the plan's usage limit first (ai-limit.txt): skips the run, or starts it on the backup model the user picked,
 * and starts a run again on that model when it ended early on the limit.
 */
function shRunLines(ai: AutopilotAi, bin: string, pre: string[], pick: string[], pinned: string[], input: string, out: string, limitMin: number): string[] {
  const flag = AIS[ai].modelFlag;
  const fb0 = backupModel(ai);
  const fb = fb0 ? `${AIS[ai].modelPrefix ?? ''}${fb0}` : undefined;
  const cmd = (p: string[]): string => `${shq(bin)} ${[...pre, ...runArgs(ai, p, pinned)].map(shq).join(' ')} ${input} ${out} &`;
  const start = [
    'T0=$(date +%s)',
    fb ? `if [ "$RUNWITH" = fb ]; then ${cmd([flag!, fb])} else ${cmd(pick)} fi` : cmd(pick),
    'PID=$!',
    // The Mac stays awake while the AI works (an idle Mac would sleep mid-run).
    'caffeinate -i -w $PID >/dev/null 2>&1 &',
    `( sleep ${limitMin * 60}; kill -TERM $PID 2>/dev/null && echo "${AIS[ai].name} was stopped at its ${limitMin}-minute limit." >> "$LOG" ) &`,
    'DOG=$!',
    'wait $PID',
    'CODE=$?',
    'kill $DOG 2>/dev/null',
  ];
  const outFile = AIS[ai].json ? '"$OUT"' : '"$LOG"';
  return [
    // Only a limit this AI app hit counts (its id is line 5; a file written before that has none and was Claude Code's).
    `LIMIT_UNTIL=$(head -n 1 ${shq(limitFile())} 2>/dev/null | tr -cd 0-9); LIMIT_APP=$(sed -n 5p ${shq(limitFile())} 2>/dev/null | tr -cd a-z-); [ -n "$LIMIT_APP" ] || LIMIT_APP=claude; [ "$LIMIT_APP" = ${ai} ] || LIMIT_UNTIL=; RUNWITH=main; CODE=0`,
    `if [ -n "$LIMIT_UNTIL" ] && [ "$(date +%s)000" -lt "$LIMIT_UNTIL" ]; then ${fb ? `RUNWITH=fb; echo "The AI plan's limit is still used up: this run uses ${fb} until it resets." >> "$LOG"` : `RUNWITH=skip; echo "Skipped: the AI plan's limit is still used up. Runs start again when it resets (Home says when)." >> "$LOG"`}; fi`,
    'if [ "$RUNWITH" != skip ]; then',
    'while :; do',
    ...start,
    // Only the AI app's own last word counts (see the Windows script): the end of its output, the result's text or a line
    // that starts with the limit message.
    AIS[ai].json
      ? `LIM=$(tail -c 6000 ${outFile} 2>/dev/null | grep -oE '"result" *: *"(You.ve hit your|You have hit your|Claude AI usage limit reached|(5-hour|session|weekly|usage) limit reached)[^"]{0,150}' | head -n 1 | sed -E 's/^"result" *: *"//')`
      : `LIM=$(tail -c 6000 ${outFile} 2>/dev/null | grep -oE '^ *(You.ve hit your|You have hit your|Claude AI usage limit reached|(5-hour|session|weekly|usage) limit reached)[^"]{0,150}' | head -n 1)`,
    '[ -n "$LIM" ] && echo "Limit: $LIM" >> "$LOG"',
    fb ? `if [ -n "$LIM" ] && [ "$RUNWITH" = main ] && [ $(( $(date +%s) - T0 )) -lt 600 ]; then RUNWITH=fb; echo "Started again with ${fb}." >> "$LOG"; continue; fi` : ':',
    'break',
    'done',
    'fi',
  ];
}

function writeShScript(ai: AutopilotAi, bin: string, pre: string[], pick: string[], saver: AutopilotSettings['saver'] | SaverLevel, multi: boolean, targets: Array<{ id: string; name: string }>, chrome: boolean): string {
  const lines = [
    '#!/bin/bash',
    '# Krypt Marketo autopilot: one unattended run. Written by Krypt Marketo (Autopilot page); turning autopilot on again rewrites it.',
    `cd ${shq(dir())} || exit 1`,
    `export PATH=${shq(unixPath(bin))}`,
    `export CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=${BG_WAIT_MS}`,
    ...(ai === 'claude' ? ccEnvSh() : []),
    `touch ${shq(SCHED_FLAG)}`,
    ...SH_WAIT_EXTRA,
    'STAMP=$(date +%Y-%m-%d_%H%M)',
    ...(chrome ? [SH_CHROME_NOTE, SH_CHROME] : []),
  ];
  // Each profile in its own window: from here each profile's run keeps a flag of its own.
  if (sideBySide(ai) && multi) lines.push(...targets.map((p) => `touch ${shq(schedFlagFor(p.id))}`), `rm -f ${shq(SCHED_FLAG)}`);
  for (const p of targets) {
    const shown = p.name.replace(/[^\w .-]+/g, '_');
    const base = `${logsDir()}/run-`;
    const suffix = multi ? `--${p.id}` : '';
    const out = AIS[ai].json ? `> "$OUT" 2>> "$LOG"` : `>> "$LOG" 2>&1`;
    // Multi-instance mode: each profile's run in a subshell of its own, all at the same time.
    const together = sideBySide(ai) && multi;
    if (together) lines.push('(');
    lines.push(
      `LOG=${shq(base)}"$STAMP"${shq(`${suffix}.txt`)}`,
      `echo "Run started $(date) with ${AIS[ai].name}${multi ? ` for profile ${shown}` : ''}" > "$LOG"`,
      ...(AIS[ai].json ? [`OUT=${shq(base)}"$STAMP"${shq(`${suffix}.json`)}`] : []),
      ...(saverLevel(saver) !== 'off' && AIS[ai].saverEnv ? [`export ${AIS[ai].saverEnv}=${SAVER_WINDOW}`] : []),
      // In the background with a watchdog: a run is stopped after LIMIT_MIN, like the Windows task's time limit.
      ...shRunLines(ai, bin, pre, pick, pinnedArgs(ai, p.id), shInput(ai, promptFile(multi, p.id)), out, LIMIT_MIN),
      `echo "${AIS[ai].name} exited with code $CODE" >> "$LOG"`,
      'echo >> "$LOG"',
      'echo "Run ended $(date)" >> "$LOG"',
    );
    if (together) lines.push(`rm -f ${shq(schedFlagFor(p.id))}`, ') &');
  }
  if (sideBySide(ai) && multi) lines.push('wait');
  lines.push(`rm -f ${shq(SCHED_FLAG)}`, '');
  const sh = path.join(dir(), 'run.sh');
  fs.writeFileSync(sh, lines.join('\n'), { encoding: 'utf8', mode: 0o755 });
  fs.chmodSync(sh, 0o755);
  return sh;
}

const launchLabel = (): string => `cc.krypt.marketo.autopilot${deps.dev ? '.dev' : ''}`;
const plistFile = (): string => path.join(home, 'Library', 'LaunchAgents', `${launchLabel()}.plist`);
const guiDomain = (): string => `gui/${process.getuid?.() ?? 501}`;

function launchctl(args: string[], timeout = 15_000): Promise<{ ok: boolean; out: string; code: number }> {
  return new Promise((resolve) => {
    execFile('/bin/launchctl', args, { timeout }, (err, stdout, stderr) => {
      const code = err ? (typeof (err as NodeJS.ErrnoException & { code?: unknown }).code === 'number' ? ((err as unknown as { code: number }).code) : 1) : 0;
      resolve({ ok: !err, out: `${stdout ?? ''}${stderr ?? ''}`.trim(), code });
    });
  });
}

const xml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Write the LaunchAgent for these start minutes and (re)load it. */
async function scheduleMac(script: string, picked: string[]): Promise<void> {
  const when = picked.map((t) => `      <dict><key>Hour</key><integer>${Number(t.slice(0, 2))}</integer><key>Minute</key><integer>${Number(t.slice(3, 5))}</integer></dict>`);
  const plist = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `  <key>Label</key><string>${xml(launchLabel())}</string>`,
    '  <key>Comment</key><string>Krypt Marketo autopilot: runs your AI against Marketo a few times a day. Change it on the Autopilot page in Krypt Marketo.</string>',
    `  <key>ProgramArguments</key><array><string>/bin/bash</string><string>${xml(script)}</string></array>`,
    `  <key>WorkingDirectory</key><string>${xml(dir())}</string>`,
    '  <key>StartCalendarInterval</key>',
    '  <array>',
    ...when,
    '  </array>',
    `  <key>StandardOutPath</key><string>${xml(path.join(logsDir(), 'launchd.log'))}</string>`,
    `  <key>StandardErrorPath</key><string>${xml(path.join(logsDir(), 'launchd.log'))}</string>`,
    '  <key>ProcessType</key><string>Standard</string>',
    '  <key>RunAtLoad</key><false/>',
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
  fs.mkdirSync(path.dirname(plistFile()), { recursive: true });
  fs.writeFileSync(plistFile(), plist, 'utf8');
  // Swap the old job out for the new one. bootout is async inside launchd: give it a moment before bootstrap.
  await launchctl(['bootout', `${guiDomain()}/${launchLabel()}`]);
  await new Promise((r) => setTimeout(r, 500));
  let r = await launchctl(['bootstrap', guiDomain(), plistFile()]);
  if (!r.ok) {
    await new Promise((res) => setTimeout(res, 1500));
    r = await launchctl(['bootstrap', guiDomain(), plistFile()]);
  }
  // Older macOS: the legacy commands.
  if (!r.ok) r = await launchctl(['load', '-w', plistFile()]);
  if (!r.ok) throw new Error(`macOS did not accept the scheduled run: ${r.out.slice(0, 300)}`);
}

async function unscheduleMac(): Promise<void> {
  await launchctl(['bootout', `${guiDomain()}/${launchLabel()}`]);
  fs.rmSync(plistFile(), { force: true });
}

/** The loaded job: registered or not, running or waiting, and its last exit code. */
async function macTask(picked: string[]): Promise<{ registered: boolean; nextRun?: string; lastRun?: string; lastResult?: number; state?: string }> {
  const r = await launchctl(['print', `${guiDomain()}/${launchLabel()}`]);
  if (!r.ok || !fs.existsSync(plistFile())) return { registered: false };
  const state = /^\s*state = (.+)$/m.exec(r.out)?.[1]?.trim();
  const last = /last exit code = (-?\d+)/.exec(r.out)?.[1];
  return { registered: true, state: state === 'running' ? 'Running' : 'Ready', nextRun: nextStart(picked), lastResult: last !== undefined ? Number(last) : undefined };
}

/** The next of these daily start minutes after now, as an ISO time. */
function nextStart(picked: string[]): string | undefined {
  if (!picked.length) return undefined;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const mins = picked.map(toMin).sort((a, b) => a - b);
  const today = mins.find((m) => m > nowMin);
  const d = new Date(now);
  d.setSeconds(0, 0);
  if (today !== undefined) d.setHours(Math.floor(today / 60), today % 60);
  else {
    d.setDate(d.getDate() + 1);
    d.setHours(Math.floor(mins[0] / 60), mins[0] % 60);
  }
  return d.toISOString();
}

// Changes to the schedule run one at a time, in the order they were asked for: each rewrites the run script and the
// Windows task, which takes seconds, and two at once could leave the script on one model and the settings on another.
let changes: Promise<unknown> = Promise.resolve();
/** A change is being made right now (each ends with status(), which must not queue another change behind itself). */
let inChange = 0;
function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    inChange++;
    // The task is asked about afresh after a change (and inside it, by the status() it ends with).
    taskSeen = null;
    try {
      return await fn();
    } finally {
      inChange--;
      taskSeen = null;
    }
  };
  const p = changes.then(run, run);
  changes = p.catch(() => undefined);
  return p;
}

/**
 * How long Windows lets one scheduled run go: one run per profile after another, or (each profile in its own window)
 * rounds of "AI runs at once" plus the staggered-start wait.
 */
function taskLimitMin(): number {
  const n = profiles.count() > 1 ? profiles.autopilotList().length : 1;
  if (!sideBySide(settings().ai) || n <= 1) return LIMIT_MIN * Math.max(1, n) + 10;
  const { aiAtOnce, staggerMin } = perf.values();
  const rounds = aiAtOnce > 0 ? Math.ceil(n / aiAtOnce) : 1;
  return LIMIT_MIN * rounds + staggerMin + 10;
}

/** Several profiles and none of them in the runs: there is nothing to run. */
const noneInRuns = (): boolean => profiles.count() > 1 && !profiles.autopilotList().length;

/** The scheduled-run flags that are there and fresh (one left by a run Windows stopped is older than the task's limit). */
function scheduledFlags(): string[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir());
  } catch {
    return [];
  }
  const limit = taskLimitMin() * 60_000;
  return names.filter((f) => {
    if (f !== SCHED_FLAG && !/^scheduled-running-[a-z0-9_]+\.flag$/.test(f)) return false;
    try {
      return Date.now() - fs.statSync(path.join(dir(), f)).mtimeMs < limit;
    } catch {
      return false;
    }
  });
}

/**
 * Several profiles in one window run one after another. A chain longer than the gap to the next start time makes the
 * scheduler skip that start (a run still going is never started twice): said in the log, nothing is changed.
 */
function warnLongChain(times: string[], tier?: UsageTier): void {
  const n = profiles.count() > 1 ? profiles.autopilotList().length : 1;
  if (sideBySide(settings().ai) || n < 2 || times.length < 2) return;
  const mins = times.map(toMin).sort((a, b) => a - b);
  const gap = Math.min(...mins.map((m, i) => (i + 1 < mins.length ? mins[i + 1] : mins[0] + 1440) - m));
  const each = (tier && USAGE_TIERS[tier]?.runMin) || 60;
  if (n * each > gap) deps.log(`autopilot: warning: ${n} profiles run one after another (about ${n * each} min in all), longer than the ${gap} min between two start times, so the next start is skipped while the chain is still going. Each profile in its own window, fewer profiles in the runs or fewer start times avoid it.`);
}

async function enableNow(input: { ai: AutopilotAi; times: string[]; keepMinutes?: boolean; /** '' = the AI app's own setting; left out = as it was. */ model?: string; /** Left out = as it was. */ saver?: SaverLevel; /** Left out = as it was. */ tier?: UsageTier; /** The user's effort picks go: the tier's levels apply (a new tier was picked). */ tierEfforts?: boolean }): Promise<AutopilotStatus> {
  if (!SUPPORTED) throw new Error('Autopilot runs on Windows and macOS only for now.');
  const times =[...new Set(input.times.map((t) => t.trim()).filter((t) => TIME.test(t)))].sort();
  if (!times.length) throw new Error('Pick at least one time (HH:MM).');
  // No hard limit on runs a day (the user's number): past SOFT_RUNS_A_DAY the Autopilot page warns.
  const prev = settings();
  // A model name belongs to one AI app: switching apps goes back to the new app's own setting.
  const model = input.model === undefined ? (input.ai === prev.ai ? prev.model : undefined) : input.model.trim() || undefined;
  const saver = input.saver === undefined ? saverLevel(prev.saver) : input.saver;
  const tier = input.tier ?? prev.tier;
  const efforts: { effort?: EffortLevel; helperEffort?: EffortLevel } = input.tierEfforts ? {} : { ...(prev.effort ? { effort: prev.effort } : {}), ...(prev.helperEffort ? { helperEffort: prev.helperEffort } : {}) };
  if (model && !MODEL_NAME.test(model)) throw new Error('That is not a model name: letters, digits, dots and dashes only.');
  // The script is written before the settings are saved: its effort levels come from the new ones.
  pending = { saver: saver === 'off' ? undefined : saver, tier, effort: efforts.effort, helperEffort: efforts.helperEffort };
  let cmd: string;
  try {
    cmd = await writeFiles(input.ai, model, saver);
  } finally {
    pending = undefined;
  }
  warnLongChain(times, tier);
  // A profile change rewrites the run but leaves today's start minutes where they are.
  const same = input.keepMinutes && prev.picked?.length === times.length && prev.times.join() === times.join() && prev.pickedOn === todayStr();
  const picked = same ? prev.picked! : pickMinutes(times, prev.on ? prev : undefined);
  if (MAC) {
    await scheduleMac(cmd, picked);
    profiles.setAutopilot({ on: true, ai: input.ai, times, picked, pickedOn: todayStr(), ...(model ? { model } : {}), ...(saver !== 'off' ? { saver } : {}), ...(tier ? { tier } : {}), ...efforts, ...(prev.extraRuns !== undefined ? { extraRuns: prev.extraRuns } : {}), ...(prev.limitModel ? { limitModel: prev.limitModel } : {}), ...(prev.helpers === false ? { helpers: false } : {}), ...(prev.helperModel ? { helperModel: prev.helperModel } : {}), ...(prev.endpoint ? { endpoint: prev.endpoint } : {}) });
    deps.log(`autopilot on (launchd): ${input.ai}${model ? ` (${model})` : ''}${saver !== 'off' ? ` (token saver ${saver})` : ''}${tier ? ` (${tier} tier)` : ''} at ${times.join(', ')} (today's minutes ${picked.join(', ')})`);
    return status();
  }
  const user =`${process.env.USERDOMAIN ?? os.hostname()}\\${process.env.USERNAME ?? os.userInfo().username}`;
  const script = [
    `$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ${psQuote(`-NoProfile -WindowStyle Hidden -Command "& '${cmd.replace(/'/g, "''")}'"`)}`,
    `$triggers = @(${picked.map(psQuote).join(',')}) | ForEach-Object { New-ScheduledTaskTrigger -Daily -At $_ }`,
    `$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes ${taskLimitMin()}) -MultipleInstances IgnoreNew`,
    `$principal = New-ScheduledTaskPrincipal -UserId ${psQuote(user)} -LogonType Interactive`,
    `Register-ScheduledTask -TaskName ${psQuote(taskName())} -Description 'Krypt Marketo autopilot: runs your AI against Marketo a few times a day. Change it on the Autopilot page in Krypt Marketo.' -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Force | Out-Null`,
    "'ok'",
  ].join('\n');
  const r = await powershell(script);
  if (!r.ok || !/ok\s*$/.test(r.out)) throw new Error(`Windows did not accept the scheduled task: ${r.out.slice(0, 300)}`);
  profiles.setAutopilot({ on: true, ai: input.ai, times, picked, pickedOn: todayStr(), ...(model ? { model } : {}), ...(saver !== 'off' ? { saver } : {}), ...(tier ? { tier } : {}), ...efforts, ...(prev.extraRuns !== undefined ? { extraRuns: prev.extraRuns } : {}), ...(prev.limitModel ? { limitModel: prev.limitModel } : {}), ...(prev.helpers === false ? { helpers: false } : {}), ...(prev.helperModel ? { helperModel: prev.helperModel } : {}), ...(prev.endpoint ? { endpoint: prev.endpoint } : {}) });
  deps.log(`autopilot on: ${input.ai}${model ? ` (${model})` : ''}${saver !== 'off' ? ` (token saver ${saver})` : ''}${tier ? ` (${tier} tier)` : ''} at ${times.join(', ')} (today's minutes ${picked.join(', ')})`);
  return status();
}

async function disableNow(): Promise<AutopilotStatus> {
  // The extra-run tasks go with it (they only ever run when the hub starts them).
  if (process.platform === 'win32') await powershell(`Unregister-ScheduledTask -TaskName ${psQuote(taskName())} -Confirm:$false -ErrorAction SilentlyContinue; Unregister-ScheduledTask -TaskName ${psQuote(`${taskName()} (run now)`)} -Confirm:$false -ErrorAction SilentlyContinue; Get-ScheduledTask -TaskName ${psQuote(`${extraTaskPrefix()}*`)} -ErrorAction SilentlyContinue | Where-Object { $_.TaskName -eq ${psQuote(extraTaskPrefix())} -or $_.TaskName -like ${psQuote(`${extraTaskPrefix()} (*`)} } | Unregister-ScheduledTask -Confirm:$false; 'ok'`);
  else if (MAC) await unscheduleMac();
  profiles.setAutopilot({ ...settings(), on: false });
  deps.log('autopilot off');
  return status();
}

/** Which model the runs use ('' = the AI app's own setting). Saved either way; with autopilot on, the run is rewritten now. */
async function setModelNow(model: string): Promise<AutopilotStatus> {
  const m = String(model ?? '').trim();
  if (m && !MODEL_NAME.test(m)) throw new Error('That is not a model name: letters, digits, dots and dashes only.');
  const s = settings();
  if (s.on && SUPPORTED) return enableNow({ ai: s.ai, times: s.times, keepMinutes: true, model: m });
  const { model: _old, ...rest } = s;
  profiles.setAutopilot({ ...rest, ...(m ? { model: m } : {}) });
  return status();
}

export const enable = (input: Parameters<typeof enableNow>[0]): Promise<AutopilotStatus> => oneAtATime(() => enableNow(input));
export const disable = (): Promise<AutopilotStatus> => oneAtATime(disableNow);
export const setModel = (model: string): Promise<AutopilotStatus> => oneAtATime(() => setModelNow(model));

/** OpenCode or Krypt Code on the user's own endpoint, or back on the app's own model (null). A key of '' keeps the saved one. */
export const setEndpoint = (input: { endpoint: AutopilotEndpoint | null; key?: string }): Promise<AutopilotStatus> =>
  oneAtATime(async () => {
    const e = input.endpoint ? { ...input.endpoint, baseUrl: cleanBase(input.endpoint.baseUrl), model: String(input.endpoint.model ?? '').trim() } : null;
    if (e) {
      const bad = checkEndpoint(e);
      if (bad) throw new Error(bad);
    }
    if (typeof input.key === 'string' && input.key.trim()) await endpointKey.set(input.key.trim());
    if (!e) await endpointKey.set('');
    await endpointKey.load();
    const { endpoint: _old, ...rest } = settings();
    profiles.setAutopilot({ ...rest, ...(e ? { endpoint: { ...(e.provider ? { provider: e.provider } : {}), ...(e.name ? { name: e.name } : {}), baseUrl: e.baseUrl, model: e.model } } : {}) });
    // The run folder's settings follow at once (a scheduled run reads them from there). Krypt Code's start line names
    // the picked model, which the endpoint replaces: its script is written again.
    const now = settings();
    if (now.on && SUPPORTED && AIS[now.ai].endpoint && now.model) await enableNow({ ai: now.ai, times: now.times, keepMinutes: true });
    else if (fs.existsSync(dir())) writeAiSettings(now.ai);
    deps.log(e ? `autopilot endpoint: ${e.baseUrl} ${e.model}` : 'autopilot endpoint off');
    return status();
  });
/** Token saver level (Off, Lean, Strong; true = Lean for older callers). Saved either way; with autopilot on, the run is rewritten now. */
export const setSaver = (level: SaverLevel | boolean): Promise<AutopilotStatus> =>
  oneAtATime(async () => {
    const lvl = typeof level === 'boolean' ? (level ? 'lean' : 'off') : saverLevel(level);
    const s = settings();
    if (s.on && SUPPORTED) return enableNow({ ai: s.ai, times: s.times, keepMinutes: true, saver: lvl });
    const { saver: _old, ...rest } = s;
    profiles.setAutopilot({ ...rest, ...(lvl !== 'off' ? { saver: lvl } : {}) });
    deps.log(`token saver: ${lvl}`);
    return status();
  });

/**
 * Claude Code: how hard the run itself and its helpers think ('' = the usage tier's level; left out = as it is). The
 * token saver still holds them at medium (runEfforts). With autopilot on, the run is rewritten now.
 */
export const setEffort = (input: { main?: EffortLevel | ''; helpers?: EffortLevel | '' }): Promise<AutopilotStatus> =>
  oneAtATime(async () => {
    const cur = settings();
    const { effort: _e, helperEffort: _h, ...rest } = cur;
    const main = input.main === undefined ? cur.effort : input.main || undefined;
    const helpers = input.helpers === undefined ? cur.helperEffort : input.helpers || undefined;
    profiles.setAutopilot({ ...rest, ...(main ? { effort: main } : {}), ...(helpers ? { helperEffort: helpers } : {}) });
    deps.log(`effort: run ${main ?? 'tier'}, helpers ${helpers ?? 'tier'}`);
    const s = settings();
    if (s.on && SUPPORTED) return enableNow({ ai: s.ai, times: s.times, keepMinutes: true });
    return status();
  });

/** Helpers on or off, and their model ('' = the run's own). With autopilot on, the run is rewritten now. */
export const setHelpers = (input: { on?: boolean; model?: string }): Promise<AutopilotStatus> =>
  oneAtATime(async () => {
    const m = input.model === undefined ? undefined : String(input.model).trim();
    if (m && !MODEL_NAME.test(m)) throw new Error('That is not a model name: letters, digits, dots and dashes only.');
    const { helpers: _h, helperModel: _m, ...rest } = settings();
    const cur = settings();
    const on = input.on ?? cur.helpers !== false;
    const model = m === undefined ? cur.helperModel : m || undefined;
    profiles.setAutopilot({ ...rest, ...(on ? {} : { helpers: false }), ...(model ? { helperModel: model } : {}) });
    const s = settings();
    if (s.on && SUPPORTED) return enableNow({ ai: s.ai, times: s.times, keepMinutes: true });
    return status();
  });

/** The model runs use once the plan's usage limit ran out ('' = skip runs until it resets). With autopilot on, the run is rewritten now. */
export const setLimitModel = (model: string): Promise<AutopilotStatus> =>
  oneAtATime(async () => {
    const m = String(model ?? '').trim();
    if (m && !MODEL_NAME.test(m)) throw new Error('That is not a model name: letters, digits, dots and dashes only.');
    const { limitModel: _old, ...rest } = settings();
    profiles.setAutopilot({ ...rest, ...(m ? { limitModel: m } : {}) });
    const s = settings();
    if (s.on && SUPPORTED) return enableNow({ ai: s.ai, times: s.times, keepMinutes: true });
    return status();
  });

/**
 * Pick a usage tier: it sets the model (Claude Code only; another app keeps its own), the run times, the token saver
 * and the effort levels to the tier's, and from then on get_today sizes each run to it. With autopilot on, the run is rewritten now.
 */
export const setTier = (tier: UsageTier): Promise<AutopilotStatus> =>
  oneAtATime(async () => {
    const t = USAGE_TIERS[tier];
    if (!t) throw new Error(`No usage tier "${tier}".`);
    const s = settings();
    const model = s.ai === 'claude' ? t.model : s.model;
    // The tier's effort levels too: the user's own picks go (like the model).
    if (s.on && SUPPORTED) return enableNow({ ai: s.ai, times: t.times, model: model ?? '', saver: t.saver, tier, tierEfforts: true });
    const { model: _old, saver: _sv, effort: _e, helperEffort: _h, ...rest } = s;
    profiles.setAutopilot({ ...rest, times: t.times, ...(t.saver !== 'off' ? { saver: t.saver } : {}), tier, ...(model ? { model } : {}) });
    deps.log(`usage tier: ${tier}`);
    return status();
  });

/** The profiles changed (one added, removed, renamed, or its autopilot switch flipped): rewrite the run to match. */
export async function refresh(): Promise<void> {
  const s = settings();
  if (!s.on || !SUPPORTED) return;
  // The last profile in the runs was switched off (or deleted): the schedule goes too, or it would keep running that profile.
  if (noneInRuns()) {
    try {
      await disable();
      deps.log('autopilot: turned off, no profile has autopilot switched on');
    } catch (e) {
      deps.log(`autopilot: could not turn off after a profile change: ${(e as Error).message}`);
    }
    return;
  }
  try {
    await enable({ ai: s.ai, times: s.times, keepMinutes: true });
  } catch (e) {
    deps.log(`autopilot: could not rewrite the run after a profile change: ${(e as Error).message}`);
  }
}

/** Where Claude Code is on this computer (null when it is not installed). */
export const findClaude = (): Promise<string | null> => where(AIS.claude.bin);
/** The AI app the scheduled runs are set to use. */
export const runsWith = (): AutopilotAi => settings().ai;
/** The model picked for the runs, when they use Claude Code. */
export const claudeModel = (): string | undefined => {
  const s = settings();
  return s.ai === 'claude' ? s.model : undefined;
};

/** Any run is working, on any profile (an update must not cut one off in another window). */
export const anyRunning = (): boolean => {
  try {
    return isRunning() || liveReports().some((r) => r.running);
  } catch {
    return false;
  }
};

/** A scheduled or started run is working right now (in multi-instance mode: on this window's profile). */
export const running = (): boolean => {
  try {
    if (instance.MULTI && profiles.count() > 1) return liveReports().some((r) => r.running && r.profileId === profiles.activeId());
    return isRunning();
  } catch {
    return false;
  }
};

/** Start one run now (the same script the schedule starts), in the background. */
export async function runNow(want?: AutopilotAi): Promise<AutopilotStatus> {
  if (!SUPPORTED) throw new Error('Autopilot runs on Windows and macOS only for now.');
  if (isRunning()) throw new Error('A run is already going. Its report shows up here when it ends.');
  // With autopilot off nothing is fixed yet: the run uses the AI picked on the page, or, started from elsewhere, the
  // saved one if it is installed and otherwise the one that is (a Codex-only computer never ran Claude Code).
  let s = settings();
  if (!s.on) {
    let ai = want && AIS[want] ? want : s.ai;
    if (!want && !(await whereAi(ai))) for (const id of Object.keys(AIS) as AutopilotAi[]) if (id !== ai && (await whereAi(id))) ai = id;
    if (ai !== s.ai) {
      // The other app's model name means nothing to this one.
      const { model: _model, ...rest } = s;
      profiles.setAutopilot({ ...rest, ai });
      s = settings();
    }
  }
  const cmd = await writeFiles(s.ai, s.model, s.saver);
  taskSeen = null;
  if (MAC) {
    // The LaunchAgent starts it when there is one (launchd then knows it is running and won't start it twice).
    const kicked = fs.existsSync(plistFile()) && (await launchctl(['kickstart', `${guiDomain()}/${launchLabel()}`])).ok;
    if (!kicked) spawn('/bin/bash', [cmd], { detached: true, stdio: 'ignore', cwd: dir() }).unref();
    await new Promise((r) => setTimeout(r, 3000));
    return status();
  }
  // The scheduled task starts it in a hidden PowerShell, so no console window opens (closing one would kill the run).
  const started = await powershell(`$t = Get-ScheduledTask -TaskName ${psQuote(taskName())} -ErrorAction SilentlyContinue; if ($t) { Start-ScheduledTask -TaskName ${psQuote(taskName())}; 'task' } else { 'none' }`);
  // No schedule (autopilot off): a task of its own with no times, started once (a fully detached PowerShell exits before running anything).
  if (!/task\s*$/.test(started.out)) {
    const r = await startOnDemand(`${taskName()} (run now)`, cmd, taskLimitMin(), 'Krypt Marketo: one run started with "Run once now" on the Autopilot page.');
    if (!r) throw new Error('Windows did not start the run. Try again, or turn autopilot on.');
  }
  await new Promise((r) => setTimeout(r, 3000));
  return status();
}

// ── Goal-driven extra runs ─────────────────────────────────────────────────
// Between the scheduled runs, a short run starts by itself when posts are still owed today and a platform's spacing
// allows one now (shared/extraRuns.ts). It posts and answers comments on those platforms, nothing else, and only
// while the hub is open (each run opens it). Off on the Strong token saver (saverStopsExtras), and never more a day
// than the user's number.

/**
 * Why the token saver keeps extra runs off now, or ''. Lean leaves them alone (the user, 2026-12-18). Strong stops
 * them: it is the level for a plan that runs out, and an extra run is a whole session of its own (about $0.6 at API
 * prices, most of it the fresh start's cache write) for one post, the same trade as Strong's fewer platforms a run.
 * The Low and Medium tiers keep them off with any level on, as they had them before levels (a $20 plan).
 */
function saverStopsExtras(s: AutopilotSettings): string {
  const lvl = saverLevel(s.saver);
  if (lvl === 'strong') return 'Off on the Strong token saver (each extra run is a whole run of its own on your AI plan).';
  if (lvl === 'lean' && (s.tier === 'low' || s.tier === 'medium')) return `Off on the ${USAGE_TIERS[s.tier].label} usage tier while the token saver is on (extra runs use more of your AI plan).`;
  return '';
}

export const EXTRA_PROMPT = `This is a short goal-driven extra run of Krypt Marketo, between the scheduled runs. Nobody is watching. It started because posts are still owed today and a platform's spacing between posts allows one now.

1. get_today first. Its EXTRA RUN line is the plan: post on the platforms marked THIS RUN (one post on each), then answer new comments and replies on the account's own posts there. Nothing else: no inbox sweep, no engagement goal, no metrics, no learning step, no Krypt follow or repost. Then get_overview with for set to the first platform marked THIS RUN: in an extra run its answer has the rules for posting on every platform of this run, and they are binding.
2. Post what is ready first (get_today lists the ready reels and what went where). On X and Threads a text post works: one sharp take or a stat, checked against its source on the web (WebSearch and WebFetch, or your app's own web search). Make at most one new reel, only when a platform needs a video and nothing ready fits, researched and checked like any reel: before create_reel, call get_overview once more without for (it has the rules for making one) and list_formats with the style get_today names. Never post the same thing twice on a platform.
3. Anything only the user can do (a sign-in, a security check, a passcode, an approval card that is still waiting): skip that platform and put it in the report. A posting flow that fails twice: stop on that platform and put the exact error in the report.
4. Stop within about ${EXTRA_RUN_MIN} minutes (the run is stopped at ${EXTRA_KILL_MIN}). The hub closes the run's tabs itself when it ends.

End with a short report, plain text: one line per platform you posted on (with the link), anything that needs the user (start that line with NEEDS YOU).
`;

const extraFlag = (id: string): string => path.join(dir(), `extra-running-${id}.flag`);
const extraPromptFile = (multi: boolean, id: string): string => path.join(dir(), multi ? `extra-prompt-${id}.md` : 'extra-prompt.md');

/** The script for one extra run on the open profile (run-extra.cmd / run-extra.sh). */
async function writeExtra(): Promise<string> {
  const s = settings();
  const ai = s.ai;
  const pick = modelPick(ai, s.model);
  const found = await whereAi(ai);
  if (!found) throw new Error(`${AIS[ai].name} is not installed on this computer (or not on PATH).`);
  const { bin, pre } = await startOf(ai, found);
  if (ai === 'claude') await probeClaude(bin, pre);
  fs.mkdirSync(logsDir(), { recursive: true });
  await endpointKey.load();
  writeAiSettings(ai);
  const multi = profiles.count() > 1;
  // Like the scheduled runs: Claude Code is pinned to this window (the prompt forbids use_profile); other AI apps open it with use_profile.
  const p = profiles.active();
  const prompt = extraPromptFile(multi, p.id);
  fs.writeFileSync(prompt, multi ? `${profileHeader(p.id, p.name, sideBySide(ai))}${EXTRA_PROMPT}` : EXTRA_PROMPT, 'utf8');
  const chrome = multi || store.get().igAccounts.some((a) => a.browser === 'chrome');
  const suffix = `${multi ? `--${p.id}` : ''}-extra`;
  const flag = extraFlag(p.id);
  const pinned = pinnedArgs(ai, p.id);
  if (MAC) {
    const base = `${logsDir()}/run-`;
    const out = AIS[ai].json ? `> "$OUT" 2>> "$LOG"` : `>> "$LOG" 2>&1`;
    const lines = [
      '#!/bin/bash',
      '# Krypt Marketo: one goal-driven extra run, started by the hub. Rewritten before each one.',
      `cd ${shq(dir())} || exit 1`,
      `export PATH=${shq(unixPath(bin))}`,
      `export CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=${BG_WAIT_MS}`,
      ...(ai === 'claude' ? ccEnvSh() : []),
      `touch ${shq(flag)}`,
      // The path has spaces on a Mac (Application Support): quoted inside the trap's own quotes.
      `trap ${shq(`rm -f ${shq(flag)}`)} EXIT`,
      'STAMP=$(date +%Y-%m-%d_%H%M)',
      ...(chrome ? [SH_CHROME_NOTE, SH_CHROME] : []),
      `LOG=${shq(base)}"$STAMP"${shq(`${suffix}.txt`)}`,
      `echo "Run started $(date) with ${AIS[ai].name} (extra run)" > "$LOG"`,
      ...(AIS[ai].json ? [`OUT=${shq(base)}"$STAMP"${shq(`${suffix}.json`)}`] : []),
      ...shRunLines(ai, bin, pre, pick, pinned, shInput(ai, prompt), out, EXTRA_KILL_MIN),
      `echo "${AIS[ai].name} exited with code $CODE" >> "$LOG"`,
      'echo >> "$LOG"',
      'echo "Run ended $(date)" >> "$LOG"',
      '',
    ];
    const sh = path.join(dir(), multi ? `run-extra-${p.id}.sh` : 'run-extra.sh');
    fs.writeFileSync(sh, lines.join('\n'), { encoding: 'utf8', mode: 0o755 });
    fs.chmodSync(sh, 0o755);
    return sh;
  }
  const q = (x: string): string => `"${x.replace(/%/g, '%%')}"`;
  const lines = [
    '@echo off',
    WIN_UTF8,
    'rem Krypt Marketo: one goal-driven extra run, started by the hub. Rewritten before each one.',
    'setlocal',
    `cd /d ${q(dir())}`,
    `echo running > ${q(flag)}`,
    'for /f %%i in (\'powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd_HHmm"\') do set STAMP=%%i',
    ...(chrome ? ['rem The accounts live in Chrome: open it if it is not running.', WIN_CHROME] : []),
    `set LOG=${q(logsDir()).slice(0, -1)}\\run-%STAMP%${suffix}.txt"`,
    `echo Run started %DATE% %TIME% with ${AIS[ai].name} (extra run) > %LOG%`,
    ...(AIS[ai].json ? [`set OUT=${q(logsDir()).slice(0, -1)}\\run-%STAMP%${suffix}.json"`] : []),
    winAiNote(ai),
    winAiLine(ai, bin, [...pre, ...runArgs(ai, pick, pinned)], prompt, EXTRA_KILL_MIN),
    `echo ${AIS[ai].name} exited with code %ERRORLEVEL% >> %LOG%`,
    'echo. >> %LOG%',
    'echo Run ended %DATE% %TIME% >> %LOG%',
    `del /q ${q(flag)} 2>nul`,
    'endlocal',
    '',
  ];
  const cmd = path.join(dir(), multi ? `run-extra-${p.id}.cmd` : 'run-extra.cmd');
  fs.writeFileSync(cmd, lines.join('\r\n'), 'utf8');
  return cmd;
}

/** This profile's extra-run reports from today. */
function extrasToday(): string[] {
  if (!fs.existsSync(logsDir())) return [];
  const multi = profiles.count() > 1;
  const id = profiles.activeId();
  return fs.readdirSync(logsDir()).filter((f) => f.startsWith(`run-${todayStr()}_`) && /-extra\.txt$/.test(f) && (!multi || f.includes(`--${id}-extra`)));
}

/** When this profile's newest finished run ended (ms; 0 = none). */
function lastEndedAt(): number {
  try {
    const r = reports(6).find((x) => x.ended && (profiles.count() < 2 || x.profileId === profiles.activeId()));
    return r ? fs.statSync(r.file).mtimeMs : 0;
  } catch {
    return 0;
  }
}

/** Platforms extra runs tried today and how many posts they had then: one that stays stuck is left to the scheduled runs. */
let tries: { day: string; by: Map<string, { done: number; n: number }> } = { day: '', by: new Map() };
const tryKey = (p: PostOwed): string => `${p.handle}|${p.site}`;
let starting = 0;
/** Extra runs started today (a start whose script never wrote a report still counts, so a failing one is not retried all day). */
let started: { day: string; n: number } = { day: '', n: 0 };

/** What the extra-run planner sees now, and whether it starts one. */
export function extraPlan(now = Date.now()): { max: number; today: number; note: string; due: PostOwed[]; go?: boolean } {
  const s = settings();
  const max = s.extraRuns ?? EXTRA_RUNS_DEFAULT;
  const today = Math.max(extrasToday().length, started.day === todayStr() ? started.n : 0);
  const base = { max, today, due: [] as PostOwed[] };
  if (!s.on) return { ...base, note: 'Autopilot is off.' };
  const blocked = saverStopsExtras(s);
  if (blocked) return { ...base, note: blocked };
  if (max <= 0) return { ...base, note: 'Off (0 a day).' };
  if (profiles.count() > 1 && !profiles.autopilotList().some((p) => p.id === profiles.activeId())) return { ...base, note: 'This profile is not in the runs (Multi run page).' };
  if (tries.day !== todayStr()) tries = { day: todayStr(), by: new Map() };
  const owed = postsOwed(store.get(), now).filter((p) => {
    const t = tries.by.get(tryKey(p));
    return !(t && t.done === p.done && t.n >= EXTRA_TRIES);
  });
  if (today >= max) return { ...base, note: `All ${max} for today are done.` };
  if (!owed.length) return { ...base, note: "Nothing owed: today's post targets are met (or left to the scheduled runs)." };
  const list = owed.map((p) => `${SITE_LABEL[p.site]} ${p.left}`).join(', ');
  const owedNote = `Posts still owed today: ${list}.`;
  const d = new Date(now);
  const nowMin = d.getHours() * 60 + d.getMinutes();
  const starts = (s.pickedOn === todayStr() && s.picked?.length ? s.picked : s.times).map(toMin).sort((a, b) => a - b);
  const next = starts.find((m) => m > nowMin);
  const due = owed.filter((p) => p.at <= now + 2 * 60_000);
  const clock = (t: number): string => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (nowMin < starts[0]) return { ...base, due, note: `${owedNote} Extra runs start after today's first run.` };
  if (nowMin > Math.min(starts[starts.length - 1] + EXTRA_AFTER_LAST_MIN, 23 * 60 + 30)) return { ...base, due, note: `${owedNote} Too late in the day for an extra run.` };
  if (next !== undefined && next - nowMin < EXTRA_BEFORE_RUN_MIN) return { ...base, due, note: `${owedNote} The next scheduled run is close; it does them.` };
  // A scheduled run that started (or is waiting for its turn) before its report exists: its flag, and the first minutes after its time.
  const flags = scheduledFlags();
  if (flags.includes(SCHED_FLAG) || (profiles.count() > 1 && flags.includes(schedFlagFor(profiles.activeId()))) || starts.some((m) => nowMin >= m && nowMin - m < 5))
    return { ...base, due, note: `${owedNote} A scheduled run is starting.` };
  if (running() || Date.now() - starting < 90_000) return { ...base, due, note: `${owedNote} Waiting for the run that is going now.` };
  const ended = lastEndedAt();
  if (ended && now - ended < EXTRA_AFTER_RUN_MIN * 60_000) return { ...base, due, note: `${owedNote} Checking again a few minutes after the last run.` };
  if (!due.length) return { ...base, due, note: `${owedNote} Next extra run when the spacing allows, about ${clock(Math.min(...owed.map((p) => p.at)))}.` };
  return { ...base, due, note: `${owedNote} Starting an extra run.`, go: true };
}

/**
 * Whether a run will be going between two times today (posting time, shared/postTime.ts): a scheduled run that
 * starts in it, or an extra run that can still start in it (autopilot on, no token saver that stops them, extras left today, and
 * the window between the day's first run and the extra-run cutoff).
 */
export function runsBetween(from: number, to: number): { scheduled?: string; extra: boolean } {
  const s = settings();
  if (!s.on) return { extra: false };
  const day = new Date(from);
  const minOf = (t: number): number => {
    const d = new Date(t);
    return d.getHours() * 60 + d.getMinutes();
  };
  if (day.toDateString() !== new Date().toDateString()) return { extra: false };
  const starts = (s.pickedOn === todayStr() && s.picked?.length ? s.picked : s.times).map(toMin).sort((a, b) => a - b);
  const a = minOf(from);
  const b = minOf(to) || 24 * 60;
  const sched = starts.find((m) => m >= a && m < b);
  const max = s.extraRuns ?? EXTRA_RUNS_DEFAULT;
  const used = Math.max(extrasToday().length, started.day === todayStr() ? started.n : 0);
  const extra = !saverStopsExtras(s) && max > 0 && used < max && !!starts.length && b > starts[0] && a <= Math.min(starts[starts.length - 1] + EXTRA_AFTER_LAST_MIN, 23 * 60 + 30);
  return { ...(sched !== undefined ? { scheduled: toTime(sched) } : {}), extra };
}

/** Once a minute: start an extra run when the plan says so. */
async function tickExtra(): Promise<void> {
  if (!SUPPORTED) return;
  closeStaleExtras();
  let plan: ReturnType<typeof extraPlan>;
  try {
    plan = extraPlan();
  } catch (e) {
    deps.log(`autopilot: extra-run check failed: ${(e as Error).message}`);
    return;
  }
  if (!plan.go || limitBlocks()) return;
  starting = Date.now();
  try {
    const file = await writeExtra();
    for (const p of plan.due) {
      const t = tries.by.get(tryKey(p));
      tries.by.set(tryKey(p), { done: p.done, n: t && t.done === p.done ? t.n + 1 : 1 });
    }
    started = { day: todayStr(), n: (started.day === todayStr() ? started.n : 0) + 1 };
    deps.log(`autopilot: extra run ${plan.today + 1}/${plan.max} today for ${plan.due.map((p) => `${p.handle} ${SITE_LABEL[p.site]}`).join(', ')}`);
    if (MAC) {
      // What the launcher itself says (a script that fails before its report) goes to extra-launch.log. The script has its own watchdog.
      const said = fs.openSync(path.join(logsDir(), 'extra-launch.log'), 'w');
      const child = spawn('/bin/bash', [file], { detached: true, stdio: ['ignore', said, said], cwd: dir() });
      child.on('error', (e) => deps.log(`autopilot: extra run did not start: ${e.message}`));
      child.unref();
      fs.closeSync(said);
      return;
    }
    // Windows: through Task Scheduler, like the scheduled runs, as a task of its own with no times (it only ever runs
    // when started here). The script stops the AI at EXTRA_KILL_MIN itself; Windows' limit is the backstop a little later.
    if (!(await startOnDemand(extraTaskName(), file, EXTRA_KILL_MIN + 5, 'Krypt Marketo: a short extra run for posts still owed today, started by the hub between the scheduled runs. Set on the Autopilot page.'))) deps.log('autopilot: Windows did not start the extra run');
  } catch (e) {
    deps.log(`autopilot: could not start an extra run: ${(e as Error).message}`);
  }
}

/**
 * Windows: run a script once through Task Scheduler, as a task with no times of its own (registered or refreshed, then
 * started). A fully detached PowerShell started from the hub exits before running anything, so this is how the hub
 * starts a run itself; Windows stops it after `limitMin`. False when Windows did not take it.
 */
async function startOnDemand(name: string, file: string, limitMin: number, description: string): Promise<boolean> {
  const user = `${process.env.USERDOMAIN ?? os.hostname()}\\${process.env.USERNAME ?? os.userInfo().username}`;
  const r = await powershell(
    [
      `$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ${psQuote(`-NoProfile -WindowStyle Hidden -Command "& '${file.replace(/'/g, "''")}'"`)}`,
      `$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes ${limitMin}) -MultipleInstances IgnoreNew`,
      `$principal = New-ScheduledTaskPrincipal -UserId ${psQuote(user)} -LogonType Interactive`,
      `Register-ScheduledTask -TaskName ${psQuote(name)} -Description ${psQuote(description)} -Action $action -Settings $settings -Principal $principal -Force | Out-Null`,
      `Start-ScheduledTask -TaskName ${psQuote(name)}`,
      "'ok'",
    ].join('\n'),
  );
  if (!r.ok || !/ok\s*$/.test(r.out)) {
    deps.log(`autopilot: Task Scheduler did not take "${name}": ${r.out.slice(0, 300)}`);
    return false;
  }
  return true;
}

/** The extra-run task (Windows): one per profile window when several run at once. Test copies have their own. */
const extraTaskPrefix = (): string => `Krypt Marketo${deps.dev ? ' (dev)' : ''} Extra run`;
const extraTaskName = (): string => (instance.MULTI && profiles.count() > 1 ? `${extraTaskPrefix()} (${profiles.activeId()})` : extraTaskPrefix());

/**
 * An extra run past its limit (Windows stopped it, or the computer slept through it): its report is closed and its
 * flag removed, so the next runs don't wait on it.
 */
function closeStaleExtras(): void {
  try {
    for (const f of fs.readdirSync(dir())) if (/^extra-running-[a-z0-9_]+\.flag$/.test(f) && Date.now() - fs.statSync(path.join(dir(), f)).mtimeMs > (EXTRA_KILL_MIN + 3) * 60_000) fs.rmSync(path.join(dir(), f), { force: true });
    if (!fs.existsSync(logsDir())) return;
    for (const f of fs.readdirSync(logsDir())) {
      if (!/-extra\.txt$/.test(f)) continue;
      const full = path.join(logsDir(), f);
      const st = fs.statSync(full);
      if (Date.now() - st.mtimeMs < (EXTRA_KILL_MIN + 3) * 60_000 || Date.now() - st.mtimeMs > 24 * 3600_000) continue;
      if (/^Run ended/m.test(fs.readFileSync(full, 'utf8'))) continue;
      fs.appendFileSync(full, `\r\nStopped at its ${EXTRA_KILL_MIN}-minute limit.\r\n\r\nRun ended ${new Date().toString()}\r\n`);
      deps.log(`autopilot: extra run ${f} stopped at its ${EXTRA_KILL_MIN}-minute limit`);
    }
  } catch {
    /* no folder yet */
  }
}

/** The user's number of extra runs a day (0 = none). Saved as is: no upper bound. */
export const setExtraRuns = (n: number): Promise<AutopilotStatus> =>
  oneAtATime(async () => {
    const v = Math.round(Number(n));
    if (!Number.isFinite(v) || v < 0) throw new Error('Extra runs a day is a whole number from 0 up.');
    profiles.setAutopilot({ ...settings(), extraRuns: v });
    deps.log(`autopilot: extra runs ${v} a day`);
    return status();
  });

/**
 * A run's report counts as going this long after it started. Each AI is stopped at LIMIT_MIN (run.sh, and run.cmd's
 * watchdog), so this is that plus a few minutes for the stop to land in the report.
 */
const LIVE_MIN = LIMIT_MIN + 5;

type RunOutput = ReturnType<typeof readRunOutput>;

/**
 * Claude Code's stream-json (one event a line): its result line when the run finished. A run that was stopped has
 * none: its last words and the tokens its messages used stand in for it. Anything else is read as it is.
 */
function runOutput(raw: string): RunOutput {
  const out = runOutputOnly(raw);
  const plan = planMeterIn(raw);
  return plan && out.usage ? { ...out, usage: { ...out.usage, plan } } : out;
}

function runOutputOnly(raw: string): RunOutput {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return readRunOutput(raw);
  let events = 0;
  type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
  let result = '';
  let last = '';
  const loose: string[] = [];
  // One message can come as several events (one per part), each with the message's usage so far: the last one counts.
  const msgs = new Map<string, { model: string; usage: Usage }>();
  type Event = { type?: unknown; message?: { id?: unknown; model?: unknown; usage?: Usage; content?: unknown } };
  const parse = (line: string): Event | null => {
    try {
      const v = JSON.parse(line) as unknown;
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Event) : null;
    } catch {
      return null;
    }
  };
  for (const line of lines) {
    const o = parse(line);
    if (!o || typeof o.type !== 'string') {
      loose.push(line);
      continue;
    }
    events++;
    if (o.type === 'result') result = line;
    else if (o.type === 'assistant' && o.message && typeof o.message === 'object') {
      const m = o.message;
      if (m.usage && typeof m.usage === 'object') msgs.set(typeof m.id === 'string' ? m.id : `#${msgs.size}`, { model: typeof m.model === 'string' ? m.model : 'unknown', usage: m.usage });
      const said = (Array.isArray(m.content) ? (m.content as unknown[]) : [])
        .filter((b): b is { type: 'text'; text: string } => !!b && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string')
        .map((b) => b.text)
        .join('\n')
        .trim();
      if (said) last = said;
    }
  }
  if (!events) return readRunOutput(raw);
  if (result) return readRunOutput([...loose, result].join('\n'));
  const modelUsage: Record<string, { inputTokens: number; outputTokens: number; cacheReadInputTokens: number; cacheCreationInputTokens: number }> = {};
  for (const { model, usage: u } of msgs.values()) {
    const t = (modelUsage[model] ??= { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 });
    t.inputTokens += u.input_tokens ?? 0;
    t.outputTokens += u.output_tokens ?? 0;
    t.cacheReadInputTokens += u.cache_read_input_tokens ?? 0;
    t.cacheCreationInputTokens += u.cache_creation_input_tokens ?? 0;
  }
  const text = [...loose, 'The run was stopped before it wrote its report. Its last message:', last || '(none)'].join('\n');
  return readRunOutput(JSON.stringify({ type: 'result', result: text, modelUsage, num_turns: msgs.size }));
}

/** What each finished run's answer file says, by file, size and time (a stream-json file can be large: read once). */
const outputs = new Map<string, { stamp: string; out: RunOutput }>();

function sideOutput(side: string): RunOutput {
  const st = fs.statSync(side);
  const stamp = `${st.size}:${st.mtimeMs}`;
  const had = outputs.get(side);
  if (had?.stamp === stamp) return had.out;
  const out = runOutput(fs.readFileSync(side, 'utf8'));
  if (outputs.size > 40) outputs.delete(outputs.keys().next().value!);
  outputs.set(side, { stamp, out });
  return out;
}

function reportOf(file: string): AutopilotReport {
  const full = path.join(logsDir(), file);
  // Colour codes an app prints to a terminal (OpenCode and Krypt Code do, even into a file) are taken out.
  // eslint-disable-next-line no-control-regex
  const log = fs.readFileSync(full, 'utf8').replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '');
  const st = fs.statSync(full);
  const ended = /^Run ended/m.test(log);
  const running = !ended && Date.now() - st.mtimeMs < LIVE_MIN * 60_000;
  // An app that answers in JSON left its answer (and the tokens it used) in a file beside the report. Read once the
  // run is over: while it runs the file is only growing.
  let out: RunOutput = { text: '', warnings: [] };
  try {
    const side = full.replace(/\.txt$/, '.json');
    if (!running && fs.existsSync(side)) out = sideOutput(side);
  } catch {
    /* unreadable: the report is what the log says */
  }
  // The answer goes where it used to be printed: before the "exited with code" line.
  const logLines = log.split(/\r?\n/);
  const at = logLines.findIndex((l) => /exited with code \d+/.test(l));
  const lines = out.text || out.warnings.length ? [...logLines.slice(0, at < 0 ? logLines.length : at), ...out.warnings, ...out.text.split(/\r?\n/), ...(at < 0 ? [] : logLines.slice(at))] : logLines;
  const text = lines.join('\n');
  const m = /run-(\d{4}-\d{2}-\d{2})_(\d{2})(\d{2})(?:--([a-z0-9_]+))?/.exec(file);
  // A report with no profile in its name is from when there was only the first one.
  const profileId = m?.[4] ?? profiles.MAIN;
  return {
    profileId,
    profile: profiles.count() > 1 ? profiles.list().find((p) => p.id === profileId)?.name ?? 'a deleted profile' : undefined,
    file: full,
    at: m ? `${m[1]}T${m[2]}:${m[3]}` : st.mtime.toISOString(),
    running,
    ended,
    needs: lines.filter((l) => /NEEDS YOU/i.test(l)).map((l) => l.replace(/^[\s\-*•]+/, '').trim()).slice(0, 12),
    warnings: lines.filter((l) => /^(warning|error)\b|sign-in ends|please run \/login|invalid api key|not logged in|authentication|exited with code [1-9]|stopped at its \d+-minute limit|could not be started/i.test(l.trim())).map((l) => l.trim()).slice(0, 6),
    // The end of a long log is the report (an app that is not JSON prints its final answer last).
    text: text.length > 20_000 ? `…\n${text.slice(-20_000)}` : text,
    ...(isExtraReport(file) ? { extra: true } : {}),
    usage: out.usage ? { key: file, at: m ? `${m[1]}T${m[2]}:${m[3]}` : st.mtime.toISOString().slice(0, 16), kind: 'run', profileId, ...out.usage } : undefined,
  };
}

function reports(n = 8): AutopilotReport[] {
  if (!fs.existsSync(logsDir())) return [];
  return fs
    .readdirSync(logsDir())
    .filter((f) => /^run-.*\.txt$/.test(f))
    .sort()
    .reverse()
    .slice(0, n)
    .map(reportOf);
}

/**
 * Every report that can still be running: written to in the last LIMIT_MIN minutes (a running report is one that
 * has not ended and was written to that recently). Not "the newest few": with many profiles running at once, the
 * newest few can all have ended while an older one is still going.
 */
function liveReports(): AutopilotReport[] {
  if (!fs.existsSync(logsDir())) return [];
  const since = Date.now() - LIVE_MIN * 60_000;
  // Names carry the start date (local time): only the last two days can still be written to.
  const day = (d: number): string => new Date(d).toISOString().slice(0, 10);
  const oldest = `run-${day(Date.now() - 2 * 86_400_000)}`;
  return fs
    .readdirSync(logsDir())
    .filter((f) => /^run-.*\.txt$/.test(f) && f >= oldest)
    .filter((f) => {
      try {
        return fs.statSync(path.join(logsDir(), f)).mtimeMs >= since;
      } catch {
        return false;
      }
    })
    .map(reportOf);
}

const isRunning = (): boolean => liveReports().some((r) => r.running);

/** Deletes run reports (and their answer files) older than this many days; never one that may still be running. */
export function pruneReports(days: number): number {
  if (!(days > 0) || !fs.existsSync(logsDir())) return 0;
  const before = Date.now() - days * 86_400_000;
  let n = 0;
  for (const f of fs.readdirSync(logsDir())) {
    if (!/^run-.*\.(txt|json|txt\.err|txt\.out)$/.test(f)) continue;
    const full = path.join(logsDir(), f);
    try {
      if (fs.statSync(full).mtimeMs < before) {
        fs.unlinkSync(full);
        n++;
      }
    } catch {
      /* in use: next time */
    }
  }
  return n;
}

/** The report of the run working on the open profile right now (null when no run is). */
export function currentReport(): string | null {
  try {
    const multi = profiles.count() > 1;
    return liveReports().find((r) => r.running && (!multi || r.profileId === profiles.activeId()))?.file ?? null;
  } catch {
    return null;
  }
}

/** That run (by its report file) is still going. */
export function reportRunning(file: string): boolean {
  try {
    return liveReports().some((r) => r.file === file && r.running);
  } catch {
    return false;
  }
}

/** The open profile's newest scheduled run as it stands (running, ended, or stopped with no end): the hub's own check on it. */
// ── The AI plan's usage limit ──
// A run that hits the plan's limit ends at once ("You've hit your Fable limit · resets Dec 11, 6am"). The hub keeps
// until when in ai-limit.txt (ms since 1970 on the first line): the run scripts read it before starting the AI and
// skip the run, or start it on the model the user picked for this (Autopilot page). Gone once that time is past.
// The limit is the plan of the AI app that hit it (its id on line 5): runs of another app go on as usual.

const limitFile = (): string => path.join(dir(), 'ai-limit.txt');
/** The runs already counted for a limit: once one resets, the same run is never read as a new hit (it was, every hour). */
const limitSeenFile = (): string => path.join(dir(), 'ai-limit-seen.txt');
function limitSeen(): Set<string> {
  try {
    return new Set(fs.readFileSync(limitSeenFile(), 'utf8').split(/\r?\n/).filter(Boolean));
  } catch {
    return new Set();
  }
}
function markLimitSeen(file: string): void {
  try {
    const all = [...limitSeen(), file].slice(-60);
    fs.writeFileSync(limitSeenFile(), `${[...new Set(all)].join('\n')}\n`, 'utf8');
  } catch {
    /* worst case it is read once more */
  }
}
/** Whether a run really ended on the limit: its output's final result is the message. Older scripts also wrote a
 *  Limit line when the rules text the run read mentioned one. A run with no JSON output is taken at its word. */
function endedOnLimit(file: string): boolean {
  const json = file.replace(/\.txt$/i, '.json');
  try {
    const st = fs.statSync(json);
    const fd = fs.openSync(json, 'r');
    try {
      const n = Math.min(st.size, 6000);
      const buf = Buffer.alloc(n);
      fs.readSync(fd, buf, 0, n, st.size - n);
      return new RegExp(LIMIT_RESULT_RE).test(buf.toString('utf8'));
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return true;
  }
}
type LimitState = { until: number; line: string; model?: string; report: string; ai: AutopilotAi };

/** The AI app a run report was made with (its first line names it); Claude Code when it cannot be told. */
function reportAi(file: string): AutopilotAi {
  // Read from the file itself: a long report's text is cut from the front.
  let first = '';
  try {
    // The report list gives full paths (endedOnLimit opens them as they are): joined to logsDir they never opened,
    // so every limit was put down to Claude Code (audit 2026-12-19).
    const fd = fs.openSync(path.isAbsolute(file) ? file : path.join(logsDir(), file), 'r');
    try {
      const buf = Buffer.alloc(400);
      first = buf.toString('utf8', 0, fs.readSync(fd, buf, 0, 400, 0)).split(/\r?\n/, 1)[0] ?? '';
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    /* Claude Code, as before */
  }
  const hit = (Object.entries(AIS) as Array<[AutopilotAi, AiApp]>).find(([, a]) => `${first} `.includes(` with ${a.name} `));
  return hit ? hit[0] : 'claude';
}

/** The limit message at the start of the AI app's final JSON result (group 1 is the message). */
const LIMIT_RESULT_RE = '"result"\\s*:\\s*"((?:You(?:\'|\\\\u2019|\\u2019)ve hit your|You have hit your|Claude AI usage limit reached|(?:5-hour|session|weekly|usage) limit reached)[^"\\r\\n]{0,150})';
/** The limit message at the start of a line of plain output (group 1 is the message). */
const LIMIT_LINE_RE = '(?m)^\\s*((?:You(?:\'|\\u2019)ve hit your|You have hit your|Claude AI usage limit reached|(?:5-hour|session|weekly|usage) limit reached)[^\\r\\n]{0,150})';

function readLimit(): LimitState | null {
  try {
    // Line 5 is the AI app; a file written before it was kept has none, and only Claude Code's runs wrote one then.
    const [until, report, model, line, app] = fs.readFileSync(limitFile(), 'utf8').split(/\r?\n/);
    const u = Number(until);
    const ai = app && app.trim() in AIS ? (app.trim() as AutopilotAi) : 'claude';
    return Number.isFinite(u) && u > 0 ? { until: u, report: report ?? '', model: model || undefined, line: (line ?? '').trim(), ai } : null;
  } catch {
    return null;
  }
}

/** The limit while it holds (null once it reset, or when no run hit one). */
export function limitNow(): LimitState | null {
  const l = readLimit();
  return l && l.until > Date.now() ? l : null;
}

/** The limit while it holds for this AI app's runs (another app's plan does not stop them). */
const limitFor = (ai: AutopilotAi): LimitState | null => {
  const l = limitNow();
  return l && l.ai === ai ? l : null;
};

function limitView(l: LimitState): NonNullable<AutopilotStatus['limit']> {
  const fb = backupModel(l.ai);
  return { until: new Date(l.until).toISOString(), line: l.line, ...(l.model ? { model: l.model } : {}), ...(fb ? { fallback: fb } : {}) };
}

/**
 * Looks at the newest finished runs for a usage-limit line. Returns what changed: 'new' when a run just hit the limit
 * (the hub says so on Home and in Discord), 'over' when a limit it knew about has reset.
 */
export function checkLimit(): { change: 'new' | 'over' | null; limit: LimitState | null } {
  const had = readLimit();
  if (had && had.until <= Date.now()) {
    fs.rmSync(limitFile(), { force: true });
    return { change: 'over', limit: had };
  }
  let rs: AutopilotReport[] = [];
  try {
    rs = reports(6).filter((r) => !r.running && r.ended);
  } catch {
    return { change: null, limit: had };
  }
  for (const r of rs) {
    // Only runs of the last day count, and only one the hub has not read before.
    if (Date.now() - (Date.parse(r.at) || 0) > 86_400_000 || (had && had.report === r.file) || limitSeen().has(r.file)) break;
    // A run that went on with the backup model says so: its limit still holds for the model picked first.
    const hit = parseLimit(
      r.text
        .split('\n')
        .filter((l) => l.startsWith('Limit: '))
        .join('\n'),
    );
    if (!hit || hit.until <= Date.now()) continue;
    markLimitSeen(r.file);
    // A restart on the backup model already shows the first try ended on the limit (its output was overwritten by the backup's).
    if (!/^Started again with /m.test(r.text) && !endedOnLimit(r.file)) continue;
    const next: LimitState = { until: hit.until, line: hit.line, model: hit.model, report: r.file, ai: reportAi(r.file) };
    try {
      fs.writeFileSync(limitFile(), `${next.until}\n${next.report}\n${next.model ?? ''}\n${next.line.replace(/\s+/g, ' ')}\n${next.ai}\n`, 'utf8');
    } catch {
      /* the scripts then just run and hit it again */
    }
    deps.log(`autopilot: the AI's usage limit was reached (${hit.line.slice(0, 120)}); until ${new Date(hit.until).toISOString()}`);
    return { change: 'new', limit: next };
  }
  return { change: null, limit: had };
}

/** An extra run would only hit the limit again: none starts until it resets, unless a backup model is picked. */
const limitBlocks = (): boolean => !!limitFor(settings().ai) && !backupModel(settings().ai);

export function newestRun(): AutopilotReport | null {
  try {
    return reports(8).find((x) => !x.extra && x.profileId === profiles.activeId()) ?? null;
  } catch {
    return null;
  }
}

/** The newest finished (or abandoned) run, trimmed to its final report: get_today shows it so each run picks up where the last left off. */
export function lastRun(): { at: string; ended: boolean; summary: string } | null {
  try {
    // The open profile's own last full run (an extra run only posted): another profile's report says nothing about this one.
    const r = reports(12).find((x) => !x.running && !x.extra && x.profileId === profiles.activeId());
    if (!r) return null;
    const body = r.text.split(/\r?\n/).filter((l) => l.trim() && !/^Run (started|ended)\b/.test(l));
    // Whole lines from the end, up to about 3500 characters: a cut mid-line lost the report's first platform.
    const kept: string[] = [];
    let size = 0;
    for (const l of body.slice(-24).reverse()) {
      if (kept.length && size + l.length > 3500) break;
      kept.unshift(l.length > 3500 ? `…${l.slice(-3500)}` : l);
      size += l.length + 1;
    }
    const tail = kept.join('\n').trim();
    return { at: r.at, ended: r.ended, summary: tail || '(no report text)' };
  } catch {
    return null;
  }
}

/** How many runs are left today, the current one included (at least 1). Used to spread engagement over the day. */
export function runsLeftToday(): number {
  const s = settings();
  if (!s.on) return 1;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const starts = (s.pickedOn === todayStr() && s.picked?.length ? s.picked : s.times).map(toMin);
  return Math.max(1, starts.filter((m) => m > nowMin + 5).length + 1);
}

let rerolling = false;
/** Once a day, pick new random minutes for the runs. */
async function rerollIfStale(): Promise<void> {
  const s = settings();
  // Inside a change (enable and the others end with status()): queueing another change here would wait on itself forever.
  if (rerolling || inChange) return;
  // A tier whose model changed (Low and Medium: Sonnet to Opus, 2026-11-19), with the install still on the old one.
  const was = s.tier ? OLD_TIER_MODEL[s.tier] : undefined;
  if (s.tier && was && s.ai === 'claude' && s.model === was && USAGE_TIERS[s.tier].model !== was) {
    let busy = false;
    try {
      busy = isRunning();
    } catch {
      busy = true;
    }
    if (!busy) {
      const model = USAGE_TIERS[s.tier].model;
      rerolling = true;
      try {
        if (s.on && SUPPORTED) await oneAtATime(() => enableNow({ ai: s.ai, times: s.times, keepMinutes: true, model }));
        else profiles.setAutopilot({ ...s, model });
        deps.log(`usage tier ${s.tier}: model ${was} -> ${model}`);
      } catch (e) {
        deps.log(`autopilot: could not move the ${s.tier} tier to ${model}: ${(e as Error).message}`);
      } finally {
        rerolling = false;
      }
      return;
    }
  }
  if (!s.on || !SUPPORTED) return;
  // Several profiles and none in the runs (left that way by an older version): turn the schedule off.
  if (noneInRuns()) {
    rerolling = true;
    try {
      await disable();
      deps.log('autopilot: turned off, no profile has autopilot switched on');
    } catch (e) {
      deps.log(`autopilot: could not turn off: ${(e as Error).message}`);
    } finally {
      rerolling = false;
    }
    return;
  }
  // The run script on disk was written by an older Marketo (its AI start line is not today's): rewrite it, keeping
  // today's minutes. Never under a run: the script is being read while it runs.
  let old = false;
  try {
    // With each profile in its own window, the AI's start lines are in the per-profile scripts (run-part-<id>.cmd).
    const parts = fs.readdirSync(dir()).filter((f) => /^run-part-[a-z0-9_]+\.cmd$/.test(f));
    const text = [fs.readFileSync(scriptFile(), 'utf8'), ...parts.map((f) => fs.readFileSync(path.join(dir(), f), 'utf8'))].join('\n');
    // run.sh has each word in single quotes; run.cmd starts the AI encoded, with a plain note of it above.
    const sig = MAC ? AIS[s.ai].args.map(shq).join(' ') : winAiNote(s.ai);
    old = !!AIS[s.ai].json && !isRunning() && !scheduledFlags().length && !text.includes(sig);
  } catch {
    /* no script yet: turning autopilot on writes it */
  }
  if (s.pickedOn === todayStr() && !old) return;
  const keepMinutes = s.pickedOn === todayStr();
  rerolling = true;
  try {
    await enable({ ai: s.ai, times: s.times, keepMinutes });
  } catch (e) {
    deps.log(`autopilot: could not re-pick today's minutes: ${(e as Error).message}`);
  } finally {
    rerolling = false;
  }
}

// ── Is the AI app signed in ───────────────────────────────────────────────────
// A run of a signed-out Claude Code ends in a second with "Not logged in · Please run /login". The command-line
// program has its own sign-in: being signed in to the Claude desktop app or claude.ai does not count. So the hub asks
// it ("claude auth status") and offers a window that signs it in.
let authSeen: { at: number; bin: string; signedIn: boolean | null } | null = null;
let authAsking: Promise<boolean | null> | null = null;

/** What "claude auth status" printed: true / false, or null when it says neither (an older Claude Code). */
export function readAuthStatus(out: string): boolean | null {
  const m = /"loggedIn"\s*:\s*(true|false)/.exec(out);
  if (m) return m[1] === 'true';
  return /not logged in|please run \/login/i.test(out) ? false : null;
}

async function askClaudeAuth(bin: string): Promise<boolean | null> {
  const st = await launcher(bin).catch(() => null);
  if (!st || st.viaCmd) return null;
  return new Promise((resolve) => {
    execFile(st.cmd, [...st.pre, 'auth', 'status'], { windowsHide: true, timeout: 15_000, env: { ...process.env, ...(st.env ?? {}) } }, (_err, stdout, stderr) => resolve(readAuthStatus(`${stdout ?? ''}\n${stderr ?? ''}`)));
  });
}

/** Signed in or not, as last asked: again after a minute while it is signed out (or unknown), after ten while it is in. */
async function claudeSignedIn(bin: string): Promise<boolean | null> {
  const fresh = authSeen && authSeen.bin === bin && Date.now() - authSeen.at < (authSeen.signedIn ? 600_000 : 60_000);
  if (fresh) return authSeen!.signedIn;
  authAsking ??= askClaudeAuth(bin)
    .then((signedIn) => {
      authSeen = { at: Date.now(), bin, signedIn };
      return signedIn;
    })
    .catch(() => null)
    .finally(() => {
      authAsking = null;
    });
  // The page never waits long on it: a slow answer shows up at its next refresh.
  return Promise.race([authAsking, new Promise<boolean | null>((r) => setTimeout(() => r(authSeen?.bin === bin ? authSeen.signedIn : null), 3000))]);
}

/**
 * Opens a window that signs Claude Code in ("claude auth login": it opens the browser and waits). A script the system
 * opens in its own terminal window, so the user sees it and can answer it.
 */
export async function signIn(ai: AutopilotAi): Promise<string> {
  if (ai !== 'claude') throw new Error(`Open ${AIS[ai].name} once and sign in there.`);
  const bin = await whereAi('claude');
  if (!bin) throw new Error('Claude Code was not found on this computer (step 1 says how to get it).');
  fs.mkdirSync(dir(), { recursive: true });
  authSeen = null;
  if (MAC) {
    const file = path.join(dir(), 'sign-in-claude.command');
    const lines = ['#!/bin/bash', `export PATH=${shq(unixPath(bin))}`, 'echo "Signing in to Claude Code for Krypt Marketo. A browser page opens: sign in there, then come back here."', `${shq(bin)} auth login`, 'echo', 'echo "Done. Close this window, then press Run once now in Krypt Marketo."', ''];
    fs.writeFileSync(file, lines.join('\n'), { encoding: 'utf8', mode: 0o755 });
    fs.chmodSync(file, 0o755);
    return file;
  }
  const file = path.join(dir(), 'sign-in-claude.cmd');
  const lines = [
    '@echo off',
    WIN_UTF8,
    'title Sign in to Claude Code',
    'echo Signing in to Claude Code for Krypt Marketo.',
    'echo A browser page opens: sign in there, then come back to this window.',
    'echo.',
    `call "${bin.replace(/%/g, '%%')}" auth login`,
    'echo.',
    'echo Done. Close this window, then press "Run once now" in Krypt Marketo.',
    'pause',
    '',
  ];
  fs.writeFileSync(file, lines.join('\r\n'), 'utf8');
  return file;
}

/**
 * The models of the user's Krypt plan, as Krypt Code lists them ("krypt models": one provider/model a line), asked at
 * most every 6 hours and never waited for: the page shows the last list and the next status has the new one.
 */
let kryptSeen: { at: number; bin: string; list: string[] } | null = null;
function kryptModels(bin: string): string[] {
  if (kryptSeen && kryptSeen.bin === bin && Date.now() - kryptSeen.at < 6 * 3_600_000) return kryptSeen.list;
  const seen = { at: Date.now(), bin, list: kryptSeen?.bin === bin ? kryptSeen.list : [] };
  kryptSeen = seen;
  // Nothing listed (not signed in, no plan, or it could not be started): asked again in a few minutes.
  const retry = (): void => void (seen.at = Date.now() - 6 * 3_600_000 + 5 * 60_000);
  // Never throws: a .cmd or .bat launcher is refused by execFile without a shell (spawn EINVAL, thrown at once), so it is
  // started the way probeClaude starts one, and anything else that goes wrong only leaves the last list.
  void (async () => {
    try {
      const st = await launcher(bin);
      const [cmd, args] = st.viaCmd ? [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${bin}" models"`]] : [st.cmd, [...st.pre, 'models']];
      execFile(cmd, args, { windowsHide: true, timeout: 60_000, windowsVerbatimArguments: !!st.viaCmd, env: binEnv(bin, st.env), cwd: os.tmpdir() }, (_err, out) => {
        const list = String(out ?? '')
          .split(/\r?\n/)
          .map((l) => /^krypt\/(\S+)$/.exec(l.trim())?.[1] ?? '')
          .filter((m) => MODEL_NAME.test(m));
        if (list.length) seen.list = list;
        else retry();
      });
    } catch {
      retry();
    }
  })();
  return seen.list;
}

type TaskInfo = { registered: boolean; nextRun?: string; lastRun?: string; lastResult?: number; state?: string };
/** The scheduled task's state as last asked (status() is polled every 15-60 s all day). */
let taskSeen: { at: number; task: TaskInfo } | null = null;
const TASK_MS = 60_000;

export async function status(): Promise<AutopilotStatus> {
  await rerollIfStale();
  const s = settings();
  const supported = SUPPORTED;
  const ais = await Promise.all(
    (Object.keys(AIS) as AutopilotAi[]).map(async (id) => {
      const p = await whereAi(id);
      // Only the one that is used is asked whether it is signed in (asking starts the program).
      const signedIn = id === 'claude' && p && s.ai === 'claude' ? await claudeSignedIn(p) : null;
      // Krypt Code's models only while it is the saved app (its model picker works only then): asking starts the 270 MB
      // krypt-cli, which every user who merely has Krypt Code installed paid for once a minute.
      const models = id === 'krypt-code' && p ? (s.ai === 'krypt-code' ? kryptModels(p) : kryptSeen?.bin === p ? kryptSeen.list : undefined) : undefined;
      return { id, name: AIS[id].name, found: !!p, path: p ?? undefined, client: AIS[id].client, note: AIS[id].note, ...(AIS[id].own ? { selfConnects: true } : {}), ...(AIS[id].endpoint ? { endpoint: true } : {}), ...(models?.length ? { models } : {}), ...(signedIn === null ? {} : { signedIn }) };
    }),
  );
  let task: TaskInfo = { registered: false };
  // The task's state is asked of Windows (a PowerShell) or launchd at most once a minute, and again after any change.
  if (taskSeen && Date.now() - taskSeen.at < TASK_MS) task = taskSeen.task;
  else if (MAC) task = await macTask(s.pickedOn === todayStr() && s.picked?.length ? s.picked : s.times);
  else if (supported) {
    const r = await powershell(
      `$t = Get-ScheduledTask -TaskName ${psQuote(taskName())} -ErrorAction SilentlyContinue; if ($t) { $i = $t | Get-ScheduledTaskInfo; [pscustomobject]@{ state = "$($t.State)"; next = if ($i.NextRunTime) { $i.NextRunTime.ToString('o') } else { '' }; last = if ($i.LastRunTime -and $i.LastRunTime.Year -gt 2000) { $i.LastRunTime.ToString('o') } else { '' }; result = $i.LastTaskResult } | ConvertTo-Json -Compress } else { '{}' }`,
    );
    try {
      const j = JSON.parse(r.out.split(/\r?\n/).pop() || '{}') as { state?: string; next?: string; last?: string; result?: number };
      if (j.state) task = { registered: true, state: j.state, nextRun: j.next || undefined, lastRun: j.last || undefined, lastResult: j.result };
    } catch {
      /* leave it unregistered */
    }
  }
  if (task !== taskSeen?.task) taskSeen = { at: Date.now(), task };
  const rs = reports();
  // Every finished run goes into the usage ledger once.
  // With the saver level and the effort levels it ran on, so a level's effect can be measured later.
  const eff = runEfforts(s);
  for (const r of rs) if (r.ended && r.usage) usage.addRun({ ...r.usage, ...(s.saver && AIS[s.ai].saverEnv ? { saver: saverLevel(s.saver) as 'lean' | 'strong' } : {}), ...(s.tier ? { tier: s.tier } : {}), ...(s.ai === 'claude' ? { ...(ccFlags.effort ? { effort: eff.main } : {}), helperEffort: eff.helpers } : {}) });
  await endpointKey.load();
  return { supported, ...s, endpointKey: !!endpointKey.get(), on: s.on && task.registered, ais: ais.map((a) => ({ ...a, picksModel: !!AIS[a.id].modelFlag, measured: !!AIS[a.id].json, saves: !!AIS[a.id].saverEnv })), task, running: rs.some((r) => r.running), reports: rs, usage: usage.recent(30), folder: dir(), prompt: runPrompt(s), ...(limitFor(s.ai) ? { limit: limitView(limitFor(s.ai)!) } : {}), extra: (({ max, today, note }) => ({ max, today, note }))(extraPlan()), profiles: profiles.count() > 1 ? profiles.autopilotList().map((p) => p.name) : undefined };
}

/**
 * Force stop: every run going right now is ended (scheduled, started by hand, extra; every profile), its report is
 * closed with a line saying so, and the files that mark a run as going are taken away. Autopilot itself stays as it
 * is: the next run starts at its time. Chrome and the hub are left open; whatever the AI was in the middle of on a
 * page stays as it was.
 */
export async function stopNow(): Promise<AutopilotStatus> {
  if (!SUPPORTED) throw new Error('Autopilot runs on Windows and macOS only for now.');
  const live = liveReports().filter((r) => r.running);
  let flags: string[] = [];
  try {
    flags = fs.readdirSync(dir()).filter((f) => f === SCHED_FLAG || /^(scheduled|extra)-running-[a-z0-9_]+\.flag$/.test(f));
  } catch {
    /* no folder yet: nothing ever ran */
  }
  const r = await stopRuns(dir(), process.execPath);
  if (!r.found && !live.length && !flags.length) throw new Error('No run is going right now.');
  if (r.left) {
    deps.log(`autopilot: force stop: ${r.left} of ${r.found} processes are still there (${r.names.join(', ')})`);
    throw new Error(`The run did not stop fully: ${r.left} of its ${r.found} programs are still open. Press Force stop again; if it stays, restart the computer.`);
  }
  const stamp = new Date().toString();
  for (const rep of live) {
    try {
      // What the AI had printed so far sits in files beside the report until its watchdog adds it: the watchdog is gone.
      for (const side of [`${rep.file}.out`, `${rep.file}.err`]) {
        if (!fs.existsSync(side)) continue;
        fs.appendFileSync(rep.file, fs.readFileSync(side));
        fs.rmSync(side, { force: true });
      }
      if (!/^Run ended/m.test(fs.readFileSync(rep.file, 'utf8'))) fs.appendFileSync(rep.file, `\r\nStopped by you with Force stop.\r\n\r\nRun ended ${stamp}\r\n`);
    } catch (e) {
      deps.log(`autopilot: force stop: could not close the report ${path.basename(rep.file)}: ${(e as Error).message}`);
    }
  }
  for (const f of flags) fs.rmSync(path.join(dir(), f), { force: true });
  deps.log(`autopilot: force stop by the user: ${r.found} processes ended (${r.names.join(', ') || 'none found'}), ${live.length} report${live.length === 1 ? '' : 's'} closed`);
  taskSeen = null;
  return status();
}

export function openFolder(): string {
  fs.mkdirSync(logsDir(), { recursive: true });
  return dir();
}
