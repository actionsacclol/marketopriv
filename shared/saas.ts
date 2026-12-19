// The product ad preset (saas): ads for software, the way SaaS and AI tools launch on X, TikTok and Reels in 2026.
// A real screen recording in a framed window that glides in on whatever is happening, big type cut to the beat, and
// drawn UI pieces (a chat, a terminal, a receipts stack, feature cards, plan cards, an app map, notifications) so a
// product can be shown working without a recording of every part. Drawing lives in src/render/presets/saas.ts and
// the shared pieces in src/render/kit/saas.ts (user, 2026-12-16: "improve our saas marketing videos").
//
// A row: seconds | headline | scene | a | b | say | flags

export const SAAS_SCENES = ['type', 'screen', 'convo', 'term', 'receipts', 'cards', 'plans', 'map', 'toast', 'end'] as const;
export type SaasScene = (typeof SAAS_SCENES)[number];
export const isSaasScene = (v: string): v is SaasScene => (SAAS_SCENES as readonly string[]).includes(v);

/**
 * Flags only this preset reads:
 * - rate=N: a screen scene plays its recording N times faster (a timelapse: rate=8 turns 40 s of work into 5);
 * - tilt / flat: the window leans back in 3D, or sits flat (screen scenes lean by default in the trailer look);
 * - still: no automatic zoom (the whole window stays in view);
 * - big: the type scene's words fill the screen (default for the first and last type scene).
 */
export const SAAS_FLAG = /^(?:rate=\d{1,2}(?:\.\d)?|tilt|flat|still|big)$/;

/** The parts of a list column: split on " // " (a slash pair, so a URL or a price with one slash stays whole). */
export const saasParts = (s: string): string[] =>
  String(s ?? '')
    .split(/\s+\/\/\s+/)
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * A price in a receipts row or a plan: "$20/mo", "$1,200 a year" -> the dollars a month it stands for (NaN = none).
 * Each amount is read with the period right after it. A monthly amount wins when the row names both ("$20/mo ($200/yr)",
 * "$20 a month, or $200 a year"), and "$19.99/mo billed annually" stays monthly: only a yearly price is divided by 12.
 */
export function monthlyOf(text: string): number {
  const re = /\$\s*([\d,]+(?:\.\d+)?)\s*(?:\/|a\s+|an\s+|per\s+)?\s*(mo|month|monthly|yr|year|yearly|annual|annually)?\b/gi;
  const found: { n: number; yearly: boolean; period: boolean }[] = [];
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const n = Number(m[1].replace(/,/g, ''));
    if (Number.isFinite(n)) found.push({ n, yearly: !!m[2] && /^(?:yr|year|yearly|annual|annually)$/i.test(m[2]), period: !!m[2] });
  }
  if (!found.length) return NaN;
  const monthly = found.find((f) => f.period && !f.yearly);
  if (monthly) return monthly.n;
  const first = found[0];
  // A lone amount with no period of its own is yearly only when the row says so and names no month at all.
  const yearly = first.yearly || (!first.period && /\b(?:yr|year|yearly|annual|annually)\b/i.test(text) && !/\b(?:mo|month|monthly)\b/i.test(text));
  return yearly ? first.n / 12 : first.n;
}

/**
 * When each chat line starts in a convo scene (seconds into the scene): the user's line pops at once, the app thinks
 * 0.45 s then writes at 60 characters a second. The whole conversation is squeezed by fit when it would run longer
 * than the scene. The drawing (src/render/kit/saas.ts) and the sounds (shared/sfx.ts) both use it, so a pop lands on
 * its bubble.
 */
export function chatPlan(lines: string[], dur: number): { plan: { me: boolean; text: string; start: number; think: number; write: number }[]; fit: number } {
  let t = 0.15;
  const plan = lines.map(chatLine).map((m) => {
    const start = t;
    const think = m.me ? 0 : 0.45;
    const write = m.me ? 0 : m.text.length / 60;
    t = start + think + write + (m.me ? 0.5 : 0.35);
    return { ...m, start, think, write };
  });
  const fit = Math.min(1, Math.max(0.2, dur - 0.4) / Math.max(0.01, t));
  return { plan, fit };
}

/** "Name $20/mo" -> { name, price }: the price is the last $ amount and what follows it on the row. */
export function receiptRow(text: string): { name: string; price: string } {
  const m = /^(.*?)\s*(\$\s*[\d,]+(?:\.\d+)?.*)$/.exec(text.trim());
  return m ? { name: m[1].replace(/[\s:·-]+$/, ''), price: m[2].trim() } : { name: text.trim(), price: '' };
}

/** A chat line: "me: text" (the user) or "ai: text" (the app); a line with neither is the app's. */
export function chatLine(text: string): { me: boolean; text: string } {
  const m = /^\s*(me|you|user|ai|bot|app)\s*:\s*(.*)$/i.exec(text);
  if (!m) return { me: false, text: text.trim() };
  return { me: /^(me|you|user)$/i.test(m[1]), text: m[2].trim() };
}

/** "Title: what it does" -> its two parts (a card, a plan, a node). */
export function titled(text: string): { title: string; sub: string } {
  const i = text.indexOf(':');
  return i > 0 && i < 40 ? { title: text.slice(0, i).trim(), sub: text.slice(i + 1).trim() } : { title: text.trim(), sub: '' };
}

export const SAAS_HELP =
  'One scene per row: seconds | headline | scene | a | b | say | flags. A product ad: 15-35 s, 6-10 rows, a cut every 1.5-3.5 s. headline = the big words on screen for that row (*word* = the accent colour; keep it under 8 words). say = what the voice reads (empty = the headline; - = nothing). ' +
  'Scenes, and what a and b are: ' +
  'type (just the headline, huge, word by word: the hook, a claim, the payoff) · ' +
  'screen (the reel\'s recording in a framed window that zooms in on whatever is moving by itself; a = the start second, optionally "@x,y x2" to aim the zoom yourself; b = a short callout under it) · ' +
  'convo (a conversation that types itself: a = lines split by " // ", each "me: ..." or "ai: ...") · ' +
  'term (a terminal that types and prints: a = lines split by " // ", "$ " typed, "✓ " done, "! " highlight, "> " output) · ' +
  'receipts (the subscriptions you pay for, stacking up with a running total, then struck out: a = rows "Name $20/mo" split by " // "; b = the one that replaces them, "Krypt Code $20/mo") · ' +
  'cards (up to 4 feature cards flying in: a = "Title: what it does" split by " // ") · ' +
  'plans (pricing cards: a = "Pro: $20/mo // Plus: $100/mo"; b = the plan to light up) · ' +
  'map (one product in the middle and what it connects to around it: a = the middle; b = the others split by " // ") · ' +
  'toast (notifications popping in one after another: a = "Title: text" split by " // ") · ' +
  'end (the product name huge with its link: a = the link, b = a short line under it). ' +
  'Flags: rate=N (a screen row plays N times faster: a timelapse of real work), tilt (the window leans back in 3D), flat (no lean), still (no automatic zoom), big (type fills the screen), and the effects.';
