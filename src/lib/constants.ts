export const EVENT_TYPES = ['TECHNICAL', 'CULTURAL', 'SPORTS', 'SOCIAL', 'WORKSHOP', 'OTHER'] as const;
export const AUDIENCE_OPTIONS = ['ALL', 'Y1', 'Y2', 'Y3', 'Y4'] as const;
export const BLOCK_KINDS = ['EXAM', 'HOLIDAY', 'FEST', 'OTHER'] as const;

export const EVENT_TYPE_LABEL: Record<(typeof EVENT_TYPES)[number], string> = {
  TECHNICAL: 'Technical',
  CULTURAL: 'Cultural',
  SPORTS: 'Sports',
  SOCIAL: 'Social',
  WORKSHOP: 'Workshop',
  OTHER: 'Other',
};

export const AUDIENCE_LABEL: Record<(typeof AUDIENCE_OPTIONS)[number], string> = {
  ALL: 'Everyone',
  Y1: 'Year 1',
  Y2: 'Year 2',
  Y3: 'Year 3',
  Y4: 'Year 4',
};
