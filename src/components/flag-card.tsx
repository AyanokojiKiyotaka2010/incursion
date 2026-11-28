import { decideFlagAction } from '@/app/(app)/review/actions';
import { SeverityBadge } from '@/components/badges';
import { Badge } from '@/components/ui/badge';
import { ExplainConflict } from '@/components/explain-conflict';
import { Button } from '@/components/ui/button';
import { formatDay, formatRange } from '@/lib/datetime';
import type { FlagView } from '@/services/queries';

/** One conflict on an event. CORE gets the decision form while it is still open. */
export function FlagCard({
  flag,
  canDecide = false,
  aiEnabled = false,
}: {
  flag: FlagView;
  canDecide?: boolean;
  aiEnabled?: boolean;
}) {
  const { other } = flag;
  return (
    <div className="space-y-3 rounded-md border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-medium">
            {other.kind === 'BLOCK' ? 'Blackout: ' : 'Clashes with '}
            {other.title}
          </div>
          <div className="text-xs text-muted-foreground">
            {formatRange(other.start, other.end)}
            {other.venue ? ` · ${other.venue}` : ''}
            {other.club ? ` · ${other.club}` : ''}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SeverityBadge severity={flag.severity} />
          {flag.status !== 'OPEN' && (
            <Badge variant="outline">{flag.status === 'ACCEPTED' ? 'Accepted' : 'Resolved'}</Badge>
          )}
        </div>
      </div>

      <ul className="space-y-0.5 text-sm text-muted-foreground">
        {flag.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>

      {aiEnabled && canDecide && flag.status === 'OPEN' && <ExplainConflict flagId={flag.id} />}

      {flag.status !== 'OPEN' && flag.coreNote && (
        <p className="rounded-md bg-muted px-3 py-2 text-sm">
          <span className="font-medium">{flag.decidedBy ?? 'Core team'}</span>
          {flag.decidedAt ? ` on ${formatDay(flag.decidedAt)}` : ''}: {flag.coreNote}
        </p>
      )}

      {flag.status === 'OPEN' && canDecide && (
        <form action={decideFlagAction} className="space-y-2">
          <input type="hidden" name="flagId" value={flag.id} />
          <textarea
            name="note"
            required
            minLength={3}
            maxLength={500}
            rows={2}
            placeholder="Decision note, e.g. different audiences in practice, or agreed to move to 6 PM"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="decision" value="ACCEPTED" size="sm" variant="outline">
              Accept: both can run
            </Button>
            <Button type="submit" name="decision" value="RESOLVED" size="sm" variant="outline">
              Mark resolved
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
