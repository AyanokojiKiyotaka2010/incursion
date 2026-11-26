'use server';

import { revalidatePath } from 'next/cache';
import { retroInputSchema } from '@/lib/archive-validators';
import { requireActionUser } from '@/lib/rbac';
import { saveRetrospective } from '@/services/archive';

export async function saveRetrospectiveAction(formData: FormData) {
  const actor = await requireActionUser('calendar:view');
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === 'string' ? v : undefined;
  };
  const input = retroInputSchema.parse({
    eventId: get('eventId'),
    actualAttendance: get('actualAttendance'),
    wentWell: get('wentWell'),
    wentWrong: get('wentWrong'),
    tips: get('tips'),
  });
  await saveRetrospective(actor, input);
  revalidatePath(`/events/${input.eventId}`);
  revalidatePath('/archive');
}
