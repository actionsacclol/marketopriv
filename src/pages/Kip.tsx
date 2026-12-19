import { useEffect, useRef, useState } from 'react';
import { Copy, LifeBuoy, Moon, RefreshCw, RotateCcw, Send, ShieldCheck, Sparkles, Square, Sun } from 'lucide-react';
import type { ChatStep } from '@shared/types';
import { Card, GhostButton, Page, PrimaryButton, Toggle } from '../components/ui';
import { Markdown } from '../components/Markdown';
import { runWhen } from '../lib/autopilotWindow';
import { cls } from '../lib/format';
import { useHubActive } from '../lib/hubActive';
import { useKipDraft } from '../lib/kipDraft';
import { renderCharacter } from '../render/char3d';
import { refreshAutopilot, useApp } from '../state/store';
import { AutoTextarea } from '../components/AutoTextarea';
import { AttachButton, AttachChips, SentFiles, useFileDrop } from '../components/KipAttach';
import { splitAttached, useKipFiles, withFiles } from '../lib/kipFiles';
import { KipBackdrop, KipBgPicker, KipGrave, useKipBg } from '../components/KipBackdrop';

// Kip: the hub's manager, and the purple character from its videos. One page
// to talk to Marketo: numbers, ideas, the reel queue, styles, settings. He
// thinks with one of the user's own AI apps, or the API key set up for the built-in
// chat. Awake = the autopilot is on and he works by himself on its schedule;
// asleep = nothing runs until he is woken. He is also the hub's help desk: the
// "Get help" messages go to get_help, which knows this user's setup.

const HELP_STARTERS = ['I need help setting up', 'What is left before my first post?', 'Why did my last autopilot run not post?', 'How do I raise my daily limits?', 'How do keyword DMs work?', 'Explain Kip, autopilot and auto clips'];
const GROW_STARTERS = ['How are my reels doing, and what should we change?', 'Give me five reel ideas I can pick from.', 'Queue a reel about my best tool for the next run.', 'What needs me right now?'];

/** A terminal command with a copy button. */
function Cmd({ text }: { text: string }) {
  const toast = useApp((s) => s.toast);
  return (
    <span className="mt-1 flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 font-mono text-[11px] text-white/85">
      <span className="min-w-0 flex-1 select-all break-all">{text}</span>
      <button
        title="Copy"
        className="shrink-0 text-krypt-muted hover:text-white"
        onClick={() =>
          void navigator.clipboard.writeText(text).then(
            () => toast('ok', 'Copied.'),
            () => toast('error', 'Could not copy: select it and press Ctrl+C.'),
          )
        }
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
    </span>
  );
}

/** What to do when Kip has nothing to think with: three ways, the free one first, then look again. */
function SetUpKip({ reason, pick }: { reason?: string; pick?: string }) {
  const go = useApp((s) => s.go);
  const [checking, setChecking] = useState(false);
  const recheck = async (): Promise<void> => {
    setChecking(true);
    const k = await window.marketo.kip.recheck().catch(() => null);
    if (k) useApp.setState({ kip: k });
    setChecking(false);
  };
  const way = 'rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left';
  return (
    <div data-kip-setup className="mx-auto flex max-w-xl flex-col gap-3 py-2 text-sm">
      <div className="text-center">
        <div className="text-base font-semibold text-white">Kip needs an AI to think with</div>
        <p className="mt-1 text-xs text-krypt-muted">{reason ?? 'None is set up on this computer yet.'} Pick one of these, then press Check again.</p>
      </div>
      <div className={way}>
        <div className="font-semibold text-white">Free: Gemini CLI with a Google account</div>
        <ol className="mt-1 list-decimal space-y-1 pl-4 text-xs text-white/75">
          <li>
            Install Node.js if you do not have it:{' '}
            <button className="underline underline-offset-2 hover:text-white" onClick={() => void window.marketo.app.openExternal('https://nodejs.org')}>
              nodejs.org
            </button>{' '}
            (the LTS version).
          </li>
          <li>
            Open a terminal (Windows: PowerShell) and run:
            <Cmd text="npm install -g @google/gemini-cli" />
          </li>
          <li>
            Run <span className="font-mono">gemini</span> once in the terminal and sign in with Google. Then close it.
          </li>
        </ol>
      </div>
      <div className={way}>
        <div className="font-semibold text-white">You pay for Claude or ChatGPT</div>
        <p className="mt-1 text-xs text-white/75">Use the command-line app for your plan and sign in once in a terminal. It also runs autopilot.</p>
        <div className="mt-1 text-xs text-white/75">
          Claude:{' '}
          <button className="underline underline-offset-2 hover:text-white" onClick={() => void window.marketo.app.openExternal('https://claude.com/claude-code')}>
            install Claude Code
          </button>
          , then run <span className="font-mono">claude</span> once.
        </div>
        <div className="mt-1 text-xs text-white/75">
          ChatGPT: <Cmd text="npm install -g @openai/codex" />
          then run <span className="font-mono">codex</span> once.
        </div>
      </div>
      <div className={way}>
        <div className="font-semibold text-white">You have a Krypt plan</div>
        <p className="mt-1 text-xs text-white/75">Krypt Code runs Claude, GPT, Gemini, Grok and Krypt&apos;s own models on one plan. It also runs autopilot.</p>
        <div className="mt-1 text-xs text-white/75">
          <button className="underline underline-offset-2 hover:text-white" onClick={() => void window.marketo.app.openExternal('https://krypt.cc/code')}>
            Install Krypt Code
          </button>
          , open it once and sign in with your Krypt account (type <span className="font-mono">/connect</span>, pick Krypt).
        </div>
      </div>
      <div className={way}>
        <div className="font-semibold text-white">You have an API key</div>
        <p className="mt-1 text-xs text-white/75">xAI, OpenAI, OpenRouter, or a local model in Ollama. Billed by the provider per message; it cannot run autopilot.</p>
        <GhostButton small className="mt-2" onClick={() => go('chat')}>
          Paste it under AI &gt; Chat
        </GhostButton>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <PrimaryButton className="px-4 py-2 text-sm" disabled={checking} onClick={() => void recheck()}>
          <RefreshCw className={cls('h-4 w-4', checking && 'animate-spin')} /> {checking ? 'Checking…' : 'Check again'}
        </PrimaryButton>
        {pick && pick !== 'auto' && (
          <GhostButton
            small
            onClick={() =>
              void window.marketo.kip.setEngine('auto').then((k) => {
                useApp.setState({ kip: k });
              })
            }
          >
            Use Automatic (any app that is set up)
          </GhostButton>
        )}
        <GhostButton small onClick={() => go('agents')}>
          All AI apps
        </GhostButton>
      </div>
      <p className="text-center text-[11px] text-krypt-muted">Clipping streamers with no AI at all? Auto clips make them by themselves: Setup page.</p>
    </div>
  );
}

/**
 * Admin Kip: the user's switch for letting Kip change the hub's own settings (hub_settings). Only this switch turns it
 * on: no tool can. He still says what he will change and waits for a yes.
 */
function AdminKip() {
  const on = useApp((s) => !!s.db?.settings.kipAdmin);
  const toast = useApp((s) => s.toast);
  const flip = (v: boolean): void =>
    void window.marketo.db.updateSettings({ kipAdmin: v }).then((r) => {
      if (!r.ok) toast('error', r.message ?? 'Could not save that.');
      else toast('ok', v ? 'Admin Kip is on: he can change your settings when you ask.' : 'Admin Kip is off.');
    });
  return (
    <Card className={cls('space-y-1.5', on && 'border-krypt-purple/40')}>
      <div data-admin-kip className="flex items-center gap-2">
        <ShieldCheck className={cls('h-4 w-4 shrink-0', on ? 'text-krypt-purple' : 'text-krypt-muted')} />
        <div className="min-w-0 flex-1 text-sm font-semibold text-white">Admin Kip</div>
        <Toggle on={on} onChange={flip} />
      </div>
      <p className="text-[11px] leading-relaxed text-krypt-muted">
        {on
          ? 'On: he can change every setting for you: autopilot (on/off, app, times, extra runs), usage tier, model and token saver, auto clips, and Ask me before the AI posts. He tells you what he will change and waits for your yes.'
          : 'Off: he can answer anything and change your accounts, reels and styles, but for autopilot, usage, auto clips and Ask me before posting he tells you where to click. Turn on to let him change those too.'}
      </p>
    </Card>
  );
}

/** A row of suggested messages under a small heading. */
function Starters({ icon, title, list, onPick }: { icon: React.ReactNode; title: string; list: string[]; onPick: (s: string) => void }) {
  return (
    <div className="w-full max-w-2xl">
      <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-krypt-muted">
        {icon}
        {title}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {list.map((s) => (
          <button key={s} onClick={() => onPick(s)} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:border-krypt-purple/50">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The mascot, drawn live by the same code that draws him in the reels. */
function Figure({ mood, dead }: { mood: 'asleep' | 'idle' | 'working'; dead: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [bg, setBg] = useKipBg();
  const [broken, setBroken] = useState(false);
  const active = useHubActive();
  useEffect(() => {
    // Krypt Boost Mode off: no Kip to draw, only his grave.
    if (dead) return;
    let raf = 0;
    let off = false;
    let last = 0;
    const t0 = performance.now();
    const draw = (now: number): void => {
      if (off) return;
      // Asleep, or nobody is using the hub: he holds still, one frame is enough.
      if ((mood !== 'asleep' && active) || !last) raf = requestAnimationFrame(draw);
      if (now - last < 1000 / 14 || document.hidden) return;
      last = now;
      const cv = ref.current;
      const ctx = cv?.getContext('2d');
      if (!cv || !ctx) return;
      const t = (now - t0) / 1000;
      try {
        const out = renderCharacter({
          art: 'cartoon',
          action: mood === 'working' ? 'think' : mood === 'idle' ? (t % 12 < 3 ? 'wave' : 'present') : 'sad',
          local: mood === 'asleep' ? 3 : mood === 'working' ? t % 6 : t % 12 < 3 ? t % 12 : (t % 12) - 3,
          t,
          talk: 0,
          place: 'stage',
          side: 0,
          zoom: 0.35,
          accent: '#22d3ee',
          color: '#8B5CF6',
        });
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.drawImage(out.canvas, 0, 0, cv.width, cv.height);
      } catch {
        off = true;
        setBroken(true);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => {
      off = true;
      cancelAnimationFrame(raf);
    };
  }, [mood, active, dead]);
  return (
    <div className="relative mx-auto aspect-[9/13] w-full max-w-[220px] overflow-hidden rounded-2xl border border-white/10 bg-black/40">
      <KipBackdrop bg={bg} />
      <KipBgPicker bg={bg} onPick={setBg} />
      {dead ? (
        <KipGrave />
      ) : broken ? (
        <img src="./krypt.png" alt="" className="absolute inset-0 m-auto h-20 w-20 rounded-xl opacity-80" />
      ) : (
        <canvas ref={ref} width={360} height={640} className={cls('absolute left-0 top-1/2 w-full -translate-y-1/2 transition duration-700', mood === 'asleep' && 'opacity-45 grayscale')} />
      )}
      {!dead && mood === 'asleep' && <div className="absolute right-4 top-3 select-none font-mono text-lg tracking-widest text-white/60">z z z</div>}
      {!dead && mood === 'working' && <div className="absolute left-3 top-3 animate-pulse text-[11px] text-white/70">working…</div>}
    </div>
  );
}

export function Steps({ steps, busy }: { steps: ChatStep[]; busy: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  // Braces matter: scrollIntoView returns a promise in current Chromium, and an effect must not return one.
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'end' });
  }, [steps.length, busy]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3">
      {steps.map((s) =>
        s.role === 'user' ? (
          <div key={s.id} className="ml-auto max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-krypt-purple/25 px-4 py-2.5 text-sm text-white">
            {splitAttached(s.text).said}
            <SentFiles names={splitAttached(s.text).names} />
          </div>
        ) : s.role === 'assistant' ? (
          <div key={s.id} className="max-w-[90%] text-sm text-white/90">
            <Markdown source={s.text} />
          </div>
        ) : s.role === 'tool' ? (
          <div key={s.id} className="max-w-[90%] rounded-xl border border-white/10 bg-black/30 px-3 py-2">
            <div className="flex items-center gap-2 text-xs">
              <span className={cls('h-1.5 w-1.5 rounded-full', s.state === 'error' ? 'bg-rose-400' : s.state === 'running' ? 'animate-pulse bg-krypt-purple' : 'bg-emerald-400')} />
              <span className="font-mono text-white/80">{s.tool}</span>
            </div>
            {s.text && <div className={cls('mt-1 line-clamp-3 whitespace-pre-wrap break-words font-mono text-[11px]', s.state === 'error' ? 'text-rose-300' : 'text-white/45')}>{s.text}</div>}
            {s.images && s.images.length > 0 && (
              <div className="mt-2 flex gap-2 overflow-auto">
                {s.images.map((im, i) => (
                  <img key={i} src={`data:${im.mimeType};base64,${im.data}`} alt="" className="h-40 rounded-lg border border-white/10" />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div key={s.id} className="max-w-[90%] rounded-xl border border-rose-400/30 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">
            {s.text}
          </div>
        ),
      )}
      {busy && <div className="animate-pulse text-xs text-krypt-muted">Kip is on it…</div>}
      <div ref={end} />
    </div>
  );
}

export default function Kip() {
  const kip = useApp((s) => s.kip);
  const cfg = useApp((s) => s.db!.agent);
  const ap = useApp((s) => s.autopilot);
  const toast = useApp((s) => s.toast);
  const go = useApp((s) => s.go);
  const [text, setText] = useKipDraft();
  const [switching, setSwitching] = useState(false);
  useEffect(() => {
    void refreshAutopilot();
    void window.marketo.kip.state().then((k) => useApp.setState({ kip: k }));
  }, []);

  // His brain is one of the user's AI apps, or the API key set up for the built-in chat (kip.engine.id 'key'), in a conversation of his own.
  const engine: 'claude' | 'key' | 'none' = !kip?.available ? 'none' : kip.engine?.id === 'key' ? 'key' : 'claude';
  const steps = kip?.steps ?? [];
  const busy = !!kip?.busy;
  // Kip changed the hub's own settings (Admin Kip): the Wake up switch and times here follow.
  const lastSettings = [...steps].reverse().find((s) => s.role === 'tool' && s.tool === 'hub_settings' && s.state === 'ok')?.id;
  useEffect(() => {
    if (lastSettings) void refreshAutopilot();
  }, [lastSettings]);
  const awake = !!ap?.on;
  const onRun = !!ap?.running;

  const files = useKipFiles();
  const reading = files.some((f) => f.state === 'reading');
  const haveFiles = files.some((f) => f.state === 'ready');
  const drop = useFileDrop();
  const send = (t: string): void => {
    const say = t.trim();
    if ((!say && !haveFiles) || busy || engine === 'none') return;
    if (reading) return toast('warn', 'Wait a moment: Kip is still reading your files.');
    setText('');
    void window.marketo.kip.send(withFiles(say));
  };
  const stop = (): void => void window.marketo.kip.stop();
  const fresh = (): void => void window.marketo.kip.reset();

  const pickEngine = async (want: string): Promise<void> => {
    const was = kip?.engine?.id;
    const hadChat = (kip?.steps.length ?? 0) > 0;
    const k = await window.marketo.kip.setEngine(want);
    useApp.setState({ kip: k });
    if (k.engine && k.engine.id !== was) toast('ok', `Kip now thinks with ${k.engine.name}.${hadChat ? ' That starts a new chat: he does not remember the old one.' : ''}`);
  };

  const wake = async (on: boolean): Promise<void> => {
    if (!ap) return;
    setSwitching(true);
    const r = on ? await window.marketo.autopilot.enable({ ai: ap.ai, times: ap.times }) : await window.marketo.autopilot.disable();
    setSwitching(false);
    if (r.ok && r.data) {
      useApp.setState({ autopilot: r.data });
      toast('ok', on ? `Kip is awake: ${r.data.times.length} run${r.data.times.length === 1 ? '' : 's'} a day.` : 'Kip is asleep. Nothing runs by itself until you wake him.');
    } else toast('error', r.message ?? (on ? 'Could not wake him.' : 'Could not put him to sleep.'));
  };

  // Krypt Boost Mode off (user, 2026-12-12): Kip did not make it. His grave is in the box until it is back on.
  const dead = useApp((s) => s.db?.settings.kryptBoost === false);
  const status = dead ? 'Krypt Boost Mode is off. Kip did not make it. Turn it back on in Setup to bring him back.' : !ap ? 'Checking…' : onRun ? 'On a run right now. You can still talk to him; anything that needs the browser waits until the run ends.' : awake ? `Awake. Next run ${runWhen(ap.task.nextRun)}.` : 'Asleep. He answers when you talk to him, and does nothing by himself.';

  return (
    <Page
      title="Kip"
      subtitle="Your Marketo manager. Ask him for numbers, ideas, new reels, or to change how things run."
      actions={
        <GhostButton small onClick={fresh} disabled={!steps.length}>
          <RotateCcw className="h-3.5 w-3.5" /> New chat
        </GhostButton>
      }
      flush
    >
      <div className="flex h-full min-h-0 gap-5 px-8 pb-6">
        <div className="hidden w-[250px] shrink-0 flex-col gap-3 overflow-auto lg:flex">
          <Card className="space-y-3">
            <Figure mood={busy || onRun ? 'working' : awake ? 'idle' : 'asleep'} dead={dead} />
            <div className="text-center">
              <div className="flex items-center justify-center gap-2 text-base font-bold text-white">
                Kip
                <span className={cls('h-2 w-2 rounded-full', onRun ? 'animate-pulse bg-krypt-purple' : awake ? 'bg-emerald-400' : 'bg-white/25')} />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-white/70">{status}</p>
            </div>
            {awake ? (
              <GhostButton disabled={switching || !ap} onClick={() => void wake(false)}>
                <Moon className="h-4 w-4" /> Put to sleep
              </GhostButton>
            ) : (
              <PrimaryButton disabled={switching || !ap} onClick={() => void wake(true)}>
                <Sun className="h-4 w-4" /> Wake up
              </PrimaryButton>
            )}
            <p className="text-[11px] leading-relaxed text-krypt-muted">
              Awake, he runs your accounts by himself{ap ? ` ${ap.times.length} time${ap.times.length === 1 ? '' : 's'} a day` : ''}: this is the Autopilot switch.{' '}
              <button className="underline-offset-2 hover:text-white hover:underline" onClick={() => go('autopilot')}>
                Times and reports
              </button>
            </p>
          </Card>
          <AdminKip />
          <Card className="space-y-1.5 text-[11px] leading-relaxed text-krypt-muted">
            <div className="text-xs font-semibold text-white">What he can do</div>
            <p>Show how your reels and accounts are doing, and what to change.</p>
            <p>Make, change and queue reels; leave ideas for you to pick from.</p>
            <p>Make new styles from a description, or from videos and documents you drop in the chat (hooks, scripts, a video you like).</p>
            <p>Change the style mix, variety, voices and your rules.</p>
            <p>He asks before anything that posts, deletes or spends voice credits.</p>
            <p>Answers your questions about Marketo: setup, limits, why a run did not post.</p>
            <p className="pt-1">
              {engine === 'claude' ? `Thinks with your ${kip?.engine?.name ?? 'AI app'}, on your plan.` : engine === 'key' ? `Thinks with your API key (${cfg.model}), billed by your provider.` : ''}{' '}
              <button className="underline-offset-2 hover:text-white hover:underline" onClick={() => go('usage')}>
                Usage
              </button>
            </p>
          </Card>
          {kip?.engines && (
            <Card className="space-y-1.5 text-[11px] leading-relaxed text-krypt-muted">
              <label className="text-xs font-semibold text-white" htmlFor="kip-engine">
                Thinks with
              </label>
              <select id="kip-engine" className="input" value={kip.pick ?? 'auto'} disabled={busy} onChange={(e) => void pickEngine(e.target.value)}>
                <option value="auto" className="bg-krypt-panel">
                  Automatic{(kip.pick ?? 'auto') === 'auto' && kip.engine ? ` (${kip.engine.name})` : ''}
                </option>
                {kip.engines.map((e) => (
                  <option key={e.id} value={e.id} disabled={!e.installed && kip.pick !== e.id} className="bg-krypt-panel">
                    {e.name}
                    {e.installed ? '' : e.id === 'key' ? ' (set it up under AI > Chat)' : ' (not installed)'}
                  </option>
                ))}
              </select>
              <p>Any of these that is installed and signed in on this computer, or the API key you set up under AI &gt; Chat. Automatic picks an app first and the key when there is none. Picking another one starts a new chat.</p>
              <p>With an API key Kip has the Marketo tools but not Krypt Editor's or web search; long videos need one of the apps.</p>
              <p>Claude Desktop, ChatGPT desktop, Windsurf, Antigravity and the chat inside VS Code only have a window, so Marketo cannot hand them a message. The same account works in the program next to each: Claude Code for Claude, Codex for ChatGPT, GitHub Copilot's command-line program for VS Code.</p>
            </Card>
          )}
        </div>

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col" {...(engine === 'none' ? {} : drop.bind)}>
          {drop.over && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-krypt-purple bg-krypt-purple/15 text-sm font-semibold text-white">
              Drop videos, documents or pictures for Kip
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-auto rounded-2xl border border-white/10 bg-krypt-panel/60 p-4">
            {engine === 'none' ? (
              kip ? (
                <SetUpKip reason={kip.reason} pick={kip.pick} />
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-krypt-muted">Waking Kip…</div>
              )
            ) : steps.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
                <div className="text-sm text-krypt-muted">Ask Kip anything: how the hub works, or to do something in it.</div>
                <Starters icon={<LifeBuoy className="h-3.5 w-3.5" />} title="Get help" list={HELP_STARTERS} onPick={send} />
                <Starters icon={<Sparkles className="h-3.5 w-3.5" />} title="Grow" list={GROW_STARTERS} onPick={send} />
              </div>
            ) : (
              <Steps steps={steps} busy={busy} />
            )}
          </div>
          <AttachChips className="mx-auto mt-3 w-full max-w-3xl" />
          <div className="mx-auto mt-3 flex w-full max-w-3xl items-end gap-2">
            <AttachButton disabled={engine === 'none'} />
            <AutoTextarea
              className="input min-h-[46px] flex-1 resize-none"
              maxRows={16}
              placeholder={engine === 'none' ? 'Kip is not ready yet' : 'Message Kip… (drop videos or documents here too)'}
              value={text}
              disabled={engine === 'none'}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send(text);
                }
              }}
            />
            {busy ? (
              <GhostButton onClick={stop}>
                <Square className="h-4 w-4" /> Stop
              </GhostButton>
            ) : (
              <PrimaryButton onClick={() => send(text)} disabled={engine === 'none' || reading || (!text.trim() && !haveFiles)}>
                <Send className="h-4 w-4" /> Send
              </PrimaryButton>
            )}
          </div>
        </div>
      </div>
    </Page>
  );
}
