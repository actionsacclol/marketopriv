// Checks for the Krypt Network tag rotation, tag health and Boost numbers (shared/kryptTag.ts, shared/boost.ts).
// npx tsx scripts/boost-tags-check.ts
import type { IgAccount, NetworkLog } from '../shared/types';
import { KRYPT_TAGS, hasKryptTag, needsKryptTag, pickKryptTag, postTagsFor, tagPageHealth, useTagHealth, withKryptTag, type TagHealthMap } from '../shared/kryptTag';
import { BOOST_TAGS, boostDue, boostLine, boostTagFor, boostTagOf, boostUrl, isBoostPage } from '../shared/boost';
import { summary } from '../shared/network';

let fails = 0;
const ok = (cond: unknown, what: string): void => {
  if (!cond) {
    fails++;
    console.log(`FAIL ${what}`);
  }
};

// Tag pages, every site and tag, and look-alikes that are not.
for (const site of ['youtube', 'tiktok', 'instagram', 'facebook', 'pinterest'] as const)
  for (const t of BOOST_TAGS) {
    ok(boostTagOf(site, boostUrl(site, t)) === t, `${site} ${t} url`);
  }
ok(boostTagOf('instagram', 'https://www.instagram.com/explore/search/keyword/?q=%23marketo') === 'marketo', 'ig keyword search');
ok(boostTagOf('pinterest', 'https://www.pinterest.com/search/pins/?q=%23yuhgo&rs=typed') === 'yuhgo', 'pinterest typed');
ok(!isBoostPage('tiktok', 'https://www.tiktok.com/tag/kryptonite'), 'kryptonite is not ours');
ok(!isBoostPage('youtube', 'https://www.youtube.com/hashtag/marketing'), 'marketing is not ours');
ok(!isBoostPage('x', 'https://x.com/hashtag/kryptcc'), 'no X');

// Captions.
ok(hasKryptTag('nice one #krypt'), 'has #krypt');
ok(!hasKryptTag('nice one #kryptonite #marketing'), 'look-alikes are not tags');
ok(hasKryptTag('a\n\n#yuhgo'), 'has #yuhgo');
ok(withKryptTag('hello #gta6', '#marketo') === 'hello #gta6 #marketo', 'joins the hashtag line');
ok(withKryptTag('hello', '#krypt') === 'hello\n\n#krypt', 'own line after a sentence');
ok(withKryptTag('hi #kryptmarketo', '#krypt') === 'hi #kryptmarketo', 'one tag only');
ok(!needsKryptTag('x', 'hi', []), 'never on X');
ok(!needsKryptTag('instagram', '#ad campaign', []), 'never on #ad');
ok(needsKryptTag('tiktok', 'clip #fyp', []), 'needed on TikTok');

// Rotation: all six come up, roughly evenly.
const seen: Record<string, number> = {};
for (let i = 0; i < 6000; i++) {
  const t = pickKryptTag('tiktok', i / 6000)!;
  seen[t] = (seen[t] ?? 0) + 1;
}
ok(Object.keys(seen).length === 6 && Object.values(seen).every((n) => n === 1000), `even rotation ${JSON.stringify(seen)}`);

// Tag health: a restricted tag is never posted or boosted there, and comes back for a look a week later.
const health: TagHealthMap = {};
useTagHealth(() => health);
health['tiktok|#krypt'] = { state: 'restricted', at: new Date().toISOString() };
ok(!postTagsFor('tiktok').includes('#krypt') && postTagsFor('instagram').includes('#krypt'), 'paused only where restricted');
for (let i = 0; i < 600; i++) ok(pickKryptTag('tiktok', i / 600) !== '#krypt', 'restricted never picked');
const acct = (id: string): IgAccount => ({ id, handle: id, status: 'active', createdAt: '2026-01-01T00:00:00Z', sites: ['tiktok', 'instagram', 'youtube'] }) as unknown as IgAccount;
const noon = new Date('2026-12-14T21:30:00').getTime();
for (let i = 0; i < 300; i++) {
  const t = boostTagFor(acct(`a${i}`), 'tiktok', noon);
  ok(t && t.tag !== 'krypt', 'restricted not a session tag');
}
health['tiktok|#krypt'].at = new Date(noon - 8 * 86_400_000).toISOString();
ok(boostTagFor(acct('a1'), 'tiktok', noon)?.recheck && boostTagFor(acct('a1'), 'tiktok', noon)?.tag === 'krypt', 'week-old restriction is read again');
delete health['tiktok|#krypt'];
health['instagram|#marketokrypt'] = { state: 'empty', at: new Date(noon - 3_600_000).toISOString() };
for (let i = 0; i < 300; i++) ok(boostTagFor(acct(`b${i}`), 'instagram', noon)?.tag !== 'marketokrypt', 'thin tag skipped');
for (const t of KRYPT_TAGS.slice(1)) health[`facebook|${t}`] = { state: 'restricted', at: new Date().toISOString() };
health['facebook|#kryptcc'] = { state: 'restricted', at: new Date().toISOString() };
ok(boostTagFor(acct('c'), 'facebook', noon) === null && pickKryptTag('facebook') === null, 'all paused: nothing');

// Page reading.
ok(tagPageHealth(['Recent posts from #krypt are currently hidden because the community has reported some content that may not meet Instagram\'s community guidelines.']).state === 'restricted', 'ig hidden notice');
ok(tagPageHealth(['This phrase may be associated with behavior or content that violates our guidelines.']).state === 'restricted', 'tiktok notice');
ok(tagPageHealth(['No results found', 'Try searching for something else']).state === 'empty', 'empty');
ok(tagPageHealth(['#kryptcc', '1,204 posts', 'Top', 'Recent']).state === 'ok', 'ok page');
ok(tagPageHealth(['#kryptcc', 'my posts are limited edition drops', 'videos are hidden in plain sight lol']).state === 'ok', 'captions are not notices');
ok(tagPageHealth(['Hidden gems of Tokyo #kryptcc']).state === 'ok', 'a caption is not a notice');

// The lower numbers.
const many = Array.from({ length: 400 }, (_, i) => boostDue(acct(`d${i}`), 'youtube', noon)).filter(Boolean);
ok(many.length > 150 && many.length < 290, `about 4 days in 7 (${many.length}/400)`);
ok(many.every((p) => p!.minutes <= 10 && p!.like <= 25 && p!.comment <= 4 && p!.save <= 8 && p!.follow <= 2), 'lower ranges');
ok(many.every((p) => BOOST_TAGS.includes(p!.tag) && p!.url.includes(p!.tag)), 'plan carries its tag');
const yl = boostLine(many[0]!);
ok(!/counts in today's limits/.test(yl) && /no day limits on youtube/.test(yl), 'YouTube line says what holds there');

// Network summary adds the tags up per platform.
const log: NetworkLog = {
  days: {},
  met: {},
  reads: [
    { at: '2026-12-01T10:00:00Z', site: 'tiktok', posts: 100 },
    { at: '2026-12-02T10:00:00Z', site: 'tiktok', tag: 'marketo', posts: 20 },
    { at: '2026-12-09T10:00:00Z', site: 'tiktok', posts: 140 },
  ],
  tags: { 'tiktok|#yuhgo': { state: 'restricted', at: '2026-12-09T10:00:00Z' } },
};
const s = summary(log, [], 30, Date.parse('2026-12-10T10:00:00Z'));
ok(s.tag.tiktok?.posts === 160 && s.tag.tiktok?.tags === 2, `summed ${s.tag.tiktok?.posts}`);
ok(s.tag.tiktok?.weekAgo?.posts === 120, `week ago ${s.tag.tiktok?.weekAgo?.posts}`);
ok(s.tag.tiktok?.paused.join() === '#yuhgo', 'paused shown');

console.log(fails ? `${fails} failed` : 'all OK');
process.exit(fails ? 1 : 0);
