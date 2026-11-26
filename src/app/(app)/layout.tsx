import { AppShell } from '@/components/app-shell';
import { db } from '@/lib/db';
import { NAV } from '@/lib/nav';
import { can } from '@/lib/permissions';
import { requirePageUser } from '@/lib/rbac';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const items = NAV.filter((item) => can(user.role, item.cap)).map(({ href, label, icon }) => ({
    href,
    label,
    icon,
  }));

  const [unread, recent] = await Promise.all([
    db.notification.count({ where: { userId: user.id, readAt: null } }),
    db.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { id: true, title: true, body: true, href: true, createdAt: true, readAt: true },
    }),
  ]);

  return (
    <AppShell
      user={{ name: user.name, email: user.email, image: user.image, role: user.role }}
      items={items}
      unread={unread}
      notifications={recent.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        href: n.href,
        createdAt: n.createdAt.toISOString(),
        read: n.readAt !== null,
      }))}
    >
      {children}
    </AppShell>
  );
}
