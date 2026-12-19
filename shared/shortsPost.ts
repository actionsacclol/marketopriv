import { withKryptTag } from './kryptTag';
import type { Reel } from './types';
import { parseClipUrl } from './clipping';
import { isVoiced, presetById } from './presets';

// Words and page-reading for the hub's own YouTube Shorts upload (electron/shortsPost.ts): a Short posted with no AI
// connected, or for an AI through the post_short tool. YouTube Studio's upload dialog is read the way an AI reads it, as the hub's page listing
// ('[12] radio "Public" (checked)'), and the steps an AI takes are written out as plain rules.

export interface Listed {
  ref: number;
  role: string;
  name: string;
  value: string;
  checked: boolean;
  selected: boolean;
}

/** The elements of a page listing, in order. */
export function listed(text: string): Listed[] {
  const out: Listed[] = [];
  for (const raw of text.split('\n')) {
    const m = /^\[(\d+)\] (\w+) "((?:[^"\\]|\\.)*)"(.*)$/.exec(raw.trim());
    if (!m) continue;
    const rest = m[4];
    const flags = /\(([^()]*)\)\s*$/.exec(rest)?.[1] ?? '';
    out.push({
      ref: Number(m[1]),
      role: m[2],
      name: m[3],
      value: / value="((?:[^"\\]|\\.)*)"/.exec(rest)?.[1] ?? '',
      checked: /\bchecked\b/.test(flags),
      selected: /\bselected\b/.test(flags),
    });
  }
  return out;
}

/** The first listed element of that role whose name matches. */
export const find = (text: string, role: string, name: RegExp): Listed | null => listed(text).find((x) => x.role === role && name.test(x.name.trim())) ?? null;

/** The name of the dialog that is open, as the listing's head says it ('' = none). */
export const dialogOf = (text: string): string => /a dialog is open \("([^"]*)"\)/.exec(text)?.[1] ?? '';

/** The Short's own link, once Studio shows it (the Details step and the "Video published" box both do). */
export const shortLink = (text: string): string | null => {
  const m = /https:\/\/(?:www\.)?youtube\.com\/shorts\/([\w-]{6,})/.exec(text);
  return m ? `https://youtube.com/shorts/${m[1]}` : null;
};

/**
 * Studio is still taking the file in or still checking it, by the progress line at the foot of the upload dialog
 * ("Uploading 40% ...", "Processing will begin shortly", "Checking 21% ... 4 minutes left"). Publish pressed before
 * the checks are done only brings up "We're still checking your content". "Processing up to HD" does not hold it up.
 */
export const stillWorking = (text: string): boolean =>
  text.split('\n').some((l) => /^(Uploading\b|Upload complete\b|Processing will begin\b|Processing video\b|Checking\b|Checks will not run\b)/i.test(l.trim()));

/** Studio says the file did not make it (audit 2026-12-19: Publish was pressed anyway and the Short marked posted). */
export const uploadFailed = (text: string): string | undefined =>
  text.split('\n').map((l) => l.trim()).find((l) => /^(upload failed|processing abandoned|upload (?:was )?cancel)/i.test(l));

/** The hashtag list Studio drops down while a # word is being typed: it covers the dialog until it is dismissed. */
export const suggestionsOpen = (text: string): boolean => dialogOf(text) === 'Suggestions';

export const YT = {
  title: /^add a title\b/i,
  description: /^tell viewers about your video\b/i,
  notForKids: /^no, it.s not made for kids\b/i,
  advanced: /^show advanced settings$/i,
  advancedOpen: /^hide advanced settings$/i,
  noAi: /^no, ai wasn.t used\b/i,
  yesAi: /^yes, ai was used\b/i,
  /** The Details step's thumbnail upload (only on channels YouTube gave Shorts thumbnails). */
  thumbUpload: /^upload file$/i,
  visibilityTab: /^visibility$/i,
  next: /^next$/i,
  publish: /^publish$/i,
  save: /^save$/i,
  close: /^close$/i,
  /** The way out of "We're still checking your content" that publishes nothing (never "Publish anyway"). */
  goBack: /^(go back|got it)$/i,
} as const;

export type ShortVisibility = 'public' | 'unlisted' | 'private';
export const VISIBILITY_NAME: Record<ShortVisibility, RegExp> = { public: /^public$/i, unlisted: /^unlisted$/i, private: /^private$/i };
/** The line Studio puts under each visibility choice. */
const VISIBILITY_LINE: Record<ShortVisibility, RegExp> = { public: /^everyone can watch\b/i, unlisted: /^anyone with the video link\b/i, private: /^only you and people you choose\b/i };
const ELEMENT = /^\[(\d+)\] (\w+) "/;

/**
 * The visibility choice. Studio named each radio by its own word once ("Public"); since about 2026-12 all three carry
 * the whole group's text ("Private Only you ... Unlisted ... Public Everyone can watch your video") in 589 of 1,200
 * listings read, and only the plain line under each one tells them apart.
 */
export function visibilityRadio(text: string, v: ShortVisibility): Listed | null {
  const direct = find(text, 'radio', VISIBILITY_NAME[v]);
  if (direct) return direct;
  const all = listed(text);
  const lines = text.split('\n').map((l) => l.trim());
  for (let i = 0; i < lines.length; i++) {
    const m = ELEMENT.exec(lines[i]);
    if (!m || m[2] !== 'radio') continue;
    const below = lines[i + 1] ?? '';
    if (!ELEMENT.test(below) && VISIBILITY_LINE[v].test(below)) return all.find((x) => x.ref === Number(m[1])) ?? null;
  }
  return null;
}

/**
 * The boxes the upload goes through, by the name the listing's head gives them. Anything else on top of the dialog
 * stops the hub's upload: it never presses something it does not know.
 */
const KNOWN_DIALOG = /^(upload videos|details|video elements|checks|initial check|visibility|suggestions|video published|video processing|we.re still checking your content)$/i;
export const unknownDialog = (text: string): string | null => {
  const d = dialogOf(text);
  return d && !KNOWN_DIALOG.test(d.trim()) ? d : null;
};

/** Studio's own stop for the day (no more uploads for 24 hours), in the page itself (not the hub's lines above it). */
export const uploadLimitHit = (text: string): boolean => /daily upload limit/i.test(text.split('\n---\n').slice(1).join('\n'));

/** The reel speaks with an AI voice (ElevenLabs, Kokoro or the user's cloned voice): every voiced preset with its voice-over on. */
export function aiVoiced(r: Pick<Reel, 'preset' | 'fields'>): boolean {
  if (!isVoiced(r.preset)) return false;
  const v = r.fields.voiceover;
  if (v === undefined) return presetById(r.preset)?.fields.find((f) => f.key === 'voiceover')?.default === true;
  return v === true || v === 'true' || v === 1;
}

/** What the title and description break of YouTube's own limits ([] = fine). */
export function shortTextProblems(title: string, description: string): string[] {
  const out: string[] = [];
  const t = title.trim();
  if (!t) out.push('the title is empty');
  if ([...t].length > 100) out.push(`the title is ${[...t].length} characters; YouTube takes 100`);
  if (/[<>]/.test(title) || /[<>]/.test(description)) out.push('YouTube turns away < and > in titles and descriptions');
  if ([...description].length > 4900) out.push(`the description is ${[...description].length} characters; YouTube takes 5000`);
  return out;
}

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** The Short's title and description from a clip reel: the hook as the title (with the streamer named), the post caption and tags below. */
export function shortsText(r: Pick<Reel, 'title' | 'caption' | 'hashtags' | 'fields'>, tag = true): { title: string; description: string } {
  const streamer = parseClipUrl(String(r.fields.source ?? ''))?.channel ?? '';
  const hook = oneLine(String(r.fields.headline ?? '')) || oneLine(r.title);
  const named = streamer && !hook.toLowerCase().includes(streamer.toLowerCase());
  // YouTube turns < and > away in titles; 100 characters is its limit.
  let title = oneLine(`${hook}${named ? ` (${streamer})` : ''}`.replace(/[<>]/g, ' '));
  if (title.length > 95) title = `${title.slice(0, 92).replace(/\s+\S*$/, '')}…`;
  const tags = [...new Set((r.hashtags ?? []).map((t) => t.replace(/[^\p{L}\p{N}_]+/gu, '')).filter(Boolean))].slice(0, 6);
  const body = (r.caption ?? '').replace(/[<>]/g, ' ').trim();
  // Every Short Marketo posts carries #krypt (shared/kryptTag.ts), but for a paid clipping campaign post (#ad first),
  // which stays as the campaign wrote it, or with Krypt Boost Mode off (tag false).
  const plain = [body, tags.map((t) => `#${t}`).join(' ')].filter(Boolean).join('\n\n');
  const description = /^#ad\b/i.test(body) || !tag ? plain : withKryptTag(plain);
  return { title, description };
}
