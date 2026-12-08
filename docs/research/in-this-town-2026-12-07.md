# "In this town ..." videos: combined report (2026-12-07)

Research only. No code was changed. This report merges nine research reports and three skeptic reviews. Where a skeptic refuted or corrected a researcher, the corrected version is used here.

The nine source reports sit next to this file: `in-this-town-trend-`, `-stories-`, `-visuals-`, `-production-`, `-audio-`, `-rules-`, `-automation-`, `-code-blox-`, `-code-pipeline-2026-12-07.md`.

Evidence tags used throughout:

- **[page]** read on the platform's or creator's own page on 2026-12-07
- **[frames]** seen in real still frames of the video
- **[captions]** read from the video's own auto-caption track
- **[creator]** the creator's own words (channel text, site, form)
- **[third-party]** an article, vendor page or tutorial author; treat numbers as unverified
- **[code]** read in our source, with path and line
- **[computed]** arithmetic from numbers above
- **[inference]** a conclusion, not an observation
- **[unverified]** a claim nobody on our side could check

One limit applies to everything: **nobody on our side watched or listened to a single video.** All visual facts come from still frames, all pace facts from caption files, all sound facts from text.

---

## 1. Verdict in ten lines

1. **What it is.** A genre, not a channel: narrated vertical story Shorts with Roblox-look block characters. One impossible rule ("In this town / In this world, ..."), a kid narrator, a twist. YouTube shows 124K videos from 38K channels on #inthistown [page].
2. **It is not new.** The format was already pulling 6M to 29M views per Short in July 2026. What is "blowing up right now" is a TikTok meme on top of it (the "huss huss huss" video of 2026-11-13, 104.2M plays) and the copycat flood that followed [page].
3. **The owner's two examples.** The wish monster is R6Rants, "The Granter" (12.7M views, 2026-11-29, 150 s), confirmed in frames. No big original of "no one looks back" was found; the closest is Cuby Bro's "Nobody Turns AROUND" (436K) and the clones sit under 50K [page].
4. **How they are really made: two ways, not one.** The top YouTube Shorts (Blocko, Noobified, Gneef) look filmed inside Roblox Studio by paid human animators [inference from frames and hiring forms]. Blender is confirmed by the creators themselves for Gelo Stories, Cuby Bro and the meme's originator, who sells a Claude + Blender kit [creator]. Nobody was found using AI video generators.
5. **"Token eater" is right for one branch only.** It fits the wave of AI agents driving Blender or Roblox Studio (30 minutes to 5 hours per video by the makers' own accounts; nobody publishes token counts). It is not built into the format: when a fixed kit draws and the AI only writes a plan, the AI cost is the script.
6. **Can we build it: yes, in the app's own renderer, with nothing to install.** The look of the hits is a bright real-time game look with limited animation. What makes it read as "this format" is the edit: one-word captions, a camera that never stops, a cut every 1.4 to 2.6 seconds, a fast deadpan narrator.
7. **Recommended way.** A new preset `town` that reuses the existing blocky avatar but not the two-avatar blox stage: a real town map, a place per line, a cast of up to about six plus a crowd, a monster, and an automatic shot picker. The AI writes one row per sentence. About 21 file-level changes, 2,500 to 3,500 new lines [inference]. The first step is a look and speed test on a bare scene, before any set is built.
8. **The heavier option.** Blender as an opt-in "high quality render" of the same plan, later, and only if the look test falls short. It needs Blender 5.x (366 to 425 MB), a real GPU and roughly 22 to 37 minutes per 150-second video on an RTX 3080, hours on a weak PC [computed, unmeasured for characters]. Leave out AI video generators and Roblox Studio.
9. **The real risks are not technical.** (a) Reach: no code-drawn look-alike without Roblox assets has been shown to get real views on its own story, the field is flooded, and mid-size channels are cooling in December. (b) YouTube's monetization policy names "a highly similar storyline template across multiple videos". (c) Roblox claims "derivatives" of its classic block avatar for commercial use; our own cast lowers that risk but does not remove it. (d) Child-looking characters in dark stories.
10. **What is missing before building.** Ten minutes of the owner watching four videos (lip sync, voice, music, how much the characters really move), a link to the "no one looks back" video he saw, and one timed test render: our engine has never rendered more than 36 seconds, and the target is 135 to 150.

---

## 2. The trend: origin, channels, numbers

### 2.1 Size

| Tag (YouTube's own hashtag page) | Videos | Channels |
|---|---|---|
| [#inthistown](https://www.youtube.com/hashtag/inthistown) | 124K | 38K |
| [#inthisworld](https://www.youtube.com/hashtag/inthisworld) | 27K | 8.7K |
| [#husshusshuss](https://www.youtube.com/hashtag/husshusshuss) | 40K | 14K |

All [page], 2026-12-07. TikTok totals exist only from a tool vendor (72K videos / 840M views on 19 Nov, about 196K / 2.6B on 1 Dec, [makeviral.ai](https://www.makeviral.ai/tools/in-this-town-ai-video-generator)): **[unverified]**, TikTok's tag page gave no counts to a plain request.

Not everything under the tag is Roblox-look: the most-viewed Short on YouTube's #inthistown page is photoreal AI video ("Every Turkey Gets Pardoned", 8.66M) and there are anime edits [page, frames].

### 2.2 Timeline (corrected)

| Date (2026) | Event | Evidence |
|---|---|---|
| about June | Roblox story Shorts already huge before the title wording ("He could see everyone's true shadow", 44M; Baseplate "The One Survivor", 6.97M on 16 Jun) | [page] |
| 17 Jul | cannonanimates, "In This World, Everyone Can Turn Off Fear", 35 s, 6.1M. **Earliest "In This World" story found** | [page], skeptic check |
| 26 Jul | ItsGuestCap, "In This World, Everyone Had One Wish...", 59 s, **29.1M** | [page], skeptic check |
| 30 Jul | cannonanimates, ["Mirrors Showed People's Happiest Moment"](https://www.youtube.com/shorts/GyWVIAIqRYI), 51 s, 9.6M | [page, frames] |
| 2 Aug | ItsGuestCap, "Everyone Is Born With One Word They Can't Say", 72 s, 18.0M | [page] |
| 17 Aug | Gneef, ["In This Town, You Are Not Allowed To Speak"](https://www.youtube.com/shorts/crvPRFMpKLA), 43 s, 6.47M. **Earliest story-format "In This Town" title found** | [page] |
| 25 Aug to Oct | Ryex, BloxyRiddles, Gelo Stories, Cuby Bro, Spok Stories join. Lengths grow from under a minute to 110 to 170 s | [page] |
| late Oct to 3 Nov | Ryex posts four Shorts at 13M to 17M each | [page] |
| 4 Nov | TikTok account @larpniverse created | [page] |
| 5 Nov | Blocko's first story | [page] |
| 13 Nov | @larpniverse, ["While they are out partying"](https://www.tiktok.com/@larpniverse/video/7707635922652630285), 75 s. He already tagged it #inthistown | [page] |
| 15 to 16 Nov | Near line-for-line copies appear about 53 and 75 hours later (5.3M and 2.9M plays) | [page, captions] |
| 19 Nov | Know Your Meme files the meme ("36 million views in six days") | [third-party]; the page itself refused our fetch |
| 7 Dec | Original at 104.2M plays, 17.5M likes, 3.5M shares; account at 992.7K followers from 28 videos | [page] |

"Earliest" means earliest found. Nobody could page through channels' old uploads, so earlier ones may exist.

### 2.3 Who is biggest (all [page], 2026-12-07)

| Channel | Subs | Total views | Typical length now | Notes |
|---|---|---|---|---|
| [Xenost](https://www.youtube.com/@Xenost-j3i) | 2.19M | 3.41B | 46 to 61 s | Family comedy opening "In this world". About 8 Shorts a day right now. Says "made in Roblox", "our team animates every scene" [creator] |
| [Gneef](https://www.youtube.com/@Gneef) | 2.39M | 2.22B (includes older videos) | 157 to 177 s | 3.6 Shorts a day. "my team and I" [creator]. 5 Dec upload: 16.7M |
| [Baseplate](https://www.youtube.com/@ItsBaseplate) | 1.22M | 1.44B | 152 to 164 s | 3 a day. Says he animates and edits everything himself [creator], hard to square with the output |
| [Peter](https://www.youtube.com/@PetersGang) | 1.53M | 1.05B | 92 to 148 s | 6 a day. School / crush rule stories |
| [Blocko](https://www.youtube.com/@blockotown) | 269K | 272.6M from 39 videos | 122 to 172 s | The late breakout: best 33.8M, median 5.6M. First six uploads got only 118K to 268K; last three (5 to 7 Dec) 224K to 828K |
| Noobified | n/a | n/a | 146 s | ["Death World"](https://www.youtube.com/shorts/aMpqmfrHDVs), 32.1M, 2026-12-01 |
| [Ryex](https://www.youtube.com/@RyexRBLX) | 718K | n/a | 145 to 169 s | Several Shorts at 13M to 17M; 3.1M on 2 Dec |
| ItsGuestCap | 676K | n/a | 59 to 72 s (July hits) | The 29.1M July Short |
| VoidCast | 529K | n/a | n/a | "I animate stories in Roblox" [creator]. Files takedowns against re-uploads |
| [BloxyRiddles](https://www.youtube.com/@BloxyRiddles) | 450K | n/a | 140 to 174 s | "X is DEADLY" titles, 8M to 14.7M |
| R6Rants | n/a | n/a | 150 s | ["The Granter"](https://www.youtube.com/watch?v=afV4GJC0Nig), 12.7M in 8 days |
| [TeamDeam](https://www.youtube.com/@TeamDeam-q6r) | 983K | 101.6M | n/a | Ranks by subscribers, not by current reach |
| [Gelo Stories](https://www.youtube.com/@GeloStories98) | 786K | 254.5M | 110 to 130 s Shorts, 16 to 28 min episodes | New Shorts only 6K to 32K. Best Shorts 3.1M to 3.6M |
| [Kip Stories](https://www.youtube.com/@Kipstoriess) | 81.6K | n/a | 158 to 179 s | 9.6M on 28 Nov, 233K to 435K on 5 to 6 Dec |
| [Cuby Bro](https://www.youtube.com/@cubybro) | 74.4K | n/a | 108 to 160 s | "Animated in Blender" [creator] |

The biggest single Shorts on YouTube: Blocko ["Slowpoke"](https://www.youtube.com/shorts/iFfrPSpYHaY) 33.8M (135 s), Noobified "Death World" 32.1M, Xenost ["my DAD is the weakest man alive"](https://www.youtube.com/shorts/vdtc97lbbNI) 29.4M (61 s), ItsGuestCap 29.1M (59 s), Blocko ["Off Switch"](https://www.youtube.com/shorts/tR_CZjmaN0k) 24.9M, ["Early Bird"](https://www.youtube.com/shorts/kaN6pCDq7k8) 20.7M.

Gneef, Baseplate and Blocko share the same description line ("#shorts #roblox #entertainment #viral #relatable") and the same "Two Words + emoji" title style [page]. Common owner or exact copying: unknown.

### 2.4 Do copycats do well?

Top-heavy, not winner-takes-all.

- **Late breakouts exist but are rare.** Blocko is the one clear case, and its first six uploads flopped.
- **Mid tier: one hit per 10 to 25 uploads.** GnarlyWords (1 of 21 over 2M), OddlyBlox (2 of 17 over 1M), @InThisTown37 (1 of 26 over 1M) [page].
- **Long tail: almost nothing.** Searches for the owner's two titles return 25 Shorts each, mostly 1K to 5K views; best look-back clone 39K, best wish-monster clone 46K [page]. FriendBob has 203 videos at mostly 3K to 27K.
- **Is it holding?** The meme is slowing (about 94M plays in 18 days, about 10M in the next 6). The top two or three story channels still hold (Gneef 16.7M on 5 Dec). The mid tier looks like it is cooling: Kip Stories, Ryex and Blocko are all far below their November numbers on their newest uploads [page]. Some of that is freshness; nothing found predicts January.
- **Code-drawn look-alikes:** the only confirmed three.js channel that could be checked, Plotville, peaks at 28K and mostly sits near 1.4K [page, third-party]. The two "toy-look" videos at 3.7M and 4.2M are remakes of the meme's own story at its peak, and one of them looks like a Blender render [frames]. **No look-alike without Roblox assets was found getting real reach on its own story.**

---

## 3. Story anatomy, script template, original premises

Basis: 25 full TikTok transcripts (auto-captions), plus titles, exact lengths and description openings for about 200 YouTube videos. **No YouTube transcript was read**, so the scripts and endings of Gneef, Baseplate, Blocko, Ryex and Kip Stories are known only from titles and one-paragraph descriptions.

### 3.1 Three story kinds under one opening line

| Kind | Where | Length | Words | Shape |
|---|---|---|---|---|
| Comedy "except me" loop | TikTok meme wave | 55 to 90 s | 160 to 270 | "Everybody does X. Except me." He grinds alone, wins in public, the town copies him, the last line flips the first |
| Rule story (both of the owner's examples) | YouTube Shorts, TikTok | 110 to 180 s now; July hits were 35 to 72 s | 350 to 700 | A forbidden action or a yearly ritual with an unnamed "it", a kid, a loophole or a dark twist, often a Part 2 |
| Family / school comedy | Xenost (most total views) | 46 to 61 s | not measured | Opens "In this world, ..."; no "except me" loop |

Long is the current habit of the rule-story channels (median about 137 s across the 18 highest-viewed Shorts), not a requirement for reach.

### 3.2 The opening line

Three moulds cover nearly everything [captions, page]:

1. **Universal + exception:** "In this town, everybody [does X] except me."
2. **Cause and effect on the body or wallet:** "your [neck / head / hat] grows every time you [say no / lie]".
3. **Prohibition or ritual with an unnamed thing:** "never [tell it your name]"; "once a year, one kid has to [play a game against it]. This year, it's me."

Rules of the line: the rule is the first words, one sentence of 8 to 15 words, then a sting of 2 to 6 words ("Except me." / "This year, it's me." / "Not even at your soup."). The next sentence often starts "You see," and gives three examples. Horror hooks add a personal stake at once. The monster is "it" or a job title (the Keeper, the Listeners, the Granter).

### 3.3 What the rules are about (rough tally over about 200 titles)

| Rule type | Examples | Share |
|---|---|---|
| A forbidden everyday action | look back / up / down, blink, move, sleep, cry, say a name | about a third |
| A thing with a ritual | wave back, give it a present, beat it at a game, yearly wish | about a fifth |
| A body change with a trigger | neck, head, height, age, float, turn to gold | about a sixth |
| Everybody has X, except me | powers, dragon, imaginary friend, letter, luck number | about a sixth |
| A number or meter on everyone | steps left, battery %, price tag, population counter | under a tenth |
| A place that is wrong | recess never ends, water rises a stair a night | under a tenth |

Strong rules are one sentence, visible on screen, absurd but concrete, touch everyone daily, and hit the narrator differently from everyone else.

### 3.4 Narration (TikTok transcripts; may not carry over to the YouTube channels)

- First person, a kid of 10 to 13, in 24 of 25 transcripts. Ryex's descriptions read third person ("But Leo didn't"); nobody heard the audio.
- Rule and town in the present tense, events in the past, last beat back in the present.
- Mean 7.1 words per sentence; 56% of sentences are 6 words or fewer; median 41 sentences per video. Sentence breaks are the captioning machine's, so approximate.
- Dialogue is quoted inside the narration, roughly 10 to 20% of sentences (hand count on three transcripts).
- Nobody states a moral. Endings in the 25: flip or callback 10, cliffhanger / part 2 / vote 5, dark twist in the last sentence 3, villain punished with a joke 2, ironic happy 2, others 3.
- Stock phrases: "You see,"; "But not me."; "Then came the biggest [X] of the year."; "The whole crowd went silent."; "I told him the truth."; "Nobody has ever come back."; "This year, it's me."; "My name is [X]. I'm 11."
- Devices: lists of three with the third absurd; hard numbers instead of adjectives; a named throwaway that returns in the last line.

### 3.5 The wish-monster story as told by its clones

"Once a year, a monster grants one person any wish they want. Then it eats them. The only way to survive is to wish for something it can't do." A golden envelope chooses the kid; a grandparent's saying ("a good box keeps bad things out"); the wish is "Build a box so strong even you can't escape it"; last image is knocking from inside the box. Source: descriptions of two small clones ([Faru3d](https://www.youtube.com/shorts/TyhKBynYvD8), [POV Path](https://www.youtube.com/shorts/Zm6HDdCmTNI)) [page]. R6Rants' own script was not read.

### 3.6 Template A: the rule story (default; 135 to 160 s, about 470 to 620 words, 60 to 90 sentences)

| Beat | Share | Content |
|---|---|---|
| 1 Rule + stake | 0 to 4% | "In this town, never ___." / "once a year, one kid has to ___." Then the personal hook in one short sentence |
| 2 Life under the rule | 4 to 18% | 3 to 5 concrete images of ordinary people living around it. One funny, one sad |
| 3 The rules of the rule | 18 to 25% | What triggers it, what it cannot do. Numbered if there are three |
| 4 Me | 25 to 32% | Name, age, why I am the exception or why it is my turn |
| 5 Those before me | 32 to 42% | Two or three past cases, one line each, each a different way to fail |
| 6 Wrong details | 42 to 52% | Small oddities told flatly with an innocent excuse. A grandparent's saying |
| 7 Countdown | 52 to 62% | A number that shrinks or a date that arrives |
| 8 Plan | 62 to 75% | Three failed ideas in three sentences, then the real one, half hidden |
| 9 Face to face | 75 to 92% | In front of the whole town. One line from the thing. The loophole lands, or fails |
| 10 Last line | 92 to 100% | A sentence that re-reads everything, a quiet image that the thing is not quite gone, a callback, or "Part 2". No moral |

### 3.7 Template B: the loop (short option; 60 to 75 s, 220 to 270 words, 35 to 45 sentences)

| Beat | Time | Content |
|---|---|---|
| 1 Rule | 0 to 4 s | "In this town, everybody ___. Except me." |
| 2 Tag | 4 to 7 s | A sound or short phrase that returns 3 to 4 times (our own, never "huss") |
| 3 Proof | 7 to 18 s | "You see," + three examples, third absurd, name one throwaway |
| 4 Roll call | 18 to 27 s | Friend, neighbour, grandparent, one line each. "But not me." |
| 5 Big day | 27 to 36 s | The public event; they laugh at him |
| 6 Win | 36 to 45 s | Tag again, a hard number, silence |
| 7 The line | 45 to 52 s | Someone asks how; he answers with the rule |
| 8 Town copies | 52 to 64 s | Three quick vignettes |
| 9 Flip | 64 to 72 s | He is now the exception the other way; the throwaway returns |

### 3.8 Writing rules for the AI

- First person, a kid's vocabulary, one name kept across a series.
- Mean 6 to 8 words a sentence; at least half the sentences 6 words or fewer; never over 25.
- One fact per sentence, and **each sentence names something that can be shown** (a place, a person, an action). That is what lets the app give each sentence its own shot.
- Numbers instead of adjectives. Dialogue 10 to 20%, one short line at a time, read by the narrator.
- Do not explain the rule's origin unless that is the ending. Do not name the feeling. Do not state the lesson.
- Plant an object or a name in the first 20 seconds that pays off in the last line.

Fill-in skeleton:

```
In this town, [RULE]. [STING].
[Image of the town living with it.] [Second image.] [Third image, the odd one.]
There are only [N] rules. One, [ ]. Two, [ ]. [Three, the one the ending uses.]
My name is [NAME]. I'm [AGE]. And [why I am different / why it is my turn].
[Past person] tried [ ]. [What happened, one flat line.] [Second past person.] [What happened.]
[Wrong detail 1 with innocent excuse.] [Wrong detail 2.] [Grandparent's saying.]
[Countdown: number, number, number.]
I tried [fail]. I tried [fail]. Then I remembered [the saying / rule three].
[The night / the square / the whole town watching.] "[One line from it.]" "[My answer.]"
[What happened, three short sentences.]
[LAST LINE.]
```

### 3.9 Thirty original premises

Written by the stories researcher and checked only against the roughly 200 real titles collected; with thousands of clones posted weekly a collision cannot be ruled out. Use them for our example videos and tests. **Do not ship them as a shared pool for every install**: hundreds of installs posting the same thirty stories is exactly the sameness YouTube penalises.

Funny / "except me":

1. Everybody's umbrella opens by itself right before they get embarrassed. Mine has been open since kindergarten.
2. Whoever finds the red sock in their laundry is mayor for the week. This week it was my dog.
3. Every door opens only to the secret knock, and the knock changes every morning. I deliver the paper that prints it. Today the paper came out blank.
4. Everybody's echo answers one second late. Mine answers one second early.
5. Nobody owns anything for more than a day. At midnight, everything moves one house to the left.
6. There's a giant who will carry anything you can't. Your groceries. Your piano. Your worries. But it never puts anything down.
7. You pay for everything with secrets. The baker knows everything about everybody. I'm the only kid with none. Until today.
8. Every kid gets a job on their eighth birthday, pulled out of a hat. My best friend got firefighter. I got "the moon".
9. Everything that gets lost ends up in one field at the edge of town. Last week I found a door there with my name on it.
10. Every house lives by the clock in its own kitchen. Ours runs twenty minutes slow. I have been late to everything my whole life. Including the thing that happened at noon.
11. Everybody has a theme song that plays when they walk into a room. Mine is four seconds of silence.
12. Every argument is settled by a race to the lighthouse. My mom has never lost. Tomorrow I race her. For my bedtime.
13. Every family has one word nobody else is allowed to say. Ours is "Thursday".

Creepy / rule stories:

14. Something under the bridge will trade you anything you want for a sound you will never make again. My dad traded his laugh for our house.
15. Every photo has one extra person in the back row, and it is always the same man. In last week's, he is standing next to me.
16. Nobody finishes a sentence after sunset. You stop one word short. My little brother just learned to talk, and nobody has told him.
17. The lake gives back everything that falls in. Exactly one year later. Last summer, my brother fell in. He comes back tomorrow.
18. It is against the law to finish a jigsaw puzzle. The town hall keeps the last piece of every box in a vault. Yesterday I found one on the sidewalk.
19. Every kid can hear one song nobody else can, and it gets louder when you are going the right way. Mine went quiet a year ago. Last night it started again. From under the school.
20. The tide goes out once every ten years, and for one day we can walk to the island. Nobody tells the kids why the grown-ups bring shovels.
21. Every front door is painted the colour of the worst thing that family ever did. Ours has been repainted three times.
22. When someone moves away, we keep their house exactly as it was, and take turns living their day, so the town doesn't notice. This week I am Mr. Abel.
23. You can ask the old well one question in your life, and it always tells the truth. My dad asked his the day I was born. He has never told anyone the answer.
24. The oldest person and the youngest person swap houses for one day a year. This year the youngest is my baby sister. And the oldest is a man nobody has ever seen leave his house.

Sad / wholesome:

25. The mailman delivers the letters people only thought about writing. This morning I got one from my brother.
26. Every kid is given a seed the day they are born, and you are only as old as your tree is tall. Mine never came up.
27. Nobody is allowed to win twice. I won the spelling bee when I was six. I have been losing on purpose ever since. Today, losing would cost my best friend everything.
28. Everybody gets exactly one do-over. I used mine when I was five, on a dropped ice cream. Today I need it.
29. The statue in the square points at a different house every morning, and that family cooks dinner for everyone. It has never once pointed at ours.
30. Shoes remember where they have been. Put on someone else's and your feet walk their day. Yesterday I put on my grandpa's old boots.

2, 8 and 12 suit the 60-second loop. 14, 15, 19, 22 and 23 split into parts. 6 and 14 are nearest in spirit to the wish monster without reusing it.

---

## 4. The look, as a style sheet

Basis: real frames of 33 story Shorts from 24 channels, plus the skeptics' own frame pulls. Camera and colour numbers come from two tutorial authors' measurement files ([snx-style](https://github.com/Stupi9/snx-style-skills), [laSenu](https://github.com/laSenu/roblox-in-this-town)); one of them describes "the 20 most-viewed" without naming the videos, and only four YouTube videos in the trend are that large, so **treat those numbers as one house style, not the trend's law** [third-party, unverified].

### 4.1 Three looks exist

| Look | Who | What it is |
|---|---|---|
| A. Studio look (the hits) | Blocko, Noobified, Gneef, Ryex, Revan, Spok Stories, "In this World" | R6-shaped people in towns with real surface textures (wood grain, brick, asphalt), crisp sun shadows, glowing neon parts, no depth of field. A sideways X/Y/Z axis gizmo is visible in the corner of Blocko and "In this World" frames [frames]; that it is Roblox Studio's is an inference |
| B. Soft Blender look | Gelo Stories, Cuby Bro (both say Blender), PurpleHat, TOONIX, the Verntix "huss" remake | Same people, softer light, contact shadows, bevelled edges, photo skies. Leans on traced light in the public kits |
| C. Toy look | Plotville (three.js), TwistBlox, POV Path, zBloxx | Rounded pastel blocks, flat colour, no texture. One author names it as a mark of weak videos ("self-made pastel blocks read as a toy world") [third-party]. **Closest to what our blox preset draws today** |

Target look A's values with our own characters. Its ingredients are real-time ones, which is why our renderer can reach it. The honest gap from where blox is today is texture, town sets, contact shadow and a night that reads as night, not "moody Blender fog".

### 4.2 Mood: bright, not foggy

About 66% of screen time is a warm saturated sunny day, about 34% a cool blue night with warm windows [third-party measurement; the researcher's own palette check on 24 frames agrees]. Heavy fog and volumetric light are rare and live mostly in compilation thumbnails. Horror entries go dark with a vignette; rain and golden hour appear for sad beats.

### 4.3 Characters

- **Body:** six rigid blocks, no elbows, knees or hands, in every hit seen [frames]. Children are the same rig at about 60 to 75% scale.
- **Face:** a large flat 2D drawing in thick black line, swapped for a new expression every shot or two. This is where the acting is. Two drawing styles: very simple (dots and a curve) or bigger cartoon faces with brows, tears, sweat, blush.
- **Lip sync:** reported absent in the hits [third-party]; stills cannot show it, and two public kits ship talking mouths. **[unverified]**. Treat as a choice.
- **Role is read from one item:** fire helmet, mayor's sash and top hat, mailman bag, nightcap.
- **Hero:** one saturated signature colour and one signature item, kept across the channel's videos.
- **On screen:** one in close shots, one to three normally, 8 to about 20 cloned figures in crowd shots.
- **The rule is worn on the body or the street:** a dial on every belt, a note on every forehead, a number over every head, a red warning sign, half the street turned to gold. One author found a big readable character with the rule visible inside the first 1.5 s in 11 of 12 hits and 0 of 5 weak videos [third-party, small sample].
- **Whose assets:** the Studio-look Shorts show Roblox-looking hair, clothing textures and accessories; frames cannot prove they are catalog files, and Blocko's and Gneef's faces are custom drawn. Gelo says "characters in Roblox style". The safe wording is "Roblox classic look".

**For our renderer:** keep our own blocky avatar (`src/render/blox3d.ts`), our own faces and clothes. Add 25 to 30 expressions selectable apart from the move; child scale; role items; rule props. Use a small edge bevel in this preset (large rounding is the toy look). See section 9 for how far the design should stay from Roblox's.

### 4.4 The town

- An American-style suburb: one- and two-storey clapboard or brick houses with white trim, pitched roofs, porches, picket fences; a shop street with striped awnings and lit windows; a brick clock tower; a town hall; a school; bus stops, lamps, benches, mailboxes; asphalt with a yellow centre line; bright lawns; low hills.
- Second common setting: a pastel half-timbered storybook town around a cobbled square.
- Interiors built like film sets: cream or yellow walls, plank floor, one window showing day or night, a few pieces of furniture.
- Readable text inside the world: signs, banners, newspapers, clocks, scoreboards, sticky notes.
- Scale by eye: door about 1.45 character heights, eave 2 to 2.5, lamp 3, clock tower 8 to 12.
- Places per story: 2 to 5 revisited from new angles by one measurement, about 9 to 10 by a reading of two transcripts. **[unverified]**; plan for up to about 10 named spots on one map.

### 4.5 The monster

- **The Granter (the owner's example):** three to four character heights by the researcher's estimate (not checkable from the close-ups), stick-thin, round purple head with pointed ears, glowing yellow eyes, wide grin, top hat, tailcoat, bow tie, white gloves; a smooth custom model, not block-built, standing in an ordinary sunny suburb. It bends at the waist to bring its face down to the kid [frames].
- Other types seen: tall thin skeletal figures in one flat colour with a thin white outline in the dark; black block giants with white eyes; a tall man in a long coat far away on a hill; faces on the moon and on objects; a town built on a creature's back.
- Shared rules: not made of the same blocks as the people, at least twice their height, glowing or pure-white eyes, placed in the same bright everyday town. The contrast is the point.

**For our renderer:** our own designs only. Never copy the Granter or any channel's creature.

### 4.6 Palette (sampled from frames)

- Day: sky `#4062b1` to `#6e97c3`, deep sky `#263767`, lawn `#506e4c` and `#373c22`, warm walls `#c4bdaf` and `#e5e0c6`, wood and brick `#8b5847` and `#a59567`.
- Night: `#02030b`, `#0c1129`, `#16274c`, `#4c5884`, `#8089c0`, warm lights `#a28c4e` and `#c1be87`.
- Warm interior: `#e5d1b3`, `#d5ba7f`, `#cf974f`, `#96774f`, `#73432c`, night window `#23345e`.
- Light targets [third-party]: day brightness 0.42, saturation 0.54, whites under 0.85; night brightness 0.19, saturation 0.69, hue about 234 degrees.

### 4.7 Camera and cutting

- Vertical 9:16.
- **Shot length:** aim for 1.4 to 2.6 s, a cut on a spoken word. That is 70 to 100 shots for a 135 to 150 s video [computed]. Nobody counted cuts on a named video; the researcher's storyboard count gave 22 to 54 picture changes a minute.
- **The camera nearly always moves.** Default: a slow straight push-in of 10 to 25% over the shot at constant speed, cut while still moving. (One measure says 80% push-ins and no static shots; the same file's by-eye pass says 69% and 9% near-static holds.)
- About one shot in three adds a slow 2 to 5 degree roll; some whip-pans; low angles looking up at tall things, high angles on small people.
- Shot mix [third-party]: medium 25%, wide 15%, close 10%, full body 9%, medium close 8%, object inserts 10%.
- Lens: about 70 degrees vertical by default, wider for ground shots, 45 to 55 for faces. No telephoto.
- Hard cuts only; a short white flash on a big turn. No dissolves.
- Opening: start mid-move on a big centred character with the rule visible; first caption word on frame 0; first cut at 1.5 to 2 s.

### 4.8 Captions

Two styles, both seen in hits [frames]:

1. **One word at a time**, lowercase, white, black outline, centred about 70% down, heavy rounded sans (Blocko, Noobified). No colour, no animation.
2. **One to three words**, often uppercase, the stressed word in yellow (red for danger) (Ryex, Gneef, Spok, "In this World").

Position varies by channel from about 58% to 78%. Long 16:9 episodes use ordinary sentence subtitles.

### 4.9 Animation

Limited: stiff whole-limb walks, held poses, face swaps, particle effects (confetti, rain, fire, speed streaks, glow outlines), no physics. Motion comes mostly from the camera and the cutting. **But limited is not the same as canned:** Noobified's animator form quotes "6-12 hours" to "3-4 days" for one 30-second animation, and one author lists "default animation loops for everything" and "characters sliding" as marks of low effort [creator, third-party]. A renderer that only loops stock moves lands on the weak side.

### 4.10 Essential and optional

Essential: the six-block body with a big swapped face; short bold outlined captions synced to a narrator; a moving camera with a cut every 1.4 to 2.6 s; a recognisable town with surface texture and people in it; the rule visible on the characters or street; one hero with a signature colour and item; a full story; for monster stories, one tall thin non-block creature with glowing eyes in the same bright town.

Optional: stickers and speed lines, camera roll, whip-pans, vignette, grade, haze, bloom, rain, coloured key words, 60 fps, depth of field, motion blur.

---

## 5. Sound recipe

Nobody listened. Pace, sound attribution and caption counts are first-hand; pitch, AI-or-human and music level are second-hand.

### 5.1 What the evidence says

- **Pace is fast:** median about 3.5 words a second (about 210 a minute), range 2.6 to 4.2, across 14 TikTok videos; in 8 of 14 there is no gap over 0.6 s [captions; a skeptic re-counted four files with identical results]. Longer rule stories on TikTok ran 4.1 to 4.7 words a second. No YouTube narration was measured. One vendor's "slow, with pauses" is contradicted by the measurement.
- **One narrator reads everyone's lines inline.** Likely, not established: text cannot show a second voice, and two videos have lines that may be separate voices.
- **AI or human:** **[unverified]**. One small creator credits "Voice: ElevenLabs" [page]. "ElevenLabs Adam sped up 1.3x to 1.4x" traces to an unlinked Reddit claim on a vendor page. The "170 to 213 Hz" pitch figure appears word for word in one tutorial author's file and one vendor page, so it is one small measurement repeated.
- **Story videos carry their own sound.** 23 of 23 YouTube Shorts and 14 of 14 TikTok story videos show "Original sound" [page]. Trending library sounds are used by people remixing and lip-syncing.
- **Music:** "Numbers" by TEMPOREX belongs to the TikTok "huss" wave: YouTube shows a song card for it on a ["background music" upload](https://www.youtube.com/watch?v=Ja7Ffpio8ng) and a paid plugin ships it as the trend song. It is a copyrighted release. It is **not** shown for the YouTube hits: none of 27 story videos checked carries a song card. What the top Shorts use is unknown.
- **Mix level:** "music 8 to 12 dB under the voice" and "about -14 LUFS" come from one tutorial author's file, repeated by a vendor. A starting point, not a finding.
- **Effects:** no list from the hit creators exists. One tutorial reports 57 effects in a 36-shot video, which shows the density. Public kits ship CC0 packs (Kenney, BigSoundBank). In the creepy stories a siren, whisper, roar or knock is often the plot.
- **Silence is used on purpose once or twice** (a training montage, "the whole crowd went silent"), never as breathing room.
- **Nobody labels these as AI:** none of 19 TikTok videos opened has the AI label [page].

### 5.2 Recipe for our style

Voice:

- One narrator, first person, reads every character's line. This fits the standing one-voice-per-reel rule. The user's default voice.
- Script it deadpan: short declarative sentences, the narrator never reacts.
- Target 3.4 words a second for funny stories, 3.0 for creepy ones. Our code estimates about 20.7 characters a second at the default 1.15x pace (`shared/presets.ts:1228-1229`), which is roughly 3.5 to 4 words a second for short words [computed, not measured]. So the default pace is probably already in range: measure words per second from the stored word timings before adding any extra speed-up.
- Gap between lines about 0.15 s (the story presets already use a 0.05 to 0.15 `gap`), 0.35 s before the twist, and one or two planned silent beats of 1.5 to 5 s carried by picture and effects.
- No separate character voices. A pitched-down monster line is the owner's call (see section 10).

Music:

- Our own app-made beds only (`shared/presets.ts:53-56`), three moods: light and bouncy; creepy low drone with a sparse figure, no drums; a warm soft ending for the last 5 to 8 s.
- About 10 dB under the voice; cut to silence on the silent beat and one beat before the twist.
- Never "Numbers", never a chart song, never a platform sound, never the "huss" recording.

Effects (recorded, CC0, each tied to something visible, placed just after the word):

- Movement: footsteps by surface, running, door open and slam, knock, jump and land.
- Town: birds by day, crickets and wind at night, crowd murmur, school bell, siren, clock tick, church bell.
- Comedy: crowd laugh, gasp, cheer, abrupt music stop, ding.
- Creepy: whisper bed, floor creak, heartbeat, rising tone into the twist, low hit on the reveal.
- Monster: growl, heavy footstep thuds with a little camera shake, slow breathing.
- A soft whoosh on big place changes only. With a cut every 1.4 to 2.6 s, a whoosh per cut is noise.

Captions: burned in, timed to the stored word timings, one word at a time by default (option: one to three words with a coloured key word), bold white with black outline, about 66 to 70% down, off faces. Hold the picture about 2 s after the last word.

---

## 6. How the originals are made, with confidence

| Who | Method | Confidence | How we know |
|---|---|---|---|
| Gelo Stories / SoyGelo (786K / 5.41M subs) | Blender, a team of animators | High | [creator] channel text: "Every scene is animated in 3D in Blender by our team of animators, with characters in Roblox style." ([channel](https://www.youtube.com/channel/UCUayw3SkGYlGK_XosKVbtZg)) |
| Cuby Bro (74.4K) | Blender | High | [creator] descriptions: "Animated in Blender by Cuby Bro: every frame is a custom 3D scene, not AI-generated video." Sells a course |
| @larpniverse (the meme's originator) | Claude + Blender kit | Medium-high for his method, not proven for the one viral clip | [creator] his site sells a $25 kit: "Claude writes the story, makes the voice and builds the 3D scene", "3D animation runs in Blender on your PC" ([larpniverse.com](https://larpniverse.com/)). Know Your Meme's "created within Roblox" is loose third-party wording. The account is a month old and its bio carries what looks like a token address |
| Blocko, "In this World" | Roblox Studio, recorded sideways | Medium | [frames] labelled X/Y/Z gizmo lying on its side in the corner; a Studio how-to ([ovra.pro](https://ovra.pro/roblox/)) tells people to record with the camera rolled 90 degrees. Blocko says only "made in-house" |
| Gneef (2.39M) | Hired animators in Roblox Studio (Moon Animator) or Blender | High for "hired animators, both engines accepted" | [creator] "my team and I"; its [animator form](https://forms.gle/buZrC3PX1qMtUrrG6) asks "Roblox Studio (Moon Animator)" or "Blender", gives scripts and models, asks a price per video |
| R6Rants, Noobified | Human Roblox animators hired by form | Medium; engine not provable from frames for R6Rants | [creator] forms. R6Rants sends animators "the voiceover + script"; Noobified quotes 6 hours to 4 days per 30-second animation |
| Xenost, VoidCast | "made in Roblox" / "I animate stories in Roblox" | Medium | [creator] |
| Baseplate, Peter | Not stated | Unknown | |
| Zyrix, TimmyStories, FriendBob and the flood since November | AI coding agent pipelines, most likely | Low-medium | [inference] identical clean look, daily output, no statement |
| Plotville | three.js with Remotion, own characters | High | [third-party] the vendor describing its own channel ([townrule](https://townrule.com/guides/how-plotville-makes-its-videos/)) |
| Anyone, with AI video generators | None found | Medium-high that the hits are not AI video | [frames] characters, outfits, sets and sign text stay identical across shots; no creator admits it |

Published time and cost figures (all from the makers; none verified):

| Method | Time per video | Money | Source |
|---|---|---|---|
| Freelance animator, Studio + Moon Animator | first draft in 3 to 7 days | $50 to $60 per minute | [page](https://crashlimc-short-story-studio.lovable.app/) |
| Claude Code + Blender, closed tutorial kits | 30 to 33 minutes hands-off; "about 1% of my weekly limit" | $20 plan, plus paid sponsor credits in one tutorial | [creator], sellers of the kit |
| Town Story Engine (open, EEVEE) | "5-30 minutes" render for 60 s | $0 | [README](https://github.com/CocajolaOffical/town-story-engine) |
| nocodehack engine (open, Cycles) | about 1 h preview at half resolution, about 2 h for the postable version of 60 s on a laptop GPU | $0 | [README](https://github.com/nocodehack/nocodehack-roblox-engine) |
| rblx-animates (open) | about 5 hours per 90 to 120 s episode, 2.5 unattended | $0 | [README](https://github.com/Harishisonline/rblx-animates-skill) |
| Claude Code + Roblox Studio (official MCP) | 76 minutes for 74 s (32 rendering); first setup "several hours", "uses a lot of Claude usage" | $0 | [creator](https://github.com/laSenu/roblox-in-this-town) |
| three.js written by an AI each time | 19 minutes render for 45 s (software rendering); a guide site reports about 2.5 hours for a 53 s Short and most of a day for two-minute stories | $0 | [third-party](https://www.atlascloud.ai/blog/tips/can-claude-make-animations), [guide site](https://www.bloxdevguides.com/guides/claude-in-this-town-roblox-animation/) |

Reading: the owner's "Blender and token eaters" picture is right for the meme's originator and the copycat wave, and wrong for the top YouTube Shorts, which are a game-engine look made by paid people. The Blender kits split evenly between EEVEE and Cycles. The low token figures all come from people selling a kit; other makers report hours and heavy usage. Nobody publishes a token count.

---

## 7. Routes to automate it, compared

Sized for the realistic target: one 135 to 150 s video, 70 to 100 shots, 1080x1920 at 30 fps (4,050 to 4,500 frames). Voice is the same on every route that uses our narrator: about 2,800 to 3,100 characters [computed from `shared/presets.ts:1229`], roughly $0.25 to $0.40 at a third-party per-minute estimate.

| Route | Quality | Money per video | Tokens per video | Render time | User must install | Risk |
|---|---|---|---|---|---|---|
| **A. In-app renderer: new `town` preset on our blocky avatar** | Look A's ingredients are real-time, so reachable [inference]. Short of Blender on bounce light and very soft shadows. Reads as "toy" if sets and textures are thin | $0 + voice | 70 to 100 rows for the AI to write; my estimate 5K to 10K output tokens plus preview rounds. Unmeasured | **Not measured.** Our longest rendered example is 35.9 s | Nothing | Never rendered at this length; the MP4 is built in memory (about 107 to 118 MB) [computed]; unproven reach for a non-Roblox look |
| **B. Blender on the user's PC, fixed kit, same plan** | The soft Blender look (Gelo, Cuby Bro) | $0 + voice | Same as A when the app sends the plan; Blender itself uses none | RTX 3080: about 22 to 37 min [computed from 0.29 to 0.49 s a frame on prop scenes, unmeasured for characters]. GTX 1650: 2 hours or more [estimate]. No GPU: hours or failure | Blender 5.x (366 to 425 MB), OpenGL 4.3 / Vulkan GPU, several GB free, a logged-in session | Our prototype kit has no characters or town, so every set and move is built twice; Python API breaks between Blender versions; shader compile stalls; GPL kit; weak hardware untested; no preview until rendered |
| **C. AI agent drives Blender freely** (what the tutorials sell) | Varies from crude to good | $0 + voice + an AI plan | High and unpublished; one skill has the AI write 39 to 59 KB of scene script per location | 30 min to 5 hours by the makers' accounts | Blender, an agent with code execution | Fragile unattended; open code-execution socket; results depend on the kit, which is closed in the best-known pipelines |
| **D. Roblox Studio (official MCP + screen capture)** | The authentic look | $0 + voice | High; my guess 0.5M to 5M | 76 min for 74 s reported; setup several hours | Roblox Studio, a logged-in Roblox account, a free foreground window | Recording breaks when another window takes focus; ties a paid product to Roblox assets and terms |
| **E. AI video generators** (Veo, Kling, Seedance, Runway) | Unstable: drift in face, clothes, sign text across dozens of clips | About $15 to $150 per 60 s at 50 shots; roughly $30 to $270 at 85 shots [computed from second-hand prices] | Low | Minutes per clip, queued online | An account and credit with a provider | Cost; no hit is made this way; Sora 2 and its API reportedly ended 2026-09-24 [third-party] |
| **F. Import a finished video made elsewhere** (existing clip-reel route) | Whatever the user made | $0 | None | None | Whatever they used | Capped at 90 s today (`shared/presets.ts:286`); the hub does not control voice or captions |
| **G. Hire an animator** | Hit quality | $125 to $150 for 150 s [computed from one animator's $50 to $60 a minute] | None | 3 to 7 days | Nothing | Not automation |

Recommendation: **A now. B later as an opt-in switch, only if A's look test falls short. F is a one-line option for users who already make these elsewhere (owner's call). C, D, E, G: leave out.**

---

## 8. Implementation plan for our codebase

### 8.1 Decisions this plan rests on

- **A new preset id `town`, not a fifth blox world.** The blox draw file assumes two avatars at x = -0.95 / +0.95, depth 0, one world and one time of day per reel, and a 0.2 s glide on every shot change (`src/render/presets/blox.ts:34`, `:349-350`, `:360-361`; `shared/presets.ts:446-447`). A town story breaks every one of those. A separate preset also leaves the three blox formats untouched.
- **Reuse the avatar, borrow the grammar.** The six-part rig, 25 moves, 42 face combinations, look strings, bubbles and name tags are the right raw material (`src/render/blox3d.ts`). The PS2 preset already has the grammar a story needs: sticky `set=` per line, `shot=`, three speakers, night from a line on, hard cut every line (`shared/ps2.ts:62-83`, `src/render/presets/ps2.ts:19-86`, `:184-189`).
- **One row per sentence, and the app picks the shot.** The AI writes: seconds, the spoken sentence, the place, who is there, what they do, the face. An automatic shot picker chooses size, angle and push-in from the measured mix, and never puts the camera inside a wall. This is what keeps the token cost at "a script" instead of "a film".
- **Our own cast, faces, clothes, sets and creatures.** No Roblox name, assets or avatar import (section 9).
- **Bright by default.** Day suburb is the default mood, night second. The code-blox report's foggy night target came from the brief, not from frames.

### 8.2 Stage 0: look and speed test (do this before building any set)

Goal: answer "is the three.js look close enough, and can the engine render 150 seconds" on a bare scene.

| # | File | Change | Size |
|---|---|---|---|
| 1 | `src/render/blox3d.ts` | Export what is private today: `buildAvatar` (`:466`), `act` (`:117`), `place` (`:964`), `faceTexture` (`:266`), the material and box kit (`:713-732`). Give an actor a depth `z`, a free facing angle, a scale. Replace the fixed pair (`:681`, `:937`) with a pool keyed by look so a cast change does not rebuild the stage (`:1050-1056`) | medium |
| 2 | `src/render/presets/blox.ts` | Export the overlay helpers: `bubble` (`:130`), `mark` (`:178`), `nameTag` (`:218`), `bigWord` (`:275`), `titleCaption` (`:304`) | small |
| 3 | `shared/town.ts` (new) | Minimal grammar: places, cast, flag pattern, help text | small at this stage |
| 4 | `shared/presets.ts` | The `PRESETS` entry (models: blox `:422-458`, ps2 `:732-764`); add `town` to `VOICED_PRESETS` (`:89`), a case in `timingFor` (`:1051-1067`), the flag pattern in `beatFlags` (`:1183`) and `flagsOnly` (`:1192`). Add a hidden `toon: 'town'` field now (see trap 1 below) | small |
| 5 | `src/render/presets/town.ts` (new), `src/render/presets/index.ts` | A bare draw file: three or more avatars on flat ground, hard cut per line, constant push-in. `registerPreset('town', draw)`; add the import after `index.ts:14` | medium |
| 6 | `src/render/town3d.ts` (new), look only | ACES tone mapping and an environment map (copy `src/render/duo3d.ts:142-147`); softer shadow radius (`char3d.ts:562`); a shadow box that follows the camera in x and z; an `EffectComposer` chain from `node_modules/three/examples/jsm/postprocessing/` (ambient occlusion, bloom, output), all synchronous per frame; a Fast 3D path without occlusion (`src/lib/perf.ts:34`, `shared/perf.ts:73`) | medium |

Then measure, on this PC and with Fast 3D on: render time, memory and file size for a 150 s dummy reel of about 85 rows; and put two stills next to frames of "Slowpoke" and "The Granter" for the owner. Run it in the test copy with voice off so nothing is bought.

Stop here if the look is not close enough, and decide between more look work and route B.

### 8.3 Stage 1: a good "In this town" video with no extra install

| # | File | Change | Size |
|---|---|---|---|
| 7 | `src/render/town3d.ts`: the town | One fixed map with named spots, not a repeating strip: streets with a centre line, a square, 8 to 12 house variants (clapboard and brick, pitched roofs, porches, lit windows, doors), shop row with awnings, clock tower, town hall, school front, bus stop, fences, trees, hills, street lamps as real shadowless lights. CC0 textures for brick, asphalt, wood, grass. Signs, clocks and papers with readable text. The diorama's piece kit is the pattern to copy and resize (`src/render/presets/diorama.ts:320-457`, `:459-1125`; it is private to that file) | large |
| 8 | `town3d.ts`: interiors | A room shell (floor, three walls, window, door) dressed as bedroom, kitchen, classroom, hall. Pattern: PS2's `room` helper (`src/render/ps23d.ts:508-514`) | medium |
| 9 | `town3d.ts`: moods | A table driving sun, hemisphere, fog, window and lamp glow, sky: day (default), golden hour, night, rain. Night must read as night: today blox night is nearly as bright as day (`blox3d.ts:669-671`); PS2's dark night and camera-side face fill are the model (`ps23d.ts:801-806`, `:848-852`). Sticky per line, eased the way the diorama eases night (`diorama.ts:1475-1524`) | small to medium |
| 10 | `town3d.ts`: crowd | 8 to 20 simple townsfolk on shared materials with a few out-of-sync loops (stand, sway, walk a short path, turn to look). Pattern: `diorama.ts:435-456`, `:1086-1088`, `:2230-2238` | medium |
| 11 | `town3d.ts`: the creature | Our own tall thin smooth-surfaced rig at 2 to 4 character heights with emissive eyes, a thin light outline in dark scenes, one or two costume items, and 3 to 4 moves (loom, bend down, reach, leave). Two or three designs to start | medium |
| 12 | `src/render/blox3d.ts`: faces | Add scared, crying, hollow, smirk, sideways eyes to `faceTexture` (`:266-365`), and let a flag pick eyes and mouth apart from the move (today the expression belongs to the move, `:117-210`). Target 25 to 30 expressions | small |
| 13 | `blox3d.ts` / `town3d.ts`: acting | Facing any way including back to camera and looking over a shoulder (needed for "no one looks back"); child scale; role items on the head; held items (lantern, envelope, bag); rule props worn by everyone (belt dial, forehead note, number over head) | medium |
| 14 | `src/render/presets/town.ts`: the draw file | Sticky place and mood per line; blocking for 1 to 6 actors per spot; the automatic shot picker (shot size mix, eye / low / high angles, constant push-in, slow roll on one shot in three, whip-pan on a place change as in `presets/ink.ts:131-132`); explicit camera position, target and lens as in PS2's `shotCam` (`presets/ps2.ts:41-86`); hard cuts; a white flash flag; walking along a path between named spots over a beat (today walking is a treadmill, `presets/blox.ts:60-69`); checks that the camera is not inside a wall and a face is visible | large |
| 15 | `town.ts`: captions | One-word lowercase white caption at about 69% as this preset's default, plus the one-to-three-word coloured option, using the stored word timings (`voWords`, `shared/presets.ts:1151-1152`) | small |
| 16 | `shared/town.ts` | Full lists: places, moods, cast (up to about 6 leads, each a blox look string), `crowd=N`, creature, face, facing, held item, rule prop, flash; the flag regex and the help text the AI reads. Keep the help short | medium |
| 17 | `src/components/BeatEditor.tsx` | Moves, flag pattern and column labels for the new preset (`:79`, `:126-139`, `:182-193`, `:278-283`) | small |
| 18 | `shared/formats.ts` | `town-story` (135 to 160 s rule story, template A), `town-loop` (60 to 75 s, template B), `town-part` (a series part). Ids must start with `town-` so `list_formats` groups them (`electron/mcp/tools.ts:1824-1826`) | small to medium |
| 19 | `shared/styles.ts` | The style entry with its rules (model blox `:315-333`; keep the own-avatars and keep-it-clean rules `:329-330`), a place in `STYLE_RANK` (`:569`), and the default-on decision (see trap 4) | small |
| 20 | `shared/stylePages.ts` | The style's page with its own length line (model `:285-295`) | small |
| 21 | `shared/sfx.ts`, `shared/sfxLib.ts` | A `town` branch: footsteps on walk beats, door and knock, a low hit for the creature (`MOVE_SOUND` `:481-492`, `TOON_MOVE` `:494-498`, `PROP_SOUND` `:452`, `causeSfx` `:509-583`); quiet-town ambience by day and night | small to medium |
| 22 | `electron/mcp/tools.ts`, `electron/autopilot.ts` | Name the preset and style in the hard-coded lists (`tools.ts:352`, `:359`, `:757`, `:880`); add the style to both "made-up stories" exception lists (`tools.ts:1072`, `autopilot.ts:89`), or the run prompt's "Never invent a story" contradicts it | small |
| 23 | `shared/kryptPack.ts` | Marketing copy that lists styles (`:465`, `:482`) | small |
| 24 | `shared/examples.ts`, `resources/examples/` | One or two voice-off examples from the premise list, made with `scripts/make-examples.mjs` against the test copy (the script reaches the real hub by default) | small |
| 25 | `src/render/engine.ts` | Disclaimer position for the preset (`:400`) | small |

Four traps from the code [code]:

1. **Sound effects recognise a preset by the shape of its fields, not its id.** A preset with `cast` + `set` + `time` and no hidden `toon` field is treated as PS2 (`shared/sfx.ts:505`). Give `town` a hidden `toon: 'town'` field (`shared/presets.ts:835`, `:982` show the pattern).
2. **A set literally named `town`, `street` or `city` gets traffic ambience** (`shared/sfxLib.ts:147`). Name the places with that in mind or add a rule.
3. **The style's rules must say plainly that it runs long.** No existing style goes past 90 s and the per-platform goal text pushes 20 to 60 s (`shared/goals.ts:45`, `:147`). Our own text treats 3 minutes as the ceiling for a Short (`shared/goals.ts:32`).
4. **A new built-in style is ON for every account that never changed its list** (`stylesOf`, `shared/styles.ts:615-621`). There is no "off until switched on" default in the code. A low `STYLE_RANK` position (weight 1) limits its share; a true opt-in needs a small new list in `stylesOf`. Section 10 has the question for the owner.

Product rules to build in at this stage:

- **Seed the cast per install** (looks, signature colour, hero name) so two installs do not share faces and outfits.
- **Tone setting on the style:** funny / wholesome / spooky / dark, default funny or wholesome, with the hard floor in section 9.
- **The AI writes a fresh rule every time.** The style's rules carry the moulds and the template, not a premise list.
- **Mark the preset brand-free** (`brandFree`, `shared/presets.ts:49-50`): these stories carry no product.

### 8.4 Stage 2: length, series, polish

| # | File | Change | Size |
|---|---|---|---|
| 26 | `src/render/export.ts`, `electron/main.ts` | Only if the stage 0 test shows trouble past about 2 minutes: write the MP4 to disk instead of memory (`export.ts:76`, `:137-140`; `main.ts:1060-1077`) and thin the frozen-picture check, which draws a full 3D frame every 0.25 s (`export.ts:235-283`) | medium |
| 27 | `src/render/voice/index.ts` | Report words per second from the word timings; add a stretch only if the default pace misses the target | small |
| 28 | `town3d.ts` | The storybook town as a second map; more interiors; rain, confetti, fire, speed streaks, glow outline; more creature designs; a town-sized thing (a wall, a giant clock) | medium |
| 29 | `shared/series.ts`, the `part` field (`shared/presets.ts:325`) | Part 2 flow for cliffhanger endings; already kept on the same platforms | small |
| 30 | Styles page | The sameness warning and the title / cover word warning from section 9 | small |

### 8.5 Stage 3 (optional): Blender as a "high quality render" switch

Build only if the owner wants it after seeing stage 1. It adds the soft Blender look at the price of a second copy of every set, character and move in Python.

| # | File | Change |
|---|---|---|
| 31 | `electron/blender.ts` (new) | Locator: a path set in Setup, then `Program Files\Blender Foundation\Blender *\blender.exe` (highest version), then PATH, Steam, registry. `findBin` will not find it (`electron/findBin.ts:77-104`); on this PC Blender 5.2.2 LTS is installed and not on PATH. Run `--version`, render each material once, run a 10-frame speed test, pick a tier, show the estimate before rendering |
| 32 | Kit folder under `extraResources` (`package.json:67-88`) | Python kit shipped readable under GPL-3.0-or-later. Start from `docs/research/blender-pipeline-2026-11-21/kit.py` (693 lines; looks, materials, cameras, anchors) and add what it lacks: a blocky avatar builder, the pose and walk library, the town sets, the creature. EEVEE, a small fixed material set, absolute output paths |
| 33 | `shared/presets.ts`, `src/render/export.ts` | The reel stays a normal `town` reel: lines are voiced first, their times go into the plan, Blender renders the silent picture, and the app draws captions and mixes sound over it. Export already reads a video per frame (`export.ts:28`, `:101-109`); `storyVideoTime` (`presets.ts:1315`) needs a "runs straight through" branch |
| 34 | Setup | A switch "High quality render (needs Blender)", off by default. The style itself must keep working without it, so do not gate the style with `styleNeeds` (`shared/styles.ts:627-634`); gate only the switch. Studio preview stays the three.js picture |

Scheduled runs are fine: both autopilot tasks already register with `-LogonType Interactive` (`electron/autopilot.ts:797`, `:1146`), which EEVEE needs.

Cheap alternative for users who already make these with their own Blender or Studio pipeline: raise the clip preset cap from 90 s to 180 s (`shared/presets.ts:286`, clamp at `:990`) so a finished video can be posted through the hub. One line; the owner's call.

### 8.6 What to leave out

- AI video generators, and any per-shot generated footage.
- Roblox Studio, its MCP server, avatar export, username lookup, any Roblox mesh, face, clothing, animation, sound or logo.
- An AI driving Blender call by call (BlenderMCP and similar).
- The "huss" chant and audio, "Numbers", any trending sound.
- Lip sync at first (the hits reportedly have none; unverified). Keep face swaps on cuts and key words.
- Motion-capture libraries. Six rigid parts with procedural motion is what the avatar already does; one public kit does use mocap on this body and nobody compared results.
- Separate character voices.
- 60 fps and 4K, depth of field and motion blur by default, heavy fog.
- Compilations of other people's videos.
- A shipped pool of ready premises.

---

## 9. Rules our product should enforce or warn about

Not legal advice. This is a reading of public terms, policies and one court order.

### 9.1 Roblox IP

What Roblox's own documents say [page]:

- [Terms of Use](https://en.help.roblox.com/hc/en-us/articles/115004647846), effective 2026-11-01: Roblox-owned content includes "avatar models, clothing items"; it "may not be used outside of the Services unless such use is both (a) expressly authorized by Roblox; and (b) consistent with Roblox's Name and Logo Guidelines." Other users' catalog items may be used "only as enabled by the features of the Services, and not independently of the Services." The Terms do not mention videos. They bind people who accept them; against a company with no Roblox account Roblox would rely on copyright, trademark and trade dress.
- [Name and Logo Guidelines](https://en.help.roblox.com/hc/en-us/articles/115001708126), edited 2026-11-01: the Roblox name "(and any name similar to Roblox)", logo and "Classic Roblox Avatars" (R6 and R15, including "derivatives thereof (to be determined in Roblox's sole discretion)") are "not permitted on physical products or commercial content and may not be tied to the development, distribution or sale of any products or services" without a licence, and "we do not grant unsolicited requests for commercial use". "Blox" is named as a similar name in the paragraph about game, user and group names; reading it into the commercial clause is an inference.
- [Staff FAQ, 2022-06-23](https://devforum.roblox.com/t/update-to-roblox-licensing-program-brand-guidelines/1843674): creators "are free to continue using all avatar types in your social media content and you may continue monetizing that content (such as through YouTube ad revenue)". The same post says the Terms were updated "to prevent off-platform, commercial use of Roblox IP including our name, logo, the badge and derivatives of the classic Roblox avatars", and that an avatar may be used commercially "only if the avatar is heavily customized and the classic form is no longer apparent". No newer statement on videos was found.

Roblox v. WowWee (N.D. Cal., 3:22-cv-04476), corrected reading: the September 2024 order did **not** say blocky avatar bases are uncopyrightable or that look-alikes are safe. Roblox's bases were unregistered and its attempt to reach them through four registered avatars failed; the order says "the issue here is not whether the avatar bases themselves qualify for copyright protection." A seven-element trade dress (blocky humanoid, cylindrical head, C-shaped hands, block legs, square or rounded arms, noseless changeable cartoon face, and the combination) survived to trial, with trademark and false advertising claims. The case settled confidentially on 2024-11-12. WowWee had already dropped all Roblox references after a cease-and-desist.

What that means:

- A user's own monetized videos are covered by the 2022 statement and by practice. No enforcement by Roblox against video makers or tool vendors was found; that is an absence, not a clearance.
- A paid product that ships Roblox rigs, catalog items or the logo, or sells itself with the Roblox name, is what the guidelines forbid.
- **Our own six-block cast lowers the risk and does not remove it.** Roblox claims "derivatives" of the classic body at its own discretion, and the trade dress it pleaded describes a blocky humanoid in general terms. Nobody compared our avatar against the seven elements. A lawyer has not looked at this.

### 9.2 Platform policy

- **YouTube monetization** ([policy](https://support.google.com/youtube/answer/1311392?hl=en)) [page]. Not monetizable: "Videos where characters are put in the same situation over and over again with the same outcome (i.e., using a highly similar storyline template across multiple videos)"; content that "mimics existing formats or stories to a degree that the videos feel interchangeable"; "Content that repeatedly uses disturbing themes (such as violence or loss) without building a cohesive narrative". Allowed: "a series following a set of characters across episodes ... in which each video has a distinct storyline", and "a Short that puts your own personalized spin on a trend". The effect is channel-wide ("channels where content feels interchangeable from video to video are not allowed to monetize"). No threshold is published. Reality check: the biggest channels post exactly this template and the eight videos a skeptic checked are up, playable and not age-restricted.
- **YouTube and children** ([child safety](https://support.google.com/youtube/answer/2801999?hl=en), [made for kids](https://support.google.com/youtube/answer/9528076?hl=en)) [page]. Not allowed: "Family friendly cartoons that target young minors and contain adult or age-inappropriate themes such as violence, sex, death". May be age-restricted: cartoons with adult themes that "could easily be confused with family content". The uploader is legally responsible for the audience setting. Horror is one branch of the genre, not its centre; the top of the charts is mostly comedy and "relatable" rules.
- **AI disclosure** [page for YouTube and TikTok; third-party for Instagram]. Not required for clearly stylized animation with a stock synthetic narrator. Required for realistic generated scenes or people, a cloned real voice, and on YouTube also for AI-made music that is the main focus of a video.
- **TikTok** ([guidelines](https://www.tiktok.com/community-guidelines/en/integrity-authenticity)) [page]: "unoriginal or reused material without anything new" is ineligible for the For You feed; "Excessive blood" and "Graphic fictional violence" are limited.
- **Instagram** [page, third-party]: accounts that mainly post unoriginal content lose recommendations.
- **Enforcement so far:** no report of an "In this town" channel being demonetized, struck or deleted. Adjacent cases: 16 channels terminated in January 2026 as inauthentic; five AI kids channels suspended in February; hand-made animation channels wrongly flagged (one reinstated on appeal); and in late December 2025 dozens of Roblox and Minecraft channels lost monetization overnight to automated flagging [third-party]. False positives on blocky-avatar channels are real.
- **Copyright in the format:** the opening line and the one-rule structure are ideas and short phrases, which US copyright does not protect ([copyright.gov](https://www.copyright.gov/help/faq/faq-protect.html)). Specific scripts, a plot retold beat by beat, recurring characters, creature designs, thumbnails, voice recordings and audio are protected. Creators in this niche do file takedowns against re-uploads (VoidCast). Trademark filings on the phrase were not checked.

### 9.3 Must (enforce in the product)

1. No Roblox assets: no avatar models or rigs, catalog hair, faces, clothes or accessories, logo, interface, currency, animations or sounds. Own cast, props, sets and creatures only.
2. No "Roblox" in the style name, in-app labels, marketing, default titles, default captions or default hashtags. Do not add new visible names containing "Blox". Never imply a Roblox partnership.
3. No feature that imports a user's Roblox avatar.
4. Every story is written fresh. The style never fetches, transcribes or rewrites an existing video, and refuses a script that is a near-copy of a supplied reference. No copies of a channel's recurring character or creature (no purple top-hat Granter).
5. No third-party audio: not the "huss" sound, not "Numbers", no trending sounds.
6. Never set or suggest "made for kids" and never add kid-aimed tags for this style.
7. A hard floor in every tone: no gore, no blood spray, no on-screen killing of a child character, no self-harm. Darker tones keep violence implied and off screen.
8. Turn on the platform's AI label only when a reel contains realistic generated footage or a cloned real voice.
9. No compilations of other people's videos.

### 9.4 Warn (tell the user plainly, let them decide)

1. **Sameness.** A channel made only of rule-and-twist Shorts can lose YouTube monetization; quote the storyline-template line. Keep this style's default share low and warn when the user raises it. This follows the existing "limits are the user's choice, warn when over" rule.
2. **Reach.** The field is flooded and no non-Roblox look-alike has been shown to get real views on its own story.
3. **Titles and covers.** Warn on "die", "dead", "kill", blood and similar, since reviewers judge channels by titles and thumbnails.
4. **If the user types "Roblox" or #roblox themselves:** allow it with a note that the characters are not Roblox avatars, that a misleading tag can count against them, and that Roblox asks channels using its name to say they are not affiliated.
5. **A complete arc.** Flag scripts that are only a shock line and a cliffhanger.
6. **The narration voice's commercial terms** before monetizing.

Also worth building: a per-video record (script, date, cast) so a user can show authorship in a monetization appeal; per-install cast variation; more than one story shape and title pattern.

---

## 10. What is still unknown

Things only the owner can settle:

1. **Which exact videos he watched.** "The Granter" is found. "No one looks back" is not; it is probably on TikTok or Instagram. A link would let us match the look he wants.
2. **Ten minutes of watching** Blocko "Slowpoke", R6Rants "The Granter", Noobified "Death World" and the @larpniverse original would settle: lip sync or not; one voice or several; AI or human narrator; how loud the music is; how much the characters really move per shot; whether camera moves are really un-eased.
3. **Which look to target:** the Studio look of the hits (recommended here) or the soft Blender look of Gelo and Cuby Bro.
4. **Should the style be on by default?** The standing instruction since 2026-11-24 is all built-in styles on. This one is fiction with no product in it, carries the YouTube sameness risk, and the rules research recommends keeping it out of the main mix at first. The code has no opt-in default today.
5. **How close our cast may sit to the Roblox classic body.** The hits may owe part of their reach to the real Roblox look; the rules push the other way. A judgment call for the owner or a lawyer.
6. **Tone:** is horror allowed at all, and is "funny / wholesome" the right default?
7. **Does a monster or loudspeaker line pitched down from the same narrator still count as one voice?**
8. **Is Blender wanted as an option at all**, given the 366 to 425 MB download, the GPU requirement and the doubled content work? And should the 90 s cap on imported finished videos be raised?
9. **Caption default:** one lowercase word (Blocko) or one to three words with a coloured key word.
10. **Length default:** 135 to 160 s like the current rule-story hits, or about 60 s like Xenost and the July hits. Shorter costs less to render, voice and script.

Things nobody could measure:

11. **Our renderer at the real target:** render time, memory and stability for 135 to 150 s with ambient occlusion and bloom, on a gaming PC and on integrated graphics. The longest example we ship is 35.9 s.
12. **Real token counts** for any route, including our own 70 to 100 row script with preview rounds.
13. **Shot count, cut rate and the number of distinct sets** in a named hit. All current figures are inferred from sentence counts or from tutorial authors' files.
14. **Blender timings** for avatar scenes with walking and crowds, and anything on a GTX 1650 or integrated graphics. EEVEE against Cycles for our route was not weighed.
15. **Whether a look-alike without Roblox assets can get views on its own story,** and what a new account's first ten videos get in December 2026.
16. **How Gneef, Baseplate, Peter and Blocko really produce 3 to 8 Shorts a day,** and whether the three share an owner.
17. **What music the YouTube hits use,** and whether the narrators are AI.
18. **Whether the big channels are monetized,** how they set their audience, and whether Roblox still stands by its 2022 video statement.
19. **First-hand TikTok and Instagram totals,** and the scripts and endings of the YouTube rule-story channels (no YouTube transcript could be read).
20. **Whether the wave lasts past December.** The meme is slowing and the mid tier is cooling; nothing found predicts the next month.
21. **Krypt Editor's 3D scene tool** was not inspected.
22. **Our own interface and marketing text** were only narrowly searched for "Roblox" / "Blox"; no visible label was found, but the existing format ids start with `blox-`.

Frames and helper scripts from this research are in the session's temporary folder `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\`; a reboot can clear it.

## Addendum, same day: five videos watched frame by frame

The first pass saw stills and caption files only. After the owner asked, five Shorts were recorded off their pages in a test copy of the hub (save_clip) and gone through as contact sheets with the hub's own transcript of each: the wish monster (R6Rants, 150 s, both halves), "Nobody Turns AROUND" (Cuby Bro, first 90 s), "Slowpoke" (Blocko, first 90 s), "Death World" (Noobified, first 90 s) and "You Are Not Allowed To Speak" (Gneef, 43 s). Two more were recorded and not reviewed.

What that added:

- **Scripts.** Four of five are a first-person kid; Gneef's is third person. The second sentence is "You see," in three of them. Then three or four small facts of town life under the rule, each a joke with its own picture (cars without a reverse gear, a speed limit sign in the school hallway), a named thing ("we call it ..."), one person the narrator loves, a long set-up (training, failed ideas), a set piece, and a last line that calls back to an object planted early (a cardboard fort, a stuck dial).
- **Length.** The three biggest run 135 to 150 s. The two-minute format is the real default of the hits, not the 60 to 90 s one.
- **Cut-ins.** Every one of the long videos cuts away to a flat graphic several times: a road sign, a wanted poster on a brick wall, a newspaper front page, a hand-written list, a banner. The style had signs and boards only. Added: poster=, news=, note=, roadsign=.
- **Captions.** One word at a time, white with a black edge, about 70% down, smaller than ours were, natural case, with the key word in colour and capitals now and then. Gneef uses two short lines with the last word coloured. Ours are now smaller, and a starred word is in capitals and colour.
- **Colour for one shot.** Gneef turns the monster shots red and black and a memory black and white. Added: grade=red, grade=gray.
- **What we do not match.** Hand animation (people really pick things up, fall, hug), catalog hair and clothes, glossy lighting, custom props for the rule (a dial on every belt). Ours is plainer and it shows.

A bug this found: YouTube now shows a Short in its Shorts player even on a watch address, and the hub's recorder looked only for the watch page's player, so save_clip failed on every Short ("The YouTube player did not start"). Fixed in electron/clips.ts (it finds either player, and stops when a Short starts over).
