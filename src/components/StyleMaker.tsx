import { useState, type DragEvent } from 'react';
import { AlertTriangle, Check, ChevronDown, FileText, Film, Image as ImageIcon, Loader2, Sparkles, Upload, X } from 'lucide-react';
import type { CustomStyle } from '@shared/types';
import { STYLES, bestFirst, styleName } from '@shared/styles';
import { canImport, importFile, type Imported } from '../render/fileImport';
import { filesNote } from '../lib/kipFiles';
import { Card, GhostButton, PrimaryButton } from './ui';
import { useApp } from '../state/store';
import { cls } from '../lib/format';

// Make a style of your own, or change one (Styles > Create new style). The user, 2026-12-13: "creating styles is kinda
// mid", and users asked to give Kip a video or documents with hooks. So a style is made from examples: drop the videos
// you want it to look like and your documents (hooks, scripts, a brand guide), say in a line what it is, and Kip
// watches and reads them and writes the style (save_style with refs, docs and hooks). Writing the rules by hand is
// still there, under it.

type Source = { key: string; name: string; state: 'reading' | 'ready' | 'error'; ratio: number; phase: string; item?: Imported; error?: string };

const baseName = (p: string): string => p.replace(/^.*[\\/]/, '');
const iconOf = (s: Source) => (s.item?.kind === 'video' || /\.(mp4|m4v|mov|webm|mkv)$/i.test(s.name) ? Film : /\.(png|jpe?g|webp|gif)$/i.test(s.name) ? ImageIcon : FileText);
const hookList = (t: string): string[] =>
  t
    .split('\n')
    .map((x) => x.trim())
    .filter((x) => x.length >= 3);

/** The style's own videos and documents, as sources already read. */
function sourcesOf(own: CustomStyle | undefined): Source[] {
  if (!own) return [];
  const db = useApp.getState().db!;
  const vids = (own.refs ?? []).map((k) => db.refVideos.find((r) => r.id === k)).filter(Boolean).map((ref) => ({ key: ref!.id, name: ref!.name, state: 'ready' as const, ratio: 1, phase: '', item: { kind: 'video' as const, ref: ref! } }));
  const files = (own.docs ?? []).map((k) => db.docs?.find((d) => d.id === k)).filter(Boolean).map((doc) => ({ key: doc!.id, name: doc!.name, state: 'ready' as const, ratio: 1, phase: '', item: { kind: 'doc' as const, doc: doc! } }));
  return [...vids, ...files];
}

export function StyleMaker({ own, onDone }: { own?: CustomStyle; onDone: () => void }) {
  const brand = useApp((s) => s.db!.brand);
  const toast = useApp((s) => s.toast);
  const go = useApp((s) => s.go);
  const kipReady = useApp((s) => !!s.kip?.available);
  const kipBusy = useApp((s) => !!s.kip?.busy);
  const [name, setName] = useState(own?.name ?? '');
  const [about, setAbout] = useState(own?.about ?? '');
  const [rules, setRules] = useState(own?.rules ?? '');
  const [base, setBase] = useState(own?.base ?? 'auto');
  const [hooks, setHooks] = useState((own?.hooks ?? []).join('\n'));
  const [sources, setSources] = useState<Source[]>(() => sourcesOf(own));
  const [byHand, setByHand] = useState(!!own);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);

  const reading = sources.some((s) => s.state === 'reading');
  const ready = sources.filter((s) => s.state === 'ready' && s.item).map((s) => s.item!);

  const patch = (key: string, p: Partial<Source>): void => setSources((list) => list.map((s) => (s.key === key ? { ...s, ...p } : s)));
  const addFiles = async (paths: string[]): Promise<void> => {
    const bad = paths.filter((p) => !canImport(p)).map(baseName);
    if (bad.length) toast('warn', `Marketo cannot read ${bad.join(', ')}. Give it videos, PDF, Word, PowerPoint, text, subtitles, CSV or pictures.`);
    const todo = paths.filter((p) => canImport(p) && !sources.some((s) => s.key === p));
    if (!todo.length) return;
    setSources((list) => [...list, ...todo.map((p) => ({ key: p, name: baseName(p), state: 'reading' as const, ratio: 0, phase: 'waiting' }))]);
    // One after the other: a video takes the hub's video reader.
    for (const p of todo) {
      try {
        const item = await importFile(p, (ratio, phase) => patch(p, { ratio, phase }));
        patch(p, { state: 'ready', ratio: 1, phase: '', item, name: item.kind === 'video' ? item.ref.name : item.doc.name });
      } catch (e) {
        patch(p, { state: 'error', error: (e as Error).message });
      }
    }
  };
  const pick = async (): Promise<void> => {
    const p = await window.marketo.app.pickFiles('any');
    if (p.length) await addFiles(p);
  };
  const drop = (e: DragEvent): void => {
    e.preventDefault();
    setOver(false);
    void addFiles(Array.from(e.dataTransfer.files).map((f) => window.marketo.app.pathForFile(f)).filter(Boolean));
  };

  const refs = ready.filter((x) => x.kind === 'video').map((x) => (x as Extract<Imported, { kind: 'video' }>).ref.id);
  const docs = ready.filter((x) => x.kind === 'doc').map((x) => (x as Extract<Imported, { kind: 'doc' }>).doc.id);

  // Kip watches and reads everything and writes the style.
  const withKip = async (): Promise<void> => {
    if (!kipReady) {
      setByHand(true);
      return toast('warn', 'Kip is not set up yet (Kip page). Write the rules yourself below, or set him up first.');
    }
    if (kipBusy) return toast('warn', 'Kip is busy with another message. Try again when he is done.');
    const baseName = base !== 'auto' ? styleName(STYLES.find((x) => x.id === base) ?? STYLES[0], brand).name : '';
    const hl = hookList(hooks);
    const ask = own
      ? `Rework my style "${own.name}" (label ${own.label}) with what is below. Keep what already works, then save_style it with id "${own.id}" (refs, docs and hooks too).`
      : `Make me a new style of my own${name.trim() ? ` called "${name.trim()}"` : ''}${baseName ? `, built on the ${baseName} style` : ' (pick the built-in style closest to my examples to build it on)'}. Look at everything first, then save_style it with refs, docs and hooks. Tell me in a few lines what you made: how a video in it opens, goes and ends. Do not switch it on for an account unless I say so.`;
    const text = [ask, about.trim() ? `What it is: ${about.trim()}` : '', hl.length ? `My hooks for it (keep them word for word):\n${hl.map((h) => `- ${h}`).join('\n')}` : '', own && rules.trim() ? `Its rules now:\n${rules.trim()}` : ''].filter(Boolean).join('\n\n');
    setBusy(true);
    await window.marketo.kip.send(`${text}${filesNote(ready)}`);
    setBusy(false);
    go('kip');
    onDone();
  };

  const save = async (): Promise<void> => {
    setBusy(true);
    const r = await window.marketo.db.saveStyle({ id: own?.id, name, about, rules, base: base === 'auto' ? 'main' : base, refs, docs, hooks: hookList(hooks) });
    setBusy(false);
    if (!r.ok) return toast('error', r.message ?? 'Could not save.');
    toast('ok', own ? 'Style saved.' : 'Style made. Switch it on with the switch on its card.');
    onDone();
  };

  const canKip = !reading && (ready.length > 0 || about.trim().length >= 10 || name.trim().length >= 2 || hookList(hooks).length > 0);

  return (
    <Card className="max-w-3xl space-y-4">
      <div>
        <div className="text-base font-semibold text-white">{own ? `Change "${own.name}"` : 'New style'}</div>
        <p className="mt-0.5 text-xs leading-relaxed text-krypt-muted">
          Give Kip examples: a video you want yours to look like, a list of hooks, scripts, a brand guide. He watches and reads them and writes the style. Every reel in it then gets your videos' pace and look and your hooks.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cls('rounded-2xl border border-dashed px-4 py-4 transition', over ? 'border-krypt-purple bg-krypt-purple/10' : 'border-white/15 bg-white/[0.02]')}
      >
        <div className="flex items-center gap-3">
          <Upload className="h-5 w-5 shrink-0 text-krypt-muted" />
          <div className="min-w-0 flex-1 text-sm text-krypt-muted">Drop example videos and documents here (MP4, MOV, PDF, Word, PowerPoint, text, subtitles, pictures), or</div>
          <GhostButton small onClick={() => void pick()}>
            Choose files
          </GhostButton>
        </div>
        {sources.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {sources.map((s) => {
              const Icon = iconOf(s);
              return (
                <div key={s.key} className={cls('relative flex items-center gap-2 overflow-hidden rounded-lg border px-3 py-1.5 text-xs', s.state === 'error' ? 'border-rose-400/40 bg-rose-950/40 text-rose-200' : 'border-white/10 bg-black/20 text-white/85')}>
                  {s.state === 'reading' ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : s.state === 'error' ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> : <Icon className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{s.name}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-white/50">
                    {s.state === 'reading'
                      ? `${s.phase} ${Math.round(s.ratio * 100)}%`
                      : s.state === 'error'
                        ? s.error
                        : s.item?.kind === 'video'
                          ? `${Math.round(s.item.ref.profile.seconds)}s video${s.item.ref.transcript ? ', words heard' : ''}`
                          : s.item?.kind === 'doc'
                            ? s.item.doc.kind === 'image'
                              ? 'picture'
                              : `${s.item.doc.words.toLocaleString('en-US')} words`
                            : ''}
                  </span>
                  <button aria-label={`Remove ${s.name}`} onClick={() => setSources((l) => l.filter((x) => x.key !== s.key))} className="shrink-0 rounded p-0.5 text-white/50 hover:bg-white/10 hover:text-white">
                    <X className="h-3 w-3" />
                  </button>
                  {s.state === 'reading' && <span className="absolute bottom-0 left-0 h-[2px] bg-krypt-purple transition-all" style={{ width: `${Math.round(s.ratio * 100)}%` }} />}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-krypt-muted">
          Name
          <input className="input w-full text-sm" maxLength={40} placeholder="e.g. Speedrun tips" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="space-y-1 text-xs text-krypt-muted">
          Built on
          <select className="input w-full text-sm" value={base} onChange={(e) => setBase(e.target.value)}>
            <option value="auto">{byHand ? 'Main style' : 'Let Kip pick from the examples'}</option>
            {bestFirst(STYLES).map((x) => (
              <option key={x.id} value={x.id}>
                {styleName(x, brand).name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block space-y-1 text-xs text-krypt-muted">
        What it is, in a line or two
        <input className="input w-full text-sm" maxLength={240} placeholder="e.g. One game setting explained in 20 seconds, with the before and after on screen." value={about} onChange={(e) => setAbout(e.target.value)} />
      </label>
      <label className="block space-y-1 text-xs text-krypt-muted">
        Your hooks, one a line (optional: Kip also pulls them out of your files)
        <textarea className="input min-h-[80px] w-full text-sm leading-relaxed" maxLength={5000} placeholder={'Nobody tells you this about …\nI tried … for 30 days.\nStop doing … right now.'} value={hooks} onChange={(e) => setHooks(e.target.value)} />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <PrimaryButton disabled={busy || !canKip} onClick={() => void withKip()}>
          <Sparkles className="h-4 w-4" /> {own ? 'Rework it with Kip' : 'Build it with Kip'}
        </PrimaryButton>
        <GhostButton disabled={busy} onClick={onDone}>
          Cancel
        </GhostButton>
        {reading && <span className="text-xs text-krypt-muted">Reading your files…</span>}
        {!byHand && (
          <button className="ml-auto flex items-center gap-1 text-xs text-krypt-muted hover:text-white" onClick={() => setByHand(true)}>
            Or write the rules yourself <ChevronDown className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {byHand && (
        <div className="space-y-3 border-t border-white/10 pt-4">
          <label className="block space-y-1 text-xs text-krypt-muted">
            How a video in this style is made
            <textarea className="input min-h-[150px] w-full text-sm leading-relaxed" maxLength={4000} placeholder="The kind of story, how it opens, what each part shows, the look, the length, how it ends." value={rules} onChange={(e) => setRules(e.target.value)} />
          </label>
          <PrimaryButton disabled={busy || reading || name.trim().length < 2 || rules.trim().length < 20} onClick={() => void save()}>
            <Check className="h-4 w-4" /> {own ? 'Save' : 'Make style'}
          </PrimaryButton>
          {(refs.length > 0 || docs.length > 0) && <p className="text-[11px] text-krypt-muted">The files above go with it: your AI watches the videos and reads the documents before making a reel in it.</p>}
        </div>
      )}
    </Card>
  );
}
