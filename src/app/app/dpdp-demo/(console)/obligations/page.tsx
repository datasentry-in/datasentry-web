import ObligationsBriefing from '@/modules/app/dpdp/components/ObligationsBriefing';
import { PageHeader } from '@/modules/app/ui/ui';

/**
 * What the DPDP Act asks — the briefing a consultant shows a prospect's
 * leadership before any engagement. A pitch, not a client page: it sits at the
 * console root, beside Inbox and Assigned to me, and holds no client's data.
 */
export default function Obligations() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="What the DPDP Act asks"
        sub="A briefing for a prospect’s leadership, before any engagement — one step at a time."
      />
      <ObligationsBriefing />
    </div>
  );
}
