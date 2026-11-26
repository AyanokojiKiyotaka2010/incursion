import type { FlagStatus, Prisma } from '@prisma/client';
import { SEVERITY_RANK, type Severity } from './conflicts';

/** Which events a user may see (CORE: all; EXEC: verified + own club; MEMBER: verified). */
export function eventVisibilityWhere(user: {
  role: 'MEMBER' | 'EXEC' | 'CORE';
  clubId: string | null;
}): Prisma.EventWhereInput {
  if (user.role === 'CORE') return {};
  if (user.role === 'EXEC' && user.clubId) {
    return { OR: [{ status: 'VERIFIED' }, { clubId: user.clubId }] };
  }
  return { status: 'VERIFIED' };
}

export function topOpenSeverity(...lists: { severity: Severity }[][]): Severity | null {
  let top: Severity | null = null;
  for (const list of lists) {
    for (const f of list) {
      if (top === null || SEVERITY_RANK[f.severity] > SEVERITY_RANK[top]) top = f.severity;
    }
  }
  return top;
}

export const eventWithFlagsInclude = {
  venue: true,
  club: true,
  retrospective: true,
  organizer: { select: { name: true, email: true } },
  flagsAsA: {
    include: {
      eventB: { include: { venue: true, club: true } },
      block: true,
      decidedBy: { select: { name: true } },
    },
  },
  flagsAsB: {
    include: {
      eventA: { include: { venue: true, club: true } },
      decidedBy: { select: { name: true } },
    },
  },
} satisfies Prisma.EventInclude;

export type EventWithFlags = Prisma.EventGetPayload<{ include: typeof eventWithFlagsInclude }>;

export interface FlagView {
  id: string;
  severity: Severity;
  status: FlagStatus;
  reasons: string[];
  coreNote: string | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  other: {
    kind: 'EVENT' | 'BLOCK';
    title: string;
    start: Date;
    end: Date;
    venue: string | null;
    club: string | null;
  };
}

/** One list of conflicts for an event, seen from that event's side, open ones first. */
export function flagViewsFor(e: EventWithFlags): FlagView[] {
  const views: FlagView[] = [];

  for (const f of e.flagsAsA) {
    const base = {
      id: f.id,
      severity: f.severity,
      status: f.status,
      reasons: f.reasons,
      coreNote: f.coreNote,
      decidedBy: f.decidedBy?.name ?? null,
      decidedAt: f.decidedAt,
    };
    if (f.eventB) {
      views.push({
        ...base,
        other: {
          kind: 'EVENT',
          title: f.eventB.title,
          start: f.eventB.start,
          end: f.eventB.end,
          venue: f.eventB.venue.name,
          club: f.eventB.club.name,
        },
      });
    } else if (f.block) {
      views.push({
        ...base,
        other: { kind: 'BLOCK', title: f.block.title, start: f.block.start, end: f.block.end, venue: null, club: null },
      });
    }
  }

  for (const f of e.flagsAsB) {
    views.push({
      id: f.id,
      severity: f.severity,
      status: f.status,
      reasons: f.reasons,
      coreNote: f.coreNote,
      decidedBy: f.decidedBy?.name ?? null,
      decidedAt: f.decidedAt,
      other: {
        kind: 'EVENT',
        title: f.eventA.title,
        start: f.eventA.start,
        end: f.eventA.end,
        venue: f.eventA.venue.name,
        club: f.eventA.club.name,
      },
    });
  }

  return views.sort(
    (a, b) =>
      Number(b.status === 'OPEN') - Number(a.status === 'OPEN') ||
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity],
  );
}
