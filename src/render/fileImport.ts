import type { HubDoc, RefVideo } from '@shared/types';
import { addReferenceVideo } from './refAnalyze';

// Files the user hands the hub in Kip's chat or the style maker (Styles >
// Create new style): a video becomes a reference video (measured, pictured
// and transcribed on this computer), anything else a document whose text any
// AI can read (get_document). A PDF's text is read here with pdf.js; the rest
// in main (electron/docs.ts).

const VIDEO = /\.(mp4|m4v|mov|webm|mkv)$/i;
const DOC = /\.(pdf|docx|pptx|txt|md|markdown|rtf|srt|vtt|sbv|csv|tsv|json|html?|png|jpe?g|webp|gif)$/i;

export type Imported = { kind: 'video'; ref: RefVideo } | { kind: 'doc'; doc: HubDoc };

export const canImport = (path: string): boolean => VIDEO.test(path) || DOC.test(path);
export const isVideoFile = (path: string): boolean => VIDEO.test(path);
const baseName = (p: string): string => p.replace(/^.*[\\/]/, '');

/** A PDF's text, page by page, read with pdf.js (loaded only when a PDF comes in). */
async function pdfText(path: string, onProgress?: (ratio: number, phase: string) => void): Promise<string> {
  const r = await window.marketo.docs.read(path);
  if (!r.ok || !r.data) throw new Error(r.message ?? 'Could not open that PDF.');
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const task = pdfjs.getDocument({ data: r.data, disableFontFace: true });
  const pdf = await task.promise;
  try {
    const pages: string[] = [];
    const n = Math.min(pdf.numPages, 400);
    for (let i = 1; i <= n; i++) {
      onProgress?.(i / n, `reading page ${i} of ${n}`);
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      let line = '';
      const lines: string[] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = '';
        }
      }
      if (line) lines.push(line);
      pages.push(lines.join('\n'));
      page.cleanup();
    }
    return pages.join('\n\n');
  } finally {
    void pdf.cleanup();
    void task.destroy();
  }
}

/** Keep a document or picture: its text is read here (PDF) or in main (the rest). */
export async function addDocument(path: string, opts: { name?: string } = {}, onProgress?: (ratio: number, phase: string) => void): Promise<HubDoc> {
  if (!DOC.test(path)) throw new Error(`Marketo cannot read ${baseName(path)}: give it a PDF, Word, PowerPoint, text, subtitles, CSV or a picture.`);
  const text = /\.pdf$/i.test(path) ? await pdfText(path, onProgress) : undefined;
  const r = await window.marketo.docs.add({ path, name: opts.name, text });
  if (!r.ok || !r.data) throw new Error(r.message ?? `Could not keep ${baseName(path)}.`);
  return r.data;
}

/** One file from the chat or the style maker: a video as a reference video (with what is said in it), the rest as a document. */
export async function importFile(path: string, onProgress?: (ratio: number, phase: string) => void): Promise<Imported> {
  if (VIDEO.test(path)) return { kind: 'video', ref: await addReferenceVideo(path, { transcribe: true }, onProgress) };
  return { kind: 'doc', doc: await addDocument(path, {}, onProgress) };
}

/** How a kept file is named to Kip in the message it came with. */
export function attachmentLine(x: Imported): string {
  if (x.kind === 'video') {
    const r = x.ref;
    return `${r.id} (video "${r.name}", ${Math.round(r.profile.seconds)}s${r.transcript ? ', with what is said in it' : ', no speech found'}): get_reference_video to see it`;
  }
  const d = x.doc;
  return `${d.id} (${d.kind === 'image' ? 'picture' : `document, ${d.words.toLocaleString('en-US')} words`} "${d.name}"): get_document to read it`;
}
