import { NextResponse } from 'next/server';
import { handle } from '@/lib/api';
import { requireApiUser } from '@/lib/rbac';
import { eventInputSchema } from '@/lib/validators';
import { updateEvent } from '@/services/events';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const auth = await requireApiUser('event:submit');
    if (auth.response) return auth.response;

    const { id } = await params;
    const input = eventInputSchema.parse(await req.json());
    const { event, conflicts } = await updateEvent(auth.user, id, input);
    return NextResponse.json({ id: event.id, conflicts: conflicts.length });
  });
}
