import {
  assignSettlement,
  emptyPayroll,
  firstOpenMonth,
  isMonthLocked,
  payrollId,
} from '../domain/commission';
import { formatMonth, monthOf, type ISODate, type MonthKey } from '../domain/dates';
import { withExtension, withoutExtension } from '../domain/extension';
import { DEFAULT_SETTINGS, FIRST_COACH, FIRST_COACH_ID, SETTINGS_ID } from '../domain/defaults';
import {
  attendanceId,
  TABLE_NAMES,
  type Adjustment,
  type Coach,
  type Draft,
  type Lesson,
  type Package,
  type Payroll,
  type RecordTypes,
  type Revenue,
  type Settings,
  type TableName,
} from '../domain/schema';
import type { TrainingData } from '../excel/parseTraining';
import type { ImportData } from '../excel/parseWorkbook';
import { LOWEST_TIMESTAMP, type AppDatabase } from './db';

export function newId(): string {
  return crypto.randomUUID();
}

/** Luôn lớn hơn lần sửa trước, kể cả khi đồng hồ máy khác chạy nhanh hơn máy này. */
function nextTimestamp(previous: { updatedAt: number } | undefined): number {
  return Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1);
}

/**
 * Mỗi HLV có sổ riêng trên máy chủ, nên chuyển một khoản thu sang HLV khác là tạo bản mới
 * trong sổ kia. Phần gốc của mã được giữ để nhập lại file Excel không sinh bản trùng.
 */
function revenueRoot(id: string): string {
  return id.split('~')[0] ?? id;
}
function revenueIdFor(id: string, coachId: string): string {
  return `${revenueRoot(id)}~${coachId}`;
}

/** HLV đã xác nhận nhận tiền tháng này, nên mọi số liệu của tháng đứng yên. */
export class LockedMonthError extends Error {
  constructor(month: MonthKey) {
    super(`${formatMonth(month)} đã nhận tiền nên không sửa được. Quản trị cần mở lại tháng.`);
  }
}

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

  /** HLV đầu tiên chỉ là tên mặc định cho tới khi có thay đổi; ghi lại trước khi thêm người khác. */
  async saveCoach(draft: Draft<Coach>): Promise<void> {
    await this.db.transaction('rw', this.db.coaches, async () => {
      if (draft.id !== FIRST_COACH_ID && (await this.db.coaches.count()) === 0)
        await this.db.coaches.put({
          ...FIRST_COACH,
          updatedAt: LOWEST_TIMESTAMP,
          deleted: 0,
          dirty: 1,
        });
      await this.save('coaches', draft);
    });
  }

  private livePayrolls(): Promise<Payroll[]> {
    return this.db.payrolls.filter((row) => !row.deleted).toArray();
  }

  private async assertOpen(rows: readonly { month: MonthKey; coachId: string }[]): Promise<void> {
    const locks = await this.livePayrolls();
    for (const { month, coachId } of rows)
      if (isMonthLocked(locks, month, coachId)) throw new LockedMonthError(month);
  }

  /** Lưu một khoản thu. Đổi HLV thì khoản cũ bị xoá khỏi sổ của người trước. */
  async saveRevenue(draft: Draft<Revenue>): Promise<void> {
    const { revenues, payrolls } = this.db;
    await this.db.transaction('rw', revenues, payrolls, async () => {
      const previous = await revenues.get(draft.id);
      await this.assertOpen(previous && !previous.deleted ? [previous, draft] : [draft]);
      const isMoved = previous && !previous.deleted && previous.coachId !== draft.coachId;
      if (isMoved) await this.remove('revenues', [draft.id]);
      const id = isMoved ? revenueIdFor(draft.id, draft.coachId) : draft.id;
      const keepsOrder =
        previous && previous.month === draft.month && previous.coachId === draft.coachId;
      await this.save('revenues', {
        ...draft,
        id,
        order: keepsOrder
          ? previous.order
          : await this.nextRevenueOrder(draft.month, draft.coachId),
      });
    });
  }

  async removeRevenue(id: string): Promise<void> {
    const { revenues, payrolls } = this.db;
    await this.db.transaction('rw', revenues, payrolls, async () => {
      const row = await revenues.get(id);
      if (row) await this.assertOpen([row]);
      await this.remove('revenues', [id]);
    });
  }

  private async nextRevenueOrder(month: MonthKey, coachId: string): Promise<number> {
    const rows = await this.db.revenues
      .filter((row) => row.month === month && row.coachId === coachId)
      .toArray();
    return rows.reduce((max, row) => Math.max(max, row.order + 1), 0);
  }

  /**
   * Lưu một lần đóng tiền cùng khoản thu tương ứng. `commission` = null là không tính vào hoa
   * hồng, bỏ trống là không đụng tới sổ hoa hồng. Khoản thu nằm trong tháng đã khoá thì đứng
   * yên; khoản mới rơi vào tháng đã khoá được dồn sang tháng kế tiếp.
   */
  async savePackage(
    draft: Draft<Package>,
    payer: string,
    commission?: { coachId: string; rate: number } | null,
  ): Promise<void> {
    const { packages, revenues, payrolls } = this.db;
    await this.db.transaction('rw', packages, revenues, payrolls, async () => {
      await this.save('packages', draft);
      if (commission === undefined) return;
      const locks = await this.livePayrolls();
      const linked = await revenues
        .where('packageId')
        .equals(draft.id)
        .filter((row) => !row.deleted)
        .first();
      if (linked && isMonthLocked(locks, linked.month, linked.coachId)) return;
      if (!commission || !draft.amount || !draft.paidOn) {
        if (linked) await this.remove('revenues', [linked.id]);
        return;
      }
      await this.saveRevenue({
        id: linked?.id ?? newId(),
        coachId: commission.coachId,
        month: firstOpenMonth(locks, monthOf(draft.paidOn), commission.coachId),
        payer: linked?.payer ?? payer,
        memberId: draft.memberId,
        packageId: draft.id,
        amount: draft.amount,
        rate: commission.rate,
        note: linked?.note ?? '',
        order: 0,
      });
    });
  }

  /** Xoá lần đóng tiền và khoản thu đi kèm, trừ khoản thu của tháng đã khoá. */
  async removePackage(id: string): Promise<void> {
    const { packages, revenues, payrolls } = this.db;
    await this.db.transaction('rw', packages, revenues, payrolls, async () => {
      const locks = await this.livePayrolls();
      const linked = await revenues.where('packageId').equals(id).toArray();
      await this.remove('packages', [id]);
      await this.remove(
        'revenues',
        linked.filter((row) => !isMonthLocked(locks, row.month, row.coachId)).map((row) => row.id),
      );
    });
  }

  /** Cộng ngày kết thúc cho nhiều gói trong cùng một lượt. */
  async extendPackages(
    ids: readonly string[],
    extension: { on: ISODate; days: number; reason: string },
  ): Promise<void> {
    const batch = { ...extension, id: newId() };
    await this.db.transaction('rw', this.db.packages, async () => {
      for (const item of await this.db.packages.bulkGet([...ids]))
        if (item && !item.deleted) await this.save('packages', withExtension(item, batch));
    });
  }

  async undoExtension(batchId: string): Promise<void> {
    await this.db.transaction('rw', this.db.packages, async () => {
      const extended = await this.db.packages
        .filter((item) => !item.deleted && item.extensions.some(({ id }) => id === batchId))
        .toArray();
      for (const item of extended) await this.save('packages', withoutExtension(item, batchId));
    });
  }

  /** Khoản chờ duyệt không làm đổi số tiền nên không bị khoá theo tháng. */
  private async assertUncounted(items: readonly (Draft<Adjustment> | undefined)[]): Promise<void> {
    await this.assertOpen(items.filter((item) => item?.status === 'approved') as Adjustment[]);
  }

  async saveAdjustment(draft: Draft<Adjustment>): Promise<void> {
    const { adjustments, payrolls } = this.db;
    await this.db.transaction('rw', adjustments, payrolls, async () => {
      await this.assertUncounted([await adjustments.get(draft.id), draft]);
      await this.save('adjustments', draft);
    });
  }

  async removeAdjustment(id: string): Promise<void> {
    const { adjustments, payrolls } = this.db;
    await this.db.transaction('rw', adjustments, payrolls, async () => {
      await this.assertUncounted([await adjustments.get(id)]);
      await this.remove('adjustments', [id]);
    });
  }

  /** Duyệt hoặc từ chối. Duyệt muộn, khi tháng đã khoá, thì khoản đó tính vào tháng kế tiếp. */
  async decideAdjustment(
    id: string,
    status: 'approved' | 'rejected',
    today: ISODate,
  ): Promise<void> {
    const { adjustments, payrolls } = this.db;
    await this.db.transaction('rw', adjustments, payrolls, async () => {
      const item = await adjustments.get(id);
      if (!item || item.deleted || item.status !== 'pending') return;
      const month =
        status === 'approved'
          ? firstOpenMonth(await this.livePayrolls(), item.month, item.coachId)
          : item.month;
      await this.save('adjustments', { ...item, month, status, decidedOn: today });
    });
  }

  /** HLV xác nhận đã nhận tiền. Từ đây số liệu của tháng bị khoá. */
  async confirmPaid(
    month: MonthKey,
    coachId: string,
    amount: number,
    today: ISODate,
  ): Promise<void> {
    await this.changePayroll(month, coachId, {
      paid: true,
      paidOn: today,
      paidAmount: Math.round(amount),
    });
  }

  /** Quản trị mở lại tháng đã chốt để sửa. */
  async reopenMonth(month: MonthKey, coachId: string): Promise<void> {
    await this.changePayroll(month, coachId, { paid: false, paidOn: null, paidAmount: null });
  }

  async setWorkedDays(
    month: MonthKey,
    coachId: string,
    days: Pick<Payroll, 'workedDays' | 'totalDays'>,
  ): Promise<void> {
    await this.db.transaction('rw', this.db.payrolls, async () => {
      await this.assertOpen([{ month, coachId }]);
      await this.changePayroll(month, coachId, days);
    });
  }

  private async changePayroll(
    month: MonthKey,
    coachId: string,
    patch: Partial<Draft<Payroll>>,
  ): Promise<void> {
    await this.db.transaction('rw', this.db.payrolls, async () => {
      const current = await this.db.payrolls.get(payrollId(month, coachId));
      const base = current && !current.deleted ? current : emptyPayroll(month, coachId);
      await this.save('payrolls', { ...base, ...patch });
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

  async setAttendance(date: ISODate, memberId: string, present: boolean): Promise<void> {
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
        updatedAt: previous ? nextTimestamp(previous) : LOWEST_TIMESTAMP,
        deleted: 0,
        dirty: 1,
      } as RecordTypes[K]);
    });
    await records.bulkPut(fresh);
  }

  /** Nhập sổ khách hàng. Phần hoa hồng trong file thuộc về HLV được chọn. */
  async importData(data: ImportData, coachId: string = FIRST_COACH_ID): Promise<ImportResult> {
    const result: ImportResult = { added: 0, skipped: 0 };
    await this.db.transaction('rw', TABLE_NAMES, async () => {
      await this.addMissing('members', data.members, result);
      await this.addMissing('packages', data.packages, result);

      const locks = await this.livePayrolls();
      const live = await this.db.revenues.filter((row) => !row.deleted).toArray();
      const known = new Set(live.map((row) => revenueRoot(row.id)));
      const revenues = data.revenues.filter(
        (row) => !known.has(row.id) && !isMonthLocked(locks, row.month, coachId),
      );
      result.skipped += data.revenues.length - revenues.length;
      await this.addMissing(
        'revenues',
        revenues.map((row) => ({
          ...row,
          coachId,
          id: coachId === FIRST_COACH_ID ? row.id : revenueIdFor(row.id, coachId),
        })),
        result,
      );

      // Tháng đã chốt trong ứng dụng thì giữ nguyên, kể cả các khoản cộng/trừ đã bỏ đi.
      const settled = new Set(locks.map((row) => row.id));
      const settlements = data.settlements
        .filter((item) => !settled.has(payrollId(item.month, coachId)))
        .map((item) => assignSettlement(item, coachId));
      result.skipped += data.settlements.length - settlements.length;
      await this.addMissing(
        'adjustments',
        settlements.flatMap((item) => item.adjustments),
        result,
      );
      await this.addMissing(
        'payrolls',
        settlements.map((item) => item.payroll),
        result,
      );

      if (data.shifts.length > 0 && !(await this.db.settings.get(SETTINGS_ID)))
        await this.db.settings.put({
          ...DEFAULT_SETTINGS,
          shifts: data.shifts,
          updatedAt: LOWEST_TIMESTAMP,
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
