import { describe, expect, it } from 'vitest';
import { buildDigest, escapeHtml } from './digest-builder';

const empty = {
  pendingEvents: 0,
  openConflicts: { HIGH: 0, MEDIUM: 0, LOW: 0 },
  pendingExpenses: { count: 0, amount: 0 },
  soon: [],
  budgetAlerts: [],
};

describe('buildDigest', () => {
  it('has no content when nothing needs attention', () => {
    const d = buildDigest(empty);
    expect(d.hasContent).toBe(false);
    expect(d.lines).toHaveLength(0);
  });

  it('summarises pending work with correct plurals', () => {
    const d = buildDigest({
      ...empty,
      pendingEvents: 1,
      openConflicts: { HIGH: 2, MEDIUM: 1, LOW: 0 },
      pendingExpenses: { count: 2, amount: 4500 },
      budgetAlerts: [{ label: 'Food', level: 90 }],
    });
    expect(d.hasContent).toBe(true);
    expect(d.lines[0]).toBe('1 event awaiting review');
    expect(d.lines[1]).toBe('3 open conflicts (2 high)');
    expect(d.lines[2].startsWith('2 expenses awaiting approval')).toBe(true);
    expect(d.lines[3]).toBe('Food is at 90% of its budget');
  });

  it('escapes user-controlled text in the email HTML', () => {
    const d = buildDigest({ ...empty, soon: [{ title: '<script>alert(1)</script>' }] });
    expect(d.html.includes('<script>')).toBe(false);
    expect(escapeHtml('a&b')).toBe('a&amp;b');
  });
});
