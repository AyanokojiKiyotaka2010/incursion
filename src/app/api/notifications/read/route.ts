import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handle } from '@/lib/api';
import { db } from '@/lib/db';
import { requireApiUser } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ id: z.string().min(1).optional() });

// Marks one notification (or all) as read, only ever for the signed-in user.
export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser();
    if (auth.response) return auth.response;

    const { id } = bodySchema.parse(await req.json().catch(() => ({})));
    const result = await db.notification.updateMany({
      where: { userId: auth.user.id, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ updated: result.count });
  });
}
