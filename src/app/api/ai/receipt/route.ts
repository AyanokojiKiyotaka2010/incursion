import { NextResponse } from 'next/server';
import { handle } from '@/lib/api';
import { HttpError } from '@/lib/http-error';
import { requireApiUser } from '@/lib/rbac';
import { guardAi } from '@/services/ai';
import { scanReceipt } from '@/services/ai-features';
import { readReceipt } from '@/services/receipts';

export const dynamic = 'force-dynamic';

// Reads a receipt image or PDF and returns suggested expense fields. The file is not stored here.
export async function POST(req: Request) {
  return handle(async () => {
    const auth = await requireApiUser('expense:create');
    if (auth.response) return auth.response;

    const form = await req.formData();
    const file = form.get('receipt');
    if (!(file instanceof File) || file.size === 0) throw new HttpError(400, 'Choose a receipt first');

    const receipt = await readReceipt(file); // checks size and real file type
    guardAi(auth.user.id);
    const draft = await scanReceipt({ buffer: receipt.buffer, mime: receipt.mime });
    return NextResponse.json({ draft });
  });
}
