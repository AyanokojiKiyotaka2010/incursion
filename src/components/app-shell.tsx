'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { signOut } from 'next-auth/react';
import {
  Archive,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { NotificationBell, type NotificationItem } from '@/components/notification-bell';
import type { NavIcon, NavLinkItem } from '@/lib/nav';
import { cn } from '@/lib/utils';

const ICONS: Record<NavIcon, LucideIcon> = {
  calendar: CalendarDays,
  events: ListChecks,
  review: ShieldCheck,
  expenses: Receipt,
  dashboard: LayoutDashboard,
  archive: Archive,
  admin: Settings,
  blackout: CalendarOff,
  budget: Wallet,
  semester: CalendarRange,
  audit: ScrollText,
};

interface ShellUser {
  name: string | null;
  email: string | null;
  image: string | null;
  role: string;
}

function initials(name: string | null, email: string | null) {
  const source = name?.trim() || email || '?';
  return source
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function Avatar({ user }: { user: ShellUser }) {
  if (user.image) {
    return (
      <Image
        src={user.image}
        alt=""
        width={28}
        height={28}
        className="size-7 rounded-full object-cover"
      />
    );
  }
  return (
    <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-xs font-medium">
      {initials(user.name, user.email)}
    </span>
  );
}

function Brand() {
  return (
    <Link href="/calendar" className="flex h-14 items-center px-5 text-base font-semibold tracking-tight">
      ClubSync
    </Link>
  );
}

function NavLinks({ items, onNavigate }: { items: NavLinkItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  // Highlight only the most specific match, so /admin/blackouts does not also light up /admin.
  const activeHref = items
    .filter((i) => pathname === i.href || pathname.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="flex flex-col gap-0.5 px-3 py-2">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = item.href === activeHref;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
              active
                ? 'bg-accent font-medium text-accent-foreground'
                : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
            )}
          >
            <Icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({
  user,
  items,
  unread,
  notifications,
  children,
}: {
  user: ShellUser;
  items: NavLinkItem[];
  unread: number;
  notifications: NotificationItem[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r bg-card md:flex">
        <Brand />
        <NavLinks items={items} />
      </aside>

      <div className="md:pl-60">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-60 p-0">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <Brand />
              <NavLinks items={items} onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>

          <div className="flex-1" />

          <NotificationBell unread={unread} items={notifications} />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="gap-2 px-2">
                <Avatar user={user} />
                <span className="hidden text-sm sm:inline">{user.name ?? user.email}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="space-y-1">
                <div className="truncate text-sm font-medium">{user.name ?? 'Signed in'}</div>
                <div className="truncate text-xs font-normal text-muted-foreground">{user.email}</div>
                <Badge variant="outline" className="mt-1">
                  {user.role}
                </Badge>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => signOut({ callbackUrl: '/' })}>
                <LogOut className="size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="mx-auto max-w-6xl p-6">{children}</main>
      </div>
    </div>
  );
}
