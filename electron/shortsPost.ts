import fs from 'node:fs';
import * as store from './store';
import * as browser from './browser';
import type { IgAccount, Reel } from '../shared/types';
import { siteOn } from '../shared/warmup';
import { VISIBILITY_NAME, YT, dialogOf, find, shortLink, shortsText, stillWorking, suggestionsOpen, type ShortVisibility } from '../shared/shortsPost';

// A clip reel published as a YouTube Short by the hub itself, with no AI connected (Setup > No AI clips). The steps
// are the ones an AI takes in YouTube Studio's upload dialog, in the same order and through the same guarded calls
// (so the day's Shorts limit, the spacing between posts, the pauses, a paused account and the user's approvals all
// hold): attach the file, title, description, "not made for kids", "no AI used", Visibility, Publish, then the link
// goes into the post log. Anything it does not recognise stops it: Studio keeps the upload as a draft, nothing is
// published, and the reel is not tried again that day.

const HUB = 'Krypt Marketo';
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export interface ShortResult {
  ok: boolean;
  url?: string;
  note: string;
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
export function holdFor(a: IgAccount, r: Reel): string | null {
  if (!siteOn(a, 'youtube')) return `YouTube is not switched on for ${a.handle} (Accounts page).`;
  if (r.shortsUrl) return 'It is already a Short.';
  if (r.autoPostTried) return 'Publish was already pressed for it once (check YouTube Studio).';
  if (!r.renderPath || !fs.existsSync(r.renderPath)) return 'Its rendered video is gone: render it again.';
  if (triedToday(r.id)) return 'A try on it failed earlier today.';
  if ((r.autoPostFailed?.length ?? 0) >= MAX_FAIL_DAYS) return `Tries on it failed on ${r.autoPostFailed!.length} days: look at YouTube Studio's drafts, then post it by hand.`;
  // Approvals on: the hub's own Publish would wait for a press nobody is there to make, and leave a draft each day.
  if (store.get().settings.askApproval) return 'Approvals are on (Setup): the hub does not post Shorts by itself then. Post it by hand, or switch approvals off.';
  return browser.ytPostHold(a);
}

type Say = (note: string) => void;

/** Publish a rendered reel as a YouTube Short for the account. Never throws: the result says what happened. */
export function postShort(reelId: string, handle: string, visibility: ShortVisibility = 'public', say: Say = () => {}): Promise<ShortResult> {
  return browser.asHub('a Short', async () => {
    try {
      return await run(reelId, handle, visibility, say);
    } catch (e) {
      failed.set(reelId, today());
      try {
        const r = store.findReel(reelId);
        const days = r.autoPostFailed ?? [];
        if (!days.includes(today())) store.updateReel(reelId, { autoPostFailed: [...days, today()].slice(-5) });
      } catch {
        /* the reel is gone */
      }
      return { ok: false, note: (e as Error).message.replace(/\s+/g, ' ').slice(0, 300) };
    }
  });
}

class Stop extends Error {}
const stop = (why: string): never => {
  throw new Stop(why);
};
const flat = (s: string): string => s.replace(/\s+/g, ' ').slice(0, 220);

async function run(reelId: string, handle: string, visibility: ShortVisibility, say: Say): Promise<ShortResult> {
  const a = store.findAccount(handle);
  const reel = store.findReel(reelId);
  const hold = holdFor(a, reel);
  if (hold) return { ok: false, note: hold };
  const { title, description } = shortsText(reel, store.get().settings.kryptBoost !== false);
  const snap = async (): Promise<string> => {
    const r = await browser.toolSnapshot(a.handle, false, 'youtube');
    if (!r.ok) stop(`YouTube Studio could not be read: ${flat(r.text)}`);
    return r.text;
  };
  const click = async (ref: number, what: string): Promise<string> => {
    await sleep(rand(700, 1600));
    const r = await browser.toolClick(a.handle, ref, HUB, 'youtube');
    if (!r.ok) stop(`${what} could not be pressed: ${flat(r.text)}`);
    return r.text;
  };
  /** Typing a # word drops down Studio's hashtag list over the dialog: Escape puts it away (only ever pressed while that list is open). */
  const dismiss = async (text: string): Promise<string> => {
    let page = text;
    for (let i = 0; i < 3 && suggestionsOpen(page); i++) {
      await sleep(rand(400, 900));
      const r = await browser.toolPress(a.handle, 'Escape', HUB, 'youtube');
      page = r.ok ? r.text : await snap();
    }
    if (suggestionsOpen(page)) stop('YouTube Studio\'s hashtag list stayed open over the upload dialog.');
    return page;
  };
  /** Scroll the dialog down until the element shows up (it lists only what is on screen). */
  const scrollTo = async (text: string, role: string, name: RegExp, tries = 7): Promise<{ text: string; ref: number; checked: boolean } | null> => {
    let page = text;
    for (let i = 0; ; i++) {
      const hit = find(page, role, name);
      if (hit) return { text: page, ref: hit.ref, checked: hit.checked };
      if (i >= tries) return null;
      await sleep(rand(600, 1200));
      const r = await browser.toolScroll(a.handle, 'down', i % 2 ? 'small' : 'page', 'youtube');
      if (!r.ok) stop(`The upload dialog could not be scrolled: ${flat(r.text)}`);
      page = r.text;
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
  let page = att.text;
  let link = shortLink(page);

  // Details: the title (Studio pre-fills the file name), then the description.
  for (let i = 0; i < 6 && !find(page, 'textbox', YT.title); i++) {
    await sleep(2500);
    page = await snap();
  }
  const titleBox = find(page, 'textbox', YT.title) ?? stop(`YouTube Studio's upload dialog did not show its title box (it shows "${dialogOf(page) || 'no dialog'}").`);
  say('Writing the title');
  await sleep(rand(900, 1800));
  const typedTitle = await browser.toolType(a.handle, titleBox.ref, title, { clear: true }, HUB, 'youtube');
  if (!typedTitle.ok) stop(`The title could not be typed: ${flat(typedTitle.text)}`);
  page = await dismiss(typedTitle.text);
  if (description) {
    const box = find(page, 'textbox', YT.description);
    if (box) {
      say('Writing the description');
      await sleep(rand(900, 1800));
      const typed = await browser.toolType(a.handle, box.ref, description, {}, HUB, 'youtube');
      if (!typed.ok) stop(`The description could not be typed: ${flat(typed.text)}`);
      page = await dismiss(typed.text);
    }
  }

  // Audience: required before Studio lets the video go out.
  say('Setting the audience');
  const kids = (await scrollTo(page, 'radio', YT.notForKids)) ?? stop('The "No, it\'s not made for kids" choice was not found in the upload dialog.');
  page = kids.checked ? kids.text : await click(kids.ref, 'The audience choice');
  if (!find(page, 'radio', YT.notForKids)?.checked) stop('The "No, it\'s not made for kids" choice did not take.');
  link = shortLink(page) ?? link;

  // YouTube's question about AI use (under the advanced settings; not every channel is shown it). A stream clip with
  // captions is not AI-made footage.
  const more = find(page, 'button', YT.advanced);
  if (more) {
    page = await click(more.ref, 'Show advanced settings');
    const ai = await scrollTo(page, 'radio', YT.noAi, 4);
    if (ai) page = ai.checked ? ai.text : await click(ai.ref, 'The AI question');
    link = shortLink(page) ?? link;
  }

  // Visibility: straight to its tab; where Studio wants the steps in order, through Next.
  say('Choosing who can see it');
  const want = VISIBILITY_NAME[visibility];
  const tab = find(page, 'tab', YT.visibilityTab);
  if (tab) page = await click(tab.ref, 'The Visibility step');
  for (let i = 0; i < 4 && !find(page, 'radio', want); i++) {
    const next = find(page, 'button', YT.next) ?? stop(`The Visibility step did not open (the dialog shows "${dialogOf(page) || 'nothing'}").`);
    page = await click(next.ref, 'Next');
  }
  const vis = find(page, 'radio', want) ?? stop('The visibility choices were not found.');
  if (!vis.checked) page = await click(vis.ref, 'The visibility choice');
  if (!find(page, 'radio', want)?.checked) stop('The visibility choice did not take.');

  // The file has to be in, and Studio's checks done, before Publish does anything.
  const t0 = Date.now();
  while (stillWorking(page) && Date.now() - t0 < 12 * 60_000) {
    say('Waiting for YouTube to finish taking the video in');
    await sleep(15_000);
    page = await snap();
  }
  link = shortLink(page) ?? link;

  // Publish (Save for a private or unlisted one). Pressed once: from here the reel is never tried again by itself.
  const go = (): ReturnType<typeof find> => find(page, 'button', visibility === 'public' ? YT.publish : YT.save);
  let pressed = '';
  for (let i = 0; i < 8; i++) {
    const b = go() ?? stop(`The ${visibility === 'public' ? 'Publish' : 'Save'} button was not found (the dialog shows "${dialogOf(page) || 'nothing'}").`);
    say(visibility === 'public' ? 'Publishing' : 'Saving');
    await sleep(rand(1200, 2400));
    const r = await browser.toolClick(a.handle, b.ref, HUB, 'youtube');
    page = r.text;
    if (!r.ok) stop(`It was not published: ${flat(r.text)}`);
    if (/^(Done|Approved by the user and done): /m.test(r.text)) {
      pressed = r.text;
      break;
    }
    // Studio answered with "still checking": nothing went out. Its box is closed (with "Go back", never "Publish anyway"), the checks get time, and Publish is pressed again.
    say('YouTube is still checking the video');
    const back = find(page, 'button', YT.goBack);
    if (back) await browser.toolClick(a.handle, back.ref, HUB, 'youtube').catch(() => undefined);
    await sleep(45_000);
    page = await snap();
    // Still its box on top (no way back was found): nothing more is pressed.
    if (/still checking/i.test(dialogOf(page))) stop('YouTube is still checking the video and its box stayed open. The upload is kept as a draft in YouTube Studio.');
  }
  if (!pressed) stop('YouTube kept checking the video and did not publish it. It is saved as a draft in YouTube Studio.');
  store.updateReel(reel.id, { autoPostTried: new Date().toISOString() });
  link = shortLink(pressed) ?? link;

  // The box that says it is up: close it so the tab is left clean.
  const done = find(pressed, 'button', YT.close);
  if (done) await browser.toolClick(a.handle, done.ref, HUB, 'youtube').catch(() => undefined);
  if (!link) return { ok: true, note: `"${reel.title}" was sent to YouTube for ${a.handle}, but its link could not be read: find it in YouTube Studio and mark the reel posted.` };
  return { ok: true, url: link, note: `"${reel.title}" is ${visibility === 'public' ? 'up as a YouTube Short' : `saved on YouTube (${visibility})`} for ${a.handle}: ${link}` };
}
