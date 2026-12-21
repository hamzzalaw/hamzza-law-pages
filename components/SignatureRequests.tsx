'use client';

// طلبات التوقيع على المستند: مين طلب، ومين المفروض يوقّع، وحالة الطلب.
// الخادم بيملك الحقيقة كلها (الحالة والليبل والتواريخ)؛ الشاشة بتعرضها وتعمل الطلب والإلغاء.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { BASE_PATH } from '@/lib/base';

type Request = {
  id: string;
  signerName: string;
  signerEmail?: string | null;
  status: string;
  statusLabel?: string | null;
  note?: string | null;
  expiresAt?: string | null;
  requestedByName?: string | null;
};

type Person = { id: string; name: string };

export function SignatureRequests({ documentId }: { documentId: string }) {
  const [items, setItems] = useState<Request[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [signer, setSigner] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ code: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: Request[] }>(`/documents/${documentId}/signature-requests`);
      setItems(res.items ?? []);
      setError(null);
    } catch (e) {
      setItems([]);
      setError(errorText(e));
    }
  }, [documentId]);

  const [peopleErr, setPeopleErr] = useState<string | null>(null);

  useEffect(() => {
    void load();
    api<Array<{ id: string; fullNameAr?: string; name?: string; isActive?: boolean }>>('/users?limit=200')
      .then((list) => setPeople((Array.isArray(list) ? list : []).filter((u) => u.isActive !== false).map((u) => ({ id: u.id, name: u.fullNameAr ?? u.name ?? '' }))))
      .catch(() => {
        // القايمة الفاضية كانت بتتقري «مفيش مستخدمين في المكتب». المستخدم يقدر
        // يبعت بالبريد برضه، فبنقول الفشل بدل ما نمنع.
        setPeople([]);
        setPeopleErr('تعذّر تحميل قايمة المستخدمين — تقدر تبعت الطلب بالبريد، أو اقفل وجرّب تاني عشان تختار من القايمة.');
      });
  }, [load]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const body = signer
        ? { signerUserId: signer, note: note.trim() || undefined }
        : { signerEmail: email.trim(), signerName: email.trim(), note: note.trim() || undefined };
      const res = await api<{ token?: string; code?: string }>(`/documents/${documentId}/signature-requests`, { method: 'POST', body });
      setSigner('');
      setEmail('');
      setNote('');
      setIssued(res?.code && res?.token ? { code: res.code, token: res.token } : null);
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id: string) {
    setBusy(true);
    try {
      await api(`/signature-requests/${id}/cancel`, { method: 'POST' });
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card card-pad mt-5">
      <h2 className="h-title">طلبات التوقيع</h2>
      <p className="muted mt-1 text-xs">
        الطلب بيحدد مين المفروض يوقّع. اللي في المكتب بيوقّع من صفحته، واللي برّه بيتوقّع من رابط بيتبعتله.
      </p>

      {error ? <p className="mt-2 text-sm text-danger" role="alert">{error}</p> : null}

      {peopleErr ? <p className="mt-2 rounded-md border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2 py-1 text-xs text-[var(--warning-ink)]">{peopleErr}</p> : null}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div>
          <label className="block text-xs font-semibold" htmlFor="signer">اللي هيوقّع</label>
          <select id="signer" className="input mt-1" value={signer} onChange={(e) => setSigner(e.target.value)}>
            <option value="">— حد برّه المكتب (بالإيميل) —</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        {!signer ? (
          <div>
            <label className="block text-xs font-semibold" htmlFor="signer-email">إيميله</label>
            <input id="signer-email" className="input mt-1" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
          </div>
        ) : null}
        <div className="grow">
          <label className="block text-xs font-semibold" htmlFor="signer-note">ملاحظة (اختياري)</label>
          <input id="signer-note" className="input mt-1 w-full" value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: وقّع النسخة النهائية" />
        </div>
        <button type="button" className="btn btn-gold" disabled={busy || (!signer && !email.trim())} onClick={create}>
          {busy ? 'بيتبعت…' : 'اطلب توقيع'}
        </button>
      </div>

      {issued ? (
        <div className="mt-3 rounded-lg border border-[var(--border)] px-3 py-2 text-sm">
          <p className="font-semibold">كود التحقق — بيتعرض مرة واحدة بس</p>
          <p className="display mt-1 text-[26px] tracking-[0.3em]" dir="ltr">{issued.code}</p>
          <p className="mt-1 text-xs">
            ابعته للموقّع بنفسك، وفي رسالة منفصلة عن لينك التوقيع. الكود صالح ٧ أيام وبيتحرق بعد أول توقيع ناجح،
            و٥ محاولات غلط بتقفل الطلب.
          </p>
          <p className="mt-2 text-xs font-semibold">لينك التوقيع (بيتعرض مرة واحدة برضه):</p>
          {/* التوكن لوحده مش لينك: الموظف مش هيعرف يبنيه، ولو بناه غلط الموقّع
              هيفتح صفحة خطأ. اللينك الكامل + زرار نسخ. */}
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <code className="block break-all text-xs" dir="ltr">
              {signUrl(issued.token)}
            </code>
            <button
              type="button"
              className="btn-ghost text-xs"
              onClick={async () => {
                await copySignLink(issued.token);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? 'اتنسخ' : 'انسخ اللينك'}
            </button>
          </div>
        </div>
      ) : null}

      {items === null ? (
        <p className="muted mt-3 text-sm">بيتحمّل…</p>
      ) : items.length === 0 ? (
        <p className="muted mt-3 text-sm">مفيش طلبات توقيع على المستند ده.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {items.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm">
              <span>
                <strong>{r.signerName}</strong>
                {r.signerEmail ? ` · ${r.signerEmail}` : ''}
                <span className="muted"> · {r.statusLabel ?? r.status}</span>
                {r.requestedByName ? <span className="muted"> · طلبه {r.requestedByName}</span> : null}
              </span>
              {r.status === 'PENDING' ? (
                <button type="button" className="btn-ghost" disabled={busy} onClick={() => cancel(r.id)}>
                  إلغاء الطلب
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// اللينك الكامل للموقّع: نفس المسار اللي بيشتغل على GitHub Pages تحت البادئة.
function signUrl(token: string): string {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return `${origin}${BASE_PATH}/sign/?token=${encodeURIComponent(token)}`;
}

async function copySignLink(token: string) {
  await navigator.clipboard.writeText(signUrl(token));
}
