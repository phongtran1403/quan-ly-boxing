import { monthOf, type ISODate, type MonthKey, type Weekday } from '../domain/dates';
import { formatMoney, parseMoney } from '../domain/money';
import { formatSchedule, parseSchedule, scheduledDays } from '../domain/schedule';
import type { Draft, Member, Package, Payroll, Revenue, Shift } from '../domain/schema';
import { nameKey, normalizePhone, searchable } from '../domain/text';
import { ExcelFormatError, serialToISO, type Cell, type Sheet } from './readXlsx';

export interface ImportData {
  members: Draft<Member>[];
  packages: Draft<Package>[];
  revenues: Draft<Revenue>[];
  payrolls: Draft<Payroll>[];
  shifts: Shift[];
  /** Chỗ dữ liệu trong file mâu thuẫn hoặc không đọc được, để người dùng tự kiểm tra. */
  warnings: string[];
}

type Row = readonly (Cell | undefined)[];

/** Mã ổn định theo nội dung: nhập lại cùng một file, hoặc nhập trên hai máy, không sinh bản trùng. */
function stableId(prefix: string, ...parts: (string | number | null)[]): string {
  const text = parts.join('|');
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${prefix}-${(h2 >>> 0).toString(36)}${(h1 >>> 0).toString(36)}`;
}

function text(cell: Cell | undefined): string {
  return cell?.value == null ? '' : String(cell.value).trim();
}

function number(cell: Cell | undefined): number | null {
  return typeof cell?.value === 'number' ? cell.value : null;
}

/** Ô gõ tay, không phải kết quả công thức. */
function isTyped(cell: Cell | undefined): boolean {
  return cell?.formula == null;
}

function money(cell: Cell | undefined): number | null {
  return number(cell) ?? parseMoney(text(cell));
}

function date(cell: Cell | undefined): ISODate | null {
  const serial = number(cell);
  if (serial !== null) return serial > 0 ? serialToISO(serial) : null;
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text(cell));
  if (!match) return null;
  const [, day = '', month = '', year = ''] = match;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** Xám ở mọi độ đậm, trừ trắng và đen: quy ước "đã nghỉ" trong file gốc. */
function isGrey(fill: string | null | undefined): boolean {
  if (!fill) return false;
  const [red = 0, green = 0, blue = 0] = [0, 2, 4].map((at) =>
    parseInt(fill.slice(at, at + 2), 16),
  );
  return red === green && green === blue && red > 0x20 && red < 0xe0;
}

/** Vàng: khách được đánh dấu trong file gốc. */
function isGold(fill: string | null | undefined): boolean {
  if (!fill) return false;
  const [red = 0, green = 0, blue = 0] = [0, 2, 4].map((at) =>
    parseInt(fill.slice(at, at + 2), 16),
  );
  return red > 0xd0 && green > 0x90 && blue < 0x80;
}

const MEMBER_COLUMNS = {
  discount: 'giam gia',
  name: 'ten khach hang',
  phone: 'so dien thoai',
  birthday: 'ngay sinh',
  schedule: 'thoi gian tap',
  goal: 'mong muon tap luyen',
  paidOn: 'ngay dong tien',
  totalSessions: 'tong so buoi',
  endOn: 'ngay ket thuc',
  amount: 'so tien nop',
  used: 'so buoi tap luyen',
  left: 'so buoi con lai',
  note: 'ghi chu',
} as const;
type MemberColumn = keyof typeof MEMBER_COLUMNS;

function findMemberColumns(sheet: Sheet): Map<MemberColumn, number> | null {
  const header = (sheet.rows[0] ?? []).map((cell) => searchable(text(cell)));
  if (!header.includes(MEMBER_COLUMNS.name)) return null;
  return new Map(
    (Object.entries(MEMBER_COLUMNS) as [MemberColumn, string][])
      .map(([key, label]) => [key, header.indexOf(label)] as const)
      .filter(([, column]) => column >= 0),
  );
}

function parseMembers(sheet: Sheet, columns: Map<MemberColumn, number>, output: ImportData): void {
  const byIdentity = new Map<string, Draft<Member>>();

  for (const row of sheet.rows.slice(1)) {
    const at = (column: MemberColumn) => row[columns.get(column) ?? -1];
    const name = text(at('name')).replace(/\s+/g, ' ');
    if (!name) continue;

    const phone = normalizePhone(text(at('phone')));
    const birthday = date(at('birthday'));
    const paidOn = date(at('paidOn'));
    const endOn = date(at('endOn'));
    const archived = isGrey(at('name')?.fill);
    const { schedule, note: scheduleNote } = parseSchedule(text(at('schedule')));

    // Cùng tên và cùng số điện thoại = một người đóng tiền nhiều lần.
    const identity = `${nameKey(name)}|${phone || birthday || paidOn || ''}`;
    let member = byIdentity.get(identity);
    if (!member) {
      member = {
        id: stableId('m', identity),
        name,
        phone,
        birthday,
        schedule,
        scheduleNote,
        goal: text(at('goal')),
        note: '',
        starred: isGold(at('name')?.fill),
        archived,
      };
      byIdentity.set(identity, member);
      output.members.push(member);
      if (scheduleNote)
        output.warnings.push(
          `${name}: lịch "${scheduleNote}" không có đủ thứ và giờ, được giữ dạng ghi chú.`,
        );
    } else if (!archived) member.archived = false;

    // Ô số buổi trong file gốc có chỗ bị định dạng nhầm thành ngày; giá trị số vẫn đúng.
    const totalSessions = number(at('totalSessions')) || null;
    const usedBefore = Math.max(0, number(at('used')) ?? 0);
    const amount = money(at('amount'));
    if (!paidOn && !endOn && !totalSessions && amount === null) continue;

    if (paidOn && endOn && endOn < paidOn)
      output.warnings.push(`${name}: ngày kết thúc đứng trước ngày đóng tiền, cần sửa lại.`);
    const statedLeft = isTyped(at('left')) ? number(at('left')) : null;
    if (totalSessions && statedLeft !== null && statedLeft !== totalSessions - usedBefore)
      output.warnings.push(
        `${name}: file ghi còn ${decimal(statedLeft)} buổi nhưng ${decimal(totalSessions)} − ${decimal(usedBefore)} = ${decimal(totalSessions - usedBefore)}; ứng dụng dùng số tính lại.`,
      );

    output.packages.push({
      id: stableId('p', member.id, paidOn, endOn, amount),
      memberId: member.id,
      paidOn,
      endOn,
      totalSessions,
      usedBefore,
      amount,
      discount: Math.min(1, Math.max(0, number(at('discount')) ?? 0)),
      note: text(at('note')),
    });
  }
}

function decimal(value: number): string {
  return value.toLocaleString('vi-VN');
}

function monthNumber(cell: Cell | undefined): number | null {
  const match = /^t(?:hang)?\s*(\d{1,2})$/.exec(searchable(text(cell)));
  const month = Number(match?.[1]);
  return month >= 1 && month <= 12 ? month : null;
}

const PAID_MARK = /^da (tt|thanh toan)/;

/** "(31-16)/31" → 15/31; "21/30" → 21/30. */
function parseWorkedDays(cell: Cell | undefined): { workedDays: number; totalDays: number } | null {
  const match = /^\(?\s*(\d+)\s*(?:-\s*(\d+))?\s*\)?\s*\/\s*(\d+)$/.exec(cell?.formula ?? '');
  if (!match) return null;
  const workedDays = Number(match[1]) - Number(match[2] ?? 0);
  const totalDays = Number(match[3]);
  return workedDays >= 0 && totalDays > 0 && workedDays <= totalDays
    ? { workedDays, totalDays }
    : null;
}

/** Mỗi tháng là một khối 4 cột: tỉ lệ, khách hàng, doanh thu, hoa hồng; cột thứ 5 là khoảng trống ghi chú. */
function parseCommissions(sheet: Sheet, latestMonth: MonthKey, output: ImportData): void {
  const [monthRow = [], headerRow = []] = sheet.rows;
  const [latestYear = 0, latestMonthNumber = 0] = latestMonth.split('-').map(Number);

  headerRow.forEach((cell, start) => {
    if (searchable(text(cell)) !== 'ti le hh') return;
    const value = monthNumber(monthRow[start]);
    if (!value) return;
    const year = value <= latestMonthNumber ? latestYear : latestYear - 1;
    const month: MonthKey = `${year}-${String(value).padStart(2, '0')}`;
    const block = sheet.rows.slice(2).map((row) => row.slice(start, start + 5));
    const totalAt = block.findIndex((row) => /^sum\(/i.test(row[2]?.formula ?? ''));
    const dataRows = totalAt < 0 ? block : block.slice(0, totalAt);
    const footer = totalAt < 0 ? [] : block.slice(totalAt);

    const seen = new Map<string, number>();
    let total = 0;
    dataRows.forEach((row, order) => {
      const payer = text(row[1]).replace(/\s+/g, ' ');
      if (!payer) return;
      const amount = money(row[2]);
      if (amount === null) {
        output.warnings.push(
          `Hoa hồng T${value}: "${payer}" chưa có doanh thu nên không được nhập.`,
        );
        return;
      }
      const occurrence = (seen.get(nameKey(payer)) ?? 0) + 1;
      seen.set(nameKey(payer), occurrence);
      total += amount;
      output.revenues.push({
        id: stableId('r', month, nameKey(payer), occurrence),
        month,
        payer,
        memberId: null,
        packageId: null,
        amount,
        rate: Math.min(1, Math.max(0, number(row[0]) ?? 0)),
        note: '',
        order,
      });
    });

    const stated = number(footer[0]?.[2]);
    if (stated !== null && stated !== total)
      output.warnings.push(
        `Hoa hồng T${value}: tổng trong file là ${formatMoney(stated)}, cộng các dòng được ${formatMoney(total)}.`,
      );

    output.payrolls.push({ id: month, ...parseSettlement(footer) });
  });
}

/** Phần dưới dòng tổng: hệ số ngày công, các khoản cộng/trừ gõ tay và dấu "Đã tt". */
function parseSettlement(footer: Row[]): Omit<Draft<Payroll>, 'id'> {
  const cells = footer.flatMap((row) =>
    row.map((cell, column) => ({ cell, right: row[column + 1] })),
  );
  const worked = cells.map(({ cell }) => parseWorkedDays(cell)).find((item) => item !== null);
  return {
    workedDays: worked?.workedDays ?? null,
    totalDays: worked?.totalDays ?? null,
    adjustments: cells.flatMap(({ cell, right }) => {
      const amount = number(cell);
      if (amount === null || !isTyped(cell) || cell?.isDate || Math.abs(amount) < 1000) return [];
      const label = text(right);
      return [
        { label: label && !PAID_MARK.test(searchable(label)) ? label : 'Khoản khác', amount },
      ];
    }),
    paid: cells.some(({ cell }) => PAID_MARK.test(searchable(text(cell)))),
  };
}

function isShiftSheet(sheet: Sheet): boolean {
  const header = sheet.rows[1] ?? [];
  return searchable(text(header[0])) === 'hoc vien' && searchable(text(header[1])) === 't2';
}

function parseShift(sheet: Sheet, output: ImportData): void {
  const match = /^(.*?)\s*(\d{1,2})h(\d{2})?\s*-\s*(\d{1,2})h(\d{2})?/.exec(sheet.name);
  if (!match) return;
  const [, name = '', startHour = '', startMinute = '00', endHour = '', endMinute = '00'] = match;
  output.shifts.push({
    id: searchable(name).replace(/[^a-z0-9]+/g, '-') || `ca-${startHour}`,
    name: name.trim() || `Ca ${startHour}h`,
    start: `${startHour.padStart(2, '0')}:${startMinute}`,
    end: `${endHour.padStart(2, '0')}:${endMinute}`,
  });

  // Lịch chính lấy từ danh sách học viên; bảng ca chỉ dùng để đối chiếu.
  const byName = Map.groupBy(output.members, (member) => nameKey(member.name));
  for (const row of sheet.rows.slice(2)) {
    const student = text(row[0]);
    if (!student) continue;
    const candidates = byName.get(nameKey(student)) ?? [];
    if (candidates.length === 0) {
      output.warnings.push(`${sheet.name}: không thấy "${student}" trong danh sách học viên.`);
      continue;
    }
    const days = row
      .slice(1, 7)
      .flatMap((cell, index) => (number(cell) ? [(index + 2) as Weekday] : []));
    const matches = candidates.some(
      (member) =>
        scheduledDays(member.schedule)
          .filter((day) => day !== 8)
          .join() === days.join(),
    );
    const member = candidates[0];
    if (!matches && member)
      output.warnings.push(
        `${member.name}: danh sách ghi "${formatSchedule(member.schedule, member.scheduleNote) || 'chưa có lịch'}" nhưng bảng ${name.trim()} ghi thứ ${days.join(' ')}; ứng dụng dùng theo danh sách.`,
      );
  }
}

/** Nối doanh thu với học viên theo tên; trùng tên thì chọn người đóng tiền đúng tháng đó. */
function linkRevenues(output: ImportData): void {
  const byName = Map.groupBy(output.members, (member) => nameKey(member.name));
  const packagesByMember = Map.groupBy(output.packages, (item) => item.memberId);
  const usedPackages = new Set<string>();

  for (const revenue of output.revenues) {
    const candidates = byName.get(nameKey(revenue.payer)) ?? [];
    const paidThatMonth = candidates.filter((member) =>
      packagesByMember
        .get(member.id)
        ?.some((item) => item.paidOn && monthOf(item.paidOn) === revenue.month),
    );
    const member =
      paidThatMonth.length === 1
        ? paidThatMonth[0]
        : candidates.length === 1
          ? candidates[0]
          : undefined;
    if (!member) continue;
    revenue.memberId = member.id;
    const source = packagesByMember
      .get(member.id)
      ?.find(
        (item) =>
          item.paidOn &&
          monthOf(item.paidOn) === revenue.month &&
          item.amount === revenue.amount &&
          !usedPackages.has(item.id),
      );
    if (source) {
      revenue.packageId = source.id;
      usedPackages.add(source.id);
    }
  }
}

export function parseWorkbook(sheets: readonly Sheet[]): ImportData {
  const output: ImportData = {
    members: [],
    packages: [],
    revenues: [],
    payrolls: [],
    shifts: [],
    warnings: [],
  };

  for (const sheet of sheets) {
    const columns = findMemberColumns(sheet);
    if (columns) parseMembers(sheet, columns, output);
  }
  if (output.members.length === 0)
    throw new ExcelFormatError('Không tìm thấy cột "Tên khách hàng" ở dòng đầu của sheet nào.');

  // Sheet hoa hồng chỉ ghi "T12", không ghi năm: suy ra từ lần đóng tiền gần nhất.
  const latestPaidOn = output.packages.reduce(
    (max, item) => ((item.paidOn ?? '') > max ? (item.paidOn ?? '') : max),
    '',
  );
  for (const sheet of sheets) {
    if (isShiftSheet(sheet)) parseShift(sheet, output);
    else if (latestPaidOn) parseCommissions(sheet, monthOf(latestPaidOn), output);
  }
  linkRevenues(output);
  return output;
}
