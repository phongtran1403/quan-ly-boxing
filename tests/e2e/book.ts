import { expect, test as base, type Page } from '@playwright/test';
import type { Book } from '../builders';
import { NOW } from '../case';

/** Mỗi case bắt đầu trên một máy trắng, chưa đăng nhập, đồng hồ dừng ở NOW. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(NOW);
    await page.goto('/');
    await use(page);
  },
});

/** Nạp sẵn một sổ, bằng chính chức năng khôi phục bản sao lưu. */
export async function openBook(page: Page, tables: Book): Promise<void> {
  const backup = {
    format: 'so-boxing-backup',
    version: 2,
    createdAt: NOW.toISOString(),
    tables: { members: [], ...tables },
  };
  await page.goto('/#/settings/data');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sao-luu.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole('button', { name: 'Khôi phục', exact: true }).click();
  await expect(page.getByText('Đã khôi phục bản sao lưu.')).toBeVisible();
  // Mở lại ứng dụng để case bắt đầu từ dữ liệu đã nằm trong máy.
  await page.reload();
}
