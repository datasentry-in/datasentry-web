'use client';

import { useRef, useState, type ReactNode } from 'react';
import { auditFor, clientData, getOrg, personFor } from '@/modules/app/dpdp/mock/clients';
import { auditLate, auditOpen, cyclesOf } from '@/modules/app/dpdp/internalAudit';
import { formatIst, parseDisplayDate } from '@/modules/app/dpdp/time';
import type { AuditFinding, AuditFindingStatus, Severity } from '@/modules/app/dpdp/types';
import { useNow } from '@/modules/app/dpdp/useNow';
import { AUDIT_LABEL, AUDIT_STATUS, SEVERITY_PRIORITY } from '@/modules/app/dpdp/workStatus';
import Sheet, {
  SheetActivity, SheetDetails, SheetField, SheetSection, SheetTab, StatusButton,
} from '@/modules/app/ui/Sheet';
import BulkBar, { BulkAction } from '@/modules/app/ui/BulkBar';
import FilterBar from '@/modules/app/ui/FilterBar';
import { useMenu, type MenuItem } from '@/modules/app/ui/Menu';
import { useToast } from '@/modules/app/ui/Toast';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import { useListKeys } from '@/modules/app/ui/useListKeys';
import { useTableView, type Field, type Grouping, type Sort, type View } from '@/modules/app/ui/useTableView';
import { PriorityIcon, StatusIcon, WorkGroup, WorkList, WorkRow } from '@/modules/app/ui/WorkRow';
import { CiteLink, EmptyState, Person } from '@/modules/app/ui/ui';
import AuditTimeline from './AuditTimeline';
import Discussion from './Discussion';
import RemindButton from './RemindButton';
import { BasisTag } from './Tags';
import When from './When';

/**
 * The internal audit as a worklist: one row per finding, grouped by department
 * with its head, each with the head accountable for closing it and the date it
 * must close by. Opened beside the list: what was found and how, the people
 * involved (internal), what closes it, and its history. Lateness is live.
 */

const RANK: Record<Severity, number> = { High: 0, Medium: 1, Low: 2 };
const due = (f: AuditFinding) => parseDisplayDate(f.due)?.getTime() ?? 0;

const VIEWS: View<AuditFinding>[] = [
  { id: 'open', label: 'Open', test: auditOpen },
  { id: 'closed', label: 'Closed', test: (f) => !auditOpen(f) },
  { id: 'all', label: 'All', test: () => true },
];
const SORTS: Sort<AuditFinding>[] = [
  { id: 'severity', label: 'Severity', compare: (a, b) => RANK[a.severity] - RANK[b.severity] || due(a) - due(b) },
  { id: 'due', label: 'Close-by date', compare: (a, b) => due(a) - due(b) },
  { id: 'id', label: 'ID', compare: (a, b) => a.id.localeCompare(b.id) },
];

export default function AuditFindings({ org }: { org: string }) {
  const d = clientData(org);
  const audit = d.internalAudit!;
  const OWNERS = d.owners;
  const now = useNow(60_000);
  const toast = useToast();
  const menu = useMenu();
  const list = useRef<HTMLUListElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [changed, setChanged] = useState<Record<string, AuditFindingStatus>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useDemoAction('audit:open', (id) => id && setOpenId(id));
  useDemoAction('audit:close', () => setOpenId(null));

  const head = (role: string) => personFor(OWNERS, role).name;
  const departments = [...new Set(audit.findings.map((f) => f.department))];
  const FIELDS: Field<AuditFinding>[] = [
    { id: 'department', label: 'Department', value: (f) => f.department },
    { id: 'severity', label: 'Severity', value: (f) => f.severity },
    { id: 'status', label: 'Status', value: (f) => f.status },
    { id: 'kind', label: 'Kind', value: (f) => f.kind },
    { id: 'cycle', label: 'Audit', value: (f) => f.cycle },
  ];
  const GROUPINGS: Grouping<AuditFinding>[] = [
    { id: 'department', label: 'Department', key: (f) => f.department, order: departments },
    { id: 'severity', label: 'Severity', key: (f) => f.severity, order: ['High', 'Medium', 'Low'] },
    { id: 'cycle', label: 'Audit', key: (f) => f.cycle, order: audit.cycles.map((c) => c.label) },
  ];
  const search = (f: AuditFinding) => `${f.id} ${f.title} ${f.department} ${f.kind} ${head(f.head)} ${f.people.map((p) => p.name).join(' ')}`;

  const rows = audit.findings.map((f) => (changed[f.id] ? { ...f, status: changed[f.id] } : f));
  const t = useTableView({ rows, views: VIEWS, sorts: SORTS, search, fields: FIELDS, groupings: GROUPINGS, initialGrouping: 'department' });
  const open = rows.find((f) => f.id === openId) ?? null;
  const byId = (id: string) => rows.find((f) => f.id === id)!;
  const { next } = cyclesOf(audit);
  const escalate = personFor(OWNERS, audit.escalateTo);

  const setStatus = (ids: string[], to: AuditFindingStatus) => {
    setChanged((c) => ({ ...c, ...Object.fromEntries(ids.map((id) => [id, to])) }));
    const one = ids.length === 1 ? byId(ids[0]) : null;
    toast(
      one ? `${one.id} → ${to}` : `${ids.length} findings → ${to}`,
      to === 'Closed'
        ? `Attested${one ? ` by ${head(one.head)}` : ''} — ${next ? `the ${next.label} audit` : 'the next audit'} checks it before it counts as verified.`
        : 'In the live app this is logged to the audit trail, old → new.',
    );
  };
  const statusItems = (ids: string[]): MenuItem[] => [
    { heading: ids.length === 1 ? 'Status' : `Status of ${ids.length} findings` },
    ...(['Open', 'In progress', 'Closed'] as AuditFindingStatus[]).map((s) => ({
      label: s === 'Closed' ? 'Closed — attested' : s,
      icon: <StatusIcon status={AUDIT_STATUS[s]} label={AUDIT_LABEL[s]} />,
      checked: ids.length === 1 ? byId(ids[0]).status === s : undefined,
      onSelect: () => setStatus(ids, s),
    })),
  ];
  const toggle = (id: string) => setSelected((x) => {
    const n = new Set(x);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const remind = (ids: string[]) => {
    const heads = new Set(ids.map((id) => byId(id).head));
    toast(
      ids.length === 1 ? `Reminder sent to ${head(byId(ids[0]).head)}` : `Reminders sent to ${heads.size} department head${heads.size === 1 ? '' : 's'}`,
      `${ids.join(', ')} · ${formatIst(new Date())} · in this mock nothing is emailed`,
    );
  };

  useListKeys(list, {
    onSelect: toggle,
    onStatus: (id, el) => menu.openBelow(el, statusItems([id]), `Status of ${id}`),
    onClear: () => setSelected(new Set()),
    hasSelection: selected.size > 0,
  });

  const statusIcon = (f: AuditFinding) => auditLate(f, now)
    ? <StatusIcon status="overdue" label={`Past its close-by date — escalated to ${escalate.name}`} />
    : <StatusIcon status={AUDIT_STATUS[f.status]} label={AUDIT_LABEL[f.status]} />;

  const row = (f: AuditFinding) => (
    <WorkRow
      key={f.id}
      priority={<PriorityIcon level={SEVERITY_PRIORITY[f.severity]} />}
      id={f.id}
      status={statusIcon(f)}
      title={f.title}
      onOpen={() => setOpenId(f.id)}
      current={openId === f.id}
      muted={!auditOpen(f)}
      selected={selected.has(f.id)}
      onSelect={() => toggle(f.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        menu.openAt(e.clientX, e.clientY, [
          { label: 'Open', hint: '↵', onSelect: () => setOpenId(f.id) },
          { label: selected.has(f.id) ? 'Deselect' : 'Select', hint: 'X', onSelect: () => toggle(f.id) },
          { label: `Remind ${head(f.head)}`, onSelect: () => remind([f.id]) },
          'separator',
          ...statusItems([f.id]),
        ], `Actions for ${f.id}`);
      }}
      meta={
        <>
          {f.repeat && <span className="mr-1.5 font-medium text-[var(--ds-warn)]">Found last audit too ·</span>}
          {f.kind} · {f.cycle}
        </>
      }
      actions={auditOpen(f) ? <RemindButton person={head(f.head)} what={`${f.id} — ${f.title}`} /> : undefined}
      due={auditOpen(f) ? <When date={f.due} /> : <span className="text-[var(--ds-text-3)]">{f.status === 'Verified' ? 'Verified' : 'Closed'}</span>}
      owner={personFor(OWNERS, f.head)}
    />
  );

  const groupTitle = (key: string): ReactNode => {
    if (t.grouping === 'severity') return <span className="inline-flex items-center gap-2"><PriorityIcon level={SEVERITY_PRIORITY[key as Severity]} />{key}</span>;
    if (t.grouping !== 'department') return key;
    const role = audit.findings.find((f) => f.department === key)?.head ?? '';
    return <span>{key} <span className="font-normal text-[var(--ds-text-3)]">· {head(role)}, accountable</span></span>;
  };
  const picked = [...selected];

  return (
    <>
      <FilterBar t={t} views={VIEWS} fields={FIELDS} orders={SORTS} groupings={GROUPINGS} placeholder="Search findings, people, departments…" />
      <WorkList ref={list} selecting={selected.size > 0}>
        {t.groups
          ? t.groups.map((g) => (
            <WorkGroup key={g.key} title={groupTitle(g.key)} count={g.rows.length}>
              {g.rows.map(row)}
            </WorkGroup>
          ))
          : t.shown.map(row)}
        {t.shown.length === 0 && (
          <li>
            <EmptyState title={t.view === 'open' ? 'Every finding is closed' : 'No findings match this view'}>
              {t.view === 'open' ? `Each was attested by its department head${next ? ` and is checked again on the ${next.label} audit` : ''}.` : undefined}
            </EmptyState>
          </li>
        )}
      </WorkList>
      {menu.element}
      <BulkBar count={selected.size} onClear={() => setSelected(new Set())}>
        <BulkAction onClick={() => remind(picked)}>Remind heads</BulkAction>
        <BulkAction onClick={(e) => menu.openBelow(e.currentTarget, statusItems(picked), 'Set status')}>Set status</BulkAction>
      </BulkBar>

      <Sheet
        open={!!open}
        onClose={() => setOpenId(null)}
        meta={open && (
          <>
            <span className="ds-id">{open.id}</span>
            <span aria-hidden>·</span>
            <span>{getOrg(org).name}</span>
            <span aria-hidden>·</span>
            <span>Internal audit, {open.cycle}</span>
          </>
        )}
        title={open?.title}
        actions={open && (
          <>
            <StatusButton
              icon={statusIcon(open)}
              label={auditLate(open, now) ? `${open.status} — late` : open.status}
              onClick={(e) => menu.openBelow(e.currentTarget, statusItems([open.id]), `Status of ${open.id}`)}
            />
            {auditOpen(open) && <RemindButton size="md" person={head(open.head)} what={`${open.id} — ${open.title}`} />}
          </>
        )}
      >
        {open && (
          <>
            <SheetDetails>
              <SheetField label="Severity">
                <span className="inline-flex items-center gap-2"><PriorityIcon level={SEVERITY_PRIORITY[open.severity]} />{open.severity}</span>
              </SheetField>
              <SheetField label="Department">{open.department}</SheetField>
              <SheetField label="Accountable"><Person {...personFor(OWNERS, open.head)} compact /></SheetField>
              <SheetField label="Close by">
                {open.due}
                {auditOpen(open) && <When date={open.due} className="ml-1 text-[12px] text-[var(--ds-text-2)]" />}
                <span className="ml-1 text-[12px] text-[var(--ds-text-3)]">· {audit.windows[open.severity]} days for {open.severity.toLowerCase()}</span>
              </SheetField>
              <SheetField label="Found"><span className="inline-flex flex-wrap items-center gap-2"><BasisTag b={open.found.basis} /> {open.cycle} audit · {open.raised}</span></SheetField>
              <SheetField label="Provision"><CiteLink provision={open.provision} /></SheetField>
              {open.gap && <SheetField label="Gap report">{open.gap}</SheetField>}
              <SheetField label="If late">Escalates to <Person {...escalate} compact /></SheetField>
            </SheetDetails>

            {auditLate(open, now) && (
              <div className="ds-bar ds-bar-danger text-[13px] leading-relaxed text-[var(--ds-text-2)]">
                Past its close-by date. Escalated to {escalate.name}{escalate.role ? `, ${escalate.role}` : ''}, with {head(open.head)} still accountable for closing it.
              </div>
            )}
            {open.repeat && (
              <div className="ds-bar ds-bar-warn text-[13px] leading-relaxed text-[var(--ds-text-2)]">
                Found on the previous audit too — a pattern in the department, not a one-off slip.
              </div>
            )}
            {open.closure && (
              <div className="ds-bar ds-bar-ok text-[13px] leading-relaxed text-[var(--ds-text-2)]">
                <span className="font-medium text-[var(--ds-text)]">{open.status === 'Verified' ? 'Verified' : 'Closed — attested'} · </span>
                {open.closure.by}, {open.closure.at}: {open.closure.note}
                {open.status === 'Closed' && ` The ${next?.label ?? 'next'} audit checks it before it counts as verified.`}
              </div>
            )}

            <SheetSection title="What was found">
              <p className="text-[14px] leading-relaxed text-[var(--ds-text-2)]">{open.detail}</p>
              <p className="mt-2 text-[12px] leading-relaxed text-[var(--ds-text-3)]">{open.found.how}</p>
            </SheetSection>

            <SheetSection title="People involved" count={open.people.length || undefined}>
              {open.people.length ? (
                <>
                  <ul className="space-y-2">
                    {open.people.map((p) => <li key={p.name}><Person name={p.name} role={p.role} /></li>)}
                  </ul>
                  <p className="mt-2 text-[12px] leading-relaxed text-[var(--ds-text-3)]">
                    Internal: only the department head and the DPO see these names. They are here so the head can act and arrange
                    training — and they are personal data too.
                  </p>
                </>
              ) : (
                <p className="text-[13px] text-[var(--ds-text-2)]">No one person — a gap in how the department works.</p>
              )}
            </SheetSection>

            <SheetSection title="What closes it">
              <ul className="space-y-1.5">
                {open.fix.map((x) => (
                  <li key={x} className="flex gap-2 text-[13px] leading-relaxed text-[var(--ds-text-2)]">
                    <span aria-hidden className={!auditOpen(open) ? 'text-[var(--ds-ok)]' : 'text-[var(--ds-text-3)]'}>{!auditOpen(open) ? '✓' : '○'}</span>
                    {x}
                  </li>
                ))}
              </ul>
            </SheetSection>

            <SheetActivity>
              <SheetTab label="Comments"><Discussion org={org} refId={open.id} /></SheetTab>
              <SheetTab label="History">
                <AuditTimeline entries={auditFor(d, open.id)} empty={`Raised ${open.raised} on the ${open.cycle} internal audit. No changes since.`} />
              </SheetTab>
            </SheetActivity>
          </>
        )}
      </Sheet>
    </>
  );
}
