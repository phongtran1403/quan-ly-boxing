export function stripDiacritics(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/** Chuỗi để tìm kiếm: không dấu, chữ thường. */
export function searchable(text: string): string {
  return stripDiacritics(text).toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Bàn phím tiếng Việt hay tự thêm dấu vào email, mật khẩu: gõ "example" thành "ẽample".
 * Chrome còn đổi tên miền có dấu thành "xn--…" nên phải tìm cả dạng đó.
 */
export function hasMarks(text: string): boolean {
  return /[^ -~]|@.*xn--/.test(text);
}

const HONORIFICS: Record<string, string> = {
  e: 'em',
  em: 'em',
  a: 'anh',
  anh: 'anh',
  c: 'chi',
  chi: 'chi',
  b: 'ban',
  ban: 'ban',
};

/**
 * Khoá so khớp tên giữa các sheet, nơi cùng một người được ghi nhiều kiểu:
 * "Em Mẫu ( Tí )" = "Em Mẫu Tí", "A Thử cao" = "Anh Thử Cao", "Em XY Mẫu" = "Em XYMẫu".
 */
export function nameKey(name: string): string {
  const tokens = searchable(name)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((token) => HONORIFICS[token] ?? token);
  const [first, ...rest] = tokens;
  const hasHonorific = first !== undefined && Object.values(HONORIFICS).includes(first);
  return (hasHonorific && rest.length > 0 ? rest : tokens).join('');
}

/** Số điện thoại Việt Nam chỉ gồm chữ số; bù lại số 0 đầu mà Excel hay làm mất. */
export function normalizePhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`;
  if (digits.length === 9 && !digits.startsWith('0')) digits = `0${digits}`;
  return digits;
}

export function formatPhone(phone: string): string {
  return phone.length === 10
    ? `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`
    : phone;
}
