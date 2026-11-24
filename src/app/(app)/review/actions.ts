'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireActionUser } from '@/lib/rbac';
import { decideFlag, rejectEvent, verifyEvent } from '@/services/events';

const id = z.string().min(1);
const note = z.string().trim().min(3, 'Add a short note').max(500);

function refresh() {
  revalidatePath('/review');
  revalidatePath('/events');
  revalidatePath('/calendar');
}

export async function decideFlagAction(formData: FormData) {
  const actor = await requireActionUser('event:review');
  await decideFlag(
    actor,
    id.parse(formData.get('flagId')),
    z.enum(['ACCEPTED', 'RESOLVED']).parse(formData.get('decision')),
    note.parse(formData.get('note')),
  );
  refresh();
}

export async function verifyEventAction(formData: FormData) {
  const actor = await requireActionUser('event:review');
  await verifyEvent(actor, id.parse(formData.get('eventId')));
  refresh();
}

export async function rejectEventAction(formData: FormData) {
  const actor = await requireActionUser('event:review');
  await rejectEvent(actor, id.parse(formData.get('eventId')), note.parse(formData.get('note')));
  refresh();
}
