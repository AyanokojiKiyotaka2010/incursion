import { ComingSoon } from '@/components/coming-soon';
import { PageHeader } from '@/components/page-header';
import { requirePageUser } from '@/lib/rbac';

export default async function Page() {
  await requirePageUser('calendar:view');
  return (
    <>
      <PageHeader title="Events" description="Submit and track your club events." />
      <ComingSoon phase={2} items={['Event submission with a live conflict check', 'Best-slot suggestions when a time clashes', 'Venue capacity warnings']} />
    </>
  );
}
