'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { api, ApiError, apiBlob, errorText } from '@/lib/api';

// Import is three steps and never fewer: preview, a row-by-row account of what will
// happen, then commit. The CSV sent to commit must be byte-identical to the one that
// was previewed, because the previewToken is bound to that content.
type Kind = 'cases' | 'clients';

type PreviewError = { row?: number | string; field?: string; message?: string } | string;

type Preview = {
  count?: number;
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

  const problems = useMemo(() => {
    const e = preview?.errors;
    return Array.isArray(e) ? e : [];
  }, [preview]);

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
      const created = res?.created ?? res?.count ?? res?.imported;
      setDone(
        `تم التنفيذ${created !== undefined ? ` — ${created} سجل` : ''}.` +
          (Array.isArray(res?.errors) && res.errors.length ? ` فيه ${res.errors.length} ملاحظة في الرد.` : ''),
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

        <label className="block text-sm">
          <span className="muted">الملف (CSV أو XLSX)</span>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv,.xlsx,.xls"
            className="input mt-1"
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          />
        </label>
        {fileName ? <div className="muted text-xs">تم اختيار: {fileName}</div> : null}
        <button type="button" className="btn-gold" disabled={!csv || previewing} onClick={runPreview}>
          {previewing ? 'جارٍ المعاينة…' : 'معاينة قبل التنفيذ'}
        </button>
        <p className="muted text-xs">لو رفعت Excel، بيتحوّل في المتصفح لـ CSV بنفس أعمدة القالب، والخادم بياخد CSV بس.</p>
      </section>

      {error ? <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">{error}</div> : null}
      {done ? <div className="rounded-lg border border-ok/30 bg-emerald-50 px-4 py-3 text-sm text-ok">{done}</div> : null}

      {preview ? (
        <section className="card card-pad space-y-3">
          <h2 className="h-title">2. اللي هيحصل صف صف</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="badge bg-navy/5 text-navy">{preview.count ?? rows.length} صف في الملف</span>
            <span className={`badge ${problems.length ? 'bg-red-50 text-danger' : 'bg-emerald-50 text-ok'}`}>{problems.length} مشكلة</span>
            {preview.warnings?.length ? <span className="badge bg-amber-50 text-warn">{preview.warnings.length} تنبيه</span> : null}
          </div>

          {problems.length > 0 ? (
            <div className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2 text-sm text-danger">
              <div className="font-semibold">صفوف محتاجة تصحيح:</div>
              <ul className="mt-1 list-inside list-disc text-xs">
                {problems.slice(0, 20).map((p, i) => (
                  <li key={i}>{errorLine(p)}</li>
                ))}
              </ul>
              {problems.length > 20 ? <div className="mt-1 text-xs">وفيه {problems.length - 20} كمان.</div> : null}
            </div>
          ) : null}

          {preview.warnings?.length ? (
            <div className="rounded-lg border border-amber/40 bg-amber-50 px-3 py-2 text-sm text-amber-900">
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
                    {Object.keys(rows[0]).slice(0, 8).map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 50).map((r, i) => (
                    <tr key={i}>
                      {Object.keys(rows[0]).slice(0, 8).map((k) => (
                        <td key={k} className="text-xs">{r[k] === null || r[k] === undefined ? '—' : String(r[k])}</td>
                      ))}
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
