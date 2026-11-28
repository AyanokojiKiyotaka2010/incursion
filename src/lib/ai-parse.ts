/**
 * Pure helpers for AI output. The model's answer is untrusted text: everything is parsed defensively
 * and every field is re-validated here, so a bad or manipulated answer can only produce a draft that
 * a human still has to review.
 */
import { AUDIENCE_OPTIONS, EVENT_TYPES } from '@/lib/constants';
import { parseLocalInput } from '@/lib/datetime';
import { EXPENSE_CATEGORIES, type ExpenseCategoryKey } from '@/lib/expense-constants';

export type EventTypeKey = (typeof EVENT_TYPES)[number];

// ───────────────────────── generic helpers ─────────────────────────

/** Parses JSON from a model reply, tolerating code fences and surrounding prose. */
export function extractJson(text: string): unknown | null {
  const attempts = [text.trim(), text.replace(/```(?:json)?/gi, '').trim()];
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first !== -1 && last > first) attempts.push(text.slice(first, last + 1));
  for (const a of attempts) {
    try {
      return JSON.parse(a);
    } catch {
      /* try the next shape */
    }
  }
  return null;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function str(v: unknown, min: number, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s.length >= min && s.length <= max ? s : undefined;
}

function num(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[^0-9.\-]/g, ''));
    return v.trim() !== '' && Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function oneOf<T extends string>(v: unknown, list: readonly T[]): T | undefined {
  return typeof v === 'string' ? list.find((x) => x.toLowerCase() === v.trim().toLowerCase()) : undefined;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Matches a venue name from the model against the real venue list (exact, then partial). */
export function matchVenue(name: unknown, venues: { id: string; name: string }[]): string | undefined {
  if (typeof name !== 'string' || !norm(name)) return undefined;
  const n = norm(name);
  const exact = venues.find((v) => norm(v.name) === n);
  if (exact) return exact.id;
  const partial = venues.filter((v) => norm(v.name).includes(n) || n.includes(norm(v.name)));
  if (partial.length === 1) return partial[0].id;

  // Last resort: one shared meaningful word ("auditorium"), but only if that picks a single venue.
  const words = (x: string) => x.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const wanted = words(name);
  const byWord = venues.filter((v) => words(v.name).some((w) => wanted.includes(w)));
  return byWord.length === 1 ? byWord[0].id : undefined;
}

function audienceTags(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const tags = [...new Set(v.map((t) => (typeof t === 'string' ? t.trim().toUpperCase() : '')))].filter((t) =>
    (AUDIENCE_OPTIONS as readonly string[]).includes(t),
  );
  if (tags.length === 0) return undefined;
  return tags.includes('ALL') ? ['ALL'] : tags;
}

// ───────────────────────── event draft ─────────────────────────

export interface EventDraft {
  title?: string;
  description?: string;
  type?: EventTypeKey;
  venueId?: string;
  start?: string; // IST 'YYYY-MM-DDTHH:mm'
  end?: string;
  audience?: string[];
  expectedAudience?: number;
  plannedBudget?: number;
}

function localDateTime(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/.exec(v.trim());
  if (!m) return undefined;
  return Number.isNaN(parseLocalInput(m[1]).getTime()) ? undefined : m[1];
}

export function normalizeEventDraft(raw: unknown, venues: { id: string; name: string }[]) {
  const r = isObject(raw) ? raw : {};
  const draft: EventDraft = {};
  const filled: string[] = [];
  const set = <K extends keyof EventDraft>(key: K, value: EventDraft[K] | undefined, label: string) => {
    if (value === undefined) return;
    draft[key] = value;
    filled.push(label);
  };

  set('title', str(r.title, 3, 120), 'title');
  set('type', oneOf(r.type, EVENT_TYPES), 'type');
  set('venueId', matchVenue(r.venueName, venues), 'venue');

  const start = localDateTime(r.start);
  let end = localDateTime(r.end);
  if (start && end && parseLocalInput(end).getTime() <= parseLocalInput(start).getTime()) end = undefined;
  set('start', start, 'start time');
  set('end', start ? end : undefined, 'end time');

  set('audience', audienceTags(r.audience), 'audience');

  const expected = num(r.expectedAudience);
  set('expectedAudience', expected !== undefined && expected >= 0 && expected <= 100_000 ? Math.round(expected) : undefined, 'attendance');

  const budget = num(r.plannedBudget);
  set('plannedBudget', budget !== undefined && budget >= 0 && budget <= 10_000_000 ? Math.round(budget) : undefined, 'budget');

  set('description', str(r.description, 1, 2000), 'description');
  return { draft, filled };
}

// ───────────────────────── receipt draft ─────────────────────────

export interface ReceiptDraft {
  amount?: number;
  date?: string; // 'YYYY-MM-DD'
  vendor?: string;
  category?: ExpenseCategoryKey;
  description?: string;
  confidence?: 'high' | 'medium' | 'low';
}

export function normalizeReceiptDraft(raw: unknown, todayIso: string): ReceiptDraft {
  const r = isObject(raw) ? raw : {};
  const out: ReceiptDraft = {};

  const amount = num(r.amount);
  if (amount !== undefined && amount > 0 && amount <= 10_000_000) out.amount = Math.round(amount * 100) / 100;

  const date = typeof r.date === 'string' ? r.date.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date >= '2000-01-01' && date <= todayIso && !Number.isNaN(new Date(`${date}T12:00:00Z`).getTime())) {
    out.date = date;
  }

  const vendor = str(r.vendor, 1, 100);
  if (vendor) out.vendor = vendor;
  const category = oneOf(r.category, EXPENSE_CATEGORIES);
  if (category) out.category = category;
  const description = str(r.description, 3, 300);
  if (description) out.description = description;
  const confidence = typeof r.confidence === 'string' ? r.confidence.toLowerCase() : '';
  if (confidence === 'high' || confidence === 'medium' || confidence === 'low') out.confidence = confidence;
  return out;
}

// ───────────────────────── conflict explanation ─────────────────────────

export function normalizeExplanation(raw: unknown): { explanation: string; options: string[] } | null {
  if (!isObject(raw)) return null;
  const explanation = str(raw.explanation, 1, 1200);
  if (!explanation) return null;
  const options = Array.isArray(raw.options)
    ? raw.options.map((o) => str(o, 1, 240)).filter((o): o is string => !!o).slice(0, 3)
    : [];
  return { explanation, options };
}

// ───────────────────────── archive question plan ─────────────────────────

export const ARCHIVE_INTENTS = [
  'total_spend',
  'spend_by_category',
  'spend_by_club',
  'top_events_by_cost',
  'event_count',
  'event_list',
  'attendance',
  'conflict_count',
  'unsupported',
] as const;

export type ArchiveIntent = (typeof ARCHIVE_INTENTS)[number];

export interface ArchivePlan {
  intent: ArchiveIntent;
  semester: string | null;
  club: string | null;
  category: ExpenseCategoryKey | null;
  eventType: EventTypeKey | null;
  limit: number;
}

export function normalizeQueryPlan(raw: unknown): ArchivePlan {
  const r = isObject(raw) ? raw : {};
  const limit = num(r.limit);
  return {
    intent: oneOf(r.intent, ARCHIVE_INTENTS) ?? 'unsupported',
    semester: str(r.semester, 1, 60) ?? null,
    club: str(r.club, 1, 60) ?? null,
    category: oneOf(r.category, EXPENSE_CATEGORIES) ?? null,
    eventType: oneOf(r.eventType, EVENT_TYPES) ?? null,
    limit: limit === undefined ? 5 : Math.min(10, Math.max(1, Math.round(limit))),
  };
}
