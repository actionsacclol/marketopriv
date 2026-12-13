import { loc } from '../i18n';
import { useState } from 'react';
import { Check, CircleAlert, MessageSquareText, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { KeywordDm, KeywordSite } from '@shared/keywordDms';
import { KEYWORD_MESSAGE_MAX, KEYWORD_POST_DAYS, KEYWORD_SITES, cleanKeywords } from '@shared/keywordDms';
import { SITE_LABEL, sameHandle, siteOn } from '@shared/warmup';
import { Card, Empty, GhostButton, Page, PrimaryButton, Section, Toggle } from '../components/ui';
import { useApp } from '../state/store';
import { cls } from '../lib/format';

// Grow > Keyword DMs: people who comment a keyword under the account's posts get
// a DM with what it promised, sent by the autopilot runs in the account's own
// browser, once a person. The AI words each DM around the message here.

interface Draft {
  id?: string;
  keywords: string;
  message: string;
  site: KeywordSite;
  handle: string;
  post: string;
  reply: boolean;
}

const EMPTY: Draft = { keywords: '', message: '', site: 'instagram', handle: '', post: '', reply: true };

const when = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString(loc(), { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString(loc(), { month: 'short', day: 'numeric' });
};

export default function KeywordDms() {
  const rules = useApp((s) => s.db!.keywordDms) ?? [];
  const sends = useApp((s) => s.db!.keywordSends) ?? [];
  const accounts = useApp((s) => s.db!.igAccounts);
  const toast = useApp((s) => s.toast);
  const [draft, setDraft] = useState<Draft | null>(rules.length ? null : EMPTY);
  const [busy, setBusy] = useState(false);

  const put = (patch: Partial<Draft>): void => setDraft((d) => (d ? { ...d, ...patch } : d));
  const onSite = draft ? accounts.filter((a) => siteOn(a, draft.site)) : [];

  const save = async (): Promise<void> => {
    if (!draft) return;
    if (!cleanKeywords(draft.keywords).length) return toast('warn', 'Add the word people comment, e.g. GUIDE.');
    if (draft.message.trim().length < 3) return toast('warn', 'Say what the DM gives them: the link and what it is.');
    setBusy(true);
    try {
      const r = await window.marketo.db.saveKeywordDm({ id: draft.id, keywords: draft.keywords, message: draft.message, site: draft.site, handle: draft.handle, post: draft.post, reply: draft.reply });
      if (!r.ok) return toast('error', r.message ?? 'Could not save.');
      toast('ok', draft.id ? 'Saved.' : 'Added. The next autopilot runs send these DMs while they answer comments.');
      setDraft(null);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (r: KeywordDm, on: boolean): Promise<void> => {
    const res = await window.marketo.db.saveKeywordDm({ id: r.id, keywords: r.keywords, message: r.message, on });
    if (!res.ok) toast('error', res.message ?? 'Could not change it.');
  };

  const remove = async (r: KeywordDm): Promise<void> => {
    const res = await window.marketo.db.deleteKeywordDm(r.id);
    if (!res.ok) toast('error', res.message ?? 'Could not delete it.');
    else if (draft?.id === r.id) setDraft(null);
  };

  const edit = (r: KeywordDm): void => setDraft({ id: r.id, keywords: r.keywords.join(', '), message: r.message, site: r.site, handle: r.handle ?? '', post: r.post ?? '', reply: !!r.reply });

  return (
    <Page
      title="Keyword DMs"
      subtitle="Someone comments a word you pick under your posts, and they get a DM with what it promised. The autopilot runs send them while they answer comments, once a person."
      actions={
        !draft && (
          <PrimaryButton className="whitespace-nowrap" onClick={() => setDraft(EMPTY)}>
            <Plus className="h-4 w-4" /> New keyword
          </PrimaryButton>
        )
      }
    >
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {draft && (
            <Section title={draft.id ? 'Change keyword' : 'New keyword'}>
              <Card className="space-y-4" >
                <div data-kw-form className="grid gap-4 md:grid-cols-2">
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-white/80">Keyword</span>
                    <input data-kw-keywords className="input font-mono" placeholder="GUIDE" value={draft.keywords} onChange={(e) => put({ keywords: e.target.value })} />
                    <span className="block text-[11px] text-krypt-muted">The word people comment. Several? Separate them with commas. Any case; "guide pls" counts, "guidelines" does not.</span>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-white/80">Platform</span>
                    <select data-kw-site className="input text-sm" value={draft.site} onChange={(e) => put({ site: e.target.value as KeywordSite, handle: '' })}>
                      {KEYWORD_SITES.map((s) => (
                        <option key={s} value={s} className="bg-krypt-panel">
                          {SITE_LABEL[s]}
                        </option>
                      ))}
                    </select>
                    <span className="block text-[11px] text-krypt-muted">{draft.site === 'instagram' ? 'Their DM lands in message requests, like ManyChat.' : 'Instagram works best: other platforms are stricter about a link in a first message.'}</span>
                  </label>
                </div>
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-white/80">What the DM gives them</span>
                  <textarea
                    data-kw-message
                    className="input min-h-[96px] leading-relaxed"
                    placeholder="The free setup guide: https://example.com/guide"
                    value={draft.message}
                    maxLength={KEYWORD_MESSAGE_MAX + 100}
                    onChange={(e) => put({ message: e.target.value })}
                  />
                  <span className={cls('block text-[11px]', draft.message.trim().length > KEYWORD_MESSAGE_MAX ? 'text-rose-300' : 'text-krypt-muted')}>
                    The link and what it is. The AI writes each DM around it in a line or two, so no two read the same (the same text sent again and again is what gets accounts limited). Links are kept exactly as you write them. {draft.message.trim().length} / {KEYWORD_MESSAGE_MAX}
                  </span>
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-white/80">Account</span>
                    <select data-kw-handle className="input text-sm" value={draft.handle} onChange={(e) => put({ handle: e.target.value })}>
                      <option value="" className="bg-krypt-panel">
                        Every account on {SITE_LABEL[draft.site]}
                      </option>
                      {onSite.map((a) => (
                        <option key={a.id} value={a.handle} className="bg-krypt-panel">
                          {a.handle}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-white/80">Post (optional)</span>
                    <input data-kw-post className="input font-mono text-xs" placeholder={`Any post from the last ${KEYWORD_POST_DAYS} days, or paste its link`} value={draft.post} onChange={(e) => put({ post: e.target.value })} />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-3 border-t border-white/5 pt-3">
                  <Toggle on={draft.reply} onChange={(v) => put({ reply: v })} label="Also reply under their comment that it is in their DMs" />
                  <div className="ml-auto flex gap-2">
                    <GhostButton disabled={busy} onClick={() => setDraft(null)}>
                      <X className="h-4 w-4" /> Cancel
                    </GhostButton>
                    <PrimaryButton disabled={busy} onClick={() => void save()}>
                      <Check className="h-4 w-4" /> {draft.id ? 'Save' : 'Add'}
                    </PrimaryButton>
                  </div>
                </div>
              </Card>
            </Section>
          )}

          <Section title="Your keywords">
            {rules.length === 0 ? (
              <Card>
                <Empty icon={<MessageSquareText className="h-6 w-6" />} title="No keywords yet">
                  Add one, then ask for it in a post: "Comment GUIDE and I'll send it to you."
                </Empty>
              </Card>
            ) : (
              <div className="space-y-3">
                {rules.map((r) => {
                  const mine = sends.filter((s) => s.rule === r.id);
                  const today = mine.filter((s) => new Date(s.at).toDateString() === new Date().toDateString()).length;
                  const gone = r.handle && !accounts.some((a) => sameHandle(a.handle, r.handle!));
                  return (
                    <Card key={r.id} className={cls('space-y-2', !r.on && 'opacity-60')}>
                      <div data-kw-rule={r.id} className="flex flex-wrap items-center gap-2">
                        {r.keywords.map((k) => (
                          <span key={k} className="rounded-md border border-krypt-purple/40 bg-krypt-purple/15 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                            {k}
                          </span>
                        ))}
                        <span className="text-xs text-krypt-muted">
                          on {SITE_LABEL[r.site]} · {r.handle ?? 'every account'} · {r.post ? 'one post' : `posts from the last ${KEYWORD_POST_DAYS} days`}
                        </span>
                        <div className="ml-auto flex items-center gap-1">
                          <Toggle on={r.on} onChange={(v) => void toggle(r, v)} />
                          <GhostButton small onClick={() => edit(r)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </GhostButton>
                          <GhostButton small destructive onClick={() => void remove(r)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </GhostButton>
                        </div>
                      </div>
                      <p className="whitespace-pre-wrap text-sm text-white/85">{r.message}</p>
                      {r.post && (
                        <a href={r.post} target="_blank" rel="noreferrer" className="block truncate font-mono text-[11px] text-krypt-muted hover:text-white">
                          {r.post}
                        </a>
                      )}
                      <div className="text-[11px] text-krypt-muted">
                        {mine.length ? `${mine.length} sent, ${today} today · last: ${mine.slice(0, 3).map((s) => `@${s.to}`).join(', ')}` : 'None sent yet.'}
                        {r.reply ? ' · replies under the comment too' : ''}
                      </div>
                      {gone && (
                        <div className="flex items-center gap-1.5 text-xs text-amber-300">
                          <CircleAlert className="h-3.5 w-3.5" /> {r.handle} is not an account in this profile any more, so no run sends these.
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="How it works">
            <Card className="space-y-2 text-xs leading-relaxed text-white/80">
              <p>Each autopilot run answers the comments on your posts. When one has your keyword, it opens that person's profile and sends them a DM with your message, worded fresh, then (if you want) replies under the comment.</p>
              <p>Nobody gets the same keyword DM twice. They count toward each account's daily message limit, and an account still in a warm-up phase with no messages sends none yet.</p>
              <p>When they answer, the run's inbox step replies like any other conversation, within the per-chat cap on the Accounts page.</p>
              <p className="text-krypt-muted">Sent in your own logged-in browser, like everything the runs do. Comments are only checked during runs, so a DM can come a few hours after the comment.</p>
            </Card>
          </Section>
          <Section title="Sent recently">
            <Card className="space-y-2">
              {sends.length === 0 ? (
                <p className="text-xs text-krypt-muted">Nothing sent yet.</p>
              ) : (
                sends.slice(0, 25).map((s, i) => {
                  const r = rules.find((x) => x.id === s.rule);
                  return (
                    <div key={`${s.rule}-${s.to}-${i}`} className="flex items-baseline gap-2 text-xs">
                      <span className="font-mono text-white">@{s.to}</span>
                      <span className="min-w-0 flex-1 truncate text-krypt-muted" title={s.comment}>
                        {s.comment}
                      </span>
                      <span className="shrink-0 text-[10px] text-krypt-muted">
                        {r ? r.keywords[0] : 'deleted'} · {when(s.at)}
                      </span>
                    </div>
                  );
                })
              )}
            </Card>
          </Section>
        </div>
      </div>
    </Page>
  );
}
