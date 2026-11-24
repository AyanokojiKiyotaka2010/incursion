import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const SEVERITY_STYLE = {
  HIGH: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400',
  MEDIUM: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  LOW: 'border-yellow-500/40 bg-yellow-500/10 text-yellow-700 dark:text-yellow-400',
} as const;

export function SeverityBadge({ severity, className }: { severity: keyof typeof SEVERITY_STYLE; className?: string }) {
  const label = severity.charAt(0) + severity.slice(1).toLowerCase();
  return (
    <Badge variant="outline" className={cn(SEVERITY_STYLE[severity], className)}>
      {label}
    </Badge>
  );
}

const STATUS: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Pending review', className: 'border-dashed' },
  VERIFIED: { label: 'Verified', className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  REJECTED: { label: 'Rejected', className: 'text-muted-foreground line-through' },
  CANCELLED: { label: 'Cancelled', className: 'text-muted-foreground' },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, className: '' };
  return (
    <Badge variant="outline" className={s.className}>
      {s.label}
    </Badge>
  );
}
