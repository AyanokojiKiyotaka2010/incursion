import { NextResponse } from 'next/server';
import { handle } from '@/lib/api';
import { db } from '@/lib/db';
import { formatFromUrl } from '@/lib/receipt-utils';
import { requireApiUser } from '@/lib/rbac';
import { signedReceiptUrl } from '@/services/receipts';

export const dynamic = 'force-dynamic';

// Receipts have no public URL. After an access check we redirect to a freshly signed one.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const auth = await requireApiUser('expense:view');
    if (auth.response) return auth.response;
    const { id } = await params;

    const expense = await db.expense.findUnique({
      where: { id },
      select: { clubId: true, receiptPublicId: true, receiptUrl: true },
    });
    const allowed = expense && (auth.user.role === 'CORE' || expense.clubId === auth.user.clubId);
    if (!expense || !allowed || !expense.receiptPublicId) {
      return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
    }

    const url = signedReceiptUrl(expense.receiptPublicId, formatFromUrl(expense.receiptUrl));
    const res = NextResponse.redirect(url, 302);
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  });
}
