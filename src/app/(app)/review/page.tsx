import { ComingSoon } from '@/components/coming-soon';
import { PageHeader } from '@/components/page-header';
import { requirePageUser } from '@/lib/rbac';

export default async function Page() {
  await requirePageUser('event:review');
  return (
    <>
      <PageHeader title="Review queue" description="Verify events and decide on flagged conflicts." />
      <ComingSoon phase={2} items={['Pending events and open conflict flags', 'Accept, reject or ask for a new slot, with a decision note']} />
    </>
  );
}
