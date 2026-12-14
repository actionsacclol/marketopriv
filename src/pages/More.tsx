import { useState } from 'react';
import { ArrowRight, BookOpen, Copy, FileText, FolderOpen, History, Network } from 'lucide-react';
import { GROUPS, SIMPLE_GROUPS } from '../lib/nav';
import { GhostButton, Page, PrimaryButton, Toggle } from '../components/ui';
import { useApp } from '../state/store';
import type { LearnChange } from '@shared/types';

// More: every page the simple menu leaves out of the sidebar, in its groups, one click away. Everything still runs in
// the background whether its page is in the sidebar or not.

const NO_CHANGES: LearnChange[] = [];
const ON_MENU = new Set(SIMPLE_GROUPS.flatMap((g) => g.pages.map((p) => p.id)));

export default function More() {
  const go = useApp((s) => s.go);
  const full = useApp((s) => !!s.db?.settings.fullMenu);
  const groups = GROUPS.map((g) => ({ ...g, pages: g.pages.filter((p) => !ON_MENU.has(p.id)) })).filter((g) => g.pages.length);
  return (
    <Page title="More" subtitle="Everything else in Marketo. It all keeps working in the background: open a page only when you want to change something.">
      <label className="mb-6 flex items-center gap-3 text-sm text-white/80">
        <Toggle on={full} onChange={(v) => void window.marketo.db.updateSettings({ fullMenu: v })} />
        Show every page in the sidebar
      </label>
      <NetworkCard />
      <ChangesCard />
      <LlmsCard />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {groups.map((g) => {
          const Icon = g.icon;
          return (
            <div key={g.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                <Icon className="h-4 w-4 text-krypt-purple" />
                {g.label}
              </div>
              <div className="flex flex-wrap gap-2">
                {g.pages.map((p) => (
                  <button key={p.id} onClick={() => go(p.id)} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[13px] text-white/80 transition hover:border-krypt-purple/40 hover:bg-krypt-purple/10 hover:text-white">
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Page>
  );
}

// Krypt Network: the way into the Boost panel (user, 2026-12-12: "a krypt network panel in more that opens up to a sick visual panel").
function NetworkCard() {
  const go = useApp((s) => s.go);
  const net = useApp((s) => s.db?.network);
  const met = Object.keys(net?.met ?? {}).length;
  const today = net?.days ? Object.values(net.days).reduce((n, d) => n + Object.values(d).reduce((m, c) => m + (c?.likes ?? 0) + (c?.comments ?? 0) + (c?.follows ?? 0) + (c?.saves ?? 0), 0), 0) : 0;
  return (
    <button onClick={() => go('network')} className="group relative mb-6 flex w-full items-center gap-4 overflow-hidden rounded-2xl border border-krypt-purple/40 bg-gradient-to-r from-krypt-purple/20 via-fuchsia-500/10 to-sky-500/10 p-5 text-left transition hover:border-krypt-purple/70">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-krypt-purple/50 bg-krypt-purple/20">
        <Network className="h-6 w-6 text-white" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-white">Krypt Network</span>
        <span className="block text-sm text-krypt-muted">Your Boost on the Krypt Network tags: creators met, what your accounts gave, and how big the tag is on each platform.</span>
      </span>
      <span className="hidden shrink-0 text-right font-mono text-xs text-white/80 sm:block">
        <span className="block text-lg text-white">{met}</span>creators met
      </span>
      <span className="hidden shrink-0 text-right font-mono text-xs text-white/80 sm:block">
        <span className="block text-lg text-white">{today}</span>actions given
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-white/60 transition group-hover:translate-x-1 group-hover:text-white" />
    </button>
  );
}

// What the learning loop changed this week, with undo (user, 2026-12-13: "7 can be in more section").
function ChangesCard() {
  const go = useApp((s) => s.go);
  // The fallback stays outside the selector: a new [] on every read made React re-render forever (release audit).
  const changes = useApp((s) => s.db?.changes) ?? NO_CHANGES;
  const week = changes.filter((c) => Date.now() - Date.parse(c.at) <= 7 * 86_400_000);
  const undone = week.filter((c) => c.undone).length;
  return (
    <button onClick={() => go('changes')} className="group mb-6 flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-left transition hover:border-krypt-purple/50">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
        <History className="h-6 w-6 text-krypt-purple" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-white">What Marketo changed</span>
        <span className="block text-sm text-krypt-muted">The week's report: every change the learning loop made on its own (style mix, posting times, reposts, fresh cuts, copy tests), each with an undo.</span>
      </span>
      <span className="hidden shrink-0 text-right font-mono text-xs text-white/80 sm:block">
        <span className="block text-lg text-white">{week.length}</span>this week{undone ? ` · ${undone} undone` : ''}
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-white/60 transition group-hover:translate-x-1 group-hover:text-white" />
    </button>
  );
}

// The whole manual in one file for any AI (user, 2026-12-12: "a big ass llm.txt file users can point ai at to ask any
// questions or improve or create styles"). Made by the hub from its own lists: electron/llmsTxt.ts.
function LlmsCard() {
  const toast = useApp((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const run = async (action: 'open' | 'folder' | 'path'): Promise<string | null> => {
    setBusy(true);
    const r = await window.marketo.app.llmsTxt(action);
    setBusy(false);
    if (!r.ok || !r.data) {
      toast('error', r.message ?? 'Could not make the guide.');
      return null;
    }
    return r.data.file;
  };
  const copyPrompt = async (): Promise<void> => {
    const file = await run('path');
    if (!file) return;
    await window.marketo.app.copyText(`Read the Krypt Marketo guide at ${file} (the whole file, it is long). Then help me with Marketo: `);
    toast('ok', 'Copied. Paste it into your AI app (Claude Code, Codex, Cursor...) and finish the sentence.');
  };
  return (
    <div className="mb-6 rounded-2xl border border-krypt-purple/40 bg-krypt-purple/10 p-5">
      <div className="flex items-center gap-2 text-base font-semibold text-white">
        <BookOpen className="h-5 w-5 text-krypt-purple" />
        Guide for your AI (llms.txt)
      </div>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-white/70">
        Everything about Marketo in one file: every page, every style with its rules, every format, preset and tool. Point any AI at it to ask questions,
        fix a setting, or design and improve styles. It updates itself with every new version. It holds your brand&apos;s rules but no keys, passwords or emails.
      </p>
      <p className="mt-1 max-w-3xl text-xs text-krypt-muted">
        AI apps on this computer (Claude Code, Codex, Cursor...) can read it straight from its folder: copy the prompt. For a chat website, open the file and attach it.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <PrimaryButton disabled={busy} onClick={() => void copyPrompt()}>
          <Copy className="h-3.5 w-3.5" /> Copy prompt for your AI
        </PrimaryButton>
        <GhostButton small disabled={busy} onClick={() => void run('open')}>
          <FileText className="h-3.5 w-3.5" /> Open the file
        </GhostButton>
        <GhostButton small disabled={busy} onClick={() => void run('folder')}>
          <FolderOpen className="h-3.5 w-3.5" /> Show in folder
        </GhostButton>
      </div>
    </div>
  );
}
