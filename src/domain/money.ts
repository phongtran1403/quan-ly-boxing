const formatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

export function formatMoney(amount: number): string {
  return `${formatter.format(Math.round(amount))} đ`;
}

/** Dạng gọn cho thẻ số liệu: 1.200.000 → "1,2 tr". */
export function formatMoneyShort(amount: number): string {
  if (Math.abs(amount) < 1_000_000) return formatMoney(amount);
  const millions = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(
    amount / 1_000_000,
  );
  return `${millions} tr`;
}

/** Đọc số tiền gõ tay: "1.200.000 đ", "1200000", "-3,240,000". Trả về null nếu không có số. */
export function parseMoney(text: string): number | null {
  const digits = text.replace(/\D/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return /^\s*[-−(]/.test(text) ? -value : value;
}

export function formatPercent(rate: number): string {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(rate * 100)}%`;
}
