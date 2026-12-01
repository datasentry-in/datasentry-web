'use client';

import type { ReactNode } from 'react';
import { discardDraft, useRegisterEdits } from '@/modules/app/dpdp/registerEdits';
import { demoPath } from '@/modules/app/dpdp/routes';
import ListHeader from '@/modules/app/ui/ListHeader';
import { useToast } from '@/modules/app/ui/Toast';
import { Button, Callout, Panel } from '@/modules/app/ui/ui';
import RopaRegister, { RopaFacts } from './RopaRegister';

/**
 * The register of a client still in discovery: empty (`pending`) until the
 * interview sends its draft, then the drafted activities — every row
 * AI-suggested, retention not stated, bases the pack suggests — for the
 * consultant to review and the client to confirm. The rule engine already reads
 * it: an undetermined basis, or consent with no notice yet, is raised on the row.
 */
export default function DraftRegister({ org, name, pending }: { org: string; name: string; pending: ReactNode }) {
  const draft = useRegisterEdits(org).added ?? [];
  const toast = useToast();
  if (!draft.length) return <>{pending}</>;
  return (
    <div className="space-y-8">
      <ListHeader
        title="Record of processing activities"
        meta={`Draft from the discovery interview · ${draft.length} activities · none reviewed yet`}
        about={
          <>
            Drafted by the discovery interview from {name}&rsquo;s answers and the ITES domain pack. Every row is
            AI-suggested: the consultant reviews it, the client confirms it. Retention is never guessed, so it starts
            &ldquo;Not stated&rdquo;; the rule engine raises an undetermined basis, or consent with no notice yet, on the row.
          </>
        }
      />
      <Callout
        tone="accent"
        title="A draft, waiting for review"
        action={
          <span className="flex flex-wrap gap-2">
            <Button as="link" href={demoPath(org, 'discovery')}>Back to the interview</Button>
            <Button onClick={() => { discardDraft(org); toast('Draft discarded', 'The register is empty again until the interview sends a new draft.'); }}>Discard the draft</Button>
          </span>
        }
      >
        Click a lawful basis or a retention period to settle it — the row turns consultant-reviewed. Open a row for what
        the rule engine makes of it.
      </Callout>
      <RopaFacts org={org} />
      <Panel tour="ropa-register" title="Register" sub="Drafted from the interview · click a basis or retention to settle it" flush>
        <RopaRegister org={org} />
      </Panel>
    </div>
  );
}
