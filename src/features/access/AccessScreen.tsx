'use client';

import { useCallback, useMemo, useState } from 'react';
import { api, errorText } from '@/lib/api';
import { AdminNav } from '@/features/ui/admin-nav';
import {
  Card,
  EmptyState,
  ConfirmSheet,
  Field,
  LoadingRows,
  Menu,
  Notice,
  PageHeader,
  Pill,
  StatCard,
  Toggle,
  styles as s,
} from '@/features/ui/kit';
import { dateTime, num, relative } from '@/features/ui/format';
import { listOf, useResource } from '@/features/ui/use-resource';
import { HOUR_FORMS, MINUTE_FORMS, SESSION_FORMS, counted } from '@/lib/ar';

type Access = {
  // رمز المكتب اللي الموظف بيكتبه في شاشة الدخول. الخادم بيرجّعه في
  // `GET /api/settings/access` باسم `code`، وكان الشاشة بتتجاهله تمامًا —
  // فمحدش في المكتب كان يقدر يشوفه غير من صفحة الدخول.
  code?: string | null;
  loginUsername?: boolean;
  loginEmail?: boolean;
  loginPhoneOtp?: boolean;
  allowSelfRegistration?: boolean;
  forcePasswordChange?: boolean;
  requireTwoFactorForAdmin?: boolean;
  requireTwoFactorAll?: boolean;
  poaExpiryWarningDays?: number;
  sessionIdleMinutes?: number;
  openAccess?: boolean;
  openAccessRole?: string | null;
};

type Session = {
  id: string;
  device?: string | null;
  ip?: string | null;
  createdAt?: string | null;
  lastSeenAt?: string | null;
  expiresAt?: string | null;
  trusted?: boolean;
  current?: boolean;
  user?: string | null;
  username?: string | null;
};

const ROLES: Record<string, string> = { ADMIN: 'مدير المكتب', LAWYER: 'محامي', SECRETARY: 'موظف إداري', ACCOUNTANT: 'محاسب' };

const IDLE_PRESETS = [
  { value: 30, label: '30 دقيقة' },
  { value: 60, label: 'ساعة' },
  { value: 120, label: 'ساعتين' },
  { value: 240, label: '4 ساعات' },
  { value: 43200, label: '30 يوم' },
];

// A refusal that names the phrase it wants ("اكتب «...»") is the source of truth for that
// phrase; the screen keeps working when the wording changes server-side.
function quotedPhrase(text: string): string | null {
  const m = text.match(/[«"“'`]([^»"”'`]{4,60})[»"”'`]/);
  return m ? m[1].trim() : null;
}

export function AccessScreen() {
  const loadAccess = useCallback(async () => {
    const res = await api<Access>('/settings/access');
    return (res ?? {}) as Access;
  }, []);
  const loadSessions = useCallback(async () => {
    const res = await api<unknown>('/auth/security/sessions');
    return listOf<Session>(res);
  }, []);

  const access = useResource(loadAccess, []);
  const sessions = useResource(loadSessions, []);

  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [idleDraft, setIdleDraft] = useState<string>('');
  const [poaDraft, setPoaDraft] = useState<string>('');
  const [openSheet, setOpenSheet] = useState(false);
  const [openRole, setOpenRole] = useState('ADMIN');
  const [logoutSheet, setLogoutSheet] = useState(false);
  // The phrase that opens the door lives on the server. This is the wording it asks for today;
  // if it ever answers "type X instead", X replaces it and the sheet follows the server.
  const [openPhrase, setOpenPhrase] = useState('أتحمل مسؤولية فتح الوصول');

  const data = access.data ?? {};
  const rows = sessions.data ?? [];

  const save = useCallback(
    async (patch: Record<string, unknown>, message: string, key: string) => {
      setSaving(key);
      setError(null);
      setOk(null);
      try {
        await api('/settings/access', { method: 'PATCH', body: patch });
        setOk(message);
        await access.reload();
      } catch (e) {
        const text = errorText(e);
        setError(text);
        const named = quotedPhrase(text);
        if (named) setOpenPhrase(named);
      } finally {
        setSaving(null);
      }
    },
    [access],
  );

  const toggle = (key: keyof Access, label: string) =>
    save({ [key]: !data[key] }, `${label}: ${data[key] ? 'اتقفل' : 'اتفتح'}.`, String(key));

  const activeSessions = useMemo(() => rows.filter((r) => !(r as { revokedAt?: string }).revokedAt).length, [rows]);

  async function endOthers() {
    setSaving('logout');
    setError(null);
    try {
      const res = await api<{ revoked?: number }>('/auth/security/logout-others', { method: 'POST', body: {} });
      setLogoutSheet(false);
      setOk(`اتقفلت ${counted(res?.revoked ?? 0, SESSION_FORMS)} تانية. الجلسة اللي انت فيها شغالة زي ما هي.`);
      await sessions.reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className={s.page}>
      <PageHeader
        kicker="الإدارة"
        title="إعدادات الوصول"
        subtitle="مين يقدر يدخل، وإزاي، وقد إيه الجلسة تفضل مفتوحة. كل مفتاح بيتحفظ على الخادم فورًا."
      />
      <AdminNav />

      {access.error ? (
        <Notice
          tone="error"
          action={
            <button type="button" className={s.btnGhost} onClick={() => access.reload()}>
              إعادة المحاولة
            </button>
          }
        >
          {access.error}
        </Notice>
      ) : null}
      {access.data?.code ? <OfficeCode code={access.data.code} /> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {ok ? <Notice tone="ok">{ok}</Notice> : null}

      {data.openAccess ? (
        <Notice
          tone="error"
          action={
            <button type="button" className={s.btnGhost} onClick={() => setOpenSheet(true)}>
              أوقفه حالًا
            </button>
          }
        >
          <strong>الباب المفتوح شغّال</strong> — أي حد يفتح لينك المكتب بيدخل من غير باسورد بدور «
          {ROLES[data.openAccessRole ?? 'ADMIN'] ?? data.openAccessRole}». اقفله أول ما تخلص.
        </Notice>
      ) : null}

      {/* في حالة الخطأ مفيش قيم خالص: الأرقام والمفاتيح هنا افتراضية، والمستخدم
          ممكن يقراها كإعداد المكتب الحالي. الشريط الأحمر لوحده. */}
      <div className={s.statGrid} style={access.error ? { display: 'none' } : undefined}>
        <StatCard label="جلسات مفتوحة" value={sessions.loading ? '…' : num(activeSessions)} hint="لكل حسابات المكتب" tone="navy" icon="▤" />
        <StatCard
          label="مهلة الخمول"
          value={sessions.loading ? '…' : idleLabel(data.sessionIdleMinutes)}
          hint="بعدها الجلسة بتتقفل لوحدها"
          tone="gold"
          icon="◔"
        />
        <StatCard
          label="التحقق بخطوتين"
          value={
            // لو الخادم مبعش الحقل، «اختياري» ادعاء. مفيش قيمة معناها «مش متاح».
            data.requireTwoFactorAll === undefined && data.requireTwoFactorForAdmin === undefined
              ? '—'
              : data.requireTwoFactorAll
                ? 'للجميع'
                : data.requireTwoFactorForAdmin
                  ? 'للمدراء'
                  : 'اختياري'
          }
          hint={data.requireTwoFactorAll ? 'مطلوب من كل مستخدم' : 'بيتحدد من هنا'}
          tone={data.requireTwoFactorAll || data.requireTwoFactorForAdmin ? 'ok' : 'muted'}
          icon="✓"
        />
        <StatCard
          label="الباب المفتوح"
          value={data.openAccess === undefined ? '—' : data.openAccess ? 'شغّال' : 'مقفول'}
          hint={
            data.openAccess === undefined
              ? 'مش متاح لحد ما البيانات تتحمّل'
              : data.openAccess
                ? `بدور ${ROLES[data.openAccessRole ?? 'ADMIN'] ?? data.openAccessRole}`
                : 'الدخول بالباسورد بس'
          }
          tone={data.openAccess ? 'red' : 'ok'}
          icon="⌂"
        />
      </div>

      <div
        style={{
          display: access.error ? 'none' : 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        }}
      >
        <Card title="طرق الدخول">
          {access.loading ? (
            <LoadingRows rows={2} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <SettingRow
                label="اسم المستخدم"
                hint="كل مستخدم بيدخل باسمه المختصر"
                checked={!!data.loginUsername}
                onChange={() => toggle('loginUsername', 'الدخول باسم المستخدم')}
                busy={saving === 'loginUsername'}
              />
              <SettingRow
                label="البريد الإلكتروني"
                hint="الدخول ببريد المكتب"
                checked={!!data.loginEmail}
                onChange={() => toggle('loginEmail', 'الدخول بالبريد')}
                busy={saving === 'loginEmail'}
              />
              <SettingRow
                label="كود على الموبايل"
                hint="كود يتبعت لكل محاولة دخول"
                checked={!!data.loginPhoneOtp}
                onChange={() => toggle('loginPhoneOtp', 'الدخول بكود الموبايل')}
                busy={saving === 'loginPhoneOtp'}
              />
            </div>
          )}
        </Card>

        <Card title="سياسة الحساب">
          {access.loading ? (
            <LoadingRows rows={2} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <SettingRow
                label="تغيير الباسورد أول دخول"
                hint="أي حساب جديد لازم يغيّر الباسورد المؤقت"
                checked={!!data.forcePasswordChange}
                onChange={() => toggle('forcePasswordChange', 'تغيير الباسورد أول دخول')}
                busy={saving === 'forcePasswordChange'}
              />
              <SettingRow
                label="التسجيل الذاتي"
                hint="لو مقفول، المدير بس هو اللي يضيف الحسابات"
                checked={!!data.allowSelfRegistration}
                onChange={() => toggle('allowSelfRegistration', 'التسجيل الذاتي')}
                busy={saving === 'allowSelfRegistration'}
              />
            </div>
          )}
        </Card>

        <Card title="التحقق بخطوتين">
          {access.loading ? (
            <LoadingRows rows={2} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <SettingRow
                label="مطلوب للمدراء"
                hint="مدير المكتب مش بيدخل من غير كود"
                checked={!!data.requireTwoFactorForAdmin}
                onChange={() => toggle('requireTwoFactorForAdmin', 'التحقق للمدراء')}
                busy={saving === 'requireTwoFactorForAdmin'}
              />
              <SettingRow
                label="مطلوب للجميع"
                hint="كل مستخدم في المكتب"
                checked={!!data.requireTwoFactorAll}
                onChange={() => toggle('requireTwoFactorAll', 'التحقق للجميع')}
                busy={saving === 'requireTwoFactorAll'}
              />
            </div>
          )}
        </Card>

        <Card title="مهلة الخمول">
          {access.loading ? (
            <LoadingRows rows={2} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.7 }}>
                لو المستخدم ساب الجهاز من غير استخدام، الجلسة بتتقفل بعد المدة دي. الحالي: {idleLabel(data.sessionIdleMinutes)}.
              </p>
              <div className={s.chips} role="group" aria-label="مهلة الخمول">
                {IDLE_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    className={data.sessionIdleMinutes === p.value ? s.chipOn : s.chip}
                    aria-pressed={data.sessionIdleMinutes === p.value}
                    disabled={saving === 'idle'}
                    onClick={() => save({ sessionIdleMinutes: p.value }, `مهلة الخمول بقت ${p.label}.`, 'idle')}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className={s.row} style={{ alignItems: 'flex-end' }}>
                <Field label="مدة مخصصة (بالدقايق)" id="idle-custom" hint="من 5 لـ240، أو 43200 لـ30 يوم">
                  <input
                    id="idle-custom"
                    className={s.input}
                    type="number"
                    min={5}
                    dir="ltr"
                    value={idleDraft}
                    onChange={(e) => setIdleDraft(e.target.value)}
                    placeholder="مثال: 120"
                  />
                </Field>
                <button
                  type="button"
                  className={s.btnGhost}
                  disabled={saving === 'idle' || !idleDraft}
                  onClick={() => save({ sessionIdleMinutes: Number(idleDraft) }, 'اتحفظت المهلة المخصصة.', 'idle')}
                >
                  تطبيق
                </button>
              </div>
            </div>
          )}
        </Card>

        <Card title="تنبيه انتهاء التوكيل">
          {access.loading ? (
            <LoadingRows rows={1} />
          ) : (
            <div className={s.row} style={{ alignItems: 'flex-end' }}>
              <Field label="التنبيه قبل الانتهاء بـ (يوم)" id="poa-days">
                <input
                  id="poa-days"
                  className={s.input}
                  type="number"
                  min={1}
                  dir="ltr"
                  value={poaDraft}
                  onChange={(e) => setPoaDraft(e.target.value)}
                  placeholder="مثال: 30"
                />
              </Field>
              <button
                type="button"
                className={s.btnGhost}
                disabled={saving === 'poa' || !poaDraft}
                onClick={() => save({ poaExpiryWarningDays: Number(poaDraft) }, 'اتحفظ عدد أيام التنبيه.', 'poa')}
              >
                حفظ
              </button>
            </div>
          )}
        </Card>

        <Card
          title="الباب المفتوح"
          aside={
            <Pill tone={data.openAccess === undefined ? 'muted' : data.openAccess ? 'red' : 'ok'} dot>
              {data.openAccess === undefined ? 'مش متاح' : data.openAccess ? 'شغّال' : 'مقفول'}
            </Pill>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.7 }}>
              الباب المفتوح بيدخل أي حد عنده لينك المكتب من غير باسورد، بدور محدد. للعرض السريع بس، وبيتقفل بكلمة تأكيد.
            </p>
            <div className={s.row}>
              <button type="button" className={data.openAccess ? s.btnGhost : s.btnGold} onClick={() => setOpenSheet(true)}>
                {data.openAccess ? 'تعديل أو قفل الباب' : 'فتح الباب'}
              </button>
            </div>
            {data.openAccess ? (
              <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                الدور الحالي: {ROLES[data.openAccessRole ?? 'ADMIN'] ?? data.openAccessRole}. أي جلسة بتبقى بنفس الدور.
              </span>
            ) : null}
          </div>
        </Card>
      </div>

      <div style={access.error ? { display: 'none' } : undefined}>
        <Card
          title="الجلسات المفتوحة"
          aside={
            <div className={s.row} style={{ gap: 8 }}>
              <button type="button" className={s.btnQuiet} onClick={() => sessions.reload()} disabled={sessions.loading}>
                تحديث
              </button>
              <Menu
                label="خيارات الجلسات"
                actions={[{ key: 'logout', label: 'إنهاء كل الجلسات التانية', danger: true, onSelect: () => setLogoutSheet(true) }]}
              />
            </div>
          }
          bodyless
        >
          {sessions.loading ? (
            <LoadingRows rows={3} />
          ) : sessions.error ? (
            <div style={{ padding: 18 }}>
              <Notice tone="error">{sessions.error}</Notice>
            </div>
          ) : rows.length === 0 ? (
            <div style={{ padding: 18 }}>
              <EmptyState title="مفيش جلسات مسجلة" body="الجلسات بتظهر هنا أول ما حد يدخل من جهاز." icon="⌘" />
            </div>
          ) : (
            <div className={s.tableWrap}>
              <table className={`${s.table} ${s.cardsOnPhone}`}>
                <thead>
                  <tr>
                    <th>الجهاز</th>
                    <th>المستخدم</th>
                    <th>آخر نشاط</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 25).map((r) => (
                    <tr key={r.id}>
                      <td data-label="الجهاز">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <span style={{ fontWeight: 600 }}>{r.device ?? 'جهاز غير معروف'}</span>
                          {r.ip ? (
                            <span dir="ltr" className={s.mono} style={{ fontSize: 11, color: 'var(--muted)' }}>
                              {r.ip}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td data-label="المستخدم">{r.user ?? r.username ?? '—'}</td>
                      <td data-label="آخر نشاط" className={s.num}>
                        {r.lastSeenAt ? relative(r.lastSeenAt) : r.createdAt ? dateTime(r.createdAt) : '—'}
                      </td>
                      <td data-label="الحالة">
                        <div className={s.row} style={{ gap: 6 }}>
                          {r.current ? (
                            <Pill tone="ok" dot>
                              الجلسة الحالية
                            </Pill>
                          ) : (
                            <Pill tone="muted">مفتوحة</Pill>
                          )}
                          {r.trusted ? <Pill tone="gold">جهاز موثوق</Pill> : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <ConfirmSheet
        open={logoutSheet}
        onClose={() => setLogoutSheet(false)}
        onConfirm={endOthers}
        title="إنهاء كل الجلسات التانية"
        body="كل الأجهزة التانية هتخرج من الحساب فورًا. الجلسة اللي انت فيها بتفضل شغالة."
        confirmWord="إنهاء"
        confirmLabel="إنهاء الجلسات"
        busy={saving === 'logout'}
        error={error}
      />

      <ConfirmSheet
        open={openSheet}
        onClose={() => setOpenSheet(false)}
        onConfirm={async () => {
          const turningOn = !data.openAccess;
          await save(
            turningOn ? { openAccess: true, openAccessRole: openRole, openAccessConfirm: openPhrase } : { openAccess: false },
            turningOn ? `الباب اتفتح بدور ${ROLES[openRole] ?? openRole}.` : 'الباب اتقفل.',
            'open',
          );
          setOpenSheet(false);
        }}
        title={data.openAccess ? 'قفل الباب المفتوح' : 'فتح الباب'}
        body={
          data.openAccess
            ? 'الباب هيتقفل، وكل جلسة دخلت منه هتخرج فورًا.'
            : 'أي حد عنده لينك المكتب هيدخل من غير باسورد بالدور اللي تختاره. اقفله أول ما تخلص.'
        }
        confirmWord={data.openAccess ? 'قفل الباب' : openPhrase}
        confirmLabel={data.openAccess ? 'اقفل الباب' : 'افتح الباب'}
        busy={saving === 'open'}
        error={error}
      >
        {!data.openAccess ? (
          <Field label="الدور اللي الباب بيدخل بيه" id="open-role">
            <select id="open-role" className={s.select} value={openRole} onChange={(e) => setOpenRole(e.target.value)}>
              {Object.entries(ROLES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </ConfirmSheet>
    </div>
  );
}

function idleLabel(minutes?: number): string {
  if (!minutes) return '—';
  if (minutes === 43200) return '30 يوم';
  if (minutes < 60) return counted(minutes, MINUTE_FORMS);
  const hours = Math.round(minutes / 60);
  return counted(hours, HOUR_FORMS);
}

function SettingRow({
  label,
  hint,
  checked,
  onChange,
  busy,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: () => void;
  busy?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 0',
        borderBottom: '1px solid var(--line)',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 13.5, fontWeight: 700 }}>{label}</span>
        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{hint}</span>
      </div>
      <Toggle checked={checked} onChange={onChange} label={label} disabled={busy} />
    </div>
  );
}

// رمز المكتب: بيتكتب في شاشة الدخول، وبيتقري بصوت عالي على موظف جديد.
// من غير زرار نسخ بيتنقل غلط بحرف واحد، وده بيقفل الحساب.
function OfficeCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Card title="رمز المكتب">
      <p className={s.rowMeta} style={{ marginBottom: 8 }}>
        الموظف بيكتبه في شاشة الدخول مع اسم المستخدم وكلمة المرور. متبعتوش في رسالة جماعية.
      </p>
      <div className={s.row} style={{ gap: 8, alignItems: 'center' }}>
        <span className="num" dir="ltr" style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.18em' }}>
          {code}
        </span>
        <button
          type="button"
          className={s.btnGhost}
          onClick={async () => {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? 'اتنسخ' : 'انسخ الرمز'}
        </button>
      </div>
    </Card>
  );
}
