/**
 * Pure RBAC definitions (no framework imports) so they are trivially unit-testable.
 * Server helpers that use the session live in rbac.ts.
 */

export type Role = 'MEMBER' | 'EXEC' | 'CORE';

export const CAPABILITIES = {
  'calendar:view': ['MEMBER', 'EXEC', 'CORE'],
  'archive:view': ['MEMBER', 'EXEC', 'CORE'],
  'event:submit': ['EXEC', 'CORE'],
  'event:review': ['CORE'],
  'expense:view': ['EXEC', 'CORE'],
  'expense:create': ['EXEC', 'CORE'],
  'expense:approve': ['CORE'],
  'dashboard:view': ['EXEC', 'CORE'],
  'admin:manage': ['CORE'],
  'audit:view': ['CORE'],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(role: Role | null | undefined, capability: Capability): boolean {
  if (!role) return false;
  return (CAPABILITIES[capability] as readonly Role[]).includes(role);
}

export function capabilitiesFor(role: Role): Capability[] {
  return (Object.keys(CAPABILITIES) as Capability[]).filter((c) => can(role, c));
}

/** EXECs only see and edit their own club's data; CORE sees everything. */
export function isClubScoped(role: Role): boolean {
  return role === 'EXEC';
}

type EventScope = { clubId: string; status: string };
type UserScope = { role: Role; clubId: string | null };

/** CORE can edit any live event; EXEC only their own club's. Rejected/cancelled events are frozen. */
export function canEditEvent(user: UserScope, event: EventScope): boolean {
  if (event.status === 'REJECTED' || event.status === 'CANCELLED') return false;
  if (user.role === 'CORE') return true;
  return user.role === 'EXEC' && !!user.clubId && user.clubId === event.clubId;
}

/** Everyone sees verified events; EXEC also sees their own club's; CORE sees everything. */
export function canViewEvent(user: UserScope, event: EventScope): boolean {
  if (user.role === 'CORE') return true;
  if (event.status === 'VERIFIED') return true;
  return user.role === 'EXEC' && !!user.clubId && user.clubId === event.clubId;
}

/** CORE, or the exec of the organizing club, once a verified event has finished. */
export function canRecordRetro(
  user: { role: Role; clubId: string | null },
  event: { clubId: string; status: string; end: Date },
  now: Date = new Date(),
): boolean {
  if (event.status !== 'VERIFIED' || event.end.getTime() > now.getTime()) return false;
  if (user.role === 'CORE') return true;
  return user.role === 'EXEC' && !!user.clubId && user.clubId === event.clubId;
}
