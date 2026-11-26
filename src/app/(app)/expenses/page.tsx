import Link from 'next/link';
import { BudgetBar } from '@/components/budget-bar';
import { AnomalyBadge, ExpenseStatusBadge } from '@/components/expense-badges';
import { PageHeader } from '@/components/page-header';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { db } from '@/lib/db';
import { formatDay } from '@/lib/datetime';
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategoryKey } from '@/lib/expense-constants';
import { inr } from '@/lib/format';
import { can } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';
import { findCurrentSemester, semesterSummary } from '@/services/expenses';
import { cn } from '@/lib/utils';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Awaiting approval' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
] as const;

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requirePageUser('expense:view');
  const { status } = await searchParams;
  const filter = FILTERS.find((f) => f.key === status)?.key ?? 'all';

  const semester = await findCurrentSemester();
  const summary = semester ? await semesterSummary(semester.id) : null;

  const expenses = await db.expense.findMany({
    where: {
      ...(user.role === 'CORE' ? {} : { clubId: user.clubId ?? '__none__' }),
      ...(semester ? { semesterId: semester.id } : {}),
      ...(filter !== 'all' ? { status: filter.toUpperCase() as 'PENDING' | 'APPROVED' | 'REJECTED' } : {}),
    },
    orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }],
    take: 200,
    include: { club: { select: { name: true } }, event: { select: { title: true } } },
  });

  return (
    <>
      <PageHeader
        title="Expenses"
        description={
          semester
            ? `${semester.label}${user.role === 'CORE' ? ' · all clubs' : ' · your club'}`
            : 'No semester set up yet.'
        }
      >
        {can(user.role, 'expense:create') && (
          <Link href="/expenses/new" className={buttonVariants({ size: 'sm' })}>
            Add expense
          </Link>
        )}
      </PageHeader>

      {summary && (
        <Card className="mb-8 space-y-4 p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs text-muted-foreground">Semester budget (all clubs)</div>
              <div className="text-2xl font-semibold tracking-tight">
                {summary.hasBudget ? inr(summary.total) : 'Not set'}
              </div>
            </div>
            <dl className="flex gap-8 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Spent</dt>
                <dd className="font-medium">{inr(summary.approved)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Awaiting approval</dt>
                <dd className="font-medium">{inr(summary.pending)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Remaining</dt>
                <dd className={cn('font-medium', summary.hasBudget && summary.remaining < 0 && 'text-destructive')}>
                  {summary.hasBudget ? inr(summary.remaining) : '—'}
                </dd>
              </div>
            </dl>
          </div>
          <BudgetBar approved={summary.approved} pending={summary.pending} total={summary.total} />
        </Card>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === 'all' ? '/expenses' : `/expenses?status=${f.key}`}
            className={cn(
              'rounded-full border px-3 py-1 text-sm transition-colors',
              filter === f.key ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent',
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {expenses.length === 0 ? (
        <p className="text-sm text-muted-foreground">No expenses to show.</p>
      ) : (
        <div className="rounded-lg border">
          {expenses.map((x) => (
            <Link
              key={x.id}
              href={`/expenses/${x.id}`}
              className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 transition-colors last:border-b-0 hover:bg-accent/50"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{x.description}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {formatDay(x.spentOn)} · {EXPENSE_CATEGORY_LABEL[x.category as ExpenseCategoryKey]}
                  {x.vendor ? ` · ${x.vendor}` : ''}
                  {user.role === 'CORE' ? ` · ${x.club?.name ?? ''}` : ''}
                  {x.event ? ` · ${x.event.title}` : ''}
                  {x.receiptPublicId ? ' · receipt' : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <AnomalyBadge flags={x.anomalyFlags} />
                <ExpenseStatusBadge status={x.status} />
                <span className={cn('w-24 text-right text-sm font-medium', x.status === 'REJECTED' && 'text-muted-foreground line-through')}>
                  {inr(x.amount.toString())}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
