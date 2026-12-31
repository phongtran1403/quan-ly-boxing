import type { Cell } from './readXlsx';

export type Row = readonly (Cell | undefined)[];

/** Mã ổn định theo nội dung: nhập lại cùng một file, hoặc nhập trên hai máy, không sinh bản trùng. */
export function stableId(prefix: string, ...parts: (string | number | null)[]): string {
  const text = parts.join('|');
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${prefix}-${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}`;
}

export function text(cell: Cell | undefined): string {
  return cell?.value == null ? '' : String(cell.value).trim();
}

export function number(cell: Cell | undefined): number | null {
  return typeof cell?.value === 'number' ? cell.value : null;
}
