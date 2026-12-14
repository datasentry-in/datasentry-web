import manifest from './tourNarration.manifest.json';
import { TOUR } from './tour';

/**
 * The guided tour read aloud: clips recorded ahead with Kokoro
 * (scripts/tour-narration/generate.py), one per step, in
 * public/dpdp-tour/narration/ — each with the time every word is spoken, so the
 * card fades its words in as they're read — and a manifest of each clip's text
 * hash and length. After firma.bz's tour narration.
 *
 * A clip plays only while its hash matches the card's current text: change a
 * card's words and it goes quiet (the tour times itself) until the clips are
 * made again.
 */

/**
 * The narrator: Kokoro-82M's `af_heart` — the American English female voice Kokoro rates highest —
 * at normal speed. Chosen on 1 Dec 2026 after Kokoro's two Indian female voices (`hf_alpha`,
 * `hf_beta`, trained on Hindi) mispronounced too much English to carry the tour. Changing it
 * remakes every clip.
 */
export const NARRATION_VOICE = { voice: 'af_heart', lang: 'a' } as const;

/** Silence added at punctuation, in seconds, on top of Kokoro's own (as firma's). Changing it remakes every clip. */
export const NARRATION_PAUSES = { sentence: 0.25, clause: 0.15, comma: 0.1 };

/**
 * Words pinned to a pronunciation, as Kokoro phonemes for each pronunciation set ('a' American,
 * 'b' British) — e.g. `data: 'dˈɑTə'`. The generator marks each one, as a whole word, wherever a card
 * says it, so pin only a word the tour uses one way. Changing a pin remakes the clips that say it.
 *
 * - `live`: as in "live TV", never the verb — Kokoro reads "runs the interview live" as "to live".
 *   (Where a card needs the verb, write "reside" or the like.)
 * - `lives`: the verb, as in "lives in town" — Kokoro read "where talent-pool data lives" as "save lives".
 * - `read`: the present tense ("reed") — Kokoro read "all read the same data" as "red".
 * - `close`: the verb ("cloze") — Kokoro read "as findings close" as "close by". (Write "near" for the other.)
 */
const PINS = { live: 'lˈIv', lives: 'lˈɪvz', read: 'ɹˈid', close: 'klˈOz' };
export const PRONOUNCE: Record<'a' | 'b', Record<string, string>> = { a: PINS, b: PINS };

/** The pins a text uses: only those count towards its clip's fingerprint. */
const pinsIn = (text: string) =>
  Object.fromEntries(Object.entries(PRONOUNCE[NARRATION_VOICE.lang]).filter(([word]) => new RegExp(`\\b${word}\\b`, 'i').test(text)));

/** Where the clips are served from. */
const BASE = '/dpdp-tour/narration';

/** How the narrator should say what the card writes: citations, IDs and acronyms in words. */
export function speakable(s: string) {
  return s
    .replace(/\bs\.(\d+)\((\d+)\)\(([a-z]+)\)/g, 'section $1, sub-section $2, clause $3')
    .replace(/\bs\.(\d+)\((\d+)\)/g, 'section $1, sub-section $2')
    .replace(/\bs\.(\d+)\(([a-z]+)\)/g, 'section $1, clause $2')
    .replace(/\bs\.(\d+)/g, 'section $1')
    .replace(/\bRoPA\b/g, 'Ropa')
    .replace(/\bDPDP\b/g, 'D P D P')
    .replace(/\bBGV\b/g, 'background verification')
    .replace(/\bDPA\b/g, 'D P A')
    .replace(/\bDPO\b/g, 'D P O')
    .replace(/\bPA-(\d+)/g, 'P A $1')
    .replace(/\bG-0?(\d+)/g, 'G $1')
    .replace(/\bv(\d+)\b/g, 'version $1')
    .replace(/\s+[—–]\s+/g, ', ')
    .replace(/→/g, '');
}

/** What a step's narration says: its title, then its words (or its `spoken` override), said aloud. */
export const narrationText = (step: { title: string; body: string; spoken?: string }) =>
  speakable(`${step.title}. ${step.spoken ?? step.body}`);

/** FNV-1a, as eight hex digits: the fingerprint that tells a clip from a stale one. */
function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const hashOf = (text: string) => fnv(JSON.stringify([NARRATION_VOICE, NARRATION_PAUSES, pinsIn(text), text]));

/** A step's clip name: its chapter and its place in it, from 1 ("consent-3"). */
export const narrationKey = (chapter: string, n: number) => `${chapter}-${n + 1}`;

/** Every step's clip, for the generator: key, text and hash. */
export const narrationEntries = () =>
  TOUR.flatMap((c) => c.steps.map((s, n) => {
    const text = narrationText(s);
    return { key: narrationKey(c.id, n), text, hash: hashOf(text) };
  }));

type Manifest = { voice: string; clips: Record<string, { hash: string; seconds: number }> };

/** A step's clip — the audio, its word timings and its length — or null when there is none for its current words. */
export function narrationClip(chapter: string, n: number, step: { title: string; body: string; spoken?: string }) {
  const key = narrationKey(chapter, n);
  const clip = (manifest as Manifest).clips[key];
  if (!clip || clip.hash !== hashOf(narrationText(step))) return null;
  // The hash in the URL: a re-recorded clip is a new address, so browsers may keep each one cached for good.
  return { src: `${BASE}/${key}.m4a?v=${clip.hash}`, timings: `${BASE}/${key}.json?v=${clip.hash}`, seconds: clip.seconds };
}
