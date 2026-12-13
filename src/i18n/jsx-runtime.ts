// React's JSX runtime with the page text translated on the way (vite.config.ts: jsxImportSource). Every element's
// string children and its text props (placeholder, title, label...) go through tr(); in English nothing changes.
// Code, inputs and anything marked data-notranslate are left as they are.

import * as R from 'react/jsx-runtime';
import { tr, translating } from './index';

const PROPS = ['placeholder', 'title', 'label', 'subtitle', 'description', 'aria-label', 'hint', 'alt', 'help', 'tooltip', 'emptyText', 'confirmText', 'tip', 'note', 'heading', 'caption', 'sub', 'detail', 'desc', 'about'];
const SKIP = new Set(['code', 'pre', 'kbd', 'samp', 'textarea', 'style', 'script']);

type Props = Record<string, unknown> | null | undefined;

export function translateProps(type: unknown, props: Props): Props {
  if (!translating() || !props || (typeof type === 'string' && SKIP.has(type)) || props['data-notranslate'] !== undefined) return props;
  let out = props;
  const set = (k: string, v: unknown): void => {
    if (out === props) out = { ...props };
    out[k] = v;
  };
  const c = props.children;
  if (typeof c === 'string') {
    const t = tr(c);
    if (t !== c) set('children', t);
  } else if (Array.isArray(c) && c.some((x) => typeof x === 'string')) {
    let changed = false;
    const n = c.map((x) => {
      if (typeof x !== 'string') return x;
      const t = tr(x);
      if (t !== x) changed = true;
      return t;
    });
    if (changed) set('children', n);
  }
  for (const k of PROPS) {
    const v = props[k];
    if (typeof v === 'string') {
      const t = tr(v);
      if (t !== v) set(k, t);
    }
  }
  return out;
}

export const Fragment = R.Fragment;
export function jsx(type: React.ElementType, props: Props, key?: React.Key): React.ReactElement {
  return R.jsx(type, translateProps(type, props), key);
}
export function jsxs(type: React.ElementType, props: Props, key?: React.Key): React.ReactElement {
  return R.jsxs(type, translateProps(type, props), key);
}
