import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handle } from '@/lib/api';
import { db } from '@/lib/db';
import { HttpError } from '@/lib/http-error';
import { requireApiUser } from '@/lib/rbac';
import { eventInputSchema } from '@/lib/validators';
import { createEvent } from '@/services/events';
import { eventVisibilityWhere, topOpenSeverity } from '@/services/queries';

export const dynamic = 'force-dynamic';

const rangeSchema = z.object({ start: z.string().min(1), end: z.string().min(1) });

// Calendar feed in FullCalendar's event format (events plus blackout blocks as background events).
export async function GET(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('calendar:view');
    if (auth.response) return auth.response;
    const { user } = auth;

    const { searchParams } = new URL(req.url);
    const range = rangeSchema.parse({ start: searchParams.get('start'), end: searchParams.get('end') });
    const start = new Date(range.start);
    const end = new Date(range.end);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new HttpError(400, 'Invalid date range');
    }

    const [events, blocks] = await Promise.all([
      db.event.findMany({
        where: {
          AND: [
            { status: { in: ['PENDING', 'VERIFIED'] }, start: { lt: end }, end: { gt: start } },
            eventVisibilityWhere(user),
          ],
        },
        include: {
          venue: { select: { name: true } },
          club: { select: { name: true } },
          flagsAsA: { where: { status: 'OPEN' }, select: { severity: true } },
          flagsAsB: { where: { status: 'OPEN' }, select: { severity: true } },
        },
      }),
      db.academicBlock.findMany({ where: { start: { lt: end }, end: { gt: start } } }),
    ]);

    const items = [
      ...events.map((e) => {
        const severity = user.role === 'MEMBER' ? null : topOpenSeverity(e.flagsAsA, e.flagsAsB);
        return {
          id: e.id,
          title: e.title,
          start: e.start.toISOString(),
          end: e.end.toISOString(),
          classNames: [`status-${e.status.toLowerCase()}`, ...(severity ? [`sev-${severity.toLowerCase()}`] : [])],
          extendedProps: { venue: e.venue.name, club: e.club.name, status: e.status, severity },
        };
      }),
      ...blocks.map((b) => ({
        id: `block-${b.id}`,
        title: b.title,
        start: b.start.toISOString(),
        end: b.end.toISOString(),
        display: 'background' as const,
        classNames: ['block'],
        extendedProps: { kind: 'block' },
      })),
    ];

    return NextResponse.json({ events: items });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('event:submit');
    if (auth.response) return auth.response;

    const input = eventInputSchema.parse(await req.json());
    const { event, conflicts } = await createEvent(auth.user, input);
    return NextResponse.json({ id: event.id, conflicts: conflicts.length }, { status: 201 });
  });
}
