// قياس شيب الصلاحية من الشاشة الحقيقية على المنشور: بيدوس الخانة، بيقرا
// نصها، وبيقارنها برد الخادم. مش بيكتب توكن في أي مخرَج — بيتقرا من ملف.
//
//   node scripts/visual/measure-chip.mjs --token-file /tmp/admin.tok \
//     --user-id <uuid> --key case:read --out /tmp/chip
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i === -1 ? d : process.argv[i + 1];
};
const TOKEN = readFileSync(arg('token-file'), 'utf8').trim();
const USER = arg('user-id');
const KEY = arg('key', 'case:read');
const OUT = arg('out', '/tmp/chip');
const BASE = 'https://hamzzalaw.github.io/hamzza-law-pages';
const API = 'https://hamzza-law.info-hamzzalaw.workers.dev/api';
const PORT = 9333;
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
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/chip-profile',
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
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1200, deviceScaleFactor: 1, mobile: false });

// التوكن بيتحط على أصل الموقع نفسه قبل أي تحميل للصفحة.
await cdp.send('Page.navigate', { url: `${BASE}/login/` });
await sleep(2500);
await cdp.send('Runtime.evaluate', {
  expression: `localStorage.setItem('hl_token', ${JSON.stringify(TOKEN)}); localStorage.setItem('hl_theme','dark');`,
});

const page = `${BASE}/admin/users/permissions/?id=${USER}`;
await cdp.send('Page.navigate', { url: page });
await sleep(4500);

const evaluate = async (expression) => {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return r.result?.value;
};

const readChip = () =>
  evaluate(`(() => {
    const btns = [...document.querySelectorAll('button')];
    const match = (b) => {
      const hay = [b.textContent || '', b.getAttribute('aria-label') || '', b.getAttribute('title') || ''].join(' ');
      return hay.includes(${JSON.stringify(KEY)});
    };
    const chip = btns.find(match);
    return {
      found: !!chip,
      chipText: chip ? chip.textContent.trim().slice(0,80) : null,
      hint: chip ? (chip.getAttribute('title') || chip.getAttribute('aria-label') || null) : null,
      sample: btns.slice(0,14).map(b => (b.getAttribute('aria-label')||b.getAttribute('title')||b.textContent||'').trim().slice(0,40)),
    };
  })()`);

const apiOverride = async () => {
  const r = await fetch(`${API}/users/${USER}/permissions`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  const j = await r.json();
  return { status: r.status, override: j.overrides?.[KEY] ?? null };
};

const shoot = async (name) => {
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(`${OUT}-${name}.png`, Buffer.from(shot.data, 'base64'));
};

const before = { chip: await readChip(), api: await apiOverride() };
await shoot('before-1440');

// دوسة واحدة: من الدور → مسحوبة
const clicked = await evaluate(`(() => {
  const btns = [...document.querySelectorAll('button')];
  const match = (b) => [b.textContent||'', b.getAttribute('aria-label')||'', b.getAttribute('title')||''].join(' ').includes(${JSON.stringify(KEY)});
  const chip = btns.find(match);
  if (!chip) return { clicked: false };
  chip.click();
  return { clicked: true };
})()`);
await sleep(2200);
const after = { chip: await readChip(), api: await apiOverride() };
await shoot('after-1440');

await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 1400, deviceScaleFactor: 1, mobile: false });
await sleep(900);
await shoot('after-360');

console.log(JSON.stringify({ clicked, before, after }, null, 2));
chrome.kill();
process.exit(0);
