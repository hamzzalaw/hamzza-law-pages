'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { api, ApiError, errorText } from '@/lib/api';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, SearchInput, Select, Skeleton } from '@/components';
import { ScreenHeader } from './components/screen-header';
import { useResource } from '@/features/ui/use-resource';
import { dateYMD } from '@/features/ui/format';
import { DownloadButton } from '@/components/DownloadButton';
import { DocumentPreview } from '@/components/DocumentPreview';
import { DocumentVersions } from '@/components/DocumentVersions';
import { ShareLinkButton } from '@/components/ShareLink';
import { COPY_FORMS, counted } from '@/lib/ar';
import { Modal } from '@/components/ds';
import { signState } from '@/lib/doc-sign';

type Doc = {
  id: string;
  title: string;
  fileName: string;
  mimeType?: string | null;
  byteSize: number;
  uploadedAt: string;
  version: number;
  caseId?: string | null;
  caseNumber?: string | null;
  uploadedByName?: string | null;
  // حالة قراءة النص من صف الـAPI: textStatus = done | unreadable | pending.
  // `scanStatus`/`ocrStatus` حقول ميّتة (مفيش ماسح ولا OCR شغالين، والقيمة ثابتة
  // من الرفع وعمرها ما بتتغيّر) — فمابنعرضهاش، و«بيتفحص» على مستند مش هيتفحص
  // حالة كاذبة بتطمّن على غير أساس.
  textStatus?: string | null;
  // حالة التوقيع من صف الـAPI نفسه: isSigned / signedAt / pendingSigner.
  isSigned?: boolean | null;
  signedAt?: string | null;
  pendingSigner?: string | null;
};
type CaseOpt = { id: string; caseNumber: string; caseYear: number; clientName?: string | null };

// The server's own limits. They are shown before a file is picked, not after a
// rejection, and the server stays the judge: its Arabic message is printed as-is.
const MAX_FILE = 8 * 1024 * 1024;
const MAX_BATCH = 12 * 1024 * 1024;
const MAX_FILES = 20;
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.doc,.docx';

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

type Queued = { file: File; state: 'waiting' | 'sending' | 'done' | 'failed'; message?: string };

export function DocumentsScreen() {
  const load = useCallback(async () => {
    // فشل تحميل القضايا مكانش بيتسجّل: الـcatch كان بيرجّع [] فالقايمة تقول
    // «بدون قضية» كأن المكتب مفيهوش قضايا، والملف يترفع مش مربوط وهو ساكت.
    const [docs, cases] = await Promise.all([
      api<{ items: Doc[]; storage?: string }>('/documents'),
      api<{ items: CaseOpt[] }>('/cases?limit=200')
        .then((r) => ({ ok: true as const, items: r.items ?? [] }))
        .catch(() => ({ ok: false as const, items: [] as CaseOpt[] })),
    ]);
    return { docs: docs.items ?? [], storage: docs.storage ?? null, cases: cases.items, casesFailed: !cases.ok };
  }, []);

  const { data, error, loading, reload } = useResource(load, []);
  const [q, setQ] = useState('');
  const [caseId, setCaseId] = useState('');
  const [queue, setQueue] = useState<Queued[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  // المعاينة والنسخ كانوا مبنيين ومش موصولين: المحامي كان لازم ينزّل الملف عشان
  // يشوفه، ومكانش يقدر يشوف نسخة قديمة خالص.
  const [previewing, setPreviewing] = useState<{ id: string; fileName: string; mimeType?: string | null } | null>(null);
  const [versionsFor, setVersionsFor] = useState<{ id: string; version: number } | null>(null);

  const docs = data?.docs ?? [];
  const cases = data?.cases ?? [];
  const casesFailed = data?.casesFailed ?? false;

  const rows = useMemo(() => {
    const needle = q.trim();
    return docs.filter((d) => {
      if (caseId && d.caseId !== caseId) return false;
      if (!needle) return true;
      return [d.title, d.fileName, d.caseNumber, d.uploadedByName].filter(Boolean).some((v) => String(v).includes(needle));
    });
  }, [docs, q, caseId]);

  const accept = useCallback((list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploadError(null);
    const next: Queued[] = Array.from(list).map((file) => ({ file, state: 'waiting' as const }));
    setQueue((prev) => [...prev, ...next].slice(0, MAX_FILES));
  }, []);

  async function upload() {
    if (queue.length === 0) return;
    const total = queue.reduce((sum, q2) => sum + q2.file.size, 0);
    const tooBig = queue.find((q2) => q2.file.size > MAX_FILE);
    if (tooBig) return setUploadError(`${tooBig.file.name} أكبر من ٨ ميجا — الخادم بيرفضه.`);
    if (total > MAX_BATCH) return setUploadError('مجموع الملفات أكبر من ١٢ ميجا — قسّمهم على دفعتين.');

    setUploading(true);
    setUploadError(null);
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      setQueue((prev) => prev.map((x, idx) => (idx === i ? { ...x, state: 'sending' } : x)));
      try {
        const fd = new FormData();
        fd.append('file', item.file);
        if (caseId) fd.append('caseId', caseId);
        await api('/documents', { form: fd });
        setQueue((prev) => prev.map((x, idx) => (idx === i ? { ...x, state: 'done' } : x)));
      } catch (e) {
        const message = e instanceof ApiError ? errorText(e) : 'تعذّر رفع الملف.';
        setQueue((prev) => prev.map((x, idx) => (idx === i ? { ...x, state: 'failed', message } : x)));
      }
    }
    setUploading(false);
    await reload();
  }

  return (
    <div className="flex flex-col gap-5">
      <ScreenHeader
        eyebrow="المستندات"
        title="مستندات المكتب"
        hint="كل ملف مربوط بقضية أو موكل، وله نسخة محفوظة. الرفع بيقبل PDF و JPG و PNG و DOC و DOCX."
        primary={
          <Button variant="gold" onClick={() => input.current?.click()}>
            ارفع مستندات
          </Button>
        }
        secondary={
          <Link href="/documents/bin" className="no-underline">
            <Button variant="ghost">المحذوفات</Button>
          </Link>
        }
      />

      <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => accept(e.target.files)} />

      <Card>
        <CardHeader title="رفع دفعة" subtitle="PDF، JPG، PNG، DOC، DOCX — ٨ ميجا للملف، ١٢ ميجا للدفعة، ٢٠ ملف" />
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            accept(e.dataTransfer.files);
          }}
          onClick={() => input.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') input.current?.click();
          }}
          className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl px-4 py-8 text-center transition-[transform,border-color,background-color] duration-200"
          style={{
            border: `2px dashed ${dragging ? 'var(--accent)' : 'var(--border)'}`,
            background: dragging ? 'rgba(200,162,74,.10)' : 'var(--bg-subtle)',
            transform: dragging ? 'scale(1.01)' : 'none',
          }}
        >
          <span className="text-[13.5px] font-bold">اسحب الملفات هنا أو اضغط للاختيار</span>
          <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            الفحص على الخادم بيتأكد إن نوع الملف مطابق لامتداده قبل الحفظ
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          {casesFailed ? (
            <div className="rounded-xl px-3 py-2 text-[12px]" style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
              تعذّر تحميل قضايا المكتب — الرفع هيتسجّل من غير ربط بقضية.{' '}
              <button type="button" onClick={reload} className="font-semibold underline" style={{ color: 'var(--accent-ink)' }}>
                جرّب تاني
              </button>
            </div>
          ) : (
            <Select
              label="القضية"
              value={caseId}
              onChange={(e) => setCaseId(e.target.value)}
              options={[
                { value: '', label: 'بدون قضية' },
                ...cases.map((c) => ({ value: c.id, label: `${c.caseNumber} / ${c.caseYear}${c.clientName ? ` — ${c.clientName}` : ''}` })),
              ]}
            />
          )}
          <Button variant="primary" onClick={upload} disabled={queue.length === 0} loading={uploading}>
            {uploading ? 'جارٍ الرفع…' : `ارفع ${queue.length || ''}`.trim()}
          </Button>
        </div>

        {uploadError ? (
          <div className="mt-3">
            <Alert tone="danger" title="الرفع متوقف">
              {uploadError}
            </Alert>
          </div>
        ) : null}

        {queue.length > 0 ? (
          <ul className="mt-4 flex list-none flex-col gap-2 p-0">
            {queue.map((item, i) => (
              <li
                key={`${item.file.name}-${i}`}
                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2"
                style={{ background: 'var(--bg-subtle)' }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block h-4 w-4 shrink-0 rounded-full border-2"
                    style={{
                      borderColor: item.state === 'failed' ? '#b3403a' : item.state === 'done' ? '#21865b' : 'var(--accent)',
                      borderTopColor: item.state === 'sending' ? 'transparent' : undefined,
                      animation: item.state === 'sending' ? 'spin 0.9s linear infinite' : undefined,
                    }}
                  />
                  <span className="truncate text-[13px]">{item.file.name}</span>
                  <span className="shrink-0 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {size(item.file.size)}
                  </span>
                </span>
                <span
                  className="shrink-0 text-[11.5px] font-semibold"
                  style={{ color: item.state === 'failed' ? '#b03a34' : 'var(--text-muted)' }}
                >
                  {item.state === 'waiting'
                    ? 'مستني'
                    : item.state === 'sending'
                      ? 'بيترفع'
                      : item.state === 'done'
                        ? 'تم'
                        : (item.message ?? 'فشل')}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <style jsx>{`
          @keyframes spin {
            to {
              transform: rotate(360deg);
            }
          }
          @media (prefers-reduced-motion: reduce) {
            span[aria-hidden='true'] {
              animation: none !important;
            }
          }
        `}</style>
      </Card>

      <Card pad={false}>
        {/* في وضع الخطأ مفيش قايمة قضايا، ففلتر «كل القضايا» بيدّعي قايمة كاملة. */}
        <div className={error ? 'hidden' : 'flex flex-wrap items-end gap-3 p-4'}>
          <div className="min-w-[220px] flex-1">
            <SearchInput value={q} onChange={setQ} placeholder="ابحث باسم المستند أو الملف أو القضية" />
          </div>
          {casesFailed ? (
            <div className="min-w-[200px] text-[12px]" style={{ color: 'var(--text-muted)' }}>
              فلتر القضايا مش متاح — القضايا ماجتش من الخادم.
            </div>
          ) : (
            <div className="min-w-[200px]">
              <Select
                value={caseId}
                onChange={(e) => setCaseId(e.target.value)}
                options={[
                  { value: '', label: 'كل القضايا' },
                  ...cases.map((c) => ({ value: c.id, label: `${c.caseNumber} / ${c.caseYear}` })),
                ]}
              />
            </div>
          )}
        </div>

        {error ? (
          <ErrorState hint={error} onRetry={reload} />
        ) : loading ? (
          <div className="flex flex-col gap-2 p-4">
            <Skeleton h={44} />
            <Skeleton h={44} />
            <Skeleton h={44} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={docs.length === 0 ? 'مفيش مستندات مرفوعة' : 'مفيش مستند مطابق'}
            hint={
              docs.length === 0 ? 'أول ملف ترفعه بيظهر هنا بنسخته وتاريخه، ومقدر تفتح نسخه القديمة.' : 'جرّب بحث أوسع أو امسح فلتر القضية.'
            }
            action={
              docs.length === 0 ? (
                <Button variant="gold" onClick={() => input.current?.click()}>
                  ارفع أول مستند
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setQ('');
                    setCaseId('');
                  }}
                >
                  امسح البحث والفلتر
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                    <th className="px-4 py-2 text-start text-[11.5px]">المستند</th>
                    <th className="px-4 py-2 text-start text-[11.5px]">القضية</th>
                    <th className="px-4 py-2 text-start text-[11.5px]">الحجم</th>
                    <th className="px-4 py-2 text-start text-[11.5px]">النسخة</th>
                    <th className="px-4 py-2 text-start text-[11.5px]">التاريخ</th>
                    <th className="px-4 py-2 text-start text-[11.5px]">التوقيع</th>
                    <th className="px-4 py-2 text-start text-[11.5px]" aria-label="إجراءات" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((d) => (
                    <tr key={d.id} style={{ borderTop: '1px solid var(--border)' }}>
                      <td className="px-4 py-3">
                        <div className="font-semibold">{d.title}</div>
                        <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {d.fileName}
                          {d.uploadedByName ? ` — ${d.uploadedByName}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">{d.caseNumber ?? '—'}</td>
                      <td className="px-4 py-3">{size(d.byteSize)}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="neutral">v{d.version}</Badge>
                          {/* `unreadable` = الملف مفيهوش طبقة نص (صورة ممسوحة)، فالبحث
                              جوّه المستند مش هيلاقيه — معلومة بتغيّر قرار المحامي. */}
                          {d.textStatus === 'unreadable' ? (
                            <span title="الملف صورة ممسوحة ومفيش نص مستخرج — البحث جوّاه مش هيلاقيه">
                              <Badge tone="warning">مش قابل للبحث</Badge>
                            </span>
                          ) : d.textStatus === 'pending' ? (
                            <span title="استخراج النص لسه ما خلصش">
                              <Badge tone="info">بيتقرأ</Badge>
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">{dateYMD(d.uploadedAt)}</td>
                      <td className="px-4 py-3">
                        {(() => {
                          const st = signState(d);
                          if (st.kind === 'unknown') return <span style={{ color: 'var(--text-muted)' }}>—</span>;
                          if (st.kind === 'signed')
                            return (
                              <span className="font-semibold text-ok">
                                موقّع
                                {st.at ? (
                                  <span className="block text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                                    {dateYMD(st.at)}
                                  </span>
                                ) : null}
                              </span>
                            );
                          if (st.kind === 'pending') return <span className="text-[12px]">{st.label}</span>;
                          return (
                            <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                              مفيش توقيع
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="btn-ghost text-xs"
                            onClick={() => setPreviewing({ id: d.id, fileName: d.fileName, mimeType: d.mimeType })}
                          >
                            معاينة
                          </button>
                          <button
                            type="button"
                            className="btn-ghost text-xs"
                            onClick={() => setVersionsFor({ id: d.id, version: d.version })}
                          >
                            النسخ
                          </button>
                          <ShareLinkButton documentId={d.id} />
                          <DownloadButton documentId={d.id} fileName={d.fileName} className="text-xs font-semibold text-gold" />
                          <Link
                            className="btn-ghost text-xs"
                            href={`/documents/sign/?id=${encodeURIComponent(d.id)}&name=${encodeURIComponent(d.fileName ?? '')}`}
                          >
                            توقيع
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="flex list-none flex-col gap-2 p-3 md:hidden">
              {rows.map((d) => (
                <li key={d.id} className="rounded-2xl border p-3" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{d.title}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      {d.textStatus === 'unreadable' ? (
                        <span title="الملف صورة ممسوحة ومفيش نص مستخرج — البحث جوّاه مش هيلاقيه">
                          <Badge tone="warning">مش قابل للبحث</Badge>
                        </span>
                      ) : d.textStatus === 'pending' ? (
                        <span title="استخراج النص لسه ما خلصش">
                          <Badge tone="info">بيتقرأ</Badge>
                        </span>
                      ) : null}
                      <Badge tone="neutral">v{d.version}</Badge>
                    </span>
                  </div>
                  <div className="mt-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    {d.caseNumber ?? 'بدون قضية'} — {size(d.byteSize)} — {dateYMD(d.uploadedAt)}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <span className="text-[11.5px]">{signState(d).label}</span>
                    <DownloadButton documentId={d.id} fileName={d.fileName} className="text-xs font-semibold text-gold" />
                    <Link
                      className="btn-ghost text-xs"
                      href={`/documents/sign/?id=${encodeURIComponent(d.id)}&name=${encodeURIComponent(d.fileName ?? '')}`}
                    >
                      توقيع
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      {previewing ? (
        <DocumentPreview
          documentId={previewing.id}
          fileName={previewing.fileName}
          mimeType={previewing.mimeType}
          onClose={() => setPreviewing(null)}
        />
      ) : null}

      {versionsFor ? (
        <Modal open onClose={() => setVersionsFor(null)} title={`نسخ المستند — ${counted(versionsFor.version, COPY_FORMS)}`} width={620}>
          <DocumentVersions documentId={versionsFor.id} currentVersion={versionsFor.version} onDone={() => reload()} />
        </Modal>
      ) : null}
    </div>
  );
}
