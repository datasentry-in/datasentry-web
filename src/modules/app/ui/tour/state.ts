'use client';

import { useSyncExternalStore } from 'react';
import { sessionStore } from '../sessionStore';

/**
 * The tour's state, shared by every layout's `Tour` (the console and the
 * client's public pages) through the session store, so whichever is on screen
 * carries on from the same step. Also the step clock — how far the current
 * step's time has run — which the step card's bar and the outline's rings
 * follow without re-rendering the tour.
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
  /** The step's own action: the card's button in Guided, run after the narration in Autopilot. */
  act?: TourAction & { label: string; settle?: number };
};
/** A chapter: its steps, and the name of its icon (the module it shows). */
export type TourChapter = { id: string; title: string; summary: string; icon?: string; steps: TourStep[] };

export type TourMode = 'auto' | 'guided';
export const MODES: { id: TourMode; label: string; short: string }[] = [
  { id: 'auto', label: 'Autopilot', short: 'Plays itself' },
  { id: 'guided', label: 'Guided', short: 'You click Next' },
];

export type TourState = {
  /** The start panel, a run, the ending — or nothing on screen. */
  open: 'panel' | 'run' | 'end' | null;
  /** The run's chapters, in order: the whole tour or one chapter. */
  chapters: string[];
  index: number;
  mode: TourMode;
  voice: boolean;
  paused: boolean;
  /** Steps seen per chapter — the outline's rings and checks. */
  seen: Record<string, number>;
  /** Where a run was left partway, for Resume. */
  resume: { chapters: string[]; index: number } | null;
  /** The outline folded to its head by the viewer. */
  folded: boolean;
  /** A chapter the start panel offers first (from a "play this chapter" link). */
  focus: string | null;
};
const IDLE: TourState = { open: null, chapters: [], index: 0, mode: 'auto', voice: true, paused: false, seen: {}, resume: null, folded: false, focus: null };
// This tab's tour only: shared across tabs, every open tab would run the tour — and play its narration — at once.
const store = sessionStore<TourState>('ds-tour-v3', IDLE, { shared: false });
const KEY = 'tour';

export const useTourState = () => store.useFor(KEY);
export const tourState = () => store.get(KEY);
export const setTour = (patch: Partial<TourState> | ((s: TourState) => Partial<TourState>)) =>
  store.update(KEY, (s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }));

/** Open the start panel — on Autopilot, the default, and offering one chapter first, when given. */
export const openTour = (chapter?: string) => setTour({ open: 'panel', focus: chapter ?? null, mode: 'auto' });

/** Close mid-run, keeping the place for Resume. */
export const leaveTour = () => setTour((s) => ({ open: null, resume: s.open === 'run' ? { chapters: s.chapters, index: s.index } : s.resume }));

/* --------------------------------------------------------------- the clock */

let clock = 0;
let listeners: (() => void)[] = [];
/** How far the current step's time has run, 0 to 1 — the narration's, or the reading time's. */
export function setClock(v: number) {
  const next = Math.max(0, Math.min(1, v));
  if (Math.abs(next - clock) < 0.005) return;
  clock = next;
  listeners.forEach((l) => l());
}
export function useClock() {
  return useSyncExternalStore(
    (l) => {
      listeners = [...listeners, l];
      return () => {
        listeners = listeners.filter((x) => x !== l);
      };
    },
    () => clock,
    () => 0,
  );
}

/** Reading time when nothing is spoken: about 200 words a minute, 5 to 15 seconds. */
export const readTime = (s: TourStep) => Math.min(15000, Math.max(5000, 2500 + (s.title + ' ' + s.body).split(/\s+/).length * 220));
