import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// macOS only. The Chrome extension ships inside the app (Krypt Marketo.app/Contents/Resources/resources/extension),
// and Chrome's "Load unpacked" folder window cannot click into an app. So the hub keeps a copy in a plain folder in
// the user's home folder and points the setup steps at that one. The copy is refreshed whenever the app ships
// another version: Chrome reads the extension from its folder each time it loads or reloads it, so after a Marketo
// update the hub's "reload" request (chromeBridge.ts) picks the new files up from the copy.
//
// The copy keeps the extension's id: the id comes from the "key" in manifest.json, not from the folder it is in
// (shared/chromeExt.ts). A manifest without a key is never copied, because its id would change with the path and
// Chrome's entry for the helper would no longer let it connect.
//
// The home folder, not Documents: macOS asks for permission before an app reads or writes Documents, Desktop and
// Downloads, and Chrome would need that permission too every time it loads the extension.

/** Where the copy lives: ~/Krypt Marketo/Chrome extension. */
export const macCopyDir = (): string => path.join(os.homedir(), 'Krypt Marketo', 'Chrome extension');

interface Manifest {
  version?: unknown;
  key?: unknown;
}

function manifestOf(dir: string): Manifest | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8').replace(/^﻿/, '')) as Manifest;
  } catch {
    return null;
  }
}

/** Every file under a folder, as paths relative to it. */
function filesIn(dir: string, sub = ''): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(dir, sub), { withFileTypes: true })) {
    if (e.name === '.DS_Store') continue;
    const rel = sub ? path.join(sub, e.name) : e.name;
    if (e.isDirectory()) out.push(...filesIn(dir, rel));
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

/**
 * The folder the user should load into Chrome on a Mac: the copy in the home folder, made or refreshed here when it
 * is missing, incomplete or another version than the one this app ships. Falls back to the folder inside the app
 * when the copy cannot be written (the steps then show that one, as before).
 *
 * `refresh`: false for another profile's window in multi-instance mode; the base app is the one that writes.
 */
export function macExtensionDir(shipped: string, refresh: boolean, log: (level: 'info' | 'warn' | 'error', message: string) => void): string {
  const want = manifestOf(shipped);
  const version = typeof want?.version === 'string' ? want.version : '';
  // Nothing to copy (the caller reports a missing extension), or no key: the id would follow the folder.
  if (!version) return shipped;
  if (typeof want?.key !== 'string' || !want.key) {
    log('warn', 'Chrome extension: its manifest has no key, so it is not copied out of the app (its id would change)');
    return shipped;
  }
  const dest = macCopyDir();
  try {
    const files = filesIn(shipped);
    const have = manifestOf(dest);
    const current = have?.version === version && have.key === want.key && files.every((f) => fs.existsSync(path.join(dest, f)));
    if (current) return dest;
    if (!refresh) return have ? dest : shipped;
    // The manifest goes last: a copy that stopped half way still reads as the old version and is done again next start.
    for (const f of files.filter((x) => x !== 'manifest.json')) {
      fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true });
      fs.writeFileSync(path.join(dest, f), fs.readFileSync(path.join(shipped, f)));
    }
    fs.mkdirSync(dest, { recursive: true });
    fs.writeFileSync(path.join(dest, 'manifest.json'), fs.readFileSync(path.join(shipped, 'manifest.json')));
    log('info', `Chrome extension ${version} copied to ${have ? 'refresh' : 'make'} the folder Chrome loads it from (was ${typeof have?.version === 'string' ? have.version : 'not there'})`);
    return dest;
  } catch (e) {
    log('warn', `Chrome extension: could not copy it out of the app (${(e as Error).message}); the steps show the folder inside the app`);
    return shipped;
  }
}
