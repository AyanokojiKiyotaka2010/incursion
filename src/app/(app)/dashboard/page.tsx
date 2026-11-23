import { ComingSoon } from '@/components/coming-soon';
import { PageHeader } from '@/components/page-header';
import { requirePageUser } from '@/lib/rbac';

export default async function Page() {
  await requirePageUser('dashboard:view');
  return (
    <>
      <PageHeader title="Dashboard" description="Budget health, spending trends and open conflicts." />
      <ComingSoon phase={4} items={['Total spent, remaining budget and category breakdown', 'Burn-rate forecast and threshold alerts', 'Notifications for new conflicts']} />
    </>
  );
}
