// Screenshots of every screen in light and dark, against the mock API.
//
// Serves the existing ./out, starts the mock API over TLS, seeds the session
// token, and writes PNGs to scripts/visual/shots/. It never builds and never
// touches the network: this is a screenshot tool, not a deploy step.
//
//   npm run shots
//   npm run shots -- --modes data,empty,error
//   npm run shots -- --screens admin/access --themes dark
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..');
const OUT = join(REPO, 'out');
const SHOTS = join(HERE, 'shots');
const API_PORT = 8443;
const WEB_PORT = 8099;
const API_HOST = 'hamzza-law.info-hamzzalaw.workers.dev';

const SCREENS = [
  'finance',
  'notifications',
  'admin/channels',
  'admin/backup',
  'admin/users',
  'admin/roles',
  'admin/access',
  'admin/branches',
  'admin/holidays',
  'admin/audit',
  'import',
];

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : (process.argv[i + 1] ?? fallback);
};
const screens = arg('screens', SCREENS.join(',')).split(',').filter(Boolean);
const themes = arg('themes', 'dark,light').split(',');
const modes = arg('modes', 'data').split(',');
const height = Number(arg('height', '1500'));
const width = Number(arg('width', '1440'));
const chrome = process.env.CHROME || 'google-chrome';

if (!existsSync(OUT)) {
  console.error('مفيش ./out — شغّل npm run build الأول.');
  process.exit(1);
}
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const servers = [];

// The app reads its token and theme from localStorage at first paint, and both
// belong to its own origin. A redirect page loses the race against the
// screenshot, so the static server injects the seed script into every HTML
// response instead: by the time the app bundle runs, the values are there.
const SEED = `<script>
try {
  var q = new URLSearchParams(location.search);
  localStorage.setItem('hl_token', 'mock-session');
  localStorage.setItem('hl_theme', q.get('theme') === 'light' ? 'light' : 'dark');
} catch (e) {}
</script>`;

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

const web = createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join(OUT, path);
  try {
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
  } catch {
    res.writeHead(404).end('not found');
    return;
  }
  try {
    let body = readFileSync(file);
    if (extname(file) === '.html') {
      body = body.toString().replace(/<head>/i, '<head>' + SEED);
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
web.listen(WEB_PORT);

try {
  await sleep(600);

  for (const mode of modes) {
    const api = spawn('python3', [join(HERE, 'server.py'), String(API_PORT)], {
      stdio: 'ignore',
      env: { ...process.env, MOCK_MODE: mode },
    });
    servers.push(api);
    await sleep(1200);

    for (const theme of themes) {
      for (const screen of screens) {
        const file = join(SHOTS, `${mode}-${theme}-${screen.replace(/\//g, '_')}.png`);
        const url = `http://127.0.0.1:${WEB_PORT}/${screen}/?theme=${theme}`;
        spawnSync(
          chrome,
          [
            '--headless=old',
            '--no-sandbox',
            '--disable-gpu',
            '--hide-scrollbars',
            `--user-data-dir=${join(HERE, '.profile')}`,
            '--ignore-certificate-errors',
            `--host-resolver-rules=MAP ${API_HOST} 127.0.0.1:${API_PORT}`,
            `--window-size=${width},${height}`,
            '--virtual-time-budget=15000',
            `--screenshot=${file}`,
            url,
          ],
          { stdio: 'ignore', timeout: 25000 },
        );
        console.log('✓', `${mode} ${theme} ${screen}`);
      }
    }
    api.kill();
    await sleep(400);
  }
} finally {
  servers.forEach((p) => p.kill());
  web.close();
}
