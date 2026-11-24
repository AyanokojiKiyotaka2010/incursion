import type { Severity } from '@/services/conflicts';

export interface ConflictView {
  withId: string;
  withKind: 'EVENT' | 'BLOCK';
  severity: Severity;
  reasons: string[];
  title: string;
  start: string;
  end: string;
  venueName: string | null;
  clubName: string | null;
}

export interface SlotView {
  start: string;
  end: string;
  score: number;
  reasons: string[];
}

export interface CheckResponse {
  conflicts: ConflictView[];
  topSeverity: Severity | null;
  capacityWarning: string | null;
  suggestions: SlotView[];
}
