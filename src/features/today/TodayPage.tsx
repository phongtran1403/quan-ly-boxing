import { Check, ChevronLeft, ChevronRight, MessageCircle, Plus, Settings } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';
import { repository } from '../../data';
import { awaitingAnswer } from '../../domain/access';
import {
  addDays,
  formatDate,
  formatDayMonth,
  weekdayLong,
  weekdayOf,
  type ISODate,
} from '../../domain/dates';
import {
  buildRoster,
  needsRenewal,
  reminderMessage,
  upcomingBirthdays,
  type MemberView,
  type RosterEntry,
  type RosterGroup,
} from '../../domain/membership';
import { formatClock } from '../../domain/schedule';
import {
  focusOn,
  formatWeek,
  lessonId,
  summarizeLesson,
  trainingWeekOf,
} from '../../domain/training';
import { zaloLink } from '../../platform/contact';
import { useFeedback } from '../../ui/Feedback';
import { MemberRow, StatusText } from '../../ui/member';
import { Page, Section } from '../../ui/Page';
import { Picker } from '../../ui/Picker';
import { useAppData } from '../AppData';
import { AdjustmentRow } from '../income/AdjustmentRow';
import { describeSyncState, useSyncState } from '../syncState';

const BIRTHDAY_WINDOW_DAYS = 7;

export function TodayPage() {
  const { today, views } = useAppData();
  // Lệch so với hôm nay, để qua nửa đêm màn hình tự sang ngày mới.
  const [offset, setOffset] = useState(0);
  const date = addDays(today, offset);
  const weekday = weekdayLong(weekdayOf(date));

  return (
    <Page
      title={offset === 0 ? 'Hôm nay' : offset === -1 ? 'Hôm qua' : weekday}
      subtitle={`${weekday}, ${formatDate(date)}`}
      actions={
        <div className="topbar-actions">
          {offset !== 0 && (
            <button type="button" className="button on-dark" onClick={() => setOffset(0)}>
              Hôm nay
            </button>
          )}
          <button
            type="button"
            className="icon-button on-dark"
            aria-label="Ngày trước"
            onClick={() => setOffset(offset - 1)}
          >
            <ChevronLeft aria-hidden />
          </button>
          <button
            type="button"
            className="icon-button on-dark"
            aria-label="Ngày sau"
            onClick={() => setOffset(offset + 1)}
          >
            <ChevronRight aria-hidden />
          </button>
          {offset === 0 && <SettingsLink />}
        </div>
      }
    >
      {offset === 0 && <Approvals />}
      {views.length === 0 ? (
        <FirstRun />
      ) : (
        <>
          <LessonOfDay date={date} />
          <Roster date={date} />
          {offset === 0 && (
            <>
              <Renewals views={needsRenewal(views)} />
              <Birthdays />
            </>
          )}
        </>
      )}
    </Page>
  );
}

/** Đồng bộ có vấn đề thì nút Cài đặt có chấm đỏ, vì đó là chỗ xử lý. */
function SettingsLink() {
  const { text, tone } = describeSyncState(useSyncState());
  const needsCare = tone === 'bad';
  return (
    <Link
      href="/settings"
      className={needsCare ? 'icon-button on-dark alert' : 'icon-button on-dark'}
      aria-label={needsCare ? `Cài đặt. ${text}` : 'Cài đặt'}
    >
      <Settings aria-hidden />
    </Link>
  );
}

/** Những khoản chi, khoản trừ đang chờ chính người này trả lời. */
function Approvals() {
  const { books, access, hasAccount, coaches } = useAppData();
  const waiting = awaitingAnswer(books.adjustments, access, hasAccount);
  if (waiting.length === 0) return null;
  return (
    <Section title="Chờ bạn duyệt" aside={`${waiting.length} khoản`}>
      <ul className="list">
        {waiting.map((item) => (
          <AdjustmentRow key={item.id} item={item} showCoach={coaches.length > 1} />
        ))}
      </ul>
    </Section>
  );
}

function FirstRun() {
  const { access } = useAppData();
  if (!access.isAdmin)
    return (
      <div className="empty">
        <h2>Chưa có học viên</h2>
        <p>Danh sách sẽ hiện ở đây khi phòng tập thêm học viên và máy tải xong dữ liệu.</p>
      </div>
    );
  return (
    <div className="empty">
      <h2>Sổ còn trống</h2>
      <p>Nhập file Excel đang dùng để đưa toàn bộ học viên, gói tập và hoa hồng vào đây.</p>
      <Link href="/settings/import" className="button primary">
        Nhập từ Excel
      </Link>
      <Link href="/members/new" className="button">
        Thêm học viên bằng tay
      </Link>
    </div>
  );
}

/** Lối tắt tới giáo án của ngày. Chỉ hiện khi đã dùng phần giáo án. */
function LessonOfDay({ date }: { date: ISODate }) {
  const { lessons, settings, allows } = useAppData();
  const focus = focusOn(date, settings.weekFocus);
  if (lessons.length === 0 || !focus) return null;
  const week = trainingWeekOf(date);
  const lesson = lessons.find((item) => item.id === lessonId(week, focus));
  if (!lesson && !allows('lessons')) return null;
  return (
    <Section title="Giáo án" aside={formatWeek(week)}>
      <ul className="list">
        <li className="row">
          <Link
            href={lesson ? `/training/lessons/${lesson.id}` : `/training/new/${date}`}
            className="row-main"
          >
            <span className="member-name">{focus}</span>
            <span className="row-summary">
              {lesson ? summarizeLesson(lesson.content) : 'Chưa soạn, bấm để soạn'}
            </span>
          </Link>
          <ChevronRight className="row-arrow" aria-hidden />
        </li>
      </ul>
    </Section>
  );
}

function Roster({ date }: { date: ISODate }) {
  const { views, attendance, settings, today, allows } = useAppData();
  const [picking, setPicking] = useState(false);
  const groups = buildRoster(views, attendance, settings.shifts, date);
  const listed = new Set(
    groups.flatMap((group) => group.entries.map((entry) => entry.view.member.id)),
  );

  return (
    <>
      {groups.map((group) => (
        <RosterSection key={group.title} group={group} date={date} />
      ))}
      {groups.length === 0 && (
        <p className="empty-line">
          Không có ai xếp lịch {date === today ? 'hôm nay' : 'ngày này'}.
        </p>
      )}
      {allows('attendance') && (
        <button type="button" className="button add-line" onClick={() => setPicking(true)}>
          <Plus aria-hidden /> Thêm người tập ngoài lịch
        </button>
      )}
      {picking && (
        <Picker
          title="Ai tập ngoài lịch?"
          searchLabel="Tìm theo tên"
          items={views
            .filter((view) => !listed.has(view.member.id))
            // Người đang tập lên trước, người đã nghỉ xuống cuối.
            .sort((a, b) => Number(a.member.archived) - Number(b.member.archived))
            .map((view) => ({
              id: view.member.id,
              title: view.member.name,
              detail: <StatusText view={view} />,
            }))}
          onClose={() => setPicking(false)}
          onPick={(memberId) => {
            setPicking(false);
            void repository.setAttendance(date, memberId, true);
          }}
        />
      )}
    </>
  );
}

function RosterSection({ group, date }: { group: RosterGroup; date: ISODate }) {
  const present = group.entries.filter((entry) => entry.present).length;
  const { shift } = group;
  return (
    <Section
      title={
        shift ? `${shift.name} ${formatClock(shift.start)}–${formatClock(shift.end)}` : group.title
      }
      aside={
        <span className="tally">
          <strong>{present}</strong>/{group.entries.length} có mặt
        </span>
      }
    >
      <ul className="list">
        {group.entries.map((entry) => (
          <RosterRow
            key={entry.view.member.id}
            entry={entry}
            date={date}
            showTime={entry.time !== null && entry.time !== shift?.start}
          />
        ))}
      </ul>
    </Section>
  );
}

function RosterRow({
  entry,
  date,
  showTime,
}: {
  entry: RosterEntry;
  date: ISODate;
  showTime: boolean;
}) {
  const { allows } = useAppData();
  const { view, present, time } = entry;
  const { member, status } = view;
  const needsAttention = status === 'expired' || status === 'expiring';
  return (
    <li className="row">
      <button
        type="button"
        role="checkbox"
        aria-checked={present}
        className="check-row"
        disabled={!allows('attendance')}
        onClick={() => void repository.setAttendance(date, member.id, !present)}
      >
        <span className="check-mark">{present && <Check aria-hidden />}</span>
        <span className="check-body">
          <span className="member-name">{member.name}</span>
          {(showTime || needsAttention || view.sessionsLeft !== null) && (
            <span className="row-detail">
              {showTime && time && <span>{formatClock(time)}</span>}
              {(needsAttention || view.sessionsLeft !== null) && <StatusText view={view} />}
            </span>
          )}
        </span>
      </button>
      <Link
        href={`/members/${member.id}`}
        className="icon-button"
        aria-label={`Mở hồ sơ ${member.name}`}
      >
        <ChevronRight aria-hidden />
      </Link>
    </li>
  );
}

function Renewals({ views }: { views: MemberView[] }) {
  if (views.length === 0) return null;
  return (
    <Section title="Cần đóng tiền" aside={`${views.length} người`}>
      <ul className="list">
        {views.map((view) => (
          <MemberRow
            key={view.member.id}
            view={view}
            detail={<StatusText view={view} />}
            trailing={view.member.phone && <RemindLink view={view} />}
          />
        ))}
      </ul>
    </Section>
  );
}

/** Mở Zalo của khách, đồng thời chép sẵn lời nhắc để dán. */
function RemindLink({ view }: { view: MemberView }) {
  const { toast } = useFeedback();
  return (
    <a
      className="button small"
      href={zaloLink(view.member.phone)}
      target="_blank"
      rel="noreferrer"
      aria-label={`Nhắc ${view.member.name} qua Zalo`}
      onClick={() => {
        navigator.clipboard
          .writeText(reminderMessage(view))
          .then(() => toast('Đã chép lời nhắc. Dán vào khung chat Zalo để gửi.'))
          .catch(() => toast('Không chép được lời nhắc, hãy gõ tin trong Zalo.'));
      }}
    >
      <MessageCircle aria-hidden /> Nhắc
    </a>
  );
}

function Birthdays() {
  const { views, today } = useAppData();
  const birthdays = upcomingBirthdays(
    views.map((view) => view.member),
    today,
    BIRTHDAY_WINDOW_DAYS,
  );
  if (birthdays.length === 0) return null;
  return (
    <Section title="Sinh nhật sắp tới">
      <ul className="list">
        {birthdays.map(({ member, inDays }) => (
          <li key={member.id} className="row">
            <Link href={`/members/${member.id}`} className="row-main">
              <span className="member-name">{member.name}</span>
              <span className="row-detail">
                {inDays === 0
                  ? 'Hôm nay'
                  : `${formatDayMonth(addDays(today, inDays))}, còn ${inDays} ngày`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
