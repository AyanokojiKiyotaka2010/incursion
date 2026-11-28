'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** CORE only: a plain-English summary of one conflict. Advisory; the decision stays with the core team. */
export function ExplainConflict({ flagId }: { flagId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ explanation: string; options: string[] } | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/explain-conflict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ flagId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? 'Could not explain this conflict.');
      else setResult(data);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {!result && (
        <Button type="button" size="sm" variant="ghost" className="h-7 gap-1.5 px-2 text-xs" disabled={busy} onClick={run}>
          <Sparkles className="size-3.5" />
          {busy ? 'Thinking…' : 'Explain with AI'}
        </Button>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {result && (
        <div className="space-y-2 rounded-md bg-muted px-3 py-3 text-sm">
          <p>{result.explanation}</p>
          {result.options.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              {result.options.map((o) => (
                <li key={o}>{o}</li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-muted-foreground">AI summary based on the conflict engine&apos;s facts. You decide.</p>
        </div>
      )}
    </div>
  );
}
