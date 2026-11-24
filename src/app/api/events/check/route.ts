import { NextResponse } from 'next/server';
import { handle } from '@/lib/api';
import { requireApiUser } from '@/lib/rbac';
import { checkInputSchema } from '@/lib/validators';
import { checkConflicts, suggestSlots } from '@/services/events';

export const dynamic = 'force-dynamic';

// Live check used by the event form while the organizer is still typing.
export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('event:submit');
    if (auth.response) return auth.response;

    const input = checkInputSchema.parse(await req.json());
    const result = await checkConflicts(input);
    const suggestions = result.conflicts.length > 0 ? await suggestSlots(input) : [];
    return NextResponse.json({ ...result, suggestions });
  });
}
