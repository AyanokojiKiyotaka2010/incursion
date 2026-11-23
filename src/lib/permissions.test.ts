import { describe, expect, it } from 'vitest';
import { CAPABILITIES, can, capabilitiesFor, isClubScoped, type Capability } from './permissions';

describe('permissions', () => {
  it('signed-out users can do nothing', () => {
    expect(can(undefined, 'calendar:view')).toBe(false);
    expect(can(null, 'admin:manage')).toBe(false);
  });

  it('MEMBER is read-only', () => {
    expect(can('MEMBER', 'calendar:view')).toBe(true);
    expect(can('MEMBER', 'archive:view')).toBe(true);
    expect(can('MEMBER', 'event:submit')).toBe(false);
    expect(can('MEMBER', 'expense:create')).toBe(false);
    expect(can('MEMBER', 'dashboard:view')).toBe(false);
  });

  it('EXEC can submit events and log expenses but not review or approve', () => {
    expect(can('EXEC', 'event:submit')).toBe(true);
    expect(can('EXEC', 'expense:create')).toBe(true);
    expect(can('EXEC', 'event:review')).toBe(false);
    expect(can('EXEC', 'expense:approve')).toBe(false);
    expect(can('EXEC', 'admin:manage')).toBe(false);
  });

  it('CORE has every capability', () => {
    for (const cap of Object.keys(CAPABILITIES) as Capability[]) {
      expect(can('CORE', cap)).toBe(true);
    }
    expect(capabilitiesFor('CORE')).toHaveLength(Object.keys(CAPABILITIES).length);
  });

  it('only EXEC is club-scoped', () => {
    expect(isClubScoped('EXEC')).toBe(true);
    expect(isClubScoped('CORE')).toBe(false);
    expect(isClubScoped('MEMBER')).toBe(false);
  });
});
