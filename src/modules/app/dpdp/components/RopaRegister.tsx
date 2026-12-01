'use client';

import { useState } from 'react';
import Link from 'next/link';
import { auditFor, clientData, currentUser, getOrg } from '@/modules/app/dpdp/mock/clients';
import { CONTRACTS, REGIONS, REGION_NAME, applyEdits, findingsOn, liveGaps } from '@/modules/app/dpdp/flowGraph';
import { noticesFor, published } from '@/modules/app/dpdp/consent';
import { editActivity, editParty, useRegisterEdits } from '@/modules/app/dpdp/registerEdits';
import { demoPath } from '@/modules/app/dpdp/routes';
import { formatIst } from '@/modules/app/dpdp/time';
import type { Activity, AuditEntry, Basis, Party, Region, Role } from '@/modules/app/dpdp/types';
import Sheet, {
  SheetActivity, SheetDetails, SheetField, SheetList, SheetListItem, SheetSection, SheetTab,
} from '@/modules/app/ui/Sheet';
import { PriorityIcon } from '@/modules/app/ui/WorkRow';
import { SEVERITY_PRIORITY } from '@/modules/app/dpdp/workStatus';
import AuditTimeline from './AuditTimeline';
import When from './When';
import Discussion from './Discussion';
import { useToast } from '@/modules/app/ui/Toast';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import { useTableView, type Sort, type View } from '@/modules/app/ui/useTableView';
import { ProvenanceTag } from '@/modules/app/dpdp/components/Tags';
import {
  Card, CiteLink, Fact, Facts, FilterInput, SortHead, TableWrap, Tag, Td, Th, ViewTabs,
} from '@/modules/app/ui/ui';

/**
 * The register as a working surface: saved views, search and sorting; lawful
 * basis and retention edited in place; any activity opened beside the list.
 * An edit marks the row consultant-reviewed, writes an audit entry with the old
 * and new value, and says what the rule engine does with it — the model
 * proposes, the consultant decides, the rules draw the conclusion.
 */

const BASES: Basis[] = ['s.7(i) employment', 's.7(i) safeguarding', 'Consent', 'Legal obligation', 's.17(1)(d) exempt', 'Not determined'];
const roleTone = (r: Role) => (r === 'Exempt' ? 'ok' : r === 'Processor' ? 'info' : 'dark');
const flagged = (a: Activity) => a.basis === 'Not determined' || a.retention === 'Not stated';

const VIEWS: View<Activity>[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'attention', label: 'Needs attention', test: flagged },
  { id: 'consent', label: 'Consent', test: (a) => a.basis === 'Consent' },
  { id: 'legit', label: 'Legitimate use', test: (a) => a.basis.startsWith('s.7(i)') },
  { id: 'exempt', label: 'Exempt', test: (a) => a.role === 'Exempt' },
];
const SORTS: Sort<Activity>[] = [
  { id: 'id', label: 'ID', compare: (a, b) => a.id.localeCompare(b.id) },
  { id: 'name', label: 'Activity', compare: (a, b) => a.name.localeCompare(b.name) },
  { id: 'items', label: 'Items', compare: (a, b) => a.items - b.items },
];
const search = (a: Activity) => `${a.id} ${a.name} ${a.purpose} ${a.department} ${a.systems.join(' ')} ${a.processors.join(' ')}`;

/**
 * The basis as plain text, for inside the edit button — a button cannot hold
 * the citation link. The side panel shows the linked version.
 */
function BasisText({ basis }: { basis: Basis }) {
  if (basis === 'Not determined') return <span className="font-medium text-[var(--ds-danger)]">Not determined</span>;
  if (basis.startsWith('s.7(i)'))
    return (
      <span className="inline-flex flex-col items-start gap-0.5">
        <span className="font-medium text-[var(--ds-accent-hover)]">s.7(i)</span>
        <span className="text-[11px] text-[var(--ds-text-3)]">{basis.includes('safeguard') ? 'safeguarding' : 'employment'}</span>
      </span>
    );
  if (basis === 's.17(1)(d) exempt') return <span className="font-medium text-[var(--ds-accent-hover)]">s.17(1)(d)</span>;
  return <span className="text-[var(--ds-text-2)]">{basis}</span>;
}

function BasisValue({ basis }: { basis: Basis }) {
  if (basis === 'Not determined') return <span className="font-medium text-[var(--ds-danger)]">Not determined</span>;
  if (basis === 's.17(1)(d) exempt') return <CiteLink provision="s.17(1)(d)" />;
  if (basis.startsWith('s.7(i)'))
    return (
      <span className="inline-flex flex-col items-start gap-0.5">
        <CiteLink provision="s.7(i)" />
        <span className="text-[11px] text-[var(--ds-text-3)]">{basis.includes('safeguard') ? 'safeguarding' : 'employment'}</span>
      </span>
    );
  return <span className="text-[var(--ds-text-2)]">{basis}</span>;
}

const editable =
  'group/edit -mx-1.5 rounded px-1.5 py-0.5 text-left transition-colors hover:bg-[var(--ds-subtle-2)] focus-visible:bg-[var(--ds-subtle-2)]';

export default function RopaRegister({ org }: { org: string }) {
  const d = clientData(org);
  const toast = useToast();
  // The register as recorded, with this session's edits — the same edits the
  // data flow map reads, so a change here shows there.
  const edits = useRegisterEdits(org);
  const { activities: rows, parties, notices } = applyEdits(d, edits);
  const [logged, setLogged] = useState<AuditEntry[]>([]);
  const [editing, setEditing] = useState<{ id: string; field: 'basis' | 'retention' } | null>(null);
  const [draft, setDraft] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const t = useTableView({ rows, views: VIEWS, sorts: SORTS, search });

  const commit = (a: Activity, field: 'basis' | 'retention', value: string) => {
    setEditing(null);
    const from = a[field];
    if (!value.trim() || value === from) return;
    // What the rule engine makes of it: the activity's findings before and after the edit.
    const next = { ...edits, activities: { ...edits.activities, [a.id]: { ...edits.activities[a.id], [field]: value } } };
    const before = findingsOn(d, edits, a.id).map((g) => g.id);
    const after = findingsOn(d, next, a.id);
    editActivity(org, a.id, { [field]: value, provenance: 'consultant_reviewed' });
    const label = field === 'basis' ? 'Lawful basis' : 'Retention';
    setLogged((es) => [{ at: formatIst(new Date()), who: currentUser.name, ref: a.id, what: `${label} edited in the register`, change: { field: label, from, to: value } }, ...es]);

    const raised = after.filter((g) => !before.includes(g.id));
    const cleared = before.filter((id) => !after.some((g) => g.id === id));
    if (raised.length) {
      toast(
        `Finding raised — ${raised[0].id}`,
        `${raised[0].title} (${raised[0].provision}).${cleared.length ? ` ${cleared.join(', ')} no longer fires — but consent needs a notice first.` : ''}`,
      );
    }
    else if (cleared.length) toast(`${cleared.join(', ')} can close`, `${label} for ${a.id} is now “${value}”. It closes when the client confirms.`);
    else if (field === 'retention' && value === 'Not stated') toast(`Finding raised on ${a.id}`, 'Retention is not stated — the rule engine opens a finding until it is set.');
    else toast(`${a.id} updated`, `${label}: ${from} → ${value} · marked consultant-reviewed`);
  };

  // The tour's "set PA-12 to Consent": the same edit a click in the table makes.
  useDemoAction('ropa:basis', (arg) => {
    const [id, basis] = (arg ?? '').split(':');
    const a = rows.find((r) => r.id === id);
    if (a && basis) commit(a, 'basis', basis);
  });

  const open = rows.find((r) => r.id === openId) ?? null;
  const findings = open ? liveGaps(d, edits).filter((g) => g.activity.startsWith(open.id)) : [];
  const covering = open ? noticesFor(notices, open.id) : [];
  const history = open ? [...logged.filter((e) => e.ref === open.id), ...auditFor(d, open.id)] : [];
  const transfers = open ? d.transfers.filter((t) => t.activity === open.id) : [];
  const partyById = new Map(parties.map((p) => [p.id, p]));
  /** A recipient's hosting or contract changed here: a register edit the map picks up. */
  const changeParty = (id: string, patch: { region?: Region; safeguard?: Party['safeguard'] }) => {
    const p = partyById.get(id)!;
    editParty(org, id, patch);
    const field = patch.region ? 'Hosted in' : 'Contract';
    const from = patch.region ? REGION_NAME[p.region] : p.safeguard;
    const to = patch.region ? REGION_NAME[patch.region] : patch.safeguard!;
    setLogged((es) => [{ at: formatIst(new Date()), who: currentUser.name, ref: open!.id, what: `${p.label}: ${field.toLowerCase()} edited in the register`, change: { field, from, to } }, ...es]);
    toast(`${p.label} — ${field.toLowerCase()} updated`, patch.region && patch.region !== 'IN'
      ? `${p.label} is now a cross-border recipient. The data flow map moves it outside India and marks the border crossing.`
      : patch.safeguard === 'No DPA'
        ? `The rule engine flags every flow to ${p.label} until a data processing agreement is on file (s.8(2)).`
        : 'The data flow map and its findings update from the register.');
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ds-border)] px-4 py-3 sm:px-5">
        <ViewTabs views={VIEWS} active={t.view} counts={t.counts} onChange={t.setView} />
        <FilterInput value={t.query} onChange={t.setQuery} placeholder="Filter activities, systems…" />
      </div>

      <TableWrap minWidth="64rem">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <SortHead id="id" label="ID" active={t.sort === 'id'} dir={t.dir} onSort={t.sortBy} className="w-20" />
              <SortHead id="name" label="Activity & purpose" active={t.sort === 'name'} dir={t.dir} onSort={t.sortBy} />
              <Th>Principals</Th>
              <Th>Role</Th>
              <Th>Lawful basis</Th>
              <Th>Retention</Th>
              <SortHead id="items" label="Items" active={t.sort === 'items'} dir={t.dir} onSort={t.sortBy} />
              <Th>Provenance</Th>
            </tr>
          </thead>
          <tbody>
            {t.shown.map((a) => (
              <tr key={a.id} className="hover:bg-[var(--ds-subtle)]">
                <Td className="ds-id whitespace-nowrap text-[12px] text-[var(--ds-text-2)]">
                  <span className="flex items-center gap-1.5">
                    {flagged(a) && (
                      <>
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--ds-danger)]" aria-hidden />
                        <span className="sr-only">Needs attention</span>
                      </>
                    )}
                    {a.id}
                  </span>
                </Td>
                <Td>
                  <button type="button" onClick={() => setOpenId(a.id)} className="text-left font-medium hover:text-[var(--ds-accent-hover)] hover:underline">
                    {a.name}
                  </button>
                  <span className="block text-[var(--ds-text-2)]">{a.purpose}</span>
                  <span className="block text-[11px] text-[var(--ds-text-3)]">{a.department} · {a.systems.join(', ')}</span>
                </Td>
                <Td className="text-[var(--ds-text-2)]">{a.principals}</Td>
                <Td>
                  <Tag tone={roleTone(a.role)}>{a.role}</Tag>
                </Td>
                <Td>
                  {editing?.id === a.id && editing.field === 'basis' ? (
                    <select
                      autoFocus
                      defaultValue={a.basis}
                      onChange={(e) => commit(a, 'basis', e.target.value)}
                      onBlur={() => setEditing(null)}
                      onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                      aria-label={`Lawful basis for ${a.id}`}
                      data-tour={`basis-${a.id}`}
                      className="h-8 rounded-md border border-[var(--ds-accent)] bg-white px-1.5 text-[12px] outline-none"
                    >
                      {BASES.map((b) => <option key={b}>{b}</option>)}
                    </select>
                  ) : (
                    <button type="button" className={editable} onClick={() => setEditing({ id: a.id, field: 'basis' })} title="Click to change" data-tour={`basis-${a.id}`}>
                      <BasisText basis={a.basis} />
                    </button>
                  )}
                </Td>
                <Td>
                  {editing?.id === a.id && editing.field === 'retention' ? (
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={() => commit(a, 'retention', draft)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commit(a, 'retention', draft);
                        if (e.key === 'Escape') setEditing(null);
                      }}
                      aria-label={`Retention for ${a.id}`}
                      className="h-8 w-40 rounded-md border border-[var(--ds-accent)] px-2 text-[12px] outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      className={`${editable} ${a.retention === 'Not stated' ? 'font-medium text-[var(--ds-danger)]' : 'text-[var(--ds-text-2)]'}`}
                      onClick={() => {
                        setDraft(a.retention === 'Not stated' ? '' : a.retention);
                        setEditing({ id: a.id, field: 'retention' });
                      }}
                      title="Click to change"
                    >
                      {a.retention}
                    </button>
                  )}
                </Td>
                <Td className="ds-figure text-[12px] text-[var(--ds-text-2)]">{a.items}</Td>
                <Td>
                  <ProvenanceTag p={a.provenance} />
                </Td>
              </tr>
            ))}
            {t.shown.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-[13px] text-[var(--ds-text-3)]">
                  No activities match this view.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </TableWrap>

      <Sheet
        open={!!open}
        onClose={() => setOpenId(null)}
        meta={open && (
          <>
            <span className="ds-id">{open.id}</span>
            <span aria-hidden>·</span>
            <span>{getOrg(org).name}</span>
            <span aria-hidden>·</span>
            <span>Record of processing activities</span>
          </>
        )}
        title={open?.name}
        actions={open && (
          <>
            <Tag tone={roleTone(open.role)}>{open.role}</Tag>
            <ProvenanceTag p={open.provenance} />
          </>
        )}
      >
        {open && (
          <>
            <SheetDetails>
              <SheetField label="Department">{open.department}</SheetField>
              <SheetField label="Data principals">{open.principals}</SheetField>
              <SheetField label="Data items">{open.items}</SheetField>
              <SheetField label="Lawful basis"><BasisValue basis={open.basis} /></SheetField>
              {open.basis === 'Consent' && (
                <SheetField label="Notice">
                  {covering.length ? covering.map((n, i) => (
                    <span key={n.id}>
                      {i > 0 && ', '}
                      <Link href={demoPath(org, 'consent', 'notices', n.id)} className="hover:text-[var(--ds-accent-hover)] hover:underline">
                        <span className="ds-id mr-1 text-[12px] text-[var(--ds-text-3)]">{n.id}</span>{n.title} v{published(n)?.v}
                      </Link>
                    </span>
                  )) : (
                    <span>
                      <span className="font-medium text-[var(--ds-danger)]">None published</span>{' '}
                      <Link href={demoPath(org, 'consent')} className="text-[12px] text-[var(--ds-text-2)] hover:text-[var(--ds-accent-hover)]">Add it to a notice →</Link>
                    </span>
                  )}
                </SheetField>
              )}
              <SheetField label="Retention">
                <span className={open.retention === 'Not stated' ? 'font-medium text-[var(--ds-danger)]' : ''}>{open.retention}</span>
              </SheetField>
              <SheetField label="Systems">{open.systems.join(', ')}</SheetField>
              <SheetField label="Processors">{open.processors.join(', ') || 'None'}</SheetField>
              <SheetField label="Cross-border">{open.crossBorder ?? 'None'}</SheetField>
            </SheetDetails>

            <SheetSection title="Purpose">
              <p className="text-[14px] leading-relaxed text-[var(--ds-text-2)]">{open.purpose}</p>
            </SheetSection>

            <SheetSection
              title="Recipients and transfers"
              count={transfers.length}
              right={
                <Link href={demoPath(org, 'flows')} className="text-[12px] text-[var(--ds-text-2)] hover:text-[var(--ds-accent-hover)]">
                  See it on the data flow map →
                </Link>
              }
            >
              {transfers.length === 0 ? (
                <p className="text-[13px] text-[var(--ds-text-3)]">Nothing leaves the systems this activity runs in.</p>
              ) : (
                <ul className="space-y-2">
                  {transfers.map((t) => {
                    const from = partyById.get(t.from)!;
                    const to = partyById.get(t.to)!;
                    return (
                      <li key={t.id} className="rounded-lg border border-[var(--ds-border)] px-3 py-2.5">
                        <p className="text-[13px] font-medium">{from.label} → {to.label}</p>
                        <p className="text-[12px] text-[var(--ds-text-3)]">{t.label} · {t.principals}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[var(--ds-text-2)]">
                          <label className="flex items-center gap-1.5">
                            Hosted in
                            <select
                              value={to.region}
                              onChange={(e) => changeParty(to.id, { region: e.target.value as Region })}
                              className="h-7 rounded-md border border-[var(--ds-border)] bg-[var(--ds-panel)] px-2 text-[13px] text-[var(--ds-text)] outline-none focus:border-[var(--ds-accent)]"
                            >
                              {REGIONS.map((r) => <option key={r} value={r}>{REGION_NAME[r]}</option>)}
                            </select>
                          </label>
                          {to.kind === 'processor' && (
                            <label className="flex items-center gap-1.5">
                              Contract
                              <select
                                value={to.safeguard}
                                onChange={(e) => changeParty(to.id, { safeguard: e.target.value as Party['safeguard'] })}
                                className="h-7 rounded-md border border-[var(--ds-border)] bg-[var(--ds-panel)] px-2 text-[13px] text-[var(--ds-text)] outline-none focus:border-[var(--ds-accent)]"
                              >
                                {CONTRACTS.map((c) => <option key={c} value={c}>{c}</option>)}
                              </select>
                            </label>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SheetSection>

            <SheetSection title="Findings on this activity" count={findings.length}>
              <SheetList empty="None — the rule engine raised nothing here.">
                {findings.map((g) => (
                  <SheetListItem
                    key={g.id}
                    icon={<PriorityIcon level={SEVERITY_PRIORITY[g.severity]} />}
                    id={g.id}
                    right={g.live ? 'raised this session' : g.cleared ? 'rule no longer fires' : <When date={g.due} />}
                  >
                    {g.title}
                  </SheetListItem>
                ))}
              </SheetList>
            </SheetSection>

            <SheetActivity>
              <SheetTab label="Comments"><Discussion org={org} refId={open.id} /></SheetTab>
              <SheetTab label="History">
                <AuditTimeline entries={history} empty={`No changes since the register was confirmed on ${getOrg(org).lastReview}.`} />
              </SheetTab>
            </SheetActivity>
          </>
        )}
      </Sheet>
    </>
  );
}

/** The register's figures under the title, with this session's edits — so they move as the table is edited. */
export function RopaFacts({ org }: { org: string }) {
  const d = clientData(org);
  const { activities } = applyEdits(d, useRegisterEdits(org));
  const items = activities.reduce((n, a) => n + a.items, 0);
  const withDpa = d.processors.filter((p) => p.dpa !== 'MISSING' && !p.dpa.startsWith('Standard')).length;
  const undetermined = activities.filter((a) => a.basis === 'Not determined').length;
  const processors = new Set(activities.flatMap((a) => a.processors)).size;
  const exempt = activities.filter((a) => a.role === 'Exempt').length;
  return (
    <Facts>
      <Fact label="Activities" value={activities.length} note={`${exempt} exempt`} />
      <Fact label="Data items itemised" value={items} note="each item listed, as notices must (Rule 3)" />
      <Fact label="Processors engaged" value={processors} note={`${withDpa} of ${d.processors.length} have a DPA`} tone={withDpa < d.processors.length ? 'warn' : 'plain'} />
      <Fact label="Basis not determined" value={undetermined} note="blocks the evidence pack" tone={undetermined ? 'bad' : 'plain'} />
    </Facts>
  );
}

/** How many activities rest on each basis, counted live; the notes are the consultant's. */
export function BasisCounts({ org }: { org: string }) {
  const d = clientData(org);
  const { activities } = applyEdits(d, useRegisterEdits(org));
  const count = (label: string) =>
    activities.filter((a) => (label.startsWith('s.7(i) employment') ? a.basis === 's.7(i) employment' : label.startsWith(a.basis))).length;
  return (
    <ul className="space-y-2">
      {d.basisBreakdown.map(({ label, note }) => {
        const n = count(label);
        return (
          <li key={label}>
            <Card tone={label === 'Not determined' && n ? 'danger' : 'plain'} className="p-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-medium">{label}</span>
                <span className="ds-figure text-[15px]">{n}</span>
              </div>
              <p className="mt-0.5 text-[12px] leading-snug text-[var(--ds-text-2)]">{note}</p>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
