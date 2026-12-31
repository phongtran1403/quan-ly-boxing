import { z } from 'zod';
import { recordSchemas, TABLE_NAMES, type AnyRecord } from '../domain/schema';
import type { AppDatabase } from './db';

const FORMAT = 'so-boxing-backup';
const VERSION = 1;

const backupSchema = z.object({
  format: z.literal(FORMAT),
  version: z.literal(VERSION),
  createdAt: z.string(),
  tables: z.object({
    members: z.array(recordSchemas.members),
    packages: z.array(recordSchemas.packages),
    revenues: z.array(recordSchemas.revenues),
    payrolls: z.array(recordSchemas.payrolls),
    attendance: z.array(recordSchemas.attendance),
    settings: z.array(recordSchemas.settings),
    // Bản sao lưu tạo trước khi có phần giáo án không có hai bảng này.
    lessons: z.array(recordSchemas.lessons).optional(),
    exercises: z.array(recordSchemas.exercises).optional(),
  }),
});
export type Backup = z.infer<typeof backupSchema>;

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

export function parseBackup(text: string): Backup {
  try {
    return backupSchema.parse(JSON.parse(text));
  } catch {
    throw new BackupFormatError('File này không phải bản sao lưu của Sổ Boxing, hoặc đã bị hỏng.');
  }
}

/**
 * Đưa dữ liệu về đúng như bản sao lưu: ghi đè bản ghi có trong file, xoá bản ghi không có.
 * Bảng không có trong file thì giữ nguyên.
 */
export async function restoreBackup(db: AppDatabase, backup: Backup): Promise<void> {
  await db.transaction('rw', TABLE_NAMES, async () => {
    for (const name of TABLE_NAMES) {
      const restored: AnyRecord[] | undefined = backup.tables[name];
      if (!restored) continue;
      const table = db.anyRecords(name);
      const current = new Map((await table.toArray()).map((record) => [record.id, record]));
      const stamp = (id: string) => Math.max(Date.now(), (current.get(id)?.updatedAt ?? 0) + 1);
      const kept = new Set(restored.map((record) => record.id));
      await table.bulkPut(
        restored.map((record) => ({
          ...record,
          updatedAt: stamp(record.id),
          deleted: 0 as const,
          dirty: 1 as const,
        })),
      );
      await table.bulkPut(
        [...current.values()]
          .filter((record) => !kept.has(record.id) && !record.deleted)
          .map((record) => ({
            ...record,
            updatedAt: stamp(record.id),
            deleted: 1 as const,
            dirty: 1 as const,
          })),
      );
    }
  });
}
