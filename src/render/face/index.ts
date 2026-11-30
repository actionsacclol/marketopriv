import ortWasmUrl from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm?url';
import ortMjsUrl from '../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs?url';
import modelUrl from './face-rfb-320.onnx?url';

// Finds faces in a picture, on this computer: a 1.2 MB model (Ultra-Light-Fast-Generic-Face-Detector, RFB-320, MIT,
// licence next to the file, and in public/licenses so it ships with the app) run with the same ONNX runtime the captions and the on-device voice use. Covers of stream
// clips use it to put the streamer's face in the middle. It only says where a face is; it knows nobody.
// Anything that goes wrong here means "no face found": a cover is still drawn, around the middle of the camera.

/** A rectangle in fractions of the picture. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Face extends Box {
  score: number;
}

type Picture = CanvasImageSource & { width: number; height: number };
type Ort = typeof import('onnxruntime-web');
type Session = Awaited<ReturnType<Ort['InferenceSession']['create']>>;

/** The model's own picture size. */
const IN_W = 320;
const IN_H = 240;
const MIN_SCORE = 0.72;

let ready: Promise<{ ort: Ort; session: Session } | null> | null = null;

function load(): Promise<{ ort: Ort; session: Session } | null> {
  ready ??= (async () => {
    try {
      const ort = await import('onnxruntime-web');
      ort.env.wasm.wasmPaths = { wasm: ortWasmUrl, mjs: ortMjsUrl };
      ort.env.wasm.numThreads = 1;
      const bytes = new Uint8Array(await (await fetch(modelUrl)).arrayBuffer());
      return { ort, session: await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }) };
    } catch (e) {
      console.warn('face finder: could not start', e);
      return null;
    }
  })();
  return ready;
}

const iou = (a: Box, b: Box): number => {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const both = x * y;
  return both / (a.w * a.h + b.w * b.h - both || 1);
};

/** Faces in one part of the picture (px), as fractions of the whole picture. */
async function detectIn(m: { ort: Ort; session: Session }, pic: Picture, part: { x: number; y: number; w: number; h: number }): Promise<Face[]> {
  // The part is fitted into the model's 320x240 with its shape kept (grey bars around it).
  const k = Math.min(IN_W / part.w, IN_H / part.h);
  const dw = part.w * k;
  const dh = part.h * k;
  const dx = (IN_W - dw) / 2;
  const dy = (IN_H - dh) / 2;
  const c = document.createElement('canvas');
  c.width = IN_W;
  c.height = IN_H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#7f7f7f';
  ctx.fillRect(0, 0, IN_W, IN_H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(pic, part.x, part.y, part.w, part.h, dx, dy, dw, dh);
  const px = ctx.getImageData(0, 0, IN_W, IN_H).data;
  const n = IN_W * IN_H;
  const data = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    data[i] = (px[i * 4] - 127) / 128;
    data[n + i] = (px[i * 4 + 1] - 127) / 128;
    data[2 * n + i] = (px[i * 4 + 2] - 127) / 128;
  }
  const out = await m.session.run({ [m.session.inputNames[0]]: new m.ort.Tensor('float32', data, [1, 3, IN_H, IN_W]) });
  // Two outputs: scores [1, N, 2] (not a face, a face) and boxes [1, N, 4] (corners, fractions of the 320x240).
  const tensors = m.session.outputNames.map((name) => out[name]);
  const scores = tensors.find((t) => t.dims[t.dims.length - 1] === 2)?.data as Float32Array | undefined;
  const boxes = tensors.find((t) => t.dims[t.dims.length - 1] === 4)?.data as Float32Array | undefined;
  if (!scores || !boxes) return [];
  const found: Face[] = [];
  for (let i = 0; i < scores.length / 2; i++) {
    const score = scores[i * 2 + 1];
    if (score < MIN_SCORE) continue;
    // Back from the 320x240 to the part, then to the whole picture.
    const x1 = ((boxes[i * 4] * IN_W - dx) / k + part.x) / pic.width;
    const y1 = ((boxes[i * 4 + 1] * IN_H - dy) / k + part.y) / pic.height;
    const x2 = ((boxes[i * 4 + 2] * IN_W - dx) / k + part.x) / pic.width;
    const y2 = ((boxes[i * 4 + 3] * IN_H - dy) / k + part.y) / pic.height;
    if (x2 - x1 > 0.004 && y2 - y1 > 0.004) found.push({ x: x1, y: y1, w: x2 - x1, h: y2 - y1, score });
  }
  return found;
}

/**
 * The faces in `area` of the picture (default: all of it), biggest first, as fractions of the whole picture. A small
 * face (a webcam in the corner of a 1080p stream) is too small for one look at the whole frame, so when nothing
 * turns up the area is searched again in four overlapping quarters.
 */
export async function findFaces(pic: Picture, area: Box = { x: 0, y: 0, w: 1, h: 1 }, small = false): Promise<Face[]> {
  const m = await load();
  if (!m || !pic.width || !pic.height) return [];
  try {
    const whole = { x: area.x * pic.width, y: area.y * pic.height, w: area.w * pic.width, h: area.h * pic.height };
    const found = await detectIn(m, pic, whole);
    // `small`: the quarters are searched as well even when a face turned up (a big face in the game, a small webcam).
    if ((small || !found.length) && whole.w >= 480 && whole.h >= 360) {
      for (const [fx, fy] of [[0, 0], [0.4, 0], [0, 0.4], [0.4, 0.4]]) found.push(...(await detectIn(m, pic, { x: whole.x + fx * whole.w, y: whole.y + fy * whole.h, w: whole.w * 0.6, h: whole.h * 0.6 })));
    }
    // One box a face: the surest first, and anything that mostly covers a kept one is dropped.
    found.sort((a, b) => b.score - a.score);
    const kept: Face[] = [];
    for (const f of found) if (!kept.some((q) => iou(q, f) > 0.3)) kept.push(f);
    return kept.sort((a, b) => b.w * b.h - a.w * a.h);
  } catch (e) {
    console.warn('face finder: failed on a picture', e);
    return [];
  }
}

/**
 * The streamer among the faces of several moments of one video: a webcam sits still on the stream while faces in
 * the game come and go, so it is the face that turns up in the same place in the most moments (and, between equals,
 * the one that moves least). Null when no face is in the same place twice.
 */
export function steadyFace(moments: Face[][]): Face | null {
  const groups: Face[][] = [];
  moments.forEach((faces, i) => {
    for (const f of faces) {
      const g = groups.find((q) => {
        const o = q[0];
        const near = Math.hypot(f.x + f.w / 2 - (o.x + o.w / 2), f.y + f.h / 2 - (o.y + o.h / 2)) < Math.max(o.w, o.h) * 0.6;
        return near && f.h / o.h > 0.6 && f.h / o.h < 1.7 && !q.some((x) => (x as Face & { at?: number }).at === i);
      });
      const tagged = Object.assign({}, f, { at: i });
      if (g) g.push(tagged);
      else groups.push([tagged]);
    }
  });
  const spread = (g: Face[]): number => {
    const xs = g.map((f) => f.x + f.w / 2);
    const ys = g.map((f) => f.y + f.h / 2);
    return Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys);
  };
  const best = groups.filter((g) => g.length >= 2).sort((a, b) => b.length - a.length || spread(a) - spread(b))[0];
  if (!best) return null;
  const mean = (k: 'x' | 'y' | 'w' | 'h'): number => best.reduce((s, f) => s + f[k], 0) / best.length;
  return { x: mean('x'), y: mean('y'), w: mean('w'), h: mean('h'), score: Math.max(...best.map((f) => f.score)) };
}
