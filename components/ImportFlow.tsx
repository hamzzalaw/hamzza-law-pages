'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { api, ApiError, apiBlob, errorText } from '@/lib/api';
import { CASE_FORMS, CLIENT_FORMS, NOTE_FORMS, NOTIFICATION_FORMS, ROW_FORMS, arNum, counted } from '@/lib/ar';

// Import is three steps and never fewer: preview, a row-by-row account of what will
// happen, then commit. The CSV sent to commit must be byte-identical to the one that
// was previewed, because the previewToken is bound to that content.
type Kind = 'cases' | 'clients';

type PreviewError = { row?: number | string; field?: string; message?: string } | string;

type Preview = {
  count?: number;
  total?: number;
  valid?: number;
  invalid?: number;
  previewToken?: string;
  errors?: PreviewError[];
  rows?: Array<Record<string, any>>;
  warnings?: string[];
  [k: string]: any;
};

function errorLine(e: PreviewError): string {
  if (typeof e === 'string') return e;
  const where = e.row !== undefined ? `سطر ${e.row}` : '';
  const field = e.field ? ` (${e.field})` : '';
  return [where, e.message ?? ''].filter(Boolean).join(' — ') + field;
}

const FIELD_LABELS: Record<string, string> = {
  name: 'الاسم',
  fullName: 'الاسم',
  phone: 'الهاتف',
  primaryPhone: 'الهاتف',
  nationalId: 'الرقم القومي',
  governorate: 'المحافظة',
  address: 'العنوان',
  notes: 'ملاحظات',
  title: 'عنوان القضية',
  caseNumber: 'رقم القضية',
  court: 'المحكمة',
  clientName: 'الموكل',
  clientPhone: 'تليفون الموكل',
  category: 'التصنيف',
  status: 'الحالة',
  'رقم القضية': 'رقم القضية',
  'السنة': 'السنة',
  'التصنيف': 'التصنيف',
  'الموضوع': 'الموضوع',
  'اسم الموكل': 'اسم الموكل',
  'هاتف الموكل': 'هاتف الموكل',
  'الخصم': 'الخصم',
  'المحكمة': 'المحكمة',
  'تاريخ القيد': 'تاريخ القيد',
  'المحامي المسؤول': 'المحامي المسؤول',
  'الاسم': 'الاسم',
  'الهاتف': 'الهاتف',
  'الرقم القومي': 'الرقم القومي',
  'المحافظة': 'المحافظة',
  'العنوان': 'العنوان',
  'ملاحظات': 'ملاحظات',
};

function label(k: string): string {
  return FIELD_LABELS[k] ?? k;
}

function cell(v: any): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'object') {
    const parts = Object.entries(v)
      .filter(([, x]) => x !== null && x !== undefined && x !== '')
      .map(([k, x]) => `${label(k)}: ${String(x)}`);
    return parts.length ? parts.join(' — ') : '—';
  }
  return String(v);
}

// The API returns one object per CSV row: { row, values, errors }. Flatten it so the
// table shows the same columns as the template instead of "[object Object]".
type FlatRow = { row: number | string; cells: Record<string, string>; problems: string[] };

function flatten(rows: Array<Record<string, any>>): FlatRow[] {
  return rows.map((r, i) => {
    const values = r && typeof r === 'object' && r.values && typeof r.values === 'object' ? r.values : r;
    const cells: Record<string, string> = {};
    for (const [k, v] of Object.entries(values ?? {})) cells[k] = cell(v);
    const errs = Array.isArray(r?.errors) ? r.errors : [];
    return {
      row: (r?.row ?? r?.line ?? i + 2) as number | string,
      cells,
      problems: errs.map((e: PreviewError) => errorLine(e)),
    };
  });
}

async function xlsxToCsv(file: File): Promise<string> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_csv(sheet, { FS: ',', blankrows: false });
}

export function ImportFlow() {
  const [kind, setKind] = useState<Kind>('clients');
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const rows = useMemo(() => {
    const r = preview?.rows;
    return Array.isArray(r) ? r : [];
  }, [preview]);

  const flatRows = useMemo(() => flatten(rows), [rows]);

  const columns = useMemo(() => {
    const seen: string[] = [];
    for (const r of flatRows) for (const k of Object.keys(r.cells)) if (!seen.includes(k)) seen.push(k);
    return seen;
  }, [flatRows]);

  // One source of truth for "is this file safe to run": the same rows the table
  // renders. The server reports row problems inside each row, so counting only a
  // top-level errors array showed "0 problems" over a table full of them.
  // العدّ من رد الخادم لو بعته، وإلا من الصفوف المعروضة.
  const totalRows = useMemo(() => {
    if (typeof preview?.total === 'number') return preview.total;
    if (typeof preview?.count === 'number') return preview.count;
    return flatRows.length;
  }, [preview, flatRows]);

  const badRows = useMemo(() => {
    if (typeof preview?.invalid === 'number') return preview.invalid;
    return flatRows.filter((r) => r.problems.length > 0).length;
  }, [preview, flatRows]);

  const readyRows = useMemo(() => {
    if (typeof preview?.valid === 'number') return preview.valid;
    return Math.max(0, totalRows - badRows);
  }, [preview, totalRows, badRows]);

  const problems = useMemo(() => {
    const top = Array.isArray(preview?.errors) ? preview!.errors! : [];
    const fromRows = flatRows.flatMap((r) => r.problems);
    return [...top.map((e) => errorLine(e)), ...fromRows];
  }, [preview, flatRows]);

  const onFile = useCallback(async (file: File | null) => {
    setError(null);
    setDone(null);
    setPreview(null);
    setConfirmed(false);
    if (!file) return;
    setFileName(file.name);
    try {
      const isXlsx = /\.xlsx?$/i.test(file.name);
      const text = isXlsx ? await xlsxToCsv(file) : await file.text();
      setCsv(text);
    } catch {
      setError('تعذّر قراءة الملف. لو Excel، تأكد إن أول ورقة فيها نفس أعمدة القالب.');
      setCsv(null);
    }
  }, []);

  async function runPreview() {
    if (!csv) return setError('اختار ملف أولًا.');
    setPreviewing(true);
    setError(null);
    setDone(null);
    setPreview(null);
    setConfirmed(false);
    try {
      const res = await api<Preview>('/import/preview', { body: { kind, csv } });
      setPreview(res);
    } catch (e) {
      if (e instanceof ApiError && e.status === 413) setError('الملف أكبر من الحد المسموح.');
      else if (e instanceof ApiError && e.status === 422) setError('الملف أكبر من حد المعاينة (25 صفًا و24 كيلوبايت). قسّمه على دفعات.');
      else setError(errorText(e));
    } finally {
      setPreviewing(false);
    }
  }

  async function commit() {
    if (!preview?.previewToken || !csv) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await api<any>('/import/commit', { body: { kind, csv, previewToken: preview.previewToken } });
      const clients = Number(res?.createdClients ?? 0);
      const cases = Number(res?.createdCases ?? 0);
      const skipped = Array.isArray(res?.skipped) ? res.skipped.length : 0;
      const fallback = res?.created ?? res?.count ?? res?.imported;
      setDone(
        (clients || cases || fallback !== undefined
          ? `تم التنفيذ — ${counted(clients || 0, CLIENT_FORMS)} جديد و${counted(cases || 0, CASE_FORMS)} جديدة.`
          : 'تم التنفيذ.') +
          (skipped ? ` و${counted(skipped, ROW_FORMS)} اتخطى.` : '') +
          (Array.isArray(res?.errors) && res.errors.length ? ` فيه ${counted(res.errors.length, NOTE_FORMS)} في الرد.` : ''),
      );
      setPreview(null);
      setConfirmed(false);
      setCsv(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 400)) {
        setError(`${errorText(e)} — اعمل معاينة جديدة قبل التنفيذ.`);
        setPreview(null);
        setConfirmed(false);
      } else {
        setError(errorText(e));
      }
    } finally {
      setCommitting(false);
    }
  }

  async function downloadTemplate(format: 'csv' | 'xlsx') {
    setError(null);
    try {
      const blob = await apiBlob(`/import/template?format=${format}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `قالب-استيراد-${kind === 'cases' ? 'قضايا' : 'موكلين'}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div className="space-y-4">
      <section className="card card-pad space-y-3">
        <h2 className="h-title">1. نوع الاستيراد والملف</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={kind === 'clients' ? 'btn-gold' : 'btn-ghost'} onClick={() => { setKind('clients'); setPreview(null); setConfirmed(false); }}>
            موكلون
          </button>
          <button type="button" className={kind === 'cases' ? 'btn-gold' : 'btn-ghost'} onClick={() => { setKind('cases'); setPreview(null); setConfirmed(false); }}>
            قضايا
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="muted">نزّل القالب واملا الأعمدة زي ما هي:</span>
          <button type="button" className="btn-ghost" onClick={() => downloadTemplate('csv')}>
            قالب CSV
          </button>
          <button type="button" className="btn-ghost" onClick={() => downloadTemplate('xlsx')}>
            قالب Excel
          </button>
        </div>

        <div className="block text-sm">
          <span className="muted">الملف (CSV أو XLSX)</span>
          <div className="mt-1">
            <label htmlFor="import-file" className="btn-ghost cursor-pointer">
              اختار ملف CSV أو Excel
            </label>
            <input
              ref={fileRef}
              id="import-file"
              type="file"
              accept=".csv,text/csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>
        {fileName ? <div className="muted text-xs">تم اختيار: {fileName}</div> : null}
        <button type="button" className="btn-gold" disabled={!csv || previewing} onClick={runPreview}>
          {previewing ? 'جارٍ المعاينة…' : 'معاينة قبل التنفيذ'}
        </button>
        <p className="muted text-xs">لو رفعت Excel، بيتحوّل في المتصفح لـ CSV بنفس أعمدة القالب، والخادم بياخد CSV بس.</p>
      </section>

      {error ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-danger">{error}</div> : null}
      {done ? <div className="rounded-lg border border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[var(--success-bg)] px-4 py-3 text-sm text-ok">{done}</div> : null}

      {preview ? (
        <section className="card card-pad space-y-3">
          <h2 className="h-title">2. اللي هيحصل صف صف</h2>
          {/* الأرقام من الخادم: total/valid/invalid. لو مش موجودة، بنحسبها من الصفوف
              اللي عرضها هو — والحساب ده للعرض بس، مش قاعدة. */}
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="badge bg-[color-mix(in_srgb,var(--brand-navy)_5%,transparent)] text-[var(--text)]">{arNum(totalRows)} سطر</span>
            <span className="badge bg-[var(--success-bg)] text-ok">{arNum(readyRows)} جاهز</span>
            <span className={`badge ${badRows ? 'bg-[var(--danger-bg)] text-danger' : 'bg-[color-mix(in_srgb,var(--brand-navy)_5%,transparent)] text-[var(--text)]'}`}>{arNum(badRows)} فيهم مشكلة</span>
            {preview.warnings?.length ? <span className="badge bg-[var(--warning-bg)] text-warn">{counted(preview.warnings.length, NOTIFICATION_FORMS)}</span> : null}
          </div>
          {badRows > 0 ? (
            <p className="text-xs font-semibold text-danger">
              مش هيتنفّذ ولا صف قبل ما المشاكل تتصحح — مفيش تنفيذ جزئي في السكوت.
            </p>
          ) : null}

          {problems.length > 0 ? (
            <div className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[var(--danger-bg)] px-3 py-2 text-sm text-danger">
              <div className="font-semibold">صفوف محتاجة تصحيح:</div>
              <ul className="mt-1 list-inside list-disc text-xs">
                {problems.slice(0, 20).map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
              {problems.length > 20 ? <div className="mt-1 text-xs">وفيه {problems.length - 20} كمان.</div> : null}
            </div>
          ) : null}

          {preview.warnings?.length ? (
            <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] px-3 py-2 text-sm text-[var(--warning-ink)]">
              <ul className="list-inside list-disc text-xs">
                {preview.warnings.slice(0, 10).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {rows.length > 0 ? (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>سطر</th>
                    {columns.map((k) => (
                      <th key={k}>{label(k)}</th>
                    ))}
                    <th>مشاكل الصف</th>
                  </tr>
                </thead>
                <tbody>
                  {flatRows.slice(0, 50).map((r, i) => (
                    <tr key={i}>
                      <td className="text-xs">{r.row}</td>
                      {columns.map((k) => (
                        <td key={k} className="text-xs">{r.cells[k] ?? '—'}</td>
                      ))}
                      <td className="text-xs">{r.problems.length ? r.problems.join('؛ ') : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted text-sm">الخادم رجّع عدد الصفوف والمشاكل من غير تفصيل صف صف.</p>
          )}

          {kind === 'cases' ? (
            <p className="muted text-xs">
              في استيراد القضايا: الموكل الجديد اللي ليه تليفون بيتعمل، والاسم من غير تليفون بيفضل طرف غير مربوط بالموكل بدل ما نخترع بيانات تواصل.
            </p>
          ) : null}

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" />
            <span>راجعت الصفوف والمشاكل، وأوافق على تنفيذ الاستيراد.</span>
          </label>

          <button type="button" className="btn-gold" disabled={!confirmed || committing || problems.length > 0} onClick={commit}>
            {committing ? 'جارٍ التنفيذ…' : '3. تنفيذ الاستيراد'}
          </button>
          {problems.length > 0 ? <p className="muted text-xs">صحّح الصفوف اللي فوق، وبعدين اعمل معاينة تانية.</p> : null}
          <p className="muted text-xs">المعاينة صالحة 15 دقيقة، ومربوطة بالمستخدم والملف نفسه — أي تعديل في الملف يحتاج معاينة جديدة.</p>
        </section>
      ) : null}
    </div>
  );
}
