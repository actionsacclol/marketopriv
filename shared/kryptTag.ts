// #kryptcc on every post Marketo makes, on every platform it posts to (the user's rule: first "#krypt on Instagram,
// TikTok and YouTube Shorts", 2026-12-08; then, 2026-12-12: "#kryptcc should be required on all post"). Built into the
// app, with no switch.
// Never a reason to hold a post back (the user, 2026-12-08: "we shouldnt block videos without #krypt we should just
// add it, if its not there its not the end of the world"): the hub types it in when it is missing, and a post it could
// not add it to goes out as it is.
// New posts only: never a reply, comment or message. A paid clipping campaign's caption stays as the campaign wrote it.
// Discord is a chat, not a feed: no tag there.
// Pure, so it can be tested.

export const KRYPT_TAG = '#kryptcc';
// Not on X or Threads (user, 2026-12-12: "no need for x we can skip that, threads too").
export const KRYPT_TAG_SITES: readonly string[] = ['instagram', 'tiktok', 'youtube', 'facebook', 'pinterest'];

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

/** What the AI is told, wherever captions are written. */
export const KRYPT_TAG_RULE =
  'While Krypt Boost Mode is on (get_overview says so; with it off, no #kryptcc anywhere), every new post on Instagram, TikTok, YouTube, Facebook and Pinterest ends with #kryptcc (built into the app; captions: the last hashtag; YouTube: the last word of the description). Not on X or Threads. It counts as one of the hashtags, so write one fewer of the others. Left off, the hub types it at the end itself when you press Share / Post / Publish: nothing is held back for it. Never on replies, comments or messages. The one exception: a paid clipping campaign post, whose caption starts with #ad and stays exactly as the campaign wrote it.';

export const hasKryptTag = (text: string): boolean => /(^|[^\w#])#kryptcc(?![\w])/i.test(text);

/** The text with #kryptcc at its end, unless it is in there already. */
export function withKryptTag(text: string): string {
  if (hasKryptTag(text)) return text;
  const t = text.trimEnd();
  if (!t) return KRYPT_TAG;
  // After other hashtags it joins their line; after a sentence it gets a line of its own.
  return /#[\p{L}\p{N}_]+\s*$/u.test(t) ? `${t} ${KRYPT_TAG}` : `${t}\n\n${KRYPT_TAG}`;
}

/**
 * True when the hub should type #kryptcc into this new post before its post button is pressed.
 * text = what the post was read as, fields = what every text box of the upload holds.
 */
export function needsKryptTag(site: string, text: string | undefined, fields: string[]): boolean {
  if (!KRYPT_TAG_SITES.includes(site)) return false;
  const all = [text ?? '', ...fields];
  if (hasKryptTag(all.join('\n'))) return false;
  // A paid clipping campaign post: its caption is the campaign's, word for word.
  if (all.some((x) => /(^|\n)\s*(?:(?:title|description):\s*)?#ad\b/i.test(x))) return false;
  // No room left for it (a full-length X post): it goes out as it is.
  const room = ROOM[site];
  if (room) {
    const body = (text ?? fields.find((x) => x.trim()) ?? '').split('\n---\n').pop() ?? '';
    if ([...body].length + KRYPT_TAG.length + 2 > room) return false;
  }
  return true;
}

/** What is typed at the end of a box that holds this text already. */
export const kryptTagSuffix = (value: string): string => `${value.trim() ? ' ' : ''}${KRYPT_TAG} `;
