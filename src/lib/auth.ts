import type { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { db } from '@/lib/db';

const domain = process.env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase() || undefined;
const ROLE_REFRESH_MS = 60_000; // re-read role from the DB at most once a minute

export const authOptions: NextAuthOptions = {
  session: { strategy: 'jwt', maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: '/login', error: '/login' },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      // `hd` only nudges Google's account picker; the real check is in signIn() below.
      authorization: { params: { prompt: 'select_account', ...(domain ? { hd: domain } : {}) } },
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      const email = user.email?.toLowerCase();
      if (!email) return false;

      const verified = (profile as { email_verified?: boolean } | undefined)?.email_verified;
      if (account?.provider === 'google' && verified === false) return false;

      const existing = await db.user.findUnique({ where: { email } });

      // New accounts must come from the allowed college domain (if one is configured).
      // Accounts already in the DB (e.g. the seeded CORE admin) are always allowed.
      const domainOk = !domain || email.endsWith(`@${domain}`);
      if (!existing && !domainOk) return false;

      if (existing) {
        await db.user.update({
          where: { id: existing.id },
          data: { name: user.name ?? existing.name, image: user.image ?? existing.image },
        });
      } else {
        await db.user.create({ data: { email, name: user.name, image: user.image } });
      }
      return true;
    },

    async jwt({ token, user }) {
      const stale = !token.refreshedAt || Date.now() - token.refreshedAt > ROLE_REFRESH_MS;
      if ((user || stale) && token.email) {
        const u = await db.user.findUnique({
          where: { email: token.email.toLowerCase() },
          select: { id: true, role: true, clubId: true },
        });
        if (u) {
          token.uid = u.id;
          token.role = u.role;
          token.clubId = u.clubId;
          token.refreshedAt = Date.now();
        } else {
          // User was deleted: strip identity so every guard treats them as signed out.
          delete token.uid;
          delete token.role;
          delete token.clubId;
        }
      }
      return token;
    },

    async session({ session, token }) {
      session.user = {
        ...session.user,
        id: token.uid ?? '',
        role: token.role ?? 'MEMBER',
        clubId: token.clubId ?? null,
      };
      return session;
    },
  },
};
