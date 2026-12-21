#!/usr/bin/env node
// يشغّل probe.html لكل شاشة في وضع الخطأ ويطبع جدول، ويفشل لو ظهر نص «فاضي» مع خطأ.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NO_FETCH_ON_OPEN, SCREENS } from '../visual/screens.mjs';

// الـprobe لازم يتقدّم من نفس أصل الموقع عشان يقدر يقرأ الـiframe (same-origin).
const here = dirname(fileURLToPath(import.meta.url));
const outProbe = join(here, '..', '..', 'out', '__states.html');
if (existsSync(join(here, '..', '..', 'out'))) copyFileSync(join(here, 'probe.html'), outProbe);

// نفس قايمة اللقطات — قايمة تانية كانت بتخلي الشاشات الجديدة تفوت الفحص.
// شاشات البوابة بتتقاس بنفس الأمر والـmock، بس بقايمة منفصلة: `scripts/visual/screens.mjs`
// قايمة لقطات المكتب وليها فيكستشرز هناك، وخلطهم كان بيخلّي اللقطات تدوّر على
// فيكستشر بوابة مش موجود. المشترك بينهم هو نفس الفحص ونفس الـmock.
const PORTAL_SCREENS = ['portal/', 'portal/cases', 'portal/cases/view?id=probe-case'];
const ROUTES = [...SCREENS, ...PORTAL_SCREENS];
const SITE = process.env.SITE_URL ?? 'http://127.0.0.1:8099';
const MOCK_PORT = process.env.MOCK_PORT ?? '8444';
const CHROME = process.env.CHROME ?? 'google-chrome';
const W = process.env.W ?? '360';
const H = process.env.H ?? '800';

// --claims: الفحص ده بيمسك أي رقم ظاهر أو حاوية فاضية في وضع الخطأ.
// الاسم في package.json بيقول ده: check:no-claims-on-error.
const CLAIMS = process.argv.includes('--claims');
let failed = 0;
for (const route of ROUTES) {
  const url = `${SITE}/hamzza-law-pages/__states.html?r=${route}&w=${W}&h=${H}`;
  const dom = execFileSync(
    CHROME,
    [
      '--headless=old',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--ignore-certificate-errors',
      `--user-data-dir=/tmp/es-${Math.random().toString(36).slice(2)}`,
      `--host-resolver-rules=MAP hamzza-law.info-hamzzalaw.workers.dev 127.0.0.1:${MOCK_PORT}`,
      '--virtual-time-budget=12000',
      `--window-size=${Number(W) + 30},${Number(H) + 120}`,
      '--dump-dom',
      url,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const m = dom.match(/S(\{.*?\})<\/title>/s);
  if (!m) {
    console.log(`${route.padEnd(18)} ⚠ مفيش قياس`);
    failed++;
    continue;
  }
  const d = JSON.parse(m[1]);
  // النجاح شرطين مع بعض: رسالة خطأ ظاهرة، وصفر نص «فاضي».
  // قبل كده كان الشرط `d.err && …`: شاشة مخفية فيها الخطأ (صفر خطأ وصفر فراغ)
  // كانت بتعدّي ✓ — يعني إخفاء ErrorState بالكامل كان بيسيب الفحص «سليم».
  // في وضع الخطأ: صفر ظاهر = ادعاء برقم، وصندوق فاضي = ادعاء بحاوية.
  const claims = CLAIMS ? d.nums > 0 || d.boxes > 0 : false;
  // شاشة مبتجيبش بيانات على الفتح مستحيل يكون عندها وضع خطأ — بنسألها عن الفراغ بس.
  const fetches = !NO_FETCH_ON_OPEN.includes(route) && route !== 'portal/';
  const why = d.onLogin
    ? 'الفحص واقف على شاشة الدخول — البناء مش مبني بـNEXT_PUBLIC_OPEN_ACCESS=true'
    : fetches && !d.err
      ? 'مفيش رسالة خطأ'
      : d.emptyState
        ? 'نص فاضي مع خطأ'
        : claims
          ? 'ادعاء مع خطأ'
          : '';
  if (why) failed++;
  // لما الشاشة تفشل، السطر لازم يقول إيه اللي اتشاف فعلاً: نص بطول كام،
  // وفيه سبينر لسه شغال؟ «مفيش رسالة خطأ» لوحدها مش بتقول إذا كانت الشاشة
  // لسه بتحمّل ولا فعلاً بتعرض فراغ.
  const detail = CLAIMS ? ` nums=${d.nums} boxes=${d.boxes} len=${d.len} load=${d.loadingEls}` : ` len=${d.len} load=${d.loadingEls}`;
  console.log(
    `${route.padEnd(18)} err=${String(d.err).padEnd(5)} empty=${String(d.emptyState).padEnd(5)}${detail} ${why ? `❌ ${why}` : '✓'}`,
  );
}
if (failed) {
  console.error(`\n${failed} شاشة فشلت`);
  process.exit(1);
}
console.log('\nكل الشاشات سليمة');
