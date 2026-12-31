import writeExcelFile from 'write-excel-file/universal';
import type { Column, Table } from '../reports/tables';

const HEADER_FILL = '#FFE08A';
/** Cùng màu xám mà file gốc dùng cho người đã nghỉ, để nhập lại vẫn hiểu. */
const MUTED_FILL = '#999999';

function toCell(value: string | number | null, { format }: Column) {
  if (value === null) return null;
  if (typeof value === 'number')
    return {
      value,
      type: Number,
      ...(format === 'money' && { format: '#,##0' }),
      ...(format === 'percent' && { format: '0%' }),
    };
  if (format === 'date')
    return { value: new Date(`${value}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' };
  if (format === 'long') return { value, type: String, wrap: true, alignVertical: 'top' as const };
  return { value, type: String };
}

function toSheet({ name, columns, rows }: Table) {
  return {
    sheet: name,
    stickyRowsCount: 1,
    columns: columns.map(({ width }) => ({ width })),
    data: [
      columns.map(({ title }) => ({
        value: title,
        fontWeight: 'bold' as const,
        backgroundColor: HEADER_FILL,
      })),
      ...rows.map(({ cells, isMuted }) =>
        columns.map((column, index) => {
          const cell = toCell(cells[index] ?? null, column);
          return cell && isMuted ? { ...cell, backgroundColor: MUTED_FILL } : cell;
        }),
      ),
    ],
  };
}

export async function exportWorkbook(tables: readonly Table[]): Promise<Blob> {
  return writeExcelFile(tables.map(toSheet)).toBlob();
}
