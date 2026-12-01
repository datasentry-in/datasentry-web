import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { ORGS, clientData } from '@/modules/app/dpdp/mock/clients';
import { loadClient } from '@/modules/app/dpdp/routeData';
import NoticeEditor from '@/modules/app/dpdp/components/NoticeEditor';

/** Each client's notices are prerendered; any other ID is a 404. */
export function generateStaticParams() {
  return ORGS.flatMap((o) => (clientData(o.slug).consent?.notices ?? []).map((n) => ({ org: o.slug, notice: n.id })));
}
export const dynamicParams = false;

/** A document page: one notice, its versions and its preview in each language. */
export default async function NoticePage({ params }: { params: Promise<{ org: string; notice: string }> }) {
  const { org, d } = await loadClient(params);
  const { notice } = await params;
  if (!d.consent?.notices.some((n) => n.id === notice)) notFound();
  // The editor reads `?add=PA-12` (a purpose to add) from the URL.
  return (
    <Suspense>
      <NoticeEditor org={org.slug} id={notice} />
    </Suspense>
  );
}
