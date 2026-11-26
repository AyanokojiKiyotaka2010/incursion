'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

export function MarkAllReadButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={async () => {
        await fetch('/api/notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        }).catch(() => undefined);
        router.refresh();
      }}
    >
      Mark all as read
    </Button>
  );
}

/** CORE only: runs the daily digest on demand (handy for demos). */
export function SendDigestButton() {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'busy'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={state === 'busy'}
        onClick={async () => {
          setState('busy');
          setMessage(null);
          try {
            const res = await fetch('/api/cron/digest', { method: 'POST' });
            const data = await res.json().catch(() => ({}));
            setMessage(
              res.ok
                ? `Digest sent to ${data.notified} core member${data.notified === 1 ? '' : 's'}${data.emailed ? ' and emailed' : ''}.`
                : (data.error ?? 'Could not send the digest'),
            );
            router.refresh();
          } finally {
            setState('idle');
          }
        }}
      >
        {state === 'busy' ? 'Sending…' : 'Send digest now'}
      </Button>
      {message && <span className="text-xs text-muted-foreground">{message}</span>}
    </div>
  );
}
