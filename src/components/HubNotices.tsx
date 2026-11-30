import { useEffect, useState } from 'react';
import { AlertTriangle, CircleAlert, X } from 'lucide-react';
import type { HubNotice, PageId } from '@shared/types';
import { GhostButton } from './ui';
import { useApp } from '../state/store';
import { cls, fmtDate, timeAgo } from '../lib/format';

// Problems the hub noticed by itself (a run that died, a page it no longer recognises ...; electron/notices.ts),
// at the very top of Home, newest first. Each stays until the user dismisses it. Nothing shows while there are none.

/** How the side bar names the pages a notice can point at. */
const PAGE_NAME: Partial<Record<PageId, string>> = {
  dashboard: 'Home',
  accounts: 'Accounts',
  warming: 'Warm-up',
  autopilot: 'Autopilot',
  agents: 'Connect',
  usage: 'Usage',
  chat: 'Chat',
  kip: 'Kip',
  setup: 'Setup',
  'multi-run': 'Multi run',
  campaigns: 'Campaigns',
  library: 'Library',
  studio: 'Studio',
  voices: 'Voices',
  styles: 'Styles',
  long: 'Long videos',
  'next-run': 'Next run',
  'keyword-dms': 'Keyword DMs',
};

export function HubNotices() {
  const go = useApp((s) => s.go);
  const [list, setList] = useState<HubNotice[]>([]);
  useEffect(() => {
    let off = false;
    void window.marketo.notices
      .list()
      .then((l) => !off && setList(l))
      .catch(() => undefined);
    const stop = window.marketo.notices.onChanged((l) => setList(l));
    return () => {
      off = true;
      stop();
    };
  }, []);
  if (!list.length) return null;
  const newestFirst = [...list].sort((a, b) => b.at.localeCompare(a.at));
  const dismiss = (id: string): void => {
    setList((l) => l.filter((n) => n.id !== id));
    void window.marketo.notices.dismiss(id).catch(() => undefined);
  };
  return (
    <div className="mb-6 space-y-2">
      {newestFirst.map((n) => {
        const bad = n.level === 'error';
        const Icon = bad ? CircleAlert : AlertTriangle;
        const page = n.page;
        return (
          <div key={n.id} className={cls('flex items-start gap-3 rounded-2xl border px-4 py-3 backdrop-blur-md', bad ? 'border-rose-400/30 bg-rose-950/50' : 'border-amber-400/30 bg-amber-950/50')}>
            <Icon className={cls('mt-0.5 h-4 w-4 shrink-0', bad ? 'text-rose-300' : 'text-amber-300')} />
            <div className="min-w-0 flex-1">
              <div className={cls('text-sm font-medium', bad ? 'text-rose-50' : 'text-amber-50')}>{n.text}</div>
              {n.fix && <div className="mt-0.5 text-sm text-white/80">{n.fix}</div>}
              <div className="mt-1 font-mono text-[11px] text-white/50" title={fmtDate(n.at)}>
                {timeAgo(n.at)} · {fmtDate(n.at)}
                {n.times > 1 ? ` · seen ${n.times} times` : ''}
              </div>
            </div>
            {page && (
              <GhostButton small onClick={() => go(page)}>
                Open {PAGE_NAME[page] ?? 'the page'}
              </GhostButton>
            )}
            <button onClick={() => dismiss(n.id)} title="Dismiss" aria-label="Dismiss" className="mt-0.5 shrink-0 text-white/50 transition hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
