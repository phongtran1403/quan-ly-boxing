import { useEffect, useState, type FormEvent } from 'react';
import { repository } from '../../data';
import { daysBetween, formatDate, toISODate } from '../../domain/dates';
import type { SheetsReport } from '../../sync/backend';
import { loadFirebaseConfig } from '../../sync/firebaseConfig';
import { syncSession } from '../../sync/session';
import { useFeedback } from '../../ui/Feedback';
import { TextField } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { useSyncState } from '../syncState';
import { useAction } from '../useAction';

/** Lấy mã file từ đường liên kết Google Sheets; null = không phải liên kết Google Sheets. */
function fileIdOf(link: string): string | null {
  const text = link.trim();
  if (!text) return '';
  return /\/spreadsheets\/d\/([\w-]+)/.exec(text)?.[1] ?? null;
}

function linkOf(fileId: string): string {
  return fileId && `https://docs.google.com/spreadsheets/d/${fileId}/edit`;
}

export function SheetsPage() {
  const sync = useSyncState();
  return (
    <Page title="Google Sheets" subtitle="Tự ghi lúc 02:00 mỗi đêm" backTo="/settings">
      {sync.state === 'signed-in' ? (
        <>
          <LastRun />
          <FilesForm />
          <SetupGuide />
        </>
      ) : (
        <p className="empty-line">
          Hãy đăng nhập ở Cài đặt, mục Tài khoản trước. Bản ghi hằng đêm lấy số liệu từ máy chủ.
        </p>
      )}
    </Page>
  );
}

/** Ghi mỗi đêm nên hai ngày không có bản mới là lịch đã ngừng chạy. */
const STALE_AFTER_DAYS = 2;

function LastRun() {
  const { today } = useAppData();
  const [report, setReport] = useState<SheetsReport | null>(null);
  useEffect(() => {
    // Không đọc được thì chỉ là không hiện dòng này, phần còn lại vẫn dùng bình thường.
    syncSession.readSheetsReport().then(setReport, () => undefined);
  }, []);
  if (!report) return null;
  const time = report.at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const date = toISODate(report.at);
  const when = `${time} ngày ${formatDate(date)}`;
  const problem = !report.ok
    ? `Lần ghi lúc ${when} bị lỗi: ${report.message}`
    : daysBetween(date, today) >= STALE_AFTER_DAYS
      ? `Mấy đêm nay không ghi được, lần gần nhất lúc ${when}. Hãy chạy lại hàm caiDat như bước 3.`
      : null;
  return problem ? (
    <p className="error" role="alert">
      {problem}
    </p>
  ) : (
    <p className="sync ok">Ghi gần nhất lúc {when}.</p>
  );
}

function FilesForm() {
  const { settings } = useAppData();
  const { toast } = useFeedback();
  const { run, isBusy } = useAction();
  const [customers, setCustomers] = useState(() => linkOf(settings.sheets.customers));
  const [training, setTraining] = useState(() => linkOf(settings.sheets.training));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const sheets = { customers: fileIdOf(customers), training: fileIdOf(training) };
    if (sheets.customers === null || sheets.training === null) {
      toast('Hãy dán nguyên liên kết của file, mở đầu bằng docs.google.com/spreadsheets.');
      return;
    }
    const { customers: customersId, training: trainingId } = sheets;
    const saved = await run(() =>
      repository.updateSettings({ sheets: { customers: customersId, training: trainingId } }),
    );
    if (saved) toast('Đã lưu. Lần ghi tới sẽ dùng hai file này.');
  };

  return (
    <form className="form" onSubmit={(event) => void submit(event)}>
      <TextField
        label="File khách hàng"
        type="url"
        autoComplete="off"
        placeholder="Dán liên kết Google Sheets"
        value={customers}
        onChange={setCustomers}
        hint="Nhận học viên, doanh thu, hoa hồng, khoản chi, khoản trừ và điểm danh."
      />
      <TextField
        label="File bài tập"
        type="url"
        autoComplete="off"
        placeholder="Dán liên kết Google Sheets"
        value={training}
        onChange={setTraining}
        hint="Nhận giáo án và thư viện bài tập."
      />
      <button type="submit" className="button primary" disabled={isBusy}>
        Lưu
      </button>
      <p className="hint">
        Số liệu được ghi vào các tab mới tên &quot;App - …&quot;. Những tab bạn đang có không bị
        đụng tới.
      </p>
    </form>
  );
}

function SetupGuide() {
  const { toast } = useFeedback();
  const { run } = useAction();
  const copy = (read: () => Promise<string>, done: string) =>
    run(async () => {
      await navigator.clipboard.writeText(await read());
      toast(done);
    });
  const readCode = async () => {
    const { default: code } = await import('virtual:apps-script');
    return `const PROJECT_ID = '${loadFirebaseConfig()?.projectId ?? ''}';\n\n${code}`;
  };
  const readManifest = async () =>
    (await import('../../../apps-script/appsscript.json?raw')).default;

  return (
    <Section title="Cài một lần">
      <div className="notice">
        <p>
          Làm trên máy tính, bằng tài khoản Google vừa là chủ dự án Firebase vừa sửa được hai file.
        </p>
        <ol>
          <li>
            Mở{' '}
            <a className="text-button" href="https://script.new" target="_blank" rel="noreferrer">
              script.new
            </a>
            , xoá hết chữ có sẵn, bấm Chép mã rồi dán vào.
          </li>
          <li>
            Vào Cài đặt dự án (bánh răng), bật &quot;Hiển thị tệp kê khai appsscript.json&quot;.
            Quay lại trang mã, mở appsscript.json, bấm Chép quyền rồi dán đè lên.
          </li>
          <li>Bấm Lưu, chọn hàm caiDat, bấm Chạy, rồi bấm Cho phép khi Google hỏi.</li>
        </ol>
        <div className="button-grid">
          <button
            type="button"
            className="button"
            onClick={() => void copy(readCode, 'Đã chép mã.')}
          >
            Chép mã
          </button>
          <button
            type="button"
            className="button"
            onClick={() => void copy(readManifest, 'Đã chép phần quyền.')}
          >
            Chép quyền
          </button>
        </div>
      </div>
    </Section>
  );
}
