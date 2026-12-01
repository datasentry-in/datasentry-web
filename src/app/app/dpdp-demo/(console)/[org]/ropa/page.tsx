import { loadClient } from '@/modules/app/dpdp/routeData';
import ModulePending from '@/modules/app/dpdp/components/ModulePending';
import RopaRegister, { BasisCounts, RopaFacts } from '@/modules/app/dpdp/components/RopaRegister';
import DraftRegister from '@/modules/app/dpdp/components/DraftRegister';
import ListHeader from '@/modules/app/ui/ListHeader';
import {
  DemoNote, Panel, TableWrap, Tag, Td, Th,
} from '@/modules/app/ui/ui';


export default async function Ropa({ params }: { params: Promise<{ org: string }> }) {
  const { org, d } = await loadClient(params);
  // A client in discovery: empty until the interview sends its draft register.
  if (!d.registerBuilt) {
    return (
      <DraftRegister
        org={org.slug}
        name={org.name}
        pending={<ModulePending org={org} title="Record of processing activities" what="The record of processing activities" />}
      />
    );
  }
  const ACTIVITIES = d.activities;
  const legitimate = d.basisBreakdown.filter((b) => b.label.startsWith('s.7(i)') || b.label === 'Legal obligation').reduce((n, b) => n + b.count, 0);

  return (
    <div className="space-y-8">
      <ListHeader
        title="Record of processing activities"
        meta={`Register confirmed ${org.lastReview}`}
        about={
          <>
            Every processing activity at {org.name}, with its purpose, data items, lawful basis, retention, systems and
            processors — built from the discovery interview and confirmed by walkthroughs. Click a lawful basis or a
            retention period to change it in place; open an activity for its findings and history.
          </>
        }
      />

      <div data-tour="ropa-facts"><RopaFacts org={org.slug} /></div>

      <Panel
        tour="ropa-register"
        title="Register"
        sub="Click a lawful basis or retention to change it · open an activity for its findings and history"
        right={
          <div className="flex flex-wrap gap-1.5">
            <Tag tone="dark">Fiduciary {ACTIVITIES.filter((a) => a.role === 'Fiduciary').length}</Tag>
            <Tag tone="ok">Exempt {ACTIVITIES.filter((a) => a.role === 'Exempt').length}</Tag>
          </div>
        }
        flush
      >
        <RopaRegister org={org.slug} />
      </Panel>

      <div className="grid gap-8 lg:grid-cols-2">
        <Panel tour="ropa-basis" title="How the basis breaks down" sub="The correction most clients need to hear">
          <BasisCounts org={org.slug} />
          <div className="mt-3">
            <DemoNote>
              {legitimate} of {ACTIVITIES.length} activities run on a legitimate use or a legal obligation, not
              consent. Building an employee consent engine would have been building the wrong product.
            </DemoNote>
          </div>
        </Panel>

        <Panel tour="ropa-processors" title="Processor register" sub="Every vendor handling this data needs a written contract (s.8(2))" flush>
          <TableWrap>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <Th>Processor</Th>
                  <Th>Activity</Th>
                  <Th>DPA</Th>
                </tr>
              </thead>
              <tbody>
                {d.processors.map(({ name: p, activities: act, dpa }) => (
                  <tr key={p} className={dpa === 'MISSING' ? 'bg-[var(--ds-danger-weak)]' : 'hover:bg-[var(--ds-subtle)]'}>
                    <Td className="font-medium">{p}</Td>
                    <Td className="tnum text-[var(--ds-text-2)]">{act}</Td>
                    <Td className={dpa === 'MISSING' ? 'font-medium text-[var(--ds-danger)]' : 'text-[var(--ds-text-2)]'}>
                      {dpa === 'MISSING' ? 'Missing' : dpa}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      </div>
    </div>
  );
}
