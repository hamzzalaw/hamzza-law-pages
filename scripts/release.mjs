// Cut a release: bump the version, move the CHANGELOG entries under it, commit,
// and tag. Nothing is pushed unless you ask for it.
//
//   npm run release -- patch            # 1.0.0 -> 1.0.1, local commit + tag
//   npm run release -- minor --push     # 1.0.1 -> 1.1.0, then push branch + tag
//   npm run release -- major            # 1.1.0 -> 2.0.0
//
// Why push is opt-in: a pushed tag is public and hard to take back, and the
// deploy workflow starts the moment the tag lands. Run the local release, check
// the diff, then push.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const bump = args.find((a) => ['patch', 'minor', 'major'].includes(a)) ?? 'patch';
const shouldPush = args.includes('--push');
const allowDirty = args.includes('--allow-dirty');

function git(...argv) {
  return execFileSync('git', argv, { encoding: 'utf8' }).trim();
}

function fail(message) {
  console.error(`release: ${message}`);
  process.exit(1);
}

// ── preflight ────────────────────────────────────────────────────────────────
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
if (branch !== 'main') fail(`run this on main (you are on ${branch}). Merge your work first.`);
if (!allowDirty && git('status', '--porcelain')) fail('working tree is not clean. Commit or stash first.');

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const [major, minor, patch] = pkg.version.split('.').map(Number);
const next = bump === 'major' ? `${major + 1}.0.0` : bump === 'minor' ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;

console.log(`release: ${pkg.version} -> ${next} (${bump})`);

// ── files ────────────────────────────────────────────────────────────────────
pkg.version = next;
writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`);

// package-lock.json keeps its own copy of the version; keep the two in step.
try {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  if (lock.version) lock.version = next;
  if (lock.packages?.['']) lock.packages[''].version = next;
  writeFileSync('package-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
} catch {
  console.log('release: no package-lock.json to update');
}

// ── changelog ────────────────────────────────────────────────────────────────
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Cairo' }); // YYYY-MM-DD
const changelog = readFileSync('CHANGELOG.md', 'utf8');
if (!changelog.includes('## [Unreleased]')) fail('CHANGELOG.md has no "## [Unreleased]" heading');

// Entries written under "Unreleased" move under the new version, and Unreleased
// stays empty for the next change.
const lines = changelog.split('\n');
const start = lines.findIndex((line) => line.startsWith('## [Unreleased]'));
if (start < 0) fail('CHANGELOG.md has no "## [Unreleased]" heading');
const endOffset = lines.slice(start + 1).findIndex((line) => line.startsWith('## ['));
const end = endOffset < 0 ? lines.length : start + 1 + endOffset;
const pending = lines.slice(start + 1, end).filter((line) => line.trim().length > 0);
const released = [`## [${next}] - ${today}`, ...(pending.length ? ['', ...pending] : [])];
const withSection = [...lines.slice(0, start + 1), '', ...released, '', ...lines.slice(end)].join('\n');
// Keep the compare links at the bottom pointing at the new tag.
const withLinks = withSection
  .replace(/^\[Unreleased\]: .*$/m, `[Unreleased]: https://github.com/hamzzalaw/hamzza-law-pages/compare/v${next}...HEAD`)
  .replace(/^\[Unreleased\]: (.*)$/m, (line) => `${line}\n[${next}]: https://github.com/hamzzalaw/hamzza-law-pages/releases/tag/v${next}`);
writeFileSync('CHANGELOG.md', withLinks);
console.log(`release: CHANGELOG.md updated with ${next} - ${today}`);

// ── commit + tag ─────────────────────────────────────────────────────────────
git('add', 'package.json', 'package-lock.json', 'CHANGELOG.md');
git('commit', '-m', `chore(release): v${next}`);
git('tag', '-a', `v${next}`, '-m', `v${next}`);
console.log(`release: committed and tagged v${next}`);

// ── push (opt-in) ────────────────────────────────────────────────────────────
if (shouldPush) {
  git('push', 'origin', 'main');
  git('push', 'origin', `v${next}`);
  console.log(`release: pushed main and v${next}`);
  console.log(`release: now create the GitHub Release:\n  gh release create v${next} --generate-notes`);
} else {
  console.log('release: nothing pushed. To publish it:');
  console.log(`  git push origin main && git push origin v${next}`);
  console.log(`  gh release create v${next} --generate-notes`);
}
