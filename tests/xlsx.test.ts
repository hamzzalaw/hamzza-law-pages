// الشاشتين بيقروا ملف Excel اللي المستخدم بيرفعه بنفس الدالة (`lib/xlsx.ts`).
// المسار ده هو اللي كان فيه ثغرات `xlsx@0.18.5` (prototype pollution + ReDoS)،
// فبقى `exceljs`. الاختبار بيبني ملف Excel ببايتات حقيقية، يقراه بنفس الدالة،
// ويتأكد إن الأعمدة والقيم راجعة زي ما هي — وبيبني كمان ملف تالف يتأكد إنه
// بيرمي رسالة عربية مفهومة مش انهيار.
import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { xlsxBufferToCsv } from '../lib/xlsx.ts';

async function workbookBytes(rows: string[][]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Clients');
  rows.forEach((r) => ws.addRow(r));
  const out = await wb.xlsx.writeBuffer();
  return out as ArrayBuffer;
}

test('a written workbook reads back through the import path', async () => {
  const rows = [
    ['name', 'phone', 'case'],
    ['أحمد تجريبي', '0100 000 0000', '1234/2026'],
    ['شركة النموذج', '0100 000 0001', '5678/2026'],
  ];
  const csv = await xlsxBufferToCsv(await workbookBytes(rows));
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 3, 'header plus two data rows');
  assert.equal(lines[0], 'name,phone,case', 'الأعمدة بنفس الاسم والترتيب');
  assert.ok(lines[1].includes('أحمد تجريبي'), 'Arabic text survives the round trip');
  assert.ok(lines[2].includes('5678/2026'), 'the case number survives the round trip');
});

test('a cell with a comma or a quote stays one cell', async () => {
  const csv = await xlsxBufferToCsv(
    await workbookBytes([
      ['name', 'note'],
      ['شركة النموذج', 'بند أول، بند تاني "مهم"'],
    ]),
  );
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[1].startsWith('شركة النموذج,"'), 'القيمة اللي فيها فاصلة أو علامة تنصيص بتتحاط بين علامات');
});

test('an empty sheet reads back without throwing', async () => {
  const csv = await xlsxBufferToCsv(await workbookBytes([['only-header']]));
  assert.equal(csv.trim(), 'only-header');
});

test('a corrupt file gives an Arabic message, not a crash', async () => {
  const junk = new TextEncoder().encode('ده مش ملف Excel خالص').buffer;
  await assert.rejects(
    () => xlsxBufferToCsv(junk),
    (e: Error) => {
      assert.match(e.message, /مش ملف Excel صالح/);
      return true;
    },
  );
});
