import fs from 'node:fs';
import path from 'node:path';
import type { HubNotice, PageId } from '../shared/types';

// Problems the hub noticed by itself, told to the user on Home (and as a desktop pop-up when the hub is not in
// front): a scheduled run that died, the hub window crashing, a platform page the hub no longer recognises, a disk
// about to fill up. Before this a problem lived only in marketo.log, which no user reads.
//
// One notice per id: the same problem seen again updates its line and time instead of stacking up. Kept in a small
// file next to the database so a notice from last night is still there in the morning.

interface Deps {
  /** The folder the profile's data is in. */
  dir: string;
  log(level: 'info' | 'warn' | 'error', message: string): void;
  onChange(list: HubNotice[]): void;
  /** Show a desktop pop-up (only when the hub window is not the one in front). */
  popup(title: string, body: string): void;
}

const MAX = 12;
/** A notice nobody dismissed goes by itself after this long. */
const KEEP_MS = 3 * 86_400_000;
let deps: Deps | null = null;
let list: HubNotice[] = [];
/** Notices the user dismissed (id -> its text): the same thing is not said again while it still holds. */
let dismissed: Record<string, string> = {};

const file = (): string => path.join(deps!.dir, 'notices.json');

function save(): void {
  if (!deps) return;
  try {
    fs.writeFileSync(file(), JSON.stringify({ list, dismissed }, null, 1));
  } catch {
    /* a notice that cannot be saved is still shown */
  }
  deps.onChange(all());
}

export function init(d: Deps): void {
  deps = d;
  try {
    const raw = JSON.parse(fs.readFileSync(file(), 'utf8')) as { list?: HubNotice[]; dismissed?: Record<string, string> };
    if (Array.isArray(raw.list)) list = raw.list.filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string');
    if (raw.dismissed && typeof raw.dismissed === 'object') dismissed = raw.dismissed;
  } catch {
    list = [];
  }
}

/** The notices to show, newest first. */
export function all(): HubNotice[] {
  const now = Date.now();
  list = list.filter((n) => now - (Date.parse(n.at) || 0) < KEEP_MS);
  return [...list].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}

export interface NoticeInput {
  /** Stable name of the problem ("run-died", "x-page", "window-crash"): seen again, it replaces the earlier one. */
  id: string;
  level?: 'warn' | 'error';
  /** What happened, in a plain sentence the user can act on. */
  text: string;
  /** What to do about it, if there is something. */
  fix?: string;
  /** The page of the hub where it is fixed. */
  page?: PageId;
  /** No desktop pop-up for this one. */
  quiet?: boolean;
}

/** Tell the user about a problem. */
export function add(n: NoticeInput): void {
  if (!deps) return;
  const had = list.find((x) => x.id === n.id);
  // The same thing said again (a check that runs every few minutes): nothing new to tell.
  if (had && had.text === n.text.trim() && (had.fix ?? '') === (n.fix?.trim() ?? '')) return;
  if (dismissed[n.id] === n.text.trim()) return;
  delete dismissed[n.id];
  const next: HubNotice = { id: n.id, level: n.level ?? 'warn', text: n.text.trim(), fix: n.fix?.trim() || undefined, page: n.page, at: new Date().toISOString(), times: (had?.times ?? 0) + 1 };
  list = [next, ...list.filter((x) => x.id !== n.id)].slice(0, MAX);
  deps.log('warn', `[notice] ${next.text}${next.fix ? ` ${next.fix}` : ''}`);
  save();
  // The same problem again within the hour does not pop up twice.
  if (!n.quiet && (!had || Date.now() - (Date.parse(had.at) || 0) > 3600_000)) deps.popup('Krypt Marketo', `${next.text}${next.fix ? ` ${next.fix}` : ''}`.slice(0, 220));
}

/** The hub saw the problem is over. */
export function clear(id: string): void {
  const told = id in dismissed;
  delete dismissed[id];
  if (!list.some((x) => x.id === id)) {
    if (told) save();
    return;
  }
  list = list.filter((x) => x.id !== id);
  save();
}

/** The user read it and closed it: it stays away unless something new happens. */
export function dismiss(id: string): void {
  const n = list.find((x) => x.id === id);
  if (!n) return;
  dismissed[id] = n.text;
  list = list.filter((x) => x.id !== id);
  save();
}
