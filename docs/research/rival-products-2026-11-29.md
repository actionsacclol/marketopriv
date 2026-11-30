# Rival products: what they sell, what people say, and what Marketo is missing (2026-11-29)

Research only. No code was changed, the app was not started, and no account was touched.

How to read this: every claim about Marketo names a file. Every claim from the web has a link. Where I am guessing, I say "my guess".

Limits of this research, said up front:

- Rival pages were read on 2026-11-29 through an automatic page reader. Quotes and prices are what it returned. Check a price on the rival's own page before it goes into a video.
- It is Black Friday week. Some prices are sale prices (Crayo, Repurpose.io). I marked them.
- Reddit threads did not come up in search, so "what users say" comes from Trustpilot, Capterra, G2 and blogs. Many blogs are written by rivals of the product they review. I marked those.
- Manychat's and Publer's own pages refused to load. Their numbers come from other sites.
- I did not search the web for Marketo or Krypt by name (rule: no owner names in searches). So I do not know where Marketo is already listed.

---

## 1. The short version

1. **Almost every rival posts from a cloud server through the platforms' official doors (APIs).** That lets them post while your computer is off. It also means they cannot watch, like, follow, save or warm up an account, and most can answer comments and DMs on Instagram and Facebook only. They charge per account, per channel or per credit. Marketo does all of those things for no fee. But Marketo's own catalog entry has no rival prices in it, so the "Free vs paid" style cannot be used for Marketo itself (shared/kryptPack.ts:452-498 has no `rivals` list; six smaller tools have one).
2. **The rivals' real advantage is "it works while I sleep, and it tells me on my phone".** Marketo needs the computer on and awake (electron/autopilot.ts:673, electron/perf.ts:75-81), and the only pop-up it sends is for an approval (electron/main.ts:1048). There is no "run finished" message and nothing reaches a phone.
3. **What paying users like most at rivals is small, boring help around the posting:** reuse of the best posts, watching rival accounts, a best-time hint, a calendar, a weekly report. Marketo has the numbers for all of these but shows none of them. What users hate at rivals: charges after cancelling, credits that run out, videos that all look the same, and painful setup. Marketo avoids the first three by design. Setup is where Marketo is weakest too.

---

## 2. The rivals

Prices are per month, in US dollars unless marked.

### 2a. Schedulers and "post from your AI" tools (official APIs, cloud)

| Product | Its own one-line pitch | Price | What it does | Praise | Complaints |
|---|---|---|---|---|---|
| **Blotato** | "Social Media Automation Inside ChatGPT & Claude" ([home](https://www.blotato.com/)) | $29 (5 accounts, 1,250 credits), $97 (50 accounts), $197 (100 accounts). Extra account $5. Trial has no API or MCP. ([pricing](https://www.blotato.com/pricing)) | Posts to 11 platforms from an AI chat or n8n. Makes carousels, slideshows, avatar videos. Comment and DM replies, keyword DM automations on Instagram and Facebook only. | The API, the n8n node, working inside Claude ([Trustpilot](https://uk.trustpilot.com/review/blotato.com?page=2)). | "Significant learning curve". "The credits... don't really go very far". Thin error messages ([Trustpilot](https://uk.trustpilot.com/review/blotato.com?page=2), [Capterra](https://www.capterra.com/p/10053855/Blotato/reviews/)). One review blog reports charges during the trial and no answer from support ([aifunnelinsider](https://aifunnelinsider.com/blotato-review/)). |
| **Postiz** | "Run your social media on autopilot with AI agents" ([home](https://postiz.com/)) | $29 (5 channels), $39 (10), $49 (30), $99 (100). Free if you host it yourself (open source). ([pricing](https://postiz.com/pricing)) | Scheduler for 30+ networks. MCP server, command-line tool, an agent "skill". "Auto actions": likes or comments on your own post once it passes a number, for example 100 likes. Repeat posts. RSS auto-posting. | "Solid open-source alternative" ([G2](https://www.g2.com/products/postiz/pricing)). People host it to escape Buffer's bill ([DEV](https://dev.to/vikasprogrammer/buffer-wanted-100mo-so-i-self-host-postiz-for-15-dfa)). | Self-hosting needs a server and know-how. I found few written complaints. |
| **Repurpose.io** | "Post on one platform. Your content gets repurposed everywhere else" ([home](https://repurpose.io/)) | About $35, agency $149 (third-party, June 2026: [review](https://ryandoser.com/repurpose-io-review/)). Black Friday: first month $7. | Copies a video you posted on one platform to the others, watermark removed. | Hands-free once set up. | Charged after cancelling; slow support ([Trustpilot](https://www.trustpilot.com/review/repurpose.io?page=2)). It makes nothing itself ([socialrails](https://socialrails.com/blog/repurpose-io-review)). |
| **Metricool** | "Everything flows better when your content, data, and team are all in the same tab" ([home](https://metricool.com/)) | Free (1 brand, 20 posts a month). Starter $25. Advanced from $67. X costs $12 extra per account. ([pricing](https://metricool.com/pricing/)) | Scheduler plus numbers: best hours, rival accounts (5 on free, up to 100 paid), PDF reports, inbox, link-in-bio page. | Numbers for posts and ads in one place ([rework](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-social-media-2026)). | X is an extra fee. Free plan is tight. |
| **Buffer** | "Your social media workspace" ([home](https://buffer.com/)) | Free (3 channels, 10 queued posts each, 5 AI replies a week). $5 per channel. Team $10 per channel. ([pricing](https://buffer.com/pricing)) | Simple scheduler, AI writing help, comment inbox. First comment and reports are paid. | Easy, honest pricing. | Cost grows with every channel. AI is text only ([rework](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-social-media-2026)). |
| **Hootsuite** | "Rated #1 in social media management" ([home](https://www.hootsuite.com/)) | From about $99 per user ([rework](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-social-media-2026)). | Big-company scheduler with approvals. AI drafts. MCP connectors. | Approvals and control. | Price. A person must still send everything. |
| **Publer** | (page would not load) | Free; about $5 per account ([ainfluencer](https://ainfluencer.com/best-social-media-management-tools/)). | Cheap scheduler, bulk upload, recycling. | Cheapest real scheduler. | Thin numbers. |
| **SocialBee** | "Plan, create, and schedule a month of social media posts in under an hour." ([home](https://socialbee.com/)) | $29, $49, $99 and up. | Posts sorted into categories, old posts recycled, AI helper. | Recycling keeps the feed full. | One paid-but-not-activated report ([GetApp](https://www.getapp.com/marketing-software/a/socialbee/reviews/)). |
| **FeedHive** | "Social media using Automation & AI Agents." ([home](https://www.feedhive.com/)) | $19, $29, $99, $299 ([GetApp](https://www.getapp.com/all-software/a/feedhive/)). | Recycles posts with AI rewrites, "post conditions", best time slots, a guess at how a post will do. | The AI helpers. | Small review base. |
| **Manychat** | (page would not load) | Essential $14, Pro from $29, Business from $69, Advanced from $139, by number of contacts. Free plan cut from 1,000 to 25 contacts on 2026-03-02 ([chatarmin](https://chatarmin.com/en/blog/manychat-pricing), [chatbot.com](https://www.chatbot.com/blog/manychat-pricing/)). | "Comment a word, get a DM with the link" on Instagram and Facebook. | It works and Meta allows it. | A viral post pushes you into a dearer plan, because every commenter is a billed contact ([chatarmin](https://chatarmin.com/en/blog/manychat-pricing)). |

### 2b. Faceless video makers

| Product | Its own one-line pitch | Price | What it does | Praise | Complaints |
|---|---|---|---|---|---|
| **AutoShorts.ai** | "Faceless Videos on Auto-Pilot." "Get views and grow while you sleep." ([home](https://autoshorts.ai/)) | $19 (3 posts a week), $39 (daily), $69 (twice a day). One series per plan. Free sample paused. | Makes and posts one series of AI-picture videos to TikTok, YouTube, Instagram. | Truly hands-off. | "Repetitive visuals, weak scripts, near-zero views", robotic voice. Trustpilot 3.4 from 14 reviews. (As told by a rival: [Revid](https://www.revid.ai/vs/autoshorts-ai).) |
| **Faceless.video** | "Create Faceless Accounts in One Click" ([home](https://faceless.video/)) | From about $20 ([directory](https://reelforgeai.io/compare/faceless-video-generators)). One account per series. | Same idea. Can email you the video instead of posting it. | Simple. | Low score in one directory (5.9 of 10, same link). |
| **Revid** | "Anyone can generate a video now. Growing a channel is the hard part." ([home](https://www.revid.ai/)) | $39 (2,000 credits, about 25 to 50 videos), $89, $199 ([pricing](https://www.revid.ai/pricing)). | Makes videos in looks like Lego, Minecraft, anime. Posts to 4 platforms. "Viral Search" and "Channel Watcher" find what works for others. API, MCP, iPhone app. | Trustpilot 4.0 from 301 reviews (its own page). | Credits used on failed videos, billing and refund trouble ([Capterra](https://www.capterra.com/p/10022239/revid-ai/), [flowshorts](https://www.flowshorts.app/blog/revid-ai-review), a rival). |
| **Syllaby** | "Create AI videos for Ads" ([home](https://syllaby.io/)) | $9 (about 7 videos), $29 (about 38), $78, $153. Done-for-you $699 ([pricing](https://syllaby.io/pricing)). | Ideas, scripts, faceless videos, bulk scheduler, calendar, thumbnail maker. | G2 4.8 from 47 ([G2](https://www.g2.com/products/syllaby/reviews)). | None found. |
| **InVideo** | "The agentic video editor for serious creatives" ([home](https://invideo.io/)) | $10, $24, $60 per seat, billed yearly. | AI video editor with agents. Does not run accounts. | n/a | n/a |
| **Crayo** | "The #1 Clipping Tool" ([home](https://crayo.ai/)) | Hobby $29 (Black Friday: $3 first month). Pro $129. | Finds and cuts clips, live clipping from Twitch and Kick, captions, view tracker. | Support hands out extra credits. | Charged after cancelling, no refunds, unpaid affiliates ([Trustpilot](https://www.trustpilot.com/review/crayo.ai?page=6)). |
| **Opus Clip** | n/a | $15 (posts to 3 platforms), $29 (scheduler, 9 platforms). Free has a watermark ([pricing](https://www.opus.pro/pricing)). | Long video in, short clips out. | Good first cuts. | Clips "not always publishable without review" ([bigvu](https://bigvu.tv/blog/opus-clips-worth-the-hype)). |

### 2c. Build-it-yourself, agents, and tools that use a real browser

| Product | Price | What it does | The catch |
|---|---|---|---|
| **n8n / Make templates** | n8n cloud from €20, free if self-hosted. Make from $9 ([posteverywhere](https://posteverywhere.ai/blog/best-ai-agents-for-social-media)). | A chain of blocks: write a script, make pictures, voice it, post through Blotato. A run costs about $0.21 to $1 per video plus Blotato's $29 ([n8n template](https://n8n.io/workflows/21952-create-narrated-faceless-youtube-shorts-with-openai-flux-kling-and-elevenlabs/), [Blotato help](https://help.blotato.com/api/n8n/n8n-faceless-videos)). | "A weekend debugging webhooks" ([posteverywhere](https://posteverywhere.ai/blog/best-ai-agents-for-social-media)). Instagram keys run out every 60 days and must be renewed by hand ([n8n forum](https://community.n8n.io/t/how-to-automatically-refresh-oauth2-api-credentials-specifically-credentials-for-instagram-api-with-instagram-login/186049)). |
| **Social MCP servers** | Mostly a paid plan behind them. | Blotato counted 891 of them on 2026-10-12. Only 344 can post. Of those, 193 go through a vendor that holds your sign-in, and only 41 use your cookies, a browser or a private door ([Blotato study](https://www.blotato.com/research/social-media-mcp-servers); Blotato is a seller). | Meta's and TikTok's own MCP servers cannot make a normal post at all (same study). |
| **ChatGPT Agent, Lindy** | $20 (ChatGPT Plus); Lindy $49.99. | General agents that click through social sites in a browser in the cloud. | Sessions time out, two-factor codes stop them, they break when a site changes ([posteverywhere](https://posteverywhere.ai/blog/best-ai-agents-for-social-media)). |
| **GeeLark (cloud phones)** | From $5 plus about $0.007 a minute, or about $29.90 a month per phone ([GoLogin review](https://gologin.com/blog/geelark-review/), [GeeLark pricing](https://www.geelark.com/pricing/)). | Rented Android phones in the cloud with 50+ ready scripts: warm-up, scroll, like, follow, post. | Scripts take time to learn. Cost is hard to predict. |
| **Multilogin's open agent** | Not read (page would not open). | An open-source agent that runs TikTok, Instagram and Facebook on rented cloud phones ([news](https://www.techdogs.com/tech-news/globe-newswire/multilogin-releases-open-source-agent-so-ai-can-run-social-accounts-on-real-android-cloud-phones)). | Search summary only. |
| **PhantomBuster** | $69, $159, $439 ([twitterapi.io](https://twitterapi.io/blog/phantombuster-pricing)). | Cloud robots that act with your sign-in cookie. Mostly LinkedIn. | Paid by run time; account bans at volume ([cleverly](https://www.cleverly.co/blog/phantombuster-review)). |
| **Instagram "growth services"** (Kicksta, UpGrow, Nitreo) | $39 to $199 ([onrec](https://onrec.com/instagram-growth-service), [outfame](https://www.outfame.com/instagram-growth-service-cost), a rival). | Someone else's robot likes and follows for you. | Several want your Instagram password (same links). |

**What this table says about Marketo.** I found no other product that is all three of these at once: it makes the video, it posts it, and it behaves like a person on the account (watching, liking, answering), on the user's own computer, with no monthly fee to the maker. The closest in spirit are the cloud-phone tools, and they bill by the minute.

---

## 3. What Marketo already has that rivals charge for

Good material for marketing. Each line: what Marketo has (file), then what a rival charges.

| Marketo has | Where in the code | What rivals charge |
|---|---|---|
| Seven platforms, any number of accounts, no fee per account | Profiles and Multi run: electron/profiles.ts, src/pages/MultiRun.tsx | Blotato $29 for 5 accounts, then $5 each. Postiz $29 for 5 channels. Buffer $5 per channel. Hootsuite about $99 per user. |
| Video making with no credits, in 38 styles | shared/styles.ts (38 style ids), shared/presets.ts | Revid $39 for about 25 to 50 videos. Syllaby $29 for about 38. AutoShorts $19 for 3 a week in ONE series. |
| Warm-up and real engagement: watch, like, save, follow | shared/warmup.ts, electron/browser.ts (guards) | API tools cannot do it at all. GeeLark bills cloud-phone minutes for it. Growth services $39 to $199. |
| Comment replies and DMs on Instagram, X, TikTok, Facebook, Pinterest | electron/mcp/tools.ts:877 and :882 | Blotato: Instagram and Facebook only. Buffer free: 5 AI replies a week. Vista Social $79 for reply automation ([rework](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-social-media-2026)). |
| A check that text reads like a person typed it | shared/humanText.ts | I found no rival that names this. |
| Stream clipping (Twitch, Kick, YouTube most-replayed) | electron/mcp/tools.ts:736, shared/clipping.ts, electron/autoClips.ts (not released) | Crayo $29. Opus Clip $15 to $29. Postiz gives 60 clipping minutes on $29. |
| Learns from results, hook tests, your ratings | electron/mcp/tools.ts:720 and :746, src/pages/Training.tsx | Revid sells "learning from results". Lately's "trained on your top posts" tier jumps to $239 ([rework](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-social-media-2026)). |
| "Ask me before the AI posts" | electron/mcp/tools.ts:870, electron/main.ts:1048 | Approval flows are on Buffer Team ($10 per channel) and Metricool Advanced ($67+). |
| Covers and thumbnails | src/pages/Thumbnails.tsx, render_cover | Buffer: custom video covers on paid plans only. |
| A proxy per profile | electron/proxy.ts, electron/proxyPool.ts | The reason people pay GeeLark or Multilogin. |
| You sign in yourself, in your own Chrome | shared/kryptPack.ts:475 | Blotato-style tools hold your account connection on their server. Some growth services ask for the password. |
| Works with the AI you already pay for | electron/mcp/clients.ts | Blotato keeps API and MCP off the trial. |

Two honest notes for anyone writing the marketing:

- Marketo is not "free" in the way a viewer hears it. The user needs an AI plan (the Usage page talks about $20 plans, src/pages/Usage.tsx:63) and an ElevenLabs account for voice (shared/resources.ts:74-86). The fair line is "no fee to Krypt, no credits, no per-account price".
- The catalog's own rules forbid "free to use" and any promise that accounts are safe (shared/kryptPack.ts:490-497). The versus style uses "$0" (shared/styles.ts:204). Stay inside both.

How rivals explain themselves in one line falls into three patterns. "Inside the AI you already use" (Blotato). "On autopilot, while you sleep" (Postiz, AutoShorts). "Making videos is easy now, growing is the hard part" (Revid). Marketo's wizard line is already close to the first: "Marketo makes short videos and runs your social accounts with the AI you already use" (src/pages/Wizard.tsx:378). The catalog tagline is "Auto grow social media" (shared/kryptPack.ts:454). My suggestion, a guess at wording only: lead with what no rival can say, for example "Your AI makes the videos, posts them and answers the comments, in your own Chrome."

---

## 4. Ideas, best value for the least work first

None of these needs a Krypt server unless it says so.

### 1. Put rival prices into Marketo's own catalog entry (small)

**What.** Add a `rivals` list to the Marketo entry: Blotato, Postiz, Buffer, AutoShorts, Revid, Crayo, Manychat, each with price, source link and the date. Then the "Free vs paid" style works for Marketo, and the same list feeds a comparison on the website.

**Why.** Marketo is the featured product (shared/kryptPack.ts:456) but has no `rivals` (lines 452-498). The versus style's rules allow only tools that have one, and name six others (shared/styles.ts:204). All the prices are in section 2 above.

**Already there.** The `KryptRival` shape, the comparison rules and the style (shared/kryptPack.ts:12-35, shared/styles.ts:198-205). Only the data is missing.

**Watch out.** The style's rule says "name rivals in text only" and "never say a rival lacks something unless its own page shows that" (shared/kryptPack.ts:31-33). Compare prices and counts, not safety.

### 2. Remake the winners in another style (small)

**What.** When a reel scored in the top tenth and is more than about 30 days old, get_today lists it as "worth a remake". The AI tells the same story again as a new video: another style, a new opening, a new cover. Never the same file again.

**Why.** Recycling best posts is a headline feature at SocialBee, FeedHive, Publer and Postiz (section 2a). Marketo's twist is better than theirs: 38 styles means a real new video, not a repeat. The catalog already lists "one idea, six styles" as a selling angle (shared/kryptPack.ts:482). Earlier research warns that plain re-uploads lose reach (docs/research/instagram-2026-11-20.md:483, docs/research/threads-2026-11-20.md:144), so it must be a remake.

**Already there.** duplicate_reel and make_hook_variants (electron/mcp/tools.ts:716, :720), the score ranking (shared/score.ts), the variety setting (tools.ts:498). Missing: nothing ever points back at an old winner. Today the rule is the opposite: "pick a new story or a clearly new angle if it was done" (tools.ts:875).

### 3. Tell the user when a run ends, on the desktop and on their phone (small)

**What.** A desktop pop-up when a run finishes: "3 posts up, 1 thing needs you". And an optional box in Setup: "paste a Discord webhook link" (the user makes it in their own Discord server). The hub sends the short report there, so it lands on their phone. No Krypt server: the hub talks straight to the user's own Discord.

**Why.** Rivals sell "while you sleep" and have phone apps (Revid, Crayo, Buffer). Faceless.video will even email you each video ([home](https://faceless.video/)). Marketo's only pop-up is the approval one (electron/main.ts:1048). Reports wait on the Autopilot page and "Needs you" on the Dashboard (src/pages/Autopilot.tsx:324, src/pages/Dashboard.tsx:317, :380). A user who is not looking at the hub learns nothing. With about 1,000 new users, a silent failed run is the easiest way to lose one (my guess).

**Already there.** Reports with "NEEDS YOU" lines (shared/types.ts:808). The text cleaner used by Export logs, which hides emails and tokens (electron/logExport.ts), can be reused so nothing private goes out.

### 4. Get listed where AI-app users look for tools (small, not code)

**What.** List Marketo in the MCP directories and ship a small "skill" file that tells an AI app how to use it.

**Why.** Postiz's home page gives a one-line skill install and names Claude, Codex, Cursor and OpenClaw ([home](https://postiz.com/)). Blotato's study found 891 social MCP servers and only 41 that work through the user's own sign-in or browser ([study](https://www.blotato.com/research/social-media-mcp-servers)). Marketo is in that rare group, and its users are exactly the people who browse those lists.

**Already there.** One-click connect for nine AI apps (electron/mcp/clients.ts). Nothing in the code or the folder is a directory entry or skill file. I did not check the web for existing listings (see limits). My guess: the official registry wants a package, so directories that accept a plain link are the easy start.

### 5. "My sources": links the runs read first (small)

**What.** A short list on the Next run or Setup page: my site, my blog or its RSS feed, my YouTube channel, my changelog. Each run reads what is new there before it picks a topic.

**Why.** Blotato turns "YouTube, TikTok, X posts, articles, PDFs" into posts ([home](https://www.blotato.com/)). Syllaby has "URL to video". Postiz has RSS auto-posting. One Missinglettr reviewer loved that it "scrapes the blog posts from my website" ([Capterra](https://www.capterra.com/p/155178/Missinglettr/reviews/?page=4)). Marketo's brand profile is seven text boxes with one site address (shared/types.ts:839-860). Runs search the open web for an angle (electron/autopilot.ts:88). For a user who is not Krypt, their own pages are the best source of true facts, and Marketo never looks there on purpose.

**Already there.** `brand.site` (one address, used on the end card). Campaigns have a `sources` list for clipping only (shared/types.ts:1034-1036).

### 6. A watch list of rival accounts (medium)

**What.** The user names up to about ten accounts in their niche. Once a week a run reads their newest posts and numbers and saves "what is working for them" as references. The Research page shows it.

**Why.** Revid sells "Viral Search" and "Channel Watcher" ([home](https://www.revid.ai/)). Metricool gives 5 rival profiles on its free plan and up to 100 on paid ([pricing](https://metricool.com/pricing/)).

**Already there.** Parts: saved inspiration posts, added one by one (electron/mcp/tools.ts:754-755). A signed-out reader for TikTok slideshow creators (tools.ts:740, electron/slideshows.ts). Streamer lists for clips (tools.ts:736). Reference videos (tools.ts:756). Missing: a saved list of accounts and a weekly look. The signed-out hidden window in electron/slideshows.ts is the safe pattern to copy, because no account is used.

### 7. Post while the computer is off, using each platform's own "Schedule" button (large)

**What.** An opt-in switch: "queue tomorrow's posts tonight". In the evening run the AI uploads the next day's videos and presses the platform's own Schedule instead of Post. Start with YouTube Studio only, then Pinterest and Facebook.

**Why.** This is the one thing every cloud rival has and Marketo does not. Marketo wakes the PC for a run and keeps it awake (electron/autopilot.ts:673, electron/perf.ts:75-81), but a laptop that is closed or off posts nothing.

**Already there.** The hub already knows the Schedule buttons on YouTube, TikTok, Facebook and Pinterest and treats them as a post (electron/browser.ts:1118-1124, :1172-1176, :1208, :1278-1281). No instruction tells the AI to use them, and a post only counts once it is seen live (electron/mcp/tools.ts:892). So the post log, the post gap and the "is it up?" check would need a "scheduled, check later" state. That is the real work.

**Watch out.** One vendor blog says creators report fewer views from TikTok's own scheduler ([Multilogin](https://multilogin.com/blog/do-scheduled-posts-get-less-views/)). Unproven, but a reason to leave TikTok for last.

### 8. Best time to post, from the user's own numbers (medium)

**What.** After about 20 posts on a platform, get_performance and the Results page say which hours did best for this account, and the Autopilot page suggests (never changes) run times. The AI also reads each platform's own "when your viewers are online" chart where there is one.

**Why.** Metricool, FeedHive and Vista Social all sell a best-time hint (section 2a; [posteverywhere](https://posteverywhere.ai/blog/best-ai-agents-for-social-media)). Earlier research here found no official best time and says to test with your own audience (docs/research/instagram-2026-11-20.md:112, docs/research/pinterest-2026-11-20.md:101). So the honest version is "your numbers", not a magic hour.

**Already there.** Every post has a time (shared/types.ts:72, :1059). Run times are the user's (shared/types.ts:788). Nothing compares results by hour: shared/score.ts never looks at the clock.

### 9. A weekly report card (medium)

**What.** Once a week the hub draws one picture: posts made, followers gained per platform, the best video, what the AI learned. Saved as a PNG the user can keep or share.

**Why.** Metricool's PDF reports are paid, Buffer's branded reports are on Team, and Syllaby's $699 service ends each month with a report (section 2). It is also free marketing: the catalog already wants the story "I gave my AI my social accounts for a week... with the real numbers only" (shared/kryptPack.ts:483).

**Already there.** The numbers (follower snapshots and post log, src/pages/Results.tsx:41-49) and a picture renderer (render_image, electron/mcp/tools.ts:723). No report picture exists. Pairs well with idea 3.

### 10. A month calendar of posts (medium, screen only)

**What.** One page with a month grid: what went out each day on each platform, and what is queued or due next.

**Why.** Every scheduler opens on a calendar. Syllaby lists "Content Calendar" as a feature ([home](https://syllaby.io/)). It is how people check that an autopilot is really working.

**Already there.** A calendar for warm-up days only (src/pages/Warming.tsx:48). The post log, the queue and the run times all exist as data. No page puts them on dates.

### 11. Add the link under a post once it takes off (small)

**What.** When a post passes a number the user sets (say 1,000 views), the next run adds one reply under the account's own post with the link. Also add a short guide to Resources on Meta's free "comment a word, get a DM" setup.

**Why.** Postiz calls this "auto actions" and includes it on every plan ([pricing](https://postiz.com/pricing)). Manychat bills by contact for the DM version. Marketo's own rule says the AI must never type that link DM itself, and to use Meta Business Suite or Manychat (shared/goals.ts:147). That rule is sound. I would keep it.

**Already there.** "Link in the first reply" on X and the "comment KEYWORD" call to action are written rules (shared/goals.ts:147). The earlier report already proposed tracking pinned comments and first replies (docs/research/missing-post-types-2026-11-21.md, gap 6). Only the "after it takes off" trigger and the guide are new.

### 12. A language setting for videos and replies (large; demand is my guess)

**What.** One setting, "this account posts in Spanish" (or any language). Scripts, captions, comments and replies follow it.

**Why.** Revid advertises 32 languages ([home](https://www.revid.ai/)). API tools do not care about language at all. Marketo's brand profile has no language (shared/types.ts:839-860), and the "reads like a person" check was measured on English threads only (shared/humanText.ts:5-8). I have no numbers on how many of the 1,000 downloads are non-English. Export logs from users would show it.

**Not repeated here.** That the sites must be set to English for the safety checks is already in the mass-use audit (docs/research/audit-2026-11-26-mass-use.md, item 2).

---

## 5. Looked at, and I would not build

- **A link-in-bio page** (Metricool, Repurpose.io, Buffer have one). It has to live on the internet, so it **needs a server**. Not a fit today.
- **Approve posts from your phone.** Sending a message out is easy (idea 3). Getting a tap back into the hub **needs a server** or a bot that listens. A much bigger step.
- **AI typing the same link DM to every commenter** (Manychat's job). Marketo's own rule calls it the riskiest thing an account can do (shared/goals.ts:147).
- **Voice cloning and voice choice** (AutoShorts, Syllaby). Voices are fixed by the owner.
- **Cloud phones.** A rented server by another name.
- **Posting through the official APIs.** TikTok keeps posts from unapproved apps private, and caps all apps together at about 15 posts a day per account ([Blotato on TikTok](https://www.blotato.com/blog/does-api-posting-hurt-reach), and already in docs/research/tiktok-2026-11-20.md:469). Each API also needs an approved app, which is a company-and-server job.

---

## 6. What rivals' users complain about, in one place

Useful to know what not to copy, and what to say in marketing without naming anyone.

- **Money:** charged after cancelling, no refund, no answer from support. Reported for Crayo, Repurpose.io, Revid and Blotato (links in section 2). Marketo takes no money, so this cannot happen.
- **Credits:** they run out fast or burn on failed videos (Blotato, Revid). Marketo has none. The honest twin is AI-plan usage, which the Usage page already shows.
- **Sameness:** look-alike videos and "near-zero views" (AutoShorts, via a rival). YouTube removed 16 channels for mass-made videos in January 2026 and tightened pay rules in July ([Tubefilter](https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/), [The Next Web](https://thenextweb.com/news/youtube-ai-slop-crackdown-faceless-creators-collateral-damage)). The policy itself is already covered in docs/research/youtube-2026-11-20.md:39-46. Marketo's many styles and the variety setting are its answer.
- **Setup pain:** learning curves (Blotato), keys that expire every 60 days (n8n), "a weekend debugging webhooks". Marketo has no keys to renew because the user is simply signed in. But its own setup is long: eight wizard steps, nine for a clip or long-video channel (src/pages/Wizard.tsx:36-45), an extension added by hand (Wizard.tsx:613), and an AI app. That is Marketo's version of the same complaint.
- **"Agents" that are not:** one roundup says most are "autocomplete with better branding" and none is fully hands-off ([posteverywhere](https://posteverywhere.ai/blog/best-ai-agents-for-social-media)). Another found only two of thirteen act without a person, each on only part of the job ([rework](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-social-media-2026)). Marketo does the whole loop. That is its strongest true claim.

---

## Sources

Rival pages read 2026-11-29: [Blotato](https://www.blotato.com/), [Blotato pricing](https://www.blotato.com/pricing), [Blotato MCP study](https://www.blotato.com/research/social-media-mcp-servers), [Blotato on API reach](https://www.blotato.com/blog/does-api-posting-hurt-reach), [Postiz](https://postiz.com/), [Postiz pricing](https://postiz.com/pricing), [Repurpose.io](https://repurpose.io/), [Metricool](https://metricool.com/), [Metricool pricing](https://metricool.com/pricing/), [Buffer](https://buffer.com/), [Buffer pricing](https://buffer.com/pricing), [Hootsuite](https://www.hootsuite.com/), [SocialBee](https://socialbee.com/), [FeedHive](https://www.feedhive.com/), [AutoShorts](https://autoshorts.ai/), [Faceless.video](https://faceless.video/), [Revid](https://www.revid.ai/), [Revid pricing](https://www.revid.ai/pricing), [Revid vs AutoShorts](https://www.revid.ai/vs/autoshorts-ai), [Syllaby](https://syllaby.io/), [Syllaby pricing](https://syllaby.io/pricing), [InVideo](https://invideo.io/), [Crayo](https://crayo.ai/), [Opus Clip pricing](https://www.opus.pro/pricing).

Reviews and roundups: [Blotato on Trustpilot](https://uk.trustpilot.com/review/blotato.com?page=2), [Blotato on Capterra](https://www.capterra.com/p/10053855/Blotato/reviews/), [Blotato review blog](https://aifunnelinsider.com/blotato-review/), [Crayo on Trustpilot](https://www.trustpilot.com/review/crayo.ai?page=6), [Repurpose.io on Trustpilot](https://www.trustpilot.com/review/repurpose.io?page=2), [Repurpose.io review](https://ryandoser.com/repurpose-io-review/), [Revid on Capterra](https://www.capterra.com/p/10022239/revid-ai/), [Syllaby on G2](https://www.g2.com/products/syllaby/reviews), [Manychat pricing guide](https://chatarmin.com/en/blog/manychat-pricing), [13 agents graded](https://resources.rework.com/tools/ai-agents/best-ai-agents-for-social-media-2026), [11 agents compared](https://posteverywhere.ai/blog/best-ai-agents-for-social-media), [GeeLark review](https://gologin.com/blog/geelark-review/), [PhantomBuster pricing](https://twitterapi.io/blog/phantombuster-pricing), [growth service prices](https://www.outfame.com/instagram-growth-service-cost), [n8n forum on expiring keys](https://community.n8n.io/t/how-to-automatically-refresh-oauth2-api-credentials-specifically-credentials-for-instagram-api-with-instagram-login/186049), [n8n faceless template](https://n8n.io/workflows/21952-create-narrated-faceless-youtube-shorts-with-openai-flux-kling-and-elevenlabs/), [Tubefilter on YouTube's policy](https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/).
