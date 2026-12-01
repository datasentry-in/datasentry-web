'use client';

import { useSyncExternalStore } from 'react';

/**
 * State kept for this browser session, one value per key (a client's slug),
 * read through useSyncExternalStore so prerendered HTML (the empty value) never
 * mismatches. Kept in sessionStorage — a new session starts empty — and, unless
 * `shared: false`, shared with the console's other open tabs over a
 * BroadcastChannel: a tab opened from the console (a client's public consent
 * page, say) asks the others for their state when it has none, and every write
 * shows in all of them. State that belongs to one tab — the guided tour's place —
 * is not shared.
 */
export function sessionStore<T>(name: string, empty: T, { shared = true }: { shared?: boolean } = {}) {
  type All = Record<string, T>;
  let listeners: (() => void)[] = [];
  let cache: { raw: string | null; all: All } = { raw: null, all: {} };
  const emit = () => listeners.forEach((l) => l());

  const readRaw = () => {
    try {
      return sessionStorage.getItem(name);
    } catch {
      return null;
    }
  };
  const store = (raw: string) => {
    try {
      sessionStorage.setItem(name, raw);
    } catch {
      /* storage blocked — the state lasts until reload */
    }
  };
  const readAll = (): All => {
    const raw = readRaw();
    if (raw !== cache.raw) {
      let all: All = {};
      try {
        all = raw ? (JSON.parse(raw) as All) : {};
      } catch {
        all = {};
      }
      cache = { raw, all };
    }
    return cache.all;
  };

  // In the browser only: the module also runs while prerendering.
  const channel = shared && typeof window !== 'undefined' && 'BroadcastChannel' in window ? new BroadcastChannel(`ds:${name}`) : null;
  if (channel) {
    channel.onmessage = (e: MessageEvent<{ raw?: string; hello?: true }>) => {
      if (e.data.hello) {
        const raw = readRaw();
        if (raw && raw !== '{}') channel.postMessage({ raw });
      } else if (typeof e.data.raw === 'string' && e.data.raw !== readRaw()) {
        store(e.data.raw);
        emit();
      }
    };
    if (!readRaw()) channel.postMessage({ hello: true });
  }

  const writeAll = (all: All) => {
    const raw = JSON.stringify(all);
    store(raw);
    channel?.postMessage({ raw });
    emit();
  };
  const subscribe = (l: () => void) => {
    listeners = [...listeners, l];
    return () => {
      listeners = listeners.filter((x) => x !== l);
    };
  };

  return {
    /** The value for `key` (stable between changes); `empty` while prerendering. */
    useFor(key: string): T {
      return useSyncExternalStore(subscribe, () => readAll()[key] ?? empty, () => empty);
    },
    get: (key: string): T => readAll()[key] ?? empty,
    update(key: string, fn: (current: T) => T) {
      const all = readAll();
      writeAll({ ...all, [key]: fn(all[key] ?? empty) });
    },
    /** Back to empty — for one key, or every key. */
    reset(key?: string) {
      if (key === undefined) {
        writeAll({});
        return;
      }
      const all = { ...readAll() };
      delete all[key];
      writeAll(all);
    },
  };
}
