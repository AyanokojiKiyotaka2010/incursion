import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PrintButton } from '@/components/print-button';
import { formatDate, formatDay } from '@/lib/datetime';
import { EXPENSE_CATEGORY_LABEL } from '@/lib/expense-constants';
import { inr } from '@/lib/format';
import { requirePageUser } from '@/lib/rbac';
import { getSemesterArchive } from '@/services/archive';

const th = 'border-b px-2 py-1.5 text-left text-xs font-medium text-neutral-500';
const td = 'border-b px-2 py-1.5 align-top';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 break-inside-avoid-page">
      <h2 className="mb-3 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// A standalone, print-friendly handover document (use "Save as PDF" in the print dialog).
export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser('admin:manage');
  const { id } = await params;
  const data = await getSemesterArchive(id, true);
  if (!data) notFound();
  const { semester, events, flags, retros, summary, clubs, highlights } = data;

  return (
    <main className="mx-auto max-w-4xl bg-white p-8 text-sm text-neutral-900 print:max-w-none print:p-0">
      <div className="mb-8 flex flex-wrap items-center gap-3 print:hidden">
        <PrintButton />
        <a href={`/api/reports/${semester.id}?type=events`} className="rounded-md border px-3 py-1.5 text-xs hover:bg-neutral-50">
          Events CSV
        </a>
        <a href={`/api/reports/${semester.id}?type=expenses`} className="rounded-md border px-3 py-1.5 text-xs hover:bg-neutral-50">
          Expenses CSV
        </a>
        <Link href={`/archive/${semester.id}`} className="ml-auto text-xs underline underline-offset-4">
          Back to archive
        </Link>
      </div>

      <header className="border-b pb-5">
        <div className="text-xs uppercase tracking-wide text-neutral-500">ClubSync · Handover report</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{semester.label}</h1>
        <p className="mt-1 text-xs text-neutral-500">
          {formatDate(semester.start)} – {formatDate(semester.end)}
          {semester.isClosed ? ' · closed' : ' · still open'} · generated {formatDate(new Date())}
        </p>
      </header>

      {summary && (
        <section className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ['Budget', summary.hasBudget ? inr(summary.total) : 'Not set'],
            ['Spent', inr(summary.approved)],
            ['Remaining', summary.hasBudget ? inr(summary.remaining) : '—'],
            ['Events', String(events.length)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-md border p-3">
              <div className="text-xs text-neutral-500">{label}</div>
              <div className="mt-0.5 text-lg font-semibold">{value}</div>
            </div>
          ))}
        </section>
      )}

      {highlights.length > 0 && (
        <Section title="Highlights">
          <ul className="list-disc space-y-1 pl-5">
            {highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </Section>
      )}

      {summary && (
        <Section title="Spending by category">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Category</th>
                <th className={th}>Allocated</th>
                <th className={th}>Spent</th>
                <th className={th}>Used</th>
              </tr>
            </thead>
            <tbody>
              {summary.byCategory.map((c) => (
                <tr key={c.category}>
                  <td className={td}>{EXPENSE_CATEGORY_LABEL[c.category]}</td>
                  <td className={td}>{c.allocated > 0 ? inr(c.allocated) : '—'}</td>
                  <td className={td}>{inr(c.approved)}</td>
                  <td className={td}>{c.allocated > 0 ? `${Math.round((c.approved / c.allocated) * 100)}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {clubs.length > 0 && (
        <Section title="Spending by club">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Club</th>
                <th className={th}>Approved</th>
                <th className={th}>Pending</th>
              </tr>
            </thead>
            <tbody>
              {clubs.map((c) => (
                <tr key={c.name}>
                  <td className={td}>{c.name}</td>
                  <td className={td}>{inr(c.approved)}</td>
                  <td className={td}>{c.pending > 0 ? inr(c.pending) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <Section title={`Events (${events.length})`}>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Event</th>
              <th className={th}>Date</th>
              <th className={th}>Attendance</th>
              <th className={th}>Planned</th>
              <th className={th}>Spent</th>
              <th className={th}>Per head</th>
              <th className={th}>Conflicts</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <td className={td}>
                  {e.title}
                  <div className="text-xs text-neutral-500">{e.club}</div>
                </td>
                <td className={td}>{formatDay(e.start)}</td>
                <td className={td}>
                  {e.attendance ?? '—'}
                  {e.expected > 0 ? ` / ${e.expected}` : ''}
                </td>
                <td className={td}>{e.planned !== null ? inr(e.planned) : '—'}</td>
                <td className={td}>{inr(e.spent ?? 0)}</td>
                <td className={td}>{e.costPerAttendee === null ? '—' : inr(Math.round(e.costPerAttendee))}</td>
                <td className={td}>{e.conflicts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title={`Conflicts and decisions (${flags.length})`}>
        {flags.length === 0 ? (
          <p className="text-neutral-500">No scheduling conflicts were flagged.</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Conflict</th>
                <th className={th}>Severity</th>
                <th className={th}>Outcome</th>
                <th className={th}>Decision note</th>
              </tr>
            </thead>
            <tbody>
              {flags.map((f) => (
                <tr key={f.id}>
                  <td className={td}>
                    {f.subject} {f.otherKind === 'BLOCK' ? 'vs blackout' : 'vs'} {f.other ?? 'removed item'}
                  </td>
                  <td className={td}>{f.severity.toLowerCase()}</td>
                  <td className={td}>{f.status.toLowerCase()}</td>
                  <td className={td}>{f.coreNote ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section title={`Lessons learned (${retros.length})`}>
        {retros.length === 0 ? (
          <p className="text-neutral-500">No retrospectives were recorded.</p>
        ) : (
          <div className="space-y-4">
            {retros.map((r) => (
              <div key={r.eventId} className="break-inside-avoid">
                <div className="font-medium">
                  {r.title} <span className="font-normal text-neutral-500">· {r.club}</span>
                </div>
                {r.wentWell && <p>Went well: {r.wentWell}</p>}
                {r.wentWrong && <p>Went wrong: {r.wentWrong}</p>}
                {r.tips && <p>Advice: {r.tips}</p>}
              </div>
            ))}
          </div>
        )}
      </Section>
    </main>
  );
}
