import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StatusBadge } from '@/components/badges';
import { FlagCard } from '@/components/flag-card';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EventSpendCard } from '@/components/event-spend-card';
import { RetrospectiveCard } from '@/components/retrospective-card';
import { AUDIENCE_LABEL, EVENT_TYPE_LABEL } from '@/lib/constants';
import { db } from '@/lib/db';
import { formatRange } from '@/lib/datetime';
import { inr } from '@/lib/format';
import { can, canEditEvent, canRecordRetro, canViewEvent } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';
import { eventSpend } from '@/services/expenses';
import { eventWithFlagsInclude, flagViewsFor } from '@/services/queries';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser('calendar:view');
  const { id } = await params;

  const event = await db.event.findUnique({ where: { id }, include: eventWithFlagsInclude });
  if (!event || !canViewEvent(user, event)) notFound();

  const flags = user.role === 'MEMBER' ? [] : flagViewsFor(event);
  const canEdit = canEditEvent(user, event);
  const isCore = can(user.role, 'event:review');
  const hasOpen = flags.some((f) => f.status === 'OPEN');
  const showSpend =
    can(user.role, 'expense:view') && (user.role === 'CORE' || user.clubId === event.clubId);
  const spend = showSpend ? await eventSpend(event.id) : null;
  const ended = event.status === 'VERIFIED' && event.end <= new Date();
  const canRetro = canRecordRetro(user, event);

  return (
    <>
      <PageHeader title={event.title} description={`${event.club.name} · ${event.venue.name}`}>
        <div className="flex items-center gap-3">
          <StatusBadge status={event.status} />
          {canEdit && (
            <Link href={`/events/${event.id}/edit`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Edit
            </Link>
          )}
        </div>
      </PageHeader>

      <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
        <div className="space-y-6">
        <Card className="p-6">
          <dl className="grid gap-5 sm:grid-cols-2">
            <Field label="When">{formatRange(event.start, event.end)}</Field>
            <Field label="Venue">
              {event.venue.name} <span className="text-muted-foreground">· {event.venue.capacity} seats</span>
            </Field>
            <Field label="Type">{EVENT_TYPE_LABEL[event.type]}</Field>
            <Field label="Audience">
              <span className="flex flex-wrap gap-1.5">
                {event.audience.map((a) => (
                  <Badge key={a} variant="secondary">
                    {AUDIENCE_LABEL[a as keyof typeof AUDIENCE_LABEL] ?? a}
                  </Badge>
                ))}
              </span>
            </Field>
            <Field label="Expected attendance">{event.expectedAudience || '—'}</Field>
            <Field label="Planned budget">{event.plannedBudget ? inr(event.plannedBudget) : '—'}</Field>
            <Field label="Organizer">{event.organizer.name ?? event.organizer.email}</Field>
          </dl>
          {event.description && (
            <p className="mt-6 whitespace-pre-line border-t pt-5 text-sm leading-relaxed text-muted-foreground">
              {event.description}
            </p>
          )}
        </Card>
        {spend && (
          <EventSpendCard
            eventId={event.id}
            planned={event.plannedBudget === null ? null : Number(event.plannedBudget)}
            approved={spend.approved}
            pending={spend.pending}
          />
        )}
        <RetrospectiveCard
          eventId={event.id}
          ended={ended}
          canEdit={canRetro}
          expected={event.expectedAudience}
          attendance={event.actualAttendance}
          planned={event.plannedBudget === null ? null : Number(event.plannedBudget)}
          spent={spend ? spend.approved : null}
          retro={event.retrospective}
        />
        </div>

        {user.role !== 'MEMBER' && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">Conflicts</h2>
            {flags.length === 0 ? (
              <p className="text-sm text-muted-foreground">No conflicts for this event.</p>
            ) : (
              flags.map((f) => <FlagCard key={f.id} flag={f} />)
            )}
            {isCore && hasOpen && (
              <Link href="/review" className="text-sm underline underline-offset-4">
                Decide in the review queue
              </Link>
            )}
          </section>
        )}
      </div>
    </>
  );
}
