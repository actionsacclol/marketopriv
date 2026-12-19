# Camera angles and staging: research and ranked fix plan (2026-12-14)

What this covers: the camera and where people stand in the town, flat (2.5D) and reddit2d looks. All three use `src/render/presets/town.ts` (staging and camera choice) and `src/render/town3d.ts` (the renderer).

Inputs:
- frame-by-frame reviews of 7 of our videos;
- three web research reports (vertical framing, cinematography rules, staging);
- a read-only code audit.

No code was changed. This file is the only file written.

How to read the evidence: frame sheets are in `C:/Users/Krypt/AppData/Local/Temp/claude/s/683606891298/scratchpad/camres`. `vN_MM.png` is video N, sheet MM. Each sheet has 12 tiles, 6 on top and 6 below, numbered t0 to t11 and taken 1.5 s apart. Tile k of sheet MM is at (MM-1)*18 + k*1.5 seconds. Videos: v1 = flat (Ise shrine), v2 = reddit2d (theater baby), v3/v4/v5 = town (lantern forest, balloon world, the "eyes front" creature), v6 = flat classroom (hamster), v7 = reddit2d everyday sets (store, diner, couch, car, cinema).

---

## 1. The short version

The camera does not look at its own picture. Each shot comes from fixed distances, heights and random angles (`camOf`, town.ts:1124-1496), and nothing checks where the people end up on screen. In a 9:16 frame that is only about 32 degrees wide, this one gap explains most of what is wrong:
- people cut in half at the edges;
- half the frame empty floor;
- faces under the caption or under the big title word;
- a shirt or the back of a head filling the frame;
- the thing the sentence names missing from the shot.

The renderer already works out where every head lands on screen after it draws (`headAt`, town3d.ts:4335-4351, returned as `out.heads`). Nothing uses that to place the camera or the text.

The second cause is that shots are picked one row at a time, with no memory of the scene:
- the camera side, the orbit and the over-the-shoulder side are hashes of the row number;
- so people swap screen sides between cuts;
- the same close-up or wide comes back again and again;
- every video gets the same camera pattern.

The third cause is staging. People stand side by side facing the lens, which is the one layout a tall frame cannot show well.

Fixes ranked by impact for the work (details in section 4):

| # | Fix | Effort |
|---|-----|--------|
| 1 | Title words, the Reddit card and number tags go around faces, not on them | Small |
| 2 | Over-the-shoulder and held-item shots: no more shirt-filled or back-of-head frames, no line crossing | Small |
| 3 | A framing solver: fit what matters into the 9:16 frame (fully in or fully out, eyes on the upper third, no face in the caption band) | Medium |
| 4 | Shot sizes set by how much of the frame the person fills, not by metres, with a lower camera (2.5D numbers need the user's OK) | Small to medium |
| 5 | One camera side per scene (180-degree rule) plus a short shot memory (30-degree rule, no repeated identical framings) | Small to medium |
| 6 | Dialogue staging: turned toward each other, staggered in depth, and the camera on whoever talks | Small to medium |
| 7 | The shot shows what the sentence names: held props, signs, landmarks, exits; no empty frames | Medium |
| 8 | Nothing between the camera and the subject: trees and walls, plus the armIn focus bug | Medium |

Also worth doing: the opening shot (9), seats by default in sit-down places (10), time of day held through a scene (11), and small cleanups (12).

Step 0, before any of it: a camera check that measures every row (section 4, step 0). The user said "I know it's hard to diagnose". This makes it measurable.

---

## 2. What I checked myself

I opened 12 of the 35 sheets: v1_01, v1_02, v2_01, v2_03, v3_02, v4_01, v4_04, v4_07, v5_01, v5_02, v5_04, v6_02, v7_01. I looked at the cited tiles for every top problem.

| Problem | Confirmed on | Result |
|---|---|---|
| Two-shots cut people at the edges | v2_01 t6 (purple cut at the right), v2_03 t4 ("grabbed": the two 3 m apart at both edges), v7_01 t2 (cashier half a face), v7_01 t9 (waiter cut at the left), v5_01 t0 (first frame, kid half out at the right), v4_04 t11, v4_07 t4 | Confirmed, recurring |
| Title word or card on heads | v2_01 t0 (card over both heads), t8 (WAAAH on the forehead), t9-t10 (1 HOUR on the head), v1_01 t3-t4 (1,300 YEARS), v1_02 t7 (20 YEARS LATER across the face), v2_03 t8 (PEE BREAK), v6_02 t1-t2, t7-t9 (2 YEARS, PASS, 2ND TIME), v5_02 t3-t4 (61 YEARS, face also blown out) | Confirmed, every title beat with a person in a mid or close |
| Half the frame empty floor or road | v1_01 t2, v1_02 t1-t2, v2_01 t3-t5, v4_01 t2-t3, v5_01 t2-t3 and t5-t7 (asphalt in the bottom half) | Confirmed, recurring in all looks |
| Face pushed down under the caption | v4_01 t4 ("smallest"), v4_04 t2 ("up"), v3_02 t10 ("again") | Confirmed |
| Shirt or back of a head fills the frame | v5_01 t8 ("long", all red shirt), v5_04 t4 ("slack"), v5_04 t2 ("saw", blue-cap kid's black hair band reads as a mask), v5_02 t1 ("a", orange shoulder), v5_02 t9 ("she", girl's back), v4_07 t3 ("mr", his head covers gran's face), v2_01 t1 (green back in the hook), v1_02 t4 (flat back of a head as a black disc), v6_02 t5 (flat torso crop) | Confirmed |
| People swap sides between cuts | v1_02 t1 to t4 (pair flips on the over shot); v7_01 t2 to t3 (customer jumps behind the counter onto the staff side) | Confirmed |
| Empty or mismatched shots | v2_03 t2 ("out": empty doorway), t5 ("left": empty seats), v3_02 t4 and t11 (empty forest), v1_01 t5 (sign cut to "ERY 20 EARS", head in front of it) | Confirmed |
| Hook is a far aerial | v4_01 t0-t1 (crowd a speck), v1_01 t0-t1 (shrine small, grey cones and a giant grey cylinder dominate the sky) | Confirmed |
| Same crowd wide repeated | v5_01 t2, t3, t5, t6, t7 (5 near-identical frames in the first 10 s) | Confirmed |
| Trees cover the subject | v3_02 t3 ("lanterns": dark canopy wedge over 2/3), t8, v5_04 t8 ("off": a tree trunk) | Confirmed |
| Nobody sits in the theater | v2_01, v2_03 (all standing on the red floor, seats behind) | Confirmed |
| Line-ups facing the lens | v1_01 t8-t9 (carpenters), v1_02 t1-t2, v2_03 t11, v7_01 t2 | Confirmed |
| Repeated identical frontal close-ups | v5_04 t1 and t3 (Tad), v6_02 t0, t2, t9, t10 (the boy) | Confirmed |
| Caption pushed down and clipped | v4_04 t1 ("gran's" cut off at the bottom edge) | Confirmed |
| Time of day jumps in a scene | v5_02 t5-t11 (white snowy day right after sunset street shots) | Confirmed visually; the cause in code is NOT checked |
| Plank inside the head | v1_01 t7 | Confirmed |

Taken from the reviewers but not opened by me:
- v6 Dutch tilt with a blank ceiling (v6_01 t10, v6_03 t9, v6_05 t9);
- v6 floating sit pads (I saw the pads in v6_02 t3, not the rest);
- v7 seated cinema people hovering (v7_02 t10-t11);
- v6 point gestures aimed at empty space;
- v6 "POST" storefront for the sandwich shop;
- the creature lighting at v5_05/v5_06.

These are listed as reported, not verified.

---

## 3. Root causes, tied to code

I read every line cited here myself, except where it says "not checked".

**C1. No framing check: the camera never looks at its own picture.**
- Every shot case in `camOf` (town.ts:1170-1347) sets `at`, `dist`, `camY`, `fov` and `fy` from constants.
- `fy` is the screen height where the aim point lands (`setViewOffset`, town3d.ts:4257: fy 0.46 puts `at` 46% down the frame). Each case aims at a different body part, so eye height jumps from cut to cut.
- three.js `fov` is the vertical angle, and the camera is 9:16 (town3d.ts:881). A 54-degree fov is only about 32 degrees across, and 44 degrees is about 26 across.
- What this means in practice:
  - **Blocky mid with two people** (town.ts:1339-1346): aims 70/30 between them from 4.4 m. Half the frame width at the subject is about 1.26 m, and the second person stands about 1.26 m off the aim line, so they land exactly on the edge. With three people, the third is off screen.
  - **Flat mid** (dist 4.4 x 1.7, about 7.5 m, fov 54): about 7.6 m of height is visible, so a 1.86 m person fills about 24% of it. The aim point sits at 0.46 and the feet land near 0.6. The bottom 40% is floor, and the caption at 0.69 sits on that floor.
  - **Full shot** (town.ts:1242-1250): camera 2.9 m up, aimed at 1.0 m, looking down onto the ground.
  - **Wide shot** (town.ts:1263-1269): camera 4.1 m up, 12.5 m back. Most of the bottom half of a tall frame is road.
  - **Balloon look-up** (town.ts:1208-1213): aims 1 m above the head, so the face drops to the bottom and lands on the caption.
- No minimum size for a person on screen, and nothing keeps anyone out of the caption band, the title band or the edges.

**C2. Text overlays have fixed screen positions and never look at where the faces are.**
- `bigWord(... 520 ...)` (town.ts:2131 and 2234; blox.ts:275, up to 210 px tall) is centred at 27% of the height. That is head height in mid and close shots.
- The Reddit card is centred at y 700 (town.ts:2228) and covers the people in the hook.
- `out.heads` is available at that point and is already used for bubbles and marks (town.ts:2192-2206). The title word and the card just don't use it.

**C3. Over-the-shoulder geometry.**
- **Line crossing:** the side is `i % 2 ? 1 : -1` (town.ts:1292). For the usual pair (the second person to the right), side +1 puts the camera behind the line between them, the opposite side from every other shot. So on odd rows, left and right flip. I checked the arithmetic, and v1_02 t1 to t4 shows it.
- **Near head too big:** for blocky people the camera is 2.2 behind and only 0.8 to the side, at head height plus 0.42 (town.ts:1294-1296). The near head sits almost on the line to the far face.
- **Partner not turned:** only the near person is turned (town.ts:958-962). The far person keeps a yaw meant for the front camera, so they are often in profile.
- **Held items, blocky people:** the held-item branch puts the camera 1.5 in front and 0.5 to the side, aimed at the hands (town.ts:1218). That is the all-shirt frame. The same bug was already fixed for 2.5D and for balloons (comments at town.ts:1209 and 1216), but not here.

**C4. No scene memory: every row picks alone, from hashes of the row number.**
- Orbit side and size (town.ts:1169), push (1485), roll (1493-1494), thing side (1200), over side (1292) and aerial side (1253) all hash `i` with no per-story salt. Only the shot pool pick uses `salt` (188).
- So:
  - there is no fixed camera side per scene;
  - two shots of the same person can land less than 30 degrees apart at the same size, which reads as a jump cut;
  - row 3 of every video moves the same way.
- The face-side rule exists, but only for close-ups and paired moves (town.ts:1452).
- The cutaway rule fires only after 4 near shots in a row (town.ts:205). Nothing limits repeated wides.

**C5. Staging is side by side, facing the lens, and the camera always frames person 0.**
- `spots()` (town.ts:287-299):
  - a pair stands 1.8 apart with only 0.25 of depth stagger, at yaw 26 and -34 (frontal);
  - a lone person's yaw flips by row parity, so it twitches 18 degrees on every cut.
- `standing()` finds who is talking (town.ts:873) but uses it only to turn heads. `camOf` always frames `st.actors[0]` (town.ts:1131, 1138).

**C6. The sentence's object is not a framing target.**
- Landmarks are framed only in wide and aerial shots (town.ts:1427).
- The `thing` shot targets only `st.objects` (town.ts:1199), so a held baby, plank or phone is never a subject.
- A row with nobody on the set falls back to the first object or the place itself (town.ts:1137-1138). That is where the empty doorways and empty seats come from.

**C7. Occlusion handling slides the camera in instead of moving it aside.**
- `armIn` (town3d.ts:3731-3745) pulls the camera along the line to the subject until nothing solid is in between, and keeps the fov. A wide shot turns into a chest crop.
- `solidsIn` skips instanced meshes and anything wider than 30 units (town3d.ts:3717, 3724). Batched trees probably never count as blockers, which fits the forest frames. This is likely, not proven.
- Focus bug: depth-of-field focus is computed from `f.cam.pos` (town3d.ts:3670), before `armIn` moves the camera (4253). After a pull-in, the focus plane sits behind the subject.

**C8. Openers.**
- A showpiece world's first row is always `aerial` (town.ts:170): 24 up and 48 back, whatever the size of the world (1255).
- Every other video opens on `mid` (171), which can be a side-by-side two-shot or come out as an over shot after splits.

**C9. Text effects move with the picture.**
- `applyView` (zoom or shake from `fxView`) is applied at town.ts:2127, and the captions are drawn before `ctx.restore()` (2133-2237).
- A 1.85x zoom effect (fx.ts:29) carries the caption off the bottom (v4_04 t1).

---

## 4. Ranked fixes

### Step 0 (do first): a camera check that measures every row

- **Problem:** "hard to diagnose" means nobody can see the problems without watching every frame.
- **Fix:** after `renderTown`, log one line per row from `out.heads` and the camera:
  - face box (x, y, top, r);
  - lead person's height as a share of the frame;
  - shot, orbit and distance.
- Then flag:
  - (a) a face inside the title band (0.20-0.34 H) on a title row, or inside the caption band (0.62-0.76 H);
  - (b) a head with its centre inside 0.08 W of a side edge, or cut by the top;
  - (c) the lead under 18% of the frame height in a non-establishing shot;
  - (d) two people's left-right order flipping since the last row at the same place;
  - (e) the same subject at the same size class and within 30 degrees of orbit as the last row;
  - (f) no head on screen, with no creature, landmark or insert either.
- Print a per-video score in the preview and in render logs, and run it on the 7 test videos before and after each fix below.
- **Effort:** small (about 60 lines, all the data exists). **Risk:** none. It changes no picture.

### 1. Text goes around faces (title word, Reddit card, number tags)

- **What the viewer sees:**
  - "1,300 YEARS", "2 YEARS", "PASS", "61 YEARS", "WAAAH" and "PEE BREAK" printed across foreheads and eyes;
  - the Reddit card covering the only two people in the first second.
- **Evidence:** v1_01 t3-t4, v1_02 t7, v2_01 t0 and t8-t10, v2_03 t8, v5_02 t3-t4, v6_02 t1-t2 and t7-t9. Every title beat with a person in a mid or close.
- **Cause:** C2. Fixed y 520 for the word (town.ts:2131, 2234) and 700 for the card (2228).
- **Fix:**
  1. In `draw()`, after the render, collect the face boxes of on-screen heads (`head.top` down to `head.y + 1.2*head.r`, for heads with x between 0.06 and 0.94). Pass a chosen y to `bigWord`:
     - keep 520 if it clears every face box by at least 30 px;
     - otherwise, above the highest head top if that leaves the word centre at or below about 300 px (under the top UI, which is about 270 px on Reels and TikTok);
     - otherwise, below the lowest chin if the word stays above about 0.58 H (over the caption at 0.69 H);
     - otherwise, the larger empty band, and a smaller font (the `fit` max can drop from 156 to about 110).
  2. Give `camOf` a `title` flag for rows with `b.a` (and for card rows). It adds headroom so the top of the head sits at about 0.36 H or lower. That is the framing in the good v1_01 t10-t11 "62ND" shots, where the word sits clear above the heads.
  3. On Reddit card rows, have the camera put the heads below the card (head tops at about 0.5 H or lower; full or wide shot, never over or close). Or move the card up into the empty band using the same face boxes.
  4. `overHead` (town.ts:1500-1516) already follows the head. Clamp it so it never covers another person's face box either.
- **Effort:** small. **Risk:** low. Text moves around per row, so keep the move smooth over a row (pick y once per row, not per frame).

### 2. Over-the-shoulder and held-item shots: no more shirt frames, back-of-head frames or line crossing

- **What the viewer sees:**
  - a frame that is all red shirt;
  - the back of a head with a black hair band that reads as a mask;
  - the far face hidden behind the near head;
  - on the next cut, the two people swapped sides.
- **Evidence:** v5_01 t8, v5_04 t2 and t4, v5_02 t1 and t9, v4_07 t3, v1_02 t1 to t4, v2_01 t1, v6_02 t5.
- **Cause:** C3 (town.ts:1292-1296, 1218, 958-962).
- **Fix:**
  - **Side:** always put the over camera on the scene's camera side of the line between the two people (the +z side, the side every other shot uses). In code: pick `side` so that `pos.z > line z` at the near person, not `i % 2`.
  - **Distances:** blocky people go to about 3.2-3.5 back and 1.3-1.5 to the side, at shoulder height (about `hh - 0.1`). Then the near person is a cheek and shoulder strip at the frame edge, and the far face takes about two thirds of the frame (He et al. 1996, Morphic vertical OTS).
  - **Check:** project both heads. If the near head's screen box overlaps the far face, step further to the side, then back. If it still overlaps, use a clean single.
  - **Partner:** turn the far person toward the near one, cheated about 20 degrees toward the lens (`yaw = angle to the near person * 0.8`). Apply the near person's turn from the shot actually used (`shotRow.shot`), not `row.shot`. Split rows currently leave the near person turned 90 degrees in a mid.
  - **2.5D:** a flat person from behind is a blank disc. In flat, use over only as a "dirty single": the near shoulder at most 15-20% of the width at the frame edge. Otherwise use a clean single of the listener.
  - **First rows:** never use over, or any back-facing framing, in rows 0-1, the first 3 seconds.
  - **Held item, blocky people** (town.ts:1218): use the same numbers as 2.5D, scaled: about 3.0 back, 1.0 to the side, aimed between the hands and the face (about `hh - 0.45`).
- **Effort:** small (number and sign changes plus one overlap test). **Risk:** low. Over shots get a bit wider.

### 3. A framing solver: fit what matters into the 9:16 frame

- **What the viewer sees:**
  - half-people at the edges;
  - a face under the caption;
  - a torso with no head;
  - a creature with only its legs in shot;
  - a centre of empty floor between two people at the edges.
- **Evidence:** the two-shot, edge-cut, face-under-caption and torso-crop rows in section 2. v6 sheets 01 t3-t5 and 04 t9 from the reviewers.
- **Cause:** C1.
- **Fix:** one function, `frame(cam, mustSee, rules)`, run at the end of `camOf` (before the push-in), for every shot except `top`, `aerial`, inserts and calls.
  1. **Must-see points:**
     - the lead (the talker, see fix 6): head top (`hh + 0.12`), eyes (`hh - 0.06`) and the size cut line (feet for full; knees for mid in 2.5D, waist for blocky mid; chest for close);
     - every other on-set person's head box;
     - the named prop or landmark corners (fix 7);
     - the creature's head when it is in the row.
  2. **Projection:** project them with the same math the renderer uses: three.js lookAt, the vertical fov, aspect 9/16, and the `fy` view offset. The head projection at town3d.ts:4335-4351 is the reference. Positions are known before rendering, so no extra render is needed.
  3. **Fit by distance** (Cinemachine GroupComposer style): with `tanH = tan(fov/2) * 9/16`, distance = max over points of (|x| / (tanH * 0.84) - z). That keeps everyone inside 8-92% of the width. The shot's base distance becomes a minimum, not a fixed value.
  4. **Fully in or fully out:** if a second person would straddle an edge, try in order:
     - (a) include them, if the lead stays at least 20% of the frame height;
     - (b) swing the orbit up to 40 degrees, or push in, until they are fully out;
     - (c) change the shot to a single on the lead.
     Never leave half a person (H&B layout notes; vertical drama guides).
  5. **Vertical placement:** solve `fy` so the lead's eyes sit at 0.33-0.38 H (upper third, Clayton 2019). That gives 0.44 H on title rows (see fix 1). Then check that no face lands inside 0.60-0.76 H (the caption) and that the feet or cut line sit at or above about 0.86 H.
  6. **Lead room:** shift the aim sideways by 0.10-0.15 of the width away from the side the lead faces or walks toward (rule of fifths for narrow frames).
  7. **Run it again after the push-in end point** (`through = 1`), so the drift never pushes anyone over an edge (v4_04 t11, v4_07 t4).
- **Effort:** medium (about 150-250 lines plus tuning). **Risk:** medium. Every shot changes. Re-render the 7 test videos, compare sheets and step-0 scores, and keep a field switch so the old camera can come back per reel.

### 4. Shot sizes set by frame share, with a lower camera

- **What the viewer sees:**
  - people small in the upper middle, the bottom 35-50% empty floor or road, and the caption floating on it;
  - "close" in 2.5D that is really a full figure.
- **Evidence:** v1_01 t2, v1_02 t1-t2, v2_01 t3-t5, v4_01 t2-t3, v5_01 t2-t7; about 30 tiles in v4 and 15 in v5 per the reviewers.
- **Cause:** C1. Fixed metres and a camera above head height looking down (town.ts:1242-1269, 1336-1346).
- **Fix:** set each shot by how much of the frame height the lead fills. Distance = visible height / (2 * tan(fov/2)).

  | Shot | Lead fills | Notes |
  |---|---|---|
  | Wide | 12-25% | Feet at about 0.70 H, foreground set dressing (fence, cart, balloons) along the bottom instead of plain ground |
  | Full | 40-55% | Head to feet; feet at about 0.75-0.82 H, so the caption lands on the legs, not on floor or face |
  | Mid | Knees or waist up | Eyes at 0.33-0.38 H |
  | Close | Head and chest | Eyes at about 0.33 H; Clayton: a 9:16 "close-up" should run to the chest, not a face filling the frame |

  - **Camera height:**
    - mid and close: chest to eye height (`camY` about hh-0.3 to hh);
    - full: 1.4-1.8;
    - street wides: low and angled down the pavement, so the line of people recedes diagonally (Clayton: shoot off-perpendicular to show width), instead of from the middle of the road.
  - **The user's earlier request:** on 2026-12-14 the user asked twice for 2.5D to be "further back" / "a little more zoomed out", which gave today's numbers (close 4.2, mid x1.7, full 7.4+, town.ts:177-178 and 1227-1245). The frames show that "further back" was carried out as "smaller in the frame with floor underneath", and that is what the reviewers flag.
    - The proposal keeps the whole person in their world, which is what the user asked for and what Segment Zero and Coded Shorts do. It gets the space from the set behind the person, not from floor in front.
    - The flat full shot at 40-55% is still head to toe. It is tighter than today's 24%, though, so show the user a before/after of the same video before shipping the 2.5D numbers.
    - Blocky town has no such request and can change straight away.
  - **Last shot:** keep the reel's last shot near (mid or close), not a wide.
- **Effort:** small for the numbers; medium together with fix 3, which makes them hold. **Risk:** medium for 2.5D (user taste). Low for town.

### 5. One camera side per scene, and a short shot memory

- **What the viewer sees:**
  - pairs swap screen sides (the customer behind the counter);
  - the same frontal close of the same face, the same size, again and again;
  - the same crowd wide 5 times in the hook.
- **Evidence:** v1_02 t1 to t4, v7_01 t2 to t3, v4_03 t7 to t11 (reviewer), v5_01 t2-t7, v5_04 t1 and t3, v6_02 t0, t2, t9, t10, v2 purple close-ups (reviewer: v2_01 t9-t10, v2_02 t0 and t5, v2_03 t10).
- **Cause:** C4 (town.ts:1169, 1200, 1253, 1292, 1452, 1485, 1493).
- **Fix:**
  - **Scene line:** for a run of rows at the same place, compute it once: the line from the lead to the second person, or the counter or table, or the walk direction for a walker. Every camera stays on its +z side (Galvane 2015: penalise any cut where two people swap left-right order). Lock "customer side" and "staff side" of counters and tables in `standing()` for the whole scene.
  - **Orbit:** keep the sign per scene. Pick the size so that two consecutive shots of the same subject differ by 30 degrees or more, or by one full size class (30-degree rule; He et al.: every cut changes size, angle or head count). Allow crossing the line only on a neutral shot (top, aerial, straight-on wide) or after an exit.
  - **Memory:** keep the last 6 rows of (shot, subject, orbit bucket). Penalise an exact repeat. At most 2 crowd wides in a row, then force another size or axis (a low shot down the line, a push-in on the creature for "closer", one face in the line). When a wide must come back, change the side, height or lens, or make it a deliberate callback with a push-in.
  - **Salt:** add the story `salt` to every `hash()` in `camOf`, so videos stop sharing one camera pattern.
  - **Roll:** make it opt-in (`row.roll`) or limit it to fear moods. Today 30% of rows tilt at random (town.ts:1493).
  - **Lone person:** stop the parity twitch on the single-person yaw (town.ts:288).
- **Effort:** small to medium. **Risk:** low. Salt re-rolls cameras for any reel rendered again, so re-render saved previews if needed.

### 6. Dialogue staging: toward each other, in depth, and the camera on the talker

- **What the viewer sees:**
  - two people side by side looking at the lens like a class photo;
  - lines said to the viewer;
  - a close-up of the listener while the speaker's bubble hangs on the edge.
- **Evidence:** v1_01 t8-t9, v1_02 t1-t2, v2_03 t11, v7_01 t2; reviewers also cite v4 01 t7, 03 t7, v5 01 t11, v6 01 t9.
- **Cause:** C5 (town.ts:287-299, 873, 1131-1138).
- **Fix:**
  - **Pair layout, depth not width:**
    - near person at about (-0.55, +0.55), far person at about (+0.6, -0.75);
    - gap 1.0-1.4 for friends, 1.8-2.4 for strangers or conflict (Hall's proxemics, converted to engine units).
  - **Facing:** each turns 30-45 degrees toward the other (cheat out; Kendon's L arrangement), offset by 5-15 degrees so they don't mirror. Never profile dialogue (H&B layout notes). Keep about 20 degrees for lines said to the viewer.
  - **Groups:**
    - 3 people in a triangle (already done);
    - 4 or more in two staggered rows with nobody directly behind the lead (today m=4 hides one, as the audit found);
    - crowds turn toward the speaker or the event, not the lens.
  - **Talker:** pass the talker index from `standing()` on the `Standing` result. `camOf` frames the talker in near shots (close, eyes, low, single mid) unless the row's `shot=` says otherwise. The reaction-cut split (town.ts:1912-1920) should go to the non-talker, preferring a listener with a face (shock, sad) over the 55% hash.
  - **Camera:** 20-35 degrees off the line between the two, on the talker's open side (Katz triangle; He et al. 2Talk).
- **Effort:** small to medium. **Risk:** low to medium. Check props and counters still line up with the new pair spots (`ownSpot`, `propSpots`).

### 7. The shot shows what the sentence names, and no empty frames

- **What the viewer sees:**
  - "out" over an empty doorway, "left" over empty seats;
  - "baby" on a face with no baby;
  - "UJI BRIDGE" with no bridge;
  - the hamster cut in a corner;
  - "footprints" with no footprints;
  - "24 people" behind a tree.
- **Evidence:** v2_03 t2 and t5, v1_01 t5, v3_02 t4 and t11, v5_02 t6. Reviewers also cite v6_01 t1-t2, v6_04 t1-t2, v5_06 t1-t2, v5_07 t8.
- **Cause:** C6 (town.ts:1137-1138, 1199, 1427).
- **Fix:**
  - **Focus thing:** give each row a `focusThing`: a landmark or prop new in this row, the held item, or a prop whose kind appears among the sentence's words (baby, box, phone, plank, sign, board, cage). Add its corners to fix 3's must-see list. Choose the orbit side that puts it on the open side of the lead.
  - **Held items as subjects:** route the row to the `thing` framing with hands and face both in shot.
  - **Signs:** frame the whole sign with a margin, with no head in its box.
  - **Places:** when the line names a landmark, use the landmark shot whatever the shot type, or a figure seen from behind looking at it (Ruckenfigur: person 12-20% of the height, lower third, landmark filling the top).
  - **Exits:** on "left", "out" or "gone" rows, keep the person in shot walking to and through the door for most of the row, ending on the door.
  - **Empty frames:** never render a zero-person frame unless it is a deliberate establishing shot of a landmark, a creature or an insert. Cap a deliberate empty frame at about 1 s.
- **Effort:** medium (word-to-prop matching plus solver input). **Risk:** low.

### 8. Nothing between the camera and the subject

- **What the viewer sees:** a dark canopy wedge over two thirds of the frame; a tree trunk instead of the person; the crowd as a sliver behind a pine.
- **Evidence:** v3_02 t3 and t8, v5_04 t8 and t10; reviewers also cite v5_05 t4-t5.
- **Cause:** C7. `armIn` only pulls the camera in, and trees most likely don't count as solids (town3d.ts:3717, 3724, 3731-3745).
- **Fix:**
  - **Blocker check:** cast a ray, or sample the segment, from the camera to the lead's head and centre against tree trunks and canopies as well as walls. Cheapest: register tree positions and radii when the forest is built.
  - **When blocked**, try in order: (a) swing the orbit by ±20 or ±40 degrees; (b) raise the camera by 1.5 to 3 (a crane over the hedge); (c) hide that one tree for this shot (film sets cheat like this all the time); (d) only then pull in, at least 1.6 from the subject, and widen the fov by `2*atan(tan(fov/2)*oldD/newD)` so the framing holds.
  - **Near the lens:** hide any canopy within about 1.5 of the camera.
  - **Indoors:** clamp along the aim line, not x and z separately (town.ts:1488-1492).
  - **Focus bug:** compute the depth-of-field focus from the camera position after `armIn` (pass it into `finish`, town3d.ts:3670).
- **Effort:** medium. **Risk:** low.

### 9. The opening shot

- **What the viewer sees:** the first 3 seconds are a far aerial with people as specks (v4_01 t0-t1, v1_01 t0-t1), or a card over the heads followed by the back of a head (v2_01 t0-t1).
- **Cause:** C8 (town.ts:170-171, 1251-1262).
- **Fix:**
  - **First frame:** row 0 is never aerial, wide or back-facing. Open on the hero's face (mid or close) with the strange world visible behind. A surprised face tested 1.7x on 6-second view rate in TikTok/VidMob 2020 (ads data). The good v4_05 t8 and v4_02 t6 low angles are the template.
  - **Aerial:** if the world is the hook, start close on the hero and crane up and out over the row, or put the aerial at row 1-2 and hold it 1.5 s at most. Size the aerial from the world's bounds, not a fixed 48 back.
  - **Flat landmark openers:** a low hero shot with the landmark filling 60-70% of the frame and the person small in front.
- **Effort:** small. **Risk:** low.

### 10. Seats by default in places where people sit

- **What the viewer sees:** a whole theater story played standing in the aisle (v2); classroom kids on bare pads on the floor (v6, reviewer).
- **Cause:** reddit2d blocking defaults to standing or walking. I did not check how `TOWN_SEATS` is assigned.
- **Fix:**
  - Places have a default pose: cinema, diner, car, couch and classroom mean sit in an assigned seat, kept from row to row. Stand only on an explicit stand, entrance or exit beat.
  - The sit pose snaps to the nearest real seat.
  - Seat the people in conflict one row in front of the narrator, so the turn-and-glare is a real over-the-shoulder.
- v7 already seats people well in the diner, the car and the cinema rows, so the engine can do it.
- **Effort:** medium. **Risk:** low.

### 11. Time of day and weather held through a scene

- **What the viewer sees:** sunset street, then bright snowy daylight, then night, within seconds (v5_02 t5-t11, v5_08 t4-t5 per the reviewer).
- **Cause:** not checked. The reviewer points to each place bringing its own sky (`envOf(row.place)`).
- **Fix:** carry mood and weather from the last row until the script marks time passing, or use one deliberate wipe.
- **Effort:** small to medium. **Risk:** low.

### 12. Small cleanups

- **Captions stay put:** draw `oneWord`, `captions` and `bigWord` after `ctx.restore()`, outside `applyView` (town.ts:2127-2237), so zoom and shake effects no longer carry the caption off screen (v4_04 t1). Small.
- **Plank in the head** (v1_01 t7): carried items on the head sit at head top plus a margin for flat's big head. Small.
- **Creature rim light:** add a cold rim to the creature's head and silhouette at night. Treat a frame whose mean brightness is below a threshold as a failed shot (reviewer, v5_06 t8, not checked). Small.
- **Locals:** move street and shop locals further back (z at -3 or more, or |x| at 4.5 or more), so strangers stop reading as part of the cast (code audit, not checked on frames). Small.
- **Camera motion** (research):
  - ease in and out instead of a straight-line push (town.ts:1485-1487);
  - hold nearly still on reaction beats;
  - add `pull` for reveals, `track` for walkers, `pan` from the person to the named thing, and `rise` up a landmark;
  - keep background drift under about 0.14 frame widths per second (RED panning guidance).
  Medium; do after 1-7.

---

## 5. Rules our camera should follow

1. Eyes on the upper third, about 0.30-0.38 of the height from the top, with little headroom. (Clayton, "Filmmaking Theory for Vertical Video Production", EuroMedia 2019; Wikipedia, Headroom.)
2. Keep faces and key action inside about x 65-900 and y 270-1250 of 1080x1920. The right edge (about 180 px) holds the like and comment buttons on every platform. (TikTok In-Feed template via manypixels.co; Meta Reels figures via tella.com and socialync.io; Google Shorts template via tella.com.)
3. No face in the caption band (about 0.60-0.76 H here) or under a title word. Text goes where the frame is empty. (capcut.com and blitzcutai.com caption guides; our frames.)
4. A person is fully in the frame or fully out, never cut by a side edge. (Harman-Ising/H&B layout notes on tangents; CGChannel layout tips.)
5. Two people in 9:16: one near and one deeper, not side by side. Or alternate singles and "dirty" singles. (Clayton 2019; Morphic microdrama blocking; StudioBinder vertical video; PremiumBeat vertical cinema.)
6. Over-the-shoulder in 9:16 shows only a thin strip of the near shoulder at the edge. The far face takes about two thirds of the frame. (Morphic vertical OTS; He, Cohen and Salesin, "The Virtual Cinematographer", SIGGRAPH 1996.)
7. Pick one side of the line between the two main people per scene. The person on the left stays left. (Galvane, Ronfard, Lino and Christie, AAAI 2015; He et al. 1996; shootfirst.art triangle system.)
8. Two consecutive shots of the same subject change the angle by at least 30 degrees or the size by a full step, otherwise don't cut. (Wikipedia, 30-degree rule; Galvane 2015; He et al. 1996.)
9. People talking turn 30-45 degrees toward each other, opened to the camera, never in profile. Groups form a triangle or arc, not a line. (TDF and Wikipedia on cheating out; H&B layout notes on profile dialogue; LibreTexts Directing, Levels.)
10. Establish a place at a location change. Re-establish after something new happens. Don't jump straight from the master to a close-up. (He et al. 1996; Evin et al., Cine-AI 2022.)
11. Visibility beats composition: check the line from the camera to the face. If something blocks it, move the camera sideways or up, or drop the blocker, before pulling in. (Cine-AI 2022; Unity Cinemachine shot-quality evaluator.)
12. Size shots by where the frame cuts the body (neck, chest, waist, knees, feet). A 9:16 "close-up" runs down to the chest. (He et al. 1996; StudioBinder shot sizes; Clayton 2019.)
13. Leave lead room on the side the person looks or walks toward. A narrow frame needs more of it. (Wikipedia, Lead room; Clayton's "rule of fifths".)
14. Move the camera for a reason: follow, reveal or press in on a feeling. Ease every move. Keep pans slower than one frame width in about 7 s. Hold still on reactions. (RED, camera panning speed; Toon Boom on eases; He et al. 1996.)
15. Open on a face with a clear expression in the first seconds, not a far establishing shot. Put the point in the first 3 s. (TikTok/VidMob 2020 ad study via SocialMediaToday; TikTok creative best practices. Ads data, not organic.)
16. Flat (2.5D) people: keep the camera within about ±30-40 degrees of their facing, and prefer three-quarter views. Fill the space around them with set detail so they don't look lonely. (Octopath Traveler II HD-2D interview, Unreal Engine; the angle numbers are an inference.)
17. A person seen from behind looking at a landmark ("they saw the shrine"): person at 12-20% of the height in the lower third, the landmark filling the top. (Wikipedia, Rückenfigur; Digital Photography School and Lagerstedt on human scale.)

Full source URLs are in the three research reports this plan was built from. The main ones:
- Clayton 2019: https://eprints.whiterose.ac.uk/180677/1/EuroMedia2019_52556.pdf
- Galvane et al. 2015: https://ojs.aaai.org/index.php/AAAI/article/view/9288
- He et al. 1996: https://patents.google.com/patent/US6040841A/en
- Cine-AI: https://arxiv.org/abs/2208.05701
- Morphic microdrama blocking: https://morphic.com/resources/how-to/microdrama-scene-blocking
- H&B layout notes: https://eclass.aegean.gr/modules/document/file.php/511154/Theory/HB_LayoutNotes.pdf
- Safe zones: https://www.tella.com/docs/help/editing/social-safe-zones
- RED panning speed: https://red.com/red-101/camera-panning-speed
- TikTok/VidMob 2020: https://www.socialmediatoday.com/news/new-study-outlines-key-considerations-for-tiktok-promotions-and-ad-campaign/589041/

---

## 6. What already works and must be kept

Shots the reviewers and I found good, which the fixes must not break:
- **Inserts.** The poster, the note, the text-message cut-ins and the sign insert fill the frame and read at once (v5_01 t10, v3_02 t2, v7_01 t10-t11).
- **Seated everyday sets** in v7: the diner booth wide (v7_01 t5 and t8), the car through the windshield (v7_02 t5 and t8), the cinema row of three faces (v7_02 t10), and the couch profile where she turns to him (v7_02 t3). This is the dialogue template.
- **Low angles against the sky** in the balloon world (v4_02 t6, v4_04 t10, v4_05 t8: the best shot in the set). The top-down float (v4_05 t2) and the low ending on the two kids (v4_08 t11).
- **Creature scale shots:** legs towering over small kids (v5_06 t9, v5_07 t9), the creature right behind the unaware pair (v5_07 t10; keep it, make it bigger), the silhouette against the moon, and the teeth close-up.
- **Emotion close-ups on peak beats** (v4_01 t8-t9 and t11, v2_03 t10, v5_05 t2). The shocked close with speed lines (v5_02 t8, v6_02 t0).
- **Eyeline matches** where a profile looks toward the last speaker (v4_03 t8-t9, v2_02 t4).
- **Title words above heads in wider shots** (v1_01 t10-t11, "62ND"). This is the placement fix 1 should produce everywhere.
- **Depth:** the forest walk with a trunk in the foreground, then a profile with lead room (v1_02 t10-t11); the "thru" shot through bars (v5_07 t1); the hamster's view through the cage (v6_03 t5).
- **In code:**
  - the trio triangle and the arc for groups (town.ts:290-297);
  - idle head turns toward the talker (town.ts:870-890);
  - the 2.5D no-overlap orbit swing (town.ts:1458-1480; extend it, don't drop it);
  - landmarks kept the same per place, and the "look past the people at the landmark" wide (town.ts:1425-1450);
  - a slow push-in rather than sideways moves;
  - the cutaway after a run of near shots (town.ts:202-208);
  - the face-side orbit rule (town.ts:1452; widen it, see fix 5);
  - "never inside a wall" (keep the intent of armIn, change how it gets there, fix 8).
- **The user's 2.5D direction** (2026-12-14): whole people in a busy world, further back than talking-head shorts. Fix 4 keeps that and removes the empty floor. It does not turn 2.5D into close-ups.

---

## 7. Open points and caveats

- **Tile timing:** the reviewers' time stamps follow the tile formula, but a few tile indices in their notes were off by one. Where I checked, the problem was in the named tile or the one next to it.
- **Not verified in code:** the theater/classroom seat logic (fix 10) and the time-of-day carry-over (fix 11). Their causes come from the reviewers.
- **Not verified on frames:** the Dutch-tilt, ceiling, floating-seat, point-gesture and "POST" sign findings in v6 and v7 (section 2).
- **Trees and armIn:** whether forest trees are left out of `armIn`'s solids is very likely from the code (instanced or batched meshes are skipped) but not traced to the tree builder.
- **Research numbers:** most vertical-video staging advice comes from vendor blogs (Morphic, DEV, InVideo). The peer-reviewed parts are Clayton 2019, Galvane 2015, He 1996, Smith 2012 and Baig 2025. Safe-zone pixel figures differ between sites. The plan uses the strictest common box.
- **Testing:** every fix here changes rendered pictures. Re-render the same 7 stories after each step, make new sheets, and compare them together with the step-0 scores before an installer build. Render in the test copy, and never restart the dev hub mid-run.
