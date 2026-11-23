import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/page-header';
import { db } from '@/lib/db';
import { requirePageUser } from '@/lib/rbac';
import { updateUser } from './actions';

const selectClass =
  'h-9 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50';

export default async function AdminPage() {
  const me = await requirePageUser('admin:manage');
  const [users, clubs] = await Promise.all([
    db.user.findMany({ orderBy: [{ role: 'desc' }, { email: 'asc' }] }),
    db.club.findMany({ orderBy: { name: 'asc' } }),
  ]);

  return (
    <>
      <PageHeader
        title="Users & roles"
        description="New sign-ins start as MEMBER. Promote club leads to EXEC and the core team to CORE."
      />
      <div className="rounded-lg border">
        {users.map((u) => (
          <form
            key={u.id}
            action={updateUser}
            className="grid grid-cols-1 items-center gap-3 border-b px-4 py-3 last:border-b-0 md:grid-cols-[1fr_auto_auto_auto]"
          >
            <input type="hidden" name="userId" value={u.id} />
            <div className="min-w-0">
              <div className="flex items-center gap-2 truncate text-sm font-medium">
                {u.name ?? u.email}
                {u.id === me.id && <Badge variant="outline">You</Badge>}
              </div>
              <div className="truncate text-xs text-muted-foreground">{u.email}</div>
            </div>
            <select name="role" defaultValue={u.role} className={selectClass} aria-label="Role">
              <option value="MEMBER">MEMBER</option>
              <option value="EXEC">EXEC</option>
              <option value="CORE">CORE</option>
            </select>
            <select name="clubId" defaultValue={u.clubId ?? ''} className={selectClass} aria-label="Club">
              <option value="">No club</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <Button type="submit" size="sm" variant="outline">
              Save
            </Button>
          </form>
        ))}
      </div>
    </>
  );
}
