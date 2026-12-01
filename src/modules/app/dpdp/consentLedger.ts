'use client';

import { useMemo } from 'react';
import { sessionStore } from '@/modules/app/ui/sessionStore';
import { clientData } from './mock/clients';
import { recordHash } from './consent';
import type { ConsentRecord } from './types';

/**
 * Consents given and withdrawn in this browser session — on the client's
 * public pages (the candidate consent page, the employee page, the withdrawal
 * page) — chained onto the recorded ledger: each new record carries the hash
 * of the one before it. The console's other open tabs see each one arrive.
 * A live app appends to its own ledger on the server instead.
 */
type Session = { records: ConsentRecord[] };
const store = sessionStore<Session>('ds-console-consents', { records: [] });

/** This session's records for a client, newest first. */
export const useSessionConsents = (org: string): ConsentRecord[] => store.useFor(org).records;

/** The ledger as listed: this session's records on top of the recorded ones. */
export function useLedger(org: string): ConsentRecord[] {
  const session = useSessionConsents(org);
  return useMemo(() => [...session, ...(clientData(org).consent?.ledger ?? [])], [session, org]);
}

const num = (id: string) => Number(id.replace(/\D/g, '')) || 0;

/**
 * Append a record: the next ID, and — for a withdrawal or an expiry — the
 * reference its erasure tasks are raised under. Call from an event handler.
 */
export function appendConsent(org: string, draft: Omit<ConsentRecord, 'id' | 'prev' | 'hash' | 'raised'>): ConsentRecord {
  const recorded = clientData(org).consent;
  const ledger = [...store.get(org).records, ...(recorded?.ledger ?? [])];
  const id = `CR-${String(Math.max(0, ...ledger.map((r) => num(r.id))) + 1).padStart(4, '0')}`;
  const prefix = draft.action === 'Expired' ? 'RX' : 'CW';
  const refs = ledger.map((r) => r.raised).filter((x): x is string => !!x && x.startsWith(prefix) && /^\w\w-\d{4}$/.test(x));
  const raised = draft.action === 'Granted' ? undefined : `${prefix}-${String(Math.max(0, ...refs.map(num)) + 1).padStart(4, '0')}`;
  const unchained = { ...draft, id, ...(raised ? { raised } : {}) };
  const prev = ledger[0]?.hash ?? recorded?.anchor ?? '';
  const record: ConsentRecord = { ...unchained, prev, hash: recordHash(unchained, prev) };
  store.update(org, (s) => ({ records: [record, ...s.records] }));
  return record;
}

/** Forget this session's consents — one client's, or every client's. */
export const resetConsents = (org?: string) => store.reset(org);
