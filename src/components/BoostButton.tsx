import { useState } from 'react';
import { Frown, Sprout } from 'lucide-react';
import { useApp } from '../state/store';
import { cls } from '../lib/format';
import { BoostGoodbye } from './BoostGoodbye';

/**
 * Krypt Boost Mode (shared/boost.ts): every Marketo account watches, likes and comments on each other's #kryptcc posts
 * a few days a week. On: a glowing purple button that is farming. Off: grey and sad. Lives in Setup; turning it on is one
 * click, turning it off goes through the goodbye pages (BoostGoodbye).
 */
export function BoostButton(): JSX.Element {
  const { db } = useApp();
  const on = db?.settings.kryptBoost !== false;
  const [busy, setBusy] = useState(false);
  const [goodbye, setGoodbye] = useState(false);
  const save = async (v: boolean): Promise<void> => {
    setBusy(true);
    try {
      await window.marketo.db.updateSettings({ kryptBoost: v });
    } finally {
      setBusy(false);
    }
  };
  const flip = async (): Promise<void> => {
    if (on) setGoodbye(true);
    else await save(true);
  };
  return (
    <div className="flex flex-wrap items-center gap-5">
      {goodbye && (
        <BoostGoodbye
          onClose={() => setGoodbye(false)}
          onTurnOff={async () => {
            await save(false);
            setGoodbye(false);
          }}
        />
      )}
      <button
        type="button"
        onClick={() => void flip()}
        disabled={busy}
        aria-pressed={on}
        className={cls('boost-btn relative flex items-center gap-3 overflow-hidden rounded-2xl px-6 py-3.5 text-left transition-all duration-300', on ? 'boost-on text-white' : 'boost-off text-white/45')}
      >
        {on && (
          <span aria-hidden className="boost-sparks pointer-events-none absolute inset-0">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
        <span className={cls('relative flex h-9 w-9 items-center justify-center rounded-xl', on ? 'bg-white/15' : 'bg-white/5')}>
          {on ? <Sprout className="boost-sprout h-5 w-5" /> : <Frown className="h-5 w-5" />}
        </span>
        <span className="relative">
          <span className="block text-[15px] font-bold tracking-tight">Krypt Boost Mode</span>
          <span className={cls('block font-mono text-[11px] uppercase tracking-[0.18em]', on ? 'text-white/85' : 'text-white/35')}>
            {on ? (
              <>
                Farming<span className="boost-dots" />
              </>
            ) : (
              'Off · not farming'
            )}
          </span>
        </span>
      </button>
      <p className="max-w-xl text-xs leading-relaxed text-krypt-muted">
        {on
          ? 'Your accounts visit the Krypt Network tags (#kryptcc, #krypt, #marketo, #kryptmarketo, #marketokrypt, #yuhgo) on YouTube, TikTok, Instagram, Facebook and Pinterest a few days a week and watch, like, save and comment on other Marketo users’ posts, and they do the same on yours, so it grows your accounts too. Each new post carries one of the tags, picked at random, so they find it. It stays light, counts in your daily limits, and a tag a platform restricts is paused there by itself.'
          : 'Off: your accounts skip the Krypt Network tags and your new posts go out without them, so other Marketo users don’t find them. Turn it on and everyone watches, likes and comments on each other’s posts, yours included, which grows your accounts too.'}
      </p>
    </div>
  );
}
