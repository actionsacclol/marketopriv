// What people are looking at right now, for picking a topic: today's rising Google searches, the most-read Wikipedia
// pages of yesterday and the top of Hacker News (tech). Public pages only, read with a plain client name: nothing
// about the user or their accounts goes out. Kept in memory and read again every few hours.

export interface Trend {
  source: 'google' | 'wikipedia' | 'tech';
  title: string;
  /** Searches (Google), views (Wikipedia) or points (Hacker News). */
  size: string;
  /** A headline behind it, when the source gives one. */
  news?: string;
}

const UA = 'KryptMarketo/2 (trend reader)';
const FRESH_MS = 4 * 3600_000;
let cache: { at: number; geo: string; list: Trend[]; failed: string[] } | null = null;
let pending: Promise<void> | null = null;

async function fetchText(url: string, ms = 10_000): Promise<string> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: c.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(t);
  }
}

const unxml = (s: string): string =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();

const tag = (block: string, name: string): string => {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? unxml(m[1]) : '';
};

async function google(geo: string): Promise<Trend[]> {
  const xml = await fetchText(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`);
  const items = xml.split('<item>').slice(1);
  return items.slice(0, 20).map((it) => ({ source: 'google' as const, title: tag(it, 'title'), size: `${tag(it, 'ht:approx_traffic') || '?'} searches`, news: tag(it, 'ht:news_item_title') || undefined })).filter((t) => t.title);
}

// Pages that are always on top (or never a topic).
const WIKI_SKIP = /^(Main_Page|Special:|Wikipedia:|Portal:|File:|Help:|Template:|Category:|Talk:|User:|Deaths_in|List_of_|\.)|xhamster|xvideos|pornhub|onlyfans|\bxxx\b|^Sex|porn/i;
// Never a topic for these accounts: harm to real people, and politics (the rules say so too; leaving them out of the list
// keeps them out of the AI's head).
// Word lists wide enough for how headlines are written ("X dies at 78", "Gunman opens fire": release audit).
const GRIM = /\b(dies|died|dying|dead|death|deaths|killed?|killing|shot|shoot(?:ing|s|er)?(?! star)|gunm[ae]n|gunfire|opens fire|stabb\w*|murder\w*|crash(?:ed|es)?|war|wars|airstrikes?|bomb\w*|earthquake|flood\w*|wildfires?|hurricane|tornado|injur\w*|arrest\w*|charged|sentenced|convicted|trial|police|missing|abuse\w*|assault\w*|rape\w*|suicide|massacre|terror\w*|hostages?|kidnap\w*|funeral|obituar\w*|overdose|victims?)\b/i;
const POLITICS = /\b(elections?|election day|primary results|senate|congress|parliament|president|presidential|prime minister|minister|governor|mayor|democrats?|republicans?|gop|maga|labour|tory|tories|trump|biden|vance|harris|obama|netanyahu|putin|zelensky|starmer|mamdani|gaza|ukraine|russia|israel|iran|hamas|white house|kremlin|nato|eisenkot|impeach\w*|ballot|polls?)\b/i;
// Wikipedia's most-read list is mostly people who just died, by name only: a bare name (two to four capitalised words)
// is left out there, so a death never reaches the AI as a "trend".
const BARE_NAME = /^[A-Z][\p{L}'.-]+(?: [A-Z][\p{L}'.-]+){1,3}$/u;
const clean = (t: Trend): boolean => !GRIM.test(`${t.title} ${t.news ?? ''}`) && !POLITICS.test(`${t.title} ${t.news ?? ''}`);

async function wikipedia(): Promise<Trend[]> {
  for (const back of [1, 2]) {
    const d = new Date(Date.now() - back * 86_400_000);
    const day = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${String(d.getUTCDate()).padStart(2, '0')}`;
    try {
      const j = JSON.parse(await fetchText(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${day}`)) as { items?: Array<{ articles?: Array<{ article: string; views: number }> }> };
      const arts = j.items?.[0]?.articles ?? [];
      return arts
        .filter((a) => !WIKI_SKIP.test(a.article) && !BARE_NAME.test(a.article.replace(/_/g, ' ')))
        .slice(0, 20)
        .map((a) => ({ source: 'wikipedia' as const, title: a.article.replace(/_/g, ' '), size: `${Math.round(a.views / 1000)}k views` }));
    } catch {
      // Yesterday's list may not be out yet: the day before.
    }
  }
  return [];
}

async function tech(): Promise<Trend[]> {
  const ids = (JSON.parse(await fetchText('https://hacker-news.firebaseio.com/v0/topstories.json')) as number[]).slice(0, 10);
  const items = await Promise.all(
    ids.map(async (id) => {
      try {
        return JSON.parse(await fetchText(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, 8000)) as { title?: string; score?: number; type?: string };
      } catch {
        return null;
      }
    }),
  );
  return items.filter((x): x is { title: string; score?: number } => !!x?.title).map((x) => ({ source: 'tech' as const, title: x.title, size: `${x.score ?? 0} points` }));
}

/** Read every source again (each one on its own: one that fails leaves the others). */
async function refresh(geo: string): Promise<void> {
  const failed: string[] = [];
  const got = await Promise.all(
    ([['Google Trends', () => google(geo)], ['Wikipedia', wikipedia], ['Hacker News', tech]] as Array<[string, () => Promise<Trend[]>]>).map(async ([name, fn]) => {
      try {
        return await fn();
      } catch (e) {
        failed.push(`${name} (${e instanceof Error ? e.message : String(e)})`);
        return [];
      }
    }),
  );
  const list = got.flat().filter(clean);
  // A failed read keeps what the last good one had.
  if (!list.length && cache?.list.length) cache = { ...cache, failed };
  // Nothing read and nothing kept (offline, a proxy still connecting): tried again in about 10 minutes, not 4 hours.
  else cache = { at: list.length ? Date.now() : Date.now() - FRESH_MS + 10 * 60_000, geo, list, failed };
}

/** The trends, read again when older than a few hours (or when forced); waits at most `waitMs` for a read. */
export async function trends(o: { force?: boolean; geo?: string; waitMs?: number } = {}): Promise<{ at: number; list: Trend[]; failed: string[] } | null> {
  const geo = (o.geo ?? 'US').toUpperCase();
  const stale = !cache || o.force || cache.geo !== geo || Date.now() - cache.at > FRESH_MS;
  if (stale && !pending)
    pending = refresh(geo).finally(() => {
      pending = null;
    });
  if (stale && pending) await Promise.race([pending, new Promise((r) => setTimeout(r, o.waitMs ?? 12_000))]);
  return cache;
}

/** The short form for get_today. */
export function trendsLine(t: { list: Trend[] } | null, n = 8): string {
  if (!t?.list.length) return '';
  const pick = (s: Trend['source']): string =>
    t.list
      .filter((x) => x.source === s)
      .slice(0, n)
      .map((x) => x.title)
      .join('; ');
  const parts = [`searches: ${pick('google')}`, `most read: ${pick('wikipedia')}`, `tech: ${pick('tech')}`].filter((p) => !/: $/.test(p));
  return parts.join(' | ');
}
