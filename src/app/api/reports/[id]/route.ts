import { handle } from '@/lib/api';
import { toCsv } from '@/lib/csv';
import { db } from '@/lib/db';
import { toLocalInput } from '@/lib/datetime';
import { HttpError } from '@/lib/http-error';
import { requireApiUser } from '@/lib/rbac';
import { getExpenseRows, getSemesterArchive } from '@/services/archive';

export const dynamic = 'force-dynamic';

const ist = (d: Date) => toLocalInput(d).replace('T', ' ');
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// CSV exports for a semester: ?type=events or ?type=expenses (CORE only).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const auth = await requireApiUser('admin:manage');
    if (auth.response) return auth.response;

    const { id } = await params;
    const type = new URL(req.url).searchParams.get('type');
    const semester = await db.semester.findUnique({ where: { id }, select: { label: true } });
    if (!semester) throw new HttpError(404, 'Semester not found');

    let csv: string;
    if (type === 'expenses') {
      const rows = await getExpenseRows(id);
      csv = toCsv(
        ['Date', 'Club', 'Event', 'Category', 'Vendor', 'Description', 'Amount (INR)', 'Status', 'Reviewed by', 'Review note', 'Receipt', 'Flags'],
        rows.map((r) => [
          ist(r.spentOn).slice(0, 10),
          r.club,
          r.event,
          r.category,
          r.vendor,
          r.description,
          r.amount,
          r.status,
          r.reviewedBy,
          r.reviewNote,
          r.hasReceipt ? 'yes' : 'no',
          r.flags,
        ]),
      );
    } else if (type === 'events') {
      const data = await getSemesterArchive(id, true);
      if (!data) throw new HttpError(404, 'Semester not found');
      csv = toCsv(
        ['Title', 'Club', 'Venue', 'Type', 'Status', 'Start (IST)', 'End (IST)', 'Expected', 'Attendance', 'Planned budget (INR)', 'Approved spend (INR)', 'Cost per attendee (INR)', 'Conflicts'],
        data.events.map((e) => [
          e.title,
          e.club,
          e.venue,
          e.type,
          e.status,
          ist(e.start),
          ist(e.end),
          e.expected,
          e.attendance,
          e.planned,
          e.spent,
          e.costPerAttendee === null ? null : Math.round(e.costPerAttendee),
          e.conflicts,
        ]),
      );
    } else {
      throw new HttpError(400, 'Use ?type=events or ?type=expenses');
    }

    // The BOM makes Excel read the file as UTF-8.
    return new Response('\uFEFF' + csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${slug(semester.label)}-${type}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  });
}
