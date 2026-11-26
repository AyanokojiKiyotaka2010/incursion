import { describe, expect, it } from 'vitest';
import {
  CAPABILITIES,
  can,
  canEditEvent,
  canRecordRetro,
  canViewEvent,
  capabilitiesFor,
  isClubScoped,
  type Capability,
} from './permissions';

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

  it('EXEC edits only their own club, CORE edits any live event', () => {
    const exec = { role: 'EXEC' as const, clubId: 'a' };
    const core = { role: 'CORE' as const, clubId: null };
    expect(canEditEvent(exec, { clubId: 'a', status: 'PENDING' })).toBe(true);
    expect(canEditEvent(exec, { clubId: 'b', status: 'PENDING' })).toBe(false);
    expect(canEditEvent(core, { clubId: 'b', status: 'VERIFIED' })).toBe(true);
    expect(canEditEvent(core, { clubId: 'b', status: 'REJECTED' })).toBe(false);
    expect(canEditEvent({ role: 'MEMBER', clubId: 'a' }, { clubId: 'a', status: 'PENDING' })).toBe(false);
  });

  it('visibility: members see verified only, execs also their own club', () => {
    const member = { role: 'MEMBER' as const, clubId: null };
    const exec = { role: 'EXEC' as const, clubId: 'a' };
    expect(canViewEvent(member, { clubId: 'a', status: 'VERIFIED' })).toBe(true);
    expect(canViewEvent(member, { clubId: 'a', status: 'PENDING' })).toBe(false);
    expect(canViewEvent(exec, { clubId: 'a', status: 'PENDING' })).toBe(true);
    expect(canViewEvent(exec, { clubId: 'b', status: 'PENDING' })).toBe(false);
    expect(canViewEvent({ role: 'CORE', clubId: null }, { clubId: 'b', status: 'PENDING' })).toBe(true);
  });

  it('retrospectives: only after a verified event ends, by CORE or the organizing exec', () => {
    const past = new Date('2026-10-01T10:00:00Z');
    const now = new Date('2026-11-01T10:00:00Z');
    const ev = { clubId: 'a', status: 'VERIFIED', end: past };
    expect(canRecordRetro({ role: 'EXEC', clubId: 'a' }, ev, now)).toBe(true);
    expect(canRecordRetro({ role: 'EXEC', clubId: 'b' }, ev, now)).toBe(false);
    expect(canRecordRetro({ role: 'CORE', clubId: null }, ev, now)).toBe(true);
    expect(canRecordRetro({ role: 'MEMBER', clubId: null }, ev, now)).toBe(false);
    expect(canRecordRetro({ role: 'CORE', clubId: null }, { ...ev, end: new Date('2026-12-01T10:00:00Z') }, now)).toBe(false);
    expect(canRecordRetro({ role: 'CORE', clubId: null }, { ...ev, status: 'PENDING' }, now)).toBe(false);
  });
});
