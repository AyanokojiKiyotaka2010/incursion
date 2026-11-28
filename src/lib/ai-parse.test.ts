import { describe, expect, it } from 'vitest';
import {
  extractJson,
  matchVenue,
  normalizeEventDraft,
  normalizeExplanation,
  normalizeQueryPlan,
  normalizeReceiptDraft,
} from './ai-parse';

const venues = [
  { id: 'v1', name: 'Seminar Hall' },
  { id: 'v2', name: 'Main Auditorium' },
  { id: 'v3', name: 'Computer Lab 1' },
];

describe('extractJson', () => {
  it('parses plain JSON, fenced JSON and JSON surrounded by prose', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
    expect(extractJson('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(extractJson('Sure! Here you go: {"a":3} Hope that helps.')).toEqual({ a: 3 });
  });

  it('returns null when there is no JSON', () => {
    expect(extractJson('I cannot help with that')).toBeNull();
  });
});

describe('matchVenue', () => {
  it('matches exact and unambiguous partial names, never guesses', () => {
    expect(matchVenue('seminar hall', venues)).toBe('v1');
    expect(matchVenue('the Auditorium', venues)).toBe('v2');
    expect(matchVenue('Room 12', venues)).toBeUndefined();
    expect(matchVenue(null, venues)).toBeUndefined();
  });
});

describe('normalizeEventDraft', () => {
  it('keeps valid fields, resolves the venue and reports what it filled', () => {
    const { draft, filled } = normalizeEventDraft(
      {
        title: 'React workshop',
        type: 'workshop',
        start: '2026-12-04T17:00:00',
        end: '2026-12-04T19:00',
        venueName: 'Seminar Hall',
        audience: ['y2', 'Y3'],
        expectedAudience: '80',
        plannedBudget: 4500.4,
        description: null,
      },
      venues,
    );
    expect(draft).toEqual({
      title: 'React workshop',
      type: 'WORKSHOP',
      venueId: 'v1',
      start: '2026-12-04T17:00',
      end: '2026-12-04T19:00',
      audience: ['Y2', 'Y3'],
      expectedAudience: 80,
      plannedBudget: 4500,
    });
    expect(filled.includes('venue')).toBe(true);
    expect(filled.includes('description')).toBe(false);
  });

  it('drops nonsense instead of failing: bad type, unknown venue, end before start, Y5', () => {
    const { draft } = normalizeEventDraft(
      { title: 'Hi', type: 'PARTY', start: '2026-12-04T17:00', end: '2026-12-04T16:00', venueName: 'Moon', audience: ['Y5'] },
      venues,
    );
    expect(draft).toEqual({ start: '2026-12-04T17:00' });
  });

  it('ALL replaces other audience tags and non-objects give an empty draft', () => {
    expect(normalizeEventDraft({ audience: ['Y1', 'ALL'] }, venues).draft.audience).toEqual(['ALL']);
    expect(normalizeEventDraft('oops', venues).draft).toEqual({});
  });
});

describe('normalizeReceiptDraft', () => {
  it('cleans amounts and dates and rejects future dates', () => {
    const d = normalizeReceiptDraft(
      { amount: '₹1,250.50', date: '2026-11-20', vendor: ' PrintWorks ', category: 'printing', description: 'Posters', confidence: 'High' },
      '2026-11-27',
    );
    expect(d).toEqual({ amount: 1250.5, date: '2026-11-20', vendor: 'PrintWorks', category: 'PRINTING', description: 'Posters', confidence: 'high' });
    expect(normalizeReceiptDraft({ date: '2027-01-01', amount: -5 }, '2026-11-27')).toEqual({});
  });
});

describe('normalizeExplanation', () => {
  it('requires an explanation and caps the options at three', () => {
    const e = normalizeExplanation({ explanation: 'Two events overlap.', options: ['a', 'b', 'c', 'd', 5] });
    expect(e?.options).toEqual(['a', 'b', 'c']);
    expect(normalizeExplanation({ options: ['a'] })).toBeNull();
    expect(normalizeExplanation(null)).toBeNull();
  });
});

describe('normalizeQueryPlan', () => {
  it('accepts only whitelisted intents and clamps the limit', () => {
    const p = normalizeQueryPlan({ intent: 'spend_by_category', semester: 'previous', category: 'food', eventType: 'nope', limit: 99 });
    expect(p).toEqual({ intent: 'spend_by_category', semester: 'previous', club: null, category: 'FOOD', eventType: null, limit: 10 });
    expect(normalizeQueryPlan({ intent: 'drop table' }).intent).toBe('unsupported');
    expect(normalizeQueryPlan(undefined).intent).toBe('unsupported');
  });
});
