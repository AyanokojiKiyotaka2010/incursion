import { Badge } from '@/components/ui/badge';
import { ANOMALY_LABEL } from '@/lib/expense-constants';
import { cn } from '@/lib/utils';

const STATUS: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Awaiting approval', className: 'border-dashed' },
  APPROVED: {
    label: 'Approved',
    className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  },
  REJECTED: { label: 'Rejected', className: 'text-muted-foreground line-through' },
};

export function ExpenseStatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, className: '' };
  return (
    <Badge variant="outline" className={s.className}>
      {s.label}
    </Badge>
  );
}

export function AnomalyBadge({ flags, className }: { flags: string[]; className?: string }) {
  if (flags.length === 0) return null;
  return (
    <Badge
      variant="outline"
      title={flags.map((f) => ANOMALY_LABEL[f] ?? f).join('; ')}
      className={cn('border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400', className)}
    >
      Possible duplicate
    </Badge>
  );
}
