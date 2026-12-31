import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db } from '../data';
import {
  can,
  OWNER_ACCESS,
  type Access,
  type Account,
  type HasAccount,
  type Permission,
} from '../domain/access';
import type { CommissionBooks } from '../domain/commission';
import { today as readToday, type ISODate } from '../domain/dates';
import { buildMemberViews, type MemberView } from '../domain/membership';
import { DEFAULT_SETTINGS, FIRST_COACH, SETTINGS_ID } from '../domain/defaults';
import {
  TABLE_NAMES,
  type AnyRecord,
  type Attendance,
  type Coach,
  type Draft,
  type Exercise,
  type Lesson,
  type Settings,
} from '../domain/schema';

export interface AppData {
  today: ISODate;
  settings: Draft<Settings>;
  access: Access;
  allows(permission: Permission): boolean;
  /** Tài khoản của các HLV; chỉ có trên máy của quản trị. */
  accounts: Account[];
  hasAccount: HasAccount;
  /** Những HLV mà người đang dùng được xem sổ. Quản trị thấy tất cả, HLV chỉ thấy mình. */
  coaches: Draft<Coach>[];
  views: MemberView[];
  viewById: ReadonlyMap<string, MemberView>;
  books: CommissionBooks;
  attendance: Attendance[];
  lessons: Lesson[];
  exercises: Exercise[];
  /** Chưa có gì trong sổ và cũng chưa tải xong sổ của phòng tập nào. */
  isBlank: boolean;
}

const AppDataContext = createContext<AppData | null>(null);

/** Ngày hiện tại, tự đổi khi ứng dụng để mở qua nửa đêm. */
function useToday(): ISODate {
  const [value, setValue] = useState(readToday);
  useEffect(() => {
    const refresh = () => setValue(readToday());
    const timer = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return value;
}

function loadAll() {
  const live = (row: AnyRecord) => !row.deleted;
  return db.transaction('r', [...TABLE_NAMES, 'meta'], async () => {
    const [
      coaches,
      members,
      packages,
      revenues,
      payrolls,
      adjustments,
      attendance,
      settings,
      lessons,
      exercises,
      session,
      accounts,
      cursor,
    ] = await Promise.all([
      db.coaches.filter(live).toArray(),
      db.members.filter(live).toArray(),
      db.packages.filter(live).toArray(),
      db.revenues.filter(live).toArray(),
      db.payrolls.filter(live).toArray(),
      db.adjustments.filter(live).toArray(),
      db.attendance.filter(live).toArray(),
      db.settings.get(SETTINGS_ID),
      db.lessons.filter(live).toArray(),
      db.exercises.filter(live).toArray(),
      db.readMeta('session'),
      db.readMeta('accounts'),
      db.readMeta('cursor:shared'),
    ]);
    coaches.sort((a, b) => a.order - b.order);
    members.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    exercises.sort((a, b) => a.order - b.order);
    return {
      coaches,
      members,
      packages,
      books: { revenues, payrolls, adjustments },
      attendance,
      settings,
      lessons,
      exercises,
      session,
      accounts: accounts ?? [],
      isDownloaded: cursor !== undefined,
    };
  });
}

/** HLV của chính tài khoản này; tên chưa kịp tải về thì gọi tạm. */
function ownCoach(coaches: readonly Draft<Coach>[], { coachId }: Access): Draft<Coach> {
  return (
    coaches.find((item) => item.id === coachId) ?? {
      ...FIRST_COACH,
      id: coachId ?? FIRST_COACH.id,
      name: 'Sổ của tôi',
    }
  );
}

/** Mọi màn hình đọc dữ liệu từ đây; tự cập nhật ngay khi kho trong máy thay đổi. */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const today = useToday();
  const tables = useLiveQuery(loadAll, []);

  const data = useMemo<AppData | null>(() => {
    if (!tables) return null;
    // Cài đặt lưu từ bản cũ có thể thiếu mục mới thêm.
    const settings = { ...DEFAULT_SETTINGS, ...tables.settings };
    const access = tables.session?.access ?? OWNER_ACCESS;
    const coaches = tables.coaches.length > 0 ? tables.coaches : [FIRST_COACH];
    const { books, attendance, lessons, exercises, accounts } = tables;
    const views = buildMemberViews(tables.members, tables.packages, attendance, today, settings);
    return {
      today,
      settings,
      access,
      allows: (permission) => can(access, permission),
      accounts,
      hasAccount: (coachId) =>
        accounts.some((account) => account.active && account.coachId === coachId),
      coaches: access.isAdmin ? coaches : [ownCoach(coaches, access)],
      views,
      viewById: new Map(views.map((view) => [view.member.id, view])),
      books,
      attendance,
      lessons,
      exercises,
      isBlank:
        !tables.isDownloaded && views.length === 0 && lessons.length + exercises.length === 0,
    };
  }, [tables, today]);

  if (!data) return <p className="loading">Đang mở sổ…</p>;
  return <AppDataContext value={data}>{children}</AppDataContext>;
}

export function useAppData(): AppData {
  const data = useContext(AppDataContext);
  if (!data) throw new Error('useAppData phải nằm trong AppDataProvider');
  return data;
}
