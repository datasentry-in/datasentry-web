'use client';

import { sessionStore } from '@/modules/app/ui/sessionStore';
import { NO_EDITS, type RegisterEdits } from './flowGraph';
import type { Activity, NoticeVersion } from './types';

/**
 * Register edits made in this browser session, per client: an activity's lawful
 * basis or retention, a recipient's hosting country or contract, a notice's
 * draft or a newly published version. The RoPA and the notice pages write them;
 * the data flow map, the gap report and the consent pages read them — so a
 * change in one shows in the others, including in the console's other open
 * tabs. A new session starts from the register as recorded. A live app writes
 * these to its data layer, with the audit trail, instead.
 */
const store = sessionStore<RegisterEdits>('ds-console-register-edits-v2', NO_EDITS);

/** This session's edits to one client's register (stable between changes). */
export const useRegisterEdits = (org: string): RegisterEdits => store.useFor(org);

export function editActivity(org: string, id: string, patch: RegisterEdits['activities'][string]) {
  store.update(org, (e) => ({ ...e, activities: { ...e.activities, [id]: { ...e.activities[id], ...patch } } }));
}

export function editParty(org: string, id: string, patch: RegisterEdits['parties'][string]) {
  store.update(org, (e) => ({ ...e, parties: { ...e.parties, [id]: { ...e.parties[id], ...patch } } }));
}

/** A notice's versions as they now stand — a draft edited or a version published. */
export function editNotice(org: string, id: string, versions: NoticeVersion[]) {
  store.update(org, (e) => ({ ...e, notices: { ...e.notices, [id]: versions } }));
}

/** Draft activities into the register — from the discovery interview. Replaces an earlier draft of the same rows. */
export function addActivities(org: string, rows: Activity[]) {
  store.update(org, (e) => ({ ...e, added: [...(e.added ?? []).filter((a) => !rows.some((r) => r.id === a.id)), ...rows] }));
}

/** Drop the drafted activities, and any edits made to them. */
export function discardDraft(org: string) {
  store.update(org, (e) => {
    const ids = new Set((e.added ?? []).map((a) => a.id));
    return { ...e, added: [], activities: Object.fromEntries(Object.entries(e.activities).filter(([id]) => !ids.has(id))) };
  });
}

/** Back to the register as recorded. */
export const resetEdits = (org?: string) => store.reset(org);
