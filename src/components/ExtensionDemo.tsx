import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Maximize2, Pause, Play, RotateCcw } from "lucide-react";
import { cls } from "../lib/format";

// A short looping animation of adding the extension: Chrome's extensions page drawn simply (not a screenshot), a
// mouse pointer doing each of the four steps, and the step it is on lit up next to it. Made for users who have never
// seen chrome://extensions: they watch it once and copy it. The drawing is 640 x 360 and scaled to the box.

const W = 640;
const H = 360;
/** One loop, in ms. */
const LOOP = 15000;
/** When each step starts in the loop. */
export const DEMO_STEPS = [0, 2600, 4800, 9400] as const;

type Pt = { t: number; x: number; y: number };

/** Where the pointer is at each moment (it eases between these). */
const PATH_WIN: Pt[] = [
  { t: 0, x: 520, y: 300 },
  { t: 300, x: 520, y: 300 },
  { t: 900, x: 230, y: 42 },
  { t: 2300, x: 236, y: 46 },
  { t: 3300, x: 604, y: 77 },
  { t: 4300, x: 600, y: 82 },
  { t: 5300, x: 64, y: 111 },
  { t: 6200, x: 70, y: 116 },
  { t: 6900, x: 360, y: 144 },
  { t: 8100, x: 365, y: 148 },
  { t: 8800, x: 494, y: 282 },
  { t: 9600, x: 498, y: 286 },
  { t: 10600, x: 300, y: 250 },
  { t: LOOP, x: 520, y: 300 },
];
/** The Mac folder window: Cmd+Shift+G opens a "Go to folder" box instead of an address bar. */
const PATH_MAC: Pt[] = PATH_WIN.map((p) =>
  p.t === 6900 || p.t === 8100 ? { ...p, x: 420, y: 230 } : p,
);

/** Clicks: the ring the pointer leaves. */
const CLICKS_WIN = [1000, 3400, 5400, 7000, 8900];
const CLICKS_MAC = [1000, 3400, 5400, 8900];

const ease = (k: number): number =>
  k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
/** 0..1 across [a, b]. */
const span = (t: number, a: number, b: number): number =>
  clamp((t - a) / (b - a));

function pointer(path: Pt[], t: number): { x: number; y: number } {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (t <= b.t) {
      const k = ease(span(t, a.t, b.t));
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
  }
  const last = path[path.length - 1];
  return { x: last.x, y: last.y };
}

/** The step (0-3) playing at this moment of the loop. */
export const demoStepAt = (t: number): number =>
  t >= DEMO_STEPS[3] ? 3 : t >= DEMO_STEPS[2] ? 2 : t >= DEMO_STEPS[1] ? 1 : 0;

const box = (
  x: number,
  y: number,
  w: number,
  h: number,
  extra?: CSSProperties,
): CSSProperties => ({
  position: "absolute",
  left: x,
  top: y,
  width: w,
  height: h,
  ...extra,
});

function Keycap({
  x,
  y,
  children,
  show,
}: {
  x: number;
  y: number;
  children: ReactNode;
  show: number;
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        opacity: show,
        transform: `translate(-50%, -50%) scale(${0.85 + show * 0.15})`,
      }}
      className="pointer-events-none flex w-max items-center whitespace-nowrap gap-1 rounded-md border border-black/20 bg-white px-2 py-1 font-mono text-[13px] font-semibold text-neutral-800 shadow-lg"
    >
      {children}
    </div>
  );
}

function Toggle({ on, x, y }: { on: boolean; x: number; y: number }) {
  return (
    <div
      style={box(x, y, 30, 14)}
      className={cls(
        "rounded-full transition-colors duration-200",
        on ? "bg-[#1a73e8]/60" : "bg-neutral-300",
      )}
    >
      <div
        style={{ ...box(on ? 14 : -1, -2, 18, 18), transition: "left 200ms" }}
        className={cls("rounded-full shadow", on ? "bg-[#1a73e8]" : "bg-white")}
      />
    </div>
  );
}

/** The line under the drawing for each step. */
function caption(step: number, t: number, mac: boolean): string {
  if (step === 0)
    return "Type chrome://extensions in the address bar, press Enter";
  if (step === 1) return "Turn on Developer mode (top right)";
  if (step === 3) return "Krypt Marketo is in the list. Done!";
  if (t < 6300) return "Click Load unpacked (top left)";
  if (t < 8000)
    return mac
      ? "Press Cmd+Shift+G, paste the folder path, press Enter"
      : "Click the address bar, paste the folder path, press Enter";
  return mac ? "Press Select" : "Press Select Folder";
}

/** The picture at one moment of the loop. */
function Scene({
  t,
  mac,
  folder,
  folderName,
}: {
  t: number;
  mac: boolean;
  folder: string;
  folderName: string;
}) {
  const url = "chrome://extensions";
  const typed = url.slice(0, Math.round(span(t, 1100, 2000) * url.length));
  const loaded = t >= 2250;
  const dev = t >= 3450;
  const buttons = span(t, 3600, 3900);
  const dialog = t >= 5600 && t < 9350;
  const dlgIn = span(t, 5600, 5800) - span(t, 9200, 9350);
  // Windows: click the folder window's address bar, Ctrl+V, Enter. Mac: Cmd+Shift+G, paste, Enter.
  const goSheet = mac && t >= 6500;
  const pasted = t >= (mac ? 7300 : 7350);
  const entered = t >= 7900;
  const card = span(t, 9400, 9800);
  const ok = t >= 10300;
  const p = pointer(mac ? PATH_MAC : PATH_WIN, t);
  const clicks = mac ? CLICKS_MAC : CLICKS_WIN;
  const click = clicks.find((c) => t >= c && t < c + 450);
  const ring = click === undefined ? 0 : (t - click) / 450;
  const hot = (a: number, b: number): boolean => t >= a && t < b;

  return (
    <div
      style={{ width: W, height: H }}
      className="relative select-none overflow-hidden rounded-[10px] bg-[#dee1e6] font-sans text-neutral-800"
    >
      {/* Tab strip and toolbar */}
      <div
        style={box(10, 6, 170, 22)}
        className="flex items-center gap-1.5 rounded-t-lg bg-white px-2.5 text-[11px] text-neutral-600"
      >
        <span className="h-3 w-3 rounded-sm bg-neutral-300" />
        <span className="truncate">{loaded ? "Extensions" : "New Tab"}</span>
      </div>
      <div style={box(0, 28, W, 30)} className="bg-white" />
      <div
        style={box(14, 35, 16, 16)}
        className="rounded-full border-2 border-neutral-300"
      />
      <div
        style={box(40, 35, 16, 16)}
        className="rounded-full border-2 border-neutral-300"
      />
      <div
        style={box(84, 33, 500, 21)}
        className={cls(
          "flex items-center rounded-full px-3 text-[12px]",
          hot(1000, 2250) ? "bg-white ring-2 ring-[#1a73e8]" : "bg-[#f1f3f4]",
        )}
      >
        <span className="text-neutral-800">
          {t < 1000 ? (
            <span className="text-neutral-400">
              Search Google or type a URL
            </span>
          ) : (
            typed
          )}
        </span>
        {hot(1000, 2250) && (
          <span className="ml-px h-3.5 w-px animate-pulse bg-neutral-800" />
        )}
      </div>

      {/* The page */}
      <div style={box(0, 58, W, H - 58)} className="bg-[#f8f9fa]" />
      {loaded && (
        <>
          <div
            style={box(0, 58, W, 40)}
            className="flex items-center border-b border-neutral-200 bg-white px-4"
          >
            <span className="text-[15px] font-medium text-neutral-800">
              Extensions
            </span>
            <span
              style={box(210, 9, 210, 22)}
              className="rounded-full bg-[#f1f3f4] px-3 text-[11px] leading-[22px] text-neutral-400"
            >
              Search extensions
            </span>
            <span
              style={box(484, 13, 100, 14)}
              className={cls(
                "text-[11px]",
                hot(2600, 4800)
                  ? "font-semibold text-[#1a73e8]"
                  : "text-neutral-600",
              )}
            >
              Developer mode
            </span>
            <Toggle on={dev} x={588} y={13} />
          </div>
          {dev && (
            <div
              style={{
                ...box(0, 98, W, 30),
                opacity: buttons,
                transform: `translateY(${(1 - buttons) * -6}px)`,
              }}
              className="overflow-hidden border-b border-neutral-200 bg-white"
            >
              {[
                ["Load unpacked", 12, 98],
                ["Pack extension", 118, 102],
                ["Update", 228, 60],
              ].map(([label, x, w]) => (
                <span
                  key={label as string}
                  style={box(x as number, 5, w as number, 20)}
                  className={cls(
                    "rounded border text-center text-[11px] leading-[18px]",
                    label === "Load unpacked" && hot(4800, 5700)
                      ? "border-[#1a73e8] bg-[#1a73e8] font-semibold text-white"
                      : "border-neutral-300 text-[#1a73e8]",
                  )}
                >
                  {label}
                </span>
              ))}
            </div>
          )}
          {card > 0 && (
            <div
              style={{
                ...box(16, 142, 250, 104),
                opacity: card,
                transform: `scale(${0.94 + card * 0.06})`,
              }}
              className="rounded-lg border border-neutral-200 bg-white p-3 shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#7c3aed] to-[#c026d3] text-[13px] font-bold text-white">
                  K
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold">Krypt Marketo</div>
                  <div className="text-[10px] text-neutral-500">
                    Runs your accounts for Marketo
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center text-[11px] text-[#1a73e8]">
                <span>Details</span>
                <span className="ml-3">Remove</span>
                <span className="relative ml-auto h-[14px] w-[30px]">
                  <Toggle on x={0} y={0} />
                </span>
              </div>
            </div>
          )}
          {ok && (
            <div
              style={box(286, 172, 280, 40)}
              className="flex items-center gap-2 rounded-lg bg-emerald-600 px-3 text-[12px] font-semibold text-white shadow-lg"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[12px] text-emerald-600">
                ✓
              </span>
              Done. Marketo turns green by itself.
            </div>
          )}
        </>
      )}

      {/* The folder window Load unpacked opens */}
      {dialog && (
        <div
          style={{
            ...box(150, 104, 460, 198),
            opacity: dlgIn,
            transform: `scale(${0.96 + dlgIn * 0.04})`,
          }}
          className="rounded-lg border border-neutral-300 bg-white shadow-2xl"
        >
          <div className="flex h-7 items-center border-b border-neutral-200 px-3 text-[11px] text-neutral-600">
            {mac
              ? "Choose the extension folder"
              : "Select the extension directory"}
          </div>
          {!mac && (
            <div
              style={box(12, 34, 436, 22)}
              className={cls(
                "flex items-center overflow-hidden rounded border px-2 text-[11px]",
                hot(7000, 7950)
                  ? "border-[#1a73e8] ring-1 ring-[#1a73e8]"
                  : "border-neutral-300",
              )}
            >
              <span className="truncate font-mono text-neutral-700">
                {pasted ? folder : "This PC › Downloads"}
              </span>
            </div>
          )}
          <div
            style={box(12, mac ? 38 : 64, 436, mac ? 118 : 92)}
            className="space-y-1 overflow-hidden rounded border border-neutral-200 p-2 text-[11px] text-neutral-600"
          >
            {(entered
              ? [folderName]
              : ["Documents", "Downloads", "Pictures"]
            ).map((n) => (
              <div
                key={n}
                className={cls(
                  "flex items-center gap-2 rounded px-1.5 py-0.5",
                  entered && "bg-[#1a73e8]/15 text-neutral-900",
                )}
              >
                <span className="h-3 w-4 rounded-sm bg-amber-400" />
                {n}
              </div>
            ))}
          </div>
          {goSheet && (
            <div
              style={{
                ...box(70, 70, 320, 64),
                opacity: span(t, 6500, 6700) * (1 - span(t, 7900, 8000)),
              }}
              className="rounded-lg border border-neutral-300 bg-neutral-50 p-2.5 shadow-xl"
            >
              <div className="text-[10px] font-semibold text-neutral-600">
                Go to the folder:
              </div>
              <div className="mt-1 truncate rounded border border-[#1a73e8] bg-white px-2 py-0.5 font-mono text-[11px] text-neutral-700">
                {pasted ? folder : ""}
              </div>
            </div>
          )}
          <div
            style={box(12, 166, 280, 22)}
            className="truncate text-[11px] leading-[22px] text-neutral-500"
          >
            {mac ? (
              ""
            ) : (
              <>
                Folder:{" "}
                <span className="text-neutral-800">
                  {entered ? folderName : ""}
                </span>
              </>
            )}
          </div>
          <span
            style={box(300, 166, 90, 24)}
            className={cls(
              "rounded text-center text-[11px] font-semibold leading-[24px]",
              hot(8100, 9350)
                ? "bg-[#1a73e8] text-white ring-2 ring-[#1a73e8]/40"
                : "bg-[#1a73e8]/85 text-white",
            )}
          >
            {mac ? "Select" : "Select Folder"}
          </span>
          {!mac && (
            <span
              style={box(398, 166, 50, 24)}
              className="rounded border border-neutral-300 text-center text-[11px] leading-[22px] text-neutral-600"
            >
              Cancel
            </span>
          )}
        </div>
      )}

      {/* Keys pressed */}
      <Keycap
        x={330}
        y={88}
        show={span(t, 2000, 2100) * (1 - span(t, 2400, 2550))}
      >
        Enter
      </Keycap>
      {mac ? (
        <>
          <Keycap
            x={380}
            y={236}
            show={span(t, 6300, 6400) * (1 - span(t, 6900, 7000))}
          >
            ⌘ Cmd + ⇧ Shift + G
          </Keycap>
          <Keycap
            x={380}
            y={236}
            show={span(t, 7100, 7200) * (1 - span(t, 7500, 7600))}
          >
            ⌘ Cmd + V
          </Keycap>
          <Keycap
            x={380}
            y={236}
            show={span(t, 7700, 7800) * (1 - span(t, 8100, 8200))}
          >
            Enter
          </Keycap>
        </>
      ) : (
        <>
          <Keycap
            x={380}
            y={236}
            show={span(t, 7150, 7250) * (1 - span(t, 7550, 7650))}
          >
            Ctrl + V
          </Keycap>
          <Keycap
            x={380}
            y={236}
            show={span(t, 7700, 7800) * (1 - span(t, 8100, 8200))}
          >
            Enter
          </Keycap>
        </>
      )}

      {/* What is happening, in big letters (the drawing is small in narrow places) */}
      <div
        style={box(0, H - 40, W, 40)}
        className="flex items-center gap-2.5 bg-neutral-900/90 px-4 text-[16px] font-semibold text-white"
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#a855f7] text-[13px]">
          {demoStepAt(t) + 1}
        </span>
        <span className="truncate">{caption(demoStepAt(t), t, mac)}</span>
      </div>

      {/* The pointer and its click ring */}
      {ring > 0 && (
        <div
          style={{
            ...box(p.x - 14, p.y - 14, 28, 28),
            opacity: 1 - ring,
            transform: `scale(${0.4 + ring})`,
          }}
          className="pointer-events-none rounded-full border-2 border-[#e8710a]"
        />
      )}
      <svg
        style={{
          ...box(p.x - 2, p.y - 1, 18, 24),
          filter: "drop-shadow(0 1px 1px rgba(0,0,0,.35))",
        }}
        viewBox="0 0 18 24"
        className="pointer-events-none"
      >
        <path
          d="M1 1 L1 19 L5.5 14.5 L8.5 22 L11.5 20.8 L8.6 13.6 L15 13.6 Z"
          fill="white"
          stroke="black"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

/**
 * `seek`: a step (0-3) to jump to, with a nonce so the same step can be picked again. `onStep`: the step playing now,
 * for lighting up the matching line of the written steps.
 */
export function ExtensionDemo({
  mac,
  folder,
  seek,
  onStep,
}: {
  mac: boolean;
  folder: string;
  seek?: { step: number; n: number };
  onStep?: (step: number) => void;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [t, setT] = useState(0);
  const [paused, setPaused] = useState(false);
  const base = useRef(performance.now());
  const pausedAt = useRef(0);
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const folderName = folder.split(/[\\/]/).filter(Boolean).pop() ?? "extension";

  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The clock: a frame at a time while playing and the window is in view.
  useEffect(() => {
    if (paused) return;
    let raf = 0;
    let last = 0;
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      if (document.hidden || now - last < 33) return;
      last = now;
      // Reduced motion: each step's finished picture, one after the other, without the movement.
      const raw = (now - base.current) % LOOP;
      setT(reduced ? (DEMO_STEPS[demoStepAt(raw) + 1] ?? LOOP) - 200 : raw);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, reduced]);

  useEffect(() => {
    if (!seek) return;
    base.current = performance.now() - DEMO_STEPS[seek.step];
    pausedAt.current = DEMO_STEPS[seek.step];
    setT(DEMO_STEPS[seek.step]);
    setPaused(false);
  }, [seek]);

  const step = demoStepAt(t);
  useEffect(() => onStep?.(step), [step, onStep]);

  const toggle = (): void => {
    if (paused) base.current = performance.now() - pausedAt.current;
    else pausedAt.current = t;
    setPaused(!paused);
  };

  const [big, setBig] = useState(false);
  const view = (k: number) => (
    <div
      className="relative w-full overflow-hidden rounded-xl border border-white/10"
      style={{ height: H * k }}
    >
      <div
        style={{
          width: W,
          height: H,
          transform: `scale(${k})`,
          transformOrigin: "0 0",
        }}
      >
        <Scene t={t} mac={mac} folder={folder} folderName={folderName} />
      </div>
      <div
        className="absolute bottom-0 left-0 h-0.5 bg-krypt-purple/80"
        style={{ width: `${(t / LOOP) * 100}%` }}
      />
    </div>
  );
  const bigK =
    Math.min(
      1000,
      window.innerWidth * 0.9,
      (window.innerHeight * 0.8 * W) / H,
    ) / W;
  return (
    <div className="space-y-1.5">
      {big &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-black/80 backdrop-blur-sm"
            onClick={() => setBig(false)}
          >
            <div
              style={{ width: W * bigK }}
              onClick={(e) => e.stopPropagation()}
            >
              {view(bigK)}
            </div>
            <button className="text-sm text-white/70 hover:text-white">
              Close (click anywhere)
            </button>
          </div>,
          document.body,
        )}
      <div
        ref={outer}
        className="relative w-full overflow-hidden rounded-xl border border-white/10"
        style={{ height: H * scale }}
      >
        <div
          style={{
            width: W,
            height: H,
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
          }}
        >
          <Scene t={t} mac={mac} folder={folder} folderName={folderName} />
        </div>
        <div
          className="absolute bottom-0 left-0 h-0.5 bg-krypt-purple/80"
          style={{ width: `${(t / LOOP) * 100}%` }}
        />
      </div>
      <div className="flex items-center gap-3 text-[11px] text-krypt-muted">
        <button
          onClick={toggle}
          className="inline-flex items-center gap-1 hover:text-white"
        >
          {paused ? (
            <Play className="h-3 w-3" />
          ) : (
            <Pause className="h-3 w-3" />
          )}{" "}
          {paused ? "Play" : "Pause"}
        </button>
        <button
          onClick={() => {
            base.current = performance.now();
            pausedAt.current = 0;
            setT(0);
            setPaused(false);
          }}
          className="inline-flex items-center gap-1 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" /> From the start
        </button>
        <button
          onClick={() => setBig(true)}
          className="inline-flex items-center gap-1 font-semibold text-krypt-purple hover:underline"
        >
          <Maximize2 className="h-3 w-3" /> Make it bigger
        </button>
        <span className="ml-auto text-right">
          A drawing of Chrome's page. Click a step number to see it again.
        </span>
      </div>
    </div>
  );
}
