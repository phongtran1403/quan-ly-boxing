import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupFormatError, createBackup, parseBackup, restoreBackup } from '../../src/data/backup';
import { AppDatabase, SYNC_CURSOR_KEY } from '../../src/data/db';
import { Repository } from '../../src/data/repository';
import {
  DEFAULT_SETTINGS,
  SETTINGS_ID,
  type Draft,
  type Lesson,
  type Member,
  type Package,
} from '../../src/domain/schema';
import { member, pack } from './builders';

let db: AppDatabase;
let repository: Repository;

beforeEach(() => {
  db = new AppDatabase(`test-${crypto.randomUUID()}`);
  repository = new Repository(db);
});
afterEach(() => db.delete());

const memberDraft = (patch: Partial<Member> = {}): Draft<Member> => member(patch);
const packDraft = (patch: Partial<Package> = {}): Draft<Package> => pack(patch);

describe('đóng tiền và doanh thu', () => {
  it('tạo, cập nhật và xoá dòng doanh thu theo gói', async () => {
    await repository.savePackage(packDraft(), 'Em Thử', 0.3);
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
      0.3,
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
    await repository.savePackage(packDraft(), 'Em Thử', 0.3);
    await repository.savePackage(packDraft(), 'Em Thử', null);
    expect((await db.revenues.toArray()).filter((row) => !row.deleted)).toHaveLength(0);
  });

  it('xoá học viên vẫn giữ doanh thu của các tháng', async () => {
    await repository.save('members', memberDraft());
    await repository.savePackage(packDraft(), 'Em Thử', 0.3);
    await repository.setAttendance('2026-12-02', 'm1', true);
    await repository.removeMember('m1');
    expect((await db.members.get('m1'))?.deleted).toBe(1);
    expect((await db.packages.get('p1'))?.deleted).toBe(1);
    expect((await db.attendance.toArray())[0]?.deleted).toBe(1);
    expect((await db.revenues.toArray())[0]?.deleted).toBe(0);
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
    members: [memberDraft()],
    packages: [packDraft()],
    revenues: [],
    payrolls: [],
    shifts: [{ id: 'ca-sang', name: 'Ca sáng', start: '06:00', end: '07:15' }],
    warnings: [],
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

describe('nâng cấp từ bản chưa có giáo án', () => {
  it('giữ dữ liệu cũ và đọc lại máy chủ từ đầu', async () => {
    const name = `test-${crypto.randomUUID()}`;
    const old = new Dexie(name);
    old.version(1).stores({ members: 'id, dirty', meta: 'key' });
    await old.table('members').put(member());
    await old.table('meta').put({ key: SYNC_CURSOR_KEY, value: 123 });
    old.close();

    const upgraded = new AppDatabase(name);
    expect((await upgraded.members.get('m1'))?.name).toBe('Em Thử');
    expect(await upgraded.meta.get(SYNC_CURSOR_KEY)).toBeUndefined();
    expect(await upgraded.lessons.count()).toBe(0);
    await upgraded.delete();
  });

  it('khôi phục bản sao lưu cũ không xoá giáo án đang có', async () => {
    const { lessons: _l, exercises: _e, ...tables } = JSON.parse(await createBackup(db)).tables;
    const old = parseBackup(
      JSON.stringify({ format: 'so-boxing-backup', version: 1, createdAt: '2026-12-30', tables }),
    );
    await repository.save('lessons', {
      id: '2026-12_5_tocdo',
      month: '2026-12',
      week: 5,
      focus: 'Tốc độ',
      content: 'bài',
      order: 1,
    });
    await restoreBackup(db, old);
    expect((await db.lessons.get('2026-12_5_tocdo'))?.deleted).toBe(0);
  });
});

describe('sao lưu', () => {
  it('khôi phục đưa dữ liệu về đúng thời điểm sao lưu', async () => {
    await repository.save('members', memberDraft());
    await repository.updateSettings({ warnDays: 5 });
    const backup = parseBackup(await createBackup(db));

    await repository.save('members', memberDraft({ name: 'Sửa nhầm' }));
    await repository.save('members', memberDraft({ id: 'm2', name: 'Thêm sau' }));
    await restoreBackup(db, backup);

    expect((await db.members.get('m1'))?.name).toBe('Em Thử');
    expect((await db.members.get('m2'))?.deleted).toBe(1);
    expect(await db.settings.get(SETTINGS_ID)).toMatchObject({ ...DEFAULT_SETTINGS, warnDays: 5 });
  });

  it('từ chối file lạ', () => {
    expect(() => parseBackup('{"a":1}')).toThrow(BackupFormatError);
    expect(() => parseBackup('không phải json')).toThrow(BackupFormatError);
  });
});
