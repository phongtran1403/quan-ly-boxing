import { Link } from 'wouter';
import { repository } from '../../data';
import { canDecide } from '../../domain/access';
import { isMonthLocked, signedAmount } from '../../domain/commission';
import { formatDayMonth } from '../../domain/dates';
import { formatMoney } from '../../domain/money';
import type { Adjustment } from '../../domain/schema';
import { KIND_LABELS, STATUS_LABELS } from '../../reports/tables';
import { useFeedback } from '../../ui/Feedback';
import { useAppData } from '../AppData';
import { useAction } from '../useAction';

const STATUS_TONES = { pending: 'expiring', approved: 'active', rejected: 'expired' } as const;

/** Một khoản chi, khoản trừ hay khoản cộng thêm, kèm nút trả lời cho đúng người cần duyệt. */
export function AdjustmentRow({ item, showCoach = false }: AdjustmentRowProps) {
  const { access, hasAccount, books, coaches, today } = useAppData();
  const { toast } = useFeedback();
  const { run, isBusy } = useAction();
  const isPending = item.status === 'pending';
  const isFinal =
    item.status === 'approved' && isMonthLocked(books.payrolls, item.month, item.coachId);
  const canEdit =
    !isFinal && (access.isAdmin || (item.kind === 'expense' && item.status !== 'approved'));
  const coachName = coaches.find((coach) => coach.id === item.coachId)?.name;

  const answer = (status: 'approved' | 'rejected') =>
    void run(async () => {
      await repository.decideAdjustment(item.id, status, today);
      toast(status === 'approved' ? `Đã duyệt "${item.label}".` : `Đã từ chối "${item.label}".`);
    });

  const content = (
    <>
      <span>
        <span className="member-name">{item.label}</span>
        <span className="row-detail">
          <span>
            {[
              showCoach && coachName,
              KIND_LABELS[item.kind],
              item.date && formatDayMonth(item.date),
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {item.kind !== 'bonus' && (
            <span className={`status ${STATUS_TONES[item.status]}`}>
              {STATUS_LABELS[item.status]}
            </span>
          )}
        </span>
        {item.note && <span className="row-summary">{item.note}</span>}
      </span>
      <span className={item.kind === 'deduction' ? 'amount negative' : 'amount'}>
        {item.kind !== 'deduction' && '+'}
        {formatMoney(signedAmount(item))}
      </span>
    </>
  );

  return (
    <li className={item.status === 'rejected' ? 'row stacked rejected' : 'row stacked'}>
      {canEdit ? (
        <Link href={`/income/adjustment/${item.id}`} className="row-main split">
          {content}
        </Link>
      ) : (
        <div className="row-main split">{content}</div>
      )}
      {isPending && canDecide(access, item, hasAccount) && (
        <div className="answer">
          <button
            type="button"
            className="button small"
            disabled={isBusy}
            onClick={() => answer('rejected')}
          >
            Từ chối
          </button>
          <button
            type="button"
            className="button small primary"
            disabled={isBusy}
            onClick={() => answer('approved')}
          >
            Duyệt
          </button>
        </div>
      )}
    </li>
  );
}

interface AdjustmentRowProps {
  item: Adjustment;
  /** Hiện tên HLV, dùng khi danh sách gồm khoản của nhiều người. */
  showCoach?: boolean;
}
