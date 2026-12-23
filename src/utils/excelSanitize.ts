import type ExcelJS from 'exceljs';

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const BENIGN_DASH_ONLY_RE = /^-+$/;

/**
 * Neutralizes spreadsheet formula injection (CSV / Excel DDE / formula execution)
 * on untrusted free-text cells by prefixing a leading single quote (`'`) when a
 * string starts with `=`, `+`, `-`, `@`, tab, or carriage return.
 *
 * Benign single/multiple-dash placeholders (e.g. `-`, `--`) are left intact so
 * empty table placeholders keep their visual formatting.
 */
export function sanitizeExcelText(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (!text) return '';
  const trimmed = text.trim();
  if (BENIGN_DASH_ONLY_RE.test(trimmed)) return text;
  if (FORMULA_TRIGGER_RE.test(text) || FORMULA_TRIGGER_RE.test(trimmed)) {
    return `'${text}`;
  }
  return text;
}

/**
 * Walks every worksheet and cell in an ExcelJS workbook right before serialization
 * and neutralizes formula-injection triggers on plain string and rich-text cells.
 *
 * Intentional Excel formulas (`{ formula: '...' }`), numeric values, booleans,
 * and Date instances are NEVER altered.
 */
export function sanitizeWorkbookForExport(workbook: ExcelJS.Workbook): void {
  workbook.worksheets.forEach((worksheet) => {
    worksheet.eachRow({ includeEmpty: false }, (row) => {
      row.eachCell({ includeEmpty: false }, (cell) => {
        const val = cell.value;
        if (typeof val === 'string') {
          const safe = sanitizeExcelText(val);
          if (safe !== val) {
            cell.value = safe;
          }
          return;
        }
        if (
          val &&
          typeof val === 'object' &&
          'richText' in val &&
          Array.isArray((val as ExcelJS.CellRichTextValue).richText)
        ) {
          const runs = (val as ExcelJS.CellRichTextValue).richText;
          if (runs.length > 0 && typeof runs[0]?.text === 'string') {
            const firstText = runs[0].text;
            const safeFirst = sanitizeExcelText(firstText);
            if (safeFirst !== firstText) {
              cell.value = {
                richText: [{ ...runs[0], text: safeFirst }, ...runs.slice(1)],
              };
            }
          }
        }
      });
    });
  });
}
