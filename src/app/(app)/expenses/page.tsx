import { ComingSoon } from '@/components/coming-soon';
import { PageHeader } from '@/components/page-header';
import { requirePageUser } from '@/lib/rbac';

export default async function Page() {
  await requirePageUser('expense:view');
  return (
    <>
      <PageHeader title="Expenses" description="Log spending with receipts, linked to events and categories." />
      <ComingSoon phase={3} items={['Expense form with secure receipt upload', 'Approval flow above the budget threshold', 'Per-event planned vs actual budgets']} />
    </>
  );
}
