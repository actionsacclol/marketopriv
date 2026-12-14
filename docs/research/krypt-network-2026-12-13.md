# Krypt Network research (2026-12-13)

Six research passes (the #tf2edit story, hashtag mechanics, platform policy, a code audit, reach levers, design options), then a verify pass on every claim. Claims the verifiers marked wrong or unsupported are dropped or flagged below. Nothing in the code was changed.

Short version: no source shows that #tf2edit was ever hit. The bigger risk is not the tag. It is what Boost does with the tag. Software on every install automatically likes, comments on, saves and follows other installs' posts, found through one public hashtag. Meta's spam rules, Pinterest's rules and YouTube's fake engagement rules describe that closely. Slow, human-looking pacing makes it harder to spot. It does not change what the activity is. The safe way to keep reach is to cut the parts that look most like an exchange, add a tag-health check and a remote pause, and move reach to features the platforms offer (Collabs, Krypt's own accounts featuring user posts).

---

## 1. The #tf2edit case and what it means for #kryptcc

**What could not be confirmed.** Every research pass and the verifiers searched for it separately. No pass found a news story, platform statement, Reddit or Steam thread, or archived "posts hidden" notice saying #tf2edit was banned, hidden or flooded by bots on Instagram, TikTok, YouTube or X. Search results show creators still posting with #tf2edit. Live tag pages could not be checked: TikTok's needs JavaScript, and Instagram's needs a sign-in. Confidence that no public record exists: medium-high. This is absence of evidence, not proof that nothing happened. Treat the story as unconfirmed until you can show where you heard it.

**What it may be mixed up with.** Bots overran Team Fortress 2's *game servers* for years. Fans ran a #FixTF2 / #SaveTF2 campaign. Around June 27, 2024, about 16,000 bots disappeared from the game, and Valve refused ban appeals.
- The 16,000 figure is a SteamDB-based estimate of bots that vanished. It is not a Valve count of bans.
- Cyabra says about 16% of the #SaveTF2/#FixTF2 posts on X came from fake accounts.
- Flag: one pass cited a Steam thread for a #Blackout tag. The verifier found that thread does not mention #Blackout.
- Sources: https://www.pcgamer.com/games/fps/team-fortress-2s-player-count-doubles-after-fan-pressure-sees-valve-step-in-with-a-bot-demolishing-banwave-and-a-firm-line-on-appeals-no/ , https://www.pcgamesn.com/team-fortress-2/bot-bans , https://cyabra.com/blog/bots-bash-team-fortress-2-in-game-and-on-social/

**What is documented: a tag can be hidden after spam or reports build up on it.**
- Instagram, 2018, as reported by VICE: a tag with "a lot of spam or nudity" may be made "temporarily unsearchable". Most Recent goes and Top Posts stay. This is a reported statement, not a direct quote. https://www.vice.com/en/article/how-instagram-banning-stripper-related-hashtags-hurts-sex-workers/
- Instagram, 2015: it blocked #curvy and #EDM because they were "consistently being used" for posts that broke its rules, then reversed quickly. https://www.cio.com/article/244812/why-instagram-started-banning-hashtags-and-why-its-a-bad-idea.html
- The Markup, 2024: it reported 11 posts on its own test tag #safemarkup as spam. Nearly two weeks later the tag page read "We've hidden posts with this hashtag for going against Instagram's Community Guidelines", and it came back hours later. https://themarkup.org/automated-censorship/2024/02/25/demoted-deleted-and-denied-theres-more-than-just-shadowbanning-on-instagram
- Digital Trends, 2016, quotes the older notice: "Recent posts from #kansas are currently hidden because the community has reported some content…". https://digitaltrends.com/photography/instagram-banned-hashtags
- TikTok can hide a search term behind "This phrase may be associated with behavior or content that violates our guidelines" (it hit #WGA by mistake in 2023). #acab came back the next day. #AbolishThePolice stayed hidden for days with no reason given. https://dfrlab.org/2020/06/01/popular-hashtag-hidden-from-tiktok-during-anti-police-protests-in-the-united-states/
- No platform publishes how long a tag restriction lasts or how to appeal one.

**Where enforcement has actually landed.** The best-documented actions target the accounts and the engagement, not the tag:
- Facebook removed 10 Instagram pod groups in 2018: https://www.buzzfeednews.com/article/alexkantrowitz/facebook-removes-ten-instagram-algorithm-gaming-groups-with
- Instagram removed likes, follows and comments made through automation apps, November 2018: https://about.instagram.com/blog/announcements/reducing-inauthentic-activity-on-instagram/
- TikTok removed more than 500,000 bot comments under conflict hashtags in 2023, and no hashtag restriction was reported: https://www.engadget.com/tiktok-says-its-removed-millions-of-fake-accounts-since-start-of-israel-hamas-war-231851792.html

**What it means for #kryptcc.**
- A small tag can be hidden after a handful of reports, and anyone can file them. The weakest post under the tag sets the tag's risk. Flag: one pass said a single bad install could trigger it. The verifier called that overstated. Instagram speaks of a "large amount" of violating content, so one install could add to it, but no source shows one install alone is enough.
- Installs find each other only through the tag page. If the page is hidden, that platform's network stops, and with no server, no install would know.
- It is more likely that users' *accounts* get hit than the tag: engagement stripped, recommendations cut, strikes.
- No official source shows that a restricted tag hurts a post or an account outside the tag page. The "banned hashtag shadowbans your account" claims come from marketing blogs. Facebook and YouTube do officially penalise unrelated or excessive hashtags. Flag: two sources one pass gave for this point were misread, and that part is dropped.

---

## 2. Where the network stands against each platform's rules

Verifiers checked the quotes below on the live pages today unless noted. Whether Boost "fits" a rule is our reading of the text. No enforcement case against a setup exactly like this was found.

**Meta (Instagram, Facebook).** Spam policy: "Attempting to or successfully selling, buying, or exchanging for engagement, such as likes, shares, views, follows, clicks, use of specific hashtags". It also says accounts "acting at lower frequencies" may be restricted when other signals are present. Slow pacing is therefore not a safe harbour. https://transparency.meta.com/policies/community-standards/spam/
- Counterpoint: the same page exempts "Cross promotion that is not triggered by payment to a third party". You could argue free mutual support falls under it. Our view is that the exemption is weak cover for automated reciprocal engagement, but it is a real counter-reading.
- Instagram told TechCrunch in 2020 that pod activity "violates our policies". https://techcrunch.com/2020/04/29/instagram-pods-game-the-algorithm-by-coordinating-likes-and-comments-on-millions-of-posts/
- Facebook, April 2025: accounts in "spam networks that coordinate fake engagement" lose monetization and "may see lower audience reach", coordinated comments "will be seen less", and accounts using "an inordinate amount of hashtags" get shown only to followers. https://about.fb.com/news/2025/04/cracking-down-spammy-content-facebook/
- Running several accounts per person (Multi run, the profile maker) moves the network toward Meta's "connected network of inauthentic Meta assets" definition. https://transparency.meta.com/policies/community-standards/inauthentic-behavior/
- Verdict: medium-high risk. Penalties are mostly quiet (lost reach, lost monetization), so users may never see a notice.

**YouTube.** This is the clearest text and the worst outcome.
- Fake engagement policy: no "anything that artificially increases the number of views, likes, comments, or other metrics either by using automatic systems". It names "sub4sub". Artificial traffic "can lead to strikes", and 3 strikes in 90 days can end the channel. https://support.google.com/youtube/answer/3399767
- Spam policy: "coordinated 'sub-for-sub' schemes", and "high-volume, repetitive, or deceptive comments". https://support.google.com/youtube/answer/2801973
- Hashtag policy: "Misleading or unrelated hashtags may result in the removal of your video". #kryptcc names the tool, not the video's subject. https://support.google.com/youtube/answer/6390658
- Marketo presses nothing on youtube.com outside a boost window (browser.ts:1315 comment), apart from the one Krypt channel subscribe and Studio replies. So network likes, comments and subscribes are nearly all of an account's YouTube engagement, which is the most pod-shaped profile an account can have. Boost follows are not conditional ("only if they subscribe back"), so they are not textbook sub4sub, but mutual automated subscribes inside one tag come close.
- Verdict: high risk.

**TikTok.** Integrity and Authenticity rules: "We strictly prohibit automation tools, scripts, or other tricks designed to bypass our systems", and TikTok will "remove fake likes, followers, or other inflated signals". https://www.tiktok.com/community-guidelines/en/integrity-authenticity/
- Penalties include removing the account from the For You feed and search, and bans.
- Since July 2025 TikTok caps posts at 5 hashtags. Flag: one pass said TikTok has no hashtag cap. That is wrong.
- Flag: one pass said an account at the strike limit is kept out of For You for 90 days. That is wrong. TikTok's newsroom says accounts at the threshold are permanently banned.
- The first likely penalty is quiet: likes stripped and For You reach cut. The tag page would look fine meanwhile.
- Verdict: medium-high risk.

**Pinterest.** Its rules ban almost exactly this: "Don't operate multiple accounts or coordinate with other people with the purpose of manipulating the Pinterest platform", and "Don't use automation that hasn't been explicitly approved by Pinterest". https://policy.pinterest.com/en/community-guidelines
- Pinterest hashtags have not been clickable for years, so the boost URL is a plain keyword search that can return strangers' Pins.
- Our own earlier research (docs/research/pinterest-2026-11-20.md:482) already said not to coordinate engagement between installs.
- Verdict: high risk for close to zero reach.

**What the rate limits do and do not do.** The 15-35% likes, 2-6% comments, 9:00-20:00 start and 7-16 s gaps answer the per-account triggers, such as the "very high frequencies" clause. They do not answer the network-level ones: one shared rare tag, the same software on every install, same-style AI comments, and a closed set of accounts engaging each other. The 2020 "Pod People" study caught pod posts with AUC 0.91-0.94 from comment style and timing, "even when the posts have similar levels of interaction". It found generic praise words and an odd comments-to-likes ratio were key. https://par.nsf.gov/servlets/purl/10150142

The comment in shared/boost.ts:9 says it plainly: "A pod everyone can see is what platforms look for; this keeps each account at a fan's rate." The second half lowers how strong the signal is. It does not change the first half.

**Hashtags and reach.**
- Instagram caps posts at 5 hashtags (Dec 2025), and Mosseri says hashtags don't add distribution. https://www.socialmediatoday.com/news/instagram-implements-new-limits-on-hashtag-use/808309/
- Buffer measured about +11% reach on TikTok for posts with *any* hashtags. That is a correlation, and it says nothing about which tag. https://buffer.com/resources/tiktok-hashtags-data/
- #kryptcc brings almost no outside viewers. Its only job is to let installs find each other, and on Instagram and TikTok it uses 1 of the 5 slots.
- Flag: Instagram's 2022 removal of Recent from tag pages was a "small test". No source shows it became permanent.

---

## 3. Risk points in our own code

The verify pass confirmed each of these against the code, with the corrections noted.

1. **No kill switch.**
   - Boost is on unless the setting is false (shared/boost.ts:44-49).
   - The tag is hardcoded in four places: shared/boost.ts:17 (BOOST_TAG), shared/boost.ts:36-40 (isBoostPage regexes), shared/kryptTag.ts:11 (KRYPT_TAG) and shared/kryptTag.ts:33 (hasKryptTag regex).
   - The AI cannot turn Boost off (electron/mcp/tools.ts:2695-2701). The user has to click through a 5-page goodbye (src/components/BoostButton.tsx:25-37).
   - The only regular call to Krypt is the update check (electron/update.ts:16,19,57), and it only parses installer names. A remote pause therefore needs new code shipped first, and installs that never update will never see it.
2. **No tag-health check.**
   - Opening the tag page starts the session and reads the tag size, whatever the page shows (electron/browser.ts:2287-2291, 1324-1331).
   - networkRead stores nothing unless it finds an "N posts" or "N views" count (electron/store.ts:1996-2006; shared/network.ts:34-50).
   - The code has no strings for "hidden", "no results" or restriction notices.
3. **YouTube boost path.**
   - Boost likes and subscribes come back as `kind:'free'` (electron/browser.ts:1481,1486).
   - Correction from the verifier: YouTube has no engagement limits, human-check hold or watch-only mode for *any* action (browser.ts:899-900 returns null for YouTube; warmup.ts:249 limitKeys youtube = posts and gap). So Boost is not uniquely skipping them. Two defects are real, though.
   - (a) boostLine tells the AI "it all counts in today's limits", which is false on YouTube.
   - (b) Warm-up gap: YouTube days 1-7 are warm-up and boosting starts on day 4. On days 4-7 the AI is told "follow no one", but the hub allows up to 2 subscribes, because BoostWindow carries no warm flag (browser.ts:1317-1329).
4. **YouTube boost comments.**
   - They are `kind:'other'` (browser.ts:1491).
   - They are never recorded or counted: the per-thread cap and recordAction both skip YouTube (browser.ts:3757-3760, 3776, 4062).
   - They skip the multi-channel (ytPeers) check that likes and subscribes get (browser.ts:1476-1491). In a Chrome profile with several channels, a comment can go out from whichever channel is active, which links those channels.
5. **Caps are only words on four platforms.** On Instagram, TikTok, Facebook and Pinterest, "2 comments, 2 follows a session" and "skip this install's own accounts" are only text in boostLine (shared/boost.ts:116-127). The session counters run only in the YouTube classifier (browser.ts:1480-1490), and the own-account check (ownShort) covers YouTube only (browser.ts:1337-1343).
6. **Other profiles on the same computer are not excluded,** and nothing caps repeat engagement between the same pair of accounts.
   - Each profile has its own database (electron/store.ts:111-112).
   - network.met counts how often each creator was met but limits nothing (store.ts:1974-1979).
   - Multi-instance being on by default comes from project notes, so that part is medium confidence.
7. **The tag goes on everything.**
   - needsKryptTag (shared/kryptTag.ts:48-61) has no style or warm-up input. It skips only #ad campaign posts and replies.
   - The hub types the tag in itself (browser.ts:1380-1412, 3922-3935), including in the hub's own Shorts posting (electron/shortsPost.ts:84).
   - So the tag holds clips of other people's streams, Reddit retellings, memes, Pinterest-picture slideshows and day-1 warm-up posts. It also lists every Marketo account publicly from day one.
   - This applies only while Boost is on (kryptTag.ts:31).
8. **Every install behaves the same.**
   - Every install uses the same ranges (shared/boost.ts:88-107).
   - Default run times are on the hour (shared/aiUsage.ts:155-158), with only 30 minutes of jitter (electron/autopilot.ts:34).
   - Every install is told to take "newest and most watched mixed" posts (boost.ts:124).
   - The repeat-text check sees only this install's own texts (browser.ts:3738-3741).
   - Correction: the "2 a day" preset is 10:00+19:00, and users can change the times. That installs actually cluster on the same posts is inferred, not observed.
9. **Krypt's own accounts.**
   - Every install follows and visits the same 20 accounts (shared/kryptFollow.ts:34-72).
   - The follow and the reposts skip the daily limits, including Instagram's warm-up repost limit of 0 (kryptFollow.ts:335-361, 387; browser.ts:3910-3911).
   - These rates are your choice. They are listed here because they tie every install to the same accounts.
10. **The Network page cannot show harm.**
    - "Given" counts any action within a fixed 20-minute window (store.ts:1953-1963).
    - YouTube boost comments are missing from it.
    - YouTube subscribes are counted before anyone checks they took (browser.ts:3966).
    - "Received" is a model: NET_ACTIVE = 0.7, or a fallback that mirrors what you gave (shared/network.ts:153-179).
    - No post is ever left untagged as a control, so nobody knows whether Boost adds reach.

---

## 4. Ranked changes (top 8)

| # | Change | Reach effect | Risk effect | Effort | Owner decision? |
|---|---|---|---|---|---|
| 1 | **Tag-health check.** When the #kryptcc page opens, look for a hidden or restricted notice, an empty page, a sharp drop in the tag count, or almost no posts from other installs. On a hit, skip the session and stop adding the tag on that platform, log it, show a Home notice and post to the Discord webhook. Re-check weekly. **Never switch to a new tag**: hopping tags to get around a restriction is evasion. | None while the tag is healthy | Large: installs stop feeding a flagged tag | Medium, about 1 day plus a live check to capture each platform's real wording | Partly. A hub auto-pause is not the AI turning Boost off, but you ruled that the AI cannot switch Boost off, so confirm this is OK. |
| 2 | **Remote pause flag** read by the existing 12-hour update check from krypt.cc/tools/marketo (per platform, "boost paused"). Keep the last known value if the fetch fails. Move the tag literals into one constant. **Ship it in the next build**: only installs that have this code can be paused. | None normally | Large: stops every updated install within about 12 hours | Low-medium, about 1 day | Yes: what the flag may do. Pause only, not tag rotation, is recommended. |
| 3 | **Drop follows and subscribes from Boost on every platform.** | Small. Follows were 1-3%, at most 2 a session. | Removes the most clearly named pattern (sub4sub, "exchanging for ... follows") | Low | Yes: it changes your feature |
| 4 | **Turn Boost off on YouTube and Pinterest.** On YouTube, add #kryptcc only to videos about Krypt or Marketo, or drop it there. Drop the tag on Pinterest. | Small. Neither platform's reach depends on likes from a small cluster. | Large on these two: YouTube channel loss is the worst penalty in this research, and Pinterest's rules are the most explicit | Low | Yes |
| 5 | **Fix the YouTube boost defects**: no subscribes during warm-up (store warm in BoostWindow), the ytPeers check on comments, record and count boost comments, count a subscribe only once the button reads Subscribed, fix the false "counts in today's limits" line. Moot if #4 is taken. | Negligible | Medium on YouTube | Low, a few hours | No: these are bugs |
| 6 | **The hub enforces caps on all platforms**: session counters for comments, follows and likes on all five sites; refuse actions on handles from any Marketo profile on this computer (a shared handle list); per-creator caps from network.met (for example at most 1 like per 3 days and 1 comment per 14 days per creator); skip the session if the tag holds fewer than about 10 posts from others. | Small-medium | Large while the network is small, because repeat pairs and same-device engagement are the easiest links to spot | Medium, 1-2 days | No |
| 7 | **Narrow what carries #kryptcc**: none on clips of others' footage, Reddit retells, Pinterest-picture slideshows or edgy/raw meme tone, and none before the account's boost start day. Fold the "made with" reply phrase and the boost comments into a lower comment rate (about 0-3%). | Somewhat fewer network views | Medium: lowers the chance of report-driven hiding, the most likely way the network goes dark | Low | Yes: you set "#kryptcc on every post" |
| 8 | **Make Boost opt-in with a plain risk line,** or at the very least a one-step off switch, and stop presenting slow pacing as the safety argument in boost.ts comments, BoostButton and the Network page. | Fewer accounts take part, so less boost per post | The largest single risk cut: users who never opt in carry no network risk, and those who do have chosen it | Low | Yes |

**Also worth doing (lower priority):**
- Spread the timing: random start inside a run, wider jitter, defaults off the hour.
- Fix the Network page: count only real boost actions and label "Received" as an assumption.
- Add a holdout. Leave the tag off a random share of posts so the learning loop can measure Boost's real lift. Today nobody knows whether it helps.

---

## 5. Other ways to run the network (ranked)

1. **Collab posts between consenting users.**
   - YouTube: Studio on desktop has "Invite a collaborator", up to 10 per Short or long video. YouTube says it aims to "recommend the video to the audiences of both the collaborators and the channel". Confirmed today. https://support.google.com/youtube/answer/16554898
   - Instagram: Collab posts take up to 5 co-authors and show on every profile. Buffer says "Add collaborators" works in the web app too, but check it live in a Marketo Chrome profile. https://buffer.com/resources/instagram-collab-post/
   - Partners are matched opt-in through the Krypt Discord, a krypt.cc form or a small directory, and each user approves every invite. This is the best reach lever that is not an exchange.
   - Effort: medium-high.
   - TikTok and Facebook collab features are only test reports or disputed third-party docs, so treat them as "use it if the upload page shows it".
2. **Krypt's own accounts feature the best user posts**, chosen by hand, credited, one way. This is a normal brand showcase that sends Krypt's real audience to users. Keep it under Instagram's unoriginal-repost limits. Effort: medium.
3. **The Krypt Discord as the human layer**: niche channels for finding collab partners, feedback threads and challenge announcements. Humans choose what to watch. The hub never auto-engages on links pulled from it: Discord bans "join-for-join" and engagement manipulation (docs/research/discord-rules-2026-12-07.md:82-83). Effort: low on the app side.
4. **If automated boosting stays, make it watch-first and interest-matched**: like, save or comment only on posts watched to the end *and* in the account's own niche, with the per-creator caps from change #6. This lowers the signal but **is still an exchange** under Meta's and Pinterest's text.
5. **Keep #kryptcc as a "made with" label on a share of posts**, always next to real topic tags, with the untagged posts as a measured holdout. It costs little reach and gives a real number.
6. **A recurring format or series the network starts**, with a topical tag that describes the content (not #kryptcc) and that anyone can join. If only installs post to it, it becomes another flooded shared tag. Add Yours, Duet, Stitch and Remix are probably app-only (not verified), so the browser cannot do them.
7. **Built-in reposts of other installs, rarely, judged on quality, never on a daily quota.** On a quota it is the same exchange pattern again.

**Do not build:**
- A Krypt-run server that hands out engagement targets. It hides the exchange without changing it, and makes Krypt the operator.
- Rotating or topic-split tags to dodge restrictions.
- Small fixed "circles" used for likes. Repeat pairs are exactly what pod detectors key on.

Flag: one pass said Pinterest group-board Pins reach only board members. The verifier found the current Tailwind page says the opposite. Group boards are weak, but not for that reason.

---

## 6. What to watch, and a kill-switch plan without a server

**Signs the tag is being limited**, which each install can read itself from the same public page:
- Instagram: "Recent posts from #kryptcc are currently hidden…" or "We've hidden posts with this hashtag…", or an empty grid. Instagram's notice wording has changed over the years, so capture the current text live.
- TikTok: "This phrase may be associated with behavior or content that violates our guidelines", or an empty result.
- YouTube and Facebook: an empty tag page.
- Any platform: the tagSize reading drops sharply, or the page shows almost no posts from other installs.

**Signs accounts are being limited** (more likely than a tag ban):
- An action block or "try again later".
- A TikTok like drop or "fake likes removed". The like check already exists for the TikTok rests.
- Instagram Account Status says the account is not eligible for recommendations.
- A YouTube strike, or views or subscribers removed.
- Facebook reach collapses to followers only.
- Comments that never appear to others.
- Views per post fall well below the account's own baseline in the days after boost days.

**Kill-switch plan:**
1. **Local auto-pause per platform** (change #1). Every install reads the same public tag page, so detection is spread across all of them. Each install stops tagging and boosting on its own when it sees a notice.
2. **Remote pause** (change #2) through the krypt.cc page the update check already reads. It must ship *before* it is needed. Write down now who flips it and on what signal: for example, two reports in Discord of a hidden tag, or a wave of action blocks.
3. **Per-account pause**: an account stops boosting on a platform after any account-level sign above, like the existing 48-hour read-only hold.
4. **Telling users**: a Home notice, the Discord webhook, and a post in the Krypt Discord.
5. **Never answer a restriction by moving to a new tag.** Treat a hidden tag as an outage of unknown length: no platform gives a duration or an appeal path.

---

## 7. Open questions

- Where did you hear about #tf2edit, and on which platform? A link or screenshot would settle it. You could also open #tf2edit and #kryptcc in your signed-in apps and screenshot any notice.
- How does #kryptcc look today on each platform: post count, any notice, and what share of posts comes from installs?
- Has any install had an action block, a TikTok like drop, or a YouTube strike or view removal since Boost shipped on 2026-12-12?
- Will you accept any of the changes that need your decision: dropping follows and subscribes, no Boost on YouTube and Pinterest, the tag not on every post, Boost opt-in?
- May the hub pause Boost on its own when the tag looks restricted? That is not the AI turning it off, but you ruled that only the Setup button does that.
- Should the remote flag be able to pause only? Recommended: yes, no tag change.
- How many installs run several accounts per person on one computer? That decides how close the network comes to Meta's "network of inauthentic assets" wording.
- Does instagram.com's create flow in a Marketo Chrome profile offer "Add collaborators", and can an invite be accepted on the web? Is YouTube's collaborator field open to every channel?
- Unverified items:
  - A claimed TikTok rule allowing bans of "associated accounts" (seen only on low-quality blogs).
  - The current wording of the Instagram and TikTok Terms automation clauses (archived copies only).
  - Meta's "Inauthentic Sharing" distribution guideline (the page returned 404).
  - The archived 2020 Instagram guidelines quote (the source was unreachable).
