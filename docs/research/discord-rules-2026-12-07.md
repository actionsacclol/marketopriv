# Discord: rules and enforcement

Research date: 2026-12-07. Topic: what Discord's own rules say and how enforcement shows up.
Labels used: **DOCUMENTED** (Discord or the tool's own page says it), **REPORTED** (users / moderators say it), **GUESS** (my inference).

## Summary (10 lines)

1. Automating a normal user account is forbidden, in plain words, in three Discord pages. Guideline 14: "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." The safety page adds "or any automation of your account". There is no carve-out for real mouse and keyboard input sent by a tool. The hub's method is covered.
2. The stated penalty for automation is account suspension or termination, and Discord says it may act on every account it can tie to the same person. Plan for the Discord account to be lost at any time, and never run it on an account the brand cannot afford to lose.
3. Spam is "unsolicited bulk messages or interactions". Discord names DM adverts, mass server invites, the same text sent many times, bulk server joins and bulk friend requests as spam.
4. Discord names four triggers for the "Verification Required" phone lock: joining several servers in a short time, DMing several non-friends, posting faster than a human can, and third-party clients or modifications.
5. Account standing has five levels: All good, Limited, Very Limited, At Risk, Permanent suspension. Most violations expire after 90 days. Feature limits last hours to one year. Temporary suspensions last up to one year. There is no fixed number of strikes.
6. Discord has no rule against advertising as such. Advertising inside a server is the server's business: server moderators set and enforce those rules, Discord enforces only its own Terms and Guidelines. Most enforcement a marketer meets first is a server kick or ban, not a Discord action.
7. A person DMing first matters. Discord's rule word is "unsolicited". A reply in a conversation the other person started is not unsolicited. That does not make automation allowed, and a link or pitch in the reply can still be reported as spam.
8. Vague "DM me" bait posts are not named in Discord's rules. They are grey at Discord level, usually against server rules, and become plain spam when the same bait goes into several servers.
9. Crypto, trading and prediction-market talk is not banned. Financial scams, pump-and-dump and illegal gambling are. Discord's own paid-ads policy refuses crypto, trading and real-money gaming adverts, which shows where its tolerance sits.
10. Scale: Discord disabled 47,832,832 accounts for spam between March 2025 and March 2026 and got 26,174,231 spam reports. About 10% of appealing accounts had an action removed. Appeals exist but do not save an automated account.

Limits of this report. The web search budget for the session ran out part-way. All Discord pages below were read directly. Forum and Reddit evidence is thin, and the old Discord community forum threads now return 404. Dyno and MEE6 docs were not read. Marked where it matters.

---

## 1. The documents and their dates

| Document | Date shown | URL |
|---|---|---|
| Terms of Service | Effective December 15, 2026. Last updated November 23, 2026. (A new version takes effect 8 days after this report.) | https://discord.com/terms |
| Community Guidelines | Effective September 29, 2025. Last updated August 29, 2025. | https://discord.com/guidelines |
| Platform Manipulation Policy Explainer | March 15, 2024 ("Current") | https://discord.com/safety/platform-manipulation-policy-explainer |
| Deceptive Practices Policy Explainer | August 29, 2025 ("Current") | https://discord.com/safety/deceptive-practices-policy-explainer |
| Identity and Authenticity Policy Explainer | August 29, 2025 ("Current") | https://discord.com/safety/identity-authenticity-policy-explainer |
| Gambling Policy Explainer | March 15, 2024 ("Current") | https://discord.com/safety/gambling-policy-explainer |
| Automated User Accounts (Self-Bots) | Created 2017-10-17, edited 2024-04-05 | https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots |
| Controlling Your Experience (spam page) | May 12, 2022 (older, still live) | https://discord.com/safety/360044104071-tips-against-spam-and-hacking |
| Discord Warning System | Edited 2026-06-05 | https://support.discord.com/hc/en-us/articles/18210965981847-Discord-Warning-System |
| How to Verify Your Discord Account | Edited 2024-10-01 | https://support.discord.com/hc/en-us/articles/6181726888215-How-to-Verify-Your-Discord-Account |
| Limited Access FAQ | Edited 2023-01-30 (older) | https://support.discord.com/hc/en-us/articles/6461420677527-Limited-Access-FAQ |
| Message Requests | Edited 2026-09-22 | https://support.discord.com/hc/en-us/articles/7924992471191-Message-Requests |
| Transparency Report 2026 | Covers March 2025 to March 2026 | https://cdn.discordapp.com/assets/transparency-reports/Discord-Transparency-Report-2026-Updated.pdf |

---

## 2. What the rules say

### 2.1 Automating a user account

- **DOCUMENTED.** Guideline 14: "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." https://discord.com/guidelines (effective 2025-09-29)
- **DOCUMENTED.** Help article: "Automating normal user accounts (generally called "self-bots") outside of the OAuth2/bot API is forbidden, and can result in an account termination if found." https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots (edited 2024-04-05)
- **DOCUMENTED.** Safety page: "Using a user token in any application (known as a selfbot), or any automation of your account, may result in account suspension or termination." https://discord.com/safety/360044104071-tips-against-spam-and-hacking (2022-05-12)
- **DOCUMENTED.** Policy explainer, "How to avoid violating": "Don't modify the Discord client for any reason — including automating account actions or altering the appearance or layout of Discord". It also says spam can come from "normal user accounts that manually execute spammy actions" as well as from self-bots. https://discord.com/safety/platform-manipulation-policy-explainer (2024-03-15)
- **DOCUMENTED.** Terms: no "using any unauthorized software designed to modify the services", no "spamming, auto-messaging, or auto-dialing people through our services", no scraping "by using any robot, spider, crawler, scraper, or other automatic device, process, or software". https://discord.com/terms (effective 2026-12-15)
- **DOCUMENTED.** The Transparency Report lists "Spam, fake accounts, and self-bots" as examples of platform manipulation. (PDF above, page with "Platform Manipulation".)

What this means in practice, bluntly:

- The hub does not take a token and does not call private APIs. That removes the classic self-bot signature. It does not remove the rule. "Any automation of your account" and "user-bots" cover an AI that clicks and types for the account. **GUESS** on the reading, but I see no honest way to read it otherwise.
- The penalty Discord names is termination, not a warning. The Warning System's softer steps are described for content violations. No Discord page promises a warning first for automation.
- Discord says it "will also take action on accounts registered for the purpose of carrying out platform abuse ... regardless of their message-send rate." Slow pacing lowers detection. It does not make the account allowed. (Platform Manipulation explainer.)
- **GUESS.** I found no Discord statement that it detects input sent through Chrome's debugger. What Discord says it watches is behaviour: join rate, DMs to non-friends, speed, repeated content, reports. Expect detection from behaviour and reports, not from the input method.
- The allowed route for automation is a bot application ("bot account") through the bot API. A bot can only act in servers whose admins added it. So it can run the brand's own server. It cannot take part in other people's servers. (Self-bot article; Developer Policy https://support-dev.discord.com/hc/en-us/articles/8563934450327-Discord-Developer-Policy, effective 2024-07-08.)

### 2.2 Spam and unsolicited messages

- **DOCUMENTED.** Guideline 13: "Do not send unsolicited bulk messages (or spam) to others. Also, do not facilitate this activity, such as by selling spambots, server "raid" tools, account-creation tools, token generators, CAPTCHA-solving services, or other spam tools." https://discord.com/guidelines
- **DOCUMENTED.** Explainer: "Sending unsolicited bulk messages or interactions (or spam)". Avoid rule: "Don't send multiple unsolicited messages to other users". https://discord.com/safety/platform-manipulation-policy-explainer
- **DOCUMENTED.** The spam page lists DM spam as "unsolicited messages and advertisements", "mass server invites", and "multiple messages with the same content over a short period of time". It adds: "Even if these invitations are not unsolicited, they might be flagged by our spam filter." https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- **DOCUMENTED.** Same page: "Joining a lot of servers simultaneously or sending a large number of friend requests might be considered spam." And: "if, for example, you send a friend request in just a few minutes to everyone you see in a thousand-person server, we may take action on your account." And: "we will enforce rate limits against spammers who might take advantage of this through bulk joins or bulk requests."
- **DOCUMENTED.** Same page: "Servers dedicated to mass copy-paste messaging, or encouraging DM advertising, are considered dedicated spam servers."
- **DOCUMENTED.** Discord's 2021 anti-spam post names three spam sources: generated accounts, compromised accounts, and "Human operations ... real accounts created and operated by real humans". It defines spam as "The automatic or centrally operationalized creation or usage of accounts en masse". It says many spammers are caught after a few messages, and that when Discord detects a spammer it warns people who get a DM from that account and hides the messages. https://discord.com/blog/how-discord-is-fighting-spam (2021-11-12, older)
- No number. Discord gives no figure for how many DMs, joins or friend requests are too many. Any number in a marketing blog is folklore.

### 2.3 Advertising

- **DOCUMENTED (by absence).** The Community Guidelines and the Terms contain no rule against advertising or commercial use by a user. The only words are spam, inauthentic engagement and scams. https://discord.com/guidelines , https://discord.com/terms
- **DOCUMENTED.** Discord's guide for server owners defines advertising as a server-rule matter: "Advertisement - Similar but not quite the same as spam, this refers to users attempting to promote their own social media/discord servers/other content creation channels." It adds: "Usually, it is good to invite users to talk to a moderator privately if they want to advertise something." https://discord.com/community/developing-server-rules (2024-03-15)
- **DOCUMENTED.** Same guide: profiles count too. The user profile should "not be used to harass others or spam/scam".
- **DOCUMENTED.** AutoMod's "Block Spam Content" rule targets "Unsolicited messages or advertisements (free Nitro)" and "Invite spam". It is machine learning "informed by spammy messages users have previously reported to us". https://support.discord.com/hc/en-us/articles/4421269296535-AutoMod-FAQ (edited 2026-06-15)
- **DOCUMENTED.** For bot applications the rule is stricter and written out: "Do not contact users on Discord without their explicit permission" and "Do not target users with advertisements or marketing." This binds apps, not user accounts, but it shows the standard Discord applies to automated senders. Developer Policy (effective 2024-07-08).

### 2.4 Platform manipulation and fake engagement

- **DOCUMENTED.** Guideline 15: "Do not engage with our service in an inauthentic way. This includes artificially inflating server membership, manipulating engagement metrics, and selling artificial engagement services."
- **DOCUMENTED.** Explainer: engagement is inauthentic "if it is purchased, induced (like promises of financial reward), fraudulent (for example, it involves fake accounts), or falsified". Named examples: "join-for-join", "invite rewards", "purchasing fake members". Avoid rule: "Grow your server organically and don't artificially inflate its member count".
- **DOCUMENTED.** Guideline 16: no buying or selling "accounts, usernames, servers, server permissions, or custom server invite links". Buying an aged account is a violation by itself.
- Careful with rewards. "Invite rewards" and engagement "induced (like promises of financial reward)" are named. A giveaway that pays people to join the brand's server or to invite others is on the wrong side of this.

### 2.5 Multiple accounts and ban evasion

- **DOCUMENTED.** Several accounts per person are a supported feature. The Account Switcher holds five. https://support.discord.com/hc/en-us/articles/4412732047127-Discord-Account-Switcher-FAQ (edited 2024-06-29)
- **DOCUMENTED.** Same article: "if a user violates our Terms or Guidelines we may take action on any account that we can determine belongs to the user. This could include accounts entered into the Account Switcher. The more severe the violation, the more likely we will take action across a user's accounts."
- **DOCUMENTED.** Guideline 19: "Do not evade permanent Discord-level enforcement actions. This includes creating new or using existing accounts or communities after being removed for violating our platform rules."
- **DOCUMENTED.** Guideline 1 lists "ban or block evasion" under harassment. Coming back to a server that banned the account, on another account, is a Discord-level violation, not only a server matter.
- **DOCUMENTED.** Identity explainer: pseudonymous accounts are allowed. A "fake profile" is "an online identity for an individual or entity that does not exist". Impersonation is forbidden. https://discord.com/safety/identity-authenticity-policy-explainer (2025-08-29)
- **DOCUMENTED.** A phone number can sit on one account only. "VOIP, Burner, or Landline numbers cannot be used." A number recently used elsewhere is in a timeout: "Please wait 24-48 hrs". https://support.discord.com/hc/en-us/articles/6181726888215-How-to-Verify-Your-Discord-Account
- **DOCUMENTED.** Scale of enforcement: 1,457,752 accounts disabled for "platform manipulation and ban evasion-related activity" and 59,193 for identity and authenticity abuse "including ban evasion-related activity", March 2025 to March 2026. (Transparency Report 2026.)

### 2.6 Financial, crypto, trading, gambling

- **DOCUMENTED.** Guideline 21: "Do not use or attempt to use Discord to promote, coordinate, or execute financial scams. A financial scam is any intentionally deceptive act taken with the intent to receive an illegal, unethical, or otherwise dishonest gain."
- **DOCUMENTED.** Deceptive Practices explainer: "Financial scams exploit individuals through false promises of goods, services, or other financial benefits." Examples: "Ponzi schemes, pyramid schemes, advance-fee fraud, market manipulation (including "pump-and-dump" schemes), romance scams, employment scams, and phishing scams." Also: "Discord may take action against accounts that are present in violative servers." https://discord.com/safety/deceptive-practices-policy-explainer (2025-08-29)
- **DOCUMENTED (by absence).** That explainer does not mention crypto, NFTs, trading tools or financial advice. Honest promotion of a trading tool is not named as a violation.
- **DOCUMENTED.** Guideline 26: "Do not coordinate or participate in illegal gambling. Users are responsible for complying with applicable gambling laws and regulation." The explainer needs four things together for a violation: a wager of real-world value, prizes of real-world value, an outcome "predominantly determined by chance", and the activity being prohibited by applicable gaming law. Prediction markets are not mentioned. https://discord.com/safety/gambling-policy-explainer (2024-03-15)
- **DOCUMENTED.** Discord's paid Ads Policy: "Discord prohibits the promotion of financial products and services", and the list includes "Currency exchange, trading, and services" and "Cryptocurrency and related products". It also "prohibits ads for Real Money Gaming and adjacent products". This binds paid ads only. https://support.discord.com/hc/en-us/articles/25516720403223-Ads-Policy (edited 2026-09-09)
- **DOCUMENTED.** If the brand's own server uses Discord monetization, the Monetization Policy bans "Facilitation of gambling or gambling-adjacent activities" (including "Gambling discussions" and "Gambling advice"), "Facilitation of financial asset transfers or securities ownership", and content whose "Primary purpose" is "marketing, advertising, or promotional benefit of ... a third party". https://support.discord.com/hc/en-us/articles/10575066024983-Monetization-Policy (effective 2024-05-05)
- **DOCUMENTED.** Guideline 24: no "sharing or selling game cheats or hacks". PC tweak tools are not cheats, but any wording that sounds like a cheat or bypass invites a report. **GUESS** on the second half.
- **GUESS.** Profit claims, "guaranteed" wording, signals, and "the bot made X" screenshots are the content most likely to be read as a financial scam by a moderator or by Discord. The hub's existing "no profit claims" rule should carry over unchanged.
- **GUESS.** Prediction-market promotion is grey. Whether it is "illegal gambling" depends on the law where the buyer lives. I found no Discord statement on prediction markets.

### 2.7 Who enforces what

- **DOCUMENTED.** "Discord is responsible for enforcing our Terms of Service and Community Guidelines, though many Discord users go above and beyond, serving as volunteer community moderators to implement and enforce additional guidelines or rules appropriate to their servers." https://discord.com/community/developing-server-rules
- **DOCUMENTED.** Terms: "in servers, server admins control the server permissions and additional rules, including establishing membership requirements". https://discord.com/terms
- **DOCUMENTED.** Server tools moderators have: kick, ban, timeout, AutoMod keyword and spam filters, verification levels, rules screening, pause DMs between non-friend members, and a Members page with "Signals":
  - "Unusual DM Activity: Shows members who may have sent a high volume of DMs to non-friend server members."
  - "Unusual Account Activity: Shows members who are engaged in suspected spam activity."
  - "Quarantined: Shows members who are currently quarantined by Automod".
  - Discord adds: "We can't share the specific details around the Unusual DM Activity signal at this time."
  - The page also shows account age, join method and message count per member. https://support.discord.com/hc/en-us/articles/15946797617431-Members-Page (edited 2024-02-07)
- **DOCUMENTED.** Moderators can "Pause DMs" between non-friends in the server when an Activity Alert fires for "abnormal numbers of joins or DMs". https://support.discord.com/hc/en-us/articles/17439993574167-Activity-Alerts-Security-Actions (edited 2024-01-11)
- **DOCUMENTED.** AutoMod can block words in member usernames and nicknames. Such members must change their name "before they can talk or interact". A brand name in the display name can lock the account out of a server that blocks it. (AutoMod FAQ.)
- **DOCUMENTED.** Verification Levels gate new members: verified email; account older than 5 minutes; member of the server for more than 10 minutes; verified phone at the highest level. A verified phone "supersedes all other requirements". https://support.discord.com/hc/en-us/articles/216679607-Verification-Levels (edited 2025-09-19)
- **DOCUMENTED.** Rules Screening: new members must agree to the server rules "before they can talk, react, or DM other members". https://support.discord.com/hc/en-us/articles/1500000466882-Rules-Screening-FAQ (edited 2023-10-23)
- **DOCUMENTED (tool docs).** Carl-bot automod has invite-link and link filters, message-rate limits, and a "honeypot" channel: anyone who posts in the trap channel is punished. Punishments include mute, timeout, kick and ban. https://docs.carl.gg/automod.md
- **DOCUMENTED (tool docs).** Wick has "customizable heat filters" for spam, a join "Gate System" and its own captcha verification. https://docs.wickbot.com/intro/what-is-wick/
- How a server ban reaches Discord: any member can report a message or a DM as spam. Reports feed the spam models ("informed by spammy messages users have previously reported to us"). Discord received 26,174,231 spam reports in the period. So server-level trouble turns into platform-level signals. The last step is **GUESS**; the pieces are documented.

### 2.8 Does it matter that the other person DMs first?

- **DOCUMENTED.** Every rule on messages uses the word "unsolicited" (Guideline 13, the explainer, the spam page). A message in a conversation the other person opened is, on the plain words, not unsolicited. **GUESS** on the reading: Discord gives no explicit "consent" rule for user accounts.
- **DOCUMENTED.** Message Requests are the product's consent step. "Message Requests are turned on for everyone." For adults with it on, DMs from non-friends go to the request inbox "unless they share a mutual friend or a small server with the sender." The recipient must accept before replying. Before acceptance "images or other files will not be visible or accessible and any links will be shown as plain text that can't be selected." https://support.discord.com/hc/en-us/articles/7924992471191-Message-Requests (edited 2026-09-22)
- **DOCUMENTED.** Teens and age-unconfirmed accounts cannot turn Message Requests off, and their DM spam filter is set to "filter all". Friend-request alerts warn about "unfamiliar users", meaning no mutual friends and no shared small server (under 200 members). https://support.discord.com/hc/en-us/articles/42178056096663-What-Protections-Do-You-Get-in-the-Teen-Age-Group (edited 2026-09-22)
- **DOCUMENTED.** Default DM reach: "By default, whenever you are in a server with someone else, they can send you a DM." People can switch that off per server. https://discord.com/safety/360043857751-four-steps-to-a-super-safe-account (2022-05-11, older)
- **DOCUMENTED.** Discord says it does not scan all DMs for every rule: "We do not scan all content in smaller spaces such as direct messages (DM), group chats, and small/non-community servers–for other violations of our Community Guidelines." Spam filtering and high-harm scanning still apply to DMs. (Warning System article.)
- What does not change when they DM first:
  - Automation is still forbidden. The rule is about who operates the account, not who spoke first.
  - The recipient still has a Report Spam button.
  - A link or a pitch in the first reply still looks like the classic scam shape. **GUESS.**
  - Many servers have their own rule against soliciting members in DMs, whoever starts. **GUESS**, no source read.
- So the hub's existing rule (messages only in conversations the other person started, at most 2 per thread) lines up with the one clear line in Discord's own wording.

### 2.9 Server owners' own promotion

- **DOCUMENTED.** Terms: server admins may "have their servers appear on Server Discovery, have certain content from the server appear off of Discord (such as in search engine results), and publish their server invite links on public websites."
- **DOCUMENTED.** Server Discovery needs: Community enabled, at least 1,000 members, at least 8 weeks old, activity requirements, a clean name and description, 2FA for moderation. Discoverable servers get a public Server Web Page; "Summaries of public channels may appear on it from November 16, 2026, and messages can appear starting mid-December 2026." https://support.discord.com/hc/en-us/articles/360030843331-Enabling-Server-Discovery (edited 2026-10-27)
- **DOCUMENTED.** Discovery Guidelines: Discord "may remove an affiliated server or account from one or more means of discovery if the server or account recently violated our Community Guidelines and received an enforcement action." A violation on the owner's account can cost the server its listing. https://support.discord.com/hc/en-us/articles/4409308485271-Discovery-Guidelines (edited 2023-07-28)
- **DOCUMENTED.** Server violations hit the owner: "the owner will receive a violation and the guild may be removed or restricted", and "The owner may lose the ability to create more servers or be permanently suspended." Members of a seriously violating server "may also receive a violation". (Warning System article.)
- **DOCUMENTED.** Forbidden growth: join-for-join, invite rewards, bought members, paid or induced joins (section 2.4).
- **DOCUMENTED.** Allowed automation inside the own server: bot applications and webhooks. For bots, "automating messages to be sent for the purpose of maintaining activity in a Discord server" is forbidden (Developer Policy, rule 13).
- **GUESS.** If the automated account owns the brand's server and is suspended, the server is exposed. Keep ownership on a human-only account that the hub never touches.

---

## 3. How enforcement shows up

### 3.1 Server level (most common, first to appear)

- AutoMod blocks the message. The sender sees a notice only they can see. Reasons Discord lists: keyword filter, mention spam filter, "Spam content filter - your message contains content that has been reported as or is similar to reported spam", or a suspicious link. https://support.discord.com/hc/en-us/articles/7326747355159-Why-was-my-message-not-delivered (edited 2025-09-19) **DOCUMENTED**
- Timeout: cannot talk or join voice for a set time. Kick: removed, can rejoin. Ban: removed, cannot rejoin. **DOCUMENTED** (Members Page, AutoMod FAQ).
- Quarantine by AutoMod over a blocked word in the name. **DOCUMENTED.**
- A third-party bot may kick or ban for posting an invite, a link, or in a trap channel. **DOCUMENTED** (Carl-bot docs).
- The account disappears from the server list with no notice. That is what a kick or ban looks like from the user side. **REPORTED / common knowledge; no page read.**

### 3.2 "Verification Required" (phone lock)

- **DOCUMENTED.** The account is blocked until a phone number is verified. Discord's named reasons, word for word:
  - "joined multiple servers in a short period of time"
  - "direct messaged multiple users who are not your friends"
  - "sent messages or posted content to communities faster than a human can manage"
  - "used third party clients or modifications to Discord"
  - It adds: "We have seen how these kinds of activities are a signal of harmful behavior". A captcha can be part of the flow. https://support.discord.com/hc/en-us/articles/6181726888215-How-to-Verify-Your-Discord-Account
- **REPORTED (weak).** Old forum threads say fast DMs triggered the lock, that removing the number re-triggered it, and that support could not lift it. I saw these only as search snippets; the threads now return 404. Examples: support.discord.com/hc/.../community/posts/1500000354482 and .../1500001194821.
- For the hub this is a "human check". The user verifies. The hub never solves it, and should treat it as a strong warning: the account has been scored as spam-like.

### 3.3 Limited Access (quarantine)

- **DOCUMENTED.** "If Discord detects suspicious account behavior on your account, we may place your account in Limited Access." A red bar shows: "Hey, something looks off with your account so we limited your access, but sometimes we make mistakes." It cannot be dismissed. In this state the account cannot send friend requests, cannot DM new friends, and cannot join new servers. It can still message existing friends. "Other users will not see any indication". The way out is a ticket through the "Regain Access Here" button. https://support.discord.com/hc/en-us/articles/6461420677527-Limited-Access-FAQ (edited 2023-01-30, older)
- **REPORTED.** A community-kept reference of Discord's account flags lists QUARANTINED: "User is quarantined and cannot create DMs or accept invites", and SPAMMER: "User is marked as a spammer and has their messages collapsed in the UI". https://docs.discord.food/resources/user (unofficial). I did not find these flags in the official developer page.
- **GUESS.** Limited Access and the QUARANTINED flag are the same state.

### 3.4 Spam flag

- **DOCUMENTED.** When Discord detects a spammer it warns people who receive a DM from that account and hides the messages. (2021 anti-spam post.)
- **DOCUMENTED.** DMs judged as spam go to the recipient's Spam folder inside Message Requests. "Note: The spam folder cannot be disabled at this time." (Message Requests article.)
- **REPORTED.** In servers, messages from a flagged account are collapsed behind a "likely spammer" notice. Source: the unofficial flags reference above and a search snippet of a Discord forum request. Not confirmed on an official page.
- **GUESS.** The flagged account sees nothing. Its messages look sent. A hub that only checks "message appeared on my screen" would miss this state.

### 3.5 Violations and account standing

- **DOCUMENTED.** A violation arrives as a system DM from Discord with an OFFICIAL badge. It names the policy, the content if any, and the action taken. Official messages cannot be replied to. https://support.discord.com/hc/en-us/articles/360036118732-Discord-Official-Messages (edited 2024-06-07)
- **DOCUMENTED.** Standing is at User Settings > My Account > Standing. Levels, word for word (Warning System article, edited 2026-06-05):
  - "All good: The user has no active violations and has access to all Discord features"
  - "Limited: The user has an active violation that temporarily limited access to some features. Further violations will result in more or longer limits."
  - "Very Limited: The user has one or more active violations that temporarily limited access to more features for a longer period of time. Further violations may put the account at risk."
  - "At Risk: The user has one or more active violations. Any further violations may result in a permanent suspension."
  - "Permanent suspension: The user no longer has access to Discord due to severe or repeated violations."
- **DOCUMENTED.** Durations: features are lost "for a few hours", or "for a few days or up to one year". "Most violations expire after 90 days". More severe ones last longer. "Temporary suspensions can last up to 1 year." Permanent suspensions "do not expire".
- **DOCUMENTED.** A restriction can lift before its violation expires. The violation still counts toward standing until it expires.
- **DOCUMENTED.** "Discord's violations are not strikes and there is no simple formula from number of violations to specific penalties." An account can go from All good straight to permanent suspension.
- **DOCUMENTED.** Warnings are different from violations. A warning can come from simply being in a server that broke the rules. "Warnings do not impact account standing".
- **DOCUMENTED.** The article does not say which standing level a spam or automation finding produces.
- **DOCUMENTED.** In the Transparency Report, "Accounts Disabled" means permanent removal. 47,832,832 accounts were disabled for spam in the period, against 20,853 softer actions for non-spam platform manipulation. Spam enforcement is mostly outright disabling, not warnings. The conclusion is mine (**GUESS**); the numbers are documented.

### 3.6 Disabled account

- **DOCUMENTED.** For the most severe cases "users will be immediately subject to a permanent suspension and should look to their email inbox". A suspended user can still log in to see Standing and ask for a review. After a permanent suspension the user "will have a grace period to appeal, after which their username will be made available again." (Warning System article.)
- **DOCUMENTED.** Terms: Discord may suspend or terminate "with or without notice, at our discretion for any reason", including breach of the Terms or Guidelines. https://discord.com/terms

### 3.7 Appeals

- **DOCUMENTED.** "You can appeal any enforcement action we take under these terms or other policies". EU residents have six months. https://discord.com/terms
- **DOCUMENTED.** How: User Settings > My Account > Standing, pick the violation, press "Let us know". Appeals are per violation, not for standing overall. If granted, the violation is removed. If denied, it stays until it expires. Some appeals are not reviewable. https://discord.com/safety/360043712172-how-you-can-appeal-our-actions (2024-02-16)
- **DOCUMENTED.** EU users may also use an out-of-court settlement body; Discord "is not bound by any decisions". https://support.discord.com/hc/en-us/articles/17861767909527-EU-DSA-Dispute-Resolution-Options (edited 2025-09-02)
- **DOCUMENTED.** In-app appeals launched globally at the end of 2025. Appeals came from 585,307 accounts; interventions were removed on 60,686, "which was 10.37%". The per-category table I could extract has no row for spam or platform manipulation. (Transparency Report 2026.)
- **DOCUMENTED.** False statements in an appeal are their own violation. Guideline 23: no "false, misleading, or abusive reports or requests to Discord's support teams". An appeal that says "I did not automate" when the hub did is a second violation.
- Limited Access and the phone lock use a support ticket, not the Standing page. (Limited Access FAQ.)

---

## 4. The owner's idea, checked against the rules

| Part of the idea | Verdict |
|---|---|
| Join servers in the brand's niches | Allowed by hand, at a human pace. Bulk joining is named as spam and is a phone-lock trigger. Hard cap 100 servers per account (200 with Nitro). Source: https://support.discord.com/hc/en-us/articles/33694251638295-Discord-Account-Caps-Server-Caps-and-More |
| Take part in those servers | Allowed, and the only part with no rule against it, if a human does it. Automated, it breaks Guideline 14 whatever the content. |
| No direct adverts in servers | Right call. Adverts are a server-rule matter and the fastest way to a ban and a spam report. |
| Vague posts that make people DM the account | Grey. Not named by Discord. Read as advertising or solicitation by most server rules (**GUESS**). The same bait in several servers is "multiple messages with the same content", which is spam. |
| People look at the profile (bio, link, status) | No Discord rule against a link or product in a profile. Servers may police profiles, and AutoMod can block names. Lowest-risk promotion surface. Last sentence is **GUESS**. |
| People DM the account first, then the account answers | The one clearly acceptable DM pattern on Discord's own wording, if a human answers. A pitch or link in the first reply is still reportable. |
| The brand's own server | Fully allowed, with bots and webhooks. Growth must be organic: no join-for-join, no invite rewards, no bought members. |
| Doing all of the above with an AI on a user account | Forbidden. Stated penalty: suspension or termination, possibly across the person's accounts. |

---

## 5. What the hub should enforce

Numbers marked GUESS are mine. Discord publishes none. They are starting soft caps for the user to change, as on the other platforms.

1. **Consent screen before Discord is switched on.** Plain text: automating a Discord user account breaks Discord's rules; the stated penalty is termination; Discord may act on the user's other accounts. The user must tick it. No softened wording.
2. **Never the owner account.** Refuse to run on an account that owns or administers the brand's server (the hub can read the crown / role on the server's member list). Tell the user why.
3. **No cold DMs, enforced by the page state.** Allow typing in a DM only when the newest message in that DM is from the other person and the conversation was opened by them. Keep the existing 2-messages-per-thread cap.
4. **No outgoing friend requests.** Refuse the Add Friend control. Accepting an incoming request is allowed.
5. **No server invite links and no links at all in DMs or server messages by default.** Invite spam and links are what AutoMod and third-party bots filter first. A link only when the other person asked for it in that thread, and never in the first reply. (Second half is GUESS.)
6. **Server join cap.** At most 1 new server a day and 3 a week in the first month; never two joins in one session (GUESS). A hard stop well under the 100-server limit, for example 30 (GUESS).
7. **Per-server rule record before any post.** After joining, the hub requires the AI to read the rules / welcome screen and save a short record: self-promotion allowed or not, which channel if any, DM rule, link rule. No record, no posting in that server.
8. **Lurk time.** No message in a new server for at least 24 hours after joining, and never before rules screening is accepted (GUESS on the 24 hours; the 10-minute membership gate is Discord's own).
9. **Duplicate-text refusal across servers and DMs.** Refuse a message that is the same as, or close to, anything the account sent in the last 30 days anywhere on Discord. Discord names "multiple messages with the same content" as spam.
10. **Text check carried over.** Refuse product names, pitches, profit claims, "guaranteed", signals, and "DM me" style solicitations in server messages unless the server record says that channel allows self-promotion.
11. **Trap-channel guard.** Refuse to post in a channel when the channel name or topic warns against posting, or when the channel has no normal human messages (Carl-bot's honeypot is documented; the name test is GUESS).
12. **Message pace.** Per-server daily message cap and a minimum gap between messages, user-set, with low soft caps at first (for example 5 messages per server per day, 60 seconds apart; GUESS). Never more than one message in a row in a channel without someone else speaking in between (GUESS).
13. **Standing check at the start of every run.** Open User Settings > My Account > Standing. Anything other than "All good" means read-only for that account and a Home notice to the user.
14. **Stop on any Discord check.** Detect "Verification Required", a captcha, the red Limited Access bar ("something looks off with your account"), or a new DM with the OFFICIAL badge. Stop the session, tell the user, and go read-only. The other platforms use 48 hours; for Discord use at least 7 days and only after the user confirms (GUESS). Never type a phone number, never solve a captcha.
15. **Stop on server-level punishment.** If a message is blocked by AutoMod, or the account is timed out, kicked or banned, log it, never rejoin that server, and go read-only for the day. Two such events in a week pause Discord for the account until the user looks (GUESS on the count).
16. **No rejoin after a ban, on any account or profile.** Keep a banned-server list per install and refuse it for every Discord account in the hub. Rejoining on another account is ban evasion under Guideline 1.
17. **No replacement account after a permanent suspension.** If an account is permanently suspended, the hub does not offer to add a new Discord account for that user without a clear warning that this is ban evasion under Guideline 19. My advice is to refuse.
18. **No servers built on spam or scams.** Refuse to join servers whose name or description is about advertising exchange, join-for-join, invite rewards, DM promotion, pump groups or signals for pay. Discord can warn or action members of such servers.
19. **Age group.** The account must be confirmed adult by the user. An unconfirmed account gets teen limits (cannot open age-restricted servers). The hub only reports the state.
20. **Own server: use a bot, not the user account.** For announcements and posts in the brand's server, offer a webhook or bot route. That part can be fully within the rules.
21. **No reaction or member-count games.** Refuse any plan that pays or rewards joins, invites or reactions.
22. **Log every Discord action** with server, channel, text and result, so the user can see what led to a punishment.

---

## 6. What the AI should be told

1. Automating this account is against Discord's rules. Every action carries a risk of losing the account. Do less, not more. When unsure, do nothing.
2. Never send the first DM to anyone. Answer only in conversations the other person started. Two messages at most, then wait for them.
3. Never send a friend request. Never send a server invite unless the person asked for it in that conversation.
4. Read a server's rules before the first message. Save what they say about self-promotion, links and DMs. Follow the strictest reading.
5. In servers, talk about the topic, not the brand. No product name, no link, no pitch, no "DM me", no "check my profile", unless the server's rules give a channel for it and you are in that channel.
6. Never post the same or nearly the same message twice, in any server or DM. Write each message for the conversation in front of you.
7. Never post in a channel you have not read. Skip channels that look empty, odd, or marked as a trap.
8. Never mention profit, returns, wins, signals or guarantees. Never tell anyone to buy, ape, or bet. Add "Not financial advice" only where the brand rules call for it; do not use it to excuse a claim.
9. Do not describe a prediction-market or trading tool as a way to make money. Say what it does.
10. If someone asks whether you are a bot or an AI, do not deny it. Stop and tell the user. A false denial is a deceptive identity under Discord's rules. (GUESS on how Discord would treat it; the honesty rule stands either way.)
11. If a moderator warns you, tells you to stop, or deletes your message: stop posting in that server, do not argue, do not DM the moderator a pitch, tell the user.
12. If you are kicked or banned from a server, never try to get back in. Tell the user.
13. If you see "Verification Required", a captcha, a red bar saying something looks off, or a message from Discord with an OFFICIAL badge: stop at once and tell the user. Do not click through it.
14. Do not join servers about advertising swaps, join-for-join, invite rewards, pump groups or paid signals.
15. Join slowly. One server at a time. Lurk first.
16. When someone DMs first, answer the question they asked. Give a link only if they asked for one, and not in the first reply.
17. Never ask anyone for money, wallet details, keys, passwords or codes. Never offer to trade for them.
18. Never write an appeal or a support ticket for the user. If the user writes one, it must be true.
19. A refusal from the hub is final for the day. Do not rephrase to get around it.

---

## 7. Action table

"Forbidden" means a Discord rule names it. "Server rule" means Discord leaves it to each server. Automation of the account is forbidden for every row; the table judges the action itself as if a human did it.

| Action | Status | Source |
|---|---|---|
| Driving a user account with an AI or any tool | Forbidden | Guideline 14, https://discord.com/guidelines ; https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots ; https://discord.com/safety/360044104071-tips-against-spam-and-hacking |
| Modified client or tool that changes Discord's behaviour | Forbidden | https://discord.com/safety/platform-manipulation-policy-explainer ; https://discord.com/terms |
| Scraping members or messages | Forbidden | https://discord.com/terms |
| Running a bot application in your own server | Allowed | Self-bot article; Developer Policy |
| Having more than one account | Allowed (enforcement can span them) | https://support.discord.com/hc/en-us/articles/4412732047127-Discord-Account-Switcher-FAQ |
| Pseudonymous account for the brand | Allowed | https://discord.com/safety/identity-authenticity-policy-explainer |
| Fake persona (a person or company that does not exist), impersonation | Forbidden | Guideline 18; same explainer |
| Buying or selling an account, server or vanity link | Forbidden | Guideline 16 |
| New or other account after a permanent Discord ban | Forbidden | Guideline 19 |
| Returning to a server that banned you, on another account | Forbidden | Guideline 1 ("ban or block evasion") |
| Joining a few niche servers over days | Allowed | No rule against it |
| Joining many servers in a short time | Forbidden / flagged | Spam page; How to Verify article |
| Taking part in conversations | Allowed | No rule against it |
| Direct advert in a server channel | Server rule (usually banned); grey at Discord level | https://discord.com/community/developing-server-rules |
| Post in a server's own self-promotion channel, within its rules | Allowed | Same page |
| Vague "DM me" bait post, once, in one server | Grey (server rule) | Not named by Discord; same page for server role |
| Same or similar post in several servers | Forbidden (spam) | Guideline 13; spam page |
| Cold DM with an advert, link or invite | Forbidden | Spam page ("unsolicited messages and advertisements", "mass server invites") |
| Cold DMs to several non-friends, any content | Forbidden / flagged | Explainer ("Don't send multiple unsolicited messages"); How to Verify article |
| One cold, non-promotional DM to someone | Grey | "Bulk" and "multiple" are the rule words; many servers ban it (GUESS) |
| Replying to a DM the other person started | Allowed | "Unsolicited" is the rule word; Message Requests article |
| Pitch or link in that reply | Grey | Report Spam button and DM spam filter still apply |
| Sending an invite to someone who asked | Allowed (may still be flagged) | Spam page: "Even if these invitations are not unsolicited, they might be flagged" |
| Friend requests to many server members | Forbidden / flagged | Spam page |
| Product or link in your own profile | Allowed at Discord level; server rule may differ | No Discord rule; server-rules guide on profiles; AutoMod FAQ on names |
| Own server, invite published on your own site and socials | Allowed | https://discord.com/terms |
| Server Discovery listing | Allowed if eligible (1,000 members, 8 weeks) | https://support.discord.com/hc/en-us/articles/360030843331-Enabling-Server-Discovery |
| Join-for-join, invite rewards, bought members, paid engagement | Forbidden | Guideline 15; Platform Manipulation explainer |
| Being a member of spam, DM-advertising or scam servers | Risky (warnings or action on members) | Spam page; Deceptive Practices explainer; Warning System article |
| Honest talk about trading, crypto or automation tools | Allowed | Not named in Guidelines 21, 22 or the explainer |
| Profit promises, pump coordination, fake giveaways | Forbidden | Guideline 21; https://discord.com/safety/deceptive-practices-policy-explainer |
| Promoting a prediction-market or betting product | Grey (law-dependent) | Guideline 26; https://discord.com/safety/gambling-policy-explainer |
| Paid Discord ads for crypto, trading or real-money gaming | Forbidden (paid ads only) | https://support.discord.com/hc/en-us/articles/25516720403223-Ads-Policy |
| Captcha-solving services, VOIP or burner numbers | Forbidden / not accepted | Guideline 13; How to Verify article |
| False statements in an appeal or ticket | Forbidden | Guideline 23 |

---

## 8. Open questions

1. Does Discord detect the hub's input method at all? No Discord page says. Only a long test on a throwaway account would show it, and a clean test proves little.
2. Which standing level does a first automation or spam finding give in 2026: a limit, Limited Access, or straight disabling? The Warning System article does not say. The spam numbers suggest disabling.
3. How wide is cross-account action in practice? Discord says "any account that we can determine belongs to the user". Same Chrome profile, same IP and same phone are the obvious links (GUESS). Is the brand's main account on the same machine at risk?
4. What happens to a server when its owner account is permanently suspended? Not found in the pages read.
5. Is a prediction-market bot "illegal gambling" in the buyers' countries? That is a legal question per country, not a Discord one.
6. Do the niche servers the brand wants (trading, memecoin, clipping, faceless channels) allow any self-promotion channel? Needs a manual survey of real servers; none were read here.
7. Should Discord be offered at all as an automated platform, or as "draft only" (the AI reads and drafts, the human sends)? Only a human-sent message is clearly inside the rules. Even reading through a tool is "automation of your account" on the strict wording.
8. The new Terms take effect on December 15, 2026. I read the version shown on December 7. Check for changes after that date.
9. The Limited Access FAQ dates from January 2023 and the spam page from May 2022. Are the banner text and the limits still the same in the current web client? Needs a look at a live limited account, which nobody should cause on purpose.
10. Not covered because search ran out: recent moderator and marketer reports (2025-2026) on how fast DM-heavy or join-heavy accounts get locked, and Dyno / MEE6 / Beemo anti-spam docs.
