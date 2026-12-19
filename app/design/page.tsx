'use client';

// صفحة مرجعية لنظام التصميم: كل توكن وكل مكوّن في مكان واحد، نهارًا وليلًا.
// مش جزء من القائمة الجانبية — الصفحات الحقيقية هي اللي بتستخدم المكوّنات دي.
import { useEffect, useState } from 'react';
import {
  Plus, Download, Filter, Trash2, Pencil, MoreHorizontal, Users, Briefcase, CalendarDays,
  Wallet, FileText, Bell, ChevronLeft, Search as SearchIcon, Settings, LogOut,
} from 'lucide-react';
import {
  Button, IconButton, Input, Textarea, Select, SearchInput, DatePicker, Checkbox, Radio, Switch,
  Badge, Tooltip, Dropdown, Modal, Drawer, Tabs, Card, CardHeader, Table, Tr, Td, Pagination,
  Alert, ToastProvider, useToast, Skeleton, EmptyState, ErrorState, Field,
} from '@/components/ds';

const COLOR_GROUPS: { title: string; tokens: { name: string; label: string }[] }[] = [
  { title: 'الهوية', tokens: [
    { name: '--brand-navy', label: 'كحلي' }, { name: '--brand-navy-deep', label: 'كحلي غامق' },
    { name: '--brand-blue', label: 'أزرق ثانوي' }, { name: '--brand-gold', label: 'ذهبي' },
    { name: '--brand-champagne', label: 'شامبانيا' }, { name: '--brand-ivory', label: 'عاجي' },
    { name: '--brand-gray', label: 'رمادي' }, { name: '--brand-border', label: 'حدود' },
  ] },
  { title: 'الأسطح والحدود والنصوص', tokens: [
    { name: '--bg-app', label: 'خلفية الصفحة' }, { name: '--bg-subtle', label: 'خلفية هادئة' },
    { name: '--surface', label: 'سطح' }, { name: '--surface-raised', label: 'سطح مرتفع' },
    { name: '--surface-sunken', label: 'سطح غائر' }, { name: '--border', label: 'حد' },
    { name: '--border-strong', label: 'حد قوي' }, { name: '--text', label: 'نص' },
    { name: '--text-muted', label: 'نص ثانوي' }, { name: '--text-subtle', label: 'نص خافت' },
  ] },
  { title: 'الحالات', tokens: [
    { name: '--success', label: 'نجاح' }, { name: '--warning', label: 'تحذير' },
    { name: '--danger', label: 'خطر' }, { name: '--info', label: 'معلومة' },
  ] },
  { title: 'الرسوم', tokens: [
    { name: '--chart-1', label: '١' }, { name: '--chart-2', label: '٢' }, { name: '--chart-3', label: '٣' },
    { name: '--chart-4', label: '٤' }, { name: '--chart-5', label: '٥' }, { name: '--chart-6', label: '٦' },
  ] },
];

function Swatches() {
  return (
    <div className="space-y-5">
      {COLOR_GROUPS.map((g) => (
        <div key={g.title}>
          <div className="mb-2 text-[12px] font-bold text-[var(--text-muted)]">{g.title}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {g.tokens.map((t) => (
              <div key={t.name} className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)]">
                <div style={{ background: `var(${t.name})`, height: 46 }} />
                <div className="bg-[var(--surface)] px-2 py-1.5">
                  <div className="text-[11.5px] font-semibold text-[var(--text)]">{t.label}</div>
                  <div className="truncate text-[10px] text-[var(--text-subtle)]" dir="ltr">{t.name}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Body() {
  const toast = useToast();
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [tab, setTab] = useState('cases');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(2);
  const [on, setOn] = useState(true);
  const [date, setDate] = useState('2026-12-18');

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-5 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="kicker">نظام التصميم</div>
          <h1 className="display mt-2 text-[30px] text-[var(--text)]">HAMZZA LAW 2.0 — المكوّنات</h1>
          <p className="muted mt-1">كل توكن وكل مكوّن في مكان واحد، في الوضعين.</p>
        </div>
        <Button variant="secondary" icon={Settings} onClick={() => {
          const el = document.documentElement;
          const next = el.dataset.theme === 'dark' ? 'light' : 'dark';
          el.dataset.theme = next;
          try { localStorage.setItem('hl_theme', next); } catch {}
          setOn(next === 'dark');
        }}>{on ? 'الوضع النهاري' : 'الوضع الليلي'}</Button>
      </header>

      <Card>
        <CardHeader title="التوكنز" subtitle="لون واحد لكل معنى — والذهبي تمييز للأشياء المهمة بس" icon={Settings} />
        <Swatches />
      </Card>

      <Card>
        <CardHeader title="الخطوط والأحجام" subtitle="Cairo للعربي، Inter للإنجليزي والأرقام، Amiri للعناوين" icon={FileText} />
        <div className="space-y-2">
          <div className="display text-[30px] text-[var(--text)]">مكتب محمد حمزة مهدي للمحاماة</div>
          <div className="text-[21px] font-bold text-[var(--text)]">عنوان فرعي بحجم ٢١</div>
          <div className="text-[14px] text-[var(--text)]">نص الواجهة الأساسي ١٤ — جلسة ٩٧٠٠ / ٢٠٢٦ بمحكمة استئناف المنصورة.</div>
          <div className="text-[13px] text-[var(--text-muted)]">نص ثانوي ١٣ — «قضية ٩٧٠٠ / ٢٠٢٦ — محكمة المنصورة الابتدائية».</div>
          <div className="num text-[13px] text-[var(--text)]" dir="ltr">1,250,000.00 EGP · 2026-12-18 · 14:30</div>
        </div>
      </Card>

      <Card>
        <CardHeader title="الأزرار" subtitle="خمسة أنواع، ثلاث مقاسات، وسبع حالات" icon={Plus} />
        <div className="space-y-3">
          {/* الحالات السبع كلها جنب بعض: عادي · hover · pressed · loading · disabled · success · error */}
          <div className="ds-row" aria-label="حالات الزرار">
            <Button variant="gold" icon={Plus}>عادي</Button>
            <Button variant="gold" className="hl-demo-hover" icon={Plus}>hover</Button>
            <Button variant="gold" className="hl-demo-active" icon={Plus}>pressed</Button>
            <Button variant="gold" loading>جارٍ الحفظ</Button>
            <Button variant="gold" disabled>مقفول</Button>
            <Button variant="gold" state="success">تم</Button>
            <Button variant="gold" state="error">فشل</Button>
          </div>
          <div className="ds-row" aria-label="أزرار خطرة">
            <Button variant="danger" icon={Trash2}>إيقاف مستخدم</Button>
            <Button variant="danger" className="hl-demo-hover" icon={Trash2}>hover خطر</Button>
          </div>
          <div className="ds-row">
            <Button icon={Plus}>قضية جديدة</Button>
            <Button variant="gold" icon={Download}>حفظ</Button>
            <Button variant="secondary" icon={Filter}>تصفية</Button>
            <Button variant="ghost" icon={Pencil}>تعديل</Button>
            <Button variant="danger" icon={Trash2}>حذف</Button>
            <Button loading>جارٍ الحفظ</Button>
            <Button disabled>معطّل</Button>
          </div>
          <div className="ds-row">
            <Button size="sm" icon={Plus}>صغير</Button>
            <Button size="md" icon={Plus}>متوسط</Button>
            <Button size="lg" icon={Plus}>كبير</Button>
          </div>
          <div className="ds-row">
            <IconButton label="تعديل" icon={Pencil} variant="secondary" />
            <IconButton label="حذف" icon={Trash2} variant="ghost" />
            <IconButton label="المزيد" icon={MoreHorizontal} variant="ghost" />
            <Tooltip label="تلميح يظهر عند المرور"><Button variant="secondary">تلميح</Button></Tooltip>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="الحقول" subtitle="كل حقل بيوضّح الخطأ بنصه، والشرط الإلزامي بنجمة" icon={SearchIcon} />
        <div className="grid gap-3 md:grid-cols-2">
          <Input label="اسم الموكل" placeholder="محمد أحمد" required />
          <Input label="رقم القضية" placeholder="9700" dir="ltr" hint="أرقام فقط" />
          <Input label="بريد إلكتروني" placeholder="name@office.com" dir="ltr" error="البريد غير صحيح" />
          <Select label="نوع القضية" options={[{ value: 'civil', label: 'مدني' }, { value: 'criminal', label: 'جنائي' }, { value: 'family', label: 'أسرة' }]} />
          <DatePicker label="تاريخ الجلسة" value={date} onChange={setDate} />
          <SearchInput value={q} onChange={setQ} placeholder="ابحث باسم الموكل أو رقم القضية" />
          <div className="md:col-span-2"><Textarea label="ما حدث في الجلسة" placeholder="اكتب ملخصًا…" /></div>
        </div>
      </Card>

      <Card>
        <CardHeader title="الاختيار" subtitle="مربع، دائرة، ومفتاح — كلها بأحجام لمس مناسبة" icon={Filter} />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Checkbox label="إرسال إشعار للموكل" defaultChecked />
            <Checkbox label="إضافة إلى الأجندة" hint="يظهر في جلسات اليوم" />
          </div>
          <div className="space-y-2">
            <Radio name="r" label="جلسة مؤكدة" defaultChecked />
            <Radio name="r" label="جلسة مؤجلة" />
          </div>
          <div className="space-y-3">
            <Switch checked={on} onChange={setOn} label="التنبيهات الفورية" hint="إشعار على المتصفح" />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="الشارات والتنبيهات" subtitle="الشارة للحالة، والتنبيه للرسالة" icon={Bell} />
        <div className="space-y-3">
          <div className="ds-row">
            <Badge tone="success" dot>نشطة</Badge>
            <Badge tone="warning" dot>مؤجلة</Badge>
            <Badge tone="danger" dot>متأخرة</Badge>
            <Badge tone="info">قيد المراجعة</Badge>
            <Badge tone="gold">محجوزة للحكم</Badge>
            <Badge>مؤرشفة</Badge>
          </div>
          <Alert tone="success" title="تم الحفظ">أُضيفت الجلسة إلى الأجندة، وظهرت في جلسات اليوم.</Alert>
          <Alert tone="warning" title="مطلوب انتباه">الموعد النهائي للطعن بعد ثلاثة أيام.</Alert>
          <Alert tone="danger" title="تعذّر الحفظ">الخدمة لم ترد. لم يُحفظ أي شيء، ويمكنك المحاولة مرة أخرى.</Alert>
          <Alert tone="info">هذه الشاشة تعرض بيانات حقيقية من الخادم فقط.</Alert>
        </div>
      </Card>

      <Card>
        <CardHeader title="الطبقات" subtitle="قائمة منسدلة، نافذة، ولوحة جانبية" icon={MoreHorizontal}
          action={<div className="ds-row">
            <Dropdown
              trigger={({ toggle }) => <Button variant="secondary" icon={MoreHorizontal} onClick={toggle}>قائمة</Button>}
              items={[
                { label: 'تعديل القضية', icon: Pencil },
                { label: 'تصدير', icon: Download },
                { label: 'حذف', icon: Trash2, danger: true, separator: true },
              ]}
            />
            <Button variant="secondary" onClick={() => setModal(true)}>نافذة</Button>
            <Button variant="secondary" onClick={() => setDrawer(true)}>لوحة</Button>
          </div>} />
        <Tabs value={tab} onChange={setTab} tabs={[
          { id: 'cases', label: 'القضايا', icon: Briefcase },
          { id: 'sessions', label: 'الجلسات', icon: CalendarDays },
          { id: 'fees', label: 'الأتعاب', icon: Wallet },
          { id: 'clients', label: 'الموكلون', icon: Users },
        ]} />
        <div className="mt-3">
          <Table columns={[{ key: 'n', label: 'رقم القضية' }, { key: 'c', label: 'المحكمة' }, { key: 's', label: 'الحالة' }, { key: 'a', label: 'آخر إجراء', align: 'end' }]}>
            <Tr><Td><span className="num">9700 / 2026</span></Td><Td>محكمة المنصورة الابتدائية</Td><Td><Badge tone="success" dot>نشطة</Badge></Td><Td align="end"><Button size="sm" variant="ghost" iconAfter={ChevronLeft}>فتح</Button></Td></Tr>
            <Tr><Td><span className="num">9801 / 2026</span></Td><Td>محكمة استئناف المنصورة</Td><Td><Badge tone="warning" dot>مؤجلة</Badge></Td><Td align="end"><Button size="sm" variant="ghost" iconAfter={ChevronLeft}>فتح</Button></Td></Tr>
          </Table>
          <Pagination page={page} pages={5} onChange={setPage} total={48} />
        </div>
      </Card>

      <Card>
        <CardHeader title="الحالات الفارغة والتحميل" subtitle="مفيش شاشة فاضية عند فشل الخادم" icon={AlertCircleIcon} />
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-2">
            <Skeleton h={12} w="70%" /><Skeleton h={12} /><Skeleton h={12} w="85%" /><Skeleton h={40} className="mt-2" />
          </div>
          <EmptyState title="لا توجد مهام" hint="كل المهام المفتوحة ظهرت هنا." action={<Button size="sm" variant="secondary" icon={Plus}>مهمة جديدة</Button>} />
          <ErrorState hint="الخدمة لم ترد. البيانات المعروضة قد تكون قديمة." onRetry={() => toast.push('جارٍ إعادة المحاولة', 'warning')} />
        </div>
      </Card>

      <div className="ds-row">
        <Button variant="secondary" onClick={() => toast.push('تم حفظ التعديلات')}>إظهار إشعار نجاح</Button>
        <Button variant="secondary" onClick={() => toast.push('تعذّر الحفظ، حاول مرة أخرى', 'danger')}>إظهار إشعار خطأ</Button>
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title="تأكيد الإجراء"
        footer={<><Button variant="ghost" onClick={() => setModal(false)}>إلغاء</Button><Button variant="gold" onClick={() => setModal(false)}>تأكيد</Button></>}>
        هل تريد أرشفة القضية؟ يمكن الرجوع عنها من سلة المحذوفات.
      </Modal>

      <Drawer open={drawer} onClose={() => setDrawer(false)} title="تفاصيل الجلسة"
        footer={<Button full variant="gold" onClick={() => setDrawer(false)}>حفظ</Button>}>
        <div className="space-y-3">
          <Field label="المحكمة"><div className="text-[var(--text)]">محكمة المنصورة الابتدائية</div></Field>
          <Field label="الموكل"><div className="text-[var(--text)]">محمد أحمد</div></Field>
          <Alert tone="gold">هذه جلسة اليوم — تظهر أولًا في الأجندة.</Alert>
        </div>
      </Drawer>
    </div>
  );
}

function AlertCircleIcon() {
  return <Bell size={16} aria-hidden />;
}

export default function DesignPage() {
  return (
    <ToastProvider>
      <Body />
    </ToastProvider>
  );
}
