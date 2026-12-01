'use client';

import { useMemo } from 'react';
import { sessionStore } from '@/modules/app/ui/sessionStore';
import { clientData } from './mock/clients';
import { erasureTasks } from './consent';
import { useSessionConsents } from './consentLedger';
import { applyEdits } from './flowGraph';
import { useRegisterEdits } from './registerEdits';
import type { FulfilmentTask } from './types';

/**
 * A client's fulfilment tasks as they stand this session: the recorded ones,
 * plus the erasure tasks this session's withdrawals raised (one per system the
 * register lists, generated live), with any attestations made since. The Tasks
 * page, the sidebar count and the consent pages all read this one list.
 */
type Attested = Record<string, Pick<FulfilmentTask, 'status' | 'attestation'>>;
const store = sessionStore<Attested>('ds-console-task-attestations', {});

const num = (id: string) => Number(id.replace(/\D/g, '')) || 0;

export function useTasks(org: string): FulfilmentTask[] {
  const session = useSessionConsents(org);
  const edits = useRegisterEdits(org);
  const attested = store.useFor(org);
  return useMemo(() => {
    const d = clientData(org);
    const { activities, parties, notices } = applyEdits(d, edits);
    const recipients = (activity: string) =>
      d.transfers.filter((t) => t.activity === activity)
        .map((t) => parties.find((p) => p.id === t.to)!)
        .filter((p) => p.kind === 'processor')
        .map((p) => p.label);
    let next = Math.max(0, ...d.tasks.map((t) => num(t.id))) + 1;
    const raised: FulfilmentTask[] = [];
    for (const r of [...session].reverse()) {
      const ts = erasureTasks(r, { notices, activities, recipients, owners: d.owners, firstId: next });
      next += ts.length;
      raised.unshift(...ts);
    }
    return [...raised, ...d.tasks].map((t) => (attested[t.id] ? { ...t, ...attested[t.id] } : t));
  }, [org, session, edits, attested]);
}

/** Record an owner's attestation — kept for the session, so every page sees it. */
export function attestTask(org: string, id: string, attestation: NonNullable<FulfilmentTask['attestation']>) {
  store.update(org, (a) => ({ ...a, [id]: { status: 'Attested', attestation } }));
}

export const resetTasks = (org?: string) => store.reset(org);

/** Still waiting on its owner. */
export const isOpen = (t: FulfilmentTask) => t.status === 'Open' || t.status === 'Overdue';
