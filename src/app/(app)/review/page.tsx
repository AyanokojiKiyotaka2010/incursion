import Link from 'next/link';
import { StatusBadge } from '@/components/badges';
import { FlagCard } from '@/components/flag-card';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AUDIENCE_LABEL } from '@/lib/constants';
import { db } from '@/lib/db';
import { formatRange } from '@/lib/datetime';
import { requirePageUser } from '@/lib/rbac';
import { eventWithFlagsInclude, flagViewsFor } from '@/services/queries';
import { rejectEventAction, verifyEventAction } from './actions';

export default async function ReviewPage() {
  await requirePageUser('event:review');
  const aiOn = !!process.env.GEMINI_API_KEY;

  // Pending events, plus verified ones that picked up a new open conflict (e.g. a new blackout date).
  const events = await db.event.findMany({
    where: {
      OR: [
        { status: 'PENDING' },
        {
          status: 'VERIFIED',
          OR: [{ flagsAsA: { some: { status: 'OPEN' } } }, { flagsAsB: { some: { status: 'OPEN' } } }],
        },
      ],
    },
    orderBy: { start: 'asc' },
    include: eventWithFlagsInclude,
  });

  return (
    <>
      <PageHeader
        title="Review queue"
        description="Decide every open conflict, then verify or reject the event. Nothing is cancelled automatically."
      >
        <Badge variant="outline">{events.length} to review</Badge>
      </PageHeader>

      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">All caught up. No events are waiting for review.</p>
      ) : (
        <div className="space-y-6">
          {events.map((e) => {
            const flags = flagViewsFor(e);
            const hasOpen = flags.some((f) => f.status === 'OPEN');
            return (
              <Card key={e.id} className="space-y-5 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/events/${e.id}`} className="text-base font-semibold hover:underline">
                      {e.title}
                    </Link>
                    <div className="mt-1 text-sm text-muted-foreground">
                      {formatRange(e.start, e.end)} · {e.venue.name} · {e.club.name}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {e.audience.map((a) => (
                        <Badge key={a} variant="secondary">
                          {AUDIENCE_LABEL[a as keyof typeof AUDIENCE_LABEL] ?? a}
                        </Badge>
                      ))}
                      <span className="text-xs text-muted-foreground">
                        by {e.organizer.name ?? e.organizer.email}
                      </span>
                    </div>
                  </div>
                  <StatusBadge status={e.status} />
                </div>

                {flags.length > 0 ? (
                  <div className="space-y-3">
                    {flags.map((f) => (
                      <FlagCard key={f.id} flag={f} canDecide aiEnabled={aiOn} />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-emerald-700 dark:text-emerald-400">No conflicts found.</p>
                )}

                {e.status === 'PENDING' && (
                  <div className="flex flex-wrap items-start gap-3 border-t pt-4">
                    <form action={verifyEventAction} className="space-y-1">
                      <input type="hidden" name="eventId" value={e.id} />
                      <Button type="submit" size="sm" disabled={hasOpen}>
                        Verify event
                      </Button>
                      {hasOpen && (
                        <p className="text-xs text-muted-foreground">Decide every open conflict first.</p>
                      )}
                    </form>
                    <form action={rejectEventAction} className="flex flex-1 flex-wrap gap-2">
                      <input type="hidden" name="eventId" value={e.id} />
                      <Input
                        name="note"
                        required
                        minLength={3}
                        maxLength={500}
                        placeholder="Reason for rejecting"
                        className="h-8 min-w-48 flex-1"
                      />
                      <Button type="submit" size="sm" variant="outline">
                        Reject
                      </Button>
                    </form>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
