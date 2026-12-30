export function callLink(phone: string): string {
  return `tel:${phone}`;
}

export function zaloLink(phone: string): string {
  return `https://zalo.me/${phone}`;
}

export function smsLink(phone: string, body: string): string {
  // "?&body=" chạy được trên cả iOS lẫn Android.
  return `sms:${phone}?&body=${encodeURIComponent(body)}`;
}
