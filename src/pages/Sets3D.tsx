import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Box, Copy, Download, Home, Mountain, Package, Plus, Save, Sparkles, Trash2, Trees, Upload, X } from 'lucide-react';
import { SCENE_KITS, SCENE_LIGHTS, setIdOf, type Kit, type SceneLight, type SetDef, type SetItem } from '@shared/scene';
import { BUILTIN_SETS } from '../render/scene3d/sets';
import { kitPieces, loadKit, loadSetPreview, previewSet, type PreviewShot } from '../render/scene3d/preview';
import { Card, GhostButton, Page, PrimaryButton, Section } from '../components/ui';
import { useApp } from '../state/store';
import { cls } from '../lib/format';

// Create > 3D sets: the places the 3D scene style tells its stories in. The built-in sets can be looked at and copied;
// a copy (or a new set) is the user's own to change: houses built from a few numbers, pieces from the kits, nature
// scattered over an area, their own .glb models, and the marks where people stand. Saved sets work in every 3D scene
// reel (set=<id>), the AI is told about them, and "Save as style" makes a channel style that tells its stories there.

const SHOTS: Array<{ id: PreviewShot; label: string }> = [
  { id: 'wide', label: 'Wide' },
  { id: 'full', label: 'People' },
  { id: 'low', label: 'Low' },
  { id: 'high', label: 'High' },
  { id: 'top', label: 'From above' },
];
const OUTFITS = ['plain', 'peasant', 'ranger'] as const;

const blank = (name: string): SetDef => ({
  id: setIdOf(name),
  name,
  light: 'day',
  skyYaw: 0,
  ground: { color: '#6F8F4A', size: 220 },
  items: [],
  marks: { a: [0, 0.5, 0], b: [1.5, 0, -30], c: [-1.5, 0, 30] },
  center: [0, 0],
  wide: 14,
  own: true,
});

function Num({ label, value, onChange, step = 0.5, min, max }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number }) {
  return (
    <label className="flex min-w-0 flex-col gap-0.5 text-[10px] uppercase tracking-wide text-krypt-muted">
      {label}
      <input type="number" className="input w-full px-2 py-1 text-xs" value={Number.isFinite(value) ? value : 0} step={step} min={min} max={max} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-3 gap-2">{children}</div>;
}

function ItemEditor({ item, onChange, onDelete, pieces }: { item: SetItem; onChange: (it: SetItem) => void; onDelete: () => void; pieces: (k: Kit) => string[] }) {
  const head = (icon: ReactNode, title: string): ReactNode => (
    <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-white">
      {icon}
      <span className="flex-1 truncate">{title}</span>
      <button aria-label="Remove" onClick={onDelete} className="rounded p-1 text-krypt-muted hover:bg-white/10 hover:text-white">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
  if (item.k === 'house') {
    return (
      <Card className="!p-3">
        {head(<Home className="h-3.5 w-3.5" />, `House ${item.w}x${item.d} m`)}
        <Row>
          <Num label="x" value={item.at[0]} onChange={(v) => onChange({ ...item, at: [v, item.at[1]] })} />
          <Num label="z" value={item.at[1]} onChange={(v) => onChange({ ...item, at: [item.at[0], v] })} />
          <Num label="turn" value={item.rot ?? 0} step={15} onChange={(v) => onChange({ ...item, rot: v })} />
          <Num label="width" value={item.w} step={2} min={4} max={8} onChange={(v) => onChange({ ...item, w: v })} />
          <Num label="depth" value={item.d} step={2} min={4} max={14} onChange={(v) => onChange({ ...item, d: v })} />
          <Num label="floors" value={item.floors ?? 1} step={1} min={1} max={2} onChange={(v) => onChange({ ...item, floors: v >= 2 ? 2 : 1 })} />
        </Row>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-white/80">
          <select className="input px-2 py-1 text-xs" value={item.wall ?? 'plaster'} onChange={(e) => onChange({ ...item, wall: e.target.value as 'plaster' | 'brick' | 'mixed' })}>
            <option value="plaster">Plaster</option>
            <option value="brick">Brick</option>
            <option value="mixed">Brick below</option>
          </select>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={!!item.shutters} onChange={(e) => onChange({ ...item, shutters: e.target.checked })} /> Shutters
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={!!item.chimney} onChange={(e) => onChange({ ...item, chimney: e.target.checked })} /> Chimney
          </label>
        </div>
      </Card>
    );
  }
  if (item.k === 'piece') {
    const names = pieces(item.kit);
    return (
      <Card className="!p-3">
        {head(<Package className="h-3.5 w-3.5" />, item.piece)}
        <div className="mb-2 grid grid-cols-[90px_1fr] gap-2">
          <select className="input px-2 py-1 text-xs" value={item.kit} onChange={(e) => onChange({ ...item, kit: e.target.value as Kit })}>
            {SCENE_KITS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <select className="input px-2 py-1 text-xs" value={item.piece} onChange={(e) => onChange({ ...item, piece: e.target.value })}>
            {!names.includes(item.piece) && <option value={item.piece}>{item.piece}</option>}
            {names.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <Row>
          <Num label="x" value={item.at[0]} onChange={(v) => onChange({ ...item, at: [v, item.at[1], item.at[2]] })} />
          <Num label="z" value={item.at[2]} onChange={(v) => onChange({ ...item, at: [item.at[0], item.at[1], v] })} />
          <Num label="height" value={item.at[1]} step={0.1} onChange={(v) => onChange({ ...item, at: [item.at[0], v, item.at[2]] })} />
          <Num label="turn" value={item.rot ?? 0} step={15} onChange={(v) => onChange({ ...item, rot: v })} />
          <Num label="size" value={item.scale ?? 1} step={0.1} min={0.05} onChange={(v) => onChange({ ...item, scale: v })} />
        </Row>
      </Card>
    );
  }
  if (item.k === 'model') {
    return (
      <Card className="!p-3">
        {head(<Box className="h-3.5 w-3.5" />, item.file.split(/[\\/]/).pop() ?? 'Model')}
        <Row>
          <Num label="x" value={item.at[0]} onChange={(v) => onChange({ ...item, at: [v, item.at[1], item.at[2]] })} />
          <Num label="z" value={item.at[2]} onChange={(v) => onChange({ ...item, at: [item.at[0], item.at[1], v] })} />
          <Num label="height" value={item.at[1]} step={0.1} onChange={(v) => onChange({ ...item, at: [item.at[0], v, item.at[2]] })} />
          <Num label="turn" value={item.rot ?? 0} step={15} onChange={(v) => onChange({ ...item, rot: v })} />
          <Num label="size" value={item.scale ?? 1} step={0.1} min={0.01} onChange={(v) => onChange({ ...item, scale: v })} />
        </Row>
      </Card>
    );
  }
  const names = pieces(item.kit);
  return (
    <Card className="!p-3">
      {head(<Trees className="h-3.5 w-3.5" />, `Scatter: ${item.pieces.join(', ')}`)}
      <div className="mb-2 grid grid-cols-[90px_1fr] gap-2">
        <select className="input px-2 py-1 text-xs" value={item.kit} onChange={(e) => onChange({ ...item, kit: e.target.value as Kit, pieces: [] })}>
          {SCENE_KITS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <select
          className="input px-2 py-1 text-xs"
          value=""
          onChange={(e) => e.target.value && !item.pieces.includes(e.target.value) && onChange({ ...item, pieces: [...item.pieces, e.target.value] })}
        >
          <option value="">Add a piece to the mix...</option>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {item.pieces.map((p) => (
          <button key={p} onClick={() => onChange({ ...item, pieces: item.pieces.filter((x) => x !== p) })} className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-white/70 hover:bg-white/10">
            {p} ×
          </button>
        ))}
      </div>
      <Row>
        <Num label="how many" value={item.n} step={5} min={1} max={300} onChange={(v) => onChange({ ...item, n: v })} />
        <Num label="smallest" value={item.scale?.[0] ?? 0.8} step={0.1} onChange={(v) => onChange({ ...item, scale: [v, item.scale?.[1] ?? 1.2] })} />
        <Num label="biggest" value={item.scale?.[1] ?? 1.2} step={0.1} onChange={(v) => onChange({ ...item, scale: [item.scale?.[0] ?? 0.8, v] })} />
        <Num label="from x" value={item.area[0]} step={2} onChange={(v) => onChange({ ...item, area: [v, item.area[1], item.area[2], item.area[3]] })} />
        <Num label="to x" value={item.area[2]} step={2} onChange={(v) => onChange({ ...item, area: [item.area[0], item.area[1], v, item.area[3]] })} />
        <Num label="mix" value={item.seed ?? 0} step={1} onChange={(v) => onChange({ ...item, seed: v })} />
        <Num label="from z" value={item.area[1]} step={2} onChange={(v) => onChange({ ...item, area: [item.area[0], v, item.area[2], item.area[3]] })} />
        <Num label="to z" value={item.area[3]} step={2} onChange={(v) => onChange({ ...item, area: [item.area[0], item.area[1], item.area[2], v] })} />
        <Num label="keep clear (m)" value={item.clear?.[2] ?? 0} step={1} min={0} onChange={(v) => onChange({ ...item, clear: v > 0 ? [0, 0, v] : undefined })} />
      </Row>
    </Card>
  );
}

export default function Sets3D() {
  const toast = useApp((s) => s.toast);
  const own = useApp((s) => s.db?.sceneSets) ?? [];
  const [pick, setPick] = useState<string>('village');
  const [draft, setDraft] = useState<SetDef | null>(null);
  const [dirty, setDirty] = useState(false);
  const [shot, setShot] = useState<PreviewShot>('wide');
  const [turn, setTurn] = useState(0);
  const [light, setLight] = useState<SceneLight | ''>('');
  const [loading, setLoading] = useState(false);
  const [kitsReady, setKitsReady] = useState(0);
  const [styleNote, setStyleNote] = useState('');
  const [asStyle, setAsStyle] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  const all: SetDef[] = useMemo(() => [...Object.values(BUILTIN_SETS), ...own], [own]);
  const shown: SetDef | null = draft ?? all.find((s) => s.id === pick) ?? null;
  const editing = !!draft;
  const lit: SceneLight = (light || shown?.light || 'day') as SceneLight;

  useEffect(() => {
    void Promise.all(SCENE_KITS.map(loadKit)).then(() => setKitsReady((n) => n + 1));
  }, []);
  const pieces = (k: Kit): string[] => (kitsReady ? kitPieces(k) : []);

  // Redraw the preview a moment after the last change.
  useEffect(() => {
    if (!shown) return;
    let gone = false;
    const id = window.setTimeout(() => {
      setLoading(true);
      void loadSetPreview(shown, lit).then(() => {
        if (gone) return;
        const out = previewSet(shown, { shot, turn, light: lit });
        const c = canvas.current;
        if (out && c) c.getContext('2d')!.drawImage(out, 0, 0, c.width, c.height);
        setLoading(false);
      });
    }, 120);
    return () => {
      gone = true;
      window.clearTimeout(id);
    };
  }, [shown, shot, turn, lit]);

  const change = (next: SetDef): void => {
    setDraft(next);
    setDirty(true);
  };
  const choose = (id: string): void => {
    if (dirty && !window.confirm('Leave this set without saving the changes?')) return;
    setDraft(null);
    setDirty(false);
    setPick(id);
    setLight('');
  };
  const openOwn = (s: SetDef): void => {
    if (dirty && !window.confirm('Leave this set without saving the changes?')) return;
    setPick(s.id);
    setLight('');
    setDraft(structuredClone(s));
    setDirty(false);
  };
  const copyOf = (src: SetDef): void => {
    let name = `My ${src.name.toLowerCase()}`;
    for (let k = 2; all.some((s) => s.id === setIdOf(name)); k++) name = `My ${src.name.toLowerCase()} ${k}`;
    setDraft({ ...structuredClone(src), id: setIdOf(name), name, own: true });
    setDirty(true);
  };
  const newSet = (): void => {
    if (dirty && !window.confirm('Leave this set without saving the changes?')) return;
    let name = 'My set';
    for (let k = 2; all.some((s) => s.id === setIdOf(name)); k++) name = `My set ${k}`;
    setDraft(blank(name));
    setDirty(true);
  };
  const save = async (): Promise<void> => {
    if (!draft) return;
    const def = { ...draft, id: own.some((s) => s.id === draft.id) ? draft.id : setIdOf(draft.name) };
    const r = await window.marketo.db.saveSceneSet(def);
    if (!r.ok) return toast('error', r.message ?? 'Could not save the set.');
    setDirty(false);
    setPick(def.id);
    setDraft(structuredClone(def));
    toast('ok', `Saved. Reels use it with set=${def.id}.`);
  };
  const remove = async (s: SetDef): Promise<void> => {
    if (!window.confirm(`Delete the set "${s.name}"? Reels that used it will show the village instead.`)) return;
    const r = await window.marketo.db.deleteSceneSet(s.id);
    if (!r.ok) return toast('error', r.message ?? 'Could not delete the set.');
    setDraft(null);
    setDirty(false);
    setPick('village');
  };
  const exportSet = (s: SetDef): void => {
    const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${s.id}.set.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importSet = (): void => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      void f.text().then((text) => {
        try {
          const raw = JSON.parse(text) as SetDef;
          // Models are files on the sender's computer: they do not come along.
          const items = (raw.items ?? []).filter((it) => it.k !== 'model');
          setDraft({ ...raw, items, own: true });
          setDirty(true);
          if (items.length < (raw.items ?? []).length) toast('warn', 'Its own model files stay on the computer it was made on: add yours again.');
        } catch {
          toast('error', 'That file is not a set.');
        }
      });
    };
    input.click();
  };
  const saveAsStyle = async (): Promise<void> => {
    if (!draft || dirty) return toast('warn', 'Save the set first.');
    const rules = `Make every video with the 3D scene style (create_reel format scene-story, preset scene) set in "${draft.name}": set=${draft.id} on the first row and on every row there (it is one of the user's own sets; its marks are ${Object.keys(draft.marks).join(', ')}), light=${draft.light} unless the story turns. ${styleNote.trim()}`.trim();
    const r = await window.marketo.db.saveStyle({ name: draft.name, about: `3D scene stories set in ${draft.name}.${styleNote.trim() ? ` ${styleNote.trim()}` : ''}`.slice(0, 240), rules, base: 'scene' });
    if (!r.ok) return toast('error', r.message ?? 'Could not save the style.');
    setAsStyle(false);
    setStyleNote('');
    toast('ok', 'Saved as a style: switch it on for an account on the Styles page.');
  };
  const addModel = async (): Promise<void> => {
    if (!draft) return;
    const file = await window.marketo.app.pickFile('model');
    if (!file) return;
    change({ ...draft, items: [...draft.items, { k: 'model', file, at: [draft.center[0] + 3, 0, draft.center[1] - 3], rot: 0, scale: 1 }] });
  };
  const add = (it: SetItem): void => {
    if (draft) change({ ...draft, items: [...draft.items, it] });
  };
  const [cx, cz] = shown?.center ?? [0, 0];

  return (
    <Page title="3D sets" subtitle="The places 3D scene reels happen in. Copy a built-in set or start a new one, build it from houses, props, nature and your own models, and save it: every 3D scene reel can use it, and Save as style turns it into a channel style.">
      <div className="grid gap-5 xl:grid-cols-[220px_minmax(300px,380px)_1fr]">
        <div className="flex flex-col gap-2">
          <div className="text-[11px] uppercase tracking-wide text-krypt-muted">Built in</div>
          {Object.values(BUILTIN_SETS).map((s) => (
            <button key={s.id} onClick={() => choose(s.id)} className={cls('rounded-xl border px-3 py-2 text-left text-sm', !draft && pick === s.id ? 'border-krypt-accent/60 bg-white/10 text-white' : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/5')}>
              <div className="font-medium">{s.name}</div>
              <div className="text-[11px] text-krypt-muted">set={s.id}</div>
            </button>
          ))}
          <div className="mt-3 text-[11px] uppercase tracking-wide text-krypt-muted">Yours</div>
          {!own.length && <div className="text-xs text-krypt-muted">None yet. Copy a built-in set or start a new one.</div>}
          {own.map((s) => (
            <button key={s.id} onClick={() => openOwn(s)} className={cls('rounded-xl border px-3 py-2 text-left text-sm', draft?.id === s.id ? 'border-krypt-accent/60 bg-white/10 text-white' : 'border-white/10 bg-white/[0.03] text-white/80 hover:bg-white/5')}>
              <div className="font-medium">{s.name}</div>
              <div className="text-[11px] text-krypt-muted">set={s.id}</div>
            </button>
          ))}
          <div className="mt-2 flex flex-wrap gap-2">
            <GhostButton small onClick={newSet}>
              <Plus className="h-3.5 w-3.5" /> New
            </GhostButton>
            <GhostButton small onClick={importSet}>
              <Upload className="h-3.5 w-3.5" /> Import
            </GhostButton>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black">
            <canvas ref={canvas} width={540} height={960} className="block aspect-[9/16] w-full" />
            {loading && <div className="absolute left-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white/80">Loading...</div>}
          </div>
          <div className="flex flex-wrap gap-1">
            {SHOTS.map((s) => (
              <button key={s.id} onClick={() => setShot(s.id)} className={cls('rounded-full px-3 py-1 text-xs', shot === s.id ? 'bg-white/15 text-white' : 'bg-white/5 text-white/60 hover:bg-white/10')}>
                {s.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs text-krypt-muted">
            Walk around
            <input type="range" min={-180} max={180} step={5} value={turn} onChange={(e) => setTurn(Number(e.target.value))} className="flex-1" />
          </label>
          <div className="flex flex-wrap gap-1">
            {SCENE_LIGHTS.map((l) => (
              <button key={l} onClick={() => setLight(l === shown?.light ? '' : l)} className={cls('rounded-full px-3 py-1 text-xs capitalize', lit === l ? 'bg-white/15 text-white' : 'bg-white/5 text-white/60 hover:bg-white/10')}>
                {l}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-krypt-muted">The people stand on the set's first three marks. Light here only changes the preview; a reel picks its own with light=.</p>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {!editing && shown && (
            <Section title={shown.name} description={`Reels use it with set=${shown.id}. A built-in set cannot be changed: copy it to make your own version.`}>
              <PrimaryButton onClick={() => copyOf(shown)}>
                <Copy className="h-4 w-4" /> Copy to edit
              </PrimaryButton>
            </Section>
          )}
          {editing && draft && (
            <>
              <Section
                title={draft.name || 'Untitled set'}
                description={`set=${own.some((s) => s.id === draft.id) ? draft.id : setIdOf(draft.name)}${dirty ? ' · not saved' : ''}`}
                actions={
                  <div className="flex flex-wrap gap-2">
                    <PrimaryButton disabled={!dirty} onClick={() => void save()}>
                      <Save className="h-4 w-4" /> Save
                    </PrimaryButton>
                    <GhostButton disabled={dirty || !own.some((s) => s.id === draft.id)} onClick={() => setAsStyle((v) => !v)}>
                      <Sparkles className="h-4 w-4" /> Save as style
                    </GhostButton>
                    <GhostButton onClick={() => exportSet(draft)}>
                      <Download className="h-4 w-4" /> Export
                    </GhostButton>
                    {own.some((s) => s.id === draft.id) && (
                      <GhostButton destructive onClick={() => void remove(draft)}>
                        <Trash2 className="h-4 w-4" />
                      </GhostButton>
                    )}
                  </div>
                }
              >
                {asStyle && (
                  <Card className="mb-3 !p-3">
                    <div className="mb-2 text-xs text-white/80">A channel style that tells 3D scene stories in this set. What kind of stories fit it? (optional)</div>
                    <textarea className="input mb-2 min-h-[70px] w-full text-xs" maxLength={1500} placeholder="e.g. Funny stories about a baker who keeps losing things in the market." value={styleNote} onChange={(e) => setStyleNote(e.target.value)} />
                    <PrimaryButton onClick={() => void saveAsStyle()}>
                      <Sparkles className="h-4 w-4" /> Make the style
                    </PrimaryButton>
                  </Card>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs text-krypt-muted">
                    Name
                    <input className="input text-sm" maxLength={40} value={draft.name} onChange={(e) => change({ ...draft, name: e.target.value, ...(own.some((s) => s.id === draft.id) ? {} : { id: setIdOf(e.target.value) }) })} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-krypt-muted">
                    Light it starts in
                    <select className="input text-sm capitalize" value={draft.light} onChange={(e) => change({ ...draft, light: e.target.value as SceneLight })}>
                      {SCENE_LIGHTS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-krypt-muted">
                    Ground colour
                    <input type="color" className="h-9 w-full cursor-pointer rounded-lg border border-white/10 bg-transparent" value={draft.ground.color} onChange={(e) => change({ ...draft, ground: { ...draft.ground, color: e.target.value } })} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-krypt-muted">
                    Ground
                    <select className="input text-sm" value={draft.ground.tile?.piece ?? ''} onChange={(e) => change({ ...draft, ground: { ...draft.ground, tile: e.target.value ? { kit: 'village', piece: e.target.value, size: 2 } : undefined } })}>
                      <option value="">Plain colour</option>
                      {pieces('village')
                        .filter((n) => n.startsWith('Floor_'))
                        .map((n) => (
                          <option key={n} value={n}>
                            {n.replace('Floor_', '')}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-krypt-muted">
                    Made-up people wear
                    <select className="input text-sm" value={draft.outfit ?? 'plain'} onChange={(e) => change({ ...draft, outfit: e.target.value as (typeof OUTFITS)[number] })}>
                      {OUTFITS.map((o) => (
                        <option key={o} value={o}>
                          {o === 'plain' ? 'Everyday clothes' : o === 'peasant' ? 'Village clothes' : 'Ranger cloaks'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <Num label="sun from (°)" value={draft.skyYaw ?? 0} step={15} onChange={(v) => change({ ...draft, skyYaw: v })} />
                    <Num label="wide shot back (m)" value={draft.wide} step={1} min={4} max={60} onChange={(v) => change({ ...draft, wide: v })} />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-white/80">
                    <input type="checkbox" checked={!!draft.studio} onChange={(e) => change({ ...draft, studio: e.target.checked, ...(e.target.checked ? { cyc: draft.ground.color } : { cyc: undefined }) })} />
                    Photo studio (soft light, a plain backdrop, no sky)
                  </label>
                </div>
              </Section>

              <Section title="Where people stand" description="a is the main character's mark. x goes right, z comes towards the camera; facing 0 looks at the camera.">
                <div className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(draft.marks).map(([k, m]) => (
                    <Card key={k} className="!p-3">
                      <div className="mb-1 text-xs font-semibold text-white">Mark {k}</div>
                      <Row>
                        <Num label="x" value={m[0]} onChange={(v) => change({ ...draft, marks: { ...draft.marks, [k]: [v, m[1], m[2]] } })} />
                        <Num label="z" value={m[1]} onChange={(v) => change({ ...draft, marks: { ...draft.marks, [k]: [m[0], v, m[2]] } })} />
                        <Num label="facing" value={m[2]} step={15} onChange={(v) => change({ ...draft, marks: { ...draft.marks, [k]: [m[0], m[1], v] } })} />
                      </Row>
                    </Card>
                  ))}
                </div>
                {Object.keys(draft.marks).length < 6 && (
                  <GhostButton small className="mt-2" onClick={() => change({ ...draft, marks: { ...draft.marks, ['abcdef'[Object.keys(draft.marks).length]]: [cx + 2.5, cz - 2, 0] } })}>
                    <Plus className="h-3.5 w-3.5" /> Add a mark
                  </GhostButton>
                )}
                <div className="mt-2">
                  <Row>
                    <Num label="middle x" value={draft.center[0]} onChange={(v) => change({ ...draft, center: [v, draft.center[1]] })} />
                    <Num label="middle z" value={draft.center[1]} onChange={(v) => change({ ...draft, center: [draft.center[0], v] })} />
                  </Row>
                </div>
              </Section>

              <Section title="What is in it" description="Everything is placed in metres from the middle. The camera looks from the front (+z) towards the back, so build the backdrop behind (negative z).">
                <div className="mb-3 flex flex-wrap gap-2">
                  <GhostButton small onClick={() => add({ k: 'house', at: [cx, cz - 10], w: 6, d: 6, floors: 2, wall: 'mixed', shutters: true })}>
                    <Home className="h-3.5 w-3.5" /> House
                  </GhostButton>
                  <GhostButton small onClick={() => add({ k: 'piece', kit: 'props', piece: 'Barrel', at: [cx + 2, 0, cz - 2], rot: 0, scale: 1 })}>
                    <Package className="h-3.5 w-3.5" /> Prop
                  </GhostButton>
                  <GhostButton small onClick={() => add({ k: 'scatter', kit: 'nature', pieces: ['CommonTree_1', 'CommonTree_2', 'Pine_1'], area: [cx - 40, cz - 45, cx + 40, cz - 15], n: 25, seed: draft.items.length * 7, scale: [0.9, 1.3] })}>
                    <Trees className="h-3.5 w-3.5" /> Trees
                  </GhostButton>
                  <GhostButton small onClick={() => add({ k: 'scatter', kit: 'nature', pieces: ['Grass_Common_Short', 'Grass_Wispy_Short', 'Bush_Common'], area: [cx - 25, cz - 20, cx + 25, cz + 20], n: 80, seed: draft.items.length * 7, scale: [0.35, 0.6], clear: [0, 0, 4] })}>
                    <Mountain className="h-3.5 w-3.5" /> Grass and bushes
                  </GhostButton>
                  <GhostButton small onClick={() => void addModel()}>
                    <Box className="h-3.5 w-3.5" /> Your own model (.glb)
                  </GhostButton>
                </div>
                {!draft.items.length && <div className="text-xs text-krypt-muted">Nothing yet: add a house, a prop or some trees.</div>}
                <div className="grid gap-2 2xl:grid-cols-2">
                  {draft.items.map((it, i) => (
                    <ItemEditor
                      key={i}
                      item={it}
                      pieces={pieces}
                      onChange={(next) => change({ ...draft, items: draft.items.map((x, k) => (k === i ? next : x)) })}
                      onDelete={() => change({ ...draft, items: draft.items.filter((_, k) => k !== i) })}
                    />
                  ))}
                </div>
              </Section>
            </>
          )}
        </div>
      </div>
    </Page>
  );
}
