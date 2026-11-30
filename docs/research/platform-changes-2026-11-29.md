# What changed on the platforms, and what Marketo should do about it (2026-11-29)

Research only. No source file was changed, the app was not started, no account was touched.

I read the seven platform reports dated 2026-11-20 and `shared/warmup.ts`, `shared/goals.ts`, `shared/humanCheck.ts`, `shared/humanText.ts` first. This report only lists what is new since then, what those reports missed, or what the code gets wrong today. Web claims have a link. Code claims have a file. Guesses are marked as guesses.

## Short version

1. **X is replacing its website.** The hub's limits on X depend on X's hidden button names. If the new site renames them, likes, reposts, posts and replies on X go through uncounted and unchecked. Nobody would see it happen. This is the one to look at first.
2. **The app tells the AI three different things about the "AI" label.** Instagram has no rule at all, TikTok is told the label is not needed, Facebook is told to turn it on. Meta's own help page uses "a reel narrated with a realistic AI voice" as its example of what must be labelled. Marketo makes exactly that.
3. **"No AI clips" posted as YouTube Shorts is the riskiest thing waiting to ship.** Plain stream clips with captions are what YouTube cut the reach of on 2026-10-01, and the app's own YouTube rule already says so. The new switch has no warning.

Two dated things: Facebook deletes "additional profiles" after **2026-12-14**, and the hub still only notices a platform block when the web address changes, not when a warning pops up on the page.

---

## 1. X is rolling out a rebuilt website: the X guards may stop seeing likes and posts

**Risk to accounts: yes, right now, for anyone moved to the new site.**

**What is new.** X rebuilt x.com from scratch with a new set of building blocks it calls XDS. X's web lead posted the results on 2026-11-04/05. Logged-out visitors and search crawlers got it first. Signed-in users are being moved country by country (one outlet says Indonesia was first). X says it will reach "more people in the coming weeks/months".
- X engineering blog: https://blog.x.com/en/engineering/rebuilding-the-global-town-square-from-scratch (the page refused my fetch, I read it through search summaries)
- https://x.com/benjitaylor/status/2118076401173815431
- https://pasqualepillitteri.it/en/news/32834/x-rebuilds-web-app-first-post-2-7-seconds

**What the app assumes.** On X the hub decides what a click is by X's hidden button names (`data-testid`), not by the visible label:
- `electron/browser.ts`, `classifyX` (about lines 1134-1161): a like is only `id === 'like'`. A repost is only `retweetConfirm`. A post or reply is only `tweetButton` / `tweetButtonInline`. Only Follow has a second check by label.
- Anything it does not recognise is `free`: not counted, no pacing, no limit, no approval.
- So if the new site drops or renames those names: likes stop counting against the user's like limit, and posts and replies skip the post gap, the 2-per-thread cap and the human-text check (`shared/humanText.ts`).
- `electron/pageScript.ts` lines 136, 151, 299, 301 use the same kind of names to find who is signed in and whose post it is. `electron/browser.ts` lines 3307-3308 and 3414-3415 use `input[data-testid=fileInput]` to attach a video.

**I could not check** whether the new site keeps the old names. I may not open X from here. It is quite possible they kept them. The point is that nobody would notice if they did not.

**What to change.**
- `electron/browser.ts` `classifyX`: add a label fallback for each one, the way Follow already has (`/^like\b/`, `/^repost\b/`, `/^(post|reply)$/` on a button with text in the box). Instagram's `classify` (line 1068) already works by label only, so the pattern is there.
- Add a quiet alarm: if an X session scrolled past posts for some minutes and the hub saw no element named `like` at all, write a warning to the log and tell the AI to stop engaging on X ("X's page looks different, the hub cannot count here"). Same idea for TikTok's `data-e2e` names (`classifyTt`, line 1164), which already have label fallbacks. TikTok is also testing a new desktop layout (https://socialbee.com/blog/tiktok-updates-news/).
- Someone with an account on the new X site should look once with DevTools and write the answer in `docs/research`.

Effort: small for the fallbacks, medium with the alarm.

---

## 2. The "AI" label: three different instructions, and the Instagram one is missing

**Risk to accounts: yes, slowly. Wrong labels are a strike reason on TikTok and a reach reason on Instagram.**

**What the platforms say.**
- Instagram help: you must label content with "photorealistic video or realistic-sounding audio" made or changed with AI. Its own example is a reel narrated with a realistic AI-generated voiceover. https://help.instagram.com/761121959519495 (the page did not render for me; the wording comes from two search summaries of it, and `shared/goals.ts` line 98 already quotes the same rule for Facebook).
- TikTok support: "We also require creators to label all AI-generated content that contains realistic images, audio, and video." https://support.tiktok.com/en/using-tiktok/creating-videos/ai-generated-content . The Community Guidelines (in force 2026-09-24) say unlabeled content "may be removed, restricted, or labeled by our team". https://www.tiktok.com/community-guidelines/en/integrity-authenticity
- Instagram tightened the nearby rule on 2026-08-31: profiles that show AI-made people without the "AI-generated profile" label lose recommendations. https://techcrunch.com/2026/08/31/instagram-puts-new-limits-on-undisclosed-ai-profiles/
- One blog says Instagram demotes detected-but-unlabelled Reels since 2026-04-30, with a warning, then 7 days. It gives no Meta link. Treat it as unconfirmed. https://howsociable.com/news/2026/04/instagram-ai-content-labels-required-april-2026
- In the EU, publishers of realistic AI audio or video have had a disclosure duty since 2026-08-02 (AI Act, Article 50). Whether a stock narrator voice counts is my guess: probably not a "deep fake", but it pushes every platform toward stricter labels. https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act

**What the app says today.**
- `shared/goals.ts` `IG_SHARED` (lines 30-36): nothing about the label.
- `shared/goals.ts` line 69 (TikTok): label "on only for realistic AI-made people or scenes. Text-to-speech narration over our own screen recordings does not need it."
- `shared/goals.ts` line 98 (Facebook): turn "AI info" on for Reels with an AI voiceover.
- `shared/goals.ts` `TH_SHARED` (lines 78-88): nothing, though Threads is under the same Meta rule.
- `shared/styles.ts` lines 312, 331, 433: "turn on TikTok's AI-generated label and Meta's AI info label" for narrated meme styles only.
- The narrator is an ElevenLabs voice, which is a realistic voice.

**What to change.** One sentence, written once and used on every platform: "A reel narrated by the AI voice gets the platform's AI label (Instagram, Facebook, Threads: AI info. TikTok: AI-generated content). A reel with no AI voice and no realistic AI picture does not." Put it in `IG_SHARED` and `TH_SHARED`, replace line 69, keep line 98, and drop the three per-style copies in `shared/styles.ts`. YouTube stays as it is (`goals.ts` line 46): YouTube says the label does not change reach and plain narration is not on its list.

Effort: small.

---

## 3. "No AI clips" to YouTube Shorts has no warning, and YouTube is hitting exactly that

**Risk to accounts: yes, the day this ships. It is built but not released.**

**What is new.**
- Already in the 2026-11-20 report: since 2026-10-01 YouTube cuts Shorts reach for channels that mostly re-upload other people's clips. Captions and credit do not count as "original".
- New: on 2026-10-29 YouTube started an experiment. A channel that would be terminated for some spam violations is instead locked for 30 days (no uploads, no comments). The owner can fix or delete the flagged videos, delete everything, or appeal. Doing nothing ends in termination. https://www.dexerto.com/youtube/youtube-tests-new-policy-letting-creators-delete-videos-to-avoid-permanent-bans-3423181/
- New, one blog only: a wave of faceless and AI channels lost monetisation between 2026-11-16 and 11-23, mostly under "generic or repetitive content". YouTube made no statement. Unconfirmed. https://i10x.ai/news/youtube-demonetized-ai-channels-appeal-deadlines-2027-rules

**What the app has.**
- `shared/goals.ts` line 40 tells an AI: "A stream clip on YouTube needs real commentary or analysis of ours on top; credit in the description is not enough."
- The new switch does the opposite with no AI in the loop: `src/components/NoAiClips.tsx` (lines 40-42 and 61-65) says it takes the most-viewed clip, cuts it vertical, captions it and uploads it Public, "without anyone looking at them first". `src/pages/Wizard.tsx` line 776 offers it to people with no AI plan. `electron/shortsPost.ts` and `electron/autoClips.ts` have no note about reach or reuse.
- `shared/goals.ts` line 41 also says one spam-flagged channel can take down every channel on the same Google account. A user who turns this on beside their main channel carries that risk.

**What to change** (warnings only, limits stay the user's):
- `src/components/NoAiClips.tsx`: one plain amber line under "Post them as YouTube Shorts": "YouTube shows clip-only channels to fewer people since October 2026 and can lock a channel for reused videos. Use a channel on its own Google account, not your main one."
- Same sentence, shorter, in `src/pages/Wizard.tsx` line 776.
- `electron/shortsPost.ts`: if Studio shows a lock or strike notice, stop for good and turn the Shorts switch off, not just "not tried again that day" (line 12-13).
- Worth knowing: X added its own clip tool on 2026-11-09. A clip made there credits and links the original and both sides can earn. That is the one platform where clipping is now invited. https://www.ubergizmo.com/2026/11/x-launches-native-video-clipping-and-creator-monetization/

Effort: small.

---

## 4. Facebook deletes "additional profiles" after 2026-12-14

**Risk to accounts: yes, with a date, for users who run Facebook from an extra profile.**

**What is new.** Meta said on 2026-11-12 that additional personal profiles (the up-to-four extra profiles under one login) are permanently deleted after 2026-12-14. Pages are not affected. A group whose only admin is an additional profile gets archived if nobody takes over. Meta also warns that moving the same friends and groups to the main profile makes the two easier to connect.
- Meta help: https://www.facebook.com/help/2053558612102773/
- https://www.techrepublic.com/article/news-facebook-additional-profiles-deletion/

**What the app assumes.** Facebook runs "as a Page" (`shared/goals.ts` line 90, `electron/browser.ts` line 1199), which is safe. But the warm-up has the account join and post in groups (`shared/warmup.ts` `FB_PHASES`, lines 186-189) and `goals.ts` line 94 talks about "the owner's profile". Nothing in the code or the 2026-11-20 Facebook report mentions additional profiles. People who keep their marketing identity apart from their real name are the likely users of that feature. That last part is my guess.

**What to change.**
- A dated notice on the Facebook panel (Home, or `src/pages/Accounts.tsx`), shown until 2026-12-15: "If this Facebook is an additional profile, Meta deletes it after Dec 14. Pages stay. Export it and move group admin to your main profile or the Page."
- `shared/goals.ts` line 94: add "if the profile switcher shows this is an additional profile, report it as NEEDS YOU".

Effort: small. It is only useful if it ships before the date, so it may have to go out as a post in the Krypt Discord instead.

---

## 5. Let the hub itself notice a platform warning on the page

**Risk to accounts: this is the main safety net, and it has a hole.**

**Why now.** Three things since the last reports point the same way:
- 2026-11-28: X's former head of product wrote that his own AI agent apps were blocked across "half the internet" because their browser gave off "the most basic signals that X used to detect bots". He confirmed X's own Grok bot got blocked too. https://digg.com/ai/5o7x9lz0 and https://x.com/nikitabier/status/2126734812371369984
- YouTube's new 30-day lock (item 3).
- About 1000 installs in two days. Many AIs, some weaker than others, are now reading the rules.

**What the app has.** `shared/humanCheck.ts` holds a platform read-only for 48 hours after a human check. But `electron/browser.ts` only records one when the web address is a challenge page (`HUMAN_CHECK_PATH`, line 786) or TikTok's puzzle is on screen (`electron/pageScript.ts` line 259). Warnings that pop up on a normal page are left to the AI to read and obey:
- Instagram: "Try again later", "We restrict certain activity", "We suspect automated behavior on your account" (`goals.ts` line 35 only says to check Account Status).
- X: "temporarily limited" (`goals.ts` line 53).
- TikTok: "tapping too fast" (line 64). Threads: "We limit how often" (line 79). Facebook: "You can't use this feature right now" (line 93). Pinterest: "hit your limit" (line 108). YouTube: upload limit, strike, lock (line 47).
- I searched `electron/` and `shared/` for these phrases. They exist only as text for the AI in `goals.ts`.

**What to change.** The snapshot already carries the dialog text (`t.dialog`, `t.dialogText` in `browser.ts`). Add a short list of these phrases per platform. When one shows on a signed-in page, the hub records it like a human check: that action (or the platform) goes read-only for the hours the playbook already names (24, 48 or 72), the dashboard shows it, and the AI is told. No new limit is invented, the hub just enforces what `goals.ts` already asks for. English first; other languages are a known gap (the mass-use audit noted the same for whoami).

Effort: medium.

---

## 6. A way to tell installs about a platform change without a new installer

**Why.** Items 1 to 5 are all "a platform changed, the rules in the app are now wrong". There is no auto-update (house rule), so each fix waits for every user to download a new version. X's site change alone could take weeks to reach everyone.

**What the app has.** `electron/update.ts` already reads one small file from krypt.cc twice a day (`VERSION_URL`, line 9) and shows a "new version" line. It reads `version`, `url` and a 160-character `notes`. Per the project notes that file is not hosted yet.

**What to change.** Let the same file carry a short list of dated platform notes, for example `{ site: "x", until: "2026-12-31", text: "X's new website: stop likes on X until 1.4.6" }`. The hub shows them on Home and adds them to `get_today` for that platform. Text only, length-capped, no code, no links outside krypt.cc, the same care `update.ts` already takes (lines 44-48). Nothing about the user is sent.

**Server:** it needs that one static file put on the krypt.cc website and kept current by hand. No server program, no accounts, no data coming back. But it is something Krypt must host, and today it is not there.

Effort: medium.

---

## 7. Series: YouTube now has real seasons and episodes for Shorts; Instagram removed its links between parts

**What is new.**
- YouTube, 2026-09-23: "Shorts series". Shorts can be put into a show with seasons and episodes. Viewers who meet one episode get a "watch series" button and the parts play in order. Set up in Studio: Content > Shows > Add content, or "Add show features" on a Shorts-only playlist. TechCrunch says Partner Program channels first; YouTube's help page lists no requirement. Not in the 2026-11-20 YouTube report.
  - https://blog.youtube/news-and-events/made-on-youtube-creators-shorts-series-tv-features/
  - https://support.google.com/youtube/answer/16590581
  - https://techcrunch.com/2026/09/23/youtubes-new-short-series-feature-brings-episodic-viewing-to-shorts/
- Instagram, 2026-10-28: linking Reels into a series was removed and existing links were dropped. Its replacement, "Series", is still a small test. Instagram also announced "Features" (horizontal videos up to 90 minutes) on 2026-10-26, for selected creators only.
  - https://www.selfemployed.com/news/instagram-removes-reels-series-linking-october-28-2026/
  - https://www.awarexone.com/research/instagram-reels-linking-removed
  - https://www.thenationalnews.com/future/technology/2026/10/26/instagram-long-videos-features-mosseri/

**What the app has.** Series are a core idea: `shared/series.ts` keeps parts together, `shared/goals.ts` line 129 (Instagram) and line 162 (YouTube) tell the AI to run numbered series. Nothing uses YouTube's show feature. Nothing in the code uses Instagram's link either, so nothing breaks; only `docs/research/instagram-2026-11-20.md` line 141 is out of date.

**What to change.**
- `shared/goals.ts` YouTube grow rules (near line 162): "When Studio has Content > Shows, put each part of a series into its show, with the season number. If the channel does not have Shows yet, skip it."
- `shared/goals.ts` line 129 (Instagram): add "Instagram no longer links parts together: say in the caption which part this is and that part 1 is pinned."
- Later: the hub could add the Short to the show itself after `shortsPost.ts` publishes.

Effort: small for the two sentences.

---

## 8. X takes up to 20 photos and videos in one post; the app still says 4

**What is new.** X, 2026-11-25: one post can hold up to 20 photos and videos mixed, swiped sideways. Availability "varies by region". https://techcrunch.com/2026/11/25/xs-latest-update-for-creators-focuses-on-vertical-video/

**What the app has.** `shared/slides.ts` line 23: `x: { max: 4 }`. `shared/styles.ts` line 516: "X takes 4 pictures: more than that goes up there as the square video." The app's own ceiling is 10 (`MAX_SLIDES` in `shared/types.ts` line 39).

**What to change.** Raise X to 10 in `shared/slides.ts` and fix the sentence in `shared/styles.ts`. Check on a free account first: I could not confirm it is open to accounts without Premium. If X refuses the fifth picture, the old fallback (post the video) should still catch it.

Effort: small.

---

## 9. Teach the AI YouTube's new lock notice

**What is new.** The 30-day lock from item 3. The notice arrives by email and in Studio on desktop. While locked the channel cannot upload or comment. Deleting all videos unlocks at once and keeps subscribers and the handle.

**What the app has.** `shared/goals.ts` line 47 covers "Daily upload limit reached", held comments, warnings and strikes. It does not cover a lock. An AI that meets it could try to "fix" it by deleting videos, which is the owner's decision.

**What to change.** Add to line 47: "If Studio says the channel is locked or will be terminated: stop everything on YouTube, change and delete nothing, and report it as NEEDS YOU with the date on the notice. The owner has 30 days to choose." Also worth one line in the report text: monetised channels should know new Partner Program entrants need 20M Shorts views in 90 days from 2027-02-01 (already in the 2026-11-20 report).

Effort: small.

---

## 10. Check what a platform can see of Marketo's Chrome

**Why.** The Bier post (item 5) says X catches agent browsers on "the most basic signals".

**What the app has, and it is mostly good news.** Marketo uses the user's real Chrome through its own extension (`resources/extension/manifest.json`, `debugger` permission). So the usual giveaways are absent: no automation flag, no headless browser, real cookies and history. I checked the commands the hub sends (`resources/extension/background.js`, `electron/browser.ts`): it never switches on the debugging channel that sites can sense (`Runtime.enable`), it reads pages in a separate world, the extension has no files a page can probe, mouse moves are curved (`browser.ts` lines 878-898) and typing uses real key presses with slips (lines 959-1000).

**What may still show** (guesses, not measured):
- Clicks sent this way used to report the same screen and page position, which a real mouse never does. Bot checkers used it. A fix was reported for Chrome 142 and later. The extension allows Chrome 116 and up (`manifest.json`, `minimum_chrome_version`). https://pypi.org/project/cdp-patches/
- Text over 400 characters is pasted in with no key presses at all (`browser.ts` lines 978, 988).
- `Emulation.setFocusEmulationEnabled` (`background.js` line 396) makes a hidden tab claim it has focus.

**What to change.** A small local test page inside the app (no network, no account) that the hub opens through the same extension, clicks and types on, and that reports what a site would see. Run it once per Chrome profile from Setup > Help, and include the result in Export logs. Warn when Chrome is older than 142. This tells Krypt whether Marketo has any of these tells before a platform does.

Effort: medium.

---

## 11. X is paying for vertical video now: say so in the X playbook

**What is new.**
- 2026-11-25: X upgraded its editor for vertical video and opened "Video Kickstart Bonus", an invite-only pilot paying for "original vertical videos under three minutes long and without watermarks". (TechCrunch link in item 8.)
- 2026-09-08: X replaced ad revenue sharing with "Original Content Rewards". It needs Premium, pays on original posts only, reposted content does not count. Not in the 2026-11-20 X report. https://help.x.com/en/using-x/original-content-rewards and https://techcrunch.com/2026/08/08/x-replaces-misaligned-revenue-sharing-program-with-original-content-rewards/
- 2026-11-10: X previewed labels under a post that say what its system flagged, how much reach was cut, and how to appeal. Not live yet. https://www.adweek.com/media/x-previews-labels-that-tell-users-why-its-ai-system-flagged-their-posts/

**What the app has.** `shared/goals.ts` line 195 asks for "a native demo video (10+ seconds...)". It does not say vertical, and nothing mentions X's payout rules.

**What to change.** Line 195: "native vertical video, no watermark, under 3 minutes". One line for the user in the report text when the account has Premium: reposts earn nothing, originals can. When X's flag labels go live, add them to the phrases in item 5.

Effort: small.

---

## Looked at, no change needed

- **Instagram:** "Content protection" for Reels (2026-11-17) is already in the last report. Carousels may go from 20 to 30 items (unconfirmed, the app uses 10). Stories can be edited for 15 minutes. Trial Reels are coming to the Edits desktop app. None of it changes a rule. https://socialbee.com/blog/instagram-updates-news-features/
- **Threads:** topic tags can be voted into communities, replies can be limited to a community (test), long posts are in the works. The one-tag rule in `goals.ts` line 83 still holds. https://socialbee.com/blog/threads-news-updates-features/
- **TikTok:** no rule change found since 2026-11-20. Creator Rewards is still 10,000 followers and 100,000 views in 30 days. The US algorithm "retraining" has still not been explained. TikTok is testing a new desktop layout (see item 1).
- **Pinterest:** the 2026-11-12 terms are already in the last report. One user reports a claimed website blocked as spam since 2026-11-17 with only automatic replies to the appeals, which fits what `goals.ts` line 109 already warns about. https://community.pinterest.biz/t/claimed-legitimate-domain-budgetfolk-com-blocked-as-spam-for-3-weeks-two-automated-appeal-denials-requesting-human-review/53959
- **Facebook links:** still 2 a month on many Pages without a paid plan. Already in `goals.ts` line 300.
- **X limits:** 50 posts and 200 replies a day for free accounts. Already in the last report. The app's numbers are far below.
- **YouTube:** testing a $20 payout threshold in a few countries (one tracker, unconfirmed). Shorts thumbnails are still not on every channel; `shared/covers.ts` line 70 already skips them when missing.
- **Chrome:** no 2026 change found to "Load unpacked" or the debugger permission.

## What I could not check

- Whether the new x.com keeps the old button names (item 1). This decides how urgent item 1 is.
- Instagram's help page and X's engineering blog would not load for me. Their wording comes from search summaries.
- The November YouTube demonetisation wave and Instagram's "demote unlabelled AI" claim each rest on one blog.
- Whether 20-item posts on X work without Premium.
- The search tool often returned nothing dated after 2026-11-25, so the last four days are thin.
