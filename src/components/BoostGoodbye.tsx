import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { tr } from '../i18n';
import { GhostButton } from './ui';

// Turning Krypt Boost Mode off (user, 2026-12-12): four pages, each with a line to type, and Kip sadder on every one;
// the fifth is Kip crying on the floor in a dark room, with the button that really turns it off. "Keep it on" is on
// every page and closes it with nothing changed.

/** The lines to type, in the user's words. */
const LINES = [
  'I understand that disabling Krypt mode slows my growth massively',
  'I understand that turning off Krypt mode is cringe',
  'I understand that disabling Krypt mode stops supporting Krypt and my fellow users',
  'I understand that if I turn off Krypt mode my accounts will grow slower and that Marketo will improve less',
];
/** What Kip says on each page. */
const KIP_SAYS = ['wait... you want to turn it off?', 'but we were farming together', 'ok. i will tell the others.', 'it is fine. i am fine.', '...'];

/** Typed close enough: case, punctuation and spacing do not matter. */
const same = (a: string, b: string): boolean => {
  const n = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return n(a) === n(b);
};

/** Kip, sadder with every mood (0 worried ... 4 crying on the floor). */
export function SadKip({ mood }: { mood: number }): JSX.Element {
  const floor = mood >= 4;
  // Purple fading to grey as he gets sadder.
  const body = ['#a855f7', '#9b5fd6', '#8b6cb5', '#7a6f8f', '#6b6478'][Math.min(mood, 4)];
  const brow = [6, 10, 14, 16, 18][Math.min(mood, 4)];
  const frown = [2, 6, 10, 13, 15][Math.min(mood, 4)];
  const droop = [0, 10, 22, 34, 40][Math.min(mood, 4)];
  const kip = (
    <g>
      {/* antenna, drooping */}
      <path d={`M100 52 Q ${100 + droop * 0.4} ${30 + droop * 0.5} ${100 + droop} ${28 + droop}`} stroke={body} strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx={100 + droop} cy={28 + droop} r="8" fill={mood >= 3 ? '#57506a' : '#f0abfc'} />
      {/* body */}
      <rect x="45" y="50" width="110" height="105" rx="48" fill={body} />
      <ellipse cx="100" cy="150" rx="40" ry="6" fill="#000" opacity="0.15" />
      {/* eyes */}
      <ellipse cx="78" cy="98" rx="15" ry={mood >= 3 ? 12 : 17} fill="#fff" />
      <ellipse cx="122" cy="98" rx="15" ry={mood >= 3 ? 12 : 17} fill="#fff" />
      <circle cx="78" cy={102 + mood} r="7" fill="#1e1b2e" />
      <circle cx="122" cy={102 + mood} r="7" fill="#1e1b2e" />
      <circle cx="81" cy={99 + mood} r="2.2" fill="#fff" />
      <circle cx="125" cy={99 + mood} r="2.2" fill="#fff" />
      {/* brows, inner ends up */}
      <path d={`M62 ${80 - brow * 0.2} L90 ${80 - brow}`} stroke="#1e1b2e" strokeWidth="4" strokeLinecap="round" />
      <path d={`M138 ${80 - brow * 0.2} L110 ${80 - brow}`} stroke="#1e1b2e" strokeWidth="4" strokeLinecap="round" />
      {/* mouth */}
      <path d={`M84 ${132 + frown * 0.3} Q100 ${132 - frown} 116 ${132 + frown * 0.3}`} stroke="#1e1b2e" strokeWidth="4" fill="none" strokeLinecap="round" />
      {mood >= 1 && <path d="M118 112 q3 6 0 9 q-3 -3 0 -9" fill="#93c5fd" opacity={mood >= 2 ? 1 : 0.7} />}
      {mood >= 3 && (
        <>
          <rect className="kip-tear" x="71" y="112" width="5" height="34" rx="2.5" fill="#93c5fd" />
          <rect className="kip-tear kip-tear-2" x="124" y="112" width="5" height="34" rx="2.5" fill="#93c5fd" />
        </>
      )}
    </g>
  );
  if (!floor)
    return (
      <svg viewBox="0 0 200 180" className={`kip-sad h-44 w-44 ${mood >= 2 ? 'kip-shiver' : ''}`} aria-hidden>
        {kip}
      </svg>
    );
  // On the floor, in the dark, under one weak lamp.
  return (
    <svg viewBox="0 0 320 200" className="h-56 w-full max-w-md" aria-hidden>
      <defs>
        <radialGradient id="kip-lamp" cx="50%" cy="0%" r="90%">
          <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#fef3c7" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill="#050308" />
      <path d="M150 0 L170 0 L250 200 L70 200 Z" fill="url(#kip-lamp)" className="kip-flicker" />
      <rect x="0" y="176" width="320" height="24" fill="#0c0912" />
      <ellipse cx="160" cy="184" rx="70" ry="7" fill="#93c5fd" opacity="0.35" className="kip-puddle" />
      <g transform="translate(160 186) rotate(-10) scale(0.62 0.52) translate(-100 -155)">{kip}</g>
      <rect className="kip-tear" x="133" y="160" width="3" height="22" rx="1.5" fill="#93c5fd" />
      <rect className="kip-tear kip-tear-2" x="162" y="155" width="3" height="26" rx="1.5" fill="#93c5fd" />
    </svg>
  );
}

export function BoostGoodbye({ onClose, onTurnOff }: { onClose: () => void; onTurnOff: () => Promise<void> }): JSX.Element {
  const [page, setPage] = useState(0);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const last = page >= LINES.length;
  const want = last ? '' : tr(LINES[page]);
  const ok = !last && same(typed, want);
  useEffect(() => {
    setTyped('');
    input.current?.focus();
  }, [page]);
  useEffect(() => {
    const esc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const next = (): void => {
    if (ok) setPage((p) => p + 1);
  };
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className={`w-full max-w-lg rounded-3xl border p-7 shadow-2xl transition-colors duration-700 ${last ? 'border-white/5 bg-[#050308]' : 'border-white/10 bg-[#141020]'}`}>
        <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/35">
          {tr('Turning off Krypt Boost Mode')} · {Math.min(page + 1, LINES.length + 1)}/{LINES.length + 1}
        </div>
        <div className="flex flex-col items-center py-3">
          <SadKip mood={page} />
          <div className={`mt-2 rounded-2xl px-4 py-2 text-sm italic ${last ? 'text-white/40' : 'bg-white/5 text-white/80'}`}>{tr(KIP_SAYS[page])}</div>
        </div>
        {!last ? (
          <>
            <p className="mt-3 text-sm text-white/70">{tr('Type this to continue:')}</p>
            <p className="mt-1 select-none rounded-xl bg-white/5 px-3 py-2 text-sm font-semibold text-white" data-notranslate="">
              {want}
            </p>
            <input
              ref={input}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') next();
              }}
              className="input mt-3 w-full"
              aria-label={tr('Type this to continue:')}
            />
          </>
        ) : (
          <p className="mt-2 text-center text-sm text-white/45">{tr('Kip is on the floor. You can still keep it on.')}</p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={onClose} className="boost-on rounded-xl px-5 py-2.5 text-sm font-bold text-white">
            {tr('Keep it on')}
          </button>
          {!last ? (
            <GhostButton onClick={next} disabled={!ok}>
              {tr('Next')}
            </GhostButton>
          ) : (
            <GhostButton
              destructive
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void onTurnOff().finally(() => setBusy(false));
              }}
            >
              {tr('Turn off Krypt Boost Mode')}
            </GhostButton>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
