#!/usr/bin/env node
// اختبار سلوكي: «الفورم بيرفض → البانل بيفضل مفتوح والرسالة مرئية».
//
// العيب اللي بيمنعه (جولة قبول ٢٢ ديسمبر): «سجّل الإيداع» برقم إيصال فاضي —
// المراجع شاف البانل بيتقفل و«مفيش رسالة» والمواعيد زي ما هي.
//
// الفحص ده **سلوك مش سمات**: بيدوس الزرار فعلاً، بيفرّغ الحقول **تفريغ حقيقي**
// (setter الأصلي + حدث input، لأن الحقول متحكَّم فيها بـReact)، بيتأكد إن القيمة
// بقت "" قبل الإرسال، وبيقرا من الـDOM بعد الرد: البانل لسه موجود؟ فيه نص خطأ
// **مرئي**؟ بسمّي الحقل؟ + لقطة لكل سيناريو.
//
// الـmock بيتحكم فيه من `/tmp/mock-fail.json` (شوف mock-api.py) فبنقدر نجرب
// ٤٠٠ برسالة محددة · ٥٠٠ · ٤٠١ · ونجاح — من غير أي جلسة حقيقية.
//
// التشغيل: node scripts/visual/probe-form-failure.mjs   (محتاج out/ + mock على 8444)
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const SITE = process.env.SITE_URL ?? 'http://127.0.0.1:8099';
const PREFIX = '/hamzza-law-pages';
const FAIL_FILE = process.env.MOCK_FAIL_FILE ?? '/tmp/mock-fail.json';
const PORT = 9339;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});
const cdp = new Cdp(ws);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });

const evalJs = async (expression) => {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? ''));
  return r.result?.value;
};

// تفريغ حقيقي لكل حقل: setter الأصلي + input/change، وبنقرا القيمة بعدها ونتأكد.
const CLEAR_FIELDS = `(() => {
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
  // سيناريو المراجع: **رقم الإيصال فاضي والتاريخ صحيح**. لو فرّغنا التاريخ كمان،
  // الفاليديشن المحلي بيمنع الإرسال قبل ما الطلب يروح — فالسيناريو مايتقاسش أصلًا.
  const labelOf = (el) => (el.closest('label')?.querySelector('span')?.textContent || '').trim();
  const receipt = fields.find((el) => /الإيصال|المرجع/.test(labelOf(el)));
  if (receipt) setNativeValue(receipt, '');
  const after = fields.map((el) => ({
    label: (el.closest('label')?.querySelector('span')?.textContent || '').trim().split('*').join(''),
    tag: el.tagName.toLowerCase(),
    value: el.value,
    placeholder: el.getAttribute('placeholder') || '',
    required: !!el.required,
    valid: el.validity ? el.validity.valid : null,
  }));
  return { ok: true, fields: after };
})()`;

const SUBMIT = `(() => {
  const form = [...document.querySelectorAll('form')].find((f) => /الإيداع/.test(f.textContent || ''));
  if (!form) return { ok: false };
  const submit = form.querySelector('button[type="submit"], button:not([type])');
  if (!submit) return { ok: false, reason: 'مفيش زرار حفظ' };
  form.requestSubmit ? form.requestSubmit(submit) : submit.click();
  return { ok: true };
})()`;

const READ_STATE = `(() => {
  const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
  const panel = [...document.querySelectorAll('form')].find((f) => /الإيداع/.test(f.textContent || ''));
  const alerts = [...document.querySelectorAll('[role="alert"]')].filter(visible).map((e) => (e.textContent || '').trim());
  const danger = [...document.querySelectorAll('[class*="danger"], [class*="warning"]')].filter(visible).map((e) => (e.textContent || '').trim());
  const texts = [...alerts, ...danger].filter((t) => t.length > 2);
  return {
    panelOpen: visible(panel),
    texts: texts.slice(0, 4),
    hasVisibleError: texts.length > 0,
    namesField: texts.some((t) => /مطلوب|الإيصال|المرجع|تاريخ|الدخول/.test(t)),
  };
})()`;

const scenarios = [
  {
    name: '١) ٤٠٠ «رقم الإيصال مطلوب»',
    fail: { 'POST /deadlines/*/filing': { code: 400, message: 'رقم الإيصال مطلوب' } },
    expect: { panelOpen: true, hasVisibleError: true },
  },
  {
    name: '٢) ٢٠٠ (نجاح)',
    fail: null,
    expect: { panelOpen: false },
  },
  {
    name: '٣) ٥٠٠',
    fail: { 'POST /deadlines/*/filing': { code: 500, message: 'تعذّر تسجيل الإيداع — جرّب تاني' } },
    expect: { panelOpen: true, hasVisibleError: true },
  },
  {
    name: '٤) ٤٠١',
    fail: { 'POST /deadlines/*/filing': { code: 401, message: 'انتهت الجلسة، سجّل الدخول تاني' } },
    expect: { panelOpen: true, hasVisibleError: true },
  },
];

let failures = 0;
const results = [];
for (const sc of scenarios) {
  if (sc.fail) writeFileSync(FAIL_FILE, JSON.stringify(sc.fail));
  else rmSync(FAIL_FILE, { force: true });

  await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/deadlines/` });
  await sleep(2500);

  const opened = await evalJs(`(() => {
    const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
    const t = btns.find((b) => /إيداع/.test(b.textContent || ''));
    if (!t) return { ok: false };
    t.click();
    return { ok: true };
  })()`);
  await sleep(800);

  const cleared = await evalJs(CLEAR_FIELDS);
  await sleep(200);
  const byLabel = (re) => (cleared?.fields ?? []).find((f) => re.test(f.label));
  const receiptEmpty = (byLabel(/الإيصال|المرجع/)?.value ?? null) === '';
  const dateFilled = !!byLabel(/تاريخ الإيداع/)?.value;
  const clearedOk = !!cleared?.ok && receiptEmpty && dateFilled;
  const submitted = await evalJs(SUBMIT);
  await sleep(1400);
  const state = await evalJs(READ_STATE);

  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  const file = `/tmp/probe-form-${results.length + 1}.png`;
  writeFileSync(file, Buffer.from(shot.data, 'base64'));

  const checks = [];
  if (!opened?.ok) checks.push('البانل مافتحش');
  if (!clearedOk) checks.push(`الحالة مش مضبوطة (إيصال فاضي=${receiptEmpty} · تاريخ مليان=${dateFilled})`);
  if (!submitted?.ok) checks.push('الفورم ماتبعتش');
  for (const [k, v] of Object.entries(sc.expect)) {
    if (state?.[k] !== v) checks.push(`${k}: متوقع ${v} وطلع ${state?.[k]}`);
  }
  if (checks.length) failures++;
  results.push({ scenario: sc.name, cleared: clearedOk, ...state, file, checks });
  console.log(`\n${sc.name}`);
  console.log('  الحقول بعد التفريغ:', JSON.stringify((cleared?.fields ?? []).map((f) => `${f.label || f.tag}="${f.value}"`)));
  console.log('  الحالة:', JSON.stringify({ panelOpen: state?.panelOpen, texts: state?.texts }));
  console.log(checks.length ? `  ✗ ${checks.join(' · ')}` : '  ✓');
}

rmSync(FAIL_FILE, { force: true });
chrome.kill();

console.log('\nالملخص:', JSON.stringify(results.map((r) => ({ s: r.scenario, ok: r.checks.length === 0 }))));
if (failures > 0) {
  console.error(`\n${failures} سيناريو فشل — الفورم مش بيعرض سبب الفشل صح.`);
  process.exit(1);
}
console.log('\n✓ كل السيناريوهات: البانل بيفضل مفتوح على الفشل، الرسالة مرئية، والنجاح بيقفل.');
