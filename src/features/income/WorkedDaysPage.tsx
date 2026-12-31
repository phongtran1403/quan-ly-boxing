import { useState, type FormEvent } from 'react';
import { Redirect } from 'wouter';
import { repository } from '../../data';
import { monthLedger } from '../../domain/commission';
import { daysInMonth, formatMonth, type MonthKey } from '../../domain/dates';
import { useFeedback } from '../../ui/Feedback';
import { NumberField, Toggle } from '../../ui/fields';
import { useGoBack } from '../../ui/navigation';
import { Page } from '../../ui/Page';
import { useAppData } from '../AppData';
import { useAction } from '../useAction';

export function WorkedDaysPage({ coachId, month }: { coachId: string; month: MonthKey }) {
  const { books, coaches } = useAppData();
  const { toast } = useFeedback();
  const { run, isBusy } = useAction();
  const goBack = useGoBack('/income');
  const { payroll } = monthLedger(books, month, coachId);
  const [workedDays, setWorkedDays] = useState(payroll.workedDays);
  const [totalDays, setTotalDays] = useState(payroll.totalDays);
  const coach = coaches.find((item) => item.id === coachId);
  if (!coach || payroll.paid) return <Redirect to="/income" replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => repository.setWorkedDays(month, coachId, { workedDays, totalDays }))) {
      toast('Đã lưu ngày công.');
      goBack();
    }
  };

  return (
    <Page title="Ngày công" subtitle={`${coach.name} · ${formatMonth(month)}`} backTo="/income">
      <form className="form" onSubmit={(event) => void submit(event)}>
        <Toggle
          label="Tính hoa hồng theo ngày công"
          hint="Bật khi tháng đó HLV không làm đủ ngày."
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
        <button type="submit" className="button primary" disabled={isBusy}>
          Lưu
        </button>
      </form>
    </Page>
  );
}
