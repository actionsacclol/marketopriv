import fs from 'node:fs';
import * as notices from './notices';

// A full disk used to show up as a failed save with a half-written video. Before a tool that writes video or
// pictures, the hub looks at the free space of the folder they go into: with almost none left the tool is not
// started (a safety stop, not a limit on use), and with little left the user is told on Home.

/** Under this, a tool that writes video is not started. */
const STOP_BYTES = 300 * 1024 * 1024;
/** Under this, the user is told. */
const LOW_BYTES = 2 * 1024 * 1024 * 1024;

/** Tools that write video, sound or many pictures. */
const WRITERS = new Set(['render_reel', 'render_slides', 'render_cover', 'render_image', 'render_thumbnail', 'render_kip', 'save_clip', 'auto_clip', 'record_screen', 'narrate_long_video', 'save_images', 'save_archive', 'make_hook_variants']);

let last: { at: number; dir: string; free: number | null } = { at: 0, dir: '', free: null };

/** Free bytes on the disk that holds this folder (null when it cannot be read: then nothing is held back). */
async function freeOn(dir: string): Promise<number | null> {
  if (last.dir === dir && Date.now() - last.at < 20_000) return last.free;
  let free: number | null = null;
  try {
    // The folder may not exist yet (nothing rendered so far): its nearest parent that does is on the same disk.
    let d = dir;
    for (let i = 0; i < 6 && !fs.existsSync(d); i++) d = d.replace(/[\\/][^\\/]*$/, '') || d;
    const s = await fs.promises.statfs(d);
    free = Number(s.bavail) * Number(s.bsize);
    if (!Number.isFinite(free)) free = null;
  } catch {
    free = null;
  }
  last = { at: Date.now(), dir, free };
  return free;
}

const gb = (n: number): string => (n >= 1024 * 1024 * 1024 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.round(n / 1024 ** 2)} MB`);

/** Tell the user on Home when the disk is nearly full; take the notice away once it is not. */
export async function look(dir: string): Promise<void> {
  if (!dir) return;
  const free = await freeOn(dir);
  if (free === null) return;
  if (free < LOW_BYTES) notices.add({ id: 'disk-low', level: free < STOP_BYTES ? 'error' : 'warn', text: `The disk your videos are saved on has ${free < STOP_BYTES ? 'almost no room' : 'little room'} left.`, fix: `Free some space: old videos in ${dir}, and the Recycle Bin (deleted files stay there until it is emptied).`, page: 'library' });
  else notices.clear('disk-low');
}

/** Why this tool is not started for lack of disk space (null = go ahead). */
export async function stopFor(tool: string, dir: string): Promise<string | null> {
  if (!WRITERS.has(tool) || !dir) return null;
  const free = await freeOn(dir);
  if (free === null) return null;
  void look(dir);
  if (free >= STOP_BYTES) return null;
  return `Not started: the disk with Marketo's video folder (${dir}) has only ${gb(free)} free, and a video written now would be cut off half-way. Nothing was made. Tell the user to free some space there (old videos, the Recycle Bin), then try again. Do not retry before they have.`;
}
