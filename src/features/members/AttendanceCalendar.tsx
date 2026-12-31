import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { repository } from '../../data';
import {
  addDays,
  daysInMonth,
  formatDate,
  formatMonth,
  monthOf,
  shiftMonth,
  WEEKDAYS,
  weekdayOf,
  weekdayShort,
} from '../../domain/dates';
import { useAppData } from '../AppData';

/** Lịch tháng của một học viên: ngày đã tập được tô đậm, bấm để tích hoặc bỏ tích. */
export function AttendanceCalendar({ memberId }: { memberId: string }) {
  const { attendance, today, allows } = useAppData();
  const [month, setMonth] = useState(() => monthOf(today));
  const present = new Set(
    attendance.filter((item) => item.memberId === memberId).map((item) => item.date),
  );
  const first = `${month}-01`;
  const days = Array.from({ length: daysInMonth(month) }, (_, index) => addDays(first, index));
  const isLatest = month >= monthOf(today);

  return (
    <div className="calendar">
      <div className="calendar-head">
        <button
          type="button"
          className="icon-button"
          aria-label="Xem tháng trước"
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft aria-hidden />
        </button>
        <p aria-live="polite">
          <strong>{formatMonth(month)}</strong>{' '}
          <span className="muted">{days.filter((date) => present.has(date)).length} buổi</span>
        </p>
        <button
          type="button"
          className="icon-button"
          aria-label="Xem tháng sau"
          disabled={isLatest}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight aria-hidden />
        </button>
      </div>
      <div className="calendar-grid">
        {WEEKDAYS.map((day) => (
          <span key={day} className="calendar-weekday" aria-hidden>
            {weekdayShort(day)}
          </span>
        ))}
        {days.map((date, index) => (
          <button
            key={date}
            type="button"
            aria-pressed={present.has(date)}
            aria-label={formatDate(date)}
            className={date === today ? 'today' : undefined}
            style={index === 0 ? { gridColumnStart: weekdayOf(date) - 1 } : undefined}
            disabled={date > today || !allows('attendance')}
            onClick={() => void repository.setAttendance(date, memberId, !present.has(date))}
          >
            {index + 1}
          </button>
        ))}
      </div>
    </div>
  );
}
