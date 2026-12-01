import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { clientData, getOrg } from '@/modules/app/dpdp/mock/clients';
import EmployeeConsent from '@/modules/app/dpdp/components/EmployeeConsent';

export async function generateMetadata({ params }: { params: Promise<{ org: string }> }): Promise<Metadata> {
  const { org } = await params;
  return { title: `Your optional programmes — ${getOrg(org).name}` };
}

/** Employees' consents for the optional programmes, from employee self-service. */
export default async function Staff({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  if (!clientData(org).consent?.notices.some((n) => n.audience === 'Employees')) notFound();
  return <EmployeeConsent org={org} />;
}
