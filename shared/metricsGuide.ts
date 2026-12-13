import type { ReelMetrics, Site } from './types';

// Where each platform keeps a post's full numbers (user, 2026-12-12: "share rate 0% ... cause we dont check easily").
// Reads used to come off the public post page: views and likes, almost never shares, saves or watch time (Instagram:
// shares on 1 read in 46, watch time on none), so the tests judged on views alone and the share rate showed 0%. The
// AI now gets the analytics page per platform, the hub names what a read left out, and a thin first read is due once
// more as a full one. Labels vary a little between accounts and app versions.

export type MetricKey = Exclude<keyof ReelMetrics, 'site' | 'at'>;

export interface MetricGuide {
  /** Where the numbers are. */
  where: string;
  /** The numbers that page shows, as record_reel_metrics fields. */
  fields: MetricKey[];
}

export const METRIC_GUIDE: Partial<Record<Site, MetricGuide>> = {
  instagram: {
    where: "the reel's page > View insights (professional accounts): Views, Accounts reached (reach), Average watch time, Skip rate, Likes, Comments, Shares, Saves, Follows",
    fields: ['views', 'reach', 'avgWatch', 'skipRate', 'likes', 'comments', 'shares', 'saves', 'follows'],
  },
  tiktok: {
    where: 'TikTok Studio > Posts > the video > View analytics (tiktok.com/tiktokstudio/analytics/<video id>): Video views, Average watch time, New followers (follows), Likes, Comments, Shares, Saves',
    fields: ['views', 'avgWatch', 'follows', 'likes', 'comments', 'shares', 'saves'],
  },
  youtube: {
    where: 'YouTube Studio > Content > Shorts > the Short > Analytics (studio.youtube.com/video/<id>/analytics): Views, Stayed to watch (stayed), Average view duration, Subscribers gained (follows), Likes, Comments, Shares (Engagement tab)',
    fields: ['views', 'skipRate', 'avgWatch', 'follows', 'likes', 'comments', 'shares'],
  },
  x: {
    where: 'the post > View post analytics (the bar chart icon): Impressions (views), Likes, Replies (comments), Reposts + Quotes (shares), Bookmarks (saves), New follows',
    fields: ['views', 'likes', 'comments', 'shares', 'saves', 'follows'],
  },
  facebook: {
    where: 'the reel > Insights (or Professional dashboard > Content): Plays (views), Accounts reached (reach), Average watch time, Reactions (likes), Comments, Shares, Follows',
    fields: ['views', 'reach', 'avgWatch', 'likes', 'comments', 'shares', 'follows'],
  },
  threads: {
    where: 'the post > View insights (the bar chart under it): Views, Likes, Replies (comments), Reposts + Quotes (shares), Follows',
    fields: ['views', 'likes', 'comments', 'shares', 'follows'],
  },
  pinterest: {
    where: 'the Pin > Pin stats / See more stats (business accounts): Impressions (views), Saves, Pin clicks (reach), Reactions (likes), Comments',
    fields: ['views', 'saves', 'reach', 'likes', 'comments'],
  },
};

export const METRIC_LABEL: Record<MetricKey, string> = {
  views: 'views',
  likes: 'likes',
  comments: 'comments',
  saves: 'saves',
  shares: 'shares',
  follows: 'follows',
  reach: 'reach',
  avgWatch: 'average watch time',
  skipRate: 'skip rate / stayed to watch',
};

/** The numbers that platform's analytics page shows which a read left out. */
export function missingIn(m: ReelMetrics, site: Site): MetricKey[] {
  const g = METRIC_GUIDE[site];
  return g ? g.fields.filter((k) => m[k] === undefined) : [];
}

/** A read from the public page, not the analytics one: watch time or shares missing where the platform shows them, or half the fields. */
export function thinRead(m: ReelMetrics, site: Site): boolean {
  const g = METRIC_GUIDE[site];
  if (!g) return false;
  const miss = missingIn(m, site);
  return miss.includes('avgWatch') || miss.includes('shares') || miss.length * 2 >= g.fields.length;
}

/** How complete the reads on a platform are: the share of reads (latest per post) that hold each number. */
export function coverage(metricsOf: Array<ReelMetrics | undefined>, site: Site): Array<{ key: MetricKey; have: number; of: number }> {
  const g = METRIC_GUIDE[site];
  const reads = metricsOf.filter((m): m is ReelMetrics => !!m);
  if (!g || !reads.length) return [];
  return g.fields.map((key) => ({ key, have: reads.filter((m) => m[key] !== undefined).length, of: reads.length }));
}
