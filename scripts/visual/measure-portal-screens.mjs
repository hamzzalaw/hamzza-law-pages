// قياس شاشات بوابة الموكل على المنشور: تباين + سحب أفقي + لقطة، على ٣٩٠ و١٤٤٠.
// توكن جلسة البوابة بيتقرا من ملف (مش من الكود ولا من أي مخرَج)، والصفحة
// بتستخدمه من `sessionStorage` بمفتاح `hl_portal_token` — نفس اللي التطبيق بيقراه.
//
//   node scripts/visual/measure-portal-screens.mjs --token-file /tmp/pt --out /downloads/visual-check/p
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i === -1 ? d : process.argv[i + 1];
};
const TOKEN = readFileSync(arg('token-file'), 'utf8').trim();
const OUT = arg('out', '/tmp/portal');
const SITE = 'https://hamzzalaw.github.io/hamzza-law-pages';
const PORT = 9355;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  'google-chrome',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/portal-shots',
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

const MEASURE = `(() => {
  const parse = (c) => { const m = String(c).match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const bgOf = (el) => { let cur = el; while (cur) { const cs = getComputedStyle(cur); const img = cs.backgroundImage || ''; if (img.includes('gradient')) { const cols = (img.match(/rgba?\\([^)]+\\)/g) || []).map(parse).filter((c) => c && c.a > 0.5); return cols.length ? cols[0] : null; } const c = parse(cs.backgroundColor); if (c && c.a > 0.5) return c; cur = cur.parentElement; } const b = parse(getComputedStyle(document.body).backgroundColor); return b && b.a > 0.5 ? b : { r: 255, g: 255, b: 255, a: 1 }; };
  const root = document.querySelector('main') || document.body;
  const nodes = [...root.querySelectorAll('*')].filter((el) => { if (el.children.length) return false; const t = (el.textContent || '').trim(); if (!t) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) >= 0.2; });
  let checked = 0; const bad = [];
  for (const el of nodes) { const cs = getComputedStyle(el); const fg = parse(cs.color); if (!fg || fg.a < 0.5) continue; const bg = bgOf(el); if (!bg) continue; const size = parseFloat(cs.fontSize); const bold = parseInt(cs.fontWeight, 10) >= 700; const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5; const cr = ratio(fg, bg); checked++; if (cr < need) bad.push({ t: (el.textContent || '').trim().slice(0, 26), cr: Math.round(cr * 100) / 100 }); }
  return JSON.stringify({ checked, bad: bad.length, worst: bad.slice(0, 3), scrollW: document.documentElement.scrollWidth, vw: innerWidth, text: root.innerText.replace(/\\s+/g, ' ').slice(0, 200) });
})()`;

const screens = ['portal', 'portal/cases', 'portal/invoices', 'portal/messages'];
const out = [];
for (const width of [390, 1440]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 1200, deviceScaleFactor: 1, mobile: width < 500 });
  for (const screen of screens) {
    await send('Page.navigate', { url: `${SITE}/${screen}/` });
    await sleep(1500);
    await send('Runtime.evaluate', { expression: `try{sessionStorage.setItem('hl_portal_token', ${JSON.stringify(TOKEN)})}catch(e){}` });
    await send('Page.navigate', { url: `${SITE}/${screen}/?v=${Date.now()}` });
    await sleep(3000);
    const { result } = await send('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
    const data = JSON.parse(result.value || '{}');
    const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const file = `${OUT}-${screen.replace(/\//g, '_')}-${width}.png`;
    writeFileSync(file, Buffer.from(shot.data, 'base64'));
    out.push({ screen, width, ...data, file });
  }
}
chrome.kill();
console.log(JSON.stringify(out, null, 2));
process.exit(0);
