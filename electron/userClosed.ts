import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as instance from './instance';

// A tester's log (2026-12-19): the hub opened again every one to three minutes after they closed it, twelve times in
// twenty minutes, and the log could not say who started it. Two parts:
// 1. Closed means closed: when the user closes a window by hand, a stamp is left. The AI bridge
//    (resources/mcp/marketo-mcp.cjs) does not reopen that profile while the stamp is there, unless a scheduled or extra
//    autopilot run is going (its flags in autopilot/). Any start of the window removes it.
// 2. Every start says what started it: an AI app through the bridge (--launched-by-agent), a run's background start,
//    or neither, plus the names of the programs above it (names only, never command lines).

/** The stamp's file for a profile; the bridge reads the same name. */
export const stampFile = (id: string = instance.OWN): string => path.join(instance.ROOT, `closed-by-user-${id}.flag`);

export function markClosedByUser(): void {
  try {
    fs.writeFileSync(stampFile(), new Date().toISOString());
  } catch {
    /* best effort: without it the old behaviour stays */
  }
}

/** At start: the window is open again, so AI apps may reopen it after the next close. */
export function clearStamp(): boolean {
  try {
    const was = fs.existsSync(stampFile());
    fs.rmSync(stampFile(), { force: true });
    return was;
  } catch {
    return false;
  }
}

/** What started this window, from its own arguments. */
export function startReason(argv: string[] = process.argv): string {
  const agent = argv.find((a) => a.startsWith('--launched-by-agent='));
  if (agent) return `started by an AI app (${agent.slice('--launched-by-agent='.length) || 'unknown'})`;
  if (argv.includes('--background')) return 'started in the background';
  return 'started by hand or by Windows';
}

/** Windows: the names of the two programs above this one (an AI app shows as node or its own name). Names only. */
export function parentNames(): Promise<string | null> {
  if (process.platform !== 'win32' || !process.ppid) return Promise.resolve(null);
  const ps = `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${Number(process.ppid)}" -ErrorAction SilentlyContinue; if ($p) { $g = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)" -ErrorAction SilentlyContinue; "$($p.Name) < $(if ($g) { $g.Name } else { 'gone' })" }`;
  return new Promise((resolve) =>
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 15_000 }, (err, out) => resolve(err ? null : String(out).trim().slice(0, 120) || null)),
  );
}
