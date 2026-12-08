# Discord research: finding and choosing servers (2026-12-07)

Raw report from the research swarm, kept as written (model output with sources; check claims before quoting them). Nothing here is built.

Labels used on every statement:
- **DOCUMENTED** = Discord's own pages or a tool's own docs say it.
- **REPORTED** = users, moderators, blogs or listing pages say it. Weak single sources are marked "weak".
- **GUESS** = my inference. No source gives it.
- **OBSERVED** = I opened the public page on 2026-12-07 and read it. Numbers are that day's snapshot.

## Summary (10 lines)

1. Automating a normal Discord account breaks Discord's rules, full stop. The Guidelines say "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot", and a Discord safety page says "any automation of your account, may result in account suspension or termination". Real mouse and keyboard input in Chrome does not make it allowed. It only changes how easy it is to detect. The honest outcome to plan for is: any account the hub drives can be terminated without notice.
2. Discord names bulk joining as spam: "Joining a lot of servers simultaneously or sending a large number of friend requests might be considered spam", and "we take action against accounts that join servers too frequently". No source gives a safe number. Every join number in this report is a GUESS.
3. Servers can be found and vetted in a plain Chrome tab without joining. Discord's public directory (discord.com/servers) has keyword search, shows members, online count, description, languages and founding date, and since 2026-11-16 every Discoverable Server has a public web page.
4. The best cheap health signal is online count divided by member count. Healthy servers I looked at sit at about 5 to 12 percent. One "largest crypto Discord" sat at 0.4 percent. Treat under about 2 percent as inflated or dead (GUESS threshold).
5. Moderators see more than members think. Discord's Members page shows join date, account age and "Signals such as unusual DM activity". Activity Alerts fire on "abnormal numbers of joins or DMs". Bots like Wick act on no-avatar and new accounts. Double Counter links accounts by IP and cookies, permanently, and fails proxy or VPN addresses.
6. The owner's idea (vague posts that pull people into DMs) is exactly what scammers do in crypto servers, and Discord calls servers "encouraging DM advertising" spam servers. In trading and crypto servers this gets a permanent ban and looks like a scam. It only fits servers whose written rules allow self-promotion and do not forbid DM solicitation.
7. The rules must be read and stored per server before the first message. Rules Screening blocks talking, reacting and DMing until rules are accepted. The hub should keep a per-server record (promo policy, link policy, DM policy) and refuse actions that the record forbids.
8. Hard cap is 100 servers (200 with Nitro). A real person is active in a handful. One aggregator says the average is 12.4 servers (weak source). Aim for 8 to 15 servers, active in 3 to 6 (GUESS).
9. Promotion strictness by niche, strictest first (mostly GUESS, rules channels need a login to read): memecoin and Solana, prediction markets, PC tweaking (most servers are a rival's shop), clipping campaign servers, video editing, music production, social-media growth, AI and automation builders (most tolerant, "share what you built" culture).
10. Gaps: Discord's help centre (support.discord.com) blocked my reader, so those articles are quoted from search extracts and need a re-read in a real browser. The web search budget ran out before I could collect moderator reports on join rates and on how servers handle DM advertisers. Those two topics are thin here.

---

## 1. The risk, stated plainly

- **DOCUMENTED.** Community Guidelines, item 14: "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." Effective 2025-09-29, last updated 2025-08-29. https://discord.com/guidelines
- **DOCUMENTED.** Safety page, dated 2022-05-12 (old, still live): using a user token in any application (a selfbot) "or any automation of your account, may result in account suspension or termination". The hub takes no token, but the second half of that sentence covers it. https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- **DOCUMENTED.** Help article "Automated user accounts (self-bots)": automating a normal user account outside the bot API is forbidden and "can result in an account termination if found". Read from a search extract only. https://support.discord.com/hc/articles/115002192352
- **DOCUMENTED.** Terms of Service (page shows "Effective: December 15, 2026", "Last Updated: November 23, 2026"). Restrictions include "exploiting, harassing, bullying, spamming, auto-messaging, or auto-dialing people through our services" and "unauthorized software designed to modify the services". Discord may "suspend or terminate your account ... with or without notice". https://discord.com/terms
- **DOCUMENTED.** Platform Manipulation explainer, 2024-03-15: spam sources include "user accounts modified to perform automated actions (self-bots)". "We will also take action on accounts registered for the purpose of carrying out platform abuse." https://discord.com/safety/platform-manipulation-policy-explainer
- **DOCUMENTED.** Guidelines item 13: "Do not send unsolicited bulk messages (or spam) to others." Item 15: no inauthentic engagement, including "artificially inflating server membership". Explainer names "join-for-join" and "invite rewards". Same URLs as above.
- **DOCUMENTED.** Limited Access: if Discord flags suspicious behaviour the account cannot join new servers, cannot send friend requests and cannot start new DMs. Other users cannot see it. Search extract only. https://support.discord.com/hc/articles/6461420677527
- **GUESS.** How Discord detects automation of a real browser session is not public. Likely inputs are action timing, volume, network address, reports from members and moderators, and message content. Nobody outside Discord knows the weights.
- **GUESS.** The larger practical risk for this plan is not Discord's detector. It is moderators and members. One report or one ban for advertising costs the server. Several reports feed Discord's spam systems.

What this means in practice:
- A terminated account loses its servers, history and DMs. Making a new account to carry on after a platform-level removal breaks item 19 ("Do not evade permanent Discord-level enforcement actions").
- A server ban is local, but verification bots share data across servers (see section 5).
- The hub's existing guards (limits, pauses, no cold DM, text check) lower the odds. They do not make the use allowed.

## 2. Where servers are found, and what works in a plain Chrome tab

### 2.1 Discord's own directory (best source)

- **OBSERVED.** https://discord.com/servers opens without a login. It has a search box, five category tabs (Gaming, Music, Education, Science & Tech, Entertainment), 12 cards per page, and paging by `?offset=12`, `24`, and so on.
- **OBSERVED.** Search works by URL: `https://discord.com/servers?query=automation`. Category plus search also works: `https://discord.com/servers/science%20%26%20tech?query=gpt`.
- **OBSERVED.** Each card shows name, short description, online count and member count. The page says member counts "may be up to one week out of date" and online counts are current "within the last six hours".
- **OBSERVED.** Broad queries returned 50 results (memecoin, clipping, tweaks, music production, video editing, social media, automation). "prediction markets" returned 55, "faceless" 36. **GUESS:** results are capped near 50, so use several narrow queries per niche.
- **OBSERVED.** A server's own page (`discord.com/servers/<slug>-<id>`) shows the description, an "About" text, members, online, categories, "Supported Languages", an "Established" date and a join button. It did not show rules or a channel list on the page I opened.
- **DOCUMENTED.** Discoverable Servers need at least 1,000 members, at least eight weeks of age, and must meet activity and safety requirements. "Anyone can find and join them, no invite link needed." There are more than 63,000. Discord blog, 2026-10-27. https://discord.com/blog/making-content-from-discoverable-servers-easier-to-discover
- **DOCUMENTED.** Same post: from 2026-11-16 every Discoverable Server has a Server Web Page with automated Channel Summaries (no usernames). From mid-December 2026 "some messages from public channels may show on Server Web Pages and in web search". Admins control it in Server Settings > Web Presence. Users can switch off "Show my message content from Discoverable channels on web pages" in User Settings > Data and Privacy.
  - Use for the hub: channel summaries are a free way to see what a server talks about before joining.
  - Risk for the hub: what the account types in public channels of these servers can end up on the open web. Usernames are not shown, but the text is.
- **DOCUMENTED (search extract).** Inside the app there is a Discover tab with the same directory. It needs a login. Works in the Chrome web app. https://support.discord.com/hc/articles/25323248535319
- **REPORTED (weak).** Keyword search in Discover works on desktop, mobile only browses by category. https://www.technobezz.com/how-to-search-for-servers-on-discord-qsp
- Limit: Discovery only lists servers that opted in and have 1,000+ members. Small, tight communities are not there.

### 2.2 Invite links

- **DOCUMENTED.** An invite lookup returns `approximate_member_count` and `approximate_presence_count` (online). The invite page in a browser shows server name, members and online before joining. https://docs.discord.com/developers/resources/invite
- **REPORTED.** Pasting many invites quickly, or invalid ones, can trigger a temporary block ("error 1015, rate limited") on invite lookups. Discord forum post, cited via search extract. https://support.discord.com/hc/en-us/community/posts/1500001058962-Show-you-are-being-rate-limited-in-invite-modal
- **GUESS.** Take invite links only from the project's own website or its verified social profile. Fake invite links are a standard phishing route in crypto. Never follow an invite that arrived in a DM.

### 2.3 Listing sites (all browsable in Chrome, no login to browse)

| Site | What I could confirm | Label |
|---|---|---|
| Disboard | Tag pages exist at `disboard.org/servers/tag/<tag>` (seen in search results for tags "whop", "zapier", "feedback", "workflows"). The site blocked my reader (403). | OBSERVED url pattern only |
| discord.me | Tag pages at `discord.me/servers/tag/<tag>`, a language filter with 18 languages, tag counts (crypto 1,917, trading 1,494, ai 529). Cards show description and a join button, no member or online counts. "Sponsored Community" and "Platinum" badges exist. https://discord.me/servers/tag/automation | OBSERVED |
| CommunityOne | Says servers are "ranked by most daily active users". Blocked my reader. https://communityone.io/servers/ai | REPORTED (search extract) |
| Discadia, top.gg, discordbotlist | Exist and list servers. I could not read them. One comment claims top.gg dropped server listings; unverified. | REPORTED (weak) |

- **GUESS.** Listing sites rank by bumps, votes and paid placement. They over-represent servers that want members at any cost: advertising dumps, giveaway servers, paid signal groups. Use them to discover names, then vet on Discord's own directory.
- **GUESS.** Disboard and others sit behind bot checks. The user's real Chrome should pass. If a human check shows, it is the user's to solve, not the hub's.

### 2.4 Links around the web

- Project and tool websites, docs footers, GitHub READMEs: the most reliable source for an official server. **GUESS.**
- YouTube descriptions and creator Linktree pages: the main route into creator-run servers (editing, music, faceless channels, PC tweaks). **GUESS.**
- X profiles and pinned posts: main route for crypto and prediction-market servers. **GUESS.** One search found Polymarket activity mostly on Telegram and X, with third-party Discord servers around it. **REPORTED (weak).**
- Reddit: subreddit sidebars link official servers. Server-ad subreddits are listing sites with the same bias.
- Whop and Content Rewards campaign pages: clipping communities live on Discord and are reached from there. Digiday: Whop "formalizes the same practices used for clipping on private Discord servers". **REPORTED.** https://digiday.com/media/wtf-is-clipping-the-low-lift-creator-strategy-grabbing-advertisers-attention/
- "Partner" or "partnership" channels inside servers: these are adverts swapped between servers. **GUESS:** quality is low, and join-for-join deals are named by Discord as inauthentic engagement. Do not use them as a source.

## 3. Signals: join or stay out

### 3.1 Worth joining

- **Online share.** OBSERVED snapshot, online divided by members:
  - 10 to 12 percent: an exchange's trader community (5,285 to 6,182 online of about 45,400), a home-automation project (17,670 of 161,086), a DeFi trading platform (7,034 of 66,087), a large music production server (6,829 of 65,980).
  - 5 to 9 percent: an automation vendor community (5,958 of 92,070), a clipping hub (6,757 of 92,648), a video editors' commission server (12,593 of 156,106), memecoin "trenches" groups (7,400 of 102,244).
  - 2 to 5 percent: smaller tweak and automation servers.
  - 0.4 percent: a server calling itself the largest crypto Discord (1,445 of 364,934).
  - **GUESS:** under about 2 percent means bought, farmed or dead membership. Over about 5 percent is healthy. Online count is a six-hour-old snapshot, so check twice at different times.
- **Real talk in general chat.** No source gives a messages-per-hour benchmark. **GUESS:** in a busy hour, a server worth the time shows at least 20 messages from at least 5 different people who answer each other. The hub can count this by reading timestamps and names while lurking. Bot posts, "gm" chains, level-up messages and call feeds do not count.
- **Age.** Discoverable Servers are at least eight weeks old (DOCUMENTED above). The server page shows "Established". **GUESS:** prefer servers older than six months. New servers with huge counts are farms.
- **Verification level.** DOCUMENTED, Discord safety page dated 2022-05-12: None = chat at once. Low = verified email. Medium = verified email and account at least 5 minutes old. High = also "a member of the server for at least 10 minutes". Highest = "verified phone number". https://discord.com/safety/360043653152-four-steps-to-a-super-safe-server
  - The account therefore needs a verified email and a verified phone before any of this starts. A Highest-level server is a good sign (it filters throwaway accounts), not a bad one.
- **A place for members' own work.** Look for channels named showcase, share-your-work, self-promo, shameless-plug, feedback, portfolio, marketplace, hiring. **DOCUMENTED** that this pattern is the norm Discord teaches: self-promotion is allowed in designated channels, and "it is good to invite users to talk to a moderator privately if they want to advertise something". Page dated 2024-03-15. https://discord.com/community/developing-server-rules
- **Language.** Server page lists "Supported Languages". discord.me has a language filter. Join only languages the account writes in.
- **Time zone.** Not shown anywhere. It has to be read from chat timestamps after joining. **GUESS.**
- **Topic fit.** Channel Summaries on the Server Web Page (since 2026-11-16) show current topics without joining. DOCUMENTED above.

### 3.2 Stay out

- **Advertising dumps and promo servers.** OBSERVED: a search for "social media" on Discord's directory returned mostly these ("Advertise Anything for Free Every 15 Minutes!"). Nobody reads them. They are full of other marketers.
- **Join-for-join, follow-for-follow, engagement exchanges, sellers of followers.** OBSERVED in search results: a "follow4follow" Instagram server and a "Social Media Botting Panel | Buy Followers, Likes & Views" server are on the directory. **DOCUMENTED:** "Servers dedicated to mass copy-paste messaging, or encouraging DM advertising, are considered dedicated spam servers", and Discord "may take action" against the server and the users. Guidelines item 15 bans inauthentic engagement. Being a member ties the account to a server Discord may remove. https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- **Servers that sell spam or raid tools, account generators, tokens, captcha solving.** DOCUMENTED: Discord removes them (Guidelines item 13).
- **Paid-signal and "calls" groups with giveaway walls.** OBSERVED: common in the memecoin results ("free daily calls", "free giveaways"). **GUESS:** members are there for the feed, not for talk, and the owner sells the audience. Low value, high scam density.
- **Rival shops.** Many servers are the support and sales channel of a product that competes with the brand (trading terminals, tweak utilities, clipping tools, automation tools). **GUESS:** any mention of a rival there is removed at once. Lurk-only at most.
- **Servers that ban on sight for promotion.** Signs in the rules: "no advertising of any kind", "no DM advertising", "no unsolicited DMs", "do not DM members", "staff will never DM you first", "zero tolerance". **REPORTED:** a 2026 rules template for crypto servers says "Scam-related violations result in immediate permanent bans" and "Report suspicious DMs or links to the team immediately". https://www.mava.app/blog/discord-server-rules-templates-best-practices (2026-04-30)
- **Heavy alt and proxy detection.** See section 5. A verification step that opens a web page (Double Counter and similar) will fail on a proxy and will link the user's accounts. If more than one of the user's accounts is meant to be in the same niche, skip these servers.
- **Dead servers.** No human message in general chat for hours at the server's peak time.

## 4. What to read before the first message

Order to read, all inside the server after joining (most of it needs membership):

1. **Rules Screening pop-up.** DOCUMENTED (search extract): admins can set rules "that new members must explicitly agree to before they can talk, react, or DM other members". Store the rule text before accepting. https://support.discord.com/hc/en-us/articles/1500000466882
2. **Onboarding questions.** DOCUMENTED (search extract): Community Onboarding asks customization questions; each answer assigns channels or roles; skipped ones live in a "Channels & Roles" tab. Answer truthfully. https://support.discord.com/hc/en-us/articles/11074987197975
3. **Apply to Join form**, where used. DOCUMENTED (search extract): an application form reviewed by admins from the Members page; it cannot be edited after sending. https://support.discord.com/hc/articles/29729107418519
4. **Rules channel** (rules, info, read-me, start-here, guidelines, faq).
5. **Pinned messages** in the channels the account will talk in.
6. **Channel topics** (the line under the channel name). Often carries the channel's own rule, such as "one post per day" or "no links".
7. **Roles list and role-gated channels.** Some servers unlock posting, links, images or the promo channel only at a level or a role.
8. **Verification bot message**, if any (section 5).

How to turn rules into a policy record (the hub should store these per server):

| Field | What to look for | Meaning |
|---|---|---|
| promo | "self-promo", "showcase", "share your work" channel named | Allowed there only, at the stated frequency |
| promo | "ask staff before advertising", "open a ticket" | Not allowed without a human request by the user |
| promo | "no advertising", "no self-promotion", "no shilling" | Never. No product names, no hints |
| links | "no links", "links for level X", "no invites" | No links at all for this account |
| dm | "no DM advertising", "no unsolicited DMs", "do not DM members", "report DMs" | No DM talk about the brand, even if the other person wrote first with a general question. Answer in the channel instead |
| dm | silent | Default to the hub's rule: only reply, never start |
| bait | "no 'DM me' posts", "no soliciting", "no begging", "keep business in channel" | Posts that invite DMs are banned |
| posting | slowmode, "one post per day", "feedback for feedback" | The hub's per-server pacing |
| new | "no posting in first X days", level gates | Earliest first-message date |

- **GUESS.** When the rules are silent on promotion, treat it as not allowed. Moderators judge by intent, not by wording. A "vague" post that fishes for DMs is read as advertising, and in trading servers as a scam.
- **DOCUMENTED.** Discord's own list of DM spam: "unsolicited messages and advertisements", "mass server invites", repeated identical messages. https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- **DOCUMENTED.** Members are told to protect themselves from exactly this: turning off DMs from server members stops "bad apples hiding inside larger communities". Page dated 2022-02-03. https://discord.com/safety/understanding-and-avoiding-common-scams
- **DOCUMENTED (search extract).** DMs from non-friends in shared servers can land in Message Requests or a Spam folder that "cannot be disabled". So a reply to a stranger may not even be seen. https://support.discord.com/hc/articles/7924992471191

## 5. What moderators and their bots see about a new member

- **DOCUMENTED.** Discord's Members page "displays relevant safety information about their members like join date, account age, and safety-related flags that we call Signals (such as unusual DM activity or timed out users)". Article first published 2023-10-24. https://discord.com/safety/safer-place-for-teens
- **DOCUMENTED (search extract).** "Activity Alerts will notify you as to any abnormal numbers of joins or DMs." Security Actions let admins pause invites and "pause DMs between non-friends that are members within the server". https://support.discord.com/hc/en-us/articles/17439993574167
- **GUESS.** What sets the "unusual DM activity" signal is not published. A forum thread asks exactly that and has no official answer. Assume that several new DM conversations with members of one server in a short time can set it, whoever wrote first.
- **DOCUMENTED.** AutoMod: "Block Spam Content" blocks "messages and links that have been widely-reported as spam"; custom keyword rules; "Block Mention Spam"; a rule to block words in member profile names. Blog dated 2022-09-21, old. https://discord.com/blog/new-anti-spam-raid-automod-safety-update
- **DOCUMENTED.** Discord has a system that "monitors servers for inauthentic behavior from new members" and can put a server in a safe mode with captchas. Dated 2021-11-12, old. https://discord.com/safety/how-discord-is-fighting-spam
- **DOCUMENTED (Wick docs, undated).** Join Gate can act on: accounts with no profile picture, "new accounts" (age set by admins), "any accounts with discord invites in them" (advertising names), and chosen usernames. In its heat system, advertisements "by default ... generates maximum heat and may lead to an instant timeout/kick/ban". Repeating the same or a similar message counts against the member. Verification can be a captcha or a web check. https://docs.wickbot.com/intro/features
- **DOCUMENTED (Double Counter docs, undated).** Alt detection uses "shared IPs, cookies, and other algorithmic data" and also links accounts that "used the same device to attempt to verify". "The alt detection is permanent." A "VPN Intrusion" is raised when "the IP was sourced from a hosting service" (VPN, proxy, CDN); the user must turn it off and verify again. https://docs.doublecounter.gg/double-counter-en/alt-detections-and-vpn-intrusions
  - Consequence for this app: the hub's per-profile proxies will fail this check if they are datacenter or VPN addresses. Two of the user's accounts verifying from one machine or one address get linked for good, across every server that uses the bot. Captchas and web checks are the user's to do in any case.
- **REPORTED.** A "new here" badge shows next to a member's name for the first one to two weeks in a server (fan wiki says one week, a forum post says two). Everyone can see that the account just arrived. https://discord.fandom.com/wiki/Badge
- **Not covered.** I could not read the MEE6, Carl-bot or Dyno docs (blocked or empty). They have link and invite filters; details unverified.

## 6. How many servers, and what a believable join history looks like

- **DOCUMENTED (search extract).** Account cap: 100 servers, 200 with Nitro; Nitro Basic stays at 100. https://support.discord.com/hc/en-us/articles/33694251638295-Discord-Account-Caps-Server-Caps-and-More
- **REPORTED (weak, one aggregator, unnamed 2023 surveys).** Average servers per user: 12.4. https://worldmetrics.org/discord-user-statistics/
- **DOCUMENTED.** "Joining a lot of servers simultaneously or sending a large number of friend requests might be considered spam." "We will enforce rate limits against spammers who might take advantage of this through bulk joins or bulk requests." "We take action against accounts that join servers too frequently." Page dated 2022-05-12. No number is given. https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- **REPORTED (one tech blog, updated 2025-10-15).** After "joining a bunch of servers within a short span" Discord blocks further joins "for a few hours". https://beebom.com/how-fix-discord-unable-to-accept-invite-error/
- **REPORTED (weak).** One page claims "10 joins per 10 minutes". It has no source. Do not use it.
- **No source** gives joins per day that are "safe" or "flagged". The search budget ran out before I could collect forum reports, so I have no independent user numbers either.

Cautious numbers, all **GUESS**, to be the user's own soft caps:

| Item | Suggested soft cap |
|---|---|
| Account before first join | Verified email and phone, avatar, display name, bio. At least 7 days old |
| Joins in week 1 of use | 2 to 3 in total, never 2 on the same day |
| Joins later | At most 1 a day, 3 to 5 a week |
| Gap between two joins | Hours, not minutes. Never back to back |
| Total servers, month 1 | 8 to 15 |
| Total ceiling | 25 to 30. Far below 100 on purpose |
| Servers the account really talks in | 3 to 6 |
| Lurking before first message | 24 to 72 hours and at least 2 reading sessions |
| Promo-adjacent content | Not while the "new here" badge shows (first 2 weeks in that server) |

Why these (GUESS): a real person collects servers over months from mixed sources. Ten servers of one niche in one week, each followed by posts within minutes, is the pattern of a marketer or a raid account. Moderators cannot see a member's full server list, but Discord can.

## 7. Entering politely

- Accept the rules only after storing them (section 4).
- Answer onboarding questions truthfully and pick the roles a real member of that niche would pick. Do not take every role. **GUESS.**
- If an intro channel exists and the rules ask for an intro, write one short, honest line about what the account does and is into. No product name, no link. If the rules do not ask, skip it. **GUESS.**
- First messages: answers and reactions to other people's posts in general chat, on their topic. The hub's existing text check (no link, no pitch, no product name, human-length) fits as is.
- Wait out the verification level timers: 5 minutes of account age (Medium), 10 minutes of membership (High). DOCUMENTED above.
- Third-party verification (captcha, web page, phone): hand to the user. If it cannot be passed honestly, leave.
- Do not send friend requests to members. DOCUMENTED example of what gets action: "you send a friend request in just a few minutes to everyone you see in a thousand-person server".
- The profile carries the pitch, not the messages. Check each server's rules on profile content: Wick can act on invites in names, AutoMod can block words in profile names. DOCUMENTED above.

## 8. Leaving servers

- **REPORTED.** Discord posts no notice when a member leaves, but moderation bots often log leaves in a staff channel, and admins see them in their logs. https://alvarotrigo.com/blog/discord-notify-leave-server/
- **REPORTED.** Rejoining soon after leaving can be rate-limited or refused. (Search extract of community sites.)
- **GUESS.** Leave when: the rules forbid everything the account is there for, the server is dead, it turns out to be an ad dump or a scam hub, or it demands a verification the user will not do. Leave quietly. No goodbye post.
- **GUESS.** Do not leave in bulk. One leave a day at most. Do not leave within a day of joining unless the server is harmful. Do not rejoin within 30 days.
- **DOCUMENTED.** After a server ban, coming back with another account is "ban or block evasion", listed under harassment in Guidelines item 1. Do not do it. Mark the server as closed for every account of the user.

## 9. Starter list of server types per niche

Member numbers are OBSERVED on discord.com/servers on 2026-12-07 and are examples of the type, not a recommendation to join. Strictness is mostly GUESS, because rules channels need a login. Each one must be read before use.

### 9.1 Memecoin and Solana trading

- Types:
  - Official communities of trading terminals, bots and launch platforms (66,000 to 107,000 members seen). These are rivals' shops for a trading-tool maker.
  - "Trenches" trader groups (28,000 to 102,000 seen).
  - Wallet-tracker and scanner tool communities (about 4,400 seen).
  - Call and signal groups ("free daily calls", "elite callers").
  - Mega crypto hubs with advertising and collab channels (364,934 members, 0.4 percent online).
  - Chain and developer communities.
- Find: directory search "memecoin", "solana", "trenches", "pump", "onchain", "defi"; tool websites and X profiles; discord.me tags crypto (1,917) and trading (1,494).
- Strictness: the highest of all niches. Scam offences are instant permanent bans (REPORTED template). "Staff will never DM first" is standard wording (REPORTED, seen in a listing). A stranger's DM is assumed to be a wallet drainer. One open-source project's server banned all crypto talk after a token scam (REPORTED, single case).
- Verdict: the "get them to DM us" idea is the worst fit here. Use these servers to read the market and to be a known, helpful name. Promotion only in a named self-promo or tools channel, and only where rules allow it.

### 9.2 Prediction markets

- Types:
  - Official exchange communities (about 45,400 members, 12 percent online).
  - Newer market platforms' servers (5,600 to 11,700 seen).
  - Tool and analytics communities for traders (about 3,400 seen).
  - Independent trader groups, some paid through Whop.
  - Sports-pick and fantasy servers (669,357 seen), a different crowd.
- Find: directory search "prediction markets", "event contracts", "forecasting", plus platform names; the platforms' own sites; X. The search is noisy: Roblox "prediction" and "stock notifier" servers come up.
- REPORTED: traders use Discord to debrief after events (Bloomberg and NPR, 2026, via search extract).
- Strictness: high in official exchange servers (regulated companies, **GUESS**: no third-party bot promotion). Medium in independent trader groups. Tool communities are rivals' shops.

### 9.3 Short-form clippers and faceless-channel makers

- Types:
  - Campaign and payout servers run by clipping agencies and platforms (12,000 to 92,000 members seen; "paid per 1,000 views").
  - Learning communities for faceless and "YouTube automation" channels (5,300 to 36,800 seen).
  - Course sellers' servers.
  - Clip-tool companies' servers (about 52,000 seen), rivals.
  - Scene-pack and editing-resource servers (about 100,000 seen).
- Find: directory search "clipping", "clippers", "faceless", "youtube automation", "shorts"; Whop and Content Rewards campaign pages; creators' YouTube descriptions.
- Strictness: campaign servers are businesses. **GUESS:** they ban promotion of other tools and of other campaigns, and many gate chat behind verification of social accounts. Learning communities usually have a wins or showcase channel (GUESS). This is the niche where a helpful tool-maker account is most plausible, because members ask tool questions all day.

### 9.4 Video editing

- Types:
  - Software-centred communities (about 28,000 seen).
  - Help hubs (about 75,000).
  - Commission and job servers (77,000 to 156,000).
  - Creator-run preset and tutorial servers (11,600 to 98,000).
  - Tool companies' servers.
- Find: directory search "video editing", "editors", "after effects", "davinci", "premiere", "capcut"; editors' YouTube channels.
- Strictness: medium. Feedback and portfolio channels are common (OBSERVED in descriptions). Job servers have fixed formats for hiring posts. **GUESS:** unsolicited DMs are often banned there because of fake-client scams.

### 9.5 Music production

- Types:
  - Large general producer communities (46,000 to 99,000 seen).
  - Feedback servers (about 10,000).
  - Producer-YouTuber communities.
  - DAW and plugin makers' servers.
  - Genre servers.
- Find: directory category Music with search "music production", "producers", "beatmakers", "feedback", DAW names; producers' YouTube channels; Disboard tag "feedback".
- Strictness: medium. OBSERVED in listings: "no spam and no self-promo dumps", a "self-promo channel (1hr)" (timed slots), feedback-for-feedback systems. **GUESS:** promo channels are allowed but nobody reads them. A new DAW gets attention through shared work and honest answers, not through the promo channel. Another DAW maker's server is a rival's shop.

### 9.6 PC tweaking and gaming performance

- Types:
  - Tweaker-run servers that sell tuning or ship their own optimizer (5,800 to 28,800 seen; "premium tweaking services", "the free PC optimizer").
  - Testing communities ("No placebo zone").
  - Hardware and overclocking communities.
  - Esports-settings and game-specific performance channels in game servers.
- Find: directory search "tweaks", "optimization", "fps", "latency", "overclocking"; tweak YouTubers' descriptions.
- Strictness: high in tweaker-run servers, since most are a rival's store (GUESS). Many are not in English (OBSERVED: an Arabic store server). Young audience, fast bans. Testing and hardware communities are stricter on claims than on promotion: unproven "boost" talk gets mocked or removed (GUESS).

### 9.7 AI tools and automation builders

- Types:
  - Vendor communities of automation platforms (5,600 to 92,000 seen).
  - General builder communities (about 18,500).
  - Open-source project servers (161,000 seen for a home-automation project).
  - Chatbot-builder communities (about 29,800).
  - Big AI-lab and model communities (one at about 432,900 per a search extract).
- Find: directory category Science & Tech with search "automation", "ai agents", "llm", "workflows", "no-code"; GitHub READMEs; tool docs; discord.me tags ai and automation.
- Strictness: the most tolerant niche. "Share what you built" is part of the culture (REPORTED: a vendor listing says members "share what they've built"; a community post says "build in public ... share your work — that's welcome here"). Still channel-bound, and vendor servers remove rival promotion.
- Note: describing a tool that automates personal social accounts will draw rule and ban questions in these servers. Answer them honestly.

### 9.8 Social-media growth and SMM

- Types:
  - Advertising and self-promo dumps (most of the directory results, 1,400 to 24,700 members).
  - Follow-for-follow and engagement exchanges.
  - Sellers of followers and likes.
  - Agency-owner (SMMA) communities (6,000 to 25,500 seen).
  - Scheduling-tool communities (about 7,300 seen).
  - Creator-growth communities.
- Find: directory search "smma", "content creators", "creator economy", "social media marketing"; skip results with "advertising", "promo", "f4f" in the name.
- Strictness: dumps have no rules worth the name and no readers. Agency and tool communities are medium: promo in set channels, rival tools removed (GUESS).
- Stay out of the first three types (section 3.2).

---

## What the hub should enforce

1. **A server record before any join.** Fields: source of the invite, date vetted, members, online, online share, language, founded date, verification level, verification bot seen, type (from section 9), reason for joining. No record, no join.
2. **Refuse joins of blocked types.** Names or descriptions with advertising, promo, join4join, follow4follow, f4f, giveaway farm, panel, "buy followers", token or account generators. User can override per server, with a plain warning.
3. **Online-share warning.** Under 2 percent online share: warn and require the user's yes. (GUESS threshold, user's number.)
4. **Join limits as user-set numbers with soft caps.** Per day, per week, minimum gap between joins, total servers. Suggested soft caps from section 6. Count leaves too.
5. **No joining at all** while the account is new to the hub (first days are read-only), during the 48-hour read-only period after any human check, and whenever Discord shows a limit notice, a captcha or a phone prompt.
6. **Stop on Discord's own signals.** If the page shows a Limited Access bar, "You are being rate limited", "Unable to accept invite", or a verification prompt: stop all Discord actions, tell the user, start the read-only period.
7. **Rules gate.** No message, reaction or DM in a server until the rules text has been read and saved and a policy record exists (promo, links, dm, bait, posting, earliest first message). Rules Screening and onboarding answers are logged word for word.
8. **Policy record drives refusals.** Promo "never": refuse any text that names or hints at the brand in that server. Links "no": refuse links. DM rule present: refuse brand talk in DMs with members of that server and refuse any post that invites DMs ("dm me", "hmu", "message me"). Unknown: treat as forbidden.
9. **Lurk timer per server.** No first message before the user's lurk time (suggested 24 to 72 hours and two reading sessions) and never before the verification-level timers have passed.
10. **New-member period.** For the first 14 days in a server: replies and reactions only, no showcase posts.
11. **Per-server pacing.** Messages per day per server, slowmode respected, one showcase post per the channel's stated frequency, no same or near-same text across servers (Wick counts similar messages).
12. **No friend requests to server members.** No cold DMs (existing rule). Keep the 2-messages-per-thread rule for DMs.
13. **DM volume guard per server.** Count new DM conversations with members of one server per day and per week, even inbound ones, and warn early. Mods get an "unusual DM activity" signal.
14. **One account per server.** Never let two of the user's accounts, in any profile, join the same server. Refuse the second join.
15. **Third-party verification is the user's.** If a verification link, captcha or phone step appears, hand it to the user. Warn that web verification can fail on a proxy and can link accounts permanently.
16. **Ban handling.** If the account is banned, kicked or timed out in a server: mark the server closed for every account of the user, never rejoin, and count it. Two bans in a week: pause Discord and tell the user.
17. **Leave limits.** At most one leave a day, no rejoin within 30 days, no leave-and-rejoin.
18. **Rivals list.** Let the user mark servers as "rival's shop": lurk-only, no messages about products at all.
19. **Web-visibility flag.** Mark Discoverable servers. Remind the user once to choose the "Show my message content from Discoverable channels on web pages" setting.
20. **Periodic re-read.** Re-read the rules channel every few weeks and when a rules-changed notice appears. Update the record.

## What the AI should be told

1. Running this account by automation breaks Discord's rules and the account can be terminated. Act so that every single action would be fine if a moderator watched it.
2. Never join a server on your own idea. Join only servers the hub has a vetting record for and only when get_today (or its Discord equivalent) lists a join.
3. Vet first in a normal tab: discord.com/servers search, the server's public page, online share, language, founded date. Record what you saw.
4. After joining, read before you type: rules pop-up, rules channel, pins and channel topics of the channels you will use, roles. Save the rule text. Fill the policy record. If something is unclear, mark it forbidden.
5. Answer onboarding questions honestly. Pick only roles that fit. Do not solve captchas or verification pages. Tell the user.
6. Lurk first. Your first messages are short replies to what someone just said, on their topic.
7. No product name, no link, no pitch, no "dm me", no hint that you sell something, unless this server's record says a showcase channel allows it. Then post there only, once, in the form that channel asks for.
8. Never write "DM me" or any line meant to pull people into DMs in a server whose rules forbid advertising, soliciting or unsolicited DMs. In trading and crypto servers never, whatever the rules say.
9. Never start a DM. Never send a friend request to a member. If someone DMs you, answer the question they asked, briefly. If the server bans DM advertising, keep the brand out of the DM and answer in the channel instead.
10. If a moderator warns you, stop that behaviour in that server for good, say sorry once, and log it. Do not argue.
11. Do not repeat a message, or a close copy, in another server or channel.
12. Stay out of ad dumps, join-for-join, follow-for-follow and seller servers. If a server turns out to be one, tell the hub and leave quietly.
13. In a rival's server, read only.
14. Leave quietly. No goodbye post. Never rejoin a server that banned or kicked the account, with any account.
15. If Discord shows a limit bar, a rate-limit message, a captcha or a phone prompt, stop everything on Discord and tell the user.
16. Remember that public-channel messages in Discoverable servers may appear on the open web. Write nothing you would not want found by search.

## Open questions

1. What exactly sets Discord's "unusual DM activity" signal? Not published. Does an inbound DM that the account answers count?
2. Are there any real numbers for join frequency before a rate limit or a Limited Access flag? I found none from Discord and could not finish the forum search.
3. How do moderators in each niche actually treat "DM me" bait and members who answer DMs with a product? Needs reading of real rules channels with a logged-in account, by hand, in 5 to 10 servers per niche.
4. Which verification bots do the target servers use, and do the user's proxies pass them? If proxies are datacenter addresses, Double Counter will fail them.
5. Does the owner want more than one account per niche? If yes, alt-linking is a real constraint, and servers with web verification must be split between accounts or skipped.
6. Should accepting Rules Screening and Apply-to-Join forms be done by the AI, or shown to the user first? They are promises made in the user's name.
7. Help-centre articles (self-bots, account caps, Limited Access, Rules Screening, Onboarding, Activity Alerts, Message Requests, Discover tab, Apply to Join) were read only as search extracts. Someone should re-read them in a browser and check the wording and dates.
8. MEE6, Carl-bot and Dyno filter behaviour was not verified. Disboard, Discadia, top.gg and CommunityOne pages were not readable by my tool.
9. The new Terms take effect 2026-12-15. Does the final text change anything about automation beyond "auto-messaging"? Re-read on that date.
10. Is the owner's own server planned as the place DMs should lead to? If so, a server invite in the profile is itself a trigger for Wick's "advertising accounts" gate in other servers.
