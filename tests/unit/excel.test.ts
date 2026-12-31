import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildMemberViews } from '../../src/domain/membership';
import { DEFAULT_SETTINGS, FIRST_COACH_ID } from '../../src/domain/defaults';
import { exportWorkbook } from '../../src/excel/exportWorkbook';
import { parseWorkbook, type ImportData } from '../../src/excel/parseWorkbook';
import {
  columnIndex,
  ExcelFormatError,
  readXlsx,
  serialToISO,
  type Cell,
  type Sheet,
} from '../../src/excel/readXlsx';
import { customerTables, trainingTables } from '../../src/reports/tables';
import { emptyPayroll } from '../../src/domain/commission';
import { adjustment, attended, coach, member, pack, revenue, sheet } from '../builders';

const GREY = '999999';
const GOLD = 'F1C232';

/** Ngày → số thứ tự ngày của Excel. */
function serial(date: string): Partial<Cell> {
  return {
    value: (Date.parse(`${date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000,
    isDate: true,
  };
}

function parseCustomers(sheets: Sheet[]): ImportData {
  const data = parseWorkbook(sheets);
  if (!data) throw new Error('Không đọc được danh sách học viên.');
  return data;
}

const HEADER = [
  'Giảm giá',
  'Tên khách hàng',
  'Số điện thoại',
  'Ngày sinh',
  'Thời gian tập',
  'Mong muốn tập luyện',
  'Ngày đóng tiền',
  'Tổng số buổi',
  'Ngày kết thúc',
  'Số tiền nộp',
  'Số buổi tập luyện',
  'Số buổi còn lại',
  'Ghi chú',
];

// Tên và số điện thoại dưới đây là dữ liệu giả, dựng theo đúng bố cục của file thật.
const MEMBERS = sheet('Danh sách học viên', [
  HEADER,
  [
    0.15,
    { value: 'Anh Mẫu Một', fill: GOLD },
    '0900 000001',
    serial('2000-02-20'),
    'T2 4 6 17h30',
    'Khỏe',
    serial('2026-11-30'),
    null,
    serial('2026-12-30'),
    1_020_000,
    null,
    { value: '', formula: 'IF(…)' },
    'Thêm 1 tuần',
  ],
  [
    null,
    'Em Mẫu ( Hai )',
    900000002,
    null,
    '3 buổi linh hoạt',
    null,
    serial('2026-12-10'),
    { value: 14, isDate: true },
    null,
    '1.500.000 đ',
    12,
    1,
  ],
  [],
  [
    null,
    { value: 'Em Mẫu Hai', fill: GREY },
    '0900000002',
    null,
    'T3 5 7 19h',
    null,
    serial('2026-10-10'),
    null,
    serial('2026-09-10'),
    960_000,
  ],
  [
    null,
    { value: 'Em Cũ', fill: GREY },
    null,
    null,
    'Full tuần 17h30',
    null,
    serial('2026-05-02'),
    null,
    serial('2026-06-02'),
  ],
]);

const SHARED_FORMULA = { formula: '' };
const COMMISSION = sheet('Hoa hồng', [
  ['T1', null, null, null, null, 'T12', null, null, null, null],
  [
    'Tỉ lệ HH',
    'Khách hàng',
    'Doanh thu',
    'HH',
    null,
    'Tỉ lệ HH',
    'Khách hàng',
    'Doanh thu',
    'HH',
    null,
  ],
  [
    0.15,
    'A Mẫu Một',
    2_000_000,
    { value: 300_000, formula: 'C3*A3' },
    null,
    0.3,
    'E Mẫu Hai',
    1_500_000,
    { value: 450_000, formula: 'H3*F3' },
  ],
  [
    0.3,
    'Người Lạ',
    -500_000,
    { value: -150_000, ...SHARED_FORMULA },
    null,
    0.3,
    null,
    null,
    SHARED_FORMULA,
  ],
  [
    null,
    { value: 0.7, formula: '21/30' },
    { value: 1_500_000, formula: 'SUM(C3:C4)' },
    { value: 150_000, ...SHARED_FORMULA },
    'đã tt',
    null,
    null,
    { value: 9, formula: 'SUM(H3:H4)' },
    null,
  ],
  [null, null, -100_000, 'Ứng trước', null, null, serial('2026-10-16')],
]);

const SHIFT = sheet('Ca lỡ 17h30- 18h45', [
  ['Tổng', 1, 0, 1, 0, 1, 0],
  ['Học viên', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
  ['Anh Mẫu Một', 1, 1, 0, 0, 0, 0],
  ['Em Không Có', 1, 0, 0, 0, 0, 0],
]);

describe('nhập từ Excel', () => {
  const data = parseCustomers([MEMBERS, COMMISSION, SHIFT]);

  it('đọc học viên, gộp người đóng tiền nhiều lần', () => {
    expect(
      data.members.map((item) => [item.name, item.phone, item.starred, item.archived]),
    ).toEqual([
      ['Anh Mẫu Một', '0900000001', true, false],
      ['Em Mẫu ( Hai )', '0900000002', false, false],
      ['Em Cũ', '', false, true],
    ]);
    expect(data.members[1]?.scheduleNote).toBe('3 buổi linh hoạt');
    expect(data.packages).toHaveLength(4);
    expect(data.packages[0]).toMatchObject({
      paidOn: '2026-11-30',
      endOn: '2026-12-30',
      amount: 1_020_000,
      discount: 0.15,
      note: 'Thêm 1 tuần',
    });
  });

  it('đọc số buổi bị định dạng nhầm thành ngày và số tiền dạng chữ', () => {
    expect(data.packages[1]).toMatchObject({
      totalSessions: 14,
      usedBefore: 12,
      amount: 1_500_000,
    });
  });

  it('đọc hoa hồng theo khối tháng và suy ra năm', () => {
    expect(data.revenues.map((row) => [row.month, row.payer, row.amount, row.rate])).toEqual([
      ['2026-01', 'A Mẫu Một', 2_000_000, 0.15],
      ['2026-01', 'Người Lạ', -500_000, 0.3],
      ['2026-12', 'E Mẫu Hai', 1_500_000, 0.3],
    ]);
    expect(data.settlements).toEqual([
      {
        month: '2026-01',
        workedDays: 21,
        totalDays: 30,
        adjustments: [{ label: 'Ứng trước', amount: -100_000 }],
        paid: true,
      },
      { month: '2026-12', workedDays: null, totalDays: null, adjustments: [], paid: false },
    ]);
  });

  it('nối doanh thu với đúng học viên và đúng lần đóng tiền', () => {
    const [first, stranger, last] = data.revenues;
    expect(first?.memberId).toBe(data.members[0]?.id);
    expect(first?.packageId).toBeNull();
    expect(stranger?.memberId).toBeNull();
    expect(last?.packageId).toBe(data.packages[1]?.id);
  });

  it('lấy ca tập từ tên sheet', () => {
    expect(data.shifts).toEqual([{ id: 'ca-lo', name: 'Ca lỡ', start: '17:30', end: '18:45' }]);
  });

  it('liệt kê mọi chỗ mâu thuẫn trong file', () => {
    const all = data.warnings.join('\n');
    expect(all).toContain('không có đủ thứ và giờ');
    expect(all).toContain('còn 1 buổi nhưng 14 − 12 = 2');
    expect(all).toContain('ngày kết thúc đứng trước ngày đóng tiền');
    expect(all).toContain('Hoa hồng T12: tổng trong file');
    expect(all).toContain('"Em Không Có"');
    expect(all).toContain('ghi thứ 2 3');
    expect(data.warnings).toHaveLength(6);
  });

  it('nhập lại cùng một file cho ra cùng mã bản ghi', () => {
    const again = parseCustomers([MEMBERS, COMMISSION, SHIFT]);
    expect(again).toEqual(data);
    const ids = [...data.members, ...data.packages, ...data.revenues].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('báo lỗi rõ ràng khi chọn nhầm file', () => {
    expect(parseWorkbook([sheet('Khác', [['Cột lạ']])])).toBeNull();
    expect(() => readXlsx(strToU8('không phải excel'))).toThrow(ExcelFormatError);
    expect(() => readXlsx(zipSync({ 'a.xml': strToU8('<a/>') }))).toThrow(ExcelFormatError);
  });
});

describe('trình đọc .xlsx', () => {
  it('đổi địa chỉ cột và số ngày của Excel', () => {
    expect([columnIndex('A1'), columnIndex('Z9'), columnIndex('AM26')]).toEqual([0, 25, 38]);
    expect(serialToISO(46386)).toBe('2026-12-30');
  });
});

describe('xuất Excel', () => {
  it('file xuất ra đọc lại được, không mất dữ liệu', async () => {
    const members = [
      member({
        id: 'a',
        name: 'Anh Mẫu',
        phone: '0900000001',
        birthday: '2000-02-20',
        schedule: { '2': '17:30', '4': '17:30' },
        goal: 'Khỏe',
      }),
      member({ id: 'b', name: 'Em Nghỉ', phone: '0900000002', archived: true }),
    ];
    const packages = [
      pack({ id: 'pa', memberId: 'a', totalSessions: 12, usedBefore: 3, discount: 0.15 }),
      pack({ id: 'pb', memberId: 'b', paidOn: '2026-06-01', endOn: '2026-07-01' }),
    ];
    const attendance = [attended('2026-12-02', 'a')];
    const views = buildMemberViews(members, packages, attendance, '2026-12-30', DEFAULT_SETTINGS);
    const books = {
      revenues: [revenue(), revenue({ id: 'r2', coachId: 'hlv-2', rate: 0.2 })],
      payrolls: [
        {
          ...emptyPayroll('2026-12', FIRST_COACH_ID),
          ...{ updatedAt: 1, deleted: 0 as const, dirty: 0 as const },
          paid: true,
          paidOn: '2026-12-30',
        },
      ],
      adjustments: [
        adjustment({ kind: 'deduction', label: 'Đi chơi', status: 'approved' }),
        adjustment({ id: 'a2', coachId: 'hlv-2' }),
      ],
    };
    const coaches = [{ id: FIRST_COACH_ID, name: 'HLV chính' }, coach()];
    const blob = await exportWorkbook([
      ...customerTables({ views, attendance, books, coaches }),
      ...trainingTables({
        lessons: [
          {
            id: '2026-12_5_sucmanh',
            month: '2026-12',
            week: 5,
            focus: 'Sức mạnh',
            content: '* Vòng tạ\n1. giật tạ',
            order: 0,
            updatedAt: 1,
            deleted: 0,
            dirty: 0,
          },
        ],
        exercises: [],
      }),
    ]);
    const sheets = readXlsx(new Uint8Array(await blob.arrayBuffer()));
    expect(sheets.map((item) => item.name)).toEqual([
      'Danh sách học viên',
      'Doanh thu từng tháng',
      'Tổng kết hoa hồng',
      'Chi và khoản trừ',
      'Điểm danh',
      'Giáo án',
      'Thư viện bài tập',
    ]);
    const values = (at: number, row: number) => sheets[at]?.rows[row]?.map((cell) => cell?.value);
    expect(values(5, 1)).toEqual(['Tuần 5 tháng 12/2026', 'Sức mạnh', '* Vòng tạ\n1. giật tạ']);
    expect(values(2, 1)?.slice(0, 8)).toEqual([
      'Tháng 12/2026',
      'HLV chính',
      1_200_000,
      360_000,
      'Đủ tháng',
      -200_000,
      160_000,
      'Đã nhận tiền hoa hồng',
    ]);
    expect(values(2, 2)?.slice(1, 8)).toEqual([
      'HLV Thử',
      1_200_000,
      240_000,
      'Đủ tháng',
      0,
      240_000,
      'Chưa nhận',
    ]);
    expect(values(3, 1)?.slice(3, 7)).toEqual(['Khoản trừ', 'Đi chơi', -200_000, 'Đã duyệt']);

    const data = parseCustomers(sheets);
    expect(
      data.members.map((item) => [item.name, item.phone, item.birthday, item.archived]),
    ).toEqual([
      ['Anh Mẫu', '0900000001', '2000-02-20', false],
      ['Em Nghỉ', '0900000002', null, true],
    ]);
    expect(data.members[0]?.schedule).toEqual({ '2': '17:30', '4': '17:30' });
    expect(data.packages[0]).toMatchObject({
      paidOn: '2026-12-01',
      endOn: '2027-01-01',
      totalSessions: 12,
      usedBefore: 4,
      amount: 1_200_000,
      discount: 0.15,
    });
    expect(values(1, 1)?.[5]).toBe(360_000);
  });
});
