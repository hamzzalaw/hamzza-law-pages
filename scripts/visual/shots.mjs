// Screenshots of every screen in light and dark, against mock API responses.
//
// One origin, so there is no CORS to fight: this server answers /api/** from
// the fixtures, serves a config.json that points the app at itself, and serves
// everything else out of ./out. The app reads its API URL from config.json at
// runtime (lib/api.ts), so nothing is rebuilt and ./out is not touched.
// The session token and theme are injected with
// Page.addScriptToEvaluateOnNewDocument, before the app's first line runs.
//
//   npm run shots
//   npm run shots -- --screens admin/access --themes dark
//   npm run shots -- --modes data,empty,error
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, existsSync, readFileSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..');
const OUT = join(REPO, 'out');
const SHOTS = join(HERE, 'shots');
const FIXTURES = join(REPO, 'scripts', 'error-states', 'fixtures');
const missingFixtures = [];
let refusedShots = 0;
const syntheticPaths = [];
const WEB_PORT = 8099;
const CDP_PORT = 9222;

import { SCREENS } from './screens.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : (process.argv[i + 1] ?? fallback);
};
const screens = arg('screens', SCREENS.join(',')).split(',').filter(Boolean);
// --fail /api/cases: المسار ده بس بيرجّع 500 والباقي شغال. الوضع `partial`
// كان مربوط بـholidays/proposed، فحالة «القضايا ماجتش والمستندات جت» مكانتش
// تتشاف خالص — وهي الحالة اللي الشاشة بتخترع فيها «مفيش قضايا».
const FAIL = (arg('fail', '') || '')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);
const themes = arg('themes', 'dark,light').split(',');
const modes = arg('modes', 'data').split(',');
const width = Number(arg('width', '1440'));
// --probe: بدل اللقطات، بيفتح probe.html لكل شاشة ويطبع nums/boxes ويخرج 1 لو فيه ادعاء.
const PROBE = process.argv.includes('--probe');
// --motion: بيقيس مدة كل انتقال، ووقت أول رقم بيوصل للشاشة — بالحركة الجديدة
// وبالحركة القديمة (CSS محقون) — عشان المقارنة تبقى رقم مش إحساس.
const MOTION = process.argv.includes('--motion');
// --reduced: بيشغّل الصفحة وprefers-reduced-motion: reduce مفعّل، عشان نتأكد
// إن الحركة بتقف فعلاً مش بس فيه قاعدة في الـCSS.
const REDUCED = process.argv.includes('--reduced');
// --sheet: بيفتح أول نافذة على الشاشة، بيقيس حركة الفتح، بيقفلها، وبيقيس حركة
// القفل — وبيتأكد إنها اختفت بعد المدة. القفل اللي مش متحرك = نافذة معلّقة.
const SHEET = process.argv.includes('--sheet');
// --focus: بيدوس Tab على الشاشة وبيشوف كل عنصر بياخد تركيز — وبيبلغ عن أي
// واحد بياخده من غير حلقة باينة. التركيز بالكيبورد مش رفاهية.
const FOCUS = process.argv.includes('--focus');
// --palette: لوحة الأوامر بتتفتح بـCtrl+K مش بزرار، فليها فحصها.
const PALETTE = process.argv.includes('--palette');
// --shot-dialog: بيفتح لوحة الأوامر ويصوّرها مفتوحة — الحركة بتتقاس، والشكل
// لازم يتشاف كمان.
const SHOT_DIALOG = process.argv.includes('--shot-dialog');
// --nav: تنقّل حقيقي بين شاشتين (push) — انتقال الصفحة لازم يلعب مع كل تنقّل،
// مش مع أول تحميل بس.
const NAV = process.argv.includes('--nav');
// --click "نص الزرار": بيدوس على أول عنصر نصّه مطابق قبل اللقطة، عشان الحالات
// اللي ورا تابي أو شيت (تقارير مالية، شيت مستخدم جديد) تتشوف بدل ما تفضل «غير مقاسة».
// --click "أ|ب": سلسلة دوسات بالترتيب. حالة زي «افتح الشيت ثم ابعت الفورم فاضي»
// مكانتش تتشوف بضغطة واحدة، وأي رسالة تحقق بتظهر ورا المودال كانت هتفضل مخفية.
const CLICKS = arg('click', '')
  .split('|')
  .map((x) => x.trim())
  .filter(Boolean);
const CLICK = CLICKS.join(' · ');
// اسم اللقطة مش ممكن يكون النص العربي نفسه (بيتشال كله في التنضيف)، فبيتاخد
// من --click-name، ولو مفيش بيبقى hash قصير عشان اللقطات ما تدوسش على بعض.
const CLICK_NAME = (() => {
  if (!CLICK) return '';
  const named = arg('click-name', '');
  if (named) return named.replace(/[^A-Za-z0-9_-]/g, '-');
  const latin = CLICK.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (latin) return latin;
  let h = 0;
  for (const ch of CLICK) h = (h * 31 + ch.codePointAt(0)) % 99991;
  return `c${h}`;
})();
// --scroll-to "نص": بينزّل العنصر ده لنص الشاشة قبل اللقطة. الحالات اللي تحت
// الطية (زي لوحة أرشفة القضية في آخر cases/view) مكانتش تتشوف خالص، واللقطة
// اللي بتاخد أعلى الصفحة بتقول «شفت الشاشة» وهي ما شافتش الحالة.
const SCROLL_TO = arg('scroll-to', '');
const SCROLL_Y = Number(arg('scroll-y', '0')) || 0;
const SCROLL_NAME = (() => {
  if (!SCROLL_TO) return '';
  const named = arg('scroll-name', '');
  if (named) return named.replace(/[^A-Za-z0-9_-]/g, '-');
  const latin = SCROLL_TO.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (latin) return latin;
  let h = 0;
  for (const ch of SCROLL_TO) h = (h * 31 + ch.codePointAt(0)) % 99991;
  return `s${h}`;
})();
// --hover: hover حقيقي بفأرة مش تخمين من CSS — بيقيس اللي بيتغيّر فعلاً ومدة
// الانتقال. عنصر بيقول «قابل للضغط» ومش بيبان إنه كده = عيب.
const HOVER = process.argv.includes('--hover');
// --page: يصوّر صفحة عيّنة من scripts/visual (زي tokens.html) في الوضعين.
const PAGE = arg('page', null);
// --drawer: جهة الـdrawer في RTL — لازم تفتح من اليمين.
const DRAWER = process.argv.includes('--drawer');
// --query: باراميترات على المسار نفسه (زي reset?token=…).
const QUERY = arg('query', '');
// --form: بيملّي الحقول ويبعت الفورم قبل اللقطة، عشان حالة النجاح والخطأ تتصوّر.
const FORM = process.argv.includes('--form');
// --file-input: بيختار ملف حقيقي في أول حقل ملف وبيقيس اللي بعده في الـDOM.
// العيب اللي بيمسكه: زرار «رفع» بيختفي بعد اختيار الملف، فالمستخدم مش عارف يكمّل.
const FILE_INPUT = process.argv.includes('--file-input');
// --date-probe: بيكتب تاريخ بصيغة يوم/شهر/سنة في أول حقل تاريخ وبيقيس هل الفورم
// اتمنع فعلاً. العيب: تحذير «التاريخ مش صحيح» والبند بيتحفظ بتاريخ فاضي.
const DATE_PROBE = process.argv.includes('--date-probe');
// --path-probe: بيطبع المسار النهائي بعد التحميل — بيكشف تحويل حارس الجلسة
// لصفحة عامة (زي /sign?token= اللي كانت بتروح /login).
const PATH_PROBE = process.argv.includes('--path-probe');
// --measure: بيطبع عرض السايدبار وعناوين المجموعات من الـDOM — عشان «العنوان مش
// موجود» يبقى رقم مش إحساس.
const MEASURE = process.argv.includes('--measure');
const chrome = process.env.CHROME || 'google-chrome';

if (!existsSync(OUT)) {
  console.error('مفيش ./out — شغّل npm run build الأول.');
  process.exit(1);
}
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let probeFailed = 0;
let notFoundShots = 0;
let clickMissed = 0;
let scrollMissed = 0;

const keyFor = (path) =>
  path
    .replace(/^\/api/, '')
    .replace(/^\//, '')
    .replace(/\/$/, '')
    .replace(/[/]/g, '__')
    .replace(/[^A-Za-z0-9_.-]/g, '_') || 'root';

function respond(mode, method, url) {
  const path = new URL(url, 'http://x').pathname;
  // The app sends Authorization, so every call is preceded by a preflight. If
  // that preflight is not answered with the right headers the browser blocks
  // the real request and the screen sits on its spinner forever.
  if (method === 'OPTIONS') return { status: 204, body: null };
  // شاشة تعيين كلمة المرور: الوضع الافتراضي نجاح، ووضع error بيرجّع نفس رسالة
  // الـAPI الحقيقي للتوكن المنتهي/المستخدم (اتأكدت منها من الـWorker الحي).
  if (path === '/api/auth/reset') {
    return mode === 'error'
      ? { status: 400, body: { message: 'الرابط غير صالح أو انتهت صلاحيته — اطلب رابط جديد' } }
      : { status: 200, body: { ok: true } };
  }
  if (path === '/api/auth/me') return { status: 200, body: JSON.parse(readFileSync(join(FIXTURES, '_me.json'), 'utf8')) };
  if (FAIL.some((p) => path === p || path.startsWith(`${p}?`))) {
    return { status: 500, body: { message: 'تعذّر تحميل البيانات — خطأ تجريبي' } };
  }
  if (mode === 'partial' && path.startsWith('/api/holidays/proposed')) return { status: 500, body: { message: 'تعذّر تحميل المقترحة' } };
  // كان بيستثني كل `/api/auth` فشاشات زي two-factor وaccount/security وadmin/devices
  // مكانتش بتشوف خطأ أبدًا في وضع الخطأ — فحص بيدي ✓ على مسار خطأ ماتجربش.
  // الاستثناء الحقيقي هو `/api/auth/me` بس (من غيره مفيش شِل يترسم).
  if (mode === 'error' && !path.startsWith('/api/auth/me')) return { status: 500, body: { message: 'تعذّر تحميل البيانات — خطأ تجريبي' } };
  const f = join(FIXTURES, keyFor(path) + '.json');
  if (existsSync(f)) {
    let obj = JSON.parse(readFileSync(f, 'utf8'));
    if (obj && obj._synthetic === true) syntheticPaths.push(path);
    // الـfixture ممكن يقول حالة HTTP غير 200: رد خطأ من الخادم (زي 409 أرشفة قضية)
    // ليه جسم معروف، ورد 500 عام مش بيعيده. `_status` بيتشال قبل ما الجسم يوصل للتطبيق.
    let status = 200;
    if (obj && typeof obj === 'object' && typeof obj._status === 'number') {
      status = obj._status;
      const { _status, ...rest } = obj;
      obj = rest;
    }
    if (status !== 200) return { status, body: obj };
    // مسار بيرجّع مصفوفة مباشرة (زي /api/auth/security/devices و/api/users/deleted):
    // وضع «فاضي» مكانش بيفضّيها، فالحالة الفاضية على الشاشات دي ماتقاستش أبدًا.
    if (mode === 'empty' && Array.isArray(obj)) return { status: 200, body: [] };
    if (mode === 'empty' && obj && typeof obj === 'object' && Array.isArray(obj.items)) {
      // «فاضي» لازم يفضّي العدادات كمان، وإلا الشريحة بتقول ٣ والقايمة فاضية.
      obj = { ...obj, items: [] };
      if (typeof obj.total === 'number') obj.total = 0;
      if (obj.counters && typeof obj.counters === 'object') {
        obj.counters = Object.fromEntries(Object.entries(obj.counters).map(([k, v]) => [k, typeof v === 'number' ? 0 : v]));
      }
    }
    return { status: 200, body: obj };
  }
  // مسار من غير fixture: الهارنس بيرد [] عشان الشاشة تفضل شغالة، لكن الرد ده
  // مش من الخادم — وشاشة بتقرا `items` هتعرض «مفيش بيانات» وهي مش عارفة حاجة.
  // السطر ده بيفضل في اللوج عشان الرد الكداب ما يعديش صامت.
  missingFixtures.push(`${method} ${path}`);
  console.log(`[api] ${method} ${path} -> NO FIXTURE (الهارنس رد [] مكان الخادم)`);
  return { status: 200, body: method === 'GET' ? [] : { ok: true } };
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain',
};
let currentMode = 'data';

const web = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  // The export is built for a GitHub Pages project path, so every URL starts
  // with it. The harness serves the same files at the root instead.
  const BASE = '/hamzza-law-pages';
  const raw = decodeURIComponent(url.pathname);
  const path = raw.startsWith(BASE) ? raw.slice(BASE.length) || '/' : raw;

  // Same origin as the page: no preflight, no allow-origin headers, no
  // interception. This is the whole point of serving both from one port.
  if (path.startsWith('/api/')) {
    const { status, body } = respond(currentMode, req.method, req.url);
    process.stderr.write(`[api] ${req.method} ${path} -> ${status}\n`);
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(body === null ? '' : JSON.stringify(body));
    return;
  }

  // Point the app at this server. Without this it reads the exported
  // config.json and calls the real Worker from the page, which is cross-origin
  // and needs a session we do not have.
  if (path === '/config.json') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ apiUrl: `http://127.0.0.1:${WEB_PORT}/api` }));
    return;
  }

  // The export is built for a GitHub Pages project path, so every asset URL
  // starts with it. The harness serves the same files at the root instead.
  let file = join(OUT, path);
  try {
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
  } catch {
    process.stderr.write(`[server] 404 ${path}\n`);
    res.writeHead(404).end('not found');
  }
});
web.listen(WEB_PORT);

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const h of this.handlers.get(msg.method) ?? []) h(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  return new Cdp(ws);
}

const browser = spawn(
  chrome,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--disable-extensions',
    '--mute-audio',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${join(HERE, '.profile')}`,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);
browser.stderr.on('data', (d) => {
  const s = String(d);
  if (/error|fail/i.test(s)) process.stderr.write(s);
});

let version;
for (let i = 0; i < 40 && !version; i++) {
  await sleep(250);
  try {
    version = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`)).json();
  } catch {}
}
if (!version) {
  console.error('كروم مش فتح بورت التصحيح');
  browser.kill();
  web.close();
  process.exit(1);
}

const OLD = process.env.OLD_MOTION === '1';
const motionRows = [];
const sheetRows = [];
const focusRows = [];
try {
  for (const mode of modes) {
    for (const theme of themes) {
      currentMode = mode;
      for (const screen of screens) {
        const target = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, { method: 'PUT' })).json();
        const cdp = await connect(target.webSocketDebuggerUrl);
        cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
          const { status, body } = respond(mode, request.method, request.url);
          await cdp
            .send('Fetch.fulfillRequest', {
              requestId,
              responseCode: status,
              responseHeaders: [
                { name: 'content-type', value: 'application/json; charset=utf-8' },
                { name: 'access-control-allow-origin', value: '*' },
                { name: 'access-control-allow-headers', value: '*' },
                { name: 'access-control-allow-methods', value: 'GET,POST,PATCH,PUT,DELETE,OPTIONS' },
              ],
              body: Buffer.from(JSON.stringify(body ?? {}), 'utf8').toString('base64'),
            })
            .catch(() => {});
        });

        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');
        await cdp.send('Network.enable');
        const log = (tag, msg) => process.stderr.write(`[${screen}] ${tag} ${msg}\n`);
        cdp.on('Runtime.consoleAPICalled', ({ type, args }) =>
          log('console.' + type, args.map((a) => a.value ?? a.description ?? a.type).join(' ')),
        );
        cdp.on('Runtime.exceptionThrown', ({ exceptionDetails }) =>
          log('EXCEPTION', exceptionDetails.exception?.description ?? exceptionDetails.text),
        );
        cdp.on('Network.loadingFailed', ({ requestId, errorText, blockedReason }) =>
          log('loadingFailed', `${requestId} ${errorText} ${blockedReason ?? ''}`),
        );
        cdp.on('Page.frameNavigated', ({ frame }) => {
          if (!frame.parentId) log('navigated', frame.url);
        });
        if (NAV) {
          await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
            source: `window.__navAnim=null;document.addEventListener('DOMContentLoaded',function(){setTimeout(function(){var el=document.querySelector('[class*="page-enter"]');if(!el)return;var cs=getComputedStyle(el);window.__navAnim={anim:cs.animationName+' '+cs.animationDuration,running:el.getAnimations?el.getAnimations().length:-1};},60);});`,
          });
        }
        if (REDUCED) {
          await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        }
        await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 2400, deviceScaleFactor: 1, mobile: false });
        await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
          source: `try{localStorage.setItem('hl_token','mock-session');localStorage.setItem('hl_theme','${theme}');}catch(e){}`,
        });
        if (MOTION) {
          // أول فريم يكون فيه رقم مقروء جوّه <main>: الشفافية الفعلية ≥ 0.5
          const t2d = [
            'window.__t2d=null;',
            '(function loop(){',
            '  try{',
            "    var m=document.querySelector('main');",
            '    if(m){',
            '      var w=document.createTreeWalker(m,NodeFilter.SHOW_TEXT),n;',
            '      while((n=w.nextNode())){',
            "        if(/[0-9\u0660-\u0669]/.test(n.nodeValue||'')){",
            '          var op=1,cur=n.parentElement;',
            '          while(cur){op=Math.min(op,parseFloat(getComputedStyle(cur).opacity)||0);cur=cur.parentElement;}',
            '          if(op>=0.5){window.__t2d=Math.round(performance.now());return;}',
            '        }',
            '      }',
            '    }',
            '  }catch(e){}',
            '  requestAnimationFrame(loop);',
            '})();',
          ].join('\n');
          await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: t2d });
          if (OLD) {
            // الحركة القديمة: .page ٣٨٠ms + تأخير الصفوف لحد ٤٨٠ms + ٣٤٠ms
            const oldCss =
              '@keyframes _oldFadeUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
              '[class*="ui_page"]{animation:_oldFadeUp 380ms cubic-bezier(.16,1,.3,1) both !important}' +
              '[class*="ui_rowCard"]{animation:_oldFadeUp 340ms cubic-bezier(.16,1,.3,1) both !important}' +
              Array.from({ length: 9 }, (_, i) => `[class*="ui_rowCard"]:nth-child(${i + 1}){animation-delay:${i * 60}ms !important}`).join(
                '',
              );
            await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
              source: `document.addEventListener('DOMContentLoaded',function(){var s=document.createElement('style');s.textContent=${JSON.stringify(oldCss)};document.head.appendChild(s);});`,
            });
          }
        }
        const loaded = new Promise((res) => cdp.on('Page.loadEventFired', res));
        const target_ = PAGE
          ? `http://127.0.0.1:${WEB_PORT}/hamzza-law-pages/${PAGE}`
          : PROBE
            ? `http://127.0.0.1:${WEB_PORT}/hamzza-law-pages/__states.html?r=${encodeURIComponent(screen)}&w=${width}&h=800`
            : `http://127.0.0.1:${WEB_PORT}/hamzza-law-pages/${screen}/${QUERY ? `?${QUERY}` : ''}`;
        const missingBefore = missingFixtures.length;
        const synthBefore = syntheticPaths.length;
        await cdp.send('Page.navigate', { url: target_ });
        await Promise.race([loaded, sleep(12000)]);
        await sleep(1800);

        if (PATH_PROBE) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: 'JSON.stringify({ path: location.pathname, search: location.search })',
          });
          console.log(`${screen.padEnd(16)} مسار ${result.value}`);
        }

        if (DATE_PROBE) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const inp = [...document.querySelectorAll('input')].find((i) => /^\\d{4}\\/\\d{2}\\/\\d{2}$/.test(i.value) || i.placeholder === '2026/12/19');
              if (!inp) return JSON.stringify({ found: false });
              const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              inp.focus();
              set.call(inp, '22/12/2026');
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              inp.dispatchEvent(new Event('blur', { bubbles: true }));
              const form = inp.closest('form');
              return JSON.stringify({
                found: true,
                shown: inp.value,
                invalid: !inp.checkValidity(),
                message: inp.validationMessage,
                formBlocked: form ? !form.checkValidity() : null,
              });
            })()`,
          });
          console.log(`${screen.padEnd(16)} تاريخ ${result.value}`);
          await sleep(600);
        }

        if (FILE_INPUT) {
          const file = '/tmp/probe-upload.pdf';
          try {
            const { root } = await cdp.send('DOM.getDocument');
            const { nodeId } = await cdp.send('DOM.querySelector', {
              nodeId: root.nodeId,
              selector: 'input[type=file]',
            });
            if (!nodeId) console.log(`${screen.padEnd(16)} ملف مفيش حقل ملف في الصفحة`);
            else {
              await cdp.send('DOM.setFileInputFiles', { nodeId, files: [file] });
              await sleep(1500);
              const { result } = await cdp.send('Runtime.evaluate', {
                returnByValue: true,
                expression: `(() => {
                  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
                    return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
                  const btns = [...document.querySelectorAll('button')].filter(vis);
                  const upload = btns.filter((b) => /رفع/.test(b.textContent || ''));
                  const inp = document.querySelector('input[type=file]');
                  return JSON.stringify({
                    uploadButtons: upload.map((b) => (b.textContent || '').trim().slice(0, 20)),
                    uploadDisabled: upload.map((b) => b.disabled),
                    buttons: btns.length,
                    fileChosen: !!inp && inp.files && inp.files.length > 0,
                  });
                })()`,
              });
              console.log(`${screen.padEnd(16)} ملف ${result.value}`);
            }
          } catch (e) {
            console.log(`${screen.padEnd(16)} ملف فشل: ${e.message}`);
          }
        }

        if (FORM) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const set = (el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
                s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
              const ins = [...document.querySelectorAll('input')];
              const pwd = ins.filter((i) => i.type === 'password');
              const code = ins.find((i) => i.type !== 'password' && i.getAttribute('autocomplete') === 'one-time-code');
              if (code) set(code, 'demo-code');
              pwd.forEach((i) => set(i, 'demo-password-1'));
              const btn = [...document.querySelectorAll('button')].find((b) => b.type === 'submit');
              if (btn) btn.click();
              return JSON.stringify({ inputs: ins.length, pwd: pwd.length, submitted: !!btn });
            })()`,
          });
          console.log(`${screen.padEnd(16)} فورم ${result.value}`);
          await sleep(1500);
        }

        if (MEASURE) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const a = document.querySelector('aside');
              const ar = a ? a.getBoundingClientRect() : null;
              const inner = a && a.firstElementChild ? a.firstElementChild.getBoundingClientRect() : null;
              return JSON.stringify({
                vw: innerWidth,
                scrollbar: innerWidth - document.documentElement.clientWidth,
                aside: ar ? { x: Math.round(ar.left), w: Math.round(ar.width) } : null,
                innerW: inner ? Math.round(inner.width) : null,
                collapsedLS: localStorage.getItem('hl_nav_collapsed'),
                groupsLS: localStorage.getItem('hl_nav_groups_v2'),
                rows: [...document.querySelectorAll('nav button')].slice(0, 6).map((b) => {
                  const t = b.querySelector('span');
                  return { text: (t ? t.textContent : '').trim().slice(0, 24), textW: t ? Math.round(t.getBoundingClientRect().width) : null, btnW: Math.round(b.getBoundingClientRect().width) };
                }),
              });
            })()`,
          });
          console.log(`${screen.padEnd(16)} قياس ${result.value}`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (FOCUS) {
          // NO_RING=1 بيشيل كل الحلقات عمدًا: فحص بيعدّي على شاشة بايظة =
          // فحص مش شغال. لازم نشوفه بيفشل الأول.
          if (process.env.NO_RING === '1') {
            await cdp.send('Runtime.evaluate', {
              expression: `(() => { const s = document.createElement('style'); s.textContent = '*{outline:none !important;box-shadow:none !important}'; document.head.appendChild(s); })()`,
            });
          }
          const seen = [];
          await cdp.send('Runtime.evaluate', { expression: 'document.body.focus()' });
          for (let i = 0; i < 30; i++) {
            await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
            await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
            const { result } = await cdp.send('Runtime.evaluate', {
              returnByValue: true,
              expression: `(() => { const a = document.activeElement; if (!a || a === document.body) return null;
                const s = getComputedStyle(a);
                const ring = (parseFloat(s.outlineWidth) || 0) > 0 && s.outlineStyle !== 'none';
                const sh = s.boxShadow && s.boxShadow !== 'none';
                return { tag: a.tagName, cls: String(a.className || '').slice(0, 36),
                  label: (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 20),
                  ok: !!(ring || sh), outline: s.outlineWidth + ' ' + s.outlineStyle }; })()`,
            });
            if (result.value) seen.push(result.value);
          }
          const bad = seen.filter((r) => !r.ok);
          console.log(
            `${screen.padEnd(16)} تركيز ${String(seen.length).padStart(2)} عنصر · من غير حلقة ${bad.length}${bad.length ? ' ' + JSON.stringify(bad.slice(0, 5)) : ''}`,
          );
          focusRows.push({ screen, total: seen.length, bad });
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (NAV) {
          const target0 = '/admin/users';
          await cdp.send('Runtime.evaluate', {
            expression: `(() => {
              const g = [...document.querySelectorAll('button')].find((x) => /^الإدارة/.test((x.textContent || '').trim()));
              if (g) g.click();
            })()`,
          });
          await sleep(400);
          await cdp.send('Runtime.evaluate', {
            expression: `(() => {
              const b = [...document.querySelectorAll('a[href], button')].find((x) => /المستخدم/.test((x.textContent || '').trim()));
              if (b) b.click();
            })()`,
          });
          await sleep(90);
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => { const el = document.querySelector('[class*="page-enter"]');
              if (!el) return JSON.stringify({ to: location.pathname, pageEnter: 'missing' });
              const cs = getComputedStyle(el);
              return JSON.stringify({ to: location.pathname, anim: cs.animationName + ' ' + cs.animationDuration,
                running: el.getAnimations ? el.getAnimations().length : -1 }); })()`,
          });
          console.log(`${screen.padEnd(16)} تنقّل  ${result.value}  (هدف ${target0})`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (process.argv.includes('--dark-audit')) {
          // تدقيق الوضع الليلي: لكل عنصر نصي بنحسب التباين الحقيقي (لون النص
          // مقابل أول خلفية غير شفافة فوقه)، وبنطلّع أسوأ ٥ حالات. الفحص ده
          // بيعدّي على الشاشة الواحدة ويسجّل رقم، مش «باين كويس».
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const parse = (c) => {
                const m = String(c).match(/rgba?\\(([^)]+)\\)/);
                if (!m) return null;
                const p = m[1].split(',').map((x) => parseFloat(x));
                return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
              };
              const lum = ({ r, g, b }) => {
                const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
                return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
              };
              const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
              // الخلفيات المتدرّجة (زرار الدهبي) لونها computed شفاف، فقياس النص
              // عليها مقابل خلفية الصفحة بيطلع تباين كاذب. بنقرا لون التدرّج نفسه
              // من أول لونين فيه، ولو مقدرناش بنسجّل العنصر «متدرّج» بدل ما نخمّن.
              let gradientSkips = 0;
              const bgOf = (el) => {
                let cur = el;
                while (cur) {
                  const cs = getComputedStyle(cur);
                  const img = cs.backgroundImage || '';
                  if (img.includes('gradient')) {
                    const cols = img.match(/rgba?\\([^)]+\\)/g) || [];
                    const solid = cols.map(parse).filter((c) => c && c.a > 0.5);
                    if (solid.length) return solid[0];
                    gradientSkips++;
                    return null;
                  }
                  const c = parse(cs.backgroundColor);
                  if (c && c.a > 0.5) return c;
                  cur = cur.parentElement;
                }
                const b = parse(getComputedStyle(document.body).backgroundColor);
                return b && b.a > 0.5 ? b : { r: 255, g: 255, b: 255, a: 1 };
              };
              const nodes = [...document.querySelectorAll('main *, [role=main] *')].filter((el) => {
                if (el.children.length) return false;
                const t = (el.textContent || '').trim();
                if (!t) return false;
                const r = el.getBoundingClientRect();
                if (r.width < 2 || r.height < 2) return false;
                const cs = getComputedStyle(el);
                if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.2) return false;
                return true;
              });
              const bad = [];
              let checked = 0;
              for (const el of nodes) {
                const cs = getComputedStyle(el);
                const fg = parse(cs.color);
                if (!fg || fg.a < 0.5) continue;
                const bg = bgOf(el);
                if (!bg) continue;
                const size = parseFloat(cs.fontSize);
                const bold = parseInt(cs.fontWeight, 10) >= 700;
                const large = size >= 24 || (size >= 18.66 && bold);
                const need = large ? 3 : 4.5;
                const cr = ratio(fg, bg);
                checked++;
                if (cr < need) bad.push({ t: (el.textContent || '').trim().slice(0, 28), cr: Math.round(cr * 100) / 100, need, size });
              }
              bad.sort((a, b) => a.cr - b.cr);
              return JSON.stringify({ checked, badCount: bad.length, worst: bad.slice(0, 5), gradientSkips, scrollW: document.documentElement.scrollWidth, vw: innerWidth });
            })()`,
          });
          console.log(`${screen.padEnd(16)} ليلي ${result.value}`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (process.argv.includes('--overflow')) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const vw = innerWidth;
              const wide = [...document.querySelectorAll('body *')].filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width > vw + 1 || r.left < -1 || r.right > vw + 1;
              }).slice(0, 6).map((el) => (el.tagName + '.' + String(el.className || '').slice(0, 24) + ' w=' + Math.round(el.getBoundingClientRect().width) + ' L=' + Math.round(el.getBoundingClientRect().left)));
              return JSON.stringify({ vw, scrollW: document.documentElement.scrollWidth, bodyW: document.body.scrollWidth, wide });
            })()`,
          });
          console.log(`${screen.padEnd(16)} عرض  ${result.value}`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (process.argv.includes('--strips')) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const strips = [...document.querySelectorAll('[class*="ui_chips"]')].map((el) => {
                const first = el.firstElementChild;
                const r = first ? first.getBoundingClientRect() : null;
                const er = el.getBoundingClientRect();
                return { scrollLeft: Math.round(el.scrollLeft), scrollW: el.scrollWidth, clientW: el.clientWidth,
                  overflowX: getComputedStyle(el).overflowX,
                  firstL: r ? Math.round(r.left) : null, firstR: r ? Math.round(r.right) : null,
                  stripL: Math.round(er.left), stripR: Math.round(er.right),
                  firstClipped: r ? r.right > er.right + 1 || r.left < er.left - 1 : null };
              });
              return JSON.stringify(strips);
            })()`,
          });
          console.log(`${screen.padEnd(16)} شرايط  ${result.value}`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (HOVER) {
          const targets = [
            ['[class*="ui_rowCard"]', 'rowCard'],
            ['[class*="ui_card"]', 'card'],
            ['button:nth-of-type(1)', 'button#1'],
            ['button:nth-of-type(3)', 'button#3'],
            ['.chip, [class*="ui_chip"]', 'chip'],
          ];
          const out = [];
          for (const [sel, name] of targets) {
            const { result: rect } = await cdp.send('Runtime.evaluate', {
              returnByValue: true,
              expression: `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null;
                const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2,
                  bg: getComputedStyle(el).backgroundColor, border: getComputedStyle(el).borderColor,
                  shadow: getComputedStyle(el).boxShadow, dur: getComputedStyle(el).transitionDuration,
                  cur: getComputedStyle(el).cursor }); })()`,
            });
            if (!rect.value) {
              out.push(`${name}: —`);
              continue;
            }
            const before = JSON.parse(rect.value);
            const label = await cdp.send('Runtime.evaluate', {
              returnByValue: true,
              expression: `(() => { const el = document.querySelector(${JSON.stringify(sel)}); return el ? (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 18) : ''; })()`,
            });
            await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: before.x, y: before.y });
            await sleep(300);
            const { result: after } = await cdp.send('Runtime.evaluate', {
              returnByValue: true,
              expression: `(() => { const el = document.querySelector(${JSON.stringify(sel)}); const cs = getComputedStyle(el);
                return JSON.stringify({ bg: cs.backgroundColor, border: cs.borderColor, shadow: cs.boxShadow }); })()`,
            });
            const a = JSON.parse(after.value);
            const changed = ['bg', 'border', 'shadow'].filter((k) => before[k] !== a[k]);
            const hovered = await cdp.send('Runtime.evaluate', {
              returnByValue: true,
              expression: `(() => { const el = document.querySelector(${JSON.stringify(sel)}); return el ? el.matches(':hover') : null; })()`,
            });
            out.push(
              `${name}[${label.result.value}] ${changed.length ? changed.join('+') : 'مفيش تغيير'} (${before.dur.split(',')[0]})${hovered.result.value === false ? ' ⚠ المؤشر مش عليه' : ''}`,
            );
            await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
            await sleep(120);
          }
          console.log(`${screen.padEnd(16)} hover  ${out.join(' · ')}`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (DRAWER) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            awaitPromise: true,
            expression: `(async () => {
              const wait = (ms) => new Promise((r) => setTimeout(r, ms));
              const cands = [...document.querySelectorAll('button')].filter((x) => /^(نافذة|لوحة|مهمة جديدة|إضافة|تعديل|صلاحية)/.test((x.textContent || '').trim()));
              let d = null;
              for (const b of cands) {
                b.click();
                await wait(340);
                d = document.querySelector('.ds-drawer');
                if (d) break;
              }
              if (!d) return 'no-drawer';
              const r = d.getBoundingClientRect();
              return JSON.stringify({ dir: document.documentElement.dir || getComputedStyle(document.body).direction,
                left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth,
                side: r.right > innerWidth - 2 && r.left > innerWidth / 2 ? 'يمين' : r.left < 2 ? 'شمال' : 'وسط' });
            })()`,
          });
          console.log(`${screen.padEnd(16)} drawer  ${result.value}`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (process.argv.includes('--afford')) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const rows = [...document.querySelectorAll('[class*="ui_rowCard"]')];
              const cards = [...document.querySelectorAll('[class*="ui_card"]')].slice(0, 20);
              const rowsWithAction = rows.filter((r) => r.querySelector('a[href], button')).length;
              const hoverable = rows.filter((r) => { const cs = getComputedStyle(r); return cs.cursor === 'pointer'; }).length;
              const cardOnlyHover = cards.filter((c) => getComputedStyle(c).cursor === 'pointer' && !c.querySelector('a[href], button')).length;
              return JSON.stringify({ rows: rows.length, rowsWithAction, rowsCursorPointer: hoverable, cards: cards.length, cardOnlyHover });
            })()`,
          });
          console.log(`${screen.padEnd(16)} عناصر  ${result.value}`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (SHOT_DIALOG) {
          await cdp.send('Runtime.evaluate', {
            expression: `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))`,
          });
          await sleep(400);
          const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
          writeFileSync(join(SHOTS, `dialog-${theme}-${screen.replace(/\//g, '_')}.png`), Buffer.from(shot.data, 'base64'));
          console.log('✓ لوحة مفتوحة', theme, screen);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (PALETTE) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            awaitPromise: true,
            expression: `(async () => {
              const wait = (ms) => new Promise((r) => setTimeout(r, ms));
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
              await wait(320);
              const d = document.querySelector('[role=dialog]');
              if (!d) return JSON.stringify({ noPalette: true, inputs: document.querySelectorAll('input').length, hasLayout: !!document.querySelector('main') });
              const openAnim = getComputedStyle(d.parentElement).animationDuration;
              const locked = getComputedStyle(document.body).overflow;
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
              await wait(60);
              const d2 = document.querySelector('[role=dialog]');
              const closeAnim = d2 ? getComputedStyle(d2.parentElement).animationDuration + ' ' + (d2.parentElement.dataset.closing || '') : 'gone-at-60ms';
              await wait(240);
              return JSON.stringify({ openAnim, locked, closeAnim, gone: !document.querySelector('[role=dialog]') });
            })()`,
          });
          console.log(`${screen.padEnd(16)} ${REDUCED ? 'بلا حركة' : 'لوحة'}  ${result.value}`);
          let p2 = {};
          try {
            p2 = JSON.parse(result.value || '{}');
          } catch {
            p2 = { raw: result.value };
          }
          sheetRows.push({ screen, palette: true, ...p2 });
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (SHEET) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            awaitPromise: true,
            expression: `(async () => {
              const wait = (ms) => new Promise((r) => setTimeout(r, ms));
              const btns = [...document.querySelectorAll('button')].filter((b) => /^(نافذة|لوحة|مهمة جديدة|إضافة|تعديل|صلاحية)/.test((b.textContent || '').trim()));
              if (!btns.length) return 'no-trigger';
              let d = null;
              for (const b of btns) {
                b.click();
                await wait(340);
                d = document.querySelector('[role=dialog]');
                if (d) break;
              }
              if (!d) return JSON.stringify({ noDialog: btns.map((b) => (b.textContent || '').trim().slice(0, 14)).slice(0, 6) });
              const openAnim = getComputedStyle(d).animationDuration;
              const close = document.querySelector('[aria-label="إغلاق"]');
              if (close) close.click();
              else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
              await wait(60);
              const d2 = document.querySelector('[role=dialog]');
              const closeAnim = d2 ? getComputedStyle(d2).animationDuration + ' ' + d2.className : 'gone-at-60ms';
              await wait(220);
              const gone = !document.querySelector('[role=dialog]');
              return JSON.stringify({ openAnim, closeAnim, gone });
            })()`,
          });
          console.log(`${screen.padEnd(16)} ${REDUCED ? 'بلا حركة' : 'نافذة'}  ${result.value}`);
          let parsed = {};
          try {
            parsed = JSON.parse(result.value || '{}');
          } catch {
            parsed = { raw: result.value };
          }
          sheetRows.push({ screen, reduced: REDUCED, ...parsed });
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (MOTION) {
          const { result } = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const pick = (sel) => { const el = document.querySelector(sel); if (!el) return null; const s = getComputedStyle(el);
                return { anim: s.animationDuration, delay: s.animationDelay, trans: s.transitionDuration }; };
              const rows = [...document.querySelectorAll('[class*="ui_rowCard"]')];
              const delayed = rows.filter(r => parseFloat(getComputedStyle(r).animationDelay) > 0).length;
              return JSON.stringify({ t2d: window.__t2d, rows: rows.length, delayed,
                page: pick('[class*="ui_page"]'), card: pick('[class*="ui_rowCard"]'), btn: pick('.btn'), chip: pick('.chip'), dialog: pick('[role="dialog"]') });
            })()`,
          });
          const d = JSON.parse(result.value);
          const one = (x) => (x ? `${x.anim}/${x.delay}/${x.trans.split(',')[0]}` : '—');
          console.log(
            `${screen.padEnd(16)} ${OLD ? 'قديم' : 'جديد'}  أول رقم ${String(d.t2d ?? '—').padStart(5)}ms  صفوف ${String(d.rows).padStart(3)} متأخرة ${String(d.delayed).padStart(2)}  page ${one(d.page)}  card ${one(d.card)}`,
          );
          motionRows.push({ screen, old: OLD, ...d });
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (PROBE) {
          await sleep(4500); // الـprobe جوّاه 4 ثواني استنى
          const { result } = await cdp.send('Runtime.evaluate', { expression: 'document.title', returnByValue: true });
          const m = /^S(\{.*\})$/s.exec(result.value ?? '');
          if (!m) {
            console.log(`${screen.padEnd(18)} ⚠ مفيش قياس`);
            probeFailed++;
          } else {
            const d = JSON.parse(m[1]);
            // ادعاء مع خطأ = رقم، أو إطار فاضي، أو رسالة «مفيش …» — التالت ده
            // كان بيتحسب ومش بيدخل الحكم، فشاشة بتقول «مفيش مواعيد» فوق الخطأ عدّت.
            const bad = d.err && (d.nums > 0 || d.boxes > 0 || d.emptyState);
            if (bad) probeFailed++;
            console.log(
              `${screen.padEnd(18)} err=${String(d.err).padEnd(5)} nums=${String(d.nums).padEnd(3)} boxes=${String(d.boxes).padEnd(3)} empty=${String(d.emptyState).padEnd(5)} ${bad ? '❌ ادعاء مع خطأ' : '✓'} ${d.nums ? JSON.stringify(d.samplesOut ?? []) : ''}`,
            );
          }
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        let clickFailed = false;
        for (const label of CLICKS) {
          const expr = `(() => {
            const t = ${JSON.stringify(label)};
            const els = Array.from(document.querySelectorAll('button,a,[role=tab],[role=button],label,li'));
            // زرار أيقونة (⋯) مالوش نص — اسمه في aria-label. من غير كده أي قايمة
            // ورا زرار أيقونة مستحيل تتصوّر.
            const name = (e) => (e.textContent || '').trim();
            const label = (e) => (e.getAttribute('aria-label') || e.getAttribute('title') || '').trim();
            const el =
              els.find((e) => name(e) === t) ||
              els.find((e) => label(e) === t) ||
              els.find((e) => name(e).includes(t)) ||
              els.find((e) => label(e).includes(t));
            if (!el) return 'not-found';
            el.click();
            return 'clicked';
          })()`;
          const clicked = await cdp.send('Runtime.evaluate', { returnByValue: true, expression: expr });
          if (clicked.result?.value !== 'clicked') {
            clickMissed++;
            console.error(`✗ ${mode} ${theme} ${screen} — مفيش عنصر نصّه «${label}»: اللقطة مااتكتبتش`);
            clickFailed = true;
            break;
          }
          await sleep(900);
        }
        if (clickFailed) {
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        if (SCROLL_Y) {
          // السكرول لمستوى معيّن: الشاشات الطويلة (صفحة القضية) بتحط محتواها في
          // حاوية جوه الصفحة، فسكرول الـdocument لوحده مبيحركش حاجة.
          await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              let moved = 0;
              const y = ${SCROLL_Y};
              if (document.scrollingElement) { document.scrollingElement.scrollTop = y; moved++; }
              document.querySelectorAll('*').forEach((el) => {
                if (el.scrollHeight > el.clientHeight + 40 && getComputedStyle(el).overflowY !== 'visible') {
                  el.scrollTop = y; moved++;
                }
              });
              window.scrollTo(0, y);
              return moved;
            })()`,
          });
          await sleep(600);
        }
        if (SCROLL_TO) {
          const scrolled = await cdp.send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => {
              const t = ${JSON.stringify(SCROLL_TO)};
              const els = Array.from(document.querySelectorAll('h1,h2,h3,h4,section,div,li,p'));
              // عناصر التنقل (سايدبار/هيدر) بتفضل ثابتة، فالسكرول لآخر مطابقة فيها
              // بيرجع لأول الصفحة — وده اللي كان بيخلي قسم المستندات مستحيل يتصوّر.
              const hits = els.filter(
                (e) =>
                  (e.textContent || '').trim().includes(t) &&
                  e.getBoundingClientRect().height < 1400 &&
                  !e.closest('nav,aside,header,[role=navigation]'),
              );
              const el = hits[hits.length - 1];
              if (!el) return 'not-found';
              el.scrollIntoView({ block: 'center' });
              return 'scrolled';
            })()`,
          });
          if (scrolled.result?.value !== 'scrolled') {
            scrollMissed++;
            console.error(`✗ ${mode} ${theme} ${screen} — مفيش عنصر نصّه «${SCROLL_TO}»: اللقطة مااتكتبتش`);
            await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
            continue;
          }
          await sleep(400);
        }
        // مسار مش موجود = صفحة «not found» بلقطة اسمها اسم الشاشة — أسوأ من
        // مفيش لقطة: بتقول «شوفت الشاشة» وهي شافت 404. (`users` بدل `admin/users`
        // طلعت كده.) بنرفض اللقطة ونخرج بـ1.
        const pageText = await cdp.send('Runtime.evaluate', {
          expression: "document.body ? document.body.innerText.slice(0, 300) : ''",
          returnByValue: true,
        });
        if (/not found|404|This page could not be found/i.test(pageText.result?.value ?? '')) {
          notFoundShots++;
          console.error(`✗ ${mode} ${theme} ${screen} — المسار بيرجّع «not found»: اللقطة مااتكتبتش`);
          await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
          continue;
        }
        // على الموبايل captureBeyondViewport بيقصّ من ناحية ويطلع صورة مش
        // مطابقة للشاشة، فبنصوّر الفيوپورت نفسه.
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
        // مسار من غير fixture = الهارنس رد [] مكان الخادم. اللقطة دي بتقول
        // «شوفت الشاشة» وهي شافت رد مخترع، فمابتتكتبش خالص.
        if (missingFixtures.length > missingBefore) {
          refusedShots++;
          const miss = [...new Set(missingFixtures.slice(missingBefore))].join(' · ');
          console.error(`✗ ${mode} ${theme} ${screen} — اللقطة مااتكتبتش: مسار من غير fixture (${miss})`);
        } else {
          // اسم الملف نفسه بيقول إن البيانات صناعية — اللي بيبص على صورة مش
          // بيبص على log، واللقطة لازم تفضل محمولة بمصدرها.
          const synth = syntheticPaths.length > synthBefore;
          // اسم اللقطة بيقول إن فيه مسار نازل، مش بس إن فيه بيانات.
          // عرض غير الـ1440 لازم يبان في الاسم، وإلا لقطة 390 بتكتب فوق لقطة
          // الديسكتوب بنفس الاسم وتفضل ساكتة.
          const widthSuffix = width === 1440 ? '' : `-${width}`;
          const failSuffix = FAIL.length ? `-${FAIL.map((p) => p.replace(/^\/api\//, '').replace(/\W+/g, '')).join('_')}down` : '';
          const clickSuffix = CLICK ? `-click-${CLICK_NAME}` : '';
          const scrollSuffix = SCROLL_TO ? `-scroll-${SCROLL_NAME}` : SCROLL_Y ? `-y${SCROLL_Y}` : '';
          // `--page` بيحوّل كل الشاشات لنفس العنوان، فالاسم لازم يقول الصفحة
          // اللي اتشافت فعلاً. من غير كده لقطة اسمها `tasks` وهي `/cases/new`.
          const label = PAGE ? `page-${PAGE.replace(/^\//, '').replace(/\//g, '_')}` : screen.replace(/\//g, '_');
          const base = `${mode}-${theme}-${label}${widthSuffix}${failSuffix}${clickSuffix}${scrollSuffix}`;
          const name = `${base}${synth ? '-synthetic' : ''}.png`;
          // اللقطة القديمة بالاسم التاني بتفضل على الديسك وبتكدب على اللي بيقرا
          // اسمها، فبتتشال مع كل لقطة جديدة.
          const other = join(SHOTS, `${base}${synth ? '' : '-synthetic'}.png`);
          if (existsSync(other)) rmSync(other);
          writeFileSync(join(SHOTS, name), Buffer.from(shot.data, 'base64'));
          console.log('✓', mode, theme, screen, synth ? '· بيانات صناعية' : '');
        }
        await fetch(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`);
      }
    }
  }
} finally {
  browser.kill();
  web.close();
}
if (syntheticPaths.length > 0) {
  const uniq = [...new Set(syntheticPaths)];
  console.log(`\nبيانات صناعية (مش من قاعدة المكتب) من ${uniq.length} مسار — اللقطات دي اسمها فيه -synthetic:`);
  for (const u of uniq) console.log(`  · ${u}`);
}
if (clickMissed > 0) {
  console.error(`\n${clickMissed} لقطة اترفضت — مفيش عنصر بالنص المطلوب في --click.`);
  process.exitCode = 1;
}
if (scrollMissed > 0) {
  console.error(`\n${scrollMissed} لقطة اترفضت — مفيش عنصر بالنص المطلوب في --scroll-to.`);
  process.exitCode = 1;
}
if (notFoundShots > 0) {
  console.error(`\n${notFoundShots} لقطة اترفضت — المسار بيرجّع «not found» (اسم الشاشة غلط؟).`);
  process.exitCode = 1;
}
if (refusedShots > 0) {
  console.error(`\n${refusedShots} لقطة اترفضت — الشاشات دي مش متفقّدة لحد ما يبقى لمساراتها fixture.`);
  process.exitCode = 1;
}
if (missingFixtures.length > 0) {
  const uniq = [...new Set(missingFixtures)];
  console.log(`\nتنبيه: ${uniq.length} مسار من غير fixture — الهارنس رد [] مكان الخادم:`);
  for (const u of uniq) console.log(`  · ${u}`);
  console.log('  أي «مفيش بيانات» على شاشة بتقرا من المسارات دي مش دليل — الخادم مااتسألش.');
}
if (PALETTE) {
  writeFileSync(join(HERE, 'sheet-motion-report.json'), JSON.stringify(sheetRows, null, 2));
} else if (FOCUS) {
  writeFileSync(join(HERE, 'focus-report.json'), JSON.stringify(focusRows, null, 2));
} else if (SHEET) {
  writeFileSync(join(HERE, 'sheet-motion-report.json'), JSON.stringify(sheetRows, null, 2));
} else if (MOTION) {
  writeFileSync(join(HERE, 'motion-report.json'), JSON.stringify(motionRows, null, 2));
  console.log('\nكتبت scripts/visual/motion-report.json');
} else if (PROBE) {
  if (probeFailed) {
    console.error(`\n${probeFailed} شاشة فيها ادعاء في وضع الخطأ`);
    process.exit(1);
  }
  console.log('\nمفيش أرقام ولا حاويات فاضية في وضع الخطأ');
}
