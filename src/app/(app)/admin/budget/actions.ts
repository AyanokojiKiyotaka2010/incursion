'use server';

import { revalidatePath } from 'next/cache';
import { EXPENSE_CATEGORIES } from '@/lib/expense-constants';
import { budgetInputSchema } from '@/lib/expense-validators';
import { requireActionUser } from '@/lib/rbac';
import { saveBudget } from '@/services/expenses';

export async function saveBudgetAction(formData: FormData) {
  const actor = await requireActionUser('admin:manage');
  const input = budgetInputSchema.parse({
    semesterId: formData.get('semesterId'),
    total: formData.get('total'),
    threshold: formData.get('threshold'),
    allocations: Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, formData.get(`alloc_${c}`) || 0])),
  });
  await saveBudget(actor, input);
  revalidatePath('/admin/budget');
  revalidatePath('/expenses');
}
