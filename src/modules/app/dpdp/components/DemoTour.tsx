'use client';

import Tour, { openTour } from '@/modules/app/ui/tour/Tour';
import { TOUR_WELCOMED, setPrefValue } from '@/modules/app/ui/prefs';
import { resetDemo } from '@/modules/app/dpdp/demoState';
import { TOUR } from '@/modules/app/dpdp/tour';
import { narrationClip } from '@/modules/app/dpdp/tourNarration';
import { ICONS } from '@/modules/app/ui/Icons';

/**
 * The DPDP demo's guided tour. Mounted in the console shell and in the
 * client-branded public layout, so it carries on across both. It starts from
 * the data as recorded, with the public pages back in English. Narrated by
 * clips recorded with Kokoro (tourNarration.ts).
 *
 * `welcome` (the console's mount): a visitor's first time in the console opens
 * the start panel by itself, on Autopilot with Read aloud on — remembered in
 * localStorage, so it is offered once per browser. The public pages never open
 * it unasked: they belong to the client's visitors.
 */
export default function DemoTour({ welcome = false }: { welcome?: boolean }) {
  return (
    <Tour
      chapters={TOUR}
      clipFor={narrationClip}
      icons={ICONS}
      welcome={welcome ? TOUR_WELCOMED : undefined}
      onStart={() => {
        resetDemo();
        setPrefValue('ds-public-lang', 'en');
      }}
    />
  );
}

/** The header's tour button: opens the start panel. */
export function TourButton() {
  return (
    <button
      type="button"
      onClick={() => openTour()}
      aria-label="Guided tour"
      title="Guided tour"
      data-tour="tour-button"
      className="flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] text-[var(--ds-text-2)] transition-colors hover:bg-[var(--ds-subtle)] hover:text-[var(--ds-text)]"
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden>
        <circle cx="8" cy="8" r="6.25" />
        <path d="M6.75 5.6v4.8L10.6 8z" fill="currentColor" stroke="none" />
      </svg>
      <span className="hidden md:inline">Tour</span>
    </button>
  );
}
