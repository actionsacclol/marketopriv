import { app, net, shell } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { UpdateInfo } from '../shared/types';
import { pickRelease, releaseFileName, trustedDownload } from '../shared/release';
import * as instance from './instance';

// When Marketo starts, and every 12 hours after, it reads its own download page on krypt.cc. If an installer there
// has a higher version than this install, the sidebar says so. One click downloads the installer to Downloads, and a
// second click runs it and closes the hub, so the installer can replace the files.
// The request carries nothing about the user or the install. Only installers on krypt.cc's own hosts are fetched,
// and nothing is downloaded or run unless the user clicks.

/** The page whose installer names carry the version ("Krypt_Marketo_Setup_1.5.1_<n>.exe"). */
export const RELEASE_PAGE = 'https://krypt.cc/tools/marketo';
/** Older way, kept in case it is ever published: { "version": "1.5.1", "url": "https://krypt.cc/...", "notes": "one line" } */
export const VERSION_URL = 'https://krypt.cc/marketo/version.json';
const EVERY_MS = 12 * 3_600_000;

/** 0.1.0 reads as 0.1. */
export const shortVersion = (v: string): string => {
  const p = v.split('.');
  return p.length === 3 && p[2] === '0' ? `${p[0]}.${p[1]}` : v;
};

const parts = (v: string): number[] => v.split('.').map((x) => Number.parseInt(x, 10) || 0);

export function isNewer(latest: string, current: string): boolean {
  const a = parts(latest);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return false;
}

type Found = { version: string; url: string; file?: string; notes?: string };
type Download = NonNullable<UpdateInfo['download']>;

let found: Found | null = null;
let checkedAt: string | undefined;
let download: Download | null = null;
let busy: Promise<void> | null = null;
let logFn: (level: 'info' | 'warn' | 'error', msg: string) => void = () => {};
/** Is an autopilot run working right now (installing would cut it off). Set by main. */
let runGoing: () => boolean = () => false;

export function updateInfo(): UpdateInfo {
  const current = shortVersion(app.getVersion());
  if (!found) return { current, checkedAt };
  return { current, latest: shortVersion(found.version), url: found.url, notes: found.notes, checkedAt, canDownload: !!found.file, ...(download ? { download: { ...download } } : {}) };
}

/** The newest installer for this computer on the download page, or null when the page lists none. */
async function fromPage(): Promise<Found | null> {
  const res = await net.fetch(RELEASE_PAGE, { signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  if (!res.ok) return null;
  const r = pickRelease(await res.text(), process.platform, process.arch);
  return r ? { version: r.version, url: RELEASE_PAGE, ...(r.file ? { file: r.file } : {}) } : null;
}

async function fromJson(): Promise<Found | null> {
  const res = await net.fetch(VERSION_URL, { signal: AbortSignal.timeout(10_000), cache: 'no-store' });
  if (!res.ok) return null;
  const j = (await res.json()) as { version?: unknown; url?: unknown; notes?: unknown };
  const version = typeof j.version === 'string' && /^\d+(\.\d+){0,3}$/.test(j.version.trim()) ? j.version.trim() : null;
  if (!version) return null;
  // Only a page on krypt.cc is ever opened from here.
  const url = typeof j.url === 'string' && /^https:\/\/krypt\.cc\//.test(j.url) ? j.url : RELEASE_PAGE;
  const notes = typeof j.notes === 'string' ? j.notes.replace(/[\x00-\x1f]+/g, ' ').trim().slice(0, 160) || undefined : undefined;
  return { version, url, notes };
}

export async function checkNow(): Promise<UpdateInfo> {
  let latest: Found | null = null;
  try {
    latest = await fromPage();
  } catch {
    // Offline, or the page did not answer: try the older file below.
  }
  if (!latest) latest = await fromJson().catch(() => null);
  checkedAt = new Date().toISOString();
  const before = found?.version;
  found = latest && isNewer(latest.version, app.getVersion()) ? latest : null;
  if (!found) download = null;
  if (found && found.version !== before) {
    download = null;
    logFn('info', `Krypt Marketo ${shortVersion(found.version)} is out (this is ${shortVersion(app.getVersion())}): ${found.file ?? found.url}`);
    // Downloaded on an earlier start: ready to install without fetching it again.
    const ready = found.file ? path.join(app.getPath('downloads'), releaseFileName(found.file)) : '';
    if (ready && fs.existsSync(ready) && fs.statSync(ready).size > 1_000_000) {
      const size = fs.statSync(ready).size;
      download = { state: 'ready', got: size, total: size, path: ready };
    }
  }
  return updateInfo();
}

/** Fetch the installer into Downloads (the user pressed Download). Progress shows in updateInfo().download. */
export function downloadUpdate(): UpdateInfo {
  if (!found?.file) throw new Error(`No installer to download for this computer. Get it from ${found?.url ?? RELEASE_PAGE}.`);
  if (!trustedDownload(found.file)) throw new Error('That download is not on krypt.cc, so Marketo will not fetch it.');
  if (busy || download?.state === 'ready') return updateInfo();
  const file = found.file;
  const dest = path.join(app.getPath('downloads'), releaseFileName(file));
  const part = `${dest}.part`;
  download = { state: 'downloading', got: 0, path: dest };
  busy = (async () => {
    try {
      const res = await net.fetch(file, { cache: 'no-store' });
      if (!res.ok || !res.body) throw new Error(`krypt.cc answered ${res.status}`);
      const total = Number(res.headers.get('content-length')) || undefined;
      download = { state: 'downloading', got: 0, total, path: dest };
      const out = fs.createWriteStream(part);
      const reader = res.body.getReader();
      let got = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          got += value.byteLength;
          if (!out.write(Buffer.from(value))) await new Promise<void>((r) => out.once('drain', () => r()));
          download = { state: 'downloading', got, total, path: dest };
        }
      } finally {
        await new Promise<void>((resolve) => out.end(() => resolve()));
      }
      if (total && got !== total) throw new Error(`the download stopped early (${got} of ${total} bytes)`);
      if (got < 1_000_000) throw new Error('the file is too small to be the installer');
      fs.rmSync(dest, { force: true });
      fs.renameSync(part, dest);
      download = { state: 'ready', got, total: got, path: dest };
      logFn('info', `Update downloaded: ${dest}`);
    } catch (e) {
      fs.rmSync(part, { force: true });
      download = { state: 'failed', got: download?.got ?? 0, error: (e as Error).message };
      logFn('warn', `Update download failed: ${(e as Error).message}`);
    } finally {
      busy = null;
    }
  })();
  return updateInfo();
}

/** Run the downloaded installer. On Windows the hub closes so the installer can replace it; on a Mac the disk image opens. */
export async function installUpdate(): Promise<void> {
  if (download?.state !== 'ready' || !download.path || !fs.existsSync(download.path)) throw new Error('Download the update first.');
  if (runGoing()) throw new Error('An autopilot run is working right now. Install when it has finished (the Autopilot page shows it), so the run is not cut off.');
  const file = download.path;
  if (process.platform === 'win32') {
    // The other profile windows close themselves first (each saves its data): the installer would kill them.
    const others = [...instance.running().keys()].filter((id) => id !== instance.OWN);
    for (const id of others) instance.requestStop(id);
    for (let i = 0; i < 30 && [...instance.running().keys()].some((id) => id !== instance.OWN); i++) await new Promise((r) => setTimeout(r, 1000));
    spawn(file, [], { detached: true, stdio: 'ignore' }).unref();
    logFn('info', `Running the installer ${file} and closing the hub`);
    setTimeout(() => app.quit(), 800);
    return;
  }
  const err = await shell.openPath(file);
  if (err) throw new Error(`Could not open the installer: ${err}`);
}

export function startUpdateCheck(log: (level: 'info' | 'warn' | 'error', msg: string) => void, isRunGoing?: () => boolean): void {
  logFn = log;
  if (isRunGoing) runGoing = isRunGoing;
  setTimeout(() => void checkNow().catch(() => {}), 15_000);
  setInterval(() => void checkNow().catch(() => {}), EVERY_MS);
}
