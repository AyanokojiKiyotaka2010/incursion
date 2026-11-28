import { describe, expect, it } from 'vitest';
import { formatAnswer } from './archive-format';

describe('formatAnswer', () => {
  it('formats totals and handles empty results', () => {
    expect(formatAnswer({ kind: 'total', total: 23350, count: 9 }).headline).toBe('₹23,350 across 9 expenses');
    expect(formatAnswer({ kind: 'total', total: 0, count: 0 }).headline).toBe('No approved spending matches.');
  });

  it('sorts category and club breakdowns from highest to lowest', () => {
    const c = formatAnswer({
      kind: 'by_category',
      rows: [
        { category: 'FOOD', total: 1000 },
        { category: 'VENUE', total: 5000 },
      ],
    });
    expect(c.lines).toEqual(['Venue: ₹5,000', 'Food: ₹1,000']);
    const k = formatAnswer({ kind: 'by_club', rows: [{ club: 'A', total: 1 }, { club: 'B', total: 9 }] });
    expect(k.lines[0]).toBe('B: ₹9');
  });

  it('describes events, attendance and messages', () => {
    const e = formatAnswer({
      kind: 'events',
      total: 3,
      rows: [{ title: 'HackFest', date: new Date('2026-03-07T04:30:00Z'), club: 'Coding Club', attendance: 176, spent: 19200 }],
    });
    expect(e.headline).toBe('3 events (showing 1)');
    expect(e.lines[0]).toBe('7 Mar 2026 · HackFest · Coding Club · 176 attended · ₹19,200');
    expect(formatAnswer({ kind: 'attendance', total: 600, average: 120, events: 5 }).lines[0]).toBe('Average: 120 per event');
    expect(formatAnswer({ kind: 'message', text: 'Nope' }).headline).toBe('Nope');
  });
});
