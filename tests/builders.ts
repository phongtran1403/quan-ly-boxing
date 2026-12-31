import { emptyPayroll } from '../src/domain/commission';
import { DEFAULT_SETTINGS, FIRST_COACH_ID } from '../src/domain/defaults';
import {
  attendanceId,
  type Adjustment,
  type Attendance,
  type Coach,
  type Exercise,
  type Lesson,
  type Member,
  type Package,
  type Payroll,
  type RecordTypes,
  type Revenue,
  type Settings,
  type TableName,
} from '../src/domain/schema';
import type { Cell, Sheet } from '../src/excel/readXlsx';

/** Một sổ dựng sẵn: chỉ cần nêu những bảng mà case dùng tới. */
export type Book = Partial<{ [K in TableName]: RecordTypes[K][] }>;

const meta = { updatedAt: 1, deleted: 0, dirty: 0 } as const;

export function member(patch: Partial<Member> = {}): Member {
  return {
    ...meta,
    id: 'm1',
    name: 'Em Thử',
    phone: '',
    birthday: null,
    schedule: {},
    scheduleNote: '',
    goal: '',
    note: '',
    starred: false,
    archived: false,
    ...patch,
  };
}

export function pack(patch: Partial<Package> = {}): Package {
  return {
    ...meta,
    id: 'p1',
    memberId: 'm1',
    paidOn: '2026-12-01',
    endOn: '2027-01-01',
    totalSessions: null,
    usedBefore: 0,
    amount: 1_200_000,
    discount: 0,
    note: '',
    extensions: [],
    ...patch,
  };
}

export function coach(patch: Partial<Coach> = {}): Coach {
  return { ...meta, id: 'hlv-2', name: 'HLV Thử', archived: false, order: 1, ...patch };
}

export function attended(date: string, memberId = 'm1'): Attendance {
  return { ...meta, id: attendanceId(date, memberId), date, memberId };
}

export function revenue(patch: Partial<Revenue> = {}): Revenue {
  return {
    ...meta,
    id: 'r1',
    coachId: FIRST_COACH_ID,
    month: '2026-12',
    payer: 'Em Thử',
    memberId: null,
    packageId: null,
    amount: 1_200_000,
    rate: 0.3,
    note: '',
    order: 0,
    ...patch,
  };
}

export function adjustment(patch: Partial<Adjustment> = {}): Adjustment {
  return {
    ...meta,
    id: 'a1',
    coachId: FIRST_COACH_ID,
    month: '2026-12',
    date: '2026-12-10',
    kind: 'expense',
    label: 'Mua băng tay',
    amount: 200_000,
    note: '',
    status: 'pending',
    decidedOn: null,
    ...patch,
  };
}

export function payroll(patch: Partial<Payroll> = {}): Payroll {
  const { month = '2026-12', coachId = FIRST_COACH_ID } = patch;
  return { ...meta, ...emptyPayroll(month, coachId), ...patch };
}

export function lesson(patch: Partial<Lesson> = {}): Lesson {
  return {
    ...meta,
    id: 'l1',
    month: '2026-12',
    week: 1,
    focus: 'Sức mạnh',
    content: 'Nhảy dây 5p',
    order: 0,
    ...patch,
  };
}

export function exercise(patch: Partial<Exercise> = {}): Exercise {
  return {
    ...meta,
    id: 'x1',
    kind: 'pair',
    title: 'Đánh rồi né',
    group: 'Phản xạ',
    equipment: '',
    level: 'easy',
    description: '',
    order: 0,
    ...patch,
  };
}

export function settings(patch: Partial<Settings> = {}): Settings {
  return { ...meta, ...DEFAULT_SETTINGS, ...patch };
}

/** Ô của sheet giả: chỉ cần ghi giá trị, hoặc các thuộc tính khác mặc định. */
type Input = Cell['value'] | Partial<Cell>;

export function sheet(name: string, rows: Input[][]): Sheet {
  return {
    name,
    rows: rows.map((row) =>
      row.map((input) => {
        const cell: Partial<Cell> =
          input !== null && typeof input === 'object' ? input : { value: input };
        return { value: null, formula: null, isDate: false, fill: null, ...cell };
      }),
    ),
  };
}
