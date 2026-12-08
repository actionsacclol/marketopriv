import { useEffect, useState } from 'react';
import { CircleAlert, CircleCheck, Send, X } from 'lucide-react';
import type { WebhookStatus } from '@shared/types';
import { Card, GhostButton, PrimaryButton, Toggle } from './ui';
import { useApp } from '../state/store';

// Discord webhook (Setup): the user pastes a webhook of a channel they own, and the hub sends what their AI does
// there as it happens, plus a summary when an autopilot run ends (electron/webhook.ts). The address is kept like a
// key: once saved, this window only ever sees its last characters.

export function WebhookCard() {
  const toast = useApp((s) => s.toast);
  const [st, setSt] = useState<WebhookStatus | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void window.marketo.webhook.status().then(setSt);
  }, []);

  const save = async (input: { url?: string; actions?: boolean; stats?: boolean }, done: string): Promise<void> => {
    setBusy(true);
    const r = await window.marketo.webhook.save(input);
    setBusy(false);
    if (!r.ok || !r.data) return toast('error', r.message ?? 'Could not save.');
    setSt(r.data);
    if (input.url !== undefined) setUrl('');
    toast('ok', done);
  };
  const test = async (): Promise<void> => {
    setBusy(true);
    const r = await window.marketo.webhook.test();
    setBusy(false);
    setSt(await window.marketo.webhook.status());
    if (!r.ok) return toast('error', r.message ?? 'The test message did not go through.');
    toast('ok', 'Test message sent. Look in your Discord channel.');
  };

  return (
    <Card data-webhook-card className="space-y-3">
      <p className="text-sm text-white/80">See what your AI is doing without opening Marketo: every like, follow, comment, message and post is sent to a Discord channel of yours as it happens, and a summary when each autopilot run ends.</p>
      <div>
        <label className="label">Webhook link</label>
        <div className="flex items-center gap-2">
          <input
            data-webhook-url
            className="input font-mono text-xs"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={st?.set ? `Saved (ends in ${st.hint.replace('…', '')}). Paste a new one to replace it.` : 'https://discord.com/api/webhooks/...'}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <PrimaryButton onClick={() => void save({ url }, 'Webhook saved. Send a test to see it arrive.')} disabled={busy || !url.trim()}>
            Save
          </PrimaryButton>
        </div>
        <p className="mt-1 text-[11px] text-krypt-muted">In Discord: Server Settings, Integrations, Webhooks, New Webhook, pick the channel, Copy Webhook URL. Anyone with this link can post in that channel, so Marketo keeps it encrypted on this computer and never shows it again, to you or to your AI.</p>
      </div>

      {st?.set && (
        <>
          <label className="flex items-center gap-3">
            <Toggle on={st.actions} onChange={(v) => void save({ actions: v }, v ? 'Every action is sent as it happens.' : 'Single actions are no longer sent.')} />
            <span className="text-sm text-white/80">Send each action as it happens (likes, follows, comments, messages, posts, videos made)</span>
          </label>
          <label className="flex items-center gap-3">
            <Toggle on={st.stats} onChange={(v) => void save({ stats: v }, v ? 'A summary is sent when each run ends.' : 'Run summaries are no longer sent.')} />
            <span className="text-sm text-white/80">Send a summary when each autopilot run ends (what was done on every platform, links to posts, what needs you)</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <GhostButton small onClick={() => void test()} disabled={busy}>
              <Send className="h-3.5 w-3.5" /> Send a test
            </GhostButton>
            <GhostButton small destructive onClick={() => void save({ url: '' }, 'Webhook removed. Nothing is sent any more.')} disabled={busy}>
              <X className="h-3.5 w-3.5" /> Remove
            </GhostButton>
            {st.last && (
              <span className={st.last.ok ? 'flex items-center gap-1.5 text-[11px] text-emerald-300' : 'flex items-center gap-1.5 text-[11px] text-amber-300'}>
                {st.last.ok ? <CircleCheck className="h-3.5 w-3.5" /> : <CircleAlert className="h-3.5 w-3.5" />}
                Last message: {st.last.ok ? 'delivered' : st.last.note}
              </span>
            )}
          </div>
          {st.gone && <p className="text-xs text-amber-200/90">Discord says this webhook no longer exists, so nothing is being sent. Make a new one and paste it above.</p>}
          <p className="text-[11px] text-krypt-muted">Comments and messages are sent with their text, so only use a channel you are happy to have them in. Nothing sent can ping anyone.</p>
        </>
      )}
    </Card>
  );
}
