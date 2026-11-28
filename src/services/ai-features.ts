import { normalizeEventDraft, normalizeExplanation, normalizeQueryPlan, normalizeReceiptDraft } from '@/lib/ai-parse';
import { toLocalInput } from '@/lib/datetime';
import { HttpError } from '@/lib/http-error';
import { generateJson } from './ai';
import { archivePlanPrompt, eventDraftPrompt, EXPLAIN_PROMPT, RECEIPT_PROMPT, wrapUserText } from './ai-prompts';

/** Free text -> prefilled event form fields. A human reviews everything before submitting. */
export async function draftEvent(text: string, venues: { id: string; name: string }[], now = new Date()) {
  const raw = await generateJson({
    system: eventDraftPrompt(venues.map((v) => v.name), now),
    parts: [{ text: wrapUserText('organizer_text', text) }],
  });
  return normalizeEventDraft(raw, venues);
}

/** Receipt image or PDF -> prefilled expense fields. */
export async function scanReceipt(file: { buffer: Buffer; mime: string }, now = new Date()) {
  const raw = await generateJson({
    system: RECEIPT_PROMPT,
    parts: [
      { text: 'Extract the details from this receipt.' },
      { inlineData: { mimeType: file.mime, data: file.buffer.toString('base64') } },
    ],
  });
  return normalizeReceiptDraft(raw, toLocalInput(now).slice(0, 10));
}

/** Facts (computed by the conflict engine) -> a short plain-English explanation and options. */
export async function explainConflict(facts: unknown) {
  const raw = await generateJson({ system: EXPLAIN_PROMPT, parts: [{ text: JSON.stringify(facts) }] });
  const out = normalizeExplanation(raw);
  if (!out) throw new HttpError(502, 'The AI answer could not be understood. Try again.');
  return out;
}

/** A question -> a whitelisted query plan. The plan is executed by our own code, not by the model. */
export async function planArchiveQuery(question: string, ctx: { semesters: string[]; clubs: string[] }) {
  const raw = await generateJson({
    system: archivePlanPrompt(ctx),
    parts: [{ text: wrapUserText('question', question) }],
  });
  return normalizeQueryPlan(raw);
}
