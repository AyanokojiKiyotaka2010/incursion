import { z } from 'zod';
import { parseLocalInput } from '@/lib/datetime';
import { EXPENSE_CATEGORIES } from '@/lib/expense-constants';

export const expenseInputSchema = z
  .object({
    amount: z.coerce
      .number()
      .positive('Enter an amount')
      .max(10_000_000, 'Amount is too large')
      .transform((n) => Math.round(n * 100) / 100),
    category: z.enum(EXPENSE_CATEGORIES),
    spentOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick the date of the expense')
      .transform((d) => parseLocalInput(`${d}T12:00`)),
    vendor: z
      .string()
      .trim()
      .max(100)
      .optional()
      .transform((v) => v || undefined),
    description: z.string().trim().min(3, 'Describe the expense').max(300),
    eventId: z.string().min(1).optional(),
    clubId: z.string().min(1).optional(),
  })
  .refine((v) => v.spentOn.getTime() <= Date.now() + 36 * 3_600_000, {
    message: 'The date is in the future',
    path: ['spentOn'],
  });

export type ExpenseInput = z.infer<typeof expenseInputSchema>;

export const budgetInputSchema = z.object({
  semesterId: z.string().min(1),
  total: z.coerce.number().min(0).max(100_000_000),
  threshold: z.coerce.number().min(0).max(100_000_000),
  allocations: z.record(z.enum(EXPENSE_CATEGORIES), z.coerce.number().min(0).max(100_000_000)),
});

export type BudgetInput = z.infer<typeof budgetInputSchema>;
