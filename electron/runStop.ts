import { execFile } from 'node:child_process';

// Force stop: ending an autopilot run that is going right now. A run is a chain of processes (the scheduler's
// launcher, the run script, its watchdog, the AI app, the tool bridges the AI started), and every start of that chain
// names a file in the hub's autopilot folder. So the run is found by that folder's path on the command line, and
// everything it started is ended with it, top first (so the script cannot go on to its next step). Never Chrome and
// never the hub itself: a run can have opened either, and they are the user's.

export interface Proc {
  pid: number;
  ppid: number;
  name: string;
  cmd: string;
  /** When it started (ms); 0 = unknown. */
  born: number;
}

const norm = (s: string): string => s.toLowerCase().replace(/\\/g, '/');

/**
 * The processes of the runs working out of `dir`, in the order to end them (parents before children).
 * `hubPid` / `hubExe`: the hub, which is never ended, nor anything under it or under Chrome.
 */
export function pickToStop(all: Proc[], dir: string, hubPid: number, hubExe: string, also: Map<number, number> = new Map()): Proc[] {
  const d = norm(dir).replace(/\/+$/, '');
  const exe = norm(hubExe);
  // A run script (run.cmd, run.sh, run-part-*, run-extra-*) or a run's own tool settings (run-mcp-*.json): not any
  // file of the folder, so a report or the prompt open in an editor is left alone.
  const starts = (cmd: string): boolean => {
    const c = norm(cmd);
    for (let i = c.indexOf(d); i >= 0; i = c.indexOf(d, i + 1)) if (/^\/run(-[a-z0-9_-]+)?\.(cmd|sh|json)/.test(c.slice(i + d.length))) return true;
    return false;
  };
  // What an earlier press found and could not end (same number, same start time).
  const kept = (p: Proc): boolean => also.has(p.pid) && (!p.born || !also.get(p.pid) || also.get(p.pid) === p.born);
  const spared = (p: Proc): boolean => {
    if (p.pid === hubPid || p.pid === process.pid) return true;
    if (/^chrome(\.exe)?$/i.test(p.name) || /google chrome/i.test(p.cmd)) return true;
    const c = norm(p.cmd);
    if (c.includes('launched-by-agent')) return true;
    // The hub's own program, unless it is running as an AI's tool bridge (that one belongs to the run).
    return !!exe && c.includes(exe) && !c.includes('marketo-mcp');
  };
  const out: Proc[] = [];
  const seen = new Set<number>();
  for (const p of all) {
    if (seen.has(p.pid) || spared(p) || !(starts(p.cmd) || kept(p))) continue;
    seen.add(p.pid);
    out.push(p);
  }
  for (let i = 0; i < out.length; i++) {
    const parent = out[i];
    for (const c of all) {
      if (c.ppid !== parent.pid || seen.has(c.pid) || spared(c)) continue;
      // A number Windows gave out again to an older, unrelated process is not a child.
      if (c.born && parent.born && c.born < parent.born - 2000) continue;
      seen.add(c.pid);
      out.push(c);
    }
  }
  return out;
}

function run(file: string, args: string[], timeout = 30_000, env?: Record<string, string>): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, timeout, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8', ...(env ? { env: { ...process.env, ...env } } : {}) }, (err, stdout) => (err && !stdout ? reject(err) : resolve(String(stdout ?? ''))));
  });
}

/** Every process on this computer, with its command line. */
export async function listProcs(): Promise<Proc[]> {
  if (process.platform === 'win32') {
    // (The folder is matched here in the hub, not in this command: its own command line would match itself.)
    const ps = [
      "$ProgressPreference='SilentlyContinue'",
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8',
      "Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ p=[int]$_.ProcessId; pp=[int]$_.ParentProcessId; n=\"$($_.Name)\"; c=\"$($_.CommandLine)\"; b=$(if($_.CreationDate){[int64](($_.CreationDate.ToUniversalTime()-[datetime]'1970-01-01').TotalMilliseconds)}else{0}) } } | ConvertTo-Json -Compress",
    ].join('\n');
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')]);
    const raw = JSON.parse(out.slice(out.indexOf('['))) as Array<{ p: number; pp: number; n: string; c: string; b: number }>;
    return raw.map((r) => ({ pid: r.p, ppid: r.pp, name: r.n ?? '', cmd: r.c ?? '', born: Number(r.b) || 0 }));
  }
  // lstart is the start time as "Sun Nov 29 23:40:12 2026" (five words), in English whatever the Mac's language.
  const out = await run('/bin/ps', ['-axww', '-o', 'pid=,ppid=,lstart=,command='], 30_000, { LC_ALL: 'C' });
  const procs: Proc[] = [];
  for (const line of out.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+[\d:]+\s+\d{4})\s+(.*)$/.exec(line);
    if (!m) continue;
    const cmd = m[4];
    procs.push({ pid: Number(m[1]), ppid: Number(m[2]), name: cmd.split('/').pop()?.split(' ')[0] ?? '', cmd, born: Date.parse(m[3]) || 0 });
  }
  return procs;
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // "Not allowed" still means it is there.
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/** Processes a press found, until they are seen gone: once a run's script is ended, what it started no longer leads back to it. */
const remembered = new Map<number, number>();

/** End every process of the runs working out of `dir`. Returns how many were found, and how many are still there. */
export async function stopRuns(dir: string, hubExe: string): Promise<{ found: number; left: number; names: string[] }> {
  let found = 0;
  const names = new Set<string>();
  let last: Proc[] = [];
  // Twice: something started in the instant between the look and the stop is caught by the second look.
  for (let round = 0; round < 2; round++) {
    const hit = pickToStop(await listProcs(), dir, process.pid, hubExe, remembered);
    last = hit;
    if (!hit.length) break;
    if (round === 0) found = hit.length;
    for (const p of hit) {
      names.add(p.name);
      remembered.set(p.pid, p.born);
      try {
        process.kill(p.pid, 'SIGKILL');
      } catch {
        /* already gone */
      }
    }
    await new Promise((r) => setTimeout(r, 1200));
  }
  for (const pid of [...remembered.keys()]) if (!alive(pid)) remembered.delete(pid);
  return { found, left: last.filter((p) => alive(p.pid)).length, names: [...names] };
}
