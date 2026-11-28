import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handle } from '@/lib/api';
import { db } from '@/lib/db';
import { formatRange } from '@/lib/datetime';
import { HttpError } from '@/lib/http-error';
import { requireApiUser } from '@/lib/rbac';
import { guardAi } from '@/services/ai';
import { explainConflict } from '@/services/ai-features';
import { suggestSlots } from '@/services/events';

export const dynamic = 'force-dynamic';

const schema = z.object({ flagId: z.string().min(1) });

// Explains one conflict in plain English. The facts and the alternative slots come from our own
// conflict engine; the model only writes them up. It never decides.
export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('event:review');
    if (auth.response) return auth.response;
    const { flagId } = schema.parse(await req.json());
    guardAi(auth.user.id);

    const flag = await db.conflictFlag.findUnique({
      where: { id: flagId },
      include: {
        eventA: { include: { venue: true, club: true } },
        eventB: { include: { venue: true, club: true } },
        block: true,
      },
    });
    if (!flag) throw new HttpError(404, 'Conflict not found');

    const describe = (e: NonNullable<typeof flag.eventA>) => ({
      title: e.title,
      club: e.club.name,
      venue: e.venue.name,
      type: e.type,
      when: formatRange(e.start, e.end),
      audience: e.audience,
      expectedAttendance: e.expectedAudience,
      status: e.status,
    });

    const alternatives = await suggestSlots({
      type: flag.eventA.type,
      start: flag.eventA.start,
      end: flag.eventA.end,
      venueId: flag.eventA.venueId,
      audience: flag.eventA.audience,
      expectedAudience: flag.eventA.expectedAudience,
      excludeEventId: flag.eventA.id,
    });

    const facts = {
      severity: flag.severity,
      engineReasons: flag.reasons,
      firstEvent: describe(flag.eventA),
      secondEvent: flag.eventB ? describe(flag.eventB) : null,
      blackout: flag.block ? { title: flag.block.title, when: formatRange(flag.block.start, flag.block.end) } : null,
      alternativeSlotsForFirstEvent: alternatives.map((s) => `${formatRange(s.start, s.end)} (score ${s.score})`),
    };

    return NextResponse.json(await explainConflict(facts));
  });
}
