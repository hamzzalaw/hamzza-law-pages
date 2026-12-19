import { UNKNOWN } from '@/lib/enums';
// One rule for "may the office record what happened in this hearing", shared by
// the case view and the agenda. The server now computes `needsResult` on a session
// row and its rule is wider than a status test (a past hearing still marked
// SCHEDULED counts), so when the flag is present it wins and the two screens
// cannot disagree. The local rule stays as a fallback for payloads without it.
// `eventStatus` is the calendar event's status, not a decision.

export type DecisionSession = {
  status?: string | null;
  whatHappened?: string | null;
  needsResult?: boolean;
};

export const SESSION_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: 'مجدولة',
  COMPLETED: 'تم تسجيلها',
  MISSED: 'لم تُعقد',
  CANCELLED: 'ملغاة',
};

// The calendar event's own state, which is not a decision and not the session's
// state. It is drawn as a separate chip, labelled «التقويم», and an unknown value
// shows nothing rather than leaking a raw enum into an Arabic screen.
export const EVENT_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: 'مجدول',
  COMPLETED: 'تم',
  CANCELLED: 'ملغى',
  MISSED: 'لم يُعقد',
  ADJOURNED: 'مؤجل',
};

export function eventStatusLabel(status: string | null | undefined): string {
  if (!status) return '';
  return EVENT_STATUS_LABEL[status] ?? '';
}

export function sessionStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  return SESSION_STATUS_LABEL[status] ?? UNKNOWN;
}

export function needsResult(s: DecisionSession): boolean {
  if (typeof s.needsResult === 'boolean') return s.needsResult;
  if (s.status === 'CANCELLED' || s.status === 'SCHEDULED') return false;
  if (s.status === 'MISSED') return true;
  return s.status === 'COMPLETED' && !s.whatHappened;
}

export function canRecordDecision(s: DecisionSession): boolean {
  if (s.status === 'CANCELLED') return false;
  return needsResult(s) || s.status === 'SCHEDULED';
}
