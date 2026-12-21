#!/usr/bin/env node
// حقول رفع الملفات لازم تتفتح من الكيبورد.
//
// العيب اللي الفحص ده بيمسكه: `<input type="file" className="hidden">` + `<label htmlFor>`
// — اللابل مش قابل للفوكس والإنبوت مخفي، فاللي على الكيبورد مش قادر يرفع مستند خالص.
// (اتلقى على النظام الحقيقي ٢١ ديسمبر ٢٠٢٦ في التوكيلات والاستيراد.)
//
// القاعدة: أي ملف فيه `type="file"` لازم يكون فيه واحد من الاتنين:
//   ١) زرار/عنصر بينادي `.click()` على الحقل (ref)، أو
//   ٢) منطقة إفلات `role="button"` + `tabIndex={0}` + معالج Enter/Space.
// وممنوع `<label htmlFor>` مربوط بحقل ملف مخفي.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skip = (p) => /node_modules|\.next|(^|\/)out\/|\.profile|\/shots(\/|$)/.test(p);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (skip(p)) continue;
    let st;
    try {
      st = statSync(p);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(ROOT).filter((f) => f.endsWith('.tsx'));
const problems = [];

for (const f of files) {
  const src = readFileSync(f, 'utf8');
  if (!src.includes('type="file"')) continue;
  const rel = f.slice(ROOT.length + 1);
  const buttonDriven = /\.current\?\.click\(\)/.test(src);
  const dropzone = /role="button"/.test(src) && /tabIndex=\{0\}/.test(src) && /'Enter'/.test(src);
  if (!buttonDriven && !dropzone) {
    problems.push(`${rel}: حقل ملف مخفي ومفيش زرار بيفتحه ولا منطقة إفلات بالكيبورد`);
  }
  if (/<label[^>]*htmlFor=/.test(src) && /className="hidden"|srOnly/.test(src)) {
    problems.push(`${rel}: <label htmlFor> مربوط بحقل ملف مخفي — اللابل مش في ترتيب الـtab`);
  }
}

if (problems.length) {
  console.error('✗ حقول رفع مش قابلة للوصول بالكيبورد:');
  for (const p of problems) console.error(`  · ${p}`);
  process.exit(1);
}
console.log('✓ كل حقول رفع الملفات ليها زرار أو منطقة إفلات بالكيبورد');
