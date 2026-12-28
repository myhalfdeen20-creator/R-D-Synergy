import ExcelJS from 'exceljs';
import JSZip from 'jszip';

function toArrayBuffer(input: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (input instanceof ArrayBuffer) return input;
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  return copy.buffer;
}

function stripXmlTag(xml: string, tagName: string): string {
  const re = new RegExp(
    `<(?:[a-zA-Z0-9_-]+:)?${tagName}\\b[^>]*\\/>|<(?:[a-zA-Z0-9_-]+:)?${tagName}\\b[^>]*>[\\s\\S]*?<\\/(?:[a-zA-Z0-9_-]+:)?${tagName}>`,
    'gi'
  );
  return xml.replace(re, '');
}

function stripRelationships(relsXml: string, pattern: RegExp): string {
  return relsXml.replace(
    /<Relationship\b[^>]*(?:\/>|>[\s\S]*?<\/Relationship>)/gi,
    (tag) => (pattern.test(tag) ? '' : tag)
  );
}

function stripContentTypeOverrides(contentTypesXml: string, partNamePattern: RegExp): string {
  return contentTypesXml.replace(
    /<Override\b[^>]*(?:\/>|>[\s\S]*?<\/Override>)/gi,
    (tag) => {
      const m = tag.match(/\bPartName="([^"]+)"/i);
      return m && partNamePattern.test(m[1]) ? '' : tag;
    }
  );
}

export type XlsxSanitizeLevel = 'visual' | 'aggressive';

/**
 * Strips non-data OOXML parts (drawings, images, charts, OLE/ActiveX controls — and in
 * `'aggressive'` mode also VML drawings, comments, tables, pivots, slicers, calcChain)
 * from an `.xlsx` ZIP archive in memory so ExcelJS can parse cell values, formulas, dates,
 * styles, and merged cells without crashing on broken/unsupported drawing anchors
 * (e.g. `Cannot read properties of undefined (reading 'anchors')`).
 */
export async function sanitizeXlsxBuffer(
  input: ArrayBuffer | Uint8Array,
  level: XlsxSanitizeLevel = 'visual'
): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(toArrayBuffer(input));

  const worksheetTags =
    level === 'visual'
      ? ['drawing', 'drawingHF', 'picture', 'oleObjects', 'controls']
      : [
          'drawing',
          'drawingHF',
          'picture',
          'oleObjects',
          'controls',
          'legacyDrawing',
          'legacyDrawingHF',
          'tableParts',
          'conditionalFormatting',
        ];

  const relPattern =
    level === 'visual'
      ? /(?:relationships\/(?:drawing|chart|image|oleObject|control|ctrlProp|activeX)(?:["'\s])|(?:^|[/"'\\])(?:drawings\/(?!vmlDrawing)|charts\/|media\/|embeddings\/|ctrlProps\/|activeX\/))/i
      : /(?:relationships\/(?:drawing|vmlDrawing|chart|image|oleObject|control|ctrlProp|activeX|comments|threadedComment|table|pivotTable|pivotCacheDefinition|slicer|timeline|queryTable|calcChain|externalLink|customProperty)(?:["'\s])|(?:^|[/"'\\])(?:drawings\/|charts\/|media\/|embeddings\/|ctrlProps\/|activeX\/|comments|threadedComments|tables\/|pivotTables\/|pivotCache\/|slicers\/|timelines\/|queryTables\/|externalLinks\/|calcChain\.xml))/i;

  const deleteZipPartPattern =
    level === 'visual'
      ? /^xl\/(?:drawings\/(?!vmlDrawing)|charts\/|media\/|embeddings\/|ctrlProps\/|activeX\/)/i
      : /^xl\/(?:drawings\/|charts\/|media\/|embeddings\/|ctrlProps\/|activeX\/|comments[^/]*\.xml$|threadedComments\/|tables\/|pivotTables\/|pivotCache\/|slicers\/|timelines\/|queryTables\/|externalLinks\/|calcChain\.xml$)/i;

  const contentTypePartPattern =
    level === 'visual'
      ? /^\/?xl\/(?:drawings\/(?!vmlDrawing)|charts\/|media\/|embeddings\/|ctrlProps\/|activeX\/)/i
      : /^\/?xl\/(?:drawings\/|charts\/|media\/|embeddings\/|ctrlProps\/|activeX\/|comments[^/]*\.xml$|threadedComments\/|tables\/|pivotTables\/|pivotCache\/|slicers\/|timelines\/|queryTables\/|externalLinks\/|calcChain\.xml$)/i;

  const fileNames = Object.keys(zip.files);

  for (const rawName of fileNames) {
    const entry = zip.files[rawName];
    if (!entry || entry.dir) continue;
    const normName = rawName.replace(/\\/g, '/');

    if (deleteZipPartPattern.test(normName)) {
      zip.remove(rawName);
      continue;
    }

    if (/^xl\/worksheets\/[^/]+\.xml$/i.test(normName)) {
      let xml = await entry.async('string');
      for (const tag of worksheetTags) {
        xml = stripXmlTag(xml, tag);
      }
      zip.file(rawName, xml);
      continue;
    }

    if (
      /^xl\/worksheets\/_rels\/[^/]+\.rels$/i.test(normName) ||
      /^xl\/_rels\/workbook\.xml\.rels$/i.test(normName)
    ) {
      const relsXml = await entry.async('string');
      zip.file(rawName, stripRelationships(relsXml, relPattern));
      continue;
    }

    if (/^\[Content_Types\]\.xml$/i.test(normName)) {
      const ctXml = await entry.async('string');
      zip.file(rawName, stripContentTypeOverrides(ctXml, contentTypePartPattern));
    }
  }

  const sanitizedUint8 = await zip.generateAsync({ type: 'uint8array' });
  return toArrayBuffer(sanitizedUint8);
}

/**
 * Safely loads an `.xlsx` buffer into an `ExcelJS.Workbook`.
 * 1. Fast path: loads directly via `workbook.xlsx.load`.
 * 2. Fallback 1 (`visual`): strips drawing/chart/media/OLE references (fixes ExcelJS
 *    `Cannot read properties of undefined (reading 'anchors')` while preserving cell comments).
 * 3. Fallback 2 (`aggressive`): strips VML/comments/tables/pivots/conditionalFormatting
 *    while preserving all sheet cells, values, formulas, dates, and merged cells.
 */
export async function loadExcelWorkbookSafe(
  buffer: ArrayBuffer | Uint8Array
): Promise<ExcelJS.Workbook> {
  const rawBuffer = toArrayBuffer(buffer);

  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(rawBuffer);
    return wb;
  } catch (primaryErr) {
    try {
      const visualClean = await sanitizeXlsxBuffer(rawBuffer, 'visual');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(visualClean);
      return wb;
    } catch {
      try {
        const aggressiveClean = await sanitizeXlsxBuffer(rawBuffer, 'aggressive');
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(aggressiveClean);
        return wb;
      } catch {
        throw primaryErr;
      }
    }
  }
}
