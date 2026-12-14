'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Org } from '@/modules/app/dpdp/types';
import {
  CALL_META, DONT_KNOW, SAMPLE_ANSWERS, SAMPLE_SECTION2, SAMPLE_SECTION3, SECTION_1, buildSection2, buildSection3, draftRegister, fireRules, proposeActivities, unknowns,
} from '@/modules/app/dpdp/mock/interview';
import { addActivities } from '@/modules/app/dpdp/registerEdits';
import { clientData, personFor } from '@/modules/app/dpdp/mock/clients';
import { routeOpen, syncOpen, useOpenQuestions, type OpenQuestion } from '@/modules/app/dpdp/discoveryOpen';
import type { PlannedWalkthrough } from '@/modules/app/dpdp/types';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import { useToast } from '@/modules/app/ui/Toast';
import { usePresenter } from '@/modules/app/ui/prefs';
import type { Answers, Question, Section } from '@/modules/app/dpdp/mock/interview';
import { demoPath } from '@/modules/app/dpdp/routes';
import { ProvenanceTag } from '@/modules/app/dpdp/components/Tags';
import {
  Button, Card, CiteLink, DemoNote, Panel, Tag,
} from '@/modules/app/ui/ui';

/* --------------------------------------------------------------- controls */

type Update = Answers[string] | ((prev: Answers[string] | undefined) => Answers[string]);

/** An answer given — text that isn't blank, or at least one choice. */
const filled = (v: Answers[string] | undefined) => (typeof v === 'string' ? v.trim() !== '' : Array.isArray(v) && v.length > 0);
/** A sample answer still being typed or ticked in: the start of it, but not all of it. */
const partOf = (v: Answers[string] | undefined, want: Answers[string]) =>
  typeof v === 'string' ? typeof want === 'string' && v !== want && want.startsWith(v)
    : Array.isArray(v) && Array.isArray(want) && v.length < want.length && v.every((x, i) => want[i] === x);

function Field({ q, value, onChange }: { q: Question; value: Answers[string] | undefined; onChange: (v: Update) => void }) {
  const input =
    'w-full rounded-md border border-[var(--ds-border-strong)] bg-[var(--ds-panel)] px-3 py-2 text-[13px] text-[var(--ds-text)] outline-none transition-colors placeholder:text-[var(--ds-text-3)] focus:border-[var(--ds-accent)] focus:ring-2 focus:ring-[var(--ds-accent-weak)]';

  if (q.kind === 'text') {
    return (
      <textarea
        rows={3}
        className={input}
        placeholder={q.placeholder}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  if (q.kind === 'number') {
    return (
      <input
        type="number"
        inputMode="numeric"
        className={`${input} tnum max-w-[12rem]`}
        placeholder={q.placeholder}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  const selected = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  // Resolve against the previous state rather than the rendered value: two
  // clicks inside one render pass would otherwise both read the same list and
  // the first selection would be lost.
  // "Don't know" stands alone: it clears the other choices, and any other choice clears it.
  const toggle = (v: string) => {
    if (q.kind === 'single') return onChange(v);
    return onChange((prev) => {
      const cur = Array.isArray(prev) ? prev : [];
      if (cur.includes(v)) return cur.filter((s) => s !== v);
      return v === 'unknown' ? ['unknown'] : [...cur.filter((s) => s !== 'unknown'), v];
    });
  };

  // "Don't know" is set apart (a dashed edge: it's not one of the answers); once picked, the question routes it.
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {q.options?.map((o) => {
          const on = selected.includes(o.value);
          const dk = o.value === DONT_KNOW.value;
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => toggle(o.value)}
              aria-pressed={on}
              title={o.hint}
              className={`rounded-md border px-2.5 py-1.5 text-left text-[13px] transition-colors ${dk && !on ? 'border-dashed' : ''} ${
                on
                  ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-weak)] font-medium text-[var(--ds-accent-hover)]'
                  : 'border-[var(--ds-border-strong)] bg-[var(--ds-panel)] text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)]'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span
                  className={`inline-block h-2 w-2 shrink-0 ${q.kind === 'single' ? 'rounded-full' : 'rounded-sm'} border ${
                    on ? 'border-[var(--ds-accent)] bg-[var(--ds-accent)]' : 'border-[var(--ds-border-strong)]'
                  }`}
                  aria-hidden
                />
                {o.label}
              </span>
              {o.hint && !dk && <span className="mt-0.5 block text-[11px] text-[var(--ds-text-3)]">{o.hint}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * A "Don't know" is recorded as a gap and sent on: to the person who would
 * know, or to the walkthrough that settles it — knowledge is often split across
 * several executives, and some answers can only be seen, not told.
 */
function Routing({ org, q, open, onRoute }: { org: string; q: Question; open: OpenQuestion | undefined; onRoute: (to: string | null) => void }) {
  const d = clientData(org);
  const plan: PlannedWalkthrough | undefined = d.walkthroughPlan.find((w) => w.settles.includes(q.id)) ?? d.walkthroughPlan[0];
  const expertRole = plan?.experts[0] ?? Object.keys(d.owners)[0];
  const expert = expertRole ? personFor(d.owners, expertRole) : null;
  const to = open?.to ?? null;
  const chip = 'rounded-md border border-[var(--ds-border-strong)] bg-[var(--ds-panel)] px-2.5 py-1 text-[12px] text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-subtle)] hover:text-[var(--ds-text)]';
  if (to) {
    const w = to.startsWith('walkthrough:') ? d.walkthroughPlan.find((x) => `walkthrough:${x.id}` === to) : null;
    return (
      <p className="ds-fade-in mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--ds-text-2)]">
        <span className="font-medium text-[var(--ds-accent-hover)]">→</span>
        {w ? <span>On the agenda for the <span className="font-medium text-[var(--ds-text)]">{w.process}</span> walkthrough{w.date ? `, ${w.date}` : ''}</span>
          : <span>Sent to <span className="font-medium text-[var(--ds-text)]">{to}</span> — their answer comes back here</span>}
        <button type="button" onClick={() => onRoute(null)} className="text-[var(--ds-text-3)] underline decoration-[var(--ds-border-strong)] underline-offset-2 hover:text-[var(--ds-text)]">Change</button>
      </p>
    );
  }
  return (
    <div className="mt-2" data-tour={`route-${q.id}`}>
      <p className="text-[12px] text-[var(--ds-text-3)]">{DONT_KNOW.hint}. Who would know?</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {expert && <button type="button" className={chip} onClick={() => onRoute(expert.name)}>Ask {expert.name}{expert.role ? `, ${expert.role}` : ''}</button>}
        {plan && <button type="button" className={chip} onClick={() => onRoute(`walkthrough:${plan.id}`)}>Settle it on a walkthrough — {plan.process}</button>}
      </div>
    </div>
  );
}

/**
 * One question, read like a form: the question, the answer, and nothing else in the way. Why it is asked,
 * the register field it fills, its provision and where it came from sit behind "Why?" — there for the
 * consultant who wants them. What changes the answer's meaning stays in view: the answer that raised the
 * question, and what still applies whatever the answer (an exemption's limits).
 */
function QuestionBlock({
  q, n, value, onChange, org, open, onRoute,
}: {
  q: Question; n: number; value: Answers[string] | undefined; onChange: (v: Update) => void;
  org: string; open?: OpenQuestion; onRoute: (to: string | null) => void;
}) {
  const [why, setWhy] = useState(false);
  const answered = filled(value);
  const source = q.source === 'pack' ? 'ITES domain pack' : q.source === 'proposed' ? 'Proposed from your answer' : 'Generated follow-up';
  return (
    <li className="border-b border-[var(--ds-border)] px-4 py-4 last:border-b-0 sm:px-5" data-tour={`q-${q.id}`}>
      <div className="flex gap-3">
        <span
          className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium transition-colors ${
            answered ? 'bg-[var(--ds-ok-weak)] text-[var(--ds-ok)]' : 'bg-[var(--ds-subtle-2)] text-[var(--ds-text-3)]'
          }`}
        >
          {answered ? '✓' : n}
        </span>
        <div className="min-w-0 flex-1">
          {q.because && (
            <p className="mb-1 flex items-center gap-1 text-[12px] text-[var(--ds-accent-hover)]">
              <Sparkle />
              <span className="min-w-0">Asked because {q.because}</span>
            </p>
          )}
          <div className="flex items-start gap-3">
            <p className="min-w-0 flex-1 text-[14px] font-medium leading-snug tracking-[-0.01em]">{q.text}</p>
            <button
              type="button"
              onClick={() => setWhy(!why)}
              aria-expanded={why}
              className={`-mt-0.5 inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[12px] transition-colors hover:bg-[var(--ds-subtle)] hover:text-[var(--ds-text)] ${why ? 'text-[var(--ds-text)]' : 'text-[var(--ds-text-3)]'}`}
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden>
                <circle cx="8" cy="8" r="6.25" />
                <path d="M8 7.25v3.5M8 5.1v.01" />
              </svg>
              Why?
            </button>
          </div>

          <div className="ds-collapse" data-open={why}>
            <div inert={!why}>
              <div className="mt-1.5 border-l-2 border-[var(--ds-border-strong)] pl-2.5">
                <p className="max-w-[46rem] text-[12px] leading-relaxed text-[var(--ds-text-2)]">{q.why}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--ds-text-3)]">
                  {q.populates && <span>Fills {q.populates}</span>}
                  {q.provision && <CiteLink provision={q.provision} />}
                  <span>{source}</span>
                </p>
              </div>
            </div>
          </div>

          {q.note && (
            <div className="ds-bar ds-bar-warn mt-2 text-[12px] leading-relaxed text-[var(--ds-text-2)]">
              <span className="font-medium text-[var(--ds-text)]">{q.note.title} — </span>
              {q.note.text}
            </div>
          )}

          <div className="mt-2.5">
            <Field q={q} value={value} onChange={onChange} />
            {Array.isArray(value) && value.includes(DONT_KNOW.value) && <Routing org={org} q={q} open={open} onRoute={onRoute} />}
          </div>
        </div>
      </div>
    </li>
  );
}

function Sparkle() {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" aria-hidden fill="currentColor">
      <path d="M6 0l1.2 3.4L10.6 4.6 7.2 5.8 6 9.2 4.8 5.8 1.4 4.6 4.8 3.4z" />
      <path d="M10 7.6l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4L8.1 9.5l1.4-.5z" opacity="0.6" />
    </svg>
  );
}

/* ------------------------------------------------------- reasoning trace */

/** Reveals the trace a line at a time, so the generation step is legible. */
function Trace({ lines, done, onDone }: { lines: string[]; done: boolean; onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const finished = useRef(false);
  // Which model ran the call is for whoever presents the mock, not the client.
  const presenter = usePresenter();

  useEffect(() => {
    if (done) return;
    if (shown >= lines.length) {
      if (!finished.current) {
        finished.current = true;
        const t = setTimeout(onDone, 420);
        return () => clearTimeout(t);
      }
      return;
    }
    const t = setTimeout(() => setShown((s) => s + 1), shown === 0 ? 260 : 520);
    return () => clearTimeout(t);
  }, [shown, lines.length, done, onDone]);

  const visible = done ? lines : lines.slice(0, shown);

  return (
    <div className="ds-bar ds-bar-accent">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--ds-accent-hover)]">
          <span className={done ? '' : 'animate-pulse'}>
            <Sparkle />
          </span>
          {done ? 'Question engine — how this section was chosen' : 'Question engine is reading your answers…'}
        </p>
        {presenter && (
          <p className="ds-figure text-[11px] text-[var(--ds-text-2)]">
            {CALL_META.model} · effort {CALL_META.effort} · cached prefix {CALL_META.cachedPrefix}
          </p>
        )}
      </div>

      <ul className="mt-2.5 space-y-1.5">
        {visible.map((l) => (
          <li key={l} className="flex gap-2 text-[14px] leading-relaxed text-[var(--ds-text)]">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--ds-accent)]" aria-hidden />
            {l}
          </li>
        ))}
        {!done && shown < lines.length && (
          <li className="flex gap-2 text-[13px] text-[var(--ds-text-3)]">
            <span className="mt-[7px] h-1 w-1 shrink-0 animate-pulse rounded-full bg-[var(--ds-text-3)]" aria-hidden />
            thinking…
          </li>
        )}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------- section rail */

type RailSection = {
  /** The section's `data-tour` anchor — where a click on its segment scrolls to. */
  tour: string;
  label: string;
  done: number;
  total: number;
  /** On screen yet. */
  open: boolean;
  finished: boolean;
  /** Instead of "done/total" (the register draft counts rows). */
  count?: string;
  /** A section not yet open: what it waits for, short (in place of the count) and in full (on hover). */
  waiting?: string;
  locked?: string;
};

/**
 * Where the interview is, the way a carousel shows its slides: one segment per
 * section, filling as its questions are answered, the section in view
 * highlighted as you scroll, a click to jump to any section that is open, and
 * arrows to step back and forth. Sticky under the header, so it stays in sight
 * however long a section runs.
 */
function SectionRail({ sections, current, caption }: { sections: RailSection[]; current: number; caption: string }) {
  const [inView, setInView] = useState(current);
  // The section in view: of the open ones whose top has passed under the rail, the one nearest it
  // (the page order differs from the rail's: the register draft builds just under section 1).
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        let at = 0;
        let best = -Infinity;
        sections.forEach((s, i) => {
          const top = s.open ? document.querySelector(`[data-tour="${s.tour}"]`)?.getBoundingClientRect().top : undefined;
          if (top !== undefined && top < 56 + 96 && top > best) {
            best = top;
            at = i;
          }
        });
        setInView(at);
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      window.removeEventListener('scroll', on);
      cancelAnimationFrame(raf);
    };
  }, [sections]);

  const go = (i: number) => {
    const el = sections[i]?.open ? document.querySelector(`[data-tour="${sections[i].tour}"]`) : null;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 56 - 84, behavior: reduce ? 'auto' : 'smooth' });
  };
  const prev = [...sections.keys()].reverse().find((i) => i < inView && sections[i].open);
  const next = [...sections.keys()].find((i) => i > inView && sections[i].open);
  const arrow = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--ds-border)] bg-[var(--ds-panel)] text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-subtle)] hover:text-[var(--ds-text)] disabled:opacity-35 disabled:hover:bg-[var(--ds-panel)]';

  return (
    <nav
      aria-label="Interview sections"
      data-tour-sticky=""
      className="sticky top-14 z-30 -mx-1 rounded-lg border border-[var(--ds-border)] bg-[rgba(255,255,255,0.92)] px-3 py-2.5 backdrop-blur-md"
    >
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => prev !== undefined && go(prev)} disabled={prev === undefined} aria-label="Previous section" className={arrow}>
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
        </button>
        <ol className="grid min-w-0 flex-1 grid-cols-4 gap-2">
          {sections.map((s, i) => {
            const here = i === inView;
            const fill = s.finished ? 1 : s.total ? s.done / s.total : 0;
            return (
              <li key={s.label} className="min-w-0">
                <button
                  type="button"
                  onClick={() => go(i)}
                  disabled={!s.open}
                  aria-current={here ? 'step' : undefined}
                  title={s.open ? s.label : `${s.label} — ${s.locked}`}
                  className="group block w-full min-w-0 text-left disabled:cursor-default"
                >
                  <span className={`block h-1.5 overflow-hidden rounded-full ${here ? 'bg-[var(--ds-accent-weak)]' : 'bg-[var(--ds-subtle-2)]'}`}>
                    <span
                      className={`block h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none ${s.finished ? 'bg-[var(--ds-ok)]' : 'bg-[var(--ds-accent)]'}`}
                      style={{ width: `${fill * 100}%` }}
                    />
                  </span>
                  <span className="mt-1.5 flex min-w-0 items-baseline gap-1.5">
                    <span className={`ds-figure flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-medium ${
                      s.finished ? 'bg-[var(--ds-ok-weak)] text-[var(--ds-ok)]' : here ? 'bg-[var(--ds-accent)] text-white' : 'bg-[var(--ds-subtle-2)] text-[var(--ds-text-3)]'
                    }`}>
                      {s.finished ? '✓' : i + 1}
                    </span>
                    <span className={`hidden min-w-0 truncate text-[12px] sm:inline ${here ? 'font-medium text-[var(--ds-text)]' : s.open ? 'text-[var(--ds-text-2)] group-hover:text-[var(--ds-text)]' : 'text-[var(--ds-text-3)]'}`}>
                      {s.label}
                    </span>
                    <span className="ml-auto shrink-0 text-[11px] tabular-nums text-[var(--ds-text-3)]">
                      {s.open ? s.count ?? `${s.done}/${s.total}` : s.waiting ?? '—'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <button type="button" onClick={() => next !== undefined && go(next)} disabled={next === undefined} aria-label="Next section" className={arrow}>
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 3.5 10.5 8 6 12.5" /></svg>
        </button>
      </div>
      <p className="mt-1.5 hidden text-right text-[11px] text-[var(--ds-text-3)] lg:block">{caption}</p>
    </nav>
  );
}

/* ------------------------------------------------------------- the screen */

type Phase = 's1' | 'gen2' | 's2' | 'gen3' | 's3' | 'done';

export default function DiscoveryInterview({ org }: { org: Org }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [phase, setPhase] = useState<Phase>('s1');
  const [section2, setSection2] = useState<Section | null>(null);
  const [section3, setSection3] = useState<Section | null>(null);
  const [showSkipped, setShowSkipped] = useState(false);
  const [sent, setSent] = useState<number | null>(null);
  const toast = useToast();
  const typing = useRef<number | null>(null);
  useEffect(() => () => {
    if (typing.current) clearInterval(typing.current);
  }, []);

  // Every "Don't know" asked so far, kept with where it was sent — the walkthroughs page reads it.
  const openQs = useOpenQuestions(org.slug);
  const asked = [...SECTION_1, ...(section2?.questions ?? []), ...(section3?.questions ?? [])];
  const unknownNow = unknowns(answers, asked);
  const unknownKey = unknownNow.map((q) => q.id).join('|');
  useEffect(() => {
    syncOpen(org.slug, unknownNow.map((q) => ({ id: q.id, text: q.text })));
    // The ids are the dependency: the questions behind them don't change while they stay unknown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org.slug, unknownKey]);
  const block = (q: Question, i: number) => (
    <QuestionBlock
      key={q.id} q={q} n={i + 1} value={answers[q.id]} onChange={set(q.id)}
      org={org.slug} open={openQs.find((o) => o.id === q.id)} onRoute={(to) => routeOpen(org.slug, q.id, to)}
    />
  );

  const set = (id: string) => (v: Update) =>
    setAnswers((a) => ({ ...a, [id]: typeof v === 'function' ? v(a[id]) : v }));
  const answeredCount = (qs: Question[]) => qs.filter((q) => filled(answers[q.id])).length;

  const s1Done = answeredCount(SECTION_1) >= 6 && Boolean(answers.systems) && Boolean(answers.role) && Boolean(answers.offshore_contract);
  const s2Done = section2 ? answeredCount(section2.questions) >= Math.ceil(section2.questions.length / 2) : false;

  const proposed = useMemo(() => proposeActivities(answers), [answers]);
  const rules = useMemo(() => fireRules(answers), [answers]);
  const findings = rules.filter((r) => r.kind === 'finding');
  const exemptions = rules.filter((r) => r.kind === 'exemption');
  const gaps = rules.filter((r) => r.kind === 'gap');

  const generate2 = () => {
    setSection2(buildSection2(answers));
    setPhase('gen2');
  };
  const generate3 = () => {
    setSection3(buildSection3(answers));
    setPhase('gen3');
  };

  const reset = () => {
    setAnswers({});
    setSection2(null);
    setSection3(null);
    setShowSkipped(false);
    setPhase('s1');
  };

  /** The draft register goes to the client's register, every row AI-suggested until reviewed. */
  const send = () => {
    const rows = draftRegister(answers);
    addActivities(org.slug, rows);
    setSent(rows.length);
    toast(`${rows.length} draft activities in ${org.name.split(' ')[0]}’s register`, 'Every row is AI-suggested until a consultant reviews it and the client confirms it.');
  };

  // The tour answers with the sample helpdesk's answers — a visitor never types. Each step fills its
  // part as its card is read: the description typed in, the systems ticked one by one, then the rest
  // of a section one answer at a time, so the draft register visibly builds. The engine's next
  // sections and the close are the consultant's clicks.
  const stop = () => {
    if (typing.current) clearInterval(typing.current);
    typing.current = null;
  };
  useDemoAction('interview:type', (id) => {
    if (!id) return;
    stop();
    const want = SAMPLE_ANSWERS[id];
    let n = 0;
    typing.current = window.setInterval(() => {
      if (typeof want === 'string') {
        n = Math.min(want.length, n + 5);
        setAnswers((a) => ({ ...a, [id]: want.slice(0, n) }));
        if (n >= want.length) stop();
      } else {
        n += 1;
        setAnswers((a) => ({ ...a, [id]: want.slice(0, n) }));
        if (n >= want.length) stop();
      }
    }, typeof want === 'string' ? 35 : 170);
  });
  /** The sample's answers to these questions, under any answer already given (a half-typed sample one is finished). */
  const withSample = (a: Answers, sample: Answers, ids: string[]): Answers => {
    const out = { ...a };
    for (const id of ids) if (sample[id] !== undefined && (!filled(a[id]) || partOf(a[id], sample[id]))) out[id] = sample[id];
    return out;
  };
  /** Answer the questions still blank, one at a time. */
  const answerFrom = (sample: Answers, qs: Question[]) => {
    stop();
    const ids = qs.map((q) => q.id).filter((id) => sample[id] !== undefined);
    const typed = ids.filter((id) => filled(answers[id]) && partOf(answers[id], sample[id]));
    const blank = ids.filter((id) => !filled(answers[id]));
    if (typed.length) setAnswers((a) => withSample(a, sample, typed));
    let i = 0;
    if (!blank.length) return;
    typing.current = window.setInterval(() => {
      const id = blank[i++];
      setAnswers((a) => (filled(a[id]) ? a : { ...a, [id]: sample[id] }));
      if (i >= blank.length) stop();
    }, 240);
  };
  useDemoAction('interview:fill', () => answerFrom(SAMPLE_ANSWERS, SECTION_1));
  useDemoAction('interview:answer2', () => section2 && answerFrom(SAMPLE_SECTION2, section2.questions));
  useDemoAction('interview:answer3', () => section3 && answerFrom(SAMPLE_SECTION3, section3.questions));
  // The next section, from the section answered in full — however quickly the visitor clicked on.
  useDemoAction('interview:generate', () => {
    stop();
    if (phase === 's1') {
      const next = withSample(answers, SAMPLE_ANSWERS, SECTION_1.map((q) => q.id));
      setAnswers(next);
      setSection2(buildSection2(next));
      setPhase('gen2');
    } else if ((phase === 'gen2' || phase === 's2') && section2) {
      const next = withSample(answers, SAMPLE_SECTION2, section2.questions.map((q) => q.id));
      setAnswers(next);
      setSection3(buildSection3(next));
      setPhase('gen3');
    }
  });
  useDemoAction('interview:close', () => {
    stop();
    if (section3) setAnswers((a) => withSample(a, SAMPLE_SECTION3, section3.questions.map((q) => q.id)));
    setPhase('done');
  });
  useDemoAction('interview:send', send);
  // "location:walkthrough" — send a Don't know to the walkthrough that settles it (or "id:Name" to a person).
  useDemoAction('interview:route', (arg) => {
    if (!arg) return;
    const [id, to] = arg.split(':');
    const plan = clientData(org.slug).walkthroughPlan.find((w) => w.settles.includes(id));
    // Its "Don't know" may still be filling in: sync first so the route has a question to land on.
    syncOpen(org.slug, unknowns(answers, asked).map((q) => ({ id: q.id, text: q.text })));
    routeOpen(org.slug, id, to === 'walkthrough' ? (plan ? `walkthrough:${plan.id}` : null) : to);
  });

  const totalAsked = SECTION_1.length + (section2?.questions.length ?? 0) + (section3?.questions.length ?? 0);

  const sectionsDone = [phase !== 's1', ['gen3', 's3', 'done'].includes(phase), phase === 'done'].filter(Boolean).length;

  return (
    <div className="space-y-5">
      {/* Where the interview is, as a carousel shows it: sticky, one segment per section */}
      <SectionRail
        sections={[
          { tour: 'interview-s1', label: 'Company & scope', done: answeredCount(SECTION_1), total: SECTION_1.length, open: true, finished: phase !== 's1' },
          { tour: 'interview-s2', label: section2?.name ?? 'Generated by the engine', done: section2 ? answeredCount(section2.questions) : 0, total: section2?.questions.length ?? 0, open: !!section2 && phase !== 'gen2', finished: ['gen3', 's3', 'done'].includes(phase), waiting: 'after 1', locked: 'the engine writes it from section 1’s answers' },
          { tour: 'interview-s3', label: section3?.name ?? 'Targeted follow-ups', done: section3 ? answeredCount(section3.questions) : 0, total: section3?.questions.length ?? 0, open: !!section3 && (phase === 's3' || phase === 'done'), finished: phase === 'done', waiting: 'after 2', locked: 'the engine writes it from section 2’s answers' },
          // The draft is what the sections produce, not a section of questions: it fills as they are
          // finished, and is done once it is in the register.
          { tour: phase === 'done' ? 'interview-done' : 'interview-draft', label: 'Register draft', done: sectionsDone, total: 3, open: proposed.length > 0, finished: sent !== null, count: `${proposed.length} row${proposed.length === 1 ? '' : 's'}${phase === 'done' ? '' : ' so far'}`, waiting: '0 rows', locked: 'it builds as you answer' },
        ]}
        current={phase === 's1' ? 0 : phase === 'gen2' || phase === 's2' ? 1 : phase === 'gen3' || phase === 's3' ? 2 : 3}
        caption={`${totalAsked} questions asked · nothing is pre-filled`}
      />

      {/* Section 1 */}
      <Panel
        tour="interview-s1"
        title="Section 1 — Company & scope"
        sub="Every later question is chosen from these answers."
        right={unknowns(answers, SECTION_1).length > 0 && <Tag tone="watch">{unknowns(answers, SECTION_1).length} don’t know</Tag>}
        flush
      >
        <ul>
          {SECTION_1.map(block)}
        </ul>
        {phase === 's1' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ds-border)] p-4 sm:p-5">
            <p className="text-[12px] text-[var(--ds-text-2)]">
              {s1Done
                ? 'Enough to go on — the engine picks section 2 from these answers.'
                : 'Answer at least the systems, role and client-contract questions — they drive the branching.'}
            </p>
            <button
              type="button"
              disabled={!s1Done}
              onClick={generate2}
              data-tour="interview-generate"
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-colors ${
                s1Done
                  ? 'border-transparent bg-[var(--ds-accent)] text-white hover:bg-[var(--ds-accent-hover)]'
                  : 'cursor-not-allowed border-[var(--ds-border)] bg-[var(--ds-subtle)] text-[var(--ds-text-3)]'
              }`}
            >
              <Sparkle />
              Generate section 2
            </button>
          </div>
        )}
      </Panel>

      {/* What section 1 already produced */}
      {proposed.length > 0 && (
        <Panel
          tour="interview-draft"
          title="Register draft so far"
          sub="Proposed as you answer — every row is AI suggested until a consultant reviews it"
          right={<ProvenanceTag p="ai_suggested" />}
          flush
        >
          <ul>
            {proposed.map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-[var(--ds-border)] px-4 py-2.5 last:border-b-0 sm:px-5"
              >
                <span className="ds-id w-12 shrink-0 text-[11px] text-[var(--ds-text-3)]">{r.id}</span>
                <span className="min-w-0 flex-1 text-[13px] font-medium">{r.name}</span>
                <span className="text-[12px] text-[var(--ds-text-2)]">{r.principals}</span>
                {r.source === 'proposed' && <Tag tone="watch">Not in the pack</Tag>}
                <span className="w-full text-[12px] text-[var(--ds-text-3)] sm:w-auto sm:basis-full sm:pl-[3.75rem]">
                  {r.note}
                </span>
              </li>
            ))}
          </ul>
          <div className="border-t border-[var(--ds-border)] p-4 sm:p-5">
            <DemoNote>
              The model proposes rows and fills fields. It never decides role or lawful basis — that is the rule
              engine&rsquo;s job, which is what makes each line in the eventual gap report explainable to an auditor.
            </DemoNote>
          </div>
        </Panel>
      )}

      {/* Generation step 2 */}
      {(phase === 'gen2' || phase === 's2' || phase === 'gen3' || phase === 's3' || phase === 'done') && section2 && (
        <Trace lines={section2.trace} done={phase !== 'gen2'} onDone={() => setPhase('s2')} />
      )}

      {/* Section 2 */}
      {section2 && phase !== 'gen2' && (
        <Panel
          tour="interview-s2"
          title={`Section 2 — ${section2.name}`}
          sub="Chosen from your section 1 answers — answer differently there and these change."
          flush
        >
          <ul>
            {section2.questions.map(block)}
          </ul>

          {section2.skipped.length > 0 && (
            <div className="border-t border-[var(--ds-border)] px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => setShowSkipped(!showSkipped)}
                className="text-[13px] font-medium text-[var(--ds-accent-hover)]"
                aria-expanded={showSkipped}
              >
                {showSkipped ? 'Hide' : 'Show'} the {section2.skipped.length} questions the engine decided not to ask
              </button>
              {showSkipped && (
                <ul className="mt-2 space-y-1.5">
                  {section2.skipped.map((s) => (
                    <li key={s.text} className="text-[12px] leading-snug text-[var(--ds-text-3)]">
                      <span className="line-through">{s.text}</span>
                      <span className="block text-[12px]">Skipped because {s.reason}.</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {phase === 's2' && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ds-border)] p-4 sm:p-5">
              <p className="text-[12px] text-[var(--ds-text-2)]">
                {s2Done ? 'The rule engine has something to work with.' : 'Answer a few of these to see the follow-ups change.'}
              </p>
              <button
                type="button"
                disabled={!s2Done}
                onClick={generate3}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  s2Done
                    ? 'border-transparent bg-[var(--ds-accent)] text-white hover:bg-[var(--ds-accent-hover)]'
                    : 'cursor-not-allowed border-[var(--ds-border)] bg-[var(--ds-subtle)] text-[var(--ds-text-3)]'
                }`}
              >
                <Sparkle />
                Generate section 3
              </button>
            </div>
          )}
        </Panel>
      )}

      {/* Live rule-engine output */}
      {rules.length > 0 && phase !== 's1' && (
        <Panel
          tour="interview-rules"
          title="Rule engine"
          sub="Deterministic, versioned, run over the structured answers — not model output"
          right={
            <div className="flex flex-wrap gap-1.5">
              {exemptions.length > 0 && <Tag tone="ok">{exemptions.length} exemption</Tag>}
              {gaps.length > 0 && <Tag tone="watch">{gaps.length} gap{gaps.length === 1 ? '' : 's'}</Tag>}
              <Tag tone="alert">{findings.length} finding{findings.length === 1 ? '' : 's'}</Tag>
            </div>
          }
          flush
        >
          <ul>
            {rules.map((r) => (
              <li key={r.rule} className="border-b border-[var(--ds-border)] px-4 py-3 last:border-b-0 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 text-[13px] font-medium tracking-[-0.01em]">{r.title}</p>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <CiteLink provision={r.provision} />
                    {r.kind !== 'gap' && <Tag>{r.rule}</Tag>}
                    <Tag tone={r.kind === 'finding' ? 'alert' : r.kind === 'exemption' ? 'ok' : r.kind === 'gap' ? 'watch' : 'plain'}>
                      {r.kind === 'finding' ? 'Finding' : r.kind === 'exemption' ? 'Exemption' : r.kind === 'gap' ? 'Gap' : 'Note'}
                    </Tag>
                  </div>
                </div>
                <p className="mt-1 max-w-3xl text-[14px] leading-relaxed text-[var(--ds-text-2)]">{r.detail}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* Generation step 3 */}
      {(phase === 'gen3' || phase === 's3' || phase === 'done') && section3 && (
        <Trace lines={section3.trace} done={phase !== 'gen3'} onDone={() => setPhase('s3')} />
      )}

      {/* Section 3 */}
      {section3 && (phase === 's3' || phase === 'done') && (
        <Panel
          tour="interview-s3"
          title={`Section 3 — ${section3.name}`}
          sub="Each follows from one of your section 2 answers."
          flush
        >
          <ul>
            {section3.questions.map(block)}
          </ul>
          {phase === 's3' && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ds-border)] p-4 sm:p-5">
              <p className="text-[12px] text-[var(--ds-text-2)]">
                In the product the interview continues to section 7. This mock stops here.
              </p>
              <button
                type="button"
                onClick={() => setPhase('done')}
                className="inline-flex items-center gap-1.5 rounded-md border border-transparent bg-[var(--ds-accent)] px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)]"
              >
                Close the interview
              </button>
            </div>
          )}
        </Panel>
      )}

      {/* Wrap-up */}
      {phase === 'done' && (
        <Panel tour="interview-done" title="What this produced" sub={`${org.name} · discovery, phase 1 of 3`}>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              ['Activities proposed', String(proposed.length), 'all AI suggested, none reviewed'],
              ['Exemptions identified', String(exemptions.length), 's.17(1)(d) candidates'],
              ['Findings raised', String(findings.length), 'each citing a provision'],
            ].map(([k, v, note]) => (
              <Card key={k} tone="plain">
                <p className="text-[12px] font-medium text-[var(--ds-text-2)]">{k}</p>
                <p className="ds-figure mt-1 text-[26px] leading-none tracking-[-0.03em]">{v}</p>
                <p className="mt-1 text-[12px] text-[var(--ds-text-3)]">{note}</p>
              </Card>
            ))}
          </div>
          <div className="mt-4 space-y-3">
            <DemoNote>
              Not one field here is ready for an evidence pack. Every row carries the AI suggested chip until a
              consultant reviews it and the client confirms it — that progression is the audit trail and the
              professional-liability control, and it is the reason the generated pack is defensible at all.
            </DemoNote>
            <div className="flex flex-wrap items-center gap-3">
              {sent === null ? (
                <button
                  type="button"
                  onClick={send}
                  data-tour="interview-send"
                  className="rounded-md bg-[var(--ds-accent)] px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)]"
                >
                  Send the draft to the register
                </button>
              ) : (
                <Button as="link" variant="primary" href={demoPath(org.slug, 'ropa')}>
                  Open the draft register — {sent} activities
                </Button>
              )}
              <Button as="link" href={demoPath('northstar', 'ropa')}>
                See a completed register
              </Button>
              <button type="button" onClick={reset} className="text-[13px] font-medium text-[var(--ds-accent-hover)]">
                Run the interview again with different answers
              </button>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
