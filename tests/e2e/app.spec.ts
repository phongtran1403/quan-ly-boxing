import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import writeExcelFile from 'write-excel-file/node';

// Thứ tư, 30/12/2026. Mọi tên và số điện thoại trong file này là dữ liệu giả.
const NOW = new Date('2026-12-30T17:00:00+07:00');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.goto('/');
});

async function addMember(page: Page, name: string) {
  await page.goto('/#/members/new');
  await page.getByLabel('Tên', { exact: true }).fill(name);
  await page.getByLabel('Số điện thoại').fill('0900 000 001');
  for (const day of ['T2', 'T4', 'T6']) await page.getByRole('button', { name: day }).click();
  await page.getByRole('button', { name: 'Lưu và ghi đóng tiền' }).click();
  await expect(page.getByRole('heading', { name: 'Ghi đóng tiền' })).toBeVisible();
}

test('thêm học viên, đóng tiền, điểm danh và hoa hồng tự tính', async ({ page }) => {
  await addMember(page, 'Anh Mẫu');
  await page.getByLabel('Tổng số buổi').fill('12');
  await page.getByLabel('Giá gói').fill('1200000');
  await page.getByLabel('Giảm giá').fill('15');
  await expect(page.getByLabel('Số tiền thực thu')).toHaveValue('1.020.000');
  await page.getByRole('button', { name: 'Ghi đóng tiền' }).click();
  await expect(page.getByText('Còn 12 buổi · Còn 31 ngày')).toBeVisible();

  await page.goto('/#/');
  const row = page.getByRole('checkbox', { name: /Anh Mẫu/ });
  await row.click();
  await expect(row).toBeChecked();
  await expect(row).toContainText('Còn 11 buổi');

  await page.getByRole('link', { name: 'Hoa hồng' }).click();
  await expect(page.locator('.net-amount')).toHaveText('306.000 đ');

  await page.getByRole('link', { name: 'Ngày công và khoản cộng/trừ' }).click();
  await page.getByLabel('Tính hoa hồng theo ngày công').check();
  await page.getByLabel('Số ngày làm').fill('15');
  await page.getByLabel('Số ngày của tháng').fill('30');
  await page.getByRole('button', { name: 'Thêm khoản cộng/trừ' }).click();
  await page.getByLabel('Nội dung').fill('Ứng trước');
  await page.getByLabel('Số tiền').fill('50000');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.locator('.net-amount')).toHaveText('103.000 đ');
});

test('nhập Excel, tìm người, xuất lại Excel', async ({ page }) => {
  const day = (date: string) => ({ value: new Date(date), type: Date, format: 'dd/mm/yyyy' });
  const file = await writeExcelFile([
    {
      sheet: 'Danh sách học viên',
      data: [
        [
          'Tên khách hàng',
          'Số điện thoại',
          'Thời gian tập',
          'Ngày đóng tiền',
          'Ngày kết thúc',
          'Số tiền nộp',
        ],
        [
          'Em Đủ Hạn',
          '0900000002',
          'T2 4 6 17h30',
          day('2026-12-20'),
          day('2027-01-20'),
          1_200_000,
        ],
        ['Em Quá Hạn', '0900000003', 'T3 5 7 19h', day('2026-11-10'), day('2026-12-10'), 960_000],
      ],
    },
    {
      sheet: 'Hoa hồng',
      data: [
        ['T12', null, null, null],
        ['Tỉ lệ HH', 'Khách hàng', 'Doanh thu', 'HH'],
        [0.3, 'E Đủ Hạn', 1_200_000, 360_000],
      ],
    },
  ]).toBuffer();

  await page.getByRole('link', { name: 'Nhập từ Excel' }).click();
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'mau.xlsx', mimeType: 'application/octet-stream', buffer: file });
  await expect(page.getByText('2 người (2 đang tập, 0 đã nghỉ)')).toBeVisible();
  await page.getByRole('button', { name: 'Nhập vào sổ' }).click();

  await expect(page.getByRole('heading', { name: 'Cần đóng tiền' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Nhắc Em Quá Hạn qua Zalo' })).toHaveAttribute(
    'href',
    'https://zalo.me/0900000003',
  );

  await page.getByRole('link', { name: 'Học viên', exact: true }).click();
  await page.getByLabel('Tìm học viên').fill('du han');
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);

  await page.goto('/#/settings');
  // Ép dùng cách tải về, vì bảng Chia sẻ của điện thoại không điều khiển được trong kiểm thử.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất ra Excel' }).click();
  expect((await download).suggestedFilename()).toBe('so-boxing-2026-12-30.xlsx');
});

test('sao lưu rồi khôi phục sau khi lỡ xoá', async ({ page }) => {
  await addMember(page, 'Em Sao Lưu');
  await page.goto('/#/settings');
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tạo bản sao lưu' }).click();
  const backup = await readFile(await (await download).path());

  await page.getByRole('button', { name: 'Xoá dữ liệu trên máy này' }).click();
  await page.getByRole('button', { name: 'Xoá hết' }).click();
  await expect(page.getByText('Đã xoá dữ liệu trên máy này.')).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByText('Sổ còn trống')).toBeVisible();

  await page.goto('/#/settings');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'sao-luu.json', mimeType: 'application/json', buffer: backup });
  await page.getByRole('button', { name: 'Khôi phục', exact: true }).click();
  await page.goto('/#/members');
  await expect(page.getByText('Em Sao Lưu')).toBeVisible();
});

test('mất mạng vẫn mở được và ghi được', async ({ page, context }) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await addMember(page, 'Em Ngoại Tuyến');
  await page.goto('/#/members');
  await page.reload();
  await expect(page.getByText('Em Ngoại Tuyến')).toBeVisible();
});

test('không màn hình nào tràn ngang trên điện thoại nhỏ', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await addMember(page, 'Học viên có cái tên rất dài để thử xuống dòng');
  await page.goto('/#/members');
  const profile = await page.getByRole('link', { name: /rất dài/ }).getAttribute('href');
  for (const path of [
    '#/',
    '#/members',
    profile,
    `${profile}/edit`,
    `${profile}/packages/new`,
    '#/schedule',
    '#/income',
    '#/settings',
    '#/settings/import',
    '#/settings/sync',
  ]) {
    await page.goto(`/${path}`);
    await expect(page.getByRole('main')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `tràn ngang ở ${path}`).toBeLessThanOrEqual(0);
  }
});
