'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  GROUPS, LADDER, OBLIGATIONS, PATH, PENALTIES, PENALTY_FACTORS, ROLES, SCOPE_NOTES, penalty,
} from '@/modules/app/dpdp/obligations';
import { DEADLINE } from '@/modules/app/dpdp/statute';
import { useNow } from '@/modules/app/dpdp/useNow';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import { CiteLink } from '@/modules/app/ui/ui';
import Ladder from './Ladder';

/**
 * The obligations briefing a consultant shows a prospect's leadership before
 * any engagement — a pitch deck, not a client page, so it holds no client's
 * data. One screen at a time, so nothing competes for attention: who the Act
 * applies to, what it asks (ten obligations in four groups, each with an
 * example), what it costs to miss, the road to compliant, and how the
 * engagement gets there. Once a client is onboarded, its overview shows where
 * it stands on the same ten obligations. The tour moves the deck through the
 * same handlers.
 */

const STEPS = ['Who it applies to', 'What it asks', 'What it costs', 'The road to compliant', 'Getting there'] as const;

export default function ObligationsBriefing() {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(OBLIGATIONS[0].id);
  const [rung, setRung] = useState(LADDER[0].id);
  const top = useRef<HTMLDivElement>(null);

  const go = (i: number) => {
    const n = Math.max(0, Math.min(STEPS.length - 1, i));
    setStep(n);
    // Bring the step's top into view when it is above the fold (a long step, read to the end).
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 56) {
      window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 72, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  };
  useDemoAction('briefing:step', (n) => n && go(Number(n) - 1));
  useDemoAction('briefing:pick', (id) => {
    if (!id) return;
    setStep(1);
    setPicked(id);
  });
  useDemoAction('briefing:rung', (id) => {
    if (!id) return;
    setStep(3);
    setRung(id);
  });

  // ← and → step through, unless focus is in a field.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (e.key === 'ArrowRight') setStep((s) => Math.min(STEPS.length - 1, s + 1));
      else if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  return (
    <div className="space-y-6" ref={top}>
      <Stepper step={step} onGo={go} />

      <div key={step} className="ds-step-in min-h-[22rem]">
        {step === 0 && <Roles />}
        {step === 1 && <Asks picked={picked} onPick={setPicked} />}
        {step === 2 && <Costs />}
        {step === 3 && <Road rung={rung} onRung={setRung} />}
        {step === 4 && <Path />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ds-border)] pt-4">
        <p className="text-[12px] text-[var(--ds-text-3)]">
          From the DPDP Act 2023 and the DPDP Rules 2025. Check provisions against the Gazette before a document relies on them.
        </p>
        <div className="flex items-center gap-2">
          {step > 0 && (
            <button type="button" onClick={() => go(step - 1)} className="rounded-md border border-[var(--ds-border-strong)] bg-[var(--ds-panel)] px-3 py-1.5 text-[13px] font-medium text-[var(--ds-text)] transition-colors hover:bg-[var(--ds-subtle)]">
              Back
            </button>
          )}
          {step < STEPS.length - 1 && (
            <button
              type="button"
              onClick={() => go(step + 1)}
              data-tour="briefing-next"
              className="rounded-md bg-[var(--ds-accent)] px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)]"
            >
              Next: {STEPS[step + 1].toLowerCase()}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- stepper */

function Stepper({ step, onGo }: { step: number; onGo: (i: number) => void }) {
  return (
    <nav aria-label="Briefing" className="flex items-center gap-1 overflow-x-auto">
      {STEPS.map((s, i) => {
        const here = i === step;
        return (
          <div key={s} className="flex shrink-0 items-center gap-1">
            {i > 0 && <span aria-hidden className="h-px w-3 bg-[var(--ds-border-strong)] sm:w-5" />}
            <button
              type="button"
              onClick={() => onGo(i)}
              aria-current={here ? 'step' : undefined}
              className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[13px] transition-colors ${
                here ? 'bg-[var(--ds-accent-weak)] font-medium text-[var(--ds-accent-hover)]' : 'text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)] hover:text-[var(--ds-text)]'
              }`}
            >
              <span className={`ds-figure flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium ${
                here ? 'bg-[var(--ds-accent)] text-white' : i < step ? 'bg-[var(--ds-subtle-2)] text-[var(--ds-text-2)]' : 'border border-[var(--ds-border-strong)] text-[var(--ds-text-3)]'
              }`}>
                {i + 1}
              </span>
              <span className={here ? '' : 'hidden md:inline'}>{s}</span>
            </button>
          </div>
        );
      })}
    </nav>
  );
}

function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="text-[20px] font-semibold tracking-[-0.015em]">{title}</h2>
      {children && <p className="mt-1 max-w-[46rem] text-[14px] leading-relaxed text-[var(--ds-text-2)]">{children}</p>}
    </div>
  );
}

const Label = ({ children }: { children: ReactNode }) => <p className="ds-meta text-[12px] text-[var(--ds-text-3)]">{children}</p>;

/* ------------------------------------------------------- 1. the roles */

function Roles() {
  return (
    <section data-tour="briefing-roles">
      <Heading title="Who it applies to">
        Two roles carry the Act’s duties, and most organisations hold both. The role is decided per activity, never per organisation.
      </Heading>
      <div className="grid gap-3 md:grid-cols-2">
        {ROLES.map((r) => (
          <div key={r.id} className="rounded-lg border border-[var(--ds-border)] p-4">
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-[15px] font-semibold tracking-[-0.01em]">{r.title}</span>
              <CiteLink provision={r.provision} />
            </p>
            <p className="text-[12px] text-[var(--ds-text-3)]">{r.aka}</p>
            <p className="mt-2.5 text-[14px] leading-relaxed text-[var(--ds-text)]">{r.what}</p>
            <div className="mt-3 space-y-2.5 border-t border-[var(--ds-border)] pt-3">
              <div>
                <Label>Who</Label>
                <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--ds-text-2)]">{r.example}</p>
              </div>
              <div>
                <Label>What applies</Label>
                <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--ds-text-2)]">{r.applies}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
      <ul className="mt-5 divide-y divide-[var(--ds-border)] border-y border-[var(--ds-border)]">
        {SCOPE_NOTES.map((n) => (
          <li key={n.title} className="grid gap-x-6 gap-y-0.5 py-2.5 sm:grid-cols-[15rem_minmax(0,1fr)]">
            <p className="flex items-baseline gap-2 whitespace-nowrap text-[13px] font-medium">{n.title} <CiteLink provision={n.provision} /></p>
            <p className="text-[13px] leading-relaxed text-[var(--ds-text-2)]">{n.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------------------------------------- 2. the obligations */

function Asks({ picked, onPick }: { picked: string; onPick: (id: string) => void }) {
  const o = OBLIGATIONS.find((x) => x.id === picked) ?? OBLIGATIONS[0];
  const group = GROUPS.find((g) => g.id === o.group)!;
  const p = penalty(o.penalty);
  return (
    <section>
      <Heading title="What it asks">Ten obligations, in the four groups an organisation meets them in. Pick one to see what it means in practice.</Heading>
      <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="space-y-4" data-tour="briefing-obligations">
          {GROUPS.map((g) => (
            <div key={g.id}>
              <p className="px-2 text-[12px] font-medium text-[var(--ds-text-3)]">{g.title}</p>
              <ul className="mt-1 space-y-px">
                {OBLIGATIONS.filter((x) => x.group === g.id).map((x) => {
                  const on = x.id === o.id;
                  return (
                    <li key={x.id}>
                      <button
                        type="button"
                        onClick={() => onPick(x.id)}
                        aria-pressed={on}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors ${
                          on ? 'bg-[var(--ds-subtle-2)] font-medium text-[var(--ds-text)]' : 'text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)] hover:text-[var(--ds-text)]'
                        }`}
                      >
                        <span className="min-w-0 truncate">{x.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <article key={o.id} className="ds-step-in min-w-0 rounded-lg border border-[var(--ds-border)] p-5" data-tour="briefing-detail">
          <p className="text-[12px] text-[var(--ds-text-3)]">{group.title}</p>
          <h3 className="mt-0.5 text-[17px] font-semibold tracking-[-0.015em]">{o.title}</h3>
          <p className="mt-1 flex flex-wrap gap-x-2.5 gap-y-1">
            {o.provisions.map((c) => <CiteLink key={c} provision={c} />)}
          </p>
          <p className="mt-3 max-w-[46rem] text-[15px] leading-relaxed text-[var(--ds-text)]">{o.asks}</p>

          <div className="ds-bar ds-bar-plain mt-4">
            <Label>For example</Label>
            <p className="mt-0.5 text-[14px] leading-relaxed text-[var(--ds-text-2)]">{o.example}</p>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Enough to be compliant</Label>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--ds-text-2)]">{o.minimum}</p>
            </div>
            <div>
              <Label>Full compliance</Label>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--ds-text-2)]">{o.full}</p>
            </div>
          </div>

          <div className="mt-4 grid gap-4 border-t border-[var(--ds-border)] pt-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <div>
              <Label>As a Data Processor for someone else</Label>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--ds-text-2)]">{o.processor}</p>
            </div>
            <div>
              <Label>Most it can cost</Label>
              <p className="ds-figure mt-0.5 text-[15px] font-medium">{p.amount}</p>
              <p className="text-[12px] text-[var(--ds-text-3)]">{p.provision === 'Schedule, item 7' ? 'any other provision' : p.provision}</p>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}

/* ------------------------------------------------- 3. the penalties */

function Costs() {
  return (
    <section data-tour="briefing-penalties">
      <Heading title="What it costs">
        The Schedule to the Act sets the most the Data Protection Board can impose for each kind of breach. The two biggest are about
        security and breach reporting.
      </Heading>
      <ul className="divide-y divide-[var(--ds-border)] border-y border-[var(--ds-border)]">
        {PENALTIES.map((p) => (
          <li key={p.id} className="grid items-center gap-x-5 gap-y-1 py-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)_7rem]">
            <span className="ds-figure text-[15px] font-medium">{p.amount}</span>
            <span className="min-w-0">
              <span className="block text-[13px] text-[var(--ds-text)]">{p.label}</span>
              {p.crore !== null && (
                <span className="mt-1 block h-1 max-w-[28rem] overflow-hidden rounded-full bg-[var(--ds-subtle-2)]">
                  <span className="block h-full rounded-full bg-[var(--ds-text-3)]" style={{ width: `${(p.crore / 250) * 100}%` }} />
                </span>
              )}
            </span>
            <span className="sm:text-right"><CiteLink provision={p.provision} /></span>
          </li>
        ))}
      </ul>
      <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <p className="flex items-baseline gap-2 text-[13px] font-medium">What the Board weighs <CiteLink provision="s.33(2)" /></p>
          <ul className="mt-1.5 space-y-1">
            {PENALTY_FACTORS.map((f) => (
              <li key={f} className="flex gap-2 text-[13px] leading-relaxed text-[var(--ds-text-2)]">
                <span aria-hidden className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-[var(--ds-text-3)]" />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="flex items-baseline gap-2 text-[13px] font-medium">A way to put it right <CiteLink provision="s.32" /></p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ds-text-2)]">
            The Board can accept a voluntary undertaking to fix a breach. While it is kept, no proceedings follow on the same
            matter — which is why a programme that already finds and closes its own problems matters.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------- 4. the road to compliant */

function Road({ rung, onRung }: { rung: string; onRung: (id: string) => void }) {
  const r = LADDER.find((x) => x.id === rung) ?? LADDER[0];
  return (
    <section data-tour="briefing-ladder">
      <Heading title="The road to compliant">
        The Act has no percentages — each obligation is met or it is not. This shows the distance as the share of what applies to
        you, met and shown. Until the minimum, every rung is still exposed. Once the work starts, the console shows where you stand on it.
      </Heading>

      <Ladder picked={r.id} onPick={onRung} />

      <div key={r.id} className="ds-step-in mt-4 grid gap-5 rounded-lg border border-[var(--ds-border)] p-5 md:grid-cols-2">
        <div>
          <p className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em]">
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: r.tone === 'bad' ? 'var(--ds-danger)' : 'var(--ds-ok)' }} />
            {r.mark} — {r.title}
          </p>
          <Label>{r.tone === 'bad' ? 'In place — not yet compliant' : 'In place'}</Label>
          <ul className="mt-1 space-y-1">
            {r.has.map((h) => (
              <li key={h} className="flex gap-2 text-[13px] leading-relaxed text-[var(--ds-text)]">
                <span aria-hidden className="text-[var(--ds-ok)]">✓</span>
                {h}
              </li>
            ))}
          </ul>
        </div>
        {r.open.length > 0 && (
          <div>
            <p className="text-[15px] font-semibold tracking-[-0.01em] opacity-0" aria-hidden>.</p>
            <Label>{r.tone === 'bad' ? 'Still exposed' : 'What is left'}</Label>
            <ul className="mt-1 space-y-1">
              {r.open.map((h) => (
                <li key={h} className="flex gap-2 text-[13px] leading-relaxed text-[var(--ds-text-2)]">
                  <span aria-hidden className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-[var(--ds-text-3)]" />
                  {h}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------- 5. getting there */

const DATES = [
  { on: DEADLINE.notified, label: 'Rules notified', note: 'The Data Protection Board set up' },
  { on: DEADLINE.consentManager, label: 'Consent Managers', note: 'Can register with the Board' },
  { on: DEADLINE.date, label: 'Everything else applies', note: 'Notice, consent, safeguards, breach reporting, rights' },
];
const fmt = (iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

function DaysTo({ iso }: { iso: string }) {
  const now = useNow(60_000);
  if (now === null) return null;
  const days = Math.ceil((new Date(`${iso}T00:00:00+05:30`).getTime() - now) / 86_400_000);
  return <span className="ds-fade-in text-[12px] text-[var(--ds-text-3)]">{days > 0 ? `in ${days} days` : 'in force'}</span>;
}

function Path() {
  return (
    <section data-tour="briefing-path">
      <Heading title="Getting there">The dates the Rules set, and the order an engagement runs in.</Heading>
      <ol className="grid gap-3 sm:grid-cols-3">
        {DATES.map((d) => (
          <li key={d.on} className="rounded-lg border border-[var(--ds-border)] px-4 py-3">
            <p className="flex items-baseline justify-between gap-2">
              <span className="ds-figure text-[14px] font-semibold">{fmt(d.on)}</span>
              <DaysTo iso={d.on} />
            </p>
            <p className="mt-0.5 text-[13px] font-medium">{d.label}</p>
            <p className="text-[12px] text-[var(--ds-text-3)]">{d.note}</p>
          </li>
        ))}
      </ol>

      <ol className="mt-6 divide-y divide-[var(--ds-border)] rounded-lg border border-[var(--ds-border)]">
        {PATH.map((p, n) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3">
            <span className={`ds-figure flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-medium ${
              n === 0 ? 'bg-[var(--ds-accent)] text-white' : 'border border-[var(--ds-border-strong)] text-[var(--ds-text-3)]'
            }`}>
              {n + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold">{p.title}</span>
              <span className="block text-[12px] leading-snug text-[var(--ds-text-3)]">{p.line}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
