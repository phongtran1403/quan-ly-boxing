import { groupBy } from './collections';
import {
  addDays,
  formatDayMonth,
  monthOf,
  shiftMonth,
  weekdayOf,
  weekdayShort,
  WEEKDAYS,
  type ISODate,
  type MonthKey,
} from './dates';
import type { Exercise, Lesson, Settings } from './schema';
import { searchable } from './text';

/** Một tuần dạy, gọi theo kiểu "Tuần 4 tháng 12". */
export interface TrainingWeek {
  month: MonthKey;
  week: number;
}

type WeekFocus = Settings['weekFocus'];

/** Tuần vắt qua hai tháng được tính cho tháng chứa ngày thứ tư. */
export function trainingWeekOf(date: ISODate): TrainingWeek {
  const wednesday = addDays(date, 4 - weekdayOf(date));
  return { month: monthOf(wednesday), week: Math.ceil(Number(wednesday.slice(8)) / 7) };
}

/** Ngày thứ hai của tuần. */
export function weekStart({ month, week }: TrainingWeek): ISODate {
  const first: ISODate = `${month}-01`;
  const toWednesday = (4 - weekdayOf(first) + 7) % 7;
  return addDays(first, toWednesday + (week - 1) * 7 - 2);
}

export function weeksIn(month: MonthKey): number {
  return trainingWeekOf(addDays(weekStart({ month: shiftMonth(month, 1), week: 1 }), -1)).week;
}

export function formatWeek({ month, week }: TrainingWeek): string {
  const [year, value] = month.split('-');
  return `Tuần ${week} tháng ${Number(value)}/${year}`;
}

export function formatWeekDates(week: TrainingWeek): string {
  const start = weekStart(week);
  return `${formatDayMonth(start)}–${formatDayMonth(addDays(start, 6))}`;
}

/** Khoá so khớp nội dung: "Sức mạnh" = "sức mạnh ". */
export function focusKey(focus: string): string {
  return searchable(focus).replace(/[^a-z0-9]+/g, '');
}

/** Mỗi tuần có một giáo án cho mỗi nội dung, nên soạn trên hai máy cũng không bị nhân đôi. */
export function lessonId({ month, week }: TrainingWeek, focus: string): string {
  return `${month}_${week}_${focusKey(focus)}`;
}

export function focusOn(date: ISODate, weekFocus: WeekFocus): string {
  return weekFocus[`${weekdayOf(date)}`]?.trim() ?? '';
}

/** Các nội dung trong tuần theo thứ tự thứ hai → chủ nhật, không lặp. */
export function focusesOf(weekFocus: WeekFocus): string[] {
  const byKey = new Map<string, string>();
  for (const day of WEEKDAYS) {
    const focus = weekFocus[`${day}`]?.trim();
    if (focus && !byKey.has(focusKey(focus))) byKey.set(focusKey(focus), focus);
  }
  return [...byKey.values()];
}

/** "T2, T5" */
export function daysOfFocus(focus: string, weekFocus: WeekFocus): string {
  return WEEKDAYS.filter((day) => focusKey(weekFocus[`${day}`] ?? '') === focusKey(focus))
    .map(weekdayShort)
    .join(', ');
}

/** Gom giáo án theo tuần, tuần mới nhất trước. */
export function groupByWeek<T extends TrainingWeek & { order: number }>(
  lessons: readonly T[],
): (TrainingWeek & { lessons: T[] })[] {
  const weeks = groupBy(lessons, ({ month, week }) => `${month}_${week}`);
  return [...weeks.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .flatMap(([, items]) => {
      const [first] = items;
      if (!first) return [];
      return [
        {
          month: first.month,
          week: first.week,
          lessons: [...items].sort((a, b) => a.order - b.order),
        },
      ];
    });
}

/** Tuần gần nhất, tính từ tuần này trở đi, chưa có giáo án cho nội dung đó. */
export function nextFreeWeek(
  lessons: readonly Lesson[],
  focus: string,
  today: ISODate,
): TrainingWeek {
  const taken = new Set(lessons.map((lesson) => lesson.id));
  let date = today;
  while (taken.has(lessonId(trainingWeekOf(date), focus))) date = addDays(date, 7);
  return trainingWeekOf(date);
}

export interface LessonLine {
  kind: 'heading' | 'numbered' | 'item' | 'subitem' | 'text';
  text: string;
}

/**
 * Giáo án là chữ tự do theo thói quen ghi của người dạy: "*" mở phần mới,
 * "-" hoặc số thứ tự là một bài, "+" là ý con. Dòng "-" có ý con ngay dưới cũng là tên phần.
 */
export function parseLesson(content: string): LessonLine[] {
  const lines = content
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.map((line, index) => {
    if (line.startsWith('*')) return { kind: 'heading', text: line.replace(/^\*+\s*/, '') };
    if (line.startsWith('+')) return { kind: 'subitem', text: line.replace(/^\++\s*/, '') };
    if (line.startsWith('-')) {
      const kind = lines[index + 1]?.startsWith('+') ? 'heading' : 'item';
      return { kind, text: line.replace(/^-+\s*/, '') };
    }
    return { kind: /^[a-z]?\d+\s*[.,:)]/i.test(line) ? 'numbered' : 'text', text: line };
  });
}

const ROUTINE = /^(khoi dong|lam nong|gian|nghi)/;

/** Một dòng tóm tắt để nhận ra giáo án trong danh sách, bỏ qua các phần buổi nào cũng có. */
export function summarizeLesson(content: string): string {
  const lines = parseLesson(content).filter(({ text }) => text && !ROUTINE.test(searchable(text)));
  const headings = lines.filter((line) => line.kind === 'heading');
  return (headings.length > 0 ? headings : lines.slice(0, 2)).map((line) => line.text).join(' · ');
}

/** Giáo án có nhắc tới các bài "Tech 1", "Technique 2"… (không tính "tech sparring"). */
export function mentionsTechnique(content: string): boolean {
  return /\btech(?!\s*spar)/.test(searchable(content));
}

export type ExerciseKind = Exercise['kind'];

export const EXERCISE_KINDS: Record<ExerciseKind, string> = {
  technique: 'Technique',
  combo: 'Combo',
  pair: 'Tập cặp 2',
  trio: 'Tập cặp 3',
  strength: 'Sức mạnh',
  stretch: 'Giãn cặp',
  guide: 'Ghi chú',
};

export const LEVELS: Record<Exclude<Exercise['level'], ''>, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
};

export function matchesExercise(exercise: Exercise, query: string): boolean {
  const { title, group, equipment, level, description, kind } = exercise;
  const text = [
    title,
    group,
    equipment,
    level && LEVELS[level],
    description,
    EXERCISE_KINDS[kind],
  ].join(' ');
  return searchable(text).includes(searchable(query));
}

/** Bài tập viết thành dòng để chèn vào giáo án. */
export function exerciseAsLines({ title, description }: Exercise): string {
  const details = description
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (details.length === 0) return `- ${title}`;
  if (details.length === 1) return `- ${title}: ${details[0]}`;
  return [`- ${title}`, ...details.map((line) => `+ ${line}`)].join('\n');
}
