'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import type { EventDraft } from '@/lib/ai-parse';

/** Describe the event in plain words; the AI fills the form, and you review every field. */
export function AiEventAssist({ onDraft }: { onDraft: (draft: EventDraft) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function run() {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/ai/event-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNote({ ok: false, text: data.error ?? 'Could not fill the form. You can enter the details by hand.' });
        return;
      }
      const filled: string[] = data.filled ?? [];
      if (filled.length === 0) {
        setNote({ ok: false, text: 'I could not find any event details in that. Try adding a date, time and venue.' });
        return;
      }
      onDraft(data.draft as EventDraft);
      setNote({ ok: true, text: `Filled in: ${filled.join(', ')}. Please check everything below before submitting.` });
    } catch {
      setNote({ ok: false, text: 'Network error. You can enter the details by hand.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mb-6 space-y-3 p-5">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4" />
        Describe your event
      </div>
      <Textarea
        rows={2}
        maxLength={800}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="e.g. React workshop for second years next Friday 5 to 7 pm in Seminar Hall, around 60 people, budget 4000"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" variant="outline" disabled={busy || text.trim().length < 8} onClick={run}>
          {busy ? 'Reading…' : 'Fill the form'}
        </Button>
        {note && <span className={note.ok ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}>{note.text}</span>}
      </div>
    </Card>
  );
}
