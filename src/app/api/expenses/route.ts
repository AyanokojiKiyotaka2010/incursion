import { NextResponse } from 'next/server';
import { handle } from '@/lib/api';
import { expenseInputSchema } from '@/lib/expense-validators';
import { requireApiUser } from '@/lib/rbac';
import { createExpense } from '@/services/expenses';
import { readReceipt } from '@/services/receipts';

export const dynamic = 'force-dynamic';

// Multipart: expense fields plus an optional "receipt" file.
export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('expense:create');
    if (auth.response) return auth.response;

    const form = await req.formData();
    const field = (key: string) => {
      const v = form.get(key);
      return typeof v === 'string' && v !== '' ? v : undefined;
    };

    const input = expenseInputSchema.parse({
      amount: field('amount'),
      category: field('category'),
      spentOn: field('spentOn'),
      vendor: field('vendor'),
      description: field('description'),
      eventId: field('eventId'),
      clubId: field('clubId'),
    });

    const file = form.get('receipt');
    const receipt = file instanceof File && file.size > 0 ? await readReceipt(file) : undefined;

    const expense = await createExpense(auth.user, input, receipt);
    return NextResponse.json({ id: expense.id, status: expense.status }, { status: 201 });
  });
}
