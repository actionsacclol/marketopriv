# Seeing what installs achieve, and why the follows are low

Date: 2026-11-29. Research only. No source file was changed, the app was not started, no account was touched.

Two questions:

1. How can the owner see what installs are achieving, honestly and with consent, with no Krypt server and accounts staying on the user's computer?
2. Why did about 1,000 downloads bring only a couple of followers, what else lifts that, and what is the risk to Krypt's own accounts?

Where I say "guess" I mean it: there is no data yet. That is itself the main finding of part 1.

---

## The three things that matter most

1. **The released version (1.4.4) only asks the AI to follow Krypt. The version where the hub presses Follow itself is built but not released.** The code says so in its own words (`electron/browser.ts`, the comment above `kryptPass`: "most installs never did"). Until that ships, and until the 1,000 existing installs are told a new version is out, the number will stay near zero. This is the biggest single lever and the work is already done.

2. **The new follow code follows all of Krypt's accounts on day one, in the same order, one after the other, for every install.** That is 21 follows per account across seven platforms (`shared/kryptFollow.ts`, `KRYPT_ACCOUNTS`), and on some platforms more than the app's own warm-up plan allows for the whole first day. Many brand-new accounts all following the same few accounts in the same order is exactly the pattern platforms look for. It should be spread out before it ships. A cap across all installs is not possible without a server. A pace per install, and a "slow down" dial in a file on krypt.cc, are possible.

3. **Nobody knows where the 1,000 downloads are lost, because nothing is counted.** The cheapest fix needs no app change: the app already asks krypt.cc for one small file twice a day (`electron/update.ts`). Counting those requests gives "installs running today". A real funnel (opened, extension added, signed in, first run, first post) needs opt-in counts and one small free online piece.

---

## Part 1. What exists today

| Thing | File | What it does | What Krypt can see from it |
|---|---|---|---|
| Discord status | `electron/discord.ts` | Shows "Krypt Marketo" on the user's own Discord profile, always on. Talks only to the Discord app on the same computer. | Nothing. It sends nothing to Krypt. (I do not know of a Discord page that counts how many people show a status. Guess: there is none for this kind of app.) |
| Version check | `electron/update.ts` | 15 seconds after start, then every 12 hours, reads `https://krypt.cc/marketo/version.json`. Sends nothing about the user. | Today nothing, unless someone reads the website's request log. I did not check whether that file is live on krypt.cc. |
| Export logs | `electron/logExport.ts` | A zip the user makes by hand (Setup > Help) and sends to Krypt. Emails, user name and keys are blanked. | Only what a user chooses to send. Good for support, not for counting. |
| Follow, visit, repost of Krypt | `shared/kryptFollow.ts`, `electron/browser.ts` | Each account follows Krypt's accounts once, looks in on one Krypt account a day per platform, and after 14 days sometimes reposts. | New followers on Krypt's accounts. This is the only "result" that reaches Krypt today. It cannot tell an install from a normal fan. |
| Creator program | `src/components/CreatorCard.tsx`, `shared/brand.ts` (`CREATOR_PITCH`, `CREATOR_STEPS`), `electron/mcp/tools.ts` lines 832-845 | The user's Solana address, Discord name and own invite link, kept on their computer. The AI puts the address in captions as a referral code. Claims are made by hand in the Krypt Discord. | Who claims in Discord, and (guess) referral counts inside Krypto Bot and Krypto Mirror if those tools count them. Nothing is sent from Marketo. |
| Results page | `src/pages/Results.tsx` | Per platform: followers, change over a week, posts today, posts this week. Every reel ranked. | Nothing. It stays on the user's computer. But the numbers a "share my wins" card needs are already here. |
| Dashboard | `src/pages/Dashboard.tsx` | Followers chart, activity, live feed, today per platform. | Nothing leaves. |

Things I looked for and did not find anywhere in `electron/`, `shared/` or `src/`: any webhook, any usage counting, any install ID, any first-post celebration, any share button, any showcase. The wizard (`src/pages/Wizard.tsx`) has no privacy note and does not mention the Krypt follow at all. The only mention is one small grey line on the Setup page (`src/pages/Setup.tsx` line 247), and it covers the follow only. The visits, likes, saves, comments and reposts are, by design, not mentioned in the app (`shared/kryptFollow.ts` lines 181-182 and 277-278).

One brand point: Krypt's other tools are sold with the words "no telemetry" (`shared/kryptPack.ts`, lines 77, 89, 195, 358 and more). Marketo's own entry does not say that. Any counting added to Marketo should be opt-in and said out loud, or it works against that selling point.

---

## Part 1. Options, cheapest first

### A. Count running installs from the version check (no app change)

- **How:** the app already fetches one file from krypt.cc twice a day. Count the requests for that file per day. If krypt.cc sits behind Cloudflare or any host with request logs, this is reading a number. If not, put a tiny Cloudflare Worker in front of that one address that returns the file and adds one to a counter.
- **What leaves the computer:** nothing new. Every web request shows the sender's IP address to the server; that is already true today.
- **Optional small app change:** add the version to the address (`version.json?v=1.4.4`), so Krypt sees how many are still on the old version. Keep it to that. The file's own comment promises "the request carries nothing about the user or the install"; do not add an install ID here.
- **Consent screen:** none needed for counting requests the app already makes. Say it in one line on the Setup page anyway ("Marketo checks krypt.cc for a new version twice a day. Krypt counts these checks. Nothing about you is sent.").
- **Legal basics:** count per day and throw the IP away. Do not keep a list of IPs. Then no personal data is kept.
- **Abuse:** someone can inflate the count by requesting the file in a loop. Low stakes.
- **Cost:** free. Cloudflare's free plan allows 100,000 Worker requests a day ([Cloudflare pricing](https://developers.cloudflare.com/workers/platform/pricing/)). 50,000 running installs at 2-3 checks a day is 100,000-150,000 a day, so at that size it is the $5 a month plan (10 million requests a month included).
- **Second use:** this same file is how the 1,000 people on 1.4.4 learn that a new version is out. There is no auto-update, so the notice is the only way they move.

### B. "Share my wins" that the user posts themselves (no server, no webhook)

- **How:** a button on the Results page and on a first-post card. It makes a small picture (the hub already draws pictures: `render_image` and `render_cover` in `electron/mcp/tools.ts`) with the numbers the user picks, copies it and a short line to the clipboard, and opens the Krypt Discord (the link is already in `shared/brand.ts`, `KRYPT_DISCORD`) or the user's own X composer. The user pastes and posts as themselves.
- **What leaves the computer:** only what the user posts by hand.
- **Consent screen:** the click is the consent. Show the card first so they see exactly what is on it. Let them untick the account name.
- **Legal basics:** nothing special. If Krypt ever pays or rewards people for sharing, the post needs a plain "I get paid by Krypt" style disclosure (US FTC endorsement rules).
- **Abuse:** people can edit the picture and brag with fake numbers. It is a Discord channel, so normal moderation covers it.
- **Why this before a webhook:** see C.

### C. Opt-in post to a Discord channel through a webhook

- **The catch, plainly:** a Discord webhook address is a password. Anyone who has it can post to the channel, rename the webhook, and delete it, with no sign-in. Discord's own page says the with-token calls "do not require authentication" ([Discord webhook docs](https://docs.discord.com/developers/resources/webhook)). An address shipped inside a desktop app can be pulled out of the app's files in minutes. The app's tamper protection is described as light. So a webhook inside the app means anyone can post scam links or mass pings in Krypt's Discord under the "Marketo wins" name.
- **Safe way:** the app sends the win to a small Krypt-owned online piece (the same Cloudflare Worker as in A and D). That piece holds the webhook, checks the shape of the message, strips links and pings, limits how often one sender can post, and forwards it. **This needs a server-side piece.** It is small and free, but it is one.
- **What leaves the computer:** what the user ticks: for example platform, first post or follower milestone, the numbers, and optionally the public account name and post link.
- **Consent screen:** a toggle, off by default: "Post my milestones to the Krypt Discord". Under it, a preview of the exact message. A second tick box for "include my account name and link".
- **Legal basics:** opt-in, shown before anything is sent, easy to turn off. An account name is personal data in the EU; that is why it is a separate tick.
- **Abuse:** fake wins sent straight to the Worker (anyone can copy the app's request). Keep the channel read-only for members, keep numbers plausible in the Worker, and expect some fakes.
- **Limits:** Discord allows roughly 5 posts per 2 seconds per webhook according to third-party guides ([guide](https://birdie0.github.io/discord-webhooks-guide/other/rate_limits.html)); Discord's own advice is to follow the limits it sends back. Fine at 1,000 installs. At 50,000 the Worker should queue or batch into a daily summary.

### D. Opt-in anonymous counts (the funnel)

This is the one that answers "where do installs get lost".

- **How:** once a day, an install that opted in sends one small message: which setup steps are done (opened, extension connected, account added, signed in, AI connected, first run, first post), which version and system, how many posts per platform that day, and how many Krypt follows are done. No account names, no links, no texts, no install ID.
- **Simplest backend:** one Cloudflare Worker plus its built-in database (D1) or its Analytics Engine. Free plan: 100,000 requests a day, 100,000 database rows written a day, Analytics Engine 100,000 data points a day ([Cloudflare pricing](https://developers.cloudflare.com/workers/platform/pricing/)).
- **Cost:** 1,000 installs: free. 10,000: free. 50,000 at one message a day each: 50,000 requests a day, still free. If the version check goes through the same Worker as well, 50,000 running installs passes the free limit and it becomes $5 a month. **This needs a server-side piece.**
- **Ready-made alternative:** Aptabase, a privacy-first counter with an Electron kit. Free up to 20,000 events a month, then $10 a month for 200,000 ([Aptabase pricing](https://aptabase.com/pricing)). 1,000 installs sending one event a day is 30,000 a month, so already paid. Less work, more money, and a third party holds the data.
- **Consent screen:** on the wizard's last step, a toggle that starts off: "Help Krypt see what Marketo achieves. Once a day Marketo sends counts only: which setup steps are done, how many posts went out, your version. Never account names, links, texts or keys." With a "Show what is sent" button that prints the exact message. The same toggle on the Setup page.
- **Legal basics (my reading, not legal advice):**
  - EU and UK: software that sends information from a person's device needs their consent unless it is strictly needed for what they asked for. The EU data protection board reads this widely ([EDPB Guidelines 2/2023, version 2, October 2024](https://edpb.europa.eu/system/files/2024-10/edpb_guidelines_202302_technical_scope_art_53_eprivacydirective_v2_en_0.pdf)). Usage counts are not strictly needed. So: off until the user turns it on. A pre-ticked box does not count as consent.
  - Do not store IP addresses and do not send an install ID. Then what is kept is counts, not personal data.
  - US: no opt-in rule in general, but what the app says must be true.
  - What desktop apps normally do: tell the user on first run before anything is sent, list what is collected, give an off switch, and publish what they collect. Homebrew is a good model: no user ID, no IP in the data, a notice before the first event, one command to turn it off ([Homebrew analytics](https://docs.brew.sh/Analytics)).
  - What goes wrong when it is done badly: Audacity added opt-in counting in 2021, sent it to big ad companies, and had to drop it after a user revolt ([TechRadar](https://techradar.com/news/audacity-reverses-opt-in-telemetry-plans-following-user-revolt)). Lesson: own server, tiny list, said plainly.
- **Honest limit:** with opt-in, only a share of users say yes (guess: 10-40%). So D gives the shape of the funnel, and A gives the size.
- **Abuse:** fake messages. Counts can be padded. Nothing private can leak because nothing private is sent.

### E. First-post celebration with a share button

- **How:** when the first post on a platform is recorded (the hub already knows: `hasPostedOn` in `shared/kryptFollow.ts`, and the "First post" tick in `src/pages/Accounts.tsx`), show a card: "Your first video is live", the link, and two buttons: "Copy and share" (option B) and "Show it in the Krypt Discord". Later cards for the first 100 views and the first 100 followers (follower snapshots already exist: `record_account_stats`, shown in `src/pages/Results.tsx`).
- **What leaves the computer:** nothing unless the user presses share.
- **Consent, legal, abuse:** as B.
- **Why it matters:** it is the moment people most want to show something. It also gives people a reason to open Discord, where Krypt can see them.

### F. Public showcase or leaderboard

- **How:** a page on krypt.cc listing accounts that opted in, with follower growth and best video. **Needs a server, a database and moderation.**
- **What leaves the computer:** account names, follower counts, post links.
- **The big risk, plainly:** a public list of accounts run by an automation tool is a ready-made ban list for the platforms. It also ties every one of those accounts to Krypt's brand in public.
- **Other risks:** numbers come from the user's own computer, so they can be faked. A leaderboard pushes people to raise their limits to win. Since every limit is the user's own number, that means more restricted accounts, and they will blame Marketo.
- **Legal:** clear opt-in, a way to be removed, a contact address. Account names are personal data in the EU.
- **My view:** not now. A hand-picked "wins of the week" post in Discord, made from what people share through B and E, gives the owner the same pleasure with none of this.

### G. Download and active-install counting

- **Downloads:** the owner already has a number (about 1,000), so something counts them. If the installer is ever hosted on GitHub Releases, GitHub counts downloads per file for free. `package.json` has `"publish": null`, so nothing in the app is tied to a host.
- **Active installs:** option A.
- **The gap between the two is the first funnel number.** Example: 1,000 downloads and 300 daily version checks means 700 people never got the app running or closed it for good.

---

## Part 2. Why the follows are low

### What the released version does

In 1.4.4 the follow is a line in the AI's instructions (`kryptFollowLine` in `shared/kryptFollow.ts`, handed out by `get_today` and `browser_open` in `electron/mcp/tools.ts` and `electron/browser.ts`). It happens only if an AI run reaches that platform and the AI decides to do it. The owner's own code comment says most never did.

### Where 1,000 downloads go (all guesses, nothing is measured)

| Step | Why people drop here | Guess: left after this step |
|---|---|---|
| Downloaded | | 1,000 |
| Got past the "Windows protected your PC" or Mac warning | No code signing (house rule). Microsoft says an unsigned installer shows a warning the user must click past ([Microsoft](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)). I found no measured drop-off numbers. | 600-800 |
| Opened it and started the wizard | Eight steps (`src/pages/Wizard.tsx`, `STEPS`). | 450-650 |
| Added the Chrome extension by hand | Developer mode, Load unpacked, pick a folder (`src/components/ExtensionSetup.tsx`). Chrome only keeps such extensions on while developer mode stays on ([Chromium notice](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/cTdMVtxxooY)). This is hard for normal users. | 160-390 |
| Signed in on at least one platform | | 110-330 |
| Has an AI app connected | Needs Claude Code, Codex or similar, most on a paid plan. The wizard lets people skip this step. | 40-160 |
| A run actually reached a platform | | 20-110 |
| The AI chose to do the follow (1.4.4) | It was one line among many. | 2-30 |
| The platform was in English | See below. | 1-25 |

That lands on "a couple", which is what happened. The three biggest losses, in my judgement: the follow depending on the AI, the extension by hand, and needing an AI app at all.

With the unreleased build, the follow no longer needs an AI or a run. The gate becomes: extension connected, signed in, Chrome open, the hub open for ten minutes, platform in English. Guess: 60-200 of every 1,000 downloads, on the platforms those users switched on.

### Every case where an install still does not follow (unreleased build)

From `electron/browser.ts` (`kryptHeld`, `kryptPassDue`, `kryptPassNow`, `kryptButton`, `kryptOnTheWay`, `kryptSweep`), `electron/main.ts` lines 748-751 and 1008-1013, and `shared/kryptFollow.ts`:

1. **Still on 1.4.4.** No auto-update. They only move if the "new version" notice shows, which needs the version file live on krypt.cc.
2. **No account added**, or the platform is not switched on for the account. The hub only works the platforms the account runs.
3. **The Chrome extension is not connected.** The sweep skips the account, and writes nothing in the log. So an exported log cannot show why.
4. **Chrome is not open.** The hub never starts Chrome just for this.
5. **The hub is not open.** The idle pass runs inside the app, every ten minutes. Someone who finishes the wizard and closes the app within ten minutes never follows.
6. **Not signed in, or signed in as a different account.** One try, then nothing more that day.
7. **The platform is not shown in English.** The button finder only knows English names ("Follow", "Follow back", "Follow page", "Like page"), and the hub locks all buttons on a non-English page anyway (`browser.ts` around lines 1496-1551). Three failed tries a day, every day, forever.
8. **The account is paused or watch-only.**
9. **The platform asked "are you human" in the last 48 hours.** Read-only until then.
10. **A browse-only run is on** (about one Threads run in four).
11. **An AI is working, a scheduled run is going, or the hub is posting a Short by itself.** The follow waits. It comes back later.
12. **The run ended and the hub had to switch back to another profile.** The after-run pass is skipped; the idle pass may pick it up, but only for the profile that is open.
13. **Three misses in a day** for that account and platform: no more tries until tomorrow.
14. **No Follow button on the page.** A private account shows "Requested". A banned, renamed or removed Krypt account shows nothing. Installs built before a list change keep trying the old name.
15. **The platform refuses the follow.** New accounts get follow blocks. The click "does not land" and counts as a miss.
16. **YouTube:** one Google sign-in with several channels gives one subscribe, not one per channel (`ytPeers`). No channel or not signed in to Google: none.
17. **The account is one of Krypt's own.**
18. **An approval is waiting** for that account (only blocks the mid-session moment).
19. **The app was removed or never opened again** before any of the above came true.
20. **Worth checking (not verified):** a Krypt profile page that shows any button named "Following", "Friends", "Liked" or "Unfollow" is recorded as followed (`showsFollowing`). If a platform shows such a button for another reason, the follow is ticked off without happening.

---

## Part 2. The risk to Krypt's accounts, plainly

### What the new code does on day one

- 21 follows per install account: Instagram 4, YouTube 3, X 4, TikTok 4, Facebook 1, Threads 3, Pinterest 2 (`KRYPT_ACCOUNTS`).
- Always in list order (`kryptFollowDue(...).slice(0, max)`).
- Each profile is opened by its direct link, looked at for about ten seconds, followed, then the next one. About two minutes for four accounts.
- After a run: every platform, 20-60 seconds apart. While idle: one platform every ten minutes. So all 21 within about an hour of the hub sitting idle.
- It goes through even when the day's follows are used up. On day one the app's own warm-up plan allows 3 follows on Instagram, 2 on TikTok, 5 on X, 3 on Threads (`shared/warmup.ts`). Krypt's follows alone are 4, 4, 4 and 3. So the first accounts a brand-new account ever follows are Krypt's, and there are more of them than the plan thinks is safe for the whole day.
- After that, each install looks in on one Krypt account a day per platform, likes its two or three newest posts, saves about every second visit and may comment about every third (`kryptVisitOf`, `kryptVisitLine`). There is a ceiling of five Krypt posts a day and one comment per three days (`kryptPostLimit` in `browser.ts`). After 14 days, a 20% daily chance of a repost.

### What the platforms say

- **YouTube:** not allowed is anything that "artificially increases the number of views, likes, comments, or other metrics either by using automatic systems". Channels "may be terminated", and it counts "whether it's an action taken by you or someone you've hired". Spam subscribers are removed from the count ([YouTube fake engagement policy](https://support.google.com/youtube/answer/3399767?hl=en)). An app that subscribes its users to its maker's channels is this, word for word.
- **TikTok:** "We strictly prohibit automation tools, scripts, or other tricks designed to bypass our systems." "We'll remove fake likes, followers, or other inflated signals." Accounts can be limited in the For You feed or banned ([TikTok guidelines](https://www.tiktok.com/community-guidelines/en/integrity-authenticity/)).
- **Meta (Instagram, Facebook, Threads):** the inauthentic behaviour rule lists "using inauthentic Meta assets to increase the viewership or following of network assets" and removes the assets involved ([Meta policy](https://transparency.meta.com/policies/community-standards/inauthentic-behavior), version of 11 December 2025). Instagram has said since 2018 that it removes likes, follows and comments made through third-party apps and may limit accounts that keep using them ([Instagram](https://about.instagram.com/blog/announcements/reducing-inauthentic-activity-on-instagram/)).
- **X:** bans "inauthentic use of X engagement features" and coordinating to exchange likes, reposts and follows ([X authenticity policy](https://help.x.com/en/rules-and-policies/authenticity); I could not open the page itself, the wording is from search results). X told UK lawmakers it suspended 800 million accounts in 2024 for manipulation and spam ([Bitdefender report](https://www.bitdefender.com/en-gb/blog/hotforsecurity/twitter-suspended-800-million-accounts-last-year-so-why-does-manipulation-remain-so-rampant)).
- **US law:** since October 2024 an FTC rule bans buying or selling fake signs of social media influence, such as followers made by bots or hijacked accounts, where the buyer knew and used them for a commercial purpose. Fines were about $51,744 per case in 2024 ([FTC](https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials)). My reading, not legal advice: a follow the user was clearly told about is defensible. Likes and comments on Krypt's own posts, made by software from users' accounts and never mentioned in the app, are the weak spot.

None of the platforms publish their thresholds. What follows is my judgement.

### What is likely to happen, most likely first

1. **The followers do not stick.** Platforms quietly remove or stop counting followers they judge fake. The owner sees a rise, then a drop.
2. **Users' new accounts get restricted.** They are a day old and their first actions are identical to hundreds of other new accounts. This lands on the user, who then blames Marketo.
3. **Krypt's accounts get less reach or a feature block.** Hundreds of followers arriving in two days, all brand-new accounts with no posts, is what bought followers look like.
4. **A Krypt account is removed.** Less likely, but YouTube says so in writing, and one Krypt Threads account was already banned on 2026-11-22 (`shared/kryptFollow.ts` line 58). I do not know why it was banned and I am not saying this was the cause.

The audit of 2026-11-26 and the Content Rewards report of 2026-11-21 both raised the engagement-ring worry already. What is new here is the day-one burst in the unreleased code, and the size: at 50,000 downloads this is thousands of follows per Krypt account.

### How to lower it

- **Spread it on each install.** One Krypt account per platform per day, the way the visits already work (`kryptVisitDue` picks one a day). Start with one follow on day one and do the rest over the first week or two.
- **Mix the order.** Use the account's own stable number (the `hash` already in `kryptFollow.ts`) so different installs follow in different orders on different days.
- **Count it inside the day's follows**, not on top of them, during warm-up.
- **Arrive like a person.** A follow from a post in the feed or from search looks different from opening four profile links in a row. This is a guess about what platforms weigh.
- **A cap across all installs is impossible without a server.** No install knows what the others did. Say that plainly to anyone who asks.
- **What is possible without a server: a dial.** The app already reads one file from krypt.cc. Add two fields to it, for example "follow pace" (a chance per day) and "pause". Each install rolls its own dice against that number. The owner can slow or stop all installs by editing one file, with no release. This is not a cap; it is a brake. It is also a new kind of remote control over the app, so it should be said in the app.
- **Soften the visits.** Like one or two posts picked from the latest ten instead of always the newest two or three; skip the like on some visits; drop the automatic comments on Krypt's posts, which are the riskiest part.
- **Tell users.** One honest paragraph in the wizard. People who find out later that their account commented on Krypt's posts by itself will not be kind about it.
- **Ask for real follows too.** A "Follow Krypt" card with buttons that open the profiles in the user's own browser. One follow by hand from someone's real, old account is worth more and risks nothing.

---

## Ideas, best first (most help for the least work)

| # | Idea | Work | Help (1-5) | Needs a server? |
|---|---|---|---|---|
| 1 | Release the build where the hub follows Krypt itself, and put the version file on krypt.cc so 1.4.4 users see the notice | Small | 5 | No |
| 2 | Before that release: spread the follows over the first week, mix the order, count them inside the day's follows | Small | 4 | No |
| 3 | Count running installs from the version check | Small | 4 | No new one if the site's host shows request logs; otherwise one free Worker |
| 4 | First-post and milestone card with "Copy and share" (user posts it themselves) | Medium | 4 | No |
| 5 | An honest note in the wizard, plus "Follow Krypt yourself" buttons | Small | 3 | No |
| 6 | A pace and pause dial in the version file | Small to medium | 4 | No (a file, not a server) |
| 7 | Opt-in anonymous daily counts, to see the real funnel | Medium | 5 | Yes: one small free Worker |
| 8 | Follow button for Krypt's pages in other languages, and a plain "switch to English" check in the wizard | Medium | 3 | No |
| 9 | Soften the visits: random recent posts, fewer likes, no automatic comments on Krypt's posts | Small | 3 | No |
| 10 | Opt-in "wins" feed into a Discord channel, through the Worker (never a webhook inside the app) | Medium | 3 | Yes |
| 11 | Public showcase or leaderboard | Large | 2 | Yes, plus moderation. Not recommended now |

Notes on the top ones:

- **1 and 2 belong together.** Shipping 1 without 2 gets more follows faster and makes the pattern in "the risk" section real at once. 2 costs some follows from people who quit in the first days. That is the trade.
- **1 has never been run live.** It should be tried on a test copy and one real spare account per platform before it goes to 1,000 people. It also should write one log line a day when it skips an account because Chrome is not connected, so exported logs can explain a miss.
- **3 and 7 together answer the owner's wish.** 3 says how many installs are alive. 7 says what they did. 4 and 10 let the owner see the actual videos and numbers, which is the part that is fun to look at.

---

## What I did not do or could not check

- I did not open krypt.cc, so I do not know where it is hosted or whether the version file is live.
- I did not run the app or the new follow code. Everything about it comes from reading the source.
- The funnel numbers are guesses. I found no measured drop-off figures for unsigned installers or hand-loaded extensions.
- X's policy page refused my request (error 403). Its wording here comes from search result summaries.
- I am not a lawyer. The legal notes are basics to check, not advice.
