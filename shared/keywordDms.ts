// Keyword DMs (Grow > Keyword DMs): someone comments a keyword the user set up
// ("GUIDE") under one of the account's posts, and the next autopilot run sends
// them a DM with what the keyword promised (a link, a file, an answer), once.
// Done by the run in the account's own browser, like every other message, so the
// hub's limits, its per-chat cap and its machine-written check all apply: each
// DM is worded fresh by the AI around the user's message, never pasted.
// Pure: the store keeps the rules and the sends, get_today and keyword_dm read them.

import type { Site } from './types';

/** Platforms with DMs the runs can send (Threads and YouTube have none). */
export const KEYWORD_SITES = ['instagram', 'tiktok', 'x', 'facebook', 'pinterest'] as const;
export type KeywordSite = (typeof KEYWORD_SITES)[number];

export interface KeywordDm {
  id: string;
  site: KeywordSite;
  /** The account it runs on; missing = every account on that platform. */
  handle?: string;
  /** One post (its link); missing = any of the account's posts from the last week. */
  post?: string;
  /** Words that trigger it, matched as whole words in any case ("guide" in "GUIDE pls", not in "guidelines"). */
  keywords: string[];
  /** What the DM gives them, in the user's words: the link and what it is. The AI writes each DM around it. */
  message: string;
  /** Also answer under their comment that the DM is on its way. */
  reply?: boolean;
  on: boolean;
  createdAt: string;
}

/** A rule as the hub page or the AI gives it (id = change that rule). */
export type KeywordDmInput = Partial<Omit<KeywordDm, 'keywords' | 'createdAt'>> & { keywords: string | string[]; message: string };

/** One DM a run sent for a rule (kept so nobody gets it twice). */
export interface KeywordSend {
  rule: string;
  site: KeywordSite;
  handle: string;
  /** Their username, normalized (keywordUser). */
  to: string;
  /** What they commented. */
  comment?: string;
  at: string;
}

export const KEYWORD_MESSAGE_MAX = 600;
export const KEYWORD_MAX_WORDS = 8;
/** Sends kept (oldest dropped first): enough that nobody gets the same DM twice in months of runs. */
export const KEYWORD_SENDS_KEPT = 5000;
/** How far back "any post" looks. */
export const KEYWORD_POST_DAYS = 7;

export const isKeywordSite = (s: unknown): s is KeywordSite => typeof s === 'string' && (KEYWORD_SITES as readonly string[]).includes(s);

/** A username as typed, as a link or with its @: the same person compares equal. */
export function keywordUser(u: string): string {
  let s = String(u ?? '').trim();
  const link = /^(?:https?:\/\/)?(?:www\.|m\.)?[a-z.]+\.(?:com|net)\/(?:@)?([^/?#\s]+)/i.exec(s);
  if (link) s = link[1];
  return s.replace(/^@+/, '').replace(/\/+$/, '').toLowerCase();
}

/** The keywords as the user typed them ("GUIDE, link , free guide"), tidied: no blanks, no repeats, no # or quotes. */
export function cleanKeywords(raw: string | string[]): string[] {
  const list = (Array.isArray(raw) ? raw : String(raw ?? '').split(/[,\n]/))
    .map((k) => String(k).replace(/["“”#]/g, '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const k of list) if (!out.some((o) => o.toLowerCase() === k.toLowerCase())) out.push(k);
  return out.slice(0, KEYWORD_MAX_WORDS);
}

const fold = (s: string): string =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** The keyword in this comment, as a whole word or phrase (any case, any punctuation around it), or null. */
export function keywordIn(comment: string, keywords: string[]): string | null {
  const text = ` ${fold(comment).replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  for (const k of keywords) {
    const w = fold(k).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (w && text.includes(` ${w} `)) return k;
  }
  return null;
}

/** Same post, whichever way the link was copied (query, trailing slash, www). */
export function samePost(a: string, b: string): boolean {
  const n = (u: string): string =>
    String(u ?? '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^(www\.|m\.)/i, '')
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '')
      .toLowerCase();
  return !!a && !!b && n(a) === n(b);
}

/** The rules a run follows for this account on this platform. */
export function rulesFor(rules: KeywordDm[] | undefined, site: Site, handle: string, same: (a: string, b: string) => boolean): KeywordDm[] {
  return (rules ?? []).filter((r) => r.on && r.site === site && (!r.handle || same(r.handle, handle)));
}

/** Who already got this rule's DM. */
export const alreadySent = (sends: KeywordSend[] | undefined, rule: string, to: string): KeywordSend | undefined => (sends ?? []).find((s) => s.rule === rule && s.to === keywordUser(to));

const quoted = (ks: string[]): string => ks.map((k) => `"${k}"`).join(' or ');

/** The get_today line for one account on one platform ('' when it has no rules on). */
export function keywordLine(rules: KeywordDm[], sends: KeywordSend[] | undefined, today: (iso: string) => boolean): string {
  if (!rules.length) return '';
  const parts = rules.map((r) => {
    const sent = (sends ?? []).filter((s) => s.rule === r.id);
    const todayN = sent.filter((s) => today(s.at)).length;
    const where = r.post ? `under ${r.post}` : `under the account's posts from the last ${KEYWORD_POST_DAYS} days`;
    return `rule ${r.id}: comments ${where} with ${quoted(r.keywords)} (${sent.length} sent so far, ${todayN} today)`;
  });
  return `KEYWORD DMs (the user set these up; do them while answering comments on our posts): ${parts.join('; ')}. For each new comment with the word, call keyword_dm first: it says whether to send and what the DM gives them`;
}
