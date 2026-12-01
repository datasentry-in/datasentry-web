'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { noticeText } from '@/modules/app/dpdp/mock/clients';
import { NOTICE_INTRO, translator } from '@/modules/app/dpdp/i18n';
import type { Lang, Notice, NoticePurpose, NoticeVersion } from '@/modules/app/dpdp/types';
import { TableWrap, Td, Th } from '@/modules/app/ui/ui';

/**
 * A notice as the principal reads it, in their language (Rule 3: every item
 * with its purpose; each consent a separate choice; the routes to withdraw,
 * exercise rights and complain to the Board). One component for the console's
 * preview and the client's public pages, so what the consultant reviews is
 * exactly what is published. Lines not yet translated show in English — in
 * the console's preview, marked (`markPending`).
 */

/** A purpose as written in `lang`, with its clock filled in. */
export function purposeIn(lang: Lang) {
  const { t } = translator(lang, noticeText);
  return (p: NoticePurpose) => t(p.label, { clock: p.clock ? t(p.clock) : '' });
}

export default function NoticeView({
  orgName, notice, version, lang, links, choices, markPending = false, after,
}: {
  orgName: string;
  notice: Notice;
  version: NoticeVersion;
  lang: Lang;
  links: { withdraw: string; rights: string; board: string };
  /** The principal ticks purposes here. Without it, a read-only preview. */
  choices?: { ticked: string[]; onToggle: (id: string) => void };
  markPending?: boolean;
  /** Under a purpose's choice, when it is ticked: e.g. the dependants it covers. */
  after?: Partial<Record<string, ReactNode>>;
}) {
  const { t, has } = translator(lang, noticeText);
  const line = (s: string, vars?: Record<string, string>) =>
    markPending && lang !== 'en' && !has(s) ? (
      <span className="underline decoration-[var(--ds-warn)] decoration-dotted underline-offset-4" title="Not yet translated — shown in English">
        {t(s, vars)}
      </span>
    ) : (
      t(s, vars)
    );
  const purpose = (p: NoticePurpose) => line(p.label, { clock: p.clock ? t(p.clock) : '' });

  return (
    <div lang={lang} className="overflow-hidden rounded-lg border border-[var(--ds-border)] bg-white">
      <div className="border-b border-[var(--ds-border)] px-4 py-3 sm:px-5">
        <p className="ds-meta text-[var(--ds-text-3)]">{orgName}</p>
        <p className="mt-0.5 text-[15px] font-semibold tracking-[-0.01em]">{line(notice.title)}</p>
        <p className="mt-0.5 text-[12px] text-[var(--ds-text-3)]">
          {t('Notice')} v{version.v}
        </p>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        <p className="max-w-3xl text-[14px] leading-relaxed text-[var(--ds-text-2)]">{line(NOTICE_INTRO, { org: orgName })}</p>

        <div className="overflow-hidden rounded-md border border-[var(--ds-border)]">
          <TableWrap>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <Th className="w-2/5">{t('What we collect')}</Th>
                  <Th>{t('Why we need it')}</Th>
                </tr>
              </thead>
              <tbody>
                {version.items.map((i) => (
                  <tr key={i.item} className="last:[&>td]:border-b-0">
                    <Td className="font-medium">{line(i.item)}</Td>
                    <Td className="text-[var(--ds-text-2)]">{line(i.purpose)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </div>

        <fieldset className="space-y-2.5 border-t border-[var(--ds-border)] pt-4" data-tour="notice-choices">
          <legend className="text-[14px] font-semibold">{t('Your choices')}</legend>
          <p className="text-[13px] text-[var(--ds-text-2)]">
            {t('Tick each one you agree to. Each is separate — you can say yes to one and no to another.')}
          </p>
          {version.purposes.map((p) => {
            const on = choices?.ticked.includes(p.id) ?? false;
            return (
              <div key={p.id}>
                <label className={`flex items-start gap-2.5 rounded-md px-2 py-1.5 ${choices ? 'cursor-pointer hover:bg-[var(--ds-subtle)]' : ''}`}>
                  {choices ? (
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => choices.onToggle(p.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--ds-accent)]"
                    />
                  ) : (
                    <span aria-hidden className="mt-0.5 h-4 w-4 shrink-0 rounded border border-[var(--ds-border-strong)] bg-white" />
                  )}
                  <span className="text-[14px] leading-snug">
                    {purpose(p)}
                    <span className="ml-2 text-[12px] text-[var(--ds-text-3)]">{p.required ? t('Required') : t('Optional')}</span>
                  </span>
                </label>
                {on && after?.[p.id] && <div className="ml-8 mt-2">{after[p.id]}</div>}
              </div>
            );
          })}
        </fieldset>

        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-[var(--ds-border)] pt-3">
          <Link href={links.withdraw} className="text-[13px] font-medium text-[var(--ds-accent-hover)] underline underline-offset-2">{t('Withdraw consent')}</Link>
          <Link href={links.rights} className="text-[13px] font-medium text-[var(--ds-accent-hover)] underline underline-offset-2">{t('Exercise your rights')}</Link>
          <Link href={links.board} className="text-[13px] font-medium text-[var(--ds-accent-hover)] underline underline-offset-2">{t('Complain to the Board')}</Link>
        </div>
      </div>
    </div>
  );
}

/** The lines of a version with no text yet in `lang` — what a draft still needs translated. */
export function pendingLines(notice: Notice, version: NoticeVersion, lang: Lang): string[] {
  if (lang === 'en') return [];
  const { has } = translator(lang, noticeText);
  const lines = [notice.title, ...version.items.flatMap((i) => [i.item, i.purpose]), ...version.purposes.flatMap((p) => [p.label, ...(p.clock ? [p.clock] : [])])];
  return [...new Set(lines.filter((s) => !has(s)))];
}
