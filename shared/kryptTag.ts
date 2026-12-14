// The Krypt Network tag on every post Marketo makes, on the platforms that carry it (the user's rule: first "#krypt on
// Instagram, TikTok and YouTube Shorts", 2026-12-08; then, 2026-12-12: "#kryptcc should be required on all post").
// 2026-12-13 (the user, after the network research): not one tag but six, "each boost can randomly rotate between
// these and thatd split stuff up": every post carries ONE of them, picked at random, so no single tag holds the whole
// network. A tag the hub finds restricted on a platform (its page says its posts are hidden) is never used there again
// until a later visit finds it clean (tag health, below); no new tag is ever added in its place.
// Never a reason to hold a post back (the user, 2026-12-08: "we shouldnt block videos without #krypt we should just
// add it, if its not there its not the end of the world"): the hub types one in when none is there, and a post it could
// not add it to goes out as it is.
// New posts only: never a reply, comment or message. A paid clipping campaign's caption stays as the campaign wrote it.
// Discord is a chat, not a feed: no tag there.
// Pure, so it can be tested.

/** The network's tags, in the user's order (2026-12-13). */
export const KRYPT_TAGS = ['#kryptcc', '#krypt', '#marketo', '#kryptmarketo', '#marketokrypt', '#yuhgo'] as const;
/** The first of them, for text that names one. */
export const KRYPT_TAG = KRYPT_TAGS[0];
/** The tags written out for the AI ("#kryptcc, #krypt, ..."). */
export const KRYPT_TAG_LIST = KRYPT_TAGS.join(' ');
// Not on X or Threads (user, 2026-12-12: "no need for x we can skip that, threads too").
export const KRYPT_TAG_SITES: readonly string[] = ['instagram', 'tiktok', 'youtube', 'facebook', 'pinterest'];

// ── Tag health ──────────────────────────────────────────────────────────────
// Every time an account opens a network tag's page the hub reads it (electron/browser.ts). A page that says the tag's
// posts are hidden or that it goes against the guidelines marks it restricted on that platform: no post carries it there
// and no Boost session goes there. A week later a session may look at it again; found clean, it is back in use.

export type TagState = 'restricted' | 'empty' | 'ok';
export interface TagHealth {
  state: TagState;
  /** When it was last read like that. */
  at: string;
  /** The words on the page that said so. */
  note?: string;
}
/** Key: "site|#tag". */
export type TagHealthMap = Record<string, TagHealth>;
export const tagKey = (site: string, tag: string): string => `${site}|${tag.toLowerCase()}`;
/** How long a restricted tag is left alone before a Boost session may look at it again. */
export const TAG_RECHECK_MS = 7 * 86_400_000;

let health: () => TagHealthMap = () => ({});
/** main.ts: where the tag health lives (the open profile's Krypt Network log). */
export function useTagHealth(get: () => TagHealthMap | undefined): void {
  health = () => get() ?? {};
}
export const tagHealth = (site: string, tag: string): TagHealth | undefined => health()[tagKey(site, tag)];

/** The tags posts may carry on a platform: all six but the ones found restricted there. */
export const postTagsFor = (site: string): string[] => KRYPT_TAGS.filter((t) => tagHealth(site, t)?.state !== 'restricted');

/** One of them for a new post, at random (null: every one is restricted there, so the post goes out without one). */
export function pickKryptTag(site: string, roll: number = Math.random()): string | null {
  const tags = postTagsFor(site);
  return tags.length ? tags[Math.min(tags.length - 1, Math.floor(roll * tags.length))] : null;
}

const RESTRICTED: RegExp[] = [
  // Instagram: "Recent posts from #x are currently hidden because the community has reported some content ..."
  /\b(recent |top )?(posts|results|videos|content|reels|pins)\b[^.\n]{0,60}\b(are|is|have been|has been) (currently|temporarily) (hidden|restricted|unavailable)\b/i,
  /\b(posts|results|videos|reels|pins)\b[^.\n]{0,40}\b(hidden|restricted) because\b/i,
  /\bmay not meet (instagram|tiktok|youtube|facebook|pinterest|our)['’]?s? community (guidelines|standards)\b/i,
  // TikTok: "This phrase may be associated with behavior or content that violates our guidelines."
  /\b(associated|linked) with (behaviou?r|content)[^.\n]{0,40}\bviolat/i,
  /\bthis (hashtag|tag|phrase|search)\b[^.\n]{0,40}\b(is|has been|was) (hidden|blocked|restricted|unavailable|removed)\b/i,
  // YouTube: "... hidden because it may contain offensive or sensitive content"
  /\bhidden because (it|they) may (contain|include) (offensive|sensitive|harmful)/i,
  // Facebook / Pinterest.
  /\bwe['’]ve hidden (these|the) results\b/i,
  /\bpins? (about|for) this (topic|search)\b[^.\n]{0,60}\b(violate|against)\b/i,
];
const EMPTY: RegExp[] = [
  /\bno (posts|results|videos|pins|reels)( yet| found)?\b/i,
  /\bcouldn['’]?t find (any )?(pins|posts|results|videos|anything)\b/i,
  /\bbe the first (one )?to (post|share|add)\b/i,
  /\b0 (posts|videos|pins)\b/i,
];

/** How a network tag's page reads: restricted (with the words that say so), empty, or fine. */
export function tagPageHealth(all: string[]): { state: TagState; note?: string } {
  // The notices sit at the top of the page, above the posts: captions further down never count.
  const lines = all.slice(0, 40);
  for (const line of lines) {
    const s = line.replace(/\s+/g, ' ').trim();
    if (!s || s.length > 400) continue;
    if (RESTRICTED.some((re) => re.test(s))) return { state: 'restricted', note: s.slice(0, 160) };
  }
  for (const line of lines) {
    const s = line.replace(/\s+/g, ' ').trim();
    if (s && s.length < 120 && EMPTY.some((re) => re.test(s))) return { state: 'empty', note: s };
  }
  return { state: 'ok' };
}

// ── Captions ────────────────────────────────────────────────────────────────

/** The box of a new post the tag goes into, by its name on each site (else the box holding the post's text). */
export const KRYPT_TAG_BOX: Record<string, RegExp> = {
  instagram: /caption/i,
  tiktok: /caption|description/i,
  youtube: /description|tell viewers/i,
  x: /post text|what.s happening|add another post/i,
  threads: /what.s new|start a thread|text field|compose/i,
  facebook: /description|caption|on your mind|describe/i,
  pinterest: /description|tell everyone/i,
};

/** Where the tag would push a post over the site's length, it is left off (X counts 280, Threads 500). */
const ROOM: Record<string, number> = { x: 280, threads: 500, pinterest: 500 };
const LONGEST = Math.max(...KRYPT_TAGS.map((t) => t.length));

/** What the AI is told, wherever captions are written. */
export const KRYPT_TAG_RULE =
  `While Krypt Boost Mode is on (get_overview says so; with it off, none of them anywhere), every new post on Instagram, TikTok, YouTube, Facebook and Pinterest ends with ONE Krypt Network tag, a different one picked at random each post from: ${KRYPT_TAG_LIST} (the user's rotation, so no single tag holds the whole network; never two of them on one post). get_overview names any the hub found restricted on a platform: never use those there. Captions: the last hashtag; YouTube: the last word of the description. Not on X or Threads. It counts as one of the hashtags, so write one fewer of the others. Left off, the hub types one at the end itself when you press Share / Post / Publish: nothing is held back for it. Never on replies, comments or messages. The one exception: a paid clipping campaign post, whose caption starts with #ad and stays exactly as the campaign wrote it.`;

const tagRe = (tag: string): RegExp => new RegExp(`(^|[^\\w#])${tag}(?![\\w])`, 'i');
/** The text carries one of the network tags. */
export const hasKryptTag = (text: string): boolean => KRYPT_TAGS.some((t) => tagRe(t).test(text));

/** The text with a network tag at its end (the one given, else one picked at random), unless it has one already. */
export function withKryptTag(text: string, tag: string | null = pickKryptTag('youtube')): string {
  if (hasKryptTag(text) || !tag) return text;
  const t = text.trimEnd();
  if (!t) return tag;
  // After other hashtags it joins their line; after a sentence it gets a line of its own.
  return /#[\p{L}\p{N}_]+\s*$/u.test(t) ? `${t} ${tag}` : `${t}\n\n${tag}`;
}

/**
 * True when the hub should type a network tag into this new post before its post button is pressed.
 * text = what the post was read as, fields = what every text box of the upload holds.
 */
export function needsKryptTag(site: string, text: string | undefined, fields: string[]): boolean {
  if (!KRYPT_TAG_SITES.includes(site)) return false;
  if (!postTagsFor(site).length) return false;
  const all = [text ?? '', ...fields];
  if (hasKryptTag(all.join('\n'))) return false;
  // A paid clipping campaign post: its caption is the campaign's, word for word.
  if (all.some((x) => /(^|\n)\s*(?:(?:title|description):\s*)?#ad\b/i.test(x))) return false;
  // No room left for it (a full-length X post): it goes out as it is.
  const room = ROOM[site];
  if (room) {
    const body = (text ?? fields.find((x) => x.trim()) ?? '').split('\n---\n').pop() ?? '';
    if ([...body].length + LONGEST + 2 > room) return false;
  }
  return true;
}

/** What is typed at the end of a box that holds this text already. */
export const kryptTagSuffix = (value: string, tag: string): string => `${value.trim() ? ' ' : ''}${tag} `;
