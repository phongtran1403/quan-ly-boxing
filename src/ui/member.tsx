import { Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'wouter';
import { WEEKDAYS } from '../domain/dates';
import { describeRemaining, type MemberView } from '../domain/membership';
import { formatSchedule, scheduledDays } from '../domain/schedule';
import type { Schedule } from '../domain/schema';

/** Dải bảy ô thứ hai → chủ nhật, ô đậm là ngày có lịch tập. */
export function WeekStrip({ schedule, note }: { schedule: Schedule; note: string }) {
  const days = scheduledDays(schedule);
  if (days.length === 0) return <span className="muted">{note || 'Chưa có lịch'}</span>;
  return (
    <span className="week-strip" role="img" aria-label={formatSchedule(schedule, note)}>
      {WEEKDAYS.map((day) => (
        <span key={day} className={days.includes(day) ? 'on' : undefined} aria-hidden>
          {day === 8 ? 'C' : day}
        </span>
      ))}
    </span>
  );
}

export function StatusText({ view }: { view: MemberView }) {
  const text = view.status === 'archived' ? 'Đã nghỉ' : describeRemaining(view);
  return <span className={`status ${view.status}`}>{text}</span>;
}

export function MemberName({ view }: { view: MemberView }) {
  return (
    <span className="member-name">
      {view.member.name}
      {view.member.starred && <Star className="star" aria-label="Đánh dấu sao" />}
    </span>
  );
}

export function MemberRow({
  view,
  detail,
  trailing,
}: {
  view: MemberView;
  detail: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <li className="row">
      <Link href={`/members/${view.member.id}`} className="row-main">
        <MemberName view={view} />
        <span className="row-detail">{detail}</span>
      </Link>
      {trailing}
    </li>
  );
}
