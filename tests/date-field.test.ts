import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDate } from '../lib/date-input.ts';

// حقل التاريخ في مكتب محاماة: الصيغة الغلط = ميعاد ضايع. الاختبارات دي بتقيس
// إن التاريخ اللي بيتكتب هو اللي بيتحوّل، وإن اليوم مش بيتزحزح.
test('dd/mm/yyyy زي ما الناس بتكتب في مصر', () => {
  assert.equal(parseDate('21/12/2026'), '2026-12-21');
  assert.equal(parseDate('1/2/2027'), '2027-02-01');
  assert.equal(parseDate('21-12-2026'), '2026-12-21');
  assert.equal(parseDate('21.12.2026'), '2026-12-21');
});

test('أرقام عربية', () => {
  assert.equal(parseDate('٢١/١٢/٢٠٢٦'), '2026-12-21');
});

test('yyyy-mm-dd', () => {
  assert.equal(parseDate('2026-12-21'), '2026-12-21');
});

test('من غير فواصل', () => {
  assert.equal(parseDate('21122026'), '2026-12-21');
});

test('الفراغ فراغ، والخربطة مرفوضة', () => {
  assert.equal(parseDate(''), '');
  assert.equal(parseDate('   '), '');
  assert.equal(parseDate('31/02/2026'), null); // ٣١ فبراير مش موجود
  assert.equal(parseDate('32/01/2026'), null);
  assert.equal(parseDate('21/13/2026'), null);
  assert.equal(parseDate('كلام'), null);
});

test('مفيش زحزحة يوم على حدود الشهر والسنة', () => {
  assert.equal(parseDate('01/01/2027'), '2027-01-01');
  assert.equal(parseDate('31/12/2026'), '2026-12-31');
  assert.equal(parseDate('29/02/2028'), '2028-02-29');
  assert.equal(parseDate('29/02/2027'), null);
});
