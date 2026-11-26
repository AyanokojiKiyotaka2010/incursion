import { saveRetrospectiveAction } from '@/app/(app)/events/[id]/actions';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { inr } from '@/lib/format';
import { budgetVariance, costPerAttendee } from '@/services/archive-metrics';

interface Props {
  eventId: string;
  ended: boolean;
  canEdit: boolean;
  expected: number;
  attendance: number | null;
  planned: number | null;
  /** Approved spend, or null when the viewer may not see expenses. */
  spent: number | null;
  retro: { wentWell: string | null; wentWrong: string | null; tips: string | null } | null;
}

function Note({ label, text }: { label: string; text: string | null }) {
  if (!text) return null;
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-line text-sm">{text}</dd>
    </div>
  );
}

/** What actually happened: attendance, cost per attendee and lessons for the next team. */
export function RetrospectiveCard({ eventId, ended, canEdit, expected, attendance, planned, spent, retro }: Props) {
  const perHead = spent === null ? null : costPerAttendee(spent, attendance);
  const variance = spent === null ? null : budgetVariance(planned, spent);

  if (!retro && !attendance && !canEdit) return null;
  if (!ended && !retro) {
    return canEdit ? (
      <Card className="p-6">
        <h2 className="text-sm font-semibold">Retrospective</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          You can record attendance and lessons learned once the event has ended.
        </p>
      </Card>
    ) : null;
  }

  return (
    <Card className="space-y-5 p-6">
      <h2 className="text-sm font-semibold">Retrospective</h2>

      <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Attendance</dt>
          <dd className="font-medium">
            {attendance ?? '—'}
            {expected > 0 && <span className="text-muted-foreground"> / {expected} expected</span>}
          </dd>
        </div>
        {perHead !== null && (
          <div>
            <dt className="text-xs text-muted-foreground">Cost per attendee</dt>
            <dd className="font-medium">{inr(Math.round(perHead))}</dd>
          </div>
        )}
        {variance && (
          <div>
            <dt className="text-xs text-muted-foreground">{variance.diff > 0 ? 'Over budget by' : 'Under budget by'}</dt>
            <dd className={variance.diff > 0 ? 'font-medium text-destructive' : 'font-medium'}>
              {inr(Math.abs(Math.round(variance.diff)))} ({Math.abs(Math.round(variance.pct))}%)
            </dd>
          </div>
        )}
      </dl>

      {retro && (
        <dl className="space-y-4 border-t pt-4">
          <Note label="What went well" text={retro.wentWell} />
          <Note label="What went wrong" text={retro.wentWrong} />
          <Note label="Advice for next time" text={retro.tips} />
        </dl>
      )}

      {canEdit && ended && (
        <form action={saveRetrospectiveAction} className="space-y-4 border-t pt-4">
          <input type="hidden" name="eventId" value={eventId} />
          <div className="max-w-40 space-y-1.5">
            <Label htmlFor="actualAttendance">Actual attendance</Label>
            <Input id="actualAttendance" name="actualAttendance" type="number" min={0} defaultValue={attendance ?? ''} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wentWell">What went well</Label>
            <Textarea id="wentWell" name="wentWell" rows={2} maxLength={1000} defaultValue={retro?.wentWell ?? ''} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wentWrong">What went wrong</Label>
            <Textarea id="wentWrong" name="wentWrong" rows={2} maxLength={1000} defaultValue={retro?.wentWrong ?? ''} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tips">Advice for next time</Label>
            <Textarea id="tips" name="tips" rows={2} maxLength={1000} defaultValue={retro?.tips ?? ''} />
          </div>
          <Button type="submit" size="sm">
            {retro ? 'Update retrospective' : 'Save retrospective'}
          </Button>
        </form>
      )}
    </Card>
  );
}
