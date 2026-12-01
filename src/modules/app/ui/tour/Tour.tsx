'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { runDemoAction } from '../demoActions';
import { sessionStore } from '../sessionStore';
import { useNarrator, type Clip } from './narration';
import { revealTimes } from './readAlong';

/**
 * A guided tour of the product, after firma.bz's: chapters of steps, each step
 * a card pointed at something on the page with a spotlight around it, narrated
 * aloud with the words fading in as they are spoken. Two ways to watch: it
 * plays itself (autopilot), or the viewer clicks through. Narration is a clip
 * recorded ahead for each step (`clipFor`); a step without one is silent. A step can carry an
 * action — fill a form, submit it, publish a notice — run through the page's
 * own handlers (`useDemoAction`), so what the tour does is what a person would.
 *
 * The tour crosses pages and layouts (the console and the client's public
 * pages), so its state lives in the session store and every layout mounts a
 * `Tour` inside its `.demo-root`, outside anything transformed or blurred (which
 * would trap `position: fixed`); whichever is on screen carries on from the
 * same step.
 */

export type TourAction = { action: string; arg?: string };
export type TourStep = {
  /** The page the step happens on (path and query, exactly). */
  route?: string;
  /** What the card points at; none for a card in the middle of the screen. */
  target?: string;
  title: string;
  body: string;
  /** What the narrator says, where the written words don't read well aloud. */
  spoken?: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  /** Run once the page is ready, before the card shows (open a panel, close one). */
  before?: TourAction;
  /** The step's own action: the card's button in click-through, run after the narration in autopilot. */
  act?: TourAction & { label: string; settle?: number };
};
export type TourChapter = { id: string; title: string; summary: string; steps: TourStep[] };

type Mode = 'auto' | 'guided';
type State = { open: 'panel' | 'run' | 'end' | null; chapters: string[]; index: number; mode: Mode; voice: boolean; paused: boolean };
const IDLE: State = { open: null, chapters: [], index: 0, mode: 'auto', voice: true, paused: false };
const store = sessionStore<State>('ds-tour', IDLE);
const KEY = 'tour';
const set = (patch: Partial<State>) => store.update(KEY, (s) => ({ ...s, ...patch }));

/** Open the tour's start panel, optionally with one chapter chosen. */
export const openTour = (chapter?: string) => set({ open: 'panel', ...(chapter ? { chapters: [chapter] } : {}) });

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
/** Reading time when nothing is spoken: about 200 words a minute, 5 to 15 seconds. */
const readTime = (s: TourStep) => Math.min(15000, Math.max(5000, 2500 + (s.title + ' ' + s.body).split(/\s+/).length * 220));

const subscribeNothing = () => () => {};

export default function Tour({
  chapters, onStart, clipFor,
}: {
  chapters: TourChapter[];
  onStart?: () => void;
  /** A step's recorded narration, or null for a silent step (the tour then times itself). */
  clipFor?: (chapter: string, n: number, step: TourStep) => Clip | null;
}) {
  const state = store.useFor(KEY);
  const browser = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const chosen = state.chapters.join(',');
  const steps = useMemo(
    () => chapters.filter((c) => chosen.split(',').includes(c.id)).flatMap((c) => c.steps.map((s, i) => ({ ...s, chapter: c, n: i, of: c.steps.length }))),
    [chapters, chosen],
  );

  // `?tour=<chapter>` opens the start panel on that chapter.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('tour');
    // Not over a tour that is running; over a finished one, yes.
    if (want && chapters.some((c) => c.id === want) && store.get(KEY).open !== 'run') openTour(want);
  }, [chapters]);

  // Rendered in place, not portalled: each layout mounts its Tour inside its own `.demo-root` (for the
  // tokens), and on a page change a portal would land in the outgoing page's root just before it goes.
  if (!browser || !state.open) return null;
  if (state.open === 'panel') return <StartPanel chapters={chapters} state={state} onStart={onStart} clipFor={clipFor} />;
  if (state.open === 'end') return <Ending chapters={chapters.filter((c) => state.chapters.includes(c.id))} />;
  if (!steps[state.index]) return null;
  return <Runner steps={steps} state={state} clipFor={clipFor} />;
}

/* ------------------------------------------------------------------ running */

type RunStep = TourStep & { chapter: TourChapter; n: number; of: number };

function Runner({ steps, state, clipFor }: { steps: RunStep[]; state: State; clipFor?: (chapter: string, n: number, step: TourStep) => Clip | null }) {
  const router = useRouter();
  const step = steps[state.index];
  const [ready, setReady] = useState<number | null>(null);
  const [acted, setActed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const hole = useRef<HTMLDivElement>(null);
  const dim = useRef<SVGPathElement>(null);
  const showing = ready === state.index;

  // Get the page ready: go there, run what comes first, wait for the target, bring it into view.
  useEffect(() => {
    let off = false;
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
        if (r.height > window.innerHeight * 0.55 && !el.closest('aside')) window.scrollTo({ top: window.scrollY + r.top - 72, behavior });
        else el.scrollIntoView({ block: r.height > window.innerHeight * 0.55 ? 'start' : 'center', behavior });
      }
      await sleep(el ? 420 : 0);
      if (!off) setReady(state.index);
    })();
    return () => {
      off = true;
    };
    // Runs when the step changes, and on mounting — the layout on screen after a page change picks the step up.
    // Not on every navigation: a viewer clicking around mid-step is not pulled back.
  }, [state.index]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const next = async () => {
    if (busy) return;
    setBusy(true);
    if (step.act && acted !== state.index) {
      runDemoAction(step.act.action, step.act.arg);
      setActed(state.index);
      await sleep(step.act.settle ?? 900);
    }
    setBusy(false);
    if (state.index + 1 >= steps.length) set({ open: 'end' });
    else set({ index: state.index + 1 });
  };
  const back = () => state.index > 0 && set({ index: state.index - 1 });
  const close = () => set({ open: null });

  // Autopilot: move on once the narration ends — or after a reading time when nothing is spoken, with a
  // longer safety margin while the voice has yet to start or finish, so a stalled voice never stalls the tour.
  useEffect(() => {
    if (!showing || state.mode !== 'auto' || state.paused) return;
    const silent = !clip || voice.status === 'blocked' || voice.status === 'failed' || voice.status === 'off';
    const wait = silent ? readTime(step) : voice.status === 'done' ? 1200 : clip.seconds * 1000 + 6000;
    const t = window.setTimeout(() => void next(), wait);
    return () => clearTimeout(t);
  }, [showing, state.mode, state.paused, state.voice, voice.status, state.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pause when the tab is hidden.
  useEffect(() => {
    const on = () => document.hidden && state.mode === 'auto' && set({ paused: true });
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [state.mode]);

  if (!showing) return <div className="pointer-events-none fixed inset-0 z-[90]" aria-hidden />;
  const words = step.body.split(/(\s+)/);
  let w = 0;

  return (
    <>
      <svg aria-hidden className="pointer-events-none fixed inset-0 z-[90] h-full w-full">
        <path ref={dim} fill="rgba(14,15,17,0.38)" fillRule="evenodd" />
      </svg>
      <div
        ref={hole}
        aria-hidden
        className="pointer-events-none fixed z-[90] rounded-lg outline outline-2 outline-offset-2 outline-[var(--ds-brand)]"
      />
      <div
        ref={card}
        role="dialog"
        aria-label={`Guided tour — ${step.title}`}
        className="ds-pop fixed z-[91] w-[22.5rem] max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--ds-border)] bg-[var(--ds-panel)] shadow-[0_18px_48px_rgba(14,15,17,0.22)]"
      >
        <div className="px-4 pb-3 pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-[var(--ds-text-3)]">
              {step.chapter.title} · {step.n + 1} of {step.of}
            </p>
            <span className="flex items-center gap-0.5">
              <IconButton label={state.voice ? 'Stop reading aloud' : 'Read aloud'} pressed={state.voice} onClick={() => set({ voice: !state.voice })}>
                {state.voice ? <path d="M3 6.5h2.5L9 3.5v9L5.5 9.5H3zM11.5 5.5a3.5 3.5 0 0 1 0 5M13 3.8a6 6 0 0 1 0 8.4" /> : <path d="M3 6.5h2.5L9 3.5v9L5.5 9.5H3zM11.5 6l3 3M14.5 6l-3 3" />}
              </IconButton>
              <IconButton label="Close the tour" onClick={close}>
                <path d="m4.5 4.5 7 7M11.5 4.5l-7 7" />
              </IconButton>
            </span>
          </div>
          <h3 className="mt-1 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-[var(--ds-text)]">{step.title}</h3>
          <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--ds-text)]">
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
            <button type="button" onClick={voice.play} className="mt-2 text-[12px] font-medium text-[var(--ds-accent-hover)] hover:underline">
              ▶ Play the narration
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-[var(--ds-border)] px-4 py-2.5">
          <span className="flex items-center gap-1">
            {state.index > 0 && (
              <button type="button" onClick={back} className="rounded-md px-2 py-1 text-[13px] text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)]">Back</button>
            )}
          </span>
          <span className="flex items-center gap-1.5">
            {state.mode === 'auto' && (
              <button
                type="button"
                onClick={() => set({ paused: !state.paused })}
                className="rounded-md px-2 py-1 text-[13px] text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)]"
              >
                {state.paused ? 'Play' : 'Pause'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void next()}
              disabled={busy}
              className="rounded-md bg-[var(--ds-accent)] px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)] disabled:opacity-60"
            >
              {step.act && acted !== state.index ? step.act.label : state.index + 1 >= steps.length ? 'Finish' : 'Next'}
            </button>
          </span>
        </div>
        {state.mode === 'auto' && !state.paused && (
          <div className="h-0.5 overflow-hidden rounded-b-xl bg-[var(--ds-subtle-2)]" aria-hidden>
            <div className="h-full bg-[var(--ds-accent)] transition-[width] duration-300" style={{ width: `${((state.index + (voice.status === 'done' ? 1 : 0.5)) / steps.length) * 100}%` }} />
          </div>
        )}
      </div>
    </>
  );
}

/** Put the spotlight round the target and the card beside it — in a frame, without React state. */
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
  Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`, outlineColor: '' });
  if (vw < 640) {
    Object.assign(card.style, { left: '12px', top: `${vh - ch - 12}px` });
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
  const clampX = (x: number) => Math.min(vw - cw - 12, Math.max(12, x));
  const clampY = (y: number) => Math.min(vh - ch - 12, Math.max(12, y));
  const pos =
    side === 'bottom' ? { x: clampX(r.left + r.width / 2 - cw / 2), y: r.bottom + gap }
      : side === 'top' ? { x: clampX(r.left + r.width / 2 - cw / 2), y: r.top - gap - ch }
        : side === 'right' ? { x: r.right + gap, y: clampY(r.top + r.height / 2 - ch / 2) }
          : side === 'left' ? { x: r.left - gap - cw, y: clampY(r.top + r.height / 2 - ch / 2) }
            : { x: vw - cw - 16, y: vh - ch - 16 };
  Object.assign(card.style, { left: `${pos.x}px`, top: `${pos.y}px` });
}

function IconButton({ label, pressed, onClick, children }: { label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors hover:bg-[var(--ds-subtle)] hover:text-[var(--ds-text)]"
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

/* ------------------------------------------------------- start and ending */

function StartPanel({
  chapters, state, onStart, clipFor,
}: { chapters: TourChapter[]; state: State; onStart?: () => void; clipFor?: (chapter: string, n: number, step: TourStep) => Clip | null }) {
  const [picked, setPicked] = useState<string[]>(state.chapters.length ? state.chapters : chapters.map((c) => c.id));
  // A step lasts as long as its clip, or its reading time, plus the beat before the next.
  const ms = (c: TourChapter) => c.steps.reduce((t, s, n) => t + ((clipFor?.(c.id, n, s)?.seconds ?? 0) * 1000 || readTime(s)) + 1800, 0);
  const minutes = (c: TourChapter) => Math.max(1, Math.round(ms(c) / 60000));
  const total = Math.max(1, Math.round(chapters.filter((c) => picked.includes(c.id)).reduce((t, c) => t + ms(c), 0) / 60000));
  const all = picked.length === chapters.length;
  const start = () => {
    onStart?.();
    set({ open: 'run', chapters: chapters.filter((c) => picked.includes(c.id)).map((c) => c.id), index: 0, paused: false });
  };
  const radio = (on: boolean) =>
    `flex-1 rounded-lg border px-3 py-2 text-left transition-colors ${on ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-weak)]' : 'border-[var(--ds-border)] hover:bg-[var(--ds-subtle)]'}`;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[6vh]">
      <div aria-hidden className="ds-scrim absolute inset-0 bg-[rgba(14,15,17,0.28)]" onClick={() => set({ open: null })} />
      <div role="dialog" aria-modal="true" aria-label="Guided tour" className="ds-pop relative w-full max-w-md overflow-hidden rounded-xl border border-[var(--ds-border)] bg-[var(--ds-panel)] shadow-[0_18px_48px_rgba(14,15,17,0.2)]">
        <div className="space-y-4 p-5">
          <div>
            <h2 className="text-[17px] font-semibold">Guided tour</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--ds-text-2)]">
              Walks through the demo with narration, doing each step through the product itself. It starts from the data as
              recorded — changes made in this session are cleared.
            </p>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 flex w-full items-center justify-between text-[12px] font-medium text-[var(--ds-text-2)]">
              <span>Chapters · about {total} min</span>
              <button type="button" onClick={() => setPicked(all ? [] : chapters.map((c) => c.id))} className="font-medium text-[var(--ds-accent-hover)] hover:underline">
                {all ? 'None' : 'All'}
              </button>
            </legend>
            <div className="max-h-[38vh] space-y-1.5 overflow-y-auto pr-1">
            {chapters.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--ds-border)] px-3 py-2.5 hover:bg-[var(--ds-subtle)]">
                <input
                  type="checkbox"
                  checked={picked.includes(c.id)}
                  onChange={() => setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))}
                  className="mt-0.5 h-4 w-4 accent-[var(--ds-accent)]"
                />
                <span className="min-w-0">
                  <span className="block text-[14px] font-medium">{c.title}</span>
                  <span className="block text-[12px] leading-snug text-[var(--ds-text-2)]">{c.summary}</span>
                  <span className="mt-0.5 block text-[11px] text-[var(--ds-text-3)]">{c.steps.length} steps · about {minutes(c)} min</span>
                </span>
              </label>
            ))}
            </div>
          </fieldset>
          <div role="radiogroup" aria-label="How it plays" className="flex gap-2">
            <button type="button" role="radio" aria-checked={state.mode === 'auto'} onClick={() => set({ mode: 'auto' })} className={radio(state.mode === 'auto')}>
              <span className="block text-[13px] font-medium">Plays itself</span>
              <span className="block text-[12px] text-[var(--ds-text-2)]">Moves on as it&rsquo;s read</span>
            </button>
            <button type="button" role="radio" aria-checked={state.mode === 'guided'} onClick={() => set({ mode: 'guided' })} className={radio(state.mode === 'guided')}>
              <span className="block text-[13px] font-medium">I click through</span>
              <span className="block text-[12px] text-[var(--ds-text-2)]">Next when you&rsquo;re ready</span>
            </button>
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-3 text-[13px]">
            <span>
              Read aloud
              <span className="block text-[12px] text-[var(--ds-text-3)]">A recorded voice, with the words following along</span>
            </span>
            <input type="checkbox" role="switch" checked={state.voice} onChange={() => set({ voice: !state.voice })} className="h-4 w-4 accent-[var(--ds-accent)]" />
          </label>
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--ds-border)] px-5 py-3">
          <button type="button" onClick={() => set({ open: null })} className="rounded-md px-3 py-1.5 text-[13px] text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)]">Not now</button>
          <button
            type="button"
            disabled={!picked.length}
            onClick={start}
            className="rounded-md bg-[var(--ds-accent)] px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-[var(--ds-accent-hover)] disabled:opacity-50"
          >
            Start the tour
          </button>
        </div>
      </div>
    </div>
  );
}

function Ending({ chapters }: { chapters: TourChapter[] }) {
  return (
    <div className="fixed bottom-4 right-4 z-[91] w-[22.5rem] max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--ds-border)] bg-[var(--ds-panel)] p-4 shadow-[0_18px_48px_rgba(14,15,17,0.2)]" role="dialog" aria-label="Tour finished">
      <p className="text-[11px] text-[var(--ds-text-3)]">Guided tour</p>
      <h3 className="mt-1 text-[15px] font-semibold">That&rsquo;s the tour</h3>
      <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--ds-text-2)]">
        {chapters.map((c) => c.title).join(' and ')}. Everything you saw is still on screen — carry on exploring, or play it again.
      </p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={() => set({ open: 'panel' })} className="rounded-md px-3 py-1.5 text-[13px] text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)]">Play again</button>
        <button type="button" onClick={() => set({ open: null })} className="rounded-md bg-[var(--ds-accent)] px-3 py-1.5 text-[13px] font-medium text-white hover:bg-[var(--ds-accent-hover)]">Done</button>
      </div>
    </div>
  );
}
