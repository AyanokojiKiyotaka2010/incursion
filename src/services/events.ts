/**
 * Event orchestration: talks to the DB, delegates all clash logic to the pure engine in
 * conflicts.ts / slots.ts. The system only flags; every decision is made (and logged) by CORE.
 */
import type { NotificationKind, Prisma } from '@prisma/client';
import type { CheckResponse, ConflictView, SlotView } from '@/lib/check-types';
import { db } from '@/lib/db';
import { startOfLocalDay } from '@/lib/datetime';
import { HttpError } from '@/lib/http-error';
import { canEditEvent } from '@/lib/permissions';
import type { SessionUser } from '@/lib/rbac';
import type { BlockInput, CheckInput, EventInput } from '@/lib/validators';
import {
  canonicalPair,
  capacityWarning,
  DEFAULT_CONFIG,
  detectConflicts,
  SEVERITY_RANK,
  topSeverity,
  type BlockLike,
  type Conflict,
  type EventLike,
  type EventType,
  type Severity,
} from './conflicts';
import { findBestSlots } from './slots';

type Tx = Prisma.TransactionClient;
const TX = { timeout: 15_000 };
const LIVE = ['PENDING', 'VERIFIED'] as const;
const DAY_MS = 86_400_000;

// ───────────────────────── mapping helpers ─────────────────────────

export function eventToLike(e: {
  id: string;
  title: string;
  type: EventType;
  start: Date;
  end: Date;
  venueId: string;
  audience: string[];
  expectedAudience: number;
}): EventLike {
  return {
    id: e.id,
    title: e.title,
    type: e.type,
    start: e.start,
    end: e.end,
    venueId: e.venueId,
    audience: e.audience,
    expectedAudience: e.expectedAudience,
  };
}

export function blockToLike(b: { id: string; title: string; start: Date; end: Date; audience: string[] }): BlockLike {
  return { id: b.id, title: b.title, start: b.start, end: b.end, audience: b.audience };
}

/** Live events and blackout blocks near a time range (padded by the turnaround buffer). */
async function findRelevant(range: { start: Date; end: Date }, client: Tx = db) {
  const pad = DEFAULT_CONFIG.bufferMin * 60_000;
  const lo = new Date(range.start.getTime() - pad);
  const hi = new Date(range.end.getTime() + pad);
  const [events, blocks] = await Promise.all([
    client.event.findMany({
      where: { status: { in: [...LIVE] }, start: { lt: hi }, end: { gt: lo } },
      include: { venue: { select: { name: true } }, club: { select: { name: true } } },
    }),
    client.academicBlock.findMany({ where: { start: { lt: range.end }, end: { gt: range.start } } }),
  ]);
  return { events, blocks };
}

async function audit(
  tx: Tx,
  actorId: string,
  action: string,
  entityId: string,
  before: Prisma.InputJsonValue | null,
  after: Prisma.InputJsonValue | null,
  entity = 'Event',
) {
  await tx.auditLog.create({
    data: { actorId, action, entity, entityId, before: before ?? undefined, after: after ?? undefined },
  });
}

function snapshot(e: {
  title: string;
  type: string;
  start: Date;
  end: Date;
  venueId: string;
  clubId: string;
  audience: string[];
  expectedAudience: number;
  status: string;
  plannedBudget: Prisma.Decimal | null;
}): Prisma.InputJsonObject {
  return {
    title: e.title,
    type: e.type,
    start: e.start.toISOString(),
    end: e.end.toISOString(),
    venueId: e.venueId,
    clubId: e.clubId,
    audience: e.audience,
    expectedAudience: e.expectedAudience,
    status: e.status,
    plannedBudget: e.plannedBudget === null ? null : Number(e.plannedBudget),
  };
}

async function notify(
  tx: Tx,
  userIds: string[],
  n: { kind: NotificationKind; title: string; body?: string; href?: string },
) {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return;
  await tx.notification.createMany({ data: unique.map((userId) => ({ userId, ...n })) });
}

async function notifyCoreOfFlags(
  tx: Tx,
  actorId: string,
  eventTitle: string,
  created: { severity: Severity; reasons: string[] }[],
) {
  if (created.length === 0) return;
  const worst = [...created].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity])[0];
  const core = await tx.user.findMany({
    where: { role: 'CORE', id: { not: actorId } },
    select: { id: true },
  });
  const level = worst.severity.charAt(0) + worst.severity.slice(1).toLowerCase();
  await notify(
    tx,
    core.map((u) => u.id),
    {
      kind: 'CONFLICT_FLAGGED',
      title: `${level} conflict: ${eventTitle}`,
      body: worst.reasons[0],
      href: '/review',
    },
  );
}

// ───────────────────────── live check and suggestions ─────────────────────────

export async function checkConflicts(
  input: CheckInput,
  client: Tx = db,
): Promise<Omit<CheckResponse, 'suggestions'>> {
  const { events, blocks } = await findRelevant(input, client);

  const candidate: EventLike = {
    id: input.excludeEventId ?? '__new__',
    title: 'New event',
    type: input.type,
    start: input.start,
    end: input.end,
    venueId: input.venueId,
    audience: input.audience,
    expectedAudience: input.expectedAudience,
  };

  const conflicts = detectConflicts(candidate, events.map(eventToLike), blocks.map(blockToLike));
  const eventById = new Map(events.map((e) => [e.id, e]));
  const blockById = new Map(blocks.map((b) => [b.id, b]));

  const views: ConflictView[] = conflicts.flatMap((c): ConflictView[] => {
    if (c.withKind === 'EVENT') {
      const e = eventById.get(c.withId);
      if (!e) return [];
      return [
        {
          withId: e.id,
          withKind: 'EVENT',
          severity: c.severity,
          reasons: c.reasons,
          title: e.title,
          start: e.start.toISOString(),
          end: e.end.toISOString(),
          venueName: e.venue.name,
          clubName: e.club.name,
        },
      ];
    }
    const b = blockById.get(c.withId);
    if (!b) return [];
    return [
      {
        withId: b.id,
        withKind: 'BLOCK',
        severity: c.severity,
        reasons: c.reasons,
        title: b.title,
        start: b.start.toISOString(),
        end: b.end.toISOString(),
        venueName: null,
        clubName: null,
      },
    ];
  });

  let capacity: string | null = null;
  if (input.venueId) {
    const venue = await client.venue.findUnique({ where: { id: input.venueId } });
    if (venue) capacity = capacityWarning(input.expectedAudience, venue.capacity, venue.name);
  }

  return { conflicts: views, topSeverity: topSeverity(conflicts), capacityWarning: capacity };
}

export async function suggestSlots(input: CheckInput, now = new Date()): Promise<SlotView[]> {
  const durationMin = Math.round((input.end.getTime() - input.start.getTime()) / 60_000);
  const windowStart = new Date(Math.max(now.getTime(), startOfLocalDay(input.start).getTime()));
  const windowEnd = new Date(windowStart.getTime() + 14 * DAY_MS);
  const { events, blocks } = await findRelevant({ start: windowStart, end: windowEnd });

  return findBestSlots({
    durationMin,
    audience: input.audience,
    type: input.type,
    venueId: input.venueId || undefined,
    existing: events.filter((e) => e.id !== input.excludeEventId).map(eventToLike),
    blocks: blocks.map(blockToLike),
    windowStart,
    windowEnd,
    limit: 3,
  }).map((s) => ({
    start: s.start.toISOString(),
    end: s.end.toISOString(),
    score: s.score,
    reasons: s.reasons,
  }));
}

// ───────────────────────── flag syncing ─────────────────────────

/**
 * Brings the ConflictFlag rows for one event in line with the engine's current answer.
 * Decided flags for a still-clashing pair are kept; open flags that no longer apply are removed.
 */
export async function syncFlags(tx: Tx, eventId: string) {
  const ev = await tx.event.findUniqueOrThrow({ where: { id: eventId } });
  const { events, blocks } = await findRelevant({ start: ev.start, end: ev.end }, tx);
  const conflicts: Conflict[] = detectConflicts(
    eventToLike(ev),
    events.map(eventToLike),
    blocks.map(blockToLike),
  );

  const existing = await tx.conflictFlag.findMany({
    where: { OR: [{ eventAId: ev.id }, { eventBId: ev.id }] },
  });

  const keep = new Set<string>();
  const created: { id: string; severity: Severity; reasons: string[] }[] = [];

  for (const c of conflicts) {
    const isEvent = c.withKind === 'EVENT';
    const pair: [string, string | null] = isEvent ? canonicalPair(ev.id, c.withId) : [ev.id, null];
    const [a, b] = pair;
    const found = existing.find((f) =>
      isEvent ? f.eventAId === a && f.eventBId === b : f.eventAId === ev.id && f.blockId === c.withId,
    );

    if (found) {
      keep.add(found.id);
      if (found.status === 'OPEN') {
        await tx.conflictFlag.update({
          where: { id: found.id },
          data: { severity: c.severity, reasons: c.reasons },
        });
      }
      continue;
    }

    const flag = await tx.conflictFlag.create({
      data: isEvent
        ? { eventAId: a, eventBId: b, severity: c.severity, reasons: c.reasons }
        : { eventAId: ev.id, blockId: c.withId, severity: c.severity, reasons: c.reasons },
    });
    keep.add(flag.id);
    created.push({ id: flag.id, severity: c.severity, reasons: c.reasons });
  }

  const stale = existing.filter((f) => !keep.has(f.id) && f.status === 'OPEN').map((f) => f.id);
  if (stale.length > 0) await tx.conflictFlag.deleteMany({ where: { id: { in: stale } } });

  return { conflicts, created };
}

async function resyncEventsInRange(tx: Tx, start: Date, end: Date) {
  const events = await tx.event.findMany({
    where: { status: { in: [...LIVE] }, start: { lt: end }, end: { gt: start } },
    select: { id: true },
  });
  for (const e of events) await syncFlags(tx, e.id);
}

// ───────────────────────── create / update ─────────────────────────

async function semesterFor(tx: Tx, at: Date) {
  const s = await tx.semester.findFirst({
    where: { start: { lte: at }, end: { gte: at }, isClosed: false },
  });
  if (!s) throw new HttpError(400, 'No open semester covers that date. Ask the core team to set one up.');
  return s;
}

async function assertVenue(tx: Tx, venueId: string) {
  const v = await tx.venue.findUnique({ where: { id: venueId }, select: { id: true } });
  if (!v) throw new HttpError(400, 'Unknown venue');
}

export async function createEvent(user: SessionUser, input: EventInput) {
  const clubId = user.role === 'CORE' ? (input.clubId ?? user.clubId) : user.clubId;
  if (!clubId) {
    throw new HttpError(400, 'Your account is not linked to a club yet. Ask the core team to assign one.');
  }

  return db.$transaction(async (tx) => {
    await assertVenue(tx, input.venueId);
    const semester = await semesterFor(tx, input.start);
    const event = await tx.event.create({
      data: {
        title: input.title,
        description: input.description,
        type: input.type,
        start: input.start,
        end: input.end,
        venueId: input.venueId,
        clubId,
        organizerId: user.id,
        semesterId: semester.id,
        audience: input.audience,
        expectedAudience: input.expectedAudience,
        plannedBudget: input.plannedBudget,
        status: 'PENDING',
      },
    });
    const { conflicts, created } = await syncFlags(tx, event.id);
    await audit(tx, user.id, 'event.create', event.id, null, snapshot(event));
    await notifyCoreOfFlags(tx, user.id, event.title, created);
    return { event, conflicts };
  }, TX);
}

export async function updateEvent(user: SessionUser, id: string, input: EventInput) {
  return db.$transaction(async (tx) => {
    const existing = await tx.event.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Event not found');
    if (!canEditEvent(user, existing)) throw new HttpError(403, 'You cannot edit this event');

    await assertVenue(tx, input.venueId);
    const semester = await semesterFor(tx, input.start);
    const clubId = user.role === 'CORE' ? (input.clubId ?? existing.clubId) : existing.clubId;
    // Edits by a club send the event back for review; CORE edits keep the current status.
    const status = user.role === 'CORE' ? existing.status : 'PENDING';

    const updated = await tx.event.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description ?? null,
        type: input.type,
        start: input.start,
        end: input.end,
        venueId: input.venueId,
        clubId,
        semesterId: semester.id,
        audience: input.audience,
        expectedAudience: input.expectedAudience,
        plannedBudget: input.plannedBudget ?? null,
        status,
      },
    });

    // Earlier decisions were about the old slot, so start fresh. The audit log keeps the history.
    await tx.conflictFlag.deleteMany({ where: { OR: [{ eventAId: id }, { eventBId: id }] } });
    const { conflicts, created } = await syncFlags(tx, id);

    await audit(tx, user.id, 'event.update', id, snapshot(existing), snapshot(updated));
    await notifyCoreOfFlags(tx, user.id, updated.title, created);
    return { event: updated, conflicts };
  }, TX);
}

// ───────────────────────── CORE decisions ─────────────────────────

export async function decideFlag(
  actor: SessionUser,
  flagId: string,
  decision: 'ACCEPTED' | 'RESOLVED',
  note: string,
) {
  await db.$transaction(async (tx) => {
    const flag = await tx.conflictFlag.findUnique({
      where: { id: flagId },
      include: { eventA: true, eventB: true },
    });
    if (!flag) throw new HttpError(404, 'Conflict not found');
    if (flag.status !== 'OPEN') throw new HttpError(409, 'This conflict has already been decided');

    await tx.conflictFlag.update({
      where: { id: flagId },
      data: { status: decision, coreNote: note, decidedById: actor.id, decidedAt: new Date() },
    });
    await audit(
      tx,
      actor.id,
      `flag.${decision.toLowerCase()}`,
      flagId,
      { status: 'OPEN' },
      { status: decision, note },
      'ConflictFlag',
    );

    const organizers = [flag.eventA.organizerId, flag.eventB?.organizerId].filter(
      (x): x is string => !!x && x !== actor.id,
    );
    await notify(tx, organizers, {
      kind: 'CONFLICT_DECIDED',
      title: `Conflict ${decision === 'ACCEPTED' ? 'accepted' : 'resolved'}: ${flag.eventA.title}`,
      body: note,
      href: `/events/${flag.eventAId}`,
    });
  }, TX);
}

export async function verifyEvent(actor: SessionUser, id: string) {
  await db.$transaction(async (tx) => {
    const ev = await tx.event.findUnique({ where: { id } });
    if (!ev) throw new HttpError(404, 'Event not found');
    if (ev.status !== 'PENDING') throw new HttpError(409, 'Only pending events can be verified');

    const open = await tx.conflictFlag.count({
      where: { status: 'OPEN', OR: [{ eventAId: id }, { eventBId: id }] },
    });
    if (open > 0) throw new HttpError(409, 'Decide every open conflict before verifying');

    await tx.event.update({ where: { id }, data: { status: 'VERIFIED' } });
    await audit(tx, actor.id, 'event.verify', id, { status: ev.status }, { status: 'VERIFIED' });
    await notify(tx, [ev.organizerId], {
      kind: 'EVENT_VERIFIED',
      title: `Approved: ${ev.title}`,
      href: `/events/${id}`,
    });
  }, TX);
}

export async function rejectEvent(actor: SessionUser, id: string, note: string) {
  await db.$transaction(async (tx) => {
    const ev = await tx.event.findUnique({ where: { id } });
    if (!ev) throw new HttpError(404, 'Event not found');
    if (ev.status !== 'PENDING') throw new HttpError(409, 'Only pending events can be rejected');

    await tx.event.update({ where: { id }, data: { status: 'REJECTED' } });
    // Its open clashes no longer matter.
    await tx.conflictFlag.updateMany({
      where: { status: 'OPEN', OR: [{ eventAId: id }, { eventBId: id }] },
      data: {
        status: 'RESOLVED',
        coreNote: `Event rejected: ${note}`,
        decidedById: actor.id,
        decidedAt: new Date(),
      },
    });
    await audit(tx, actor.id, 'event.reject', id, { status: ev.status }, { status: 'REJECTED', note });
    await notify(tx, [ev.organizerId], {
      kind: 'EVENT_REJECTED',
      title: `Not approved: ${ev.title}`,
      body: note,
      href: `/events/${id}`,
    });
  }, TX);
}

// ───────────────────────── blackout dates ─────────────────────────

export async function createBlock(actor: SessionUser, input: BlockInput) {
  await db.$transaction(async (tx) => {
    const semester = await tx.semester.findFirst({
      where: { start: { lte: input.start }, end: { gte: input.start } },
    });
    if (!semester) throw new HttpError(400, 'No semester covers the start date');

    const block = await tx.academicBlock.create({
      data: {
        title: input.title,
        kind: input.kind,
        start: input.start,
        end: input.end,
        audience: input.audience,
        semesterId: semester.id,
      },
    });
    await audit(
      tx,
      actor.id,
      'block.create',
      block.id,
      null,
      { title: block.title, kind: block.kind, start: block.start.toISOString(), end: block.end.toISOString() },
      'AcademicBlock',
    );
    // Existing events that now fall inside the blackout get flagged.
    await resyncEventsInRange(tx, block.start, block.end);
  }, TX);
}

export async function deleteBlock(actor: SessionUser, id: string) {
  await db.$transaction(async (tx) => {
    const block = await tx.academicBlock.findUnique({ where: { id } });
    if (!block) throw new HttpError(404, 'Blackout not found');
    await tx.academicBlock.delete({ where: { id } }); // its flags cascade
    await audit(tx, actor.id, 'block.delete', id, { title: block.title }, null, 'AcademicBlock');
  }, TX);
}
