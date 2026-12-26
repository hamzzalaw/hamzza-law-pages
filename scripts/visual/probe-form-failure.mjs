#!/usr/bin/env node
// اختبار سلوكي للفورمات: «الفورم بيرفض → البانل بيفضل مفتوح والرسالة مرئية»،
// و«الفاضي مش غلط لما الخادم بيقبله».
//
// **قاعدة الجولة (٢٢ ديسمبر، بعد تصحيح المراجع):** رسالة الخادم في أي fixture
// لازم تكون **نص الخادم الحقيقي**، مش نص من عندنا. الحالة اللي كانت اسمها
// «إيصال فاضي = فشل» بقت **حالة نجاح** — الخادم بيولّد رقم الإيصال لو الحقل فاضي.
// اللي بيفضل فشل: إيصال مكرر (٤٠٩) · قضية مؤرشفة (٤٠٩) · ٤٠٠ حقل غير معروف · ٥٠٠ · ٤٠١.
//
// الفحص **سلوك مش سمات**: بيدوس الزرار فعلاً، بيفرّغ الحقول **تفريغ حقيقي**
// (setter الأصلي + input/change، لأن الحقول متحكَّم فيها بـReact)، بيتأكد إن القيمة
// بقت "" قبل الإرسال، وبيقرا من الـDOM بعد الرد: البانل لسه موجود؟ فيه نص خطأ
// **مرئي**؟ + لقطة لكل سيناريو.
//
// الفحص بيغطي: فورم «سجّل الإيداع» (مواعيد) وفورم «تسجيل دفعة» (مالية)،
// وكمان إشعار «انتهت جلستك» على شاشة الدخول (بيظهر بعد ٤٠١ · ومابيظهرش في تاب جديد).
//
// التشغيل: node scripts/visual/probe-form-failure.mjs   (محتاج out/ + mock على 8444)
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync, mkdirSync, readFileSync } from 'node:fs';

const SITE = process.env.SITE_URL ?? 'http://127.0.0.1:8099';
const PREFIX = '/hamzza-law-pages';
const FAIL_FILE = process.env.MOCK_FAIL_FILE ?? '/tmp/mock-fail.json';
const SHOT_DIR = process.env.SHOT_DIR ?? '/downloads';
const PORT = 9339;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// نصوص الخادم الحقيقية (من api-contracts.md) — مش نصوص من عندنا.
const SERVER = {
  unknownField: 'حقل غير معروف: receiptNo — المقبول: authority · documentId · filedAt · kind · method · notes · referenceNo',
  duplicateReceipt: 'رقم الإيصال مستخدم بالفعل',
  archivedCase: 'القضية مؤرشفة — مينفعش تسجل أو تعدّل ماليّة عليها',
  overBalance: 'الدفعة أكبر من الرصيد المتبقي',
  filingFailed: 'تعذّر تسجيل الإيداع — جرّب تاني',
  sessionExpired: 'انتهت الجلسة، سجّل الدخول تاني',
};

mkdirSync(SHOT_DIR, { recursive: true });

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { resolve, reject } = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) reject(new Error(JSON.stringify(m.error)));
        else resolve(m.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.pending.set(id, { resolve: res, reject: rej }));
  }
}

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
    '--user-data-dir=/tmp/probe-form-profile',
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

/** تاب جديد بجلسة CDP خاصة — لازم عشان «تاب جديد» يبقى تاب فعلاً مش نفس التاب. */
async function connect(url) {
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  // عرض الفحص: ١٢٨٠ افتراضيًا، و٣٩٠×٨٤٤ لما PROBE_MOBILE=1 (قياس الموبايل).
  const VW = Number(process.env.PROBE_W ?? (process.env.PROBE_MOBILE === '1' ? 390 : 1280));
  const VH = Number(process.env.PROBE_H ?? (process.env.PROBE_MOBILE === '1' ? 844 : 1000));
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: VW,
    height: VH,
    deviceScaleFactor: process.env.PROBE_MOBILE === '1' ? 2 : 1,
    mobile: process.env.PROBE_MOBILE === '1',
  });
  if (url) {
    await cdp.send('Page.navigate', { url });
    await sleep(2500);
  }
  return cdp;
}

const cdp = await connect();

// ---- مهلة: فحص معلّق أسوأ من فحص فاشل ----
// السيناريو اللي بيعلّق بياكل التشغيل كله ومابيدّيش رقم. الحارس ده بيراقب آخر
// نشاط (كل نداء CDP بيلمسه)؛ لو عدّى PROBE_SCENARIO_TIMEOUT ثانية من غير تقدّم،
// بيسجّل **فشل صريح** باسم السيناريو، بيطبع الملخص، وبيخرج بكود ١.
const SCENARIO_TIMEOUT_MS = Number(process.env.PROBE_SCENARIO_TIMEOUT ?? 30) * 1000;
let lastActivity = Date.now();
let lastJudge = '(بداية)';
let scenarioNo = 0;
const touch = () => {
  lastActivity = Date.now();
};
function hangOut() {
  const waited = Math.round((Date.now() - lastActivity) / 1000);
  const name = `سيناريو #${scenarioNo + 1} — بعد «${lastJudge}»`;
  console.error(`\n✗ ${name} — مهلة: ${waited} ثانية من غير أي تقدّم. التشغيل اتوقف هنا.`);
  results.push({ scenario: name, ok: false, file: null, state: { timeoutSeconds: waited } });
  console.log(
    '\nالملخص:',
    JSON.stringify(
      results.map((r) => ({ s: r.scenario, ok: r.ok, file: r.file })),
      null,
      1,
    ),
  );
  console.error(`\n${results.filter((r) => !r.ok).length} سيناريو فشل — منهم واحد بمهلة (مش معلّق).`);
  process.exit(1);
}
setInterval(() => {
  if (Date.now() - lastActivity > SCENARIO_TIMEOUT_MS) hangOut();
}, 2000);

const evalJs = async (c, expression) => {
  touch();
  const r = await c.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  return r.result?.value;
};

// اسم اللقطة بيقول الظرف اللي اتقاست فيه. قبل كده تشغيل الموبايل كان بيكتب على
// نفس اسم الديسكتوب، فبيمسح دليله بصمت — وتقرير «عدّى» من غير أثر تشوفه.
const SHOT_SUFFIX = process.env.PROBE_MOBILE === '1' ? '-mobile' : '-desktop';

async function shot(c, name) {
  touch();
  const s = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  const file = `${SHOT_DIR}/${name}${SHOT_SUFFIX}.png`;
  writeFileSync(file, Buffer.from(s.data, 'base64'));
  return file;
}

// ---------- فورم الإيداع (مواعيد) ----------
const CLEAR_FILING = `(() => {
  const form = [...document.querySelectorAll('form')].find((f) => /الإيداع/.test(f.textContent || ''));
  if (!form) return { ok: false, reason: 'مفيش فورم إيداع' };
  const setNativeValue = (el, value) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const fields = [...form.querySelectorAll('input, select, textarea')].filter((el) => el.type !== 'hidden');
  const labelOf = (el) => (el.closest('label')?.querySelector('span')?.textContent || '').trim();
  const receipt = fields.find((el) => /الإيصال|المرجع/.test(labelOf(el)));
  if (receipt) setNativeValue(receipt, '');
  const after = fields.map((el) => ({
    label: labelOf(el).split('*').join('').trim(),
    value: el.value,
    required: !!el.required,
    valid: el.validity ? el.validity.valid : null,
  }));
  return { ok: true, fields: after };
})()`;

const SUBMIT_FILING = `(() => {
  const form = [...document.querySelectorAll('form')].find((f) => /الإيداع/.test(f.textContent || ''));
  if (!form) return { ok: false };
  const submit = form.querySelector('button[type="submit"], button:not([type])');
  if (!submit) return { ok: false, reason: 'مفيش زرار حفظ' };
  form.requestSubmit ? form.requestSubmit(submit) : submit.click();
  return { ok: true };
})()`;

const READ_FILING = `(() => {
  const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
  const panel = [...document.querySelectorAll('form')].find((f) => /الإيداع/.test(f.textContent || ''));
  const alerts = [...document.querySelectorAll('[role="alert"]')].filter(visible).map((e) => (e.textContent || '').trim());
  return {
    panelOpen: visible(panel),
    alerts,
    text: (document.body.innerText || '').slice(0, 4000),
    url: location.pathname,
    expiredFlag: sessionStorage.getItem('hl_session_expired'),
  };
})()`;

// ---------- فورم الدفعة (مالية) ----------
const OPEN_PAY = `(() => {
  const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  const t = btns.find((b) => /تسجيل دفعة/.test(b.textContent || ''));
  if (!t) return { ok: false, reason: 'مفيش زرار تسجيل دفعة' };
  t.click();
  return { ok: true };
})()`;

const FILL_PAY = (receipt) => `(() => {
  const setNativeValue = (el, value) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const amount = document.querySelector('#pay-amount');
  const rec = document.querySelector('#pay-receipt');
  if (!amount || !rec) return { ok: false, reason: 'حقول الدفعة مش موجودة' };
  setNativeValue(rec, ${JSON.stringify(receipt)});
  const hint = rec.closest('div')?.parentElement?.innerText || '';
  return { ok: true, amount: amount.value, receipt: rec.value, required: !!rec.required, hint };
})()`;

const SUBMIT_PAY = `(() => {
  const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  const t = btns.find((b) => /حفظ الدفعة/.test(b.textContent || ''));
  if (!t) return { ok: false, reason: 'مفيش زرار حفظ الدفعة' };
  t.click();
  return { ok: true };
})()`;

const READ_PAY = `(() => {
  const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
  const rec = document.querySelector('#pay-receipt');
  const alerts = [...document.querySelectorAll('[role="alert"]')].filter(visible).map((e) => (e.textContent || '').trim());
  return {
    sheetOpen: !!rec && visible(rec),
    alerts,
    text: (document.body.innerText || '').slice(0, 4000),
  };
})()`;

const results = [];
function judge(name, checks, state, file) {
  touch();
  scenarioNo += 1;
  lastJudge = name;
  results.push({ scenario: name, ok: checks.length === 0, file, state });
  console.log(`\n${name}`);
  console.log('  الحالة:', JSON.stringify({ ...state, text: undefined, alerts: state?.alerts }));
  console.log(checks.length ? `  ✗ ${checks.join(' · ')}` : '  ✓');
}

function expectAll(state, expect) {
  const bad = [];
  for (const [k, v] of Object.entries(expect)) {
    if (k === 'mustInclude') {
      for (const s of v) if (!(state?.text ?? '').includes(s)) bad.push(`النص مش موجود: «${s}»`);
    } else if (k === 'mustNotInclude') {
      for (const s of v) if ((state?.text ?? '').includes(s)) bad.push(`النص ظاهر ومش المفروض: «${s}»`);
    } else if (state?.[k] !== v) {
      bad.push(`${k}: متوقع ${v} وطلع ${state?.[k]}`);
    }
  }
  return bad;
}

function setFail(rule) {
  if (rule) writeFileSync(FAIL_FILE, JSON.stringify(rule));
  else rmSync(FAIL_FILE, { force: true });
}

// ============ ١) فورم الإيداع ============
const FILING = [
  {
    // الحالة اللي كانت «فشل» بقت نجاح: الخادم بيقبل مرجع فاضي.
    name: '١) إيداع بمرجع فاضي → ٢٠٠ (الفاضي مش غلط)',
    fail: null,
    expect: { panelOpen: false },
  },
  {
    name: '٢) ٤٠٠ نص الخادم الحقيقي (حقل غير معروف)',
    fail: { 'POST /deadlines/*/filing': { code: 400, message: SERVER.unknownField } },
    expect: { panelOpen: true, mustInclude: ['حقل غير معروف'] },
  },
  {
    name: '٣) ٥٠٠',
    fail: { 'POST /deadlines/*/filing': { code: 500, message: SERVER.filingFailed } },
    expect: { panelOpen: true, mustInclude: [SERVER.filingFailed] },
  },
];

let n = 0;
for (const sc of FILING) {
  setFail(sc.fail);
  await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/deadlines/` });
  await sleep(2500);
  const opened = await evalJs(
    cdp,
    `(() => {
      const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
      const t = btns.find((b) => /إيداع/.test(b.textContent || ''));
      if (!t) return { ok: false };
      t.click();
      return { ok: true };
    })()`,
  );
  await sleep(800);
  const cleared = await evalJs(cdp, CLEAR_FILING);
  await sleep(200);
  const byLabel = (re) => (cleared?.fields ?? []).find((f) => re.test(f.label));
  const receiptField = byLabel(/الإيصال|المرجع/);
  const receiptEmpty = (receiptField?.value ?? null) === '';
  const dateFilled = !!byLabel(/تاريخ الإيداع/)?.value;
  const submitted = await evalJs(cdp, SUBMIT_FILING);
  await sleep(1500);
  const state = await evalJs(cdp, READ_FILING);
  const file = await shot(cdp, `probe-${++n}-filing`);

  const checks = [];
  if (!opened?.ok) checks.push('البانل مافتحش');
  if (!cleared?.ok) checks.push('الحقول ماتقريتش');
  if (receiptField && receiptField.required) checks.push('حقل المرجع لسه required في الـDOM');
  if (!receiptEmpty || !dateFilled) checks.push(`الحالة مش مضبوطة (مرجع فاضي=${receiptEmpty} · تاريخ مليان=${dateFilled})`);
  if (!submitted?.ok) checks.push('الفورم ماتبعتش');
  checks.push(...expectAll(state, sc.expect));
  judge(sc.name, checks, state, file);
  console.log(
    '  الحقول بعد التفريغ:',
    JSON.stringify((cleared?.fields ?? []).map((f) => `${f.label}="${f.value}"${f.required ? ' (required)' : ''}`)),
  );
}

// ============ ٢) فورم الدفعة ============
const PAY = [
  {
    name: '٤) دفعة بإيصال ورقي فاضي → ٢٠٠ (رقم النظام بيتولّد)',
    fail: null,
    receipt: '',
    expect: { sheetOpen: false, mustInclude: ['تم تسجيل الدفعة', 'إيصال النظام'] },
  },
  {
    name: '٥) دفعة بإيصال ورقي مكتوب → ٢٠٠ (الاتنين بيتعرضوا)',
    fail: null,
    receipt: 'W-4451',
    expect: { sheetOpen: false, mustInclude: ['إيصال النظام', 'الإيصال الورقي: W-4451'] },
  },
  {
    name: '٦) ٤٠٩ إيصال مكرر',
    fail: { 'POST /fees/*/payments': { code: 409, message: SERVER.duplicateReceipt } },
    receipt: 'W-4451',
    expect: { sheetOpen: true, mustInclude: [SERVER.duplicateReceipt] },
  },
  {
    name: '٧) ٤٠٩ قضية مؤرشفة',
    fail: { 'POST /fees/*/payments': { code: 409, message: SERVER.archivedCase } },
    receipt: '',
    expect: { sheetOpen: true, mustInclude: [SERVER.archivedCase] },
  },
];

for (const sc of PAY) {
  setFail(sc.fail);
  await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/finance/` });
  await sleep(2800);
  const opened = await evalJs(cdp, OPEN_PAY);
  await sleep(700);
  const filled = await evalJs(cdp, FILL_PAY(sc.receipt));
  await sleep(200);
  const submitted = await evalJs(cdp, SUBMIT_PAY);
  await sleep(1600);
  const state = await evalJs(cdp, READ_PAY);
  const file = await shot(cdp, `probe-${++n}-pay`);

  const checks = [];
  if (!opened?.ok) checks.push('شيت الدفعة مافتحش');
  if (!filled?.ok) checks.push(`حقول الدفعة ماتقريتش (${filled?.reason ?? ''})`);
  if (filled?.ok && filled.receipt !== sc.receipt) checks.push(`حقل الإيصال فيه "${filled.receipt}" مش "${sc.receipt}"`);
  if (filled?.required) checks.push('حقل الإيصال الورقي required — المفروض اختياري');
  if (!submitted?.ok) checks.push('زرار حفظ الدفعة ماتلقطش');
  checks.push(...expectAll(state, sc.expect));
  judge(sc.name, checks, state, file);
  if (filled?.hint) console.log('  سطر المساعدة:', JSON.stringify(filled.hint.slice(0, 160)));
}

// ============ ٣) بند عام: الحقول بتتشال من الجسم مش تتبعت فاضي ============
// الخادم بيقبل بند بلا قضية ولا موكل بقرار (مصاريف إدارية). فالفورم لما المستخدم
// يختار «بند عام» لازم **مايبعتش** caseId/clientId — «فاضي» و«غايب» مش نفس الحاجة.
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/finance/` });
await sleep(2800);
const feeFilled = await evalJs(
  cdp,
  `(() => {
    const set = (el, v) => {
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const title = document.querySelector('#fee-title');
    const amount = document.querySelector('#fee-amount');
    const gen = document.querySelector('#fee-general');
    const caseSel = document.querySelector('#fee-case');
    if (!title || !amount || !gen || !caseSel) return { ok: false, reason: 'حقول البند مش موجودة' };
    set(title, 'إيجار المكتب — ديسمبر');
    set(amount, '5000');
    set(gen, 'OFFICE');
    return { ok: true, general: gen.value, caseDisabled: caseSel.disabled, caseValue: caseSel.value };
  })()`,
);
await sleep(300);
const feeClicked = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /إضافة البند/.test(x.textContent || ''));
    if (!b) return { ok: false, reason: 'زرار إضافة البند مش موجود' };
    if (b.disabled) return { ok: false, reason: 'زرار إضافة البند مقفول' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(1800);
const feeLog = readFileSync('scripts/error-states/logs/requests.log', 'utf8').trim().split('\n');
const feeLines = feeLog.filter((l) => l.startsWith('POST /api/fees '));
const lastFee = feeLines[feeLines.length - 1] ?? '';
let feeBody = null;
try {
  feeBody = JSON.parse(lastFee.slice(lastFee.indexOf('BODY ') + 5));
} catch {}
const feeState = {
  general: feeFilled?.general,
  caseDisabled: feeFilled?.caseDisabled,
  feeKeys: feeBody ? Object.keys(feeBody) : null,
  lastFee: lastFee.slice(0, 200),
};
const feeFile = await shot(cdp, `probe-${++n}-general-fee`);
judge(
  '٨) بند عام: الجسم فيه title/amount وبلا caseId ولا clientId',
  [
    ...(feeFilled?.ok ? [] : [`حقول البند ماتقريتش (${feeFilled?.reason ?? ''})`]),
    ...(feeFilled?.caseDisabled ? [] : ['قايمة القضية فضلت مفتوحة مع «بند عام»']),
    ...(feeClicked?.ok ? [] : [`الإضافة ماتضغطتش (${feeClicked?.reason ?? ''})`]),
    ...(feeBody ? [] : ['مفيش POST /api/fees اتسجل']),
    ...(feeBody && !('caseId' in feeBody) && !('clientId' in feeBody)
      ? []
      : [`الجسم فيه حقول قضية/موكل: ${JSON.stringify(feeState.feeKeys)}`]),
  ],
  feeState,
  feeFile,
);

// ============ ٣) المالية: الأرقام بتتقابل مع البنود المعروضة ============
// الشاشة كانت بتعرض «متبقي ٦٢٧٥٠» وتحتها ٣ بنود مجموعها ٧٤٠٠ ومفيش حاجة تقول ليه.
// الفحص بيقيس: الشاشة بتقول كام بند معروض، ومجموع المعروض مطابق للملخص، والعدد
// اللي في السطر هو عدد صفوف الجدول، و«بنود عامة» بتتفلتر على caseId === null.
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/finance/` });
await sleep(2800);
// «الكل» الأول: العدد في السطر هو البنود المحمّلة كلها، والجدول بيتصفّى افتراضيًا
// على «لسه متحصّلش». الضغط والقراءة في نفس التقييم كانوا بيقروا قبل إعادة الرسم.
await evalJs(
  cdp,
  `(() => {
    const all = [...document.querySelectorAll('button')].find((b) => /الكل/.test(b.textContent || ''));
    if (all) all.click();
    return true;
  })()`,
);
await sleep(500);
const finState = await evalJs(
  cdp,
  `(() => {
    const rows = document.querySelectorAll('table tbody tr').length;
    const text = document.body.innerText || '';
    const line = text.split('\\n').find((l) => /مطابق لإجمالي الملخص|مش مطابقة لمجموع البنود|بند مش معروض هنا/.test(l)) || null;
    return { rows, line };
  })()`,
);
const generalFilter = await evalJs(
  cdp,
  `(() => {
    const chip = [...document.querySelectorAll('button')].find((b) => /بنود عامة/.test(b.textContent || ''));
    if (!chip) return { ok: false, reason: 'مفيش شريحة «بنود عامة»' };
    chip.click();
    return { ok: true };
  })()`,
);
await sleep(700);
const generalRows = await evalJs(
  cdp,
  `(() => {
    const rows = [...document.querySelectorAll('table tbody tr')];
    return { rows: rows.length, text: rows.map((r) => r.innerText).join(' | ').slice(0, 400) };
  })()`,
);
const finFile = await shot(cdp, `probe-${++n}-finance-recon`);
const arMap = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
const toLatin = (t) =>
  String(t ?? '')
    .replace(/[٠-٩]/g, (d) => String(arMap[d]))
    .replace(/[٬,]/g, '');
const shownInLine = /المحمّلة: ([٠-٩0-9]+)/.exec(finState?.line ?? '');
judge(
  '٩) المالية: مجموع المعروض مطابق للإجمالي، والعدد المذكور = الصفوف، و«بنود عامة» على caseId',
  [
    ...(finState?.line ? [] : ['مفيش سطر بيوصل الإجمالي بالبنود']),
    ...(finState?.line && /مطابق لإجمالي الملخص/.test(finState.line) ? [] : [`السطر مش بيقول مطابق: ${finState?.line ?? '—'}`]),
    ...(shownInLine && Number(toLatin(shownInLine[1])) === finState.rows
      ? []
      : [`العدد في السطر (${shownInLine?.[1] ?? '—'}) مش عدد الصفوف (${finState?.rows})`]),
    ...(generalFilter?.ok ? [] : [`شريحة «بنود عامة» مش موجودة (${generalFilter?.reason ?? ''}) — caseId لازم ييجي في صف القائمة`]),
    ...(generalRows?.rows === 1 ? [] : [`تصفية «بنود عامة» رجّعت ${generalRows?.rows} صف مش ١`]),
    ...(/إيجار المكتب/.test(generalRows?.text ?? '') ? [] : ['البند العام مش ظاهر في التصفية']),
    ...(/2026\/12\/25/.test(generalRows?.text ?? '')
      ? []
      : [`استحقاق البند العام مش 2026/12/25: ${(generalRows?.text ?? '').slice(0, 120)}`]),
  ],
  { rows: finState?.rows, line: finState?.line, generalRows: generalRows?.rows },
  finFile,
);

// ============ ٣) حد الملف: ٢١ ميجا بيتمنع محليًا بنفس رقم الخادم ============
// الخادم بيرفض أكبر من ٢٠ ميجا بـ٤١٣ ورسالة بتسمّي الرقم. الشاشة بتمنعه محليًا،
// **فلازم الرقم المحلي = الرقم الجوي**، وميتعملش أي طلب أصلاً.
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/documents/` });
await sleep(2600);
const bigFile = '/tmp/probe-big.pdf';
writeFileSync(bigFile, Buffer.alloc(21 * 1024 * 1024, 0x20));
const postsBefore = readFileSync('scripts/error-states/logs/requests.log', 'utf8')
  .split('\n')
  .filter((l) => l.startsWith('POST /api/documents')).length;
await cdp.send('DOM.enable');
const dom = await cdp.send('DOM.getDocument', { depth: -1 });
const inputNode = await cdp.send('DOM.querySelector', { nodeId: dom.root.nodeId, selector: 'input[type=file]' });
const setFiles = inputNode?.nodeId
  ? await cdp
      .send('DOM.setFileInputFiles', { files: [bigFile], nodeId: inputNode.nodeId })
      .then(() => ({ ok: true }))
      .catch((e) => ({ ok: false, reason: String(e).slice(0, 80) }))
  : { ok: false, reason: 'مفيش input[type=file]' };
await sleep(1300);
const uploadClicked = await evalJs(
  cdp,
  `(() => {
    // «ارفع 1» بتاع الرفع، مش «ارفع مستندات» بتاع فتح اختيار الملفات.
    // ولو الطابور فاضي النص بيبقى «ارفع» لوحده — بنفرّق بالزرار المقفول.
    const btns = [...document.querySelectorAll('button')].filter((x) => x.offsetParent !== null);
    const b = btns.find((x) => /ارفع/.test(x.textContent || '') && !/مستندات/.test(x.textContent || ''));
    if (!b) return { ok: false, reason: 'زرار الرفع مش موجود · الأزرار: ' + btns.map((x) => (x.textContent || '').trim()).slice(0, 12).join(' | ') };
    if (b.disabled) return { ok: false, reason: 'زرار الرفع مقفول' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(1000);
const limitState = await evalJs(
  cdp,
  `(() => {
    const t = document.body.innerText || '';
    const msg = t.split('\\n').find((l) => /أكبر من الحد|٢٠ ميجابايت|٤١٣/.test(l)) || null;
    return { msg };
  })()`,
);
const postsAfter = readFileSync('scripts/error-states/logs/requests.log', 'utf8')
  .split('\n')
  .filter((l) => l.startsWith('POST /api/documents')).length;
const limitFile = await shot(cdp, `probe-${++n}-file-limit`);
judge(
  '١٠) ملف ٢١ ميجا: رسالة محلية بنفس رقم الخادم (٢٠ ميجابايت) ومفيش طلب اتبعت',
  [
    ...(setFiles.ok ? [] : [`الملف ماتحطّش في الحقل (${setFiles.reason})`]),
    ...(uploadClicked?.ok ? [] : [`زرار الرفع ماتضغطش (${uploadClicked?.reason ?? ''})`]),
    ...(limitState?.msg ? [] : ['مفيش رسالة عن حد الملف']),
    ...(/٢٠ ميجابايت/.test(limitState?.msg ?? '') ? [] : [`الرسالة مش بتقول ٢٠ ميجابايت: ${limitState?.msg ?? '—'}`]),
    ...(postsAfter === postsBefore ? [] : [`اتبعت طلب رفع رغم إن الملف أكبر من الحد (${postsBefore}→${postsAfter})`]),
  ],
  { msg: limitState?.msg, postsBefore, postsAfter },
  limitFile,
);

// ============ ٣) فورم المهمة: فاضي = رسالة محلية · رفض الخادم = نصه هو ============
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/tasks/` });
await sleep(2600);
// فورم الإضافة مخفي ورا «مهمة جديدة» — لازم يتفتح الأول.
await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /مهمة جديدة/.test(x.textContent || ''));
    if (b) b.click();
    return true;
  })()`,
);
await sleep(700);
const taskEmpty = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /إضافة مهمة/.test(x.textContent || ''));
    if (!b) return { ok: false, reason: 'زرار إضافة مهمة مش موجود' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(700);
const taskLocal = await evalJs(
  cdp,
  `(() => {
    const alerts = [...document.querySelectorAll('[role="alert"]')].map((e) => (e.textContent || '').trim()).filter(Boolean);
    return { alerts };
  })()`,
);
// الحالة التانية: عنوان سليم والخادم بيرفض بنصه الحقيقي (title مطلوب مقاس على الخادم).
// **المفتاح من غير `/api`** — الـmock بيطابق على المسار بعد البادئة (زي `/fees/*/payments`).
setFail({ 'POST /tasks': { code: 400, message: 'عنوان المهمة مطلوب' } });
const taskFilled = await evalJs(
  cdp,
  `(() => {
    const input = [...document.querySelectorAll('input')].find((el) => /ما المطلوب عمله/.test(el.getAttribute('placeholder') || ''));
    if (!input) return { ok: false, reason: 'حقل عنوان المهمة مش موجود' };
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'مراجعة عقد الإيجار');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, value: input.value };
  })()`,
);
await sleep(300);
const taskSubmit = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /إضافة مهمة/.test(x.textContent || ''));
    if (!b) return { ok: false };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(1400);
const taskState = await evalJs(
  cdp,
  `(() => {
    const alerts = [...document.querySelectorAll('[role="alert"]')].map((e) => (e.textContent || '').trim()).filter(Boolean);
    const input = [...document.querySelectorAll('input')].find((el) => /ما المطلوب عمله/.test(el.getAttribute('placeholder') || ''));
    return { alerts, titleKept: input ? input.value : null };
  })()`,
);
const taskFile = await shot(cdp, `probe-${++n}-task-form`);
setFail(null);
judge(
  '١١) المهمة: فاضي → «عنوان المهمة مطلوب» · رفض الخادم → نصه · المدخلات بتفضل',
  [
    ...(taskEmpty?.ok ? [] : [`زرار الإضافة ماتضغطش (${taskEmpty?.reason ?? ''})`]),
    ...((taskLocal?.alerts ?? []).some((t) => /عنوان المهمة/.test(t))
      ? []
      : [`مفيش رسالة محلية بتسمّي الحقل: ${JSON.stringify(taskLocal?.alerts)}`]),
    ...(taskFilled?.ok ? [] : [`حقل العنوان ماتقريش (${taskFilled?.reason ?? ''})`]),
    ...(taskSubmit?.ok ? [] : ['الإرسال التاني ماتضغطش']),
    ...((taskState?.alerts ?? []).some((t) => /عنوان المهمة مطلوب/.test(t))
      ? []
      : [`نص الخادم مش ظاهر: ${JSON.stringify(taskState?.alerts)}`]),
    ...(taskState?.titleKept === 'مراجعة عقد الإيجار' ? [] : [`العنوان اتمسح بعد الرفض: ${JSON.stringify(taskState?.titleKept)}`]),
  ],
  { local: taskLocal?.alerts, afterServer: taskState?.alerts, titleKept: taskState?.titleKept },
  taskFile,
);

// ============ ٠) حارس البناء: الفحص بيقيس التطبيق مش شاشة الدخول ============
// البناء اللي بيتعمل من غير `NEXT_PUBLIC_OPEN_ACCESS=true` بيعرض شاشة دخول، وكل سيناريو
// بيقيسها بدل الشاشة اللي بيقول إنه بيقيسها — ١٨ سيناريو طلعوا «أحمر» والسبب كان البناء
// نفسه. الحارس ده بيمنع الرن كله لو ده حصل، بدل ما يبلّغ عن عيوب مش موجودة.
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/deadlines/` });
await sleep(2600);
const buildGuard = await evalJs(
  cdp,
  `(() => ({
    path: location.pathname,
    onLogin: /\\/login\\/?$/.test(location.pathname),
    snippet: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 120),
  }))()`,
);
if (buildGuard?.onLogin) {
  console.error('STOP: البناء في out/ بيعرض شاشة الدخول — أعِد البناء بـNEXT_PUBLIC_OPEN_ACCESS=true قبل الفحص.');
  console.error(JSON.stringify(buildGuard));
  chrome.kill();
  process.exit(1);
}

// ============ ٣) الدعوة: فشل الخادم بيبان ومابيتعملش رابط كذّاب ============
// «توليد رابط دعوة» إجراء خطير: لو الخادم رفض، الشاشة مايصحّش تعرض رابط ولا تسكت.
setFail({ 'POST /clients/*/portal/invites': { code: 500, message: 'تعذّر إنشاء الدعوة — جرّب تاني' } });
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/clients/view?id=probe-client` });
await sleep(2800);
// لوحة البوابة في تاب تاني («البوابة») — الزرار مش موجود في تاب البيانات.
await evalJs(
  cdp,
  `(() => {
    const t = [...document.querySelectorAll('button')].find((x) => /^البوابة$/.test((x.textContent || '').trim()));
    if (t) t.click();
    return true;
  })()`,
);
await sleep(1200);
const inviteClicked = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /توليد رابط دعوة/.test(x.textContent || ''));
    if (!b) return { ok: false, reason: 'زرار الدعوة مش موجود' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(1500);
const inviteState = await evalJs(
  cdp,
  `(() => {
    const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
    const alerts = [...document.querySelectorAll('[role="alert"]')].filter(visible).map((e) => (e.textContent || '').trim());
    const text = document.body.innerText || '';
    const buttons = [...document.querySelectorAll('button')].filter(visible).map((x) => (x.textContent || '').trim()).slice(0, 14);
    return {
      alerts,
      hasServerError: alerts.some((t) => /تعذّر إنشاء الدعوة/.test(t)) || /تعذّر إنشاء الدعوة/.test(text),
      linkShown: /هيظهر مرة واحدة بس/.test(text),
      buttons,
      panelText: text.slice(0, 400),
    };
  })()`,
);
const inviteFile = await shot(cdp, `probe-${++n}-invite-fail`);
setFail(null);
judge(
  '١٢) الدعوة: رفض الخادم بيبان ومفيش رابط دعوة اتعرض',
  [
    ...(inviteClicked?.ok ? [] : [`زرار الدعوة ماتضغطش (${inviteClicked?.reason ?? ''})`]),
    ...(inviteState?.hasServerError ? [] : ['رسالة الخادم مش ظاهرة']),
    ...(inviteState?.linkShown ? ['رابط دعوة اتعرض رغم إن الخادم رفض — رابط بيكدب'] : []),
  ],
  inviteState,
  inviteFile,
);

// ============ ٣) PATCH الموكل: بيبعت اللي اتغيّر بس ============
// القاعدة المقاسة: الفاضي في PATCH معناه «امسح». فالفورم مايصحّش يبعت الحقول
// اللي المستخدم مالمسهاش — وإلا حفظ بسيط ممكن يمسح عنوان أو ملاحظات.
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/clients/edit?id=probe-client` });
await sleep(2600);
const edited = await evalJs(
  cdp,
  `(() => {
    const lab = [...document.querySelectorAll('label')].find((l) => /العنوان/.test(l.textContent || ''));
    const input = lab?.querySelector('input');
    if (!input) return { ok: false, reason: 'حقل العنوان مش موجود' };
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, '٢٧ شارع الجمهورية — الدور التالت');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, value: input.value };
  })()`,
);
await sleep(300);
const clickedSave = await evalJs(
  cdp,
  `(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /حفظ التعديلات/.test(b.textContent || ''));
    if (!btn) return { ok: false, reason: 'زرار الحفظ مش موجود' };
    if (btn.disabled) return { ok: false, reason: 'زرار الحفظ مقفول' };
    btn.click();
    return { ok: true };
  })()`,
);
await sleep(2000);
const logLines = readFileSync('scripts/error-states/logs/requests.log', 'utf8').trim().split('\n');
const patchLines = logLines.filter((l) => l.startsWith('PATCH /api/clients/'));
const lastPatch = patchLines[patchLines.length - 1] ?? '';
let sentKeys = null;
try {
  sentKeys = Object.keys(JSON.parse(lastPatch.slice(lastPatch.indexOf('BODY ') + 5)));
} catch {}
const patchState = { url: await evalJs(cdp, 'location.pathname'), sentKeys, lastPatch: lastPatch.slice(0, 200) };
const patchFile = await shot(cdp, `probe-${++n}-patch-body`);
judge(
  '١٣) PATCH الموكل: تغيير العنوان بس → الجسم فيه address لوحده',
  [
    ...(edited?.ok ? [] : [`حقل العنوان مش موجود (${edited?.reason ?? ''})`]),
    ...(clickedSave?.ok ? [] : [`الحفظ ماتضغطش (${clickedSave?.reason ?? ''})`]),
    ...(sentKeys ? [] : ['مفيش PATCH اتسجل في الـmock']),
    ...(sentKeys && sentKeys.length === 1 && sentKeys[0] === 'address' ? [] : [`الحقول اللي اتبعتت: ${JSON.stringify(sentKeys)}`]),
  ],
  patchState,
  patchFile,
);

// ============ ٣) ٤٠١ من جوه فورم → «انتهت جلستك» ============
// ٤٠١ حقيقي = جلسة انتهت **وتجديد الجلسة المفتوحة فشل كمان**. لو التجديد نجح،
// التطبيق بيرجع المستخدم لمكانه والإشعار بيعدّي كلمحة — فالحالة المقاسة هنا هي
// الحالة اللي المستخدم فعلًا محتاج فيها يعرف إنه لازم يسجّل دخول.
setFail({
  'POST /deadlines/*/filing': { code: 401, message: SERVER.sessionExpired },
  'POST /auth/open': { code: 401, message: SERVER.sessionExpired },
});
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/deadlines/` });
await sleep(2500);
await evalJs(
  cdp,
  `(() => {
    const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
    const t = btns.find((b) => /إيداع/.test(b.textContent || ''));
    if (t) t.click();
    return true;
  })()`,
);
await sleep(800);
await evalJs(cdp, CLEAR_FILING);
await sleep(200);
await evalJs(cdp, SUBMIT_FILING);
await sleep(2000);
const expiredState = await evalJs(cdp, READ_FILING);
const expiredFile = await shot(cdp, `probe-${++n}-expired`);
judge(
  '١٤) ٤٠١ من جوه فورم → شاشة الدخول بتقول «انتهت جلستك»',
  [
    ...(expiredState?.url?.includes('/login') ? [] : [`المسار مش الدخول: ${expiredState?.url}`]),
    ...expectAll(expiredState, { mustInclude: ['انتهت جلستك'] }),
  ],
  expiredState,
  expiredFile,
);

// ============ ٤) تاب جديد على /login/ من غير ٤٠١ → مفيش سطر «انتهت جلستك» ============
// بنسيب /auth/open فاشل عشان شاشة الدخول تفضل ظاهرة (لو نجح بتعيد الجلسة وتحوّل للرئيسية).
setFail({ 'POST /auth/open': { code: 401, message: SERVER.sessionExpired } });
const fresh = await connect(`${SITE}${PREFIX}/login/`);
await sleep(1200);
const freshState = await evalJs(fresh, READ_FILING);
const freshFile = await shot(fresh, `probe-${++n}-fresh-login`);
judge(
  '١٥) تاب جديد على /login/ → مفيش «انتهت جلستك» (مش نص ثابت)',
  [
    ...(freshState?.url?.includes('/login') ? [] : [`المسار مش الدخول: ${freshState?.url}`]),
    ...expectAll(freshState, { mustNotInclude: ['انتهت جلستك'] }),
  ],
  freshState,
  freshFile,
);

// ============ ٣) الدعوة: مسار النجاح ============
// السيناريو ١٢ بيقيس الرفض بس. من غير الحالة دي إحنا عارفين إن الشاشة بترفض صح
// ومش عارفين إنها بتنجح. الفيكستشر `clients__probe-client__portal__invites.POST.json`
// بيرجّع توكن معروف، فالفحص بيتأكد إن **نفس** التوكن هو اللي ظهر في الرابط — مش أي
// رابط — وإن الرابط مابيتشالش من الشاشة لوحده، لأن الخادم مابيرجّعوش تاني.
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/clients/view?id=probe-client` });
await sleep(2800);
await evalJs(
  cdp,
  `(() => {
    const t = [...document.querySelectorAll('button')].find((x) => /^البوابة$/.test((x.textContent || '').trim()));
    if (t) t.click();
    return true;
  })()`,
);
await sleep(1400);
const okClicked = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /توليد رابط دعوة/.test(x.textContent || ''));
    if (!b) return { ok: false, reason: 'زرار الدعوة مش موجود' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(1800);
const okState = await evalJs(
  cdp,
  `(() => {
    const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
    const alerts = [...document.querySelectorAll('[role="alert"]')].filter(visible).map((e) => (e.textContent || '').trim());
    const text = document.body.innerText || '';
    const ltr = [...document.querySelectorAll('[dir="ltr"]')].filter(visible).map((e) => (e.textContent || '').trim());
    const link = ltr.find((t) => t.includes('/portal/')) || '';
    const activeRows = [...document.querySelectorAll('tbody tr')].filter((r) => /شغالة/.test(r.textContent || '')).length;
    return {
      alerts,
      hasServerError: /تعذّر إنشاء الدعوة/.test(text),
      linkShown: /هيظهر مرة واحدة بس/.test(text),
      link,
      tokenInLink: link.includes('probe-token-9f3c1a7e5b2d'),
      activeRows,
      expiryShown: /2026\\/12\\/30/.test(text),
      dismissButton: [...document.querySelectorAll('button')].filter(visible).some((b) => /شيله من الشاشة/.test(b.textContent || '')),
    };
  })()`,
);
const okFile = await shot(cdp, `probe-${++n}-invite-ok`);
judge(
  '١٦) الدعوة: مسار النجاح — الرابط ظاهر بالتوكن اللي الخادم ردّ بيه',
  [
    ...(okClicked?.ok ? [] : [`زرار الدعوة ماتضغطش (${okClicked?.reason ?? ''})`]),
    ...(okState?.hasServerError ? ['رسالة فشل ظاهرة مع إن الخادم قبل'] : []),
    ...(okState?.linkShown ? [] : ['خانة الرابط مش ظاهرة بعد النجاح']),
    ...(okState?.tokenInLink ? [] : [`الرابط مش حامل توكن الخادم: ${JSON.stringify(okState?.link)}`]),
    ...(okState?.dismissButton ? [] : ['زرار الشيل مش موجود — الرابط مالوش طريقة تتشال']),
    ...(okState?.activeRows === 1 ? [] : [`صفوف الدعوات الشغالة: ${okState?.activeRows} (المفروض ١)`]),
    ...(okState?.expiryShown ? [] : ['تاريخ انتهاء الدعوة (2026/12/30) مش معروض']),
  ],
  okState,
  okFile,
);

// الشيل بزرار صريح بس: لو الشاشة شالته لوحدها، الرابط بيضيع للأبد.
const dismissClicked = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /شيله من الشاشة/.test(x.textContent || ''));
    if (!b) return { ok: false, reason: 'زرار الشيل مش موجود' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(700);
const afterDismiss = await evalJs(
  cdp,
  `(() => {
    const text = document.body.innerText || '';
    return {
      linkShown: /هيظهر مرة واحدة بس/.test(text),
      activeRows: [...document.querySelectorAll('tbody tr')].filter((r) => /شغالة/.test(r.textContent || '')).length,
    };
  })()`,
);
const dismissFile = await shot(cdp, `probe-${++n}-invite-dismiss`);
judge(
  '١٧) الرابط بيتشال بزرار صريح بس — والقايمة بتفضل شايفة الدعوة',
  [
    ...(dismissClicked?.ok ? [] : [`زرار الشيل ماتضغطش (${dismissClicked?.reason ?? ''})`]),
    ...(afterDismiss?.linkShown ? ['الرابط لسه معروض بعد الضغط على الشيل'] : []),
    ...(afterDismiss?.activeRows === 1 ? [] : [`الدعوة مشيت من القايمة بعد شيل الرابط: ${afterDismiss?.activeRows}`]),
  ],
  afterDismiss,
  dismissFile,
);

// ============ ٤) أرشفة قضية: تأكيد مكتوب قبل أي إرسال ============
// «أي زرار خطير لازم تأكيد قبل التنفيذ، ومكتوب فيه إيه اللي هيحصل.» الأرشفة مش مسح،
// بس بتشيل القضية من القايمة النشطة — فالتأكيد لازم يقول ده، ولازم **مافيش طلب** يتبعت
// قبل ما المستخدم يكتب كلمة التأكيد. الحالة دي بتقيس الاتنين.
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/cases/` });
await sleep(2600);
// عدد سطور السجل قبل الفتح: السجل بيتراكم على كل السيناريوهات، فالعدّ لازم يكون من نقطة الصفر دي.
const archLogBase = readFileSync('scripts/error-states/logs/requests.log', 'utf8').trim().split('\n').length;
const archOpen = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /^أرشفة$/.test((x.textContent || '').trim()));
    if (!b) return { ok: false, reason: 'زرار الأرشفة مش موجود' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(900);
const archState = await evalJs(
  cdp,
  `(() => {
    const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
    const text = document.body.innerText || '';
    const confirmBtn = [...document.querySelectorAll('button')].find((b) => /أرشف القضية/.test(b.textContent || ''));
    // الخانة بتتحدد من اللابل بتاعها: شاشة القضايا فيها خانة بحث، وأول input مرئي مش هو دايلوج التأكيد.
    const label = [...document.querySelectorAll('label')].find((l) => /عشان تأكد/.test(l.textContent || ''));
    const input = label ? document.getElementById(label.getAttribute('for') || '') : null;
    return {
      dialogTitle: /أرشفة القضية/.test(text),
      saysWhatHappens: /هتتشال من القايمة النشطة/.test(text) && /مش بتتمسح/.test(text),
      confirmDisabled: confirmBtn ? confirmBtn.disabled : null,
      hasInput: Boolean(input),
      confirmWord: label ? (label.textContent || '').replace(/\s+/g, ' ').trim() : null,
    };
  })()`,
);
const archLog1 = readFileSync('scripts/error-states/logs/requests.log', 'utf8').trim().split('\n').slice(archLogBase);
const archivePosts = archLog1.filter((l) => /^POST \/api\/cases\/[^/]+\/archive/.test(l)).length;
const archFile = await shot(cdp, `probe-${++n}-case-archive-confirm`);
judge(
  '١٨) أرشفة قضية: التأكيد بيقول اللي هيحصل، ومفيش طلب قبل الكلمة',
  [
    ...(archOpen?.ok ? [] : [`زرار الأرشفة ماتضغطش (${archOpen?.reason ?? ''})`]),
    ...(archState?.dialogTitle ? [] : ['دايلوج التأكيد مش ظاهر']),
    ...(archState?.saysWhatHappens ? [] : ['التأكيد مش بيقول إن القضية هتتشال من القايمة ومش هتتمسح']),
    ...(archState?.confirmDisabled === true ? [] : [`زرار التأكيد مش مقفول قبل الكلمة (${archState?.confirmDisabled})`]),
    ...(archState?.hasInput ? [] : ['مفيش خانة لكتابة كلمة التأكيد']),
    ...(archivePosts === 0 ? [] : [`فيه ${archivePosts} طلب أرشفة اتبعت قبل التأكيد`]),
  ],
  { ...archState, archivePosts },
  archFile,
);

// ============ ٤) الأرشفة لما الخادم يرفض: نصه جوّه الدايلوج ============
// رفض الخادم مايصحّش يقفل الدايلوج ولا يطلع للمستخدم خام — بيتقال جوّه الدايلوج،
// والقضية تفضل في مكانها.
setFail({ 'POST /cases/*/archive': { code: 409, message: 'مينفعش تأرشف قضية عليها جلسة قادمة' } });
const archTyped = await evalJs(
  cdp,
  `(() => {
    const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
    // ممكن يكون فيه أكتر من دايلوج تأكيد مركّب في الشاشة — الخانة المطلوبة هي **المرئية**.
    const labels = [...document.querySelectorAll('label')].filter((l) => /عشان تأكد/.test(l.textContent || ''));
    const input = labels
      .map((l) => document.getElementById(l.getAttribute('for') || ''))
      .find((i) => i && i.offsetParent !== null);
    if (!input) return { ok: false, reason: 'خانة التأكيد مش موجودة' };
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'أرشفة');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, value: input.value };
  })()`,
);
await sleep(400);
const archConfirm = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /أرشف القضية/.test(x.textContent || ''));
    if (!b) return { ok: false, reason: 'زرار التأكيد مش موجود' };
    if (b.disabled) return { ok: false, reason: 'زرار التأكيد لسه مقفول بعد كتابة الكلمة' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(1600);
const archFailState = await evalJs(
  cdp,
  `(() => {
    const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
    const text = document.body.innerText || '';
    const alerts = [...document.querySelectorAll('[role="alert"]')].filter(visible).map((e) => (e.textContent || '').trim());
    return {
      dialogStillOpen: /أرشف القضية/.test(text),
      serverText: /مينفعش تأرشف قضية عليها جلسة قادمة/.test(text),
      rawJson: /\{"error"|"code":|Internal Server/.test(text),
      alerts,
    };
  })()`,
);
const archFailFile = await shot(cdp, `probe-${++n}-case-archive-fail`);
setFail(null);
judge(
  '١٩) أرشفة قضية: رفض الخادم بيتقال جوّه الدايلوج ومفيش رد خام',
  [
    ...(archTyped?.ok ? [] : [`كتابة كلمة التأكيد فشلت (${archTyped?.reason ?? ''})`]),
    ...(archConfirm?.ok ? [] : [`زرار التأكيد ماتضغطش (${archConfirm?.reason ?? ''})`]),
    ...(archFailState?.dialogStillOpen ? [] : ['الدايلوج اتقفل رغم إن الخادم رفض']),
    ...(archFailState?.serverText ? [] : ['نص رفض الخادم مش ظاهر']),
    ...(archFailState?.rawJson ? ['رد سيرفر خام ظاهر للمستخدم'] : []),
  ],
  archFailState,
  archFailFile,
);

// ============ ٥) حذف حساب: تأكيد مكتوب + رفض الخادم جوّه الدايلوج ============
// حذف حساب إجراء على **إنسان**: لازم يقول إيه اللي هيحصل، ومايتبعتش قبل الكلمة.
// والحساب الإداري مالوش «حذف» أصلاً — فالتجربة بتدور على صف مش إداري.
setFail(null);
// **الجلسة لازم ترجع الأول.** سيناريوهات ٤٠١ (١٤/١٥) بتشيل التوكن من localStorage بقصد،
// فأي شاشة بعدهم بتروح /login. الشاشة دي مش بتقيس الجلسة — بتقيس دايلوج الحذف.
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/admin/users/` });
await sleep(1200);
await evalJs(cdp, `(() => { localStorage.setItem('hl_token', 'probe-session'); return localStorage.getItem('hl_token'); })()`);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/admin/users/` });
await sleep(2800);
// القايمة بتترسم بعد الضغط بمهلة — فكل محاولة: اضغط الزرار، استنى، وبعدين دوّر على البند.
// (الضغط والبحث في نفس اللحظة كان بيرجّع «مفيش بند» والقايمة لسه ما اتفتحتش.)
// نفس القاعدة: العدّ من بداية السيناريو مش من بداية التشغيل.
const userLogBase = readFileSync('scripts/error-states/logs/requests.log', 'utf8').trim().split('\n').length;
let triggerCount = await evalJs(
  cdp,
  `[...document.querySelectorAll('button[aria-label]')].filter((b) => /^خيارات/.test(b.getAttribute('aria-label') || '')).length`,
);
// ساعات القايمة بتتأخر عن الـ٢٨٠٠ مللي (الشاشة بتقرا /users و/auth/me). بنستنى مرة زيادة
// قبل ما نقول «مفيش صف» — وإلا الفحص بيبلّغ عن غياب الصفوف وهو بيسابق الرسم.
if (Number(triggerCount || 0) === 0) {
  await sleep(2000);
  triggerCount = await evalJs(
    cdp,
    `[...document.querySelectorAll('button[aria-label]')].filter((b) => /^خيارات/.test(b.getAttribute('aria-label') || '')).length`,
  );
}
// ساعات الشاشة بترجع لـ/login (الجلسة بتبقى اختفت بعد سيناريوهات ٤٠١) — ولو حصل،
// لازم الفحص يقول ده بالاسم بدل «مفيش صف»، وإلا بيبان كأن الزرار اتشال من الشاشة.
const usersWhere = await evalJs(
  cdp,
  `(() => ({ path: location.pathname, snippet: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 160) }))()`,
);
let userDeleteOpen = {
  ok: false,
  reason: `مفيش صف فيه «حذف الحساب» متاح (${usersWhere?.path} — ${usersWhere?.snippet})`,
  triggers: triggerCount,
  at: usersWhere,
};
for (let i = 0; i < Number(triggerCount || 0); i++) {
  await evalJs(
    cdp,
    `(() => {
      const t = [...document.querySelectorAll('button[aria-label]')].filter((b) => /^خيارات/.test(b.getAttribute('aria-label') || ''));
      if (t[${i}]) t[${i}].click();
      return true;
    })()`,
  );
  await sleep(450);
  const picked = await evalJs(
    cdp,
    `(() => {
      const b = [...document.querySelectorAll('button')].find((x) => /^حذف الحساب$/.test((x.textContent || '').trim()) && !x.disabled);
      if (!b) return { ok: false };
      b.click();
      return { ok: true };
    })()`,
  );
  if (picked?.ok) {
    userDeleteOpen = { ok: true, triggers: triggerCount };
    break;
  }
}
await sleep(900);
const userDeleteState = await evalJs(
  cdp,
  `(() => {
    const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
    const text = document.body.innerText || '';
    // «حذف الحساب» موجود كمان كبند في قايمة الصفوف (ومقفول للإداريين). زرار الدايلوج هو
    // **آخر** واحد في ترتيب الصفحة، لأن الدايلوج بيترسم في نهاية الـbody.
    const matches = [...document.querySelectorAll('button')].filter((b) => /^حذف الحساب$/.test((b.textContent || '').trim()));
    const confirmBtn = matches[matches.length - 1];
    const label = [...document.querySelectorAll('label')].find((l) => /عشان تأكد/.test(l.textContent || ''));
    return {
      dialogTitle: /حذف الحساب/.test(text),
      saysWhatHappens: /هيتشال من قايمة المستخدمين/.test(text) && /بتفضل زي ما هي/.test(text),
      confirmDisabled: confirmBtn ? confirmBtn.disabled : null,
      confirmWord: label ? (label.textContent || '').replace(/\\s+/g, ' ').trim() : null,
    };
  })()`,
);
const userLog = readFileSync('scripts/error-states/logs/requests.log', 'utf8').trim().split('\n').slice(userLogBase);
const userDeletes = userLog.filter((l) => /^DELETE \/api\/users\//.test(l)).length;
const userFile = await shot(cdp, `probe-${++n}-user-delete-confirm`);
judge(
  '٢٠) حذف حساب: التأكيد بيقول اللي هيحصل، ومفيش طلب حذف قبل الكلمة',
  [
    ...(userDeleteOpen?.ok ? [] : [`دايلوج الحذف ماتفتحش (${userDeleteOpen?.reason ?? ''} · خيارات: ${userDeleteOpen?.triggers})`]),
    ...(userDeleteState?.dialogTitle ? [] : ['دايلوج حذف الحساب مش ظاهر']),
    ...(userDeleteState?.saysWhatHappens ? [] : ['التأكيد مش بيقول إن الحساب هيتشال والقضايا بتفضل']),
    ...(userDeleteState?.confirmDisabled === true ? [] : [`زرار الحذف مش مقفول قبل الكلمة (${userDeleteState?.confirmDisabled})`]),
    ...(userDeleteState?.confirmWord ? [] : ['خانة كلمة التأكيد مش موجودة']),
    ...(userDeletes === 0 ? [] : [`فيه ${userDeletes} طلب حذف اتبعت قبل التأكيد`]),
  ],
  { ...userDeleteState, userDeletes },
  userFile,
);

setFail({ 'DELETE /users/*': { code: 409, message: 'مينفعش تحذف حساب عليه قضايا مفتوحة — علّقه بدل الحذف' } });
// الدايلوج ممكن يكون اتقفل بين السيناريوهين (الضغط على «إغلاق» أو تنقّل). بنتأكد إنه مفتوح
// قبل الكتابة، ولو مش مفتوح بنفتحه تاني — وإلا السيناريو بيقيس غياب الدايلوج مش رفض الخادم.
const userDialogReady = await evalJs(
  cdp,
  `Boolean([...document.querySelectorAll('label')].find((l) => /عشان تأكد/.test(l.textContent || '') && document.getElementById(l.getAttribute('for') || '')?.offsetParent !== null))`,
);
if (!userDialogReady) {
  await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/admin/users/` });
  await sleep(2600);
  const triggers = await evalJs(
    cdp,
    `[...document.querySelectorAll('button[aria-label]')].filter((b) => /^خيارات/.test(b.getAttribute('aria-label') || '')).length`,
  );
  for (let i = 0; i < Number(triggers || 0); i++) {
    await evalJs(
      cdp,
      `(() => {
        const t = [...document.querySelectorAll('button[aria-label]')].filter((b) => /^خيارات/.test(b.getAttribute('aria-label') || ''));
        if (t[${i}]) t[${i}].click();
        return true;
      })()`,
    );
    await sleep(450);
    const picked = await evalJs(
      cdp,
      `(() => {
        const b = [...document.querySelectorAll('button')].find((x) => /^حذف الحساب$/.test((x.textContent || '').trim()) && !x.disabled);
        if (!b) return { ok: false };
        b.click();
        return { ok: true };
      })()`,
    );
    if (picked?.ok) break;
  }
  await sleep(800);
}

const userTyped = await evalJs(
  cdp,
  `(() => {
    // ممكن يكون فيه أكتر من دايلوج تأكيد مركّب في الشاشة — الخانة المطلوبة هي **المرئية**.
    const labels = [...document.querySelectorAll('label')].filter((l) => /عشان تأكد/.test(l.textContent || ''));
    const input = labels
      .map((l) => document.getElementById(l.getAttribute('for') || ''))
      .find((i) => i && i.offsetParent !== null);
    if (!input) return { ok: false, reason: 'خانة التأكيد مش موجودة' };
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'حذف');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true };
  })()`,
);
await sleep(400);
const userConfirm = await evalJs(
  cdp,
  `(() => {
    const all = [...document.querySelectorAll('button')].filter((x) => /^حذف الحساب$/.test((x.textContent || '').trim()));
    const b = all[all.length - 1];
    if (!b) return { ok: false, reason: 'زرار الحذف مش موجود' };
    if (b.disabled) return { ok: false, reason: 'زرار الحذف لسه مقفول بعد الكلمة' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(1600);
const userFailState = await evalJs(
  cdp,
  `(() => {
    const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
    const text = document.body.innerText || '';
    return {
      dialogStillOpen: /هيتشال من قايمة المستخدمين/.test(text),
      serverText: /مينفعش تحذف حساب عليه قضايا مفتوحة/.test(text),
      rawJson: /\\{"error"|"code":|Internal Server/.test(text),
      alerts: [...document.querySelectorAll('[role="alert"]')].filter(visible).map((e) => (e.textContent || '').trim()),
    };
  })()`,
);
const userFailFile = await shot(cdp, `probe-${++n}-user-delete-fail`);
setFail(null);
judge(
  '٢١) حذف حساب: رفض الخادم بيتقال جوّه الدايلوج ومفيش رد خام',
  [
    ...(userTyped?.ok ? [] : [`كتابة الكلمة فشلت (${userTyped?.reason ?? ''})`]),
    ...(userConfirm?.ok ? [] : [`زرار الحذف ماتضغطش (${userConfirm?.reason ?? ''})`]),
    ...(userFailState?.dialogStillOpen ? [] : ['الدايلوج اتقفل رغم إن الخادم رفض']),
    ...(userFailState?.serverText ? [] : ['نص رفض الخادم مش ظاهر']),
    ...(userFailState?.rawJson ? ['رد سيرفر خام ظاهر للمستخدم'] : []),
  ],
  userFailState,
  userFailFile,
);

// ============ ٦) صفحة التوقيع العامة: مفيش رسالة سيرفر خام للعميل ============
// التوكن المقطوع بيعدّي على بوابة الجلسة ويرجع ٤٠١ برسالة `unauthorized` لاتينية. الموقّع
// من برّه المكتب مش محتاج يعرف حاجة عن الجلسات — لازم يشوف رسالة عربية واحدة واضحة.
setFail({ 'GET /sign-requests/*': { code: 401, message: 'unauthorized' } });
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/sign/?token=${'A'.repeat(40)}` });
await sleep(2800);
const signRaw = await evalJs(
  cdp,
  `(() => {
    const text = document.body.innerText || '';
    return {
      url: location.pathname,
      hasLoginForm: Boolean(document.querySelector('input[type="password"]')),
      fallback: /الرابط غلط أو مقطوع/.test(text),
      rawLatin: /unauthorized/i.test(text),
      text: text.replace(/\\s+/g, ' ').slice(0, 200),
    };
  })()`,
);
const signRawFile = await shot(cdp, `probe-${++n}-sign-raw-401`);
setFail(null);
judge(
  '٢٢) صفحة التوقيع: ٤٠١ لاتينية من الخادم → رسالة عربية، مش «unauthorized»',
  [
    ...(signRaw?.fallback ? [] : ['الرسالة العربية البديلة مش ظاهرة']),
    ...(signRaw?.rawLatin ? ['رسالة سيرفر لاتينية خام ظاهرة للمستخدم'] : []),
    ...(signRaw?.hasLoginForm ? ['الصفحة عرضت فورم دخول بدل رسالة'] : []),
  ],
  signRaw,
  signRawFile,
);

// ورسالة الخادم العربية الصح بتعدّي زي ما هي — الفلتر مش بيمسح كل حاجة.
setFail({ 'GET /sign-requests/*': { code: 404, message: 'رابط التوقيع غير صحيح' } });
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/sign/?token=${'B'.repeat(40)}` });
await sleep(2600);
const signAr = await evalJs(
  cdp,
  `(() => {
    const text = document.body.innerText || '';
    return {
      serverText: /رابط التوقيع غير صحيح/.test(text),
      fallback: /الرابط غلط أو مقطوع/.test(text),
      text: text.replace(/\\s+/g, ' ').slice(0, 200),
    };
  })()`,
);
const signArFile = await shot(cdp, `probe-${++n}-sign-arabic-404`);
setFail(null);
judge(
  '٢٣) صفحة التوقيع: رسالة الخادم العربية بتوصل زي ما هي',
  [...(signAr?.serverText ? [] : ['نص الخادم العربي مش ظاهر']), ...(signAr?.fallback ? ['الرسالة البديلة ظهرت بدل نص الخادم العربي'] : [])],
  signAr,
  signArFile,
);

// ============ ٧) مقارنة نص القاعدة: النصين جنب بعض مع تمييز الفرق ============
// تنبيه «النص اتغيّر» لوحده بيقول للمحامي إن فيه تغيير ومش بيقوله إيه. الحالة دي بتتأكد
// إن النصين الاتنين معروضين، وإن الكلمة اللي اتغيّرت متعلّمة في الاتجاهين، وإن الاعتماد
// (إمتى ومين) مكتوب.
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/deadlines/` });
await sleep(2800);
const ruleCompare = await evalJs(
  cdp,
  `(() => {
    const text = document.body.innerText || '';
    const spans = [...document.querySelectorAll('span')];
    // «المعتمد» على الشمال فالمشال منه هو النص القديم («يوم واحد»)، والمضاف على اليمين هو
    // النص الحالي («يومان»). عكس الاتجاهين هو اللي خلّى الفحص يفشل أول مرة.
    const removed = spans.find((s) => /line-through/.test(s.style.textDecoration || '') && /يوم واحد/.test(s.textContent || ''));
    const added = spans.find((s) => (s.style.background || '').includes('40, 120, 80') && /يومان/.test(s.textContent || ''));
    const sources = [...document.querySelectorAll('details')].filter((d) => /المصدر القانوني/.test((d.querySelector('summary') || {}).textContent || ''));
    return {
      // «المصدر القانوني» بتتفتح لوحدها لما النص متغيّر، وبتفضل مطوية لما لأ.
      sourcesTotal: sources.length,
      sourcesOpen: sources.filter((d) => d.open).length,
      heading: /النص القانوني اتغيّر بعد اعتماد القاعدة/.test(text),
      bothLabels: /النص المعتمد/.test(text) && /النص الحالي/.test(text),
      approver: /اعتمده محمد حمزة مهدي/.test(text),
      approvedDate: /2026/.test(text),
      removedMarked: Boolean(removed),
      addedMarked: Boolean(added),
      snippet: text.replace(/\\s+/g, ' ').slice(0, 240),
    };
  })()`,
);
const ruleFile = await shot(cdp, `probe-${++n}-rule-compare`);
judge(
  '٢٤) مقارنة نص القاعدة: النصين معروضين والفرق متعلّم والاعتماد مكتوب',
  [
    ...(ruleCompare?.sourcesTotal >= 2 ? [] : [`عدد «المصدر القانوني» في الصفحة: ${ruleCompare?.sourcesTotal} (المفروض ٢ على الأقل)`]),
    ...(ruleCompare?.sourcesOpen === 1
      ? []
      : [`المفتوح من «المصدر القانوني»: ${ruleCompare?.sourcesOpen} — المفروض ١ بس (اللي نصه متغيّر)`]),
    ...(ruleCompare?.heading ? [] : ['عنوان «النص القانوني اتغيّر» مش ظاهر']),
    ...(ruleCompare?.bothLabels ? [] : ['النصين مش معروضين جنب بعض']),
    ...(ruleCompare?.removedMarked ? [] : ['الكلمة المشالة مش متعلّمة (خط فوقها)']),
    ...(ruleCompare?.addedMarked ? [] : ['الكلمة المضافة مش متعلّمة']),
    ...(ruleCompare?.approver ? [] : ['مين اعتمد مش مكتوب']),
  ],
  ruleCompare,
  ruleFile,
);

// ============ ٨) فتح الباب المفتوح: أخطر إجراء في النظام ============
// فتح الباب بيسمح لأي حد عنده لينك المكتب يدخل من غير باسورد. لازم التأكيد يقول ده بالحرف،
// ومايتبعتش أي طلب قبل ما المستخدم يكتب كلمة التأكيد اللي الشاشة نفسها بتقولها.
setFail(null);
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/admin/access/` });
await sleep(2800);
const accessLogBase = readFileSync('scripts/error-states/logs/requests.log', 'utf8').trim().split('\n').length;
const accessOpen = await evalJs(
  cdp,
  `(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /فتح الباب/.test(x.textContent || ''));
    if (!b) return { ok: false, reason: 'زرار فتح الباب مش موجود' };
    b.click();
    return { ok: true };
  })()`,
);
await sleep(900);
const accessState = await evalJs(
  cdp,
  `(() => {
    const text = document.body.innerText || '';
    const labels = [...document.querySelectorAll('label')].filter((l) => /عشان تأكد/.test(l.textContent || ''));
    const label = labels.map((l) => ({ l, i: document.getElementById(l.getAttribute('for') || '') })).find((x) => x.i && x.i.offsetParent !== null);
    const word = label ? (label.l.textContent || '').replace(/\\s+/g, ' ').replace(/^.*?اكتب:\\s*/, '').trim() : null;
    const btns = [...document.querySelectorAll('button')].filter((b) => /افتح الباب/.test(b.textContent || ''));
    const confirmBtn = btns[btns.length - 1];
    return {
      title: /فتح الباب/.test(text),
      saysWhatHappens: /هيدخل من غير باسورد/.test(text) && /اقفله أول ما تخلص/.test(text),
      word,
      confirmDisabled: confirmBtn ? confirmBtn.disabled : null,
    };
  })()`,
);
const _accessTyped = accessState?.word
  ? await evalJs(
      cdp,
      `(() => {
        const labels = [...document.querySelectorAll('label')].filter((l) => /عشان تأكد/.test(l.textContent || ''));
        const input = labels.map((l) => document.getElementById(l.getAttribute('for') || '')).find((i) => i && i.offsetParent !== null);
        if (!input) return { ok: false };
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, ${JSON.stringify('')} + ${JSON.stringify(accessState?.word ?? '')});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true };
      })()`,
    )
  : { ok: false };
await sleep(400);
const accessEnabled = await evalJs(
  cdp,
  `(() => {
    const btns = [...document.querySelectorAll('button')].filter((b) => /افتح الباب/.test(b.textContent || ''));
    const b = btns[btns.length - 1];
    return { exists: Boolean(b), disabled: b ? b.disabled : null };
  })()`,
);
const accessLog = readFileSync('scripts/error-states/logs/requests.log', 'utf8').trim().split('\n').slice(accessLogBase);
const accessPosts = accessLog.filter((l) => /^(POST|PATCH) \/api\/settings\//.test(l)).length;
const accessFile = await shot(cdp, `probe-${++n}-open-door-confirm`);
judge(
  '٢٥) فتح الباب المفتوح: التأكيد بيقول الخطر، والكلمة مطلوبة قبل أي طلب',
  [
    ...(accessOpen?.ok ? [] : [`زرار فتح الباب ماتضغطش (${accessOpen?.reason ?? ''})`]),
    ...(accessState?.saysWhatHappens ? [] : ['التأكيد مش بيقول إن أي حد هيدخل من غير باسورد']),
    ...(accessState?.word ? [] : ['الشاشة مش بتقول للمستخدم يكتب إيه']),
    ...(accessState?.confirmDisabled === true ? [] : [`زرار التأكيد مش مقفول قبل الكلمة (${accessState?.confirmDisabled})`]),
    ...(accessPosts === 0 ? [] : [`فيه ${accessPosts} طلب إعدادات اتبعت قبل التأكيد`]),
    ...(accessEnabled?.disabled === false ? [] : [`الزرار لسه مقفول بعد كتابة الكلمة (${accessEnabled?.disabled})`]),
  ],
  { ...accessState, accessPosts, afterTyping: accessEnabled },
  accessFile,
);

rmSync(FAIL_FILE, { force: true });

// ============ ٢٦) الشاشات الخمسة: الخطأ مقابل الفاضي ============
// القاعدة اللي بنقيسها: «مفيش بيانات» و«الخادم وقع» مش المفروض يبقوا نفس الشاشة.
// الفاضي بيقول مفيش حاجة، والخطأ بيقول «تعذّر تحميل» ويعرض سبب الخادم، و`error` بيغلب `empty`.
// كل مسار هنا مقروء من الكود (`src/features/**`) مش من التخمين، وعنوان الشاشة الفاضية
// مقروء من الـ`EmptyState` نفسه — لو النص اتغيّر الفحص يفشل بدل ما يعدّي على شاشة تانية.
const EMPTY_TITLES = {
  documents: 'مفيش مستندات مرفوعة',
  experts: 'مفيش مكاتب خبراء مسجلة',
  appeals: 'مفيش طعون مسجلة',
  finance: 'مفيش بنود مسجلة',
  audit: 'مفيش حركات مطابقة',
};
const SCREENS = [
  { key: 'documents', name: 'المستندات', url: '/documents/', errPath: '/documents', emptyPath: '/documents', empty: { items: [] } },
  {
    key: 'experts',
    name: 'الخبراء',
    url: '/experts/',
    errPath: '/experts/offices',
    emptyPath: '/experts/offices',
    empty: { items: [], total: 0, page: 1, limit: 20 },
  },
  {
    key: 'appeals',
    name: 'الطعون',
    url: '/appeals/',
    errPath: '/appeals',
    emptyPath: '/appeals',
    empty: { items: [], total: 0, page: 1, perPage: 20 },
  },
  { key: 'finance', name: 'الفواتير', url: '/finance/', errPath: '/finance/summary', emptyPath: '/fees', empty: { items: [], total: 0 } },
  {
    key: 'audit',
    name: 'الإدارة (سجل التدقيق)',
    url: '/admin/audit/',
    errPath: '/admin/audit',
    emptyPath: '/admin/audit',
    empty: { items: [], total: 0 },
  },
];
const SCREEN_500 = 'خطأ مقصود ٥٠٠ من الـmock — سبب الخادم';
const READ_SCREEN = `(() => {
  const body = (document.body.innerText || '').replace(/\\s+/g, ' ');
  const empties = [...document.querySelectorAll('.ds-empty')].map((e) => (e.textContent || '').replace(/\\s+/g, ' ').trim()).filter(Boolean);
  return { body: body.slice(0, 2000), empties };
})()`;

for (const sc of SCREENS) {
  const emptyTitle = EMPTY_TITLES[sc.key];
  setFail({ [`GET ${sc.errPath}`]: { code: 500, message: SCREEN_500 } });
  await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}${sc.url}` });
  await sleep(3000);
  const errState = await evalJs(cdp, READ_SCREEN);
  const errFile = await shot(cdp, `probe-${++n}-${sc.key}-500`);
  const errBody = errState?.body ?? '';
  judge(
    `٢٦.${sc.key}.أ) ${sc.name}: ٥٠٠ → «تعذّر تحميل» مش «مفيش بيانات»`,
    [
      ...(/تعذّر تحميل/.test(errBody) ? [] : ['شاشة الخطأ مش ظاهرة (مفيش «تعذّر تحميل»)']),
      ...(errBody.includes(emptyTitle) ? [`الشاشة بتقول «${emptyTitle}» مع إن الخادم وقع`] : []),
      // مش بنشترط نص الخادم بعينه: الشاشة اللي بتقول «تعذّر تحميل البيانات» بنصها هي
      // مش بتسريب رد سيرفر خام، وده مسموح. اللي ممنوع: نص تقني خام يوصل للمستخدم.
      ...(/Internal Server Error|TypeError|ReferenceError|\bundefined\b|\bNaN\b/.test(errBody) ? ['نص تقني خام ظاهر للمستخدم'] : []),
    ],
    { saw: errBody.slice(0, 240), empties: errState?.empties },
    errFile,
  );

  setFail({ [`GET ${sc.emptyPath}`]: { code: 200, body: sc.empty } });
  await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}${sc.url}` });
  await sleep(3000);
  const emptyState = await evalJs(cdp, READ_SCREEN);
  const emptyFile = await shot(cdp, `probe-${++n}-${sc.key}-empty`);
  const emptyBody = emptyState?.body ?? '';
  judge(
    `٢٦.${sc.key}.ب) ${sc.name}: قايمة فاضية → «${emptyTitle}» مش شاشة خطأ`,
    [
      ...(emptyBody.includes(emptyTitle) ? [] : [`العنوان الفاضي «${emptyTitle}» مش ظاهر`]),
      ...(/تعذّر تحميل/.test(emptyBody) ? ['شاشة خطأ ظاهرة على قايمة فاضية'] : []),
    ],
    { saw: emptyBody.slice(0, 240), empties: emptyState?.empties },
    emptyFile,
  );
}

// ============ ٢٧) الأجندة والعلامات: من قايمة المسح، مش من التخمين ============
// الاتنين فيهم `error` متاح في النطاق و`ErrorState` بيترسم، بس `EmptyState` مش محمي بيه.
const EXTRA_SCREENS = [
  { key: 'calendar', name: 'الأجندة', url: '/calendar/', errPath: '/agenda', emptyMatch: 'مفيش حركة في' },
  { key: 'bookmarks', name: 'العلامات', url: '/bookmarks/', errPath: '/bookmarks/counts', emptyMatch: 'مفيش علامات مسجلة', empty: {} },
];

for (const sc of EXTRA_SCREENS) {
  setFail({ [`GET ${sc.errPath}`]: { code: 500, message: SCREEN_500 } });
  await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}${sc.url}` });
  await sleep(3000);
  const st = await evalJs(cdp, READ_SCREEN);
  const file = await shot(cdp, `probe-${++n}-${sc.key}-500`);
  const body = st?.body ?? '';
  judge(
    `٢٧.${sc.key}.أ) ${sc.name}: ٥٠٠ → «تعذّر تحميل» مش «${sc.emptyMatch}…»`,
    [
      ...(/تعذّر تحميل/.test(body) ? [] : ['شاشة الخطأ مش ظاهرة (مفيش «تعذّر تحميل»)']),
      ...(body.includes(sc.emptyMatch) ? [`الشاشة بتقول «${sc.emptyMatch}…» مع إن الخادم وقع`] : []),
    ],
    { saw: body.slice(0, 240), empties: st?.empties },
    file,
  );

  if (sc.empty) {
    setFail({ [`GET ${sc.errPath}`]: { code: 200, body: sc.empty } });
    await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}${sc.url}` });
    await sleep(3000);
    const st2 = await evalJs(cdp, READ_SCREEN);
    const f2 = await shot(cdp, `probe-${++n}-${sc.key}-empty`);
    const b2 = st2?.body ?? '';
    judge(
      `٢٧.${sc.key}.ب) ${sc.name}: فاضي → «${sc.emptyMatch}» مش شاشة خطأ`,
      [
        ...(b2.includes(sc.emptyMatch) ? [] : [`العنوان الفاضي «${sc.emptyMatch}» مش ظاهر`]),
        ...(/تعذّر تحميل/.test(b2) ? ['شاشة خطأ ظاهرة على قايمة فاضية'] : []),
      ],
      { saw: b2.slice(0, 240) },
      f2,
    );
  }
}

// ============ ٢٨) الداشبورد: الأجندة فشلت → مفيش skeleton للأبد ============
// `agenda === null` بيفضل صحيح بعد الفشل، فكارت «الجلسات القادمة» بيعرض Skeleton
// ومابيخلصش. المستخدم بيستنى ومش عارف إن فيه مشكلة — وده أسوأ من رسالة خطأ.
const DASH_READ = `(() => {
  const body = (document.body.innerText || '').replace(/\\s+/g, ' ');
  return { body: body.slice(0, 1500), skel: document.querySelectorAll('.ds-skel').length };
})()`;
setFail({ 'GET /agenda': { code: 500, message: SCREEN_500 } });
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/` });
await sleep(4000);
const dashSt = await evalJs(cdp, DASH_READ);
const dashFile = await shot(cdp, `probe-${++n}-dashboard-agenda-500`);
judge(
  '٢٨) الداشبورد: فشل الأجندة → الحالة تنتهي بخطأ، مش skeleton للأبد',
  [
    ...((dashSt?.skel ?? 0) === 0 ? [] : [`${dashSt?.skel} skeleton لسه ظاهر بعد ٤ ثواني`]),
    ...(/تعذّر تحميل/.test(dashSt?.body ?? '') ? [] : ['مفيش أي رسالة «تعذّر تحميل» على الشاشة']),
  ],
  { skel: dashSt?.skel, saw: (dashSt?.body ?? '').slice(0, 200) },
  dashFile,
);

// ============ ٢٩) الدفعات: ملخّص من غير recentPayments = «مش معروف» مش «مفيش» ============
// الشاشة بتقرا `summary?.recentPayments ?? []`، فمفتاح ناقص بيتحوّل لقايمة فاضية
// والشاشة تقول «مفيش دفعات مسجلة» — وده ادعاء عن الفلوس مش فراغ.
const SUMMARY_FIXTURE = JSON.parse(readFileSync('scripts/error-states/fixtures/finance__summary.json', 'utf8'));
const summaryNoPayments = { ...SUMMARY_FIXTURE };
delete summaryNoPayments.recentPayments;
setFail({ 'GET /finance/summary': { code: 200, body: summaryNoPayments } });
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/finance/` });
await sleep(3500);
const paySt = await evalJs(cdp, READ_SCREEN);
const payFile = await shot(cdp, `probe-${++n}-payments-missing`);
judge(
  '٢٩) الفواتير: ملخّص من غير recentPayments → «مش معروف»، مش «مفيش دفعات»',
  [
    ...(/مفيش دفعات مسجلة/.test(paySt?.body ?? '') ? ['الشاشة بتقول «مفيش دفعات مسجلة» ومفتاح الدفعات مش موجود'] : []),
    ...(/تعذّر تحميل|مش معروف|مش متاح/.test(paySt?.body ?? '') ? [] : ['مفيش أي إشارة إن الدفعات مش معروفة']),
  ],
  { saw: (paySt?.body ?? '').slice(0, 260) },
  payFile,
);

// ============ ٣٠) صفر افتراضي: رد ٢٠٠ من غير المفتاح مش «صفر» ============
// القاعدة: الصفر لازم يكون مقيس. لو المفتاح مش موجود، الشاشة تقول مش معروف.
// كل موضع هنا رد ٢٠٠ بجسم ناقص — مش ٥٠٠، عشان الفرق يبان: الخطأ ليه مساره،
// والناقص ده اللي كان بيعدّي على أنه صفر.
// بيقرا قيمة كارت الإحصاء اللي لابله معيّن — عشان الشرط يقيس الرقم نفسه،
// مش يلمّس نص في الصفحة. الشرط القديم كان بيدوّر على «٠ نسخة فاشلة» كنص واحد،
// والليبل والرقم عنصرين منفصلين، فكان بيعدّي من غير ما يقيس حاجة.
const READ_STAT = (label) => `(() => {
  const cards = [...document.querySelectorAll('*')].filter((el) => el.children.length === 2 || el.children.length === 3);
  const card = cards.find((el) => (el.firstElementChild?.textContent || '').trim() === ${JSON.stringify(label)});
  if (!card) return JSON.stringify({ found: false });
  return JSON.stringify({ found: true, value: (card.children[1]?.textContent || '').trim() });
})()`;
const ZERO_CASES = [
  {
    key: 'backup',
    name: 'النسخ الاحتياطي',
    url: '/admin/backups/',
    path: '/admin/backups',
    body: { health: { lastRunAt: null, stale: true } },
    stats: ['نسخ فاشلة', 'نسخ ناجحة'],
  },
  {
    key: 'experts-total',
    name: 'الخبراء (الإجمالي)',
    url: '/experts/',
    path: '/experts/offices',
    body: { items: [], limit: 20, page: 1 },
    stats: [],
  },
  { key: 'holidays', name: 'العطلات', url: '/admin/holidays/', path: '/holidays', body: {}, stats: [] },
];

for (const c of ZERO_CASES) {
  setFail({ [`GET ${c.path}`]: { code: 200, body: c.body } });
  await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}${c.url}` });
  await sleep(3200);
  const st = await evalJs(cdp, READ_SCREEN);
  const file = await shot(cdp, `probe-${++n}-${c.key}-missing-key`);
  const body = st?.body ?? '';
  const checks = [];
  const seen = [];
  for (const label of c.stats) {
    const raw = await evalJs(cdp, READ_STAT(label));
    let v = null;
    try {
      v = JSON.parse(raw ?? '{}');
    } catch {}
    seen.push(`${label}=${v?.found ? v.value : 'مش موجود'}`);
    if (v?.found && /^0$/.test(v.value)) checks.push(`«${label}» بتقول ٠ والمفتاح مش موجود`);
  }
  if (c.key === 'experts-total' && /٠ مكتب مسجّل/.test(body)) checks.push('«٠ مكتب مسجّل» والمفتاح مش موجود');
  // عدّاد سجل النسخ تحت كان لسه بيقول «0 طلب» بعد ما الكارتين بقوا «—».
  if (c.key === 'backup' && /(^|\s)0 طلب/.test(body)) checks.push('عدّاد سجل النسخ بيقول «0 طلب» والقايمة مش موجودة');
  judge(`٣٠.${c.key}) ${c.name}: ٢٠٠ من غير المفتاح → مش معروف، مش صفر`, checks, { stats: seen, saw: body.slice(0, 200) }, file);
}

// ٣١) فشل التحميل مش فراغ — الشكل لازم يبان، والزرار لازم يبقى ليه حجم.
// الفاحص الاستاتيكي (check-silent-catch) بيثبت إن مفيش catch بيبلع؛ ده بيثبت إن
// الحالة اللي المفروض تظهر بتظهر فعلًا على الشاشة، وزرار «إعادة المحاولة» مش ٠×٠.
setFail({ 'GET /search*': { code: 500, message: 'تعذّر البحث — جرّب تاني' } });
await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/cases/` });
await sleep(3000);
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'k', code: 'KeyK', modifiers: 2, windowsVirtualKeyCode: 75 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'k', code: 'KeyK', modifiers: 2, windowsVirtualKeyCode: 75 });
await sleep(600);
const paletteOpen = await evalJs(
  cdp,
  `(() => { const i = document.querySelector('input[aria-label="لوحة الأوامر"]'); if (!i) return '{}'; i.focus(); return JSON.stringify({ open: true }); })()`,
);
let palette = {};
try {
  palette = JSON.parse(paletteOpen ?? '{}');
} catch {}
await cdp.send('Input.insertText', { text: 'محمد' });
await sleep(2200);
const failStateRaw = await evalJs(
  cdp,
  `(() => {
    const t = (document.body.innerText || '').replace(/\\s+/g, ' ');
    const b = [...document.querySelectorAll('button')].find((x) => /إعادة المحاولة/.test(x.textContent || ''));
    const r = b ? b.getBoundingClientRect() : null;
    return JSON.stringify({
      sawFail: /تعذّر البحث/.test(t),
      sawEmptyClaim: /مفيش نتيجة مطابقة/.test(t),
      retry: Boolean(b),
      w: r ? Math.round(r.width) : 0,
      h: r ? Math.round(r.height) : 0,
      text: t.slice(0, 160),
    });
  })()`,
);
let fs = {};
try {
  fs = JSON.parse(failStateRaw ?? '{}');
} catch {}
const failShot = await shot(cdp, `probe-${++n}-search-fail-retry`);
const failChecks = [];
if (!palette.open) failChecks.push('لوحة الأوامر ماتفتحتش بـCtrl+K — السيناريو ماقاسش حاجة');
if (!fs.sawFail) failChecks.push('مفيش نص «تعذّر البحث» — الفشل بيتحوّل لفراغ');
if (fs.sawEmptyClaim) failChecks.push('الشاشة بتقول «مفيش نتيجة مطابقة» والطلب فشل');
if (!fs.retry) failChecks.push('مفيش زرار «إعادة المحاولة»');
if (fs.retry && (fs.h < 44 || fs.w < 44)) failChecks.push(`زرار «إعادة المحاولة» ${fs.w}×${fs.h} — أصغر من ٤٤×٤٤`);
judge('٣١) فشل البحث: «تعذّر البحث» + زرار إعادة محاولة بحجم حقيقي', failChecks, { ...fs }, failShot);

rmSync(FAIL_FILE, { force: true });
chrome.kill();

const failed = results.filter((r) => !r.ok);
console.log(
  '\nالملخص:',
  JSON.stringify(
    results.map((r) => ({ s: r.scenario, ok: r.ok, file: r.file })),
    null,
    1,
  ),
);
if (failed.length) {
  console.error(`\n${failed.length} سيناريو فشل — الفورم مش بيعرض سبب الفشل صح.`);
  process.exit(1);
}
console.log('\n✓ كل السيناريوهات: الفاضي بيمشي لما الخادم بيقبله، والفشل بيفضل مفتوح برسالة الخادم، و«انتهت جلستك» بيظهر بعد ٤٠١ بس.');
// خروج صريح: من غيره العملية بتفضل عايشة بعد آخر سيناريو، والحارس بيعدّها
// «تعليق» بعد ٣٠ ثانية ويطبع ملخص تاني ويخرج بكود ١ على تشغيل ناجح.
process.exit(0);
