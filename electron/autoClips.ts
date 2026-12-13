import fs from 'node:fs';
import path from 'node:path';
import * as store from './store';
import * as clips from './clips';
import * as browser from './browser';
import * as shorts from './shortsPost';
import type { AutoClipStatus, ClipListing, IgAccount, Reel } from '../shared/types';
import { clipKey, sameMoment, spanOf } from '../shared/clipping';
import { localDate } from '../shared/warmup';
import { AUTO_CLIPS_GAP_MIN, captionFor, captionsIn, clipSeed, cleanAutoClips, coverWords, framingFor, hookFor, lookFor, rankClips, soften, seedOf, spanFor, speechSkipReason, spreadClips, type FaceBox } from '../shared/autoClips';

// Stream clips with no AI connected (Setup > No AI clips). For each account that has streamers set on the Styles
// page, the hub makes the day's clip reels itself: it reads the streamers' top clips, takes the most-viewed one no
// reel uses yet, saves and captions it, frames it around the streamer's face, renders it and draws its cover. Each
// step is the same tool an AI would call, run by the hub; the choices an AI would make are plain rules
// (shared/autoClips.ts). The reels land in the Library, rendered, with their caption: ready to post.

type Run = (name: string, args: unknown, onProgress?: (fraction: number, message: string) => void) => Promise<{ ok: boolean; text: string }>;

interface Deps {
  run: Run;
  log(level: 'info' | 'warn' | 'error', message: string): void;
  /** An AI run is working in this hub: its renders come first. */
  busy(): boolean;
  onStatus(s: AutoClipStatus): void;
}


let deps: Deps | null = null;
let status: AutoClipStatus = { working: false, note: '' };
let working = false;

const say = (note: string, isWorking = working): void => {
  status = { working: isWorking, note, at: new Date().toISOString() };
  deps?.onStatus(status);
};

export const state = (): AutoClipStatus => status;

export function init(d: Deps): void {
  deps = d;
  // A look every ten minutes; the first a little after the hub is up.
  setTimeout(() => void tick(), 90_000).unref();
  setInterval(() => void tick(), 10 * 60_000).unref();
}

const settings = (): ReturnType<typeof cleanAutoClips> => cleanAutoClips(store.get().settings.autoClips);

/** Accounts the hub clips for: not paused, with streamers set. */
const accounts = (): IgAccount[] => store.get().igAccounts.filter((a) => a.status !== 'paused' && (a.clipping?.sources?.length ?? 0) > 0);

const madeFor = (a: IgAccount): Reel[] => store.get().reels.filter((r) => r.autoFor === a.handle);

/** Made but never rendered (a render that failed or ran into another one): tried again before a new clip is made. */
const unrendered = (a: IgAccount): Reel | undefined => madeFor(a).find((r) => !r.renderPath && r.status === 'draft' && !!r.fields.video);

/** Clips passed over or that failed to save (clip key -> when): not downloaded again for 3 days (release audit). */
const passed = new Map<string, number>();
const PASS_DAYS = 3;
const passOver = (url: string): void => {
  passed.set(clipKey(url) ?? url, Date.now());
  for (const [k, at] of passed) if (Date.now() - at > PASS_DAYS * 86_400_000) passed.delete(k);
};
const wasPassed = (url: string): boolean => {
  const at = passed.get(clipKey(url) ?? url);
  return !!at && Date.now() - at < PASS_DAYS * 86_400_000;
};

/** After a make that failed: no new try for this long (it was tried again every 10 minutes). */
const MAKE_RETRY_MIN = 60;
let lastMakeFail = 0;

/** The account that is owed a clip now (fewest made today first), or null. */
function owed(): IgAccount | null {
  const s = settings();
  const today = localDate();
  const now = Date.now();
  const list = accounts()
    .map((a) => {
      // A clip counts once it rendered (or while it is new and may still render): a lost render does not use up the day.
      const mine = madeFor(a).filter((r) => !!r.renderPath || Date.now() - (Date.parse(r.createdAt) || 0) < 30 * 60_000);
      return { a, today: mine.filter((r) => localDate(r.createdAt) === today).length, last: Math.max(0, ...mine.map((r) => Date.parse(r.createdAt) || 0)) };
    })
    .filter((x) => x.today < s.perDay && now - x.last >= AUTO_CLIPS_GAP_MIN * 60_000)
    .sort((x, y) => x.today - y.today || x.last - y.last);
  return list[0]?.a ?? null;
}

async function tick(): Promise<void> {
  if (!deps || working || !settings().on || deps.busy()) return;
  // A finished clip that can go up now goes first; otherwise the next clip is made.
  if (settings().shorts && Date.now() - lastPostFail > POST_RETRY_MIN * 60_000 && nextToPost()) return void (await postNext().catch(() => {}));
  if (Date.now() - lastMakeFail < MAKE_RETRY_MIN * 60_000) return;
  // A clip whose render failed goes first.
  const stuck = accounts().map((x) => ({ a: x, r: unrendered(x) })).find((x) => x.r);
  if (stuck?.r) {
    await renderAgain(stuck.a, stuck.r).catch(() => {
      lastMakeFail = Date.now();
    });
    return;
  }
  const a = owed();
  if (a)
    await make(a.handle).catch(() => {
      lastMakeFail = Date.now();
    });
}

/** Render (and draw the cover of) a clip reel the hub made whose render failed before. */
async function renderAgain(a: IgAccount, r: Reel): Promise<void> {
  const d = deps!;
  working = true;
  try {
    say(`Rendering "${r.title}" again`);
    const rendered = await d.run('render_reel', { id: r.id }, (f) => say(`Rendering "${r.title}" (${Math.round(f * 100)}%)`));
    if (!rendered.ok) {
      d.log('warn', `[no-AI clips] "${r.title}" still did not render: ${rendered.text.slice(0, 160)}`);
      say(`"${r.title}" did not render; the hub tries again later.`, false);
      throw new Error(rendered.text);
    }
    const seed = clipSeed(a.id, clipKey(String(r.fields.source ?? '')) ?? r.id);
    const look = lookFor(seed);
    const cover = await d.run('render_cover', { id: r.id, text: coverWords(r.title.replace(/^[^:]*:\s*/, ''), r.title.split(':')[0] ?? '', seed), place: look.coverPlace, color: look.coverColor });
    if (!cover.ok) d.log('warn', `[no-AI clips] no cover for "${r.title}": ${cover.text.slice(0, 160)}`);
    d.log('info', `[no-AI clips] "${r.title}" rendered on a second try for ${a.handle}.`);
    say(`Rendered "${r.title}" for ${a.handle}.`, false);
  } finally {
    working = false;
  }
}

// ── Posting them as YouTube Shorts ───────────────────────────────────────────

/** After a post that failed (Chrome not open, not signed in, a dialog it did not know): no new try for this long. */
const POST_RETRY_MIN = 60;
let lastPostFail = 0;

/** The oldest finished clip the hub made that can go up as a Short right now, with its account. */
function nextToPost(): { a: IgAccount; r: Reel } | null {
  for (const a of accounts()) {
    const mine = madeFor(a)
      .filter((r) => r.renderPath && !r.shortsUrl && !r.autoPostTried)
      .sort((x, y) => (Date.parse(x.createdAt) || 0) - (Date.parse(y.createdAt) || 0));
    const r = mine.find((x) => !shorts.holdFor(a, x));
    if (r) return { a, r };
  }
  return null;
}

/** Why nothing can be posted right now, for the status line. */
function whyNoPost(): string {
  const list = accounts();
  if (!list.length) return 'No account has streamers to clip yet.';
  for (const a of list) {
    const r = madeFor(a).find((x) => x.renderPath && !x.shortsUrl && !x.autoPostTried);
    if (r) return `"${r.title}" cannot go up for ${a.handle} yet: ${shorts.holdFor(a, r) ?? ''}`;
  }
  return 'No finished clip is waiting to be posted.';
}

/** Post the next finished clip as a YouTube Short. Returns what happened in a line. */
export async function postNext(): Promise<string> {
  if (!deps) throw new Error('The hub is still starting.');
  if (working) throw new Error('The hub is busy with a clip right now.');
  if (deps.busy()) throw new Error('An AI run is working in the hub: the Short goes up after it.');
  if (browser.kryptSweepGoing() || browser.agentIdleMinutes() < 3) throw new Error('The browser tabs are in use right now: try again in a few minutes.');
  const next = nextToPost();
  if (!next) {
    const why = whyNoPost();
    say(why, false);
    throw new Error(why);
  }
  const d = deps;
  working = true;
  try {
    const res = await shorts.postShort(next.r.id, next.a.handle, 'public', (note) => say(note));
    if (res.ok && res.url) {
      const marked = await d.run('mark_posted', { id: next.r.id, url: res.url, platform: 'youtube', handle: next.a.handle });
      if (!marked.ok) d.log('warn', `[no-AI clips] "${next.r.title}" is up (${res.url}) but could not be marked posted: ${marked.text.slice(0, 160)}`);
    }
    if (!res.ok) lastPostFail = Date.now();
    d.log(res.ok ? 'info' : 'warn', `[no-AI clips] ${res.ok ? res.note : `Short not posted: ${res.note}`}`);
    working = false;
    say(res.ok ? res.note : `Not posted: ${res.note}`, false);
    if (!res.ok) throw new Error(res.note);
    return res.note;
  } finally {
    working = false;
  }
}

interface Saved {
  path: string;
  site: 'twitch' | 'kick' | 'youtube';
  channel: string;
  url: string;
  title: string;
  seconds: number;
  size: { w: number; h: number };
  captions: string;
  repeats: string[];
  face: FaceBox | null;
}

const removeFile = (file: string): void => {
  try {
    // Only a clip the hub just saved itself, in its own Clips folder.
    if (path.dirname(file) === path.join(store.get().settings.outputDir, 'Clips')) fs.unlinkSync(file);
  } catch {
    // Left where it is.
  }
};

/** Make one clip reel for an account now. Returns what happened in a line; throws only when nothing could be made. */
export async function make(handle?: string): Promise<string> {
  if (!deps) throw new Error('The hub is still starting.');
  if (working) throw new Error('A clip is being made right now.');
  const a = handle ? store.findAccount(handle) : (owed() ?? accounts()[0]);
  if (!a) throw new Error('No account has streamers to clip yet. Pick them on the Styles page (Stream clips).');
  if (!a.clipping?.sources?.length) throw new Error(`${a.handle} has no streamers to clip yet. Pick them on the Styles page (Stream clips).`);
  const d = deps;
  working = true;
  try {
    say(`Reading the top clips for ${a.handle}`);
    const range = a.clipping.range ?? 'day';
    const all: ClipListing[] = [];
    const failed: string[] = [];
    for (const s of a.clipping.sources) {
      try {
        all.push(...(await clips.findClips(s, range)));
      } catch (e) {
        failed.push(`${s.channel}: ${(e as Error).message}`);
      }
    }
    // Used: a reel has this clip, or another clip of the same moment of the stream.
    const usedList = clips.usedClips();
    const usedKeys = new Set(usedList.map((u) => u.key));
    const isUsed = (c: ClipListing): boolean => {
      if (usedKeys.has(clipKey(c.url) ?? '') || wasPassed(c.url)) return true;
      const span = c.moment ? spanOf(c.moment, 0, c.seconds ?? 30) : null;
      return !!span && usedList.some((u) => u.span && sameMoment(span, u.span));
    };
    // In this account's own order, so installs clipping the same streamer do not all make the same Short.
    const ranked = spreadClips(rankClips(all, isUsed), a.id);
    if (!ranked.length) {
      const why = failed.length ? `the clips pages could not be read (${failed.join('; ').slice(0, 200)})` : all.length ? 'every top clip is already used or left out' : 'the streamers have no clips in that range';
      throw new Error(`No clip to make for ${a.handle}: ${why}.`);
    }
    // The first few, best first: a clip that turns out to be a moment already used (by what is said) is passed over.
    let lastWhy = '';
    for (const c of ranked.slice(0, 4)) {
      if (wasPassed(c.url)) continue;
      if (d.busy()) throw new Error('An AI run started: the hub makes its clip after it.');
      say(`Saving "${c.title || 'clip'}" by ${c.channel}`);
      const got = await d.run('auto_clip', { url: c.url }, (f, m) => say(`${m} (${c.channel})`));
      if (!got.ok) {
        lastWhy = got.text.slice(0, 200);
        d.log('warn', `[no-AI clips] ${c.url} could not be saved: ${lastWhy}`);
        passOver(c.url);
        continue;
      }
      const s = JSON.parse(got.text) as Saved;
      const stop = s.repeats.length ? `the same moment as ${s.repeats[0]}` : speechSkipReason(s.captions);
      if (stop || s.site === 'youtube') {
        lastWhy = stop ?? 'not a stream clip';
        d.log('info', `[no-AI clips] passed over ${c.url}: ${lastWhy}`);
        passOver(c.url);
        removeFile(s.path);
        continue;
      }
      return await build(a, c, s);
    }
    throw new Error(`No clip made for ${a.handle}: ${lastWhy || 'the top clips could not be used'}.`);
  } catch (e) {
    const msg = (e as Error).message;
    d.log('warn', `[no-AI clips] ${msg}`);
    working = false;
    say(msg, false);
    throw e;
  } finally {
    working = false;
  }
}

async function build(a: IgAccount, c: ClipListing, s: Saved): Promise<string> {
  const d = deps!;
  const seed = clipSeed(a.id, clipKey(s.url) ?? s.url);
  const look = lookFor(seed);
  const title = s.title || c.title;
  const framing = framingFor(s.face, s.size);
  const span = spanFor(s.seconds, s.captions, seed);
  const lines = captionsIn(s.captions, span.start, span.seconds);
  const site = s.site === 'kick' ? 'kick' : 'twitch';
  const post = captionFor(title, s.channel, site, seed);
  const caption = soften(post.caption);
  const hashtags = post.hashtags;
  const { reel } = store.createReel('clip', `${s.channel}: ${title || 'clip'}`.slice(0, 80), {
    video: s.path,
    source: s.url,
    fit: 'split',
    cam: framing.cam,
    game: framing.game,
    sound: true,
    zoom: look.zoom,
    // No zoom punches: split framing (always used here) does not draw them.
    start: span.start,
    seconds: span.seconds,
    look: look.look,
    accent: look.accent,
    headline: soften(hookFor(title, s.channel, seed)),
    captions: soften(lines),
    // Only the clip: no end card, logo, link or small print.
    cta: '',
    cta_sub: '',
    cta_seconds: 0,
    logo: 'none',
    disclaimer: '',
  });
  store.updateReel(reel.id, { caption, hashtags, style: 'clipping', autoFor: a.handle });
  say(`Rendering "${reel.title}"`);
  const rendered = await d.run('render_reel', { id: reel.id }, (f) => say(`Rendering "${reel.title}" (${Math.round(f * 100)}%)`));
  if (!rendered.ok) throw new Error(`"${reel.title}" was made but did not render: ${rendered.text.slice(0, 200)}`);
  say(`Drawing the cover of "${reel.title}"`);
  const cover = await d.run('render_cover', { id: reel.id, text: coverWords(title, s.channel, seed), place: look.coverPlace, color: look.coverColor });
  if (!cover.ok) d.log('warn', `[no-AI clips] no cover for "${reel.title}": ${cover.text.slice(0, 160)}`);
  const how = framing.kind === 'webcam' ? 'webcam on top' : framing.kind === 'person' ? 'cut around the streamer' : 'no face found, middle of the frame';
  const done = `Made "${reel.title}" for ${a.handle} (${span.seconds}s, ${how}, ${c.views !== null ? `${c.views.toLocaleString('en-US')} views on ${site === 'kick' ? 'Kick' : 'Twitch'}` : 'views unknown'}). It is in Create, Library, ready to post.`;
  d.log('info', `[no-AI clips] ${done}`);
  working = false;
  say(done, false);
  return done;
}
