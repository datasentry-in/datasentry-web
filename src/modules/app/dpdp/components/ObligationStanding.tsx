'use client';

import Link from 'next/link';
import { GROUPS } from '@/modules/app/dpdp/obligations';
import { clientData } from '@/modules/app/dpdp/mock/clients';
import { liveGaps } from '@/modules/app/dpdp/flowGraph';
import { useRegisterEdits } from '@/modules/app/dpdp/registerEdits';
import { demoPath } from '@/modules/app/dpdp/routes';
import { STAGE, WHERE, standing, standingNote, type Stage } from '@/modules/app/dpdp/standing';
import { DemoNote } from '@/modules/app/ui/ui';

/**
 * The client's overview, built on the Act: its ten obligations in the four
 * groups of the briefing, each with how far it has got and what stands in the
 * way. Live — the gap report with this session's register edits, and the
 * internal audit's open findings. Each row leads to the module where the work
 * on it is done.
 */
export default function ObligationStanding({ org, short }: { org: string; short: string }) {
  const d = clientData(org);
  const rows = standing(d, liveGaps(d, useRegisterEdits(org)));
  const count = (...s: Stage[]) => rows.filter((r) => s.includes(r.stage)).length;
  const discovery = !d.registerBuilt;
  const summary = discovery && count('pending') === rows.length
    ? `${short} is in discovery: each obligation is assessed once the register is built.`
    : [
        [count('minimum', 'full'), 'met'],
        [count('fixing'), 'being fixed'],
        [count('gaps'), 'with findings open'],
        [count('pending'), 'not assessed yet'],
      ].filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(' · ');

  return (
    <section className="space-y-3" data-tour="overview-obligations">
      <div>
        <h2 className="text-[17px] font-semibold tracking-[-0.015em]">The Act&rsquo;s ten obligations</h2>
        <p className="mt-0.5 text-[13px] text-[var(--ds-text-3)]">{summary}</p>
      </div>
      <div className="overflow-hidden rounded-lg border border-[var(--ds-border)]">
        {GROUPS.map((g, gi) => (
          <div key={g.id} className={gi ? 'border-t border-[var(--ds-border)]' : ''}>
            <p className="border-b border-[var(--ds-border)] bg-[var(--ds-subtle)] px-4 py-1.5 text-[12px] font-medium text-[var(--ds-text-2)]">{g.title}</p>
            <ul className="divide-y divide-[var(--ds-border)]">
              {rows.filter((r) => r.obligation.group === g.id).map((r) => {
                const note = standingNote(r);
                const muted = r.stage === 'pending';
                return (
                  <li key={r.obligation.id}>
                    <Link
                      href={demoPath(org, WHERE[r.obligation.id])}
                      className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--ds-subtle)]"
                    >
                      <Meter stage={r.stage} />
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[13px] font-medium ${muted ? 'text-[var(--ds-text-2)]' : 'text-[var(--ds-text)]'}`}>{r.obligation.title}</span>
                        <span className="block truncate text-[12px] text-[var(--ds-text-3)] sm:hidden">{note}</span>
                      </span>
                      <span className="hidden w-64 shrink-0 truncate text-[12px] text-[var(--ds-text-3)] sm:block">{note}</span>
                      <span className="w-24 shrink-0 text-right text-[12px] text-[var(--ds-text-2)]">{STAGE[r.stage].label}</span>
                      <span aria-hidden className="text-[var(--ds-text-3)] transition-colors group-hover:text-[var(--ds-accent)]">→</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <DemoNote>
        Nothing here is entered by hand. Each finding on the gap report and the internal audit is filed under the obligation
        its first provision belongs to; an obligation with none open is met, and full once the internal audit has nothing open on it either.
      </DemoNote>
    </section>
  );
}

/** Four steps — gaps open, being fixed, minimum met, full — filled as far as the obligation has got. */
function Meter({ stage }: { stage: Stage }) {
  const { step, label } = STAGE[stage];
  const colour = step >= 3 ? 'var(--ds-ok)' : 'var(--ds-warn)';
  return (
    <span className="flex shrink-0 gap-0.5" role="img" aria-label={label}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className="h-1.5 w-2.5 rounded-full" style={{ background: i <= step ? colour : 'var(--ds-subtle-2)' }} />
      ))}
    </span>
  );
}
