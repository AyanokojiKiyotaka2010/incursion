import 'next-auth';
import 'next-auth/jwt';
import type { Role } from '@/lib/permissions';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      role: Role;
      clubId: string | null;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    uid?: string;
    role?: Role;
    clubId?: string | null;
    refreshedAt?: number;
  }
}
