import { loadClient } from '@/modules/app/dpdp/routeData';
import { demoPath } from '@/modules/app/dpdp/routes';
import { parseDisplayDate } from '@/modules/app/dpdp/time';
import ScoreBlock from '@/modules/app/dpdp/components/ScoreBlock';
import Ladder from '@/modules/app/dpdp/components/Ladder';
import ObligationStanding from '@/modules/app/dpdp/components/ObligationStanding';
import { Button, NextStep, PageHeader } from '@/modules/app/ui/ui';

/**
 * The client's home, built on the obligations briefing it saw before signing:
 * the one next step, the readiness score at each review and where it sits on
 * the road to compliant, then the Act's ten obligations, each with how far it
 * has got. Nothing else — work waiting on people is in the bell and Assigned to
 * me, what changed is in the Inbox, and each module holds its own detail.
 */
export default async function Overview({ params }: { params: Promise<{ org: string }> }) {
  const { org, d } = await loadClient(params);
  const short = org.name.split(' ')[0];
  const openIncident = d.incidents.find((i) => i.status === 'Open' && i.deadlineIso);
  const left = d.evidence.filter((e) => e.status !== 'Generated' && e.status !== 'Not started');

  return (
    <div className="space-y-8">
      <PageHeader title="Readiness overview" sub={`${org.engagement} · last reviewed ${org.lastReview}`} />

      {/* One next step per client: the most urgent thing, named as an action. */}
      <div data-tour="overview-next">
      {openIncident ? (
        <NextStep
          title={`Send the Board intimation for ${openIncident.id}`}
          action={<Button as="link" variant="primary" href={demoPath(org.slug, 'breach', 'intimation')}>Open the Board intimation</Button>}
        >
          {openIncident.affected} data principals affected · Rule 7 deadline{' '}
          <span className="font-medium text-[var(--ds-danger)]">{openIncident.deadline}</span>
        </NextStep>
      ) : !d.registerBuilt ? (
        <NextStep
          title="Run the HR discovery questionnaire with the HR head"
          action={<Button as="link" variant="primary" href={demoPath(org.slug, 'discovery')}>Start the questionnaire</Button>}
        >
          {d.briefing ? `Leadership was briefed on the Act on ${d.briefing.held}. ` : ''}Nothing is on the register yet. Fifteen seed questions
          decide what the engine asks next — about 40 minutes; anything nobody knows goes to a walkthrough.
        </NextStep>
      ) : left.length ? (
        <NextStep
          title={`Close out the evidence pack — ${left.length} artefact${left.length === 1 ? '' : 's'} left`}
          action={<Button as="link" variant="primary" href={demoPath(org.slug, 'evidence')}>Finish the evidence pack</Button>}
        >
          {left.map((e) => `${e.name} (${e.status.toLowerCase()})`).join(' · ')}
        </NextStep>
      ) : null}
      </div>

      {/* The score at each review, and where it puts the client on the briefing's road to compliant. */}
      <section className="space-y-3" data-tour="overview-standing">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.015em]">Where {short} stands</h2>
          <p className="mt-0.5 text-[13px] text-[var(--ds-text-3)]">The readiness score at each review, on the road to compliant</p>
        </div>
        <div className="overflow-hidden rounded-lg border border-[var(--ds-border)]">
          <ScoreBlock
            score={org.score}
            trend={org.trend}
            history={d.scoreHistory.map((h) => ({ at: parseDisplayDate(h.on)!.getTime(), value: h.score, label: h.on }))}
          />
          <div className="border-t border-[var(--ds-border)] px-2 pb-1.5 pt-3">
            <Ladder score={org.score} label={short} />
          </div>
        </div>
      </section>

      <ObligationStanding org={org.slug} short={short} />
    </div>
  );
}
