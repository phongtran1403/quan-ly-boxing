import { groupBy } from './collections';
import {
  addDays,
  addMonths,
  daysBetween,
  daysUntilBirthday,
  weekdayOf,
  type ISODate,
} from './dates';
import type { Attendance, Member, Package, Settings, Shift } from './schema';
import { shiftFor } from './schedule';

export type MemberStatus = 'active' | 'expiring' | 'expired' | 'none' | 'archived';

export interface MemberView {
  member: Member;
  /** Mọi lần đóng tiền, mới nhất trước. */
  packages: Package[];
  current: Package | null;
  /** Những ngày đã tích vào gói hiện tại, cũ trước. */
  stamps: ISODate[];
  usedSessions: number;
  sessionsLeft: number | null;
  daysLeft: number | null;
  status: MemberStatus;
}

function comparePackages(a: Package, b: Package): number {
  return (
    (b.paidOn ?? '').localeCompare(a.paidOn ?? '') ||
    (b.endOn ?? '9999').localeCompare(a.endOn ?? '9999') ||
    b.id.localeCompare(a.id)
  );
}

/** Điểm danh kể từ ngày đóng tiền thì tính vào gói hiện tại, trừ những buổi gói cũ đã gánh. */
function stampsOf(current: Package, attendedDates: readonly ISODate[]): ISODate[] {
  const { paidOn, countFrom = '' } = current;
  return attendedDates.filter((date) => date >= (paidOn ?? '') && date >= countFrom).sort();
}

/**
 * Gói mới đếm buổi từ ngày nào: sau buổi cuối mà gói cũ còn gánh được. Khách tập buổi cuối của vé
 * rồi đóng tiền ngay hôm đó thì buổi ấy thuộc vé cũ, vé mới không trừ thêm lần nữa.
 */
export function countingStart({ current, stamps }: MemberView): ISODate | undefined {
  if (!current) return undefined;
  const { totalSessions, usedBefore, endOn } = current;
  const covered = stamps
    .slice(0, Math.max(0, (totalSessions ?? Infinity) - usedBefore))
    .filter((date) => !endOn || date <= endOn);
  const last = covered[covered.length - 1];
  return last && addDays(last, 1);
}

/** Vé tích: gói tính theo số buổi, đi ngày nào HLV tích ngày đó. */
export function hasTicket(view: Pick<MemberView, 'current'>): boolean {
  return view.current?.totalSessions != null;
}

export function buildMemberView(
  member: Member,
  memberPackages: readonly Package[],
  attendedDates: readonly ISODate[],
  today: ISODate,
  settings: Pick<Settings, 'warnDays' | 'warnSessions'>,
): MemberView {
  const packages = [...memberPackages].sort(comparePackages);
  const current = packages[0] ?? null;
  const stamps = current ? stampsOf(current, attendedDates) : [];
  // Buổi đã tập = buổi có từ trước khi dùng ứng dụng + số ngày đã tích.
  const usedSessions = (current?.usedBefore ?? 0) + stamps.length;
  const sessionsLeft = current?.totalSessions != null ? current.totalSessions - usedSessions : null;
  const daysLeft = current?.endOn ? daysBetween(today, current.endOn) : null;

  let status: MemberStatus;
  if (member.archived) status = 'archived';
  else if (daysLeft === null && sessionsLeft === null) status = 'none';
  else if ((daysLeft ?? 0) < 0 || (sessionsLeft ?? 1) <= 0) status = 'expired';
  else if (
    (daysLeft ?? Infinity) <= settings.warnDays ||
    (sessionsLeft ?? Infinity) <= settings.warnSessions
  )
    status = 'expiring';
  else status = 'active';

  return { member, packages, current, stamps, usedSessions, sessionsLeft, daysLeft, status };
}

export function buildMemberViews(
  members: readonly Member[],
  packages: readonly Package[],
  attendance: readonly Attendance[],
  today: ISODate,
  settings: Pick<Settings, 'warnDays' | 'warnSessions'>,
): MemberView[] {
  const packagesByMember = groupBy(packages, (item) => item.memberId);
  const attendanceByMember = groupBy(attendance, (item) => item.memberId);
  return members.map((member) =>
    buildMemberView(
      member,
      packagesByMember.get(member.id) ?? [],
      (attendanceByMember.get(member.id) ?? []).map((item) => item.date),
      today,
      settings,
    ),
  );
}

/** Câu mô tả hạn gói, ví dụ "Còn 12 ngày", "Quá hạn 3 ngày", "Còn 5 buổi". */
export function describeRemaining(view: MemberView): string {
  if (view.status === 'none') return view.current ? 'Chưa ghi hạn tập' : 'Chưa có gói tập';
  const parts: string[] = [];
  if (view.sessionsLeft !== null)
    parts.push(
      view.sessionsLeft > 0
        ? `Còn ${view.sessionsLeft.toLocaleString('vi-VN')} buổi`
        : 'Hết số buổi',
    );
  if (view.daysLeft !== null)
    parts.push(
      view.daysLeft < 0
        ? `Quá hạn ${-view.daysLeft} ngày`
        : view.daysLeft === 0
          ? 'Hết hạn hôm nay'
          : `Còn ${view.daysLeft} ngày`,
    );
  return parts.join(' · ');
}

/** Người cần thu tiền: đã hết hoặc sắp hết hạn, gấp nhất trước. */
export function needsRenewal(views: readonly MemberView[]): MemberView[] {
  const urgency = (view: MemberView) =>
    Math.min(view.daysLeft ?? Infinity, view.sessionsLeft ?? Infinity);
  return views
    .filter((view) => view.status === 'expired' || view.status === 'expiring')
    .sort((a, b) => urgency(a) - urgency(b) || a.member.name.localeCompare(b.member.name, 'vi'));
}

export interface UpcomingBirthday {
  member: Member;
  inDays: number;
}

export function upcomingBirthdays(
  members: readonly Member[],
  today: ISODate,
  withinDays: number,
): UpcomingBirthday[] {
  return members
    .flatMap((member) =>
      member.birthday && !member.archived
        ? [{ member, inDays: daysUntilBirthday(member.birthday, today) }]
        : [],
    )
    .filter((item) => item.inDays <= withinDays)
    .sort((a, b) => a.inDays - b.inDays);
}

export interface RosterEntry {
  view: MemberView;
  /** null = tập ngoài lịch. */
  time: string | null;
  present: boolean;
}

export interface RosterGroup {
  /** null = các giờ không thuộc ca nào, hoặc tập ngoài lịch. */
  shift: Shift | null;
  title: string;
  entries: RosterEntry[];
}

/**
 * Danh sách tập của một ngày, chia theo ca. Người còn vé tích có thể đến bất cứ hôm nào nên
 * ngày nào cũng có mặt trong danh sách; người tập bù/ngoài lịch nằm ở nhóm cuối.
 */
export function buildRoster(
  views: readonly MemberView[],
  attendance: readonly Attendance[],
  shifts: readonly Shift[],
  date: ISODate,
): RosterGroup[] {
  const present = new Set(
    attendance.filter((item) => item.date === date).map((item) => item.memberId),
  );
  const day = weekdayOf(date);
  const groups = new Map<string, RosterGroup>();
  const orderedShifts = [...shifts].sort((a, b) => a.start.localeCompare(b.start));
  for (const shift of orderedShifts)
    groups.set(shift.id, { shift, title: shift.name, entries: [] });
  const other: RosterGroup = { shift: null, title: 'Giờ khác', entries: [] };
  const tickets: RosterGroup = { shift: null, title: 'Vé tích', entries: [] };
  const extra: RosterGroup = { shift: null, title: 'Tập ngoài lịch', entries: [] };

  for (const view of views) {
    const time = view.member.archived ? undefined : view.member.schedule[`${day}`];
    const isPresent = present.has(view.member.id);
    if (time) {
      const shift = shiftFor(time, shifts);
      const group = (shift && groups.get(shift.id)) ?? other;
      group.entries.push({ view, time, present: isPresent });
    } else if (hasTicket(view) && (view.status === 'active' || view.status === 'expiring'))
      tickets.entries.push({ view, time: null, present: isPresent });
    else if (isPresent) extra.entries.push({ view, time: null, present: true });
  }

  return [...groups.values(), other, tickets, extra]
    .filter((group) => group.entries.length > 0)
    .map((group) => ({
      ...group,
      entries: group.entries.sort(
        (a, b) =>
          (a.time ?? '').localeCompare(b.time ?? '') ||
          a.view.member.name.localeCompare(b.view.member.name, 'vi'),
      ),
    }));
}

/**
 * Hạn mới khi gia hạn: nối tiếp hạn cũ nếu còn hạn, ngược lại tính từ ngày đóng tiền.
 */
export function renewalEnd(paidOn: ISODate, months: number, currentEnd: ISODate | null): ISODate {
  return addMonths(currentEnd && currentEnd > paidOn ? currentEnd : paidOn, months);
}

export function reminderMessage(view: MemberView): string {
  const { member, current, daysLeft, sessionsLeft } = view;
  const [, month, day] = (current?.endOn ?? '').split('-');
  const reason =
    sessionsLeft !== null && sessionsLeft <= 0
      ? 'đã tập hết số buổi'
      : sessionsLeft !== null && daysLeft === null
        ? `còn ${sessionsLeft.toLocaleString('vi-VN')} buổi`
        : (daysLeft ?? 0) < 0
          ? `đã hết hạn từ ngày ${day}/${month}`
          : `sẽ hết hạn ngày ${day}/${month}`;
  return `Chào ${member.name}, gói tập boxing của mình ${reason}. Mình gia hạn để giữ lịch tập nhé!`;
}
