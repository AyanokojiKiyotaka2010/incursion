'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireActionUser } from '@/lib/rbac';

const schema = z.object({
  userId: z.string().min(1),
  role: z.enum(['MEMBER', 'EXEC', 'CORE']),
  clubId: z.string().min(1).optional(),
});

export async function updateUser(formData: FormData) {
  const actor = await requireActionUser('admin:manage');
  const input = schema.parse({
    userId: formData.get('userId'),
    role: formData.get('role'),
    clubId: formData.get('clubId') || undefined,
  });

  // Guard against locking yourself out of the admin page.
  if (input.userId === actor.id && input.role !== 'CORE') {
    throw new Error('You cannot remove your own CORE access');
  }

  const before = await db.user.findUnique({
    where: { id: input.userId },
    select: { role: true, clubId: true },
  });
  if (!before) throw new Error('User not found');

  const after = { role: input.role, clubId: input.clubId ?? null };
  await db.user.update({ where: { id: input.userId }, data: after });
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      action: 'user.update',
      entity: 'User',
      entityId: input.userId,
      before,
      after,
    },
  });

  revalidatePath('/admin');
}
