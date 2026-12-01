'use client';

import Link from 'next/link';
import { useState } from 'react';
import { clientData, getOrg, noticeText } from '@/modules/app/dpdp/mock/clients';
import { LANG_NAME, published, shortHash } from '@/modules/app/dpdp/consent';
import { appendConsent } from '@/modules/app/dpdp/consentLedger';
import { applyEdits } from '@/modules/app/dpdp/flowGraph';
import { translator } from '@/modules/app/dpdp/i18n';
import { useRegisterEdits } from '@/modules/app/dpdp/registerEdits';
import { demoPath } from '@/modules/app/dpdp/routes';
import { formatIstShort } from '@/modules/app/dpdp/time';
import type { ConsentRecord } from '@/modules/app/dpdp/types';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import NoticeView, { purposeIn } from './NoticeView';
import LanguagePicker, { requestMeta, usePublicLang } from './PublicLanguage';

/**
 * The candidate's side of consent: the hosted page the careers site links to
 * before the application form. The notice in the applicant's language, each
 * purpose a separate box the applicant ticks (none pre-ticked), and a receipt
 * with the record's reference — the record itself lands in the client's
 * ledger, pinned to this notice version and language, chained to the one
 * before it.
 */

const input =
  'h-10 w-full rounded-md border border-[var(--ds-border-strong)] bg-white px-3 text-[14px] outline-none transition-[border-color,box-shadow] placeholder:text-[var(--ds-text-3)] focus:border-[var(--ds-accent)] focus:shadow-[0_0_0_3px_var(--ds-accent-weak)]';

/** The applicant the tour fills in. */
const SAMPLE = { name: 'Aarav Kulkarni', email: 'aarav.kulkarni@example.com', mobile: '+91 98220 41736' };

export default function CandidateConsent({ org }: { org: string }) {
  const d = clientData(org);
  const orgName = getOrg(org).name;
  const { notices } = applyEdits(d, useRegisterEdits(org));
  const notice = notices.find((n) => n.audience === 'Candidates')!;
  const version = published(notice)!;
  const [lang, setLang] = usePublicLang(version.languages.map((l) => l.lang));
  const { t } = translator(lang, noticeText);
  const purpose = purposeIn(lang);

  const [ticked, setTicked] = useState<string[]>([]);
  const [who, setWho] = useState({ name: '', email: '', mobile: '' });
  const [done, setDone] = useState<ConsentRecord | null>(null);

  const requiredOk = version.purposes.filter((p) => p.required).every((p) => ticked.includes(p.id));
  const ready = requiredOk && who.name.trim().length > 1 && /\S+@\S+\.\S+/.test(who.email);
  const toggle = (id: string) => setTicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));

  const submit = () => {
    if (!ready || done) return;
    const record = appendConsent(org, {
      at: formatIstShort(new Date()),
      principal: who.name.trim(),
      contact: who.email.trim().toLowerCase(),
      type: 'Candidate',
      notice: notice.id,
      version: version.v,
      purposes: version.purposes.filter((p) => ticked.includes(p.id)).map((p) => p.id),
      lang,
      action: 'Granted',
      channel: 'Careers page',
      ...requestMeta(),
    });
    setDone(record);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // The tour's "do it for me": a sample applicant who says yes to screening, the talent pool and verification.
  useDemoAction('apply:fill', () => {
    setWho(SAMPLE);
    setTicked(version.purposes.filter((p) => p.id !== 'client-share').map((p) => p.id));
  });
  useDemoAction('apply:submit', submit);

  if (done) {
    const given = version.purposes.filter((p) => done.purposes.includes(p.id));
    return (
      <div className="space-y-6" data-tour="apply-receipt">
        <div className="rounded-xl border border-[var(--ds-border)] bg-white p-6 sm:p-8">
          <p className="ds-meta text-[var(--ds-ok)]">{t('Consent recorded')}</p>
          <h1 className="ds-display mt-2 text-[26px]">{done.principal}</h1>
          <dl className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              [t('Reference'), done.id],
              [t('Recorded'), `${done.at} IST`],
              [t('Notice'), `${notice.id} v${done.version} · ${LANG_NAME[done.lang]}`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="ds-meta text-[var(--ds-text-3)]">{k}</dt>
                <dd className="ds-figure mt-1 text-[14px]">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 border-t border-[var(--ds-border)] pt-5">
            <p className="text-[13px] font-medium">{t('You agreed to')}</p>
            <ul className="mt-2 space-y-1.5">
              {given.map((p) => (
                <li key={p.id} className="flex gap-2 text-[14px] leading-snug">
                  <span aria-hidden className="text-[var(--ds-ok)]">✓</span>
                  {purpose(p)}
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-6 text-[14px] text-[var(--ds-text-2)]">
            {t('You can withdraw any of these at any time, as easily as you gave them.')}{' '}
            <Link href={`${demoPath('p', org, 'withdraw')}?who=${encodeURIComponent(done.id)}`} className="font-medium text-[var(--ds-accent-hover)] underline underline-offset-2">
              {t('Withdraw consent')}
            </Link>
          </p>
          <p className="mt-4 text-[12px] text-[var(--ds-text-3)]">
            Record fingerprint <span className="ds-figure" title={done.hash}>{shortHash(done.hash)}</span> · the application form opens next (not part of this mock)
          </p>
        </div>
        <Link href={demoPath(org, 'consent')} className="ds-meta text-[var(--ds-text-3)] hover:text-[var(--ds-text)]">
          Mock: see it land in the consent ledger →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="ds-meta text-[var(--ds-text-3)]">Careers · {orgName}</p>
          <h1 className="ds-display mt-1 text-[26px]">{t('Before you apply')}</h1>
        </div>
        <LanguagePicker offered={version.languages.map((l) => l.lang)} value={lang} onChange={setLang} />
      </div>

      <NoticeView
        orgName={orgName}
        notice={notice}
        version={version}
        lang={lang}
        choices={{ ticked, onToggle: toggle }}
        links={{ withdraw: demoPath('p', org, 'withdraw'), rights: demoPath('p', org), board: `${demoPath('p', org)}#board` }}
      />

      <section className="rounded-lg border border-[var(--ds-border)] bg-white p-4 sm:p-5" data-tour="apply-details">
        <h2 className="text-[14px] font-semibold">{t('Your details')}</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          {([
            ['name', t('Full name'), 'text'],
            ['email', t('Email address'), 'email'],
            ['mobile', t('Mobile number'), 'tel'],
          ] as const).map(([k, label, type]) => (
            <label key={k} className="block">
              <span className="mb-1.5 block text-[13px] font-medium">{label}</span>
              <input type={type} value={who[k]} onChange={(e) => setWho((w) => ({ ...w, [k]: e.target.value }))} className={input} />
            </label>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ds-border)] pt-4">
          <p className="text-[12px] text-[var(--ds-text-3)]">{t('You can withdraw any of these at any time, as easily as you gave them.')}</p>
          <button
            type="button"
            disabled={!ready}
            onClick={submit}
            data-tour="apply-submit"
            className="min-h-10 rounded-md py-2 bg-[var(--ds-accent)] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)] disabled:cursor-not-allowed disabled:bg-[var(--ds-subtle-2)] disabled:text-[var(--ds-text-3)]"
          >
            {t('Give consent and continue')}
          </button>
        </div>
      </section>
    </div>
  );
}
