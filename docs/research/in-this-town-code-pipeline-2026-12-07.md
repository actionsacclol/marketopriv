# "In this town" style: our code pipeline and the Blender question (2026-12-07)

Local code and local documents only. No web. Nothing was edited, built or rendered. Three commands were run that are not file reads: `blender.exe --version` and `where blender`, to confirm what is on this machine, and `ffprobe` on the shipped example videos to read their lengths.

Every claim is marked: **seen in code** (I read the lines), **seen in doc** (an earlier report says so), **computed** (my arithmetic from code), **inference** (my conclusion).

---

## 0. The answer

1. **The app has no Blender route today.** No file in `shared/`, `electron/` or `src/` mentions Blender, and none runs ffmpeg. Every reel is drawn by the app itself (Canvas 2D plus three.js) and encoded in the app with WebCodecs. (seen in code)
2. **Blender was researched on 2026-11-21, tested on this PC, and never built.** The report recommends: Blender stays a separate program found on the user's PC (never bundled), the app ships a Python "scene kit", the AI writes a 1 to 2 KB JSON plan, the app runs `blender -b --factory-startup -P kit.py -- plan.json` and adds voice, captions and music itself. Measured cost: about 0.3 to 0.5 s per frame on an RTX 3080. (seen in doc)
3. **That research is about objects, not characters.** The prototype kit has a PC tower, a coin, bars, a phone. It has no character, no rig, no walk, no mouth. A story style with avatars is new work on the Blender side. (seen in code: no "armature", "bone", "character" or "walk" in the kit scripts)
4. **We already have a blocky-avatar style drawn by the app** (`blox`, built 2026-11-24). It is the closest thing in the code to the look the owner describes. It holds two avatars at most, one world per reel, four worlds, and its formats run 7 to 45 s. (seen in code)
5. **Adding a built-in style is a known path.** A style that reuses an existing preset touches about 6 places. A style with its own renderer touches about 16. The numbered checklist is in section 2.
6. **Nothing in the code stops a 60 to 180 s reel in a narrated preset.** Length is the sum of the lines; each line lasts as long as its voice clip. There is no cap on seconds or on the number of lines. The only hard cap that matters is on the route for a video made outside the app: the clip preset stops at **90 s**. (seen in code)
7. **A new built-in style is switched ON for every account that never changed its style list.** For a heavy optional style that is the wrong default, and the code has a ready hook for "this style needs something first". (seen in code)

---

## 1. What was already researched about Blender

Source: `docs/research/blender-pipeline-2026-11-21.md` (615 lines) and the folder `docs/research/blender-pipeline-2026-11-21/` (scripts `kit.py` 693 lines, `looks.py`, `demo.py`, `props.py`, `run.sh`, `demo.sh`, `bolt.svg`; 12 preview PNGs; `demo_plastic.mp4`, `demo_toon.mp4`, `demo_clay.mp4`; `demo_plastic_anchors.json`). The companion content report is `docs/research/3d-explainers-2026-11-21.md`. The memory note for that day says "reports only, nothing built".

### 1.1 The route that was proposed (seen in doc, sections 0, 6, 7)

- Blender is **found on the user's PC, never bundled** (366 to 425 MB per platform, GPL duties).
- The app ships a Python kit. The AI writes only a small JSON plan: look, palette, a list of shots from a fixed catalogue (reveal, versus, zoom inside, stat bars, steps, isometric diagram).
- The app checks the plan (whitelisted shot types, props, moves; clamped numbers), then runs Blender in the background and reads back one mp4 per shot plus `anchors.json` (per-frame 2D positions of named 3D points) and a `report.json`.
- **The app draws all words** (captions, labels, numbers) as 2D overlays on those anchors. 3D text is kept to one hero word at most.
- **Shot lengths come from the app's narration timings**, not from the AI.
- One Blender process per reel; Blender writes H.264 mp4 itself; the app does the final mix.
- First run: find Blender, check the version, render every material once (to absorb shader compiling), run a 10-frame speed test, pick a tier (Full 1080p / Lite 720p upscaled / Flat Workbench / Off).

### 1.2 Measured costs (seen in doc; measured on this PC: RTX 3080, i7-10700K, Blender 5.2.2 LTS)

| What | Number |
|---|---|
| Soft plastic look, EEVEE 16 samples, 1080x1920 | 0.49 s per frame |
| Toon look with outline (cheapest real look) | 0.29 s per frame |
| Workbench (weak-PC fallback) | 0.23 s per frame, 0.14 at 720p |
| Cycles on the CPU | 28 s per frame: not usable |
| Blender start and exit | about 2.3 s |
| First frame, warm shader cache | 1.1 to 1.9 s |
| First frame, cold shader cache | up to 20 s (minutes on weak GPUs, from user reports) |
| 4 s shot (120 frames) end to end | 50 to 75 s |
| 720p + ffmpeg upscale | about 40% less time |
| Vulkan backend | about 24% faster, riskier on old drivers |

The doc's own estimate: "a typical 3D reel has about 20 s of 3D, or 600 frames": about 5 min on the 3080, 10 to 25 min on a GTX 1650, 30 to 60 min on integrated graphics. The weak-PC numbers are estimates, not measured.

**Scaled to a story video (computed, from the doc's per-frame numbers; assumes the character scenes cost about the same per frame as the tested prop scenes, which nobody has measured):**

| Length at 30 fps | Frames | Toon 0.29 s/frame | Plastic 0.49 s/frame |
|---|---|---|---|
| 60 s | 1,800 | about 9 min | about 15 min |
| 120 s | 3,600 | about 17 min | about 29 min |
| 180 s | 5,400 | about 26 min | about 44 min |

That is on an RTX 3080. With the doc's weak-PC ratios (a GTX 1650 at 4 to 5 times slower) a 180 s video is 2 hours or more. Rendering every other frame or at 720p cuts it by about 40 to 50%.

### 1.3 Blockers and risks found (seen in doc)

- **EEVEE needs a GPU and a logged-in desktop session on Windows.** A scheduled task that runs "whether the user is logged on or not" has no GPU context. The doc flags this for autopilot. **Checked now (seen in code):** both of our scheduled tasks are registered with `-LogonType Interactive` (`electron/autopilot.ts:797` and `:1146`), so they only run inside the user's session. That concern is already met.
- **Shader compiling** is the hidden cost. Keep a small fixed set of materials per look. Never build shaders from AI input.
- **Licence:** the kit imports `bpy`, so ship the kit folder under GPL-3.0-or-later, readable, not obfuscated. The Electron app calling Blender on the command line stays separately licensed (the doc says this is not legal advice).
- **Version:** require Blender 5.0+, recommend 5.2 LTS. The 5.x Python API differs from 4.x in several places the kit touches (engine id, compositor, keyframe access, video output). Intel Macs cannot run 5.x.
- **Microsoft Store installs** of Blender reportedly cannot take arguments: flag as unsupported.
- **Blender MCP servers** (an AI driving Blender live) were judged unfit for end users and autopilot: open code-execution socket, telemetry on by default in the popular one, flaky connection, far more tokens than a JSON plan. Useful only for us, to hand-build a prop once and freeze it into the kit.
- **Always pass absolute output paths:** a relative path rendered fine and wrote nothing, with no error.

### 1.4 What was decided, and what was not

- **Decided in the report (its recommendations):** separate program, JSON plan, soft plastic default, toon second, app-drawn text, 5.0+ minimum, calibrate on first run.
- **Not decided by the owner:** the memory note records no go-ahead. Nothing was built.
- **Never tested (the doc's own list, section 7.3):** a full multi-shot reel in one process, real weak-PC numbers, macOS, Blender 4.5.

### 1.5 The gap for an "In this town" style (seen in code + inference)

- `kit.py` has these building blocks: looks, materials, bloom, easing keys, boxes, cylinders, prisms, a cyclorama, props (`pc_tower`, `ram_stick`, `cpu_chip`, `phone`, `bars`, `coin`, `shield`, `cursor`, `arrow`, SVG icon), text, labels, camera rigs (orbit, push-in, zoom, retarget), x-ray, cutaway, 2D anchors.
- It has **no character of any kind**: no body, no armature, no poses, no walk cycle, no face, no crowd, no town set.
- So a Blender story route needs, on top of the tested plumbing: a blocky avatar builder, a pose and walk library, mouth or head movement on speech, town sets, and props. Six-part blocky avatars (head, torso, two arms, two legs, no elbows or knees) are simple enough to build from the kit's `box()` and keyframe by object rotation, without an armature. That is how our own `blox` avatars are built in three.js. (inference)
- The "plan is 1 to 2 KB of JSON" idea carries over: what makes these videos expensive in tokens is not the render (Blender costs no tokens) but the script. A 180 s story is roughly 60 to 90 lines for the AI to write and check. (inference)

### 1.6 Relevant points in the other reports (seen in doc)

- `docs/research/3d-explainers-2026-11-21.md`, section 1c: low-poly narrated stories are a proven look (Low Poly Shorts, 1.25M subscribers from 99 videos, 18 to 44 s each). Section 1 table: "3D what-if POV / character skit" was rated low-medium fit because "characters need hand-made models". Those are 2026-11-21 findings about shorter videos, not about this trend.
- `docs/research/missing-styles-2026-11-21.md`: no story-animation format in its ranked list. Its owner rules still apply to any new style: one male voice per reel, and "no copying a specific creator's series, characters or look". Row 11 notes that many characters clash with the one-voice rule and work better wordless with speech bubbles.
- `docs/research/stickman-2026-11-21.md`, report 3: "every frame is computed from the time alone" is the house method; avoid GSAP, Remotion, Spine and AI video. Mixamo animations must not be baked into a shipped pose library (redistribution is banned); CMU mocap or hand-keyed poses are the safe sources. Report 4 is the first write-up of "how a style is added"; its line numbers are out of date, the ones below are current.
- `docs/research/stickman-2026-11-21.md`, report 5: no platform bans templated animation or AI voices; all of them penalise accounts whose videos look mass-produced. A realistic narrator voice needs the AI label on TikTok and Meta.

---

## 2. How a built-in style is added: the checklist

Two kinds of style exist in the code:

- **Style only** (model: `group`, `versus`): text and rules on top of a preset that already exists. No renderer work.
- **Style with its own preset** (models: `blox`, `ps2`, `ink`, and the newest three `pixel`, `hose`, `tv`): new data file, new renderer, registered in many lists.

The four layers (seen in code):

| Layer | File | What it is |
|---|---|---|
| Channel style | `shared/styles.ts:10-27`, list at `:34` | Text only: id, label, name, about, preview example id, bestOn, format, rules for the AI |
| Preset | `shared/presets.ts:42-51`, list at `:136` | Field schema and timing; the drawing function is registered separately |
| Format | `shared/formats.ts:9-21`, list at `:26` | A preset plus a starter beat skeleton, the job of each beat, hooks, a caption |
| Example | `shared/examples.ts:12-24`, list at `:28` | A definition that becomes `resources/examples/<id>.mp4` and `.jpg` |

### The numbered checklist (a style with its own preset; placeholder id `town`)

**Shared data**

1. **New data file `shared/town.ts`.** Moves, sets, props, cast, the flag regex and the help text the AI reads. Models: `shared/blox.ts` (128 lines: `BLOX_MOVES` `:6-9`, `BLOX_PROPS` `:16`, `BLOX_SETS` `:54`, look parser `:86-114`, `BLOX_FLAG` `:117`, `BLOX_HELP` `:123-128`), `shared/ps2.ts` (83 lines), `shared/ink.ts` (128 lines: `INK_MOVES` `:11`, `INK_SETS` `:15`, `INK_SHOTS` `:18`, `INK_PROPS` `:24`, `INK_CAST` `:74`, `INK_FLAG` `:121`, `INK_HELP` `:123`).
2. **Preset entry in `shared/presets.ts`.**
   - Import the new file's exports (`:8` blox, `:13` ps2, `:14` ink).
   - Add the `PRESETS` entry: blox `:422-458`, ps2 `:732-764`, ink `:765-803`. Fields in each: `beats` (type `lines`, example rows as default, `help: X_HELP + FX_HELP`), cast or names, `set`, `time`, `captions`, `gap`, `...VOICE_FIELDS` with the style's own defaults for `voiceover`, `sfx_volume`, `bed`, `bed_volume`, then `wps`, hidden `motion`, `loop`, and `...COMMON` with `cta_seconds` 0.
   - Add the id to `VOICED_PRESETS` (`:89`). This one line turns on the voice build, the Studio beat editor (`src/pages/Studio.tsx:203`), the soundtrack in export (`src/render/export.ts:70`) and `hasSound` (`:964-970`).
   - Add a `case` to `timingFor` (`:1051-1067`).
   - Add the flag regex to `beatFlags` (`:1183`) and to `flagsOnly` (`:1192`). Without the second, a row one column short speaks its flags aloud.
   - `contentBand` (`:915-916`) only if the picture does not sit in the default 220 to 1680 band (it makes the square version for X).
   - `brandFree: true` (`:49-50`) and `BRAND_FREE` fields (`:113`) if the videos carry no brand.
3. **Style entry in `shared/styles.ts`.** Models: blox `:315-333`, ps2 `:334-350`, ink `:351-366`, group `:501-518`. Fields: `id`, `label`, `name`, `about`, `preview` (an example id), `bestOn`, `format` (the format to start from), `rules` (how the AI makes it, the IP limits, the labels to switch on when posting).
4. **Rank in `shared/styles.ts:569` (`STYLE_RANK`).** The position sets where the card shows and the default share of reels: `rankWeight` `:576-580` gives the top 5 a weight of 8, the next 5 a weight of 3, the rest 1. A style missing from the list counts 3.
5. **Decide the default on/off (see 2.2 below).** `stylesOf` (`:615`) returns every built-in style for an account with nothing saved. `styleNeeds` (`:627-634`) is where a style says what it needs before it can run; the run's plan then skips it and the Styles page shows the reason. `TONE_STYLES` (`:550`) only if the account's tone setting should apply.
6. **Style page in `shared/stylePages.ts`.** `STYLE_PAGES[id]` with `length`, `benefits`, `hooks`, `structure`. Models: ps2 `:230-240`, ink `:274-284`, blox `:285-295`. Read by `src/pages/Styles.tsx:229`.
7. **Formats in `shared/formats.ts`.** Models: `blox-rant` `:531-546`, `blox-skit` `:547-577`, `ink-story` `:578-601`, `ps2-skit` `:669-`, `blox-dance` `:703-`, `group-pick` `:798-`. Each has `id`, `name`, `pitch`, `preset`, `structure[]`, `hooks[]`, `fields`, `caption`. **Naming rule:** `list_formats` with a style finds the style's other formats by the first word of `style.format`, and only when that word is longer than 3 characters (`electron/mcp/tools.ts:1824-1826`). So name them `town-story`, `town-wish` and so on.
8. **Example in `shared/examples.ts`.** Models: `blox-rant` `:395-402`, `blox-skit` `:403-410`, `ps2-skit` `:491-498`, `ink-story` `:499-506`, `group-pick` `:531-538`. The id must equal the style's `preview`. Fields are usually `{ ...(formatById('<format id>')?.fields ?? {}) }`.
9. **Sound effects in `shared/sfx.ts`.** `storySfx` (`:169`) gets the beats and the fields, **not the preset id**, so presets are recognised by the shape of their fields:
   - stickman: has `line` and `gear` (`:146`)
   - ink: has `palette` and `cast` (`:504`)
   - ps2: has `cast`, `set` and `time`, and no `toon` and no `palette` (`:505`)
   - pixel / hose / tv / diorama: a hidden `toon` field (`:507`; set at `shared/presets.ts:835`, `:872`, `:907`; pinned by `normalizeFields` at `:982`)

   A new preset with `cast` + `set` + `time` and no `toon` field would be treated as ps2 by accident. Give it a hidden `toon: 'town'` field and add its branch: per-move sounds in `MOVE_SOUND` (`:481-492`) or `TOON_MOVE` (`:494-498`), prop sounds in `PROP_SOUND` (`:452`), new-place and title sounds in `causeSfx` (`:509-583`). The file header says the times must mirror the renderer's.
10. **Place ambience in `shared/sfxLib.ts:143-154`.** The background sound is picked from the set's name by regex. A set literally named `town` matches the **traffic** rule (`:147`), and `village` matches birds (`:148`). Name the sets with that in mind or add a rule.

**Renderer**

11. **New renderer files.** `src/render/presets/town.ts` ends with `registerPreset('town', draw)` (blox `src/render/presets/blox.ts:453`, ps2 `ps2.ts:240`, ink `ink.ts:368`). A 3D world goes in its own file: `src/render/blox3d.ts` (1,134 lines), `src/render/ps23d.ts` (858 lines). Rules of the engine (`src/render/engine.ts:4-6`, `:29`): every frame is a pure, synchronous function of (preset, fields, t) on a 1080x1920 canvas, so preview, stills and export match. The 3D presets render with three.js into a WebGL canvas made by `makeRenderer` (`src/render/char3d.ts:415-421`) and copy it into the frame with `ctx.drawImage` (`blox.ts:410`). blox renders at 810x1440 and scales up (`blox3d.ts:12-13`) and honours the "fast 3D" performance switch (`blox3d.ts:1049`).
12. **Register the import** in `src/render/presets/index.ts` (blox `:14`, ps2 `:20`, ink `:21`).
13. **`src/render/engine.ts:400`**: the disclaimer's y position is chosen per preset. Fonts: `loadFonts` `:506-525` and `public/fonts/fonts.css` if the style brings a new font.
14. **Beat editor `src/components/BeatEditor.tsx`.** Import the flags and moves (`:6`, `:12-16`); add `TOWN_VISUALS` (`:126-131`); add it to `visualsFor` (`:134`), to `onlyFlags` (`:139`), to `blankFor` (`:182`); add the preset booleans (`:186-193`); the column label (`:278`); the move list (`:283`).
15. **Pages that need no edit:** the Styles card and page come from `STYLES` and `STYLE_PAGES` (`src/pages/Styles.tsx:229`, `:454`); the Examples page lists `EXAMPLES` (`src/pages/Examples.tsx:110`). A per-style settings panel is optional (pattern: `Styles.tsx:340-346`).

**Text the AI reads**

16. **`electron/mcp/tools.ts`**, the hard-coded name lists:
    - `create_reel` `preset` description (`:352`)
    - `create_reel` `style` description (`:359`)
    - `save_account` `styles` description (`:757`)
    - `list_formats` tool description (`:880`)
    - the made-up-stories exception in the overview rules (`:1072`)

    `list_presets` and `list_formats` print from `PRESETS` and `FORMATS` themselves (`:1818-1835`), so they need no edit.
17. **`electron/autopilot.ts:89`**: the run prompt says "Never invent a story" and then lists the exceptions by name (reddit, greentext, meme, dumb; stickman and blox scenes). "In this town" stories are fiction, so the style must be added to both exception lists (here and `tools.ts:1072`), or the prompt contradicts the style.
18. **`shared/kryptPack.ts:465` and `:482`**: marketing copy that lists the styles by name ("Over 30 video styles ...").

**Example video and checks**

19. **Make the example:** `node scripts/make-examples.mjs <example id>` (`scripts/make-examples.mjs:1-51`). What it does:
    - bundles `shared/examples.ts` with esbuild and loads the list (`:20-23`)
    - for each example calls `create_reel`, then `render_reel`, through `scripts/mcp-call.mjs` (`:25`, `:30-37`)
    - shrinks the render with ffmpeg to 720x1280, H.264 crf 26, AAC 128k (`:42`) and grabs the frame at 1.6 s as the poster (`:43`)
    - deletes the temporary reel and its full-size file (`:48`)

    What it needs: the hub running a build that already has the new preset (the dev app serves `dist/`, so build and restart first); ffmpeg on PATH (present on this PC: the WinGet Gyan build, 9.0). `mcp-call.mjs` connects to the running hub through `resources/mcp/marketo-mcp.cjs` with `--no-launch` (`scripts/mcp-call.mjs:11-16`); per our notes it reaches the real hub unless a test copy is used, and a narrated example buys ElevenLabs lines unless it is voice-off.
20. **Ship it:** `resources/examples` is copied into the installer by `package.json` `extraResources` (`:76-79`) and listed at runtime by `electron/screen.ts:77-80`.
21. **Check:** `npm run typecheck`, build, restart, `preview_reel`, `render_reel`. The render reports any "Still picture" stretch of 3 s or more (`src/render/export.ts:329`); a story style has to keep something moving on every line.

### 2.1 The short path: a style that reuses a preset

Steps 3, 4, 5, 6, 7, 8, 16, 17, 18, 19 only. `group` is the model: style entry `shared/styles.ts:501-518`, format `shared/formats.ts:798-`, example `shared/examples.ts:531-538` (preset `story`), its "needs" line at `styles.ts:630`, and its own note in the run plan (`electron/mcp/tools.ts:138-155`, `:1871`).

An "In this town" style could start this way on the `blox` preset: new rules, one or two formats, an example. It would inherit blox's limits (next section).

### 2.2 Two things the checklist hides

- **Default on.** `stylesOf` (`shared/styles.ts:615`) gives an account with no saved list every built-in style, and `savedStyles` (`:618-621`) deliberately stores nothing when the list equals the built-in ones, "so a style added later starts on too". A new built-in style therefore joins the rotation of every such account on the next run. The owner asked for this style as an option. Two existing ways to hold it back: a `styleNeeds` line (for example "Needs Blender on this computer" when the Blender route is the only one), or a low `STYLE_RANK` position (weight 1). A true "off until switched on" default does not exist in the code today.
- **What blox cannot do yet (seen in code).** Two avatars at most (`BloxProp.who` is `0 | 1`, `shared/blox.ts:22`; the stage holds `[Avatar, Avatar]`, `src/render/blox3d.ts:681`). One world for the whole reel (`set` is a reel field, `shared/presets.ts:446`; `BLOX_FLAG` at `shared/blox.ts:117` has no `set=`). Four worlds: baseplate, park, obby, city. Eleven props, none of them a creature. Six-part bodies without elbows or knees. For comparison, `ps2` and `ink` take three cast members and change place per line with `set=` (`shared/ps2.ts`, `shared/ink.ts:121`). A town story with a narrator, townsfolk, a monster and several places needs either blox extended (more actors, per-line places, a town set, big creatures) or a new preset. (inference from the limits above)

---

## 3. What already runs an outside program, and where Blender would plug in

### 3.1 What exists (seen in code)

| Job | How it is done | Where |
|---|---|---|
| Render a reel to MP4 | Inside the app window: canvas frames into mediabunny (WebCodecs H.264 + AAC), the whole file held in memory, then handed to the main process to write | `src/render/export.ts:52-140`; saved at `electron/main.ts:1060-1077` |
| Record a window (`record_screen`) | Electron `desktopCapturer` lists windows; the app window records one with `getUserMedia` + `MediaRecorder`; 2 to 120 s; re-muxed to a seekable MP4 with mediabunny; saved under `<output>/Recordings` | `electron/screen.ts:19-22`, `:83-92`; `src/render/recorder.ts:62-129` |
| Start an app before recording | By Start menu shortcut name or a path, with `shell.openPath` | `electron/screen.ts:46-60` |
| Record part of a YouTube video | Off its page, in real time, up to 90 s | tool text `electron/mcp/tools.ts:909`; `YT_MAX_SECONDS = 90` at `shared/clipping.ts:57` |
| Find a command-line program | `findBin(name)`: `where.exe`, then the PATH saved in the registry, then a fixed list of install folders; result cached 5 min (found) or 1 min (missing) | `electron/findBin.ts:116-121`, `:77-104`, `:178-196` |
| Start a found program without a shell | `launcher()` | `electron/findBin.ts:157-172` |
| Run the user's AI app | `spawn` for Kip; PowerShell and Task Scheduler for autopilot | `electron/kip.ts:422`; `electron/autopilot.ts:291`, `:794-798`, `:1144-1147` |
| Open Chrome profiles | `spawn` of chrome.exe | `electron/chromeProfiles.ts:146`, `:227`, `:243` |
| ffmpeg | **Not used by the app.** Only two developer scripts call it, and they expect it on PATH | `scripts/make-examples.mjs:42-43`, `scripts/record-tools.mjs:39-40` |
| Blender | **Not used, not looked for.** A case-insensitive search for "blender" in `shared/`, `electron/`, `src/` and `scripts/` returns nothing | |
| Krypt Editor | **Marketo never runs it and never calls its tools.** It reads the Editor's connection file and install folders, and hands the Editor's tool server to the AI app's settings; the AI app calls the Editor itself | `electron/editor.ts:15-35`, `:38-49`, `:64-72`; `electron/autopilot.ts:127`, `:233`; `electron/kip.ts:402` |

On Krypt Editor's 3D scene tool: Marketo's source has no reference to it (searched for `build_3d_scene`). The only Editor tool Marketo's text names is `build_longform` (`electron/mcp/tools.ts:991`). I was told not to call the Editor's tools, so what that 3D tool can do is not checked here.

### 3.2 How a video made outside the app gets into a reel today (seen in code + our notes)

- **Clip preset, `fit: full`, `sound: true`**: "a finished vertical video made elsewhere", played untouched with its own audio (`shared/presets.ts:287`, `:291`). This is the route the approved HyperFrames style uses. **Its `seconds` field has `max: 90`** (`shared/presets.ts:286`) and `normalizeFields` clamps to it (`:990`).
- **The `video` field of a narrated preset**: a file shown on a screen prop or as the background, read frame by frame during export (`src/render/export.ts:22-31`, `shared/presets.ts:1315-1354`). Files are served to the window through `app.mediaUrl` (`src/render/media.ts:7`).

### 3.3 Blender on this computer (checked)

- Installed: `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe`. `blender.exe --version` prints "Blender 5.2.2 LTS, build date 2026-09-15".
- **Not on PATH:** `where blender` finds nothing.
- `findBin('blender')` would return null here: it searches PATH and command-line tool folders, and `Program Files\Blender Foundation` is not in its list (`electron/findBin.ts:77-104`). A Blender locator has to be its own small function. The 2026-11-21 report already lists the order (its section 6.2): a path the user set in Setup, then `Program Files\Blender Foundation\Blender *\blender.exe` (highest version), then PATH, then Steam, then the registry; then run `--version` and a short test render.

### 3.4 Where an optional Blender route would plug in (inference, built from the code above)

There are two shapes. Both keep Blender optional and both leave the voice, captions, music and posting to the code that exists.

**Shape A: Blender makes the picture, the app does everything else (fits the engine best).**

1. New main-process module, for example `electron/blender.ts`: find Blender, check the version, run it with `execFile`/`spawn` (the patterns in `findBin.ts:28-31` and `kip.ts:422`), report progress, return the mp4 path. Kit scripts ship as a new `extraResources` folder in `package.json` (next to `:67-88`).
2. The reel is a normal narrated preset. Its lines are voiced first, so every line's length is known (`storyBeats`, `shared/presets.ts:1231-1312`). Those times are written into the plan, which is what the Blender report asked for ("durations come from the app").
3. Blender renders the silent picture to an mp4. The reel's `video` field points at it and the preset draws that frame full-screen, then draws captions and words on top in 2D. Export already reads a video file per frame for voiced presets (`export.ts:28`, `:101-109`); `storyVideoTime` (`presets.ts:1315`) would need a branch for "this preset's video runs straight through".
4. Preview in Studio without Blender: either the same scene drawn by three.js as a stand-in, or no preview until the Blender pass is done. This is the real design question of shape A.
5. A new tool the AI calls (a `where: 'main'` entry in the tool list, `electron/mcp/tools.ts:278-285`), or the render step calls Blender itself before encoding.
6. `styleNeeds` (`shared/styles.ts:627`) returns "Blender not found" when the locator finds nothing, so the style is skipped and the Styles page says why.

**Shape B: Blender makes a finished video, imported as a clip reel.** Zero engine work: the HyperFrames route. Limits: 90 s per reel unless the cap at `shared/presets.ts:286` is raised; the hub no longer controls captions, lip movement or timing; the voice has to be bought through a throwaway reel and mixed outside (our HyperFrames note describes exactly this).

**A third option needs no Blender at all:** build the style in three.js like `blox` and `ps2`, and offer Blender later as a "higher quality render" switch for the same plan. Whether three.js gets close enough to the trend's look is a visual question this task cannot answer; the web research has the frames.

---

## 4. How long a reel can be

### 4.1 How narration sets the length (seen in code)

- A narrated reel is a list of lines: `seconds | caption | move | a | b | say | flags`.
- Each line's typed seconds are clamped to **0.6 to 12 s** (`shared/presets.ts:1267`); an unreadable value becomes 3.
- If the line has a voice clip, the line lasts at least `voStart + clip length + tail` (`:1279`). `voStart` is 0.15 s (0.04 when the gap is short) plus any `pause=` flag, which is capped at 3 s (`:1179`, `:1263-1264`, `:1278`). The tail is the reel's `gap` field, 0 to 1.5 s (`:1263`); the story styles use 0.05 to 0.15.
- Before ElevenLabs lines are bought, the length is estimated from the text: `(0.1 + characters / 18) / speed` (`:1229`, `:1280`). The preview is silent in that state and the timing "shifts a little at render" (`electron/mcp/tools.ts:1533`).
- The reel's length is the end of the last line (`timingFor`, `:1068-1069`). With `loop` on there is no end card (`:1070`); otherwise `cta_seconds` is added (`:1075`).
- **In practice the formats write `1` as the seconds of every line and let the voice decide.** So: length = total narration + number of lines x (lead + gap).
- Real word timings from ElevenLabs are kept per clip (`voWords`, `:1151-1152`, `:1307`; filled at `src/render/voice/index.ts:216-246`) and drive captions and mouths.

### 4.2 Limits (seen in code unless marked)

| Limit | Value | Where |
|---|---|---|
| Total seconds of a narrated reel | **No cap** | `timingFor`, `shared/presets.ts:1029-1076` |
| Number of lines | **No cap** | `storyBeats` `:1265`; `createReel` `electron/store.ts:616-630` |
| One line's typed seconds | 0.6 to 12 | `shared/presets.ts:1267` |
| Clip preset (a video made elsewhere) | 2 to **90 s** | `shared/presets.ts:286` |
| `record_screen` | 2 to 120 s | `src/render/recorder.ts:63` |
| Part of a YouTube video (`save_clip`) | 90 s | `shared/clipping.ts:57` |
| Reference video the user gives | up to 3 minutes | `electron/mcp/tools.ts:560` |
| Rendered file size | **No cap, no check** | `electron/main.ts:1060-1077` only logs the MB |
| Frame rate | from settings, default 30 | `electron/store.ts:36` |
| ElevenLabs spend | checked per line against the user's monthly budget and today's share; a line that cannot be bought stops the render, the reel is never switched to another voice | `electron/eleven.ts:200-218`; `src/render/voice/index.ts:316-320` |

### 4.3 What the AI is told about length today (seen in code)

- No style's rules go past 90 s. The longest: ink "30-60 s (90 at most)" (`shared/styles.ts:360`), reddit "40-75s per part" (`shared/stylePages.ts:17`), ask "45-70s" (`:360`). blox: "7-12s dances, 12-25s skits, 25-45s rants" (`:286`).
- YouTube: "Default length 20-45 seconds; 60-90 only for a full demo", and "Over 60 seconds: no copyrighted or Shorts-library music" (`shared/goals.ts:45`). Our music beds are made by the app (`shared/presets.ts:53-56`), so that rule is met by default.
- YouTube: "A vertical video of 3 minutes or less is posted as a Short" (`electron/browser.ts:4369`, `electron/mcp/tools.ts:1100`); "3 minutes at most" (`shared/goals.ts:32`). So **180 s is the ceiling for a Short** as our own text has it.
- Instagram: "usually 30-60 seconds" (`shared/goals.ts:147`). Facebook: "Mostly 30-75 seconds, a 2-3 minute full walkthrough a few times a week" (`:327`).
- Long stories already have a pattern: parts. The narrated preset has a `part` field (`shared/presets.ts:325`), and a series is kept on the same platforms part after part (`shared/series.ts`).

A 60 to 180 s style therefore needs its own length line in its rules, its format pitch and its style page, and the per-platform goal text will pull the other way unless the style's rules say plainly that this style runs long.

### 4.4 What 60 to 180 s costs in the app's own renderer (computed from code; none of it measured)

- **Frames:** 30 fps x 180 s = 5,400 frames (10,800 at the 60 fps setting), each one a full three.js render plus the 2D layers. The longest example video we ship is 35.9 s (`resources/examples/whatif-space.mp4`, measured with ffprobe; `ink-story.mp4` is 32.2 s), so a 180 s reel is five times longer than anything the example set has rendered. Render time for a 3-minute 3D reel in the app is unknown.
- **File size:** export uses mediabunny's "high" quality (`src/render/export.ts:78-79`). From the library's formula (`node_modules/mediabunny/dist/modules/src/encode.js`: 3 Mbps reference at 1080p x `0.3 * e^(2.5538 * 0.75)` = about 2.04) the target is about **6.1 Mbps video + 192 kbps audio, about 0.79 MB per second**: 60 s about 47 MB, 120 s about 95 MB, 180 s about 142 MB. With "Smaller files" on (medium quality) about 3.4 Mbps: 180 s about 76 MB. Flat cartoon pictures often come out under the target.
- **Memory:** the whole MP4 is built in memory (`BufferTarget`, `export.ts:76`; the file's own comment says "in memory; reels are short", `:11`) and then copied to the main process (`main.ts:1060`). The sound is mixed in one buffer for the whole reel (`src/render/voice/index.ts:388-389`: 180 s x 48,000 x 2 channels, about 69 MB). Likely fine on a normal PC, never tried at this length.
- **Voice:** about 18 characters per second at speed 1 (`shared/presets.ts:1228-1229`), about 20.7 at the default 1.15x. So 60 s of speech is about 1,250 characters and 180 s about 3,700, and credits are counted as characters (`src/render/voice/index.ts:314`). Up to two lines per reel may be bought a second time to even out the pace (`:211-214`, `:323-345`).
- **Square version for X:** a second full render of the same length (`export.ts:66`).
- **Tokens:** the render costs none. The script does: at about 2 to 2.5 s a line, 180 s is 70 to 90 lines for the AI to write, each with a move, props, flags, and then to preview and fix. That is three to six times the lines of today's story formats (ink's default is 12 lines). This is where "token eater" is true for the in-app route. (inference)

---

## 5. Not verified, and open points

- Whether the trend's videos are really made in Blender, and how long they really are: outside this task (web research).
- Per-frame Blender cost for avatar scenes with walking, crowds and bigger sets: never measured. The table in 1.2 scales prop-scene numbers.
- App render time, memory and stability for a 120 to 180 s three.js reel: never tried.
- A full multi-shot reel through one Blender process: never tested (the Blender report says so).
- Krypt Editor's 3D scene tool: not inspected.
- `electron/clips.ts` (the YouTube recorder) was not read line by line; its 90 s limit is taken from the tool text and `shared/clipping.ts:57`.
- All line numbers are from the source as it stands on 2026-12-07; lines 1183 and 1192 of `shared/presets.ts` and several in `BeatEditor.tsx` are very long single lines.
