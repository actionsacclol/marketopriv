// Glue between the MCP server (index.ts), the main-process store tools
// (tools.ts) and the renderer that previews/renders reels
// (src/render/agentTools.ts via window.marketo.mcp.serve).

import { app, BrowserWindow, ipcMain, powerSaveBlocker } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { McpStatus, McpToolResult, UiFocus } from '../../shared/types';
import { startMcp, type McpHandle, type ToolOutcome } from './index';
import { MAIN_HANDLERS, TOOLS, checkRendererArgs } from './tools';
import { connectClient, disconnectClient, genericConfig, installCommand, listClients } from './clients';
import * as instance from '../instance';
import * as store from '../store';
import * as disk from '../disk';

interface HostDeps {
  getMainWindow: () => BrowserWindow | null;
  showMainWindow: () => BrowserWindow;
  focus: (f: UiFocus) => void;
  isEnabled: () => boolean;
  setEnabled: (on: boolean) => void;
  log: (level: 'info' | 'warn' | 'error', message: string) => void;
  /** Added to the pipe name so a development copy doesn't collide with the installed hub. */
  pipeSuffix?: string;
  /** An autopilot run is working right now (checked on every Kip call: a run can start in the middle of his message). */
  runGoing?: () => boolean;
}

const READY_TIMEOUT_MS = 30_000;
/** A page that has not put its tools up after this long is loaded again (at most once per REPAIR_GAP_MS). */
const REPAIR_AFTER_MS = 12_000;
const REPAIR_GAP_MS = 120_000;
/** What the hub is called when it runs a tool itself (the window does not change page for it, like for Kip). */
export const HUB_CLIENT = 'Kip';

/** What belongs to an autopilot run while it works: Kip is refused these until it ends (his instructions say the same). */
const RUN_ONLY = (name: string): boolean => name.startsWith('browser_') || name === 'get_today' || name === 'mark_posted' || name === 'post_short' || name === 'render_reel';

/**
 * Claude Code refuses a tool result over 25,000 tokens (MAX_MCP_OUTPUT_TOKENS), and every AI pays for it in full: a read
 * tool's text is cut well before that (the lists put the newest first, so the oldest go).
 */
const READ_TEXT_CAP = 60_000;
const capRead = (r: ToolOutcome): ToolOutcome =>
  r.text.length > READ_TEXT_CAP ? { ...r, text: `${r.text.slice(0, READ_TEXT_CAP)}\n… (${(r.text.length - READ_TEXT_CAP).toLocaleString('en-US')} more characters left out: ask for less, with a limit, an offset or one item)` } : r;

function shimPath(): string | null {
  const p = app.isPackaged ? path.join(process.resourcesPath, 'resources', 'mcp', 'marketo-mcp.cjs') : path.join(app.getAppPath(), 'resources', 'mcp', 'marketo-mcp.cjs');
  return fs.existsSync(p) ? p : null;
}

/** Tools the hub runs for itself in its window; no AI is offered these (auto_clip: electron/autoClips.ts). */
const HUB_ONLY = new Set(['auto_clip']);

type HubRun = (name: string, args: unknown, onProgress?: (fraction: number, message: string) => void) => Promise<ToolOutcome>;
let hubRun: HubRun | null = null;
/** Run a tool as the hub itself (the same code an AI's call runs), also while agent access is switched off. */
/** Tools running in the hub window right now, and when one last started (for the memory safety net). */
let toolsNow = (): { running: number; last: number } => ({ running: 0, last: 0 });
export const windowTools = (): { running: number; last: number } => toolsNow();
export const runHubTool: HubRun = (name, args, onProgress) => (hubRun ? hubRun(name, args, onProgress) : Promise.resolve({ ok: false, text: 'The hub is still starting.' }));

export async function startAgentHost(deps: HostDeps): Promise<McpHandle | null> {
  let readyFor: number | null = null;
  const readyWaiters: Array<() => void> = [];
  let nextRid = 1;
  const pending = new Map<number, { resolve: (r: ToolOutcome) => void; progress: (f: number, m: string) => void; wc: number }>();

  const failPending = (wcId: number, why: string): void => {
    for (const [rid, p] of pending) {
      if (p.wc !== wcId) continue;
      pending.delete(rid);
      p.resolve({ ok: false, text: why });
    }
  };

  ipcMain.on('mcp:ready', (e, on: boolean) => {
    const wc = e.sender;
    if (on) {
      readyFor = wc.id;
      readyWaiters.splice(0).forEach((f) => f());
      const reset = (): void => {
        if (readyFor === wc.id) readyFor = null;
        failPending(wc.id, 'Krypt Marketo reloaded while running this tool. Retry it.');
      };
      wc.once('did-start-loading', reset);
      wc.once('render-process-gone', reset);
      wc.once('destroyed', reset);
    } else if (readyFor === wc.id) {
      readyFor = null;
    }
  });
  ipcMain.on('mcp:result', (_e, rid: number, result: McpToolResult) => {
    const p = pending.get(rid);
    if (!p) return;
    pending.delete(rid);
    p.resolve({ ok: !!result?.ok, text: String(result?.text ?? ''), images: result?.images });
  });
  ipcMain.on('mcp:progress', (_e, rid: number, fraction: number, message: string) => {
    pending.get(rid)?.progress(Number(fraction), String(message ?? ''));
  });

  /** Wait for the page to say its tools are up; false when it did not within the time. */
  const waitReady = (ms: number): Promise<boolean> =>
    new Promise<boolean>((resolve) => {
      const done = (): void => {
        clearTimeout(t);
        resolve(true);
      };
      const t = setTimeout(() => {
        const i = readyWaiters.indexOf(done);
        if (i >= 0) readyWaiters.splice(i, 1);
        resolve(false);
      }, ms);
      readyWaiters.push(done);
    });
  let lastRepair = 0;
  const executor = async (): Promise<BrowserWindow> => {
    const win = deps.getMainWindow() ?? deps.showMainWindow();
    const ready = (): boolean => readyFor !== null && readyFor === win.webContents.id;
    if (ready()) return win;
    if ((await waitReady(REPAIR_AFTER_MS)) || ready()) return win;
    // The page is up but its tools are not (an error tore the app's screen down): every video tool then failed after
    // 30 seconds, again and again, until the user restarted the app. Load the page again, once, and wait for it.
    if (!win.isDestroyed() && !win.webContents.isLoading() && process.uptime() > 40 && Date.now() - lastRepair > REPAIR_GAP_MS) {
      lastRepair = Date.now();
      deps.log('warn', "the hub window's page was not answering tools: loading it again");
      win.webContents.reload();
    }
    if ((await waitReady(READY_TIMEOUT_MS)) || ready()) return win;
    throw new Error('The hub window didn\'t become ready in time. Retry in a moment.');
  };

  // While tools run, the window works at full speed even when it is minimized or covered by Chrome: Chromium slows a
  // background page's timers to once a second (later once a minute), and a still picture that waits in 20 ms steps
  // then takes over a minute. On a Mac the app is also kept out of App Nap, which slows the paced clicks and keys.
  // Both go back to normal a little after the last tool, so the idle hub stays as quiet as before.
  let lastWork = 0;
  let fullSpeed: BrowserWindow | null = null;
  let awake: number | null = null;
  const working = (win: BrowserWindow | null): void => {
    lastWork = Date.now();
    if (process.platform === 'darwin' && awake === null) awake = powerSaveBlocker.start('prevent-app-suspension');
    if (win && !win.isDestroyed() && fullSpeed !== win) {
      win.webContents.setBackgroundThrottling(false);
      fullSpeed = win;
    }
  };
  toolsNow = () => ({ running: pending.size, last: lastWork });
  setInterval(() => {
    if (pending.size || Date.now() - lastWork < 90_000) return;
    if (awake !== null) {
      powerSaveBlocker.stop(awake);
      awake = null;
    }
    if (fullSpeed && !fullSpeed.isDestroyed()) fullSpeed.webContents.setBackgroundThrottling(true);
    fullSpeed = null;
  }, 30_000);

  /** Send a tool to the window and wait for its answer. */
  const inWindow = async (name: string, args: unknown, client: string, onProgress: (fraction: number, message: string) => void, signal?: AbortSignal): Promise<ToolOutcome> => {
    // Almost no room on the disk: a video written now would be cut off half-way.
    const full = await disk.stopFor(name, store.get().settings.outputDir).catch(() => null);
    if (full) return { ok: false, text: full };
    working(deps.getMainWindow());
    const win = await executor();
    working(win);
    const rid = nextRid++;
    return new Promise<ToolOutcome>((resolve) => {
      pending.set(rid, { resolve, progress: onProgress, wc: win.webContents.id });
      signal?.addEventListener('abort', () => !win.isDestroyed() && win.webContents.send('mcp:cancel', rid), { once: true });
      win.webContents.send('mcp:call', { rid, tool: name, args, client });
    });
  };
  hubRun = async (name, args, onProgress = () => {}) => {
    const def = TOOLS.find((t) => t.name === name);
    if (!def && !HUB_ONLY.has(name)) return { ok: false, text: `Unknown tool ${name}` };
    try {
      if (def?.where === 'main') return await MAIN_HANDLERS[name](args as never, { focus: () => undefined, client: HUB_CLIENT });
      if (def) checkRendererArgs(name, args);
      return await inWindow(name, args, HUB_CLIENT, onProgress);
    } catch (e) {
      return { ok: false, text: (e as Error).message };
    }
  };

  const exe = process.execPath;
  const shim = shimPath();
  // Unpackaged: electron.exe + the app folder relaunches a *built* hub. In
  // dev-server mode there's nothing standalone to launch.
  const devServer = !!process.env.VITE_DEV_SERVER_URL;
  const appExePath = app.isPackaged ? exe : devServer ? null : exe;
  // Another profile's window (multi-instance mode) is started again as itself.
  const appArgs = [...(app.isPackaged || devServer ? [] : [app.getAppPath()]), ...(instance.INSTANCE ? [`--profile=${instance.INSTANCE}`] : [])];
  const cmd = installCommand(exe, shim);

  const broadcast = (s: McpStatus): void => {
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('mcp:status', s);
  };

  let handle: McpHandle | null = null;
  try {
    handle = await startMcp({
      userData: app.getPath('userData'),
      pipeSuffix: deps.pipeSuffix,
      version: app.getVersion(),
      shimPath: shim,
      exePath: exe,
      appExePath,
      appArgs,
      installCommand: cmd,
      isEnabled: deps.isEnabled,
      onStatus: broadcast,
      log: deps.log,
      runTool: async (name, args, client, onProgress, signal) => {
        const def = TOOLS.find((t) => t.name === name);
        if (!def) return { ok: false, text: `Unknown tool ${name}` };
        working(deps.getMainWindow());
        if (client === 'Kip' && RUN_ONLY(name) && deps.runGoing?.())
          return { ok: false, text: `An autopilot run is working in this hub right now and ${name} belongs to it (the browser tabs, today's plan, posting, rendering). Do not call browser_*, get_today, mark_posted or render_reel until the run ends; tell the user this part has to wait for the run to end. Reading numbers, the queue, ideas, styles and settings is fine.` };
        try {
          if (def.where === 'main') {
            const full = await disk.stopFor(name, store.get().settings.outputDir).catch(() => null);
            if (full) return { ok: false, text: full };
            const r = await MAIN_HANDLERS[name](args as never, { focus: client === 'Kip' && name !== 'show' ? () => undefined : deps.focus, client });
            return def.kind === 'read' ? capRead(r) : r;
          }
          checkRendererArgs(name, args);
        } catch (e) {
          return { ok: false, text: (e as Error).message };
        }
        return inWindow(name, args, client, onProgress, signal);
      },
    });
  } catch (e) {
    deps.log('error', `MCP: failed to start: ${(e as Error).message}`);
  }

  const emptyStatus = (): McpStatus => ({ enabled: deps.isEnabled(), listening: false, error: 'The agent server failed to start (see the log).', clients: [], activity: [], shimPath: shim, exePath: exe, toolCount: 0, installCommand: cmd });
  ipcMain.handle('mcp:status', () => handle?.status() ?? emptyStatus());
  ipcMain.handle('mcp:setEnabled', (_e, on: boolean) => {
    deps.setEnabled(!!on);
    const s = handle?.status() ?? emptyStatus();
    broadcast(s);
    return s;
  });
  ipcMain.handle('mcp:clients', () => listClients(exe, shim));
  ipcMain.handle('mcp:connect', (_e, id: string) => connectClient(String(id), exe, shim));
  ipcMain.handle('mcp:disconnect', (_e, id: string) => disconnectClient(String(id)));
  ipcMain.handle('mcp:genericConfig', () => genericConfig(exe, shim));
  return handle;
}
