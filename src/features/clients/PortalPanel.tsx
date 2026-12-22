'use client';

// تاب «البوابة» في شاشة الموكل: إيه اللي المكتب بيشاركه، والدعوات، والمستندات.
//
// قواعد ثابتة هنا:
// * **الدعوة بتتعرض مرة واحدة.** الـAPI بيرجّع التوكن الخام في POST واحد بس،
//   و`GET invites` ما بيرجّعهوش تاني. فالشاشة بتقول ده صريح، وأول ما تتقفل
//   الرسالة التوكن بيتشال من الذاكرة — مفيش «شوفها تاني».
// * **الرابط اللي بيتنسخ فيه `#t=` مش `?t=`**: الـfragment مش بيتبعت للسيرفر ولا
//   في `Referer`، عكس الـquery.
// * **مفيش إرسال من هنا**: المكتب بينسخ الرابط ويبعته بنفسه.
// * **إلغاء الدعوة بيختفي فورًا** من القايمة، مش بعد refresh.
// * الدوال اللي بتبلع الفشل وترجّعه فراغ ممنوعة: أي فشل بيظهر برسالته وزرار إعادة المحاولة.

import { useCallback, useEffect, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { inviteLink } from '@/lib/portal-link';
import ps from '@/app/portal/portal.module.css';
import { dateYMD } from '@/features/ui/format';
import { INVITE_FORMS, counted } from '@/lib/ar';
import { num } from '@/features/ui/format';
import { Button, Card, EmptyState, LoadingRows, Notice, Pill, Toggle } from '@/features/ui/kit';

type Settings = { casesEnabled: boolean; invoicesEnabled: boolean; messagesEnabled: boolean; updatedAt?: string | null };

type Overview = {
  clientId: string;
  settings: Settings;
  counts: { documents: number; documentsVisible: number; cases: number; unreadFromClient: number; activeInvites: number };
  defaultsOff: boolean;
};

type Invite = {
  id: string;
  expiresAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
  useCount: number;
  createdAt: string;
  status: 'active' | 'used' | 'revoked' | 'expired';
};

type Doc = {
  id: string;
  title: string | null;
  fileName: string | null;
  mimeType: string | null;
  byteSize: number | null;
  uploadedAt: string | null;
  visibleToClient: boolean;
  caseNumber: string | null;
  caseYear: number | null;
};

type Created = { id: string; token: string; path: string; expiresAt: string; singleUse: boolean };

const STATUS_LABEL: Record<Invite['status'], { text: string; tone: 'ok' | 'gold' | 'muted' | 'warn' }> = {
  active: { text: 'شغالة', tone: 'ok' },
  used: { text: 'اتستخدمت', tone: 'muted' },
  revoked: { text: 'ملغية', tone: 'muted' },
  expired: { text: 'انتهت', tone: 'warn' },
};

export function PortalPanel({ clientId }: { clientId: string }) {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [busyDoc, setBusyDoc] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [thread, setThread] = useState<
    Array<{ id: string; authorType: 'CLIENT' | 'OFFICE'; body: string; createdAt: string; authorName?: string | null }>
  >([]);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, i, d, m] = await Promise.all([
        api<Overview>(`/clients/${clientId}/portal`),
        api<{ invites: Invite[] }>(`/clients/${clientId}/portal/invites`),
        api<{ documents: Doc[] }>(`/clients/${clientId}/portal/documents`),
        api<{
          messages: Array<{ id: string; authorType: 'CLIENT' | 'OFFICE'; body: string; createdAt: string; authorName?: string | null }>;
        }>(`/clients/${clientId}/portal/messages`),
      ]);
      setOverview(o);
      setInvites(Array.isArray(i.invites) ? i.invites : []);
      setDocs(Array.isArray(d.documents) ? d.documents : []);
      setThread(Array.isArray(m.messages) ? m.messages : []);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const setSetting = async (key: keyof Settings, value: boolean) => {
    if (!overview) return;
    const before = overview;
    // تفاؤلي: المفتاح بيتحرك فورًا، ولو الخادم رفض بنرجّعه ونقول السبب.
    setOverview({ ...overview, settings: { ...overview.settings, [key]: value } });
    setSavingKey(key);
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ settings: Settings }>(`/clients/${clientId}/portal`, {
        method: 'PUT',
        body: { [key]: value },
      });
      setOverview((prev) => (prev ? { ...prev, settings: res.settings } : prev));
      setNotice('اتحفظ. البوابة بتقرا القرار ده على كل طلب، فالتغيير بيسري على جلسة مفتوحة.');
    } catch (e) {
      setOverview(before);
      setError(errorText(e));
    } finally {
      setSavingKey(null);
    }
  };

  const createInvite = async () => {
    setError(null);
    setNotice(null);
    setCopied(false);
    setSavingKey('invite');
    try {
      const res = await api<Created>(`/clients/${clientId}/portal/invites`, { method: 'POST' });
      // الرد لازم يكون فيه توكن. من غيره الشاشة كانت بتعرض رابط فيه «undefined» وتقول
      // للمستخدم ابعته — رابط بيكدب. بنقول الحقيقة بدل ما نعرض رابط مش شغال.
      if (!res || typeof res.token !== 'string' || res.token.trim() === '') {
        setError('الخادم رد من غير رابط دعوة. الدعوة ممكن تكون اتسجلت — راجع القايمة تحت قبل ما تعيد المحاولة.');
        await load();
        return;
      }
      setCreated(res);
      // القايمة بتتحدّث من الرد المحلي: الدعوة الجديدة بتظهر شغالة فورًا.
      setInvites((prev) => [
        {
          id: res.id,
          expiresAt: res.expiresAt,
          revokedAt: null,
          lastUsedAt: null,
          useCount: 0,
          createdAt: new Date().toISOString(),
          status: 'active',
        },
        ...prev,
      ]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSavingKey(null);
    }
  };

  const copyLink = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(inviteLink(created.token));
      setCopied(true);
    } catch {
      setError('المتصفح رفض النسخ التلقائي. انسخ الرابط من الخانة بإيدك.');
    }
  };

  const revoke = async (invite: Invite) => {
    setError(null);
    setNotice(null);
    setSavingKey(invite.id);
    try {
      await api(`/clients/${clientId}/portal/invites/${invite.id}`, { method: 'DELETE' });
      // بتختفي من القايمة فورًا — مش بعد refresh.
      setInvites((prev) => prev.filter((x) => x.id !== invite.id));
      setNotice('الدعوة اتلغت. الرابط بقى مش شغّال من دلوقتي.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSavingKey(null);
    }
  };

  const toggleDoc = async (doc: Doc) => {
    setError(null);
    setNotice(null);
    setBusyDoc(doc.id);
    const next = !doc.visibleToClient;
    setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, visibleToClient: next } : d)));
    try {
      await api(`/clients/${clientId}/portal/documents/${doc.id}`, { method: 'PUT', body: { visible: next } });
    } catch (e) {
      setDocs((prev) => prev.map((d) => (d.id === doc.id ? { ...d, visibleToClient: doc.visibleToClient } : d)));
      setError(errorText(e));
    } finally {
      setBusyDoc(null);
    }
  };

  const sendReply = async () => {
    const body = reply.trim();
    if (!body) return;
    setSending(true);
    setError(null);
    try {
      const row = await api<{ id: string; authorType: 'OFFICE'; body: string; createdAt: string }>(`/clients/${clientId}/portal/messages`, {
        method: 'POST',
        body: { body },
      });
      setThread((prev) => [...prev, row]);
      setReply('');
    } catch (e) {
      // 409 معناها الرسائل مش مفعّلة: الرسالة كانت هتضيع، فالخادم بيرفضها.
      setError(errorText(e));
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <Card title="البوابة">
        <LoadingRows rows={3} />
      </Card>
    );
  }

  if (!overview) {
    return (
      <Card title="البوابة">
        <Notice
          tone="error"
          action={
            <Button variant="ghost" onClick={() => void load()}>
              إعادة المحاولة
            </Button>
          }
        >
          {error ?? 'تعذّر تحميل بيانات البوابة. جرّب تاني.'}
        </Notice>
      </Card>
    );
  }

  const s = overview.settings;
  const active = invites.filter((i) => i.status === 'active').length;
  const shared = docs.filter((d) => d.visibleToClient).length;

  return (
    <div className="grid gap-4">
      {error ? <Notice tone="error">{error}</Notice> : null}
      {notice ? <Notice tone="ok">{notice}</Notice> : null}

      <Card
        title="إيه اللي المكتب بيشاركه"
        aside={s.updatedAt ? <span className="text-xs text-[var(--text-subtle)]">آخر تحديث {dateYMD(s.updatedAt)}</span> : null}
      >
        <div className="grid gap-3">
          <div>
            <Toggle
              checked={s.casesEnabled}
              disabled={savingKey === 'casesEnabled'}
              onChange={(v) => void setSetting('casesEnabled', v)}
              label="القضايا وجلساتها"
            />
            <p className="muted mt-1 text-xs">القضايا اللي الموكل طرف فيها بدور «موكل» بس.</p>
          </div>
          <div>
            <Toggle
              checked={s.invoicesEnabled}
              disabled={savingKey === 'invoicesEnabled'}
              onChange={(v) => void setSetting('invoicesEnabled', v)}
              label="الفواتير والمدفوعات"
            />
            <p className="muted mt-1 text-xs">المبالغ المستحقة والمسددة على قضاياه.</p>
          </div>
          <div>
            <Toggle
              checked={s.messagesEnabled}
              disabled={savingKey === 'messagesEnabled'}
              onChange={(v) => void setSetting('messagesEnabled', v)}
              label="الرسائل"
            />
            <p className="muted mt-1 text-xs">محادثة بين المكتب والموكل.</p>
          </div>
        </div>
        <p className="muted mt-3 text-xs">
          {overview.defaultsOff && shared === 0
            ? // الشرط لازم يشمل المستندات كمان: مفاتيح القضايا/الفواتير/الرسائل مقفولة
              // وفيه مستند ظاهر = الشاشة كانت بتقول «مفيش حاجة مشتركة» وبتعرض «١ / ٢» تحتها.
              'مفيش حاجة مشتركة لحد دلوقتي — الموكل لما يفتح البوابة هيلاقي شرح إن المكتب لسه ما شاركش حاجة.'
            : 'الإعدادات دي بتتقرا من الخادم على كل طلب، فإيقافها بيسري حتى على جلسة مفتوحة عند الموكل.'}
        </p>
      </Card>

      <Card
        title="دعوات الدخول"
        aside={<Pill tone={active ? 'ok' : 'muted'}>{active ? counted(active, INVITE_FORMS) : 'مفيش دعوة شغالة'}</Pill>}
      >
        {created ? (
          <Card title="الرابط — هيظهر مرة واحدة بس">
            <p className="muted mb-2 text-sm">
              انسخ الرابط ده دلوقتي وابعته للموكل. <strong>مش هتقدر تشوفه تاني</strong> — لو ضاع، اعمل دعوة جديدة.
            </p>
            <div
              className="mb-2 break-all rounded-xl border border-[color-mix(in_srgb,var(--brand-gold)_45%,transparent)] bg-[var(--surface-sunken)] px-3 py-2 text-[12.5px]"
              dir="ltr"
            >
              {inviteLink(created.token)}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => void copyLink()}>{copied ? 'اتنسخ ✓' : 'انسخ الرابط'}</Button>
              <Button variant="ghost" onClick={() => setCreated(null)}>
                تم، شيله من الشاشة
              </Button>
              <span className="text-xs text-[var(--text-subtle)]">صالح لحد {dateYMD(created.expiresAt)} · استعمال واحد</span>
            </div>
          </Card>
        ) : null}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button busy={savingKey === 'invite'} onClick={() => void createInvite()}>
            توليد رابط دعوة
          </Button>
          <span className="text-xs text-[var(--text-subtle)]">الرابط صالح ٧ أيام، وبيشتغل مرة واحدة.</span>
        </div>

        {invites.length === 0 ? (
          <EmptyState title="مفيش دعوات لسه" body="من غير دعوة الموكل مش قادر يدخل البوابة. ولّد رابط وابعتهوله بنفسك." />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>اتعملت</th>
                  <th>تنتهي</th>
                  <th>الحالة</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {invites.map((i) => (
                  <tr key={i.id}>
                    <td className="whitespace-nowrap text-xs">{dateYMD(i.createdAt)}</td>
                    <td className="whitespace-nowrap text-xs">{dateYMD(i.expiresAt)}</td>
                    <td>
                      <Pill tone={STATUS_LABEL[i.status].tone}>{STATUS_LABEL[i.status].text}</Pill>
                    </td>
                    <td>
                      {i.status === 'active' ? (
                        <Button variant="ghost" busy={savingKey === i.id} onClick={() => void revoke(i)}>
                          إلغاء
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="رسائل الموكل"
        aside={<Pill tone={thread.length ? 'gold' : 'muted'}>{thread.length ? `${num(thread.length)} رسالة` : 'مفيش رسائل'}</Pill>}
      >
        {thread.length === 0 ? (
          <EmptyState
            title="مفيش رسائل"
            body={
              s.messagesEnabled
                ? 'الموكل ما بعتش حاجة لسه. أي رسالة يبعتها من بوابته بتظهر هنا.'
                : 'الرسائل مقفولة للموكل ده — لو بعتله رسالة وهو مش شايفها هتضيع. فعّل «الرسائل» فوق الأول.'
            }
          />
        ) : (
          <div className={ps.thread}>
            {thread.map((m) => (
              <div key={m.id} className={m.authorType === 'CLIENT' ? ps.bubbleOffice : ps.bubbleMe}>
                <div className={ps.bubbleHead}>{m.authorType === 'CLIENT' ? 'الموكل' : (m.authorName ?? 'المكتب')}</div>
                <div className={ps.bubbleBody}>{m.body}</div>
                <div className={ps.bubbleTime}>{dateYMD(m.createdAt)}</div>
              </div>
            ))}
          </div>
        )}
        <div className="mt-3">
          <textarea
            className={ps.composer}
            rows={2}
            maxLength={4000}
            value={reply}
            placeholder={s.messagesEnabled ? 'اكتب رد للموكل…' : 'الرسائل مقفولة — فعّلها من فوق'}
            onChange={(e) => setReply(e.target.value)}
          />
          <div className={ps.composerRow}>
            <Button busy={sending} disabled={!s.messagesEnabled || !reply.trim()} onClick={() => void sendReply()}>
              إرسال
            </Button>
            <span className="text-xs text-[var(--text-subtle)]">{reply.trim().length} من ٤٠٠٠ حرف</span>
          </div>
        </div>
      </Card>

      <Card
        title="المستندات اللي الموكل بيشوفها"
        aside={<Pill tone={shared ? 'gold' : 'muted'}>{`${num(shared)} / ${num(docs.length)}`}</Pill>}
      >
        {docs.length === 0 ? (
          <EmptyState title="مفيش مستندات على الموكل" body="مستندات القضايا اللي هو طرف فيها بتظهر هنا، وكل واحد بيتقرر لوحده." />
        ) : (
          <div className="grid gap-2">
            {docs.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{d.title ?? d.fileName ?? 'مستند'}</div>
                  <div className="text-[11px] text-[var(--text-subtle)]">
                    {[d.caseNumber ? `قضية ${d.caseNumber}/${d.caseYear}` : null, d.uploadedAt ? dateYMD(d.uploadedAt) : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <Toggle checked={d.visibleToClient} disabled={busyDoc === d.id} onChange={() => void toggleDoc(d)} label="متاح للموكل" />
              </div>
            ))}
          </div>
        )}
        <p className="muted mt-3 text-xs">المستند مش بيبقى ظاهر لأن القضية ظاهرة: كل مستند قرار لوحده.</p>
      </Card>
    </div>
  );
}
