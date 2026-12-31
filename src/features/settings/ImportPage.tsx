import { FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { useLocation } from 'wouter';
import { repository } from '../../data';
import { summarizeMonth } from '../../domain/commission';
import { formatMonth } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import type { ImportData } from '../../excel/parseWorkbook';
import { useFeedback } from '../../ui/Feedback';
import { Page, Section } from '../../ui/Page';

const XLSX_TYPES = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function ImportPage() {
  const { toast } = useFeedback();
  const [, navigate] = useLocation();
  const [data, setData] = useState<ImportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const read = async (file: File) => {
    setIsBusy(true);
    setError(null);
    setData(null);
    try {
      const [{ readXlsx }, { parseWorkbook }] = await Promise.all([
        import('../../excel/readXlsx'),
        import('../../excel/parseWorkbook'),
      ]);
      setData(parseWorkbook(readXlsx(new Uint8Array(await file.arrayBuffer()))));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không đọc được file này.');
    } finally {
      setIsBusy(false);
    }
  };

  const save = async (source: ImportData) => {
    setIsBusy(true);
    const { added, skipped } = await repository.importData(source);
    toast(
      skipped > 0 ? `Đã thêm ${added} mục, bỏ qua ${skipped} mục có sẵn.` : `Đã nhập ${added} mục.`,
    );
    navigate('/', { replace: true });
  };

  return (
    <Page title="Nhập từ Excel" backTo="/settings">
      <p className="lead">
        Chọn file .xlsx có cột "Tên khách hàng" ở dòng đầu. Sheet hoa hồng và sheet ca tập được đọc
        cùng lúc. File Excel chỉ được đọc trên máy này. Nếu đã bật đồng bộ, dữ liệu nhập vào sẽ lên
        Firebase của bạn như mọi dữ liệu khác.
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
      {data && <Preview data={data} isBusy={isBusy} onSave={() => void save(data)} />}
    </Page>
  );
}

function Preview({ data, isBusy, onSave }: { data: ImportData; isBusy: boolean; onSave(): void }) {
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

      {data.payrolls.length > 0 && (
        <Section title="Hoa hồng được nhận" aside="Đối chiếu với file">
          <dl className="facts">
            {data.payrolls.map((payroll) => (
              <div key={payroll.id}>
                <dt>{formatMonth(payroll.id)}</dt>
                <dd>
                  {formatMoney(
                    summarizeMonth(
                      data.revenues.filter((row) => row.month === payroll.id),
                      payroll,
                    ).net,
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {data.warnings.length > 0 && (
        <Section title="Chỗ cần xem lại" aside={`${data.warnings.length} chỗ`}>
          <ul className="warnings">
            {data.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Section>
      )}
      <button type="button" className="button primary" disabled={isBusy} onClick={onSave}>
        Nhập vào sổ
      </button>
      <p className="hint">Người và khoản thu đã có trong sổ được giữ nguyên, không bị ghi đè.</p>
    </>
  );
}
