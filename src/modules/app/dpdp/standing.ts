import { OBLIGATIONS, obligationOf, type Obligation } from './obligations';
import { auditOpen } from './internalAudit';
import type { AuditFinding, ClientData, Gap } from './types';

/**
 * Where a client stands on each of the Act's ten obligations — the skeleton of
 * its overview. Derived, never stored: the gap report (with this session's
 * edits) and the internal audit's findings, each filed under the obligation its
 * first provision belongs to (`obligationOf`).
 *
 * - pending: not assessed yet — the register is still being built in discovery
 * - gaps:    a finding on it is open
 * - fixing:  every finding left on it is being fixed
 * - minimum: no finding open — met, but no internal audit has confirmed it
 *            (no audit yet, or an audit finding on it is open)
 * - full:    met, and the internal audit has nothing open on it
 */
export type Stage = 'pending' | 'gaps' | 'fixing' | 'minimum' | 'full';

export type Standing = {
  obligation: Obligation;
  stage: Stage;
  /** Gap findings on it not yet resolved. */
  gaps: Gap[];
  /** Internal-audit findings on it still open. */
  audit: AuditFinding[];
};

export const STAGE: Record<Stage, { label: string; step: number }> = {
  pending: { label: 'Not assessed', step: 0 },
  gaps: { label: 'Gaps open', step: 1 },
  fixing: { label: 'Being fixed', step: 2 },
  minimum: { label: 'Minimum met', step: 3 },
  full: { label: 'Full', step: 4 },
};

/** The module where the work on each obligation is done — where its row on the overview leads. */
export const WHERE: Record<string, string> = {
  grounds: 'ropa',
  notice: 'consent',
  children: 'consent',
  security: 'gaps',
  processors: 'flows',
  transfers: 'flows',
  rights: 'dsr',
  retention: 'ropa',
  breach: 'breach',
  accountability: 'evidence',
};

export function standing(d: ClientData, gaps: Gap[]): Standing[] {
  const audit = d.internalAudit?.findings.filter(auditOpen) ?? [];
  return OBLIGATIONS.map((o) => {
    const open = gaps.filter((g) => g.status !== 'Resolved' && obligationOf(g.provision) === o.id);
    const found = audit.filter((f) => obligationOf(f.provision) === o.id);
    const stage: Stage = open.length
      ? open.every((g) => g.status === 'In progress') ? 'fixing' : 'gaps'
      : !d.registerBuilt ? 'pending'
        : d.internalAudit && !found.length ? 'full' : 'minimum';
    return { obligation: o, stage, gaps: open, audit: found };
  });
}

/** One line on what stands between an obligation and the next stage. Empty when not assessed: the list's summary says why. */
export function standingNote(s: Standing): string {
  const n = s.gaps.length;
  const high = s.gaps.filter((g) => g.severity === 'High').length;
  const a = s.audit.length;
  switch (s.stage) {
    case 'pending':
      return '';
    case 'gaps':
    case 'fixing': {
      const fixing = s.gaps.filter((g) => g.status === 'In progress').length;
      const open = n - fixing;
      const parts = open && fixing ? `${open} open, ${fixing} being fixed` : s.stage === 'fixing' ? 'being fixed' : 'open';
      return `${n} finding${n === 1 ? '' : 's'}${open && fixing ? ': ' : ' '}${parts}${high ? ` · ${high} high` : ''}`;
    }
    case 'minimum':
      return a ? `Internal audit: ${a} finding${a === 1 ? '' : 's'} open` : 'No internal audit yet';
    case 'full':
      return 'Nothing open at the last internal audit';
  }
}
