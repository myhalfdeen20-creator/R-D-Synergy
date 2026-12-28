import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { loadExcelWorkbookSafe } from './safeExcelLoad';

async function buildBaseWorkbookBuffer(): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Scorecard');
  ws.getCell('A1').value = 'Nama';
  ws.getCell('B1').value = 'ESA LAELANI ISMAYANTI';
  ws.getCell('A2').value = 'Skor';
  ws.getCell('B2').value = { formula: 'SUM(B3:B4)', result: 92.5 };
  ws.getCell('B3').value = 50;
  ws.getCell('B4').value = 42.5;
  ws.getCell('C2').value = new Date('2026-03-15T00:00:00Z');
  ws.getCell('A1').note = 'Catatan penting sel';
  ws.mergeCells('D1:E1');
  ws.getCell('D1').value = 'Merged Header';

  const buf = await wb.xlsx.writeBuffer();
  const u8 = new Uint8Array(buf as ArrayBuffer);
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
}

test('loadExcelWorkbookSafe reproduces and recovers from ExcelJS "reading anchors" drawing crash', async () => {
  const baseBuf = await buildBaseWorkbookBuffer();
  const zip = await JSZip.loadAsync(baseBuf);

  // Inject a broken drawing reference into sheet1.xml + sheet1.xml.rels (missing drawing1.xml target),
  // which triggers ExcelJS worksheet-xform.js:494 `Cannot read properties of undefined (reading 'anchors')`.
  const sheetPath = Object.keys(zip.files).find((k) => /^xl\/worksheets\/sheet1\.xml$/i.test(k));
  assert.ok(sheetPath, 'sheet1.xml should exist');
  const sheetXml = await zip.files[sheetPath].async('string');
  zip.file(sheetPath, sheetXml.replace('</worksheet>', '<drawing r:id="rId99"/></worksheet>'));

  const relsPath = 'xl/worksheets/_rels/sheet1.xml.rels';
  const existingRels = zip.files[relsPath] ? await zip.files[relsPath].async('string') : '';
  const drawingRel =
    '<Relationship Id="rId99" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>';
  const updatedRels = existingRels
    ? existingRels.replace('</Relationships>', `${drawingRel}</Relationships>`)
    : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${drawingRel}</Relationships>`;
  zip.file(relsPath, updatedRels);

  const corruptU8 = await zip.generateAsync({ type: 'uint8array' });
  const corruptCopy = new Uint8Array(corruptU8.byteLength);
  corruptCopy.set(corruptU8);
  const corruptBuf: ArrayBuffer = corruptCopy.buffer;

  // Confirm raw ExcelJS fails with the exact reported error
  const rawWb = new ExcelJS.Workbook();
  await assert.rejects(
    () => rawWb.xlsx.load(corruptBuf),
    /Cannot read properties of undefined \(reading 'anchors'\)/
  );

  // Confirm loadExcelWorkbookSafe recovers cleanly with all data, formulas, dates, merges, and notes preserved
  const safeWb = await loadExcelWorkbookSafe(corruptBuf);
  const ws = safeWb.getWorksheet('Scorecard');
  assert.ok(ws, 'Scorecard sheet should be loaded');
  assert.equal(ws.getCell('B1').value, 'ESA LAELANI ISMAYANTI');
  assert.equal((ws.getCell('B2').value as { result?: number }).result, 92.5);
  assert.equal(ws.getCell('D1').value, 'Merged Header');
  assert.ok(ws.getCell('A1').note, 'Cell note should be preserved by Stage 1 visual sanitize');
});

test('loadExcelWorkbookSafe recovers in Stage 2 aggressive mode when VML/tableParts are corrupted', async () => {
  const baseBuf = await buildBaseWorkbookBuffer();
  const zip = await JSZip.loadAsync(baseBuf);

  // Inject a broken tablePart reference that fails even after visual drawing stripping
  const sheetPath = Object.keys(zip.files).find((k) => /^xl\/worksheets\/sheet1\.xml$/i.test(k));
  assert.ok(sheetPath);
  const sheetXml = await zip.files[sheetPath].async('string');
  zip.file(
    sheetPath,
    sheetXml.replace(
      '</worksheet>',
      '<drawing r:id="rId99"/><tableParts count="1"><tablePart r:id="rId88"/></tableParts></worksheet>'
    )
  );

  const relsPath = 'xl/worksheets/_rels/sheet1.xml.rels';
  const existingRels = zip.files[relsPath] ? await zip.files[relsPath].async('string') : '';
  const badRels =
    '<Relationship Id="rId99" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>' +
    '<Relationship Id="rId88" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table1.xml"/>';
  const updatedRels = existingRels
    ? existingRels.replace('</Relationships>', `${badRels}</Relationships>`)
    : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${badRels}</Relationships>`;
  zip.file(relsPath, updatedRels);

  const corruptU8 = await zip.generateAsync({ type: 'uint8array' });
  const safeWb = await loadExcelWorkbookSafe(corruptU8);
  const ws = safeWb.getWorksheet('Scorecard');
  assert.ok(ws);
  assert.equal(ws.getCell('B1').value, 'ESA LAELANI ISMAYANTI');
  assert.equal((ws.getCell('B2').value as { result?: number }).result, 92.5);
});

test('loadExcelWorkbookSafe fast-path loads clean workbooks unchanged', async () => {
  const baseBuf = await buildBaseWorkbookBuffer();
  const wb = await loadExcelWorkbookSafe(baseBuf);
  const ws = wb.getWorksheet('Scorecard');
  assert.ok(ws);
  assert.equal(ws.getCell('B1').value, 'ESA LAELANI ISMAYANTI');
  assert.equal(ws.getCell('B3').value, 50);
});
