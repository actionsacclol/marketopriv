import { useEffect, useRef, useState } from 'react';
import { Check, Cpu, Download, Loader2, Play, Square, Star } from 'lucide-react';
import type { MyVoiceStatus } from '@shared/types';
import { cleanTune } from '@shared/voice';
import { Card, GhostButton, PrimaryButton } from './ui';
import { useApp } from '../state/store';
import { speakClip } from '../render/voice';
import { mediaUrl } from '../render/media';
import { cls } from '../lib/format';

// My voice: the user's own voice, made from their own recordings and spoken on their own graphics card (Chatterbox,
// MIT licence), free. Install the runtime once, then pick a voice for new reels like any other.

export function MyVoiceCard({ text }: { text: string }) {
  const db = useApp((s) => s.db)!;
  const toast = useApp((s) => s.toast);
  const [st, setSt] = useState<MyVoiceStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [name, setName] = useState('My voice');
  const audio = useRef<HTMLAudioElement | null>(null);
  const current = db.settings.voice?.voice ?? '';

  useEffect(() => {
    void window.marketo.myVoice.status().then(setSt);
    const off = window.marketo.myVoice.onStatus(setSt);
    return () => {
      off();
      audio.current?.pause();
    };
  }, []);

  if (!st) return null;

  const play = async (id: string): Promise<void> => {
    if (playing === id) {
      audio.current?.pause();
      setPlaying(null);
      return;
    }
    setBusy(id);
    try {
      // The first line loads the voice (about 20 s); after that a line takes about as long as it lasts.
      const clip = await speakClip(text.trim() || 'This is my own voice, running on my own computer.', cleanTune({ voice: id }), 1, { prefix: 'try-' });
      audio.current?.pause();
      const a = new Audio(mediaUrl(clip.file));
      a.onended = () => setPlaying(null);
      audio.current = a;
      setPlaying(id);
      await a.play();
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const use = async (id: string): Promise<void> => {
    const r = await window.marketo.db.updateSettings({ voice: cleanTune({ voice: id }) });
    if (!r.ok) return toast('error', r.message ?? 'Could not save.');
    toast('ok', 'New story reels will be narrated in your own voice. It is made on this computer, so previews have it too and nothing is paid.');
  };

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-krypt-muted">My voice</h3>
        <span className="flex items-center gap-1 text-[11px] text-krypt-muted">
          <Cpu className="h-3.5 w-3.5" /> {st.gpu ?? 'No NVIDIA graphics card found'}
          {st.running ? ' · loaded' : ''}
        </span>
      </div>
      {!st.installed ? (
        <div className="space-y-2">
          <p className="text-sm text-krypt-muted">Narrate reels in your own voice, made from your own recordings. It runs on this computer's graphics card, so it is free and previews have it too. The install is about 5 GB, plus about 3 GB the first time it speaks.</p>
          {!st.gpu && <p className="text-xs text-amber-300">Without an NVIDIA card (or a Mac with Apple Silicon) it would take minutes per line.</p>}
          {st.error && <p className="text-xs text-red-300">{st.error}</p>}
          <PrimaryButton disabled={st.installing} onClick={() => void window.marketo.myVoice.install()}>
            {st.installing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {st.installing ? st.step || 'Installing' : 'Install My voice'}
          </PrimaryButton>
        </div>
      ) : (
        <div className="space-y-1">
          {st.voices.length === 0 && <p className="text-sm text-krypt-muted">Installed. No voice made yet.</p>}
          {st.voices.map((v) => {
            const on = current === v.id;
            return (
              <div key={v.id} className={cls('flex items-center gap-2 rounded-xl border px-2 py-1.5', on ? 'border-krypt-purple/50 bg-krypt-purple/10' : 'border-transparent hover:border-white/10 hover:bg-white/5')}>
                <button aria-label={`Play ${v.name}`} onClick={() => void play(v.id)} disabled={busy !== null && busy !== v.id} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white hover:border-krypt-purple/60 disabled:opacity-30">
                  {busy === v.id ? <Loader2 className="h-4 w-4 animate-spin" /> : playing === v.id ? <Square className="h-3.5 w-3.5" /> : <Play className="h-4 w-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-white">{v.name}</div>
                  <div className="truncate text-xs text-krypt-muted">{v.note || (v.trained ? 'Trained on your recordings' : 'From a sample of your recordings')}</div>
                </div>
                <GhostButton small disabled={on} onClick={() => void use(v.id)}>
                  {on ? <Check className="h-3.5 w-3.5" /> : <Star className="h-3.5 w-3.5" />} {on ? 'New reels use this' : 'Use for new reels'}
                </GhostButton>
              </div>
            );
          })}
          {st.error && <p className="text-xs text-red-300">{st.error}</p>}
          <div className="mt-2 space-y-2 rounded-xl border border-white/10 p-3">
            <div className="text-sm font-semibold text-white">Make a voice from your recordings</div>
            {st.making ? (
              <div className="flex items-center gap-2 text-sm text-krypt-muted">
                <Loader2 className="h-4 w-4 animate-spin" /> {st.making.step || 'Working'}
                {st.making.total > 0 ? ` (${st.making.done}/${st.making.total})` : ''}
              </div>
            ) : (
              <>
                <p className="text-xs text-krypt-muted">Videos or audio of you talking: tutorials, streams, voice notes. The hub keeps only the person who talks most, so other voices and game sound are left out. A few minutes per hour of recordings.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <input aria-label="Voice name" className="input w-40 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
                  <GhostButton small onClick={() => void window.marketo.myVoice.make(name, { folder: true }).then((r) => (!r.ok ? toast('error', r.message ?? 'Could not start.') : r.data ? toast('ok', `Listening to ${r.data} files in your Videos folder.`) : undefined))}>
                    Use my Videos folder
                  </GhostButton>
                  <GhostButton small onClick={() => void window.marketo.myVoice.make(name, {}).then((r) => (!r.ok ? toast('error', r.message ?? 'Could not start.') : undefined))}>
                    Pick files
                  </GhostButton>
                </div>
              </>
            )}
          </div>
          <p className="pt-1 text-[11px] text-krypt-muted">Play reads the line in "What it says" below. The first line after a while loads the voice (about 20 seconds). Every clip carries the voice model's inaudible watermark.</p>
        </div>
      )}
    </Card>
  );
}
