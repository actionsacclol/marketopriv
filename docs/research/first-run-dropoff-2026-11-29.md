# Where new installs get stuck before their first post

Date: 2026-11-29. Research only. No source file was changed, nothing was started.

## The short answer

1. **A new user has to get through about 8 setup screens and 7 to 10 jobs outside the app before anything posts.** The hardest three are outside the app: adding the Chrome extension by hand in Chrome's developer mode, having a paid AI app installed and signed in, and then either pasting a prompt into that AI app or waiting for a timer.
2. **When something is missing, the app mostly says nothing.** "Skip setup" drops the user on a Home page with no to-do list. "Finish" says "Set up. Your AI now works from this." even when Chrome is not connected and no AI is connected. With the default settings, the first run can be a day away and the first post up to a week away, and Home does not say so.
3. **The two user exports fit this.** The Mac user pressed "Skip setup" on the first or second screen, opened the app three times and never got a hint what to do next. The Windows user did everything right and still waited about 37 hours for a first post, with one run that died without a word in between.

Only two exports exist, so the picture of "where most people stop" is my reading of the code plus these two cases, not a measured funnel. The app has no way to measure one today (idea 12).

## What the two exports show

### Windows user (C:\Users\Krypt\Desktop\loggg)

Times are the user's local time (UTC-6). Version 1.4.1.

| When | What happened | Source |
|---|---|---|
| Nov 27, 23:29 | First open | marketo.log line 1 |
| 23:34 | Chrome extension connected, 5 minutes in | marketo.log line 5 |
| 23:42 | Usage tier picked (the "Your AI" screen), 13 minutes in | marketo.log line 7 |
| Nov 28, 10:16 | Autopilot switched on, almost 11 hours after first open | marketo.log line 13 |
| 10:18 to 10:20 | Kip connects and drops five times, about 0.1 second each | marketo.log lines 14 to 23 |
| 10:24 to 10:25 | Three tool failures: "Krypt Marketo reloaded while running this tool", "The hub window didn't become ready in time" | marketo.log lines 30 to 32 |
| 10:25 to 10:28 | The app starts four times in three minutes | marketo.log lines 34 to 53 |
| 12:16 | First scheduled run starts and never ends. Its answer file is 0 bytes. The hub log shows no AI connecting at that time | autopilot\run-2026-11-28_1216.txt and .json |
| Nov 29, 12:16 | Second scheduled run works. First post (a YouTube Short) at 12:21 | marketo.log, autopilot\run-2026-11-29_1216 |
| 15:16 | Another run, second post | autopilot\run-2026-11-29_1516 |

What this tells us:

- On Windows the extension step can be done in 5 minutes by a motivated user.
- "Setup takes about five minutes" (src/pages/Wizard.tsx line 378) was 13 minutes just to reach the AI screen.
- **First post came about 37 hours after first open.** One whole day was lost to a run that died silently. I cannot tell from the files why it died. My guess: the PC went back to sleep, or Claude Code hung at start. Version 1.4.1 had no watchdog and no keep-awake; 1.4.4 has both (electron/autopilot.ts, `winAiLine`).
- The restarts at 10:25 look like the Kip page freeze that is fixed in source but not released.
- The user was still on 1.4.1 two days after 1.4.4 was built. The log never shows the "is out" line that electron/update.ts writes when it finds a newer version. My reading: krypt.cc/marketo/version.json is not hosted yet. I did not fetch it.
- Each run cost about $1.17 to $1.19 at API prices and took 5 to 6 minutes, so the Low tier does fit a $20 plan.
- Note: settings.json in this folder is byte-for-byte the Mac user's file (same hash, a /Users/ path). The Windows user's own settings are not in the export.

### Mac user (loggg\otherlog)

Version 1.4.4, macOS 26.5.1, Apple M4.

- Opened the app three times in 13 hours (05:01, 05:23 and 17:48 UTC). Each open is three log lines and nothing else.
- The Chrome extension never connected. No AI ever connected. No account. No autopilot folder.
- settings.json has `setupDone: true` with an **empty brand name**. The only code path that gives that is the "Skip setup" button (src/pages/Wizard.tsx, `skipAll`, lines 231 to 240). The brand is saved when "Continue" is pressed on the Brand screen (line 461), so this user skipped on screen 1 or 2 and never saw the extension step.
- After that, every open landed on Home, which has no "finish setup" prompt (details below).
- The 1.4.4 Mac build was Intel-only, so it ran through Rosetta and felt slow (info.txt). The source now builds for Apple Silicon (package.json, `mac.target.arch: arm64`).

## The path, counted

### Before the app opens

| Step | Windows | Mac |
|---|---|---|
| Download from krypt.cc | 1 | 1 |
| Get past the system warning (the app is not signed, by choice) | "Windows protected your PC" then More info, Run anyway (my knowledge of unsigned installers; not tested here) | Try to open, get blocked, open System Settings, Privacy & Security, press Open Anyway, type the password. Right-click Open no longer works since macOS 15 ([Apple](https://developer.apple.com/news/?id=saqachfa), [Apple guide](https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unknown-developer-mh40616/mac)) |
| Installer | Several screens: the installer is set to the long form (package.json `nsis.oneClick: false`, `allowToChangeInstallationDirectory: true`) | Drag to Applications |

### In the wizard (src/pages/Wizard.tsx)

Eight screens. Nine for a clip channel or a long-form channel.

| # | Screen | What the user must do | Outside the app? |
|---|---|---|---|
| 1 | Start | Pick one of four uses | No |
| 2 | Brand | Krypt: filled in, payout address optional. Own brand: name and one sentence | No |
| 3 | Accounts | Add the Chrome extension, pick warm-up, pick a goal | **Yes: 4 steps in Chrome** |
| 4 | Platforms | Tick platforms, type the Instagram handle | No |
| 5 | Sign in | Sign in on each platform | **Yes: in Chrome. New accounts must be made first** |
| 6 | Your AI | Press Connect, pick a usage tier and a model | **Yes: install the AI app, pay for a plan, sign in, restart it** |
| 7 | Voice | ElevenLabs sign-up and key, or skip | Optional, outside |
| 8 | Daily rules | Posts a day, approvals, copy a prompt, autopilot switch (off by default) | **Yes: paste the prompt into the AI app, unless autopilot is on** |

### Jobs outside the app, in total

1. Get past the system warning.
2. Add the extension in Chrome: open chrome://extensions, switch on Developer mode, press Load unpacked, find the folder (src/components/ExtensionSetup.tsx).
3. Have accounts and sign in to each platform.
4. Install an AI app. For scheduled runs it must be the command-line kind: Claude Code, Codex or OpenCode (electron/autopilot.ts, `AIS`, lines 138 to 145).
5. Pay for it. Claude Code comes with Claude's paid plans (Pro is about $20 a month), not with the free one ([Anthropic help](https://support.claude.com/en/articles/11145838), [SSD Nodes](https://www.ssdnodes.com/learn/is-claude-code-included-with-claude-pro)).
6. Sign in to the AI app and start a new session so it sees Marketo.
7. Paste the first prompt into the AI app, or switch autopilot on and wait.
8. Keep the computer on and logged in at run time.
9. Optional: ElevenLabs account. Solana address. Content Rewards sign-up (clip channels). Krypt Editor (long-form).
10. Mac only: have Chrome at all (Macs come with Safari).

## Where it fails quietly

Every row is a place where the user is left with nothing happening and no clear message.

| # | What happens | Where in the code |
|---|---|---|
| A | **"Skip setup" is on every screen from the first one.** It marks setup as done and opens Home. The wizard can only be reopened from the gear icon, Setup, "Run the setup wizard" | Wizard.tsx 231 to 240 and 928 to 932; Setup.tsx 113 |
| B | **Home with no account shows no to-do list.** The hero line says "Add an account and pick its platforms to start." with no button. "Needs you" shows one line, "Autopilot is off". It never says: no extension, no AI, setup not finished | Dashboard.tsx 374 to 381 and 397 to 406 |
| C | **Home says the wrong thing during warm-up.** The same "Add an account and pick its platforms to start." line shows whenever today's post target is 0. In warm-up the target is 0 on every platform for the first days, so a user who just added an account is told to add an account | Dashboard.tsx 397 to 406; shared/warmup.ts `postTarget` 387 to 393; first phase has `posts: 0` |
| D | **"Finish" always reports success.** "Set up. Your AI now works from this." even when Chrome is not connected, nothing is signed in and no AI is connected. Screens 3, 5, 6 and 7 can all be passed with "Continue anyway" or "Skip for now" | Wizard.tsx 325 to 342, 597, 884 |
| E | **After Finish nothing runs.** Autopilot is off by default, and the switch only works with Claude Code. Otherwise the only next step is a line of text to copy into another app | Wizard.tsx 159, 860 to 878 |
| F | **With autopilot on, the first run waits for the clock.** New installs start on the Low tier: one run a day at 12:00 plus up to 29 minutes. Set up at 1 pm and nothing happens for 23 hours. The wizard text still says "3 times a day ... 9:00, 15:00 and 21:00", which is wrong for Low | shared/aiUsage.ts 109; autopilot.ts `pickMinutes` 198 to 208; Wizard.tsx 874 to 876 |
| G | **The default warm-up is "1 week".** First post: Pinterest day 2, Threads day 3, YouTube, X, TikTok and Facebook day 5, Instagram day 7. That is on purpose, but nothing on Home says "first post on Dec 4". A new user sees days of likes and no post | Wizard.tsx 152 and 677; shared/warmup.ts |
| H | **A run that dies leaves no trace on Home.** Home reads only the last run that ended. A run with no "Run ended" line shows only on the Autopilot page, as "stopped before the end", with no reason | Dashboard.tsx 378; Autopilot.tsx 61. Seen in the Windows export |
| I | **Autopilot can be switched on with half the setup missing.** The check wants an AI app found, connected, a time and an account. It does not check that Chrome is connected, that any platform is signed in, or that the AI app is signed in | Autopilot.tsx 146 |
| J | **"Connected" for an AI app means "its settings file has our entry".** It does not mean the app is signed in or can see the tools. The "restart the app" hint is in a toast that fades | electron/mcp/clients.ts `isConnected` 322 to 331, hints 94 to 115 |
| K | **No message when Chrome is not installed.** The wizard shows the four Chrome steps anyway. "Google Chrome was not found on this computer." only appears when a button tries to open Chrome | electron/chromeProfiles.ts 203 to 227 |
| L | **Platform language must be English or the buttons stay locked.** The wizard never says so. It is one small line on the Accounts page | electron/browser.ts 1496, 1530, 1551; Accounts.tsx 846 |
| M | **No help link in the wizard.** The Discord link and Export logs are under Setup, Help | src/components/ExportLogs.tsx |
| N | **Old versions are not told about new ones** (my reading, see the Windows export) | electron/update.ts line 9 |

Two things that already work well and should be kept: the live green checks under the extension steps (ExtensionSetup.tsx), and the plain "Can't start yet: ..." line on the Autopilot page (Autopilot.tsx 148 to 154, 199 to 204). The fixes below mostly bring those two ideas to Home and to the wizard's last screen.

## The Mac path, judged on its own

I rate the Mac path as **much harder than Windows today**, for six reasons. Signing and notarizing are off the table by the owner's rule, so the fixes are about telling people what to do and removing the Mac-only traps.

1. **Gatekeeper.** The app is ad-hoc signed and not notarized (package.json: `identity: "-"`, `notarize: false`). On macOS 15 and later the old right-click, Open trick is gone. The user must try to open the app, then go to System Settings, Privacy & Security, press Open Anyway and type a password ([Apple](https://developer.apple.com/news/?id=saqachfa), [MacRumors](https://www.macrumors.com/2024/08/06/macos-sequoia-gatekeeper-security-change/)). Nothing in the app can explain this, because the app is not open yet. It has to be on the download page and inside the disk image window.
2. **Running from the wrong place.** If the app is started from the disk image or from Downloads, macOS may run it from a random, read-only place that changes ([Eclectic Light](https://eclecticlight.co/2023/05/09/what-causes-app-translocation), [TidBITS](https://tidbits.com/2022/09/06/move-downloaded-mac-apps-before-initial-launch/)). The app writes its own path into the AI app's settings and into Chrome's helper entry (electron/mcp/clients.ts, electron/chromeBridge.ts 139 to 177). clients.ts already knows this breaks things (comment at 289 to 293) but the app never checks where it runs from. Electron has a ready-made check and a "move me to Applications" call ([Electron docs](https://www.electronjs.org/docs/latest/api/app)).
3. **The extension folder is inside the app.** On a Mac it is at `Krypt Marketo.app/Contents/Resources/resources/extension` (electron/main.ts 1020 to 1022). Chrome's folder picker on a Mac does not let you click into an app. The instructions say "click its address bar at the top, paste the folder path" (ExtensionSetup.tsx, step 3). That is Windows wording; a Mac folder window has no address bar. The user would need to know the Cmd+Shift+G shortcut. **I think this is a wall for most Mac users.** It is my reading of the code; I could not try it on a Mac.
4. **Chrome may not be there.** No check, no message (row K).
5. **Intel-only build in 1.4.4.** Already fixed in source.
6. **Autopilot through launchd has never run on a real Mac** (the owner's own note). The risks:
   - **Claude Code may say "Not logged in" when nobody started it by hand.** One write-up describes exactly that on a Mac for `claude -p` run "via SSH, pm2, cron, or any non-interactive session": the sign-in sits in the keychain, and the keychain item wants a person at the screen ([write-up](https://oldeucryptoboi.substack.com/p/using-claude-code-cli-over-ssh-fixing)). It does not name launchd. A search result also showed a 2026 report titled "Not logged in when the process tree starts at launchd", but I could not open that page, so treat it as unconfirmed. Marketo's job is loaded into the signed-in user's own session (autopilot.ts `scheduleMac`, 509 to 545), which may be enough, or may not. **Nobody knows until it is tried on a real Mac.** The known way around it is a long-lived token from `claude setup-token`; note one report that setting that token as `CLAUDE_CODE_OAUTH_TOKEN` can wipe the normal sign-in ([issue 37512](https://github.com/anthropics/claude-code/issues/37512)). The run script passes no token today (autopilot.ts `writeShScript`, 443 to 491). The Autopilot page mentions `claude setup-token` in small print (Autopilot.tsx 317), and a failed run's report would show the warning (autopilot.ts 1180). But the user would lose a day first.
   - Sign-ins also run out: one report has `claude -p` failing about six hours after sign-in on a machine with no screen ([issue 50743](https://github.com/anthropics/claude-code/issues/50743); Linux, closed as a duplicate). Same lesson: test before the first scheduled run (idea 6).
   - A Mac that is asleep runs the job on wake. A Mac that is switched off skips it until the next day ([Apple](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html)). Most Macs are laptops with the lid closed at noon. The page text covers sleep, not off.
   - macOS shows a "Background Items Added" notice for new launch agents, and the user can switch the item off in System Settings (my knowledge of macOS 13 and later; no link, treat as a guess).

**My advice for Mac:** do not promote Mac autopilot until one full scheduled run has been seen on a real Mac. Ideas 4, 6 and 8 below cover the rest.

## Ideas, best first

Ranked by how much they help for how little work. "Exists" says what the code already has.

### 1. A setup checklist on Home, and as the wizard's last screen
**What:** One card at the top of Home until the first post is out. Six lines, each green or amber, each with one button that takes the user to the fix:
Chrome installed and extension connected / at least one platform signed in (and in English) / an AI connected, or "No AI clips" on / autopilot on, or "run now" / first run done / first post out (or "first post due Dec 4, warm-up day 2 of 7").
The same list replaces the wizard's "Finish" toast, so Finish can no longer claim success with amber lines. Fix row C at the same time: the hero line should say "Warm-up day 2: watching and liking only, first post on Dec 4" instead of "Add an account".
**Why:** Rows A, B, C, D, G. The Mac user opened the app three times and was never told what was missing.
**Exists:** The pieces, in three places: per-platform lines in "Needs you" (Dashboard.tsx 374 to 381), "Can't start yet" (Autopilot.tsx 148 to 154), extension checks (ExtensionSetup.tsx `extensionCheck`). No single list, nothing for "no account", "no AI", "first post date".
**Work:** medium. **Server:** no.

### 2. Start the first run at Finish, and switch autopilot on by default
**What:** On the last wizard screen, when an AI app that can run by itself is found and connected: autopilot on by default, and a big "Start the first run now" button that is also the default action of Finish. Whenever autopilot is switched on and no run has ever finished, start one right away instead of waiting for the clock. Let the wizard switch use Codex or OpenCode too, not only Claude Code. Fix the "3 times a day" text to read the tier's real times.
**Why:** Rows E and F. Today the best case after Finish is "wait until about noon"; the worst is nothing, ever. The Windows user turned autopilot on 11 hours after setup and waited for the timer.
**Exists:** "Run once now" on the Autopilot page and `runNow`, which works with autopilot off (Autopilot.tsx 192; autopilot.ts 776 to 810). The wizard never calls it. The wizard hard-codes `ai: 'claude'` (Wizard.tsx 336).
**Work:** small. **Server:** no.

### 3. Make "Skip setup" not a dead end
**What:** Take "Skip setup" off the first screens, or rename it "Look around first". Either way, do not mark setup as done. Keep a thin bar on every page: "Setup: 2 of 6 done. Continue". Reopen the wizard on the screen the user left, not on screen 1.
**Why:** Row A. This is exactly what the Mac user hit.
**Exists:** The button (Wizard.tsx 928 to 932) and a way back hidden under the gear (Setup.tsx 113). The wizard always starts at 'start' (Wizard.tsx 130).
**Work:** small. **Server:** no.

### 4. Make the extension step as easy as hand-install can be
Chrome will not let an app add an extension silently: the `--load-extension` switch was removed from normal Chrome in version 137 ([Chrome team notice](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/1-g8EFx2BBY/m/S0ET5wPjCAAJ)), and installs from outside must come from the Chrome Web Store on Windows and Mac ([Chrome docs](https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions)). So the hand steps stay. They can be shorter:
- **Open chrome://extensions for the user** instead of asking them to paste it. `launch()` already starts Chrome with a profile (chromeProfiles.ts 218 to 227); adding the address as one more argument should work (my guess; needs a test).
- **Drag the folder instead of the file picker.** With Developer mode on, a folder dropped on that page shows "drop to install" ([Chromium group](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/Ow2PATnsJM4); community tip, needs a test). "Show the folder" already exists; make it highlight the extension folder itself and say "drag this onto the Chrome page".
- **Mac wording.** "Press Cmd+Shift+G, paste, Enter, Open." And copy the extension to a plain folder outside the app (for example in Documents) so it can be reached and survives a moved app. The hub must then refresh that copy when Marketo updates, since the extension reloads itself from its folder.
- **Say when Chrome is missing**, with a link to get it (row K). `chromeExe()` already knows.
- **Three small pictures or a 10-second loop** of the Developer mode switch and the Load unpacked button. Today it is text only.
- **Side bet: a Chrome Web Store listing** would make this one click, and the code is ready for a second extension id (shared/chromeExt.ts). But the store's rules say "We don't allow extensions that send messages on behalf of the user without giving the user the ability to confirm the content", and that all the extension does must be visible in its own code ([program policies](https://developer.chrome.com/docs/webstore/program-policies/policies)). Posting and commenting from a desktop app may be refused. Worth one try; do not plan around it.
**Why:** It is the one step that needs developer mode, and on a Mac the written steps cannot be followed as they are.
**Exists:** The four steps, copy buttons, "Show the folder", "Open that Chrome profile", live checks (ExtensionSetup.tsx).
**Work:** small for the wording, the Chrome check and the pictures; medium with the copied folder. **Server:** no.

### 5. A start that needs no AI app and no plan
**What:** Put "No AI clips" in the wizard as a real choice, not a footnote that points to the Setup page: "No AI yet? Marketo can make stream clips by itself and post them as YouTube Shorts." One switch, on the AI screen, for every mode that has streamers set. Add a "Make my first clip now" button so a video appears in the Library within minutes. Ship it: it is built but not released.
**Why:** The AI app is the costliest outside job (rows 4 to 6 in the list above). Claude Code needs a paid plan. I looked for a free command-line AI: Gemini CLI's free allowance is reported to have ended in June 2026 ([geminicli.com quota page](https://geminicli.com/docs/resources/quota-and-pricing), [tembo.io](https://www.tembo.io/blog/gemini-cli-pricing)); sources disagree, so I would not build on it. Many people who download a free tool will have no AI plan at all (my guess; the Mac user never connected one). A video they can see in five minutes is the best reason to do the rest.
**Exists:** electron/autoClips.ts, electron/shortsPost.ts, src/components/NoAiClips.tsx, a switch on Setup (Setup.tsx 172) and a small note in the wizard for clip channels only (Wizard.tsx 774 to 778). Posting Shorts by the hub has never run live (owner's note).
**Work:** medium (wizard wiring, one live test, a release). **Server:** no.

### 6. A "Check my AI" button
**What:** On the AI screen and the Autopilot page: one press starts the AI app the same way a scheduled run does, with a one-line job ("call get_overview, answer OK"), and reports in under a minute: found / signed in / sees Marketo's tools. On failure, show the exact fix ("Open a terminal, run claude, sign in"). On a Mac, run it through launchd so the keychain problem shows up now and not tomorrow at noon.
**Why:** Rows I and J, and the Mac launchd risk. Today the first real test of the AI is the first scheduled run.
**Exists:** Kip already tells "signed out" apart and has the fix text per app (electron/kip.ts 425, electron/kipEngines.ts 111 and on). Run reports flag sign-in warnings after the fact (autopilot.ts 1180). No test before a run.
**Work:** medium. **Server:** no. A test uses a little of the user's AI plan (a few thousand tokens; my estimate).

### 7. Say so when a run dies, and try once more
**What:** Home shows "Today's 12:16 run did not finish" with the likely reason and a "Run now" button. If a scheduled run starts and no AI has connected to the hub within about 5 minutes, stop it and start it once more, instead of waiting for the 90-minute limit. On the Low tier a lost run is a lost day.
**Why:** Row H. The Windows user lost a full day this way and Home said nothing.
**Exists:** Watchdog at the time limit and keep-awake since 1.4.4 (autopilot.ts `winAiLine`, `writeShScript`). Warnings for runs that ended. Nothing for runs with no end line (Dashboard.tsx 378), and no early check.
**Work:** small for the Home line, medium with the early retry. **Server:** no.

### 8. Mac: fix the traps around the app
**What:**
- Download page and disk image window: three pictures for "Open Anyway", plus the one-line Terminal way for people who prefer it. Same on the Windows side for the SmartScreen box.
- First launch: if the app is not in Applications, offer to move it there (Electron has `isInApplicationsFolder` and `moveToApplicationsFolder`).
- When the app's path has changed since last launch, rewrite the AI app entries and say so, instead of showing "not connected".
- Autopilot on Mac: only if the test in idea 6 shows the keychain problem, walk the user through `claude setup-token` and pass that token to the run (and check the report that this can wipe the normal sign-in first). Tell laptop users plainly: "lid closed = no run until you open it; switched off = that run is skipped".
- Ship the Apple Silicon build.
**Why:** The Mac section above.
**Exists:** The arm64 build setting (package.json). The dead-path check that only greys out "connected" (clients.ts 289 to 303). The setup-token hint in small print (Autopilot.tsx 317).
**Work:** medium. **Server:** no (the download page is a static page).

### 9. Better defaults from what the scan already knows
**What:**
- The wizard already reads which platforms the Chrome profile is signed in to. Use it: tick those platforms for the user and skip the Sign in screen when all ticked ones are signed in.
- Have the scan also read each site's language and warn right there: "TikTok is in Spanish. Switch it to English or the buttons stay locked."
- Ask the warm-up question as a real question with no pre-picked answer: "Is this account new, or have you used it for a while?" and show the result: "First post: today" or "First post: Dec 4".
**Why:** Rows G and L. Fewer clicks, and no surprise week of silence.
**Exists:** The scan fills in handles only (Wizard.tsx 183 to 202). Warm-up defaults to "1 week" (Wizard.tsx 152). The language lock exists but is only reported to the AI (browser.ts 1496 to 1551).
**Work:** small to medium. **Server:** no.

### 10. A shorter wizard: 8 screens down to 4
**What:** Keep: what is it for / Chrome and accounts (extension, scan, platforms, sign-in as one screen driven by the live checks) / your AI (connect, check, tier) / go (checklist, first run). Move out of first-run: the Voice screen, the payout address, posts-a-day numbers, the model picker. Their defaults are fine and each already has its own page. Show them later as "next steps" once the first post is out.
**Why:** Four of today's eight screens are not needed for a first post. The Windows user needed 13 minutes to reach the AI screen.
**Exists:** All the parts as separate screens (Wizard.tsx `STEPS`, 36 to 46).
**Work:** medium. **Server:** no.

### 11. Small release chores
**What:**
- Put version.json on krypt.cc so installs on 1.4.1 learn that fixes exist (the Kip freeze fix among them). It is one static file; the app already reads it (electron/update.ts).
- Make the "new version" notice a line on Home too, not only a small chip at the bottom of the side bar (src/App.tsx `VersionLine`).
- Switch the Windows installer to one click (package.json `nsis.oneClick: true`): fewer screens before the app opens.
- Add "Stuck? Ask on Discord" and "Export logs" links to the wizard footer (row M).
**Why:** Row N. Each is tiny.
**Exists:** The update check, the chip, the Discord link and Export logs under Setup.
**Work:** small. **Server:** no (a static file on the site that already exists).

### 12. Learn where people stop
**What, without a server:** write one line to marketo.log for each setup milestone (wizard screen reached, skip pressed, extension connected, AI connected, first run, first post), and put a "Setup progress" block with those times at the top of the Export logs info sheet. Then every export answers "where did this user stop" at a glance. Today I had to work it out from an empty brand name.
**What, with a server (a much bigger step, and it must be said plainly to users):** an opt-in, anonymous count of those milestones sent to Krypt. Only that would turn "1000 downloads, few get going" into real numbers per step. It needs a Krypt server and a clear switch; I am not recommending it now, only naming it.
**Exists:** Export logs (electron/logExport.ts). The log has "extension connected", "autopilot on" and "post sent" lines already, but nothing about the wizard.
**Work:** small for the log lines. **Server:** no for the log lines; yes for counting.

## What I could not check

- I did not run the app, so every screen is described from its code.
- I did not try the Mac steps on a Mac. The Finder and launchd points come from the code plus the linked pages.
- Opening chrome://extensions from the app and drag-to-install need a five-minute test each.
- Why the Windows user's first run died cannot be read from the files.
- Whether version.json is on krypt.cc: I did not fetch it.
- Two exports are not a funnel. Idea 12 is how to get one.

## Sources

- Apple, runtime protection in macOS Sequoia: https://developer.apple.com/news/?id=saqachfa
- Apple, open an app from an unknown developer: https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unknown-developer-mh40616/mac
- MacRumors on the Gatekeeper change: https://www.macrumors.com/2024/08/06/macos-sequoia-gatekeeper-security-change/
- Eclectic Light, what causes App Translocation: https://eclecticlight.co/2023/05/09/what-causes-app-translocation
- TidBITS, move downloaded Mac apps before first launch: https://tidbits.com/2022/09/06/move-downloaded-mac-apps-before-initial-launch/
- Electron, app.isInApplicationsFolder and app.moveToApplicationsFolder: https://www.electronjs.org/docs/latest/api/app
- Apple, scheduled launchd jobs when asleep or off: https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/ScheduledJobs.html
- Chrome team, removing --load-extension in Chrome 137: https://groups.google.com/a/chromium.org/g/chromium-extensions/c/1-g8EFx2BBY/m/S0ET5wPjCAAJ
- Chrome, alternative installation methods: https://developer.chrome.com/docs/extensions/how-to/distribute/install-extensions
- Chrome Web Store program policies: https://developer.chrome.com/docs/webstore/program-policies/policies
- Chromium extensions group, loading an unpacked folder by dragging: https://groups.google.com/a/chromium.org/g/chromium-extensions/c/Ow2PATnsJM4
- Anthropic help, using Claude Code with a plan: https://support.claude.com/en/articles/11145838
- SSD Nodes, is Claude Code included with Claude Pro: https://www.ssdnodes.com/learn/is-claude-code-included-with-claude-pro
- Write-up on Claude Code saying "Not logged in" in sessions nobody started by hand (SSH, pm2, cron) on a Mac: https://oldeucryptoboi.substack.com/p/using-claude-code-cli-over-ssh-fixing
- Claude Code issue 37512, the token setting can delete the keychain sign-in (user report, closed unanswered): https://github.com/anthropics/claude-code/issues/37512
- Claude Code issue 50743, sign-in not renewed on a machine with no screen (user report, Linux): https://github.com/anthropics/claude-code/issues/50743
- Gemini CLI quotas: https://geminicli.com/docs/resources/quota-and-pricing and https://www.tembo.io/blog/gemini-cli-pricing
