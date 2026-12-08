# Discord: detection and server defences

Research date: 2026-12-07. Topic: how spam and automation get caught on Discord, by Discord itself and by servers.

Labels used on every claim:

- **DOCUMENTED**: Discord's own pages, or the tool's own docs, say it.
- **REPORTED**: several independent users, moderators or reverse-engineering write-ups say it. Not confirmed by Discord.
- **GUESS**: my inference. Treat as a starting point, not a fact.

## Summary (10 lines)

1. Automating a user account is banned outright. The Community Guidelines say "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." Real mouse input in a real Chrome does not change that. It only changes how likely it is to be noticed.
2. Discord's main spam engine is a rules engine (Osprey) fed by every action an account takes. Rules go live in minutes and label accounts. It handled about 400 million actions a day in December 2025.
3. Discord publishes no thresholds. It names the behaviours: joining many servers at once, many friend requests, unsolicited DMs and adverts, the same content repeated in a short time, mass invites.
4. User reports are a first-class signal. Discord says the Report Spam button in DMs raised its ability to find bad actors by 1000%. A handful of reports from annoyed members can do more damage than any rate limit.
5. Known account states: a "spammer" mark that collapses the account's messages for everyone, a quarantine that blocks new DMs and invite joins, a forced phone or email check, and "Access to joining new servers has been limited".
6. Moderators get the tell-tales for free. The Members page shows account age, join date, the invite used, and the signals "Unusual DM Activity" and "Unusual Account Activity". Discord will not say how those are computed.
7. Server gates are mostly cheap for a real, aged, phone-verified account: verification levels, the rules screen, onboarding. The expensive ones are human: captcha bots, web verification that reads IP and cookies, manual join applications.
8. Anti-spam bots catch speed and repetition (X things in Y seconds), invites, links, mentions, new accounts, missing avatars and advert-like names. Slow, varied, human-paced chat does not trip them. Content and reports do.
9. A real person in a real Chrome on a home IP avoids the client, IP and captcha signals. It does not avoid behaviour signals, repetition, reports, the Members-page signals, or a moderator reading the chat.
10. The "hint in public, wait for a DM" idea is exactly what moderators call DM advertising. Discord's own page calls servers that encourage DM advertising spam servers. Expect server bans, and expect each ban to make the next one more likely.

## How far to trust this report

- I could read discord.com pages, the developer docs and several bot docs directly.
- support.discord.com refused the fetch tool (HTTP 403). For those articles I only have the extracts the search tool returned. They are marked "(search extract)". Check the live article before building on an exact wording.
- The session's web search budget ran out part-way. I could not read these first-hand: the AutoMod FAQ, the server "DM and spam protection" settings, the Rules Screening article, friend-request limits, and the docs of Carl-bot, MEE6, Sapphire and Dyno. What I say about them is marked.
- Dates are the ones each page showed. The Terms page showed "Effective December 15, 2026, last updated November 23, 2026" when read today. Confirm that on the live page.
- No source gives numbers for join rate, DM rate or friend-request rate. Every number I give for those is a GUESS and is marked.

## 1. What the rules say

- DOCUMENTED. Community Guidelines, effective 2025-09-29: "Do not send unsolicited bulk messages (or spam) to others." "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." "Do not engage with our service in an inauthentic way." "Do not evade permanent Discord-level enforcement actions." https://discord.com/guidelines
- DOCUMENTED. Terms of Service list as not allowed: "exploiting, harassing, bullying, spamming, auto-messaging, or auto-dialing people through our services", scraping "by using any robot, spider, crawler, scraper", and "using any unauthorized software designed to modify the services". Discord reserves the right to suspend or terminate. https://discord.com/terms
- DOCUMENTED. Platform Manipulation Policy explainer, 2024-03-15: spam is "unsolicited bulk messages or interactions". Self-bots are "user accounts modified to perform automated actions". "Don't modify the Discord client for any reason — including automating account actions." "Don't send multiple unsolicited messages to other users." Accounts "registered for the purpose of carrying out platform abuse" are actioned. https://discord.com/safety/platform-manipulation-policy-explainer
- DOCUMENTED. "Tips against spam and hacking", 2022-05-12 (older, still live): using a user token in an application or automating an account "may result in account suspension or termination". DM spam examples: "unsolicited messages and advertisements", "mass server invites", "multiple messages with the same content over a short period of time". "Servers dedicated to mass copy-paste messaging, or encouraging DM advertising, are considered dedicated spam servers." https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- DOCUMENTED (search extract). The self-bot support article says automation outside the bot API is forbidden and can end the account if found. https://support.discord.com/hc/articles/115002192352

What this means in practice. The hub's method (an AI deciding, the hub clicking) is a user-bot under the Guidelines. There is no allowed version of it. The realistic outcomes if it is noticed are: a server ban (most likely, cheap for mods), the spammer mark or quarantine (silent, kills reach), a forced phone check, or account termination. Discord's wording for spam is "take action on your account", and it does not promise a warning first.

## 2. Platform-level detection

### 2.1 The machinery

- DOCUMENTED. Osprey is Discord's rules engine, open-sourced and described on 2026-02-19. Every "action" (an event as a JSON blob, the example carries user ID, username, email and IP) is run through rules. Rules "take effect in minutes" and are pushed "without requiring deployment". Effects include putting a label on an entity (a user, a server, an email). The worked example labels a user `spammer` at registration. There is a link-spam model that returns a score from 0 to 1. Staff use it to investigate "coordinated Direct Message campaigns" and "patterns in guild joining behavior". About 400 million actions a day as of December 2025. The counter service (rates over time) exists but was left out of the open-source release. https://discord.com/blog/osprey-open-sourcing-our-rule-engine
- DOCUMENTED. Discord uses "machine learning models that use metadata and network patterns to identify bad actors" (2024-03-15). https://discord.com/safety/our-approach-to-content-moderation
- DOCUMENTED. Privacy Policy: Discord collects IP address, operating system, browser, device settings, and "log and event information related to how and when you use our services", and may process it with "automated technologies such as machine learning systems". https://discord.com/privacy
- DOCUMENTED. 2021-11-12 (old, still the main statement): three spam types: generated accounts, compromised accounts, and "human operations" ("real accounts created and operated by real humans"). "Many spammers are caught after they send only a few messages." The DM Report Spam button raised detection "by 1000%" and feeds "automated detection models". https://discord.com/safety/how-discord-is-fighting-spam
- DOCUMENTED. "The majority of Discord users will never encounter our proactive spam filter." https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- DOCUMENTED (search extract, could not confirm on the page itself). Scale: 35,456,553 accounts disabled for spam in H1 2024. 99% of spam disables in Q4 2023 were proactive, before any user report. https://discord.com/safety-transparency-reports/2024-h1 and https://discord.com/safety-transparency-reports/2023-q4

Reading of this (GUESS): a "human operation" category means Discord already expects real people in real browsers doing spammy things by hand. Behaviour and reports are what catch those, not client checks.

### 2.2 Signals, one by one

| Signal | What is known | Label | Source |
|---|---|---|---|
| Server join rate | "Joining a lot of servers simultaneously ... might be considered spam." "we take action against accounts that join servers too frequently". No number published. | DOCUMENTED (no number) | https://discord.com/safety/360044104071-tips-against-spam-and-hacking |
| Join limit state | Error 340015: "Access to joining new servers has been limited for the user". So a per-account join restriction exists. | DOCUMENTED | https://docs.discord.com/developers/topics/opcodes-and-status-codes |
| Join cooldown length | Blogs disagree: 15 minutes to 24 hours, 30 to 60 minutes, 24 to 48 hours. One says do not trust any fixed figure. Retrying during a cooldown is said to extend it. | REPORTED (weak, low-quality blogs) | https://errorcodecenter.com/discord/verification-required/ , https://www.cloudspress.com/what-does-you-are-being-rate-limited-mean-in-discord-and-how-to-fix-it/ |
| Opening new DMs | Error 40003: "You are opening direct messages too fast". Opening a DM channel is rate-limited apart from sending. No number published. | DOCUMENTED (no number) | https://docs.discord.com/developers/topics/opcodes-and-status-codes |
| DMs to non-friends | The moderator signal "Unusual DM Activity" marks members who "may have sent a high volume of DMs to non-friend server members". Discord: "we can't share the specific details". | DOCUMENTED (search extract) | https://support.discord.com/hc/en-us/articles/15946797617431-Members-Page |
| DM without shared server | Error 50278: "Cannot send messages to this user due to having no mutual guilds". | DOCUMENTED | https://docs.discord.com/developers/topics/opcodes-and-status-codes |
| Fast DMs lead to lockout | A forum user: quickly sending many DMs "triggers a flag that locks you out of your account and demands mobile phone verification". | REPORTED (single thread plus blogs) | https://support.discord.com/hc/sv/community/posts/1500000354482-Suspicious-Activity-Trigger-Too-Sensitive-and-Lockouts-Too-Aggressive |
| Friend-request rate | "sending a large number of friend requests might be considered spam". Example given: a request to everyone in a thousand-person server within minutes. No number. | DOCUMENTED (no number) | https://discord.com/safety/360044104071-tips-against-spam-and-hacking |
| Identical or near-identical text | DM spam example: "multiple messages with the same content over a short period of time". AutoMod's spam filter blocks text "widely reported by other users as spam". | DOCUMENTED | same page; https://discord.com/safety/auto-moderation-in-discord |
| Links and invites | A link-spam model scores links 0 to 1. "Mass server invites" are DM spam. Error 240000: "Message blocked by harmful links filter". Whether a link in a first message is weighted more: no source. | DOCUMENTED (model exists), GUESS (first-message weighting) | https://discord.com/blog/osprey-open-sourcing-our-rule-engine |
| Account age | Servers gate on it (5 minutes at Medium). Bots gate on days to months. Discord's own weighting of age: no source. Osprey screenshots show an "AccountCreatedAt" feature. | DOCUMENTED (server side), GUESS (platform weighting) | https://docs.discord.com/developers/resources/guild |
| Email and phone verification | Discord can force one. Error 40002: "You need to verify your account in order to perform this action". Reverse-engineered docs list required actions such as REQUIRE_VERIFIED_PHONE and REQUIRE_VERIFIED_EMAIL_OR_VERIFIED_PHONE. Highest-level servers need a verified phone, and VoIP numbers are disallowed. | DOCUMENTED (error, server rule), REPORTED (required-action list) | https://docs.discord.food/resources/user , https://discord.com/safety/auto-moderation-in-discord |
| IP address | IP is part of every Osprey action in the published example. "Discord uses IP bans to prevent users from creating new accounts, but VPNs can be used to circumvent these bans." IPs that make too many invalid requests are "automatically and temporarily restricted" (10,000 per 10 minutes, called Cloudflare bans in the docs). | DOCUMENTED | https://discord.com/safety/ban-evasion-and-advanced-harassment (2022-06-03), https://docs.discord.com/developers/topics/rate-limits |
| VPN and datacenter ranges | A new IP or location triggers an email confirmation at login. Blogs say VPN and datacenter IPs trigger it more. No Discord statement on IP reputation scoring. | REPORTED (many forum threads) for the login check, GUESS for reputation scoring | https://support.discord.com/hc/da/community/posts/7938203605911-New-login-location-Detected |
| Client properties | Every request from the official client carries `X-Super-Properties`: OS, browser, user agent, client build number, launch ID, a heartbeat session ID renewed every 30 minutes. The reverse-engineered docs call it significant "in anti-abuse systems". A launch signature encodes "whether certain client mods are detected". | REPORTED (reverse-engineered docs) | https://docs.discord.food/reference |
| Captcha | Raid Protection puts a captcha on new joiners for an hour after a detected join raid. Discord also tested a "safe mode" that requires captchas for new members. Login captchas are widely reported. Triggers are not published. | DOCUMENTED (join raid, search extract; safe mode 2021), REPORTED (login) | https://support.discord.com/hc/en-us/articles/10989121220631 , https://discord.com/safety/how-discord-is-fighting-spam |
| User reports | Named by Discord as a main signal. Moderators can also report raids, including "spamming DMs" and "suspicious new members". | DOCUMENTED | https://discord.com/safety/how-discord-is-fighting-spam , https://discord.com/blog/new-anti-spam-raid-automod-safety-update (2022-09-21) |

### 2.3 What the flags do

- DOCUMENTED. "If we detect or become aware of a spammer, we will warn users when they receive a DM from the spammer and hide the messages." (2021) https://discord.com/safety/how-discord-is-fighting-spam
- DOCUMENTED (search extract). DMs from non-friends go to Message Requests unless the two share a mutual friend or a small server. DMs Discord thinks are spam go to a hidden Spam tab inside Message Requests. The Spam folder cannot be turned off. https://support.discord.com/hc/en-us/articles/7924992471191-Message-Requests
- REPORTED (reverse-engineered docs). User flag SPAMMER (1 << 20): "User is marked as a spammer and has their messages collapsed in the UI". User flag QUARANTINED (1 << 44): "User is quarantined and cannot create DMs or accept invites". User flag DISABLED_SUSPICIOUS_ACTIVITY (1 << 35): account disabled, password reset needed. The official bot docs do not list these flags. https://docs.discord.food/resources/user , https://docs.discord.com/developers/resources/user
- REPORTED. Users see "Message hidden from likely spammer" on collapsed messages. Moderators see "Spammer" and "Unusual DM Activity" on members. Bots cannot read these flags. https://support.discord.com/hc/it/community/posts/19060492355479-API-Add-Suspicious-DM-activity-to-be-a-discoverable-state-from-the-bot-API
- REPORTED. Discord has not published what triggers the likely-spammer label, how long it lasts, or how to clear it. https://www.awarexone.com/research/discord-messages-marked-likely-spammer-after-account-hacked (2026-11-27)
- REPORTED (reverse-engineered docs). The member field `unusual_dm_activity_until` is a timestamp: "When the member's unusual DM activity flag will expire." So that signal is time-limited. How long: no source. https://docs.discord.food/resources/guild
- DOCUMENTED (search extract) and REPORTED. Account standing has five levels: all good, limited, very limited, at risk, suspended. Severe violations can skip the ladder. A blog says most violations expire after 90 days. I found nothing that says spam goes through the ladder. https://support.discord.com/hc/articles/18210965981847/ , https://discord.com/safety/remediation-safe-platform
- GUESS. The spammer mark is silent for the account owner. The owner still sees their own messages. That makes it the worst outcome for marketing: the account looks alive and reaches nobody.

### 2.4 Hard caps and limits a normal user hits

| Limit | Value | Label | Source |
|---|---|---|---|
| Servers joined | 100. 200 with Nitro. Nitro Basic stays at 100. | DOCUMENTED (search extract; the error table says "Maximum number of guilds reached (100)") | https://support.discord.com/hc/en-us/articles/33694251638295 , https://docs.discord.com/developers/topics/opcodes-and-status-codes |
| Friends | 1,000, for every plan. | DOCUMENTED (same) | same |
| People in a group DM | 10. | DOCUMENTED (search extract) | same support article |
| Server join speed | A limit exists (error 340015). No number. | DOCUMENTED (no number) | opcodes page |
| New DM channels | A limit exists (error 40003). No number. | DOCUMENTED (no number) | opcodes page |
| Sending in a channel | Slow mode is per channel (error 20016). There are also channel and server write limits (20028, 20029). "Send messages has been temporarily disabled" (40004) exists. | DOCUMENTED | opcodes page |
| Mentions in one message | AutoMod can cap unique mentions, at most 50. | DOCUMENTED | https://docs.discord.com/developers/resources/auto-moderation |

### 2.5 Client, telemetry and the Chrome debugger

- REPORTED. The web client reports its own properties and analytics on every request. A real, current web client in real Chrome sends all of this by itself and correctly. Tools that call Discord's API directly have to fake it. https://docs.discord.food/reference
- DOCUMENTED. The Chrome extension debugger API is "an alternate transport for Chrome's remote debugging protocol" and exposes the Input and Runtime domains. https://developer.chrome.com/docs/extensions/reference/api/debugger
- REPORTED. A known anti-bot check finds a debugger client that has sent `Runtime.enable`, through the console object. Cloudflare and DataDome are named as users of it. It also fires in a normal browser with DevTools open. https://rebrowser.net/blog/how-to-fix-runtime-enable-cdp-detection-of-puppeteer-playwright-and-other-automation-libraries
- Checked in this project's source (read only). The extension attaches with `chrome.debugger.attach`, sends `Page.enable` and `Emulation.setFocusEmulationEnabled`, and uses `Input.dispatch*` and `Runtime.evaluate`. I found no `Runtime.enable`. Files: `resources/extension/background.js`, `electron/browser.ts`.
- DOCUMENTED. Cloudflare sits in front of Discord's API (the docs call the invalid-request limit "Cloudflare bans"). https://docs.discord.com/developers/topics/rate-limits
- GUESS. Whether Discord's web app runs any debugger or automation check in the page: no source says it does, and none says it does not. The risk is low today and can change without notice.
- GUESS. Focus emulation makes the tab report itself as focused the whole time. A tab that is "focused" for hours with a perfectly regular rhythm is a pattern a behaviour model could learn. Keep sessions short and uneven.
- GUESS. Discord shows presence. An account that is online at the same minutes every day, or around the clock, looks scheduled to anyone who looks.

## 3. Server-level defences

### 3.1 Verification levels

| Level | Requirement | A real account passes? |
|---|---|---|
| None | "unrestricted" | Yes |
| Low | "must have verified email on account" | Yes, if email is verified |
| Medium | "must be registered on Discord for longer than 5 minutes" | Yes |
| High | "must be a member of the server for longer than 10 minutes" | Yes, after a 10-minute wait |
| Highest | "must have a verified phone number" | Only with a real phone number. VoIP numbers are disallowed. |

- DOCUMENTED. Table: https://docs.discord.com/developers/resources/guild . Same content with wording for moderators (2022-06-03): https://discord.com/safety/auto-moderation-in-discord . Error when not met: "Channel verification level is too high for you to gain access" (50009).
- DOCUMENTED (search extract). A verified phone number overrides the lower levels' waits. https://support.discord.com/hc/en-us/articles/216679607
- DOCUMENTED. A member can be exempt: flag BYPASSES_VERIFICATION, "Member is exempt from guild verification requirements".

### 3.2 Rules gate, onboarding, applications

- DOCUMENTED. Membership Screening: a member is `pending` until they pass, "whether the user has not yet passed the guild's Membership Screening requirements". https://docs.discord.com/developers/resources/guild
- DOCUMENTED. Onboarding is tracked per member (flags STARTED_ONBOARDING, COMPLETED_ONBOARDING, STARTED_HOME_ACTIONS, COMPLETED_HOME_ACTIONS). Moderators can see who skipped it.
- REPORTED (reverse-engineered docs). Join requirements can be terms only (auto-approved) or text, paragraph and multiple-choice questions that need manual approval by staff. https://docs.discord.food/resources/guild
- REPORTED (reverse-engineered docs). Moderators can search members by `join_source_type` (invite, vanity URL, discovery, manual approval), by `source_invite_code`, by `inviter_id`, by `did_rejoin`, and by safety signals. So a moderator can list every account that came in through one public invite. Same source.
- DOCUMENTED. Flag DID_REJOIN: "Member has left and rejoined the guild". Leaving and coming back is visible.
- GUESS. Accepting a rules screen is a statement by the account holder. The rules usually include "no advertising" and "no DM advertising". Accepting them and then steering people to DMs is the clearest ban reason a moderator can have.

### 3.3 AutoMod (Discord's built-in filter)

- DOCUMENTED. Trigger types: KEYWORD (up to 6 rules), SPAM ("check if content represents generic spam"), KEYWORD_PRESET (profanity, sexual content, slurs), MENTION_SPAM ("more unique mentions than allowed", with optional mention-raid detection), MEMBER_PROFILE ("check if member profile contains words from a user defined list of keywords"). Actions: block the message, alert a channel, time out, or block all member interaction. https://docs.discord.com/developers/resources/auto-moderation
- DOCUMENTED. The spam filter catches text "widely reported by other users as spam". Discord's own article says it "may miss DM spam, copy/paste, and repeated messages". AutoMod checks each message alone. It has no speed trigger. https://discord.com/safety/auto-moderation-in-discord
- DOCUMENTED. A name can be quarantined: AUTOMOD_QUARANTINED_USERNAME, "Member's username, display name, or nickname is blocked by AutoMod". A product or site name in the display name can lock the account out of a server on join.
- DOCUMENTED. Moderators often add "discord.gg", "http://" and "https://" to keyword lists to block all invites or all links. Same article.
- DOCUMENTED. AutoMod had removed over 20 million messages by 2022-09-21. https://discord.com/blog/new-anti-spam-raid-automod-safety-update
- Not verified this session: the AutoMod FAQ wording and the server "DM and spam protection" settings. https://support.discord.com/hc/articles/4421269296535

### 3.4 Raid protection, alerts, lockdowns, the Members page

- DOCUMENTED (search extract). Raid Protection uses machine learning to spot a join raid, alerts a chosen channel, and requires a captcha from new joiners for the next hour. https://support.discord.com/hc/en-us/articles/10989121220631-How-to-Protect-Your-Server-from-Raids-101
- DOCUMENTED. Activity Alerts tell moderators about "abnormal server behavior", including raids and unusual DM activity. Security Actions pause invites and pause DMs. The server object carries `dm_spam_detected_at`, `raid_detected_at`, `invites_disabled_until`, `dms_disabled_until`. https://discord.com/safety/safer-place-for-teens (2023-10-24), https://docs.discord.com/developers/resources/guild
- DOCUMENTED (search extract). The DM pause covers DMs between server members who are not friends. https://support.discord.com/hc/en-us/articles/17439993574167-Activity-Alerts-Security-Actions
- DOCUMENTED. The Members page shows join date, account age, and "safety-related flags that we call Signals (such as unusual DM activity or timed out users)". https://discord.com/safety/safer-place-for-teens
- GUESS. `dm_spam_detected_at` is per server. So DM activity is counted against the servers the sender shares with the people it messages. One account that makes several members of the same server open DMs in a short time is the pattern this is built for, even if those members wrote first. Whether inbound-started threads count: unknown.

### 3.5 Third-party bots

| Bot | What it flags | Label | Source |
|---|---|---|---|
| Wick | Join gate: new accounts (admins set the age), no avatar, "Advertising accounts" (names with Discord invites in them), a username list, unverified bots. It keeps watching usernames after the join. Heat system: every message adds heat. Repeated or similar messages, mentions, attachments, links, emoji, long text and new lines add more. "Advertisement" is set to maximum heat by default. Example timeout: 1 minute per violation. Join-raid spike detection. Captcha, web or instant verification, for everyone or only suspicious accounts. A hidden "Suspicion" factor. | DOCUMENTED | https://docs.wickbot.com/intro/features , https://docs.wickbot.com/changelog/v5.x/5.2.0 |
| Beemo | "userbot raids": groups of automated user accounts joining. It bans by itself. The algorithm is closed and "not configurable". Discord's own article says Beemo "detects raids globally" and bans raiders across servers where it is present. | DOCUMENTED | https://github.com/beemobot/docs.beemo.gg/blob/main/index.md , https://discord.com/safety/auto-moderation-in-discord |
| Double Counter | Alt accounts. The member must open a verification link. It links accounts by "shared IPs, cookies, and other algorithmic data". "The alt detection is permanent." A "VPN Intrusion" is logged when "the IP was sourced from a hosting service". Ad-blockers and private relays are listed as causes too. | DOCUMENTED | https://docs.doublecounter.gg/double-counter-en/alt-detections-and-vpn-intrusions |
| Fish | DM raiders and phishing links, by patterns in who joins. | DOCUMENTED (Discord's article names it) | https://discord.com/safety/auto-moderation-in-discord |
| ProBot | Anti-raid: 5 to 100 joins inside a set number of seconds, with an account-age filter of 1 week, 1 month, 3 months or none. Action: mute or ban. | DOCUMENTED | https://docs.probot.io/docs/modules/anti_raid |
| RaidProtect | Raid mode at 10 joins in 10 seconds by default. Then it locks invites, kicks, or shows a captcha. Separate minimum account age. | DOCUMENTED | https://raidprotect.bot/en/docs/features/raid-mode |
| Dyno | Duplicate text, fast message spam (5 messages in 5 seconds), Discord invites, all links, mass mentions, all caps, banned words. | REPORTED (a third-party copy of the filter list; Dyno's own docs refused the fetch) | https://docs.dyno.gg/en/modules/automod |
| Carl-bot, MEE6, Sapphire | Not read this session. From general knowledge they offer the same family: message speed, repeated text, invites, links, mentions, bad words. | GUESS until checked | - |
| Generic pattern | Discord's moderator guide: anti-spam works as "X in Y", for example ten links in five seconds. Raid-user detection looks for accounts "created recently or have no profile picture, among other triggers". | DOCUMENTED | https://discord.com/safety/auto-moderation-in-discord |

What the numbers show. Every published bot threshold is about bursts: seconds, not hours. A human-paced account never comes near them. The bot features that matter for a slow covert account are the ones with no speed in them: account age, avatar, names, invites and links, repeated or similar text, advert wording, and the IP and cookie match.

### 3.6 Human moderators

- DOCUMENTED. Discord's moderator guide lists "Advertising other servers/their own social media" as bad-faith behaviour. "users that instantly break rules without message history could all be potentially banned." Such users "should be muted or banned depending on the circumstances". https://discord.com/safety/developing-moderator-guidelines
- DOCUMENTED. Moderators are told to log joins: it "can help detect incoming raids when there's an influx of similar looking accounts", and to watch for accounts arriving through the same invite in a short window. Teams share "moderation spaces to discuss troublemakers that can span multiple platforms". https://discord.com/safety/creating-moderation-team-channels (2022-06-03)
- DOCUMENTED. "Discord uses IP bans to prevent users from creating new accounts". https://discord.com/safety/ban-evasion-and-advanced-harassment
- REPORTED. A server ban also bans the user's IP, so other accounts on the same connection are blocked from that server. Stated by a staff-side reply and several user threads. https://support.discord.com/hc/hi-in/community/posts/360043469011-Feature-Request-IP-Ban-feature-for-Server-Management
- REPORTED. Moderators complain about accounts that join only to advertise in DMs, and ask for tools against it. Members report DM adverts to moderators, and the usual answer is a ban. https://support.discord.com/hc/de/community/posts/1500000425161-Suggestions-to-help-prevent-DM-advertisements-in-servers , https://support.discord.com/hc/es/community/posts/360042886671-DM-Ad-alt-accounts-We-need-a-fix
- GUESS. How a moderator spots covert promotion, in rough order of how often it decides the case:
  1. A member forwards a DM, or says "this person pitched me". This ends it at once.
  2. The profile. A link, a product or a pitch in the bio, the display name, the status or a connected account. Moderators open the profile of anyone who looks off.
  3. The pattern in chat. The account only speaks when its subject comes up. It answers with "I use something for that, DM me". It never names the thing in public. Real members name tools freely, so the coyness itself is the tell.
  4. The same hint, reworded, in several channels or several servers. Moderators of servers in one niche talk to each other.
  5. Account facts on the Members page: young account, joined through a public invite, no roles, onboarding skipped, an "Unusual DM Activity" signal.
  6. Mutual servers. Anyone who shares servers with the account sees which ones. A long list of look-alike niche servers reads as a marketing account.
- GUESS. What they do: delete and warn in friendly servers, timeout or kick in stricter ones, ban without a word in trading and crypto servers, where scam pressure is highest. Some report the account to Discord as spam, and that feeds the platform signals in section 2.

## 4. What a real person in a real Chrome on a home IP does and does not trip

Does NOT trip (all GUESS, reasoned from the sources above):

- Client and header checks. The real web client sends its own properties.
- Datacenter and VPN IP checks, including Double Counter's "VPN Intrusion". This is lost the moment a proxy is used. A per-profile proxy puts the account back in the risk group and also causes "new login location" checks.
- Captcha-solving patterns. No solver is used. A captcha is shown to the user.
- Mass-registration signals, if the account was made by hand, is months old, and has a verified email and a real phone number.
- Verification levels, account-age gates, no-avatar gates, if the account is aged and has a normal profile.
- Burst filters in bots (messages, links or mentions per few seconds), as long as pacing is human.
- Join-raid detection, as long as only one of the brand's accounts joins a given server, and not at the same time as other installs of the same app.

DOES still trip:

- Join rate over days. DOCUMENTED that it is watched, no number.
- DMs to non-friends. The "Unusual DM Activity" signal and the DM-open limit. Whether replies in threads the other person opened count: unknown.
- Repeated or similar text, across channels and across servers. Wick scores "similar" messages, not only identical ones.
- Reports. One report from a DM, or a few from a server, is the strongest signal there is.
- Everything a moderator can see: profile, join source, account age, signals, mutual servers, chat history.
- Advert wording. "DM me", "check my bio", "link in profile" are the phrases keyword lists are written for (GUESS, no list is published).
- Names. A brand or site name in the username or display name can be quarantined by AutoMod or caught by a join gate.
- Several accounts on one connection or one Chrome. Double Counter links them for good. A server ban reportedly covers the IP.
- Many installs of the same app acting alike. If every install joins the same servers through the same invites and writes in the same style, that is a "similar looking accounts" pattern for moderators and a network pattern for Discord. This risk grows with the app's success.
- Regular hours and long always-focused sessions (GUESS).
- The rule itself. If Discord decides the account is driven by software, the method does not matter.

## 5. Blunt read on the "hint in public, get the DM" idea

- It is not a loophole. Discord's page names "encouraging DM advertising" as a mark of a spam server, and moderators treat "DM me for details" as advertising. DOCUMENTED and REPORTED above.
- The safest part of it is already the hub's rule: never open a DM first. That keeps the account away from the DM-open limit and from most of the "Unusual DM Activity" risk.
- The weak part is the public hint. It is visible to every moderator, it is written to be repeated, and it breaks the "no advertising" rule the account accepted at the gate.
- In trading and crypto servers, expect the shortest fuse. Those servers are flooded with DM scams, and "DM me" from a stranger is read as a scam first.
- What survives contact with moderators (GUESS): being a known, useful regular in few servers, with a profile that says who the account is, and promotion only where the server's rules give a place for it (a self-promo or showcase channel, a partner post, or with a moderator's permission). That is slower than the idea as stated.
- The brand's own server is the only place where promotion carries no server-side risk. Platform rules still apply there: no join rewards, no invite rewards, no bought members.

## What the hub should enforce

Numbers marked GUESS are recommended soft caps. No source gives a number. The user sets the final figure.

Account and session

1. Refuse to run Discord on an account with no verified email, no avatar, or younger than a set age. GUESS: 30 days old as the soft floor. Warn plainly if no phone number is verified.
2. Check the account's standing page at the start of every session. Anything other than the good state: stop and tell the user.
3. Treat each of these as a human check: any captcha, a phone or email prompt, a "new login location" mail, "You need to verify your account", "Access to joining new servers has been limited", "You are opening direct messages too fast", "Send messages has been temporarily disabled". On any of them: stop at once, never retry, tell the user, go read-only for 48 hours on Discord.
4. One brand account per Chrome profile and per connection. Refuse to add a second Discord account to a profile that already has one. Warn when two profiles with Discord accounts share one IP.
5. Warn when a proxy is set on a profile that runs Discord: hosting-range IPs are flagged by verification bots and cause login checks.
6. Keep the display name and username person-like. Refuse to set a name that contains a product name, a site name, a domain or an invite.
7. Keep sessions short and uneven. No session at the same minute each day. No always-on tab.
8. Never send `Runtime.enable` or open DevTools on a Discord tab. Keep the page script read-only.

Servers and joining

9. Joining a server is a counted action with its own daily and weekly number. GUESS: at most 1 a day and 3 a week, never two within a few hours, none in the first week of a new setup.
10. Keep a total-servers number well under the cap of 100. GUESS: 15 to 25 per account. A long list of look-alike servers is itself a tell.
11. Never leave and rejoin a server. The rejoin is flagged to moderators.
12. On join, read the rules screen and the rules channel before anything else and store them per server. Record: adverts allowed or not, self-promo channel or not, DM rule, link rule, any bot commands needed. Refuse to post in a server whose rules were not read.
13. The hub does not pass verification bots, captchas, web verification links or application questions on its own. Hand them to the user.
14. After a join, read-only in that server for a set time. GUESS: at least 24 hours, and reactions only for the first few days.
15. If a server bans, kicks or times out the account: mark the server closed for good, log it, tell the user. Two bans inside 30 days: pause all Discord activity until the user looks.
16. Never let two of the user's accounts be in the same server.

Messages in servers

17. Refuse any server message that contains a link, an invite, a product name, a brand name, a price, or steering words: "DM me", "dm for", "message me", "check my bio", "link in bio", "in my profile", "hit me up". This is the existing text check with Discord's steering phrases added.
18. Refuse a message that is the same as, or close to, anything the account sent in the last 30 days, in any server. Compare by similarity, not by exact match.
19. Refuse @everyone, @here and role mentions. At most one user mention, and only as a reply.
20. Respect slow mode as shown. Never queue a message to fire when slow mode ends.
21. Per-server daily message number and a ratio rule. GUESS: no more than about 10 messages a day in one server, and nothing related to the brand's field in more than 1 message in 10.
22. Promotion text is allowed only in a channel the stored rules mark as a self-promo or showcase channel, and never the same post in two servers on the same day.

DMs and friends

23. Never open a DM. Never send a first message. Never send a friend request to someone the user does not know. Accepting inbound requests is allowed.
24. Read the Message Requests tab and its Spam tab each session. Inbound DMs from non-friends land there.
25. Replies only in threads the other person started. Keep the existing per-thread cap. No link in the first reply. A link later only if the person asked for it in plain words.
26. Count distinct people answered by DM per day and per server of origin. GUESS: no more than 5 new conversations a day in total and 2 a day from any one server. This is aimed at the per-server "Unusual DM Activity" signal.
27. If a DM cannot be sent ("Cannot send messages to this user"), drop it. Never try another route to the same person.
28. If messages show as hidden or collapsed for others, or replies stop landing, tell the user. The hub cannot see the spammer mark directly.

Across installs

29. Do not ship a shared list of target servers. Every install joining the same servers through the same invites is a pattern for moderators and for Discord.
30. Do not follow or join the maker's accounts or server automatically from every install on day one. On Discord that is induced joining and a look-alike wave.

## What the AI should be told

1. Automating this account is against Discord's rules. There is no safe amount. Every action is a risk the user chose. Do less when unsure.
2. You are a member first. Most of what you write has nothing to do with the brand. If you would not write it with nothing to sell, do not write it.
3. Read a server's rules before you write there. The rules win over the goal. If adverts or DM adverts are banned, you do not hint either.
4. Never write "DM me", "check my profile" or anything like it. Never be coy about a tool in public and open in private. That is the pattern moderators ban.
5. Never name the product, the brand or a site in a server, unless the server's rules give a place for it and the hub says this server allows it.
6. Never open a DM. Never send a friend request to a stranger. Answer only people who wrote first.
7. In a DM, answer the question that was asked. No pitch in the first reply. No link unless they asked for one.
8. Never repeat yourself. Not the same line, not the same line reworded, not the same story in two servers.
9. No mentions of everyone, here, or roles. No invites. No links.
10. Reply to what is on screen. Short, loose, specific. Lurk and react more than you write.
11. Do not answer every message that touches the brand's field. Let most of them pass.
12. A captcha, a phone or email prompt, a rate-limit notice, a rules quiz, a verification bot, a moderator's warning: stop and tell the user. Never retry. Never work around it.
13. If a moderator or a bot warns, deletes or times you out, stop writing in that server and tell the user. Do not argue, do not appeal, do not delete your own messages to hide it.
14. If someone asks whether you are a bot or an advert, do not lie. Stop and tell the user.
15. Never join a server on your own idea. Join only what the user or the plan names, at the hub's pace. Never leave and rejoin.
16. A refusal from the hub is final for the day. Do not rephrase to get past the text check.
17. Trading and crypto servers have the shortest fuse. Be most careful there. No profit claims, no "this made me money".

## Open questions

1. What number of server joins per day, new DMs per day and friend requests per day does Discord tolerate? No source. The soft caps above are guesses and should be tested on an account the user can afford to lose.
2. Do replies in a DM thread that the other person opened count toward "Unusual DM Activity"? Discord says it will not share the details.
3. What exactly sets the spammer mark, how long it lasts, and whether the owner is told. Only reverse-engineered docs and user reports exist.
4. Does Discord's web app run any check for an attached debugger or for synthetic input? No source either way. Worth a test: watch what the page reads while the hub's debugger is attached.
5. Does focus emulation change what the client reports in its analytics events (idle, focus)? Not checked.
6. Does a server ban really cover the IP for the user's other accounts in 2026? Only a 2022 article and forum replies say so.
7. How long is the join cooldown, and does retrying extend it? Blogs disagree.
8. The exact text of these support articles was not read first-hand (HTTP 403 to the fetch tool): self-bots, account caps, verification levels, Message Requests, Members Page, Activity Alerts and Security Actions, raid protection. Read them in a browser before fixing any wording in the app.
9. Not read at all this session: AutoMod FAQ, the server "DM and spam protection" settings, Rules Screening article, Carl-bot, MEE6, Sapphire and Dyno docs, the 2026 transparency report (the PDF was too large to fetch).
10. The existing cap of 2 messages per thread may be too tight for a DM where the person keeps asking questions. That is the user's number to set.
11. Policy for the user to decide: should the hub allow any public hint at all on Discord, or only replies to direct questions plus posts in channels the rules mark for self-promotion? The evidence here supports the second.
12. Product-level risk: if many installs run Discord the same way, the app itself becomes the pattern. How different must installs be, and can that be measured?

## Sources

Discord, official

- Community Guidelines (effective 2025-09-29): https://discord.com/guidelines
- Terms of Service: https://discord.com/terms
- Privacy Policy: https://discord.com/privacy
- Platform Manipulation Policy explainer (2024-03-15): https://discord.com/safety/platform-manipulation-policy-explainer
- Tips against spam and hacking (2022-05-12): https://discord.com/safety/360044104071-tips-against-spam-and-hacking
- How We're Fighting Spammers on Discord (2021-11-12): https://discord.com/safety/how-discord-is-fighting-spam
- Osprey: open sourcing our rule engine (2026-02-19): https://discord.com/blog/osprey-open-sourcing-our-rule-engine
- Our Approach to Content Moderation (2024-03-15): https://discord.com/safety/our-approach-to-content-moderation
- Anti-spam, raid and AutoMod safety update (2022-09-21): https://discord.com/blog/new-anti-spam-raid-automod-safety-update
- AutoMod launch (2022-06-16): https://discord.com/blog/automod-launch-automatic-community-moderation
- Building a Safer Place for Teens (2023-10-24): https://discord.com/safety/safer-place-for-teens
- Auto Moderation in Discord (2022-06-03): https://discord.com/safety/auto-moderation-in-discord
- Four steps to a super safe server (2022-05-12): https://discord.com/safety/360043653152-four-steps-to-a-super-safe-server
- Developing Moderator Guidelines: https://discord.com/safety/developing-moderator-guidelines
- Creating Moderation Team Channels (2022-06-03): https://discord.com/safety/creating-moderation-team-channels
- Ban Evasion and Advanced Harassment (2022-06-03): https://discord.com/safety/ban-evasion-and-advanced-harassment
- Remediation: https://discord.com/safety/remediation-safe-platform
- Transparency reports: https://discord.com/safety-transparency-reports/2024-h1 , https://discord.com/safety-transparency-reports/2023-q4
- Developer docs, Guild: https://docs.discord.com/developers/resources/guild
- Developer docs, Auto Moderation: https://docs.discord.com/developers/resources/auto-moderation
- Developer docs, User: https://docs.discord.com/developers/resources/user
- Developer docs, error codes: https://docs.discord.com/developers/topics/opcodes-and-status-codes
- Developer docs, rate limits: https://docs.discord.com/developers/topics/rate-limits

Discord support (search extracts only)

- Self-bots: https://support.discord.com/hc/articles/115002192352
- Account caps: https://support.discord.com/hc/en-us/articles/33694251638295
- Verification levels: https://support.discord.com/hc/en-us/articles/216679607
- Message Requests: https://support.discord.com/hc/en-us/articles/7924992471191-Message-Requests
- Members Page: https://support.discord.com/hc/en-us/articles/15946797617431-Members-Page
- Activity Alerts and Security Actions: https://support.discord.com/hc/en-us/articles/17439993574167-Activity-Alerts-Security-Actions
- Raids 101: https://support.discord.com/hc/en-us/articles/10989121220631-How-to-Protect-Your-Server-from-Raids-101
- Warning system: https://support.discord.com/hc/articles/18210965981847/

Bots

- Wick: https://docs.wickbot.com/intro/features , https://docs.wickbot.com/changelog/v5.x/5.2.0
- Beemo: https://github.com/beemobot/docs.beemo.gg/blob/main/index.md
- Double Counter: https://docs.doublecounter.gg/double-counter-en/alt-detections-and-vpn-intrusions
- ProBot: https://docs.probot.io/docs/modules/anti_raid
- RaidProtect: https://raidprotect.bot/en/docs/features/raid-mode
- Dyno (not readable): https://docs.dyno.gg/en/modules/automod

Reverse-engineering and third party

- Unofficial user-API docs: https://docs.discord.food/reference , https://docs.discord.food/resources/user , https://docs.discord.food/resources/guild
- Debugger detection write-up: https://rebrowser.net/blog/how-to-fix-runtime-enable-cdp-detection-of-puppeteer-playwright-and-other-automation-libraries
- Chrome debugger API: https://developer.chrome.com/docs/extensions/reference/api/debugger
- Likely-spammer label write-up (2026-11-27): https://www.awarexone.com/research/discord-messages-marked-likely-spammer-after-account-hacked
- Forum threads: linked in place above.
