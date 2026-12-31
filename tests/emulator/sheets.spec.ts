import { expect } from '@playwright/test';
import { given, step } from '../case';
import { seed } from './emulator';
import { openDevice, openGym, OWNER, signIn, test } from './gym';

/** Mã file giả. */
const CUSTOMERS = 'https://docs.google.com/spreadsheets/d/FILE-KHACH-HANG-GIA/edit?gid=0#gid=0';
const TRAINING = 'https://docs.google.com/spreadsheets/d/FILE-BAI-TAP-GIA/edit?gid=0#gid=0';

const report = (at: string, ok = true, message = '') =>
  seed('gym/sheets', { at: new Date(`${at}+07:00`), ok, message });

test(
  'GS-01 Chọn hai file Google Sheets để ghi lúc 02:00',
  given('Quản trị đã đăng nhập, chưa chọn file nào'),
  async ({ browser }) => {
    await openGym();
    const admin = await openDevice(browser);
    await signIn(admin, OWNER);
    await step('Dán liên kết File khách hàng, File bài tập, bấm Lưu → báo đã lưu', async () => {
      await admin.goto('/#/settings/sheets');
      await admin.getByLabel('File khách hàng').fill(CUSTOMERS);
      await admin.getByLabel('File bài tập').fill(TRAINING);
      await admin.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(admin.getByText('Đã lưu. Lần ghi tới sẽ dùng hai file này.')).toBeVisible();
    });
    await step('Mở ứng dụng trên máy khác của quản trị → hai file đã có sẵn', async () => {
      const second = await openDevice(browser);
      await signIn(second, OWNER);
      await second.goto('/#/settings');
      await expect(second.getByText('Tự ghi vào lúc 02:00 mỗi đêm')).toBeVisible();
      await second.getByRole('link', { name: /Google Sheets/ }).click();
      await expect(second.getByLabel('File khách hàng')).toHaveValue(/FILE-KHACH-HANG-GIA/);
      await expect(second.getByLabel('File bài tập')).toHaveValue(/FILE-BAI-TAP-GIA/);
    });
  },
);

test(
  'GS-02 Dán nhầm liên kết khác thì báo, không lưu',
  given('Quản trị đang ở trang Google Sheets'),
  async ({ browser }) => {
    await openGym();
    const admin = await openDevice(browser);
    await signIn(admin, OWNER);
    await admin.goto('/#/settings/sheets');
    await step('Dán liên kết của trang khác, bấm Lưu → nhắc dán đúng liên kết file', async () => {
      await admin.getByLabel('File khách hàng').fill('https://example.com/bang-tinh');
      await admin.getByRole('button', { name: 'Lưu', exact: true }).click();
      await expect(admin.getByText('Hãy dán nguyên liên kết của file')).toBeVisible();
    });
    await step('Quay lại Cài đặt → vẫn ghi Chưa chọn file', async () => {
      await admin.goto('/#/settings');
      await expect(admin.getByText('Chưa chọn file để ghi')).toBeVisible();
    });
  },
);

test(
  'GS-03 Xem được lần ghi gần nhất, có lỗi thì thấy ngay',
  given('Hôm nay là 30/12/2026'),
  async ({ browser }) => {
    await openGym();
    const admin = await openDevice(browser);
    await signIn(admin, OWNER);
    const open = async () => {
      await admin.goto('/#/settings');
      await admin.getByRole('link', { name: /Google Sheets/ }).click();
    };
    await step('Đêm qua ghi xong → hiện Ghi gần nhất lúc 02:05 ngày 30/12/2026', async () => {
      await report('2026-12-30T02:05:00');
      await open();
      await expect(admin.getByText('Ghi gần nhất lúc 02:05 ngày 30/12/2026.')).toBeVisible();
    });
    await step('Đêm qua ghi lỗi → hiện giờ và lý do lỗi', async () => {
      await report('2026-12-30T02:05:00', false, 'Không mở được file khách hàng.');
      await open();
      await expect(admin.getByRole('alert')).toHaveText(
        'Lần ghi lúc 02:05 ngày 30/12/2026 bị lỗi: Không mở được file khách hàng.',
      );
    });
    await step('Ba đêm không ghi → báo mấy đêm nay không ghi được', async () => {
      await report('2026-12-27T02:05:00');
      await open();
      await expect(admin.getByRole('alert')).toContainText('Mấy đêm nay không ghi được');
    });
  },
);

test(
  'GS-04 Chưa đăng nhập thì nhắc đăng nhập trước',
  given('Máy chọn dùng riêng, không cần tài khoản'),
  async ({ browser }) => {
    await openGym();
    const page = await openDevice(browser);
    await page.getByRole('button', { name: /Dùng riêng trên máy này/ }).click();
    await step('Mở Cài đặt, Google Sheets → nhắc đăng nhập ở mục Tài khoản', async () => {
      await page.goto('/#/settings/sheets');
      await expect(page.getByText('Hãy đăng nhập ở Cài đặt, mục Tài khoản trước.')).toBeVisible();
      await expect(page.getByLabel('File khách hàng')).toHaveCount(0);
    });
  },
);
