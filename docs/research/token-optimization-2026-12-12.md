# Token usage: where it goes and what to cut (2026-12-12)

Research only. Nothing in the repo was changed. Five researchers measured the real run transcripts. This pass checked every idea against the code and spot-checked the numbers. The scripts are in `C:\Users\Krypt\AppData\Local\Temp\claude\s\683606891298\scratchpad\tokswarm\`. The editor's own checks are `verify.js` and `verify2.js`, and their output is `verify_out.json`.

Prices are the Opus 5.5 API rates fitted to Claude Code's own cost record: read $0.20/M, 5-minute write $5/M, 1-hour write $8/M, output $20/M. On a subscription plan these dollars only show how heavy a run is relative to others. They are not money the user pays.

**Labels:** CONFIRMED means the code path was read and the counts were re-measured in the transcripts. The saving itself is still a projection unless it says "measured". ESTIMATE means the numbers are reasoned, not measured.

---

## 1. Where tokens go today

These are the 4 newest scheduled runs, all with helpers: fd2897a5, 1a6708ac, 2196683a and 374f7262, each with its main session and every subagent. Each figure is the average of one run. The skeptic re-measured all of them (`verify.js`).

| | Per run (avg of 4) | Share of API-equivalent cost |
|---|---|---|
| API calls | 276 (main 64, helpers 211) | |
| Cache reads | 25.7M tokens (main 12.2M, helpers 13.5M) | **44%** ($5.15) |
| Cache writes | 0.69M (0.45M at 5m from helpers, 0.23M at 1h from main) | **35%** ($4.12) |
| Output | 126k (36% of it thinking, effort "high" on every call) | **21%** ($2.53) |
| Total | | **$11.80** (range $6.49-14.79) |

What fills the re-read context:

| What | Size | Share of cache reads (approx.) | Status |
|---|---|---|---|
| Fixed prefix in every helper call: built-in tools 31.7k chars (PowerShell 10.2k, Agent 5.4k, Bash 4.8k, Grep 3.4k, ...), skills list 18.6k, MCP instructions 6.8k (Krypt Editor's 4.1k of them), deferred tool names 11.6k (81 are Krypt Editor's), agent list 3.9k | about 24k tokens before any work, plus about 9k of marketo schemas after ToolSearch | **about 50% of helper reads, about 27% of all reads** | CONFIRMED |
| Fixed prefix in main calls: the same, plus Workflow 5.7k, ScheduleWakeup 4.7k, ReportFindings 2.4k and ListAgents 2.0k | about 35.6k tokens | about 19% of main reads | CONFIRMED |
| Browser answers (listings) | about 433k chars a run, 2.0k chars on average, 873 answers in 4 runs | about 20-22% of reads, about 28% of writes | CONFIRMED |
| Hub reads held in main: get_overview about 31k chars, get_today about 27k, list_formats {style:town} about 20-25k (called 2x), list_presets {preset:town} 30k, get_performance 16-35k, get_reel, review_story | about 220k chars a run in main | about 12-15% of reads | CONFIRMED (sizes) |
| Main browsing itself: 5-40 browser calls a run at 91-233k average context | | 1a6708ac: about 9M of 30M | CONFIRMED |
| Auto-memory diary `marketo-platform-quirks.md` (69,854 chars) read by main | 59-72k chars when read (2 of 4 runs) | 0-1.9M a run | CONFIRMED |
| Reel making in main (create/update/review/render at 165-230k context) | update_reel inputs 43-77k chars a run | big share of main's 12.2M | CONFIRMED |

Navigation dominates the browser calls. 27 `browser_wait` calls a run, 103 of 109 of them right after another browser action, sit at 63.5k average context. About 8 browser calls go into each counted action (like, comment, post, follow).

Corrections to the researchers' baseline:
- Header lines are **12.9%** of browser answer chars, not 21.6%: the skeptic measured 12.9% and the listings researcher 13%. The footer and the GOAL block add about 10% more.
- "Main is 68% of reads" is true over 16 runs that include no-helper extra runs. In helper runs, main is **47%**.
- Helpers also carry the MCP server instructions (6.8k chars, Krypt Editor's included), not just main. That makes removing the editor worth more than the reads researcher counted.
- The agent list in helpers is 3.9k chars (agent_listing_delta), not 10.5k.

---

## 2. Kept ideas, ranked by saving per effort

All percentages are of an average helper-era run (25.7M reads, 0.69M writes, 126k output, about $11.80). The savings overlap, so they do not add up exactly (see section 5).

### 1. Strip the unused fixed prefix (built-in tools, skills list, Krypt Editor when no long video is due): CONFIRMED
- **Saving:** about 4.9M reads (about 19%) plus about 50-100k writes, so about $1.2-1.4 a run (about 11%). That is about 16k tokens off every helper call and about 19k off every main call. Helpers would start at about 8-9k tokens instead of about 24k.
- **Effort:** small. **Risk:** low-medium.
- **Files:** `electron/autopilot.ts`: `AIS.claude.args` (line 194), `runArgs()` (303), `pinnedArgs()` (143, which always writes `krypt-editor` into `run-mcp-<id>.json`), and the env lines next to `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` (422, 674, 1122).
- **How:**
  - Add `--tools "Agent,Read,Grep,ToolSearch,WebSearch,WebFetch"`. Keep Read and Grep: main uses them on large results that were saved to files.
  - Add `--disable-slash-commands`. It drops the 18.6k-char skills list and the Skill tool.
  - Set `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1` (drops Agent and the agent list in helpers), plus `CLAUDE_CODE_DISABLE_WORKFLOWS=1` and `CLAUDE_CODE_DISABLE_CRON=1`. All these names exist in the 2.1.346 binary and `--help`; their exact behaviour is not yet seen.
  - Add Krypt Editor to the run's MCP config only when long-form is on and a long video is due. No editor tool was called in the 14 newest sessions.
- **Checked:** `--allowedTools` today only pre-approves tools and removes nothing. Across 16 runs main used PowerShell 2x, Bash 2x (a `sleep 420` and an arithmetic call), Edit/Write 13x (all on the memory folder) and ScheduleWakeup 1x. Nothing a run needs. Verify on one run that `api-request-shape` shrank and that helpers still get ToolSearch and the marketo tools.

### 2. then_wait on click/open/press/scroll/type (fold the wait into the action): CONFIRMED
- **Saving:** about 25 fewer calls a run at about 65k context, so about 1.6M reads (6%), about 25k writes and a little output: about $0.5 a run. Measured: 103 of 109 waits in 4 runs came right after another browser action.
- **Effort:** small. **Risk:** low.
- **Files:** `electron/mcp/tools.ts` S.browser_click/open/press/scroll/type (about 925-936) and their handlers. `electron/browser.ts`: run the `toolWait()` body (line 4337) after the action, before `read()`.
- **How:** Add an optional `then_wait` (1-40 s). The wait is the same, with the mouse shift and the `watch` record, so pacing does not change. Answer at once if a dialog, a human check or a login/security URL appears. Do not allow it on Post/Send/Share clicks.

### 3. Listing diet: header, element lines and per-site noise: CONFIRMED
- **Saving:** about 140k chars a run (about 35% of browser answer text), so about 1.7M reads (7%) and about 65k writes (about 9%): about $0.65 a run. The listings researcher simulated this on the recorded text (`analyze3.js` I1+I2+I3).
- **Effort:** small. **Risk:** low.
- **Files:** `electron/browser.ts`: `read()` head (about 2283), `quotaLine()` (1848), `headExtras()` (956), `LIST_FOOT` (2391), `listing()` (2465), the `shorten()` markers (2451, 2455), `platformNote()` (3345). `electron/pageScript.ts`: `emit()` (about 723-749) and `walk()`.
- **How:**
  - Repeat the "Today on ..." quota line only when a counted number changes. In 945 of 1,245 answers only the minutes moved. Always show it when a limit is within about 20%.
  - Repeat the Run clock only after 5 or more minutes, or in its last 10.
  - Move `LIST_FOOT` (497 times in 4 runs) and the long diff markers into the tool descriptions. Fix the run prompt at `autopilot.ts:89` to match.
  - Cut URL queries over 80 chars.
  - Drop `-> href` where the link's last part is the name, repeats the line above, or is a menu item or tab. Strip the site's own host for tiktok, pinterest, threads and facebook. Drop `(collapsed)` and lone `·`/`•` lines. Skip TikTok's duplicate listitem rows.
  - Skip X's right column except on /explore and /search: 0 of 212 X clicks hit it. Skip X's Grok/Share/analytics buttons, TikTok's player controls, and YouTube Studio's "Learn more" and help-text buttons.
  - Move the GOAL block out of `browser_open` and into `get_overview {for}`. `notesGiven` is keyed `account|site`, so a YouTube helper with several channels gets it once per channel.

### 4. Main never browses (prompt rule): CONFIRMED (counts), ESTIMATE (saving)
- **Saving:** main made 5, 40, 7 and 10 browser calls in the 4 runs, at 91-233k context. Moving them to a helper at about 65k saves about 1.5M reads a run on average (about 6%), and 6-7M in a run like 1a6708ac. f7f260d1's main made 140 such calls.
- **Effort:** small. **Risk:** low.
- **Files:** `electron/autopilot.ts` `helperStep()` (113) and PROMPT.
- **How:** One sentence: "This session never calls browser_*. YouTube uploads, metrics and stats also go to a helper." The hub cannot tell main's MCP calls from a helper's, so this stays a prompt rule.

### 5. Read the plan meter Claude Code already sends (`rate_limit_event`): CONFIRMED
- **Saving:** none directly. This is how a $20 user sees "this run = N% of your week", and how pacing (idea 14) works. It also replaces the Usage page's Low estimate (2.28M reads, about $2), which is 3-5x too low.
- **Effort:** small. **Risk:** low. Parse defensively, because the event shape is undocumented.
- **Files:** `shared/aiUsage.ts` `readRunOutput`, `RunUsage`. `electron/usage.ts`. `electron/autopilot.ts` where runs go to `usage.addRun`. `src/components/AiUsage.tsx`. A Home notice.
- **How:** Read `unifiedWindows.*.utilization` and `resetsAt` from the first and last event of each run. 107 run logs carry the event. A grep for `rate_limit|utilization` in electron/, shared/ and src/ finds nothing.

### 6. Turn off auto-memory in runs; move the quirks into the hub rules: CONFIRMED
- **Saving:** 0-1.9M reads a run (average about 0.55M, 2%) plus about 18k writes when it is read, and it grows every run. In extra runs it reached 16-17% of the run (measured).
- **Effort:** small. **Risk:** low if the useful quirks are copied into `helperRules()` / PLATFORM_LINE first.
- **Files:** `electron/autopilot.ts` run.cmd/run.sh env (`CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, present in the binary). `electron/mcp/tools.ts` `helperRules()` (1186).
- **How:** Turning memory off also removes the reason to keep Edit and Write (idea 1). On customer installs the same diary would grow without limit.

### 7. Account-wide platform slots on Low and Medium: CONFIRMED (code), ESTIMATE (saving)
- **Saving:** in `get_today`, `N = tier.platformsPerRun` is applied inside `for (const a of d.igAccounts)` (tools.ts 2616, 2700+), so Low with 3 accounts makes 6 helpers, not 2. Each helper saved is about 3.5M reads, about 90k writes and 9k output (about $1.5). For a multi-account $20 user that is often half the run.
- **Effort:** small. **Risk:** each account is worked every 2-3 days. `runsFor()` already sizes goals for this.
- **Files:** `electron/mcp/tools.ts` get_today. `shared/aiUsage.ts` USAGE_TIERS. `shared/perf.ts` accountsPerRun (default 0).
- **How:** The tier sets `accountsPerRun` (Low 1, Medium 2) unless the user set their own. Also turn `compactPlan` on for Low and Medium. It already exists in perf.ts and defaults to off.

### 8. Seed-only list_formats for the second town story: CONFIRMED
- **Saving:** about 0.25M reads plus about 7k writes on runs with 2 town reels (3 of 6 recent runs). The second call is 24k of 25k chars identical to the first.
- **Effort:** small. **Risk:** none.
- **Files:** `electron/mcp/tools.ts` S.list_formats (434), the style branch (2033), `rulesWithSeed()` (1624).
- **How:** Add `seed_only:true`, which returns `townSeedText(dealTownSeed(...))`. Or append the next seed to render_reel's answer for town reels.

### 9. Small error trims: CONFIRMED (bugs), ESTIMATE (saving)
- **Saving:** about 1-2% a run.
- **Effort:** small. **Risk:** low.
- **How:**
  - `log_session`'s `network` enum (tools.ts 388) lacks `youtube`, and helpers call it with youtube and fail. Accept youtube or say so in the description.
  - When the open guard trips ("6 pages opened here in 2 minutes" / "opened 6s ago"), say exactly how many seconds to wait, so the AI calls one `browser_wait` rather than retrying.
  - Return the fix together with attach and render errors.
  - Do NOT auto-re-resolve stale refs for counted clicks such as Like or Follow (see refuted).

### 10. Reel-maker helper: take reel making out of main: CONFIRMED (context sizes), ESTIMATE (saving)
- **Saving:** the caching researcher's replay of the main sessions saved 7.2M, 11.7M and 3.3M reads on reel-heavy runs and 0-0.4M on runs with 1 or no reel. Net of the new helper starts that is about $0.5-1.9 a run (4-13%), and about 15% of reads on average.
- **Effort:** medium. **Risk:** medium. The helper needs the research facts word for word. Town quality (the user's top style) must be judged by the user. Series and owed parts must reach it.
- **Files:** `electron/autopilot.ts` PROMPT step 2 and `helperStep()`. Optionally a hub-written agent file `<autopilot>\.claude\agents\reel-maker.md` with a 1h cache, because `render_reel` blocks 3-7 min and a 5m helper cache would expire. Check that `--setting-sources` loads the project agents folder.
- **How:** Main: overview, today, plan, research. Then one helper per reel: list_formats, list_presets, create, review rounds, render, cover. It returns the id, caption and hashtags in 5 lines. This also absorbs ideas 11, 12 and 13 for the reel reads.

### 11. Slim hub reads for main: planner cut of get_overview, short get_performance, trimmed get_today and list_presets: CONFIRMED (sizes), ESTIMATE (saving)
- **Saving:** about 1-2M reads a run (4-8%). Smaller if idea 10 is built, because list_formats and list_presets then live in a short helper.
- **Effort:** small to medium. **Risk:** main writes captions, so the writing rules stay in the planner cut. Keep the full text for non-Claude apps.
- **Files:** `electron/mcp/tools.ts` get_overview (for: add `'planner'`, about 1903), `fullRules()` (1202), get_performance (S at 603: add `detail`), get_today (about 2605+), list_presets.
- **How:**
  - get_overview: drop about 14k chars of engagement, DM and platform rules when helpers are on.
  - get_performance: by default return next picks, the brief and the user rules. The test tables come with `detail:true`, and PROMPT step 8 asks for it.
  - get_today: give the user rules once (they repeat in get_performance), cut the 14-day list to 5 lines, shorten the 1,746-char Order paragraph.
  - list_presets: hide the voice, sfx, music and end-card fields (about 7k) and the repeated voiceNote (1.8k) unless `all:true`.
  - helperRules(): only this platform's DM line, the Krypt paragraph only when today has a KRYPT/BOOST line, and only the helper's own account (about 0.25-0.4M a run).

### 12. Custom helper agent ("platform-helper"), with effort medium as an A/B: ESTIMATE
- **Saving:** on top of idea 1: a fixed prompt (shorter briefs from main, about 5k output a run) and about 1k fewer tokens per helper call (about 0.2M). Medium effort on browsing turns could cut helper thinking 20-40%, about 12-23k output (about $0.25-0.45). Unmeasured.
- **Effort:** medium. **Risk:** not yet verified that `-p` with `--agents` lets main spawn the custom type, or that it can reach deferred MCP tools. Comment quality at medium effort is unknown. A/B one platform first. The user judged weaker runs worse before.
- **Files:** `electron/autopilot.ts` `runArgs()` (`--agents`), `helperStep()` (subagent_type).
- **How:** Tools are ToolSearch plus the marketo browser/log tools. Effort medium. `maxTurns` about 90 as a runaway stop. Keep main on `--effort high`, not the env var, because the env var would override the agent.

### 13. update_reel by beat patch: CONFIRMED (sizes), ESTIMATE (saving)
- **Saving:** update_reel inputs are 43-77k chars a run, at 3.4-7.5k output tokens per call. Patches cut about 15-25k output ($0.3-0.5) and about 0.5-1M reads in main.
- **Effort:** medium. **Risk:** a wrong beat index. Keep full replace as a fallback.
- **Files:** `electron/mcp/tools.ts` S.update_reel (450), handler (2091). `electron/store.ts` `updateReel()`: fields already merge by key, but town's `beats` field is one 15k-char string.

### 14. Cross-page numbering, snapshot diffs and an optional `list:'none'`: CONFIRMED (code), ESTIMATE (saving)
- **Saving:** about 0.7-1.1M reads plus about 30k writes a run, on top of idea 3.
- **Effort:** medium. **Risk:** the numbers must stay valid, because about 10% of clicks hit repeated side bar lines. `browser_snapshot` is the way back after compaction, so keep a `whole:true`.
- **Files:** `electron/pageScript.ts` `snap()` (706: resets the numbers on every pathname change). `electron/browser.ts` `shorten()` (2423), `toolSnapshot()` (3669: `wholeNext` forces a whole listing), click/press handlers.
- **How:**
  - Keep the numbers across single-page-app navigation, and show "side bar as before: [3]Home ..." as one line.
  - Diff `browser_snapshot` against a same-URL listing under 4 minutes old.
  - Let `list:'none'` on click/press return only the action line, unless a dialog, check or banner appears.

### 15. Budget pacing gate plus honest tier estimates: ESTIMATE (needs idea 5)
- **Saving:** avoids lock-out weeks. On 12-09, six runs in a row did $0 of work after the cap. Each full run turned into a post-only run saves about $9 (about 10M tokens).
- **Effort:** medium. **Risk:** a mis-parse could skip runs, so fail open.
- **Files:** `electron/autopilot.ts` (a `budget.txt` next to `ai-limit.txt`; the run.cmd hook already switches the model on ai-limit). `shared/extraRuns.ts`. `shared/aiUsage.ts` `tierRun`, `SAVER_READ`, `BASELINE_RUN`. `src/components/AiUsage.tsx`.
- **How:**
  - Ahead of fair share: post-only prompt. Behind with under 24h left: bonus runs.
  - A user-set reserve (default 20%), shown as the user's number.
  - Replace the minutes^1.5 estimate with a parts model: overhead about 1M reads; town reel about 4.2M; engage+post helper about 3.5M; watch/browse helper about 1.9M; metrics helper about 1.7M.
  - Price helper writes at 5m. The comment says every write is 1h, but 62% of writes are 5m.

### 16. Hub runs browse-only and watch-only sessions itself: CONFIRMED (helper costs), ESTIMATE (saving)
- **Saving:** each such helper is 29-38 calls and 1.7-2.1M reads, about $0.85-1.0. They were 2 of 4 helpers in fd2897a5 (about 26% of that run). Averaged over the odds that one is rolled, about $0.7-1.0 a run.
- **Effort:** medium. **Risk:** low for the accounts, because the session is read-only by definition. Vary the source (home, niche search, profile) and the length, stop on any check, and lock the tab against helpers.
- **Files:** `electron/browser.ts`: a `hubBrowse()` modelled on `kryptSweep()` (3573) / `kryptPassNow()` (3475) with `asHub()` (3644). `get_today` marks the platform "the hub does this one". `helperStep()` skips it.
- **Note:** this keeps the anti-ban browse-only (1 in 4) and TikTok-rest sessions at no AI cost, instead of cutting them.

### 17. post_short as an MCP tool, on top of shortsPost.ts: CONFIRMED (flow exists), ESTIMATE (saving)
- **Saving:** a Short takes about 20 calls today. About $0.6 a run when a helper uploads, about $1.7 when main does (1a6708ac).
- **Effort:** small to medium. **Risk:** `postShort` has never run live. Memory says it is waiting on the user's private test upload, so gate it on that. The cover attach, the AI-label choice and multi-channel switching must be inside the job.
- **Files:** `electron/shortsPost.ts`, a new tool in `electron/mcp/tools.ts`.

### 18. Cap writers' room rounds by tier, and "done is done" on Low/Medium: ESTIMATE, needs the user's OK
- **Saving:** about 1.8M reads plus 16k output per town reel at 1 round instead of 3 (about $1.2). Not stopping early could be 10-20% of a Low run, unmeasured.
- **Effort:** small. **Risk:** town quality is the user's top style and the gate was added on purpose. Make both tier defaults the user can raise. Keep "Do not stop early" (tools.ts 2632) for High and Max.

### 19. Judges as a tool-less agent: ESTIMATE
- **Saving:** 4-5 judge helpers a run, each paying about 26k tokens of cold writes. With idea 1 most of that prefix is already gone. The rest is about $0.2-0.3 a run.
- **Effort:** small (with idea 12). **Risk:** judge quality on a smaller prompt.
- **Files:** the `review_story` description (tools.ts 1034), `--agents`.

### 20. Hub-side feed, metrics, comment and inbox tools (feed_session, read_metrics, post_comment, inbox_digest, hub-side boost likes): ESTIMATE
- **Saving:** the hubwork researcher puts it at 276 down to about 90 calls a run, about -45%. The skeptic's view is about -25-35% on top of steps 1-2, because the digests add text back and the comments still need the AI. Biggest single piece: feed_session, about -110 calls, about $3 a run before the other cuts.
- **Effort:** large. **Risk:**
  - The pacing and limits stay hub-side, because `toolClick` and `toolScroll` enforce them for any caller.
  - Per-site item extraction breaks when a platform changes its layout. The tool must stop and say so, not guess.
  - Comments must stay AI-written from real item text, per the human-text rules.
  - Hub likes on #kryptcc across installs must keep their randomness.
- **Files:** `electron/browser.ts`, `electron/pageScript.ts` (a new `__mk.feedItem()`), `electron/mcp/tools.ts`, `shared/boost.ts`, `electron/ytChannel.ts`.

### Small add-ons (merged)
- Put the exact ToolSearch `select:` list into the helper brief and PROMPT (main makes about 4 ToolSearch calls a run).
- Have get_today print a ready helper brief per platform, so main writes 1 line instead of 1-7k chars.
- Together: about 2%, small effort.

---

## 3. Build order

**Step 1: quick wins (this week, all small, about 1 day each):**
1. Idea 1: `--tools`, `--disable-slash-commands`, spawn depth 1, editor only when due.
2. Idea 6: auto-memory off, after moving the quirks into `helperRules()`.
3. Idea 4: the "main never browses" prompt line.
4. Idea 2: `then_wait`.
5. Idea 3: the listing diet.
6. Idea 8: seed_only.
7. Idea 9: the error trims.
8. Idea 7: account-wide slots and compactPlan on Low/Medium.
9. Idea 5: the plan meter.

Check with one real run before and after (`verify.js` plus the run log). Watch for more `browser_snapshot` calls or failed clicks, which would mean the cuts went too far.

**Step 2: medium (next 1-2 weeks):**
- Idea 10: the reel-maker helper, with idea 11's slim reads for what stays in main.
- Idea 13: update_reel patches.
- Idea 14: cross-page numbering and snapshot diffs.
- Idea 16: hub browse sessions.
- Idea 17: post_short, once the user's test upload passed.
- Idea 15: pacing and the parts estimate.
- Idea 12: the custom helper agent, with effort medium as an A/B on one platform.
- Idea 18: tier defaults, only with the user's OK.

**Step 3: large (later):**
- Idea 20 in this order: feed_session first (biggest), then read_metrics, post_comment, inbox_digest and hub boost likes.
- Idea 19 rides along with idea 12.

---

## 4. Refuted or dropped

| Idea | Why |
|---|---|
| Stagger helpers so they share the cached prefix | Helpers already run one at a time (`helperStep`: "wait for it to finish before the next one"). The cold starts are the first helper of each kind and the 5m expiry after renders, not parallel spawns. |
| Cache lifetime as a lever for scheduled runs (5m main, or 1h helpers) | The replay shows 5m main costs more on render runs (+$0.09 to +$2.21). 1h helpers would add about $1-1.8 a run. The current split is right. |
| 5m TTL for post-only extra runs | It saves about $0.2 an extra run, but some extra runs wait or render and then cost more (c4c43e74 +$0.35). How plans weigh 1h against 5m writes is undocumented. Revisit after the plan meter (idea 5). |
| Lower the compaction window (100k) | Already tried: the AI lost its place. 150k stays. Compaction never fires on Max runs anyway. |
| Separate `claude -p` processes per platform | Worse than helpers: they would write at the 1h rate and repeat the full prefix. |
| Auto-re-resolve stale refs for counted clicks (Like, Follow, Save) | Could act on the wrong post. Allowed only for navigation clicks with an exact role and label match. |
| Skip a whole run "with nothing due" on Low/Medium | Engagement is always due (the user's priority), Low has one run a day, and Medium's second run rarely meets the 70% rule. Not worth it. |
| Push watch-only/browse-only platforms out of cheap tiers' slots | These are anti-ban measures (TikTok rests, 1-in-4 browse-only). Replaced by idea 16, where the hub runs them at no AI cost. |
| Default helpers to Sonnet/Haiku on Low/Medium | Conflicts with the user's tier decision ("all Opus or bigger", 2026-11-18). The user found Sonnet runs weaker, and Haiku was never tried on pages. Keep it as an opt-in for helpers that write nothing (uploads, metrics, watch-only), with the user's OK. |
| Kip on Sonnet by default | Same reason. Keep only the per-message cost line and the saver window for Kip (Kip used 205M reads on 2026-12-08, about 5 runs' worth). |
| `--max-budget-usd` per tier | It only guards bad runs and can stop mid-post. The API-dollar figure is not the plan meter. Idea 15's pacing does this better. |
| Codex/OpenCode fallback when Claude is capped | Not a token cut, and untested with Marketo. Product decision, out of scope here. |
| "Header lines are 21.6% of browser text" | Re-measured at 12.9-13%. The idea still holds, with the smaller number. |
| Fixed-instruction text "only in main" | Wrong: helpers carry the same 6.8k MCP instructions. This raises idea 1's saving. |

---

## 5. What a $20 plan can run a day

Basis (ESTIMATE): Krypt's own Max-20x week went from 0 to 21% on about $102 of runs plus his own chats. If Pro is about 1/20 of Max 20x, as advertised, a Pro day is roughly $3.5-10 API-equivalent, about $6 in the middle. Idea 5 replaces this guess with each install's real meter.

| | Today | After step 1 (quick wins) | After step 2 |
|---|---|---|---|
| Full Max-style run (7 platforms, 2-3 reels) | about $11.8, 25.7M reads (measured) | about $8-9, 16-17M reads (reads -35%, writes -15%, output -5%; ESTIMATE, overlaps counted once) | about $6-7 |
| Low tier day (1 run, 1 reel, 2 platforms, 1 account) | about $5-8, 11-13M reads (parts estimate; the Usage page says about $2) | about $3.5-5 | about $2.5-3.5 |
| Low with 3 accounts | about $12-17 (6 helpers, the per-account slot bug) | about $3.5-5 (idea 7: 2 helpers) | about $2.5-3.5 |
| Post-only extra run | about $0.9 median (measured) | about $0.6 | about $0.5 |

- **Today:** a $20 plan fits about one Low run a day at best, and not with several accounts. Medium (2 runs, 4 platforms, 2 reels) is about $25-30 a day, a Max-5x load, though its card says "a $20 plan with room to spare". Fix the label with idea 15.
- **After the quick wins:** one Low run plus one post-only extra run a day fits most $20 weeks.
- **After step 2:** Low plus 2 extra runs, or a light Medium, fits.

Check all of these against idea 5's meter before showing any of them in the app.
