import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handle } from '@/lib/api';
import { formatAnswer } from '@/lib/archive-format';
import { db } from '@/lib/db';
import { can } from '@/lib/permissions';
import { requireApiUser } from '@/lib/rbac';
import { guardAi } from '@/services/ai';
import { planArchiveQuery } from '@/services/ai-features';
import { runArchiveQuery } from '@/services/archive-qa';

export const dynamic = 'force-dynamic';

const schema = z.object({ question: z.string().trim().min(5, 'Ask a full question').max(300) });

const SUGGESTIONS = [
  'How much did we spend on food last semester?',
  'Which events cost the most?',
  'How many technical events did the Coding Club run?',
];

// The model only turns the question into a whitelisted plan. The numbers come from our database.
export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('archive:view');
    if (auth.response) return auth.response;
    const { question } = schema.parse(await req.json());
    guardAi(auth.user.id);

    const [semesters, clubs] = await Promise.all([
      db.semester.findMany({ select: { label: true }, orderBy: { start: 'desc' } }),
      db.club.findMany({ select: { name: true }, orderBy: { name: 'asc' } }),
    ]);
    const plan = await planArchiveQuery(question, {
      semesters: semesters.map((s) => s.label),
      clubs: clubs.map((c) => c.name),
    });

    const { result, scope } = await runArchiveQuery(plan, can(auth.user.role, 'expense:view'));
    if (result.kind === 'message' && result.text === 'unsupported') {
      return NextResponse.json({
        scope: null,
        headline: 'I could not match that to the archive.',
        lines: ['I can answer questions about spending, events, attendance and conflicts. Try:', ...SUGGESTIONS],
      });
    }
    return NextResponse.json({ scope, ...formatAnswer(result) });
  });
}
