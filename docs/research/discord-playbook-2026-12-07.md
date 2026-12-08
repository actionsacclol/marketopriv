# Discord playbook: marketing that works (2026-12-07)

Labels: **DOCUMENTED** = Discord or the tool's own page says it. **REPORTED** = users, moderators or marketers say it. **GUESS** = my inference.

## Summary (10 lines)

1. Automating a normal user account is forbidden by Discord in plain words, and the stated penalty is suspension or termination. Real mouse and keyboard input in Chrome does not change that. It only makes it harder to see.
2. Discord disabled about 35 million accounts for spam in six months (H1 2024). Enforcement is automated, fast, and comes "with or without notice".
3. The owner's idea of vague posts that get people to DM us is the exact pattern scammers use. In trading and crypto servers it is the fastest way to be banned and reported.
4. What works in other people's servers is slow: be a known, useful regular in 3 to 6 servers, post work only where the rules allow, and let the profile do the selling.
5. Since early 2026 a DM from a stranger lands in a separate Message Requests inbox by default. Cold DMs are both against the rules and badly delivered.
6. The own server is the real asset. Fill it from videos, bios and the product itself, not from other servers.
7. Server Discovery needs 1,000 members and 8 weeks of age. Server Tags cost 3 boosts. The Partner Program is closed to new servers.
8. Listing sites (Disboard, discord.me, top.gg, Discadia) bring some joins, with poor retention. Bumping is a manual, timed chore.
9. No trustworthy conversion numbers exist. Every figure found comes from an agency or a tool vendor. Track our own with one invite link per source.
10. Recommended split: an official bot plus a human-run owner account for our own server; the hub-driven account only reads, reacts and chats lightly in a few servers, under tight limits.

Limits of this research: the session's web search budget ran out before the PC tweaking niche and a few listing-site details were checked. `support.discord.com` refused direct reading (HTTP 403), so help-centre facts below come from search excerpts of those pages and are marked.

## 1. The risk, stated bluntly

- DOCUMENTED. Community Guidelines (effective 2025-09-29): "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." Also: "Do not send unsolicited bulk messages (or spam) to others." And: "Do not engage with our service in an inauthentic way." https://discord.com/guidelines
- DOCUMENTED. Help centre: "Automating normal user accounts (generally called 'self-bots') outside of the OAuth2/bot API is forbidden, and can result in an account termination if found." https://support.discord.com/hc/articles/115002192352 (search excerpt)
- DOCUMENTED. Safety page (2022-05-12, older): "any automation of your account, may result in account suspension or termination." Same page: Discord acts on accounts that "join servers too frequently or send out too many friend requests at one time", and lists "unsolicited messages and advertisements", mass invites and repeated same-content messages as DM spam. https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- DOCUMENTED. Platform Manipulation Policy explainer (2024-03-15): spam is "unsolicited bulk messages or interactions", sent by spambots, by normal accounts doing it by hand, or by self-bots. It tells users to avoid "automating account actions". It bans join-for-join, invite rewards and bought members. https://discord.com/safety/platform-manipulation-policy-explainer
- DOCUMENTED. Terms (effective 2026-12-15, updated 2026-11-23) forbid "spamming, auto-messaging" and let Discord suspend or terminate "with or without notice". Appeals exist. https://discord.com/terms
- DOCUMENTED. Scale: 35,456,553 accounts disabled for spam in H1 2024; 32,973,473 in Q4 2023. https://discord.com/safety-transparency-reports/2024-h1 and https://discord.com/safety-transparency-reports/2023-q4
- DOCUMENTED. Guideline 19: evading a permanent Discord-level action with a new or other account is itself a violation. "Make another account" is not a clean recovery plan. https://discord.com/guidelines
- REPORTED. Users say accounts were disabled for many unsolicited DMs, for mass partnering outreach, and some by mistake; appeals sometimes work in 1-2 days, sometimes not at all. Discord forum threads, undated. https://support.discord.com/hc/en-us/community/posts/11761712728471-Fix-spam-filter-auto-suspending-accounts
- GUESS. What this means in practice: a banned account loses its friends, DMs, roles and any server it owns. So the account the hub drives must never be the owner of our server.
- GUESS. Detection has two routes. One is Discord's own systems. The other, likelier one for us, is people: a moderator or member reports a message. Reports feed Discord's spam systems (Discord said reports raised detection sharply, 2021: https://discord.com/safety/how-discord-is-fighting-spam).

The sanctioned route for automation is a bot application. For our own server that is fully allowed and covers welcome, tickets, announcements and roles. https://support.discord.com/hc/articles/115002192352

## 2. What moderators see about a new member

- DOCUMENTED. The Members page shows join date, account age and "Signals" such as unusual DM activity. Activity Alerts warn moderators of abnormal joins or DMs. Security Actions let them pause invites and pause DMs between non-friends. (2023-10-24) https://discord.com/safety/safer-place-for-teens and https://support.discord.com/hc/en-us/articles/17439993574167 (search excerpt)
- DOCUMENTED. Verification levels: Low = verified email. Medium = account older than 5 minutes. High = in the server for more than 10 minutes. Highest = verified phone. https://discord.com/safety/auto-moderation-in-discord (2022-06-03) and https://support.discord.com/hc/en-us/articles/216679607 (search excerpt)
- DOCUMENTED. AutoMod blocks spam content, mention spam and custom keywords; actions are block, alert, or timeout. Bots add filters for fast messages, repeated text, links, invites. Raid-user checks flag accounts that are new or have no profile picture. https://discord.com/safety/auto-moderation-in-discord
- DOCUMENTED. Wick (common security bot): join gate acts on new accounts, accounts with no avatar, and "any accounts with discord invites in them". An advertisement "generates maximum heat and may lead to an instant timeout/kick/ban". https://docs.wickbot.com/intro/features
- DOCUMENTED. Discord treats "Advertisement" as a server-level rule: "users attempting to promote their own social media/discord servers/other content creation channels". Servers may allow it in set channels. Discord advises asking a moderator privately first. (2024-03-15) https://discord.com/community/developing-server-rules

## 3. DMs: how they are delivered now

- DOCUMENTED. DMs from non-friends can be filtered into a "Message Requests" folder. Suspected spam goes to a hidden Spam tab that cannot be turned off. https://support.discord.com/hc/articles/7924992471191 (search excerpt)
- DOCUMENTED (year inferred as 2026). Discord's Safety News says that from "early March" DMs from unfamiliar people go to a separate inbox by default worldwide, and friend requests from people a user may not know show a warning. The same was applied in Australia on 2025-12-09. https://discord.com/safety-news
- DOCUMENTED. Discord's ethical growth guide: send an advertising DM only to someone who "explicitly consented"; joining a server is not consent. https://discord.com/community/ethical-community-growth (read through a search excerpt; the page redirected on direct reading)
- DOCUMENTED. Discord's own scam advice tells users that disabling server DMs is "one of the best ways" to avoid bad actors. (2022-02-03) https://discord.com/safety/protecting-users-from-scams-on-discord
- GUESS. Consequences for us. Inbound DMs from people who are not friends may sit in our Message Requests folder; the hub must look there. Our replies inside a thread they opened are fine. A first DM from us would be unsolicited, would land in their requests folder, and is one report away from a spam flag.

## 4. Our own server

Structure (mix of DOCUMENTED advice and GUESS):

- DOCUMENTED. Discord advises few visible channels for newcomers, about five per category, most active first, clear names, opt-in extras, a welcome that points to key channels, and waiting one to two weeks before judging a change. (2024-03-15) https://discord.com/community/using-insights-to-improve-community-growth-engagement
- DOCUMENTED. Community Onboarding: default channels, then questions that hand out channels and roles; members must finish it before posting. (2023-04-19) https://discord.com/blog/community-onboarding-welcome-your-new-members
- REPORTED. Onboarding needs at least 7 default channels, 5 of them writable by everyone. Forum posts, not verified. https://support.discord.com/hc/en-us/community/posts/15582061346071-Onboarding-Requirements
- REPORTED. One server said retention rose 134% after replacing reaction roles with Onboarding. Single testimonial, relayed by a vendor. https://communityone.io/servers/892288714007539722/cosmic-signature-rw/news/community-onboarding-cosmic-signature-rw-2023-03-08/
- GUESS. Suggested layout: one question at onboarding ("what do you use?": trading, prediction markets, video, music, PC, automation) that opens one product area each. Shared: rules, announcements, changelog, general, showcase, a support forum, a suggestions forum. About 8 channels visible on day one.
- DOCUMENTED (from memory, not re-read today). Announcement channels can be followed by other servers, forum channels keep one post per question, Stage channels and Scheduled Events exist for live sessions. https://support.discord.com/hc/en-us/articles/360032008192 , https://support.discord.com/hc/en-us/articles/6208479917079 , https://support.discord.com/hc/en-us/articles/1500005513722 , https://support.discord.com/hc/en-us/articles/4409494125719
- GUESS. What keeps people: fast answers in the support forum, a changelog that shows requests getting built, a weekly live session (build review, Q&A), and a showcase where members post results. Roles for helpers and early users.
- REPORTED. A long-running server operator (guide kept current, last active 2026-10-29): do not auto-give a role on join because it bypasses the verification level; do not reward invites; hold events tied to the topic; never give bots more permissions than they need. https://gist.github.com/jagrosh/342324d7084c9ebdac2fa3d0cd759d10
- Bots worth having: built-in AutoMod and Onboarding first; one moderation or anti-raid bot; a ticket bot; the Disboard bot if we list there. Discord suggests Medium verification under 1,000 members. https://discord.com/safety/auto-moderation-in-discord
- Crypto-specific. Big DeFi projects set their servers read-only in 2026 because scammers DM members even when banned at once; support moved to help pages and live chat. (2026-01-15) https://dlnews.com/articles/defi/why-crypto-projects-are-suddenly-ditching-discord . Our server needs a pinned "staff never DM first" rule and support in public forum posts or tickets.

Discovery, tags, programmes:

- DOCUMENTED. Server Discovery: Community server with safety settings, at least 1,000 members, at least 8 weeks old, activity requirements (not published), clean name and channel names, 2FA required for moderators. https://support.discord.com/hc/en-us/articles/360030843331 (search excerpt)
- DOCUMENTED. Server Tags: 3 boosts unlock them; 4 characters plus a badge; a member shows one tag at a time; a click on the tag opens the server profile where people can join or apply "if allowed by server mods". (2025-06-30) https://discord.com/blog/discord-update-june-30-2025-changelog and https://support.discord.com/hc/en-us/articles/31444248479639 (search excerpt)
- GUESS. A Server Tag is the one legitimate "vague ad": every message a member writes anywhere carries our tag next to their name. Cheap and within the rules.
- DOCUMENTED. Partner Program is closed to new applications. https://support.discord.com/hc/en-us/articles/360047236171 (search excerpt, date unclear)
- DOCUMENTED. Server Insights shows first-week retention (members who return 7-14 days after joining) and most-used invite links. Discord gives no healthy retention number. A 500-member threshold and a 30% communicator target appear in search excerpts of Discord pages; not read directly. https://discord.com/community/using-insights-to-improve-community-growth-engagement , https://discord.com/community/understanding-server-insights

## 5. Getting people into our server

- DOCUMENTED. Default invites expire after seven days. Make a permanent, unlimited link, and one link per source so joins can be traced. (2024-03-15) https://discord.com/community/growing-your-community-through-member-referrals
- GUESS. Best sources for us, in order: inside the apps (a Help or Community button), video descriptions and pinned comments on the seven platforms we already run, bios, the website, the docs. These people already want the product.
- Listing sites. REPORTED: Disboard allows one bump every 2 hours through its bot's `/bump`; a bump lifts the server briefly. https://laernos.gitbook.io/ps-moderator-guide/systems/disboard-bump (Disboard's own FAQ refused reading). DOCUMENTED: discord.me bumps are 6 hours apart in four fixed GMT windows. https://discord.me/answers/how-do-discord-me-bumps-work . DOCUMENTED: on top.gg more votes mean better placement; the vote interval was not confirmed. https://top.gg/landing/add-server . Discadia: interval not confirmed.
- GUESS. Listing traffic is browse traffic with weak intent. Worth a human doing a bump or two a day, not worth automating. Running slash commands of a third-party bot from a driven account adds risk for little.
- DOCUMENTED. Discord warns that Discovery and third-party listings can attract raiders, and says to drop invite sources that bring poor members. https://discord.com/community/using-insights-to-improve-community-growth-engagement
- Partnerships. DOCUMENTED: watch the other server first, talk to its staff, use a #partners channel, keep partner news in announcement channels "and not in DMs", track with unique invites. (2024-03-15) https://discord.com/moderation/4405223941015-334-community-partnerships . REPORTED: partner managers who mass-DM for partnerships get disabled. https://support.discord.com/hc/en-us/community/posts/360068255232
- Giveaways. DOCUMENTED: buying or inducing joins and "invite rewards" count as inauthentic engagement. https://discord.com/safety/platform-manipulation-policy-explainer . Discord's referral article still suggests roles or rewards for top inviters, so the line is blurry; keep it to recognition roles. REPORTED: prize hunters join, enter, mute and leave; a vendor claims 25-35% stay a month. https://communityone.gitbook.io/communityone/feature-deepdive/hype-engine/case-studies
- Paid shoutouts. REPORTED (seller listings only): about $10 for an @here ping to $25 for @everyone on a 7,600-member server; $50 a day on gig sites. No independent results found. https://builtbybit.com/threads/discord-paid-promotions-7-6k-members.429912/
- Discord's own ads. DOCUMENTED: Ads Manager is in managed access for select advertisers; full self-serve is planned for early 2027; auction pricing; format is Video Quests. (2026-09-29) https://discord.com/press-releases/discord-opens-advertising-to-brands-of-all-sizes-with-ads-manager-and-video-quests . A search excerpt of the Ads Policy says financial products are prohibited; not read directly. https://support.discord.com/hc/en-us/articles/25516720403223 . GUESS: not usable for trading tools; maybe later for the video editor or DAW.
- Creator and affiliate programmes. REPORTED: clipping was organised in private Discord servers; pay is $1-5 per 1,000 views; a public platform takes 10%. (2025-05-26) https://digiday.com/media/wtf-is-clipping-the-low-lift-creator-strategy-grabbing-advertisers-attention/ . GUESS: our own creator programme belongs in our server as a role plus a private channel.

## 6. Taking part in other people's servers

- REPORTED. Practitioner advice agrees: "Engage in genuine conversations, be helpful, and then introduce your server when the time is right"; spamming gets you "booted by other admins". (2023-05-01) https://whop.com/blog/how-to-advertise-your-discord-server/
- REPORTED. "Don't spam your invite link on random Discord servers!" https://gist.github.com/jagrosh/342324d7084c9ebdac2fa3d0cd759d10
- REPORTED. Founders say active participation led users to reach out and try the product, and fans then promoted it unasked. No numbers. (2024-08-05) https://blog.communityone.io/how-founders-manage-discord/
- GUESS. How it turns into profile views. People click the name of whoever gave the useful answer. The profile then does the work: avatar, clear display name, an About Me that says what we build, the linked website or other accounts, and our Server Tag. No invite link in the name or status (security bots act on that, see section 2).
- GUESS. Where posting our work is fine: a showcase, self-promo or "what are you building" channel whose rules allow it, at the frequency the rules state, or after asking a moderator. Everywhere else, no product name.
- GUESS. Becoming a regular takes weeks. Roles come from activity levels or from moderators noticing help. A known regular who is also openly "the maker of X" gets asked about X. That is the legitimate version of the owner's idea.

## 7. What does not work

- Mass or cold DMs. Against the Guidelines, routed to a requests or spam folder, shown to moderators as "unusual DM activity", and reported by recipients. Sources in sections 1-3.
- Vague bait ("I found something that fixes this, DM me"). GUESS, strongly held: it is unsolicited advertising under most server rules and reads as the scam script. Crypto servers post "staff will not DM you first" for this reason. https://support.opensea.io/en/articles/8867134 . Expect bans, and a report that hits the whole account.
- Invite drops in chat. Many servers block invite links outright by keyword filter. https://discord.com/safety/auto-moderation-in-discord
- Joining many servers fast, or with several accounts at once. Named by Discord as spam behaviour; grouped joins look like a raid. https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- Fake engagement, bought members, join-for-join. Banned by policy, and it ruins Insights data. https://discord.com/safety/platform-manipulation-policy-explainer
- Agency numbers. Claims such as "0 to 30,000 members in 2 months" come from firms selling DM tools. Do not plan on them. https://boostiko.com/blog/best-discord-marketing-agency

## 8. Conversion: what people report

- No independent benchmark exists for invite click to join, join to active, or member to buyer. Everything found is vendor or agency self-report.
- REPORTED (unsourced blog claim): community members retain 2.3x better than non-members. https://dev.to/kanta13jp1/indie-saas-community-building-discord-slack-and-github-discussions-for-power-users-2alk
- GUESS, cautious ranges for planning only: 10-30% of people who join ever write a message; 20-40% are still around after a month if onboarding is good; low single-digit percent of members buy something they did not already own. From other servers: one helpful regular might draw a handful of profile clicks a day and a few inbound DMs a week. Measure, do not trust these.

## 9. Niche notes

- Memecoin / on-chain trading. Highest scam pressure. Many members have DMs off. Any "DM me" line is read as a scam. Tool talk works in tool, bot or dev channels when someone asks what people use. No profit claims. Sources: DL News and OpenSea above. Risk of bans here is the highest of all six (GUESS).
- Prediction markets. Traders gather on Discord and X. One exchange's official server lists about 34,000 members; several independent tip and analysis servers exist. https://discord.com/servers/kalshi-871819895443189862 , https://www.npr.org/2026/01/17/nx-s1-5672615/kalshi-polymarket-prediction-market-boom-traders-slang-glossary . GUESS: share method and market reads, not the bot. Paid signal groups will not welcome a competing tool.
- Clippers and faceless short-video makers. Campaign servers are job boards with strict channels. Digiday above. GUESS: useful posts are workflow tips and before/after clips in showcase channels. This is the best fit for the editor and for the automation app.
- Music producers. REPORTED from server listings: feedback channels expect you to give feedback as well as ask; self-promo is boxed into a channel or a time window; "no self-promo dumps". https://discord.com/servers/music?query=feed . GUESS: give real feedback for weeks; post a track made in the DAW in the allowed channel.
- PC tweaking / gaming performance. Not researched (search budget ran out). GUESS: these servers distrust paid tweak tools; the entry is answering specific questions well, and benchmarks with method shown.
- Small creators wanting automation. GUESS: they sit in creator-economy, clipping and AI-tool servers. Be open that the tool automates accounts; some servers ban that topic, so read the rules first.

## 10. One person, 30-60 minutes a day

Daily:
- 10 min: own server. Answer every support post. Welcome new members by name in general. (Human or official bot.)
- 15-25 min: two or three outside servers. Read first. Answer one or two questions properly. A few reactions. No product names.
- 5 min: check Message Requests and DMs. Reply to people who wrote first.
- 5 min: one bump on a listing site, by hand, if we list there.

Weekly:
- One changelog or announcement post in our server.
- One showcase post in at most one or two outside servers where rules allow it.
- One live session or event in our server (start monthly).
- Read Insights: joins per invite link, first-week retention. Drop bad sources.
- At most one new outside server joined; leave one that gave nothing.
- One partnership conversation, in the open, with a moderator, never by mass DM.

## What the hub should enforce

1. Never send a first DM. Only reply in a DM thread the other person opened. Read the Message Requests folder each session.
2. No friend requests sent by the hub. Accepting is the user's choice.
3. The driven account must not own the brand's server. Warn at setup if it does.
4. Joining servers: user's number, soft cap 1 a day and 2 a week (GUESS), never two accounts joining the same server in one day. Hard stop at Discord's cap (100, or 200 with Nitro: https://support.discord.com/hc/en-us/articles/33694251638295, search excerpt).
5. After joining: no message for at least the verification wait (10 minutes), soft cap 48 hours of reading first (GUESS). The rules channel must have been opened before the first post.
6. Per server per day: soft cap on messages (GUESS 5-10), on reactions, and at most 2 messages per thread, as on other platforms.
7. Text check on every message: refuse links, invite links, product or brand names, "DM me", "check my profile", "check my bio", prices, profit claims, and wording reused in another server.
8. Refuse @everyone, @here, role mentions, and more than one user mention per message.
9. Showcase posts allowed only in channels the user marked as allowed for that server, with a per-channel gap (soft cap 1 a week).
10. Profile check at setup: avatar set, no invite link or URL in display name or custom status.
11. Stop and go read-only for 48 hours (soft) on any captcha, phone or email check, timeout, kick, ban, AutoMod block notice, or "message could not be delivered". A kick or ban removes that server from the list for good; never rejoin.
12. No slash commands of third-party bots (bumps, giveaways entries) from the driven account.
13. Same uneven pauses, reading time and browse-only sessions as the other platforms. No edits or deletes in bursts.
14. Log every server joined, every message and every moderator action, so the user can see the trail.

## What the AI should be told

- You are a guest. Read the rules and the last day of a channel before writing in it.
- Answer the question that was asked. Be specific. Short, loose, typed like a person.
- Never name the brand or a product outside an allowed showcase channel, unless someone asks you directly what you use or build. Then one plain sentence, no link.
- Never ask anyone to DM you, add you, or look at your profile. Never hint at a secret tool.
- Never DM first. If someone DMs you, answer their question. A link is fine only when they asked for it.
- In trading servers: no profit claims, no calls, no "this prints".
- One server at a time. Do not paste the same answer in two places.
- If a moderator speaks to you, comply and tell the user. Do not argue.
- If a message is blocked or you are timed out, stop in that server for the day and report it.
- In our own server: be the helpful staff voice. Never DM members first; say so if asked.
- When unsure whether a channel allows a post, do not post. Note it for the user.

## Open questions

1. Does the user accept that this is forbidden automation, with the driven account at real risk? Which account is expendable?
2. Should the own-server side run through an official bot instead of the driven account? (My advice: yes.)
3. Exact current Discovery activity thresholds, Onboarding minimums and the Insights member threshold: check inside the app on our server.
4. Current Disboard, top.gg and Discadia rules and intervals: read on their sites while signed in.
5. Does Discord's Ads Policy bar our trading and prediction products outright? Read the full policy.
6. What rate of server joins triggers Discord's checks? No source gives a number.
7. PC tweaking communities: not researched; needs a second pass.
8. Which outside servers allow tool makers at all? Needs a hand-made list per niche, with each server's promo rules.
9. Is there a newer Community Guidelines version than 2025-09-29, given the Terms changed on 2026-11-23?
