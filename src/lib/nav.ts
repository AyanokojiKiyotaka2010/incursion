import type { Capability } from './permissions';

export type NavIcon =
  | 'calendar'
  | 'events'
  | 'review'
  | 'expenses'
  | 'dashboard'
  | 'archive'
  | 'admin'
  | 'blackout'
  | 'budget'
  | 'semester'
  | 'audit';

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  cap: Capability;
}

export type NavLinkItem = Pick<NavItem, 'href' | 'label' | 'icon'>;

export const NAV: NavItem[] = [
  { href: '/calendar', label: 'Calendar', icon: 'calendar', cap: 'calendar:view' },
  { href: '/events', label: 'Events', icon: 'events', cap: 'calendar:view' },
  { href: '/review', label: 'Review queue', icon: 'review', cap: 'event:review' },
  { href: '/expenses', label: 'Expenses', icon: 'expenses', cap: 'expense:view' },
  { href: '/dashboard', label: 'Dashboard', icon: 'dashboard', cap: 'dashboard:view' },
  { href: '/archive', label: 'Archive', icon: 'archive', cap: 'archive:view' },
  { href: '/admin', label: 'Users & roles', icon: 'admin', cap: 'admin:manage' },
  { href: '/admin/blackouts', label: 'Blackout dates', icon: 'blackout', cap: 'admin:manage' },
  { href: '/admin/budget', label: 'Budget', icon: 'budget', cap: 'admin:manage' },
  { href: '/admin/semesters', label: 'Semesters', icon: 'semester', cap: 'admin:manage' },
  { href: '/admin/audit', label: 'Audit log', icon: 'audit', cap: 'audit:view' },
];
