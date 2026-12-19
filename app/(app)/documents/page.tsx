'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, errorText } from '@/lib/api';
import { DOC_ACCEPT_ATTR, DOC_ALLOWED_LABEL } from '@/lib/upload';
import { d } from '@/lib/format';
import { arNum } from '@/lib/ar';
import { DownloadButton } from '@/components/DownloadButton';
import { ShareLinkButton } from '@/components/ShareLink';
import { DocumentVersions } from '@/components/DocumentVersions';
import { Empty, Flash, Spinner } from '@/components/ui';
import { DataTable, type Col } from '@/components/DataTable';
import { downloadCsv } from '@/lib/csv';
import { DocumentPreview } from '@/components/DocumentPreview';
import { Drawer } from '@/components/ds';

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
  scanStatus?: string | null;
  ocrStatus?: string | null;
  visibleToClient?: boolean;
  uploadedByName?: string | null;
  categoryId?: string | null;
  // الوسوم لسه مش مضمونة على كل بيئة: بتتعرض لما توصل، وبتختفي بهدوء لو مش موجودة.
  tags?: string[] | null;
};

function size(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

type CaseOpt = { id: string; caseNumber: string; caseYear: number; clientName?: string | null };

// Batch upload (POST /documents/batch, multipart `files` + optional caseId).
// The server derives each title from its file name and answers with the created
// items, so the list is refetched after the call instead of being patched here.
function BatchUpload({ onDone }: { onDone: (msg: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [caseId, setCaseId] = useState('');
  const [cases, setCases] = useState<CaseOpt[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<{ items: CaseOpt[] }>('/cases?limit=200')
      .then((res) => setCases(res.items ?? []))
      .catch(() => setCases([]));
  }, []);

  function add(list: FileList | null) {
    if (!list) return;
    setErr(null);
    const next = [...files];
    for (const f of Array.from(list)) {
      if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f);
    }
    setFiles(next.slice(0, 20));
  }

  async function upload() {
    if (files.length === 0) return;
    setBusy(true);
    setErr(null);
    try {
      const form = new FormData();
      for (const f of files) form.append('files', f, f.name);
      if (caseId) form.append('caseId', caseId);
      const res = await api<{ items?: Array<{ id: string; title: string }> }>('/documents/batch', { method: 'POST', form });
      const n = res?.items?.length ?? files.length;
      const label = caseId ? ' على القضية' : '';
      onDone(`تم رفع ${arNum(n)} مستند${label}.`);
      setFiles([]);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card card-pad space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="display text-lg">رفع دفعة مستندات</h2>
          <p className="muted mt-1 text-sm">تقدر تختار أكتر من ملف مرة واحدة. اسم المستند بيتاخد من اسم الملف، وتقدر تربطهم بقضية.</p>
        </div>
        <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)]">{arNum(files.length)} ملف مختار</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="label">القضية (اختياري)</span>
          <select className="input" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
            <option value="">بدون قضية — أرشيف عام</option>
            {cases.map((c) => (
              <option key={c.id} value={c.id}>
                {c.caseNumber}/{c.caseYear}
                {c.clientName ? ` — ${c.clientName}` : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="block">
          <span className="label">الملفات</span>
          {/* A label styled as a button looks pressable but is not focusable: the
              office could not reach it from a keyboard. This is a real button. */}
          <button type="button" className="btn-ghost w-full justify-center" onClick={() => fileRef.current?.click()}>
            اختار ملفات ({DOC_ALLOWED_LABEL})
          </button>
          {/* الكاميرا: input منفصل بـcapture، بيفتح كاميرا الموبايل على طول. */}
          <button type="button" className="btn-ghost mt-2 w-full justify-center" onClick={() => camRef.current?.click()}>
            التقط صورة بالكاميرا
          </button>
          <input
            ref={fileRef}
            id="batch-files"
            type="file"
            multiple
            accept={DOC_ACCEPT_ATTR}
            className="hidden"
            onChange={(e) => {
              add(e.target.files);
              e.currentTarget.value = '';
            }}
          />
          <input
            ref={camRef}
            id="batch-camera"
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              add(e.target.files);
              e.currentTarget.value = '';
            }}
          />
        </div>
      </div>

      {/* السحب والإفلات: نفس المسار اللي بياخده اختيار الملفات (add). */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          add(e.dataTransfer?.files ?? null);
        }}
        onClick={() => fileRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click();
        }}
        className={`cursor-pointer rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm transition ${
          dragging
            ? 'border-[var(--accent)] bg-[var(--surface-2)] text-[var(--text)]'
            : 'border-[var(--border)] text-[var(--text-muted)]'
        }`}
      >
        {dragging ? 'سيب الملفات هنا' : 'اسحب الملفات وأفلتها هنا، أو دوس تختار من جهازك'}
      </div>

      {files.length > 0 ? (
        <ul className="space-y-1">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center justify-between gap-3 rounded border border-[var(--border)] px-3 py-2 text-sm">
              <span className="truncate">
                {f.name} <span className="text-xs text-[var(--text-subtle)]">· {size(f.size)}</span>
              </span>
              <button
                type="button"
                className="text-xs text-[var(--text-muted)] hover:text-danger"
                onClick={() => setFiles(files.filter((x) => !(x.name === f.name && x.size === f.size)))}
              >
                شيل
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {err ? <div className="text-sm text-danger">{err}</div> : null}

      <div className="flex items-center gap-3">
        <button type="button" className="btn" disabled={busy || files.length === 0} onClick={upload}>
          {busy ? 'بترفع…' : files.length > 1 ? `ارفع ${arNum(files.length)} ملف` : 'ارفع الملف'}
        </button>
        {files.length > 0 && !busy ? (
          <button type="button" className="text-xs text-[var(--text-muted)]" onClick={() => setFiles([])}>
            إلغاء الاختيار
          </button>
        ) : null}
      </div>
    </div>
  );
}

function DocumentsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const q = sp.get('q') ?? '';
  // الأرشيف مخفي افتراضيًا على الخادم؛ المفتاح ده هو اللي بيطلبه.
  const showArchived = sp.get('includeArchived') === '1';
  const [qInput, setQInput] = useState(q);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [versionsFor, setVersionsFor] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<Doc | null>(null);
  const [tagDraft, setTagDraft] = useState('');
  const [savingTags, setSavingTags] = useState(false);

  useEffect(() => setQInput(q), [q]);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: Doc[]; storage?: string }>(showArchived ? '/documents?includeArchived=1' : '/documents');
      setDocs(res.items ?? []);
    } catch (e) {
      setError(errorText(e));
    }
  }, [showArchived]);

  useEffect(() => {
    load();
  }, [load]);

  // Soft delete on the server (permission document:delete). Two taps, because a
  // document in a law office is evidence and a wrong delete is not visible later.
  async function remove(doc: Doc) {
    setBusyId(doc.id);
    setError(null);
    setOk(null);
    try {
      await api(`/documents/${doc.id}`, { method: 'DELETE' });
      setOk(`تم حذف «${doc.title}» من الأرشيف.`);
      setConfirmId(null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyId(null);
    }
  }

  const rows = useMemo(() => {
    const list = docs ?? [];
    const needle = q.trim();
    if (!needle) return list;
    return list.filter((doc) => [doc.title, doc.fileName, doc.caseNumber, doc.uploadedByName].filter(Boolean).some((v) => String(v).includes(needle)));
  }, [docs, q]);

  // كل الأفعال في مكان واحد، عشان الكارت والجدول يعرضوا نفس الحاجات.
  const actions = (doc: Doc) => (
    <>
      <button
        type="button"
        className="text-xs font-semibold text-[var(--accent-ink)] hover:underline"
        onClick={() => {
          setPreviewDoc(doc);
          setTagDraft((doc.tags ?? []).join('، '));
        }}
      >
        معاينة
      </button>
      <DownloadButton documentId={doc.id} fileName={doc.fileName} />
      <ShareLinkButton documentId={doc.id} />
      <button type="button" className="text-xs text-[var(--text-muted)] hover:text-[var(--text)]" onClick={() => setVersionsFor(versionsFor === doc.id ? null : doc.id)}>
        {versionsFor === doc.id ? 'إغلاق' : 'الإصدارات'}
      </button>
      <Link
        href={`/documents/sign/?id=${doc.id}&name=${encodeURIComponent(doc.fileName)}`}
        className="text-xs font-semibold text-[var(--accent-ink)] hover:underline"
      >
        توقيع
      </Link>
      {confirmId === doc.id ? (
        <>
          <button type="button" className="text-xs font-semibold text-[var(--danger)] disabled:opacity-50" disabled={busyId === doc.id} onClick={() => remove(doc)}>
            {busyId === doc.id ? '…' : 'تأكيد الحذف'}
          </button>
          <button type="button" className="text-xs text-[var(--text-muted)]" onClick={() => setConfirmId(null)}>
            إلغاء
          </button>
        </>
      ) : (
        <button type="button" className="text-xs text-[var(--text-muted)] hover:text-[var(--danger)]" onClick={() => setConfirmId(doc.id)}>
          حذف
        </button>
      )}
    </>
  );

  const cols: Col<Doc>[] = [
    {
      id: 'title',
      label: 'المستند',
      sort: (doc) => doc.title,
      render: (doc) => (
        <>
          <div className="font-semibold">{doc.title}</div>
          <div className="text-xs text-[var(--text-subtle)]">{doc.fileName}{doc.version > 1 ? ` · إصدار ${doc.version}` : ''}</div>
          {doc.tags && doc.tags.length > 0 ? (
            <div className="mt-1 flex flex-wrap gap-1">
              {doc.tags.map((tg) => (
                <span key={tg} className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10.5px] text-[var(--text-muted)]">{tg}</span>
              ))}
            </div>
          ) : null}
        </>
      ),
    },
    {
      id: 'case',
      label: 'القضية',
      nowrap: true,
      sort: (doc) => doc.caseNumber ?? null,
      render: (doc) =>
        doc.caseId && doc.caseNumber ? (
          <Link href={`/cases/view?id=${doc.caseId}`} className="text-[var(--text)] hover:text-gold">{doc.caseNumber}</Link>
        ) : ('—'),
    },
    { id: 'size', label: 'الحجم', nowrap: true, sort: (doc) => doc.byteSize ?? null, render: (doc) => <span className="text-xs">{size(doc.byteSize)}</span> },
    { id: 'by', label: 'رفعه', sort: (doc) => doc.uploadedByName ?? null, render: (doc) => <span className="text-xs">{doc.uploadedByName ?? '—'}</span> },
    {
      id: 'date',
      label: 'التاريخ',
      nowrap: true,
      sort: (doc) => (doc.uploadedAt ? new Date(doc.uploadedAt).getTime() : null),
      render: (doc) => <span className="text-xs">{d(doc.uploadedAt)}</span>,
    },
    { id: 'vis', label: 'الظهور للموكل', nowrap: true, sort: (doc) => (doc.visibleToClient ? 1 : 0), render: (doc) => <span className="text-xs">{doc.visibleToClient ? 'ظاهر ✓' : 'داخلي'}</span> },
    {
      id: 'actions',
      label: '',
      nowrap: true,
      render: (doc) => (
        <>
          <div className="flex items-center gap-2">{actions(doc)}</div>
          {versionsFor === doc.id ? <DocumentVersions documentId={doc.id} currentVersion={doc.version} onDone={load} /> : null}
        </>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <header>
        <div className="kicker">المستندات</div>
        <h1 className="display mt-2 text-[28px] sm:text-[34px]">أرشيف المكتب</h1>
        <p className="muted mt-1">كل مستند مربوط بقضية، والتحميل بيمر على الخادم بعد التحقق من الصلاحية.</p>
        <Link className="mt-2 inline-block text-xs font-semibold text-[var(--accent-ink)] hover:underline" href="/documents/bin">
          سلة محذوفات المستندات ←
        </Link>
      </header>

      <Flash ok={ok} error={error} />

      <BatchUpload
        onDone={async (msg) => {
          setError(null);
          setOk(msg);
          await load();
        }}
      />

      <form
        className="card card-pad"
        onSubmit={(e) => {
          e.preventDefault();
          const v = qInput.trim();
          const qs = new URLSearchParams();
          if (v) qs.set('q', v);
          if (showArchived) qs.set('includeArchived', '1');
          router.push(qs.toString() ? `/documents?${qs}` : '/documents');
        }}
      >
        <label className="block text-xs font-semibold text-[var(--text-muted)]">
          بحث
          <div className="mt-1 flex gap-2">
            <input value={qInput} onChange={(e) => setQInput(e.target.value)} className="input" placeholder="اسم المستند أو رقم القضية" />
            <button className="btn-primary" type="submit">بحث</button>
            {q ? <Link href="/documents" className="btn-ghost">مسح</Link> : null}
          </div>
        </label>
        <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)]">
          <input type="checkbox" checked={showArchived} onChange={(e) => {
            const qs = new URLSearchParams();
            if (q) qs.set('q', q);
            if (e.target.checked) qs.set('includeArchived', '1');
            router.push(qs.toString() ? `/documents?${qs}` : '/documents');
          }} />
          اعرض الأرشيف
          <span className="font-normal text-[var(--text-subtle)]">— المستندات المؤرشفة مخفية افتراضيًا.</span>
        </label>
      </form>

      {docs === null && !error ? <div className="card"><Spinner /></div> : null}
      {docs ? (
        <DataTable
          storageKey="documents"
          caption="أرشيف المستندات"
          columns={cols}
          rows={rows}
          rowKey={(doc) => doc.id}
          filters={{ q }}
          onApplyView={(f) => router.push(f.q ? `/documents?q=${encodeURIComponent(f.q)}` : '/documents')}
          emptyNode={
            q ? (
              <Empty title="مفيش مستند مطابق للبحث" hint="جرّب اسم المستند أو رقم القضية، أو امسح البحث." action={<Link href="/documents" className="btn-ghost">امسح البحث</Link>} />
            ) : (
              <Empty title="لسه مفيش مستندات" hint="ارفع أول مستند واربطه بقضية، وكل إصداراته هتظهر هنا." />
            )
          }
          bulkActions={[
            {
              label: 'تصدير المحدد',
              run: (list) =>
                downloadCsv(
                  'documents-selected.csv',
                  ['المستند', 'الملف', 'القضية', 'الحجم', 'رفعه', 'التاريخ'],
                  list.map((doc) => [doc.title, doc.fileName, doc.caseNumber, size(doc.byteSize), doc.uploadedByName, d(doc.uploadedAt)])
                ),
            },
          ]}
          renderCard={(doc) => (
            <div>
              <div className="text-[12.5px] font-semibold text-[var(--text)]">{doc.title}</div>
              <div className="mt-0.5 text-[11px] text-[var(--text-subtle)]">
                {doc.fileName}{doc.version > 1 ? ` · إصدار ${doc.version}` : ''}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-[var(--text-muted)]">
                {doc.caseId && doc.caseNumber ? (
                  <Link href={`/cases/view?id=${doc.caseId}`} className="text-[var(--accent-ink)]">{doc.caseNumber}</Link>
                ) : <span>بدون قضية</span>}
                <span>{size(doc.byteSize)}</span>
                <span>{d(doc.uploadedAt)}</span>
                <span>{doc.visibleToClient ? 'ظاهر للموكل' : 'داخلي'}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">{actions(doc)}</div>
              {versionsFor === doc.id ? <DocumentVersions documentId={doc.id} currentVersion={doc.version} onDone={load} /> : null}
            </div>
          )}
        />
      ) : null}

      <Drawer open={!!previewDoc} onClose={() => setPreviewDoc(null)} title={previewDoc ? previewDoc.title : 'معاينة'}>
        {previewDoc ? (
          <div className="space-y-4">
            <DocumentPreview
              documentId={previewDoc.id}
              fileName={previewDoc.fileName}
              mimeType={previewDoc.mimeType}
              onClose={() => setPreviewDoc(null)}
            />
            {/* الوسوم: الحقل بيتبعت في PATCH مع العنوان. لو الخادم لسه مش بيرجّع
                tags، الحقل بيفضل شغال والوسوم بتظهر أول ما توصل. */}
            <div className="card card-pad space-y-2">
              <label className="block text-xs font-semibold text-[var(--text-muted)]">
                وسوم المستند (افصل بينها بفاصلة)
                <input value={tagDraft} onChange={(e) => setTagDraft(e.target.value)} className="input mt-1" placeholder="مثال: عقد، أصل، مرفق بالجلسة" />
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={savingTags}
                  onClick={async () => {
                    setSavingTags(true);
                    setError(null);
                    try {
                      const tags = tagDraft.split(/[،,]/).map((t) => t.trim()).filter(Boolean);
                      await api(`/documents/${previewDoc.id}`, { method: 'PATCH', body: { tags } });
                      setOk('تم حفظ وسوم المستند.');
                      setPreviewDoc(null);
                      await load();
                    } catch (e) {
                      setError(errorText(e));
                    } finally {
                      setSavingTags(false);
                    }
                  }}
                >
                  {savingTags ? 'جارٍ الحفظ…' : 'حفظ الوسوم'}
                </button>
                <Link
                  href={`/documents/sign/?id=${previewDoc.id}&name=${encodeURIComponent(previewDoc.fileName)}`}
                  className="btn-ghost"
                >
                  توقيع المستند
                </Link>
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}

export default function DocumentsPage() {
  return (
    <Suspense fallback={<div className="card"><Spinner /></div>}>
      <DocumentsInner />
    </Suspense>
  );
}
