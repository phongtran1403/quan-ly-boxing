import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';
import { repository } from '../../data';
import { awaitingAnswer, speaksFor } from '../../domain/access';
import { commissionOf, monthLedger, monthsOf, type MonthLedger } from '../../domain/commission';
import { formatDate, formatMonth, monthOf, shiftMonth, type MonthKey } from '../../domain/dates';
import { formatMoney, formatPercent } from '../../domain/money';
import type { Adjustment, Coach, Draft, Revenue } from '../../domain/schema';
import { useFeedback } from '../../ui/Feedback';
import { Chips, Toggle } from '../../ui/fields';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { useAction } from '../useAction';
import { AdjustmentRow } from './AdjustmentRow';

const ALL = '';

/** Nhớ tháng và HLV đang xem khi mở một dòng rồi quay lại. */
function useRemembered(key: string, initial: string): [string, (value: string) => void] {
  const [value, setValue] = useState(() => sessionStorage.getItem(key) ?? initial);
  const remember = (next: string) => {
    sessionStorage.setItem(key, next);
    setValue(next);
  };
  return [value, remember];
}

export function IncomePage() {
  const { today, coaches, books } = useAppData();
  const [month, setMonth] = useRemembered('so-boxing.income-month', monthOf(today));
  const [chosen, setChosen] = useRemembered('so-boxing.income-coach', ALL);

  const shown = coaches.filter(
    ({ id, archived }) => !archived || monthsOf(books, id).includes(month),
  );
  const coach = shown.length === 1 ? shown[0] : shown.find((item) => item.id === chosen);

  return (
    <Page
      title={formatMonth(month)}
      subtitle="Hoa hồng"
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
      {shown.length > 1 && (
        <Chips<string>
          even={shown.length <= 2}
          label="Huấn luyện viên"
          options={[
            { value: ALL, label: 'Tất cả' },
            ...shown.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          selected={[coach?.id ?? ALL]}
          onSelect={setChosen}
        />
      )}
      {coach ? (
        <CoachMonth key={coach.id} coach={coach} month={month} onOpenMonth={setMonth} />
      ) : (
        <Overview coaches={shown} month={month} onOpen={setChosen} />
      )}
    </Page>
  );
}

/** Bảng tổng của mọi HLV trong tháng, chỉ quản trị thấy. */
function Overview({
  coaches,
  month,
  onOpen,
}: {
  coaches: readonly Draft<Coach>[];
  month: MonthKey;
  onOpen(coachId: string): void;
}) {
  const { books } = useAppData();
  const ledgers = coaches.map((coach) => ({ coach, ...monthLedger(books, month, coach.id) }));
  const total = (pick: (ledger: MonthLedger) => number) =>
    ledgers.reduce((sum, ledger) => sum + pick(ledger), 0);
  return (
    <>
      <div className="scorecard">
        <p className="net-label">Trả cho các HLV</p>
        <p className="net-amount">{formatMoney(total((item) => item.summary.net))}</p>
        <dl className="breakdown">
          <Line label="Tổng doanh thu" value={total((item) => item.summary.revenue)} />
          <Line label="Phòng tập giữ lại" value={total((item) => item.summary.gymShare)} />
        </dl>
      </div>
      <Section title="Từng HLV">
        <ul className="list">
          {ledgers.map(({ coach, summary, payroll, adjustments }) => {
            const waiting = adjustments.filter((item) => item.status === 'pending').length;
            return (
              <li key={coach.id} className="row">
                <button type="button" className="row-main split" onClick={() => onOpen(coach.id)}>
                  <span>
                    <span className="member-name">{coach.name}</span>
                    <span className="row-detail">
                      Doanh thu {formatMoney(summary.revenue)}
                      {waiting > 0 && ` · ${waiting} khoản chờ duyệt`}
                    </span>
                  </span>
                  <span className="amount">
                    {formatMoney(summary.net)}
                    <PaidText isPaid={payroll.paid} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}

function CoachMonth({
  coach,
  month,
  onOpenMonth,
}: {
  coach: Draft<Coach>;
  month: MonthKey;
  onOpenMonth(month: MonthKey): void;
}) {
  const { books, access } = useAppData();
  const ledger = monthLedger(books, month, coach.id);
  const { rows, adjustments, payroll } = ledger;
  const canEdit = access.isAdmin && !payroll.paid;
  const otherMonths = monthsOf(books, coach.id).filter((item) => item !== month);

  return (
    <>
      <Scorecard coach={coach} ledger={ledger} />

      <Section title="Khoản chi và khoản trừ">
        {adjustments.length > 0 && (
          <ul className="list">
            {adjustments.map((item) => (
              <AdjustmentRow key={item.id} item={item} />
            ))}
          </ul>
        )}
        <Link href={`/income/${coach.id}/${month}/adjustment`} className="button add-line">
          <Plus aria-hidden /> {access.isAdmin ? 'Thêm khoản chi, khoản trừ' : 'Thêm khoản chi'}
        </Link>
      </Section>

      <Section title="Các khoản thu" aside={`${rows.length} khoản`}>
        <ul className="list">
          {rows.map((row) => (
            <RevenueRow key={row.id} row={row} canEdit={canEdit} />
          ))}
          {rows.length === 0 && <li className="empty-line">Tháng này chưa có khoản thu nào.</li>}
        </ul>
        {canEdit && (
          <Link href={`/income/${coach.id}/${month}/revenue`} className="button add-line">
            <Plus aria-hidden /> Thêm khoản thu
          </Link>
        )}
      </Section>

      {otherMonths.length > 0 && (
        <Section title="Các tháng khác">
          <ul className="list">
            {otherMonths.map((item) => (
              <MonthRow key={item} month={item} coachId={coach.id} onOpen={onOpenMonth} />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

/** Bảng điểm: cộng trừ từng dòng ra số tiền được nhận. */
function Scorecard({ coach, ledger }: { coach: Draft<Coach>; ledger: MonthLedger }) {
  const { access } = useAppData();
  const { payroll, summary, adjustments, month } = ledger;
  const approved = (kind: Adjustment['kind']) =>
    adjustments
      .filter((item) => item.kind === kind && item.status === 'approved')
      .reduce((sum, item) => sum + item.amount, 0);
  const [expense, deduction, bonus] = [
    approved('expense'),
    approved('deduction'),
    approved('bonus'),
  ];

  return (
    <div className={payroll.paid ? 'scorecard paid' : 'scorecard'}>
      <p className="net-label">Hoa hồng được nhận</p>
      <p className="net-amount">{formatMoney(payroll.paidAmount ?? summary.net)}</p>
      <dl className="breakdown">
        <Line label="Tổng doanh thu" value={summary.revenue} />
        <Line label="Hoa hồng" value={summary.gross} />
        {access.isAdmin && !payroll.paid && (
          <div>
            <dt>Ngày công</dt>
            <dd>
              <Link href={`/income/${coach.id}/${month}/days`} className="text-button">
                {payroll.workedDays === null
                  ? 'Đủ tháng'
                  : `${payroll.workedDays}/${payroll.totalDays}`}
              </Link>
            </dd>
          </div>
        )}
        {payroll.workedDays !== null && (
          <Line
            label={`Theo ngày công ${payroll.workedDays}/${payroll.totalDays}`}
            value={summary.earned}
          />
        )}
        {expense > 0 && <Line label="Khoản chi đã duyệt" value={expense} isAdded />}
        {bonus > 0 && <Line label="Cộng thêm" value={bonus} isAdded />}
        {deduction > 0 && <Line label="Khoản trừ" value={-deduction} />}
        {access.isAdmin && <Line label="Phòng tập giữ lại" value={summary.gymShare} />}
      </dl>
      <PaidToggle coach={coach} ledger={ledger} />
    </div>
  );
}

/**
 * HLV tích khi đã cầm tiền, tích xong thì cả tháng bị khoá. Chỉ quản trị tắt được.
 */
function PaidToggle({ coach, ledger }: { coach: Draft<Coach>; ledger: MonthLedger }) {
  const { access, hasAccount, today } = useAppData();
  const { confirm, toast } = useFeedback();
  const { run, isBusy } = useAction();
  const { payroll, summary, adjustments, month } = ledger;
  const canConfirm = speaksFor(access, coach.id, hasAccount);
  const unanswered = awaitingAnswer(adjustments, access, hasAccount).length;
  const waitingForAdmin = adjustments.filter((item) => item.status === 'pending').length;

  const markPaid = async () => {
    if (unanswered > 0) {
      toast(`Còn ${unanswered} khoản chờ bạn duyệt. Hãy trả lời trước khi xác nhận.`);
      return;
    }
    const accepted = await confirm({
      title: 'Chắc chắn đã nhận đủ tiền?',
      message: [
        `${formatMonth(month)}: ${formatMoney(summary.net)}.`,
        'Tích rồi thì không ai sửa được số liệu tháng này nữa, trừ khi quản trị mở lại.',
        waitingForAdmin > 0 &&
          `Còn ${waitingForAdmin} khoản chờ duyệt, nếu được duyệt sẽ tính vào tháng sau.`,
      ]
        .filter(Boolean)
        .join(' '),
      action: 'Đã nhận đủ tiền',
    });
    if (accepted) await run(() => repository.confirmPaid(month, coach.id, summary.net, today));
  };

  const reopen = async () => {
    const accepted = await confirm({
      title: `Mở lại ${formatMonth(month).toLowerCase()}?`,
      message: `Số liệu sửa được trở lại và ${coach.name} sẽ phải xác nhận nhận tiền lần nữa.`,
      action: 'Mở lại tháng này',
    });
    if (accepted) await run(() => repository.reopenMonth(month, coach.id));
  };

  const hint = payroll.paid
    ? [
        payroll.paidOn && `Xác nhận ngày ${formatDate(payroll.paidOn)}.`,
        access.isAdmin ? 'Tắt để mở lại tháng này.' : 'Muốn sửa thì nhờ quản trị mở lại.',
      ]
        .filter(Boolean)
        .join(' ')
    : canConfirm
      ? 'Tích sau khi đã cầm tiền.'
      : `Chờ ${coach.name} xác nhận.`;

  return (
    <Toggle
      label="Đã nhận tiền hoa hồng"
      hint={hint}
      checked={payroll.paid}
      disabled={isBusy || (payroll.paid ? !access.isAdmin : !canConfirm)}
      onChange={(checked) => void (checked ? markPaid() : reopen())}
    />
  );
}

function Line({
  label,
  value,
  isAdded = false,
}: {
  label: string;
  value: number;
  isAdded?: boolean;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {isAdded && '+'}
        {formatMoney(value)}
      </dd>
    </div>
  );
}

function PaidText({ isPaid }: { isPaid: boolean }) {
  return (
    <span className={isPaid ? 'status active' : 'status expiring'}>
      {isPaid ? 'Đã nhận' : 'Chưa nhận'}
    </span>
  );
}

function RevenueRow({ row, canEdit }: { row: Revenue; canEdit: boolean }) {
  const content = (
    <>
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
    </>
  );
  return (
    <li className="row">
      {canEdit ? (
        <Link href={`/income/revenue/${row.id}`} className="row-main split">
          {content}
        </Link>
      ) : (
        <div className="row-main split">{content}</div>
      )}
    </li>
  );
}

function MonthRow({
  month,
  coachId,
  onOpen,
}: {
  month: MonthKey;
  coachId: string;
  onOpen(month: MonthKey): void;
}) {
  const { books } = useAppData();
  const { summary, payroll } = monthLedger(books, month, coachId);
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
          <PaidText isPaid={payroll.paid} />
        </span>
      </button>
    </li>
  );
}
