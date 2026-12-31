import type { Attendance, Member, Package, Revenue } from '../../src/domain/schema';
import { attendanceId } from '../../src/domain/schema';
import type { Cell, Sheet } from '../../src/excel/readXlsx';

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
    ...patch,
  };
}

export function attended(date: string, memberId = 'm1'): Attendance {
  return { ...meta, id: attendanceId(date, memberId), date, memberId };
}

export function revenue(patch: Partial<Revenue> = {}): Revenue {
  return {
    ...meta,
    id: 'r1',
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
