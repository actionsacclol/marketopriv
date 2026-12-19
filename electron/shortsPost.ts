import fs from 'node:fs';
import path from 'node:path';
import * as store from './store';
import * as browser from './browser';
import type { IgAccount, Reel } from '../shared/types';
import { siteOn } from '../shared/warmup';
import { withKryptTag } from '../shared/kryptTag';
import { YT, dialogOf, find, listed, shortLink, shortsText, stillWorking, suggestionsOpen, uploadFailed, unknownDialog, uploadLimitHit, visibilityRadio, type ShortVisibility } from '../shared/shortsPost';

// A reel published as a YouTube Short by the hub itself: for an AI through the post_short tool (the AI writes the
// title and description, the hub does the ~30 clicks of Studio's upload dialog), and with no AI connected for clip
// reels (Setup > No AI clips). The steps are the ones an AI takes in YouTube Studio's upload dialog, in the same order
// and through the same guarded calls (so the day's Shorts limit, the spacing between posts, the pauses, a paused
// account, the channel switch and the user's approvals all hold): attach the file, title, description, "not made for
// kids", the AI-use question (No, unless the AI says realistic AI-made people or events, or a voice imitating a real person), the reel's own cover, Visibility, Publish, then
// the link goes into the post log. Anything it does not recognise stops it: Studio keeps the upload as a draft,
// nothing is published, the reel is not tried again that day, and the AI is told what the page showed.

const HUB = 'Krypt Marketo';
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export interface ShortResult {
  ok: boolean;
  url?: string;
  note: string;
}

export interface ShortOpts {
  /** The AI's title and description (post_short). Left out, they come from the reel (No AI clips). */
  title?: string;
  description?: string;
  /** The AI says AI made something in it the hub cannot see (generated footage, a voice inside a clip's own sound). Only ever turns the answer to Yes. */
  aiUsed?: boolean;
  /** The AI app that asked (post_short): the Publish click goes through the user's approvals like its own click would. */
  byAi?: string;
}

/** Reel -> the day a try on it failed (not tried again that day), kept while the hub runs. */
const failed = new Map<string, string>();
const today = (): string => new Date().toLocaleDateString('en-CA');
export const triedToday = (reelId: string): boolean => {
  if (failed.get(reelId) === today()) return true;
  try {
    return (store.findReel(reelId).autoPostFailed ?? []).includes(today());
  } catch {
    return false;
  }
};
/** After failed tries on this many days the reel waits for the user (each try can leave a draft in Studio). */
const MAX_FAIL_DAYS = 2;

/** Why this reel cannot go up as a Short for this account now (null = it can). */
export function holdFor(a: IgAccount, r: Reel, byAi = false): string | null {
  if (!siteOn(a, 'youtube')) return `YouTube is not switched on for ${a.handle} (Accounts page).`;
  if (r.shortsUrl) return 'It is already a Short.';
  if (r.autoPostTried) return 'Publish was already pressed for it once (check YouTube Studio).';
  if (!r.renderPath || !fs.existsSync(r.renderPath)) return 'Its rendered video is gone: render it again.';
  if (triedToday(r.id)) return 'A try on it failed earlier today.';
  if ((r.autoPostFailed?.length ?? 0) >= MAX_FAIL_DAYS) return `Tries on it failed on ${r.autoPostFailed!.length} days: look at YouTube Studio's drafts, then post it by hand.`;
  // Approvals on: the hub's own Publish would wait for a press nobody is there to make, and leave a draft each day.
  // (An AI's post_short waits for the user's answer like the AI's own Publish click does.)
  if (!byAi && store.get().settings.askApproval) return 'Approvals are on (Setup): the hub does not post Shorts by itself then. Post it by hand, or switch approvals off.';
  return browser.ytPostHold(a);
}

type Say = (note: string) => void;

/** Publish a rendered reel as a YouTube Short for the account. Never throws: the result says what happened. */
export function postShort(reelId: string, handle: string, visibility: ShortVisibility = 'public', say: Say = () => {}, opts: ShortOpts = {}): Promise<ShortResult> {
  /** The last page the hub read, for the answer when it stops. */
  const seen = { page: '', uploaded: false };
  return browser.asHub('a Short', async () => {
    try {
      return await run(reelId, handle, visibility, say, opts, seen);
    } catch (e) {
      // Only a try that got the file into Studio counts: it left a draft there, so the reel waits until tomorrow.
      if (seen.uploaded) {
        failed.set(reelId, today());
        try {
          const r = store.findReel(reelId);
          const days = r.autoPostFailed ?? [];
          if (!days.includes(today())) store.updateReel(reelId, { autoPostFailed: [...days, today()].slice(-5) });
        } catch {
          /* the reel is gone */
        }
      }
      const why = (e as Error).message.replace(/\s+/g, ' ').slice(0, 300);
      if (!opts.byAi) return { ok: false, note: why };
      // The AI gets what the page showed, so it can finish the draft by hand or say what YouTube wanted.
      const where = seen.uploaded
        ? 'Nothing was published. The upload is in YouTube Studio as a draft and its dialog is still open as listed below: finish it by hand (browser_snapshot site "youtube", then the remaining steps and Publish) or leave it and say so in the report. Do not call post_short for this reel again today.'
        : 'Nothing was uploaded.';
      const page = seen.page ? `\nWhat YouTube Studio showed last:\n${seen.page.slice(0, 4000)}` : '';
      return { ok: false, note: `post_short stopped: ${why}\n${where}${page}` };
    }
  });
}

class Stop extends Error {}
const stop = (why: string): never => {
  throw new Stop(why);
};
const flat = (s: string): string => s.replace(/\s+/g, ' ').slice(0, 220);
const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

async function run(reelId: string, handle: string, visibility: ShortVisibility, say: Say, opts: ShortOpts, seen: { page: string; uploaded: boolean }): Promise<ShortResult> {
  const a = store.findAccount(handle);
  const reel = store.findReel(reelId);
  const hold = holdFor(a, reel, !!opts.byAi);
  if (hold) return { ok: false, note: hold };
  const boost = store.get().settings.kryptBoost !== false;
  const own = shortsText(reel, boost);
  // The AI's words as it wrote them; the hub only adds one Krypt Network tag (not on a #ad campaign post, not with Boost off).
  const title = opts.title !== undefined ? oneLine(opts.title) : own.title;
  const given = opts.description?.trim();
  const description = given === undefined ? own.description : boost && !/^#ad\b/i.test(given) ? withKryptTag(given) : given;
  // YouTube's AI-use question: Yes only for realistic synthetic people or events, or a voice imitating a real person
  // (the AI says so with ai_used). Text-to-speech narration over our own footage, AI scripts and captions: No (the user,
  // 2026-12-19, keeping the rule from before post_short).
  const yesAi = !!opts.aiUsed;
  const cover = store.get().settings.covers !== false && reel.cover?.path && fs.existsSync(reel.cover.path) ? reel.cover.path : null;
  const client = opts.byAi ?? HUB;
  const notes: string[] = [];

  /** Every page read goes through here: a box the hub does not know, or Studio's daily limit, stops the upload. */
  const look = (text: string): string => {
    seen.page = text;
    if (uploadLimitHit(text)) stop('YouTube Studio says the daily upload limit is reached: no more uploads on this channel for 24 hours.');
    const odd = unknownDialog(text);
    if (odd) stop(`YouTube Studio put up a box the hub does not know ("${odd}"), so nothing more was pressed.`);
    return text;
  };
  /** The whole dialog (a full listing: Studio's dialog scrolls, and a short one leaves out what is below). */
  const snap = async (): Promise<string> => {
    const r = await browser.toolSnapshot(a.handle, true, 'youtube');
    if (!r.ok) stop(`YouTube Studio could not be read: ${flat(r.text)}`);
    return look(r.text);
  };
  const click = async (ref: number, what: string): Promise<string> => {
    await sleep(rand(700, 1600));
    const r = await browser.toolClick(a.handle, ref, client, 'youtube');
    if (!r.ok) stop(`${what} could not be pressed: ${flat(r.text)}`);
    return look(r.text);
  };
  /**
   * Typing a # word drops down Studio's hashtag list over the dialog. Space puts it away and leaves the text as it is;
   * Escape can close the whole upload dialog (seen in runs, shared/platformQuirks.ts). Only pressed while the list is open.
   */
  const dismiss = async (text: string): Promise<string> => {
    let page = text;
    for (let i = 0; i < 3 && suggestionsOpen(page); i++) {
      await sleep(rand(400, 900));
      const r = await browser.toolPress(a.handle, 'Space', client, 'youtube');
      page = r.ok ? look(r.text) : await snap();
    }
    if (suggestionsOpen(page)) stop('YouTube Studio\'s hashtag list stayed open over the upload dialog.');
    return page;
  };
  /** Find an element in a fresh full listing, scrolling the dialog down when Studio has not drawn it yet. */
  const seek = async (role: string, name: RegExp, tries = 4): Promise<{ text: string; ref: number; checked: boolean } | null> => {
    let page = await snap();
    for (let i = 0; ; i++) {
      const hit = find(page, role, name);
      if (hit) return { text: page, ref: hit.ref, checked: hit.checked };
      if (i >= tries) return null;
      await sleep(rand(600, 1200));
      const r = await browser.toolScroll(a.handle, 'down', i % 2 ? 'small' : 'page', 'youtube');
      if (!r.ok) stop(`The upload dialog could not be scrolled: ${flat(r.text)}`);
      page = await snap();
    }
  };

  // The account's YouTube tab first: with no AI nobody else opens it, and a file only goes into a tab that is open.
  say(`Opening YouTube for ${a.handle}`);
  const opened = await browser.toolOpen(a.handle, undefined, 'youtube').catch((e: Error) => ({ ok: false, text: e.message }));
  if (!opened.ok) return { ok: false, note: flat(opened.text) };
  if (/NOT SIGNED IN|is not signed in/.test(opened.text)) return { ok: false, note: `${a.handle} is not signed in to YouTube in Chrome: sign in there, then try again.` };
  await sleep(rand(2000, 4000));

  say(`Putting "${reel.title}" into YouTube Studio for ${a.handle}`);
  // Nothing is in Studio yet when this fails (Chrome not open, signed out, the day's limit): the reel stays free for
  // the next try. After it, a failed try leaves a draft there, so the reel is not tried again that day.
  const att = await browser.toolAttach(a.handle, reel.renderPath!, `"${reel.title}" (${reel.renderPath})`, 'youtube').catch((e: Error) => ({ ok: false, text: e.message }));
  if (!att.ok) return { ok: false, note: flat(att.text) };
  seen.uploaded = true;
  let page = look(att.text);
  let link = shortLink(page);

  // Details: the title (Studio pre-fills the file name), then the description (cleared first: a channel's upload
  // defaults can pre-fill it with old text).
  for (let i = 0; i < 6 && !find(page, 'textbox', YT.title); i++) {
    await sleep(2500);
    page = await snap();
  }
  const titleBox = find(page, 'textbox', YT.title) ?? stop(`YouTube Studio's upload dialog did not show its title box (it shows "${dialogOf(page) || 'no dialog'}").`);
  say('Writing the title');
  await sleep(rand(900, 1800));
  const typedTitle = await browser.toolType(a.handle, titleBox.ref, title, { clear: true }, client, 'youtube');
  if (!typedTitle.ok) stop(`The title could not be typed: ${flat(typedTitle.text)}`);
  page = await dismiss(look(typedTitle.text));
  if (description) {
    if (!find(page, 'textbox', YT.description)) page = await snap();
    const box = find(page, 'textbox', YT.description) ?? stop('The description box ("Tell viewers about your video") was not found in the upload dialog.');
    say('Writing the description');
    await sleep(rand(900, 1800));
    const typed = await browser.toolType(a.handle, box.ref, description, { clear: true }, client, 'youtube');
    if (!typed.ok) stop(`The description could not be typed: ${flat(typed.text)}`);
    page = await dismiss(look(typed.text));
  }

  // Audience: required before Studio lets the video go out.
  say('Setting the audience');
  const kids = (await seek('radio', YT.notForKids)) ?? stop('The "No, it\'s not made for kids" choice was not found in the upload dialog.');
  if (!kids.checked) await click(kids.ref, 'The audience choice');
  page = await snap();
  if (!find(page, 'radio', YT.notForKids)?.checked) stop('The "No, it\'s not made for kids" choice did not take.');
  link = shortLink(page) ?? link;

  // YouTube's AI-use question, under the advanced settings: Yes only when the AI said ai_used, No otherwise. When a Yes is owed and the question is not there, nothing goes out unlabelled.
  say('Answering YouTube\'s AI question');
  const more = find(page, 'button', YT.advanced);
  if (more) await click(more.ref, 'Show advanced settings');
  const wantAi = yesAi ? YT.yesAi : YT.noAi;
  const ai = await seek('radio', wantAi);
  if (ai) {
    if (!ai.checked) await click(ai.ref, 'The AI question');
    page = await snap();
    if (!find(page, 'radio', wantAi)?.checked) stop(`YouTube's AI question did not take "${yesAi ? 'Yes, AI was used' : 'No, AI wasn\'t used'}".`);
    notes.push(`AI use: answered ${yesAi ? `"Yes, AI was used" (you said it has realistic AI-made people or events, or an imitated voice)` : '"No, AI wasn\'t used" (an AI voice-over alone is a No)'}.`);
  } else if (yesAi) stop(`YouTube did not show its "AI use" question (under "Show advanced settings"), and this reel needs "Yes, AI was used" there (you said it has realistic AI-made people or events, or an imitated voice).`);
  else notes.push('AI use: YouTube did not ask on this channel.');
  link = shortLink(page) ?? link;

  // The reel's own cover as the thumbnail. Studio shows "Upload file" once it has the video in, and only on channels
  // YouTube gave Shorts thumbnails; without it the Short keeps a frame YouTube picks. The cover never holds the post.
  if (cover) {
    say('Setting the cover');
    let up: ReturnType<typeof find> = null;
    // Up to 2 minutes while the file is still going up (the thumbnail buttons come once it is in).
    const uploading = (t: string): boolean => t.split('\n').some((l) => /^(uploading\b|upload complete\b|processing will begin\b)/i.test(l.trim()));
    for (let i = 0; i < 24 && !up; i++) {
      page = await snap();
      up = find(page, 'button', YT.thumbUpload);
      if (up || find(page, 'button', /^select from video$/i) || !uploading(page)) break;
      await sleep(5000);
    }
    if (up) {
      await sleep(rand(800, 1600));
      const r = await browser.toolAttachImage(a.handle, cover, 'youtube', up.ref);
      if (!r.ok) notes.push(`COVER: not set (${flat(r.text)}).`);
      else {
        await sleep(rand(2000, 3000));
        page = await snap();
        const file = path.basename(cover).toLowerCase();
        const took = listed(page).some((x) => x.name.trim().toLowerCase() === file) || !find(page, 'button', YT.thumbUpload);
        notes.push(took ? 'COVER: the reel\'s own cover is the thumbnail.' : 'COVER: the cover file went in, but Studio did not show it as the thumbnail: check it in Studio > Content after publishing.');
      }
    } else notes.push('COVER: not set: this channel\'s upload dialog has no "Upload file" for the thumbnail (YouTube has not given it Shorts thumbnails yet). Nothing to do for it.');
  } else if (store.get().settings.covers !== false) notes.push('COVER: the reel has no cover (render_cover makes one before posting); YouTube picks a frame.');

  // Visibility: straight to its tab; where Studio wants the steps in order, through Next.
  say('Choosing who can see it');
  page = await snap();
  const tab = find(page, 'tab', YT.visibilityTab);
  if (tab) page = await click(tab.ref, 'The Visibility step');
  for (let i = 0; i < 4 && !visibilityRadio(page, visibility); i++) {
    page = await snap();
    if (visibilityRadio(page, visibility)) break;
    const next = find(page, 'button', YT.next) ?? stop(`The Visibility step did not open (the dialog shows "${dialogOf(page) || 'nothing'}").`);
    page = await click(next.ref, 'Next');
  }
  const vis = visibilityRadio(page, visibility) ?? stop(`The "${visibility}" choice was not found on the Visibility step.`);
  if (!vis.checked) await click(vis.ref, 'The visibility choice');
  page = await snap();
  if (!visibilityRadio(page, visibility)?.checked) stop(`The "${visibility}" choice did not take.`);

  // The file has to be in, and Studio's checks done, before Publish does anything.
  const t0 = Date.now();
  while (stillWorking(page) && Date.now() - t0 < 10 * 60_000) {
    say('Waiting for YouTube to finish taking the video in');
    await sleep(15_000);
    page = await snap();
  }
  link = shortLink(page) ?? link;
  const failed = uploadFailed(page);
  if (failed) stop(`YouTube did not take the video ("${failed}"). Nothing was published.`);

  // Publish (Save for a private or unlisted one). Pressed once: from here the reel is never tried again by itself.
  const go = (): ReturnType<typeof find> => find(page, 'button', visibility === 'public' ? YT.publish : YT.save);
  let pressed = '';
  // Approvals on (post_short): the click waits for the user's answer in the hub, and pressed again it keeps waiting on
  // the same request (approvals.request), for up to 10 minutes.
  const askUntil = Date.now() + 10 * 60_000;
  for (let i = 0; i < 8; i++) {
    const b = go() ?? stop(`The ${visibility === 'public' ? 'Publish' : 'Save'} button was not found (the dialog shows "${dialogOf(page) || 'nothing'}").`);
    say(visibility === 'public' ? 'Publishing' : 'Saving');
    await sleep(rand(1200, 2400));
    const r = await browser.toolClick(a.handle, b.ref, client, 'youtube');
    if (!r.ok && opts.byAi && /^Waiting for the user\b/m.test(r.text) && Date.now() < askUntil) {
      say('Waiting for the user to approve it in Krypt Marketo');
      i--;
      page = await snap();
      continue;
    }
    if (!r.ok) stop(`It was not published: ${flat(r.text)}`);
    if (/^(Done|Approved by the user and done): /m.test(r.text)) {
      pressed = r.text;
      break;
    }
    page = look(r.text);
    // Studio answered with "still checking": nothing went out. Its box is closed (with "Go back", never "Publish anyway"), the checks get time, and Publish is pressed again.
    say('YouTube is still checking the video');
    const back = find(page, 'button', YT.goBack);
    if (back) await browser.toolClick(a.handle, back.ref, client, 'youtube').catch(() => undefined);
    await sleep(45_000);
    page = await snap();
    // Still its box on top (no way back was found): nothing more is pressed.
    if (/still checking/i.test(dialogOf(page))) stop('YouTube is still checking the video and its box stayed open. The upload is kept as a draft in YouTube Studio.');
  }
  if (!pressed) stop('YouTube kept checking the video and did not publish it. It is saved as a draft in YouTube Studio.');
  // From here it is out: nothing below may stop it (a stop would say nothing was published).
  store.updateReel(reel.id, { autoPostTried: new Date().toISOString() });
  link = shortLink(pressed) ?? link;
  let after = pressed;
  if (!link || !/^video (published|processing)$/i.test(dialogOf(after))) {
    await sleep(3000);
    const r = await browser.toolSnapshot(a.handle, true, 'youtube').catch(() => null);
    if (r?.ok) {
      after = r.text;
      link = shortLink(after) ?? link;
    }
  }
  if (/^video processing$/i.test(dialogOf(after))) notes.push('YouTube is still processing it: it goes public by itself once the standard version is ready.');
  const odd = unknownDialog(after);
  if (odd) notes.push(`After Publish, YouTube Studio showed a box the hub does not know ("${odd}"); it was left open.`);

  // The box that says it is up: close it so the tab is left clean.
  const done = /^video (published|processing)$/i.test(dialogOf(after)) ? find(after, 'button', YT.close) : null;
  if (done) await browser.toolClick(a.handle, done.ref, client, 'youtube').catch(() => undefined);
  const extra = notes.length ? `\n${notes.join('\n')}` : '';
  if (!link) return { ok: true, note: `"${reel.title}" was sent to YouTube for ${a.handle}, but its link could not be read: find it in YouTube Studio (Content > Shorts) and mark the reel posted.${extra}` };
  return { ok: true, url: link, note: `"${reel.title}" is ${visibility === 'public' ? 'up as a YouTube Short' : `saved on YouTube (${visibility})`} for ${a.handle}: ${link}${extra}` };
}
