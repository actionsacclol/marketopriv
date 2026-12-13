import { useEffect, useMemo, useState } from 'react';
import { Clock, Copy, Flame, Repeat2, RotateCcw, Scissors, Shuffle, Snowflake, Undo2 } from 'lucide-react';
import type { LearnChange } from '@shared/types';
import { Card, Empty, GhostButton, Page } from '../components/ui';
import { useApp } from '../state/store';
import { cls } from '../lib/format';

// More > What Marketo changed (user, 2026-12-13: the weekly "what I changed" report "can be in more section"): every
// decision the learning loop started (shared/grow.ts decisions), week by week, each with an undo. Undoing one tells the
// loop to leave that decision alone; it can be taken back.

const KIND: Record<LearnChange['kind'], { label: string; many: string; icon: typeof Clock; tone: string }> = {
  mix: { label: 'Style mix', many: 'style mix changes', icon: Shuffle, tone: 'text-krypt-purple' },
  keepoff: { label: 'Kept off', many: 'styles kept off', icon: Snowflake, tone: 'text-sky-300' },
  time: { label: 'Posting time', many: 'posting times', icon: Clock, tone: 'text-amber-300' },
  double: { label: 'Follow-up', many: 'follow-ups', icon: Flame, tone: 'text-orange-300' },
  repost: { label: 'Repost', many: 'reposts', icon: Repeat2, tone: 'text-emerald-300' },
  recut: { label: 'Fresh cut', many: 'fresh cuts', icon: Scissors, tone: 'text-emerald-300' },
  copy: { label: 'Copy test', many: 'copy tests', icon: Copy, tone: 'text-fuchsia-300' },
};

const DAY = 86_400_000;
/** Outside the selector, so a missing list is the same [] every read. */
const NO_CHANGES: LearnChange[] = [];

/** Monday of the change's week, local time. */
function weekOf(iso: string): number {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

function weekLabel(start: number): string {
  const now = weekOf(new Date().toISOString());
  const ago = Math.round((now - start) / (7 * DAY));
  if (ago === 0) return 'This week';
  if (ago === 1) return 'Last week';
  return `Week of ${new Date(start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

export default function Changes() {
  const changes = useApp((s) => s.db?.changes) ?? NO_CHANGES;
  const toast = useApp((s) => s.toast);
  const [busy, setBusy] = useState('');
  // The loop's newest decisions are logged when a run reads its plan; opening the page logs them now too.
  useEffect(() => void window.marketo.db.syncLearn(), []);
  const weeks = useMemo(() => {
    const by = new Map<number, LearnChange[]>();
    for (const c of changes) by.set(weekOf(c.at), [...(by.get(weekOf(c.at)) ?? []), c]);
    return [...by.entries()].sort((a, b) => b[0] - a[0]);
  }, [changes]);
  const undo = async (c: LearnChange, again: boolean): Promise<void> => {
    setBusy(c.id);
    const r = await window.marketo.db.undoChange(c.id, again);
    setBusy('');
    if (!r.ok) toast('error', r.message ?? 'Could not undo.');
    else toast('ok', again ? 'Back on: Marketo may do it again when the numbers still say so.' : 'Undone: Marketo leaves that alone from now on.');
  };
  return (
    <Page title="What Marketo changed" subtitle="Every change the learning loop made on its own, week by week: more of a style that wins, a style kept off a platform, posting times, follow-ups, reposts, fresh cuts and copy tests. Undo any of them.">
      {weeks.length === 0 ? (
        <Empty icon={<Shuffle className="h-6 w-6" />} title="No changes yet">
          Marketo changes things once posts have numbers: a style that keeps winning, a post that did twice its usual, the best time to post. Each change shows up here.
        </Empty>
      ) : (
        <div className="space-y-6">
          {weeks.map(([start, list]) => {
            const counts = Object.entries(list.reduce<Record<string, number>>((m, c) => ({ ...m, [c.kind]: (m[c.kind] ?? 0) + 1 }), {}));
            return (
              <Card key={start} padded={false}>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-white/5 px-4 py-3">
                  <div className="text-sm font-semibold text-white">{weekLabel(start)}</div>
                  <div className="text-xs text-krypt-muted">{counts.map(([k, n]) => `${n} ${n === 1 ? KIND[k as LearnChange['kind']].label.toLowerCase() : KIND[k as LearnChange['kind']].many}`).join(' · ')}</div>
                </div>
                <div className="divide-y divide-white/5">
                  {list.map((c) => {
                    const k = KIND[c.kind];
                    const Icon = k.icon;
                    return (
                      <div key={c.id} className={cls('flex items-center gap-3 px-4 py-2.5', c.undone && 'opacity-60')}>
                        <Icon className={cls('h-4 w-4 shrink-0', k.tone)} />
                        <div className="min-w-0 flex-1">
                          <div className={cls('text-sm text-white/90', c.undone && 'line-through')}>{c.text}</div>
                          <div className="text-[11px] text-krypt-muted">
                            {k.label} · {new Date(c.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}
                            {c.undone ? ` · undone ${new Date(c.undone).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
                          </div>
                        </div>
                        {c.undone ? (
                          <GhostButton small disabled={busy === c.id} onClick={() => void undo(c, true)}>
                            <RotateCcw className="h-3.5 w-3.5" /> Redo
                          </GhostButton>
                        ) : (
                          <GhostButton small disabled={busy === c.id} onClick={() => void undo(c, false)}>
                            <Undo2 className="h-3.5 w-3.5" /> Undo
                          </GhostButton>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </Page>
  );
}
