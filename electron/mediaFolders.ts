import { nativeImage, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store';

// The user's own media for the meme styles, in the output folder:
//   Backgrounds/  videos to play behind narrated (Reddit / greentext) reels
//   Memes/        meme templates, reaction pictures and short clips for meme reels
//   Campaigns/    one sub-folder per Content Rewards campaign: its logo, footage and other reference files
// The user fills them (Styles page > Open folder); the AI lists them with list_media.

//   Images/       pictures for photo slideshows: saved from a Pinterest search (find_images) or dropped in by the user
//   Footage/      public-domain films saved from the Internet Archive (save_archive) or the user's own b-roll
//   Music/        public-domain records saved from the Internet Archive, or the user's own music files
export type MediaKind = 'backgrounds' | 'memes' | 'campaigns' | 'images' | 'footage' | 'music';
const FOLDER: Record<MediaKind, string> = { backgrounds: 'Backgrounds', memes: 'Memes', campaigns: 'Campaigns', images: 'Images', footage: 'Footage', music: 'Music' };
const VIDEO = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v']);
const IMAGE = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp']);
const AUDIO = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.flac', '.aac']);
const MAX = 400;

export interface MediaFile {
  path: string;
  name: string;
  type: 'video' | 'image' | 'audio';
  mb: number;
}

/** The folder (made when missing). */
export function folder(kind: MediaKind): string {
  const d = path.join(store.get().settings.outputDir, FOLDER[kind]);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** A campaign's own folder under Campaigns/ (made when missing). */
export function campaignFolder(title: string): string {
  const name = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Campaign';
  const d = path.join(folder('campaigns'), name);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** Music/Phonk: the songs mindsets reels play (made when missing, also at every start so new users see it). */
export function songFolder(): string {
  const d = path.join(folder('music'), 'Phonk');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** The songs in Music/Phonk, newest first, with how many reels use each. */
export function songs(): Array<{ name: string; mb: number; uses: number }> {
  songFolder();
  const used = new Map<string, number>();
  for (const r of store.get().reels) {
    const m = String(r.fields.music ?? '');
    if (m) used.set(m, (used.get(m) ?? 0) + 1);
  }
  return list('music', 'phonk').map((s) => ({ name: path.basename(s.path), mb: s.mb, uses: used.get(s.path) ?? 0 }));
}

export async function open(kind: MediaKind | 'phonk', sub?: string): Promise<string> {
  const d = kind === 'phonk' ? songFolder() : sub ? campaignFolder(sub) : folder(kind);
  const err = await shell.openPath(d);
  if (err) throw new Error(err);
  return d;
}

/** Its files (and one level of sub-folders), newest first; query = words that must be in the name or sub-folder. */
export function list(kind: MediaKind, query = ''): MediaFile[] {
  const root = folder(kind);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const out: Array<MediaFile & { at: number }> = [];
  const walk = (dir: string, depth: number): void => {
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (out.length >= MAX) return;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < 2) walk(p, depth + 1);
        continue;
      }
      const ext = path.extname(e.name).toLowerCase();
      const type = VIDEO.has(ext) ? 'video' : IMAGE.has(ext) ? 'image' : AUDIO.has(ext) ? 'audio' : null;
      if (!type || ((kind === 'backgrounds' || kind === 'footage') && type !== 'video') || (kind === 'music') !== (type === 'audio')) continue;
      const rel = path.relative(root, p).toLowerCase();
      if (words.some((w) => !rel.includes(w))) continue;
      try {
        const st = fs.statSync(p);
        out.push({ path: p, name: path.relative(root, p), type, mb: Math.round((st.size / 1e6) * 10) / 10, at: st.mtimeMs });
      } catch {
        // gone meanwhile
      }
    }
  };
  walk(root, 0);
  return out.sort((a, b) => b.at - a.at).map(({ at: _at, ...f }) => f);
}

/** A small JPEG of a picture for the AI to look at (null when Electron can't read the format). */
export function thumb(p: string): { data: string; mimeType: string } | null {
  try {
    const img = nativeImage.createFromPath(p);
    if (img.isEmpty()) return null;
    const { width, height } = img.getSize();
    const r = width > height ? img.resize({ width: 360 }) : img.resize({ height: 360 });
    return { data: r.toJPEG(72).toString('base64'), mimeType: 'image/jpeg' };
  } catch {
    return null;
  }
}

/** A song for a reel from the Music folder (a file whose name or sub-folder has the word, e.g. Music/Phonk/...): the one
 *  the fewest reels use so far, a random one of those. null when there is none. */
export function pickSong(word: string): string | null {
  const songs = list('music', word);
  if (!songs.length) return null;
  const used = new Map<string, number>();
  for (const r of store.get().reels) {
    const m = String(r.fields.music ?? '');
    if (m) used.set(m, (used.get(m) ?? 0) + 1);
  }
  const least = Math.min(...songs.map((s) => used.get(s.path) ?? 0));
  const pool = songs.filter((s) => (used.get(s.path) ?? 0) === least);
  return pool[Math.floor(Math.random() * pool.length)].path;
}
