import type { Reel, ReelCover } from '@shared/types';
import { COVER_PLACE_Y, FACE_BOX } from '@shared/covers';
import { num, str } from '@shared/presets';
import { FONT } from './engine';
import { renderStills } from './export';
import { findFaces, steadyFace, type Box, type Face } from './face';
import { mediaUrl, seekingSource } from './media';
import { parseArea } from './presets/clip';

// A Short / reel cover, 1080x1920: the reel's own frame at cover.t (or a picture), a little darker where the words go,
// and 2-5 big words in one of the looks (shared/covers.ts). The words stay inside the middle 3:4, which is all
// Instagram's grid and TikTok's cover show. Drawn at any scale for the live preview on Create > Thumbnails.
//
// Look "face" (what a stream clip gets): the person's face fills the cover. It is cut from the clip's own video, not
// from the finished reel (whose frames carry the hook and the captions), inside the webcam area the reel marks, around
// the face found there (./face), with the colours pushed and huge tilted words clear of the face.

const W = 1080;
const H = 1920;
const MAX_W = 920;

type Pic = CanvasImageSource & { width: number; height: number };

async function load(src: string): Promise<Pic> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  return img;
}

function cover(ctx: CanvasRenderingContext2D, img: Pic): void {
  const k = Math.max(W / img.width, H / img.height);
  const sw = W / k;
  const sh = H / k;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
}

type Word = { w: string; hot: boolean };
const wordsOf = (text: string): Word[] =>
  text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => ({ w: raw.replace(/\*/g, ''), hot: /^\*|\*$/.test(raw) }))
    .filter((x) => x.w);

function wrap(ctx: CanvasRenderingContext2D, words: Word[], maxW: number): Word[][] {
  const lines: Word[][] = [];
  let cur: Word[] = [];
  for (const w of words) {
    const next = [...cur, w];
    if (cur.length && ctx.measureText(next.map((x) => x.w).join(' ')).width > maxW) {
      lines.push(cur);
      cur = [w];
    } else cur = next;
  }
  if (cur.length) lines.push(cur);
  return lines;
}

/** The biggest size where the words fit in maxLines at maxW (and, when given, in maxH with lines 1.02 of the size apart). */
function fit(ctx: CanvasRenderingContext2D, words: Word[], font: (px: number) => string, maxW: number, maxLines: number, from: number, to: number, maxH = Infinity): { size: number; lines: Word[][] } {
  let lines: Word[][] = [];
  let size = from;
  for (; size >= to; size -= 6) {
    ctx.font = font(size);
    lines = wrap(ctx, words, maxW);
    if (lines.length <= maxLines && lines.length * size * 1.02 <= maxH && lines.every((l) => ctx.measureText(l.map((x) => x.w).join(' ')).width <= maxW)) break;
  }
  size = Math.max(size, to);
  ctx.font = font(size);
  return { size, lines };
}

const lineWidth = (ctx: CanvasRenderingContext2D, line: Word[]): number => ctx.measureText(line.map((x) => x.w).join(' ')).width;

/** One line, centred on x = W/2, each word in white or the accent colour. */
function drawLine(ctx: CanvasRenderingContext2D, line: Word[], y: number, color: string, base: string, stroke: number): void {
  let x = W / 2 - lineWidth(ctx, line) / 2;
  const space = ctx.measureText(' ').width;
  for (const word of line) {
    if (stroke > 0) {
      ctx.lineWidth = stroke;
      ctx.strokeStyle = '#000';
      ctx.strokeText(word.w, x, y);
    }
    ctx.fillStyle = word.hot ? color : base;
    ctx.fillText(word.w, x, y);
    x += ctx.measureText(word.w).width + space;
  }
}

/** A soft dark glow behind the words so they read over any frame. */
function shade(ctx: CanvasRenderingContext2D, cy: number, h: number, alpha: number): void {
  const g = ctx.createLinearGradient(0, cy - h, 0, cy + h);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.5, `rgba(0,0,0,${alpha})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, cy - h, W, h * 2);
}

// ── Look "face" ─────────────────────────────────────────────────────────────

/** A clip reel's own video, for plain frames at reel time t. */
interface Shots {
  at(t: number): Promise<HTMLCanvasElement>;
  dispose(): void;
}

async function clipShots(reel: Reel): Promise<Shots | null> {
  const path = str(reel.fields, 'video');
  if (reel.preset !== 'clip' || !path) return null;
  const src = await seekingSource(path).catch(() => null);
  if (!src) return null;
  if (!src.size.w || !src.size.h) {
    src.dispose();
    return null;
  }
  const start = num(reel.fields, 'start', 0);
  const seconds = num(reel.fields, 'seconds', 12);
  return {
    async at(t) {
      const frame = await src.frameAt(start + Math.min(Math.max(0, t), seconds));
      const c = document.createElement('canvas');
      c.width = src.size.w;
      c.height = src.size.h;
      if (frame) c.getContext('2d')!.drawImage(frame, 0, 0, c.width, c.height);
      return c;
    },
    dispose: () => src.dispose(),
  };
}

const WHOLE: Box = { x: 0, y: 0, w: 1, h: 1 };

/** Where to look for the person: the area the cover names, else the clip's webcam area, else everywhere. */
const faceArea = (reel: Reel, c: ReelCover, ownVideo: boolean): Box => parseArea(c.focus ?? '') ?? (ownVideo ? parseArea(str(reel.fields, 'cam')) : null) ?? WHOLE;

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));

/**
 * The part of the picture a face cover shows, in the shape of the cover's picture part (FACE_BOX): inside `area`, as
 * tall as it allows, or tighter around the face when the area is much bigger than the face (a full-screen camera),
 * so the face is about 0.36 of the picture part's height with its middle where FACE_BOX says. Without a face: the
 * middle of the area.
 */
function faceCrop(pic: Pic, area: Box, face: Face | null, c: ReelCover): { sx: number; sy: number; sw: number; sh: number } {
  const box = FACE_BOX[c.place];
  const shape = W / (box.bottom - box.top);
  const a = { x: area.x * pic.width, y: area.y * pic.height, w: area.w * pic.width, h: area.h * pic.height };
  const maxH = Math.min(a.h, a.w / shape);
  let sh = maxH;
  let cx = a.x + a.w / 2;
  let top = a.y + (a.h - maxH) / 2;
  if (face) {
    sh = Math.min(maxH, Math.max((face.h * pic.height) / 0.36, Math.min(maxH, 200)));
    cx = (face.x + face.w / 2) * pic.width;
    top = (face.y + face.h / 2) * pic.height - box.face * sh;
  }
  const sw = sh * shape;
  return { sx: clamp(cx - sw / 2, a.x, a.x + a.w - sw), sy: clamp(top, a.y, a.y + a.h - sh), sw, sh };
}

const FACE_DARK = '8,6,12';

/**
 * The face shot itself: the crop in the cover's picture part, colours pushed (a webcam is flat next to the feed's
 * other covers), edges darkened, and fading into the dark part the words stand on, which glows a little in the accent.
 */
function drawFaceShot(ctx: CanvasRenderingContext2D, pic: Pic, crop: { sx: number; sy: number; sw: number; sh: number }, c: ReelCover): void {
  const box = FACE_BOX[c.place];
  const bh = box.bottom - box.top;
  ctx.fillStyle = `rgb(${FACE_DARK})`;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = 'saturate(1.3) contrast(1.1) brightness(1.04)';
  ctx.drawImage(pic, crop.sx, crop.sy, crop.sw, crop.sh, 0, box.top, W, bh);
  ctx.restore();
  const cy = box.top + bh * box.face;
  const g = ctx.createRadialGradient(W / 2, cy, bh * 0.34, W / 2, cy, bh * 0.85);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, box.top, W, bh);
  if (c.place === 'middle') return;
  const down = c.place === 'bottom';
  // The picture's edge on the words' side melts into the dark.
  const edge = down ? box.bottom : box.top;
  const fade = ctx.createLinearGradient(0, down ? edge - 460 : edge + 460, 0, edge);
  fade.addColorStop(0, `rgba(${FACE_DARK},0)`);
  fade.addColorStop(0.75, `rgba(${FACE_DARK},0.86)`);
  fade.addColorStop(1, `rgba(${FACE_DARK},1)`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, down ? edge - 460 : edge, W, 460);
  const far = down ? H : 0;
  const glow = ctx.createLinearGradient(0, down ? edge - 260 : edge + 260, 0, far);
  glow.addColorStop(0, `${c.color}00`);
  glow.addColorStop(1, `${c.color}3D`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, Math.min(down ? edge - 260 : edge + 260, far), W, Math.abs(far - (down ? edge - 260 : edge + 260)));
}

/** Draws the face picture for cover c; says whether a face was found. `shots` = the clip's video when the caller has it open. */
async function drawFace(ctx: CanvasRenderingContext2D, reel: Reel, c: ReelCover, scale: number, shots?: Shots | null): Promise<boolean> {
  let pic: Pic;
  let ownVideo = false;
  if (c.bg) pic = await load(mediaUrl(c.bg));
  else {
    const own = shots ?? (await clipShots(reel));
    if (own) {
      ownVideo = true;
      try {
        pic = await own.at(c.t);
      } finally {
        if (!shots) own.dispose();
      }
    } else {
      // Not a clip: the reel's own frame (a preview needs no full-size one).
      const [still] = await renderStills(reel, [c.t], scale >= 1 ? 1 : 0.5, 'vertical');
      pic = await load(`data:image/png;base64,${still.data}`);
    }
  }
  const area = faceArea(reel, c, ownVideo);
  const face = (await findFaces(pic, area))[0] ?? null;
  drawFaceShot(ctx, pic, faceCrop(pic, area, face, c), c);
  return !!face;
}

/** Face covers: the words as big as they go, a little tilted, white with a heavy outline and a hard shadow, one in the accent colour. */
function drawFaceWords(ctx: CanvasRenderingContext2D, c: ReelCover, words: Word[]): void {
  const cy = COVER_PLACE_Y[c.place];
  const { size, lines } = fit(ctx, words, (px) => `400 ${px}px ${FONT.impact}`, 960, 3, 260, 104, 600);
  const lh = size * 1.02;
  // Top and bottom: the words stand on the shot's own dark part. Middle: over the picture, so it is darkened there.
  if (c.place === 'middle') shade(ctx, cy, (lines.length * lh) / 2 + 280, 0.6);
  ctx.save();
  ctx.translate(W / 2, cy);
  ctx.rotate(-0.035);
  ctx.translate(-W / 2, -cy);
  const stroke = Math.max(14, size * 0.13);
  for (const pass of ['shadow', 'words'] as const) {
    let y = cy - (lines.length * lh) / 2 + size * 0.86;
    ctx.save();
    if (pass === 'shadow') ctx.translate(size * 0.045, size * 0.07);
    for (const line of lines) {
      if (pass === 'shadow') drawLine(ctx, line, y, '#000000', '#000000', stroke);
      else drawLine(ctx, line, y, c.color, '#FFFFFF', stroke);
      y += lh;
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawWords(ctx: CanvasRenderingContext2D, c: ReelCover): void {
  const words = wordsOf(c.look === 'box' ? c.text : c.text.toUpperCase());
  if (c.look === 'frame' || !words.length) return;
  const cy = COVER_PLACE_Y[c.place];
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.textAlign = 'left';

  if (c.look === 'face') return drawFaceWords(ctx, c, words);

  if (c.look === 'bold') {
    const { size, lines } = fit(ctx, words, (px) => `400 ${px}px ${FONT.impact}`, MAX_W, 4, 230, 90);
    const lh = size * 1.02;
    shade(ctx, cy, (lines.length * lh) / 2 + 260, 0.55);
    let y = cy - (lines.length * lh) / 2 + size * 0.86;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    for (const line of lines) {
      drawLine(ctx, line, y, c.color, '#FFFFFF', Math.max(10, size * 0.11));
      y += lh;
    }
    ctx.restore();
    return;
  }

  if (c.look === 'box') {
    const { size, lines } = fit(ctx, words, (px) => `800 ${px}px ${FONT.meme}`, MAX_W - 60, 4, 120, 56);
    const pad = size * 0.32;
    const lh = size * 1.32;
    let y = cy - (lines.length * lh) / 2;
    for (const line of lines) {
      const w = lineWidth(ctx, line) + pad * 2;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(W / 2 - w / 2, y, w, lh - size * 0.12, size * 0.22);
      ctx.fill();
      drawLine(ctx, line, y + size * 0.98, c.color === '#FFFFFF' ? '#111111' : c.color, '#111111', 0);
      y += lh;
    }
    return;
  }

  // Band: a dark strip across the frame, the words in it.
  const { size, lines } = fit(ctx, words, (px) => `700 ${px}px ${FONT.sans}`, MAX_W, 3, 150, 64);
  const lh = size * 1.08;
  const bandH = lines.length * lh + size * 0.9;
  ctx.fillStyle = 'rgba(8,6,14,0.86)';
  ctx.fillRect(0, cy - bandH / 2, W, bandH);
  ctx.fillStyle = c.color;
  ctx.fillRect(0, cy - bandH / 2, W, 10);
  ctx.fillRect(0, cy + bandH / 2 - 10, W, 10);
  let y = cy - (lines.length * lh) / 2 + size * 0.84;
  for (const line of lines) {
    drawLine(ctx, line, y, c.color, '#FFFFFF', 0);
    y += lh;
  }
}

const loadFonts = (): Promise<unknown> => Promise.all([`400 100px Anton`, `800 100px Montserrat`, `700 100px "Chakra Petch"`].map((f) => document.fonts.load(f).catch(() => undefined)));

/** What drawing a cover found out (look "face": whether a face was found to centre on). */
export interface CoverInfo {
  face?: boolean;
}

/** Draw a reel's cover; returns base64 PNG. scale 1 = the full 1080x1920 file, smaller for previews. */
export async function renderCover(reel: Reel, c: ReelCover, scale = 1, info?: CoverInfo): Promise<string> {
  await loadFonts();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#07030d';
  ctx.fillRect(0, 0, W, H);
  if (c.look === 'face') {
    const face = await drawFace(ctx, reel, c, scale);
    if (info) info.face = face;
  } else if (c.bg) cover(ctx, await load(window.marketo.app.mediaUrl(c.bg)));
  else {
    // The frame at the size it will be drawn at: a preview needs no full-size render.
    const [still] = await renderStills(reel, [c.t], Math.min(1, Math.max(0.3, scale)), 'vertical');
    cover(ctx, await load(`data:image/png;base64,${still.data}`));
  }
  drawWords(ctx, c);
  return canvas.toDataURL('image/png').split(',')[1];
}

// ── Which moment of a clip ──────────────────────────────────────────────────
// The face worth a cover is the reaction, and a reaction is loud: a shout, a laugh, chat going off. So the moments
// offered are the loudest ones of the clip's own sound (spread out), topped up with evenly spaced ones, and the
// one used is the loudest that has a face in view. The others come back as a strip for whoever is choosing.

const MOMENTS = 4;

/** The loudest moments of the reel's part of the video (reel seconds), loudest first. Empty when it has no sound. */
async function loudMoments(reel: Reel, seconds: number): Promise<number[]> {
  try {
    const rate = 16000;
    const res = await fetch(mediaUrl(str(reel.fields, 'video')));
    if (!res.ok) return [];
    const d = (await new OfflineAudioContext(1, rate, rate).decodeAudioData(await res.arrayBuffer())).getChannelData(0);
    const start = num(reel.fields, 'start', 0);
    const step = 0.25;
    const wins: Array<{ t: number; v: number }> = [];
    for (let t = 0.4; t + step <= seconds - 0.2; t += step) {
      const from = Math.floor((start + t) * rate);
      const to = Math.min(d.length, from + step * rate);
      if (to - from < 100) break;
      let sum = 0;
      for (let i = from; i < to; i++) sum += d[i] * d[i];
      wins.push({ t, v: Math.sqrt(sum / (to - from)) });
    }
    if (!wins.length || Math.max(...wins.map((w) => w.v)) < 0.004) return [];
    const apart = Math.max(1.2, seconds / 8);
    const out: number[] = [];
    for (const w of [...wins].sort((a, b) => b.v - a.v)) {
      // The face follows the sound by a beat.
      const t = +Math.min(seconds - 0.1, w.t + 0.3).toFixed(2);
      if (out.every((o) => Math.abs(o - t) >= apart)) out.push(t);
      if (out.length >= MOMENTS) break;
    }
    return out;
  } catch {
    return [];
  }
}

export interface FaceMoments {
  /** The moment picked (reel seconds). */
  t: number;
  /** All the moments looked at, in time order, and whether a face was found in each. */
  times: number[];
  withFace: boolean[];
  /** Whether the picked one came from the clip's sound (else the clip is silent: evenly spaced moments). */
  loud: boolean;
  /** The face shot at each moment side by side, its second written on it (base64 PNG). */
  strip: string;
  /** Set when the reel marks no webcam and the cover names no area: where the face that stays in one place is ("x,y,w,h"). */
  focus?: string;
}

/** For a clip reel's face cover with no moment chosen: the moments worth a look, one picked. Null when the reel has no video of its own. */
export async function faceMoments(reel: Reel, c: ReelCover): Promise<FaceMoments | null> {
  const shots = await clipShots(reel);
  if (!shots) return null;
  try {
    await loadFonts();
    const seconds = Math.max(0.5, num(reel.fields, 'seconds', 12));
    const loud = await loudMoments(reel, seconds);
    const order = [...loud];
    for (const f of [0.5, 0.25, 0.75, 0.12, 0.9]) {
      const t = +(seconds * f).toFixed(2);
      if (order.length < MOMENTS && order.every((o) => Math.abs(o - t) >= Math.min(1.2, seconds / 6))) order.push(t);
    }
    const tileW = 270;
    const tileH = 480;
    const times = [...order].sort((a, b) => a - b);
    // Nowhere to look marked (no focus, no webcam area on the reel): the streamer is the face that stays in one
    // place across the moments, and the cover looks around there from now on.
    let focus: string | undefined;
    if (!parseArea(c.focus ?? '') && !parseArea(str(reel.fields, 'cam'))) {
      const all: Face[][] = [];
      for (const t of times) all.push(await findFaces(await shots.at(t), WHOLE, true));
      const who = steadyFace(all);
      if (who) {
        const w = Math.min(1, who.w * 3.2);
        const h = Math.min(1, who.h * 2.6);
        const x = clamp(who.x + who.w / 2 - w / 2, 0, 1 - w);
        const y = clamp(who.y + who.h * 0.68 - h / 2, 0, 1 - h);
        focus = [x, y, w, h].map((n) => +n.toFixed(3)).join(',');
        c = { ...c, focus };
      }
    }
    const strip = document.createElement('canvas');
    strip.width = tileW * times.length;
    strip.height = tileH;
    const sctx = strip.getContext('2d')!;
    const found = new Map<number, boolean>();
    for (const [i, t] of times.entries()) {
      const pic = await shots.at(t);
      const area = faceArea(reel, c, true);
      const face = (await findFaces(pic, area))[0] ?? null;
      found.set(t, !!face);
      sctx.save();
      sctx.translate(i * tileW, 0);
      sctx.scale(tileW / W, tileH / H);
      sctx.beginPath();
      sctx.rect(0, 0, W, H);
      sctx.clip();
      drawFaceShot(sctx, pic, faceCrop(pic, area, face, c), c);
      sctx.fillStyle = 'rgba(0,0,0,0.8)';
      sctx.fillRect(0, 0, 420, 150);
      sctx.fillStyle = '#FFFFFF';
      sctx.font = `700 96px ${FONT.sans}`;
      sctx.textBaseline = 'alphabetic';
      sctx.textAlign = 'left';
      sctx.fillText(`${t}s`, 36, 110);
      sctx.restore();
    }
    const t = order.find((x) => found.get(x)) ?? order[0];
    return { t, times, withFace: times.map((x) => !!found.get(x)), loud: loud.includes(t), strip: strip.toDataURL('image/png').split(',')[1], ...(focus ? { focus } : {}) };
  } finally {
    shots.dispose();
  }
}
