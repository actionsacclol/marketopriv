# Stream clipping: Marketo vs the rivals (2026-11-29)

Research only. No code was changed, the app was not started, and no Twitch, Kick or YouTube page was opened by me. Code facts come from reading the files named. Web facts carry their link. Where I am guessing, I say so.

Earlier reports already cover the platform rules in depth (`docs/research/youtube-2026-11-20.md` lines 39-56, `facebook-2026-11-20.md` line 506, `tiktok-2026-11-20.md` lines 44-51, `instagram-2026-11-20.md` line 25, `whop-content-rewards-2026-11-21.md`). I do not repeat them. This report adds what is new for clipping.

---

## 1. The three things that matter most

1. **Marketo picks the clip by raw views only, and it already holds better signals that it throws away.** The clip's age, how many different people clipped the same moment, the loudness of the sound and (on Kick) the chat for the clip are all in reach today. None of them is used for picking.
2. **Kick raised clips from 60 to 180 seconds this month. Marketo's no-AI cut keeps the first 58 seconds.** On a long clip the ending, which is usually the point, can be cut off.
3. **YouTube said on 1 October 2026 that channels which mainly re-upload clips with "template-based bulk changes" get less Shorts reach.** The "No AI clips" switch does exactly that, posts Public with nobody looking, and its card says nothing about the risk.

---

## 2. What Marketo does today

| Part | What it does | File |
|---|---|---|
| Sources | The user types up to 20 Twitch / Kick streamers per account, and picks "last day" or "last week". | `shared/clipping.ts` (`MAX_CLIP_SOURCES`, `clipsPageUrl`), `src/components/ClipSourcesEditor.tsx` |
| Reading the clips | A hidden window of the hub opens each streamer's clips page (top by views) and reads up to 12 cards: title, length, views, age. | `electron/clips.ts` (`findClips`), `shared/clipping.ts` (`listingFromCard`) |
| Same moment twice | It opens each clip page to learn where the clip sits in the stream. Two clips that overlap 30% or more are one moment. After saving, it also compares the spoken words. | `shared/clipping.ts` (`sameMoment`, `speechOverlap`), `electron/clips.ts` (`withMoments`, `checkSaved`) |
| YouTube videos | For a YouTube link it reads the "most replayed" graph, finds the bumps, and records the part off the page (up to 90 s). | `shared/clipping.ts` (`replayedParts`), `electron/clips.ts` (`recordYouTube`) |
| Captions | Speech is turned into captions on the user's computer (Whisper, about 137 MB). The word being said lights up yellow. | `src/render/transcribe/index.ts`, `src/render/presets/clip.ts` lines 363-390 |
| Layout | "Split": webcam on top, gameplay below. Or cut around the person when the face is big. | `shared/autoClips.ts` (`framingFor`), `shared/presets.ts` (preset `clip`, field `fit`) |
| Cover | The streamer's face at the loudest moment of the clip, with 2-4 big words. | `src/render/cover.ts` (`loudMoments`, `faceMoments`), `shared/covers.ts` |
| With an AI | The AI looks at frames, places the webcam, picks the best 8-45 s, writes the hook and the cover words. | `shared/styles.ts` lines 207-222 |
| With no AI | The hub does it by rules: most-viewed unused clip, word list to skip gambling and slurs, face found by a small on-device model, hook = the clip's own title, look drawn from the clip's address. | `shared/autoClips.ts`, `electron/autoClips.ts`, `src/render/agentTools.ts` lines 52-67 |
| Posting with no AI | YouTube Shorts only, through YouTube Studio in the user's Chrome. Other platforms are by hand. | `electron/shortsPost.ts`, `src/pages/Wizard.tsx` line 776 |

What Marketo has that the rivals below do not: it is free, it runs on the user's computer, it posts and does the warm-up itself, it drops repeats of one moment, and it makes a face cover.

---

## 3. What the rivals do (late 2026)

Most of the prices below come from review sites, not the vendor's own page. Treat them as "about".

| Tool | How it picks the moment | Other things it does | Price | Link |
|---|---|---|---|---|
| **Opus Clip** | An AI reads the long video and gives each clip a "virality score". | AI reframe, animated caption templates, B-roll, scheduler. On Pro: an **MCP connector**, so the user's own AI can drive it, like Marketo. | Free, $15, $29 a month | [opus.pro/pricing](https://www.opus.pro/pricing) |
| Opus "chat exploded" recipe | Counts chat messages in 10-second windows. Flags windows several times above the stream's normal. Starts each clip about 30 s before the spike, "since chat reacts after the moment". Ranks by spike size. | Opus does not read chat itself. The user must bring a chat export (for example from TwitchDownloader). | Pro plan | [opus.pro recipe](https://www.opus.pro/mcp/inspiration/clip-the-moments-your-live-chat-exploded) |
| **Eklipse** | Reads the game picture (kill feeds, victory screens) across "3,000+ games". For IRL and Just Chatting: reactions and "emotional peaks". | Voice command ("clip that"), meme edits, live clipping, posts to TikTok. | $19.99 to $24.99 a month (sources differ) | [eklipse compare page](https://eklipse.gg/compare/eklipse-vs-streamladder/), [Capterra](https://www.capterra.com/p/10015243/Eklipse/pricing/) |
| **StreamLadder (ClipGPT)** | Scans the whole Twitch / Kick VOD or YouTube stream. Says it reads "gameplay, chat hype, and your reactions". Each clip gets a virality score. | Webcam + gameplay vertical crop, animated captions, auto hashtags, "clip that" by voice. A 2-hour stream in about 5 minutes. | AI clipping from $27 a month (third-party figure) | [streamladder.com ClipGPT](https://streamladder.com/clipgpt-features/ai-clipping) |
| **Submagic** | "Magic Clips" cuts 20+ clips from a long video. | Its strength is the edit: animated emojis, zooms timed to words, silence removal, hook title, cover image. | About $12-20 a month to start (sources differ) | [submagic.co](https://www.submagic.co/features/auto-video-editor) |
| **Vizard** | AI clips from long uploads, built for bulk. | Free tier: 60 upload minutes a month, watermarked. | About $15-30 a month (third-party) | [Capterra](https://www.capterra.com/p/10009818/Vizard/) |
| **Klap** | AI clips from a long video. | Captions in 52 languages, reframing, posts to TikTok, YouTube, Instagram, LinkedIn. | Not confirmed | [klap.app](https://klap.app/blog/submagic-alternative) |
| **Sizzle** | In-game events on the user's own Twitch / YouTube. | Free with a watermark. I found little current information. | Not confirmed | [CB Insights](https://www.cbinsights.com/compare/powder-1-vs-sizzle-1) |
| **Powder** | On-device AI. Hears "heightened emotions" and shouting. | Status unclear: one source says it closed in late 2024, others still list it. | Was free | [TechCrunch 2023](https://techcrunch.com/2023/11/20/powder-an-ai-clipping-tool-for-gaming-can-detect-when-a-creator-yells-during-a-stream), [AMD page](https://www.amd.com/en/ecosystem/isv/consumer-partners/powder.html) |

**The big difference.** Every rival works on the creator's **own full stream** and finds the moments in it. Marketo works on **clips other viewers already cut** from someone else's stream. That is cheaper and smart (the viewers did the picking), but it is the kind of account the platforms are now pushing down. See section 5.

---

## 4. Picking better moments with no AI: what data can be reached

"No AI clips" cannot see the picture. It has the title, the speech and the sound. Here is every signal I found, and whether Marketo can get it.

| Signal | Can Marketo reach it? | State today |
|---|---|---|
| Clip views | Yes. Read off the clips page. | Used. It is the only ranking (`rankClips` in `shared/autoClips.ts` line 60). |
| Clip age ("5 hours ago") | Yes. Already read into `age` (`listingFromCard`). | **Read but not used.** Only printed for the AI (`electron/mcp/tools.ts` line 1736). |
| How many people clipped the same moment | Yes. Already worked out (`sameMoment`). | **Used only to drop repeats**, never as a score. |
| Each streamer's normal | Yes. It is the middle value of that streamer's own top clips. | Not used. All streamers are sorted in one list by raw views (`electron/autoClips.ts` lines 171-188), so the biggest streamer always wins. |
| Loudness inside the clip | Yes. `loudMoments` in `src/render/cover.ts` measures it in quarter seconds. | **Used only for the cover**, not for where to cut. |
| Laughter, screaming, cheering, music | Yes, on the computer. YAMNet is a small sound model (about 7.5 MB as ONNX, Apache 2.0) with a "Laughter" class ([Hugging Face](https://huggingface.co/audiojs/yamnet), [MediaPipe guide](https://developers.google.com/edge/mediapipe/solutions/audio/audio_classifier/web_js)). The app already ships the ONNX runtime for the face finder (`src/render/face/index.ts`). | Nothing. I did not test the model in this app. |
| Kick chat during the clip | Probably yes. The clip page itself asks Kick for the chat from the clip's start, and the hub already watches that request go out (`electron/clips.ts` lines 20-33). | **Only the start time is kept.** The answer (the messages) is not read. I did not check what the answer looks like: a guess until tested. |
| Twitch chat during the clip | Maybe. TwitchDownloader exports chat "from VODs or Clips" ([GitHub](https://github.com/lay295/TwitchDownloader/releases)), so the data exists while the VOD exists. Whether the hub's hidden page can read it is untested. | Nothing. |
| Chat over a whole VOD | Hard. No official Twitch route for it that I found; tools use Twitch's private web interface and break when Twitch changes it. | Nothing. |
| YouTube "most replayed" | Yes. | Built (`replayedParts`). But the no-AI maker skips YouTube (`electron/autoClips.ts` line 206). |
| Twitch official API | Yes, with a sign-in. "Get Clips" returns views, exact creation time, length, place in the VOD, game and an `is_featured` mark, sorted by views, by streamer or by game, with "any valid OAuth token" ([Twitch docs](https://dev.twitch.tv/docs/api/clips/)). | Not used. The hub opens up to 12 hidden pages per streamer to learn the same things (`withMoments`). |
| Kick official API | No clips route that I could confirm. A community library says its clip features use Kick's private routes, which "may break without notice" ([docs.rs kick-api](https://docs.rs/crate/kick-api/latest/source/src/api/mod.rs)). | Page reading is the right choice here. |
| Game events (kills, wins) | No. Needs to see the picture and a model per game. This is Eklipse's edge. | Out of reach for no-AI mode. With an AI, the frames already cover it. |

---

## 5. What the platforms allow, and what hurts clip channels

- **YouTube, 1 October 2026.** Rene Ritchie, on Creator Insider: the Shorts recommender now favours original Shorts and cuts reach for channels that "mainly aggregate or re-upload" other creators' clips. Not enough: "VO descriptions of what's happening on screen, minor technical edits, or template-based bulk changes". Enough: your own commentary, analysis, storytelling. No word on credit or permission. No start date, no way to check if a channel was hit. Reach is looked at again when a channel changes. ([Search Engine Journal](https://www.searchenginejournal.com/youtube-original-shorts-reposted-clips-reach/591774/), [Dexerto](https://www.dexerto.com/youtube/youtube-cracks-down-on-clipping-channels-in-shorts-update-prioritizing-original-content-3415700/)). The earlier report has this (`youtube-2026-11-20.md` lines 50-56). **New since then: Marketo gained a switch that posts template clips to Shorts by itself.**
- **YouTube money.** The reused-content rule did not change. It applies to the whole channel, and permission from the creator does not exempt it ([YouTube Help](https://support.google.com/youtube/answer/1311392)).
- **Twitch.** Clips are 5-60 s. A streamer can turn clipping off or limit it to followers or subscribers. Twitch deletes clips in which it detects copyrighted music ([Twitch DMCA guidelines](https://legal.twitch.com/legal/dmca-guidelines), [Lumina](https://luminaclippers.com/blog/clipping-streamers)). I found no Twitch rule about people re-posting clips elsewhere: the risk sits on the platform where the clip is posted.
- **Kick.** Clips are now **10-180 s** ([Kick help](https://help.kick.com/en/articles/7120566-how-to-create-clips-on-kick), [win.gg, 2 Nov 2026](https://win.gg/kick-increases-clip-duration-limit/)). Kick wants clips spread: reports say Kick and its streamers pay clippers. N3on is reported to have paid $1.4M to 303 clippers in five weeks at $40 per 100k views. Clavicular says Kick spent close to $700,000 on his clips in a month, with the Kick logo and channel address in the clips ([Dexerto](https://www.dexerto.com/kick/clavicular-says-kick-spent-nearly-700000-promoting-his-clips-in-a-single-month-3393030/), [Lumina](https://luminaclippers.com/blog/clipping-streamers)). These are the streamers' own claims or second-hand reports.
- **What paid clip programmes ask for.** Tags named in the brief, the streamer's face and name on screen, sometimes a banner burned in, often "no AI-generated videos", an ad label when paid ([Lumina](https://luminaclippers.com/blog/clipping-streamers)).
- **Meta and TikTok.** Covered in the earlier reports. Same direction: unoriginal accounts lose reach.

**Plain reading.** Clipping other people's streams still gets huge view counts, and Kick streamers pay for it. But on YouTube Shorts a channel that only does this, in one template, is now the named target. Nothing a template can add fixes that. Two lanes are safer: clipping **your own** stream, and clipping **inside a streamer's paid programme** (they want the clips up).

---

## 6. What high-view clips look like now

I found **no independent data** for stream-clip Shorts. What exists is vendor advice, which mostly agrees:

- Open on the moment. The first second is the hook. Context comes after, if at all ([Lumina](https://luminaclippers.com/blog/clipping-streamers), [Opus blog](https://www.opus.pro/blog/ideal-youtube-shorts-length-format-retention)).
- Word-by-word animated captions, so it works with sound off (same sources; the lift numbers quoted have no method shown).
- Length: sources disagree (15 s up to 60 s and more). YouTube itself has never said shorter ranks better (`youtube-2026-11-20.md` line 37).
- Streamer's face and name on screen. Marketo's split layout and face cover already do this.

So the honest answer on length and style is: test it on the user's own accounts. That is idea 9.

---

## 7. The gaps, ranked (most help for least work first)

### 1. Rank clips fairly, with the numbers Marketo already has
- **Today:** one list, sorted by raw views (`shared/autoClips.ts` `rankClips`). A user who adds one huge streamer and four small ones gets the huge one every time. A clip that is 2 hours old with 3,000 views loses to a stale one with 4,000.
- **Change:** score = views per hour since the clip was made, divided by that streamer's own middle value, with a boost when several people clipped the same moment (add their views together). Take turns between streamers so one account does not post the same face all day.
- **Why:** age is already read, same-moment is already worked out, both are thrown away for ranking. Also give the same score to the AI in `find_clips`.
- **No AI needed. No server. Small.**

### 2. Cut the best part, not the first part (urgent for Kick)
- **Today:** `spanFor` in `shared/autoClips.ts` keeps the whole clip when it is under 58 s, else it starts just before the first word and keeps 58 s. Kick clips can now be 180 s.
- **Change:** use the loudness the cover code already measures. Put the window so the loudest moment sits near its end, with a few seconds after it. For short clips, trim a long quiet lead-in. My guess, not measured: the payoff is late, because people press Clip after the thing happened.
- **No AI needed. No server. Small.** (`loudMoments` moves from `src/render/cover.ts` to shared use.)

### 3. Say the YouTube risk plainly, and watch for it
- **Today:** the "No AI clips" card (`src/components/NoAiClips.tsx`) says clips "go up without anyone looking at them first". It does not say that YouTube now pushes down channels that mainly do this. The wizard's clip-channel plan is the same.
- **Change:** one plain paragraph on the card and in the wizard, with the date and what YouTube said. A soft warning (not a cap) when an account's last 30 days are mostly clips. A note when the last few Shorts fall far below the account's usual views.
- **Why:** about 1000 new users; "clip channel" is a wizard mode. They should hear it from the app, not find out from dead views.
- **Small.** Words plus two checks.

### 4. Use the chat: where chat went off inside the clip
- **Today:** on Kick the hub sees the page ask for the clip's chat and keeps only the time (`electron/clips.ts` lines 20-33).
- **Change:** read the answer too. Count messages per few seconds. The spike marks the moment (chat reacts a little after it, so look just before). Use it for the cut (idea 2), the cover frame, and an honest hook: "chat lost it" only when chat really did. Later: show one or two real chat lines on screen, as Opus suggests.
- **Unknown:** the shape of Kick's answer, and whether Twitch clip pages give chat the same way. Needs an hour of testing first. This is my best guess of what is reachable, not a tested fact.
- **No AI needed. No server. Medium.**

### 5. A small sound model: laughter, screams, music
- **Today:** loudness only, and only for the cover.
- **Change:** add YAMNet (about 7.5 MB) next to the face model. It names sounds: laughter, shouting, cheering, music. Uses: (a) a laugh or scream beats plain loud for picking the moment and the cover frame; (b) skip clips that are mostly music, since Twitch deletes such clips and music gets claimed elsewhere; (c) skip clips with no speech and no reaction.
- **Why:** this is what Powder and Eklipse sell as "reactions", done on the computer, free.
- **No AI needed. No server. Medium.** Not tested in this app; licence of the exact model file must be checked before shipping.

### 6. "My own channel" mode: the lane the platforms do not punish
- **Today:** Marketo takes ready-made Twitch / Kick clips and YouTube video parts. It cannot take a whole Twitch or Kick VOD (`parseClipUrl` knows clips only). The no-AI maker skips YouTube entirely (`electron/autoClips.ts` line 206). Krypt Editor has `find_shorts` / `make_shorts` for long videos, but that is another app.
- **Change, step one (small):** a switch "this is my channel (or I have permission)". With it, no-AI mode may use YouTube links through the "most replayed" code that is already there.
- **Step two (large):** accept a Twitch / Kick VOD link and find moments in it by chat spikes (idea 4) and sound (idea 5). This is the whole product of Eklipse and StreamLadder.
- **Why:** streamers are a natural user of a free clipper, and their own clips are not "re-uploads".
- **No server. Medium overall.**

### 7. Per-streamer programme rules: tags, name line, banner
- **Today:** the no-AI caption uses fixed tag sets (`shared/autoClips.ts` `TAG_SETS`). Content Rewards campaigns have their own banner and rules (`shared/campaigns.ts`, `electron/campaignBanner.ts`), but a plain clip source has none.
- **Change:** on each streamer in the list, optional fields: required tags, a line to show on screen (for example the streamer's Kick address), and "paid: add the ad label". Clips for that streamer always carry them.
- **Why:** paid clip programmes reject clips without them. It also makes the clip a wanted clip, not a takedown risk.
- **Works with no AI. No server. Small.** The user joins programmes himself, as with campaigns today.

### 8. Caption and edit polish the rivals sell
- **Today:** split clips get white outlined captions with the spoken word in yellow (`src/render/presets/clip.ts`). Zoom is off in split framing. No emoji, no key-word colour, no punch-in.
- **Change, all by rule:** a quick punch-in on the webcam at the loudest moment; colour for numbers and shouted words; a "1-3 words at a time" caption mode (the narrated preset already has it, `shared/presets.ts` field `captions`); cut silences longer than about a second.
- **Why:** Submagic's whole product is this layer. It also gives the per-clip looks (`lookFor`) more to vary.
- **Honest limit:** YouTube calls this "minor technical edits". It helps watch time, not originality.
- **No AI needed. No server. Medium.**

### 9. Read back the results and learn, per streamer and per look
- **Today:** with an AI, numbers come in through `record_reel_metrics` and `get_performance`. The no-AI path never reads how its Shorts did. Each clip's look is drawn from its address (`lookFor`), so there is a ready-made A/B test that nobody reads.
- **Change:** the hub reads the views of its own Shorts from YouTube Studio now and then (same guarded way it posts). Show a small table: views by streamer, by look, by length. Lean the pick toward what works. Suggest dropping streamers that never land.
- **Why:** nobody has real data on clip length and style (section 6). This gets the user his own.
- **No AI needed. No server. Medium.** The Studio posting path itself has not run live yet, so do this after it has.

### 10. Find streamers for the user: top clips by game
- **Today:** the user must know and type the streamers (`ClipSourcesEditor.tsx`).
- **Change:** a second kind of source: a game or category ("Just Chatting", "GTA V"). The hub reads that category's top clips of the day. Also a "suggested streamers" list built from it.
- **Reach:** Twitch shows clips on category pages ([Twitch blog](https://medium.com/twitch-news/clips-are-now-on-game-directories-34692347a3d5), old; the page address today is from my memory, not checked). The official API does it in one call by `game_id` ([Twitch docs](https://dev.twitch.tv/docs/api/clips/)). Kick: I found no confirmed all-channels clips page.
- **Risk:** unknown streamers mean more clips nobody should post. Keep the word list, and keep it off for auto-posting by default.
- **No server. Medium.**

### 11. Optional Twitch sign-in for a sturdier clip list
- **Today:** per streamer, one hidden page for the list and up to 12 more for the moments, within a 30-second budget (`electron/clips.ts` `withMoments`). Page layouts change; human checks happen.
- **Change:** an optional "Connect Twitch" that uses the official API: exact times, place in the VOD, game, `is_featured` (the streamer's own picks), all in one request. Fall back to page reading when not connected.
- **Unknown:** Twitch lists a device-code sign-in for apps like Electron ([Twitch docs](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/)). If it works without a secret key, no Krypt server is needed. If it needs a secret, either each user registers his own Twitch app, or **Krypt needs a server**. I could not confirm which.
- **Medium. Lower impact:** it makes things faster and steadier, it does not make clips better by itself.

### 12. No-AI posting beyond YouTube
- **Today:** the hub posts no-AI clips to YouTube Shorts only (`electron/shortsPost.ts`). YouTube is the one platform that just announced lower reach for clip re-uploads. Paid programmes also count TikTok and Reels views.
- **Change:** the same kind of step-by-step poster for TikTok's upload page, then Instagram.
- **Why:** Eklipse and Klap post to TikTok for the user.
- **Large.** Each platform's upload dialog is its own job, and the YouTube one has never run live yet. Finish and prove that first.

---

## 8. Small things noticed on the way

- `AUTO_CLIPS_MAX_A_DAY = 12` in `shared/autoClips.ts` clamps the user's number. That reads like a hard cap. Flagging it only because the house rule is "no hard caps"; it may be on purpose.
- The no-AI maker tries the top 4 ranked clips, then gives up for that round (`electron/autoClips.ts` line 195). With fairer ranking (idea 1) this matters less.
- `rankClips` drops clips shorter than 8 s but has no rule for very long ones. Idea 2 covers it.

## 9. What I did not check

- I did not open Kick's chat answer or a Twitch clip page. Ideas 4 and 10 need that first.
- I did not run YAMNet in the app.
- Rival prices are mostly from review sites.
- TikTok's September 2026 guideline text: I did not read it. The earlier TikTok report stands.

## 10. Links used

- https://www.searchenginejournal.com/youtube-original-shorts-reposted-clips-reach/591774/
- https://www.dexerto.com/youtube/youtube-cracks-down-on-clipping-channels-in-shorts-update-prioritizing-original-content-3415700/
- https://support.google.com/youtube/answer/1311392
- https://www.opus.pro/pricing
- https://www.opus.pro/mcp/inspiration/clip-the-moments-your-live-chat-exploded
- https://eklipse.gg/compare/eklipse-vs-streamladder/
- https://www.capterra.com/p/10015243/Eklipse/pricing/
- https://streamladder.com/clipgpt-features/ai-clipping
- https://www.submagic.co/features/auto-video-editor
- https://www.capterra.com/p/10009818/Vizard/
- https://klap.app/blog/submagic-alternative
- https://www.cbinsights.com/compare/powder-1-vs-sizzle-1
- https://techcrunch.com/2023/11/20/powder-an-ai-clipping-tool-for-gaming-can-detect-when-a-creator-yells-during-a-stream
- https://www.amd.com/en/ecosystem/isv/consumer-partners/powder.html
- https://help.kick.com/en/articles/7120566-how-to-create-clips-on-kick
- https://win.gg/kick-increases-clip-duration-limit/
- https://www.dexerto.com/kick/clavicular-says-kick-spent-nearly-700000-promoting-his-clips-in-a-single-month-3393030/
- https://luminaclippers.com/blog/clipping-streamers
- https://legal.twitch.com/legal/dmca-guidelines
- https://dev.twitch.tv/docs/api/clips/
- https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/
- https://docs.rs/crate/kick-api/latest/source/src/api/mod.rs
- https://github.com/lay295/TwitchDownloader/releases
- https://huggingface.co/audiojs/yamnet
- https://developers.google.com/edge/mediapipe/solutions/audio/audio_classifier/web_js
- https://medium.com/twitch-news/clips-are-now-on-game-directories-34692347a3d5
- https://www.opus.pro/blog/ideal-youtube-shorts-length-format-retention
