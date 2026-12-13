import { app } from 'electron';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { MyVoiceInfo, MyVoiceStatus } from '../shared/types';
import { setMyNames } from '../shared/voice';
import { findBin } from './findBin';
import * as instance from './instance';
import * as voice from './voice';

// "My voice": the user's own voice, made from their own recordings and spoken on their own graphics card, free.
// Chatterbox (MIT licence, Resemble AI) runs in a Python of its own that the hub installs with uv into
// <data>/models/myvoice; resources/myvoice/server.py serves it on 127.0.0.1 with a per-start token. Voices live in
// <data>/myvoices/<id>/ (conds.pt = the voice; lora/ = optionally trained on the user's speech; meta.json).
// Chatterbox puts an inaudible watermark in every clip (Resemble's Perth): that is the model's, not ours.

const runtimeDir = (): string => path.join(instance.ROOT, 'models', 'myvoice');
export const voicesDir = (): string => path.join(instance.ROOT, 'myvoices');
const WIN = process.platform === 'win32';
const pyIn = (venv: string): string => (WIN ? path.join(venv, 'Scripts', 'python.exe') : path.join(venv, 'bin', 'python'));

/** Pinned so an install made today and one made next month behave the same (newer torch / transformers broke it). */
const PKGS = ['chatterbox-tts==0.1.7', 'peft==0.18.1', 'faster-whisper', 'setuptools<81'];
const TORCH_CUDA = ['torch==2.6.0+cu124', 'torchaudio==2.6.0+cu124', 'transformers==5.2.0', 'numpy<2.5'];

export const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
export const isMine = (v: string): boolean => /^me:[a-z0-9][a-z0-9-]{0,39}$/.test(v);

const resource = (...p: string[]): string => (app.isPackaged ? path.join(process.resourcesPath, 'resources', ...p) : path.join(app.getAppPath(), 'resources', ...p));

/** The Python with Chatterbox in it: the hub's own install, else one named by KRYPT_MYVOICE_PYTHON (a developer's). */
function python(): string | null {
  const own = pyIn(path.join(runtimeDir(), '.venv'));
  if (fs.existsSync(own)) return own;
  const env = process.env.KRYPT_MYVOICE_PYTHON;
  return env && fs.existsSync(env) ? env : null;
}

// ── Voices ────────────────────────────────────────────────────────────────
export function list(): MyVoiceInfo[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(voicesDir());
  } catch {
    return [];
  }
  const out: MyVoiceInfo[] = [];
  for (const id of names) {
    const dir = path.join(voicesDir(), id);
    if (!ID_RE.test(id) || !fs.existsSync(path.join(dir, 'conds.pt'))) continue;
    let meta: Partial<MyVoiceInfo> = {};
    try {
      meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')) as Partial<MyVoiceInfo>;
    } catch {
      // no meta: still a voice
    }
    out.push({ id: `me:${id}`, name: String(meta.name || id), made: String(meta.made || ''), trained: fs.existsSync(path.join(dir, 'lora')), note: meta.note ? String(meta.note) : undefined });
  }
  setMyNames(out);
  return out;
}

const dirOf = (v: string): string => {
  if (!isMine(v)) throw new Error(`"${v}" is not one of your own voices.`);
  const dir = path.join(voicesDir(), v.slice(3));
  if (!fs.existsSync(path.join(dir, 'conds.pt'))) throw new Error(`Your voice "${v.slice(3)}" is not on this computer any more. Pick another voice on the Voices page.`);
  return dir;
};

// ── The server ────────────────────────────────────────────────────────────
let proc: ChildProcess | null = null;
let port = 0;
let token = '';
let starting: Promise<void> | null = null;
let lastError: string | null = null;
let device: string | null = null;
let log: (level: 'info' | 'warn', msg: string) => void = () => {};
export const setLog = (fn: typeof log): void => {
  log = fn;
};

const freePort = (): Promise<number> =>
  new Promise((res, rej) => {
    const s = net.createServer();
    s.once('error', rej);
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => res(p));
    });
  });

async function call<T>(method: 'GET' | 'POST', p: string, body?: unknown, timeoutMs = 120_000): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { 'X-Token': token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    return (await r.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

/** Start the voice server (once) and wait for its model to load (about 20 s the first time on a fast card). */
function ensure(): Promise<void> {
  if (proc && !proc.killed && device) return Promise.resolve();
  if (starting) return starting;
  starting = (async () => {
    const py = python();
    if (!py) throw new Error('My voice is not installed yet. Install it on the Voices page (My voice).');
    port = await freePort();
    token = randomBytes(16).toString('hex');
    lastError = null;
    const p = spawn(py, [resource('myvoice', 'server.py'), String(port)], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, MK_PARENT_PID: String(process.pid), MK_VOICE_TOKEN: token, PYTHONIOENCODING: 'utf-8', HF_HUB_DISABLE_SYMLINKS_WARNING: '1', HF_HUB_DISABLE_TELEMETRY: '1' },
    });
    proc = p;
    let tail = '';
    p.stdout?.resume();
    p.stderr?.on('data', (d: Buffer) => {
      tail = (tail + d.toString()).slice(-4000);
    });
    p.once('exit', (code) => {
      if (proc === p) {
        proc = null;
        device = null;
      }
      if (code) log('warn', `[myvoice] server stopped (${code}): ${tail.split(/\r?\n/).filter((l) => /Error|error/.test(l)).slice(-2).join(' | ')}`);
    });
    const until = Date.now() + 240_000;
    for (;;) {
      await new Promise((r) => setTimeout(r, 1000));
      if (!proc) throw new Error(`My voice did not start: ${tail.split(/\r?\n/).filter(Boolean).slice(-1)[0] ?? 'it stopped'}`);
      const h = await call<{ ready: boolean; device: string | null; error: string | null }>('GET', '/health', undefined, 5000).catch(() => null);
      if (h?.error) throw new Error(`My voice could not load: ${h.error}`);
      if (h?.ready) {
        device = h.device;
        log('info', `[myvoice] ready on ${device}`);
        return;
      }
      if (Date.now() > until) throw new Error('My voice took too long to load.');
    }
  })()
    .catch((e) => {
      lastError = (e as Error).message;
      stop();
      throw e;
    })
    .finally(() => {
      starting = null;
    });
  return starting;
}

export function stop(): void {
  const p = proc;
  proc = null;
  device = null;
  if (p && !p.killed) {
    try {
      p.stdin?.end();
      p.kill();
    } catch {
      // gone
    }
  }
}

let idle: NodeJS.Timeout | null = null;
/** The model holds about 3 GB of graphics memory: let it go after 10 quiet minutes. */
const touch = (): void => {
  if (idle) clearTimeout(idle);
  idle = setTimeout(stop, 10 * 60_000);
};

/** One line in the user's voice, written into the open profile's voice folder as `name`. */
export async function speak(req: { voice: string; text: string; name: string; exaggeration?: number }): Promise<{ file: string; dur: number; words?: number[] }> {
  if (!/^[a-z0-9_-]{1,80}\.wav$/i.test(req.name)) throw new Error(`Bad voice file name "${req.name}".`);
  const dir = dirOf(req.voice);
  const text = String(req.text ?? '').trim();
  if (!text) throw new Error('Nothing to say.');
  await ensure();
  touch();
  const out = path.join(voice.voiceDir(), req.name);
  const r = await call<{ ok: boolean; error?: string; dur: number; words?: number[] }>('POST', '/speak', { voice_dir: dir, text, out, exaggeration: req.exaggeration ?? 0.5 }, 180_000);
  touch();
  if (!r.ok) throw new Error(`My voice failed: ${r.error ?? 'unknown error'}`);
  return { file: out, dur: r.dur, ...(r.words?.length ? { words: r.words } : {}) };
}

// ── Making a voice ────────────────────────────────────────────────────────
const MEDIA = /\.(mp4|mkv|mov|webm|m4v|avi|mp3|wav|m4a|flac|ogg|aac)$/i;
let making: { name: string; step: string; done: number; total: number } | null = null;

/** Video and audio files in a folder and one level of sub-folders (the user's Videos folder), newest first. */
export function mediaIn(dir: string): string[] {
  const out: Array<[string, number]> = [];
  const walk = (d: string, depth: number): void => {
    let ents: fs.Dirent[] = [];
    try {
      ents = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      const p = path.join(d, e.name);
      // The hub's own renders are AI voices, not the user.
      if (e.isDirectory() && depth < 1 && e.name !== 'Krypt Marketo') walk(p, depth + 1);
      else if (e.isFile() && MEDIA.test(e.name)) out.push([p, fs.statSync(p).mtimeMs]);
    }
  };
  walk(dir, 0);
  return out.sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}

/**
 * Make a voice from the user's own recordings (videos or audio): the hub listens to them, keeps the talking that is
 * the main speaker, and builds the voice from it (a few minutes per hour of recordings). Progress comes through onStatus.
 */
export async function make(name: string, files: string[]): Promise<void> {
  if (making) throw new Error('A voice is being made already.');
  const list = files.filter((f) => MEDIA.test(f) && fs.existsSync(f));
  if (!list.length) throw new Error('No video or audio files to listen to.');
  const id = (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'my-voice').slice(0, 40);
  const dir = path.join(voicesDir(), id);
  making = { name, step: 'Loading the voice model', done: 0, total: list.length };
  void status().then(notify);
  try {
    await ensure();
    const r = await call<{ ok: boolean; error?: string }>('POST', '/enroll', { files: list, voice_dir: dir, name });
    if (!r.ok) throw new Error(r.error ?? 'Could not start.');
    for (;;) {
      await new Promise((res) => setTimeout(res, 2000));
      touch();
      const j = await call<{ state: string; step: string; done: number; total: number; error: string | null }>('GET', '/job', undefined, 10_000);
      making = { name, step: j.step, done: j.done, total: j.total };
      void status().then(notify);
      if (j.state === 'error') throw new Error(j.error ?? 'Making the voice failed.');
      if (j.state === 'done') break;
    }
    log('info', `[myvoice] voice "${name}" made from ${list.length} files`);
  } catch (e) {
    lastError = (e as Error).message;
    throw e;
  } finally {
    making = null;
    notify(await status());
  }
}

// ── Install ───────────────────────────────────────────────────────────────
let installing = false;
let step = '';
let notify: (s: MyVoiceStatus) => void = () => {};
export const onStatus = (cb: (s: MyVoiceStatus) => void): void => {
  notify = cb;
};

let gpuCache: string | null | undefined;
/** The NVIDIA card, if there is one (the voice is far too slow without one; Macs use their own chip). */
export async function gpu(): Promise<string | null> {
  if (gpuCache !== undefined) return gpuCache;
  if (process.platform === 'darwin') return (gpuCache = os.arch() === 'arm64' ? 'Apple Silicon' : null);
  gpuCache = await new Promise<string | null>((res) =>
    execFile('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader'], { windowsHide: true, timeout: 8000 }, (err, out) => res(err ? null : String(out).split(/\r?\n/)[0]?.trim() || null)),
  );
  return gpuCache;
}

export const status = async (): Promise<MyVoiceStatus> => ({
  installed: !!python(),
  installing,
  step,
  running: !!device,
  device,
  gpu: await gpu(),
  error: lastError,
  voices: list(),
  making,
});

const run = (cmd: string, args: string[], cwd: string): Promise<void> =>
  new Promise((res, rej) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true, env: { ...process.env, UV_PYTHON_INSTALL_DIR: path.join(runtimeDir(), 'python') } });
    let tail = '';
    const keep = (d: Buffer): void => {
      tail = (tail + d.toString()).slice(-3000);
    };
    p.stdout.on('data', keep);
    p.stderr.on('data', keep);
    p.once('error', rej);
    p.once('exit', (code) => (code === 0 ? res() : rej(new Error(`${path.basename(cmd)} ${args[0]} failed: ${tail.split(/\r?\n/).filter(Boolean).slice(-2).join(' ')}`))));
  });

/**
 * Install the voice runtime: Python 3.11 and Chatterbox through uv (about 5 GB with the graphics-card build of
 * torch; the voice model itself, about 3 GB, comes down the first time a line is spoken). uv is used from the PATH;
 * without it the user is told where to get it (one command).
 */
export async function install(): Promise<void> {
  if (installing || python()) return;
  installing = true;
  lastError = null;
  const set = (s: string): void => {
    step = s;
    void status().then(notify);
  };
  try {
    const uv = await findBin('uv');
    if (!uv) throw new Error('My voice is installed with uv, which is not on this computer yet. Install it (Windows PowerShell: powershell -c "irm https://astral.sh/uv/install.ps1 | iex"; Mac: curl -LsSf https://astral.sh/uv/install.sh | sh), then press Install again.');
    const dir = runtimeDir();
    await fs.promises.mkdir(dir, { recursive: true });
    const venv = path.join(dir, '.venv');
    const py = pyIn(venv);
    set('Getting Python 3.11');
    await run(uv, ['venv', '--python', '3.11', venv], dir);
    set('Installing Chatterbox (a few GB, this takes a while)');
    await run(uv, ['pip', 'install', '--python', py, ...PKGS], dir);
    if (process.platform !== 'darwin' && (await gpu())) {
      set('Installing the graphics-card build');
      await run(uv, ['pip', 'install', '--python', py, ...TORCH_CUDA, '--index-url', 'https://download.pytorch.org/whl/cu124', '--extra-index-url', 'https://pypi.org/simple', '--index-strategy', 'unsafe-best-match'], dir);
    }
    // Pulled in by newer packages, and it breaks this transformers on load.
    await run(uv, ['pip', 'uninstall', '--python', py, 'kernels'], dir).catch(() => {});
    step = '';
  } catch (e) {
    lastError = (e as Error).message;
    // A half-made Python would look installed.
    await fs.promises.rm(path.join(runtimeDir(), '.venv'), { recursive: true, force: true }).catch(() => {});
  } finally {
    installing = false;
    step = '';
    notify(await status());
  }
}

app.on('will-quit', stop);
