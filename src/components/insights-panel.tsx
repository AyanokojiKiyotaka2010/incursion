'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatDate } from '@/lib/datetime';
import { inr } from '@/lib/format';

interface Insights {
  similar: {
    id: string;
    title: string;
    start: string;
    attendance: number | null;
    expected: number;
    spent: number;
    planned: number | null;
    costPerAttendee: number | null;
    conflicts: number;
    tip: string | null;
    wentWrong: string | null;
  }[];
  estimate: { median: number; low: number; high: number; basedOn: number } | null;
}

/** "Learn from the past": what similar finished events cost and what their organizers learned. */
export function InsightsPanel({
  type,
  audience,
  expected,
  onUseEstimate,
}: {
  type: string;
  audience: string[];
  expected: string;
  onUseEstimate: (amount: number) => void;
}) {
  const [data, setData] = useState<Insights | null>(null);

  useEffect(() => {
    if (audience.length === 0) {
      setData(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/events/insights', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type, audience, expectedAudience: Number(expected) || 0 }),
          signal: controller.signal,
        });
        setData(res.ok ? ((await res.json()) as Insights) : null);
      } catch {
        /* ignore aborted or failed requests */
      }
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [type, audience, expected]);

  if (!data) return null;

  return (
    <Card className="space-y-4 p-5">
      <h2 className="text-sm font-semibold">Learn from the past</h2>

      {data.similar.length === 0 ? (
        <p className="text-sm text-muted-foreground">No similar finished events in the archive yet.</p>
      ) : (
        <>
          {data.estimate && (
            <div className="space-y-2 rounded-md bg-muted px-3 py-3">
              <p className="text-sm">
                Similar events cost about <span className="font-semibold">{inr(data.estimate.median)}</span>
                {data.estimate.basedOn > 1 && (
                  <span className="text-muted-foreground">
                    {' '}
                    (typically {inr(data.estimate.low)} to {inr(data.estimate.high)}, from {data.estimate.basedOn} events)
                  </span>
                )}
                .
              </p>
              <Button type="button" size="sm" variant="outline" onClick={() => onUseEstimate(data.estimate!.median)}>
                Use as planned budget
              </Button>
            </div>
          )}

          <ul className="space-y-3">
            {data.similar.map((s) => (
              <li key={s.id} className="space-y-1 text-sm">
                <div className="font-medium">{s.title}</div>
                <div className="text-xs text-muted-foreground">
                  {formatDate(s.start)} · {s.attendance ?? s.expected} {s.attendance ? 'attended' : 'expected'}
                  {s.spent > 0 ? ` · spent ${inr(s.spent)}` : ''}
                  {s.costPerAttendee !== null ? ` · ${inr(Math.round(s.costPerAttendee))} per head` : ''}
                  {s.conflicts > 0 ? ` · ${s.conflicts} conflict${s.conflicts === 1 ? '' : 's'}` : ''}
                </div>
                {s.wentWrong && <p className="text-xs text-muted-foreground">Went wrong: {s.wentWrong}</p>}
                {s.tip && <p className="text-xs">Advice: {s.tip}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
