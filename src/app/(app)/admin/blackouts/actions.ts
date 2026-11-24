'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { parseLocalInput } from '@/lib/datetime';
import { requireActionUser } from '@/lib/rbac';
import { blockInputSchema } from '@/lib/validators';
import { createBlock, deleteBlock } from '@/services/events';

function refresh() {
  revalidatePath('/admin/blackouts');
  revalidatePath('/calendar');
  revalidatePath('/review');
}

export async function createBlockAction(formData: FormData) {
  const actor = await requireActionUser('admin:manage');
  const input = blockInputSchema.parse({
    title: formData.get('title'),
    kind: formData.get('kind'),
    start: parseLocalInput(String(formData.get('start'))).toISOString(),
    end: parseLocalInput(String(formData.get('end'))).toISOString(),
    audience: formData.getAll('audience'),
  });
  await createBlock(actor, input);
  refresh();
}

export async function deleteBlockAction(formData: FormData) {
  const actor = await requireActionUser('admin:manage');
  await deleteBlock(actor, z.string().min(1).parse(formData.get('blockId')));
  refresh();
}
