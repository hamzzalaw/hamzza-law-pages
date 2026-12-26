#!/usr/bin/env node
// الشبكة الضعيفة: حاجتين بيقعوا في العالم الحقيقي ومش بيقيسهم أي فحص عندنا.
//
//  ١) chunk مقطوع: الـHTML بيشاور على ملف JS اتشال أو مابوصلش → المستخدم بيشوف إيه؟
//     شاشة بيضا = عيب. لازم رسالة + إعادة تحميل.
//  ٢) Slow 3G + ٤× بطء معالج: المستخدم بيقعد يستنى قد إيه على كل شاشة، وهل فيه
//     مؤشر تحميل ولا شاشة فاضية بتوهمه إن مفيش بيانات.
//
// بيشتغل على نفس بنية الفحص: mock على ٨٤٤٤ وسايت على ٨٠٩٩ (run-network-audit.sh).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const SITE = process.env.SITE_URL ?? 'http://127.0.0.1:8099';
const PREFIX = '/hamzza-law-pages';
const SHOT_DIR = process.env.SHOT_DIR ?? '/downloads';
const PORT = Number(process.env.NET_PORT ?? 9367);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(SHOT_DIR, { recursive: true });

// مسار اختبار القطع **مش** من مسارات القياس. قبل كده كان على /cases، فكل الـJS
// بتاع /cases كان فشل لسه قبل ما يتقاس — يعني رقمها كان بيتقاس على شاشة اتكسرت
// للتو. أي قياس بيتأثر بخطوة قبله في نفس الجولة مش قياس.
const BLOCKED_ROUTE = process.env.BLOCKED_ROUTE ?? '/tasks/';

const SCREENS = [
  { key: 'login', name: 'الدخول', url: '/login/' },
  { key: 'cases', name: 'قايمة القضايا', url: '/cases/' },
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
    '--user-data-dir=/tmp/network-audit-profile',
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
  if (m.method === 'Fetch.requestPaused') {
    // كل طلب JS بنقطعه: بنرد بفشل شبكة، وده اللي بيحصل لما الـchunk مابيوصلش.
    if (/\/_next\/static\/.*\.js/.test(m.params.request.url)) {
      ws.send(JSON.stringify({ id: ++id, method: 'Fetch.failRequest', params: { requestId: m.params.requestId, errorReason: 'Failed' } }));
    } else {
      ws.send(JSON.stringify({ id: ++id, method: 'Fetch.continueRequest', params: { requestId: m.params.requestId } }));
    }
  }
});
const send = (method, params = {}) => {
  const n = ++id;
  ws.send(JSON.stringify({ id: n, method, params }));
  return new Promise((res, rej) => pending.set(n, { resolve: res, reject: rej }));
};
await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');

const state = async () => {
  const r = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `(() => {
      const esc = document.querySelector('.wait-escape');
      const cs = esc ? getComputedStyle(esc) : null;
      const escapeVisible = Boolean(esc) && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
      // نص المحتوى الحقيقي = الـinnerText من غير رسالة الانتظار. الرسالة بتظهر بعد ٨ ثواني
      // بـCSS، فلو حسبناها «محتوى» بنقيس وقت ظهورها مش وقت جاهزية الشاشة — وده كان
      // بيخلّي /cases يطلع «جاهز» عند ٨.٦ ثانية وهو لسه بيعرض رسالة انتظار.
      const prev = esc ? esc.style.display : null;
      if (esc) esc.style.display = 'none';
      const content = (document.body?.innerText || '').replace(/\\s+/g, ' ').trim();
      if (esc) esc.style.display = prev || '';
      const body = (document.body?.innerText || '').replace(/\\s+/g, ' ').trim();
      return JSON.stringify({
        textLen: body.length,
        contentLen: content.length,
        escapeVisible,
        text: content.slice(0, 200),
        skeletons: document.querySelectorAll('.ds-skel').length,
        empties: [...document.querySelectorAll('.ds-empty')].map((e) => (e.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60)),
      });
    })()`,
  });
  try {
    return JSON.parse(r.result?.value ?? '{}');
  } catch {
    return {};
  }
};

// ---- ١) chunk مقطوع ----
await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
await send('Page.navigate', { url: `${SITE}${PREFIX}${BLOCKED_ROUTE}` });
await sleep(6000);
// بنستنى أطول من سقف الانتظار (٨ ثواني) عشان نشوف هل الشاشة بتخرج بحالة ولا بتفضل معلّقة.
await sleep(9000);
const broken = await state();
const stuckHasEscape = await send('Runtime.evaluate', {
  returnByValue: true,
  expression: `(() => {
    const b = [...document.querySelectorAll('button, a')].find((x) => /إعادة تحميل/.test(x.textContent || '') && x.offsetParent !== null);
    const r = b ? b.getBoundingClientRect() : null;
    return JSON.stringify({ found: Boolean(b), h: r ? Math.round(r.height) : 0 });
  })()`,
});
let escape = {};
try {
  escape = JSON.parse(stuckHasEscape.result?.value ?? '{}');
} catch {}
const brokenShot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
writeFileSync(`${SHOT_DIR}/net-chunk-blocked.png`, Buffer.from(brokenShot.data, 'base64'));
await send('Fetch.disable');
// كاش نضيف قبل حلقة القياس: طلبات فشلت مش المفروض تفضل في الكاش تلوّث الأرقام.
await send('Network.clearBrowserCache');
await send('Page.navigate', { url: 'about:blank' });
await sleep(500);
console.log(`\n١) chunk مقطوع على ${BLOCKED_ROUTE}:`);
console.log(`  نص ظاهر: ${broken.textLen} حرف · skeleton: ${broken.skeletons} · شاشات فاضية: ${broken.empties?.length ?? 0}`);
console.log(`  اللي المستخدم شايفه: «${(broken.text || '(فاضي)').slice(0, 120)}»`);
console.log(`  مخرج للمستخدم: ${escape.found ? `زرار «إعادة تحميل» ${escape.h}px ✓` : 'مفيش ✗ — الشاشة بتستنى للأبد'}`);

// ---- ٢) Slow 3G + ٤× معالج ----
await send('Network.emulateNetworkConditions', {
  offline: false,
  latency: 400,
  downloadThroughput: (400 * 1024) / 8,
  uploadThroughput: (400 * 1024) / 8,
});
await send('Emulation.setCPUThrottlingRate', { rate: 4 });

const timings = [];
for (const sc of SCREENS) {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  const started = Date.now();
  await send('Page.navigate', { url: `${SITE}${PREFIX}${sc.url}` });
  // وقت أول محتوى حقيقي: نص في الصفحة + مفيش skeleton
  // معيارين، والفرق بينهم مقصود:
  //  - أي نص > ٦٠ حرف: ده بيلمس رسالة الانتظار نفسها، فمش دليل جاهزية.
  //  - محتوى حقيقي (من غير رسالة الانتظار) + مفيش skeleton: ده اللي بيتحسب.
  let tti = null;
  let ttiContent = null;
  let escapeAt = null;
  let last = null;
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    const s = await state();
    last = s;
    const t = Date.now() - started;
    if (escapeAt === null && s.escapeVisible) escapeAt = t;
    if (tti === null && (s.textLen ?? 0) > 60 && (s.skeletons ?? 0) === 0) tti = t;
    if ((s.contentLen ?? 0) > 60 && (s.skeletons ?? 0) === 0) {
      ttiContent = t;
      break;
    }
  }
  const nav = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `(() => { const n = performance.getEntriesByType('navigation')[0]; return JSON.stringify({ dcl: n ? Math.round(n.domContentLoadedEventEnd) : null, load: n ? Math.round(n.loadEventEnd) : null }); })()`,
  });
  let navData = {};
  try {
    navData = JSON.parse(nav.result?.value ?? '{}');
  } catch {}
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  writeFileSync(`${SHOT_DIR}/net-slow-${sc.key}.png`, Buffer.from(shot.data, 'base64'));
  timings.push({
    screen: sc.key,
    name: sc.name,
    ttiMs: tti,
    ttiContentMs: ttiContent,
    escapeVisibleAt: escapeAt,
    ...navData,
    textLen: last?.textLen ?? 0,
    contentLen: last?.contentLen ?? 0,
    skeletons: last?.skeletons ?? 0,
  });
  console.log(
    `\n${sc.name}: محتوى حقيقي ${ttiContent === null ? 'لسه مش جاهز بعد ٣٠ ثانية ✗' : `${(ttiContent / 1000).toFixed(1)} ثانية`}` +
      ` · «أي نص>٦٠» ${tti === null ? '—' : `${(tti / 1000).toFixed(1)}s`}` +
      ` · رسالة الانتظار ${escapeAt === null ? 'ماظهرتش' : `${(escapeAt / 1000).toFixed(1)}s`}` +
      ` · DCL ${navData.dcl}ms · load ${navData.load}ms · skeleton ${last?.skeletons ?? 0}`,
  );
}

writeFileSync('/tmp/network-audit.json', JSON.stringify({ broken, timings }, null, 1));
const notReady = timings.filter((t) => t.ttiContentMs === null).length;
console.log(
  `\nالملخص: chunk مقطوع → نص ${broken.textLen} حرف · مخرج ${escape.found ? 'موجود' : 'مفيش'} · ${notReady} من ${timings.length} شاشة محتواها ماجاش في ٣٠ ثانية` +
    ` · أبطأ محتوى ${Math.max(...timings.map((t) => t.ttiContentMs ?? 30000))}ms`,
);
chrome.kill();
if (!escape.found) {
  console.error('\n✗ chunk مقطوع: الشاشة بتستنى للأبد ومفيش زرار إعادة تحميل — انتظار بلا سقف ممنوع.');
  process.exit(1);
}
process.exit(0);
