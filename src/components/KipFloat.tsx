import { useEffect, useRef, useState } from 'react';
import { Maximize2, MessageCircle, Minus, Send, Square } from 'lucide-react';
import { Steps } from '../pages/Kip';
import { useKipDraft } from '../lib/kipDraft';
import { cls } from '../lib/format';
import { useApp } from '../state/store';
import { AutoTextarea } from './AutoTextarea';
import { AttachButton, AttachChips, useFileDrop } from './KipAttach';
import { useKipFiles, withFiles } from '../lib/kipFiles';

// Kip in a corner: a round button on every page but Kip's own that opens a small chat with him, the same
// conversation and the same half-typed message as the Kip page, so the user can look something up on another page
// and keep talking. The panel stays open across pages until it is closed.

const OPEN_KEY = 'kip-float-open';

export function KipFloat() {
  const page = useApp((s) => s.page);
  const go = useApp((s) => s.go);
  const kip = useApp((s) => s.kip);
  const [open, setOpenRaw] = useState(() => {
    try {
      return localStorage.getItem(OPEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const setOpen = (v: boolean): void => {
    setOpenRaw(v);
    try {
      localStorage.setItem(OPEN_KEY, v ? '1' : '0');
    } catch {
      /* storage off */
    }
  };
  const [text, setText] = useKipDraft();
  const steps = kip?.steps ?? [];
  const busy = !!kip?.busy;
  const ready = !!kip?.available;
  // A dot on the button when he answered while the panel was closed.
  const seen = useRef(steps.length);
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    if (open) {
      seen.current = steps.length;
      setUnread(false);
    } else if (steps.length > seen.current && steps[steps.length - 1]?.role === 'assistant') setUnread(true);
  }, [open, steps.length, steps]);
  const input = useRef<HTMLTextAreaElement>(null);
  const files = useKipFiles();
  const drop = useFileDrop();
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  if (page === 'kip') return null;
  const reading = files.some((f) => f.state === 'reading');
  const haveFiles = files.some((f) => f.state === 'ready');

  const send = (): void => {
    const say = text.trim();
    if ((!say && !haveFiles) || busy || !ready || reading) return;
    setText('');
    void window.marketo.kip.send(withFiles(say));
  };

  return (
    <>
      {open && (
        <div {...(ready ? drop.bind : {})} className={cls('fixed bottom-24 right-6 z-40 flex h-[560px] max-h-[calc(100vh-140px)] w-[400px] max-w-[calc(100vw-48px)] flex-col overflow-hidden rounded-2xl border bg-krypt-panel/95 shadow-2xl backdrop-blur-xl', drop.over ? 'border-krypt-purple' : 'border-white/15')}>
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
            <span className={cls('h-2 w-2 rounded-full', busy ? 'animate-pulse bg-krypt-purple' : ready ? 'bg-emerald-400' : 'bg-white/25')} />
            <div className="flex-1 text-sm font-semibold text-white">Kip</div>
            <button aria-label="Open the Kip page" title="Open the Kip page" onClick={() => go('kip')} className="rounded-md p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button aria-label="Minimize" title="Minimize" onClick={() => setOpen(false)} className="rounded-md p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-3">
            {!ready ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-sm text-krypt-muted">
                Kip is not set up yet.
                <button className="text-white underline-offset-2 hover:underline" onClick={() => go('kip')}>
                  Set him up
                </button>
              </div>
            ) : steps.length === 0 ? (
              <div className="flex h-full items-center justify-center px-6 text-center text-sm text-krypt-muted">Ask Kip anything while you look around the hub: how it works, or to do something in it.</div>
            ) : (
              <Steps steps={steps} busy={busy} />
            )}
          </div>
          <AttachChips className="border-t border-white/10 px-3 pt-2" />
          <div className="flex items-end gap-2 border-t border-white/10 p-3">
            <AttachButton small disabled={!ready} />
            <AutoTextarea
              ref={input}
              className="input min-h-[42px] flex-1 resize-none text-sm"
              maxRows={10}
              placeholder={ready ? 'Message Kip…' : 'Kip is not ready yet'}
              value={text}
              disabled={!ready}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            {busy ? (
              <button aria-label="Stop" onClick={() => void window.marketo.kip.stop()} className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-white/15 text-white/80 hover:bg-white/10">
                <Square className="h-4 w-4" />
              </button>
            ) : (
              <button aria-label="Send" onClick={send} disabled={!ready || reading || (!text.trim() && !haveFiles)} className="flex h-[42px] w-[42px] items-center justify-center rounded-xl bg-krypt-purple text-white hover:brightness-110 disabled:opacity-40">
                <Send className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
      <button
        aria-label={open ? 'Hide Kip' : 'Talk to Kip'}
        title={open ? 'Hide Kip' : 'Talk to Kip'}
        onClick={() => setOpen(!open)}
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-krypt-purple to-fuchsia-500 text-white shadow-xl shadow-black/40 transition hover:scale-105"
      >
        <MessageCircle className="h-6 w-6" />
        {(unread || (busy && !open)) && <span className={cls('absolute right-1 top-1 h-3 w-3 rounded-full border-2 border-krypt-panel', busy ? 'animate-pulse bg-amber-300' : 'bg-emerald-400')} />}
      </button>
    </>
  );
}
