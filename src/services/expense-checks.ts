/** Pure expense logic: duplicate detection and budget aggregation. No DB, fully unit-tested. */
import { startOfLocalDay } from '@/lib/datetime';
import type { ExpenseCategoryKey } from '@/lib/expense-constants';

export type AnomalyFlag = 'DUPLICATE_RECEIPT' | 'POSSIBLE_DUPLICATE';

export interface ExpenseLike {
  amount: number;
  vendor: string | null;
  description: string;
  spentOn: Date;
  receiptHash: string | null;
}

const norm = (v: string | null) => v?.trim().toLowerCase() ?? '';

/**
 * DUPLICATE_RECEIPT: the exact same receipt file was already used.
 * POSSIBLE_DUPLICATE: same amount and (IST) day as another expense, with the same vendor or the same
 * description (a missing vendor never counts as a match).
 */
export function expenseAnomalies(candidate: ExpenseLike, others: ExpenseLike[]): AnomalyFlag[] {
  const flags = new Set<AnomalyFlag>();
  const day = startOfLocalDay(candidate.spentOn).getTime();
  const cents = Math.round(candidate.amount * 100);

  for (const o of others) {
    if (candidate.receiptHash && o.receiptHash === candidate.receiptHash) flags.add('DUPLICATE_RECEIPT');
    const sameDayAndAmount =
      startOfLocalDay(o.spentOn).getTime() === day && Math.round(o.amount * 100) === cents;
    const sameVendor = norm(o.vendor) !== '' && norm(o.vendor) === norm(candidate.vendor);
    const sameDescription = norm(o.description) !== '' && norm(o.description) === norm(candidate.description);
    if (sameDayAndAmount && (sameVendor || sameDescription)) flags.add('POSSIBLE_DUPLICATE');
  }
  return [...flags];
}

export interface SummaryRow {
  category: ExpenseCategoryKey;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  amount: number;
}

export interface CategorySummary {
  category: ExpenseCategoryKey;
  allocated: number;
  approved: number;
  pending: number;
}

/** Rejected expenses never count. Approved counts as spent; pending is shown separately. */
export function aggregate(
  rows: SummaryRow[],
  allocations: Partial<Record<ExpenseCategoryKey, number>>,
  categories: readonly ExpenseCategoryKey[],
) {
  const byCategory: CategorySummary[] = categories.map((category) => ({
    category,
    allocated: allocations[category] ?? 0,
    approved: 0,
    pending: 0,
  }));
  const index = new Map(byCategory.map((c) => [c.category, c]));
  let approved = 0;
  let pending = 0;

  for (const r of rows) {
    const c = index.get(r.category);
    if (!c) continue;
    if (r.status === 'APPROVED') {
      c.approved += r.amount;
      approved += r.amount;
    } else if (r.status === 'PENDING') {
      c.pending += r.amount;
      pending += r.amount;
    }
  }
  return { approved, pending, byCategory };
}
