import writeExcelFile from 'write-excel-file/universal';
import { commissionOf, monthsWithRevenue, summarizeMonth } from '../domain/commission';
import { formatMonth, type ISODate } from '../domain/dates';
import type { MemberView } from '../domain/membership';
import { formatSchedule } from '../domain/schedule';
import type { Attendance, Exercise, Lesson, Payroll, Revenue } from '../domain/schema';
import { EXERCISE_KINDS, formatWeek, groupByWeek, LEVELS } from '../domain/training';

export interface ExportSource {
  views: readonly MemberView[];
  revenues: readonly Revenue[];
  payrolls: readonly Payroll[];
  attendance: readonly Attendance[];
  lessons: readonly Lesson[];
  exercises: readonly Exercise[];
}

const HEADER_FILL = '#FFE08A';
const ARCHIVED_FILL = '#999999';
const MONEY = '#,##0';

function header(labels: string[]) {
  return labels.map((value) => ({
    value,
    fontWeight: 'bold' as const,
    backgroundColor: HEADER_FILL,
  }));
}

function dateCell(date: ISODate | null) {
  return date ? { value: new Date(`${date}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy' } : null;
}

function numberCell(value: number | null, format?: string) {
  return value === null ? null : { value, type: Number, ...(format && { format }) };
}

/** Bố cục sheet đầu giữ nguyên các cột của file gốc để có thể dùng tiếp như trước. */
function memberSheet(views: readonly MemberView[]) {
  const rows = views.flatMap(({ member, packages, current, usedSessions, sessionsLeft }) =>
    (packages.length > 0 ? packages : [null]).map((item) => {
      const isCurrent = item === current;
      const used = isCurrent ? usedSessions : (item?.usedBefore ?? 0);
      const name = { value: member.name, type: String };
      return [
        numberCell(item?.discount || null, '0%'),
        member.archived || !isCurrent ? { ...name, backgroundColor: ARCHIVED_FILL } : name,
        member.phone || null,
        dateCell(member.birthday),
        formatSchedule(member.schedule, member.scheduleNote) || null,
        member.goal || null,
        dateCell(item?.paidOn ?? null),
        numberCell(item?.totalSessions ?? null),
        dateCell(item?.endOn ?? null),
        numberCell(item?.amount ?? null, MONEY),
        numberCell(used || null),
        numberCell(isCurrent ? sessionsLeft : null),
        [item?.note, isCurrent ? member.note : ''].filter(Boolean).join(' · ') || null,
      ];
    }),
  );
  return {
    sheet: 'Danh sách học viên',
    stickyRowsCount: 1,
    columns: [9, 28, 14, 12, 22, 24, 14, 12, 14, 14, 16, 14, 24].map((width) => ({ width })),
    data: [
      header([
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
      ]),
      ...rows,
    ],
  };
}

function revenueSheet(revenues: readonly Revenue[]) {
  const sorted = [...revenues].sort((a, b) => b.month.localeCompare(a.month) || a.order - b.order);
  return {
    sheet: 'Doanh thu từng tháng',
    stickyRowsCount: 1,
    columns: [16, 28, 16, 10, 16, 24].map((width) => ({ width })),
    data: [
      header(['Tháng', 'Khách hàng', 'Doanh thu', 'Tỉ lệ HH', 'HH', 'Ghi chú']),
      ...sorted.map((row) => [
        formatMonth(row.month),
        row.payer,
        numberCell(row.amount, MONEY),
        numberCell(row.rate, '0%'),
        numberCell(commissionOf(row), MONEY),
        row.note || null,
      ]),
    ],
  };
}

function summarySheet(revenues: readonly Revenue[], payrolls: readonly Payroll[]) {
  return {
    sheet: 'Tổng kết hoa hồng',
    stickyRowsCount: 1,
    columns: [16, 16, 16, 12, 16, 16, 12].map((width) => ({ width })),
    data: [
      header(['Tháng', 'Doanh thu', 'Hoa hồng', 'Ngày công', 'Cộng/trừ', 'Thực nhận', 'Đã nhận']),
      ...monthsWithRevenue(revenues).map((month) => {
        const payroll = payrolls.find((item) => item.id === month) ?? null;
        const total = summarizeMonth(
          revenues.filter((row) => row.month === month),
          payroll,
        );
        return [
          formatMonth(month),
          numberCell(total.revenue, MONEY),
          numberCell(total.gross, MONEY),
          payroll?.workedDays != null ? `${payroll.workedDays}/${payroll.totalDays}` : 'Đủ tháng',
          numberCell(total.adjustments, MONEY),
          numberCell(Math.round(total.net), MONEY),
          payroll?.paid ? 'Đã nhận' : 'Chưa',
        ];
      }),
    ],
  };
}

function attendanceSheet(attendance: readonly Attendance[], views: readonly MemberView[]) {
  const names = new Map(views.map(({ member }) => [member.id, member.name]));
  return {
    sheet: 'Điểm danh',
    stickyRowsCount: 1,
    columns: [14, 28].map((width) => ({ width })),
    data: [
      header(['Ngày tập', 'Học viên']),
      ...[...attendance]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((item) => [dateCell(item.date), names.get(item.memberId) ?? 'Đã xoá']),
    ],
  };
}

function wrapped(value: string) {
  return value ? { value, type: String, wrap: true, alignVertical: 'top' as const } : null;
}

function lessonSheet(lessons: readonly Lesson[]) {
  return {
    sheet: 'Giáo án',
    stickyRowsCount: 1,
    columns: [20, 16, 80].map((width) => ({ width })),
    data: [
      header(['Tuần', 'Nội dung', 'Giáo án']),
      ...groupByWeek(lessons).flatMap((week) =>
        week.lessons.map((lesson) => [
          wrapped(formatWeek(week)),
          wrapped(lesson.focus),
          wrapped(lesson.content),
        ]),
      ),
    ],
  };
}

function exerciseSheet(exercises: readonly Exercise[]) {
  return {
    sheet: 'Thư viện bài tập',
    stickyRowsCount: 1,
    columns: [14, 28, 48, 22, 12, 64].map((width) => ({ width })),
    data: [
      header(['Loại', 'Nhóm', 'Tên bài', 'Dụng cụ', 'Mức độ', 'Cách tập']),
      ...exercises.map((item) => [
        wrapped(EXERCISE_KINDS[item.kind]),
        wrapped(item.group),
        wrapped(item.title),
        wrapped(item.equipment),
        wrapped(item.level && LEVELS[item.level]),
        wrapped(item.description),
      ]),
    ],
  };
}

export async function exportWorkbook(source: ExportSource): Promise<Blob> {
  return writeExcelFile([
    memberSheet(source.views),
    revenueSheet(source.revenues),
    summarySheet(source.revenues, source.payrolls),
    attendanceSheet(source.attendance, source.views),
    lessonSheet(source.lessons),
    exerciseSheet(source.exercises),
  ]).toBlob();
}
