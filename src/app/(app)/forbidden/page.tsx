import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { requirePageUser } from '@/lib/rbac';

export default async function ForbiddenPage() {
  const user = await requirePageUser();
  return (
    <>
      <PageHeader
        title="No access"
        description={`Your role (${user.role}) does not include this page. Ask the ACM core team if you need access.`}
      />
      <Link href="/calendar" className="text-sm underline underline-offset-4">
        Back to the calendar
      </Link>
    </>
  );
}
