// Collects the English text the hub's pages show, for translation: node scripts/i18n/extract.mjs
// Writes scripts/i18n/source.json ({ strings, patterns }) and, for translators, scripts/i18n/todo-<lang>.json with only
// what src/i18n/locales/<lang>.json does not have yet.
//
// What counts: JSX text, text attributes (placeholder, title, label...), capitalised string literals inside JSX
// expressions, toast texts, display properties of objects in src/ (label, title, about...), and the page text kept in
// shared/ (scripts/i18n/shared-strings.ts). Template strings become patterns with {0}, {1}... in place of the values.
// Not: src/render (text drawn into videos) and anything the AI reads.

import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const SKIP_DIRS = new Set(['render', 'i18n']);
const TEXT_ATTRS = new Set(['placeholder', 'title', 'label', 'subtitle', 'description', 'aria-label', 'hint', 'alt', 'help', 'tooltip', 'emptyText', 'confirmText', 'text', 'tip', 'note', 'heading', 'caption', 'sub', 'detail', 'desc', 'about']);
const NON_TEXT_ATTRS = new Set(['className', 'style', 'key', 'href', 'src', 'type', 'id', 'to', 'value', 'name', 'variant', 'color', 'size', 'icon', 'tone', 'kind', 'mode', 'site', 'page', 'target', 'rel', 'role', 'accept', 'autoComplete', 'inputMode', 'pattern', 'defaultValue']);
const SRC_PROPS = new Set(['label', 'title', 'subtitle', 'about', 'hint', 'help', 'description', 'desc', 'tagline', 'pitch', 'button', 'warning', 'placeholder', 'note', 'text', 'summary', 'tip', 'empty', 'name', 'heading', 'detail', 'sub', 'caption', 'body', 'why', 'blurb', 'short']);
const SHARED_PROPS = new Set(['label', 'title', 'hint', 'help', 'about', 'desc', 'description', 'button', 'warning', 'tagline', 'pitch', 'short', 'blurb']);

const strings = new Map(); // text -> { files:Set, fragment:boolean }
const patterns = new Map();
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rarr: '→', larr: '←', middot: '·', hellip: '…', mdash: '—', ndash: '–', times: '×', copy: '©' };
// JSX turns entities into characters: the page gets "don't" for don&apos;t.
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e] ?? m));
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const prose = (s) => /[A-Za-z]{2}/.test(s) && !/^[a-z0-9_.:/-]+$/.test(s) && !/^(https?:|\/|#[0-9a-f]{3,6}$|rgba?\()/i.test(s);
const looksLikeClasses = (s) => /^[a-z0-9:[\]/.!_-]+( [a-z0-9:[\]/.!_-]+)+$/.test(s) && /-/.test(s);
function add(raw, file, fragment = false) {
  const s = norm(raw);
  // "s each": the end of an English plural next to a value, not text of its own.
  if (!s || !prose(s) || looksLikeClasses(s) || /^(s|es|ies)\b/.test(s)) return;
  const e = strings.get(s) ?? { files: new Set(), fragment: false };
  e.files.add(file);
  e.fragment ||= fragment;
  strings.set(s, e);
}
function addTemplate(node, file) {
  let text = node.head.text;
  node.templateSpans.forEach((sp, i) => (text += `{${i}}` + sp.literal.text));
  const s = norm(text);
  const letters = s.replace(/\{\d+\}/g, '').replace(/[^A-Za-z]/g, '');
  if (letters.length < 4 || looksLikeClasses(s.replace(/\{\d+\}/g, 'x'))) return;
  const e = patterns.get(s) ?? { files: new Set() };
  e.files.add(file);
  patterns.set(s, e);
}
const isToast = (n) => ts.isCallExpression(n) && /(^|\.)(toast|notify|showToast|flash)$/.test(n.expression.getText());

function walk(dir, out, exts) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) {
      if (!SKIP_DIRS.has(f)) walk(p, out, exts);
    } else if (exts.test(f)) out.push(p);
  }
  return out;
}

function isQuiet(n) {
  const p = n.parent;
  if (ts.isBinaryExpression(p) && /^(===|!==|==|!=)$/.test(p.operatorToken.getText())) return true;
  if (ts.isCaseClause(p) || ts.isPropertyAssignment(p) && p.name === n || ts.isElementAccessExpression(p) || ts.isLiteralTypeNode(p)) return true;
  if (ts.isCallExpression(p) && /(console\.|log|warn|error|includes|startsWith|endsWith|getItem|setItem|querySelector|invoke|on|send|emit|test|match|split|replace|indexOf|Error)$/.test(p.expression.getText())) return true;
  if (ts.isNewExpression(p)) return true;
  return false;
}
function attrName(n) {
  for (let p = n.parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) return p.name.getText();
    if (ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p) || ts.isJsxFragment(p)) return null;
  }
  return null;
}
const inJsx = (n) => {
  for (let p = n.parent; p; p = p.parent) if (ts.isJsxExpression(p)) return true;
  return false;
};

for (const file of walk(path.join(root, 'src'), [], /\.(tsx|ts)$/)) {
  const rel = path.relative(root, file).replace(/\\/g, '/');
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isJsxText(n)) {
      const kids = n.parent && 'children' in n.parent ? n.parent.children : [];
      add(decode(n.text), rel, kids.some((k) => ts.isJsxExpression(k)));
    } else if (ts.isJsxAttribute(n) && n.initializer && TEXT_ATTRS.has(n.name.getText()) && ts.isStringLiteral(n.initializer)) add(decode(n.initializer.text), rel);
    else if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && !ts.isImportDeclaration(n.parent) && !ts.isExportDeclaration(n.parent)) {
      const a = attrName(n);
      const parentProp = ts.isPropertyAssignment(n.parent) && n.parent.initializer === n ? n.parent.name.getText().replace(/['"]/g, '') : null;
      if (isToast(n.parent)) add(n.text, rel);
      else if (a && TEXT_ATTRS.has(a)) add(n.text, rel);
      else if (inJsx(n) && !(a && NON_TEXT_ATTRS.has(a)) && (/^[A-Z][\s\S]*[a-z]/.test(n.text) || /^[a-z]+(?: [a-z0-9'’.,·:-]+)+$/i.test(n.text.trim()) || /^(likes|follows|saves|posts|comments|replies|followers|following|views|today|tomorrow|yesterday|now|day|days|min|on|off)$/.test(n.text.trim()))) add(n.text, rel);
      else if (parentProp && SRC_PROPS.has(parentProp) && /^[A-Z0-9][\s\S]*[a-z]/.test(n.text)) add(n.text, rel);
      // Any other capitalised text in page code (a greeting a function returns, a label picked by a ternary), but not
      // logs, comparisons, object keys, switch cases or arguments of non-text calls.
      else if (/^[A-Z][a-z'’]*(?:[ ,.:!?'’-]+[A-Za-z0-9'’.,:!?()-]+)*[.!?:]?$/.test(n.text.trim()) && /[a-z]/.test(n.text) && !isQuiet(n)) add(n.text, rel);
    } else if (ts.isTemplateExpression(n)) {
      const a = attrName(n);
      const parentProp = ts.isPropertyAssignment(n.parent) ? n.parent.name.getText() : null;
      if (isToast(n.parent) || (inJsx(n) && !(a && NON_TEXT_ATTRS.has(a))) || (a && TEXT_ATTRS.has(a)) || (parentProp && SRC_PROPS.has(parentProp))) addTemplate(n, rel);
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
}

// Display properties in shared/ (labels and the like; never long AI text).
for (const file of walk(path.join(root, 'shared'), [], /\.ts$/)) {
  const rel = path.relative(root, file).replace(/\\/g, '/');
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.initializer) || ts.isNoSubstitutionTemplateLiteral(n.initializer)) && SHARED_PROPS.has(n.name.getText().replace(/['"]/g, '')) && n.initializer.text.length < 400 && /^[A-Z0-9][\s\S]*[a-z]/.test(n.initializer.text))
      add(n.initializer.text, rel);
    ts.forEachChild(n, visit);
  };
  visit(src);
}

// The page text kept in shared/ (styles, presets, formats, warm-up, resources).
const tmp = path.join(root, 'node_modules', '.cache', 'i18n-shared.cjs');
fs.mkdirSync(path.dirname(tmp), { recursive: true });
execFileSync(process.execPath, [path.join(root, 'node_modules', 'esbuild', 'bin', 'esbuild'), path.join(here, 'shared-strings.ts'), '--bundle', '--platform=node', '--format=cjs', `--outfile=${tmp}`, '--log-level=error', '--alias:electron=' + path.join(here, 'electron-stub.cjs')], { stdio: 'inherit' });
const require = createRequire(import.meta.url);
for (const s of require(tmp).sharedStrings()) add(s, 'shared');

const out = {
  strings: [...strings.keys()].sort(),
  patterns: [...patterns.keys()].sort(),
};
fs.writeFileSync(path.join(here, 'source.json'), JSON.stringify(out, null, 1));
const words = (xs) => xs.reduce((n, s) => n + s.split(' ').length, 0);
console.log(`${out.strings.length} strings, ${out.patterns.length} patterns, about ${words(out.strings) + words(out.patterns)} words`);

// What each language still needs, with a hint for fragments (text next to a value on the page).
for (const lang of (process.argv[2] ?? '').split(',').filter(Boolean)) {
  const file = path.join(root, 'src', 'i18n', 'locales', `${lang}.json`);
  const have = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const todo = [];
  for (const s of out.strings) if (!have.strings?.[s]) todo.push({ en: s, ...(strings.get(s).fragment ? { note: 'fragment: shown next to a value on the page' } : {}) });
  for (const s of out.patterns) if (!have.patterns?.[s]) todo.push({ en: s, note: 'pattern: keep every {0}, {1}... (values filled in by the app)' });
  fs.writeFileSync(path.join(here, `todo-${lang}.json`), JSON.stringify(todo, null, 1));
  console.log(`${lang}: ${todo.length} to translate`);
}
