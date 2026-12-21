#!/usr/bin/env node
// كومبوننت مبني ومش موصول = كود ميت بيكدب.
//
// حصل تلات مرات: `FeeForms.tsx` (نسخة تانية من نموذج البند)، `PushNotifications`
// (شاشة إشعارات محدش شافها)، و`FeePayments` (أزرار اعتماد الدفعة — والنتيجة إن
// الدفعة تفضل PENDING للأبد). التلاتة كانوا بيبانوا «خلصوا» ومحدش شايفهم.
//
// الفحص: كل ملف في components/ وsrc/**/components/ لازم يكون مستورد من ملف تاني
// (أو يكون ملف مسار Next زي page.tsx). اللي مش مستورد = فشل، إلا لو مسجّل في
// scripts/orphans-allow.json بسبب مكتوب.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, basename } from 'node:path';

const ROOT = process.cwd();
const DIRS = ['components', 'src', 'app'];
const ALLOW = join(ROOT, 'scripts', 'orphans-allow.json');

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(name)) files.push(p);
  }
};
for (const d of DIRS) walk(join(ROOT, d));

let allow = [];
try {
  allow = JSON.parse(readFileSync(ALLOW, 'utf8'));
} catch {
  allow = [];
}
const used = new Set();

// كل نص الاستيراد في المشروع، مرة واحدة.
const imports = new Map(); // file -> src text
for (const f of files) imports.set(f, readFileSync(f, 'utf8'));

const isImportedSomewhere = (file) => {
  const rel = relative(ROOT, file);
  const noExt = rel.replace(/\.(tsx?|ts)$/, '');
  // ملف فهرس المجلد بيتستورد باسم المجلد: `from '@/components'`.
  const name = basename(noExt) === 'index' ? basename(noExt.replace(/\/index$/, '')) : basename(noExt);
  if (basename(noExt) === 'index') {
    const dirName = noExt.replace(/\/index$/, '');
    for (const [other, src] of imports) {
      if (other === file) continue;
      if (new RegExp(`from\\s*['"][^'"]*${dirName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`).test(src)) return true;
    }
  }
  for (const [other, src] of imports) {
    if (other === file) continue;
    if (src.includes(`/${name}'`) || src.includes(`/${name}"`) || src.includes(`/${noExt}'`) || src.includes(`/${noExt}"`)) {
      // لازم تكون في سطر import/dynamic import مش مجرد ذكر
      const re = new RegExp(`(from|import\\s*\\(|import)\\s*['"][^'"]*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`);
      if (re.test(src)) return true;
    }
  }
  return false;
};

const orphans = [];
for (const f of files) {
  const rel = relative(ROOT, f);
  // ملفات Next بتتوصّل بالمسار مش بالاستيراد
  if (/(^|\/)(page|layout|error|not-found|loading|template|route)\.tsx?$/.test(rel)) continue;
  if (/\.test\.ts$/.test(rel)) continue;
  if (!/(^components\/|components\/)/.test(rel)) continue;
  if (isImportedSomewhere(f)) continue;
  const hit = allow.find((a) => a.file === rel);
  if (hit) {
    used.add(hit);
    continue;
  }
  orphans.push(rel);
}

const stale = allow.filter((a) => !used.has(a));
for (const o of orphans) {
  console.log(`❌ ${o}`);
  console.log('   مبني ومش مستورد في أي مكان — محدش هيشوفه، وأي حد يعدّله هيعدّل حاجة ميتة.');
  console.log('   وصّله بشاشة، أو امسحه، أو سجّله في scripts/orphans-allow.json بسبب مكتوب.');
}
for (const a of stale) console.log(`❌ مدخل قديم مش لاقي اللي بيوصفه: ${a.file}`);
if (orphans.length || stale.length) {
  console.error(`\n${orphans.length} كومبوننت مش موصول${stale.length ? ` · ${stale.length} مدخل قديم` : ''}`);
  process.exit(1);
}
if (allow.length) {
  console.log(`(تنبيه) ${allow.length} كومبوننت مسجّل كاستثناء — لسه مش موصول:`);
  for (const a of allow) console.log(`  · ${a.file} — ${a.why}`);
}
console.log('✓ مفيش كومبوننت غير موصول من غير تسجيل');
