'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { clientData, getOrg, personFor } from '@/modules/app/dpdp/mock/clients';
import {
  LANG_ENGLISH_NAME, LANG_NAME, clockEnds, liveSummary, published, purposeName, purposeOf, purposeText, shortHash,
  verifyChain, coveredActivities, draftOf,
} from '@/modules/app/dpdp/consent';
import { useLedger, useSessionConsents, resetConsents } from '@/modules/app/dpdp/consentLedger';
import { applyEdits, evaluate } from '@/modules/app/dpdp/flowGraph';
import { useRegisterEdits } from '@/modules/app/dpdp/registerEdits';
import { demoPath } from '@/modules/app/dpdp/routes';
import { isOpen, resetTasks, useTasks } from '@/modules/app/dpdp/tasksLive';
import type { ConsentRecord, FulfilmentTask, Notice } from '@/modules/app/dpdp/types';
import { TASK_LABEL, TASK_STATUS } from '@/modules/app/dpdp/workStatus';
import DemoNote from '@/modules/app/ui/DemoNote';
import FilterBar from '@/modules/app/ui/FilterBar';
import ListHeader from '@/modules/app/ui/ListHeader';
import PresenterOnly from '@/modules/app/ui/PresenterOnly';
import Sheet, {
  SheetActivity, SheetDetails, SheetField, SheetList, SheetListItem, SheetSection, SheetTab, StatusButton,
} from '@/modules/app/ui/Sheet';
import { useToast } from '@/modules/app/ui/Toast';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import { openTour } from '@/modules/app/ui/tour/Tour';
import { useListKeys } from '@/modules/app/ui/useListKeys';
import { useTableView, type Field, type Sort, type View } from '@/modules/app/ui/useTableView';
import { StatusIcon, WorkList, WorkRow, type WorkStatus } from '@/modules/app/ui/WorkRow';
import { Button, Callout, Fact, Facts, Panel, Tag } from '@/modules/app/ui/ui';
import AuditTimeline from './AuditTimeline';
import Discussion from './Discussion';
import When from './When';

/**
 * Notice & consent as a working surface: the notices (each opens as a page
 * with its versions), the ledger as a worklist — every record opened beside it
 * with its evidence and its place in the hash chain — and the erasure work
 * withdrawals and expired clocks have raised. Consents given and withdrawn on
 * the client's public pages this session arrive here live.
 */

const ACTION_STATUS: Record<ConsentRecord['action'], WorkStatus> = { Granted: 'done', Withdrawn: 'kept', Expired: 'waiting' };
const ACTION_LABEL: Record<ConsentRecord['action'], string> = { Granted: 'Granted', Withdrawn: 'Withdrawn', Expired: 'Clock expired' };
const num = (id: string) => Number(id.replace(/\D/g, '')) || 0;

const VIEWS: View<ConsentRecord>[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'granted', label: 'Granted', test: (r) => r.action === 'Granted' },
  { id: 'withdrawn', label: 'Withdrawn', test: (r) => r.action === 'Withdrawn' },
  { id: 'expired', label: 'Clock expired', test: (r) => r.action === 'Expired' },
];
const SORTS: Sort<ConsentRecord>[] = [
  { id: 'recent', label: 'Newest first', compare: (a, b) => num(b.id) - num(a.id) },
  { id: 'oldest', label: 'Oldest first', compare: (a, b) => num(a.id) - num(b.id) },
];
const FIELDS: Field<ConsentRecord>[] = [
  { id: 'type', label: 'Principal', value: (r) => r.type },
  { id: 'notice', label: 'Notice', value: (r) => r.notice },
  { id: 'lang', label: 'Language', value: (r) => r.lang, display: (v) => LANG_ENGLISH_NAME[v as ConsentRecord['lang']] ?? v },
  { id: 'channel', label: 'Channel', value: (r) => r.channel },
];

/** Where erasure work stands for one withdrawal or expiry. */
const workStatus = (ts: FulfilmentTask[]): WorkStatus =>
  ts.some((t) => t.status === 'Overdue') ? 'overdue' : ts.some(isOpen) ? 'todo' : 'done';

/** The notice for an activity's principals, to add a missing purpose to. */
const noticeForPrincipals = (notices: Notice[], principals: string) =>
  notices.find((n) => (/candidate/i.test(principals) ? n.audience === 'Candidates' : /prospect/i.test(principals) ? n.audience === 'Prospects' : n.audience === 'Employees'));

export default function ConsentDesk({ org }: { org: string }) {
  const d = clientData(org);
  const c = d.consent!;
  const orgName = getOrg(org).name;
  const toast = useToast();
  const edits = useRegisterEdits(org);
  const { notices, activities } = applyEdits(d, edits);
  const ledger = useLedger(org);
  const session = useSessionConsents(org);
  const tasks = useTasks(org);
  const [openId, setOpenId] = useState<string | null>(null);
  const [chainCheck, setChainCheck] = useState<ReturnType<typeof verifyChain> | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const consentWork = tasks.filter((t) => t.source.kind === 'Consent withdrawal' || t.source.kind === 'Retention expiry');
  const sessionRefs = new Set(session.map((r) => r.raised).filter(Boolean));
  const sum = liveSummary(c.summary, session, c.ledger, consentWork.filter((t) => isOpen(t) && sessionRefs.has(t.source.ref)).length);
  const legitimate = activities.filter((a) => a.basis.startsWith('s.7(i)')).length;
  const candidate = notices.find((n) => n.audience === 'Candidates');
  const employees = notices.find((n) => n.audience === 'Employees');

  // Activities that rely on consent with no published notice: the rule engine's finding, here where it is fixed.
  const covered = coveredActivities(notices);
  const findings = evaluate(d, edits);
  const uncovered = activities.filter((a) => a.basis === 'Consent' && !covered.has(a.id));

  const t = useTableView({
    rows: ledger, views: VIEWS, sorts: SORTS, fields: FIELDS,
    search: (r) => `${r.id} ${r.principal} ${r.contact} ${r.notice} ${r.purposes.map((p) => purposeName(notices, r, p)).join(' ')}`,
  });
  useListKeys(list, { onSelect: () => {}, onStatus: (id) => setOpenId(id), onClear: () => setOpenId(null), hasSelection: false });

  const open = ledger.find((r) => r.id === openId) ?? null;
  const verify = () => {
    const res = verifyChain(ledger, c.anchor);
    setChainCheck(res);
    toast(
      res.ok ? 'Ledger chain intact' : `Chain broken at ${res.brokenAt}`,
      res.ok
        ? `${res.checked} listed records recomputed, each linking to the one before, back to the sealed ${c.summary.records - c.ledger.length} before them.`
        : 'A record was changed or removed after it was written.',
    );
  };

  // The tour opens the newest record, closes it, and verifies the chain.
  useDemoAction('ledger:open', (id) => setOpenId(id ?? ledger[0]?.id ?? null));
  useDemoAction('ledger:close', () => setOpenId(null));
  useDemoAction('ledger:verify', verify);

  // Erasure work, one row per withdrawal or expiry.
  const work = [...new Set(consentWork.map((x) => x.source.ref))].map((ref) => consentWork.filter((x) => x.source.ref === ref));

  return (
    <div className="space-y-6">
      <ListHeader
        title="Notice & consent"
        meta={`${notices.filter((n) => published(n)).length} published notices · ${sum.records.toLocaleString('en-IN')} ledger records`}
        about={
          <>
            Narrow by design: job candidates, and the few employee purposes that need consent rather than the
            employment exemption (s.7(i)). Each notice is versioned and itemised (Rule 3); each consent is pinned to
            the version and language it was given in, and lands in an append-only, hash-chained ledger. Withdrawal
            raises erasure work in every system the register lists. This is a consent tool used by the Data
            Fiduciary — not a registered Consent Manager (Rule 4).
          </>
        }
        right={
          <div className="flex flex-wrap gap-2" data-tour="consent-public-links">
            <Button variant="ghost" onClick={() => openTour('consent')}>▶ Play the consent story</Button>
            {candidate && <Button as="link" href={demoPath('p', org, 'apply')}>Candidate consent page ↗</Button>}
            {employees && <Button as="link" href={demoPath('p', org, 'staff')}>Employee page ↗</Button>}
            <Button as="link" href={demoPath('p', org, 'withdraw')}>Withdrawal page ↗</Button>
          </div>
        }
      />

      <div data-tour="consent-facts">
        <Facts tight={false}>
          <Fact label="Active candidate consents" value={sum.activeCandidate.toLocaleString('en-IN')} note={candidate ? `${candidate.id} v${published(candidate)?.v}` : undefined} tone="good" />
          <Fact label="Withdrawn" value={sum.withdrawn} note="each raised erasure tasks" tone="warn" />
          <Fact label="Retention clock expired" value={sum.expiredClock} note="each raised a purge task" tone="bad" />
          <Fact label="Erasure tasks open" value={sum.pendingErasureTasks} note="from withdrawals and expired clocks" tone="bad" />
          <Fact label="Employee consents" value={sum.employeeExceptions} note="optional programmes only" />
          <Fact label="No consent needed" value={`${legitimate} activities`} note="s.7(i) — employment or safeguarding; asking for consent there would mislead" />
        </Facts>
      </div>

      {session.length > 0 && (
        <Callout
          tone="accent"
          title={`${session.length} consent record${session.length === 1 ? '' : 's'} this session`}
          action={
            <Button onClick={() => { resetConsents(org); resetTasks(org); setOpenId(null); toast('Ledger back to the recorded entries'); }}>
              Reset
            </Button>
          }
        >
          Given or withdrawn on {orgName}&rsquo;s public pages, chained onto the recorded ledger.
        </Callout>
      )}

      {uncovered.length > 0 && <div className="space-y-3" data-tour="consent-uncovered">{uncovered.map((a) => {
        const id = findings.byActivity.get(a.id)?.find((x) => x.startsWith('New'));
        const target = noticeForPrincipals(notices, a.principals);
        return (
          <Callout
            key={a.id}
            tone="danger"
            title={`${a.id} ${a.name} relies on consent, but no published notice asks for it`}
            action={target && (
              <Button as="link" variant="primary" href={`${demoPath(org, 'consent', 'notices', target.id)}?add=${a.id}`}>
                Add it to {target.id}
              </Button>
            )}
          >
            {id ? <>The rule engine raised <span className="ds-id">{id}</span> (s.5(1) read with s.6(1)). </> : null}
            Add a purpose recorded against {a.id} to a notice and publish it — the finding clears.
          </Callout>
        );
      })}</div>}

      <Panel flush title="Notices" sub="Versioned; a published version never changes — each consent is pinned to the one it was given under">
        <div data-tour="consent-notices">
          <WorkList idWidth="2.75rem">
            {notices.map((n) => {
              const pub = published(n);
              const draft = draftOf(n);
              const acts = [...new Set(pub?.purposes.map((p) => p.activity).filter(Boolean))];
              return (
                <WorkRow
                  key={n.id}
                  id={n.id}
                  status={<StatusIcon status={draft ? 'progress' : 'done'} label={draft ? `Draft v${draft.v} in progress` : 'Published'} />}
                  title={n.title}
                  href={demoPath(org, 'consent', 'notices', n.id)}
                  meta={`v${pub?.v ?? '—'}${draft ? ` · v${draft.v} in draft` : ''} · ${(pub ?? draft)!.languages.map((l) => LANG_NAME[l.lang]).join(', ')}${acts.length ? ` · ${acts.join(', ')}` : ''}`}
                  due={pub ? <When date={pub.at} kind="event" /> : null}
                  owner={personFor(d.owners, n.owner)}
                />
              );
            })}
          </WorkList>
        </div>
      </Panel>

      <Panel
        flush
        title="Consent ledger"
        sub="Append-only and hash-chained — the evidence in a Board enquiry"
        right={
          <div className="flex items-center gap-2" data-tour="consent-verify">
            {chainCheck && (chainCheck.ok ? <Tag tone="ok">Chain intact · {chainCheck.checked} checked</Tag> : <Tag tone="alert">Broken at {chainCheck.brokenAt}</Tag>)}
            <Button onClick={verify}>Verify chain</Button>
          </div>
        }
      >
        <div data-tour="consent-ledger">
          <FilterBar t={t} views={VIEWS} fields={FIELDS} orders={SORTS} placeholder="Search the ledger…" />
          <WorkList ref={list} idWidth="4rem">
            {t.shown.map((r) => (
              <WorkRow
                key={r.id}
                id={r.id}
                status={<StatusIcon status={ACTION_STATUS[r.action]} label={ACTION_LABEL[r.action]} />}
                title={`${r.principal} — ${r.purposes.map((p) => purposeName(notices, r, p)).join(', ')}`}
                onOpen={() => setOpenId(r.id)}
                current={openId === r.id}
                meta={
                  <>
                    {session.some((s) => s.id === r.id) && <span className="mr-1.5 font-medium text-[var(--ds-accent-hover)]">New ·</span>}
                    {r.notice} v{r.version} · {LANG_ENGLISH_NAME[r.lang]} · {r.channel}
                  </>
                }
                due={<When date={r.at} kind="event" />}
              />
            ))}
            {t.shown.length === 0 && <li className="px-4 py-10 text-center text-[13px] text-[var(--ds-text-3)]">No records match this view.</li>}
          </WorkList>
          <p className="border-t border-[var(--ds-border)] px-4 py-2.5 text-[12px] text-[var(--ds-text-3)] sm:px-5">
            The latest {ledger.length} of {sum.records.toLocaleString('en-IN')} records. The ones before are sealed under a hash the oldest listed record chains back to.
          </p>
        </div>
      </Panel>

      <Panel flush title="Withdrawal does something" sub="Erasure once consent is withdrawn or the purpose is served (s.8(7)) — one task per system in the register">
        <div data-tour="consent-work">
          <WorkList idWidth="4.5rem">
            {work.map((ts) => {
              const src = ts[0].source;
              const left = ts.filter(isOpen).length;
              return (
                <WorkRow
                  key={src.ref}
                  id={src.ref}
                  status={<StatusIcon status={workStatus(ts)} label={left ? `${left} open` : 'All attested'} />}
                  title={src.label}
                  href={demoPath(org, 'tasks')}
                  meta={ts.map((x) => x.system).join(', ')}
                  due={<span className={left ? 'text-[var(--ds-text)]' : 'text-[var(--ds-text-3)]'}>{left ? `${left} of ${ts.length} open` : 'all attested'}</span>}
                  owner={personFor(d.owners, ts[0].owner)}
                />
              );
            })}
            {work.length === 0 && <li className="px-4 py-8 text-center text-[13px] text-[var(--ds-text-3)]">No withdrawals or expired clocks waiting on work.</li>}
          </WorkList>
        </div>
      </Panel>

      <PresenterOnly>
        <DemoNote>
          Most tools stop at recording the withdrawal. Here the affected systems come from the register, so a withdrawal
          becomes one task per system with an owner and a date, attested when done. The ledger&rsquo;s hashes are a
          fast stand-in computed in the browser; the live ledger uses SHA-256 on the server.
        </DemoNote>
      </PresenterOnly>

      <RecordSheet org={org} record={open} ledger={ledger} notices={notices} tasks={consentWork} anchor={c.anchor} onClose={() => setOpenId(null)} />
    </div>
  );
}

function RecordSheet({
  org, record: r, ledger, notices, tasks, anchor, onClose,
}: {
  org: string; record: ConsentRecord | null; ledger: ConsentRecord[]; notices: Notice[]; tasks: FulfilmentTask[]; anchor: string; onClose: () => void;
}) {
  const d = clientData(org);
  const orgName = getOrg(org).name;
  const before = r ? ledger[ledger.indexOf(r) + 1] : undefined;
  const notice = r ? notices.find((n) => n.id === r.notice) : undefined;
  const version = notice?.versions.find((v) => v.v === r?.version);
  const raised = r?.raised ? tasks.filter((t) => t.source.ref === r.raised) : [];
  const history = r ? ledger.filter((x) => x.contact === r.contact) : [];
  const linkOk = r ? r.prev === (before?.hash ?? anchor) : false;

  return (
    <Sheet
      open={!!r}
      onClose={onClose}
      meta={r && (
        <>
          <span className="ds-id">{r.id}</span>
          <span aria-hidden>·</span>
          <span>{orgName}</span>
          <span aria-hidden>·</span>
          <span>Consent ledger</span>
        </>
      )}
      title={r && `${r.principal} — ${r.action === 'Granted' ? 'consent given' : r.action === 'Withdrawn' ? 'consent withdrawn' : 'retention clock expired'}`}
      actions={r && (
        <>
          <StatusButton icon={<StatusIcon status={ACTION_STATUS[r.action]} label={ACTION_LABEL[r.action]} />} label={ACTION_LABEL[r.action]} />
          {notice && <Button as="link" href={demoPath(org, 'consent', 'notices', notice.id)}>Notice {notice.id} v{r.version}</Button>}
        </>
      )}
    >
      {r && (
        <>
          <SheetDetails>
            <SheetField label="Data principal">{r.principal} <span className="text-[var(--ds-text-3)]">· {r.type.toLowerCase()}</span></SheetField>
            <SheetField label="Known by">{r.contact}</SheetField>
            <SheetField label="Notice">{notice ? `${notice.title}, v${r.version}` : r.notice}</SheetField>
            <SheetField label="Language">{LANG_NAME[r.lang]} <span className="text-[var(--ds-text-3)]">· {LANG_ENGLISH_NAME[r.lang]}</span></SheetField>
            <SheetField label="Channel">{r.channel}</SheetField>
            <SheetField label="Recorded">{r.at}</SheetField>
            <SheetField label="IP address">{r.ip ?? <span className="text-[var(--ds-text-3)]">— written by the platform</span>}</SheetField>
            <SheetField label="Device">{r.agent ?? <span className="text-[var(--ds-text-3)]">—</span>}</SheetField>
          </SheetDetails>

          <SheetSection title={r.action === 'Granted' ? 'Consented to' : r.action === 'Withdrawn' ? 'Withdrawn from' : 'Ran out'} count={r.purposes.length}>
            <SheetList>
              {r.purposes.map((id) => {
                const p = purposeOf(notices, r.notice, r.version, id);
                const ends = r.action === 'Granted' && p?.clock ? clockEnds(r.at, p.clock) : null;
                return (
                  <SheetListItem key={id} id={p?.activity ?? undefined} right={ends ? `until ${ends}` : r.action === 'Granted' ? 'until withdrawn' : undefined}>
                    {p ? purposeText(p) : id}
                  </SheetListItem>
                );
              })}
            </SheetList>
          </SheetSection>

          {r.guardian && (
            <SheetSection title="Guardian attestation (s.9)">
              <div className="ds-bar ds-bar-warn space-y-1 text-[13px] leading-relaxed text-[var(--ds-text-2)]">
                <p>
                  {r.principal} attested to being the parent or lawful guardian of {r.guardian.minors.length} dependant
                  {r.guardian.minors.length === 1 ? '' : 's'} under 18: {r.guardian.minors.join('; ')}.
                </p>
                <p className="text-[12px] text-[var(--ds-text-3)]">Attested, not verified — verifiable parental consent is outside this release.</p>
              </div>
            </SheetSection>
          )}

          {r.raised && (
            <SheetSection
              title="Erasure raised"
              count={raised.length}
              right={<Link href={demoPath(org, 'tasks')} className="text-[12px] text-[var(--ds-text-2)] hover:text-[var(--ds-accent-hover)]">Open in Tasks →</Link>}
            >
              <SheetList empty="No tasks on this list — closed before the current view.">
                {raised.map((t) => (
                  <SheetListItem key={t.id} icon={<StatusIcon status={TASK_STATUS[t.status]} label={TASK_LABEL[t.status]} />} id={t.id} right={personFor(d.owners, t.owner).name}>
                    {t.system} — {t.action}
                  </SheetListItem>
                ))}
              </SheetList>
            </SheetSection>
          )}

          <div data-tour="record-evidence">
          <SheetDetails title="Evidence">
            <SheetField label="Notice text">
              {version?.hash ? <span className="ds-figure" title={version.hash}>{shortHash(version.hash)}</span> : '—'}
              <span className="block text-[12px] text-[var(--ds-text-3)]">the exact version and language shown</span>
            </SheetField>
            <SheetField label="This record"><span className="ds-figure" title={r.hash}>{shortHash(r.hash)}</span></SheetField>
            <SheetField label="Chains to">
              <span className="ds-figure" title={r.prev}>{shortHash(r.prev)}</span>
              <span className="block text-[12px] text-[var(--ds-text-3)]">{before ? `the hash of ${before.id}` : 'the sealed records before this list'}</span>
            </SheetField>
            <SheetField label="Link">
              {linkOk ? <Tag tone="ok">Holds</Tag> : <Tag tone="alert">Broken</Tag>}
            </SheetField>
          </SheetDetails>
          </div>

          <SheetActivity>
            <SheetTab label="History">
              <AuditTimeline
                entries={history.map((x) => ({
                  at: x.at, who: x.channel, ref: x.id,
                  what: `${ACTION_LABEL[x.action]} — ${x.purposes.map((p) => purposeName(notices, x, p)).join(', ')} · ${x.id}`,
                }))}
                empty="No other records for this person."
              />
            </SheetTab>
            <SheetTab label="Comments"><Discussion org={org} refId={r.id} /></SheetTab>
          </SheetActivity>
        </>
      )}
    </Sheet>
  );
}
