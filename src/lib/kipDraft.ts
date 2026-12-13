import { useSyncExternalStore } from 'react';

// What the user is typing to Kip (or the built-in chat), kept while they look at another page and across a restart.
// The Kip page and the floating Kip panel share one draft, so both always show the same text.

const subs = new Map<string, Set<() => void>>();
const drafts = new Map<string, string>();

const read = (key: string): string => {
  if (!drafts.has(key)) {
    let v = '';
    try {
      v = localStorage.getItem(key) ?? '';
    } catch {
      /* storage off */
    }
    drafts.set(key, v);
  }
  return drafts.get(key)!;
};

export function setDraft(key: string, text: string): void {
  drafts.set(key, text);
  try {
    if (text) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
  } catch {
    /* storage off: it still lives for this session */
  }
  for (const fn of subs.get(key) ?? []) fn();
}

export function useDraft(key: string): [string, (text: string) => void] {
  const text = useSyncExternalStore(
    (fn) => {
      let set = subs.get(key);
      if (!set) subs.set(key, (set = new Set()));
      set.add(fn);
      return () => void set.delete(fn);
    },
    () => read(key),
  );
  return [text, (t: string) => setDraft(key, t)];
}

export const useKipDraft = (): [string, (text: string) => void] => useDraft('kip-draft');
