export const EXPENSE_CATEGORIES = [
  'VENUE',
  'FOOD',
  'PRINTING',
  'EQUIPMENT',
  'PRIZES',
  'MARKETING',
  'TRAVEL',
  'MISC',
] as const;

export type ExpenseCategoryKey = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategoryKey, string> = {
  VENUE: 'Venue',
  FOOD: 'Food',
  PRINTING: 'Printing',
  EQUIPMENT: 'Equipment',
  PRIZES: 'Prizes',
  MARKETING: 'Marketing',
  TRAVEL: 'Travel',
  MISC: 'Miscellaneous',
};

export const ANOMALY_LABEL: Record<string, string> = {
  DUPLICATE_RECEIPT: 'Same receipt file already used',
  POSSIBLE_DUPLICATE: 'Same amount and day as another expense with the same vendor or description',
};

/** Vercel functions accept request bodies up to 4.5 MB, so stay safely below that. */
export const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;

/** Expenses above this need CORE approval when the semester has no budget row yet. */
export const DEFAULT_APPROVAL_THRESHOLD = 2000;
