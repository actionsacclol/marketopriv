import { screenStart, screenZoom, str, storyBeats, type StoryBeat } from '@shared/presets';
import { saasParts } from '@shared/saas';
import { applyView, fxMoves, fxPost, fxView } from './fx';
import { parseWords, wordTimes } from './story';
import { FONT, H, W, clamp01, easeBack, easeInOut, easeOut, font, gradient, lerp, markLightFrame, prog, registerPreloader, registerPreset, rrect, withAlpha, type Ctx, type Env } from '../engine';
import { focusAt, focusTrack, loadFocus } from '../kit/focus';
import { SAAS_DARK, SAAS_LIGHT, drawCards, drawChat, drawCursor, drawEnd, drawMap, drawPlans, drawReceipts, drawTerminal, drawToasts, drawType, drawWindow, saasBackdrop, windowHeight, type SaasLook, type TypeWord } from '../kit/saas';

// Product ads (shared/saas.ts): one scene per row, each drawn from the SaaS kit (src/render/kit/saas.ts). Screen
// scenes put the recording in a window that zooms by itself onto whatever is happening (src/render/kit/focus.ts).

/** Where the content sits: the headline above it, the scene's own piece centred here. */
const HEAD_Y = 400;
const MID_Y = 1010;

/** A screen row's playback speed (rate=N; 1 = real time). */
const rateOf = (b: StoryBeat): number => Math.min(30, Math.max(1, Number(b.tags.find((x) => x.startsWith('rate='))?.slice(5) ?? 1) || 1));
/** A screen row aims its own zoom ("@x,y x2" after the start second). */
const aimed = (b: StoryBeat): boolean => /[@x]/i.test(b.a.replace(/^\s*[\d.]+/, ''));

// Auto zoom reads the recording before a preview or a render draws it: only the parts the screen rows show that
// zoom by themselves (not aimed by hand, not still, not a timelapse, which stays wide).
registerPreloader(async (fields) => {
  if (fields.tilt === undefined || fields.product === undefined) return;
  const path = str(fields, 'video');
  if (!path || str(fields, 'zoom') === 'off') return;
  const windows = storyBeats(fields)
    .filter((b) => b.visual === 'screen' && !aimed(b) && !b.tags.includes('still') && rateOf(b) <= 2)
    .map((b): [number, number] => [Math.max(0, screenStart(b.a) - 0.5), screenStart(b.a) + b.dur * rateOf(b) + 0.5]);
  if (windows.length) await loadFocus(path, windows);
});

const wordsOf = (s: string): TypeWord[] => parseWords(s).map((w) => ({ text: w.text, accent: w.accent }));

/** When each headline word lands: with the voice as it is read, else quickly one after another. */
function timesOf(env: Env, b: StoryBeat, words: TypeWord[], start = 0.04): number[] {
  if (b.voDur > 0) return wordTimes(env, b, words.map((w) => ({ text: w.text, accent: w.accent })));
  const step = Math.min(0.14, Math.max(0.06, (b.dur * 0.45) / Math.max(1, words.length)));
  return words.map((_, i) => start + i * step);
}

function headline(ctx: Ctx, env: Env, look: SaasLook, b: StoryBeat, local: number): void {
  const words = wordsOf(b.headline);
  if (!words.length) return;
  drawType(ctx, words, timesOf(env, b, words), local, HEAD_Y, { maxW: 940, maxH: 250, max: 104, ink: look.ink, accent: env.accent });
}

function screenScene(ctx: Ctx, env: Env, look: SaasLook, beats: StoryBeat[], i: number, local: number): void {
  const b = beats[i];
  const f = env.fields;
  const v = env.video;
  const vs = env.videoSize;
  const aspect = vs && vs.w > 0 && vs.h > 0 ? vs.w / vs.h : 16 / 9;
  // A wide recording fills the width; a tall one (a phone) stands narrower.
  const w = aspect >= 1 ? 1000 : Math.min(700, 1150 * aspect);
  const h = windowHeight(w, aspect);
  const firstScreen = beats.findIndex((x) => x.visual === 'screen');
  const tiltMode = str(f, 'tilt');
  const leans = !b.tags.includes('flat') && tiltMode !== 'off' && (b.tags.includes('tilt') || tiltMode === 'all' || (tiltMode === 'first' && i === firstScreen));
  // The lean: the window comes in tipped back and turned, then settles flat to show the work.
  const settle = easeInOut(prog(local, 0.05, Math.min(1.5, b.dur * 0.55)));
  const tiltX = leans ? lerp(0.62, 0.0, settle) : 0;
  const tiltY = leans ? lerp(-0.32, 0, settle) : 0;
  const enter = easeOut(prog(local, 0, 0.45));
  const scale = lerp(leans ? 0.86 : 0.94, 1, enter);
  const cy = MID_Y + (b.headline ? 30 : -40) + (1 - enter) * 60;
  // The view inside the recording: aimed by hand ("@x,y x2" in a) or found from the recording.
  const rate = rateOf(b);
  const srcT = screenStart(b.a) + Math.min(local, b.dur) * rate;
  const manual = aimed(b);
  const zoomMode = str(f, 'zoom');
  const strength = b.tags.includes('still') || zoomMode === 'off' ? 0 : zoomMode === 'gentle' ? 0.55 : 1;
  let view = { x: 0.5, y: 0.5, z: 1 };
  if (manual) {
    const m = screenZoom(b.a);
    const k = easeInOut(prog(local, 0.25, 0.7));
    view = { x: lerp(0.5, m.x, k), y: lerp(0.5, m.y, k), z: lerp(1, m.z, k) };
  } else if (strength > 0) {
    // A timelapse moves too fast to follow: it stays wide.
    if (rate <= 2) {
      const fo = focusAt(focusTrack(str(f, 'video'), srcT), srcT, strength);
      // Text wider than the view is read from its start: line the view up with the left edge of the action.
      const half = 0.5 / fo.z;
      const x = fo.x1 - fo.x0 > half * 2 ? Math.max(fo.x0 - half * 0.08 + half, half) : fo.x;
      view = { x, y: fo.y, z: fo.z };
    }
  }
  // While it leans, it shows the whole window; the zoom comes in as it settles.
  if (leans) view = { x: lerp(0.5, view.x, settle), y: lerp(0.5, view.y, settle), z: lerp(1, view.z, settle) };
  ctx.save();
  ctx.translate(W / 2, cy);
  ctx.scale(scale, scale);
  ctx.translate(-W / 2, -cy);
  const box = withAlphaRet(ctx, clamp01(enter * 1.6), () =>
    drawWindow(ctx, W / 2, cy, w, h, { tiltX, tiltY, look, accent: env.accent, title: str(f, 'product'), glow: 0.7 }, (p, cw, ch) => {
      if (!v || !vs || vs.w <= 0) {
        p.fillStyle = look.light ? '#F4F4F7' : '#0C0C12';
        p.fillRect(0, 0, cw, ch);
        p.font = `600 34px ${FONT.mono}`;
        p.textAlign = 'center';
        p.textBaseline = 'middle';
        p.fillStyle = look.sub;
        p.fillText(str(f, 'video') ? 'loading recording…' : 'screen recording goes here', cw / 2, ch / 2);
        return;
      }
      const sw = vs.w / view.z;
      const sh = vs.h / view.z;
      const sx = Math.min(vs.w - sw, Math.max(0, view.x * vs.w - sw / 2));
      const sy = Math.min(vs.h - sh, Math.max(0, view.y * vs.h - sh / 2));
      p.imageSmoothingQuality = 'high';
      p.drawImage(v, sx, sy, sw, sh, 0, 0, cw, ch);
    }),
  );
  ctx.restore();
  // A timelapse says so: a small "8x" badge in the corner of the window (a slight speed-up, under 2x, goes unmarked).
  if (rate >= 2 && box) {
    font(ctx, 34, 800, FONT.mono);
    const label = `${rate}x`;
    const tw = ctx.measureText(label).width + 40;
    const bx = W / 2 + (w * scale) / 2 - tw - 20;
    const by = box.top * 1 + 70;
    rrect(ctx, bx, by, tw, 56, 28);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + tw / 2, by + 30);
  }
  if (b.b && box) callout(ctx, env, b.b, local, box.bottom + 50);
}

/** withAlpha, handing back what the drawing returned. */
function withAlphaRet<T>(ctx: Ctx, a: number, fn: () => T): T | null {
  let out: T | null = null;
  withAlpha(ctx, a, () => (out = fn()));
  return out;
}

function callout(ctx: Ctx, env: Env, text: string, local: number, top: number): void {
  const a = easeBack(prog(local, 0.45, 0.4));
  if (a <= 0) return;
  font(ctx, 46, 800, FONT.meme);
  const tw = Math.min(900, ctx.measureText(text).width);
  withAlpha(ctx, clamp01(a * 1.5), () => {
    ctx.save();
    ctx.translate(W / 2, top + 44);
    ctx.scale(lerp(0.7, 1, a), lerp(0.7, 1, a));
    rrect(ctx, -tw / 2 - 36, -44, tw + 72, 88, 44);
    ctx.fillStyle = gradient(ctx, -tw / 2, 0, tw / 2, 0, env.accent);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 3, 900);
    ctx.restore();
  });
}

function cursorClick(ctx: Ctx, target: { x: number; y: number } | null, local: number, at: number): void {
  if (!target) return;
  const go = easeInOut(prog(local, at - 0.55, 0.55));
  if (go <= 0) return;
  const x = lerp(W / 2 + 330, target.x, go);
  const y = lerp(H - 260, target.y, go);
  const press = Math.sin(Math.PI * clamp01((local - at) / 0.16));
  withAlpha(ctx, clamp01(go * 3), () => drawCursor(ctx, x, y, local >= at ? press : 0, local >= at ? prog(local, at, 0.45) : 0));
}

function sceneOf(ctx: Ctx, env: Env, look: SaasLook, beats: StoryBeat[], i: number, local: number): void {
  const b = beats[i];
  const f = env.fields;
  const product = str(f, 'product');
  const items = saasParts(b.a);
  const cursor = f.cursor !== false;
  const withHead = b.visual !== 'type' && b.visual !== 'end';
  if (withHead) headline(ctx, env, look, b, local);
  const mid = b.headline && withHead ? MID_Y : MID_Y - 90;
  switch (b.visual) {
    case 'type': {
      const words = wordsOf(b.headline);
      const big = b.tags.includes('big') || i === 0;
      drawType(ctx, words, timesOf(env, b, words), local, H / 2 - 60, { maxW: 960, maxH: big ? 900 : 620, max: big ? 200 : 150, ink: look.ink, accent: env.accent });
      break;
    }
    case 'screen':
      screenScene(ctx, env, look, beats, i, local);
      break;
    case 'convo':
      drawChat(ctx, items, local, b.dur, mid + 30, look, env.accent, product);
      break;
    case 'term':
      drawTerminal(ctx, items, local, b.dur, mid + 30, look, env.accent, product ? `${product.toLowerCase().replace(/\s+/g, '-')} — zsh` : 'zsh');
      break;
    case 'receipts':
      drawReceipts(ctx, items, b.b.trim(), local, b.dur, mid + 40, look, env.accent);
      break;
    case 'cards':
      drawCards(ctx, items, local, mid + 40, look, env.accent);
      break;
    case 'plans': {
      const r = drawPlans(ctx, items, b.b.trim(), local, mid, look, env.accent);
      if (cursor) cursorClick(ctx, r.lit, local, 0.85);
      break;
    }
    case 'map':
      drawMap(ctx, b.a.trim() || product, saasParts(b.b), local, mid, look, env.accent);
      break;
    case 'toast':
      drawToasts(ctx, items, local, b.dur, b.headline ? 640 : 520, look, env.accent, product);
      break;
    case 'end': {
      const pill = drawEnd(ctx, product || 'Krypt', b.a.trim(), b.b.trim(), local, H / 2 - 60, look, env.accent, env.logo);
      if (cursor) cursorClick(ctx, pill, local, 1.05);
      break;
    }
    default:
      break;
  }
}

function draw(ctx: Ctx, env: Env): void {
  const beats = storyBeats(env.fields);
  if (!beats.length) return;
  const t = Math.min(env.t, env.timing.body - 0.001);
  const i = Math.max(0, beats.findIndex((x) => t >= x.start && t < x.start + x.dur));
  const b = beats[i];
  const local = t - b.start;
  const look = str(env.fields, 'look') === 'light' ? SAAS_LIGHT : SAAS_DARK;
  const brand = b.visual === 'end' && !look.light;
  saasBackdrop(ctx, env.t, look, env.accent, brand);
  const view = fxView(b, local);
  ctx.save();
  if (fxMoves(view)) applyView(ctx, view);
  // The cut: the new scene punches in from a little smaller, and pushes in slowly while it holds.
  const enter = i === 0 ? 1 : easeOut(prog(local, 0, 0.26));
  const push = lerp(1, 1.025, clamp01(local / Math.max(1, b.dur)));
  const s = lerp(0.93, 1, enter) * push;
  ctx.translate(W / 2, H / 2);
  ctx.scale(s, s);
  ctx.translate(-W / 2, -H / 2);
  // The scene going out: blown up and faded over the first moment of the new one.
  if (i > 0 && local < 0.2) {
    const out = easeOut(local / 0.2);
    const prev = beats[i - 1];
    withAlpha(ctx, 1 - out, () => {
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(1 + 0.12 * out, 1 + 0.12 * out);
      ctx.translate(-W / 2, -H / 2);
      sceneOf(ctx, env, look, beats, i - 1, prev.dur);
      ctx.restore();
    });
  }
  withAlpha(ctx, enter, () => sceneOf(ctx, env, look, beats, i, local));
  ctx.restore();
  fxPost(ctx, b, local);
  markLightFrame(look.light);
}

registerPreset('saas', draw);
