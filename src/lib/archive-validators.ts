import { z } from 'zod';
import { parseLocalInput } from '@/lib/datetime';

const optionalText = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .transform((v) => v || undefined);

export const retroInputSchema = z
  .object({
    eventId: z.string().min(1),
    actualAttendance: z
      .string()
      .optional()
      .transform((v) => (v === undefined || v === '' ? undefined : Number(v)))
      .pipe(z.number().int().min(0).max(100_000).optional()),
    wentWell: optionalText,
    wentWrong: optionalText,
    tips: optionalText,
  })
  .refine((v) => v.actualAttendance !== undefined || v.wentWell || v.wentWrong || v.tips, {
    message: 'Fill in at least one field',
    path: ['wentWell'],
  });

export type RetroInput = z.infer<typeof retroInputSchema>;

export const semesterInputSchema = z
  .object({
    label: z.string().trim().min(3, 'Give the semester a name').max(60),
    start: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a start date')
      .transform((d) => parseLocalInput(`${d}T00:00`)),
    end: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick an end date')
      .transform((d) => parseLocalInput(`${d}T23:59`)),
  })
  .refine((v) => v.end > v.start, { message: 'The end must be after the start', path: ['end'] });

export type SemesterInput = z.infer<typeof semesterInputSchema>;
