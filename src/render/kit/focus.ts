// Auto zoom for screen recordings (2026-12-16): where to look in a recording, found from the recording itself. It is
// read once at low resolution (96 px wide, about 4 frames a second); the pixels that change between frames say where
// something is happening (typing, a click, a panel opening, text streaming in). From that comes a camera that holds
// still while the action stays in view, glides in when it moves somewhere else, and pulls back out when the whole
// screen changes (a new page). No cursor log, no OS hooks: any recording works, the app's own or one made elsewhere.

import { seekingSource } from '../media';

export interface FocusKey {
  /** Source second. */
  t: number;
  /** View centre (0-1 of the frame) and zoom (1 = the whole frame). */
  x: number;
  y: number;
  z: number;
  /** Where the action starts and ends across (0-1): a crop narrower than it starts at its left edge, where reading starts. */
  x0?: number;
  x1?: number;
  /** The first key of a stretch that was read: the camera starts there wide, it does not glide in from the stretch before. */
  cut?: boolean;
}
/** Where something changed at one sample (0-1 of the frame), for the drawn cursor. */
export interface FocusHit {
  t: number;
  x: number;
  y: number;
  /** Share of the frame that changed. */
  amount: number;
}
export interface FocusTrack {
  keys: FocusKey[];
  hits: FocusHit[];
  /** The stretches that were read (source seconds, from-to): outside them the view is the whole frame. */
  ranges: [number, number][];
  /** The end of the last stretch read. */
  duration: number;
}

const SW = 96;
/** Fewer changed cells than this (a blinking caret, a small spinner) is not action. */
const MIN_CELLS = 10;
const STEP = 0.24;
/** The most read for one reel (seconds, all its stretches together): a demo reel never shows more than this of one recording. */
const MAX_SECS = 240;
/** The longest a read may take (ms); what was read by then is used and the rest stays wide. */
const BUDGET_MS = 45000;
/** A step slower than this (ms) is a seek that never landed; this many in a row and the read stops (a damaged file). */
const STALL_MS = 2500;
const MAX_STALLS = 3;

const tracks = new Map<string, Promise<FocusTrack | null>>();
/** The tracks read for each recording (one per set of stretches), newest first. */
const ready = new Map<string, FocusTrack[]>();

const covers = (tr: FocusTrack, t: number): boolean => tr.ranges.some(([a, b]) => t >= a && t <= b);

/** The track that holds source second t of a recording, once read (null until then, when it cannot be read, or outside what was read). */
export const focusTrack = (path: string, t: number): FocusTrack | null => (ready.get(path) ?? []).find((tr) => covers(tr, t)) ?? null;

/**
 * The stretches to read, tidied: inside the recording, nearby ones joined, at most MAX_SECS in all. A reel passes
 * only what it shows (a clip's start to start + seconds, each screen scene's part), so a long recording is not read
 * from the top.
 */
function tidy(windows: [number, number][]): [number, number][] {
  const ws = windows
    .map(([a, b]) => [Math.max(0, Math.floor(a * 4) / 4), Math.ceil(b * 4) / 4] as [number, number])
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const w of ws) {
    const last = out[out.length - 1];
    if (last && w[0] <= last[1] + 1) last[1] = Math.max(last[1], w[1]);
    else out.push([...w]);
  }
  let left = MAX_SECS;
  const capped: [number, number][] = [];
  for (const [a, b] of out) {
    if (left <= 0) break;
    capped.push([a, Math.min(b, a + left)]);
    left -= Math.min(b, a + left) - a;
  }
  return capped;
}

/** Read the stretches of a recording a reel shows, for auto zoom (once per recording and stretches a session). */
export function loadFocus(path: string, windows: [number, number][]): Promise<FocusTrack | null> {
  const ws = tidy(windows);
  if (!ws.length) return Promise.resolve(null);
  // Already read: a track that holds every stretch asked for.
  const have = (ready.get(path) ?? []).find((tr) => ws.every(([a, b]) => tr.ranges.some(([ra, rb]) => a >= ra && b <= rb)));
  if (have) return Promise.resolve(have);
  const key = `${path}|${ws.map(([a, b]) => `${a}-${b}`).join(',')}`;
  let p = tracks.get(key);
  if (!p) {
    p = readFocus(path, ws)
      .then((tr) => {
        if (tr) ready.set(path, [tr, ...(ready.get(path) ?? [])].slice(0, 6));
        return tr;
      })
      .catch((e) => {
        console.warn('[focus]', e);
        return null;
      });
    tracks.set(key, p);
  }
  return p;
}

async function readFocus(path: string, windows: [number, number][]): Promise<FocusTrack | null> {
  const src = await seekingSource(path);
  try {
    const { w, h } = src.size;
    if (!w || !h) return null;
    const sh = Math.max(8, Math.round((SW * h) / w));
    const c = document.createElement('canvas');
    c.width = SW;
    c.height = sh;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    const began = Date.now();
    let stalls = 0;
    let stopped = false;
    const hits: FocusHit[] = [];
    const keys: FocusKey[] = [];
    const ranges: [number, number][] = [];
    for (const [from, want] of windows) {
      if (stopped) break;
      // A stretch past the end of a recording of known length is cut to it.
      const to = src.duration > 0 ? Math.min(want, src.duration) : want;
      if (to <= from) continue;
      const boxes: { t: number; box: { x0: number; y0: number; x1: number; y1: number } | null; amount: number }[] = [];
      let prev: Uint8ClampedArray | null = null;
      let end = from;
      for (let t = from; t <= to; t += STEP) {
        if (Date.now() - began > BUDGET_MS) {
          stopped = true;
          break;
        }
        const s0 = Date.now();
        const f = await src.frameAt(t);
        stalls = Date.now() - s0 > STALL_MS ? stalls + 1 : 0;
        if (stalls >= MAX_STALLS) {
          console.warn('[focus] the recording stopped answering seeks; the rest stays wide', path);
          stopped = true;
          break;
        }
        end = t;
        if (!f) continue;
        g.drawImage(f, 0, 0, SW, sh);
        const px = g.getImageData(0, 0, SW, sh).data;
        const lum = new Uint8ClampedArray(SW * sh);
        for (let i = 0; i < lum.length; i++) lum[i] = (px[i * 4] * 3 + px[i * 4 + 1] * 6 + px[i * 4 + 2]) / 10;
        if (prev) {
          // Changed cells, ignoring lone specks (a blinking caret, video noise) by asking for a changed neighbour.
          const on = new Uint8Array(SW * sh);
          for (let i = 0; i < lum.length; i++) on[i] = Math.abs(lum[i] - prev[i]) > 16 ? 1 : 0;
          let n = 0;
          let sx = 0;
          let sy = 0;
          let x0 = SW;
          let y0 = sh;
          let x1 = -1;
          let y1 = -1;
          for (let y = 0; y < sh; y++)
            for (let x = 0; x < SW; x++) {
              const i = y * SW + x;
              if (!on[i]) continue;
              const nb = (x > 0 && on[i - 1]) || (x < SW - 1 && on[i + 1]) || (y > 0 && on[i - SW]) || (y < sh - 1 && on[i + SW]);
              if (!nb) continue;
              n++;
              sx += x;
              sy += y;
              if (x < x0) x0 = x;
              if (y < y0) y0 = y;
              if (x > x1) x1 = x;
              if (y > y1) y1 = y;
            }
          const amount = n / (SW * sh);
          if (n >= MIN_CELLS) hits.push({ t, x: (sx / n + 0.5) / SW, y: (sy / n + 0.5) / sh, amount });
          boxes.push({ t, box: n >= MIN_CELLS ? { x0: x0 / SW, y0: y0 / sh, x1: (x1 + 1) / SW, y1: (y1 + 1) / sh } : null, amount });
        }
        prev = lum;
      }
      if (end > from) {
        keys.push(...plan(boxes, from));
        ranges.push([from, end]);
      }
    }
    if (!ranges.length) return null;
    return { keys, hits, ranges, duration: ranges[ranges.length - 1][1] };
  } finally {
    src.dispose();
  }
}

/**
 * The camera: a shot per stretch of action. A new shot starts only when the action leaves the inner part of the
 * current view, the whole screen changes, or things go quiet long enough to pull back out; every shot holds at least
 * MIN_SHOT. Each shot's key is put LEAD seconds early so the camera arrives as the action starts, not after it.
 */
function plan(boxes: { t: number; box: { x0: number; y0: number; x1: number; y1: number } | null; amount: number }[], from = 0): FocusKey[] {
  const MIN_SHOT = 1.4;
  const LEAD = 0.35;
  const QUIET = 2.4;
  const MAX_Z = 2.2;
  /** A shot frames everything that changes in the next SPAN seconds (text streaming in fills a whole block, not a word). */
  const SPAN = 1.2;
  const MIN_Z = 1.5;
  const keys: FocusKey[] = [{ t: from, x: 0.5, y: 0.5, z: 1, cut: true }];
  let cur = keys[0];
  let lastActive = from;
  boxes.forEach((b, bi) => {
    const sinceShot = b.t - cur.t;
    // A whole-screen change (a new page, a scroll): back out to the full frame.
    if (b.amount > 0.3) {
      lastActive = b.t;
      if (cur.z > 1.01 && sinceShot >= MIN_SHOT * 0.6) {
        cur = { t: b.t, x: 0.5, y: 0.5, z: 1 };
        keys.push(cur);
      }
      return;
    }
    if (!b.box) {
      if (cur.z > 1.01 && b.t - lastActive > QUIET && sinceShot >= MIN_SHOT) {
        cur = { t: b.t, x: 0.5, y: 0.5, z: 1 };
        keys.push(cur);
      }
      return;
    }
    lastActive = b.t;
    const u = { ...b.box };
    for (let j = bi + 1; j < boxes.length && boxes[j].t <= b.t + SPAN; j++) {
      const o = boxes[j];
      if (!o.box || o.amount > 0.3) continue;
      u.x0 = Math.min(u.x0, o.box.x0);
      u.y0 = Math.min(u.y0, o.box.y0);
      u.x1 = Math.max(u.x1, o.box.x1);
      u.y1 = Math.max(u.y1, o.box.y1);
    }
    // The view that frames this action: its box with room around it, never closer than MAX_Z.
    const bw = Math.max(0.06, u.x1 - u.x0);
    const bh = Math.max(0.06, u.y1 - u.y0);
    // The view keeps the frame's shape: the zoom is set by whichever side needs more room.
    // Never less than MIN_Z on action: small app text has to read on a phone.
    const need = Math.max(bw, bh) * 1.6;
    const z = Math.min(MAX_Z, Math.max(MIN_Z, 1 / Math.max(need, 1 / MAX_Z)));
    const cx = (u.x0 + u.x1) / 2;
    const cy = (u.y0 + u.y1) / 2;
    // Inside the middle 60% of the current view and about the same size: keep the shot.
    const half = 0.5 / cur.z;
    const inside = Math.abs(cx - cur.x) < half * 0.6 && Math.abs(cy - cur.y) < half * 0.6;
    const sameSize = Math.abs(Math.log(z / cur.z)) < 0.3;
    if ((inside && sameSize) || sinceShot < MIN_SHOT) return;
    cur = { t: Math.max(cur.t + MIN_SHOT * 0.5, b.t - LEAD), x: cx, y: cy, z, x0: u.x0, x1: u.x1 };
    keys.push(cur);
  });
  return keys;
}

const ease = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/**
 * The view at source second t: glides 0.7 s from one shot to the next. strength scales the zoom (gentle = 0.55).
 * Outside what was read (no track yet, or past its end) it is the whole frame, centred. x0/x1 is the measured action
 * across; a wide shot has none, so it is its own centre (no span to line up with).
 */
export function focusAt(track: FocusTrack | null, t: number, strength = 1): { x: number; y: number; z: number; x0: number; x1: number } {
  const wide = { x: 0.5, y: 0.5, z: 1, x0: 0.5, x1: 0.5 };
  if (!track || !track.keys.length || strength <= 0 || !covers(track, t)) return wide;
  const ks = track.keys;
  let i = 0;
  while (i + 1 < ks.length && ks[i + 1].t <= t) i++;
  const a = ks[i];
  const prev = i > 0 && !a.cut ? ks[i - 1] : a;
  const GLIDE = 0.7;
  const k = ease(Math.min(1, Math.max(0, (t - a.t) / GLIDE)));
  const x = prev.x + (a.x - prev.x) * k;
  const y = prev.y + (a.y - prev.y) * k;
  // Zoom eases in log space so a pull-out and a push-in feel the same speed.
  const z = Math.exp(Math.log(prev.z) + (Math.log(a.z) - Math.log(prev.z)) * k);
  const zz = 1 + (z - 1) * strength;
  const x0 = (prev.x0 ?? prev.x) + ((a.x0 ?? a.x) - (prev.x0 ?? prev.x)) * k;
  const x1 = (prev.x1 ?? prev.x) + ((a.x1 ?? a.x) - (prev.x1 ?? prev.x)) * k;
  return { x, y, z: zz, x0, x1 };
}
