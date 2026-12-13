import { useEffect, useState } from 'react';
import { ChevronDown, CircleAlert, ExternalLink, Scissors } from 'lucide-react';
import type { AutoClipStatus, Db } from '@shared/types';
import { AUTO_CLIPS_MAX_A_DAY, cleanAutoClips } from '@shared/autoClips';
import { localDate, siteOn } from '@shared/warmup';
import { Card, GhostButton, PrimaryButton, Toggle } from './ui';
import { useApp } from '../state/store';

// Auto clips: stream clips made (and, as YouTube Shorts, posted) by Marketo itself, for people with no AI app or plan
// (electron/autoClips.ts, electron/shortsPost.ts). Shown on Setup, on Styles next to the streamer list, and on Home.

/** Where auto clips stand: what the switches are, today's count and what is waiting or went up. */
function autoClipFacts(db: Db) {
  const s = cleanAutoClips(db.settings.autoClips);
  const ready = db.igAccounts.filter((a) => a.status !== 'paused' && (a.clipping?.sources?.length ?? 0) > 0);
  const withYt = ready.filter((a) => siteOn(a, 'youtube'));
  const mine = db.reels.filter((r) => r.autoFor);
  const today = localDate();
  const madeToday = mine.filter((r) => r.createdAt && localDate(r.createdAt) === today).length;
  const waiting = mine.filter((r) => r.renderPath && !r.shortsUrl && !r.autoPostTried).length;
  const posted = mine.filter((r) => r.shortsUrl).sort((a, b) => (b.shortsPostedAt ?? '').localeCompare(a.shortsPostedAt ?? ''));
  return { s, ready, withYt, madeToday, target: s.perDay * ready.length, waiting, posted };
}

const openLink = (url: string): void => void window.marketo.app.openExternal(url);

function Facts({ f }: { f: ReturnType<typeof autoClipFacts> }) {
  return (
    <div data-auto-clips-facts className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-xs text-white/80">
      {f.target ? (
        <span>
          <b className="text-white">{f.madeToday}</b> of {f.target} made today
        </span>
      ) : (
        <span className="text-amber-200/90">No streamers picked yet, so nothing gets made</span>
      )}
      <span>
        <b className="text-white">{f.waiting}</b> waiting {f.s.shorts ? 'to go up' : 'for you to post'}
      </span>
      {f.posted[0]?.shortsUrl && (
        <button className="inline-flex items-center gap-1 text-krypt-muted hover:text-white" onClick={() => openLink(f.posted[0].shortsUrl!)}>
          <ExternalLink className="h-3 w-3" /> Latest Short
        </button>
      )}
    </div>
  );
}

export function NoAiClips({ onStyles = false }: { onStyles?: boolean }) {
  const db = useApp((s) => s.db);
  const go = useApp((s) => s.go);
  const [st, setSt] = useState<AutoClipStatus>({ working: false, note: '' });
  const [asked, setAsked] = useState<'' | 'make' | 'post'>('');
  useEffect(() => {
    void window.marketo.clips.autoState().then(setSt);
    return window.marketo.clips.onAutoStatus(setSt);
  }, []);
  if (!db) return null;
  const f = autoClipFacts(db);
  const { s, ready, withYt, waiting } = f;
  const save = (patch: Partial<typeof s>): void => void window.marketo.db.updateSettings({ autoClips: { ...s, ...patch } });
  const run = async (what: 'make' | 'post'): Promise<void> => {
    setAsked(what);
    await (what === 'make' ? window.marketo.clips.autoMake() : window.marketo.clips.autoPost());
    setAsked('');
  };
  const busy = st.working || !!asked;
  return (
    <Card className="space-y-3">
      <div data-auto-clips className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-krypt-muted">
          <Scissors className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
            Auto clips
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">No AI needed</span>
          </div>
          <p className="text-xs text-white/75">Marketo turns your streamers' most-viewed clips into captioned vertical videos by itself, every day. No AI app or plan.</p>
        </div>
        <Toggle on={s.on} onChange={(v) => save({ on: v })} />
      </div>

      {!ready.length && (
        <p className="flex items-start gap-1.5 text-xs text-amber-200/90">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {onStyles ? (
              'First pick the streamers to clip, above.'
            ) : (
              <>
                First pick the streamers to clip:{' '}
                <button className="underline underline-offset-2 hover:text-white" onClick={() => go('styles')}>
                  Styles, Stream clips
                </button>
                .
              </>
            )}
          </span>
        </p>
      )}

      {(s.on || f.posted.length > 0 || waiting > 0) && <Facts f={f} />}

      <div className="flex flex-wrap items-center gap-3 text-sm text-white/80">
        <label className="flex items-center gap-2">
          Clips a day for each account
          <input type="number" min={1} max={AUTO_CLIPS_MAX_A_DAY} step={1} className="input w-20 py-1 font-mono" value={s.perDay} onChange={(e) => save({ perDay: Number(e.target.value) })} />
        </label>
        <GhostButton small disabled={busy || !ready.length} onClick={() => void run('make')}>
          {asked === 'make' ? 'Making one…' : 'Make one now'}
        </GhostButton>
        <button className="text-xs text-krypt-muted underline-offset-2 hover:text-white hover:underline" onClick={() => go('library')}>
          See them in Library
        </button>
      </div>

      <div className="border-t border-white/5 pt-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white">Post them to YouTube Shorts for me</div>
            <p className="text-xs text-white/75">Off: you post them yourself from Library. On: Marketo uploads each one as a Short, nobody looks at it first.</p>
            <p className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-200/90">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Since October 2026 YouTube shows less of channels that mostly re-post clips with small changes. A channel of only these clips may get little reach; mixing in your own videos or your own cuts of the clips helps.</span>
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
        {ready.length > 0 && !withYt.length && <p className="mt-2 text-xs text-amber-200/90">To post Shorts, switch YouTube on for the account (Accounts page) and sign in to it in Chrome.</p>}
      </div>

      {st.note && <p className="text-xs text-krypt-muted">{st.note}</p>}
      {s.on && <p className="text-xs text-white/75">Keep Marketo open: clips are made and posted while it runs.</p>}

      <details className="group text-[11px] leading-relaxed text-krypt-muted">
        <summary className="flex cursor-pointer list-none items-center gap-1 text-xs text-white/70 hover:text-white">
          <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" /> How it works, and what needs an AI
        </summary>
        <div className="mt-2 space-y-1.5 pl-5">
          <p>It takes one of your streamers' most-viewed clips not used yet (each Marketo install picks its own, so others clipping the same streamer post different ones), cuts it vertical around the streamer, captions the speech on this computer and draws a cover. Each one gets its own look. They land in Create, Library with a caption, ready to post.</p>
          <p>Posting a Short: Marketo uploads it in YouTube Studio in the account's Chrome (title, description, "not made for kids", Public, Publish). It keeps to the account's Shorts a day and the time between posts on the Accounts page.</p>
          <p>It picks by views and reads only the clip's title and speech, never the picture, so look a clip over when you post it yourself.</p>
          <p>Posting on Instagram, TikTok, X and the rest, answering comments and warming up accounts need an AI app (AI, Connect).</p>
        </div>
      </details>
    </Card>
  );
}

/**
 * Home: how auto clips are doing when they are on, or an offer to switch them on for a clip channel with no AI app.
 * Nothing for everyone else.
 */
export function AutoClipsHome({ noAi }: { noAi: boolean }) {
  const db = useApp((s) => s.db);
  const go = useApp((s) => s.go);
  const toast = useApp((s) => s.toast);
  if (!db) return null;
  const f = autoClipFacts(db);
  if (f.s.on)
    return (
      <Card className="space-y-2" >
        <div data-auto-clips-home className="flex items-center gap-2 text-sm font-semibold text-white">
          <Scissors className="h-4 w-4 text-krypt-muted" /> Auto clips are on
          <GhostButton small className="ml-auto" onClick={() => go('setup')}>
            Settings
          </GhostButton>
        </div>
        <Facts f={f} />
        <p className="text-[11px] text-krypt-muted">{f.s.shorts ? 'They go up as YouTube Shorts by themselves.' : 'Post them from Create, Library, or switch on Shorts posting in Settings.'} Keep Marketo open.</p>
      </Card>
    );
  if (!noAi || !f.ready.length) return null;
  const turnOn = async (): Promise<void> => {
    const r = await window.marketo.db.updateSettings({ autoClips: { ...f.s, on: true, shorts: f.withYt.length > 0 } });
    if (!r.ok) toast('error', r.message ?? 'Could not switch it on.');
    else toast('ok', f.withYt.length ? 'Auto clips are on, and they go up as YouTube Shorts.' : 'Auto clips are on. They land in Library for you to post.');
  };
  return (
    <Card className="flex flex-wrap items-center gap-3">
      <Scissors className="h-5 w-5 shrink-0 text-krypt-muted" />
      <div data-auto-clips-offer className="min-w-0 flex-1 text-sm text-white/80">
        <div className="font-semibold text-white">No AI app? Let Marketo clip by itself</div>
        <p className="text-xs text-krypt-muted">Your streamers' top clips become captioned videos every day{f.withYt.length ? ', posted as YouTube Shorts' : ''}. No AI needed.</p>
      </div>
      <PrimaryButton onClick={() => void turnOn()}>Turn on auto clips</PrimaryButton>
    </Card>
  );
}
