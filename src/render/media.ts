import { ALL_FORMATS, AudioBufferSink, CanvasSink, Input, UrlSource, type WrappedCanvas } from 'mediabunny';

// Media for reels: video frames for the clip preset (live element for the
// preview, exact seeks for stills, a sequential decoder for export) and the
// music bed (decoded, trimmed, faded).

export const mediaUrl = (p: string): string => window.marketo.app.mediaUrl(p);

/** How far the music drops under a voice-over. */
export const MUSIC_UNDER_VOICE = 0.28;

export interface FrameSource {
  size: { w: number; h: number };
  /** Length of the video in seconds (0 = unknown). */
  duration: number;
  /** The frame showing at media time `t` (seconds). */
  frameAt(t: number): Promise<CanvasImageSource | null>;
  dispose(): void;
}

/** A <video> element for live preview. */
export function videoElement(path: string): HTMLVideoElement {
  const v = document.createElement('video');
  v.src = mediaUrl(path);
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.crossOrigin = 'anonymous';
  return v;
}

export function waitMeta(v: HTMLVideoElement): Promise<void> {
  if (v.readyState >= 1) return Promise.resolve();
  return new Promise((resolve, reject) => {
    v.addEventListener('loadedmetadata', () => resolve(), { once: true });
    v.addEventListener('error', () => reject(new Error(`Couldn't open the video (${v.error?.message ?? 'unsupported file'}).`)), { once: true });
  });
}

export function seek(v: HTMLVideoElement, t: number): Promise<void> {
  const target = Math.max(0, Math.min(t, (v.duration || t) - 0.04));
  if (Math.abs(v.currentTime - target) < 0.01 && v.readyState >= 2) return Promise.resolve();
  return new Promise((resolve) => {
    const done = (): void => resolve();
    v.addEventListener('seeked', done, { once: true });
    setTimeout(done, 3000);
    v.currentTime = target;
  });
}

/**
 * The frame the element shows once a jump has really landed. Right after "seeked" an element that is not on screen
 * can still hand out the frame from before the jump, or none at all (seen 2026-11-29: stills of a clip showed the
 * wrong second, or black); asking for the frame is what makes it catch up. So the frame is asked for until its own
 * time is the target's, or, for a recording with no new frame at that moment, until it has stopped changing.
 */
async function landedFrame(v: HTMLVideoElement, target: number): Promise<VideoFrame | null> {
  if (typeof VideoFrame === 'undefined') return null;
  let last = NaN;
  let same = 0;
  for (let i = 0; i < 75; i++) {
    let f: VideoFrame | null = null;
    try {
      f = new VideoFrame(v);
    } catch {
      /* no frame yet */
    }
    if (f) {
      const t = f.timestamp / 1e6;
      same = Math.abs(t - last) < 1e-4 ? same + 1 : 0;
      last = t;
      if ((t <= target + 0.05 && target - t < 0.12) || same >= 5) return f;
      f.close();
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  return null;
}

/** Exact frames by seeking a <video> (for a handful of stills). */
export async function seekingSource(path: string): Promise<FrameSource> {
  const v = videoElement(path);
  await waitMeta(v);
  let copy: HTMLCanvasElement | null = null;
  let lastT = NaN;
  return {
    size: { w: v.videoWidth, h: v.videoHeight },
    duration: Number.isFinite(v.duration) ? v.duration : 0,
    async frameAt(t) {
      // A small step on from the last frame (a render going through the video) is drawn as before; a jump waits
      // for the frame to land and hands back a copy of exactly that frame.
      const jump = !(Math.abs(t - lastT) < 0.25);
      lastT = t;
      await seek(v, t);
      if (!jump) return v;
      const f = await landedFrame(v, Math.max(0, Math.min(t, (v.duration || t) - 0.04)));
      if (!f) return v;
      copy ??= document.createElement('canvas');
      copy.width = v.videoWidth;
      copy.height = v.videoHeight;
      copy.getContext('2d')!.drawImage(f, 0, 0, copy.width, copy.height);
      f.close();
      return copy;
    },
    dispose() {
      v.removeAttribute('src');
      v.load();
    },
  };
}

/** Decodes forward from `start` (for export: every source frame decoded once). */
export async function sequentialSource(path: string, start: number): Promise<FrameSource> {
  const input = new Input({ source: new UrlSource(mediaUrl(path)), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error('That file has no video track.');
  if (!(await track.canDecode())) throw new Error('This video codec can\'t be decoded here. Re-encode it as H.264 MP4.');
  const scale = Math.min(1, 1920 / Math.max(track.displayWidth, track.displayHeight));
  const sink = new CanvasSink(track, { width: Math.round(track.displayWidth * scale), height: Math.round(track.displayHeight * scale), fit: 'fill', poolSize: 4 });
  const duration = await input.computeDuration().catch(() => 0);
  let gen = sink.canvases(start);
  let cur: WrappedCanvas | null = null;
  let next: WrappedCanvas | null = (await gen.next()).value ?? null;
  let ended = false;
  return {
    size: { w: Math.round(track.displayWidth * scale), h: Math.round(track.displayHeight * scale) },
    duration,
    async frameAt(t) {
      // Asked for an earlier time (a looping background starting over): decode again from there.
      if (cur && t < cur.timestamp - 0.05) {
        void gen.return(undefined);
        gen = sink.canvases(Math.max(0, t));
        cur = null;
        ended = false;
        next = (await gen.next()).value ?? null;
      }
      while (next && next.timestamp <= t + 1e-3) {
        cur = next;
        if (ended) {
          next = null;
          break;
        }
        const r = await gen.next();
        if (r.done) ended = true;
        next = r.done ? null : r.value;
      }
      return (cur ?? next)?.canvas ?? null;
    },
    dispose() {
      void gen.return(undefined);
      input.dispose?.();
    },
  };
}

async function decodeFile(path: string, what: string, rate: number): Promise<AudioBuffer> {
  const res = await fetch(mediaUrl(path));
  if (!res.ok) throw new Error(`Couldn't read the ${what} file (${res.status}).`);
  return new OfflineAudioContext(2, rate, rate).decodeAudioData(await res.arrayBuffer());
}

/**
 * Only the part of a video's sound a reel uses (from `start`, `seconds` long; the buffer starts at 0), decoded with
 * mediabunny. WebAudio decodes the whole file at once, which fails on a long recording (the transcriber does the same).
 * null: the file has no sound at all.
 */
async function decodeSpan(path: string, start: number, seconds: number): Promise<AudioBuffer | null> {
  const input = new Input({ source: new UrlSource(mediaUrl(path)), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) return null;
    if (!(await track.canDecode())) throw new Error(`its sound (${track.codec ?? 'unknown codec'}) can't be decoded here`);
    // Times here are from the file's own start (a recording's clock need not start at 0).
    const t0 = await input.getFirstTimestamp();
    const rate = track.sampleRate;
    const channels = Math.max(1, Math.min(2, track.numberOfChannels));
    const n = Math.max(1, Math.ceil(seconds * rate));
    const out = new AudioBuffer({ length: n, numberOfChannels: channels, sampleRate: rate });
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(t0 + start, t0 + start + seconds)) {
      const at = Math.round((timestamp - t0 - start) * rate);
      const from = Math.max(0, -at);
      const to = Math.min(buffer.length, n - at);
      if (to <= from) continue;
      for (let c = 0; c < channels; c++) out.copyToChannel(buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)).subarray(from, to), c, at + from);
    }
    return out;
  } finally {
    input.dispose();
  }
}

/** Big recordings skip WebAudio's whole-file decode and go straight to the span (the transcriber's line too). */
const WHOLE_FILE_MAX = 300e6;

const soundNotes: string[] = [];
/** What went wrong with a clip's own sound since the last call: render_reel passes it on to the AI. */
export const takeSoundNotes = (): string[] => soundNotes.splice(0);

/**
 * A clip reel's own sound and where in it the clip starts (null: the video has no sound). Small files are decoded
 * whole by WebAudio as before; a big one, or one WebAudio cannot open, only for the part the reel shows. When neither
 * works the reel goes on without it and `warn` says so: never a silent reel without a word.
 */
async function clipOwnSound(clip: { path: string; start: number; seconds: number }, warn?: (text: string) => void): Promise<{ buf: AudioBuffer; at: number } | null> {
  let size = 0;
  try {
    const res = await fetch(mediaUrl(clip.path));
    size = Number(res.headers.get('content-length')) || 0;
    void res.body?.cancel();
  } catch {
    /* size unknown: try the whole file first */
  }
  if (size <= WHOLE_FILE_MAX) {
    try {
      const whole = await decodeFile(clip.path, 'video', 48000);
      return clip.start < whole.duration ? { buf: whole, at: clip.start } : null;
    } catch {
      /* WebAudio could not open it (or the file has no sound): the span below tells which */
    }
  }
  try {
    const part = await decodeSpan(clip.path, clip.start, clip.seconds);
    return part ? { buf: part, at: 0 } : null;
  } catch (e) {
    const text = `The clip's own sound could not be read (${(e as Error).message || 'unknown error'}), so this reel has none of the video's sound${size > WHOLE_FILE_MAX ? ` (the recording is ${Math.round(size / 1e6)} MB)` : ''}. Tell the user; a shorter part, or sound: false with music, avoids it.`;
    console.warn(text);
    soundNotes.push(text);
    warn?.(text);
    return null;
  }
}

/** Where in the song the reel starts: the given second, or (-1) a quarter second before the first half second that
 *  is at least 60% as loud as the loudest one, where the beat comes in. Never so late that the song runs out first. */
function songStart(buf: AudioBuffer, want: number, seconds: number): number {
  let at = Math.max(0, want);
  if (want < 0) {
    const d = buf.getChannelData(0);
    const win = Math.round(buf.sampleRate * 0.5);
    const rms: number[] = [];
    for (let i = 0; i + win <= d.length; i += win) {
      let s = 0;
      for (let j = i; j < i + win; j += 4) s += d[j] * d[j];
      rms.push(Math.sqrt(s / (win / 4)));
    }
    const top = Math.max(0, ...rms);
    const k = rms.findIndex((r) => r >= top * 0.6);
    at = k > 0 ? Math.max(0, k * 0.5 - 0.25) : 0;
  }
  return Math.max(0, Math.min(at, buf.duration - seconds));
}

/**
 * The reel's audio: the music bed (trimmed, volume applied, 1.2s fade out;
 * lowered under a voice-over or a clip's own sound) plus the voice track and,
 * for a clip reel that keeps it, the video file's own audio. Stereo 48 kHz, or
 * null when there is none of them.
 */
export async function soundtrack(
  seconds: number,
  music: { path: string; volume: number; start?: number } | null,
  voice: string | null,
  clip: { path: string; start: number; seconds: number } | null = null,
  warn?: (text: string) => void,
): Promise<AudioBuffer | null> {
  // A clip's own sound: the part of the video file's audio the reel shows. A file
  // without audio adds nothing; one whose audio cannot be read is said (warn and render_reel's answer).
  const own = clip ? await clipOwnSound(clip, warn) : null;
  if (!music && !voice && !own) return null;
  const rate = 48000;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(seconds * rate)), rate);
  if (own && clip) {
    const src = ctx.createBufferSource();
    src.buffer = own.buf;
    src.connect(ctx.destination);
    src.start(0, own.at, Math.min(clip.seconds, own.buf.duration - own.at));
  }
  if (music) {
    const src = ctx.createBufferSource();
    src.buffer = await decodeFile(music.path, 'music', rate);
    const gain = ctx.createGain();
    const volume = music.volume * (voice || own ? MUSIC_UNDER_VOICE : 1);
    const fade = Math.min(1.2, seconds / 3);
    gain.gain.setValueAtTime(0, 0);
    gain.gain.linearRampToValueAtTime(volume, 0.04);
    gain.gain.setValueAtTime(volume, Math.max(0.05, seconds - fade));
    gain.gain.linearRampToValueAtTime(0, seconds);
    src.connect(gain).connect(ctx.destination);
    src.start(0, songStart(src.buffer, music.start ?? 0, seconds));
  }
  if (voice) {
    const src = ctx.createBufferSource();
    src.buffer = await decodeFile(voice, 'voice-over', rate);
    src.connect(ctx.destination);
    src.start(0);
  }
  return ctx.startRendering();
}
