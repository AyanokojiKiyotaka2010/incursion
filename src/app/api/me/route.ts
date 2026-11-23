import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

// Handy for checking your session and role while developing.
export async function GET() {
  const auth = await requireApiUser();
  if (auth.response) return auth.response;
  return NextResponse.json({ user: auth.user });
}
