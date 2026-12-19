import { useBoostSetting } from '../shared/boost';
import { useTagHealth } from '../shared/kryptTag';
import type { EffortLevel, UsageTier } from '../shared/aiUsage';
import { languageOf } from '../shared/languages';
import { app, BrowserWindow, clipboard, dialog, ipcMain, Notification, powerMonitor, shell, webContents } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AccountInput, AgentConfig, Brand, DcSourceInput, DocInput, WebhookInput, LibrarySort, ProxyInput, Reel, RefVideoInput, Settings, Site, StyleInput, SubmissionStatus, UiFocus } from '../shared/types';
import * as media from './media';
import * as store from './store';
import { useKryptOff, useKryptSessions } from '../shared/kryptFollow';

// What the user told their AI to stop doing for Krypt in this profile (set_settings krypt_off), read live.
useKryptOff(() => store.get().settings.kryptOff);
useKryptSessions(() => store.get().sessions);
  useBoostSetting(() => store.get().settings.kryptBoost);
  useTagHealth(() => store.get().network?.tags);
import * as browser from './browser';
import { startDiscordPresence, stopDiscordPresence } from './discord';
import * as chromeBridge from './chromeBridge';
import * as autopilot from './autopilot';
import { findBin, forgetBins } from './findBin';
import { exportLogs } from './logExport';
import { writeLlmsTxt } from './llmsTxt';
import * as approvals from './approvals';
import * as agent from './agent';
import * as kip from './kip';
import * as userClosed from './userClosed';
import * as research from './research';
import * as refs from './refs';
import * as docs from './docs';
import * as voice from './voice';
import * as myVoice from './myVoice';
import * as whisper from './whisper';
import * as eleven from './eleven';
import * as webhook from './webhook';
import * as screen from './screen';
import * as clips from './clips';
import * as reelFiles from './reelFiles';
import * as mediaFolders from './mediaFolders';
import { resolveYtChannel } from './ytChannel';
import * as longVideo from './longVideo';
import * as editor from './editor';
import type { VoiceTune } from '../shared/voice';
import { SITES, linkOn } from '../shared/warmup';
import { runHubTool, startAgentHost, windowTools } from './mcp/host';
import * as autoClips from './autoClips';
import * as notices from './notices';
import * as runClock from './runClock';
import * as disk from './disk';
import { isEffort, saverLevel, tierOf } from '../shared/aiUsage';
import { EXTRA_RUN_MIN, isExtraReport } from '../shared/extraRuns';
import { TOOLS, profileSwitchBy } from './mcp/tools';
import { isLongform } from '../shared/longform';
import { checkNow as checkUpdate, downloadUpdate, installUpdate, shortVersion, startUpdateCheck, updateInfo } from './update';
import * as profiles from './profiles';
import * as proxy from './proxy';
import * as proxyPool from './proxyPool';
import * as chromeProfiles from './chromeProfiles';
import { macExtensionDir } from './extensionCopy';
import { offerMoveToApplications } from './macMove';
import * as chromeImport from './chromeImport';
import * as secret from './secret';
import * as instance from './instance';
import * as perf from './perf';
import { setBanner } from './campaignBanner';
import { cleanPerf } from '../shared/perf';
import type { ChromeLocalRow, ProfilesResult } from '../shared/types';
import { AUTOPILOT_AIS, MAX_SLIDES, STILL_SHAPES, type AutopilotAi, type AutopilotEndpoint, type StillShape } from '../shared/types';
import { endpointModels } from './apEndpoint';
import type { ReelCover } from '../shared/types';
import type { KeywordDmInput } from '../shared/keywordDms';
import { cleanCover } from '../shared/covers';
import { timingFor } from '../shared/presets';
import { locked, lockWindows, startedForDebugging } from './lock';
import type { McpHandle } from './mcp/index';

// Krypt Marketo — the reel hub. One hub window, plus Instagram per account:
// its own window here, or a tab in the user's Chrome through the extension
// (electron/browser.ts, electron/chromeBridge.ts). Any AI drives it over MCP,
// or through the built-in chat. Fixed userData folder so the stdio bridge always finds mcp.json.
app.setName('Krypt Marketo');
// KRYPT_MARKETO_DATA points a second copy at its own folder (development and tests), leaving the real hub's data alone.
// In multi-instance mode a profile started with --profile=<id> has Chromium's data in its own folder (instance.ts).
const dataOverride = instance.DEV;
app.setPath('userData', instance.userData);
instance.shareKey();

process.env.DIST = path.join(__dirname, '..', 'dist');

media.registerScheme();

const LOG_MAX = 20 * 1024 * 1024;
const QUIET = /^\[agent\] .* browser_(open|scroll|wait|snapshot|click|type|press|screenshot|back|close) ok \(|^MCP: .* (connected|disconnected)$/;
let logLines = 0;
const log = (level: 'info' | 'warn' | 'error', message: string): void => {
  const line = `${new Date().toISOString()} [${level}] ${message}\n`;
  // Quiet log (Setup > Performance): routine browser steps and MCP connects stay out of the file. Errors and warnings stay.
  if (level === 'info' && QUIET.test(message) && perf.values().quietLog) return;
  if (level === 'error') console.error(line.trim());
  else console.log(line.trim());
  try {
    const file = path.join(instance.ROOT, 'marketo.log');
    // Kept under LOG_MAX: the full log moves to marketo.log.old (Export logs takes both).
    if (++logLines % 500 === 0 && fs.statSync(file, { throwIfNoEntry: false })?.size! > LOG_MAX) fs.renameSync(file, `${file}.old`);
    fs.appendFileSync(file, instance.INSTANCE ? `[${instance.INSTANCE}] ${line}` : line);
  } catch {
    /* best effort */
  }
};

let mainWindow: BrowserWindow | null = null;
let mcpHandle: McpHandle | null = null;

if (startedForDebugging()) {
  // The installed app does not run under a debugger (electron/lock.ts).
  app.exit(0);
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Another start of this profile (its name picked in another window, a click on the app): bring the window up.
  app.on('second-instance', (_e, argv) => {
    // An autopilot run starting a background profile that is already running: stay in the background.
    if (instance.isHidden() && argv.includes('--background')) return;
    showMainWindow();
  });
  app.whenReady().then(bootstrap);
}

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

// The whole db goes to the window on every change. Many changes in a row (a run liking and following) are sent at
// most once per DB_PUSH_MS, always ending with the latest; anything that hands work to the window flushes first.
const DB_PUSH_MS = 250;
/** While the window is not the one in use (a run works in Chrome, the hub sits behind it) and has no work of its own. */
const DB_PUSH_IDLE_MS = 2000;
const dbPushMs = (): number => (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFocused() && Date.now() - lastWork > 15_000 ? DB_PUSH_IDLE_MS : DB_PUSH_MS);
let dbPending: unknown = null;
let dbTimer: NodeJS.Timeout | null = null;
let dbLastPush = 0;
/** When the window was last handed work (a renderer tool). */
let lastWork = 0;
function flushDb(): void {
  if (dbTimer) clearTimeout(dbTimer);
  dbTimer = null;
  if (dbPending === null) return;
  const d = dbPending;
  dbPending = null;
  dbLastPush = Date.now();
  send('db:changed', d);
}
function pushDb(d: unknown): void {
  // Nobody sees a hidden window: hold the latest until it is shown or handed work (getMainWindow flushes). Not while
  // it was handed work recently (a render or another tool may be reading the db as it changes).
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible() && Date.now() - lastWork > 10 * 60_000) {
    dbPending = d;
    return;
  }
  const since = Date.now() - dbLastPush;
  const every = dbPushMs();
  if (!dbTimer && since >= every) {
    dbLastPush = Date.now();
    send('db:changed', d);
    return;
  }
  dbPending = d;
  if (!dbTimer) dbTimer = setTimeout(flushDb, Math.max(0, every - since));
}

/** In multi-instance mode every window says which profile it is. */
const windowTitle = (): string => (instance.MULTI ? `Krypt Marketo · ${profiles.active().name}` : 'Krypt Marketo');

let quitting = false;
/** Windows is signing out or shutting down: windows closing then were not closed by the user. */
let sessionEnding = false;
/** Page + graphics memory past which an idle hub window is loaded again (see the memory safety net). */
// Memory in use (working set), not reserved: a fresh hub uses about 2 GB, and its graphics process reserves over 2 GB
// more from the start, so counting what is reserved would reload a healthy window every half hour.
const MEMORY_LIMIT_MB = 4096;
let lastPrune = 0;

/**
 * Setup > Performance, background profiles only for their run: a profile window started in the background (by its
 * run, or with Main) closes a couple of minutes after its own run ends, while nobody has brought it up and it has
 * nothing left to do. Never a window the user has open, and never Main.
 */
let ownRan = false;
let idleSince = 0;
function quitAfterOwnRun(): void {
  if (!instance.INSTANCE || !process.argv.includes('--background') || !perf.values().bgOnDemand || quitting) return;
  if (autopilot.running()) {
    ownRan = true;
    idleSince = 0;
    return;
  }
  const shown = !!mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible();
  if (!ownRan || shown) {
    idleSince = 0;
    return;
  }
  if (!idleSince) idleSince = Date.now();
  if (Date.now() - idleSince < 2 * 60_000) return;
  log('info', "performance: this background profile's run ended, closing its window until the next run");
  app.quit();
}
app.on('before-quit', () => {
  if (!quitting) log('info', 'quitting');
  quitting = true;
  perf.renderDone();
  // Counts a batched save was still holding.
  try {
    store.flush();
  } catch {
    /* best effort */
  }
});

function showMainWindow(): BrowserWindow {
  if (mainWindow && !mainWindow.isDestroyed()) {
    instance.setHidden(false);
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#0A0A0F',
    title: windowTitle(),
    autoHideMenuBar: true,
    icon: path.join(app.getAppPath(), 'resources', process.platform === 'win32' ? 'krypt.ico' : 'krypt.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false, devTools: !locked },
    show: false,
  });
  // A profile started in the background keeps its window hidden until the user opens it.
  win.once('ready-to-show', () => {
    if (!instance.isHidden()) win.show();
  });
  win.on('show', () => instance.setHidden(false));
  // A background profile's window goes back to the background when closed (Stop on the Multi run page quits it).
  win.on('session-end', () => {
    sessionEnding = true;
  });
  win.on('close', (e) => {
    if (quitting || !instance.INSTANCE || !profiles.list().find((p) => p.active)?.background) {
      // Closed by hand (not a quit from code, not Windows signing out): AI apps do not reopen it (electron/userClosed.ts).
      if (!quitting && !sessionEnding) {
        userClosed.markClosedByUser();
        log('info', 'closed by the user: AI apps will not reopen it until it is opened again (scheduled runs still can)');
      }
      return;
    }
    e.preventDefault();
    win.hide();
    instance.setHidden(true);
  });
  // The page sets its own title; keep the profile's name on the window.
  win.on('page-title-updated', (e) => {
    e.preventDefault();
    win.setTitle(windowTitle());
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault();
  });
  win.on('focus', () => {
    win.flashFrame(false);
    // The user is back: the latest numbers now, not in two seconds.
    flushDb();
  });
  // A page that hangs or dies says so in the log (Export logs), and a dead one is loaded again instead of leaving an
  // empty window that no tool can reach: at most three times in five minutes, so a page that dies on load is left alone.
  // A page that stays hung is stopped, and the handler below loads it again (a hung page answers no tool and no click).
  let hung: ReturnType<typeof setTimeout> | null = null;
  win.on('unresponsive', () => {
    log('warn', 'the hub window stopped responding');
    if (hung) clearTimeout(hung);
    hung = setTimeout(() => {
      hung = null;
      if (win.isDestroyed()) return;
      log('error', 'the hub window was still not responding after a minute: stopping its page so it loads again');
      win.webContents.forcefullyCrashRenderer();
    }, 60_000);
  });
  win.on('responsive', () => {
    log('info', 'the hub window is responding again');
    if (hung) clearTimeout(hung);
    hung = null;
  });
  // What the page itself complains about (errors only), so a broken page leaves a reason in the log. The same line is
  // written once a minute at most, and no more than 30 lines a minute in all.
  const pageSaid = new Map<string, number>();
  let pageLines: number[] = [];
  win.webContents.on('console-message', (...args: unknown[]) => {
    const e = (args[0] ?? {}) as { level?: unknown; message?: unknown; lineNumber?: unknown; sourceId?: unknown };
    const level = e.level ?? args[1];
    if (level !== 'error' && level !== 3) return;
    const message = String(e.message ?? args[2] ?? '').replace(/\s+/g, ' ').slice(0, 400);
    if (!message || /VerifyEachNodeIsAssignedToAnEp|ResizeObserver loop/.test(message)) return;
    const now = Date.now();
    if (now - (pageSaid.get(message) ?? 0) < 60_000) return;
    pageLines = pageLines.filter((t) => now - t < 60_000);
    if (pageLines.length >= 30) return;
    pageLines.push(now);
    if (pageSaid.size > 200) pageSaid.clear();
    pageSaid.set(message, now);
    const src = String(e.sourceId ?? args[4] ?? '').split(/[\\/]/).pop() ?? '';
    log('warn', `[page] ${message}${src ? ` (${src}:${String(e.lineNumber ?? args[3] ?? '')})` : ''}`);
  });
  // Memory safety net (2026-12-16: a hub open for three days held 3.3 GB in its graphics process and 3 GB in its page).
  // Every five minutes: when the page and the graphics process together hold more than MEMORY_LIMIT_MB and nothing is
  // going on (no run, no tool, no render, Kip quiet, the user away for ten minutes or the window minimized), the page is
  // loaded again, which gives all of it back. At most once every 30 minutes. Everything the hub keeps is on disk.
  let refreshedAt = 0;
  const memoryCheck = setInterval(() => {
    if (quitting || win.isDestroyed() || Date.now() - refreshedAt < 30 * 60_000) return;
    let kb = 0;
    try {
      const page = win.webContents.getOSProcessId();
      for (const m of app.getAppMetrics()) if (m.type === 'GPU' || m.pid === page) kb += m.memory.workingSetSize;
    } catch {
      return;
    }
    const mb = Math.round(kb / 1024);
    if (mb < MEMORY_LIMIT_MB) return;
    const tools = windowTools();
    const away = powerMonitor.getSystemIdleTime() >= 600 || win.isMinimized();
    const quiet = !autopilot.currentReport() && !tools.running && Date.now() - tools.last > 10 * 60_000 && !perf.isRendering() && !kip.working();
    if (!away || !quiet) return;
    refreshedAt = Date.now();
    log('info', `the hub window held ${mb} MB with nothing going on: loading it again to give the memory back`);
    win.webContents.reload();
  }, 5 * 60_000);
  win.on('closed', () => clearInterval(memoryCheck));
  let died: number[] = [];
  win.webContents.on('render-process-gone', (_e, d) => {
    if (quitting || d.reason === 'clean-exit') return;
    log('error', `the hub window's page stopped (${d.reason}, code ${d.exitCode})`);
    const now = Date.now();
    died = died.filter((t) => now - t < 5 * 60_000);
    if (died.length >= 3) {
      log('error', 'the hub window keeps stopping: not loading it again (close and reopen Krypt Marketo)');
      notices.add({ id: 'window-crash', level: 'error', text: "Krypt Marketo's window stopped three times in a few minutes.", fix: 'Close Krypt Marketo and open it again. If it keeps happening, send the logs: Setup, Help, Export logs.', page: 'setup' });
      return;
    }
    died.push(now);
    setTimeout(() => {
      if (!win.isDestroyed()) win.webContents.reload();
    }, 800);
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
    // The hub is the app: its Instagram windows go with it.
    browser.closeAll();
  });
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) win.loadURL(devUrl).catch((e) => log('error', `loadURL: ${e}`));
  else win.loadFile(path.join(process.env.DIST!, 'index.html')).catch((e) => log('error', `loadFile: ${e}`));
  mainWindow = win;
  // A hidden window (a background profile) gets the latest db when it is shown, not on every change.
  win.on('show', flushDb);
  return win;
}

const wrap =
  <A extends unknown[], T>(fn: (...a: A) => T) =>
  (_e: unknown, ...a: A): { ok: boolean; message?: string; data?: T } => {
    try {
      return { ok: true, data: fn(...a) };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  };

/** Like wrap, for handlers that return a promise. */
const wrapAsync =
  <A extends unknown[], T>(fn: (...a: A) => Promise<T>) =>
  async (_e: unknown, ...a: A): Promise<{ ok: boolean; message?: string; data?: T }> => {
    try {
      return { ok: true, data: await fn(...a) };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  };

const safeName = (s: string): string => s.replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'reel';

/** Where a profile's videos go unless the user picks another folder: the first profile keeps the folder it always had. */
const outputDirFor = (p: { id: string; name: string }): string => {
  const base = path.join(app.getPath('videos'), 'Krypt Marketo');
  return p.id === profiles.MAIN ? base : path.join(base, safeName(p.name));
};

/** The profile that was open before an autopilot run opened another one; the hub goes back to it when the run ends. */
let returnTo: string | null = null;

/** Open another profile: its tabs closed, its data loaded, the window started fresh on it. */
async function switchProfile(id: string): Promise<void> {
  const from = profiles.active();
  if (autopilot.running() && !returnTo) returnTo = from.id;
  const closed = browser.closeRunTabs();
  agent.reset();
  // Kip's conversation was about the profile being left (unless he asked for the switch himself: he is in the middle of answering).
  if (profileSwitchBy() !== 'Kip') kip.reset();
  approvals.clear();
  store.settleNextRun(autopilot.reportRunning);
  try {
    store.open(profiles.dir(id), outputDirFor(profiles.find(id)));
  } catch (e) {
    // The open profile's data could not be saved: it stays open, and the caller (Multi run page, use_profile) is told why.
    log('error', `profile "${from.name}" not closed: ${(e as Error).message}`);
    throw e;
  }
  profiles.setActive(id);
  store.settleNextRun(autopilot.reportRunning);
  proxy.reset();
  applyMute();
  mcpHandle?.refreshManifest();
  log('info', `profile "${from.name}" closed (${closed} tab(s)); profile "${profiles.active().name}" open (db ${store.dbPath()})`);
  // The pages hold picks from the old profile (a selected reel, an account): start them fresh on the new one.
  const win = mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
  if (win)
    await new Promise<void>((resolve) => {
      const done = setTimeout(resolve, 6000);
      win.webContents.once('did-finish-load', () => {
        clearTimeout(done);
        // A moment for the pages to take up their side of the AI's tools (previews and renders run there).
        setTimeout(resolve, 900);
      });
      win.webContents.reload();
    });
  void browser.statusAll().then((st) => send('browser:status', st));
}

function registerIpc(): void {
  ipcMain.handle('app:version', () => app.getVersion());
  ipcMain.handle('app:update', () => updateInfo());
  ipcMain.handle('app:checkUpdate', () => checkUpdate());
  ipcMain.handle('app:downloadUpdate', wrap(() => downloadUpdate()));
  ipcMain.handle('app:installUpdate', wrapAsync(() => installUpdate()));

  // Profiles: complete, separate sets (electron/profiles.ts).
  const prof = async (f: () => unknown | Promise<unknown>): Promise<ProfilesResult> => {
    try {
      await f();
      return { ok: true, data: profiles.list() };
    } catch (e) {
      return { ok: false, message: (e as Error).message, data: profiles.list() };
    }
  };
  ipcMain.handle('profiles:list', () => profiles.list());
  ipcMain.handle('profiles:create', (_e, name: string, copySettings: boolean, copyKnowledge: boolean) =>
    prof(async () => {
      const p = profiles.create(String(name ?? ''));
      store.seed(profiles.dir(p.id), outputDirFor(p), { settings: !!copySettings, knowledge: !!copyKnowledge });
      const copied = [copySettings && 'settings', copyKnowledge && 'Training and knowledge'].filter(Boolean).join(' and ');
      log('info', `profile "${p.name}" (${p.id}) created${copied ? ` with this profile's ${copied}` : ''}`);
      await autopilot.refresh();
    }),
  );
  ipcMain.handle('profiles:rename', (_e, id: string, name: string) =>
    prof(async () => {
      profiles.rename(String(id), String(name ?? ''));
      await autopilot.refresh();
    }),
  );
  ipcMain.handle('profiles:delete', (_e, id: string) =>
    prof(async () => {
      if (autopilot.running()) throw new Error('An autopilot run is going. Delete the profile when it has ended.');
      const name = profiles.find(String(id)).name;
      const dir = profiles.remove(String(id));
      // To the Recycle Bin, so a mistake can be undone.
      if (fs.existsSync(dir)) await shell.trashItem(dir).catch((e) => log('warn', `profile folder not moved to the Recycle Bin (${dir}): ${(e as Error).message}`));
      log('info', `profile "${name}" (${id}) deleted`);
      await autopilot.refresh();
    }),
  );
  ipcMain.handle('profiles:use', (_e, id: string) =>
    prof(async () => {
      // Multi-instance mode: every profile is its own window, so "open" starts it (or brings it up).
      if (instance.MULTI) {
        const p = profiles.find(String(id));
        if (p.id === profiles.activeId()) return void showMainWindow();
        instance.launch(p.id);
        log('info', `profile "${p.name}" ${p.running ? 'window shown' : 'opened in its own window'}`);
        return;
      }
      if (autopilot.running()) throw new Error('An autopilot run is going. Switch profiles when it has ended.');
      await profiles.use(String(id));
    }),
  );
  ipcMain.handle('profiles:multi', () => ({ saved: profiles.multiSaved(), running: instance.MULTI }));
  ipcMain.handle('profiles:background', (_e, id: string, on: boolean) =>
    prof(async () => {
      const p = profiles.setBackgroundFor(String(id), !!on);
      if (on && instance.MULTI && !p.running && !p.active) {
        instance.launch(p.id, true);
        log('info', `profile "${p.name}" started in the background`);
      }
    }),
  );
  ipcMain.handle('profiles:stop', (_e, id: string) =>
    prof(async () => {
      const p = profiles.find(String(id));
      if (!instance.MULTI) throw new Error('Only in multi-instance mode.');
      if (p.active) throw new Error('This is the window you are in: close it instead.');
      if (!p.running) return;
      // Stopped by the user here: AI apps leave it stopped, the same as a closed window (audit 2026-12-19).
      try {
        fs.writeFileSync(userClosed.stampFile(p.id), new Date().toISOString());
      } catch {
        /* only the reopen guard is lost */
      }
      instance.requestStop(p.id);
      log('info', `profile "${p.name}" asked to stop`);
      // It quits within a couple of seconds: wait so the list shows it stopped.
      for (let i = 0; i < 20 && instance.running().has(p.id); i++) await new Promise((r) => setTimeout(r, 250));
    }),
  );
  ipcMain.handle('profiles:startBackground', () =>
    prof(async () => {
      if (!instance.MULTI) throw new Error('Only in multi-instance mode.');
      startBackgroundProfiles();
    }),
  );
  ipcMain.handle('profiles:setMulti', (_e, on: boolean) =>
    prof(async () => {
      if (!on && instance.running().size > 1) throw new Error('Close the other profiles\' windows first.');
      profiles.setMulti(!!on);
      log('info', `multi-instance mode ${on ? 'on' : 'off'} (from the next start)`);
    }),
  );
  ipcMain.handle('app:language', () => profiles.language());
  ipcMain.handle('app:setLanguage', (_e, code: string) =>
    prof(async () => {
      const lang = languageOf(code);
      profiles.setLanguage(lang.code);
      log('info', `app language: ${lang.english}`);
    }),
  );
  ipcMain.handle('app:restart', () => {
    // Multi-instance mode is read at start. Another profile's window restarts as Main's (the base app).
    app.relaunch({ args: process.argv.slice(1).filter((a) => !a.startsWith('--profile=') && !a.startsWith('--launched-by-agent')) });
    app.quit();
  });
  ipcMain.handle('profiles:autopilot', (_e, id: string, on: boolean) =>
    prof(async () => {
      profiles.setAutopilotFor(String(id), !!on);
      await autopilot.refresh();
    }),
  );
  // The recorded sound effects shipped with the app (resources/sfx).
  ipcMain.handle('app:sfxDir', () => (app.isPackaged ? path.join(process.resourcesPath, 'resources', 'sfx') : path.join(app.getAppPath(), 'resources', 'sfx')));
  // The example videos shipped with the app (Create > Examples).
  ipcMain.handle('app:examples', () => {
    const dir = app.isPackaged ? path.join(process.resourcesPath, 'resources', 'examples') : path.join(app.getAppPath(), 'resources', 'examples');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    const have = files.filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4));
    // A slideshow's example also ships as its pictures (<id>-1.jpg ...), shown one at a time with arrows.
    const slides: Record<string, number> = {};
    for (const id of have) {
      let n = 0;
      while (files.includes(`${id}-${n + 1}.jpg`)) n++;
      if (n > 1) slides[id] = n;
    }
    return { dir, have, slides };
  });
  ipcMain.handle('app:openExternal', (_e, url: string) => (/^https?:\/\//i.test(url) ? shell.openExternal(url) : undefined));
  ipcMain.handle('app:editorStatus', () => editor.status());
  ipcMain.handle('app:showItemInFolder', (_e, p: string) => shell.showItemInFolder(p));
  ipcMain.handle('app:openMediaFolder', wrapAsync((kind: string) => mediaFolders.open(kind === 'memes' || kind === 'images' || kind === 'footage' || kind === 'music' || kind === 'phonk' ? kind : 'backgrounds')));
  ipcMain.handle('app:songs', wrap(() => mediaFolders.songs()));
  ipcMain.handle('app:openCampaignFolder', wrapAsync((title: string) => mediaFolders.open('campaigns', String(title ?? '') || 'Campaign')));
  ipcMain.handle('app:resolveYtChannel', wrapAsync((input: string) => resolveYtChannel(String(input ?? ''))));
  // More > Guide for your AI: write llms.txt again (it follows the styles and tools of this install), then open it or show it.
  ipcMain.handle(
    'app:llmsTxt',
    wrapAsync(async (action: string) => {
      const r = writeLlmsTxt();
      if (action === 'open') {
        const err = await shell.openPath(r.file);
        if (err) throw new Error(err);
      } else if (action === 'folder') shell.showItemInFolder(r.file);
      return r;
    }),
  );
  // Setup > Help: the logs in one zip for the user to send to Krypt (redacted, see logExport.ts).
  ipcMain.handle(
    'app:exportLogs',
    wrapAsync(async () => {
      const day = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '');
      const opts: Electron.SaveDialogOptions = {
        title: 'Export logs',
        defaultPath: path.join(app.getPath('desktop'), `marketo-logs-${day}.zip`),
        filters: [{ name: 'Zip', extensions: ['zip'] }],
      };
      // A test copy can skip the save box (KRYPT_MARKETO_LOGS_TO), so the export can be checked without clicking.
      const to = instance.DEV ? process.env.KRYPT_MARKETO_LOGS_TO?.trim() : undefined;
      const r = to ? { canceled: false, filePath: to } : mainWindow ? await dialog.showSaveDialog(mainWindow, opts) : await dialog.showSaveDialog(opts);
      if (r.canceled || !r.filePath) return null;
      const info: string[] = [];
      const safe = (label: string, fn: () => string | string[]): void => {
        try {
          const v = fn();
          info.push(...(Array.isArray(v) ? v : [v]).map((x) => `${label}: ${x}`));
        } catch (e) {
          info.push(`${label}: (could not read: ${(e as Error).message})`);
        }
      };
      safe('Window', () => (instance.INSTANCE ? `profile ${instance.INSTANCE} in its own window` : 'main window'));
      safe('Profiles', () => `${profiles.list().map((p) => `${p.name}${p.active ? ' (open)' : ''}${p.autopilot ? ' [autopilot]' : ''}${p.running ? ' [window open]' : ''}`).join(', ')}; each in its own window: ${instance.MULTI ? 'on' : 'off'}`);
      safe('Account', () =>
        store.get().igAccounts.map((a) => {
          const nets = Object.entries(a as unknown as Record<string, unknown>)
            .filter(([k, v]) => v && typeof v === 'object' && 'handle' in (v as object))
            .map(([k]) => k);
          return `@${a.handle.replace(/^@+/, "")} in ${a.browser ?? 'hub'}${a.chromeDir ? ` (Chrome ${a.chromeDir})` : ''}${nets.length ? `, also ${nets.join(', ')}` : ''}`;
        }),
      );
      safe('Proxy', () => {
        const p = proxy.active();
        return p ? `on (${p.scheme}), sticky IP ${p.ip ? 'set' : 'not set'}${p.error ? `, error: ${p.error}` : ''}` : 'off';
      });
      safe('Chrome', () => {
        const c = chromeBridge.status();
        return [
          `helper ${c.registered ? 'registered' : 'not registered'}${c.error ? ` (${c.error})` : ''}, extension shipped ${c.extensionVersion ?? '?'}`,
          ...c.profiles.map((x) => `connected ${x.dir ?? '(unknown profile)'}: extension ${x.version ?? '?'}, signed in: ${Object.entries(x.nets ?? {}).filter(([, v]) => v).map(([k]) => k).join(', ') || 'none'}${x.stopped ? ', paused' : ''}`),
        ];
      });
      try {
        const a = await autopilot.status();
        info.push(`Autopilot: ${a.on ? 'on' : 'off'}, AI ${a.ai}, task ${a.task.registered ? `registered (${a.task.state ?? '?'}, next ${a.task.nextRun ?? '?'}, last ${a.task.lastRun ?? '?'} result ${a.task.lastResult ?? '?'})` : 'not registered'}${a.running ? ', running now' : ''}`);
        info.push(`AI apps: ${a.ais.map((x) => `${x.name} ${x.found ? 'found' : 'not found'}`).join(', ')}`);
      } catch (e) {
        info.push(`Autopilot: (could not read: ${(e as Error).message})`);
      }
      const out = exportLogs(r.filePath.toLowerCase().endsWith('.zip') ? r.filePath : `${r.filePath}.zip`, info);
      log('info', `logs exported (${out.files} files, ${Math.round(out.bytes / 1024)} KB)`);
      shell.showItemInFolder(out.file);
      return out;
    }),
  );
  ipcMain.handle('app:copyText', (_e, t: string) => clipboard.writeText(String(t)));
  ipcMain.handle('app:pickDirectory', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle('app:pickFile', async (_e, kind: 'video' | 'audio' | 'image') => {
    const ext = { video: ['mp4', 'mov', 'webm', 'mkv', 'm4v'], audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'flac'], image: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }[kind];
    const r = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: kind, extensions: ext }] });
    return r.canceled ? null : r.filePaths[0];
  });

  // Kip's chat and the style maker: videos, documents and pictures, several at once.
  ipcMain.handle('app:pickFiles', async (_e, kind: 'any' | 'doc') => {
    const video = ['mp4', 'mov', 'webm', 'mkv', 'm4v'];
    const filters = kind === 'doc' ? [{ name: 'Documents and pictures', extensions: docs.DOC_EXTENSIONS }] : [{ name: 'Videos, documents and pictures', extensions: [...video, ...docs.DOC_EXTENSIONS] }];
    const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], filters });
    return r.canceled ? [] : r.filePaths.slice(0, 20);
  });

  ipcMain.handle('db:get', () => store.get());
  ipcMain.handle('db:createReel', wrap((preset: string, title?: string, format?: string) => store.createReel(preset, title, {}, format).reel));
  ipcMain.handle('db:deleteLearning', wrap((id: string) => void store.deleteLearning(id)));
  ipcMain.handle('db:reelFeedback', wrap((id: string, patch: Parameters<typeof store.setFeedback>[1]) => store.setFeedback(String(id), patch ?? {})));
  ipcMain.handle('db:addTrainingNote', wrap((n: Parameters<typeof store.addTrainingNote>[0]) => store.addTrainingNote(n)));
  ipcMain.handle('db:deleteTrainingNote', wrap((id: string) => void store.deleteTrainingNote(String(id))));
  ipcMain.handle('db:setTrainingTopic', wrap((t: Parameters<typeof store.setTrainingTopic>[0]) => void store.setTrainingTopic(t)));
  ipcMain.handle('db:askBrief', wrap(() => void store.askBrief()));
  ipcMain.handle('db:updateReel', wrap((id: string, patch: Partial<Reel>) => store.updateReel(id, patch).reel));
  ipcMain.handle(
    'db:markPosted',
    wrap((id: string, site: Site, url: string) => {
      const r = store.findReel(String(id));
      const s: Site = SITES.includes(site) ? site : 'instagram';
      // A link pasted again (fixed) keeps its first time; a new one is now.
      const at = linkOn(r, s)?.at ?? new Date().toISOString();
      return store.markPosted(r.id, s, String(url).trim(), at, r.postedBy ?? r.autoFor ?? store.get().settings.handle).reel;
    }),
  );
  ipcMain.handle('db:saveCampaign', wrap((input: Parameters<typeof store.saveCampaign>[0]) => store.saveCampaign(input ?? {})));
  ipcMain.handle('db:deleteCampaign', wrap((id: string) => store.deleteCampaign(String(id))));
  ipcMain.handle('db:setCampaignBanner', wrapAsync((id: string, source: string) => setBanner(String(id), String(source ?? ''))));
  ipcMain.handle('db:setSubmission', wrap((id: string, status: SubmissionStatus) => void store.updateSubmission(String(id), { status })));
  ipcMain.handle('db:duplicateReel', wrap((id: string) => store.duplicateReel(id)));
  ipcMain.handle('db:deleteLongVideo', wrap((id: string) => store.deleteLongVideo(String(id))));
  ipcMain.handle('db:deleteReel', wrapAsync(async (id: string) => void (await reelFiles.removeReels([String(id)], false))));
  ipcMain.handle('db:deleteReels', wrapAsync((ids: string[], trashFiles: boolean) => reelFiles.removeReels(Array.isArray(ids) ? ids : [], trashFiles === true)));
  ipcMain.handle('db:setNextRun', wrap((text: string) => store.setNextRun(String(text ?? ''))));
  ipcMain.handle('db:saveKeywordDm', wrap((rule: KeywordDmInput) => store.saveKeywordDm(rule)));
  ipcMain.handle('db:deleteKeywordDm', wrap((id: string) => store.deleteKeywordDm(String(id ?? ''))));
  // A Discord channel videos are made from (Setup > Your Discord group).
  ipcMain.handle(
    'db:saveDcSource',
    wrap((input: DcSourceInput) => {
      const at = store.dcChannelOf(String(input?.link ?? ''));
      if (!at) throw new Error('That is not a channel link. Right-click the channel in Discord and pick Copy Link: it looks like discord.com/channels/123/456.');
      if (!store.get().igAccounts.some((a) => a.id === input.account)) throw new Error('Pick the account that reads Discord.');
      return store.saveDcSource(input.account, at.guild, at.channel, { name: input.name?.replace(/^#/, ''), kind: input.kind, fresh: input.fresh, free: input.free, use: input.use });
    }),
  );
  ipcMain.handle('db:removeDcSource', wrap((account: string, guild: string, channel: string) => void store.removeDcSource(String(account), String(guild), String(channel))));
  ipcMain.handle('db:saveStyle', wrap((input: StyleInput) => store.saveStyle(input ?? ({} as StyleInput))));
  ipcMain.handle('db:deleteStyle', wrap((id: string) => store.deleteStyle(String(id))));
  ipcMain.handle('db:saveSceneSet', wrap((def: unknown) => store.saveSceneSet(def)));
  ipcMain.handle('db:deleteSceneSet', wrap((id: string) => store.deleteSceneSet(String(id))));
  ipcMain.handle('db:queueRun', wrap((text: string) => store.queueRun(String(text ?? ''))));
  ipcMain.handle('db:unqueueRun', wrap((id: string) => store.unqueueRun(String(id))));
  ipcMain.handle('db:moveQueued', wrap((id: string, by: number) => store.moveQueued(String(id), by < 0 ? -1 : 1)));
  ipcMain.handle('db:queueIdea', wrap((id: string) => store.queueIdea(String(id))));
  ipcMain.handle('db:dropIdea', wrap((id: string) => store.dropIdea(String(id))));
  ipcMain.handle('db:syncLearn', wrap(() => void store.syncLearn()));
  ipcMain.handle('db:undoChange', wrap((id: string, again?: boolean) => store.undoChange(String(id), again === true)));
  ipcMain.handle(
    'db:updateSettings',
    wrap((all: Partial<Settings>) => {
      // The proxy is saved through proxy:save only (it checks the settings and keeps the password out of the db).
      const { proxy: _proxy, ...patch } = all ?? {};
      const s = store.updateSettings(patch);
      if ('mute' in patch || 'autoMute' in patch) applyMute();
      return s;
    }),
  );
  ipcMain.handle('db:deleteReference', wrap((id: string) => void store.deleteReference(id)));
  ipcMain.handle('db:saveAccount', wrap((a: AccountInput) => store.saveAccount(a)));
  ipcMain.handle('db:addYtChannel', wrapAsync((from: string, link: string) => browser.addYtChannel(String(from), String(link ?? ''))));
  ipcMain.handle('db:deleteAccount', wrapAsync(async (id: string) => {
    store.deleteAccount(id);
    browser.forget(id);
  }));
  ipcMain.handle('brand:save', wrap((patch: Partial<Brand>) => store.saveBrand(patch)));

  ipcMain.handle('browser:status', () => browser.statusAll());
  const siteArg = (s?: Site): Site | undefined => (s && (SITES as string[]).includes(s) ? s : undefined);
  ipcMain.handle('browser:open', wrapAsync((id: string, url?: string, site?: Site) => browser.openForUser(id, url, siteArg(site))));
  ipcMain.handle('browser:close', wrap((id: string, site?: Site) => browser.closeTab(id, siteArg(site))));
  ipcMain.handle('browser:ytChannels', wrapAsync((id: string) => browser.listYtChannels(String(id))));

  // The profile's proxy (Multi run page). Saving lets go of the Chrome tabs, so they take the new settings before the next page.
  // Any profile's, from any window: the window that runs it takes the change up before its next page.
  ipcMain.handle('proxy:list', () => proxy.list());
  ipcMain.handle('proxy:chromeRows', () => proxy.chromeRows());
  ipcMain.handle(
    'proxy:save',
    wrapAsync(async (id: string, input: ProxyInput) => {
      const st = await proxy.save(String(id), input ?? ({} as ProxyInput));
      if (profiles.find(String(id).split('::')[0]).id === profiles.activeId() && !autopilot.running()) browser.closeRunTabs();
      return st;
    }),
  );
  ipcMain.handle('proxy:check', wrapAsync((id: string) => proxy.checkNow(String(id))));
  ipcMain.handle('proxy:acceptIp', wrap((id: string) => proxy.acceptIp(String(id))));
  // The proxy manager (Multi run > Proxies): a list of proxies pasted in bulk, checked, and handed to profiles.
  /** A profile's proxy changed under its open pages: the open profile's run tabs close so the next page takes it up. */
  const proxyMoved = (owner: string): void => {
    if (profiles.find(String(owner).split('::')[0]).id === profiles.activeId() && !autopilot.running()) browser.closeRunTabs();
  };
  ipcMain.handle('proxy:pool', () => proxyPool.list());
  ipcMain.handle('proxy:poolImport', wrapAsync((text: string) => proxyPool.importText(String(text ?? ''))));
  ipcMain.handle('proxy:poolCheck', wrapAsync((id: string) => proxyPool.check(String(id))));
  ipcMain.handle('proxy:poolRemove', wrapAsync((ids: string[]) => proxyPool.remove(Array.isArray(ids) ? ids.map(String) : [])));
  ipcMain.handle(
    'proxy:poolAssign',
    wrapAsync(async (id: string, owner: string) => {
      const items = await proxyPool.assign(String(id), String(owner));
      proxyMoved(owner);
      return items;
    }),
  );
  ipcMain.handle(
    'proxy:poolAuto',
    wrapAsync(async () => {
      const r = await proxyPool.autoAssign();
      for (const g of r.given) proxyMoved(g.id);
      return r;
    }),
  );
  ipcMain.handle(
    'proxy:poolRelease',
    wrapAsync(async (owner: string) => {
      const items = await proxyPool.release(String(owner));
      proxyMoved(owner);
      return items;
    }),
  );

  ipcMain.handle('chrome:status', () => ({ ...chromeBridge.status(), chromeInstalled: chromeProfiles.installed() }));
  ipcMain.handle('chrome:open', wrap((dir: string) => chromeBridge.openProfile(String(dir))));
  // The extension step: Chrome on its extensions page, in the picked Chrome profile when there is one.
  ipcMain.handle('chrome:openExtensions', wrap((dir?: string) => chromeProfiles.openExtensions(dir ? String(dir) : undefined)));
  ipcMain.handle('chrome:scan', wrapAsync((dir: string) => browser.scanChromeProfile(String(dir ?? ''))));
  // Multi run > Chrome profiles: Chrome's own profiles, what uses each here, making new ones, and a Marketo profile for each.
  /** How many accounts a profile that is not open has (read from its saved data, again only when that changed). */
  const countCache = new Map<string, { mtime: number; n: number }>();
  const accountsIn = (id: string): number => {
    if (id === profiles.activeId()) return store.get().igAccounts.length;
    const file = path.join(profiles.dir(id), 'marketo-db.json');
    try {
      const mtime = fs.statSync(file).mtimeMs;
      const c = countCache.get(id);
      if (c && c.mtime === mtime) return c.n;
      const n = ((JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as { igAccounts?: unknown[] }).igAccounts ?? []).length;
      countCache.set(id, { mtime, n });
      return n;
    } catch {
      return 0;
    }
  };
  const chromeLocals = (): ChromeLocalRow[] => {
    const made = new Map(profiles.list().filter((p) => p.chromeDir).map((p) => [p.chromeDir!, { id: p.id, name: p.name }]));
    const others = proxy.chromeDirsOfOthers();
    return chromeBridge.status().local.map((c) => ({
      ...c,
      ...(made.has(c.dir) ? { profile: made.get(c.dir)!, ...(accountsIn(made.get(c.dir)!.id) === 0 ? { empty: true } : {}) } : {}),
      accounts: [...store.get().igAccounts.filter((a) => a.chromeDir === c.dir).map((a) => a.handle), ...(others.has(c.dir) ? [others.get(c.dir)!.name === made.get(c.dir)?.name ? 'its account is added' : `an account in "${others.get(c.dir)!.name}"`] : [])],
    }));
  };
  ipcMain.handle('chrome:locals', () => chromeLocals());
  ipcMain.handle(
    'chrome:make',
    wrapAsync(async (names: string[]) => {
      const out = await chromeProfiles.create(Array.isArray(names) ? names.map(String) : []);
      log('info', `made ${out.length} Chrome profile${out.length === 1 ? '' : 's'}: ${out.map((x) => x.dir).join(', ')}`);
      return out;
    }),
  );
  ipcMain.handle(
    'chrome:addAccounts',
    wrapAsync(async (dir: string, fresh: boolean) => {
      const r = await chromeImport.addAccounts(String(dir ?? ''), fresh !== false);
      log('info', `Chrome profile ${r.dir} read for "${r.profile}": ${r.added ? `added ${r.added} (${r.sites.join(', ')})` : `nothing added (${r.note ?? 'no reason given'})`}`);
      return r;
    }),
  );
  ipcMain.handle('chrome:importProfiles', async (_e, dirs: string[], copySettings: boolean, copyKnowledge: boolean, auto: boolean) => {
    let n = 0;
    const r = await prof(async () => {
      const rows = chromeLocals();
      for (const dir of Array.isArray(dirs) ? dirs.map(String) : []) {
        const c = rows.find((x) => x.dir === dir);
        // One that already has a profile, or whose accounts are already in a profile, is left as it is.
        if (!c || c.profile || c.accounts.length) continue;
        const p = profiles.create(profiles.freeName(c.name));
        store.seed(profiles.dir(p.id), outputDirFor(p), { settings: !!copySettings, knowledge: !!copyKnowledge });
        profiles.setChromeDir(p.id, dir);
        if (auto) profiles.setAutopilotFor(p.id, true);
        n++;
      }
      if (n) log('info', `${n} profile${n === 1 ? '' : 's'} made from Chrome profiles`);
      await autopilot.refresh();
    });
    return { ...r, made: n };
  });
  autopilot.init({
    dev: !!dataOverride,
    log: (m) => log('info', m),
    // Runs pinned to one profile's window (multi-instance mode) start this app's MCP bridge with --profile.
    bridge: () => {
      const st = mcpHandle?.status();
      if (st?.shimPath && st.exePath) return { exe: st.exePath, shim: st.shimPath };
      try {
        const j = JSON.parse(fs.readFileSync(path.join(instance.ROOT, 'mcp.json'), 'utf8')) as { shimPath?: string };
        return j.shimPath ? { exe: process.execPath, shim: j.shimPath } : null;
      } catch {
        return null;
      }
    },
    onTick: (running) => {
      webhook.tick(running);
      perf.keepAwake(running);
      quitAfterOwnRun();
      // Clean-ups the user switched on (Setup > Performance), looked at once an hour: old run reports, old activity
      // detail, rendered files of reels long posted.
      if (Date.now() - lastPrune > 3_600_000) {
        lastPrune = Date.now();
        const v = perf.values();
        if (v.runLogDays > 0) {
          const n = autopilot.pruneReports(v.runLogDays);
          if (n) log('info', `performance: removed ${n} run report file(s) older than ${v.runLogDays} days`);
        }
        if (v.keepActivityDays > 0 && !running) {
          try {
            const n = store.archiveActivity(v.keepActivityDays);
            if (n) log('info', `performance: moved the detail of ${n} session(s) older than ${Math.max(30, v.keepActivityDays)} days to the activity archive`);
          } catch (e) {
            log('warn', `performance: activity archive failed: ${(e as Error).message}`);
          }
        }
        if (v.cleanupDays > 0 && !running)
          void reelFiles
            .cleanupRenders(v.cleanupDays)
            .then((r) => r.files && log('info', `performance: ${r.files} rendered file(s) of ${r.reels} reel(s) posted over ${v.cleanupDays} days ago went to the Recycle Bin`))
            .catch((e: Error) => log('warn', `performance: clean-up failed: ${e.message}`));
      }
    },
    onRunEnd: () => {
      // The note the run was given on the Next run page is used now.
      store.settleNextRun(autopilot.reportRunning);
      // A run that opened another profile leaves the hub where the user had it.
      const back = returnTo;
      returnTo = null;
      const goBack = !!back && back !== profiles.activeId() && profiles.list().some((p) => p.id === back);
      const finish = (): void => {
        // Another run started meanwhile: its tabs are in use.
        if (autopilot.running()) return;
        const n = browser.closeRunTabs();
        log('info', `autopilot run ended: closed ${n} tab(s) it left open`);
        if (goBack && back) void switchProfile(back).catch((e) => log('warn', `could not go back to the profile that was open: ${(e as Error).message}`));
      };
      // Before the tabs close: the hub follows Krypt's accounts itself wherever an account has not yet (the AI was only
      // asked to, and often did not). Not when the hub has to go back to another profile: the idle pass does it later.
      if (goBack) finish();
      else void browser.kryptSweep('after the run', Infinity, () => autopilot.running()).then((n) => n && log('info', `after the run: the hub followed ${n} of Krypt's accounts itself`)).finally(finish);
    },
  });
  const apRun = async (f: () => Promise<unknown>): Promise<{ ok: boolean; data?: unknown; message?: string }> => {
    try {
      return { ok: true, data: await f() };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  };
  ipcMain.handle('perf:get', () => perf.get());
  ipcMain.handle('perf:set', async (_e, patch: unknown) => {
    const before = perf.values();
    const next = perf.set(cleanPerf(patch));
    const after = perf.values();
    // AI runs at once and the staggered start live in the scheduled run's script (and its time limit): rewrite it.
    if (before.aiAtOnce !== after.aiAtOnce || before.staggerMin !== after.staggerMin) await autopilot.refresh();
    return next;
  });
  ipcMain.handle('perf:readout', () => {
    const d = store.get();
    return perf.readout({ dbFile: store.dbPath(), saveMs: store.saveTime(), sessions: d.sessions.length, reels: d.reels.length, accounts: d.igAccounts.length, chromeProfiles: chromeBridge.connections().length, tabs: browser.openTabCount() });
  });
  ipcMain.handle('perf:measure', () => perf.measureProcesses());
  ipcMain.handle('perf:rendering', (_e, on: boolean) => perf.rendering(!!on, mainWindow));
  ipcMain.handle('perf:renderTurn', () => perf.renderTurn(profiles.active().name));
  ipcMain.handle('perf:renderDone', () => perf.renderDone());
  ipcMain.handle('autopilot:status', () => autopilot.status());
  ipcMain.handle('autopilot:enable', (_e, input: { ai: AutopilotAi; times: string[]; model?: string }) => apRun(() => autopilot.enable({ ai: AUTOPILOT_AIS.includes(input.ai) ? input.ai : 'claude', times: input.times, model: typeof input.model === 'string' ? input.model : undefined })));
  ipcMain.handle('autopilot:setModel', (_e, model: string) => apRun(() => autopilot.setModel(String(model ?? ''))));
  ipcMain.handle('autopilot:setSaver', (_e, level: unknown) => apRun(() => autopilot.setSaver(saverLevel(level))));
  ipcMain.handle('autopilot:setEffort', (_e, input: { main?: unknown; helpers?: unknown }) =>
    apRun(() => {
      const pick = (v: unknown): EffortLevel | '' | undefined => (v === '' ? '' : isEffort(v) ? v : undefined);
      return autopilot.setEffort({ main: pick(input?.main), helpers: pick(input?.helpers) });
    }),
  );
  ipcMain.handle('autopilot:setEndpoint', (_e, input: { endpoint: AutopilotEndpoint | null; key?: string }) => apRun(() => autopilot.setEndpoint(input ?? { endpoint: null })));
  ipcMain.handle('autopilot:endpointModels', (_e, input: { baseUrl: string; key?: string }) => endpointModels(String(input?.baseUrl ?? ''), typeof input?.key === 'string' ? input.key : undefined));
  ipcMain.handle('autopilot:setLimitModel', (_e, model: string) => apRun(() => autopilot.setLimitModel(String(model ?? ''))));
  ipcMain.handle('autopilot:setHelpers', (_e, input: { on?: boolean; model?: string }) => apRun(() => autopilot.setHelpers({ on: typeof input?.on === 'boolean' ? input.on : undefined, model: typeof input?.model === 'string' ? input.model : undefined })));
  ipcMain.handle('autopilot:setExtraRuns', (_e, n: number) => apRun(() => autopilot.setExtraRuns(Number(n))));
  ipcMain.handle('autopilot:setTier', (_e, tier: string) => apRun(() => autopilot.setTier(String(tier) as UsageTier)));
  ipcMain.handle('autopilot:disable', () => apRun(() => autopilot.disable()));
  ipcMain.handle('autopilot:stop', () => apRun(() => autopilot.stopNow()));
  ipcMain.handle('autopilot:runNow', (_e, ai?: string) => apRun(() => autopilot.runNow(AUTOPILOT_AIS.find((x) => x === ai))));
  ipcMain.handle('autopilot:openFolder', () => void shell.openPath(autopilot.openFolder()));
  ipcMain.handle('autopilot:signIn', (_e, ai: string) =>
    apRun(async () => {
      const file = await autopilot.signIn(AUTOPILOT_AIS.find((x) => x === ai) ?? 'claude');
      const err = await shell.openPath(file);
      if (err) throw new Error(`The sign-in window could not be opened (${err}). Open a terminal, type "claude", press Enter, then type /login.`);
      return autopilot.status();
    }),
  );

  ipcMain.handle('refs:add', wrapAsync((input: RefVideoInput) => refs.add(profiles.dir(), input)));
  ipcMain.handle('refs:update', wrap((id: string, patch: { name?: string; notes?: string }) => store.updateRefVideo(String(id), patch ?? {})));
  ipcMain.handle('refs:delete', wrapAsync((id: string) => refs.remove(profiles.dir(), String(id))));
  ipcMain.handle('docs:read', wrap((p: string) => docs.readPdf(String(p ?? ''))));
  ipcMain.handle('docs:add', wrapAsync((input: DocInput) => docs.add(profiles.dir(), input)));
  ipcMain.handle('docs:update', wrap((id: string, patch: { name?: string; notes?: string }) => store.updateDoc(String(id), patch ?? {})));
  ipcMain.handle('docs:delete', wrapAsync((id: string) => docs.remove(profiles.dir(), String(id))));

  ipcMain.handle('approvals:list', () => approvals.all());
  ipcMain.handle('approvals:answer', (_e, id: string, approve: boolean) => approvals.answer(String(id), !!approve));

  ipcMain.handle('kip:state', () => kip.refresh());
  ipcMain.handle('kip:send', (_e, text: string) => void kip.send(String(text ?? '')));
  ipcMain.handle('kip:stop', () => kip.stop());
  ipcMain.handle('kip:reset', () => kip.reset());
  ipcMain.handle('kip:setEngine', (_e, id: string) => kip.setEngine(String(id ?? 'auto')));
  ipcMain.handle('kip:recheck', () => {
    forgetBins();
    return kip.refresh(true);
  });
  ipcMain.handle('agent:state', () => agent.state());
  ipcMain.handle('agent:saveConfig', (_e, patch: Partial<AgentConfig>, apiKey?: string) => agent.saveConfig(patch ?? {}, apiKey));
  ipcMain.handle('agent:models', () => agent.models());
  ipcMain.handle('agent:send', (_e, text: string) => void agent.send(String(text ?? '')));
  ipcMain.handle('agent:stop', () => agent.stop());
  ipcMain.handle('agent:reset', () => agent.reset());
  ipcMain.handle('research:docs', () => research.listDocs());
  ipcMain.handle('research:deleteNote', wrap((file: string) => research.deleteNote(String(file ?? ''))));
  ipcMain.handle('voice:model', () => voice.model());
  ipcMain.handle('voice:status', () => voice.status());
  ipcMain.handle('voice:install', () => void voice.install());
  ipcMain.handle('whisper:status', () => whisper.status());
  ipcMain.handle('whisper:install', () => void whisper.install());
  ipcMain.handle('voice:find', (_e, name: string) => voice.exists(name));
  ipcMain.handle('webhook:status', () => webhook.status());
  ipcMain.handle('webhook:save', wrapAsync((input: WebhookInput) => webhook.save(input ?? {})));
  ipcMain.handle('webhook:test', wrapAsync(() => webhook.test()));
  ipcMain.handle('eleven:status', (_e, refresh?: boolean) => eleven.status(!!refresh));
  ipcMain.handle('eleven:setKey', wrapAsync((key: string) => eleven.setKey(String(key ?? ''))));
  ipcMain.handle('eleven:voices', wrapAsync(() => eleven.voices()));
  ipcMain.handle('eleven:addVoice', wrapAsync((input: string, name?: string, owner?: string) => eleven.addLibraryVoice(String(input ?? ''), String(name ?? ''), String(owner ?? ''))));
  ipcMain.handle('eleven:library', wrapAsync((sort: LibrarySort, useCase?: string) => eleven.libraryVoices(sort, String(useCase ?? ''))));
  ipcMain.handle('app:toolClips', () => ({ dir: screen.toolsDir(), have: screen.toolClips() }));
  ipcMain.handle('screen:sources', wrapAsync(() => screen.sources()));
  ipcMain.handle('screen:launch', wrapAsync((target: string) => screen.launch(String(target ?? ''))));
  ipcMain.handle('screen:save', wrap((bytes: Uint8Array, name: string) => screen.save(bytes, String(name ?? ''))));
  ipcMain.handle(
    'clips:fetch',
    wrapAsync((url: string, span?: { start?: unknown; seconds?: unknown }) => {
      const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
      return clips.fetchClip(String(url ?? ''), { start: num(span?.start), seconds: num(span?.seconds) });
    }),
  );
  ipcMain.handle('clips:save', wrap((bytes: Uint8Array, name: string) => clips.save(bytes, String(name ?? ''))));
  // Stream clips made by the hub itself, no AI connected (Setup > No AI clips).
  ipcMain.handle('clips:autoState', () => autoClips.state());
  ipcMain.handle('clips:autoMake', wrapAsync((handle?: string) => autoClips.make(handle ? String(handle) : undefined)));
  ipcMain.handle('clips:autoPost', wrapAsync(() => autoClips.postNext()));
  // The run going on now, for the clock every page answer carries (electron/runClock.ts).
  runClock.setSource(() => {
    const f = autopilot.currentReport();
    if (!f) return null;
    const extra = isExtraReport(f);
    return { startedAt: fs.statSync(f).birthtimeMs, budgetMin: extra ? EXTRA_RUN_MIN : tierOf(autopilot.settings().tier).runMin, extra };
  });
  // A scheduled run that stopped with no end, or ended with the AI app complaining: said on Home, not only in a log.
  const checkLastRun = (): void => {
    const r = autopilot.newestRun();
    if (!r || r.running) return;
    const started = Date.parse(r.at) || 0;
    if (Date.now() - started > 36 * 3600_000) {
      notices.clear('run-died');
      notices.clear('run-warn');
      return;
    }
    const when = new Date(started).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    const why = r.warnings[0] ? `: ${r.warnings[0].replace(/\s+/g, ' ').slice(0, 180)}` : '';
    if (!r.ended) {
      notices.clear('run-warn');
      notices.add({ id: 'run-died', level: 'error', text: `The scheduled run that started ${when} stopped before it finished${why}.`, fix: 'Its report is on the Autopilot page. "Run once now" there runs it again.', page: 'autopilot' });
    } else {
      notices.clear('run-died');
      // Signed out is the usual one, and it has one fix: say exactly that.
      const signedOut = r.warnings.some((w) => /not logged in|please run \/login/i.test(w));
      if (signedOut)
        notices.add({
          id: 'run-warn',
          level: 'error',
          text: `The run that started ${when} stopped at once: the AI app is not signed in on this computer.`,
          fix: 'Autopilot page: press "Sign in" under Status (Claude Code: a window opens, sign in in the browser), then "Run once now". Being signed in to the Claude desktop app or claude.ai is not enough: the command-line Claude Code that runs use has its own sign-in.',
          page: 'autopilot',
        });
      else if (r.warnings.length) notices.add({ id: 'run-warn', text: `The run that started ${when} had a problem with the AI app${why}.`, fix: 'Open the AI app once, check it is signed in, then run again from the Autopilot page.', page: 'autopilot' });
      else notices.clear('run-warn');
    }
  };
  // The AI plan's usage limit: a run that hit it is said on Home and in Discord, with when it resets and what runs do
  // until then (skip, or the backup model picked on the Autopilot page).
  const checkAiLimit = (): void => {
    let r: ReturnType<typeof autopilot.checkLimit>;
    try {
      r = autopilot.checkLimit();
    } catch {
      return;
    }
    if (r.change === 'over') {
      notices.clear('ai-limit');
      webhook.say(`**AI limit reset**: scheduled runs go on as before.`);
    } else if (r.change !== 'new' && !autopilot.limitNow()) {
      // The limit file is shared by every profile window, and the window that saw it reset first is the only one
      // told 'over' (2026-12-12: Main kept saying "limit used up" 16 hours later). No limit in force = no notice.
      notices.clear('ai-limit');
    }
    if (r.change !== 'new' || !r.limit) return;
    const s = autopilot.settings();
    const when = new Date(r.limit.until).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const what = r.limit.model ? `Your ${r.limit.model} limit` : "Your AI plan's limit";
    const until = s.limitModel ? `Until then runs use ${s.limitModel}.` : 'Runs are skipped until then.';
    // Claude Code says when it resets ("resets 11pm"); without that the hub only guesses an hour.
    const said = /resets/i.test(r.limit.line);
    const resets = said ? `It resets ${when}.` : `It did not say when it resets: the hub tries again after ${when}.`;
    notices.add({ id: 'ai-limit', text: `${what} is used up (a run hit it). ${resets} ${until}`, fix: s.limitModel || (r.limit.ai ?? 'claude') !== 'claude' ? undefined : 'To keep posting meanwhile, pick a backup model on the Autopilot page (When the limit runs out).', page: 'autopilot' });
    webhook.say(`**AI limit reached**: ${what.charAt(0).toLowerCase() + what.slice(1)} is used up, ${said ? `resets ${when}` : `reset time unknown, trying again after ${when}`}. ${until}`);
  };
  setTimeout(checkAiLimit, 45_000);
  setInterval(checkAiLimit, 2 * 60_000);
  setTimeout(checkLastRun, 60_000);
  setInterval(checkLastRun, 5 * 60_000);
  // A nearly full disk is said on Home before a render fails on it.
  const checkDisk = (): void => void disk.look(store.get().settings.outputDir).catch(() => {});
  setTimeout(checkDisk, 90_000);
  setInterval(checkDisk, 10 * 60_000);
  ipcMain.handle('notices:list', () => notices.all());
  ipcMain.handle('notices:dismiss', (_e, id: string) => notices.dismiss(String(id)));
  ipcMain.handle('clips:check', wrap((url: string, seconds: number, said: string) => clips.checkSaved(String(url ?? ''), Number(seconds) || 0, String(said ?? ''))));
  ipcMain.handle('myvoice:status', () => myVoice.status());
  ipcMain.handle('myvoice:install', () => void myVoice.install());
  // The files are picked here (never a path from the page): the user's Videos folder, or a file dialog.
  ipcMain.handle('myvoice:make', wrapAsync(async (name: string, opts?: { folder?: boolean }) => {
    let files: string[];
    if (opts?.folder) files = myVoice.mediaIn(app.getPath('videos'));
    else {
      const win = BrowserWindow.getFocusedWindow();
      const pick = await (win ? dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Video or audio', extensions: ['mp4', 'mkv', 'mov', 'webm', 'm4v', 'avi', 'mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac'] }] }) : dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] }));
      if (pick.canceled) return 0;
      files = pick.filePaths;
    }
    if (!files.length) throw new Error('No video or audio files found.');
    void myVoice.make(String(name ?? '').trim() || 'My voice', files).catch(() => {});
    return files.length;
  }));
  ipcMain.handle('myvoice:speak', wrapAsync((req: { voice: string; text: string; name: string }) => myVoice.speak({ voice: String(req?.voice ?? ''), text: String(req?.text ?? ''), name: String(req?.name ?? '') })));
  ipcMain.handle('eleven:tts', wrapAsync((req: Parameters<typeof eleven.tts>[0]) => eleven.tts(req)));
  ipcMain.handle('voice:saveVoice', wrap((v: VoiceTune & { name: string; id?: string }) => store.saveVoice(v)));
  ipcMain.handle('voice:deleteVoice', wrap((id: string) => void store.deleteVoice(String(id))));
  ipcMain.handle('voice:save', async (_e, name: string, data: Uint8Array) => {
    try {
      return { ok: true, data: await voice.save(name, data) };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });

  // One frame as a PNG (image posts): "<title> <id> 3.2s square.png".
  ipcMain.handle('render:saveLongFile', async (_e, id: string, name: string, data: Uint8Array, section?: number) => {
    try {
      const v = store.findLongVideo(id);
      const dir = longVideo.dirOf(v);
      await fs.promises.mkdir(dir, { recursive: true });
      const ext = path.extname(String(name));
      const file = path.join(dir, safeName(path.basename(String(name), ext)) + ext);
      await fs.promises.writeFile(file, Buffer.from(data));
      if (typeof section === 'number' && v.sections[section]) {
        const sections = v.sections.map((s, i) => (i === section ? { ...s, kipVideo: file } : s));
        store.saveLongVideo({ id: v.id, sections });
      }
      return { ok: true, data: file };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });
  ipcMain.handle('render:saveLongThumb', async (_e, id: string, png: string) => {
    try {
      const v = store.findLongVideo(id);
      const dir = longVideo.dirOf(v);
      await fs.promises.mkdir(dir, { recursive: true });
      const file = path.join(dir, 'thumbnail.png');
      await fs.promises.writeFile(file, Buffer.from(String(png), 'base64'));
      store.saveLongVideo({ id: v.id, thumbnailPath: file });
      log('info', `saved long video thumbnail ${v.id} → ${file}`);
      return { ok: true, data: file };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });
  // A reel's cover: "<title> <id> cover.png" next to its video, and the settings it was drawn with on the reel.
  ipcMain.handle('render:saveCover', async (_e, reelId: string, png: string, cover: ReelCover) => {
    try {
      const reel = store.findReel(reelId);
      const dir = store.get().settings.outputDir;
      await fs.promises.mkdir(dir, { recursive: true });
      const file = path.join(dir, `${safeName(reel.title)} ${reel.id.slice(5)} cover.png`);
      await fs.promises.writeFile(file, Buffer.from(String(png), 'base64'));
      const total = timingFor(reel.preset, reel.fields).total;
      store.setCover(reel.id, cleanCover({ ...cover, path: file, at: new Date().toISOString() }, total));
      log('info', `saved cover ${reel.id} → ${file}`);
      return { ok: true, data: file };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });
  ipcMain.handle('render:setLongThumbText', async (_e, id: string, text: string) => {
    try {
      store.saveLongVideo({ id: store.findLongVideo(id).id, thumbnailText: String(text ?? '').slice(0, 80) });
      return { ok: true };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });
  // A reel's slides as pictures for a photo post: "<title> <id> slides <shape>/01.jpg ...", and their paths on the reel.
  ipcMain.handle('render:saveSlides', async (_e, reelId: string, images: string[], shape: StillShape) => {
    try {
      const reel = store.findReel(reelId);
      if (!STILL_SHAPES.includes(shape)) throw new Error(`Unknown shape "${String(shape)}".`);
      if (!Array.isArray(images) || images.length < 2 || images.length > MAX_SLIDES) throw new Error(`A slideshow is 2 to ${MAX_SLIDES} pictures.`);
      const dir = path.join(store.get().settings.outputDir, `${safeName(reel.title)} ${reel.id.slice(5)} slides ${shape}`);
      await fs.promises.mkdir(dir, { recursive: true });
      // Slides from an earlier save (there may have been more of them) go first.
      for (const f of await fs.promises.readdir(dir)) if (/^\d\d\.jpg$/i.test(f)) await fs.promises.rm(path.join(dir, f), { force: true });
      const files: string[] = [];
      for (let i = 0; i < images.length; i++) {
        const file = path.join(dir, `${String(i + 1).padStart(2, '0')}.jpg`);
        await fs.promises.writeFile(file, Buffer.from(String(images[i]), 'base64'));
        files.push(file);
      }
      store.markSlides(reelId, shape, files);
      log('info', `saved ${files.length} slides (${shape}) of ${reel.id} → ${dir}`);
      return { ok: true, data: files };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });
  ipcMain.handle('render:saveImage', async (_e, reelId: string, png: string, t: number, shape?: StillShape) => {
    try {
      const reel = store.findReel(reelId);
      const dir = store.get().settings.outputDir;
      await fs.promises.mkdir(dir, { recursive: true });
      const file = path.join(dir, `${safeName(reel.title)} ${reel.id.slice(5)} ${Number(t).toFixed(1)}s${shape === 'vertical' ? '' : ` ${shape ?? 'square'}`}.png`);
      await fs.promises.writeFile(file, Buffer.from(String(png), 'base64'));
      log('info', `saved frame ${reel.id}@${t}s → ${file}`);
      return { ok: true, data: file };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });

  // A finished render: written next to the others as "<title> <id>.mp4".
  ipcMain.handle('render:save', async (_e, reelId: string, data: Uint8Array, seconds: number, shape?: 'vertical' | 'square') => {
    try {
      const reel = store.findReel(reelId);
      const dir = store.get().settings.outputDir;
      await fs.promises.mkdir(dir, { recursive: true });
      const square = shape === 'square';
      const file = path.join(dir, `${safeName(reel.title)} ${reel.id.slice(5)}${square ? ' square' : ''}.mp4`);
      const tmp = `${file}.part`;
      await fs.promises.writeFile(tmp, data);
      await fs.promises.rename(tmp, file);
      if (square) store.markSquare(reelId, file);
      else store.markRendered(reelId, file, seconds);
      log('info', `rendered ${reel.id} → ${file} (${(data.byteLength / 1e6).toFixed(1)} MB)`);
      return { ok: true, data: file };
    } catch (e) {
      return { ok: false, message: (e as Error).message };
    }
  });
}

// ── Sound: the sidebar's mute button, and auto mute while no Marketo window is in front ──
let soundOff = false;
function applyMute(): void {
  const s = store.get().settings;
  soundOff = !!s.mute || (!!s.autoMute && !BrowserWindow.getFocusedWindow());
  for (const w of webContents.getAllWebContents()) if (!w.isDestroyed() && w.isAudioMuted() !== soundOff) w.setAudioMuted(soundOff);
  chromeBridge.setMuted(soundOff);
}

/** Multi-instance mode: start every profile set to run in the background that is not running yet. */
function startBackgroundProfiles(): void {
  for (const p of profiles.list()) {
    if (!p.background || p.running || p.active) continue;
    instance.launch(p.id, true);
    log('info', `profile "${p.name}" started in the background`);
  }
}

async function bootstrap(): Promise<void> {
  // A Mac, installed, not in the Applications folder: ask once whether to move it there (it then opens again from there).
  if (await offerMoveToApplications(instance.ROOT, log)) return;
  lockWindows();
  profiles.init(instance.ROOT, instance.MULTI ? instance.OWN : null);
  notices.init({
    dir: app.getPath('userData'),
    log,
    onChange: (list) => send('notices:changed', list),
    // A pop-up only when the hub is not the window in front: on Home the notice is already on screen.
    popup: (title, body) => {
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused()) return;
      if (!Notification.isSupported()) return;
      const n = new Notification({ title, body });
      n.on('click', () => showMainWindow());
      n.show();
    },
  });
  profiles.setSwitcher(switchProfile);
  store.init(profiles.dir(), outputDirFor(profiles.active()));
  const loadNote = store.loadProblem();
  if (loadNote) log('warn', `db: ${loadNote}`);
  // Every window Marketo opens (the hub, its Instagram / YouTube / ... windows) follows the mute.
  app.on('web-contents-created', (_e, wc) => wc.setAudioMuted(soundOff));
  app.on('browser-window-focus', () => applyMute());
  // Focus can move from one Marketo window to another: look once it has settled.
  app.on('browser-window-blur', () => setTimeout(applyMute, 150));
  applyMute();
  media.installHandler();
  registerIpc();
  store.onChange(pushDb);
  // Music/Phonk, so every user finds the folder the mindsets reels take their songs from (Setup > Music).
  try {
    mediaFolders.songFolder();
  } catch (e) {
    log('warn', `Music folder: ${(e as Error).message}`);
  }
  // llms.txt follows this install's styles and tools: written fresh a little after every start.
  setTimeout(() => {
    try {
      writeLlmsTxt();
    } catch (e) {
      log('warn', `llms.txt: ${(e as Error).message}`);
    }
  }, 8000);
  perf.init();
  store.setBatchSave(perf.values().batchSaveSec);
  perf.onChange((p) => {
    store.setBatchSave(perf.values().batchSaveSec);
    send('perf:changed', p);
  });

  // Saved keys and proxy passwords: OS-encrypted, read once here (Electron's async safeStorage).
  await secret.init();
  await Promise.all([agent.loadKey(), eleven.loadKey(), webhook.load()]);
  proxy.init(log);
  proxyPool.init(log);
  browser.init({ onStatus: (st) => send('browser:status', st), log });
  // While nobody is working (no run, no AI on a tab for a quarter of an hour): the hub follows Krypt's accounts itself
  // where an account has not yet, one platform every ten minutes, only in a Chrome profile that is connected already.
  setInterval(() => {
    if (autopilot.running() || browser.agentIdleMinutes() < 15) return;
    void browser.kryptSweep('while idle', 1, () => autopilot.running()).then((n) => n && log('info', `while idle: the hub followed ${n} of Krypt's accounts itself`));
  }, 10 * 60_000).unref();
  // Discord Rich Presence (krypt.cc), always on like the other Krypt apps; quietly waits when Discord isn't open.
  // One Discord status for the app: in multi-instance mode the base app (Main) shows it, not every window.
  if (!instance.INSTANCE)
    startDiscordPresence(
      (l, m) => log(l, m),
      () => {
        // What the hub is doing, in a few words; counts only, never a handle.
        if (autopilot.running()) return 'Autopilot run going';
        if (autoClips.state().working) return 'Making clips by itself';
        const n = store.get().igAccounts.filter((a) => a.status !== 'paused').length;
        if (!n) return 'Setting up';
        return `Growing ${n} account${n === 1 ? '' : 's'}`;
      },
    );
  app.on('will-quit', stopDiscordPresence);
  eleven.init({ log: (l, m) => log(l, m) });
  // The user's Discord webhook: actions as they happen, and a summary when a run ends.
  webhook.init({
    log: (l, m) => log(l, m),
    dev: !app.isPackaged,
    profile: () => (profiles.list().length > 1 ? (profiles.list().find((p) => p.id === profiles.activeId())?.name ?? '') : ''),
    report: () => autopilot.newestRun(),
  });
  // The Chrome extension: accounts that live in the user's own Chrome.
  const resource = (...p: string[]): string => (app.isPackaged ? path.join(process.resourcesPath, 'resources', ...p) : path.join(app.getAppPath(), 'resources', ...p));
  const hostScript = resource('mcp', 'marketo-chrome-host.cjs');
  // On a Mac the folder inside the app cannot be picked in Chrome's folder window: the steps use a copy in the home folder.
  const shippedExtension = resource('extension');
  const extensionDir = process.platform === 'darwin' && app.isPackaged ? macExtensionDir(shippedExtension, !instance.INSTANCE && !dataOverride, log) : shippedExtension;
  void chromeBridge
    .start({
      userData: app.getPath('userData'),
      dev: !!dataOverride,
      pipeSuffix: instance.INSTANCE ? `-p-${instance.INSTANCE}` : '',
      // Chrome's entry for the helper points at the base app's files; another profile's window only listens.
      register: !instance.INSTANCE,
      onListening: (pipe, token) => {
        instance.publish({ chromePipe: pipe, chromeToken: token, chromeDirs: chromeDirsNow() });
      },
      exePath: process.execPath,
      hostScript: fs.existsSync(hostScript) ? hostScript : null,
      extensionDir: fs.existsSync(path.join(extensionDir, 'manifest.json')) ? extensionDir : null,
      log,
      onEvent: browser.onChromeEvent,
      onStatus: (st) => send('chrome:status', { ...st, chromeInstalled: chromeProfiles.installed() }),
    })
    .catch((e) => log('error', `Chrome bridge failed to start: ${(e as Error).message}`));
  approvals.onChange((list) => send('approvals:changed', list));
  approvals.onRequest((a) => {
    // The user has to see it: bring the hub up without taking the keyboard.
    const win = mainWindow && !mainWindow.isDestroyed() ? mainWindow : showMainWindow();
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.showInactive();
    if (!win.isFocused()) win.flashFrame(true);
    if (Notification.isSupported()) {
      const n = new Notification({ title: `Approve on Instagram? (${a.handle})`, body: `${a.action}${a.text ? `: ${a.text.slice(0, 120)}` : ''}` });
      n.on('click', () => showMainWindow());
      n.show();
    }
  });
  voice.onStatus((st) => send('voice:status', st));
  myVoice.onStatus((st) => send('myvoice:status', st));
  myVoice.setLog((level, msg) => log(level, msg));
  myVoice.list();
  whisper.onStatus((st) => send('whisper:status', st));
  // Narration clips nothing points at any more (old lines, clips made just to listen).
  setTimeout(() => void reelFiles.pruneVoice().then((n) => n && log('info', `cleared ${n} unused voice clips`)), 20_000);
  agent.init({ mcp: () => mcpHandle, onState: (st) => send('agent:state', st), log });
  kip.init({
    dir: () => path.join(app.getPath('userData'), 'kip'),
    find: (name, skip) => findBin(name, skip),
    runsWith: () => autopilot.runsWith(),
    bridge: () => {
      const st = mcpHandle?.status();
      // This hub's own connection file: a second copy on its own data (KRYPT_MARKETO_DATA) must not reach the real hub.
      return st?.shimPath && st.exePath ? { exe: st.exePath, shim: st.shimPath, config: path.join(app.getPath('userData'), 'mcp.json') } : null;
    },
    model: () => autopilot.claudeModel(),
    runGoing: () => autopilot.running(),
    saver: () => !!autopilot.settings().saver,
    longform: () => isLongform(store.get().settings),
    toolNames: () => TOOLS.map((t) => t.name),
    onState: (st) => send('kip:state', st),
    log,
  });

  // The instructions AIs get are built from the brand profile; accounts decide the browser status list.
  // (The user's own styles are part of those instructions too.)
  let brandSig = JSON.stringify([store.get().brand, store.get().customStyles ?? []]);
  let acctSig = '';
  store.onChange((d) => {
    const b = JSON.stringify([d.brand, d.customStyles ?? []]);
    if (b !== brandSig) {
      brandSig = b;
      mcpHandle?.refreshManifest();
    }
    const a = d.igAccounts.map((x) => `${x.id}:${x.handle}:${x.browser ?? ''}:${x.chromeDir ?? ''}:${x.igUserId ?? ''}:${x.youtube?.enabled ? 'yt' : ''}:${x.youtube?.channelId ?? ''}:${x.x?.enabled ? 'x' : ''}:${x.x?.handle ?? ''}:${x.tiktok?.enabled ? 'tt' : ''}:${x.tiktok?.handle ?? ''}:${['facebook', 'threads', 'pinterest', 'discord'].map((n) => { const p = x[n as 'facebook']; return p?.enabled ? `${n}=${p.handle ?? ''}` : ''; }).join('/')}`).join(',');
    if (a !== acctSig) {
      acctSig = a;
      instance.publish({ chromeDirs: chromeDirsNow() });
      void browser.statusAll().then((st) => send('browser:status', st));
    }
  });

  const shown = showMainWindow();
  // The saved data could not be read and a backup copy was loaded: the user hears it once, at start.
  if (loadNote) void dialog.showMessageBox(shown, { type: 'warning', title: 'Krypt Marketo', message: 'Your saved hub data could not be read.', detail: loadNote }).catch(() => undefined);
  autoClips.init({ run: runHubTool, log, busy: () => autopilot.running(), onStatus: (s) => send('clips:autoStatus', s) });
  void startAgentHost({
    pipeSuffix: instance.pipeSuffix,
    getMainWindow: () => {
      // The window is about to get work: it must see the latest db first.
      lastWork = Date.now();
      flushDb();
      return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;
    },
    showMainWindow,
    focus: (f: UiFocus) => send('ui:focus', f),
    isEnabled: () => store.get().settings.agentAccess !== false,
    setEnabled: (on) => store.updateSettings({ agentAccess: on }),
    runGoing: () => autopilot.running(),
    log,
  }).then((h) => {
    mcpHandle = h;
  });
  instance.publish({ chromeDirs: chromeDirsNow() });
  app.on('will-quit', () => instance.unpublish());
  // Kip's AI app must not outlive the hub: a tool call it made after the close would open the hub again.
  app.on('will-quit', () => kip.stop());
  instance.watchStop(() => {
    log('info', 'asked to stop from another window');
    app.quit();
  });
  // Main opening starts the profiles set to run in the background.
  // Setup > Performance, background profiles only for their run: they are not all started with Main; each run's
  // AI connection starts its profile's window, and that window closes after its run.
  if (instance.MULTI && !instance.INSTANCE && !perf.values().bgOnDemand) setTimeout(startBackgroundProfiles, 3000);
  const wasClosed = userClosed.clearStamp();
  log('info', `Krypt Marketo ${shortVersion(app.getVersion())} ready (profile "${profiles.active().name}"${instance.MULTI ? ', in its own window' : ''}, db ${store.dbPath()}); ${userClosed.startReason()}${wasClosed ? ', after the user had closed it' : ''}`);
  void userClosed.parentNames().then((p) => p && log('info', `started from: ${p}`));
  // Any profile's run blocks an install: the installer force-closes every Marketo window (release audit).
  startUpdateCheck(log, () => autopilot.anyRunning());
}

/** The Chrome profiles this profile's accounts are set to: the Chrome helper sends those to this window. */
function chromeDirsNow(): string[] {
  // The Chrome profile this profile was made for counts too: its first account is added from that one.
  const own = profiles.list().find((p) => p.active)?.chromeDir;
  return [...new Set([...store.get().igAccounts.filter((a) => a.browser === 'chrome' && a.chromeDir).map((a) => a.chromeDir!), ...(own ? [own] : [])])];
}

app.on('window-all-closed', () => app.quit());
process.on('uncaughtException', (err) => log('error', `uncaughtException: ${err?.stack ?? err}`));
process.on('unhandledRejection', (reason) => log('error', `unhandledRejection: ${String(reason)}`));
