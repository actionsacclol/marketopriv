import { useEffect, useState, type ReactNode } from 'react';
import { ExtensionDemo } from './ExtensionDemo';
import { CircleAlert, CircleCheck, CircleDashed, Copy, ExternalLink, FolderOpen } from 'lucide-react';
import type { ChromeStatus } from '@shared/types';
import { GhostButton } from './ui';
import { useApp } from '../state/store';
import { cls } from '../lib/format';

// Adding the Krypt Marketo extension to Chrome, step by step, with a live
// check under it: is it in a Chrome profile, is that Chrome talking to the
// hub, is it the version this copy of Marketo ships. Used by the setup wizard
// and the Accounts page. While it is on screen the hub is asked again every
// few seconds, so each line turns green by itself as the user goes.

type Local = ChromeStatus['local'][number];

/** Where Google Chrome is downloaded from. */
export const CHROME_DOWNLOAD_URL = 'https://www.google.com/chrome/';

/** This window runs on a Mac (folder windows, key names and button labels differ there). */
const onMac = (): boolean => /Mac/i.test(navigator.userAgent);

/** A Chrome profile in a picker: its name and the partly hidden email (the hub never hands the window the full one). */
export const chromeLabel = (p: Local): string => (p.email ? `${p.name} · ${p.email}` : p.name);

/** 0.10.0 is newer than 0.9.2: compare number by number. */
const older = (a: string, b: string): boolean => {
  const x = a.split('.').map((n) => parseInt(n, 10) || 0);
  const y = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  }
  return false;
};

export interface ExtensionCheck {
  /** In a Chrome profile on this computer (the picked one, when one is picked). */
  added: boolean;
  /** That Chrome is talking to the hub. */
  connected: boolean;
  /** A connected Chrome is running an older copy than this Marketo ships. */
  outdated: boolean;
  /** Added, connected and current. */
  ready: boolean;
}

/** `dir`: the Chrome profile the user picked for the account ('' or missing = any). */
export function extensionCheck(chrome: ChromeStatus | null | undefined, dir?: string): ExtensionCheck {
  const picked = dir ? chrome?.local.find((p) => p.dir === dir) : undefined;
  const live = (chrome?.profiles.length ?? 0) > 0;
  // An older extension in several Chrome profiles cannot be placed: with the picked one having it, take a live connection as its.
  const connected = picked ? picked.connected || (picked.hasExtension && live && (chrome?.unplaced ?? 0) > 0) : live;
  const added = picked ? picked.hasExtension : connected || !!chrome?.local.some((p) => p.hasExtension);
  const want = chrome?.extensionVersion;
  const outdated = !!want && !!chrome?.profiles.some((p) => p.version && older(p.version, want));
  return { added, connected, outdated, ready: added && connected && !outdated };
}

function Line({ state, children }: { state: 'ok' | 'wait' | 'bad'; children: ReactNode }) {
  const Icon = state === 'ok' ? CircleCheck : state === 'bad' ? CircleAlert : CircleDashed;
  return (
    <div className={cls('flex items-start gap-2 text-xs leading-relaxed', state === 'ok' ? 'text-emerald-300' : state === 'bad' ? 'text-amber-300' : 'text-white/55')}>
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * One written step. `playing`: the animation is showing it now. `done`: Marketo can see it is done in Chrome.
 * `here`: the first step not done yet. Clicking it plays that part of the animation.
 */
function Step({ n, children, playing, done, here, onShow }: { n: number; children: ReactNode; playing?: boolean; done?: boolean; here?: boolean; onShow?: () => void }) {
  return (
    <div className={cls('-mx-2 flex items-start gap-2.5 rounded-lg px-2 py-1.5 transition-colors', playing ? 'bg-krypt-purple/10 ring-1 ring-krypt-purple/40' : here ? 'bg-white/[0.03]' : '')}>
      <button
        onClick={onShow}
        title="Show this step in the animation"
        className={cls(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors',
          done ? 'border-emerald-400 bg-emerald-400 text-black' : playing ? 'border-krypt-purple bg-krypt-purple text-white' : 'border-white/15 text-white hover:border-white/40',
        )}
      >
        {done ? '✓' : n}
      </button>
      <div className="min-w-0 flex-1 space-y-1.5">
        {here && !done && <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-krypt-purple">You are here</div>}
        {children}
      </div>
    </div>
  );
}

const B = ({ children }: { children: ReactNode }) => <span className="font-semibold text-white">{children}</span>;

/** `dir`: the Chrome profile picked for the account; the steps and the checks are then about that one. */
export function ExtensionSetup({ many, dir }: { many?: boolean; dir?: string }) {
  const chrome = useApp((s) => s.chrome);
  const toast = useApp((s) => s.toast);
  // Ask again every few seconds while this is on screen: a Chrome profile that has the extension but is not
  // talking to the hub never announces itself.
  useEffect(() => {
    const ask = (): void => void window.marketo.chrome.status().then((c) => useApp.setState({ chrome: c }));
    ask();
    const t = setInterval(ask, 3000);
    return () => clearInterval(t);
  }, []);

  const check = extensionCheck(chrome, dir);
  const local = chrome?.local ?? [];
  const picked = dir ? local.find((p) => p.dir === dir) : undefined;
  const withIt = local.filter((p) => p.hasExtension);
  const closed = (picked ? [picked] : withIt).filter((p) => p.hasExtension && !p.connected);
  const want = chrome?.extensionVersion;
  const running = chrome?.profiles.map((p) => p.version).filter(Boolean) ?? [];
  const copy = (text: string, done: string): void => void window.marketo.app.copyText(text).then(() => toast('ok', done));
  const open = (d: string): void =>
    void window.marketo.chrome.open(d).then((r) => {
      if (!r.ok) toast('error', r.message ?? 'Could not open Chrome.');
    });
  const mac = onMac();
  // Chrome was not found in any place it installs to, and none is talking to the hub: the steps cannot work yet.
  const [anyway, setAnyway] = useState(false);
  const noChrome = chrome?.chromeInstalled === false && chrome.profiles.length === 0;
  /** The folder's own name, as the folder window shows it ("extension", or "Chrome extension" on a Mac). */
  const folderName = chrome?.extensionDir?.split(/[\\/]/).filter(Boolean).pop() ?? 'extension';
  // The folder path goes on the clipboard at the same time, so step 3 is only a paste.
  const openExtensions = (): void =>
    void window.marketo.chrome.openExtensions(picked?.dir).then(async (r) => {
      if (!r.ok) return toast('error', r.message ?? 'Could not open Chrome.');
      if (chrome?.extensionDir) await window.marketo.app.copyText(chrome.extensionDir).catch(() => undefined);
      toast('ok', `Chrome is opening its extensions page.${chrome?.extensionDir ? ' The folder path is copied too, for step 3.' : ''} If another page shows, paste chrome://extensions into the address bar.`);
    });
  // How far the user really is, from what Chrome wrote in its profile: Developer mode on, extension added, connected.
  const devOn = picked ? !!picked.devMode : local.some((p) => p.devMode);
  const done = [devOn || check.added, devOn || check.added, check.added, check.connected];
  const here = done.findIndex((d) => !d);
  const [playing, setPlaying] = useState(0);
  const [seek, setSeek] = useState<{ step: number; n: number }>();
  const show = (step: number): void => setSeek((s) => ({ step, n: (s?.n ?? 0) + 1 }));
  const stepProps = (i: number) => ({ playing: playing === i, done: done[i], here: here === i, onShow: () => show(i) });

  if (noChrome && !anyway)
    return (
      <div className="space-y-3">
        <Line state="bad">
          <div className="space-y-1.5">
            <div className="text-sm font-semibold text-amber-200">Google Chrome was not found on this computer.</div>
            <div>
              Your accounts run in your own Chrome, so Marketo needs it. {mac ? 'A Mac comes with Safari only. ' : ''}Get Chrome, open it once, and sign in to your accounts there. This card then shows the steps for the extension by itself.
            </div>
          </div>
        </Line>
        <div className="flex flex-wrap gap-2">
          <GhostButton small onClick={() => void window.marketo.app.openExternal(CHROME_DOWNLOAD_URL)}>
            <ExternalLink className="h-3.5 w-3.5" /> Get Google Chrome
          </GhostButton>
          <GhostButton small onClick={() => setAnyway(true)}>
            I have Chrome: show the steps
          </GhostButton>
        </div>
        <p className="text-xs text-krypt-muted">Other browsers (Safari, Firefox) do not work here. Marketo checks again every few seconds.</p>
      </div>
    );

  return (
    <div className="space-y-4">
      <ExtensionDemo mac={mac} folder={chrome?.extensionDir ?? (mac ? '~/Krypt Marketo/Chrome extension' : 'C:\\Program Files\\Krypt Marketo\\extension')} seek={seek} onStep={setPlaying} />
      <div className="space-y-1 text-sm text-white/80">
        <Step n={1} {...stepProps(0)}>
          <p>
            Open <B>Chrome</B>, in {picked ? 'the profile you picked above' : 'the profile where your accounts are signed in'}. Click the address bar, paste <span className="font-mono text-xs text-white">chrome://extensions</span> and press Enter. The first button below tries to do this for you.
          </p>
          <div className="flex flex-wrap gap-2">
            <GhostButton small onClick={openExtensions}>
              <ExternalLink className="h-3.5 w-3.5" /> Open the extensions page
            </GhostButton>
            {picked && (
              <GhostButton small onClick={() => open(picked.dir)}>
                <ExternalLink className="h-3.5 w-3.5" /> Open that Chrome profile
              </GhostButton>
            )}
            <GhostButton small onClick={() => copy('chrome://extensions', "Copied. Paste it into Chrome's address bar.")}>
              <Copy className="h-3.5 w-3.5" /> Copy chrome://extensions
            </GhostButton>
          </div>
        </Step>
        <Step n={2} {...stepProps(1)}>
          <p>
            Turn on <B>Developer mode</B>: the switch at the top right of that page. Three buttons appear at the top left.{devOn && <span className="text-emerald-300"> Marketo sees it is on.</span>}
          </p>
        </Step>
        <Step n={3} {...stepProps(2)}>
          {mac ? (
            <p>
              Press <B>Load unpacked</B>. A folder window opens: press <B>Cmd+Shift+G</B>, paste the folder path, press Enter, then press <B>Select</B> (on some versions it says Open).
            </p>
          ) : (
            <p>
              Press <B>Load unpacked</B>. A folder window opens: click its address bar at the top, paste the folder path, press Enter, then press <B>Select Folder</B>.
            </p>
          )}
          {chrome?.extensionDir ? (
            <>
              <div className="flex flex-wrap gap-2">
                <GhostButton small onClick={() => copy(chrome.extensionDir!, mac ? 'Folder path copied. In the folder window press Cmd+Shift+G and paste it.' : 'Folder path copied. Paste it into the address bar of the folder window.')}>
                  <Copy className="h-3.5 w-3.5" /> Copy the folder path
                </GhostButton>
                <GhostButton small onClick={() => void window.marketo.app.showItemInFolder(chrome.extensionDir!)}>
                  <FolderOpen className="h-3.5 w-3.5" /> Show the folder
                </GhostButton>
              </div>
              <p className="text-xs text-krypt-muted">
                Another way, with Developer mode on: press Show the folder, then drag the <span className="font-semibold text-white/80">{folderName}</span> folder from that window onto the Chrome extensions page and let go.
              </p>
            </>
          ) : (
            <p className="text-xs text-rose-300">The extension folder is missing from this install. Install Marketo again.</p>
          )}
        </Step>
        <Step n={4} {...stepProps(3)}>
          <p>
            <B>Krypt Marketo</B> now shows in Chrome's list, switched on. Leave Chrome open and come back here: the checks below turn green by themselves.
            {many ? ' Accounts in another Chrome profile: do the same there.' : ''}
          </p>
        </Step>
      </div>

      <div className="space-y-1.5 border-t border-white/5 pt-3">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-krypt-muted">Check</div>
        {picked && !picked.hasExtension && withIt.length > 0 ? (
          <Line state="bad">
            The extension is in another Chrome profile, but not in the one you picked above. Do steps 1 to 3 in the picked profile, or pick the other one.
          </Line>
        ) : (
          <Line state={check.added ? 'ok' : 'wait'}>
            {check.added
              ? 'Extension added to Chrome'
              : 'Extension not in Chrome yet (steps 1 to 3). This can take a few seconds to show after you add it.'}
          </Line>
        )}
        <Line state={check.connected ? 'ok' : check.added ? 'bad' : 'wait'}>
          {check.connected ? (
            'Chrome is connected to Marketo'
          ) : check.added ? (
            <div className="space-y-1.5">
              <div>The extension is in Chrome, but that Chrome is not talking to Marketo. It connects a few seconds after that Chrome profile opens. If it is open already, go to chrome://extensions and press the round reload arrow on Krypt Marketo.</div>
              <div className="flex flex-wrap gap-2">
                {closed.slice(0, 1).map((p) => (
                  <GhostButton key={p.dir} small onClick={() => open(p.dir)}>
                    <ExternalLink className="h-3.5 w-3.5" /> Open that Chrome profile
                  </GhostButton>
                ))}
              </div>
            </div>
          ) : (
            'Chrome not connected yet'
          )}
        </Line>
        {check.connected && (
          <Line state={check.outdated ? 'bad' : 'ok'}>
            {check.outdated
              ? `Chrome is running an older copy of the extension (${running.join(', ')}; this Marketo has ${want}). Go to chrome://extensions and press the round reload arrow on Krypt Marketo, or close Chrome fully and open it again. This is needed once: from 1.0 on, the extension reloads itself when Marketo updates.`
              : `Extension is up to date${want ? ` (${want})` : ''}`}
          </Line>
        )}
        {!picked && check.connected && closed.length > 0 && <Line state="wait">{closed.length === 1 ? 'Another Chrome profile has the extension too and is' : `${closed.length} other Chrome profiles have the extension too and are`} not open right now.</Line>}
        {chrome && !chrome.registered && <Line state="bad">Marketo could not tell Chrome where its helper is, so Chrome cannot connect. {chrome.error ?? 'Close Marketo and open it again.'}</Line>}
        {chrome?.registered && chrome.error && <div className="text-xs text-rose-300">{chrome.error}</div>}
        {check.ready && <div className="pt-1 text-xs font-semibold text-emerald-300">All set. Chrome is ready for your accounts.</div>}
      </div>
      <p className="text-xs text-krypt-muted">While your AI is working, Chrome shows a "Krypt Marketo started debugging this browser" bar. That is normal; pressing Cancel on it stops the AI.</p>
    </div>
  );
}
