// AI models and token usage: which model an autopilot run uses, what a run
// used, and what a day of runs is likely to use. Shared by the hub (which
// records what each run reports) and the Autopilot page (which estimates).

/** The tokens one AI session used, as the AI app itself reported them. */
export interface RunUsage {
  /** What this row is: a run's report file name, or 'chat <day> <model>' for the built-in chat. */
  key: string;
  /** When it started (local, YYYY-MM-DDTHH:MM). */
  at: string;
  kind: 'run' | 'chat';
  /** The model that did most of the work, as the app names it ("claude-sonnet-5-5"). */
  model?: string;
  /** Tokens sent that were not already cached. */
  input: number;
  output: number;
  /** Tokens re-read from the cache: the long conversation sent again on every step. The bulk of a run. */
  cacheRead: number;
  cacheWrite: number;
  /** The run was made with the token saver on: its level (true = an older run, with the 150k summary point only). */
  saver?: boolean | 'lean' | 'strong';
  /** Claude Code: the effort the run and its helpers were started with. Missing on runs from before it was pinned. */
  effort?: string;
  helperEffort?: string;
  /** The usage tier it ran on. Missing on runs from before tiers (full runs). */
  tier?: UsageTier;
  /** What the AI app says this would cost at API list prices, in USD. Missing when it does not say. */
  cost?: number;
  /** Steps the AI took (one per reply). */
  turns?: number;
  minutes?: number;
  profileId?: string;
  /** The AI plan's own meter as Claude Code reported it at the run's start (rate_limit_event). */
  plan?: PlanMeter;
}

/** How much of the AI plan's windows is used (0-1), and when the week window resets (unix seconds). */
export interface PlanMeter {
  week?: number;
  fiveHour?: number;
  resetsAt?: number;
}

/** The plan meter at the START of a run (Claude Code sends it once, before the run's own use counts): the first one in
 *  the stream-json, filled in from later ones field by field (token swarm 2026-12-12; release audit). */
export function planMeterIn(raw: string): PlanMeter | undefined {
  let found: PlanMeter | undefined;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.includes('rate_limit_event')) continue;
    try {
      const o = JSON.parse(line) as { type?: string; rate_limit_info?: { unifiedWindows?: Record<string, { utilization?: unknown; resetsAt?: unknown }> } };
      const w = o.type === 'rate_limit_event' ? o.rate_limit_info?.unifiedWindows : undefined;
      if (!w) continue;
      const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
      const wk = w.seven_day;
      const fh = w.five_hour;
      const m: PlanMeter = { week: num(wk?.utilization), fiveHour: num(fh?.utilization), resetsAt: num(wk?.resetsAt) };
      if (m.week === undefined && m.fiveHour === undefined) continue;
      found = { week: found?.week ?? m.week, fiveHour: found?.fiveHour ?? m.fiveHour, resetsAt: found?.week !== undefined ? found.resetsAt : m.week !== undefined ? m.resetsAt : found?.resetsAt };
    } catch {
      /* not a whole event */
    }
  }
  return found;
}

/** What each run took of the plan's week: the meter at the start of the NEXT run in the same week minus its own (the
 *  meter is read at a run's start). The newest run has no share yet; nor does one whose next run is in another week. */
export function planShares(rows: RunUsage[]): Map<string, number> {
  const out = new Map<string, number>();
  const list = [...rows].sort((a, b) => a.at.localeCompare(b.at)).filter((r) => r.plan?.week !== undefined);
  for (let i = 0; i + 1 < list.length; i++) {
    const p = list[i].plan!;
    const n = list[i + 1].plan!;
    if (p.resetsAt !== n.resetsAt) continue;
    out.set(list[i].key, Math.max(0, n.week! - p.week!));
  }
  return out;
}

export interface TokenCount {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export const totalTokens = (u: TokenCount): number => u.input + u.output + u.cacheRead + u.cacheWrite;

/** USD per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface ModelChoice {
  /** What goes after --model ('' = leave it to the AI app's own setting). */
  id: string;
  label: string;
  hint: string;
  /** Text that names this family inside a full model name ("claude-sonnet-5-5" has "sonnet"). */
  family?: string;
  price?: ModelPrice;
}

/** When the prices below were read. They are Anthropic's API list prices; a subscription is not billed per token. */
export const PRICES_AS_OF = 'November 2026';

/**
 * Claude Code's models, by the short names its --model option takes (each means the newest model of that family).
 * Cache writes are priced as the one-hour kind Claude Code uses (twice the input price). Haiku is priced at its
 * long-prompt rate, because a run's conversation is well past the size where that rate starts.
 */
export const CLAUDE_MODELS: ModelChoice[] = [
  { id: '', label: "Claude Code's own setting", hint: 'Whatever model Claude Code is set to on this computer.' },
  { id: 'fable', label: 'Fable', hint: 'Most capable, and the most expensive.', family: 'fable', price: { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 16 } },
  { id: 'opus', label: 'Opus', hint: 'Very capable.', family: 'opus', price: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 8 } },
  { id: 'sonnet', label: 'Sonnet', hint: 'Fast and capable, well under half the cost of Fable on a run.', family: 'sonnet', price: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 4 } },
  { id: 'haiku', label: 'Haiku', hint: 'Smallest and cheapest. Not tried on full runs.', family: 'haiku', price: { input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 1 } },
];

// ── Usage tiers ──
// How much of an AI plan the scheduled runs take. A tier sets the model, the runs a day and the token saver (each can
// still be changed by itself afterwards), and how much one run takes on: how many platforms, how long it engages,
// how many new reels and web searches. That last part is what lets a $20 plan last the month: a run's tokens grow
// faster than its length, because every step re-reads the conversation so far. Anthropic and OpenAI publish no exact
// plan limits, so the plans named here are a starting point; the Usage page shows what runs really used.

export type UsageTier = 'low' | 'medium' | 'high' | 'max';
export const USAGE_TIER_IDS: UsageTier[] = ['low', 'medium', 'high', 'max'];

export interface TierSpec {
  id: UsageTier;
  label: string;
  /** Which plans it is meant for. */
  plan: string;
  /** Claude Code model short name. */
  model: string;
  /** Run times a day (local HH:MM). */
  times: string[];
  saver: SaverLevel;
  /** Claude Code: how hard the run itself thinks (--effort), unless the user picks another level. */
  effort: EffortLevel;
  /** Claude Code: how hard the helpers think, unless the user picks another level. */
  helperEffort: EffortLevel;
  /** Platforms each account works on in one run (0 = all of them); the rest come up in the next runs. */
  platformsPerRun: number;
  /** Accounts worked in one run (0 = all of them), unless the user set their own number (Setup > Performance). */
  accountsPerRun: number;
  /** Minutes of engagement per platform in a run (at most). */
  engageMin: number;
  /** About how long a run should take. */
  runMin: number;
  /** New reels made in one run (0 = as many as the day's targets need). */
  reelsPerRun: number;
  /** Web searches per reel (0 = as many as it takes). */
  searchesPerReel: number;
}

// Every tier runs on Opus or bigger (the user, 2026-11-19: Sonnet's runs were weaker); Low and Medium save by doing less.
// Effort (2026-12-18): runs pin it instead of taking the user's own Claude Code setting. The run itself stays on high on
// High and Max (what Krypt's runs had); Low and Medium get medium, Claude Code's own default for Opus. Helpers are on
// medium on every tier (the user: "helpers on medium good idea").
export const USAGE_TIERS: Record<UsageTier, TierSpec> = {
  low: { id: 'low', label: 'Low', plan: '$20 plans (Claude Pro, ChatGPT Plus): made to last the whole month', model: 'opus', times: ['12:00'], saver: 'lean', effort: 'medium', helperEffort: 'medium', platformsPerRun: 2, accountsPerRun: 1, engageMin: 6, runMin: 20, reelsPerRun: 1, searchesPerReel: 2 },
  medium: { id: 'medium', label: 'Medium', plan: 'a $20 plan with room to spare, or a light $100 plan', model: 'opus', times: ['10:00', '18:00'], saver: 'lean', effort: 'medium', helperEffort: 'medium', platformsPerRun: 4, accountsPerRun: 2, engageMin: 10, runMin: 35, reelsPerRun: 2, searchesPerReel: 4 },
  high: { id: 'high', label: 'High', plan: '$100 plans (Claude Max 5x)', model: 'opus', times: ['09:00', '15:00', '21:00'], saver: 'off', effort: 'high', helperEffort: 'medium', platformsPerRun: 0, accountsPerRun: 0, engageMin: 12, runMin: 50, reelsPerRun: 0, searchesPerReel: 0 },
  max: { id: 'max', label: 'Max', plan: '$200 plans (Claude Max 20x) or an API key: full runs, what Krypt runs', model: 'fable', times: ['09:00', '13:00', '17:00', '21:00'], saver: 'off', effort: 'high', helperEffort: 'medium', platformsPerRun: 0, accountsPerRun: 0, engageMin: 15, runMin: 60, reelsPerRun: 0, searchesPerReel: 0 },
};

// ── Effort and token saver levels ──
/** Claude Code's thinking effort levels, lowest first (its --effort option). Fewer hidden thinking tokens on a lower one. */
export type EffortLevel = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export const EFFORT_LEVELS: EffortLevel[] = ['low', 'medium', 'high', 'xhigh', 'max'];
export const isEffort = (v: unknown): v is EffortLevel => typeof v === 'string' && (EFFORT_LEVELS as string[]).includes(v);

/**
 * Token saver levels (Claude Code only). Lean: helpers think on medium at most, and a 200k summary point as a safety
 * net. Strong: Lean, plus the run itself on medium at most and the Low tier's caps (2 platforms and 1 account a run),
 * and no extra runs.
 */
export type SaverLevel = 'off' | 'lean' | 'strong';
export const SAVER_LEVELS: SaverLevel[] = ['off', 'lean', 'strong'];
/** The saved setting as a level: true (the old on/off switch) is Lean. */
export const saverLevel = (v: unknown): SaverLevel => (v === true || v === 'lean' ? 'lean' : v === 'strong' ? 'strong' : 'off');

const lower = (a: EffortLevel, b: EffortLevel): EffortLevel => (EFFORT_LEVELS.indexOf(a) <= EFFORT_LEVELS.indexOf(b) ? a : b);

/** The effort a run and its helpers get: the user's pick, else the tier's, held at medium by the token saver. */
export function runEfforts(s: { tier?: string; saver?: unknown; effort?: unknown; helperEffort?: unknown }): { main: EffortLevel; helpers: EffortLevel } {
  const t = tierOf(s.tier);
  const lvl = saverLevel(s.saver);
  const main = isEffort(s.effort) ? s.effort : t.effort;
  const helpers = isEffort(s.helperEffort) ? s.helperEffort : t.helperEffort;
  return { main: lvl === 'strong' ? lower(main, 'medium') : main, helpers: lvl === 'off' ? helpers : lower(helpers, 'medium') };
}

/** The tier a run is sized to: the picked one, with the Low tier's platform and account caps on the Strong token saver. */
export function runTier(s: { tier?: string; saver?: unknown }): TierSpec {
  const t = tierOf(s.tier);
  if (saverLevel(s.saver) !== 'strong') return t;
  const low = USAGE_TIERS.low;
  const cap = (a: number, b: number): number => (a > 0 ? Math.min(a, b) : b);
  return { ...t, label: `${t.label}, strong token saver`, platformsPerRun: cap(t.platformsPerRun, low.platformsPerRun), accountsPerRun: cap(t.accountsPerRun, low.accountsPerRun) };
}

/** Older installs have no tier: their runs were full runs. */
/** The model Low and Medium had until 2026-11-19: an install still on it there is moved to the tier's model now. */
export const OLD_TIER_MODEL: Partial<Record<UsageTier, string>> = { low: 'sonnet', medium: 'sonnet' };

export const tierOf = (t: string | undefined): TierSpec => USAGE_TIERS[(USAGE_TIER_IDS as string[]).includes(t ?? '') ? (t as UsageTier) : 'max'];

/** What the tier's settings are, in one line ("Sonnet · 1 run a day · 2 platforms a run · token saver"). */
export function tierSummary(t: TierSpec): string {
  const model = CLAUDE_MODELS.find((m) => m.id === t.model)?.label ?? t.model;
  return [model, `${t.times.length} run${t.times.length === 1 ? '' : 's'} a day`, t.platformsPerRun ? `${t.platformsPerRun} platforms a run` : 'every platform each run', t.accountsPerRun ? `${t.accountsPerRun} account${t.accountsPerRun === 1 ? '' : 's'} a run` : '', `~${t.runMin} min a run`, t.saver !== 'off' ? `token saver ${t.saver === 'strong' ? 'Strong' : 'Lean'}` : ''].filter(Boolean).join(' · ');
}

/**
 * A full run's tokens scaled to a tier's run length, for estimates before a run on that tier is measured. Steps grow
 * with the minutes, and each step re-reads everything before it, so re-reading grows faster than the length; 1.5 is
 * a middle guess between straight (1) and every step re-reading all (2). Rough until measured.
 */
export function tierRun<T extends TokenCount>(full: T, t: TierSpec): T {
  const k = Math.pow(Math.min(1, t.runMin / 60), 1.5);
  const steps = Math.min(1, t.runMin / 60);
  const run = { ...full, cacheRead: Math.round(full.cacheRead * k), cacheWrite: Math.round(full.cacheWrite * steps), output: Math.round(full.output * steps), input: Math.round(full.input * steps) };
  return withSaver(run, t.saver, t.effort);
}

/** A model name the run script can carry: letters, digits, dots, dashes and underscores only. */
export const MODEL_NAME = /^[A-Za-z0-9._-]{1,64}$/;

/** The price list entry for a model name, short ("sonnet") or full ("claude-sonnet-5-5"). */
export function priceOf(model: string | undefined): ModelPrice | undefined {
  const m = (model ?? '').toLowerCase();
  if (!m) return undefined;
  return CLAUDE_MODELS.find((c) => c.family && m.includes(c.family))?.price;
}

/** What that many tokens cost at a price list, in USD. */
export function costAt(u: TokenCount, p: ModelPrice): number {
  return (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000;
}

/**
 * A typical full run before this computer has measured one of its own: the middle of 20 real runs on Krypt's own
 * setup in November 2026 (seven platforms, about 140 steps, 35 minutes). A setup with fewer platforms uses less.
 */
export const BASELINE_RUN: TokenCount & { turns: number } = { input: 300, output: 37_000, cacheRead: 26_300_000, cacheWrite: 282_000, turns: 137 };

const middle = (list: number[]): number => {
  const v = [...list].sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : 0;
};

/** The typical run on this computer: the middle of its last measured runs (up to 10). Null before the first one. */
/**
 * Token saver (Lean and Strong): the conversation size (tokens) at which Claude Code is told to summarise it and carry
 * on. Only a safety net: since helpers came in, a run's own conversation passes 150k in only 4-5 of 17-19 runs, and a
 * summary costs about what it saves (token report 2026-12-18, measured), so it is set where it rarely comes into play.
 */
export const SAVER_WINDOW = 200_000;
/** Share of a run's output tokens that is hidden thinking (MEASURED, 2026-12-18: about 72%). */
export const THINK_SHARE = 0.72;
/** Helpers' share of a run (MEASURED, 2026-12-18: about 60% of its cost). */
export const HELPER_SHARE = 0.6;
/** Thinking left out going from high to medium effort (ESTIMATE: not measured yet). */
export const MEDIUM_CUT = 0.35;
/** Claude Max 20x: dollars of use at API prices per 1% of the weekly limit (ESTIMATE from hours when only runs went, 2026-12-18; other fits gave $7-20). */
export const PLAN_USD_PER_POINT_MAX20 = 13;
/**
 * A run as a token saver level is expected to change it, for when none has been measured with it on. ESTIMATE: what
 * saves is less thinking (helpers on medium; on Strong the run itself too), not the summary point, which comes to
 * about nothing. Strong's fewer platforms and accounts a run are not in it. `effort` is the run's own level without
 * the saver: already on medium, Strong takes nothing more off it.
 */
export function withSaver<T extends TokenCount>(run: T, level: SaverLevel = 'lean', effort: EffortLevel = 'high'): T {
  if (level === 'off') return run;
  const main = level === 'strong' && EFFORT_LEVELS.indexOf(effort) > EFFORT_LEVELS.indexOf('medium') ? 1 - HELPER_SHARE : 0;
  const cut = THINK_SHARE * MEDIUM_CUT * (HELPER_SHARE + main);
  return { ...run, output: Math.round(run.output * (1 - cut)) };
}

export function typicalRun(rows: RunUsage[]): (TokenCount & { runs: number; model?: string }) | null {
  const runs = rows.filter((r) => r.kind === 'run' && totalTokens(r) > 0).slice(-10);
  if (!runs.length) return null;
  return {
    input: middle(runs.map((r) => r.input)),
    output: middle(runs.map((r) => r.output)),
    cacheRead: middle(runs.map((r) => r.cacheRead)),
    cacheWrite: middle(runs.map((r) => r.cacheWrite)),
    runs: runs.length,
    model: runs[runs.length - 1].model,
  };
}

/** 26300000 -> "26.3M", 37000 -> "37k". */
export function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}k`;
  return String(Math.round(n));
}

export function fmtUsd(n: number): string {
  return n >= 100 ? `$${Math.round(n)}` : n >= 1 ? `$${n.toFixed(2)}` : `$${n.toFixed(n >= 0.1 ? 2 : 3)}`;
}

/**
 * What a run's files say, once the AI app was asked for its answer as JSON (Claude Code's --output-format json):
 * the report text, the usage, and anything that should be shown as a warning. `out` is that JSON file's content
 * ('' when there is none, as with an app that only prints text).
 */
export function readRunOutput(out: string): { text: string; usage?: TokenCount & { model?: string; cost?: number; turns?: number; minutes?: number; plan?: PlanMeter }; warnings: string[] } {
  const raw = out.trim();
  if (!raw) return { text: '', warnings: [] };
  type Result = {
    type?: string;
    result?: unknown;
    is_error?: boolean;
    total_cost_usd?: number;
    num_turns?: number;
    duration_ms?: number;
    credential_expires_at?: string;
    usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
    modelUsage?: Record<string, { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheCreationInputTokens?: number; costUSD?: number }>;
  };
  let j: Result | null = null;
  const loose: string[] = [];
  try {
    const whole = JSON.parse(raw) as unknown;
    if (whole && typeof whole === 'object' && !Array.isArray(whole)) j = whole as Result;
  } catch {
    // Something else was printed around it: take the line that is the result, keep the rest as text.
    for (const line of raw.split(/\r?\n/)) {
      let hit: Result | null = null;
      if (line.trim().startsWith('{')) {
        try {
          const o = JSON.parse(line) as Result;
          if (o && typeof o === 'object' && (o.type === 'result' || 'result' in o)) hit = o;
        } catch {
          /* not the result line */
        }
      }
      if (hit) j = hit;
      else if (line.trim()) loose.push(line);
    }
  }
  if (!j) return { text: raw, warnings: [] };
  const warnings: string[] = [];
  const text = [...loose, typeof j.result === 'string' ? j.result : ''].filter(Boolean).join('\n');
  if (j.is_error) warnings.push(`Error: the AI app stopped with an error. ${text.split(/\r?\n/)[0]?.slice(0, 200) ?? ''}`.trim());
  const ends = j.credential_expires_at ? Date.parse(j.credential_expires_at) : NaN;
  if (Number.isFinite(ends) && ends - Date.now() < 3 * 86_400_000) warnings.push(`Warning: this sign-in ends ${new Date(ends).toISOString().slice(0, 10)}. Run "claude auth login" before then, or "claude setup-token" for a long-lived one.`);
  // Every model that took part counts (helpers on a smaller model too); the one that cost most names the run.
  const models = Object.entries(j.modelUsage ?? {});
  const sum = (pick: (m: NonNullable<Result['modelUsage']>[string]) => number | undefined): number => models.reduce((n, [, m]) => n + (pick(m) ?? 0), 0);
  const u = j.usage ?? {};
  const usage = models.length
    ? { input: sum((m) => m.inputTokens), output: sum((m) => m.outputTokens), cacheRead: sum((m) => m.cacheReadInputTokens), cacheWrite: sum((m) => m.cacheCreationInputTokens) }
    : { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 };
  if (totalTokens(usage) === 0 && j.total_cost_usd === undefined) return { text, warnings };
  const main = [...models].sort((a, b) => (b[1].costUSD ?? 0) - (a[1].costUSD ?? 0))[0]?.[0];
  return {
    text,
    warnings,
    usage: { ...usage, model: main, cost: typeof j.total_cost_usd === 'number' ? j.total_cost_usd : undefined, turns: j.num_turns, minutes: typeof j.duration_ms === 'number' ? Math.round(j.duration_ms / 60_000) : undefined },
  };
}

// ── The AI plan's usage limit ──
// A run that starts after the user's plan ran out ends at once with a line like Claude Code's "You've hit your Fable
// limit · resets Dec 11, 6am (America/Chicago)". The hub reads that line to know until when runs would fail the same way.

export interface AiLimit {
  /** The model or plan part that ran out ("Fable"), when the line names it. */
  model?: string;
  /** When it resets (ms since 1970); a guess an hour ahead when the line gives no time. */
  until: number;
  /** The line as the AI app wrote it. */
  line: string;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** The offset of a time zone from UTC at a moment, in ms (local wall time minus UTC). */
function zoneOffset(at: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(at));
  const n = (t: string): number => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour') % 24, n('minute'), n('second')) - Math.floor(at / 1000) * 1000;
}

/** A wall time (year, month 0-11, day, hour, minute) in a time zone (or this computer's), as ms since 1970. */
function wallTime(y: number, mo: number, d: number, h: number, mi: number, zone?: string): number {
  if (!zone) return new Date(y, mo, d, h, mi).getTime();
  const guess = Date.UTC(y, mo, d, h, mi);
  let t = guess - zoneOffset(guess, zone);
  t = guess - zoneOffset(t, zone);
  return t;
}

/** The usage-limit line in what a run printed, and when that limit resets. Null when the run did not hit one. */
export function parseLimit(text: string, now = Date.now()): AiLimit | null {
  // Older Claude Code: "Claude AI usage limit reached|1733900000".
  const epoch = /usage limit reached\|(\d{10})\b/i.exec(text);
  if (epoch) return { until: Number(epoch[1]) * 1000, line: 'Claude AI usage limit reached' };
  const m = /(?:\b(?:you(?:'|’)ve|you have) |^Limit: )?(?:hit|reached) your ([^\n·.]{0,30}?)\s*(?:usage )?limit[^\n]{0,120}|\b(?:usage|session|weekly|5-hour) limit reached[^\n]{0,120}/i.exec(text);
  if (!m) return null;
  const line = m[0].replace(/\\n.*$/, '').replace(/["\\]+$/, '').trim();
  const model = m[1]?.trim() && !/^usage$/i.test(m[1].trim()) ? m[1].trim() : undefined;
  const r = /resets\s+(?:(?:at|on)\s+)?(?:([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*\(([A-Za-z_]+(?:\/[A-Za-z_+-]+)*)\))?/i.exec(line);
  let until = now + 3600_000;
  if (r) {
    let zone: string | undefined = r[6];
    try {
      if (zone) new Intl.DateTimeFormat('en-US', { timeZone: zone });
    } catch {
      zone = undefined;
    }
    let h = Number(r[3]) % 12;
    if (!r[5]) h = Number(r[3]) % 24;
    else if (r[5].toLowerCase() === 'pm') h += 12;
    const mi = Number(r[4] ?? 0);
    // Today's date where the limit's clock is.
    const here = zone ? new Date(now + zoneOffset(now, zone)) : new Date(now);
    const [y, mo0, d0] = zone ? [here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate()] : [here.getFullYear(), here.getMonth(), here.getDate()];
    const mo = r[1] ? MONTHS.indexOf(r[1].slice(0, 3).toLowerCase()) : mo0;
    if (mo >= 0) {
      const d = r[2] ? Number(r[2]) : d0;
      let t = wallTime(y, mo, d, h, mi, zone);
      // A date that already went by is next year's (Dec 31 seen in January); a bare time that went by is tomorrow's.
      if (r[1] && t < now - 86_400_000 * 2) t = wallTime(y + 1, mo, d, h, mi, zone);
      else if (!r[1] && t <= now) t += 86_400_000;
      if (Number.isFinite(t) && t > now - 3600_000 && t < now + 31 * 86_400_000) until = t;
    }
  }
  return { model, until, line };
}
