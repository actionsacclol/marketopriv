import { useMemo } from 'react';
import { Brain, Clock, Flame, Snowflake, TrendingDown, TrendingUp } from 'lucide-react';
import type { Reel, Site } from '@shared/types';
import { learnedOn, winners, growthOn, WIN_DAYS, WIN_LIFT, type Learned } from '@shared/learn';
import { copiedLift, followersByStyle, type StyleFollowers } from '@shared/grow';
import { slotText } from '@shared/postTime';
import { timingFor } from '@shared/presets';
import { styleById } from '@shared/styles';
import { HOOK_STYLES } from '@shared/hooks';
import { SITES, SITE_LABEL, linkOn, siteOn } from '@shared/warmup';
import { Card, Toggle } from './ui';
import { useApp } from '../state/store';
import { cls, fmtNum } from '../lib/format';

// Results > What Marketo learned (shared/learn.ts): the self-improving loop made visible. Per platform the best posting
// time, style, hook and length the numbers show so far, what is kept off it, posts that did 2x+ their usual (and
// whether a follow-up was made), and follower growth with stalls.

const lengthOf = (r: Reel): number => timingFor(r.preset, r.fields).total;

function Pick({ label, value, lift, measured, leader }: { label: string; value: string | null; lift?: number; measured?: number; leader?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-[0.14em] text-krypt-muted">{label}</div>
      {value ? (
        <div className="truncate text-sm text-white" title={value}>
          {value}
          {lift !== undefined && <span className="ml-1.5 font-mono text-[11px] text-krypt-muted">{lift.toFixed(1)}x{measured ? ` · ${measured}` : ''}</span>}
          {leader !== undefined && <span className={cls('ml-1.5 rounded-full px-1.5 py-px text-[10px]', leader ? 'bg-emerald-500/15 text-emerald-200' : 'bg-white/5 text-krypt-muted')}>{leader ? 'leader' : 'so far'}</span>}
        </div>
      ) : (
        <div className="text-xs text-krypt-muted">testing</div>
      )}
    </div>
  );
}

function SiteRow({ l, fol }: { l: Learned; fol: StyleFollowers[] }) {
  const style = l.style ? styleById(l.style.id)?.label ?? l.style.id : null;
  const hook = l.hook ? HOOK_STYLES.find((h) => h.id === l.hook!.id)?.name ?? l.hook.id : null;
  const src = l.time.source === 'guess' ? 'starting guess' : l.time.source === 'all' ? 'your accounts' : 'this account';
  return (
    <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 px-4 py-3 md:grid-cols-[120px_1.2fr_1fr_1fr_1fr_1fr]">
      <div className="col-span-2 text-sm font-semibold text-white md:col-span-1">
        {SITE_LABEL[l.site]}
        <div className="text-[11px] font-normal text-krypt-muted">{l.measured} measured</div>
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-[10px] uppercase tracking-[0.14em] text-krypt-muted">
          <Clock className="h-3 w-3" /> Best time
        </div>
        <div className="truncate text-sm text-white">
          {slotText(l.time.slot)}
          <span className={cls('ml-1.5 rounded-full px-1.5 py-px text-[10px]', l.time.source === 'guess' ? 'bg-white/5 text-krypt-muted' : 'bg-emerald-500/15 text-emerald-200')}>{src}</span>
        </div>
      </div>
      <Pick label="Style" value={style} lift={l.style?.lift} measured={l.style?.measured} leader={l.style?.leader} />
      <Pick label="Hook" value={hook} lift={l.hook?.lift} measured={l.hook?.measured} leader={l.hook?.leader} />
      <Pick label="Length" value={l.length?.id ?? null} lift={l.length?.lift} measured={l.length?.measured} leader={l.length?.leader} />
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-[0.14em] text-krypt-muted">Brings followers</div>
        {fol.length ? (
          <div className="truncate text-sm text-white" title={fol.map((f) => `${styleById(f.style)?.label ?? f.style}: ${f.avg} a post over ${f.posts}`).join('\n')}>
            {styleById(fol[0].style)?.label ?? fol[0].style}
            <span className="ml-1.5 font-mono text-[11px] text-krypt-muted">{`${fol[0].avg > 0 ? '+' : ''}${fol[0].avg}/post · ${fol[0].posts}`}</span>
          </div>
        ) : (
          <div className="text-xs text-krypt-muted">testing</div>
        )}
      </div>
      {l.laggards.length > 0 && (
        <div className="col-span-2 text-xs text-rose-200/90 md:col-span-6">
          {`Kept off here: ${l.laggards.map((x) => `${styleById(x.style)?.label ?? x.style} (${x.lift.toFixed(1)}x, ${x.measured})`).join(', ')}`}
        </div>
      )}
    </div>
  );
}

export function LearnedPanel() {
  const db = useApp((s) => s.db)!;
  const { learned, wins, growth, fols, copied } = useMemo(() => {
    const sites = SITES.filter((s) => s !== 'discord' && db.reels.some((r) => linkOn(r, s)));
    return {
      learned: sites.map((s) => learnedOn(db.reels, s, lengthOf, new Set(db.learnUndo ?? []))),
      fols: Object.fromEntries(sites.map((s) => [s, followersByStyle(db, s)])) as Record<string, StyleFollowers[]>,
      copied: copiedLift(db.reels),
      wins: winners(db.reels, sites as Site[], { all: true }).filter((w) => Date.now() - Date.parse(linkOn(w.reel, w.site)?.at ?? '') <= 30 * 86_400_000).slice(0, 8),
      growth: db.igAccounts.flatMap((a) => SITES.filter((s) => s !== 'discord' && siteOn(a, s)).map((s) => ({ a, g: growthOn(db.accounts, db.reels, a, s) }))).filter((x) => x.g.now !== null),
    };
  }, [db.reels, db.accounts, db.igAccounts, db.learnUndo]); // eslint-disable-line react-hooks/exhaustive-deps
  const best = db.settings.postTime !== 'any';
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-3">
        <Brain className="h-5 w-5 text-krypt-purple" />
        <p className="min-w-0 flex-1 text-sm text-white/80">
          {`Every run reads this. Posts wait for each platform's best time when a run will be there; one day in four tries another time so the test keeps learning. A post that does ${WIN_LIFT}x its usual gets a follow-up next run, a style that keeps losing on a platform is kept off it, and a week of flat followers starts a shake-up week. Styles that win (views and followers) get more of the default mix, winners go to the platforms they are not on yet and get a fresh cut after a month, and runs test the patterns of niche videos doing 10x their usual. More > What Marketo changed lists each change with an undo.`}
        </p>
        <label className="flex items-center gap-2 text-sm text-white/80">
          <Toggle on={best} onChange={(v) => void window.marketo.db.updateSettings({ postTime: v ? 'best' : 'any' })} />
          Post at the best time
        </label>
      </Card>
      {copied && (
        <Card className="text-xs text-white/80">{`Copied outlier patterns: ${copied.lift.toFixed(2)}x the account's usual over ${copied.measured} measured posts.`}</Card>
      )}
      {learned.length ? learned.map((l) => <SiteRow key={l.site} l={l} fol={fols[l.site] ?? []} />) : <Card className="text-xs text-krypt-muted">Nothing posted with numbers yet. Each platform fills in as posts get 2 days old and their numbers are read.</Card>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Flame className="h-4 w-4 text-orange-300" /> Winners, last 30 days
          </div>
          {wins.length ? (
            wins.map((w) => {
              const fresh = Date.now() - Date.parse(linkOn(w.reel, w.site)?.at ?? '') <= WIN_DAYS * 86_400_000;
              return (
              <div key={w.reel.id} className="flex items-center gap-2 text-xs">
                <span data-notranslate="" className="min-w-0 flex-1 truncate text-white/85">{w.reel.title}</span>
                <span className="text-krypt-muted">{SITE_LABEL[w.site]}</span>
                <span className="font-mono text-emerald-300">{w.lift.toFixed(1)}x</span>
                <span className={cls('rounded-full px-1.5 py-px text-[10px]', w.done ? 'bg-emerald-500/15 text-emerald-200' : fresh ? 'bg-amber-500/15 text-amber-200' : 'bg-white/5 text-krypt-muted')}>{w.done ? 'followed up' : fresh ? 'follow-up due' : 'not followed up'}</span>
              </div>
              );
            })
          ) : (
            <p className="text-xs text-krypt-muted">{`No post has done ${WIN_LIFT}x its account's usual yet.`}</p>
          )}
        </Card>
        <Card className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <TrendingUp className="h-4 w-4 text-emerald-300" /> Follower growth
          </div>
          {growth.length ? (
            growth.map(({ a, g }) => (
              <div key={`${a.id}${g.site}`} className="flex items-center gap-2 text-xs">
                <span className="font-mono text-white/85">{a.handle}</span>
                <span className="text-krypt-muted">{SITE_LABEL[g.site]}</span>
                <span className="ml-auto font-mono text-white">{fmtNum(g.now!)}</span>
                <span className={cls('w-20 text-right font-mono', g.perDay !== null && g.perDay > 0 ? 'text-emerald-300' : 'text-krypt-muted')}>{g.perDay === null ? '' : `${g.perDay > 0 ? '+' : ''}${g.perDay.toFixed(1)}/day`}</span>
                {g.stalled ? (
                  <span className="flex items-center gap-1 rounded-full bg-sky-500/15 px-1.5 py-px text-[10px] text-sky-200">
                    <Snowflake className="h-3 w-3" /> shake-up week
                  </span>
                ) : g.perDay !== null && g.perDay < 0 ? (
                  <TrendingDown className="h-3.5 w-3.5 text-rose-300" />
                ) : null}
              </div>
            ))
          ) : (
            <p className="text-xs text-krypt-muted">Follower counts fill in as runs read each profile.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
