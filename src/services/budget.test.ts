import { describe, expect, it } from 'vitest';
import { alertLevel, budgetAlerts, forecastSpend, monthlySeries } from './budget';

const at = (iso: string) => new Date(`${iso}+05:30`);

describe('alertLevel', () => {
  it('maps usage to the highest level reached', () => {
    expect(alertLevel(10)).toBe(0);
    expect(alertLevel(70)).toBe(70);
    expect(alertLevel(89.9)).toBe(70);
    expect(alertLevel(90)).toBe(90);
    expect(alertLevel(100)).toBe(100);
    expect(alertLevel(140)).toBe(100);
  });
});

describe('budgetAlerts', () => {
  it('reports overall and category alerts, worst first, and skips unallocated categories', () => {
    const alerts = budgetAlerts({
      hasBudget: true,
      total: 10000,
      approved: 7500,
      byCategory: [
        { category: 'FOOD', allocated: 4000, approved: 3800 },
        { category: 'VENUE', allocated: 4000, approved: 1000 },
        { category: 'MISC', allocated: 0, approved: 500 },
      ],
    });
    expect(alerts.map((a) => `${a.key}:${a.level}`)).toEqual(['FOOD:90', 'OVERALL:70']);
  });

  it('returns nothing without a budget', () => {
    expect(budgetAlerts({ hasBudget: false, total: 0, approved: 0, byCategory: [] })).toEqual([]);
  });
});

describe('forecastSpend', () => {
  const start = at('2026-07-20T00:00');
  const end = at('2026-12-18T00:00');

  it('projects the average daily spend to the end of the semester', () => {
    const f = forecastSpend({ total: 50000, approved: 23350, start, end, now: at('2026-11-25T12:00') });
    expect(f.status).toBe('on-track');
    expect(f.projectedTotal > 23350).toBe(true);
    expect(f.projectedTotal < 50000).toBe(true);
    expect(f.runOutDate).toBeNull();
  });

  it('warns and gives a run-out date when the pace is too fast', () => {
    const f = forecastSpend({ total: 30000, approved: 28000, start, end, now: at('2026-11-01T12:00') });
    expect(f.status).toBe('over');
    expect(f.runOutDate !== null).toBe(true);
  });

  it('handles a missing budget and a finished semester', () => {
    expect(forecastSpend({ total: 0, approved: 100, start, end, now: at('2026-10-01T12:00') }).status).toBe('no-budget');
    const done = forecastSpend({ total: 1000, approved: 800, start, end, now: at('2027-01-05T12:00') });
    expect(done.projectedTotal).toBe(800);
    expect(done.daysLeft).toBe(0);
  });
});

describe('monthlySeries', () => {
  it('buckets spend by IST month and fills empty months', () => {
    const series = monthlySeries(
      [
        { spentOn: at('2026-08-12T12:00'), amount: 1200 },
        { spentOn: at('2026-08-25T12:00'), amount: 3800 },
        { spentOn: at('2026-10-06T12:00'), amount: 3500 },
      ],
      at('2026-07-20T00:00'),
      at('2026-12-18T00:00'),
    );
    expect(series).toHaveLength(6);
    expect(series.map((p) => p.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(series[1].total).toBe(5000);
    expect(series[2].total).toBe(0);
    expect(series[3].total).toBe(3500);
    expect(series[1].label).toBe('Aug');
  });
});
