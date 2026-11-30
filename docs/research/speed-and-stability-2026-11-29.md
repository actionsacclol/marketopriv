# Speed and stability over weeks of use, 2026-11-29

Research only. Nothing in the app was changed, started or built. This report adds to
`docs/research/audit-2026-11-26-mass-use.md` and does not repeat it.

How to read it: each idea says what is wrong, how sure I am, how to confirm it, and the fix.
"Confirmed" means I read the code path. "Likely" means the code path is there but the size of the
effect is my estimate. "Guess" is marked as a guess.

## The short version

1. **The app is in better shape than the last audit left it.** Most of that audit's speed findings are
   already fixed in the source (saving in the background, fewer pushes to the window, cached Chrome
   profile reads, log size cap). I found no blocking process calls on the main thread at all.
2. **The biggest real problem is the hub window dying or freezing with no repair and no trace.** When
   the window's page stops answering, every video tool fails for 30 seconds at a time, forever, until
   the user restarts the app. One of the two user exports shows exactly this, followed by four
   restarts in three minutes. Nothing about the cause reaches `marketo.log`.
3. **Ordinary computers get no help by default.** Every lighter setting exists already
   (Setup > Performance) but all of them are off, and nothing looks at the computer's memory on first
   start. An 8 GB laptop runs the same way as a 32 GB desktop.
4. **The Mac lag in the second export has one cause:** version 1.4.4 for Mac was an Intel build running
   translated on an M4. The source already builds for Apple Silicon. It only has to ship, and the
   build should check itself.

## What the evidence says

### The two user exports (`C:\Users\Krypt\Desktop\loggg`)

**Windows user, version 1.4.1, 31 GB memory, 16 threads** (`loggg/marketo.log`, `loggg/info.txt`).
This is a strong PC, so nothing here is "slow laptop" trouble.

| What | Seen | What it means |
|---|---|---|
| `browser_type` | 17 s, 22 s, 41 s, 62 s | Not lag. The hub types one key at a time on purpose (see idea 10). |
| `save_clip` | 15 to 44 s when it worked | Normal: download, convert, captions. |
| `save_clip` failed, 31.7 s | "Krypt Marketo reloaded while running this tool" | The hub window's page was lost in the middle of the tool. |
| `save_clip` failed twice, 30.0 s each | "The hub window didn't become ready in time" | The page never came back. The hub waited 30 s each time and gave up. |
| App "ready" lines | 5 in 3 minutes right after that | The user restarted the app again and again. |
| `render_reel` | 4.9 s and 11.7 s for 17 to 22 s clips | Fast. Files were 20 and 25 MB. |

The log does not say why the page was lost. That is itself a finding (idea 1).

**Mac user, version 1.4.4, M4, 16 GB** (`loggg/otherlog/info.txt`). The export says the app binary is
Intel-only and runs under Rosetta. The same file shows 23 GB free on a 228 GB disk (89% full).
The log has no Chrome extension connection in three sessions and no accounts yet.

### The owner's own install (30 days, one account)

Sizes and timings only, read from `%APPDATA%\Krypt Marketo` and the Videos folder. No content was read out.

| What | Number |
|---|---|
| `marketo-db.json` | 1.04 MB after 30 days. Sessions are 55% of it (494 sessions, 2,073 items). |
| Time to turn the database into text | 3.7 ms on this PC |
| Rendered videos in the Videos folder | 1.4 GB in 106 files, plus 0.6 GB of recordings and long videos |
| Narration clips (`voice` folder) | 277 MB, 368 files |
| Run reports (`autopilot/logs`) | 31 MB, 209 files. The largest single file is 9.3 MB. |
| Chromium's own caches in the data folder | about 350 MB (Cache, Code Cache, Partitions) |
| `render_reel` (158 calls) | median 26 s, 1 in 10 over 78 s, slowest 347 s |
| `preview_reel` (133 calls) | median 0.3 s, 1 in 10 over 10 s, slowest 22.6 s |
| `browser_type` (912 calls) | median 9.5 s, 1 in 10 over 43 s, slowest 102 s. 233 minutes in the month. |

So for one account the database grows about 1 MB a month. That is fine for a year. Ten accounts is
about 10 MB a month, and that is where saving and the window start to feel it. Disk is the faster
problem: about 2 GB of video a month.

## Ideas, best first

### 1. Make the hub window repair itself, and write down why it broke

**What is wrong.** Video tools (render, preview, save_clip, covers, slides) run inside the hub window's
page. Three things are missing:

- **No repair when the page is alive but not answering.** `electron/mcp/host.ts` waits 30 seconds
  (`READY_TIMEOUT_MS`) for the page to say it is ready, then fails the tool. It never reloads the page.
  The next tool waits another 30 seconds. This goes on until the user restarts the app.
- **A frozen page is only noted.** `electron/main.ts` line 232 writes "the hub window stopped
  responding" and does nothing else.
- **Page errors never reach the log.** There is no listener for the page's console errors anywhere in
  `electron/`, and `PageBoundary` in `src/App.tsx` shows an error on screen but does not report it.
  The page tells the hub it is "not ready" when the app's top level is torn down (`electron/preload.ts`
  line 233). An error outside `PageBoundary` (the sidebar, the backdrop, the wizard) does exactly that,
  silently.

**How sure.** Confirmed in code. The Windows export shows the result: one "reloaded" failure, two
30-second "didn't become ready" failures, then four restarts. What started it in that case is unknown,
because nothing was logged.

**Already there.** A crashed page is reloaded, at most three times in five minutes
(`electron/main.ts` lines 235 to 245). The Kip page freeze has its own fix in `src/pages/Kip.tsx`.

**How to confirm.** In a test copy, make a page throw outside `PageBoundary`, then call `preview_reel`.
It fails after 30 seconds every time and never recovers.

**Fix.**
- Log every page error to `marketo.log`: the page's console errors, uncaught errors, and what
  `PageBoundary` catches (add `componentDidCatch`).
- When the page is not ready after about 10 seconds and the window exists, reload it once and wait
  again, instead of failing. Write the reason to the log.
- When the page has not responded for about 45 seconds and no render is running, reload it.
- Keep the tool listener outside the React tree, so a page error cannot switch the tools off.

Effort: small to medium. No server.

### 2. Pick the lighter settings by itself on a small computer

**What is wrong.** `shared/perf.ts` has a full set of lighter settings and three presets (Normal,
Light PC, Mass run). `PERF_DEFAULTS` has every one of them off. Nothing reads the computer's memory
at first start: the only uses of the memory size are the read-out on Setup > Performance and the
log export. `src/pages/Wizard.tsx` does not mention performance at all.

On an 8 GB laptop the default run keeps one Chrome window per platform open at the same time
(`oneWindow: false`, `closeTabsOnSwitch: false`). The app's own note in `shared/perf.ts` says a Chrome
profile with its tabs open takes about 1.5 GB and a run needs about 3 GB. Add Windows, the AI app and
the hub, and 8 GB is used up. The PC then swaps to disk and everything takes many times longer.

**How sure.** Confirmed that nothing is automatic. That 8 GB laptops swap during a run is likely,
not measured: neither export is from a small computer.

**How to confirm.** Run one scheduled run on an 8 GB laptop with Task Manager open on the Memory
tab. Watch "In use" and "Committed". Then switch to Light PC and run again.

**Fix.** On first start (and once for existing installs), look at memory and cores:
- 8 GB or less: switch on Light PC, and say so in one line with a link to Setup > Performance.
- 9 to 12 GB: ask once.
- More: leave Normal.
It stays the user's choice. They can switch back at any time. No limits are added.
Also worth adding to the Light PC preset: `oneWindow` and a medium video size (see idea 5).

Effort: small. No server.

### 3. Keep the hub window at full speed while it is doing work

**What is wrong.** The main window is created without `backgroundThrottling: false`
(`electron/main.ts` line 202). The three hidden helper windows do set it (`electron/clips.ts`,
`electron/images.ts`, `electron/slideshows.ts`), so this looks like an oversight.

When the user minimizes the hub, or Chrome fully covers it, Chromium treats the page as in the
background. Timers there run at most once a second, and after five minutes some run once a minute
([Chrome's timer rules](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)). Electron's
docs say the same switch controls this
([web preferences](https://www.electronjs.org/docs/latest/api/structures/web-preferences),
[page visibility](https://www.electronjs.org/docs/api/browser-window)).

Where it bites in the code:
- `src/render/media.ts` `landedFrame` waits in 20 ms steps, up to 75 times, for a video frame to
  land. In the background each step becomes a full second: up to 75 seconds for one still picture.
- `src/render/recorder.ts` paces screen recordings with timers.
- Guess: Windows 11 also puts background pages in "efficiency mode", which slows the render and the
  caption maker. The articles I found are user guides, not Microsoft or Chromium documents, so treat
  this part as unproven
  ([example](https://maketecheasier.com/disable-efficiency-mode-for-chrome-windows)).

On a Mac there is a second effect. macOS slows an app whose windows are not visible ("App Nap":
fewer timer ticks, lower priority,
[Apple's guide](https://developer.apple.com/library/archive/documentation/Performance/Conceptual/power_efficiency_guidelines_osx/AppNap.html)).
The hub paces every click and key with timers in `electron/browser.ts`. The only thing that stops App
Nap is `powerSaveBlocker` in `electron/perf.ts`, and it runs only when the user switched "keep awake"
on, which is off by default.
([What it does](https://www.electronjs.org/docs/latest/api/power-save-blocker).)

**How sure.** The missing switch is confirmed. The timer rules are documented. How much time it costs
real users is likely but not measured: in the Windows export the previews were fast, so that user had
the hub visible. The Mac part is a guess until someone looks at a real run.

**How to confirm.** Render the same clip reel twice: once with the hub in front, once minimized.
Compare the "took N s" the tool reports. On a Mac, open Activity Monitor, add the "App Nap" column,
and watch the hub during a run.

**Fix.** When a tool is handed to the window, call `webContents.setBackgroundThrottling(false)`. Turn
it back on about a minute after the last tool ends, so the idle hub stays as quiet as it is now. In
the same place, hold `powerSaveBlocker.start('prevent-app-suspension')` while any AI is connected.

Note: a window that was never shown (a background profile) is not slowed. Electron says such a window
reports itself as visible.

Effort: small. No server.

### 4. Take the "frozen picture" check off the tool's critical path

**What is wrong.** `stillStretches` in `src/render/export.ts` draws the whole reel four times a
second, at full 1080x1920, only to shrink each picture to 54x96. The loop never pauses, so the window
is frozen until it ends. It runs at the end of both `preview_reel` and `render_reel`
(`src/render/agentTools.ts` lines 125 and 213). A 45-second drawn reel is 180 full frames. Styles
with 3D scenes are the slowest per frame.

**How sure.** The loop is confirmed. That it explains the slow previews is my best guess: in the
owner's log half of all previews take 0.3 seconds, but 1 in 10 takes over 10 seconds and the slowest
22.6 seconds, on a 16-thread PC. Clip reels skip this check, drawn reels do not. On a slow laptop
multiply by three to five. While it runs the window shows "not responding".

**How to confirm.** Time `stillNote` on a 40-second diorama or stickman reel, with and without the
result already cached.

**Fix.** Any one of these, cheapest first:
- Pause every few frames (one `await` on a zero timer) so the window keeps answering.
- Draw onto a quarter-size canvas with the drawing scaled down: 16 times fewer pixels.
- Run it once, at render time only, and reuse the answer for previews of the same reel.

Effort: small. No server.

### 5. A disk guard: check free space, show what Marketo uses, clean up by default

**What is wrong.**
- Nothing checks free space before a render, a clip download or a recording. There is no
  free-space call anywhere in `electron/` or `src/`. A full disk shows up as a failed save.
- Renders are large. `src/render/export.ts` uses the high setting unless the user switched on
  "smaller files". The exports show 25.2 MB for 22 seconds and 20.0 MB for 17 seconds, about 9 Mbit a
  second. Every platform re-compresses uploads anyway.
- Every clean-up is off by default in `shared/perf.ts`: old rendered files (`cleanupDays: 0`), run
  reports (`runLogDays: 0`), activity detail (`keepActivityDays: 0`).
- The clean-up that exists moves files to the Recycle Bin (`electron/reelFiles.ts`). That does not
  free space until the bin is emptied. On a Mac the Trash is never emptied by itself unless the user
  turned that on.
- Setup > Performance shows the size of the database and the log, but not the Videos folder, the
  voice clips or the run reports.

**How sure.** Confirmed in code. The sizes are measured: about 2 GB of video in 30 days on the
owner's PC with one account. The Mac user in the export has 23 GB free.

**How to confirm.** Fill a test disk to under 200 MB free and call `render_reel`.

**Fix.**
- Before a render, a clip save or a recording, read the free space of the output folder (Node has
  `fs.statfs`). Under about 2 GB: warn on Home and in the tool's answer. Under about 300 MB: stop that
  one tool with a plain message instead of writing half a file. This is a safety stop, not a limit on
  use.
- Add "Videos folder", "voice clips" and "run reports" to the read-out on Setup > Performance, with a
  button that opens each folder.
- Default the run reports to 60 days. They are logs, not the user's work.
- Make the medium video size the default, or at least part of Light PC. About half the disk and less
  memory per render.
- Say in the clean-up setting that files go to the Recycle Bin and still take space until it is
  emptied.

Effort: small to medium. No server.

### 6. Send the database to the window less often, and trim it by itself when it gets big

**What is wrong.** Still one JSON file, and three costs grow with it:
- Each like or follow turns the whole database into text on the main thread (`persistSoon` in
  `electron/store.ts`). The disk write itself is in the background.
- Each change made by the user or by a tool such as `create_reel` saves and waits for the disk on the
  main thread (`commit` then `persist`, with a flush to disk in `electron/safeFile.ts`).
- The whole database is copied to the window up to four times a second (`DB_PUSH_MS = 250` in
  `electron/main.ts`). Every page that reads the database then redraws. The hold for hidden windows
  only applies when the window is not visible at all. A minimized or covered window still gets every
  push, and during a run the hub is almost always behind Chrome.

**How sure.** Confirmed in code. Today's cost is small: 3.7 ms per save at 1 MB. Likely costs later:
about 40 to 60 ms at 12 MB (one account for a year, or ten accounts for five weeks), more on a slow
laptop, and that is per like.

**Already there.** Background writes, saves in batches (`batchSaveSec`), the 250 ms limit, the hold
for hidden windows, the activity archive (`archiveActivity`), and lists of 50 (`pageLists`). The last
three settings are off by default.

**How to confirm.** Setup > Performance already shows "last save" in milliseconds and the main
thread's delay. Copy a database, multiply its sessions by ten in a test copy, and read those two
numbers during a run.

**Fix.**
- Push to the window once every 2 seconds while it is not focused, 250 ms while it is. Flush at once
  when it gets focus or work (the code for that flush is already there).
- Switch the activity archive on by itself (60 days) once the database passes about 5 MB. Totals and
  the warm-up numbers stay exact: the archive already keeps them.
- Turn "lists of 50" on by default, and give the Sessions list on the Warm-up page the same
  treatment: `src/pages/Warming.tsx` draws every session of the account in one box.
- Later, and bigger: move session detail out of the one file into one file per month.

Effort: small for the first three. No server.

### 7. Mac: ship the Apple Silicon build, make the build prove it, and fix the Windows-only parts

**What is wrong.**
- The 1.4.4 Mac download was Intel-only (`loggg/otherlog/info.txt`). On an M4 the whole app, its tool
  bridge and its Chrome helper ran translated. That alone explains "laggy".
- `package.json` now targets `arm64` only and `.github/workflows/build.yml` builds on a Mac runner,
  but nothing in the build checks the result, so the same slip can come back.
- The app never checks whether it runs translated (no use of `app.runningUnderARM64Translation`).
  The log export prints the app's own type (`process.arch`), which says "x64" for a translated app.
- `record_screen` with `launch` only knows the Windows Start menu (`electron/screen.ts`). On a Mac it
  answers "No app called ... in the Start menu".
- Screen recording on a Mac needs the user's permission, and the code never checks it. With ad-hoc
  signing macOS treats each new version as a new app and forgets the permission
  ([Apple forum](https://developer.apple.com/forums/thread/795739)). This follows from the "no code
  signing" rule, so it needs a clear message, not a signature.
- "Measure Chrome and AI memory" on Setup > Performance returns zeros on a Mac
  (`measureProcesses` in `electron/perf.ts` is Windows-only).

**Checked and fine on Mac.** No native add-ons: the only shipped packages are the MCP library and
zod, and the caption, voice and face models run as WebAssembly, so there is no Intel-only file to
ship by mistake. Paths use the system's own folders. The scheduled run (`run.sh` plus a LaunchAgent in
`electron/autopilot.ts`) sets its own PATH, keeps the Mac awake with `caffeinate`, has a 90-minute
watchdog and never starts twice. It does not run while the lid is closed. That is how macOS works, and
the Autopilot page should say so. I could not run any of this: there is no Mac here.

**How sure.** The Intel build is confirmed by the export. The rest is confirmed in code. The App Nap
effect in idea 3 is a guess.

**Fix.**
- Release the current build. Add one build step that runs `lipo -archs` on the app binary and fails
  unless it prints `arm64`.
- At start, when `app.runningUnderARM64Translation` is true, show one line: "This is the wrong
  download for this computer" with the link. Write the machine's real type in the log export.
- On a Mac, make `launch` open an app by name (`open -a`), or say plainly that it is Windows-only.
- Before `record_screen` on a Mac, check the screen permission and answer with the exact place in
  System Settings when it is missing.

Effort: small. No server.

### 8. Do not load a whole video file to get a few seconds of its sound

**What is wrong.** For a clip reel that keeps its own sound, `soundtrack` in `src/render/media.ts`
fetches the entire video file into memory and decodes all of its audio (`decodeFile`). Only the part
the reel shows is used. A one-minute clip is about 23 MB of sound, which is fine. A one-hour recording
is about 1.4 GB of decoded sound plus the file itself. The window's page runs out of memory and dies.

The caption maker already handles this: `loadAudio` in `src/render/transcribe/index.ts` switches to a
part-only decoder for files over 300 MB. `soundtrack` has no such guard.

**How sure.** Confirmed in code. How often users point a clip reel at a long file is unknown. Saved
Twitch and Kick clips are short. Users who bring their own stream recordings are the ones at risk.

**How to confirm.** Make a clip reel from a one-hour MP4 with sound on and render it. Watch the hub's
"Window" memory on Setup > Performance.

**Fix.** Reuse the part-only decoder (`decodeWithMediabunny`) in `soundtrack` for the reel's start and
length. Small.

A related, larger change for later: renders and saved clips are built whole in memory and then copied
to the main process (`render:save` in `electron/main.ts`). A 60-second reel is held about three
times. Writing straight to the file would cut that. Medium effort, worth it only if memory crashes
show up in the new error log from idea 1.

Effort: small. No server.

### 9. Kip chat: stop sending the whole chat for every word

**What is wrong.** While Kip writes, each small piece of text calls `emit()` in `electron/kip.ts`
(line 170), with no pause in between. Every call sends the whole chat to the window: up to 300 steps,
and up to 6 pictures as text. The page then redraws every message, because `Markdown` and the step
list in `src/pages/Kip.tsx` are not memoized. A long chat with screenshots means megabytes copied
many times a second.

**How sure.** Confirmed in code. How bad it feels is my estimate. It is a second cause of a sluggish
Kip page, separate from the freeze that is already fixed.

**Already there.** Only the newest 6 steps keep their pictures (`KEEP_IMAGES`), tool results are cut
to 1,800 characters, and the chat is capped at 300 steps.

**How to confirm.** Open the Kip page with a 100-step chat that has screenshots, ask for a long
answer, and watch the "Window" CPU on Setup > Performance.

**Fix.** Send at most about ten updates a second. Send only the step that changed while text is
streaming. Wrap each message in `React.memo`. Small.

Effort: small. No server.

### 10. Typing time on upload forms (the owner's call)

**What it is.** The 17 to 62 seconds for `browser_type` in the export are not lag. `typeText` in
`electron/browser.ts` types one key at a time at a person's speed, with pauses and the odd corrected
slip. Only text over 400 characters is pasted. In the owner's log this adds up to 233 minutes in a
month. It costs no CPU, but each run is longer, the AI waits, and AI apps with a 60-second tool limit
give up (already in the earlier audit).

**How sure.** Confirmed in code and in both logs.

**Fix, if wanted.** Paste the description on YouTube Studio's upload form, where pasting is what
people do, and keep typing for comments, replies and messages. Or lower the paste limit to about 150
characters for captions only. This touches the human-pacing rules, so it is listed last and left to
the owner.

Effort: small. No server.

## Checked and found fine (no need to look again)

- **Blocking process calls:** none. No `execSync` or `spawnSync` in `electron/`. PowerShell,
  `reg` and `launchctl` are all started without blocking.
- **Timers:** every repeating timer in `electron/` is slow (20 s to 60 min) and does little. The
  autopilot status check reads the task state at most once a minute.
- **Idle CPU:** the backdrop and Kip's figure move only while the hub is in use
  (`src/lib/hubActive.ts`). The glass check samples for 1.5 s every 20 s and stops when hidden.
- **Caption maker and voice:** the workers are shut down after sitting idle, and files over 300 MB
  are decoded in parts.
- **Chrome extension:** lets go of a tab after it sits idle, reconnects once a minute by alarm, and
  keeps no growing lists. One helper process per Chrome profile stays alive while Chrome is open. That
  matters only with dozens of profiles.
- **`marketo.log`:** capped at 20 MB plus one old copy.
- **Chrome profile list:** cached for 10 seconds, and files are only read again when they change.
- **Lists with no limit that are small today:** follower snapshots (346 in 30 days, 36 KB), the post
  log (317 posts, 130 KB), the usage ledger. None needs work this year.

## Suggested order

Ideas 1, 2 and 7 first: they answer both user exports and help every new download. Then 3, 4 and 5,
which are each a few lines to a day. Ideas 6, 8 and 9 before the first users reach a few months of
data. Idea 10 only if the owner wants shorter runs.

None of these needs a Krypt server.
