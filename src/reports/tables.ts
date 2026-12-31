import {
  commissionOf,
  monthLedger,
  monthsOf,
  signedAmount,
  type CommissionBooks,
} from '../domain/commission';
import { formatMonth } from '../domain/dates';
import { describeRemaining, type MemberView } from '../domain/membership';
import { formatSchedule } from '../domain/schedule';
import type { Adjustment, Attendance, Coach, Exercise, Lesson } from '../domain/schema';
import { EXERCISE_KINDS, formatWeek, groupByWeek, LEVELS } from '../domain/training';

/** Tiền tố của các tab ứng dụng tự ghi trên Google Sheets, để không lẫn với tab có sẵn. */
export const SHEET_PREFIX = 'App - ';

/** 'date' nhận chuỗi YYYY-MM-DD; 'long' là chữ dài, cần xuống dòng. */
export type ColumnFormat = 'text' | 'long' | 'number' | 'date' | 'money' | 'percent';

export interface Column {
  title: string;
  format: ColumnFormat;
  /** Bề rộng tính theo số chữ, như trong Excel. */
  width: number;
}

/**
 * Một bảng số liệu chưa gắn với định dạng file nào. File Excel xuất từ ứng dụng và bản ghi ra
 * Google Sheets lúc 02:00 cùng dựng từ đây nên luôn giống nhau.
 */
export interface Table {
  name: string;
  columns: Column[];
  rows: { cells: (string | number | null)[]; isMuted?: boolean }[];
}

type CoachName = Pick<Coach, 'id' | 'name'>;

/** Cột luôn đủ rộng cho tiêu đề in đậm, dù số liệu bên dưới ngắn hơn. */
const column = (format: ColumnFormat, title: string, width: number): Column => ({
  title,
  format,
  width: Math.max(width, title.length + 2),
});
const text = (title: string, width: number) => column('text', title, width);
const long = (title: string, width: number) => column('long', title, width);
const date = (title: string) => column('date', title, 12);
const money = (title: string) => column('money', title, 14);
const count = (title: string) => column('number', title, 8);
const percent = (title: string) => column('percent', title, 8);

/** Mười ba cột đầu giữ nguyên như file gốc để có thể dùng tiếp như trước. */
function memberTable(views: readonly MemberView[]): Table {
  return {
    name: 'Danh sách học viên',
    columns: [
      percent('Giảm giá'),
      text('Tên khách hàng', 28),
      text('Số điện thoại', 14),
      date('Ngày sinh'),
      text('Thời gian tập', 22),
      text('Mong muốn tập luyện', 24),
      date('Ngày đóng tiền'),
      count('Tổng số buổi'),
      date('Ngày kết thúc'),
      money('Số tiền nộp'),
      count('Số buổi tập luyện'),
      count('Số buổi còn lại'),
      text('Ghi chú', 28),
      text('Tình trạng', 24),
    ],
    rows: views.flatMap((view) => {
      const { member, packages, current, usedSessions, sessionsLeft } = view;
      return (packages.length > 0 ? packages : [null]).map((item) => {
        const isCurrent = item === current;
        const used = isCurrent ? usedSessions : (item?.usedBefore ?? 0);
        return {
          isMuted: member.archived || !isCurrent,
          cells: [
            item?.discount || null,
            member.name,
            member.phone || null,
            member.birthday,
            formatSchedule(member.schedule, member.scheduleNote) || null,
            member.goal || null,
            item?.paidOn ?? null,
            item?.totalSessions ?? null,
            item?.endOn ?? null,
            item?.amount ?? null,
            used || null,
            isCurrent ? sessionsLeft : null,
            [item?.note, isCurrent ? member.note : ''].filter(Boolean).join(' · ') || null,
            member.archived ? 'Đã nghỉ' : isCurrent ? describeRemaining(view) : 'Gói cũ',
          ],
        };
      });
    }),
  };
}

function attendanceTable(attendance: readonly Attendance[], views: readonly MemberView[]): Table {
  const names = new Map(views.map(({ member }) => [member.id, member.name]));
  return {
    name: 'Điểm danh',
    columns: [date('Ngày tập'), text('Học viên', 28)],
    rows: [...attendance]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((item) => ({ cells: [item.date, names.get(item.memberId) ?? 'Đã xoá'] })),
  };
}

function revenueTable(books: CommissionBooks, coaches: readonly CoachName[]): Table {
  const names = new Map(coaches.map(({ id, name }) => [id, name]));
  return {
    name: 'Doanh thu từng tháng',
    columns: [
      text('Tháng', 16),
      text('HLV', 20),
      text('Khách hàng', 28),
      money('Doanh thu'),
      percent('Tỉ lệ HH'),
      money('HH'),
      text('Ghi chú', 24),
    ],
    rows: [...books.revenues]
      .sort(
        (a, b) =>
          b.month.localeCompare(a.month) || a.coachId.localeCompare(b.coachId) || a.order - b.order,
      )
      .map((row) => ({
        cells: [
          formatMonth(row.month),
          names.get(row.coachId) ?? 'HLV đã xoá',
          row.payer,
          row.amount,
          row.rate,
          commissionOf(row),
          row.note || null,
        ],
      })),
  };
}

const PAID_LABEL = 'Đã nhận tiền hoa hồng';

function commissionTable(books: CommissionBooks, coaches: readonly CoachName[]): Table {
  const ledgers = coaches
    .flatMap(({ id, name }) =>
      monthsOf(books, id).map((month) => ({ name, ...monthLedger(books, month, id) })),
    )
    .sort((a, b) => b.month.localeCompare(a.month));
  return {
    name: 'Tổng kết hoa hồng',
    columns: [
      text('Tháng', 16),
      text('HLV', 20),
      money('Doanh thu'),
      money('Hoa hồng'),
      text('Ngày công', 12),
      money('Chi, trừ, cộng thêm'),
      money('Thực nhận'),
      text('Tình trạng', 24),
      date('Ngày nhận'),
    ],
    rows: ledgers.map(({ name, month, payroll, summary }) => ({
      cells: [
        formatMonth(month),
        name,
        summary.revenue,
        summary.gross,
        payroll.workedDays === null ? 'Đủ tháng' : `${payroll.workedDays}/${payroll.totalDays}`,
        summary.adjustments,
        Math.round(summary.net),
        payroll.paid ? PAID_LABEL : 'Chưa nhận',
        payroll.paidOn,
      ],
    })),
  };
}

export const KIND_LABELS: Record<Adjustment['kind'], string> = {
  expense: 'Khoản chi',
  deduction: 'Khoản trừ',
  bonus: 'Khoản cộng thêm',
};

export const STATUS_LABELS: Record<Adjustment['status'], string> = {
  pending: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Bị từ chối',
};

function adjustmentTable(books: CommissionBooks, coaches: readonly CoachName[]): Table {
  const names = new Map(coaches.map(({ id, name }) => [id, name]));
  return {
    name: 'Chi và khoản trừ',
    columns: [
      text('Tháng', 16),
      text('HLV', 20),
      date('Ngày'),
      text('Loại', 16),
      text('Nội dung', 32),
      money('Số tiền'),
      text('Trạng thái', 14),
      date('Ngày duyệt'),
      text('Ghi chú', 28),
    ],
    rows: [...books.adjustments]
      .sort((a, b) => b.month.localeCompare(a.month) || (b.date ?? '').localeCompare(a.date ?? ''))
      .map((item) => ({
        isMuted: item.status === 'rejected',
        cells: [
          formatMonth(item.month),
          names.get(item.coachId) ?? 'HLV đã xoá',
          item.date,
          KIND_LABELS[item.kind],
          item.label,
          signedAmount(item),
          STATUS_LABELS[item.status],
          item.decidedOn,
          item.note || null,
        ],
      })),
  };
}

function lessonTable(lessons: readonly Lesson[]): Table {
  return {
    name: 'Giáo án',
    columns: [long('Tuần', 20), long('Nội dung', 16), long('Giáo án', 80)],
    rows: groupByWeek(lessons).flatMap((week) =>
      week.lessons.map((lesson) => ({
        cells: [formatWeek(week), lesson.focus, lesson.content],
      })),
    ),
  };
}

function exerciseTable(exercises: readonly Exercise[]): Table {
  return {
    name: 'Thư viện bài tập',
    columns: [
      long('Loại', 14),
      long('Nhóm', 28),
      long('Tên bài', 48),
      long('Dụng cụ', 22),
      long('Mức độ', 12),
      long('Cách tập', 64),
    ],
    rows: exercises.map((item) => ({
      cells: [
        EXERCISE_KINDS[item.kind],
        item.group || null,
        item.title,
        item.equipment || null,
        item.level ? LEVELS[item.level] : null,
        item.description || null,
      ],
    })),
  };
}

/** Các bảng của sổ khách hàng. */
export function customerTables({
  views,
  attendance,
  books,
  coaches,
}: {
  views: readonly MemberView[];
  attendance: readonly Attendance[];
  books: CommissionBooks;
  coaches: readonly CoachName[];
}): Table[] {
  return [
    memberTable(views),
    revenueTable(books, coaches),
    commissionTable(books, coaches),
    adjustmentTable(books, coaches),
    attendanceTable(attendance, views),
  ];
}

/** Các bảng của sổ giáo án. */
export function trainingTables({
  lessons,
  exercises,
}: {
  lessons: readonly Lesson[];
  exercises: readonly Exercise[];
}): Table[] {
  return [lessonTable(lessons), exerciseTable(exercises)];
}
