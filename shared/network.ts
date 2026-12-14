import type { NetworkCounts, NetworkLog, Reel, Site } from './types';
import { BOOST_SITES } from './boost';
import { metricsOn } from './score';
import { linkOn } from './warmup';

// Krypt Network (More > Krypt Network, user 2026-12-12: "a sick visual panel of the boosting stats from the hashtag").
// What this install's accounts did on #kryptcc in Krypt Boost sessions, by day and platform, the creators they met
// there, and how big #kryptcc reads on each platform each time an account opens it. All of it is this install's own
// view: there is no Krypt server counting every install.

const DAY = 86_400_000;
export const NET_KEEP_DAYS = 120;
export const NET_MET_MAX = 600;
export const NET_READS_MAX = 400;
/** A tag page is read at most this often per platform. */
export const NET_READ_EVERY_MS = 3 * 3_600_000;

export const emptyCounts = (): NetworkCounts => ({ sessions: 0, watched: 0, likes: 0, comments: 0, follows: 0, saves: 0 });
export const emptyNetwork = (): NetworkLog => ({ days: {}, met: {}, reads: [] });

/** "12.3K" → 12300, "1,204" → 1204, "1.2M" → 1200000. */
export function countOf(s: string): number | null {
  const m = /^([\d.,\s]+)\s*([KkMmBb])?/.exec(s.trim());
  if (!m) return null;
  const raw = m[1].replace(/\s/g, '');
  const unit = (m[2] ?? '').toUpperCase();
  // "1,204" is a thousands separator; "1,2K" (some locales) a decimal one.
  const n = Number(unit ? raw.replace(',', '.') : raw.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * (unit === 'K' ? 1e3 : unit === 'M' ? 1e6 : unit === 'B' ? 1e9 : 1));
}

/** How big #kryptcc reads on its page: posts (or videos) and views, when the page shows them. */
export function tagSize(lines: string[]): { posts?: number; views?: number } {
  const out: { posts?: number; views?: number } = {};
  const NUM = String.raw`(\d[\d.,]*\s?[KkMmBb]?)`;
  for (const line of lines.slice(0, 80)) {
    const t = line.replace(/\s+/g, ' ');
    if (out.posts === undefined) {
      const m = new RegExp(`${NUM}\\s+(?:posts?|videos?|pins?)\\b`, 'i').exec(t);
      if (m) out.posts = countOf(m[1]) ?? undefined;
    }
    if (out.views === undefined) {
      const m = new RegExp(`${NUM}\\s+views?\\b`, 'i').exec(t);
      if (m) out.views = countOf(m[1]) ?? undefined;
    }
    if (out.posts !== undefined && out.views !== undefined) break;
  }
  return out;
}

const dayKey = (t: number): string => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export { dayKey as netDay };

export interface NetSummary {
  days: number;
  total: NetworkCounts;
  bySite: Partial<Record<Site, NetworkCounts>>;
  /** One entry a day, oldest first: actions given (likes + comments + follows + saves) per platform. */
  series: Array<{ day: string; bySite: Partial<Record<Site, number>>; total: number }>;
  met: number;
  metNew: number;
  /** Creators met, most met first. */
  people: Array<{ site: Site; handle: string; n: number; last: string }>;
  /**
   * The network tags on each platform, added up (the latest reading of each tag read there), with the total about a week
   * before; tags = how many of them have been read there, paused = the ones found restricted there.
   */
  tag: Partial<Record<Site, { posts?: number; views?: number; at: string; tags: number; paused: string[]; weekAgo?: { posts?: number; views?: number }; series: Array<{ at: string; v: number }> }>>;
  /** This install's own posts on the #kryptcc platforms in the window, with their latest numbers. */
  mine: { posts: number; views: number; likes: number; comments: number };
}

const given = (c: NetworkCounts): number => c.likes + c.comments + c.follows + c.saves;

/** The panel's numbers over the last `days` days. */
export function summary(log: NetworkLog | undefined, reels: Reel[], days = 30, now = Date.now()): NetSummary {
  const L = log ?? emptyNetwork();
  const total = emptyCounts();
  const bySite: NetSummary['bySite'] = {};
  const series: NetSummary['series'] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(now - i * DAY);
    const rec = L.days[day] ?? {};
    const row: NetSummary['series'][number] = { day, bySite: {}, total: 0 };
    for (const [site, c] of Object.entries(rec) as Array<[Site, NetworkCounts]>) {
      const acc = (bySite[site] ??= emptyCounts());
      for (const k of Object.keys(total) as Array<keyof NetworkCounts>) {
        acc[k] += c[k] ?? 0;
        total[k] += c[k] ?? 0;
      }
      row.bySite[site] = given(c);
      row.total += given(c);
    }
    series.push(row);
  }
  const people = Object.values(L.met)
    .filter((p) => now - Date.parse(p.last) <= days * DAY)
    .sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
  const metNew = Object.values(L.met).filter((p) => now - Date.parse(p.first) <= 7 * DAY).length;
  const tag: NetSummary['tag'] = {};
  for (const site of BOOST_SITES) {
    const paused = Object.entries(L.tags ?? {})
      .filter(([k, h]) => k.startsWith(`${site}|`) && h.state === 'restricted')
      .map(([k]) => k.slice(site.length + 1));
    // Each reading is of one tag: the platform's total at that moment is the latest reading of every tag read so far.
    const latest: Record<string, { posts?: number; views?: number }> = {};
    const reads: Array<{ at: string; posts?: number; views?: number }> = [];
    for (const r of L.reads.filter((x) => x.site === site).sort((a, b) => a.at.localeCompare(b.at))) {
      latest[r.tag ?? 'kryptcc'] = r;
      const vals = Object.values(latest);
      const sum = (k: 'posts' | 'views'): number | undefined => (vals.some((v) => v[k] !== undefined) ? vals.reduce((n, v) => n + (v[k] ?? 0), 0) : undefined);
      reads.push({ at: r.at, posts: sum('posts'), views: sum('views') });
    }
    const last = reads[reads.length - 1];
    if (!last) {
      if (paused.length) tag[site] = { at: '', tags: 0, paused, series: [] };
      continue;
    }
    const t = Date.parse(last.at);
    const week = [...reads].reverse().find((r) => t - Date.parse(r.at) >= 6 * DAY);
    const metric = (r: (typeof reads)[number]): number | undefined => r.posts ?? r.views;
    tag[site] = {
      posts: last.posts,
      views: last.views,
      at: last.at,
      tags: Object.keys(latest).length,
      paused,
      ...(week ? { weekAgo: { posts: week.posts, views: week.views } } : {}),
      series: reads.filter((r) => metric(r) !== undefined && now - Date.parse(r.at) <= days * DAY).map((r) => ({ at: r.at, v: metric(r)! })),
    };
  }
  const mine = { posts: 0, views: 0, likes: 0, comments: 0 };
  for (const r of reels) {
    for (const site of BOOST_SITES) {
      const at = Date.parse(linkOn(r, site)?.at ?? '');
      if (!(now - at <= days * DAY)) continue;
      mine.posts++;
      const m = metricsOn(r, site).sort((a, b) => b.at.localeCompare(a.at))[0];
      if (!m) continue;
      mine.views += m.views ?? 0;
      mine.likes += m.likes ?? 0;
      mine.comments += m.comments ?? 0;
    }
  }
  return { days, total, bySite, series, met: people.length, metNew, people, tag, mine };
}

export interface Received {
  /** Views, likes, comments, follows and saves your posts likely got from other Marketo accounts in the window. */
  views: number;
  likes: number;
  comments: number;
  follows: number;
  saves: number;
  /** Other Marketo creators seen there (the givers counted). */
  givers: number;
  /** 'tag' = from the tag's growth and your share of its new posts; 'mirror' = no growth reading yet: about what you gave, per post of yours. */
  basis: 'tag' | 'mirror' | 'none';
}

/**
 * An estimate of what your posts got back from the network on one platform, with no Krypt server to count it: every
 * other Marketo creator met there is taken to boost at the rate of an average account of yours (from what your
 * accounts gave), that flow is spread over the tag's new posts in the window (from how fast #kryptcc grew there), and
 * your posts get their share of it. With no growth reading yet it falls back to the mirror: in a network where
 * everyone boosts alike, each account gets back about what it gives.
 */
/** The share of Marketo accounts taken to be boosting at any time (user, 2026-12-12: "lets assume like 70% of every account"). */
export const NET_ACTIVE = 0.7;

export function receivedOn(s: NetSummary, site: Site, accounts: number, yourPosts: number): Received {
  const g = s.bySite[site];
  const none: Received = { views: 0, likes: 0, comments: 0, follows: 0, saves: 0, givers: 0, basis: 'none' };
  if (!g || !yourPosts) return none;
  const givers = s.people.filter((p) => p.site === site).length;
  const k = Math.max(1, accounts);
  const t = s.tag[site];
  const pts = t?.series ?? [];
  let share: number | null = null;
  if (pts.length >= 2 && givers > 0) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    const spanDays = (Date.parse(last.at) - Date.parse(first.at)) / DAY;
    const growth = last.v - first.v;
    if (spanDays >= 2 && growth > 0 && t?.posts !== undefined) {
      const newPosts = (growth / spanDays) * s.days;
      // Others' flow (givers x an average account of yours) x your share of the tag's new posts.
      share = (givers / k) * Math.min(1, yourPosts / Math.max(newPosts, yourPosts));
    }
  }
  const basis: Received['basis'] = share === null ? 'mirror' : 'tag';
  const f = (share ?? 1) * NET_ACTIVE;
  const r = (n: number): number => Math.round(n * f);
  return { views: r(g.watched), likes: r(g.likes), comments: r(g.comments), follows: r(g.follows), saves: r(g.saves), givers, basis };
}

/** Your posts in the window on a platform that carries #kryptcc. */
export function postsOnTag(reels: Reel[], site: Site, days: number, now = Date.now()): number {
  return reels.filter((r) => now - Date.parse(linkOn(r, site)?.at ?? '') <= days * DAY).length;
}
