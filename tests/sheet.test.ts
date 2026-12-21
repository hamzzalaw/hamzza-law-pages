// قراءة ملف الاستيراد: قبل كده كانت `xlsx` (SheetJS) — 0.18.5 من npm كانت فيها
// ثغرات prototype pollution و ReDoS، والنسخة اللي بعدها مكانتش بتتنشر على npm
// فالريبو كان بيسحبها من CDN خارجي. بقى `read-excel-file` من npm.
//
// الفحص بيقيس اللي بيهم فعلاً: نفس الأعمدة والصفوف بعد الاستبدال، العربي سليم،
// والملفات الغلط بترجع رسالة مفهومة مش بتوقع الصفحة.
//
// الفيكستشرز في `tests/fixtures/` ملفات xlsx حقيقية (اتولدت بـopenpyxl) — مفيش
// مكتبة كتابة جدول في الاعتماديات عشان الفحص ما يجرش وراه تبعية تانية.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import readXlsxFile from 'read-excel-file/node';
import { SheetError, assertSheetFile, assertSheetShape, cellText, rowsToCsv } from '../lib/sheet-csv.ts';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

test('الأعمدة والصفوف بتفضل زي ما هي بعد الاستبدال', async () => {
  // قارئ node بيرجّع الأوراق كلها؛ قارئ المتصفح بيرجّع صفوف أول ورقة. بنفك
  // التغليف هنا عشان نقيس نفس الصفوف اللي الشاشة بتقراها.
  const rows = (await readXlsxFile(join(FIX, 'import-sample.xlsx')))[0].data as unknown[][];
  assert.equal(rows.length, 3, 'صف العنوان + صفين بيانات');
  assert.deepEqual(rows[0], ['name', 'phone', 'case'], 'نفس أسماء الأعمدة بالترتيب');

  const csv = rowsToCsv(rows);
  const lines = csv.split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'name,phone,case');
  assert.ok(lines[1].includes('أحمد تجريبي'), 'العربي بيفضل سليم');
  assert.ok(lines[2].includes('5678/2026'), 'رقم القضية بيفضل زي ما هو');
});

test('ورقة فيها صف عنوان بس بتتقري من غير ما تقع', async () => {
  const rows = (await readXlsxFile(join(FIX, 'import-header-only.xlsx')))[0].data as unknown[][];
  assert.equal(rowsToCsv(rows), 'only-header');
});

test('الخانة اللي فيها فاصلة أو علامة تنصيص بتتقفل صح', () => {
  // الفاصلة العربية «،» حرف عادي مش فاصل أعمدة، فمش محتاجة تنصيص.
  const csv = rowsToCsv([
    ['name', 'note'],
    ['شركة, النموذج', 'قال "تم"'],
  ]);
  assert.equal(csv, 'name,note\n"شركة, النموذج","قال ""تم"""');
  assert.equal(rowsToCsv([['شركة، النموذج']]), 'شركة، النموذج');
});

test('التاريخ بيتكتب YYYY/MM/DD مش كائن Date', () => {
  assert.equal(cellText(new Date(2026, 0, 5)), '2026/01/05');
  assert.equal(cellText(null), '');
  assert.equal(cellText(1234), '1234');
});

test('الصفوف الفاضية بتتشال من الـCSV', () => {
  assert.equal(
    rowsToCsv([
      ['a', 'b'],
      ['', ''],
      ['1', '2'],
    ]),
    'a,b\n1,2',
  );
});

test('ملف .xls القديم بيترفض برسالة مفهومة', () => {
  assert.throws(
    () => assertSheetFile('clients.xls', 1024),
    (e: unknown) => {
      assert.ok(e instanceof SheetError);
      assert.match((e as Error).message, /\.xls/);
      return true;
    },
  );
});

test('ملف مش xlsx بيترفض', () => {
  assert.throws(
    () => assertSheetFile('clients.pdf', 1024),
    (e: unknown) => {
      assert.match((e as Error).message, /\.xlsx/);
      return true;
    },
  );
});

test('ملف أكبر من السقف بيترفض ويقول الحجم والحد', () => {
  assert.throws(
    () => assertSheetFile('big.xlsx', 9 * 1024 * 1024),
    (e: unknown) => {
      assert.match((e as Error).message, /الحد/);
      return true;
    },
  );
});

test('ملف صفر بايت بيترفض', () => {
  assert.throws(
    () => assertSheetFile('empty.xlsx', 0),
    (e: unknown) => {
      assert.match((e as Error).message, /فاضي/);
      return true;
    },
  );
});

test('ورقة أوسع من الحد أو أطول منه بتترفض', () => {
  assert.throws(
    () => assertSheetShape(3, 61),
    (e: unknown) => {
      assert.match((e as Error).message, /عمود/);
      return true;
    },
  );
  assert.throws(
    () => assertSheetShape(5001, 5),
    (e: unknown) => {
      assert.match((e as Error).message, /صف/);
      return true;
    },
  );
});

test('ملف xlsx تالف القارئ بيرفضه — فالغلاف بيرمي رسالة مش بيوقع', async () => {
  // نفس المكتبة اللي الشاشة بتستخدمها. أي رفض هنا بيتحوّل في lib/sheet.ts
  // لرسالة «مش قادر أقرا الملف ده كـExcel».
  await assert.rejects(() => readXlsxFile(join(FIX, 'import-broken.xlsx')));
});

// رابط الدعوة: التوكن في الـfragment مش الـquery، والأصل والـbase هما اللي
// بيطلعوا على الموقع المنشور — مش 127.0.0.1 اللي في اللقطات.
test('رابط الدعوة على المنشور بياخد الأصل والـbase الصح', async () => {
  const { inviteLink } = await import('../lib/portal-link.ts');
  assert.equal(
    inviteLink('pt_abc', 'https://hamzzalaw.github.io', '/hamzza-law-pages'),
    'https://hamzzalaw.github.io/hamzza-law-pages/portal/#t=pt_abc',
  );
  // التوكن بيتشفّر: مفيش رموز تكسر الـfragment.
  assert.equal(inviteLink('pt a&b', 'https://x', ''), 'https://x/portal/#t=pt%20a%26b');
});
