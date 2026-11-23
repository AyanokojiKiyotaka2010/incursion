import { ComingSoon } from '@/components/coming-soon';
import { PageHeader } from '@/components/page-header';
import { requirePageUser } from '@/lib/rbac';

export default async function Page() {
  await requirePageUser('calendar:view');
  return (
    <>
      <PageHeader title="Calendar" description="Verified events across all clubs, with conflict indicators." />
      <ComingSoon phase={2} items={['Month and week views with FullCalendar', 'Conflict badges on clashing events', 'Blackout dates for exams and holidays']} />
    </>
  );
}
