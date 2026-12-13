import type { AccountSnapshot, Db, IgAccount, LearnChange, Outlier, PostLog, Reel, Site } from './types';
import { seriesProblem } from './series';
import { compare, hasViews, median, readingOf } from './lift';
import { bestTime, slotText } from './postTime';
import { handlesOn, laggards, winners, WIN_DAYS, WIN_LIFT } from './learn';
import { linkOn, sameHandle, siteOn, SITE_LABEL, SITES } from './warmup';
import { styleById, stylesOf } from './styles';

// The learning loop, part two (user, 2026-12-13: "lets do 3, not 1 or 2, 4 ofc, 5 yes, 6 yes, 7 can be in more"):
//   3. outliers: runs note niche videos doing 10x their creator's usual and test their hook, length and format;
//   4. the default style mix follows the numbers (views lift, and followers each post brought);
//   5. winners go where they are not yet (the same account's other platforms), and get a fresh cut after 30 days;
//   6. followers per post: read from the analytics page when it says, else estimated from the follower readings;
//   7. every decision the loop starts is logged (More > What Marketo changed) and can be undone.
// Pure: get_today, the Styles page, Results and the changes page all read it.

const DAY = 86_400_000;
const HOUR = 3_600_000;

// ── 6. Followers per post ──────────────────────────────────────────────────────────────────────────────────────────

export interface PostFollowers {
  gain: number;
  /** 'read' = the platform's own number (analytics page); 'estimate' = from follower readings around the post. */
  source: 'read' | 'estimate';
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Followers each of an account's posts on a platform brought. The platform's own count when a read had it (Instagram
 * insights "Follows", Studio "Subscribers"), else an estimate: the follower count from just before the post to about
 * two days after, less the account's usual growth on days without posts (follow-backs, Boost), shared between the
 * posts that went up in that window.
 */
export function followersByPost(snaps: AccountSnapshot[], reels: Reel[], a: IgAccount, site: Site): Map<string, PostFollowers> {
  const hs = handlesOn(a, site);
  const series = snaps
    .filter((s) => (s.site ?? 'instagram') === site && hs.some((h) => sameHandle(s.handle, h)))
    .map((s) => ({ t: Date.parse(s.at), f: s.followers }))
    .filter((s) => Number.isFinite(s.t) && Number.isFinite(s.f))
    .sort((x, y) => x.t - y.t);
  const posts = reels
    .filter((r) => r.postedBy && sameHandle(r.postedBy, a.handle))
    .map((r) => ({ r, t: Date.parse(linkOn(r, site)?.at ?? '') }))
    .filter((p) => Number.isFinite(p.t));
  // Usual growth a day with no post near: each reading to the first one a day or more later.
  const quiet: number[] = [];
  for (let i = 0; i < series.length; i++) {
    const s = series[i];
    const e = series.find((x) => x.t - s.t >= DAY);
    if (!e || e.t - s.t > 3 * DAY) continue;
    if (posts.some((p) => p.t >= s.t - 2 * DAY && p.t <= e.t)) continue;
    quiet.push((e.f - s.f) / ((e.t - s.t) / DAY));
  }
  const base = quiet.length >= 3 ? median(quiet) : 0;
  const out = new Map<string, PostFollowers>();
  for (const p of posts) {
    const read = (p.r.metrics ?? []).filter((m) => (m.site ?? 'instagram') === site && typeof m.follows === 'number').pop();
    if (read) {
      out.set(p.r.id, { gain: read.follows!, source: 'read' });
      continue;
    }
    const before = [...series].reverse().find((s) => s.t <= p.t && p.t - s.t <= 12 * HOUR);
    const after = series.filter((s) => s.t >= p.t + 24 * HOUR && s.t <= p.t + 96 * HOUR).sort((x, y) => Math.abs(x.t - p.t - 48 * HOUR) - Math.abs(y.t - p.t - 48 * HOUR))[0];
    if (!before || !after) continue;
    const crowd = posts.filter((q) => q.t >= before.t && q.t <= after.t).length || 1;
    out.set(p.r.id, { gain: round1((after.f - before.f - base * ((after.t - before.t) / DAY)) / crowd), source: 'estimate' });
  }
  return out;
}

/** Followers a post brought on every platform an account posts on (one map for the whole install). */
export function followersAll(db: Pick<Db, 'accounts' | 'reels' | 'igAccounts'>): Map<string, Map<string, PostFollowers>> {
  const bySite = new Map<string, Map<string, PostFollowers>>();
  for (const site of SITES) {
    if (site === 'discord') continue;
    const m = new Map<string, PostFollowers>();
    for (const a of db.igAccounts) for (const [id, v] of followersByPost(db.accounts, db.reels, a, site)) m.set(id, v);
    bySite.set(site, m);
  }
  return bySite;
}

export interface StyleFollowers {
  style: string;
  /** Average followers a post brought. */
  avg: number;
  posts: number;
}

/** Which styles bring the most followers on a platform (3+ posts each), best first. */
export function followersByStyle(db: Pick<Db, 'accounts' | 'reels' | 'igAccounts'>, site: Site, handle?: string): StyleFollowers[] {
  const sums = new Map<string, { n: number; sum: number }>();
  for (const a of db.igAccounts) {
    if (handle && !sameHandle(a.handle, handle)) continue;
    for (const [id, v] of followersByPost(db.accounts, db.reels, a, site)) {
      const r = db.reels.find((x) => x.id === id);
      if (!r) continue;
      const k = r.style ?? 'main';
      const s = sums.get(k) ?? { n: 0, sum: 0 };
      s.n++;
      s.sum += v.gain;
      sums.set(k, s);
    }
  }
  return [...sums.entries()]
    .filter(([, s]) => s.n >= 3)
    .map(([style, s]) => ({ style, avg: round1(s.sum / s.n), posts: s.n }))
    .sort((x, y) => y.avg - x.avg);
}

// ── 4. The style mix follows the numbers ───────────────────────────────────────────────────────────────────────────

export interface StyleFactor {
  factor: number;
  lift: number | null;
  measured: number;
  /** Followers a post in this style brought over the account's average post (null = not enough posts). */
  followers: number | null;
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
/** A style changes the mix once this many different reels of it are measured. */
export const MIX_MIN = 4;

/**
 * How much more (or less) of the mix each style should get on an account: its views lift over the account's usual on
 * the platforms it posts on (the account's own posts once 10+ are measured, else every account's), nudged by the
 * followers its posts bring. 1 = no change; 0.3 to 2.5. Styles with too few measured posts stay at 1 so they are tried.
 */
export function styleFactors(db: Pick<Db, 'accounts' | 'reels' | 'igAccounts' | 'learnUndo'>, a: IgAccount): Map<string, StyleFactor> {
  const undo = new Set(db.learnUndo ?? []);
  // Distinct reels per style: a reel posted on 4 platforms is 4 readings but one reel (the threshold counted readings, so
  // one or two reels moved a style to 2.5x: release audit).
  const acc = new Map<string, { w: number; sum: number; f: number; fn: number; reels: Set<string>; fReels: Set<string> }>();
  const add = (id: string): { w: number; sum: number; f: number; fn: number; reels: Set<string>; fReels: Set<string> } => {
    let x = acc.get(id);
    if (!x) acc.set(id, (x = { w: 0, sum: 0, f: 0, fn: 0, reels: new Set(), fReels: new Set() }));
    return x;
  };
  for (const site of SITES) {
    if (site === 'discord' || !siteOn(a, site) || !hasViews(db.reels, site)) continue;
    const posted = db.reels.filter((r) => r.status === 'posted' && linkOn(r, site));
    const mine = posted.filter((r) => r.postedBy && sameHandle(r.postedBy, a.handle));
    const ids = [...new Set(posted.map((r) => r.style ?? 'main'))];
    if (ids.length < 2) continue;
    const own = compare(ids, mine, site, (r) => r.style ?? 'main');
    const useOwn = own.stats.reduce((n, x) => n + x.measured, 0) >= 10;
    const pool = useOwn ? own : compare(ids, posted, site, (r) => r.style ?? 'main');
    // Reels with a reading here, by style (a reading alone, without the O(n^2) lift work).
    const readBy = new Map<string, string[]>();
    for (const r of useOwn ? mine : posted) if (readingOf(r, site)) {
      const k = r.style ?? 'main';
      readBy.set(k, [...(readBy.get(k) ?? []), r.id]);
    }
    for (const x of pool.stats) if (x.lift !== null && x.measured > 0) {
      const s = add(x.id);
      s.w += x.measured;
      s.sum += x.lift * x.measured;
      for (const id of readBy.get(x.id) ?? []) s.reels.add(id);
    }
    // Followers: each style's posts against the account's average post there.
    // Medians, and an estimate never below -2: one follower purge or restriction is not a verdict on a style.
    const fol = followersByPost(db.accounts, db.reels, a, site);
    const gainOf = (v: PostFollowers): number => (v.source === 'estimate' ? Math.max(-2, v.gain) : v.gain);
    const gains = [...fol.values()].map(gainOf);
    const avg = gains.length >= 5 ? median(gains) : 0;
    if (avg >= 1) {
      const by = new Map<string, { gs: number[]; ids: string[] }>();
      for (const [id, v] of fol) {
        const r = db.reels.find((x) => x.id === id);
        if (!r) continue;
        const k = r.style ?? 'main';
        const e = by.get(k) ?? { gs: [], ids: [] };
        e.gs.push(gainOf(v));
        e.ids.push(id);
        by.set(k, e);
      }
      for (const [id, e] of by) if (new Set(e.gs).size >= MIX_MIN && e.gs.length >= MIX_MIN) {
        const s = add(id);
        s.f += (median(e.gs) / avg) * e.gs.length;
        s.fn += e.gs.length;
        for (const x of e.ids) s.fReels.add(x);
      }
    }
  }
  const out = new Map<string, StyleFactor>();
  for (const [id, s] of acc) {
    const lift = s.w > 0 ? s.sum / s.w : null;
    const followers = s.fn > 0 && s.fReels.size >= MIX_MIN ? s.f / s.fn : null;
    let factor = 1;
    if (lift !== null && s.reels.size >= MIX_MIN) factor = clamp(lift, 0.3, 2.5);
    if (followers !== null) factor *= Math.sqrt(clamp(followers, 0.5, 2));
    if (undo.has(`mix|${a.handle.toLowerCase()}|${id}`)) factor = 1;
    out.set(id, { factor: Math.round(clamp(factor, 0.3, 2.5) * 100) / 100, lift: lift === null ? null : Math.round(lift * 100) / 100, measured: s.reels.size, followers: followers === null ? null : Math.round(followers * 100) / 100 });
  }
  return out;
}

/** The factors as styleMix takes them, or undefined when the account's mix should not follow the numbers. */
export function mixFactors(db: Pick<Db, 'accounts' | 'reels' | 'igAccounts' | 'learnUndo' | 'settings'>, a: IgAccount): Record<string, number> | undefined {
  if (db.settings.autoMix === false) return undefined;
  const f = styleFactors(db, a);
  return f.size ? Object.fromEntries([...f].map(([id, x]) => [id, x.factor])) : undefined;
}

// ── 5. Winners go where they are not yet ───────────────────────────────────────────────────────────────────────────

/** Reposts and re-cuts look back this far for winners. */
const REPOST_DAYS = 30;
const RECUT_AFTER = 30;
const RECUT_UNTIL = 120;

export interface Repost {
  reel: Reel;
  /** Where it did well. */
  from: Site;
  lift: number;
  /** Where it is not yet. */
  to: Site;
}

/**
 * Winners an account posted (2x+ its usual, last 30 days) that are not on another of its platforms yet: the same
 * video goes there as that platform's post. X needs the square render; Discord and Pinterest-only pins are left out.
 */
export function repostsDue(reels: Reel[], a: IgAccount, sites: Site[], undo: ReadonlySet<string>, now = Date.now(), posts: PostLog[] = []): Repost[] {
  const out: Repost[] = [];
  // Only platforms the account still posts on (a post there in the last 14 days): a dead or idle one is left alone.
  const mine = reels.filter((r) => r.postedBy && sameHandle(r.postedBy, a.handle));
  const live = new Set(sites.filter((s) => mine.some((r) => now - Date.parse(linkOn(r, s)?.at ?? '') <= 14 * DAY)));
  for (const w of winners(reels, sites, { handle: a.handle, now, all: true })) {
    const at = Date.parse(linkOn(w.reel, w.site)?.at ?? '');
    if (!(now - at <= REPOST_DAYS * DAY)) continue;
    // Campaign posts, trials and renders in the stand-in voice (attach refuses those) are never reposted.
    if (w.reel.campaignId || w.reel.trial || w.reel.fields.voice_free === '1') continue;
    // Past its use-by (a pick before its game, a deal while its price holds): attach refuses it.
    if (w.reel.useBy && Date.parse(w.reel.useBy) < now) continue;
    for (const to of sites) {
      if (to === 'discord' || to === w.site || linkOn(w.reel, to) || !live.has(to)) continue;
      if (undo.has(`repost|${w.reel.id}|${to}`)) continue;
      // A later series part goes only where the part before it went (attach refuses it elsewhere).
      if (seriesProblem(reels, posts, w.reel, to, a.handle)) continue;
      out.push({ reel: w.reel, from: w.site, lift: w.lift, to });
    }
  }
  // The best few: one a platform a run, so a long list would only wait.
  return out.sort((x, y) => y.lift - x.lift).slice(0, 6);
}

export function repostLine(r: Repost, render: boolean): string {
  const square = r.to === 'x' ? ' (X takes the square render: render_reel shape "square" first if it has none)' : '';
  return `REPOST A WINNER: "${r.reel.title}" [${r.reel.id}] did ${r.lift.toFixed(1)}x this account's usual on ${SITE_LABEL[r.from]} and is not on ${SITE_LABEL[r.to]} yet. Make it this run's ${SITE_LABEL[r.to]} post${render ? '' : ' (its files were cleaned up: render_reel it again first)'}${square}: browser_attach_reel, a fresh caption for ${SITE_LABEL[r.to]}, then mark_posted.`;
}

export interface Recut {
  reel: Reel;
  site: Site;
  lift: number;
  /** The account the winner came from, when it is another one. */
  fromHandle?: string;
}

/**
 * A winner to cut fresh for an account: its own winners once they are 30-120 days old, and another account's winners
 * (same style switched on here) from the last 30 days. One a run, never the same reel twice for the same account.
 */
export function recutDue(db: Pick<Db, 'reels' | 'igAccounts' | 'learnUndo'>, a: IgAccount, sites: Site[], styles: string[], now = Date.now()): Recut | null {
  // Another account's winner only between accounts with the same niche written on them (a crypto account never gets a PC-tips cut).
  const niche = (x?: string): string => (x ?? '').trim().toLowerCase();
  const sameNiche = (h: string): boolean => {
    const o = db.igAccounts.find((x) => sameHandle(x.handle, h));
    return !!o && !!niche(a.niche) && niche(o.niche) === niche(a.niche);
  };
  const undo = new Set(db.learnUndo ?? []);
  const h = a.handle.toLowerCase();
  const cut = new Set(db.reels.filter((r) => r.recutOf && (!r.postedBy || sameHandle(r.postedBy, a.handle))).map((r) => r.recutOf!));
  const all = winners(db.reels, SITES.filter((s) => s !== 'discord'), { all: true, now });
  const open = all.filter((w) => !cut.has(w.reel.id) && !w.reel.recutOf && !w.reel.campaignId && !undo.has(`recut|${w.reel.id}|${h}`));
  const age = (w: (typeof all)[number]): number => (now - Date.parse(linkOn(w.reel, w.site)?.at ?? '')) / DAY;
  const own = open.filter((w) => w.reel.postedBy && sameHandle(w.reel.postedBy, a.handle) && w.reel.fields.voice_free !== '1' && age(w) >= RECUT_AFTER && age(w) <= RECUT_UNTIL && sites.includes(w.site));
  const other = open.filter((w) => w.reel.postedBy && !sameHandle(w.reel.postedBy, a.handle) && age(w) <= REPOST_DAYS && styles.includes(w.reel.style ?? 'main') && sameNiche(w.reel.postedBy!) && w.reel.fields.voice_free !== '1');
  const pick = [...own, ...other].sort((x, y) => y.lift - x.lift)[0];
  if (!pick) return null;
  return { reel: pick.reel, site: pick.site, lift: pick.lift, ...(sameHandle(pick.reel.postedBy!, a.handle) ? {} : { fromHandle: pick.reel.postedBy }) };
}

export function recutLine(c: Recut): string {
  const whose = c.fromHandle ? `${c.fromHandle}'s` : "this account's own";
  return `RECUT A WINNER: ${whose} "${c.reel.title}" [${c.reel.id}] did ${c.lift.toFixed(1)}x its usual on ${SITE_LABEL[c.site]}${c.fromHandle ? '' : ' a month or more ago'}. Make one of this run's new reels a fresh cut of it: duplicate_reel id "${c.reel.id}" with recut true, then a new hook and first line, new caption and cover (update_reel), and render it. Never the same file again: platforms mark re-uploads as unoriginal.`;
}

// ── 3. Outliers ────────────────────────────────────────────────────────────────────────────────────────────────────

/** How far over its creator's usual a video must be to count. */
export const OUTLIER_RATIO = 10;
const OUTLIER_DAYS = 14;

/** Outliers not copied yet (newest first, last 14 days). */
export function openOutliers(db: Pick<Db, 'outliers' | 'reels' | 'learnUndo'>, now = Date.now()): Outlier[] {
  const undo = new Set(db.learnUndo ?? []);
  const used = new Set(db.reels.map((r) => r.fromOutlier).filter(Boolean));
  return (db.outliers ?? []).filter((o) => !used.has(o.id) && !undo.has(`copy|${o.id}`) && now - Date.parse(o.savedAt) <= OUTLIER_DAYS * DAY);
}

/** An outlier for this account to copy now: one a day at most, from its own niche first. */
export function outlierDue(db: Pick<Db, 'outliers' | 'reels' | 'learnUndo'>, a: IgAccount, now = Date.now()): Outlier | null {
  const mine = (o?: Outlier): boolean => !!o?.handle && sameHandle(o.handle, a.handle);
  const today = db.reels.some((r) => r.fromOutlier && now - Date.parse(r.createdAt) < DAY && mine((db.outliers ?? []).find((o) => o.id === r.fromOutlier)));
  if (today) return null;
  // Only outliers found in this account's own niche (one saved with no account is nobody's to copy).
  return openOutliers(db, now).find((o) => mine(o)) ?? null;
}

export function outlierLine(o: Outlier): string {
  const bits = [o.hook ? `its opening: "${o.hook}"` : '', o.seconds ? `about ${Math.round(o.seconds)} s` : '', o.format ? `format: ${o.format}` : '', o.why ? `why it worked: ${o.why}` : ''].filter(Boolean).join('; ');
  return `COPY TEST: ${o.creator}'s video on ${SITE_LABEL[o.site]} did ${Math.round(o.views / Math.max(1, o.usual))}x their usual (${o.url}). Make one of this run's new reels on our own topic with the same kind of opening, length and format${bits ? ` (${bits})` : ''}. Never its words, footage or story: the pattern only. create_reel with from_outlier "${o.id}" so the hub can tell how copied patterns do.`;
}

/** The outlier watch line: asked while fewer than 3 open outliers are waiting. */
export function outlierWatchLine(db: Pick<Db, 'outliers' | 'reels' | 'learnUndo'>, now = Date.now()): string {
  if (openOutliers(db, now).length >= 3) return '';
  return `OUTLIER WATCH (while scrolling the niche on any platform): when a video shows ${OUTLIER_RATIO}x or more the views of that creator's other recent posts (open their profile grid to compare), save_outlier it with its opening line, length and format. One or two a run is plenty; only the account's own niche.`;
}

/** How reels made from outliers did against their account's usual (median lift), or null before 3 are measured. */
export function copiedLift(reels: Reel[]): { lift: number; measured: number } | null {
  const lifts: number[] = [];
  for (const site of SITES) {
    if (site === 'discord' || !hasViews(reels, site)) continue;
    const { stats } = compare(['copy', 'own'], reels.filter((r) => r.status === 'posted' && linkOn(r, site)), site, (r) => (r.fromOutlier ? 'copy' : 'own'), (r) => r.style ?? 'main');
    const c = stats.find((x) => x.id === 'copy');
    if (c?.lift != null) for (let i = 0; i < c.measured; i++) lifts.push(c.lift);
  }
  return lifts.length >= 3 ? { lift: Math.round(median(lifts) * 100) / 100, measured: lifts.length } : null;
}

// ── 7. What the loop changed ───────────────────────────────────────────────────────────────────────────────────────

export interface Decision {
  /** The decision and its state (a new state is a new change). */
  key: string;
  undoKey: string;
  kind: LearnChange['kind'];
  text: string;
}

const label = (id: string): string => styleById(id)?.label ?? id;

/** Everything the loop is doing now, each with the key that undoes it. */
export function decisions(db: Db, now = Date.now()): Decision[] {
  const undo = new Set(db.learnUndo ?? []);
  const out: Decision[] = [];
  const postSites = (a: IgAccount): Site[] => SITES.filter((s) => s !== 'discord' && siteOn(a, s));
  for (const a of db.igAccounts) {
    const h = a.handle.toLowerCase();
    const sites = postSites(a);
    // 4. The mix (only a default one: a mix the user set is theirs).
    if (db.settings.autoMix !== false && !a.styleMix) {
      for (const [id, f] of styleFactors(db, a)) {
        if (f.factor >= 1.3 || f.factor <= 0.75) {
          const up = f.factor >= 1.3;
          const why = [f.lift !== null ? `${f.lift.toFixed(1)}x its usual views over ${f.measured} posts` : '', f.followers !== null ? `${f.followers.toFixed(1)}x the followers of an average post` : ''].filter(Boolean).join(', ');
          out.push({ key: `mix|${h}|${id}|${up ? 'up' : 'down'}`, undoKey: `mix|${h}|${id}`, kind: 'mix', text: `${up ? 'More' : 'Fewer'} "${label(id)}" reels on ${a.handle} (${why}).` });
        }
      }
    }
    // Best time (learned, not the starting guess).
    if (db.settings.postTime !== 'any')
      for (const site of sites) {
        const b = bestTime(db.reels, site, a.handle);
        if (b.source === 'guess' || undo.has(`time|${h}|${site}`)) continue;
        out.push({ key: `time|${h}|${site}|${b.slot.id}`, undoKey: `time|${h}|${site}`, kind: 'time', text: `Posts on ${SITE_LABEL[site]} for ${a.handle} wait for ${slotText(b.slot)}, the best time so far.` });
      }
    // 5. Reposts and re-cuts.
    for (const r of repostsDue(db.reels, a, sites, undo, now, db.posts)) out.push({ key: `repost|${r.reel.id}|${r.to}`, undoKey: `repost|${r.reel.id}|${r.to}`, kind: 'repost', text: `"${r.reel.title}" (${r.lift.toFixed(1)}x on ${SITE_LABEL[r.from]}) goes to ${SITE_LABEL[r.to]} for ${a.handle}.` });
    const cut = recutDue(db, a, sites, stylesOf(a), now);
    if (cut) out.push({ key: `recut|${cut.reel.id}|${h}`, undoKey: `recut|${cut.reel.id}|${h}`, kind: 'recut', text: `A fresh cut of ${cut.fromHandle ? `${cut.fromHandle}'s ` : ''}"${cut.reel.title}" (${cut.lift.toFixed(1)}x on ${SITE_LABEL[cut.site]}) for ${a.handle}.` });
  }
  // Kept-off styles, per platform.
  for (const site of SITES) {
    if (site === 'discord') continue;
    for (const l of laggards(db.reels, site, undo)) out.push({ key: `off|${site}|${l.style}`, undoKey: `off|${site}|${l.style}`, kind: 'keepoff', text: `"${label(l.style)}" kept off ${SITE_LABEL[site]} (${l.lift.toFixed(1)}x its usual over ${l.measured} posts).` });
  }
  // Follow-ups of winners.
  for (const w of winners(db.reels, SITES.filter((s) => s !== 'discord'), { now })) {
    if (w.done || undo.has(`double|${w.reel.id}`)) continue;
    out.push({ key: `double|${w.reel.id}`, undoKey: `double|${w.reel.id}`, kind: 'double', text: `A follow-up of "${w.reel.title}" (${w.lift.toFixed(1)}x its usual on ${SITE_LABEL[w.site]}, ${WIN_LIFT}x+ in ${WIN_DAYS} days).` });
  }
  // 3. Outliers to copy.
  for (const o of openOutliers(db, now)) out.push({ key: `copy|${o.id}`, undoKey: `copy|${o.id}`, kind: 'copy', text: `Copy test of ${o.creator}'s ${SITE_LABEL[o.site]} video (${Math.round(o.views / Math.max(1, o.usual))}x their usual): its opening, length and format on our topic.` });
  return out;
}

/** The decisions that are new since the last look, as changes to log (and the state to keep). */
export function newChanges(db: Db, now = Date.now(), id: () => string): { added: LearnChange[]; state: Record<string, string> } {
  const prev = db.learnState ?? {};
  const state: Record<string, string> = {};
  const added: LearnChange[] = [];
  const at = new Date(now).toISOString();
  for (const d of decisions(db, now)) {
    state[d.key] = d.text;
    if (!(d.key in prev)) added.push({ id: id(), at, kind: d.kind, text: d.text, undoKey: d.undoKey });
  }
  return { added, state };
}
