'use client';

// الطعون: قضية مربوطة بأصل، مش جدول منفصل. العقد:
// GET /api/appeals?relationKind&status&parentCaseId&from&to&page&perPage&includeArchived
// → { total, page, perPage, items: [ { … appealDeadline } ] }.

import { api, ApiError } from './api';

export type AppealDeadline = {
  id: string;
  procedureKey?: string | null;
  // المحسوبة
  dueDate?: string | null;
  reviewStatus?: string | null;
  // المعتمدة — دي اللي المحامي بيعتمد عليها
  approvedEndDate?: string | null;
  // الميعاد ده مسجّل على أنهي قضية. لو مش قضية الطعن نفسها، المحامي لازم يشوف ده:
  // ميعاد على قضية غلط أخطر من ميعاد مش موجود.
  onCaseId?: string | null;
  // جاي من القضية الأصلية ولا متسجل على الطعن.
  fromParentCase?: boolean | null;
  // الحكم اللي الميعاد محسوب منه. الشكل مش متقاس (دائمًا null في الرد الحي)،
  // فبنسجّل **وجوده** كحقيقة وبس، ومش بنعرض قيمته.
  linkedToJudgment?: unknown;
};

export type AppealRow = {
  id: string;
  caseNumber?: string | number | null;
  caseYear?: number | null;
  subject?: string | null;
  status?: string | null;
  statusLabel?: string | null;
  relationKind?: string | null;
  relationLabel?: string | null;
  parentCaseId?: string | null;
  parentCaseNumber?: string | number | null;
  parentCaseSubject?: string | null;
  registeredAt?: string | null;
  courtName?: string | null;
  clientName?: string | null;
  appealDeadline?: AppealDeadline | null;
  nextSessionAt?: string | null;
  caseArchived?: boolean;
};

export type AppealList = { total: number; page: number; perPage: number; items: AppealRow[]; notDeployed: boolean };

export type AppealQuery = {
  /** بحث نصي على الخادم — المسار بقى بياخد `q`. مفيش فلترة محلية للصفحة. */
  q?: string;
  relationKind?: string;
  status?: string;
  from?: string;
  to?: string;
  page?: number;
  perPage?: number;
  includeArchived?: boolean;
};

export const RELATION_LABEL: Record<string, string> = {
  APPEAL: 'استئناف',
  CASSATION: 'نقض',
  REVIEW: 'التماس',
  EXECUTION: 'تنفيذ',
};

/** حالات القضية كما يسمّيها المكتب؛ أي قيمة مش هنا بتتعرض «—» مش خام. */
export const STATUS_TEXT: Record<string, string> = {
  NEW: 'جديدة',
  ACTIVE: 'قيد النظر',
  SUSPENDED: 'موقوفة',
  RESERVED_FOR_JUDGMENT: 'محجوزة للحكم',
  JUDGED: 'محكومة',
  APPEALED: 'مستأنفة',
  CLOSED: 'مقفولة',
  ARCHIVED: 'مؤرشفة',
};

// القيم الحقيقية من الرد الحي: CALCULATED · ACTION_TAKEN. القايمة القديمة كانت
// PENDING/REVIEWED/APPROVED/ESTIMATED — ولا واحدة منها بتيجي من الخادم، فصف
// الطعن كان بيعرض «CALCULATED» إنجليزي على الشاشة.
export const REVIEW_STATUS: Record<string, string> = {
  CALCULATED: 'محسوب',
  ACTION_TAKEN: 'اتخذ إجراء',
  // أسماء قديمة، للتوافق لو رجعت في رد قديم.
  PENDING: 'محتاج مراجعة',
  REVIEWED: 'اتراجع',
  APPROVED: 'معتمد',
  ESTIMATED: 'تقديري',
};

export async function fetchAppeals(query: AppealQuery): Promise<AppealList> {
  const qs = new URLSearchParams();
  if (query.q) qs.set('q', query.q);
  if (query.relationKind) qs.set('relationKind', query.relationKind);
  if (query.status) qs.set('status', query.status);
  if (query.from) qs.set('from', query.from);
  if (query.to) qs.set('to', query.to);
  if (query.page) qs.set('page', String(query.page));
  if (query.perPage) qs.set('perPage', String(query.perPage));
  if (query.includeArchived) qs.set('includeArchived', '1');
  try {
    const res = await api<{ total?: number; page?: number; perPage?: number; items?: AppealRow[] }>(`/appeals?${qs.toString()}`);
    return {
      total: res.total ?? (res.items ?? []).length,
      page: res.page ?? 1,
      perPage: res.perPage ?? (res.items ?? []).length,
      items: res.items ?? [],
      notDeployed: false,
    };
  } catch (e) {
    // ٤٠٤ = الراوت لسه مش منشور على الخادم. أي خطأ تاني بيتعرض بنصه.
    if (e instanceof ApiError && e.status === 404) return { total: 0, page: 1, perPage: 0, items: [], notDeployed: true };
    throw e;
  }
}
