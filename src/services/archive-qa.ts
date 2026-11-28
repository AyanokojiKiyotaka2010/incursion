/**
 * Executes an archive query plan with fixed, parameterised Prisma queries. The AI only chooses from a
 * whitelist of intents and filters, so it can never read or change anything outside this module.
 */
import type { Prisma } from '@prisma/client';
import type { ArchivePlan } from '@/lib/ai-parse';
import type { ArchiveResult } from '@/lib/archive-format';
import { EVENT_TYPE_LABEL } from '@/lib/constants';
import { db } from '@/lib/db';
import { EXPENSE_CATEGORY_LABEL, type ExpenseCategoryKey } from '@/lib/expense-constants';
import { findCurrentSemester } from './expenses';

const MONEY_INTENTS = new Set(['total_spend', 'spend_by_category', 'spend_by_club', 'top_events_by_cost']);

async function resolveSemesters(name: string | null) {
  const key = name?.trim().toLowerCase();
  const all = await db.semester.findMany({ orderBy: { start: 'desc' } });
  if (!key || key === 'all') return { ids: null as string[] | null, label: 'All semesters' };

  const current = await findCurrentSemester();
  if (key === 'current' || key === 'this') {
    return current ? { ids: [current.id], label: current.label } : { ids: null, label: 'All semesters' };
  }
  if (key === 'previous' || key === 'last') {
    const prev = current ? all.find((s) => s.start < current.start) : undefined;
    return prev ? { ids: [prev.id], label: prev.label } : { ids: null, label: 'All semesters' };
  }
  const match = all.find((s) => s.label.toLowerCase() === key) ?? all.find((s) => s.label.toLowerCase().includes(key));
  return match ? { ids: [match.id], label: match.label } : { ids: null, label: 'All semesters' };
}

export async function runArchiveQuery(
  plan: ArchivePlan,
  canSeeMoney: boolean,
): Promise<{ result: ArchiveResult; scope: string }> {
  const sem = await resolveSemesters(plan.semester);
  const clubs = await db.club.findMany({ select: { id: true, name: true } });
  const wantedClub = plan.club?.toLowerCase();
  const club = wantedClub ? clubs.find((c) => c.name.toLowerCase() === wantedClub) : undefined;

  const scope = [
    sem.label,
    club?.name,
    plan.category ? EXPENSE_CATEGORY_LABEL[plan.category] : null,
    plan.eventType ? EVENT_TYPE_LABEL[plan.eventType] : null,
  ]
    .filter(Boolean)
    .join(' · ');

  if (plan.intent === 'unsupported') return { result: { kind: 'message', text: 'unsupported' }, scope };
  if (plan.club && !club) {
    return { result: { kind: 'message', text: `I could not find a club called "${plan.club}".` }, scope };
  }
  if (MONEY_INTENTS.has(plan.intent) && !canSeeMoney) {
    return { result: { kind: 'message', text: 'Spending details are only available to club leads and the core team.' }, scope };
  }

  const semWhere = sem.ids ? { semesterId: { in: sem.ids } } : {};
  const clubWhere = club ? { clubId: club.id } : {};
  const expenseWhere: Prisma.ExpenseWhereInput = {
    status: 'APPROVED',
    ...semWhere,
    ...clubWhere,
    ...(plan.category ? { category: plan.category } : {}),
    ...(plan.eventType ? { event: { type: plan.eventType } } : {}),
  };
  const eventWhere: Prisma.EventWhereInput = {
    status: 'VERIFIED',
    ...semWhere,
    ...clubWhere,
    ...(plan.eventType ? { type: plan.eventType } : {}),
  };

  switch (plan.intent) {
    case 'total_spend': {
      const agg = await db.expense.aggregate({ where: expenseWhere, _sum: { amount: true }, _count: { _all: true } });
      return { result: { kind: 'total', total: Number(agg._sum.amount ?? 0), count: agg._count._all }, scope };
    }

    case 'spend_by_category': {
      const rows = await db.expense.groupBy({ by: ['category'], where: expenseWhere, _sum: { amount: true } });
      return {
        result: {
          kind: 'by_category',
          rows: rows.map((r) => ({ category: r.category as ExpenseCategoryKey, total: Number(r._sum.amount ?? 0) })),
        },
        scope,
      };
    }

    case 'spend_by_club': {
      const rows = await db.expense.groupBy({ by: ['clubId'], where: expenseWhere, _sum: { amount: true } });
      const name = new Map(clubs.map((c) => [c.id, c.name]));
      return {
        result: {
          kind: 'by_club',
          rows: rows.map((r) => ({ club: r.clubId ? (name.get(r.clubId) ?? 'Unknown') : 'Unassigned', total: Number(r._sum.amount ?? 0) })),
        },
        scope,
      };
    }

    case 'top_events_by_cost': {
      const rows = await db.expense.groupBy({
        by: ['eventId'],
        where: { ...expenseWhere, eventId: { not: null } },
        _sum: { amount: true },
        orderBy: { _sum: { amount: 'desc' } },
        take: plan.limit,
      });
      const ids = rows.flatMap((r) => (r.eventId ? [r.eventId] : []));
      const events = await db.event.findMany({ where: { id: { in: ids } }, select: { id: true, title: true } });
      const title = new Map(events.map((e) => [e.id, e.title]));
      return {
        result: {
          kind: 'top_cost',
          rows: rows.map((r) => ({ title: title.get(r.eventId ?? '') ?? 'Unknown event', spent: Number(r._sum.amount ?? 0) })),
        },
        scope,
      };
    }

    case 'event_count': {
      return { result: { kind: 'count', what: 'verified events', value: await db.event.count({ where: eventWhere }) }, scope };
    }

    case 'event_list': {
      const [total, events] = await Promise.all([
        db.event.count({ where: eventWhere }),
        db.event.findMany({
          where: eventWhere,
          orderBy: { start: 'desc' },
          take: plan.limit,
          include: { club: { select: { name: true } } },
        }),
      ]);
      const spend = canSeeMoney
        ? await db.expense.groupBy({
            by: ['eventId'],
            where: { eventId: { in: events.map((e) => e.id) }, status: 'APPROVED' },
            _sum: { amount: true },
          })
        : [];
      return {
        result: {
          kind: 'events',
          total,
          rows: events.map((e) => ({
            title: e.title,
            date: e.start,
            club: e.club.name,
            attendance: e.actualAttendance,
            spent: canSeeMoney ? Number(spend.find((s) => s.eventId === e.id)?._sum.amount ?? 0) : null,
          })),
        },
        scope,
      };
    }

    case 'attendance': {
      const agg = await db.event.aggregate({
        where: { ...eventWhere, actualAttendance: { not: null } },
        _sum: { actualAttendance: true },
        _avg: { actualAttendance: true },
        _count: { _all: true },
      });
      return {
        result: {
          kind: 'attendance',
          total: agg._sum.actualAttendance ?? 0,
          average: agg._avg.actualAttendance,
          events: agg._count._all,
        },
        scope,
      };
    }

    case 'conflict_count': {
      const { status: _ignored, ...eventScope } = eventWhere;
      void _ignored;
      const value = await db.conflictFlag.count({ where: { eventA: eventScope } });
      return { result: { kind: 'count', what: 'scheduling conflicts were flagged', value }, scope };
    }

    default:
      return { result: { kind: 'message', text: 'unsupported' }, scope };
  }
}
