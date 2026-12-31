import { shiftMonth, type MonthKey } from './dates';
import type { Adjustment, Draft, Payroll, Revenue } from './schema';

export interface CommissionSummary {
  revenue: number;
  /** Tổng hoa hồng các dòng, chưa tính ngày công. */
  gross: number;
  /** Hệ số ngày công, 1 = đủ tháng. */
  factor: number;
  earned: number;
  /** Tổng các khoản cộng/trừ đã duyệt. */
  adjustments: number;
  /** Thực nhận = hoa hồng × ngày công + các khoản cộng/trừ đã duyệt. */
  net: number;
  /** Phần phòng tập giữ lại = doanh thu − hoa hồng. */
  gymShare: number;
}

export function commissionOf(row: Pick<Revenue, 'amount' | 'rate'>): number {
  return row.amount * row.rate;
}

/** Khoản trừ mang dấu âm, khoản chi hộ và khoản cộng thêm mang dấu dương. */
export function signedAmount(item: Pick<Adjustment, 'kind' | 'amount'>): number {
  return item.kind === 'deduction' ? -item.amount : item.amount;
}

export function summarizeMonth(
  rows: readonly Pick<Revenue, 'amount' | 'rate'>[],
  payroll: Pick<Payroll, 'workedDays' | 'totalDays'> | null,
  adjustments: readonly Pick<Adjustment, 'kind' | 'amount' | 'status'>[],
): CommissionSummary {
  const revenue = rows.reduce((sum, row) => sum + row.amount, 0);
  const gross = rows.reduce((sum, row) => sum + commissionOf(row), 0);
  const factor =
    payroll?.workedDays != null && payroll.totalDays ? payroll.workedDays / payroll.totalDays : 1;
  const earned = gross * factor;
  const extra = adjustments
    .filter((item) => item.status === 'approved')
    .reduce((sum, item) => sum + signedAmount(item), 0);
  return {
    revenue,
    gross,
    factor,
    earned,
    adjustments: extra,
    net: earned + extra,
    gymShare: revenue - gross,
  };
}

export interface CommissionBooks {
  revenues: readonly Revenue[];
  payrolls: readonly Payroll[];
  adjustments: readonly Adjustment[];
}

export interface MonthLedger {
  month: MonthKey;
  coachId: string;
  rows: Revenue[];
  adjustments: Adjustment[];
  payroll: Draft<Payroll>;
  summary: CommissionSummary;
}

/** Toàn bộ số liệu một tháng của một HLV. */
export function monthLedger(books: CommissionBooks, month: MonthKey, coachId: string): MonthLedger {
  const isMine = (row: { month: MonthKey; coachId: string }) =>
    row.month === month && row.coachId === coachId;
  const rows = books.revenues.filter(isMine).sort((a, b) => a.order - b.order);
  const adjustments = books.adjustments
    .filter(isMine)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.id.localeCompare(b.id));
  const payroll = books.payrolls.find(isMine) ?? emptyPayroll(month, coachId);
  return {
    month,
    coachId,
    rows,
    adjustments,
    payroll,
    summary: summarizeMonth(rows, payroll, adjustments),
  };
}

/** Các tháng HLV này có số liệu, mới nhất trước. */
export function monthsOf(books: CommissionBooks, coachId: string): MonthKey[] {
  const months = [...books.revenues, ...books.adjustments]
    .filter((row) => row.coachId === coachId)
    .map((row) => row.month);
  return [...new Set(months)].sort().reverse();
}

export function payrollId(month: MonthKey, coachId: string): string {
  return `${month}_${coachId}`;
}

export function emptyPayroll(month: MonthKey, coachId: string): Draft<Payroll> {
  return {
    id: payrollId(month, coachId),
    coachId,
    month,
    workedDays: null,
    totalDays: null,
    paid: false,
    paidOn: null,
    paidAmount: null,
  };
}

/** HLV đã xác nhận nhận tiền tháng này nên không sửa số liệu được nữa. */
export function isMonthLocked(
  payrolls: readonly Pick<Payroll, 'month' | 'coachId' | 'paid'>[],
  month: MonthKey,
  coachId: string,
): boolean {
  return payrolls.some((item) => item.paid && item.month === month && item.coachId === coachId);
}

/** Tháng đã khoá thì khoản mới được dồn sang tháng gần nhất chưa khoá. */
export function firstOpenMonth(
  payrolls: readonly Pick<Payroll, 'month' | 'coachId' | 'paid'>[],
  month: MonthKey,
  coachId: string,
): MonthKey {
  let open = month;
  while (isMonthLocked(payrolls, open, coachId)) open = shiftMonth(open, 1);
  return open;
}

/** Tỉ lệ gợi ý cho khoản thu mới: lấy theo lần gần nhất của HLV đó. */
export function suggestedRate(
  revenues: readonly Pick<Revenue, 'coachId' | 'month' | 'order' | 'rate'>[],
  coachId: string,
  fallback: number,
): number {
  const latest = revenues
    .filter((row) => row.coachId === coachId)
    .reduce<(typeof revenues)[number] | null>(
      (best, row) =>
        !best || row.month > best.month || (row.month === best.month && row.order >= best.order)
          ? row
          : best,
      null,
    );
  return latest?.rate ?? fallback;
}

/** Kết quả chốt một tháng, theo cách ghi của file Excel và của bản 1.x. */
export interface Settlement {
  month: MonthKey;
  workedDays: number | null;
  totalDays: number | null;
  adjustments: { label: string; amount: number }[];
  paid: boolean;
}

/** Mã dựng từ tháng và HLV, nên chuyển đổi lại trên máy khác không sinh bản trùng. */
export function assignSettlement(
  { month, workedDays, totalDays, paid, adjustments }: Settlement,
  coachId: string,
): { payroll: Draft<Payroll>; adjustments: Draft<Adjustment>[] } {
  const id = payrollId(month, coachId);
  return {
    payroll: { id, coachId, month, workedDays, totalDays, paid, paidOn: null, paidAmount: null },
    adjustments: adjustments
      .filter((item) => item.amount !== 0)
      .map((item, index) => ({
        id: `${id}_${index}`,
        coachId,
        month,
        date: null,
        kind: item.amount < 0 ? 'deduction' : 'bonus',
        label: item.label || 'Khoản khác',
        amount: Math.abs(item.amount),
        note: '',
        status: 'approved',
        decidedOn: null,
      })),
  };
}
