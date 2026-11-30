// The clock an AI run goes by. An AI has no sense of time: measured over 40 real runs, 12 of the 13 that tried
// engagement stopped "out of time" after about 23 real minutes of a 50-minute run, and six wrote a time into their
// report that was 8 to 26 minutes too high. The hub knows when the run started, so it says so in every page answer
// and in get_today: the AI stops guessing, and stops running shell commands to ask what time it is.

export interface RunNow {
  /** When the run started (ms). */
  startedAt: number;
  /** About how long it is meant to take, in minutes. */
  budgetMin: number;
  extra: boolean;
}

let source: () => RunNow | null = () => null;
let cached: { at: number; run: RunNow | null } = { at: 0, run: null };

/** Where the run going on now is read from (the autopilot's report of it). */
export function setSource(fn: () => RunNow | null): void {
  source = fn;
  cached = { at: 0, run: null };
}

/** The scheduled or extra run going on now (null = none: an AI the user connected by hand has no clock). */
export function now(): RunNow | null {
  const t = Date.now();
  // Asked on every page answer: looked up at most every 15 s.
  if (t - cached.at > 15_000) {
    let run: RunNow | null = null;
    try {
      run = source();
    } catch {
      run = null;
    }
    cached = { at: t, run };
  }
  return cached.run;
}

/** Whole minutes the run has been going. */
export const usedMin = (r: RunNow): number => Math.max(0, Math.floor((Date.now() - r.startedAt) / 60_000));

/** The clock in a line for the AI ('' when no run is going). */
export function line(): string {
  const r = now();
  if (!r) return '';
  const used = usedMin(r);
  const left = r.budgetMin - used;
  const base = `Run clock: ${used} of about ${r.budgetMin} min used`;
  if (left <= 0) return `${base}: time is up. Finish the step you are on, log_session, write the report.`;
  if (left <= Math.max(3, Math.round(r.budgetMin * 0.15))) return `${base}, ${left} left: wrap up after this step (log_session, then the report).`;
  // Early on the risk is the opposite one: stopping with most of the time unused.
  if (used < r.budgetMin * 0.6) return `${base}: plenty left, keep going through the plan.`;
  return `${base}.`;
}
