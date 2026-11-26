import { cn } from '@/lib/utils';
import { inr, inrCompact } from '@/lib/format';
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategoryKey } from '@/lib/expense-constants';
import type { MonthPoint } from '@/services/budget';

export const CATEGORY_COLORS: Record<ExpenseCategoryKey, string> = {
  VENUE: 'oklch(0.62 0.19 260)',
  FOOD: 'oklch(0.7 0.16 160)',
  PRINTING: 'oklch(0.75 0.16 75)',
  EQUIPMENT: 'oklch(0.65 0.2 25)',
  PRIZES: 'oklch(0.6 0.18 310)',
  MARKETING: 'oklch(0.7 0.12 210)',
  TRAVEL: 'oklch(0.72 0.17 120)',
  MISC: 'oklch(0.6 0.02 260)',
};

export function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'danger';
}) {
  return (
    <div className="rounded-lg border bg-card p-5">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn('mt-1 text-2xl font-semibold tracking-tight', tone === 'danger' && 'text-destructive')}>
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

/** Pure CSS donut (conic-gradient), no chart library needed. */
export function CategoryDonut({
  slices,
  centerLabel,
  centerValue,
}: {
  slices: { category: ExpenseCategoryKey; value: number }[];
  centerLabel: string;
  centerValue: string;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  let acc = 0;
  const stops = slices
    .filter((s) => s.value > 0)
    .map((s) => {
      const from = (acc / total) * 100;
      acc += s.value;
      return `${CATEGORY_COLORS[s.category]} ${from}% ${(acc / total) * 100}%`;
    })
    .join(', ');

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div
        className="relative size-40 shrink-0 rounded-full"
        style={{ background: total > 0 ? `conic-gradient(${stops})` : 'var(--muted)' }}
        role="img"
        aria-label="Spending by category"
      >
        <div className="absolute inset-5 flex flex-col items-center justify-center rounded-full bg-card text-center">
          <div className="text-xs text-muted-foreground">{centerLabel}</div>
          <div className="text-lg font-semibold">{centerValue}</div>
        </div>
      </div>
      <ul className="min-w-40 flex-1 space-y-1.5 text-sm">
        {slices
          .filter((s) => s.value > 0)
          .sort((a, b) => b.value - a.value)
          .map((s) => (
            <li key={s.category} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: CATEGORY_COLORS[s.category] }} />
                {EXPENSE_CATEGORY_LABEL[s.category]}
              </span>
              <span className="text-muted-foreground">{inr(s.value)}</span>
            </li>
          ))}
        {total === 0 && <li className="text-muted-foreground">No approved spending yet.</li>}
      </ul>
    </div>
  );
}

/** Vertical bars, one per month. */
export function MonthlyBars({ series, currentKey }: { series: MonthPoint[]; currentKey: string }) {
  const max = Math.max(1, ...series.map((p) => p.total));
  return (
    <div className="flex h-44 items-end gap-3" role="img" aria-label="Approved spending by month">
      {series.map((p) => (
        <div key={p.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${p.label}: ${inr(p.total)}`}>
          <span className="text-[10px] text-muted-foreground">{p.total > 0 ? inrCompact(p.total) : ''}</span>
          <div
            className={cn('w-full rounded-t-md', p.key === currentKey ? 'bg-primary' : 'bg-primary/40')}
            style={{ height: `${Math.max(p.total > 0 ? 4 : 1, (p.total / max) * 100)}%` }}
          />
          <span className="text-xs text-muted-foreground">{p.label}</span>
        </div>
      ))}
    </div>
  );
}
