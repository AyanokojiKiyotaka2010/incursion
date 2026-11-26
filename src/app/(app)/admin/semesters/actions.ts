'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { semesterInputSchema } from '@/lib/archive-validators';
import { requireActionUser } from '@/lib/rbac';
import { closeSemester, createSemester } from '@/services/archive';

function refresh() {
  revalidatePath('/admin/semesters');
  revalidatePath('/archive');
  revalidatePath('/dashboard');
  revalidatePath('/expenses');
}

export async function createSemesterAction(formData: FormData) {
  const actor = await requireActionUser('admin:manage');
  const input = semesterInputSchema.parse({
    label: formData.get('label'),
    start: formData.get('start'),
    end: formData.get('end'),
  });
  await createSemester(actor, input);
  refresh();
}

export async function closeSemesterAction(formData: FormData) {
  const actor = await requireActionUser('admin:manage');
  await closeSemester(actor, z.string().min(1).parse(formData.get('semesterId')));
  refresh();
}
