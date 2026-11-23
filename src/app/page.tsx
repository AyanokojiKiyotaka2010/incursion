import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/rbac';

export default async function Home() {
  if (await getSessionUser()) redirect('/calendar');

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6">
      <span className="mb-6 w-fit rounded-full border px-3 py-1 text-xs text-muted-foreground">
        Conflict-aware · transparent · archived
      </span>
      <h1 className="text-4xl font-semibold tracking-tight">ClubSync</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
        Conflict-aware events and transparent expenses for campus clubs. Schedule without clashes,
        track every rupee, and keep the history for whoever comes next.
      </p>
      <div className="mt-8 flex gap-3 text-sm">
        <Link
          href="/login"
          className="rounded-md bg-primary px-4 py-2 text-primary-foreground transition hover:opacity-90"
        >
          Sign in
        </Link>
      </div>
    </main>
  );
}
