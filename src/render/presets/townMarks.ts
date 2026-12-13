import { H, W, clamp01, type Ctx } from '../engine';
import type { TownHead } from '../town3d';

// Cartoon reaction marks drawn over the 3D picture, the way the animated story Shorts punch their turning points: shock
// lines and a burst of speed lines on a shocked face, a sweat drop on a scared or worried one, a throbbing anger mark on
// an angry one. They come from the face the row already asks for, so the AI writes nothing extra for them.

const ease = (u: number): number => 1 - (1 - u) * (1 - u);
const hash = (n: number): number => {
  const x = Math.sin(n * 91.7 + 17.3) * 43758.5453;
  return x - Math.floor(x);
};

/** Short strokes bursting out around a head, for the first moments of a shocked face. */
function shockLines(ctx: Ctx, head: TownHead, local: number): void {
  const u = clamp01(local / 0.35);
  const fade = local < 0.35 ? 1 : Math.max(0, 1 - (local - 0.35) / 0.5);
  if (fade <= 0) return;
  const cx = head.x * W;
  const cy = head.y * H;
  const r = head.r * H;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    // An arc over the top of the head, from left to right.
    const a = Math.PI * (1.08 + (i / 6) * 0.84);
    const r0 = r * (1.25 + 0.25 * ease(u));
    const r1 = r0 + r * (0.45 + 0.2 * hash(i));
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineWidth = Math.max(7, r * 0.12);
    ctx.strokeStyle = '#0B0B0F';
    ctx.stroke();
    ctx.lineWidth = Math.max(4, r * 0.07);
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  }
  ctx.restore();
}

/** Manga focus lines from the edges toward a point: a hit of drama for a second. */
export function focusLines(ctx: Ctx, x: number, y: number, local: number, seed: number, power = 1): void {
  const fade = local < 0.12 ? local / 0.12 : Math.max(0, 1 - (local - 0.12) / 0.7);
  if (fade <= 0) return;
  const cx = x * W;
  const cy = y * H;
  const reach = Math.hypot(W, H);
  ctx.save();
  ctx.globalAlpha = 0.55 * fade * power;
  ctx.fillStyle = '#FFFFFF';
  const n = 64;
  // The lines flicker: a new pattern every few frames, like hand-drawn cells.
  const cell = Math.floor(local * 12);
  for (let i = 0; i < n; i++) {
    const h = hash(i * 13 + cell * 7 + seed);
    if (h < 0.25) continue;
    const a = (i / n) * Math.PI * 2 + h * 0.08;
    const inner = reach * (0.28 + 0.16 * hash(i + cell * 3 + seed));
    const wid = 0.006 + 0.012 * h;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a - wid) * reach, cy + Math.sin(a - wid) * reach);
    ctx.lineTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a + wid) * reach, cy + Math.sin(a + wid) * reach);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** A blue drop sliding down beside the head. */
function sweat(ctx: Ctx, head: TownHead, local: number): void {
  const r = head.r * H;
  const u = (local * 0.6) % 1;
  const appear = clamp01((local - 0.15) / 0.25);
  if (appear <= 0) return;
  const x = head.x * W + r * 1.05;
  const y = head.y * H - r * 0.55 + u * r * 0.5;
  const s = Math.max(22, r * 0.32) * appear;
  ctx.save();
  ctx.globalAlpha = u > 0.8 ? (1 - u) / 0.2 : 1;
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -s * 1.1);
  ctx.bezierCurveTo(s * 0.15, -s * 0.5, s * 0.62, -s * 0.05, s * 0.62, s * 0.3);
  ctx.arc(0, s * 0.3, s * 0.62, 0, Math.PI);
  ctx.bezierCurveTo(-s * 0.62, -s * 0.05, -s * 0.15, -s * 0.5, 0, -s * 1.1);
  ctx.closePath();
  ctx.lineWidth = Math.max(5, s * 0.16);
  ctx.strokeStyle = '#0B0B0F';
  ctx.stroke();
  ctx.fillStyle = '#7DD3FC';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-s * 0.2, s * 0.25, s * 0.13, s * 0.22, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fill();
  ctx.restore();
}

/** The cross-shaped anger vein, throbbing at the top corner of the head. */
function anger(ctx: Ctx, head: TownHead, local: number): void {
  const r = head.r * H;
  const appear = clamp01(local / 0.18);
  if (appear <= 0) return;
  const beat = 1 + 0.12 * Math.max(0, Math.sin(local * 14));
  const s = Math.max(26, r * 0.36) * appear * beat;
  ctx.save();
  ctx.translate(head.x * W + r * 0.85, Math.max(head.top * H + r * 0.15, head.y * H - r * 0.75, s));
  ctx.rotate(0.2);
  ctx.lineCap = 'round';
  for (let q = 0; q < 4; q++) {
    ctx.save();
    ctx.rotate((q * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(s * 0.18, -s * 0.62);
    ctx.quadraticCurveTo(s * 0.2, -s * 0.2, s * 0.62, -s * 0.18);
    ctx.lineWidth = s * 0.34;
    ctx.strokeStyle = '#0B0B0F';
    ctx.stroke();
    ctx.lineWidth = s * 0.2;
    ctx.strokeStyle = '#EF4444';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** The marks for one person in the shot. Small faces (far off) get none: they would be noise. */
export function townMarks(ctx: Ctx, head: TownHead, face: string, local: number): void {
  if (head.r < 0.028 || head.x < 0.05 || head.x > 0.95 || head.y < 0.06) return;
  if (face === 'shock') shockLines(ctx, head, local);
  else if (face === 'scared' || face === 'worried') sweat(ctx, head, local);
  else if (face === 'angry') anger(ctx, head, local);
}
