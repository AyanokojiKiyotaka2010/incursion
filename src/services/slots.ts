/**
 * Best-slot finder: scans a date window in fixed steps, runs the conflict engine on each candidate
 * and returns the top few slots with a 0-100 score and plain-language reasons.
 * Fully deterministic (no AI), so every suggestion is explainable.
 *
 * Scoring (start at 100)
 *   any HIGH conflict          -> slot discarded
 *   each MEDIUM conflict       -> -40
 *   each LOW conflict          -> -15
 *   outside preferred hours    -> -10
 *   within 24h of a block      -> -10 (e.g. the day before an exam, for a shared audience)
 */

import {
  DEFAULT_CONFIG,
  detectConflicts,
  sharedAudience,
  type BlockLike,
  type ConflictConfig,
  type EventLike,
  type EventType,
} from './conflicts';

export interface FindSlotsParams {
  durationMin: number;
  audience: string[];
  type: EventType;
  venueId?: string;
  existing: EventLike[]; // verified/pending events + active holds (as pseudo-events)
  blocks?: BlockLike[];
  windowStart: Date; // usually "now"
  windowEnd: Date;
  config?: ConflictConfig;
  stepMin?: number; // default 30
  dayStartHour?: number; // local hour, default 9
  dayEndHour?: number; // local hour, default 20 (events must end by then)
  utcOffsetMin?: number; // default 330 (IST)
  weekdays?: number[]; // allowed local weekdays, 0 = Sunday. Default all
  preferredFromHour?: number; // default 16
  preferredToHour?: number; // default 19 (start hour < this)
  limit?: number; // default 3
}

export interface SlotSuggestion {
  start: Date;
  end: Date;
  score: number;
  reasons: string[];
}

const MIN_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function findBestSlots(p: FindSlotsParams): SlotSuggestion[] {
  const cfg = p.config ?? DEFAULT_CONFIG;
  const step = p.stepMin ?? 30;
  const dayStartMin = (p.dayStartHour ?? 9) * 60;
  const dayEndMin = (p.dayEndHour ?? 20) * 60;
  const offset = (p.utcOffsetMin ?? 330) * MIN_MS;
  const prefFrom = p.preferredFromHour ?? 16;
  const prefTo = p.preferredToHour ?? 19;
  const limit = p.limit ?? 3;
  const blocks = p.blocks ?? [];

  // First local midnight on or before windowStart, encoded as a UTC timestamp.
  const local = new Date(p.windowStart.getTime() + offset);
  let localDay = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());

  const scored: SlotSuggestion[] = [];

  for (; ; localDay += DAY_MS) {
    const dayBaseUtc = localDay - offset; // the real instant of local midnight
    if (dayBaseUtc + dayStartMin * MIN_MS >= p.windowEnd.getTime()) break;

    const weekday = new Date(localDay).getUTCDay();
    if (p.weekdays && !p.weekdays.includes(weekday)) continue;

    for (let m = dayStartMin; m + p.durationMin <= dayEndMin; m += step) {
      const start = new Date(dayBaseUtc + m * MIN_MS);
      const end = new Date(start.getTime() + p.durationMin * MIN_MS);
      if (start < p.windowStart || end > p.windowEnd) continue;

      const candidate: EventLike = {
        id: '__candidate__',
        title: 'Candidate',
        type: p.type,
        venueId: p.venueId ?? '',
        audience: p.audience,
        start,
        end,
      };

      const conflicts = detectConflicts(candidate, p.existing, p.blocks, cfg);
      if (conflicts.some((c) => c.severity === 'HIGH')) continue;

      let score = 100;
      const reasons: string[] = [];

      for (const c of conflicts) {
        score -= c.severity === 'MEDIUM' ? 40 : 15;
        reasons.push(...c.reasons);
      }

      const startHour = m / 60;
      if (startHour >= prefFrom && startHour < prefTo) {
        reasons.push('Preferred time window (after classes)');
      } else {
        score -= 10;
        reasons.push('Outside the preferred time window');
      }

      const nearBlock = blocks.find(
        (b) =>
          sharedAudience(p.audience, b.audience).length > 0 &&
          ((b.start.getTime() >= end.getTime() && b.start.getTime() - end.getTime() <= DAY_MS) ||
            (start.getTime() >= b.end.getTime() && start.getTime() - b.end.getTime() <= DAY_MS)),
      );
      if (nearBlock) {
        score -= 10;
        reasons.push(`Within 24h of "${nearBlock.title}"`);
      }

      if (conflicts.length === 0) reasons.unshift('No clashes with any event');

      scored.push({ start, end, score: Math.max(0, score), reasons });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.start.getTime() - b.start.getTime());

  // Greedy pick: skip near-duplicates (starts within two hours of an already picked slot).
  const picked: SlotSuggestion[] = [];
  for (const s of scored) {
    const tooClose = picked.some((x) => Math.abs(x.start.getTime() - s.start.getTime()) < 2 * HOUR_MS);
    if (!tooClose) picked.push(s);
    if (picked.length === limit) break;
  }
  return picked;
}
