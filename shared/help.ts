// Where everything is in Krypt Marketo, for answering "how do I…" and "why didn't…" questions (Kip's get_help).
// Page names are the sidebar's (src/App.tsx NAV): keep this in step when a page moves or a button is renamed.

export const HELP_TOPICS = ['setup', 'accounts', 'ai', 'autopilot', 'cost', 'clips', 'dms', 'updates', 'all'] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

const GUIDE: Record<Exclude<HelpTopic, 'all'>, string> = {
  setup: [
    'FIRST SETUP',
    '- The setup wizard does it all in order: the gear button at the bottom of the sidebar opens the Setup page, then "Run the setup wizard". Home also shows a checklist of what is left before the first post, each line with a button that fixes it.',
    '- The order: what the account is for (Krypt, your own business, clipping streamers, or a long-form YouTube channel), the brand, the accounts and platforms, the Chrome extension and signing in, the AI app, the voice, the daily rules.',
    '- The accounts live in the user\'s own Google Chrome through the Krypt Marketo extension (Setup page: install it, then sign in to each platform in that Chrome), or inside the hub\'s own browser. Marketo never asks for passwords: the user signs in themselves.',
    '- New accounts warm up for about a week before they post (Grow > Warm-up shows the plan).',
  ].join('\n'),
  accounts: [
    'ACCOUNTS AND LIMITS',
    '- Grow > Accounts: each account, which platforms it runs (Instagram, X, TikTok, YouTube Shorts, Facebook, Threads, Pinterest), posts a day per platform, and every daily limit (likes, follows, comments, messages and the rest).',
    '- The limits are the user\'s to set, with no upper bound. The recommended numbers are Krypt\'s soft caps: past one the field turns amber, because the platform may flag, limit or lock the account. A number the user sets replaces the warm-up ramp for that limit.',
    '- Messages a day is the DM limit. "Per thread" (Accounts page) caps how many replies go into one conversation before the account leaves it (2 recommended).',
    '- Pausing an account (Grow > Accounts) stops all work on it.',
  ].join('\n'),
  ai: [
    'AI APPS, KIP AND THE CHAT',
    '- AI > Connect lists every AI app and what each can do: "You chat with it" (talk to it in its own window and it drives Marketo), "Kip", and "Autopilot". Connect adds Marketo to the app\'s settings; restart the app afterwards.',
    '- Claude Code, Codex, Gemini CLI and OpenCode do all three. Cursor and Copilot do too through their command-line programs (cursor-agent, copilot). Claude Desktop, ChatGPT desktop and Windsurf are windows only: chat, no Kip, no autopilot.',
    '- Gemini CLI has a free tier with a Google account: in a terminal, npm install -g @google/gemini-cli, then run gemini once to sign in. Claude Code: claude.com/claude-code. Codex: npm install -g @openai/codex, then codex to sign in with ChatGPT. npm comes with Node.js (nodejs.org).',
    '- No AI app? AI > Chat takes an API key (xAI, OpenAI, OpenRouter, or a local model in Ollama). Kip can think with that key too. It is billed by the provider per message, and it cannot run autopilot.',
    '- Kip page: "Thinks with" picks which app Kip uses. Automatic takes an installed app first, then the API key. The Admin Kip switch there lets Kip change the hub’s own settings too (autopilot, usage tier and model, token saver, auto clips, Ask me before the AI posts); off, he says where to click.',
    '- Local models (Ollama) on a computer without a strong graphics card are too slow for Marketo: every run starts with its rules and about 90 tool descriptions, and the app gives up waiting ("did not answer / close in time"). Use a signed-in app with a real plan, or a big GPU with the context length set to 32k or more.',
  ].join('\n'),
  autopilot: [
    'AUTOPILOT',
    '- AI > Autopilot: pick the AI app and the times (2 to 4 a day is normal), and switch it on. AI > Usage sets how much of the AI plan the runs take (Low makes a $20 plan last the month). "Run now" starts one at once. Each run\'s report is on that page; lines starting NEEDS YOU are for the user.',
    '- Kip awake on the Kip page is the same switch.',
    '- Runs are started by Windows Task Scheduler (a LaunchAgent on a Mac): the computer must be on and awake, and the AI app signed in. Marketo opens Chrome for the run when the accounts live there.',
    '- Extra runs: between the main runs, short runs post what is still owed today (the number is on the Autopilot page).',
    '- A run that posted nothing: read its report first. Common reasons: the AI app is signed out, a platform is signed out in Chrome, the day\'s post limit or the spacing between posts was reached, the account is still warming up (watch-only days), "Ask me before the AI posts" was on and nobody answered, or the run hit its time limit.',
  ].join('\n'),
  cost: [
    'SPENDING LESS OF THE AI PLAN (TOKENS)',
    '- AI > Usage, Usage tier: the one switch that sets everything for a plan. Low (a $20 plan like Claude Pro or ChatGPT Plus lasts the month): 1 run a day, 2 platforms a run, about 20 minutes, token saver Lean. Medium: 2 runs. High ($100 plans): 3 full runs. Max ($200 plans or an API key): 4 full runs. The Estimate on that page shows what a day is likely to use.',
    '- Each saving by itself, biggest first (AI > Usage, Use less): 1. a smaller model for the runs (Model for scheduled runs; Sonnet instead of Fable is far cheaper; watch the first reports after switching). 2. Token saver (Claude Code only), Off, Lean or Strong: Lean keeps the helpers thinking on Medium at most (plus a 200k summary point as a safety net only; summing up earlier saves about nothing since helpers came in, measured); Strong also puts the run itself on Medium, works at most 2 platforms and 1 account a run and stops extra runs. What they save is an estimate until measured (a few percent for Lean). How hard the run and the helpers think is also on the Autopilot page. 3. Fewer platforms: switching one off on Grow > Accounts takes its share of every run away.',
    '- Fewer runs: AI > Autopilot, fewer run times, and fewer extra runs a day.',
    '- Talking to Kip or your AI yourself uses the same plan; the runs are usually most of it. AI > Usage, Used so far shows it day by day.',
    '- No AI at all: Auto clips for clip channels cost nothing.',
    '- With Admin Kip on (Kip page), Kip can change the tier, model, token saver, run times and extra runs himself.',
  ].join('\n'),
  clips: [
    'AUTO CLIPS (NO AI NEEDED)',
    '- For clip channels: Marketo turns the streamers\' most-viewed Twitch / Kick clips into captioned vertical videos by itself, with no AI app. Switch it on in the setup wizard (the clipping plan page, "Without AI"), on the Setup page, or on Styles > Stream clips.',
    '- Streamers are picked on Styles > Stream clips. Clips a day per account is set on the same card. The clips land in Create > Library.',
    '- "Post them to YouTube Shorts for me" uploads each one through YouTube Studio in the account\'s Chrome. Other platforms are posted by the user, or by an AI app.',
    '- Marketo has to be open: clips are made and posted while it runs.',
  ].join('\n'),
  dms: [
    'KEYWORD DMS',
    '- Grow > Keyword DMs: someone comments a word under a post ("GUIDE") and the next autopilot run DMs them the message set there, once per person per rule. Optional: only on one post, and a short public reply under the comment saying the DM is on its way.',
    '- They go out during autopilot runs in the account\'s own browser, inside the day\'s messages limit, so warm-up days with no messages send none. Each DM is worded fresh around the user\'s message (platforms catch copies).',
    '- Instagram, TikTok, X, Facebook and Pinterest. Not Threads or YouTube (no DMs there).',
  ].join('\n'),
  updates: [
    'UPDATES AND HELP',
    '- Marketo checks krypt.cc/tools/marketo when it starts and every 12 hours. A newer version shows in the sidebar under the version number: Download, then Install (not while an autopilot run is going).',
    '- Several brands or account sets: Multi run (sidebar) keeps each in its own profile.',
    '- People: the Krypt Discord (discord.gg/muzFKR657F).',
  ].join('\n'),
};

export function helpText(topic: HelpTopic = 'all'): string {
  if (topic !== 'all') return GUIDE[topic];
  return Object.values(GUIDE).join('\n\n');
}
