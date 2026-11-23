'use client';

import { signIn } from 'next-auth/react';
import { Button } from '@/components/ui/button';

export function GoogleSignInButton() {
  return (
    <Button className="w-full" onClick={() => signIn('google', { callbackUrl: '/calendar' })}>
      Continue with Google
    </Button>
  );
}
