import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SeverityBadge } from '@/components/badges';
import { BudgetBar } from '@/components/budget-bar';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatDate, formatDay } from '@/lib/datetime';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/expense-constants';
import { inr } from '@/lib/format';
import { can } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';
import { getSemesterArchive } from '@/services/archive';

export default async function SemesterArchivePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser('archive:view');
  const { id } = await params;
  const showMoney = can(user.role, 'expense:view');
  const isCore = can(user.role, 'admin:manage');

  const data = await getSemesterArchive(id, showMoney);
  if (!data) notFound();
  const { semester, events, flags, retros, summary, clubs, highlights } = data;

  return (
    <>
      <PageHeader
        title={semester.label}
        description={`${formatDate(semester.start)} – ${formatDate(semester.end)}${semester.isClosed ? ' · closed' : ' · current'}`}
      >
        {isCore && (
          <Link href={`/report/${semester.id}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Handover report
          </Link>
        )}
      </PageHeader>

      {highlights.length > 0 && (
        <Card className="mb-8 space-y-2 p-6">
          <h2 className="text-sm font-semibold">Highlights</h2>
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            {highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Events ({events.length})</h2>
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">No events in this semester.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Event</th>
                  <th className="px-4 py-2 font-medium">Attendance</th>
                  {showMoney && <th className="px-4 py-2 font-medium">Spent / planned</th>}
                  {showMoney && <th className="px-4 py-2 font-medium">Per head</th>}
                  <th className="px-4 py-2 font-medium">Conflicts</th>
                  <th className="px-4 py-2 font-medium">Lessons</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} className="border-b last:border-b-0">
                    <td className="px-4 py-3">
                      <Link href={`/events/${e.id}`} className="font-medium hover:underline">
                        {e.title}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        {formatDay(e.start)} · {e.club}
                        {e.status === 'PENDING' ? ' · pending' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {e.attendance ?? '—'}
                      {e.expected > 0 && <span className="text-muted-foreground"> / {e.expected}</span>}
                    </td>
                    {showMoney && (
                      <td className="px-4 py-3">
                        {inr(e.spent ?? 0)}
                        {e.planned !== null && <span className="text-muted-foreground"> / {inr(e.planned)}</span>}
                        {e.variance && e.variance.diff > 0 && (
                          <span className="ml-1 text-xs text-destructive">+{Math.round(e.variance.pct)}%</span>
                        )}
                      </td>
                    )}
                    {showMoney && (
                      <td className="px-4 py-3">{e.costPerAttendee === null ? '—' : inr(Math.round(e.costPerAttendee))}</td>
                    )}
                    <td className="px-4 py-3">{e.conflicts}</td>
                    <td className="px-4 py-3">{e.hasRetro ? <Badge variant="secondary">Recorded</Badge> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {summary && (
        <section className="mt-10 grid gap-8 lg:grid-cols-2">
          <Card className="space-y-4 p-6">
            <div className="flex items-end justify-between">
              <h2 className="text-sm font-semibold">Spending by category</h2>
              <span className="text-xs text-muted-foreground">
                {inr(summary.approved)}
                {summary.hasBudget ? ` of ${inr(summary.total)}` : ''}
              </span>
            </div>
            <ul className="space-y-3">
              {summary.byCategory
                .filter((c) => c.allocated > 0 || c.approved > 0)
                .map((c) => (
                  <li key={c.category} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span>{EXPENSE_CATEGORY_LABEL[c.category]}</span>
                      <span className="text-muted-foreground">
                        {inr(c.approved)}
                        {c.allocated > 0 ? ` of ${inr(c.allocated)}` : ''}
                      </span>
                    </div>
                    <BudgetBar approved={c.approved} pending={0} total={c.allocated} className="h-1.5" />
                  </li>
                ))}
            </ul>
          </Card>

          <Card className="space-y-3 p-6">
            <h2 className="text-sm font-semibold">Spending by club</h2>
            {clubs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No spending recorded.</p>
            ) : (
              <ul className="divide-y text-sm">
                {clubs.map((c) => (
                  <li key={c.name} className="flex justify-between py-2">
                    <span>{c.name}</span>
                    <span className="text-muted-foreground">{inr(c.approved)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      )}

      <section className="mt-10 space-y-3">
        <h2 className="text-sm font-semibold">Conflicts and decisions ({flags.length})</h2>
        {flags.length === 0 ? (
          <p className="text-sm text-muted-foreground">No scheduling conflicts were flagged.</p>
        ) : (
          <div className="rounded-lg border">
            {flags.map((f) => (
              <div key={f.id} className="space-y-1 border-b px-4 py-3 text-sm last:border-b-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {f.subject} {f.otherKind === 'BLOCK' ? 'vs blackout' : 'vs'} {f.other ?? 'removed item'}
                  </span>
                  <SeverityBadge severity={f.severity} />
                  <Badge variant="outline">{f.status === 'OPEN' ? 'Open' : f.status === 'ACCEPTED' ? 'Accepted' : 'Resolved'}</Badge>
                </div>
                <div className="text-xs text-muted-foreground">{f.reasons.join(' · ')}</div>
                {f.coreNote && (
                  <div className="text-xs">
                    <span className="font-medium">{f.decidedBy ?? 'Core team'}:</span> {f.coreNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10 space-y-3">
        <h2 className="text-sm font-semibold">Lessons learned ({retros.length})</h2>
        {retros.length === 0 ? (
          <p className="text-sm text-muted-foreground">No retrospectives were recorded.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {retros.map((r) => (
              <Card key={r.eventId} className="space-y-3 p-5 text-sm">
                <div>
                  <Link href={`/events/${r.eventId}`} className="font-medium hover:underline">
                    {r.title}
                  </Link>
                  <div className="text-xs text-muted-foreground">{r.club}</div>
                </div>
                {r.wentWell && (
                  <p>
                    <span className="font-medium">Went well:</span> <span className="text-muted-foreground">{r.wentWell}</span>
                  </p>
                )}
                {r.wentWrong && (
                  <p>
                    <span className="font-medium">Went wrong:</span> <span className="text-muted-foreground">{r.wentWrong}</span>
                  </p>
                )}
                {r.tips && (
                  <p>
                    <span className="font-medium">Advice:</span> {r.tips}
                  </p>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
