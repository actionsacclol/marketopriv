// Merges translated parts into src/i18n/locales/<lang>.json and checks them:
//   node scripts/i18n/merge.mjs <work dir> <lang>[,<lang>...]
// The work dir holds ids.json ([{ id, en }], as split for the translators) and <lang>/*.json ({ "<id>": "text" }).
// A translation that loses or adds a placeholder ({0}), comes back empty or is missing is reported and left out
// (the page then shows the English).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const [work, langs] = process.argv.slice(2);
if (!work || !langs) throw new Error('usage: merge.mjs <work dir> <lang>[,<lang>...]');
const ids = JSON.parse(fs.readFileSync(path.join(work, 'ids.json'), 'utf8'));
const source = JSON.parse(fs.readFileSync(path.join(here, 'source.json'), 'utf8'));
const isPattern = new Set(source.patterns);
const holes = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join(',');

for (const lang of langs.split(',')) {
  const dir = path.join(work, lang);
  const got = {};
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')) : []) {
    try {
      Object.assign(got, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
    } catch (e) {
      console.log(`${lang}: ${f} is not valid JSON (${e.message})`);
    }
  }
  const file = path.join(root, 'src', 'i18n', 'locales', `${lang}.json`);
  const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { strings: {}, patterns: {} };
  out.strings ??= {};
  out.patterns ??= {};
  const missing = [];
  const bad = [];
  for (const { id, en } of ids) {
    const t = got[id];
    if (typeof t !== 'string' || !t.trim()) {
      if (!(out.strings[en] || out.patterns[en])) missing.push(id);
      continue;
    }
    if (holes(t) !== holes(en)) {
      bad.push(`${id}: ${en.slice(0, 50)} -> ${t.slice(0, 50)}`);
      continue;
    }
    (isPattern.has(en) ? out.patterns : out.strings)[en] = t;
  }
  // Only what the pages still show.
  const keep = new Set([...source.strings, ...source.patterns]);
  for (const k of Object.keys(out.strings)) if (!keep.has(k)) delete out.strings[k];
  for (const k of Object.keys(out.patterns)) if (!keep.has(k)) delete out.patterns[k];
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
  const n = Object.keys(out.strings).length + Object.keys(out.patterns).length;
  console.log(`${lang}: ${n} of ${keep.size} translated; missing ${missing.length}${missing.length ? ` (ids ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? '...' : ''})` : ''}; placeholder mismatches ${bad.length}`);
  for (const b of bad.slice(0, 10)) console.log(`  ${b}`);
}
