import { Check } from 'lucide-react';
import { Link } from 'wouter';
import { WEEKDAYS, weekdayOf, weekdayShort, type Weekday } from '../../domain/dates';
import type { MemberView } from '../../domain/membership';
import { formatClock, scheduledDays, shiftFor } from '../../domain/schedule';
import type { Shift } from '../../domain/schema';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';

interface GridRow {
  view: MemberView;
  /** Các thứ tập thuộc ca này. */
  days: Weekday[];
}

function rowsOfShift(
  views: readonly MemberView[],
  shift: Shift | null,
  shifts: readonly Shift[],
): GridRow[] {
  return views.flatMap((view) => {
    if (view.member.archived) return [];
    const days = scheduledDays(view.member.schedule).filter(
      (day) => shiftFor(view.member.schedule[`${day}`] as string, shifts)?.id === shift?.id,
    );
    return days.length > 0 ? [{ view, days }] : [];
  });
}

export function SchedulePage() {
  const { views, settings, allows } = useAppData();
  const shifts = [...settings.shifts].sort((a, b) => a.start.localeCompare(b.start));
  const other = rowsOfShift(views, null, shifts);
  const unscheduled = views.filter(
    (view) => !view.member.archived && scheduledDays(view.member.schedule).length === 0,
  );

  return (
    <Page title="Lịch tuần" subtitle="Số người mỗi ca theo từng ngày">
      {shifts.map((shift) => (
        <Section
          key={shift.id}
          title={`${shift.name} ${formatClock(shift.start)}–${formatClock(shift.end)}`}
        >
          <WeekGrid rows={rowsOfShift(views, shift, shifts)} />
        </Section>
      ))}
      {other.length > 0 && (
        <Section title="Giờ khác">
          <WeekGrid rows={other} />
        </Section>
      )}
      {unscheduled.length > 0 && (
        <Section title="Chưa xếp lịch">
          <ul className="list">
            {unscheduled.map(({ member }) => (
              <li key={member.id} className="row">
                <Link
                  href={allows('members') ? `/members/${member.id}/edit` : `/members/${member.id}`}
                  className="row-main"
                >
                  <span className="member-name">{member.name}</span>
                  <span className="row-detail">{member.scheduleNote || 'Chưa có lịch'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}

function WeekGrid({ rows }: { rows: GridRow[] }) {
  const { today } = useAppData();
  const current = weekdayOf(today);
  if (rows.length === 0) return <p className="empty-line">Chưa có ai trong ca này.</p>;
  return (
    <div className="grid-wrap">
      <table className="week-grid">
        <thead>
          <tr>
            <th scope="col">Học viên</th>
            {WEEKDAYS.map((day) => (
              <th key={day} scope="col" className={day === current ? 'current' : undefined}>
                {weekdayShort(day)}
              </th>
            ))}
          </tr>
          <tr className="totals">
            <th scope="row">Tổng</th>
            {WEEKDAYS.map((day) => (
              <td key={day} className={day === current ? 'current' : undefined}>
                {rows.filter((row) => row.days.includes(day)).length || ''}
              </td>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ view, days }) => (
            <tr key={view.member.id}>
              <th scope="row">
                <Link href={`/members/${view.member.id}`}>{view.member.name}</Link>
              </th>
              {WEEKDAYS.map((day) => (
                <td key={day} className={day === current ? 'current' : undefined}>
                  {days.includes(day) && <Check aria-label="Có tập" />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
