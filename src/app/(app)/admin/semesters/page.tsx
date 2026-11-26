import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDate } from '@/lib/datetime';
import { requirePageUser } from '@/lib/rbac';
import { listSemesters } from '@/services/archive';
import { closeSemesterAction, createSemesterAction } from './actions';

export default async function SemestersPage() {
  await requirePageUser('admin:manage');
  const semesters = await listSemesters();

  return (
    <>
      <PageHeader
        title="Semesters"
        description="Close a finished semester to freeze it, then start the next one. A new semester copies the previous budget settings."
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <section className="space-y-3">
          {semesters.length === 0 && <p className="text-sm text-muted-foreground">No semesters yet.</p>}
          <div className="rounded-lg border">
            {semesters.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 last:border-b-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {s.label}
                    <Badge variant="outline">{s.isClosed ? 'Closed' : 'Open'}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatDate(s.start)} – {formatDate(s.end)} · {s.events} events
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link href={`/report/${s.id}`} className="text-xs underline underline-offset-4">
                    Report
                  </Link>
                  {!s.isClosed && (
                    <form action={closeSemesterAction}>
                      <input type="hidden" name="semesterId" value={s.id} />
                      <Button type="submit" size="sm" variant="outline">
                        Close semester
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <Card className="h-fit p-5">
          <h2 className="mb-4 text-sm font-semibold">Start a new semester</h2>
          <form action={createSemesterAction} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="label">Name</Label>
              <Input id="label" name="label" required minLength={3} maxLength={60} placeholder="Even 2027" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="start">Starts</Label>
                <Input id="start" name="start" type="date" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end">Ends</Label>
                <Input id="end" name="end" type="date" required />
              </div>
            </div>
            <Button type="submit" className="w-full">
              Create semester
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
