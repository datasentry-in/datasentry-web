'use client';

import { LANG_ENGLISH_NAME, LANG_NAME } from '@/modules/app/dpdp/consent';
import type { Lang } from '@/modules/app/dpdp/types';
import { setPrefValue, usePrefValue } from '@/modules/app/ui/prefs';
import { useDemoAction } from '@/modules/app/ui/demoActions';

/**
 * The language a visitor reads the client's notices in (s.5(3): English or an
 * Eighth Schedule language, their choice). Remembered across the public pages;
 * a page offers only the languages its notice is published in.
 */
const KEY = 'ds-public-lang';

export function usePublicLang(offered: Lang[]): [Lang, (l: Lang) => void] {
  const stored = usePrefValue(KEY, 'en') as Lang;
  return [offered.includes(stored) ? stored : 'en', (l) => setPrefValue(KEY, l)];
}

export default function LanguagePicker({ offered, value, onChange }: { offered: Lang[]; value: Lang; onChange: (l: Lang) => void }) {
  // The tour's "show it in Hindi".
  useDemoAction('lang', (l) => offered.includes(l as Lang) && onChange(l as Lang));
  if (offered.length < 2) return null;
  return (
    <div aria-label="Language" className="flex flex-wrap gap-1" data-tour="public-language">
      {offered.map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={l === value}
          lang={l}
          title={LANG_ENGLISH_NAME[l]}
          onClick={() => onChange(l)}
          className={`rounded-full border px-2.5 py-0.5 text-[12px] transition-colors ${
            l === value
              ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-weak)] font-medium text-[var(--ds-accent-hover)]'
              : 'border-[var(--ds-border)] bg-white text-[var(--ds-text-2)] hover:bg-[var(--ds-subtle)]'
          }`}
        >
          {LANG_NAME[l]}
        </button>
      ))}
    </div>
  );
}

/** What the ledger records about the request — a short device line, and an illustrative public IP. Call from an event handler. */
export function requestMeta(): { ip: string; agent: string } {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const version = ua.match(/(?:Edg|Firefox|Chrome|Version)\/(\d+)/)?.[1];
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : 'Linux';
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return { ip: `49.36.${octet()}.${octet()}`, agent: `${browser}${version ? ` ${version}` : ''} · ${os}` };
}
