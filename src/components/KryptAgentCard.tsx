import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cpu, ExternalLink, Gauge, MessagesSquare, Puzzle, Sparkles, Terminal, X, Zap } from 'lucide-react';
import { useApp } from '../state/store';
import { tr } from '../i18n';
import { Card, PrimaryButton } from './ui';

// Krypt Agent, Krypt's token-saving agent harness, shown where people think about how much AI they use: the setup
// wizard's AI step, Setup > AI usage, the Usage page (user, 2026-12-18: "use Krypt Agent to get more usage").
// Every claim is from krypt.cc/agent as read that day: no "Coming soon" anywhere, only the link (user, 2026-12-18: releasing it the next day). The saving, "about 60% on average",
// is the user's own number: "about 60% on average" (2026-12-18), then "saves 50-60% more tokens" (2026-12-19).
// "Free and open source" only in the pop-up, which the user asked for in those words (2026-12-18); reels, captions and
// comments still never say it (the user's rule of 2026-12-16, shared/kryptPack.ts).

const AGENT_URL = 'https://krypt.cc/agent';

export function KryptAgentCard({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <Card className={['border-krypt-purple/30 bg-krypt-purple/[0.06]', className].filter(Boolean).join(' ')}>
      <div className="flex items-start gap-3" data-krypt-agent>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-krypt-purple/40 bg-krypt-purple/15 text-krypt-purple">
          <Zap className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">Get more out of your AI plan with Krypt Agent</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-white/75">
            Krypt's agent harness, built to waste fewer tokens: 50-60% fewer tokens for the same work. Same models, a smaller bill: earlier turns are folded into short notes instead of being sent to the model again on every step, so your plan or key lasts longer.
          </p>
          {!compact && <p className="mt-1 text-xs leading-relaxed text-krypt-muted">Bring a key from any provider, run a local model, or use a Krypt Code plan.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <PrimaryButton className="px-3 py-1.5 text-xs" onClick={() => void window.marketo.app.openExternal(AGENT_URL)}>
              <ExternalLink className="h-3.5 w-3.5" /> See Krypt Agent
            </PrimaryButton>
          </div>
        </div>
      </div>
    </Card>
  );
}

// ── The wizard's own page ──────────────────────────────────────────────────
// User, 2026-12-19: "krypt agent should be a full page, after the ai step ... an ad for agent ... link the
// https://krypt.cc/agent link. It also has a bunch more features ... saves 50-60% more tokens. Its a full agent
// harness, plugins, dynamic island, threads, works with any model". The features are the user's words and its page's.

const FEATURES: Array<{ icon: typeof Zap; title: string; about: string }> = [
  { icon: Gauge, title: '50-60% fewer tokens', about: 'The same work for about half the tokens: earlier turns become short notes instead of being sent again on every step.' },
  { icon: Cpu, title: 'Any model', about: 'A key from any provider, a model on your own computer, or a Krypt Code plan. Switch whenever you like.' },
  { icon: MessagesSquare, title: 'Threads', about: 'Keep separate conversations going side by side, each with its own context.' },
  { icon: Puzzle, title: 'Plugins', about: 'Add tools and models without touching the core.' },
  { icon: Sparkles, title: 'Dynamic island', about: 'What your agent is doing right now, always in view.' },
  { icon: Terminal, title: 'A full agent harness', about: 'In a window, in the terminal or headless, with a live meter of what every turn costs.' },
];

export function KryptAgentPage() {
  return (
    <div data-krypt-agent-page>
      <div className="relative overflow-hidden rounded-3xl border border-krypt-purple/30 bg-gradient-to-br from-krypt-purple/20 via-[#141020] to-[#0d0b14] p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-krypt-purple/40 bg-krypt-purple/15 text-krypt-purple">
            <Zap className="h-6 w-6" />
          </span>
          <div>
            <div className="text-sm font-semibold uppercase tracking-wide text-krypt-purple">Krypt Agent</div>
            <div className="mt-0.5 flex flex-wrap gap-2">
              <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] text-emerald-200">Free and open source</span>
            </div>
          </div>
        </div>
        <h1 className="mt-5 text-3xl font-bold leading-tight text-white">Use 50-60% fewer tokens on everything you do with AI</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/75">
          Krypt Agent is Krypt's full agent harness. The same models do the same work, and your plan or key lasts about twice as long. Pair it with Marketo, or use it for everything else you do with AI.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <PrimaryButton className="px-4 py-2 text-sm" onClick={() => void window.marketo.app.openExternal(AGENT_URL)}>
            <ExternalLink className="h-4 w-4" /> Get Krypt Agent
          </PrimaryButton>
          <span className="text-xs text-white/50">krypt.cc/agent</span>
        </div>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <div key={f.title} className="flex gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-krypt-purple" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white">{f.title}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-krypt-muted">{f.about}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-krypt-muted">You pay only your model provider, or nothing with a model on your own computer. Continue whenever you are ready: Marketo works with or without it.</p>
    </div>
  );
}

// ── The pop-up ──────────────────────────────────────────────────────────────
// User, 2026-12-18: "whenever users toggle on token saver, do a little pop up recommending krypt agent (free and
// opensource) to save even more tokens, and whenever users hit 80% usage limit on their subs, also ofc recommend krypt
// agent". The token saver one shows every time it is switched on; the plan one once per plan week (the meter Claude
// Code reports with each run, usage rows' plan.week; only Claude Code has it).

type Why = { kind: 'saver' } | { kind: 'plan'; pct: number; resetsAt?: number };
const EVENT = 'krypt-agent-popup';
const PLAN_LINE = 0.8;
const SEEN_KEY = 'kryptAgentPlanSeen';

/** Opens the Krypt Agent pop-up (the token saver was just switched on). */
export function askKryptAgent(why: Why): void {
  window.dispatchEvent(new CustomEvent<Why>(EVENT, { detail: why }));
}

const resetDay = (s?: number): string => (s ? new Date(s * 1000).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' }) : '');

export function KryptAgentPopup() {
  const [why, setWhy] = useState<Why | null>(null);
  const usage = useApp((s) => s.autopilot?.usage);

  useEffect(() => {
    const on = (e: Event): void => setWhy((e as CustomEvent<Why>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);

  // The newest plan reading: at 80% or more, once for that plan week.
  useEffect(() => {
    const last = [...(usage ?? [])].reverse().find((r) => typeof r.plan?.week === 'number');
    const week = last?.plan?.week;
    if (week === undefined || week < PLAN_LINE || week > 1.5) return;
    const resetsAt = last?.plan?.resetsAt;
    // A reading from a week that has already reset is not "this week" (audit 2026-12-19).
    if (resetsAt ? resetsAt * 1000 <= Date.now() : Date.now() - (Date.parse(last?.at ?? '') || 0) > 7 * 86_400_000) return;
    const key = String(resetsAt ?? last?.at?.slice(0, 10) ?? '');
    try {
      if (localStorage.getItem(SEEN_KEY) === key) return;
      localStorage.setItem(SEEN_KEY, key);
    } catch {
      /* no storage: it may show again next start */
    }
    setWhy({ kind: 'plan', pct: Math.min(100, Math.round(week * 100)), resetsAt });
  }, [usage]);

  useEffect(() => {
    if (!why) return;
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setWhy(null);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [why]);

  if (!why) return null;
  const close = (): void => setWhy(null);
  return createPortal(
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && close()} data-krypt-agent-popup>
      <div className="relative w-full max-w-md rounded-3xl border border-krypt-purple/30 bg-[#141020] p-6 shadow-2xl">
        <button className="absolute right-4 top-4 rounded-lg p-1 text-white/40 hover:bg-white/5 hover:text-white" onClick={close} aria-label={tr('Close')}>
          <X className="h-4 w-4" />
        </button>
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-krypt-purple/40 bg-krypt-purple/15 text-krypt-purple">
          <Zap className="h-5 w-5" />
        </span>
        {why.kind === 'saver' ? (
          <>
            <h2 className="mt-4 text-lg font-bold text-white">Token saver is on. Want to save even more?</h2>
            <p className="mt-1 text-sm text-white/70">The token saver trims what Marketo's runs use. Krypt Agent uses 50-60% fewer tokens, for everything you use AI for.</p>
          </>
        ) : (
          <>
            <h2 className="mt-4 text-lg font-bold text-white">{tr(`You have used ${why.pct}% of your AI plan this week`)}</h2>
            <p className="mt-2 text-sm font-semibold text-krypt-purple">Save more tokens with Krypt Agent: it uses 50-60% fewer tokens.</p>
            <p className="mt-1 text-sm text-white/70">
              {why.resetsAt ? tr(`It resets ${resetDay(why.resetsAt)}. When it runs out, runs stop until then.`) : 'When it runs out, runs stop until it resets.'}
            </p>
          </>
        )}
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">Krypt Agent</span>
            <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] text-emerald-200">Free and open source</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-white/70">
            Krypt's agent harness, built to waste fewer tokens: 50-60% fewer tokens for the same work. Same models, a smaller bill: earlier turns are folded into short notes instead of being sent again on every step. Bring a key from any provider, a local model or a Krypt Code plan; you pay only your model provider.
          </p>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <PrimaryButton className="px-3 py-2 text-sm" onClick={() => void window.marketo.app.openExternal(AGENT_URL)}>
            <ExternalLink className="h-4 w-4" /> See Krypt Agent
          </PrimaryButton>
          <button className="ml-auto text-xs text-white/45 hover:text-white/70" onClick={close}>
            Not now
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
