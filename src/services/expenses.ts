/**
 * Expense orchestration. Rules:
 *  - amount above the semester's approval threshold, or any duplicate flag -> PENDING (CORE decides)
 *  - otherwise APPROVED automatically
 *  - a receipt is mandatory above the threshold
 *  - EXECs only see and create expenses for their own club
 */
import type { ExpenseCategory, Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { startOfLocalDay } from '@/lib/datetime';
import { DEFAULT_APPROVAL_THRESHOLD, EXPENSE_CATEGORIES } from '@/lib/expense-constants';
import type { BudgetInput, ExpenseInput } from '@/lib/expense-validators';
import { inr } from '@/lib/format';
import { HttpError } from '@/lib/http-error';
import type { SessionUser } from '@/lib/rbac';
import { budgetAlerts } from './budget';
import { aggregate, expenseAnomalies, type SummaryRow } from './expense-checks';
import { deleteReceipt, uploadReceipt, type ReceiptFile } from './receipts';

type Tx = Prisma.TransactionClient;
const TX = { timeout: 15_000 };
const DAY_MS = 86_400_000;

export async function findCurrentSemester(now = new Date()) {
  const current = await db.semester.findFirst({ where: { start: { lte: now }, end: { gte: now } } });
  return current ?? db.semester.findFirst({ orderBy: { start: 'desc' } });
}

export async function createExpense(user: SessionUser, input: ExpenseInput, receipt?: ReceiptFile) {
  const clubId = user.role === 'CORE' ? (input.clubId ?? user.clubId) : user.clubId;
  if (!clubId) {
    throw new HttpError(400, 'Your account is not linked to a club yet. Ask the core team to assign one.');
  }

  const semester = await db.semester.findFirst({
    where: { start: { lte: input.spentOn }, end: { gte: input.spentOn }, isClosed: false },
  });
  if (!semester) throw new HttpError(400, 'No open semester covers that date');

  const budget = await db.budget.findUnique({ where: { semesterId: semester.id } });
  const threshold = budget ? Number(budget.approvalThreshold) : DEFAULT_APPROVAL_THRESHOLD;

  if (input.eventId) {
    const event = await db.event.findUnique({ where: { id: input.eventId }, select: { clubId: true } });
    if (!event) throw new HttpError(400, 'Unknown event');
    if (user.role !== 'CORE' && event.clubId !== clubId) {
      throw new HttpError(403, 'You can only link expenses to your own club\'s events');
    }
  }

  if (input.amount > threshold && !receipt) {
    throw new HttpError(400, `A receipt is required for expenses above ${inr(threshold)}`);
  }

  const uploaded = receipt ? await uploadReceipt(receipt) : null;

  try {
    const created = await db.$transaction(async (tx) => {
      const dayStart = startOfLocalDay(input.spentOn);
      const or: Prisma.ExpenseWhereInput[] = [
        { amount: input.amount, spentOn: { gte: dayStart, lt: new Date(dayStart.getTime() + DAY_MS) } },
      ];
      if (receipt) or.push({ receiptHash: receipt.hash });

      const similar = await tx.expense.findMany({
        where: { semesterId: semester.id, status: { not: 'REJECTED' }, OR: or },
        select: { amount: true, vendor: true, description: true, spentOn: true, receiptHash: true },
      });
      const flags = expenseAnomalies(
        {
          amount: input.amount,
          vendor: input.vendor ?? null,
          description: input.description,
          spentOn: input.spentOn,
          receiptHash: receipt?.hash ?? null,
        },
        similar.map((s) => ({ ...s, amount: Number(s.amount) })),
      );

      const status = input.amount > threshold || flags.length > 0 ? 'PENDING' : 'APPROVED';

      const expense = await tx.expense.create({
        data: {
          amount: input.amount,
          category: input.category,
          spentOn: input.spentOn,
          vendor: input.vendor,
          description: input.description,
          status,
          eventId: input.eventId,
          semesterId: semester.id,
          clubId,
          createdById: user.id,
          receiptUrl: uploaded?.url,
          receiptPublicId: uploaded?.publicId,
          receiptHash: receipt?.hash,
          anomalyFlags: flags,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'expense.create',
          entity: 'Expense',
          entityId: expense.id,
          after: {
            amount: input.amount,
            category: input.category,
            status,
            clubId,
            eventId: input.eventId ?? null,
            anomalyFlags: flags,
            hasReceipt: !!uploaded,
          },
        },
      });

      if (status === 'PENDING') {
        const core = await tx.user.findMany({
          where: { role: 'CORE', id: { not: user.id } },
          select: { id: true },
        });
        if (core.length > 0) {
          await tx.notification.createMany({
            data: core.map((u) => ({
              userId: u.id,
              kind: 'EXPENSE_PENDING' as const,
              title: `Approval needed: ${inr(input.amount)}`,
              body: flags.length > 0 ? `${input.description} (flagged as a possible duplicate)` : input.description,
              href: `/expenses/${expense.id}`,
            })),
          });
        }
      }
      return expense;
    }, TX);
    if (created.status === 'APPROVED') await evaluateBudgetAlerts(semester.id).catch(() => undefined);
    return created;
  } catch (err) {
    if (uploaded) await deleteReceipt(uploaded.publicId).catch(() => undefined);
    throw err;
  }
}

export async function decideExpense(
  actor: SessionUser,
  id: string,
  decision: 'APPROVED' | 'REJECTED',
  note: string | undefined,
) {
  if (decision === 'REJECTED' && (!note || note.length < 3)) {
    throw new HttpError(400, 'Add a reason when rejecting an expense');
  }

  let semesterId: string | undefined;
  await db.$transaction(async (tx: Tx) => {
    const ex = await tx.expense.findUnique({ where: { id } });
    if (!ex) throw new HttpError(404, 'Expense not found');
    if (ex.status !== 'PENDING') throw new HttpError(409, 'This expense has already been decided');
    semesterId = ex.semesterId;

    await tx.expense.update({
      where: { id },
      data: { status: decision, reviewedById: actor.id, reviewedAt: new Date(), reviewNote: note ?? null },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: `expense.${decision.toLowerCase()}`,
        entity: 'Expense',
        entityId: id,
        before: { status: ex.status },
        after: { status: decision, note: note ?? null },
      },
    });
    if (ex.createdById !== actor.id) {
      await tx.notification.create({
        data: {
          userId: ex.createdById,
          kind: 'EXPENSE_DECIDED',
          title: `${decision === 'APPROVED' ? 'Approved' : 'Rejected'}: ${inr(ex.amount.toString())}`,
          body: note ?? ex.description,
          href: `/expenses/${id}`,
        },
      });
    }
  }, TX);
  if (decision === 'APPROVED' && semesterId) await evaluateBudgetAlerts(semesterId).catch(() => undefined);
}

// ───────────────────────── summaries ─────────────────────────

export async function semesterSummary(semesterId: string) {
  const [budget, grouped] = await Promise.all([
    db.budget.findUnique({ where: { semesterId }, include: { allocations: true } }),
    db.expense.groupBy({ by: ['category', 'status'], where: { semesterId }, _sum: { amount: true } }),
  ]);

  const rows: SummaryRow[] = grouped.map((g) => ({
    category: g.category,
    status: g.status,
    amount: Number(g._sum.amount ?? 0),
  }));
  const allocations: Partial<Record<ExpenseCategory, number>> = {};
  for (const a of budget?.allocations ?? []) allocations[a.category] = Number(a.amount);

  const agg = aggregate(rows, allocations, EXPENSE_CATEGORIES);
  const total = budget ? Number(budget.total) : 0;
  return {
    hasBudget: !!budget,
    total,
    threshold: budget ? Number(budget.approvalThreshold) : DEFAULT_APPROVAL_THRESHOLD,
    approved: agg.approved,
    pending: agg.pending,
    remaining: total - agg.approved,
    byCategory: agg.byCategory,
  };
}

export async function eventSpend(eventId: string) {
  const grouped = await db.expense.groupBy({ by: ['status'], where: { eventId }, _sum: { amount: true } });
  const sum = (s: string) => Number(grouped.find((g) => g.status === s)?._sum.amount ?? 0);
  return { approved: sum('APPROVED'), pending: sum('PENDING') };
}

// ───────────────────────── budget admin ─────────────────────────

export async function saveBudget(actor: SessionUser, input: BudgetInput) {
  await db.$transaction(async (tx) => {
    const semester = await tx.semester.findUnique({ where: { id: input.semesterId } });
    if (!semester) throw new HttpError(404, 'Semester not found');
    if (semester.isClosed) throw new HttpError(409, 'This semester is closed');

    const before = await tx.budget.findUnique({ where: { semesterId: input.semesterId } });
    const budget = await tx.budget.upsert({
      where: { semesterId: input.semesterId },
      create: { semesterId: input.semesterId, total: input.total, approvalThreshold: input.threshold },
      update: { total: input.total, approvalThreshold: input.threshold },
    });

    await tx.categoryAllocation.deleteMany({ where: { budgetId: budget.id } });
    await tx.categoryAllocation.createMany({
      data: EXPENSE_CATEGORIES.map((category) => ({
        budgetId: budget.id,
        category,
        amount: input.allocations[category] ?? 0,
      })),
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: 'budget.update',
        entity: 'Budget',
        entityId: budget.id,
        before: before ? { total: Number(before.total), threshold: Number(before.approvalThreshold) } : undefined,
        after: { total: input.total, threshold: input.threshold, allocations: input.allocations },
      },
    });
  }, TX);
}

// ───────────────────────── budget threshold alerts ─────────────────────────

/**
 * Notifies every CORE user when overall or category spend first reaches 70%, 90% or 100%.
 * The level is part of the title, so each level is announced once per semester.
 */
export async function evaluateBudgetAlerts(semesterId: string): Promise<number> {
  const semester = await db.semester.findUnique({ where: { id: semesterId } });
  if (!semester) return 0;

  const alerts = budgetAlerts(await semesterSummary(semesterId));
  if (alerts.length === 0) return 0;

  const core = await db.user.findMany({ where: { role: 'CORE' }, select: { id: true } });
  if (core.length === 0) return 0;

  let created = 0;
  for (const a of alerts) {
    const title = `Budget alert: ${a.label} at ${a.level}%`;
    const exists = await db.notification.findFirst({
      where: { kind: 'BUDGET_THRESHOLD', title, createdAt: { gte: semester.start } },
      select: { id: true },
    });
    if (exists) continue;
    await db.notification.createMany({
      data: core.map((u) => ({
        userId: u.id,
        kind: 'BUDGET_THRESHOLD' as const,
        title,
        body: `${inr(a.spent)} of ${inr(a.allocated)} used`,
        href: '/dashboard',
      })),
    });
    created += 1;
  }
  return created;
}
