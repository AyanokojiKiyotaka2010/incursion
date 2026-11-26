import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AnomalyBadge, ExpenseStatusBadge } from '@/components/expense-badges';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { db } from '@/lib/db';
import { formatDay } from '@/lib/datetime';
import { ANOMALY_LABEL, EXPENSE_CATEGORY_LABEL, type ExpenseCategoryKey } from '@/lib/expense-constants';
import { inr } from '@/lib/format';
import { can } from '@/lib/permissions';
import { formatFromUrl } from '@/lib/receipt-utils';
import { requirePageUser } from '@/lib/rbac';
import { approveExpenseAction, rejectExpenseAction } from '../actions';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export default async function ExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser('expense:view');
  const { id } = await params;

  const x = await db.expense.findUnique({
    where: { id },
    include: {
      club: { select: { name: true } },
      event: { select: { id: true, title: true } },
      createdBy: { select: { name: true, email: true } },
      reviewedBy: { select: { name: true } },
    },
  });
  if (!x || (user.role !== 'CORE' && x.clubId !== user.clubId)) notFound();

  const isPdf = formatFromUrl(x.receiptUrl) === 'pdf';
  const canDecide = can(user.role, 'expense:approve') && x.status === 'PENDING';

  return (
    <>
      <PageHeader title={inr(x.amount.toString())} description={x.description}>
        <div className="flex items-center gap-2">
          <AnomalyBadge flags={x.anomalyFlags} />
          <ExpenseStatusBadge status={x.status} />
        </div>
      </PageHeader>

      <div className="grid gap-8 lg:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          <Card className="p-6">
            <dl className="grid gap-5 sm:grid-cols-2">
              <Field label="Category">{EXPENSE_CATEGORY_LABEL[x.category as ExpenseCategoryKey]}</Field>
              <Field label="Date">{formatDay(x.spentOn)}</Field>
              <Field label="Vendor">{x.vendor ?? '—'}</Field>
              <Field label="Club">{x.club?.name ?? '—'}</Field>
              <Field label="Event">
                {x.event ? (
                  <Link href={`/events/${x.event.id}`} className="underline underline-offset-4">
                    {x.event.title}
                  </Link>
                ) : (
                  'General club expense'
                )}
              </Field>
              <Field label="Submitted by">{x.createdBy.name ?? x.createdBy.email}</Field>
            </dl>
          </Card>

          {x.anomalyFlags.length > 0 && (
            <Card className="space-y-1 border-amber-500/40 p-5 text-sm">
              <div className="font-medium text-amber-700 dark:text-amber-400">Flagged for review</div>
              {x.anomalyFlags.map((f) => (
                <div key={f} className="text-muted-foreground">
                  {ANOMALY_LABEL[f] ?? f}
                </div>
              ))}
            </Card>
          )}

          {x.status !== 'PENDING' && x.reviewedBy && (
            <Card className="p-5 text-sm">
              <span className="font-medium">{x.reviewedBy.name ?? 'Core team'}</span> {x.status === 'APPROVED' ? 'approved' : 'rejected'} this
              {x.reviewNote ? `: ${x.reviewNote}` : '.'}
            </Card>
          )}

          {canDecide && (
            <Card className="space-y-4 p-5">
              <h2 className="text-sm font-semibold">Decision</h2>
              <form action={approveExpenseAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="expenseId" value={x.id} />
                <Input name="note" maxLength={500} placeholder="Note (optional)" className="h-8 min-w-48 flex-1" />
                <Button type="submit" size="sm">
                  Approve
                </Button>
              </form>
              <form action={rejectExpenseAction} className="flex flex-wrap gap-2">
                <input type="hidden" name="expenseId" value={x.id} />
                <Input name="note" required minLength={3} maxLength={500} placeholder="Reason for rejecting" className="h-8 min-w-48 flex-1" />
                <Button type="submit" size="sm" variant="outline">
                  Reject
                </Button>
              </form>
            </Card>
          )}
        </div>

        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Receipt</h2>
          {!x.receiptPublicId ? (
            <p className="text-sm text-muted-foreground">No receipt attached.</p>
          ) : isPdf ? (
            <a
              href={`/api/receipts/${x.id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-block rounded-md border px-4 py-2 text-sm hover:bg-accent"
            >
              Open receipt (PDF)
            </a>
          ) : (
            <a href={`/api/receipts/${x.id}`} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/receipts/${x.id}`} alt="Receipt" className="w-full rounded-lg border" />
            </a>
          )}
        </section>
      </div>
    </>
  );
}
