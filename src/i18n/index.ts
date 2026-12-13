/// <reference types="vite/client" />
// The pages in the user's language (Setup > Language). Pages are written in English; the JSX runtime
// (./jsx-runtime.ts) passes every piece of text a page shows through tr(), which looks it up in the chosen language's
// dictionary (src/i18n/locales/<code>.json, made by scripts/i18n). Text it does not know stays English. Patterns
// ("{0} likes today") cover text built from values.

import { languageOf } from '../../shared/languages';

interface Locale {
  strings: Record<string, string>;
  patterns?: Record<string, string>;
}
interface Pattern {
  /** The longest fixed piece, checked first (cheap). */
  lit: string;
  re: RegExp;
  out: string;
  /** Placeholders glued to the end of an English word ("profile{1}"): the English plural ending, "s" or nothing. */
  plural: Set<number>;
}

/** Languages where the English plural "s" a pattern adds still reads right; the others drop it. */
const S_PLURAL = new Set(['es', 'pt', 'fr']);
const CJK = new Set(['zh', 'ja']);
const KEY = 'marketo.language';
let code = 'en';
let dict: Map<string, string> | null = null;
let pats: Pattern[] = [];
const cache = new Map<string, string>();

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function compile(en: string, out: string): Pattern | null {
  const parts = en.split(/\{\d+\}/);
  const lit = parts.reduce((a, b) => (b.length > a.length ? b : a), '');
  if (lit.replace(/[^A-Za-z]/g, '').length < 3) return null;
  // Placeholders are numbered in the order they appear in the English text.
  const plural = new Set<number>();
  // Only after a countable noun ("3 reel{1}"); "Signed in{0}" adds other text, not a plural ending.
  for (const m of en.matchAll(/\b(?:channel|run|reel|file|profile|prox|action|account|learning|thing|time|post|video|day|hour|minute|second|clip|comment|like|follow|save|message|reply|repl|style|tool|window|tab|platform|campaign|page|step|item|part|picture|photo|slide|voice|key|rule|note|topic|idea|draft|row|line|server|group|keyword|link|tag|word|view|follower|session|task)\{(\d+)\}/g))
    // ...and only with a count before it in the text ("Liked a post{0}" is not one).
    if ((m.index ?? 0) > en.indexOf('{') && en.indexOf('{') >= 0) plural.add(Number(m[1]));
  // A plural slot may be empty (one of something), so it matches nothing too.
  let i = 0;
  const body = parts.map(esc).reduce((acc, p, k) => (k === 0 ? p : acc + (plural.has(i++) ? '([A-Za-z]{0,3})' : '([\\s\\S]+?)') + p), '');
  return { lit, re: new RegExp(`^${body}$`), out, plural };
}

/** The language the pages show (its code). */
export const language = (): string => code;
export const translating = (): boolean => dict !== null;

/** The saved language, before the first page draws: the copy kept in this window, then the app's own setting. */
export async function loadLanguage(): Promise<void> {
  let want = 'en';
  try {
    want = localStorage.getItem(KEY) || 'en';
  } catch {
    /* storage off: English until the app answers */
  }
  try {
    const saved = await window.marketo?.app?.getLanguage?.();
    if (saved) want = saved;
  } catch {
    /* an older main process: keep the local copy */
  }
  await useLanguage(want);
}

const locales = import.meta.glob<Locale>('./locales/*.json', { import: 'default' });

export async function useLanguage(next: string): Promise<void> {
  code = languageOf(next).code;
  cache.clear();
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* fine */
  }
  document.documentElement.lang = code;
  const load = locales[`./locales/${code}.json`];
  if (code === 'en' || !load) {
    dict = null;
    pats = [];
    return;
  }
  const l = await load();
  dict = new Map(Object.entries(l.strings ?? {}));
  pats = Object.entries(l.patterns ?? {})
    // "Make {0}", "Play {0}", "Typed{0}": one short word and then anything would rewrite free text such as a reel title
    // ("Make your PC faster"): those stay out (release audit). "{0} posts" and longer ones are kept.
    .filter(([en]) => !/^\s*[A-Za-z]{1,10}\s*\{\d+\}\s*$/.test(en))
    .map(([en, out]) => compile(en, out))
    .filter((p): p is Pattern => !!p)
    .sort((a, b) => b.lit.length - a.lit.length);
}

/** A pattern's translation with the values put in. An English plural ending becomes the language's own: none where
 *  nouns do not take an "s", and after a consonant the Spanish "es", Portuguese "is"/"ns"/"es", French "aux". */
function fillIn(p: Pattern, x: RegExpExecArray): string {
  let out = '';
  let last = 0;
  for (const m of p.out.matchAll(/\{(\d+)\}/g)) {
    out += p.out.slice(last, m.index);
    last = (m.index ?? 0) + m[0].length;
    const n = Number(m[1]);
    const v = x[n + 1] ?? '';
    if (!p.plural.has(n)) {
      out += v;
      continue;
    }
    // One of it ("" in English), or a language whose nouns take no "s": nothing.
    if (!v || !S_PLURAL.has(code)) continue;
    if (/[aeiouéáíóúâêôãõ]$/i.test(out)) out += 's';
    else if (code === 'es') out += 'es';
    else if (code === 'pt') out = /il$/i.test(out) ? `${out.slice(0, -1)}s` : /[aeou]l$/i.test(out) ? `${out.slice(0, -1)}is` : /m$/i.test(out) ? `${out.slice(0, -1)}ns` : `${out}es`;
    else if (code === 'fr') out = /al$/i.test(out) ? `${out.slice(0, -2)}aux` : `${out}s`;
    else out += v;
  }
  return out + p.out.slice(last);
}

/** A piece of page text in the chosen language (unchanged when there is no translation). */
export function tr(s: string): string {
  if (!dict) return s;
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  let out = s;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  const core = m ? m[2].replace(/\s+/g, ' ') : s;
  if (m && /[A-Za-z]{2}/.test(core)) {
    const d = dict.get(core);
    if (d !== undefined) out = m[1] + d + m[3];
    else if (/[.!?:…]$/.test(core) && dict.has(core.replace(/[.!?:…]+$/, ''))) {
      // "Good afternoon" + ".": the text without its end mark is known.
      const end = /[.!?:…]+$/.exec(core)![0];
      const t = dict.get(core.slice(0, -end.length))!;
      out = m[1] + t + (/[.!?:。！？：]$/.test(t) ? '' : CJK.has(code) ? end.replace(/\./g, '。').replace(/!/g, '！').replace(/\?/g, '？').replace(/:/g, '：') : end) + m[3];
    } else
      for (const p of pats) {
        if (!core.includes(p.lit)) continue;
        const x = p.re.exec(core);
        if (!x) continue;
        out = m[1] + fillIn(p, x) + m[3];
        break;
      }
  }
  if (cache.size > 8000) cache.clear();
  cache.set(s, out);
  return out;
}

const BCP47: Record<string, string> = { en: 'en-US', es: 'es', pt: 'pt-BR', fr: 'fr', de: 'de', ru: 'ru', tr: 'tr', zh: 'zh-CN', ja: 'ja' };
/** The locale for dates and numbers on the pages (toLocaleDateString(loc(), ...)). */
export const loc = (): string => BCP47[code] ?? 'en-US';
