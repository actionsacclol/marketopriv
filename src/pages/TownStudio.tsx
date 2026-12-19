import { useMemo, useState } from 'react';
import { MessageCircle, RotateCcw, Save, X } from 'lucide-react';
import { BLOX_BEARDS, BLOX_BOTTOMS, BLOX_HAIR, BLOX_HATS, BLOX_SKINS, BLOX_TOPS } from '@shared/blox';
import { PRESETS, defaultsFor } from '@shared/presets';
import { TOWN_ITEMS, townAutoLook, type TownHero } from '@shared/town';
import { townRuleOf } from '@shared/townSeed';
import type { Fields } from '@shared/types';
import { Card, GhostButton, Page, PrimaryButton, Section } from '../components/ui';
import { ReelPlayer } from '../components/ReelPlayer';
import { setDraft } from '../lib/kipDraft';
import { useApp } from '../state/store';

// Town studio: the "In this town" style's own corner of Create. Each account gets a signature hero, the same narrator
// in every story so the channel becomes a series people follow (the hub puts them in every town reel's cast), a live
// 3D preview of them, the stories the account has already told, and a one-click ask for five new pitches.

type Age = 'kid' | 'adult' | 'tall';
interface Parts {
  age: Age;
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  hairColor: string;
  hat: string;
  hatColor: string;
  item: string;
  /** The look's other items (item=glasses+scarf): the Extra picker only shows the first. */
  items: string[];
  top: string;
  topColor: string;
  bottom: string;
  shoes: string;
  beard: string;
  /** Parts of the look this page does not edit (wear=, print= and the rest), written back as they were. */
  other: string[];
}

const COLORS = ['#E5484D', '#F97316', '#F5C518', '#3FB950', '#22B8A6', '#0EA5E9', '#3B82F6', '#A855F7', '#EC4899', '#F4F1EA', '#64748B', '#1F2937', '#111827', '#5B4636', '#B45309'];
const HAIR_COLORS = ['#15121C', '#2B1B10', '#4A2E1E', '#6B4423', '#A0522D', '#B9542A', '#C9A86A', '#E6CC85', '#F0E4C2', '#8A8378', '#D8D4CC', '#E0559A', '#3B82F6', '#8B5CF6'];
const SHOE_COLORS = ['#F4F4F2', '#1A1A1E', '#5A3A24', '#8A8F98', '#C0392B', '#1F3A6E', '#C9B79A'];
/** The tops that take a second colour. */
const TWO_TONE = ['jacket', 'vest', 'stripes'];

function parse(look: string): Parts {
  const p: Parts = { age: 'adult', skin: 'tan', shirt: '#E5484D', pants: '#1F2937', hair: 'short', hairColor: '#2B1B10', hat: 'none', hatColor: '#E5484D', item: '', items: [], top: 'long', topColor: '#1C1D22', bottom: 'pants', shoes: '', beard: 'none', other: [] };
  for (const raw of look.split(/[;\n]+/)) {
    const t = raw.trim().toLowerCase();
    const [k, v = ''] = t.split('=');
    if (t === 'kid' || t === 'size=kid') p.age = 'kid';
    else if (t === 'size=tall') p.age = 'tall';
    else if (t === 'size=adult') p.age = 'adult';
    else if (k === 'skin') p.skin = v;
    else if (k === 'shirt') p.shirt = v.toUpperCase();
    else if (k === 'pants') p.pants = v.toUpperCase();
    else if (k === 'hair') [p.hair, p.hairColor = p.hairColor] = v.split(':');
    else if (k === 'hat') [p.hat, p.hatColor = p.hatColor] = v.split(':');
    else if (k === 'item') [p.item = '', ...p.items] = v.split(/[+,\s]+/).filter(Boolean);
    else if (k === 'top') [p.top, p.topColor = p.topColor] = v.split(':');
    else if (k === 'bottom') p.bottom = v;
    else if (k === 'shoes') p.shoes = v.toUpperCase();
    else if (k === 'beard') p.beard = v;
    else if (t) p.other.push(raw.trim());
  }
  return p;
}

function lookOf(p: Parts): string {
  return [p.age === 'kid' ? 'kid' : p.age === 'tall' ? 'size=tall' : '', `skin=${p.skin}`, `shirt=${p.shirt}`, `pants=${p.pants}`, `hair=${p.hair}:${p.hairColor}`, p.hat !== 'none' ? `hat=${p.hat}:${p.hatColor}` : '', p.item ? `item=${[p.item, ...p.items.filter((x) => x !== p.item)].join('+')}` : '',
    `top=${p.top}${TWO_TONE.includes(p.top) ? `:${p.topColor.toUpperCase()}` : ''}`, p.bottom !== 'pants' ? `bottom=${p.bottom}` : '', p.shoes ? `shoes=${p.shoes}` : '', p.beard !== 'none' && p.age !== 'kid' ? `beard=${p.beard}` : '', ...p.other].filter(Boolean).join(';');
}

const TOWN = PRESETS.find((p) => p.id === 'town')!;

/** A short silent scene with the hero in it: the yard, a close look, the square with people. */
function previewFields(look: string, seed: string): Fields {
  return {
    ...defaultsFor(TOWN),
    cast: `me | ${look}\nfriend | ${townAutoLook('friend', seed)}`,
    cast_seed: seed,
    beats: [
      '3 | In this town, everybody waves at me the same way every single morning. | me:wave:happy |  |  |  | set=home shot=full',
      '3 | And I always wave back, because that is just how it works around here. | me:idle:smile |  |  |  | shot=mid',
      '3 | Today my best friend did not wave back at all, and nobody would say why. | me:idle:shock, friend:idle:flat |  |  |  | set=square shot=mid',
      '3 | So I went to find out what happened, before the whole town noticed. | me:walk:worried |  |  |  | shot=wide',
    ].join('\n'),
    captions: 'one',
    voiceover: false,
    bed: 'none',
    cta: '',
    cta_seconds: 0,
  };
}

function Swatches({ value, colors, onPick }: { value: string; colors: string[]; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {colors.map((c) => (
        <button key={c} title={c} onClick={() => onPick(c)} className={`h-6 w-6 rounded-md border ${value.toUpperCase() === c.toUpperCase() ? 'border-white ring-2 ring-krypt-purple' : 'border-white/15'}`} style={{ background: c }} />
      ))}
      <input type="color" value={value} onChange={(e) => onPick(e.target.value.toUpperCase())} className="h-6 w-8 cursor-pointer rounded border border-white/15 bg-transparent" title="Any colour" />
    </div>
  );
}

function Choice<T extends string>({ value, options, onPick, label }: { value: T; options: readonly T[]; onPick: (v: T) => void; label?: (v: T) => string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o} onClick={() => onPick(o)} className={`rounded-lg border px-2.5 py-1 text-xs capitalize transition ${value === o ? 'border-krypt-purple/60 bg-krypt-purple/20 text-white' : 'border-white/10 bg-white/5 text-white/70 hover:text-white'}`}>
          {label ? label(o) : o}
        </button>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[92px_1fr] items-center gap-3">
      <span className="text-xs font-semibold uppercase tracking-wider text-krypt-muted">{label}</span>
      {children}
    </div>
  );
}

export default function TownStudio() {
  const db = useApp((s) => s.db);
  const go = useApp((s) => s.go);
  const toast = useApp((s) => s.toast);
  const handles = useMemo(() => (db?.igAccounts ?? []).map((a) => a.handle), [db?.igAccounts]);
  const [handle, setHandle] = useState(() => db?.settings.handle || handles[0] || '');
  const saved: TownHero | undefined = db?.settings.townHeroes?.[handle];
  const [name, setName] = useState(saved?.name ?? '');
  const [parts, setParts] = useState<Parts>(() => parse(saved?.look ?? townAutoLook('me', handle)));
  const [shownFor, setShownFor] = useState(handle);
  // Switching account loads that account's hero (or its town's automatic face for "me").
  if (shownFor !== handle) {
    const h = db?.settings.townHeroes?.[handle];
    setShownFor(handle);
    setName(h?.name ?? '');
    setParts(parse(h?.look ?? townAutoLook('me', handle)));
  }
  const look = lookOf(parts);
  const set = <K extends keyof Parts>(k: K, v: Parts[K]): void => setParts((p) => ({ ...p, [k]: v }));
  // The preview only changes when the look does (a new fields object restarts the player).
  const fields = useMemo(() => previewFields(look, handle), [look, handle]);
  const told = useMemo(() => {
    const key = handle.replace(/^@/, '').toLowerCase();
    return (db?.reels ?? [])
      .filter((r) => r.preset === 'town' && String(r.fields.cast_seed ?? '').replace(/^@/, '').toLowerCase() === key)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12)
      .map((r) => ({ id: r.id, title: r.title, rule: townRuleOf(r.fields.beats) }));
  }, [db?.reels, handle]);

  if (!db) return null;
  const save = async (): Promise<void> => {
    const heroes = { ...(db.settings.townHeroes ?? {}), [handle]: { name: name.trim(), look } };
    await window.marketo.db.updateSettings({ townHeroes: heroes });
    toast('ok', `${name.trim() || 'The hero'} is now ${handle}'s narrator in every town story.`);
  };
  const clear = async (): Promise<void> => {
    const heroes = { ...(db.settings.townHeroes ?? {}) };
    delete heroes[handle];
    await window.marketo.db.updateSettings({ townHeroes: heroes });
    setParts(parse(townAutoLook('me', handle)));
    setName('');
    toast('ok', `${handle} has no fixed hero now: the AI writes the narrator's look.`);
  };
  const askPitches = (): void => {
    const who = name.trim() ? ` The narrator is ${name.trim()}.` : '';
    setDraft('kip-draft', `Give me 5 new "In this town" story pitches for ${handle}.${who} Each one: the rule in one sentence, what it runs into, the twist and the ending. Make nothing until I pick one.`);
    go('kip');
  };

  return (
    <Page title="Town studio" subtitle="The In this town style: give each account one main character people come back for, see them in the town, and ask for new stories.">
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Section title="Signature hero" description="The narrator of every town story on this account. The hub puts them in each story's cast, whatever the AI wrote, so viewers know them from video to video.">
            <Card className="space-y-4">
              {handles.length > 1 && (
                <Row label="Account">
                  <select value={handle} onChange={(e) => setHandle(e.target.value)} className="input max-w-xs py-1.5 font-mono text-xs">
                    {handles.map((h) => (
                      <option key={h} value={h} className="bg-krypt-panel">
                        {h}
                      </option>
                    ))}
                  </select>
                </Row>
              )}
              <Row label="Name">
                <input value={name} onChange={(e) => setName(e.target.value.slice(0, 24))} placeholder="Milo" className="input max-w-xs py-1.5 text-sm" />
              </Row>
              <Row label="Age">
                <Choice value={parts.age} options={['kid', 'adult', 'tall'] as const} onPick={(v) => set('age', v)} label={(v) => (v === 'tall' ? 'tall adult' : v)} />
              </Row>
              <Row label="Skin">
                <div className="flex gap-1.5">
                  {Object.entries(BLOX_SKINS).map(([k, c]) => (
                    <button key={k} title={k} onClick={() => set('skin', k)} className={`h-7 w-7 rounded-full border ${parts.skin === k ? 'border-white ring-2 ring-krypt-purple' : 'border-white/15'}`} style={{ background: c }} />
                  ))}
                </div>
              </Row>
              <Row label="Shirt">
                <Swatches value={parts.shirt} colors={COLORS} onPick={(c) => set('shirt', c)} />
              </Row>
              <Row label="Top">
                <div className="space-y-2">
                  <Choice value={parts.top} options={BLOX_TOPS} onPick={(v) => set('top', v)} label={(v) => (v === 'long' ? 'long sleeves' : v === 'tee' ? 'T-shirt' : v)} />
                  {TWO_TONE.includes(parts.top) && <Swatches value={parts.topColor} colors={COLORS} onPick={(c) => set('topColor', c)} />}
                </div>
              </Row>
              <Row label="Pants">
                <div className="space-y-2">
                  <Choice value={parts.bottom} options={BLOX_BOTTOMS} onPick={(v) => set('bottom', v)} />
                  <Swatches value={parts.pants} colors={COLORS} onPick={(c) => set('pants', c)} />
                </div>
              </Row>
              <Row label="Shoes">
                <Swatches value={parts.shoes || '#1A1A1E'} colors={SHOE_COLORS} onPick={(c) => set('shoes', c)} />
              </Row>
              <Row label="Hair">
                <div className="space-y-2">
                  <Choice value={parts.hair} options={BLOX_HAIR} onPick={(v) => set('hair', v)} />
                  {parts.hair !== 'none' && <Swatches value={parts.hairColor} colors={HAIR_COLORS} onPick={(c) => set('hairColor', c)} />}
                </div>
              </Row>
              {parts.age !== 'kid' && (
                <Row label="Beard">
                  <Choice value={parts.beard} options={BLOX_BEARDS} onPick={(v) => set('beard', v)} />
                </Row>
              )}
              <Row label="Hat">
                <div className="space-y-2">
                  <Choice value={parts.hat} options={BLOX_HATS} onPick={(v) => set('hat', v)} />
                  {parts.hat !== 'none' && <Swatches value={parts.hatColor} colors={COLORS} onPick={(c) => set('hatColor', c)} />}
                </div>
              </Row>
              <Row label="Extra">
                <Choice value={parts.item || 'none'} options={['none', ...TOWN_ITEMS.filter((i) => !['crown', 'dome', 'hood', 'sash', 'mailbag'].includes(i))]} onPick={(v) => setParts((p) => (v === 'none' ? { ...p, item: '', items: [] } : { ...p, item: v }))} />
              </Row>
              <div className="flex flex-wrap gap-2 pt-1">
                <PrimaryButton onClick={() => void save()}>
                  <Save className="h-4 w-4" /> Save hero
                </PrimaryButton>
                {saved && (
                  <GhostButton onClick={() => void clear()}>
                    <RotateCcw className="h-4 w-4" /> No fixed hero
                  </GhostButton>
                )}
              </div>
              {saved && lookOf(parse(saved.look)) !== look && <p className="text-xs text-amber-300">Not saved yet: stories still use the saved look.</p>}
            </Card>
          </Section>

          <Section title="Next story" description="Kip asks your AI for five new stories from the hub's story dealer, each different from what this account has told. Pick one and only that one is made.">
            <Card className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 text-sm text-white/80">Five pitches for {handle || 'this account'}: the rule, what it runs into, the twist, the ending.</p>
              <PrimaryButton onClick={askPitches} disabled={!handle}>
                <MessageCircle className="h-4 w-4" /> Ask Kip for 5 pitches
              </PrimaryButton>
            </Card>
          </Section>

          <Section title="Regulars" description="Recurring characters: the few people this account's town and 2.5D stories keep coming back to. The AI makes them the first time and puts them in stories by name; the hub draws them the same every time.">
            <Card>
              {(db.settings.regulars?.[handle] ?? []).length ? (
                <ul className="space-y-1.5 text-sm">
                  {(db.settings.regulars?.[handle] ?? []).map((r) => (
                    <li key={r.name} className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-white/80" title={r.look}>
                        <span className="font-semibold text-white">{r.name}</span> · {r.about || 'no note'}
                      </span>
                      <button
                        className="rounded p-1 text-krypt-muted hover:bg-white/10 hover:text-white"
                        title={`Remove ${r.name}`}
                        onClick={async () => {
                          const all = { ...(db.settings.regulars ?? {}) };
                          all[handle] = (all[handle] ?? []).filter((x) => x.name !== r.name);
                          await window.marketo.db.updateSettings({ regulars: all });
                          toast('ok', `${r.name} is no longer one of ${handle}'s regulars.`);
                        }}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-krypt-muted">None yet for {handle || 'this account'}: the AI makes 2-3 before its first town or 2.5D story.</p>
              )}
            </Card>
          </Section>

          <Section title="Stories told" description="The rules this account's town has had, newest first. The dealer never repeats them.">
            <Card>
              {told.length ? (
                <ol className="space-y-1.5 text-sm">
                  {told.map((s) => (
                    <li key={s.id} className="flex gap-2">
                      <button onClick={() => useApp.getState().go('studio')} className="min-w-0 flex-1 truncate text-left text-white/80 hover:text-white" title={s.title}>
                        {s.rule || s.title}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-krypt-muted">No town stories for {handle || 'this account'} yet.</p>
              )}
            </Card>
          </Section>
        </div>

        <div className="xl:sticky xl:top-4 xl:self-start">
          <div className="mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl border border-white/10">
            <ReelPlayer preset="town" fields={fields} />
          </div>
          <p className="mt-2 text-center text-xs text-krypt-muted">Silent preview: the hero in the town of {handle || 'this account'}.</p>
        </div>
      </div>
    </Page>
  );
}
