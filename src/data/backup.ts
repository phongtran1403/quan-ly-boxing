import { z } from 'zod';
import { TABLE_NAMES, type AnyRecord, type TableName } from '../domain/schema';
import type { AppDatabase } from './db';
import { upgradeRecord } from './legacy';

const FORMAT = 'so-boxing-backup';
/** 1 = bản 1.x, trước khi hoa hồng gắn với từng HLV. */
const VERSION = 2;

const backupSchema = z.object({
  format: z.literal(FORMAT),
  version: z.number().int().min(1).max(VERSION),
  createdAt: z.string(),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});

export interface Backup {
  createdAt: string;
  /** Bảng không có trong file thì để trống, khi khôi phục sẽ giữ nguyên bảng đó. */
  tables: Partial<Record<TableName, AnyRecord[]>>;
}

export class BackupFormatError extends Error {}

export async function createBackup(db: AppDatabase): Promise<string> {
  const tables: Record<string, AnyRecord[]> = {};
  for (const name of TABLE_NAMES)
    tables[name] = await db
      .anyRecords(name)
      .filter((record) => !record.deleted)
      .toArray();
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    createdAt: new Date().toISOString(),
    tables,
  });
}

/** Đọc bản sao lưu của mọi phiên bản. Khôi phục sẽ xoá dữ liệu hiện có, nên một dòng hỏng là từ chối cả file. */
export function parseBackup(text: string): Backup {
  try {
    const file = backupSchema.parse(JSON.parse(text));
    const tables: Backup['tables'] = {};
    // Bản 1.x ghi khoản cộng/trừ bên trong phần chốt tháng, kể cả khi không có khoản nào.
    if (file.version === 1) tables.adjustments = [];
    for (const [name, rows] of Object.entries(file.tables)) {
      tables[name as TableName] ??= [];
      for (const row of rows) {
        const upgraded = upgradeRecord(name, row);
        if (upgraded.length === 0) throw new Error(`Dòng hỏng trong bảng ${name}`);
        for (const { table, record } of upgraded) (tables[table] ??= []).push(record);
      }
    }
    if (!tables.members) throw new Error('Thiếu danh sách học viên');
    return { createdAt: file.createdAt, tables };
  } catch {
    throw new BackupFormatError('File này không phải bản sao lưu của Sổ Boxing, hoặc đã bị hỏng.');
  }
}

/** Nội dung bản ghi dưới dạng chữ, không phụ thuộc thứ tự khoá và các cột kỹ thuật. */
function contentOf(record: AnyRecord): string {
  const { updatedAt: _at, deleted: _deleted, dirty: _dirty, ...content } = record;
  return JSON.stringify(content, (_key, value: unknown) =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value,
  );
}

/**
 * Đưa dữ liệu về đúng như bản sao lưu: ghi đè bản ghi có trong file, xoá bản ghi không có.
 * Bảng không có trong file, và bản ghi vốn đã giống trong file, thì giữ nguyên.
 */
export async function restoreBackup(db: AppDatabase, backup: Backup): Promise<void> {
  await db.transaction('rw', TABLE_NAMES, async () => {
    for (const name of TABLE_NAMES) {
      const restored = backup.tables[name];
      if (!restored) continue;
      const table = db.anyRecords(name);
      const current = new Map((await table.toArray()).map((record) => [record.id, record]));
      const stamp = (id: string) => Math.max(Date.now(), (current.get(id)?.updatedAt ?? 0) + 1);
      const kept = new Set(restored.map((record) => record.id));
      const isUnchanged = (record: AnyRecord) => {
        const existing = current.get(record.id);
        return existing && !existing.deleted && contentOf(existing) === contentOf(record);
      };
      await table.bulkPut(
        restored
          .filter((record) => !isUnchanged(record))
          .map((record) => ({ ...record, updatedAt: stamp(record.id), deleted: 0, dirty: 1 })),
      );
      await table.bulkPut(
        [...current.values()]
          .filter((record) => !record.deleted && !kept.has(record.id))
          .map((record) => ({ ...record, updatedAt: stamp(record.id), deleted: 1, dirty: 1 })),
      );
    }
  });
}
