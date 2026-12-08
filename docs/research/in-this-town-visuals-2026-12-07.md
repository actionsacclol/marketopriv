# "In this town ..." videos: the look (2026-12-07)

Research only. Nothing was built or changed. I could not play video; everything visual below comes from still frames that YouTube serves for each video (three full-size 1080x1920 frames per Short, plus the low-resolution "storyboard" strip that gives one small frame every 1 or 2 seconds for the whole video). Each claim is tagged with how I know it: **seen in frames**, **seen on the page**, **creator said**, **third-party**, or **my inference**.

## The answer

1. **It is one format with three different looks, and the biggest hits are not Blender.** The top channel (Blocko, 33.8M views on one Short) and most other hits are real Roblox avatars filmed inside Roblox Studio. In three frames from two channels I can clearly see an X/Y/Z axis widget left in the corner of the picture, with partial traces in two more (seen in frames; that it is Roblox Studio's widget is my inference). A second, smaller group is rendered in Blender with Roblox-style rigs (creator said, two tutorial authors). A third group is "toy" look-alikes built from rounded blocks by an AI coding agent, which is what the "huss" copies and most of the flood of small channels look like (seen in frames).
2. **The characters are the classic six-block Roblox body (R6)** with a large flat 2D face that is swapped for a new expression every shot or two. No R15, no Rthro, no real facial animation, no lip sync in the hits (seen in frames; third-party measurement agrees).
3. **The mood is mostly bright, not foggy.** About two thirds of screen time is a saturated sunny suburb under a deep blue sky; about one third is cool blue night with warm windows and lamps (third-party measurement of 20 hits; my own small measurement agrees). Horror entries go dark, but heavy fog and volumetric light are rare. The moody, cinematic pictures are mostly the thumbnails of compilation videos, not the videos.
4. **What makes it read as "this format" is the edit, not the render.** Vertical 9:16, a narrator, one bold white word on screen at a time about 69% down the frame, a camera that never stands still, and a cut roughly every 1.4 seconds, about 40 cuts a minute (third-party measurement; my storyboard count gives the same range).
5. **The owner's two example titles exist as stories, and I saw them.** The wish monster is a very tall, thin, purple creature in a top hat and tailcoat with glowing yellow eyes; the "never look back" stories use a sign in the street and a tall figure behind the hero. I only found small-channel copies and one re-upload of these two on YouTube, not the original uploads (which are probably on TikTok or Instagram, which I could not open).
6. **The format is older than the November meme.** YouTube page data shows hits from 2026-07-30 (cannonanimates, 9.6M) and 2026-08-17 (Gneef, 6.5M). The "huss huss huss" clip of 2026-11-13 made the phrase explode; it did not start the genre (seen on the page for the dates; third-party for the meme date).

## Where the owner's picture differs from what I found

| Owner's belief | What I found | Evidence |
|---|---|---|
| "Roblox avatars but Blender animations" | Mostly real Roblox avatars in Roblox Studio. Blender is a real but smaller branch. | Axis widget in frames of Blocko and "In this World"; Roblox's own materials and catalog items on screen; one tutorial author writes "Most tutorials make these in Roblox Studio. This one is made in real Blender" (creator said) |
| "Full story videos" | Correct. 43 to 173 seconds in my sample, each one a complete story with a named hero, one rule and a twist. | Lengths seen on the page |
| "Blowing up right now" | Correct. A tracker counted about 2,600 videos and 2.6B views by 2026-12-03, and the niche is now flooded with one-prompt copies. | Third-party (virlo.ai); the flood is stated by a tutorial author (creator said) |
| "All are Blender and token eaters" | Not all are Blender. On cost, one Blender author reports one prompt, 36 shots, 33 minutes, about 1% of a weekly limit; a Studio author reports 76 minutes per video including 32 minutes of rendering. | Creator said (not verified by me) |

## How I looked

- Found videos through YouTube search and channel pages, then pulled, per video, the three vertical frames YouTube keeps (`i.ytimg.com/vi/<id>/oar1.jpg`, `oar2.jpg`, `oar3.jpg`, each 1080x1920) and looked at them. This is sharper than the `hq1..3` frames in the brief, which pillar-box Shorts down to about 200 pixels wide.
- For 26 videos I also pulled the storyboard strips (44 to 102 small frames per video) and counted how often the picture changes between neighbouring frames.
- **Looked at with my own eyes: 33 story videos from 24 channels**, plus frames from four tutorials.
- Read two public "skills" that tutorial authors published on GitHub. Both contain frame-by-frame measurements of the top hits. I treat their numbers as third-party evidence and say where my own frames agree.
- Not possible: playing video, hearing audio, opening TikTok or Instagram, reading Know Your Meme (blocked). Transcripts were not available.

Frames are in `C:\Users\Krypt\AppData\Local\Temp\claude\s\165226488785\scratchpad\town\` (temporary folder; files named `sheet_<id>.jpg` and `story_<id>.jpg`).

## The three looks

### A. Studio look (the hits)

Real Roblox avatars in a town built from Roblox parts and store models, captured from the Studio viewport. Seen in frames: Blocko, Ryex, Revan, Noobified, Spok Stories, "In this World", cannonanimates (later videos), Gneef, The Town Says, Rule Town, inmytown.

Tell-tale signs, all seen in frames:
- Roblox's own surface materials: wood planks with visible grain, diamond plate, cobblestone, brick, asphalt with speckle, slate.
- Real catalog items: mesh hair, classic shirt and trouser textures wrapped around the blocks (pyjamas with dots, ducks, hearts; plaid; varsity shirts with a number), hats, backpacks, headphones.
- Crisp sun shadows with slightly soft edges, glowing neon parts, a plain gradient or cloud sky.
- The axis widget left in the top-left corner: clear in one Blocko frame ("Floor Is Lava") and two "In this World" frames; a coloured axis tip at the frame edge in two more Blocko frames ("Early Bird", "Off Switch").

### B. Blender look (soft render)

Same R6 people, but softer light, contact shadows, smooth bevelled edges, photo skies. Frames with this look: Gelo Stories, PurpleHat, Cuby Bro, TOONIX (the look is seen in frames; that these four used Blender is my inference, none of them says so). Two tutorial authors do describe the method (creator said): one uses "real Roblox character models, real lighting and motion blur" and 28 face pictures "swapped like stickers"; the other uses a ready-made Roblox-style rig pack and renders in Cycles at 16 samples with denoise, 1080x1920 at 60 fps.

### C. Toy look (agent-built look-alikes)

Rounded pastel blocks, flat colours, no surface texture, simple drawn faces, low-poly houses and blob trees. No Roblox assets at all. Seen in frames: Verntix Animations and HUSS HERO (the "huss" videos), TwistBlox, POV Path, zBloxx, GnarlyWords (partly). This is what a general 3D engine produces by default, and it is the look closest to what our app already draws.

One Studio author measured that this toy look is what weak videos have in common: "self-made pastel blocks read as a toy world" and "dead" (third-party, author's own tests). Against that, the two toy-look "huss" videos I saw have 3.7M and 4.2M views (seen on the page), so the toy look is not fatal when the story or the meme carries it.

## What I saw, video by video

Views and dates are from YouTube page data on 2026-12-07. All are vertical Shorts.

| # | Channel | Video | Views | Length | Look | What the frames show |
|---|---|---|---|---|---|---|
| 1 | Blocko | [Slowpoke](https://www.youtube.com/shorts/iFfrPSpYHaY) | 33.8M | 135 s | A | Every person wears a glowing round dial with a digit on a black belt (the rule, visible on the body). Kid hero, dad in blue dotted pyjamas, grandma in a purple flowered robe with grey bun. Sunny suburb, shop street, greyhounds on leads, white speed streaks around a runner. One lowercase word per caption. |
| 2 | Blocko | [Off Switch](https://www.youtube.com/shorts/tR_CZjmaN0k) | 24.9M | 122 s | A | Warm bedroom interiors. Kid in duck pyjamas with a sleepy blushing face; dad at a window shouting, with a big yellow comic "EEEY!" sticker; a switch on a character's back with a green glow outline. |
| 3 | Blocko | [Early Bird](https://www.youtube.com/shorts/kaN6pCDq7k8) | 20M | not checked | A | Girl in pink heart pyjamas with hair buns; a rain-soaked night over flooded rooftops with umbrellas; a cartoon rooster on a fence post next to a bald grandpa with an "o" mouth. |
| 4 | Blocko | [Fastpoke](https://www.youtube.com/shorts/wYHqkJD1Hx0) | 16M | not checked | A | Shop street with striped awnings and lit windows, brick clock tower, two kids hugging (dials read 1 and 4), a sprint with red streak lines and a white swirl. |
| 5 | Blocko | [Heads Up](https://www.youtube.com/shorts/9qxEJfuJSP4) | 14M | not checked | A | Yellow sticky notes on foreheads ("You will sneeze"); golden-hour kitchen; a giant bouncy castle with googly eyes and a tongue flying over a football field with confetti. |
| 6 | Blocko | [Night Owl](https://www.youtube.com/shorts/_r50yiftDuU) | 2.8M | not checked | A | Starry aerial of the town at night with an owl in dotted pyjamas; campfire close-up of an angry dad; pine forest with sun shafts and haze, fire chief in a detailed helmet. |
| 7 | Blocko | [Floor Is Lava](https://www.youtube.com/shorts/kssIodYVMgU) | 616K | not checked | A | Fire chief with megaphone and a "NOT FOR LAVA" tag, bunting, a glowing cracked lava ground with flames, lake and pier behind. Axis widget in corner. |
| 8 | Ryex | [In This World, MOVING is deadly](https://www.youtube.com/shorts/HesZazDqE5M) | 11.2M | 54 s | A | Plain bright-green lawns, half-timbered houses, a pair of friends (red spiky hair, black messy hair), tall thin skeletal monsters in yellow, red and green. Uppercase one- and two-word captions. Rougher than Blocko. |
| 9 | Ryex | [In This Town, HALLOWEEN is dangerous](https://www.youtube.com/shorts/GXTY-HM3EBw) | 15.3M | 169 s | A | Pumpkin-headed, long-limbed monsters drawn with a thin white outline so they read in the dark; a dark hall lit by orange bulbs; a close-up of a grinning orange mask. Key word in red. |
| 10 | Revan | [In This Town, Sleeping Inside Is DEADLY](https://www.youtube.com/shorts/Z4bLux7VOIU) | 8.3M | 173 s | A | Night suburb with a white barn house; kid in a green dinosaur onesie under a big red "SLEEP OUTSIDE" sign; captions in yellow with black outline. |
| 11 | cannonanimates | [In This World, Mirrors Showed People's Happiest Moment](https://www.youtube.com/shorts/GyWVIAIqRYI) | 9.6M | 51 s | A/B | Published 2026-07-30. Classic yellow "noob" figures on a studded green baseplate, ghosted see-through family behind them; a mother with a baby on a porch chair; small uppercase full-sentence captions. |
| 12 | cannonanimates | [In This Town, Everyone Lives On A Giant Clock](https://www.youtube.com/shorts/c3Ocbb3zMwo) | 1.7M | 133 s | A | Brick clock tower from below, a rally crowd under a "MAYOR GRIMSBY" banner, a sad kid in a red knit hat with eyes on it. One lowercase word per caption. |
| 13 | Noobified | [Death World](https://www.youtube.com/shorts/aMpqmfrHDVs) | 32.1M | 146 s | A | Published 2026-12-01. Medieval row of pastel half-timbered houses, pine forest at dusk with fireflies and wolves, a rainy blue night with a blue-skinned sad character. One lowercase word per caption. |
| 14 | Spok Stories | [In this world, EVERYONE gets a MONSTER](https://www.youtube.com/shorts/QTH5DJVbYGk) | 1.8M | 140 s | A | About twenty avatars cheering on bleachers under a "MONSTER ARENA" sign; a worried hero with headphones at golden hour; a hillside of tall thin golden monsters, one holding a tiny person in its hand. Italic two-word captions, key word yellow. |
| 15 | In this World | [In this Town](https://www.youtube.com/shorts/FZdN_YveFrU) | 3.5M | 100 s | A | Cobbled square with coloured half-timbered houses and a hanging lantern; a crowd with identical shocked faces; top-down shot of a man with a "MURDERER" sign. Two-word uppercase captions. Axis widget in corner. |
| 16 | Gneef | [In This Town, You Are Not Allowed To Speak](https://www.youtube.com/shorts/crvPRFMpKLA) | 6.5M | 43 s | A | Published 2026-08-17. Big cartoon faces (bulging eyes, drawn moustache), neighbours running out screaming at night, one shot tinted fully red. Two-line captions with the key phrase in coloured capitals. |
| 17 | Gelo Stories | [In This Town, If You Break a Promise, You Become a Puppet](https://www.youtube.com/shorts/E-5pEeejAXs) | 3.1M | 121 s | B | Soft-lit street of wooden houses with flower boxes; a grandma hanging on white strings with a wooden-puppet mouth; a mayor with sash tangled in a web of strings. Three-word captions, key word blue. |
| 18 | Cuby Bro | [In This Town Nobody Stands Still](https://www.youtube.com/shorts/eaHWcjY3QaA) | 2.3M | 129 s | B | Mailman from behind at a bus stop; a mayor in a red coat, top hat and "MAYOR" sash under a starry sky; town hall square with tower blocks; a "SUBSCRIBE" sign held by the hero in the last shot. Italic uppercase caption near the top of the frame. |
| 19 | PurpleHat | [Our World Was in Someone's Pocket](https://www.youtube.com/shorts/Dd4RvRfxjwY) | 1.1M | 53 s | B | Photo-real cloud sky, a strongly tilted shot of a striped purple character in front of blue houses, a crying giant holding a small blue planet. Italic captions, key word yellow. |
| 20 | GnarlyWords Animation | [In This World, You Must Say "Yes" To The King](https://www.youtube.com/shorts/G3W9mKCNP9g) | 2.1M | 74 s | C/A | A muscular bearded king in boxer shorts on a throne (a custom body, not R6), a kneeling crowd, low-poly green hills, confetti. Small "gnarlywords" watermark at the right edge. |
| 21 | GnarlyWords Animation | [A Monster With 1000 Faces Grants Any Wish](https://www.youtube.com/shorts/GaUHwB6OlIU) | 46K | 129 s | A | Night street with brick shops, sparkle particles, a hero with anime eyes and chains. The monster is a cluster of floating white egg-shaped masks, each with a different drawn face, on a black background with red veins. A speech bubble ("Deal.") in the picture. |
| 22 | Rule Town | [In This Town, You Must Wave Back at the Tall Man](https://www.youtube.com/shorts/-Ffb-0oqPUA) | 184K | 75 s | A, graded | Dark vignette and a teal-and-orange grade over everything. A very tall figure in a long black coat and wide hat waves from a hill; a crowd in dark clothes; a sunrise with sun rays behind the figure; a binocular-mask shot; a digital clock insert. Uppercase one-word captions, key words red. |
| 23 | Verntix Animations | [HUSS HUSS HUSS! In this town everybody goes out partying except me](https://www.youtube.com/shorts/Qi9zMpovu6Y) | 3.7M | 75 s | C | Rounded blocks, flat colours. Hero in a blue beanie with a yellow star and a blue hoodie printed "in this town!". Blue-violet night, string lights, a garden party, a basketball court with a scoreboard, daytime flash-forwards. |
| 24 | HUSS HERO | [In this town everybody goes out partying except me](https://www.youtube.com/shorts/Fzzc6e_lMic) | 4.2M | 61 s | C | Same toy look. Hero in red with a headband marked "H" dribbling at night; a disco with a mirror ball and a chequered light floor full of party hats; a grandma at bingo. |
| 25 | Dan. compete (black borders around the picture; a re-upload is my inference) | [IN THIS TOWN A MONSTER GRANTS WISHES](https://www.youtube.com/shorts/MfgbZU33CZY) | 29K | 151 s | A | The wish monster: see "The monster" below. Hero is a kid with spiky purple hair and striped sleeves; a cardboard fort with a "NO MONSTERS ALLOWED!!" sign; a "THE DAILY WISH" newspaper insert; red caption words ("HUSS", "ALMOST", "WISH"). |
| 26 | TwistBlox | [THE GIANT WHO COULD GRANT ANY WISH](https://www.youtube.com/shorts/-hQibVMfEvg) | 14K | 65 s | C | The same monster design redone in the toy look, towering over toy houses with mountains behind; confetti; yellow-green captions. |
| 27 | POV Path | [He Grants ONE Wish... Then Eats You](https://www.youtube.com/shorts/Zm6HDdCmTNI) | 32K | 76 s | C | A variant: yellow round head, green eyes, bowler hat, dark suit and red tie, bending down to a kid who has turned see-through white. |
| 28 | TOONIX | [In My Town, You Must NEVER Look Back](https://www.youtube.com/shorts/Ux6sv2ALEoA) | 18K | 21 s | B | A red "DON'T LOOK BACK" sign over the street, white speed lines drawn over the frame, a tall white-haired man in a black suit walking right behind a child. |
| 29 | Nib & Bolt | [In This Town, You Can NEVER Look Back](https://www.youtube.com/shorts/OYVH4jGU3TM) | 2K | 61 s | A, dark | Pitch-black block monsters with white eyes and teeth and a thin purple outline, three times the hero's height, following him down a street; heavy black vignette. |
| 30 | The Rule Town Tales | [In This Town, Nobody Looks Back](https://www.youtube.com/shorts/pzi4WRa-Cxg) | 1K | 86 s | A | Pink evening clouds, a hero behind a table of coloured levers with a "99" sign, close-ups of a calm closed-eyes face. |
| 31 | The Town Says | [In This Town, Half Of Us Turn To Gold... Then We Switch](https://www.youtube.com/shorts/Q8-R0jjr8X4) | 377K | 43 s | A | A yellow line down the street; everyone on one side is a gold statue; a brick bell tower; a red "NEVER STAND ON THE LINE" sign. |
| 32 | inmytown | [Not a Sound](https://www.youtube.com/shorts/TFMmckCD-7Q) | 55K | not checked | A | A brick clock tower with a photographic moon behind it that has a sleeping face drawn on; a giant brown bear's face filling the frame at night. |
| 33 | zBloxx | [In This Town, We Live on a Giant Monster](https://www.youtube.com/shorts/sChjCE9vhNA) | 4K | not checked | C | Aerial of a whole street built on the back of a giant green spotted creature; hero is a yellow toy-brick-style figure; full-sentence captions at the bottom. |

Left out on purpose: "Super sad Roblox story" by MissSlay, which a tracker listed under this trend. Its frames show a different, older format (a square clip, smooth 3D face with real eyes), so it is a look-alike and not part of this.

## Characters

**Body.** R6: six rigid blocks (head, torso, two arms, two legs) with no elbows, knees, hands or fingers. Every hit I looked at uses it (seen in frames). A third-party measurement of the 20 most-viewed videos says "classic R6 only" and lists R15 and realistic humans under "never". Exceptions I saw are side characters or creatures: one woman with mitten hands (cannonanimates), a muscular king (GnarlyWords), and the monsters.

**Proportions** (from general knowledge of the R6 rig; the frames are consistent with it):
- torso 2 wide x 2 tall x 1 deep
- each arm and each leg 1 x 2 x 1
- head a rounded cylinder about 1.25 wide and 1.25 tall, sitting directly on the torso with no visible neck
- total height about 5.25 units; arms hang slightly away from the torso
- children are the same rig scaled down to roughly 60 to 75% (seen in frames: Blocko kids next to adults)

**Faces.** A flat 2D drawing on the front of the head, in thick black line. This is where all the acting is.
- Two drawing styles. Blocko and the classic camp use very simple faces: two dots or ovals, a curved line mouth, sometimes one red open mouth. Ryex, Gneef, Spok and others use larger cartoon faces: big white eyes with small pupils, heavy brows, tears, sweat drops, blush marks, stubble (all seen in frames).
- The face changes between shots, and it is how emotion is shown. In Blocko's "Off Switch" the same dad is angry-smirk, shouting and neutral in different frames (seen in frames). One Blender author shows a sheet of 28 face stickers that get swapped (seen in frames of his tutorial; creator said). Measurement: "swapped every 1-2 shots and on key words (no lip-sync)" (third-party).
- Lip sync: none in the hits, as far as stills and the third-party measurement can show. I could not verify it by watching.
- Accessories often cover part of the face (bangs, glasses, caps), but the mouth and eyes stay visible.

**Clothes and hair.**
- Studio look: flat pictures wrapped on the blocks. Seen: pyjamas (dots, ducks, hearts, moons), plaid shirts, varsity tops with a number, hoodies, a fire chief's coat, a mayor's sash. Mesh hair in chunky shapes: spiky, messy fringe, pigtails, buns, grey grandma bun.
- Role is read from one item: fire helmet, police cap, top hat with sash, mailman cap and bag, party hat, nightcap (seen in frames; third-party says the same).
- The hero usually owns one strong colour and one signature item, kept in every video of the channel (third-party; consistent with frames: blue beanie with star, red headband, purple spiky hair, dinosaur onesie).

**How many on screen.** Close shots: one. Normal shots: one to three. Crowd shots: 8 to about 20, standing in rows or on bleachers, often all with the same face and pose (seen in frames: Spok Stories bleachers, Rule Town hill crowd, cannonanimates rally). Measurement: two or more people in 25 to 60% of shots in hits; hero plus one or two partners most of the time (third-party).

**The rule is worn on the body.** In the best videos you can see the town's rule on every character without sound: a dial on the belt, a note on the forehead, a number sign over the head, strings above a puppet, half the street turned to gold (seen in frames). One author found a big, readable character with the rule visible inside the first 1.5 seconds in 11 of 12 hits and in 0 of 5 weak videos (third-party, small sample).

## Worlds

**The town.** An American-style suburb, most of the time (seen in frames):
- one- and two-storey houses with clapboard or brick walls, white trim, pitched roofs, porches with white columns, garage doors, picket fences
- a main street with shop fronts, striped awnings and lit windows; a brick clock or bell tower; a town hall with columns; a school; bus stops, street lamps, benches, mailboxes
- asphalt road with yellow centre line, lighter concrete pavement, bright green lawns, round or conifer trees, low hills on the horizon
- text inside the world: street signs, banners, newspapers, clocks, scoreboards, sticky notes
- a second common setting is a storybook European town: pastel half-timbered houses around a cobbled square (Noobified, "In this World", Ryex)

**Scale** (my estimates by eye from the frames): a door is about 1.4 to 1.5 character heights, a single-storey eave about 2 to 2.5, a clock tower 8 to 12, a street lamp about 3. Streets are wide enough for six to eight people side by side.

**Interiors.** Built like film sets: warm cream or yellow walls, wooden plank floors, a window with a blue night or bright day behind it, a few pieces of furniture (bed, dresser, sofa, kitchen counter), ceiling lamps. Seen in frames: Blocko bedrooms and kitchen, Gneef living room.

**Number of places.** Two to five per story, revisited from new angles. In hits 49 to 83% of cuts stay in the same place; weak videos jump to a new place on almost every cut (third-party).

## The monster, or the giant thing

Seen in frames, by type:

- **The wish monster** (the owner's example): a figure three to four times a person's height and very thin, with stick-like arms and legs. Round purple head with two pointed ears, large glowing yellow eyes with black pupils, a wide white-toothed grin, a black top hat with a yellow band, a dark purple tailcoat with gold buttons and a yellow bow tie, white gloves. It bends at the waist to bring its face down to the child; the money shot is an extreme close-up where the face fills the frame. It is a smooth custom model, not block-built, standing in an ordinary bright suburb. Copies keep the silhouette and change the colours (yellow head with bowler hat and red tie).
- **Tall thin skeletal creatures** in one flat colour (gold, red, green) or with a glowing pumpkin head, arms reaching below the knees, drawn with a thin white outline in dark scenes (Ryex, Spok Stories).
- **Black block giants** with only white eyes and teeth and a coloured outline (Nib & Bolt).
- **The Tall Man**: a human-shaped figure about twice normal height in a long black coat and wide flat hat, seen far away on a hill (Rule Town).
- **Faces on things**: a photographic moon with a drawn sleeping face behind the clock tower, a bouncy castle with googly eyes, a cluster of floating white masks (inmytown, Blocko, GnarlyWords).
- **The town-sized thing**: a whole street on a creature's back, a giant clock, a wall between two halves of town (zBloxx, cannonanimates, The Town Says).

What they share: the monster is not built from the same blocks as the people, it is at least twice their height, it has glowing or pure-white eyes, and it appears in the same bright everyday town. The contrast between the innocent look and the threat is the point (seen in frames; a tracker describes the niche the same way, third-party).

## Lighting and mood

- **Day, warm** is the default: about 66% of screen time in the top 20. Mean brightness 0.42, contrast 0.22, saturation 0.54, highlights slightly warm, whites kept under about 0.85 so nothing clips (third-party measurement). My own check on 12 day frames from six channels: brightness 0.47, saturation 0.51.
- **Night, cool** is about 34%: brightness 0.19, saturation 0.69, hue around 234 degrees (blue-violet), with warm windows, lamps and string lights (third-party). My check on 7 night frames: brightness 0.18, saturation 0.63.
- **Warm interiors**: my check on 5 frames gives brightness 0.51, saturation 0.54, a cream-amber-brown range.
- **Fog and volumetric light**: light distance haze on hills is common. Sun rays appear in a few shots (Rule Town's sunrise, Blocko's forest). Heavy fog is rare. I did not find a video that is foggy throughout.
- **Special moods**: full-frame red tint for a shock (Gneef), a heavy black vignette for horror (Nib & Bolt, Rule Town), rain with a dark blue sky (Blocko, Noobified), golden hour for warm or sad beats (Spok Stories, Blocko).
- **Colour grade**: mostly none beyond the engine's own look. Rule Town is the exception with a vintage teal-and-orange grade and vignette.

## Render quality

| Property | Studio look (A) | Blender look (B) | Toy look (C) |
|---|---|---|---|
| Shadows | One sun, fairly crisp edges, full-length cast shadows on roads | Softer, with contact shadows | Soft, simple |
| Bounce light | Little; flat ambient fill | Visible soft fill and warm bounce | Flat ambient |
| Depth of field | None in most shots | Light, sometimes | None |
| Motion blur | None on characters; whip-pans are blurred in the edit | Real motion blur (creator said) | None seen |
| Glow | Neon parts glow (dials, lava, lamps) | Soft bloom on lamps | Simple glow |
| Surface detail | Real textures: wood grain, brick, asphalt speckle, fabric print | Photo textures on floors and walls | None, flat colour |
| Edges | Sharp block edges | Slightly bevelled | Strongly rounded |

Sources: seen in frames for the table; depth of field measured as absent in 82% of shots and light in 15% (third-party). A Studio author warns that depth of field makes characters blurry and is a mark of low effort (third-party).

Resolution: the top-20 reference videos were measured at 2160x3840 and 60 fps (third-party). The frames YouTube serves me are 1080x1920.

## Camera work

My own count, from storyboard strips: on the 15 videos sampled once a second, the picture changed between neighbouring frames 22 to 54 times a minute (median 36, strict threshold). The dark, slow-gliding "huss" video is the lowest. On videos sampled every two seconds, 62 to 99% of samples differ from the one before, which is the most that sampling rate can show. This counts cuts and large camera moves together and is a rough lower bound.

The detailed numbers below are a third-party frame-by-frame measurement of the 20 most-viewed Shorts (1,448 shots). They fit what I see.

- **Shot length**: median 1.4 s; a tenth are under 0.65 s, a tenth over 2.4 s; about 40 cuts a minute. A second author, on a different sample, measured medians of 1.4 to 2.6 s.
- **The camera never stops**: 0% locked-off shots. 80% of shots are a slow straight push-in toward the subject, by a median of 16.6% per shot, about 12.7% per second. 12% pull out.
- **No easing**: the move has the same speed at the start and the end of the shot, and the cut lands while the camera is still moving.
- **Roll**: about one shot in three tilts sideways 2 to 5 degrees, slowly (about 3.3 degrees per second). Strongly tilted frames are visible in my stills (PurpleHat, Ryex).
- **Other moves**: tilt in 36% of shots (mostly upward), pan in 29%, whip-pan in about 9%, walking in front of or beside a character about 10%, orbit, crane and first-person 2 to 4% each. Shake only on impacts.
- **Shot sizes**: medium 25%, wide 15%, close-up 10%, full body 9%, medium close 8%, inserts of objects 10% (a clock, a sign, a newspaper), extreme close-up 3%.
- **Angle**: eye level 58%, low 17%, high 11%. Low angles looking up at a tall thing and high angles looking down on a small person are both in my frames.
- **Lens**: normal in 77% of shots, wide in 21%, never telephoto. As a field of view: about 70 degrees vertical by default, 80 to 90 for wide and ground-level shots, 45 to 55 for faces. A second author prefers 30 to 45 for faces and a "player camera" above head height looking down. The two disagree on close-ups; both avoid long lenses for the town.
- **Opening**: the first frame is already mid-move (a blurred whip that settles in 3 to 5 frames) with the first caption word on screen at frame 0. First hard cut at 1.5 to 2.0 s.
- **Transitions**: hard cuts only. A short white flash for a big turn. No dissolves, no fades to black, no slow motion.

## Format, aspect ratio, length

- Vertical 9:16 in every video I looked at (seen in frames). No horizontal versions except compilations, which place several vertical clips side by side.
- Length: 21 to 173 s in my sample; the big hits are 43 to 173 s and Blocko's are 122 to 135 s (seen on the page). A second source gives 56 to 180 s with a median near 100 s (third-party).
- Narration speed: 3.5 to 4.7 words a second, with no pause over 0.8 s (third-party; I could not hear audio).

## Captions, on-screen text, logos

There are two caption styles (seen in frames):

**Style 1, one word at a time** (Blocko, Noobified, cannonanimates' later videos, the "huss" videos):
- one word, lowercase as spoken, centred, about 68 to 70% down the frame; in my Blocko frames the word sits at 70%
- white fill, black outline of about 6 to 8 pixels at 1080 wide, soft dark shadow below
- a heavy rounded sans-serif; by eye Blocko's is Montserrat ExtraBold or very close. The measured description is "Open Sans ExtraBold (alt Nunito Black / Montserrat ExtraBold)" (third-party)
- small: letter x-height about 2.6% of frame height
- no animation, no colour, no emoji

**Style 2, one to three words with a highlighted key word** (Ryex, Spok Stories, "In this World", Gneef, Rule Town, Gelo Stories, PurpleHat, The Town Says):
- often uppercase or italic; the stressed word in yellow, sometimes red for danger or blue
- a bit larger, between 62 and 78% down the frame; Cuby Bro puts it near the top instead
- some pop or blur in on each word (two of my frames caught a caption mid-blur)

**Other text in the picture:**
- comic stickers on a word: "EEEY!", "ZZZ", a question mark, speed lines, a speech bubble (seen in frames)
- signs and props carry story text inside the 3D world

**Logos and watermarks:** Blocko has none. GnarlyWords has a small white "gnarlywords" at the right edge about 81% down. Cuby Bro ends with a "SUBSCRIBE" sign held by the hero inside the scene. No platform or tool watermarks seen in the originals.

## Animation quality

- **Walking and running**: stiff, whole-limb swings from the shoulder and hip, because the body has no elbows or knees. Arms are often held out from the body or raised straight up to cheer (seen in frames). Measured: 38% of shots have sustained walking or running, 44% a short burst of movement, 18% a still character (third-party).
- **Acting**: pose to pose. Arms up, arms out in shock, pointing, a hand on a shoulder, lying flat on the ground, leaning the whole body. Reactions are sold by a face swap plus a camera push at the same moment (seen in frames; third-party describes it as "crash push-ins ... often with a face swap on the same beat").
- **Faces**: change by swapping the picture. They do not move.
- **Lip sync**: none in the hits (third-party; consistent with stills).
- **Physics**: none visible. No cloth, no hair movement, no ragdolls. Falls and collapses are posed.
- **Effects**: confetti, rain, fire, embers, sparkles, fireflies, glowing outlines, speed streaks, a body turning white and see-through (seen in frames).
- **Crowds**: copies of a few characters, same pose, switched between a few states (third-party; consistent with frames).

Overall this is limited animation. The motion on screen comes mostly from the camera and the cutting, not from the characters. That matters for us: a renderer does not need complex character animation to match the hits.

## Essential and decoration

**Essential (remove one and it stops reading as this format):**
1. The six-block body with a big flat face that swaps expression.
2. One-word (or one-to-three-word) bold white outlined captions, synced to a narrator, around 69% down.
3. A camera that is always pushing in, and a cut about every 1.4 seconds, on the spoken word.
4. A recognisable everyday town with real surface texture and people in it.
5. The rule made visible on the characters or the street.
6. Vertical 9:16, a complete story of roughly one to three minutes.
7. One hero with a signature colour and item.
8. For monster stories: one tall, thin, non-block creature with glowing eyes, in the same bright town.

**Decoration (varies by channel, safe to leave out or offer as options):**
- comic stickers and speed lines
- sideways camera roll, whip-pans, white flashes
- vignette and colour grade
- haze, sun rays, bloom
- rain, confetti, sparkles
- yellow key-word highlighting
- watermark
- 60 fps and 4K
- depth of field and motion blur

**What I would not copy:** Roblox's own body mesh, classic face drawings, catalog clothing pictures or its name and logo. The hits use them because they are filmed inside Roblox. One tutorial author's skill says to draw your own faces and never to use another creator's; the other marks itself as not affiliated with Roblox (both seen on the page). A look-alike built from our own blocks, faces and clothes is the safe route, and it is already what look C channels do.

## Style sheet for a renderer

Targets are the measured hit values unless marked "my estimate".

**Canvas**
- 1080 x 1920, 9:16. 30 fps is enough for all three platforms; 60 fps matches the top hits.
- Length 60 to 150 s.

**Character**
- Six rigid boxes: torso 2 x 2 x 1, arms and legs 1 x 2 x 1, head a rounded cylinder 1.25 x 1.25, no neck. Height about 5.25 units. Children at 0.6 to 0.75 scale.
- Edge bevel small (about 3 to 5% of a limb's width). Large rounding gives the toy look.
- Joints at shoulders, hips and neck only.
- Face: a flat texture on the front of the head, features inside the middle 70%, eyes at about 40 to 45% of head height, mouth at about 62 to 68%, thick black line. A set of 25 to 30 expressions per style, swapped on cuts and key words. No lip sync.
- Clothes: printed or woven texture on the boxes, one or two colours, one role item on the head. Hair as a chunky mesh cap.
- Hero: one saturated signature colour different from the place's colour.

**World**
- Suburb kit: clapboard and brick houses with white trim and pitched roofs, porch, picket fence, shop row with awnings, clock tower, town hall, school, bus stop, lamps, benches, mailboxes, trees, hills.
- Materials with visible texture: wood grain, brick, asphalt speckle, plaster, fabric.
- Scale (my estimate): door 1.45 character heights, single-storey eave 2 to 2.5, lamp 3, tower 8 to 12.
- Two to five places per story. Every place has 3 to 8 background people doing something; crowd shots clone up to about 20.
- Signs, clocks and papers with readable text.

**Monster**
- 2 to 4 character heights, limb thickness about a quarter of a character's limb, smooth surfaces rather than boxes.
- Emissive eyes (yellow or white). In dark scenes add a thin light outline around the body.
- One or two costume items (top hat, coat).

**Palette** (sampled from frames with a palette tool; my measurement)
- Day: sky blues `#4062b1` to `#6e97c3`, deep sky `#263767`, lawn greens `#506e4c` and `#373c22`, warm walls `#c4bdaf` and `#e5e0c6`, wood and brick `#8b5847` and `#a59567`.
- Night: `#02030b`, `#0c1129`, `#16274c`, `#4c5884`, `#8089c0`, with warm lights `#a28c4e` and `#c1be87`.
- Warm interior: `#e5d1b3`, `#d5ba7f`, `#cf974f`, `#96774f`, `#73432c`, with a night window `#23345e`.
- Signal colours seen across channels: dial red, switch green, lava orange, sticky-note yellow, monster purple.

**Light**
- Day: one sun high and three-quarters to the side, crisp shadows with a slightly soft edge, cool sky fill, light distance haze. Targets: brightness 0.42, contrast 0.22, saturation 0.54, whites under 0.85, highlights slightly warm.
- Night: blue-violet moonlight around hue 234, low fill, warm windows and lamps as the visible light sources, a soft fill near the camera so faces stay readable. Targets: brightness 0.19, saturation 0.69.
- Interior: warm amber top light, cream walls, glow on lamps.
- One mood per place; change only on a story turn.
- Off by default: depth of field, strong fog, heavy bloom.

**Lens and camera**
- Vertical field of view 70 degrees by default; 80 to 90 for wide and ground shots; 45 to 55 for faces.
- Height: eye level 58% of shots, low 17%, high 11%.
- Every shot moves. Default: straight push-in of 10 to 25% over the shot (median 16.6%), constant speed, two keyframes.
- One shot in three adds a slow roll of 2 to 5 degrees.
- About 9% whip-pans, about 10% leading a walker from knee or waist height, rare orbit or crane.
- Big push (40% or more in under half a second) only on a shock, together with a face swap.
- Shot length: median 1.4 s, most between 0.8 and 2.0 s, maximum about 3.4 s. About 40 cuts a minute. Cut on a narration word.
- Shot size mix: medium 25%, wide 15%, close 10%, full 9%, medium close 8%, inserts 10%.
- Opening: start mid-move on a big, centred, readable character with the rule visible; first caption word on frame 0; first cut at 1.5 to 2 s.
- Hard cuts only; a white flash for a big turn.

**Captions**
- Default: one word, lowercase, white, black outline 6 to 8 px at 1080 wide, soft shadow 6 to 10 px down, centred at 68 to 70% of frame height, x-height about 2.6% of frame height, heavy rounded sans-serif (Montserrat ExtraBold or Open Sans ExtraBold; one published skill ships DM Sans SemiBold). No animation.
- Option: one to three words, uppercase, stressed word yellow (red for danger).
- Keep faces out of the caption band.

**Motion**
- Walk: whole-limb swing; a step every 16 to 18 frames at 60 fps when walking and every 7 to 12 when running (measured in hits; one Blender author uses a slower 21 to 29 for his own builds).
- Acting: one to three held poses per sentence with a small drift; reactions start 6 to 8 frames after the event, head first.
- Extras loop a place-appropriate action, out of sync with each other.
- Effects one at a time: confetti, rain, fire, sparkles, speed lines, glow outline.

## What I could not establish

- I did not see the original TikTok by the creator named as the source of the "huss" meme. What I describe as its look comes from YouTube uploads of that story by other channels.
- I did not find the original uploads behind the owner's two example titles, only copies and one re-upload.
- Anything that needs motion or sound (lip sync, easing, walk timing, narration pace) rests on third-party measurements. They are detailed and consistent with my stills, but they come from tutorial authors who also sell or promote their own tools.
- That the corner widget is Roblox Studio's axis indicator is my reading of four frames. No creator of those channels states their tool; Blocko's channel page only says every video is "made in-house".

## Sources

Videos: linked in the table above.

Channel and search pages (YouTube page data, 2026-12-07):
- https://www.youtube.com/@blockotown/shorts
- https://www.youtube.com/@TheTownSays/shorts

Measurements and method (third-party, tutorial authors):
- https://github.com/Stupi9/snx-style-skills (file `snx-style/reference/style_measurements.json`, and the two SKILL.md files): measurements of the 20 most-viewed Shorts
- https://github.com/laSenu/roblox-in-this-town (files under `references/`: `viral_patterns.md`, `styles.md`, `world_and_light.md`, `characters_and_faces.md`, `animation_and_effects.md`): hits against weak videos
- https://www.youtube.com/watch?v=UGnDQQ16iyc ("How to Make Roblox Animations Using Claude in Blender", description)
- https://www.youtube.com/watch?v=gXJih8qqosw ("... with Claude + Blender", description)
- https://www.youtube.com/watch?v=U62htHO08QI ("How to Make ACTUALLY Viral Roblox Shorts", description)
- https://www.youtube.com/watch?v=uIqUz_-RrlQ and https://www.youtube.com/watch?v=QrpUzm-uf9o (descriptions)
- https://videohighlight.com/v/qGhhl_mp5Pk (summary of a Studio tutorial)

Trend background (third-party):
- https://virlo.ai/agents/roblox-storytelling-cg2spb (video counts, top creators, hooks; updated 2026-12-03)
- https://renoise.ai/features/in-this-town-ai (origin of the meme, tools in use)
- https://oakgen.ai/blog/huss-huss-huss-meme-explained (date and view count of the original clip)
- https://knowyourmeme.com/memes/huss-huss-huss-in-this-town-everybody-goes-out-partying-except-me (could not be opened; cited by the two pages above)
