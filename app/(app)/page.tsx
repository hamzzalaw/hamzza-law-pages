'use client';
import { CountUp } from '@/components/CountUp';

// لوحة اليوم: كل رقم هنا جاي من الخادم. اللي مش جاي بيتعرض «—» أو حالة خطأ،
// ومفيش رقم مخترع ولا عدّاد بيتحرك لوحده.
import { useEffect, useMemo, useState } from 'react';
import { CASE_STATUS, PRIORITY, TASK_STATUS, label } from '@/lib/enums';
import Link from 'next/link';
import {
  AlarmClock, ArrowLeft, Briefcase, CalendarClock, CalendarDays, CheckCircle2, CircleDollarSign,
  ListChecks, Plus, UserPlus, Wallet, PieChart, Activity, Scale, Lock, Bell,
} from 'lucide-react';
import { api, apiSafe } from '@/lib/api';
import { d, fullDate, t } from '@/lib/format';
import { useAuth } from '@/components/auth';
import { CASE_FORMS, SESSION_FORMS, arNum, counted } from '@/lib/ar';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Skeleton } from '@/components/ds';

type AgendaRow = {
  id: string; type: string; at: string; startsAt?: string | null;
  caseId?: string | null; caseNumber?: string | null; caseYear?: number | null;
  subject?: string | null; courtName?: string | null; lawyerName?: string | null;
  clientName?: string | null; sessionStatus?: string | null; title?: string | null;
};
type Bootstrap = { counts?: { cases?: number; active?: number; upcoming?: number; clients?: number } };
// نداء واحد بكل أرقام اللوحة. الحقول دي هي عقد الخادم الحقيقي.
type Dashboard = {
  date: string;
  sessionsToday: number;
  sessionsNeedingResult: number;
  deadlinesOverdue: number;
  deadlinesDueThisWeek: number;
  unreadNotifications: number;
  casesWithoutResponsibleLawyer: number;
  expiringPowers: number;
  activeCases: number;
  totalClients: number;
  // المالية: لو financialAccess=false الخادم بيرجّعهم null عمدًا — مش صفر.
  feesRemaining: string | null;
  collectedThisMonth: string | null;
  financialAccess: boolean;
  casesByStatus: { status: string; n: number }[];
};
type Task = { id: string; title: string; priority: string; status: string; dueDate?: string | null; caseId?: string | null; caseNumber?: string | null; assigneeName?: string | null };
// اسم واحد للرقم الواحد: remainingTotal. (unpaidTotal اتشال من الخادم.)
type Finance = {
  totals: { feesTotal?: string; paidTotal?: string; pendingCount?: number; unpaidFees?: number; remainingTotal?: string | number | null };
  // الخادم بيقول بنفسه هل المالية مسموحة — مش بنستنتجها من غياب حقل.
  financialAccess?: boolean;
  recentPayments: { id: string; amount: string; paidAt: string; clientName?: string | null; caseNumber?: string | null }[];
};

const ACCOUNT_WORDS = new Set(['حساب', 'تفتيش', 'مؤقت', 'مؤقتة', 'تجربة', 'اختبار', 'تجريبي', 'مستخدم', 'مستخدمة']);
const PLACEHOLDER_NAMES = new Set(['مستخدم', 'مستخدم النظام', 'مستخدم جديد', 'مستخدم تجربة', 'user', 'admin', 'administrator']);

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Africa/Cairo' }).format(new Date()));
  return hour < 12 ? 'صباح الخير' : 'مساء الخير';
}
function todayKey(): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())) p[part.type] = part.value;
  return `${p.year}-${p.month}-${p.day}`;
}
function addDays(key: string, days: number): string {
  const [y, m, dd] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, dd + days)).toISOString().slice(0, 10);
}
function phrase(n: number, forms: { one: string; two: string; few: string; many: string }, tail: string, zero: string): string {
  if (n === 0) return zero;
  if (n === 1) return `${forms.one} واحدة ${tail}`;
  if (n === 2) return `${forms.two} ${tail}`;
  return `${counted(n, forms)} ${tail}`;
}
// A session turns red only once its time has passed; one still ahead today is
// marked in gold. Red on this screen means «فات موعدها», nothing else.
function started(row: AgendaRow): boolean {
  const at = row.startsAt ?? row.at;
  const ms = new Date(at).getTime();
  return Number.isFinite(ms) && ms < Date.now();
}

// الحقل الغايب مش صفر: بيتعرض «—» في خانة الرقم (مش صفر ومش نص طويل)،
// والسبب في السطر الصغير تحت: «مش من حقك تشوف».
// أرقام الكروت بأرقام لاتينية وفاصل آلاف «,»: الصفر العربي-الهندي نقطة (٠)،
// فـ«٥٬٠٠٠» بتتقرا «٠,٠٠٠» من نظرة — وده اللي حصل فعلًا. الرقم اللي بيتقرا
// غلط أخطر من رقم مش عربي. باقي الشاشات (تواريخ، مبالغ في الجداول) زي ما هي.
const KPI_NUM = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function moneyText(v?: string | number | null): string {
  if (v === undefined || v === null || v === '') return '—';
  const n = typeof v === 'string' ? Number(v) : v;
  if (!Number.isFinite(n)) return '—';
  return KPI_NUM.format(n);
}

// العدّادات بنفس الشكل، عشان صف الكروت يبقى كلّه بنفس العين.
function countText(v?: number | null): string {
  return typeof v === 'number' && Number.isFinite(v) ? KPI_NUM.format(v) : '—';
}

function Kpi({ label, value, hint, href, icon: Icon, tone = 'neutral' }: {
  label: string; value: string; hint?: string; href: string; icon: React.ElementType; tone?: 'neutral' | 'gold' | 'success' | 'danger' | 'warning';
}) {
  const ring: Record<string, string> = {
    neutral: 'var(--border)', gold: 'var(--border-accent)', success: 'var(--success-border)', danger: 'var(--danger-border)', warning: 'var(--warning-border)',
  };
  const ink: Record<string, string> = {
    neutral: 'var(--text)', gold: 'var(--accent-ink)', success: 'var(--success)', danger: 'var(--danger)', warning: 'var(--warning)',
  };
  // A zero means «nothing here», so the whole card steps back and says so in words:
  // the Arabic zero is a single dot and reads as a stray mark next to ٣ and ٦ at this size.
  const zero = value === '٠' || value === '0';
  const num = zero ? 0 : /^\d[\d,]*$/.test(value) ? Number(value.replace(/,/g, '')) : null;
  const empty = zero;
  return (
    <Link href={href}
      className="group min-h-[104px] rounded-[var(--radius-lg)] border p-3.5 shadow-[var(--shadow-sm)] transition hover:shadow-[var(--shadow)]"
      style={{ borderColor: empty ? 'var(--border)' : ring[tone], background: empty ? 'var(--surface-sunken)' : 'var(--surface)' }}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11.5px] font-semibold text-[var(--text-muted)]">{label}</span>
        <Icon size={16} style={{ color: empty ? 'var(--text-subtle)' : ink[tone] }} aria-hidden />
      </div>
      {/* A real zero is written ٠ and shown at full strength; «—» only ever means the number could not be read. */}
      {/* نفس الحجم والوزن لكل كروت اللوحة: الرقم هو اللي بيتقرا من نظرة واحدة،
          والفرق بين كارت وكارت في اللون بس — مش في الحجم. */}
      {/* صفر من الخادم رقم حقيقي، مش غياب بيانات. «مفيش بيانات» هنا كانت بتخلّي
          «قضايا نشطة = 0» و«الرقم مجاش» شكل واحد — والاتنين مش حاجة واحدة. */}
      <div
        className={`num mt-2 font-extrabold leading-none tracking-tight ${value.length > 4 ? 'text-[15px] leading-tight' : 'text-[30px]'}`}
        style={{ color: empty || value === '—' ? 'var(--text-subtle)' : ink[tone] }}
        title={value === '—' ? 'الرقم غير متاح الآن' : undefined}
      >
        {num !== null ? <CountUp value={num} format={(n) => KPI_NUM.format(n)} /> : value}
      </div>
      {hint ? <div className="mt-1.5 text-[10.5px] leading-4 text-[var(--text-subtle)]">{hint}</div> : null}
    </Link>
  );
}

// «خارج صلاحياتك» ≠ عطل. الحالة دي محايدة: مفيش أحمر ومفيش «إعادة المحاولة»،
// لأن مفيش حاجة هتنجح لما الحساب مش مسموح له بالوحدة.
// قاعدة العرض: صفر = «0»، فشل = «تعذّر التحميل»، و«—» وقت التحميل فقط.
function kpiText(v: number | undefined, failed?: boolean): string {
  if (typeof v === 'number' && Number.isFinite(v)) return countText(v);
  return failed ? 'تعذّر التحميل' : '—';
}

// الأرقام المالية: ممنوع تتحول لصفر لما الصلاحية مقفولة.
function moneyKpi(v: string | null | undefined, access: boolean | undefined, failed?: boolean): string {
  if (access === false) return 'مش من حقك تشوف';
  if (typeof v === 'string' || typeof v === 'number') return moneyText(v as any);
  return failed ? 'تعذّر التحميل' : '—';
}

// دونات SVG حقيقي: كل قطاع stroke-dasharray على محيط الدايرة.
function Donut({ data, total }: { data: { status: string; n: number }[]; total: number }) {
  const R = 42;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <svg viewBox="0 0 110 110" width={132} height={132} role="img" aria-label={`توزيع ${counted(total, CASE_FORMS)} على الحالات`} className="shrink-0">
      <circle cx="55" cy="55" r={R} fill="none" stroke="var(--bg-subtle)" strokeWidth="12" />
      {data.slice(0, 6).map((s, i) => {
        const len = total > 0 ? (s.n / total) * C : 0;
        const dash = `${Math.max(len - 2, 0)} ${C}`;
        const el = (
          <circle
            key={s.status}
            cx="55" cy="55" r={R} fill="none"
            stroke={`var(--chart-${(i % 6) + 1})`}
            strokeWidth="12"
            strokeDasharray={dash}
            strokeDashoffset={-offset}
            strokeLinecap="butt"
            transform="rotate(-90 55 55)"
          />
        );
        offset += len;
        return el;
      })}
      <text x="55" y="52" textAnchor="middle" fontSize="19" fontWeight="800" fill="var(--text)" className="num">{arNum(total)}</text>
      <text x="55" y="68" textAnchor="middle" fontSize="9" fill="var(--text-muted)">قضية</text>
    </svg>
  );
}

function MinorStat({ label: text, value, href, danger, warn }: { label: string; value: number; href: string; danger?: boolean; warn?: boolean }) {
  const color = danger ? 'var(--danger)' : warn ? 'var(--warning)' : 'var(--text)';
  return (
    <Link href={href} className="inline-flex items-center gap-1.5" style={{ minHeight: 44, minWidth: 44 }}>
      <span className="text-[var(--text-muted)]">{text}</span>
      <span className="num font-extrabold" style={{ color }}>{countText(value)}</span>
    </Link>
  );
}

function ForbiddenState() {
  return (
    <div className="rounded-[var(--radius)] border px-3 py-4 text-center text-[12px]"
      style={{ borderColor: 'var(--border)', background: 'var(--surface-sunken)', color: 'var(--text-muted)' }}>
      <Lock size={16} aria-hidden className="mx-auto mb-1.5" />
      خارج صلاحياتك
      <div className="mt-1 text-[11px] text-[var(--text-subtle)]">مدير المكتب بيقدر يفتحهالك من صلاحيات المستخدم.</div>
    </div>
  );
}

export default function DashboardPage() {
  const { me } = useAuth();
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [agenda, setAgenda] = useState<AgendaRow[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [fin, setFin] = useState<Finance | null>(null);
  // ٤٠٣ معناها «مش من حقك»؛ أي فشل تاني معناه «مش متاح دلوقتي». الاتنين مش حاجة واحدة.
  const [finForbidden, setFinForbidden] = useState(false);
  const [dash, setDash] = useState<Dashboard | null>(null);
  // نفس التفرقة للمالية: ٤٠٣ على /reports/summary معناها «مش من حقك»، مش عطل.
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    const today = todayKey();
    (async () => {
      // المالية لوحدها: محتاجين نعرف ٤٠٣ (مش من حقك) من أي فشل تاني،
      // فبنسأل بـapi() ونقرا الحالة بدل apiSafe اللي بيبلع الفرق.
      const finPromise = (async (): Promise<{ data: Finance | null; forbidden: boolean }> => {
        try {
          return { data: await api<Finance>('/finance/summary'), forbidden: false };
        } catch (e: any) {
          return { data: null, forbidden: e?.status === 403 };
        }
      })();
      const [b, a, tk, fr, db] = await Promise.all([
        apiSafe<Bootstrap>('/reference/bootstrap'),
        apiSafe<{ items: AgendaRow[] }>(`/agenda?from=${today}&to=${addDays(today, 14)}`),
        apiSafe<{ items: Task[] }>('/tasks'),
        finPromise,
        apiSafe<Dashboard>('/dashboard'),
      ]);
      if (!alive) return;
      const f = fr.data;
      setBoot(b); setAgenda(a?.items ?? (a ? [] : null)); setTasks(tk?.items ?? (tk ? [] : null)); setFin(f);
      setDash(db ?? null);
      setFinForbidden(fr.forbidden);
      // الرفض بالصلاحية مش فشل: الكارت بيتعرض بحالة «خارج صلاحياتك» مش كخطأ نظام.
      setFailed({ boot: !b, agenda: !a, tasks: !tk, fin: !f && !fr.forbidden, dash: !db });
    })();
    return () => { alive = false; };
  }, [reloadKey]);

  // الترحيب بينادي الاسم كامل. أول كلمة لوحدها بتطلع «أستاذ حساب» لحساب اسمه
  // «حساب تفتيش مؤقت» — يعني بتنادي وصف الحساب كأنه اسم حد.
  const firstName = useMemo(() => {
    const raw = (me?.name ?? '').replace(/\(.*?\)/g, '').trim();
    if (!raw || raw.includes('.') || PLACEHOLDER_NAMES.has(raw)) return '';
    const words = raw.split(/\s+/);
    if (words.some((w) => ACCOUNT_WORDS.has(w))) return '';
    return raw;
  }, [me?.name]);

  const today = todayKey();
  const todayRows = useMemo(() => (agenda ?? []).filter((r) => r.type === 'SESSION' && (r.startsAt ?? r.at).slice(0, 10) === today), [agenda, today]);
  const upcoming = useMemo(() => (agenda ?? []).filter((r) => r.type === 'SESSION' && (r.startsAt ?? r.at).slice(0, 10) > today).slice(0, 6), [agenda, today]);
  const _overdueTasks = useMemo(() => (tasks ?? []).filter((x) => x.dueDate && x.dueDate.slice(0, 10) < today && x.status !== 'COMPLETED' && x.status !== 'CANCELLED'), [tasks, today]);
  const openTasks = useMemo(() => (tasks ?? []).filter((x) => x.status !== 'COMPLETED' && x.status !== 'CANCELLED').sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')).slice(0, 5), [tasks]);
  const c = boot?.counts ?? {};
  const allDown = failed.boot && failed.agenda && failed.fin;
  // توزيع القضايا من نفس نداء اللوحة (/dashboard.casesByStatus).
  const distribution = (dash?.casesByStatus ?? []).filter((s) => s.n > 0);
  const distTotal = distribution.reduce((sum, s) => sum + s.n, 0);

  // كل الستة أصفار = المكتب فاضي فعلًا، فالشاشة تقول خطوة عملية بدل صف أصفار.
  const isAllZero = Boolean(
    dash &&
      dash.activeCases === 0 &&
      dash.sessionsToday === 0 &&
      dash.deadlinesOverdue === 0 &&
      dash.unreadNotifications === 0 &&
      Number(dash.feesRemaining ?? 0) === 0 &&
      Number(dash.collectedThisMonth ?? 0) === 0,
  );

  return (
    <div className="mx-auto max-w-[1500px] space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">لوحة اليوم — {fullDate(new Date())}</div>
          <h1 className="display mt-1.5 text-[26px] leading-tight text-[var(--text)] sm:text-[32px]">
            {greeting()}{firstName ? `، أستاذ ${firstName}` : ''}
          </h1>
          <p className="mt-1 text-[12.5px] text-[var(--text-muted)]">
            {allDown
              ? 'تعذّر تحميل أرقام اليوم.'
              : [
                  agenda ? phrase(todayRows.length, SESSION_FORMS, 'اليوم', 'لا توجد جلسات اليوم') : null,
                  typeof c.active === 'number' ? phrase(c.active, CASE_FORMS, 'مفتوحة', 'لا توجد قضايا مفتوحة') : null,
                  typeof c.upcoming === 'number' ? phrase(c.upcoming, SESSION_FORMS, 'قادمة', 'لا توجد جلسات قادمة') : null,
                ].filter(Boolean).join(' — ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/cases/new"><Button variant="gold" icon={Plus}>قضية جديدة</Button></Link>
          <Link href="/clients/new"><Button variant="secondary" icon={UserPlus}>موكل جديد</Button></Link>
          <Link href="/calendar"><Button variant="ghost" icon={CalendarDays}>الأجندة</Button></Link>
        </div>
      </header>

      {failed.boot || failed.fin || failed.dash ? (
        <Alert tone="warning" title="بعض الأرقام مش ظاهرة">
          الخادم ما ردّش على كل الطلبات. الأرقام الناقصة معروضة «—» بدل ما تظهر غلط.
          <button type="button" className="ms-2 underline" onClick={() => setReloadKey((v) => v + 1)}>إعادة المحاولة</button>
        </Alert>
      ) : null}

      {me?.twoFactorSetupRequired ? (
        <Alert tone="gold" title="المكتب يطلب التحقق بخطوتين على هذا الحساب">
          الحساب يعمل الآن، والتشغيل يحتاج دقيقة واحدة. <Link href="/account/security" className="underline">تشغيل التحقق</Link>
        </Alert>
      ) : null}

      {dash && !failed.dash && isAllZero ? (
        <div className="rounded-[var(--radius)] border border-[var(--brand-gold)] bg-[var(--surface)] px-4 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-[14px] font-bold text-[var(--text)]">المكتب لسه فاضي</div>
              <div className="mt-1 text-[12px] text-[var(--text-muted)]">
                ابدأ بتسجيل أول قضية أو أول موكل، وكل الأرقام هنا هتتحدث لوحدها.
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/cases/new"><Button variant="gold" icon={Plus}>قضية جديدة</Button></Link>
              <Link href="/clients/new"><Button variant="secondary" icon={UserPlus}>موكل جديد</Button></Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* المؤشرات */}
      {/* المؤشرات: نداء واحد (/dashboard) بيرجّع السبعة كلهم.
          صفر بيتكتب «0»، والفشل بيتكتب «تعذّر التحميل» — «—» وقت التحميل بس. */}
      {/* المؤشرات: كلها من نداء واحد (/dashboard).
          صفر بيتكتب «0»، والفشل «تعذّر التحميل»، والقيمة المالية بلا صلاحية «مش من حقك تشوف». */}
      {/* الستة اللي المكتب بيفتح عشانهم. ٣×٢ على الديسكتوب، ٢ على الموبايل. */}
      <section className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        <Kpi label="قضايا نشطة" value={kpiText(dash?.activeCases, failed.dash)} hint="المفتوحة فقط" href="/cases" icon={Briefcase} />
        <Kpi label="جلسات اليوم" value={kpiText(dash?.sessionsToday, failed.dash)} hint="محجوزة اليوم" href="/calendar" icon={CalendarDays} tone="gold" />
        <Kpi label="مواعيد فاتت" value={kpiText(dash?.deadlinesOverdue, failed.dash)} hint="تجاوزت آخر ميعاد" href="/deadlines" icon={AlarmClock} tone={dash?.deadlinesOverdue ? 'danger' : 'neutral'} />
        <Kpi label="أتعاب مستحقة" value={moneyKpi(dash?.feesRemaining, dash?.financialAccess, failed.dash)} hint="لسه ماتحصّلتش" href="/finance" icon={CircleDollarSign} tone="warning" />
        <Kpi label="محصّل هذا الشهر" value={moneyKpi(dash?.collectedThisMonth, dash?.financialAccess, failed.dash)} hint="من أول الشهر" href="/finance" icon={Wallet} tone="success" />
        <Kpi label="تنبيهات غير مقروءة" value={kpiText(dash?.unreadNotifications, failed.dash)} hint="لسه ماتقريتش" href="/notifications" icon={Bell} />
      </section>

      {/* شريط ثانوي مضغوط: أرقام مهمة بس مش بتنافس الستة. */}
      {dash && !failed.dash ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[11.5px]">
          <span className="text-[var(--text-subtle)]">أرقام مساندة</span>
          <MinorStat label="جلسات بدون نتيجة" value={dash.sessionsNeedingResult} href="/sessions/worklist" danger={dash.sessionsNeedingResult > 0} />
          <MinorStat label="مواعيد هذا الأسبوع" value={dash.deadlinesDueThisWeek} href="/deadlines" />
          <MinorStat label="قضايا بلا محامٍ مسؤول" value={dash.casesWithoutResponsibleLawyer} href="/cases" warn={dash.casesWithoutResponsibleLawyer > 0} />
          <MinorStat label="توكيلات قاربت الانتهاء" value={dash.expiringPowers} href="/clients" warn={dash.expiringPowers > 0} />
          <MinorStat label="عملاء" value={dash.totalClients} href="/clients" />
        </div>
      ) : null}

      <div className="grid items-start gap-3.5 xl:grid-cols-[1.5fr_1fr]">
        {/* جلسات اليوم */}
        <Card pad={false}>
          <div className="px-4 pt-4"><CardHeader title="جلسات اليوم" subtitle="بالترتيب الزمني" icon={CalendarDays}
            action={<Link href="/calendar" className="inline-flex items-center text-[12px] font-semibold text-[var(--accent-ink)]" style={{ minHeight: 44 }}>الأجندة ←</Link>} /></div>
          {agenda === null ? (
            failed.agenda ? <div className="px-4 pb-4"><ErrorState onRetry={() => setReloadKey((v) => v + 1)} /></div> : <div className="space-y-2 px-4 pb-4"><Skeleton h={14} /><Skeleton h={14} w="80%" /></div>
          ) : todayRows.length === 0 ? (
            <div className="px-4 pb-4"><EmptyState title="لا توجد جلسات اليوم" hint="الجلسات القادمة في الأجندة." icon={CheckCircle2} /></div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {todayRows.map((s, i) => (
                <li key={s.id} className="flex gap-3 px-4 py-3"
                  style={started(s) ? { boxShadow: 'inset 3px 0 0 var(--danger)', background: 'var(--danger-bg)' }
                    : i === 0 ? { boxShadow: 'inset 3px 0 0 var(--brand-gold)' } : undefined}>
                  <div className="w-[58px] shrink-0 text-center">
                    <div className="num text-[12.5px] font-extrabold text-[var(--accent-ink)]">{t(s.startsAt ?? s.at)}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-subtle)]">{i === 0 ? 'التالية' : arNum(i + 1)}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-[var(--text)]">
                      قضية <span className="num">{s.caseNumber}/{s.caseYear}</span>{s.subject ? <span className="font-normal text-[var(--text-muted)]"> — {s.subject}</span> : null}
                    </div>
                    <div className="truncate text-[11.5px] text-[var(--text-muted)]">
                      {[s.clientName, s.courtName, s.lawyerName].filter(Boolean).join(' — ') || '—'}
                    </div>
                  </div>
                  {s.caseId ? (
                    <Link href={`/cases/view?id=${s.caseId}`} className="self-center text-[11.5px] font-semibold text-[var(--accent-ink)]">فتح <ArrowLeft size={12} className="inline" aria-hidden /></Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* الجلسات القادمة */}
        <Card pad={false}>
          <div className="px-4 pt-4"><CardHeader title="الجلسات القادمة" subtitle="أقرب ١٤ يومًا" icon={CalendarClock}
            action={<Link href="/calendar" className="inline-flex items-center text-[12px] font-semibold text-[var(--accent-ink)]" style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}>الكل ←</Link>} /></div>
          {agenda === null ? (
            failed.agenda ? <div className="px-4 pb-4"><ErrorState onRetry={() => setReloadKey((v) => v + 1)} /></div> : <div className="space-y-2 px-4 pb-4"><Skeleton h={14} /><Skeleton h={14} w="70%" /></div>
          ) : upcoming.length === 0 ? (
            <div className="px-4 pb-4"><EmptyState title="لا توجد جلسات قادمة" icon={CalendarClock} /></div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {upcoming.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate text-[12.5px] font-semibold text-[var(--text)]">قضية <span className="num">{s.caseNumber}/{s.caseYear}</span></div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">{s.clientName ?? '—'}{s.courtName ? ` — ${s.courtName}` : ''}</div>
                  </div>
                  <div className="num shrink-0 text-[11px] font-semibold text-[var(--accent-ink)]">{d(s.startsAt ?? s.at)}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-3">
        {/* المهام */}
        <Card>
          <CardHeader title="مهام تحتاج انتباه" subtitle="المتأخرة أولًا" icon={ListChecks}
            action={<Link href="/tasks" className="inline-flex items-center text-[12px] font-semibold text-[var(--accent-ink)]" style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}>الكل ←</Link>} />
          {tasks === null ? (
            failed.tasks ? <ErrorState onRetry={() => setReloadKey((v) => v + 1)} /> : <div className="space-y-2"><Skeleton h={12} /><Skeleton h={12} w="80%" /></div>
          ) : openTasks.length === 0 ? (
            <EmptyState title="لا توجد مهام مفتوحة" icon={CheckCircle2} />
          ) : (
            <ul className="space-y-2">
              {openTasks.map((x) => {
                const late = x.dueDate && x.dueDate.slice(0, 10) < today;
                return (
                  <li key={x.id} className="flex items-start justify-between gap-2 rounded-[var(--radius)] border border-[var(--border)] px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-[var(--text)]">{x.title}</div>
                      <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                        {x.caseNumber ? `قضية ${x.caseNumber}` : 'بدون قضية'}{x.assigneeName ? ` — ${x.assigneeName}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-end">
                      <Badge tone={late ? 'danger' : x.priority === 'URGENT' ? 'warning' : 'neutral'}>
                        {late ? 'متأخرة' : x.priority ? label(PRIORITY, x.priority) : label(TASK_STATUS, x.status)}
                      </Badge>
                      {x.dueDate ? <div className="num mt-1 text-[10px] text-[var(--text-subtle)]">{d(x.dueDate)}</div> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* المالية */}
        <Card>
          <CardHeader title="نظرة مالية" subtitle="من ملخص المالية" icon={Wallet}
            action={<Link href="/finance" className="inline-flex items-center text-[12px] font-semibold text-[var(--accent-ink)]" style={{ minHeight: 44 }}>التفاصيل ←</Link>} />
          {fin === null ? (
            finForbidden ? <ForbiddenState /> : failed.fin ? <ErrorState onRetry={() => setReloadKey((v) => v + 1)} /> : <div className="space-y-2"><Skeleton h={12} /><Skeleton h={12} w="70%" /></div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[var(--radius)] border border-[var(--warning-border)] bg-[var(--warning-bg)] px-2.5 py-2">
                  <div className="text-[10.5px] font-semibold text-[var(--warning)]">غير مسدد</div>
                  <div className="num mt-0.5 text-[18px] font-extrabold text-[var(--warning)]">{moneyText(fin.totals.remainingTotal)}</div>
                </div>
                <div className="rounded-[var(--radius)] border border-[var(--success-border)] bg-[var(--success-bg)] px-2.5 py-2">
                  <div className="text-[10.5px] font-semibold text-[var(--success)]">محصّل</div>
                  <div className="num mt-0.5 text-[18px] font-extrabold text-[var(--success)]">{moneyText(fin.totals.paidTotal)}</div>
                </div>
              </div>
              {fin.recentPayments?.length ? (
                <ul className="mt-2.5 space-y-1.5">
                  {fin.recentPayments.slice(0, 4).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="truncate text-[var(--text-muted)]">{p.clientName ?? '—'}{p.caseNumber ? ` — ${p.caseNumber}` : ''}</span>
                      <span className="num shrink-0 font-semibold text-[var(--text)]">{moneyText(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              ) : <div className="mt-2 text-[11.5px] text-[var(--text-subtle)]">لا توجد مدفوعات مسجلة.</div>}
            </>
          )}
        </Card>

        {/* توزيع القضايا: دونات حقيقي من /dashboard.casesByStatus */}
        <Card>
          <CardHeader title="توزيع القضايا" subtitle="حسب الحالة" icon={PieChart}
            action={<Link href="/reports" className="inline-flex items-center text-[12px] font-semibold text-[var(--accent-ink)]" style={{ minHeight: 44 }}>التقارير ←</Link>} />
          {dash === null ? (
            failed.dash ? <ErrorState onRetry={() => setReloadKey((v) => v + 1)} /> : <div className="space-y-2"><Skeleton h={10} /><Skeleton h={10} /><Skeleton h={10} w="60%" /></div>
          ) : distribution.length === 0 ? (
            <EmptyState title="لا توجد قضايا بعد" hint="أول قضية تتسجل هتظهر هنا موزعة على الحالات." icon={Scale} />
          ) : (
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <Donut data={distribution} total={distTotal} />
              <ul className="w-full flex-1 space-y-2">
                {distribution.slice(0, 6).map((s, i) => {
                  const pct = distTotal ? Math.round((s.n / distTotal) * 100) : 0;
                  return (
                    <li key={s.status} className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: `var(--chart-${(i % 6) + 1})` }} />
                        <span className="truncate text-[var(--text)]">{label(CASE_STATUS, s.status)}</span>
                      </span>
                      <span className="num shrink-0 text-[var(--text-muted)]">{arNum(s.n)} — {arNum(pct)}٪</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Card>
      </div>

      {/* إجراءات سريعة */}
      <Card>
        <CardHeader title="إجراءات سريعة" subtitle="أكثر ما يُستخدم كل يوم" icon={Activity} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { href: '/cases/new', label: 'قضية جديدة', icon: Plus },
            { href: '/clients/new', label: 'موكل جديد', icon: UserPlus },
            { href: '/tasks', label: 'مهمة', icon: ListChecks },
            { href: '/documents', label: 'مستند', icon: Briefcase },
            { href: '/finance', label: 'تسجيل دفعة', icon: CircleDollarSign },
            { href: '/calendar', label: 'الأجندة', icon: CalendarDays },
          ].map((a) => (
            <Link key={a.href} href={a.href}
              className="flex flex-col items-center gap-1.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-sunken)] px-2 py-3 text-[11.5px] font-semibold text-[var(--text)] transition hover:border-[var(--border-accent)] hover:bg-[var(--accent-soft)]">
              <a.icon size={17} className="text-[var(--accent-ink)]" aria-hidden />
              {a.label}
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
