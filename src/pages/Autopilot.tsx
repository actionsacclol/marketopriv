import { loc } from '../i18n';
import { runWhen } from '../lib/autopilotWindow';
import { SOFT_RUNS_A_DAY } from '@shared/perf';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Bot, Check, ChevronDown, CircleAlert, CircleCheck, Clock, FolderOpen, Play, Plug, Plus, Power, RefreshCw, X } from 'lucide-react';
import type { AutopilotAi, AutopilotReport, AutopilotStatus, ClientInfo } from '@shared/types';
import { Card, GhostButton, Page, PrimaryButton, Section } from '../components/ui';
import { useApp } from '../state/store';
import { ModelPicker, usageLine } from '../components/AiUsage';
import { EndpointPicker } from '../components/EndpointPicker';
import { cls } from '../lib/format';
import { CLAUDE_MODELS, EFFORT_LEVELS, runEfforts, saverLevel, tierOf, type EffortLevel } from '@shared/aiUsage';

const PRESETS: Array<{ label: string; times: string[] }> = [
  { label: '2 a day', times: ['10:00', '19:00'] },
  { label: '3 a day', times: ['09:00', '15:00', '21:00'] },
  { label: '4 a day', times: ['09:00', '13:00', '17:00', '21:00'] },
];

const fmtWhen = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const today = new Date().toDateString() === d.toDateString();
  return `${today ? 'today' : d.toLocaleDateString(loc(), { weekday: 'short', month: 'short', day: 'numeric' })} ${d.toLocaleTimeString(loc(), { hour: 'numeric', minute: '2-digit' })}`;
};

/** Goal-driven extra runs: how many a day (the user's number), and what the planner sees right now. */
function ExtraRuns({ st, busy, onSet }: { st: AutopilotStatus; busy: boolean; onSet: (n: number) => void }) {
  const [n, setN] = useState(String(st.extra.max));
  useEffect(() => setN(String(st.extra.max)), [st.extra.max]);
  const v = Math.round(Number(n));
  const valid = n.trim() !== '' && Number.isFinite(v) && v >= 0;
  return (
    <div className="space-y-1.5 border-t border-white/5 pt-3">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-sm">Extra runs for posts still owed</span>
        <input type="number" min={0} className="input w-20 py-1 font-mono text-xs" value={n} onChange={(e) => setN(e.target.value)} />
        <span className="text-xs text-krypt-muted">a day</span>
        <GhostButton small disabled={busy || !valid || v === st.extra.max} onClick={() => onSet(v)}>
          Save
        </GhostButton>
      </div>
      <p className="text-[11px] leading-relaxed text-krypt-muted">
        Between the main runs, a short run (about 15 min) starts by itself when a platform still owes posts today and its spacing allows the next one: it posts and answers comments, nothing else. Off on the Strong token saver (and on the Low and Medium tiers with any token saver on), since each one uses more of your AI plan. 0 turns them off.
      </p>
      {st.on && (
        <p className="text-[11px] text-white/70">
          Today {st.extra.today} of {st.extra.max}. {st.extra.note}
        </p>
      )}
    </div>
  );
}

function Report({ r, open, onToggle }: { r: AutopilotReport; open: boolean; onToggle: () => void }) {
  return (
    <div className="px-4 py-3">
      <button className="flex w-full items-center gap-2 text-left text-sm" onClick={onToggle}>
        <span className={cls('h-2 w-2 rounded-full', r.running ? 'animate-pulse bg-krypt-purple' : r.needs.length || r.warnings.length ? 'bg-amber-400' : r.ended ? 'bg-emerald-400' : 'bg-rose-400')} />
        <span className="font-medium">{fmtWhen(r.at)}</span>
        {r.profile && <span className="rounded-md border border-krypt-purple/30 bg-krypt-purple/10 px-1.5 py-0.5 text-[11px] text-white/80">{r.profile}</span>}
        {r.extra && <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[11px] text-krypt-muted">extra</span>}
        <span className="text-xs text-krypt-muted">{r.running ? 'running now' : !r.ended ? 'stopped before the end' : r.needs.length ? `${r.needs.length} thing${r.needs.length === 1 ? '' : 's'} need you` : 'done'}</span>
        <ChevronDown className={cls('ml-auto h-4 w-4 text-krypt-muted transition', open && 'rotate-180')} />
      </button>
      {(r.needs.length > 0 || r.warnings.length > 0) && (
        <div className="mt-2 space-y-1">
          {r.warnings.map((w, i) => (
            <div key={`w${i}`} className="flex gap-2 text-xs text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
            </div>
          ))}
          {r.needs.map((n, i) => (
            <div key={`n${i}`} className="flex gap-2 text-xs text-amber-200">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {n.replace(/^NEEDS YOU:?\s*/i, '')}
            </div>
          ))}
        </div>
      )}
      {r.usage && <div className="mt-1.5 pl-4 font-mono text-[11px] text-krypt-muted">{usageLine(r.usage)}</div>}
      {open && <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-[11px] text-white/75">{r.text}</pre>}
    </div>
  );
}

export default function Autopilot() {
  const toast = useApp((s) => s.toast);
  const go = useApp((s) => s.go);
  const browser = useApp((s) => s.browser);
  const db = useApp((s) => s.db)!;
  // The last status read shows at once; a fresh one follows.
  const cached = useApp.getState().autopilot;
  const [st, setStLocal] = useState<AutopilotStatus | null>(cached);
  const setSt = (s: AutopilotStatus): void => {
    setStLocal(s);
    useApp.setState({ autopilot: s });
  };
  const [clients, setClients] = useState<ClientInfo[]>([]);
  const [ai, setAi] = useState<AutopilotAi>(cached?.ai ?? 'claude');
  const [times, setTimes] = useState<string[]>(cached?.times ?? []);
  const [newTime, setNewTime] = useState('12:00');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);

  const refresh = useCallback(async (first = false): Promise<void> => {
    const s = await window.marketo.autopilot.status();
    setSt(s);
    if (first && !cached) {
      setAi(s.ai);
      setTimes(s.times);
    }
    // The picked AI is not on this computer and another one is (a Codex-only setup starts out on Claude Code): pick that one.
    if (!s.on) setAi((cur) => (s.ais.find((x) => x.id === cur)?.found ? cur : (s.ais.find((x) => x.found)?.id ?? cur)));
    void window.marketo.mcp.clients().then(setClients);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void refresh(true);
    const t = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(t);
  }, [refresh]);

  const act = async (f: () => Promise<{ ok: boolean; data?: AutopilotStatus; message?: string }>, done: string): Promise<void> => {
    setBusy(true);
    const r = await f();
    setBusy(false);
    if (r.ok && r.data) {
      setSt(r.data);
      toast('ok', done);
    } else toast('error', r.message ?? 'That did not work.');
  };

  if (!st) return <Page title="Autopilot">Loading…</Page>;
  const pick = st.ais.find((x) => x.id === ai)!;
  const client = clients.find((c) => c.id === pick.client);
  const connected = !!client?.connected;
  const notSignedIn = browser.flatMap((b) => {
    const a = db.igAccounts.find((x) => x.id === b.accountId);
    if (!a) return [];
    const out: string[] = [];
    if (a.instagram !== false && !b.loggedIn) out.push(`${a.handle} Instagram`);
    if (a.youtube?.enabled && b.youtube && !b.youtube.loggedIn) out.push(`${a.handle} YouTube`);
    for (const n of ['x', 'tiktok', 'facebook', 'threads', 'pinterest', 'discord'] as const) if (a[n]?.enabled && b[n] && !b[n]!.loggedIn) out.push(`${a.handle} ${n === 'x' ? 'X' : n[0].toUpperCase() + n.slice(1)}`);
    return out;
  });
  const changed = st.on && (st.ai !== ai || st.times.join() !== [...times].sort().join());
  const ready = st.supported && pick.found && connected && times.length > 0 && db.igAccounts.length > 0;
  // What is still missing, said out loud: greyed-out buttons alone read as "this does not work with my AI".
  const missing = !st.supported
    ? []
    : [
        ...(!pick.found ? [`${pick.name} was not found on this computer (step 1 says how to get it)`] : !connected ? [`${pick.name} is not connected to Marketo yet: press Connect in step 1`] : []),
        ...(times.length ? [] : ['pick at least one time in step 2']),
        ...(db.igAccounts.length ? [] : ['add an account first (Accounts page)']),
      ];

  return (
    <Page
      title="Autopilot"
      subtitle="Your AI runs Marketo by itself a few times a day: messages, engagement, new posts, replies and stats, inside every platform's daily limits. Set it up once and leave the computer on."
      actions={
        <GhostButton small onClick={() => void refresh()}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </GhostButton>
      }
    >
      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        <div>
          <Section title="Status">
            <Card className="space-y-3">
              <div className="flex items-center gap-3">
                <span className={cls('flex h-10 w-10 items-center justify-center rounded-xl', st.on ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-krypt-muted')}>
                  <Bot className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{!st.supported ? 'Windows and macOS only for now' : st.on ? `On · ${st.ais.find((x) => x.id === st.ai)?.name} · ${st.times.join(', ')}` : 'Off'}</div>
                  <div className="text-xs text-krypt-muted">
                    {st.running ? 'A run is going now.' : st.on ? `Next run ${runWhen(st.task.nextRun)}. Each run starts at a random minute up to 30 min after its time (picked fresh every day), so it doesn't look scheduled.` : 'Nothing runs until you turn it on.'}
                    {st.task.lastRun ? ` · last ran ${fmtWhen(st.task.lastRun)}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {!st.on || changed ? (
                  <PrimaryButton disabled={busy || !ready} onClick={() => void act(() => window.marketo.autopilot.enable({ ai, times }), changed ? 'Autopilot updated.' : 'Autopilot is on.')}>
                    <Power className="h-4 w-4" /> {changed ? 'Save changes' : 'Turn on autopilot'}
                  </PrimaryButton>
                ) : (
                  <GhostButton disabled={busy} onClick={() => void act(() => window.marketo.autopilot.disable(), 'Autopilot is off.')}>
                    <Power className="h-4 w-4" /> Turn off
                  </GhostButton>
                )}
                <GhostButton disabled={busy || st.running || !ready} onClick={() => void act(() => window.marketo.autopilot.runNow(ai), 'Started a run. Its report shows up below when it ends.')}>
                  <Play className="h-4 w-4" /> Run once now
                </GhostButton>
                <GhostButton small onClick={() => void window.marketo.autopilot.openFolder()}>
                  <FolderOpen className="h-3.5 w-3.5" /> Files
                </GhostButton>
              </div>
              {pick.id === 'claude' && pick.found && pick.signedIn === false && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                  <CircleAlert className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">Claude Code is not signed in on this computer, so every run stops at once ("Not logged in"). Being signed in to the Claude desktop app or claude.ai is not enough: it has its own sign-in.</span>
                  <PrimaryButton disabled={busy} onClick={() => void act(() => window.marketo.autopilot.signIn('claude'), 'A sign-in window opened: sign in in the browser, then press Refresh here.')}>
                    Sign in to Claude Code
                  </PrimaryButton>
                </div>
              )}
              {!ready && !st.on && missing.length > 0 && (
                <p className="flex items-start gap-1.5 text-xs text-amber-300">
                  <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>Can't start yet: {missing.join('; ')}.</span>
                </p>
              )}
            </Card>
          </Section>

          <Section title="1 · Which AI runs it" description="It runs in the background with no window, can use only Marketo's tools, and stops after 90 minutes.">
            <Card padded={false} className="divide-y divide-white/5">
              {st.ais.map((x) => {
                const c = clients.find((y) => y.id === x.client);
                const sel = ai === x.id;
                return (
                  <div key={x.id} className={cls('flex items-center gap-3 px-4 py-3', sel && 'bg-krypt-purple/10')}>
                    <button disabled={!x.found} onClick={() => setAi(x.id)} className={cls('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border', sel ? 'border-krypt-purple bg-krypt-purple' : 'border-white/25', !x.found && 'opacity-40')}>
                      {sel && <Check className="h-3 w-3" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-medium">{x.name}</span>
                        {x.id === 'claude' && <span className="rounded-full bg-krypt-purple/20 px-2 py-0.5 text-[10px] text-krypt-purple">Recommended</span>}
                      </div>
                      <div className="text-[11px] text-krypt-muted">
                        {!x.found
                          ? x.id === 'codex'
                            ? 'Its command-line program was not found. The ChatGPT app or an editor extension is not enough for scheduled runs: install the Codex CLI (in a terminal: npm install -g @openai/codex), run codex once to sign in, then press Refresh.'
                            : x.id === 'opencode'
                              ? 'Its command-line program was not found. The OpenCode desktop app alone is not enough for scheduled runs: install the command-line one (in a terminal: npm install -g opencode-ai), run opencode once and connect a provider there, then press Refresh.'
                              : x.id === 'gemini'
                                ? 'Not found on this computer. Install Gemini CLI (in a terminal: npm install -g @google/gemini-cli), run gemini once to sign in, then press Refresh.'
                                : x.id === 'cursor'
                                  ? 'Its command-line agent was not found. The Cursor editor alone is not enough for scheduled runs: install cursor-agent (cursor.com/cli), run cursor-agent login once, then press Refresh.'
                                  : x.id === 'copilot'
                                    ? 'Its command-line program was not found. Copilot in VS Code alone is not enough for scheduled runs: install it (in a terminal: npm install -g @github/copilot), run copilot once and /login, then press Refresh.'
                                    : x.id === 'krypt-code'
                                      ? 'Not found on this computer. Install Krypt Code (krypt.cc/code), open it once and sign in with your Krypt account (/connect, then Krypt), then press Refresh.'
                                      : 'Not found on this computer. Install Claude Code (claude.com/claude-code), open it once to sign in, then press Refresh.'
                          : x.selfConnects
                            ? 'Installed. Marketo hands it its tools for each run, no Connect needed. Sign in to it once in a terminal if you have not.'
                            : c?.connected
                              ? 'Installed and connected to Marketo.'
                              : 'Installed, not connected to Marketo yet.'}
                        {x.found && x.note ? ` ${x.note}` : ''}
                      </div>
                    </div>
                    {x.found && !x.selfConnects && c && !c.connected && (
                      <PrimaryButton className="px-3 py-1.5 text-xs" onClick={() => void window.marketo.mcp.connect(c.id).then((r) => { toast(r.ok ? 'ok' : 'error', r.message ?? (r.ok ? 'Connected.' : 'Failed.')); void refresh(); })}>
                        <Plug className="h-3.5 w-3.5" /> Connect
                      </PrimaryButton>
                    )}
                  </div>
                );
              })}
            </Card>
            {!st.ais.some((x) => x.found) && (
              <p className="mt-2 text-xs text-amber-300">
                Scheduled runs need one of these as a command-line program on this computer. Connecting an AI on the AI page lets you talk to Marketo yourself; autopilot starts the program by itself, so it has to be installed too.
              </p>
            )}
          </Section>

          <Section title="2 · When it runs" description="The main runs do everything: messages, engagement, posts, replies and stats, inside every platform's daily limits. 3 or 4 a day is a good default. Extra runs fill in the posts that are still owed in between.">
            <Card className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button key={p.label} onClick={() => setTimes(p.times)} className={cls('rounded-full border px-3 py-1 text-xs', times.join() === p.times.join() ? 'border-krypt-purple bg-krypt-purple/15 text-white' : 'border-white/10 text-krypt-muted hover:text-white')}>
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[...times].sort().map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono text-xs">
                    <Clock className="h-3 w-3 text-krypt-muted" /> {t}
                    <button className="text-krypt-muted hover:text-rose-300" onClick={() => setTimes(times.filter((x) => x !== t))}>
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input type="time" className="input w-28 py-1 font-mono text-xs" value={newTime} onChange={(e) => setNewTime(e.target.value)} />
                <GhostButton small disabled={!newTime || times.includes(newTime)} onClick={() => setTimes([...times, newTime])}>
                  <Plus className="h-3.5 w-3.5" /> Add
                </GhostButton>
              </div>
              {times.length > SOFT_RUNS_A_DAY && (
                <p className="text-xs text-amber-300">
                  {times.length} runs a day is over the {SOFT_RUNS_A_DAY} Krypt suggests. Each run is a full session on every account: more of your AI plan, and more activity a day than most people show, which platforms can flag, limit or lock. Your call.
                </p>
              )}
              <ExtraRuns st={st} busy={busy} onSet={(n) => void act(() => window.marketo.autopilot.setExtraRuns(n), n ? `Up to ${n} extra run${n === 1 ? '' : 's'} a day.` : 'Extra runs are off.')} />
            </Card>
          </Section>

          <Section title="3 · Which model" description="The model the scheduled runs use. A bigger model reasons better and uses more of your plan or your API budget.">
            <Card className="space-y-2">
              {pick.id === 'krypt-code' ? (
                <EndpointPicker st={st} disabled={busy || st.running} act={act} app="Krypt Code" own="A model of my Krypt plan">
                  <ModelPicker key={pick.id} app="Krypt Code" models={pick.models} value={pick.id === st.ai ? st.model : undefined} disabled={busy || st.running || pick.id !== st.ai} onPick={(m) => void act(() => window.marketo.autopilot.setModel(m), m ? `Runs now use ${m}.` : 'Runs now use the model set in Krypt Code.')} />
                </EndpointPicker>
              ) : pick.picksModel ? (
                <ModelPicker key={pick.id} app={pick.id === 'claude' ? undefined : pick.name} value={pick.id === st.ai ? st.model : undefined} disabled={busy || st.running || pick.id !== st.ai} onPick={(m) => void act(() => window.marketo.autopilot.setModel(m), m ? `Runs now use ${m}.` : 'Runs now use the model the AI app is set to.')} />
              ) : pick.id === 'opencode' ? (
                <EndpointPicker st={st} disabled={busy || st.running} act={act} />
              ) : (
                <p className="text-sm text-krypt-muted">{pick.name} picks its own model: set it in {pick.name} itself.</p>
              )}
              {st.running && <p className="text-xs text-krypt-muted">A run is going now; the model can be changed when it ends.</p>}
              {st.ai === 'claude' && <HelpersPicker st={st} disabled={busy || st.running} onSet={(input, done) => void act(() => window.marketo.autopilot.setHelpers(input), done)} />}
              {st.ai === 'claude' ? (
                <EffortPicker st={st} disabled={busy || st.running} onSet={(input, done) => void act(() => window.marketo.autopilot.setEffort(input), done)} />
              ) : (
                <p className="border-t border-white/5 pt-2 text-xs text-krypt-muted">How hard the AI thinks: Claude Code only. {st.ais.find((a) => a.id === st.ai)?.name ?? 'This AI app'} uses its own setting.</p>
              )}
              <HubWatchToggle on={db.settings.hubWatch !== false} />
              <LimitPicker st={st} disabled={busy || st.running} onPick={(m) => void act(() => window.marketo.autopilot.setLimitModel(m), m ? `When the limit runs out, runs use ${m} until it resets.` : 'When the limit runs out, runs are skipped until it resets.')} />
              <div className="flex items-center gap-2 border-t border-white/5 pt-2 text-xs text-krypt-muted">
                <span className="min-w-0 flex-1">What each model is likely to use in a day, and what past runs used.</span>
                <GhostButton small onClick={() => go('usage')}>
                  Usage
                </GhostButton>
              </div>
            </Card>
          </Section>

          <Section title="4 · Leave it running">
            <Card className="space-y-2 text-sm">
              <Check2 ok={st.supported} text={/Mac/i.test(navigator.userAgent) ? 'macOS (it schedules the runs with launchd; a Mac that is asleep runs them when it wakes)' : 'Windows or macOS (it uses Task Scheduler on Windows, launchd on a Mac)'} />
              <Check2 ok={db.igAccounts.length > 0} text={db.igAccounts.length ? `${db.igAccounts.length} account${db.igAccounts.length === 1 ? '' : 's'} set up` : 'Add an account first'} action={db.igAccounts.length ? undefined : { label: 'Accounts', on: () => go('accounts') }} />
              <Check2 ok={notSignedIn.length === 0} text={notSignedIn.length ? `Not signed in: ${notSignedIn.join(', ')}. Runs skip those until you sign in.` : 'Every platform is signed in'} action={notSignedIn.length ? { label: 'Accounts', on: () => go('accounts') } : undefined} />
              <Check2 ok text="Keep the computer on and logged in. Marketo opens by itself for each run, and so does Chrome when your accounts live there." />
              <Check2 ok={!db.settings.askApproval} text={db.settings.askApproval ? '"Ask me before the AI posts" is on: runs will wait on your approvals. Turn it off on the Accounts page for hands-off runs.' : 'Posts and replies go out without waiting for you. Deletes and profile changes still wait for your approval.'} />
              {st.profiles && (
                <p className="pt-1 text-xs text-krypt-muted">
                  {st.profiles.length
                    ? `Each run works through ${st.profiles.length === 1 ? 'the profile' : 'these profiles, one after the other'}: ${st.profiles.join(', ')}. Pick which on the Multi run page.`
                    : 'No profile has Autopilot switched on, so runs have nothing to work on. Switch it on for one on the Multi run page.'}
                </p>
              )}
              <p className="pt-1 text-xs text-krypt-muted">
                Sign-ins, security checks and passcodes are never done by the AI: when one comes up, the run skips that platform and its report says so below.
                {ai === 'claude' ? ' Claude Code sign-ins expire: if a report warns about it, run "claude setup-token" in a terminal for a long-lived one.' : ''}
              </p>
            </Card>
          </Section>
        </div>

        <div>
          <Section title="Reports" description="One per run: what got posted, what was done, and anything that needs you.">
            <Card padded={false} className="divide-y divide-white/5">
              {st.reports.length === 0 ? (
                <div className="p-5 text-sm text-krypt-muted">No runs yet. "Run once now" starts one, or wait for the first scheduled time.</div>
              ) : (
                st.reports.map((r) => <Report key={r.file} r={r} open={open === r.file} onToggle={() => setOpen(open === r.file ? null : r.file)} />)
              )}
            </Card>
          </Section>
          <Section title="What the AI is told each run">
            <Card>
              <button className="flex w-full items-center gap-2 text-left text-sm text-krypt-muted" onClick={() => setShowPrompt(!showPrompt)}>
                <ChevronDown className={cls('h-4 w-4 transition', showPrompt && 'rotate-180')} /> {showPrompt ? 'Hide' : 'Show'} the run instructions
              </button>
              {showPrompt && <pre className="mt-3 whitespace-pre-wrap font-mono text-[11px] text-white/70">{st.prompt}</pre>}
            </Card>
          </Section>
        </div>
      </div>
    </Page>
  );
}

function Check2({ ok, text, action }: { ok: boolean; text: string; action?: { label: string; on: () => void } }) {
  return (
    <div className="flex items-start gap-2">
      {ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />}
      <span className="flex-1 text-white/80">{text}</span>
      {action && (
        <GhostButton small onClick={action.on}>
          {action.label}
        </GhostButton>
      )}
    </div>
  );
}

/** What runs do once the AI plan's usage limit is used up: skip until it resets, or go on with another model. */
function LimitPicker({ st, disabled, onPick }: { st: AutopilotStatus; disabled: boolean; onPick: (model: string) => void }) {
  const app = st.ais.find((a) => a.id === st.ai);
  const until = st.limit ? new Date(st.limit.until).toLocaleString(loc(), { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <div className="space-y-1.5 border-t border-white/5 pt-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>When the limit runs out</span>
        {st.ai === 'claude' ? (
          <select disabled={disabled} value={st.limitModel ?? ''} onChange={(e) => onPick(e.target.value)} className="input w-64 py-2 text-sm" title="What runs do while your AI plan's limit is used up">
            <option value="" className="bg-krypt-panel">
              Skip runs until it resets
            </option>
            {CLAUDE_MODELS.filter((m) => m.id && m.id !== st.model).map((m) => (
              <option key={m.id} value={m.id} className="bg-krypt-panel">
                Use {m.label} until it resets
              </option>
            ))}
          </select>
        ) : (
          <span className="text-krypt-muted">runs are skipped until it resets{app?.picksModel ? '' : ` (${app?.name ?? 'this app'} picks its own model)`}.</span>
        )}
      </div>
      <p className="text-xs text-krypt-muted">
        {st.limit
          ? `Used up now${st.limit.model ? ` (${st.limit.model})` : ''}: resets ${until}. ${st.limit.fallback ? `Runs use ${st.limit.fallback} until then.` : 'Runs are skipped until then.'}`
          : 'A run that finds your plan used up stops at once. Marketo then says so on Home (and in Discord), and does this until the limit resets.'}
      </p>
    </div>
  );
}

/** Watch-only sessions done by the hub itself, with no AI (shared/hubWatch.ts). Saved at once; the next get_today goes by it. */
function HubWatchToggle({ on }: { on: boolean }) {
  return (
    <div className="space-y-1.5 border-t border-white/5 pt-2">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={on} onChange={(e) => void window.marketo.db.updateSettings({ hubWatch: e.target.checked })} />
        Marketo does watch-only sessions itself (saves AI usage)
      </label>
      <p className="text-xs text-krypt-muted">
        {on
          ? 'When a platform is only for watching (watch-only, resting after a check, or a run that only scrolls), Marketo opens the feed, watches and scrolls at a person\'s pace by itself. Nothing is liked, followed or commented. Your AI does not spend anything on it.'
          : 'Your AI does the watch-only sessions too, like every other session.'}
      </p>
    </div>
  );
}

/** Helpers: each platform's engagement and posting in a helper agent with a small memory of its own (Claude Code only). */
function HelpersPicker({ st, disabled, onSet }: { st: AutopilotStatus; disabled: boolean; onSet: (input: { on?: boolean; model?: string }, done: string) => void }) {
  const on = st.helpers !== false;
  return (
    <div className="space-y-1.5 border-t border-white/5 pt-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={on} disabled={disabled} onChange={(e) => onSet({ on: e.target.checked }, e.target.checked ? 'Runs hand each platform to a helper.' : 'Runs do everything in one session again.')} />
          Helpers for each platform
        </label>
        {on && (
          <select disabled={disabled} value={st.helperModel ?? ''} onChange={(e) => onSet({ model: e.target.value }, e.target.value ? `Helpers use ${e.target.value}.` : "Helpers use the run's model.")} className="input w-56 py-2 text-sm" title="The model the helpers use">
            <option value="" className="bg-krypt-panel">
              Same model as the run
            </option>
            {CLAUDE_MODELS.filter((m) => m.id).map((m) => (
              <option key={m.id} value={m.id} className="bg-krypt-panel">
                Helpers on {m.label}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="text-xs text-krypt-muted">
        {on
          ? "The run plans and makes the reels; each platform's likes, comments, follows and posting go to a helper that starts with a small memory and reports back in a few lines. A run re-reads everything it did on every step, so this uses a fraction of the tokens. A cheaper model for the helpers saves more."
          : 'One session does everything. It re-reads its whole run on every step, so a full run uses several times the tokens.'}
      </p>
    </div>
  );
}

const EFFORT_LABEL: Record<EffortLevel, string> = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' };

/** How hard the run and its helpers think (Claude Code's effort level). Missing = the usage tier's level. */
function EffortPicker({ st, disabled, onSet }: { st: AutopilotStatus; disabled: boolean; onSet: (input: { main?: EffortLevel | ''; helpers?: EffortLevel | '' }, done: string) => void }) {
  const tier = tierOf(st.tier);
  const now = runEfforts(st);
  const lvl = saverLevel(st.saver);
  const row = (label: string, value: EffortLevel | undefined, tierLevel: EffortLevel, set: (v: EffortLevel | '') => void, title: string) => (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-32">{label}</span>
      <select disabled={disabled} value={value ?? ''} onChange={(e) => set(e.target.value as EffortLevel | '')} className="input w-56 py-2 text-sm" title={title}>
        <option value="" className="bg-krypt-panel">
          The tier's ({EFFORT_LABEL[tierLevel]})
        </option>
        {EFFORT_LEVELS.map((e) => (
          <option key={e} value={e} className="bg-krypt-panel">
            {EFFORT_LABEL[e]}
          </option>
        ))}
      </select>
    </label>
  );
  const held = [now.main !== (st.effort ?? tier.effort) ? 'the run' : '', st.helpers !== false && now.helpers !== (st.helperEffort ?? tier.helperEffort) ? 'the helpers' : ''].filter(Boolean);
  return (
    <div className="space-y-1.5 border-t border-white/5 pt-2">
      <div className="text-sm">How hard it thinks</div>
      {row('The run', st.effort, tier.effort, (v) => onSet({ main: v }, v ? `Runs think on ${EFFORT_LABEL[v]}.` : `Runs think on the tier's level (${EFFORT_LABEL[tier.effort]}).`), 'How hard the run itself thinks')}
      {st.helpers !== false && row('The helpers', st.helperEffort, tier.helperEffort, (v) => onSet({ helpers: v }, v ? `Helpers think on ${EFFORT_LABEL[v]}.` : `Helpers think on the tier's level (${EFFORT_LABEL[tier.helperEffort]}).`), 'How hard the helpers think')}
      <p className="text-xs text-krypt-muted">
        Higher thinks more before each step: a little better comments, captions and stories, and more of your plan (most of what the AI writes in a run is hidden thinking). The model stays the same. Your own Claude Code setting no longer reaches the runs.
        {held.length ? ` The ${lvl === 'strong' ? 'Strong' : 'Lean'} token saver holds ${held.join(' and ')} at Medium (AI, Usage).` : ''}
      </p>
    </div>
  );
}
