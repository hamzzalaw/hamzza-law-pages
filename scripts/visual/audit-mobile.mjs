#!/usr/bin/env node
// قياس الموبايل: الشاشات اللي المكتب بيستخدمها فعلًا على ٣٩٠×٨٤٤.
//
// بيقيس تلات حاجات بس، وكلها قابلة للقياس مش للرأي:
//  ١) تمرير أفقي على مستوى الصفحة: documentElement.scrollWidth > innerWidth
//  ٢) أي عنصر تفاعلي (زر/رابط/حقل) أصغر من ٤٤×٤٤ بكسل
//  ٣) نص بيتقطع: scrollWidth أوسع من clientWidth ومفيش ellipsis ولا تمرير
//
// بيشتغل على نفس البنية بتاعة الفحص البصري: mock على ٨٤٤٤ وسايت على ٨٠٩٩
// (scripts/visual/run-mobile-audit.sh بيشغّلهم). اللقطات بتتحفظ في SHOT_DIR.
//
//   node scripts/visual/audit-mobile.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

const SITE = process.env.SITE_URL ?? 'http://127.0.0.1:8099';
const PREFIX = '/hamzza-law-pages';
const SHOT_DIR = process.env.SHOT_DIR ?? '/downloads';
const WIDTH = Number(process.env.MOBILE_W ?? 390);
const HEIGHT = Number(process.env.MOBILE_H ?? 844);
const PORT = 9341;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(SHOT_DIR, { recursive: true });

// أول قضية من الفيكستشر — عشان صفحة القضية تتقيس على بيانات حقيقية مش على فراغ.
let caseId = 'c1';
try {
  const fx = JSON.parse(readFileSync('scripts/error-states/fixtures/cases.json', 'utf8'));
  caseId = fx?.items?.[0]?.id ?? caseId;
} catch {}

const SCREENS = [
  { key: 'login', name: 'الدخول', url: '/login/' },
  { key: 'cases', name: 'قايمة القضايا', url: '/cases/' },
  { key: 'case', name: 'صفحة القضية', url: `/cases/view/?id=${caseId}` },
  { key: 'clients', name: 'الموكلون', url: '/clients/' },
  { key: 'documents', name: 'المستندات', url: '/documents/' },
  { key: 'finance', name: 'المالية', url: '/finance/' },
];

const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--host-resolver-rules=MAP hamzza-law.info-hamzzalaw.workers.dev 127.0.0.1:8444',
    '--ignore-certificate-errors',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/mobile-audit-profile',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);

let version;
for (let i = 0; i < 40 && !version; i++) {
  await sleep(250);
  try {
    version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  } catch {}
}
if (!version) {
  console.error('chrome did not start');
  process.exit(1);
}
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) reject(new Error(JSON.stringify(m.error)));
    else resolve(m.result);
  }
});
const send = (method, params = {}) => {
  const n = ++id;
  ws.send(JSON.stringify({ id: n, method, params }));
  return new Promise((res, rej) => pending.set(n, { resolve: res, reject: rej }));
};
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: WIDTH,
  height: HEIGHT,
  deviceScaleFactor: 2,
  mobile: true,
});

// القياس نفسه. كل حاجة بترجع بالأرقام + اسم العنصر عشان التقرير يقول «فين» مش «فيه».
const MEASURE = `(() => {
  const vw = window.innerWidth;
  const scrollW = document.documentElement.scrollWidth;
  const out = { vw, scrollW, overflowPx: Math.max(0, scrollW - vw), wider: [], small: [], clipped: [], text: '' };

  // الأهم: عناصر بتعدّي حد الشاشة فعليًا. scrollWidth لوحده مش كفاية لأن
  // overflow-x:hidden على body بيخفيه وبيقول «صفر» وهو بيكدب.
  for (const el of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(el);
    if (cs.position === 'fixed') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1) continue;
    if (r.right <= vw + 1 && r.left >= -1) continue;
    // لو العنصر جوه حاوية بتمرر أفقيًا بنفسها، ده تصميم مش كسر صفحة.
    let cur = el.parentElement, inScroller = false;
    while (cur && cur !== document.body) {
      const pcs = getComputedStyle(cur);
      if ((pcs.overflowX === 'auto' || pcs.overflowX === 'scroll') && cur.scrollWidth > cur.clientWidth + 1) { inScroller = true; break; }
      cur = cur.parentElement;
    }
    if (inScroller) continue;
    out.wider.push({ what: (el.tagName.toLowerCase() + ' «' + (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 20) + '»'), left: Math.round(r.left), right: Math.round(r.right) });
    if (out.wider.length >= 8) break;
  }

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) >= 0.2;
  };
  const label = (el) => {
    const t = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').replace(/\\s+/g, ' ').trim();
    return (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0, 2).join('.') : '') + ' «' + t.slice(0, 24) + '»');
  };

  // ٢) الأهداف الصغيرة: أي عنصر تفاعلي أقل من ٤٤×٤٤.
  const interactive = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [tabindex]:not([tabindex="-1"])')];
  const seen = new Set();
  for (const el of interactive) {
    if (!visible(el)) continue;
    // هدف اللمس الحقيقي: لو الحقل جوه <label>، الليبل هو المساحة اللي الإصبع بيلاقيها
    // (زي «تذكرني»). القياس على العنصر لوحده بيدّي إنذار كاذب.
    const lab = el.closest('label');
    const target = lab && lab !== el ? lab : el;
    const r = target.getBoundingClientRect();
    if (r.width >= 44 && r.height >= 44) continue;
    const key = label(el) + ':' + Math.round(r.width) + 'x' + Math.round(r.height);
    if (seen.has(key)) continue;
    seen.add(key);
    out.small.push({ what: label(el) + (target !== el ? ' (ليبل)' : ''), w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top + window.scrollY) });
  }

  // ٣) النص المقطوع: العنصر أوسع من نفسه ومفيش ellipsis ولا تمرير.
  const nodes = [...document.querySelectorAll('main *, [role=main] *')].filter((el) => !el.children.length);
  for (const el of nodes) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const clipsX = el.scrollWidth > el.clientWidth + 1;
    if (!clipsX) continue;
    const ell = cs.textOverflow === 'ellipsis';
    const scrolls = cs.overflowX === 'auto' || cs.overflowX === 'scroll';
    if (ell || scrolls) continue;
    const t = (el.textContent || '').replace(/\\s+/g, ' ').trim();
    if (!t) continue;
    out.clipped.push({ what: label(el), by: el.scrollWidth - el.clientWidth, text: t.slice(0, 40) });
  }

  out.text = (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 240);
  return out;
})()`;

const results = [];
for (const sc of SCREENS) {
  await send('Page.navigate', { url: `${SITE}${PREFIX}${sc.url}` });
  await sleep(3200);
  const { result } = await send('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
  const data = result?.value ?? {};
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
  const file = `${SHOT_DIR}/mobile-${sc.key}.png`;
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  results.push({ ...sc, ...data, file });
  console.log(`\n${sc.name} (${sc.url})`);
  console.log(`  عرض: ${data.vw} · scrollWidth: ${data.scrollW} · تمرير أفقي: ${data.overflowPx > 0 ? `${data.overflowPx}px ✗` : 'صفر ✓'}`);
  console.log(`  عناصر بتعدّي حد الشاشة: ${data.wider?.length ?? 0}`);
  for (const w of (data.wider ?? []).slice(0, 6)) console.log(`    - ${w.what} (${w.left}→${w.right})`);
  console.log(`  أهداف < ٤٤×٤٤: ${data.small?.length ?? 0}`);
  for (const s of (data.small ?? []).slice(0, 6)) console.log(`    - ${s.w}×${s.h} · ${s.what}`);
  console.log(`  نص مقطوع من غير ellipsis: ${data.clipped?.length ?? 0}`);
  for (const c of (data.clipped ?? []).slice(0, 6)) console.log(`    - ${c.by}px · ${c.what} «${c.text}»`);
}

// ---- اختبار الأداة نفسها: لازم تمسك كسر معروف، وإلا «صفر مشاكل» مش دليل ----
// على about:blank مش على شاشة التطبيق: أول ما جرّبته على /cases/ فشل، والسبب إن
// React بيعيد الرسم فيمسح العنصر المحقون قبل القياس. الاختبار لازم يكون معزول
// ومتكرر النتيجة، مش معتمد على توقيت صفحة حيّة.
await send('Page.navigate', { url: 'about:blank' });
await sleep(500);
// التنقّل بيلغي override المقاس، فبنعيده قبل الحقن. و`mobile: false` هنا مقصودة:
// على about:blank مفيش <meta viewport>، فمع mobile:true العرض التخطيطي بيرجع ٩٨٠
// والعنصر ٦٠٠px مابيبقاش «كسر» أصلًا — الاختبار كان بيفشل بسبب الإعداد مش الأداة.
await send('Emulation.setDeviceMetricsOverride', {
  width: WIDTH,
  height: HEIGHT,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(200);
await send('Runtime.evaluate', {
  expression: `(() => { const d = document.createElement('div'); d.id = 'selftest-wide'; d.style.cssText = 'width:600px;height:20px;background:red'; document.body.appendChild(d); return true; })()`,
});
await sleep(200);
const { result: selfRes } = await send('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
const self = selfRes?.value ?? {};
const selfOk = (self.wider?.length ?? 0) > 0;
console.log(`\nاختبار الأداة: عنصر ٦٠٠px محقون → ${selfOk ? 'اتمسك ✓' : 'ماتمسكش ✗ — القياس مش شغال'}`);
if (!selfOk) {
  chrome.kill();
  console.error('STOP: القياس مش بيمسك كسر معروف — الأرقام فوق مش دليل.');
  process.exit(1);
}

chrome.kill();
const summary = results.map((r) => ({
  screen: r.key,
  overflowPx: r.overflowPx,
  wider: r.wider?.length ?? 0,
  small: r.small?.length ?? 0,
  clipped: r.clipped?.length ?? 0,
  file: r.file,
}));
writeFileSync('/tmp/mobile-audit.json', JSON.stringify({ width: WIDTH, height: HEIGHT, results }, null, 1));
console.log('\nالملخص:', JSON.stringify(summary));
const broken = summary.filter((s) => s.overflowPx > 0 || s.wider > 0 || s.small > 0 || s.clipped > 0);
console.log(`\n${broken.length} من ${summary.length} شاشة فيها حاجة مكسورة على ${WIDTH}px.`);
process.exit(0);
