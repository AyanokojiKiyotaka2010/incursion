/** Turns archive query results into plain sentences. The numbers come from the database, never the AI. */
import { formatDate } from '@/lib/datetime';
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategoryKey } from '@/lib/expense-constants';
import { inr } from '@/lib/format';

export type ArchiveResult =
  | { kind: 'total'; total: number; count: number }
  | { kind: 'by_category'; rows: { category: ExpenseCategoryKey; total: number }[] }
  | { kind: 'by_club'; rows: { club: string; total: number }[] }
  | { kind: 'top_cost'; rows: { title: string; spent: number }[] }
  | {
      kind: 'events';
      total: number;
      rows: { title: string; date: Date; club: string; attendance: number | null; spent: number | null }[];
    }
  | { kind: 'count'; what: string; value: number }
  | { kind: 'attendance'; total: number; average: number | null; events: number }
  | { kind: 'message'; text: string };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function formatAnswer(result: ArchiveResult): { headline: string; lines: string[] } {
  switch (result.kind) {
    case 'total':
      return {
        headline: result.count === 0 ? 'No approved spending matches.' : `${inr(result.total)} across ${plural(result.count, 'expense')}`,
        lines: [],
      };
    case 'by_category':
      return {
        headline: 'Spending by category',
        lines:
          result.rows.length === 0
            ? ['No approved spending matches.']
            : [...result.rows].sort((a, b) => b.total - a.total).map((r) => `${EXPENSE_CATEGORY_LABEL[r.category]}: ${inr(r.total)}`),
      };
    case 'by_club':
      return {
        headline: 'Spending by club',
        lines:
          result.rows.length === 0
            ? ['No approved spending matches.']
            : [...result.rows].sort((a, b) => b.total - a.total).map((r) => `${r.club}: ${inr(r.total)}`),
      };
    case 'top_cost':
      return {
        headline: 'Most expensive events',
        lines: result.rows.length === 0 ? ['No event spending matches.'] : result.rows.map((r, i) => `${i + 1}. ${r.title}: ${inr(r.spent)}`),
      };
    case 'events':
      return {
        headline: plural(result.total, 'event') + (result.rows.length < result.total ? ` (showing ${result.rows.length})` : ''),
        lines: result.rows.map(
          (r) =>
            `${formatDate(r.date)} · ${r.title} · ${r.club}` +
            (r.attendance !== null ? ` · ${r.attendance} attended` : '') +
            (r.spent !== null && r.spent > 0 ? ` · ${inr(r.spent)}` : ''),
        ),
      };
    case 'count':
      return { headline: `${result.value} ${result.what}`, lines: [] };
    case 'attendance':
      return {
        headline:
          result.events === 0
            ? 'No attendance has been recorded for these events.'
            : `${result.total} people attended across ${plural(result.events, 'event')}`,
        lines: result.average === null ? [] : [`Average: ${Math.round(result.average)} per event`],
      };
    case 'message':
      return { headline: result.text, lines: [] };
  }
}
