import Link from 'next/link';
import { BudgetBar } from '@/components/budget-bar';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { inr } from '@/lib/format';

/** Planned vs actual spend for one event. */
export function EventSpendCard({
  eventId,
  planned,
  approved,
  pending,
}: {
  eventId: string;
  planned: number | null;
  approved: number;
  pending: number;
}) {
  const diff = planned === null ? null : planned - approved;
  return (
    <Card className="space-y-4 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Budget</h2>
        <Link href={`/expenses/new?eventId=${eventId}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Add expense
        </Link>
      </div>
      <BudgetBar approved={approved} pending={pending} total={planned ?? 0} />
      <dl className="grid grid-cols-3 gap-4 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Planned</dt>
          <dd className="font-medium">{planned === null ? 'Not set' : inr(planned)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Spent (approved)</dt>
          <dd className="font-medium">{inr(approved)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{diff !== null && diff < 0 ? 'Over by' : 'Remaining'}</dt>
          <dd className={diff !== null && diff < 0 ? 'font-medium text-destructive' : 'font-medium'}>
            {diff === null ? '—' : inr(Math.abs(diff))}
          </dd>
        </div>
      </dl>
      {pending > 0 && <p className="text-xs text-muted-foreground">{inr(pending)} more is awaiting approval.</p>}
    </Card>
  );
}
