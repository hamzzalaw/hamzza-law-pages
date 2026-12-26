#!/usr/bin/env node
// قياس تحميل شاشة واحدة على Slow 3G: كل طلب على حدة — حجمه، إمتى بدأ وخلص،
// إيه اللي وصل بعد الـDCL، وإيه اللي اتحمّل أكتر من مرة.
//
// الفرق عن audit-network.mjs: ده بيقيس «هل فيه مخرج» و«الشاشة جاهزة بعد قد إيه».
// ده بيجاوب «الوقت راح فين» — طلب طلب، بالبايت.
//
// بيقوم بالسيرفرين بنفسه (mock ٨٤٤٤ + سايت ٨٠٩٩) زي run-network-audit.sh.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, statSync } from 'node:fs';
import { createConnection } from 'node:net';

const SITE = process.env.SITE_URL ?? 'http://127.0.0.1:8099';
const PREFIX = process.env.PREFIX ?? '/hamzza-law-pages';
const REMOTE = process.env.REMOTE === '1';
const SCREEN = process.env.SCREEN ?? '/cases/';
const PORT = Number(process.env.MEASURE_PORT ?? 9368);
const SITE_PORT = Number(process.env.SITE_PORT ?? 8099);
const MOCK_PORT = Number(process.env.MOCK_PORT ?? 8444);
const SHOT_DIR = process.env.SHOT_DIR ?? '/downloads';
const REPO = process.cwd();
const OUT = `${REPO}/out`;
mkdirSync(SHOT_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portBusy = (p) =>
  new Promise((res) => {
    const s = createConnection({ host: '127.0.0.1', port: p }, () => {
      s.end();
      res(true);
    });
    s.on('error', () => res(false));
  });

for (const p of REMOTE ? [] : [SITE_PORT, MOCK_PORT]) {
  if (await portBusy(p)) {
    console.error(`STOP: البورت ${p} مشغول — سيب الفحص التاني يخلص`);
    process.exit(1);
  }
}

const mock = REMOTE
  ? null
  : spawn('python3', [`${REPO}/scripts/error-states/mock-api.py`, String(MOCK_PORT)], {
      env: { ...process.env, MOCK_MODE: 'data' },
      stdio: 'ignore',
    });
const site = REMOTE
  ? null
  : spawn('python3', [`${REPO}/scripts/error-states/serve-prefix.py`, OUT, PREFIX, String(SITE_PORT)], { stdio: 'ignore' });
const cleanupServers = () => {
  mock?.kill();
  site?.kill();
};
process.on('exit', cleanupServers);

const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    ...(REMOTE ? [] : ['--host-resolver-rules=MAP hamzza-law.info-hamzzalaw.workers.dev 127.0.0.1:8444']),
    '--ignore-certificate-errors',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/measure-cases-profile',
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
  chrome.kill();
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
const reqs = new Map();
const order = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    if (m.error) reject(new Error(JSON.stringify(m.error)));
    else resolve(m.result);
    return;
  }
  const p = m.params;
  if (m.method === 'Network.requestWillBeSent') {
    if (!reqs.has(p.requestId)) {
      order.push(p.requestId);
      reqs.set(p.requestId, {
        id: p.requestId,
        url: p.request.url,
        method: p.request.method,
        type: p.type,
        initiator: p.initiator?.type ?? null,
        tStart: p.timestamp * 1000,
        redirects: 0,
      });
    } else {
      const r = reqs.get(p.requestId);
      if (p.redirectResponse) r.redirects = (r.redirects ?? 0) + 1;
      r.url = p.request.url;
    }
  } else if (m.method === 'Network.responseReceived') {
    const r = reqs.get(p.requestId);
    if (r) {
      r.status = p.response.status;
      r.mime = p.response.mimeType;
      r.fromDiskCache = p.response.fromDiskCache ?? false;
      r.fromServiceWorker = p.response.fromServiceWorker ?? false;
      r.contentLength = Number(p.response.headers?.['content-length'] ?? p.response.headers?.['Content-Length'] ?? 0) || null;
      r.encodedBodyLength = p.response.encodedDataLength ?? null;
      r.protocol = p.response.protocol ?? null;
      r.encoding = p.response.headers?.['content-encoding'] ?? p.response.headers?.['Content-Encoding'] ?? null;
      r.tResp = p.timestamp * 1000;
    }
  } else if (m.method === 'Network.loadingFinished') {
    const r = reqs.get(p.requestId);
    if (r) {
      r.tEnd = p.timestamp * 1000;
      r.bytes = p.encodedDataLength;
    }
  } else if (m.method === 'Network.loadingFailed') {
    const r = reqs.get(p.requestId);
    if (r) {
      r.failed = p.errorText;
      r.tEnd = p.timestamp * 1000;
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
await send('Network.setCacheDisabled', { cacheDisabled: true });
// نفس ظروف audit-network: Slow 3G + ٤× بطء معالج.
await send('Network.emulateNetworkConditions', {
  offline: false,
  latency: 400,
  downloadThroughput: (400 * 1024) / 8,
  uploadThroughput: (400 * 1024) / 8,
});
await send('Emulation.setCPUThrottlingRate', { rate: 4 });

const state = async () => {
  const r = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `(() => {
      const esc = document.querySelector('.wait-escape');
      const cs = esc ? getComputedStyle(esc) : null;
      const escapeVisible = Boolean(esc) && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
      // نص المحتوى الحقيقي = الـinnerText من غير رسالة الانتظار. الرسالة بتظهر بعد ٨ ثواني
      // بـCSS، فلو حسبناها «محتوى» بنقيس وقت ظهورها مش وقت جاهزية الشاشة.
      const prev = esc ? esc.style.display : null;
      if (esc) esc.style.display = 'none';
      const content = (document.body?.innerText || '').replace(/\\s+/g, ' ').trim();
      if (esc) esc.style.display = prev || '';
      return JSON.stringify({
        textLen: (document.body?.innerText || '').replace(/\\s+/g, ' ').trim().length,
        contentLen: content.length,
        content: content.slice(0, 120),
        skeletons: document.querySelectorAll('.ds-skel').length,
        escapeVisible,
      });
    })()`,
  });
  try {
    return JSON.parse(r.result?.value ?? '{}');
  } catch {
    return {};
  }
};

if (process.env.WARM === '1') {
  // زيارة أولى تسخّن الكاش، بعدين نقيس الزيارة التانية — عشان نفرّق «أول زيارة» من «زيارة متكررة».
  await send('Page.navigate', { url: `${SITE}${PREFIX}${SCREEN}` });
  await sleep(25000);
  reqs.clear();
  order.length = 0;
}

const started = Date.now();
await send('Page.navigate', { url: `${SITE}${PREFIX}${SCREEN}` });
let tti = null; // المعيار القديم: أي نص > ٦٠ حرف (بيتحقق برسالة الانتظار)
let ttiContent = null; // المعيار الصح: نص المحتوى الحقيقي من غير رسالة الانتظار
let escapeAt = null;
let last = null;
for (let i = 0; i < 160; i++) {
  await sleep(250);
  const s = await state();
  last = s;
  const t = Date.now() - started;
  if (escapeAt === null && s.escapeVisible) escapeAt = t;
  if (tti === null && (s.textLen ?? 0) > 60 && (s.skeletons ?? 0) === 0) tti = t;
  if (ttiContent === null && (s.contentLen ?? 0) > 60 && (s.skeletons ?? 0) === 0) ttiContent = t;
  if (ttiContent !== null && tti !== null && escapeAt !== null) break;
}
// نستنى لحد ما كل الطلبات تخلص (سقف ٢٥ ثانية) — القياس المقطوع بيخفي الطلبات اللي لسه شغالة.
const idleCap = Date.now() + 25000;
let quiet = 0;
for (;;) {
  await sleep(250);
  const open = order.map((k) => reqs.get(k)).filter((r) => r.tEnd === undefined).length;
  quiet = open === 0 ? quiet + 1 : 0;
  if (quiet >= 4 || Date.now() > idleCap) break;
}
const nav = await send('Runtime.evaluate', {
  returnByValue: true,
  expression: `(() => {
    const n = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByType('paint').find((e) => e.name === 'first-contentful-paint');
    return JSON.stringify({
      dcl: n ? Math.round(n.domContentLoadedEventEnd) : null,
      load: n ? Math.round(n.loadEventEnd) : null,
      responseEnd: n ? Math.round(n.responseEnd) : null,
      fcp: fcp ? Math.round(fcp.startTime) : null,
    });
  })()`,
});
let navData = {};
try {
  navData = JSON.parse(nav.result?.value ?? '{}');
} catch {}
const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
writeFileSync(`${SHOT_DIR}/measure-${SCREEN.replace(/\//g, '-').replace(/^-|-$/g, '') || 'root'}.png`, Buffer.from(shot.data, 'base64'));
chrome.kill();

const list = order.map((k) => reqs.get(k));
const t0 = Math.min(...list.map((r) => r.tStart));
const rows = list.map((r) => ({
  url: r.url.replace(`${SITE}${PREFIX}`, ''),
  type: r.type,
  initiator: r.initiator,
  status: r.status ?? null,
  bytes: r.bytes ?? null,
  contentLength: r.contentLength,
  encoding: r.encoding ?? null,
  startMs: Math.round(r.tStart - t0),
  endMs: r.tEnd ? Math.round(r.tEnd - t0) : null,
  durMs: r.tEnd ? Math.round(r.tEnd - r.tStart) : null,
  afterDcl: navData.dcl !== null && navData.dcl !== undefined ? r.tStart - t0 > navData.dcl : null,
  beforeFcp: navData.fcp ? r.tEnd !== undefined && r.tEnd - t0 <= navData.fcp : null,
  beforeContent: tti !== null ? r.tEnd !== undefined && r.tEnd - t0 <= tti : null,
  cache: r.fromDiskCache ? 'disk' : r.fromServiceWorker ? 'sw' : null,
  failed: r.failed ?? null,
  redirects: r.redirects,
  // حجم الملف على القرص — بيتطبع جنب اللي على السلك. عمود واحد اسمه «الحجم»
  // هو اللي خلّى ٢١١ KB على السلك تتحسب ٦٧٦ KB (السيرفر المحلي ماكانش بيضغط).
  raw: (() => {
    try {
      return statSync(`${OUT}${r.url.replace(`${SITE}${PREFIX}`, '')}`).size;
    } catch {
      return null;
    }
  })(),
}));

const byType = {};
for (const r of rows) {
  const k = r.type || 'Other';
  byType[k] = byType[k] ?? { count: 0, bytes: 0 };
  byType[k].count++;
  byType[k].bytes += r.bytes ?? 0;
}
const dupes = {};
for (const r of rows) {
  const key = r.url.split('?')[0];
  dupes[key] = dupes[key] ?? { count: 0, bytes: 0, urls: new Set() };
  dupes[key].count++;
  dupes[key].bytes += r.bytes ?? 0;
  dupes[key].urls.add(r.url);
}
const repeated = Object.entries(dupes)
  .filter(([, v]) => v.count > 1)
  .map(([k, v]) => ({ url: k, count: v.count, distinctUrls: v.urls.size, bytes: v.bytes }))
  .sort((a, b) => b.bytes - a.bytes);

const after = rows.filter((r) => r.afterDcl);
const beforePaint = rows.filter((r) => r.beforeFcp === true);
const beforeContent = rows.filter((r) => r.beforeContent === true);
// chunks بتاعة مسارات تانية: اسم المسار بيبان في مسار الـpage chunk
const routeOf = (u) => {
  const m = /chunks\/app\/\(app\)\/([^/]+)\/page-/.exec(u);
  return m ? m[1] : null;
};
const foreignRoutes = rows.filter((r) => routeOf(r.url) && routeOf(r.url) !== 'cases');
const totalBytes = rows.reduce((s, r) => s + (r.bytes ?? 0), 0);
const totalRaw = rows.reduce((s, r) => s + (r.raw ?? 0), 0);
const afterBytes = after.reduce((s, r) => s + (r.bytes ?? 0), 0);

const report = {
  screen: SCREEN,
  dcl: navData.dcl,
  load: navData.load,
  responseEnd: navData.responseEnd,
  ttiMs: tti,
  ttiContentMs: ttiContent,
  escapeVisibleAt: escapeAt,
  requests: rows.length,
  totalBytes,
  totalRaw,
  afterDcl: { count: after.length, bytes: afterBytes },
  byType,
  repeated,
  rows,
  finalState: last,
};
writeFileSync('/tmp/measure-cases.json', JSON.stringify(report, null, 1));

const kb = (n) => (n === null || n === undefined ? '?' : `${(n / 1024).toFixed(1)}KB`);
console.log(`\nشاشة ${SCREEN} · Slow 3G (400ms, 400kbps) + معالج ×٤ · كاش مقفول`);
console.log(`DCL ${navData.dcl}ms · load ${navData.load}ms`);
console.log(
  `TTI بالمعيار القديم (أي نص>٦٠) ${tti === null ? '—' : `${tti}ms`} · رسالة الانتظار ظهرت عند ${escapeAt === null ? '—' : `${escapeAt}ms`}`,
);
console.log(`TTI بمحتوى حقيقي ${ttiContent === null ? 'لسه مش جاهز' : `${ttiContent}ms`}`);
const protos = {};
for (const r of rows) protos[r.protocol ?? '?'] = (protos[r.protocol ?? '?'] ?? 0) + 1;
const encs = {};
for (const r of rows) encs[r.encoding ?? 'none'] = (encs[r.encoding ?? 'none'] ?? 0) + 1;
console.log(`بروتوكول: ${JSON.stringify(protos)} · ترميز: ${JSON.stringify(encs)}`);
console.log(
  `طلبات: ${rows.length} · على السلك ${kb(totalBytes)} · خام ${kb(totalRaw)} (${totalRaw ? (totalBytes / totalRaw).toFixed(2) : '?'}×)`,
);
console.log(`بعد الـDCL: ${after.length} طلب / ${kb(afterBytes)}`);
console.log(
  `قبل أول رسم (FCP ${navData.fcp ?? '—'}ms): ${beforePaint.length} طلب / ${kb(beforePaint.reduce((x, y) => x + (y.bytes ?? 0), 0))}` +
    ` · قبل أول محتوى حقيقي: ${beforeContent.length} طلب / ${kb(beforeContent.reduce((x, y) => x + (y.bytes ?? 0), 0))}`,
);
if (foreignRoutes.length) {
  console.log('\nchunks بتاعة مسارات تانية اتحمّلت على /cases:');
  for (const r of foreignRoutes) console.log(`  ${kb(r.bytes).padStart(9)} · ${routeOf(r.url)} · ${r.url}`);
}
console.log(`\nبالنوع:`);
for (const [k, v] of Object.entries(byType).sort((a, b) => b[1].bytes - a[1].bytes)) console.log(`  ${k}: ${v.count} طلب · ${kb(v.bytes)}`);
if (repeated.length) {
  console.log('\nمكرر (نفس المسار أكتر من مرة):');
  for (const r of repeated.slice(0, 10)) console.log(`  ${r.url} ×${r.count} (${r.distinctUrls} رابط مختلف) · ${kb(r.bytes)}`);
} else {
  console.log('\nمفيش مسار اتحمّل أكتر من مرة.');
}
const unfinished = rows.filter((r) => r.endMs === null);
if (unfinished.length) {
  console.log(`\nلسه مخلصش في نهاية القياس: ${unfinished.length}`);
  for (const r of unfinished) console.log(`  ${r.type} · ${r.url}${r.failed ? ` · فشل: ${r.failed}` : ''}`);
}
console.log('\nأكبر ١٥ طلب:');
for (const r of rows
  .slice()
  .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0))
  .slice(0, 15)) {
  console.log(`  ${kb(r.bytes).padStart(9)} · ${String(r.startMs).padStart(6)}→${String(r.endMs).padStart(6)}ms · ${r.type} · ${r.url}`);
}
console.log('\nالترتيب الزمني (أول ٣٠):');
for (const r of rows
  .slice()
  .sort((a, b) => a.startMs - b.startMs)
  .slice(0, 30)) {
  console.log(
    `  ${String(r.startMs).padStart(6)}→${String(r.endMs).padStart(6)}ms · ${kb(r.bytes).padStart(9)} · ${r.type} · ${r.url}${r.afterDcl ? ' [بعد DCL]' : ''}`,
  );
}
process.exit(0);
