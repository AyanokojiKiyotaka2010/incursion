import Link from 'next/link';
import { AskArchive } from '@/components/ask-archive';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { formatDate } from '@/lib/datetime';
import { inr } from '@/lib/format';
import { can } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';
import { listSemesters } from '@/services/archive';

export default async function ArchivePage() {
  const user = await requirePageUser('archive:view');
  const semesters = await listSemesters();
  const showMoney = can(user.role, 'expense:view');
  const aiOn = !!process.env.GEMINI_API_KEY;

  return (
    <>
      <PageHeader
        title="Archive"
        description="Every semester's events, spending, conflict decisions and lessons, kept for whoever comes next."
      />
      {aiOn && <AskArchive canSeeMoney={showMoney} />}
      {semesters.length === 0 ? (
        <p className="text-sm text-muted-foreground">No semesters yet.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {semesters.map((s) => (
            <Link key={s.id} href={`/archive/${s.id}`} className="group">
              <Card className="h-full space-y-4 p-6 transition-colors group-hover:bg-accent/40">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold tracking-tight">{s.label}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(s.start)} – {formatDate(s.end)}
                    </div>
                  </div>
                  <Badge variant="outline" className={s.isClosed ? '' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'}>
                    {s.isClosed ? 'Closed' : 'Current'}
                  </Badge>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted-foreground">Events</dt>
                    <dd className="font-medium">{s.events}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Conflicts</dt>
                    <dd className="font-medium">{s.conflicts}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Lessons</dt>
                    <dd className="font-medium">{s.retros}</dd>
                  </div>
                  {showMoney && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Spent</dt>
                      <dd className="font-medium">{inr(s.spent)}</dd>
                    </div>
                  )}
                </dl>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
