import type { ClipListing, ClipSite } from './types';
import { COVER_COLORS } from './covers';

// Stream clips made by the hub itself, with no AI connected (Setup > No AI clips). The hub does what an AI does for a
// clip reel with plain rules instead: the most-viewed clip nobody used yet, the webcam found by the streamer's face,
// the hook taken from the clip's own title (viewers name clips, and the top ones are named well), the speech captioned
// on this computer, a face cover. So that an account does not post the same-looking video every time, each reel draws
// its look (text style, colour, hook wording, cover layout, caption wording) from the clip itself: the same clip
// always comes out the same, two clips rarely do.

export interface AutoClipSettings {
  on: boolean;
  /** Clips made a day for each account that has streamers set. */
  perDay: number;
  /** The hub also posts them itself as YouTube Shorts (electron/shortsPost.ts). */
  shorts: boolean;
}

export const AUTO_CLIPS_DEFAULT: AutoClipSettings = { on: false, perDay: 2, shorts: false };
export const AUTO_CLIPS_MAX_A_DAY = 12;
/** At least this long between two clips made for one account. */
export const AUTO_CLIPS_GAP_MIN = 45;
/** The longest reel cut from a clip. */
export const AUTO_CLIP_MAX_SECONDS = 58;
export const AUTO_CLIP_MIN_SECONDS = 8;

export function cleanAutoClips(s: Partial<AutoClipSettings> | undefined): AutoClipSettings {
  const n = Math.round(Number(s?.perDay));
  return { on: !!s?.on, perDay: Number.isFinite(n) ? Math.max(1, Math.min(AUTO_CLIPS_MAX_A_DAY, n)) : AUTO_CLIPS_DEFAULT.perDay, shorts: !!s?.shorts };
}

/** A whole number from a text, the same every time (FNV-1a). */
export function seedOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Picks from a list by seed; `salt` gives each choice its own draw. */
const pick = <T>(list: readonly T[], seed: number, salt: number): T => list[seedOf(`${seed}:${salt}`) % list.length];

// ── Which clip ───────────────────────────────────────────────────────────────

// Every install clipping the same streamer used to make the same Short (the same top clip, and a look drawn from the
// clip's address alone). YouTube cuts reach for channels that re-upload clips with template changes (2026-10), and
// identical uploads across channels are the clearest case. Now the seed is the account (a random id per install) plus
// the clip, and the account tries the top clips in its own order (user, 2026-12-12: yes to per-install variation).

/** The seed for one account's reel of one clip. */
export const clipSeed = (accountId: string, clip: string): number => seedOf(`${accountId}|${clip}`);

/** The ranked clips in this account's own order: its own pick of the top few first, the rest after. */
export function spreadClips<T>(ranked: T[], accountId: string, top = 5): T[] {
  const head = ranked.slice(0, top);
  if (head.length < 2) return ranked;
  const day = new Date().toISOString().slice(0, 10);
  const k = seedOf(`${accountId}|${day}|order`) % head.length;
  return [...head.slice(k), ...head.slice(0, k), ...ranked.slice(top)];
}

/**
 * Words that keep a clip out when nobody looks at it first: gambling streams (limited or removed on TikTok, Instagram
 * and YouTube), and what platforms strike. It reads the title and the speech only, so it cannot see what is on screen.
 */
const SKIP_WORDS =
  /\b(casino|slots?|gambl\w*|roulette|blackjack|stake\.com|bonus buy|max ?win|nsfw|nude|naked|onlyfans|porn\w*|sex tape|suicide|kill (yourself|myself)|kys|n[i1]gg\w*|f[a4]gg?\w*|retard\w*|tr[a4]nn\w*|rape\w*)\b/i;

export const skipReason = (text: string): string | null => {
  const m = SKIP_WORDS.exec(text);
  return m ? `"${m[0]}" in it (gambling, or something a platform would strike)` : null;
};

// What is SAID in a clip: "inventory slot" or a "casino heist" in a game is not gambling, so the bare words do not
// stop it there (release audit); gambling phrases and the strike words still do.
const SKIP_SPEECH =
  /\b(gambl\w*|roulette|blackjack|stake\.com|bonus buy|max ?win|slot machines?|online casino|casino stream|nsfw|nude|naked|onlyfans|porn\w*|sex tape|suicide|kill (yourself|myself)|kys|n[i1]gg\w*|f[a4]gg?\w*|retard\w*|tr[a4]nn\w*|rape\w*)\b/i;

export const speechSkipReason = (text: string): string | null => {
  const m = SKIP_SPEECH.exec(text);
  return m ? `"${m[0]}" said in it (gambling, or something a platform would strike)` : null;
};

/** The clips worth trying, best first: not used, not the wrong length, nothing the word list stops. */
export function rankClips(list: ClipListing[], isUsed: (c: ClipListing) => boolean): ClipListing[] {
  return list
    .filter((c) => !isUsed(c))
    .filter((c) => c.seconds === null || c.seconds >= AUTO_CLIP_MIN_SECONDS)
    .filter((c) => !skipReason(c.title))
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
}

// ── Where the streamer is ────────────────────────────────────────────────────

export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const frac = (n: number): string => String(Math.round(n * 1000) / 1000);
const area = (x: number, y: number, w: number, h: number): string => [x, y, w, h].map(frac).join(',');

/**
 * The clip reel's framing from the streamer's face (fractions of the frame). A small face is a webcam in a corner:
 * the camera goes on top (an area around the face, about the shape webcams have) and the game below. A big face is a
 * camera filling the screen: no split, the picture is cut around the person. No face: the middle of the frame.
 */
export function framingFor(face: FaceBox | null, size: { w: number; h: number }): { cam: string; game: string; kind: 'webcam' | 'person' | 'none' } {
  if (!face || !size.w || !size.h) return { cam: '', game: '', kind: 'none' };
  const cx = face.x + face.w / 2;
  if (face.h >= 0.24) {
    // The person fills the screen: a 9:16 column of the frame around them.
    const w = clamp((size.h * 9) / 16 / size.w, 0.2, 1);
    return { cam: '', game: area(clamp(cx - w / 2, 0, 1 - w), 0, w, 1), kind: 'person' };
  }
  // A webcam: head and shoulders, 4:3 on screen, the face in its upper middle.
  const h = clamp(face.h * 2.7, 0.14, 0.5);
  const w = clamp((h * size.h * 4) / 3 / size.w, 0.1, 0.5);
  const x = clamp(cx - w / 2, 0, 1 - w);
  const y = clamp(face.y - face.h * 0.75, 0, 1 - h);
  return { cam: area(x, y, w, h), game: '', kind: 'webcam' };
}

// ── The words ────────────────────────────────────────────────────────────────

/** A clip title as a viewer typed it, tidied: no links, tags, emoji runs or shouting punctuation. */
export function tidyTitle(title: string): string {
  return title
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[#@][\w.]+/g, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/([!?.])\1+/g, '$1')
    .replace(/[|~*_`<>[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Too little to hang a hook on: empty, one short word, or the default name a clip gets when nobody names it. */
const weakTitle = (t: string, channel: string): boolean => {
  const plain = t.toLowerCase().replace(/[^a-z0-9 ]+/g, '').trim();
  return plain.length < 6 || plain === channel.toLowerCase() || /^(clip|untitled|stream|live|highlight)s?( \d+)?$/.test(plain);
};

const FALLBACK_HOOKS = ['{name} was not ready for this', 'nobody saw this coming', '{name} could not believe it', 'chat lost it at this', 'this happened live', 'wait for it'];

const sentence = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The hook on the video: the clip's title, worded one of a few ways. Never more than the title says. */
export function hookFor(title: string, channel: string, seed: number): string {
  const t = tidyTitle(title);
  if (weakTitle(t, channel)) return wrapHook(sentence(pick(FALLBACK_HOOKS, seed, 1).replace('{name}', channel)));
  const names = t.toLowerCase().includes(channel.toLowerCase());
  const shapes: Array<(s: string) => string> = [
    (s) => sentence(s),
    (s) => s.toUpperCase(),
    (s) => sentence(s.toLowerCase()),
    (s) => (names ? sentence(s) : `${channel}: ${s}`),
    (s) => (names ? s.toUpperCase() : `${channel} · ${sentence(s)}`),
  ];
  return wrapHook(pick(shapes, seed, 2)(t).slice(0, 80));
}

/** Two lines at most, broken near the middle (the hook box reads badly as one long line). */
function wrapHook(s: string): string {
  if (s.length <= 22 || !s.includes(' ')) return s;
  const words = s.split(' ');
  let best = 1;
  let diff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
    if (d < diff) {
      diff = d;
      best = i;
    }
  }
  return `${words.slice(0, best).join(' ')}\n${words.slice(best).join(' ')}`;
}

const SMALL_WORDS = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'is', 'it', 'his', 'her', 'he', 'she', 'they', 'this', 'that', 'by', 'as', 'be', 'was', 'are', 'i', 'my', 'me', 'you']);
const TRAILING = new Set(['after', 'before', 'when', 'while', 'from', 'but', 'so', 'because', 'then', 'than', 'into', 'over', 'about', 'his', 'her', 'their', 'gets', 'got']);
const FALLBACK_COVERS =['HE DID *WHAT*', 'CHAT *LOST* IT', 'NO *WAY*', '*LIVE* ON STREAM', 'NOT *READY*', 'WAIT FOR *IT*'];

/** The cover's 2-4 words, one starred: the strongest words of the title (or a stock line when it has none). */
export function coverWords(title: string, channel: string, seed: number): string {
  const t = tidyTitle(title).replace(/[^\p{L}\p{N}' ]+/gu, ' ');
  // Swear words stay off the cover (a star in them would also read as the highlight mark).
  const words = t.split(/\s+/).filter((w) => w && soften(w) === w);
  if (weakTitle(t, channel) || words.length < 2) return pick(FALLBACK_COVERS, seed, 3);
  // The first four words when they are short enough to read at grid size, else the title without its small words.
  let take = words.slice(0, 4);
  if (take.join(' ').length > 24) take = words.filter((w) => !SMALL_WORDS.has(w.toLowerCase())).slice(0, 3);
  // Not cut off mid-phrase: no small or joining word left hanging at the end ("LOSES IT AFTER", "TAKE OF").
  while (take.length > 2 && (SMALL_WORDS.has(take[take.length - 1].toLowerCase()) || TRAILING.has(take[take.length - 1].toLowerCase()))) take = take.slice(0, -1);
  if (take.length < 2) take = words.slice(0, 3);
  // The star goes on the longest word that is neither a small one nor the streamer's name.
  const plain = (w: string): boolean => SMALL_WORDS.has(w.toLowerCase()) || w.toLowerCase() === channel.toLowerCase();
  let star = take.findIndex((w) => !plain(w));
  if (star < 0) star = take.length - 1;
  take.forEach((w, i) => {
    if (!plain(w) && w.length > take[star].length) star = i;
  });
  return take.map((w, i) => (i === star ? `*${w.toUpperCase()}*` : w.toUpperCase())).join(' ');
}

const SITE_NAME: Record<ClipSite, string> = { twitch: 'Twitch', kick: 'Kick' };
const CAPTION_SHAPES = ['{title}\n\nClip: {name} on {site}', '{title} · {name} on {site}', '{name} on {site}: {title}', '{title}\n\n{name} ({site})'];
const TAG_SETS = [
  ['clips', 'streamer', 'fyp'],
  ['streamclips', 'viral', 'fyp'],
  ['clips', 'live', 'foryou'],
  ['streamer', 'funny', 'viral'],
];

/** The post caption: what happens (the title), who it is and where they stream. The streamer is always named. */
export function captionFor(title: string, channel: string, site: ClipSite, seed: number): { caption: string; hashtags: string[] } {
  const t = tidyTitle(title);
  const body = weakTitle(t, channel) ? `Clip: ${channel} on ${SITE_NAME[site]}` : pick(CAPTION_SHAPES, seed, 4).replace('{title}', sentence(t)).replace('{name}', channel).replace('{site}', SITE_NAME[site]);
  const own = channel.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return { caption: body, hashtags: [...(own ? [own] : []), ...pick(TAG_SETS, seed, 5), site] };
}

// ── The look ─────────────────────────────────────────────────────────────────

export interface AutoLook {
  /** The clip preset's text look. */
  look: 'box' | 'meme';
  accent: string;
  coverPlace: 'top' | 'bottom';
  coverColor: string;
  /** The slow punch-in on or off. */
  zoom: boolean;
}

const ACCENT_IDS = ['krypt', 'green', 'gold', 'cyan', 'red'];

/** The look of one clip reel, drawn from the clip's own address: text style, colour, where the cover's words sit. */
export function lookFor(seed: number): AutoLook {
  return {
    look: pick(['box', 'meme', 'meme'] as const, seed, 6),
    accent: pick(ACCENT_IDS, seed, 7),
    coverPlace: pick(['bottom', 'bottom', 'top'] as const, seed, 8),
    coverColor: pick(COVER_COLORS.slice(0, 5), seed, 9),
    zoom: pick([true, true, false] as const, seed, 10),
  };
}

/** One or two quick zoom punches onto the middle of the video, on spoken lines picked by seed ("t | x,y" lines). */
export function punchesFor(captions: string, seconds: number, seed: number): string {
  const times = captions
    .split('\n')
    .map((l) => Number(/^\s*([\d.]+)\s*\|/.exec(l)?.[1]))
    .filter((t) => Number.isFinite(t) && t > 1.5 && t < seconds - 1.5);
  const n = seedOf(`${seed}:11`) % 3;
  if (!n || !times.length) return '';
  const out = new Set<number>();
  for (let i = 0; i < n * 2 && out.size < n; i++) out.add(times[seedOf(`${seed}:12:${i}`) % times.length]);
  return [...out]
    .sort((a, b) => a - b)
    .map((t, i) => {
      const x = 0.4 + (seedOf(`${seed}:13:${i}`) % 21) / 100;
      const y = 0.4 + (seedOf(`${seed}:14:${i}`) % 21) / 100;
      return `${t} | ${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join('\n');
}

/** Which part of the clip the reel shows: all of it when it fits, else from just before the first words to the limit. */
export function spanFor(seconds: number, captions: string, seed?: number): { start: number; seconds: number } {
  const total = Math.max(0, seconds);
  const starts = captions
    .split('\n')
    .map((l) => /^\s*([\d.]+)\s*\|\s*\S/.exec(l)?.[1])
    .map(Number)
    .filter((n) => Number.isFinite(n));
  const first = starts[0];
  // Seeded per install: where in the lead-in it starts and how much of the tail it keeps, so two installs' reels of one
  // clip are not the same file. Never into the first words.
  const r = (salt: number, n: number): number => (seed === undefined ? 0 : seedOf(`${seed}:${salt}`) % n);
  if (total <= AUTO_CLIP_MAX_SECONDS) {
    const lead = first !== undefined && first > 1.2 ? ((first - 0.6) * r(15, 6)) / 10 : 0;
    const tail = total > 12 ? r(16, 9) / 10 : 0;
    return { start: Math.round(lead * 10) / 10, seconds: Math.max(2, Math.floor((total - lead - tail) * 10) / 10) };
  }
  const room = starts.filter((n) => n - 0.6 <= total - AUTO_CLIP_MAX_SECONDS).slice(0, 3);
  const at = room.length ? room[r(17, room.length)] : first;
  const start = clamp((at ?? 0) - 0.6, 0, total - AUTO_CLIP_MAX_SECONDS);
  return { start: Math.round(start * 10) / 10, seconds: AUTO_CLIP_MAX_SECONDS };
}

const SWEARS = /\b(fuck\w*|motherfuck\w*|shit\w*|bullshit|bitch\w*|asshole\w*|dick(head)?s?|pussy|cunt\w*)\b/gi;
/** Swear words in on-screen text the way clip channels write them (f*ck): the first vowel starred. Platforms hold back videos with them written out big. */
export const soften = (text: string): string => text.replace(SWEARS, (w) => w.replace(/[aeiou]/i, '*'));

/** The caption lines inside a span, timed from its start. */
export function captionsIn(captions: string, start: number, seconds: number): string {
  if (start <= 0.05) return captions.split('\n').filter((l) => (Number(/^\s*([\d.]+)\s*\|/.exec(l)?.[1]) || 0) < seconds).join('\n');
  const out: string[] = [];
  for (const l of captions.split('\n')) {
    const m = /^\s*([\d.]+)\s*\|(.*)$/.exec(l);
    if (!m) continue;
    const t = Number(m[1]) - start;
    if (t < 0 || t >= seconds) continue;
    out.push(`${Math.round(t * 10) / 10} |${m[2]}`);
  }
  return out.join('\n');
}
