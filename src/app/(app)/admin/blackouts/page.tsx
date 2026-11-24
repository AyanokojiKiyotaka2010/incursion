import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AUDIENCE_LABEL, AUDIENCE_OPTIONS, BLOCK_KINDS } from '@/lib/constants';
import { db } from '@/lib/db';
import { formatRange } from '@/lib/datetime';
import { requirePageUser } from '@/lib/rbac';
import { createBlockAction, deleteBlockAction } from './actions';

const selectClass =
  'h-9 w-full rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

export default async function BlackoutsPage() {
  await requirePageUser('admin:manage');
  const blocks = await db.academicBlock.findMany({ orderBy: { start: 'asc' } });
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Blackout dates"
        description="Exams, holidays and fests. Events that overlap a blackout for the same audience are flagged as high-severity conflicts."
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-muted-foreground">All blackouts ({blocks.length})</h2>
          <div className="rounded-lg border">
            {blocks.length === 0 && <p className="p-4 text-sm text-muted-foreground">None yet.</p>}
            {blocks.map((b) => (
              <form
                key={b.id}
                action={deleteBlockAction}
                className="flex items-center justify-between gap-3 border-b px-4 py-3 last:border-b-0"
              >
                <input type="hidden" name="blockId" value={b.id} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {b.title}
                    <Badge variant="outline">{b.kind.toLowerCase()}</Badge>
                    {b.end < now && <Badge variant="secondary">past</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatRange(b.start, b.end)} · {b.audience.join(', ')}
                  </div>
                </div>
                <Button type="submit" size="sm" variant="ghost">
                  Delete
                </Button>
              </form>
            ))}
          </div>
        </section>

        <Card className="h-fit p-5">
          <h2 className="mb-4 text-sm font-semibold">Add a blackout</h2>
          <form action={createBlockAction} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="title">Title</Label>
              <Input id="title" name="title" required minLength={2} maxLength={100} placeholder="End-sem exams" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kind">Kind</Label>
              <select id="kind" name="kind" className={selectClass} defaultValue="EXAM">
                {BLOCK_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k.charAt(0) + k.slice(1).toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="start">Starts (IST)</Label>
                <Input id="start" name="start" type="datetime-local" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end">Ends (IST)</Label>
                <Input id="end" name="end" type="datetime-local" required />
              </div>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Applies to</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {AUDIENCE_OPTIONS.map((a) => (
                  <label key={a} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="audience" value={a} defaultChecked={a === 'ALL'} />
                    {AUDIENCE_LABEL[a]}
                  </label>
                ))}
              </div>
            </fieldset>
            <Button type="submit" className="w-full">
              Add blackout
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
