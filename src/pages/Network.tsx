import { useMemo, useState } from 'react';
import { Heart, ArrowDownLeft, ArrowUpRight, MessageCircle, Network as NetworkIcon, Radar, Table2, UserPlus, Bookmark, Eye, BarChart3 } from 'lucide-react';
import type { Site } from '@shared/types';
import { BOOST_SITES, BOOST_TAGS, boostWait } from '@shared/boost';
import { useTagHealth } from '@shared/kryptTag';

const TAGS = BOOST_TAGS.map((t) => `#${t}`).join(' ');
import { postsOnTag, receivedOn, summary, type NetSummary, type Received } from '@shared/network';
import { SITE_LABEL, boostHeldOn, siteOn } from '@shared/warmup';
import { Card, GhostButton, Page, Section } from '../components/ui';
import { useApp } from '../state/store';
import { cls, fmtNum } from '../lib/format';

// Krypt Network (More > Krypt Network): what Krypt Boost Mode did from this install on the network tags. The constellation is
// the creators the accounts met there; the bars are what they gave each day; the tag cards are how big the tags read
// each time an account opened it. Data: Db.network, kept by the hub (shared/network.ts).

/** Platform colours: the dataviz reference palette's dark steps in fixed order (validated on the hub's surface). */
const COLOR: Partial<Record<Site, string>> = { instagram: '#338ced', tiktok: '#e76624', youtube: '#00a888', facebook: '#d28e05', pinterest: '#e24d8b' };
const SITES_SHOWN = BOOST_SITES as Site[];
const RANGES = [7, 30, 90] as const;

function hashOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

export default function NetworkPage() {
  const db = useApp((s) => s.db)!;
  // boostWait below reads which tags are paused.
  useTagHealth(() => db.network?.tags);
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const s = useMemo(() => summary(db.network, db.reels, days), [db.network, db.reels, days]);
  const boostOff = db.settings.kryptBoost === false;
  const given = s.total.likes + s.total.comments + s.total.follows + s.total.saves;
  return (
    <Page title="Krypt Network" subtitle={`Every Marketo install growing each other on ${TAGS}. This is what your accounts gave and found there.`}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          {RANGES.map((r) => (
            <button key={r} onClick={() => setDays(r)} className={cls('rounded-full border px-3 py-1 text-xs transition', days === r ? 'border-krypt-purple/60 bg-krypt-purple/15 text-white' : 'border-white/10 text-krypt-muted hover:text-white')}>
              {`Last ${r} days`}
            </button>
          ))}
          <span className={cls('ml-auto rounded-full border px-3 py-1 text-xs', boostOff ? 'border-amber-400/40 text-amber-200' : 'border-emerald-400/40 text-emerald-200')}>{boostOff ? 'Krypt Boost Mode is off' : 'Krypt Boost Mode is on'}</span>
        </div>

        <Constellation s={s} handles={db.igAccounts.map((a) => a.handle)} />

        <ReceivedRow s={s} />

        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-krypt-muted">
          <ArrowUpRight className="h-3.5 w-3.5 text-krypt-purple" /> Given by your accounts
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Tile icon={NetworkIcon} label="Creators met" value={s.met} sub={s.metNew ? `+${s.metNew} new this week` : 'on the network tags'} />
          <Tile icon={Radar} label="Boost sessions" value={s.total.sessions} sub={`${fmtNum(s.total.watched)} posts watched`} />
          <Tile icon={Heart} label="Likes given" value={s.total.likes} />
          <Tile icon={MessageCircle} label="Comments" value={s.total.comments} />
          <Tile icon={UserPlus} label="Follows" value={s.total.follows} />
          <Tile icon={Bookmark} label="Saves" value={s.total.saves} />
        </div>

        <Section title="What your accounts gave" description={`Likes, comments, follows and saves in Boost sessions, a day a bar, by platform. ${fmtNum(given)} in the last ${days} days.`}>
          <Activity s={s} />
        </Section>

        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <Section title="The network tags on each platform" description={`How big the six tags (${TAGS}) read together, from the latest reading of each one your accounts opened, and the change over about a week. A tag a platform restricts is paused there by itself.`}>
            <TagCards s={s} />
          </Section>
          <Section title="Your posts on the network" description="Your posts on the platforms that carry the network tags, with their latest numbers.">
            <Card className="grid grid-cols-2 gap-4">
              <Mini label="Posts" value={s.mine.posts} />
              <Mini label="Views" value={s.mine.views} />
              <Mini label="Likes" value={s.mine.likes} />
              <Mini label="Comments" value={s.mine.comments} />
            </Card>
          </Section>
        </div>

        <Section title="Boost today" description="Each account boosts on about 4 days in 7 per platform, for 5 to 10 minutes, on one of the six tags, during a run: right away for an account that was already running, partway through its warm-up for a new one.">
          <BoostToday />
        </Section>

        <p className="text-[11px] text-krypt-muted">These numbers are from this computer only: what your accounts did and saw. Other Marketo users' boosts of your posts show up in your posts' own numbers.</p>
      </div>
    </Page>
  );
}

// ── Received (estimated) ─────────────────────────────────────────────────────
function ReceivedRow({ s }: { s: NetSummary }) {
  const db = useApp((st) => st.db)!;
  const rows = useMemo(
    () =>
      SITES_SHOWN.map((site) => {
        const accounts = db.igAccounts.filter((a) => a.status !== 'paused' && siteOn(a, site) && !boostHeldOn(a, site)).length;
        return { site, r: receivedOn(s, site, accounts, postsOnTag(db.reels, site, s.days)) };
      }).filter((x) => x.r.basis !== 'none'),
    [s, db.igAccounts, db.reels],
  );
  const sum = (k: keyof Omit<Received, 'basis' | 'givers'>): number => rows.reduce((n, x) => n + x.r[k], 0);
  const mirror = rows.some((x) => x.r.basis === 'mirror');
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-krypt-muted">
        <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-300" /> Received from the network <span className="rounded-full bg-white/5 px-2 py-0.5 normal-case tracking-normal text-krypt-muted">estimate</span>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile icon={Eye} label="Views" value={sum('views')} approx glow />
        <Tile icon={Heart} label="Likes" value={sum('likes')} approx glow />
        <Tile icon={MessageCircle} label="Comments" value={sum('comments')} approx glow />
        <Tile icon={UserPlus} label="Follows" value={sum('follows')} approx glow />
        <Tile icon={Bookmark} label="Saves" value={sum('saves')} approx glow />
      </div>
      {rows.length > 0 && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-white/75">
          {rows.map(({ site, r }) => (
            <span key={site} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm" style={{ background: COLOR[site] }} />
              {SITE_LABEL[site]}
              <span className="font-mono text-white">{`≈${fmtNum(r.likes + r.comments + r.follows + r.saves)}`}</span>
              <span className="text-krypt-muted">{r.basis === 'tag' ? `from ${r.givers} creators` : 'mirror'}</span>
            </span>
          ))}
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-krypt-muted">
        {rows.length
          ? mirror
            ? 'Estimated: about 70% of Marketo accounts are taken to be boosting, each at your accounts\' rate, and your posts get their share of what the creators you met give. Where #kryptcc has no growth reading yet it shows the mirror (when everyone boosts alike, you get back about 70% of what you give). Your posts\' own numbers have the real totals.'
            : 'Estimated: about 70% of Marketo accounts are taken to be boosting, each at your accounts\' rate, spread over the tag\'s new posts (from how fast the tags grew), and your posts get their share. Your posts\' own numbers have the real totals.'
          : 'Shows once your accounts have posted with a network tag and boosted on that platform in this window.'}
      </p>
    </div>
  );
}

function Tile({ icon: Icon, label, value, sub, approx, glow }: { icon: typeof Heart; label: string; value: number; sub?: string; approx?: boolean; glow?: boolean }) {
  return (
    <Card className={cls('min-w-0', glow && 'ring-1 ring-emerald-400/25')}>
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-krypt-muted">
        <Icon className={cls('h-3.5 w-3.5', glow ? 'text-emerald-300' : 'text-krypt-purple')} /> {label}
      </div>
      <div className={cls('mt-2 font-mono text-2xl font-semibold', glow ? 'text-emerald-100' : 'text-white')}>{approx ? `≈${fmtNum(value)}` : fmtNum(value)}</div>
      {sub && <div className="mt-0.5 truncate text-[11px] text-krypt-muted">{sub}</div>}
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.14em] text-krypt-muted">{label}</div>
      <div className="mt-1 font-mono text-xl text-white">{fmtNum(value)}</div>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {SITES_SHOWN.map((x) => (
        <span key={x} className="flex items-center gap-1.5 text-[11px] text-white/80">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR[x] }} />
          {SITE_LABEL[x]}
        </span>
      ))}
    </div>
  );
}

// ── The constellation ────────────────────────────────────────────────────────
function Constellation({ s, handles }: { s: NetSummary; handles: string[] }) {
  const [hover, setHover] = useState<{ x: number; y: number; text: string; sub: string } | null>(null);
  const W = 900;
  const H = 340;
  const cx = W / 2;
  const cy = H / 2;
  const people = s.people.slice(0, 48);
  const maxN = Math.max(1, ...people.map((p) => p.n));
  const nodes = people.map((p, i) => {
    const ring = i < 16 ? 0 : i < 32 ? 1 : 2;
    const a = hashOf(`${p.site}|${p.handle}`) * Math.PI * 2;
    const r = [95, 128, 158][ring] + hashOf(p.handle) * 14;
    return { p, x: cx + Math.cos(a) * r * 2.55, y: cy + Math.sin(a) * r * 0.95, r: 3.5 + (p.n / maxN) * 5, d: (hashOf(p.handle + 'd') * 4).toFixed(2) };
  });
  const own = handles.slice(0, 8).map((h, i, all) => {
    const a = (i / Math.max(1, all.length)) * Math.PI * 2 - Math.PI / 2;
    return { h, x: cx + Math.cos(a) * 62, y: cy + Math.sin(a) * 30 };
  });
  return (
    <Card padded={false} className="relative overflow-hidden">
      <style>{`
        @keyframes kn-flow { to { stroke-dashoffset: -24; } }
        @keyframes kn-pulse { 0%,100% { opacity: .55; } 50% { opacity: 1; } }
        @keyframes kn-spin { to { transform: rotate(360deg); } }
        .kn-link { stroke-dasharray: 3 9; animation: kn-flow 2.4s linear infinite; }
        .kn-node { animation: kn-pulse 3.2s ease-in-out infinite; }
        .kn-ring { transform-origin: ${cx}px ${cy}px; animation: kn-spin 60s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .kn-link, .kn-node, .kn-ring { animation: none; } }
      `}</style>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-[340px] w-full" role="img" aria-label={`${s.met} creators met on the network tags`}>
        <defs>
          <radialGradient id="kn-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="kn-ring" opacity="0.18">
          {[95, 128, 158].map((r) => (
            <ellipse key={r} cx={cx} cy={cy} rx={r * 2.55} ry={r * 0.95} fill="none" stroke="#ffffff" strokeWidth="1" strokeDasharray="2 10" />
          ))}
        </g>
        {nodes.map((n) => (
          <line key={`l${n.p.site}${n.p.handle}`} className="kn-link" x1={cx} y1={cy} x2={n.x} y2={n.y} stroke={COLOR[n.p.site] ?? '#888'} strokeOpacity="0.35" strokeWidth="1" style={{ animationDelay: `-${n.d}s` }} />
        ))}
        <circle cx={cx} cy={cy} r="90" fill="url(#kn-core)" />
        {own.map((o) => (
          <g key={o.h}>
            <line x1={cx} y1={cy} x2={o.x} y2={o.y} stroke="#c4b5fd" strokeOpacity="0.4" strokeWidth="1" />
            <circle cx={o.x} cy={o.y} r="5" fill="#c4b5fd" onMouseEnter={() => setHover({ x: o.x, y: o.y, text: o.h, sub: 'your account' })} onMouseLeave={() => setHover(null)} />
          </g>
        ))}
        <circle cx={cx} cy={cy} r="20" fill="#1b1430" stroke="#a855f7" strokeWidth="2" />
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#f5f3ff">
          YOU
        </text>
        {nodes.map((n, i) => (
          <g key={`n${n.p.site}${n.p.handle}`} onMouseEnter={() => setHover({ x: n.x, y: n.y, text: `@${n.p.handle.replace(/^@/, '')}`, sub: n.p.n === 1 ? `${SITE_LABEL[n.p.site]} · met once` : `${SITE_LABEL[n.p.site]} · met ${n.p.n} times` })} onMouseLeave={() => setHover(null)}>
            <circle cx={n.x} cy={n.y} r={n.r + 8} fill="transparent" />
            <circle className="kn-node" cx={n.x} cy={n.y} r={n.r} fill={COLOR[n.p.site] ?? '#888'} stroke="#141021" strokeWidth="2" style={{ animationDelay: `-${n.d}s` }} />
            {i < 7 && (
              <text x={n.x} y={n.y - n.r - 5} textAnchor="middle" fontSize="10" fill="#d4d4d8" fillOpacity="0.75">
                @{n.p.handle.replace(/^@/, '')}
              </text>
            )}
          </g>
        ))}
        {!nodes.length && (
          <text x={cx} y={cy + 70} textAnchor="middle" fontSize="13" fill="#a1a1aa">
            {'The creators your accounts meet on the network tags show up here after their first Boost session.'}
          </text>
        )}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-white/15 bg-[#1b1430]/95 px-2.5 py-1.5 text-xs shadow-xl" style={{ left: `${(hover.x / W) * 100}%`, top: `${((hover.y - 10) / H) * 100}%` }}>
          <div className="font-mono text-white">{hover.text}</div>
          <div className="text-[11px] text-krypt-muted">{hover.sub}</div>
        </div>
      )}
      <div className="absolute bottom-3 left-4">
        <Legend />
      </div>
    </Card>
  );
}

// ── Daily bars ───────────────────────────────────────────────────────────────
function Activity({ s }: { s: NetSummary }) {
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const W = 1120;
  const H = 220;
  const padL = 36;
  const padB = 22;
  const padT = 12;
  const n = s.series.length;
  const max = Math.max(4, ...s.series.map((d) => d.total));
  const step = (W - padL) / n;
  const bw = Math.max(2, step - 2);
  const plotH = H - padB - padT;
  const y = (v: number): number => padT + (plotH * (max - v)) / max;
  const ticks = [0, Math.round(max / 2), max];
  const label = (day: string): string => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-3">
        <Legend />
        <GhostButton small className="ml-auto" onClick={() => setTable((t) => !t)}>
          {table ? <BarChart3 className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />} {table ? 'Chart' : 'Table'}
        </GhostButton>
      </div>
      {table ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-krypt-muted">
              <tr>
                <th className="py-1 font-normal">Day</th>
                {SITES_SHOWN.map((x) => (
                  <th key={x} className="py-1 text-right font-normal">
                    {SITE_LABEL[x]}
                  </th>
                ))}
                <th className="py-1 text-right font-normal">All</th>
              </tr>
            </thead>
            <tbody className="font-mono text-white/80">
              {[...s.series].reverse().map((d) => (
                <tr key={d.day} className="border-t border-white/5">
                  <td className="py-1">{label(d.day)}</td>
                  {SITES_SHOWN.map((x) => (
                    <td key={x} className="py-1 text-right">
                      {d.bySite[x] ?? 0}
                    </td>
                  ))}
                  <td className="py-1 text-right text-white">{d.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMinYMid meet" className="block h-[220px] w-full" role="img" aria-label="Actions given in Boost sessions per day">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="#ffffff" strokeOpacity="0.07" />
                <text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#a1a1aa">
                  {t}
                </text>
              </g>
            ))}
            {s.series.map((d, i) => {
              const x = padL + i * step + 1;
              let base = H - padB;
              const segs = SITES_SHOWN.filter((site) => (d.bySite[site] ?? 0) > 0);
              return (
                <g key={d.day} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <rect x={x - 1} y={0} width={step} height={H - padB} fill={hover === i ? '#ffffff' : 'transparent'} fillOpacity={hover === i ? 0.04 : 0} />
                  {segs.map((site, k) => {
                    const v = d.bySite[site]!;
                    const h = Math.max(1, (plotH * v) / max - (k < segs.length - 1 ? 2 : 0));
                    const top = base - h;
                    const last = k === segs.length - 1;
                    const r = Math.min(4, bw / 2, h);
                    const path = last
                      ? `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${base} Z`
                      : `M${x},${base} V${top} H${x + bw} V${base} Z`;
                    base = top - 2;
                    return <path key={site} d={path} fill={COLOR[site]} />;
                  })}
                </g>
              );
            })}
            {[0, Math.floor(n / 2), n - 1].map((i) => (
              <text key={i} x={padL + i * step + step / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="#a1a1aa">
                {label(s.series[i].day)}
              </text>
            ))}
          </svg>
          {hover !== null && (
            <div className="pointer-events-none absolute top-2 z-10 min-w-[150px] rounded-lg border border-white/15 bg-[#1b1430]/95 px-3 py-2 text-xs shadow-xl" style={{ left: `min(calc(${((padL + hover * step) / W) * 100}% + 12px), calc(100% - 170px))` }}>
              <div className="mb-1 text-white">{label(s.series[hover].day)}</div>
              {SITES_SHOWN.map((x) => (
                <div key={x} className="flex items-center gap-2 text-white/80">
                  <span className="h-2 w-2 rounded-sm" style={{ background: COLOR[x] }} />
                  {SITE_LABEL[x]}
                  <span className="ml-auto font-mono">{s.series[hover].bySite[x] ?? 0}</span>
                </div>
              ))}
              <div className="mt-1 flex border-t border-white/10 pt-1 text-white">
                All <span className="ml-auto font-mono">{s.series[hover].total}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ── Tag size cards ───────────────────────────────────────────────────────────
function TagCards({ s }: { s: NetSummary }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
      {SITES_SHOWN.map((site) => {
        const t = s.tag[site];
        const v = t?.posts ?? t?.views;
        const unit = t?.posts !== undefined ? (site === 'youtube' ? 'videos' : site === 'pinterest' ? 'pins' : 'posts') : 'views';
        const before = t?.weekAgo ? (t.posts !== undefined ? t.weekAgo.posts : t.weekAgo.views) : undefined;
        const delta = v !== undefined && before !== undefined ? v - before : null;
        const pts = t?.series ?? [];
        const lo = Math.min(...pts.map((p) => p.v));
        const hi = Math.max(...pts.map((p) => p.v));
        const line = pts.map((p, i) => `${(i / Math.max(1, pts.length - 1)) * 160},${hi === lo ? 18 : 34 - ((p.v - lo) / (hi - lo)) * 32}`).join(' ');
        return (
          <Card key={site} className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-white">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR[site] }} />
              {SITE_LABEL[site]}
              {t?.at && <span className="ml-auto text-[11px] text-krypt-muted">{new Date(t.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
            </div>
            {!!t?.paused.length && <div className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[11px] text-amber-200">{`Paused, read as restricted: ${t.paused.join(' ')}. Looked at again a week later.`}</div>}
            {v !== undefined ? (
              <>
                <div className="font-mono text-2xl text-white">
                  {fmtNum(v)} <span className="text-xs text-krypt-muted">{unit}</span>
                </div>
                <div className="text-[11px] text-krypt-muted">{`${t?.tags ?? 0} of ${BOOST_TAGS.length} tags read so far`}</div>
                <div className="text-[11px] text-krypt-muted">{delta === null ? 'week change shows after a week of readings' : <span className={delta > 0 ? 'text-emerald-300' : 'text-krypt-muted'}>{`${delta > 0 ? '+' : ''}${fmtNum(delta)} in about a week`}</span>}</div>
                {pts.length > 1 && (
                  <svg viewBox="0 0 160 36" preserveAspectRatio="none" className="h-9 w-full" aria-hidden>
                    <polyline points={line} fill="none" stroke={COLOR[site]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                  </svg>
                )}
              </>
            ) : (
              <div className="text-xs text-krypt-muted">{site === 'pinterest' ? 'Not read yet: a tag is read when an account opens it there (Pinterest shows no count).' : 'Not read yet: a tag is read when an account opens it there.'}</div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

// ── Today, per account ───────────────────────────────────────────────────────
function BoostToday() {
  const db = useApp((s) => s.db)!;
  const rows = db.igAccounts.flatMap((a) => SITES_SHOWN.filter((site) => siteOn(a, site)).map((site) => ({ a, site, wait: db.settings.kryptBoost === false ? 'Krypt Boost Mode is off' : boostWait(a, site) })));
  if (!rows.length) return <Card className="text-xs text-krypt-muted">{'No account runs on a platform with the network tags yet.'}</Card>;
  return (
    <Card padded={false} className="divide-y divide-white/5">
      {rows.map(({ a, site, wait }) => {
        const done = !!a.boostDone?.[site] && new Date(a.boostDone[site]!).toDateString() === new Date().toDateString();
        return (
          <div key={`${a.id}${site}`} className="flex items-center gap-3 px-4 py-2 text-sm">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR[site] }} />
            <span className="font-mono text-white">{a.handle}</span>
            <span className="text-xs text-krypt-muted">{SITE_LABEL[site]}</span>
            <span className={cls('ml-auto flex items-center gap-1.5 text-xs', done ? 'text-emerald-300' : wait ? 'text-krypt-muted' : 'text-krypt-purple')}>
              {done ? <Eye className="h-3.5 w-3.5" /> : null}
              {done ? 'boosted today' : wait ? wait.charAt(0).toUpperCase() + wait.slice(1) : 'due this run'}
            </span>
          </div>
        );
      })}
    </Card>
  );
}
