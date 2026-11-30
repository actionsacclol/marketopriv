import { useEffect, useMemo, useState } from 'react';
import { CircleAlert, CircleCheck, CircleDashed, ListChecks, Wand2 } from 'lucide-react';
import type { ClientInfo } from '@shared/types';
import { Card, GhostButton, PrimaryButton } from './ui';
import { CHROME_DOWNLOAD_URL, extensionCheck } from './ExtensionSetup';
import { refreshAutopilot, useApp } from '../state/store';
import { cls } from '../lib/format';
import { firstPostOut, setupState, type SetupKey, type SetupLine, type SetupState } from '../lib/setupChecklist';
import { openWizardAt } from '../lib/wizardStart';

// The setup checklist: what is done and what is still missing before the first post, each missing line with one
// button that goes to its fix. Home shows it as a card until the first post is out; the setup wizard's last screen
// shows the same lines (SetupLines).

/**
 * The checklist's state, kept fresh while it is on screen: the AI apps are read again every 20 seconds and when the
 * window comes back to the front, and Chrome is asked every few seconds until it is connected (a Chrome that has the
 * extension but is not talking never announces itself).
 * `always`: also once a post is out (the wizard shows the lines whenever it runs); otherwise null from then on.
 */
export function useSetupState(always = false): SetupState | null {
  const db = useApp((s) => s.db);
  const browser = useApp((s) => s.browser);
  const chrome = useApp((s) => s.chrome);
  const mcp = useApp((s) => s.mcp);
  const chat = useApp((s) => s.chat);
  const autopilot = useApp((s) => s.autopilot);
  const [clients, setClients] = useState<ClientInfo[] | null>(null);
  const posted = useMemo(() => (db ? firstPostOut(db) : true), [db]);
  const watch = !!db && (always || !posted);
  useEffect(() => {
    if (!watch) return;
    let off = false;
    const read = (): void =>
      void window.marketo.mcp
        .clients()
        .then((c) => !off && setClients(c))
        .catch(() => undefined);
    read();
    const t = setInterval(read, 20_000);
    window.addEventListener('focus', read);
    return () => {
      off = true;
      clearInterval(t);
      window.removeEventListener('focus', read);
    };
  }, [watch]);
  const chromeReady = extensionCheck(chrome).ready;
  useEffect(() => {
    if (!watch || chromeReady) return;
    const ask = (): void =>
      void window.marketo.chrome
        .status()
        .then((c) => useApp.setState({ chrome: c }))
        .catch(() => undefined);
    const t = setInterval(ask, 5000);
    return () => clearInterval(t);
  }, [watch, chromeReady]);
  return useMemo(() => (db && watch ? setupState({ db, browser, chrome, mcp, chat, autopilot, clients }) : null), [db, watch, browser, chrome, mcp, chat, autopilot, clients]);
}

/** Do what a line's button says. While the wizard was left early, the setup lines reopen it on their screen; after Finish they open the page that has the fix. */
function useFix(state: SetupState | null): { fix: (l: SetupLine) => void; busy: boolean } {
  const go = useApp((s) => s.go);
  const toast = useApp((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const unfinished = !!state?.unfinished;
  const fix = (l: SetupLine): void => {
    const f = l.fix;
    if (!f) return;
    if (f.kind === 'get-chrome') return void window.marketo.app.openExternal(CHROME_DOWNLOAD_URL);
    if (f.kind === 'open-chrome')
      return void window.marketo.chrome.open(f.dir ?? '').then((r) => {
        if (!r.ok) toast('error', r.message ?? 'Could not open Chrome.');
      });
    if (f.kind === 'extension' || f.kind === 'add-account') return unfinished ? openWizardAt('where') : go('accounts');
    if (f.kind === 'sign-in') return unfinished ? openWizardAt('signin') : go('accounts');
    if (f.kind === 'connect-ai') return unfinished ? openWizardAt('ai') : go('agents');
    if (f.kind === 'autopilot') return unfinished ? openWizardAt('rules') : go('autopilot');
    if (f.kind === 'reports') return go('autopilot');
    if (f.kind === 'warmup') return go('warming');
    if (f.kind === 'targets') return go('accounts');
    if (f.kind === 'long') return go('long');
    if (f.kind === 'run-now') {
      setBusy(true);
      // With autopilot off the run uses the AI app that is found and connected; with it on, the one it is set to.
      void window.marketo.autopilot
        .runNow(state?.runner?.id)
        .then((r) => {
          if (r.ok) toast('ok', 'Started a run. It works in the background; its report shows up on the Autopilot page when it ends.');
          else toast('error', r.message ?? 'Could not start a run.');
          return refreshAutopilot();
        })
        .finally(() => setBusy(false));
    }
  };
  return { fix, busy };
}

/** The lines themselves. `only`: just these; `onFix`: the wizard sends a line's button to its own screen instead. */
export function SetupLines({ state, only, onFix, busy }: { state: SetupState; only?: SetupKey[]; onFix: (l: SetupLine) => void; busy?: boolean }) {
  const lines = only ? state.lines.filter((l) => only.includes(l.key)) : state.lines;
  return (
    <div className="divide-y divide-white/5">
      {lines.map((l) => {
        const Icon = l.done ? CircleCheck : l.warn ? CircleAlert : CircleDashed;
        return (
          <div key={l.key} className="flex items-start gap-3 py-2.5">
            <Icon className={cls('mt-0.5 h-4 w-4 shrink-0', l.done ? 'text-emerald-300' : l.warn ? 'text-amber-300' : 'text-white/45')} />
            <div className="min-w-0 flex-1">
              <div className={cls('text-sm', l.done ? 'text-white/75' : 'font-medium text-white')}>{l.title}</div>
              {l.detail && <div className="mt-0.5 text-xs leading-relaxed text-krypt-muted">{l.detail}</div>}
            </div>
            {!l.done && l.fix && (
              <GhostButton small disabled={busy && l.fix.kind === 'run-now'} onClick={() => onFix(l)}>
                {l.fix.label}
              </GhostButton>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Home: the card at the top until the first post is out. */
export function SetupChecklist() {
  const state = useSetupState();
  const { fix, busy } = useFix(state);
  if (!state || state.posted) return null;
  return (
    <Card className="mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-krypt-muted">
          <ListChecks className="h-4 w-4 text-krypt-purple" /> Get to your first post
        </div>
        <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] text-white/80">
          {state.done} of {state.lines.length} done
        </span>
        <div className="flex-1" />
        {state.unfinished && (
          <PrimaryButton className="px-3 py-1.5 text-xs" onClick={() => openWizardAt()}>
            <Wand2 className="h-3.5 w-3.5" /> Continue setup
          </PrimaryButton>
        )}
      </div>
      {state.unfinished && <p className="mt-2 text-xs text-krypt-muted">Setup was left before the end. Continue where you stopped, or use the button on any line below.</p>}
      <div className="mt-2">
        <SetupLines state={state} onFix={fix} busy={busy} />
      </div>
    </Card>
  );
}
