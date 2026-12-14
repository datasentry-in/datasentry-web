'use client';

import { useState } from 'react';
import { EVERY, cyclesOf, fieldwork } from '@/modules/app/dpdp/internalAudit';
import { clientData, personFor } from '@/modules/app/dpdp/mock/clients';
import { formatDate, parseDisplayDate } from '@/modules/app/dpdp/time';
import type { InternalAudit } from '@/modules/app/dpdp/types';
import { useToast } from '@/modules/app/ui/Toast';
import { Panel } from '@/modules/app/ui/ui';

/**
 * The audit as a recurring programme: how often it runs, who leads it, where a
 * late finding goes, and each cycle — what it found and how much is closed. The
 * schedule can change here; the next cycle moves with it.
 */
export default function AuditSchedule({ org }: { org: string }) {
  const d = clientData(org);
  const audit = d.internalAudit!;
  const toast = useToast();
  const [every, setEvery] = useState<InternalAudit['every']>(audit.every);
  const { last, next } = cyclesOf(audit);
  const escalate = personFor(d.owners, audit.escalateTo);

  // The next cycle, counted from the end of the last one's fieldwork when the schedule changes.
  const lastEnd = last ? parseDisplayDate(fieldwork(last).end) : null;
  const moved = every !== audit.every && lastEnd
    ? formatDate(new Date(lastEnd.getFullYear(), lastEnd.getMonth() + every, lastEnd.getDate()))
    : null;

  const change = (v: InternalAudit['every']) => {
    setEvery(v);
    if (v !== audit.every && lastEnd) {
      const on = formatDate(new Date(lastEnd.getFullYear(), lastEnd.getMonth() + v, lastEnd.getDate()));
      toast(`${EVERY[v]} — next audit from ${on}`, 'Department heads are told the new date. In the live app this is logged to the audit trail.');
    }
  };

  return (
    <Panel
      tour="audit-cycles"
      title="Audit cycles"
      sub={`Led by ${audit.lead} · a late finding escalates to ${escalate.name}${escalate.role ? `, ${escalate.role}` : ''}`}
      right={
        <label className="flex items-center gap-2 text-[13px] text-[var(--ds-text-2)]">
          Runs
          <select
            value={every}
            onChange={(e) => change(Number(e.target.value) as InternalAudit['every'])}
            className="rounded-md border border-[var(--ds-border-strong)] bg-[var(--ds-panel)] px-2 py-1 text-[13px] text-[var(--ds-text)] outline-none focus:border-[var(--ds-accent)]"
          >
            {([1, 3, 6, 12] as const).map((n) => <option key={n} value={n}>{EVERY[n].toLowerCase()}</option>)}
          </select>
        </label>
      }
      flush
    >
      <ul>
        {audit.cycles.map((c) => {
          const carried = c.found - c.closed;
          const scheduled = c.status === 'Scheduled';
          return (
            <li key={c.label} className="grid items-baseline gap-x-5 gap-y-0.5 border-b border-[var(--ds-border)] px-4 py-3 last:border-b-0 sm:px-5 md:grid-cols-[6rem_9rem_minmax(0,1fr)_12rem]">
              <span className="text-[13px] font-semibold">{c.label}</span>
              <span className="ds-figure text-[13px] text-[var(--ds-text-2)]">{scheduled && moved ? `From ${moved}` : c.fieldwork}</span>
              <span className="min-w-0 text-[13px] text-[var(--ds-text-2)]">{c.scope}</span>
              <span className="text-[13px] md:text-right">
                {scheduled ? (
                  <span className="text-[var(--ds-text-3)]">Scheduled{next === c ? ' — next' : ''}</span>
                ) : (
                  <>
                    <span className="ds-figure">{c.found}</span> found · <span className="ds-figure">{c.closed}</span> closed
                    {carried > 0 && <span className="text-[var(--ds-text-3)]"> · {carried} open</span>}
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
