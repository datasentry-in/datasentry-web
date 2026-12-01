'use client';

import Link from 'next/link';
import { useState } from 'react';
import { clientData, getOrg, noticeText } from '@/modules/app/dpdp/mock/clients';
import { LANG_NAME, published } from '@/modules/app/dpdp/consent';
import { appendConsent } from '@/modules/app/dpdp/consentLedger';
import { applyEdits } from '@/modules/app/dpdp/flowGraph';
import { translator } from '@/modules/app/dpdp/i18n';
import { useRegisterEdits } from '@/modules/app/dpdp/registerEdits';
import { demoPath } from '@/modules/app/dpdp/routes';
import { formatDate, formatIstShort } from '@/modules/app/dpdp/time';
import type { ConsentRecord } from '@/modules/app/dpdp/types';
import NoticeView, { purposeIn } from './NoticeView';
import LanguagePicker, { requestMeta, usePublicLang } from './PublicLanguage';

/**
 * The employee's side: the few programmes that need consent rather than the
 * employment exemption (s.7(i)) — dependants in the group policy, wellness,
 * photographs, voluntary diversity data — each a separate choice, renewed
 * each year. Enrolling a dependant under 18 asks the employee to attest to
 * being their parent or lawful guardian (s.9); that is recorded as an
 * attestation, not as verified consent.
 */

const input =
  'h-9 w-full rounded-md border border-[var(--ds-border-strong)] bg-white px-2.5 text-[14px] outline-none focus:border-[var(--ds-accent)] focus:shadow-[0_0_0_3px_var(--ds-accent-weak)]';

type Dependant = { name: string; relationship: 'Spouse' | 'Child' | 'Parent'; age: string };

export default function EmployeeConsent({ org }: { org: string }) {
  const d = clientData(org);
  const orgName = getOrg(org).name;
  const { notices } = applyEdits(d, useRegisterEdits(org));
  const notice = notices.find((n) => n.audience === 'Employees');
  const version = notice && published(notice);
  const [lang, setLang] = usePublicLang(version?.languages.map((l) => l.lang) ?? ['en']);
  const { t } = translator(lang, noticeText);
  const purpose = purposeIn(lang);

  const [ticked, setTicked] = useState<string[]>([]);
  const [who, setWho] = useState({ name: '', id: '', email: '' });
  const [deps, setDeps] = useState<Dependant[]>([{ name: '', relationship: 'Child', age: '' }]);
  const [guardian, setGuardian] = useState(false);
  const [done, setDone] = useState<(ConsentRecord & { renewBy: string }) | null>(null);

  if (!notice || !version) return <p className="text-[14px] text-[var(--ds-text-2)]">{orgName} has not published an employee notice yet.</p>;

  const enrolling = ticked.includes('dependants');
  const named = deps.filter((x) => x.name.trim());
  const minors = enrolling ? named.filter((x) => Number(x.age) < 18 && x.age !== '') : [];
  const ready = ticked.length > 0 && who.name.trim() && who.id.trim() && (!enrolling || named.length > 0) && (!minors.length || guardian);
  const toggle = (id: string) => setTicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));

  const submit = () => {
    if (!ready) return;
    const renew = new Date();
    renew.setFullYear(renew.getFullYear() + 1);
    setDone({
      renewBy: formatDate(renew),
      ...appendConsent(org, {
        at: formatIstShort(new Date()), principal: who.name.trim(), contact: who.id.trim().toUpperCase(), type: 'Employee',
        notice: notice.id, version: version.v, purposes: version.purposes.filter((p) => ticked.includes(p.id)).map((p) => p.id),
        lang, action: 'Granted', channel: 'Employee self-service', ...requestMeta(),
        ...(minors.length ? { guardian: { minors: minors.map((m) => `${m.name.trim()}, ${m.age}`), attested: true } } : {}),
      }),
    });
  };

  if (done) {
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-[var(--ds-border)] bg-white p-6 sm:p-8">
          <p className="ds-meta text-[var(--ds-ok)]">{t('Consent recorded')}</p>
          <h1 className="ds-display mt-2 text-[26px]">{done.principal}</h1>
          <dl className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              [t('Reference'), done.id],
              [t('Notice'), `${notice.id} v${done.version} · ${LANG_NAME[done.lang]}`],
              ['', t('Renew by {date}', { date: done.renewBy })],
            ].map(([k, v]) => (
              <div key={v}>
                <dt className="ds-meta text-[var(--ds-text-3)]">{k || ' '}</dt>
                <dd className="ds-figure mt-1 text-[14px]">{v}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-6 space-y-1.5 border-t border-[var(--ds-border)] pt-5">
            {version.purposes.filter((p) => done.purposes.includes(p.id)).map((p) => (
              <li key={p.id} className="flex gap-2 text-[14px] leading-snug"><span aria-hidden className="text-[var(--ds-ok)]">✓</span>{purpose(p)}</li>
            ))}
          </ul>
          <p className="mt-6 text-[14px] text-[var(--ds-text-2)]">
            {t('You can withdraw any of these at any time, as easily as you gave them.')}{' '}
            <Link href={`${demoPath('p', org, 'withdraw')}?who=${encodeURIComponent(done.contact)}`} className="font-medium text-[var(--ds-accent-hover)] underline underline-offset-2">{t('Withdraw consent')}</Link>
          </p>
        </div>
        <Link href={demoPath(org, 'consent')} className="ds-meta text-[var(--ds-text-3)] hover:text-[var(--ds-text)]">Mock: see it in the consent ledger →</Link>
      </div>
    );
  }

  const dependants = (
    <div className="space-y-2 rounded-md border border-[var(--ds-border)] p-3">
      <p className="text-[13px] font-medium">{t('Your dependants')}</p>
      {deps.map((x, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_5rem]">
          <input aria-label={t('Name')} placeholder={t('Name')} value={x.name} onChange={(e) => setDeps((ds) => ds.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} className={input} />
          <select aria-label={t('Relationship')} value={x.relationship} onChange={(e) => setDeps((ds) => ds.map((y, j) => (j === i ? { ...y, relationship: e.target.value as Dependant['relationship'] } : y)))} className={input}>
            {(['Spouse', 'Child', 'Parent'] as const).map((r) => <option key={r} value={r}>{t(r)}</option>)}
          </select>
          <input aria-label={t('Age')} placeholder={t('Age')} inputMode="numeric" value={x.age} onChange={(e) => setDeps((ds) => ds.map((y, j) => (j === i ? { ...y, age: e.target.value.replace(/\D/g, '') } : y)))} className={input} />
        </div>
      ))}
      <button type="button" onClick={() => setDeps((ds) => [...ds, { name: '', relationship: 'Child', age: '' }])} className="text-[13px] font-medium text-[var(--ds-accent-hover)] hover:underline">
        + {t('Add a dependant')}
      </button>
      {minors.length > 0 && (
        <label className="flex items-start gap-2.5 rounded-md bg-[var(--ds-subtle)] px-2.5 py-2">
          <input type="checkbox" checked={guardian} onChange={(e) => setGuardian(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--ds-accent)]" />
          <span className="text-[13px] leading-snug">{t('I am the parent or lawful guardian of the dependants under 18 listed above.')}</span>
        </label>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="ds-meta text-[var(--ds-text-3)]">Employee self-service · {orgName}</p>
          <h1 className="ds-display mt-1 text-[26px]">{t('Your optional programmes')}</h1>
        </div>
        <LanguagePicker offered={version.languages.map((l) => l.lang)} value={lang} onChange={setLang} />
      </div>

      <section className="grid gap-4 rounded-lg border border-[var(--ds-border)] bg-white p-4 sm:grid-cols-3 sm:p-5">
        {([['name', t('Full name')], ['id', t('Employee ID')], ['email', t('Work email')]] as const).map(([k, label]) => (
          <label key={k} className="block">
            <span className="mb-1.5 block text-[13px] font-medium">{label}</span>
            <input value={who[k]} onChange={(e) => setWho((w) => ({ ...w, [k]: e.target.value }))} className={input} />
          </label>
        ))}
      </section>

      <NoticeView
        orgName={orgName}
        notice={notice}
        version={version}
        lang={lang}
        choices={{ ticked, onToggle: toggle }}
        after={{ dependants }}
        links={{ withdraw: demoPath('p', org, 'withdraw'), rights: demoPath('p', org), board: `${demoPath('p', org)}#board` }}
      />

      <div className="flex justify-end">
        <button
          type="button"
          disabled={!ready}
          onClick={submit}
          className="min-h-10 rounded-md py-2 bg-[var(--ds-accent)] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)] disabled:cursor-not-allowed disabled:bg-[var(--ds-subtle-2)] disabled:text-[var(--ds-text-3)]"
        >
          {t('Save my choices')}
        </button>
      </div>
      {!enrolling ? null : minors.length > 0 && !guardian && (
        <p className="text-right text-[12px] text-[var(--ds-text-3)]">Dependants under 18 need your attestation as their parent or guardian (s.9).</p>
      )}
    </div>
  );
}
