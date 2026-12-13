// ── An account's regulars: recurring characters ─────────────────────────────
// A channel people come back to has faces they know: the same conductor, the same chemist, the same rival kid, in
// story after story. Each account keeps a few named regulars; when a town or 2.5D story names one in its rows, the
// hub writes that person's look into the cast itself, so they look exactly the same in every video.

export interface Regular {
  /** What the rows call them: lower case, one word. */
  name: string;
  /** A cast look (town / 2.5D grammar): skin=...;shirt=#..;hair=short:#..;item=labcoat+glasses */
  look: string;
  /** Who they are in a few words: their job, their one trait ("the conductor who is never late"). */
  about: string;
}

/** The presets whose casts are written in the town look grammar. */
export const REGULAR_PRESETS = ['town', 'flat'];
export const REGULARS_MAX = 5;
const RESERVED = ['me', 'crowd', 'it', 'all'];

export const regularNameProblem = (name: string): string =>
  !/^[a-z][a-z0-9_]{0,23}$/.test(name) ? `"${name}" is not a cast name (lower case, one word, letters and digits).` : RESERVED.includes(name) ? `"${name}" is taken by the rows (${RESERVED.join(', ')}).` : '';

const key = (v: unknown): string => String(v ?? '').trim().replace(/^@/, '').toLowerCase();

/** The account a reel belongs to: its cast_seed (the rules set it to the handle), else the active account. */
export function regularsFor(all: Record<string, Regular[]> | undefined, castSeed: unknown, active: string | undefined): { handle: string; list: Regular[] } | null {
  if (!all) return null;
  const seed = key(castSeed);
  const hit = Object.entries(all).find(([h]) => key(h) === seed) ?? (seed ? undefined : Object.entries(all).find(([h]) => key(h) === key(active)));
  return hit && hit[1].length ? { handle: hit[0], list: hit[1] } : null;
}

/** The names a story's rows put on screen (the who-does-what column). */
export function namesInRows(beats: string): Set<string> {
  const out = new Set<string>();
  for (const line of String(beats ?? '').split('\n')) {
    const who = line.split('|')[2] ?? '';
    for (const part of who.split(/[,/]+/)) {
      const name = part.trim().split(':')[0].trim().toLowerCase();
      if (name) out.add(name);
    }
  }
  return out;
}

/** The cast with every regular the rows name drawn the way the account keeps them. */
export function castWithRegulars(cast: string, beats: string, list: Regular[]): string {
  const named = namesInRows(beats);
  const lines = String(cast ?? '').split('\n');
  for (const r of list) {
    if (!named.has(r.name)) continue;
    const line = `${r.name} | ${r.look.trim()}`;
    const at = lines.findIndex((l) => (l.split('|')[0] ?? '').trim().toLowerCase() === r.name);
    if (at >= 0) lines[at] = line;
    else lines.push(line);
  }
  return lines.filter((l, i) => l.trim() || i === 0).join('\n').replace(/^\n+/, '');
}

/** One line for the AI. */
export function regularsText(handle: string, list: Regular[]): string {
  return `${handle.startsWith('@') ? handle : `@${handle}`}: ${list.map((r) => `${r.name} (${r.about.trim() || 'no note'})`).join(', ')}`;
}
