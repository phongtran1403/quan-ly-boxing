import { WEEKDAYS, weekdayShort, type Weekday } from './dates';
import type { Schedule, Shift } from './schema';
import { stripDiacritics } from './text';

export interface ParsedSchedule {
  schedule: Schedule;
  /** Nguyên văn khi không quy về thứ và giờ được. */
  note: string;
}

const TOKEN =
  /(?<hour>\d{1,2})\s*h\s*(?<minute>\d{2})?|(?<full>full\s*tuan)|(?<sunday>cn|chu\s*nhat)|(?:thu|t)?\s*(?<day>[2-7])(?!\d|\s*h)/g;

/**
 * Đọc cột "Thời gian tập": "T2 4 6 17h30", "Full tuần 17h30", "T2, T4, T6 7h CN 19h"…
 * Một mốc giờ áp cho mọi thứ đứng ngay trước nó.
 */
export function parseSchedule(raw: string): ParsedSchedule {
  const text = stripDiacritics(raw).toLowerCase().trim();
  if (!text) return { schedule: {}, note: '' };
  const unparsed: ParsedSchedule = { schedule: {}, note: raw.trim() };

  // Còn chữ không hiểu ("buổi linh hoạt", "chiều") thì giữ nguyên văn, không đoán.
  if (/[a-z]/.test(text.replace(TOKEN, ' '))) return unparsed;

  const schedule: Schedule = {};
  let pending: Weekday[] = [];
  for (const { groups } of text.matchAll(TOKEN)) {
    if (!groups) continue;
    if (groups.hour) {
      const hour = Number(groups.hour);
      const minute = Number(groups.minute ?? 0);
      if (hour > 23 || minute > 59 || pending.length === 0) return unparsed;
      const time = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      for (const day of pending) schedule[`${day}`] = time;
      pending = [];
    } else if (groups.full) pending.push(2, 3, 4, 5, 6, 7);
    else if (groups.sunday) pending.push(8);
    else if (groups.day) pending.push(Number(groups.day) as Weekday);
  }
  return pending.length > 0 || Object.keys(schedule).length === 0
    ? unparsed
    : { schedule, note: '' };
}

export function scheduledDays(schedule: Schedule): Weekday[] {
  return WEEKDAYS.filter((day) => schedule[`${day}`] !== undefined);
}

export function formatClock(time: string): string {
  const [hour, minute] = time.split(':');
  return `${Number(hour)}h${minute === '00' ? '' : minute}`;
}

/** "T2 4 6 17h30"; giờ khác nhau thì ghi từng nhóm "T2 4 6 7h, CN 19h". */
export function formatSchedule(schedule: Schedule, note = ''): string {
  const groups = new Map<string, Weekday[]>();
  for (const day of scheduledDays(schedule)) {
    const time = schedule[`${day}`] as string;
    groups.set(time, [...(groups.get(time) ?? []), day]);
  }
  const text = [...groups]
    .map(([time, days]) => {
      const isFullWeek = [2, 3, 4, 5, 6, 7].every((day) => days.includes(day as Weekday));
      const label = isFullWeek
        ? days.includes(8)
          ? 'Cả tuần + CN'
          : 'Cả tuần'
        : days
            .map((day, index) => (index === 0 || day === 8 ? weekdayShort(day) : String(day)))
            .join(' ');
      return `${label} ${formatClock(time)}`;
    })
    .join(', ');
  return [text, note].filter(Boolean).join(' · ');
}

function minutes(time: string): number {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  return hour * 60 + minute;
}

const MAX_SHIFT_GAP_MINUTES = 60;

/** Ca có giờ bắt đầu gần nhất, lệch không quá 60 phút (17h và 17h31 đều thuộc ca 17h30). */
export function shiftFor(time: string, shifts: readonly Shift[]): Shift | null {
  let best: Shift | null = null;
  let bestGap = MAX_SHIFT_GAP_MINUTES + 1;
  for (const shift of shifts) {
    const gap = Math.abs(minutes(time) - minutes(shift.start));
    if (gap < bestGap) {
      best = shift;
      bestGap = gap;
    }
  }
  return best;
}
