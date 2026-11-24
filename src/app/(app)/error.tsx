'use client';

import { Button } from '@/components/ui/button';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <h1 className="text-xl font-semibold">That did not work</h1>
      <p className="text-sm text-muted-foreground">
        {process.env.NODE_ENV === 'development'
          ? error.message
          : 'Something went wrong. Check your input and try again.'}
      </p>
      <Button variant="outline" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
