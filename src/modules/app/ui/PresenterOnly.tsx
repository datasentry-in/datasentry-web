'use client';

import type { ReactNode } from 'react';
import { usePresenter } from './prefs';

/** A section that exists only to carry design notes — hidden with Presenter mode off. */
export default function PresenterOnly({ children }: { children: ReactNode }) {
  return usePresenter() ? <>{children}</> : null;
}
