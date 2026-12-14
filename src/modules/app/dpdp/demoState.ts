'use client';

import { resetConsents, useSessionConsents } from './consentLedger';
import { resetOpen } from './discoveryOpen';
import { editCount } from './flowGraph';
import { resetEdits, useRegisterEdits } from './registerEdits';
import { resetTasks } from './tasksLive';

/**
 * Everything the demo changes in a session — register edits, consents given or
 * withdrawn on the public pages, attestations — set back to the data as
 * recorded. One client's, or (no argument) every client's. The guided tour
 * starts from here.
 */
export function resetDemo(org?: string) {
  resetEdits(org);
  resetConsents(org);
  resetTasks(org);
  resetOpen(org);
}

/** How much this session has changed for a client — for "N changes this session · Reset". */
export function useSessionChanges(org: string) {
  return editCount(useRegisterEdits(org)) + useSessionConsents(org).length;
}
