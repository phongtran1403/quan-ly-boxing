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

/** Mở phần bán vé tích 12 buổi, có hạn một tháng, hoa hồng 30%. */
async function startTicket(page: Page, name: string) {
  await addMember(page, name);
  await page.getByRole('button', { name: 'Vé tích' }).click();
  await page.getByLabel('Giá gói').fill('1200000');
}

async function savePayment(page: Page, name: string) {
  await page.getByRole('button', { name: 'Ghi đóng tiền' }).click();
  await expect(page.getByText(`Đã ghi đóng tiền cho ${name}.`)).toBeVisible();
  // Lưu xong thì tự về trang mở trước đó.
  await expect(page.getByRole('button', { name: 'Ghi đóng tiền' })).toBeHidden();
}

const amount = (page: Page) => page.locator('.net-amount');

test('bán vé tích, tích ngày đi tập, sửa ngày tích nhầm', async ({ page }) => {
  await startTicket(page, 'Anh Mẫu');
  await savePayment(page, 'Anh Mẫu');
  await page.getByRole('link', { name: 'Mở hồ sơ Anh Mẫu' }).click();
  await expect(page.getByText('Còn 12 buổi · Còn 31 ngày')).toBeVisible();

  await page.getByRole('button', { name: 'Tích hôm nay' }).click();
  await expect(page.getByText('Còn 11 buổi')).toBeVisible();
  await expect(page.locator('.stamps .stamped')).toHaveText(['30/12']);

  // Quên tích hôm trước thì tích bù trên lịch.
  await page.getByRole('button', { name: '30/12/2026' }).click();
  await expect(page.getByText('Còn 12 buổi')).toBeVisible();

  // Vé tích đi ngày nào cũng được, nên luôn có mặt trong danh sách của ngày.
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Ngày trước' }).click();
  const row = page.getByRole('checkbox', { name: /Anh Mẫu/ });
  await row.click();
  await expect(row).toBeChecked();
});

test('hoa hồng: giảm giá, ngày công, khoản trừ, rồi khoá khi đã nhận tiền', async ({ page }) => {
  await startTicket(page, 'Anh Mẫu');
  await page.getByLabel('Giảm giá').fill('15');
  await expect(page.getByLabel('Thực thu')).toHaveValue('1.020.000');
  await savePayment(page, 'Anh Mẫu');
  await page.goto('/#/income');
  await expect(amount(page)).toHaveText('306.000 đ');

  await page.getByRole('link', { name: 'Đủ tháng' }).click();
  await page.getByLabel('Tính hoa hồng theo ngày công').check();
  await page.getByLabel('Số ngày làm').fill('15');
  await page.getByLabel('Số ngày của tháng').fill('30');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(amount(page)).toHaveText('153.000 đ');

  await page.getByRole('link', { name: 'Thêm khoản chi, khoản trừ' }).click();
  await page.getByRole('button', { name: 'Khoản trừ' }).click();
  await page.getByLabel('Nội dung').fill('Đi Sapa');
  await page.getByLabel('Số tiền').fill('50000');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(amount(page)).toHaveText('103.000 đ');

  // Bấm nhầm thì popup cho quay lại.
  const paid = page.getByRole('switch', { name: /Đã nhận tiền hoa hồng/ });
  await paid.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quay lại' }).click();
  await expect(paid).not.toBeChecked();
  await paid.click();
  await page.getByRole('button', { name: 'Đã nhận đủ tiền' }).click();
  await expect(paid).toBeChecked();

  // Tháng đã khoá: không thêm khoản thu, khoản đã duyệt không mở ra sửa được.
  await expect(page.getByRole('link', { name: 'Thêm khoản thu' })).toBeHidden();
  await expect(page.getByText('Đi Sapa')).toBeVisible();
  await expect(page.getByRole('link', { name: /Đi Sapa/ })).toBeHidden();

  await paid.click();
  await page.getByRole('button', { name: 'Mở lại tháng này' }).click();
  await expect(page.getByRole('link', { name: /Đi Sapa/ })).toBeVisible();
});

test('nghỉ lễ: cộng ngày hàng loạt cho người được chọn, bỏ được cả lượt', async ({ page }) => {
  for (const name of ['Anh Được Cộng', 'Em Không Cộng']) {
    await addMember(page, name);
    await page.getByLabel('Giá gói').fill('1200000');
    await savePayment(page, name);
  }
  await page.goto('/#/members');
  await page.getByRole('link', { name: 'Cộng ngày hàng loạt' }).click();
  await page.getByRole('checkbox', { name: /Em Không Cộng/ }).click();
  await page.getByLabel('Số ngày cộng').fill('4');
  await page.getByLabel('Lý do').fill('Nghỉ Tết');
  await expect(page.getByRole('checkbox', { name: /Anh Được Cộng/ })).toContainText('03/02/2027');
  await page.getByRole('button', { name: 'Cộng 4 ngày cho 1 người' }).click();
  await expect(page.getByText('Đã cộng 4 ngày cho 1 người.')).toBeVisible();

  const row = (name: string) =>
    page.getByRole('main').getByRole('listitem').filter({ hasText: name });
  await page.goto('/#/members');
  await expect(row('Anh Được Cộng')).toContainText('Còn 35 ngày');
  await expect(row('Em Không Cộng')).toContainText('Còn 31 ngày');

  await page.goto('/#/members/extend');
  await page.getByRole('button', { name: 'Bỏ', exact: true }).click();
  await page.getByRole('button', { name: 'Bỏ lần cộng này' }).click();
  await expect(page.getByText('Đã bỏ lần cộng ngày.')).toBeVisible();
  await page.goto('/#/members');
  await expect(row('Anh Được Cộng')).toContainText('Còn 31 ngày');
});

test('nhiều HLV: mỗi người một sổ hoa hồng', async ({ page }) => {
  await page.goto('/#/settings/coaches/new');
  await page.getByLabel('Tên HLV').fill('Thầy Thử');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(page.getByRole('heading', { name: 'Thầy Thử' })).toBeVisible();

  await startTicket(page, 'Anh Mẫu');
  await page.getByLabel('Hoa hồng của').selectOption('Thầy Thử');
  await page.getByLabel('Tỉ lệ hoa hồng').fill('40');
  await savePayment(page, 'Anh Mẫu');
  await page.goto('/#/income');
  await expect(page.getByRole('button', { name: /HLV chính/ }).last()).toContainText('0 đ');
  await expect(page.getByRole('button', { name: /Thầy Thử/ }).last()).toContainText('480.000 đ');
  await page.getByRole('button', { name: 'Thầy Thử', exact: true }).click();
  await expect(page.getByRole('link', { name: /Anh Mẫu/ })).toBeVisible();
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

  await page.goto('/#/settings/data');
  // Ép dùng cách tải về, vì bảng Chia sẻ của điện thoại không điều khiển được trong kiểm thử.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất ra Excel' }).click();
  expect((await download).suggestedFilename()).toBe('so-boxing-2026-12-30.xlsx');
});

/** File giáo án giả, cùng bố cục với file thật. */
async function importTraining(page: Page) {
  const file = await writeExcelFile([
    {
      sheet: 'Bài tập',
      data: [
        ['Tuần-Tháng', 'Nội dung', 'Mô tả'],
        ['T5- tháng 12', 'Sức mạnh', '* Khởi động\nnhảy dây 5p\n\n* Vòng tạ mẫu\n1. ôn Tech 1'],
        [null, 'Tốc độ', '* Bao tốc độ mẫu'],
      ],
    },
    {
      sheet: 'Technique',
      data: [
        ['Số', 'Technical'],
        [1, '1 + 2 + né'],
      ],
    },
    {
      sheet: 'Tập cặp 2',
      data: [
        ['Loại bài tập', 'Bài tập', 'Phương pháp tập', 'Độ khó'],
        ['Phản xạ', 'Chạm rồi né mẫu', 'A: jab\nB: né', 'Dễ'],
        [null, 'Đánh rồi thoát mẫu', 'A đánh, B thoát góc', 'Khó'],
      ],
    },
  ]).toBuffer();
  await page.goto('/#/settings/import');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'giao-an.xlsx', mimeType: 'application/octet-stream', buffer: file });
  await expect(page.getByText('2 bài, 1 tuần')).toBeVisible();
  await page.getByRole('button', { name: 'Nhập vào sổ' }).click();
  await expect(page.getByRole('heading', { name: 'Tuần này' })).toBeVisible();
}

test('nhập giáo án, xem buổi hôm nay, soạn buổi còn thiếu', async ({ page }) => {
  await importTraining(page);
  await page.getByRole('link', { name: /Sức mạnh.*Vòng tạ mẫu/ }).click();
  await page.getByText('Xem các bài Tech').click();
  await expect(page.getByText('1 + 2 + né')).toBeVisible();

  // Dùng lại cho tuần khác: tự chọn tuần trống kế tiếp.
  await page.getByRole('link', { name: 'Dùng lại cho tuần khác' }).click();
  await expect(page.getByText('Tuần 1 tháng 1/2027')).toBeVisible();
  await page.getByRole('button', { name: 'Tuần 2', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu giáo án' }).click();
  await expect(page.getByText('Đã lưu giáo án.')).toBeVisible();

  // Thứ tư là buổi Kỹ thuật, chưa có trong file.
  await addMember(page, 'Em Mẫu');
  await page.goto('/#/');
  await page.getByRole('link', { name: /Kỹ thuật.*Chưa soạn/ }).click();
  await expect(page.getByText('Tuần 5 tháng 12/2026')).toBeVisible();
  await page.getByRole('button', { name: 'Chèn bài từ thư viện' }).click();
  await page.getByLabel('Tìm bài tập').fill('thoat');
  await page.getByRole('button', { name: /Đánh rồi thoát mẫu/ }).click();
  await expect(page.getByLabel('Giáo án', { exact: true })).toHaveValue(
    '- Đánh rồi thoát mẫu: A đánh, B thoát góc',
  );
  await page.getByRole('button', { name: 'Lưu giáo án' }).click();
  await expect(page.getByRole('link', { name: /Kỹ thuật.*Đánh rồi thoát mẫu/ })).toBeVisible();

  await page.getByRole('link', { name: 'Giáo án', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tuần 2 tháng 1/2027' })).toBeVisible();
});

test('lọc, sửa và xoá trong thư viện bài tập', async ({ page }) => {
  await importTraining(page);
  await page.getByRole('link', { name: 'Thư viện bài tập' }).click();
  await page.getByRole('button', { name: 'Tập cặp 2' }).click();
  await page.getByRole('button', { name: 'Khó' }).click();
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);

  await page.getByRole('link', { name: /Đánh rồi thoát mẫu/ }).click();
  await page.getByRole('link', { name: 'Sửa bài tập' }).click();
  await page.getByLabel('Tên bài').fill('Bài đã đổi tên');
  await page.getByRole('button', { name: 'Lưu bài tập' }).click();
  await expect(page.getByRole('heading', { name: 'Bài đã đổi tên' })).toBeVisible();

  await page.getByRole('link', { name: 'Sửa bài tập' }).click();
  await page.getByRole('button', { name: 'Xoá bài tập' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xoá bài tập' }).click();
  await expect(page.getByText('Đã xoá bài tập.')).toBeVisible();
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Chạm rồi né mẫu/ })).toBeVisible();
});

test('mở trang con rồi quay lại vẫn ở đúng chỗ đang xem', async ({ page }) => {
  await importTraining(page);
  await page.setViewportSize({ width: 412, height: 400 });
  const scrollY = () => page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollTo(0, 120));
  // Không dùng click(): Playwright sẽ tự cuộn tới liên kết trước khi bấm.
  await page.getByRole('link', { name: /Tốc độ/ }).dispatchEvent('click');
  await expect(page.getByRole('heading', { name: 'Tốc độ', exact: true })).toBeVisible();
  expect(await scrollY()).toBe(0);
  await page.getByRole('button', { name: 'Quay lại' }).click();
  await expect(page.getByRole('heading', { name: 'Tuần này' })).toBeVisible();
  await expect.poll(scrollY).toBe(120);
});

test('sao lưu rồi khôi phục sau khi lỡ xoá', async ({ page }) => {
  await addMember(page, 'Em Sao Lưu');
  await page.goto('/#/settings/data');
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tạo bản sao lưu' }).click();
  const backup = await readFile(await (await download).path());

  await page.goto('/#/settings/account');
  await page.getByRole('button', { name: 'Xoá dữ liệu trên máy này' }).click();
  await page.getByRole('button', { name: 'Xoá hết' }).click();
  await expect(page.getByText('Đã xoá dữ liệu trên máy này.')).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByText('Sổ còn trống')).toBeVisible();

  await page.goto('/#/settings/data');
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
  await importTraining(page);
  await addMember(page, 'Học viên có cái tên rất dài để thử xuống dòng');
  await page.goto('/#/members');
  const profile = await page.getByRole('link', { name: /rất dài/ }).getAttribute('href');
  for (const path of [
    '#/',
    '#/members',
    '#/members/extend',
    profile,
    `${profile}/edit`,
    `${profile}/packages/new`,
    '#/training',
    '#/training/new',
    '#/training/lessons/2026-12_5_sucmanh',
    '#/training/library/pair',
    '#/training/exercises/new/strength',
    '#/schedule',
    '#/income',
    '#/income/hlv-1/2026-12/revenue',
    '#/income/hlv-1/2026-12/adjustment',
    '#/income/hlv-1/2026-12/days',
    '#/settings',
    '#/settings/account',
    '#/settings/class',
    '#/settings/coaches',
    '#/settings/coaches/new',
    '#/settings/coaches/hlv-1',
    '#/settings/sheets',
    '#/settings/data',
    '#/settings/import',
  ]) {
    await page.goto(`/${path}`);
    await expect(page.getByRole('main')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `tràn ngang ở ${path}`).toBeLessThanOrEqual(0);
  }
});
