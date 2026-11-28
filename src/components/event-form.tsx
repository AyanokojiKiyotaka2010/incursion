'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConflictList } from '@/components/conflict-list';
import { InsightsPanel } from '@/components/insights-panel';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { EventDraft } from '@/lib/ai-parse';
import type { CheckResponse } from '@/lib/check-types';
import {
  AUDIENCE_LABEL,
  AUDIENCE_OPTIONS,
  EVENT_TYPE_LABEL,
  EVENT_TYPES,
} from '@/lib/constants';
import { formatRange, parseLocalInput, toLocalInput } from '@/lib/datetime';
import { cn } from '@/lib/utils';

export interface EventFormInitial {
  id: string;
  title: string;
  description: string;
  type: string;
  clubId: string;
  venueId: string;
  start: string; // IST 'YYYY-MM-DDTHH:mm'
  end: string;
  audience: string[];
  expectedAudience: number;
  plannedBudget: number | null;
}

interface Props {
  venues: { id: string; name: string; capacity: number }[];
  clubs: { id: string; name: string }[];
  canChooseClub: boolean;
  defaultClubId: string;
  initial?: EventFormInitial;
  defaultStart?: string;
  defaultEnd?: string;
  /** Values suggested by the AI assist. They only pre-fill the form; nothing is submitted. */
  draft?: EventDraft;
}

const selectClass =
  'h-9 w-full rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

export function EventForm({
  venues,
  clubs,
  canChooseClub,
  defaultClubId,
  initial,
  defaultStart = '',
  defaultEnd = '',
  draft,
}: Props) {
  const router = useRouter();

  const [title, setTitle] = useState(initial?.title ?? draft?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? draft?.description ?? '');
  const [type, setType] = useState(initial?.type ?? draft?.type ?? 'TECHNICAL');
  const [clubId, setClubId] = useState(initial?.clubId ?? defaultClubId);
  const [venueId, setVenueId] = useState(initial?.venueId ?? draft?.venueId ?? '');
  const [start, setStart] = useState(initial?.start ?? draft?.start ?? defaultStart);
  const [end, setEnd] = useState(initial?.end ?? draft?.end ?? defaultEnd);
  const [audience, setAudience] = useState<string[]>(initial?.audience ?? draft?.audience ?? []);
  const [expected, setExpected] = useState(
    initial ? String(initial.expectedAudience) : draft?.expectedAudience !== undefined ? String(draft.expectedAudience) : '',
  );
  const [budget, setBudget] = useState(
    initial?.plannedBudget != null
      ? String(initial.plannedBudget)
      : draft?.plannedBudget !== undefined
        ? String(draft.plannedBudget)
        : '',
  );

  const [check, setCheck] = useState<CheckResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const ready =
    !!venueId &&
    !!start &&
    !!end &&
    audience.length > 0 &&
    parseLocalInput(end).getTime() > parseLocalInput(start).getTime();

  // Live conflict check, debounced so typing does not hammer the API.
  useEffect(() => {
    if (!ready) {
      setCheck(null);
      setChecking(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setChecking(true);
      try {
        const res = await fetch('/api/events/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type,
            start: parseLocalInput(start).toISOString(),
            end: parseLocalInput(end).toISOString(),
            venueId,
            audience,
            expectedAudience: Number(expected) || 0,
            excludeEventId: initial?.id,
          }),
          signal: controller.signal,
        });
        setCheck(res.ok ? ((await res.json()) as CheckResponse) : null);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setCheck(null);
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ready, type, start, end, venueId, audience, expected, initial?.id]);

  function toggleAudience(tag: string) {
    setAudience((current) => {
      if (tag === 'ALL') return current.includes('ALL') ? [] : ['ALL'];
      const withoutAll = current.filter((t) => t !== 'ALL');
      return withoutAll.includes(tag) ? withoutAll.filter((t) => t !== tag) : [...withoutAll, tag];
    });
  }

  function onStartChange(value: string) {
    setStart(value);
    // Suggest a two-hour slot when the end has not been chosen yet.
    if (value && !end) {
      setEnd(toLocalInput(new Date(parseLocalInput(value).getTime() + 2 * 3_600_000)));
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(initial ? `/api/events/${initial.id}` : '/api/events', {
        method: initial ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: description || undefined,
          type,
          clubId: canChooseClub ? clubId || undefined : undefined,
          venueId,
          start: parseLocalInput(start).toISOString(),
          end: parseLocalInput(end).toISOString(),
          audience,
          expectedAudience: Number(expected) || 0,
          plannedBudget: budget === '' ? undefined : Number(budget),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Could not save the event');
        return;
      }
      router.push(`/events/${data.id}`);
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="title">Title</Label>
          <Input id="title" required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="type">Type</Label>
            <select id="type" className={selectClass} value={type} onChange={(e) => setType(e.target.value)}>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {EVENT_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          {canChooseClub && (
            <div className="space-y-1.5">
              <Label htmlFor="club">Club</Label>
              <select id="club" className={selectClass} value={clubId} onChange={(e) => setClubId(e.target.value)}>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="venue">Venue</Label>
          <select id="venue" required className={selectClass} value={venueId} onChange={(e) => setVenueId(e.target.value)}>
            <option value="">Choose a venue</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} · {v.capacity} seats
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="start">Starts (IST)</Label>
            <Input id="start" type="datetime-local" required value={start} onChange={(e) => onStartChange(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="end">Ends (IST)</Label>
            <Input id="end" type="datetime-local" required value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label>Audience</Label>
          <div className="flex flex-wrap gap-2">
            {AUDIENCE_OPTIONS.map((tag) => {
              const on = audience.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleAudience(tag)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm transition-colors',
                    on ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent',
                  )}
                >
                  {AUDIENCE_LABEL[tag]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="expected">Expected attendance</Label>
            <Input id="expected" type="number" min={0} value={expected} onChange={(e) => setExpected(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="budget">Planned budget (₹, optional)</Label>
            <Input id="budget" type="number" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="description">Description (optional)</Label>
          <Textarea id="description" rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" disabled={submitting || !ready}>
          {submitting ? 'Saving…' : initial ? 'Save changes' : 'Submit for review'}
        </Button>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <Card className="space-y-4 p-5">
          <h2 className="text-sm font-semibold">Conflict check</h2>

          {!ready && (
            <p className="text-sm text-muted-foreground">
              Pick a venue, a time range and an audience to check for clashes as you go.
            </p>
          )}
          {ready && checking && !check && <p className="text-sm text-muted-foreground">Checking…</p>}

          {ready && check && (
            <div className={cn('space-y-4', checking && 'opacity-60')}>
              {check.conflicts.length === 0 ? (
                <p className="text-sm text-emerald-700 dark:text-emerald-400">No clashes found for this slot.</p>
              ) : (
                <>
                  <ConflictList conflicts={check.conflicts} />
                  <p className="text-xs text-muted-foreground">
                    You can still submit. The core team reviews every flagged clash and decides.
                  </p>
                </>
              )}

              {check.capacityWarning && (
                <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
                  {check.capacityWarning}
                </p>
              )}

              {check.suggestions.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Better slots
                  </h3>
                  <ul className="space-y-2">
                    {check.suggestions.map((s) => (
                      <li key={s.start} className="flex items-center justify-between gap-3 rounded-md border p-2.5">
                        <div className="min-w-0 text-xs">
                          <div className="font-medium">{formatRange(s.start, s.end)}</div>
                          <div className="truncate text-muted-foreground">
                            Score {s.score} · {s.reasons[0]}
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setStart(toLocalInput(s.start));
                            setEnd(toLocalInput(s.end));
                          }}
                        >
                          Use
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </Card>

        <InsightsPanel
          type={type}
          audience={audience}
          expected={expected}
          onUseEstimate={(amount) => setBudget(String(amount))}
        />
      </aside>
    </form>
  );
}
