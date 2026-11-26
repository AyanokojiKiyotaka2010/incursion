/** Pure digest text builder (in-app summary lines plus the email HTML). */
import { inr } from '@/lib/format';

export interface DigestStats {
  pendingEvents: number;
  openConflicts: { HIGH: number; MEDIUM: number; LOW: number };
  pendingExpenses: { count: number; amount: number };
  soon: { title: string }[]; // events in the next 48 hours that still have open conflicts
  budgetAlerts: { label: string; level: number }[];
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildDigest(stats: DigestStats, opts: { baseUrl?: string } = {}) {
  const lines: string[] = [];

  if (stats.pendingEvents > 0) lines.push(`${plural(stats.pendingEvents, 'event')} awaiting review`);

  const open = stats.openConflicts.HIGH + stats.openConflicts.MEDIUM + stats.openConflicts.LOW;
  if (open > 0) {
    const high = stats.openConflicts.HIGH > 0 ? ` (${stats.openConflicts.HIGH} high)` : '';
    lines.push(`${plural(open, 'open conflict')}${high}`);
  }

  if (stats.pendingExpenses.count > 0) {
    lines.push(
      `${plural(stats.pendingExpenses.count, 'expense')} awaiting approval (${inr(stats.pendingExpenses.amount)})`,
    );
  }

  if (stats.soon.length > 0) {
    lines.push(`Happening within 48 hours with open conflicts: ${stats.soon.map((s) => s.title).join(', ')}`);
  }

  for (const a of stats.budgetAlerts) lines.push(`${a.label} is at ${a.level}% of its budget`);

  const hasContent = lines.length > 0;
  const subject = hasContent ? `ClubSync digest: ${lines.length} ${lines.length === 1 ? 'item needs' : 'items need'} attention` : 'ClubSync digest';
  const link = opts.baseUrl ? `${opts.baseUrl.replace(/\/$/, '')}/dashboard` : '';

  const html = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#111">
<h2 style="margin:0 0 12px;font-size:18px">ClubSync daily digest</h2>
${
  hasContent
    ? `<ul style="padding-left:18px;line-height:1.6">${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>`
    : '<p>Nothing needs attention today.</p>'
}
${link ? `<p><a href="${escapeHtml(link)}">Open ClubSync</a></p>` : ''}
</div>`;

  return { subject, lines, html, hasContent };
}
