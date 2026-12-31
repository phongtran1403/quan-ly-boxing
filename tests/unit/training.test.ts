import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Exercise, type Lesson } from '../../src/domain/schema';
import {
  daysOfFocus,
  exerciseAsLines,
  focusesOf,
  focusOn,
  formatWeek,
  formatWeekDates,
  groupByWeek,
  lessonId,
  matchesExercise,
  mentionsTechnique,
  nextFreeWeek,
  parseLesson,
  summarizeLesson,
  trainingWeekOf,
  weeksIn,
  weekStart,
} from '../../src/domain/training';
import { parseTraining } from '../../src/excel/parseTraining';
import { sheet } from './builders';

const meta = { updatedAt: 1, deleted: 0, dirty: 0 } as const;
const { weekFocus } = DEFAULT_SETTINGS;

function lesson(month: string, week: number, focus: string, order = 0): Lesson {
  return { ...meta, id: lessonId({ month, week }, focus), month, week, focus, order, content: 'x' };
}

function exercise(patch: Partial<Exercise> = {}): Exercise {
  return {
    ...meta,
    id: 'x1',
    kind: 'pair',
    title: 'Đánh rồi né',
    group: 'Phản xạ',
    equipment: '',
    level: 'easy',
    description: '',
    order: 0,
    ...patch,
  };
}

describe('tuần dạy', () => {
  it('tính tuần theo ngày thứ tư', () => {
    expect(trainingWeekOf('2026-12-30')).toEqual({ month: '2026-12', week: 5 });
    // Thứ sáu 01/01 vẫn thuộc tuần cuối tháng 12; thứ hai 30/11 đã sang tuần đầu tháng 12.
    expect(trainingWeekOf('2027-01-01')).toEqual({ month: '2026-12', week: 5 });
    expect(trainingWeekOf('2026-11-30')).toEqual({ month: '2026-12', week: 1 });
  });

  it('mọi ngày trong năm đều quay về đúng tuần chứa nó', () => {
    for (let day = 0; day < 400; day += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
      const week = trainingWeekOf(date);
      const start = weekStart(week);
      expect(start <= date && week.week <= weeksIn(week.month)).toBe(true);
      expect(trainingWeekOf(start)).toEqual(week);
    }
  });

  it('đếm số tuần của tháng', () => {
    expect(weeksIn('2026-12')).toBe(5);
    expect(weeksIn('2026-11')).toBe(4);
  });

  it('ghi tên tuần và ngày', () => {
    const week = { month: '2026-12', week: 5 };
    expect(formatWeek(week)).toBe('Tuần 5 tháng 12/2026');
    expect(formatWeekDates(week)).toBe('28/12–03/01');
  });
});

describe('nội dung theo thứ', () => {
  it('tra nội dung của ngày và các thứ của nội dung', () => {
    expect(focusOn('2026-12-31', weekFocus)).toBe('Sức mạnh');
    expect(focusOn('2027-01-03', weekFocus)).toBe('');
    expect(focusesOf(weekFocus)).toEqual(['Sức mạnh', 'Tốc độ', 'Kỹ thuật']);
    expect(daysOfFocus('sức mạnh ', weekFocus)).toBe('T2, T5');
  });

  it('tìm tuần trống gần nhất cho cùng nội dung', () => {
    const lessons = [lesson('2026-12', 5, 'Sức mạnh'), lesson('2027-01', 1, 'Sức mạnh')];
    expect(nextFreeWeek(lessons, 'Sức mạnh', '2026-12-31')).toEqual({ month: '2027-01', week: 2 });
    expect(nextFreeWeek(lessons, 'Tốc độ', '2026-12-31')).toEqual({ month: '2026-12', week: 5 });
  });

  it('gom theo tuần, mới nhất trước, đúng thứ tự trong tuần', () => {
    const weeks = groupByWeek([
      lesson('2026-11', 4, 'Sức mạnh'),
      lesson('2026-12', 1, 'Tốc độ', 1),
      lesson('2026-12', 1, 'Sức mạnh', 0),
    ]);
    expect(weeks.map((week) => [week.month, week.lessons.map((item) => item.focus)])).toEqual([
      ['2026-12', ['Sức mạnh', 'Tốc độ']],
      ['2026-11', ['Sức mạnh']],
    ]);
  });
});

describe('đọc chữ giáo án', () => {
  const content =
    '* Khởi động\nnhảy dây 5p\n\n*Vòng sức mạnh 2p\n1. giật tạ\n- Đội A\n+ Tech 1\n\nGiãn';

  it('nhận ra tên phần, bài và ý con', () => {
    expect(parseLesson(content)).toEqual([
      { kind: 'heading', text: 'Khởi động' },
      { kind: 'text', text: 'nhảy dây 5p' },
      { kind: 'heading', text: 'Vòng sức mạnh 2p' },
      { kind: 'numbered', text: '1. giật tạ' },
      { kind: 'heading', text: 'Đội A' },
      { kind: 'subitem', text: 'Tech 1' },
      { kind: 'text', text: 'Giãn' },
    ]);
  });

  it('tóm tắt bỏ qua khởi động và giãn', () => {
    expect(summarizeLesson(content)).toBe('Vòng sức mạnh 2p · Đội A');
    expect(summarizeLesson('* Khởi động\n- khởi động tĩnh')).toBe('');
  });

  it('chỉ báo có Tech khi nhắc tới bài, không phải tech sparring', () => {
    expect(mentionsTechnique('ôn Technique 1 và 2')).toBe(true);
    expect(mentionsTechnique('tech sparring 3p, techsparring')).toBe(false);
  });

  it('viết bài trong thư viện thành dòng giáo án', () => {
    expect(exerciseAsLines(exercise())).toBe('- Đánh rồi né');
    expect(exerciseAsLines(exercise({ description: 'A đánh 1' }))).toBe('- Đánh rồi né: A đánh 1');
    expect(exerciseAsLines(exercise({ description: 'A: 1\nB: né' }))).toBe(
      '- Đánh rồi né\n+ A: 1\n+ B: né',
    );
  });

  it('tìm bài không cần dấu, theo cả loại và độ khó', () => {
    expect(matchesExercise(exercise(), 'danh roi')).toBe(true);
    expect(matchesExercise(exercise(), 'tap cap 2')).toBe(true);
    expect(matchesExercise(exercise(), 'kho')).toBe(false);
  });
});

// Nội dung dưới đây là dữ liệu giả, dựng theo đúng bố cục của file giáo án thật.
describe('nhập file giáo án', () => {
  const HEAD = ['Tuần-Tháng', 'Nội dung', 'Mô tả'];
  const PLAN = sheet('Bài tập', [
    ['Học viên'],
    ['T2', 'T3'],
    ['Khoẻ', 'Nhanh'],
    ['- 20p tạ', null],
    ['Tuần 1 - nền'],
    [null, 'Dặn thêm'],
    [],
    ['Ngày thường', null, 'Kỹ thuật'],
    ['Khởi động', 5, 'Khởi động', 5],
    ['Đấm bao', 20],
    ['Tổng (Phút)', 25],
    [],
    ['Chú ý khi cho học viên đấu tập', null, ...HEAD, null, ...HEAD, null, ...HEAD],
    [
      '1. Nhẹ\n2. Vừa',
      null,
      ...['T4- tháng 12', null, '* Khởi động\n\n\n\n1. tạ"'],
      null,
      ...['T4-Tháng 12', 'Sức mạnh', '"* Vòng tạ'],
      null,
      ...['T1- tháng 11', 'Sức mạnh', '* Bao cát'],
    ],
    [
      null,
      null,
      ...[null, 'Tốc độ', '* Khởi động'],
      null,
      ...[null, 'Tốc độ', null],
      null,
      ...[null, 'Tốc độ', 'gọi "hiệu lệnh" rồi đánh'],
    ],
  ]);

  const read = () => {
    const data = parseTraining(
      [
        PLAN,
        sheet('Technique', [
          ['Số', 'Technical', null, 'Mô phỏng', 'Cách sử dụng'],
          [1, '1 +2 + né', null, '1+2', 'Lúc đối thủ lùi'],
        ]),
        sheet('Tập cặp 3', [
          [null, 'Loại bài tập', 'Bài tập', 'Phương pháp tập', 'Độ khó'],
          [null, 'Nhóm một', 'Bài A', 'A đánh\nB đỡ', 'Dễ'],
          [null, null, 'Bài B', 'Đổi vai', 'Khó'],
        ]),
        sheet('Bài tập sức mạnh', [
          ['Tạ', null, null, 'Lốp'],
          ['vai', 'đẩy tạ', 'xoay tạ', 'nâng lốp'],
        ]),
        sheet('Giãn cặp', [['1. Đứng ngang nhau ( sườn )'], [], ['2. Kéo tay']]),
        sheet('Lớp nhí', [
          ['Tuần', 1, 2],
          ['Nội dung', 'Tư thế', 'Phản xạ'],
        ]),
        sheet('Để sau', []),
      ],
      '2027-01-10',
    );
    if (!data) throw new Error('Không đọc được file giáo án.');
    return data;
  };

  it('tách hai khối ghi trùng tuần và suy ra năm', () => {
    expect(read().lessons.map(({ id, focus, content }) => [id, focus, content])).toEqual([
      ['2026-12_5_sucmanh', 'Sức mạnh', '* Khởi động\n\n1. tạ'],
      ['2026-12_5_tocdo', 'Tốc độ', '* Khởi động'],
      ['2026-12_4_sucmanh', 'Sức mạnh', '* Vòng tạ'],
      ['2026-11_1_sucmanh', 'Sức mạnh', '* Bao cát'],
      ['2026-11_1_tocdo', 'Tốc độ', 'gọi "hiệu lệnh" rồi đánh'],
    ]);
  });

  it('lùi một năm khi đi từ tháng 1 sang tháng 12', () => {
    const block = (label: string) => [label, 'Sức mạnh', '* Vòng tạ'];
    const plan = sheet('Bài tập', [
      [...HEAD, ...HEAD],
      [...block('T1-Tháng 1'), ...block('T4-Tháng 12')],
    ]);
    const months = parseTraining([plan], '2027-01-10')?.lessons.map((item) => item.month);
    expect(months).toEqual(['2027-01', '2026-12']);
  });

  it('báo chỗ thiếu, trùng và sheet trống', () => {
    expect(read().warnings).toEqual([
      '1 tuần bỏ trống ô "Nội dung"; ứng dụng điền theo dòng tương ứng của các tuần khác.',
      'Có hai khối cùng ghi "T4- tháng 12"; khối bên trái được nhập thành Tuần 5 tháng 12/2026.',
      'Tuần 5 tháng 12/2026: phần Tốc độ mới chỉ có khởi động, có thể đang soạn dở.',
      'Tuần 4 tháng 12/2026: phần Tốc độ chưa có nội dung nên không được nhập.',
      'Sheet "Để sau" đang trống.',
    ]);
  });

  it('đọc thư viện bài tập và các ghi chú', () => {
    const rows = read().exercises.map((item) =>
      [item.kind, item.group, item.equipment, item.level, item.title, item.description].join('|'),
    );
    expect(rows).toEqual([
      'guide||||Khung tuần của học viên|* T2: Khoẻ\n- 20p tạ\n* T3: Nhanh',
      'guide||||Trọng tâm từng tuần trong tháng|- Tuần 1 - nền\n- Dặn thêm',
      'guide||||Thời lượng buổi thường|- Khởi động: 5 phút\n- Đấm bao: 20 phút\nTổng 25 phút',
      'guide||||Thời lượng buổi kỹ thuật|- Khởi động: 5 phút\nTổng 5 phút',
      'guide||||Chú ý khi cho học viên đấu tập|1. Nhẹ\n2. Vừa',
      'technique||||Tech 1|1 + 2 + né',
      'combo||||1 + 2|Lúc đối thủ lùi',
      'trio|Nhóm một||easy|Bài A|A đánh\nB đỡ',
      'trio|Nhóm một||hard|Bài B|Đổi vai',
      'strength|Vai|Tạ||Đẩy tạ|',
      'strength|Vai|Tạ||Xoay tạ|',
      'strength|Vai|Lốp||Nâng lốp|',
      'stretch||||Đứng ngang nhau|Giãn sườn',
      'stretch||||Kéo tay|',
      'guide||||Lớp nhí: nội dung từng tuần|- Tuần 1: Tư thế\n- Tuần 2: Phản xạ',
    ]);
  });

  it('nhập lại cùng file cho đúng các mã cũ', () => {
    const ids = (data: ReturnType<typeof read>) =>
      [...data.lessons, ...data.exercises].map((item) => item.id);
    expect(ids(read())).toEqual(ids(read()));
    expect(new Set(ids(read())).size).toBe(ids(read()).length);
  });

  it('bỏ qua file không liên quan', () => {
    expect(parseTraining([sheet('Khác', [['Cột lạ']])], '2027-01-10')).toBeNull();
  });
});
