// Scan every tracked file for the shapes a secret takes, so one never reaches a
// public commit. Runs in CI on every push and locally via `npm run check:secrets`.
//
// This is a smoke detector, not a guarantee: it catches the common mistakes
// (a pasted key, a committed .env, a real phone number in sample data). Review
// anything it reports by hand before deciding it is a false positive.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const checks = [
  { name: 'private key block', re: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { name: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'GitHub token', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { name: 'Slack token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Stripe secret key', re: /\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b/ },
  { name: 'OpenAI-style key', re: /\bsk-[A-Za-z0-9]{32,}\b/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'Cloudflare token assignment', re: /\bCLOUDFLARE_(?:API_)?TOKEN\s*[:=]\s*['"][^'"]{8,}['"]/i },
  { name: 'JSON web token', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  { name: 'password assignment', re: /\b(?:password|passwd|pwd)\s*[:=]\s*['"][^'"\s]{6,}['"]/i },
  { name: 'bearer token literal', re: /Bearer\s+[A-Za-z0-9._-]{20,}/ },
  // A real Egyptian mobile number never contains a run of zeros; the sample
  // data uses numbers built on them on purpose (0100 000 0066).
  // Boundaries keep a 14-digit national ID from reading as a phone number.
  { name: 'Egyptian mobile number', re: /(?<!\d)(?:\+?20|0)1[0125]\d{8}(?!\d)/, placeholder: /0{6,}/ },
];

// Guard the guard. A placeholder rule that also lets a real number through is
// worse than no rule, so the phone rule is checked against known values before
// the scan runs.
const phoneRule = checks.find((c) => c.name === 'Egyptian mobile number');
const phoneSelfCheck = [
  { value: '01012345678', flagged: true, why: 'a realistic mobile number must be caught' },
  { value: '+201012345678', flagged: true, why: 'the international form must be caught' },
  { value: '01198765432', flagged: true, why: 'a second operator prefix must be caught' },
  { value: '01000000066', flagged: false, why: 'a zero-run number is a placeholder' },
  { value: '29001010000012', flagged: false, why: 'a 14-digit national ID is not a phone' },
];
for (const sample of phoneSelfCheck) {
  const hit = sample.value.match(phoneRule.re);
  const flagged = Boolean(hit) && !phoneRule.placeholder?.test(hit[0]);
  if (flagged !== sample.flagged) {
    console.error(`check:secrets: the phone rule is broken — ${sample.why} (${sample.value})`);
    process.exit(1);
  }
}

// Files whose job is to describe these shapes, plus generated output.
const skipFiles = new Set(['scripts/check-secrets.mjs', 'package-lock.json', 'tsconfig.tsbuildinfo']);
const skipExt = /\.(?:png|ico|woff2?|jpg|jpeg|pdf|zip)$/i;
// Placeholders that are meant to be committed.
const allowLine = /example|placeholder|YOUR_|xxxx|XXXX|dummy|fake|redacted|هنا|<.*>|\.\.\./i;

const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)
  .filter((file) => !skipFiles.has(file) && !skipExt.test(file) && !file.startsWith('public/fonts/'));

const findings = [];

for (const file of tracked) {
  let text;
  try {
    if (statSync(file).size > 2_000_000) continue;
    text = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  if (text.includes('\u0000')) continue; // binary
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const check of checks) {
      const hit = line.match(check.re);
      // `placeholder` marks a shape that is obviously fake rather than a secret.
      if (hit && check.placeholder?.test(hit[0])) continue;
      if (hit && !allowLine.test(line)) {
        findings.push({ file, line: i + 1, check: check.name, excerpt: line.trim().slice(0, 120) });
      }
    }
  });
}

// A .env file must never be tracked, whatever it contains.
for (const file of tracked) {
  if (/(^|\/)\.env($|\.)/.test(file) && !file.endsWith('.env.example')) {
    findings.push({ file, line: 0, check: 'tracked .env file', excerpt: file });
  }
}

if (findings.length === 0) {
  console.log(`check:secrets: ${tracked.length} tracked files, nothing found.`);
  process.exit(0);
}

console.error(`check:secrets: ${findings.length} finding(s) — a secret may be exposed:\n`);
for (const f of findings) {
  console.error(`  ${f.file}:${f.line}  ${f.check}`);
  console.error(`    ${f.excerpt}`);
}
console.error('\nIf one of these is a real secret: revoke it at the provider first, then remove it.');
console.error('Removing the line from the latest commit does not remove it from history — see docs/security-checklist.md.');
process.exit(1);
