'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Clip } from './narration';
import {
  MODES, leaveTour, readTime, setTour, useClock, type TourChapter, type TourMode, type TourState, type TourStep,
} from './state';

/**
 * The tour's one panel, after firma.bz's: always in the bottom-right corner,
 * frosted over the page. Before a run it is the start — how the tour plays,
 * Resume, every chapter a click away. During a run it is the outline — where the
 * run is, what has been seen, the mode, and a click to anywhere. After a run it
 * is the ending — Replay or on to the next chapter. Same corner, same glass
 * throughout; the outline and the ending are one aside, so one folds into the
 * other.
 */

/** The panel's glass: mostly opaque white over a blur of the page, with a faint edge. */
export const GLASS = 'border border-white/70 bg-white/90 ring-1 ring-black/[0.06] backdrop-blur-xl backdrop-saturate-150 shadow-[var(--ds-shadow-md)]';
/** The step card's glass, nearly opaque, so only the white stands between the copy and the page. */
export const CARD_GLASS = 'border border-white/70 bg-white/[0.97] ring-1 ring-black/[0.06] backdrop-blur-xl shadow-[0_8px_24px_rgba(14,15,17,0.12)]';
const ICON_BUTTON =
  'flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--ds-text-3)] transition-colors hover:bg-black/5 hover:text-[var(--ds-text)]';
const BUTTON = 'inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-[12px] font-medium transition-colors';
const PRIMARY = `${BUTTON} bg-[var(--ds-accent)] text-white hover:bg-[var(--ds-accent-hover)]`;
const OUTLINE = `${BUTTON} border border-[var(--ds-border-strong)] bg-white text-[var(--ds-text)] hover:bg-[var(--ds-subtle)]`;
const GHOST = `${BUTTON} text-[var(--ds-text-2)] hover:bg-black/5 hover:text-[var(--ds-text)]`;
/** The panel's distance from the window's corner. */
export const EDGE = 16;
/** The running outline's width (w-64). */
export const OUTLINE_WIDTH = 256;

type ClipFor = (chapter: string, n: number, step: TourStep) => Clip | null;

/* -------------------------------------------------------------------- marks */

function Glyph({ d, className = 'h-3.5 w-3.5', fill = false }: { d: string; className?: string; fill?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
const PIN = 'M8 14.5s4.5-4.2 4.5-7.7a4.5 4.5 0 1 0-9 0c0 3.5 4.5 7.7 4.5 7.7zM8 8.4a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z';
const CLOSE = 'm4.5 4.5 7 7M11.5 4.5l-7 7';
const CHEVRON = 'm4.5 6.25 3.5 3.5 3.5-3.5';
const PLAY = 'M5 3.6v8.8L12 8z';
const PAUSE = 'M5.25 3.75v8.5M10.75 3.75v8.5';
const STEP = 'M4 3.6v8.8L10 8zM12 3.75v8.5';
const SPEAKER = 'M2.75 6.25h2.5L8.5 3.5v9L5.25 9.75h-2.5zM11 5.75a3.25 3.25 0 0 1 0 4.5M12.75 4a5.75 5.75 0 0 1 0 8';
const HISTORY = 'M2.75 8a5.25 5.25 0 1 0 1.6-3.8M2.75 2.75v2.5h2.5M8 5.25V8l1.9 1.4';
const ARROW = 'M3.5 8h9M9 4.5 12.5 8 9 11.5';

/** A filled circle with a white tick; an empty ring in its place when off (with `ring`). */
function RoundCheck({ on, ring = false, small = false, label }: { on: boolean; ring?: boolean; small?: boolean; label?: string }) {
  if (!on && !ring) return null;
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full border transition-colors ${small ? 'h-3.5 w-3.5' : 'h-4 w-4'} ${
        on ? 'border-[var(--ds-accent)] bg-[var(--ds-accent)] text-white' : 'border-[var(--ds-border-strong)] bg-white'
      }`}
      {...(label && on ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {on && (
        <svg viewBox="0 0 12 12" className={small ? 'h-2 w-2' : 'h-2.5 w-2.5'} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m2.5 6.2 2.2 2.2 4.8-5" />
        </svg>
      )}
    </span>
  );
}

/** A ring that fills with the share of a chapter's steps seen; with `playing`, the current step's clock adds to it. */
function ProgressRing({ done, total, playing = false }: { done: number; total: number; playing?: boolean }) {
  const clock = useClock();
  const fraction = Math.min(1, (done + (playing ? clock : 0)) / Math.max(total, 1));
  const r = 5.75;
  const length = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 14 14" className="h-3.5 w-3.5 shrink-0 -rotate-90" aria-hidden>
      <circle cx="7" cy="7" r={r} fill="white" strokeWidth="1.5" className="stroke-[color-mix(in_srgb,var(--ds-accent)_25%,transparent)]" />
      {fraction > 0 && (
        <circle
          cx="7" cy="7" r={r} fill="none" strokeWidth="2" strokeLinecap="round"
          strokeDasharray={length} strokeDashoffset={length * (1 - fraction)}
          className={`stroke-[var(--ds-accent)] transition-[stroke-dashoffset] ease-linear motion-reduce:transition-none ${playing ? 'duration-100' : 'duration-300'}`}
        />
      )}
    </svg>
  );
}

/** Not started: a dashed ring, the size of the progress ring and the check, so a row's mark doesn't shift. */
function PendingRing() {
  const r = 5.75;
  const dash = (2 * Math.PI * r) / 20;
  return (
    <svg viewBox="0 0 14 14" className="h-3.5 w-3.5 shrink-0 -rotate-90" aria-hidden>
      <circle cx="7" cy="7" r={r} fill="none" strokeWidth="1.5" strokeDasharray={`${dash} ${dash}`} className="stroke-[var(--ds-text-3)]" />
    </svg>
  );
}

/** A chapter's mark away from the run: a check once seen through, a partly filled ring, or a dashed one. */
function SeenMark({ seen, total }: { seen: number; total: number }) {
  if (seen >= total) return <RoundCheck on small label="Seen" />;
  return seen > 0 ? <ProgressRing done={seen} total={total} /> : <PendingRing />;
}

/** Folds its content away by height: a grid row easing between the content's own height and none. */
function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
      <div className="min-h-0 overflow-hidden" inert={!open}>{children}</div>
    </div>
  );
}

/** The panel's head: the tour's mark and name, a line under it, and its buttons. */
function PanelHead({ title, caption, children }: { title: ReactNode; caption?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex shrink-0 items-start gap-2 px-3.5 pb-2 pt-3">
      <span className="mt-0.5 text-[var(--ds-accent)]"><Glyph d={PIN} className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        {title}
        {caption && <p className="truncate text-[11px] text-[var(--ds-text-3)]">{caption}</p>}
      </div>
      {children}
    </div>
  );
}

/** The modes as one small segmented switch; what each does on hover. */
function ModeSwitch({ value }: { value: TourMode }) {
  return (
    <div role="radiogroup" aria-label="How the tour plays" className="inline-flex shrink-0 rounded-md bg-black/[0.05] p-0.5">
      {MODES.map((m) => {
        const on = value === m.id;
        return (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={on}
            title={m.short}
            onClick={() => setTour({ mode: m.id })}
            className={`inline-flex h-6 items-center gap-1 whitespace-nowrap rounded px-2 text-[12px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ds-accent-weak)] ${
              on ? 'bg-white text-[var(--ds-accent-hover)] shadow-[var(--ds-shadow)]' : 'text-[var(--ds-text-2)] hover:text-[var(--ds-text)]'
            }`}
          >
            <Glyph d={m.id === 'auto' ? PLAY : STEP} className="h-3 w-3" fill={m.id === 'auto'} />
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

/** A small switch, in the console's accent. */
function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className={`relative h-4 w-7 shrink-0 rounded-full transition-colors ${on ? 'bg-[var(--ds-accent)]' : 'bg-[var(--ds-border-strong)]'}`}>
      <span className={`absolute left-0.5 top-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none ${on ? 'translate-x-3' : ''}`} />
    </button>
  );
}

/** How long chapters run: each step's clip, or its reading time, plus the beat before the next. */
function durationOf(c: TourChapter, clipFor?: ClipFor) {
  return c.steps.reduce((t, s, n) => t + stepTime({ ...s, chapter: c, n }, clipFor), 0);
}
const minutes = (ms: number) => `${Math.max(1, Math.round(ms / 60000))} min`;
/** How long a step runs: its clip, or its reading time, plus the beat before the next. */
const stepTime = (s: TourStep & { chapter: TourChapter; n: number }, clipFor?: ClipFor) =>
  ((clipFor?.(s.chapter.id, s.n, s)?.seconds ?? 0) * 1000 || readTime(s)) + 1500;

/**
 * Roughly how long the run has left: the steps still to come at their clips' lengths, less what the
 * current step's clock has run. Tentative — Guided waits on the viewer, and pages take their time.
 */
function TimeLeft({ steps, index, clipFor }: { steps: (TourStep & { chapter: TourChapter; n: number })[]; index: number; clipFor?: ClipFor }) {
  const clock = useClock();
  const rest = steps.slice(index).reduce((t, s) => t + stepTime(s, clipFor), 0) - (steps[index] ? stepTime(steps[index], clipFor) * clock : 0);
  return <>{rest < 60000 ? 'under a minute left' : `~${Math.round(rest / 60000)} min left`}</>;
}
/** A chapter title mid-sentence: its first letter lowered, names inside it left as they are. */
const inSentence = (title: string) => title.charAt(0).toLowerCase() + title.slice(1);

/* -------------------------------------------------------------------- start */

/**
 * Before a run: how the tour plays, Resume when a run was left partway, and
 * the chapters folded behind "Or pick a chapter" (open when a link offered
 * one). Small and in the corner, over a page left as it is; a click outside or
 * Escape closes it.
 */
export function TourStart({
  chapters, icons, state, clipFor, start,
}: {
  chapters: TourChapter[];
  icons?: Record<string, ReactNode>;
  state: TourState;
  clipFor?: ClipFor;
  start: (chapters: string[], index?: number, fresh?: boolean) => void;
}) {
  const close = () => setTour({ open: null, focus: null });
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && close();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  const resume = state.resume;
  const stopped = resume ? chapters.filter((c) => resume.chapters.includes(c.id)).flatMap((c) => c.steps.map((_, n) => ({ c, n })))[resume.index] : null;
  const focus = chapters.find((c) => c.id === state.focus) ?? null;
  const whole = chapters.reduce((t, c) => t + durationOf(c, clipFor), 0);
  const playWord = state.mode === 'auto' ? 'Play' : 'Take';
  const [list, setList] = useState(!!focus);

  return (
    <>
      <div aria-hidden className="ds-scrim fixed inset-0 z-[90] bg-black/[0.04]" onClick={close} />
      <div role="dialog" aria-modal="true" aria-label="Product tour" className={`${GLASS} ds-pop fixed bottom-4 right-4 z-[91] flex max-h-[calc(100vh-2rem)] w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl text-[var(--ds-text)]`}>
        <PanelHead title={<p className="text-[13px] font-semibold">Product tour</p>}>
          <button type="button" onClick={close} className={ICON_BUTTON} aria-label="Close"><Glyph d={CLOSE} /></button>
        </PanelHead>

        <div className="shrink-0 px-3.5">
          <p className="text-[12px] leading-relaxed text-[var(--ds-text-2)]">
            About {minutes(whole)} end to end, on sample data. Each chapter takes a minute or two.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <ModeSwitch value={state.mode} />
            <label className="flex cursor-pointer select-none items-center gap-2 text-[12px] text-[var(--ds-text-2)]">
              <Switch on={state.voice} onChange={() => setTour({ voice: !state.voice })} label="Read aloud" />
              <span className={state.voice ? 'text-[var(--ds-accent)]' : 'text-[var(--ds-text-3)]'}><Glyph d={SPEAKER} /></span>
              Read aloud
            </label>
          </div>
          {stopped && (
            <p className="mt-2.5 flex min-w-0 items-center gap-2 rounded-md bg-black/[0.04] px-2.5 py-2 text-[12px]">
              <span className="text-[var(--ds-text-2)]"><Glyph d={HISTORY} /></span>
              <span className="min-w-0 flex-1 truncate text-[var(--ds-text-2)]">
                You stopped at <span className="text-[var(--ds-text)]">{stopped.c.title} · {stopped.n + 1} of {stopped.c.steps.length}</span>
              </span>
            </p>
          )}
        </div>

        <div className="mt-2 shrink-0 px-1.5">
          <button
            type="button"
            onClick={() => setList(!list)}
            aria-expanded={list}
            className="flex h-7 w-full items-center gap-1.5 rounded-md px-2 text-left text-[12px] text-[var(--ds-text-2)] transition-colors hover:bg-black/[0.04] hover:text-[var(--ds-text)]"
          >
            <span className={`flex transition-transform duration-200 motion-reduce:transition-none ${list ? '' : '-rotate-90'}`}><Glyph d={CHEVRON} className="h-3 w-3" /></span>
            Or pick a chapter
            <span className="ml-auto tabular-nums text-[11px] text-[var(--ds-text-3)]">{chapters.length}</span>
          </button>
        </div>
        <Collapse open={list}>
        <nav aria-label="Chapters" className="max-h-[min(17rem,calc(100vh-17rem))] overflow-y-auto px-1.5 pb-1.5">
          <ul className="flex flex-col gap-px">
            {chapters.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => start([c.id])}
                  title={c.summary}
                  className={`group/row flex min-h-7 w-full min-w-0 items-center gap-2.5 rounded-md py-0.5 pl-2 pr-2 text-left text-[13px] outline-none transition-colors hover:bg-black/[0.04] focus-visible:underline ${
                    focus?.id === c.id ? 'bg-[var(--ds-accent-weak)]' : ''
                  }`}
                >
                  <span className="flex h-4 w-4 shrink-0 items-center text-[var(--ds-text-2)] [&_svg]:h-4 [&_svg]:w-4" aria-hidden>{c.icon ? icons?.[c.icon] : null}</span>
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                  <span className="text-[11px] tabular-nums text-[var(--ds-text-3)]">{minutes(durationOf(c, clipFor))}</span>
                  <span className="relative flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                    <span className="flex transition-opacity group-hover/row:opacity-0"><SeenMark seen={state.seen[c.id] ?? 0} total={c.steps.length} /></span>
                    <span className="absolute text-[var(--ds-text-3)] opacity-0 transition-opacity group-hover/row:opacity-100"><Glyph d={PLAY} className="h-3 w-3" fill /></span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
        </Collapse>

        <div className="mt-1 flex shrink-0 flex-wrap items-center gap-1.5 border-t border-black/[0.06] px-3.5 py-2.5">
          <button type="button" onClick={close} className={GHOST}>Skip</button>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            {resume ? (
              <>
                <button type="button" onClick={() => start(chapters.map((c) => c.id), 0, true)} className={OUTLINE}>Start over</button>
                <button type="button" onClick={() => start(resume.chapters, resume.index, false)} className={PRIMARY}>
                  {state.mode === 'auto' && <Glyph d={PLAY} className="h-3 w-3" fill />}Resume
                </button>
              </>
            ) : focus ? (
              <>
                <button type="button" onClick={() => start(chapters.map((c) => c.id))} className={OUTLINE}>Whole tour</button>
                <button type="button" onClick={() => start([focus.id])} className={PRIMARY}>
                  {state.mode === 'auto' && <Glyph d={PLAY} className="h-3 w-3" fill />}{playWord} this chapter
                </button>
              </>
            ) : (
              <button type="button" onClick={() => start(chapters.map((c) => c.id))} className={PRIMARY}>
                {state.mode === 'auto' && <Glyph d={PLAY} className="h-3 w-3" fill />}{playWord} the whole tour
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/* -------------------------------------------------- the outline and ending */

type RunStep = TourStep & { chapter: TourChapter; n: number; of: number };

/**
 * During a run, and after it: one aside in the bottom-right corner, above the
 * tour's dimmed page and below its step card. During a run it is the outline —
 * every chapter, the current one open to its steps, a ring filling where the
 * run is, a check on what has been seen, a click to go anywhere. It folds to
 * its head when the current target would sit under it (and on request). Hidden
 * below 1024px, where the card says where the viewer is. At the end the
 * outline folds away and the ending opens in its place.
 */
export function TourCorner({
  chapters, icons, steps, state, start, target, ending, clipFor,
}: {
  chapters: TourChapter[];
  icons?: Record<string, ReactNode>;
  steps: RunStep[];
  /** Each step's clip, for the time left. */
  clipFor?: ClipFor;
  state: TourState;
  start: (chapters: string[], index?: number, fresh?: boolean) => void;
  /** The current step's target, to fold out of its way. */
  target?: string;
  ending: boolean;
}) {
  const current = steps[Math.min(state.index, steps.length - 1)];
  const [autoFolded, setAutoFolded] = useState(false);
  const [modes, setModes] = useState(false);
  const pane = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const here = useRef<HTMLButtonElement>(null);
  const folded = state.folded || autoFolded;
  const outlineOpen = !ending && !folded;
  const playing = state.mode === 'auto' && !state.paused;
  const whole = state.chapters.length > 1;

  // Out of the way of the step without moving: once its target has settled, fold if it would sit under the open outline.
  useEffect(() => {
    if (ending || !target) {
      const t = setTimeout(() => setAutoFolded(false), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => {
      const r = document.querySelector(target)?.getBoundingClientRect();
      const p = pane.current?.getBoundingClientRect();
      if (!r || !p) return;
      const open = Math.max(p.height, 360);
      setAutoFolded(r.right > window.innerWidth - EDGE - OUTLINE_WIDTH && r.bottom > window.innerHeight - EDGE - open && r.top < window.innerHeight - EDGE);
    }, 900);
    return () => clearTimeout(t);
  }, [target, ending, state.index]);

  // The current step in view in the outline, scrolling the outline's own list and nothing else.
  useEffect(() => {
    const n = nav.current?.getBoundingClientRect();
    const r = here.current?.getBoundingClientRect();
    if (!n || !r || folded) return;
    if (r.top < n.top) nav.current!.scrollTop -= n.top - r.top;
    else if (r.bottom > n.bottom) nav.current!.scrollTop += r.bottom - n.bottom;
  }, [state.index, folded]);

  // At the end, Escape is Done.
  useEffect(() => {
    if (!ending) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && setTour({ open: null });
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [ending]);

  const toggleFold = () => {
    if (folded) {
      setAutoFolded(false);
      setTour({ folded: false });
    } else setTour({ folded: true });
  };

  // Where a chapter's first step is in this run, if it's in it.
  const firstOf = (id: string) => steps.findIndex((s) => s.chapter.id === id);
  const go = (id: string) => (firstOf(id) >= 0 ? setTour({ index: firstOf(id), paused: false }) : start([id]));
  const lastChapter = steps[steps.length - 1]?.chapter;
  const nextChapter = !whole && lastChapter ? chapters[chapters.findIndex((c) => c.id === lastChapter.id) + 1] : undefined;

  return (
    <aside
      ref={pane}
      aria-label={ending ? 'Product tour' : 'Product tour outline'}
      className={`${GLASS} ds-pop fixed bottom-4 right-4 z-[91] flex-col overflow-hidden rounded-xl text-[var(--ds-text)] ${ending ? 'flex w-80 max-w-[calc(100vw-2rem)]' : 'hidden w-64 lg:flex'}`}
    >
      <PanelHead
        title={
          <p key={ending ? 'end' : 'run'} className="truncate text-[13px] font-semibold">
            {ending ? (whole ? 'That’s the tour' : `That’s ${inSentence(lastChapter?.title ?? '')}`) : folded && current ? current.chapter.title : 'Product tour'}
          </p>
        }
        caption={
          ending ? 'Product tour' : (
            <span className="tabular-nums">
              {state.index + 1} of {steps.length} · <TimeLeft steps={steps} index={state.index} clipFor={state.voice ? clipFor : undefined} />
            </span>
          )
        }
      >
        {!ending && (
          <>
            <button type="button" onClick={toggleFold} className={ICON_BUTTON} aria-label={folded ? 'Show the outline' : 'Fold the outline'} aria-expanded={!folded}>
              <span className={`flex transition-transform duration-300 ease-out ${folded ? 'rotate-180' : ''}`}><Glyph d={CHEVRON} /></span>
            </button>
            <button type="button" onClick={leaveTour} className={ICON_BUTTON} aria-label="Close the tour; resume it from the Tour button">
              <Glyph d={CLOSE} />
            </button>
          </>
        )}
      </PanelHead>

      {/* The mode, switchable mid-run; Pause beside it in Autopilot */}
      <Collapse open={outlineOpen}>
        <div className="px-3.5 pb-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setModes(!modes)}
              aria-expanded={modes}
              aria-label={`Mode: ${MODES.find((m) => m.id === state.mode)?.label}. Change`}
              className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--ds-accent-weak)] pl-2 pr-1.5 text-[11px] font-medium text-[var(--ds-accent-hover)] transition-colors hover:bg-[color-mix(in_srgb,var(--ds-accent)_18%,white)]"
            >
              <Glyph d={state.mode === 'auto' ? PLAY : STEP} className="h-3 w-3" fill={state.mode === 'auto'} />
              {MODES.find((m) => m.id === state.mode)?.label}
              <span className={`flex transition-transform duration-200 ${modes ? 'rotate-180' : ''}`}><Glyph d={CHEVRON} className="h-3 w-3" /></span>
            </button>
            {state.mode === 'auto' && (
              <button type="button" onClick={() => setTour({ paused: !state.paused })} aria-label={state.paused ? 'Play' : 'Pause'} className={`${ICON_BUTTON} ml-auto`}>
                <Glyph d={state.paused ? PLAY : PAUSE} fill={state.paused} />
              </button>
            )}
          </div>
          <Collapse open={modes}>
            <div className="mt-1.5 space-y-px">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => { setTour({ mode: m.id, paused: false }); setModes(false); }}
                  className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-black/[0.04]"
                >
                  <span className="mt-0.5 text-[var(--ds-text-2)]"><Glyph d={m.id === 'auto' ? PLAY : STEP} fill={m.id === 'auto'} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-medium">{m.label}</span>
                    <span className="block text-[11px] text-[var(--ds-text-2)]">{m.short}</span>
                  </span>
                  <span className="mt-0.5"><RoundCheck on={m.id === state.mode} ring label="Current" /></span>
                </button>
              ))}
            </div>
          </Collapse>
        </div>
      </Collapse>

      {/* How far through the run */}
      <Collapse open={!ending}>
        <div className="h-0.5 bg-black/[0.06]">
          <div className="h-full bg-[var(--ds-accent)] transition-[width] duration-300" style={{ width: `${((state.index + 1) / Math.max(steps.length, 1)) * 100}%` }} />
        </div>
      </Collapse>

      {/* The outline: every chapter, the current one open to its steps */}
      <Collapse open={outlineOpen}>
        <nav ref={nav} className="max-h-[min(24rem,calc(100vh-12rem))] overflow-y-auto p-1.5">
          <ul className="flex flex-col gap-px">
            {chapters.map((c) => {
              const inIt = current?.chapter.id === c.id;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => go(c.id)}
                    title={c.summary}
                    className={`flex min-h-7 w-full min-w-0 items-start gap-2 rounded-md py-1 pl-2 pr-2 text-left text-[13px] leading-snug transition-colors hover:bg-black/[0.04] ${inIt ? 'font-medium text-[var(--ds-text)]' : 'text-[var(--ds-text-2)]'}`}
                  >
                    <span className={`mt-[0.2em] flex h-3.5 w-3.5 shrink-0 items-center [&_svg]:h-3.5 [&_svg]:w-3.5 ${inIt ? 'text-[var(--ds-accent)]' : 'text-[var(--ds-text-3)]'}`} aria-hidden>
                      {c.icon ? icons?.[c.icon] : null}
                    </span>
                    <span className="min-w-0 flex-1">{c.title}</span>
                    <span className="mt-[0.2em]">
                      {inIt && current ? (
                        <ProgressRing done={current.n + (state.mode === 'auto' ? 0 : 1)} total={c.steps.length} playing={playing} />
                      ) : (
                        <SeenMark seen={state.seen[c.id] ?? 0} total={c.steps.length} />
                      )}
                    </span>
                  </button>
                  {inIt && (
                    <ul className="mb-1 flex flex-col gap-px">
                      {c.steps.map((s, n) => {
                        const at = current.n === n;
                        const i = firstOf(c.id) + n;
                        return (
                          <li key={n}>
                            <button
                              ref={at ? here : undefined}
                              type="button"
                              onClick={() => setTour({ index: i, paused: false })}
                              aria-current={at ? 'step' : undefined}
                              className={`flex min-h-6 w-full min-w-0 items-start gap-2 rounded-md py-1 pl-7 pr-2 text-left text-[12px] leading-snug transition-colors hover:bg-black/[0.04] ${
                                at ? 'bg-[var(--ds-accent-weak)] font-medium text-[var(--ds-text)]' : n < current.n ? 'text-[var(--ds-text-2)]' : 'text-[var(--ds-text-3)]'
                              }`}
                            >
                              <span className="min-w-0 flex-1">{s.title}</span>
                              <span className="mt-[0.1em]">
                                {n < current.n ? <RoundCheck on small label="Seen" /> : at ? <ProgressRing done={state.mode === 'auto' ? 0 : 1} total={1} playing={playing} /> : <PendingRing />}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      </Collapse>

      {/* The ending, in the same aside */}
      <Collapse open={ending}>
        <p className="px-3.5 text-[12px] leading-relaxed text-[var(--ds-text-2)]">
          {whole
            ? 'Everything you saw is still on screen to explore; nothing here is saved. Play it again any time from the Tour button.'
            : nextChapter
              ? <>Up next: <span className="text-[var(--ds-text)]">{nextChapter.title}</span>.</>
              : 'That was the last chapter. The sample data is yours to explore.'}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-black/[0.06] px-3.5 py-2.5">
          {whole ? (
            <button type="button" onClick={() => start(chapters.map((c) => c.id), 0, true)} className={GHOST}>
              <Glyph d={PLAY} className="h-3 w-3" fill />Replay
            </button>
          ) : (
            <button type="button" onClick={() => setTour({ open: 'panel', focus: null })} className={GHOST}>All chapters</button>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            <button type="button" onClick={() => setTour({ open: null })} className={OUTLINE}>Done</button>
            {whole ? (
              <a href="/contact" target="_blank" rel="noopener noreferrer" className={PRIMARY}>Talk to DataSentry</a>
            ) : nextChapter && (
              <button type="button" onClick={() => start([nextChapter.id])} className={PRIMARY} aria-label={`Next: ${nextChapter.title}`}>
                Next<Glyph d={ARROW} className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </Collapse>
    </aside>
  );
}
