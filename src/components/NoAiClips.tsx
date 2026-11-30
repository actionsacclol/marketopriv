import { useEffect, useState } from 'react';
import { Scissors } from 'lucide-react';
import type { AutoClipStatus } from '@shared/types';
import { AUTO_CLIPS_MAX_A_DAY, cleanAutoClips } from '@shared/autoClips';
import { siteOn } from '@shared/warmup';
import { Card, GhostButton, Toggle } from './ui';
import { useApp } from '../state/store';

// Setup > clip channel: stream clips made (and, as YouTube Shorts, posted) by Marketo itself, for people with no AI
// app or plan (electron/autoClips.ts, electron/shortsPost.ts).

export function NoAiClips() {
  const db = useApp((s) => s.db);
  const [st, setSt] = useState<AutoClipStatus>({ working: false, note: '' });
  const [asked, setAsked] = useState<'' | 'make' | 'post'>('');
  useEffect(() => {
    void window.marketo.clips.autoState().then(setSt);
    return window.marketo.clips.onAutoStatus(setSt);
  }, []);
  if (!db) return null;
  const s = cleanAutoClips(db.settings.autoClips);
  const ready = db.igAccounts.filter((a) => a.status !== 'paused' && (a.clipping?.sources?.length ?? 0) > 0);
  const withYt = ready.filter((a) => siteOn(a, 'youtube'));
  const waiting = db.reels.filter((r) => r.autoFor && r.renderPath && !r.shortsUrl && !r.autoPostTried).length;
  const save = (patch: Partial<typeof s>): void => void window.marketo.db.updateSettings({ autoClips: { ...s, ...patch } });
  const run = async (what: 'make' | 'post'): Promise<void> => {
    setAsked(what);
    await (what === 'make' ? window.marketo.clips.autoMake() : window.marketo.clips.autoPost());
    setAsked('');
  };
  const busy = st.working || !!asked;
  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-krypt-muted">
          <Scissors className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-white">No AI clips</div>
          <p className="text-xs text-krypt-muted">
            Marketo makes the clips itself, with no AI app or plan. It takes your streamers' most-viewed clip that is not used yet, cuts it vertical around the streamer, captions the speech on this computer and draws a cover. Each
            one gets its own look. They land in Create, Library with a caption, ready to post.
          </p>
        </div>
        <Toggle on={s.on} onChange={(v) => save({ on: v })} />
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm text-white/80">
        <label className="flex items-center gap-2">
          Clips a day for each account
          <input type="number" min={1} max={AUTO_CLIPS_MAX_A_DAY} step={1} className="input w-20 py-1 font-mono" value={s.perDay} onChange={(e) => save({ perDay: Number(e.target.value) })} />
        </label>
        <GhostButton small disabled={busy || !ready.length} onClick={() => void run('make')}>
          {asked === 'make' ? 'Making one…' : 'Make one now'}
        </GhostButton>
      </div>
      {!ready.length && <p className="text-xs text-amber-200/90">Pick the streamers to clip first (above, or on the Styles page under Stream clips).</p>}

      <div className="border-t border-white/5 pt-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white">Post them as YouTube Shorts</div>
            <p className="text-xs text-krypt-muted">
              Marketo uploads each finished clip in YouTube Studio itself, in the account's Chrome: title, description, "not made for kids", Public, Publish. It keeps to the account's Shorts a day and the time between posts set on the
              Accounts page. With this on, clips go up without anyone looking at them first.
            </p>
          </div>
          <Toggle on={s.shorts} onChange={(v) => save({ shorts: v })} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-krypt-muted">
          <GhostButton small disabled={busy || !waiting || !withYt.length} onClick={() => void run('post')}>
            {asked === 'post' ? 'Posting…' : 'Post one now'}
          </GhostButton>
          <span>
            {waiting} finished clip{waiting === 1 ? '' : 's'} waiting
          </span>
        </div>
        {ready.length > 0 && !withYt.length && <p className="mt-2 text-xs text-amber-200/90">Switch YouTube on for the account first (Accounts page) and sign in to it in Chrome.</p>}
      </div>

      {st.note && <p className="text-xs text-krypt-muted">{st.note}</p>}
      <p className="text-[11px] text-krypt-muted">
        It picks by views and reads only the clip's title and speech, never the picture, so look a clip over when you post it yourself. Other platforms, comments and warm-up are the part an AI does. Keep Marketo open: clips are made
        and posted while it runs.
      </p>
    </Card>
  );
}
