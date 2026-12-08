// #krypt on every post Marketo makes on Instagram, TikTok and YouTube Shorts (the user's rule, 2026-12-08: "for every
// post on instagram and tiktok and youtube shorts, we should add #krypt for every post users do from marketo").
// Never a reason to hold a post back (the user, the same day: "we shouldnt block videos without #krypt we should just
// add it, if its not there its not the end of the world"): the hub types it in when it is missing, and a post it could
// not add it to goes out as it is.
// Pure, so it can be tested.

export const KRYPT_TAG = '#krypt';
export const KRYPT_TAG_SITES: readonly string[] = ['instagram', 'tiktok', 'youtube'];

/** The box of an upload the tag goes into, by its name on each site. */
export const KRYPT_TAG_BOX: Record<string, RegExp> = {
  instagram: /caption/i,
  tiktok: /caption|description/i,
  youtube: /description|tell viewers/i,
};

/** What the AI is told, wherever captions are written. */
export const KRYPT_TAG_RULE =
  'Every post on Instagram, TikTok and YouTube Shorts ends with #krypt (Instagram and TikTok: the last hashtag of the caption; YouTube: the last word of the description). It counts as one of the hashtags, so write one fewer of the others. Left off, the hub types it at the end of the caption itself when you press Share / Post / Publish: nothing is held back for it. The one exception: a paid clipping campaign post, whose caption starts with #ad and stays exactly as the campaign wrote it.';

export const hasKryptTag = (text: string): boolean => /(^|[^\w#])#krypt(?![\w])/i.test(text);

/** The text with #krypt at its end, unless it is in there already. */
export function withKryptTag(text: string): string {
  if (hasKryptTag(text)) return text;
  const t = text.trimEnd();
  if (!t) return KRYPT_TAG;
  // After other hashtags it joins their line; after a sentence it gets a line of its own.
  return /#[\p{L}\p{N}_]+\s*$/u.test(t) ? `${t} ${KRYPT_TAG}` : `${t}\n\n${KRYPT_TAG}`;
}

/**
 * True when the hub should type #krypt into this upload before its post button is pressed.
 * text = what the post was read as, fields = what every text box of the upload holds.
 */
export function needsKryptTag(site: string, text: string | undefined, fields: string[], longVideo = false): boolean {
  if (!KRYPT_TAG_SITES.includes(site) || longVideo) return false;
  const all = [text ?? '', ...fields];
  if (hasKryptTag(all.join('\n'))) return false;
  // A paid clipping campaign post: its caption is the campaign's, word for word.
  return !all.some((x) => /(^|\n)\s*(?:(?:title|description):\s*)?#ad\b/i.test(x));
}

/** What is typed at the end of a box that holds this text already. */
export const kryptTagSuffix = (value: string): string => `${value.trim() ? ' ' : ''}${KRYPT_TAG} `;
