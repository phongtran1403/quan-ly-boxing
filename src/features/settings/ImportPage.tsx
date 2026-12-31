import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'wouter';
import { repository } from '../../data';
import { groupBy } from '../../domain/collections';
import { assignSettlement, summarizeMonth } from '../../domain/commission';
import { formatMonth, today } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import { EXERCISE_KINDS, formatWeek, groupByWeek } from '../../domain/training';
import type { TrainingData } from '../../excel/parseTraining';
import type { ImportData } from '../../excel/parseWorkbook';
import { SHEET_PREFIX } from '../../reports/tables';
import { useFeedback } from '../../ui/Feedback';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { CoachField } from '../CoachField';

/** Một file có thể là sổ khách hàng, file giáo án, hoặc gồm cả hai. */
interface FileContent {
  customers: ImportData | null;
  training: TrainingData | null;
}

const XLSX_TYPES = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function ImportPage() {
  const { coaches } = useAppData();
  const { toast } = useFeedback();
  const [, navigate] = useLocation();
  const [data, setData] = useState<FileContent | null>(null);
  const [coachId, setCoachId] = useState(coaches[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const read = async (file: File) => {
    setIsBusy(true);
    setError(null);
    setData(null);
    try {
      const [{ readXlsx }, { parseWorkbook }, { parseTraining }] = await Promise.all([
        import('../../excel/readXlsx'),
        import('../../excel/parseWorkbook'),
        import('../../excel/parseTraining'),
      ]);
      // File tải từ Google Sheets có thêm các tab do chính ứng dụng ghi vào.
      const sheets = readXlsx(new Uint8Array(await file.arrayBuffer())).filter(
        (sheet) => !sheet.name.startsWith(SHEET_PREFIX),
      );
      const customers = parseWorkbook(sheets);
      const training = parseTraining(sheets, today());
      if (customers || training) setData({ customers, training });
      else
        setError(
          'Không tìm thấy cột "Tên khách hàng", giáo án theo tuần hay bảng bài tập nào trong file này.',
        );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không đọc được file này.');
    } finally {
      setIsBusy(false);
    }
  };

  const save = async ({ customers, training }: FileContent) => {
    setIsBusy(true);
    const results = [
      customers && (await repository.importData(customers, coachId)),
      training && (await repository.importTraining(training)),
    ].filter((result) => result !== null);
    const added = results.reduce((sum, result) => sum + result.added, 0);
    const skipped = results.reduce((sum, result) => sum + result.skipped, 0);
    toast(
      skipped > 0 ? `Đã thêm ${added} mục, bỏ qua ${skipped} mục có sẵn.` : `Đã nhập ${added} mục.`,
    );
    navigate(customers ? '/' : '/training', { replace: true });
  };

  return (
    <Page title="Nhập từ Excel" backTo="/settings/data">
      <p className="lead">
        Chọn sổ khách hàng (có cột "Tên khách hàng") hoặc file giáo án và bài tập, dạng .xlsx. File
        Excel chỉ được đọc trên máy này. Nếu đã bật đồng bộ, dữ liệu nhập vào sẽ lên Firebase của
        bạn như mọi dữ liệu khác.
      </p>
      <label className="button primary file-button">
        <FileSpreadsheet aria-hidden />
        {isBusy ? 'Đang đọc file…' : data ? 'Chọn file khác' : 'Chọn file Excel'}
        <input
          type="file"
          accept={XLSX_TYPES}
          disabled={isBusy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void read(file);
          }}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {data && (
        <>
          {data.customers && (
            <>
              <CustomersPreview data={data.customers} />
              <CoachField
                label="Hoa hồng trong file là của"
                value={coachId}
                onChange={setCoachId}
              />
            </>
          )}
          {data.training && <TrainingPreview data={data.training} />}
          <Warnings
            items={[...(data.customers?.warnings ?? []), ...(data.training?.warnings ?? [])]}
          />
          <button
            type="button"
            className="button primary"
            disabled={isBusy}
            onClick={() => void save(data)}
          >
            Nhập vào sổ
          </button>
          <p className="hint">Những gì đã có trong sổ được giữ nguyên, không bị ghi đè.</p>
        </>
      )}
    </Page>
  );
}

function CustomersPreview({ data }: { data: ImportData }) {
  const active = data.members.filter((member) => !member.archived).length;
  return (
    <>
      <Section title="Đọc được từ file">
        <dl className="facts">
          <div>
            <dt>Học viên</dt>
            <dd>
              {data.members.length} người ({active} đang tập, {data.members.length - active} đã
              nghỉ)
            </dd>
          </div>
          <div>
            <dt>Lần đóng tiền</dt>
            <dd>{data.packages.length}</dd>
          </div>
          <div>
            <dt>Khoản thu</dt>
            <dd>{data.revenues.length}</dd>
          </div>
        </dl>
      </Section>

      {data.settlements.length > 0 && (
        <Section title="Hoa hồng được nhận" aside="Đối chiếu với file">
          <dl className="facts">
            {data.settlements.map((settlement) => {
              const { payroll, adjustments } = assignSettlement(settlement, '');
              const rows = data.revenues.filter((row) => row.month === settlement.month);
              return (
                <div key={settlement.month}>
                  <dt>{formatMonth(settlement.month)}</dt>
                  <dd>{formatMoney(summarizeMonth(rows, payroll, adjustments).net)}</dd>
                </div>
              );
            })}
          </dl>
        </Section>
      )}
    </>
  );
}

function TrainingPreview({ data }: { data: TrainingData }) {
  const weeks = groupByWeek(data.lessons);
  const newest = weeks[0];
  const oldest = weeks.at(-1);
  return (
    <Section title="Giáo án và bài tập trong file">
      <dl className="facts">
        {newest && oldest && (
          <>
            <div>
              <dt>Giáo án</dt>
              <dd>
                {data.lessons.length} bài, {weeks.length} tuần
              </dd>
            </div>
            <div>
              <dt>Từ</dt>
              <dd>{formatWeek(oldest)}</dd>
            </div>
            <div>
              <dt>Đến</dt>
              <dd>{formatWeek(newest)}</dd>
            </div>
          </>
        )}
        {[...groupBy(data.exercises, (item) => item.kind)].map(([kind, items]) => (
          <div key={kind}>
            <dt>{EXERCISE_KINDS[kind]}</dt>
            <dd>{items.length}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function Warnings({ items }: { items: readonly string[] }) {
  if (items.length === 0) return null;
  return (
    <Section title="Chỗ cần xem lại" aside={`${items.length} chỗ`}>
      <ul className="warnings">
        {items.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </Section>
  );
}
