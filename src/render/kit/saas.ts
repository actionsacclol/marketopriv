// The SaaS kit (2026-12-16, user: "improve our saas marketing videos"): the pieces product ads are made of, drawn in
// code on the 1080x1920 canvas. A backdrop with soft moving light, an app window that can lean back in 3D with the
// recording inside it, a cursor, big type that lands word by word, and drawn UI: a chat, a terminal, a receipts
// stack, feature cards, plan cards, an app map and notifications. Any preset can use them (the product ad preset,
// src/render/presets/saas.ts, is built on them).

import { FONT, H, W, clamp01, easeBack, easeInOut, easeOut, font, gradient, hexA, lerp, prog, rrect, withAlpha, type Ctx } from '../engine';
import { chatPlan, monthlyOf, receiptRow, titled } from '@shared/saas';

/** The interface face: what apps themselves are set in (Inter where it is installed, else the system's own UI face). */
export const UI_FONT = 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif';
/** Big type: heavy and round, the way launch videos set their headlines. */
export const BIG_FONT = FONT.meme;

export interface SaasLook {
  light: boolean;
  bg: string;
  ink: string;
  sub: string;
  card: string;
  cardLine: string;
  window: string;
  bar: string;
}
export const SAAS_DARK: SaasLook = { light: false, bg: '#06060A', ink: '#F5F5F8', sub: 'rgba(245,245,248,0.58)', card: 'rgba(255,255,255,0.055)', cardLine: 'rgba(255,255,255,0.11)', window: '#0E0E14', bar: '#17171F' };
export const SAAS_LIGHT: SaasLook = { light: true, bg: '#F3F3F6', ink: '#0B0B12', sub: 'rgba(11,11,18,0.55)', card: '#FFFFFF', cardLine: 'rgba(11,11,18,0.09)', window: '#FFFFFF', bar: '#F1F1F4' };

type Accent = readonly [string, string, string];

// ── Backdrop ───────────────────────────────────────────────────────────────
/** A stage with two slow light blobs in the accent colours and a faint dot grid that fades out at the edges. */
export function saasBackdrop(ctx: Ctx, t: number, look: SaasLook, accent: Accent, brand = false): void {
  ctx.fillStyle = look.bg;
  ctx.fillRect(0, 0, W, H);
  if (brand) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, hexA(accent[0], 0.55));
    g.addColorStop(0.55, hexA(accent[1], 0.35));
    g.addColorStop(1, hexA(accent[2], 0.5));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  const blob = (x: number, y: number, r: number, c: string, a: number): void => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, hexA(c, a));
    g.addColorStop(1, hexA(c, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const k = look.light ? 0.22 : 0.34;
  blob(W * (0.25 + 0.08 * Math.sin(t * 0.31)), H * (0.3 + 0.05 * Math.cos(t * 0.27)), 760, accent[0], k);
  blob(W * (0.8 + 0.07 * Math.cos(t * 0.23)), H * (0.72 + 0.05 * Math.sin(t * 0.29)), 820, accent[2], k * 0.85);
  blob(W * 0.55, H * (0.5 + 0.04 * Math.sin(t * 0.19)), 600, accent[1], k * 0.5);
  // Dot grid, brighter in the middle.
  const step = 54;
  const off = (t * 6) % step;
  ctx.fillStyle = look.light ? 'rgba(11,11,18,0.10)' : 'rgba(255,255,255,0.075)';
  for (let y = -step + off; y < H + step; y += step)
    for (let x = step / 2; x < W; x += step) {
      const d = Math.hypot((x - W / 2) / W, (y - H / 2) / H);
      if (d > 0.62) continue;
      const s = 2.2 * (1 - d / 0.62);
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
}

// ── Window in 3D ───────────────────────────────────────────────────────────
export interface WindowOpts {
  /** Lean back (radians, top away from the viewer) and turn (radians, right side away). */
  tiltX?: number;
  tiltY?: number;
  /** Corner radius and the title text in the bar. */
  radius?: number;
  title?: string;
  look: SaasLook;
  accent: Accent;
  /** 0-1: how strongly the accent glow shows around it. */
  glow?: number;
}

let pane: HTMLCanvasElement | null = null;
const paneOf = (w: number, h: number): CanvasRenderingContext2D => {
  if (!pane) pane = document.createElement('canvas');
  if (pane.width !== Math.ceil(w) || pane.height !== Math.ceil(h)) {
    pane.width = Math.ceil(w);
    pane.height = Math.ceil(h);
  }
  return pane.getContext('2d')!;
};

const BAR = 54;

/** The window's height for a content area of this shape at this width (its bar included). */
export const windowHeight = (w: number, contentAspect: number): number => BAR + w / contentAspect;

/**
 * An app window centred on (cx, cy), w wide: a title bar with three dots, and `paint` drawing the content into the
 * area under it (0,0 to cw,ch). With a tilt it is drawn in perspective (strips mapped onto the projected shape), with
 * a soft shadow under it and the accent glow around it. Returns the projected corners (for a callout under it).
 */
export function drawWindow(ctx: Ctx, cx: number, cy: number, w: number, h: number, opts: WindowOpts, paint: (p: CanvasRenderingContext2D, cw: number, ch: number) => void): { top: number; bottom: number } {
  const r = opts.radius ?? 26;
  const p = paneOf(w, h);
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.clearRect(0, 0, w, h);
  p.save();
  rrect(p as unknown as Ctx, 0, 0, w, h, r);
  p.clip();
  p.fillStyle = opts.look.window;
  p.fillRect(0, 0, w, h);
  // Title bar.
  p.fillStyle = opts.look.bar;
  p.fillRect(0, 0, w, BAR);
  ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, i) => {
    p.beginPath();
    p.arc(30 + i * 26, BAR / 2, 8, 0, Math.PI * 2);
    p.fillStyle = opts.look.light ? hexA(c, 0.9) : hexA(c, 0.75);
    p.fill();
  });
  if (opts.title) {
    p.font = `600 24px ${UI_FONT}`;
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    p.fillStyle = opts.look.sub;
    p.fillText(opts.title.slice(0, 48), w / 2, BAR / 2 + 1);
  }
  p.save();
  p.translate(0, BAR);
  p.beginPath();
  p.rect(0, 0, w, h - BAR);
  p.clip();
  paint(p, w, h - BAR);
  p.restore();
  p.restore();
  // Rim.
  p.save();
  rrect(p as unknown as Ctx, 0.75, 0.75, w - 1.5, h - 1.5, r);
  p.lineWidth = 1.5;
  p.strokeStyle = opts.look.light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)';
  p.stroke();
  p.restore();

  const ax = opts.tiltX ?? 0;
  const ay = opts.tiltY ?? 0;
  const F = 2200;
  const proj = (u: number, v: number): { x: number; y: number } => {
    // u, v in the window's own pixels from its centre.
    const y1 = v * Math.cos(ax);
    // Positive ax tips the top away from the viewer.
    const z1 = -v * Math.sin(ax);
    const x2 = u * Math.cos(ay) + z1 * Math.sin(ay);
    const z2 = -u * Math.sin(ay) + z1 * Math.cos(ay);
    const s = F / (F + z2);
    return { x: cx + x2 * s, y: cy + y1 * s };
  };
  const corners = [proj(-w / 2, -h / 2), proj(w / 2, -h / 2), proj(w / 2, h / 2), proj(-w / 2, h / 2)];
  // Shadow and glow: the projected shape, blurred, under the window.
  ctx.save();
  const shape = (): void => {
    ctx.beginPath();
    corners.forEach((c, i) => (i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y)));
    ctx.closePath();
  };
  ctx.shadowColor = opts.look.light ? 'rgba(20,20,40,0.28)' : 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 90;
  ctx.shadowOffsetY = 40;
  shape();
  ctx.fillStyle = opts.look.window;
  ctx.fill();
  if ((opts.glow ?? 0.6) > 0) {
    ctx.shadowColor = hexA(opts.accent[1], 0.55 * (opts.glow ?? 0.6));
    ctx.shadowBlur = 120;
    ctx.shadowOffsetY = 0;
    shape();
    ctx.fill();
  }
  ctx.restore();
  if (Math.abs(ax) < 1e-3 && Math.abs(ay) < 1e-3) {
    ctx.drawImage(pane!, cx - w / 2, cy - h / 2, w, h);
  } else {
    // Perspective: horizontal strips, each mapped onto its own projected parallelogram.
    const strips = 64;
    const sh = h / strips;
    for (let i = 0; i < strips; i++) {
      const v0 = -h / 2 + i * sh;
      const tl = proj(-w / 2, v0);
      const tr = proj(w / 2, v0);
      const bl = proj(-w / 2, v0 + sh);
      ctx.save();
      ctx.transform((tr.x - tl.x) / w, (tr.y - tl.y) / w, (bl.x - tl.x) / sh, (bl.y - tl.y) / sh, tl.x, tl.y);
      // One source pixel of overlap hides the seams.
      ctx.drawImage(pane!, 0, i * sh, w, Math.min(sh + 1, h - i * sh), 0, 0, w, Math.min(sh + 1, h - i * sh));
      ctx.restore();
    }
  }
  return { top: Math.min(...corners.map((c) => c.y)), bottom: Math.max(...corners.map((c) => c.y)) };
}

// ── Cursor ─────────────────────────────────────────────────────────────────
/** A macOS-style arrow pointer at (x, y), pressed 0-1 (it shrinks a little), with a ring when it clicks. */
export function drawCursor(ctx: Ctx, x: number, y: number, press = 0, ring = 0): void {
  if (ring > 0 && ring < 1) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - ring)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, lerp(14, 80, easeOut(ring)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const s = 1.55 * (1 - 0.12 * press);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 34);
  ctx.lineTo(8, 26);
  ctx.lineTo(14, 39);
  ctx.lineTo(20, 36);
  ctx.lineTo(14, 24);
  ctx.lineTo(25, 24);
  ctx.closePath();
  ctx.fillStyle = '#111';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#FFF';
  ctx.stroke();
  ctx.restore();
}

// ── Big type ───────────────────────────────────────────────────────────────
export interface TypeWord {
  text: string;
  accent: boolean;
}

/** Lay the words out centred in maxW, as big as fits in maxH (at most `max` px). */
export function typeLayout(ctx: Ctx, words: TypeWord[], maxW: number, maxH: number, max: number, min = 54): { size: number; lines: TypeWord[][]; lh: number } {
  for (let size = max; ; size = Math.floor(size * 0.94)) {
    font(ctx, size, 900, BIG_FONT);
    const space = ctx.measureText(' ').width;
    const lines: TypeWord[][] = [[]];
    let lw = 0;
    // A single word wider than the screen also makes the size smaller.
    let widest = 0;
    for (const w of words) {
      const ww = ctx.measureText(w.text).width;
      if (lines[lines.length - 1].length && lw + space + ww > maxW) {
        lines.push([]);
        lw = 0;
      }
      lw += (lines[lines.length - 1].length ? space : 0) + ww;
      widest = Math.max(widest, lw);
      lines[lines.length - 1].push(w);
    }
    const lh = size * 1.02;
    if ((lines.length * lh <= maxH && widest <= maxW && lines.every((l) => l.length)) || size <= min) return { size, lines, lh };
  }
}

/**
 * Big words landing one by one: each rises out of a mask with a small overshoot at its time (times[i], seconds of
 * local). Accent words wear the accent gradient. Centred on cy. Returns the block's top and bottom.
 */
export function drawType(ctx: Ctx, words: TypeWord[], times: number[], local: number, cy: number, opts: { maxW?: number; maxH?: number; max?: number; ink: string; accent: Accent; out?: number }): { top: number; bottom: number } {
  if (!words.length) return { top: cy, bottom: cy };
  const L = typeLayout(ctx, words, opts.maxW ?? 920, opts.maxH ?? 700, opts.max ?? 150);
  const top = cy - (L.lines.length * L.lh) / 2;
  font(ctx, L.size, 900, BIG_FONT);
  const space = ctx.measureText(' ').width;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  let k = 0;
  L.lines.forEach((line, li) => {
    const widths = line.map((w) => ctx.measureText(w.text).width);
    const lw = widths.reduce((s, x) => s + x, 0) + space * (line.length - 1);
    let x = W / 2 - lw / 2;
    const base = top + li * L.lh + L.size * 0.86;
    line.forEach((w, wi) => {
      const at = times[k++] ?? 0;
      const p = prog(local, at, 0.32);
      if (p > 0) {
        const rise = (1 - easeBack(p)) * L.size * 0.7;
        ctx.save();
        // The mask: the line's own box, so a word comes up from under it.
        ctx.beginPath();
        ctx.rect(x - 10, base - L.size * 1.05, widths[wi] + 20, L.size * 1.35);
        ctx.clip();
        ctx.globalAlpha *= clamp01(p * 2.2) * (1 - (opts.out ?? 0));
        ctx.fillStyle = w.accent ? gradient(ctx, x, 0, x + widths[wi], 0, opts.accent) : opts.ink;
        ctx.fillText(w.text, x, base + rise);
        ctx.restore();
      }
      x += widths[wi] + space;
    });
  });
  return { top, bottom: top + L.lines.length * L.lh };
}

// ── Cards and panels ───────────────────────────────────────────────────────
function card(ctx: Ctx, x: number, y: number, w: number, h: number, look: SaasLook, r = 30): void {
  ctx.save();
  ctx.shadowColor = look.light ? 'rgba(20,20,40,0.12)' : 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 14;
  rrect(ctx, x, y, w, h, r);
  ctx.fillStyle = look.light ? look.card : '#101016';
  ctx.fill();
  ctx.restore();
  rrect(ctx, x, y, w, h, r);
  if (!look.light) {
    ctx.fillStyle = look.card;
    ctx.fill();
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = look.cardLine;
  ctx.stroke();
}

function wrapUi(ctx: Ctx, text: string, maxW: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxW && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** A conversation that plays itself in a card: the user's lines pop in, the app's show typing dots then stream. */
export function drawChat(ctx: Ctx, lines: string[], local: number, dur: number, cy: number, look: SaasLook, accent: Accent, app: string): number {
  const x = 90;
  const w = W - 180;
  // The schedule (shared with the sounds), squeezed into the scene when the conversation would run long.
  const { plan, fit } = chatPlan(lines, dur);
  const h = 940;
  const y = cy - h / 2;
  card(ctx, x, y, w, h, look, 36);
  // Header.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + 52, y + 54, 16, 0, Math.PI * 2);
  ctx.fillStyle = gradient(ctx, x + 36, 0, x + 68, 0, accent);
  ctx.fill();
  font(ctx, 30, 700, UI_FONT);
  ctx.fillStyle = look.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(app || 'Assistant', x + 84, y + 55);
  ctx.fillStyle = look.cardLine;
  ctx.fillRect(x, y + 106, w, 2);
  ctx.restore();
  // Messages, newest at the bottom, older ones pushed up out of the card.
  ctx.save();
  rrect(ctx, x, y + 108, w, h - 108, 36);
  ctx.clip();
  const lh = 44;
  font(ctx, 32, 500, UI_FONT);
  const blocks = plan.map((m) => {
    const tl = local / fit;
    const shown = m.me ? m.text : m.text.slice(0, Math.max(0, Math.floor((tl - m.start - m.think) * 60)));
    const typing = !m.me && tl >= m.start && tl < m.start + m.think;
    const txt = wrapUi(ctx, m.me ? m.text : m.text, w * 0.7 - 56);
    const shownLines = wrapUi(ctx, shown, w * 0.7 - 56);
    const bh = (typing ? 1 : Math.max(1, txt.length)) * lh + 40;
    return { ...m, visible: tl >= m.start, typing, shownLines, txt, bh, pop: easeBack(clamp01((tl - m.start) / 0.3)) };
  });
  const visible = blocks.filter((b) => b.visible);
  let by = y + h - 40;
  for (let i = visible.length - 1; i >= 0; i--) {
    const b = visible[i];
    by -= b.bh;
    const bw = b.typing ? 140 : Math.max(...(b.me ? b.txt : b.txt).map((l) => ctx.measureText(l).width)) + 56;
    const bx = b.me ? x + w - 36 - bw : x + 36;
    ctx.save();
    ctx.translate(bx + (b.me ? bw : 0), by + b.bh);
    ctx.scale(lerp(0.85, 1, b.pop), lerp(0.85, 1, b.pop));
    ctx.translate(-(bx + (b.me ? bw : 0)), -(by + b.bh));
    ctx.globalAlpha *= clamp01(b.pop * 1.5);
    rrect(ctx, bx, by, bw, b.bh - 14, 28);
    ctx.fillStyle = b.me ? gradient(ctx, bx, 0, bx + bw, 0, accent) : look.light ? '#EEEEF2' : 'rgba(255,255,255,0.08)';
    ctx.fill();
    if (b.typing) {
      for (let d = 0; d < 3; d++) {
        const k = 0.5 + 0.5 * Math.sin(local * 9 - d * 0.9);
        ctx.beginPath();
        ctx.arc(bx + 42 + d * 28, by + (b.bh - 14) / 2, 7 + 2 * k, 0, Math.PI * 2);
        ctx.fillStyle = hexA(look.light ? '#0B0B12' : '#FFFFFF', 0.3 + 0.4 * k);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = b.me ? '#FFFFFF' : look.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      (b.me ? b.txt : b.shownLines).forEach((l, li) => ctx.fillText(l, bx + 28, by + 20 + lh * (li + 0.78)));
    }
    ctx.restore();
    by -= 16;
  }
  ctx.restore();
  return y + h;
}

/** A terminal that types its commands and prints the rest: "$ " typed, "✓ " done, "! " highlight, "> " output. */
export function drawTerminal(ctx: Ctx, lines: string[], local: number, dur: number, cy: number, _look: SaasLook, accent: Accent, title: string): number {
  const rows = lines.map((raw) => {
    const kind = raw.startsWith('$ ') ? 'cmd' : raw.startsWith('✓ ') ? 'ok' : raw.startsWith('! ') ? 'hi' : raw.startsWith('> ') ? 'out' : 'plain';
    return { kind, text: kind === 'plain' ? raw : raw.slice(2) };
  });
  let t = 0.2;
  const plan = rows.map((r) => {
    const start = t;
    const end = r.kind === 'cmd' ? start + r.text.length / 34 : start;
    t = end + (r.kind === 'cmd' ? 0.3 : 0.14);
    return { ...r, start, end };
  });
  const k = Math.min(1, Math.max(0.2, dur - 0.5) / Math.max(0.01, t));
  const w = W - 140;
  const h = 900;
  const top = drawWindow(ctx, W / 2, cy, w, h, { look: { ...SAAS_DARK }, accent, title: title || 'terminal', glow: 0.5 }, (p, cw, ch) => {
    p.fillStyle = '#0A0A0F';
    p.fillRect(0, 0, cw, ch);
    p.font = `500 30px ${FONT.mono}`;
    p.textAlign = 'left';
    p.textBaseline = 'alphabetic';
    const lh = 46;
    const tl = local / k;
    const visible = plan.filter((r) => tl >= r.start);
    const maxRows = Math.floor((ch - 50) / lh);
    const from = Math.max(0, visible.length - maxRows);
    visible.slice(from).forEach((r, i) => {
      const y = 50 + i * lh;
      let text = r.text;
      if (r.kind === 'cmd') text = r.text.slice(0, Math.floor(r.text.length * clamp01((tl - r.start) / Math.max(0.01, r.end - r.start))));
      const pre = r.kind === 'cmd' ? '$ ' : r.kind === 'ok' ? '✓ ' : r.kind === 'hi' ? '! ' : '';
      p.fillStyle = r.kind === 'cmd' ? '#E7E7EE' : r.kind === 'ok' ? '#4ADE80' : r.kind === 'hi' ? accent[2] : r.kind === 'out' ? 'rgba(231,231,238,0.62)' : 'rgba(231,231,238,0.8)';
      const line = `${pre}${text}`;
      const shown = line.length > 46 ? `${line.slice(0, 45)}…` : line;
      p.fillText(shown, 30, y);
      // The caret on the line being typed.
      if (r.kind === 'cmd' && tl < r.end + 0.25 && Math.floor(local * 3) % 2 === 0) {
        p.fillRect(30 + p.measureText(shown).width + 4, y - 26, 16, 32);
      }
    });
  });
  return top.bottom;
}

/** The receipts: what you pay each month, row by row with a running total, struck out, then the one that replaces them. */
export function drawReceipts(ctx: Ctx, items: string[], replace: string, local: number, dur: number, cy: number, _look: SaasLook, accent: Accent): number {
  const rows = items.map(receiptRow);
  const step = Math.min(0.42, Math.max(0.16, (dur * 0.55) / Math.max(1, rows.length)));
  const listEnd = 0.25 + rows.length * step;
  const strikeAt = listEnd + 0.25;
  const swapAt = strikeAt + 0.45;
  const x = 150;
  const w = W - 300;
  const rh = 76;
  const h = 150 + rows.length * rh + 130;
  const y = cy - h / 2 - 80;
  // Paper.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 20;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  const teeth = 18;
  for (let i = teeth; i >= 0; i--) ctx.lineTo(x + (w * i) / teeth, y + h + (i % 2 ? 14 : 0));
  ctx.closePath();
  ctx.fillStyle = '#FBFBF8';
  ctx.fill();
  ctx.restore();
  font(ctx, 34, 700, FONT.mono);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#16161C';
  ctx.textAlign = 'center';
  ctx.fillText('MONTHLY RECEIPT', W / 2, y + 74);
  ctx.fillStyle = 'rgba(22,22,28,0.25)';
  for (let dx = x + 40; dx < x + w - 40; dx += 22) ctx.fillRect(dx, y + 112, 12, 3);
  let total = 0;
  rows.forEach((r, i) => {
    const at = 0.25 + i * step;
    const p = easeOut(prog(local, at, 0.22));
    if (p <= 0) return;
    const m = monthlyOf(r.price);
    if (Number.isFinite(m) && local >= at) total += m;
    const ry = y + 150 + i * rh + (1 - p) * 20;
    withAlpha(ctx, p, () => {
      font(ctx, 32, 600, FONT.mono);
      ctx.fillStyle = '#16161C';
      ctx.textAlign = 'left';
      ctx.fillText(r.name.slice(0, 22), x + 44, ry + 44);
      ctx.textAlign = 'right';
      // A long price ("$20 a month, or $200 a year") shows its first part, not a cut-off one.
      const price = r.price.length > 16 ? r.price.split(/,\s+|\s*\(|\s+or\s+/)[0] : r.price;
      ctx.fillText(price.slice(0, 16), x + w - 44, ry + 44);
    });
  });
  // The total, counting up as the rows land.
  const ty = y + 150 + rows.length * rh + 70;
  ctx.fillStyle = 'rgba(22,22,28,0.25)';
  for (let dx = x + 40; dx < x + w - 40; dx += 22) ctx.fillRect(dx, ty - 52, 12, 3);
  font(ctx, 40, 800, FONT.mono);
  ctx.fillStyle = '#16161C';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL', x + 44, ty);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#D92D2D';
  ctx.fillText(`$${total.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(Math.round(total * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 })}/mo`, x + w - 44, ty);
  // Struck out.
  const sp = easeInOut(prog(local, strikeAt, 0.35));
  if (sp > 0) {
    ctx.save();
    ctx.strokeStyle = '#D92D2D';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 30, y + 130);
    ctx.lineTo(lerp(x + 30, x + w - 30, sp), lerp(y + 130, ty + 10, sp));
    ctx.stroke();
    ctx.restore();
  }
  // The one that replaces them.
  let bottom = y + h + 20;
  if (replace) {
    const rp = easeBack(prog(local, swapAt, 0.45));
    if (rp > 0) {
      const r = receiptRow(replace);
      const cw = W - 220;
      const ch = 150;
      const cyy = y + h + 70;
      withAlpha(ctx, clamp01(rp * 1.6), () => {
        ctx.save();
        ctx.translate(W / 2, cyy + ch / 2);
        ctx.scale(lerp(0.7, 1, rp), lerp(0.7, 1, rp));
        ctx.translate(-W / 2, -(cyy + ch / 2));
        ctx.save();
        ctx.shadowColor = hexA(accent[1], 0.6);
        ctx.shadowBlur = 60;
        rrect(ctx, W / 2 - cw / 2, cyy, cw, ch, 34);
        ctx.fillStyle = gradient(ctx, W / 2 - cw / 2, 0, W / 2 + cw / 2, 0, accent);
        ctx.fill();
        ctx.restore();
        font(ctx, 46, 800, UI_FONT);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`✓ ${r.name}`.slice(0, 26), W / 2 - cw / 2 + 44, cyy + ch / 2);
        ctx.textAlign = 'right';
        ctx.fillText(r.price.slice(0, 14), W / 2 + cw / 2 - 44, cyy + ch / 2);
        ctx.restore();
      });
      bottom = cyy + ch;
    }
  }
  return bottom;
}

/** Feature cards (up to four), flying in one after another, each with a lettered icon, a title and a line. */
export function drawCards(ctx: Ctx, items: string[], local: number, cy: number, look: SaasLook, accent: Accent): number {
  const list = items.slice(0, 4).map(titled);
  const ch = 210;
  const gap = 34;
  const total = list.length * ch + (list.length - 1) * gap;
  const y0 = cy - total / 2;
  list.forEach((c, i) => {
    const p = easeBack(prog(local, 0.15 + i * 0.16, 0.5));
    if (p <= 0) return;
    const y = y0 + i * (ch + gap);
    const fromX = (i % 2 ? 1 : -1) * 260 * (1 - p);
    withAlpha(ctx, clamp01(p * 1.4), () => {
      ctx.save();
      ctx.translate(fromX, 0);
      card(ctx, 90, y, W - 180, ch, look, 34);
      // Icon.
      rrect(ctx, 130, y + ch / 2 - 56, 112, 112, 30);
      ctx.fillStyle = gradient(ctx, 130, y, 242, y + ch, [accent[i % 3], accent[(i + 1) % 3]]);
      ctx.fill();
      drawIcon(ctx, iconFor(`${c.title} ${c.sub}`), 186, y + ch / 2, 50);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      font(ctx, 44, 800, UI_FONT);
      ctx.fillStyle = look.ink;
      ctx.fillText(c.title.slice(0, 26), 280, y + (c.sub ? ch / 2 - 30 : ch / 2));
      if (c.sub) {
        font(ctx, 30, 500, UI_FONT);
        ctx.fillStyle = look.sub;
        const ls = wrapUi(ctx, c.sub, W - 180 - 230);
        ls.slice(0, 2).forEach((l, li) => ctx.fillText(l, 280, y + ch / 2 + 22 + li * 38));
      }
      ctx.restore();
    });
  });
  return y0 + total;
}

/** Plan cards side by side: name, price, the one named in `pick` lit up and lifted. */
export function drawPlans(ctx: Ctx, items: string[], pick: string, local: number, cy: number, look: SaasLook, accent: Accent): { bottom: number; lit: { x: number; y: number } | null } {
  let lit: { x: number; y: number } | null = null;
  const list = items.slice(0, 3).map(titled);
  const n = list.length || 1;
  const gap = 24;
  const cw = (W - 120 - gap * (n - 1)) / n;
  const ch = 520;
  list.forEach((c, i) => {
    const isLit = !!pick && c.title.toLowerCase() === pick.toLowerCase();
    const p = easeBack(prog(local, 0.12 + i * 0.12, 0.45));
    if (p <= 0) return;
    const x = 60 + i * (cw + gap);
    const lift = isLit ? 50 * easeOut(prog(local, 0.8, 0.4)) : 0;
    const y = cy - ch / 2 + (1 - p) * 140 - lift;
    if (isLit) lit = { x: x + cw / 2, y: y + ch - 90 };
    withAlpha(ctx, clamp01(p * 1.4), () => {
      if (isLit) {
        ctx.save();
        ctx.shadowColor = hexA(accent[1], 0.7);
        ctx.shadowBlur = 70;
        rrect(ctx, x, y, cw, ch, 32);
        ctx.fillStyle = gradient(ctx, x, y, x + cw, y + ch, accent);
        ctx.fill();
        ctx.restore();
      } else card(ctx, x, y, cw, ch, look, 32);
      const ink = isLit ? '#FFFFFF' : look.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      font(ctx, 38, 800, UI_FONT);
      ctx.fillStyle = ink;
      ctx.fillText(c.title.slice(0, 12), x + cw / 2, y + 90);
      const price = c.sub.match(/\$\s*[\d,]+(?:\.\d+)?/)?.[0] ?? c.sub;
      let rest = c.sub.replace(price, '').trim();
      // The billing period sits small under the price; the rest is what the plan gives.
      const per = /^\/\s*(mo|month|yr|year|wk|week)\b\.?/i.exec(rest);
      if (per) rest = rest.slice(per[0].length).trim();
      font(ctx, Math.min(92, cw * 0.34), 900, BIG_FONT);
      ctx.fillText(price.slice(0, 8), x + cw / 2, y + 250);
      if (per) {
        font(ctx, 28, 700, UI_FONT);
        ctx.fillStyle = isLit ? 'rgba(255,255,255,0.85)' : look.sub;
        ctx.fillText(`a ${/^y/i.test(per[1]) ? 'year' : /^w/i.test(per[1]) ? 'week' : 'month'}`, x + cw / 2, y + 296);
      }
      if (rest) {
        font(ctx, 28, 600, UI_FONT);
        ctx.fillStyle = isLit ? 'rgba(255,255,255,0.8)' : look.sub;
        wrapUi(ctx, rest, cw - 40)
          .slice(0, 3)
          .forEach((l, li) => ctx.fillText(l, x + cw / 2, y + 370 + li * 38));
      }
    });
  });
  return { bottom: cy + ch / 2, lit };
}

/** One product in the middle and what it connects to around it, the links drawing out with light running along them. */
export function drawMap(ctx: Ctx, middle: string, others: string[], local: number, cy: number, look: SaasLook, accent: Accent): number {
  const n = Math.min(6, others.length);
  const R = 360;
  const nodes = others.slice(0, n).map((name, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / Math.max(1, n) + (n === 2 ? Math.PI / 2 : 0);
    return { name, x: W / 2 + R * Math.cos(a), y: cy + R * Math.sin(a) * 1.05, at: 0.35 + i * 0.16 };
  });
  // Links.
  nodes.forEach((nd) => {
    const p = easeInOut(prog(local, nd.at, 0.4));
    if (p <= 0) return;
    ctx.save();
    ctx.strokeStyle = hexA(accent[1], 0.55);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W / 2, cy);
    ctx.lineTo(lerp(W / 2, nd.x, p), lerp(cy, nd.y, p));
    ctx.stroke();
    // A light running out along it.
    if (p >= 1) {
      const k = ((local - nd.at) * 0.8) % 1;
      const g = ctx.createRadialGradient(lerp(W / 2, nd.x, k), lerp(cy, nd.y, k), 0, lerp(W / 2, nd.x, k), lerp(cy, nd.y, k), 26);
      g.addColorStop(0, hexA(accent[2], 0.95));
      g.addColorStop(1, hexA(accent[2], 0));
      ctx.fillStyle = g;
      ctx.fillRect(lerp(W / 2, nd.x, k) - 26, lerp(cy, nd.y, k) - 26, 52, 52);
    }
    ctx.restore();
  });
  // The middle.
  const mp = easeBack(prog(local, 0.05, 0.45));
  withAlpha(ctx, clamp01(mp * 1.4), () => {
    const s = 250 * lerp(0.6, 1, mp);
    ctx.save();
    ctx.shadowColor = hexA(accent[1], 0.7);
    ctx.shadowBlur = 80;
    rrect(ctx, W / 2 - s / 2, cy - s / 2, s, s, 64);
    ctx.fillStyle = gradient(ctx, W / 2 - s / 2, cy - s / 2, W / 2 + s / 2, cy + s / 2, accent);
    ctx.fill();
    ctx.restore();
    const L = middle.length > 9 ? 40 : 52;
    font(ctx, L, 900, BIG_FONT);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    wrapUi(ctx, middle, s - 30)
      .slice(0, 2)
      .forEach((l, li, all) => ctx.fillText(l, W / 2, cy + (li - (all.length - 1) / 2) * L * 1.1));
  });
  // The others.
  nodes.forEach((nd) => {
    const p = easeBack(prog(local, nd.at + 0.3, 0.4));
    if (p <= 0) return;
    withAlpha(ctx, clamp01(p * 1.4), () => {
      font(ctx, 34, 800, UI_FONT);
      const tw = Math.min(330, ctx.measureText(nd.name).width + 60);
      const th = 96;
      ctx.save();
      ctx.translate(nd.x, nd.y);
      ctx.scale(lerp(0.6, 1, p), lerp(0.6, 1, p));
      card(ctx, -tw / 2, -th / 2, tw, th, look, 28);
      ctx.fillStyle = look.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nd.name.slice(0, 16), 0, 2);
      ctx.restore();
    });
  });
  return cy + R + 80;
}

/** Notifications popping in at the top one after another, each pushing the last one down. */
export function drawToasts(ctx: Ctx, items: string[], local: number, dur: number, top: number, look: SaasLook, accent: Accent, app: string): number {
  const list = items.slice(0, 5).map(titled);
  const step = Math.min(0.7, Math.max(0.3, (dur - 0.6) / Math.max(1, list.length)));
  const th = 170;
  const gap = 22;
  let bottom = top;
  const shown = list.map((c, i) => ({ ...c, at: 0.2 + i * step })).filter((c) => local >= c.at);
  shown
    .slice()
    .reverse()
    .forEach((c, k) => {
      const p = easeBack(prog(local, c.at, 0.42));
      const y = top + k * (th + gap) + (1 - p) * -120;
      // Each newer one lands on top; the rest slide down to make room.
      const slide = k === 0 ? 0 : (1 - easeOut(prog(local, shown[shown.length - k]?.at ?? 0, 0.35))) * -(th + gap);
      withAlpha(ctx, clamp01(p * 1.5) * (k > 3 ? 0 : 1 - k * 0.12), () => {
        const yy = y + slide;
        card(ctx, 80, yy, W - 160, th, look, 38);
        rrect(ctx, 116, yy + th / 2 - 40, 80, 80, 22);
        ctx.fillStyle = gradient(ctx, 116, yy, 196, yy + 80, accent);
        ctx.fill();
        font(ctx, 40, 900, BIG_FONT);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((app.match(/[A-Za-z0-9]/)?.[0] ?? 'K').toUpperCase(), 156, yy + th / 2 + 2);
        ctx.textAlign = 'left';
        font(ctx, 34, 800, UI_FONT);
        ctx.fillStyle = look.ink;
        ctx.fillText(c.title.slice(0, 30), 226, yy + (c.sub ? th / 2 - 22 : th / 2));
        font(ctx, 26, 500, UI_FONT);
        ctx.fillStyle = look.sub;
        ctx.textAlign = 'right';
        ctx.fillText('now', W - 116, yy + th / 2 - 22);
        if (c.sub) {
          ctx.textAlign = 'left';
          font(ctx, 30, 500, UI_FONT);
          ctx.fillStyle = look.sub;
          ctx.fillText(wrapUi(ctx, c.sub, W - 160 - 180)[0] ?? '', 226, yy + th / 2 + 26);
        }
        bottom = Math.max(bottom, yy + th);
      });
    });
  return bottom;
}

/** The closing card: the product's name huge, its link in a pill, a short line under it. */
export function drawEnd(ctx: Ctx, name: string, link: string, line: string, local: number, cy: number, look: SaasLook, accent: Accent, logo: HTMLImageElement | null): { x: number; y: number } | null {
  let pill: { x: number; y: number } | null = null;
  const p = easeBack(prog(local, 0.05, 0.5));
  let y = cy - 160;
  if (logo) {
    withAlpha(ctx, clamp01(p * 1.5), () => {
      const s = 200 * lerp(0.6, 1, p);
      ctx.save();
      ctx.shadowColor = hexA(accent[1], 0.6);
      ctx.shadowBlur = 80;
      ctx.drawImage(logo, W / 2 - s / 2, y - 220 - s / 2, s, s);
      ctx.restore();
    });
  }
  const L = typeLayout(ctx, name.split(/\s+/).filter(Boolean).map((text) => ({ text, accent: false })), 940, 360, 170);
  font(ctx, L.size, 900, BIG_FONT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  withAlpha(ctx, clamp01(p * 1.5), () => {
    L.lines.forEach((l, li) => {
      const text = l.map((w) => w.text).join(' ');
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = gradient(ctx, W / 2 - tw / 2, 0, W / 2 + tw / 2, 0, look.light ? accent : ['#FFFFFF', '#FFFFFF', hexA(accent[1], 1)]);
      ctx.fillText(text, W / 2, y + li * L.lh + L.size * 0.86);
    });
  });
  y += L.lines.length * L.lh + 60;
  if (link) {
    font(ctx, 46, 700, FONT.mono);
    // The pointer rests on the pill's right end, clear of the link's letters.
    pill = { x: W / 2 + (ctx.measureText(link).width + 90) / 2 - 12, y: y + 74 };
    const lp = easeBack(prog(local, 0.35, 0.45));
    withAlpha(ctx, clamp01(lp * 1.5), () => {
      font(ctx, 46, 700, FONT.mono);
      const tw = ctx.measureText(link).width + 90;
      ctx.save();
      ctx.translate(W / 2, y + 50);
      ctx.scale(lerp(0.7, 1, lp), lerp(0.7, 1, lp));
      rrect(ctx, -tw / 2, -50, tw, 100, 50);
      ctx.fillStyle = gradient(ctx, -tw / 2, 0, tw / 2, 0, accent);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(link, 0, 3);
      ctx.restore();
    });
    y += 150;
  }
  if (line) {
    const sp = easeOut(prog(local, 0.6, 0.4));
    withAlpha(ctx, sp, () => {
      font(ctx, 40, 600, UI_FONT);
      ctx.fillStyle = look.sub;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      wrapUi(ctx, line, 880)
        .slice(0, 2)
        .forEach((l, li) => ctx.fillText(l, W / 2, y + 40 + li * 52));
    });
  }
  return pill;
}

// ── Icons ──────────────────────────────────────────────────────────────────
export type SaasIcon = 'spark' | 'list' | 'code' | 'bolt' | 'coin' | 'lock' | 'eye' | 'check';
/** A simple icon for a card from its words. */
export function iconFor(text: string): SaasIcon {
  const t = text.toLowerCase();
  if (/\b(models?|ai|chat|ask|smart|agent)/.test(t)) return 'spark';
  if (/\b(plan|steps?|think|list|tasks?)/.test(t)) return 'list';
  if (/\b(code|edit|files?|build|commands?|terminal)/.test(t)) return 'code';
  if (/\b(fast|speed|quick|seconds?|instant)/.test(t)) return 'bolt';
  if (/\$|\b(price|cost|cheap|save|free|plan cost|money|pay)/.test(t)) return 'coin';
  if (/\b(private|secure|lock|keys?|safe)/.test(t)) return 'lock';
  if (/\b(see|shown|watch|track|every)/.test(t)) return 'eye';
  return 'check';
}

/** Draws an icon in white strokes, centred on (cx, cy), s pixels across. */
export function drawIcon(ctx: Ctx, kind: SaasIcon, cx: number, cy: number, s: number): void {
  const k = s / 48;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  switch (kind) {
    case 'spark':
      ctx.moveTo(0, -20);
      ctx.quadraticCurveTo(3, -3, 20, 0);
      ctx.quadraticCurveTo(3, 3, 0, 20);
      ctx.quadraticCurveTo(-3, 3, -20, 0);
      ctx.quadraticCurveTo(-3, -3, 0, -20);
      ctx.fill();
      break;
    case 'list':
      for (let i = -1; i <= 1; i++) {
        ctx.moveTo(-8, i * 13);
        ctx.lineTo(18, i * 13);
        ctx.moveTo(-19, i * 13);
        ctx.lineTo(-17, i * 13);
      }
      ctx.stroke();
      break;
    case 'code':
      ctx.moveTo(-10, -14);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-10, 14);
      ctx.moveTo(10, -14);
      ctx.lineTo(22, 0);
      ctx.lineTo(10, 14);
      ctx.moveTo(4, -18);
      ctx.lineTo(-4, 18);
      ctx.stroke();
      break;
    case 'bolt':
      ctx.moveTo(4, -22);
      ctx.lineTo(-12, 3);
      ctx.lineTo(0, 3);
      ctx.lineTo(-4, 22);
      ctx.lineTo(12, -3);
      ctx.lineTo(0, -3);
      ctx.closePath();
      ctx.fill();
      break;
    case 'coin':
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `900 26px ${BIG_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, 2);
      break;
    case 'lock':
      rrect(ctx, -15, -4, 30, 24, 5);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -6, 10, Math.PI, 0);
      ctx.stroke();
      break;
    case 'eye':
      ctx.moveTo(-22, 0);
      ctx.quadraticCurveTo(0, -22, 22, 0);
      ctx.quadraticCurveTo(0, 22, -22, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    default:
      ctx.moveTo(-16, 1);
      ctx.lineTo(-5, 12);
      ctx.lineTo(17, -12);
      ctx.stroke();
  }
  ctx.restore();
}
