'use client';

import { useState } from 'react';
import { useOpenQuestions } from '@/modules/app/dpdp/discoveryOpen';
import { clientData, personFor } from '@/modules/app/dpdp/mock/clients';
import { SECTION_1 } from '@/modules/app/dpdp/mock/interview';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import { Panel, Person } from '@/modules/app/ui/ui';
import When from './When';

/**
 * Walkthroughs before the first one runs: one joint session per process, with
 * the people who run it, the systems and paper to look at, and the questions
 * it settles — including every "Don't know" the questionnaire sent here.
 * One session open at a time, so the page stays a short list.
 */

const question = (id: string) => SECTION_1.find((q) => q.id === id)?.text ?? id;

function Medium({ m }: { m: 'screen' | 'paper' }) {
  return (
    <span className="inline-flex w-[3.25rem] shrink-0 items-center gap-1 text-[11px] text-[var(--ds-text-3)]" title={m === 'screen' ? 'Shown on screen' : 'A paper record, seen in person'}>
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {m === 'screen'
          ? <><rect x="2" y="3" width="12" height="8" rx="1" /><path d="M6 13.5h4M8 11v2.5" /></>
          : <><path d="M4 2h5.5L12 4.5V14H4z" /><path d="M9.5 2v2.5H12M6 8h4M6 10.5h4" /></>}
      </svg>
      {m === 'screen' ? 'Screen' : 'Paper'}
    </span>
  );
}

export default function WalkthroughPlan({ org }: { org: string }) {
  const d = clientData(org);
  const plan = d.walkthroughPlan;
  const routed = useOpenQuestions(org);
  const [open, setOpen] = useState<string | null>(plan[0]?.id ?? null);
  useDemoAction('walkthrough:open', (id) => id && setOpen(id));

  return (
    <Panel
      tour="walkthrough-plan"
      title="Planned walkthroughs"
      sub="One per process, HR first — with the people who run it, on their own screens and paper"
      flush
    >
      <ul>
        {plan.map((w) => {
          const here = open === w.id;
          const sent = routed.filter((q) => q.to === `walkthrough:${w.id}`);
          const settles = w.settles.filter((id) => !sent.some((q) => q.id === id));
          return (
            <li key={w.id} className="border-b border-[var(--ds-border)] last:border-b-0">
              <button
                type="button"
                onClick={() => setOpen(here ? null : w.id)}
                aria-expanded={here}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--ds-subtle)] sm:px-5"
              >
                <span className="ds-id w-12 shrink-0 text-[12px] text-[var(--ds-text-3)]">{w.id}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{w.process}</span>
                  <span className="block truncate text-[12px] text-[var(--ds-text-3)]">
                    {w.department} · {w.experts.map((r) => personFor(d.owners, r).name).join(', ')}
                  </span>
                </span>
                {sent.length > 0 && (
                  <span className="hidden shrink-0 rounded-full bg-[var(--ds-accent-weak)] px-2 py-0.5 text-[11px] font-medium text-[var(--ds-accent-hover)] sm:inline">
                    {sent.length} from the questionnaire
                  </span>
                )}
                <span className="w-24 shrink-0 text-right text-[12px] text-[var(--ds-text-2)]">
                  {w.date ? <When date={w.date} kind="event" /> : <span className="text-[var(--ds-text-3)]">To schedule</span>}
                </span>
                <svg viewBox="0 0 16 16" className={`h-3.5 w-3.5 shrink-0 text-[var(--ds-text-3)] transition-transform ${here ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                  <path d="m6 4 4 4-4 4" />
                </svg>
              </button>
              <div className="ds-collapse" data-open={here}>
                <div>
                  <div className="grid gap-6 px-4 pb-5 pt-1 sm:px-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:pl-[4.75rem]">
                    <div>
                      <p className="ds-meta text-[12px] text-[var(--ds-text-3)]">What we look at</p>
                      <ul className="mt-1.5 space-y-1.5">
                        {w.look.map((l) => (
                          <li key={l.what} className="flex items-baseline gap-2 text-[13px] leading-snug text-[var(--ds-text)]">
                            <Medium m={l.medium} />
                            <span className="min-w-0">{l.what}</span>
                          </li>
                        ))}
                      </ul>
                      <p className="ds-meta mt-4 text-[12px] text-[var(--ds-text-3)]">With</p>
                      <ul className="mt-1.5 space-y-1.5">
                        {w.experts.map((r) => <li key={r}><Person {...personFor(d.owners, r)} /></li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="ds-meta text-[12px] text-[var(--ds-text-3)]">Questions it settles</p>
                      <ul className="mt-1.5 space-y-2">
                        {sent.map((q) => (
                          <li key={q.id} className="ds-fade-in text-[13px] leading-snug">
                            <span className="block text-[var(--ds-text)]">{q.text}</span>
                            <span className="text-[12px] font-medium text-[var(--ds-accent-hover)]">“Don’t know” on the questionnaire — sent here</span>
                          </li>
                        ))}
                        {settles.map((id) => (
                          <li key={id} className="text-[13px] leading-snug text-[var(--ds-text-2)]">{question(id)}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
