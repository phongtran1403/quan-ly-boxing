import { z } from 'zod';
import { assignSettlement } from '../domain/commission';
import { FIRST_COACH_ID } from '../domain/defaults';
import { recordSchemas, TABLE_NAMES, type AnyRecord, type TableName } from '../domain/schema';
import type { AppDatabase } from './db';

const flag = z.union([z.literal(0), z.literal(1)]);

/** Chốt tháng của bản 1.x: chỉ có một HLV, `id` là tháng, khoản cộng/trừ nằm ngay bên trong. */
const legacyPayrollSchema = z.object({
  id: z.string(),
  updatedAt: z.number(),
  deleted: flag,
  dirty: flag,
  workedDays: z.number().nullable(),
  totalDays: z.number().nullable(),
  adjustments: z.array(z.object({ label: z.string(), amount: z.number() })),
  paid: z.boolean(),
});

export interface UpgradedRecord {
  table: TableName;
  record: AnyRecord;
}

/** Đổi một bản ghi thô của bất kỳ phiên bản nào sang dạng hiện tại. Bản ghi hỏng trả về rỗng. */
export function upgradeRecord(table: string, raw: Record<string, unknown>): UpgradedRecord[] {
  if (table === 'payrolls' && !('coachId' in raw)) {
    const old = legacyPayrollSchema.safeParse(raw);
    if (!old.success) return [];
    const { updatedAt, deleted, dirty, id: month, ...settlement } = old.data;
    const { payroll, adjustments } = assignSettlement({ month, ...settlement }, FIRST_COACH_ID);
    const stamp = { updatedAt, deleted, dirty };
    return [
      { table: 'payrolls', record: { ...payroll, ...stamp } },
      ...adjustments.map((item): UpgradedRecord => ({
        table: 'adjustments',
        record: { ...item, ...stamp },
      })),
    ];
  }
  if (!Object.hasOwn(recordSchemas, table)) return [];
  const name = table as TableName;
  const parsed = recordSchemas[name].safeParse(
    name === 'revenues' ? { coachId: FIRST_COACH_ID, ...raw } : raw,
  );
  return parsed.success ? [{ table: name, record: parsed.data }] : [];
}

/**
 * Bản 1.x để dữ liệu ở nhánh riêng của tài khoản trên máy chủ. Gộp một lần vào kho trong máy;
 * lần sửa sau cùng thắng nên gộp muộn hay gộp trên nhiều máy đều cho cùng kết quả.
 */
export async function mergeLegacyRecords(
  db: AppDatabase,
  read: () => Promise<{ table: string; data: Record<string, unknown> }[]>,
): Promise<void> {
  if (await db.readMeta('legacyMerged')) return;
  const upgraded = (await read()).flatMap(({ table, data }) =>
    upgradeRecord(table, { ...data, dirty: 1 }),
  );
  await db.transaction('rw', [...TABLE_NAMES, 'meta'], async () => {
    for (const { table, record } of upgraded) {
      const local = await db.anyRecords(table).get(record.id);
      if (!local || record.updatedAt > local.updatedAt) await db.anyRecords(table).put(record);
    }
    await db.writeMeta('legacyMerged', true);
  });
}
