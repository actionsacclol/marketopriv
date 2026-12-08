# Discord: getting people to DM first

Research date: 2026-12-07. Topic: the "no adverts in servers, people DM us or open the profile" idea.

Labels used: **DOCUMENTED** (Discord or the tool's own page says it), **REPORTED** (several independent users, moderators or marketers say it), **GUESS** (my inference).

## Summary (10 lines)

1. Automating a user account breaks Discord's rules however it is done. Guideline 14: "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." The Terms list "auto-messaging" as prohibited and allow suspension "with or without notice". Real mouse input in Chrome lowers the chance of detection (GUESS). It does not make it allowed.
2. The "vague advert" as the owner described it (teaser post, "DM me", "check my bio", "who wants to know how I did X") does not survive real server rules. In crypto and trading servers it is word for word the scammer script, and those servers tell members to treat it that way.
3. What does survive: an honest profile that says what the account makes, real answers in the channel, and naming the tool only when someone asks, with "I make it" said out loud.
4. Server rules almost always ban two things: advertising without staff approval, and unsolicited DMs. Many trading and crypto servers add "turn your DMs off" and "staff never DM first". Some servers also ban adverts in the status, bio or banner. A few allow them in writing.
5. Bots can read a member's display name, nickname and custom status. Bots cannot read the About Me (REPORTED, no official statement). So a link or a call to action in the name or the status is machine-detectable. The bio is only seen by humans.
6. Since early March 2026 Discord routes DMs "from people a user may not know" to a Message Requests inbox by default for all users. The hub must read that inbox and the Spam tab, or inbound DMs are never seen.
7. To DM someone you must share a server or be friends. Members who turned off server DMs (normal advice in crypto servers) may DM us and then not be reachable by our reply (GUESS, must be tested live).
8. In a DM, Discord's own scam page warns users about strangers who rush them and who offer "new software ... they need you to run on your own computer". A tools brand matches that pattern by default. Every DM reply has to work against it: no urgency, no file, no shortener, no payment or wallet talk, official site only.
9. No source gives a number for profile clicks, inbound DMs or safe follow-up counts. Any number in this report is marked GUESS. Expect a trickle, not a channel (GUESS: a handful of real inbound DMs per account per week at best).
10. Recommendation: build a "disclosed maker" mode. Honest profile, useful posts, product named only when asked or in a server's own promo channel, replies only in DMs the other person started, the brand's own server as the place to send people. Drop teaser posts completely.

## Limits of this research

- `support.discord.com` refused direct page fetches (HTTP 403). Facts from that site come from search-result extracts of the article, with the article URL given. Treat the exact wording as near-quotes. Verify in the app before building on them.
- The session's web search budget ran out before I could collect many moderator and marketer anecdotes (Reddit, moderator forums). The REPORTED layer is thinner than I wanted. I say so where it matters.
- I found no measured data on inbound DM rates on Discord. None.

---

## 1. The platform rules that sit under everything

**DOCUMENTED. Automation of a user account is not allowed.**
- Community Guidelines, effective 2025-09-29, last updated 2025-08-29: "Do not use self-bots or user-bots." and "Each account must be associated with a human, not a bot." (guideline 14). https://discord.com/guidelines
- Terms of Service (version effective 2026-12-15, last updated 2026-11-23) list as prohibited "exploiting, harassing, bullying, spamming, auto-messaging, or auto-dialing people through our services" and "any unauthorized software designed to modify the services". Discord may "suspend or terminate your account and/or your access to some or all of our services with or without notice." https://discord.com/terms
- Platform Manipulation Policy Explainer (2024-03-15): the policy covers "user accounts modified to perform automated actions", and tells users not to "Send multiple unsolicited messages to other users." https://discord.com/safety/platform-manipulation-policy-explainer
- Support article "Automated User Accounts (Self-Bots)": using a user token in an application, "or any automation of your account, may result in account suspension or termination" (via search extract; page blocked direct fetch). https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots

What this means in practice (GUESS, stated plainly): the hub does not use a token, does not modify the client and does not call private endpoints. That removes the signals Discord's classic self-bot detection keys on. It does not remove the violation. If Discord or a moderator concludes the account is automated, the outcome is the same as for any self-bot: the account can be disabled with no warning and no appeal that works. The owner should treat every Discord account the hub drives as losable, and never drive an account that owns the brand's own server.

**DOCUMENTED. Spam and unsolicited messages.**
- Guideline 13: "Do not send unsolicited bulk messages (or spam) to others." https://discord.com/guidelines
- Discord safety page (2022-05-12, older): "Receiving unsolicited messages or ads is a bad experience for users." DM spam examples: unsolicited messages and advertisements, mass server invites, "multiple messages with the same content over a short period of time". Servers "encouraging DM advertising, are considered dedicated spam servers." https://discord.com/safety/360044104071-tips-against-spam-and-hacking

**DOCUMENTED. Discord has no rule against advertising as such.** The Community Guidelines contain no advertising clause. Advertising is a server-level matter. Discord's own moderator guidance defines it as "users attempting to promote their own social media/discord servers/other content creation channels" and suggests servers "invite users to talk to a moderator privately if they want to advertise something." https://discord.com/moderation/1500000176081-203-developing-server-rules

**DOCUMENTED. Deception and financial scams.**
- Guideline 18: "Do not misrepresent your identity on Discord in a deceptive or harmful way." Guideline 21: "Do not use or attempt to use Discord to promote, coordinate, or execute financial scams." https://discord.com/guidelines
- Deceptive Practices Policy Explainer (2025-08-29): "Financial scams exploit individuals through false promises of goods, services, or other financial benefits." Pump-and-dump is named. "Discord may take action against accounts that are present in violative servers." https://discord.com/safety/deceptive-practices-policy-explainer
- Meaning for a trading-tools brand: profit claims are the line. Being a member of pump or "signals" servers puts the account at risk by itself.

**DOCUMENTED. Enforcement ladder.** Account standing has five levels: "good, limited, very limited, at risk, or banned." "the highest-harm violations result in immediate bans." (2024-03-26) https://discord.com/safety/remediation-safe-platform
Separately, "Limited Access": if Discord "detects suspicious account behavior" the account "will not be able to join new servers or initiate new direct messages"; a red bar shows at the top of the client (via search extract). https://support.discord.com/hc/articles/6461420677527

**DOCUMENTED (older). Scale of spam enforcement.** "We've had over 140 million spam takedowns in 2022" (Feb 2023 post, https://discord.com/safety-news). Discord's Q4 2023 transparency page says 99% of accounts disabled for spam were disabled proactively, before any user report (via search extract, https://discord.com/safety-transparency-reports/2023-q4). Meaning: most spam bans come from Discord's own systems, not from reports.

---

## 2. DM mechanics that matter

**Who can DM whom.**
- DOCUMENTED: a DM fails with a Clyde error "usually because you don't share a server with the recipient or the recipient is only accepting direct messages from friends." Other causes listed: blocked by the recipient, membership screening not completed in the shared server (via search extract). https://support.discord.com/hc/en-gb/articles/360060145013
- DOCUMENTED: users can turn off "Allow direct messages from server members"; then "members of newly-joined servers can't contact you via DM unless you're friends with them beforehand." (2022-02-03, older) https://discord.com/safety/protecting-users-from-scams-on-discord
- DOCUMENTED: blocked users "will no longer be able to send you DMs." (2022-05-11) https://discord.com/safety/360043857751-four-steps-to-a-super-safe-account
- GUESS: if person A has server DMs off and DMs us first, our reply can bounce, because the check runs on every send and we are not friends. This is common in crypto servers, where members are told to turn DMs off. Must be tested live before the hub promises anything.

**Message Requests.**
- DOCUMENTED: Message Requests is "a feature that sends any DM from someone new into a separate inbox" (2023-10-24). https://discord.com/safety-news
- DOCUMENTED: the recipient "will need to approve the message request before being able to chat directly". Ignored requests cannot be retrieved. If Discord thinks a DM is from a spam bot it "may filter that DM into a more hidden 'Spam' folder"; "the spam folder cannot be turned off at this time." (via search extract) https://support.discord.com/hc/articles/7924992471191
- DOCUMENTED: press release 2026-02-09, updated 2026-02-24: "Starting in early March, all new and existing Discord users globally will be assigned new default settings." "Message Request Inbox: Direct messages from people a user may not know are routed to a separate inbox by default, and access to modify this setting is limited to age-assured adult users." https://discord.com/press-releases/discord-launches-teen-by-default-settings-globally
- DOCUMENTED: the UK version describes the test Discord uses: "all DMs from non-friends (who are only in mutual servers greater than 200 members) will be directed to a Message Request inbox." Australia (2025-12-09): "all DMs from non-friends in larger servers". https://discord.com/safety-news
- DOCUMENTED: developer change log 2026-09-22: "DMs may be filtered to Message Requests more often." https://docs.discord.com/developers/change-log
- Not found: any statement that a sender is limited to one message before the request is accepted. Unknown.

What this means for inbound (GUESS built on the above): when a stranger from a big server DMs the brand account, the message lands in the account's Message Requests, not in the normal DM list. If the hub only looks at the DM list it will miss most inbound DMs. Some real ones will also sit in the Spam tab.

**Spam filter.** DOCUMENTED (2022-05-11, older): the DM spam filter will "Automatically send direct messages that may contain spam into a separate spam inbox." Default: "Filter direct messages from non-friends." https://discord.com/safety/360043857751-four-steps-to-a-super-safe-account

**Reports from a DM.**
- DOCUMENTED (2021-11-12, old): Discord added "a more prominent Report Spam button in DMs." When it "detect[s] or become[s] aware of a spammer" it warns recipients and hides that account's DMs. Reports raised its "ability to identify bad actors" by "1000%". https://discord.com/blog/how-discord-is-fighting-spam
- Not found: how many reports it takes. No source gives a number. GUESS: one report of a link-carrying DM from a young account with few friends can be enough for a spam flag; several in a short time almost certainly is.

**What moderators see about DMs.**
- DOCUMENTED: the Members page shows "join date, account age, and safety-related flags that we call Signals (such as unusual DM activity or timed out users)." Activity Alerts flag abnormal joins or DMs. Security Actions allow "closing off DMs between non-friend server members." (2023-10-24) https://discord.com/safety-news
- Meaning: outbound DM bursts to members of one server are visible to that server's moderators as a flag on the account. The hub never cold-DMs, so this should not fire. GUESS: answering many inbound DMs from one server in a few minutes could still look like a burst. Space them.

**Friend requests.** DOCUMENTED: since March 2026 "People will receive warning prompts for friend requests from users they may not know." Since the August 2026 update a note can be attached to a friend request. https://discord.com/press-releases/discord-launches-teen-by-default-settings-globally and https://discord.com/blog/discord-update-august-11-2026-changelog . A cold friend request is an unsolicited contact with a warning label on it. Do not use it for outreach.

---

## 3. The profile as the advert

What each field is, and who or what can read it.

| Field | Facts | Read by bots? |
|---|---|---|
| Display name / server nickname | Shown on every message and in the member list. | Yes. AutoMod has a member-profile rule. |
| Avatar | Shown on every message. | Image only. |
| Server tag | 4 characters plus a badge, from one server, shown "next to their name across Discord, including in chat, member lists, and DM lists". One tag at a time. The server needs 3 boosts. | Visible to all. |
| Custom status | Short line under the name. Max 128 characters (third-party docs). | Yes, with the presence intent. |
| About Me (bio) | "Up to 190 characters (this includes emojis, markdown text, and links)". | No (REPORTED). |
| Pronouns | Own short field. I found no documented limit. | No (REPORTED). |
| Banner | Nitro only. | Image only. |
| Connections | Verified linked accounts (X, YouTube, TikTok, GitHub, Twitch, a domain and more). | Not in the bot API as profile data. |

Sources:
- DOCUMENTED: About Me limit, 190 characters including links (via search extract). https://support.discord.com/hc/articles/4403147417623
- DOCUMENTED: Server Tags are 4 characters, shown next to the name in chat, member lists and DM lists, one at a time, enabled with 3 boosts (via search extract). https://support.discord.com/hc/en-us/articles/31444248479639 . Discord blog (2026-02-02): tags show "next to your display name wherever you post, and directly on your profile." https://discord.com/blog/how-to-customize-your-discord-profile
- DOCUMENTED: banner, per-server profiles and profile themes need Nitro (2026-02-02). Same blog.
- DOCUMENTED: "You will be able to view a shortened list of Connection details on users' profile popouts" (via search extract). https://support.discord.com/hc/articles/8063233404823
- REPORTED: a Domain connection exists (verify by DNS record or a file on the site). Third-party guides only: https://docs.is-a.dev/guides/discord-verification.md
- DOCUMENTED: AutoMod has a `MEMBER_PROFILE` trigger ("check if member profile contains words from a user defined list of keywords"), run when "A member edits their profile", with the action `BLOCK_MEMBER_INTERACTION` ("Prevents a member from using text, voice, or other interactions"). https://docs.discord.com/developers/resources/auto-moderation
- DOCUMENTED: the support article names the rule "Block Words in Member Profile Names" and says it covers usernames and server nicknames (via search extract). https://support.discord.com/hc/articles/4421269296535
- REPORTED: the rule "only checks the username/display-name/nickname fields", and bots have no API access to bios or pronouns. Discussion open since 2023-07-18, last comment 2026-04-04, no Discord staff answer. https://github.com/discord/discord-api-docs/discussions/6308
- DOCUMENTED: custom status reaches bots through presence events, and is hidden from them when the user's profile is private: "If a user's Profile Privacy Setting is set to Friends Only, or to Friends & Small Servers Only in a guild with more than 200 members, their custom status ... is omitted" (change log 2026-09-17). https://docs.discord.com/developers/change-log
- DOCUMENTED: August 2026: "you can now set your profile to 'Private'", which limits who sees the bio to friends or members of smaller servers. https://discord.com/blog/discord-update-august-11-2026-changelog

What shows in the small popout and what needs the full profile: I could not fetch a Discord page that lists this. From the product as I know it (GUESS, check on the live page): the popout shows avatar, banner, display name, username, server tag, pronouns, status, the start of the bio, the member's roles in that server, a short connections list and a message box. The full profile adds the whole bio, member-since dates, all connections, mutual servers and mutual friends. The message box in the popout is what makes a profile click turn into a DM in one step.

What follows for the build:
- Display name, nickname and custom status are the fields bots and AutoMod can read. Keep them clean: a normal name, no URL, no invite, no "DM", no product pitch. A blocked word in a display name can lock the member out of the server (`BLOCK_MEMBER_INTERACTION`).
- The bio is the right place for one honest line: what the account makes. Humans read it. Bots do not. Some servers still ban adverts there (section 5), and then the answer is to change the bio or leave that server, not to hide it.
- Connections are the cleanest link. A verified X, YouTube or domain connection is a clickable link Discord itself vouches for. No URL has to be typed anywhere.
- The server tag is a legitimate advert slot: four characters and a badge from the brand's own server, on every message the account posts anywhere. GUESS: most servers will not object, but a tag that reads as a ticker or a pitch will draw the same reaction as a name advert.
- Check the profile privacy setting at setup. A "Private" profile shows no bio in servers over 200 members. Then the profile cannot work as the advert at all. It is unknown whether the March 2026 defaults make new accounts private until age assurance (open question).
- Per-server bios need Nitro. Without Nitro there is one bio for all servers, so it has to satisfy the strictest server the account is in.

---

## 4. Behaviour that draws profile clicks and DMs

No source measures this. Everything here is REPORTED practice or GUESS.

- **Answer first and answer fully, in the channel.** REPORTED: Reactiflux's promotion guide asks people to "be an active and positive member of the server" before any promotion, and warns that someone who joins "to take value rather than contribute" finds the community "will quickly react as though you are an intruder." https://www.reactiflux.com/promotion
- **Name the product only in reply to someone.** REPORTED: the same guide allows paid materials only "in response to another member". A 2026 marketing guide gives the same shape: give an answer that works without your product, then say you built it, link only if it helps. It cites "a week or two, with no link" of plain answering first, and a 90/10 rule it calls "a minimum for your own conduct, not a permission slip." https://vantaige.io/directory-submission-guides/promote-in-communities-without-getting-banned (that guide is mostly about Reddit and Facebook; treat it as general).
- **Ask before DMing, in public.** REPORTED: Reactiflux: "Do not direct message someone unless they've granted permission in the server", and for tutoring, "post publicly to ask permission to DM". https://www.reactiflux.com/guidelines . An NFT server template: "No unsolicited DMs [Please ask in the channel first]". https://tokenizedhq.com/discord-server-rules-templates/
- **A sharp question.** GUESS: a specific question about someone's workflow gets replies and profile clicks, and is not an advert. It is the lowest-risk move on the list.
- **A result or a screenshot without naming the product.** GUESS: fine in creator and tech servers when it is a real, checkable result (render time, a before/after clip, a latency figure). In trading servers a PnL screenshot plus silence about the source is the classic bait pattern (section 6). Do not post PnL or balance screenshots at all.
- **"Happy to explain in DMs if anyone wants."** This is the line servers ban. It is solicitation to move a conversation out of moderators' sight. In tech servers it gets a warning. In trading and crypto servers it reads as a scam. See sections 5 and 6.
- **The server's own promo, showcase or "I built this" channel.** DOCUMENTED per server: Reactiflux has #i-built-this; many servers scope promotion to one named channel (https://crevio.co/blog/discord-rules-template, 2026-11-17). This is the one place a direct, named post is inside the rules. It is the legitimate version of the advert.

GUESS on volume: profile curiosity comes from being seen often and being right. A realistic expectation for one account that posts a few good answers a day across a few servers is single-digit profile-driven DMs a week, many of them scam DMs aimed at the account itself.

---

## 5. Where real server rules draw the line

Quotes from live rule sets and templates. Dates as shown on the pages.

**Tech**
- The Programmer's Hangout, rule 6 "No solicitation or advertising": advertising anything you benefit from is prohibited; "Do not send uninvited DMs."; "TPH is not a recruitment platform". https://theprogrammershangout.com/rules/
- Python Discord: rule 6 "Do not post unapproved advertising." Rule 9 "Do not offer or ask for paid work of any kind." https://www.pythondiscord.com/pages/rules/
- Reactiflux: "Do not direct message someone unless they've granted permission in the server". https://www.reactiflux.com/guidelines

**Trading and reselling**
- A stock-trading community (2022-10-18, older): "No advertising. Do not share referrals, app links, discord invites, or post any type of promotion." "If you get caught messaging this to another user, you will be banned. This is your only warning." "Sending unsolicited direct messages (DM) will get you reported and quarantined." "It's best to disable your direct messages on our Discord server." https://nvstly.com/blog/Our-Discord-Community-FAQs-Rules-790819
- A reseller-tools community (updated January 2026): "Private advertising, unsolicited DMs, or promoting external content without staff approval is prohibited." https://resellvault.co.uk/discordrules
- A skin-trading community: "DM advertising, spamming, discord invites or begging for subs will result in a ban." https://trademart.gg/rules.php

**Crypto and NFT**
- Rule sets collected from NFT servers (page reviewed 2026-11-29): "No Unsolicited DMs."; "Mods will NEVER DM you directly."; "members will NEVER DM you first and NEVER ask for your information"; "No spamming or shilling. Shilling must be confined to" a shill channel. https://tokenizedhq.com/discord-server-rules-templates/
- A Solana exchange's safety page: "Raydium does not DM users first. Support happens in public channels." "If anyone DMs you first claiming to be support, assume they're a scammer." https://docs.raydium.io/getting-started/trust-and-safety.md
- A 2026 crypto-server guide (updated 2026-12-03): "Tell members to switch off DMs from server members and say clearly that the team will never DM first." Scam DMs are "The most common way members lose funds". https://flexe.io/blog/discord-crypto-guide/

**Creator and general templates**
- "no unsolicited DMs pitching products, servers, or services to other members."; "No poaching members into a competing paid community."; ladder: warning, timeout, kick, ban (2026-11-17). https://crevio.co/blog/discord-rules-template
- A voice-acting community: unsolicited DMs advertising your services "are not appropriate" (via search extract). https://voiceactingclub.com/rules/

**Profile adverts: servers disagree**
- Banned: a rules generator's default text: "Do not advertise other servers, channels, products or services. That includes DM advertising and invite links in your status or bio." https://discrofy.com/tools/discord-rules-generator . A PvP community extends its advertising rule to the status, banner and "about me" (via search extract; site was unreachable for a direct fetch: https://forums.pvplab.org/discord-rules/).
- Allowed in writing: one community's rules say custom status, bio, avatar, banner and pronouns are not covered and an advert there is allowed; only chat and display names used to push an advert to the top of the member list are banned (via search extract; page did not render for a direct fetch: https://vertyco.net/rules/discord).
- Argued: a 2020 game-community thread (old) split "hard advertising" (pointing people at your status) from "soft advertising" (just having it). 8 of 10 voters said a status alone should not be bannable. https://www.mccentral.org/community/threads/advertising-in-discord-status-messages.101964/

**What I did not find.** I found no rule set that names "DM me" or "check my bio" lines one by one. Rules ban advertising, solicitation and unsolicited DMs in general terms, and moderators apply them by judgment. A teaser that points people to a DM or a bio is advertising by intent, and a moderator does not need a matching clause to remove it. (GUESS on how often: in trading and crypto servers, close to always once a moderator sees it. In hobby and tech servers, a deleted message and a warning the first time.)

**How AutoMod and bots treat it**
- DOCUMENTED: AutoMod keyword rules "flag and block messages containing specific words"; actions are block message, send an alert, time out the user (2022-06-03). https://discord.com/safety/auto-moderation-in-discord . Up to 6 keyword rules per server, 1 spam rule, 1 member-profile rule. https://docs.discord.com/developers/resources/auto-moderation
- DOCUMENTED: the "Block Spam Content" filter lets AutoMod "identify users who try to post messages and links that have been widely-reported as spam" (2022-09-21). https://discord.com/blog/new-anti-spam-raid-automod-safety-update
- REPORTED: server guides tell owners to add shilling and scam phrases to keyword lists. https://peakbot.pro/blog/best-discord-automod-settings (a bot vendor's blog). I found no source showing that "dm me" itself is a common blocked keyword. GUESS: it is common in crypto servers, rare elsewhere.
- DOCUMENTED limits of AutoMod: it reads text only. It does not read the bio. It does not see DMs.
- I could not load the docs of the big third-party moderation bots (Dyno and Carl-bot pages returned errors, Wick's overview only says it has "dozens of filters" and "customizable heat filters": https://docs.wickbot.com/intro/what-is-wick/). No claim about them here beyond that.

**The honest difference between a useful member and a covert advertiser**

| Useful member whose profile says what they make | Covert advertiser |
|---|---|
| Posts answers that are complete in the channel. | Posts half an answer and holds the rest for DMs. |
| Never points at the profile. People find it. | "check my bio", "link in profile", "dms open". |
| Says "I make one, I'm biased" when the topic comes up. | Poses as a happy user of their own product. |
| Names the product when asked, or asks a mod first. | Says "can't say the name here" and moves to DM. |
| Most posts have nothing to do with the product. | Only shows up in threads where the product fits. |
| Same person in every server. | Same text in many servers. |
| Would post the same thing with a moderator watching. | Needs the DM because the public post would be removed. |

The last row is the test moderators apply. It is also the test the hub should apply.

---

## 6. Crypto and trading servers: why "DM me" is the scammer line

- REPORTED: the "trading tutor" scam is described as scammers who "publicly post in a cryptocurrency or trading server itself rather than DM users", with a claim like "did you know you can make £1,000 profit in an hour?" followed by "DM me to learn how" (via search extract; the article blocked a direct fetch). https://scottabutler.medium.com/discord-scams-how-to-avoid-them-and-what-to-do-about-them-3e6e50979791 . This is the owner's "vague advert" idea, described as a scam.
- REPORTED (2021, old): "The biggest attack vector is DM communications." "Don't join the server of a project through a link in a DM." "Block the user, so you don't get DMs from them again." https://immunefi.com/blog/security-guides/how-to-avoid-blockchain-blackhats-on-discord/
- DOCUMENTED (2022-02-03, older): Discord's own red flags for a stranger in DMs: "They never posted in any of your mutual servers, or don't even share mutual servers with you"; "They seem in a rush and are warning you that you gotta get in on what they're offering fast or you'll lose out"; a person with "new software says they need you to run on your own computer" is "misleading you in order to get your personal info with their shady programs"; link shorteners "can easily mask unsafe websites or programs". https://discord.com/safety/understanding-and-avoiding-common-scams
- REPORTED: trading servers tell members "Real admins never DM you first" and "Do not reply. Report and block." https://marketexpertstrading.com/docs/article/discord-safety-avoiding-scams-dm-impersonators-fake-admins/

What this means for a trading-tools brand:
1. In these servers a member is trained to report and block anyone who steers them to a DM. A report from a crypto server is the most likely way the account gets a platform-level spam flag (GUESS).
2. A downloadable trading tool offered by a stranger is, word for word, the thing Discord's scam page warns about. The reply must lower that fear: public site, no file sent in chat, no hurry, "check it in the server first".
3. Wording that reads as bait or as a scam there: profit or win-rate numbers, "alpha", "signals", "method", "strategy that prints", "limited spots", "closing soon", "DM for access", "can't say it here", "trust me", wallet or seed words, "send me", "support", "verify", "airdrop", "whitelist", and any shortened link or QR code.
4. The safe role in a trading server is the person who explains how things work (fees, slippage, API limits, market mechanics) and never talks about returns. The hub's existing "no profit claims" rule already fits.
5. Pump groups and paid-signal servers are not a place to be at all. Discord "may take action against accounts that are present in violative servers."

---

## 7. When someone DMs first

No source gives numbers for follow-ups. The rules below are GUESS built from the documented scam red flags and the server rules above.

**Before replying**
- Look in Message Requests and in the Spam tab. Accept a request only when it reads like a person with a question.
- Most inbound DMs to an account that sits in crypto servers will be scams aimed at the account (fake support, fake collabs, invite links, "test my game"). Never click a link, open a file or scan a code from an inbound DM. Do not reply to those. Ignore or block.

**First reply**
- One short message. Answer what they asked or ask one question about what they are trying to do. No link, no product name unless they asked for it by name, no pitch. REPORTED: "ask about the person's problem first and 'do not pitch'". https://vantaige.io/directory-submission-guides/promote-in-communities-without-getting-banned
- If the question is general and useful to others, answer and suggest asking it in the server channel too. That keeps the account visibly on the public side.

**When a link is fine**
- Only after they ask what it is, where to get it or what it costs. One link. The official site on its full domain. Never a shortener, never a file, never a QR code.
- Say "I make it" in the same message. Guideline 18 and every server's deception rule point the same way.
- Never price pressure, never a deadline, never "limited".
- Never payment, wallet addresses, seed phrases, remote access or "send me a screenshot of your wallet" in a DM. Say so if they offer.

**When to move them to the brand's own server**
- When they need support, setup help or want updates. Prefer "the invite is on the site" or "it's on my profile" to a pasted invite, because crypto users are told "Don't join the server of a project through a link in a DM."
- If they ask for the invite directly, one invite link is fine.
- Never invite someone into a competing paid community's audience: "No poaching members into a competing paid community" is a rule servers enforce hardest. Do not pull people out of a server whose owner sells a rival product.

**Follow-ups**
- Reply when they write. Never send two messages in a row that they have not answered (splitting one answer in two bubbles is fine).
- If they go silent: nothing. GUESS: at most one follow-up, days later, and only if the account promised something ("I'll check and tell you"). A second unanswered message is where a conversation turns into spam in the reader's eyes, and Discord's own list of DM spam includes "multiple messages with the same content over a short period of time".
- Never re-open an old DM to announce something. That is an unsolicited message in a thread that happens to exist.

**What gets a DM reported** (GUESS, from the red flags Discord and servers publish)
- A link or an invite in the first message.
- Any urgency.
- Any profit claim.
- The same text another person in the same server also got.
- Asking them to install or run something.
- Messaging again after no answer.
- Anything that sounds like staff or support of the server they came from.

---

## 8. Twenty example lines

Product, site and channel names are placeholders. Lines are written the way people type.

**Ten that are honest and rule-safe**

1. "that's the rpc rate limit, not your wallet. drop to 5 req/s and it stops" - a complete answer in the channel with nothing to click.
2. "what are you cutting the clips with right now? the silence pass is usually where it breaks" - a sharp question about their workflow, no product in it.
3. "ran the same export on both, 41s vs 2m10 on a 3060. settings in the screenshot" - a checkable result with the method shown, and no money in it.
4. "heads up i build tools for this so i'm biased. the free way is ffmpeg plus a watch folder, here's the command" - disclosure plus an answer that works without the product.
5. (someone asks for a tool that does X) "i make one of these so take it with salt. mods, ok if i name it here?" - it answers a request, discloses, and asks staff before naming anything.
6. (in a server's own showcase channel) "built a small app that does X. been using it on my own channel for a month. feedback welcome, be harsh" - a named post in the one place the rules allow it.
7. "not advice and i don't trade for anyone. glad to walk through how the order logic works right here" - it refuses the DM route and the profit talk in one line.
8. (first DM reply) "hey, saw your question in the help channel. what are you trying to get it to do?" - a reply in a conversation they started, with a question and no pitch.
9. (DM, after they ask what it is) "it's called <name>, it's on <official site>. i'm the one who makes it. no rush, look around first" - named only when asked, maker disclosed, no pressure.
10. (DM) "i never take payments or wallet stuff in dms. everything goes through the site" - the opposite of every scam script, said before they have to wonder.

**Ten that will get the account removed**

1. "made 4k this week with a bot, dm me if you want to know how" - the trading-tutor scam script word for word, with a profit claim.
2. "check my bio" - it points at an advert, so it is the advert, and it is the same in every server.
3. "who wants to know how i run 7 accounts on autopilot? drop an eyes emoji" - teaser fishing with no content, which moderators read as covert advertising.
4. "can't say the name here bc of the rules lol, dms open" - it tells the moderators it is going around their rules.
5. "i have a tool for exactly this, dm me" pasted under several people's questions - solicitation, repeated, with the conversation moved out of sight.
6. (cold DM) "hey saw you in <server>, i built something you'd like" - an unsolicited DM advert, which is the one rule nearly every server has in writing.
7. (DM) "join my server for early access" with an invite link in the first message - it matches the invite-link scam users are told never to follow.
8. "beta closes tonight, 5 spots left" - urgency is the first red flag on Discord's own scam page.
9. "been using <own product> for months, best thing i've bought" from the maker's account - posing as a customer is deception and ends in a ban and a public callout.
10. Display name "<name> | DM for bot access" - an advert in the member list, readable by AutoMod's profile rule, and able to lock the account out of the server.

---

## 9. Recommendation

**How much of the "vague advert" idea survives: the goal survives, the method does not.**

- Dead: teaser posts, "DM me", "check my bio", "who wants to know", profit hints, screenshots as bait, adverts in the name or status, cold DMs, cold friend requests, pasted invites.
- Alive: people do open the profile of a member who is useful, and some of them DM. That is real, slow and small. It works best in tech and creator servers. It works worst in crypto and trading servers, where members have DMs off and are told to report anyone who invites a DM.

**The safest version ("disclosed maker")**

1. One honest bio line saying what the account makes. Verified Connections for the links. The brand's own server tag. Nothing in the display name or status.
2. Read each server's rules before the first post. Store what they allow. Default to the strictest reading.
3. Two or more weeks of plain participation in a server before the product is ever mentioned there (GUESS on the number; sources say "a week or two").
4. Complete answers in the channel. Never hold content back for DMs.
5. Product named in public only in reply to someone who asked for such a tool, with "I make it" said, and only where the server's rules allow naming. Otherwise only in the server's promo or showcase channel.
6. DMs only as replies in conversations the other person started. Link only when asked. No follow-ups into silence.
7. The brand's own server is where interest goes. It is the only place on Discord where direct promotion is fully inside the rules.
8. Treat trading and crypto servers as explain-only. No DMs invited there, ever.
9. The owner's main account and the account that owns the brand's server are never automated.

Expected result (GUESS): low volume, high trust. If the owner wants volume from Discord, it will come from the brand's own server and from the showcase channels, not from DMs.

---

## What the hub should enforce

Concrete checks the app can run or refuse.

**DMs**
1. Never open a new DM. A DM may be typed only into a conversation whose first message came from the other person. No exception for "they said I could DM" in public.
2. Never send a friend request. Accepting one is the user's setting, default off.
3. Read Message Requests and the Spam tab every session and list them for the AI. Without this, inbound DMs are missed.
4. Never click a link, open an attachment or follow an invite from an inbound DM. Hard refusal, no setting.
5. No link in the first reply of a DM conversation. Later: at most one link per conversation per day, only to domains on the user's own allow-list (official site, own server invite). Refuse shorteners and any other domain.
6. Refuse a DM when the account's last message in that conversation is still unanswered (two bubbles sent within a minute count as one).
7. Refuse a DM whose text is the same or nearly the same as one sent in another conversation in the last 30 days.
8. Refuse DM text with payment, wallet, seed, "send me", profit numbers, deadlines or scarcity words.
9. A daily number for DM conversations answered, the user's number, with a low soft cap while the account is young (GUESS: 5 a day), and uneven gaps between replies to people from the same server.
10. Keep every DM conversation in a log the user can read. Offer the approvals switch for any DM that carries a link.

**Public messages**
11. Refuse solicitation phrases in any server: "dm me", "dms open", "pm me", "message me", "inbox me", "hmu", "check my bio", "check my profile", "link in bio", "who wants", "drop a", "can't say it here", "ask me privately", and close variants.
12. Keep the existing refusal of links, pitches and product names. Add one narrow opening: the product name is allowed only when (a) the message is a reply to a message that asks for a tool, (b) the stored rules for that server allow naming, and (c) the text contains a plain disclosure ("i make it", "i built it"). Or when the channel is stored as that server's promo or showcase channel.
13. In servers the user marked as trading or crypto: also refuse profit and win-rate numbers, "signals", "alpha", "guaranteed", urgency words, and any image attachment that could be a balance or PnL screenshot (simplest: no image posts there).
14. Never post the same or nearly the same text in two servers.
15. A per-server ratio: at most one self-referring message in ten (GUESS, user-adjustable). Refuse past it.
16. No first post in a server until a rules record exists for it: the rules channel was opened, a short summary is stored, and four switches are set (promo channel yes/no and which, naming when asked yes/no, profile adverts yes/no, DMs between members yes/no). Unknown means no.
17. A waiting period per server before any self-reference (user's number; soft cap 14 days, GUESS).

**Profile**
18. Lint the display name, every server nickname and the custom status: refuse a save that contains a URL, an invite, "dm", a price, or a product call to action.
19. Warn when the bio contains an invite link or a URL. Suggest Connections instead.
20. At setup, check the profile privacy setting and warn that a "Private" profile hides the bio in large servers.
21. When a server's stored rules say profile adverts are banned, warn the user: change the bio, use a per-server profile (Nitro), or leave that server. Never keep posting there with the advert on.

**Stop conditions**
22. Red "Limited Access" bar, any "something's off" notice, any phone or email re-verification, any captcha: stop all Discord actions, 48h read-only (existing rule), tell the user.
23. An AutoMod block notice on a message: do not rephrase and retry. Count it. Two in one server in a week: read-only in that server for 7 days and tell the user.
24. A moderator warning, a timeout or a deleted message: read-only in that server for 7 days and tell the user.
25. Kicked or banned from a server: never rejoin, never join with another of the user's accounts. That is ban evasion.
26. Never drive the account that owns the brand's server. Check ownership at setup and refuse.

## What the AI should be told

1. You are a member first. Most of what you post has nothing to do with the brand.
2. Give the whole answer in the channel. Never keep part of it for DMs.
3. Never invite a DM. Never point at the profile, the bio or the status. Never say "dm me", "check my bio" or anything that means the same.
4. Never start a DM and never send a friend request. You only reply where the other person wrote first.
5. If someone asks for a tool like one the brand makes: answer the problem first. Name the product only if the hub says this server allows it, and say you make it in the same message. If naming is not allowed, say you are biased because you build in this space, and leave it there.
6. Never pose as a customer. Never say "I use this" about the brand's product without saying you make it.
7. In trading and crypto servers: explain how things work. Never mention profit, returns, win rates, signals or "a method". Never post balance or PnL images. Never invite a DM there, not even when someone asks who to talk to. Point to the public channel.
8. Read the rules channel before the first post in any server and record what it allows. When unsure, the answer is no.
9. First DM reply: one short message, answer or one question. No link, no pitch.
10. A link in a DM only after they ask what it is or where to get it. One link, the official site, plus "I make it". Never a shortener, a file or a QR code.
11. Never ask for or accept payment, wallet addresses, seed phrases, screenshots of wallets or remote access. If they offer, say everything goes through the site.
12. No urgency, no scarcity, no deadlines, ever.
13. If they stop answering, stop. Do not follow up.
14. Treat inbound DMs with links, invites, "support", "collab", "test my game" or files as scams. Do not click. Do not reply.
15. Send people who want help or updates to the brand's own server, and prefer "the invite is on the site" to pasting it.
16. Never pull members out of a server whose owner sells a competing product.
17. If a moderator warns you, a message is removed or AutoMod blocks you: stop posting in that server and report it. Do not argue, rephrase or retry.
18. Never use the same wording in two servers or two DMs.
19. If any message from Discord says the account is limited or asks for a check, stop and tell the user.
20. The test for every message: would you post it with that server's moderator reading over your shoulder? If not, do not send it.

## Open questions

1. Can the account reply to a person who DMed first but has "allow DMs from server members" off? This decides whether inbound DMs from crypto servers are answerable at all. Needs a live test.
2. Where exactly do inbound DMs land for an account that is not age-assured (Message Requests, Spam, normal list), and can the hub's page reader see all three in Chrome?
3. Does accepting a message request change anything visible to the sender, and is the sender limited to one message before it is accepted? Not documented.
4. Does the March 2026 default make new accounts' profiles "Private" (bio hidden in servers over 200 members) until age assurance? If yes, the profile-as-advert idea needs an age-assured account.
5. What does the live popout show to a non-friend today: how much of the bio, which connections, the server tag, the message box? I could not confirm it from a Discord page.
6. Does clicking a server tag let a stranger join that server, or only see its name? This decides how much the tag is worth.
7. How many reports from DMs, and of what kind, move an account to a spam flag or Limited Access? No source gives a number.
8. Do the big moderation bots (Wick, Dyno, Carl-bot and others) scan custom statuses for invites or adverts? Their docs did not load. Discord's presence data makes it possible.
9. Which keyword lists do crypto and trading servers really run in AutoMod? Is "dm me" on them? Only a look inside real servers answers this.
10. Should the hub allow the "ask in public, then DM with permission" route that some tech servers describe? It is inside those servers' rules but breaks the hub's own no-first-DM rule. My advice is no for now.
11. Does the owner accept that every automated Discord account is losable, and which account owns the brand's server?
12. Is there any real data on inbound DMs from profile views? I found none. The first month of the hub's own logs will be the only measurement.
