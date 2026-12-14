import { isVoiced, storyBeats, storyVoiceSig, timingFor, num, type StoryBeat } from '@shared/presets';
import { storySfx } from '@shared/sfx';
import type { Fields, Reel } from '@shared/types';
import { ELEVEN_DEFAULT_SPEED, ELEVEN_SPEED, cleanTune, clipKey, isEleven, isMine, readVoiceCache, voiceName, withRise, elevenPace, elevenRise, type VoiceCache, type VoiceTune } from '@shared/voice';
import { lexiconFor, spokenText } from '@shared/pronounce';
import { mediaUrl } from '../media';
import { scheduleSfx } from './sfx';
import { scheduleRoomTone, scheduleSamples } from './samples';
import { BED_STYLES, duckGain, renderBed, seedOf, type BedStyle } from './bed';

// Soundtrack for story reels: each beat's line is spoken by Kokoro-82M (the
// on-device voice engine from Krypt Studio / Krypt Editor, kokoro/ is copied
// from Krypt Editor) and cached as a WAV by voice + speed + text, so editing
// one line only regenerates that line. The clips are laid out on the reel's
// timeline with the synthesized sound effects (sfx.ts) into one stereo track
// that the preview and the export play.
//
// A voice can be tuned (shared/voice.ts VoiceTune): a second voice blended in
// (inside the model), pitch (the line is generated slower or faster and then
// resampled back to its length), and warmth / clarity (two shelf filters).
// The Voices page plays the same clips a reel would get.

const SAMPLE_RATE = 24000;
const MIX_RATE = 48000;
/** Loudness every line is levelled to before mixing (linear RMS). */
const TARGET_RMS = 0.085;

let worker: Worker | null = null;
let queue: Promise<unknown> = Promise.resolve();
const workerFor = (): Worker => (worker ??= new Worker(new URL('./kokoro/kokoroWorker.ts', import.meta.url), { type: 'module' }));

/** Whether this computer's graphics card says the voice right (the worker checks once; some cards give noise). */
const BACKEND_KEY = 'kokoro-backend-v1';
const backendHint = (): string | undefined => {
  try {
    return localStorage.getItem(BACKEND_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};
const rememberBackend = (b: string): void => {
  try {
    localStorage.setItem(BACKEND_KEY, b);
  } catch {
    /* private storage off: the check runs again next time */
  }
};

interface RunJob {
  text: string;
  speed: number;
  modelUrl: string;
  voiceUrl: string;
  blendUrl?: string;
  blend?: number;
  lexicon?: Record<string, string>;
}

function run(job_: RunJob): Promise<Float32Array> {
  const job = (): Promise<Float32Array> =>
    new Promise((resolve, reject) => {
      const w = workerFor();
      w.onmessage = (e: MessageEvent<{ type: string; audio?: Float32Array; message?: string; backend?: string }>) => {
        const m = e.data;
        if (m.type === 'backend' && m.backend) rememberBackend(m.backend);
        if (m.type === 'done' && m.audio) resolve(m.audio);
        else if (m.type === 'error') reject(new Error(m.message ?? 'Speech generation failed.'));
      };
      w.onerror = (e) => {
        w.terminate();
        if (worker === w) worker = null;
        reject(new Error(e.message || 'The speech worker crashed.'));
      };
      w.postMessage({ type: 'run', backend: backendHint(), ...job_ });
    });
  const p = queue.then(job, job);
  queue = p.catch(() => undefined);
  return p;
}

/** Float32 PCM (one array per channel) → 16-bit WAV bytes. */
function wav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const ch = channels.length;
  const frames = channels[0].length;
  const dataLen = frames * ch * 2;
  const dv = new DataView(new ArrayBuffer(44 + dataLen));
  const tag = (off: number, s: string): void => {
    for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i));
  };
  tag(0, 'RIFF');
  dv.setUint32(4, 36 + dataLen, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, ch, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * ch * 2, true);
  dv.setUint16(32, ch * 2, true);
  dv.setUint16(34, 16, true);
  tag(36, 'data');
  dv.setUint32(40, dataLen, true);
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      dv.setInt16(44 + (i * ch + c) * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
  }
  return new Uint8Array(dv.buffer);
}

async function decode(path: string): Promise<AudioBuffer> {
  const res = await fetch(mediaUrl(path));
  if (!res.ok) throw new Error(`Couldn't read the voice clip (${res.status}).`);
  return new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE).decodeAudioData(await res.arrayBuffer());
}

async function saveWav(name: string, channels: Float32Array[], rate = SAMPLE_RATE): Promise<string> {
  const r = await window.marketo.voice.save(name, wav(channels, rate));
  if (!r.ok || !r.data) throw new Error(r.message ?? 'Saving the voice clip failed.');
  return r.data;
}

/** Resample by `ratio` (2 = half as long, an octave up) with a windowed-sinc filter, so nothing folds back. */
function resample(x: Float32Array, ratio: number): Float32Array {
  const n = Math.max(1, Math.floor(x.length / ratio));
  const out = new Float32Array(n);
  const A = 8;
  // Shrinking the signal needs a lower cutoff.
  const cut = Math.min(1, 1 / ratio);
  const reach = A / cut;
  for (let i = 0; i < n; i++) {
    const c = i * ratio;
    const from = Math.max(0, Math.ceil(c - reach));
    const to = Math.min(x.length - 1, Math.floor(c + reach));
    let sum = 0;
    let norm = 0;
    for (let j = from; j <= to; j++) {
      const d = (j - c) * cut;
      const w = d === 0 ? 1 : (Math.sin(Math.PI * d) / (Math.PI * d)) * (Math.sin((Math.PI * d) / A) / ((Math.PI * d) / A));
      sum += x[j] * w;
      norm += w;
    }
    out[i] = norm ? sum / norm : 0;
  }
  return out;
}

/** Pitch (by resampling a line generated at the matching pace) and tone. */
async function shape(audio: Float32Array, factor: number, warmth: number, clarity: number): Promise<Float32Array> {
  let x = factor === 1 ? audio : resample(audio, factor);
  if (warmth || clarity) {
    const ctx = new OfflineAudioContext(1, x.length, SAMPLE_RATE);
    const buf = ctx.createBuffer(1, x.length, SAMPLE_RATE);
    buf.getChannelData(0).set(x);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 220;
    low.gain.value = warmth;
    const high = ctx.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = 3800;
    high.gain.value = clarity;
    src.connect(low).connect(high).connect(ctx.destination);
    src.start();
    x = (await ctx.startRendering()).getChannelData(0).slice();
  }
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.99) for (let i = 0; i < x.length; i++) x[i] *= 0.99 / peak;
  return x;
}

let modelInfo: { at: number; value: { dir: string | null; voices: string[] } } | null = null;
async function voiceModel(): Promise<{ dir: string | null; voices: string[] }> {
  if (modelInfo && modelInfo.value.dir && Date.now() - modelInfo.at < 60_000) return modelInfo.value;
  modelInfo = { at: Date.now(), value: await window.marketo.voice.model() };
  return modelInfo.value;
}

/**
 * One line spoken by a voice, as a cached WAV. `speed` is the line's pace
 * (a beat can have its own). `prefix` names clips that are only for
 * listening (the Voices page), so the hub can clear them out later.
 */
export async function speakClip(say: string, tune: VoiceTune, speed: number, opts: { prefix?: string; onStatus?: (s: string) => void } = {}): Promise<{ file: string; dur: number; key: string; made: boolean; words?: number[] }> {
  const t = cleanTune(tune);
  const key = clipKey(t, speed, say);
  const name = `${opts.prefix ?? ''}${key}.wav`;
  const hit = await window.marketo.voice.find(name);
  if (hit) return { file: hit, dur: (await decode(hit)).duration, key, made: false };
  // The user's own voice: spoken by the hub's local voice server (free, so previews have it too).
  if (isMine(t.voice)) {
    opts.onStatus?.(say.slice(0, 40));
    const r = await window.marketo.myVoice.speak({ voice: t.voice, text: spokenText(say), name });
    if (!r.ok || !r.data) throw new Error(r.message ?? 'My voice failed.');
    if (!t.warmth && !t.clarity) return { file: r.data.file, dur: r.data.dur, key, made: true, ...(r.data.words ? { words: r.data.words } : {}) };
    const audio = await shape((await decode(r.data.file)).getChannelData(0), 1, t.warmth, t.clarity);
    return { file: await saveWav(name, [audio]), dur: audio.length / SAMPLE_RATE, key, made: true, ...(r.data.words ? { words: r.data.words } : {}) };
  }
  const model = await voiceModel();
  if (!model.dir) throw new Error('The voice model isn’t installed yet. The user downloads it once on the Voices page (about 340 MB). Until then, set voiceover to false on this reel.');
  for (const v of [t.voice, t.blend].filter(Boolean)) if (!model.voices.includes(v)) throw new Error(`Voice "${v}" isn’t installed.`);
  opts.onStatus?.(say.slice(0, 40));
  const sep = model.dir.includes('\\') ? '\\' : '/';
  const url = (f: string): string => mediaUrl(`${model.dir}${sep}${f}`);
  // A deeper voice is the line spoken faster, then slowed back down to its length (and the other way round).
  const factor = Math.pow(2, t.pitch / 12);
  const spoken = spokenText(say);
  const raw = await run({
    text: spoken,
    speed: Math.min(2, Math.max(0.5, speed / factor)),
    modelUrl: url('model.onnx'),
    voiceUrl: url(`${t.voice}.bin`),
    ...(t.blend ? { blendUrl: url(`${t.blend}.bin`), blend: t.blendAmount } : {}),
    lexicon: lexiconFor(say),
  });
  const audio = await shape(raw, factor, t.warmth, t.clarity);
  return { file: await saveWav(name, [audio]), dur: audio.length / SAMPLE_RATE, key, made: true };
}

/** Silence below this (linear) at either end of an ElevenLabs line is trimmed to a short pad. */
const TRIM_BELOW = 0.01;
const PAD = 0.06;

/** One line bought from ElevenLabs, levelled like the rest and cached as a WAV under its key. */
/** Letters per second between the first and last spoken letter (from ElevenLabs' timings), or 0 if unknown. */
function paceOf(al: { chars: string[]; starts: number[]; ends: number[] } | undefined): number {
  if (!al) return 0;
  const idx = al.chars.map((c, i) => (/[\p{L}\p{N}]/u.test(c) ? i : -1)).filter((i) => i >= 0);
  if (idx.length < 15) return 0;
  const span = al.ends[idx[idx.length - 1]] - al.starts[idx[0]];
  return span > 0.3 ? idx.length / span : 0;
}

/** The reel being voiced now (renders run one at a time): its lines share one model. */
let elFor: { reel?: string; full?: boolean } = {};

/** A line runs this much faster than the reel's usual pace before it is re-voiced (ElevenLabs often rushes the opening line). */
const PACE_RUSHED = 1.12;
/** Most lines re-voiced per reel for pace, so a bad day costs little. */
const PACE_RETAKES = 2;

/** When each word starts (seconds into the audio) from ElevenLabs' letter timings: a word starts at its first letter after a space. */
function wordStarts(al: { chars: string[]; starts: number[]; ends: number[] } | undefined): number[] {
  if (!al) return [];
  const out: number[] = [];
  let inWord = false;
  al.chars.forEach((c, i) => {
    const space = /\s/.test(c);
    if (!space && !inWord) out.push(al.starts[i] ?? 0);
    inWord = !space;
  });
  return out;
}

async function speakEleven(key: string, say: string, tune: VoiceTune, speed: number, prev: string, next: string): Promise<{ file: string; dur: number; pace: number; words?: number[]; note?: string }> {
  // A lifted voice (voice_rise): read slower, then played back faster by the same factor.
  const factor = riseFactor(tune);
  const r = await window.marketo.eleven.tts({ voice: tune.voice.slice(3), text: spokenText(say), speed: readSpeed(speed, factor), prev, next, ...elFor });
  if (!r.ok || !r.data) throw new Error(r.message ?? 'ElevenLabs failed.');
  const pace = paceOf(r.data.alignment) * factor;
  const buf = await new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE).decodeAudioData(r.data.audio.slice().buffer);
  let x = buf.getChannelData(0);
  let a = 0;
  let b = x.length - 1;
  while (a < b && Math.abs(x[a]) < TRIM_BELOW) a++;
  while (b > a && Math.abs(x[b]) < TRIM_BELOW) b--;
  const pad = Math.round(PAD * SAMPLE_RATE);
  const cut = Math.max(0, a - pad);
  x = x.slice(cut, Math.min(x.length, b + pad));
  const audio = await shape(x, factor, tune.warmth, tune.clarity);
  const dur = audio.length / SAMPLE_RATE;
  // Word starts moved by the trimmed silence, so captions and mouths follow the real voice.
  const words = wordStarts(r.data.alignment).map((s) => Math.round(Math.min(dur, Math.max(0, (s - cut / SAMPLE_RATE) / factor)) * 1000) / 1000);
  return { file: await saveWav(`${key}.wav`, [audio]), dur, pace, ...(words.length ? { words } : {}), ...(r.data.note ? { note: r.data.note } : {}) };
}

/** How much faster a lifted ElevenLabs voice is played back (1 = not lifted). */
const riseFactor = (t: VoiceTune): number => (isEleven(t.voice) && t.pitch ? Math.pow(2, t.pitch / 12) : 1);
/** The speed a line is read at so that, played back `factor` times faster, it lands on the reel's pace. */
const readSpeed = (speed: number, factor: number): number => Math.min(ELEVEN_SPEED.max, Math.max(ELEVEN_SPEED.min, speed / factor));

let notes: string[] = [];
/** What happened with paid voices in the last build (budget fallbacks, errors), once. */
export function takeVoiceNotes(): string[] {
  const n = notes;
  notes = [];
  return n;
}

const pending = new Map<string, Promise<Reel>>();

/**
 * Make sure a story reel's soundtrack matches its beats: speak any new lines,
 * stretch beats to fit (via the cache field), and mix voice + effects.
 * Returns the reel as saved (unchanged when nothing was needed).
 */
export function ensureVoiceover(reel: Reel, onStatus?: (s: string) => void, opts: { final?: boolean } = {}): Promise<Reel> {
  const bedOn = BED_STYLES.includes(reel.fields.bed as BedStyle);
  if (!isVoiced(reel.preset) || (reel.fields.voiceover !== true && reel.fields.sfx !== true && !bedOn)) return Promise.resolve(reel);
  const tag = `${reel.id}:${opts.final ? 'final' : 'draft'}`;
  const running = pending.get(tag);
  if (running) return running;
  const p = build(reel, onStatus, !!opts.final).finally(() => pending.delete(tag));
  pending.set(tag, p);
  return p;
}

/** Most letters in one take: long enough to flow, short enough that the read does not drift. */
const TAKE_CHARS = 900;
/** At most this much of a pause is kept on either side of a cut between two sentences: the Shorts this is made for
 *  cut every pause (2026-12-11: theirs had 0.2 s of silence in 157 s, ours 16.5 s in 94 s). */
const TAKE_HALF_PAUSE = 0.07;

/**
 * Buys the lines that are not bought yet in long takes (several sentences in one request), and cuts each take apart
 * at the middle of the pauses with ElevenLabs' letter timings. Every line still ends up as its own clip under its
 * own key, so one edited line later costs one line. A take whose timings do not come back is left to the
 * line-by-line path. Returns what was bought.
 */
async function buyTakes(want: StoryBeat[], old: VoiceCache, tune: VoiceTune, got: VoiceCache['clips'], onStatus?: (s: string) => void): Promise<{ lines: number; chars: number; takes: number }> {
  // Runs of neighbouring lines that still have to be bought.
  const need: number[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < want.length; i++) {
    const b = want[i];
    if (seen.has(b.elKey)) continue;
    seen.add(b.elKey);
    if (old.clips[b.elKey] && (await window.marketo.voice.find(`${b.elKey}.wav`))) continue;
    if (await window.marketo.voice.find(`${b.elKey}.wav`)) continue;
    need.push(i);
  }
  const runs: number[][] = [];
  for (const i of need) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === i - 1) last.push(i);
    else runs.push([i]);
  }
  const out = { lines: 0, chars: 0, takes: 0 };
  const factor = riseFactor(tune);
  for (const run of runs) {
    if (run.length < 2) continue;
    // Even takes, each ending on the end of a sentence where it can.
    const total = run.reduce((n, i) => n + want[i].say.length + 1, 0);
    const target = total / Math.ceil(total / TAKE_CHARS);
    const takes: number[][] = [[]];
    let size = 0;
    for (const i of run) {
      const cur = takes[takes.length - 1];
      cur.push(i);
      size += want[i].say.length + 1;
      if (size >= target && /[.!?]['")]?$/.test(want[i].say.trim()) && i !== run[run.length - 1]) {
        takes.push([]);
        size = 0;
      }
    }
    for (const take of takes.filter((t) => t.length)) {
      const parts = take.map((i) => spokenText(want[i].say).trim());
      const text = parts.join(' ');
      const first = take[0];
      const lastI = take[take.length - 1];
      onStatus?.(`ElevenLabs take ${out.takes + 1}: ${parts[0].slice(0, 40)}`);
      const prev = want.slice(Math.max(0, first - 4), first).map((b) => b.say).join(' ');
      const next = want.slice(lastI + 1, lastI + 5).map((b) => b.say).join(' ');
      let r: Awaited<ReturnType<typeof window.marketo.eleven.tts>>;
      try {
        r = await window.marketo.eleven.tts({ voice: tune.voice.slice(3), text, speed: readSpeed(tune.speed, factor), prev, next, ...elFor });
      } catch {
        continue;
      }
      const al = r.ok ? r.data?.alignment : undefined;
      // Not bought (budget, an error) or no timings: the line-by-line path takes these lines and reports what went wrong.
      if (!r.ok || !r.data) continue;
      out.chars += text.length;
      if (r.data.note && !notes.includes(r.data.note)) notes.push(r.data.note);
      if (!al || !al.chars.length) continue;
      // The timings are one per letter of the text sent; if a count ever differs, they are spread over the text
      // (a slightly less exact cut is better than paying for the take twice).
      if (al.chars.length !== text.length) {
        const at = (i: number): number => Math.min(al.chars.length - 1, Math.round((i * al.chars.length) / text.length));
        const idx = Array.from({ length: text.length }, (_, i) => at(i));
        al.starts = idx.map((i) => al.starts[i]);
        al.ends = idx.map((i) => al.ends[i]);
        al.chars = [...text];
      }
      const buf = await new OfflineAudioContext(1, SAMPLE_RATE, SAMPLE_RATE).decodeAudioData(r.data.audio.slice().buffer);
      const x = await shape(buf.getChannelData(0).slice(), factor, tune.warmth, tune.clarity);
      // The timings follow the audio once it is played back faster.
      if (factor !== 1) {
        al.starts = al.starts.map((v) => v / factor);
        al.ends = al.ends.map((v) => v / factor);
      }
      const len = x.length / SAMPLE_RATE;
      // Where each line starts and ends in the take, by its letters.
      const spans: Array<{ from: number; to: number; s: number; e: number }> = [];
      let off = 0;
      for (const p of parts) {
        let a = off;
        let b = off + p.length - 1;
        while (a < b && /\s/.test(al.chars[a])) a++;
        while (b > a && /\s/.test(al.chars[b])) b--;
        spans.push({ from: off, to: off + p.length, s: al.starts[a] ?? 0, e: al.ends[b] ?? len });
        off += p.length + 1;
      }
      const cuts = spans.map((sp, k) => {
        const before = k === 0 ? Math.max(0, sp.s - 0.05) : Math.max((spans[k - 1].e + sp.s) / 2, sp.s - TAKE_HALF_PAUSE);
        const after = k === spans.length - 1 ? Math.min(len, sp.e + 0.12) : Math.min((sp.e + spans[k + 1].s) / 2, sp.e + TAKE_HALF_PAUSE);
        return { a: Math.max(0, Math.round(before * SAMPLE_RATE)), b: Math.min(x.length, Math.round(Math.max(before + 0.05, after) * SAMPLE_RATE)) };
      });
      // One level for the whole take, measured on the parts that are kept.
      let sum = 0;
      let count = 0;
      let peak = 0;
      for (const c of cuts)
        for (let i = c.a; i < c.b; i++) {
          sum += x[i] * x[i];
          peak = Math.max(peak, Math.abs(x[i]));
          count++;
        }
      const rms = Math.sqrt(sum / Math.max(1, count));
      const gain = rms > 0 && peak > 0 ? Math.round(Math.min(TARGET_RMS / rms, 0.95 / peak) * 1000) / 1000 : 1;
      const fade = Math.round(0.003 * SAMPLE_RATE);
      const cross = Math.round(0.008 * SAMPLE_RATE);
      for (let k = 0; k < take.length; k++) {
        const b = want[take[k]];
        const c = cuts[k];
        // Where the take runs straight on into the next line (no part of a pause dropped between them), the two
        // clips overlap in a short crossfade of the same sound, which adds back up to the take exactly: the join
        // cannot be heard even when the voice does not pause there. Elsewhere the edge is in a pause: a short fade.
        const overOf = (j: number): number => (j >= 0 && j < take.length - 1 && cuts[j + 1].a === cuts[j].b ? Math.min(x.length, cuts[j].b + cross) - cuts[j].b : 0);
        const lead = overOf(k - 1);
        const over = overOf(k);
        const piece = x.slice(c.a, c.b + over);
        const body = c.b - c.a;
        if (lead) for (let i = 0; i < Math.min(lead, body); i++) piece[i] *= i / lead;
        else for (let i = 0; i < Math.min(fade, body); i++) piece[i] *= i / fade;
        if (over) for (let i = 0; i < over; i++) piece[body + i] *= 1 - i / over;
        else for (let i = 0; i < Math.min(fade, body); i++) piece[body - 1 - i] *= i / fade;
        // The line lasts up to the cut; the overlap plays under the start of the next one.
        const dur = body / SAMPLE_RATE;
        const words: number[] = [];
        let inWord = false;
        for (let i = spans[k].from; i < spans[k].to; i++) {
          const space = /\s/.test(al.chars[i]);
          if (!space && !inWord) words.push(Math.round(Math.min(dur, Math.max(0, (al.starts[i] ?? 0) - c.a / SAMPLE_RATE)) * 1000) / 1000);
          inWord = !space;
        }
        got[b.elKey] = { file: await saveWav(`${b.elKey}.wav`, [piece]), dur, ...(words.length ? { words } : {}), take: 1, gain };
        out.lines++;
      }
      out.takes++;
    }
  }
  return out;
}

// Town take lines get their pauses cut short. The Shorts this style is made for cut every pause (2026-12-11:
// Gneef's "Sorry" had 0.2 s of silence in 157 s; our first long take still had 19 s in 176 s, most of it between
// two sentences on one row).
/** Silence left before and after a town take line (seconds): the gap between two lines is their sum. */
const EDGE_HEAD = 0.03;
const EDGE_TAIL = 0.08;
/** Of a pause inside a line, what stays after the word before it and before the word after it (seconds): a word
 *  ends softly (a final s or d is quiet), a word starts sharply. */
const KEEP_AFTER = 0.07;
const KEEP_BEFORE = 0.035;
/** The version of tighten a clip has had (2: edges too, and breaths count as pauses; 3: more kept after a word, the
 *  bought line kept as it was). */
const TIGHT = 3;

type Clip = VoiceCache['clips'][string];

/**
 * A take line with the pauses inside it cut down to KEEP_AFTER + KEEP_BEFORE and the silence at its ends to EDGE_HEAD / EDGE_TAIL,
 * found by level so lines bought before this existed are tightened too (ElevenLabs times a full stop as lasting
 * through the pause after it, so the take cut alone leaves most of each pause on the line). An end that runs into
 * the next line's crossfade (no pause there) is left alone.
 * The cut line is a file of its own next to the bought one, and the word starts move with it.
 */
async function tighten(key: string, c: Clip): Promise<Clip> {
  if (!c.take || (c.tight ?? 0) >= TIGHT) return c;
  const src = c.raw ?? { file: c.file, dur: c.dur, ...(c.words ? { words: c.words } : {}) };
  const x = (await decode(src.file)).getChannelData(0);
  const body = Math.min(x.length, Math.round(src.dur * SAMPLE_RATE));
  const F = Math.round(0.01 * SAMPLE_RATE);
  const n = Math.floor(body / F);
  if (n < 10) return { ...c, tight: TIGHT, raw: src };
  const lv = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let sum = 0;
    for (let i = f * F; i < (f + 1) * F; i++) sum += x[i] * x[i];
    lv[f] = Math.sqrt(sum / F);
  }
  const loud = [...lv].sort((a, b) => a - b)[Math.floor(n * 0.9)] ?? 0;
  // Breaths count as pauses: a tenth of the speech level.
  const quiet = Math.max(0.003, loud * 0.1);
  let first = 0;
  while (first < n && lv[first] < quiet) first++;
  let last = n - 1;
  while (last > first && lv[last] < quiet) last--;
  const after = Math.round(KEEP_AFTER * SAMPLE_RATE);
  const before = Math.round(KEEP_BEFORE * SAMPLE_RATE);
  const holes: Array<[number, number]> = [];
  for (let f = first; f <= last; f++) {
    if (lv[f] >= quiet) continue;
    let g = f;
    while (g <= last && lv[g] < quiet) g++;
    const a = f * F;
    const b = g * F;
    if (b - a > after + before + 2 * F) holes.push([a + after, b - before]);
    f = g;
  }
  // The ends: silence before the first word and after the last one (not where the file runs on past the line's end,
  // which is the crossfade into the next line).
  const head = Math.round(EDGE_HEAD * SAMPLE_RATE);
  const tail = Math.round(EDGE_TAIL * SAMPLE_RATE);
  if (first * F > head + F) holes.unshift([0, first * F - head]);
  const end = (last + 1) * F;
  const trimEnd = x.length - body < F && body - end > tail + F ? body - end - tail : 0;
  if (!holes.length && !trimEnd) return { ...c, ...src, tight: TIGHT, raw: src };
  const removed = holes.reduce((sum, [a, b]) => sum + b - a, 0);
  const out = new Float32Array(x.length - removed - trimEnd);
  const fade = Math.round(0.004 * SAMPLE_RATE);
  const joins: number[] = [];
  let o = 0;
  let from = 0;
  for (const [a, b] of holes) {
    out.set(x.subarray(from, a), o);
    o += a - from;
    joins.push(o);
    from = b;
  }
  out.set(x.subarray(from, x.length - trimEnd), o);
  // Each join sits in a pause: a short fade either side so it cannot click.
  for (const p of joins)
    for (let i = 0; i < fade; i++) {
      if (p - 1 - i >= 0) out[p - 1 - i] *= i / fade;
      if (p + i < out.length) out[p + i] *= i / fade;
    }
  if (trimEnd) for (let i = 0; i < Math.min(fade, out.length); i++) out[out.length - 1 - i] *= i / fade;
  const shift = (t: number): number => {
    const at = Math.round(t * SAMPLE_RATE);
    let gone = 0;
    for (const [a, b] of holes) if (at > a) gone += Math.min(at, b) - a;
    return Math.round(((at - gone) / SAMPLE_RATE) * 1000) / 1000;
  };
  // Its own file: the bought line stays under its key's name (the hub finds a bought line by that name).
  const file = await saveWav(`${key}-tight.wav`, [out]);
  return { ...c, file, dur: Math.max(0.05, src.dur - (removed + trimEnd) / SAMPLE_RATE), ...(src.words ? { words: src.words.map((w) => Math.max(0, shift(w))) } : {}), tight: TIGHT, raw: src };
}

/** A final render stopped because its ElevenLabs lines could not be bought (the reel is held, never re-voiced). */
export class VoiceHeldError extends Error {}

/**
 * The ElevenLabs lines of a reel, bought for a final render. Lines already
 * bought are reused (cache or file). If any line can't be bought (after the
 * main process's retries), the render stops with VoiceHeldError: a reel is
 * never switched to the free voice or any other.
 */
async function buyEleven(reel: Reel, old: VoiceCache, onStatus?: (s: string) => void): Promise<VoiceCache['clips']> {
  const beats = storyBeats(reel.fields);
  const plain = cleanTune({ voice: String(reel.fields.voice ?? ''), speed: Number(reel.fields.voice_speed ?? ELEVEN_DEFAULT_SPEED), warmth: Number(reel.fields.voice_warmth ?? 0), clarity: Number(reel.fields.voice_clarity ?? 0) });
  // A lifted voice: the pace is the reel's voice_speed (it may pass ElevenLabs' top speed, the read itself does not).
  const tune = isEleven(plain.voice) && elevenRise(reel.fields) ? { ...withRise(plain, reel.fields), speed: elevenPace(reel.fields) } : plain;
  const want = beats.filter((b) => b.elKey);
  if (!want.length || !isEleven(tune.voice)) return {};
  // Ask reels: the asker's lines are bought in the asker's voice.
  const tuneOf = (b: StoryBeat): VoiceTune => (b.elVoice && b.elVoice !== tune.voice ? cleanTune({ ...tune, voice: b.elVoice }) : tune);
  const got: VoiceCache['clips'] = {};
  let bought = 0;
  let credits = 0;
  const paces = new Map<number, number>();
  // Told as one read (a town story): the lines still to buy are bought in long takes and cut apart.
  if (reel.preset === 'town' && !want.some((b) => b.elVoice && b.elVoice !== tune.voice)) {
    const n = await buyTakes(want, old, tune, got, onStatus);
    bought += n.lines;
    credits += n.chars;
    if (n.takes) notes.push(`Read in ${n.takes} long take${n.takes === 1 ? '' : 's'} so the voice runs on from sentence to sentence.`);
  }
  for (let i = 0; i < want.length; i++) {
    const b = want[i];
    if (got[b.elKey]) continue;
    const hit = old.clips[b.elKey];
    const file = await window.marketo.voice.find(`${b.elKey}.wav`);
    if (hit && file) {
      got[b.elKey] = hit;
      continue;
    }
    if (file) {
      got[b.elKey] = { file, dur: (await decode(file)).duration };
      continue;
    }
    onStatus?.(`ElevenLabs ${i + 1}/${want.length}: ${b.say.slice(0, 40)}`);
    try {
      const c = await speakEleven(b.elKey, b.say, tuneOf(b), tune.speed, want[i - 1]?.say ?? '', want[i + 1]?.say ?? '');
      got[b.elKey] = { file: c.file, dur: c.dur, ...(c.words ? { words: c.words } : {}) };
      if (c.pace) paces.set(i, c.pace);
      bought++;
      credits += b.say.length;
      if (c.note && !notes.includes(c.note)) notes.push(c.note);
    } catch (e) {
      // Never another voice in its place: the reel waits. Lines already bought stay saved and are reused next time.
      throw new VoiceHeldError(
        `Not rendered: ElevenLabs could not voice line ${i + 1} of ${want.length} in ${voiceName(tuneOf(b).voice)} (${(e as Error).message}). A reel is never switched to another voice, so it waits: render_reel it again later${bought ? ` (the ${bought} line${bought === 1 ? '' : 's'} bought this time ${bought === 1 ? 'is' : 'are'} kept)` : ''}. If it keeps failing, end the run's report with "NEEDS YOU: ElevenLabs is failing, reel not rendered" and do not post a stand-in.`,
      );
    }
  }
  // Even out the pace: a line well above the reel's usual pace (often the first) is voiced once more, slowed to match; the closer take wins.
  if (paces.size >= 3) {
    const sorted = [...paces.values()].sort((x, y) => x - y);
    const usual = sorted[Math.floor(sorted.length / 2)];
    const rushed = [...paces].filter(([, p]) => p > usual * PACE_RUSHED).sort((x, y) => y[1] - x[1]).slice(0, PACE_RETAKES);
    let evened = 0;
    for (const [i, p] of rushed) {
      const b = want[i];
      const speed = Math.min(1.2, Math.max(0.7, tune.speed * (usual / p)));
      onStatus?.(`ElevenLabs: evening out the pace of "${b.say.slice(0, 30)}"`);
      try {
        const c = await speakEleven(`${b.elKey}-p`, b.say, tuneOf(b), speed, want[i - 1]?.say ?? '', want[i + 1]?.say ?? '');
        credits += b.say.length;
        if (c.pace && Math.abs(c.pace - usual) < Math.abs(p - usual)) {
          got[b.elKey] = { file: c.file, dur: c.dur, ...(c.words ? { words: c.words } : {}) };
          evened++;
        }
      } catch {
        break; // keep the first take
      }
    }
    if (rushed.length) notes.push(`Evened out the pace of ${evened} of ${rushed.length} rushed line${rushed.length === 1 ? '' : 's'} (re-voiced once).`);
  }
  if (bought) notes.push(`${[...new Set(want.map((b) => voiceName(tuneOf(b).voice)))].join(' + ')}: bought ${bought} new line${bought === 1 ? '' : 's'} (about ${credits.toLocaleString()} characters).`);
  return got;
}

/** Sound tracks being mixed right now, by signature: a preview and a render of one reel share the mix instead of both writing the same file. */
const mixing = new Map<string, Promise<string>>();

async function build(reel: Reel, onStatus?: (s: string) => void, final = false): Promise<Reel> {
  // Every line of this reel by one ElevenLabs model; the town style always on the full one.
  elFor = { reel: `${reel.id}:${Date.now()}`, full: reel.preset === 'town' };
  const old = readVoiceCache(reel.fields.vo_cache);
  if (final && reel.fields.voiceover === true) {
    const el = await buyEleven(reel, old, onStatus);
    if (Object.keys(el).length) {
      old.clips = { ...old.clips, ...el };
      reel = { ...reel, fields: { ...reel.fields, vo_cache: JSON.stringify(old) } };
    }
    // Every line was bought (buyEleven throws otherwise), so this render is in the reel's own voice.
    if (storyBeats(reel.fields).some((b) => b.elKey)) reel = { ...reel, fields: { ...reel.fields, voice_free: '' } };
  }
  // A town story's take lines have the pauses inside them cut (once per line).
  if (reel.preset === 'town') {
    let changed = false;
    for (const b of storyBeats(reel.fields)) {
      const c = b.elKey ? old.clips[b.elKey] : undefined;
      if (!c?.take || (c.tight ?? 0) >= TIGHT) continue;
      try {
        old.clips[b.elKey] = await tighten(b.elKey, c);
        changed = true;
      } catch {
        // the line plays as it was bought
      }
    }
    if (changed) reel = { ...reel, fields: { ...reel.fields, vo_cache: JSON.stringify(old) } };
  }
  const lines = storyBeats(reel.fields).filter((b) => b.key);
  const clips: VoiceCache['clips'] = {};
  let made = 0;
  for (const b of lines) {
    if (clips[b.key]) continue;
    const hit = old.clips[b.key];
    const file = await window.marketo.voice.find(`${b.key}.wav`);
    if (hit && file) {
      clips[b.key] = hit;
      continue;
    }
    if (file) {
      clips[b.key] = { file, dur: (await decode(file)).duration };
      continue;
    }
    const clip = await speakClip(b.say, b.tune, b.speed, { onStatus: (line) => onStatus?.(`Voice ${++made}: ${line}`) });
    clips[b.key] = { file: clip.file, dur: clip.dur, ...(clip.words ? { words: clip.words } : {}) };
  }

  // Bought ElevenLabs lines stay in the cache while their line is unchanged, even while
  // an edited line sends the reel back to the free voice: they were paid for.
  for (const b of storyBeats(reel.fields)) if (b.elKey && !clips[b.elKey] && old.clips[b.elKey]) clips[b.elKey] = old.clips[b.elKey];
  const fields: Fields = { ...reel.fields, vo_cache: JSON.stringify({ clips } satisfies VoiceCache) };
  const sig = storyVoiceSig(fields);
  let track = old.sig === sig && old.track && (await window.marketo.voice.find(`track-${sig}.wav`)) ? old.track : null;
  const busy = mixing.get(sig);
  if (!track && busy) track = await busy.catch(() => null);
  if (!track) {
    let done: (v: string) => void = () => {};
    let fail: (e: unknown) => void = () => {};
    const mine = new Promise<string>((res, rej) => {
      done = res;
      fail = rej;
    });
    mine.catch(() => {});
    mixing.set(sig, mine);
    try {
    onStatus?.(BED_STYLES.includes(fields.bed as BedStyle) ? `Mixing voice, effects and ${fields.bed} music` : 'Mixing voice and effects');
    const total = timingFor(reel.preset, fields).total;
    const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(total * MIX_RATE)), MIX_RATE);
    const gain = ctx.createGain();
    gain.gain.value = num(fields, 'voice_volume', 1);
    gain.connect(ctx.destination);
    const beats = storyBeats(fields);
    if (fields.sfx === true) {
      const events = storySfx(beats, fields);
      const vol = num(fields, 'sfx_volume', 0.5) * 0.9;
      scheduleSfx(ctx, ctx.destination, events, vol);
      await scheduleSamples(ctx, ctx.destination, events, vol, reel.id);
      for (const e of events) if (e.kind === 'roomtone') scheduleRoomTone(ctx, ctx.destination, e.t, e.dur ?? 2, vol * (e.gain ?? 1));
    }
    const style = fields.bed as BedStyle;
    if (BED_STYLES.includes(style)) {
      const speech: Array<[number, number]> = [];
      for (const b of beats) {
        const c = b.key ? clips[b.key] : undefined;
        if (c && fields.voiceover === true) speech.push([b.start + b.voStart, b.start + b.voStart + c.dur]);
      }
      const bed = ctx.createBufferSource();
      bed.buffer = await renderBed(style, total, seedOf(reel.id), MIX_RATE, num(fields, 'bpm', 0));
      bed.connect(duckGain(ctx, num(fields, 'bed_volume', 0.6), speech)).connect(ctx.destination);
      bed.start(0);
    }
    for (const b of beats) {
      const c = b.key ? clips[b.key] : undefined;
      if (!c) continue;
      // Level every line to the same loudness (Kokoro voices and lines differ).
      const buf = await decode(c.file);
      const x = buf.getChannelData(0);
      let sum = 0;
      let peak = 0;
      for (const v of x) {
        sum += v * v;
        peak = Math.max(peak, Math.abs(v));
      }
      const rms = Math.sqrt(sum / Math.max(1, x.length));
      const level = ctx.createGain();
      // A line cut from a take keeps the take's level: levelling each sentence by itself makes the short ones jump out.
      level.gain.value = c.gain ?? (rms > 0 ? Math.min(TARGET_RMS / rms, 0.95 / peak) : 1);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(level).connect(gain);
      src.start(b.start + b.voStart);
    }
    const out = await ctx.startRendering();
    const chans = [out.getChannelData(0), out.getChannelData(1)];
    let peak = 0;
    for (const c of chans) for (const v of c) peak = Math.max(peak, Math.abs(v));
    if (peak > 0.97) for (const c of chans) for (let i = 0; i < c.length; i++) c[i] *= 0.97 / peak;
    track = await saveWav(`track-${sig}.wav`, chans, MIX_RATE);
    done(track);
    } catch (e) {
      fail(e);
      throw e;
    } finally {
      if (mixing.get(sig) === mine) mixing.delete(sig);
    }
  }
  const vo_cache = JSON.stringify({ clips, track, sig } satisfies VoiceCache);
  if (vo_cache === reel.fields.vo_cache && !final) return reel;
  const r = await window.marketo.db.updateReel(reel.id, { fields: { vo_cache, ...(final ? { voice_free: reel.fields.voice_free ?? '' } : {}) } });
  if (!r.ok || !r.data) throw new Error(r.message ?? 'Saving the voice-over failed.');
  return r.data;
}
