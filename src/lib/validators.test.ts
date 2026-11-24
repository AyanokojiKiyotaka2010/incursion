import { describe, expect, it } from 'vitest';
import { eventInputSchema, normalizeAudience } from './validators';

const base = {
  title: 'Intro to Rust',
  type: 'WORKSHOP',
  start: '2026-10-14T11:30:00.000Z',
  end: '2026-10-14T13:30:00.000Z',
  venueId: 'venue-1',
  audience: ['Y2'],
  expectedAudience: '40',
};

describe('validators', () => {
  it('normalizeAudience lets ALL win', () => {
    expect(normalizeAudience(['Y1', 'ALL', 'Y1'])).toEqual(['ALL']);
    expect(normalizeAudience(['Y1', 'Y1', 'Y2'])).toEqual(['Y1', 'Y2']);
  });

  it('parses a valid event and coerces numbers', () => {
    const parsed = eventInputSchema.parse(base);
    expect(parsed.expectedAudience).toBe(40);
    expect(parsed.start instanceof Date).toBe(true);
  });

  it('rejects an end before the start', () => {
    expect(() => eventInputSchema.parse({ ...base, end: '2026-10-14T10:00:00.000Z' })).toThrow();
  });

  it('rejects an empty audience', () => {
    expect(() => eventInputSchema.parse({ ...base, audience: [] })).toThrow();
  });

  it('rejects events longer than 12 hours', () => {
    expect(() => eventInputSchema.parse({ ...base, end: '2026-10-15T01:30:00.000Z' })).toThrow();
  });
});
