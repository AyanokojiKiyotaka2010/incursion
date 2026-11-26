import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { db } from '@/lib/db';
import { formatDay, formatTime } from '@/lib/datetime';
import { requirePageUser } from '@/lib/rbac';

const PAGE_SIZE = 50;
const ENTITIES = ['Event', 'Expense', 'ConflictFlag', 'User', 'AcademicBlock', 'Budget', 'Semester'];

const ENTITY_HREF: Record<string, (id: string) => string | null> = {
  Event: (id) => `/events/${id}`,
  Expense: (id) => `/expenses/${id}`,
  Semester: (id) => `/archive/${id}`,
  User: () => '/admin',
  AcademicBlock: () => '/admin/blackouts',
  Budget: () => '/admin/budget',
};

const selectClass = 'h-9 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ entity?: string; q?: string; page?: string }>;
}) {
  await requirePageUser('audit:view');
  const sp = await searchParams;
  const entity = ENTITIES.includes(sp.entity ?? '') ? sp.entity : undefined;
  const q = sp.q?.trim() || undefined;
  const page = Math.max(1, Number(sp.page) || 1);

  const where = {
    ...(entity ? { entity } : {}),
    ...(q ? { action: { contains: q, mode: 'insensitive' as const } } : {}),
  };
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: { actor: { select: { name: true, email: true } } },
    }),
    db.auditLog.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const link = (p: number) => {
    const params = new URLSearchParams();
    if (entity) params.set('entity', entity);
    if (q) params.set('q', q);
    if (p > 1) params.set('page', String(p));
    const s = params.toString();
    return `/admin/audit${s ? `?${s}` : ''}`;
  };

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every decision, approval and change, with who did it and when. Entries cannot be edited."
      />

      <form className="mb-6 flex flex-wrap items-center gap-3" method="get">
        <select name="entity" defaultValue={entity ?? ''} className={selectClass} aria-label="Entity">
          <option value="">All records</option>
          {ENTITIES.map((e) => (
            <option key={e} value={e}>
              {e}
            </option>
          ))}
        </select>
        <Input name="q" defaultValue={q ?? ''} placeholder="Action, e.g. verify" className="h-9 w-48" />
        <Button type="submit" size="sm" variant="outline">
          Filter
        </Button>
        <span className="text-xs text-muted-foreground">{total} entries</span>
      </form>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No entries match.</p>
      ) : (
        <div className="rounded-lg border">
          {rows.map((r) => {
            const href = ENTITY_HREF[r.entity]?.(r.entityId) ?? null;
            return (
              <details key={r.id} className="border-b px-4 py-3 text-sm last:border-b-0">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{r.action}</code>
                    <span className="text-muted-foreground">by {r.actor?.name ?? r.actor?.email ?? 'system'}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDay(r.createdAt)}, {formatTime(r.createdAt)}
                  </span>
                </summary>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="text-muted-foreground">
                    {r.entity}{' '}
                    {href ? (
                      <Link href={href} className="underline underline-offset-4">
                        {r.entityId}
                      </Link>
                    ) : (
                      r.entityId
                    )}
                  </div>
                  {r.before !== null && (
                    <pre className="overflow-x-auto rounded bg-muted p-2">Before: {JSON.stringify(r.before, null, 2)}</pre>
                  )}
                  {r.after !== null && (
                    <pre className="overflow-x-auto rounded bg-muted p-2">After: {JSON.stringify(r.after, null, 2)}</pre>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      )}

      {pages > 1 && (
        <div className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={link(page - 1)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-xs text-muted-foreground">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={link(page + 1)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              Older
            </Link>
          ) : (
            <span />
          )}
        </div>
      )}
    </>
  );
}
