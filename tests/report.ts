import { globSync, readFileSync } from 'node:fs';
import writeExcelFile, { type Cell } from 'write-excel-file/node';
import { MANUAL_CASES } from './manual.ts';

/**
 * `npm run test:report`: dựng bảng test case từ mọi kết quả đang có trong `ket-qua/`.
 * Mã, tên case, điều kiện và từng bước đọc thẳng từ lần chạy, nên bảng luôn khớp với mã nguồn.
 */
const OUTPUT = 'ket-qua/test-case.xlsx';

const FEATURES: Record<string, string> = {
  VT: 'Vé tích',
  CN: 'Cộng ngày hàng loạt',
  GS: 'Đồng bộ Google Sheets',
  HL: 'Hoa hồng và tài khoản của HLV',
  KC: 'Khoản chi của HLV',
  KT: 'Khoản trừ của phòng tập',
  NT: 'Xác nhận đã nhận tiền',
  PQ: 'Phân quyền',
  GD: 'Giao diện',
  DL: 'Nhập, xuất, sao lưu dữ liệu',
  GA: 'Giáo án và bài tập',
  CD: 'Cài đặt, mất mạng, lên bản mới',
  MT: 'Cài và dùng trên máy',
};
const CASE_TITLE = /^([A-Z]{2})-\d{2} /;

const PHONES = ['iPhone', 'Android'] as const;
type Phone = (typeof PHONES)[number];

/** Xếp từ xấu đến tốt: một case chạy nhiều lần thì lấy kết quả xấu nhất. */
const OUTCOMES = {
  'Không đạt': '#F4CCCC',
  'Cần máy thật': '#FFF2CC',
  Đạt: '#D9EAD3',
};
type Outcome = keyof typeof OUTCOMES;

/** Một lần chạy của một case. */
interface Run {
  title: string;
  phones: readonly Phone[];
  runsOn: string;
  outcome: Outcome;
  given: string;
  steps: string[];
  notes: string[];
}

interface PlaywrightResult {
  stats: { startTime: string };
  config: { projects: { name: Phone; metadata: { runsOn: string } }[] };
  suites: Suite[];
}
interface Suite {
  specs: {
    title: string;
    tests: {
      projectName: Phone;
      status: 'expected' | 'unexpected' | 'flaky' | 'skipped';
      annotations: { type: string; description?: string }[];
      results: { steps?: { title: string }[] }[];
    }[];
  }[];
  suites?: Suite[];
}
interface VitestResult {
  startTime: number;
  testResults: {
    assertionResults: {
      ancestorTitles: string[];
      title: string;
      status: string;
      meta: { given?: string };
    }[];
  }[];
}

const specsOf = (suite: Suite): Suite['specs'] => [
  ...suite.specs,
  ...(suite.suites ?? []).flatMap(specsOf),
];

function playwrightRuns({ config, suites }: PlaywrightResult): Run[] {
  return suites.flatMap(specsOf).flatMap(({ title, tests }) =>
    tests.map(({ projectName, status, annotations, results }) => {
      const about = (type: string) =>
        annotations.find((item) => item.type === type)?.description ?? '';
      const project = config.projects.find(({ name }) => name === projectName);
      const runsOn = project?.metadata.runsOn ?? '';
      return {
        title,
        phones: [projectName],
        runsOn,
        outcome:
          status === 'unexpected' ? 'Không đạt' : status === 'skipped' ? 'Cần máy thật' : 'Đạt',
        given: about('given'),
        steps: (results.at(-1)?.steps ?? []).map((step) => step.title),
        notes: [
          status === 'unexpected' ? `${runsOn}: không đạt` : '',
          status === 'flaky' ? `${runsOn}: chạy lại mới đạt` : '',
          about('skip'),
          about('note'),
        ],
      };
    }),
  );
}

/** Phần chạy thẳng mã, không qua màn hình: một nhóm là một case, mỗi bài trong nhóm là một bước. */
function vitestRuns({ testResults }: VitestResult): Run[] {
  const steps = testResults.flatMap((file) => file.assertionResults);
  return [...Map.groupBy(steps, (step) => step.ancestorTitles[0] ?? '')].map(([title, group]) => ({
    title,
    phones: PHONES,
    runsOn: 'Mã ghi Google Sheets, chạy ở Google chứ không ở điện thoại',
    outcome: group.every((step) => step.status === 'passed') ? 'Đạt' : 'Không đạt',
    given: group[0]?.meta.given ?? '',
    steps: group.map((step) => step.title),
    notes: [],
  }));
}

/** Các case trong một file kết quả, và lúc bắt đầu chạy. */
function readResult(path: string): { runs: Run[]; startedAt: Date } {
  const result = JSON.parse(readFileSync(path, 'utf8')) as PlaywrightResult | VitestResult;
  const runs = 'suites' in result ? playwrightRuns(result) : vitestRuns(result);
  return {
    runs: runs.filter(({ title }) => CASE_TITLE.test(title)),
    startedAt: new Date('stats' in result ? result.stats.startTime : result.startTime),
  };
}

const text = (value: string, style: object = {}): Cell => ({
  value,
  type: String,
  wrap: true,
  alignVertical: 'top',
  borderColor: '#BFBFBF',
  borderStyle: 'thin',
  ...style,
});
const heading = (value: string) =>
  text(value, { fontWeight: 'bold', backgroundColor: '#1D1613', textColor: '#FFFFFF' });
const outcomeCell = (outcome: Outcome | undefined) =>
  text(outcome ?? 'Chưa chạy', {
    align: 'center',
    backgroundColor: outcome ? OUTCOMES[outcome] : '#EEEEEE',
  });
const lines = (values: Iterable<string>) => [...new Set(values)].filter(Boolean).join('\n');

/** Viết hoa đầu câu, trừ tên riêng "iPhone". */
const capitalize = (value: string) =>
  value.startsWith('iPhone') ? value : value.charAt(0).toUpperCase() + value.slice(1);

/** Tách từng bước "làm gì → thấy gì" thành hai cột đánh số khớp nhau. */
function stepCells(steps: string[]): Cell[] {
  const parts = steps.map((step) => step.split(' → '));
  return [0, 1].map((side) =>
    text(parts.map((part, index) => `${index + 1}. ${capitalize(part[side] ?? '')}`).join('\n')),
  );
}

/** Các bảng của file Excel: cột nào rộng bao nhiêu, dòng đầu là tiêu đề. */
const toSheet = (sheet: string, columns: Record<string, number>, rows: Cell[][]) => ({
  sheet,
  stickyRowsCount: 1,
  columns: Object.values(columns).map((width) => ({ width })),
  data: [Object.keys(columns).map(heading), ...rows],
});

const results = globSync('ket-qua/**/*.json').map(readResult);
const runs = results.flatMap((result) => result.runs);
const cases = [...Map.groupBy(runs, ({ title }) => title)]
  .map(([title, group]) => {
    const [code = '', ...name] = title.split(' ');
    const worst = (phone: Phone) => {
      const seen = new Set(
        group.filter((run) => run.phones.includes(phone)).map((run) => run.outcome),
      );
      return (Object.keys(OUTCOMES) as Outcome[]).find((outcome) => seen.has(outcome));
    };
    return {
      code,
      name: name.join(' '),
      feature: FEATURES[code.slice(0, 2)] ?? '',
      given: group.find((run) => run.given)?.given ?? '',
      // Lần chạy hỏng dừng giữa chừng nên có ít bước hơn.
      steps: group.map((run) => run.steps).reduce((a, b) => (b.length > a.length ? b : a)),
      iPhone: worst('iPhone'),
      Android: worst('Android'),
      runsOn: lines(group.map((run) => run.runsOn).sort()),
      note: lines(group.flatMap((run) => run.notes)),
    };
  })
  .sort((a, b) => a.code.localeCompare(b.code));
const order = Object.values(FEATURES);
cases.sort((a, b) => order.indexOf(a.feature) - order.indexOf(b.feature));

const summary = order.map((feature) => {
  const own = cases.filter((item) => item.feature === feature);
  const passed = (phone: Phone) => own.filter((item) => item[phone] === 'Đạt').length;
  return { feature, total: own.length, iPhone: passed('iPhone'), Android: passed('Android') };
});
const sum = (key: 'total' | Phone) => summary.reduce((total, row) => total + row[key], 0);
const bold = { fontWeight: 'bold' };

/** Ô số tính bằng công thức; `value` ghi sẵn cho những chỗ xem nhanh không tự tính. */
const count = (value: number, formula: string, style: object = {}): Cell => ({
  ...(text('') as object),
  value,
  formula,
  type: Number,
  align: 'center',
  ...style,
});
/** Một cột của trang "Test case", tính từ dòng thứ hai. */
const column = (letter: string) => `'Test case'!$${letter}$2:$${letter}$${cases.length + 1}`;
const lastRow = summary.length + 1;

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const lastRun = new Date(Math.max(...results.map(({ startedAt }) => startedAt.getTime())));
const about = [
  `Sổ Boxing ${version}, thử lúc ${lastRun.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })}.`,
  `Còn ${MANUAL_CASES.length} case phải cầm điện thoại thật, ở trang "Thử trên máy thật".`,
];

const sheets = [
  toSheet('Tóm tắt', { 'Tính năng': 38, 'Số case': 12, 'iPhone đạt': 14, 'Android đạt': 14 }, [
    ...summary.map((row, index) => {
      const own = `${column('B')},$A${index + 2}`;
      return [
        text(row.feature),
        count(row.total, `COUNTIF(${own})`),
        count(row.iPhone, `COUNTIFS(${own},${column('G')},"Đạt")`),
        count(row.Android, `COUNTIFS(${own},${column('H')},"Đạt")`),
      ];
    }),
    [
      text('Tổng cộng', bold),
      count(sum('total'), `SUM(B2:B${lastRow})`, bold),
      count(sum('iPhone'), `SUM(C2:C${lastRow})`, bold),
      count(sum('Android'), `SUM(D2:D${lastRow})`, bold),
    ],
    [],
    ...about.map((line) => [{ value: line }]),
  ]),
  toSheet(
    'Test case',
    {
      Mã: 8,
      'Tính năng': 20,
      'Tình huống': 34,
      'Chuẩn bị': 34,
      'Các bước': 48,
      'Kết quả mong đợi': 52,
      iPhone: 14,
      Android: 14,
      'Chạy trên': 34,
      'Ghi chú': 28,
    },
    cases.map((item) => [
      text(item.code, bold),
      text(item.feature),
      text(item.name),
      text(item.given),
      ...stepCells(item.steps),
      outcomeCell(item.iPhone),
      outcomeCell(item.Android),
      text(item.runsOn),
      text(item.note),
    ]),
  ),
  toSheet(
    'Thử trên máy thật',
    {
      Mã: 8,
      'Tình huống': 34,
      'Máy cần thử': 20,
      'Chuẩn bị': 34,
      'Các bước': 48,
      'Kết quả mong đợi': 52,
      'iPhone: ghi Đạt hoặc Không đạt': 18,
      'Android: ghi Đạt hoặc Không đạt': 18,
    },
    MANUAL_CASES.map(({ title, phones, given, steps }) => {
      const [code = '', ...name] = title.split(' ');
      return [
        text(code, bold),
        text(name.join(' ')),
        text(phones),
        text(given),
        ...stepCells(steps),
        text(''),
        text(phones === 'iPhone' ? 'Không cần' : ''),
      ];
    }),
  ),
];
await writeExcelFile(sheets, { fontFamily: 'Arial', fontSize: 10 }).toFile(OUTPUT);

const failed = cases.filter((item) => PHONES.some((phone) => item[phone] === 'Không đạt'));
console.log(
  `${OUTPUT}: ${sum('total')} case, iPhone đạt ${sum('iPhone')}, Android đạt ${sum('Android')}`,
);
for (const { code, name, note } of failed)
  console.log(`Không đạt: ${code} ${name} (${note.replaceAll('\n', '; ')})`);
if (failed.length > 0) process.exitCode = 1;
