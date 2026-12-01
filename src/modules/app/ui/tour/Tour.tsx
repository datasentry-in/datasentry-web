'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { runDemoAction } from '../demoActions';
import { preloadClip, useNarrator, type Clip } from './narration';
import { revealTimes } from './readAlong';
import { CARD_GLASS, EDGE, OUTLINE_WIDTH, TourCorner, TourStart } from './TourPanel';
import {
  leaveTour, openTour, readTime, setClock, setTour, useClock, useTourState,
  type TourChapter, type TourState, type TourStep,
} from './state';

export { openTour };
export type { TourAction, TourChapter, TourStep } from './state';

/**
 * A guided tour of the product, after firma.bz's: chapters of steps, each step
 * a card pointed at something on the page with a spotlight around it, narrated
 * by a clip recorded ahead (`clipFor`) with the words fading in as they are
 * spoken, and one panel in the corner — the start, then the outline, then the
 * ending (TourPanel). It plays itself (Autopilot) or the viewer clicks through
 * (Guided). A step can carry an action — fill a form, submit it, publish a
 * notice — run through the page's own handlers (`useDemoAction`), so what the
 * tour does is what a person would.
 *
 * The tour crosses pages and layouts (the console and the client's public
 * pages), so its state lives in the session store (state.ts) and every layout
 * mounts a `Tour` inside its `.demo-root`, outside anything transformed or
 * blurred (which would trap `position: fixed`) — rendered in place, not
 * portalled, since a portal would land in the outgoing page's root on a page
 * change.
 */

type ClipFor = (chapter: string, n: number, step: TourStep) => Clip | null;
type RunStep = TourStep & { chapter: TourChapter; n: number; of: number };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const here = () => window.location.pathname + window.location.search;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
async function until(test: () => boolean, ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return true;
    await sleep(100);
  }
  return test();
}
const visible = (sel: string) => {
  const el = document.querySelector(sel);
  const r = el?.getBoundingClientRect();
  return el && r && r.width > 0 && r.height > 0 ? el : null;
};
const subscribeNothing = () => () => {};
/** Wait for a smooth scroll to come to rest — the page and any side panel — so the card lands on a still page. */
async function scrollSettled(el: Element, ms = 1500) {
  const box = el.closest('aside') ?? null;
  const at = () => `${window.scrollY}:${box?.scrollTop ?? 0}`;
  const end = Date.now() + ms;
  let last = at();
  let still = 0;
  while (Date.now() < end && still < 3) {
    await sleep(60);
    const now = at();
    still = now === last ? still + 1 : 0;
    last = now;
  }
}

export default function Tour({
  chapters, onStart, clipFor, icons, welcome,
}: {
  chapters: TourChapter[];
  /**
   * A localStorage key: on a browser's first visit (the key unset) the start panel opens by itself, on
   * Autopilot with Read aloud on, and the key is set so it never opens unasked again.
   */
  welcome?: string;
  /** Run before a fresh start — e.g. setting the demo's data back to as recorded. */
  onStart?: () => void;
  /** A step's recorded narration, or null for a silent step (the tour then times itself). */
  clipFor?: ClipFor;
  /** Each chapter's icon, by its `icon` name. */
  icons?: Record<string, ReactNode>;
}) {
  const state = useTourState();
  const browser = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const chosen = state.chapters.join(',');
  const steps = useMemo<RunStep[]>(
    () => chapters.filter((c) => chosen.split(',').includes(c.id)).flatMap((c) => c.steps.map((s, n) => ({ ...s, chapter: c, n, of: c.steps.length }))),
    [chapters, chosen],
  );

  // `?tour=<chapter>` opens the start panel offering that chapter — never over a run in progress.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('tour');
    if (want && chapters.some((c) => c.id === want)) setTour((s) => (s.open === 'run' ? {} : { open: 'panel', focus: want, mode: 'auto' }));
  }, [chapters]);

  // A first visit: the start panel opens by itself once the page has eased in — never over anything already
  // open. The key is set when it opens (not on mounting, which a quick remount would spend), so it opens once.
  useEffect(() => {
    if (!welcome) return;
    let first = false;
    try {
      first = localStorage.getItem(welcome) === null;
    } catch {
      /* storage blocked: we couldn't remember having asked, so don't ask */
    }
    if (!first) return;
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(welcome, '1');
      } catch {
        /* ignore */
      }
      setTour((s) => (s.open ? {} : { open: 'panel', focus: null, mode: 'auto', voice: true }));
    }, 700);
    return () => clearTimeout(t);
  }, [welcome]);

  /** Start a run of these chapters: fresh (the demo's data reset first) or carrying on (Resume). */
  const start = (ids: string[], index = 0, fresh = true) => {
    if (fresh) onStart?.();
    setClock(0);
    setTour((s) => ({
      open: 'run', chapters: ids, index, paused: false, resume: null, focus: null,
      // The outline starts folded to its head: the page is what's being shown. A click opens it.
      folded: true,
      // The whole tour from the top clears the checks; one chapter keeps what has been seen.
      seen: fresh && ids.length > 1 && index === 0 ? {} : s.seen,
    }));
  };

  if (!browser || !state.open) return null;
  if (state.open === 'panel') return <TourStart chapters={chapters} icons={icons} state={state} clipFor={clipFor} start={start} />;
  const ending = state.open === 'end';
  const step = steps[Math.min(state.index, steps.length - 1)];
  if (!step) return null;
  return (
    <>
      {/* A new run (another chapter picked mid-run) starts its step afresh, even at the same index: go to its page first. */}
      {!ending && <Runner key={chosen} steps={steps} state={state} clipFor={clipFor} />}
      <TourCorner chapters={chapters} icons={icons} steps={steps} state={state} start={start} target={ending ? undefined : step.target} ending={ending} clipFor={clipFor} />
    </>
  );
}

/* ------------------------------------------------------------------ the step */

function Runner({ steps, state, clipFor }: { steps: RunStep[]; state: TourState; clipFor?: ClipFor }) {
  const router = useRouter();
  const step = steps[state.index];
  const [ready, setReady] = useState<number | null>(null);
  const [acted, setActed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const hole = useRef<HTMLDivElement>(null);
  const dim = useRef<SVGPathElement>(null);
  const showing = ready === state.index;
  const auto = state.mode === 'auto';

  // Get the page ready: go there, run what comes first, wait for the target, bring it into view.
  useEffect(() => {
    let off = false;
    setClock(0);
    (async () => {
      if (step.route && here() !== step.route) {
        router.push(step.route, { scroll: false });
        await until(() => here() === step.route, 10000);
        await sleep(500);
      }
      if (off) return;
      if (step.before) {
        runDemoAction(step.before.action, step.before.arg);
        await sleep(450);
      }
      let el: Element | null = null;
      if (step.target) {
        const sel = step.target;
        await until(() => !!visible(sel), 6000);
        el = visible(sel);
      }
      if (off) return;
      if (el) {
        // A target taller than most of the screen is brought in by its top, clear of the sticky header;
        // anything inside a side panel scrolls within the panel.
        const r = el.getBoundingClientRect();
        const behavior = reduced() ? 'auto' : 'smooth';
        // Clear of the header and any bar a page keeps stuck under it (`data-tour-sticky`).
        const clear = Math.max(56, ...[...document.querySelectorAll('[data-tour-sticky]')].map((e) => e.getBoundingClientRect().bottom)) + 16;
        if (r.height > window.innerHeight * 0.55 && !el.closest('aside')) window.scrollTo({ top: window.scrollY + r.top - clear, behavior });
        else el.scrollIntoView({ block: r.height > window.innerHeight * 0.55 ? 'start' : 'center', behavior });
      }
      if (el) {
        await sleep(120);
        await scrollSettled(el);
      }
      if (!off) setReady(state.index);
    })();
    return () => {
      off = true;
    };
    // Runs when the step changes, and on mounting — the layout on screen after a page change picks the step up.
    // Not on every navigation: a viewer clicking around mid-step is not pulled back.
  }, [state.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch this step's narration while the page gets ready, and the next step's while this one plays,
  // so each card's voice starts as the card shows.
  useEffect(() => {
    if (!state.voice || !clipFor) return;
    for (const s of steps.slice(state.index, state.index + 2)) preloadClip(clipFor(s.chapter.id, s.n, s));
  }, [state.index, state.voice]); // eslint-disable-line react-hooks/exhaustive-deps

  // Count the step as seen once it's on screen — the outline's rings and checks.
  useEffect(() => {
    if (!showing) return;
    const id = step.chapter.id;
    setTour((s) => ({ seen: { ...s.seen, [id]: Math.max(s.seen[id] ?? 0, step.n + 1) } }));
  }, [showing, step]);

  // Keep the spotlight and the card on the target as the page scrolls and resizes.
  useEffect(() => {
    if (!showing) return;
    let raf = 0;
    const frame = () => {
      place(step.target ? visible(step.target) : null, card.current, hole.current, dim.current, step.placement);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [showing, step]);

  // The step's recorded narration, and when each of the card's words is said in it.
  const clip = state.voice && clipFor ? clipFor(step.chapter.id, step.n, step) : null;
  const voice = useNarrator(showing ? `${state.chapters.join()}:${state.index}` : null, clip, state.paused);
  const titleWords = step.title.split(/\s+/).filter(Boolean);
  const bodyWords = step.body.split(/\s+/).filter(Boolean);
  const times = useMemo(
    () => (voice.words?.length ? revealTimes([...titleWords, ...bodyWords], voice.words).slice(titleWords.length) : null),
    [voice.words, step], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const revealing = !!times && ['playing', 'paused'].includes(voice.status);
  const silent = !clip || voice.status === 'blocked' || voice.status === 'failed' || voice.status === 'off';

  // The step clock: the narration's position, or — silent, in Autopilot — the reading time running.
  useEffect(() => {
    if (!showing || silent) return;
    setClock(voice.status === 'done' ? 1 : clip ? voice.time / clip.seconds : 0);
  }, [showing, silent, voice.time, voice.status, clip]);
  useEffect(() => {
    if (!showing || !silent || !auto || state.paused) return;
    const total = readTime(step);
    const began = performance.now();
    const tick = window.setInterval(() => setClock((performance.now() - began) / total), 100);
    return () => clearInterval(tick);
  }, [showing, silent, auto, state.paused, step]);

  const next = async () => {
    if (busy) return;
    setBusy(true);
    if (step.act && acted !== state.index) {
      runDemoAction(step.act.action, step.act.arg);
      setActed(state.index);
      await sleep(step.act.settle ?? 900);
    }
    setBusy(false);
    if (state.index + 1 >= steps.length) setTour({ open: 'end', resume: null });
    else setTour({ index: state.index + 1 });
  };
  const back = () => state.index > 0 && setTour({ index: state.index - 1 });

  // Autopilot: move on once the narration ends — or after a reading time when nothing is spoken, with a
  // longer safety margin while the voice has yet to start or finish, so a stalled voice never stalls the tour.
  useEffect(() => {
    if (!showing || !auto || state.paused) return;
    const wait = silent ? readTime(step) : voice.status === 'done' ? 1200 : clip!.seconds * 1000 + 6000;
    const t = window.setTimeout(() => void next(), wait);
    return () => clearTimeout(t);
  }, [showing, auto, state.paused, state.voice, voice.status, state.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pause when the tab is hidden.
  useEffect(() => {
    const on = () => document.hidden && auto && setTour({ paused: true });
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [auto]);

  if (!showing) return <div className="pointer-events-none fixed inset-0 z-[90]" aria-hidden />;
  const words = step.body.split(/(\s+)/);
  let w = 0;
  const last = state.index + 1 >= steps.length;
  const primary = step.act && acted !== state.index ? step.act.label : last ? 'Finish' : 'Next';

  return (
    <>
      <svg aria-hidden className="pointer-events-none fixed inset-0 z-[90] h-full w-full">
        <path ref={dim} fill="rgba(15,15,15,0.22)" fillRule="evenodd" />
      </svg>
      <div ref={hole} aria-hidden className="pointer-events-none fixed z-[90] rounded-lg outline outline-2 outline-offset-2 outline-[var(--ds-brand)]" />
      <div
        ref={card}
        role="dialog"
        aria-label={`Guided tour — ${step.title}`}
        className={`${CARD_GLASS} ds-pop fixed z-[92] w-[288px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl px-3.5 py-3 text-left`}
      >
        {/* Autopilot: this step's time, running; grey while held */}
        {auto && <StepBar paused={state.paused} />}

        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="mb-0.5 truncate text-[11px] text-[var(--ds-text-3)]">{step.chapter.title}</p>
            <h3 className="text-[13px] font-semibold leading-snug tracking-[-0.01em] text-[var(--ds-text)]">{step.title}</h3>
          </div>
          <button
            type="button"
            onClick={() => setTour({ voice: !state.voice })}
            aria-pressed={state.voice}
            aria-label={state.voice ? 'Stop reading aloud' : 'Read aloud'}
            title={state.voice ? 'Stop reading aloud' : 'Read aloud'}
            className={`-mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-black/5 ${state.voice ? 'text-[var(--ds-accent)]' : 'text-[var(--ds-text-3)]'}`}
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {state.voice
                ? <path d="M2.75 6.25h2.5L8.5 3.5v9L5.25 9.75h-2.5zM11 5.75a3.25 3.25 0 0 1 0 4.5M12.75 4a5.75 5.75 0 0 1 0 8" />
                : <path d="M2.75 6.25h2.5L8.5 3.5v9L5.25 9.75h-2.5zM11 6.25l3 3.5M14 6.25l-3 3.5" />}
            </svg>
          </button>
          <button
            type="button"
            onClick={leaveTour}
            aria-label="Close the tour; resume it from the Tour button"
            className="-mr-1.5 -mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors hover:bg-black/5 hover:text-[var(--ds-text)]"
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
              <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
            </svg>
          </button>
        </div>

        <p className="mt-1 text-[12px] leading-relaxed text-[var(--ds-text-2)]">
          {words.map((tok, i) => {
            if (/^\s+$/.test(tok)) return tok;
            const said = !revealing || (times?.[w++] ?? 0) <= voice.time + 0.05;
            return (
              <span key={i} className={`transition-opacity duration-150 motion-reduce:transition-none ${said ? '' : 'opacity-35'}`}>
                {tok}
              </span>
            );
          })}
        </p>
        {voice.status === 'blocked' && (
          <button type="button" onClick={voice.play} className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ds-accent-hover)] hover:underline">
            <svg viewBox="0 0 16 16" className="h-3 w-3" fill="currentColor" aria-hidden><path d="M5 3.6v8.8L12 8z" /></svg>
            Play the narration
          </button>
        )}

        {/* One row; when the step's action is long, its buttons move to a row of their own, right-aligned. */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          {step.of > 1 && <span className="whitespace-nowrap text-[11px] tabular-nums text-[var(--ds-text-3)]">{step.n + 1} of {step.of}</span>}
          <button type="button" onClick={leaveTour} className="whitespace-nowrap text-[11px] text-[var(--ds-text-3)] underline-offset-2 transition-colors hover:text-[var(--ds-text-2)] hover:underline">
            {state.chapters.length > 1 ? 'Skip tour' : 'Skip'}
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {auto && (
              <button
                type="button"
                onClick={() => setTour({ paused: !state.paused })}
                aria-label={state.paused ? 'Play' : 'Pause'}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ds-text-2)] transition-colors hover:bg-black/5 hover:text-[var(--ds-text)]"
              >
                <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 ${state.paused ? 'text-[var(--ds-accent)]' : ''}`} fill={state.paused ? 'currentColor' : 'none'} stroke={state.paused ? 'none' : 'currentColor'} strokeWidth="1.5" strokeLinecap="round" aria-hidden>
                  <path d={state.paused ? 'M5 3.6v8.8L12 8z' : 'M5.25 3.75v8.5M10.75 3.75v8.5'} />
                </svg>
              </button>
            )}
            {state.index > 0 && (
              <button type="button" onClick={back} className="h-7 whitespace-nowrap rounded-md px-2.5 text-[12px] font-medium text-[var(--ds-text-2)] transition-colors hover:bg-black/5 hover:text-[var(--ds-text)]">Back</button>
            )}
            <button
              type="button"
              onClick={() => void next()}
              disabled={busy}
              className="h-7 whitespace-nowrap rounded-md bg-[var(--ds-accent)] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)] disabled:opacity-60"
            >
              {primary}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

/** Autopilot's bar for this step's time, filling as the narration (or the reading time) runs; grey and "Paused" while held. */
function StepBar({ paused }: { paused: boolean }) {
  const clock = useClock();
  return (
    <div className="mb-2 flex h-3 items-center gap-2">
      <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-black/[0.06]" role="progressbar" aria-label="Time on this step" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clock * 100)}>
        <div className={`h-full rounded-full transition-[width,background-color] duration-100 ease-linear ${paused ? 'bg-black/20' : 'bg-[var(--ds-accent)]'}`} style={{ width: `${clock * 100}%` }} />
      </div>
      {paused && <span className="text-[11px] leading-none text-[var(--ds-text-3)]">Paused</span>}
    </div>
  );
}

/**
 * Put the spotlight round the target and the card beside it — every frame, without React state. A card
 * with no side free sits at the bottom, beside the corner panel rather than over it.
 */
function place(el: Element | null, card: HTMLDivElement | null, hole: HTMLDivElement | null, dim: SVGPathElement | null, prefer?: TourStep['placement']) {
  if (!card || !hole || !dim) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cw = card.offsetWidth;
  const ch = card.offsetHeight;
  if (!el) {
    dim.setAttribute('d', `M0 0H${vw}V${vh}H0Z`);
    Object.assign(hole.style, { left: `${vw / 2}px`, top: `${vh / 2}px`, width: '0px', height: '0px', outlineColor: 'transparent' });
    Object.assign(card.style, { left: `${(vw - cw) / 2}px`, top: `${Math.max(12, (vh - ch) / 2)}px` });
    return;
  }
  const r = el.getBoundingClientRect();
  const pad = 6;
  // The dimmed screen with a rounded hole round the target (even-odd fill).
  const [x, y, w, h, k] = [r.left - pad, r.top - pad, r.width + pad * 2, r.height + pad * 2, 8];
  dim.setAttribute(
    'd',
    `M0 0H${vw}V${vh}H0Z M${x + k} ${y}H${x + w - k}A${k} ${k} 0 0 1 ${x + w} ${y + k}V${y + h - k}A${k} ${k} 0 0 1 ${x + w - k} ${y + h}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + h - k}V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}Z`,
  );
  Object.assign(hole.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, outlineColor: '' });
  if (vw < 640) {
    Object.assign(card.style, { left: '16px', top: `${vh - ch - 16}px` });
    return;
  }
  const gap = 14;
  const fits = {
    bottom: r.bottom + gap + ch < vh - 8,
    top: r.top - gap - ch > 8,
    right: r.right + gap + cw < vw - 8,
    left: r.left - gap - cw > 8,
  };
  const side = ([prefer, 'bottom', 'top', 'right', 'left'] as const).find((s) => s && fits[s]);
  const clampX = (v: number) => Math.min(vw - cw - 12, Math.max(12, v));
  const clampY = (v: number) => Math.min(vh - ch - 12, Math.max(12, v));
  const beside = vw >= 1024 ? EDGE + OUTLINE_WIDTH + 12 : EDGE;
  const pos =
    side === 'bottom' ? { x: clampX(r.left + r.width / 2 - cw / 2), y: r.bottom + gap }
      : side === 'top' ? { x: clampX(r.left + r.width / 2 - cw / 2), y: r.top - gap - ch }
        : side === 'right' ? { x: r.right + gap, y: clampY(r.top + r.height / 2 - ch / 2) }
          : side === 'left' ? { x: r.left - gap - cw, y: clampY(r.top + r.height / 2 - ch / 2) }
            : { x: vw - cw - beside, y: vh - ch - EDGE };
  Object.assign(card.style, { left: `${pos.x}px`, top: `${pos.y}px` });
}
