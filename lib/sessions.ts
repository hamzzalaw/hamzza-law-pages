'use client';

// مصدر واحد لبيانات الجلسات في الواجهة.
//
// العقد المتفق عليه: GET /api/sessions?from&to&caseId&status&courtId&lawyerId&q&page&perPage&order&includeArchived
// → { total, page, perPage, items: [ { … } ] }.
//
// لحد ما الراوت ينشر على الخادم، الدالة دي بتقع على GET /agenda?types=SESSION
// (نفس البيانات اللي الأجندة المركزية بتقرا منها) وبترجّع نفس الشكل، فالفرق
// بيبان في `source` بس. أول ما /sessions يشتغل، الفولباك بيتشال من هنا لوحده
// ومفيش صفحة بتتغيّر.

import { api, ApiError } from './api';

export type SessionRow = {
  id: string;
  caseId?: string | null;
  caseNumber?: string | number | null;
  caseYear?: number | null;
  caseSubject?: string | null;
  clientName?: string | null;
  status?: string | null;
  statusLabel?: string | null;
  attendanceStatus?: string | null;
  attendanceLabel?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  courtroom?: string | null;
  courtName?: string | null;
  lawyerName?: string | null;
  decisionType?: string | null;
  decisionLabel?: string | null;
  needsResult?: boolean;
  hasDecision?: boolean;
  nextRequiredAction?: string | null;
  caseArchived?: boolean;
};

export type SessionList = {
  total: number;
  page: number;
  perPage: number;
  items: SessionRow[];
  // من فين جت البيانات فعلًا: العقد الجديد ولا الفولباك المؤقت.
  source: 'sessions' | 'agenda';
};

export type SessionQuery = {
  from: string;
  to: string;
  status?: string;
  q?: string;
  caseId?: string;
  page?: number;
  perPage?: number;
  includeArchived?: boolean;
};

/** حالات الجلسة كما في enum الخادم. الخادم بيبعت statusLabel عربي — دي احتياطي بس. */
export const SESSION_STATUS: Record<string, string> = {
  SCHEDULED: 'مجدولة',
  COMPLETED: 'تمت',
  MISSED: 'لم تُحضَر',
  CANCELLED: 'ملغاة',
};

export function sessionStatusText(row: SessionRow): string {
  if (row.statusLabel) return row.statusLabel;
  if (!row.status) return '—';
  // أي حالة مش معروفة بتتعرض «—»، مش enum خام بالإنجليزي على شاشة المحامي.
  return SESSION_STATUS[row.status] ?? '—';
}

export async function fetchSessions(query: SessionQuery): Promise<SessionList> {
  const qs = new URLSearchParams();
  qs.set('from', query.from);
  qs.set('to', query.to);
  if (query.status) qs.set('status', query.status);
  if (query.q) qs.set('q', query.q);
  if (query.caseId) qs.set('caseId', query.caseId);
  if (query.page) qs.set('page', String(query.page));
  if (query.perPage) qs.set('perPage', String(query.perPage));
  if (query.includeArchived) qs.set('includeArchived', '1');

  try {
    const res = await api<{ total?: number; page?: number; perPage?: number; items?: SessionRow[] }>(`/sessions?${qs.toString()}`);
    return {
      total: res.total ?? (res.items ?? []).length,
      page: res.page ?? query.page ?? 1,
      perPage: res.perPage ?? (res.items ?? []).length,
      items: res.items ?? [],
      source: 'sessions',
    };
  } catch (e) {
    // 404 = الراوت لسه مش منشور. أي خطأ تاني (٤٠٠ فلتر غلط، ٤٠٣ صلاحية) بيطلع
    // للمستخدم بنص الخادم زي ما هو — مش بنستخبى ورا الفولباك.
    if (e instanceof ApiError && e.status === 404) return await agendaFallback(query);
    throw e;
  }
}

async function agendaFallback(query: SessionQuery): Promise<SessionList> {
  const qs = new URLSearchParams({ types: 'SESSION', from: query.from, to: query.to });
  const res = await api<{ items?: any[] }>(`/agenda?${qs.toString()}`);
  const items: SessionRow[] = (res.items ?? [])
    .filter((row) => !row.type || row.type === 'SESSION')
    .map((row) => ({
      id: row.id,
      caseId: row.caseId ?? null,
      caseNumber: row.caseNumber ?? null,
      caseYear: row.caseYear ?? null,
      caseSubject: row.subject ?? row.title ?? null,
      clientName: row.clientName ?? null,
      status: row.sessionStatus ?? null,
      statusLabel: null,
      attendanceStatus: null,
      attendanceLabel: null,
      startsAt: row.startsAt ?? row.at ?? null,
      endsAt: row.endsAt ?? null,
      courtroom: row.courtroom ?? null,
      courtName: row.courtName ?? null,
      lawyerName: row.lawyerName ?? null,
      decisionType: null,
      decisionLabel: row.whatHappened ?? null,
      needsResult: row.needsResult ?? false,
      hasDecision: !!row.whatHappened,
      nextRequiredAction: null,
      caseArchived: false,
    }));
  return { total: items.length, page: 1, perPage: items.length, items, source: 'agenda' };
}

/** لحظة الجلسة: startsAt، وإلا at في الفولباك. */
export function sessionInstant(row: SessionRow): string {
  return String(row.startsAt ?? '');
}
