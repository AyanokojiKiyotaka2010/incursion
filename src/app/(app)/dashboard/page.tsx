import Link from 'next/link';
import { SeverityBadge } from '@/components/badges';
import { BudgetBar } from '@/components/budget-bar';
import { CategoryDonut, MonthlyBars, StatCard } from '@/components/dashboard-widgets';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { formatDay, formatRange, toLocalInput } from '@/lib/datetime';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/expense-constants';
import { inr } from '@/lib/format';
import { requirePageUser } from '@/lib/rbac';
import { cn } from '@/lib/utils';
import { getDashboard } from '@/services/dashboard';
import type { ForecastStatus } from '@/services/budget';

const FORECAST_LABEL: Record<ForecastStatus, { text: string; className: string }> = {
  'no-budget': { text: 'Set a budget to see a forecast', className: '' },
  'on-track': { text: 'On track', className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  watch: { text: 'Watch spending', className: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  over: { text: 'Projected to exceed budget', className: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400' },
};

function AttentionLink({ href, count, label }: { href: string; count: number; label: string }) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-center justify-between rounded-md border px-3 py-2 text-sm transition-colors hover:bg-accent/50',
        count === 0 && 'text-muted-foreground',
      )}
    >
      <span>{label}</span>
      <span className={cn('font-semibold', count > 0 && 'text-foreground')}>{count}</span>
    </Link>
  );
}

export default async function DashboardPage() {
  const user = await requirePageUser('dashboard:view');
  const now = new Date();
  const data = await getDashboard(user, now);

  if (!data) {
    return (
      <>
        <PageHeader title="Dashboard" />
        <p className="text-sm text-muted-foreground">No semester has been set up yet.</p>
      </>
    );
  }

  const { summary, forecast, alerts, monthly, clubs, attention, upcoming, semester } = data;
  const isCore = user.role === 'CORE';
  const f = FORECAST_LABEL[forecast.status];
  const reviewHref = isCore ? '/review' : '/events';

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${semester.label} · ${isCore ? 'all clubs' : 'budget is shared; work items are your club\u2019s'}`}
      />

      {alerts.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {alerts.map((a) => (
            <Link
              key={a.key}
              href="/expenses"
              className={cn(
                'rounded-full border px-3 py-1 text-xs transition-colors hover:bg-accent/50',
                a.level >= 90
                  ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
              )}
            >
              {a.label}: {Math.round(a.pct)}% used
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Semester budget" value={summary.hasBudget ? inr(summary.total) : 'Not set'} />
        <StatCard
          label="Spent (approved)"
          value={inr(summary.approved)}
          hint={summary.hasBudget && summary.total > 0 ? `${Math.round((summary.approved / summary.total) * 100)}% of budget` : undefined}
        />
        <StatCard label="Awaiting approval" value={inr(summary.pending)} hint={`${attention.pendingExpenses} expense${attention.pendingExpenses === 1 ? '' : 's'}`} />
        <StatCard
          label="Remaining"
          value={summary.hasBudget ? inr(summary.remaining) : '—'}
          tone={summary.hasBudget && summary.remaining < 0 ? 'danger' : undefined}
        />
      </div>
      <BudgetBar className="mt-4" approved={summary.approved} pending={summary.pending} total={summary.total} />

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Burn-rate forecast</h2>
            <Badge variant="outline" className={f.className}>
              {f.text}
            </Badge>
          </div>
          {forecast.status === 'no-budget' ? (
            <p className="text-sm text-muted-foreground">Set the semester budget under Budget to enable this.</p>
          ) : (
            <>
              <dl className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Daily average</dt>
                  <dd className="font-medium">{inr(Math.round(forecast.dailyAverage))}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Projected by {formatDay(semester.end)}</dt>
                  <dd className={cn('font-medium', forecast.status === 'over' && 'text-destructive')}>
                    {inr(Math.round(forecast.projectedTotal))}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Days left</dt>
                  <dd className="font-medium">{Math.ceil(forecast.daysLeft)}</dd>
                </div>
              </dl>
              {forecast.runOutDate && (
                <p className="text-sm text-muted-foreground">
                  At this pace the budget runs out around <span className="font-medium text-foreground">{formatDay(forecast.runOutDate)}</span>.
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                A straight-line estimate from spending so far. Large one-off costs can change it.
              </p>
            </>
          )}
        </Card>

        <Card className="space-y-3 p-6">
          <h2 className="text-sm font-semibold">Needs attention</h2>
          <AttentionLink
            href={reviewHref}
            count={attention.pendingEvents}
            label={isCore ? 'Events awaiting review' : 'Your events awaiting review'}
          />
          <AttentionLink
            href={reviewHref}
            count={attention.conflicts.total}
            label={`Open conflicts${attention.conflicts.high > 0 ? ` (${attention.conflicts.high} high)` : ''}`}
          />
          <AttentionLink
            href="/expenses?status=pending"
            count={attention.pendingExpenses}
            label={isCore ? 'Expenses awaiting approval' : 'Your expenses awaiting approval'}
          />
        </Card>

        <Card className="space-y-5 p-6">
          <h2 className="text-sm font-semibold">Spending by category</h2>
          <CategoryDonut
            slices={summary.byCategory.map((c) => ({ category: c.category, value: c.approved }))}
            centerLabel="Spent"
            centerValue={inr(summary.approved)}
          />
          <ul className="space-y-3 border-t pt-4">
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
                  <BudgetBar approved={c.approved} pending={c.pending} total={c.allocated} className="h-1.5" />
                </li>
              ))}
          </ul>
        </Card>

        <div className="space-y-6">
          <Card className="space-y-4 p-6">
            <h2 className="text-sm font-semibold">Spending by month</h2>
            <MonthlyBars series={monthly} currentKey={toLocalInput(now).slice(0, 7)} />
          </Card>

          <Card className="space-y-3 p-6">
            <h2 className="text-sm font-semibold">{isCore ? 'Spending by club' : 'Your club'}</h2>
            {clubs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No spending yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {clubs.map((c) => (
                  <li key={c.name} className="flex items-center justify-between py-2">
                    <span>{c.name}</span>
                    <span className="text-muted-foreground">
                      {inr(c.approved)}
                      {c.pending > 0 ? ` · ${inr(c.pending)} pending` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <section className="mt-8 space-y-3">
        <h2 className="text-sm font-semibold">Next 14 days</h2>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">No events scheduled in the next two weeks.</p>
        ) : (
          <div className="rounded-lg border">
            {upcoming.map((e) => (
              <Link
                key={e.id}
                href={`/events/${e.id}`}
                className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 transition-colors last:border-b-0 hover:bg-accent/50"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{e.title}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {formatRange(e.start, e.end)} · {e.venue} · {e.club}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {e.severity && <SeverityBadge severity={e.severity} />}
                  <Badge variant="outline" className={e.status === 'PENDING' ? 'border-dashed' : ''}>
                    {e.status === 'PENDING' ? 'Pending review' : 'Verified'}
                  </Badge>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
