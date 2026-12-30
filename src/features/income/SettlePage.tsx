import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { repository } from '../../data';
import { emptyPayroll } from '../../domain/commission';
import { daysInMonth, formatMonth, type MonthKey } from '../../domain/dates';
import { useFeedback } from '../../ui/Feedback';
import { MoneyField, NumberField, TextField, Toggle } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';

/** Dòng cộng/trừ khi đang nhập: dấu tách riêng vì bàn phím số của iPhone không có dấu trừ. */
interface AdjustmentLine {
  key: number;
  label: string;
  amount: number | null;
  isDeduction: boolean;
}

export function SettlePage({ month }: { month: MonthKey }) {
  const { payrolls } = useAppData();
  const { toast } = useFeedback();
  const goBack = useGoBack('/income');
  const [initial] = useState(
    () => payrolls.find((item) => item.id === month) ?? emptyPayroll(month),
  );
  const [workedDays, setWorkedDays] = useState(initial.workedDays);
  const [totalDays, setTotalDays] = useState(initial.totalDays);
  const [lines, setLines] = useState<AdjustmentLine[]>(
    initial.adjustments.map((item, key) => ({
      key,
      label: item.label,
      amount: Math.abs(item.amount),
      isDeduction: item.amount < 0,
    })),
  );

  const setLine = (key: number, patch: Partial<AdjustmentLine>) =>
    setLines(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const addLine = () =>
    setLines([
      ...lines,
      {
        key: Math.max(-1, ...lines.map((line) => line.key)) + 1,
        label: '',
        amount: null,
        isDeduction: true,
      },
    ]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await repository.save('payrolls', {
      ...initial,
      workedDays,
      totalDays,
      adjustments: lines.flatMap((line) =>
        line.amount
          ? [
              {
                label: line.label.trim() || 'Khoản khác',
                amount: (line.isDeduction ? -1 : 1) * line.amount,
              },
            ]
          : [],
      ),
    });
    toast('Đã lưu phần chốt tháng.');
    goBack();
  };

  return (
    <Page title="Ngày công, cộng/trừ" subtitle={formatMonth(month)} backTo="/income">
      <form className="form" onSubmit={(event) => void submit(event)}>
        <Toggle
          label="Tính hoa hồng theo ngày công"
          hint="Bật khi tháng đó không làm đủ ngày."
          checked={workedDays !== null}
          onChange={(checked) => {
            setWorkedDays(checked ? daysInMonth(month) : null);
            setTotalDays(checked ? daysInMonth(month) : null);
          }}
        />
        {workedDays !== null && (
          <div className="pair">
            <NumberField
              label="Số ngày làm"
              value={workedDays}
              max={totalDays ?? daysInMonth(month)}
              onChange={(value) => setWorkedDays(value ?? 0)}
            />
            <NumberField
              label="Số ngày của tháng"
              value={totalDays}
              max={31}
              onChange={(value) => setTotalDays(value || daysInMonth(month))}
            />
          </div>
        )}

        {lines.map((line, index) => (
          <fieldset key={line.key} className="group-box">
            <legend>Khoản {index + 1}</legend>
            <TextField
              label="Nội dung"
              placeholder="Ví dụ: ứng trước, tiền ship"
              value={line.label}
              onChange={(label) => setLine(line.key, { label })}
            />
            <MoneyField
              label="Số tiền"
              value={line.amount}
              onChange={(amount) => setLine(line.key, { amount })}
            />
            <Toggle
              label="Trừ vào hoa hồng"
              hint="Tắt nếu đây là khoản được cộng thêm."
              checked={line.isDeduction}
              onChange={(isDeduction) => setLine(line.key, { isDeduction })}
            />
            <button
              type="button"
              className="button danger-text"
              onClick={() => setLines(lines.filter((item) => item.key !== line.key))}
            >
              <Trash2 aria-hidden /> Bỏ khoản này
            </button>
          </fieldset>
        ))}
        <button type="button" className="button" onClick={addLine}>
          <Plus aria-hidden /> Thêm khoản cộng/trừ
        </button>
        <button type="submit" className="button primary">
          Lưu
        </button>
      </form>
    </Page>
  );
}
