// قياس بوابة الموكل على الحي: عميل مؤقت → دعوة → جلسة بوابة → قياس الشاشات
// → تنضيف → إثبات رجوع العدّادات.
//
// مفيش كلمة سر في الكود ولا في أي مخرَج: بتتقرا من ملفين بيديهم اللي بيشغّل.
// والتوكن بيتقرا من رد الدعوة نفسه — مش من إيميل.
//
//   node scripts/visual/measure-portal.mjs --user-file /tmp/u --pass-file /tmp/p \
//     --out /downloads/visual-check/portal
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i === -1 ? d : process.argv[i + 1];
};
const USER = readFileSync(arg('user-file'), 'utf8').trim();
const PASS = readFileSync(arg('pass-file'), 'utf8').trim();
const OUT = arg('out', '/tmp/portal');
const API = 'https://hamzza-law.info-hamzzalaw.workers.dev/api';
const SITE = 'https://hamzzalaw.github.io/hamzza-law-pages';
const PORT = 9344;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const call = async (path, opts = {}) => {
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
  });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text.slice(0, 200) };
  }
  return { status: res.status, body };
};

const report = { steps: [], shots: [], cleanup: null, ok: false };

// ١) دخول المدير
const login = await call('/auth/login', { method: 'POST', body: JSON.stringify({ username: USER, password: PASS }) });
report.steps.push({ step: 'login', status: login.status });
const adminToken = login.body?.token ?? login.body?.accessToken ?? null;
if (!adminToken) {
  console.log(JSON.stringify({ ...report, error: 'login failed' }, null, 2));
  process.exit(1);
}
const auth = { Authorization: `Bearer ${adminToken}` };

// ٢) عميل مؤقت
const stamp = Date.now().toString().slice(-6);
const client = await call('/clients', {
  method: 'POST',
  headers: auth,
  body: JSON.stringify({ fullName: `عميل قياس مؤقت ${stamp}`, clientType: 'INDIVIDUAL', primaryPhone: `0100000${stamp.slice(0, 4)}` }),
});
report.steps.push({
  step: 'create-client',
  status: client.status,
  id: client.body?.id ?? client.body?.client?.id ?? null,
  message: client.status >= 400 ? client.body?.message : undefined,
});
const clientId = client.body?.id ?? client.body?.client?.id ?? null;
if (!clientId) {
  console.log(JSON.stringify({ ...report, error: 'client not created' }, null, 2));
  process.exit(1);
}

// ٣) دعوة بوابة — التوكن من الرد نفسه
const invite = await call(`/clients/${clientId}/portal/invites`, { method: 'POST', headers: auth });
const inviteToken = invite.body?.token ?? null;
report.steps.push({ step: 'invite', status: invite.status, hasToken: !!inviteToken, path: invite.body?.path ?? null });

// ٤) جلسة البوابة
const session = inviteToken
  ? await call('/portal/session', { method: 'POST', body: JSON.stringify({ token: inviteToken }) })
  : { status: 0 };
const portalToken = session.body?.token ?? null;
report.steps.push({ step: 'portal-session', status: session.status, nothingShared: session.body?.nothingShared ?? null });

// ٥) المتصفح: قياس الشاشات الأربع على ٣٩٠ و١٤٤٠
const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/portal-profile',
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
  console.log(JSON.stringify({ ...report, error: 'chrome did not start' }, null, 2));
  process.exit(1);
}
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});
let msgId = 0;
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
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { resolve: res, reject: rej }));
};

await send('Page.enable');
await send('Runtime.enable');

const CONTRAST = `(() => {
  const parse = (c) => { const m = String(c).match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const bgOf = (el) => { let cur = el; while (cur) { const cs = getComputedStyle(cur); const img = cs.backgroundImage || ''; if (img.includes('gradient')) { const cols = (img.match(/rgba?\\([^)]+\\)/g) || []).map(parse).filter((c) => c && c.a > 0.5); if (cols.length) return cols[0]; return null; } const c = parse(cs.backgroundColor); if (c && c.a > 0.5) return c; cur = cur.parentElement; } const b = parse(getComputedStyle(document.body).backgroundColor); return b && b.a > 0.5 ? b : { r: 255, g: 255, b: 255, a: 1 }; };
  const nodes = [...document.querySelectorAll('main *, [role=main] *')].filter((el) => { if (el.children.length) return false; const t = (el.textContent || '').trim(); if (!t) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) >= 0.2; });
  let checked = 0; const bad = [];
  for (const el of nodes) { const cs = getComputedStyle(el); const fg = parse(cs.color); if (!fg || fg.a < 0.5) continue; const bg = bgOf(el); if (!bg) continue; const size = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight, 10) >= 700; const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5; const cr = ratio(fg, bg); checked++; if (cr < need) bad.push({ t: (el.textContent || '').trim().slice(0, 26), cr: Math.round(cr * 100) / 100 }); }
  return JSON.stringify({ checked, bad: bad.length, worst: bad.slice(0, 3), scrollW: document.documentElement.scrollWidth, vw: innerWidth, text: (document.querySelector('main') || document.body).innerText.replace(/\\s+/g, ' ').slice(0, 160) });
})()`;

const screens = ['portal', 'portal/cases', 'portal/invoices', 'portal/messages'];
for (const width of [390, 1440]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 1200, deviceScaleFactor: 1, mobile: width < 500 });
  for (const screen of screens) {
    // الدخول بيحصل مرة: الصفحة بتخزّن توكن البوابة، فبنفتح بالـfragment أول مرة.
    const url = `${SITE}/${screen}/${screen === 'portal' && inviteToken ? `#t=${encodeURIComponent(inviteToken)}` : ''}`;
    await send('Page.navigate', { url });
    await sleep(2600);
    if (portalToken && screen !== 'portal') {
      await send('Runtime.evaluate', {
        expression: `try{localStorage.setItem('hl_portal_token', ${JSON.stringify(portalToken)})}catch(e){}`,
      });
      await send('Page.navigate', { url });
      await sleep(2400);
    }
    const { result } = await send('Runtime.evaluate', { expression: CONTRAST, returnByValue: true });
    const data = JSON.parse(result.value || '{}');
    const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const file = `${OUT}-${screen.replace(/\//g, '_')}-${width}.png`;
    writeFileSync(file, Buffer.from(shot.data, 'base64'));
    report.shots.push({ screen, width, ...data, file });
  }
}
chrome.kill();

// ٦) تنضيف + إثبات
const before = await call('/clients?limit=1', { headers: auth });
const delInvite = await call(`/clients/${clientId}/portal/invites`, { method: 'DELETE', headers: auth });
const delClient = await call(`/clients/${clientId}`, { method: 'DELETE', headers: auth });
const after = await call('/clients?limit=1', { headers: auth });
report.cleanup = {
  deleteInvites: delInvite.status,
  deleteClient: delClient.status,
  clientsBefore: before.body?.total ?? before.body?.count ?? null,
  clientsAfter: after.body?.total ?? after.body?.count ?? null,
};
report.ok = true;
console.log(JSON.stringify(report, null, 2));
process.exit(0);
