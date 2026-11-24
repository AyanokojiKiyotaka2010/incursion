import Link from 'next/link';
import { SeverityBadge, StatusBadge } from '@/components/badges';
import { PageHeader } from '@/components/page-header';
import { buttonVariants } from '@/components/ui/button';
import { db } from '@/lib/db';
import { formatRange } from '@/lib/datetime';
import { can } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';
import { eventVisibilityWhere, topOpenSeverity } from '@/services/queries';

export default async function EventsPage() {
  const user = await requirePageUser('calendar:view');
  const events = await db.event.findMany({
    where: eventVisibilityWhere(user),
    orderBy: { start: 'desc' },
    take: 200,
    include: {
      venue: { select: { name: true } },
      club: { select: { name: true } },
      flagsAsA: { where: { status: 'OPEN' }, select: { severity: true } },
      flagsAsB: { where: { status: 'OPEN' }, select: { severity: true } },
    },
  });

  const now = new Date();
  const upcoming = events.filter((e) => e.end >= now).reverse();
  const past = events.filter((e) => e.end < now);

  function Row({ e }: { e: (typeof events)[number] }) {
    const severity = user.role === 'MEMBER' ? null : topOpenSeverity(e.flagsAsA, e.flagsAsB);
    return (
      <Link
        href={`/events/${e.id}`}
        className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 transition-colors last:border-b-0 hover:bg-accent/50"
      >
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{e.title}</div>
          <div className="truncate text-xs text-muted-foreground">
            {formatRange(e.start, e.end)} · {e.venue.name} · {e.club.name}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {severity && <SeverityBadge severity={severity} />}
          <StatusBadge status={e.status} />
        </div>
      </Link>
    );
  }

  const section = (title: string, list: typeof events) => (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">
        {title} ({list.length})
      </h2>
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing here yet.</p>
      ) : (
        <div className="rounded-lg border">
          {list.map((e) => (
            <Row key={e.id} e={e} />
          ))}
        </div>
      )}
    </section>
  );

  return (
    <>
      <PageHeader
        title="Events"
        description={
          user.role === 'MEMBER'
            ? 'Verified events across all clubs.'
            : 'Verified events, plus everything your club has submitted.'
        }
      >
        {can(user.role, 'event:submit') && (
          <Link href="/events/new" className={buttonVariants({ size: 'sm' })}>
            New event
          </Link>
        )}
      </PageHeader>
      <div className="space-y-10">
        {section('Upcoming', upcoming)}
        {section('Past', past)}
      </div>
    </>
  );
}
