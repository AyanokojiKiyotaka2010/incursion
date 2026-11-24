import { SeverityBadge } from '@/components/badges';
import type { ConflictView } from '@/lib/check-types';
import { formatRange } from '@/lib/datetime';

/** Conflicts found by the live check (used inside the event form). */
export function ConflictList({ conflicts }: { conflicts: ConflictView[] }) {
  return (
    <ul className="space-y-3">
      {conflicts.map((c) => (
        <li key={`${c.withKind}-${c.withId}`} className="space-y-1.5 rounded-md border p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 text-sm font-medium">{c.title}</div>
            <SeverityBadge severity={c.severity} />
          </div>
          <div className="text-xs text-muted-foreground">
            {formatRange(c.start, c.end)}
            {c.venueName ? ` · ${c.venueName}` : ''}
            {c.clubName ? ` · ${c.clubName}` : ''}
          </div>
          <ul className="space-y-0.5 text-xs">
            {c.reasons.map((r) => (
              <li key={r} className="text-muted-foreground">
                {r}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
