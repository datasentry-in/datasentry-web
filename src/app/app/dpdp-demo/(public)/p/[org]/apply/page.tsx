import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { clientData, getOrg } from '@/modules/app/dpdp/mock/clients';
import CandidateConsent from '@/modules/app/dpdp/components/CandidateConsent';

export async function generateMetadata({ params }: { params: Promise<{ org: string }> }): Promise<Metadata> {
  const { org } = await params;
  return { title: `Notice to job applicants — ${getOrg(org).name}` };
}

/** The hosted consent page the client's careers site links to, before the application form. */
export default async function Apply({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  if (!clientData(org).consent?.notices.some((n) => n.audience === 'Candidates')) notFound();
  return <CandidateConsent org={org} />;
}
