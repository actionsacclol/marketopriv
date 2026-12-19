# Token usage and plan spend: where it goes now and what to do (2026-12-18)

Research only. Nothing in the repo or the hub's data folder was changed. Six researchers read the real run logs, Claude Code's session files and usage.json, and a skeptic checked every idea against the code. Their scripts are in `C:\Users\Krypt\AppData\Local\Temp\claude\s\683606891298\scratchpad\tokens\` (and `forensics\`).

**Prices.** Dollars are Opus 5.5 API prices: read $0.20/M, 5-minute write $5/M, 1-hour write $8/M, output $20/M. On the Max plan nobody pays these dollars. They only show how heavy something is. Our own dollar figures land within 1% of usage.json's cost column.

**Dollars to plan.** In hours when only the autopilot was running, 1% of the weekly plan was about $13 of use (measured fit; other fits give $7-20). So a whole Max week is about $1,300-1,500 of API-priced use. Rule of thumb: **saving $1 on every scheduled run (4 a day) is about 2 points of the week.**

**Labels.** MEASURED = counted in the logs. ESTIMATE = reasoned from those counts.

---

## 1. Where a run's tokens go now

The 8 quick wins from 2026-12-13 worked. MEASURED over 16 scheduled runs, 20 extra runs and 107 helpers since then:

| | 2026-12-12 report | Now |
|---|---|---|
| Cost of a scheduled run | $11.80 | **$6.45** (median $6.70) |
| Cache reads a run | 25.7M | 12.0M |
| API calls a run | 276 | about 186 |
| Main session's starting size | 35.6k tokens | 13.4k |
| Helper's starting size | about 24k | 7.2k (median) |
| Extra run | about $0.66 | $0.55-0.69 (60% of it is main's 1-hour write) |
| Autopilot a day on Max | | about $28-30 |

Where the $6.45 goes now (MEASURED): writes 41%, reads 37%, output 23%. Main is 40% of it, helpers 60%. Writes are now the biggest part, so "shorter text that gets carried along" matters more than before.

The biggest items in a scheduled run (ESTIMATE, built from measured shares):

1. **Each helper's fixed start: about $1.2 (18%).** Prefix, the tool schemas ToolSearch loads (about 8.4k tokens) and get_overview for the platform (about 6.8k tokens).
2. **Main's 1-hour cache write of its own growing context: about $1.1 (17%).**
3. **Browser answers in helpers: about $1.1 (17%).** About 308k characters a run. YouTube Studio pages alone are 34% of all browser text. A YouTube helper costs $1.4-1.5; other platform helpers $0.66; watch-only helpers $0.47.
4. **Main's opening reads (get_overview, get_today, get_performance, list_formats, list_presets): about $0.71 (11%).** 41% of main's context.
5. **Thinking: about $1.5 a run.** About 72% of output tokens are hidden thinking. Runs inherit the user's own `effortLevel: high` from `~/.claude/settings.json` (Opus 5.5 defaults to medium).

Small leaks found (MEASURED):
- get_today carried the same diorama + reddit2d how-to (9.6k characters) in all 8 runs checked. Those styles were made in only 2 of 8.
- YouTube helpers call get_reel about 10 times a run only to find each video's link (52 of 60 get_reel calls are followed straight by browser_open).
- Main still closes every account's tab at the end. The hub already does this itself after every run ("closed 0 tab(s)" in marketo.log). In an extra run that last step is 28% of its reads.
- 9 of 20 extra runs posted nothing. X's "compose dialog did not open" happened 17 times in 8 runs. The 12-18 09:01 run spent 45 minutes and $3.41 and posted nothing.
- 56 of the 102 hub tools were never called in December runs.

**Today's Token saver does almost nothing.** It only sets a 150k compact window. Since helpers came in, main passes 150k in only 4-5 of 17-19 runs. Simulated, it saves about $0.09 a run and each compaction costs about $0.35: net about $0. The Usage page still promises "about 55% fewer re-reads". That number came from the old runs without helpers and was never measured (0 of 272 usage rows ran with the saver).

**The Usage page numbers are partly wrong (MEASURED).**
- Kip is counted about 10-19 times too high. Each message adds Claude Code's whole-session total again. The 12-13 Fable Kip row is exactly 11 x 15,662,904. "Kip used 205M on 12-08" in the old report was really 46.6M. Kip's cache writes show as 0, though they are 47% of its cost.
- Runs with background helpers keep the last result line. The 12-18 13:16 run lasted 31 minutes and shows "6 turns, 0 minutes".
- Each run's "plan share" is the meter rise until the next run, so it also counts the user's own use in between. The 12-14 17:09 run ($7.08) is charged 13 points.

---

## 2. Why the week ran out on 12-16

**The autopilot was not the main cause (MEASURED).** For 12-11 to 12-16, all Claude Code use on this computer came to about $1,165-1,210 at API prices:

| Who | Share |
|---|---|
| The user's own dev sessions in the marketo folder | 63-65% (about $750-790; one long session averaged 198k context and started 153 subagents) |
| Autopilot runs | 17-18% (about $200) |
| hornbotv2 (another project) | 16-18% |
| Kip | about 1% |

**Something outside this computer used a big piece of the week.** On the night of 12-14 to 12-15 (meter readings 0.39 at 13:27, 0.59 at 21:00, 0.80 at 09:23) the meter rose about 41 points with only about $130 of local use, $5 of it autopilot. That is not in any session file here. It was most likely claude.ai, the desktop app, a cloud session or another machine. We cannot see what it was.

**What it cost.** Every run from 12-16 17:05 to 12-17 21:29 failed with 0 tokens: 6 scheduled runs and 4 extra starts. The scheduled ones started twice, because the run script retries on the Sonnet backup, which cannot help with a weekly limit.

**There were warnings, and the hub ignored them.** Claude Code's own event said "allowed_warning, past 75%" from 12-15 09:23. A simple 24-hour-slope forecast on the stored readings would have said "runs out 12-16 about 17:40" at 12-14 21:00. The real run-out was between 15:22 and 17:05 on 12-16, about 44 hours after that warning.

**What the autopilot alone uses.** A scheduled run is about 0.5% of the week (range 0.3-1% depending on the fit). A Max day (4 scheduled + about 4 extra runs) is about 2-2.3% of the week, so 13-16% a week. On its own the autopilot would take 6-7 weeks to use up one week's plan.

**So cutting run tokens barely moves the meter for this user.** A 20% cut in run tokens is about 3 points of the week. Pacing the runs alone would have moved the 12-16 run-out by only about 4 hours. For Krypt the real levers are the warning and his own sessions. For $20-plan customers, whose runs are most of their use, run tokens and pacing are the main lever.

Also worth knowing: earlier weeks left plan unused, about 16% at the 12-04 reset and 30% at the 12-11 reset.

---

## 3. The ranked plan

Savings are per scheduled run of $6.45 unless it says otherwise. They overlap a little, so do not add them up exactly. If everything in groups B and C were built, a scheduled run would drop by roughly 20-30% (ESTIMATE), about 3-5 points of a Max week.

### A. Token saver upgrades

**A1. Pin the run's effort level instead of inheriting the user's own setting.** (Ideas 27, 28)
- Change: `electron/autopilot.ts` runArgs() adds `--effort <level>` (checked in probeClaude() like `--tools`). Add `CLAUDE_CODE_SUBAGENT_EFFORT` to CC_ENV so helpers can have their own level. Add effort and helperEffort to USAGE_TIERS in `shared/aiUsage.ts`.
- Saving: $0 for this user at today's levels (Max keeps "high", which is what runs get now). Helpers on medium would save about $0.2-0.35 a run (3-5%, the cut ratio is unmeasured).
- Effort S. Confidence: high that it works, low on the saving.
- What the user loses: comments, captions and stories may get a little worse on medium. The user rated weaker runs worse before, so try helpers on medium for a few runs and let the user judge. The model stays Opus.
- Side win: customer installs stop picking up whatever their own settings say. On this machine a Fable run would pick up "xhigh" today without anyone choosing it.

**A2. Rebuild the Token saver as levels, and make the Usage page honest.** (Ideas 4, 28, 29)
- Change: AutopilotSettings.saver becomes off / lean / strong.
  - Lean: helpers on medium effort, a 200k compact window only as a safety net, lean reads (group C).
  - Strong: Lean plus main on medium effort, extra runs off (already happens with the saver), and Low's account and platform caps.
  - Rewrite the Usage page text (`src/pages/Usage.tsx` 105-108, `src/components/AiUsage.tsx` 194/243) to say what the level does. Replace SAVER_READ = 0.45 (`shared/aiUsage.ts:219`) with measured figures and label it "estimate until measured".
- Saving: no new saving of its own. It is the frame for A1 and group C. The honest page matters: today the Low and Medium tier cards (with the saver) understate run cost by about 2 times.
- Effort M. Risk: quality on Strong; fewer accounts a run means each account is worked every 2-3 days.
- Also check `autopilot.ts:1325`, which turns extra runs off whenever the saver is on.

**A3. Token saver for Codex, OpenCode and Krypt Code.** (Idea 32) Low priority. No such run has ever been measured and the option names are unverified. Probe each CLI first. $0 for this user.

### B. The hub does more itself

**B1. Post YouTube Shorts by the hub.** (Idea 21)
- Change: expose `electron/shortsPost.ts` postShort() as an MCP tool (post_short {id, handle, visibility}). First make it handle the AI label, the cover, made-for-kids and channel switching, and stop on any dialog it does not know. It was built for stream clips and answers "No, AI wasn't used" today.
- Saving: about $0.4-0.6 per run that uploads a Short (the upload flow is about 29 calls per YouTube helper; net of a possible cache expiry while the tool waits).
- Effort M. Confidence medium. It has never run live, so gate it on the user's private test upload.
- What the user loses: nothing if it works; the AI still writes the title and caption.

**B2. The hub writes each helper's brief; main sends a one-line Agent prompt.** (Ideas 11, 9)
- Change: get_overview {for, handle} (`electron/mcp/tools.ts` near 2030) returns that platform's get_today lines plus the fixed orders now in helperStep(). `autopilot.ts` helperStep() (124-129) stops saying "Write its prompt yourself, complete". Keep a short note field for run-specific orders. Same for writers' room judges.
- Saving: about $0.2-0.25 a run (3-4%). Main's Agent briefs are about 24.7k characters of output a run.
- Effort M. Risk: main loses free-form briefing; the note field covers it.

**B3. Hub runs the watch-only and browse-only sessions itself.** (Idea 23, stage 1)
- Change: a new browser.ts job modelled on kryptPassNow/kryptSweep under asHub, with the same pacing (7-16 s gaps, mouse moves, stop on any check). get_today marks those platforms "the hub does this one" and helperStep() skips them.
- Saving: about $0.33 a run (12 watch-only helpers at $0.47 over 17 runs, MEASURED base).
- Effort M. Stage 2 (the hub scrolls and returns a digest, the AI picks likes and writes comments) saves about $0.5-0.9 more but is effort L and needs the user's OK; he postponed hub-run liking before.

**B4. Put each due reel's link and title in get_today's "Metrics due" line.** (Ideas 2, 12, 22)
- Change: `tools.ts:3093` says "Open each (get_reel has its link)". Print linkOn(r, site).url and a short title instead; it is already computed in that loop. Optionally let record_reel_metrics take a list (+$0.05).
- Saving: about $0.17-0.25 a run (3-4%).
- Effort S. Confidence high. Risk: almost none; get_today grows about 1k characters.

**B5. Drop the "browser_close for each account" last step.** (Idea 20)
- Change: delete `autopilot.ts:111` and the same sentence at 1208 (extra runs). main.ts:885-902 already closes run tabs after every run and skips uploading tabs. For helpers, close the tab inside log_session; keep YouTube's explicit close (channels share a tab).
- Saving: about $0.15 a scheduled run and $0.07-0.10 an extra run, about $0.8-1.1 a day on Max (3-4%).
- Effort S. Confidence high. Risk: tabs stay open a few seconds longer.

**B6. Chain clicks (like + save + next in one call) and a "watch to the end" wait.** (Idea 24)
- Change: browser_click takes a list of refs; every click still goes through toolClick with its own gap and checks; the chain stops at any refusal, dialog or page change; Post/Send clicks never chain. then_wait gets "end" (capped about 60 s).
- Saving: about $0.1-0.18 a run (2-3%). How often the AI would chain is a guess.
- Effort S-M. Risk: a wrong number acts on the wrong post; allow only refs from the current listing. Pacing stays the same.

**B7. Fix the two posting flows that burn whole runs, and stop retrying blocked platforms.** (Ideas 5, 6, 40)
- Change: find why X's compose dialog does not open (`browser.ts:4910/5119`). Keep a per-account "blocked" mark (signed out, channel not in the Google account, human check) and skip it in postsOwed() (`shared/extraRuns.ts:69`); clear it on any signed-in page. After a zero-post or NEEDS YOU extra run, allow 1 try, not 2, and keep the count on disk.
- Saving: about $0.5-1.3 a day (ESTIMATE). Over all time, 23 of 119 extra runs posted nothing ($10.6 of $106); 12 were one signed-out Instagram account.
- Effort M (X cause unknown), S for the blocked mark. Risk: a platform the user just fixed waits for the next run.

### C. Smaller answers

**C1. Lean reads for extra runs.** (Idea 15)
- Change: extra-run prompt step 1 calls get_today first (extra mode returns only the EXTRA RUN line, ready reels and this run's platforms), then get_overview {for: site} instead of the full 36k-character get_overview.
- Saving: about $0.15-0.2 an extra run, $0.6-0.8 a day (2-3% of a Max day).
- Effort S. Confidence high. Risk: if an extra run makes a reel, list_formats {style} carries the making rules.

**C2. Planner cut of main's opening reads.** (Ideas 1, 14)
- Change: with helpers on, get_overview without `for` drops the engagement, DM, Krypt, per-platform and page-quirk blocks (helpers get those). get_today prints "Style for the next reel: X (list_formats has its rules)" instead of the full how-to. get_performance puts its test tables behind detail:true. Keep the full text for AI apps without helpers.
- Saving: about $0.25 a run (4%).
- Effort M. Risk: main still writes captions, so the writing rules stay word for word.

**C3. Slim each helper's get_overview.** (Idea 13)
- Change: helperRules() (`tools.ts:1243`) and the for-branch: only the helper's own account, only this platform's DM line, no tag line on X/Threads, no Content Rewards when no campaign is live. Shrink the 3,083-character Krypt block to about 300 and move its how-to into the KRYPT lines on the days they are due.
- Saving: about $0.08-0.11 a run. Effort S.

**C4. Trim the loaded tool schemas.** (Idea 17) The `site` parameter text is 416 characters repeated on 8 browser tools; cut it to about 90. Shorten then_wait, create_reel's preset list and the long log/record tool texts. Keep every rule, remove repeats. About $0.08-0.12 a run. Effort S.

**C5. A lean MCP connection for runs.** (Idea 16) pinnedArgs() passes the shim's existing --skip-tools for settings-only and Kip-only tools, plus switched-off features. A short server instructions text for unattended runs. Never skip make_hook_variants or record_votes. About $0.08-0.1 a run for Claude; more for AI apps that list every tool. Effort S.

**C6. Keep diffs after then_wait.** (Idea 25) toolWait (`browser.ts:4654-4662`) forces a whole page and resets the limits and clock lines. Diff against the page the AI last saw instead. 253 of 863 then_wait answers could have been diffs (simulated). About $0.10 a run. Effort S.

**C7. Small listing trims.** (Ideas 10, 26) Do not reprint the clock and limits lines after a then_wait unless they changed; show the X "page looks different" warning and the Boost paragraph once per session; skip X's trends block outside /explore (keep "Who to follow", it gets clicked); skip Studio help text. About $0.08-0.17 a run together. Effort S.

**C8. Drop Grep from runs.** (Idea 18) `autopilot.ts:363` RUN_TOOLS. Main used Grep 3 times in 8 runs; helpers never. About $0.07 a run. Effort S.

### D. Pacing against the plan

**D1. A weekly limit stops runs; it does not trigger the backup model.** (Idea 37)
- Change: limitBlocks() (`autopilot.ts:1822`) and the run script (523-545): on a weekly or plan-wide limit, skip runs and extra runs even with a backup model, and do not retry on Sonnet. Take the reset time from the event's resetsAt, not from "resets 6am". Failed starts do not use up the day's extra runs.
- Saving: 0 tokens; about 10 pointless starts and 6 retries per lost stretch.
- Effort S. Risk: none, as long as a model-only limit ("your Fable limit") still uses the backup.

**D2. Plan forecast and warning on Home, Discord and the Usage page.** (Ideas 33, 35)
- Change: a pace() function in `shared/aiUsage.ts`: share of week used vs share of calendar gone, 24-hour slope, projected run-out, runs that would fail. Read status and surpassedThreshold too. get_today reads the running run's own rate_limit_event (line 5 of its log) for a fresh reading at no cost. Keep planTier from `claude auth status` (already run by the hub). Warn once per level through notices.add and the Discord webhook, e.g. "Your Claude plan is at 80% with 2.9 days left. At this pace it runs out Wed about 19:00. Runs used about 14% of this week; the rest was other use."
- Saving: 0 tokens. The backtest warned about 44 hours before the 12-16 run-out.
- Effort S. Risk: a false alarm on a heavy day; need 2 readings or 20 hours of history. Information only, never blocks.

**D3. Fix the run-vs-everything-else numbers.** (Ideas 0, 30, 36)
- Change: planShares() (`aiUsage.ts:66`) gives each run cost x k (k learned from quiet hours, about 0.07-0.08% per $ on max_20x) instead of the meter rise until the next run. The Usage page shows "Autopilot runs about X% of this week, other use of your plan about Y%".
- Effort S. This would have shown the user that runs were only about 17% of the capped week.

**D4. Pace runs to the week.** (Ideas 34, 39, 41, and idea 0's reserve gate)
- Change: levels worked out when get_today is called. Ahead by 10+ points or run-out forecast before reset: extra runs pause, the next lighter tier's caps apply. Above the user's reserve: scheduled runs become post-only. Status "rejected": skip until the reset. Behind pace with under 24 hours left: offer the unused plan (opt-in).
- Saving: about 2% of a week for this user (simulated: about 4 hours later on 12-16). Bigger for $20-plan users (unmeasured).
- Effort M. Build after D1-D3.
- What the user loses: fewer posts and less engagement on weeks that run ahead. Engagement is half the job for this user, so it must be a visible switch, the reserve must be his number, it must fail open on a bad reading, and every level must show on Home.

**D5. Check that each tier fits the plan.** (Idea 38) With planTier known, the Usage page and wizard say "Medium is about 115-140% of a Pro week" if that is what the measured parts say. The Pro week size is a guess until a Pro install reports its meter. Fold into A2 and D2.

### E. Kip and other spend

**E1. The user's own sessions: no code, the biggest lever on the week.** (Idea 31)
- (a) Find what used about 40 points on the night of 12-14 to 12-15. It is not on this computer.
- (b) In long dev sessions: `/autocompact` around 250k (it compacts near 367k today), `/clear` between unrelated tasks, and effort medium for routine work. A simulation gives about 10% of that session's cost, about 3-5 points of a week.
- (c) Swarms like this one cost real plan. Keep them for big questions.
- Note: if the user lowers effort in his own settings, runs inherit it until A1 pins it.

**E2. Fix the Kip and run rows in usage.json.** (Ideas 7, 19, 46)
- Change: `electron/kipEngines.ts:140-147` sends result.modelUsage, which is the whole session's total after --resume. Sum this turn's assistant usage (deduped by message id) or subtract the last saved total. Pass cache writes as their own field (`electron/usage.ts:74-90` drops them today). `shared/aiUsage.ts` readRunOutput (256-309): take the longest duration and add up turns across all result lines.
- Effort S. No token saving, but the Usage page and any pacing need true numbers.

**E3. Kip starts fresh after an hour idle or a model switch, and compacts at 150k.** (Ideas 42, 8, 43)
- Change: `electron/kip.ts` send() resets the session when the last message was over 55 minutes ago and the context is over about 60k, or the model changed; the new session gets a recap (last 10-15 messages with reel ids, about 3k tokens). Kip's spawn env gets CLAUDE_CODE_AUTO_COMPACT_WINDOW=150000 always.
- Saving: replay of the real Kip session: $39.8 to about $20.7 (-48%). Kip is about 1% of spend, so about $6-9 in a chat-heavy week, under 1 point. Kip's chat is sitting idle at 143k right now: the next message rewrites it (about $1.1) unless this is built.
- Effort S-M. Risk: after an hour away Kip forgets what is not in the recap. Standing rules already live in the playbook.

**E4. Give Kip the same trims as runs.** (Idea 44) `kipEngines.ts:112-118` adds `--tools ToolSearch,WebSearch,WebFetch,Read`, `--disable-slash-commands` and CC_ENV. Kip starts at 30.5k tokens against 11.4k for a run. About 8% of Kip. Move Kip's 2 auto-memory notes into the playbook first. Effort S. Kip loses shell and file editing, which it should not use anyway.

**E5. Button jobs as one-shot sessions.** (Idea 47) Update brief, Style maker and Long videos go into Kip's long chat today (`Training.tsx:603`, `StyleMaker.tsx:99`, `LongVideos.tsx:152`). Give them a fresh session each. Saving unmeasured; much smaller after E3. Effort M.

**E6. Lower priority.** Kip hands browsing to helpers (idea 45, about $2-4 over 3 weeks; the user likes watching Kip work live). API-key chat keeps history append-only and sends fewer schemas (idea 48, customers only). A ToolSearch select list for Kip (idea 49, negligible).

---

## 4. Refuted or duplicate ideas

- **Today's compact window as the saver:** net about $0 since helpers (main rarely passes 150k; each compaction costs about $0.35).
- **A 100k window:** net negative, and it broke a Haiku run before.
- **Cap web searches:** 0.8 WebSearch calls a run.
- **MAX_MCP_OUTPUT_TOKENS:** the largest main result is about 36k characters; nothing to cap.
- **--max-turns:** no runaway seen (max 92 calls in a helper).
- **Turn off agent progress summaries:** $0-0.04 a run.
- **Cap writers' room readers:** each reader is about 8k context and $0.06-0.17. Capping rounds needs the user's OK and is a quality call, not a token one.
- **Kip's "an autopilot run is going" line breaks its cache:** no, those messages wrote only 472-726 tokens.
- **Deferred tool loading:** already on for runs.
- **Read the meter at the end of each run (idea 30):** the event is mostly sent only once at the start (0 of 6 runs on 12-18 had a second one). Covered by D3's cost x k.
- **Step Max from Fable to Opus when ahead (idea 39):** every run since 12-13 is already Opus; part of D4.
- **Offer the leftover week (idea 41):** part of D4.
- **Duplicates:** 3 (= 13 + 17), 9 (= 11), 12 and 22's link part (= 2), 14 (= 1), 19 and 46 (= 7).
- **Refuted earlier and not re-proposed:** cache TTL changes, staggering helpers, cheaper models by default (the user wants Opus or bigger on every tier).

---

## 5. Three things to build first

1. **Plan protection (D1 + D2 + D3 + E2), all small.** Weekly limit stops runs instead of retrying on Sonnet; a forecast and warning on Home and Discord; honest "runs vs other use" and Kip numbers on the Usage page. This targets what actually emptied the week. It would have warned about 44 hours early and saved 10 dead starts.
2. **The small run trims (B4 + B5 + C1 + C6 + C8), all effort S.** Links in "Metrics due", no closing step, lean extra-run reads, then_wait diffs, no Grep. About $0.5-0.6 a scheduled run plus about $1.5 a day on extra runs: roughly 10-12% of autopilot spend, about 1.5-2 points of a Max week.
3. **The hub writes the briefs and main reads less (B2 + C2).** About $0.45 a run (7%), with no change in what the runs do. Next after that: post_short once the user has done the private test upload (B1), and the Kip fixes (E3 + E4), which are cheap.
