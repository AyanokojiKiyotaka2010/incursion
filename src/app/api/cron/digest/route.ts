import { NextResponse } from 'next/server';
import { handle } from '@/lib/api';
import { requireApiUser } from '@/lib/rbac';
import { runDigest } from '@/services/digest';

export const dynamic = 'force-dynamic';

/**
 * Runs daily from Vercel Cron (see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`.
 * A signed-in CORE user can also trigger it by hand, which skips the once-a-day limit.
 */
async function run(req: Request) {
  return handle(async () => {
    const secret = process.env.CRON_SECRET;
    const viaSecret = !!secret && req.headers.get('authorization') === `Bearer ${secret}`;

    if (!viaSecret) {
      const auth = await requireApiUser('admin:manage');
      if (auth.response) return auth.response;
    }

    return NextResponse.json(await runDigest({ force: !viaSecret }));
  });
}

export const GET = run;
export const POST = run;
