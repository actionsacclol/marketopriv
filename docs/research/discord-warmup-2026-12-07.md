# Discord: warm-up, pacing and numbers

Research date: 2026-12-07. Topic: numbers and shapes for a believable Discord user account, for a warm-up ramp and daily soft caps.

Labels used: **DOCUMENTED** (Discord or the tool's own page says it), **REPORTED** (users, moderators or marketers say it), **GUESS** (my inference).

## Summary (10 lines)

1. Discord publishes almost no numbers for user accounts. It publishes the server gates (5 minutes account age, 10 minutes in the server, phone) and the hard caps (100 servers, 1,000 friends). Everything else is "we may take action".
2. Running a user account with an AI is banned in plain words: "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." Real mouse and keyboard input does not change the rule. It only changes how it could be noticed.
3. Discord names three things as spam signals: joining many servers at once, many friend requests, and many new DMs to non-friends. The hub should do none of the last two and very little of the first.
4. Moderators see account age, join date, the invite used and an "Unusual DM Activity" flag for every member. A new account is visibly new.
5. Most trouble will come from server moderators and their bots, not from Discord. Bot defaults are tight: more than 5 messages in 5 seconds is spam, repeated or similar text adds "heat", an advert gets the maximum.
6. The owner's plan (people DM us, we never DM first) fits the rules of the platform. Replies in a DM the other person opened are not "new DMs", which is what Discord limits and flags.
7. Real members mostly read. Discord's own healthy target is 30% of members talking. A believable account talks in a few servers and lurks in the rest.
8. The ramp below is slow on purpose: about a week of reading and reactions, first messages in week 2, steady state after a month at 15 to 40 messages a day. Every number in it is a GUESS unless marked.
9. After a captcha, a verification prompt, Limited Access or a server ban the account should go read-only for days, not hours. Discord Support says a rate limit needs "at least 48 hours".
10. Limits of this report: Discord's support site refused direct page reads and the session's web-search budget ran out before I could collect independent Reddit and moderator reports. The REPORTED ranges are thin. Sellers of proxies and anti-detect browsers give numbers with no source and they overstate what is safe.

## 1. The rule, stated bluntly

- **DOCUMENTED.** Community Guidelines, effective 2025-09-29, rule 14: "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." Rule 13: "Do not send unsolicited bulk messages (or spam) to others." Rule 15: "Do not engage with our service in an inauthentic way." Rule 19: "Do not evade permanent Discord-level enforcement actions", which includes "creating new or using existing accounts". https://discord.com/guidelines
- **DOCUMENTED.** Platform Manipulation Policy Explainer, 2024-03-15: "Don't modify the Discord client for any reason — including automating account actions". It lists "user accounts modified to perform automated actions (self-bots)" as a spam method. "Don't send multiple unsolicited messages to other users". "We will also take action on accounts registered for the purpose of carrying out platform abuse." https://discord.com/safety/platform-manipulation-policy-explainer
- **DOCUMENTED.** Terms of Service (page showed effective date 2026-12-15 when read on 2026-12-07, so a new version is about to start): no "spamming, auto-messaging, or auto-dialing people through our services". Discord may "suspend or terminate your account ... with or without notice". https://discord.com/terms
- **DOCUMENTED** (read through a search summary, the support site blocked a direct read). Support article "Automated user accounts (self-bots)": automating normal user accounts outside the OAuth2/bot API is forbidden and can result in account termination. https://support.discord.com/hc/articles/115002192352
- **DOCUMENTED.** Safety page, 2022-05-12: "Using a user token in any application (known as a selfbot)" may result in suspension or termination. https://discord.com/safety/360044104071-tips-against-spam-and-hacking

What this means in practice:

- The hub does not use a token or the API. That removes the easiest technical tell. It does not make the use allowed. **GUESS:** Discord cannot easily see real input in a real Chrome, so detection comes from behaviour (what, where, how often), from reports by members, and from moderators.
- The account can be disabled with no warning and no working appeal. Spam enforcement is bulk and automatic: Discord reported 35,456,553 accounts disabled for spam in the first half of 2024 and 32,973,473 in Q4 2023. (**DOCUMENTED**, via search summary of the transparency reports. https://discord.com/safety-transparency-reports/2024-h1 )
- A ban can reach other accounts. The Account Switcher article says Discord "may take action on any account that we can determine belongs to the user". (**DOCUMENTED**, via search summary. https://support.discord.com/hc/en-us/articles/4412732047127 )
- Treat every Discord account the hub runs as one that can be lost. Do not run it on an account the user cannot afford to lose (their personal account, the owner account of their own server).

## 2. What a new account cannot do, and for how long

### Server gates (published)

- **DOCUMENTED.** Verification levels, developer docs: LOW "must have verified email on account"; MEDIUM "must be registered on Discord for longer than 5 minutes"; HIGH "must be a member of the server for longer than 10 minutes"; VERY_HIGH "must have a verified phone number". https://docs.discord.com/developers/resources/guild
- **DOCUMENTED.** Discord's moderator guide (2022-06-03) recommends Medium for small and mid servers and High for servers over 10,000 members. https://discord.com/safety/auto-moderation-in-discord
- **DOCUMENTED.** Membership Screening: a member who has not accepted the rules is "pending" and "will initially be restricted from doing any actions in the guild". Same developer page.
- **DOCUMENTED.** Error text the client can hit: 50009 "Channel verification level is too high for you to gain access"; 40002 "You need to verify your account in order to perform this action". https://docs.discord.com/developers/topics/opcodes-and-status-codes
- So with email and phone verified by the user, the only waits Discord itself sets are 5 minutes (account) and 10 minutes (server).

### Gates set by servers (not published by Discord)

- **DOCUMENTED** (Wick docs, v5.3.0). Join gate filters: "New Accounts ... The age required to join can be set up by the admins"; "No Avatars"; "Advertising Accounts: Takes action on any accounts with discord invites in them"; a username filter. No default age is given. Since v5.2.0 the minimum age can be anything from 5 seconds up. https://docs.wickbot.com/intro/features and https://docs.wickbot.com/changelog/v5.x/5.2.0
- **DOCUMENTED.** Discord AutoMod has a MEMBER_PROFILE trigger: "check if member profile contains words from a user defined list of keywords", with an action that "prevents a member from using text, voice, or other interactions". A profile full of advert words can lock the account out of a server on join. https://docs.discord.com/developers/resources/auto-moderation
- **REPORTED.** Moderators commonly set account-age gates in days, not minutes. I found no survey with a number. One itch.io commenter says a server wanted accounts at least 4 days old. **GUESS:** an account under 7 to 30 days old will be bounced or held by a noticeable share of large servers.
- Many servers put a captcha or web check on join (Wick: "Captcha, web verification or even an instant verification"). The hub must not solve those. The user does.

### What moderators see about a new account

- **DOCUMENTED** (Discord, 2023-10-24). The Members page shows "join date, account age, and safety-related flags that we call Signals (such as unusual DM activity or timed out users)". https://discord.com/safety/safer-place-for-teens
- **DOCUMENTED** (support article, via search summary). It also shows the invite link used. "Unusual DM Activity" flags members who "send a large number of new DMs to server members who aren't friends in the last 24 hours". Discord says it "can't share the specific details". https://support.discord.com/hc/en-us/articles/15946797617431
- **DOCUMENTED.** Discord detects DM spam and raids per server and tells moderators: the server object carries `dm_spam_detected_at` and `raid_detected_at`. Moderators can pause DMs between non-friend members and pause invites, up to 24 hours at a time. https://docs.discord.com/developers/resources/guild
- **REPORTED** (fan wiki and forum posts). A "new member" badge shows next to a name for about the first week in a server. A "new to Discord" flair shows on accounts under about a week old. https://discord.fandom.com/wiki/Badge
- **DOCUMENTED.** A member who leaves and comes back carries the flag DID_REJOIN ("Member has left and rejoined the guild"). Bots can read it.

### DMs and friend requests

- **DOCUMENTED.** No number is published for DMs from a new account. The API error is 40003 "You are opening direct messages too fast". The limit is on opening new DMs.
- **REPORTED** (third-party guide, 2026-11-04). Client text: "You are sending too many new direct messages. Hold off for a few minutes before trying to message this person again." The author states Discord does not publish the limit and forum figures are anecdotes. https://aiticketbot.com/blog/discord-too-many-direct-messages
- **DOCUMENTED** (via search summary). DMs from non-friends can go to a Message Requests folder. DMs Discord suspects are spam go to a Spam folder. https://support.discord.com/hc/articles/7924992471191
- **DOCUMENTED** (2026-02-09, updated 2026-02-24). Teen-by-default settings: "Direct messages from people a user may not know are routed to a separate inbox by default" and "People will receive warning prompts for friend requests from users they may not know". Global rollout was delayed to the second half of 2026. Cold DMs and cold friend requests now land badly by design. https://discord.com/press-releases/discord-launches-teen-by-default-settings-globally
- **DOCUMENTED.** Friend cap 1,000 (error 30002). Pending outgoing requests cap 1,000 (support article, via search summary). No per-day number is published.
- **DOCUMENTED** (2022-05-12). "Joining a lot of servers simultaneously or sending a large number of friend requests might be considered spam." Sending requests in a few minutes to everyone in a thousand-person server may lead to action.
- **REPORTED** (Discord Support's account on X, about September 2024, read through a search snippet). "A rate limit is an automated security system that is typically activated when you make an action too quickly (such as sending out friend requests). Please wait at least 48 hours before trying the action again. Unfortunately, we are not able to manually remove a rate limit." https://x.com/discord_support/status/1831679999834821114
- **REPORTED, unverified.** One troubleshooting site claims 20 friend requests a day, 5 a minute, 3 a second, and 5 a day for restricted accounts. It cites no Discord source. Do not build on it. https://wisechecker.com/discord-friend-request-failed-error-causes/

### Joining servers

- **DOCUMENTED.** Hard cap 100 servers (200 with Nitro). Error 30001 "Maximum number of guilds reached (100)". https://support.discord.com/hc/en-us/articles/33694251638295
- **DOCUMENTED** (2022-05-12). "we take action against accounts that join servers too frequently" and "we will enforce rate limits against spammers who might take advantage of this through bulk joins or bulk requests". No number.
- I could not find the exact text of the "wait before joining more servers" message in any page I could open. The builder must capture it from a live account.
- **REPORTED, seller claim.** A mobile-proxy seller says 3 to 5 joins a day per account is the maximum and that 20 or more joins within minutes triggers detection. No source. https://www.coronium.io/blog/comprehensive-guide-to-managing-multiple-discord-accounts

### Messages, reactions, slow mode

- **DOCUMENTED.** Slow mode is 0 to 21,600 seconds (6 hours) per channel. Only bots and members with Bypass Slowmode skip it. Error 20016. https://docs.discord.com/developers/resources/channel
- **DOCUMENTED.** Other errors that exist: 20028 "The write action you are performing on the channel has hit the write rate limit"; 40004 "Send messages has been temporarily disabled"; 30046 "Maximum number of edits to messages older than 1 hour reached"; 200000 "Message was blocked by automatic moderation"; 240000 "Message blocked by harmful links filter"; 30010 "Maximum number of reactions reached (20)" per message.
- **DOCUMENTED.** Discord says "rate limits should not be hard coded". It publishes no per-user message rate. https://docs.discord.com/developers/topics/rate-limits
- **REPORTED.** The client shows "You are being rate limited" and, for fast chat, an "Enter the chill zone" notice. Unofficial library notes give about 5 messages per 5 seconds per channel as the route limit. Not confirmed by Discord.
- **DOCUMENTED** (Probot docs). Spam rule: "more than five messages within a five-second window". Emoji spam: 8 or more. Caps: 70%. https://docs.probot.io/docs/modules/automod
- **DOCUMENTED** (Wick docs). "Every message, no matter how harmless, contributes to the heat system." "Spamming the same message or a one resembling the previous is taken into account as a bad move." Advertisement: "By default, it generates maximum heat and may lead to an instant timeout/kick/ban." There is also extra heat in quiet channels.
- **DOCUMENTED.** Discord AutoMod: mention limit up to 50 per message; a spam filter trained on messages users reported; it does not look at speed.
- **DOCUMENTED** (Discord safety page). DM spam example: "multiple messages with the same content over a short period of time".
- **DOCUMENTED.** A server timeout can last up to 28 days.

## 3. Flag, lock and disable thresholds

Plain statement: **no source gives a real threshold.** Discord says it will not publish them. What exists:

| Action | Discord's words | Reported numbers | My read |
|---|---|---|---|
| Server joins | "join servers too frequently" gets action (DOCUMENTED) | Seller: 3-5 a day max, 20+ in minutes triggers (REPORTED, no source) | GUESS: bursts matter more than totals. Stay at 1 a day. |
| New DMs to non-friends | "Unusual DM Activity" = "large number" in 24 hours (DOCUMENTED) | Forum users: fast DMs led to a lock asking for a phone (REPORTED) | The hub sends zero. Keep it zero. |
| Friend requests | "large number ... might be considered spam" (DOCUMENTED) | Forum: account disabled after requests to all members of a server. Discord Support: wait 48 hours after the limit (REPORTED) | The hub sends zero. |
| Same text | "same content over a short period" is spam (DOCUMENTED) | Wick: similar text counts too (DOCUMENTED) | Never reuse a sentence, in any server. |
| Message speed | Not published | Probot: over 5 in 5 seconds (DOCUMENTED) | Server bots act long before Discord does. |
| Reactions | Nothing published | Nothing found | GUESS: low risk if slow. Unknown. |

- **DOCUMENTED** (Limited Access FAQ, via search summary and two third-party restatements). In Limited Access the account cannot join new servers, start new DMs or send friend requests. It can still message existing friends. Other users cannot see it. The way out is the "Regain Access Here" button or a ticket. No duration is published. https://support.discord.com/hc/en-us/articles/6461420677527-Limited-Access-FAQ
- **REPORTED.** Banner text: "Hey, something looks off with your account so we limited your access." Some new accounts were restored by ticket "within a day or two". Reports of new accounts suspended right after creation rose in late November 2026. A VPN at sign-up is named as a possible cause, not confirmed. (2026-12-02) https://www.windowsdigitals.com/discord-account-suspended-after-creating/
- **DOCUMENTED** (Verification Required FAQ, via search summary). Discord may ask for email and phone when its systems "detect activity". The number cannot already be on another account. VOIP, burner and landline numbers are refused (second-hand). A recently used number may need 24 to 48 hours. https://support.discord.com/hc/en-us/articles/6181726888215-Verification-Required-FAQ
- **DOCUMENTED** (2024-03-26). Account standing has five levels: good, limited, very limited, at risk, banned. Repeat violations lead to losing access "for a month, to a year", then for good. https://discord.com/safety/remediation-safe-platform
- **REPORTED.** Violations mostly expire after 90 days. This comes from third-party guides, one of them an anti-detect browser seller. Check the date shown on the Standing page instead.
- **Seller claims are not evidence.** The proxy seller's "detection weights" (payment 95%, phone 90%, fingerprint 85%, IP 80%) are labelled estimates and have no source. The anti-detect browser pages give no thresholds at all, only reasons to buy. Any "safe" number from a tool seller should be read as marketing.

## 4. How real users behave

Solid data is thin. This is what I could source.

- **DOCUMENTED** (Discord, 2024-03-15). Server Insights uses "Discord's benchmark of 30% communicators as a healthy goal". Discord suggests about half of members visiting, and half of those talking. A communicator is anyone who sent one message. So in a healthy server most members did not write at all in the period. https://discord.com/community/understanding-server-insights
- **DOCUMENTED** (study, arXiv 2502.00627, 2025). 2,052,206,308 messages from 4,735,057 users in 3,167 public servers, 2015 to 2024. 17% came from bots. My arithmetic: about 433 messages per user over the whole life of the account in those servers, bots included. The paper gives no median. **GUESS:** the median is far lower, because chat activity is always heavy-tailed. https://arxiv.org/abs/2502.00627
- **DOCUMENTED** (studies). Average typing speed is 52 words a minute on a keyboard (168,000 volunteers, 2018) and 36.2 on a phone (37,370 volunteers, 2019). https://userinterfaces.aalto.fi/136Mkeystrokes/ and https://userinterfaces.aalto.fi/typing37k
- **REPORTED, weak.** Time on Discord: survey-based blogs say 17 to 29 minutes a day; tracker-based blogs say 94 minutes for gamers. No Discord source. "Users are active in about 7 servers" is repeated by statistics blogs with no source.
- **DOCUMENTED** (Discord, 2022-06-03). Level bots only count one message per cooldown window, to stop spam. Third-party docs give MEE6's cooldown as one minute. So servers themselves treat "one meaningful message a minute" as the ceiling of normal chat.
- **Not found:** messages per day for a regular, session lengths, lurking time before a first message, reaction-to-message ratio, edit rates, read-to-reply times on Discord. The 2006 instant-messaging study by Avrahami and Hudson measured replies in windows of 30 seconds to 10 minutes, but I could not read its numbers.
- **GUESS** (from the above): a believable quiet regular writes 5 to 40 short messages on a day they talk, in 1 to 3 servers, skips some days, reacts about as often as they write, and is a silent member in most of the servers they joined.

## 5. The ramp

Before day 1, by the user's own hand: verify email, verify a real mobile number, set an avatar and a normal display name with no advert words and no invite link, sign in to Discord in the Chrome profile, join the first 1 or 2 servers and pass their rules screen and any captcha.

An account the user has already used by hand for months can start at Phase 2. A fresh account starts at Phase 0.

| Phase | Days | Joins/day (total held) | Messages/day in servers | Reactions/day | DM replies/day (conversations others started) | Minutes/day | Confidence |
|---|---|---|---|---|---|---|---|
| 0 Setup | 0 | By the user: 1-2 | 0 | 0 | 0 | 10 | Server gates are DOCUMENTED. The rest is GUESS. |
| 1 Read only | 1-4 | 0-1 (max 3) | 0 | 0 | 0 (user answers by hand) | 10-20 | GUESS. Fits "new member" badge week (REPORTED). |
| 2 First reactions | 5-7 | 0-1 (max 5) | 0 | 3-8 | 2 | 15-25 | GUESS. No data on reactions. |
| 3 First messages, 1-2 servers | 8-14 | 0-1, 3 a week (max 7) | 3-8 | 5-12 | 3 | 20-30 | GUESS. Well under bot spam rules (DOCUMENTED). |
| 4 More servers, talks in 3-4 | 15-30 | 0-1, 3 a week (max 12) | 8-20 | 8-20 | 5 | 25-45 | GUESS. |
| 5 Steady, talks in 3-6 | 31+ | 0-1, 2 a week (max 15-20) | 15-40 | 10-30 | 8 | 30-60 | GUESS. Below the seller's "3-5 joins a day". |

Other daily caps, all phases (GUESS unless marked):

- Servers left: 0 in phases 0-2. Later 1 a day, 2 a week. Never within 24 hours of joining. Never rejoin (DID_REJOIN flag is DOCUMENTED).
- Friend requests sent: 0, always. Research gives no reason to change this. Discord names bulk requests as spam and now warns the receiver.
- Friend requests accepted: 0 in phases 0-1, then up to 3 a day, 5 a day in phase 5. Only from people the account has talked with or who share a server.
- Message requests accepted: same counter as DM replies.
- New DMs opened: 0, always.
- Days off: from phase 3, one or two days a week with reading only or no session.
- Share of sessions that only read: at least 1 in 4, as on the other platforms.

## 6. Spacing rules

Floors that come from documents:

- No message in a server in the first 10 minutes after joining (High level, DOCUMENTED). No message from an account under 5 minutes old.
- Never 5 messages in 5 seconds (Probot, DOCUMENTED). Never the same or a near-same sentence twice (Wick and Discord, DOCUMENTED).
- Obey the slow-mode timer shown in the box. Up to 6 hours (DOCUMENTED).
- No edits to messages older than an hour (a limit exists, DOCUMENTED).

Hub numbers (all GUESS, chosen to sit far inside those floors):

- After joining a server: day 0 read only and finish the rules screen. Reactions from 24 hours. First message from 48 to 72 hours, and only after reading the rules channel.
- Before a first message in a channel in a session: read that channel for at least 2 to 5 minutes and scroll back at least one screen.
- Before any reply: reading time for what is replied to, at about 200 to 250 words a minute, plus 5 to 30 seconds. (The words-a-minute figure is the usual reading-speed figure, not re-checked today.)
- Typing: 35 to 60 words a minute with uneven pauses (DOCUMENTED average is 52). A correction now and then. No paste.
- Same channel: at least 20 to 90 seconds between own messages. At most 3 own messages in a row. At most 6 to 8 an hour per channel.
- Different server: at least 2 to 5 minutes and some reading before the next message.
- Reactions: at least 20 seconds apart. At most 3 per channel visit. Never a row of reactions down one channel.
- Quiet channels: one message, then wait for a person to answer. Wick adds heat in inactive channels (DOCUMENTED).
- DM replies: only after the message was read in a session. Not within seconds. At most 2 messages in a row without an answer.
- Sessions: 2 to 4 a day, 5 to 20 minutes each, 1 to 3 servers per session, at hours a person in the account's time zone is awake.

## 7. After a warning, a check, a lock or a ban

All durations are GUESS except where marked. They are longer than the hub's 48 hours on purpose: Discord's own support says a rate limit needs "at least 48 hours" (REPORTED from Discord Support).

| Event | What the hub does |
|---|---|
| Slow-mode timer | Wait it out. No retry. Not an incident. |
| "Enter the chill zone" or "You are being rate limited" | Stop writing for 1 hour everywhere. Second time in a day: read-only until tomorrow. Log it. |
| AutoMod blocked a message | Do not rephrase and resend. No more messages in that server today. Two blocks in a week there: 7 days read-only in that server. |
| Any limit on joins, DMs or friend requests | 48 hours with none of that action (REPORTED). 48 hours read-only overall. |
| Captcha | Stop. The user solves it. Then 48 hours read-only (existing hub rule). |
| "Verification Required" (email or phone) | Stop all Discord work. The user verifies. Then 72 hours read-only and drop one phase for 7 days. |
| Limited Access bar | Stop all Discord work. The user presses "Regain Access Here". After access is back: 7 days read-only, then phase 2 caps for 14 days. |
| Server timeout | No writing there until it ends plus 3 days. Tell the user why. |
| Server kick | Do not rejoin. Tell the user. 24 hours read-only everywhere. |
| Server ban | Never rejoin, with any account. 72 hours read-only everywhere. Two bans in 30 days: back to phase 3 caps and a plain warning to the user. |
| Warning from Discord or a Standing change | Stop. The user reads it. 14 days read-only. Half caps until the violation shows as expired on the Standing page. At "Very limited" or "At risk": stop running this account. |
| Account disabled | Only the user can appeal. The hub must not help start a replacement account. Rule 19 calls that evasion (DOCUMENTED). |

## 8. Several accounts, IPs and proxies

- **DOCUMENTED** (via search summary). The Account Switcher holds five accounts. Discord may act on every account it can tie to one user, including those in the switcher.
- **DOCUMENTED** (2022-06-03). "Discord uses IP bans to prevent users from creating new accounts, but VPNs can be used to circumvent these bans." https://discord.com/moderation/360060487093-443-ban-evasion-and-advanced-harassment
- **DOCUMENTED.** One phone number per account.
- **REPORTED.** Linking by IP, device or browser fingerprint, cookies and behaviour. This comes from anti-detect browser and proxy sellers and from forum guesses (one user believed a university IP was flagged and every account made on it was disabled). Discord does not publish its signals. An anti-detect seller itself says several accounts on one address is normal for a household.
- **REPORTED, unconfirmed.** Sign-up through a VPN may raise the chance of an early suspension.
- **GUESS, for the hub:** one Discord account per Chrome profile. At most two per IP by default. Each account stays on one steady home-type IP in one country, the same one the user signs in from. Accounts run by one install never share a server, never react to or answer each other (rule 15, fake engagement), and never post the same idea the same day. If one is disabled, assume the others on that machine are at risk and put them read-only for 14 days.

## What the hub should enforce

1. Refuse every action that opens a new DM. Allow typing only in a DM where the other person wrote first.
2. Refuse to send friend requests. Allow accepting, under a daily cap.
3. Daily counters per account with the phase soft caps above: joins, leaves, server messages, reactions, DM conversations answered, requests accepted, minutes. The numbers stay the user's. Warn plainly when they go above the recommended ones.
4. Weekly join cap and a total-servers cap, as well as the daily one. Refuse a second join within 6 hours.
5. Per-server join clock: refuse any message for the first 10 minutes (platform floor) and, by default, the first 48 hours. Refuse reactions for the first 24 hours.
6. Refuse to leave a server within 24 hours of joining. Refuse to rejoin a server the account left, was kicked from or was banned from. Keep that list for good.
7. Refuse a message when the slow-mode timer is showing. Never retry a refused or failed send.
8. Speed floor: at least 8 seconds between any two sends, at most 3 own messages in a row in a channel, a per-channel hourly cap.
9. Text check: refuse any message that matches or closely matches one this account sent before, anywhere. Refuse links, invites, product names, pitches, mass mentions (@everyone, @here, more than 2 mentions).
10. Require dwell time in the channel before the first message there in a session. Require reading time before a reply.
11. Type at human speed with jitter. No paste into the message box.
12. Watch the page for these and stop: captcha frame, "Verification Required", "something looks off with your account", "You are being rate limited", "chill zone", "too many new direct messages", AutoMod block notice, timeout notice, a system DM from Discord. Apply the read-only table in section 7. The exact strings must be captured from a live account.
13. Setup check before the first run: email verified, phone verified, avatar set, display name and bio free of links, invites and advert words. Show the account's age and pick the starting phase from it.
14. Mark a server "needs you" when its join flow shows a captcha, a web check or questions the AI should not answer. The user finishes it.
15. One Discord account per Chrome profile. Two hub-run accounts never in the same server. No reactions or replies between them.
16. After a Discord-level disable: lock the Discord platform for that profile and show the rule-19 warning. Do not offer to add a new account in its place.
17. Log every Discord action with server, channel, kind and time, so the user can see what led to a ban.

## What the AI should be told

1. This is a person's account. It reads far more than it writes. Most sessions are mostly reading.
2. Never DM first. Never send a friend request. Never ask someone to DM. Answer only DMs the other person started.
3. Read a server's rules channel before the first message there. Follow them. Many ban adverts, self-promo and DM solicitation by name.
4. In a new server: day 0 read. Then a few reactions. First message after 2 to 3 days, as a reply to something real.
5. Talk in a few servers. Stay a quiet member in the rest.
6. Write short, specific replies to what was just said. Never the same line twice. Never the same idea in two servers on one day.
7. No links, no invites, no product names, no "check my profile", no "DM me" in servers.
8. Do not speak first in a dead channel. If nobody answers, do not post again.
9. If the box shows a slow-mode timer, wait or move on. Do not retry.
10. A refusal from the hub is final for the day. Do not look for a way round it.
11. If a message is blocked, a moderator warns, or a bot answers with a warning: stop writing in that server and tell the user. Do not argue with moderators. Do not delete and repost.
12. If a captcha, a verification screen, a "limited access" bar or a message from Discord appears: stop and tell the user. Those are the user's.
13. Never rejoin a server after a kick or a ban. Never leave a server right after joining.
14. Do not react in rows. A reaction should follow something read.
15. In DMs: answer what was asked, one or two messages, then wait. No link unless the person asked for one.
16. Never say or imply the account is run by a person at the keyboard if asked directly whether it is a bot. Stop and hand the conversation to the user.

## Open questions

1. Exact on-screen text for the join cooldown, the friend-request cooldown and the rate-limit banners. I could not open Discord's support pages. Capture them from a live account.
2. Real thresholds for joins, reactions and DM replies. No source has them. Only a careful live test on a throwaway account would show where the first prompt appears, and that test itself breaks the rules.
3. Independent user and moderator reports (Reddit, moderator communities) were not collected: the search budget ran out. A second pass should fill the REPORTED ranges.
4. Do replies inside Message Requests count toward "Unusual DM Activity"? The definition speaks of "new DMs". Discord gives no detail.
5. Typical account-age gates on servers in the trading, clipping and creator niches. Needs a look at real servers' rules.
6. The hub's cap of 2 messages per thread fits public threads. A DM conversation the other person opened needs more turns. The user should set a number (my suggestion: 2 in a row without an answer, 8 a day per conversation).
7. Whether a link may ever be sent in a DM reply when the person asks for it, and how often. Discord has a harmful-links filter and a DM spam filter. No number exists.
8. Effect of the age-assurance rollout (second half of 2026) on accounts that have not been age-checked, and whether the check can appear mid-session.
9. Whether Discord's web app in Chrome shows anything to the page when the debugger is attached. Out of scope here, but it decides how visible the hub is.
10. The Terms page showed an effective date of 2026-12-15. Re-read it after that date.
