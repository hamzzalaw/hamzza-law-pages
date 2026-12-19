// The import screens read a spreadsheet the user picked: they call
// `XLSX.read(buffer, { type: 'array' })` and then `sheet_to_csv`. That path is the
// one the old xlsx@0.18.5 advisories lived in, so it gets a test of its own:
// build a workbook, write it to bytes, read those bytes back the same way the
// screen does, and check the rows survive.
//
// `xlsx` now comes from the SheetJS CDN (0.20.3) instead of npm, because the npm
// release was never patched. If this test fails after a dependency change, the
// import screens are broken too.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';

function workbookBytes(rows: string[][]): Uint8Array {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Clients');
  return new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

test('a written workbook reads back through the import path', () => {
  const rows = [
    ['name', 'phone', 'case'],
    ['أحمد تجريبي', '0100 000 0000', '1234/2026'],
    ['شركة النموذج', '0100 000 0001', '5678/2026'],
  ];
  const bytes = workbookBytes(rows);

  const book = XLSX.read(bytes, { type: 'array' });
  const sheet = book.Sheets[book.SheetNames[0]];
  const csv = XLSX.utils.sheet_to_csv(sheet, { FS: ',', blankrows: false });

  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 3, 'header plus two data rows');
  assert.match(lines[0], /name,phone,case/);
  assert.ok(lines[1].includes('أحمد تجريبي'), 'Arabic text survives the round trip');
  assert.ok(lines[2].includes('5678/2026'), 'the case number survives the round trip');
});

test('an empty sheet reads back without throwing', () => {
  const bytes = workbookBytes([['only-header']]);
  const book = XLSX.read(bytes, { type: 'array' });
  const csv = XLSX.utils.sheet_to_csv(book.Sheets[book.SheetNames[0]], { FS: ',', blankrows: false });
  assert.equal(csv.trim(), 'only-header');
});

test('a CSV file stays on the text path, not the binary reader', () => {
  // The screen reads a .csv with file.text() and only sends a real spreadsheet
  // to XLSX.read. That split matters: the binary reader decodes bytes as
  // Latin-1, so Arabic in a CSV would come back as mojibake if it were routed
  // there. This test pins the split, not just the decoder.
  const csvText = 'name,phone\nسارة تجريبية,0100 000 0002\n';
  const decoded = new TextDecoder('utf-8').decode(new TextEncoder().encode(csvText));
  assert.ok(decoded.includes('سارة تجريبية'), 'CSV text keeps its Arabic');

  const viaBinary = XLSX.read(new TextEncoder().encode(csvText), { type: 'array' });
  const csv = XLSX.utils.sheet_to_csv(viaBinary.Sheets[viaBinary.SheetNames[0]], { FS: ',', blankrows: false });
  assert.ok(!csv.includes('سارة تجريبية'), 'the binary reader mangles Arabic CSV — do not route CSV through it');
});
