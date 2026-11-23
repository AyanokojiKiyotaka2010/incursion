import { redirect } from 'next/navigation';
import { GoogleSignInButton } from '@/components/google-sign-in-button';
import { Card } from '@/components/ui/card';
import { getSessionUser } from '@/lib/rbac';

const ERRORS: Record<string, string> = {
  AccessDenied: 'That account is not allowed. Sign in with your college email.',
  Configuration: 'Sign-in is not configured correctly. Check the Google credentials in .env.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await getSessionUser()) redirect('/calendar');
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <Card className="w-full max-w-sm space-y-6 p-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">Sign in to ClubSync</h1>
          <p className="text-sm text-muted-foreground">
            Use your college Google account to plan events and track club expenses.
          </p>
        </div>
        {error && (
          <p role="alert" className="rounded-md border border-destructive/40 px-3 py-2 text-sm text-destructive">
            {ERRORS[error] ?? 'Sign-in failed. Please try again.'}
          </p>
        )}
        <GoogleSignInButton />
      </Card>
    </main>
  );
}
