// فحص الكلاسات: بيمسك فئة العيب اللي اتكررت أربع مرات في يوم واحد —
// كلاس متشاور عليه ومش موجود، أو كلاس موجود وناقص أساسه.
//
// 1) كل `composes:` في أي *.module.css لازم يشاور على كلاس موجود في نفس الملف.
// 2) كل `s.foo` في TSX لازم يكون `foo` متعرّف في الموديول اللي بيتستورد منه.
// 3) كل توكن Tailwind فيه variant أو شفافية (hover:bg-white/8) لازم يكون
//    موجود في CSS المبني — لأن التوكن الغلط مش بيتولّد أصلاً.
//
// الفحص لازم يفشل على الحالات المعروفة، وإلا هو مش فحص.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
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

const files = walk(ROOT);
const cssFiles = files.filter((f) => f.endsWith('.module.css'));
const tsxFiles = files.filter((f) => f.endsWith('.tsx') || f.endsWith('.ts'));
const problems = [];

// ── 1) CSS modules: class names + composes ────────────────────────────
const classSets = new Map();
for (const f of cssFiles) {
  const src = readFileSync(f, 'utf8');
  const names = new Set();
  // اسم الكلاس ممكن يتلحقه :hover أو ::after أو ييجي في قايمة مفصولة بفاصلة
  for (const m of src.matchAll(/^\.([A-Za-z_][\w-]*)(?=[\s,{:.])/gm)) names.add(m[1]);
  for (const m of src.matchAll(/composes:\s*([^;]+);/g)) {
    for (const token of m[1].trim().split(/\s+/)) {
      if (token === 'from' || token.startsWith("'") || token.startsWith('"') || token.startsWith('global(')) continue;
      if (!names.has(token)) {
        problems.push(`${f.replace(ROOT + '/', '')}: composes «${token}» — الكلاس ده مش موجود في نفس الملف`);
      }
    }
  }
  // عائلة كلاس: لو فيه كلاس B وواحد على الأقل من B<Something> بيعمل
  // composes: B، يبقى دي عائلة — وكل فرد فيها لازم يعمل composes: B.
  // ده اللي بيمسك «كلاس موجود بس ناقص أساسه» زي .pillNavy من غير composes: pill.
  const propsOf = new Map();
  for (const m of src.matchAll(/^\.([A-Za-z_][\w-]*)\s*\{([^}]*)\}/gms)) {
    propsOf.set(
      m[1],
      m[2]
        .split(';')
        .map((s) => s.split(':')[0].trim())
        .filter(Boolean),
    );
  }
  const composed = new Map();
  for (const m of src.matchAll(/^\.([A-Za-z_][\w-]*)\s*\{[^}]*composes:\s*([^;}]+);/gms)) {
    composed.set(m[1], m[2].trim().split(/\s+/));
  }
  const families = new Set();
  for (const targets of composed.values()) for (const target of targets) if (names.has(target)) families.add(target);
  for (const base of families) {
    for (const name of names) {
      if (name === base || !name.startsWith(base) || !/^[A-Z]/.test(name.slice(base.length))) continue;
      const targets = composed.get(name) ?? [];
      // الفرد اللي بيغيّر ألوان بس لازم يورّث الشكل من أساسه. كلاس بيغيّر
      // حاجة تانية (مقاس، موضع، حركة) هو مكوّن مستقل مش variant.
      const decls = (propsOf.get(name) ?? []).filter((d) => !d.startsWith('--'));
      const COLOR_ONLY = /^(color|background|background-color|border|border-color|border-width|border-style|box-shadow)$/;
      if (!decls.length || !decls.every((d) => COLOR_ONLY.test(d))) continue;
      if (!targets.includes(base)) {
        problems.push(`${f.replace(ROOT + '/', '')}: .${name} — من عائلة .${base} بس من غير «composes: ${base}»`);
      }
    }
  }

  classSets.set(f, names);
}

// ── 2) JSX: s.foo لازم يكون متعرّف ────────────────────────────────────
for (const f of tsxFiles) {
  const src = readFileSync(f, 'utf8');
  const imports = [...src.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+\.module\.css)['"]/g)];
  for (const [, alias, rel] of imports) {
    const target = resolve(dirname(f), rel);
    const names = classSets.get(target);
    if (!names) continue;
    const re = new RegExp(`\\b${alias}\\.([A-Za-z_][\\w-]*)`, 'g');
    for (const m of src.matchAll(re)) {
      if (!names.has(m[1])) {
        problems.push(`${f.replace(ROOT + '/', '')}: ${alias}.${m[1]} — الكلاس مش موجود في ${rel}`);
      }
    }
  }
}

// ── 3) Tailwind tokens vs CSS المبني ──────────────────────────────────
const cssDir = join(ROOT, 'out', '_next', 'static', 'css');
let builtCss = '';
if (existsSync(cssDir)) {
  for (const n of readdirSync(cssDir)) if (n.endsWith('.css')) builtCss += readFileSync(join(cssDir, n), 'utf8');
}
if (!builtCss) {
  console.log('⚠ مفيش CSS مبني — خطوة ٣ (توكنات Tailwind) اتخطّت. شغّل npm run build.');
} else {
  const escapeCls = (c) => '.' + c.replace(/[:./[\]]/g, (ch) => '\\' + ch);
  const seen = new Set();
  for (const f of tsxFiles) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\})/g)) {
      const raw = m[1] ?? m[2] ?? '';
      if (!/[:/]/.test(raw)) continue;
      for (const token of raw.split(/[\s]+/)) {
        // توكنات ديناميكية (${...}) أو JS خام مش كلاسات
        if (!token || /\$\{|\}|\(|\)|'/.test(token)) continue;
        if (!/^(hover|focus|focus-visible|active|disabled|md|lg|sm|xl|group-hover):/.test(token) && !/^[a-z-]+\/[0-9]+$/.test(token))
          continue;
        const key = token;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!builtCss.includes(escapeCls(token))) {
          problems.push(`${f.replace(ROOT + '/', '')}: «${token}» — مش موجود في CSS المبني (توكن مش متولّد)`);
        }
      }
    }
  }
}

// ── 4) ممنوع لون من لوحة Tailwind الخام ──────────────────────────────
// اللون الخام بيتجاوز نظام التصميم: الحد من توكن والخلفية من لوحة، فمستحيل
// يتوازنوا في الوضعين. المسموح: توكنات (bg-surface · text-muted · border-danger).
const PALETTE =
  /^(bg|text|border|ring|from|to|fill|stroke)-(red|gray|grey|blue|green|emerald|amber|yellow|orange|purple|pink|indigo|slate|zinc|neutral|stone|teal|cyan|lime|rose|fuchsia|violet|sky)-\d{2,3}(\/\d+)?$/;
for (const f of tsxFiles) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\})/g)) {
    for (const token of (m[1] ?? m[2] ?? '').split(/\s+/)) {
      if (PALETTE.test(token)) {
        problems.push(`${f.replace(ROOT + '/', '')}: «${token}» — لون من لوحة Tailwind الخام، استخدم توكن`);
      }
    }
  }
}

if (problems.length) {
  console.error(`✗ ${problems.length} مشكلة في الكلاسات:\n` + problems.map((p) => '  - ' + p).join('\n'));
  process.exit(1);
}
console.log('✓ كل الكلاسات المتشاور عليها موجودة (composes · s.x · توكنات Tailwind)');
