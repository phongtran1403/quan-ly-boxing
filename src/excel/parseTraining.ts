import { monthOf, shiftMonth, type ISODate, type MonthKey } from '../domain/dates';
import type { Draft, Exercise, Lesson } from '../domain/schema';
import { searchable } from '../domain/text';
import {
  formatWeek,
  lessonId,
  summarizeLesson,
  weeksIn,
  type TrainingWeek,
} from '../domain/training';
import { number, stableId, text, type Row } from './cells';
import type { Cell, Sheet } from './readXlsx';

export interface TrainingData {
  lessons: Draft<Lesson>[];
  exercises: Draft<Exercise>[];
  /** Chỗ trong file thiếu hoặc mâu thuẫn, để người dùng tự kiểm tra. */
  warnings: string[];
}

function key(cell: Cell | undefined): string {
  return searchable(text(cell));
}

function oneLine(cell: Cell | undefined): string {
  return text(cell).replace(/\s+/g, ' ');
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Bỏ dấu ngoặc kép lẻ sót lại khi dán vào Excel, khoảng trắng cuối dòng và dòng trống thừa. */
function cleanText(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      const isUnbalanced = trimmed.split('"').length % 2 === 0;
      return isUnbalanced ? trimmed.replace(/^"|"$/, '').trim() : trimmed;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function findCell(sheet: Sheet, label: string): { row: number; column: number } | null {
  for (const [row, cells] of sheet.rows.entries()) {
    const column = cells.findIndex((cell) => key(cell) === label);
    if (column >= 0) return { row, column };
  }
  return null;
}

/** Gom bài tập, tự đặt mã và thứ tự. Bài trùng hẳn nội dung chỉ lấy một lần. */
class Library {
  readonly items: Draft<Exercise>[] = [];
  private readonly seen = new Set<string>();

  add(item: Pick<Exercise, 'kind' | 'title'> & Partial<Draft<Exercise>>): void {
    if (!item.title) return;
    const { kind, title, group = '', equipment = '', level = '', description = '' } = item;
    const id = stableId('x', kind, group, equipment, title);
    if (this.seen.has(id)) return;
    this.seen.add(id);
    const order = this.items.length;
    this.items.push({ id, kind, title, group, equipment, level, description, order });
  }

  guide(title: string, lines: readonly string[]): void {
    if (lines.length > 0) this.add({ kind: 'guide', title, description: lines.join('\n') });
  }
}

/* --- Giáo án từng tuần --- */

const WEEK_HEADER = 'tuan-thang';

/** "T4- tháng 12" → tuần 4, tháng 12. */
function parseWeekLabel(label: string): { week: number; month: number } | null {
  const match = /^t(?:uan)?\s*(\d)\s*[-/]?\s*t(?:hang)?\s*(\d{1,2})$/.exec(searchable(label));
  const week = Number(match?.[1]);
  const month = Number(match?.[2]);
  return week >= 1 && month >= 1 && month <= 12 ? { week, month } : null;
}

interface WeekBlock extends TrainingWeek {
  label: string;
  rows: { focus: string; content: string; order: number }[];
}

/** File chỉ ghi "tháng 12", không ghi năm: lấy lần gần nhất, rồi lùi dần theo các khối kế tiếp. */
function monthKeyFor(month: number, previous: MonthKey | null, today: ISODate): MonthKey {
  const latest = shiftMonth(monthOf(today), 1);
  const [year = 0, previousMonth = 0] = (previous ?? latest).split('-').map(Number);
  let guess = year;
  if (previous === null) guess = month > previousMonth ? year - 1 : year;
  else if (month - previousMonth > 6) guess = year - 1;
  else if (previousMonth - month > 6) guess = year + 1;
  return `${guess}-${String(month).padStart(2, '0')}`;
}

/** Mỗi tuần là một khối ba cột "Tuần-Tháng | Nội dung | Mô tả", tuần mới nằm bên trái. */
function readWeekBlocks(sheet: Sheet, today: ISODate, warnings: string[]): WeekBlock[] {
  const headerAt = sheet.rows.findIndex((row) => row.some((cell) => key(cell) === WEEK_HEADER));
  if (headerAt < 0) return [];
  const header = sheet.rows[headerAt] ?? [];
  const body = sheet.rows.slice(headerAt + 1);
  const starts = Array.from(header.keys()).filter((column) => key(header[column]) === WEEK_HEADER);
  /** Tên nội dung thường dùng ở một dòng, để điền cho khối bỏ trống ô này. */
  const usualFocus = (row: Row) => starts.map((start) => oneLine(row[start + 1])).find(Boolean);

  const blocks: WeekBlock[] = [];
  const unnamed = new Set<string>();
  for (const start of starts) {
    let current: WeekBlock | null = null;
    for (const [position, row] of body.entries()) {
      const label = oneLine(row[start]);
      if (label) {
        const parsed = parseWeekLabel(label);
        if (!parsed) warnings.push(`Không hiểu tuần "${label}" nên khối này không được nhập.`);
        current = parsed && {
          label,
          week: parsed.week,
          month: monthKeyFor(parsed.month, blocks.at(-1)?.month ?? null, today),
          rows: [],
        };
        if (current) blocks.push(current);
      }
      if (!current) continue;
      const content = cleanText(text(row[start + 2]));
      const named = oneLine(row[start + 1]);
      const focus = named || (content && usualFocus(row)) || '';
      if (!focus) continue;
      if (!named) unnamed.add(`${start}`);
      current.rows.push({ focus: capitalize(focus), content, order: position });
    }
  }
  if (unnamed.size > 0)
    warnings.push(
      `${unnamed.size} tuần bỏ trống ô "Nội dung"; ứng dụng điền theo dòng tương ứng của các tuần khác.`,
    );
  return blocks;
}

/** Hai khối ghi cùng một tuần: khối bên trái mới hơn nên được hiểu là tuần kế tiếp, nếu còn trống. */
function separateDuplicates(blocks: WeekBlock[], warnings: string[]): WeekBlock[] {
  const taken = new Set<string>();
  const kept: WeekBlock[] = [];
  for (const block of [...blocks].reverse()) {
    const { month, week, label } = block;
    const isFree = (value: number) => !taken.has(`${month}_${value}`);
    const next = isFree(week) ? week : week + 1;
    if (!isFree(next) || (next !== week && next > weeksIn(month))) {
      warnings.push(`Có hai khối cùng ghi "${label}"; chỉ nhập khối bên phải.`);
      continue;
    }
    if (next !== week)
      warnings.push(
        `Có hai khối cùng ghi "${label}"; khối bên trái được nhập thành ${formatWeek({ month, week: next })}.`,
      );
    taken.add(`${month}_${next}`);
    kept.unshift({ ...block, week: next });
  }
  return kept;
}

function parseLessons(sheet: Sheet, today: ISODate, output: TrainingData): void {
  const { warnings } = output;
  for (const block of separateDuplicates(readWeekBlocks(sheet, today, warnings), warnings)) {
    const name = formatWeek(block);
    for (const { focus, content, order } of block.rows) {
      if (!content) {
        warnings.push(`${name}: phần ${focus} chưa có nội dung nên không được nhập.`);
        continue;
      }
      if (!summarizeLesson(content))
        warnings.push(`${name}: phần ${focus} mới chỉ có khởi động, có thể đang soạn dở.`);
      const { month, week } = block;
      output.lessons.push({ id: lessonId(block, focus), month, week, focus, content, order });
    }
  }
}

/* --- Khung buổi tập và lưu ý, giữ thành các ghi chú --- */

function parseFrames(sheet: Sheet, library: Library): void {
  const row = (index: number): Row => sheet.rows[index] ?? [];

  const students = findCell(sheet, 'hoc vien');
  if (students && key(row(students.row + 1)[students.column]) === 't2') {
    const [days, focuses, details] = [1, 2, 3].map((offset) => row(students.row + offset));
    library.guide(
      'Khung tuần của học viên',
      (days ?? []).flatMap((day, column) => {
        const focus = oneLine(focuses?.[column]);
        if (!text(day) || !focus) return [];
        const detail = cleanText(text(details?.[column]));
        return [`* ${text(day)}: ${focus}`, ...(detail ? [detail] : [])];
      }),
    );

    // Dòng kế tiếp ghi trọng tâm từng tuần, dòng dưới nữa là lời dặn thêm.
    library.guide(
      'Trọng tâm từng tuần trong tháng',
      [4, 5].flatMap((offset) =>
        row(students.row + offset)
          .map(oneLine)
          .filter(Boolean)
          .map((line) => `- ${line}`),
      ),
    );
  }

  const coach = findCell(sheet, 'hlv');
  if (coach) {
    const contents = row(coach.row + 2);
    library.guide(
      'Khung buổi tập của HLV',
      row(coach.row + 1).flatMap((cell, column) =>
        text(cell) && text(contents[column])
          ? [`- ${text(cell)}: ${oneLine(contents[column])}`]
          : [],
      ),
    );
  }

  parseTimings(sheet, 'ngay thuong', 'Thời lượng buổi thường', library);
  parseTimings(sheet, 'ky thuat', 'Thời lượng buổi kỹ thuật', library);

  const caution = findCell(sheet, 'chu y khi cho hoc vien dau tap');
  if (caution)
    library.guide(
      'Chú ý khi cho học viên đấu tập',
      [cleanText(text(row(caution.row + 1)[caution.column]))].filter(Boolean),
    );
}

/** Bảng "phần của buổi tập | số phút", kết thúc ở dòng tổng. */
function parseTimings(sheet: Sheet, label: string, title: string, library: Library): void {
  const start = findCell(sheet, label);
  if (!start || number(sheet.rows[start.row + 1]?.[start.column + 1]) === null) return;
  const lines: string[] = [];
  let total = 0;
  for (const row of sheet.rows.slice(start.row + 1)) {
    const name = oneLine(row[start.column]);
    const minutes = number(row[start.column + 1]);
    if (searchable(oneLine(row[0])).startsWith('tong')) break;
    if (!name || minutes === null) continue;
    total += minutes;
    lines.push(`- ${name}: ${minutes} phút`);
  }
  library.guide(title, [...lines, `Tổng ${total} phút`]);
}

function parseKids(sheet: Sheet, library: Library): void {
  const [weeks = [], contents = []] = sheet.rows;
  if (key(weeks[0]) !== 'tuan' || key(contents[0]) !== 'noi dung') return;
  library.guide(
    `${sheet.name.trim()}: nội dung từng tuần`,
    weeks.flatMap((cell, column) => {
      const week = number(cell);
      return week !== null && text(contents[column])
        ? [`- Tuần ${week}: ${oneLine(contents[column])}`]
        : [];
    }),
  );
  parseTimings(sheet, 'giao an tap luyen', `${sheet.name.trim()}: thời lượng buổi tập`, library);
}

/* --- Thư viện bài tập --- */

/** "1+2 +3B" → "1 + 2 + 3B" */
function spaceOut(combo: string): string {
  return combo
    .replace(/\s*\+\s*/g, ' + ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

function parseTechniques(sheet: Sheet, library: Library): void {
  const [header = [], ...rows] = sheet.rows;
  const labels = Array.from(header, key);
  const technique = labels.indexOf('technical');
  const combo = labels.indexOf('mo phong');
  if (technique > 0)
    for (const row of rows) {
      const index = number(row[technique - 1]);
      const description = spaceOut(oneLine(row[technique]));
      if (index !== null && description)
        library.add({ kind: 'technique', title: `Tech ${index}`, description });
    }
  if (combo >= 0)
    for (const row of rows)
      library.add({
        kind: 'combo',
        title: spaceOut(oneLine(row[combo])),
        description: oneLine(row[combo + 1]),
      });
}

const LEVEL_NAMES: Record<string, Exercise['level']> = {
  de: 'easy',
  'trung binh': 'medium',
  kho: 'hard',
};

function parseDrills(sheet: Sheet, library: Library): void {
  const [header = [], ...rows] = sheet.rows;
  const labels = Array.from(header, key);
  const title = labels.indexOf('bai tap');
  const method = labels.indexOf('phuong phap tap');
  if (title < 0 || method < 0) return;
  const groupAt = labels.indexOf('loai bai tap');
  const levelAt = labels.indexOf('do kho');
  let group = '';
  for (const row of rows) {
    // Ô loại bài tập được gộp cho cả nhóm nên chỉ có chữ ở dòng đầu nhóm.
    group = oneLine(row[groupAt]) || group;
    library.add({
      kind: /3/.test(sheet.name) ? 'trio' : 'pair',
      title: oneLine(row[title]),
      group,
      level: LEVEL_NAMES[key(row[levelAt])] ?? '',
      description: cleanText(text(row[method])),
    });
  }
}

/** Bảng nhóm cơ × dụng cụ; ô tiêu đề dụng cụ được gộp nên trải sang phải tới dụng cụ kế tiếp. */
function parseStrength(sheet: Sheet, library: Library): void {
  if (!searchable(sheet.name).includes('suc manh')) return;
  const [header = [], ...rows] = sheet.rows;
  for (const row of rows) {
    const group = capitalize(oneLine(row[0]));
    if (!group) continue;
    let equipment = oneLine(header[0]);
    Array.from(row).forEach((cell, column) => {
      // Tên dụng cụ hiện thành nút lọc nên sửa luôn lỗi gõ có trong file gốc.
      equipment = oneLine(header[column]).replace('Khôg', 'không') || equipment;
      if (column === 0) return;
      const [title = '', ...details] = cleanText(text(cell)).split('\n');
      library.add({
        kind: 'strength',
        title: capitalize(title),
        group,
        equipment,
        description: details.map(capitalize).join('\n'),
      });
    });
  }
}

/** "1. Đứng ngang nhau (sườn và xô)" → tên động tác và nhóm cơ được giãn. */
function parseStretches(sheet: Sheet, library: Library): void {
  if (!searchable(sheet.name).startsWith('gian')) return;
  for (const row of sheet.rows) {
    const match = /^(?:\d+\.\s*)?(.+?)\s*(?:\(\s*([^()]+?)\s*\))?$/.exec(oneLine(row[0]));
    const [, title = '', target = ''] = match ?? [];
    library.add({
      kind: 'stretch',
      title: capitalize(title),
      description: target && capitalize(/^giãn/i.test(target) ? target : `giãn ${target}`),
    });
  }
}

/** Đọc file giáo án và bài tập. null = file không có phần nào thuộc loại này. */
export function parseTraining(sheets: readonly Sheet[], today: ISODate): TrainingData | null {
  const output: TrainingData = { lessons: [], exercises: [], warnings: [] };
  const library = new Library();
  for (const sheet of sheets) {
    parseLessons(sheet, today, output);
    parseFrames(sheet, library);
    parseKids(sheet, library);
    parseTechniques(sheet, library);
    parseDrills(sheet, library);
    parseStrength(sheet, library);
    parseStretches(sheet, library);
  }
  output.exercises = library.items;
  if (output.lessons.length === 0 && output.exercises.length === 0) return null;

  for (const sheet of sheets)
    if (!sheet.rows.some((row) => row.some((cell) => text(cell))))
      output.warnings.push(`Sheet "${sheet.name}" đang trống.`);
  return output;
}
