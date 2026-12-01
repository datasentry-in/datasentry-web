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

/**
 * Clips fetched ahead, by src — the step being set up and the one after it — so a card's voice starts
 * as the card shows instead of waiting on the network (a clip the CDN edge hasn't cached takes most of
 * a second). Each is taken once by the narrator; the oldest are let go past a few.
 */
const ahead = new Map<string, HTMLAudioElement>();
const aheadWords = new Map<string, Promise<SpokenWord[]>>();
const AHEAD = 4;
/** Let an audio element go: stop it and drop its media, so finished clips don't pile up as players. */
const release = (a: HTMLAudioElement) => {
  a.pause();
  a.removeAttribute('src');
  a.load();
};
const wordsOf = (timings: string) =>
  fetch(timings).then((r) => r.json()).then((j: { words: SpokenWord[] }) => j.words).catch(() => [] as SpokenWord[]);

/** Start fetching a clip and its word timings before its card shows. */
export function preloadClip(clip: Clip | null) {
  if (!clip || typeof window === 'undefined') return;
  if (!ahead.has(clip.src)) {
    const a = new Audio();
    a.preload = 'auto';
    a.src = clip.src;
    ahead.set(clip.src, a);
  }
  if (!aheadWords.has(clip.timings)) aheadWords.set(clip.timings, wordsOf(clip.timings));
  while (ahead.size > AHEAD) {
    const [src, a] = ahead.entries().next().value!;
    ahead.delete(src);
    release(a);
  }
  while (aheadWords.size > AHEAD) aheadWords.delete(aheadWords.keys().next().value!);
}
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
    // The clip fetched ahead when there is one (already buffered), else a fresh one.
    const a = ahead.get(src) ?? new Audio(src);
    ahead.delete(src);
    a.preload = 'auto';
    audio.current = a;
    speaking = a;
    const set = (patch: Partial<State>) => {
      if (live) setS((p) => ({ ...(p.key === key ? p : { key, status: 'loading' as const, time: 0, words: null }), ...patch, key }));
    };
    const words = aheadWords.get(timings) ?? wordsOf(timings);
    aheadWords.delete(timings);
    words.then((w) => set({ words: w }));
    a.addEventListener('playing', () => set({ status: 'playing' }));
    a.addEventListener('pause', () => !a.ended && set({ status: 'paused', time: a.currentTime }));
    a.addEventListener('ended', () => set({ status: 'done', time: a.duration }));
    a.addEventListener('error', () => set({ status: 'failed' }));
    const tick = window.setInterval(() => !a.paused && set({ time: a.currentTime }), 50);
    if (!held.current) a.play().catch((e: DOMException) => set({ status: e.name === 'NotAllowedError' ? 'blocked' : 'failed' }));
    return () => {
      live = false;
      clearInterval(tick);
      release(a);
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
