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
