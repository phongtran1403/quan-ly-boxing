import { z } from 'zod';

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

/** Một lần đóng tiền: gói theo thời hạn, theo số buổi, hoặc cả hai. */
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
});

/** Một dòng doanh thu tính hoa hồng. Số âm là hoàn tiền. */
export const revenueSchema = base.extend({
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

/** Chốt hoa hồng một tháng. `id` chính là tháng 'YYYY-MM'. */
export const payrollSchema = base.extend({
  /** Tính theo ngày công: hoa hồng × workedDays / totalDays. null = hưởng đủ tháng. */
  workedDays: z.number().min(0).nullable(),
  totalDays: z.number().positive().nullable(),
  adjustments: z.array(z.object({ label: z.string(), amount: z.number() })),
  paid: z.boolean(),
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

const DEFAULT_WEEK_FOCUS = {
  '2': 'Sức mạnh',
  '3': 'Tốc độ',
  '4': 'Kỹ thuật',
  '5': 'Sức mạnh',
  '6': 'Tốc độ',
  '7': 'Kỹ thuật',
};

export const settingsSchema = base.extend({
  defaultRate: z.number().min(0).max(1),
  /** Báo sắp hết hạn khi còn ≤ số ngày / số buổi này. */
  warnDays: z.number().int().min(0),
  warnSessions: z.number().int().min(0),
  shifts: z.array(shiftSchema),
  /** Thứ → nội dung tập. Cài đặt lưu từ bản cũ chưa có mục này. */
  weekFocus: z.partialRecord(weekdayKey, z.string()).default(DEFAULT_WEEK_FOCUS),
});

export type Member = z.infer<typeof memberSchema>;
export type Package = z.infer<typeof packageSchema>;
export type Revenue = z.infer<typeof revenueSchema>;
export type Payroll = z.infer<typeof payrollSchema>;
export type Attendance = z.infer<typeof attendanceSchema>;
export type Lesson = z.infer<typeof lessonSchema>;
export type Exercise = z.infer<typeof exerciseSchema>;
export type Shift = z.infer<typeof shiftSchema>;
export type Settings = z.infer<typeof settingsSchema>;
export type Schedule = Member['schedule'];

export const recordSchemas = {
  members: memberSchema,
  packages: packageSchema,
  revenues: revenueSchema,
  payrolls: payrollSchema,
  attendance: attendanceSchema,
  settings: settingsSchema,
  lessons: lessonSchema,
  exercises: exerciseSchema,
} as const;

export type TableName = keyof typeof recordSchemas;
export const TABLE_NAMES = Object.keys(recordSchemas) as TableName[];

export interface RecordTypes {
  members: Member;
  packages: Package;
  revenues: Revenue;
  payrolls: Payroll;
  attendance: Attendance;
  settings: Settings;
  lessons: Lesson;
  exercises: Exercise;
}
export type AnyRecord = RecordTypes[TableName];

/** Phần dữ liệu do người dùng nhập, không gồm các cột kỹ thuật. */
export type Draft<T> = Omit<T, 'updatedAt' | 'deleted' | 'dirty'>;

export const SETTINGS_ID = 'settings';

export const DEFAULT_SETTINGS: Draft<Settings> = {
  id: SETTINGS_ID,
  defaultRate: 0.3,
  warnDays: 2,
  warnSessions: 2,
  shifts: [
    { id: 'ca-lo', name: 'Ca lỡ', start: '17:30', end: '18:45' },
    { id: 'ca-toi', name: 'Ca tối', start: '19:00', end: '20:15' },
  ],
  weekFocus: DEFAULT_WEEK_FOCUS,
};

export function attendanceId(date: string, memberId: string): string {
  return `${date}_${memberId}`;
}
