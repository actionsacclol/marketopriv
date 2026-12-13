import { useEffect, useState } from 'react';
import { FolderOpen, Music, RefreshCw } from 'lucide-react';
import { Card, GhostButton } from './ui';
import { useApp } from '../state/store';

// Setup > Music: the Music/Phonk folder the mindsets reels take their songs from.
// Each user fills it with their own songs; the installer ships none.

type Song = { name: string; mb: number; uses: number };

export function MusicFolderCard() {
  const toast = useApp((s) => s.toast);
  const [songs, setSongs] = useState<Song[] | null>(null);
  const load = async (): Promise<void> => {
    const r = await window.marketo.app.songs();
    setSongs(r.ok ? (r.data ?? []) : []);
  };
  useEffect(() => {
    void load();
    // The user drops files in from Explorer: look again when they come back to the hub.
    const back = (): void => void load();
    window.addEventListener('focus', back);
    return () => window.removeEventListener('focus', back);
  }, []);
  const open = async (): Promise<void> => {
    const r = await window.marketo.app.openMediaFolder('phonk');
    if (!r.ok) toast('error', r.message ?? 'Could not open the folder.');
  };
  return (
    <Card className="space-y-3">
      <p className="text-sm text-white/80">
        Drop phonk songs (mp3, m4a, wav) into the Phonk folder. Every stickman mindsets reel takes the one used least, starts where its beat comes in, and plays it instead of the made-up phonk track. Empty is fine: the made-up track plays.
      </p>
      <p className="text-[11px] text-krypt-muted">Use songs you have the rights to, or ones the platforms label as music. Ten or more keeps the same song from coming back too often.</p>
      <div className="flex flex-wrap items-center gap-2">
        <GhostButton small onClick={() => void open()}>
          <FolderOpen className="h-3.5 w-3.5" /> Open Phonk folder
        </GhostButton>
        <GhostButton small onClick={() => void load()}>
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </GhostButton>
        <span className="text-xs text-krypt-muted">{songs === null ? '' : songs.length === 1 ? '1 song' : `${songs.length} songs`}</span>
      </div>
      {!!songs?.length && (
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {songs.map((s) => (
            <li key={s.name} className="flex items-center gap-2 text-xs">
              <Music className="h-3.5 w-3.5 shrink-0 text-krypt-muted" />
              <span className="min-w-0 flex-1 truncate text-white/80">{s.name}</span>
              <span className="shrink-0 text-krypt-muted">{s.uses === 0 ? 'not used yet' : s.uses === 1 ? 'in 1 reel' : `in ${s.uses} reels`}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
