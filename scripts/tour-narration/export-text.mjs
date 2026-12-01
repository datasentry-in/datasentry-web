#!/usr/bin/env node
/**
 * Prints what every guided-tour card says aloud, as JSON, for generate.py:
 * { voice, lang, pauses, pronounce, clips: [{ key, text, hash }] }. Loads the tour's own steps
 * (src/modules/app/dpdp/tour.ts, through jiti with the app's `@/` alias), so the
 * text read aloud is always the cards' own.
 *
 *   node scripts/tour-narration/export-text.mjs
 */
import { createJiti } from 'jiti';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const jiti = createJiti(import.meta.url, { alias: { '@': path.join(root, 'src') } });

const { narrationEntries, NARRATION_VOICE, NARRATION_PAUSES, PRONOUNCE } = await jiti.import(path.join(root, 'src/modules/app/dpdp/tourNarration.ts'));

process.stdout.write(`${JSON.stringify({ ...NARRATION_VOICE, pauses: NARRATION_PAUSES, pronounce: PRONOUNCE, clips: narrationEntries() }, null, 2)}\n`);
