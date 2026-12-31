/// <reference types="google-apps-script" />
import { SHEET_PREFIX, type Column, type Table } from '../src/reports/tables';

type Spreadsheet = GoogleAppsScript.Spreadsheet.Spreadsheet;
type Sheet = GoogleAppsScript.Spreadsheet.Sheet;

const NUMBER_FORMATS: Record<Column['format'], string> = {
  text: '@',
  long: '@',
  number: '0.##',
  date: 'dd/mm/yyyy',
  money: '#,##0',
  percent: '0.#%',
};
const HEADER_COLOR = '#a3201d';
const HEADER_TEXT_COLOR = '#fdf5e6';
const MUTED_COLOR = '#d9d9d9';
const PIXELS_PER_CHARACTER = 7;
const DAY_MS = 86_400_000;

/** Ngày → số thứ tự ngày của bảng tính, để không lệch múi giờ. */
function dateSerial(date: string): number {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return (Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / DAY_MS;
}

export function toCellValue(value: string | number | null, { format }: Column): string | number {
  if (value === null) return '';
  if (typeof value === 'number') return value;
  if (format === 'date') return dateSerial(value);
  // Chữ mở đầu bằng các dấu này sẽ bị hiểu là công thức; dấu nháy đơn ở đầu không hiện ra.
  return /^[=+'-]/.test(value) ? `'${value}` : value;
}

/** Chỉ mở tab mang tiền tố riêng; những tab có sẵn trong file không bao giờ bị đụng tới. */
function openSheet(spreadsheet: Spreadsheet, name: string): Sheet {
  const title = SHEET_PREFIX + name;
  const existing = spreadsheet.getSheetByName(title);
  if (existing) return existing;
  const sheet = spreadsheet.insertSheet(title, spreadsheet.getNumSheets());
  sheet.setTabColor(HEADER_COLOR);
  sheet.setFrozenRows(1);
  sheet.protect().setWarningOnly(true).setDescription('Sổ Boxing ghi lại tab này mỗi đêm');
  return sheet;
}

/** Ghi lại toàn bộ một tab. */
export function writeTable(spreadsheet: Spreadsheet, table: Table, note: string): void {
  const { name, columns, rows } = table;
  const sheet = openSheet(spreadsheet, name);
  const missingRows = rows.length + 1 - sheet.getMaxRows();
  if (missingRows > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missingRows);
  const missingColumns = columns.length - sheet.getMaxColumns();
  if (missingColumns > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), missingColumns);

  sheet.clear();
  sheet.clearNotes();
  columns.forEach(({ width }, index) =>
    sheet.setColumnWidth(index + 1, width * PIXELS_PER_CHARACTER),
  );
  sheet
    .getRange(1, 1, 1, columns.length)
    .setValues([columns.map(({ title }) => title)])
    .setFontWeight('bold')
    .setBackground(HEADER_COLOR)
    .setFontColor(HEADER_TEXT_COLOR);
  // Đặt ở ô cuối: mở tab là ô đầu được chọn sẵn, ghi chú ở đó sẽ che mất mấy dòng đầu.
  sheet.getRange(1, columns.length).setNote(note);
  if (rows.length === 0) return;

  // Định dạng phải đặt trước, nếu không số điện thoại sẽ mất số 0 ở đầu.
  columns.forEach(({ format }, index) => {
    const range = sheet.getRange(2, index + 1, rows.length, 1);
    range.setNumberFormat(NUMBER_FORMATS[format]);
    if (format === 'long') range.setWrap(true);
  });
  const body = sheet.getRange(2, 1, rows.length, columns.length);
  body
    .setVerticalAlignment('top')
    .setValues(
      rows.map(({ cells }) =>
        columns.map((column, index) => toCellValue(cells[index] ?? null, column)),
      ),
    );
  if (rows.some(({ isMuted }) => isMuted))
    body.setBackgrounds(
      rows.map(({ isMuted }) => columns.map(() => (isMuted ? MUTED_COLOR : null))),
    );
}
