/**
 * Conflict engine: pure, deterministic, no DB and no AI.
 * The caller loads candidate-relevant events (status != REJECTED/CANCELLED), active slot holds
 * (as pseudo-events) and academic blocks, then calls detectConflicts().
 *
 * Severity rules
 *  HIGH   : same venue + time overlap, or event falls inside an academic block for a shared audience
 *  MEDIUM : time overlap + shared audience + same event type (e.g. two technical events at 5-7 PM)
 *  LOW    : time overlap + shared audience but different type, or a turnaround/travel buffer breach
 *           (same venue or shared audience, gap shorter than bufferMin)
 * A pair of events produces at most one Conflict; its severity is the highest of its reasons.
 */

export type EventType = 'TECHNICAL' | 'CULTURAL' | 'SPORTS' | 'SOCIAL' | 'WORKSHOP' | 'OTHER';
export type Severity = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Slot {
  start: Date;
  end: Date;
}

export interface EventLike extends Slot {
  id: string;
  title: string;
  type: EventType;
  venueId: string; // '' = venue not decided yet
  audience: string[]; // tags; "ALL" matches everything
  expectedAudience?: number;
}

export interface BlockLike extends Slot {
  id: string;
  title: string;
  audience: string[];
}

export interface Conflict {
  withId: string;
  withKind: 'EVENT' | 'BLOCK';
  severity: Severity;
  reasons: string[];
}

export interface ConflictConfig {
  /** Minimum gap between events at the same venue / for the same audience, in minutes. */
  bufferMin: number;
}

export const DEFAULT_CONFIG: ConflictConfig = { bufferMin: 30 };

export const SEVERITY_RANK: Record<Severity, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };

const MIN_MS = 60_000;

export type TimeRelation = 'OVERLAP' | 'BUFFER' | 'NONE';

/** OVERLAP: ranges intersect. BUFFER: no overlap but the gap is under bufferMin. NONE otherwise. */
export function timeRelation(a: Slot, b: Slot, bufferMin: number): TimeRelation {
  const as = a.start.getTime();
  const ae = a.end.getTime();
  const bs = b.start.getTime();
  const be = b.end.getTime();
  if (as < be && ae > bs) return 'OVERLAP';
  const gap = Math.max(as - be, bs - ae);
  return gap < bufferMin * MIN_MS ? 'BUFFER' : 'NONE';
}

/** Audience tags both sides care about. "ALL" matches every tag on the other side. */
export function sharedAudience(a: string[], b: string[]): string[] {
  const A = new Set(a);
  const B = new Set(b);
  if (A.has('ALL') && B.has('ALL')) return ['ALL'];
  if (A.has('ALL')) return [...B];
  if (B.has('ALL')) return [...A];
  return [...A].filter((tag) => B.has(tag));
}

interface Hit {
  severity: Severity;
  reason: string;
}

function merge(withId: string, withKind: Conflict['withKind'], hits: Hit[]): Conflict | null {
  if (hits.length === 0) return null;
  const severity = hits.reduce<Severity>(
    (max, h) => (SEVERITY_RANK[h.severity] > SEVERITY_RANK[max] ? h.severity : max),
    'LOW',
  );
  return { withId, withKind, severity, reasons: hits.map((h) => h.reason) };
}

function compareEvents(c: EventLike, o: EventLike, cfg: ConflictConfig): Conflict | null {
  const rel = timeRelation(c, o, cfg.bufferMin);
  if (rel === 'NONE') return null;

  const sameVenue = c.venueId !== '' && c.venueId === o.venueId;
  const shared = sharedAudience(c.audience, o.audience);
  const hits: Hit[] = [];

  if (rel === 'OVERLAP') {
    if (sameVenue) {
      hits.push({ severity: 'HIGH', reason: `Venue is already booked by "${o.title}" at that time` });
    }
    if (shared.length > 0) {
      const sameType = c.type === o.type;
      hits.push({
        severity: sameType ? 'MEDIUM' : 'LOW',
        reason: sameType
          ? `Overlaps "${o.title}" for the same audience (${shared.join(', ')}), both ${c.type.toLowerCase()}`
          : `Overlaps "${o.title}" for the same audience (${shared.join(', ')})`,
      });
    }
  } else {
    if (sameVenue) {
      hits.push({
        severity: 'LOW',
        reason: `Less than ${cfg.bufferMin} min turnaround at the same venue next to "${o.title}"`,
      });
    }
    if (shared.length > 0) {
      hits.push({
        severity: 'LOW',
        reason: `Back-to-back with "${o.title}" for ${shared.join(', ')} (under ${cfg.bufferMin} min to move)`,
      });
    }
  }

  return merge(o.id, 'EVENT', hits);
}

function compareBlock(c: EventLike, b: BlockLike): Conflict | null {
  if (timeRelation(c, b, 0) !== 'OVERLAP') return null;
  const shared = sharedAudience(c.audience, b.audience);
  if (shared.length === 0) return null;
  return merge(b.id, 'BLOCK', [
    { severity: 'HIGH', reason: `Falls during "${b.title}" (${shared.join(', ')})` },
  ]);
}

/** All conflicts for `candidate`, highest severity first. The candidate itself is ignored (edit case). */
export function detectConflicts(
  candidate: EventLike,
  existing: EventLike[],
  blocks: BlockLike[] = [],
  cfg: ConflictConfig = DEFAULT_CONFIG,
): Conflict[] {
  const out: Conflict[] = [];
  for (const o of existing) {
    if (o.id === candidate.id) continue;
    const c = compareEvents(candidate, o, cfg);
    if (c) out.push(c);
  }
  for (const b of blocks) {
    const c = compareBlock(candidate, b);
    if (c) out.push(c);
  }
  return out.sort(
    (x, y) => SEVERITY_RANK[y.severity] - SEVERITY_RANK[x.severity] || x.withId.localeCompare(y.withId),
  );
}

export function topSeverity(conflicts: Conflict[]): Severity | null {
  return conflicts.reduce<Severity | null>(
    (max, c) => (max === null || SEVERITY_RANK[c.severity] > SEVERITY_RANK[max] ? c.severity : max),
    null,
  );
}

/** Store event pairs in a stable order so one pair never yields two ConflictFlag rows. */
export function canonicalPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function capacityWarning(expected: number, capacity: number, venueName = 'venue'): string | null {
  if (expected > capacity) return `Expected audience (${expected}) exceeds ${venueName} capacity (${capacity})`;
  if (capacity > 0 && expected >= capacity * 0.9) return `Expected audience is near ${venueName} capacity (${capacity})`;
  return null;
}
