import { addDays } from '../src/domain/dates';
import { buildMemberViews } from '../src/domain/membership';
import { DEFAULT_SETTINGS, FIRST_COACH } from '../src/domain/defaults';
import { customerTables, trainingTables, type Table } from '../src/reports/tables';
import { Firestore, type Call } from './firestore';
import { writeTable } from './sheet';

/** Ứng dụng điền giá trị này khi chép mã. */
declare const PROJECT_ID: string;

const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const HOUR = 2;
/** Tên hàm mà lịch hằng đêm gọi; được khai báo ở cuối file khi đóng gói. */
const HANDLER = 'ghiVaoSheets';
/** Điểm danh cũ hơn mốc này chỉ xem trong ứng dụng, để mỗi đêm không phải đọc lại tất cả. */
const ATTENDANCE_DAYS = 366;

/** Đọc bằng quyền của chính tài khoản Google đang chạy, vốn là chủ dự án Firebase. */
const call: Call = (method, path, body) => {
  const response = UrlFetchApp.fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/${path}`,
    {
      method,
      contentType: 'application/json',
      headers: {
        Authorization: `Bearer ${ScriptApp.getOAuthToken()}`,
        'x-goog-user-project': PROJECT_ID,
      },
      payload: JSON.stringify(body),
      muteHttpExceptions: true,
    },
  );
  if (response.getResponseCode() !== 200)
    throw new Error(`Không đọc được dữ liệu: ${response.getContentText().slice(0, 500)}`);
  return JSON.parse(response.getContentText());
};

/** Đọc hết rồi mới ghi, nên lỗi giữa chừng không để lại bảng trống. */
function collectTables(firestore: Firestore, today: string): { fileId: string; tables: Table[] }[] {
  const settings = { ...DEFAULT_SETTINGS, ...firestore.readTable('settings')[0] };
  const { customers, training } = settings.sheets;
  const files: { fileId: string; tables: Table[] }[] = [];

  if (customers) {
    const saved = firestore.readTable('coaches').sort((a, b) => a.order - b.order);
    const coaches = saved.length > 0 ? saved : [FIRST_COACH];
    const ledger = <T>(read: (options: { ledger: string }) => T[]) =>
      coaches.flatMap(({ id }) => read({ ledger: id }));
    const attendance = firestore.readTable('attendance', {
      since: addDays(today, -ATTENDANCE_DAYS),
    });
    const members = firestore
      .readTable('members')
      .sort(
        (a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'vi'),
      );
    files.push({
      fileId: customers,
      tables: customerTables({
        views: buildMemberViews(
          members,
          firestore.readTable('packages'),
          attendance,
          today,
          settings,
        ),
        attendance,
        coaches,
        books: {
          revenues: ledger((options) => firestore.readTable('revenues', options)),
          payrolls: ledger((options) => firestore.readTable('payrolls', options)),
          adjustments: ledger((options) => firestore.readTable('adjustments', options)),
        },
      }),
    });
  }
  if (training)
    files.push({
      fileId: training,
      tables: trainingTables({
        lessons: firestore.readTable('lessons'),
        exercises: firestore.readTable('exercises').sort((a, b) => a.order - b.order),
      }),
    });
  return files;
}

/** Ghi số liệu mới nhất vào hai file Google Sheets đã chọn trong ứng dụng. */
export function run(): void {
  const firestore = new Firestore(PROJECT_ID, call);
  const now = new Date();
  const note = `Sổ Boxing ghi lúc ${Utilities.formatDate(now, TIME_ZONE, 'HH:mm dd/MM/yyyy')}. Đừng sửa ở đây, lần ghi sau sẽ thay thế.`;
  const report = (ok: boolean, message: string) =>
    firestore.report({ at: now.toISOString(), ok, message });
  try {
    const files = collectTables(firestore, Utilities.formatDate(now, TIME_ZONE, 'yyyy-MM-dd'));
    if (files.length === 0) throw new Error('Chưa chọn file nào ở Cài đặt, mục Google Sheets.');
    for (const { fileId, tables } of files) {
      const spreadsheet = SpreadsheetApp.openById(fileId);
      tables.forEach((table) => writeTable(spreadsheet, table, note));
    }
  } catch (error) {
    report(false, error instanceof Error ? error.message : String(error));
    throw error;
  }
  report(true, '');
}

/** Chạy một lần khi cài: đặt lịch 02:00 mỗi đêm rồi ghi thử ngay. Chạy lại cũng không trùng lịch. */
export function install(): void {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === HANDLER)
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger(HANDLER)
    .timeBased()
    .everyDays(1)
    .atHour(HOUR)
    .nearMinute(0)
    .inTimezone(TIME_ZONE)
    .create();
  run();
}
