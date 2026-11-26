/** Pure archive logic: per-event metrics, "learn from the past" ranking and report highlights. */
import { inr } from '@/lib/format';
import { sharedAudience } from './conflicts';

export function costPerAttendee(spent: number, attendance: number | null | undefined): number | null {
  if (!attendance || attendance <= 0) return null;
  return spent / attendance;
}

/** Positive diff means the event spent more than planned. */
export function budgetVariance(planned: number | null, spent: number): { diff: number; pct: number } | null {
  if (planned === null || planned <= 0) return null;
  return { diff: spent - planned, pct: ((spent - planned) / planned) * 100 };
}

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function median(values: number[]): number {
  return quantile([...values].sort((a, b) => a - b), 0.5);
}

// ───────────────────────── learn from the past ─────────────────────────

export interface SimilarityTarget {
  type: string;
  audience: string[];
  size: number;
}

export interface PastEventLike extends SimilarityTarget {
  id: string;
}

/** Type match dominates, then audience overlap, then how close the crowd size is. */
export function similarityScore(target: SimilarityTarget, c: SimilarityTarget): number {
  let score = 0;
  if (c.type === target.type) score += 5;
  const shared = sharedAudience(target.audience, c.audience).length;
  if (shared > 0) score += 2 + Math.min(shared, 3) * 0.5;
  if (target.size > 0 && c.size > 0) {
    score += (Math.min(target.size, c.size) / Math.max(target.size, c.size)) * 3;
  }
  return score;
}

export function rankSimilar<T extends PastEventLike>(
  target: SimilarityTarget,
  candidates: T[],
  limit = 5,
  minScore = 5,
): (T & { score: number })[] {
  return candidates
    .map((c) => ({ ...c, score: similarityScore(target, c) }))
    .filter((c) => c.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function estimateBudget(
  spends: number[],
): { median: number; low: number; high: number; basedOn: number } | null {
  const vals = spends.filter((v) => v > 0).sort((a, b) => a - b);
  if (vals.length === 0) return null;
  return { median: quantile(vals, 0.5), low: quantile(vals, 0.25), high: quantile(vals, 0.75), basedOn: vals.length };
}

// ───────────────────────── report highlights ─────────────────────────

export interface HighlightInput {
  total: number | null;
  spent: number | null;
  categories: { label: string; allocated: number; spent: number }[];
  events: { planned: number | null; spent: number; expected: number; attendance: number | null }[];
  flags: { status: 'OPEN' | 'ACCEPTED' | 'RESOLVED' }[];
}

/** Plain-language takeaways for the handover report, all computed from the numbers. */
export function buildHighlights(i: HighlightInput): string[] {
  const out: string[] = [];

  if (i.total && i.total > 0 && i.spent !== null) {
    out.push(`Spent ${inr(i.spent)} of ${inr(i.total)} (${Math.round((i.spent / i.total) * 100)}% of the budget).`);
  }

  for (const c of i.categories) {
    if (c.allocated > 0 && c.spent > c.allocated) {
      out.push(`${c.label} exceeded its allocation by ${inr(c.spent - c.allocated)}.`);
    }
  }

  const budgeted = i.events.filter((e) => e.planned !== null && e.planned > 0);
  const over = budgeted.filter((e) => e.spent > (e.planned ?? 0));
  if (budgeted.length > 0) {
    out.push(`${over.length} of ${budgeted.length} events with a planned budget ran over it.`);
  }

  const rated = i.events.filter((e) => e.attendance !== null && e.expected > 0);
  if (rated.length > 0) {
    const avg = rated.reduce((sum, e) => sum + (e.attendance ?? 0) / e.expected, 0) / rated.length;
    out.push(`Attendance averaged ${Math.round(avg * 100)}% of what organizers expected.`);
  }

  if (i.flags.length > 0) {
    const n = (s: string) => i.flags.filter((f) => f.status === s).length;
    const open = n('OPEN');
    out.push(
      `${i.flags.length} scheduling conflicts were flagged: ${n('ACCEPTED')} accepted, ${n('RESOLVED')} resolved` +
        `${open > 0 ? `, ${open} still open` : ''}.`,
    );
  }

  return out;
}
