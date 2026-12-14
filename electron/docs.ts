// Documents and pictures the user gives the hub: dropped in Kip's chat, in the
// style maker (Styles > Create new style), or handed over by an AI
// (add_document). The hub keeps its own copy in <userData>/docs/<id>/ and the
// text read out of it in text.txt next to it, so any AI can read it with
// get_document, also one that cannot open files itself.
//
// Read here: plain text, Markdown, CSV/TSV, JSON, subtitles (SRT/VTT), web
// pages, Word (.docx) and PowerPoint (.pptx). A PDF's text is read in the
// window with pdf.js and handed over (DocInput.text). Pictures are kept as they
// are: get_document shows them to the AI.

import fs from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import type { DocInput, HubDoc } from '../shared/types';
import * as store from './store';

export const MAX_DOC_BYTES = 50 * 1024 * 1024;
/** More than this is cut: a whole book is not a style guide. */
export const MAX_TEXT_CHARS = 400_000;

const KINDS: Array<[RegExp, HubDoc['kind']]> = [
  [/\.pdf$/i, 'pdf'],
  [/\.(docx|pptx)$/i, 'word'],
  [/\.(txt|md|markdown|text|log|rtf)$/i, 'text'],
  [/\.(srt|vtt|sbv)$/i, 'subtitles'],
  [/\.(csv|tsv|json)$/i, 'sheet'],
  [/\.(html?|xml)$/i, 'web'],
  [/\.(png|jpe?g|webp|gif)$/i, 'image'],
];

export const DOC_EXTENSIONS = ['pdf', 'docx', 'pptx', 'txt', 'md', 'markdown', 'rtf', 'srt', 'vtt', 'sbv', 'csv', 'tsv', 'json', 'html', 'htm', 'png', 'jpg', 'jpeg', 'webp', 'gif'];

export const kindOf = (file: string): HubDoc['kind'] | null => KINDS.find(([re]) => re.test(file))?.[1] ?? null;

/** Why this file can't be a document (null = fine). */
export function problemWith(file: string): string | null {
  if (!file || !path.isAbsolute(file)) return 'Pass the full path of a file on this computer.';
  if (!kindOf(file)) return `Marketo cannot read that kind of file. It reads ${DOC_EXTENSIONS.join(', ')} (and videos as reference videos).`;
  let stat: fs.Stats;
  try {
    stat = fs.statSync(file);
  } catch {
    return `There is no file at ${file}.`;
  }
  if (!stat.isFile()) return `${file} is not a file.`;
  if (stat.size > MAX_DOC_BYTES) return `That file is ${(stat.size / 1e6).toFixed(0)} MB. Documents can be up to 50 MB.`;
  return null;
}

/** A PDF's bytes for pdf.js in the window. Only PDFs, only after the same checks as add. */
export function readPdf(file: string): Uint8Array {
  const bad = problemWith(file);
  if (bad) throw new Error(bad);
  if (kindOf(file) !== 'pdf') throw new Error('Only a PDF is read in the window.');
  return new Uint8Array(fs.readFileSync(file));
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

/** Lines cleaned up: no runs of blank lines or trailing spaces. */
const tidy = (s: string): string =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

function fromWord(bytes: Uint8Array, pptx: boolean): string {
  const files = unzipSync(bytes, { filter: (f) => (pptx ? /^ppt\/slides\/slide\d+\.xml$/.test(f.name) : f.name === 'word/document.xml') });
  const names = Object.keys(files).sort((a, b) => (parseInt(a.replace(/\D/g, ''), 10) || 0) - (parseInt(b.replace(/\D/g, ''), 10) || 0));
  if (!names.length) throw new Error(pptx ? 'That PowerPoint file has no slides Marketo can read.' : 'That Word file has no text Marketo can read (is it a .doc from old Word? Save it as .docx).');
  return names
    .map((n, i) => {
      const xml = strFromU8(files[n]);
      const body = xml
        .replace(/<w:tab\/>/g, '\t')
        .replace(/<w:br\/>|<a:br\/>/g, '\n')
        .replace(/<\/w:p>|<\/a:p>/g, '\n')
        .replace(/<[^>]+>/g, '');
      return (pptx ? `Slide ${i + 1}\n` : '') + decode(body);
    })
    .join('\n\n');
}

function fromSubtitles(raw: string): string {
  const out: string[] = [];
  let at = '';
  for (const line of raw.replace(/\r\n?/g, '\n').split('\n')) {
    const t = line.trim();
    const time = /^(\d+:)?(\d{1,2}):(\d{2})[.,]\d+\s*-->/.exec(t) ?? /^(\d+:)?(\d{1,2}):(\d{2})\.\d+,/.exec(t);
    if (time) {
      const h = time[1] ? parseInt(time[1], 10) : 0;
      at = `${h * 60 + parseInt(time[2], 10)}:${time[3]}`;
      continue;
    }
    if (!t || /^\d+$/.test(t) || /^WEBVTT/i.test(t) || /^(NOTE|STYLE|REGION)\b/.test(t)) continue;
    const words = decode(t.replace(/<[^>]+>/g, '')).trim();
    if (!words) continue;
    out.push(at ? `${at} ${words}` : words);
    at = '';
  }
  return out.join('\n');
}

function fromRtf(raw: string): string {
  return raw
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|\*)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '')
    .replace(/\\par[d]?\b/g, '\n')
    .replace(/\\'([0-9a-f]{2})/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/[{}]/g, '');
}

function fromWeb(raw: string): string {
  return decode(
    raw
      .replace(/<(script|style|noscript|svg|head)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  );
}

/** The text of a file Marketo reads in main (everything but a PDF and a picture). */
export function extract(file: string): string {
  const kind = kindOf(file);
  const bytes = new Uint8Array(fs.readFileSync(file));
  if (kind === 'word') return fromWord(bytes, /\.pptx$/i.test(file));
  const raw = Buffer.from(bytes).toString('utf8').replace(/^﻿/, '');
  if (kind === 'subtitles') return fromSubtitles(raw);
  if (kind === 'web') return fromWeb(raw);
  if (/\.rtf$/i.test(file)) return fromRtf(raw);
  return raw;
}

const dirOf = (userData: string, id: string): string => path.join(userData, 'docs', id);
const wordsIn = (s: string): number => (s.match(/\S+/g) ?? []).length;

export async function add(userData: string, input: DocInput): Promise<HubDoc> {
  const bad = problemWith(input.path);
  if (bad) throw new Error(bad);
  const kind = kindOf(input.path)!;
  let text: string | undefined;
  if (kind === 'pdf') {
    text = String(input.text ?? '');
    if (!text.trim()) throw new Error('No text could be read out of that PDF (it may be scanned pictures of pages). Copy the text into a .txt file, or paste it into the chat.');
  } else if (kind !== 'image') text = extract(input.path);
  if (text !== undefined) {
    text = tidy(text);
    if (text.length > MAX_TEXT_CHARS) text = `${text.slice(0, MAX_TEXT_CHARS)}\n\n[Cut here: the file goes on, but Marketo keeps the first ${MAX_TEXT_CHARS.toLocaleString('en-US')} characters.]`;
    if (!text.trim()) throw new Error('That file has no text in it.');
  }
  const id = store.newDocId();
  const dir = dirOf(userData, id);
  await fs.promises.mkdir(dir, { recursive: true });
  try {
    const file = path.join(dir, `file${path.extname(input.path).toLowerCase()}`);
    await fs.promises.copyFile(input.path, file);
    let textFile: string | undefined;
    if (text !== undefined) {
      textFile = path.join(dir, 'text.txt');
      await fs.promises.writeFile(textFile, text, 'utf8');
    }
    const name = (input.name?.trim() || path.basename(input.path)).slice(0, 80);
    const preview = text ? text.replace(/\s+/g, ' ').slice(0, 300) : undefined;
    return store.addDoc({ id, name, kind, file, textFile, preview, words: text ? wordsIn(text) : 0, source: input.path, addedAt: new Date().toISOString() });
  } catch (e) {
    await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
    throw e;
  }
}

/** Remove a document and the hub's copy of it (the user's original file is not touched). */
export async function remove(userData: string, id: string): Promise<void> {
  const x = store.deleteDoc(id);
  const dir = dirOf(userData, x.id);
  if (path.dirname(x.file) === dir) await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
}

/** The document's text from a character offset, at most `size` characters. */
export function textOf(x: HubDoc, from = 0, size = 12_000): { text: string; total: number; next: number | null } {
  if (!x.textFile) return { text: '', total: 0, next: null };
  let all = '';
  try {
    all = fs.readFileSync(x.textFile, 'utf8');
  } catch {
    throw new Error(`The text of "${x.name}" is missing on disk. Remove it and add the file again.`);
  }
  const start = Math.max(0, Math.min(all.length, Math.floor(from)));
  let end = Math.min(all.length, start + size);
  // End on a line break when one is near, so a line is not cut in two.
  if (end < all.length) {
    const nl = all.lastIndexOf('\n', end);
    if (nl > start + size * 0.6) end = nl + 1;
  }
  return { text: all.slice(start, end), total: all.length, next: end < all.length ? end : null };
}

export function readImage(x: HubDoc): { data: string; mimeType: string } | null {
  if (x.kind !== 'image') return null;
  const ext = path.extname(x.file).slice(1).toLowerCase();
  const mimeType = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/png';
  try {
    return { data: fs.readFileSync(x.file).toString('base64'), mimeType };
  } catch {
    return null;
  }
}

/** One line about a document, for lists and for Kip's attachment note. */
export function docLine(x: HubDoc): string {
  const what = x.kind === 'image' ? 'picture' : `${x.kind === 'word' ? 'Word/PowerPoint' : x.kind === 'pdf' ? 'PDF' : x.kind}, ${x.words.toLocaleString('en-US')} words`;
  return `${x.id} "${x.name}" (${what})${x.notes ? ` · ${x.notes.slice(0, 140)}` : ''}`;
}
