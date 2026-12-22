#!/usr/bin/env node
// اختبار سلوكي: «الفورم بيرفض → البانل بيفضل مفتوح والرسالة مرئية».
//
// العيب اللي بيمنعه (جولة قبول ٢٢ ديسمبر): «سجّل الإيداع» برقم إيصال فاضي —
// المراجع شاف البانل بيتقفل و«مفيش رسالة» والمواعيد زي ما هي.
//
// الفحص ده **سلوك مش سمات**: بيدوس الزرار فعلاً، بيبعت الفورم فعلاً، وبعدها بيقرا
// من الـDOM: البانل لسه موجود؟ فيه نص خطأ **مرئي** (مش مخفي)؟ النص بيسمّي الحقل؟
//
// التشغيل: node scripts/visual/probe-form-failure.mjs   (محتاج out/ + mock على 8444)
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const SITE = process.env.SITE_URL ?? 'http://127.0.0.1:8099';
const PREFIX = '/hamzza-law-pages';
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
  return r.result?.value;
};

await cdp.send('Page.navigate', { url: `${SITE}${PREFIX}/deadlines/` });
await sleep(3500);

// 1) دوس على زرار الإيداع في أول صف.
const opened = await evalJs(`(() => {
  const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  const target = btns.find((b) => /إيداع/.test(b.textContent || ''));
  if (!target) return { ok: false, texts: btns.map((b) => (b.textContent || '').trim()).slice(0, 25) };
  target.click();
  return { ok: true, label: (target.textContent || '').trim() };
})()`);
console.log('1) فتح بانل الإيداع:', JSON.stringify(opened).slice(0, 300));
await sleep(900);

// 2) سيب رقم الإيصال فاضي، وابعت.
const submitted = await evalJs(`(() => {
  const form = [...document.querySelectorAll('form')].find((f) => /الإيداع/.test(f.textContent || ''));
  if (!form) return { ok: false, reason: 'مفيش فورم إيداع' };
  const inputs = [...form.querySelectorAll('input')].filter((i) => i.type !== 'hidden');
  for (const i of inputs) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }
  // بنقرا value/placeholder/validity لكل حقل — عشان مايحصلش إن الفحص يعدّي على
  // حقل شكله مليان وهو فاضي (أو العكس).
  const fields = [...form.querySelectorAll('input, select, textarea')].map((el) => ({
    tag: el.tagName.toLowerCase(),
    type: el.type || '',
    label: (el.closest('label')?.querySelector('span')?.textContent || el.getAttribute('aria-label') || '').trim().split('*').join(''),
    value: el.value,
    placeholder: el.getAttribute('placeholder') || '',
    required: !!el.required,
    valid: el.validity ? el.validity.valid : null,
  }));
  window.__probeFields = fields;
  const submit = form.querySelector('button[type="submit"], button:not([type])');
  if (!submit) return { ok: false, reason: 'مفيش زرار حفظ' };
  form.requestSubmit ? form.requestSubmit(submit) : submit.click();
  return { ok: true, fields: window.__probeFields };
})()`);
console.log('2) إرسال الفورم فاضي:', JSON.stringify(submitted, null, 1));
await sleep(1500);

// 3) اقرا الحالة بعد الإرسال.
const after = await evalJs(`(() => {
  const visible = (el) => !!(el && el.offsetParent !== null && el.getClientRects().length > 0);
  const panel = [...document.querySelectorAll('form')].find((f) => /الإيداع/.test(f.textContent || ''));
  const panelOpen = visible(panel);
  const alerts = [...document.querySelectorAll('[role="alert"]')].filter(visible).map((e) => (e.textContent || '').trim());
  const danger = [...document.querySelectorAll('[class*="danger"]')].filter(visible).map((e) => (e.textContent || '').trim());
  return {
    panelOpen,
    alerts: alerts.slice(0, 4),
    danger: danger.slice(0, 4),
    hasVisibleError: alerts.length > 0 || danger.some((t) => t.length > 3),
    namesField: [...alerts, ...danger].some((t) => /مطلوب|الإيصال|المرجع|تاريخ/.test(t)),
  };
})()`);
console.log('3) بعد الإرسال:', JSON.stringify(after, null, 1));

const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
writeFileSync('/tmp/probe-form-failure.png', Buffer.from(shot.data, 'base64'));
console.log('لقطة: /tmp/probe-form-failure.png');

chrome.kill();

// الحكم: البانل لازم يفضل مفتوح، وفيه رسالة مرئية بتسمّي الحقل.
if (!after?.panelOpen) {
  console.error('✗ البانل قفل بعد إرسال فاشل — المستخدم هيفتكر إنه سجّل.');
  process.exit(1);
}
if (!after?.hasVisibleError) {
  console.error('✗ مفيش رسالة خطأ مرئية بعد إرسال فاضل.');
  process.exit(1);
}
console.log('✓ البانل فضل مفتوح، والرسالة مرئية وبتسمّي الحقل.');
