import type { MonthKey } from './dates';
import type { Draft, Payroll, Revenue } from './schema';

export interface CommissionSummary {
  revenue: number;
  /** Tổng hoa hồng các dòng, chưa tính ngày công. */
  gross: number;
  /** Hệ số ngày công, 1 = đủ tháng. */
  factor: number;
  earned: number;
  adjustments: number;
  /** Thực nhận = hoa hồng × ngày công + các khoản cộng/trừ. */
  net: number;
  /** Phần phòng tập giữ lại = doanh thu − hoa hồng. */
  gymShare: number;
}

export function commissionOf(row: Pick<Revenue, 'amount' | 'rate'>): number {
  return row.amount * row.rate;
}

export function summarizeMonth(
  rows: readonly Pick<Revenue, 'amount' | 'rate'>[],
  payroll: Pick<Payroll, 'workedDays' | 'totalDays' | 'adjustments'> | null,
): CommissionSummary {
  const revenue = rows.reduce((sum, row) => sum + row.amount, 0);
  const gross = rows.reduce((sum, row) => sum + commissionOf(row), 0);
  const factor =
    payroll?.workedDays != null && payroll.totalDays ? payroll.workedDays / payroll.totalDays : 1;
  const earned = gross * factor;
  const adjustments = (payroll?.adjustments ?? []).reduce((sum, item) => sum + item.amount, 0);
  return {
    revenue,
    gross,
    factor,
    earned,
    adjustments,
    net: earned + adjustments,
    gymShare: revenue - gross,
  };
}

export function monthsWithRevenue(rows: readonly Pick<Revenue, 'month'>[]): MonthKey[] {
  return [...new Set(rows.map((row) => row.month))].sort().reverse();
}

export function emptyPayroll(month: MonthKey): Draft<Payroll> {
  return { id: month, workedDays: null, totalDays: null, adjustments: [], paid: false };
}
