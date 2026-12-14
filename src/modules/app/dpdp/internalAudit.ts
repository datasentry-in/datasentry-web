import { parseDisplayDate } from './time';
import type { AuditCycle, AuditFinding, InternalAudit } from './types';

/**
 * The internal audit's logic: what is still open, what is past its close-by
 * date (live from the clock, never stored), and where the cycles stand. The
 * page, the overview's worklist and the bell all read it.
 */

export const auditOpen = (f: AuditFinding) => f.status === 'Open' || f.status === 'In progress';

/** Past its close-by date and still open. Needs the real clock: false until it is known. */
export const auditLate = (f: AuditFinding, now: number | null) =>
  now !== null && auditOpen(f) && (parseDisplayDate(f.due)?.getTime() ?? Infinity) < now;

/** The latest cycle that has run, and the next one scheduled. */
export function cyclesOf(a: InternalAudit) {
  return {
    last: a.cycles.find((c) => c.status !== 'Scheduled') ?? null,
    next: a.cycles.find((c) => c.status === 'Scheduled') ?? null,
  };
}

export const EVERY: Record<InternalAudit['every'], string> = { 1: 'Every month', 3: 'Every quarter', 6: 'Every six months', 12: 'Every year' };

/** A cycle's fieldwork dates ("08–19 Mar 2027") as display dates: "08 Mar 2027" and "19 Mar 2027". */
export function fieldwork(c: AuditCycle) {
  const [a, end] = c.fieldwork.split('–').map((x) => x.trim());
  const start = /^\d+$/.test(a) ? `${a} ${end.split(' ').slice(1).join(' ')}` : a;
  return { start, end };
}
