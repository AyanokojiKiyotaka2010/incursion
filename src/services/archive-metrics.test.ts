import { describe, expect, it } from 'vitest';
import {
  budgetVariance,
  buildHighlights,
  costPerAttendee,
  estimateBudget,
  median,
  rankSimilar,
  similarityScore,
} from './archive-metrics';

describe('per-event metrics', () => {
  it('cost per attendee needs an attendance figure', () => {
    expect(costPerAttendee(9000, 100)).toBe(90);
    expect(costPerAttendee(9000, 0)).toBeNull();
    expect(costPerAttendee(9000, null)).toBeNull();
  });

  it('variance is positive when over budget', () => {
    expect(budgetVariance(10000, 12500)).toEqual({ diff: 2500, pct: 25 });
    expect(budgetVariance(null, 500)).toBeNull();
  });

  it('median handles odd and even counts', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe('learn from the past', () => {
  const target = { type: 'WORKSHOP', audience: ['Y2'], size: 50 };

  it('scores same type, audience and size highest', () => {
    const best = similarityScore(target, { type: 'WORKSHOP', audience: ['Y2'], size: 50 });
    const worse = similarityScore(target, { type: 'SPORTS', audience: ['Y4'], size: 500 });
    expect(best > worse).toBe(true);
  });

  it('ranks by score and drops weak matches', () => {
    const ranked = rankSimilar(target, [
      { id: 'a', type: 'WORKSHOP', audience: ['Y2', 'Y3'], size: 60 },
      { id: 'b', type: 'SPORTS', audience: ['Y4'], size: 400 },
      { id: 'c', type: 'WORKSHOP', audience: ['Y1'], size: 200 },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(['a', 'c']);
  });

  it('estimates a budget range from past spend and ignores zeros', () => {
    const est = estimateBudget([0, 3000, 5000, 9000]);
    expect(est?.basedOn).toBe(3);
    expect(est?.median).toBe(5000);
    expect(est?.low).toBe(4000);
    expect(est?.high).toBe(7000);
    expect(estimateBudget([0, 0])).toBeNull();
  });
});

describe('buildHighlights', () => {
  it('summarises spend, overruns, attendance and conflicts', () => {
    const lines = buildHighlights({
      total: 50000,
      spent: 40000,
      categories: [
        { label: 'Food', allocated: 10000, spent: 12000 },
        { label: 'Venue', allocated: 10000, spent: 4000 },
      ],
      events: [
        { planned: 5000, spent: 6000, expected: 100, attendance: 80 },
        { planned: 5000, spent: 4000, expected: 100, attendance: 120 },
        { planned: null, spent: 0, expected: 0, attendance: null },
      ],
      flags: [{ status: 'ACCEPTED' }, { status: 'RESOLVED' }, { status: 'OPEN' }],
    });
    expect(lines[0].startsWith('Spent')).toBe(true);
    expect(lines.some((l) => l.startsWith('Food exceeded its allocation'))).toBe(true);
    expect(lines.includes('1 of 2 events with a planned budget ran over it.')).toBe(true);
    expect(lines.includes('Attendance averaged 100% of what organizers expected.')).toBe(true);
    expect(lines.some((l) => l.includes('3 scheduling conflicts') && l.includes('1 still open'))).toBe(true);
  });
});
