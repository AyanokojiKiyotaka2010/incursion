import Link from 'next/link';
import { CalendarView } from '@/components/calendar-view';
import { PageHeader } from '@/components/page-header';
import { buttonVariants } from '@/components/ui/button';
import { can } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';

export default async function CalendarPage() {
  const user = await requirePageUser('calendar:view');
  const canSubmit = can(user.role, 'event:submit');

  return (
    <>
      <PageHeader title="Calendar" description="Verified events across all clubs, with conflict indicators.">
        {canSubmit && (
          <Link href="/events/new" className={buttonVariants({ size: 'sm' })}>
            New event
          </Link>
        )}
      </PageHeader>
      <CalendarView canCreate={canSubmit} />
    </>
  );
}
