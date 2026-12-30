import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';
import { repository } from '../../data';
import {
  commissionOf,
  emptyPayroll,
  monthsWithRevenue,
  summarizeMonth,
} from '../../domain/commission';
import { formatMonth, monthOf, shiftMonth, type MonthKey } from '../../domain/dates';
import { formatMoney, formatPercent } from '../../domain/money';
import type { Revenue } from '../../domain/schema';
import { Toggle } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';

const MONTH_KEY = 'so-boxing.income-month';

export function IncomePage() {
  const { today, revenues, payrolls } = useAppData();
  // Nhớ tháng đang xem khi mở một dòng rồi quay lại.
  const [month, setMonthState] = useState<MonthKey>(
    () => sessionStorage.getItem(MONTH_KEY) ?? monthOf(today),
  );
  const setMonth = (next: MonthKey) => {
    sessionStorage.setItem(MONTH_KEY, next);
    setMonthState(next);
  };

  const rows = revenues.filter((row) => row.month === month).sort((a, b) => a.order - b.order);
  const payroll = payrolls.find((item) => item.id === month) ?? emptyPayroll(month);
  const summary = summarizeMonth(rows, payroll);
  const otherMonths = monthsWithRevenue(revenues).filter((item) => item !== month);

  return (
    <Page
      title={formatMonth(month)}
      subtitle="Doanh thu và hoa hồng"
      actions={
        <div className="topbar-actions">
          <button
            type="button"
            className="icon-button on-dark"
            aria-label="Tháng trước"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft aria-hidden />
          </button>
          <button
            type="button"
            className="icon-button on-dark"
            aria-label="Tháng sau"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight aria-hidden />
          </button>
        </div>
      }
    >
      <div className="package-card">
        <p className="net-label">{payroll.paid ? 'Đã nhận' : 'Được nhận'}</p>
        <p className="net-amount">{formatMoney(summary.net)}</p>
        <dl className="breakdown">
          <Line label="Tổng doanh thu" value={summary.revenue} />
          <Line label="Hoa hồng" value={summary.gross} />
          {payroll.workedDays !== null && (
            <Line
              label={`Theo ngày công ${payroll.workedDays}/${payroll.totalDays}`}
              value={summary.earned}
            />
          )}
          {payroll.adjustments.map((item, index) => (
            <Line key={index} label={item.label} value={item.amount} />
          ))}
          <Line label="Phòng tập giữ lại" value={summary.gymShare} />
        </dl>
        <Toggle
          label="Đã nhận tiền hoa hồng"
          checked={payroll.paid}
          onChange={(paid) => void repository.save('payrolls', { ...payroll, paid })}
        />
        <Link href={`/income/${month}/settle`} className="button">
          Ngày công và khoản cộng/trừ
        </Link>
      </div>

      <Section title="Các khoản thu" aside={`${rows.length} khoản`}>
        <ul className="list">
          {rows.map((row) => (
            <RevenueRow key={row.id} row={row} />
          ))}
          {rows.length === 0 && <li className="empty-line">Tháng này chưa có khoản thu nào.</li>}
        </ul>
        <Link href={`/income/${month}/new`} className="button add-line">
          <Plus aria-hidden /> Thêm khoản thu
        </Link>
      </Section>

      {otherMonths.length > 0 && (
        <Section title="Các tháng khác">
          <ul className="list">
            {otherMonths.map((item) => (
              <MonthRow key={item} month={item} onOpen={setMonth} />
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{formatMoney(value)}</dd>
    </div>
  );
}

function RevenueRow({ row }: { row: Revenue }) {
  return (
    <li className="row">
      <Link href={`/income/${row.month}/${row.id}`} className="row-main split">
        <span>
          <span className="member-name">{row.payer}</span>
          <span className="row-detail">
            {formatPercent(row.rate)} = {formatMoney(commissionOf(row))}
            {row.note && ` · ${row.note}`}
          </span>
        </span>
        <span className={row.amount < 0 ? 'amount negative' : 'amount'}>
          {formatMoney(row.amount)}
        </span>
      </Link>
    </li>
  );
}

function MonthRow({ month, onOpen }: { month: MonthKey; onOpen(month: MonthKey): void }) {
  const { revenues, payrolls } = useAppData();
  const payroll = payrolls.find((item) => item.id === month) ?? null;
  const summary = summarizeMonth(
    revenues.filter((row) => row.month === month),
    payroll,
  );
  return (
    <li className="row">
      <button
        type="button"
        className="row-main split"
        onClick={() => {
          onOpen(month);
          window.scrollTo(0, 0);
        }}
      >
        <span>
          <span className="member-name">{formatMonth(month)}</span>
          <span className="row-detail">Doanh thu {formatMoney(summary.revenue)}</span>
        </span>
        <span className="amount">
          {formatMoney(summary.net)}
          <span className={payroll?.paid ? 'status active' : 'status expiring'}>
            {payroll?.paid ? 'Đã nhận' : 'Chưa nhận'}
          </span>
        </span>
      </button>
    </li>
  );
}
