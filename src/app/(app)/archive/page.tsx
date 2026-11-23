import { ComingSoon } from '@/components/coming-soon';
import { PageHeader } from '@/components/page-header';
import { requirePageUser } from '@/lib/rbac';

export default async function Page() {
  await requirePageUser('archive:view');
  return (
    <>
      <PageHeader title="Archive" description="Past semesters, events, spending and lessons learned." />
      <ComingSoon phase={5} items={['Searchable history by semester', 'Event retrospectives and cost per attendee', 'Semester handover report']} />
    </>
  );
}
