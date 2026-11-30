# What real AI runs waste or get wrong (measured), 2026-11-29

Research only. Nothing in the app was changed, started or built.

## The short version

1. **Claude Code cuts the hub's instructions off after 4,096 characters, and the hub does not know.** The full text is about 17,000 to 20,000 characters. Everything after the third "How to work" line never reaches the AI: the writing rules, the engagement rules, the platform rules, the posting rules. The hub also leaves that text out of `get_overview` for Claude Code, because it believes Claude Code already has it.
2. **Runs do about a quarter of the engagement the plan asks for.** Likes reached 23% of the goal, replies 14%, follows 31%. Runs stop after about 23 minutes of a 50 minute budget and say "time ran out". The AI has no clock, and the plan asks X alone for up to 105 minutes inside a 50 minute run.
3. **Most of the cost is the hub's own page answers being read again and again.** 47% of the page text sent to the AI is lines it was already shown one step earlier. Fixing that is worth about a fifth of a run's cost.

## What I measured

- The 40 newest transcripts in the autopilot folder: 17 scheduled runs and 23 extra runs, from 2026-11-24 to 2026-11-29 (US time). All are Claude Code with Opus 5.5 on the installed hub (1.4.4 on the last days), on this one machine. Other AI apps and other users may behave differently.
- 3,031 tool calls in all. I counted them with small scripts and never copied emails or tokens.
- Money figures are what Claude Code itself writes at the end of each transcript (the price the API would charge). A user on a subscription pays in plan usage instead, but the shares are the same.
- Earlier reports in `docs/research` do not cover any of this (I checked the 2026-11-26 audit and the platform reports). Everything here is new.

## The numbers

| | Scheduled run | Extra run |
|---|---|---|
| Runs measured | 17 | 23 |
| Tool calls | 140 | 28 |
| Real length | 19.6 min | 4.1 min |
| Cost (API price) | $5.73 | $0.98 |
| Tokens read again from cache | 17.4 million | 1.6 million |
| New tokens from tool answers | 184,000 | 56,000 |
| Context at the start / at the peak | 37,000 / 242,000 | 36,000 / 98,000 |

The six days cost about $120 at API prices, $20 to $30 a day on full days.

**Two rules of thumb for a scheduled run.** Every step the AI takes re-reads the whole conversation: about 164,000 tokens, about 3.3 cents. Every 1,000 tokens the hub answers with cost about 2.2 cents by the end of the run (written once, then re-read about 68 times). So 61% of the cost is re-reading, 31% is new text, 8% is what the AI writes.

**Calls per run, by tool** (scheduled / extra): browser_click 45.1 / 3.3, browser_open 21.6 / 3.2, browser_wait 15.1 / 1.0, browser_type 9.6 / 2.6, browser_scroll 7.0 / 0.7, ToolSearch 4.0 / 2.3, record_reel_metrics 3.4 / 0, log_session 3.3 / 0, browser_snapshot 2.9 / 1.0, record_account_stats 2.6 / 0, browser_attach_reel 2.1 / 0.8, the AI's own notes file (Read + Edit) 1.7 / 1.5, get_overview 1.5 / 1.0, get_reel 1.3 / 1.5, get_today 1.2 / 1.0, shell commands 2.2 / 0.2.

**Where the answer tokens go** (scheduled run):

| Kind of work | Calls | Tokens | Share |
|---|---|---|---|
| Warm-up and engagement | 73.0 | 92,000 | 50% |
| Reading at the start (plan, results, notes, tool list) | 10.9 | 43,000 | 23% (32% of all re-reading, because it comes first) |
| Posting | 23.9 | 22,400 | 12% |
| Comments | 12.9 | 15,200 | 8% |
| Making the reel | 4.4 | 6,500 | 4% |
| Stats and logging | 12.9 | 3,000 | 2% |
| Shell commands (mostly asking the time) | 2.2 | 1,800 | 1% |

By platform: X 38.6 calls and 46,500 tokens, Instagram 31.2 and 30,200, TikTok 20.8 and 24,000, Pinterest 19.1 and 17,300, YouTube 10.8 and 11,100, no platform 19.7 and 55,000.

In an extra run the reading at the start is half of everything: 27,800 of 56,000 tokens.

**Biggest answers:** the AI's own notes file 27,600 characters on average (up to 37,200), get_performance 23,700 (up to 26,000), get_today 14,500 (up to 22,000), list_presets 12,500, get_playbook 7,300 (up to 14,400), krypt_tools 8,000, get_reel 5,000, list_posts up to 30,600, a full page listing up to 11,000. Page text is dense: about 2.1 characters per token, not the usual 4.

**Posting, per post that went up:**

| Platform | Posts | Calls (median) | Time (median, longest) |
|---|---|---|---|
| X video | 10 | 5 | 89 s, 181 s |
| X text | 11 | 4 | 91 s, 191 s |
| Instagram | 5 | 11 | 148 s, 149 s |
| TikTok | 5 | 8 | 182 s, 651 s |
| YouTube Shorts | 11 | 14 | 181 s, 438 s |
| Pinterest | 10 | 13 | 206 s, 433 s |

No post was reported lost (post_failed was never called). One Facebook reel could not be confirmed after 22 calls and 10 minutes. Three extra runs posted nothing because the hub refused the Post click (see idea 7).

**Refusals that repeat** (205 of 3,031 calls failed, 6.8%):

| Times | Exact text (start) | What it means |
|---|---|---|
| 59 | "Posted on X at 3:13 PM: for a few minutes after a post only reading and watching..." | The AI keeps trying to like during the quiet time after a post. 15 quiet times, up to 8 tries in one. |
| 20 | "Not typed: this comment or reply would read as machine-written..." | 15 of the reasons are things the AI could not know before typing (first word of an earlier comment, capital letter, length). |
| 19 | "[11] "Add all" (button) is not a text field." / "[20] is no longer on the page." | 17 of 19 came from a second action sent in the same step with old numbers. |
| 16 | "Krypt Marketo isn't running. Open Krypt Marketo, then retry." | Two whole runs. |
| 11 | "Not opened. That page was opened 118s ago..." | Re-opening a page to check something. (4 more: "6 pages opened here in 2 minutes".) |
| 8 | "Pinterest for @account isn't open in Chrome. browser_open with site "pinterest" first." | 7 of them from browser_attach_reel, which will not open the tab itself. |
| 7 | "Not sent: @account already has 8 comments or replies in this thread (https://x.com/compose/post)..." | A hub bug, idea 3. |
| 7 | "Read on first: scroll (browser_scroll) or open the next post..." | |
| 20 | PowerShell or Bash refused | The AI was asking what time it is, or trying to sleep. |

**Loops.** 38 of 72 browser_snapshot calls came right after an action that had already returned the page. 40 of 279 waits sit in chains of two or three, because browser_wait stops at 40 seconds and videos are longer.

**Runs that ended early or empty.**
- 2 scheduled runs never reached the hub (it was closed). One retried for 14 minutes. Cost $1.48.
- 3 extra runs were started for X 12 to 17 minutes after an X post and could post nothing. Cost $2.18.
- 12 of the 13 scheduled runs that tried engagement said time ran out. Real time used: 23.5 minutes on average, of 50. Six runs wrote a time in the report that was 8 to 26 minutes too high ("42 of the 50 minutes" after 16 real minutes).
- 2 scheduled runs (2026-11-25) skipped all engagement on purpose. The AI wrote that the hub's comment check "asks to disguise AI-written text as human, against platform rules". It took it up again from 2026-11-26.

**Goal against done** (15 scheduled runs, 51 platform goals, from get_today's THIS RUN lines and the hub's own session counts): likes and reactions 131 of 582 (23%), replies 20 of 140 (14%), follows 63 of 205 (31%), saves 55 of 145 (38%), comments 33 of 77 (43%). Engagement minutes: 330 of 1,172 planned (28%).

## Ideas, best first

### 1. Get the instructions past Claude Code's cut-off
**What:** Keep the server instructions under 4,000 characters (what the hub is, the brand, the five rules that matter most, "call get_overview"). Send the rest through `get_overview` for every AI app, or better in pieces where they are needed: writing rules with get_today when comments are in the goal, engagement rules with get_warmup_plan, posting rules with browser_attach_reel. Add a check that fails the build when the instructions grow past the limit.
**Why:** In every transcript the marketo block ends "…or a file path for add_referen… [truncated]" at 4,120 characters. Claude Code's own docs: server instructions are cut at 4,096 characters and "Claude sees only the text before the cut" (https://code.claude.com/docs/en/mcp). In `electron/mcp/tools.ts`, `serverInstructions()` is about 12,700 characters of fixed text plus the brand, the tool catalog, the writing rules (3,100) and the style notes. `get_overview` skips it for Claude Code (`SHOWS_INSTRUCTIONS`, same file). The run prompt and get_today both point at "the rules in the instructions", which the AI does not have.
**Cost:** this adds tokens (about 1,500 to 5,000 a run) instead of saving them. It is first because the AI is working without most of its rules. Kip on Claude Code is affected the same way.

### 2. Give the AI a clock, and a plan that fits the run
**What:** (a) Put "Run: 14 of 50 min used" in the first line of every hub answer. (b) Make the per-platform minutes in get_today add up to the run's minutes. (c) When the user's own numbers need more time than their tier gives, say so plainly on the Autopilot page and in get_today (a warning, not a cap). (d) Make `started_at` and `minutes` optional in log_session; the hub already records both.
**Why:** see "ended early" and "goal against done" above. In one get_today the tier line said "about 50 minutes; about 12 min of engagement a platform" while the X line said "~18 likes, ~10 replies ... in about 48 min"; other days it was 96 and 105 minutes. That comes from `tools.ts` around line 2231: a time budget the user set themselves is not held to the tier. The AI ran about 40 shell commands in 12 runs, mostly to learn the time; 20 of them were refused.
**Honest note:** runs will get longer and cost more, because they will do the work they now skip. Ideas 5 and 6 pay for that.

### 3. Fix the X reply box being counted as one thread
**What:** Never use `https://x.com/compose/post` as the thread a reply belongs to. Use the post shown in the reply box; if it cannot be read, do not count or cap.
**Why:** 7 runs were refused with "already has 8 comments or replies in this thread (https://x.com/compose/post)". Each time the reply was lost, and closing the box left a "Discard" approval card nobody could answer. The key comes from `threadOf` in `electron/pageScript.ts` (it falls back to the page address) and is checked in `approve` in `electron/browser.ts`. Why the fallback is hit is my guess; the result is certain. The AI wrote this bug into its own notes on 2026-11-22.
**Saves:** 4 to 5 calls each time, and replies are the weakest number (14% of goal).

### 4. Post last on each platform, and show the quiet time
**What:** Tell the AI to do a platform's engagement first and post as the last thing there. Show "Quiet until 3:20 PM: reading only here" in the page header while it lasts. Make the refusal say how many minutes are left and not to try again before then.
**Why:** 59 refused clicks in 15 quiet times; 9 of 15 run reports name the quiet time as a reason the goal was missed. The rule is in `readFirst` in `electron/browser.ts` (5 to 10 minutes after a post); the header (`quotaLine`) does not show it. Today's order tells the AI to mix posts and engagement.
**Saves:** about 3.5 wasted steps a run (12 cents) and 5 to 10 blocked minutes per platform.

### 5. Let one call wait and act
**What:** Add a "stay" number of seconds to browser_open, browser_click, browser_scroll and browser_press ("open this video and watch 30 seconds"). Raise browser_wait's top from 40 to about 120 seconds.
**Why:** 15.1 waits per scheduled run, each a full step with a full page listing. 40 of 279 waits are chained only because of the 40 second top (`tools.ts`, browser_wait).
**Saves:** about 10 steps and 12,000 tokens per scheduled run, about 59 cents (10%). Nothing like it exists today.

### 6. Shorter page answers
**What:** Step A: when a page has the same lines as before except four or fewer, answer with those lines only and "numbers unchanged". Step B: keep each element's number while the page stays the same (`snap` in `electron/pageScript.ts` restarts at 1 on every listing), then always answer with changed lines only. Step C: send the three header lines only when they changed.
**Why:** 47% of all page text repeats the listing before it. After a counted like, save or follow it is 77%; after a wait 70%. The header is 371 characters on every answer, 14% of page text. Step B also stops wrong clicks: the AI's notes record a second click that "used stale numbers and opened /friends".
**Saves:** Step A about 25,000 tokens a scheduled run (53 cents, 9%). Steps A to C about 58,000 to 70,000 tokens ($1.25 to $1.50, 22 to 26%). The biggest saving in this report.

### 7. Do not start the AI when it cannot work
**What:** (a) run.cmd and run.sh open the hub when it is closed and wait for it, the way they already open Chrome (`WIN_CHROME` in `electron/autopilot.ts`), or skip the run with a note. (b) An extra run marks a platform THIS RUN only when the same check the Post click uses (`checkGap` in `browser.ts`) would let a post through, and the planner logs why it started.
**Why:** 2 scheduled runs met "Krypt Marketo isn't running" on every call. 3 of 23 extra runs were refused at the Post click; the AI's notes count five such starts. The source's planner (`shared/extraRuns.ts`) does count recorded Post clicks, so I could not find the cause: either 1.4.4 differs, or the planner reads another profile's data. That needs a test.
**Saves:** $3.66 in six days here, and two lost scheduled runs.

### 8. Less reading at the start
**What:** In get_today: give the style how-to only when a reel is due this run (2,000 characters), group "Metrics due" by reel instead of repeating each title (1,650), drop the "Order" paragraph in autopilot runs because the run prompt already says it (1,300), drop expired user rules, and for extra runs leave out the goal text, the metrics list and most of the last report. In get_performance: leave out empty fields ("— reach · hold — (—s of 29s) · skip —" is on every row). In the run prompt: get_performance, get_playbook and krypt_tools only when this run makes a reel. Give get_reel a short "ready to post" form.
**Why:** 5 scheduled runs read get_performance (15,300 tokens each) and made no reel. Text read first is re-read about 100 times.
**Saves:** 10,000 to 15,000 tokens in runs with no new reel, 25 to 45 cents (5 to 8%). The hub trimmed fixed text once already (2026-11-21); this is the next layer.

### 9. One call to post
**What:** A `post_reel` tool: reel, platform, title or caption; the hub does every step and returns the link. Start with YouTube, because `electron/shortsPost.ts` already does it for clips with no AI (`postShort`); it only needs the AI's title and description passed in. Then Pinterest and TikTok. First small step, today: let browser_attach_reel open the platform's tab itself (`toolAttach` in `electron/browser.ts` calls `withTab` without the open flag, hence "isn't open in Chrome" 7 times). Later: let a scheduled run queue a ready reel with its caption, and the hub posts it when the gap allows, with no extra run at all.
**Why:** YouTube takes 14 calls and 3 minutes a post, Pinterest 13 and 3.5 minutes. Posting is 10.7 of an extra run's 28 calls.
**Saves:** about 58 cents per YouTube post in a scheduled run, about 29 cents of a 98 cent extra run. `shortsPost.ts` has never run live, so this is the idea with the most testing in it.

### 10. Give the AI's notes a home in the hub
**What:** A `note_problem` tool (platform, what happened). The hub keeps a short list per platform (about 1,200 characters, newest first), shows it in get_warmup_plan for that platform only, shows it to the user on the Dashboard, and puts it in Export logs. Ship Krypt's own tested list with each release. Then start Claude Code runs with its own memory off (`CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, https://code.claude.com/docs/en/memory).
**Why:** Claude Code keeps a private notes file for these runs. It is 36,500 characters, grows about 3,000 a day, and is read whole in 31 of 40 runs: 22% of an extra run's new tokens. It holds real bug reports nobody saw: the X thread bug since 2026-11-22, the extra-run bug five times, TikTok likes undoing themselves for 16 days, Facebook reels not appearing for 14 days. Other AI apps have no such file and learn it all again every run. No server is needed.
**Saves:** about 15 cents per extra run (15%) and 28 cents per scheduled run.

### 11. A lighter start for Claude Code runs (needs a test)
**What:** Start runs with the built-in tools they never need removed (`--disallowedTools` with plain names takes a tool out of the AI's view) and with `--disable-slash-commands` (https://code.claude.com/docs/en/cli-reference).
**Why:** Before the first hub call the context is 37,000 tokens. The 16 built-in tools are 45,500 characters (PowerShell alone 10,000) and the skills list 17,000. The hub's own part is small. Today the run line in `autopilot.ts` only says which tools need no approval.
**Saves:** my estimate is 12,000 tokens off every step: about 29 cents a scheduled run (5%), 9 cents an extra run (9%). It also ends the shell calls. I did not run it; the skills list on this machine is likely longer than most users'.

### 12. Tell the AI what the next comment needs, and show a skipped half
**What:** Where a comment box is on the page, add one line: "Next comment: start with a capital, under 60 characters, not starting with 'the' or 'yeah'". On the Dashboard, flag a run whose engagement counts are zero while its goals were not, with the AI's stated reason.
**Why:** 20 refused comments, 15 for reasons the hub knew and the AI did not (`textProblems` in `shared/humanText.ts`, called from `browser.ts`). Two runs skipped engagement on purpose and the only trace was a line in the report. Whether to word the check differently is the owner's call; I cannot say it would change what an AI decides.
**Saves:** about one step a run.

## What I did not propose
No caps, no server, no change to voices or to how comments should read. Idea 2 warns the user when their numbers do not fit; it does not cut them.

## Limits of this report
One machine, one set of accounts, one AI app, six days. Token shares per tool are worked out from how much the context grew after each call, so they are close, not exact. The dollar savings assume the same number of steps; ideas 1 and 2 will change that.
