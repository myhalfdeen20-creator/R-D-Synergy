import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { sanitizeExcelText, sanitizeWorkbookForExport } from './excelSanitize';

test('sanitizeExcelText neutralizes spreadsheet formula triggers while preserving safe text and dashes', () => {
  assert.equal(sanitizeExcelText('=CMD|\' /C calc\'!A0'), "'=CMD|' /C calc'!A0");
  assert.equal(sanitizeExcelText('+SUM(A1:A5)'), "'+SUM(A1:A5)");
  assert.equal(sanitizeExcelText('-2+3+cmd|\' /C calc\'!A0'), "'-2+3+cmd|' /C calc'!A0");
  assert.equal(sanitizeExcelText('@SUM(1+1)*cmd|\' /C calc\'!A0'), "'@SUM(1+1)*cmd|' /C calc'!A0");
  assert.equal(sanitizeExcelText('\t=1+1'), "'\t=1+1");
  assert.equal(sanitizeExcelText('\r=1+1'), "'\r=1+1");
  assert.equal(sanitizeExcelText('  =HYPERLINK("http://evil")'), "'  =HYPERLINK(\"http://evil\")");

  // Benign placeholders and normal text stay untouched
  assert.equal(sanitizeExcelText('-'), '-');
  assert.equal(sanitizeExcelText('--'), '--');
  assert.equal(sanitizeExcelText('MTPP26-01'), 'MTPP26-01');
  assert.equal(sanitizeExcelText('Pengembangan Saus Teriyaki'), 'Pengembangan Saus Teriyaki');
  assert.equal(sanitizeExcelText(''), '');
  assert.equal(sanitizeExcelText(null), '');
});

test('sanitizeWorkbookForExport sanitizes string & richText cells while preserving genuine Excel formulas and numbers', () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Test');

  ws.getCell('A1').value = '=HYPERLINK("https://evil.example","Click")';
  ws.getCell('A2').value = '+1+1';
  ws.getCell('A3').value = {
    richText: [
      { text: '=SUM(1,2)' },
      { text: ' catatan' },
    ],
  };
  ws.getCell('B1').value = { formula: 'SUM(C1:C2)', result: 30 };
  ws.getCell('C1').value = 10;
  ws.getCell('C2').value = 20;
  ws.getCell('D1').value = '-';
  ws.getCell('D2').value = 'Normal Project';

  sanitizeWorkbookForExport(wb);

  assert.equal(ws.getCell('A1').value, '\'=HYPERLINK("https://evil.example","Click")');
  assert.equal(ws.getCell('A2').value, "'+1+1");
  assert.deepEqual(ws.getCell('A3').value, {
    richText: [
      { text: "'=SUM(1,2)" },
      { text: ' catatan' },
    ],
  });
  // Intentional formulas, numbers, and benign dashes remain untouched
  assert.deepEqual(ws.getCell('B1').value, { formula: 'SUM(C1:C2)', result: 30 });
  assert.equal(ws.getCell('C1').value, 10);
  assert.equal(ws.getCell('C2').value, 20);
  assert.equal(ws.getCell('D1').value, '-');
  assert.equal(ws.getCell('D2').value, 'Normal Project');
});
