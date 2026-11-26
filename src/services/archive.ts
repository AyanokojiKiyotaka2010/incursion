/**
 * Institutional memory: semester archive, retrospectives, "learn from the past" and semester
 * management. Money fields are only filled in for users who may see expenses.
 */
import { db } from '@/lib/db';
import type { RetroInput, SemesterInput } from '@/lib/archive-validators';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/expense-constants';
import { HttpError } from '@/lib/http-error';
import { canRecordRetro } from '@/lib/permissions';
import type { SessionUser } from '@/lib/rbac';
import {
  budgetVariance,
  buildHighlights,
  costPerAttendee,
  estimateBudget,
  rankSimilar,
} from './archive-metrics';
import { semesterSummary } from './expenses';

const TX = { timeout: 15_000 };

// ───────────────────────── archive listing ─────────────────────────

export async function listSemesters() {
  const semesters = await db.semester.findMany({ orderBy: { start: 'desc' } });
  const ids = semesters.map((s) => s.id);

  const [eventGroups, retros, spend, flags] = await Promise.all([
    db.event.groupBy({
      by: ['semesterId'],
      where: { semesterId: { in: ids }, status: { in: ['VERIFIED', 'PENDING'] } },
      _count: { _all: true },
    }),
    db.retrospective.findMany({
      where: { event: { semesterId: { in: ids } } },
      select: { event: { select: { semesterId: true } } },
    }),
    db.expense.groupBy({
      by: ['semesterId'],
      where: { semesterId: { in: ids }, status: 'APPROVED' },
      _sum: { amount: true },
    }),
    db.conflictFlag.findMany({
      where: { eventA: { semesterId: { in: ids } } },
      select: { eventA: { select: { semesterId: true } } },
    }),
  ]);

  return semesters.map((s) => ({
    id: s.id,
    label: s.label,
    start: s.start,
    end: s.end,
    isClosed: s.isClosed,
    events: eventGroups.find((g) => g.semesterId === s.id)?._count._all ?? 0,
    retros: retros.filter((r) => r.event.semesterId === s.id).length,
    conflicts: flags.filter((f) => f.eventA.semesterId === s.id).length,
    spent: Number(spend.find((g) => g.semesterId === s.id)?._sum.amount ?? 0),
  }));
}

// ───────────────────────── one semester ─────────────────────────

export async function getSemesterArchive(semesterId: string, canSeeMoney: boolean) {
  const semester = await db.semester.findUnique({ where: { id: semesterId } });
  if (!semester) return null;

  const [events, spendGroups, flagRows, retroRows, summary, clubGroups, clubs] = await Promise.all([
    db.event.findMany({
      where: { semesterId, status: { in: ['VERIFIED', 'PENDING'] } },
      orderBy: { start: 'asc' },
      include: {
        venue: { select: { name: true } },
        club: { select: { name: true } },
        retrospective: { select: { id: true } },
      },
    }),
    db.expense.groupBy({
      by: ['eventId', 'status'],
      where: { semesterId, eventId: { not: null }, status: { in: ['APPROVED', 'PENDING'] } },
      _sum: { amount: true },
    }),
    db.conflictFlag.findMany({
      where: { eventA: { semesterId } },
      orderBy: { createdAt: 'asc' },
      include: {
        eventA: { select: { id: true, title: true } },
        eventB: { select: { id: true, title: true } },
        block: { select: { title: true } },
        decidedBy: { select: { name: true } },
      },
    }),
    db.retrospective.findMany({
      where: { event: { semesterId } },
      include: { event: { select: { id: true, title: true, start: true, club: { select: { name: true } } } } },
      orderBy: { event: { start: 'asc' } },
    }),
    semesterSummary(semesterId),
    db.expense.groupBy({
      by: ['clubId', 'status'],
      where: { semesterId, status: { in: ['APPROVED', 'PENDING'] } },
      _sum: { amount: true },
    }),
    db.club.findMany({ select: { id: true, name: true } }),
  ]);

  const approvedFor = (id: string) =>
    Number(spendGroups.find((g) => g.eventId === id && g.status === 'APPROVED')?._sum.amount ?? 0);
  const conflictsFor = (id: string) => flagRows.filter((f) => f.eventAId === id || f.eventBId === id).length;

  const eventRows = events.map((e) => {
    const spent = approvedFor(e.id);
    const planned = e.plannedBudget === null ? null : Number(e.plannedBudget);
    return {
      id: e.id,
      title: e.title,
      type: e.type,
      status: e.status,
      start: e.start,
      end: e.end,
      club: e.club.name,
      venue: e.venue.name,
      expected: e.expectedAudience,
      attendance: e.actualAttendance,
      conflicts: conflictsFor(e.id),
      hasRetro: e.retrospective !== null,
      // Money is only exposed to users allowed to see expenses.
      planned: canSeeMoney ? planned : null,
      spent: canSeeMoney ? spent : null,
      costPerAttendee: canSeeMoney ? costPerAttendee(spent, e.actualAttendance) : null,
      variance: canSeeMoney ? budgetVariance(planned, spent) : null,
    };
  });

  const clubName = new Map(clubs.map((c) => [c.id, c.name]));
  const byClub = new Map<string, { name: string; approved: number; pending: number }>();
  for (const g of clubGroups) {
    const key = g.clubId ?? '__none__';
    const row = byClub.get(key) ?? {
      name: g.clubId ? (clubName.get(g.clubId) ?? 'Unknown') : 'Unassigned',
      approved: 0,
      pending: 0,
    };
    const amount = Number(g._sum.amount ?? 0);
    if (g.status === 'APPROVED') row.approved += amount;
    else row.pending += amount;
    byClub.set(key, row);
  }

  const flags = flagRows.map((f) => ({
    id: f.id,
    severity: f.severity,
    status: f.status,
    reasons: f.reasons,
    coreNote: f.coreNote,
    decidedBy: f.decidedBy?.name ?? null,
    decidedAt: f.decidedAt,
    subject: f.eventA.title,
    other: f.eventB?.title ?? f.block?.title ?? null,
    otherKind: f.eventB ? ('EVENT' as const) : ('BLOCK' as const),
  }));

  const highlights = buildHighlights({
    total: canSeeMoney ? summary.total : null,
    spent: canSeeMoney ? summary.approved : null,
    categories: canSeeMoney
      ? summary.byCategory.map((c) => ({
          label: EXPENSE_CATEGORY_LABEL[c.category],
          allocated: c.allocated,
          spent: c.approved,
        }))
      : [],
    events: eventRows.map((e) => ({
      planned: e.planned,
      spent: e.spent ?? 0,
      expected: e.expected,
      attendance: e.attendance,
    })),
    flags: flags.map((f) => ({ status: f.status })),
  });

  return {
    semester: {
      id: semester.id,
      label: semester.label,
      start: semester.start,
      end: semester.end,
      isClosed: semester.isClosed,
      closedAt: semester.closedAt,
    },
    events: eventRows,
    flags,
    retros: retroRows.map((r) => ({
      eventId: r.event.id,
      title: r.event.title,
      club: r.event.club.name,
      wentWell: r.wentWell,
      wentWrong: r.wentWrong,
      tips: r.tips,
    })),
    summary: canSeeMoney ? summary : null,
    clubs: canSeeMoney ? [...byClub.values()].sort((a, b) => b.approved - a.approved) : [],
    highlights,
  };
}

/** Flat ledger of every expense in a semester, for the CSV export (CORE only). */
export async function getExpenseRows(semesterId: string) {
  const rows = await db.expense.findMany({
    where: { semesterId },
    orderBy: [{ spentOn: 'asc' }, { createdAt: 'asc' }],
    include: {
      club: { select: { name: true } },
      event: { select: { title: true } },
      reviewedBy: { select: { name: true } },
    },
  });
  return rows.map((x) => ({
    spentOn: x.spentOn,
    club: x.club?.name ?? '',
    event: x.event?.title ?? '',
    category: EXPENSE_CATEGORY_LABEL[x.category],
    vendor: x.vendor ?? '',
    description: x.description,
    amount: Number(x.amount),
    status: x.status,
    reviewedBy: x.reviewedBy?.name ?? '',
    reviewNote: x.reviewNote ?? '',
    hasReceipt: x.receiptPublicId !== null,
    flags: x.anomalyFlags.join('; '),
  }));
}

// ───────────────────────── retrospectives ─────────────────────────

export async function saveRetrospective(user: SessionUser, input: RetroInput) {
  await db.$transaction(async (tx) => {
    const event = await tx.event.findUnique({ where: { id: input.eventId } });
    if (!event) throw new HttpError(404, 'Event not found');
    if (!canRecordRetro(user, event)) throw new HttpError(403, 'You cannot record a retrospective for this event');

    if (input.actualAttendance !== undefined) {
      await tx.event.update({ where: { id: event.id }, data: { actualAttendance: input.actualAttendance } });
    }

    const data = {
      wentWell: input.wentWell ?? null,
      wentWrong: input.wentWrong ?? null,
      tips: input.tips ?? null,
    };
    await tx.retrospective.upsert({
      where: { eventId: event.id },
      create: { eventId: event.id, ...data },
      update: data,
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: 'retro.save',
        entity: 'Event',
        entityId: event.id,
        after: { attendance: input.actualAttendance ?? null, ...data },
      },
    });
  }, TX);
}

// ───────────────────────── learn from the past ─────────────────────────

export async function getInsights(input: { type: string; audience: string[]; expectedAudience: number }) {
  const candidates = await db.event.findMany({
    where: { status: 'VERIFIED', end: { lt: new Date() } },
    orderBy: { start: 'desc' },
    take: 300,
    include: { retrospective: { select: { tips: true, wentWrong: true } } },
  });
  if (candidates.length === 0) return { similar: [], estimate: null };

  const ids = candidates.map((c) => c.id);
  const [spendGroups, flagRows] = await Promise.all([
    db.expense.groupBy({
      by: ['eventId'],
      where: { eventId: { in: ids }, status: 'APPROVED' },
      _sum: { amount: true },
    }),
    db.conflictFlag.findMany({
      where: { OR: [{ eventAId: { in: ids } }, { eventBId: { in: ids } }] },
      select: { eventAId: true, eventBId: true },
    }),
  ]);

  const spent = new Map<string, number>();
  for (const g of spendGroups) if (g.eventId) spent.set(g.eventId, Number(g._sum.amount ?? 0));
  const conflicts = new Map<string, number>();
  for (const f of flagRows) {
    conflicts.set(f.eventAId, (conflicts.get(f.eventAId) ?? 0) + 1);
    if (f.eventBId) conflicts.set(f.eventBId, (conflicts.get(f.eventBId) ?? 0) + 1);
  }

  const ranked = rankSimilar(
    { type: input.type, audience: input.audience, size: input.expectedAudience },
    candidates.map((c) => ({
      id: c.id,
      type: c.type,
      audience: c.audience,
      size: c.actualAttendance ?? c.expectedAudience,
      row: c,
    })),
    5,
  );

  const estimate = estimateBudget(ranked.map((r) => spent.get(r.id) ?? 0));
  const round100 = (n: number) => Math.round(n / 100) * 100;

  return {
    similar: ranked.slice(0, 3).map((r) => {
      const total = spent.get(r.id) ?? 0;
      return {
        id: r.id,
        title: r.row.title,
        start: r.row.start.toISOString(),
        attendance: r.row.actualAttendance,
        expected: r.row.expectedAudience,
        spent: total,
        planned: r.row.plannedBudget === null ? null : Number(r.row.plannedBudget),
        costPerAttendee: costPerAttendee(total, r.row.actualAttendance),
        conflicts: conflicts.get(r.id) ?? 0,
        tip: r.row.retrospective?.tips ?? null,
        wentWrong: r.row.retrospective?.wentWrong ?? null,
      };
    }),
    estimate: estimate
      ? { median: round100(estimate.median), low: round100(estimate.low), high: round100(estimate.high), basedOn: estimate.basedOn }
      : null,
  };
}

// ───────────────────────── semester management ─────────────────────────

export async function createSemester(actor: SessionUser, input: SemesterInput) {
  return db.$transaction(async (tx) => {
    const overlap = await tx.semester.findFirst({
      where: { start: { lte: input.end }, end: { gte: input.start } },
      select: { label: true },
    });
    if (overlap) throw new HttpError(409, `These dates overlap with ${overlap.label}`);

    const semester = await tx.semester.create({
      data: { label: input.label, start: input.start, end: input.end },
    });

    // Start the new semester with the previous budget settings (CORE can adjust them afterwards).
    const previous = await tx.budget.findFirst({
      where: { semester: { start: { lt: input.start } } },
      orderBy: { semester: { start: 'desc' } },
      include: { allocations: true },
    });
    if (previous) {
      await tx.budget.create({
        data: {
          semesterId: semester.id,
          total: previous.total,
          approvalThreshold: previous.approvalThreshold,
          allocations: {
            create: previous.allocations.map((a) => ({ category: a.category, amount: a.amount })),
          },
        },
      });
    }

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: 'semester.create',
        entity: 'Semester',
        entityId: semester.id,
        after: {
          label: semester.label,
          start: semester.start.toISOString(),
          end: semester.end.toISOString(),
          budgetCopied: !!previous,
        },
      },
    });
    return semester;
  }, TX);
}

/** Closing freezes the semester: no new events or expenses can be dated inside it. */
export async function closeSemester(actor: SessionUser, semesterId: string) {
  await db.$transaction(async (tx) => {
    const semester = await tx.semester.findUnique({ where: { id: semesterId } });
    if (!semester) throw new HttpError(404, 'Semester not found');
    if (semester.isClosed) throw new HttpError(409, 'This semester is already closed');

    const [pendingEvents, pendingExpenses] = await Promise.all([
      tx.event.count({ where: { semesterId, status: 'PENDING' } }),
      tx.expense.count({ where: { semesterId, status: 'PENDING' } }),
    ]);
    if (pendingEvents > 0 || pendingExpenses > 0) {
      throw new HttpError(
        409,
        `Decide the ${pendingEvents} pending event(s) and ${pendingExpenses} pending expense(s) before closing`,
      );
    }

    await tx.semester.update({ where: { id: semesterId }, data: { isClosed: true, closedAt: new Date() } });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: 'semester.close',
        entity: 'Semester',
        entityId: semesterId,
        before: { isClosed: false },
        after: { isClosed: true },
      },
    });
  }, TX);
}
