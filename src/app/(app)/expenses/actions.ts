'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireActionUser } from '@/lib/rbac';
import { decideExpense } from '@/services/expenses';

const id = z.string().min(1);
const note = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => v || undefined);

async function run(formData: FormData, decision: 'APPROVED' | 'REJECTED') {
  const actor = await requireActionUser('expense:approve');
  await decideExpense(actor, id.parse(formData.get('expenseId')), decision, note.parse(formData.get('note') ?? undefined));
  revalidatePath('/expenses');
  revalidatePath(`/expenses/${formData.get('expenseId')}`);
}

export async function approveExpenseAction(formData: FormData) {
  await run(formData, 'APPROVED');
}

export async function rejectExpenseAction(formData: FormData) {
  await run(formData, 'REJECTED');
}
