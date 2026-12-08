# "In this town" videos: how to automate them (2026-12-07)

Research only. No code was changed. Every important claim carries an evidence tag: **[page]** seen on the page, **[frames]** seen in real frames, **[creator]** the creator said it, **[source code]** read in a public repo, **[third party]** an article or vendor page, **[local]** our own earlier measurement or code, **[inference]** my reasoning.

## 1. The answer

1. **Build it in our own three.js renderer, as a bigger version of the existing `blox` preset.** This is the only route that works on every user's PC, needs nothing installed, costs no money per video and costs about as many tokens as a stickman reel. The look in this trend is a copy of Roblox's real-time game lighting, not of a film-quality Blender render, so a real-time renderer can get close. Other people already ship this trend with three.js.
2. **Offer Blender as an optional "high quality" renderer later, driven by the same plan.** It is feasible and proven by three public projects, but it needs a 366 to 425 MB download, a real GPU, and 5 minutes to 2 hours of rendering per 60 seconds. It is not a token eater when a fixed kit does the work.
3. **Do not build on AI video generators.** They cost roughly $15 to $150 per finished video, cannot hold 40 to 60 hard cuts of the same blocky cast reliably, and the trend's known makers do not use them.
4. **Do not build on Roblox Studio.** It gives the most authentic picture, but it needs a Roblox login, a foreground window and screen recording, and it ties a paid product to Roblox's assets and terms.

The owner's two beliefs, checked:

- **"They are Blender animations."** True for the best-known channel. Gelo Stories' channel description says: "Every scene is animated in 3D in Blender by our team of animators, with characters in Roblox style." **[creator]** Not true for everyone: others use Roblox Studio or three.js (section 2).
- **"They are token eaters."** Only when the AI writes the scene code or drives the 3D program step by step. When the AI fills in a short plan and a fixed kit draws it, the plan for a 60-second video is a few thousand tokens. **[source code + inference]**

## 2. How these videos are really made

| Maker | Method | Evidence |
|---|---|---|
| Gelo Stories (YouTube, named by a guide as the best-known channel) | Blender, a team of animators, Roblox-style characters | **[creator]** channel description, read from the channel page 2026-12-07: https://www.youtube.com/channel/UCUayw3SkGYlGK_XosKVbtZg |
| @rblxanimates (Instagram) | Blender 5.3 Python kit plus Claude; about 5 hours per episode | **[page]** the kit's author says it is "behind the Instagram channel @rblxanimates": https://github.com/Harishisonline/rblx-animates-skill |
| Plotville / Townrule Studio | three.js scenes written as code, rendered with Remotion | **[third party]** the vendor's own pages: https://townrule.com/guides/townrule-vs-video-tools/ |
| A Roblox guide site's own five videos (53 to 137 s) | three.js rendered with Remotion; "Our videos are not filmed in Roblox Studio." | **[page]** https://www.bloxdevguides.com/guides/claude-in-this-town-roblox-animation/ |
| "The originals" in general | Roblox Studio, animated by hand, screen-recorded | **[third party]** a competitor's page citing unnamed "answers on Reddit"; I could not find the thread: https://ovideo.io/resources/are-in-this-town-videos-ai |
| AI video generators | No named top creator uses them. One vendor says none of the 25 most-viewed TikToks carried the AI label. | **[third party]**, weak: https://fableclip.com/blog/how-to-make-in-this-town-roblox-videos |

What the picture looks like, from six real frames of three Gelo Stories shorts **[frames]**:

- Classic six-part blocky figures. Arms and legs are single blocks with no elbows or knees. Faces are flat drawn decals that change per line.
- Textured sets: brick, asphalt, paving, wood, grass. Low-poly trees and houses.
- One soft sun shadow, a sky with clouds, light haze. Night scenes with street lamps and glow. Rain particles in one frame.
- Readable text on props (a "MAYOR" sash, a "FORBIDDEN FIRE" sign).
- Low wide-angle camera close to the character. Captions of one to three words.

Nothing in those frames needs ray tracing. One public clone states its lighting recipe in code: "Roblox 'Future'-like look: sun with a 2 deg penumbra, blue-violet ambient, compositor bloom + saturation/contrast grade, distance haze, auto depth of field." **[source code]** https://github.com/CocajolaOffical/town-story-engine (file `bounce/render/blender_render.py`). That is a list of ordinary real-time effects.

What one video demands (the spec any route must meet):

- 60 to 150 seconds, 1080x1920, 24 or 30 fps. **[page]** several kits.
- 40 to 67 shots, a new picture every 1 to 2.5 seconds, hard cuts. One guide cites "133 shots in 134 seconds" for a top video. **[third party]** https://ovra.pro/roblox/ and https://www.bloxdevguides.com/guides/claude-in-this-town-roblox-animation/
- 180 to 280 spoken words per 60 to 100 seconds, one narrator. **[third party]** https://townrule.com/guides/how-to-make-in-this-town-videos/
- A small fixed cast, several places, an action that lands on a specific word.

## 3. Route A: Blender, headless, driven by Python

### What exists already

Three public projects make this exact trend with Blender. All three work the same way: **the AI writes a story or plan file, a fixed Python kit builds and renders it, and the AI checks contact sheets.** None lets the AI drive Blender freely.

| Project | Blender | Reported time | Notes | Source |
|---|---|---|---|---|
| Town Story Engine (MIT, 92 stars, created 2026-11-27) | 4.2 or newer, EEVEE | "A 60-second video takes roughly 5-30 minutes to render in full quality"; preview "~0.2 s/frame at 540x960" | Bundles real Roblox avatar meshes. Spring-based procedural motion. Installs Blender with `winget install BlenderFoundation.Blender`. Needs "About 3 GB free space". | **[page + source code]** https://github.com/CocajolaOffical/town-story-engine |
| nocodehack-roblox-engine (Apache 2.0, 67 stars) | 5.2 | One 60 s Short: draft "minutes", preview "~1 h on a laptop GPU", mid "~2 h". "CPU works but is slow." | Pulls hair, clothes, faces and animations out of the user's Roblox Studio; ships only their ids. | **[page]** https://github.com/nocodehack/nocodehack-roblox-engine |
| rblx-animates-skill (MIT, 19 stars) | 5.3 | "about 5 hours per episode, 2.5 of them unattended rendering" for 90 to 120 s, on an Apple-silicon Mac mini. "about 8 GB free per episode while rendering" | Original characters only. | **[page]** https://github.com/Harishisonline/rblx-animates-skill |

Final-quality settings in the first project: EEVEE, 32 samples, ray tracing on, 3 shadow rays, 3 render jobs in parallel, 24 fps. **[source code]**

### Render speed for 60 seconds at 1080x1920, 30 fps (1,800 frames)

| Machine | Per frame | 60 s video | Evidence |
|---|---|---|---|
| RTX 3080 desktop | 0.49 s (EEVEE, 16 samples) | about 15 min, plus up to 20 s of first-time shader compiling | **[local]** measured 2026-11-21, `docs/research/blender-pipeline-2026-11-21.md`. That scene was props, not a town with a cast, so expect somewhat more. |
| Mid-range gaming PC (RTX 3060 / 4060 class) | about 0.8 to 1.0 s | about 25 to 30 min | **[inference]** scaled from the 3080 number. Fits the "5-30 minutes" a public kit reports. |
| GTX 1650 laptop | about 2 to 2.5 s at 1080p; about 1 s at 720p with 8 samples | 60 to 75 min; about 30 min at 720p upscaled | **[local estimate]**, never measured on real hardware. Fits "~1 h on a laptop GPU" from a public kit. |
| Laptop with no dedicated GPU (Iris Xe class) | about 4 to 6 s at 1080p; 2 to 3 s at 720p | 2 to 3 hours; 1 to 1.5 hours at 720p; or it fails | **[local estimate]**. EEVEE is GPU-only with no CPU fallback. Old Intel graphics have known EEVEE faults. Cycles on a CPU took 28 s per frame, so it is not a fallback. |

### Install size and licence

- Download size, read from the official mirror on 2026-12-07 **[page]** (https://download.blender.org/release/): 5.3.0 Windows zip 425 MB, msi 384 MB; 5.2.5 LTS Windows zip 406 MB, msi 366 MB; macOS Apple Silicon dmg 346 to 360 MB. Installed size on disk: not checked.
- Licence: GPL. An app may download Blender and run it as a separate program from the command line. Python scripts that import `bpy` should be published under the GPL. **[local]**, from the earlier report, which quotes Blender's and GNU's FAQs; not legal advice.
- Minimum for Blender 5.x: an OpenGL 4.3 or Vulkan 1.3 GPU; Intel Macs stop at 4.5 LTS. **[local]**

### Rigs and animation

- **Blocky six-part figures have no elbows or knees, so motion-capture libraries are mostly wasted on them.** **[frames + inference]** The public kits use procedural motion instead: "Keys are targets; springs make the bounce." **[source code]** Our `blox` preset already works this way with 25 moves. **[local]**
- If a jointed figure is ever wanted: Quaternius Universal Animation Library 1 and 2 are CC0, 120+ and 130+ clips, in glTF and FBX, and the free version of pack 2 holds about 70% of it. **[third party]** https://quaternius.com/packs/universalanimationlibrary.html This also loads in three.js.
- Mixamo: free to use in commercial projects, but forum posts quoting Adobe's FAQ say the raw files may not be redistributed, and I found no official API. Adobe's FAQ page refused my request (403), so this is **[third party]** only. Not safe to bundle in an app.
- Rokoko's free library and BVH retargeting: not researched further, because of the first point.
- Real Roblox meshes and animations: one kit bundles them, one pulls them from the user's Studio. Both note the assets "belong to Roblox and their creators". **[page]** We should use our own avatars, as `blox` does now.

### An AI driving Blender directly (BlenderMCP and similar)

- BlenderMCP (ahujasid) and the official Blender Lab MCP exist. Our earlier report found an open code-execution socket, telemetry on by default, flaky connections and no token figures. **[local]**
- Research benchmarks: BlenderGym's authors report that even the best vision-language system "struggles with tasks relatively easy for human Blender users". It covers single-scene edits, not animation. **[third party]** https://arxiv.org/abs/2504.01786 SceneCraft (https://arxiv.org/abs/2403.01248) is scene layout only. I found no benchmark or project where an AI builds a multi-shot story in Blender tool call by tool call.
- **Conclusion:** free-form AI control of Blender is for building a kit once by hand, not for making videos. **[inference, supported by all three working projects using fixed kits]**

### Route A in numbers

| | |
|---|---|
| Quality ceiling | The trend's own top look. Equal to Gelo Stories only with the same set and animation polish; the renderer is not the limit. **[frames]** of a kit's demo show clean, on-style results. |
| Money per video | $0 to render. Voice only: about 6 cents for 732 characters at one reseller; 1,300 to 2,000 characters per long episode. **[third party]** |
| Tokens per video | With a kit: a plan of about 3 KB per 10 seconds in the public kit's format **[source code, measured]**, so about 4,000 to 6,000 output tokens per 60 s plus rules read once. One or two check rounds with contact sheets add tens of thousands. Roughly $0.20 to $0.60 at $4 / $20 per million tokens. **[inference]** |
| Time | 5 to 30 min on a gaming PC, 1 to 2 hours on a weak laptop GPU, hours or failure with no GPU. |
| User needs | Blender 5.x (366 to 425 MB), a supported GPU, several GB free for frames, a logged-in desktop session. |
| Failure modes | First-run shader compiling (seconds to minutes). No EEVEE in a Windows background session, so scheduled runs must render inside the logged-in session. Python API breaks between versions (the three kits need 4.2+, 5.2 and 5.3). Cameras inside walls, hidden faces and mirrored sign text on first renders. Disk filling with frames. **[local + page]** |

## 4. Route B: our real-time web renderer, made to look like the trend

### Why it can work

- The target look is a game look (section 2). **[source code + frames]**
- Others already ship the trend this way:
  - A guide site made five videos with three.js and Remotion. Its stills show a detailed town, soft shadows, clouds and glossy blocky characters, close to the Blender results. **[frames]** https://www.bloxdevguides.com/guides/claude-in-this-town-roblox-animation/
  - Townrule Studio sells this at "$49 a month": "A few minutes of rendering for 30 seconds on a recent laptop." **[third party]**
  - A public skill renders with "three.js inside Remotion" at 1440x2560 and says "No GPU is needed. Rendering uses software GL." **[page]** https://github.com/playlikemen/roblox-reels-skill
  - A test short of 45 s, 15 shots, 1,350 frames took 19 minutes in headless Chrome on "an ordinary PC". Its stills are much cruder: flat low-poly, washed out on the first draft. **[frames + third party]** https://www.atlascloud.ai/blog/tips/can-claude-make-animations
- The spread between those results is the lesson: **quality comes from a carefully built kit, not from the renderer.** When the AI writes the scene from scratch each time, results are crude and slow.

### What we have

`src/render/blox3d.ts` (1,134 lines) already draws six-part avatars with drawn faces, 25 moves, four worlds and day / sunset / night, using `WebGLRenderer`, `PCFSoftShadowMap`, fog and `MeshStandardMaterial`, on three 0.170. I found no environment map and no post-processing pass in that file, and the memory note says metals render near black for that reason. **[local]**

### What gets most of the way, in order of visible gain

1. **Soft, tight sun shadow.** A shadow camera that follows the shot, or cascaded shadows, with a soft edge (PCSS or VSM). Examples: https://threejs.org/examples/webgl_shadowmap_pcss.html and https://threejs.org/examples/webgl_shadowmap_csm.html
2. **Sky and matching ambient light.** A sky dome with clouds, baked once per scene into an environment map (PMREM), plus a blue-violet hemisphere light. This gives plastic its soft sheen and fixes the black-metal problem.
3. **Ambient occlusion.** N8AO (https://github.com/N8python/n8ao) or three's GTAO (https://threejs.org/examples/webgl_postprocessing_gtao.html). This is what grounds feet, corners and props.
4. **Grade.** Tone mapping plus a saturation and contrast lift. The public Blender kit uses the Standard transform with a "vivid grade", so keep colours punchy rather than filmic.
5. **Bloom** on lamps, windows and night scenes.
6. **Distance haze** (already there as fog) and a **mild depth of field** on close-ups.
7. **Textures.** Brick, asphalt, grass, wood. ambientCG and Poly Haven are CC0. **[local]**
8. **Clean edges.** Render larger and scale down, because hardware anti-aliasing does not work with the AO pass (N8AO's readme recommends SMAA).
9. Later, if wanted: the WebGPU renderer has AO, screen-space global illumination and depth-of-field examples (https://threejs.org/examples/webgpu_postprocessing_ssgi.html). The SSGI author calls it expensive and a commenter reported quality problems, so it is not needed for this look. **[third party]**

The larger job is content, not shading: more places (street, house inside, school, shop, town hall, night versions), a cast of more than two, 15 to 20 face expressions, props with readable text, a crowd, rain, and an automatic shot picker that never puts the camera inside a wall.

### Route B in numbers

| | |
|---|---|
| Quality ceiling | About 85 to 90% of the Blender look for this style; a phone viewer is unlikely to tell. **[inference from frames]** Short of Blender in soft bounce light and very clean shadows. |
| Money per video | $0 to render. Voice only. |
| Tokens per video | Same as a stickman or `blox` reel: 40 to 60 short rows, about 2,000 to 4,000 output tokens. **[inference]** |
| Time | Not measured here. Outside figures: under 1 s per frame in headless Chrome; "a few minutes" per 30 s on a recent laptop. Our own recorder should be timed on a `blox` example before promising anything. |
| User needs | Nothing new. Runs on integrated graphics. |
| Failure modes | Looks cheap if the sets are thin. Post effects cost speed on weak integrated graphics, so keep the existing fast tier. Same staging faults as any 3D kit (camera in walls, hidden faces, mirrored text): catch them with automatic checks, not with AI review rounds. |

## 5. Route C: AI video generators (late 2026)

| Model | Max clip | Price per second | Character references | Source type |
|---|---|---|---|---|
| Veo 3.1 (Google) | 8 s | about $0.40 with audio at 720p/1080p; a Lite tier far cheaper | up to 3 images; reference mode is 8 s only | **[third party]** aggregators |
| Sora 2 (OpenAI) | n/a | n/a | **Shut down.** OpenAI's docs say the Sora 2 models and Videos API ended 2026-09-24, with no replacement. | **[third party]** search result quoting OpenAI's page |
| Kling 3.0 | 15 s | from about $0.084 (720p, no audio) | saved "elements", 2 to 4 images each | **[third party]** |
| Seedance 2.5 (ByteDance) | 30 s | about $0.231 at 720p | 30 to 50 reference files, sources disagree | **[third party]** |
| Runway Gen-4.5 | 10 s | about $0.12 | 0 to 1 per generation | **[third party]** |
| Hailuo 2.3 / MiniMax H3 | 10 s / 15 s | about $0.047 / $0.08 | first frame only / up to 9 to 12 | **[third party]** |
| Wan 3.0 (Alibaba) | 15 to 30 s | about $0.10 | 10 | **[third party]**; sources conflict on whether weights are public |
| Open models on the user's PC | n/a | free | n/a | One vendor table lists 24 GB of video memory for the small Wan 2.2 model. Not workable on ordinary PCs. **[third party + inference]** |

Tables: https://www.revid.ai/ai-video-models and https://app.cinevva.com/guides/long-reference-video-models. I could not open Google's official price page, so every price above is second-hand. Check before relying on one.

- **Consistency across many shots:** reference features exist, but one guide warns that features "gradually shift" and that this compounds across dozens of clips, and quotes "A saved reference does not guarantee identical results across generations." **[third party]** I found no test of blocky avatars specifically. A 3D model is identical in every shot by construction.
- **Cost of one finished minute:** most models bill at least 3 to 8 seconds per clip, and this format wants about 50 shots. 50 shots at 4 s is 200 billed seconds: about $17 at Kling's lowest rate, $46 on Seedance 2.5, $160 on Veo's reference mode, before retakes. Expect $15 to $150 per video. **[inference from the listed prices]** One ready-made tool charges 750 credits for 60 seconds at 720p, which is $15 on its $40 plan. **[third party]** https://ovideo.io/resources/roblox-story-video-generator
- **Is the trend made this way?** No evidence that it is. Text on signs and sashes is crisp and bodies are perfectly rigid in real frames, which fits real 3D. **[frames + inference]**
- **Tokens:** low (prompts only). **Time:** minutes per clip, queued online. **User needs:** an account and money with a provider.
- **Failure modes:** drift in face, clothes and proportions; garbled sign text; an action missing its word; added fingers or elbows on blocky figures (my expectation, untested); provider shutdowns, as Sora showed.

## 6. Route D: Roblox Studio with recorded playback

- Roblox Studio is free, Windows and Mac only (Windows 10 or macOS 10.14, 3 GB RAM minimum). **[page]** https://create.roblox.com/docs/studio/setup
- **Studio now has a built-in MCP server.** Tools include `execute_luau`, `generate_animation`, `generate_avatar`, `insert_asset`, `start_stop_play` and `screen_capture`, which "can also record video" during a playtest. Roblox's docs do not state the recording's length limit, format or save location. **[page]** https://github.com/Roblox/creator-docs/blob/main/content/en-us/studio/mcp.md
- People do make this trend that way: a free prompt builds the town, cast, lighting and a camera script, then the user screen-records a Play run with the camera rolled 90 degrees. **[page]** https://ovra.pro/roblox/ A public skill films shorts in Studio at 1440x2560, but its hands-free recorder is macOS only and it deletes the take "if any other app comes to the front". **[page]** https://github.com/Zubairxuba/roblox-horror-shorts A paid Studio plugin (RoShot) sells about 3 videos for $5.99. **[third party]**

| | |
|---|---|
| Quality ceiling | The most authentic: it is the real thing. |
| Money | $0. |
| Tokens | High and unpublished. The AI builds the world through many code calls and screenshots. My guess is 0.5 to 5 million tokens per video. **[inference]** |
| Time | Capture runs in real time (60 s of video records in 60 s). Setup is "several hours" the first time by one comparison. **[third party]** |
| User needs | Roblox Studio, a Roblox account that stays logged in, a free screen, a recorder. |
| Failure modes | An expired login makes characters invisible. Scripts cannot switch the lighting technology. Screenshots only work in edit mode. Recording breaks if another window takes focus. Studio updates itself often. **[page]** |
| Rights | Roblox said in 2022 that creators may keep using avatars in social videos and monetising them, and that "Roblox IP can only be used commercially at Roblox's sole discretion and with a Roblox licensing agreement." **[page]** https://devforum.roblox.com/t/update-to-roblox-licensing-program-brand-guidelines/1843674 That covers a creator's video. A paid product built on Roblox assets is a different question. Roblox audio is licensed for use inside Roblox only, per one skill's notes. Roblox's current Terms page refused my request (403), so I could not read today's wording. Not legal advice. |

## 7. Side by side (one 60-second video)

| | A: Blender kit | B: our three.js | C: AI video | D: Roblox Studio |
|---|---|---|---|---|
| Look | Best | Close | Unstable | Authentic |
| Money | $0 + voice | $0 + voice | about $15 to $150 | $0 + voice |
| Tokens | low with a kit | lowest | low | high |
| Render time | 5 min to 2 h+ | minutes (to measure) | minutes, online | real time + long setup |
| Extra install | Blender, 366 to 425 MB | none | none | Studio + account |
| Works with no GPU | no | yes | yes | poorly |
| Unattended runs | yes, in a logged-in session | yes | yes | fragile |
| Same cast in every shot | yes | yes | no | yes |

## 8. Ranked recommendation for a consumer desktop app

1. **Route B now.** A new "town" style on the `blox` engine: narrated story rows, a cast of up to about six, more places with night versions, more faces, a shot picker, and the look upgrades in section 4. It is the only route that is free, instant to install, and safe on ordinary PCs.
2. **Route A as an opt-in quality switch, second.** Keep one plan format and let a Blender kit render the same plan when Blender 5.x is found and a 10-frame test passes. Show the measured estimate before rendering ("about 25 minutes"). Reuse the 2026-11-21 findings: Blender not bundled, GPL kit, warm-up render, tiers.
3. **Route C: no.** At most, later, as a user-paid extra for single cutaway shots.
4. **Route D: no.**

Rules to keep on any route: our own avatars and faces, no Roblox name, logo, catalogue items or audio in the video or in our marketing. This is already the `blox` rule. **[local]**

## 9. Frames I looked at

All in `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\` (temporary; a reboot can clear it):

- `gelo_Xo0wgto1OiQ_maxresdefault.jpg`, `gelo_8MSYmEDenuc_maxresdefault.jpg`, `gelo_Lgc_Lysd2FY_maxresdefault.jpg`, `auto_gelo_sheet.jpg`: Gelo Stories (Blender, per the channel).
- `auto_dl\tse_demo_sheet.jpg`: demo of the public Blender kit.
- `auto_dl\three_sheet1.jpg`, `auto_dl\three_sheet2.jpg`: three.js results from two sites.

## 10. Not established

- Real render time of our own renderer for a 60-second town video with AO, bloom and depth of field on. Not measured.
- Real Blender speed on a GTX 1650 and on integrated graphics. Still estimates.
- Token counts for any route. Nobody publishes them; mine are estimates.
- Whether any top-viewed video is made with an AI video generator. I found no proof either way beyond the points in section 5.
- How @larpniverse's original clip was made. Sources say "made in Roblox" without naming the tool.
- The trend's start date. Vendors date it to 2026-11-13, but a YouTube tutorial titled for "In This Town" animations shows a publish date of 2026-11-12 **[page]** (https://www.youtube.com/watch?v=2t4RZ6j5O1I), so the story format is older than that.
- Roblox's current terms on off-platform use of classic-avatar look-alikes, and Adobe's current Mixamo terms. Both official pages refused automated access.
- Official per-second prices for Veo, Kling and Seedance. All second-hand here.
