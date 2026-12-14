import { useState, type DragEvent } from 'react';
import { AlertTriangle, FileText, Film, Image as ImageIcon, Loader2, Paperclip, X } from 'lucide-react';
import { attachFiles, dropFile, useKipFiles, type KipFile } from '../lib/kipFiles';
import { cls } from '../lib/format';
import { useApp } from '../state/store';

// Kip's chat takes files: a paperclip, dropping them on the chat, and a row of chips above the box while they are
// read. Shared by the Kip page and the floating panel.

function add(paths: string[]): void {
  const bad = attachFiles(paths);
  if (bad.length) useApp.getState().toast('warn', `Kip cannot read ${bad.join(', ')}. He takes videos, PDF, Word, PowerPoint, text, subtitles, CSV and pictures.`);
}

/** The paperclip: pick videos, documents and pictures. */
export function AttachButton({ disabled, small }: { disabled?: boolean; small?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Attach files"
      title="Attach videos, documents or pictures"
      disabled={disabled}
      onClick={() => void window.marketo.app.pickFiles('any').then((p) => p.length && add(p))}
      className={cls('flex shrink-0 items-center justify-center rounded-xl border border-white/15 text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-40', small ? 'h-[42px] w-[42px]' : 'h-[46px] w-[46px]')}
    >
      <Paperclip className="h-4 w-4" />
    </button>
  );
}

/** Drop files anywhere on the element these handlers go on. */
export function useFileDrop(): { over: boolean; bind: { onDragOver: (e: DragEvent) => void; onDragLeave: (e: DragEvent) => void; onDrop: (e: DragEvent) => void } } {
  const [over, setOver] = useState(false);
  return {
    over,
    bind: {
      onDragOver: (e) => {
        if (!Array.from(e.dataTransfer.types).includes('Files')) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setOver(false);
      },
      onDrop: (e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setOver(false);
        add(Array.from(e.dataTransfer.files).map((f) => window.marketo.app.pathForFile(f)).filter(Boolean));
      },
    },
  };
}

const iconOf = (f: KipFile) => (/\.(mp4|m4v|mov|webm|mkv)$/i.test(f.name) ? Film : /\.(png|jpe?g|webp|gif)$/i.test(f.name) ? ImageIcon : FileText);

/** The files waiting to go with the next message. */
export function AttachChips({ className }: { className?: string }) {
  const files = useKipFiles();
  if (!files.length) return null;
  return (
    <div className={cls('flex flex-wrap gap-1.5', className)}>
      {files.map((f) => {
        const Icon = iconOf(f);
        return (
          <div
            key={f.key}
            title={f.state === 'error' ? f.error : f.state === 'reading' ? f.phase : f.name}
            className={cls('relative flex max-w-[260px] items-center gap-1.5 overflow-hidden rounded-lg border px-2 py-1 text-[11px]', f.state === 'error' ? 'border-rose-400/40 bg-rose-950/40 text-rose-200' : 'border-white/15 bg-white/[0.05] text-white/85')}
          >
            {f.state === 'reading' ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : f.state === 'error' ? <AlertTriangle className="h-3 w-3 shrink-0" /> : <Icon className="h-3 w-3 shrink-0" />}
            <span className="truncate">{f.name}</span>
            {f.state === 'reading' && <span className="shrink-0 font-mono text-[10px] text-white/50">{Math.round(f.ratio * 100)}%</span>}
            <button aria-label={`Remove ${f.name}`} onClick={() => dropFile(f.key)} className="shrink-0 rounded p-0.5 text-white/50 hover:bg-white/10 hover:text-white">
              <X className="h-3 w-3" />
            </button>
            {f.state === 'reading' && <span className="absolute bottom-0 left-0 h-[2px] bg-krypt-purple transition-all" style={{ width: `${Math.round(f.ratio * 100)}%` }} />}
          </div>
        );
      })}
    </div>
  );
}

/** The files a sent message came with, under it. */
export function SentFiles({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap justify-end gap-1">
      {names.map((n, i) => (
        <span key={i} className="flex items-center gap-1 rounded-md bg-black/25 px-1.5 py-0.5 text-[10px] text-white/75">
          <Paperclip className="h-2.5 w-2.5" /> {n}
        </span>
      ))}
    </div>
  );
}
