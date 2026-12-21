'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { api, ApiError, apiBlob, errorText } from '@/lib/api';
import { Card, Notice, PageHeader, Pill, Stepper, styles as s } from '@/features/ui/kit';
import { num } from '@/features/ui/format';
import { CASE_FORMS, NOTIFICATION_FORMS, ROW_FORMS, counted } from '@/lib/ar';
import { xlsxToCsv } from '@/lib/xlsx';

type Kind = 'clients' | 'cases';
type PreviewError = { row?: number | string; field?: string; message?: string } | string;

type Preview = {
  count?: number;
  previewToken?: string;
  errors?: PreviewError[];
  rows?: Array<Record<string, unknown>>;
  warnings?: string[];
};

const STEPS = ['الملف والنوع', 'المعاينة', 'التنفيذ'];

function errorLine(e: PreviewError): string {
  if (typeof e === 'string') return e;
  const where = e.row !== undefined ? `سطر ${e.row}` : '';
  const field = e.field ? ` — ${e.field}` : '';
  return `${[where, e.message ?? ''].filter(Boolean).join(': ')}${field}`;
}

export function ImportScreen() {
  const [kind, setKind] = useState<Kind>('clients');
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const problems = useMemo(() => (Array.isArray(preview?.errors) ? preview!.errors! : []), [preview]);
  const rows = useMemo(() => (Array.isArray(preview?.rows) ? preview!.rows! : []), [preview]);

  const onFile = useCallback(async (file: File | null) => {
    setError(null);
    setDone(null);
    setPreview(null);
    setConfirmed(false);
    setStep(0);
    if (!file) return;
    setFileName(file.name);
    try {
      // CSV على مسار النص (عشان العربي)، وxlsx على القارئ في lib/xlsx.
      // .xls القديم بيترفض برسالة واضحة من xlsxToCsv، مش يتقرا كنص.
      const isSheet = /\.xlsx?$/i.test(file.name);
      setCsv(isSheet ? await xlsxToCsv(file) : await file.text());
    } catch (e) {
      // رسايل `lib/xlsx` عربية ومقصودة (ملف تالف / مفيش ورقات).
      const msg = e instanceof Error && /[\u0600-\u06FF]/.test(e.message) ? e.message : '';
      setCsv(null);
      setError(msg || 'مش قادر أقرا الملف. لو Excel، خلي أول ورقة فيها نفس أعمدة القالب.');
    }
  }, []);

  async function runPreview() {
    if (!csv) {
      setError('اختار ملف أولًا.');
      return;
    }
    setBusy(true);
    setError(null);
    setDone(null);
    setPreview(null);
    setConfirmed(false);
    try {
      const res = await api<Preview>('/import/preview', { body: { kind, csv } });
      setPreview(res);
      setStep(1);
    } catch (e) {
      if (e instanceof ApiError && e.status === 413) setError('الملف أكبر من الحد المسموح. قسّمه على دفعات.');
      else if (e instanceof ApiError && e.status === 422) setError('الملف أكبر من حد المعاينة. قسّمه على دفعات أصغر.');
      else setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!preview?.previewToken || !csv) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{
        ok?: boolean;
        importId?: string;
        createdClients?: number;
        createdCases?: number;
        skipped?: number;
      }>('/import/commit', { body: { kind, csv, previewToken: preview.previewToken } });
      // The reply counts clients and cases apart: "10 clients and 3 cases" is not "13 records",
      // and a run that saved nothing still answered ok, so the numbers carry the truth.
      const saved: string[] = [];
      if (typeof res?.createdClients === 'number') saved.push(`${num(res.createdClients)} عميل`);
      if (typeof res?.createdCases === 'number') saved.push(`${counted(res.createdCases, CASE_FORMS)}`);
      const skipped = typeof res?.skipped === 'number' && res.skipped > 0 ? ` — و${num(res.skipped)} سجل اتخطى` : '';
      const ref = res?.importId ? ` — رقم الدفعة ${res.importId}` : '';
      setDone(`${saved.length ? `اتحفظ ${saved.join(' و')}` : 'تم التنفيذ'}${skipped}.${ref}`);
      setStep(2);
      setPreview(null);
      setConfirmed(false);
      setCsv(null);
      setFileName('');
      if (fileRef.current) fileRef.current.value = '';
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 400)) {
        setError(`${errorText(e)} — اعمل معاينة جديدة قبل التنفيذ.`);
        setPreview(null);
        setStep(0);
        setConfirmed(false);
      } else {
        setError(errorText(e));
      }
    } finally {
      setBusy(false);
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
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      setError(errorText(e));
    }
  }

  function startOver() {
    setStep(0);
    setPreview(null);
    setDone(null);
    setConfirmed(false);
    setError(null);
    setCsv(null);
    setFileName('');
    if (fileRef.current) fileRef.current.value = '';
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الاستيراد"
        title="استيراد دفعة موكلين أو قضايا"
        subtitle="ثلاث خطوات: تختار الملف، تشوف اللي هيحصل صف صف، وبعدين تنفّذ. مفيش تنفيذ قبل معاينة واضحة."
      />

      <Card>
        <Stepper steps={STEPS} current={step} />
      </Card>

      {error ? <Notice tone="error">{error}</Notice> : null}
      {done ? (
        <Notice
          tone="ok"
          action={
            <button type="button" className={s.btnGhost} onClick={startOver}>
              استيراد دفعة تانية
            </button>
          }
        >
          {done}
        </Notice>
      ) : null}

      {step === 0 ? (
        <div>
          {/* كان محدود بـ820 فكان بيسيب فراغ كبير على الجنبين على ١٤٤٠،
              وجدول المعاينة كان بيتزنق. الكارت بياخد العرض المتاح. */}
          <Card title="1. الملف والنوع">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className={s.chips} role="group" aria-label="نوع الاستيراد">
                <button
                  type="button"
                  className={kind === 'clients' ? s.chipOn : s.chip}
                  aria-pressed={kind === 'clients'}
                  onClick={() => {
                    setKind('clients');
                    setPreview(null);
                  }}
                >
                  موكلون
                </button>
                <button
                  type="button"
                  className={kind === 'cases' ? s.chipOn : s.chip}
                  aria-pressed={kind === 'cases'}
                  onClick={() => {
                    setKind('cases');
                    setPreview(null);
                  }}
                >
                  قضايا
                </button>
              </div>

              <div className={s.row} style={{ gap: 8 }}>
                <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>نزّل القالب واملا الأعمدة زي ما هي:</span>
                <button
                  type="button"
                  className={s.btnGhost}
                  style={{ padding: '0 12px', fontSize: 12.5 }}
                  onClick={() => downloadTemplate('csv')}
                >
                  قالب CSV
                </button>
                <button
                  type="button"
                  className={s.btnGhost}
                  style={{ padding: '0 12px', fontSize: 12.5 }}
                  onClick={() => downloadTemplate('xlsx')}
                >
                  قالب Excel
                </button>
              </div>

              <div className={s.field}>
                <span className={s.label}>الملف (CSV أو Excel)</span>
                {/* The native file control renders in English inside an Arabic
                  page, so it stays hidden and the button below drives it. */}
                <input
                  id="import-file"
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv,.xlsx"
                  className={`${s.srOnly} ${s.fileInput}`}
                  onChange={(e) => onFile(e.target.files?.[0] ?? null)}
                />
                <div className={s.row}>
                  {/* لابل مش في ترتيب الـtab والإنبوت المخفي مش قابل للفوكس، فمستخدم
                      الكيبورد مكانش يقدر يرفع ملف. الزرار بيشتغل بالكيبورد وبيفتح نفس الحقل. */}
                  <button type="button" className={s.btnGhost} onClick={() => fileRef.current?.click()}>
                    اختار ملف
                  </button>
                  <span style={{ fontSize: 12.5, color: fileName ? 'var(--ink)' : 'var(--muted)' }}>
                    {fileName ? `${fileName}${csv ? ` — ${num(csv.split('\n').filter(Boolean).length)} سطر` : ''}` : 'مفيش ملف مختار'}
                  </span>
                </div>
              </div>

              <div className={s.row} style={{ justifyContent: 'flex-end' }}>
                <button type="button" className={s.btnGold} onClick={runPreview} disabled={!csv || busy}>
                  {busy ? 'جارٍ المعاينة…' : 'معاينة قبل التنفيذ'}
                </button>
              </div>
              <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>
                لو رفعت Excel، بيتحوّل في المتصفح لنفس أعمدة القالب. الخادم بياخد CSV بس.
              </p>
            </div>
          </Card>
        </div>
      ) : null}

      {step === 1 && preview ? (
        <Card
          title="2. اللي هيحصل صف صف"
          aside={
            <div className={s.row} style={{ gap: 6 }}>
              <Pill tone="navy">{counted(preview.count ?? rows.length, ROW_FORMS)}</Pill>
              <Pill tone={problems.length ? 'red' : 'ok'}>{num(problems.length)} مشكلة</Pill>
              {preview.warnings?.length ? <Pill tone="warn">{counted(preview.warnings.length, NOTIFICATION_FORMS)}</Pill> : null}
            </div>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {problems.length > 0 ? (
              <Notice tone="error">
                <strong>صفوف محتاجة تصحيح قبل التنفيذ:</strong>
                <ul style={{ margin: '6px 0 0', paddingInlineStart: 18, fontSize: 12.5, lineHeight: 1.9 }}>
                  {problems.slice(0, 12).map((p, i) => (
                    <li key={i}>{errorLine(p)}</li>
                  ))}
                </ul>
                {problems.length > 12 ? <div style={{ fontSize: 12, marginTop: 4 }}>وفيه {num(problems.length - 12)} كمان.</div> : null}
              </Notice>
            ) : (
              <Notice tone="ok">كل الصفوف سليمة — مفيش مشاكل تمنع التنفيذ.</Notice>
            )}

            {preview.warnings?.length ? (
              <Notice tone="warn">
                <ul style={{ margin: 0, paddingInlineStart: 18, fontSize: 12.5, lineHeight: 1.9 }}>
                  {preview.warnings.slice(0, 8).map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </Notice>
            ) : null}

            {rows.length > 0 ? (
              <div className={s.tableWrap}>
                <table className={`${s.table} ${s.cardsOnPhone}`}>
                  <thead>
                    <tr>
                      {Object.keys(rows[0])
                        .slice(0, 6)
                        .map((k) => (
                          <th key={k}>{k}</th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 40).map((r, i) => (
                      <tr key={i}>
                        {Object.keys(rows[0])
                          .slice(0, 6)
                          .map((k) => (
                            <td key={k} data-label={k}>
                              {r[k] === null || r[k] === undefined || r[k] === '' ? '—' : String(r[k])}
                            </td>
                          ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Notice tone="info">الخادم رجّع العدد والمشاكل من غير تفصيل صف صف.</Notice>
            )}

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13, lineHeight: 1.7 }}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                style={{ marginTop: 4, width: 18, height: 18 }}
              />
              <span>راجعت الصفوف والمشاكل، وأوافق على تنفيذ الاستيراد.</span>
            </label>

            <div className={s.row} style={{ justifyContent: 'space-between' }}>
              <button type="button" className={s.btnQuiet} onClick={startOver}>
                ابدأ من الأول
              </button>
              <button type="button" className={s.btnGold} onClick={commit} disabled={!confirmed || busy || problems.length > 0}>
                {busy ? 'جارٍ التنفيذ…' : 'تنفيذ الاستيراد'}
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>
              المعاينة صالحة 15 دقيقة ومربوطة بالملف نفسه — أي تعديل في الملف يحتاج معاينة جديدة.
            </p>
          </div>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card title="3. التنفيذ">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Notice tone="ok">خلص الاستيراد. السجلات الجديدة ظاهرة في صفحات الموكلين أو القضايا.</Notice>
            <div className={s.row}>
              <Link href="/clients" className={s.btnGhost} style={{ textDecoration: 'none' }}>
                الموكلون
              </Link>
              <Link href="/cases" className={s.btnGhost} style={{ textDecoration: 'none' }}>
                القضايا
              </Link>
              <button type="button" className={s.btnGold} onClick={startOver}>
                استيراد دفعة تانية
              </button>
            </div>
          </div>
        </Card>
      ) : null}

      {kind === 'cases' && step === 1 ? (
        <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>
          في استيراد القضايا: الموكل الجديد اللي له تليفون بيتعمل، والاسم من غير تليفون بيفضل طرف غير مربوط بدل ما نخترع بيانات تواصل.
        </p>
      ) : null}
    </div>
  );
}
