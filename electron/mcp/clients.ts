// Connect AI apps to the hub. Every client gets the same thing: a stdio MCP
// server entry that runs the app's own executable as Node on the bridge script
// (resources/mcp/marketo-mcp.cjs), so nothing else has to be installed.
//
// Claude Code is added through its CLI. The others keep their MCP servers in
// a config file, which we edit in place: only our own entry is touched, the
// file is backed up first, and a file we can't parse is left alone (the user
// gets the block to paste instead).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import type { ActionResult, ClientInfo } from '../../shared/types';
import { SERVER_NAME } from './index';
import { binEnv, findBin, forgetBins } from '../findBin';
import { kryptCodeServer } from '../kipEngines';

const home = os.homedir();
/** Where apps keep per-user config: %APPDATA%, ~/Library/Application Support, ~/.config. */
const appConfig = (...parts: string[]): string =>
  process.platform === 'win32'
    ? path.join(process.env.APPDATA ?? path.join(home, 'AppData', 'Roaming'), ...parts)
    : process.platform === 'darwin'
      ? path.join(home, 'Library', 'Application Support', ...parts)
      : path.join(process.env.XDG_CONFIG_HOME ?? path.join(home, '.config'), ...parts);

interface ClientDef {
  id: string;
  name: string;
  kind: 'claude-cli' | 'json' | 'toml';
  file: string;
  /** JSON clients: the object the server entries live under (Krypt Code's is one level down: mcp.servers). */
  key?: 'mcpServers' | 'servers' | 'mcp' | 'mcp.servers';
  /** Extra fields this client wants on a stdio entry. */
  extra?: Record<string, string | number>;
  /** This client's own form of an entry, when it is not the usual command / args / env. */
  shape?: (e: Entry) => Record<string, unknown>;
  /** A folder that exists when the app is installed. */
  sign?: string;
  /** More places the app can be installed to (any one existing counts). */
  signs?: () => string[];
  /** The name the bridge reports for it, when it shares another app's settings file. */
  client?: string;
  hint: string;
}

/** Folders in `dir` whose name starts with `prefix` (Store apps live in Packages\<name>_<publisher id>). */
function dirsStarting(dir: string, prefix: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.toLowerCase().startsWith(prefix.toLowerCase()))
      .map((d) => path.join(dir, d.name));
  } catch {
    return [];
  }
}
const localAppData = (): string => process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local');

/**
 * Claude Desktop from the Microsoft Store (or its newer installer) keeps its settings inside its own package folder,
 * not in %APPDATA%\Claude: a file written only to the usual place is never read by it.
 */
const claudeStoreDirs = (): string[] => (process.platform === 'win32' ? dirsStarting(path.join(localAppData(), 'Packages'), 'Claude_').map((d) => path.join(d, 'LocalCache', 'Roaming', 'Claude')).filter((d) => fs.existsSync(d)) : []);

/** Where the ChatGPT desktop app is installed. */
const chatgptDirs = (): string[] =>
  process.platform === 'win32'
    ? [...dirsStarting(path.join(localAppData(), 'Packages'), 'OpenAI.ChatGPT'), path.join(localAppData(), 'Programs', 'ChatGPT')]
    : process.platform === 'darwin'
      ? ['/Applications/ChatGPT.app', path.join(home, 'Applications', 'ChatGPT.app')]
      : [];

/** opencode keeps its settings in ~/.config/opencode on every system (also Windows and macOS), or under XDG_CONFIG_HOME when that is set. */
const opencodeDir = (): string => path.join(process.env.XDG_CONFIG_HOME?.trim() || path.join(home, '.config'), 'opencode');
/** Its settings file: opencode.jsonc when that is the only one there, else opencode.json. */
const opencodeFile = (): string => {
  const d = opencodeDir();
  return !fs.existsSync(path.join(d, 'opencode.json')) && fs.existsSync(path.join(d, 'opencode.jsonc')) ? path.join(d, 'opencode.jsonc') : path.join(d, 'opencode.json');
};

/**
 * Krypt Code (Krypt's own OpenCode fork, krypt.cc/code; user, 2026-12-15) keeps its settings the same way, in
 * ~/.config/krypt (seen on 1.3.1: `krypt mcp add --global` writes krypt.json there, under XDG_CONFIG_HOME when set).
 */
const kryptCodeDir = (): string => path.join(process.env.XDG_CONFIG_HOME?.trim() || path.join(home, '.config'), 'krypt');
const kryptCodeFile = (): string => {
  const d = kryptCodeDir();
  return !fs.existsSync(path.join(d, 'krypt.json')) && fs.existsSync(path.join(d, 'krypt.jsonc')) ? path.join(d, 'krypt.jsonc') : path.join(d, 'krypt.json');
};
/** Where Krypt Code's desktop app is installed (its command-line program, krypt-cli, sits beside it). */
export const kryptCodeAppDirs = (): string[] =>
  process.platform === 'win32'
    ? [path.join(localAppData(), 'Programs', 'ai.krypt.desktop')]
    : process.platform === 'darwin'
      ? // Not seen on a Mac: the app's name there is a guess from the Windows one.
        ['/Applications/Krypt.app/Contents/MacOS', '/Applications/Krypt Code.app/Contents/MacOS', path.join(home, 'Applications', 'Krypt.app', 'Contents', 'MacOS')]
      : [];

/** Claude Code's own settings file (its user-level MCP servers live under "mcpServers"). */
const claudeCodeFile = (): string => path.join(process.env.CLAUDE_CONFIG_DIR?.trim() || home, '.claude.json');

/**
 * How long an AI app waits for one Marketo tool before calling it failed. The longest hub tools run for minutes (a
 * narrated render, a screen recording, a Facebook or Threads upload hold of up to 5 minutes, narrating a long video), and
 * Codex gives up after 60 s and Gemini CLI after 10 minutes by default. The hub keeps going after a client gives up,
 * so a too-short wait means a retry beside a call that is still running.
 */
export const TOOL_TIMEOUT_SEC = 1800;

const CLIENTS: ClientDef[] = [
  { id: 'claude-code', name: 'Claude Code', kind: 'claude-cli', file: claudeCodeFile(), sign: path.join(home, '.claude'), hint: 'Start a new Claude Code session (or run /mcp).' },
  { id: 'claude-desktop', name: 'Claude Desktop', kind: 'json', key: 'mcpServers', file: appConfig('Claude', 'claude_desktop_config.json'), sign: appConfig('Claude'), signs: claudeStoreDirs, hint: 'Quit Claude Desktop completely (also from the tray) and open it again.' },
  { id: 'codex', name: 'Codex', kind: 'toml', file: path.join(home, '.codex', 'config.toml'), sign: path.join(home, '.codex'), hint: 'Start a new Codex session.' },
  // The ChatGPT desktop app reads the same settings file as Codex (OpenAI: they "share this configuration").
  { id: 'chatgpt', name: 'ChatGPT desktop', kind: 'toml', client: 'codex', file: path.join(home, '.codex', 'config.toml'), signs: chatgptDirs, hint: 'In ChatGPT: Settings > MCP servers should list "marketo"; press Restart there. It shares these settings with Codex.' },
  { id: 'cursor', name: 'Cursor', kind: 'json', key: 'mcpServers', file: path.join(home, '.cursor', 'mcp.json'), sign: path.join(home, '.cursor'), hint: 'In Cursor: Settings > MCP, check that "marketo" is on, then start a new chat.' },
  { id: 'windsurf', name: 'Windsurf', kind: 'json', key: 'mcpServers', file: path.join(home, '.codeium', 'windsurf', 'mcp_config.json'), sign: path.join(home, '.codeium', 'windsurf'), hint: 'In Windsurf: open the MCP panel and press Refresh.' },
  // Google Antigravity (user asked 2026-12-12): the app and its command-line agent (agy) share one global file,
  // ~/.gemini/config/mcp_config.json (Antigravity docs, /docs/mcp). Its wait per tool is timeoutSeconds (180 s by default).
  {
    id: 'antigravity',
    name: 'Antigravity',
    kind: 'json',
    key: 'mcpServers',
    extra: { timeoutSeconds: TOOL_TIMEOUT_SEC },
    file: path.join(home, '.gemini', 'config', 'mcp_config.json'),
    sign: path.join(home, '.gemini', 'antigravity'),
    signs: () => [path.join(home, '.gemini', 'antigravity-cli'), ...(process.platform === 'win32' ? [path.join(localAppData(), 'Programs', 'Antigravity')] : ['/Applications/Antigravity.app'])],
    hint: 'In Antigravity: open the MCP servers panel (or /mcp in agy) and refresh; "marketo" should be listed.',
  },
  { id: 'gemini-cli', name: 'Gemini CLI', kind: 'json', key: 'mcpServers', extra: { timeout: TOOL_TIMEOUT_SEC * 1000 }, file: path.join(home, '.gemini', 'settings.json'), sign: path.join(home, '.gemini'), hint: 'Start a new Gemini CLI session (/mcp lists it).' },
  { id: 'vscode', name: 'VS Code (Copilot)', kind: 'json', key: 'servers', extra: { type: 'stdio' }, file: appConfig('Code', 'User', 'mcp.json'), sign: appConfig('Code', 'User'), hint: 'In VS Code: open Copilot Chat in Agent mode and enable "marketo" under tools.' },
  // opencode: servers sit right under "mcp", each with the program and its arguments as one list. This is the form its
  // 1.x versions use; 2.x reads it too (and 1.x before 1.19 does not know the newer "mcp.servers"). Its own wait for a
  // tool is 5 s in 1.x, so the long one is written in.
  {
    id: 'opencode',
    name: 'OpenCode',
    kind: 'json',
    key: 'mcp',
    shape: (e) => ({ type: 'local', command: [e.command, ...e.args], environment: e.env, enabled: true, timeout: TOOL_TIMEOUT_SEC * 1000 }),
    file: opencodeFile(),
    sign: opencodeDir(),
    signs: () => [path.join(home, '.opencode'), path.join(home, '.local', 'share', 'opencode')],
    hint: 'Start a new opencode session (its MCP list should show "marketo").',
  },
  // Krypt Code: OpenCode's newer settings form, servers under "mcp.servers" (what its own `mcp add` writes). Its desktop
  // app and its command line read the same file (the app's background server watches ~/.config/krypt, seen in its log
  // 2026-12-15), so they are two rows over one entry, like ChatGPT desktop and Codex (user: "like claude desktop and
  // claude code, we have krypt code GUI and CLI").
  {
    id: 'krypt-desktop',
    name: 'Krypt Code app',
    kind: 'json',
    key: 'mcp.servers',
    client: 'krypt-code',
    shape: (e) => kryptCodeServer({ command: e.command, args: e.args, env: e.env }, true),
    file: kryptCodeFile(),
    signs: kryptCodeAppDirs,
    hint: 'Start a new chat in the Krypt Code app ("marketo" is in its MCP list). It shares this setup with the krypt command.',
  },
  {
    id: 'krypt-code',
    name: 'Krypt Code CLI',
    kind: 'json',
    key: 'mcp.servers',
    shape: (e) => kryptCodeServer({ command: e.command, args: e.args, env: e.env }, true),
    file: kryptCodeFile(),
    sign: kryptCodeDir(),
    signs: () => [path.join(home, '.krypt'), path.join(home, '.local', 'share', 'krypt'), ...kryptCodeAppDirs()],
    hint: 'Start a new krypt session ("krypt mcp list" shows "marketo"). It shares this setup with the Krypt Code app.',
  },
];

const MISSING = 'The bridge script (resources/mcp/marketo-mcp.cjs) is missing from this build.';

interface Entry {
  command: string;
  args: string[];
  env: Record<string, string>;
}
const entryFor = (exe: string, shim: string, client: string): Entry => ({ command: exe, args: [shim, '--client', client], env: { ELECTRON_RUN_AS_NODE: '1' } });

// ── Claude Code (CLI) ──────────────────────────────────────────────────────
export function claudeArgs(exe: string, shim: string): string[] {
  return ['mcp', 'add', '--scope', 'user', SERVER_NAME, '-e', 'ELECTRON_RUN_AS_NODE=1', '--', exe, shim, '--client', 'claude-code'];
}

function shellQuote(s: string): string {
  if (!/[\s"'$`&|<>()^%!;]/.test(s)) return s;
  return process.platform === 'win32' ? `"${s.replace(/"/g, '""')}"` : `'${s.replace(/'/g, `'\\''`)}'`;
}

export const installCommand = (exe: string, shim: string | null): string => (shim ? `claude ${claudeArgs(exe, shim).map(shellQuote).join(' ')}` : MISSING);

const findClaude = (): Promise<string | null> => findBin('claude');

function runClaude(bin: string, args: string[]): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    const done = (err: Error | null, stdout: string, stderr: string): void => resolve({ ok: !err, out: `${stdout ?? ''}${stderr ?? ''}`.trim() || (err ? err.message : '') });
    if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin)) {
      const line = [bin, ...args].map((s) => `"${s.replace(/"/g, '""')}"`).join(' ');
      execFile('cmd.exe', ['/d', '/s', '/c', `"${line}"`], { windowsHide: true, timeout: 30_000, windowsVerbatimArguments: true }, (e, o, er) => done(e, o, er));
    } else {
      execFile(bin, args, { windowsHide: true, timeout: 30_000, env: binEnv(bin) }, (e, o, er) => done(e, o, er));
    }
  });
}

/** Claude Code is on this computer in some form (its folder or settings file exists), even when its program was not found. */
const claudeCodeHere = (): boolean => fs.existsSync(path.join(home, '.claude')) || fs.existsSync(claudeCodeFile());

/**
 * The same entry `claude mcp add --scope user` writes, put into Claude Code's settings file directly. For when its
 * program can't be found or run from here (installed somewhere unusual, or only inside the Claude desktop app).
 */
function connectClaudeFile(exe: string, shim: string): ActionResult {
  const file = claudeCodeFile();
  const cfg = readJson(file);
  if (!cfg) return { ok: false, message: `${file} couldn't be read, so it was left alone. Run this in a terminal instead: ${installCommand(exe, shim)}` };
  const servers = cfg.mcpServers && typeof cfg.mcpServers === 'object' ? (cfg.mcpServers as Record<string, unknown>) : {};
  cfg.mcpServers = { ...servers, [SERVER_NAME]: { type: 'stdio', ...entryFor(exe, shim, 'claude-code') } };
  writeWithBackup(file, `${JSON.stringify(cfg, null, 2)}\n`);
  return { ok: true, message: 'Connected Claude Code. Close it and start a new session (or run /mcp) so it picks Marketo up.' };
}

async function connectClaudeCode(exe: string, shim: string): Promise<ActionResult> {
  const bin = await findClaude();
  if (bin) {
    let r = await runClaude(bin, claudeArgs(exe, shim));
    if (!r.ok && /already exists/i.test(r.out)) {
      await runClaude(bin, ['mcp', 'remove', '--scope', 'user', SERVER_NAME]);
      r = await runClaude(bin, claudeArgs(exe, shim));
    }
    if (r.ok) return { ok: true, message: 'Connected Claude Code. Start a new Claude Code session (or run /mcp).' };
    // Its own command failed: write the same entry ourselves, and say why only if that fails too.
    const viaFile = connectClaudeFile(exe, shim);
    return viaFile.ok ? viaFile : { ok: false, message: `claude mcp add failed: ${r.out.slice(0, 300)}` };
  }
  if (!claudeCodeHere()) return { ok: false, message: 'Claude Code was not found on this computer. Install it (claude.com/claude-code), open it once and sign in, then press Connect again.' };
  return connectClaudeFile(exe, shim);
}

// ── Config files ───────────────────────────────────────────────────────────
function readText(file: string): string | null {
  try {
    return fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  } catch {
    return null;
  }
}

function writeWithBackup(file: string, text: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && !fs.existsSync(`${file}.before-marketo`)) fs.copyFileSync(file, `${file}.before-marketo`);
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

/** The file's JSON, {} when it doesn't exist or is empty, null when it can't be parsed (comments, syntax error). */
function readJson(file: string): Record<string, unknown> | null {
  const text = readText(file);
  if (text === null || !text.trim()) return {};
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The entry as this app's settings file holds it. */
const shaped = (c: ClientDef, e: Entry): Record<string, unknown> => (c.shape ? c.shape(e) : { ...(c.extra ?? {}), ...e });

/** The object at a dotted key ("mcp.servers"), when it is one. */
function objAt(cfg: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  let at: unknown = cfg;
  for (const k of key.split('.')) at = at && typeof at === 'object' && !Array.isArray(at) ? (at as Record<string, unknown>)[k] : undefined;
  return at && typeof at === 'object' && !Array.isArray(at) ? (at as Record<string, unknown>) : undefined;
}

/** That object, made (with the ones above it) when it is not there yet. */
function objMade(cfg: Record<string, unknown>, key: string): Record<string, unknown> {
  let at = cfg;
  for (const k of key.split('.')) {
    const next = at[k];
    at = (at[k] = next && typeof next === 'object' && !Array.isArray(next) ? next : {}) as Record<string, unknown>;
  }
  return at;
}

const jsonBlock = (c: ClientDef, e: Entry): string => {
  const out: Record<string, unknown> = {};
  objMade(out, c.key!)[SERVER_NAME] = shaped(c, e);
  return JSON.stringify(out, null, 2);
};

/**
 * The settings files to write for an app. Claude Desktop from the Store reads the copy inside its package folder, so
 * that one is written (and the usual one too when its folder is there: an older install may still read it).
 */
function filesOf(c: ClientDef): string[] {
  // (opencode's and Krypt Code's files are looked up each time: the user may have made the other one since.)
  if (c.id === 'opencode') return [opencodeFile()];
  if (c.id === 'krypt-code' || c.id === 'krypt-desktop') return [kryptCodeFile()];
  if (c.id !== 'claude-desktop') return [c.file];
  const store = claudeStoreDirs().map((d) => path.join(d, path.basename(c.file)));
  return store.length ? [...store, ...(fs.existsSync(path.dirname(c.file)) ? [c.file] : [])] : [c.file];
}

function connectJson(c: ClientDef, e: Entry): ActionResult {
  let wrote = 0;
  let bad = '';
  for (const file of filesOf(c)) {
    const cfg = readJson(file);
    if (!cfg) {
      bad = file;
      continue;
    }
    objMade(cfg, c.key!)[SERVER_NAME] = shaped(c, e);
    writeWithBackup(file, `${JSON.stringify(cfg, null, 2)}\n`);
    wrote++;
  }
  if (!wrote) return { ok: false, message: `${bad || c.file} couldn't be read as JSON (it may have comments), so it was left alone. Add this to it by hand:\n${jsonBlock(c, e)}` };
  return { ok: true, message: `Connected ${c.name}. ${c.hint}` };
}

function disconnectJson(c: ClientDef, key = c.key!): ActionResult {
  for (const file of filesOf(c)) {
    const cfg = readJson(file);
    if (!cfg) return { ok: false, message: `${file} couldn't be read as JSON. Remove the "${SERVER_NAME}" entry by hand.` };
    const servers = objAt(cfg, key);
    if (servers && SERVER_NAME in servers) {
      delete servers[SERVER_NAME];
      writeWithBackup(file, `${JSON.stringify(cfg, null, 2)}\n`);
    }
  }
  return { ok: true, message: `Removed from ${c.name}.` };
}

const TOML_HEAD = new RegExp(`^\\s*\\[mcp_servers\\.${SERVER_NAME}(\\.[^\\]]+)?\\]\\s*$`);

/** The TOML text without our own tables. */
function stripToml(text: string): string {
  const out: string[] = [];
  let skipping = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) skipping = TOML_HEAD.test(line);
    if (!skipping) out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd();
}

// Codex's own defaults are 10 s to start a server and 60 s for one tool call: the bridge may open the hub first, and
// the long tools take minutes. (Scheduled Codex runs also pass the tool approval setting on their command line.)
const tomlBlock = (e: Entry): string =>
  [`[mcp_servers.${SERVER_NAME}]`, `command = ${JSON.stringify(e.command)}`, `args = [${e.args.map((a) => JSON.stringify(a)).join(', ')}]`, 'startup_timeout_sec = 60', `tool_timeout_sec = ${TOOL_TIMEOUT_SEC}`, '', `[mcp_servers.${SERVER_NAME}.env]`, ...Object.entries(e.env).map(([k, v]) => `${k} = ${JSON.stringify(v)}`)].join('\n');

function connectToml(c: ClientDef, e: Entry): ActionResult {
  const rest = stripToml(readText(c.file) ?? '');
  writeWithBackup(c.file, `${rest ? `${rest}\n\n` : ''}${tomlBlock(e)}\n`);
  return { ok: true, message: `Connected ${c.name}. ${c.hint}` };
}

/**
 * The entry still starts the bridge: its program and script are there. An app moved, reinstalled elsewhere or opened
 * from a disk image (macOS gives it a new random path each launch) leaves a dead path behind, and the AI app then
 * starts with no Marketo tools while this said "connected". Paths we can't read are taken as fine.
 */
function entryAlive(e: unknown): boolean {
  if (!e || typeof e !== 'object') return true;
  const raw = e as { command?: unknown; args?: unknown };
  // (opencode keeps the program and its arguments in one list.)
  const command = Array.isArray(raw.command) ? (raw.command[0] as unknown) : raw.command;
  const args = Array.isArray(raw.command) ? (raw.command.slice(1) as unknown[]) : raw.args;
  if (typeof command === 'string' && path.isAbsolute(command) && !fs.existsSync(command)) return false;
  const shim = Array.isArray(args) ? args.find((a): a is string => typeof a === 'string' && /marketo-mcp\.c?js$/i.test(a)) : undefined;
  return !shim || !path.isAbsolute(shim) || fs.existsSync(shim);
}

/** Our table's command and args in a TOML file (written by tomlBlock as JSON-style strings). */
function tomlEntry(text: string): { command?: unknown; args?: unknown } {
  const out: { command?: unknown; args?: unknown } = {};
  let mine = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*\[/.test(line)) mine = new RegExp(`^\\s*\\[mcp_servers\\.${SERVER_NAME}\\]\\s*$`).test(line);
    const m = mine ? /^\s*(command|args)\s*=\s*(.+?)\s*$/.exec(line) : null;
    if (!m) continue;
    try {
      out[m[1] as 'command' | 'args'] = JSON.parse(m[2]) as unknown;
    } catch {
      /* written by hand in another form: not checked */
    }
  }
  return out;
}

function isConnected(c: ClientDef): boolean {
  if (c.kind === 'toml') {
    const text = readText(c.file) ?? '';
    return text.split(/\r?\n/).some((l) => TOML_HEAD.test(l)) && entryAlive(tomlEntry(text));
  }
  return filesOf(c).some((file) => {
    const cfg = readJson(file);
    const servers = cfg ? objAt(cfg, c.kind === 'claude-cli' ? 'mcpServers' : c.key!) : undefined;
    return !!servers && SERVER_NAME in servers && entryAlive(servers[SERVER_NAME]);
  });
}

/** The AI apps whose settings hold a server of this name (Krypt Editor's, say), one name per settings file. */
export function clientsWith(name: string): string[] {
  const esc = name.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
  const head = new RegExp(`^\\s*\\[\\s*mcp_servers\\.(?:"${esc}"|${esc})(\\.[^\\]]+)?\\s*\\]`);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const c of CLIENTS) {
    const has =
      c.kind === 'toml'
        ? (readText(c.file) ?? '').split(/\r?\n/).some((l) => head.test(l))
        : filesOf(c).some((file) => {
            const cfg = readJson(file);
            const servers = cfg ? objAt(cfg, c.kind === 'claude-cli' ? 'mcpServers' : c.key!) : undefined;
            return !!servers && name in servers;
          });
    if (!has || seen.has(c.file)) continue;
    seen.add(c.file);
    out.push(c.name);
  }
  return out;
}

/** A server's own entry in Claude Code's settings (how that app starts it), when it is there. */
export function claudeServer(name: string): { command: string; args: string[] } | null {
  const c = CLIENTS.find((x) => x.kind === 'claude-cli');
  const e = (c && (readJson(c.file)?.mcpServers as Record<string, { command?: unknown; args?: unknown }> | undefined))?.[name];
  return e && typeof e.command === 'string' && Array.isArray(e.args) ? { command: e.command, args: e.args.map(String) } : null;
}

// ── Public ─────────────────────────────────────────────────────────────────
export function listClients(_exe: string, _shim: string | null): ClientInfo[] {
  return CLIENTS.map((c) => ({ id: c.id, name: c.name, configPath: filesOf(c)[0], detected: (!!c.sign && fs.existsSync(c.sign)) || !!c.signs?.().some((d) => fs.existsSync(d)), connected: isConnected(c), hint: c.hint }));
}

export async function connectClient(id: string, exe: string, shim: string | null): Promise<ActionResult> {
  const c = CLIENTS.find((x) => x.id === id);
  if (!c) return { ok: false, message: `Unknown app "${id}".` };
  if (!shim) return { ok: false, message: MISSING };
  // An app installed since the last search is looked for again.
  forgetBins();
  try {
    if (c.kind === 'claude-cli') return await connectClaudeCode(exe, shim);
    const e = entryFor(exe, shim, c.client ?? c.id);
    return c.kind === 'toml' ? connectToml(c, e) : connectJson(c, e);
  } catch (e) {
    return { ok: false, message: `Couldn't update ${c.file}: ${(e as Error).message}` };
  }
}

export async function disconnectClient(id: string): Promise<ActionResult> {
  const c = CLIENTS.find((x) => x.id === id);
  if (!c) return { ok: false, message: `Unknown app "${id}".` };
  try {
    if (c.kind === 'claude-cli') {
      const bin = await findClaude();
      const r = bin ? await runClaude(bin, ['mcp', 'remove', '--scope', 'user', SERVER_NAME]) : { ok: false, out: '' };
      if (r.ok && !isConnected(c)) return { ok: true, message: 'Removed from Claude Code.' };
      // Its program was not found, failed, or left the entry: take the entry out of its settings file ourselves.
      return disconnectJson(c, 'mcpServers');
    }
    if (c.kind === 'toml') {
      const text = readText(c.file);
      if (text !== null) writeWithBackup(c.file, `${stripToml(text)}\n`);
      return { ok: true, message: `Removed from ${c.name}.` };
    }
    return disconnectJson(c);
  } catch (e) {
    return { ok: false, message: `Couldn't update ${c.file}: ${(e as Error).message}` };
  }
}

/** The block for any MCP client that isn't listed (most use this "mcpServers" shape). */
export function genericConfig(exe: string, shim: string | null): string {
  if (!shim) return MISSING;
  return JSON.stringify({ mcpServers: { [SERVER_NAME]: entryFor(exe, shim, 'mcp-client') } }, null, 2);
}
