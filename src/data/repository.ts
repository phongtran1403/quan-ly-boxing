import { monthOf } from '../domain/dates';
import {
  attendanceId,
  DEFAULT_SETTINGS,
  SETTINGS_ID,
  TABLE_NAMES,
  type Draft,
  type Lesson,
  type Package,
  type RecordTypes,
  type Settings,
  type TableName,
} from '../domain/schema';
import type { TrainingData } from '../excel/parseTraining';
import type { ImportData } from '../excel/parseWorkbook';
import type { AppDatabase } from './db';

export function newId(): string {
  return crypto.randomUUID();
}

/** Luôn lớn hơn lần sửa trước, kể cả khi đồng hồ máy khác chạy nhanh hơn máy này. */
function nextTimestamp(previous: { updatedAt: number } | undefined): number {
  return Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1);
}

/**
 * Dữ liệu nhập từ Excel mang mốc thời gian nhỏ nhất, nên không bao giờ đè lên
 * chỉnh sửa thật đã làm trên máy khác khi hai máy cùng nhập một file rồi đồng bộ.
 */
const IMPORT_TIMESTAMP = 1;

export interface ImportResult {
  added: number;
  skipped: number;
}

export class Repository {
  constructor(private readonly db: AppDatabase) {}

  async save<K extends TableName>(table: K, draft: Draft<RecordTypes[K]>): Promise<void> {
    const records = this.db.records(table);
    await this.db.transaction('rw', records, async () => {
      const previous = await records.get(draft.id);
      await records.put({
        ...draft,
        updatedAt: nextTimestamp(previous),
        deleted: 0,
        dirty: 1,
      } as RecordTypes[K]);
    });
  }

  /** Xoá mềm: giữ dấu vết để các máy khác cũng xoá theo khi đồng bộ. */
  async remove(table: TableName, ids: readonly string[]): Promise<void> {
    const records = this.db.anyRecords(table);
    await this.db.transaction('rw', records, async () => {
      for (const record of await records.bulkGet([...ids])) {
        if (record && !record.deleted)
          await records.put({ ...record, updatedAt: nextTimestamp(record), deleted: 1, dirty: 1 });
      }
    });
  }

  /**
   * Lưu một lần đóng tiền cùng dòng doanh thu tương ứng của tháng.
   * `rate` = null nghĩa là không tính vào doanh thu.
   */
  async savePackage(draft: Draft<Package>, payer: string, rate: number | null): Promise<void> {
    const { packages, revenues } = this.db;
    await this.db.transaction('rw', packages, revenues, async () => {
      await this.save('packages', draft);
      const linked = await revenues
        .where('packageId')
        .equals(draft.id)
        .filter((row) => !row.deleted)
        .first();
      if (rate === null || !draft.amount || !draft.paidOn) {
        if (linked) await this.remove('revenues', [linked.id]);
        return;
      }
      const month = monthOf(draft.paidOn);
      await this.save('revenues', {
        id: linked?.id ?? newId(),
        month,
        payer: linked?.payer ?? payer,
        memberId: draft.memberId,
        packageId: draft.id,
        amount: draft.amount,
        rate,
        note: linked?.note ?? '',
        order: linked?.month === month ? linked.order : await this.nextRevenueOrder(month),
      });
    });
  }

  async nextRevenueOrder(month: string): Promise<number> {
    const rows = await this.db.revenues.filter((row) => row.month === month).toArray();
    return rows.reduce((max, row) => Math.max(max, row.order + 1), 0);
  }

  async removePackage(id: string): Promise<void> {
    const { packages, revenues } = this.db;
    await this.db.transaction('rw', packages, revenues, async () => {
      const linked = await revenues.where('packageId').equals(id).primaryKeys();
      await this.remove('packages', [id]);
      await this.remove('revenues', linked);
    });
  }

  /** Xoá học viên, gói tập và điểm danh. Doanh thu giữ nguyên để hoa hồng các tháng không đổi. */
  async removeMember(id: string): Promise<void> {
    const { members, packages, attendance } = this.db;
    await this.db.transaction('rw', members, packages, attendance, async () => {
      await this.remove('members', [id]);
      await this.remove('packages', await packages.where('memberId').equals(id).primaryKeys());
      await this.remove('attendance', await attendance.where('memberId').equals(id).primaryKeys());
    });
  }

  async setAttendance(date: string, memberId: string, present: boolean): Promise<void> {
    const id = attendanceId(date, memberId);
    if (present) await this.save('attendance', { id, date, memberId });
    else await this.remove('attendance', [id]);
  }

  async updateSettings(patch: Partial<Draft<Settings>>): Promise<void> {
    await this.db.transaction('rw', this.db.settings, async () => {
      const current = await this.db.settings.get(SETTINGS_ID);
      await this.save('settings', {
        ...DEFAULT_SETTINGS,
        ...current,
        ...patch,
        id: SETTINGS_ID,
      });
    });
  }

  /** Chỉ thêm bản ghi chưa có; những gì đã sửa trong ứng dụng được giữ nguyên. */
  private async addMissing<K extends TableName>(
    table: K,
    drafts: readonly Draft<RecordTypes[K]>[],
    result: ImportResult,
  ): Promise<void> {
    const records = this.db.records(table);
    const existing = await records.bulkGet(drafts.map((draft) => draft.id));
    const fresh: RecordTypes[K][] = [];
    drafts.forEach((draft, index) => {
      const previous = existing[index];
      if (previous && !previous.deleted) {
        result.skipped += 1;
        return;
      }
      result.added += 1;
      fresh.push({
        ...draft,
        updatedAt: previous ? nextTimestamp(previous) : IMPORT_TIMESTAMP,
        deleted: 0,
        dirty: 1,
      } as RecordTypes[K]);
    });
    await records.bulkPut(fresh);
  }

  async importData(data: ImportData): Promise<ImportResult> {
    const result: ImportResult = { added: 0, skipped: 0 };
    await this.db.transaction('rw', TABLE_NAMES, async () => {
      await this.addMissing('members', data.members, result);
      await this.addMissing('packages', data.packages, result);
      await this.addMissing('revenues', data.revenues, result);
      await this.addMissing('payrolls', data.payrolls, result);
      if (data.shifts.length > 0 && !(await this.db.settings.get(SETTINGS_ID)))
        await this.db.settings.put({
          ...DEFAULT_SETTINGS,
          shifts: data.shifts,
          updatedAt: IMPORT_TIMESTAMP,
          deleted: 0,
          dirty: 1,
        });
    });
    return result;
  }

  async importTraining(data: TrainingData): Promise<ImportResult> {
    const result: ImportResult = { added: 0, skipped: 0 };
    await this.db.transaction('rw', this.db.lessons, this.db.exercises, async () => {
      await this.addMissing('lessons', data.lessons, result);
      await this.addMissing('exercises', data.exercises, result);
    });
    return result;
  }

  /** Lưu giáo án. Đổi tuần hoặc nội dung thì mã đổi theo, nên bản cũ được xoá đi. */
  async saveLesson(draft: Draft<Lesson>, previousId: string | null): Promise<void> {
    await this.db.transaction('rw', this.db.lessons, async () => {
      await this.save('lessons', draft);
      if (previousId && previousId !== draft.id) await this.remove('lessons', [previousId]);
    });
  }

  /** Xoá sạch dữ liệu trên máy này, kể cả vị trí đồng bộ. Không ảnh hưởng máy khác. */
  async wipeLocal(): Promise<void> {
    await this.db.transaction('rw', [...TABLE_NAMES, 'meta'], async () => {
      for (const name of TABLE_NAMES) await this.db.anyRecords(name).clear();
      await this.db.meta.clear();
    });
  }
}
