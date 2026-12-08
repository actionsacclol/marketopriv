# "In this town" style: what our code can already draw (blox, part 1)

Date: 2026-12-07. Scope: local code only, no web. Nothing was edited and nothing was rendered.

How I know things, used throughout:
- **read in code** = I read the lines quoted (path:line).
- **seen in frames** = I opened `resources/examples/blox-rant.jpg` and `resources/examples/blox-skit.jpg`.
- **my inference** = a judgement from the code, not something I measured.

I did not run a render, so there are **no measured speeds** in this report.

---

## 0. The answer

1. **The blox style is a two-avatar talking-head stage, not a story engine.** One or two avatars stand side by side at fixed spots on an endless strip of scenery, with one world and one time of day for the whole reel. There is no town, no interior, no third character, no extras, no creature, no hard cut, no per-line place change and no fog control.
2. **The avatar itself is reusable as is.** The six-part blocky rig, 25 moves, 42 face combinations, look strings, mouth movement, name tags, chat bubbles and captions are all there and are the right raw material for townsfolk.
3. **The look today is bright toy plastic** (seen in frames): saturated colours, blue sky, a single sun with a soft-ish shadow. It has no tone mapping, no environment light, no ambient occlusion, no bloom, no depth of field. Night is lit almost as brightly as day. It is far from a soft, moody Blender render.
4. **A good part of that gap can be closed inside three.js** (my inference): filmic tone mapping and environment light are already used by two other presets in this repo, and three 0.170's post-processing passes (ambient occlusion, bloom, depth of field) are already in `node_modules`, unused. Real bounced light, true volumetric fog and motion blur are not available this way.
5. **The row grammar is cheap for the AI.** A reel is a text grid, one line per beat. The "token eater" worry applies to having an AI write Blender scenes, not to a mode drawn by the app from rows (my inference).
6. **Recommended shape: a new preset (`town`) that reuses the blox avatar code**, with the per-line `set=` / `shot=` / hard-cut grammar that the PS2 preset already has. Editing the blox preset in place would fight its two-avatar, one-world assumptions on nearly every line of `src/render/presets/blox.ts`.
7. **Rough size (my inference): about 2,500 to 3,500 new lines**, most of it the town set and the new draw file. For scale, the diorama preset is 2,945 lines in one file and the four blox worlds together are about 120 lines.

---

## 1. How a blox reel is described

### 1.1 The row

`seconds | caption | move | word | props | say | flags` (read in code: `shared/blox.ts:3`, help text `shared/blox.ts:123-128`).

Rows are parsed by the shared `storyBeats` (`shared/presets.ts:1231-1312`):

| Column | Meaning | Where |
|---|---|---|
| seconds | Minimum length of the beat, clamped to 0.6 to 12 s, default 3. The beat stretches to fit its voice line. | `shared/presets.ts:1267`, `:1279` |
| caption | On-screen text and, by default, what the voice reads. `*word*` = highlight. | `:1268`, `lineOf` `:1196-1207` |
| move | One move, or `moveA/moveB` for two avatars. Unknown = `idle`. | `shared/blox.ts:47-52` |
| word | A big word that pops over the scene. | `src/render/presets/blox.ts:275-301` |
| props | `;` between props, `B:` prefix = avatar B's. | `shared/blox.ts:27-44` |
| say | Something else for the voice to read; `-` = silent. | `shared/presets.ts:1206` |
| flags | Camera, speaker, winner, timing, effects. | `shared/presets.ts:1165-1187` |

### 1.2 Moves (25)

`idle, talk, point, present, shrug, shock, cheer, think, wave, facepalm, sad, laugh, thumbsup, angry, walk, run, jump, dance, groove, spin, sit, type, phone, sleep, fall` (`shared/blox.ts:6-9`).

- Each move is one closed-form function of time returning joint angles plus an eye and a mouth shape (`src/render/blox3d.ts:117-210`).
- `walk` and `run` turn the avatar sideways and slide the world past at 1.7 and 3.9 units a second (`shared/blox.ts:14`; `blox3d.ts:159-166`).
- `sit` brings a seat block, `type` a seat, desk and laptop, `phone` a phone (`blox3d.ts:186-191`, built at `:520-526`, `:611-629`).
- `sleep` and `fall` lay the avatar down sideways (`blox3d.ts:192-205`).

### 1.3 Props (11)

`sign, bubble, think, question, exclaim, screen, coin, robot, crate, trophy, zzz` (`shared/blox.ts:16`).

| Prop | Drawn as | Where |
|---|---|---|
| `sign=TEXT` | 3D board held over the head, max 16 characters | `blox3d.ts:597-608`, `:1027-1035` |
| `coin`, `robot` | 3D, floating beside the avatar | `blox3d.ts:631-648`, `:1036-1045` |
| `crate`, `trophy` | 3D, on the ground (one at a time) | `blox3d.ts:924-934`, `:1099-1105` |
| `bubble=`, `think=` | 2D speech / thought bubble over the head | `presets/blox.ts:130-175` |
| `question`, `exclaim`, `zzz` | 2D marks over the head | `presets/blox.ts:178-215` |
| `screen=second` | 2D panel with the screen recording | `presets/blox.ts:80-127` |

### 1.4 Worlds and time

- Worlds: `baseplate, park, obby, city` (`shared/blox.ts:54`). **One per reel**, a field, not a per-line flag (`shared/presets.ts:446`).
- Time: `day, sunset, night` (`shared/blox.ts:56`). **One per reel** (`shared/presets.ts:447`).

### 1.5 Flags

| Flag | Effect | Where |
|---|---|---|
| (none) | Wide shot, nudged a little left / centre / right by line number | `presets/blox.ts:54-56` |
| `cam=close`, `cam=a`, `cam=b` | Close on the speaker / A / B | `presets/blox.ts:51` |
| `cam=low` | From below, looking up | `presets/blox.ts:52` |
| `cam=far` | Small avatar, big world | `presets/blox.ts:53` |
| `orbit` | Camera swings 0.8 rad round over the beat | `presets/blox.ts:363` |
| `push` | 11% push-in over the beat | `presets/blox.ts:363` |
| `who=b` | Avatar B speaks | `presets/blox.ts:354` |
| `win`, `win=a`, `win=b` | Burst and confetti behind that avatar, name lights up | `presets/blox.ts:355-356`, `:233-273` |
| `pause=`, `speed=` | Line timing | `shared/presets.ts:1179-1182` |
| effects | boom, shake, zoom, flash, fry, slowzoom and the recorded sounds | `shared/presets.ts:70-72`, `src/render/presets/fx.ts` |

Only `cam=low`, `cam=far` and `orbit` are blox's own (`BLOX_FLAG`, `shared/blox.ts:117`). The rest pass the parser because the stickman's flag pattern accepts them (`shared/stickman.ts:101-103`). That same pattern also lets `set=`, `weather=`, `enter=`, `exit=`, `crowd`, `cam=c` and `who=c` through as tags, but **blox ignores all of them**: nothing in `presets/blox.ts` reads them.

### 1.6 Camera numbers

`Shot` = look-at point x / y / z, orbit angle, visible world height `vis`, vertical placement `fy`, camera rise (`blox3d.ts:18-30`). Fixed 32 degree lens (`blox3d.ts:709`).

- `vis` runs from 3.1 (close) to 9.6 (far). A screen panel beat uses 6.4 or 7.6.
- Look-at `z` is always 0 (`presets/blox.ts:45-56`).
- **Every shot change is a 0.2 s eased move from the last shot** (`presets/blox.ts:360-361`). There is no hard cut.
- A constant small drift is added (`:363`).

### 1.7 Fields, looks, formats, style

- Fields (`shared/presets.ts:422-454`): `beats`, `names`, `avatar`, `avatar_b`, `set`, `time`, `highlight`, `captions` (`words | line | title | off`), `video`, `gap`, then the shared voice, loop and end-card fields.
- Look string (`shared/blox.ts:60-64`, `:85-114`): `skin=light|tan|brown|dark` or a hex; `shirt`, `pants` hex; `hair=none|short|swoop|long|spiky:colour`; `hat=none|cap|beanie|crown|tophat|headphones:colour`; `print=none|stripe|star|bolt`; `wear=shades+backpack+cape`.
- Formats (`shared/formats.ts`): `blox-rant` 25-45 s narrated, one avatar (`:532-546`); `blox-skit` 12-25 s wordless, two avatars (`:548-577`); `blox-dance` 7-12 s loop (`:704-731`).
- Style entry: `shared/styles.ts:315-333`. It already carries the rule that matters here: own avatars and worlds only, never the Roblox name or logo, no copy of a known avatar (`:329`), and "keep it clean, a lot of young people watch this look" (`:330`). Rank 16 in `STYLE_RANK` (`:569`).
- Style page: `shared/stylePages.ts:285-295`.
- Examples: `shared/examples.ts:395-410` (`blox-rant`, `blox-skit`; there is no dance example). Files in `resources/examples/`, made by `scripts/make-examples.mjs`.
- Other wiring: `src/render/presets/index.ts:14`, `src/components/BeatEditor.tsx:79, 134, 139, 186-193, 278-283`, `electron/mcp/tools.ts:352, 359, 757, 880`, `shared/sfx.ts:426`.

---

## 2. How many characters, how they are placed and animated

**Two at most.** Read in code:
- A prop owner is `0 | 1` (`shared/blox.ts:22`).
- `bloxMoves` returns exactly a pair (`shared/blox.ts:47-52`).
- The stage holds a fixed pair of avatars (`blox3d.ts:681`, built at `:937`).
- The draw loop runs `n = duo ? 2 : 1` (`presets/blox.ts:349-350`). Two are on stage when `names` has a `;` or any beat has a `/`.

**Placement is fixed.**
- Solo: x = 0, or -0.44 when a crate or trophy stands beside it. Duo: x = -0.95 and +0.95 (`presets/blox.ts:34`).
- Depth is always 0. An avatar's position is `(a.x + pose.x, 0, pose.z)` (`blox3d.ts:999`), and no move sets a `z`.
- Two avatars turn 20 degrees toward each other; B is mirrored (`presets/blox.ts:384-385`, `blox3d.ts:960-962`, `:996`).
- A position change slides in over 0.25 s (`presets/blox.ts:365`, `:383`).

**Animation.**
- Six rigid parts: head, torso, two arms, two legs. No elbows, knees, hands or neck (`blox3d.ts:7-8`, `:466-530`). 20 pose channels (`:97`).
- A move change is a 0.24 s snap with overshoot (`blox3d.ts:215-218`, `presets/blox.ts:381`); the face switches 40% of the way in (`blox3d.ts:981-987`).
- A move that continues over several lines does not restart (`presets/blox.ts:72-77`).

**Faces.**
- 6 eye shapes (`open, happy, wide, angry, sad, shut`) times 7 mouths (`smile, grin, flat, open, wide, o, frown`), painted on a 256 px canvas and put on a flat plane in front of the head (`blox3d.ts:101-102`, `:264-365`, `:532-535`).
- **The expression belongs to the move.** There is no way to say "talk, but scared". Blinks are automatic (`:1013-1015`).
- The mouth opens with `mouthAt` (`src/render/char3d.ts:668-675`), which estimates from the text position and a hash. It does not use the audio or the stored word timings.

**Walking is a treadmill.**
- The avatar walks on the spot; the scenery slides by (`travelAt`, `presets/blox.ts:60-69`).
- Each world is one 12-unit strip placed four times in a row and shifted modulo 12 (`blox3d.ts:15`, `:786-799`, `:1080-1083`). There is no "here" and "there": nobody can walk from the well to the church.

**Extras, crowds, creatures:** none. The only non-avatar figure is the small `robot` prop.

---

## 3. Lighting, shadows, post-processing today

### 3.1 What is there (read in code, `src/render/blox3d.ts`)

| Part | Today | Where |
|---|---|---|
| Render size | 810 x 1440 WebGL, scaled up to 1080 x 1920 on the 2D canvas | `:12-13`, `presets/blox.ts:410` |
| Anti-aliasing | On, off under the Fast 3D setting | `:704`, `char3d.ts:415-425` |
| Tone mapping | **None** (three's default; `node_modules/three/src/renderers/WebGLRenderer.js:149`) | not set anywhere in `blox3d.ts` |
| Environment light | **None.** Metalness is clamped to 0.1 because "there is no environment to reflect" | `:718-719` |
| Key light | One `DirectionalLight` (the sun), colour and power per time of day | `:940`, `:668-672`, `:1066-1069` |
| Fill | One `HemisphereLight` | `:951`, `:1070-1072` |
| Shadows | Sun only. `PCFSoftShadowMap`, 2048 px map, radius 3 (plain PCF at 1024 under Fast 3D). The shadow box is 18 units wide and follows the camera's x only | `:706-707`, `:941-950`, `:1068-1069` |
| Fog | Linear `THREE.Fog`, 28 to 120 units (190 on obby), coloured like the horizon. Not controllable from a reel | `:710`, `:1063-1064` |
| Sky | Three-colour gradient dome, box clouds, 260 point stars at night | `:735-770` |
| Materials | `MeshStandardMaterial`, roughness 0.55 to 0.95, rounded boxes | `:714-731` |
| Night | Sun 1.5 (bluish) and hemisphere 1.0: **nearly as bright as day** (day is 2.5 and 1.05) | `:669-671` |
| Lamps, windows | City windows glow (emissive map). The street lamp is a coloured box: **it casts no light.** There is no `PointLight` or `SpotLight` in the file | `:857`, `:865-868`, `:1076-1077` |
| Post-processing (WebGL) | **None.** No `EffectComposer`, bloom or ambient occlusion is imported anywhere in `src` (searched) | n/a |
| Post (2D) | A dark gradient over the bottom 30%; then the engine's vignette (0.55 strength, because blox marks its frames dark) and 5% film grain | `presets/blox.ts:411-416`, `:450`; `src/render/engine.ts:270-287` |

Seen in frames: both example stills are bright, saturated, mid-day toy plastic with a clean blue sky. The shadow is present and soft-edged but there is no contact darkening where bodies meet the ground, and no depth haze close to the camera.

### 3.2 How close it could get to soft and moody (my inference)

Already proven inside this repo, a few lines each:
- **Filmic tone mapping plus environment light.** `duo3d.ts:142-147` and `char3d.ts:541-545` set ACES tone mapping and a `RoomEnvironment` reflection map. This alone softens the plastic and stops colours clipping.
- **Softer shadows.** `char3d.ts:562` and `duo3d.ts:323` use shadow radius 5 to 6.
- **Real practical lights.** The PS2 preset has lamps that are `PointLight`s, flicker slightly, and come up at evening and night (`ps23d.ts:495-502`, `:829-836`), plus a low fill light from just above the camera so faces stay readable in dark sets (`ps23d.ts:848-852`).
- **A genuinely dark night.** PS2's night is key 0.45, hemisphere 0.42 (`ps23d.ts:804`).

Available but never used here: `node_modules/three/examples/jsm/postprocessing/` contains `EffectComposer`, `GTAOPass` (ambient occlusion), `UnrealBloomPass`, `BokehPass` (depth of field), `LUTPass`, `OutputPass` (three 0.170.0). These are synchronous per frame, so they fit the "every frame is a pure function of its input" rule (`blox3d.ts:9`). Passes that keep history between frames (TAA, afterimage) do not fit.

What I expect this buys: ambient occlusion in corners and under feet, glowing windows and lamps, fog with depth (switch to `FogExp2`), a shallow-focus close-up, a graded palette. On a phone screen that covers most of what reads as "Blender" in a stylised blocky scene.

What it will not do: bounced light (a red wall tinting a face), soft shadows from large lights, true volumetric fog and light shafts (can be faked with see-through cones and planes), motion blur (only by rendering several sub-frames per frame, multiplying render time), cloth or hair movement.

Cost: each extra pass is another full-screen render per frame, and `PointLight` shadows are six renders each. Keep lamp lights shadowless and give Fast 3D a path with no occlusion or depth of field. Not measured.

The other route, an actual Blender render, was measured earlier in `docs/research/blender-pipeline-2026-11-21.md` (EEVEE 0.23 to 0.55 s a frame on an RTX 3080, Blender needed on the user's machine). That is outside this report.

---

## 4. How frames are produced and encoded

Read in code, `src/render/export.ts`:

- **Where:** in the app window (the Electron renderer process), started from `src/state/store.ts:243`.
- **How:** `renderMp4` (`:52-141`) loops `frames = round(total x fps)` (`:100`). Per frame it calls `drawReel` on a 1080 x 1920 2D canvas (`:109`), which for blox means one WebGL render at 810 x 1440, one scale-up `drawImage`, then the 2D overlays. The canvas goes to mediabunny's `CanvasSource` as H.264, hardware encoder first with a software fallback (`:75-98`, `:111-122`). Audio (voice, effects, music bed) is mixed first and added as AAC (`:69-73`, `:125-128`).
- **fps:** the hub setting, default 30 (`electron/store.ts:36`); the tool accepts 24, 30 or 60 (`electron/mcp/tools.ts:578`).
- **Same code for preview, stills and export** (`engine.ts:4-6`), so a town mode gets preview and `preview_reel` stills for free.
- **Stage reuse:** the 3D stage is built once and kept. It is thrown away and rebuilt (with a forced WebGL context loss) whenever the two avatar looks or the Fast 3D setting change (`blox3d.ts:1048-1056`). All four worlds are built up front and toggled visible (`:921-922`, `:1080-1083`).

**How fast:** not measured, and the code keeps no timings. It is an offline loop, so it need not be real time.

**Limits on length:**
- One beat: 0.6 to 12 s (`shared/presets.ts:1267`).
- Number of beats: no cap (`rows`, `shared/presets.ts:1013-1018`).
- Total length: **no cap in the code I read.** But the whole MP4 is built in memory (`BufferTarget`, `export.ts:76`; the file's own comment says "in memory; reels are short", `:11`), returned as one `Uint8Array` (`:140`) and handed to the main process to save (`store.ts`, just after `:243`).
- My inference: 60 to 90 s (1,800 to 2,700 frames at 30 fps) is the same order as today's longer formats and should be fine. A 3 to 5 minute "full story" is hundreds of megabytes held in memory and copied between processes; that needs a test before promising it, or a write-to-disk target.
- The frozen-picture check draws a full frame every 0.25 s of the reel (`export.ts:235-283`): 720 full 3D frames for a 3-minute reel, once per version of the fields.
- Voice: one clip per line; an unbought ElevenLabs line is timed at about 18 characters a second (`shared/presets.ts:1229`).

---

## 5. What is missing for a multi-scene narrated town story

| Need | Today in blox | Evidence |
|---|---|---|
| **A town: houses, streets, a square** | No. `city` is one row of four flat-fronted office blocks, one lamp, a bin, a hydrant and a road, repeated every 12 units. `park` is three trees, a bench and a fence | `blox3d.ts:844-880`, `:816-842` |
| **Interiors** | No. No room, wall, door, window or ceiling. `sit` and `type` drop a seat and a desk on the open ground | `blox3d.ts:611-629` |
| **Many townsfolk** | No. Two avatars, hard-wired | section 2 |
| **A crowd / extras** | No. (`crowd` passes the parser and is ignored) | `shared/stickman.ts:103` |
| **A giant monster** | No. No creature, and no scale control on an avatar. The widest shot shows 9.6 units of height; the shadow box tops out at 10 | `presets/blox.ts:53`, `blox3d.ts:944-947` |
| **Night that reads as night** | No. Night is bright, lamps cast no light | section 3.1 |
| **Fog, rain, snow** | Fog is fixed and far away. No weather | `blox3d.ts:710`, `:1064` |
| **Change of place inside a reel** | No. One `set` field per reel | `shared/presets.ts:446` |
| **Change of time inside a reel** | No. One `time` field per reel | `shared/presets.ts:447` |
| **Hard cuts, fades, "later" cards** | No. Every shot change is a 0.2 s glide. No fade to black, no title card between scenes | `presets/blox.ts:360-361` |
| **Free camera** | Partly. Orbit, push, low, far, close exist, always aimed at the avatars on the z = 0 line. No over-the-shoulder, no high / bird's-eye, no establishing shot of a place, no tracking along a street | `presets/blox.ts:43-57` |
| **Expressions independent of the move** | No. 42 face combinations exist but are chosen by the move. Missing for a dark story: scared, crying, blank / hollow, smirk, looking away | `blox3d.ts:101-102`, `:117-210` |
| **Looking at something / turning the back** | No. Facing is 0 or 20 degrees, or the walk's side-on turn. An avatar cannot face away from the camera or look back over its shoulder, which the "no one looks back" example needs | `presets/blox.ts:384`, `blox3d.ts:1000` |
| **Walking between places** | No. Treadmill only, no depth, no destination | section 2 |
| **Holding or carrying things** | Only a sign, a phone, and the floating coin / robot. No lantern, torch, bag, offering | `shared/blox.ts:16` |
| **Doors opening, things happening to the set** | No. Sets are static apart from the obby's spinning bar and drifting clouds | `blox3d.ts:1075`, `:1089` |
| **Narrator over silent acting** | Yes. `say` reads the line, the avatar acts, bubbles carry what characters say | `shared/blox.ts:124-127` |
| **Captions, big word, name tags** | Yes | `presets/blox.ts:437-447`, `:218-231` |
| **Place ambience sound** | Half. The shared sound code reads the `set` field and `set=` flags, but anything named town / street / city gets traffic noise, wrong for a quiet eerie town | `shared/sfx.ts:716-746`, `shared/sfxLib.ts:143-154` |

---

## 6. Code changes for a "town story" mode, file by file

Sizes are my inference. small = under about 100 lines; medium = 100 to 400; large = 400 or more.

**Recommended shape: a new preset id `town`** with its own grammar file, renderer and draw file, importing the avatar from `blox3d.ts`. Reasons, all from the code: blox's draw file assumes two actors, fixed spots, one world and glide cuts throughout; its help text is already about 2,000 characters; and a separate preset keeps the three existing blox formats untouched.

The grammar can stay in the same seven columns. The closest existing model is the PS2 preset: `who=a|b|c`, `shot=`, a sticky `set=` that holds until the next one, `night` from this line on, `push`, and a hard cut on every line (`shared/ps2.ts:68-83`, `src/render/presets/ps2.ts:32-39`, `:184-189`).

| # | File | Change | Size |
|---|---|---|---|
| 1 | `shared/town.ts` (new) | Places (for example square, street, house, inside, shop, hall, forest, gate, hill), moods (day, dusk, night, fog, rain), shots, a named cast (up to about 6 leads, each a blox look string), `crowd=N`, `monster`, face and facing flags, the flag pattern and the help text | medium |
| 2 | `src/render/blox3d.ts` | Export the avatar pieces now private to the file: `buildAvatar` (`:466`), `act` (`:117`), `place` (`:964`), `faceTexture` (`:266`), the material / box kit (`:713-732`). Add to an actor: depth `z`, a free facing angle, a scale, a face override, a held item. Replace the fixed pair (`:681`, `:937`) with a pool keyed by look, so a cast change does not rebuild the whole stage (`:1050-1056`) | medium |
| 3 | `src/render/blox3d.ts` faces | Add the missing expressions (scared, crying, hollow, smirk, eyes looking sideways) to `faceTexture` (`:266-365`) and let a flag pick eyes and mouth apart from the move | small |
| 4 | `src/render/town3d.ts` (new): the town | Ground with streets and a square; 8 to 12 house variants with pitched roofs, lit windows, doors; a hall or church; a shop; a well or fountain; fences, trees, a forest edge; street lamps as real lights. Laid out as one fixed map with named spots, not a repeating strip | large |
| 5 | `town3d.ts`: interiors | A room shell (floor, three walls, a window, a door) dressed a few ways: home, shop, hall, cellar. PS2's `room` helper is the pattern (`ps23d.ts:508-514`) | medium |
| 6 | `town3d.ts`: mood | A mood table that drives sun, hemisphere, fog colour and density (`FogExp2`), window and lamp glow, sky, stars. Sticky per line, eased over about a second the way the diorama eases night (`presets/diorama.ts:1475-1524`, `:2603-2608`) | small to medium |
| 7 | `town3d.ts`: render look | ACES tone mapping and an environment map (copy `duo3d.ts:142-147`), softer shadow radius, shadow box that follows the camera in x and z, then an `EffectComposer` chain: ambient occlusion, bloom, depth of field on close shots, output. A Fast 3D path without occlusion and depth of field (`src/lib/perf.ts:34`, `shared/perf.ts:73`) | medium |
| 8 | `town3d.ts`: crowd | 8 to 20 simple townsfolk from the same boxes without rounded corners, shared materials, a handful of loops (stand, sway, walk a short path, turn to look). The diorama's `person` (`presets/diorama.ts:435-456`), 6-person `crowd` (`:1086-1088`) and wander path (`:2230-2238`) show the cheap version | medium |
| 9 | `town3d.ts`: the monster | Cheapest: an avatar-style rig at 6 to 10 times scale with its own head and glowing eyes, mostly seen as a silhouette in fog or behind roofs. Better: a bespoke creature (long arms, many eyes) with 3 to 4 moves (loom, reach, lean in, leave). Needs the tall low-angle and far shots from row 10 | medium |
| 10 | `src/render/presets/town.ts` (new) | The draw file: sticky place / mood per line; blocking for 1 to 6 actors per place; shots with explicit camera position, target and lens (PS2's `shotCam`, `presets/ps2.ts:41-86`) including over-shoulder, high, low, far and an establishing shot per place; **hard cut on a place change, glide inside a scene**; fade to black and a "later" card; walking along a path between named spots over a beat; then the overlays | large |
| 11 | `src/render/presets/blox.ts` | Export the overlay helpers so the town draw file reuses them: `bubble` (`:130`), `mark` (`:178`), `nameTag` (`:218`), `bigWord` (`:275`), `titleCaption` (`:304`) | small |
| 12 | `src/render/presets/index.ts` | `import './town'` (after `:14`) | small |
| 13 | `shared/presets.ts` | The preset entry and fields (model: `:422-454`); add `town` to `VOICED_PRESETS` (`:89`) and `timingFor` (`:1055`); add the flag pattern to `beatFlags` (`:1183`) and `flagsOnly` (`:1192`) | small |
| 14 | `src/components/BeatEditor.tsx` | Move list, flag pattern and column labels for the new preset (`:79`, `:134`, `:139`, `:186-193`, `:278-283`) | small |
| 15 | `shared/formats.ts` | Formats whose ids start `town-` so `list_formats` groups them (`electron/mcp/tools.ts:1824-1826`): a 45 to 90 s story, a shorter one-rule version, a series part | small to medium |
| 16 | `shared/styles.ts` | The style entry with its rules (model `:315-333`, keep the own-avatars and keep-it-clean rules `:329-330`) and a place in `STYLE_RANK` (`:569`) | small |
| 17 | `shared/stylePages.ts` | The style's page (model `:285-295`) | small |
| 18 | `shared/examples.ts`, `resources/examples/` | One or two examples, rendered with `scripts/make-examples.mjs` | small |
| 19 | `electron/mcp/tools.ts` | Name the preset and style in the tool descriptions (`:352`, `:359`, `:757`, `:880`) | small |
| 20 | `shared/sfx.ts`, `shared/sfxLib.ts` | Quiet-town ambience instead of traffic for town places (`sfxLib.ts:147`), night wind, footsteps on walk beats, a low hit for the monster (move sounds are scheduled at `sfx.ts:415-432`) | small to medium |
| 21 | `src/render/export.ts` | Only if stories go past about 2 minutes: write the MP4 to disk instead of memory (`:76`, `:137-140`) and skip or thin the frozen-picture check (`:235-283`) | medium, optional |

### What to borrow, and from where

| From | What | Where |
|---|---|---|
| PS2 | Sticky `set=`, `night` from a line on, three speakers, automatic shot order, hard cuts, explicit camera position / target / lens | `shared/ps2.ts:62-83`, `presets/ps2.ts:19-86`, `:184-189` |
| PS2 | Full room sets with practical lamps that light the scene and flicker; a camera-side fill so faces read in the dark; a dark night table | `ps23d.ts:491-514`, `:801-806`, `:829-852` |
| Diorama | A piece kit (box, cylinder, cone, gable and hip roofs, window rows, text panels, a person) and about 60 pieces including house, cabin, shop, castle, tree, fence, lamp, bench, statue, fountain. It is private to the file (`class Kit`, not exported) and built at a smaller scale than a blox avatar, so it would be copied and resized, not imported | `presets/diorama.ts:320-457`, `:459-1125` |
| Diorama | Night, dusk and weather as eased tracks; windows that light up; people that wander; disasters that hit a named piece; instanced grass | `:1475-1524`, `:1869`, `:2230-2238`, `:1665-1683` |
| Duo, char3d | ACES tone mapping, environment map, soft shadow radius, coloured rim lights | `duo3d.ts:142-147`, `:319-332`; `char3d.ts:541-570` |
| Stickman | Sticky `set=` and `weather=` (fog, rain, snow, storm, night), `enter=` / `exit=` to walk on and off, a `crowd` flag with passers-by, 2D weather drawn over the picture | `shared/stickman.ts:29-31`, `:101-103`; `presets/stickman.ts:1510`, `:1666-1667`, `:1803`; `presets/stickSets.ts:889-987` |
| Ink | A whip-pan when the place changes | `presets/ink.ts:131-132`, `:265-269` |
| Shared | Place ambience keyed on `set=` | `shared/sfx.ts:716-746` |

### Order I would build it in (my inference)

1. Rows 2, 11, 12, 13: the avatar exported, a bare `town` preset that draws three or more avatars on a flat ground with hard cuts. Small, proves the grammar.
2. Row 7 on that bare scene: tone mapping, environment, occlusion, bloom, fog. This is the make-or-break step for the look, so do it before building sets.
3. Rows 4 and 6: the town and the moods.
4. Rows 3, 10: faces, facing, shots, walking.
5. Rows 8, 9, 5: crowd, monster, interiors.
6. Rows 14 to 20: editor, formats, style, examples, sounds.

---

## 7. Not checked

- Render speed of the blox preset, and of any post-processing chain, on any machine.
- Whether a multi-minute MP4 survives the in-memory path.
- What the real "In this town" videos look like. This report says nothing about that; the mood targets above (soft, foggy, night, a huge creature) come from the brief, not from frames of the trend.
- The Long videos mode and the separate editor app as a home for stories longer than a reel.
- `shared/presets.ts` lines past 454 for blox (the tail of its field list).
