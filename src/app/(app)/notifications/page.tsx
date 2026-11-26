import Link from 'next/link';
import { MarkAllReadButton, SendDigestButton } from '@/components/notification-actions';
import { PageHeader } from '@/components/page-header';
import { db } from '@/lib/db';
import { formatDay, formatTime } from '@/lib/datetime';
import { can } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';
import { cn } from '@/lib/utils';

export default async function NotificationsPage() {
  const user = await requirePageUser();
  const items = await db.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const unread = items.filter((n) => n.readAt === null).length;

  return (
    <>
      <PageHeader
        title="Notifications"
        description={unread > 0 ? `${unread} unread` : 'You are all caught up.'}
      >
        <MarkAllReadButton disabled={unread === 0} />
      </PageHeader>

      {can(user.role, 'admin:manage') && (
        <div className="mb-6 rounded-lg border p-4">
          <div className="mb-2 text-sm font-medium">Daily digest</div>
          <p className="mb-3 text-xs text-muted-foreground">
            Runs automatically every morning (8:00 IST). Run it now to check budget alerts and send the summary.
          </p>
          <SendDigestButton />
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No notifications yet.</p>
      ) : (
        <div className="rounded-lg border">
          {items.map((n) => {
            const content = (
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className={cn('text-sm', n.readAt === null && 'font-medium')}>{n.title}</div>
                  {n.body && <div className="mt-0.5 text-xs text-muted-foreground">{n.body}</div>}
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  {n.readAt === null && <span className="size-2 rounded-full bg-primary" aria-label="Unread" />}
                  {formatDay(n.createdAt)}, {formatTime(n.createdAt)}
                </div>
              </div>
            );
            const row = 'block border-b px-4 py-3 last:border-b-0';
            return n.href ? (
              <Link key={n.id} href={n.href} className={cn(row, 'transition-colors hover:bg-accent/50')}>
                {content}
              </Link>
            ) : (
              <div key={n.id} className={row}>
                {content}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
