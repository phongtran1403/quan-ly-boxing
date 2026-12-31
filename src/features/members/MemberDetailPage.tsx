import { MessageCircle, MessageSquare, Pencil, Phone } from 'lucide-react';
import { Link, Redirect } from 'wouter';
import { repository } from '../../data';
import { ageOn, daysBetween, formatDate } from '../../domain/dates';
import {
  describeRemaining,
  hasTicket,
  reminderMessage,
  type MemberView,
} from '../../domain/membership';
import { formatMoney, formatPercent } from '../../domain/money';
import { formatSchedule } from '../../domain/schedule';
import type { Package } from '../../domain/schema';
import { formatPhone } from '../../domain/text';
import { callLink, smsLink, zaloLink } from '../../platform/contact';
import { useFeedback } from '../../ui/Feedback';
import { Page, Section } from '../../ui/Page';
import { useAppData } from '../AppData';
import { AttendanceCalendar } from './AttendanceCalendar';
import { Ticket } from './Ticket';
import { useCanEditPackage } from './useCanEditPackage';

export function MemberDetailPage({ id }: { id: string }) {
  const { viewById, today, allows } = useAppData();
  const view = viewById.get(id);
  if (!view) return <Redirect to="/members" replace />;

  const { member, packages } = view;
  const schedule = formatSchedule(member.schedule, member.scheduleNote);

  return (
    <Page
      title={member.name}
      subtitle={schedule || 'Chưa có lịch tập'}
      backTo="/members"
      actions={
        allows('members') && (
          <Link href={`/members/${id}/edit`} className="icon-button on-dark" aria-label="Sửa hồ sơ">
            <Pencil aria-hidden />
          </Link>
        )
      }
    >
      {member.phone && <ContactBar view={view} />}
      <CurrentPackage view={view} />

      <Section title="Ngày đã tập">
        <AttendanceCalendar memberId={id} />
      </Section>

      <Section title="Hồ sơ">
        <dl className="facts">
          <Fact label="Điện thoại" value={formatPhone(member.phone)} />
          <Fact
            label="Ngày sinh"
            value={
              member.birthday &&
              `${formatDate(member.birthday)} (${ageOn(member.birthday, today)} tuổi)`
            }
          />
          <Fact label="Mong muốn" value={member.goal} />
          <Fact label="Ghi chú" value={member.note} />
        </dl>
      </Section>

      <Section title="Các lần đóng tiền" aside={`${packages.length} lần`}>
        <ul className="list">
          {packages.map((item) => (
            <PackageRow key={item.id} item={item} memberId={id} />
          ))}
          {packages.length === 0 && <li className="empty-line">Chưa đóng lần nào.</li>}
        </ul>
      </Section>

      {allows('members') && <ArchiveButton view={view} />}
    </Page>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={value ? undefined : 'muted'}>{value || 'Chưa ghi'}</dd>
    </div>
  );
}

function ContactBar({ view }: { view: MemberView }) {
  const { toast } = useFeedback();
  const { phone } = view.member;
  const remind = view.status === 'expired' || view.status === 'expiring';
  const message = remind ? reminderMessage(view) : '';
  return (
    <div className="contact-bar">
      <a className="button" href={callLink(phone)}>
        <Phone aria-hidden /> Gọi
      </a>
      <a
        className="button"
        href={zaloLink(phone)}
        target="_blank"
        rel="noreferrer"
        onClick={() => {
          if (!message) return;
          navigator.clipboard
            .writeText(message)
            .then(() => toast('Đã chép lời nhắc. Dán vào khung chat Zalo để gửi.'))
            .catch(() => toast('Không chép được lời nhắc, hãy gõ tin trong Zalo.'));
        }}
      >
        <MessageCircle aria-hidden /> Zalo
      </a>
      <a className="button" href={smsLink(phone, message)}>
        <MessageSquare aria-hidden /> Nhắn tin
      </a>
    </div>
  );
}

function CurrentPackage({ view }: { view: MemberView }) {
  const { member, current, status } = view;
  const { today, allows } = useAppData();
  const renewLink = allows('packages') && (
    <Link
      href={`/members/${member.id}/packages/new`}
      className={hasTicket(view) ? 'button' : 'button primary'}
    >
      {current ? 'Gia hạn' : 'Ghi lần đóng tiền đầu tiên'}
    </Link>
  );
  if (!current)
    return (
      <div className="package-card">
        <p className="package-remaining">Chưa có gói tập</p>
        {renewLink}
      </div>
    );
  if (hasTicket(view))
    return (
      <>
        <Ticket view={view} />
        {renewLink}
      </>
    );

  const progress = packageProgress(current, today);
  return (
    <div className={`package-card ${status}`}>
      <p className="package-remaining">{describeRemaining(view)}</p>
      {progress && (
        <>
          <div
            className="progress"
            role="progressbar"
            aria-label={progress.label}
            aria-valuenow={Math.round(progress.ratio * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ inlineSize: `${progress.ratio * 100}%` }} />
          </div>
          <p className="package-dates">{progress.label}</p>
        </>
      )}
      {renewLink}
    </div>
  );
}

/** Thời gian đã trôi qua của gói tính theo tháng. */
function packageProgress(item: Package, today: string): { ratio: number; label: string } | null {
  if (!item.endOn) return null;
  const label = item.paidOn
    ? `${formatDate(item.paidOn)} đến ${formatDate(item.endOn)}`
    : `Hạn đến ${formatDate(item.endOn)}`;
  const length = item.paidOn ? daysBetween(item.paidOn, item.endOn) : 0;
  return {
    ratio:
      item.paidOn && length > 0
        ? Math.min(1, Math.max(0, daysBetween(item.paidOn, today) / length))
        : 1,
    label,
  };
}

function PackageRow({ item, memberId }: { item: Package; memberId: string }) {
  const { allows } = useAppData();
  const canEdit = useCanEditPackage(item.id);
  // Số tiền khách đóng chỉ hiện cho người được ghi đóng tiền.
  const showsMoney = allows('packages');
  const extraDays = item.extensions.reduce((sum, { days }) => sum + days, 0);
  const period = [
    item.totalSessions && `${item.totalSessions} buổi`,
    item.endOn && `đến ${formatDate(item.endOn)}`,
    extraDays > 0 && `đã cộng ${extraDays} ngày`,
    showsMoney && item.discount > 0 && `giảm ${formatPercent(item.discount)}`,
    item.note,
  ].filter(Boolean);
  const content = (
    <>
      <span>
        <span className="member-name">{formatDate(item.paidOn) || 'Không rõ ngày'}</span>
        <span className="row-detail">{period.join(' · ')}</span>
      </span>
      <span className="amount">
        {showsMoney && item.amount !== null && formatMoney(item.amount)}
      </span>
    </>
  );
  return (
    <li className="row">
      {canEdit ? (
        <Link href={`/members/${memberId}/packages/${item.id}`} className="row-main split">
          {content}
        </Link>
      ) : (
        <div className="row-main split">{content}</div>
      )}
    </li>
  );
}

function ArchiveButton({ view }: { view: MemberView }) {
  const { toast } = useFeedback();
  const { member } = view;
  return (
    <button
      type="button"
      className="button add-line"
      onClick={() => {
        void repository
          .save('members', { ...member, archived: !member.archived })
          .then(() =>
            toast(
              member.archived
                ? `${member.name} đã tập lại.`
                : `Đã chuyển ${member.name} sang mục Đã nghỉ.`,
            ),
          );
      }}
    >
      {member.archived ? 'Cho tập lại' : 'Chuyển sang Đã nghỉ'}
    </button>
  );
}
