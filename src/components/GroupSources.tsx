import { useState } from 'react';
import { ArrowRight, Plus, X } from 'lucide-react';
import type { DcKind, DcSource } from '@shared/types';
import { DC_KINDS, DC_KIND_IDS } from '@shared/discord';
import { stylesOf } from '@shared/styles';
import { localDate } from '@shared/warmup';
import { Card, GhostButton, PrimaryButton } from './ui';
import { useApp } from '../state/store';

// Your Discord group (Setup): the channels of the user's own group that videos are made from. Each run reads what is
// new in them and makes a "group" style reel that ends on the group (shared/styles.ts, electron/mcp/tools.ts groupNote).
// A channel's kind sets how long a post stays usable and how much of it a video shows; both are the user's to change.

const CHANNEL_LINK = /channels\/\d{5,}\/\d{3,}/;

function Row({ s, reader }: { s: DcSource; reader: string }) {
  const toast = useApp((x) => x.toast);
  const kind = s.kind ?? 'other';
  const [hours, setHours] = useState(s.fresh ? String(s.fresh) : '');
  const [note, setNote] = useState(s.use ?? '');
  const link = `https://discord.com/channels/${s.guild}/${s.channel}`;
  const save = async (patch: { kind?: DcKind; fresh?: number | null; free?: 'one' | 'all' | null; use?: string }): Promise<void> => {
    const r = await window.marketo.db.saveDcSource({ account: s.account, link, ...patch });
    if (!r.ok) toast('error', r.message ?? 'Could not save.');
  };
  const saveHours = (): void => {
    const n = Number(hours);
    if (hours.trim() && !(n > 0)) return setHours(s.fresh ? String(s.fresh) : '');
    if ((hours.trim() ? n : undefined) !== s.fresh) void save({ fresh: hours.trim() ? n : null });
  };
  return (
    <div data-group-source={s.channel} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white">#{s.name || `channel …${s.channel.slice(-4)}`}</div>
          <div className="truncate text-[11px] text-krypt-muted">
            {s.server ? `${s.server} · ` : ''}read by {reader} · {s.lastReadAt ? `last read ${localDate(s.lastReadAt)}` : 'not read yet: the next run reads it'}
          </div>
        </div>
        <GhostButton small destructive onClick={() => void window.marketo.db.removeDcSource(s.account, s.guild, s.channel)}>
          <X className="h-3.5 w-3.5" /> Remove
        </GhostButton>
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <div>
          <label className="label">What it holds</label>
          <select className="input py-2 text-xs" value={kind} onChange={(e) => void save({ kind: e.target.value as DcKind })}>
            {DC_KIND_IDS.map((k) => (
              <option key={k} value={k}>
                {DC_KINDS[k].label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">A post is usable for (hours)</label>
          <input className="input py-2 text-xs" inputMode="decimal" placeholder={String(DC_KINDS[kind].fresh)} value={hours} onChange={(e) => setHours(e.target.value)} onBlur={saveHours} />
        </div>
        <div>
          <label className="label">A video shows</label>
          <select className="input py-2 text-xs" value={s.free ?? DC_KINDS[kind].free} onChange={(e) => void save({ free: e.target.value as 'one' | 'all' })}>
            <option value="one">One item, the rest stays in the group</option>
            <option value="all">The whole post</option>
          </select>
        </div>
      </div>
      <div className="mt-2">
        <label className="label">Anything your AI should know about it (optional)</label>
        <input className="input py-2 text-xs" placeholder="e.g. NBA only, skip parlays, always name the capper" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note.trim() !== (s.use ?? '') && void save({ use: note.trim() })} />
      </div>
    </div>
  );
}

export function GroupSources() {
  const db = useApp((s) => s.db);
  const toast = useApp((s) => s.toast);
  const go = useApp((s) => s.go);
  const [link, setLink] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DcKind>('picks');
  const [picked, setPicked] = useState('');
  const [busy, setBusy] = useState(false);
  if (!db) return null;
  const accounts = db.igAccounts;
  const sources = db.dcSources ?? [];
  // The account that reads Discord: the one already reading, else one with Discord on, else the first.
  const reader = accounts.find((a) => a.id === picked) ?? accounts.find((a) => sources.some((s) => s.account === a.id)) ?? accounts.find((a) => a.discord?.enabled) ?? accounts[0];
  const handleOf = (id: string): string => accounts.find((a) => a.id === id)?.handle ?? 'an account that was removed';
  const styleOff = sources.length > 0 && accounts.length > 0 && !accounts.some((a) => stylesOf(a).includes('group'));

  const add = async (): Promise<void> => {
    if (!reader) return toast('warn', 'Add an account first (Accounts page): it is the one that reads Discord.');
    if (!CHANNEL_LINK.test(link)) return toast('warn', 'Paste the channel link: right-click the channel in Discord, Copy Link. It looks like discord.com/channels/123/456.');
    setBusy(true);
    // Reading needs Discord switched on for the account: on as read-only, unless the user already set it up their way.
    if (!reader.discord?.enabled) {
      const on = await window.marketo.db.saveAccount({ id: reader.id, discord: { warmupStart: localDate(), ...(reader.discord ?? {}), enabled: true, watchOnly: true } });
      if (!on.ok) {
        setBusy(false);
        return toast('error', on.message ?? 'Could not switch on Discord for that account.');
      }
    }
    const r = await window.marketo.db.saveDcSource({ account: reader.id, link: link.trim(), name: name.trim() || undefined, kind });
    setBusy(false);
    if (!r.ok) return toast('error', r.message ?? 'Could not add it.');
    setLink('');
    setName('');
    toast('ok', `Added. The next run reads it with ${reader.handle} and makes a video from what is new.`);
  };

  return (
    <Card className="space-y-3" >
      <p className="text-sm text-white/80">
        Run a group on Discord with picks, calls or deals? Add the channels they are posted in. Every run reads what is new there and makes a video from it that ends on your group. Your invite goes in the brand form above.
      </p>
      <p className="text-[11px] text-krypt-muted">
        Marketo only reads these channels. The account has to be a member that can see them, signed in at discord.com in its Chrome profile. Discord&apos;s rules do not allow automating a user account and it can disable one for it, so read with an account you can afford to lose, not the one that owns the server.
      </p>

      {sources.length > 0 && (
        <div className="space-y-2">
          {sources.map((s) => (
            <Row key={`${s.account}:${s.guild}:${s.channel}`} s={s} reader={handleOf(s.account)} />
          ))}
        </div>
      )}

      {styleOff && (
        <div className="flex items-center gap-3 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
          <span className="min-w-0 flex-1">The &quot;My Discord group&quot; style is switched off, so no videos are made from these channels.</span>
          <GhostButton small onClick={() => go('styles')}>
            Styles <ArrowRight className="h-3.5 w-3.5" />
          </GhostButton>
        </div>
      )}

      <div className="rounded-xl border border-dashed border-white/15 p-3">
        <div className="grid gap-2 sm:grid-cols-[1fr_150px_170px]">
          <div>
            <label className="label">Channel link</label>
            <input data-group-link className="input py-2 font-mono text-xs" spellCheck={false} placeholder="discord.com/channels/123/456" value={link} onChange={(e) => setLink(e.target.value)} />
          </div>
          <div>
            <label className="label">Its name</label>
            <input className="input py-2 text-xs" placeholder="free-picks" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label">What it holds</label>
            <select className="input py-2 text-xs" value={kind} onChange={(e) => setKind(e.target.value as DcKind)}>
              {DC_KIND_IDS.map((k) => (
                <option key={k} value={k}>
                  {DC_KINDS[k].label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          {accounts.length > 1 && (
            <label className="flex items-center gap-2 text-xs text-krypt-muted">
              Read with
              <select className="input w-auto py-1.5 text-xs" value={reader?.id ?? ''} onChange={(e) => setPicked(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.handle}
                  </option>
                ))}
              </select>
            </label>
          )}
          <PrimaryButton onClick={() => void add()} disabled={busy || !link.trim()}>
            <Plus className="h-4 w-4" /> Add channel
          </PrimaryButton>
          <span className="min-w-0 flex-1 text-[11px] text-krypt-muted">
            {reader ? (reader.discord?.enabled ? `${reader.handle} already runs Discord.` : `Adding one switches on Discord for ${reader.handle}, read-only.`) : 'Add an account first.'}
          </span>
        </div>
      </div>

      <p className="text-[11px] text-krypt-muted">
        A pick is not used after its hours are up, and a video made from one is never posted late. Videos never say &quot;lock&quot; or &quot;guaranteed&quot; and never show a record nobody can check. How often these videos are made next to your other styles is set on the Styles page.
      </p>
    </Card>
  );
}
