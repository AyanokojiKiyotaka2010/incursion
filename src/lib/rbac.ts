import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';
import { can, type Capability, type Role } from '@/lib/permissions';

export interface SessionUser {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: Role;
  clubId: string | null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions);
  const u = session?.user;
  if (!u?.id) return null;
  return {
    id: u.id,
    name: u.name ?? null,
    email: u.email ?? null,
    image: u.image ?? null,
    role: u.role,
    clubId: u.clubId,
  };
}

/** For pages and layouts: redirects to /login or /forbidden. */
export async function requirePageUser(capability?: Capability): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (capability && !can(user.role, capability)) redirect('/forbidden');
  return user;
}

/** For route handlers: returns a ready-made 401/403 response instead of throwing. */
export async function requireApiUser(
  capability?: Capability,
): Promise<{ user: SessionUser; response?: never } | { user?: never; response: NextResponse }> {
  const user = await getSessionUser();
  if (!user) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  if (capability && !can(user.role, capability)) {
    return { response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
  }
  return { user };
}

/** For server actions: throws, which surfaces as an error to the caller. */
export async function requireActionUser(capability: Capability): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || !can(user.role, capability)) throw new Error('Forbidden');
  return user;
}
