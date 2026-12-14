'use client';

import { sessionStore } from '@/modules/app/ui/sessionStore';

/**
 * The questionnaire's open questions — every "Don't know" — and where each was
 * sent: a person who would know, or a planned walkthrough. Answers are rarely
 * complete in one sitting (no documentation, new staff, knowledge split across
 * several executives), so an unknown is routed, not dropped. The interview
 * writes it; the walkthroughs page reads it, so a question the HR head could
 * not answer lands on the agenda of the session that settles it.
 */
export type OpenQuestion = {
  id: string;
  text: string;
  /** A person's name, `walkthrough:<id>`, or null while it is still unrouted. */
  to: string | null;
};

const store = sessionStore<{ open: OpenQuestion[] }>('ds-console-discovery-open-v1', { open: [] });

export const useOpenQuestions = (org: string): OpenQuestion[] => store.useFor(org).open;

/** The interview's current unknowns, keeping where each was already sent. */
export function syncOpen(org: string, list: { id: string; text: string }[]) {
  store.update(org, (s) => ({ open: list.map((q) => ({ ...q, to: s.open.find((o) => o.id === q.id)?.to ?? null })) }));
}

export function routeOpen(org: string, id: string, to: string | null) {
  store.update(org, (s) => ({ open: s.open.map((o) => (o.id === id ? { ...o, to } : o)) }));
}

export const resetOpen = (org?: string) => store.reset(org);
