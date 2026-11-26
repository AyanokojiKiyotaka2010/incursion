/** Pure budget maths: threshold alerts, burn-rate forecast and monthly series. No DB. */
import { toLocalInput } from '@/lib/datetime';
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategoryKey } from '@/lib/expense-constants';

const DAY_MS = 86_400_000;

// ───────────────────────── threshold alerts ─────────────────────────

export type AlertLevel = 70 | 90 | 100;

/** Highest alert level reached by a usage percentage, or 0 for none. */
export function alertLevel(pct: number): 0 | AlertLevel {
  if (pct >= 100) return 100;
  if (pct >= 90) return 90;
  if (pct >= 70) return 70;
  return 0;
}

export interface BudgetAlert {
  key: 'OVERALL' | ExpenseCategoryKey;
  label: string;
  level: AlertLevel;
  pct: number;
  spent: number;
  allocated: number;
}

export function budgetAlerts(summary: {
  hasBudget: boolean;
  total: number;
  approved: number;
  byCategory: { category: ExpenseCategoryKey; allocated: number; approved: number }[];
}): BudgetAlert[] {
  const alerts: BudgetAlert[] = [];
  const push = (key: BudgetAlert['key'], label: string, spent: number, allocated: number) => {
    if (allocated <= 0) return;
    const pct = (spent / allocated) * 100;
    const level = alertLevel(pct);
    if (level > 0) alerts.push({ key, label, level: level as AlertLevel, pct, spent, allocated });
  };

  if (summary.hasBudget) push('OVERALL', 'Overall budget', summary.approved, summary.total);
  for (const c of summary.byCategory) push(c.category, EXPENSE_CATEGORY_LABEL[c.category], c.approved, c.allocated);
  return alerts.sort((a, b) => b.level - a.level || b.pct - a.pct);
}

// ───────────────────────── burn-rate forecast ─────────────────────────

export type ForecastStatus = 'no-budget' | 'on-track' | 'watch' | 'over';

export interface Forecast {
  status: ForecastStatus;
  dailyAverage: number;
  projectedTotal: number;
  /** When the budget would run out at the current pace (only if that is before the semester ends). */
  runOutDate: Date | null;
  daysLeft: number;
}

/**
 * Straight-line estimate: average daily spend so far, projected to the end of the semester.
 * Spending is lumpy, so this is a guide, not a promise.
 */
export function forecastSpend(p: { total: number; approved: number; start: Date; end: Date; now: Date }): Forecast {
  const totalDays = Math.max(1, (p.end.getTime() - p.start.getTime()) / DAY_MS);
  const elapsed = Math.min(totalDays, Math.max(1, (p.now.getTime() - p.start.getTime()) / DAY_MS));
  const daysLeft = Math.max(0, (p.end.getTime() - p.now.getTime()) / DAY_MS);
  const dailyAverage = p.approved / elapsed;
  const projectedTotal = p.now >= p.end ? p.approved : dailyAverage * totalDays;

  let runOutDate: Date | null = null;
  if (p.total > 0 && dailyAverage > 0 && p.approved < p.total) {
    const when = new Date(p.now.getTime() + ((p.total - p.approved) / dailyAverage) * DAY_MS);
    if (when < p.end) runOutDate = when;
  } else if (p.total > 0 && p.approved >= p.total) {
    runOutDate = p.now;
  }

  let status: ForecastStatus = 'on-track';
  if (p.total <= 0) status = 'no-budget';
  else if (projectedTotal > p.total) status = 'over';
  else if (projectedTotal > p.total * 0.9) status = 'watch';

  return { status, dailyAverage, projectedTotal, runOutDate, daysLeft };
}

// ───────────────────────── monthly series ─────────────────────────

export interface MonthPoint {
  key: string; // 'YYYY-MM' in IST
  label: string; // 'Oct'
  total: number;
}

const monthLabel = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' });

/** Approved spend per IST month from the semester start to its end, with zero-filled gaps. */
export function monthlySeries(rows: { spentOn: Date; amount: number }[], start: Date, end: Date): MonthPoint[] {
  const key = (d: Date) => toLocalInput(d).slice(0, 7);
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(key(r.spentOn), (totals.get(key(r.spentOn)) ?? 0) + r.amount);

  const points: MonthPoint[] = [];
  let [y, m] = key(start).split('-').map(Number);
  const [ey, em] = key(end).split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    const k = `${y}-${String(m).padStart(2, '0')}`;
    points.push({ key: k, label: monthLabel.format(new Date(Date.UTC(y, m - 1, 15))), total: totals.get(k) ?? 0 });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return points;
}
