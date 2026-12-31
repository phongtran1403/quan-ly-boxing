import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupFormatError, createBackup, parseBackup, restoreBackup } from '../../src/data/backup';
import { adoptAccount, LocalDataError } from '../../src/data/account';
import { AppDatabase } from '../../src/data/db';
import { mergeLegacyRecords } from '../../src/data/legacy';
import { LockedMonthError, Repository } from '../../src/data/repository';
import { DEFAULT_PERMISSIONS, OWNER_ACCESS, type Access } from '../../src/domain/access';
import { DEFAULT_SETTINGS, FIRST_COACH_ID, SETTINGS_ID } from '../../src/domain/defaults';
import type { Draft, Lesson, Member, Package } from '../../src/domain/schema';
import { adjustment, coach, member, pack, revenue } from '../builders';

let db: AppDatabase;
let repository: Repository;

beforeEach(() => {
  db = new AppDatabase(`test-${crypto.randomUUID()}`);
  repository = new Repository(db);
});
afterEach(() => db.delete());

const memberDraft = (patch: Partial<Member> = {}): Draft<Member> => member(patch);
const packDraft = (patch: Partial<Package> = {}): Draft<Package> => pack(patch);
const commission = { coachId: FIRST_COACH_ID, rate: 0.3 };
const live = <T extends { deleted: number }>(rows: T[]) => rows.filter((row) => !row.deleted);
const TODAY = '2026-12-30';
const EMPTY_FILE = {
  members: [],
  packages: [],
  revenues: [],
  settlements: [],
  shifts: [],
  warnings: [],
};

describe('đóng tiền và doanh thu', () => {
  it('tạo, cập nhật và xoá dòng doanh thu theo gói', async () => {
    await repository.savePackage(packDraft(), 'Em Thử', commission);
    const [created] = await db.revenues.toArray();
    expect(created).toMatchObject({
      month: '2026-12',
      amount: 1_200_000,
      rate: 0.3,
      packageId: 'p1',
    });

    await repository.savePackage(
      packDraft({ amount: 1_000_000, paidOn: '2027-01-02' }),
      'Em Thử',
      commission,
    );
    expect(await db.revenues.count()).toBe(1);
    expect(await db.revenues.get(created?.id ?? '')).toMatchObject({
      month: '2027-01',
      amount: 1_000_000,
    });

    await repository.removePackage('p1');
    expect((await db.revenues.toArray()).every((row) => row.deleted)).toBe(true);
  });

  it('không ghi doanh thu khi người dùng bỏ chọn', async () => {
    await repository.savePackage(packDraft(), 'Em Thử', commission);
    await repository.savePackage(packDraft(), 'Em Thử', null);
    expect(live(await db.revenues.toArray())).toHaveLength(0);
  });

  it('chuyển khoản thu sang HLV khác, nhập lại Excel cũng không sinh bản trùng', async () => {
    await repository.saveRevenue(revenue());
    await repository.saveRevenue(revenue({ coachId: 'hlv-2' }));
    const kept = live(await db.revenues.toArray());
    expect(kept.map((row) => [row.id, row.coachId])).toEqual([['r1~hlv-2', 'hlv-2']]);
    expect((await db.revenues.get('r1'))?.deleted).toBe(1);

    const { coachId: _coach, ...row } = revenue();
    const file = { ...EMPTY_FILE, revenues: [row] };
    expect(await repository.importData(file)).toEqual({ added: 0, skipped: 1 });
  });

  it('xoá học viên vẫn giữ doanh thu của các tháng', async () => {
    await repository.save('members', memberDraft());
    await repository.savePackage(packDraft(), 'Em Thử', commission);
    await repository.setAttendance('2026-12-02', 'm1', true);
    await repository.removeMember('m1');
    expect((await db.members.get('m1'))?.deleted).toBe(1);
    expect((await db.packages.get('p1'))?.deleted).toBe(1);
    expect((await db.attendance.toArray())[0]?.deleted).toBe(1);
    expect((await db.revenues.toArray())[0]?.deleted).toBe(0);
  });
});

describe('khoá tháng đã nhận tiền', () => {
  const month = '2026-12';

  it('không sửa được khoản thu, ngày công, khoản đã duyệt cho tới khi mở lại', async () => {
    await repository.saveRevenue(revenue());
    await repository.saveAdjustment(adjustment({ status: 'approved' }));
    await repository.confirmPaid(month, FIRST_COACH_ID, 560_000, TODAY);
    expect(await db.payrolls.toArray()).toMatchObject([
      { id: `${month}_${FIRST_COACH_ID}`, paid: true, paidOn: TODAY, paidAmount: 560_000 },
    ]);

    const attempts = [
      () => repository.saveRevenue(revenue({ amount: 1 })),
      () => repository.saveRevenue(revenue({ month: '2027-01' })),
      () => repository.saveRevenue(revenue({ id: 'r2' })),
      () => repository.removeRevenue('r1'),
      () => repository.saveAdjustment(adjustment({ status: 'pending' })),
      () => repository.removeAdjustment('a1'),
      () => repository.setWorkedDays(month, FIRST_COACH_ID, { workedDays: 1, totalDays: 31 }),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toThrow(LockedMonthError);
    expect(await db.revenues.get('r1')).toMatchObject({ amount: 1_200_000, deleted: 0 });

    await repository.reopenMonth(month, FIRST_COACH_ID);
    await repository.removeRevenue('r1');
    expect((await db.revenues.get('r1'))?.deleted).toBe(1);
  });

  it('duyệt muộn thì khoản đó tính vào tháng kế tiếp', async () => {
    await repository.saveAdjustment(adjustment());
    await repository.confirmPaid(month, FIRST_COACH_ID, 0, TODAY);
    await repository.decideAdjustment('a1', 'approved', '2027-01-03');
    expect(await db.adjustments.get('a1')).toMatchObject({
      month: '2027-01',
      status: 'approved',
      decidedOn: '2027-01-03',
    });
    // Đã quyết rồi thì bấm lần nữa không đổi được.
    await repository.decideAdjustment('a1', 'rejected', '2027-01-04');
    expect((await db.adjustments.get('a1'))?.status).toBe('approved');
  });

  it('sửa gói tập của tháng đã khoá không làm đổi hoa hồng', async () => {
    await repository.savePackage(packDraft(), 'Em Thử', commission);
    await repository.confirmPaid(month, FIRST_COACH_ID, 360_000, TODAY);
    await repository.savePackage(packDraft({ amount: 1 }), 'Em Thử', commission);
    await repository.savePackage(packDraft({ id: 'p2' }), 'Em Thử', commission);
    await repository.removePackage('p1');
    expect(
      live(await db.revenues.toArray())
        .map((row) => [row.packageId, row.month, row.amount])
        .sort(),
    ).toEqual([
      ['p1', '2026-12', 1_200_000],
      ['p2', '2027-01', 1_200_000],
    ]);
  });
});

describe('cộng ngày hàng loạt', () => {
  it('cộng cho người được chọn và hoàn tác cả lượt', async () => {
    await repository.save('packages', packDraft());
    await repository.save('packages', packDraft({ id: 'p2' }));
    await repository.extendPackages(['p1'], { on: TODAY, days: 4, reason: 'Nghỉ lễ' });
    const extended = await db.packages.get('p1');
    expect(extended?.endOn).toBe('2027-01-05');
    expect((await db.packages.get('p2'))?.endOn).toBe('2027-01-01');

    await repository.undoExtension(extended?.extensions[0]?.id ?? '');
    expect(await db.packages.get('p1')).toMatchObject({ endOn: '2027-01-01', extensions: [] });
  });
});

describe('huấn luyện viên', () => {
  it('thêm người thứ hai thì HLV chính cũng được ghi vào sổ', async () => {
    await repository.saveCoach(coach());
    expect((await db.coaches.toArray()).map((item) => item.id).sort()).toEqual([
      FIRST_COACH_ID,
      'hlv-2',
    ]);
  });
});

describe('điểm danh', () => {
  it('bấm lại nhiều lần chỉ có một lượt cho mỗi ngày', async () => {
    await repository.setAttendance('2026-12-02', 'm1', true);
    await repository.setAttendance('2026-12-02', 'm1', true);
    expect(await db.attendance.count()).toBe(1);
    await repository.setAttendance('2026-12-02', 'm1', false);
    expect((await db.attendance.toArray())[0]?.deleted).toBe(1);
    await repository.setAttendance('2026-12-02', 'm1', true);
    expect((await db.attendance.toArray())[0]?.deleted).toBe(0);
  });
});

describe('nhập Excel vào kho', () => {
  const data = {
    ...EMPTY_FILE,
    members: [memberDraft()],
    packages: [packDraft()],
    shifts: [{ id: 'ca-sang', name: 'Ca sáng', start: '06:00', end: '07:15' }],
  };

  it('nhập lần hai không trùng và không đè chỉnh sửa', async () => {
    expect(await repository.importData(data)).toEqual({ added: 2, skipped: 0 });
    await repository.save('members', memberDraft({ phone: '0900000000' }));
    expect(await repository.importData(data)).toEqual({ added: 0, skipped: 2 });
    expect((await db.members.get('m1'))?.phone).toBe('0900000000');
    expect((await db.settings.get(SETTINGS_ID))?.shifts[0]?.name).toBe('Ca sáng');
  });

  it('khôi phục được bản ghi đã lỡ xoá', async () => {
    await repository.importData(data);
    await repository.removeMember('m1');
    expect(await repository.importData(data)).toEqual({ added: 2, skipped: 0 });
    expect((await db.members.get('m1'))?.deleted).toBe(0);
  });

  it('phần chốt tháng vào sổ của HLV được chọn, nhập lại không đưa về khoản đã bỏ', async () => {
    const settlement = {
      month: '2026-09',
      workedDays: 21,
      totalDays: 30,
      adjustments: [{ label: 'Đi chơi', amount: -1_000_000 }],
      paid: true,
    };
    const file = { ...EMPTY_FILE, settlements: [settlement] };
    await repository.importData(file, 'hlv-2');
    expect(await db.payrolls.get('2026-09_hlv-2')).toMatchObject({ workedDays: 21, paid: true });
    expect(await db.adjustments.get('2026-09_hlv-2_0')).toMatchObject({
      kind: 'deduction',
      amount: 1_000_000,
      status: 'approved',
    });

    await repository.reopenMonth('2026-09', 'hlv-2');
    await repository.removeAdjustment('2026-09_hlv-2_0');
    expect(await repository.importData(file, 'hlv-2')).toEqual({ added: 0, skipped: 1 });
    expect((await db.adjustments.get('2026-09_hlv-2_0'))?.deleted).toBe(1);
  });
});

describe('giáo án và bài tập', () => {
  const draft = (week: number, content: string): Draft<Lesson> => ({
    id: `2026-12_${week}_sucmanh`,
    month: '2026-12',
    week,
    focus: 'Sức mạnh',
    content,
    order: 0,
  });

  it('chuyển giáo án sang tuần khác không để lại bản cũ', async () => {
    await repository.saveLesson(draft(4, 'bài'), null);
    await repository.saveLesson(draft(5, 'bài'), '2026-12_4_sucmanh');
    const kept = (await db.lessons.toArray()).filter((item) => !item.deleted);
    expect(kept.map((item) => item.week)).toEqual([5]);
  });

  it('nhập lại file không đè giáo án đã sửa', async () => {
    const data = { lessons: [draft(4, 'trong file')], exercises: [], warnings: [] };
    expect(await repository.importTraining(data)).toEqual({ added: 1, skipped: 0 });
    await repository.saveLesson(draft(4, 'đã sửa'), '2026-12_4_sucmanh');
    expect(await repository.importTraining(data)).toEqual({ added: 0, skipped: 1 });
    expect((await db.lessons.get('2026-12_4_sucmanh'))?.content).toBe('đã sửa');
  });
});

const stamp = { updatedAt: 5, deleted: 0, dirty: 0 } as const;
const OLD_PAYROLL = {
  ...stamp,
  id: '2026-09',
  workedDays: null,
  totalDays: null,
  adjustments: [
    { label: 'Đi chơi', amount: -1_000_000 },
    { label: '', amount: 300_000 },
  ],
  paid: true,
};

describe('nâng cấp từ bản 1.x', () => {
  it('gắn hoa hồng cũ cho HLV chính, tách khoản cộng/trừ, gửi lại toàn bộ', async () => {
    const name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(2).stores({
      members: 'id, dirty',
      packages: 'id, dirty, memberId',
      revenues: 'id, dirty, memberId, packageId',
      payrolls: 'id, dirty',
      attendance: 'id, dirty, memberId',
      settings: 'id, dirty',
      lessons: 'id, dirty',
      exercises: 'id, dirty',
      meta: 'key',
    });
    const { coachId: _coach, ...oldRevenue } = revenue();
    const { extensions: _extensions, ...oldPackage } = pack();
    await old.table('members').put(member());
    await old.table('packages').put(oldPackage);
    await old.table('revenues').put(oldRevenue);
    await old.table('payrolls').put(OLD_PAYROLL);
    await old.table('meta').bulkPut([
      { key: 'sync.cursor', value: 123 },
      { key: 'sync.account', value: 'chu' },
    ]);
    old.close();

    const upgraded = new AppDatabase(name);
    expect(await upgraded.payrolls.toArray()).toMatchObject([
      { id: `2026-09_${FIRST_COACH_ID}`, month: '2026-09', paid: true, updatedAt: 5, dirty: 1 },
    ]);
    expect(await upgraded.adjustments.toArray()).toMatchObject([
      { kind: 'deduction', label: 'Đi chơi', amount: 1_000_000, status: 'approved' },
      { kind: 'bonus', label: 'Khoản khác', amount: 300_000, status: 'approved' },
    ]);
    expect((await upgraded.revenues.get('r1'))?.coachId).toBe(FIRST_COACH_ID);
    expect((await upgraded.packages.get('p1'))?.extensions).toEqual([]);
    expect(await upgraded.members.get('m1')).toMatchObject({ name: 'Em Thử', dirty: 1 });
    expect((await upgraded.coaches.toArray()).map((item) => item.id)).toEqual([FIRST_COACH_ID]);
    expect(await upgraded.readMeta('session')).toEqual({ uid: 'chu', access: OWNER_ACCESS });
    expect(await upgraded.meta.count()).toBe(1);
    await upgraded.delete();
  });

  it('gộp dữ liệu cũ trên máy chủ một lần, không đè bản đã sửa sau đó', async () => {
    await repository.save('members', memberDraft({ name: 'Đã sửa trên bản mới' }));
    const read = async () => [
      { table: 'members', data: { ...member({ name: 'Tên cũ', updatedAt: 5 }) } },
      { table: 'members', data: { ...member({ id: 'm2', name: 'Chỉ có trên máy chủ' }) } },
      { table: 'payrolls', data: OLD_PAYROLL },
      { table: 'members', data: { id: 'hỏng' } },
      { table: 'bang-la', data: {} },
    ];
    await mergeLegacyRecords(db, read);
    expect((await db.members.toArray()).map((item) => item.name).sort()).toEqual([
      'Chỉ có trên máy chủ',
      'Đã sửa trên bản mới',
    ]);
    expect((await db.members.get('m2'))?.dirty).toBe(1);
    expect(await db.adjustments.count()).toBe(2);
    await mergeLegacyRecords(db, () => Promise.reject(new Error('không được đọc lần hai')));
  });

  it('khôi phục bản sao lưu cũ không xoá giáo án đang có', async () => {
    const { lessons: _l, exercises: _e, ...rest } = JSON.parse(await createBackup(db)).tables;
    const { coaches: _c, adjustments: _a, ...tables } = rest;
    const old = parseBackup(
      JSON.stringify({
        format: 'so-boxing-backup',
        version: 1,
        createdAt: '2026-12-30',
        tables: { ...tables, payrolls: [OLD_PAYROLL] },
      }),
    );
    await repository.save('lessons', {
      id: '2026-12_5_tocdo',
      month: '2026-12',
      week: 5,
      focus: 'Tốc độ',
      content: 'bài',
      order: 1,
    });
    await repository.saveAdjustment(adjustment());
    await restoreBackup(db, old);
    expect((await db.lessons.get('2026-12_5_tocdo'))?.deleted).toBe(0);
    expect(live(await db.adjustments.toArray()).map((item) => item.label)).toEqual([
      'Đi chơi',
      'Khoản khác',
    ]);
  });
});

describe('đổi tài khoản trên cùng một máy', () => {
  const coachAccess: Access = {
    isAdmin: false,
    coachId: 'hlv-2',
    permissions: DEFAULT_PERMISSIONS,
    rate: 0.3,
  };

  it('chủ phòng tập đăng nhập lần đầu: sổ có sẵn được gửi hết lên', async () => {
    await db.members.put(member());
    await adoptAccount(db, 'chu', OWNER_ACCESS);
    expect((await db.members.get('m1'))?.dirty).toBe(1);
  });

  it('HLV không được trộn sổ riêng trên máy vào sổ phòng tập', async () => {
    await db.members.put(member());
    await expect(adoptAccount(db, 'hlv', coachAccess)).rejects.toThrow(LocalDataError);
    expect(await db.members.count()).toBe(1);
    expect(await db.readMeta('session')).toBeUndefined();
  });

  it('cùng tài khoản đổi quyền thì giữ dữ liệu, đổi phạm vi hay đổi người thì dọn sạch', async () => {
    await adoptAccount(db, 'hlv', coachAccess);
    await db.members.put(member());
    await db.writeMeta('cursor:shared', 9);
    await adoptAccount(db, 'hlv', { ...coachAccess, rate: 0.4 });
    expect(await db.members.count()).toBe(1);
    expect((await db.readMeta('session'))?.access.rate).toBe(0.4);

    await adoptAccount(db, 'hlv', { ...coachAccess, isAdmin: true });
    expect(await db.members.count()).toBe(0);
    expect(await db.readMeta('cursor:shared')).toBeUndefined();

    await db.members.put(member());
    await adoptAccount(db, 'nguoi-khac', coachAccess);
    expect(await db.members.count()).toBe(0);
  });
});

describe('sao lưu', () => {
  it('khôi phục đưa dữ liệu về đúng thời điểm sao lưu', async () => {
    await repository.save('members', memberDraft());
    await repository.updateSettings({ warnDays: 5 });
    const backup = parseBackup(await createBackup(db));

    await repository.save('members', memberDraft({ name: 'Sửa nhầm' }));
    await repository.save('members', memberDraft({ id: 'm2', name: 'Thêm sau' }));
    const settings = await db.settings.get(SETTINGS_ID);
    await restoreBackup(db, backup);

    expect((await db.members.get('m1'))?.name).toBe('Em Thử');
    expect((await db.members.get('m2'))?.deleted).toBe(1);
    expect(settings).toMatchObject({ ...DEFAULT_SETTINGS, warnDays: 5 });
    // Bản ghi vốn đã giống trong file thì không bị ghi lại.
    expect(await db.settings.get(SETTINGS_ID)).toEqual(settings);
  });

  it('từ chối file lạ', () => {
    expect(() => parseBackup('{"a":1}')).toThrow(BackupFormatError);
    expect(() => parseBackup('không phải json')).toThrow(BackupFormatError);
  });
});
