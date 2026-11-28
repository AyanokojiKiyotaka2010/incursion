/**
 * Thin Gemini client (REST, no SDK). The AI is advisory only: it drafts, explains and translates
 * questions. It never detects conflicts, approves anything or writes to the database.
 * Key and model come from GEMINI_API_KEY and GEMINI_MODEL, so a model rename is an env change.
 */
import { extractJson } from '@/lib/ai-parse';
import { HttpError } from '@/lib/http-error';
import { createLimiter } from '@/lib/rate-limit';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = 'gemini-flash-latest';

export const aiEnabled = () => !!process.env.GEMINI_API_KEY;
export const aiModel = () => process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

const perUser = createLimiter(20, 10 * 60_000);
const overall = createLimiter(10, 60_000);

/** Throws a friendly 503/429 before any request is made. */
export function guardAi(userId: string) {
  if (!aiEnabled()) throw new HttpError(503, 'AI features are not set up yet. You can fill the form in by hand.');
  const u = perUser.check(userId);
  const o = overall.check('all');
  if (!u.ok || !o.ok) {
    const wait = Math.ceil(Math.max(u.retryAfterMs, o.retryAfterMs) / 1000);
    throw new HttpError(429, `Too many AI requests. Try again in ${wait} seconds.`);
  }
}

export type AiPart = { text: string } | { inlineData: { mimeType: string; data: string } };

async function generate(opts: { system: string; parts: AiPart[]; json: boolean }): Promise<string> {
  const model = aiModel();
  let res: Response;
  try {
    res = await fetch(`${BASE}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: 'user', parts: opts.parts }],
        generationConfig: { temperature: 0.2, ...(opts.json ? { responseMimeType: 'application/json' } : {}) },
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new HttpError(504, 'The AI service did not respond. Try again, or fill the form in by hand.');
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('Gemini request failed', res.status, detail.slice(0, 500));
    if (res.status === 429) {
      throw new HttpError(429, 'The free AI quota is used up for now. Try again in a minute, or fill the form in by hand.');
    }
    if (res.status === 404) {
      throw new HttpError(503, `The AI model "${model}" was not found. Set GEMINI_MODEL to a current model name.`);
    }
    if (res.status === 400 && /api key/i.test(detail)) {
      throw new HttpError(503, 'The AI key is not valid. Ask the core team to check GEMINI_API_KEY.');
    }
    if (res.status === 401 || res.status === 403) {
      throw new HttpError(503, 'The AI key was rejected. Ask the core team to check GEMINI_API_KEY.');
    }
    throw new HttpError(502, 'The AI service returned an error. Try again, or fill the form in by hand.');
  }

  const data = (await res.json().catch(() => null)) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  } | null;
  const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
  if (!text) throw new HttpError(502, 'The AI did not return an answer. Try rephrasing, or fill the form in by hand.');
  return text;
}

/** Asks for JSON and returns it unvalidated. Callers must normalise every field. */
export async function generateJson(opts: { system: string; parts: AiPart[] }): Promise<unknown> {
  const text = await generate({ ...opts, json: true });
  const parsed = extractJson(text);
  if (parsed === null) throw new HttpError(502, 'The AI answer could not be understood. Try rephrasing.');
  return parsed;
}

/** Lists Flash-style models that support generateContent (used by the CORE-only status check). */
export async function listModels(): Promise<string[]> {
  const res = await fetch(`${BASE}/models?pageSize=100`, {
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new HttpError(503, `Could not list models (HTTP ${res.status}). Check GEMINI_API_KEY.`);
  const data = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
  return (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''));
}
