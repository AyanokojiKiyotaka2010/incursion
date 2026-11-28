import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handle } from '@/lib/api';
import { db } from '@/lib/db';
import { requireApiUser } from '@/lib/rbac';
import { guardAi } from '@/services/ai';
import { draftEvent } from '@/services/ai-features';

export const dynamic = 'force-dynamic';

const schema = z.object({ text: z.string().trim().min(8, 'Describe the event in a sentence or two').max(800) });

// Free text -> a draft for the event form. Nothing is saved; the organizer reviews and submits.
export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('event:submit');
    if (auth.response) return auth.response;
    const { text } = schema.parse(await req.json());
    guardAi(auth.user.id);

    const venues = await db.venue.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } });
    return NextResponse.json(await draftEvent(text, venues));
  });
}
