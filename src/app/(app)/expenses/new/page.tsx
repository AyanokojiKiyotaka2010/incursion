import { ExpenseForm } from '@/components/expense-form';
import { PageHeader } from '@/components/page-header';
import { db } from '@/lib/db';
import { toLocalInput } from '@/lib/datetime';
import { requirePageUser } from '@/lib/rbac';
import { findCurrentSemester, semesterSummary } from '@/services/expenses';

export default async function NewExpensePage({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string }>;
}) {
  const user = await requirePageUser('expense:create');
  const { eventId } = await searchParams;

  if (user.role !== 'CORE' && !user.clubId) {
    return (
      <>
        <PageHeader title="Add expense" />
        <p className="text-sm text-muted-foreground">
          Your account is not linked to a club yet. Ask the core team to assign one on the Users &amp; roles page.
        </p>
      </>
    );
  }

  const semester = await findCurrentSemester();
  const threshold = semester ? (await semesterSummary(semester.id)).threshold : 2000;

  const [events, clubs] = await Promise.all([
    db.event.findMany({
      where: {
        status: { in: ['PENDING', 'VERIFIED'] },
        ...(user.role === 'CORE' ? {} : { clubId: user.clubId ?? '__none__' }),
      },
      orderBy: { start: 'desc' },
      take: 100,
      select: { id: true, title: true },
    }),
    db.club.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Add expense"
        description="Receipts are stored privately and only visible to your club and the core team."
      />
      <ExpenseForm
        threshold={threshold}
        events={events}
        clubs={clubs}
        canChooseClub={user.role === 'CORE'}
        defaultClubId={user.clubId ?? clubs[0]?.id ?? ''}
        defaultEventId={events.some((e) => e.id === eventId) ? eventId : undefined}
        today={toLocalInput(new Date()).slice(0, 10)}
        aiEnabled={!!process.env.GEMINI_API_KEY}
      />
    </>
  );
}
