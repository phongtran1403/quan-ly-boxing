/** Ngày dạng 'YYYY-MM-DD', luôn theo giờ địa phương của máy, so sánh được bằng < và >. */
export type ISODate = string;
/** Tháng dạng 'YYYY-MM'. */
export type MonthKey = string;

const DAY_MS = 86_400_000;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function toUtc(date: ISODate): number {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function fromUtc(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function toISODate(date: Date): ISODate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function today(): ISODate {
  return toISODate(new Date());
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** Cộng tháng, giữ nguyên ngày; 31/01 + 1 tháng = 28/02 (hoặc 29/02). */
export function addMonths(date: ISODate, months: number): ISODate {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(year, month - 1 + months, Math.min(day, lastDay)));
}

/** Số ngày từ `from` đến `to` (âm nếu `to` ở trước). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function monthOf(date: ISODate): MonthKey {
  return date.slice(0, 7);
}

export function shiftMonth(month: MonthKey, delta: number): MonthKey {
  return monthOf(addMonths(`${month}-01`, delta));
}

export function daysInMonth(month: MonthKey): number {
  return daysBetween(`${month}-01`, `${shiftMonth(month, 1)}-01`);
}

/** Thứ theo cách gọi Việt Nam: 2 = Thứ hai … 7 = Thứ bảy, 8 = Chủ nhật. */
export type Weekday = 2 | 3 | 4 | 5 | 6 | 7 | 8;
export const WEEKDAYS: readonly Weekday[] = [2, 3, 4, 5, 6, 7, 8];

export function weekdayOf(date: ISODate): Weekday {
  const day = new Date(toUtc(date)).getUTCDay();
  return (day === 0 ? 8 : day + 1) as Weekday;
}

export function weekdayShort(day: Weekday): string {
  return day === 8 ? 'CN' : `T${day}`;
}

export function weekdayLong(day: Weekday): string {
  return day === 8 ? 'Chủ nhật' : `Thứ ${['hai', 'ba', 'tư', 'năm', 'sáu', 'bảy'][day - 2]}`;
}

export function formatDate(date: ISODate | null): string {
  if (!date) return '';
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

export function formatDayMonth(date: ISODate): string {
  const [, month, day] = date.split('-');
  return `${day}/${month}`;
}

export function formatMonth(month: MonthKey): string {
  const [year, value] = month.split('-');
  return `Tháng ${Number(value)}/${year}`;
}

/** Số ngày đến sinh nhật kế tiếp (0 = hôm nay). Sinh 29/02 được tính vào 28/02 ở năm thường. */
export function daysUntilBirthday(birthday: ISODate, from: ISODate): number {
  const age = Number(from.slice(0, 4)) - Number(birthday.slice(0, 4));
  const thisYear = addMonths(birthday, age * 12);
  const next = thisYear < from ? addMonths(birthday, (age + 1) * 12) : thisYear;
  return daysBetween(from, next);
}

export function ageOn(birthday: ISODate, on: ISODate): number {
  const years = Number(on.slice(0, 4)) - Number(birthday.slice(0, 4));
  return addMonths(birthday, years * 12) > on ? years - 1 : years;
}
