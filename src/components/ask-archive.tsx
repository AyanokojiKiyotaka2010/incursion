'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const EXAMPLES = ['How much did we spend on food last semester?', 'Which events cost the most?', 'How many workshops did we run?'];

interface Answer {
  scope: string | null;
  headline: string;
  lines: string[];
}

/** Ask the archive in plain English. The AI picks a query; the numbers come from the database. */
export function AskArchive({ canSeeMoney }: { canSeeMoney: boolean }) {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);

  async function ask(q: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'Could not answer that.');
        return;
      }
      setAnswer(data as Answer);
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const examples = canSeeMoney ? EXAMPLES : EXAMPLES.filter((e) => !/spend|cost/i.test(e));

  return (
    <Card className="mb-8 space-y-4 p-6">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4" />
        Ask the archive
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (question.trim().length >= 5) ask(question);
        }}
      >
        <Input
          value={question}
          maxLength={300}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. How much did the Coding Club spend on prizes?"
        />
        <Button type="submit" disabled={busy || question.trim().length < 5}>
          {busy ? 'Asking…' : 'Ask'}
        </Button>
      </form>

      <div className="flex flex-wrap gap-2">
        {examples.map((ex) => (
          <button
            key={ex}
            type="button"
            className="rounded-full border px-3 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent"
            onClick={() => {
              setQuestion(ex);
              ask(ex);
            }}
          >
            {ex}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {answer && (
        <div className="space-y-2 rounded-md bg-muted px-4 py-3 text-sm">
          {answer.scope && <div className="text-xs text-muted-foreground">Showing: {answer.scope}</div>}
          <div className="font-medium">{answer.headline}</div>
          {answer.lines.length > 0 && (
            <ul className="space-y-1 text-muted-foreground">
              {answer.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">
        The AI only interprets your question. Every figure is read directly from the archive.
      </p>
    </Card>
  );
}
