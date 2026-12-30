import { strFromU8, unzipSync } from 'fflate';
import type { ISODate } from '../domain/dates';

/**
 * Trình đọc .xlsx tối giản. Tự viết thay vì dùng thư viện có sẵn vì cần cả màu nền
 * (dòng tô xám = học viên đã nghỉ) và công thức (hệ số ngày công "(31-16)/31").
 */
export interface Cell {
  value: string | number | boolean | null;
  /** null = không có công thức; '' = công thức dùng chung với ô khác nên không ghi lại nội dung. */
  formula: string | null;
  isDate: boolean;
  /** Màu nền 'RRGGBB', null nếu không tô. */
  fill: string | null;
}

export interface Sheet {
  name: string;
  /** Truy cập theo [dòng][cột], đếm từ 0. Ô trống là undefined. */
  rows: (Cell | undefined)[][];
}

interface CellStyle {
  isDate: boolean;
  fill: string | null;
}

export class ExcelFormatError extends Error {}

const BUILT_IN_DATE_FORMATS = new Set([14, 15, 16, 17, 22]);

function elements(parent: Element | Document, name: string): Element[] {
  return Array.from(parent.getElementsByTagName(name));
}

function childText(parent: Element, name: string): string | null {
  return elements(parent, name)[0]?.textContent ?? null;
}

export function columnIndex(reference: string): number {
  let index = 0;
  for (const char of reference.replace(/\d+$/, '')) index = index * 26 + char.charCodeAt(0) - 64;
  return index - 1;
}

export function serialToISO(serial: number): ISODate {
  return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function parseStyles(doc: Document | null): CellStyle[] {
  if (!doc) return [];
  const customDates = new Set(
    elements(doc, 'numFmt')
      .filter((node) =>
        /[dy]/i.test((node.getAttribute('formatCode') ?? '').replace(/\[[^\]]*\]|"[^"]*"/g, '')),
      )
      .map((node) => Number(node.getAttribute('numFmtId'))),
  );
  const fills = elements(doc, 'fill').map((fill) => {
    const pattern = elements(fill, 'patternFill')[0];
    if (pattern?.getAttribute('patternType') !== 'solid') return null;
    return elements(pattern, 'fgColor')[0]?.getAttribute('rgb')?.slice(-6).toUpperCase() ?? null;
  });
  const cellFormats = elements(doc, 'cellXfs')[0];
  if (!cellFormats) return [];
  return elements(cellFormats, 'xf').map((format) => {
    const numberFormat = Number(format.getAttribute('numFmtId') ?? 0);
    return {
      isDate: BUILT_IN_DATE_FORMATS.has(numberFormat) || customDates.has(numberFormat),
      fill: fills[Number(format.getAttribute('fillId') ?? 0)] ?? null,
    };
  });
}

function parseCell(node: Element, sharedStrings: string[], styles: CellStyle[]): Cell | undefined {
  const style = styles[Number(node.getAttribute('s') ?? -1)];
  const type = node.getAttribute('t');
  const raw = childText(node, 'v');
  const formula = childText(node, 'f');

  let value: Cell['value'] = null;
  if (type === 's') value = sharedStrings[Number(raw)] ?? null;
  else if (type === 'inlineStr') value = childText(node, 't');
  else if (type === 'str') value = raw;
  else if (type === 'b') value = raw === '1';
  else if (type !== 'e' && raw) value = Number(raw);

  if (typeof value === 'string') value = value.trim() || null;
  const fill = style?.fill ?? null;
  if (value === null && formula === null && !fill) return undefined;
  return { value, formula, isDate: (style?.isDate ?? false) && typeof value === 'number', fill };
}

function parseSheet(
  doc: Document,
  name: string,
  sharedStrings: string[],
  styles: CellStyle[],
): Sheet {
  const rows: Sheet['rows'] = [];
  for (const rowNode of elements(doc, 'row')) {
    const cells: (Cell | undefined)[] = [];
    let nextColumn = 0;
    for (const cellNode of elements(rowNode, 'c')) {
      const reference = cellNode.getAttribute('r');
      const column = reference ? columnIndex(reference) : nextColumn;
      cells[column] = parseCell(cellNode, sharedStrings, styles);
      nextColumn = column + 1;
    }
    rows[Number(rowNode.getAttribute('r') ?? rows.length + 1) - 1] = cells;
  }
  return { name, rows: Array.from(rows, (row) => row ?? []) };
}

export function readXlsx(data: Uint8Array): Sheet[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(data, { filter: (file) => /\.(xml|rels)$/.test(file.name) });
  } catch {
    throw new ExcelFormatError('File này không phải Excel dạng .xlsx.');
  }
  const parser = new DOMParser();
  const open = (path: string): Document | null => {
    const file = files[path];
    return file ? parser.parseFromString(strFromU8(file), 'application/xml') : null;
  };

  const workbook = open('xl/workbook.xml');
  const relations = open('xl/_rels/workbook.xml.rels');
  if (!workbook || !relations) throw new ExcelFormatError('File này không phải Excel dạng .xlsx.');

  const targets = new Map(
    elements(relations, 'Relationship').map((node) => [
      node.getAttribute('Id'),
      (node.getAttribute('Target') ?? '').replace(/^\/?(xl\/)?/, 'xl/'),
    ]),
  );
  const sharedDoc = open('xl/sharedStrings.xml');
  const sharedStrings = sharedDoc
    ? elements(sharedDoc, 'si').map((node) =>
        elements(node, 't')
          .map((text) => text.textContent ?? '')
          .join(''),
      )
    : [];
  const styles = parseStyles(open('xl/styles.xml'));

  return elements(workbook, 'sheet').flatMap((node) => {
    const doc = open(targets.get(node.getAttribute('r:id')) ?? '');
    return doc ? [parseSheet(doc, node.getAttribute('name') ?? '', sharedStrings, styles)] : [];
  });
}
