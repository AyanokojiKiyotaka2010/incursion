import { describe, expect, it } from 'vitest';
import {
  canonicalPair,
  capacityWarning,
  detectConflicts,
  sharedAudience,
  topSeverity,
  type BlockLike,
  type EventLike,
} from './conflicts';
import { findBestSlots } from './slots';

const at = (iso: string) => new Date(`${iso}+05:30`); // IST

const ev = (over: Partial<EventLike> & Pick<EventLike, 'id' | 'start' | 'end'>): EventLike => ({
  title: over.id,
  type: 'TECHNICAL',
  venueId: 'hall-a',
  audience: ['Y2'],
  ...over,
});

describe('sharedAudience', () => {
  it('matches identical tags', () => expect(sharedAudience(['Y2', 'CSE'], ['CSE'])).toEqual(['CSE']));
  it('ALL matches everything', () => expect(sharedAudience(['ALL'], ['Y3'])).toEqual(['Y3']));
  it('both ALL', () => expect(sharedAudience(['ALL'], ['ALL'])).toEqual(['ALL']));
  it('disjoint tags', () => expect(sharedAudience(['Y1'], ['Y4'])).toEqual([]));
});

describe('detectConflicts', () => {
  const existing = [ev({ id: 'hackathon', start: at('2026-10-12T17:00'), end: at('2026-10-12T19:00') })];

  it('MEDIUM: two technical events 5-7 PM, same audience, different venues', () => {
    const c = ev({ id: 'new', venueId: 'hall-b', start: at('2026-10-12T17:00'), end: at('2026-10-12T19:00') });
    const res = detectConflicts(c, existing);
    expect(res).toHaveLength(1);
    expect(res[0].severity).toBe('MEDIUM');
    expect(res[0].withId).toBe('hackathon');
  });

  it('LOW: overlap, same audience, different types', () => {
    const c = ev({ id: 'new', type: 'CULTURAL', venueId: 'hall-b', start: at('2026-10-12T17:30'), end: at('2026-10-12T19:30') });
    expect(topSeverity(detectConflicts(c, existing))).toBe('LOW');
  });

  it('HIGH: same venue and overlapping time', () => {
    const c = ev({ id: 'new', audience: ['Y4'], start: at('2026-10-12T18:00'), end: at('2026-10-12T20:00') });
    const res = detectConflicts(c, existing);
    expect(res[0].severity).toBe('HIGH');
  });

  it('no conflict when time overlaps but venue and audience differ', () => {
    const c = ev({ id: 'new', venueId: 'hall-b', audience: ['Y4'], start: at('2026-10-12T17:00'), end: at('2026-10-12T19:00') });
    expect(detectConflicts(c, existing)).toEqual([]);
  });

  it('LOW: buffer breach at the same venue', () => {
    const c = ev({ id: 'new', audience: ['Y4'], start: at('2026-10-12T19:15'), end: at('2026-10-12T21:00') });
    const res = detectConflicts(c, existing);
    expect(res).toHaveLength(1);
    expect(res[0].severity).toBe('LOW');
  });

  it('no buffer conflict when gap equals bufferMin', () => {
    const c = ev({ id: 'new', audience: ['Y4'], start: at('2026-10-12T19:30'), end: at('2026-10-12T21:00') });
    expect(detectConflicts(c, existing)).toEqual([]);
  });

  it('ignores itself when editing', () => {
    const self = existing[0];
    expect(detectConflicts(self, existing)).toEqual([]);
  });

  it('HIGH: falls inside a blackout block for ALL', () => {
    const blocks: BlockLike[] = [
      { id: 'mid-sem', title: 'Mid-sem exams', audience: ['ALL'], start: at('2026-10-14T09:00'), end: at('2026-10-14T17:00') },
    ];
    const c = ev({ id: 'new', start: at('2026-10-14T10:00'), end: at('2026-10-14T12:00') });
    const res = detectConflicts(c, [], blocks);
    expect(res[0]).toMatchObject({ withKind: 'BLOCK', severity: 'HIGH' });
  });

  it('merges reasons into one conflict per pair, using the highest severity', () => {
    const c = ev({ id: 'new', start: at('2026-10-12T17:00'), end: at('2026-10-12T19:00') });
    const res = detectConflicts(c, existing);
    expect(res).toHaveLength(1);
    expect(res[0].severity).toBe('HIGH');
    expect(res[0].reasons.length).toBe(2);
  });
});

describe('helpers', () => {
  it('canonicalPair is order independent', () => expect(canonicalPair('b', 'a')).toEqual(canonicalPair('a', 'b')));
  it('capacityWarning', () => {
    expect(capacityWarning(150, 100, 'Seminar Hall')).toMatch(/exceeds/);
    expect(capacityWarning(95, 100)).toMatch(/near/);
    expect(capacityWarning(40, 100)).toBeNull();
  });
});

describe('findBestSlots', () => {
  const busy = [ev({ id: 'hackathon', start: at('2026-10-12T17:00'), end: at('2026-10-12T19:00') })];
  const base = {
    durationMin: 120,
    audience: ['Y2'],
    type: 'TECHNICAL' as const,
    venueId: 'hall-b',
    existing: busy,
  };

  it('never suggests a slot that overlaps the busy event', () => {
    const res = findBestSlots({ ...base, windowStart: at('2026-10-12T00:00'), windowEnd: at('2026-10-13T00:00') });
    expect(res.length).toBeGreaterThan(0);
    for (const r of res) {
      const clear = r.end <= at('2026-10-12T17:00') || r.start >= at('2026-10-12T19:00');
      expect(clear).toBe(true);
    }
  });

  it('prefers a clean preferred-window slot on the next day', () => {
    const res = findBestSlots({ ...base, windowStart: at('2026-10-12T00:00'), windowEnd: at('2026-10-14T00:00') });
    expect(res[0].score).toBe(100);
    expect(res[0].start.getTime()).toBe(at('2026-10-13T16:00').getTime());
  });

  it('returns at most `limit` slots, spaced apart', () => {
    const res = findBestSlots({ ...base, windowStart: at('2026-10-12T00:00'), windowEnd: at('2026-10-16T00:00'), limit: 3 });
    expect(res.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < res.length; i++) {
      expect(Math.abs(res[i].start.getTime() - res[i - 1].start.getTime())).toBeGreaterThanOrEqual(2 * 3_600_000);
    }
  });

  it('skips blackout periods', () => {
    const blocks: BlockLike[] = [
      { id: 'holiday', title: 'Holiday', audience: ['ALL'], start: at('2026-10-13T00:00'), end: at('2026-10-14T00:00') },
    ];
    const res = findBestSlots({ ...base, blocks, windowStart: at('2026-10-12T00:00'), windowEnd: at('2026-10-14T00:00') });
    for (const r of res) {
      expect(r.start < at('2026-10-13T00:00') || r.start >= at('2026-10-14T00:00')).toBe(true);
    }
  });
});
