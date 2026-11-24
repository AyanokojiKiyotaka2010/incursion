import { z } from 'zod';
import { AUDIENCE_OPTIONS, BLOCK_KINDS, EVENT_TYPES } from '@/lib/constants';

const isoDate = z
  .string()
  .datetime({ offset: true, message: 'Enter a valid date and time' })
  .transform((s) => new Date(s));

/** "ALL" already means everyone, so it replaces any other tags. */
export function normalizeAudience(tags: readonly string[]): string[] {
  const unique = [...new Set(tags)];
  return unique.includes('ALL') ? ['ALL'] : unique;
}

const audience = z
  .array(z.enum(AUDIENCE_OPTIONS))
  .min(1, 'Pick at least one audience')
  .transform(normalizeAudience);

const MAX_DURATION_MS = 12 * 60 * 60 * 1000;

export const eventInputSchema = z
  .object({
    title: z.string().trim().min(3, 'Title is too short').max(120),
    description: z.string().trim().max(2000).optional(),
    type: z.enum(EVENT_TYPES),
    start: isoDate,
    end: isoDate,
    venueId: z.string().min(1, 'Choose a venue'),
    clubId: z.string().min(1).optional(),
    audience,
    expectedAudience: z.coerce.number().int().min(0).max(100_000).default(0),
    plannedBudget: z.coerce.number().min(0).max(10_000_000).optional(),
  })
  .refine((v) => v.end > v.start, { message: 'End must be after the start', path: ['end'] })
  .refine((v) => v.end.getTime() - v.start.getTime() <= MAX_DURATION_MS, {
    message: 'Events can be at most 12 hours long',
    path: ['end'],
  });

export type EventInput = z.infer<typeof eventInputSchema>;

export const checkInputSchema = z
  .object({
    type: z.enum(EVENT_TYPES),
    start: isoDate,
    end: isoDate,
    venueId: z.string().default(''),
    audience,
    expectedAudience: z.coerce.number().int().min(0).default(0),
    excludeEventId: z.string().optional(),
  })
  .refine((v) => v.end > v.start, { message: 'End must be after the start', path: ['end'] });

export type CheckInput = z.infer<typeof checkInputSchema>;

export const blockInputSchema = z
  .object({
    title: z.string().trim().min(2, 'Title is too short').max(100),
    kind: z.enum(BLOCK_KINDS),
    start: isoDate,
    end: isoDate,
    audience,
  })
  .refine((v) => v.end > v.start, { message: 'End must be after the start', path: ['end'] });

export type BlockInput = z.infer<typeof blockInputSchema>;
