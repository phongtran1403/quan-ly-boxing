import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import writeExcelFile from 'write-excel-file/node';
import { member, pack } from '../builders';
import { given, step } from '../case';
import { addMember, netAmount, rowOf } from '../screen';
import { openBook, test } from './book';

const day = (date: string) => ({ value: new Date(date), type: Date, format: 'dd/mm/yyyy' });
const HEADERS = ['Tên khách hàng', 'Số điện thoại', 'Thời gian tập'];

/** Sổ khách hàng giả, cùng bố cục với file phòng tập đang dùng. */
const customers = () =>
  writeExcelFile([
    {
      sheet: 'Danh sách học viên',
      data: [
        [...HEADERS, 'Ngày đóng tiền', 'Ngày kết thúc', 'Số tiền nộp'],
        [
          ...['Em Đủ Hạn', '0900000002', 'T2 4 6 17h30'],
          ...[day('2026-12-20'), day('2027-01-20'), 1_200_000],
        ],
        [
          ...['Em Quá Hạn', '0900000003', 'T3 5 7 19h'],
          ...[day('2026-11-10'), day('2026-12-10'), 960_000],
        ],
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

async function chooseExcel(page: Page, buffer: Buffer) {
  await page.goto('/#/settings/import');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'so.xlsx', mimeType: 'application/octet-stream', buffer });
}

/** Ép dùng cách tải về, vì bảng Chia sẻ của điện thoại không điều khiển được trong trình duyệt. */
async function saveTo(page: Page, button: string): Promise<{ name: string; content: Buffer }> {
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  const file = await download;
  return { name: file.suggestedFilename(), content: await readFile(await file.path()) };
}

test(
  'DL-01 Nhập sổ khách hàng từ Excel',
  given('Sổ trống. File Excel có 2 khách và một khoản hoa hồng tháng 12'),
  async ({ page }) => {
    await step('Chọn file → báo đọc được 2 người, 1 khoản thu', async () => {
      await chooseExcel(page, await customers());
      await expect(page.getByText('2 người (2 đang tập, 0 đã nghỉ)')).toBeVisible();
    });
    await step('Bấm Nhập vào sổ → người quá hạn nằm ở mục Cần đóng tiền', async () => {
      await page.getByRole('button', { name: 'Nhập vào sổ' }).click();
      await expect(page.getByRole('heading', { name: 'Cần đóng tiền' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Nhắc Em Quá Hạn qua Zalo' })).toBeVisible();
    });
    await step('Tìm "du han", gõ không dấu → ra đúng Em Đủ Hạn', async () => {
      await page.getByRole('link', { name: 'Học viên', exact: true }).click();
      await page.getByLabel('Tìm học viên').fill('du han');
      await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
      await expect(rowOf(page, 'Em Đủ Hạn')).toContainText('Còn 21 ngày');
    });
    await step('Mở Hoa hồng → tháng 12 là 360.000, khớp với file', async () => {
      await page.getByRole('link', { name: 'Hoa hồng' }).click();
      await expect(netAmount(page)).toHaveText('360.000 đ');
    });
  },
);

test(
  'DL-02 Nhập lại đúng file đó thì không bị trùng',
  given('Đã nhập file 2 khách ở case DL-01'),
  async ({ page }) => {
    await chooseExcel(page, await customers());
    await page.getByRole('button', { name: 'Nhập vào sổ' }).click();
    await expect(page.getByRole('heading', { name: 'Cần đóng tiền' })).toBeVisible();

    await step('Nhập lần hai → báo bỏ qua các mục có sẵn, không thêm mục nào', async () => {
      await chooseExcel(page, await customers());
      await page.getByRole('button', { name: 'Nhập vào sổ' }).click();
      await expect(page.getByText(/Đã thêm 0 mục, bỏ qua \d+ mục có sẵn\./)).toBeVisible();
    });
    await step('Xem Học viên và Hoa hồng → vẫn 2 người, vẫn 360.000', async () => {
      await page.goto('/#/members');
      await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(2);
      await page.goto('/#/income');
      await expect(netAmount(page)).toHaveText('360.000 đ');
    });
  },
);

test(
  'DL-03 Chọn nhầm file thì báo rõ, sổ không đổi',
  given('Sổ đang có Em Thử'),
  async ({ page }) => {
    await openBook(page, { members: [member()] });
    await step('Nhập một file Excel không liên quan → báo không tìm thấy cột cần có', async () => {
      const other = await writeExcelFile([['Mua sắm'], ['Nước uống']]).toBuffer();
      await chooseExcel(page, other);
      await expect(page.getByRole('alert')).toContainText('Không tìm thấy cột "Tên khách hàng"');
      await expect(page.getByRole('button', { name: 'Nhập vào sổ' })).toBeHidden();
    });
    await step('Khôi phục từ một file không phải bản sao lưu → báo file sai', async () => {
      await page.goto('/#/settings/data');
      await page.locator('input[type=file]').setInputFiles({
        name: 'ghi-chu.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{"ghi":"chú"}'),
      });
      await expect(page.getByText('File này không phải bản sao lưu')).toBeVisible();
    });
    await step('Mở Học viên → Em Thử vẫn còn', async () => {
      await page.goto('/#/members');
      await expect(rowOf(page, 'Em Thử')).toBeVisible();
    });
  },
);

test(
  'DL-04 Xuất cả sổ ra Excel',
  given('Em Thử có gói 1.200.000 đến 01/01/2027'),
  async ({ page }) => {
    await openBook(page, { members: [member()], packages: [pack()] });
    await page.goto('/#/settings/data');
    const file = await step('Bấm Xuất ra Excel → có file so-boxing-2026-12-30.xlsx', async () => {
      const saved = await saveTo(page, 'Xuất ra Excel');
      expect(saved.name).toBe('so-boxing-2026-12-30.xlsx');
      return saved;
    });
    await step(
      'Mở lại file đó bằng Nhập từ Excel → đọc được 1 người, 1 lần đóng tiền',
      async () => {
        await chooseExcel(page, file.content);
        await expect(page.getByText('1 người (1 đang tập, 0 đã nghỉ)')).toBeVisible();
        await expect(page.getByRole('definition').nth(1)).toHaveText('1');
      },
    );
  },
);

test('DL-05 Sao lưu rồi khôi phục sau khi lỡ xoá', given('Sổ có Em Sao Lưu'), async ({ page }) => {
  await addMember(page, 'Em Sao Lưu');
  await page.goto('/#/settings/data');
  const backup = await step('Bấm Tạo bản sao lưu → có file json', () =>
    saveTo(page, 'Tạo bản sao lưu'),
  );
  await step('Xoá dữ liệu trên máy này → sổ trống', async () => {
    await page.goto('/#/settings/account');
    await page.getByRole('button', { name: 'Xoá dữ liệu trên máy này' }).click();
    await page.getByRole('button', { name: 'Xoá hết' }).click();
    await expect(page.getByText('Đã xoá dữ liệu trên máy này.')).toBeVisible();
    await page.goto('/#/');
    await expect(page.getByText('Sổ còn trống')).toBeVisible();
  });
  await step('Khôi phục từ file vừa tạo → ứng dụng hỏi lại, ghi rõ ngày của bản sao', async () => {
    await page.goto('/#/settings/data');
    await page.locator('input[type=file]').setInputFiles({
      name: backup.name,
      mimeType: 'application/json',
      buffer: backup.content,
    });
    await expect(page.getByRole('dialog')).toContainText('ngày 30/12/2026, gồm 1 học viên');
  });
  await step('Bấm Khôi phục → Em Sao Lưu có lại', async () => {
    await page.getByRole('button', { name: 'Khôi phục', exact: true }).click();
    await expect(page.getByText('Đã khôi phục bản sao lưu.')).toBeVisible();
    await page.goto('/#/members');
    await expect(rowOf(page, 'Em Sao Lưu')).toBeVisible();
  });
});
