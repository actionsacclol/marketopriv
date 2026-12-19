// Frees the 3D styles' graphics memory when they are not being used (2026-12-16: a hub left open for three days held
// 3.3 GB in its graphics process and 48 GB reserved, because every 3D style kept its own scene and WebGL context
// alive from its first render until the hub closed).
//
// Each 3D module registers how to drop its stage (onGpuIdle) and says when it draws (gpuUsed). Three minutes after
// the last draw, every stage is dropped: its renderer is disposed and its WebGL context given back, so the graphics
// process frees what it held. The next render builds the stage again, which takes a few seconds.

const IDLE_MS = 3 * 60_000;
const releases = new Map<string, () => void>();
let last = 0;
let timer: ReturnType<typeof setInterval> | null = null;

/** How this module drops its stage. Called once per module, at load. */
export function onGpuIdle(name: string, release: () => void): void {
  releases.set(name, release);
}

/** A 3D module drew a frame: keep the stages for another three minutes. */
export function gpuUsed(): void {
  last = Date.now();
  if (timer) return;
  timer = setInterval(() => {
    if (Date.now() - last < IDLE_MS) return;
    releaseGpu();
  }, 30_000);
}

/** Drop every 3D stage now (also used before the window is refreshed). */
export function releaseGpu(): void {
  if (timer) clearInterval(timer);
  timer = null;
  for (const [name, release] of releases)
    try {
      release();
    } catch (e) {
      console.warn(`[gpu] freeing ${name} failed: ${(e as Error).message}`);
    }
}

/** When a 3D module last drew (0 = not since the page loaded). */
export const gpuLastUsed = (): number => last;
