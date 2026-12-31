import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db } from '../data';
import { today as readToday, type ISODate } from '../domain/dates';
import { buildMemberViews, type MemberView } from '../domain/membership';
import {
  DEFAULT_SETTINGS,
  SETTINGS_ID,
  TABLE_NAMES,
  type Attendance,
  type Draft,
  type Exercise,
  type Lesson,
  type Payroll,
  type Revenue,
  type Settings,
} from '../domain/schema';

export interface AppData {
  today: ISODate;
  settings: Draft<Settings>;
  views: MemberView[];
  viewById: ReadonlyMap<string, MemberView>;
  revenues: Revenue[];
  payrolls: Payroll[];
  attendance: Attendance[];
  lessons: Lesson[];
  exercises: Exercise[];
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
  return db.transaction('r', TABLE_NAMES, async () => {
    const [members, packages, revenues, payrolls, attendance, settings, lessons, exercises] =
      await Promise.all([
        db.members.filter((row) => !row.deleted).toArray(),
        db.packages.filter((row) => !row.deleted).toArray(),
        db.revenues.filter((row) => !row.deleted).toArray(),
        db.payrolls.filter((row) => !row.deleted).toArray(),
        db.attendance.filter((row) => !row.deleted).toArray(),
        db.settings.get(SETTINGS_ID),
        db.lessons.filter((row) => !row.deleted).toArray(),
        db.exercises.filter((row) => !row.deleted).toArray(),
      ]);
    members.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    exercises.sort((a, b) => a.order - b.order);
    return { members, packages, revenues, payrolls, attendance, settings, lessons, exercises };
  });
}

/** Mọi màn hình đọc dữ liệu từ đây; tự cập nhật ngay khi kho trong máy thay đổi. */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const today = useToday();
  const tables = useLiveQuery(loadAll, []);

  const data = useMemo<AppData | null>(() => {
    if (!tables) return null;
    // Cài đặt lưu từ bản cũ có thể thiếu mục mới thêm.
    const settings = { ...DEFAULT_SETTINGS, ...tables.settings };
    const views = buildMemberViews(
      tables.members,
      tables.packages,
      tables.attendance,
      today,
      settings,
    );
    return {
      today,
      settings,
      views,
      viewById: new Map(views.map((view) => [view.member.id, view])),
      revenues: tables.revenues,
      payrolls: tables.payrolls,
      attendance: tables.attendance,
      lessons: tables.lessons,
      exercises: tables.exercises,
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
