'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { clientData, currentUser, getOrg, personFor } from '@/modules/app/dpdp/mock/clients';
import {
  LANG_ENGLISH_NAME, LANG_NAME, coveredActivities, draftOf, noticeHash, published, shortHash,
} from '@/modules/app/dpdp/consent';
import { useLedger } from '@/modules/app/dpdp/consentLedger';
import { applyEdits, evaluate } from '@/modules/app/dpdp/flowGraph';
import { editNotice, useRegisterEdits } from '@/modules/app/dpdp/registerEdits';
import { demoPath } from '@/modules/app/dpdp/routes';
import { formatIstShort } from '@/modules/app/dpdp/time';
import type { Activity, Lang, Notice, NoticeItem, NoticePurpose, NoticeVersion } from '@/modules/app/dpdp/types';
import Dialog from '@/modules/app/ui/Dialog';
import Timeline from '@/modules/app/ui/Timeline';
import { useToast } from '@/modules/app/ui/Toast';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import { Button, Callout, Person, Tag } from '@/modules/app/ui/ui';
import Discussion from './Discussion';
import NoticeView, { pendingLines } from './NoticeView';
import When from './When';

/**
 * A notice as a document: its properties, every version (a published version
 * never changes; a new one supersedes it), a preview in each language exactly
 * as principals read it, and the draft edited in place — purposes recorded
 * against RoPA activities, items with their purposes. Publishing pins every
 * consent given from then on to the new version, and the rule engine re-reads
 * which activities a notice now covers.
 */

const field = 'h-8 w-full rounded-md border border-[var(--ds-border-strong)] bg-white px-2 text-[13px] outline-none focus:border-[var(--ds-accent)]';

function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] items-baseline gap-3 py-1.5 text-[14px]">
      <dt className="text-[var(--ds-text-3)]">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** The public page where principals meet this notice. */
const publicPage = (org: string, n: Notice) =>
  n.audience === 'Candidates' ? demoPath('p', org, 'apply') : n.audience === 'Employees' ? demoPath('p', org, 'staff') : null;

/** A purpose for an activity, drawn from the register: its purpose in the principal's words, its systems' owner. */
function purposeFor(a: Activity, owner: string): NoticePurpose {
  const what = a.purpose.charAt(0).toLowerCase() + a.purpose.slice(1);
  return {
    id: a.id.toLowerCase(), label: `Use my details to ${what}`, short: a.name, activity: a.id,
    erase: `${a.name.toLowerCase()} record`, owner, required: false,
  };
}

export default function NoticeEditor({ org, id }: { org: string; id: string }) {
  const d = clientData(org);
  const orgName = getOrg(org).name;
  const toast = useToast();
  const edits = useRegisterEdits(org);
  const { notices, activities } = applyEdits(d, edits);
  const notice = notices.find((n) => n.id === id)!;
  const ledger = useLedger(org);
  const params = useSearchParams();
  const addFor = activities.find((a) => a.id === params.get('add')) ?? null;

  const pub = published(notice);
  const draft = draftOf(notice);
  const [shownV, setShownV] = useState<number | null>(null);
  const [lang, setLang] = useState<Lang>('en');
  const [confirm, setConfirm] = useState(false);
  const shown = notice.versions.find((v) => v.v === shownV) ?? draft ?? pub ?? notice.versions[0];
  const editable = shown.status === 'Draft';
  const languages = shown.languages.map((l) => l.lang);
  const previewLang = languages.includes(lang) ? lang : 'en';
  const underPub = pub ? ledger.filter((r) => r.notice === id && r.version === pub.v).length : 0;
  const covers = [...new Set((pub ?? shown).purposes.map((p) => p.activity).filter((x): x is string => !!x))];
  const pageHref = publicPage(org, notice);
  const pending = shown.languages.filter((l) => l.lang !== 'en').map((l) => ({ lang: l.lang, lines: pendingLines(notice, shown, l.lang) })).filter((x) => x.lines.length);
  const alreadyCovers = addFor ? (draft ?? pub)?.purposes.some((p) => p.activity === addFor.id) : false;

  const write = (versions: NoticeVersion[]) => editNotice(org, id, versions);
  const updateDraft = (patch: Partial<NoticeVersion>) => write(notice.versions.map((v) => (v.status === 'Draft' ? { ...v, ...patch } : v)));

  /** A new draft from the published version, optionally with a purpose (and its items) for an activity. */
  const startDraft = (withActivity?: Activity) => {
    const base = pub ?? notice.versions[0];
    const owner = withActivity ? (d.gaps.find((g) => g.activity.startsWith(withActivity.id))?.owner ?? notice.owner) : notice.owner;
    const items: NoticeItem[] = withActivity
      ? [...new Set(d.transfers.filter((t) => t.activity === withActivity.id).flatMap((t) => t.categories))].map((item) => ({ item, purpose: withActivity.purpose }))
      : [];
    const next: NoticeVersion = {
      ...base, v: Math.max(...notice.versions.map((v) => v.v)) + 1, status: 'Draft', at: formatIstShort(new Date()), by: currentUser.name,
      approver: undefined, hash: undefined,
      note: withActivity ? `${withActivity.name} (${withActivity.id}) added as a separate choice` : '',
      items: [...base.items, ...items],
      purposes: withActivity ? [...base.purposes, purposeFor(withActivity, owner)] : base.purposes,
    };
    if (draft) {
      updateDraft({ purposes: next.purposes, items: next.items, note: next.note || draft.note });
    } else {
      write([next, ...notice.versions]);
    }
    setShownV(null);
    toast(
      withActivity ? `Purpose for ${withActivity.id} added to v${draft?.v ?? next.v}` : `v${next.v} started`,
      withActivity ? `Items drawn from the register's transfers for ${withActivity.id}. Publish to put it in front of principals.` : 'A copy of the published version — edit it, then publish.',
    );
  };

  const publish = () => {
    if (!draft) return;
    const before = coveredActivities(notices);
    const at = formatIstShort(new Date());
    const approver = personFor(d.owners, notice.owner).name;
    const versions = notice.versions.map((v): NoticeVersion =>
      v.status === 'Draft' ? { ...v, status: 'Published', at, approver, hash: noticeHash(notice, v) }
        : v.status === 'Published' ? { ...v, status: 'Superseded' } : v);
    const beforeFindings = evaluate(d, edits).raised.map((g) => g.id);
    write(versions);
    setConfirm(false);
    setShownV(null);
    const nowCovered = coveredActivities(notices.map((n) => (n.id === id ? { ...n, versions } : n)));
    const gained = [...nowCovered].filter((a) => !before.has(a));
    const cleared = gained.map((a) => beforeFindings.find((g) => g === `New · ${a}`)).filter(Boolean);
    toast(
      `${notice.id} v${draft.v} published`,
      cleared.length
        ? `${cleared.join(', ')} clears — ${gained.join(', ')} now ${gained.length === 1 ? 'has' : 'have'} a published notice. Consents from now are pinned to v${draft.v}.`
        : `Signed off by ${approver} (simulated). Consents from now are pinned to v${draft.v}; those given under v${pub?.v ?? '—'} stay on it.`,
    );
  };

  // The tour drafts the missing purpose, previews it in another language and publishes.
  useDemoAction('notice:add', () => addFor && !alreadyCovers && startDraft(addFor));
  useDemoAction('notice:lang', (l) => setLang((l as Lang) ?? 'en'));
  useDemoAction('notice:publish', publish);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={demoPath(org, 'consent')} className="text-[13px] font-medium text-[var(--ds-text-2)] hover:text-[var(--ds-text)]">
          ← Notice &amp; consent
        </Link>
        <div className="flex flex-wrap items-center gap-2" data-tour="notice-actions">
          {pageHref && <Button as="link" href={pageHref}>Open the public page ↗</Button>}
          {draft ? (
            <Button variant="primary" onClick={() => setConfirm(true)}>Publish v{draft.v}</Button>
          ) : (
            <Button variant="primary" onClick={() => startDraft()}>Start v{Math.max(...notice.versions.map((v) => v.v)) + 1}</Button>
          )}
        </div>
      </div>

      {addFor && !alreadyCovers && (
        <Callout
          tone="danger"
          title={`Add ${addFor.id} ${addFor.name} to this notice`}
          action={
            <span data-tour="notice-add-purpose">
              <Button variant="primary" onClick={() => startDraft(addFor)}>
                {draft ? `Add it to the v${draft.v} draft` : `Start v${Math.max(...notice.versions.map((v) => v.v)) + 1} with it`}
              </Button>
            </span>
          }
        >
          {addFor.id} relies on consent, but no published notice asks for it. This adds a separate choice recorded against {addFor.id},
          with the items the register says it sends.
        </Callout>
      )}

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <article className="min-w-0 max-w-[52rem]">
          <p className="ds-id text-[12px] text-[var(--ds-text-3)]">{notice.id}</p>
          <h1 className="ds-display mt-1 text-[30px] text-[var(--ds-text)]">{notice.title}</h1>

          <dl className="mt-4 border-y border-[var(--ds-border)] py-2">
            <Prop label="Status">
              <span className="flex flex-wrap items-center gap-2">
                {pub && <Tag tone="ok">v{pub.v} published</Tag>}
                {draft && <Tag tone="watch">v{draft.v} in draft</Tag>}
              </span>
            </Prop>
            <Prop label="For">{notice.audience} <span className="text-[var(--ds-text-2)]">· {notice.channel}</span></Prop>
            <Prop label="Owner"><Person {...personFor(d.owners, notice.owner)} compact /></Prop>
            <Prop label="Covers">
              {covers.length ? covers.map((a, i) => (
                <span key={a}>{i > 0 && ', '}<Link href={demoPath(org, 'ropa')} className="ds-id text-[13px] hover:text-[var(--ds-accent-hover)] hover:underline">{a}</Link></span>
              )) : <span className="text-[var(--ds-text-3)]">No RoPA activity</span>}
            </Prop>
            <Prop label="Languages">
              <span className="flex flex-wrap gap-1.5">
                {shown.languages.map((l) => (
                  <span key={l.lang} title={l.reviewed ? 'Checked by a native reader' : 'Machine-drafted — proofreading pending'}>
                    <Tag tone={l.reviewed ? 'plain' : 'watch'}>{LANG_NAME[l.lang]}{l.reviewed ? '' : ' · proofread pending'}</Tag>
                  </span>
                ))}
              </span>
            </Prop>
            {pub && (
              <>
                <Prop label={`Under v${pub.v}`}>{underPub} listed consent{underPub === 1 ? '' : 's'}</Prop>
                <Prop label="Fingerprint"><span className="ds-figure text-[13px]" title={pub.hash}>{pub.hash ? shortHash(pub.hash) : '—'}</span> <span className="text-[12px] text-[var(--ds-text-3)]">pinned into each consent</span></Prop>
              </>
            )}
          </dl>

          {/* Which version, in which language */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Version" className="flex flex-wrap gap-1">
              {notice.versions.map((v) => (
                <button
                  key={v.v}
                  type="button"
                  role="tab"
                  aria-selected={v.v === shown.v}
                  onClick={() => setShownV(v.v)}
                  className={`rounded-md px-2.5 py-1 text-[13px] transition-colors ${v.v === shown.v ? 'bg-[var(--ds-subtle-2)] font-medium' : 'text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)]'}`}
                >
                  v{v.v} <span className="text-[var(--ds-text-3)]">· {v.status.toLowerCase()}</span>
                </button>
              ))}
            </div>
            <div aria-label="Preview language" className="flex flex-wrap gap-1" data-tour="notice-languages">
              {languages.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={l === previewLang}
                  onClick={() => setLang(l)}
                  title={LANG_ENGLISH_NAME[l]}
                  className={`rounded-full border px-2.5 py-0.5 text-[12px] transition-colors ${l === previewLang ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-weak)] font-medium text-[var(--ds-accent-hover)]' : 'border-[var(--ds-border)] text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)]'}`}
                >
                  {LANG_NAME[l]}
                </button>
              ))}
            </div>
          </div>

          {editable && (
            <DraftEditor
              version={shown}
              activities={activities}
              owners={Object.keys(d.owners)}
              onChange={updateDraft}
            />
          )}

          {pending.length > 0 && (
            <Callout tone="warn" className="mt-4" title="Lines still to translate">
              {pending.map((p) => `${LANG_ENGLISH_NAME[p.lang]}: ${p.lines.length}`).join(' · ')} — they show in English, marked
              with a dotted underline, until a native reader adds them.
            </Callout>
          )}

          <div className="mt-4" data-tour="notice-preview">
            <NoticeView
              orgName={orgName}
              notice={notice}
              version={shown}
              lang={previewLang}
              markPending
              links={{ withdraw: demoPath('p', org, 'withdraw'), rights: demoPath('p', org), board: `${demoPath('p', org)}#board` }}
            />
          </div>
        </article>

        <aside className="min-w-0 space-y-8 xl:border-l xl:border-[var(--ds-border)] xl:pl-8">
          <section>
            <h2 className="mb-3 text-[15px] font-semibold">Versions</h2>
            <Timeline
              empty="No versions yet."
              items={notice.versions.map((v) => ({
                key: `v${v.v}`,
                title: <span className="font-medium">v{v.v} <span className="font-normal text-[var(--ds-text-3)]">· {v.status.toLowerCase()}</span></span>,
                body: <p className="text-[13px] text-[var(--ds-text-2)]">{v.note || 'No note yet.'}</p>,
                meta: `${v.by}${v.approver ? `, signed off by ${v.approver}` : ''} · ${v.at}`,
              }))}
            />
          </section>
          <section>
            <h2 className="mb-3 text-[15px] font-semibold">Comments</h2>
            <Discussion org={org} refId={notice.id} />
          </section>
        </aside>
      </div>

      <Dialog open={confirm} onClose={() => setConfirm(false)} label={`Publish v${draft?.v}`}>
        {draft && (
          <div className="space-y-4 p-5">
            <h2 className="text-[17px] font-semibold">Publish v{draft.v} of {notice.title}?</h2>
            <ul className="space-y-2 text-[14px] leading-relaxed text-[var(--ds-text-2)]">
              <li>· {personFor(d.owners, notice.owner).name} signs it off — simulated in this mock.</li>
              <li>· Every consent given from now is pinned to v{draft.v}. Those given under v{pub?.v ?? '—'} stay on it.</li>
              <li>· A published version can&rsquo;t be edited. A change means a new version.</li>
              {pending.length > 0 && <li>· {pending.map((p) => LANG_ENGLISH_NAME[p.lang]).join(' and ')} readers see {Math.max(...pending.map((p) => p.lines.length))} line{Math.max(...pending.map((p) => p.lines.length)) === 1 ? '' : 's'} in English until translated.</li>}
            </ul>
            <div className="flex justify-end gap-2 border-t border-[var(--ds-border)] pt-4">
              <Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
              <span data-tour="notice-publish-confirm">
                <Button variant="primary" onClick={publish}>Publish v{draft.v}</Button>
              </span>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

/** The draft's purposes and items, edited in place; every change is saved to the draft. */
function DraftEditor({
  version, activities, owners, onChange,
}: { version: NoticeVersion; activities: Activity[]; owners: string[]; onChange: (patch: Partial<NoticeVersion>) => void }) {
  const setPurpose = (i: number, patch: Partial<NoticePurpose>) => onChange({ purposes: version.purposes.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const setItem = (i: number, patch: Partial<NoticeItem>) => onChange({ items: version.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <section className="mt-5 space-y-5 rounded-lg border border-[var(--ds-border)] p-4" aria-label={`Edit draft v${version.v}`}>
      <label className="block">
        <span className="mb-1 block text-[12px] font-medium">What changed in v{version.v}</span>
        <input value={version.note} onChange={(e) => onChange({ note: e.target.value })} className={field} placeholder="e.g. Talent pool extended for campus hires" />
      </label>

      <div>
        <p className="mb-2 text-[12px] font-medium">Choices — each recorded against a RoPA activity</p>
        <ul className="space-y-2">
          {version.purposes.map((p, i) => (
            <li key={p.id} className="grid gap-2 rounded-md bg-[var(--ds-subtle)] p-2.5 sm:grid-cols-[minmax(0,1fr)_10rem_6.5rem_auto]">
              <input value={p.label} onChange={(e) => setPurpose(i, { label: e.target.value })} aria-label="Choice as the principal reads it" className={field} />
              <select value={p.activity ?? ''} onChange={(e) => setPurpose(i, { activity: e.target.value || null })} aria-label="RoPA activity" className={field}>
                <option value="">No activity</option>
                {activities.map((a) => <option key={a.id} value={a.id}>{a.id} {a.name}</option>)}
              </select>
              <input value={p.clock ?? ''} onChange={(e) => setPurpose(i, { clock: e.target.value || undefined })} aria-label="Lasts for" placeholder="until withdrawn" className={field} />
              <span className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-[12px] text-[var(--ds-text-2)]">
                  <input type="checkbox" checked={p.required} onChange={(e) => setPurpose(i, { required: e.target.checked })} className="h-3.5 w-3.5 accent-[var(--ds-accent)]" />
                  Required
                </label>
                <button type="button" onClick={() => onChange({ purposes: version.purposes.filter((_, j) => j !== i) })} className="rounded px-1.5 text-[12px] text-[var(--ds-text-3)] hover:bg-[var(--ds-subtle-2)] hover:text-[var(--ds-danger)]" aria-label={`Remove ${p.short}`}>
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => onChange({ purposes: [...version.purposes, { id: `p${Date.now().toString(36)}`, label: '', short: 'New choice', activity: null, erase: 'record', owner: owners[0], required: false }] })}
          className="mt-2 text-[13px] font-medium text-[var(--ds-accent-hover)] hover:underline"
        >
          + Add a choice
        </button>
      </div>

      <details>
        <summary className="cursor-pointer text-[12px] font-medium">Items and their purposes ({version.items.length})</summary>
        <ul className="mt-2 space-y-1.5">
          {version.items.map((x, i) => (
            <li key={i} className="grid gap-2 sm:grid-cols-[14rem_minmax(0,1fr)_auto]">
              <input value={x.item} onChange={(e) => setItem(i, { item: e.target.value })} aria-label="Item" className={field} />
              <input value={x.purpose} onChange={(e) => setItem(i, { purpose: e.target.value })} aria-label="Why it is needed" className={field} />
              <button type="button" onClick={() => onChange({ items: version.items.filter((_, j) => j !== i) })} className="rounded px-1.5 text-[12px] text-[var(--ds-text-3)] hover:text-[var(--ds-danger)]">Remove</button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onChange({ items: [...version.items, { item: '', purpose: '' }] })} className="mt-2 text-[13px] font-medium text-[var(--ds-accent-hover)] hover:underline">
          + Add an item
        </button>
      </details>
      <p className="text-[12px] text-[var(--ds-text-3)]">Saved to the draft as you type · drafted <When date={version.at} kind="event" /> by {version.by}</p>
    </section>
  );
}
