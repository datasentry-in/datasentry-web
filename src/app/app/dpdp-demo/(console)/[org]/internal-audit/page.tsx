import { loadClient } from '@/modules/app/dpdp/routeData';
import ModulePending from '@/modules/app/dpdp/components/ModulePending';
import AuditFindings from '@/modules/app/dpdp/components/AuditFindings';
import AuditSchedule from '@/modules/app/dpdp/components/AuditSchedule';
import { EVERY, auditOpen, cyclesOf } from '@/modules/app/dpdp/internalAudit';
import ListHeader from '@/modules/app/ui/ListHeader';
import { Panel } from '@/modules/app/ui/ui';

/**
 * The internal audit — a worklist page: the findings, grouped by department
 * with the head accountable for each, then the cycles it repeats on.
 */
export default async function InternalAudit({ params }: { params: Promise<{ org: string }> }) {
  const { org, d } = await loadClient(params);
  const audit = d.internalAudit;
  if (!audit) {
    return (
      <ModulePending
        org={org}
        title="Internal audit"
        what="The internal audit"
        heading="Starts after the walkthroughs"
        body={`The first audit looks at how each department really handles personal data — misuse, and practice that differs from what the questionnaire and the walkthroughs recorded. Every finding gets a department head accountable for closing it by a date, and the audit then repeats every quarter.`}
        action={{ label: 'See the planned walkthroughs', seg: 'walkthrough' }}
      />
    );
  }
  const { last, next } = cyclesOf(audit);
  const open = audit.findings.filter(auditOpen).length;

  return (
    <div className="space-y-5">
      <ListHeader
        title="Internal audit"
        meta={`${open} open${last ? ` · last audit ${last.label}` : ''} · runs ${EVERY[audit.every].toLowerCase()}${next ? `, next ${next.fieldwork}` : ''}`}
        about={
          <>
            A recurring audit of how departments actually handle personal data: misuse, and practice that differs from the
            register. Each finding names the department, the people involved and the head accountable for closing it —
            within {audit.windows.High} days for high severity, {audit.windows.Medium} for medium and {audit.windows.Low} for low.
            The head attests the fix; the next audit checks it.
          </>
        }
      />
      <Panel flush tour="audit-list">
        <AuditFindings org={org.slug} />
      </Panel>
      <AuditSchedule org={org.slug} />
    </div>
  );
}
