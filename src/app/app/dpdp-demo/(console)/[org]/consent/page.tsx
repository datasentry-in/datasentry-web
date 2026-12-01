import { loadClient } from '@/modules/app/dpdp/routeData';
import ModulePending from '@/modules/app/dpdp/components/ModulePending';
import ConsentDesk from '@/modules/app/dpdp/components/ConsentDesk';

/** A worklist page: the notices, the ledger and the erasure work withdrawals raise. */
export default async function Consent({ params }: { params: Promise<{ org: string }> }) {
  const { org, d } = await loadClient(params);
  if (!d.consent) return <ModulePending org={org} title="Notice & consent" what="The notice and the consent ledger" />;
  return <ConsentDesk org={org.slug} />;
}
