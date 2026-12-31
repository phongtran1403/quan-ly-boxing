import { z } from 'zod';
import { DEFAULT_WEEK_FOCUS, NO_SHEETS } from './defaults';

/**
 * Lược đồ dữ liệu - nguồn duy nhất cho cả kiểu TypeScript lẫn kiểm tra dữ liệu
 * đọc từ bên ngoài (file sao lưu, máy chủ đồng bộ).
 */
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const monthKey = z.string().regex(/^\d{4}-\d{2}$/);
const clock = z.string().regex(/^\d{2}:\d{2}$/);
/** '2'…'7' là thứ hai…thứ bảy, '8' là chủ nhật. */
const weekdayKey = z.enum(['2', '3', '4', '5', '6', '7', '8']);

/** Thông tin kỹ thuật mọi bản ghi đều có, phục vụ đồng bộ. */
const base = z.object({
  id: z.string().min(1).max(200),
  /** Thời điểm sửa cuối (ms). Bản sửa sau thắng. */
  updatedAt: z.number(),
  /** 1 = đã xoá. Giữ lại dấu vết để máy khác cũng xoá theo. */
  deleted: z.union([z.literal(0), z.literal(1)]),
  /** 1 = chưa đẩy lên máy chủ đồng bộ. */
  dirty: z.union([z.literal(0), z.literal(1)]),
});

export const memberSchema = base.extend({
  name: z.string().min(1),
  phone: z.string(),
  birthday: isoDate.nullable(),
  /** Thứ → giờ tập. */
  schedule: z.partialRecord(weekdayKey, clock),
  /** Lịch không quy về thứ/giờ được, ví dụ "3 buổi linh hoạt". */
  scheduleNote: z.string(),
  goal: z.string(),
  note: z.string(),
  starred: z.boolean(),
  /** Đã nghỉ tập. */
  archived: z.boolean(),
});

export const coachSchema = base.extend({
  name: z.string().min(1),
  /** Đã nghỉ dạy. */
  archived: z.boolean(),
  order: z.number(),
});

/** Một lần được cộng ngày, ví dụ nghỉ lễ. `id` chung cho mọi người trong cùng một lượt. */
const extensionSchema = z.object({
  id: z.string(),
  on: isoDate,
  days: z.number().int(),
  reason: z.string(),
});

/** Một lần đóng tiền: gói theo thời hạn, vé tính theo buổi, hoặc cả hai. */
export const packageSchema = base.extend({
  memberId: z.string(),
  paidOn: isoDate.nullable(),
  endOn: isoDate.nullable(),
  totalSessions: z.number().positive().nullable(),
  /** Số buổi đã tập trước khi dùng ứng dụng để điểm danh. */
  usedBefore: z.number().min(0),
  /** Số tiền thực thu sau giảm giá. */
  amount: z.number().nullable(),
  discount: z.number().min(0).max(1),
  note: z.string(),
  /** `endOn` đã gồm các ngày này; giữ lại để xem và hoàn tác. */
  extensions: z.array(extensionSchema).default([]),
  /** Chỉ đếm buổi từ ngày này, vì những buổi trước đó gói cũ đã gánh. Không có = từ ngày đóng tiền. */
  countFrom: isoDate.optional(),
});

/** Một dòng doanh thu tính hoa hồng cho một HLV. Số âm là hoàn tiền. */
export const revenueSchema = base.extend({
  coachId: z.string(),
  month: monthKey,
  payer: z.string(),
  memberId: z.string().nullable(),
  packageId: z.string().nullable(),
  amount: z.number(),
  rate: z.number().min(0).max(1),
  note: z.string(),
  /** Thứ tự dòng trong tháng. */
  order: z.number(),
});

/** Chốt hoa hồng một tháng của một HLV. `id` = '<tháng>_<mã HLV>'. */
export const payrollSchema = base.extend({
  coachId: z.string(),
  month: monthKey,
  /** Tính theo ngày công: hoa hồng × workedDays / totalDays. null = hưởng đủ tháng. */
  workedDays: z.number().min(0).nullable(),
  totalDays: z.number().positive().nullable(),
  /** HLV đã xác nhận nhận tiền. Từ lúc đó mọi số liệu của tháng bị khoá. */
  paid: z.boolean(),
  paidOn: isoDate.nullable(),
  /** Số tiền tại lúc xác nhận. */
  paidAmount: z.number().nullable(),
});

/** Khoản cộng hoặc trừ vào tiền cuối tháng của một HLV. Chỉ khoản đã duyệt mới được tính. */
export const adjustmentSchema = base.extend({
  coachId: z.string(),
  month: monthKey,
  date: isoDate.nullable(),
  /**
   * expense: HLV chi hộ phòng tập, quản trị duyệt.
   * deduction: phòng tập trừ của HLV, HLV duyệt.
   * bonus: phòng tập cộng thêm, không cần duyệt.
   */
  kind: z.enum(['expense', 'deduction', 'bonus']),
  label: z.string().min(1),
  /** Luôn dương; cộng hay trừ là do `kind`. */
  amount: z.number().positive(),
  note: z.string(),
  status: z.enum(['pending', 'approved', 'rejected']),
  /** Ngày được duyệt hoặc bị từ chối. */
  decidedOn: isoDate.nullable(),
});

/** Một lượt điểm danh. `id` = '<ngày>_<mã học viên>' nên bấm trùng trên hai máy không bị nhân đôi. */
export const attendanceSchema = base.extend({
  date: isoDate,
  memberId: z.string(),
});

/** Giáo án một buổi: mỗi tuần dạy có một bản cho từng nội dung. `id` dựng từ tuần và nội dung. */
export const lessonSchema = base.extend({
  month: monthKey,
  /** Tuần thứ mấy của tháng. */
  week: z.number().int().min(1).max(6),
  /** Nội dung buổi tập, ví dụ "Sức mạnh". */
  focus: z.string().min(1),
  content: z.string(),
  /** Thứ tự trong tuần. */
  order: z.number(),
});

/** Một mục trong thư viện bài tập. */
export const exerciseSchema = base.extend({
  kind: z.enum(['technique', 'combo', 'pair', 'trio', 'strength', 'stretch', 'guide']),
  title: z.string().min(1),
  /** Nhóm trong loại: "Phòng thủ chủ động", "Vai"… */
  group: z.string(),
  equipment: z.string(),
  level: z.enum(['', 'easy', 'medium', 'hard']),
  description: z.string(),
  order: z.number(),
});

export const shiftSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  start: clock,
  end: clock,
});

export const settingsSchema = base.extend({
  defaultRate: z.number().min(0).max(1),
  /** Báo sắp hết hạn khi còn ≤ số ngày / số buổi này. */
  warnDays: z.number().int().min(0),
  warnSessions: z.number().int().min(0),
  shifts: z.array(shiftSchema),
  /** Thứ → nội dung tập. Cài đặt lưu từ bản cũ chưa có mục này. */
  weekFocus: z.partialRecord(weekdayKey, z.string()).default(DEFAULT_WEEK_FOCUS),
  /** Mã file Google Sheets nhận bản ghi hằng đêm; rỗng = không ghi. */
  sheets: z.object({ customers: z.string(), training: z.string() }).default(NO_SHEETS),
});

export type Member = z.infer<typeof memberSchema>;
export type Package = z.infer<typeof packageSchema>;
export type Revenue = z.infer<typeof revenueSchema>;
export type Payroll = z.infer<typeof payrollSchema>;
export type Adjustment = z.infer<typeof adjustmentSchema>;
export type Coach = z.infer<typeof coachSchema>;
export type Attendance = z.infer<typeof attendanceSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type Shift = z.infer<typeof shiftSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Schedule = Member['schedule'];

export const recordSchemas = {
  coaches: coachSchema,
  members: memberSchema,
  packages: packageSchema,
  revenues: revenueSchema,
  payrolls: payrollSchema,
  adjustments: adjustmentSchema,
  attendance: attendanceSchema,
  settings: settingsSchema,
  lessons: lessonSchema,
  exercises: exerciseSchema,
} as const;

export type TableName = keyof typeof recordSchemas;
export const TABLE_NAMES = Object.keys(recordSchemas) as TableName[];

export interface RecordTypes {
  coaches: Coach;
  members: Member;
  packages: Package;
  revenues: Revenue;
  payrolls: Payroll;
  adjustments: Adjustment;
  attendance: Attendance;
  settings: Settings;
  lessons: Lesson;
  exercises: Exercise;
}
export type AnyRecord = RecordTypes[TableName];

/** Bảng nằm trong sổ riêng của từng HLV; các bảng còn lại dùng chung cả phòng tập. */
export const LEDGER_TABLES = ['revenues', 'payrolls', 'adjustments'] as const satisfies TableName[];

/** Phần dữ liệu do người dùng nhập, không gồm các cột kỹ thuật. */
export type Draft<T> = Omit<T, 'updatedAt' | 'deleted' | 'dirty'>;

export function attendanceId(date: string, memberId: string): string {
  return `${date}_${memberId}`;
}
