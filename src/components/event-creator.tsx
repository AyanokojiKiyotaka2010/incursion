'use client';

import { useState } from 'react';
import { AiEventAssist } from '@/components/ai-event-assist';
import { EventForm } from '@/components/event-form';
import type { EventDraft } from '@/lib/ai-parse';

type FormProps = React.ComponentProps<typeof EventForm>;

/** New-event page body: optional AI assist above the form. A fresh draft remounts the form with its values. */
export function EventCreator({
  aiEnabled,
  ...formProps
}: Omit<FormProps, 'draft' | 'initial'> & { aiEnabled: boolean }) {
  const [draft, setDraft] = useState<{ value: EventDraft; version: number }>({ value: {}, version: 0 });

  return (
    <>
      {aiEnabled && <AiEventAssist onDraft={(value) => setDraft((d) => ({ value, version: d.version + 1 }))} />}
      <EventForm key={draft.version} draft={draft.value} {...formProps} />
    </>
  );
}
