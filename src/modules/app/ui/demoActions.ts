'use client';

import { useEffect, useRef } from 'react';

/**
 * Named steps a page can perform on request — fill a form, tick a choice,
 * submit — so the guided tour can "do it for me" through the same handlers a
 * person's clicks run. The page decides what a name means (and what its
 * optional argument says, e.g. "PA-12:Consent"); nothing happens when no page
 * on screen answers to it.
 */
const EVENT = 'ds-demo-action';
type Detail = { name: string; arg?: string };

export function runDemoAction(name: string, arg?: string) {
  window.dispatchEvent(new CustomEvent<Detail>(EVENT, { detail: { name, arg } }));
}

/** Perform `fn` when the tour asks for `name`. */
export function useDemoAction(name: string, fn: (arg?: string) => void) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<Detail>).detail;
      if (d?.name === name) latest.current(d.arg);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [name]);
}
