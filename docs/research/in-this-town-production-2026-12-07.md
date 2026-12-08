# "In this town ..." videos: how they are made

Research date: 2026-12-07. Research only, no code touched.

Evidence labels used below: **creator said** (the channel's own words), **seen on the page** (I read it on the source page), **seen in frames** (I looked at real frames of the video), **third-party** (an article or a vendor page), **my inference**.

## The answer

The owner is half right.

1. **Blender is real, but it is not the whole trend.** The biggest long-form channel in the format, Gelo Stories (and its Spanish parent SoyGelo, 5.41M subscribers), says in its own channel description that every scene is animated in 3D in Blender by a team of animators, with Roblox-style characters. Confidence: high (creator said, and the frames look like Blender renders).
2. **The biggest Shorts in the format look like Roblox Studio, not Blender.** R6Rants ("The Granter", 12.7M views in 8 days, almost certainly the "giant monster who grants any wish" video), Gneef, Sphinx and Revan show Roblox's own built-in materials, sky and lighting in their frames. None of them names its software. Gneef's public hiring form asks animators to pick "Roblox Studio (Moon Animator)" or "Blender", so that team accepts both. Confidence that these Shorts are mostly Roblox Studio with Moon Animator: medium (my inference from frames plus the hiring form).
3. **They are not AI-generated video.** I found no top video that looks like Sora, Veo or Kling output, and no creator admitting it. Characters, outfits and sets stay exactly the same from shot to shot, which generative video does not do. Google Flow tutorials for this format exist, but they are small (149 views on one of them). Confidence: medium-high (seen in frames; I could not read comments).
4. **The "token eater" part is the copycat wave, not the originals.** Since about 10 November 2026 a flood of tutorials shows Claude Code driving Blender or Roblox Studio to make the whole video from one prompt. That is where the heavy AI usage is. The originals are made by paid human animators.
5. **Narration is almost always AI text-to-speech, sped up.** The most-named voice is ElevenLabs "Adam", but no original creator confirms it. Confidence: medium for "AI voice", low for "Adam".

So there are three different looks living under one title format: the Roblox Studio look (most viral Shorts), the soft Blender look (Gelo, long-form), and code-drawn lookalikes (the new wave, some in three.js, the same technology our app uses).

## Who makes what (checked channel by channel)

| Channel | Example | Views | Engine | How I know |
|---|---|---|---|---|
| Gelo Stories / SoyGelo | "In This Town, Everyone Is a Monster... Except Me" (16:38) | 706K (EN), Spanish versions 1-4M | Blender, team of animators | Creator said: "Every scene is animated in 3D in Blender by our team of animators, with characters in Roblox style." Frames show soft area shadows, depth of field, fuzzy and rocky procedural surfaces. |
| R6Rants | "The Granter" (150 s, 2026-11-29) | 12.7M | Roblox Studio (probably Moon Animator) | My inference from frames: Roblox built-in grass, concrete and marble textures, Roblox sky, R6 block bodies, drawn faces swapped per shot. Channel says only "Making Funny Roblox Animations". |
| Gneef (2.39M subs) | "In This Town, You Are Not Allowed To Speak" (43 s, 2026-08-17) | 6.5M | Roblox Studio and/or Blender, freelance animators | Creator said: "All scripting, editing, and animations are done by my team and I." Hiring form (seen on the page) asks "What engine do you use to animate?" with two options: "Roblox Studio (Moon Animator)" and "Blender". Frames look like Studio. |
| Revan (326K subs) | "In This Town, Sleeping Inside Is DEADLY" (173 s, 2026-10-09) | 8.3M | Roblox Studio or in-game capture, edited in CapCut Pro | Creator said he edits in CapCut Pro (description is older and talks about gameplay). Frames show real Roblox maps and catalog outfits. |
| Sphinx (599K subs) | "This grim reaper wants to marry me..." | 4.4M | Roblox Studio look | My inference from frames. No software named. |
| Zyrix, TimmyStories, FriendBob, inmytown | many "In this town, ..." Shorts since mid November | 1K-560K each | Code-driven (AI agent) pipelines, most likely | My inference: very clean identical low-poly look, daily output, FriendBob posted 50 stories in about a month. No creator statement. |
| Plotville | "Never Answer the Second Knock" | 28K, most others about 1.4K | three.js + Remotion, no Roblox, no Blender | Third-party (the vendor Townrule describes its own channel): "Plotville videos are not filmed in a game." |

Note on dates: the Gneef Short is from 17 August 2026 and the Revan one from 9 October 2026 (seen on the page). The format was already pulling millions of views on YouTube before the mid-November TikTok wave that most articles describe.

Frame sheets I built from real video frames (open them to see the looks side by side):

- `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\prod_sheet_maxres.jpg` (R6Rants x2, Gneef, Sphinx, Revan, large frames)
- `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\prod_sheet_gelo.jpg` (Gelo Stories, Blender)
- `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\prod_sheet_r6rants_sphinx.jpg`
- `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\prod_sheet_gneef_revan.jpg`
- `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\prod_sheet_zyrix_timmy.jpg`
- `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\prod_sheet_code.jpg` (Plotville three.js, Zyrix, TimmyStories)
- `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\prod_sheet_hanako.jpg` (two how-to Shorts)

## The methods, one by one

### A. Hand animation in Roblox Studio (Moon Animator 2)

- What it is: build or borrow a town in Roblox Studio, dress R6 rigs with catalog items, pose them on a timeline with the Moon Animator 2 plugin (or the free built-in Animation Editor), animate the camera, record the screen, then cut in CapCut with voice and captions.
- Who: most likely R6Rants, Gneef, Sphinx, Revan (my inference from frames; Gneef's form names Moon Animator).
- Faces: flat drawn faces swapped per shot like stickers (seen in frames on every channel). No lip sync anywhere.
- Team: Gneef hires animators who "handle the full animation process, with the scripts and models given" and asks for a price per video (seen on the page). So: owner writes, freelancers animate.
- Moon Animator 2 is a paid plugin. One blog says $29.99; I could not open the store page to confirm.

### B. Hand animation in Blender

- Who: Gelo (creator said). Gneef accepts Blender animators too.
- Output is 16:9 long-form: Gelo Stories uploads run 25-28 minutes, close to daily, and the same episode is posted in Spanish and English (seen on the page). That volume means a team and heavy reuse of sets and characters (my inference).
- Render engine: not stated by Gelo. The open-source copy of this look uses Eevee, not Cycles (see C).

### C. AI coding agent driving Blender (the "token eater" route)

- Flashloop Twins tutorial, 2026-11-10, 273K views: Claude Code (Opus 5.5, bypass permissions) with a Blender connection "builds the 3D scene, rigs and animates the characters, and renders the video with captions, music and a thumbnail in about thirty minutes" (creator said, video description).
- Mr omi tutorial, 2026-11-17, 89K views: one prompt gave "36 shots, 57 sound effects in 33 minutes", cost "about 1% of my weekly limit on Opus 5.5 (realistically 13 to 20 a week on the $20 Claude plan)", and a member made "37 videos in one night on the $100 plan" (creator said). Uses real Roblox character models, 28 drawn faces swapped like stickers, and an unnamed open-source model that animates a character from one sentence.
- Town Story Engine (open source, MIT, 92 stars): Claude writes a `plan.json` saying, per sentence, where it happens, who stands where and what they do on which word. The engine does the rest. I read its render script: it sets `scene.render.engine = "BLENDER_EEVEE"` at 16-32 samples with motion blur and calls the look "Roblox Future-like". Its animation comes from Python move code (walk, jump, sit, fall, with spring physics) plus Roblox's own default R6 animations and classic emotes pulled by asset id. README: "A 60-second video takes roughly 5-30 minutes to render in full quality, depending on the computer."
- Another Blender skill is quoted at "about 5 hours per episode" (third-party, Atlas Cloud).

### D. AI coding agent driving Roblox Studio

- Roblox Studio has an official MCP server and lists Claude Code as a supported client (official docs, seen in search results).
- laSenu's free skill (MIT, 126 stars): "a 74 s video with 4 places took 30 minutes to the first approval and 76 minutes in total (32 of them rendering)". First session "several hours" and "uses a lot of Claude usage". Render 15-35 minutes per video. Studio must stay visible while frames render.
- RoShot: a paid Roblox Studio plugin. Paste a script, pick cast and voice, press Film. About 50-70 credits per video, which works out to roughly $0.60-$1.10 (my arithmetic from its price list). Default paid voice is called "Adam - Deeper".

### E. Code-drawn lookalikes (three.js)

- Plotville: three.js scenes rendered frame by frame with Remotion, one reusable kit of sets and characters, about 60 shots for a 95-second episode, one TTS narrator, sound and music made in code (third-party, vendor describing its own channel).
- Atlas Cloud test: Claude wrote a 592-line three.js scene; a 45-second short (15 shots, 1,350 frames, 1080x1920, 30 fps) rendered in 19 minutes in headless Chrome; narration cost about six cents (third-party).
- This is the same approach our app already uses. In frames, Plotville's result is close to the soft Blender look (rounded block bodies, drawn faces, soft shadows).

### F. Generative AI video (Google Flow / Veo and similar)

- Tutorials exist (ChatGPT + Google Flow). I found no viral channel that uses it. The known weakness is keeping the same characters and town across 30-60 shots (third-party, and my inference).

### G. A Roblox game that makes them

- A how-to Short with 1.96M views titled "[No AI]" shows a Roblox experience called "Story Creator": add a set, pick characters, "make them move with keyframes", pick a voice (seen in frames). The game was released 2026-11-06 and has about 843K visits (third-party stats page).

## Animation, voice, captions, music

**Animation.** Originals: hand-keyed by animators (creator said for Gelo and Gneef). Copycat pipelines: canned moves, Roblox default animations and emotes, spring physics, and sometimes a text-to-motion model. I found no mention of Mixamo. A measured guide lists "default animation loops for everything" and "characters sliding" as what makes a video look low effort.

**Voice.** No original creator names a voice. Third-party pages say it is almost always AI text-to-speech. ElevenLabs "Adam" is the most-named guess, sped up in the editor; other pages say plainly that nobody has confirmed it. Measured on current hits (laSenu's file, small samples): 3.5-4.7 words per second, no pause over 0.8 s, pitch 170-213 Hz. Free pipelines use Microsoft Edge voices or Kokoro; paid ones use ElevenLabs.

**Captions.** Burned in, every word in sync, on every hit. Two styles seen in frames: one word at a time in yellow or white with a black outline (R6Rants, Revan, Zyrix), or two short lines with one coloured keyword (Gneef). Gelo long-form uses short white sentence captions at the bottom. Hand-made channels do this in CapCut; code pipelines use word timings from Whisper or the TTS.

**Music and sound.** A quiet bed under the voice plus sound effects on visible events. Measured: about -14 to -16 LUFS overall, music 8-12 dB under the voice. Open pipelines use CC0 sound packs (Kenney) and generated beds.

## Cost and time for a one-minute video

| Method | Money | Time | Source |
|---|---|---|---|
| Freelance animator, Roblox Studio + Moon Animator | $50-60 per minute (one animator's public rate). Job posts range from $4 per video to $13-30 an hour. | First draft in 3-7 days | Seen on the page / search results |
| Do it yourself in Roblox Studio + CapCut | Free, or about $30 once for Moon Animator (unconfirmed) | 3-6 hours (a vendor's estimate for acting and recording; real keyframed work like R6Rants is more like 1-3 days, my inference) | Third-party + inference |
| Blender team (Gelo style) | Unknown | Unknown. Near-daily 25-minute episodes imply several animators | Inference |
| Claude Code + Blender | $20 plan covers about 13-20 videos a week; about 1% of the weekly limit each on Opus 5.5 | About 30-33 minutes hands-off; render 5-30 minutes per 60 s. First video takes "a couple of days" of setup | Creator said |
| Claude Code + Roblox Studio | Claude plan only | 76 minutes for a 74 s video, 32 of them rendering. First setup several hours | Creator said |
| three.js drawn in code | Nothing per video beyond the AI plan | 19 minutes render for 45 s; first one "an afternoon" | Third-party |
| RoShot plugin | About $0.60-$1.10 per video | Not stated | Seen on the page + my arithmetic |
| Generative video (Veo 3.1 API) | About $3-$24 per raw minute at $0.05-$0.40 per second, before retakes | 2-5 hours (vendor estimate) | Third-party |
| Narration (ElevenLabs) | About $0.10-$0.15 per minute of speech | Seconds | Third-party price + my arithmetic |

## Rigs and licences (matters if we copy the look)

- The common Blender R6 rig is the community "R6 IK + FK Blender Rig" on the Roblox developer forum (378 likes). **It has no stated licence.** One open-source skill refuses to bundle it for that reason: "the author did not state a redistribution license".
- Other free R6 rigs have mixed terms (one Sketchfab rig is CC BY-SA, one CGTrader rig is royalty-free).
- Town Story Engine bundles real Roblox avatar items and says they "belong to Roblox and their creators ... use them under Roblox's terms". Its animations are Roblox's own default R6 animations.
- Plotville and Townrule deliberately use their own modelled characters and say they are not affiliated with Roblox. Several guides advise against using real Roblox avatars, logos or assets in anything sold.
- Our own blocky avatars style already avoids the Roblox name and assets. An R6-style body is six boxes with five joints, so nothing from Roblox is needed to draw one (my inference).

## What this means for building it (my reading, not a decision)

- The trend does not require Blender. The most-viewed Shorts are a game-engine look, and at least one channel does it in three.js.
- The heavy AI usage in the copycat wave comes from the agent building sets, placing cameras and checking stills from scratch each time. Pipelines that keep a fixed kit and have the AI write only a per-sentence shot plan are much cheaper. Our app draws the picture itself, so the AI's job would be the script and shot plan only.
- What separates hits from flops in the measured file is story first, then: a readable character within 1.5 seconds, few places revisited from new angles, a camera that keeps moving, shots of about 1.4-2.6 seconds, people who belong in each place, and simple readable faces with big expressions saved for turning points.
- The format is already flooded. The same measured file says "since early November 2026 the 'In this town' format is flooded with one-click AI videos".

## What I could not verify

- **Comments.** I could not read YouTube comments (the request was blocked), so "viewers pointing out AI" is not covered.
- **Transcripts.** YouTube returned empty caption files, so I did not read any narration word for word. "The Granter" being the "giant monster who grants any wish" video rests on its title, its frames and the first caption words visible in frames.
- **"In this town no one looks back".** I found only small copies (the largest about 39K views). The big original may be on TikTok, which I did not open.
- **R6Rants, Sphinx, Revan software.** No statement from any of them. The Roblox Studio call is from frames only.
- **Moon Animator 2 price**, the Upwork job posts (pages refused to load, I saw titles only), and Gelo's team size and cost.
- **The Reddit threads** that vendor pages cite for "made in Roblox Studio" and for "Adam at 1.3-1.4x". I never found the threads themselves.
- Most how-to articles on this topic are written by companies selling a tool for it. I used them for their own numbers only.

## Sources

Creator pages and primary material
- Gelo Stories channel description: https://www.youtube.com/channel/UCUayw3SkGYlGK_XosKVbtZg
- SoyGelo channel description: https://www.youtube.com/@Gelo2MC
- Gneef channel: https://www.youtube.com/@Gneef and its animator form: https://forms.gle/buZrC3PX1qMtUrrG6
- R6Rants "The Granter": https://www.youtube.com/watch?v=afV4GJC0Nig
- Gneef "In This Town, You Are Not Allowed To Speak": https://www.youtube.com/watch?v=crvPRFMpKLA
- Revan "In This Town, Sleeping Inside Is DEADLY": https://www.youtube.com/watch?v=Z4bLux7VOIU
- Gelo Stories "Everyone Is a Monster... Except Me": https://www.youtube.com/watch?v=qDs5QGB1ja0
- Sphinx: https://www.youtube.com/watch?v=bMrE4ok25Xg
- "How to make In this Town/World Videos [No AI]": https://www.youtube.com/watch?v=ijGiCN3WsNA

AI pipeline tutorials and code
- Flashloop Twins (Claude + Blender): https://www.youtube.com/watch?v=IJT0jXZidkY
- Mr omi (Claude in Blender, cost figures): https://www.youtube.com/watch?v=UGnDQQ16iyc
- Simply Azan (Claude + Roblox Studio): https://www.youtube.com/watch?v=qGhhl_mp5Pk
- laSenu skill and measured patterns: https://github.com/laSenu/roblox-in-this-town and https://raw.githubusercontent.com/laSenu/roblox-in-this-town/main/references/viral_patterns.md
- Town Story Engine: https://github.com/CocajolaOffical/town-story-engine (render script: https://raw.githubusercontent.com/CocajolaOffical/town-story-engine/main/bounce/render/blender_render.py)
- Cocajola write-up: https://cocajola.com/claude-ai-roblox-shorts/
- animate-roblox-characters skill (rig licence note): https://github.com/dillydog580/animate-roblox-characters
- Google Flow tutorial: https://www.youtube.com/watch?v=0OuOd0CxGM4
- Roblox Studio MCP docs: https://create.roblox.com/docs/studio/mcp

Third-party and vendor pages
- Plotville pipeline (Townrule): https://townrule.com/guides/how-plotville-makes-its-videos/
- Townrule time and cost estimates: https://townrule.com/guides/how-to-make-in-this-town-videos/
- Atlas Cloud three.js test: https://www.atlascloud.ai/blog/tips/can-claude-make-animations
- oVideo "Are the In This Town videos AI?": https://ovideo.io/resources/are-in-this-town-videos-ai
- oVideo on the voice: https://ovideo.io/resources/in-this-town-roblox-voice
- BloxDevGuides format guide: https://www.bloxdevguides.com/guides/in-this-town-roblox-video/ and voice guide: https://bloxdevguides.com/guides/roblox-narrator-voice/
- GenZ Decoded timeline: https://genzdecoded.com/blog/in-this-town/
- opensourceguy Blender workflow: https://www.opensourceguyai.com/blog/make-roblox-stories-with-ai
- RoShot: https://roshot.com
- Freelance Moon Animator rate: https://crashlimc-short-story-studio.lovable.app/
- R6 IK + FK Blender rig: https://devforum.roblox.com/t/r6-ik-fk-blender-rig-v25/3586405
- Story Creator stats: https://www.rotrends.com/game/10774955833/Story-Creator
- AI video prices: https://www.nihardaily.com/posts/sora-2s-api-is-gone-what-replaces-it
