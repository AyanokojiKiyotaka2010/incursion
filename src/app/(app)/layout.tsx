import { AppShell } from '@/components/app-shell';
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

  return (
    <AppShell
      user={{ name: user.name, email: user.email, image: user.image, role: user.role }}
      items={items}
    >
      {children}
    </AppShell>
  );
}
