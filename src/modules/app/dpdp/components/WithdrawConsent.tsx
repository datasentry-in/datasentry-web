'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { clientData, noticeText } from '@/modules/app/dpdp/mock/clients';
import { erasureTasks, standingFor, versionOf, type Standing } from '@/modules/app/dpdp/consent';
import { appendConsent, useLedger } from '@/modules/app/dpdp/consentLedger';
import { applyEdits } from '@/modules/app/dpdp/flowGraph';
import { translator } from '@/modules/app/dpdp/i18n';
import { useRegisterEdits } from '@/modules/app/dpdp/registerEdits';
import { demoPath } from '@/modules/app/dpdp/routes';
import { formatIstShort } from '@/modules/app/dpdp/time';
import type { ConsentRecord, Lang } from '@/modules/app/dpdp/types';
import { useDemoAction } from '@/modules/app/ui/demoActions';
import { purposeIn } from './NoticeView';
import LanguagePicker, { requestMeta, usePublicLang } from './PublicLanguage';

/**
 * Withdrawal, as easy as giving consent (s.6(4)): find your consents by the
 * email, employee ID or reference you gave, untick what you no longer agree
 * to, done. The withdrawal is a new ledger record — the grant is never edited —
 * and it raises an erasure task in every system the register lists for those
 * purposes, which is what this page tells the person will happen.
 */

const input =
  'h-10 w-full rounded-md border border-[var(--ds-border-strong)] bg-white px-3 text-[14px] outline-none transition-[border-color,box-shadow] placeholder:text-[var(--ds-text-3)] focus:border-[var(--ds-accent)] focus:shadow-[0_0_0_3px_var(--ds-accent-weak)]';

export default function WithdrawConsent({ org }: { org: string }) {
  const d = clientData(org);
  const { notices, activities, parties } = applyEdits(d, useRegisterEdits(org));
  const ledger = useLedger(org);
  const params = useSearchParams();
  const offered = [...new Set(notices.flatMap((n) => n.versions.filter((v) => v.status === 'Published').flatMap((v) => v.languages.map((l) => l.lang))))] as Lang[];
  const [lang, setLang] = usePublicLang(offered);
  const { t } = translator(lang, noticeText);
  const purpose = purposeIn(lang);

  const [who, setWho] = useState(params.get('who') ?? '');
  // The lookup asked for — arriving from a receipt's link (`?who=`) asks straight away.
  const [asked, setAsked] = useState<string | null>(params.get('who'));
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [done, setDone] = useState<ConsentRecord[] | null>(null);
  const found: Standing[] | null = asked === null ? null : standingFor(ledger, asked).filter((x) => x.active.length);

  const find = () => {
    setAsked(who);
    setPicked({});
  };
  const toggle = (notice: string, id: string) =>
    setPicked((p) => ({ ...p, [notice]: (p[notice] ?? []).includes(id) ? p[notice].filter((x) => x !== id) : [...(p[notice] ?? []), id] }));
  const any = Object.values(picked).some((x) => x.length);

  const withdraw = () => {
    if (!found || !any || done) return;
    const meta = requestMeta();
    const records = found
      .filter((s) => picked[s.notice]?.length)
      .map((s) =>
        appendConsent(org, {
          at: formatIstShort(new Date()), principal: s.principal, contact: s.contact, type: s.type,
          notice: s.notice, version: s.version, purposes: picked[s.notice], lang, action: 'Withdrawn', channel: 'Privacy centre', ...meta,
        }),
      );
    setDone(records);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // The tour's "do it for me": find the sample applicant and withdraw the talent pool.
  useDemoAction('withdraw:find', () => {
    const q = who || (ledger.find((r) => r.channel === 'Careers page')?.contact ?? '');
    setWho(q);
    setAsked(q);
  });
  useDemoAction('withdraw:pick', () => {
    const s = found?.find((x) => x.active.includes('talent-pool')) ?? found?.[0];
    if (s) setPicked({ [s.notice]: [s.active.includes('talent-pool') ? 'talent-pool' : s.active[0]] });
  });
  useDemoAction('withdraw:submit', withdraw);

  if (done) {
    const recipients = (activity: string) =>
      d.transfers.filter((x) => x.activity === activity).map((x) => parties.find((p) => p.id === x.to)!).filter((p) => p.kind === 'processor').map((p) => p.label);
    const work = done.flatMap((r) => erasureTasks(r, { notices, activities, recipients, owners: d.owners, firstId: 0 }));
    const systems = [...new Set(work.filter((w) => !w.system.endsWith('(processor)')).map((w) => w.system))];
    const processors = [...new Set(work.filter((w) => w.system.endsWith('(processor)')).map((w) => w.system.replace(' (processor)', '')))];
    return (
      <div className="space-y-6" data-tour="withdraw-done">
        <div className="rounded-xl border border-[var(--ds-border)] bg-white p-6 sm:p-8">
          <p className="ds-meta text-[var(--ds-ok)]">{t('Consent withdrawn')}</p>
          <h1 className="ds-display mt-2 text-[26px]">{done[0].principal}</h1>
          <dl className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              [t('Reference'), done.map((r) => r.raised).join(', ')],
              [t('Recorded'), `${done[0].at} IST`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="ds-meta text-[var(--ds-text-3)]">{k}</dt>
                <dd className="ds-figure mt-1 text-[14px]">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-[13px] font-medium">{t('What happens now')}</p>
          <ol className="mt-2 space-y-2">
            {[
              t('We stop using your information for these purposes now.'),
              ...(systems.length ? [t('We erase it from {systems}.', { systems: systems.join(', ') })] : []),
              ...(processors.length ? [t('We ask {processors} to erase their copy and confirm in writing.', { processors: processors.join(', ') })] : []),
              t('Where a law requires us to keep something, we keep only that and tell you why.'),
              t('We confirm to you when it is done.'),
            ].map((s, i) => (
              <li key={s} className="flex gap-3 text-[14px] leading-relaxed">
                <span className="ds-figure flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ds-accent-weak)] text-[11px] text-[var(--ds-accent-hover)]">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>
        <Link href={demoPath(org, 'consent')} className="ds-meta text-[var(--ds-text-3)] hover:text-[var(--ds-text)]">
          Mock: see the withdrawal and its erasure tasks in the console →
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={demoPath('p', org)} className="text-[13px] font-medium text-[var(--ds-text-2)] hover:text-[var(--ds-text)]">← Privacy centre</Link>
        <LanguagePicker offered={offered} value={lang} onChange={setLang} />
      </div>
      <div className="rounded-xl border border-[var(--ds-border)] bg-white">
        <div className="space-y-4 px-5 py-6 sm:px-8 sm:py-7">
          <div>
            <h1 className="ds-display text-[24px]">{t('Withdraw your consent')}</h1>
            <p className="mt-1 text-[13px] text-[var(--ds-text-2)]">{t('Enter the email address, employee ID or reference you gave consent with.')}</p>
          </div>
          <div className="flex flex-wrap gap-2" data-tour="withdraw-lookup">
            <label className="min-w-0 flex-1 basis-64">
              <span className="sr-only">{t('Email, employee ID or reference')}</span>
              <input value={who} onChange={(e) => setWho(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && find()} placeholder={t('Email, employee ID or reference')} className={input} />
            </label>
            <button type="button" onClick={find} data-tour="withdraw-find" className="min-h-10 rounded-md py-2 border border-[var(--ds-border-strong)] bg-white px-4 text-[14px] font-medium hover:bg-[var(--ds-subtle)]">
              {t('Find my consents')}
            </button>
          </div>

          {found && found.length === 0 && (
            <p className="text-[13px] text-[var(--ds-text-2)]">{t('Nothing on record for that. Check the spelling, or use the reference from your confirmation.')}</p>
          )}

          {found && found.length > 0 && (
            <div className="space-y-4 border-t border-[var(--ds-border)] pt-4" data-tour="withdraw-choices">
              {found.map((s) => {
                const n = notices.find((x) => x.id === s.notice)!;
                const v = versionOf(n, s.version)!;
                return (
                  <fieldset key={s.notice} className="space-y-1.5">
                    <legend className="text-[14px] font-semibold">{t(n.title)}</legend>
                    <p className="text-[12px] text-[var(--ds-text-3)]">{t('Given {date} under notice {v}', { date: s.granted.at.slice(0, 11), v: `v${s.version}` })}</p>
                    <p className="pt-1 text-[13px] text-[var(--ds-text-2)]">{t('Stop using my information for')}</p>
                    {v.purposes.filter((p) => s.active.includes(p.id)).map((p) => (
                      <label key={p.id} className="flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 hover:bg-[var(--ds-subtle)]">
                        <input type="checkbox" checked={picked[s.notice]?.includes(p.id) ?? false} onChange={() => toggle(s.notice, p.id)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--ds-accent)]" />
                        <span className="text-[14px] leading-snug">{purpose(p)}</span>
                      </label>
                    ))}
                  </fieldset>
                );
              })}
              <div className="flex justify-end border-t border-[var(--ds-border)] pt-4">
                <button
                  type="button"
                  disabled={!any}
                  onClick={withdraw}
                  data-tour="withdraw-submit"
                  className="min-h-10 rounded-md py-2 bg-[var(--ds-accent)] px-5 text-[14px] font-medium text-white transition-colors hover:bg-[var(--ds-accent-hover)] disabled:cursor-not-allowed disabled:bg-[var(--ds-subtle-2)] disabled:text-[var(--ds-text-3)]"
                >
                  {t('Withdraw selected')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <p className="text-[12px] text-[var(--ds-text-3)]">
        In this mock: try {ledger.find((r) => r.type === 'Candidate' && r.action === 'Granted')?.contact ?? 'an email from the ledger'}, or the
        reference from a consent given on the candidate page.
      </p>
    </div>
  );
}
