import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handle } from '@/lib/api';
import { AUDIENCE_OPTIONS, EVENT_TYPES } from '@/lib/constants';
import { requireApiUser } from '@/lib/rbac';
import { getInsights } from '@/services/archive';

export const dynamic = 'force-dynamic';

const schema = z.object({
  type: z.enum(EVENT_TYPES),
  audience: z.array(z.enum(AUDIENCE_OPTIONS)).min(1),
  expectedAudience: z.coerce.number().int().min(0).default(0),
});

// "Learn from the past": similar finished events, what they cost and what their organizers learned.
export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('event:submit');
    if (auth.response) return auth.response;
    const input = schema.parse(await req.json());
    return NextResponse.json(await getInsights(input));
  });
}
