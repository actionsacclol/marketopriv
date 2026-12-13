// A Discord webhook of the user's own (Setup > Discord webhook): what their AI does on the platforms is sent to that
// channel as it happens, and when an autopilot run ends, what the run did (user, 2026-12-07: "they just put a webhook
// in settings and our actions are sent and end of run we send all stats to webhook too").
//
// - Only a Discord webhook address is accepted: nothing here can be pointed at another site.
// - The address lets anyone post into that channel, so it is kept like a key (OS-encrypted file, never in the
//   database, never shown to the AI, never written to the log) and the window only gets its last four characters.
// - Lines are sent a few at a time, one message every few seconds, far inside Discord's limit for a webhook.
// - Nothing in a message can ping anyone (allowed_mentions is empty), whatever a comment's text says.

import path from 'node:path';
import type { AutopilotReport, Session, Site, WebhookInput, WebhookStatus } from '../shared/types';
import { SITE_LABEL, localDate } from '../shared/warmup';
import * as instance from './instance';
import { SecretFile } from './secret';
import * as store from './store';

interface Saved {
  url: string;
  actions: boolean;
  stats: boolean;
}

let deps: { log: (level: 'info' | 'warn' | 'error', msg: string) => void; dev: boolean; profile: () => string; report: () => AutopilotReport | null } | null = null;

const file = new SecretFile(() => path.join(instance.ROOT, 'webhook.bin'));
/** Read the saved webhook (at start, after secret.init). */
export const load = (): Promise<string> => file.load();

const HOOK = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/(\d{5,25})\/([\w-]{20,200})\/?(?:\?(.*))?$/i;

/** A webhook address as Discord gives it, tidied (a forum thread's id is kept), or null when it is not one. */
export function cleanUrl(raw: string): string | null {
  const m = HOOK.exec(raw.trim());
  if (!m) return null;
  const thread = /(?:^|&)thread_id=(\d{5,25})/.exec(m[3] ?? '')?.[1];
  return `https://discord.com/api/webhooks/${m[1]}/${m[2]}${thread ? `?thread_id=${thread}` : ''}`;
}

function saved(): Saved | null {
  const raw = file.get();
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<Saved>;
    const url = cleanUrl(String(j.url ?? ''));
    return url ? { url, actions: j.actions !== false, stats: j.stats !== false } : null;
  } catch {
    return null;
  }
}

let last: WebhookStatus['last'];
/** Discord said the webhook is gone: nothing more is sent until the user saves one again. */
let gone = false;

export function status(): WebhookStatus {
  const s = saved();
  return { set: !!s, hint: s ? `…${s.url.replace(/\?.*$/, '').slice(-4)}` : '', actions: s?.actions ?? true, stats: s?.stats ?? true, last, gone };
}

/** Save the webhook or its switches. An empty address removes it. */
export async function save(input: WebhookInput): Promise<WebhookStatus> {
  const cur = saved();
  let url = cur?.url ?? '';
  if (input.url !== undefined) {
    if (!input.url.trim()) {
      await file.set('');
      queue = [];
      gone = false;
      last = undefined;
      return status();
    }
    const clean = cleanUrl(input.url);
    if (!clean) throw new Error('That is not a Discord webhook link. In Discord: Server Settings, Integrations, Webhooks, New Webhook, pick the channel, Copy Webhook URL. It starts with https://discord.com/api/webhooks/.');
    url = clean;
    gone = false;
  }
  if (!url) throw new Error('Paste a webhook link first.');
  await file.set(JSON.stringify({ url, actions: input.actions ?? cur?.actions ?? true, stats: input.stats ?? cur?.stats ?? true } satisfies Saved));
  return status();
}

// ── Sending ─────────────────────────────────────────────────────────────────

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** Where a message really goes: the saved address, or a stand-in while testing a dev build. */
const sendTo = (url: string): string => (deps?.dev && process.env.KRYPT_MARKETO_WEBHOOK_TO) || url;

async function post(url: string, content: string): Promise<{ ok: boolean; retry?: number; gone?: boolean; note: string }> {
  try {
    const res = await fetch(sendTo(url), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'Krypt Marketo', content: content.slice(0, 2000), allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429) {
      const j = (await res.json().catch(() => ({}))) as { retry_after?: number };
      return { ok: false, retry: Math.min(30_000, Math.max(500, Math.round((Number(j.retry_after) || 1) * 1000))), note: 'Discord asked to slow down' };
    }
    if (res.status === 401 || res.status === 403 || res.status === 404) return { ok: false, gone: true, note: 'Discord says this webhook no longer exists. Make a new one and paste it here.' };
    if (!res.ok) return { ok: false, note: `Discord answered ${res.status}.` };
    return { ok: true, note: 'Sent.' };
  } catch (e) {
    return { ok: false, note: `Could not reach Discord: ${(e as Error).message}` };
  }
}

let queue: string[] = [];
let timer: NodeJS.Timeout | null = null;
let sending = false;
const MAX_QUEUE = 300;

function push(line: string): void {
  if (gone || !saved()) return;
  queue.push(line.slice(0, 1800));
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  if (!timer)
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, 4000);
}

/** Send what is waiting: as many lines as fit in one message, one message at a time. */
async function flush(): Promise<void> {
  if (sending) return;
  sending = true;
  try {
    let retries = 0;
    while (queue.length) {
      const s = saved();
      if (!s || gone) {
        queue = [];
        break;
      }
      let n = 0;
      let body = '';
      while (n < queue.length && body.length + queue[n].length + 1 <= 1900) body += `${body ? '\n' : ''}${queue[n++]}`;
      if (!n) body = queue[n++].slice(0, 1900);
      const r = await post(s.url, body);
      if (r.retry && retries++ < 5) {
        await sleep(r.retry);
        continue;
      }
      retries = 0;
      queue.splice(0, n);
      last = { at: new Date().toISOString(), ok: r.ok, note: r.note };
      if (r.gone) {
        gone = true;
        queue = [];
        deps?.log('warn', '[webhook] Discord says the webhook no longer exists: nothing more is sent until a new one is saved (Setup).');
        break;
      }
      if (!r.ok) {
        deps?.log('warn', `[webhook] a message was not delivered: ${r.note}`);
        break;
      }
      await sleep(700);
    }
  } finally {
    sending = false;
  }
}

/** One line from the hub itself (the AI plan's limit ran out, say), sent with the run messages when a webhook is set. */
export function say(text: string): void {
  if (!saved()?.stats) return;
  push(`\`${clock()}\` ${text}`);
}

/** A test message, sent now, so the user sees it arrive (or why it did not). */
export async function test(): Promise<WebhookStatus> {
  const s = saved();
  if (!s) throw new Error('Paste a webhook link and save it first.');
  const text = `Krypt Marketo is connected${who()}. ${s.actions ? 'What your AI does on your accounts shows up here as it happens' : 'Single actions are switched off'}${s.stats ? ', and a summary when each autopilot run ends.' : '; run summaries are switched off.'}`;
  let r = await post(s.url, text);
  // Asked to slow down: wait as long as Discord says, once.
  if (r.retry) {
    await sleep(r.retry);
    r = await post(s.url, text);
  }
  last = { at: new Date().toISOString(), ok: r.ok, note: r.note };
  gone = !!r.gone;
  if (!r.ok) throw new Error(r.note);
  return status();
}

// ── What is sent ────────────────────────────────────────────────────────────

const who = (): string => {
  const p = deps?.profile() ?? '';
  return p ? ` (profile ${p})` : '';
};
const quote = (t: string | undefined): string => {
  const s = (t ?? '').replace(/\s+/g, ' ').trim();
  return s ? ` "${s.length > 300 ? `${s.slice(0, 297)}...` : s}"` : '';
};
/** A link Discord shows as text, without unfolding a preview under every line. */
const link = (u: string | undefined): string => (u && /^https?:\/\//.test(u) ? ` <${u}>` : '');
const clock = (): string => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const COUNTED = ['watch', 'like', 'save', 'follow', 'comment', 'repost', 'message', 'post'] as const;
type Counted = (typeof COUNTED)[number];
const NOUN: Record<Counted, [string, string]> = { watch: ['watched', 'watched'], like: ['like', 'likes'], save: ['save', 'saves'], follow: ['follow', 'follows'], comment: ['comment', 'comments'], repost: ['repost', 'reposts'], message: ['message', 'messages'], post: ['post', 'posts'] };
const count = (n: number, k: Counted): string => `${n} ${NOUN[k][n === 1 ? 0 : 1]}`;

/** What the run in progress did, counted here as it happens. */
let run: { at: number; counts: Map<string, Partial<Record<Counted, number>>>; watched: Set<string>; posted: string[]; made: string[] } | null = null;

function onEvent(e: store.HubEvent): void {
  const s = saved();
  if (!s) return;
  const L = e.site ? SITE_LABEL[e.site] : '';
  const head = `\`${clock()}\` ${L ? `**${L}** ` : ''}${e.handle || ''}`.trimEnd();
  if (e.kind === 'rendered') {
    run?.made.push(e.title ?? '');
    if (s.actions) push(`\`${clock()}\` made a video:${quote(e.title)}`);
    return;
  }
  if (e.kind === 'posted') {
    run?.posted.push(`${L}:${quote(e.title)}${link(e.url)}`);
    if (s.actions) push(`${head} posted${quote(e.title)}${link(e.url)}`);
    return;
  }
  if (run && e.site) {
    const key = `${e.site}|${e.handle}`;
    // A video counts as watched once, however often the page is read.
    const seen = `${key}|${e.url ?? ''}`;
    if (e.kind !== 'watch' || !run.watched.has(seen)) {
      const c = run.counts.get(key) ?? {};
      c[e.kind] = (c[e.kind] ?? 0) + 1;
      run.counts.set(key, c);
    }
    if (e.kind === 'watch') run.watched.add(seen);
  }
  if (!s.actions) return;
  // Every video watched would bury the rest: watching is in the run's summary only.
  if (e.kind === 'watch') return;
  const to = e.who ? ` ${e.who.startsWith('@') ? e.who : `@${e.who}`}` : '';
  const text =
    e.kind === 'like' ? `liked a post${to ? ` by${to}` : ''}`
    : e.kind === 'save' ? `saved a post${to ? ` by${to}` : ''}`
    : e.kind === 'follow' ? `followed${to || ' an account'}`
    : e.kind === 'repost' ? `reposted${to ? ` a post by${to}` : ' a post'}`
    : e.kind === 'comment' ? `commented${quote(e.text)}${to ? ` on a post by${to}` : ''}`
    : e.kind === 'message' ? `sent a message${to ? ` to${to}` : ''}:${quote(e.text)}`
    : 'pressed Post';
  push(`${head} ${text}${link(e.url)}`);
}

const today = (sessions: Session[]): string[] => {
  const day = localDate();
  const sums = new Map<string, Partial<Record<Counted, number>>>();
  for (const x of sessions) {
    if (localDate(x.startedAt) !== day) continue;
    const key = `${x.site ?? 'instagram'}|${x.handle}`;
    const c = sums.get(key) ?? {};
    const add = (k: Counted, n: number | undefined): void => void (c[k] = (c[k] ?? 0) + (n ?? 0));
    add('watch', x.watched);
    add('like', x.likes);
    add('save', x.saves);
    add('follow', x.follows);
    add('comment', x.comments);
    add('repost', x.reposts);
    add('message', x.messages);
    add('post', (x.posts ?? 0) - (x.postsLost ?? 0));
    sums.set(key, c);
  }
  return [...sums].map(([key, c]) => lineOf(key, c)).filter(Boolean);
};

function lineOf(key: string, c: Partial<Record<Counted, number>>): string {
  const [site, handle] = key.split('|');
  const parts = COUNTED.filter((k) => (c[k] ?? 0) > 0).map((k) => count(c[k]!, k));
  return parts.length ? `**${SITE_LABEL[site as Site] ?? site}** ${handle}: ${parts.join(', ')}` : '';
}

const fmtTokens = (n: number): string => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

/** The summary of the run that just ended. */
function summary(r: NonNullable<typeof run>): string {
  const mins = Math.max(1, Math.round((Date.now() - r.at) / 60_000));
  const out = [`**Autopilot run finished**${who()} · ${mins} min`];
  const did = [...r.counts].map(([key, c]) => lineOf(key, c)).filter(Boolean);
  if (did.length) out.push(did.join('\n'));
  else if (!r.posted.length) out.push('No likes, follows, comments, messages or posts were counted in this run.');
  if (r.posted.length) out.push(`Posted:\n${r.posted.map((p) => `- ${p}`).join('\n')}`);
  const made = r.made.filter(Boolean);
  if (made.length) out.push(`Videos made: ${made.map((t) => `"${t}"`).join(', ')}`);
  const rep = deps?.report() ?? null;
  // The report of this run, not an older one's.
  const mine = rep && Date.parse(rep.at) >= r.at - 5 * 60_000 ? rep : null;
  if (mine?.usage) {
    const u = mine.usage;
    out.push(`AI use: ${fmtTokens(u.input + u.output + u.cacheRead + u.cacheWrite)} tokens${u.model ? ` (${u.model})` : ''}`);
  }
  if (mine?.needs.length) out.push(`Needs you:\n${mine.needs.slice(0, 8).map((n) => `- ${n.replace(/^NEEDS YOU:?\s*/i, '').replace(/\s+/g, ' ').slice(0, 240)}`).join('\n')}`);
  const day = today(store.get().sessions);
  if (day.length) out.push(`Today so far:\n${day.join('\n')}`);
  return out.join('\n');
}

/** Called on the autopilot's tick: a run starting opens the count, a run ending sends its summary. */
export function tick(running: boolean): void {
  if (running && !run) {
    run = { at: Date.now(), counts: new Map(), watched: new Set(), posted: [], made: [] };
    if (saved()) push(`\`${clock()}\` **Autopilot run started**${who()}`);
    return;
  }
  if (!running && run) {
    const r = run;
    run = null;
    const s = saved();
    if (!s?.stats) return;
    // A summary is one message of its own, cut into pieces where it is longer than Discord takes.
    const text = summary(r);
    const lines = text.split('\n');
    for (const l of lines) push(l);
    if (timer) clearTimeout(timer);
    timer = null;
    void flush();
  }
}

export function init(d: NonNullable<typeof deps>): void {
  deps = d;
  store.onEvent(onEvent);
}
