import { cn } from '@/lib/utils';

/** Approved spend (solid), pending spend (faded) against a total. Turns red when over budget. */
export function BudgetBar({
  approved,
  pending,
  total,
  className,
}: {
  approved: number;
  pending: number;
  total: number;
  className?: string;
}) {
  const base = total > 0 ? total : Math.max(approved + pending, 1);
  const a = Math.min(100, (approved / base) * 100);
  const p = Math.min(100 - a, (pending / base) * 100);
  const over = total > 0 && approved > total;
  return (
    <div
      className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}
      role="img"
      aria-label={`${Math.round(a)}% spent${p > 0 ? `, ${Math.round(p)}% pending` : ''}`}
    >
      <div className="flex h-full">
        <div className={cn('h-full', over ? 'bg-destructive' : 'bg-primary')} style={{ width: `${a}%` }} />
        <div className="h-full bg-primary/30" style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}
