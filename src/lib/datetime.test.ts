import { describe, expect, it } from 'vitest';
import { formatRange, parseLocalInput, startOfLocalDay, toLocalInput } from './datetime';

describe('datetime (IST)', () => {
  it('parses a datetime-local value as IST', () => {
    expect(parseLocalInput('2026-10-14T17:00').toISOString()).toBe('2026-10-14T11:30:00.000Z');
  });

  it('round-trips through toLocalInput', () => {
    expect(toLocalInput(parseLocalInput('2026-10-14T17:00'))).toBe('2026-10-14T17:00');
    expect(toLocalInput('2026-10-14T20:30:00.000Z')).toBe('2026-10-15T02:00');
  });

  it('finds IST midnight', () => {
    expect(startOfLocalDay(new Date('2026-10-14T20:30:00Z')).toISOString()).toBe('2026-10-14T18:30:00.000Z');
  });

  it('formats a same-day range with an en dash', () => {
    const r = formatRange(parseLocalInput('2026-10-14T17:00'), parseLocalInput('2026-10-14T19:00'));
    expect(r).toMatch(/–/);
  });
});
