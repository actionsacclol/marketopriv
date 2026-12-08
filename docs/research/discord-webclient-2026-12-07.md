# Discord web client in Chrome: research report (2026-12-07)

Raw report from the research swarm, kept as written (model output with sources; check claims before quoting them). Topic: everything needed to drive discord.com in a normal Chrome tab with real mouse and keyboard input and a page script that only reads the DOM.

## Summary (10 lines)

1. Automating a normal user account is forbidden by Discord in plain words: "Do not use self-bots or user-bots. Each account must be associated with a human, not a bot." Real mouse and keyboard input in the user's own Chrome does not make it allowed. It only makes it harder to see. If it is seen, the usual result is the account being disabled, and spam flags cannot be appealed in the app.
2. The web client is one React app at discord.com. The useful URLs are few and stable: `/channels/@me`, `/channels/@me/<dm>`, `/channels/<server>/<channel>`, `/channels/<server>/<channel>/<message>`, `/invite/<code>`, `/login`, `/register`, `/servers/<slug>`.
3. The sign-in token sits in localStorage under the key `token`. The hub must never read localStorage, cookies or network headers on discord.com. Signed-in or not can be told from the URL and the DOM alone.
4. Class names carry a build hash and change with every build. The stable hooks are ids and data attributes: `[data-list-id="chat-messages"]`, `id="message-content-<messageId>"`, `[data-list-item-id^="guildsnav___"]`, `[role="article"]`, `[data-tab-id]`. Several other hooks in this report are from memory and must be checked live before building on them.
5. The message box is a Slate editor (`role="textbox"`, `data-slate-editor`). It only reacts to real `beforeinput` events, so text must be typed key by key. Setting the text from script does nothing. Official limit: 2000 characters.
6. Joining has gates the hub must recognise and wait out, not push through: hCaptcha, rules screening (`pending` member), onboarding questions, and the server's verification level (5 minutes registered, 10 minutes a member, verified phone).
7. Discord's own error list shows the walls an account hits: "You are opening direct messages too fast", "Access to joining new servers has been limited for the user", "You need to verify your account in order to perform this action", "Send messages has been temporarily disabled".
8. The client reports a lot about itself with every request: focus state (`client_app_state`), a launch id, an analytics heartbeat id, and a flag for client mods. It also sends analytics ("science") events and a typing event while a person types. The hub should keep those signals consistent: tab focused, typing at human speed, no page changes, no injected scripts in the page's own world.
9. Input sent through CDP is marked trusted (`isTrusted` true). Known tells are elsewhere: an enabled CDP Runtime domain, clicks with no pointer path, and an older Chrome bug where screen and page coordinates were equal. No source says whether Discord checks any of these.
10. Limits of this report: Discord's support site refused my fetch tool (HTTP 403) and the session's web search budget ran out part-way. Support articles are quoted from search summaries only. Everything marked "recalled" needs a live read-only DOM check in the test copy before any code depends on it.

## How statements are labelled

- **DOCUMENTED**: Discord's own pages, or the tool's own docs or source code, say it. I opened the page unless noted.
- **REPORTED**: several independent users, or the community-run unofficial API docs (docs.discord.food), or a third party say it. Not Discord's word.
- **GUESS**: my inference. **GUESS (recalled)** means it is from my own knowledge of the client and no page I opened this session supports it. Treat it as unverified.

Where a page showed a date, it is given. Sources older than 2025 are marked (older).

---

## 1. What the rules say about driving a user account

- **DOCUMENTED.** Community Guidelines, effective 2025-09-29, item 14: "Do not use self-bots or user-bots." "Each account must be associated with a human, not a bot." Item 13: "Do not send unsolicited bulk messages (or spam) to others." Item 15: "Do not engage with our service in an inauthentic way." https://discord.com/guidelines
- **DOCUMENTED.** Platform Manipulation Policy Explainer, dated 2024-03-15 (older, still the live version): spam can come from "user accounts modified to perform automated actions (self-bots)". "Don't modify the Discord client for any reason", "including automating account actions or altering the appearance or layout of Discord". "Don't send multiple unsolicited messages to other users". https://discord.com/safety/platform-manipulation-policy-explainer
- **DOCUMENTED.** Terms of Service, last updated 2026-11-23, effective 2026-12-15. Restrictions include "exploiting, harassing, bullying, spamming, auto-messaging, or auto-dialing people through our services", "scraping our services without our written consent, including by using any robot, spider, crawler, scraper", and "using any unauthorized software designed to modify the services". Discord reserves "the right to suspend or terminate your account". https://discord.com/terms
- **DOCUMENTED (search summary; the page itself returned 403 to my tool).** Support article "Automated user accounts (self-bots)": "Automating normal user accounts (generally called "self-bots") outside of the OAuth2/bot API is forbidden, and can result in an account termination if found." https://support.discord.com/hc/en-us/articles/115002192352
- **What that means in practice.** The rule is about who acts, not about how the input arrives. An AI choosing what to click and type on a user account is a user-bot under item 14, even with real input events in a real Chrome. There is no allowed tier of it. The honest framing for the owner: this feature runs against Discord's terms on every account that uses it, and the measures below reduce the chance of being noticed, they do not make it permitted.
- **REPORTED (unofficial docs).** Discord's account-standing data has five states: ALL_GOOD, LIMITED, VERY_LIMITED, AT_RISK, SUSPENDED. Actions include warning, "User must verify their account", "User has limited access to features", temporary ban and permanent ban. "Spam and COPPA classifications can't be appealed in-app." Servers have their own classifications too. https://docs.discord.food/resources/safety-hub
- **DOCUMENTED.** The allowed way to automate on Discord is a bot application, not a user account. For the brand's own server (welcome messages, roles, announcements) that route is inside the rules. The developer docs warn bots too: "You should not use this endpoint to DM everyone in a server about something." https://docs.discord.com/developers/resources/user.md

## 2. URL scheme

| URL | What it is | Label and source |
|---|---|---|
| `https://discord.com/app` | Entry point of the web client | DOCUMENTED (tool source): the Undiscord userscript matches `https://*.discord.com/app` and `https://*.discord.com/channels/*`. https://raw.githubusercontent.com/victornpb/undiscord/master/deleteDiscordMessages.user.js |
| `/channels/@me` | Home: friends and the DM list | DOCUMENTED (tool source): same script parses `location.href.match(/channels\/([\w@]+)\/(\d+)/)`, where the first group is the server id or `@me`. |
| `/channels/@me/<dmChannelId>` | One DM or group DM | REPORTED: discord.js formatter builds `https://discord.com/channels/@me/<channel>/<message>` for DMs. https://discord.js.org/docs/packages/formatters/main/messageLink:Function |
| `/channels/<serverId>/<channelId>` | A channel. Threads and forum posts are channels too, with their own id | DOCUMENTED: threads are channel types 10, 11, 12; a forum is a "Channel that can only contain threads". https://docs.discord.com/developers/resources/channel.md |
| `/channels/<serverId>/<channelId>/<messageId>` | Message link ("Copy Message Link"). Opening it jumps to that message | REPORTED (discord.js formatter, several guides). Discord's developer docs do not define this URL shape. |
| `/invite/<code>` and `https://discord.gg/<code>` | Invite page. discord.gg forwards to discord.com/invite | GUESS (recalled) for the exact forwarding. Invite types are server, group DM and friend. REPORTED: https://docs.discord.food/resources/invite |
| `/login`, `/register` | Sign-in and sign-up pages | GUESS (recalled). The login flow itself is REPORTED at https://docs.discord.food/authentication |
| `https://discord.com/servers` and `/servers/<slug>` | Public Server Discovery site | REPORTED: "A guild's discovery page is at https://discord.com/servers/ followed by its slug." https://docs.discord.food/resources/discovery |
| In-app Discover page | Reached from the compass button in the server list | DOCUMENTED (tool source, older label): a CSS gist last active 2026-11-08 targets `[aria-label="Explore Discoverable Servers"]`. The in-app path is GUESS (recalled): `/discovery/servers`. https://gist.github.com/Katzenwerfer/e9cc02cf5743c879cd431e3839947665 |
| `/store`, `/shop` | Nitro and Shop entries at the top of the DM list | DOCUMENTED (tool source): same gist targets `[role="listitem"]:has([href="/store"])` and `[href="/shop"]`. |
| `/channels/<serverId>/...` server tabs | "Channels & Roles" (onboarding answers), "Browse Channels", "Server Guide" | DOCUMENTED that the tabs exist (`<id:customize>`, `<id:browse>`, `<id:guide>`). Their URL paths are GUESS (recalled). https://docs.discord.com/developers/reference.md |

Other facts about ids:

- **DOCUMENTED.** Every id is a snowflake. Its creation time is `(snowflake >> 22) + 1420070400000` milliseconds. The hub can read the age of a message, a server or an account from the id in a URL or DOM id with no API call. https://docs.discord.com/developers/reference.md
- **GUESS.** Only drive `discord.com`. Do not drive `canary.discord.com` or `ptb.discord.com`. Those are test builds with different markup.
- **Verification and captcha pages.** There is no separate captcha URL. **REPORTED:** the captcha appears as a dialog on top of the action that triggered it (see section 8). Email and phone checks show as a full-screen gate inside the app (GUESS, recalled).

## 3. Signed in or signed out, without reading the token

- **DOCUMENTED (tool source).** The token is in localStorage under `token`. The user id is in localStorage under `user_id_cache`. The Undiscord script reads both through a fresh iframe (`document.body.appendChild(document.createElement('iframe')).contentWindow.localStorage`), which shows Discord removes `window.localStorage` from the page on purpose. Source as above.
- **REPORTED (unofficial docs).** Sign-in is not cookie based. The only cookie the docs name is `__Secure-recent_mfa`, which holds a 5-minute MFA proof. The client "should store the authentication token". https://docs.discord.food/authentication
- **GUESS (recalled).** discord.com also sets Cloudflare and device cookies (`__dcfduid`, `__sdcfduid`, `__cfruid`, `cf_clearance`). They exist signed in or out. So no readable cookie answers "is this account signed in". I found no source this session that lists them.
- **How to tell, safely (GUESS, built from the facts above).**
  1. Open `https://discord.com/channels/@me`.
  2. Signed out: the client forwards to `/login` (recalled) and the page shows an email field, a password field and a QR code.
  3. Signed in: the URL stays under `/channels/` and the page has the server list (`[data-list-item-id^="guildsnav___"]` items) and the message or friends area.
  4. Loading: the app shows a splash first. Wait for one of the two states. Do not decide during the splash.
- **Rule for the hub.** No read of localStorage, sessionStorage, IndexedDB or `document.cookie` on discord.com at all, not even `user_id_cache`. A blanket rule is easier to audit than a list of allowed keys. No CDP Network or Fetch domain on that tab, because request headers carry the token.

### Who is signed in

- **GUESS (recalled).** The account panel is at the bottom left. It is a `<section>` with `aria-label="User area"` in English. It shows the avatar, the display name, and the status or username. Next to it are Mute, Deafen and User Settings buttons, each with an `aria-label`. The avatar wrapper's `aria-label` carries the username and status. Clicking the name opens the account popout with display name and username.
- **REPORTED (older, 2022).** A screen-reader review confirms the app is labelled well in general: tabs, buttons and sliders are labelled, channels are links. It does not name the regions. https://afb.org/aw/23/12/18148
- **DOCUMENTED.** Usernames are unique, lowercase, with digits, underscore and period. Display names (1 to 32 characters) are not unique. So the hub must match on the username, never on the display name. https://docs.discord.food/resources/user (unofficial) and https://docs.discord.com/developers/resources/user.md
- **Fallback (GUESS, recalled).** User Settings, My Account shows the username. Settings tabs carry a stable `data-tab-id` (DOCUMENTED, tool source: the gist above targets `[data-tab-id="Billing"]` and others).

## 4. Main regions and how to find them

- **DOCUMENTED.** Discord's blog (2024-11-26): F6 cycles through four regions, left to right: "server list and Direct Messages button, conversation list, the conversation itself, and the member list". Tab moves between controls. Arrow keys move inside a list. https://discord.com/blog/how-to-navigate-discord-using-only-your-keyboard
- **DOCUMENTED (older, 2020-12-16).** Discord built app-wide keyboard navigation and a focus-ring system for it. https://discord.com/blog/how-discord-implemented-app-wide-keyboard-navigation
- **DOCUMENTED.** Class names change. "Discord's class names get a randomized suffix every time they compile their frontend." Theme authors use `[class*="sidebar_"]` style wildcards. Scripts that used fixed classes such as `.sidebar_ded4b5` or `.toolbar__88c63` broke. Canary updates "happen up to several times a day". https://github.com/GeopJr/DNOME/blob/main/discord_theming_guide.md , https://greasyfork.org/scripts/430914-qoal-discord-channelpanel/code , https://moonlight-mod.github.io/blog/component-cartography (2025-01-29)

Hooks table. "Seen" means a source I opened this session uses it. "Recalled" means memory only.

| Region or item | Hook | Status |
|---|---|---|
| App root | `#app-mount` | Seen (Undiscord source) |
| Server list items | `[data-list-item-id^="guildsnav___"]`; the id after the last underscore is the server id; `aria-label` holds the server name | Seen (gist last active 2026-09-09: https://gist.github.com/kleutzinger/f10a8622c4f92581e6f1f0963bee04c9) |
| Server list container | `[aria-label="Servers"]` (English) | Seen (gist 2026-11-08). The outer `nav` label "Servers sidebar" and `data-list-id="guildsnav"` are recalled |
| Home, Add, Discover buttons | `guildsnav___home`, `guildsnav___create-join-button`, `guildsnav___guild-discover-button` | Recalled |
| Channel list | element with `id="channels"`; items `a[data-list-item-id="channels___<channelId>"]` with `href="/channels/<server>/<channel>"`; `data-dnd-name` holds the channel name | `#channels` and `data-dnd-name` seen in search summaries of scripts; the `channels___` item id is recalled |
| DM list | items with `data-list-item-id` starting `private-channels-uid_` and `href="/channels/@me/<id>"`; `[role="listitem"]` entries | `[role="listitem"]` and the href form seen; the id prefix is recalled |
| Message list | `[data-list-id="chat-messages"]` | Seen (Undiscord source; Discord History Tracker source: https://raw.githubusercontent.com/chylex/Discord-History-Tracker/master/app/Resources/Tracker/scripts/discord.js) |
| One message row | `li[id="chat-messages-<channelId>-<messageId>"]` | Recalled (the task brief lists it too) |
| Message body | `[id^="message-content-"]`; the id ends with the message id | Seen (Undiscord: `message.id.match(/message-content-(\d+)/)`) |
| Message wrapper | `[role="article"]`, with `aria-roledescription="Message"` and `aria-labelledby` pointing at the username, content and timestamp ids | `[role=article]` seen (https://greasyfork.org/scripts/453436-discord-tweaks/code); the rest recalled |
| Author name | `[id^="message-username-"]` inside the header of the first message of a group | Recalled |
| Time | `<time datetime="ISO">` with `id^="message-timestamp-"` | Recalled. The message id itself gives the time (section 2) |
| Reply context | `[id^="message-reply-context-"]` above the message | Seen (older gist, 2023-01-03: https://gist.github.com/teknogeek/71fac6d8c1e233f1458af79b55530ef7) |
| Embeds, attachments, reactions | `[id^="message-accessories-"]`; reactions are buttons whose `aria-label` holds emoji and count, with `aria-pressed` for your own | `message-accessories-` seen (same gist); reaction details recalled |
| Message box | `[role="textbox"][data-slate-editor]` with `aria-multiline="true"`, `contenteditable="true"`, inside a `<form>` in `<main>` | The attributes are DOCUMENTED by Slate's source; `main > form` seen (userscript); Discord's label "Message #channel" is recalled |
| Member list | toggle button `[aria-label="Hide Member List"]` or "Show Member List" in the top bar | Seen (userscript). Member item ids are recalled |
| Server tag badge | `[aria-label*="Server Tag"]` | Seen (gist created 2025-11-01: https://gist.github.com/MiniDigger/5320692457417ff00a6b6675cc3515c8) |
| Settings tabs | `[data-tab-id="..."]` | Seen (gist 2026-11-08) |
| Dialogs and popouts | `[role="dialog"]`; popouts with `id^="popout_"` | `popout_` seen (2023 gist); dialog role recalled |

More facts about the markup:

- **DOCUMENTED (tool source).** A stock message does not expose the author's user id as an attribute. The Vencord plugin ThemeAttributes exists to add `data-author-id`, `data-author-username` and `data-is-self` to messages. So the hub can read the author's shown name, not their id, unless it opens the profile. https://raw.githubusercontent.com/Vendicated/Vencord/main/src/plugins/themeAttributes/README.md
- **REPORTED (older, 2022).** Grouping: "each new message from a user is preceded by that user's name as a heading. Quick follow-up messages from the same user appear without a heading." So a message without a name header belongs to the nearest header above it. https://afb.org/aw/23/12/18148
- **DOCUMENTED (tool source).** The message list only holds what is loaded. The history tracker scrolls the list to the top (`scrollTop = 0`) to make the client load older messages, and watches the list for added nodes. So "what is on screen" is a window, not the channel.
- **DOCUMENTED.** Message types the hub will meet: default (0), reply (19), user join (7), thread created (18), thread starter (21), poll result (46), slash command result (20). System rows (joins, pins, boosts) are not chat and must not be answered. https://docs.discord.com/developers/resources/message.md
- **DOCUMENTED.** Reactions have a count and a "me" flag. A message can carry a `thread`. A reply points at one message. Forwards exist as a second reference type.
- **DOCUMENTED.** Forum posts: tags up to 20 per forum, up to 5 per post, a flag can require a tag, layout is list or gallery. Error 40067: "A tag is required to create a forum post in this channel". Error 40058: "Cannot send a message in a forum channel" (you post inside a post, not in the forum itself). https://docs.discord.com/developers/resources/channel.md , https://docs.discord.com/developers/topics/opcodes-and-status-codes.md
- **REPORTED (unofficial docs).** Threads: "Users must be added to a thread before sending messages in them." The service adds you when you send. A locked thread accepts nothing from normal members. Archived threads reopen when someone sends. https://docs.discord.food/resources/channel
- **REPORTED (unofficial docs).** The UI can differ between accounts. Discord runs A/B experiments that "serve different experiences or behaviours to different users". Two accounts can see different layouts on the same day. https://docs.discord.food/topics/experiments

## 5. The message box

- **DOCUMENTED (Slate source).** Slate renders the editable root with `role="textbox"`, `aria-multiline`, `data-slate-editor`, `data-slate-node="value"` and `contentEditable`. It listens "on the native `beforeinput` event to get real "Level 2" events". It handles `insertText`, `insertFromPaste`, `insertLineBreak` (soft break), `insertParagraph` and `deleteContentBackward` there. https://raw.githubusercontent.com/ianstormtaylor/slate/main/packages/slate-react/src/components/editable.tsx
- **What follows (GUESS, strong).** Writing `innerText` or `value` from a script does not change the editor's state and nothing would be sent. Real key events through CDP produce real `beforeinput` events, so typing works. This is the only correct way for the hub anyway.
- **DOCUMENTED.** Content limit: "Message contents (up to 2000 characters)". https://docs.discord.com/developers/resources/message.md
- **GUESS (recalled).** Nitro raises the limit to 4000. Past the limit the client shows a red counter and will not send as text. Not verified this session.
- **GUESS (recalled).** Enter sends. Shift+Enter makes a new line. Inside an open code block (three backticks) Enter makes a new line instead of sending. The hub should not let the AI type code blocks.
- **GUESS (recalled). Autocomplete traps.** Typing `@`, `#`, `:` plus letters, or `/` as the first character opens a suggestion list. While it is open, Enter or Tab picks the suggestion and does not send. `/` at the start runs a bot command. `@everyone` and `@here` ping the whole server where allowed. Markdown characters (`*`, `_`, `~`, backtick, `>`, `#` at line start) are turned into formatting as you type.
- **DOCUMENTED.** With the box empty, Up arrow means "quickly edit the last message you sent". A stray Up arrow puts the client in edit mode. https://discord.com/blog/how-to-use-keyboard-shortcuts-on-discord-create-custom-keybinds (2024-11-19)
- **REPORTED (older, 2022).** "Pressing any letter while in a message list moves focus to the message edit field." So stray keys land in the box. https://afb.org/aw/23/12/18148
- **DOCUMENTED.** Slow mode: "amount of seconds a user has to wait before sending another message (0-21600)"; "bots, as well as users with the permission `BYPASS_SLOWMODE`, are unaffected"; "Users can send one message and create one thread during each `rate_limit_per_user` interval." Error 20016: "This action cannot be performed due to slowmode rate limit". https://docs.discord.com/developers/resources/channel.md
- **REPORTED (unofficial docs).** The typing call answers with `message_send_cooldown_ms` when the user is in a slow-mode wait. So the client knows the remaining wait and shows it under the box (the on-screen wording is recalled: "Slowmode is enabled" plus a countdown).
- **GUESS (recalled). Blocked states.** When you cannot send, the box is replaced by a grey notice: "You do not have permission to send messages in this channel." Other notices in the same place: the verification-level wait, the rules-screening bar with a "Complete" button, a timeout notice, and "follow" bars in announcement channels. In all of them there is no `[role="textbox"]` in the form. That absence is the language-independent signal.
- **DOCUMENTED.** Errors behind those states: 50013 "You lack permissions to perform that action", 50009 "Channel verification level is too high for you to gain access", 40004 "Send messages has been temporarily disabled", 200000 "Message was blocked by automatic moderation", 240000 "Message blocked by harmful links filter", 20028 and 20029 write rate limits. https://docs.discord.com/developers/topics/opcodes-and-status-codes.md
- **GUESS (recalled).** A message that fails to send stays in the list in red with a retry option. AutoMod blocks show a notice only the sender sees. The hub must check the result after Enter and never retry.

## 6. Joining a server and what comes after

- **REPORTED (unofficial docs).** Accepting an invite is a high-risk action. "Clients should not use this endpoint to join many guilds in a short period of time." "Suspicious guild join activity may be flagged by Discord and require additional verification steps", or lead to termination. No number is published. https://docs.discord.food/resources/invite
- **DOCUMENTED.** Error 340015: "Access to joining new servers has been limited for the user". Error 30001: "Maximum number of guilds reached (100)". Error 40007: "The user is banned from this guild". https://docs.discord.com/developers/topics/opcodes-and-status-codes.md
- **REPORTED (unofficial docs).** 200 is "the maximum number of guilds a non-bot user can join" (the Nitro figure; 100 without). https://docs.discord.food/resources/guild
- **REPORTED (unofficial docs).** A user flag QUARANTINED exists: "User is quarantined and cannot create DMs or accept invites". https://docs.discord.food/resources/user
- **GUESS (recalled). The invite page.** It shows the server name, member and online counts, and an "Accept Invite" button. If the browser is signed out, the same page offers to continue with just a display name, which creates a new unclaimed account. The hub must never press that.
- **REPORTED (unofficial docs). Captcha.** Discord uses hCaptcha with a dynamic site key. Logging in, accepting invites and sending friend requests are named as actions that may ask for one. "Users should not assume that a CAPTCHA will only be returned from a subset of endpoints." "an otherwise valid solution may be rejected if the solution's bot score is too high." https://docs.discord.food/topics/captcha-handling
- **DOCUMENTED. Verification levels.** NONE "unrestricted"; LOW "must have verified email on account"; MEDIUM "must be registered on Discord for longer than 5 minutes"; HIGH "must be a member of the server for longer than 10 minutes"; VERY_HIGH "must have a verified phone number". https://docs.discord.com/developers/resources/guild.md . Discord's safety page (2022-05-12, older) says High includes the Medium rule. https://discord.com/safety/360043653152-four-steps-to-a-super-safe-server
- **DOCUMENTED (search summary).** "Having a verified phone number supersedes all other requirements." https://support.discord.com/hc/en-us/articles/216679607
- **DOCUMENTED. Rules screening.** A new member is `pending` and "initially restricted from doing any actions in the guild" until they pass Membership Screening. https://docs.discord.com/developers/resources/guild.md
- **REPORTED (unofficial docs).** Screening forms can hold terms to tick, short text, paragraph and multiple-choice fields. Anything beyond terms needs manual approval by the server's staff. Join requests have states STARTED, SUBMITTED, REJECTED, APPROVED, and a cooldown before re-applying. https://docs.discord.food/resources/guild
- **DOCUMENTED. Onboarding.** Servers can show "Prompts shown during onboarding and in customize community" and opt members into default channels. A member flag records "Member has completed onboarding". Same guild docs.
- **DOCUMENTED.** Server staff can pause invites and DMs for up to 24 hours (`invites_disabled_until`, `dms_disabled_until`). A join can fail for that reason alone. Same guild docs.
- **DOCUMENTED (2021-11-12, older).** Discord tested a mode that "monitors servers for inauthentic behavior from new members" and requires captchas for a time. https://discord.com/blog/how-discord-is-fighting-spam
- **Not covered by any Discord page.** Many servers add their own gate with a bot: press a button, react to a message, solve the bot's captcha, or answer in DM. That is server-specific and cannot be handled generically.

## 7. DMs, message requests, friend requests

- **DOCUMENTED.** Error 40003: "You are opening direct messages too fast". Error 50007: "Cannot send messages to this user". https://docs.discord.com/developers/topics/opcodes-and-status-codes.md
- **REPORTED (unofficial docs).** "Clients should not use this endpoint to create multiple new DMs in a short period of time." Users may create 10 new DMs to non-bot users in a 10-minute window. A DM counts as new when the first message is sent into a channel with no history. "Suspicious DM activity may be flagged by Discord and require" more verification or "lead to immediate account termination." https://docs.discord.food/resources/channel
- **Fit with the hub's rule.** The hub's standing rule "never a cold DM" already removes this risk. On Discord it means: never open a DM, only answer in a DM the other person started.
- **DOCUMENTED (search summary).** Message Requests: a DM from someone who is not a friend may be filtered into a "Message Requests" folder. "You will need to approve the request before you can chat". The tab only shows when at least one request is pending. A "Spam" tab sits inside the Message Requests view for DMs Discord thinks are spam. Ignored requests cannot be retrieved. https://support.discord.com/hc/en-us/articles/7924992471191
- **REPORTED (unofficial docs).** A DM channel carries `is_message_request` and `is_spam`. Accept and reject are the only two outcomes. DMs can carry safety warnings shown to the reader (for example "User may not want to interact with this person"). https://docs.discord.food/resources/channel
- **What it means for the owner's plan (GUESS).** People who write to the account after seeing it in a server will often arrive as message requests, not as normal DMs. The hub must look at the requests list and its Spam tab, or it will miss them. Accepting a request and answering is a reply, not a cold DM.
- **REPORTED (unofficial docs).** A public user flag SPAMMER exists: "User is marked as a spammer and has their messages collapsed in the UI". The account owner may not notice it from inside. https://docs.discord.food/resources/user
- **REPORTED (unofficial docs). Friend requests.** "Clients should not use this endpoint to create many friend requests in a short period of time." "Suspicious friend request activity may be flagged". Requests from strangers are marked (`stranger_request`) and Discord can mark one as spam (`is_spam_request`). Limit: 1,000 friends. https://docs.discord.food/resources/relationships
- **REPORTED (unofficial docs). Privacy settings that decide whether people can reach the account.** `default_guilds_restricted`: "Whether to automatically disable DMs between you and members of new guilds you join." `friend_source_flags`: everyone, friends of friends, server members. If the account's own settings block DMs from server members, nobody can write to it. That is a setting for the user to check once by hand. https://docs.discord.food/resources/user-settings
- **GUESS (recalled). How a person starts a DM.** Click a name to open the profile popout, type in its "Message @name" field. Or right-click the name and choose Message. Or Ctrl+K and `@name`. The hub does not need any of these, because it never starts one.

## 8. Checks, locks and what a flag looks like on screen

- **REPORTED (unofficial docs).** Required actions Discord can put on an account: verify email, reverify email, add a phone, reverify the phone, or either of two. While one is pending the account cannot go on. https://docs.discord.food/resources/user
- **DOCUMENTED.** Error 40002: "You need to verify your account in order to perform this action".
- **REPORTED (unofficial docs).** Sign-in from a new place can be refused until the user confirms by email or phone. "Suspicious sessions may be flagged by Discord and lead to the account being locked." A suspended account gets a limited token that can only view standing and ask for review. https://docs.discord.food/authentication
- **REPORTED (unofficial docs).** A request blocked by Discord's anti-abuse system can answer with an error that looks unrelated, such as 403 "Unknown Message". So a strange failure on a normal action can itself be the flag. https://docs.discord.food/topics/errors
- **REPORTED (unofficial docs).** Discord's own account sends system DMs for policy notices ("notify a user that they have violated Discord's community guidelines"). https://docs.discord.food/resources/safety-hub
- **GUESS (recalled).** The client has an Account Standing page in User Settings that shows the state in words. The hub can read it at the start of each session.
- **For the hub.** Any of these is a human check in the hub's existing sense: hCaptcha frame, email or phone gate, password reset screen, a new system DM from Discord, a standing other than good. Stop, tell the user, 48 hours read-only.

## 9. Profile

- **REPORTED (unofficial docs).** Bio (About Me): max 190 characters. Pronouns: max 40. Display name: 1 to 32. Banner image needs a paid plan. Connected accounts are public on the profile if set visible. Usernames cannot contain `discord`, `@`, `#`, `:`. https://docs.discord.food/resources/user
- **DOCUMENTED.** Server tag (primary guild): `tag` is "Limited to 4 characters", with a badge; `identity_enabled` says "whether the user is displaying the primary guild's server tag". A connection's visibility is None or Everyone. https://docs.discord.com/developers/resources/user.md
- **REPORTED (unofficial docs).** Custom status text: up to 128 characters, one emoji, optional expiry. https://docs.discord.food/resources/user-settings
- **DOCUMENTED (tool source).** The profile popout was reworked in 2025 ("A recent Discord update has completely revamped the profile popouts and sections", repo archived 2025-03-27). Selectors for it from before 2025 are dead. https://github.com/SEELE1306/CSS-Snippets
- **GUESS (recalled). Where it is edited.** User Settings, Profiles: a main profile tab and a per-server profile tab (display name, avatar, banner, bio, pronouns). Status and custom status are set from the account popout at the bottom left. The server tag is chosen in the same Profiles page. Connections have their own settings tab.
- **GUESS.** For the owner's plan the profile is the landing page: bio, status, server tag and connections are what a curious reader sees. Edits should be rare and made by the user, not during runs. A profile that changes daily is one more pattern.

## 10. Search inside a server

- **DOCUMENTED (search summary).** Discord's guide lists Ctrl/Cmd+F to search within a channel and Ctrl/Cmd+/ to list all shortcuts. https://support.discord.com/hc/en-us/articles/31232432266647
- **GUESS (recalled).** The search field is at the top right. It accepts filters: `from:`, `mentions:`, `has:` (link, file, embed, image, video), `before:`, `during:`, `after:`, `in:`, `pinned:`. Results open in a side panel, newest first, each with a Jump action. Not verified this session.
- **REPORTED (unofficial docs).** Member search endpoints are "not usable by user accounts" or need Manage Server. The member list is the only way to see members, and it is partial in large servers. https://docs.discord.food/resources/guild
- **GUESS.** Search is a server request each time. Many searches in a row, or keyword sweeps across many servers, look like scraping, which the terms forbid. Keep search for finding a recent topic, a few per session.

## 11. Keyboard shortcuts a person uses

All DOCUMENTED on Discord's blog unless marked. https://discord.com/blog/how-to-use-keyboard-shortcuts-on-discord-create-custom-keybinds (2024-11-19) and https://discord.com/blog/how-to-navigate-discord-using-only-your-keyboard (2024-11-26)

| Keys (Windows) | What it does |
|---|---|
| Ctrl+K | Quick Switcher ("Where would you like to go?"). Prefix `@` people, `#` text channels, `!` voice channels, `*` servers |
| Alt+Up / Alt+Down | Previous or next channel or DM |
| Alt+Shift+Up / Down | Previous or next unread channel |
| Ctrl+Alt+Up / Down | Previous or next server |
| Ctrl+Shift+Alt+Up / Down | Previous or next channel with an unread mention |
| Ctrl+Alt+Right | Switch between the last server and the DM tab |
| Shift+Page Up | Jump to the oldest unread message |
| F6 | Cycle the four regions |
| Tab, arrows, Enter | Move focus, move inside a list, activate |
| Escape | Close a menu or dialog first; otherwise put focus in the message box |
| Ctrl+/ | Show the shortcut list |
| Ctrl+E, Ctrl+G, Ctrl+S | Emoji, GIF, sticker picker |
| Ctrl+Shift+U | Attach a file |
| On a focused message: R, E, +, P, F, Backspace, Alt+Enter | Reply, edit, react, pin, forward, delete, mark unread |
| Ctrl+I | Inbox (REPORTED, 2026-09-04: https://www.freecodecamp.org/news/using-discord-with-a-screen-reader/) |
| Escape with nothing open, Shift+Escape | Mark the channel read, mark the server read (GUESS, recalled from Discord's hotkey list, which I could not open: https://support.discord.com/hc/en-us/articles/225977308) |

- **DOCUMENTED.** "most shortcuts also work in the web app on a desktop browser, but only when the browser is in focus".
- **Dangerous ones for a driven account.** With focus on a message, single keys act on it: Backspace deletes, P pins, E edits, F forwards. Up arrow in an empty box edits the last message. The hub must know where focus is before any key goes out.
- **Useful one.** Quick Switcher with `#` only offers text channels. That is a language-independent way to never land in a voice channel.

## 12. What the client reports while in use

- **DOCUMENTED.** Privacy Policy (updated 2026-11-23): "We collect log and event information related to how and when you use our services", including "the pages, servers, and channels you visit, the activities you engage in". "We collect information about the device you are using". "We use your information to keep our services secure, to prevent misuse." https://discord.com/privacy
- **DOCUMENTED (tool source).** The client has an analytics pipeline. Vencord's NoTrack plugin: "Disable Discord's tracking (analytics/'science'), metrics and Sentry crash reporting". It stubs an `AnalyticsTrackingStore` that batches events, a `METRICS_V2` timer, and Sentry. It also forces a function `hasClientMods` to return false, so the stock client checks for mods. https://raw.githubusercontent.com/Vendicated/Vencord/main/src/plugins/_core/noTrack.ts
- **REPORTED (unofficial docs).** Every request carries `X-Super-Properties`. Fields include `browser`, `browser_user_agent`, `client_build_number`, `release_channel`, `system_locale`, `client_app_state` ("Focus state: focused, unfocused, active, inactive, or background"), `client_launch_id`, `client_heartbeat_session_id` (new every 30 minutes), `has_client_mods`, and `launch_signature`. The docs call them significant "in anti-abuse systems". https://docs.discord.food/reference
- **REPORTED (unofficial docs).** The launch signature encodes "whether certain client mods are detected". The check passes `globalThis` to a WebAssembly routine and looks for known keys. Listed: jQuery, BetterDiscord, Rambox, Vencord, Vendetta, Replugged, Legcord, Dorion, GoofCord, OpenAsar, Shelter, Moonlight.
- **What that means for the hub (GUESS, well grounded).** The check looks at the page's own JavaScript world. A content script in an isolated world adds nothing there. So: never inject into the main world, never add a library, never add nodes, classes or styles to the Discord page. The hub's read-only isolated script fits this as it is.
- **DOCUMENTED (tool source).** Typing: the stock client calls `startTyping` and dispatches `TYPING_START_LOCAL` while the user types. Vencord's SilentTyping plugin exists to stop it. https://raw.githubusercontent.com/Vendicated/Vencord/main/src/plugins/silentTyping/index.tsx
- **DOCUMENTED.** Others receive a Typing Start event ("Sent when a user starts typing in a channel"). The indicator "expires after 10 seconds". https://docs.discord.com/developers/events/gateway-events.md , https://docs.discord.com/developers/resources/channel.md
- **What follows (GUESS).** A message that appears with no typing period before it, or 300 characters after one second of typing, is visible to everyone in the channel and to Discord. Typing at a human pace gives a normal indicator. Pasting is a human act too, but not for every message.
- **DOCUMENTED.** Presence: other users and bots see per-platform status. `web` is the "active web (browser, bot user) application session". The client reports idle (`since`, `afk`). https://docs.discord.com/developers/events/gateway-events.md
- **GUESS.** An open Discord tab keeps the account connected and "online". An account online around the clock, or sending while its own client says "unfocused", is an odd pattern. Open the tab for a session, keep it focused while acting, close it after.
- **REPORTED (unofficial docs).** Read state: "Read states are almost entirely managed by clients". Channels are marked read as the client shows them. Discord has no read receipts for other users. https://docs.discord.food/topics/read-state

## 13. What CDP-driven input looks like to a page (general)

- **REPORTED (one write-up, dated Jul 10, year not shown, likely 2026).** The browser sets `event.isTrusted = true` for real devices and for CDP `Input.dispatchMouseEvent`. Events built in page script with `dispatchEvent` are untrusted. https://dev.to/ameobius/bypass-yandex-smartcaptcha-with-cdp-mouse-events-2bf4
- **REPORTED (search summary of a Chromium developer thread).** Events made by an extension content script are also `isTrusted=false`. That is why the hub's CDP route is the right one. https://groups.google.com/a/chromium.org/g/chromium-dev/c/94t2J_Jylyw
- **REPORTED (same write-up).** Behaviour checks look at the pointer path (straight, constant-speed paths are rejected), the timing between down, move and up, the number of move events for a distance, and device flags such as `navigator.webdriver`.
- **DOCUMENTED (tool README, repo archived 2025-09-28).** An input leak existed: for a real event "the page coordinates won't ever equal the screen coordinates, unless Chrome is in fullscreen", but "all CDP input commands just set it the same by default" (crbug 1477537). The README says a fix "will probably be implemented in Chrome-Stable v142+". It also says "CDP can't dispatch CoalescedEvent's". https://github.com/Kaliiiiiiiiii-Vinyzu/CDP-Patches
- **REPORTED.** Turning on the CDP Runtime domain is detectable from the page "with just a few lines of JS". Cloudflare and DataDome are named as using it. The article does not test the Input domain alone. https://rebrowser.net/blog/how-to-fix-runtime-enable-cdp-detection-of-puppeteer-playwright-and-other-automation-libraries
- **DOCUMENTED.** `chrome.debugger` gives an extension the Input domain among others. Opening DevTools on the tab detaches it. https://developer.chrome.com/docs/extensions/reference/api/debugger
- **REPORTED.** Chrome shows a "started debugging this browser" bar on every tab while an extension uses the debugger. https://claudeissues.com/issue/69287-claude-in-chrome-started-debugging-this-browser-banner-shows-on-every-tab-please
- **REPORTED (weak, one forum post).** CDP mouse input into a background tab can hang or do nothing. https://v2ex.com/t/1236297
- **What I could not find.** No source says whether Discord's web client, or the hCaptcha it embeds, looks at any of these input signals. hCaptcha does score solvers ("bot score", section 6). Treat it as unknown, and assume the worst for captcha pages: those are the user's anyway.
- **GUESS.** `navigator.webdriver` stays false with `chrome.debugger`, because it is set by WebDriver-style launches, not by an extension attach. Not verified this session.

## 14. Web client and desktop app: differences that matter

- **REPORTED (older, 2022).** The desktop app "is almost entirely identical to the web interface". Same markup, same shortcuts. https://afb.org/aw/23/12/18148
- **REPORTED (unofficial docs).** They identify differently: `browser` is "Chrome" on web and "Discord Client" on desktop; desktop adds a native build number. https://docs.discord.food/reference
- **DOCUMENTED.** Other users see `web` versus `desktop` in the account's presence. https://docs.discord.com/developers/events/gateway-events.md
- **DOCUMENTED.** Desktop shortcuts work "even when Discord isn't in focus"; on web only with the browser in focus. Global keybinds are a desktop feature.
- **GUESS (recalled).** Web has no game detection, no overlay, no system-wide push-to-talk. Notifications and microphone need Chrome's permission prompts. The hub should never grant microphone or camera.
- **GUESS.** Only the web client can be reached by the hub's Chrome extension. The desktop app is a separate program. If the user also runs the desktop app on the same account, both sessions are live at once. That is normal for people and not a problem in itself.
- **GUESS.** The web session lives in Chrome's site data for discord.com. Clearing site data signs the account out. One Discord account per Chrome profile keeps accounts apart, as the hub already does for the other platforms.

## 15. Languages

- **DOCUMENTED.** Discord ships 32 locales (for example `en-US`, `en-GB`, `de`, `fr`, `es-ES`, `es-419`, `pt-BR`, `ru`, `tr`, `ja`, `ko`, `zh-CN`). https://docs.discord.com/developers/reference.md
- **REPORTED (unofficial docs).** The language is taken from the `X-Discord-Locale` header, then `Accept-Language`, then the user's setting. https://docs.discord.food/reference
- **REPORTED (search summary; the page timed out for me).** A maintainer of a Discord ad-block list avoids aria-label selectors in the public list because "they are specific to the client's language". https://codeberg.org/ridge/Discord-Adblock/issues/68
- **So.** Every `aria-label` in this report is English only ("Servers", "User area", "Hide Member List", "Server Tag"). Ids, `data-list-id`, `data-list-item-id`, `role`, `href`, `datetime` and `data-tab-id` do not change with language. (`data-tab-id` values such as "Discord Nitro" are internal ids, GUESS that they stay English.)
- **GUESS (recalled).** The `<html lang>` attribute follows the UI language. If true, the hub can read it and know which label set applies.

---

## What the hub should enforce

Storage, scripts and CDP

1. No read of localStorage, sessionStorage, IndexedDB or cookies on discord.com. No exception for `user_id_cache`.
2. On Discord tabs use the CDP Input domain only (plus a screenshot call if the hub needs one). Never enable Runtime, Console, Log, Network or Fetch there. Never evaluate script in the page's main world.
3. The page script stays in the isolated world and only reads. It adds no nodes, attributes, classes or styles, and the extension exposes no web-accessible resource to discord.com.
4. Only `https://discord.com/`. Refuse `canary.` and `ptb.` hosts.

Session start

5. Signed-in check by URL and DOM only. If the page is `/login`, `/register`, or shows a login form: stop and tell the user. Never type into email, password or code fields. Never press the continue button on an invite page while signed out (it creates a new account).
6. Identity check: read the username from the account panel. It must equal the username saved for this account in the hub. If not, refuse every action.
7. Startup probe, fail closed: before any action, check that each hook the hub relies on is present (server list items, message list, message body ids, message box). If one is missing, do nothing and report which. Experiments and new builds will break hooks without warning.
8. Read the UI language. If it is not English, use only language-independent hooks, or ask the user to switch the client to English (US).
9. Read the Account Standing page once per session. Anything other than good: stop, tell the user.
10. Act only while `document.visibilityState` is `visible` and the document has focus. If the tab loses focus mid-action, pause.

Typing and sending

11. Before any key: focus must be inside the `[role="textbox"][data-slate-editor]` of the intended channel, and the URL must hold the intended server and channel ids. Check again right before Enter.
12. Type key by key at human speed. No paste and no `Input.insertText` for chat messages.
13. Refuse text that: is over the hub's own short-text limit (and in any case over 2000 characters); starts with `/`; contains `@everyone`, `@here`, a role or mass mention; contains three backticks; contains a newline; contains a link or an invite code. The hub's existing human-text check applies on top.
14. After typing, read the box back from the DOM. If it does not equal the intended text, or a suggestion list is open, clear the box and abort. Do not press Enter into an open suggestion list.
15. Never send Up arrow into an empty box. Never send single-letter keys, Backspace or Delete while focus is on a message row.
16. After Enter: confirm a new message row from this account appeared and is not in a failed state. Store its message id. If it failed or was blocked: no retry, no rewording, stop posting in that server for the day and log it.
17. No message box in the form means "cannot send here". Record the state (screening, verification wait, no permission, timeout, slow mode) and move on. Do not hunt for another channel to say the same thing.
18. Slow mode: remember the last send time per channel and never try again before the notice is gone.

Joining

19. Join only through the invite page in the UI, one server at a time, with the user's daily number and a recommended soft cap. No published safe number exists. A cautious start is 1 to 2 joins a day on an aged account and 0 on a new one (GUESS).
20. After a join, expect gates. hCaptcha or a bot captcha: stop, it is the user's. Verification wait: wait, do not retry in a loop. Rules screening with only terms to tick: see open question 6. Forms with free text: the user's.
21. Store each server's rules text when first seen and pass it to the AI every time it works in that server.
22. Refuse to join past 100 servers. Treat "joining new servers has been limited" as a human check.

DMs and friends

23. Never open a new DM. Count of new DM channels started by the hub: zero, always.
24. Check Message Requests and its Spam tab each session. Accepting a request and replying is allowed, inside the existing limit of 2 messages per thread.
25. Never send a friend request. Accepting incoming ones is a user setting, default off.

Hard stops

26. hCaptcha frame, email or phone gate, password reset, "new login location" notice, a system DM from Discord's own account, an unexpected sign-out: stop at once, mark a human check, 48 hours read-only, tell the user.
27. Never click a voice or stage channel (a click joins the call). Reach channels by URL or by Quick Switcher with the `#` prefix.
28. Never click links, files, QR codes, "Authorize" dialogs, age-gate "Continue" buttons, or Nitro, Shop and Quest offers.
29. No settings changes during runs: no password, email, 2FA, privacy, language or profile edits. No leave server, block, report, pin, forward, delete.
30. Navigation pacing: use Quick Switcher, Alt+arrows and scrolling with pauses. Cap channels opened per session and searches per session. Never scroll back through long history.
31. Close the Discord tab when the session ends.

## What the AI should be told

1. Discord forbids automated user accounts. You are a guest on an account that can be closed for one bad session. When in doubt, read and do nothing.
2. Use only the hub's tools. Never ask for, look for, or handle a token, password, code or QR sign-in.
3. Read before you write. In a server you have not posted in: read the rules, the channel topic and the recent messages first. Spend the first sessions only reading and reacting.
4. A server's rules are binding. If they forbid self-promotion or asking for DMs, do neither there, not even as a hint.
5. One short message at a time, about what people are actually saying. No link, no pitch, no product name, no "DM me". Enter sends at once and cannot be taken back in other people's notifications.
6. Never start a DM. Answer only where the other person wrote first, and stop after two messages unless they answer.
7. Never ping people who are not in the conversation. Never ping staff, roles, everyone or here.
8. Never type a line that starts with `/`. Never use code blocks or line breaks.
9. Do not click bot buttons, verification puzzles, links, files or offers. If a server needs a step you cannot do with plain reading and one click on a rules tick, report it and leave it for the user.
10. If the message box is missing, slow mode is on, or the hub refuses: that is final for now. Do not look for another channel, another wording or another route.
11. If you see a captcha, a request to verify email or phone, a notice from Discord itself, a warning or reply from a moderator about your behaviour, or a server vanishing from the list: stop all Discord work and report what you saw, word for word.
12. Move like a person: Quick Switcher, Alt+arrows, scrolling, time spent reading. Do not open channels in bulk or scroll far back.
13. Labels on screen may not be English. Go by the hub's numbered lines, not by guessed wording.
14. System rows (joins, boosts, pins) and bot messages are not people. Do not answer them.
15. Do not change the profile, status, settings or server membership unless the user asked for that exact change.

## Open questions

1. **Live markup.** Which of the "recalled" hooks are right today: the account panel label and structure, `chat-messages-<channel>-<message>` row ids, `message-username-`, `message-timestamp-`, `channels___` and `private-channels-uid_` item ids, member list ids, the blocked-box notices. This needs one read-only DOM capture in the hub's test copy, in English and in one other language. Nothing should be built on the recalled rows before that.
2. **Does `<html lang>` follow the UI language**, and do `data-tab-id` values stay English in other languages?
3. **Chrome's CDP input leak.** Is the screen-versus-page coordinate bug fixed in the user's Chrome version, and what do coalesced pointer events look like for CDP mouse moves? The hub can test both on its own blank test page.
4. **Does Discord or its hCaptcha look at input signals** (trusted flag, pointer path, CDP Runtime, the debugger bar's effect on window size)? I found no source either way.
5. **Message box edge cases.** Enter inside a code block, the exact behaviour of the suggestion list on Enter, the counter near 2000, and whether Nitro's 4000 limit and 200-server limit are current.
6. **Rules screening.** Should the hub let the AI tick a server's rules and press Complete, or should every rules gate wait for the user? Ticking is a promise made in the user's name. My lean: allow it only for terms-only forms, store the rules, and make them binding for the AI.
7. **Message requests.** Under today's defaults, does a DM from someone who shares a server arrive as a request or as a normal DM? It depends on both sides' settings and I could not open the support article.
8. **The account's own privacy settings.** If "DMs from server members" is off for new servers, the owner's plan cannot work at all. Should onboarding ask the user to check this by hand?
9. **Server-run verification bots.** Which ones are common in the brand's niches, and is a single button click acceptable for the hub or always the user's?
10. **Forum posts and threads.** Start with plain channel messages and replies only, or include forum posts (title plus tags) from day one?
11. **The account switcher.** The web client can hold several accounts. I assume the hub should ignore it and keep one account per Chrome profile.
12. **The brand's own server.** Welcome, roles and announcements there can be done with a real bot application, which Discord allows. Is that wanted alongside the user-account route?
13. **Sources I could not open.** support.discord.com returned 403 to my fetch tool, and the search budget ran out before I could look up Server Tags, profile editing, search filters, rules screening and slow-mode help pages. Those sections lean on memory and on unofficial docs. A second pass with search available should replace the "recalled" items with quotes.
