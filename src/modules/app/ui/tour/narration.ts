'use client';

import { useEffect, useState } from 'react';

/**
 * The tour's narrator: the browser's own speech (Web Speech API), so the
 * voice always says exactly what the card says — nothing to record, nothing to
 * go stale. Sentences are spoken one utterance at a time (Chrome cuts long
 * ones off), and the words spoken so far are reported so the card can fade
 * the rest — exact where the voice reports word boundaries, paced by time
 * where it doesn't. Speech needs a click on the page first; when the browser
 * refuses, the status says so and the tour falls back to a reading timer.
 */

export type NarratorStatus = 'off' | 'idle' | 'speaking' | 'done' | 'blocked' | 'unsupported';

/** Words a narrator reads differently from how they are written. */
export function speakable(s: string) {
  return s
    .replace(/\bs\.(\d+)\((\d+)\)/g, 'section $1 $2')
    .replace(/\bs\.(\d+)/g, 'section $1')
    .replace(/\bRoPA\b/g, 'Ropa')
    .replace(/\bDPDP\b/g, 'D P D P')
    .replace(/\bBGV\b/g, 'background verification')
    .replace(/\bDPA\b/g, 'D P A')
    .replace(/\bPA-(\d+)/g, 'P A $1')
    .replace(/\bN-0?(\d+)/g, 'notice $1')
    .replace(/\bG-0?(\d+)/g, 'G $1')
    .replace(/\bv(\d+)\b/g, 'version $1')
    .replace(/[—–]/g, ',')
    .replace(/→/g, '');
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** The English voice that sounds best here: Indian English first, then British, then any. */
function pickVoice(): SpeechSynthesisVoice | null {
  const score = (v: SpeechSynthesisVoice) =>
    (v.lang === 'en-IN' ? 40 : v.lang.startsWith('en-GB') ? 30 : 20) + (/natural|neural|premium|enhanced|google/i.test(v.name) ? 10 : 0);
  return window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en')).sort((a, b) => score(b) - score(a))[0] ?? null;
}
// Voices load asynchronously; asking early fills the list.
if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.getVoices();

/**
 * Speak `text` while `key` is set and `on` is true; a new key starts over.
 * Returns where it is and how many of the text's words have been spoken.
 */
export function useNarrator(key: string | null, text: string, on: boolean): { status: NarratorStatus; spoken: number } {
  const [s, setS] = useState<{ key: string | null; status: NarratorStatus; spoken: number }>({ key: null, status: 'idle', spoken: 0 });

  useEffect(() => {
    if (!key || !on) return;
    const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
    if (!synth) {
      const t = window.setTimeout(() => setS({ key, status: 'unsupported', spoken: 0 }), 0);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    // Sentences, each with the index of its first word in the whole text.
    let at = 0;
    // Split where a sentence ends and a space follows — never inside "s.8(7)".
    const chunks = text.split(/(?<=[.!?])\s+/).map((c) => {
      const chunk = { text: speakable(c.trim()), start: at, words: words(c) };
      at += chunk.words;
      return chunk;
    }).filter((c) => c.text);
    const voice = pickVoice();
    let i = 0;
    let startedAt = 0;
    let boundaries = false;

    const report = (status: NarratorStatus, spoken: number) => {
      if (!cancelled) setS((p) => ({ key, status, spoken: status === 'blocked' ? spoken : Math.max(p.key === key ? p.spoken : 0, spoken) }));
    };
    const speakNext = () => {
      if (cancelled) return;
      if (i >= chunks.length) {
        report('done', at);
        return;
      }
      const c = chunks[i];
      const u = new SpeechSynthesisUtterance(c.text);
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang;
      }
      u.rate = 1.03;
      u.onstart = () => {
        startedAt = performance.now();
        report('speaking', c.start);
      };
      u.onboundary = (e) => {
        if (e.name !== 'word') return;
        boundaries = true;
        report('speaking', c.start + Math.min(c.words, words(c.text.slice(0, e.charIndex)) + 1));
      };
      u.onend = () => {
        report('speaking', c.start + c.words);
        i++;
        speakNext();
      };
      u.onerror = (e) => {
        if (cancelled || e.error === 'interrupted' || e.error === 'canceled') return;
        if (e.error === 'not-allowed') report('blocked', at);
        else {
          i++;
          speakNext();
        }
      };
      synth.speak(u);
    };
    // Paced by time when the voice reports no word boundaries (most network voices). A voice that never
    // starts, or stops mid-sentence, counts as held back: the card shows its words and the tour times itself.
    let askedAt = 0;
    const pace = window.setInterval(() => {
      if (i >= chunks.length) return;
      const now = performance.now();
      if (!startedAt && askedAt && now - askedAt > 2500) {
        report('blocked', at);
        synth.cancel();
        cancelled = true;
        return;
      }
      if (startedAt && !synth.speaking && !synth.pending && now - startedAt > 1500) {
        report('blocked', at);
        cancelled = true;
        return;
      }
      if (boundaries || !startedAt) return;
      const c = chunks[i];
      report('speaking', c.start + Math.min(c.words, Math.floor(((now - startedAt) / 1000) * 2.6)));
    }, 120);
    synth.cancel();
    const start = window.setTimeout(() => {
      askedAt = performance.now();
      speakNext();
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(start);
      clearInterval(pace);
      synth.cancel();
    };
  }, [key, text, on]);

  if (!on) return { status: 'off', spoken: 0 };
  return s.key === key ? { status: s.status, spoken: s.spoken } : { status: 'idle', spoken: 0 };
}

/** Stop any narration now — closing the tour. */
export function hush() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}
