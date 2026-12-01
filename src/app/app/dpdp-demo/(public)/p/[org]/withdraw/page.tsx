import type { Metadata } from 'next';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { clientData, getOrg } from '@/modules/app/dpdp/mock/clients';
import WithdrawConsent from '@/modules/app/dpdp/components/WithdrawConsent';

export async function generateMetadata({ params }: { params: Promise<{ org: string }> }): Promise<Metadata> {
  const { org } = await params;
  return { title: `Withdraw your consent — ${getOrg(org).name}` };
}

/** Withdrawal, as easy as giving consent (s.6(4)). Reads `?who=` (an email, employee ID or reference). */
export default async function Withdraw({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  if (!clientData(org).consent) notFound();
  return (
    <Suspense>
      <WithdrawConsent org={org} />
    </Suspense>
  );
}
