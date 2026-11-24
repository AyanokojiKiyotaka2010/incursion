import { notFound, redirect } from 'next/navigation';
import { EventForm } from '@/components/event-form';
import { PageHeader } from '@/components/page-header';
import { db } from '@/lib/db';
import { toLocalInput } from '@/lib/datetime';
import { canEditEvent } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser('event:submit');
  const { id } = await params;

  const event = await db.event.findUnique({ where: { id } });
  if (!event) notFound();
  if (!canEditEvent(user, event)) redirect(`/events/${id}`);

  const [venues, clubs] = await Promise.all([
    db.venue.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, capacity: true } }),
    db.club.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Edit event"
        description={
          user.role === 'CORE'
            ? 'Saving re-checks conflicts and clears earlier conflict decisions for this event.'
            : 'Saving sends the event back to the core team for review.'
        }
      />
      <EventForm
        venues={venues}
        clubs={clubs}
        canChooseClub={user.role === 'CORE'}
        defaultClubId={event.clubId}
        initial={{
          id: event.id,
          title: event.title,
          description: event.description ?? '',
          type: event.type,
          clubId: event.clubId,
          venueId: event.venueId,
          start: toLocalInput(event.start),
          end: toLocalInput(event.end),
          audience: event.audience,
          expectedAudience: event.expectedAudience,
          plannedBudget: event.plannedBudget === null ? null : Number(event.plannedBudget),
        }}
      />
    </>
  );
}
