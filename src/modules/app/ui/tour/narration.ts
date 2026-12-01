'use client';

import { useEffect, useRef, useState } from 'react';
import type { SpokenWord } from './readAlong';

/**
 * The tour's narrator: a clip recorded ahead for each step (the app makes them
 * with Kokoro — see scripts/tour-narration), played as the card shows, with the
 * time each word is spoken so the card can fade its words in. Pauses and
 * resumes with the tour. A browser that refuses to play sound before a click
 * leaves it `blocked` — the card offers a Play button, and that click counts.
 * No clip for a step (or one that fails to load) means a silent step: the
 * tour times itself.
 */

export type Clip = { src: string; timings: string; seconds: number };

/** The clip playing now, page-wide: starting another stops it, so two never overlap. */
let speaking: HTMLAudioElement | null = null;
export type NarratorStatus = 'off' | 'loading' | 'playing' | 'paused' | 'done' | 'blocked' | 'failed';
type State = { key: string | null; status: NarratorStatus; time: number; words: SpokenWord[] | null };

export function useNarrator(key: string | null, clip: Clip | null, paused: boolean) {
  const [s, setS] = useState<State>({ key: null, status: 'loading', time: 0, words: null });
  const audio = useRef<HTMLAudioElement | null>(null);
  const held = useRef(paused);
  useEffect(() => {
    held.current = paused;
  });
  const src = clip?.src ?? null;
  const timings = clip?.timings ?? null;

  useEffect(() => {
    if (!key || !src || !timings) return;
    let live = true;
    speaking?.pause();
    const a = new Audio(src);
    a.preload = 'auto';
    audio.current = a;
    speaking = a;
    const set = (patch: Partial<State>) => {
      if (live) setS((p) => ({ ...(p.key === key ? p : { key, status: 'loading' as const, time: 0, words: null }), ...patch, key }));
    };
    fetch(timings).then((r) => r.json()).then((j: { words: SpokenWord[] }) => set({ words: j.words })).catch(() => set({ words: [] }));
    a.addEventListener('playing', () => set({ status: 'playing' }));
    a.addEventListener('pause', () => !a.ended && set({ status: 'paused', time: a.currentTime }));
    a.addEventListener('ended', () => set({ status: 'done', time: a.duration }));
    a.addEventListener('error', () => set({ status: 'failed' }));
    const tick = window.setInterval(() => !a.paused && set({ time: a.currentTime }), 50);
    if (!held.current) a.play().catch((e: DOMException) => set({ status: e.name === 'NotAllowedError' ? 'blocked' : 'failed' }));
    return () => {
      live = false;
      clearInterval(tick);
      a.pause();
      audio.current = null;
      if (speaking === a) speaking = null;
    };
  }, [key, src, timings]);

  // Pause and resume with the tour.
  const status = s.key === key ? s.status : 'loading';
  useEffect(() => {
    const a = audio.current;
    if (!a || a.ended) return;
    if (paused) a.pause();
    else if (a.paused && status !== 'blocked') {
      if (speaking !== a) speaking?.pause();
      speaking = a;
      a.play().catch(() => {});
    }
  }, [paused, status]);

  /** Play after the browser held it back — called from a click. */
  const play = () => {
    const a = audio.current;
    if (!a) return;
    if (speaking !== a) speaking?.pause();
    speaking = a;
    a.play().catch(() => {});
  };

  if (!key || !clip) return { status: 'off' as NarratorStatus, time: 0, words: null, play };
  return s.key === key ? { status: s.status, time: s.time, words: s.words, play } : { status: 'loading' as NarratorStatus, time: 0, words: null, play };
}
