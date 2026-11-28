import { EventCreator } from '@/components/event-creator';
import { PageHeader } from '@/components/page-header';
import { db } from '@/lib/db';
import { requirePageUser } from '@/lib/rbac';

export default async function NewEventPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await requirePageUser('event:submit');
  const { date } = await searchParams;

  if (user.role !== 'CORE' && !user.clubId) {
    return (
      <>
        <PageHeader title="New event" />
        <p className="text-sm text-muted-foreground">
          Your account is not linked to a club yet. Ask the core team to assign one on the Users &amp; roles page.
        </p>
      </>
    );
  }

  const [venues, clubs] = await Promise.all([
    db.venue.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, capacity: true } }),
    db.club.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
  ]);

  const validDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';

  return (
    <>
      <PageHeader
        title="New event"
        description="Clashes are checked as you fill this in. The core team reviews every submission."
      />
      <EventCreator
        aiEnabled={!!process.env.GEMINI_API_KEY}
        venues={venues}
        clubs={clubs}
        canChooseClub={user.role === 'CORE'}
        defaultClubId={user.clubId ?? clubs[0]?.id ?? ''}
        defaultStart={validDate ? `${validDate}T17:00` : ''}
        defaultEnd={validDate ? `${validDate}T19:00` : ''}
      />
    </>
  );
}
