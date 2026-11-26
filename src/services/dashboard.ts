import { db } from '@/lib/db';
import type { SessionUser } from '@/lib/rbac';
import { budgetAlerts, forecastSpend, monthlySeries } from './budget';
import { findCurrentSemester, semesterSummary } from './expenses';
import { eventVisibilityWhere, topOpenSeverity } from './queries';

const DAY_MS = 86_400_000;

/** Everything the dashboard shows. CORE sees all clubs; EXEC sees their own club's work. */
export async function getDashboard(user: SessionUser, now = new Date()) {
  const semester = await findCurrentSemester(now);
  if (!semester) return null;

  const clubId = user.clubId ?? '__none__';
  const scope = user.role === 'CORE' ? {} : { clubId };
  const flagScope = user.role === 'CORE' ? {} : { OR: [{ eventA: { clubId } }, { eventB: { clubId } }] };

  const [summary, approvedRows, clubGroups, clubs, pendingEvents, openFlags, pendingExpenses, upcoming] =
    await Promise.all([
      semesterSummary(semester.id),
      db.expense.findMany({
        where: { semesterId: semester.id, status: 'APPROVED' },
        select: { spentOn: true, amount: true },
      }),
      db.expense.groupBy({
        by: ['clubId', 'status'],
        where: { semesterId: semester.id, status: { in: ['APPROVED', 'PENDING'] }, ...scope },
        _sum: { amount: true },
      }),
      db.club.findMany({ select: { id: true, name: true } }),
      db.event.count({ where: { status: 'PENDING', ...scope } }),
      db.conflictFlag.findMany({ where: { status: 'OPEN', ...flagScope }, select: { severity: true } }),
      db.expense.count({ where: { semesterId: semester.id, status: 'PENDING', ...scope } }),
      db.event.findMany({
        where: {
          AND: [
            {
              status: { in: ['PENDING', 'VERIFIED'] },
              start: { gte: now, lt: new Date(now.getTime() + 14 * DAY_MS) },
            },
            eventVisibilityWhere(user),
          ],
        },
        orderBy: { start: 'asc' },
        take: 6,
        include: {
          venue: { select: { name: true } },
          club: { select: { name: true } },
          flagsAsA: { where: { status: 'OPEN' }, select: { severity: true } },
          flagsAsB: { where: { status: 'OPEN' }, select: { severity: true } },
        },
      }),
    ]);

  const clubName = new Map(clubs.map((c) => [c.id, c.name]));
  const byClub = new Map<string, { name: string; approved: number; pending: number }>();
  for (const g of clubGroups) {
    const key = g.clubId ?? '__none__';
    const row = byClub.get(key) ?? { name: g.clubId ? (clubName.get(g.clubId) ?? 'Unknown') : 'Unassigned', approved: 0, pending: 0 };
    const amount = Number(g._sum.amount ?? 0);
    if (g.status === 'APPROVED') row.approved += amount;
    else row.pending += amount;
    byClub.set(key, row);
  }

  const count = (sev: string) => openFlags.filter((f) => f.severity === sev).length;

  return {
    semester: { id: semester.id, label: semester.label, start: semester.start, end: semester.end },
    summary,
    alerts: budgetAlerts(summary),
    forecast: forecastSpend({
      total: summary.total,
      approved: summary.approved,
      start: semester.start,
      end: semester.end,
      now,
    }),
    monthly: monthlySeries(
      approvedRows.map((r) => ({ spentOn: r.spentOn, amount: Number(r.amount) })),
      semester.start,
      semester.end,
    ),
    clubs: [...byClub.values()].sort((a, b) => b.approved - a.approved),
    attention: {
      pendingEvents,
      pendingExpenses,
      conflicts: { high: count('HIGH'), medium: count('MEDIUM'), low: count('LOW'), total: openFlags.length },
    },
    upcoming: upcoming.map((e) => ({
      id: e.id,
      title: e.title,
      start: e.start,
      end: e.end,
      status: e.status,
      venue: e.venue.name,
      club: e.club.name,
      severity: topOpenSeverity(e.flagsAsA, e.flagsAsB),
    })),
  };
}
