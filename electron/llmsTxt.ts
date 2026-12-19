// llms.txt: one big plain-text guide to Krypt Marketo that a user points any AI at (user, 2026-12-12: "a big ass
// llm.txt file users can point ai at to ask any questions or improve or create styles etc"). It is made from the hub's
// own lists (styles, their pages, formats, presets, tools, the working rules, the help guide), so it is never out of
// date: it is written again at every start and whenever the More page asks for it. No keys, passwords or emails go in.

import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import * as instance from './instance';
import { TOOLS, fullRules } from './mcp/tools';
import { allStyles } from '../shared/styles';
import * as profiles from './profiles';
import { STYLE_PAGES } from '../shared/stylePages';
import { FORMATS, formatSummary } from '../shared/formats';
import { PRESETS } from '../shared/presets';
import { helpText } from '../shared/help';
import { APP_CAN, KEY_CAN } from '../shared/aiApps';
import { PROVIDERS } from '../shared/providers';
import { RESOURCES } from '../shared/resources';

// One file a profile: it holds that profile's brand, creator link and own styles, which never reach another profile's AI
// (release audit: every window rewrote one shared file).
export const LLMS_FILE = (): string => {
  const id = profiles.activeId();
  if (id === 'main') return path.join(instance.ROOT, 'llms.txt');
  const dir = path.join(instance.ROOT, 'profiles', id);
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'llms.txt');
};

const APP_NAMES: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  'krypt-code': 'Krypt Code',
  'krypt-desktop': 'Krypt Code app',
  'gemini-cli': 'Gemini CLI',
  cursor: 'Cursor',
  vscode: 'VS Code (Copilot)',
  'claude-desktop': 'Claude Desktop',
  chatgpt: 'ChatGPT desktop',
  windsurf: 'Windsurf',
  antigravity: 'Antigravity',
};

const INTRO = `# Krypt Marketo

> Krypt Marketo is a desktop app (Windows and Mac) that makes short videos and runs social accounts with an AI the
> user already has (Claude Code, Codex, Gemini CLI, OpenCode, Krypt Code, Cursor, Copilot, or an API key). The AI drives the app
> through its tools (MCP); the app renders the videos itself, posts them through the user's own Chrome, and counts
> every action against the user's own limits.

This file is the whole manual in one place, written for an AI. Use it to answer questions about Marketo, to explain
why it did something, to suggest better settings, and to design or improve video styles. It was made by the app from
its own lists, so the styles, formats, presets and tools below are exactly the ones in this install.

How to use this file:
- To answer a question: search it for the page or setting name the user used. Page names are the sidebar's.
- To make a new style: read "Making and improving styles", pick the built-in style closest to what the user wants
  (its rules and page are under "Every style"), and write rules in the same form. Then either give the user the
  name, about and rules to paste on the Styles page (the "Create new style" card), or, if you are connected to
  Marketo, call save_style.
- To improve a style: compare its rules with what the user does not like in the videos, and change the rules, not
  the app. A style of the user's own can be changed on its card or with save_style (id = its label).
- Never invent features. If something is not in this file, say you do not know and suggest asking Kip (the Kip
  page in Marketo), which can read the user's live setup.

## What Marketo does

- Makes videos: 9:16 reels and Shorts (also square and long videos). Each video is a reel in the hub, built from a
  preset (the engine that draws it: story cards, 3D town, stickman, slides, memes, clips...) with fields (the words,
  the beats, the look). A format is a proven story structure on top of a preset. A style is what the account makes:
  a preset or format plus written rules for the AI.
- Narration: the user's ElevenLabs key (bought only when a video renders), their own cloned voice, or free local
  voices. One voice per video.
- Posts and engages: Instagram, TikTok, YouTube (Shorts and long videos), X, Threads, Facebook, Pinterest, and reads
  Discord as a source. Every account lives in a real Chrome profile with the Krypt Marketo extension; the AI works
  through the browser_* tools, never another browser.
- Autopilot: scheduled runs (the user picks the times) start the user's AI app, which follows get_overview and
  get_today: make the videos due, post them, do the day's engagement. Extra runs can post between them.
- Kip: the manager on the Kip page (and the floating Kip button). The user talks to Kip in plain words: "make three
  town videos", "stop posting on X this week", "why did nothing post?". Kip thinks with the user's AI app or key.
- Limits: every limit (posts, likes, follows, comments, the gap between posts) is the user's own number. The hub
  counts and refuses past it; recommended numbers are soft caps.
- Profiles: separate sets (brand, accounts, styles, history) in one app, each with its own autopilot switch and
  optionally its own window and proxy.

## Main pages

- Home: today's numbers, notices, the first-run checklist.
- Styles: every style as a card (hover to preview, click to read how it works, switch per account), the style mix,
  and the "Create new style" card (first in the list), which makes a style from example videos and documents.
- Create: Studio (make or edit a reel by hand), Next run (what the next autopilot run should do), Library (every
  reel), Long videos, Thumbnails, 3D sets.
- Accounts: each account, its platforms, Chrome profile, goal and limits.
- Results: views, follows, what worked; hook tests.
- Kip: chat with the manager.
- More: every other page (Grow, Train, AI, Multi run, Resources, Setup...) and this guide.
- Setup (gear at the bottom of the sidebar): the wizard, brand, AI connection, autopilot schedule, voices, Chrome,
  performance, menu, help and log export.

## AI apps

`;

const STYLE_GUIDE = `## Making and improving styles

A style is three things: a built-in style it builds on (its "base": the engine, the format and the preview), a short
"about" line for its card, and rules: plain text, up to 2,000 characters, written for the AI that will make the
videos. The AI reads the rules every time it makes a video in that style.

Good rules say, in this order:
1. What one video is: the kind of story or post, who it is for, the length (for example 25-40 seconds).
2. The opening: what the first line or first second shows. Give two or three example openings.
3. The beats: what happens, in order, beat by beat (setup, build, twist, payoff, ending).
4. The look: which preset settings to use (set, mood, palette, camera, captions). Only settings that exist: see the
   base preset's fields under "Every preset".
5. The voice and words: tone, sentence length, words to avoid.
6. The ending: a question to the viewer, a part 2, a loop back to the start, or a quiet ending.
7. What never to do in this style.

Rules that work well are specific ("open on the object breaking, then rewind 10 seconds") rather than general
("make it engaging"). Do not put links, prices, profit claims or the brand's name in the video rules unless the
user asked for them. Keep within what the base preset can draw: a style built on the town preset cannot show real
footage, and a style built on clips cannot draw a 3D town.

To make one:
- On the Styles page: the "Create new style" card (first in the list). Drop example videos and documents (hook
  lists, scripts, a brand guide, pictures), give it a name or a line about it, and press "Build it with Kip": Kip
  watches the videos (their pictures and what is said, transcribed on the computer), reads the documents and
  writes the style. "Or write the rules yourself" keeps the old way: name, built on, about, rules, then Save.
- Or drop the files in Kip's chat (the paperclip, or drag them onto it) and say "make a style like these".
- Or tell Kip or a connected AI: "make a style where ..."; it calls save_style
  {name, about, rules, base, refs, docs, hooks}. refs are reference videos (list_reference_videos), docs are
  documents (get_document lists them, add_document keeps a new one), hooks are opening lines. Every reel in the
  style then gets its videos' timing and pictures, its documents to read and a few of its hooks. The new style
  appears on the Styles page; switch it on for the accounts that should make it.
- A style of the user's own can be changed (its card, or save_style with id) and removed (delete_style).

To improve a style the user does not like: ask what is wrong in one finished video (the opening, the pacing, the
look, the words), find the rule that caused it, and rewrite that rule. Change one thing at a time and make one
video to check before changing more.

Ranking and mix: styles are shown best first; the style mix on the Styles page sets how often each style is made.

`;

function paramLines(input: z.ZodObject): string[] {
  try {
    const js = z.toJSONSchema(input, { unrepresentable: 'any' }) as { properties?: Record<string, { type?: unknown; description?: string; enum?: unknown[] }>; required?: string[] };
    const req = new Set(js.required ?? []);
    return Object.entries(js.properties ?? {}).map(([k, p]) => {
      const type = p.enum ? p.enum.map((x) => JSON.stringify(x)).join(' | ') : Array.isArray(p.type) ? p.type.join(' | ') : String(p.type ?? 'object');
      return `    - ${k}${req.has(k) ? '' : ' (optional)'}: ${type}${p.description ? `. ${p.description}` : ''}`;
    });
  } catch {
    return [];
  }
}

export function buildLlmsTxt(): string {
  const out: string[] = [INTRO];
  for (const [id, can] of Object.entries(APP_CAN)) {
    const uses = ['chat', can.kip && 'Kip', can.autopilot && 'autopilot'].filter(Boolean).join(', ');
    out.push(`- ${APP_NAMES[id] ?? id}: ${uses}.${can.note ? ` ${can.note}` : ''}`);
  }
  out.push(`- An API key (AI > Chat): chat and Kip. ${KEY_CAN.note ?? ''}`);
  out.push(`  Providers: ${PROVIDERS.map((p) => `${p.name}${p.baseUrl ? ` (${p.baseUrl})` : ''}`).join('; ')}.`);
  out.push('- Autopilot on any OpenAI-compatible endpoint (OpenRouter, FreeLLMAPI, a local server): through OpenCode or Krypt Code, set on the Autopilot page.');
  out.push('', '## Help guide (where everything is)', '', helpText('all'), '');
  out.push(STYLE_GUIDE);

  const styles = allStyles();
  out.push(`## Every style (${styles.length}, best first)`, '');
  for (const s of styles) {
    const pg = STYLE_PAGES[s.id];
    out.push(`### ${s.name} (label: ${s.label}${s.custom ? `, the user's own, built on ${s.base ?? 'main'}` : ''})`, '');
    out.push(`About: ${s.about}`, `Best on: ${s.bestOn}`);
    if (s.format) out.push(`Format: ${s.format}`);
    if (pg) {
      out.push(`Length: ${pg.length}`, 'Why it works:', ...pg.benefits.map((b) => `- ${b}`), 'Openings that work:', ...pg.hooks.map((h) => `- ${h}`), 'How one video is built:', ...pg.structure.map((b, i) => `${i + 1}. ${b}`));
    }
    out.push('Rules (what the AI follows):', s.rules, '');
  }

  out.push(`## Every format (${FORMATS.length})`, '', 'A format is a story structure on a preset: create_reel {format} starts a reel from it. Its example lines must all be replaced.', '');
  for (const f of FORMATS) out.push(formatSummary(f), '');

  const presets = PRESETS;
  out.push(`## Every preset (${presets.length})`, '', 'A preset is the engine that draws a reel. Its fields are what a reel (and a style\'s rules) can set.', '');
  for (const p of presets) {
    out.push(`### ${p.name} (id: ${p.id})`, p.tagline);
    if (p.inspiredBy) out.push(`Look: ${p.inspiredBy}`);
    for (const f of p.fields) {
      if (f.hidden) continue;
      const opts = f.options?.length ? ` One of: ${f.options.slice(0, 40).join(', ')}${f.options.length > 40 ? ', ...' : ''}.` : '';
      const range = f.min !== undefined || f.max !== undefined ? ` Range ${f.min ?? ''}-${f.max ?? ''}.` : '';
      const def = typeof f.default === 'string' ? (f.default.length > 160 ? `${f.default.slice(0, 160)}...` : f.default) : JSON.stringify(f.default);
      out.push(`- ${f.key} (${f.type}): ${f.label}.${f.help ? ` ${f.help}` : ''}${opts}${range}${def ? ` Default: ${def.replace(/\n/g, ' / ')}` : ''}`);
    }
    out.push('');
  }

  out.push(`## Every tool (${TOOLS.length})`, '', 'What a connected AI can call. Kinds: read (looks only), write (changes the hub), export (makes a file), destructive (removes), act (does something on a platform).', '');
  for (const t of TOOLS) {
    out.push(`### ${t.name} (${t.title}, ${t.kind})`, t.description);
    const ps = paramLines(t.input);
    if (ps.length) out.push('  Parameters:', ...ps);
    out.push('');
  }

  let rules = '';
  try {
    rules = fullRules();
  } catch {
    /* the rules need a loaded store; leave them out rather than fail */
  }
  if (rules) out.push('## The working rules (what a connected AI reads first, from get_overview)', '', rules, '');

  out.push('## Links', '');
  for (const sec of RESOURCES) {
    const items = sec.items.filter((i) => i.url);
    if (!items.length) continue;
    out.push(`${sec.title}:`, ...items.map((i) => `- ${i.title}: ${i.url}${i.affiliate ? ' (affiliate link: Krypt earns from it)' : ''}`));
  }
  out.push('', `Made by Krypt Marketo ${app.getVersion()} on ${new Date().toISOString().slice(0, 10)}.`);
  return out.join('\n');
}

/** Write llms.txt in the data folder and say where it is. */
export function writeLlmsTxt(): { file: string; bytes: number } {
  const text = buildLlmsTxt();
  const file = LLMS_FILE();
  fs.writeFileSync(file, text, 'utf8');
  return { file, bytes: Buffer.byteLength(text) };
}
