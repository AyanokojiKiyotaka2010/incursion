/** Daily digest for the core team: in-app notification plus an optional email. */
import { db } from '@/lib/db';
import { startOfLocalDay } from '@/lib/datetime';
import { budgetAlerts } from './budget';
import { buildDigest, type DigestStats } from './digest-builder';
import { evaluateBudgetAlerts, findCurrentSemester, semesterSummary } from './expenses';
import { sendEmail } from './notify';

const HOUR_MS = 3_600_000;

export async function collectDigestStats(now: Date, semesterId?: string): Promise<DigestStats> {
  const [pendingEvents, flags, pendingExpenses, soonEvents, summary] = await Promise.all([
    db.event.count({ where: { status: 'PENDING' } }),
    db.conflictFlag.groupBy({ by: ['severity'], where: { status: 'OPEN' }, _count: { _all: true } }),
    db.expense.aggregate({
      where: { status: 'PENDING', ...(semesterId ? { semesterId } : {}) },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    db.event.findMany({
      where: {
        status: { in: ['PENDING', 'VERIFIED'] },
        start: { gte: now, lt: new Date(now.getTime() + 48 * HOUR_MS) },
        OR: [{ flagsAsA: { some: { status: 'OPEN' } } }, { flagsAsB: { some: { status: 'OPEN' } } }],
      },
      orderBy: { start: 'asc' },
      take: 5,
      select: { title: true },
    }),
    semesterId ? semesterSummary(semesterId) : Promise.resolve(null),
  ]);

  const count = (sev: string) => flags.find((f) => f.severity === sev)?._count._all ?? 0;
  return {
    pendingEvents,
    openConflicts: { HIGH: count('HIGH'), MEDIUM: count('MEDIUM'), LOW: count('LOW') },
    pendingExpenses: { count: pendingExpenses._count._all, amount: Number(pendingExpenses._sum.amount ?? 0) },
    soon: soonEvents,
    budgetAlerts: summary ? budgetAlerts(summary).map((a) => ({ label: a.label, level: a.level })) : [],
  };
}

/**
 * Checks budget thresholds, then notifies each CORE user (once per IST day unless forced) and sends
 * one email to the core team. Skips everything when there is nothing to report, unless forced.
 */
export async function runDigest({ force = false, now = new Date() }: { force?: boolean; now?: Date } = {}) {
  const semester = await findCurrentSemester(now);
  const newAlerts = semester ? await evaluateBudgetAlerts(semester.id) : 0;

  const [stats, core] = await Promise.all([
    collectDigestStats(now, semester?.id),
    db.user.findMany({ where: { role: 'CORE' }, select: { id: true, email: true } }),
  ]);
  const digest = buildDigest(stats, { baseUrl: process.env.NEXTAUTH_URL });

  if (!digest.hasContent && !force) {
    return { recipients: core.length, notified: 0, emailed: false, hasContent: false, newAlerts };
  }

  const dayStart = startOfLocalDay(now);
  let notified = 0;
  for (const u of core) {
    if (!force) {
      const already = await db.notification.findFirst({
        where: { userId: u.id, kind: 'DIGEST', createdAt: { gte: dayStart } },
        select: { id: true },
      });
      if (already) continue;
    }
    await db.notification.create({
      data: {
        userId: u.id,
        kind: 'DIGEST',
        title: digest.subject,
        body: digest.hasContent ? digest.lines.join(' · ') : 'Nothing needs attention today.',
        href: '/dashboard',
      },
    });
    notified += 1;
  }

  const emailed = notified > 0 ? await sendEmail(core.map((u) => u.email), digest.subject, digest.html) : false;
  return { recipients: core.length, notified, emailed, hasContent: digest.hasContent, newAlerts };
}
