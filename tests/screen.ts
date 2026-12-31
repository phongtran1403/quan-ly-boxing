import { expect, type Page } from '@playwright/test';

/** Số tiền lớn trên bảng điểm ở màn hình Hoa hồng. */
export const netAmount = (page: Page) => page.locator('.net-amount');

export const paidSwitch = (page: Page) =>
  page.getByRole('switch', { name: /Đã nhận tiền hoa hồng/ });

/** Dòng của một người trong danh sách đang mở. */
export const rowOf = (page: Page, name: string) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: name });

/** Ô điểm danh của một người ở màn hình Hôm nay. */
export const tickOf = (page: Page, name: string) =>
  page.getByRole('checkbox', { name: new RegExp(name) });

/** Xem sổ của một HLV ở màn hình Hoa hồng. */
export const showCoach = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click();

export async function addMember(page: Page, name: string): Promise<void> {
  await page.goto('/#/members/new');
  await page.getByLabel('Tên', { exact: true }).fill(name);
  await page.getByLabel('Số điện thoại').fill('0900 000 001');
  for (const day of ['T2', 'T4', 'T6']) await page.getByRole('button', { name: day }).click();
  await page.getByRole('button', { name: 'Lưu và ghi đóng tiền' }).click();
  await expect(page.getByRole('heading', { name: 'Ghi đóng tiền' })).toBeVisible();
}

export async function savePayment(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Ghi đóng tiền' }).click();
  await expect(page.getByText(`Đã ghi đóng tiền cho ${name}.`)).toBeVisible();
  // Lưu xong thì tự về trang mở trước đó.
  await expect(page.getByRole('button', { name: 'Ghi đóng tiền' })).toBeHidden();
}

/** Bán vé tích 12 buổi giá 1.200.000 đ, có hạn một tháng. */
export async function sellTicket(page: Page, name: string): Promise<void> {
  await addMember(page, name);
  await page.getByRole('button', { name: 'Vé tích' }).click();
  await page.getByLabel('Giá gói').fill('1200000');
  await savePayment(page, name);
}
