import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { tr } from '../i18n';
import { cls } from '../lib/format';

// Kip's little box on the Kip page (user, 2026-12-12): backgrounds to pick from with a photo button top right, and,
// with Krypt Boost Mode off, no Kip at all: a gravestone that reads RIP / Kip.

export const KIP_BGS = ['glow', 'sunset', 'night', 'beach', 'space', 'grid', 'forest', 'graveyard'] as const;
export type KipBg = (typeof KIP_BGS)[number];
const NAMES: Record<KipBg, string> = { glow: 'Glow', sunset: 'Sunset', night: 'Night', beach: 'Beach', space: 'Space', grid: 'Grid', forest: 'Forest', graveyard: 'Graveyard' };
const KEY = 'kip-bg';

/** The picked background, kept on this computer. */
export function useKipBg(): [KipBg, (b: KipBg) => void] {
  const [bg, setBg] = useState<KipBg>(() => {
    const v = localStorage.getItem(KEY) as KipBg | null;
    return v && (KIP_BGS as readonly string[]).includes(v) ? v : 'glow';
  });
  const set = (b: KipBg): void => {
    localStorage.setItem(KEY, b);
    setBg(b);
  };
  return [bg, set];
}

/** Stars in the same places every time. */
const STARS = Array.from({ length: 34 }, (_, i) => {
  const h = (n: number): number => {
    const x = Math.sin(n * 127.1 + i * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  return { x: h(1) * 90, y: h(2) * 80, r: 0.25 + h(3) * 0.45, o: 0.35 + h(4) * 0.6 };
});

/** One background, filling its box (an SVG, so it is sharp at any size). */
export function KipBackdrop({ bg, className }: { bg: KipBg; className?: string }) {
  return (
    <svg viewBox="0 0 90 130" preserveAspectRatio="xMidYMid slice" className={cls('absolute inset-0 h-full w-full', className)} aria-hidden>
      <defs>
        <linearGradient id={`kb-${bg}`} x1="0" y1="0" x2="0" y2="1">
          {bg === 'glow' && (
            <>
              <stop offset="0" stopColor="#2A1A4A" />
              <stop offset="1" stopColor="#0B0814" />
            </>
          )}
          {bg === 'sunset' && (
            <>
              <stop offset="0" stopColor="#2B2C78" />
              <stop offset="0.55" stopColor="#E9875C" />
              <stop offset="1" stopColor="#FFD39B" />
            </>
          )}
          {bg === 'night' && (
            <>
              <stop offset="0" stopColor="#050A24" />
              <stop offset="1" stopColor="#1C3170" />
            </>
          )}
          {bg === 'beach' && (
            <>
              <stop offset="0" stopColor="#3E8EE6" />
              <stop offset="0.6" stopColor="#BFE3FF" />
              <stop offset="1" stopColor="#BFE3FF" />
            </>
          )}
          {bg === 'space' && (
            <>
              <stop offset="0" stopColor="#020208" />
              <stop offset="1" stopColor="#0E0820" />
            </>
          )}
          {bg === 'grid' && (
            <>
              <stop offset="0" stopColor="#12002A" />
              <stop offset="0.62" stopColor="#5B1A78" />
              <stop offset="1" stopColor="#12002A" />
            </>
          )}
          {bg === 'forest' && (
            <>
              <stop offset="0" stopColor="#9FD6C9" />
              <stop offset="1" stopColor="#3D7A55" />
            </>
          )}
          {bg === 'graveyard' && (
            <>
              <stop offset="0" stopColor="#101421" />
              <stop offset="1" stopColor="#2B3145" />
            </>
          )}
        </linearGradient>
        <radialGradient id={`kg-${bg}`} cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor={bg === 'space' ? '#7A3CFF' : '#8B5CF6'} stopOpacity={bg === 'glow' ? 0.55 : bg === 'space' ? 0.35 : 0} />
          <stop offset="1" stopColor="#8B5CF6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="90" height="130" fill={`url(#kb-${bg})`} />
      <rect width="90" height="130" fill={`url(#kg-${bg})`} />
      {(bg === 'night' || bg === 'space' || bg === 'graveyard') && STARS.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o * (bg === 'graveyard' ? 0.6 : 1)} />)}
      {bg === 'sunset' && (
        <>
          <circle cx="45" cy="84" r="16" fill="#FFE2A8" opacity="0.9" />
          <path d="M0 96 L14 86 L26 92 L40 82 L56 93 L70 85 L90 95 L90 130 L0 130 Z" fill="#5A2E4E" />
        </>
      )}
      {bg === 'night' && (
        <>
          <circle cx="70" cy="18" r="7" fill="#F4F1DA" />
          <circle cx="73" cy="16" r="6" fill="#0B1538" />
          <path d="M0 110 L8 104 L8 96 L16 96 L16 104 L24 100 L24 90 L34 90 L34 106 L46 98 L46 88 L54 88 L54 104 L64 96 L64 92 L74 92 L74 106 L90 100 L90 130 L0 130 Z" fill="#070C22" />
          {[[11, 99], [27, 94], [50, 92], [68, 96]].map(([x, y], i) => <rect key={i} x={x} y={y} width="1.6" height="1.6" fill="#FFC86A" />)}
        </>
      )}
      {bg === 'beach' && (
        <>
          <circle cx="72" cy="20" r="8" fill="#FFF3C4" />
          <rect x="0" y="78" width="90" height="16" fill="#2F8FD8" />
          <path d="M0 80 Q11 78 22 80 T45 80 T68 80 T90 80" stroke="#E6F6FF" strokeWidth="0.8" fill="none" opacity="0.8" />
          <path d="M0 92 Q45 86 90 92 L90 130 L0 130 Z" fill="#F2D49B" />
          <path d="M14 108 Q16 92 22 86" stroke="#7A5230" strokeWidth="1.6" fill="none" />
          <path d="M22 86 q-8 -1 -12 4 M22 86 q7 -3 12 1 M22 86 q-3 -6 -9 -6 M22 86 q3 -6 9 -5" stroke="#2F8A4A" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </>
      )}
      {bg === 'space' && (
        <>
          <circle cx="68" cy="100" r="18" fill="#3A2A6E" />
          <ellipse cx="68" cy="100" rx="28" ry="5" fill="none" stroke="#B9A4FF" strokeWidth="1" opacity="0.7" transform="rotate(-14 68 100)" />
          <circle cx="16" cy="24" r="4" fill="#E86A5A" opacity="0.85" />
        </>
      )}
      {bg === 'grid' && (
        <>
          <circle cx="45" cy="70" r="16" fill="#FF6AB8" opacity="0.85" />
          {[64, 67, 70, 73, 76].map((y, i) => <rect key={i} x="28" y={y} width="34" height={0.9 + i * 0.25} fill="#5B1A78" />)}
          <rect x="0" y="80" width="90" height="50" fill="#14002E" />
          {[82, 85, 89, 95, 103, 114, 128].map((y, i) => <line key={`h${i}`} x1="0" y1={y} x2="90" y2={y} stroke="#FF3EC8" strokeWidth="0.5" opacity="0.8" />)}
          {Array.from({ length: 13 }, (_, i) => <line key={`v${i}`} x1={45 + (i - 6) * 3} y1="80" x2={45 + (i - 6) * 26} y2="130" stroke="#FF3EC8" strokeWidth="0.5" opacity="0.8" />)}
        </>
      )}
      {bg === 'forest' && (
        <>
          {[[6, 70, 1], [22, 64, 1.3], [40, 72, 0.9], [58, 62, 1.4], [78, 68, 1.1]].map(([x, y, k], i) => (
            <path key={i} d={`M${x} ${y} l${-9 * k} ${26 * k} l${18 * k} 0 Z M${x} ${y + 10 * k} l${-11 * k} ${28 * k} l${22 * k} 0 Z`} fill={i % 2 ? '#24573A' : '#2E6A45'} />
          ))}
          <rect x="0" y="104" width="90" height="26" fill="#2B5A3A" />
        </>
      )}
      {bg === 'graveyard' && (
        <>
          <circle cx="20" cy="22" r="8" fill="#E8E6D6" opacity="0.85" />
          <path d="M0 104 Q45 96 90 104 L90 130 L0 130 Z" fill="#1A2A22" />
          {[[8, 98], [74, 97]].map(([x, y], i) => (
            <path key={i} d={`M${x} ${y} v-7 a4 4 0 0 1 8 0 v7 Z`} fill="#3A4152" />
          ))}
          <path d="M60 104 v-14 M56 94 h8" stroke="#3A4152" strokeWidth="1.4" />
        </>
      )}
    </svg>
  );
}

/** Kip with Krypt Boost Mode off: a gravestone. RIP on the first line, Kip on the second; his antenna pokes out of the dirt. */
export function KipGrave() {
  return (
    <svg viewBox="0 0 90 130" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full" role="img" aria-label="RIP Kip">
      {/* The mound and the grass. */}
      <ellipse cx="45" cy="108" rx="30" ry="7" fill="#4A3A2C" />
      <ellipse cx="45" cy="106" rx="24" ry="4.5" fill="#5E4A38" />
      {/* His antenna, sticking out of the dirt. */}
      <line x1="58" y1="104" x2="61" y2="96" stroke="#6E6880" strokeWidth="1.1" strokeLinecap="round" />
      <circle cx="61.4" cy="95.2" r="1.6" fill="#22d3ee" opacity="0.55" />
      {/* The stone. */}
      <path d="M27 104 V62 a18 18 0 0 1 36 0 V104 Z" fill="#8C8FA0" />
      <path d="M29 104 V63 a16 16 0 0 1 32 0 V104 Z" fill="#A4A7B8" />
      <path d="M57 92 l-2 4 l2 2 l-2 5" stroke="#7A7D8E" strokeWidth="0.7" fill="none" />
      <text x="45" y="72" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="11" fill="#4A4D5E" letterSpacing="1">
        RIP
      </text>
      <text x="45" y="88" textAnchor="middle" fontFamily="Georgia, 'Times New Roman', serif" fontWeight="700" fontSize="12" fill="#4A4D5E">
        Kip
      </text>
      {/* A small flower someone left. */}
      <path d="M33 106 q1 -5 2 -7" stroke="#3E7A4A" strokeWidth="0.7" fill="none" />
      <circle cx="35" cy="98.6" r="1.5" fill="#E86A9A" />
      {/* Grass tufts. */}
      {[18, 24, 66, 72].map((x, i) => (
        <path key={i} d={`M${x} 109 l1 -4 l1 4 l1 -3 l1 3`} stroke="#3E6A3A" strokeWidth="0.7" fill="none" />
      ))}
    </svg>
  );
}

/** The photo button top right of the box and its list of backgrounds. */
export function KipBgPicker({ bg, onPick }: { bg: KipBg; onPick: (b: KipBg) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent): void => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', away);
    return () => window.removeEventListener('mousedown', away);
  }, [open]);
  return (
    <div ref={box} className="absolute right-2 top-2 z-10">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={tr('Background')}
        aria-label={tr('Background')}
        className="grid h-7 w-7 place-items-center rounded-lg border border-white/15 bg-black/40 text-white/80 backdrop-blur transition hover:bg-black/60 hover:text-white"
      >
        <ImageIcon className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="absolute right-0 top-9 grid w-[176px] grid-cols-4 gap-1.5 rounded-xl border border-white/10 bg-krypt-panel/95 p-2 shadow-xl backdrop-blur">
          {KIP_BGS.map((b) => (
            <button
              key={b}
              type="button"
              title={tr(NAMES[b])}
              aria-label={tr(NAMES[b])}
              onClick={() => {
                onPick(b);
                setOpen(false);
              }}
              className={cls('relative aspect-[9/13] overflow-hidden rounded-md border transition', b === bg ? 'border-krypt-purple ring-1 ring-krypt-purple' : 'border-white/10 hover:border-white/40')}
            >
              <KipBackdrop bg={b} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
