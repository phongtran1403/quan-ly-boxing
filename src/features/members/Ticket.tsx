import { Check } from 'lucide-react';
import { repository } from '../../data';
import { formatDate, formatDayMonth } from '../../domain/dates';
import { describeRemaining, type MemberView } from '../../domain/membership';
import { useAppData } from '../AppData';

interface Slot {
  number: number;
  /** Ngày đóng dấu; null = buổi tập từ trước khi dùng ứng dụng. */
  stamp?: string | null;
}

/** Mỗi buổi một ô: đã tập thì có dấu, chưa tập thì còn số. */
function slotsOf({ current, stamps }: MemberView): Slot[] {
  const before = Math.ceil(current?.usedBefore ?? 0);
  const used: (string | null)[] = [...Array<null>(before).fill(null), ...stamps];
  const length = Math.max(current?.totalSessions ?? 0, used.length);
  return Array.from({ length }, (_, index) => ({
    number: index + 1,
    ...(index < used.length && { stamp: used[index] ?? null }),
  }));
}

/** Vé tích: học viên đi tập ngày nào, HLV đóng dấu ngày đó lên vé. */
export function Ticket({ view }: { view: MemberView }) {
  const { today, allows, attendance } = useAppData();
  const { member, current, stamps, usedSessions, status } = view;
  const total = current?.totalSessions ?? 0;
  const isPresent = attendance.some((item) => item.date === today && item.memberId === member.id);

  return (
    <div className={`ticket ${status}`}>
      <div className="ticket-head">
        <span>Vé tích</span>
        <strong>{total.toLocaleString('vi-VN')} buổi</strong>
      </div>
      <p className="package-remaining">{describeRemaining(view)}</p>
      <ol
        className="stamps"
        aria-label={`Đã tập ${usedSessions.toLocaleString('vi-VN')} trên ${total} buổi`}
      >
        {slotsOf(view).map(({ number, stamp }) => (
          <li
            key={number}
            className={
              stamp === undefined ? undefined : number > total ? 'stamped over' : 'stamped'
            }
          >
            {stamp === undefined ? (
              number
            ) : stamp === null ? (
              <Check aria-label="Đã tập" />
            ) : (
              formatDayMonth(stamp)
            )}
          </li>
        ))}
      </ol>
      <p className="package-dates">
        Đã tập {usedSessions.toLocaleString('vi-VN')} buổi
        {current?.endOn && `, vé dùng đến ${formatDate(current.endOn)}`}
        {isPresent && !stamps.includes(today) && '. Buổi hôm nay đã tính vào gói trước'}
      </p>
      {allows('attendance') && (
        <button
          type="button"
          className={isPresent ? 'button' : 'button primary'}
          onClick={() => void repository.setAttendance(today, member.id, !isPresent)}
        >
          {isPresent ? 'Bỏ tích hôm nay' : 'Tích hôm nay'}
        </button>
      )}
    </div>
  );
}
